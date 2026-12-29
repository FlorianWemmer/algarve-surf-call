"""Should a day's correction be one factor for the whole coast or one per side?  python3 research/lab/judge/coasts.py"""
import sys,collections,statistics as st,math,random
from pathlib import Path
src=(Path(__file__).parent/'morning_check.py').read_text(encoding='utf-8')
exec(src.split("def rows(which)")[0])
W={"arrifana","arrifana-point","vale-figueira","bordeira","carrapateira-left","amado","cordoama","castelejo","ponta-ruiva","telheiro","tonel","monte-clerigo"}
print("readings",len(V),collections.Counter(v[1] for v in V).most_common())
X=[]
for d in sorted({v[0] for v in V}):
    lv,day=level([v for v in V if v[0]!=d]),[v for v in V if v[0]==d]
    m=collections.defaultdict(list)
    for v in day: m[v[1]].append(v[4]-lv(v[1],v[2]))
    m={s:st.mean(x) for s,x in m.items()}
    for s in m:
        same=[m[o] for o in m if o!=s and (o in W)==(s in W)]; other=[m[o] for o in m if (o in W)!=(s in W)]
        X.append((d,s,m[s],same,other))
def corr(p):
    a,b=zip(*p); ma,mb=st.mean(a),st.mean(b)
    return sum((x-ma)*(y-mb) for x,y in p)/math.sqrt(sum((x-ma)**2 for x in a)*sum((y-mb)**2 for y in b))
for name,i in (("same coast",3),("other coast",4)):
    p=[(x[2],st.mean(x[i])) for x in X if x[i]]
    days=sorted({x[0] for x in X if x[i]}); rnd=random.Random(1); B=[]
    for _ in range(500):
        q=[(x[2],st.mean(x[i])) for d in rnd.choices(days,k=len(days)) for x in X if x[0]==d and x[i]]; B.append(corr(q))
    B.sort(); print(name,len(p),"beach-days,",len(days),"days, corr %.2f [%.2f, %.2f]"%(corr(p),B[12],B[487]))
rms=lambda e: math.sqrt(st.mean(z*z for z in e))
T=[x for x in X if len(x[3])+len(x[4])>=3]
k=lambda n: n*.027/(n*.027+.065)
opts={"none":lambda x:0,"mean, in use":lambda x:k(len(x[3]+x[4]))*st.mean(x[3]+x[4]),"median":lambda x:k(len(x[3]+x[4]))*st.median(x[3]+x[4]),
 "own coast only":lambda x:k(len(x[3]))*st.mean(x[3]) if x[3] else 0,
 "other coast at a third":lambda x:(lambda n:n*.027/(n*.027+.065))(len(x[3])+len(x[4])/3)*(sum(x[3])+sum(x[4])/3)/(len(x[3])+len(x[4])/3)}
days=sorted({x[0] for x in T}); print(len(T),"beach-days on",len(days))
base=opts["mean, in use"]
for n,f in opts.items():
    rnd=random.Random(2); B=[]
    for _ in range(1000):
        w=[x for d in rnd.choices(days,k=len(days)) for x in T if x[0]==d]; B.append(rms([x[2]-f(x) for x in w])-rms([x[2]-base(x) for x in w]))
    B.sort(); print(f"{n:<24} rms {rms([x[2]-f(x) for x in T]):.3f}  against in use {100*B[500]:+.1f} [{100*B[25]:+.1f}, {100*B[975]:+.1f}]")
