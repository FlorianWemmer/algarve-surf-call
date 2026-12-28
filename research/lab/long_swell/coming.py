import sys,os,json,statistics as st
from pathlib import Path
R=Path(__file__).resolve().parent.parent; sys.path[:0]=[str(R/'lab'),str(R/'engine')]; os.environ["SURF_DEFAULT_TASTE"]="1"
import model
raw=model.load(); f=R/'data/raw/latest_partitions.json'
if f.exists():
    P=json.load(open(f))
    for c in P:
        if c in raw['waves']:
            t=raw['waves'][c]['time']
            for k,v in P[c].items():
                if k.startswith('tertiary') and P[c]['time']==t: raw['waves'][c][k]=v
steps=sys.argv[1:] or ['none','close','close,peak','close,peak,period','close,peak,period,split']
res={}
for s in steps:
    model.STEP=set(s.split(',')); res[s]=model.run(raw)
T=res[steps[0]]['times']; days=sorted({t[:10] for t in T})[2:13]
print('mean 09-16h: face m / period s / best fit (advanced or expert)')
for spot in ('tonel','beliche','zavial-beach','mareta','arrifana'):
    print(spot)
    for s in steps:
        row=[]
        for d in days:
            I=[i for i,t in enumerate(T) if t[:10]==d and 9<=int(t[11:13])<=16]; H=[res[s]['hours'][spot][i] for i in I]
            row.append('%.2f/%4.1f/%.1f'%(st.mean(h['raw_face'] for h in H),st.mean(h['period'] for h in H),max(st.mean(h['fit'][l] for h in H) for l in('advanced','expert'))))
        print('  %-26s'%s,'  '.join(row))
print(' '*28,'  '.join('%-13s'%d[5:] for d in days))
