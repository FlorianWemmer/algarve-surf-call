import lib; lib.rows[:]=__import__('json').load(open(lib.W+'work/rows_bed.json'))
for r in lib.rows: r['wk']=lib.week(r['date'])
from fair import *
import gzip,sys
rows=lib.rows; n=6
# storms before: mean energy flux off the cape over the 3, 10, 30 days before, from the season archive (October to April) 
d=json.loads(gzip.open(W+'repo/data/archive/swell_seasons_2021_2026.json.gz','rt').read()); day=collections.defaultdict(list)
for k in [k for k in d if k.startswith('om_')]:
    h=d[k][0]['hourly']; 
    for t,a,b in zip(h['time'],h['wave_height'],h['wave_period']): 
        if a and b: day[t[:10]].append(a*a*b)
E1={k:np.mean(v) for k,v in day.items()}
def before(r,nn):
    o=dt.date.fromisoformat(r['date']); v=[E1.get((o-dt.timedelta(days=i)).isoformat()) for i in range(1,nn+1)]; v=[x for x in v if x is not None]; return math.log(np.mean(v)) if len(v)>=.7*nn else None
for r in rows:
    if r['src']=='cam':
        for q in(3,10,30): r[f'pre{q}']=before(r,q)
west=[r for r in rows if r['src']=='cam' and r['spot'] in('arrifana','amado')]
Q=[r for r in west if None not in (r['pre3'],r['pre10'],r['pre30'])]; z=np.array([float(r['label']==2) for r in Q]); print('storms before,',len(Q),'scenes')
P={'face':runs(Q,z,[face],n)}|{f'face+storms {q}d':runs(Q,z,[face,lambda r,q=q:r[f'pre{q}']],n) for q in(3,10,30)}; report(Q,z,P,'face',200)
# does what was seen some days earlier at the same beach help? leftover after size, pairs of days apart
y=np.array([float(r['label']==2) for r in west]); p=np.mean(runs(west,y,[face],n),0); e=(y-p)/np.sqrt(p*(1-p)); O=np.array([dt.date.fromisoformat(r['date']).toordinal() for r in west])
print('leftover of two scenes at one beach, after size: average product (1 = same)')
for a,b in((0,0),(1,2),(3,7),(8,21),(22,60),(61,200)):
    v=[(e[i]*e[j],O[i]) for i in range(len(west)) for j in range(i) if west[i]['spot']==west[j]['spot'] and a<=abs(O[i]-O[j])<=b]
    if v: 
        x=np.array([q for q,_ in v]); wk=[(o+3)//7 for _,o in v]; ci=boot(wk,lambda ii:np.array([x[ii].mean()]),300); print(f'  {a}-{b} days apart: {x.mean():+.2f} [{ci[0][0]:+.2f},{ci[1][0]:+.2f}] ({len(x)} pairs)')
# period carried to the other sources: limit x (12/T)^0.94
def rp(r,q=.94): return rule(r|{'face':r['face']*(max(4,r['period'])/12)**q})
for nm,Q_,yes in(('reports',[r for r in rows if r['src']=='rep' and r['label']!=1],lambda r:r['label']==2),('reports, we say 1.2 m+',[r for r in rows if r['src']=='rep' and r['label']!=1 and r['face']>=1.2],lambda r:r['label']==2),('guides texts',[r for r in rows if r['src']=='txt' and r['label']!=1],lambda r:r['label']==2),('videos',[r for r in rows if r['src']=='vid'],lambda r:r['label']>=1),('all three',[r for r in rows if r['src'] in('rep','txt') and r['label']!=1 or r['src']=='vid'],lambda r:r['label']>=1)):
    yy=np.array([yes(r) for r in Q_]); a,b=np.array([rule(r) for r in Q_]),np.array([rp(r) for r in Q_]); f=lambda ii:np.array([auc(yy[ii],a[ii]),auc(yy[ii],b[ii]),auc(yy[ii],b[ii])-auc(yy[ii],a[ii])]); v=f(np.arange(len(yy))); ci=boot([r['wk'] for r in Q_],f,300); print(f"period carried to {nm:22} {yy.sum()}v{(~yy).sum()} rule {v[0]:.2f} [{ci[0][0]:.2f},{ci[1][0]:.2f}] with period {v[1]:.2f} gain {v[2]:+.2f} [{ci[0][2]:+.2f},{ci[1][2]:+.2f}]")
