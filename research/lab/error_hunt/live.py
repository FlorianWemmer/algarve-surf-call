import sys,os,math; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,"engine")
import model, numpy as np
raw=model.load(); a=model.run(raw); f=model.left_over; cnt=[0,0]
def spy(*x):
    r=f(*x); cnt[0]+=1; cnt[1]+=r is not None; return r
model.left_over=spy; model.run(raw); model.left_over=lambda *x:None; b=model.run(raw)
day=[i for i,t in enumerate(a["times"]) if 8<=int(t[11:13])<=17]
d=np.array([[math.log(max(.1,a["hours"][s][i]["raw_face"])/max(.1,b["hours"][s][i]["raw_face"])) for i in day] for s in a["hours"]])
s=np.array([[a["hours"][s][i]["fit"]["advanced"]-b["hours"][s][i]["fit"]["advanced"] for i in day] for s in a["hours"]])
print("live file",a["times"][0],a["times"][-1],"calls with a leftover %.1f%%"%(100*cnt[1]/cnt[0]),"| face change: mean %+.1f%%, spot-hours over 5%%: %.1f%%, max %+.0f%%"%(100*d.mean(),100*(np.abs(d)>.05).mean(),100*(math.exp(d.max())-1)),"| score change over .5: %.1f%%"%(100*(abs(s)>.5).mean()))
A=sorted(((d[si,k],s_,i) for si,s_ in enumerate(a["hours"]) for k,i in enumerate(day)),reverse=True)
seen=set()
model.left_over=f
for v,s_,i in A[:0]+A:
    if (s_,i//24) in seen: continue
    seen.add((s_,i//24)); 
    if len(seen)>9: break
    sp=[x for x in a["spots"] if x["id"]==s_][0]; c=raw["waves"]["SW" if sp["region"]!="west" else sp["cell"]]; g=lambda k:c[k+"_meteofrance_wave"][i]
    print(s_,a["times"][i],"%.2f -> %.2f"%(b["hours"][s_][i]["raw_face"],a["hours"][s_][i]["raw_face"]),"total",g("wave_height"),g("wave_direction"),g("wave_period"),"parts",[(g(q+"_height"),g(q+"_direction"),g(q+"_period")) for q in("swell_wave","secondary_swell_wave","wind_wave")],"left",[tuple(round(z,1) for z in t) for t in model.trains(c,i,{"k":1,"peak":1.31})[0]][-1])
