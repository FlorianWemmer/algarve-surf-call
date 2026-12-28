import sys; sys.path.insert(0,'work')
from common import *
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.colors import BoundaryNorm, ListedColormap
C=json.load(open(R/'data/geo/coastline.json'))
lev=[-12,-9,-7,-5,-4,-3,-2,-1,0,1,2.1,3.6,5,8,15,30,60,100]
cols=plt.cm.Blues_r(np.linspace(.05,.75,8)).tolist()+['#bfe3d9','#d9efc9','#f6e7a1','#f2cf63','#d99b4a','#b9773f','#8f5a35','#6b4630','#4b3427']
cm=ListedColormap(cols); nm=BoundaryNorm(lev,cm.N)
def draw(ax,s,half=600):
    x=np.arange(-half,half+1,8.); X,Y=np.meshgrid(x,x); la,lo=m2ll(X,Y,s['lat'],s['lon']); z=lid(la,lo)
    ax.pcolormesh(X,Y,z,cmap=cm,norm=nm,shading='nearest'); ax.contour(X,Y,z,[0,2.1,3.6],colors=['w','k','r'],linewidths=.7)
    for c in C['chains']+C['rings']:
        c=np.array(c); a,b=ll2m(c[:,1],c[:,0],s['lat'],s['lon']); ax.plot(a,b,'m-',lw=.8)
    for e in OSM:
        t=e.get('tags',{}); n=t.get('natural')
        k='c' if n in('bare_rock','rock','stone') or t.get('place')=='islet' else 'orange' if n=='reef' else 'g' if t.get('highway')=='steps' else 'b' if 'waterway' in t else 'k' if t.get('man_made') in('breakwater','groyne') else None
        if not k: continue
        for g in geoms(e):
            g=np.array(g); a,b=ll2m(g[:,0],g[:,1],s['lat'],s['lon'])
            if min(abs(a))<half and min(abs(b))<half: ax.plot(a,b,'-',color=k,lw=.8,marker='.' if len(a)==1 else None)
    f=math.radians(s['facing']); ax.plot(0,0,'r*',ms=9); ax.arrow(0,0,200*math.sin(f),200*math.cos(f),color='r',width=4)
    ax.set_xlim(-half,half); ax.set_ylim(-half,half); ax.set_aspect('equal'); ax.set_title(s['id'],fontsize=9); ax.tick_params(labelsize=6)
if __name__=='__main__':
    ids=[s['id'] for s in SPOTS]
    for q in range(0,26,6):
        fig,axs=plt.subplots(2,3,figsize=(15,10.4))
        for a,i in zip(axs.flat,ids[q:q+6]): draw(a,BY[i])
        fig.tight_layout(); fig.savefig(R/f'work/maps{q//6}.png',dpi=72); plt.close(fig)
