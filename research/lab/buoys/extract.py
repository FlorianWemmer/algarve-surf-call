import sys,os,csv; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from h5mini import H5
import datetime as D
E0=D.datetime(1950,1,1)
def series(f):
    """hourly rows: nearest record within 31 min of the hour, only QC flag 1"""
    h=H5(f); _,t,_=h.read('TIME'); _,tq,_=h.read('TIME_QC')
    out={}
    cols={}
    for v in ('VHM0','VTPK','VTM02','VMDR','VPED','VZMX'):
        if v not in h.vars: continue
        dm,x,_=h.read(v); _,q,_=h.read(v+'_QC'); w=dm[1]
        c=[None]*dm[0]
        for i in range(dm[0]):
            for k in range(w):
                if q[i*w+k]==1 and x[i*w+k] is not None: c[i]=x[i*w+k]; break
        cols[v]=c
    for i,d in enumerate(t):
        if tq[i]!=1 or cols['VHM0'][i] is None: continue
        s=round(d*86400); hr=round(s/3600); off=abs(s-hr*3600)
        if hr in out and out[hr][0]<=off: continue
        out[hr]=(off,{v:c[i] for v,c in cols.items()})
    return {(E0+D.timedelta(hours=h)):r for h,(o,r) in sorted(out.items())}
if __name__=='__main__':
    for f in sys.argv[2:]:
        s=series(f); n=f.split('IR_TS_MO_')[1][:-3]
        with open(sys.argv[1]+'/'+n+'.csv','w') as g:
            w=csv.writer(g); w.writerow(['time','hs','tp','tm02','mdir','pdir','hmax'])
            for k,r in s.items(): w.writerow([k.strftime('%Y-%m-%dT%H:00')]+[r.get(v) for v in ('VHM0','VTPK','VTM02','VMDR','VPED','VZMX')])
        by={}
        for k in s: by[k.year]=by.get(k.year,0)+1
        big=sorted(((r['VHM0'],str(k)) for k,r in s.items()),reverse=True)[:4]
        print(n,len(s),by,'biggest',big)
