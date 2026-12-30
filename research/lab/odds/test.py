"""Stated odds against outcomes on webcam days, tune+dev only (final not opened).  python3 research/lab/odds/test.py   (a few seconds; table.json beside it). Variants fixed before the first run:
now   = model.honest as it is: half way to (.4 good, .3 wasted) on every hour
raw   = model.odds as it comes
floor = the same pull as now, but faded out on hours the engine calls hopeless: pull x min(1, good/.15), and for wasted x min(1, (1-wasted)/.15)
.15 is the sceptic's own line for 'contested' hours, chosen before this test."""
import json, glob, random, collections, sys
import os
T = [r for r in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'table.json')))['rows'] if r['split'] in ('tune', 'dev')]
MIN = {"beginner": 3.5, "intermediate": 3.5, "advanced": 3.0, "expert": 3.0}
def now(g, w): return .5 * g + .5 * .4, .5 * w + .5 * .3
def raw(g, w): return g, w
def floor(g, w):
    pg, pw = .5 * min(1, g / .15), .5 * min(1, (1 - w) / .15)
    return g + pg * (.4 - g), w + pw * (.3 - w)
V = {'now': now, 'raw': raw, 'floor': floor}
weeks = sorted({r['week'] for r in T}); rnd = random.Random(3); draws = [rnd.choices(weeks, k=len(weeks)) for _ in range(1000)]
def table(sel, k):
    out = {}
    for lv in MIN:
        S = [r for r in T if lv in r['raw'] and lv in r['seen'] and sel(r, lv)]
        if not S: continue
        wk = collections.defaultdict(list)
        for r in S: wk[r['week']].append(r)
        def score(rows, f):
            return sum((V[f](*r['raw'][lv][:2])[k] - r['seen'][lv][k]) ** 2 for r in rows) / max(1, len(rows))
        res = {f: score(S, f) for f in V}
        def diff(a, b):
            bs = sorted((lambda rows: score(rows, a) - score(rows, b))([r for w in d for r in wk.get(w, [])]) for d in draws)
            return f"{score(S, a) - score(S, b):+.3f} [{bs[25]:+.3f},{bs[974]:+.3f}]"
        stated = {f: sum(V[f](*r['raw'][lv][:2])[k] for r in S) / len(S) for f in V}
        came = sum(r['seen'][lv][k] for r in S) / len(S)
        out[lv] = (len(S), len({r['week'] for r in S}), came, stated, res, diff('now', 'floor'), diff('raw', 'floor'))
    return out
for k, name in ((0, 'GOOD'), (1, 'WASTED')):
    for label, sel in (('all hours', lambda r, lv: True), ('hours the page shows (score >= minimum)', lambda r, lv: r['said'][lv] >= MIN[lv]),
                       ('contested (raw good >= .15)', lambda r, lv: r['raw'][lv][0] >= .15), ('top band (stated now >= .4)', lambda r, lv: now(*r['raw'][lv][:2])[0] >= .4)):
        print(f"\n{name} | {label} | Brier: now / raw / floor | Brier now-floor and raw-floor, + means floor better [95% by weeks]")
        for lv, (n, nw, came, st, res, d1, d2) in table(sel, k).items():
            print(f"  {lv:<12} n {n:>3} weeks {nw:>2} came {came:.2f} | stated now {st['now']:.2f} raw {st['raw']:.2f} floor {st['floor']:.2f} | {res['now']:.3f} {res['raw']:.3f} {res['floor']:.3f} | {d1} | {d2}")
