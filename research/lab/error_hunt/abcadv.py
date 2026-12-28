"""Which true height exponent fits the reports once a choosy guide, input error and reading error are allowed for?"""
from sim_adv import *
import sys
rng=np.random.default_rng(int(sys.argv[1]) if len(sys.argv)>1 else 1); mf=era==0; lH=np.log(h0A); K=np.arange(len(names)); mH=lo.mean()
kS=np.clip(np.round((lf-lg[0])/(lg[1]-lg[0])).astype(int),0,119); scS=np.take_along_axis(T,kS[:,:,None],2)[:,:,0]
def ex(ys,said,h,m): 
    X=np.c_[np.ones(m.sum()),photo[m],h[m]-h[m].mean()]; t=(ys-said)[m]; b=fit(X,[1,.3,1],t,W[m]); return b[2],np.std(t-X[:,:2]@fit(X[:,:2],[1,.3],t,W[m]))
def stats(ys,pk):
    said=np.maximum(np.log(.15),lf[np.arange(n),pk]); h=lH[np.arange(n),pk]; a,b=ex(ys,said,h,mf); c,d=ex(ys,said,h,~mf)
    rk=np.mean((scS>scS[np.arange(n),pk][:,None]).mean(1)); return np.array([a,b,c,d,rk,ys[mf].std(),ys[~mf].std(),h.std()])
obs=stats(y,sidx)
def world(de,sb,sd,xe,so,temp,rej):
    s2=np.sqrt(sb**2+(era*xe**2)); tr=lf+de*(lH-mH)+(rng.normal(0,1,n)*np.sqrt(sd**2+era*xe**2/2))[:,None]
    ys=np.zeros(n);pk=np.zeros(n,int); todo=np.arange(n); tt=np.zeros((n,len(names)))
    for a in range(12):
        z=tr[todo]+rng.normal(0,1,(len(todo),len(names)))*s2[todo][:,None]
        k=np.clip(np.round((z-lg[0])/(lg[1]-lg[0])).astype(int),0,119); sc=T[todo[:,None],K,k]; p=lp+sc/temp; g=p+rng.gumbel(size=p.shape); j=g.argmax(1); r=np.arange(len(todo))
        good=(sc[r,j]>=rej)|(rng.random(len(todo))<.08)|(a==11); i=todo[good]; pk[i]=j[good]; ys[i]=z[r,j][good]; tt[i]=z[good]; todo=todo[~good]
        if not len(todo): break
    return ys+rng.normal(0,so,n),pk,tt
if __name__=="__main__":
    print("observed stats",obs.round(2))
    M=15000; P=np.c_[rng.uniform(-.6,.15,M),rng.uniform(.05,.45,M),rng.uniform(0,.25,M),rng.uniform(0,.35,M),rng.uniform(.12,.35,M),np.exp(rng.uniform(np.log(.4),np.log(60),M)),rng.uniform(0,4,M)]
    Q=np.array([stats(*world(*p)[:2]) for p in P]); np.savez(f"lab/abcadv{sys.argv[1] if len(sys.argv)>1 else 1}.npz",P=P,Q=Q,obs=obs)
