from pm import *
rng=np.random.default_rng(7)
SZ=[r for r in SZ if r["face_m_est"]>.45]              # same rows as bench.py
seen=np.array([r["face_m_est"] for r in SZ]); y=np.log(seen); n=len(y)
era=np.array([st[r["date"]]["model"]=="era5_ocean" for r in SZ],float); bas=np.array([basis(r) for r in SZ]); photo=(bas=="photo").astype(float)
reg=np.array([SP[r["spot"]]["region"] for r in SZ]); spot=np.array([r["spot"] for r in SZ]); date=np.array([r["date"] for r in SZ]); rel=np.array([r["reliability"] for r in SZ])
D=Data(SZ,era_t=1.17/1.31)
L=lambda **k: np.log(np.maximum(.15,D.said(**k)))
l0=L()
hs=np.array([st[r["date"]]["waves"]["W3" if SP[r["spot"]]["region"]=="west" else "SW"]["wave_height_meteofrance_wave"][12] for r in SZ])
dr=np.array([st[r["date"]]["waves"]["SW"]["wave_direction_meteofrance_wave"][12] for r in SZ],float)
_,h0h,perh=D.hourly(); mean=lambda x: np.bincount(D.own,x,n)/D.cnt
per=mean(perh); tf=mean(D.tf); tr_=mean(D.trend); lo=mean(np.log(np.maximum(.05,h0h)))
tr_=np.array([a if r.get("time") and ":" in r["time"] else 0 for a,r in zip(tr_,SZ)])
def J(name,step,**base):
    return (L(**{name:P0[name]+step})-L(**{name:P0[name]-step}))/(2*step)
sh=lambda a: a-np.average(a)
W=np.where(era>0,.6,1.)*np.where(rel=="low",.5,1.)
# feature sets: name -> (matrix, prior sd per column). Columns are d log(face) / d parameter.
F={}
F["height exponent"]=(np.c_[J("hexp",.05)],[.2]); F["period exponent"]=(np.c_[J("texp",.05)],[.2])
F["both exponents"]=(np.c_[J("hexp",.05),J("texp",.05)],[.2,.2])
F["SHORT curve"]=(np.c_[J("s9",.05),J("s6",.05)],[.15,.15])
F["WRAP_PERIOD curve"]=(np.c_[J("w9",.05),J("w18",.05)],[.2,.2])
F["wrap: power on share"]=(np.c_[J("gam",.1)],[.3]); F["wrap: more from NW"]=(np.c_[J("nw",.1)],[.3])
F["exposure spread"]=(np.c_[J("spread",.1)],[.4]); F["exposure bend"]=(np.c_[J("bend",.1)],[.5]); F["cosine weight"]=(np.c_[J("cos",.1)],[.5])
F["easterly"]=(np.c_[J("easterly",.1)],[.3])
R_=np.c_[[(reg==r)*1. for r in("west","sagres","south")]].T
F["region bias"]=(R_-R_.mean(0),[.15]*3)
S_=np.c_[[(spot==s)*1. for s in sorted(set(spot))]].T
F["spot factors, shrunk"]=(S_,[.15]*S_.shape[1]); F["spot factors, loose"]=(S_,[.4]*S_.shape[1])
F["tide height"]=(np.c_[tf-.5],[.3]); F["rising tide"]=(np.c_[tr_/2],[.2])
F["tide height, south+sagres"]=(np.c_[(tf-.5)*(reg!="west")],[.3])
wind=[];
import pickle; rows=pickle.load(open("lab/feat.pkl","rb"))[0]; rows=[r for r in rows if r["seen"] is not None and r["seen"]>.45]
on=np.array([r["onsh"] for r in rows])/20; ws=np.array([r["ws"] for r in rows]); mon=np.array([r["month"] for r in rows])
F["onshore wind on size"]=(np.c_[on],[.2]); F["season"]=(np.c_[np.cos(2*np.pi*(mon-1)/12)],[.2])
F["shrink to spot's usual size"]=(np.c_[-(l0-np.array([np.mean(l0[spot==s]) for s in spot]))],[.5])
F["shrink to overall size"]=(np.c_[-(l0-l0.mean())],[.5])
N0=np.c_[np.ones(n),photo,era]; N0p=[1.,.3,.3]
def fit(X,sd,t,w,sig=.33,k=1.5,it=8):
    """Huber ridge regression."""
    Pm=np.diag(1/np.array(sd)**2); u=np.ones(len(t)); b=np.zeros(X.shape[1])
    for _ in range(it):
        a=w*u/sig**2; b=np.linalg.solve(X.T@(X*a[:,None])+Pm,X.T@(a*t)); r=np.abs(t-X@b)*np.sqrt(w)/sig; u=np.minimum(1,k/np.maximum(r,1e-9))
    return b
