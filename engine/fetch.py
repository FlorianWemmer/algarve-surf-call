"""Pull wave, tide and wind data from Open-Meteo and store it.

data/raw/latest.json      what the model reads
data/runs/<stamp>.json.gz every pull, kept so forecasts can be checked against what we saw
"""
import gzip, json, os, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta

import session, trip
from trip import COMPACT, ROOT, read

# Wave cells sit 5-12 km off the beach, on the 1/12 degree grid of the Meteo-France wave model.
CELLS = {
    "W1": (37.333, -9.000), "W2": (37.250, -9.000), "W3": (37.167, -9.083), "W4": (37.083, -9.083),
    "SW": (36.917, -9.083), "S1": (37.000, -8.917), "S2": (37.000, -8.833), "S3": (37.000, -8.750),
    "S4": (37.000, -8.667), "S5": (37.000, -8.583), "S6": (37.000, -8.500),
}
WAVE_MODELS = ["meteofrance_wave", "ewam", "gwam", "ncep_gfswave016", "ecmwf_wam"]
WAVE_VARS = [f"{part}wave_{what}" for part, whats in (("", "height direction period peak_period"), ("swell_", "height direction period peak_period"),
                                                      ("secondary_swell_", "height direction period"), ("tertiary_swell_", "height direction period"),      # NOAA only
                                                      ("wind_", "height direction period")) for what in whats.split()]
