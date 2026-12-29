"""Does the sea floor of 26 Dec 2026 say when a wave breaks all at once? For each scene: carry the crest over the real bed, see where and when it breaks along the beach."""
from lib import *
import gzip
from scipy.ndimage import map_coordinates,uniform_filter1d
G=json.load(gzip.open(W+'repo/data/geo/shallows.json.gz','rt'))['beaches']; S={s['id']:s for s in json.load(open(W+'repo/engine/spots.json'))}; BAY=json.load(open(W+'repo/data/geo/bays.json'))
prof={}
def profiles(id,dy=10,dx=5):
    if id in prof: return prof[id]
    g,s=G[id],S[id]; (a0,a1,na),(o0,o1,no)=g['lat'],g['lon']; na,no=int(na),int(no); D=np.array(g['depth_dm'],float).reshape(na,no)/10; D[D<-90]=np.nan
    m=np.isnan(D); D2=np.where(m,12.0,D); f=math.radians(s['facing']); sea=(math.sin(f),math.cos(f)); right=(math.cos(f),-math.sin(f))
    ky,kx=111195,111195*math.cos(math.radians(s['lat'])); half=min(350,max(120,BAY[id]['width']/2 if id in BAY else 250)); Y=np.arange(-half,half+1,dy); X=np.arange(900,-300,-dx)
    E=np.array([[y*right[0]+x*sea[0] for x in X] for y in Y]); N=np.array([[y*right[1]+x*sea[1] for x in X] for y in Y])
    la=s['lat']+N/ky; lo=s['lon']+E/kx; i=(la-a0)/(a1-a0)*(na-1); j=(lo-o0)/(o1-o0)*(no-1)
    P=map_coordinates(D2,[i,j],order=1,mode='nearest'); prof[id]=(Y,X,P); return prof[id]
def scene(r,ratio=1.0,vcrit=12.,sm=3):
    Y,X,P=profiles(r['spot']); d=P+r['tide_m']; db=max(.35,r['face']/ratio); start=np.argmax((X<=600)); n=len(Y)
    c=np.sqrt(9.81*np.clip(d,.3,30)); T=max(4,r['period']); c=np.minimum(c,1.56*T*np.tanh(2*math.pi*np.clip(d,.3,60)/(1.56*T*T))**.5)
    cb=math.sqrt(9.81*db); sy=math.sin(math.radians(r['ang']))/cb                     # alongshore slowness is kept
    slow=np.sqrt(np.clip(1/c**2-sy**2,1e-6,None))*5; t=np.cumsum(slow[:,start:],1)-sy*Y[:,None]      # + angle comes from the right: right side arrives first
    dd=d[:,start:]; br=dd<db; ib=np.where(br.any(1),br.argmax(1),dd.shape[1]-1); ok=br.any(1)&(ib>0)
    if ok.sum()<8: return None
    tb=uniform_filter1d(t[np.arange(n),ib],sm); xb=uniform_filter1d(X[start:][ib].astype(float),sm); ds=np.hypot(np.diff(Y),np.diff(xb)); V=ds/np.maximum(1e-3,abs(np.diff(tb))); k=ok[1:]&ok[:-1]
    fast=(V>vcrit)&k; run=best=0; 
    for a,dl in zip(fast,ds):
        run=run+dl if a else 0; best=max(best,run)
    long_=0; run=0; 
    for a in list(fast)+[False]:
        if a: run+=1
        else:
            if run>=5: long_+=run
            run=0
    sh=X[start:][np.argmax(dd<.1,1)]; width=np.median((xb-sh)[ok])
    slope=np.median([ (dd[i][max(0,ib[i]-6)]-dd[i][min(dd.shape[1]-1,ib[i]+6)])/60 for i in range(n) if ok[i]])
    return dict(bfast=float(fast.sum()/k.sum()),blong=float(long_/k.sum()),brun=float(best),bvmed=float(np.median(V[k])),btstd=float(np.std(tb[ok])),bxstd=float(np.std(xb[ok])),bwidth=float(width),bslope=float(slope))
if __name__=='__main__':
    n=0
    for r in rows:
        if r['src'] in('cam','rep','txt','vid','pho') and r['spot'] in G:
            for tag,q in(('',1.0),('7',.7)):
                f=scene(r,q)
                if f: r.update({k+tag:v for k,v in f.items()}); n+=tag==''
    json.dump(rows,open(W+'work/rows_bed.json','w')); print(n)
    BK=[k+t for t in('','7') for k in('bfast','blong','brun','bvmed','btstd','bxstd','bwidth','bslope')]
    west=('arrifana','amado')
    sets={'west':[r for r in rows if r['src']=='cam' and r['spot'] in west],'west Nov+Dec26':[r for r in rows if r['src']=='cam' and r['spot'] in west and r['date']>'2026-11-15'],'south':[r for r in rows if r['src']=='cam' and r['spot'] not in west],'rep':[r for r in rows if r['src']=='rep' and r['label']!=1],'rep big':[r for r in rows if r['src']=='rep' and r['label']!=1 and r['face']>=1.2]}
    for k in ['face','risk']+BK: print(f'{k:9}'+''.join(f"  {nm}: {auc([r['label']==2 for r in v if k in r],[r[k] for r in v if k in r],wts([r for r in v if k in r]),[r['spot'] for r in v if k in r] if nm[:3]!='rep' else None):.2f} ({sum(k in r for r in v)})" for nm,v in sets.items()))
