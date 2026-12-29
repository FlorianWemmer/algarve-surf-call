import sys; sys.path.insert(0,'WORK/smallbays/work')
from lib import *
raw=model.load(W+'/data/raw/latest.json'); run=model.run(raw,lazy=True); T=run['times']
for d in('2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03','2027-01-04','2027-01-05'):
    i=T.index(d+'T12:00') if d+'T12:00' in T else None
    if i is None: continue
    c=raw['waves']['SW']; o=run['offshore']['SW'][i]; tr,_=model.trains(c,i,o)
    print(d,'H %.1f'%(o['hs'] or 0),' '.join(f'{h:.1f}m/{t:.0f}s/{q:.0f}' for h,t,q in tr if h>.3),'| bare model',{s[:8]:round(run['hours'][s][i]['raw_face'],2) for s in('zavial-beach','cabanas-velhas','beliche','tonel','mareta')},'low/high',[(k,T[0][:0]+str(round((t-i)+12,1))) for t,_,k in run['tides'] if -7<t-i<8])
