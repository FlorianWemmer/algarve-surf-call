from score3 import *
def one(k,v=1.,p=(1,1,1,1,1),s=0):
    c=comps(f0*v,p0); 
    if s: z,w=np.polynomial.hermite_e.hermegauss(5); w=w/w.sum(); c[:,:,1]=sum(b*comps(f0*v*np.exp(s*a),p0)[:,:,1] for a,b in zip(z,w))
    x=10*np.prod(c**np.array(p),2)[:,k]; return (np.bincount(own,x,len(cnt))/cnt).reshape(-1,26)
FO=fd(3); b0,_=run({0:S0},FO)
def line(nm,S):
    o,_=run({0:S},FO); g=o-b0; lo_,hi=boot(g); r=rank(S); lo2,hi2=boot(r0-r); print(f"{nm:<34} ll gain {g.mean():+.3f} [{lo_:+.3f},{hi:+.3f}] MF {g[~era].mean():+.3f} | rank {r.mean():.3f} (gain [{lo2:+.3f},{hi2:+.3f}]) MF {r[~era].mean():.3f} top5 {(r<=.16).mean():.2f} missed {(S[I,ch]<2).mean():.2f}")
line("max(advanced,expert) as bench",S0); line("advanced only",one(0)); line("expert only",one(1)); line("mean of both",(one(0)+one(1))/2)
for v in(.85,1.15,1.3): line(f"advanced only, faces x{v}",one(0,v))
line("advanced, averaged over error .25",one(0,1,s=.25)); line("advanced, averaged over error .35",one(0,1,s=.35))
for nm,p in (("quality",0),("size",1),("wind",2),("tide",3),("period",4)):
    for v in(0,.5,1.5,2): q=[1]*5; q[p]=v; line(f"advanced, {nm} weight {v}",one(0,1,q))
