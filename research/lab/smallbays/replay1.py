import sys,io,contextlib; sys.path.insert(0,'WORK/smallbays/work')
with contextlib.redirect_stdout(io.StringIO()): from replay import *
S=[s for s in K if K[s]['region']!='west']; Wt=[s for s in K if K[s]['region']=='west']; kk=('guide','film','report','cam'); N='as now (spot .40, passing .12)'
def show(name,T,hk=kk,noise=None):
    P={n:{id(t):predict(t,*v,hk) for t in T} for n,v in VAR.items()}; print(f"\n{name}: n={len(T)}, {len({t['week'] for t in T})} weeks, miss without {st.mean(abs(t['gap']) for t in T):.3f}")
    for n,p in P.items():
        v=[(t,abs(t['gap'])-abs(t['gap']-p[id(t)])) for t in T]; a,b=boot(v,lambda v:st.mean(x for _,x in v)); w=[(t,abs(t['gap']-P[N][id(t)])-abs(t['gap']-p[id(t)])) for t in T]; c,d=boot(w,lambda v:st.mean(x for _,x in v)); print(f"  {n:46} against none {100*st.mean(x for _,x in v):+.1f} [{100*a:+.1f}, {100*b:+.1f}] | against now {100*st.mean(x for _,x in w):+.1f} [{100*c:+.1f}, {100*d:+.1f}]")
show('Sagres+south, own beach seen the day before',[t for t in rows if t['spot'] in S and own(t,1,1,kk)])
show('Sagres+south, every target with any own look in 21 days',[t for t in rows if t['spot'] in S and own(t,1,21,kk)])
for y in('2021','2022','2023','2024','2025','2026'):
    T=[t for t in rows if t['spot'] in S and t['date'][:4]==y and own(t,1,21,kk)]
    if len(T)>7:
        p={n:st.mean(abs(t['gap']-predict(t,*VAR[n],kk)) for t in T) for n in(N,'half: spot .20','spot .20, passing .30, 2 days')}; print(y,len(T),{k:round(v,3) for k,v in p.items()},'none',round(st.mean(abs(t['gap']) for t in T),3))
