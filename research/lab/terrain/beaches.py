import sys; sys.path.insert(0,'work')
from common import *
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union, polygonize
def polys(pred):
    out=[]
    for e in OSM:
        t=e.get('tags',{})
        if not pred(t) or e['type']=='node': continue
        gs=geoms(e)
        if e['type']=='relation':
            ps=list(polygonize([LineString(g) for g in gs if len(g)>1]))
        else: ps=[Polygon(g) for g in gs if len(g)>3 and g[0]==g[-1]]
        for p in ps: out.append((e,p.buffer(0)))
    return out
if __name__=='__main__':
    B=polys(lambda t:t.get('natural') in('beach','sand'))
    for s in SPOTS:
        r=[]
        for e,p in B:
            q=np.array(p.exterior.coords) if p.geom_type=='Polygon' else None
            if q is None or not len(q): continue
            x,y=ll2m(q[:,0],q[:,1],s['lat'],s['lon']); d=np.hypot(x,y).min()
            if d<350: 
                P=Polygon(list(zip(x,y))); r.append((round(d),e['tags'].get('natural'),e['tags'].get('name'),e['tags'].get('surface'),round(P.area),e['id'],[round(v) for v in P.bounds]))
        print(s['id'],sorted(r,key=lambda v:v[0])[:5])
