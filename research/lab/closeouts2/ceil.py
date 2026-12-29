from fair import *
R=[r for r in rows if r['src']=='cam' and r['spot'] in('arrifana','amado')]; p=np.array([rule(r) for r in R]); g=[r['spot'] for r in R]; w=wts(R); rng=np.random.default_rng(0)
v=[auc(rng.random(len(p))<p,p,w,g) for _ in range(500)]; print('if the stated risk were exactly right, one picture per scene would be ranked',round(np.mean(v),3),np.percentile(v,[2.5,97.5]).round(2),'| real',round(auc([r['label']==2 for r in R],p,w,g),3))
y=np.array([r['label']==2 for r in R]); 
for s in('arrifana','amado'):
    i=np.array([x==s for x in g]); ci=boot([r['wk'] for r in R if r['spot']==s],lambda ii:np.array([auc(y[i][ii],p[i][ii],w[i][ii])]),400); print(s,round(auc(y[i],p[i],w[i]),2),ci.ravel().round(2))
