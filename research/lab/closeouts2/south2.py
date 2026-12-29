from fair import *
A=json.load(open(W+'repo/research/cam_archive.json')); n=10
C=[r for r in rows if r['src']=='cam' and r['spot'] not in('arrifana','amado')]
for r in C: r['br']=A[r['row']].get('breaking')
sm=L('face')
def go(R,y,name):
    print(f'\n{name}: {len(R)} scenes, {len({r["date"] for r in R})} days, yes {int(y.sum())}')
    P={'face':runs(R,y,[sm],n),'present rule':[np.array([rule(r) for r in R])]*n,'beach average':runs(R,y,[],n),'face+tide':runs(R,y,[sm,lambda r:r['tide']],n),'face+low,high':runs(R,y,[sm,T_,H_],n),'face+tide m':runs(R,y,[sm,lambda r:r['tide_m']],n),
     'face+period':runs(R,y,[sm,L('period')],n),'period only':runs(R,y,[L('period')],n),'face+crest':runs(R,y,[sm,L('crest')],n),'face+angle':runs(R,y,[sm,lambda r:r['absang']],n),'face+onshore':runs(R,y,[sm,lambda r:r['onsh']],n),'face+wind score':runs(R,y,[sm,lambda r:r['ws']],n),'face+face2':runs(R,y,[sm,lambda r:(sm(r)-.2)**2],n),'face+tide+onsh':runs(R,y,[sm,lambda r:r['tide'],lambda r:r['onsh']],n),'face+second':runs(R,y,[sm,lambda r:r['second']],n),'face+long':runs(R,y,[sm,lambda r:r['long']],n),'face+trend':runs(R,y,[sm,lambda r:r['trend']],n)}
    return report(R,y,P,'face',200)
y=np.array([float(r['label']==2) for r in C]); go(C,y,'every total close-out, south and Sagres cams')
D=[r for r in C if r['br']]; go(D,np.array([float('proper' not in r['br']) for r in D]),'shore dump only against proper surf zone (reader C)')
E_=[r for r in C if not(r['br'] and 'proper' not in r['br'])]; go(E_,np.array([float(r['label']==2) for r in E_]),'total close-outs once shore dumps are taken out')
