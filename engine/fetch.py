"""Pull wave, tide and wind data from Open-Meteo and store it.

data/raw/latest.json      what the model reads
data/runs/<stamp>.json.gz every pull, kept so forecasts can be checked against what we saw
"""
import gzip, json, os, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path

import session, trip

ROOT = Path(__file__).resolve().parent.parent

# Wave cells sit 5-12 km off the beach, on the 1/12 degree grid of the Meteo-France wave model.
CELLS = {
    "W1": (37.333, -9.000), "W2": (37.250, -9.000), "W3": (37.167, -9.083), "W4": (37.083, -9.083),
    "SW": (36.917, -9.083), "S1": (37.000, -8.917), "S2": (37.000, -8.833), "S3": (37.000, -8.750),
    "S4": (37.000, -8.667), "S5": (37.000, -8.583), "S6": (37.000, -8.500),
}
WAVE_MODELS = ["meteofrance_wave", "ewam", "gwam", "ncep_gfswave016", "ecmwf_wam"]
WAVE_VARS = ["wave_height", "wave_direction", "wave_period", "wave_peak_period",
             "swell_wave_height", "swell_wave_direction", "swell_wave_period", "swell_wave_peak_period",
             "secondary_swell_wave_height", "secondary_swell_wave_direction", "secondary_swell_wave_period",
             "tertiary_swell_wave_height", "tertiary_swell_wave_direction", "tertiary_swell_wave_period",      # NOAA only
             "wind_wave_height", "wind_wave_direction", "wind_wave_period"]
WIND_SITES = {
    "arrifana": (37.294, -8.866), "carrapateira": (37.18, -8.905), "vilabispo": (37.09, -8.95),
    "sagres": (37.01, -8.94), "zavial": (37.046, -8.87), "burgau": (37.071, -8.775),
    "lagos": (37.10, -8.65), "portimao": (37.117, -8.54),
}
WIND_MODELS = ["best_match", "ecmwf_ifs", "meteofrance_arpege_europe", "gfs_seamless"]
WIND_VARS = ["wind_speed_10m", "wind_direction_10m", "wind_gusts_10m", "temperature_2m", "precipitation", "weather_code"]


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
    return ",".join(str(a) for a, _ in d.values()), ",".join(str(b) for _, b in d.values())


def clock(h, offset=0):
    """Hourly lists on real Portuguese clock time. Open-Meteo stamps a whole answer with one offset, today's, so everything beyond a
    clock change is an hour off: summer days pulled in December came back in UTC, equal to the last digit."""
    at = {datetime.fromisoformat(t) - timedelta(seconds=offset): i for i, t in enumerate(h["time"])}
    row = [at.get(trip.to_utc(datetime.fromisoformat(t))) for t in h["time"]]
    return {k: v if k == "time" or not isinstance(v, list) or len(v) != len(row) else [None if i is None else v[i] for i in row] for k, v in h.items()}


def shared_hours(d, today=None):
    """Cut waves, sea and wind to the hours all of them have: the model reads them by position, and an older copy starts on another day.

    What is left must hold today and the day before it (the first day is run-up). Otherwise nothing is saved and the last page stays."""
    feeds = [*d["waves"].values(), *d["sea"].values(), *d["wind"].values()]
    if len({tuple(f["time"]) for f in feeds}) == 1:
        return d
    common = set.intersection(*(set(f["time"]) for f in feeds))
    today = today or trip.now().date()
    if not {f"{today - timedelta(days=back)}T{h:02d}:00" for back in (0, 1) for h in range(24)} <= common:
        raise Offline("The last good copy is too old to be used together with the fresh data.")
    for f in feeds:
        n, at = len(f["time"]), [i for i, t in enumerate(f["time"]) if t in common]
        f.update({k: [v[i] for i in at] for k, v in f.items() if isinstance(v, list) and len(v) == n})
    return d


