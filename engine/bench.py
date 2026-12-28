"""One number sheet for every change to the model:  python3 engine/bench.py [first day] [last day]

Size: how far predicted set waves are from what people reported (sizes read off photos count 16% high, see backtest.py).
Choice: where the beach a guide chose ranks in our list that day, and how we rate it. Lower rank is better.
Flat: how often we promise a wave (0.6 m or more) where people reported flat or tiny.
"""
import json, math, os, statistics as st, sys
from pathlib import Path

os.environ["SURF_DEFAULT_TASTE"] = "1"
import backtest, model


def sheet(first="2012-01-01", last="2099-01-01", records=None, verbose=True):
    recs = records or json.loads((backtest.ROOT / "research/past_observations.json").read_text(encoding="utf-8"))
    spots = {s["id"]: s for s in model.load_spots()}
    runs, size, choice, flat = {}, [], [], []
    for r in recs:
        spot = {"zavial": "zavial-beach"}.get(r["spot"], r["spot"])
        if spot not in spots or not first <= r["date"] <= last or r["date"] not in backtest.stored():
            continue
        run = runs.setdefault(r["date"], model.run(backtest.stored()[r["date"]]))
        hs = [h for h in backtest.hours(r.get("time")) if h < 24]
        said = st.mean(run["hours"][spot][h]["raw_face"] for h in hs)
        seen = r.get("face_m_est")
        if seen is not None and seen <= .45:
            flat.append(said >= .6)
        elif seen:
            size.append((spot, spots[spot]["region"], math.log(seen / backtest.PHOTO / max(.15, said))))
        if (r.get("quality_1to5") or 4) >= 3:
            score = {k: max(st.mean(v[h]["fit"][lv] for h in hs) for lv in ("advanced", "expert")) for k, v in run["hours"].items()}
            order = sorted(score, key=score.get, reverse=True)
            choice.append((order.index(spot) / (len(order) - 1), score[spot]))
    out = {"records": len(size), "typical_gap": round(math.exp(st.mean(abs(g) for *_, g in size)) - 1, 3), "within_30": round(sum(abs(g) < .3 for *_, g in size) / len(size), 3),
           "bias": round(math.exp(st.mean(g for *_, g in size)), 3), "scatter": round(st.pstdev(g for *_, g in size), 3),
           "rank": round(st.mean(x for x, _ in choice), 3), "top5": round(sum(x <= 4 / 25 for x, _ in choice) / len(choice), 3), "missed": round(sum(v < 2 for _, v in choice) / len(choice), 3),
           "flat": f"{sum(flat)}/{len(flat)}"}
    for reg in ("west", "sagres", "south"):
        g = [x for _, r, x in size if r == reg]
        if g:
            out[reg] = f"n={len(g)} gap {math.exp(st.mean(map(abs, g))) - 1:.2f} bias x{math.exp(st.mean(g)):.2f}"
    if verbose:
        print(json.dumps(out, indent=1))
    return out


if __name__ == "__main__":
    sheet(*sys.argv[1:3])
