"""Replay the model on past days and compare it with what people reported at the beach.

  python3 engine/backtest.py          uses research/past_observations.json and the days stored in data/backtest_days.json.gz
Writes data/backtest_result.json: predicted and seen size per record, and the average gap per spot.
"""
import gzip, json, math, os, statistics as st, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

os.environ["SURF_DEFAULT_TASTE"] = "1"             # judged with the default taste, whoever runs it
import fetch, model

ROOT = Path(__file__).resolve().parent.parent
PACK = ROOT / "data/backtest_days.json.gz"
PARTS = ROOT / "data/backtest_partitions.json.gz"     # the other wave models' trains, on file since autumn 2024
CACHE = ROOT / "data/backtest"
PHOTO = 1.16          # sizes read off photos run high: people photograph good waves. Taken from the west coast, where the physics is checked.


_days = {}


def stored():
    """The past days already on file: {date: waves and wind of that day}."""
    if not _days:
        _days.update(json.loads(gzip.open(PACK, "rt").read()) if PACK.exists() else {})
        for d, cells in (json.loads(gzip.open(PARTS, "rt").read()) if PARTS.exists() else {}).items():
            for c in _days.get(d, {"waves": {}})["waves"].keys() & cells.keys():
                _days[d]["waves"][c] |= {k: v for k, v in cells[c].items() if not k.endswith("meteofrance_wave")}
        for raw in _days.values():
            local(raw, raw.get("offset", 0))
    return _days


def local(raw, offset=0):
    """The stored days were pulled in December 2026 and carry UTC, also in summer. Reports and webcam times are clock time."""
    t = raw["waves"]["W3"]["time"]
    raw["waves"] = {k: fetch.clock(c, offset) for k, c in raw["waves"].items()}
    raw["wind"] = {k: {v: x for v, x in fetch.clock({"time": t, **w}, offset).items() if v != "time"} for k, w in raw["wind"].items()}
    return raw


def day(d):
    f = CACHE / f"{d}.json"
    if d in stored():
        return stored()[d]
    if f.exists():
        raw = json.loads(f.read_text(encoding="utf-8"))
        return local(raw, raw.get("offset", 0))
    lat, lon = fetch.points(fetch.CELLS)
    base = {"timezone": "Europe/Lisbon", "start_date": d, "end_date": d}
    wm = "meteofrance_wave" if d >= "2021-10-01" else "era5_ocean"
    vs = [v for v in fetch.WAVE_VARS if wm != "era5_ocean" or not v.startswith(("secondary", "tertiary"))]
    waves = fetch.get("https://marine-api.open-meteo.com/v1/marine", {"latitude": lat, "longitude": lon, "hourly": ",".join(vs), "models": wm, **base})
    lat, lon = fetch.points(fetch.WIND_SITES)
    host = "https://historical-forecast-api.open-meteo.com/v1/forecast" if d >= "2022-11-24" else "https://archive-api.open-meteo.com/v1/archive"
    wind = fetch.get(host, {"latitude": lat, "longitude": lon, "hourly": "wind_speed_10m,wind_direction_10m,wind_gusts_10m", "wind_speed_unit": "kmh", **base})
    n = 24
    W = {}
    for k, w in zip(fetch.CELLS, waves):
        h = w["hourly"]
        W[k] = {"time": h["time"], **{f"{v}_meteofrance_wave": h.get(v) or [None] * n for v in fetch.WAVE_VARS}, "wave_height_ncep_gfswave016": [None] * n}
    if wm == "era5_ocean":                           # older years: one combined sea state, no separate swells
        for c in W.values():
            for a, b in (("swell_wave_height", "wave_height"), ("swell_wave_period", "wave_period"), ("swell_wave_direction", "wave_direction")):
                c[f"{a}_meteofrance_wave"] = c[f"{b}_meteofrance_wave"]
    raw = {"model": wm, "offset": waves[0].get("utc_offset_seconds", 0), "waves": W, "sea": {"sagres": {"time": waves[0]["hourly"]["time"]}},
           "wind": {k: {f"{v}_best_match": w["hourly"][v] for v in ("wind_speed_10m", "wind_direction_10m", "wind_gusts_10m")} for k, w in zip(fetch.WIND_SITES, wind)}}
    CACHE.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(raw, separators=(",", ":")), encoding="utf-8")
    time.sleep(.3)
    return local(raw, raw["offset"])


def hours(t):
    if not t:
        return range(9, 17)
    if t == "morning":
        return range(8, 12)
    if t == "afternoon":
        return range(13, 17)
    h = int(t[:2])
    a = max(7, min(h - 1, 16))
    return range(a, a + 3)


