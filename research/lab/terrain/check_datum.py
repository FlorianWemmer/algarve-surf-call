import numpy as np, tifffile
from pathlib import Path
R=Path(__file__).resolve().parent.parent
L=np.load(R/'work/lidar.npz'); m=L['mean']; t=L['top']; lo0,la0,s=float(L['lon0']),float(L['lat0']),float(L['step'])
with tifffile.TiffFile(R/'dl/dem/glo30_N37_W009.tif') as T:
    p=T.pages[0]; print(p.shape,p.tags['ModelPixelScaleTag'].value,p.tags['ModelTiepointTag'].value); g=p.asarray()
np.save(R/'work/glo30.npy',g)
H,W=g.shape; px,py=1/W,1/H
ii,jj=np.nonzero(np.isfinite(m))
lat=la0+(ii+.5)*s; lon=lo0+(jj+.5)*s
r=((38-lat)/py).astype(int); c=((lon+9)/px).astype(int)
ok=(r>=0)&(r<H)&(c>=0)&(c<W)
ii,jj,r,c=ii[ok],jj[ok],r[ok],c[ok]
G=g[r,c]; M=m[ii,jj]
# flat plateau: glo30 local range small
from scipy.ndimage import maximum_filter,minimum_filter
rng=maximum_filter(g[2000:],5)-minimum_filter(g[2000:],5)
flat=np.zeros_like(g); flat[2000:]=rng; F=flat[r,c]
sel=(F<3)&(G>8)
print('flat land',sel.sum(),'lidar-glo30 median',np.median(M[sel]-G[sel]),np.percentile(M[sel]-G[sel],[10,90]))
sel=(F<.01)
print('flat water in glo30',sel.sum(),'glo value',np.unique(np.round(G[sel],2),return_counts=True)[0][:10], 'lidar',np.percentile(M[sel],[5,50,95]))
# tif emodnet
with tifffile.TiffFile(R/'data/archive/seafloor_emodnet_2024.tif') as T:
    p=T.pages[0]; print(p.shape,{k:p.tags[k].value for k in ('ModelPixelScaleTag','ModelTiepointTag') if k in p.tags}); e=p.asarray()
ps=p.tags['ModelPixelScaleTag'].value; tp=p.tags['ModelTiepointTag'].value
r2=((tp[4]-(la0+(ii+.5)*s))/ps[1]).astype(int); c2=(((lo0+(jj+.5)*s)-tp[3])/ps[0]).astype(int)
E=e[r2,c2]
for a,b in ((-20,-15),(-15,-10),(-10,-6),(-6,-3)):
    q=(M>a)&(M<b); print(a,b,q.sum(),'lidar minus dtm2024 median',round(float(np.nanmedian(M[q]-E[q])),2),np.round(np.nanpercentile(M[q]-E[q],[10,90]),2))
