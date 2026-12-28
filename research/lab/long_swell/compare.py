"""Paired test of steps on the same records, and the mixed days one by one."""
import sys,os,json,math,random,statistics as st
from pathlib import Path
R=Path(__file__).resolve().parent.parent; sys.path[:0]=[str(R/'lab'),str(R/'engine')]; os.environ["SURF_DEFAULT_TASTE"]="1"
import backtest,model
spots={s['id']:s for s in model.load_spots()}
recs=json.load(open(R/'research/past_observations.json'))
def run(step,first='2021-10-01',last='2025-06-30'):
    model.STEP=set(step.split(',')); out={}; runs={}
    for n,r in enumerate(recs):
        s={"zavial":"zavial-beach"}.get(r["spot"],r["spot"])
        if s not in spots or not first<=r['date']<=last or r['date'] not in backtest.stored(): continue
        x=runs.setdefault(r['date'],model.run(backtest.stored()[r['date']]))
        hs=[h for h in backtest.hours(r.get('time')) if h<24]
        rows=[x['hours'][s][h] for h in hs]
        f=st.mean(q['raw_face'] for q in rows); seen=r.get('face_m_est')
        out[n]=(r['date'],s,seen,f,st.mean(q['period'] for q in rows),abs(math.log(seen/1.16/max(.15,f))) if seen and seen>.45 else None,max(st.mean(q['fit'][l] for q in rows) for l in('advanced','expert')))
    return out
def paired(a,b,keep=None):
    ds={}
    for n in a:
        if a[n][5] is not None and (keep is None or a[n][0] in keep): ds.setdefault(a[n][0],[]).append(b[n][5]-a[n][5])
    ks=list(ds); allv=[v for k in ks for v in ds[k]]; random.seed(1)
    bs=sorted(st.mean([v for k in random.choices(ks,k=len(ks)) for v in ds[k]]) for _ in range(4000))
    return 'n%d mean change %+.3f [%+.3f, %+.3f] better %d worse %d same %d'%(len(allv),st.mean(allv),bs[200],bs[3800],sum(v<-.005 for v in allv),sum(v>.005 for v in allv),sum(abs(v)<=.005 for v in allv))
if __name__=='__main__':
    for first in ('2012-01-01','2021-10-01'):
        base=run('none',first); print('since',first,'(90% interval, log size error, negative is better)')
        prev=base
        for step in ('close','close,peak','close,peak,period','close,peak,period,split','close,peak,period,flux','close,peak,period,width'):
            x=run(step,first); print('  %-30s vs before: %s | vs previous: %s'%(step,paired(base,x),paired(prev,x))); prev=x
    m='_meteofrance_wave'
    base=run('none'); c=run('close'); full=run('close,peak,period')
    print('mixed days: total height is not in the parts (>10% of energy missing)')
    mixed=set()
    for n in sorted(base,key=lambda n:base[n][0]):
        d,s,seen,*_=base[n]; w=backtest.stored()[d]['waves']['W3']; i=12
        g=lambda a:w[a+m][i] or 0
        H=g('wave_height'); r2=H*H-g('swell_wave_height')**2-g('wind_wave_height')**2-g('secondary_swell_wave_height')**2
        if r2<=.1*H*H: continue
        mixed.add(d); model.STEP={'close','peak'}
        tr,_=model.trains(w,i,{'k':1,'peak':1.31})
        print('  %s %-15s seen/1.16 %s | before %.2f m %4.1f s fit %.1f | close %.2f %4.1f %.1f | all %.2f %4.1f %.1f | trains %s'%(d,s,'%.2f'%(seen/1.16) if seen else ' -  ',*[v for x in (base,c,full) for v in (x[n][3],x[n][4],x[n][6])],' '.join('%.1fm/%.0fs/%d'%t for t in tr)))
    print('mixed only: close',paired(base,c,mixed)); print('mixed only: all',paired(base,full,mixed))
    print('other days: all',paired(base,full,{base[n][0] for n in base}-mixed))
