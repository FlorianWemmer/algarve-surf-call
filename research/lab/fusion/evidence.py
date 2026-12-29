"""Everything anybody saw, next to what the pure physics says for that beach and hour.   venv/bin/python out/evidence.py

Pure physics: engine/model.py without any number that was tuned on sightings (beach factors, guide-log scale, LONG, north, tide_size).
Result: out/work/evidence.json (one record per sighting) and out/work/days.npz (every beach, day and hour).

New evidence goes into new/ and is picked up by name:
  weather*.json.gz    more days, same form as data/backtest_days.json.gz (or simply replace that file)
  videos*.json        measured films: date, date_sure, time, spot, main_face_m or face_main_m, uncertainty_m, use_for_test (south)
  cam_scale*.json     {"size": {beach: {reader: {"factor", "sd"}}}, "set": {"factor", "sd"}}   what a reading has to be multiplied by
  cam_archive*.json   more readings, same form as research/cam_archive.json
DAYS (environment): a folder with one weather file per day, as engine/backtest.py stores them
  reports*.json       more reports, same form as research/past_observations.json; with "author": written on good, bad and flat days alike
  transfer*.json      same form as data/geo/seafloor.json: a second opinion on the swell shares, its weight is fitted
"""
import glob, gzip, json, math, os, sys
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
os.environ["SURF_DEFAULT_TASTE"] = "1"
os.environ["SURF_SIZE"] = "old"
import archive_day, backtest, geometry, learn, model, tide

import numpy as np

WORK = ROOT / "out/work"
NEW = ROOT / "new"
FOLDER = Path(os.environ.get("DAYS", "./data/backtest"))
SEALED = "2025-06-30"                       # guides' reports and photos after this day are somebody else's test
CLERIGO = {"id": "monte-clerigo", "region": "west", "lat": 37.3417, "lon": -8.8560, "facing": 290, "cell": "W1", "wind": "arrifana"}      # webcam only, not one of the 26
ALIAS = {"zavial": "zavial-beach", "luz": "luz-beach"}
FIELDS = ("logp", "per", "dir", "east", "low", "high", "ws", "rise", "said", "tf", "hs", "tm")


def read(f):
    f = Path(f)
    return json.loads(gzip.open(f, "rt").read() if f.suffix == ".gz" else f.read_text(encoding="utf-8"))


def extra(pattern):
    return [x for f in sorted(glob.glob(str(NEW / pattern))) for x in (read(f) if isinstance(read(f), list) else read(f).get("records", []))]


def spots():
    """(shipped spots, the same without tuned numbers), Monte Clerigo added to both."""
    ship, views = model.load_spots(), json.loads((ROOT / "data/geo/exposure.json").read_text(encoding="utf-8"))
    coast = json.loads((ROOT / "data/geo/coastline.json").read_text(encoding="utf-8"))
    segs = [(*a, *b) for c in coast["chains"] + [r for r in coast["rings"] if len(r) > 25] for c in [geometry.simplify([geometry.xy(*p) for p in c], .012)] for a, b in zip(c, c[1:])]
    px, py = geometry.xy(CLERIGO["lon"], CLERIGO["lat"])
    see = [geometry.hits(px, py, segs, b) for b in range(0, 360, geometry.STEP)]
    views[CLERIGO["id"]] = [None if d is None or d > geometry.RANGE_KM else round(d, 2) for d in see]
    near = next(s for s in ship if s["id"] == "arrifana")
    ship.append({**{k: near[k] for k in ("quality", "max_face", "tide", "wind8", "current", "hollow")}, **CLERIGO, "factor": 1.0})
    pure = []
    for s in ship:
        p = {**s, "factor": 1.0, "north": 0, "floor_scale": 1}
        p.pop("tide_size", None)
        if s["region"] != "west":
            p["wrap_scale"] = 1
        pure.append(p)
    return ship, pure, views


