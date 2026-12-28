"""Does the model beat something simple?  python3 baselines.py [first day] [last day]   (plain Python, about a minute)

Same reports, webcam readings and own sightings for the model and for rules anyone could write on a napkin. Every rule
learns without the month (cams: the week) it is judged on. The model runs as shipped, so its beach factors may have seen
the day: a tie here is a loss. Intervals: 95%, resampling whole days (cams: weeks). "beats" and "loses" need an interval
that leaves zero out. Put this file into engine/ or keep it in a folder beside it.
"""
import json, math, os, random, statistics as st, sys
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE if (HERE / "model.py").exists() else HERE.parent / "engine"))
os.environ["SURF_DEFAULT_TASTE"] = "1"
import backtest, learn, model

ROOT, SPOTS = backtest.ROOT, {s["id"]: s for s in model.load_spots()}
IDS, REGIONS = list(SPOTS), ("west", "sagres", "south")
DRAWS = 1000
_runs, _fits = {}, {}


def run(d):
    if d not in _runs:
        _runs[d] = model.run(backtest.stored()[d])
    return _runs[d]


def sea(raw, region, hours, name="wave_height"):
    v = [raw["waves"]["W3" if region == "west" or name != "wave_height" else "SW"][f"{name}_meteofrance_wave"][h] for h in hours]
    v = [x for x in v if x is not None]
    return st.mean(v) if v else None


def row(day, spot, hours, seen, group, raw, series, floor=.15):
    region = SPOTS[spot]["region"]
    return {"day": day, "spot": spot, "region": region, "group": group, "hour": st.mean(h % 24 for h in hours), "seen": math.log(max(floor, seen)), "said": math.log(max(floor, st.mean(series[h]["raw_face"] for h in hours))),
            "hs": math.log(max(.15, sea(raw, region, hours))), "tm": math.log(sea(raw, region, hours, "wave_period") or 9)}


def reports():
    """(rows with a size, good sessions) from research/past_observations.json"""
    sized, good = [], []
    for r in json.loads((ROOT / "research/past_observations.json").read_text(encoding="utf-8")):
        spot, d = {"zavial": "zavial-beach"}.get(r["spot"], r["spot"]), r["date"]
        if spot not in SPOTS or d not in backtest.stored():
            continue
        hs = [h for h in backtest.hours(r.get("time")) if h < 24]
        if (r.get("face_m_est") or 0) > .45:
            sized.append(row(d, spot, hs, r["face_m_est"] / backtest.PHOTO, d[:7], backtest.stored()[d], run(d)["hours"][spot]))
        if (r.get("quality_1to5") or 4) >= 3:
            good.append({"day": d, "group": d[:7], "spot": spot, "hs": sea(backtest.stored()[d], "west", hs),
                         "rate": {lv: [st.mean(run(d)["hours"][k][h]["fit"][lv] for h in hs) for k in IDS] for lv in ("advanced", "expert")}})
    return sized, good


def cams():
    """One row per beach and day: the mean of its pictures."""
    f, per = ROOT / "research/cam_archive.json", {}
    for c in json.loads(f.read_text(encoding="utf-8")) if f.exists() else []:
        if c["spot"] in SPOTS and c["face_m"] and c["date"] in backtest.stored():
            y, w, _ = date.fromisoformat(c["date"]).isocalendar()
            h = min(23, round(int(c["time"][:2]) + int(c["time"][3:]) / 60))
            per.setdefault((c["spot"], c["date"]), []).append(row(c["date"], c["spot"], [h], c["face_m"], f"{y}-{w}", backtest.stored()[c["date"]], run(c["date"])["hours"][c["spot"]], .3))
    return [{**v[0], **{k: st.mean(x[k] for x in v) for k in ("seen", "said", "hs", "tm", "hour")}} for v in per.values()]


def sightings():
    f, out = ROOT / "data/raw/latest.json", []
    if not f.exists():
        return out
    raw = model.load(f)
    r = model.run(raw)
    for o in learn.entries():
        if o.get("source") == "cam" or o.get("face_m") is None or o["spot"] not in SPOTS or o["date"] not in {t[:10] for t in r["times"]}:
            continue
        a, b = (int(o[k][:2]) + int(o[k][3:5]) / 60 for k in ("from", "to"))
        hs = [i for i, t in enumerate(r["times"]) if t.startswith(o["date"]) and a - 1 < int(t[11:13]) < b] or [r["times"].index(f"{o['date']}T{int(a):02d}:00")]
        if all(raw["waves"]["W3"]["wave_height_meteofrance_wave"][h] is not None for h in hs):
            out.append(row(o["date"], o["spot"], hs, o["face_m"], o["date"], raw, r["hours"][o["spot"]], .25))
    return out


