import sys; sys.path.insert(0,'work')
from backwash import *
out={}
for s in SPOTS:
    T=transects(s); r=[np.mean([index(T,z,sand=k)[0] for k in (0,.7)]) for z in TIDES.values()]
    gap=[]
    for *_,t,p,_ in T:
        m=measure(t,p); k=np.nonzero(p<=3.2-1.5/.78)[0]
        if len(k) and not np.isnan(m['foot_x']): gap.append(m['foot_x']-t[k[-1]])
    face=[]
    out[s['id']]={'raw':[round(float(v),3) for v in r],'wall_share':round(float(np.mean([measure(t,p)['foot_x']<60 for *_,t,p,_ in T])),2),'foot_z':round(float(np.nanmedian([measure(t,p)['foot_z'] for *_,t,p,_ in T])),1) if any(not np.isnan(measure(t,p)['foot_z']) for *_,t,p,_ in T) else None,'break_to_wall_m':round(float(np.median(gap))) if len(gap)>len(T)*.3 else None,'n':len(T)}
json.dump(out,open(R/'work/backwash.json','w'))
def rank(v): o=np.argsort(v,kind='stable'); r=np.empty(len(v)); r[o]=np.arange(len(v)); 
