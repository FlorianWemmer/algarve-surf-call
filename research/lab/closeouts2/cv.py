from lib import *
L=lambda k,fl=.1:(lambda r:math.log(max(fl,r[k])))
def irls(X,y,w,lam):
    b=np.zeros(X.shape[1]); 
    for _ in range(30):
        e=np.clip(X@b,-30,30); p=1/(1+np.exp(-e)); g=X.T@(w*(y-p))-lam*b; H=(X*(w*p*(1-p))[:,None]).T@X+np.diag(lam)
        d=np.linalg.solve(H,g); b+=d
        if abs(d).max()<1e-6: break
    return b
def design(R,feats,spots):
    X=[[1]+[float(r['spot']==s) for s in spots]+[f(r) for f in feats] for r in R]; return np.array(X,float)
def oof(R,y,feats,ridge=1.0,beach=True,key='wk',w=None,slopes=()):
    """out-of-fold chance; beach offsets shrunk (sd ~1), features standardised, ridge on them. slopes: feats whose effect may differ per beach"""
    spots=sorted({r['spot'] for r in R}) if beach else []; w=wts(R) if w is None else w
    X=design(R,feats,spots)
    if slopes:
        ex=np.array([[f(r)*(r['spot']==s) for f in slopes for s in sorted({q['spot'] for q in R})] for r in R]); X=np.hstack([X,ex])
    n0=1+len(spots); K=np.array([r[key] for r in R]); p=np.zeros(len(R))
    for k in sorted(set(K)):
        tr=K!=k; te=~tr; m,s=X[tr].mean(0),X[tr].std(0)+1e-9; m[:n0]=0; s[:n0]=1
        Z=(X-m)/s; lam=np.r_[1e-6,np.ones(len(spots))*1.0,np.ones(X.shape[1]-n0)*ridge]
        b=irls(Z[tr],y[tr],w[tr],lam); p[te]=1/(1+np.exp(-np.clip(Z[te]@b,-30,30)))
    return p
def ll(y,p): p=np.clip(p,.01,.99); return -(y*np.log(p)+(1-y)*np.log(1-p))
def score(R,y,p,w=None):
    w=wts(R) if w is None else w; g=[r['spot'] for r in R]
    return dict(auc=auc(y,p,w),same=auc(y,p,w,g),ll=float((w*ll(y,p)).sum()/w.sum()),brier=float((w*(y-p)**2).sum()/w.sum()))
def compare(R,y,p,q,n=400,key='wk'):
    """p against rival q: differences with 95% over whole weeks. same-beach auc up is good, log loss down is good"""
    w=wts(R); g=np.array([r['spot'] for r in R]); f=lambda ii:(auc(y[ii],p[ii],w[ii],g[ii])-auc(y[ii],q[ii],w[ii],g[ii]), float((w[ii]*(ll(y,p)-ll(y,q))[ii]).sum()/w[ii].sum()))
    a=f(np.arange(len(R))); ci=boot([r[key] for r in R],f,n); return a,ci
