import sys; sys.path.insert(0,'WORK/smallbays/work')
from rules import *
import numpy as np
G7=('beliche','barranco','ingrina','zavial-beach','zavial-point','cabanas-velhas','burgau')
CAMS=('mareta','martinhal','luz-beach','meia-praia','praia-da-rocha')
one=lambda r:1.; H=lambda r:math.log(r['hs_sw']/2.7); S=lambda r:math.log(max(.3,r['said'])/1.4)
def fit(rows,c,beach=True):
    ks=sorted({r['spot'] for r in rows}) if beach else []
    X=np.array([[c(r)]+([float(r['spot']==k) for k in ks] or [1.]) for r in rows]); y=np.array([gap(r) for r in rows]); b,*_=np.linalg.lstsq(X,y,rcond=None); return b[0]
def line(n,rows,c):
    if len(rows)<6: return
    b=fit(rows,c); ks=sorted({r['week'] for r in rows}); rnd=random.Random(3); bs=[]
    for _ in range(600):
        z=[r for k in rnd.choices(ks,k=len(ks)) for r in rows if r['week']==k]; bs.append(fit(z,c))
    bs.sort(); return f"{b:+.2f} [{bs[15]:+.2f}, {bs[585]:+.2f}] n={len(rows)}"
print('slope of the gap within beaches: per doubling e-fold of offshore height | of the size we said')
new=[r for r in R if r['new']]
for gn,g in(('7 bays',G7),('Tonel',('tonel',)),('other south',CAMS+('porto-de-mos','salema','vau')),('west',[s for s in K if K[s]['region']=='west'])):
    for kn,k in(('film',('film',)),('guide',('guide',)),('film+own at bays',('film','own-video','own-eye')),('cam',('cam',)),('report (unselected)',('report',))):
        rows=[r for r in new if r['spot'] in g and r['kind'] in k and not(k==('cam',) and r['spot']=='beliche')]
        if len(rows)>=6: print(f"{gn:12}{kn:22}",'offshore',line('',rows,H),'| said',line('',rows,S),'| mean gap %+.2f'%st.mean(map(gap,rows)))
print('all years, unselected diary:',line('',[r for r in R if r['kind']=='report' and r['spot'] in G7],H),line('',[r for r in R if r['kind']=='report' and r['spot'] in G7],S))
