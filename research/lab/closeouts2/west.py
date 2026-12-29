from cv import *
import sys
R=[r for r in rows if r['src']=='cam' and r['spot'] in('arrifana','amado')]; y=np.array([float(r['label']==2) for r in R])
print(len(R),int(y.sum()),'days',len({r['date'] for r in R}),'weeks',len({r['wk'] for r in R}))
S={s['id']:s for s in json.load(open(W+'repo/engine/spots.json'))}
def rule(r,lim=None,tide=None,k=2.4):
    c=S[r['spot']]['closes']; f,t=(c['face'],c['tide']) if lim is None else (lim,tide); x=r['tide']; m=np.interp(x,[.1,.5,.9],[t[0],1,t[1]]); return 1/(1+(f*m/max(.05,r['face']))**k)
P={}
P['present rule (limits saw these)']=np.array([rule(r) for r in R])
P['guides limits']=np.array([rule(r,S[r['spot']]['closes']['guides'][0],S[r['spot']]['closes']['guides'][1:]) for r in R])
P['beach average']=oof(R,y,[])
face=L('face')
P['face']=oof(R,y,[face])
T=lambda r:max(0,.5-r['tide'])/.4; H=lambda r:max(0,r['tide']-.5)/.4
cand={'face+tide(low,high)':[face,T,H],'face+tide lin':[face,lambda r:r['tide']],'face+tide_m':[face,lambda r:r['tide_m']],'face+rising':[face,lambda r:r['trend']],
'face+period':[face,L('period')],'face+Lb':[face,L('Lb')],'period only':[L('period')],'Lb only':[L('Lb')],'face+angle':[face,lambda r:r['absang']],'face+signed angle':[face,lambda r:r['ang']],'face+log peel':[face,L('peel')],'face+peel>12 share':[face,lambda r:1/(1+(12/r['peel'])**4)],
'face+crest':[face,L('crest')],'face+crossing(ky)':[face,lambda r:r['crestb']],'face+cross deg':[face,lambda r:r['cross']],'face+second train':[face,lambda r:r['second']],'face+long share':[face,lambda r:r['long']],
'face+offshore wind':[face,lambda r:max(0,-r['onsh'])],'face+onshore wind':[face,lambda r:max(0,r['onsh'])],'face+wind speed':[face,lambda r:r['wind']],'face+side wind':[face,lambda r:r['side']],'face+steepness':[face,L('steep',.0005)],
'face+swell direction':[face,lambda r:(r['mdir']-310+180)%360-180],'face+out current':[face,lambda r:r['out']],'face+along current':[face,lambda r:r['along']],
'face+face^2':[face,lambda r:face(r)**2],'face+season':[face,lambda r:math.cos((dt.date.fromisoformat(r['date']).timetuple().tm_yday-15)/365*2*math.pi)],
'face+hour':[face,lambda r:r['hour']],'face x tide':[face,lambda r:r['tide'],lambda r:(r['tide']-.5)*(face(r)-.6)],
'face+period+tide+crest':[face,L('period'),T,H,L('crest')]}
for k,f in cand.items(): P[k]=oof(R,y,f)
for k,p in P.items():
    s=score(R,y,p); a,ci=compare(R,y,p,P['face'],300); print(f"{k:34} same-beach auc {s['same']:.3f}  logloss {s['ll']:.3f}  brier {s['brier']:.3f} | vs face: auc {a[0]:+.3f} [{ci[0][0]:+.3f},{ci[1][0]:+.3f}]  ll {a[1]:+.3f} [{ci[0][1]:+.3f},{ci[1][1]:+.3f}]")
