from base import *
import collections
st=backtest.stored(); print(len(st), min(st),max(st), collections.Counter(d[:4] for d in st))
cached={f[:10] for f in os.listdir(backtest.CACHE)}
miss=[r for r in recs if r["date"] not in st]
print("missing recs",len(miss),"cached",sum(r["date"] in cached for r in miss),"with size",sum(bool(r.get("face_m_est")) for r in miss))
for r in miss[:60]: print(r["date"],r["spot"],r.get("face_m_est"),r.get("quality_1to5"),r["date"] in cached,(r.get("size_text") or "")[:70])
print("stored but not used for a report:",len(set(st)-{r["date"] for r in recs}), "cached not report", len(cached-{r["date"] for r in recs}))
for d in ("2022-01-15","2021-11-20","2020-03-01"):
    d=min((x for x in st if x>=d)); w=st[d]; print(d,w["model"])
    for c in ("W3","SW","S1","S4"): print(c,[(k[:-17],v[12]) for k,v in w["waves"][c].items() if k!="time" and v[12] is not None])
    print({k:[(a,b[12]) for a,b in v.items()] for k,v in list(w["wind"].items())[:2]})
