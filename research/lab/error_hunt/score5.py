from score4 import *
def adv(D=DV,mult=1.,p=(1,1,1,1,1),s=0,wd=None,g=None,**kw):
    f,_,pr=D.hourly(**kw); f=f*mult
    if g is not None: f=g(f)
    c=comps(f,pr)
    if s: z_,w=np.polynomial.hermite_e.hermegauss(5); w=w/w.sum(); c[:,:,1]=sum(b*comps(f*np.exp(s*a),pr)[:,:,1] for a,b in zip(z_,w))
    if wd is not None: c[:,:,2]=wd[:,None]
    x=10*np.prod(c**np.array(p),2)[:,0]; return (np.bincount(own,x,len(cnt))/cnt).reshape(-1,26)
def us(v):
    def g(f): u=np.array([np.log(np.maximum(f[spI==i],.05)).mean() for i in range(26)])[spI]; return np.exp((1-v)*np.log(np.maximum(f,.02))+v*u)
    return g
pw=lambda k:(lambda v:adv(p=tuple(v if j==k else 1 for j in range(5))))
CC={"height exponent":(lambda v:adv(hexp=v),[.4,.5,.6,.7,.8,.9,1.],.8),"mix in usual size":(lambda v:adv(g=us(v)),[0,.2,.4,.6],0),"more from NW":(lambda v:adv(nw=v),[-.4,-.2,0,.2,.4],0),"face scale":(lambda v:adv(mult=v),[.8,.9,1,1.1,1.2],1),
"score averaged over size error":(lambda v:adv(s=v),[0,.15,.25,.35],0),"quality weight":(pw(0),[0,.5,1,1.5,2],1),"size weight":(pw(1),[.5,.75,1,1.5],1),"wind weight":(pw(2),[.4,.7,1,1.4],1),"tide weight":(pw(3),[0,.5,1,1.5],1),"period weight":(pw(4),[0,.5,1,2],1),
"wind speed scale":(lambda v:adv(wd=wind(v)),[.6,.8,1,1.2],1),"SHORT curve softer":(lambda v:adv(s6=.6+v,s9=.82+v/2),[-.1,0,.1,.2],0),"WRAP_PERIOD tilt":(lambda v:adv(w9=.85+v,w6=.7+2*v,w18=1.05-v),[-.15,0,.1],0),"exposure spread":(lambda v:adv(spread=v),[.7,1,1.4],1),"cosine power":(lambda v:adv(cos=v),[0,.5,1],.5)}
SVs={k:{v:fn(v) for v in vs} for k,(fn,vs,now) in CC.items()}; A0=adv()
def allg(FO):
    b0,_=run({0:A0},FO); return b0,{k:run(SV,FO)[0]-b0 for k,SV in SVs.items()}
if __name__=="__main__":
    FO=fd(3); b0,Gn=allg(FO)
    # null: the guide follows popularity + our present score, nothing else
    b=max(BET,key=lambda b:fitll(A0,b,np.ones(nG,bool)).sum()); c=np.bincount(ch,minlength=26)+.5; a=np.log(c); u=b*A0/10
    for _ in range(40): P=np.exp(a+u); P/=P.sum(1,keepdims=True); a+=np.log(c/(P.sum(0)+.5))
    rg=np.random.default_rng(3); keep=ch.copy(); null={k:[] for k in CC}; mx=[]; F1=fd(1,9); F1r,G1=allg(F1)
    for s in range(150):
        ch[:]=[rg.choice(26,p=P[i]) for i in range(nG)]; _,g=allg(F1); [null[k].append(g[k].mean()) for k in CC]; mx.append(max(g[k].mean() for k in CC))
    ch[:]=keep
    print("beta",b,"base ll",b0.mean().round(3),"rank",rank(A0).mean().round(3),"| best-of-all under null, 95th pct %.4f"%np.percentile(mx,95))
    for k,(fn,vs,now) in CC.items():
        g=Gn[k]; lo_,hi=boot(g); r=rank(A0); pval=(1+sum(v>=g.mean() for v in null[k]))/151
        bestv=max(SVs[k],key=lambda v:max(fitll(SVs[k][v],b,np.ones(nG,bool)).mean() for b in BET)); q=r-rank(SVs[k][bestv]); l2,h2=boot(q)
        print(f"{k:<32} ll gain {g.mean():+.4f} [{lo_:+.4f},{hi:+.4f}] MF {g[~era].mean():+.4f} p={pval:.3f} best {bestv} rank gain there {q.mean():+.4f} [{l2:+.4f},{h2:+.4f}] | rank",{v:float(rank(S).mean().round(3)) for v,S in SVs[k].items()})
    # the energy repair, judged by choices only
    for nm,Sx,Sy in (("max of levels",score(c=comps(*[DN.hourly()[j] for j in(0,2)])),S0),("advanced",adv(DN),A0)):
        o1,_=run({0:Sx},FO); o2,_=run({0:Sy},FO); g=(o2-o1); q=rank(Sx)-rank(Sy); m=~era; idx=np.nonzero(m)[0]; B=[ (lambda j:(g[j].mean(),q[j].mean()))(rg.choice(idx,len(idx))) for _ in range(4000)]; B=np.array(B)
        print("energy repair, MF days, judged by",nm,"ll %+.3f [%+.3f,%+.3f] rank %.3f -> %.3f gain [%+.3f,%+.3f]"%(g[m].mean(),*np.percentile(B[:,0],[5,95]),rank(Sx)[m].mean(),rank(Sy)[m].mean(),*np.percentile(B[:,1],[5,95])))
