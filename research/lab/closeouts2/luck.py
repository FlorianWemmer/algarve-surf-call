"""How good does the best of all candidates look when none of them means anything? Leftover of each candidate after size and beach, shifted along the calendar."""
import lib; lib.rows[:]=__import__('json').load(open(lib.W+'work/rows_bed.json'))
for r in lib.rows: r['wk']=lib.week(r['date'])
from fair import *
R=sorted([r for r in lib.rows if r['src']=='cam' and r['spot'] in('arrifana','amado') and 'bfast' in r],key=lambda r:(r['spot'],r['date'],r['hour'])); y=np.array([float(r['label']==2) for r in R]); w=wts(R); g=np.array([r['spot'] for r in R])
c1={'tide low/high':[T_,H_],'tide':[lambda r:r['tide']],'tide m':[lambda r:r['tide_m']],'rising':[lambda r:r['trend']],'period':[L('period')],'wave length':[L('Lb')],'angle':[lambda r:r['absang']],'signed angle':[lambda r:r['ang']],'peel speed':[L('peel')],'peel>12':[lambda r:1/(1+(12/r['peel'])**4)],'crest length':[L('crest')],'crossing':[lambda r:r['crestb']],'crossing deg':[lambda r:r['cross']],'second train':[lambda r:r['second']],'long share':[lambda r:r['long']],'offshore wind':[lambda r:max(0,-r['onsh'])],'onshore wind':[lambda r:max(0,r['onsh'])],'wind':[lambda r:r['wind']],'side wind':[lambda r:r['side']],'steepness':[L('steep',.0005)],'direction':[lambda r:(r['mdir']-310+180)%360-180],'rip':[lambda r:r['out']],'along':[lambda r:r['along']],'face2':[lambda r:face(r)**2],'season':[lambda r:math.cos((dt.date.fromisoformat(r['date']).timetuple().tm_yday-15)/365*2*math.pi)],'hour':[lambda r:r['hour']],'size x tide':[lambda r:r['tide'],lambda r:(r['tide']-.5)*(face(r)-.6)]}
for k in('bfast','blong','brun','bvmed','btstd','bxstd','bwidth','bslope'): c1['bed '+k]=[(lambda r,k=k:math.log(max(1,r[k]))) if k in('bvmed','brun','btstd','bwidth') else (lambda r,k=k:r[k])]
X0=design(R,[face],sorted(set(g))); w2=w
def gain(E,reps=2):
    v=0
    for i in range(reps):
        F=folds(R,i); a=fit_pred(X0,y,w,F,3,1.0); b=fit_pred(np.hstack([X0,E]),y,w,F,3,1.0); v+=((ll(y,b)-ll(y,a))*w).sum()/w.sum()/reps
    return v
res={}
for k,fs in c1.items():
    E=np.array([[f(r) for f in fs] for r in R],float); E-=X0@np.linalg.lstsq(X0,E,rcond=None)[0]; res[k]=E
real={k:gain(E) for k,E in res.items()}; print(len(real),'candidates; best:',sorted(((round(v,4),k) for k,v in real.items()))[:6])
rng=np.random.default_rng(3); best=[]
for t in range(60):
    sh={s:rng.integers(8,(g==s).sum()-8) for s in set(g)}; ix=np.concatenate([np.roll(np.where(g==s)[0],sh[s]) for s in sorted(set(g))]); best.append(min(gain(E[ix],1) for E in res.values()))
b0=min(real.values()); print('best by luck: median',round(np.median(best),4),'one in twenty',round(np.percentile(best,5),4),'| real best',round(b0,4),'| chance that luck does as well',round(np.mean(np.array(best)<=b0),2))
