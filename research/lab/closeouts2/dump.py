from fair import *
A=json.load(open(W+'repo/research/cam_archive.json')); reg={k:s['region'] for k,s in S.items()}
C=[r for r in rows if r['src']=='cam' and reg[r['spot']]!='west']
for r in C: r['br']=A[r['row']].get('breaking')
D=[r for r in C if r['br']]; y=np.array([float('proper' not in r['br']) for r in D]); w=wts(D)
# also scenes without a shape label but with a breaking type
extra=[(a['spot'],a['breaking']) for a in A if a['closing_out'] is None and a.get('breaking')]; print('no shape label, breaking type:',collections.Counter(b for _,b in extra))
sp=sorted({r['spot'] for r in D}); X=design(D,[face],sp); b=irls(X,y,w,np.r_[1e-6,np.ones(len(sp)),1e-3]); print('dump: intercept',b[0].round(2),dict(zip(sp,b[1:-1].round(2))),'per log face',b[-1].round(2)); print('even odds at face (m):',{s:round(math.exp(-(b[0]+o)/b[-1]),2) for s,o in zip(sp,b[1:-1])},'average',round(math.exp(-b[0]/b[-1]),2))
F0=math.exp(-b[0]/b[-1]); k=-b[-1]
def dump(r,shr=True):
    o=dict(zip(sp,b[1:-1])).get(r['spot'],0) if shr else 0
    return 0. if reg[r['spot']]=='west' else 1/(1+math.exp(-(b[0]+o+b[-1]*math.log(max(.1,r['face'])))))
both=lambda r:1-(1-rule(r))*(1-dump(r))
def line(Q,name,yes=lambda r:r['label']==2):
    z=np.array([yes(r) for r in Q]); a,bb=np.array([rule(r) for r in Q]),np.array([both(r) for r in Q])
    if z.sum()<2 or (~z).sum()<2: print(name,'too few',z.sum(),(~z).sum()); return
    f=lambda ii:np.array([auc(z[ii],a[ii]),auc(z[ii],bb[ii]),auc(z[ii],bb[ii])-auc(z[ii],a[ii]),(ll(z[ii].astype(float),bb[ii])-ll(z[ii].astype(float),a[ii])).mean()]); v=f(np.arange(len(Q))); ci=boot([r['wk'] for r in Q],f,400)
    print(f"{name:44} {z.sum()}v{(~z).sum()}  rule {v[0]:.2f}  with shore dump {v[1]:.2f} [{ci[0][1]:.2f},{ci[1][1]:.2f}]  gain {v[2]:+.2f} [{ci[0][2]:+.2f},{ci[1][2]:+.2f}]  loss {v[3]:+.3f} [{ci[0][3]:+.3f},{ci[1][3]:+.3f}]")
rep=[r for r in rows if r['src']=='rep']; r2=[r for r in rep if r['label']!=1]
line(r2,'reports closing v open'); line([r for r in r2 if reg[r['spot']]!='west'],'  Sagres and south only'); line([r for r in r2 if reg[r['spot']]!='west' and r['face']<1.2],'  same, we say under 1.2 m'); line([r for r in r2 if reg[r['spot']]=='south'],'  south only'); line([r for r in r2 if reg[r['spot']]=='sagres'],'  sagres only'); line([r for r in r2 if r['author']=='diary-A'],'  diary A only'); line(rep,'reports closing v rest')
txt=[r for r in rows if r['src']=='txt']; line([r for r in txt if r['label']!=1],'guides texts closing v open'); line([r for r in txt if reg[r['spot']]!='west'],'guides texts S+S closing/mixed v open',lambda r:r['label']>=1)
vid=[r for r in rows if r['src']=='vid']; line(vid,'videos some/most close v open',lambda r:r['label']>=1); pho=[r for r in rows if r['src']=='pho']; line(pho,'photos shoulder none/short v longer',lambda r:r['label']>=1.5)
print('dump risk by report label (S+S):',{l:[round(dump(r),2) for r in rep if r['label']==l and reg[r['spot']]!='west' and r['face']<1.2] for l in(0,1,2)})
print([(r['date'],r['spot'],round(r['face'],2),r['tide'].__round__(2),r['seen'],r['text'][:50],round(dump(r),2)) for r in rep if r['label']==0 and reg[r['spot']]!='west' and r['face']<1.2])
# tide at Mareta, and per beach
for s in sp:
    q=[r for r in D if r['spot']==s]; print(s,'dump/all by tide third:',[f"{sum('proper' not in r['br'] for r in q if a<=r['tide']<c)}/{sum(a<=r['tide']<c for r in q)}" for a,c in((-1,.33),(.33,.67),(.67,2))])
