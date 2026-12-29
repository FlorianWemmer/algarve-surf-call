import json,math,numpy as np,datetime as dt,collections
W='WORK/closeouts2/'
rows=json.load(open(W+'work/rows.json'))
def week(d): 
    y=dt.date.fromisoformat(d).toordinal(); return (y+3)//7
for r in rows: r['wk']=week(r['date'])
def wts(R):
    c=collections.Counter((r['spot'],r['date']) for r in R); return np.array([1/c[r['spot'],r['date']] for r in R])
def auc(y,x,w=None,g=None):
    """share of pairs (closing above not closing); g: only pairs inside a group"""
    y=np.asarray(y,bool); x=np.asarray(x,float); w=np.ones(len(x)) if w is None else w
    num=den=0
    for k in ([None] if g is None else sorted(set(g))):
        m=np.ones(len(x),bool) if k is None else np.array([a==k for a in g])
        p,q=m&y,m&~y
        if not p.any() or not q.any(): continue
        D=x[p][:,None]-x[q][None,:]; ww=w[p][:,None]*w[q][None,:]
        num+=(ww*((D>0)+.5*(D==0))).sum(); den+=ww.sum()
    return num/den if den else float('nan')
def boot(keys,f,n=400,seed=1):
    ks=sorted(set(keys)); idx={k:np.array([i for i,a in enumerate(keys) if a==k]) for k in ks}; rng=np.random.default_rng(seed); out=[]
    for _ in range(n):
        ii=np.concatenate([idx[ks[j]] for j in rng.integers(len(ks),size=len(ks))]); v=f(ii)
        if np.all(np.isfinite(v)): out.append(v)
    return np.percentile(np.array(out),[2.5,97.5],axis=0)
