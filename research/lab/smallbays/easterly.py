"""Are the south beaches bigger than the model when an easterly blows?  python3 research/lab/smallbays/easterly.py"""
import collections, json, math, os, random, statistics as st, sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[3]; sys.path.insert(0,str(ROOT/"engine")); os.environ["SURF_DEFAULT_TASTE"]="1"
import backtest, model
S={"mareta","martinhal","luz-beach","meia-praia","praia-da-rocha"}
D,RR,V=backtest.stored(),{},[]
for c in json.loads((ROOT/"research/cam_archive.json").read_text()):
    if c["face_m"] and c["spot"] in S and c["date"] in D:
        r=RR.setdefault(c["date"],model.run(D[c["date"]])); i=min(23,round(int(c["time"][:2])+int(c["time"][3:])/60)); x=r["hours"][c["spot"]][i]
        if x["gone"] or x["raw_face"]<=.2: continue
        w=[r["hours"][c["spot"]][j] for j in range(max(0,i-6),i+1)]
        east=st.mean((q["wind"] or 0)*max(0,math.cos(math.radians((q["wdir"] or 0)-100))) for q in w)
        parts=x["parts"]; e=sum(h*h for h,_,_ in parts) or 1
        V.append((c["date"],c["spot"],c["reader"],math.log(max(.2,c["face_m"])/x["raw_face"]),east,x["tp"] if "tp" in x else x.get("period"),x["raw_face"]))

V=[v for v in V if v[5]]
N2=.18**2
def fit(T,cols,ridge=3.0):
    # level per beach and reader (pulled to the mean) and ridge slopes, alternating
    b=[0.0]*len(cols)
    for _ in range(25):
        res=[v[3]-sum(x*c(v) for x,c in zip(b,cols)) for v in T]; g=collections.defaultdict(list); m=st.mean(res)
        for v,r in zip(T,res): g[v[1],v[2]].append(r)
        L=lambda s,w:(sum(g[s,w])+2*m)/(len(g[s,w])+2)
        for k,c in enumerate(cols):
            y=[v[3]-L(v[1],v[2])-sum(x*d(v) for j,(x,d) in enumerate(zip(b,cols)) if j!=k) for v in T]
            b[k]=sum(c(v)*q for v,q in zip(T,y))/(sum(c(v)**2 for v in T)+ridge*.2)
    return b,L
P=lambda v:math.log(v[5]/11); E=lambda v:v[4]/10; Z=lambda v:math.log(max(.2,v[6])/.8)
M={"as it is":[], "period":[P], "east wind":[E], "both":[P,E], "size only":[Z], "size and period":[Z,P], "size and east":[Z,E]}
days=sorted({v[0] for v in V}); random.Random(3).shuffle(days); folds=[set(days[i::10]) for i in range(10)]
R={}
for n,c in M.items():
    e=[]
    for f in folds:
        b,L=fit([v for v in V if v[0] not in f],c)
        e+=[(v[0],v[3]-L(v[1],v[2])-sum(x*k(v) for x,k in zip(b,c)),v[4]) for v in V if v[0] in f]
    R[n]=e; b,_=fit(V,c)
    print(f"{n:<16} rms {math.sqrt(st.mean(x[1]**2 for x in e)):.3f}  easterly days {math.sqrt(st.mean(x[1]**2 for x in e if x[2]>=10)):.3f}  slopes",[round(x,2) for x in b])
ds=sorted(days); rnd=random.Random(1)
for n in list(M)[1:]:
    B=[]
    A=collections.defaultdict(list); C=collections.defaultdict(list)
    for x in R["as it is"]: A[x[0]].append(x[1]**2)
    for x in R[n]: C[x[0]].append(x[1]**2)
    for _ in range(1000):
        w=rnd.choices(ds,k=len(ds)); k=sum(len(A[d]) for d in w); B.append(math.sqrt(sum(sum(C[d]) for d in w)/k)-math.sqrt(sum(sum(A[d]) for d in w)/k))
    B.sort(); print(f"{n:<16} against as it is {100*B[500]:+.1f} [{100*B[25]:+.1f}, {100*B[975]:+.1f}]")