def weather():
    """{day: raw}, and where each comes from: full, archive (coarse) or era5 (one combined sea)."""
    days, kind = dict(backtest.stored()), {}
    for f in sorted(glob.glob(str(NEW / "weather*.json.gz"))):
        for d, raw in read(f).items():
            days[d] = backtest.local(raw)
    if FOLDER.exists():                                            # only files that are there: backtest.day() would ask Open-Meteo for others
        for q in FOLDER.glob("????-??-??.json"):
            if q.stem not in days:
                raw = json.loads(q.read_text(encoding="utf-8"))
                days[q.stem] = backtest.local(raw, raw.get("offset", 0))
    for d, raw in days.items():
        kind[d] = "era5" if raw.get("model") == "era5_ocean" else "full"
    return days, kind


def tables(raw, ship, pure, views, second=None):
    """{field: [beach][hour]} for one stretch of weather."""
    long, mode, floor = model.LONG, model.SEAFLOOR, dict(model.TRANSFER)
    a = model.run_with(raw, ship, views)
    try:
        model.LONG = 0.0
        b = model.run_with(raw, pure, views)
        if second:
            model.TRANSFER.update(second); model.SEAFLOOR = "trace"
            c = model.run_with(raw, pure, views)
    finally:
        model.LONG, model.SEAFLOOR = long, mode
        model.TRANSFER.clear(); model.TRANSFER.update(floor)
    out = {k: np.full((len(ship), len(raw["sea"]["sagres"]["time"])), np.nan) for k in FIELDS + (("other",) if second else ())}
    for j, s in enumerate(ship):
        for i, (x, y) in enumerate(zip(a[s["id"]], b[s["id"]])):
            if "wave" in x["gone"]:
                continue
            fl = [(h * h * t, t, d) for h, t, d in y["parts"]]
            e = sum(f for f, *_ in fl) or 1e-9
            sea = [(f, d) for f, _, d in fl if not 45 <= d % 360 < 215]
            u, v = sum(f * math.sin(math.radians(d)) for f, d in sea), sum(f * math.cos(math.radians(d)) for f, d in sea)
            put = dict(logp=math.log(max(.05, y["raw_face"])), per=y["period"] or 9, dir=math.degrees(math.atan2(u, v)) % 360 if sea else 310, east=1 - sum(f for f, _ in sea) / e,
                       low=min(1, max(0, .5 - y["tide"]) / .4), high=min(1, max(0, y["tide"] - .5) / .4), ws=x["ws"], rise=float(x["trend"] > 0), said=math.log(max(.05, x["raw_face"])), tf=y["tide"])
            c_ = raw["waves"]["W3" if s["region"] == "west" else "SW"]
            put["hs"], put["tm"] = math.log(max(.15, c_["wave_height_meteofrance_wave"][i] or 0)), math.log(raw["waves"]["W3"]["wave_period_meteofrance_wave"][i] or 9)
            if second:
                put["other"] = math.log(max(.05, c[s["id"]][i]["raw_face"])) - put["logp"]
            for k, z in put.items():
                out[k][j, i] = z
    return out


def run_with(raw, L, views):
    """model.run() for a given list of spots."""
    off, times = model.prepare(raw), raw["sea"]["sagres"]["time"]
    z, t0 = tide.series(times), datetime.fromisoformat(times[0])
    ext = [((t - t0).total_seconds() / 3600, v, k) for t, v, k in tide.extremes(t0 - timedelta(hours=8), t0 + timedelta(hours=len(times) + 8))]
    corr = {"height": {}, "quality": {}}
    return {s["id"]: [model.hour(s, raw, off, z, ext, views[s["id"]], i, corr) for i in range(len(times))] for s in L}


model.run_with = run_with


def clock(t):
    return min(23, round(int(t[:2]) + int(t[3:5]) / 60))


