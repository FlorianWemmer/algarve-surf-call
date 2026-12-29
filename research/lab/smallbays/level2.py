import sys,io,contextlib; sys.path.insert(0,'WORK/smallbays/work')
with contextlib.redirect_stdout(io.StringIO()): from level import *
import warnings; warnings.filterwarnings('ignore')
BED={s:bed(s) for s in G6+OTH+OPEN+('arrifana',)}
def ratio(width,least,shift,smear,early=False):
    o={}
    for sid,(b,a) in BED.items():
        v=[]; prof=np.nanmedian(b,axis=0)
        for r in rows:
            if r['spot']!=sid or r['said']<least: continue
            x=raw[(sid,r['date'])]; w={'mean':r['w'],'50':x['width'],'90':x['width90']}[width]-smear
            if w<20: continue
            lev=r['z']+2+shift; wet=np.where((lev-prof>0)&(a>-60))[0]
            if len(wet):
                d=np.interp(a[wet[0]]+w,a,lev-prof)
                if np.isfinite(d) and d>.2: v.append(math.log(d/r['said']))
        if len(v)>=8: o[sid]=st.median(v)
    q=[o[s] for s in OPEN+('arrifana',) if s in o]; m=st.mean(q); return {**{s[:7]:round(math.exp(o[s]-m),2) for s in G6 if s in o},'bays':round(math.exp(st.mean(o[s] for s in G6 if s in o)-m),2),'open scatter':round(st.pstdev(q),2)}
for k in(('mean',.6,0,0),('50',.6,0,0),('90',.6,0,0),('mean',1.,0,0),('mean',.6,.3,0),('mean',.6,-.3,0),('mean',.6,0,10),('mean',.6,0,20)): print(k,ratio(*k))
