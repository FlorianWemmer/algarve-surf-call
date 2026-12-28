from base import *
print(len(R), len(recs))
miss=[r["date"] for r in recs if r["date"] not in backtest.stored()]; print("missing days",sorted(set(miss)))
for d in ("2019-01-05","2016-12-16","2022-01-15"):
    if d in backtest.stored():
        w=backtest.stored()[d]; print(d,w["model"])
        for c in ("W3","SW","S1","S4"):
            print(c,{k[:-17]:v[12] for k,v in w["waves"][c].items() if k!="time"})
