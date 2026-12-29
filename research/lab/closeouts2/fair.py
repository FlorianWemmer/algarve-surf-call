"""Repeated 5-fold by whole weeks. Pairs are compared only inside a held-out fold, at the same beach, so beach offsets from training cannot leak or invert."""
from cv import *
def folds(R,rep,k=5,key='wk'):
    ks=sorted({r[key] for r in R}); rng=np.random.default_rng(rep); a=rng.permutation(len(ks))%k; m=dict(zip(ks,a)); return np.array([m[r[key]] for r in R])
def fit_pred(X,y,w,F,n0,ridge):
    p=np.zeros(len(y))
    for f in range(F.max()+1):
        tr=F!=f; m,s=X[tr].mean(0),X[tr].std(0)+1e-9; m[:n0]=0; s[:n0]=1; Z=(X-m)/s
        lam=np.r_[1e-6,np.ones(n0-1),np.ones(X.shape[1]-n0)*ridge]; b=irls(Z[tr],y[tr],w[tr],lam); p[~tr]=1/(1+np.exp(-np.clip(Z[~tr]@b,-30,30)))
    return p
def runs(R,y,feats,reps=20,ridge=1.0,beach=True,slopes=(),w=None):
    w=wts(R) if w is None else w; spots=sorted({r['spot'] for r in R}) if beach else []; X=design(R,feats,spots)
    if slopes: X=np.hstack([X,np.array([[f(r)*(r['spot']==s) for f in slopes for s in sorted({q['spot'] for q in R})] for r in R])])
    return [fit_pred(X,y,w,folds(R,i),1+len(spots),ridge) for i in range(reps)]
def pairs(R,y,w):
    g=np.array([r['spot'] for r in R]); i,j=np.where((y[:,None]>y[None,:])&(g[:,None]==g[None,:])); return i,j,w[i]*w[j]
def fair_auc(R,y,Ps,w,ww=None,PR=None):
    i,j,pw=PR; num=den=0; v=pw if ww is None else pw*ww[i]*ww[j]
    for rep,p in enumerate(Ps):
        F=folds(R,rep); m=F[i]==F[j]; d=p[i[m]]-p[j[m]]; num+=(v[m]*((d>0)+.5*(d==0))).sum(); den+=v[m].sum()
    return num/den
def fair_ll(y,Ps,w,ww=None):
    v=w if ww is None else w*ww; return float(np.mean([(v*ll(y,p)).sum()/v.sum() for p in Ps]))
def report(R,y,P,ref,n=300,show=True,key='wk'):
    w=wts(R); PR=pairs(R,y,w); ks=sorted({r[key] for r in R}); ix={k:i for i,k in enumerate(ks)}; K=np.array([ix[r[key]] for r in R]); rng=np.random.default_rng(5); B=[np.bincount(rng.integers(len(ks),size=len(ks)),minlength=len(ks))[K].astype(float) for _ in range(n)]
    calc=lambda Ps:(np.array([fair_auc(R,y,Ps,w,b,PR) for b in [None]+B]),np.array([fair_ll(y,Ps,w,b) for b in [None]+B])); C={k:calc(v) for k,v in P.items()}; out={}
    for k,(a,l) in C.items():
        da,dl=a-C[ref][0],l-C[ref][1]; q=lambda v:np.nanpercentile(v[1:],[2.5,97.5]); out[k]=(a[0],q(a),l[0],da[0],q(da),dl[0],q(dl))
        if show: print(f"{k:36} right pairs {a[0]:.3f} [{q(a)[0]:.2f},{q(a)[1]:.2f}]  loss {l[0]:.3f} | vs {ref}: {da[0]:+.3f} [{q(da)[0]:+.3f},{q(da)[1]:+.3f}]  loss {dl[0]:+.3f} [{q(dl)[0]:+.3f},{q(dl)[1]:+.3f}]")
    return out
S={s['id']:s for s in json.load(open(W+'repo/engine/spots.json'))}
def rule(r,lim=None,tide=None,k=2.4):
    c=S[r['spot']].get('closes')
    if not c: return 0.
    f,t=(c['face'],c['tide']) if lim is None else (lim,tide); m=np.interp(r['tide'],[.1,.5,.9],[t[0],1,t[1]]); return 1/(1+(f*m/max(.05,r['face']))**k)
face=L('face'); T_=lambda r:max(0,.5-r['tide'])/.4; H_=lambda r:max(0,r['tide']-.5)/.4
