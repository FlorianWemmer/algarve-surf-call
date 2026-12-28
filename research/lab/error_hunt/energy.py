from cv import *
FO=folds(20); LP=math.log(1.16)
closing(False); FIXN[0]=False; lold=np.log(np.maximum(.15,Data(SZ).said())); closing(True); lE=np.log(np.maximum(.15,Data(SZ).said())); FIXN[0]=True; lF=np.log(np.maximum(.15,Data(SZ).said())); lP=np.log(np.maximum(.15,Data(SZ,era_t=1.17/1.31).said()))
def err(l): t=y-l; return np.abs(t-cvpred(N0,N0p,t,FO)).mean(0)          # level, photo and era refitted without the test days
def raw(l): return np.abs(y-LP-l)
mf=era==0
for nm,l,m in (("missing energy",lE,mf),("+ north fix = shipped",lF,mf),("shipped, all rows",lF,mf|True),("ERA5 period x1.17 on top",lP,~mf)):
    for kind,f in (("level refitted",err),("as bench, PHOTO fixed",raw)):
        g=f(lold)-f(l) if 'top' not in nm else f(lF)-f(l); lo_,hi=boot(g,m); print(f"{nm:<28}{kind:<24} n={m.sum()} err {f(lold)[m].mean():.3f}->{f(l)[m].mean():.3f} gain {g[m].mean():+.4f} [{lo_:+.4f},{hi:+.4f}]")
t0=y-lold; r2=lambda l:((y-l-cvpred(N0,N0p,y-l,FO))**2).mean(0); g=r2(lold)-r2(lF); lo_,hi=boot(g,mf); print("CV rms MF %.3f -> %.3f; squared-error gain %+.4f [%+.4f,%+.4f]"%(r2(lold)[mf].mean()**.5,r2(lF)[mf].mean()**.5,g[mf].mean(),lo_,hi))
print("MF resid sd %.3f -> %.3f"%(t0[mf].std(),(y-lF)[mf].std()))
# shuffle check: hand each day's repair to another MF day
dE=lF-lold; i=np.nonzero(mf)[0]; obs=(err(lold)-err(lF))[mf].mean(); osd=t0[mf].std()-(y-lF)[mf].std(); c=[];cs=[]
FS=folds(5,seed=3); 
def err2(l): t=y-l; return np.abs(t-cvpred(N0,N0p,t,FS)).mean(0)
b0=err2(lold)[mf].mean()
for _ in range(1000):
    d=np.zeros(n); d[i]=dE[rng.permutation(i)]; c.append(b0-err2(lold+d)[mf].mean()); cs.append(t0[mf].std()-(t0-d)[mf].std())
print("shuffled repairs: mean gain %+.4f, 95th pct %+.4f, p=%.4f; sd version p=%.4f"%(np.mean(c),np.percentile(c,95),(1+sum(v>=obs for v in c))/1001,(1+sum(v>=osd for v in cs))/1001))
big=mf&(dE>.1); print("rows with repair >10%%: n=%d, abs err %.3f->%.3f; slope of old residual on repair (1 = fully right):"%(big.sum(),err(lold)[big].mean(),err(lF)[big].mean()),np.polyfit(dE[mf],t0[mf],1).round(2))
bs=[np.polyfit(dE[j],t0[j],1)[0] for j in (rng.choice(i,len(i)) for _ in range(2000))]; print("  slope 90%",np.percentile(bs,[5,95]).round(2))
# --- blend with the spot's usual size
print("\nblend")
q=np.array([r.get("quality_1to5") or 0 for r in SZ])
def blend(t_seen,l,lam,FO,mode="seen"):
    """pred = (1-lam) model + lam usual size; everything learned without the test days"""
    out=np.zeros((len(FO),n))
    for a,f in enumerate(FO):
        ff=f[di]
        for j in range(10):
            te=ff==j; tr=~te; t=t_seen-l; b=fit(N0[tr],N0p,t[tr],W[tr]); m=l+N0@b; gm=np.average(t_seen[tr]-photo[tr]*b[1],weights=W[tr])
            us={s:((t_seen-photo*b[1])[tr&(spot==s)].sum()+3*gm)/((tr&(spot==s)).sum()+3) for s in set(spot)}
            u=np.array([us[s] for s in spot])+photo*b[1]; out[a,te]=((1-lam)*m+lam*u)[te]
    return out
e0=np.abs(y-blend(y,l0,0,FO)).mean(0)
for lam in (.2,.3,.5,.7,1):
    e=np.abs(y-blend(y,l0,lam,FO)).mean(0); g=e0-e; lo_,hi=boot(g); 
    print(f"  weight {lam}: gain {g.mean():+.4f} [{lo_:+.4f},{hi:+.4f}] MF {g[mf].mean():+.4f} | quality 1-2 (n={(q[q>0]<=2).sum()}) {g[(q>0)&(q<=2)].mean():+.4f} | seen>=2.4 {g[seen>=2.4].mean():+.4f} | seen<=.8 {g[seen<=.8].mean():+.4f} | said>=2 {g[l0>=np.log(2)].mean():+.4f} said<.8 {g[l0<np.log(.8)].mean():+.4f}")
import pickle
pickle.dump(dict(lold=lold,lE=lF),open("lab/energy.pkl","wb"))
