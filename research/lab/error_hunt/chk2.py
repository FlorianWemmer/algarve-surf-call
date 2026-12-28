from pm import *
m=model; runs={}; S=[r for r in SZ]; tw=Data(S).said(); e=[]
for r in S:
    x=runs.setdefault(r["date"],model.run(st[r["date"]])); e.append(np.mean([x["hours"][r["spot"]][h]["raw_face"] for h in backtest.hours(r.get("time")) if h<24]))
print("twin vs engine, max log diff",np.abs(np.log(tw/np.array(e))).max())
