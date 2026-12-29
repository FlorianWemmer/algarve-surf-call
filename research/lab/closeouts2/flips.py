from fair import *
C=[r for r in rows if r['src']=='cam']; hm=lambda t:int(t[:2])*60+int(t[3:5])
P=collections.Counter(); ex=[]; per=collections.defaultdict(list)
for r in C: per[r['spot'],r['date'],r['headland']].append(r)
for k,v in per.items():
    v.sort(key=lambda r:r['time'])
    for a,b in zip(v,v[1:]):
        if 0<hm(b['time'])-hm(a['time'])<=62: P[(a['label']==2,b['label']==2)]+=1; ex.append((k[0],k[1],a,b))
n=sum(P.values()); both=P[True,True]; one=P[True,False]+P[False,True]; print('pictures of one beach up to an hour apart:',n,'both total',both,'one of two',one,'neither',P[False,False])
pr=(2*both+one)/(2*n); po=1-one/n; pe=pr**2+(1-pr)**2; print('agree',round(po,2),'kappa',round((po-pe)/(1-pe),2))
print('given a total close-out, the next picture says it again:',round(2*both/(2*both+one),2)); print(collections.Counter((s,d) for s,d,_,_ in ex))
for s in('arrifana','amado'): 
    q=[r for r in C if r['spot']==s and r['date']=='2026-12-28']; print(s,[(r['time'],r['label'],round(r['face'],1),round(r['tide'],1)) for r in sorted(q,key=lambda r:r['time'])])
# how many looks settle it: tide at Arrifana and period, 15 waves a look, looks scatter by .12, days by .08
rng=np.random.default_rng(1)
def risk(face,lim,k=2.4): return 1/(1+(lim/face)**k)
def power(pa,pb,days,looks,waves=15,sl=.12,sd=.08,pair=True,N=4000):
    hit=0
    for _ in range(N):
        d=rng.normal(0,sd,days) ; e=d if pair else rng.normal(0,sd,days)
        x=np.array([np.mean([rng.binomial(waves,np.clip(pa+u+rng.normal(0,sl),.01,.99))/waves for _ in range(looks)]) for u in d]); y=np.array([np.mean([rng.binomial(waves,np.clip(pb+u+rng.normal(0,sl),.01,.99))/waves for _ in range(looks)]) for u in e])
        if pair: z=x-y; t=z.mean()/(z.std(ddof=1)/math.sqrt(days)+1e-9)
        else: t=(x.mean()-y.mean())/math.sqrt(x.var(ddof=1)/days+y.var(ddof=1)/days+1e-9)
        from scipy.stats import t as T; hit+=t>T.ppf(.975,(days-1) if pair else 2*days-2)
    return hit/N
c=S['arrifana']['closes']
for f in(1.7,2.0,2.5):
    lo,mi,hi=(risk(f,c['face']*q) for q in(c['tide'][0],1,c['tide'][1])); print('Arrifana face',f,'low/mid/high says',[round(x,2) for x in(lo,mi,hi)],'days needed for low v mid (80%):',next((d for d in range(3,25) if power(lo,mi,d,1,N=600)>=.8),None))
    a,b=(risk(f*(T/12)**.94,c['face']) for T in(10,15)); print('   period 10 v 15 s with the period term',round(a,2),round(b,2),'days of each:',next((d for d in range(3,40) if power(b,a,d,2,pair=False,N=600)>=.8),None))
