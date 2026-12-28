import sys; sys.path.insert(0, "out")
import json, math, random, statistics as st
import test as t, test2, model
def gaps(g): return [abs(x) for *_, x in g]
def boot(a, b, n=4000):
    """Paired bootstrap over days: chance that b is better than a, and the 80% range of the change in gap."""
    days = sorted({x[2] for x in a}); by = {d: [i for i, x in enumerate(a) if x[2] == d] for d in days}
    A, B, out = gaps(a), gaps(b), []
    random.seed(1)
    for _ in range(n):
        ix = [i for d in random.choices(days, k=len(days)) for i in by[d]]
        out.append(math.exp(st.mean(B[i] for i in ix)) - math.exp(st.mean(A[i] for i in ix)))
    out.sort(); return f"change {out[n // 2]:+.3f} [{out[n // 10]:+.3f}, {out[9 * n // 10]:+.3f}]  better in {sum(x < 0 for x in out) / n:.0%}"
notwest = lambda g: [x for x in g if x[1] != "west"]

def main():
    global old
    old, _ = test2.run("off", use_log=False); ol, _ = test2.run("off")
    print("south + sagres only (n=%d)" % len(notwest(old)))
    print(f"{'':<18}{'bare':>7}{'LOSO':>7}{'LODO':>7}   traced | bare, LOSO, LODO blend")
    f = lambda g: f"{math.exp(st.mean(gaps(notwest(g)))) - 1:7.3f}"
    print(f"{'old':<18}", f(old), f(t.loso(notwest(old))), f(t.lodo(old)))
    for k in "gauss goda smax10 smax75 nolast wide30 raw smooth0 smooth1 base smooth2 smooth3 smooth5 depth5 depth10".split():
        tab = json.loads((model.ROOT / f"out/var_{k}.json").read_text())
        r = [test2.run(m, tab, west=False, use_log=False)[0] for m in ("trace", "blend")]
        print(f"{k:<18}", *[v for g in r for v in (f(g), f(t.loso(notwest(g))), f(t.lodo(g)), "|")])
    tr, _ = test2.run("trace", west=False, use_log=False); bl, _ = test2.run("blend", west=False, use_log=False)
    for n, g in (("traced", tr), ("blend", bl)):
        print(n, "bare   ", boot(notwest(old), notwest(g))); print(n, "LODO   ", boot(notwest(t.lodo(old)), notwest(t.lodo(g))))
        print(n, "LOSO   ", boot(t.loso(notwest(old)), t.loso(notwest(g))))


if __name__ == "__main__":
    main()