def when(t):
    """Hours a loose time of day stands for (as in new/judge_new.py)."""
    t = (t or "unknown").lower()
    for w, h in (("early", [8, 9]), ("morning", [9, 10, 11]), ("midday", [12, 13]), ("noon", [12, 13]), ("late afternoon", [16, 17]), ("afternoon", [14, 15, 16]), ("evening", [17, 18]), ("sunset", [16, 17]), ("unknown", [10, 12, 14, 16]), ("day", [10, 12, 14, 16])):
        if w in t:
            return h
    try:
        return [h for h in backtest.hours(t) if h < 24] or [10, 12, 14, 16]
    except ValueError:
        return [10, 12, 14, 16]


def basis(r):
    t = (r.get("face_basis") or "").lower()
    return "words" if r.get("face_m_est") is None or "photo" not in t else "photo"


def records(ids):
    """One entry per sighting. m: metres (None: somebody was there, no size). src: how it was seen. who: the scale it was read on."""
    out = []
    def add(src, who, d, hours, spot, m, **more):
        spot = ALIAS.get(spot, spot)
        if spot in ids:
            out.append({"src": src, "who": who, "date": d, "hours": sorted({min(23, max(0, h)) for h in hours}), "spot": spot, "m": m, **more})
    for r in read(ROOT / "research/cam_archive.json") + extra("cam_archive*.json"):
        if r["spot"] != "beliche":                               # too far from its camera
            add("cam", f"{r['spot']}|{r['reader']}", r["date"], [clock(r["time"])], r["spot"], r["face_m"], sure=r.get("confidence"))
    more = extra("report*.json")
    reps = [r for r in read(ROOT / "research/past_observations.json") + [r for r in more if "author" not in r] if r["date"] <= SEALED]
    for r in [r for r in more if "author" in r]:                  # a diary kept on all days, travellers' photos, a few contests
        kind = "diary" if r["source_type"] == "diary" else "contest" if r["source_type"] == "contest" else "travel"
        who = "words" if kind == "contest" else "travel" if kind == "travel" else "diary photo" if "photo" in (r["face_basis"] or "") else "diary words"
        hrs = when(r.get("time"))
        add("report", who, r["date"], hrs, r["spot"], r.get("face_m_est"), kind=kind, stars=r.get("quality_1to5"), sure=r.get("reliability"), tier=r.get("tier"), flat=bool(r.get("flat")), seen_forecast=r.get("forecast_figure_seen"),
            rough=(1.4 if r.get("tier") == "B" and "words" not in who else 1) * (1.15 if len(hrs) > 3 else 1))
    for r in reps:
        kind = "guide" if r["source_type"] == "school" else "contest" if r["source_type"] in ("contest", "press") else "visitor"
        add("report", f"{basis(r)}", r["date"], [h for h in backtest.hours(r.get("time")) if h < 24], r["spot"], r.get("face_m_est"), kind=kind, stars=r.get("quality_1to5"), sure=r.get("reliability"))
    for s in read(ROOT / "research/lab/labels/sessions.json")["sessions"]:
        if s["date"] <= SEALED and s.get("face_m_largest"):
            a, b = clock(s["from_time"]), clock(s["to_time"])
            add("report", "photo2", s["date"], range(a, b + 1), s["spot"], s["face_m_largest"], kind="again", n=s["n_waves"])
    for o in learn.entries():
        if o.get("source") == "cam":
            continue                                              # few, and read with the forecast in view
        a, b = clock(o["from"]), clock(o["to"])
        add("video" if o.get("source") == "video" else "eye", "video" if o.get("source") == "video" else "approx" if o.get("approx") else "eye", o["date"], range(a, max(a + 1, b)), o["spot"], o.get("face_m"))
    for r in extra("videos*.json"):                              # films show picked waves of picked days; contests are held whatever the sea does
        m = r.get("main_face_m") or r.get("face_main_m")
        if m and r["date_sure"] and r.get("use_for_test", True):
            shown = (r.get("shown") or r.get("which_wave") or "").lower()
            add("film", "film", r["date"], when(r.get("time")), r["spot"], m, kind="film contest" if "contest" in shown else "film", sure=r.get("confidence"),
                rough=min(2.0, max(.8, r["uncertainty_m"] / m / .22)) * (1 if r.get("spot_sure", True) else 1.5))
    return out


