import sys,os,math,json; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,"engine")
import model,bench,inspect
src=inspect.getsource(model.left_over)
def go(nm,a,b,tp=1.15):
    ns=model.__dict__; exec(src.replace(a,b),ns); ns["TOTAL_PEAK"]=tp; model._cache.clear(); o=bench.sheet("2021-10-01","2025-06-30",verbose=False); print(f"{nm:<34}",{k:o[k] for k in("typical_gap","bias","scatter","rank","top5","missed")})
go("as built","",""); go("threshold 0","max(.04, .05 * whole)",".0025"); go("threshold 10%","max(.04, .05 * whole)","max(.09, .1 * whole)"); go("peak 1.05","","",1.05); go("peak 1.25","","",1.25)
go("period of the whole sea","max(5.0, min(18.0, t))","period*TOTAL_PEAK"); go("direction of the whole sea","math.degrees(math.atan2(*arrow)) % 360","direction")
