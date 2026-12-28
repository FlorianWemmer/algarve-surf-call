"""Backwash index from beach shape: share of the incoming swash that comes back out, mean over the beach, by tide.

Per transect: total water level = tide + run-up (Stockdon 2006). Two ways back: a steep beach face (Battjes 1974: Kr = 0.1 xi^2)
and a wall or cliff foot inside the swash (0.7 rock x how deep inside, full when the foot is half the run-up below the highest water).
sand: metres the sand lies lower than on the LiDAR of summer 2011 (winter)."""
import sys; sys.path.insert(0,'work')
from transects import *
TIDES={'low':.8,'mid':2.1,'high':3.2,'spring high':3.7}
def index(T,tide,face=1.5,tp=13.,sand=0.):
    H0=face/1.5; L0=1.56*tp*tp; v=[];w=[]
    for *_,t,p,_ in T:
        q=p.copy()
        m=measure(t,p); foot=m['foot_x']; fz=m['foot_z']
        b=m['slope_high'] if not np.isnan(m['slope_high']) else m['slope_mid']
        # slope of the face around this water level
        i=np.argmin(np.abs(t-0)); xs=t; 
        def x_at(z): 
            k=np.nonzero(p[:-1]<z-0)[0]; k=[n for n in k if p[n+1]>=z and t[n]<(foot if not np.isnan(foot) else 999)+5]; 
            return t[k[-1]] if k else np.nan
        a,c=x_at(tide+sand-.8),x_at(tide+sand+.8); bl=1.6/max(5,c-a) if not(np.isnan(a) or np.isnan(c)) else (b if not np.isnan(b) else .05)
        bl=min(max(bl,.01),.25)
        R2=1.1*(.35*bl*math.sqrt(H0*L0)+.5*math.sqrt(H0*L0*(.563*bl**2+.004)))
        xi=bl/math.sqrt(H0/L0); kr=min(.6,.1*xi*xi)
        wall=0
        if not np.isnan(fz):
            wall=.7*min(1,max(0,(tide+R2-(fz-sand))/(.5*R2)))*min(1,m['wall']/4)
        v.append(max(kr,wall)); w.append(wall)
    return np.mean(v),np.mean(w)
if __name__=='__main__':
    print('sand level 2011 / 0.7 m lower: low mid high spring   (of which wall at high)')
    res=[]
    for s in SPOTS:
        T=transects(s); r=[[index(T,z,sand=k)[0] for z in TIDES.values()] for k in (0,.7)]; w=index(T,3.2,sand=.7)[1]
        res.append((r[1][2],s['id'],r,w))
    for _,i,r,w in sorted(res,reverse=True): print(f"{i:18} "+' '.join(f'{x:.2f}' for x in r[0])+'  |  '+' '.join(f'{x:.2f}' for x in r[1])+f'   wall {w:.2f}')
