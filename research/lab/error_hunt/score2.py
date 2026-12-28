from score1 import *
OFF.clear(); AR=[{"date":r["date"],"time":r.get("time"),"spot":s} for r in G for s in SPOTS]
DV=Data(AR); closing(False); FIXN[0]=False; DN=Data(AR); closing(True); FIXN[0]=True; DT=DV
qs=np.array([[SP[SPOTS[i]]["quality"][lv] for lv in("advanced","expert")] for i in spI]); top=np.array([[SP[SPOTS[i]]["max_face"][lv] for lv in("advanced","expert")] for i in spI],float)
cur=np.array([SP[SPOTS[i]]["current"] for i in spI]); hol=np.array([SP[SPOTS[i]]["hollow"] for i in spI]); mn=np.array([SP[SPOTS[i]].get("min_face") or 0 for i in spI])
ip=interp
def comps(f,per):
    X=C.copy(); 
    for k,lv in enumerate(("advanced","expert")):
        s=ip(f,model.SIZE[lv])*ip(f/top[:,k],[(0.85,1),(1.0,.7),(1.2,.15),(1.35,0)])
        if k==0: s=s*ip(f*f*per*(1+model.PROFILE["current_weight"]*(cur-1)),model.MY_POWER)*np.maximum(0,1-model.PROFILE["hollow_weight"]*hol*ip(f,[(1.2,.6),(1.8,1),(2.5,2)]))
        s=np.where(mn>0,s*ip(f/np.maximum(mn,.1),[(.7,0),(.95,.8),(1.1,1)]),s); X[:,k,1]=np.where(qs[:,k]>0,s,0); X[:,k,4]=ip(per,model.PERIOD[lv])
    return X
def F_(D=DV,mult=1.,**kw): f,_,p=D.hourly(**kw); return score(c=comps(f*mult,p))
def powr(k): return lambda v: score(tuple(v if j==k else 1 for j in range(5)))
fac=np.log(np.array([SP[SPOTS[i]]["factor"] for i in spI]))
def withfac(v): f,_,p=DV.hourly(); return score(c=comps(f*np.exp((v-1)*fac),p))
def usual(v):
    f,_,p=DV.hourly(); u=np.array([np.log(np.maximum(f[spI==i],.05)).mean() for i in range(26)])[spI]; return score(c=comps(np.exp((1-v)*np.log(np.maximum(f,.02))+v*u),p))
def tonel(v):
    w=C[:,0,2].copy(); t=SPOTS.index("tonel")
    for i in np.nonzero(spI==t)[0]:
        a,b,c=W3[i]; k=v if (c-315)%360<=65 else 1; w[i]=model.wind_score(a*k,b*k,c,SP["tonel"])[0]
    return score(wd=w)
CA={"quality weight":(powr(0),[0,.5,1,1.5,2,3],1),"size weight":(powr(1),[.4,.7,1,1.5,2],1),"wind weight":(powr(2),[.4,.7,1,1.4,2],1),"tide weight":(powr(3),[0,.5,1,1.5,2],1),"period weight":(powr(4),[0,.5,1,2,3],1),
"wind speed scale":(lambda v:score(wd=wind(v)),[.6,.8,1,1.2,1.4],1),"face scale":(lambda v:F_(mult=v),[.75,.87,1,1.15,1.3],1),"height exponent":(lambda v:F_(hexp=v),[.4,.5,.6,.7,.8,.9,1.],.8),
"more from NW":(lambda v:F_(nw=v),[-.4,-.2,0,.2,.4,.6],0),"spot factors kept":(withfac,[0,.5,1,1.5],1),"mix in usual size":(usual,[0,.2,.4,.6,1],0),"Tonel lee in N wind":(tonel,[.4,.5,.6,.8,1],1),
"WRAP_PERIOD tilt":(lambda v:F_(w9=.85+v,w6=.7+2*v,w18=1.05-v),[-.15,0,.1,.2],0),"exposure spread":(lambda v:F_(spread=v),[.6,.8,1,1.3,1.6],1),"cosine power":(lambda v:F_(cos=v),[0,.5,1,2],.5),
"missing energy (0 no,1 total,2 vector)":(lambda v:F_((DN,DT,DV)[v]),[0,1,2],2)}
BET=(1.5,2.5,3.5,5,7)
def fitll(S,beta,tr):
    c=np.bincount(ch[tr],minlength=26)+.5; a=np.log(c); u=beta*S/10
    for _ in range(12): P=np.exp(a+u[tr]); P/=P.sum(1,keepdims=True); a+=np.log(c/(P.sum(0)+.5))
    q=a+u; q=q-q.max(1,keepdims=True); return q[I,ch]-np.log(np.exp(q).sum(1))
def fd(rep,seed=0): return [np.random.default_rng(seed+r).permutation(len(ud))%8 for r in range(rep)]
def run(SV,FO):
    """per fold: value and beta that explain the training days best, scored on the others"""
    out=np.zeros(nG); pick=[]
    for fo in FO:
        ff=fo[di]
        for j in range(8):
            te=ff==j; best=max(((fitll(S,b,~te),v) for v,S in SV.items() for b in BET),key=lambda x:x[0][~te].sum()); out[te]+=best[0][te]/len(FO); pick.append(best[1])
    return out,collections.Counter(pick)
if __name__=="__main__":
    print("check rebuild",np.abs(F_()-S0).max()); FO=fd(3)
    b0,_=run({0:S0},FO); print("base ll %.3f rank %.3f top5 %.2f missed %.2f"%(b0.mean(),r0.mean(),(r0<=.16).mean(),(S0[I,ch]<2).mean()))
    for k,(fn,vs,now) in CA.items():
        SV={v:fn(v) for v in vs}
        if "missing" in k: 
            for v in vs: print(f"{k}: {v}  ll {run({0:SV[v]},FO)[0].mean():+.3f} MF {run({0:SV[v]},FO)[0][~era].mean():+.3f} rank {rank(SV[v]).mean():.3f} MF {rank(SV[v])[~era].mean():.3f}"); 
            continue
        o,p=run(SV,FO); g=o-b0; lo_,hi=boot(g); full={v:max(fitll(S,b,np.ones(nG,bool)).mean() for b in BET) for v,S in SV.items()}
        print(f"{k:<22} gain {g.mean():+.4f} [{lo_:+.4f},{hi:+.4f}] MF {g[~era].mean():+.4f} picks {dict(p.most_common(3))} | ll by value",{v:round(x-full[now],3) for v,x in full.items()},"| rank",{v:rank(S).mean().round(3) for v,S in SV.items()})