def pull():
    """All three feeds at once. A feed that fails is replaced by the last good copy, and named in 'stale'."""
    first, last = trip.window()
    base = {"timezone": "Europe/Lisbon", "start_date": (first - timedelta(days=1)).isoformat(), "end_date": last.isoformat()}
    marine = "https://marine-api.open-meteo.com/v1/marine"

    def waves():
        lat, lon = points(CELLS)
        r = get(marine, {"latitude": lat, "longitude": lon, "hourly": ",".join(WAVE_VARS), "models": ",".join(WAVE_MODELS), **base})
        return {"waves": {k: {"at": [w["latitude"], w["longitude"]], **clock(w["hourly"], w.get("utc_offset_seconds", 0))} for k, w in zip(CELLS, r)}}

    def sea():
        r = get(marine, {"latitude": 37.0, "longitude": -8.917, "hourly": "sea_level_height_msl,sea_surface_temperature", **base})
        return {"sea": {"sagres": clock(r["hourly"], r.get("utc_offset_seconds", 0))}}

    def wind():
        lat, lon = points(WIND_SITES)
        r = get("https://api.open-meteo.com/v1/forecast", {"latitude": lat, "longitude": lon, "hourly": ",".join(WIND_VARS), "models": ",".join(WIND_MODELS),
                "daily": "sunrise,sunset", "wind_speed_unit": "kmh", **base})
        off = timedelta(seconds=r[0].get("utc_offset_seconds", 0))
        sun = {k.split("_")[0]: v for k, v in r[0]["daily"].items() if k == "time" or "best_match" in k or "_" not in k}
        return {"wind": {k: clock(w["hourly"], w.get("utc_offset_seconds", 0)) for k, w in zip(WIND_SITES, r)},
                "sun": {k: v if k == "time" else [t and trip.to_local(datetime.fromisoformat(t) - off).isoformat(timespec="minutes") for t in v] for k, v in sun.items()}}

    f = ROOT / "data/raw/latest.json"
    old = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    out, stale = {"fetched": trip.now().isoformat(timespec="minutes")}, []
    with ThreadPoolExecutor(3) as ex:
        jobs = {"waves": ex.submit(waves), "sea": ex.submit(sea), "wind": ex.submit(wind)}
    for name, job in jobs.items():
        try:
            out |= job.result()
        except Exception as e:
            if name not in old:
                raise
            print(f"WARNING: {name} not refreshed, using the pull from {old['fetched']}: {e}")
            out |= {k: old[k] for k in ((name, "sun") if name == "wind" else (name,))}
            stale.append(name)
    if stale:
        out["stale"] = {n: (old.get("stale") or {}).get(n, old["fetched"]) for n in stale}
    return shared_hours(out)


def station():
    """Measured wind at Sagres. IPMA only keeps the last 24 hours, so every pull adds to our own file."""
    f = ROOT / "data/observed/sagres_wind.json"
    f.parent.mkdir(parents=True, exist_ok=True)
    have = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    try:
        new = get("https://api.ipma.pt/open-data/observation/meteorology/stations/observations.json", {}, tries=2)
    except RuntimeError as e:
        print("station skipped:", e)
        return have
    have |= {t: [v["1200533"]["intensidadeVentoKM"], v["1200533"]["idDireccVento"]] for t, v in new.items() if v.get("1200533")}
    f.write_text(json.dumps(dict(sorted(have.items())), indent=0), encoding="utf-8")
    return have


def main():
    d = pull()
    station()
    try:
        session.fetch_warnings(get)
    except Exception as e:                                   # the call then says that it does not know
        print("official warnings skipped:", e)
    (ROOT / "data/raw").mkdir(parents=True, exist_ok=True)
    (ROOT / "data/runs").mkdir(parents=True, exist_ok=True)
    text = json.dumps(d, separators=(",", ":"))
    (ROOT / "data/raw/latest.json").write_text(text, encoding="utf-8")
    if os.environ.get("SURF_NO_RUNS"):                       # the page on GitHub refreshes often: the short forecast in shared/ is enough
        return d
    stamp = d["fetched"].replace(":", "")
    with gzip.open(ROOT / f"data/runs/{stamp}.json.gz", "wt") as f:
        f.write(text)
    return d


if __name__ == "__main__":
    d = main()
    print("fetched", d["fetched"], len(d["waves"]), "wave cells", len(d["wind"]), "wind sites")
