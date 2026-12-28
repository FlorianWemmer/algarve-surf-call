from cv import *
closing(False); FIXN[0]=False; lold=np.log(np.maximum(.15,Data(SZ).said())); closing(True); FIXN[0]=True; lE=np.log(np.maximum(.15,Data(SZ).said())); mf=era==0
for nm,l in (("before",lold),("after",lE)):
    for pn,ph in (("PHOTO 1.16 for all",np.full(n,math.log(1.16))),("photo-only 1.2, others 1",photo*math.log(1.2))):
        g=y-ph-l; print(nm,pn,"| all gap %.3f bias %.2f within30 %.2f | since Oct 2021 gap %.3f bias %.2f within30 %.2f"%(math.exp(np.abs(g).mean())-1,math.exp(g.mean()),(np.abs(g)<.3).mean(),math.exp(np.abs(g[mf]).mean())-1,math.exp(g[mf].mean()),(np.abs(g[mf])<.3).mean()))
v=lambda l:(y-l)[mf]; a,b=v(lold),v(lE); B=[]; rg=np.random.default_rng(1); u,di2=np.unique(date[mf],return_inverse=True)
for _ in range(5000):
    k=np.concatenate([np.nonzero(di2==c)[0] for c in rg.integers(0,len(u),len(u))]); B.append((a[k].std()-b[k].std(), np.abs(a[k]-np.median(a[k])).mean()-np.abs(b[k]-np.median(b[k])).mean()))
B=np.array(B); print("MF scatter %.3f -> %.3f gain 90%% %s; share of bootstraps with a gain %.3f"%(a.std(),b.std(),np.percentile(B[:,0],[5,95]).round(3),(B[:,0]>0).mean()))
# squared-error version of the cross-validated gain, MF days
FO=folds(20); r2=lambda l:((y-l-cvpred(N0,N0p,y-l,FO))**2).mean(0); g=r2(lold)-r2(lE); print("CV mean squared log error MF %.4f -> %.4f gain %+.4f"%(r2(lold)[mf].mean(),r2(lE)[mf].mean(),g[mf].mean()),boot(g,mf).round(4))
ab=lambda l:np.abs(y-l-cvpred(N0,N0p,y-l,FO)).mean(0); print("CV rms MF %.3f -> %.3f"%(r2(lold)[mf].mean()**.5,r2(lE)[mf].mean()**.5))
# only MF rows used for fitting level and photo
