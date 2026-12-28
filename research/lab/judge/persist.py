import os; os.environ['WANT']='1'
src=open('WORK/hidden/noise2.py').read(); src=src[:src.index("print(len(E)")]; exec(src)
import datetime as dt
B=collections.defaultdict(lambda:collections.defaultdict(list)); [B[e[2]][e[0]].append(e[4]) for e in E]
M={d:{s:st.mean(v) for s,v in x.items()} for d,x in B.items()}; days=sorted(M); print(len(days),'days, beaches per day',round(st.mean(len(x) for x in M.values()),1))
corr=lambda p:(st.correlation([a for a,_ in p],[b for _,b in p]) if len(p)>5 else float('nan'))
for lag in(1,2,3,5,7):
    own=[];oth=[]
    for d in days:
        n=(dt.date.fromisoformat(d)+dt.timedelta(days=lag)).isoformat()
        if n in M:
            for s,v in M[d].items():
                for t,w in M[n].items(): (own if s==t else oth).append((v,w))
    print(f"  {lag} day(s) later: same beach r={corr(own):+.2f} (n={len(own)}), other beaches r={corr(oth):+.2f} (n={len(oth)})")
# the gain: tell today's error at a beach from the other beaches seen the same morning, or from everything seen the day before; shrunk, whole days left out
def gain(name,seen):
    X=[]
    for d in days:
        for s,v in M[d].items():
            o=seen(d,s)
            if o: X.append((d,v,st.mean(o),len(o)))
    if len(X)<15: return print(name,'too few',len(X))
    out=[]
    for d in {x[0] for x in X}:
        tr=[x for x in X if x[0]!=d]; b=sum(x[1]*x[2] for x in tr)/sum(x[2]**2 for x in tr); out+=[(abs(x[1]),abs(x[1]-b*x[2]),x[1],x[1]-b*x[2]) for x in X if x[0]==d]
    n2=.18**2; g=lambda k:100*(math.exp(.8*math.sqrt(max(1e-6,st.mean(o[k]**2 for o in out)-n2)))-1); print(f"  {name:<46} n={len(X):<4} model gap {g(2):.0f}% -> {g(3):.0f}%  (weight {b:.2f})")
prev=lambda k:lambda d,s:[v for j in range(1,k+1) for t,v in M.get((dt.date.fromisoformat(d)-dt.timedelta(days=j)).isoformat(),{}).items()]
gain('other beaches, same morning',lambda d,s:[v for t,v in M[d].items() if t!=s]); gain('at least 3 other beaches, same morning',lambda d,s:(lambda o:o if len(o)>=3 else [])([v for t,v in M[d].items() if t!=s]))
gain('everything seen the day before',prev(1)); gain('everything seen on the two days before',prev(2)); gain('same beach the day before',lambda d,s:[M[(dt.date.fromisoformat(d)-dt.timedelta(days=1)).isoformat()][s]] if s in M.get((dt.date.fromisoformat(d)-dt.timedelta(days=1)).isoformat(),{}) else [])
# does the shared error depend on what we know in advance?
F={'height':lambda o:math.log(max(.5,o['hs'])/2),'period':lambda o:((o['tp'] or 12)-12)/3,'direction':lambda o:((o['dir'] or 310)-310)/20}
Y=[(st.mean(M[d].values()),RR[d]['offshore']['SW'][11]) for d in days if len(M[d])>=2]
for n,f in F.items(): print(f"  day error against {n}: r={corr([(f(o),y) for y,o in Y]):+.2f} (n={len(Y)})")
