import sys; sys.path.insert(0,'work')
from common import *
import pickle,gzip,matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from rasterio.warp import transform as tr
S=pickle.load(open(R/'work/s2.pkl','rb')); T=json.load(open(R/'data/geo/terrain.json'))['beaches']; H=json.load(gzip.open(R/'data/geo/terrain_heights.json.gz','rt'))
ids=sys.argv[1].split(','); fig,ax=plt.subplots(2,len(ids),figsize=(4*len(ids),8))
for j,i in enumerate(ids):
    s=BY[i]; q,t=S['20261226',i,'visual']; (a,),(b,)=tr('EPSG:4326','EPSG:32629',[s['lon']],[s['lat']]); A=ax[0,j]
    A.imshow(np.moveaxis(q,0,2),extent=(t[2]-a,t[2]-a+t[0]*q.shape[2],t[5]-b+t[4]*q.shape[1],t[5]-b))
    for r in T[i]['rocks']:
        o=np.array(r['outline']+r['outline'][:1]); A.plot(*o.T,c={'stack':'r','awash':'yellow','under water':'c','unknown height':'m'}[r['kind']],lw=1)
        if r['top_m'] and r['top_m']>1.6: A.text(*r['xy'],r['top_m'],color='w',fontsize=7)
    for r in T[i]['reefs']:
        o=np.array(r['outline']+r['outline'][:1]); A.plot(*o.T,c='orange' if not r['maybe_sandbar'] else 'grey',lw=.7,ls='--')
    for w in T[i]['steps']: A.plot(*zip(w['from'],w['to']),'g-',lw=2)
    A.plot(0,0,'r+'); A.set_xlim(-650,650); A.set_ylim(-650,650); A.set_title(i)
    h=np.array(H['beaches'][i]).reshape(81,81)/10; ls=matplotlib.colors.LightSource(315,35); ax[1,j].imshow(ls.shade(np.clip(h,-12,60),plt.cm.terrain,vert_exag=1.5,dx=20,dy=20),origin='lower',extent=(-810,810,-810,810))
fig.tight_layout(); fig.savefig(R/'work/check.png',dpi=62)
