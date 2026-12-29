"""Scores from work/said.json by the rules of out/protocol.md:  python judge.py [opponent] [candidate ...]"""
import json, math, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(ROOT / "engine"))
import tune
J = json.loads((ROOT / "work/said.json").read_text()); R, SAID = J["rows"], {k: np.array(v) for k, v in J["said"].items()}
A = lambda k: np.array([r.get(k, np.nan) for r in R]); KIND, SPOT, DAY, WHO, SEEN, REG = A("kind"), A("spot"), A("day"), A("who"), A("seen").astype(float), A("region")
DIR, TP = np.array([r["dir"] if r["dir"] is not None else np.nan for r in R], float), A("tp").astype(float)
REPORT, CAM = KIND == "old", KIND == "cam"
RNG = np.random.default_rng(1)


def centre(x, m):
    """Without the level of each beach and reader"""
    x = np.array(x); key = np.char.add(SPOT.astype(str), WHO.astype(str))
    for k in set(key[m]):
        q = m & (key == k); x[q] -= np.median(x[q])
    return x


def boot(a, b, m, n=4000):
    """mean miss of a and b over rows m, difference b - a with a 95% interval, share of draws in which b is better; whole days drawn"""
    d = DAY[m]; u, inv = np.unique(d, return_inverse=True); c = np.bincount(inv); x, y = np.bincount(inv, a[m]), np.bincount(inv, b[m])
    k = RNG.integers(0, len(u), (n, len(u))); w = c[k].sum(1); g = (y[k].sum(1) - x[k].sum(1)) / w
    return a[m].mean(), b[m].mean(), *np.percentile(g, (2.5, 97.5)), (g < 0).mean()


def tuned(name, months=True):
    """log size with factors per beach relearned without the month in question"""
    T = A("tuned").astype(float); s = SAID[name]; out = s.copy(); M = np.array([d[:7] for d in DAY])
    for g in sorted(set(M[REPORT | CAM])):
        for sp in set(SPOT[(M == g) & (REPORT | CAM)]):
            q = (SPOT == sp) & (M != g); rep, cam = {}, {}
            for i in np.nonzero(q & REPORT)[0]:
                rep.setdefault(DAY[i], []).append(T[i] - s[i])
            for i in np.nonzero(q & CAM)[0]:
                cam.setdefault(DAY[i], []).append(T[i] - s[i])
            f = math.log(tune.factor(rep if len(rep) > 2 or not cam else None, cam)) if rep or cam else 0
            out[(SPOT == sp) & (M == g)] += f
    return out


def line(tag, a, b, m):
    if m.sum() < 8:
        return print(f"  {tag:<34} n={m.sum()}")
    x, y, lo, hi, p = boot(a, b, m); print(f"  {tag:<34} n={m.sum():>3} days {len(set(DAY[m])):>3}  {x:.3f} -> {y:.3f}  {y - x:+.3f} [{lo:+.3f}, {hi:+.3f}]  better in {p:.0%}")


def bands(a, b, base):
    for g in ("west", "sagres", "south"):
        line(g, a, b, base & (REG == g))
    S = base & (REG != "west")
    for n, m in (("< 290 deg", DIR < 290), ("290-315", (DIR >= 290) & (DIR < 315)), ("> 315", DIR >= 315), ("< 11 s", TP < 11), ("11-14 s", (TP >= 11) & (TP < 14)), ("> 14 s", TP >= 14)):
        line("Sagres + south, " + n, a, b, S & m)


