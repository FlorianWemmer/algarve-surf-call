"""The frozen test of out/protocol.md: said against seen, for each set of shares.

  python compare.py      (numpy; reads work/*.json tables, writes work/said.json)
"""
import json, math, os, sys
from datetime import datetime, timedelta
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
os.environ["SURF_DEFAULT_TASTE"] = "1"; sys.path.insert(0, str(ROOT / "engine"))
import backtest, model, tide, tune
SPOTS = {s["id"]: s for s in model.load_spots()}
VIEWS = json.loads((ROOT / "data/geo/exposure.json").read_text())
LONG, REG = model.LONG, ("west", "sagres", "south")


class Days(dict):
    """Past days on file: the pack and data/backtest. Never fetches."""
    def __init__(s):
        super().__init__(backtest.stored())
        for f in (ROOT / "data/backtest").glob("*.json"):
            if f.stem not in s:
                raw = backtest.day(f.stem)
                if raw["waves"]["W3"]["wave_height_meteofrance_wave"][12] is not None:
                    s[f.stem] = raw


D = Days()


def rows():
    out = []
    for r in json.loads((ROOT / "research/past_observations.json").read_text()):
        i = {"zavial": "zavial-beach"}.get(r["spot"], r["spot"])
        if i in SPOTS and (r.get("face_m_est") or 0) > .45 and r["date"] in D:
            out.append({"kind": "old" if r["date"] <= "2025-06-30" else "new", "spot": i, "day": r["date"], "hours": [h for h in backtest.hours(r.get("time")) if h < 24], "seen": math.log(r["face_m_est"] / backtest.PHOTO),
                        "tuned": math.log(r["face_m_est"] / tune.photo(r)), "who": "report"})
    cam = {}
    for c in json.loads((ROOT / "research/cam_archive.json").read_text()):
        if c["spot"] in SPOTS and c["spot"] != "beliche" and c["face_m"] and c["date"] in D:
            cam.setdefault((c["spot"], c["date"], c["reader"]), []).append((min(23, round(int(c["time"][:2]) + int(c["time"][3:]) / 60)), math.log(max(.3, c["face_m"]))))
    for (i, d, who), v in cam.items():
        out.append({"kind": "cam", "spot": i, "day": d, "hours": [h for h, _ in v], "seen": np.mean([x for _, x in v]), "who": who, "tuned": np.mean([x for _, x in v])})
    for i, x in (("zavial-beach", 2.9), ("cabanas-velhas", 1.5)):
        out.append({"kind": "video", "spot": i, "day": "2026-12-28", "hours": [15], "seen": math.log(x), "who": "video"})
    for i, x in (("beliche", 1.5), ("tonel", 2.3), ("mareta", .6)):
        out.append({"kind": "eye", "spot": i, "day": "2026-12-28", "hours": [15], "seen": math.log(x), "who": "eye"})
    for i, x in (("praia-da-rocha", .8), ("meia-praia", .5), ("luz-beach", .9)):
        out.append({"kind": "cam28", "spot": i, "day": "2026-12-28", "hours": [15], "seen": math.log(x), "who": "cam28"})
    import gzip
    for r in json.loads(gzip.open(ROOT / "research/lab/satellite/satellite.json.gz").read()):
        if r["spot"] in SPOTS and r["date"] in D and r.get("width") is not None and not r.get("flag") and D[r["date"]].get("model") == "meteofrance_wave":
            out.append({"kind": "sat", "spot": r["spot"], "day": r["date"], "hours": [min(23, round(int(r["utc"][:2]) + int(r["utc"][3:]) / 60))], "seen": (r["width"] + (r.get("width90") or r["width"])) / 2, "who": "sat"})
    for r in out:
        r["region"] = SPOTS[r["spot"]]["region"]; w = D[r["day"]]["waves"]["W3"]; g = lambda k: np.nanmean([np.nan if w[k][h] is None else w[k][h] for h in r["hours"]])
        r["hs"] = g("wave_height_meteofrance_wave"); r["dir"] = w["swell_wave_direction_meteofrance_wave"][r["hours"][0]]; r["tp"] = g("swell_wave_period_meteofrance_wave") * model.PEAK
    return out


_day = {}


def day(d):
    if d not in _day:
        raw = D[d]; off = model.prepare(raw); times = raw["sea"]["sagres"]["time"]; z, t0 = tide.series(times), datetime.fromisoformat(times[0])
        _day[d] = raw, off, z, [((t - t0).total_seconds() / 3600, v, k) for t, v, k in tide.extremes(t0 - timedelta(hours=8), t0 + timedelta(hours=len(times) + 8))]
    return _day[d]


def size(spot, d, h):
    raw, off, z, ext = day(d); parts, _ = model.arriving(spot, raw, off, VIEWS[spot["id"]], h); f = model.breaking(parts)
    if spot.get("tide_size"):
        f *= model.lerp(model.tide_state(z, ext, h)[0], [(.1, spot["tide_size"][0]), (.5, spot["tide_size"][1]), (.9, spot["tide_size"][2])])
    return f


def said(R, name):
    """log size without beach factors. P: as shipped, P0: without its two knobs, else a table file from table.py"""
    S = {k: {**s, "floor_scale": 1, **({"north": 0} if name != "P" else {})} for k, s in SPOTS.items()}
    model.LONG = LONG if name == "P" else 0; model.SIM = "off"
    if name not in ("P", "P0"):
        model.SIMULATED = json.loads((ROOT / f"work/{name}.json").read_text()); model.SIM = "west,sagres,south"
    out = [math.log(max(.15 if r["kind"] != "cam" else .3, np.mean([size(S[r["spot"]], r["day"], h) for h in r["hours"]]))) for r in R]
    model.LONG, model.SIM = LONG, "off"
    return np.array(out)


if __name__ == "__main__":
    import time
    R = rows(); names = sys.argv[1:] or ["P", "P0", "sim_S", "sim_D"]; got = {}
    for n in names:
        t = time.time(); got[n] = said(R, n).tolist(); print(n, round(time.time() - t), "s", file=sys.stderr)
    f = ROOT / "work/said.json"; old = json.loads(f.read_text())["said"] if f.exists() else {}
    f.write_text(json.dumps({"rows": R, "said": {**old, **got}}, default=float))
    from collections import Counter
    print(Counter((r["kind"], r["region"]) for r in R))
