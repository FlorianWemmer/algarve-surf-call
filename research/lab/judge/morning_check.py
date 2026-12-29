"""Does a look at other beaches earlier the same day improve the size at a beach?  python3 research/lab/judge/morning_check.py
Only tracked files. Whole days left out, each beach's and reader's own level fitted without them (asked for by Lorenz's agent)."""
import collections, json, math, os, random, statistics as st, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[3]; sys.path.insert(0, str(ROOT / "engine")); os.environ["SURF_DEFAULT_TASTE"] = "1"
import backtest, model
K, D, RR, V = {s["id"] for s in model.load_spots()}, backtest.stored(), {}, []
for c in json.loads((ROOT / "research/cam_archive.json").read_text(encoding="utf-8")):
    if c["face_m"] and c["spot"] in K and c["spot"] != "beliche" and c["date"] in D:
        r = RR.setdefault(c["date"], model.run(D[c["date"]])); t = int(c["time"][:2]) + int(c["time"][3:]) / 60; x = r["hours"][c["spot"]][min(23, round(t))]
        if not x["gone"] and x["raw_face"] > .5: V.append((c["date"], c["spot"], c["reader"], t, math.log(max(.3, c["face_m"]) / x["raw_face"])))
N2 = .18 ** 2                                                      # reading one picture
def level(rows):
    g, m = collections.defaultdict(list), st.mean(r[4] for r in rows)
    for r in rows: g[r[1], r[2]].append(r[4])
    return lambda s, w: (sum(g[s, w]) + 2 * m) / (len(g[s, w]) + 2)       # few readings: pulled to the mean
def rows(which):
    out = []
    for d in sorted({v[0] for v in V}):
        lv, day = level([v for v in V if v[0] != d]), [v for v in V if v[0] == d]
        for s in {v[1] for v in day}:
            own = sorted(v for v in day if v[1] == s)[0] if which == "earlier" else None
            mine = [own] if own else [v for v in day if v[1] == s]; t0 = min(v[3] for v in mine)
            oth = collections.defaultdict(list)
            for v in day:
                if v[1] != s and (which != "earlier" or v[3] < t0): oth[v[1]].append(v[4] - lv(v[1], v[2]))
            if len(oth) >= 3: out.append((d, st.mean(v[4] - lv(s, v[2]) for v in mine), st.mean(st.mean(o) for o in oth.values()), len(oth)))
    return out
gap = lambda e: 100 * (math.exp(.8 * math.sqrt(max(1e-6, st.mean(x * x for x in e) - N2))) - 1)
for which in ("same day", "earlier"):
    X = rows(which)
    if len(X) < 10: print(which, "too few", len(X)); continue
    use = lambda x: x[3] * .027 / (x[3] * .027 + .065) * x[2]       # exactly what engine/learn.py does
    days = sorted({x[0] for x in X}); rnd = random.Random(1); B = []
    for _ in range(1000):
        w = [x for d in rnd.choices(days, k=len(days)) for x in X if x[0] == d]; B.append(gap([x[1] for x in w]) - gap([x[1] - use(x) for x in w]))
    B.sort(); print(f"{which:<9} {len(X):>3} beach-days on {len(days)} days: typical miss {gap([x[1] for x in X]):.1f}% -> {gap([x[1] - use(x) for x in X]):.1f}%, gain {B[500]:.1f} points [{B[25]:.1f}, {B[975]:.1f}]")
