from cv import *
t=y-l0; FO=folds(20)
def cmp(name,A,sa,Bx,sb,m=None):
    a=np.abs(t-cvpred(A,sa,t,FO)).mean(0); b=np.abs(t-cvpred(Bx,sb,t,FO)).mean(0); g=a-b; lo_,hi=boot(g); print(f"{name:<52} gain {g.mean():+.4f} [{lo_:+.4f},{hi:+.4f}] MF {g[era==0].mean():+.4f} coef {np.round(fit(Bx,sb,t,W)[3:],2)}")
hx,hp=F["height exponent"]; nx,np_=F["wrap: more from NW"]; rx,rp=F["rising tide"]
cmp("NW given exponent",np.c_[N0,hx],N0p+hp,np.c_[N0,hx,nx],N0p+hp+np_)
cmp("exponent given NW",np.c_[N0,nx],N0p+np_,np.c_[N0,nx,hx],N0p+np_+hp)
cmp("rising given exponent",np.c_[N0,hx],N0p+hp,np.c_[N0,hx,rx],N0p+hp+rp)
for k in ("spot factors, shrunk","region bias","WRAP_PERIOD curve","exposure spread","season","tide height","SHORT curve","onshore wind on size"):
    cmp(k+" given exponent",np.c_[N0,hx],N0p+hp,np.c_[N0,hx,F[k][0]],N0p+hp+list(F[k][1]))
one=np.ones((n,1))
cmp("photo-basis term",np.c_[one,era],[1,.3],np.c_[one,era,photo],[1,.3,.3]); cmp("era term",np.c_[one,photo],[1,.3],np.c_[one,photo,era],[1,.3,.3])
sch=(np.array([r["source_type"] for r in SZ])=="school")*1.
cmp("school source instead of photo basis",np.c_[one,era],[1,.3],np.c_[one,era,sch],[1,.3,.3])
# NW by spot group and era
nw=(reg!="west")*np.clip(np.where(dr>180,dr,360+dr)-300,0,45)/20; e=t-N0@fit(N0,N0p,t,W)
for nm,m in (("ERA5 S+Sag",(era>0)&(reg!="west")),("MF S+Sag",(era==0)&(reg!="west"))):
    print(nm,"resid by dir:",[(a,b,int(q.sum()),round(e[q].mean(),2),round(e[q].std()/max(1,q.sum())**.5,2)) for a,b in ((200,285),(285,300),(300,315),(315,330),(330,360)) for q in [m&(dr>=a)&(dr<b)] if q.sum()])
