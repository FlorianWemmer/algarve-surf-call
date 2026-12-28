"""Shore-normal transects from the 2011 LiDAR. Per transect: slope of the beach face, foot of the wall or cliff behind it, its height."""
import sys; sys.path.insert(0,'work')
from common import *
from beaches import polys
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union, transform
from scipy.ndimage import gaussian_filter
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
B=polys(lambda t:t.get('natural') in('beach','sand'))
HALF=700; H=5.; AX=np.arange(-HALF,HALF+1,H)
def local(s):
    X,Y=np.meshgrid(AX,AX); la,lo=m2ll(X,Y,s['lat'],s['lon']); return lid(la,lo),lid(la,lo,TOP)
def at(z,x,y): return bil(z,(np.asarray(y)+HALF)/H,(np.asarray(x)+HALF)/H)
def zone(s):
    P=[]
    for e,p in B:
        q=transform(lambda lo,la:(0,0) if 0 else ((np.asarray(la)-s['lon'])*kx(s['lat']),(np.asarray(lo)-s['lat'])*KY),p)
        if q.distance(Point(0,0))<360: P.append(q)
    return unary_union(P).buffer(25) if P else None
def transects(s,reach=420,step=15):
    z,top=local(s); Zn=zone(s); f=math.radians(s['facing'])
    zz=np.where(np.isfinite(z),z,0); g=gaussian_filter(zz,6)
    gy,gx=np.gradient(g,H)
    fig=plt.figure(); cs=plt.contour(AX,AX,np.where(np.isfinite(z),z,np.nan),[MSL]); segs=[p for p in cs.allsegs[0] if len(p)>8]; plt.close(fig)
    out=[]
    for sg in segs:
        d=np.r_[0,np.cumsum(np.hypot(*np.diff(sg,axis=0).T))]
        if d[-1]<80: continue                                # a rock, not the shoreline
        for q in np.arange(step/2,d[-1],step):
            x,y=np.interp(q,d,sg[:,0]),np.interp(q,d,sg[:,1])
            if math.hypot(x,y)>reach or (Zn is not None and not Zn.contains(Point(x,y))): continue
            nx,ny=at(gx,x,y),at(gy,x,y); n=math.hypot(nx,ny)
            if n<1e-4: continue
            nx,ny=nx/n,ny/n                                   # points inland
            if -(nx*math.sin(f)+ny*math.cos(f))<.3: continue    # side walls of the bay
            t=np.arange(-150,151,5.); prof=at(z,x+t*nx,y+t*ny); tp=at(top,x+t*nx,y+t*ny)
            out.append((x,y,nx,ny,t,prof,tp))
    return out
def measure(t,p):
    """slope of the wet beach face, foot of the steep part behind (slope over 0.35 for 10 m), top of it within 60 m"""
    i0=np.searchsorted(t,0); r={}
    lo=np.nonzero(p[:i0+1]<=1.0)[0]; r['low_x']=t[lo[-1]] if len(lo) else np.nan
    sl=np.gradient(p,5.)
    foot=None
    for i in range(i0-3,len(t)-2):
        if p[i]>1.0 and np.nanmean(sl[i:i+3])>.35 and p[i+2]-p[i]>3: foot=i; break
    r['foot_x']=t[foot] if foot is not None else np.nan; r['foot_z']=p[foot] if foot is not None else np.nan
    r['wall']=(np.nanmax(p[foot:foot+13])-p[foot]) if foot is not None else np.nan
    a=np.nonzero(p[i0:]>=3.6)[0]; r['hw_x']=t[i0+a[0]] if len(a) else np.nan
    r['slope_mid']=1.2/(np.interp(2.7,p[i0-6:i0+12],t[i0-6:i0+12])-np.interp(1.5,p[i0-6:i0+12],t[i0-6:i0+12])+1e-6)
    r['slope_high']=np.nan if np.isnan(r['hw_x']) or r['hw_x']<1 else 1.5/max(1,r['hw_x'])
    r['slope_low']=(1.0- np.nanmin(p[max(0,i0-20):i0]))/100 if i0>20 else np.nan
    return r
if __name__=='__main__':
    print('beach               n  slope  foot_z p25/50/75   foot_x p50 dist from MSL line   wall50   share with wall within 40 m of MSL line')
    for s in SPOTS:
        T=transects(s); M=[measure(t,p) for *_,t,p,_ in T]
        if not M: print(s['id'],'none'); continue
        g=lambda k,q: np.round(np.nanpercentile([m[k] for m in M],q),1 if k!='slope_high' else 3)
        fx=np.array([m['foot_x'] for m in M])
        print(f"{s['id']:18} {len(M):3} {g('slope_high',50)} foot_z {g('foot_z',[25,50,75])} foot_x {g('foot_x',[25,50,75])} wall {g('wall',50)}  <25m {np.mean(fx<25):.2f} <40m {np.mean(fx<40):.2f} <60m {np.mean(fx<60):.2f}")
