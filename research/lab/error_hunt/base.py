import os,sys,json,math
os.environ["SURF_DEFAULT_TASTE"]="1"
sys.path.insert(0,"WORK/refit/engine")
import numpy as np, model, backtest, tide
from datetime import datetime,timedelta
recs=json.load(open(backtest.ROOT/"research/past_observations.json"))
SP={s["id"]:s for s in model.load_spots()}
VW=json.loads((backtest.ROOT/"data/geo/exposure.json").read_text())
R=[]
for r in recs:
    r=dict(r); r["spot"]={"zavial":"zavial-beach"}.get(r["spot"],r["spot"])
    if r["date"] in backtest.stored() and r["spot"] in SP: R.append(r)
def basis(r):
    b=r.get("face_basis") or ""
    if b.startswith("photo with"): return "photo"
    if b.startswith("text wording plus"): return "text+photo"
    if b.startswith("reported"): return "press"
    if b.startswith("text"): return "text"
    return "none"
