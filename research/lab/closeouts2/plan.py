from fair import *
from scipy.optimize import least_squares
# (face, period, tide) at Arrifana from this morning's forecast: 9, 12 and 15 h, 29 Dec to 4 Jan
D=[[(1.7,13,.54),(1.6,13,.01),(1.6,13,.36)],[(1.4,13,.76),(1.4,14,.10),(1.3,13,.15)],[(1.4,13,.94),(1.6,13,.29),(2.0,15,.02)],[(2.5,15,1.),(2.5,15,.56),(2.4,15,.02)],[(1.8,12,.88),(1.8,11,.83),(1.9,11,.15)],[(2.1,12,.64),(2.0,12,.98),(1.8,11,.35)],[(1.2,10,.41),(1.2,10,.99),(1.2,10,.56)]]
A=np.array([(f,T,t,d) for d,v in enumerate(D) for f,T,t in v]); c=S['arrifana']['closes']
def p(th,A): lim=c['face']*np.exp(th[0])*np.interp(A[:,2],[.1,.5,.9],[1,1,1])*np.exp(np.clip((.5-A[:,2])/.4,0,1)*th[1]+np.clip((A[:,2]-.5)/.4,0,1)*th[2])*(A[:,1]/12)**(-th[3]); return 1/(1+(lim/A[:,0])**2.4)
rng=np.random.default_rng(2)
def go(true,rep=1,waves=15,N=300,A=A):
    B=np.repeat(A,rep,0); out=[]
    for _ in range(N):
        day=rng.normal(0,.25,40)[B[:,3].astype(int)]; q=p(true,B); lo=np.log(q/(1-q))+day+rng.normal(0,.5,len(B)); k=rng.binomial(waves,1/(1+np.exp(-lo)))/waves
        r=least_squares(lambda th:np.r_[(p(th,B)-k)/np.sqrt(np.maximum(.02,q*(1-q))/waves+(.5*q*(1-q))**2),(np.array(th)-[0,0,0,0])/[.5,.5,.5,1.5]],[0,0,0,0]); out.append(r.x)
    o=np.array(out); return o.mean(0).round(2),o.std(0).round(2)
base=[0,math.log(.69),math.log(.86),0]
print('columns: limit (log), low tide (log), high tide (log), period exponent; mean and scatter of the estimate')
for nm,k in(('one week, 3 looks a day, 15 waves',dict()),('same with two looks after each other',dict(rep=2)),('30 waves each',dict(waves=30))): print(nm,*go(base,**k))
two=np.vstack([A,A+[0,0,0,7]]); print('two such weeks',*go(base,A=two)); print('period term true (.94), one week',*go([0,math.log(.69),math.log(.86),.94]))
best=A[[8,9,10,11,14]]; 
for r in best: print('look at',r[:3],'rule',round(float(p(base,r[None])[0]),2),'with period term',round(float(p(base[:3]+[.94],r[None])[0]),2),'without tide',round(float(p([0,0,0,0],r[None])[0]),2))
