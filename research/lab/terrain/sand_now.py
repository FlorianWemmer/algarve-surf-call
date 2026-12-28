"""Waterline in eight Sentinel-2 scenes against the 2011 LiDAR at the same tide: is there more or less sand now?"""
import sys; sys.path.insert(0,'work'); sys.path.insert(0,'engine')
from transects import *
import pickle, tide, statistics as stt
from datetime import datetime
from rasterio.warp import transform as tr
S=pickle.load(open(R/'work/s2.pkl','rb')); days=sorted({k[0] for k in S})
eta={d:tide.series([f'{d[:4]}-{d[4:6]}-{d[6:]}T11:30'])[0] for d in days}
def bandat(day,i,b,lon,lat):
    q,t=S[day,i,b]; X,Y=tr('EPSG:4326','EPSG:32629',list(lon),list(lat)); X,Y=np.array(X),np.array(Y)
    return bil(q.astype(float),(Y-t[5])/t[4]-.5,(X-t[2])/t[0]-.5)
def waterline(day,s,T):
    v=[]
    for x,y,nx,ny,t,p,_ in T:
        la,lo=m2ll(x+t*nx,y+t*ny,s['lat'],s['lon']); g,w=bandat(day,s['id'],'green',lo,la),bandat(day,s['id'],'swir16',lo,la)
        n=(g-w)/(g+w+1); k=np.nonzero((n[:-1]>0)&(n[1:]<=0))[0]
        if not len(k): v.append(np.nan); continue
        j=k[-1] if False else k[np.argmin(abs(t[k]))]; v.append(t[j]+5*n[j]/(n[j]-n[j+1]))
    return np.array(v)
if __name__=='__main__':
    print('tide above mean sea level:',{d:round(e,2) for d,e in eta.items()}); res={}
    print('metres the waterline lies further inland than in 2011 (positive = less sand), median over the beach')
    for s in SPOTS:
        T=transects(s); r={}
        for d in days:
            if (d,s['id'],'green') not in S: continue
            wl=waterline(d,s,T); z=MSL+eta[d]; q=[]
            for (x,y,nx,ny,t,p,_),v in zip(T,wl):
                k=np.nonzero((p[:-1]<z)&(p[1:]>=z)&(abs(t[:-1])<120))[0]
                if len(k) and not np.isnan(v): j=k[-1]; q.append(v-(t[j]+5*(z-p[j])/(p[j+1]-p[j])))
            r[d]=round(float(np.median(q))) if len(q)>=5 else None
        res[s['id']]=r
        su=[v for d,v in r.items() if d<'20261001' and v is not None]; de=[v for d,v in r.items() if d>'20261201' and v is not None]
        sl=np.nanmedian([measure(t,p)['slope_mid'] for *_,t,p,_ in T])
        print(f"{s['id']:18}",' '.join(f"{d[4:]}:{r.get(d)}" for d in days),f"| Sep {stt.median(su) if su else None} Dec {stt.median(de) if de else None}  slope {sl:.3f} -> level now against 2011 about {-(stt.median(de))*sl if de else 0:+.1f} m, Dec against Sep {-(stt.median(de)-stt.median(su))*sl if de and su else 0:+.1f} m")
    json.dump(res,open(R/'work/sand_now.json','w'))
