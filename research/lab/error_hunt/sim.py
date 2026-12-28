"""If the model were right, what would the reports look like after a guide picks the beach? Replays each report date with
made-up truth = model x noise, lets a guide choose by the true conditions, reads the size with error, and refits."""
from cv import *
import sys
rng=np.random.default_rng(11)
import collections
pop=collections.Counter(r["spot"] for r in R); names=[s for s in SPOTS if pop[s]>0]
# model faces at all beaches used by reporters, on each report date, same repairs
recsA=[]; 
for i,r in enumerate(SZ):
    for s in names: recsA.append({"date":r["date"],"time":r.get("time"),"spot":s})
DA=Data(recsA,era_t=1.17/1.31); fA=np.maximum(.02,DA.said()).reshape(n,len(names)); _,h0A,perA=DA.hourly()
h0A=np.maximum(.03,(np.bincount(DA.own,h0A)/DA.cnt)).reshape(n,-1); perA=(np.bincount(DA.own,perA)/DA.cnt).reshape(n,-1)
tfA=(np.bincount(DA.own,DA.tf)/DA.cnt).reshape(n,-1); 
runs={}
ws_=np.zeros((n,len(names)))
for i,r in enumerate(SZ):
    raw=st[r["date"]]
    for j,s in enumerate(names):
        w=raw["wind"][SP[s]["wind"]]; hh=[h for h in backtest.hours(r.get("time")) if h<24]
        ws_[i,j]=np.mean([model.wind_score(*(lambda a:(a[0],a[1],a[2]))(model.blend_wind(w,h)),SP[s])[0] for h in hh])
grid=np.exp(np.linspace(np.log(.05),np.log(9),120))
def scoretab():
    # score as function of true face, precomputed on grid
    T=np.zeros((n,len(names),len(grid)))
    for i in range(n):
        for j,s in enumerate(names):
            T[i,j]=[max(model.fit(SP[s],lv,float(g),float(perA[i,j]),float(ws_[i,j]),float(tfA[i,j])) for lv in("advanced","expert")) for g in grid]
    return T
import os,pickle
pf="lab/scoretab.pkl"
T=pickle.load(open(pf,"rb")) if os.path.exists(pf) else scoretab(); pickle.dump(T,open(pf,"wb"))
lp=np.log(np.array([pop[s] for s in names],float)); sidx=np.array([names.index(s) for s in spot]); lf=np.log(fA); lg=np.log(grid)
def simulate(sd_day,sd_beach,sd_obs,temp,rej=1.0):
    ys=np.zeros(n); pick=np.zeros(n,int)
    for i in range(n):
        for _ in range(30):
            tr=lf[i]+rng.normal(0,sd_day)+rng.normal(0,sd_beach,len(names))
            k=np.clip(np.round((tr-lg[0])/(lg[1]-lg[0])).astype(int),0,len(grid)-1); sc=T[i,np.arange(len(names)),k]
            p=lp+sc/temp; p=np.exp(p-p.max()); p/=p.sum(); j=rng.choice(len(names),p=p)
            if sc[j]>=rej or rng.random()<.1: break
        pick[i]=j; ys[i]=tr[j]+rng.normal(0,sd_obs)
    return ys,pick
def refit(ys,pick):
    said=np.maximum(np.log(.15),lf[np.arange(n),pick]); t=ys-said; h=np.log(h0A[np.arange(n),pick]); X=np.c_[N0,h-h.mean()]; b=fit(X,[1,.3,.3,1],t,W)
    d=np.array([(names[j] and SP[names[j]]["region"]!="west") for j in pick]); nw=d*np.clip(np.where(dr>180,dr,360+dr)-300,0,45)/20
    b2=fit(np.c_[N0,nw],[1,.3,.3,1],t,W); m=X@np.r_[b[:3],0]
    X0=fit(N0,[1,.3,.3],t,W)
    return b[3],b2[3],np.std(t-N0@X0),b[0], np.exp(ys).__array__(),said
if __name__=="__main__":
    # observed
    said=l0; t=y-l0; h=lo; b=fit(np.c_[N0,h-h.mean()],[1,.3,.3,1],t,W); nw=(reg!="west")*np.clip(np.where(dr>180,dr,360+dr)-300,0,45)/20; b2=fit(np.c_[N0,nw],[1,.3,.3,1],t,W)
    obs_rank=[]
    for i in range(n):
        k=np.clip(np.round((lf[i]-lg[0])/(lg[1]-lg[0])).astype(int),0,119); sc=T[i,np.arange(len(names)),k]; obs_rank.append((sc>sc[sidx[i]]).mean())
    print("observed: change in height exponent %+.2f, NW term south %+.2f, resid sd %.2f, chosen rank %.2f, sd seen %.2f"%(b[3],b2[3],np.std(t-N0@fit(N0,[1,.3,.3],t,W)),np.mean(obs_rank),y.std()))
    for sd_day,sd_b,sd_o in ((.0,.0,.3),(.15,.15,.25),(.2,.25,.25),(.2,.35,.2)):
        for temp in (99,2,1):
            o=[];rk=[]
            for _ in range(40):
                ys,pk=simulate(sd_day,sd_b,sd_o,temp); a=refit(ys,pk); o.append(a[:4]); 
                k=np.clip(np.round((lf-lg[0])/(lg[1]-lg[0])).astype(int),0,119); sc=np.take_along_axis(T,k[:,:,None],2)[:,:,0]; rk.append(np.mean([(sc[i]>sc[i,pk[i]]).mean() for i in range(n)]))
            o=np.array(o); print(f"input noise day {sd_day} beach {sd_b}, reading {sd_o}, choice temp {temp:>2}: exponent {o[:,0].mean():+.2f} (sd {o[:,0].std():.2f}), NW {o[:,1].mean():+.2f} (sd {o[:,1].std():.2f}), resid sd {o[:,2].mean():.2f}, level {o[:,3].mean():+.2f}, rank {np.mean(rk):.2f}")
