"""Do the other wave models' own swell directions (same height outside) explain what we miss behind the cape?  And Meteo-France's own cells?"""
import sys; sys.path.insert(0,'WORK/smallbays/work')
from rules import *
import numpy as np, backtest
St=backtest.stored(); SOUTH=[s for s in K if K[s]['region']!='west']
def alt(r,m):
    raw=St.get(r['date']); 
    if not raw: return None
    c=raw['waves']['SW']; i=r['i']; q=[]
    for p in model.PARTS:
        h,t,d=((c.get(f'{p}_{x}_{m}') or [None]*24)[i] for x in('height','period','direction'))
        if h and t and d is not None: q.append((h,t*(1.18 if m=='ewam' else 1),d))
    if not q: return None
    w=[x for x in r['trains'] if not 45<=x[2]%360<200]; q=[x for x in q if not 45<=x[2]%360<200]
    if not w or not q: return None
    k=math.sqrt(sum(h*h for h,_,_ in w)/sum(h*h for h,_,_ in q)); q=[(h*k,t,d) for h,t,d in q]; loc=[p for p in r['parts'] if 45<=p[2]%360<200]
    return math.log(max(.15,size(r['spot'],q,loc))/max(.15,size(r['spot'],r['trains'],loc)))
def slope(rows,f):
    rows=[(r,x) for r in rows if (x:=f(r)) is not None]
    if len(rows)<12: return f'n={len(rows)}'
    def fit(z):
        ks={(r['spot'],r['kind']) for r,_ in z}; num=den=0
        for k in ks:
            v=[(gap(r),x) for r,x in z if (r['spot'],r['kind'])==k]; a=st.mean(x for _,x in v); b=st.mean(g for g,_ in v); num+=sum((x-a)*(g-b) for g,x in v); den+=sum((x-a)**2 for _,x in v)
        return num/(den+1e-3)
    ws=sorted({r['week'] for r,_ in rows}); by={w:[z for z in rows if z[0]['week']==w] for w in ws}; rnd=random.Random(2); b=sorted(fit([x for w in rnd.choices(ws,k=len(ws)) for x in by[w]]) for _ in range(400))
    return f"{fit(rows):+.2f} [{b[10]:+.2f}, {b[389]:+.2f}] n={len(rows)}, {len(ws)} weeks, usual change {st.pstdev(x for _,x in rows):.2f}"
q=[r for r in R if r['spot'] in SOUTH and not r['kind'].startswith('own') and not(r['kind']=='cam' and r['spot']=='beliche')]
print('1 = the other source is right where they differ, 0 = it knows nothing extra')
for m in('ncep_gfswave016','ewam'): print(m,'directions:',slope(q,lambda r:alt(r,m)))
cell=lambda r:(math.log(model.face_height(r['cellh'],r['cellt']*1.1)/max(.15,r['said'])) if r['cellh'] and r['cellt'] else None)
for n,z in(('cams',[r for r in q if r['kind']=='cam']),('guides, films, reports',[r for r in q if r['kind']!='cam' and r['new']]),('7 bays',[r for r in q if r['new'] and r['spot'] in('beliche','barranco','ingrina','zavial-beach','zavial-point','cabanas-velhas','burgau')])): print('Meteo-France own cell,',n,slope(z,cell))
# how far apart are the models in direction, and does 28 Dec stand out?
D=[]
for d,raw in St.items():
    c=raw['waves']['SW']; a,b=((c.get('swell_wave_direction_'+m) or [None]*24)[12] for m in('meteofrance_wave','ncep_gfswave016')); h=(c.get('swell_wave_height_meteofrance_wave') or [None]*24)[12]
    if a and b and h and h>1: D.append(model.angdiff(b,a))
print('main swell, GFS minus Meteo-France, deg: mean %.0f, sd %.0f, n=%d'%(st.mean(D),st.pstdev(D),len(D)))
films=json.load(open(W+'/research/videos_south.json')); rat=lambda g:[v['face_between_m']/v['face_main_m'] for v in films if v.get('face_between_m') and v.get('face_main_m') and v['spot'] in g]
for n,g in(('bays',('beliche','zavial-beach','zavial-point','cabanas-velhas','ingrina','barranco','burgau')),('Tonel',('tonel',)),('other south',('mareta','luz-beach','praia-da-rocha','martinhal','meia-praia','porto-de-mos'))): v=rat(g); print('waves in between / main sets on films,',n,round(st.mean(v),2),'+-',round(st.stdev(v)/math.sqrt(len(v)),2),'n',len(v))
