from pm import *; import pickle
rows,_=pickle.load(open("lab/feat.pkl","rb")); old=np.array([r["said"] for r in rows if r["seen"] is not None])
D=Data(SZ); a=D.said(); print("max log diff twin vs engine",np.abs(np.log(a/old)).max(),np.abs(np.log(a/old)).mean())
seen=np.array([r["face_m_est"] for r in SZ]); ok=seen>.45; era=np.array([st[r["date"]]["model"]=="era5_ocean" for r in SZ])
from collections import defaultdict
def show(n,s):
    g=np.log(seen/1.16/np.maximum(.15,s)); 
    for nm,m in (("all",ok),("mf",ok&~era),("era5",ok&era)):
        x=g[m]; print(f"{n:<34}{nm:<5} n={m.sum()} gap {np.exp(np.abs(x).mean())-1:.3f} unbiased {np.exp(np.abs(x-np.median(x)).mean())-1:.3f} bias {np.exp(x.mean()):.2f} sd {x.std():.3f} within30 {(np.abs(x)<.3).mean():.2f}")
show("now",a)
show("missing energy, as total",Data(SZ,rest="total").said()); show("missing energy, vector",Data(SZ).said())
show("ERA5 period 1.19/1.31",Data(SZ,era_t=1.19/1.31).said()); show("fill ERA5 bay cells",Data(SZ,fillS=True).said())
D2=Data(SZ,era_t=1.19/1.31,fillS=True); show("all repairs",D2.said())
b=D2.said()
for i,r in enumerate(SZ):
    if abs(math.log(b[i]/a[i]))>.12: print(r["date"],r["spot"],"seen",r["face_m_est"],"was %.2f now %.2f"%(a[i],b[i]))
