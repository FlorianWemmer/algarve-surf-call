"""Bench: exposure view averaged over points along the beach (only open water points), raw coast with all stacks."""
import sys; sys.path.insert(0,'engine'); sys.path.insert(0,'work')
import json, math, bench, model
from expo import segs, view
from geometry import xy, on_land, simplify, ROOT
import geometry
coast=json.loads((ROOT/'data/geo/coastline.json').read_text())
m=max(([xy(*p) for p in c] for c in coast['chains']),key=len); ring=m+[(400,m[-1][1]),(400,400),(m[0][0],400),m[0]]
LAND=[(*a,*b) for a,b in zip(ring,ring[1:])]
def line(o): return {k:o[k] for k in ('typical_gap','within_30','bias','scatter','rank','top5','missed','west','sagres','south')}
base=bench.sheet('2012-01-01','2025-06-30',verbose=False); print('now     ',line(base))
S=segs(); A=segs(0,2); orig=model.exposure
def make(offs,SG):
    V={}
    for s in model.load_spots():
        px,py=xy(s['lon'],s['lat']); a=math.radians(s['facing']); vs=[]
        for o in offs:
            x,y=px+o/1000*math.cos(a),py-o/1000*math.sin(a)
            if o==0 or not on_land(x,y,LAND):
                v=view(x,y,SG)
                if v[int(s['facing']/2)%180] is None: vs.append(v)
        V[s['id']]=vs
    return V
def patched(V):
    c={}
    def f(spot,view_,d,p):
        k=(spot['id'],round(d/3),round(p))
        if k not in c:
            r=[]
            for v in V[spot['id']]:
                model._cache.clear(); r.append(orig(spot,v,d,p)**2)
            c[k]=math.sqrt(sum(r)/len(r))
        return c[k]
    return f
for name,offs,SG in (('all stacks',(0,),A),('3 pts 150m',(-150,0,150),S),('5 pts 300m',(-300,-150,0,150,300),S)):
    model.exposure=patched(make(offs,SG)); print(name,line(bench.sheet('2012-01-01','2025-06-30',verbose=False)))
