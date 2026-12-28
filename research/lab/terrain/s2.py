"""Cut small windows per beach out of the public Sentinel-2 COGs (AWS, no account)."""
import sys; sys.path.insert(0,'work')
from common import *
import rasterio, os, pickle
from rasterio.warp import transform as tr
from rasterio.windows import from_bounds
from concurrent.futures import ThreadPoolExecutor
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_MAX_RETRY='3')
DAYS=sys.argv[1].split(',')
F={}
for f in json.load(open(R/'dl/s2.json'))['features']:
    if f['id'].split('_')[2] in DAYS and '29SN' in f['id']: F.setdefault((f['id'].split('_')[2],f['id'].split('_')[1]),f)
def cut(a):
    (day,tile),band=a; f=F[day,tile]; out=[]
    with rasterio.open(f['assets'][band]['href']) as d:
        for s in SPOTS:
            (x,),(y,)=tr('EPSG:4326',d.crs,[s['lon']],[s['lat']])
            if not(d.bounds.left+800<x<d.bounds.right-800 and d.bounds.bottom+800<y<d.bounds.top-800): continue
            w=from_bounds(x-800,y-800,x+800,y+800,d.transform).round_offsets().round_lengths()
            q=d.read(window=w); out.append(((day,s['id'],band),(q[0] if len(q)==1 else q,d.window_transform(w)[:6])))
    return out
p=R/'work/s2.pkl'; S=pickle.load(open(p,'rb')) if p.exists() else {}
jobs=[(k,b) for k in F for b in ('green','nir','swir16','visual')]
with ThreadPoolExecutor(6) as ex:
    for r in ex.map(cut,jobs): S.update(dict(r))
pickle.dump(S,open(p,'wb')); print(len(S),len({k[1] for k in S}),sorted({k[0] for k in S}))
