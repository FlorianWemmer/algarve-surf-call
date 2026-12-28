"""A past winter day in the form model.run() wants, from data/archive/swell_seasons_2021_2026.json.gz (October to April, coarser cells, no wind-wave period).
For days that data/backtest_days.json.gz does not hold."""
import gzip, json
from datetime import datetime, timedelta

import backtest, trip

_a = {}
# our cell: (file part, place in it). West and open sea share one point 40 km out; the bays use the nearest cell.
CELL = {**{k: ("om", 0) for k in ("W1", "W2", "W3", "W4", "SW")}, "S1": ("om", 1), "S2": ("om", 2), "S3": ("omb", 2), "S4": ("omb", 3), "S5": ("om", 4), "S6": ("omb", 4)}
SITE = {k: 0 for k in ("arrifana", "carrapateira", "vilabispo", "sagres", "zavial")} | {k: 1 for k in ("burgau", "lagos", "portimao")}


def day(d):
    """None when the archive does not reach that day."""
    if not _a:
        _a.update(json.load(gzip.open(backtest.ROOT / "data/archive/swell_seasons_2021_2026.json.gz")))
    year = int(d[:4]) - (int(d[5:7]) < 7)
    times = [f"{d}T{h:02d}:00" for h in range(24)]
    utc = [trip.to_utc(datetime.fromisoformat(t)).strftime("%Y-%m-%dT%H:%M") for t in times]
    def take(o):
        h = o["hourly"]
        at = o.setdefault("_at", {t: i for i, t in enumerate(h["time"])})
        return {k: [v[at[t]] if t in at else None for t in utc] for k, v in h.items() if k != "time"}
    waves = {}
    for c, (part, n) in CELL.items():
        o = _a.get(f"{part}_{year}") or _a.get(f"om_{year}")
        if not o:
            return None
        w = take(o[min(n, len(o) - 1)])
        if w["wave_height"][12] is None:
            return None
        waves[c] = {"time": times, **{f"{v}_meteofrance_wave": w.get(v) or [None] * 24 for v in __import__("fetch").WAVE_VARS}, "wave_height_ncep_gfswave016": [None] * 24}
    wind = [take(o) for o in _a["wind"]]
    if wind[0]["wind_speed_10m"][12] is None:
        return None
    return {"model": "archive", "waves": waves, "sea": {"sagres": {"time": times}}, "wind": {k: {f"{v}_best_match": x for v, x in wind[n].items()} for k, n in SITE.items()}}
