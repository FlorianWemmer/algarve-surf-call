from cv import *
t=y-l0; FO=folds(20); lf_=np.log(np.array([SP[s]["factor"] for s in spot]))
e0=np.abs(t-cvpred(N0,N0p,t,FO)).mean(0)
def rep(nm,tt,X,sd):
    e=np.abs(tt-cvpred(X,sd,tt,FO)).mean(0); g=e0-e; a,b=boot(g); print(f"{nm:<56} err {e.mean():.3f} MF {e[era==0].mean():.3f}  vs current factors {g.mean():+.4f} [{a:+.4f},{b:+.4f}] MF {g[era==0].mean():+.4f}")
rep("current factors",t,N0,N0p); ts=t+lf_
rep("all factors 1",ts,N0,N0p)
for sd in (.08,.15,.25,.4): rep(f"from 1, region sd .1 + spot sd {sd}",ts,np.c_[N0,R_,S_],N0p+[.1]*3+[sd]*S_.shape[1])
for a in (.25,.5,.75): rep(f"current factors to the power {1-a}",t+a*lf_,N0,N0p)
sp_u=sorted(set(spot)); b=fit(np.c_[N0,R_,S_],N0p+[.1]*3+[.2]*S_.shape[1],ts,W); bb=dict(zip(sp_u,b[6:]))
old=Data(SZ); lold=np.log(np.maximum(.15,old.said())); dl=l0-lold
print("mean energy repair on MF rows, log",dl[era==0].mean().round(3),"region",{r:dl[(era==0)&(reg==r)].mean().round(3) for r in("west","sagres","south")})
r0=t-N0@fit(N0,N0p,t,W)
for s in sp_u: 
    m=spot==s; print(f"  {s:<16} n={m.sum():<3} mf {(m&(era==0)).sum():<3} factor now {SP[s]['factor']:.2f}  refit {math.exp(bb[s]+b[3+['west','sagres','south'].index(SP[s]['region'])]):.2f}  leftover {r0[m].mean():+.2f} se {.4/m.sum()**.5:.2f}")
from scipy import stats
z=np.array([r0[spot==s].mean()/(r0.std()/ (spot==s).sum()**.5) for s in sp_u]); print("spot leftovers chi2 %.1f on %d, p %.2f"%((z**2).sum(),len(z)-1,1-stats.chi2.cdf((z**2).sum(),len(z)-1)))
# level by era, at PHOTO 1.16 and by basis
for nm,m in (("MF",era==0),("ERA5",era>0),("MF not photo",(era==0)&(photo==0)),("MF photo",(era==0)&(photo>0)),("ERA5 not photo",(era>0)&(photo==0)),("ERA5 photo",(era>0)&(photo>0)),("MF high rel",(era==0)&(rel=="high")),("all high rel",rel=="high")):
    lo_,hi=boot(t,m); print(f"  {nm:<16} n={m.sum():<4} seen/said x{math.exp(t[m].mean()):.2f} 90% [{math.exp(lo_):.2f},{math.exp(hi):.2f}]")
