import sys; sys.path.insert(0,'WORK/smallbays/work')
from lib import *
import sets,learn
raw=model.load(W+'/data/raw/latest.json'); run=model.run(raw,lazy=True); T=run['times']; i=T.index('2026-12-28T15:00')
for s in('zavial-beach','cabanas-velhas','beliche'):
    h=run['hours'][s][i]; q=sets.rhythm(h['parts'],h['raw_face']); print(s,'said',round(h['raw_face'],2),{k:q[k] for k in('every','biggest','biggest_10','small_face') if k in q}, 'biggest/said x%.2f'%(q['biggest']/h['raw_face']))
import inspect; print(inspect.signature(learn.fitted),inspect.signature(learn.corrections))
try:
    c=learn.corrections(raw) if len(inspect.signature(learn.corrections).parameters) else learn.corrections()
except Exception as e: print('corr',e); c=None
if c:
    print({s:round(v,2) for s,v in c['height'].items() if s in('zavial-beach','cabanas-velhas','beliche','tonel','mareta','barranco')})
    for d in('2026-12-29','2026-12-30','2027-01-01','2027-01-03','2027-01-06','2027-01-10'):
        if d in c.get('daily',{}): print(d,{s:round(c['daily'][d][s],2) for s in('zavial-beach','cabanas-velhas','beliche','barranco','tonel','mareta')})
    print(sorted(c.get('daily',{}))[-1])
