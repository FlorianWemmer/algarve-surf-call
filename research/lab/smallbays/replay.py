"""Replay: we saw a beach some days ago. How much of that surprise should still count today?  Raw gaps, engine/learn.py's own formula, only earlier days known."""
import sys; sys.path.insert(0,'WORK/smallbays/work')
from rules import *
import learn,collections
from datetime import date
o=lambda d:date.fromisoformat(d).toordinal(); spots=model.load_spots(); base=(dict(learn.SPOT_SD),learn.SWELL,dict(learn.SD['height']))
rows=[]; D=collections.defaultdict(list)
for r in R:
    if r['new'] and not r['kind'].startswith('own') and not(r['kind']=='cam' and r['spot']=='beliche'): D[(r['spot'],r['date'],r['kind'])].append(r)
for (s,d,k),v in D.items(): rows.append(dict(spot=s,date=d,kind=k,n=o(d),gap=st.mean(map(gap,v)),region=v[0]['region'],week=v[0]['week']))
rows.sort(key=lambda r:r['n'])
def predict(t,spot_sd,swell,tau,kinds):
    H=[(r['spot'],max(-1.2,min(1.2,r['gap'])),t['n']-r['n'],1.6,r['n']) for r in rows if 1<=t['n']-r['n']<=21 and r['kind'] in kinds]
    if not H: return 0.
    learn.SPOT_SD={'sagres':spot_sd*.34/.4,'south':spot_sd}; learn.SWELL=swell; sc=1/tau
    H=[(a,b,c,n,k*sc) for a,b,c,n,k in H]
    try: return learn.posterior(H,spots,'height',t['n']*sc)[t['spot']]
    finally: learn.SPOT_SD,learn.SWELL=dict(base[0]),base[1]
VAR={'as now (spot .40, passing .12)':(.40,.12,1),'half: spot .20':(.20,.12,1),'spot .10':(.10,.12,1),'mostly passing: spot .10, passing .30, 2 days':(.10,.30,2),'spot .20, passing .30, 2 days':(.20,.30,2)}
def own(t,a,b,kinds): return [r for r in rows if r['spot']==t['spot'] and a<=t['n']-r['n']<=b and r['kind'] in kinds]
G7=('beliche','barranco','ingrina','zavial-beach','zavial-point','cabanas-velhas','burgau')
for name,tk,hk,g in(('7 bays, guide+film+report',('guide','film','report'),('guide','film','report'),G7),('south webcams',('cam',),('cam',),[s for s in K if K[s]['region']!='west']),('all Sagres+south, any source',('guide','film','report','cam'),('guide','film','report','cam'),[s for s in K if K[s]['region']!='west'])):
    for cond,lo in(('seen 2-21 days before',0),('and it was off by over .25',.25)):
        T=[t for t in rows if t['spot'] in g and t['kind'] in tk and (h:=own(t,2,21,hk)) and not own(t,1,1,hk) and abs(h[-1]['gap'])>lo]
        if len(T)<10: print(name,cond,'n',len(T)); continue
        print(f"\n{name}, {cond}: n={len(T)}, {len({t['week'] for t in T})} weeks, miss without learning {st.mean(abs(t['gap']) for t in T):.3f}")
        P={n:{id(t):predict(t,*v,hk) for t in T} for n,v in VAR.items()}
        for n,p in P.items():
            v=[(t,abs(t['gap'])-abs(t['gap']-p[id(t)])) for t in T]; a,b=boot(v,lambda v:st.mean(x for _,x in v)); q=P['as now (spot .40, passing .12)']; w=[(t,abs(t['gap']-q[id(t)])-abs(t['gap']-p[id(t)])) for t in T]; c,d=boot(w,lambda v:st.mean(x for _,x in v))
            print(f"  {n:46} gain x100 against none {100*st.mean(x for _,x in v):+.1f} [{100*a:+.1f}, {100*b:+.1f}] | against now {100*st.mean(x for _,x in w):+.1f} [{100*c:+.1f}, {100*d:+.1f}]")
