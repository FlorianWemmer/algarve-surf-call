"""fair.py <workspace> <env SURF_SEAFLOOR>: physics alone, then with spot factors learned from the open reports only."""
import json, math, os, statistics as st, sys
from pathlib import Path
W=Path(sys.argv[1]); H=Path(__file__).parent; MAIN=Path('REPO')
os.environ['SURF_DEFAULT_TASTE']='1'; os.environ['SURF_SEAFLOOR']=sys.argv[2]; sys.path.insert(0,str(W/'engine')); os.chdir(W)
import backtest, model, learn
backtest.PACK=MAIN/'data/backtest_days.json.gz'; backtest._days.clear()
orig=model.load_spots
def plain():
    L=orig()
    for s in L:
        s['factor']=1.0
        if s['region']!='west': s['wrap_scale']=1.0; s['floor_scale']=1.0
    return L
model.load_spots=plain
openr=[r for r in json.loads((MAIN/'research/past_observations.json').read_text()) if r['date']<'2025-07-01']; hid=json.loads((H/'past.json').read_text())
runs={}
def gaps(R):
    out=[]
    for r in R:
        sp={'zavial':'zavial-beach'}.get(r['spot'],r['spot']); seen=r.get('face_m_est')
        if not seen or seen<=.45 or r['date'] not in backtest.stored(): continue
        run=runs.setdefault(r['date'],model.run(backtest.stored()[r['date']]))
        if sp not in run['hours']: continue
        said=st.mean(run['hours'][sp][h]['raw_face'] for h in backtest.hours(r.get('time')) if h<24)
        out.append((sp,math.log(seen/backtest.PHOTO/max(.15,said))))
    return out
O,Hd=gaps(openr),gaps(hid)
raw=json.loads((H/'raw_28dec.json').read_text()); run=model.run(raw); G=[]
for f in sorted((H/'sightings').glob('*.json')):
    s=json.loads(f.read_text())
    if s.get('source')=='cam' or s.get('face_m') is None: continue
    rows=learn.mean_at(run['hours'][s['spot']],run['times'],s['date'],s['from'],s['to']); G.append((s['spot'],math.log(max(.25,s['face_m'])/max(.25,st.mean(r['raw_face'] for r in rows)))))
fac={k:sum(g for s,g in O if s==k)/(sum(s==k for s,_ in O)+4) for k in {s for s,_ in O}}
m=lambda X:math.exp(st.mean(map(abs,X)))-1
west={s['id'] for s in orig() if s['region']=='west'}
for name,f in (('physics alone',lambda k:0),('+ factors from old reports',lambda k:fac.get(k,0))):
    h=[g-f(k) for k,g in Hd]; hs=[g-f(k) for k,g in Hd if k not in west]; u=[g-f(k) for k,g in G]
    print(f"{sys.argv[2]:<6} {name:<28} hidden {m(h):.1%} (south+Sagres {m(hs):.1%}, within30 {sum(abs(x)<.3 for x in h)/len(h):.0%})   your sightings {m(u):.1%}")
if '-v' in sys.argv: print({k:round(math.exp(v),2) for k,v in fac.items()}); print([(k,round(math.exp(g-fac.get(k,0)),2)) for k,g in G])