def main(since="2021-10-01", online=False):
    recs = json.loads((ROOT / "research/past_observations.json").read_text(encoding="utf-8"))
    known = {s["id"] for s in model.load_spots()}
    for r in recs:
        r["spot"] = {"zavial": "zavial-beach"}.get(r["spot"], r["spot"])
    recs = [r for r in recs if r["spot"] in known and r["date"] >= since]
    dates = sorted({r["date"] for r in recs if r["date"] in stored() or (CACHE / f"{r['date']}.json").exists() or online})
    recs = [r for r in recs if r["date"] in dates]
    with ThreadPoolExecutor(3) as ex:
        raws = dict(zip(dates, ex.map(day, dates)))
    runs, out = {}, []
    for r in recs:
        raw = raws[r["date"]]
        if raw["waves"]["W3"]["wave_height_meteofrance_wave"][12] is None:
            continue
        run = runs.setdefault(r["date"], model.run(raw))
        rows = [run["hours"][r["spot"]][h] for h in hours(r.get("time"))]
        off = raw["waves"]["W3"]
        out.append({"date": r["date"], "spot": r["spot"], "seen": r.get("face_m_est"), "said": round(sum(x["raw_face"] for x in rows) / len(rows), 2),
                    "offshore": [off["wave_height_meteofrance_wave"][12], off["swell_wave_period_meteofrance_wave"][12], off["wave_direction_meteofrance_wave"][12]],
                    "wind": [round(rows[0]["wind"]), round(rows[0]["wdir"])], "best_fit": max(max(x["fit"].values()) for x in rows),
                    "quality": r.get("quality_1to5"), "reliability": r.get("reliability"), "text": r.get("size_text"), "model": raw["model"]})
    (ROOT / "data/backtest_result.json").write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8")
    pairs = [o for o in out if o["seen"]]
    print(len(out), "records replayed,", len(pairs), "with a size")
    lg = lambda p: math.log(max(.15, p["seen"]) / max(.15, p["said"]))
    err = lambda f: (st.mean(abs(p["seen"] - p["said"] * f(p)) for p in pairs),
                     sum(abs(math.log(max(.15, p["seen"]) / max(.15, p["said"] * f(p)))) < .30 for p in pairs) / len(pairs))
    show = lambda n, r: print(f"{n:<44} mean miss {r[0]:.2f} m, within 30%: {r[1]:.0%}")

    def spot_factor(p, held_out=True):
        """Shrunk per-spot factor relative to the photo bias, learned without the day being tested."""
        P = [q for q in pairs if not held_out or q["date"] != p["date"]]
        own = [lg(q) for q in P if q["spot"] == p["spot"]]
        return math.exp((sum(own) - len(own) * math.log(PHOTO)) / (len(own) + 4)) if own else 1.0

    show("model as it stands", err(lambda p: 1))
    show("allowing for photos favouring good waves", err(lambda p: PHOTO))
    show("plus spot factors, tested on unseen days", err(lambda p: PHOTO * spot_factor(p)))
    others = lambda p: [q["seen"] for q in pairs if q["spot"] == p["spot"] and q["date"] != p["date"]] or [q["seen"] for q in pairs if q["date"] != p["date"]]
    show("baseline: always say the spot's usual size", err(lambda p: st.mean(others(p)) / max(.15, p["said"])))
    for s in sorted({p["spot"] for p in pairs}):
        P = [p for p in pairs if p["spot"] == s]
        print(f"  {s:<16} n={len(P):<3} seen/said x{math.exp(st.mean(map(lg, P))):.2f}  factor to use x{spot_factor(P[0], False):.2f}")
    return {s: round(spot_factor(next(p for p in pairs if p["spot"] == s), False), 2) for s in {p["spot"] for p in pairs}}


def choice():
    """On days a guide posted a good session: where does the model rank the beach he chose, out of all spots?

    0% = the model's first choice, 50% = no better than chance.
    """
    recs = [r for r in json.loads((ROOT / "research/past_observations.json").read_text(encoding="utf-8")) if r["date"] >= "2021-10-01" and (r.get("quality_1to5") or 4) >= 3]
    popular, res = {}, []
    for r in recs:
        r["spot"] = {"zavial": "zavial-beach"}.get(r["spot"], r["spot"])
        popular[r["spot"]] = popular.get(r["spot"], 0) + 1
    for r in recs:
        if r["date"] not in stored() or r["spot"] not in {s["id"] for s in model.load_spots()}:
            continue
        run = model.run(stored()[r["date"]])
        hs = [h for h in hours(r.get("time"))]
        score = {k: max(sum(v[h]["fit"][lv] for h in hs) / len(hs) for lv in ("advanced", "expert")) for k, v in run["hours"].items()}
        order = sorted(score, key=score.get, reverse=True)
        pop = sorted(score, key=lambda k: popular.get(k, 0), reverse=True)
        res.append((order.index(r["spot"]) / (len(order) - 1), score[r["spot"]], pop.index(r["spot"]) / (len(pop) - 1), r, order[:3]))
    print(f"{len(res)} good sessions. Chosen beach ranked by the model: median {st.median(x[0] for x in res):.0%} from the top; "
          f"in our top 5 of {len(order)}: {sum(x[0] <= 4 / 25 for x in res) / len(res):.0%}, top half: {sum(x[0] <= .5 for x in res) / len(res):.0%}. "
          f"Rated 5 or better: {sum(x[1] >= 5 for x in res) / len(res):.0%}, rated under 2 (we would have missed it): {sum(x[1] < 2 for x in res) / len(res):.0%}")
    return res


if __name__ == "__main__":
    main()
    choice()