def main():
    ship, pure, views = spots()
    ids = [s["id"] for s in ship]
    recs, (days, kind) = records(ids), weather()
    sat = [r for r in read(ROOT / "research/lab/satellite/satellite.json.gz") if not set(r["flag"]) & {"cloud", "cloud at sea", "no waterline", "haze"}]
    second = {}
    for f in sorted(glob.glob(str(NEW / "transfer*.json"))):
        second.update(read(f))
    latest = read(ROOT / "data/raw/latest.json") if (ROOT / "data/raw/latest.json").exists() else None
    own = {}
    if latest:                                                    # the group's days are still in the live pull
        T, at = tables(latest, ship, pure, views, second), {}
        for i, t in enumerate(latest["sea"]["sagres"]["time"]):
            at.setdefault(t[:10], []).append(i)
        own = {d: {k: v[:, i] for k, v in T.items()} for d, i in at.items() if len(i) == 24}
    want = {r["date"] for r in recs} | {r["date"] for r in sat}
    # winter days of the guide's blogging years on which nothing was posted: they show which days he skipped
    first, last = "2021-10-01", "2024-04-30"
    posted = {r["date"] for r in recs if r["src"] == "report" and r.get("kind") == "guide"}
    d0, quiet = date.fromisoformat(first), []
    while d0.isoformat() <= last:
        if d0.month in (10, 11, 12, 1, 2, 3, 4) and d0.isoformat() not in posted:
            quiet.append(d0.isoformat())
        d0 += timedelta(days=1)
    rng = np.random.default_rng(1)
    quiet = sorted(rng.choice(quiet, 90, replace=False))
    # ERA5 gives a mean direction only. When sea from the land side dominates it, the west coast looks flat: such a day teaches nothing (7 July 2013).
    odd = {d for d in want if kind.get(d) == "era5" and 20 < (days[d]["waves"]["W3"]["wave_direction_meteofrance_wave"][12] or 0) < 200}
    want -= odd
    names, rows, kinds, missing = [], [], [], []
    for d in sorted(want | set(quiet)):
        if d in days and days[d]["waves"]["W3"]["wave_height_meteofrance_wave"][12] is not None:
            t, k = tables(days[d], ship, pure, views, second), kind[d]
        elif d in own:
            t, k = own[d], "full"
        else:
            raw = archive_day.day(d)
            if raw is None:
                missing.append(d); continue
            t, k = tables(raw, ship, pure, views, second), "archive"
        names.append(d); rows.append(t); kinds.append(k)
    np.savez_compressed(WORK / "days.npz", days=np.array(names), kind=np.array(kinds), ids=np.array(ids), region=np.array([s["region"] for s in ship]), quiet=np.array([d in set(quiet) for d in names]),
                        **{k: np.stack([r[k] for r in rows]) for k in rows[0]})
    have = set(names)
    sats = [{"src": "sat", "who": "sat", "date": r["date"], "utc": r["utc"], "spot": r["spot"], "width": r["width"], "width90": r["width90"], "foam": r["foam"]} for r in sat if r["date"] in have]
    from trip import to_local
    for r in sats:
        r["hours"] = [round(to_local(datetime.fromisoformat(f"{r['date']}T{r['utc']}")).hour + int(r["utc"][3:]) / 60)]
    keep = [r for r in recs if r["date"] in have]
    (WORK / "evidence.json").write_text(json.dumps(keep + sats), encoding="utf-8")
    from collections import Counter
    print("days", len(names), Counter(kinds), "| sightings", Counter(r.get("kind") or r["src"] for r in keep), "| satellite", len(sats))
    print("left out, sea from the land side:", sorted(odd))
    print("no weather for", len(missing), "days with", sum(r["date"] in missing for r in recs), "sightings")


if __name__ == "__main__":
    main()
