import sys; sys.path.insert(0,'work')
from common import *
import pickle; import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from rasterio.warp import transform as tr
S=pickle.load(open(R/'work/s2.pkl','rb')); day=sys.argv[1]; ids=sys.argv[2].split(','); n=len(ids); c=int(sys.argv[4]) if len(sys.argv)>4 else 4
fig,ax=plt.subplots((n+c-1)//c,c,figsize=(3.9*c,4*((n+c-1)//c)),squeeze=False)
for a,i in zip(ax.flat,ids):
    q,t=S[day,i,'visual']; s=BY[i]; (x,),(y,)=tr('EPSG:4326','EPSG:32629',[s['lon']],[s['lat']])
    q=np.clip(np.moveaxis(q,0,2)*1.0,0,255).astype('u1')
    a.imshow(q,extent=(t[2]-x,t[2]-x+t[0]*q.shape[1],t[5]-y+t[4]*q.shape[0],t[5]-y),interpolation='nearest'); a.plot(0,0,'r+'); a.set_xlim(-550,550); a.set_ylim(-550,550); a.set_title(i,fontsize=8); a.tick_params(labelsize=5)
fig.tight_layout(); fig.savefig(sys.argv[3],dpi=70)
