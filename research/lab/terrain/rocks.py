"""Rocks, stacks and rocky ledges per beach from the 2011 LiDAR, named and checked with OpenStreetMap and low-tide Sentinel-2 scenes."""
import sys; sys.path.insert(0,'work')
from common import *
from beaches import polys
from shapely.geometry import Polygon, box, Point
from shapely.ops import unary_union
from scipy import ndimage as nd
import pickle
from rasterio.warp import transform as tr
S2=pickle.load(open(R/'work/s2.pkl','rb')); LOWS=('20261226','20260831','20261214')      # tide -1.5, -1.6, -1.3 m
HALF=650; H=10.; AX=np.arange(-HALF+H/2,HALF,H); HI=MSL+1.6                                    # highest spring tide
RO=polys(lambda t:t.get('natural') in('bare_rock','rock','stone','reef') or t.get('place')=='islet')
NODES=[e for e in OSM if e['type']=='node' and (e['tags'].get('natural') in('rock','stone','reef') or 'rock' in e['tags'].get('seamark:type',''))]
def grids(s):
    X,Y=np.meshgrid(AX,AX); la,lo=m2ll(X,Y,s['lat'],s['lon']); z=lid(la,lo)
    near=lambda a: a[np.clip(((la-LA0)/ST).astype(int),0,a.shape[0]-1),np.clip(((lo-LO0)/ST).astype(int),0,a.shape[1]-1)]
    return X,Y,la,lo,z,near(TOP),near(LOW)
def foam(s,la,lo,m):
    """brightest visible value on the rock against the ring 40-80 m around it, low-tide scenes; None without a picture"""
    d=nd.distance_transform_edt(~m)*H; ring=(d>35)&(d<80); v=[]
    for k in LOWS:
        if (k,s['id'],'green') not in S2: continue
        q,t=S2[k,s['id'],'green']; x,y=tr('EPSG:4326','EPSG:32629',list(lo.ravel()),list(la.ravel()))
        g=bil(q.astype(float),(np.array(y)-t[5])/t[4]-.5,(np.array(x)-t[2])/t[0]-.5).reshape(m.shape)
        if ring.any(): v.append(np.percentile(g[m],90)/max(150,np.median(g[ring])))
    return round(float(np.median(v)),1) if v else None
def find(s):
    X,Y,la,lo,z,top,low=grids(s); ok=np.isfinite(z); zz=np.where(ok,z,-30)
    hi=zz>HI; lab,n=nd.label(hi,np.ones((3,3))); size=nd.sum(hi,lab,range(1,n+1)) if n else []
    f=math.radians(s['facing']); back=-(X*math.sin(f)+Y*math.cos(f))
    main=np.zeros_like(hi)
    for k in range(1,n+1):
        if size[k-1]*H*H>25000: main|=lab==k
    dm=nd.distance_transform_edt(~main)*H
    wet=ok&(zz<0); wl,wn=nd.label(wet); ws=nd.sum(wet,wl,range(1,wn+1)); openw=np.isin(wl,[k+1 for k in range(wn) if ws[k]*H*H>60000])
    edge=nd.binary_dilation(~ok,iterations=4); sea=ok&~main&~edge&(nd.distance_transform_edt(~openw)*H<np.where(hi,80,45)); rough=np.where(np.isfinite(top-low),top-low,0)
    med=nd.median_filter(zz,size=9); hump=zz-med
    rock=sea&(zz>-8)&(dm>12)&(((rough>1.5)&(hump>.4))|(hump>1.6)|(hi&~main))
    rock=nd.binary_closing(rock,np.ones((3,3)))&sea&(dm>12); lab,n=nd.label(rock,np.ones((3,3))); out=[]
    for k in range(1,n+1):
        m=lab==k; a=m.sum()*H*H
        T=float(np.nanmax(np.where(m,top,np.nan)))
        if a<200 or (T<-6): continue
        out.append((m,a,T))
    return X,Y,la,lo,z,main,dm,out
def describe(s):
    X,Y,la,lo,z,main,dm,L=find(s); r=[]
    osm=[(e,Polygon([ll2m(q[0],q[1],s['lat'],s['lon']) for q in p.exterior.coords]).buffer(0)) for e,p in RO if p.geom_type=='Polygon' and p.distance(Point(s['lat'],s['lon']))<.012]
    for m,a,T in L:
        P=unary_union([box(x-H/2,y-H/2,x+H/2,y+H/2) for x,y in zip(X[m],Y[m])]).buffer(3).buffer(-3).simplify(5)
        if P.geom_type!='Polygon': P=max(P.geoms,key=lambda g:g.area)
        if P.exterior.length<1: continue
        hit=[(e,q) for e,q in osm if q.is_valid and q.intersects(P) and q.area<40000]
        nm=[e['tags'].get('name') for e,q in hit if e['tags'].get('name')]
        ring=(nd.distance_transform_edt(~m)*H<25)&~m&np.isfinite(z)
        c=P.centroid; h=T-MSL
        r.append({'x':round(c.x),'y':round(c.y),'top':round(h,1),'foot':round(float(np.nanpercentile(z[ring],25))-MSL,1) if ring.any() else None,'area':round(a),'land_m':round(float(dm[m].min())),
            'name':nm[0] if nm else None,'osm':[e['id'] for e,q in hit][:3],'foam':foam(s,la,lo,m),'poly':[(round(x),round(y)) for x,y in P.exterior.coords][:-1]})
    return r
if __name__=='__main__':
    al={}
    for s in SPOTS:
        r=describe(s); al[s['id']]=r
        k=lambda q:'stack' if q['top']>1.6 else 'awash' if q['top']>-1.9 else 'sunk'
        print(s['id'],len(r),{c:sum(k(q)==c for q in r) for c in('stack','awash','sunk')},[(q['x'],q['y'],k(q),q['top'],q['area'],q['foam'],q['name']) for q in sorted(r,key=lambda q:math.hypot(q['x'],q['y']))[:5]])
    json.dump(al,open(R/'work/rocks.json','w'))
