"""How long does a surprise at a beach last?  Pairs of leftovers k days apart, each beach and ruler against its own average."""
import sys,io,contextlib; sys.path.insert(0,'WORK/smallbays/work')
with contextlib.redirect_stdout(io.StringIO()): from recent import res,G6,OTH,OPEN,o
from rules import *
import collections
G7=G6+('zavial-point',)
def centred(rows):
    m=collections.defaultdict(list); [m[(r['spot'],r['kind'])].append(gap(r)) for r in rows]; return [(r['spot'],o(r['date']),gap(r)-st.mean(m[(r['spot'],r['kind'])])) for r in rows if len(m[(r['spot'],r['kind'])])>=4]
new=[r for r in R if r['new'] and not r['kind'].startswith('own')]
S={'satellite, 6 bays':[(s,o(d),e) for (s,d),e in res.items() if s in G6],'satellite, all south':[(s,o(d),e) for (s,d),e in res.items() if s in G6+OTH],'satellite, open coast':[(s,o(d),e) for (s,d),e in res.items() if s in OPEN],
   'guides+films, 7 bays':centred([r for r in new if r['spot'] in G7 and r['kind'] in('guide','film')]),'webcams, south':centred([r for r in new if r['kind']=='cam' and r['region']!='west' and r['spot']!='beliche']),'webcams, west':centred([r for r in new if r['kind']=='cam' and r['region']=='west'])}
print('slope: what is left of a surprise k days later (95% by day of the first look)')
for n,v in S.items():
    by=collections.defaultdict(dict)
    for s,d,e in v: by[s].setdefault(d,[]).append(e)
    out=[]
    for a,b in((1,1),(2,3),(4,8),(9,16),(17,30)):
        p=[(d,st.mean(x),st.mean(y)) for s,q in by.items() for d,x in q.items() for f,y in q.items() if a<=f-d<=b]
        if len(p)<10: out.append(f'{a}-{b}d: n={len(p)}'); continue
        f=lambda p:sum(x*y for _,x,y in p)/sum(x*x for _,x,_ in p); g=collections.defaultdict(list); [g[z[0]].append(z) for z in p]; k=sorted(g); rnd=random.Random(3); bs=sorted(f([z for q in rnd.choices(k,k=len(k)) for z in g[q]]) for _ in range(500)); out.append(f'{a}-{b}d: {f(p):+.2f} [{bs[12]:+.2f}, {bs[487]:+.2f}] n={len(p)}')
    print(f'{n:24}',' | '.join(out))