# ---------- the simple rules: each takes training rows and returns a function row -> log size ----------
def level(train, of):
    """Average of of(row) per beach, pulled towards its stretch of coast, and that towards the whole coast (weight 4 each)."""
    pull = lambda v, to: (sum(v) + 4 * to) / (len(v) + 4)
    everything = st.mean(map(of, train))
    region = {g: pull([of(r) for r in train if r["region"] == g], everything) for g in REGIONS}
    beach = {s: pull([of(r) for r in train if r["spot"] == s], region[SPOTS[s]["region"]]) for s in IDS}
    return lambda r: beach[r["spot"]]


def one_size(train):
    m = st.mean(r["seen"] for r in train)
    return lambda r: m


def usual_size(train):
    return level(train, lambda r: r["seen"])


def offshore_region(train):
    k = {g: [r["seen"] - r["hs"] for r in train if r["region"] == g] for g in REGIONS}
    every = st.mean(r["seen"] - r["hs"] for r in train)
    return lambda r: r["hs"] + (sum(k[r["region"]]) + 4 * every) / (len(k[r["region"]]) + 4)


def offshore_beach(train):
    f = level(train, lambda r: r["seen"] - r["hs"])
    return lambda r: r["hs"] + f(r)


def power_law(train):
    """size = beach constant x height^b x period^c, small constants pulled to zero (ridge)."""
    used = sorted({r["spot"] for r in train})
    mh, mt = st.mean(r["hs"] for r in train), st.mean(r["tm"] for r in train)
    x = lambda r: [1, r["hs"] - mh, r["tm"] - mt] + [float(r["region"] == g) for g in REGIONS] + [float(r["spot"] == s) for s in used]
    X, pen = [x(r) for r in train], [1e-6, .5, .5] + [4] * (3 + len(used))
    A, b = [[p if i == j else 0.0 for j in range(len(pen))] for i, p in enumerate(pen)], [0.0] * len(pen)
    for a, r in zip(X, train):
        some = [(i, v) for i, v in enumerate(a) if v]                 # mostly zeros
        for i, v in some:
            b[i] += v * r["seen"]
            for j, u in some:
                A[i][j] += v * u
    w = learn.solve(A, b)
    return lambda r: sum(a * b for a, b in zip(w, x(r)))


RULES = {"one size for every beach": one_size, "the beach's usual size": usual_size, "offshore height x coast constant": offshore_region,
         "offshore height x beach constant": offshore_beach, "beach constant x height^b x period^c": power_law}


def interval(by_day, f=st.mean):
    """95% interval of f over the pooled values, drawing whole days."""
    random.seed(1)
    keys = list(by_day)
    b = sorted(f([v for k in random.choices(keys, k=len(keys)) for v in by_day[k]]) for _ in range(DRAWS))
    return b[int(.025 * DRAWS)], b[int(.975 * DRAWS)]


def gain(pairs):
    """How much smaller the model's typical miss is, from [(miss of the rule, miss of the model)]."""
    return math.exp(st.mean(a for a, _ in pairs)) - math.exp(st.mean(b for _, b in pairs))


def verdict(lo, hi):
    return "model beats it" if lo > 0 else "MODEL LOSES" if hi < 0 else "no proven difference"


def size(name, rows, train=None, unit="day"):
    """rows judged; train: rows the rules may learn from (default: the same set without the row's own group)"""
    if len(rows) < 8:
        return print(f"\n{name}: only {len(rows)} sizes, nothing to say yet")
    miss, teach = {k: [] for k in RULES}, train or rows
    for r in rows:
        key = (id(teach), r["group"])
        if key not in _fits:
            pool = [q for q in teach if q["group"] != r["group"]]
            _fits[key] = {k: rule(pool) for k, rule in RULES.items()}
        for k, rule in _fits[key].items():
            miss[k].append(abs(r["seen"] - rule(r)))
    ours = [abs(r["seen"] - r["said"]) for r in rows]
    group = lambda v: {d: [x for x, r in zip(v, rows) if r[unit] == d] for d in sorted({r[unit] for r in rows})}
    pct = lambda x: f"{math.exp(x) - 1:.0%}"
    lo, hi = interval(group(ours))
    print(f"\n{name}: {len(rows)} sizes, {len({r['day'] for r in rows})} days\n  {'the model as shipped':<38} typical miss {pct(st.mean(ours)):>4} [{pct(lo)}, {pct(hi)}]")
    for k, m in miss.items():
        pairs = list(zip(m, ours))
        lo, hi = interval(group(pairs), gain)
        print(f"  {k:<38} typical miss {pct(st.mean(m)):>4}   model better by {100 * gain(pairs):+.0f} points [{100 * lo:+.0f}, {100 * hi:+.0f}]  {verdict(lo, hi)}")


