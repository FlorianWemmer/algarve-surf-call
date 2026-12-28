from pm import *; import collections
c=collections.defaultdict(list)
for d,w in st.items():
    if w["model"]!="meteofrance_wave": continue
    x=w["waves"]["SW"]; g=lambda k,i:x[k+"_meteofrance_wave"][i] or 0
    fr=[1-sum(g(k+"_height",i)**2 for k in("swell_wave","secondary_swell_wave","wind_wave"))/max(.01,g("wave_height",i)**2) for i in range(8,18)]
    c[d[:4]].append((np.mean(fr),any(v for v in x["secondary_swell_wave_height_meteofrance_wave"])))
for y in sorted(c): a=np.array([q[0] for q in c[y]]); print(y,"days",len(a),"secondary present",sum(q[1] for q in c[y]),"median missing energy %.2f, days >10%%: %.2f"%(np.median(a),(a>.1).mean()))
# MF days fed the ERA5 way: one combined sea state
import copy
mf=[r for r in SZ if st[r["date"]]["model"]=="meteofrance_wave"]
full=Data(mf).said(); 
keep=dict(st)
for d in {r["date"] for r in mf}:
    w=copy.deepcopy(st[d]); w["model"]="era5_ocean"
    for x in w["waves"].values():
        for a in ("height","period","direction"): x[f"swell_wave_{a}_meteofrance_wave"]=x[f"wave_{a}_meteofrance_wave"]; x[f"wind_wave_{a}_meteofrance_wave"]=[None]*24
    st[d]=w
OFF.clear()
for et in (1,1.19/1.31,1.15/1.31):
    one=Data(mf,era_t=et).said(); g=np.log(one/full); print("ERA5-style input on MF days, period x%.2f: log ratio to full input mean %+.3f sd %.3f"%(et*1.31,g.mean(),g.std()))
    seen=np.array([r["face_m_est"] for r in mf]); q=np.log(seen/one); print("   sd of residual",q.std().round(3),"full",np.log(seen/full).std().round(3))
