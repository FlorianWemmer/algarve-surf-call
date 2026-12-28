import json, math, statistics as st, pathlib, itertools, random
rows = json.load(open(pathlib.Path(__file__).parent / "cam_vs_model.json"))
lg = lambda r: math.log(max(.2, r["face_m"]) / max(.2, r["said"]))
S = lambda s: [r for r in rows if r["spot"] == s]
print("--- frames"); 
for r in rows: print(f'{r["spot"][:9]:<9} {r["date"]} {r["time"]} seen {r["face_m"]:.1f} said {r["said"]:.2f} x{math.exp(lg(r)):.2f} close {r["closing_out"]} tide {r["tide"]:.2f}{"+" if r["trend"]>0 else "-"} T {r["period"]:.0f} hs {r["hs"]} dir {r["dir"]} wind {r["wind"]:.0f}/{r["wdir"]:.0f} conf {r["confidence"]}')
print("--- same day repeatability")
for s in ("arrifana", "amado", "praia-da-rocha"):
    D = {}
    for r in S(s): D.setdefault(r["date"], []).append(r)
    res = []
    for d, v in D.items():
        if len(v) > 1:
            m = st.mean(math.log(x["face_m"]) for x in v); res += [(math.log(x["face_m"]) - m) for x in v]
            print(s, d, [x["face_m"] for x in v], "said", [round(x["said"], 2) for x in v], "close", [x["closing_out"] for x in v])
    k = sum(len(v) > 1 for v in D.values())
    if res: print("   within-day sd of log size", round(math.sqrt(sum(x * x for x in res) / (len(res) - k)), 2))
print("--- ratio by size said and by tide (west: arrifana, amado)")
for s in ("arrifana", "amado", "praia-da-rocha", "mareta"):
    P = S(s)
    med = sorted(r["said"] for r in P); q1, q2 = med[len(med)//3], med[2*len(med)//3]
    f = lambda Q: f"x{math.exp(st.mean(map(lg, Q))):.2f} n{len(Q)}" if Q else "-"
    print(s, "size terciles", round(q1, 2), round(q2, 2), f([r for r in P if r["said"] < q1]), f([r for r in P if q1 <= r["said"] < q2]), f([r for r in P if r["said"] >= q2]),
          "| tide low", f([r for r in P if r["tide"] < .33]), "mid", f([r for r in P if .33 <= r["tide"] < .67]), "high", f([r for r in P if r["tide"] >= .67]),
          "| conf>=.55", f([r for r in P if r["confidence"] >= .55]))
print("--- close-out share (0 / 1 / 2) by size said x tide")
for s in ("arrifana", "amado", "praia-da-rocha"):
    P = [r for r in S(s) if r["closing_out"] is not None]
    bins = {"arrifana": (0, 1.2, 1.7, 2.2, 3, 9), "amado": (0, 2, 2.6, 3.2, 4, 12), "praia-da-rocha": (0, .7, 1.1, 1.6, 9)}[s]
    for a, b in zip(bins, bins[1:]):
        out = []
        for n, lo, hi in (("low", -1, .33), ("mid", .33, .67), ("high", .67, 2)):
            Q = [r["closing_out"] for r in P if a <= r["said"] < b and lo <= r["tide"] < hi]
            out.append(f"{n} {Q.count(0)}/{Q.count(1)}/{Q.count(2)}")
        Q = [r["closing_out"] for r in P if a <= r["said"] < b]
        print(f"{s:<15} said {a}-{b}: all {Q.count(0)}/{Q.count(1)}/{Q.count(2)}   " + "   ".join(out))
