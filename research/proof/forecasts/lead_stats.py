"""How much worse is the size known k days ahead than with hindsight, on webcam days? 95% intervals by resampling weeks.
usage: venv/python -I lead_stats.py lead_rows.json"""
import json, sys, math, collections as C, datetime as dt
import numpy as np
rows = json.load(open(sys.argv[1]))
LEADS = sorted({int(k) for r in rows for k in r["said"]})
lg = lambda seen, said: math.log(max(.15, seen) / max(.15, said))
week = lambda d: dt.date.fromisoformat(d).isocalendar()[:2]
# one value per beach-day and reader-averaged: mean log error of the readings
def table(sel, leads):
    bd = C.defaultdict(lambda: C.defaultdict(list))
    for r in sel:
        if all(str(k) in r["said"] for k in leads):
            for k in leads:
                bd[(r["date"], r["spot"])][k].append(lg(r["seen"], r["said"][str(k)]))
    keys = sorted(bd)
    E = np.array([[np.mean(bd[key][k]) for k in leads] for key in keys])
    wk = np.array([hash(week(key[0])) for key in keys])
    return keys, E, wk
def stats(E):
    b = E.mean(0); sd = E.std(0, ddof=1); rms = np.sqrt((E ** 2).mean(0))
    return b, sd, rms
def boot(E, wk, f, n=2000, seed=1):
    rng = np.random.default_rng(seed); W = np.unique(wk); idx = {w: np.where(wk == w)[0] for w in W}
    out = []
    for _ in range(n):
        pick = np.concatenate([idx[w] for w in rng.choice(W, len(W))])
        out.append(f(E[pick]))
    out = np.array(out); return np.percentile(out, [2.5, 97.5], axis=0)
for name, sel in (("all webcam readings", rows), ("west coast (arrifana, amado, monte-clerigo)", [r for r in rows if r["spot"] in ("arrifana", "amado", "monte-clerigo")]),
                  ("south coast", [r for r in rows if r["spot"] not in ("arrifana", "amado", "monte-clerigo")]),
                  ("winter Nov-Mar (direction and period also at lead)", [r for r in rows if r["date"][5:7] in ("11", "12", "01", "02", "03")]),
                  ("Apr-Oct (height only at lead)", [r for r in rows if r["date"][5:7] not in ("11", "12", "01", "02", "03")])):
    keys, E, wk = table(sel, LEADS)
    if len(keys) < 8:
        continue
    b, sd, rms = stats(E)
    print(f"\n== {name}: {len(keys)} beach-days, {len(set(k[0] for k in keys))} days, {len(np.unique(wk))} weeks")
    print("lead  bias(log)  scatter SD  RMS    | SD minus hindsight [95%]      extra error sqrt(SD^2-SD0^2)")
    dsd = lambda X: X.std(0, ddof=1) - X.std(0, ddof=1)[0]
    ext = lambda X: np.sqrt(np.maximum(0, X.var(0, ddof=1) - X.var(0, ddof=1)[0]))
    ci, ce = boot(E, wk, dsd), boot(E, wk, ext)
    for j, k in enumerate(LEADS):
        print(f"{k:>4}  {b[j]:+.3f}     {sd[j]:.3f}      {rms[j]:.3f}  | {sd[j]-sd[0]:+.3f} [{ci[0][j]:+.3f},{ci[1][j]:+.3f}]   {math.sqrt(max(0, sd[j]**2-sd[0]**2)):.3f} [{ce[0][j]:.3f},{ce[1][j]:.3f}]")
# offshore input itself: log(Hs lead / Hs fresh) at the Sines point, 11 UTC, on those days
dd = {}
for r in rows:
    dd[r["date"]] = r["off_hs_11utc"]
print("\noffshore Hs at Sines, 11 UTC, same days: SD of log(lead/fresh), mean")
for k in LEADS[1:]:
    v = np.array([math.log(o[str(k)] / o["0"]) for o in dd.values() if o.get(str(k)) and o.get("0")])
    print(f" lead {k}: n={len(v)} SD {v.std(ddof=1):.3f} mean {v.mean():+.3f}")
# months
print("\nreadings by month:", dict(sorted(C.Counter(r["date"][:7] for r in rows).items())))
