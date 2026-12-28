import sys,os,math,json,inspect; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,"engine")
import model,bench,numpy as np
src=inspect.getsource(model.left_over); raw=model.load(); day=[i for i,t in enumerate(raw["sea"]["sagres"]["time"]) if 8<=int(t[11:13])<=17]
def face(): r=model.run(raw); return np.array([[max(.1,r["hours"][s][i]["raw_face"]) for i in day] for s in r["hours"]])
model.left_over=lambda *a:None; model._cache.clear(); F0=face(); o=bench.sheet("2021-10-01","2025-06-30",verbose=False); print("none",{k:o[k] for k in("typical_gap","bias","scatter","rank","top5","missed")})
P="max(5.0, min(18.0, t))"; whole="period * TOTAL_PEAK"; near="max(.7 * period * TOTAL_PEAK, min(1.4 * period * TOTAL_PEAK, t))"
for th in (.05,.1,.15,.2):
    for nm,p in (("difference",P),("within -30/+40% of whole",near),("whole sea",whole)):
        exec(src.replace(".05 * whole",f"{th} * whole").replace(P,p),model.__dict__); model._cache.clear(); o=bench.sheet("2021-10-01","2025-06-30",verbose=False); d=np.log(face()/F0)
        print(f"over {th:.0%}, period {nm:<26}",{k:o[k] for k in("typical_gap","bias","scatter","rank","top5","missed")},"| live: over 10%% in %.1f%%, max %+.0f%%"%(100*(abs(d)>.1).mean(),100*(math.exp(d.max())-1)))
