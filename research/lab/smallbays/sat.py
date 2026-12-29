"""217 satellite pictures nobody chose for the surf: does the foam at the bays follow the ideas better than what we say now?"""
import sys; sys.path.insert(0,'WORK/smallbays/work')
from lib import *
import numpy as np
S=json.load(open(B+'sat/work/said.json')); M=json.load(open(B+'sat/work/raw_measure.json')); BAD={"cloud","haze","cloud at sea","no waterline","no data"}
G6=('beliche','barranco','ingrina','zavial-beach','cabanas-velhas','burgau'); G3=('beliche','zavial-beach','cabanas-velhas'); OTH=('mareta','martinhal','salema','luz-beach','porto-de-mos','meia-praia','vau','praia-da-rocha'); OPEN=('tonel','amado','cordoama','castelejo','ponta-ruiva','bordeira','vale-figueira','telheiro')
rows=[]
for x in M:
    q=S.get(x['date'])
    if not q or 'width' not in x or set(x['flag'])&BAD or q['src']=='total sea only': continue
    m=q['spots'][x['spot']]
    if not m['k'] or (m['atl'] or 0)<.85 or m['face']<.35: continue
    on=m['wind']*math.cos(math.radians(m['wdir']-K[x['spot']]['facing'])); w=.5*(x['width']+x['width90'])
    at=[p for p in q['trains'] if p[2]>=225 or p[2]<20]; tot=sum(h*h*t for h,t,_ in at) or 1e-9
    rows.append(dict(spot=x['spot'],date=x['date'],y=math.log(max(8,w))-(-.17*(m['period']-11)/3+.05*max(0,on)/10),said=m['face'],z=q['z'],tide=m['tide'],hs=q['hs'],per=m['period'],dir=q['dir'] if q['dir']>180 else q['dir']+360,trains=q['trains'],src=q['src'],w=w))
cl=lambda x,a,b:max(a,min(b,x))
def rs(r,**k): return math.log(max(.1,size(r['spot'],r['trains'],**k))/max(.1,size(r['spot'],r['trains'])))
FE={'offshore height (log)':lambda r:math.log(r['hs']/2.7),'period per 3 s':lambda r:(cl(r['per'],6,18)-13)/3,'direction per 20 deg to N':lambda r:cl(r['dir']-305,-50,50)/20,'low tide':lambda r:max(0,.5-r['tide'])/.5,'high tide':lambda r:max(0,r['tide']-.5)/.5,
 'share of turned 20 deg W':lambda r:rs(r,turn=-20),'share of 25 deg wider spread':lambda r:rs(r,wide=25),'share of simulation':lambda r:max(-1.5,rs(r,table='sim'))}
for n,f in FE.items():
    for r in rows: r[n]=f(r)
def reg(q,n):
    ks=sorted({r['spot'] for r in q}); X=[]
    for r in q:
        d=[float(r['spot']==k) for k in ks]; X.append(d+[a*math.log(r['said']) for a in d]+[a*r['z'] for a in d]+[r[n]])
    y=np.array([r['y'] for r in q]); X=np.array(X); P=np.zeros(X.shape[1]); m=np.zeros(X.shape[1]); k=len(ks); P[k:2*k]=(.35/.25)**2; m[k:2*k]=1.15; P[2*k:3*k]=(.35/.1)**2; m[2*k:3*k]=-.18; P[-1]=1e-3
    b=np.linalg.solve(X.T@X+np.diag(P),X.T@y+P*m); return b[-1]/b[k:2*k].mean()
if __name__=='__main__':
    print(len(rows),'beach pictures,',len({r['date'] for r in rows}),'days; coefficient = change in log size, 95% by day')
    for n in FE:
        out=[]
        for gn,g in(('3 beaches',G3),('6 bays',G6),('other south',OTH),('open',OPEN)):
            q=[r for r in rows if r['spot'] in g]; ds=sorted({r['date'] for r in q}); by={d:[r for r in q if r['date']==d] for d in ds}; rnd=random.Random(1)
            bs=sorted(reg([r for d in rnd.choices(ds,k=len(ds)) for r in by[d]],n) for _ in range(300)); out.append(f"{gn} {reg(q,n):+.2f} [{bs[7]:+.2f}, {bs[292]:+.2f}] n={len(q)}")
        print(f"{n:30}",' | '.join(out))
