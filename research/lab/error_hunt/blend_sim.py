"""In worlds where the model's physics is right and a guide picks the beach: how much does 'mix in the usual size' or 'exponent fitted to
reports' seem to gain on the reports, and what does it do on all other beach-days?"""
from abcadv import *
Z=[np.load(f"lab/abcadv{s}.npz") for s in (1,2,3,4)]; P=np.concatenate([z["P"] for z in Z]); Q=np.concatenate([z["Q"] for z in Z]); o_=Z[0]["obs"]; sd=np.array([.088,.045,.078,.042,.019,.059,.073,.041]); d=np.sqrt((((Q-o_)/sd)**2).sum(1))
m=np.abs(P[:,0])<.05; top=P[np.nonzero(m)[0][np.argsort(d[m])[:60]]]
FO=folds(1); out=[]
for p in top:
    p=p.copy(); p[0]=0; ys,pk,tt=world(*p); said=np.maximum(np.log(.15),lf[np.arange(n),pk]); ff=FO[0][di]; row=[]
    h=lH[np.arange(n),pk]; e=np.zeros((4,n)); A=np.zeros((4,n))
    for j in range(10):
        te=ff==j; tr=~te; t=ys-said; b=fit(N0[tr],N0p,t[tr],W[tr]); X=np.c_[N0,h-mH]; bx=fit(X[tr],N0p+[1.],t[tr],W[tr])
        s2=ys-photo*b[1]; gm=np.average(s2[tr],weights=W[tr]); us=np.array([(s2[tr&(pk==k)].sum()+3*gm)/((tr&(pk==k)).sum()+3) for k in range(len(names))])
        base=said+N0@b; e[0,te]=np.abs(ys-base)[te]
        for q,lam in enumerate((.3,.5)): e[1+q,te]=np.abs(ys-((1-lam)*base+lam*(us[pk]+photo*b[1])))[te]
        e[3,te]=np.abs(ys-(said+X@bx))[te]
        # every beach on the test days, against the truth, no photo or era term
        T_=tt[te]; M=np.maximum(np.log(.15),lf[te])+b[0]; A[0,te]=np.abs(T_-M).mean(1)
        for q,lam in enumerate((.3,.5)): A[1+q,te]=np.abs(T_-((1-lam)*M+lam*us)).mean(1)
        A[3,te]=np.abs(T_-(M-b[0]+bx[0]+bx[3]*(lH[te]-mH))).mean(1)
    out.append(np.r_[e[0].mean()-e[1:].mean(1),A[0].mean()-A[1:].mean(1)])
out=np.array(out); 
for i,nm in enumerate(("blend .3","blend .5","exponent fitted")): print(f"{nm:<16} apparent gain on reports {out[:,i].mean():+.3f} [{np.percentile(out[:,i],5):+.3f},{np.percentile(out[:,i],95):+.3f}]   real gain over all beaches {out[:,3+i].mean():+.3f} [{np.percentile(out[:,3+i],5):+.3f},{np.percentile(out[:,3+i],95):+.3f}]")
