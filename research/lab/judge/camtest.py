"""camtest.py <workspace>: size and close-out against the webcam archive (sizes by the cam reader, scale per cam unknown)"""
import json, math, os, statistics as st, sys
from pathlib import Path
W=Path(sys.argv[1]); C=Path('WORK/cams')
os.environ['SURF_DEFAULT_TASTE']='1'; sys.path.insert(0,str(W/'engine')); os.chdir(W)
import model
L=json.loads((C/'out/cam_vs_model.json').read_text()); K={s['id']:s for s in model.load_spots()}; runs={}; R=[]
MAIN=json.loads(__import__('gzip').open('REPO/data/backtest_days.json.gz','rt').read())
for x in L:
    sp=x['spot']
    if sp not in K or not x['face_m']: continue
    d=x['date']; f=C/f'data/backtest/{d}.json'
    raw=json.loads(f.read_text()) if f.exists() else MAIN.get(d)
    if raw is None: continue
    run=runs.setdefault(d,model.run(raw)); h=min(23,round(int(x['time'][:2])+int(x['time'][3:])/60)); q=run['hours'][sp][h]
    R.append((sp,d,math.log(max(.3,x['face_m'])/max(.3,q['raw_face'])),q.get('shape'),x['closing_out'],q['tide'],q['raw_face']))
print(W.name,len(R),'frames',len({(s,d) for s,d,*_ in R}),'spot-days')
for sp in ('arrifana','amado','praia-da-rocha','mareta','luz-beach','meia-praia'):
    by={}
    for s,d,g,*_ in R:
        if s==sp: by.setdefault(d,[]).append(g)
    g=[st.mean(v) for v in by.values()]; m=st.mean(g)
    print(f"  {sp:<15} days {len(g):<3} level x{math.exp(m):.2f}  gap {math.exp(st.mean(map(abs,g)))-1:.0%}  gap after one scale for the cam {math.exp(st.mean(abs(x-m) for x in g))-1:.0%}")
