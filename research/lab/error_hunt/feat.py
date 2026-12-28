from base import *
import pickle
def build():
    runs={}; rows=[]
    for r in R:
        d=r["date"]; raw=backtest.stored()[d]
        if d not in runs: runs[d]=model.run(raw)
        run=runs[d]; s=SP[r["spot"]]; off=run["offshore"]
        hs=[h for h in backtest.hours(r.get("time")) if h<24]
        H=[]
        for h in hs:
            x=run["hours"][s["id"]][h]
            if s["region"]=="west":
                tr,_=model.trains(raw["waves"][s["cell"]],h,off["W3"][h]); loc=[]
            else:
                tr,_=model.trains(raw["waves"]["SW"],h,off["SW"][h])
                loc,_=model.trains(raw["waves"][s["cell"]],h,{"k":1.0,"peak":off["W3"][h]["peak"]})
            H.append(dict(h=h,tr=tr,loc=loc,face=x["raw_face"],per=x["period"],tf=x["tide"],trend=x["trend"],wind=x["wind"],gust=x["gust"],wdir=x["wdir"],ws=x["ws"],sector=x["sector"],fit=x["fit"]))
        w3=raw["waves"]["SW" if s["region"]!="west" else "W3"]; m=hs[len(hs)//2]
        g=lambda k:w3[k+"_meteofrance_wave"][m]
        rows.append(dict(date=d,spot=s["id"],region=s["region"],seen=r.get("face_m_est"),q=r.get("quality_1to5"),basis=basis(r),stype=r["source_type"],rel=r["reliability"],
            era="era5" if raw["model"]=="era5_ocean" else "mf",month=int(d[5:7]),H=H,said=float(np.mean([h["face"] for h in H])),hs=g("wave_height"),dir=g("wave_direction"),tm=g("wave_period"),
            per=float(np.mean([h["per"] for h in H])),tf=float(np.mean([h["tf"] for h in H])),trend=float(np.mean([h["trend"] for h in H])),ws=float(np.mean([h["ws"] for h in H])),wind=float(np.mean([h["wind"] for h in H])),
            timed=bool(r.get("time")),size_text=r.get("size_text"),wind_text=r.get("wind_text"),src=r.get("source"),
            onsh=float(np.mean([h["wind"]*math.cos(math.radians(model.angdiff(h["wdir"],s["facing"]))) for h in H]))))
    return rows,runs
if __name__=="__main__":
    rows,runs=build()
    pickle.dump((rows,runs),open(os.path.dirname(__file__)+"/feat.pkl","wb"))
    S=[r for r in rows if r["seen"] is not None]
    print(len(rows),len(S),"flat",[(r["date"],r["spot"],r["seen"],round(r["said"],2)) for r in S if r["seen"]<=.45])
