import sys; sys.path.insert(0,'WORK/smallbays/work')
from rules import *
import collections
new=[r for r in R if r['new']]
print('same beach, same day, two rulers')
D=collections.defaultdict(list); [D[(r['date'],r['spot'])].append(r) for r in R]
pairs=collections.defaultdict(list)
for k,v in sorted(D.items()):
    kinds={r['kind'] for r in v}
    if len(kinds)>1 and not kinds<= {'own-eye','own-cam'}:
        m={q:math.exp(st.mean(math.log(max(.3,r['seen'])) for r in v if r['kind']==q)) for q in kinds}; print(k,{q:round(x,2) for q,x in m.items()},'said',round(v[0]['said'],2))
G7=('beliche','barranco','ingrina','zavial-beach','zavial-point','cabanas-velhas','burgau')
print('\nmean gap (log) by ruler and group since Oct 2021; group = bays without any webcam that swell only reaches round the cape')
grp=lambda r:'7 bays' if r['spot'] in G7 else 'Tonel' if r['spot']=='tonel' else 'west' if r['region']=='west' else 'other south'
for q in('film','guide','report','cam'):
    print(f'{q:8}',{g:(round(st.mean(v),2),'sd',round(st.pstdev(v),2),'n',len(v)) for g in('7 bays','Tonel','west','other south') if (v:=[gap(r) for r in new if r['kind']==q and grp(r)==g and (q!='cam' or r['spot']!='beliche')])})
# per beach film level minus guide level; then shuffle which beaches are 'bays'
def lev(q,s,pool): 
    v=[gap(r) for r in pool if r['kind']==q and r['spot']==s]; return (st.mean(v),len(v)) if v else None
for name,pool in(('since 2021',new),('all years',R),('since 2021 + own videos as films',new+[dict(r,kind='film') for r in R if r['kind']=='own-video'])):
    f={s:lev('film',s,pool) for s in K}; f={s:v for s,v in f.items() if v}
    w=lambda n:1/(.04+.06/n)                                     # between beaches .2, one film .25
    def T(inn): 
        a=[(v,w(n)) for s,(v,n) in f.items() if s in inn]; b=[(v,w(n)) for s,(v,n) in f.items() if s not in inn]; m=lambda z:sum(v*q for v,q in z)/sum(q for _,q in z); return m(a)-m(b)
    inn=[s for s in f if s in G7]; t=T(inn); rnd=random.Random(1); S=list(f); p=st.mean(T(rnd.sample(S,len(inn)))>=t for _ in range(20000))
    print(name,'films: bays minus others',round(t,2),'shuffled beaches p =',round(p,4),'| bays',{s:(round(f[s][0],2),f[s][1]) for s in inn},'| others',{s:(round(v,2),n) for s,(v,n) in f.items() if s not in inn})
