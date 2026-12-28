"""Vectorised parametric twin of engine/model.py for the reports only."""
from base import *
st=backtest.stored()
B=np.arange(180)*2.0
P0=dict(level=0.,hexp=.8,texp=.4,s6=.6,s9=.82,w6=.7,w9=.85,w18=1.05,spread=1.,bend=1.,cos=.5,gam=1.,nw=0.,tide=0.,rise=0.,easterly=1.23,west=0.,sagres=0.,south=0.,dirn=0.,perlin=0.,hslin=0.)
SPOTS=list(SP); SI={s:i for i,s in enumerate(SPOTS)}
OPEN=np.array([[v is None for v in VW[s]] for s in SPOTS],float); FAC=np.array([SP[s]["facing"] for s in SPOTS],float)
def interp(x,pts): return np.interp(x,[a for a,_ in pts],[b for _,b in pts])
class Data:
    def __init__(s,recs,rest="none",era_t=1.0,fillS=False,only=None):
        """rest: none|total|vector  era_t: factor on ERA5 periods  fillS: ERA5 bay cells without data take the open cell"""
        s.recs=recs; hh=[];own=[]
        for n,r in enumerate(recs):
            raw=st[r["date"]]; sp=SP[r["spot"]]; era=raw["model"]=="era5_ocean"
            runoff=OFF.setdefault(r["date"],model.prepare(raw)); zz=TID.get(r["date"])
            if zz is None:
                times=raw["sea"]["sagres"]["time"]; t0=datetime.fromisoformat(times[0]); z,_=tide.series(times),0
                ext=[((t-t0).total_seconds()/3600,v,k) for t,v,k in tide.extremes(t0-timedelta(hours=8),t0+timedelta(hours=len(times)+8))]
                zz=TID[r["date"]]=(z,ext)
            for h in backtest.hours(r.get("time")):
                if h>23: continue
                def tr(cell,off,loc=False):
                    c=raw["waves"][cell]
                    if era and fillS and not (c["wave_height_meteofrance_wave"][h] or 0): c=raw["waves"]["SW"]
                    T,_=model.trains(c,h,off,rest=not loc)
                    g=lambda k:c[k+"_meteofrance_wave"][h]
                    if era: T=[(a,b*era_t,d) for a,b,d in T]
                    elif rest!="none" and g("wave_height"):
                        k=off["k"]; E=(g("wave_height")*k)**2; e=E-sum(a*a for a,_,_ in T)
                        if e>.05*E and e>.04:
                            dt,pt=g("wave_direction"),g("wave_period")*1.15
                            if rest=="vector":
                                x=E*math.sin(math.radians(dt))-sum(a*a*math.sin(math.radians(d)) for a,_,d in T); y=E*math.cos(math.radians(dt))-sum(a*a*math.cos(math.radians(d)) for a,_,d in T)
                                dt=math.degrees(math.atan2(x,y))%360; pt=max(5,min(18,(pt*E-sum(a*a*b for a,b,_ in T))/e))
                            T=T+[(math.sqrt(e),pt,dt)]
                    return T
                L=[]
                if sp["region"]=="west":
                    T=tr(sp["cell"],runoff["W3"][h]); L=[(a,b,d,1 if "wrap" not in sp else 0) for a,b,d in T if "wrap" not in sp or 200<=d<=360]
                else:
                    L=[(a,b,d,0) for a,b,d in tr("SW",runoff["SW"][h]) if 225<=d<=360 or d<20]
                    L+=[(a,b,d,2) for a,b,d in tr(sp["cell"],{"k":1.0,"peak":runoff["W3"][h]["peak"]},True) if 70<=d<225]
                tf,trend=model.tide_state(zz[0],zz[1],h)
                ts=model.lerp(tf,[(0.1,sp["tide_size"][0]),(.5,sp["tide_size"][1]),(.9,sp["tide_size"][2])]) if sp.get("tide_size") else 1
                hh.append((L,tf,trend,ts)); own.append(n)
        N=len(hh); K=max(len(x[0]) for x in hh)
        s.own=np.array(own); s.n=len(recs); s.h=np.zeros((N,K)); s.t=np.full((N,K),10.); s.d=np.zeros((N,K)); s.k=np.zeros((N,K),int)
        for i,(L,*_) in enumerate(hh):
            for j,(a,b,d,k) in enumerate(L): s.h[i,j],s.t[i,j],s.d[i,j],s.k[i,j]=a,b,d%360 if k else d,k
        s.tf=np.array([x[1] for x in hh]); s.trend=np.array([x[2] for x in hh],float); s.ts=np.array([x[3] for x in hh])
        s.sp=np.array([SI[recs[n]["spot"]] for n in own]); s.cnt=np.bincount(s.own,minlength=s.n)
        s.reg=np.array([SP[recs[n]["spot"]]["region"] for n in own]); s.fac=np.array([SP[recs[n]["spot"]]["factor"] for n in own])
        s.wr=np.zeros((N,K))
        for i in range(N):
            sp=SP[SPOTS[s.sp[i]]]
            if "wrap" in sp:
                for j in range(K):
                    if s.h[i,j]>0 and s.k[i,j]==0: s.wr[i,j]=model.lerp(s.d[i,j]+(360 if FIXN[0] and s.d[i,j]<180 else 0),sp["wrap"])*sp.get("wrap_scale",1)
        s.arr=np.array([SPOTS[q]=="arrifana" for q in s.sp]); s._e={}
    def expo(s,spread,bend,cosp):
        key=(round(spread,4),round(bend,4),round(cosp,4))
        if key in s._e: return s._e[key]
        m=(s.h>0)&(s.k>0); i,j=np.nonzero(m); t=s.t[i,j]; d=s.d[i,j]; q=s.sp[i]
        sg=np.hypot(spread*interp(t,[(5,30),(9,22),(13,16),(18,13)]),bend*interp(t,[(6,6),(10,12),(14,19),(18,24)]))
        w=np.exp(-.5*(((B[None]-d[:,None]+180)%360-180)/sg[:,None])**2)
        c=np.maximum(0,np.cos(np.radians(B[None]-FAC[q][:,None])))**cosp*OPEN[q]
        out=np.zeros_like(s.h); out[i,j]=np.sqrt((w*c).sum(1)/w.sum(1))
        if len(s._e)<400: s._e[key]=out
        return out
    def hourly(s,**kw):
        p={**P0,**kw}; ex=s.expo(p["spread"],p["bend"],p["cos"])
        wp=interp(s.t,[(6,p["w6"]),(9,p["w9"]),(12,1.),(18,p["w18"])])
        wr=np.minimum(1,s.wr**p["gam"]*wp*np.exp(p["nw"]*np.clip(s.d-300,0,45)/20*(~s.arr)[:,None]))
        a=np.where(s.k==0,s.h*wr,np.where(s.k==1,s.h*ex,s.h*p["easterly"]*ex))
        e=(a*a).sum(1); h0=np.sqrt(e); per=np.where(e>0,(a*a*s.t).sum(1)/np.maximum(e,1e-9),10)
        sh=interp(per,[(6,p["s6"]),(9,p["s9"]),(12,1.)])
        f=np.exp(p["level"])*sh*.39*9.81**.2*(h0/1.)**p["hexp"]*per**p["texp"]*s.fac*s.ts*np.exp(p["tide"]*(s.tf-.5)+p["rise"]*s.trend/2)
        # exponents pivot at 1.5 m and 13 s at the beach so that level and slope stay separate
        f*=1.5**(.8-p["hexp"])*13**(.4-p["texp"])
        for r in ("west","sagres","south"): f=np.where(s.reg==r,f*math.exp(p[r]),f)
        return f,h0,per
    def said(s,**kw):
        f,_,_=s.hourly(**kw); return np.bincount(s.own,f,s.n)/s.cnt
OFF,TID={},{}
FIXN=[True]; LO=model.left_over
def closing(on): model.left_over=LO if on else (lambda *a:None)
SZ=[r for r in R if r.get("face_m_est") is not None]