ud,di=np.unique(date,return_inverse=True)
def folds(rep,k=10,seed=0):
    g=np.random.default_rng(seed); return [g.permutation(len(ud))%k for _ in range(rep)]
def cvpred(X,sd,t,FO,k=10):
    out=np.zeros((len(FO),len(t)))
    for q,f in enumerate(FO):
        ff=f[di]
        for j in range(k):
            te=ff==j; b=fit(X[~te],sd,t[~te],W[~te]); out[q,te]=X[te]@b
    return out
def gains(t,names,FO):
    """mean |error| now minus with the change, per row (averaged over repeats), against the same nuisance terms"""
    b=np.abs(t-cvpred(N0,N0p,t,FO)).mean(0); G={}
    for k in names:
        X,sd=F[k]; G[k]=b-np.abs(t-cvpred(np.c_[N0,X],N0p+list(sd),t,FO)).mean(0)
    return b,G
def boot(x,m=None,B=4000,seed=1):
    g=np.random.default_rng(seed); s=np.bincount(di,x*(1 if m is None else m),len(ud)); c=np.bincount(di,np.ones(n) if m is None else m*1.,len(ud)); i=g.integers(0,len(ud),(B,len(ud)))
    q=s[i].sum(1)/np.maximum(1,c[i].sum(1)); return np.percentile(q,[5,95])
if __name__=="__main__":
    t=y-l0; b=fit(N0,N0p,t,W); print("nuisance: level %.3f photo %+.3f era5 %+.3f"%tuple(b), "resid sd",(t-N0@b).std().round(3),"mf",(t-N0@b)[era==0].std().round(3))
    FO=folds(20); base,G=gains(t,F,FO); print("baseline CV mean |log err| all %.3f  MF %.3f"%(base.mean(),base[era==0].mean()))
    # null: model right, residuals shuffled within era and basis
    fitted=N0@b; res=t-fitted; null={k:[] for k in F}; mx=[]
    FO2=folds(3,seed=5)
    grp=era*2+photo
    for s in range(200):
        r2=res.copy()
        for q in np.unique(grp): i=np.nonzero(grp==q)[0]; r2[i]=res[rng.permutation(i)]
        _,g=gains(fitted+r2,F,FO2)
        for k in F: null[k].append(g[k].mean())
        mx.append(max(g[k].mean() for k in F))
    print("%-30s %-24s %7s %16s %8s %6s"%("change","fitted value(s)","gain","90% interval","MF gain","p"))
    for k in sorted(F,key=lambda k:-G[k].mean()):
        X,sd=F[k]; bb=fit(np.c_[N0,X],N0p+list(sd),t,W)[3:]; lo_,hi=boot(G[k]); p=(1+sum(v>=G[k].mean() for v in null[k]))/201
        print("%-30s %-24s %+7.4f [%+.4f,%+.4f] %+8.4f %6.3f"%(k," ".join("%+.2f"%v for v in bb[:3]),G[k].mean(),lo_,hi,G[k][era==0].mean(),p))
    print("null: best of all candidates, 95th pct %.4f; p for the best one %.3f"%(np.percentile(mx,95),(1+sum(v>=max(G[k].mean() for k in F) for v in mx))/201))
