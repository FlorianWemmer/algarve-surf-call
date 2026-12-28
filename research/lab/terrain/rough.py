import sys; sys.path.insert(0,'work')
from common import *
from scipy import ndimage as nd
import pickle, matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from rasterio.warp import transform as tr
ok=np.isfinite(Z); zz=np.where(ok,Z,0)
def g(a,s): return nd.gaussian_filter(np.where(ok,a,0),s)/np.maximum(nd.gaussian_filter(ok.astype(float),s),1e-3)
res=np.where(ok,zz-g(zz,1.6),0); SD=np.sqrt(np.maximum(0,g(res**2,1.5)))
np.save(R/'work/rough.npy',SD.astype('f4'))
if __name__=='__main__':
    S=pickle.load(open(R/'work/s2.pkl','rb')); ids=sys.argv[1].split(',')
    fig,ax=plt.subplots(2,len(ids),figsize=(4*len(ids),8))
    for j,i in enumerate(ids):
        s=BY[i]; x=np.arange(-600,601,10.); X,Y=np.meshgrid(x,x); la,lo=m2ll(X,Y,s['lat'],s['lon']); sd=lid(la,lo,SD); z=lid(la,lo)
        ax[0,j].pcolormesh(X,Y,np.where(z<3.5,sd,np.nan),vmin=0,vmax=.6,cmap='magma'); ax[0,j].contour(X,Y,z,[-6,-2,0,2.1],colors='c',linewidths=.5); ax[0,j].set_title(i)
        q,t=S['20261226',i,'visual']; (a,),(b,)=tr('EPSG:4326','EPSG:32629',[s['lon']],[s['lat']])
        ax[1,j].imshow(np.moveaxis(q,0,2),extent=(t[2]-a,t[2]-a+t[0]*q.shape[2],t[5]-b+t[4]*q.shape[1],t[5]-b)); ax[1,j].set_xlim(-600,600); ax[1,j].set_ylim(-600,600)
        for k in ax[:,j]: k.set_aspect('equal'); k.tick_params(labelsize=5)
    fig.tight_layout(); fig.savefig(R/'work/rough.png',dpi=60)
