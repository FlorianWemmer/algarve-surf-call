from pm import *; import pickle, collections
z=pickle.load(open("lab/score.pkl","rb")); G,C,own,W3,f,per,cnt,tf,trend=(z[k] for k in("G","C","own","W3","f","per","cnt","tf","trend"))
A=[(g,s) for g in G for s in SPOTS]; nG=len(G); ch=np.array([SPOTS.index(r["spot"]) for r in G]); I=np.arange(nG); hs=own
date=np.array([r["date"] for r in G]); ud,di=np.unique(date,return_inverse=True); era=np.array([st[d]["model"]=="era5_ocean" for d in date])
spI=np.array([SI[A[o][1]] for o in own]); FC=FAC[spI]
def parts(): return C.copy()
def agg(x): return np.stack([np.bincount(own,x[:,k],len(cnt))/cnt for k in(0,1)],1).max(1).reshape(-1,26)
def wind(speed=1.,shift=0.,floor=0.,north=None):
    out=np.zeros(len(own)); 
    for i in range(len(own)):
        a,b,c=W3[i]; out[i]=max(floor,model.wind_score(a*speed,b*speed,c,SP[SPOTS[spI[i]]])[0])
    return out
def score(p=(1,1,1,1,1),wd=None,c=None):
    X=(C if c is None else c).copy()
    if wd is not None: X[:,:,2]=wd[:,None]
    return agg(10*np.prod(np.maximum(X,0)**np.array(p),2))
def rank(S): o=S[I,ch]; return ((S>o[:,None]).sum(1)+.5*((S==o[:,None]).sum(1)-1))/25
cntspot=np.bincount(ch,minlength=26)
def loglik(S,beta,k=10,seed=0,rep=5,gam=1.):
    """held-out log-likelihood of the guide's choice: popularity (learned without the test days) + beta x score/10"""
    out=np.zeros(nG); 
    for r in range(rep):
        fo=np.random.default_rng(seed+r).permutation(len(ud))%k; ff=fo[di]
        for j in range(k):
            te=ff==j; c=np.bincount(ch[~te],minlength=26)+.5; 
            # popularity intercept fitted jointly by a few multiplicative steps
            a=np.log(c)
            u=beta*S/10
            for _ in range(15):
                P=np.exp(a+u[~te]); P/=P.sum(1,keepdims=True); a+=np.log(c/(P.sum(0)+.5))
            q=a+u[te]; q-=q.max(1,keepdims=True); out[te]+=(q[np.arange(te.sum()),ch[te]]-np.log(np.exp(q).sum(1)))/rep
    return out
def boot(x,B=4000):
    g=np.random.default_rng(1); s=np.bincount(di,x,len(ud)); c=np.bincount(di,minlength=len(ud)); i=g.integers(0,len(ud),(B,len(ud))); return np.percentile(s[i].sum(1)/c[i].sum(1),[5,95])
S0=score(); r0=rank(S0)
if __name__=="__main__":
    base=loglik(S0,0); 
    for b in (1,2,3,4,5,6): print("beta",b,"loglik per session",loglik(S0,b).mean().round(3),"popularity only",base.mean().round(3))
