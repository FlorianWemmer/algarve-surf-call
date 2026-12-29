import sys; sys.path.insert(0,'WORK/smallbays/work')
from rules import *
import numpy as np
G7=('beliche','barranco','ingrina','zavial-beach','zavial-point','cabanas-velhas','burgau')
F=[r for r in R if r['kind']=='film' and r['new']]
for r in sorted(F,key=lambda r:(r['spot'] not in G7,r['spot'],r['date'])): print(r['date'],r['spot'][:14].ljust(14),'T' if r.get('test')=='True' else '-',f"seen {r['seen']:.2f} said {r['said']:.2f} gap {gap(r):+.2f} H {r['hs_sw']:.1f} dir {r['dirw']:.0f} per {r['per']:.0f} tide {r['tide']:.2f} |",str(r.get('basis'))[:60])
def fit(rows,cols):
    X=np.array([[c(r) for c in cols] for r in rows]); y=np.array([gap(r) for r in rows]); b,*_=np.linalg.lstsq(X,y,rcond=None); return b,y-X@b
one=lambda r:1; g=lambda r:float(r['spot'] in G7); s=lambda r:math.log(r['said']/1.4)
for nm,rows in(('films since 2021',F),('all films',[r for r in R if r['kind']=='film']),('films+own video',F+[r for r in R if r['kind']=='own-video'])):
    for cn,cols in(('bays',[one,g]),('bays + size said',[one,g,s])):
        b,e=fit(rows,cols); ks=sorted({r['spot'] for r in rows}); rnd=random.Random(3); bs=[]
        for _ in range(1500):
            z=[r for k in rnd.choices(ks,k=len(ks)) for r in rows if r['spot']==k]
            if len({g(r) for r in z})>1: bs.append(fit(z,cols)[0][1])
        bs.sort(); print(nm,cn,'coef',np.round(b,2),'bay effect 95% by beach',round(bs[int(.025*len(bs))],2),round(bs[int(.975*len(bs))],2),'rest sd',round(e.std(),2))
