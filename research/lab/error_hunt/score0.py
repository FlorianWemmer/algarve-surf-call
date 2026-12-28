from pm import *; import pickle, collections
G=[r for r in R if (r.get("quality_1to5") or 4)>=3]; print("good sessions",len(G))
A=[{"date":r["date"],"time":r.get("time"),"spot":s} for r in G for s in SPOTS]
OFF.clear(); D=Data(A); f,_,per=D.hourly(); N=len(f)
ws=np.zeros(N); W3=np.zeros((N,3)); 
hh=[h for r in A for h in backtest.hours(r.get("time")) if h<24]; own=D.own
for i in range(N):
    r=A[own[i]]; w=st[r["date"]]["wind"][SP[r["spot"]]["wind"]]; b=model.blend_wind(w,hh[i]); W3[i]=b; ws[i]=model.wind_score(*b,SP[r["spot"]])[0]
rows=[]
for i in range(N):
    s=SP[A[own[i]]["spot"]]; out=[]
    for lv in("advanced","expert"):
        q=s["quality"][lv]; face=f[i]; 
        size=0 if not q else model.lerp(face,model.SIZE[lv])*model.lerp(face/s["max_face"][lv],[(0.85,1),(1.0,.7),(1.2,.15),(1.35,0)])
        if lv=="advanced":
            pw=face*face*per[i]*(1+model.PROFILE["current_weight"]*(s["current"]-1)); th=model.PROFILE["hollow_weight"]*s["hollow"]*model.lerp(face,[(1.2,.6),(1.8,1),(2.5,2)]); size*=model.lerp(pw,model.MY_POWER)*max(0,1-th)
        if s.get("min_face"): size*=model.lerp(face/s["min_face"],[(.7,0),(.95,.8),(1.1,1)])
        t=model.lerp(D.tf[i],[(0.1,s["tide"][0]),(0.5,s["tide"][1]),(0.9,s["tide"][2])])*(1 if D.trend[i]>0 else s.get("falling",1))
        out.append((q,size,ws[i],t,model.lerp(per[i],model.PERIOD[lv])))
    rows.append(out)
C=np.array(rows)       # hour x level x (quality,size,wind,tide,period)
pickle.dump(dict(G=G,C=C,own=own,W3=W3,f=f,per=per,cnt=D.cnt,tf=D.tf,trend=D.trend),open("lab/score.pkl","wb"))
def sc(C,own,cnt,p=(1,1,1,1,1)):
    x=10*np.prod(C**np.array(p),2); return np.stack([np.bincount(own,x[:,k],len(cnt))/cnt for k in(0,1)],1).max(1).reshape(-1,26)
S=sc(C,own,D.cnt); ch=np.array([SPOTS.index(r["spot"]) for r in G]); i=np.arange(len(G)); own_s=S[i,ch]; rk=(S>own_s[:,None]).sum(1)/25
print("rank %.3f top5 %.2f missed %.2f"%(rk.mean(),(rk<=4/25).mean(),(own_s<2).mean()))
cm=np.zeros((len(A),2,5)); 
for k in(0,1):
    for c in range(5): cm[:,k,c]=np.bincount(own,C[:,k,c],len(A))/D.cnt
cm=cm.reshape(len(G),26,2,5); best=np.stack([np.bincount(own,10*np.prod(C[:,k],1),len(A))/D.cnt for k in(0,1)],1).reshape(len(G),26,2).argmax(2)
mine=cm[i,ch,best[i,ch]]
nm=("quality","size","wind","tide","period"); m=own_s<2
print("mean of each part, missed vs others:",{a:(mine[m,k].mean().round(2),mine[~m,k].mean().round(2)) for k,a in enumerate(nm)})
print("weakest part among the missed:",collections.Counter(nm[q] for q in mine[m].argmin(1)))
fa=(np.bincount(own,f,len(A))/D.cnt).reshape(-1,26)[i,ch]
for a in np.nonzero(m)[0]:
    r=G[a]; b=[j for j in range(len(own)) if own[j]==a*26+ch[a]]; b=b[len(b)//2]
    print(r["date"],r["spot"],"q",r.get("quality_1to5"),"seen",r.get("face_m_est"),"said %.2f"%fa[a],dict(zip(nm,mine[a].round(2))),"wind %d from %d"%(W3[b][0],W3[b][2]),"|",(r.get("wind_text") or "")[:50])
