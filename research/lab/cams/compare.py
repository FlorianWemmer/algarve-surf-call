import sys, json, math, pathlib, statistics as st, random
R = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(R / "engine"))
import backtest, model
obs = json.load(open(R / "out/cam_observations.sealed.json"))
runs, rows = {}, []
for r in obs:
    if r["face_m"] is None: continue
    d = r["date"]
    if d not in runs: runs[d] = model.run(backtest.day(d))
    H = runs[d]["hours"][{"monte-clerigo": "vale-figueira"}.get(r["spot"], r["spot"])]
    t = int(r["time"][:2]) + int(r["time"][3:]) / 60
    a = int(t); f = t - a
    g = lambda k: H[a][k] * (1 - f) + H[a + 1][k] * f
    off = backtest.day(d)["waves"]["W3" if r["spot"] in ("arrifana", "amado", "monte-clerigo") else "SW"]
    rows.append({**r, "said": g("raw_face"), "period": g("period"), "tide": g("tide"), "trend": H[a]["trend"], "wind": g("wind"), "wdir": H[a]["wdir"], "ws": g("ws"),
                 "hs": off["wave_height_meteofrance_wave"][a], "dir": off["wave_direction_meteofrance_wave"][a]})
json.dump(rows, open(R / "out/cam_vs_model.json", "w"), indent=1)
lg = lambda r: math.log(max(.2, r["face_m"]) / max(.2, r["said"]))
def corr(x, y):
    if len(x) < 4: return float("nan")
    mx, my = st.mean(x), st.mean(y); return sum((a-mx)*(b-my) for a, b in zip(x, y)) / math.sqrt(sum((a-mx)**2 for a in x) * sum((b-my)**2 for b in y))
def rank(v):
    o = sorted(range(len(v)), key=v.__getitem__); r = [0]*len(v)
    for i, j in enumerate(o): r[j] = i
    return r
def daymean(P):                                  # several frames of one day count once
    D = {}
    for r in P: D.setdefault(r["date"], []).append(r)
    return [{"date": d, "face_m": math.exp(st.mean(math.log(max(.2, x["face_m"])) for x in v)), "said": math.exp(st.mean(math.log(max(.2, x["said"])) for x in v))} for d, v in D.items()]
if __name__ == "__main__":
    print("spots in model:", sorted(runs[next(iter(runs))]["hours"]))
    for s in ("arrifana", "amado", "praia-da-rocha", "mareta", "luz-beach", "monte-clerigo", "meia-praia"):
        P = [r for r in rows if r["spot"] == s]
        D = daymean(P)
        L = [lg(x) for x in D]; m = st.mean(L); se = st.stdev(L) / math.sqrt(len(L))
        x, y = [d["said"] for d in D], [d["face_m"] for d in D]
        slope = st.mean([0]) if False else corr([math.log(max(.2,a)) for a in x], [math.log(max(.2,b)) for b in y]) * st.stdev([math.log(max(.2,b)) for b in y]) / st.stdev([math.log(max(.2,a)) for a in x])
        print(f"{s:<15} frames {len(P):<3} days {len(D):<3} seen/said x{math.exp(m):.2f} (x{math.exp(m-1.96*se):.2f}-{math.exp(m+1.96*se):.2f}) sd {st.stdev(L):.2f}  r {corr(x,y):.2f} rank {corr(rank(x),rank(y)):.2f} log-slope {slope:.2f} mean seen {st.mean(y):.2f} said {st.mean(x):.2f}")
