# At the Cadiz buoy: do NOAA-split trains describe the measured spectrum (Tp, Tm02) better than Meteo-France's own parts?
import sys,os,json,gzip,math,statistics as st
from datetime import datetime,timezone
from zoneinfo import ZoneInfo
from pathlib import Path
R=Path(__file__).resolve().parent.parent; sys.path[:0]=[str(R/'lab'),str(R/'engine')]; os.environ["SURF_DEFAULT_TASTE"]="1"
import model
B={int(k):v for k,v in json.load(open(R/'lab/cadiz_buoy.json')).items()}
P=json.loads(gzip.open(R/'data/backtest_partitions.json.gz','rt').read())
def tm02(tr): m0=sum(h*h for h,_,_ in tr); return (m0/sum(h*h*1.66/t**2 for h,t,_ in tr))**.5
def peak(tr): return max(tr,key=lambda x:x[0]**2*x[1])[1]
rows=[]
for d,c in P.items():
    c=c['CADIZ']
    for i,t in enumerate(c['time']):
        b=B.get(int(datetime.fromisoformat(t).replace(tzinfo=ZoneInfo('Europe/Lisbon')).timestamp()))
        g=lambda n,m:(c.get(f'{n}_{m}') or [None]*(i+1))[i]
        H=g('wave_height','meteofrance_wave')
        if not b or None in b[:3] or H is None or b[0]<.6: continue
        s1=g('swell_wave_period','meteofrance_wave'); pk=[p for p in (g('swell_wave_peak_period','gwam'),g('swell_wave_period','ncep_gfswave016'),g('wave_peak_period','ecmwf_wam')) if p]
        o={'k':1,'peak':max(1.05,min(1.5,st.median(pk)/s1)) if s1 and pk else 1.31}
        r=[d,b]
        for s in ('none','peak','peak,split'):
            model.STEP=set(s.split(',')); r.append(model.trains(c,i,o)[0])
        rows.append(r)
print('hours',len(rows),'days',len({r[0] for r in rows}))
def rep(R_,t):
    print(t,len(R_),'hours',len({r[0] for r in R_}),'days')
    for j,n in ((2,'before'),(3,'1.31 everywhere'),(4,'+ NOAA split')):
        a=[tm02(r[j])-r[1][2] for r in R_]; p=[peak(r[j])-r[1][1] for r in R_]
        print('   %-16s Tm02 median %+.2f abs %.2f | Tp median %+.2f abs %.2f, within 2 s %.0f%%'%(n,st.median(a),st.mean(map(abs,a)),st.median(p),st.mean(map(abs,p)),100*sum(abs(x)<2 for x in p)/len(p)))
rep(rows,'all'); rep([r for r in rows if len(r[4])>len(r[3])],'hours where NOAA splits a swell')
rep([r for r in rows if len(r[4])>len(r[3]) and r[1][1]>12],'  and buoy Tp > 12 s')
