# Independent check of the trains: energy period they imply against ECMWF's energy period (the engine never uses it), same hours.
import sys,os,json,gzip,math,statistics as st
from pathlib import Path
R=Path(__file__).resolve().parent.parent; sys.path[:0]=[str(R/'lab'),str(R/'engine')]; os.environ["SURF_DEFAULT_TASTE"]="1"
import backtest,model
D=backtest.stored(); days=sorted(json.loads(gzip.open(R/'data/backtest_partitions.json.gz','rt').read()))
raws=[(d,D[d]) for d in days]+[('live',model.load())]
S=('none','close','peak','close,peak','split','close,split','close,peak,split')
rows=[]
for d,raw in raws:
    off=model.prepare(raw)
    for w in('W3','SW'):
        c=raw['waves'][w]
        for i in range(len(c['time'])):
            te=(c.get('wave_period_ecmwf_wam') or [None]*999)[i]; H=c['wave_height_meteofrance_wave'][i]
            if not te or not H or H<.8: continue
            r=[];E=[]
            for s in S:
                model.STEP=set(s.split(',')); t,_=model.trains(c,i,{**off[w][i],'k':1})
                e=sum(h*h for h,_,_ in t); E.append(math.sqrt(e)/H); r.append(sum(h*h*p for h,p,_ in t)/e/(1.10*te))
            g=lambda k:c[k+'_meteofrance_wave'][i] or 0
            lost=1-(g('swell_wave_height')**2+g('secondary_swell_wave_height')**2+g('wind_wave_height')**2)/H**2
            rows.append((d,r,E,lost,1-g('swell_wave_height')**2/H**2))
def rep(x,t):
    print(t,len(x),'hours',len({r[0] for r in x}),'days')
    for j,s in enumerate(S):
        l=[math.log(r[1][j]) for r in x]; f=[math.log(r[1][j]*r[2][j]**2) for r in x]
        print('   %-18s height kept x%.3f | energy period: bias %+.1f%% miss %.1f%% | energy flux: bias %+.1f%% miss %.1f%%'%(s,st.mean(r[2][j] for r in x),100*st.mean(l),100*st.mean(map(abs,l)),100*st.mean(f),100*st.mean(map(abs,f))))
rep(rows,'all'); rep([r for r in rows if r[4]>.25],'mixed: over 25% of energy outside swell 1'); rep([r for r in rows if r[3]>.1],'over 10% of energy in no part')
