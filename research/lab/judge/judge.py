"""judge.py <workspace>: score that version of the model on data its author never saw."""
import json, math, os, statistics as st, sys
from pathlib import Path
W=Path(sys.argv[1]); H=Path(__file__).parent; MAIN=Path('REPO')
os.environ['SURF_DEFAULT_TASTE']='1'; sys.path.insert(0,str(W/'engine')); os.chdir(W)
import backtest, bench, model, learn
backtest.PACK=MAIN/'data/backtest_days.json.gz'; backtest._days.clear()
o=bench.sheet(records=json.loads((H/'past.json').read_text()),verbose=False)
raw=json.loads((H/'raw_28dec.json').read_text()); run=model.run(raw); g=[]
for f in sorted((H/'sightings').glob('*.json')):
    s=json.loads(f.read_text())
    if s.get('source')=='cam' or s.get('face_m') is None: continue
    rows=learn.mean_at(run['hours'][s['spot']],run['times'],s['date'],s['from'],s['to']); said=st.mean(r['raw_face'] for r in rows)
    g.append((s['spot'],s['face_m'],round(said,2),math.log(max(.25,s['face_m'])/max(.25,said))))
print(f"{W.name:<10} hidden reports: gap {o['typical_gap']:.1%} within30 {o['within_30']:.1%} bias x{o['bias']} scatter {o['scatter']} | rank {o['rank']} top5 {o['top5']} missed {o['missed']}")
print(f"{'':<10} west {o.get('west')} | sagres {o.get('sagres')} | south {o.get('south')}")
print(f"{'':<10} your sightings: gap {math.exp(st.mean(abs(x[3]) for x in g))-1:.1%}  "+' '.join(f"{a} {b}/{c}" for a,b,c,_ in g))