def yesterday(name, rows):
    """Same beach, also seen the day before, at the closest time of day."""
    number = lambda r: date.fromisoformat(r["day"]).toordinal()
    pairs = {}
    for r in rows:
        before = [q for q in rows if q["spot"] == r["spot"] and number(q) == number(r) - 1]
        if before:
            q = min(before, key=lambda q: abs(q["hour"] - r["hour"]))
            pairs.setdefault(r["group"], []).append((abs(r["seen"] - q["seen"]), abs(r["seen"] - r["said"])))
    every = [p for v in pairs.values() for p in v]
    if len(every) < 3:
        return
    a, b = (math.exp(st.mean(p[k] for p in every)) - 1 for k in (0, 1))
    lo, hi = interval(pairs, gain)
    tail = "too few days for an interval" if len(pairs) < 4 else f"[{100 * lo:+.0f}, {100 * hi:+.0f}]  {verdict(lo, hi)}"
    print(f"  {'yesterday = today (' + str(len(every)) + ' pairs)':<38} typical miss {a:>4.0%}   model on the same days {b:.0%}  {tail}")


# ---------- which beach ----------
def place(score, spot):
    """(share of the list above the chosen beach, chance that it is in the top 5). Ties share their places."""
    own = score[IDS.index(spot)]
    above, same = sum(s > own for s in score), sum(s == own for s in score)
    return (above + (same - 1) / 2) / (len(score) - 1), max(0, min(1, (5 - above) / same))


def choice(name, rows, pool):
    if len(rows) < 8:
        return
    count = {g: [sum(q["spot"] == s for q in pool if q["group"] != g) + .01 for s in IDS] for g in {r["group"] for r in rows}}
    west = [SPOTS[s]["region"] == "west" for s in IDS]
    lists = {"rating: best of advanced and expert": lambda r: [max(a, b) for a, b in zip(*r["rate"].values())], "rating: advanced only": lambda r: r["rate"]["advanced"],
             "the most popular beaches, every day": lambda r: count[r["group"]], "west below 1.8 m outside, else south": lambda r: [c + 1e4 * (w == (r["hs"] < 1.8)) for c, w in zip(count[r["group"]], west)]}
    got = {k: [place(f(r), r["spot"]) for r in rows] for k, f in lists.items()}
    base = got["rating: best of advanced and expert"]
    print(f"\n{name}: {len(rows)} good sessions. Chosen beach in the top 5 of {len(IDS)}; chance {5 / len(IDS):.0%}")
    for k, v in got.items():
        by, diff = {}, {}
        for r, a, b in zip(rows, v, base):
            by.setdefault(r["day"], []).append(a[1]); diff.setdefault(r["day"], []).append(b[1] - a[1])
        (lo, hi), (dl, dh) = interval(by), interval(diff)
        print(f"  {k:<38} top 5 {st.mean(a[1] for a in v):.0%} [{lo:.0%}, {hi:.0%}]  mean place {st.mean(a[0] for a in v):.0%} from the top" + ("" if v is base else f"   {verdict(dl, dh) if k[:6] != 'rating' else 'better than the first' if dh < 0 else 'no proven difference'}"))
    random.seed(2)
    winter = lambda r: r["day"][5:7] in ("11", "12", "01", "02", "03")
    wrong = []
    for _ in range(DRAWS):
        mix = {}
        for s in (True, False):
            k = [i for i, r in enumerate(rows) if winter(r) == s]
            mix |= dict(zip(k, random.sample(k, len(k))))
        f = lists["rating: best of advanced and expert"]
        wrong.append(st.mean(place(f(rows[mix[i]]), r["spot"])[1] for i, r in enumerate(rows)))
    print(f"  {'rating of a wrong day, same season':<38} top 5 {st.mean(wrong):.0%}: today's weather adds {100 * (st.mean(b[1] for b in base) - st.mean(wrong)):+.0f} points (chance of that by luck {sum(w >= st.mean(b[1] for b in base) for w in wrong) / DRAWS:.3f})")


def main(first="2021-10-01", last="2099-01-01"):
    sized, good = reports()
    inside = lambda rows: [r for r in rows if first <= r["day"] <= last]
    size(f"REPORTS {first} on", inside(sized), sized)
    for g in REGIONS:
        size(f"  reports, {g}", [r for r in inside(sized) if r["region"] == g], sized)
    pictures = inside(cams())
    size("WEBCAMS (days nobody chose)", pictures, unit="group")
    yesterday("cams", pictures)
    ours = sightings()
    if ours:
        size("OWN SIGHTINGS (rules learned from the reports)", ours, sized)
        yesterday("own", ours)
        print(f"  only {len({r['day'] for r in ours})} days: do not trust the intervals before ten")
    choice(f"WHICH BEACH {first} on", inside(good), good)


if __name__ == "__main__":
    main(*sys.argv[1:3])
