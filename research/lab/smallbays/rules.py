"""Each idea gets ONE number, set so that the bays of 27-28 Dec fit. Then it is judged on all other days it has never seen."""
import sys; sys.path.insert(0,'WORK/smallbays/work')
from lib import *
R=pickle.load(open(B+'work/ev.pkl','rb')); BAY=('beliche','zavial-beach','zavial-point','cabanas-velhas')
def resize(r,turn=0,wide=0,table='blend',mod=None):
    """our size with the west swell turned / widened; local easterly sea as it was"""
    loc=[p for p in r['parts'] if 45<=p[2]%360<200]
    old=size(r['spot'],r['trains'],loc); new=size(r['spot'],r['trains'],loc,turn=turn,wide=wide,table=table)
    return math.log(max(.15,new)/max(.15,old))
def cellsize(r):
    c={'S2':r['s2'],'S3':r['s3']}['S3' if r['spot']=='cabanas-velhas' else 'S2']
    if r['spot']=='beliche': c=[r['cellh'],r['cellt'],0]
    if not c[0] or not c[1]: return None
    return math.log(model.face_height(c[0],c[1]*1.1)/max(.15,r['said']))
RULE={ # name: (function of row and number -> change in log size, grid)
 'constant x':(lambda r,k:k,[x/50 for x in range(0,41)]),
 'turn the swell towards west (deg)':(lambda r,k:resize(r,turn=-k),range(0,61,4)),
 'wider spread (deg)':(lambda r,k:resize(r,wide=k) if k else 0,range(0,61,4)),
 'more from NW: per 20 deg north of 300':(lambda r,k:k*(max(-40,min(40,(r['dirw'] or 310)-300)))/20,[x/50 for x in range(0,51)]),
 'more in long swell: per 3 s above 12 s':(lambda r,k:k*(max(6,min(18,r['per']))-12)/3,[x/20 for x in range(0,41)]),
 'more when little gets in: -log(said/open)':(lambda r,k:k*max(0,math.log(model.face_height(r['hs_sw'],r['tp'] or r['per'])/max(.15,r['said']))),[x/50 for x in range(0,51)]),
 'more when big outside: log(H/2)':(lambda r,k:k*math.log(max(.5,r['hs_sw'])/2),[x/20 for x in range(0,61)]),
 'more when we say big: log(said/1.2)':(lambda r,k:k*math.log(max(.3,r['said'])/1.2),[x/20 for x in range(0,61)]),
}
own=[r for r in R if r['kind'] in('own-eye','own-video') and r['spot'] in BAY]; rest=[r for r in R if r['spot'] in BAY and not r['kind'].startswith('own') and r['kind']!='cam']
gap=lambda r:math.log(max(.3,r['seen'])/max(.3,r['said']))
def boot(v,f,n=2000,key='week'):
    ks=sorted({r[key] for r,_ in v}); by={k:[x for x in v if x[0][key]==k] for k in ks}; rnd=random.Random(4); b=sorted(f([x for k in rnd.choices(ks,k=len(ks)) for x in by[k]]) for _ in range(n)); return b[int(.025*n)],b[int(.975*n)]
def judge(name,f,sets):
    out=[]
    for n,q in sets:
        v=[(r,abs(gap(r))-abs(gap(r)-f(r))) for r in q]; g=lambda v:st.mean(x for _,x in v); a,b=boot(v,g); out.append(f"{n}: {100*g(v):+.1f} [{100*a:+.1f}, {100*b:+.1f}]")
    print(f"  {name:<48}",' | '.join(out))
if __name__=='__main__':
    sets=[('films',[r for r in rest if r['kind']=='film']),('films since 2021',[r for r in rest if r['kind']=='film' and r['new']]),('guide since 2021',[r for r in rest if r['kind']=='guide' and r['new']]),('all since 2021',[r for r in rest if r['new']]),('all years',rest)]
    print({n:(len(q),len({r['week'] for r in q})) for n,q in sets}); print('gain in log points x100 (about %), positive = better; 95% by week')
    for n,(f,grid) in RULE.items():
        k=min(grid,key=lambda k:sum(abs(gap(r)-f(r,k)) for r in own)); left=st.mean(abs(gap(r)-f(r,k)) for r in own)
        judge(f"{n} = {k} (own days left {left:.2f})",lambda r:f(r,k),sets)
    q=[(n,[r for r in v if cellsize(r) is not None]) for n,v in sets]; judge(f"Meteo-France cell at face value (own {st.mean(abs(gap(r)-cellsize(r)) for r in own):.2f})",cellsize,q)
    judge('halfway to the Meteo-France cell',lambda r:cellsize(r)/2,q)
    for t in(.8,.7,.6): judge(f'Meteo-France cell x{t}',lambda r:cellsize(r)+math.log(t),q)
