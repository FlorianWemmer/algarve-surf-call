import sys,os,math; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,"engine")
import model,bench,numpy as np
raw=model.load(); day=[i for i,t in enumerate(raw["sea"]["sagres"]["time"]) if 8<=int(t[11:13])<=17]; T0=model.trains; LO=model.left_over; bay={"S1","S2","S3","S4","S5","S6"}
def face(): r=model.run(raw); return np.array([[max(.1,r["hours"][s][i]["raw_face"]) for i in day] for s in r["hours"]])
def show(nm):
    model._cache.clear(); o=bench.sheet("2021-10-01","2025-06-30",verbose=False); d=np.log(face()/F0); print(f"{nm:<44}",{k:o[k] for k in("typical_gap","bias","scatter","rank","top5","missed","sagres","south")},"| live over 10%% in %.1f%%, max %+.0f%%"%(100*(abs(d)>.1).mean(),100*(math.exp(d.max())-1)))
model.left_over=lambda *a:None; F0=face(); model.left_over=LO; show("as built")
def tr(cell,i,off):      # the local call is the only one with k exactly 1.0 and just two keys
    if set(off)=={"k","peak"}:
        model.left_over=lambda *a:None; r=T0(cell,i,off); model.left_over=LO; return r
    return T0(cell,i,off)
model.trains=tr; show("no left-over from bay cells")
def tr2(cell,i,off):
    if set(off)=={"k","peak"}:
        model.left_over=lambda *a:(lambda r:r if r and 90<=r[2]<=200 else None)(LO(*a)); r=T0(cell,i,off); model.left_over=LO; return r
    return T0(cell,i,off)
model.trains=tr2; show("bay left-over only from 90-200 deg")
