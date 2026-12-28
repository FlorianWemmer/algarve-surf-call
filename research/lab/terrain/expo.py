"""Exposure variants: how much does the view change with position along the beach, with the raw coast, with every stack?"""
import sys; sys.path.insert(0,'engine'); sys.path.insert(0,'work')
import json, math
from geometry import xy, simplify, hits, RANGE_KM, STEP, ROOT
coast=json.loads((ROOT/'data/geo/coastline.json').read_text())
def segs(tol=.012, minring=25):
    L=[(simplify([xy(*p) for p in c],tol) if tol else [xy(*p) for p in c]) for c in coast['chains']+[r for r in coast['rings'] if len(r)>minring]]
    return [(*a,*b) for c in L for a,b in zip(c,c[1:])]
def view(px,py,S,rng=RANGE_KM):
    near=[g for g in S if min(abs(g[0]-px),abs(g[2]-px))<rng+2 and min(abs(g[1]-py),abs(g[3]-py))<rng+2]
    out=[]
    for b in range(0,360,STEP):
        d=hits(px,py,near,b); out.append(None if d is None or d>rng else round(d,2))
    return out
def runs(v):
    """open arcs"""
    o=[i for i,d in enumerate(v) if d is None]; r=[]
    for i in o:
        if r and i==r[-1][1]+1: r[-1][1]=i
        else: r.append([i,i])
    if len(r)>1 and r[0][0]==0 and r[-1][1]==179: r[0][0]=r.pop()[0]
    return ' '.join(f'{a*2}-{b*2}' for a,b in r)
if __name__=='__main__':
    old=json.load(open(ROOT/'data/geo/exposure.json')); S=segs(); A=segs(0,2)
    for s in json.load(open(ROOT/'engine/spots.json')):
        px,py=xy(s['lon'],s['lat']); a=math.radians(s['facing'])
        print(f"{s['id']:18} now {runs(old[s['id']])} | all stacks, raw coast {runs(view(px,py,A))} | " + ' ; '.join(f"{o:+}m "+runs(view(px+o/1000*math.cos(a),py-o/1000*math.sin(a),S)) for o in (-200,200)))
