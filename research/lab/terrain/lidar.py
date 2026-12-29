"""EMODnet HR LiDAR 2011 (.emo text) -> grids for our coast. Elevation positive up, metres above LAT as delivered."""
import numpy as np
from pathlib import Path
R=Path(__file__).resolve().parent.parent
STEP=1/128/60
LON0,LAT0,LON1,LAT1=-9.02,36.98,-8.49,37.33
nx,ny=int((LON1-LON0)/STEP)+1,int((LAT1-LAT0)/STEP)+1
top=np.full((ny,nx),np.nan,'f4'); mean=top.copy(); low=top.copy(); n=np.zeros((ny,nx),'i2')
for f in ('Sul','Algarve'):
    for line in open(R/f'dl/lidar_{f}/590_HR_Lidar_{f}.emo'):
        p=line.split(';')
        lo,la=float(p[0]),float(p[1])
        if not(LON0<=lo<LON1 and LAT0<=la<LAT1) or not p[4]: continue
        i,j=int(round((la-LAT0)/STEP-.5)),int(round((lo-LON0)/STEP-.5))
        c=int(p[6] or 1)
        if n[i,j]>=c: continue
        # The file stores depths. Negating them reverses the order of the extrema.
        top[i,j]=-float(p[3]); low[i,j]=-float(p[2]); mean[i,j]=-float(p[4]); n[i,j]=c
np.savez_compressed(R/'work/lidar.npz',top=top,mean=mean,low=low,n=n,lon0=LON0,lat0=LAT0,step=STEP)
print(top.shape,(n>0).sum(),np.nanmin(low),np.nanmax(top))
print('below 0',(mean<0).sum(),'below -2',(mean<-2).sum(),'below -5',(mean<-5).sum())
