import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from h5mini import H5
import datetime as D
for f in sys.argv[1:]:
    h=H5(f); print('\n#',f.split('/')[-1],sorted(h.vars))
    dims,t,A=h.read('TIME'); print('TIME',dims,A.get('units'))
    e=D.datetime(1950,1,1); print(e+D.timedelta(days=t[0]),e+D.timedelta(days=t[-1]))
    for v in ('VHM0','VAVH','VZMX','VTM02','VTZA','VTPK','VMDR','VPED'):
        if v in h.vars:
            dm,x,A=h.read(v); g=[y for y in x if y is not None]
            q=v+'_QC'; qc=''
            if q in h.vars:
                _,z,_=h.read(q); c={}
                for y in z:c[y]=c.get(y,0)+1
                qc=c
            print(v,dm,A.get('long_name'),A.get('units'),A.get('scale_factor'),'n',len(g),'min/med/max',(min(g),sorted(g)[len(g)//2],max(g)) if g else None,'QC',qc)
