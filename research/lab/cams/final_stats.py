import json, math, statistics as st, pathlib, random
random.seed(1)
rows = json.load(open(pathlib.Path(__file__).parent / "cam_vs_model.json"))
lg = lambda r: math.log(max(.2, r["face_m"]) / max(.2, r["said"]))
def days(P):
    D = {}
    for r in P: D.setdefault(r["date"], []).append(r)
    return D
def gm(P):
    D = days(P); L = [st.mean(map(lg, v)) for v in D.values()]
    return st.mean(L), (st.stdev(L) / math.sqrt(len(L)) if len(L) > 1 else float("nan")), len(L)
def show(n, P):
    if not P: return print(n, "-")
    m, se, k = gm(P); print(f"{n:<46} x{math.exp(m):.2f} (stat {math.exp(m-1.96*se):.2f}-{math.exp(m+1.96*se):.2f}) days {k}")
S = lambda *s: [r for r in rows if r["spot"] in s]
A, M, R = S("arrifana"), S("amado"), S("praia-da-rocha")
print("28 Dec hourly sd(log):", {s: round(st.stdev(math.log(r["face_m"]) for r in S(s) if r["date"] == "2026-12-28"), 2) for s in ("arrifana", "amado", "praia-da-rocha")})
show("arrifana tide<.9", [r for r in A if r["tide"] < .9]); show("arrifana tide>=.9", [r for r in A if r["tide"] >= .9]); show("arrifana tide>=.9, said<3.5", [r for r in A if r["tide"] >= .9 and r["said"] < 3.5])
show("amado tide<.9", [r for r in M if r["tide"] < .9]); show("amado tide>=.9 said<4", [r for r in M if r["tide"] >= .9 and r["said"] < 4])
show("amado said<4", [r for r in M if r["said"] < 4]); show("amado said>=4", [r for r in M if r["said"] >= 4]); show("arrifana conf>=.5", [r for r in A if r["confidence"] >= .5]); show("amado conf>=.5", [r for r in M if r["confidence"] >= .5])
south = S("praia-da-rocha", "luz-beach", "meia-praia", "mareta")
e = {"2026-12-24", "2026-12-25", "2026-12-26"}
for s in ("praia-da-rocha", "luz-beach", "meia-praia", "mareta"):
    show(s + " 24-26 Dec (strong easterly)", [r for r in S(s) if r["date"] in e]); show(s + " other days", [r for r in S(s) if r["date"] not in e])
print("wind 24-26 Dec south:", [(r["spot"][:6], r["date"][-2:], round(r["wind"]), round(r["wdir"])) for r in south if r["date"] in e])
show("rocha said>=.8", [r for r in R if r["said"] >= .8])
# logistic: chance that the whole stretch closes out
def logit(P, k=("ls",)):
    X = [[1, math.log(r["said"])] for r in P]; y = [int(r["closing_out"] == 2) for r in P]; w = [0., 0.]
    for _ in range(60):
        p = [1 / (1 + math.exp(-max(-30, min(30, sum(a*b for a, b in zip(w, x)))))) for x in X]
        g = [sum((yi - pi) * x[j] for x, yi, pi in zip(X, y, p)) - .05 * w[j] * j for j in range(2)]
        h = [[sum(pi * (1 - pi) * x[i] * x[j] for x, pi in zip(X, p)) + (.05 if i == j else 0) for j in range(2)] for i in range(2)]
        det = h[0][0]*h[1][1] - h[0][1]*h[1][0]
        d = [(h[1][1]*g[0] - h[0][1]*g[1]) / det, (h[0][0]*g[1] - h[1][0]*g[0]) / det]
        w = [a + max(-1, min(1, b)) for a, b in zip(w, d)]
    return w
for n, P in (("arrifana", A), ("amado", M)):
    P = [r for r in P if r["closing_out"] is not None]
    w = logit(P); D = days(P); ks = list(D); T = []
    for _ in range(400):
        Q = [r for k in random.choices(ks, k=len(ks)) for r in D[k]]
        if len({r["closing_out"] == 2 for r in Q}) < 2: continue
        v = logit(Q)
        if v[1] > .05: T.append(math.exp(-v[0] / v[1]))
        else: T.append(99)
    T.sort(); print(n, "size said where close-out = 50%:", round(math.exp(-w[0]/w[1]), 1) if w[1] > 0 else None, "slope", round(w[1], 2), "80% range", round(T[int(.1*len(T))], 1), round(T[int(.9*len(T))], 1))
    for lo, hi in ((-1, .33), (.33, .67), (.67, 2)):
        Q = [r for r in P if lo <= r["tide"] < hi]; print("   tide", lo, hi, "frames", len(Q), "days", len(days(Q)), "closing", sum(r["closing_out"] == 2 for r in Q), "days with any", sum(any(x["closing_out"] == 2 for x in v) for v in days(Q).values()))
# leave-one-day-out value of a per-spot factor
b = a = c = 0; n = 0; per = {}
for s in {r["spot"] for r in rows}:
    D = days(S(s)); L = {d: st.mean(map(lg, v)) for d, v in D.items()}; Y = {d: st.mean(math.log(max(.2, r["face_m"])) for r in v) for d, v in D.items()}
    for d in D:
        o = [L[k] for k in L if k != d]; f = sum(o) / (len(o) + 4); u = st.mean(Y[k] for k in Y if k != d)
        x = per.setdefault(s, [0, 0, 0, 0]); x[0] += abs(L[d]); x[1] += abs(L[d] - f); x[2] += abs(Y[d] - u); x[3] += 1
for s, x in per.items(): print(f"{s:<15} days {x[3]:<3} mean miss: model {math.exp(x[0]/x[3])-1:.0%}, with factor {math.exp(x[1]/x[3])-1:.0%}, 'usual size' {math.exp(x[2]/x[3])-1:.0%}")
