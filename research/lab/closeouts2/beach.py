from fair import *
n=20
for s,extra in(('praia-da-rocha',lambda r:r['tide']),('arrifana',None),('amado',None),('luz-beach',None),('mareta',None)):
    R=[r for r in rows if r['src']=='cam' and r['spot']==s]; y=np.array([float(r['label']==2) for r in R]); lo=lambda r:max(0,.5-r['tide'])/.4; hi=lambda r:max(0,r['tide']-.5)/.4
    print('\n',s,len(R),int(y.sum()),'low/mid/high total:',[f"{sum(r['label']==2 for r in R if a<=r['tide']<b)}/{sum(a<=r['tide']<b for r in R)}" for a,b in((-1,.33),(.33,.67),(.67,2))])
    report(R,y,{'average':runs(R,y,[],n,beach=False),'face':runs(R,y,[face],n,beach=False),'low+high':runs(R,y,[lo,hi],n,beach=False),'low':runs(R,y,[lo],n,beach=False),'face+low+high':runs(R,y,[face,lo,hi],n,beach=False)},'face',200)
# old texts for Rocha
for r in rows:
    if r['spot']=='praia-da-rocha' and r['src'] in('txt','rep','vid'): print(r['src'],r['date'],'label',r['label'],'tide',round(r['tide'],2),'face',round(r['face'],2),r.get('text','')[:70])
