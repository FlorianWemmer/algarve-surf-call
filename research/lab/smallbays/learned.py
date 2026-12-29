"""Ideas may now learn their number from all other weeks. Level per ruler (film / guide) always learned too, so only the shape of the idea counts."""
import sys; sys.path.insert(0,'WORK/smallbays/work')
from rules import *
import numpy as np
G7=('beliche','barranco','ingrina','zavial-beach','zavial-point','cabanas-velhas','burgau')
pre={}
def lazy(name,f):
    def g(r):
        k=(name,id(r))
        if k not in pre: pre[k]=f(r)
        return pre[k]
    return g
c0=lambda x,a,b:max(a,min(b,x))
FE={'offshore height':lambda r:math.log(r['hs_sw']/2.7),'size we said':lambda r:math.log(max(.3,r['said'])/1.4),'period':lambda r:(c0(r['per'],6,18)-13)/3,'direction':lambda r:c0((r['dirw'] or 305)-305,-40,40)/20,
 'low tide':lambda r:max(0,.5-r['tide'])/.5-.25,'high tide':lambda r:max(0,r['tide']-.5)/.5-.25,'share that gets in':lambda r:math.log(max(.15,r['said'])/model.face_height(r['hs_sw'],r['tp'] or r['per']))+.8,
 'turned 20 deg west':lazy('t',lambda r:resize(r,turn=-20)-.1),'spread 25 deg wider':lazy('w',lambda r:resize(r,wide=25)-.05),'simulation instead of rays':lazy('s',lambda r:max(-1.5,resize(r,table='sim'))),
 'Meteo-France cell':lambda r:(cellsize(r) or .5)-.5,'wave steepness':lambda r:math.log(r['hs_sw']/(1.56*r['per']**2))+4.3,'second swell':lambda r:1-max(h*h*t for h,t,_ in r['trains'])/sum(h*h*t for h,t,_ in r['trains'])-.2,'onshore/any wind':lambda r:r['wind']/20-.5}
rows=[r for r in R if r['new'] and r['spot'] in G7 and r['kind'] in('film','guide','report')]
own=[r for r in R if r['spot'] in G7 and r['kind'] in('own-eye','own-video')]
def X(r,fs): return [1.,float(r['kind'] in('film','own-video','own-eye')),float(r['kind']=='report')]+[float(r['spot']==s) for s in G7]+[f(r) for f in fs]
def ridge(tr,fs,sd=.3):
    A=np.array([X(r,fs) for r in tr]); y=np.array([gap(r) for r in tr]); s2=.28**2; pen=np.diag([s2/1.,s2/.3**2,s2/.3**2]+[s2/.2**2]*len(G7)+[s2/sd**2]*len(fs)); return np.linalg.solve(A.T@A+pen,A.T@y)
def loo(rows,fs,y=None):
    out={}
    for w in {r['week'] for r in rows}:
        b=ridge([r for r in rows if r['week']!=w],fs)
        for r in rows:
            if r['week']==w: out[id(r)]=float(np.dot(X(r,fs),b))
    return out
if __name__=='__main__':
    P0=loo(rows,[]); print(len(rows),'sightings',len({r['week'] for r in rows}),'weeks; miss as is',round(st.mean(abs(gap(r)) for r in rows),3),'levels learned',round(st.mean(abs(gap(r)-P0[id(r)]) for r in rows),3))
    b0=ridge(rows,[]); print('levels: base %.2f film %+.2f report %+.2f'%tuple(b0[:3]),dict(zip(G7,np.round(b0[3:],2))))
    names=list(FE); res={}
    def gains(P,q): return [(r,abs(gap(r)-P0[id(r)])-abs(gap(r)-P[id(r)])) for r in rows if r['kind'] in q]
    for n in names:
        P=loo(rows,[FE[n]]); b=ridge(rows,[FE[n]]); v=gains(P,('film','guide','report')); m=lambda v:st.mean(x for _,x in v); a,c=boot(v,m); vf=gains(P,('film',)); res[n]=m(v)
        # what it says for 28 Dec (never used)
        o=' '.join(f"{r['spot'][:6]} {r['said']*math.exp(float(np.dot(X(r,[FE[n]]),b))):.1f}/{r['seen']:.1f}" for r in own)
        print(f"{n:28} coef {b[-1]:+.2f} gain x100 {100*m(v):+.1f} [{100*a:+.1f}, {100*c:+.1f}] films {100*m(vf):+.1f} | 27-28 Dec said/seen {o}")
    # how good does the best of all ideas look when nothing is there? shuffle the leftovers among weeks
    rnd=random.Random(5); weeks=sorted({r['week'] for r in rows}); best=[]
