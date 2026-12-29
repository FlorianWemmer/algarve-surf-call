"""The patch as it would run: webcams at their real small weight, reports as looks by eye."""
import sys,io,contextlib; sys.path.insert(0,'WORK/smallbays/work')
with contextlib.redirect_stdout(io.StringIO()): from replay import *
import statistics as st
KS={s['id']:s for s in spots}
def run(t,f,cam):
    learn.SPOT_SD={k:v*f for k,v in base[0].items()}
    try:
        H=[(r['spot'],max(-1.2,min(1.2,r['gap'])),t['n']-r['n'],(learn.cam_noise(KS[r['spot']]) if cam and r['kind']=='cam' else 1.6),r['n']) for r in rows if 1<=t['n']-r['n']<=21]
        return learn.posterior(H,spots,'height',t['n'])[t['spot']] if H else 0.
    finally: learn.SPOT_SD=dict(base[0])
S=[s for s in K if K[s]['region']!='west']; kk=('guide','film','report','cam')
T=[t for t in rows if t['spot'] in S and own(t,1,21,kk)]
for cam in(1,0):
    a={id(t):run(t,1,cam) for t in T}; b={id(t):run(t,.5,cam) for t in T}
    for n,q in(('all',T),('people or film looked within 21 days',[t for t in T if own(t,1,21,('guide','film','report'))])):
        for nm,p,z in(('now against none',a,{id(t):0. for t in T}),('patch against none',b,{id(t):0. for t in T}),('patch against now',b,a)):
            w=[(t,abs(t['gap']-z[id(t)])-abs(t['gap']-p[id(t)])) for t in q]; c,d=boot(w,lambda v:st.mean(x for _,x in v)); print('webcams at real weight' if cam else 'webcams like eyes',n,len(q),nm,f"{100*st.mean(x for _,x in w):+.1f} [{100*c:+.1f}, {100*d:+.1f}]")
