from fair import *
R=[r for r in rows if r['src']=='cam' and r['spot'] in('arrifana','amado')]; y=np.array([float(r['label']==2) for r in R]); n=10
P={'face':runs(R,y,[face],n),'present rule (limits saw these)':[np.array([rule(r) for r in R])]*n,'guides limits':[np.array([rule(r,S[r['spot']]['closes']['guides'][0],S[r['spot']]['closes']['guides'][1:]) for r in R])]*n,'beach average':runs(R,y,[],n),
 'face+period':runs(R,y,[face,L('period')],n),'Lb only':runs(R,y,[L('Lb')],n),'face+crest':runs(R,y,[face,L('crest')],n),'face+tide':runs(R,y,[face,T_,H_],n),'face+tide per beach':runs(R,y,[face],n,slopes=[T_,H_]),'face+period+tide per beach':runs(R,y,[face,L('period')],n,slopes=[T_,H_]),
 'face,period,direction':runs(R,y,[face,L('period'),lambda r:(r['mdir']-310+180)%360-180],n),'face slope per beach':runs(R,y,[],n,slopes=[face]),'face,period slopes per beach':runs(R,y,[],n,slopes=[face,L('period')])}
report(R,y,P,'face')
for s in('arrifana','amado'):
    Q=[r for r in R if r['spot']==s]; z=np.array([float(r['label']==2) for r in Q]); print(s,len(Q),int(z.sum())); report(Q,z,{'face':runs(Q,z,[face],n),'rule':[np.array([rule(r) for r in Q])]*n,'face+period':runs(Q,z,[face,L('period')],n),'period':runs(Q,z,[L('period')],n),'face+tide':runs(Q,z,[face,T_,H_],n),'face+crest':runs(Q,z,[face,L('crest')],n)},'face')
# is it our size that is off at long period, or the shape? use the size seen in the picture instead
Q=[r for r in R if r['seen']]; z=np.array([float(r['label']==2) for r in Q]); sn=L('seen'); print('size read in the picture',len(Q))
report(Q,z,{'seen':runs(Q,z,[sn],n),'seen+period':runs(Q,z,[sn,L('period')],n),'seen+ours':runs(Q,z,[sn,face],n),'seen+tide':runs(Q,z,[sn,T_,H_],n),'seen+crest':runs(Q,z,[sn,L('crest')],n),'seen+angle':runs(Q,z,[sn,lambda r:r['absang']],n),'seen+offshore':runs(Q,z,[sn,lambda r:max(0,-r['onsh'])],n)},'seen')