if __name__ == "__main__":
    P, *C = sys.argv[1:] or ["P", "sim_D", "sim_S", "P0"]
    for c in C:
        print(f"\n=== {P} -> {c}: mean |log miss|")
        gap = lambda n, m: np.abs(centre(SEEN - SAID[n], m))
        print(" webcams, level of beach and reader removed"); a, b = gap(P, CAM), gap(c, CAM); line("all", a, b, CAM); bands(a, b, CAM)
        print(" webcams as they are"); a, b = np.abs(SEEN - SAID[P]), np.abs(SEEN - SAID[c]); line("all", a, b, CAM); bands(a, b, CAM) if c == C[0] else None
        print(" reports, as they are"); line("all", a, b, REPORT); [line(g, a, b, REPORT & (REG == g)) for g in ("west", "sagres", "south")]
        print(" reports, one common scale"); s = lambda n: np.abs(SEEN - SAID[n] - np.median((SEEN - SAID[n])[REPORT])); line("all", s(P), s(c), REPORT); bands(s(P), s(c), REPORT)
        print(" tuned, unseen months"); T = A("tuned").astype(float); a, b = np.abs(T - tuned(P)), np.abs(T - tuned(c)); line("reports", a, b, REPORT); [line("  " + g, a, b, REPORT & (REG == g)) for g in ("west", "sagres", "south")]
        line("webcams", a, b, CAM); [line("  " + g, a, b, CAM & (REG == g)) for g in ("west", "sagres", "south")]
        print(" 28 Dec 15:00", "  ".join(f"{SPOT[i]} seen {math.exp(SEEN[i]):.1f}: {math.exp(SAID[P][i]):.2f} -> {math.exp(SAID[c][i]):.2f}" for i in range(len(R)) if KIND[i] in ("video", "eye", "cam28")))
        for k in ("video", "eye", "cam28"):
            m = KIND == k; print(f"   {k}: mean miss {np.abs(SEEN - SAID[P])[m].mean():.2f} -> {np.abs(SEEN - SAID[c])[m].mean():.2f}")
        print(" slope of log(seen/said) in the south and at Sagres, cams and reports: per 3 s of period, per 20 deg towards north")
        for n in (P, c):
            m = (REPORT | CAM) & (REG != "west") & np.isfinite(DIR) & np.isfinite(TP) & (DIR > 240) & (DIR < 350); y = SEEN - SAID[n]; key = np.char.add(SPOT.astype(str), WHO.astype(str)); X = np.c_[(TP - 12) / 3, (DIR - 310) / 20]; Z = X.copy()
            for k in set(key[m]):
                q = m & (key == k); y[q] -= y[q].mean(); Z[q] -= X[q].mean(0)
            days = np.unique(DAY[m]); idx = {d: np.nonzero(m & (DAY == d))[0] for d in days}
            fit = lambda i: np.linalg.lstsq(Z[i], y[i], rcond=None)[0]
            B = np.array([fit(np.concatenate([idx[d] for d in RNG.choice(days, len(days))])) for _ in range(600)]); b0 = fit(np.nonzero(m)[0]); q = np.percentile(B, (2.5, 97.5), 0)
            print(f"   {n:<6} period {b0[0]:+.2f} [{q[0, 0]:+.2f}, {q[1, 0]:+.2f}]   direction {b0[1]:+.2f} [{q[0, 1]:+.2f}, {q[1, 1]:+.2f}]")


def satellite(names):
    """Per beach: rank correlation of foam width and said size on Atlantic days; averaged over beaches; scenes drawn 1000 times"""
    from scipy.stats import rankdata
    m = (KIND == "sat") & (DIR > 225) & (DIR < 350); days = np.unique(DAY[m]); idx = {d: np.nonzero(m & (DAY == d))[0] for d in days}
    def score(i, n, reg):
        v = []
        for sp in SPOTS_:
            j = i[SPOT[i] == sp]
            if REG[j[:1]].tolist() in ([g] for g in reg) and len(j) > 9 and np.ptp(SEEN[j]) > 0:
                v.append(np.corrcoef(rankdata(SEEN[j]), rankdata(SAID[n][j]))[0, 1])
        return np.mean(v)
    SPOTS_ = sorted(set(SPOT[m])); every = np.nonzero(m)[0]; draws = [np.concatenate([idx[d] for d in RNG.choice(days, len(days))]) for _ in range(400)]
    print(f"\n satellite, {len(days)} scenes: mean rank correlation per beach")
    for reg in (("west",), ("sagres",), ("south",)):
        base = [score(i, names[0], reg) for i in draws]
        for n in names:
            g = np.array([score(i, n, reg) for i in draws]) - base; print(f"  {reg[0]:<7}{n:<7} {score(every, n, reg):.3f}   against {names[0]} {np.percentile(g, 2.5):+.3f} to {np.percentile(g, 97.5):+.3f}")


if __name__ == "__main__":
    satellite([P, *C])
