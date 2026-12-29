"""A size ruler that knows no guide and no film: depth of the 2011 laser survey where the satellite sees the outermost foam."""
import sys; sys.path.insert(0,'WORK/smallbays/work')
from sat import *
import importlib.util
src=open(B+'../satellite/out/s2_measure.py').read(); ns={'__file__':B+'../satellite/out/s2_measure.py','__name__':'x'}; exec(compile(src,'s2','exec'),ns); sections=ns['sections']
Z=np.load('./data/archive/seafloor_lidar_2011.npz'); E=Z['mean_dm'].astype(float); E[E<-30000]=np.nan; E/=10; lon0,lat0,step=float(Z['lon0']),float(Z['lat0']),float(Z['step'])
def bed(sid):
    s=K[sid]; X,Y,a=sections(sid,s['facing']); f=math.radians(s['facing']); ce,cn=250*math.sin(f),250*math.cos(f)       # window middle 250 m seaward of the spot
    e=ce+(X-64)*10; n=cn-(Y-64)*10; lat=s['lat']+n/110990; lon=s['lon']+e/(111320*math.cos(math.radians(s['lat'])))
    i=((lat-lat0)/step).astype(int); j=((lon-lon0)/step).astype(int); ok=(i>=0)&(i<E.shape[0])&(j>=0)&(j<E.shape[1]); return np.where(ok,E[np.clip(i,0,E.shape[0]-1),np.clip(j,0,E.shape[1]-1)],np.nan),a
raw={(x['spot'],x['date']):x for x in M}
out={}
for sid in G6+OTH+OPEN+('arrifana',):
    try: b,a=bed(sid)
    except KeyError: continue
    v=[]
    for r in (r for r in rows if r['spot']==sid and r['said']>=.6):
        x=raw[(sid,r['date'])]; w=r['w']
        if w<25: continue
        lev=r['z']+2.0; prof=np.nanmedian(np.where(np.isnan(b),np.nan,b),axis=0)      # typical profile of the beach
        # start from the survey's own waterline at this tide, so moved sand does not shift the start
        wet=np.where((lev-prof>0)&(a>-60))[0]
        if not len(wet): continue
        d=np.interp(a[wet[0]]+w,a,lev-prof)
        if np.isfinite(d) and d>.2: v.append((r['date'],math.log(d/r['said']),r['src']))
    if len(v)>=10: out[sid]=(st.median(x for _,x,_ in v),len(v),st.pstdev(x for _,x,_ in v),float(np.nanmean(np.isnan(b[:, (a>0)&(a<300)]))))
for g,n in((G6,'bays'),(OTH,'other south'),(OPEN+('arrifana',),'open west and Tonel')):
    l=[out[s][0] for s in g if s in out]; print(f"{n}: depth at outer foam / face said x{math.exp(st.mean(l)):.2f}, beaches scatter {st.pstdev(l):.2f}",{s:(round(math.exp(out[s][0]),2),out[s][1]) for s in g if s in out})
a=[out[s][0] for s in G6 if s in out]; c=[out[s][0] for s in OPEN+('arrifana',)+OTH if s in out]; c2=[out[s][0] for s in OPEN+('arrifana',) if s in out]
for nm,q in(('all others',c),('open coast',c2)):
    d=st.mean(a)-st.mean(q); se=math.sqrt(st.variance(a)/len(a)+st.variance(q)/len(q)); print(f'bays against {nm}: x{math.exp(d):.2f}, 95% x{math.exp(d-2.2*se):.2f} to x{math.exp(d+2.2*se):.2f}   (films say x1.43)')
