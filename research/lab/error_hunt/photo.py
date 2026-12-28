from cv import *
FO=folds(20); t=y-l0; one=np.ones((n,1)); rg=np.random.default_rng(5)
A=np.c_[one,era]; e0=np.abs(t-cvpred(A,[1,.3],t,FO)).mean(0); B_=np.c_[one,era,photo]; e1=np.abs(t-cvpred(B_,[1,.3,.3],t,FO)).mean(0); g=e0-e1; print("photo-only term: gain %+.4f"%g.mean(),boot(g).round(4),"MF %+.4f"%g[era==0].mean())
FS=folds(4,seed=2); b0=np.abs(t-cvpred(A,[1,.3],t,FS)).mean(); o=b0-np.abs(t-cvpred(B_,[1,.3,.3],t,FS)).mean(); nl=[]
for _ in range(400):
    ph=photo.copy()
    for e in(0,1): i=np.nonzero(era==e)[0]; ph[i]=ph[rg.permutation(i)]
    nl.append(b0-np.abs(t-cvpred(np.c_[one,era,ph],[1,.3,.3],t,FS)).mean())
print("label shuffle p=%.3f"%((1+sum(v>=o for v in nl))/401))
for nm,m in (("photo only",photo>0),("text+photo",bas=="text+photo"),("text",bas=="text"),("press",bas=="press"),("all but photo only",photo==0)):
    lo_,hi=boot(t,m); print(f"  {nm:<20} n={m.sum():<4} seen/said x{math.exp(t[m].mean()):.2f} [{math.exp(lo_):.2f},{math.exp(hi):.2f}]")
# is it just that photo-only rows sit at small predicted sizes? same comparison at equal prediction
X=np.c_[one,era,photo,l0-l0.mean()]; b=fit(X,[1,.3,1,1],t,W); print("photo-only effect at equal predicted size x%.2f, at equal size and slope %.2f"%(math.exp(b[2]),b[3]))
