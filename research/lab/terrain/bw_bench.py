"""Does backwash agree with the guides' high-tide rating, and does the score get better with it?"""
import sys; sys.path.insert(0,'engine')
import json,statistics as st,random,bench,model
W=json.load(open('work/backwash.json')); S=json.load(open('engine/spots.json'))
def rk(v):
    s=sorted(v); return [st.mean([i for i,x in enumerate(s) if x==y]) for y in v]
def sp(a,b): return st.correlation(rk(a),rk(b))
for nm,ids in (('all 26',[s for s in S]),('beach breaks',[s for s in S if s.get('closes')])):
    a=[W[s['id']]['raw'][2] for s in ids]; b=[s['tide'][2]/max(s['tide']) for s in ids]; c=sp(a,b)
    r=random.Random(1); p=sum(sp(a,r.sample(b,len(b)))<=c for _ in range(4000))/4000
    a2=[W[s['id']]['raw'][2]-W[s['id']]['raw'][1] for s in ids]; b2=[s['tide'][2]-s['tide'][1] for s in ids]
    print(nm,'rank correlation backwash at high with guides\' high-tide rating %.2f (chance %.3f)'%(c,p),'change mid to high %.2f'%sp(a2,b2))
line=lambda o:{k:o[k] for k in ('typical_gap','rank','top5','missed')}
print('now',line(bench.sheet('2012-01-01','2025-06-30',verbose=False)))
f0=model.fit
def idx(spot,t): r=W[spot['id']]['raw']; return min(1,model.lerp(t,[(.1,r[0]),(.5,r[1]),(.9,r[2])])/.6)
for c in (.1,.2,.3,.5):
    model.fit=lambda spot,lv,face,per,ws,tf,*a: round(f0(spot,lv,face,per,ws,tf,*a)*(1-c*idx(spot,tf)),2)
    print('score x (1 -',c,'x backwash)',line(bench.sheet('2012-01-01','2025-06-30',verbose=False)))
# backwash instead of the guides' high-tide rating
for c in (.4,.6):
    def g(spot,lv,face,per,ws,tf,*a):
        q=dict(spot,tide=[spot['tide'][0],spot['tide'][1],1-c*idx(spot,.9)]); return f0(q,lv,face,per,ws,tf,*a)
    model.fit=g; print('backwash in place of the high-tide rating,',c,line(bench.sheet('2012-01-01','2025-06-30',verbose=False)))
