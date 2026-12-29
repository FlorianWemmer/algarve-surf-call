import json, math, numpy as np
from pathlib import Path
R=Path(__file__).resolve().parent.parent
MSL=2.4                       # zero of engine/tide.py above the survey zero (LAT): calm waterlines on 8 satellite scenes and the Lagos tide table, +-0.15 (2.1 until 29 Dec 2026)
SPOTS=json.load(open(R/'engine/spots.json')); BY={s['id']:s for s in SPOTS}
_L=np.load(R/'work/lidar.npz'); LO0,LA0,ST=float(_L['lon0']),float(_L['lat0']),float(_L['step'])
Z,TOP,LOW=_L['mean'],_L['top'],_L['low']
GLO=np.load(R/'work/glo30.npy',mmap_mode='r')
KY=110960.
def kx(lat): return 111320*math.cos(math.radians(lat))
def ll2m(lat,lon,lat0,lon0): return (lon-lon0)*kx(lat0),(lat-lat0)*KY
def m2ll(x,y,lat0,lon0): return lat0+y/KY,lon0+x/kx(lat0)
def bil(a,fi,fj):
    i=np.clip(np.floor(fi).astype(int),0,a.shape[0]-2); j=np.clip(np.floor(fj).astype(int),0,a.shape[1]-2); u,v=fi-i,fj-j
    return (a[i,j]*(1-u)+a[i+1,j]*u)*(1-v)+(a[i,j+1]*(1-u)+a[i+1,j+1]*u)*v
def lid(lat,lon,a=None):
    """LiDAR elevation above LAT, bilinear (nan where a corner is missing)"""
    a=Z if a is None else a
    return bil(a,(np.asarray(lat)-LA0)/ST-.5,(np.asarray(lon)-LO0)/ST-.5)
def glo(lat,lon):
    """Copernicus GLO-30, metres above mean sea level"""
    return bil(GLO,(38-np.asarray(lat))*3600-.5,(np.asarray(lon)+9)*3600-.5)
OSM=json.load(open(R/'dl/osm/terrain.json'))['elements']
def geoms(e):
    if e['type']=='node': return [[(e['lat'],e['lon'])]]
    if e['type']=='way': return [[(p['lat'],p['lon']) for p in e['geometry'] if p]]
    return [[(p['lat'],p['lon']) for p in m['geometry'] if p] for m in e.get('members',[]) if m.get('geometry')]
