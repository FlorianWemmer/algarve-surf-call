"""Has something changed this December? Foam width against the beach's own usual width at that size, last pictures; and do such leftovers last?"""
import sys; sys.path.insert(0,'WORK/smallbays/work')
from sat import *
from datetime import date
res={}
for s in G6+OTH+OPEN+('arrifana',):
    q=[r for r in rows if r['spot']==s and r['said']>=.5]
    if len(q)<15: continue
    X=np.array([[1,math.log(r['said']),r['z']] for r in q]); y=np.array([r['y'] for r in q]); P=np.diag([1e-6,2.,12.]); m=np.array([0,1.15,-.18]); b=np.linalg.solve(X.T@X+P,X.T@y+P@m)
    for r,e in zip(q,y-X@b): res[(s,r['date'])]=e/b[1]
ds=sorted({d for _,d in res}); print('last pictures',ds[-14:]); 
for s in G6+('tonel','mareta','arrifana','amado'): print(f"{s:15}",' '.join(f"{d[2:]}:{res[(s,d)]:+.2f}" for d in ds[-14:] if (s,d) in res),'| usual scatter',round(st.pstdev(v for (k,_),v in res.items() if k==s),2))
# do leftovers of one bay last, and are the bays wrong together?
def corr(p): x,y=zip(*p); return round(st.correlation(x,y),2),len(p)
o=lambda d:date.fromisoformat(d).toordinal()
for g,n in((G6,'bays'),(OPEN,'open')):
    for a,b in((1,3),(4,8),(9,20),(21,45),(300,430)): 
        p=[(res[(s,d)],res[(s,e)]) for s in g for i,d in enumerate(ds) for e in ds[i+1:] if a<=o(e)-o(d)<=b and (s,d) in res and (s,e) in res]
        if len(p)>10: print(n,f'same beach, {a}-{b} days apart',corr(p))
for a,b in(('beliche','zavial-beach'),('zavial-beach','cabanas-velhas'),('beliche','cabanas-velhas'),('zavial-beach','tonel'),('zavial-beach','barranco'),('zavial-beach','mareta'),('tonel','amado'),('cabanas-velhas','luz-beach')):
    p=[(res[(a,d)],res[(b,d)]) for d in ds if (a,d) in res and (b,d) in res]; print('same day',a,b,corr(p))
