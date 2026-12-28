import sys,os,math; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,"engine")
import model, numpy as np
raw=model.load(); lo=model.left_over; w=model.wrap
def old(spot,d,t): return min(1.0,model.lerp(d,spot["wrap"])*spot.get("wrap_scale",1)*model.lerp(t,model.WRAP_PERIOD))
def go(a,b): model.left_over=lo if a else (lambda *x:None); model.wrap=w if b else old; return model.run(raw)
def cmp(nm,A,B):
    day=[i for i,t in enumerate(A["times"]) if 8<=int(t[11:13])<=17]; ids=[s["id"] for s in A["spots"] if s["region"]!="west"]
    d=np.array([[math.log(max(.1,B["hours"][s][i]["raw_face"])/max(.1,A["hours"][s][i]["raw_face"])) for i in day] for s in ids]); q=np.array([[B["hours"][s][i]["fit"]["advanced"]-A["hours"][s][i]["fit"]["advanced"] for i in day] for s in ids])
    print(f"{nm}: south+Sagres face mean {100*d.mean():+.1f}%, over 10% in {100*(abs(d)>.1).mean():.1f}% of daylight spot-hours, range {100*(math.exp(d.min())-1):+.0f}..{100*(math.exp(d.max())-1):+.0f}%, score moves over 1 point {100*(abs(q)>1).mean():.1f}%")
o=go(0,0); cmp("north fix alone",o,go(0,1)); cmp("left-over after north fix",go(0,1),go(1,1))
n=0;tot=0
for i in range(len(raw["waves"]["SW"]["time"])):
    for h,t,d in model.trains(raw["waves"]["SW"],i,o["offshore"]["SW"][i])[0]: tot+=1; n+=d<20
print("trains from 0-20 deg in the live file:",n,"of",tot)
