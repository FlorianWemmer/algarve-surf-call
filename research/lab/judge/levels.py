"""Beach levels: clip a report day that is almost twice off, or drop it?  python3 research/lab/judge/levels.py . <folder for a cache>   (about 35 s)
Leave one week out, judge on that week's webcams and reports. research/levels.md"""
import sys, os, math, pickle, random, statistics as st, collections
from datetime import date
os.chdir(sys.argv[1]); sys.path.insert(0, 'engine'); import tune, backtest
P = sys.argv[2] + '/gaps.pkl'
if not os.path.exists(P):
    spots, rep, cam, shapes = tune.gaps('2099-01-01'); pickle.dump((list(spots), rep, cam), open(P, 'wb'))
ids, rep, cam = pickle.load(open(P, 'rb'))
wk = lambda d: date.fromisoformat(d).toordinal() // 7
def fac(rep, cam, drop):
    w, m = 1 / tune.PRIOR ** 2, 0.0
    keep = (lambda x: abs(x) <= .6) if drop else (lambda x: True); keepc = keep if drop == 2 else (lambda x: True); odd = lambda x: max(-.6, min(.6, x))
    if rep and len(rep) > 2:
        days = [odd(st.mean(v)) for v in rep.values() if keep(st.mean(v))]
        if days: k = len(days) / tune.REPORT ** 2; w, m = w + k, m + k * st.mean(days)
    if cam:
        dd = {d: v for d, v in cam.items() if keepc(st.mean(x for x, _ in v))}
        if dd:
            days = [odd(st.mean(x for x, _ in v)) for v in dd.values()]
            noise = st.mean(tune.CAM_DAY ** 2 + (0 if d in backtest.stored() else tune.COARSE_DAY ** 2) for d in dd)
            k = 1 / (st.mean(sd for v in dd.values() for _, sd in v) ** 2 + noise / len(days)); w, m = w + k, m + k * st.mean(days)
    return m / w
rows = []
for s in cam:
    for d in set(cam[s]) | set(rep.get(s, {})):
        R = {k: v for k, v in rep.get(s, {}).items() if wk(k) != wk(d)}; C = {k: v for k, v in cam[s].items() if wk(k) != wk(d)}
        f0, f1, f2 = fac(R, C, 0), fac(R, C, 1), fac(R, C, 2)
        for x, _ in cam[s].get(d, []): rows.append((d, s, 'cam', x - f0, x - f1, x - f2))
        for x in rep.get(s, {}).get(d, []): rows.append((d, s, 'report', x - f0, x - f1, x - f2))
for kind in ('cam', 'report'):
    for name in ['all', 'since 2025-07'] + sorted(cam):
        ok = (lambda r: True) if name == 'all' else (lambda r: r[0] >= '2025-07-01') if name.startswith('since') else (lambda r, n=name: r[1] == n)
        I = [r for r in rows if r[2] == kind and ok(r)]
        if len(I) < 8: continue
        g = collections.defaultdict(list); [g[r[0]].append(r) for r in I]; k = sorted(g); rnd = random.Random(1)
        mae = lambda I, j: st.mean(min(abs(r[j]), 1.2) for r in I); D = [[r for d in rnd.choices(k, k=len(k)) for r in g[d]] for _ in range(600)]
        out = []
        for j, n in ((4, 'drop reports'), (5, 'drop both')):
            B = sorted(mae(q, j) - mae(q, 3) for q in D); out.append(f'{n} {B[300]:+.3f} [{B[15]:+.3f}, {B[584]:+.3f}]')
        print(f'{kind:<7}{name:<15} n={len(I):<4} clip {mae(I,3):.3f} | ' + ' | '.join(out))
print('factors: clip / drop reports / drop both:', {s: tuple(round(math.exp(fac(rep.get(s, {}), cam[s], k)), 2) for k in (0, 1, 2)) for s in cam})
