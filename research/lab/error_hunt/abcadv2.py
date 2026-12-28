import numpy as np
Z=[np.load(f"lab/abcadv{s}.npz") for s in (1,2,3,4)]; P=np.concatenate([z["P"] for z in Z]); Q=np.concatenate([z["Q"] for z in Z]); obs=Z[0]["obs"]
# scale = spread of each number between equal worlds, estimated from nearest-parameter noise: use regression residual sd
X=np.c_[np.ones(len(P)),P,P**2,np.log(P[:,5]),P[:,0]*P[:,1],P[:,1]*np.log(P[:,5]),P[:,3]**2]; B=np.linalg.lstsq(X,Q,rcond=None)[0]; sd=(Q-X@B).std(0); print("noise sd of each",sd.round(3))
d=np.sqrt((((Q-obs)/sd)**2).sum(1)); 
for k in (300,1000):
    i=np.argsort(d)[:k]; w=1-(d[i]/d[i].max())**2
    A=np.c_[np.ones(k),(Q[i]-obs)/sd]; adj=P[i]-((Q[i]-obs)/sd)@np.linalg.lstsq(A*np.sqrt(w)[:,None],P[i]*np.sqrt(w)[:,None],rcond=None)[0][1:]
    for nm,Y in (("plain",P[i]),("adjusted",adj)):
        x=Y[:,0]; print(k,nm,"true exponent .8%+.2f 90%% [%.2f,%.2f]  P(change<-.1)=%.2f"%(x.mean(),.8+np.percentile(x,5),.8+np.percentile(x,95),(x<-.1).mean()),"| others",Y[:,1:].mean(0).round(2),"dist",d[i].mean().round(2))
i=np.argsort(d)[:300]; print("fit of matched worlds",Q[i].mean(0).round(2)); print("observed             ",obs.round(2))
m=np.abs(P[:,0])<.05; j=np.nonzero(m)[0][np.argsort(d[m])[:100]]; print("best with exponent .8  ",Q[j].mean(0).round(2),"dist",d[j].mean().round(2), "params",P[j].mean(0).round(2))
m=np.abs(P[:,0]+.3)<.05; j=np.nonzero(m)[0][np.argsort(d[m])[:100]]; print("best with exponent .5  ",Q[j].mean(0).round(2),"dist",d[j].mean().round(2), "params",P[j].mean(0).round(2))
