import lib; lib.rows[:]=__import__('json').load(open(lib.W+'work/rows_bed.json'))
for r in lib.rows: r['wk']=lib.week(r['date'])
from fair import *
rows=lib.rows; n=10; lg=lambda p:math.log(p/(1-p)); rk=lambda r:lg(min(.98,max(.004,rule(r))))
BK=[k+t for t in('','7') for k in('bfast','blong','brun','bvmed','btstd','bxstd','bwidth','bslope')]
R=[r for r in rows if r['src']=='cam' and r['spot'] in('arrifana','amado') and 'bfast' in r]; y=np.array([float(r['label']==2) for r in R])
def g(k): return (lambda r:math.log(max(1,r[k]))) if k.startswith(('bvmed','brun','btstd','bwidth')) else (lambda r:r[k])
P={'face':runs(R,y,[face],n),'rule refit slope':runs(R,y,[rk],n)}
for k in BK: P['face+'+k]=runs(R,y,[face,g(k)],n)
print('west cams'); report(R,y,P,'face',200)
Q=[r for r in rows if r['src']=='rep' and r['label']!=1 and 'bfast' in r]; z=np.array([float(r['label']==2) for r in Q]); K=[r['wk'] for r in Q]
def cmp(x,ref,sel):
    ii0=np.array([i for i,r in enumerate(Q) if sel(r)]); q=[Q[i] for i in ii0]; f=lambda ii:np.array([auc(z[ii0][ii],x[ii0][ii]),auc(z[ii0][ii],x[ii0][ii])-auc(z[ii0][ii],ref[ii0][ii])]); a=f(np.arange(len(ii0))); ci=boot([r['wk'] for r in q],f,300); return f"{a[0]:.2f} [{ci[0][0]:.2f},{ci[1][0]:.2f}] vs rule {a[1]:+.2f} [{ci[0][1]:+.2f},{ci[1][1]:+.2f}]"
ru=np.array([rule(r) for r in Q]); print('reports, no fitting')
for k in ['face']+BK:
    x=np.array([(g(k)(r) if k!='face' else r['face'])*(-1 if k.startswith(('btstd','bxstd')) else 1) for r in Q]); print(f"{k:8} all {cmp(x,ru,lambda r:True)}   said>=1.2 {cmp(x,ru,lambda r:r['face']>=1.2)}   seen>=1.2 {cmp(x,ru,lambda r:(r['seen'] or 0)>=1.2)}")
