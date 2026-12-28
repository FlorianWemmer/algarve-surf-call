from pm import *
SZ=[r for r in SZ if r["face_m_est"]>.45]; y=np.log([r["face_m_est"] for r in SZ]); mf=np.array([st[r["date"]]["model"]!="era5_ocean" for r in SZ]); L=lambda D:np.log(np.maximum(.15,D.said()))
out={}
for c in(False,True):
    for f in(False,True):
        closing(c); FIXN[0]=f; l=out[c,f]=L(Data(SZ)); g=y-math.log(1.16)-l; print("left-over",c,"north fix",f,"| all gap %.3f sd %.3f | MF gap %.3f sd %.3f bias %.2f"%(math.exp(abs(g).mean())-1,g.std(),math.exp(abs(g[mf]).mean())-1,g[mf].std(),math.exp(g[mf].mean())))
closing(False); D=Data(SZ); 
for i,r in enumerate(SZ):
    a,b=out[False,False][i],out[False,True][i]
    if abs(a-b)>.03: print(r["date"],r["spot"],"seen",r["face_m_est"],"%.2f -> %.2f"%(math.exp(a),math.exp(b)))
