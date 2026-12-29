"""After the verdict: what the remaining miss is made of, where the two models differ, who is right there. Explains, does not choose."""
import itertools, sys
from judge import *
P, D = "P", "sim_D"; key = np.char.add(SPOT.astype(str), WHO.astype(str))

def cen(n, m):
    x = SEEN - SAID[n]; x = x.copy()
    for k in set(key[m]):
        q = m & (key == k); x[q] -= x[q].mean()
    return x

print("1. Webcams, level removed: variance of log(seen/said)")
for n in (P, D):
    x = cen(n, CAM); same, day, off = [], [], []
    for d in set(DAY[CAM]):
        i = np.nonzero(CAM & (DAY == d))[0]
        for a, b in itertools.combinations(i, 2):
            (same if SPOT[a] == SPOT[b] else day if REG[a] == REG[b] else off).append((x[a], x[b]))
    v = x[CAM].var(); c = lambda p: np.mean([a * b for a, b in p]) if p else np.nan
    rr = np.array([a - b for a, b in same]); print(f"   {n:<6} total {v:.3f} (sd {v ** .5:.2f}); two readers, same beach and day (n={len(same)}): they differ by sd {rr.std():.2f}, so one reading is good to {rr.std() / 2 ** .5:.2f}; shared by both readers {c(same):.3f}; shared by beaches of one coast that day (n={len(day)}) {c(day):.3f}, of different coasts (n={len(off)}) {c(off):.3f}")
m = CAM | REPORT
print("2. Do the models differ enough to matter? sd of log(D/P) within a beach:", {g: round(float(np.std(np.concatenate([(SAID[D] - SAID[P])[CAM & (SPOT == s)] - (SAID[D] - SAID[P])[CAM & (SPOT == s)].mean() for s in set(SPOT[CAM & (REG == g)])]))), 2) for g in ("west", "sagres", "south")})
print("3. seen/said per beach (geometric mean), cams and reports"); print(f"   {'':<18} cams  n   P    D     reports n   P    D")
for s in dict.fromkeys(SPOT[m]):
    a, b = CAM & (SPOT == s), REPORT & (SPOT == s); f = lambda n, q: math.exp((SEEN - SAID[n])[q].mean()) if q.any() else float("nan")
    print(f"   {s:<18} {a.sum():>5} {f(P, a):5.2f} {f(D, a):5.2f}   {b.sum():>5} {f(P, b):5.2f} {f(D, b):5.2f}")
print("4. Where they differ by more than 20% within a beach (level removed): who is closer?")
for tag, q in (("cams", CAM), ("reports", REPORT)):
    df = SAID[D] - SAID[P]; e = df.copy()
    for k in set(key[q]):
        j = q & (key == k); e[j] -= np.median(e[j])
    for g in ("west", "sagres", "south"):
        for nm, z in (("D bigger", e > .18), ("D smaller", e < -.18)):
            j = q & (REG == g) & z
            if j.sum() > 4:
                a, b = np.abs(centre(SEEN - SAID[P], q))[j], np.abs(centre(SEEN - SAID[D], q))[j]
                print(f"   {tag} {g} {nm}: n={j.sum()} typical swell {np.nanmedian(DIR[j]):.0f} deg {np.nanmedian(TP[j]):.0f} s; P {a.mean():.2f} D {b.mean():.2f}; D closer in {np.mean(b < a):.0%}")
