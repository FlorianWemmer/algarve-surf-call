"""The present rule with its limits fitted only on the other weeks (same prior as engine/tune.py: guides' limits, 30% either way), and with a period term."""
from fair import *
from scipy.optimize import minimize
R=[r for r in rows if r['src']=='cam' and r['spot'] in('arrifana','amado')]; y=np.array([float(r['label']==2) for r in R]); w=wts(R); n=10
Gd={s:S[s]['closes']['guides'] for s in('arrifana','amado')}
def P_(par,R,per): # par: per beach 3 logs, [slope k], [period exponent]
    f=np.array([max(.05,r['face']) for r in R]); t=np.array([r['tide'] for r in R]); T=np.array([max(4,r['period']) for r in R]); lim=np.zeros(len(R))
    for i,s in enumerate(('arrifana','amado')):
        g=Gd[s]; m,a,b=np.exp(par[3*i:3*i+3])*np.array(g); k=np.array([r['spot']==s for r in R]); lim[k]=m*np.interp(t[k],[.1,.5,.9],[a,1,b])
    if per: lim=lim*np.exp(-par[-1]*(np.log(T)-math.log(12)))
    return 1/(1+(lim/f)**math.exp(par[6])*1.0)
def fit(R,y,w,per,kfree=True):
    z0=np.zeros(7+per); z0[6]=math.log(2.4)
    def loss(p):
        q=.02+.96*P_(p,R,per); v=-(w*(y*np.log(q)+(1-y)*np.log(1-q))).sum()+.5*(p[:6]**2).sum()/.3**2+.5*((p[6]-math.log(2.4))/(.25 if kfree else .001))**2
        return v+(.5*(p[7]/1.0)**2 if per else 0)
    return minimize(loss,z0,method='L-BFGS-B').x
def runs_(per,kfree=True):
    out=[]
    for rep in range(n):
        F=folds(R,rep); p=np.zeros(len(R))
        for f in range(5):
            tr=F!=f; Q=[r for r,a in zip(R,tr) if a]; par=fit(Q,y[tr],w[tr],per,kfree); H=[r for r,a in zip(R,tr) if not a]; p[~tr]=.02+.96*P_(par,H,per)
        out.append(p)
    return out
P={'face':runs(R,y,[face],n),'beach average':runs(R,y,[],n),'rule as shipped (saw these)':[np.array([rule(r) for r in R])]*n,'rule, limits from other weeks':runs_(0),'rule + period, other weeks':runs_(1)}
if __name__=='__main__':
    report(R,y,P,'rule, limits from other weeks',300)
    for per in(0,1): par=fit(R,y,w,per); print('all data',per,[round(a*g,2) for a,g in zip(np.exp(par[:6]),Gd['arrifana']+Gd['amado'])],'k',round(math.exp(par[6]),2),'period exponent',round(par[7],2) if per else '')
    print('does the stated risk match? (west webcams, scenes weighted by day)')
    for k in('rule as shipped (saw these)','rule, limits from other weeks','rule + period, other weeks','face'):
        p=np.mean(P[k],0); print(k,' '.join(f"{a:.1f}-{b:.1f}: said {np.average(p[m],weights=w[m]):.2f} came {np.average(y[m],weights=w[m]):.2f} (n{m.sum()})" for a,b in((0,.1),(.1,.2),(.2,.35),(.35,.5),(.5,1.01)) for m in[(p>=a)&(p<b)] if m.sum()))
    # each reader alone, and period at each reader
    for rd in 'AB':
        i=np.array([r['reader']==rd for r in R]); Q=[r for r in R if r['reader']==rd]; print('reader',rd,'closing said',y[i].mean().round(2),'rule',round(auc(y[i],np.mean(P['rule, limits from other weeks'],0)[i],w[i],[r['spot'] for r in Q]),2),'face',round(auc(y[i],[r['face'] for r in Q],w[i],[r['spot'] for r in Q]),2),'period',round(auc(y[i],[r['period'] for r in Q],w[i],[r['spot'] for r in Q]),2))
