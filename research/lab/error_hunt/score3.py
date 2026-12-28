from score2 import *
f0,_,p0=DV.hourly(); reg=np.array([SP[SPOTS[i]]["region"] for i in spI])
def smear(s,m=1.):
    if s==0: return score(c=comps(f0*m,p0))
    z,w=np.polynomial.hermite_e.hermegauss(5); w=w/w.sum(); X=sum(b*comps(f0*m*np.exp(s*a),p0)[:,:,1] for a,b in zip(z,w)); c=comps(f0*m,p0).copy(); c[:,:,1]=X; return score(c=c)
def smear3(s,m=1.):
    c=comps(f0*m,p0).copy(); c[:,:,1]=(comps(f0*m*np.exp(-1.22*s),p0)[:,:,1]+comps(f0*m,p0)[:,:,1]+comps(f0*m*np.exp(1.22*s),p0)[:,:,1])/3; return score(c=c)
def regs(rs): return lambda v: score(c=comps(f0*np.where(np.isin(reg,rs),v,1.),p0))
def lev(k): 
    def g(v): c=comps(f0*v,p0); x=comps(f0,p0); x[:,k]=c[:,k]; return score(c=x)
    return g
def oneside(lowv):   # stretch only the side where waves are smaller than the sweet spot (or only the bigger side)
    def g(v): c=comps(f0*v,p0)[:,:,1]; x=comps(f0,p0); a=x[:,:,1]; small=(f0<1.6)[:,None]; x[:,:,1]=np.where(small==lowv,c,a); return score(c=x)
    return g
CB={"face scale":(lambda v:smear(0,v),[.8,1,1.15,1.3,1.5,1.8,2.2],1),"score averaged over size error s":(smear,[0,.15,.25,.35,.5],0),"three-point version":(smear3,[0,.25,.35],0),
"scale west only":(regs(["west"]),[.8,1,1.2,1.4],1),"scale sagres only":(regs(["sagres"]),[.8,1,1.2,1.4],1),"scale south only":(regs(["south"]),[.8,1,1.2,1.4],1),
"advanced only":(lev(0),[.8,1,1.2,1.4],1),"expert only":(lev(1),[.8,1,1.2,1.4],1),"only small (<1.6 m)":(oneside(True),[.8,1,1.2,1.4],1),"only big (>1.6 m)":(oneside(False),[.7,.85,1,1.2,1.4],1),
"scale after averaging .3":(lambda v:smear(.3,v),[.8,1,1.15,1.3,1.5],1)}
if __name__=="__main__":
    FO=fd(3); b0,_=run({0:S0},FO)
    for k,(fn,vs,now) in CB.items():
        SV={v:fn(v) for v in vs}; o,p=run(SV,FO); g=o-b0; lo_,hi=boot(g); full={v:max(fitll(S,b,np.ones(nG,bool)).mean() for b in BET) for v,S in SV.items()}
        print(f"{k:<34} gain {g.mean():+.4f} [{lo_:+.4f},{hi:+.4f}] MF {g[~era].mean():+.4f} | ll",{v:round(float(x-full[now]),3) for v,x in full.items()},"| rank",{v:float(rank(S).mean().round(3)) for v,S in SV.items()},"MF",{v:float(rank(S)[~era].mean().round(3)) for v,S in SV.items()})
    fa=(np.bincount(own,f0,len(cnt))/cnt).reshape(-1,26); print("said at chosen beach p10/50/90",np.percentile(fa[I,ch],[10,50,90]).round(2)); best=S0.argmax(1); print("said at our first choice",np.percentile(fa[I,best],[10,50,90]).round(2),collections.Counter(SPOTS[b] for b in best).most_common(8))