WIND_SITES = {
    "arrifana": (37.294, -8.866), "carrapateira": (37.18, -8.905), "vilabispo": (37.09, -8.95),
    "sagres": (37.01, -8.94), "zavial": (37.046, -8.87), "burgau": (37.071, -8.775),
    "lagos": (37.10, -8.65), "portimao": (37.117, -8.54),
}
WIND_MODELS = ["best_match", "ecmwf_ifs", "meteofrance_arpege_europe", "gfs_seamless"]
WIND_VARS = ["wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "temperature_2m", "precipitation", "weather_code"]
MARINE, WEATHER = "https://marine-api.open-meteo.com/v1/marine", "https://api.open-meteo.com/v1/forecast"


class Offline(RuntimeError):
    """A feed could not be reached and there is no earlier copy to use."""


def get(url, params, tries=3):
    full = url + "?" + urllib.parse.urlencode(params, safe=",")
    for n in range(tries):
        try:
            with urllib.request.urlopen(full, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            err = f"{e} {e.read()[:160].decode('utf-8', 'replace')}"
            if e.code < 429:                        # our own mistake: retrying will not help
                break
        except Exception as e:
            err = e
        if n < tries - 1:
            time.sleep(4 * (n + 1))
    raise Offline(f"{url.split('/')[2]} did not answer ({err})")


def points(d):
    return tuple(",".join(str(p[k]) for p in d.values()) for k in (0, 1))


def clock(h, offset=0):
    """Hourly lists on real Portuguese clock time. Open-Meteo stamps a whole answer with today's offset, so everything beyond a clock change is an hour off."""
    at = {datetime.fromisoformat(t) - timedelta(seconds=offset): i for i, t in enumerate(h["time"])}
    row = [at.get(trip.to_utc(datetime.fromisoformat(t))) for t in h["time"]]
    return {k: v if k == "time" or not isinstance(v, list) or len(v) != len(row) else [None if i is None else v[i] for i in row] for k, v in h.items()}


def shared_hours(d, today=None):
    """Cut waves, sea and wind to the hours all of them have: the model reads them by position, and an older copy starts on another day.
    What is left must hold today and the day before it (run-up). Otherwise nothing is saved and the last page stays."""
    feeds = [*d["waves"].values(), *d["sea"].values(), *d["wind"].values()]
    common = set.intersection(*(set(f["time"]) for f in feeds))
    today = today or trip.now().date()
    if not {f"{today - timedelta(days=back)}T{h:02d}:00" for back in (0, 1) for h in range(24)} <= common:
        raise Offline("The available feeds do not cover yesterday and today.")
    for f in feeds:
        n, at = len(f["time"]), [i for i, t in enumerate(f["time"]) if t in common]
        f.update({k: [v[i] for i in at] for k, v in f.items() if isinstance(v, list) and len(v) == n})
    return d


def pull():
    """All three feeds at once. A feed that fails is replaced by the last good copy, and named in 'stale'."""
    first, last = trip.window()

    def ask(url, places, **more):
        lat, lon = points(places)
        got = get(url, {"latitude": lat, "longitude": lon, **more, "timezone": "Europe/Lisbon", "start_date": (first - timedelta(days=1)).isoformat(), "end_date": last.isoformat()})
        return {k: (x, clock(x["hourly"], x.get("utc_offset_seconds", 0))) for k, x in zip(places, got if isinstance(got, list) else [got])}

    def waves():
        got = ask(MARINE, CELLS, hourly=",".join(WAVE_VARS), models=",".join(WAVE_MODELS))
        return {"waves": {k: {"at": [x["latitude"], x["longitude"]], **hours} for k, (x, hours) in got.items()}}

    def sea():
        return {"sea": {"sagres": ask(MARINE, {"sagres": (37.0, -8.917)}, hourly="sea_level_height_msl,sea_surface_temperature")["sagres"][1]}}

    def wind():
        got = ask(WEATHER, WIND_SITES, hourly=",".join(WIND_VARS), models=",".join(WIND_MODELS), daily="sunrise,sunset", wind_speed_unit="kmh")
        x = got["arrifana"][0]
        local = lambda t: t and trip.to_local(datetime.fromisoformat(t) - timedelta(seconds=x.get("utc_offset_seconds", 0))).isoformat(timespec="minutes")
        sun = {k.split("_")[0]: v if k == "time" else [local(t) for t in v] for k, v in x["daily"].items() if "best_match" in k or "_" not in k}
        return {"wind": {k: hours for k, (_, hours) in got.items()}, "sun": sun}

    old = read("data/raw/latest.json") if (ROOT / "data/raw/latest.json").exists() else {}
    out, stale = {"fetched": trip.now().isoformat(timespec="minutes")}, {}
    with ThreadPoolExecutor(3) as ex:
        jobs = {f.__name__: ex.submit(f) for f in (waves, sea, wind)}
    for name, job in jobs.items():
        try:
            out |= job.result()
        except Exception as e:
            if name not in old:
                raise
            print(f"WARNING: {name} not refreshed, using the pull from {old['fetched']}: {e}")
            out |= {k: old[k] for k in ((name, "sun") if name == "wind" else (name,))}
            stale[name] = (old.get("stale") or {}).get(name, old["fetched"])
    return shared_hours(out | ({"stale": stale} if stale else {}))


def station():
    """Measured wind at Sagres. IPMA only keeps the last 24 hours, so every pull adds to our own file."""
    f = ROOT / "data/observed/sagres_wind.json"
    new = get("https://api.ipma.pt/open-data/observation/meteorology/stations/observations.json", {}, tries=2)
    have = (read(f) if f.exists() else {}) | {t: [v["1200533"]["intensidadeVentoKM"], v["1200533"]["idDireccVento"]] for t, v in new.items() if v.get("1200533")}
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(dict(sorted(have.items())), indent=0), encoding="utf-8")


def main():
    d = pull()
    for name, job in (("station", station), ("official warnings", lambda: session.fetch_warnings(get))):      # the call then says that it does not know
        try:
            job()
        except Exception as e:
            print(f"{name} skipped:", e)
    text = json.dumps(d, **COMPACT)
    for folder in ("data/raw", "data/runs"):
        (ROOT / folder).mkdir(parents=True, exist_ok=True)
    (ROOT / "data/raw/latest.json").write_text(text, encoding="utf-8")
    if not os.environ.get("SURF_NO_RUNS"):                   # the page on GitHub refreshes often: the short forecast in shared/ is enough
        with gzip.open(ROOT / f"data/runs/{d['fetched'].replace(':', '')}.json.gz", "wt") as f:
            f.write(text)


if __name__ == "__main__":
    main()
