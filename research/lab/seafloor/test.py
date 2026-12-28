"""Fair comparison: today's model carries spot factors and log corrections that were tuned to it. Strip or relearn them for every variant."""
import json, math, os, statistics as st, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "engine"))
os.environ["SURF_DEFAULT_TASTE"] = "1"
import backtest, model

FIRST, LAST = "2012-01-01", "2025-06-30"
RECS = [r for r in json.loads((backtest.ROOT / "research/past_observations.json").read_text()) if FIRST <= r["date"] <= LAST and (r.get("face_m_est") or 0) > .45 and r["date"] in backtest.stored()]


def logs(mode, tuned=True, table=None, blend=None):
    """[(spot, region, date, ln seen/said)]"""
    model.SEAFLOOR = mode; model._cache.clear()
    if table is not None:
        model.TRANSFER = table
    load = model.load_spots
    def spots():
        s = load()
        for q in s if not tuned else []:
            q["factor"] = 1.0
            if "wrap_scale" in q: q["wrap_scale"] = 1.0
            q["floor_scale"] = 1.0
        return s
    model.load_spots = spots
    runs, out = {}, []
    reg = {s["id"]: s["region"] for s in load()}
    try:
        for r in RECS:
            spot = {"zavial": "zavial-beach"}.get(r["spot"], r["spot"])
            if spot not in reg: continue
            run = runs.setdefault(r["date"], model.run(backtest.stored()[r["date"]]))
            said = st.mean(run["hours"][spot][h]["raw_face"] for h in backtest.hours(r.get("time")) if h < 24)
            out.append((spot, reg[spot], r["date"], math.log(r["face_m_est"] / backtest.PHOTO / max(.15, said))))
    finally:
        model.load_spots = load
    return out


def line(name, g):
    f = lambda v: f"{math.exp(st.mean(map(abs, v))) - 1:.3f}"
    by = lambda reg: [x for _, r, _, x in g if r == reg]
    v = [x for *_, x in g]
    print(f"{name:<34} gap {f(v)}  bias {math.exp(st.mean(v)):.2f}  scatter {st.pstdev(v):.3f}  within30 {sum(abs(x) < .3 for x in v) / len(v):.2f} | west {f(by('west'))} sagres {f(by('sagres'))} south {f(by('south'))}")


def loso(g, regional=False):
    """One scale for all (or per region), learned from the other spots only."""
    def k(s, r):
        o = [x for a, b, _, x in g if a != s and (not regional or b == r)]
        return st.median(o)
    return [(s, r, d, x - k(s, r)) for s, r, d, x in g]


def lodo(g, n0=4):
    """Shrunk factor per spot on top of the regional one, learned from the other days only (what backtest.py does)."""
    out = []
    for s, r, d, x in g:
        reg = st.mean(b for a, q, e, b in g if q == r and e != d)
        own = [b - reg for a, q, e, b in g if a == s and e != d]
        out.append((s, r, d, x - reg - (sum(own) / (len(own) + n0) if own else 0)))
    return out


def report(name, g):
    line(name + ", as is", g); line(name + ", leave-spot-out scale", loso(g)); line(name + ", per region", loso(g, True)); line(name + ", spot factors, unseen days", lodo(g)); print()


if __name__ == "__main__":
    for m in ("off", "trace", "blend-all"):
        report(m + " tuned", logs(m))
        report(m + " bare", logs(m, tuned=False))
    a, b, c = (logs(m, tuned=False) for m in ("off", "trace", "blend-all"))
    print("median ln(seen/said) per spot, bare: old, traced, blend")
    for s in dict.fromkeys(x[0] for x in sorted(a, key=lambda x: x[1])):
        q = [[x[3] for x in g if x[0] == s] for g in (a, b, c)]
        print(f"  {s:<16} n={len(q[0]):<3}", "  ".join(f"x{math.exp(st.mean(v)):.2f} sd {st.pstdev(v):.2f}" for v in q))
