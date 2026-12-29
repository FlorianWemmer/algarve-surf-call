"""Do surfers go where our score is high? Webcam counts against the model, calendar and beach taken out, whole days left out."""
import sys,os,csv,math,random,collections,statistics as st; from datetime import date
W=sys.argv[1]; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,W+'/engine'); os.chdir(W)
import numpy as np, model, backtest
K={s['id']:s for s in model.load_spots()}; R=[]; runs={}
for f in('research/crowd_counts.csv',):
    for r in csv.DictReader(open(f,encoding='utf-8')):
        d,s=r['date'],r['spot']
        if not r['source'].startswith('cam') or s not in K or not r['surfers'] or d>='2026-12-29' or not(d in backtest.stored() or (backtest.CACHE/f'{d}.json').exists()): continue
        h=int(r['time'][:2])+(int(r['time'][3:5])>=30); o=runs.setdefault(d,model.run(backtest.day(d)))['hours']; x=o[s][min(23,h)]
        if x['gone'] or not 8<=h<=18: continue
        D=date.fromisoformat(d); others=[max(o[q][h]['fit']['advanced'],o[q][h]['fit']['expert']) for q in o if q!=s and K[q]['region']==K[s]['region'] and not o[q][h]['gone']]
        R.append(dict(d=d,s=s,h=h,n=float(r['surfers']),sees=float(r['sees'] or 1),we=D.weekday()>=5,m=D.month,doy=D.timetuple().tm_yday,yr=D.year,face=x['face'],ws=x['ws'],shut=x['shape'],per=x['period'],tide=x['tide'],b=x['fit']['beginner'],a=x['fit']['advanced'],e=x['fit']['expert'],top=max(x['fit'].values()),oth=max(others or [0])))
print(len(R),'counts,',len({r['d'] for r in R}),'days,',collections.Counter(r['s'] for r in R)); json=__import__('json'); json.dump(R,open('feet.json','w'))
y=np.array([math.log1p(r['n']/r['sees']) for r in R]); spots=sorted({r['s'] for r in R})
base=lambda r:[1]+[r['s']==q for q in spots]+[r['we'],r['doy'] in(*range(1,4),*range(357,367)),math.sin(2*math.pi*r['doy']/365),math.cos(2*math.pi*r['doy']/365),(r['h']-13)/4,((r['h']-13)/4)**2]
sets={'calendar and beach only':lambda r:[],'+ our score (best level)':lambda r:[r['top']/10],'+ advanced score':lambda r:[r['a']/10],'+ expert score':lambda r:[r['e']/10],'+ all three levels':lambda r:[r['b']/10,r['a']/10,r['e']/10],'+ wind score':lambda r:[r['ws']],'+ size (curve)':lambda r:[math.log(max(.2,r['face'])),math.log(max(.2,r['face']))**2],'+ size and wind':lambda r:[math.log(max(.2,r['face'])),math.log(max(.2,r['face']))**2,r['ws']],'+ size, wind, close-out risk':lambda r:[math.log(max(.2,r['face'])),math.log(max(.2,r['face']))**2,r['ws'],r['shut']],'+ size, wind, tide, period':lambda r:[math.log(max(.2,r['face'])),math.log(max(.2,r['face']))**2,r['ws'],r['tide'],r['tide']**2,r['per']/12],'+ size, wind and our score':lambda r:[math.log(max(.2,r['face'])),math.log(max(.2,r['face']))**2,r['ws'],r['top']/10],'+ our score, better elsewhere':lambda r:[r['top']/10,r['oth']/10]}
days=sorted({r['d'] for r in R}); rnd=random.Random(2); rnd.shuffle(days); fold={d:i%10 for i,d in enumerate(days)}; F=np.array([fold[r['d']] for r in R]); err={}
for n,f in sets.items():
    X=np.array([base(r)+f(r) for r in R],float); p=np.zeros(len(y)); lam=np.array([1e-6]+[1.]*len(spots)+[.3]*6+[.3]*(X.shape[1]-7-len(spots)))
    for k in range(10):
        t=F!=k; A=X[t]; p[~t]=X[~t]@np.linalg.solve(A.T@A+np.diag(lam),A.T@y[t])
    err[n]=(y-p)**2; b=np.linalg.solve(X.T@X+np.diag(lam),X.T@y); err[n+'_b']=b[7+len(spots):]
i0=err['calendar and beach only']; dl=np.array([r['d'] for r in R]); idx={d:np.where(dl==d)[0] for d in days}
for n in sets:
    g=[]; rr=random.Random(3)
    for _ in range(400):
        ii=np.concatenate([idx[d] for d in rr.choices(days,k=len(days))]); g.append(1-err[n][ii].mean()/i0[ii].mean())
    g.sort(); print(f"{n:<32} explains {1-err[n].mean()/i0.mean():+.1%} more [{g[10]:+.1%}, {g[389]:+.1%}]  weights {np.round(err[n+'_b'],2)}")
