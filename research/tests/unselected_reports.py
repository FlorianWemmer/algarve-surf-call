"""The questions were fixed on 28 Dec 2026, 23:45, before any of these reports was looked at.   judge_new.py <engine folder's parent> <reports.json>"""
import sys,os,json,math,random,statistics as st,collections; W,F=sys.argv[1:3]; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,W+'/engine'); os.chdir(W)
import model,backtest
K={s['id']:s for s in model.load_spots()}; ID={"zavial":"zavial-beach","luz":"luz-beach"}; R=[]; runs={}; miss=0
def when(t):
    t=(t or 'unknown').lower()
    for w,h in(('early',[8,9]),('morning',[9,10,11]),('midday',[12,13]),('noon',[12,13]),('late afternoon',[16,17]),('afternoon',[14,15,16]),('evening',[17,18]),('unknown',[10,12,14,16]),('day',[10,12,14,16])):
        if w in t: return h
    try: return [h for h in backtest.hours(t) if h<24] or [10,12,14,16]
    except ValueError: return [10,12,14,16]
def run(d):
    if d not in runs:
        ok=d in backtest.stored() or (backtest.CACHE/f'{d}.json').exists(); runs[d]=model.run(backtest.day(d)) if ok else None
    return runs[d]
for r in json.load(open(F)):
    s=ID.get(r['spot'],r['spot']); o=run(r['date']) if s in K else None
    if not o: miss+=1; continue
    hs=when(r.get('time')); H=[o['hours'][s][h] for h in hs]; H=[h for h in H if not h['gone']]
    if not H: miss+=1; continue
    m=lambda k:st.mean(h[k] for h in H); R.append(dict(r,s=s,reg=K[s]['region'],said=m('raw_face'),score=max(st.mean(h['fit'][l] for h in H) for l in('advanced','expert')),adv=st.mean(h['fit']['advanced'] for h in H),shut=m('shape'),ws=m('ws'),hs=o['offshore']['SW'][hs[len(hs)//2]]['hs'] or 1,era=r['date']<'2021-10-01',key=(r.get('author'),r['date'])))
print(f'{len(R)} reports with weather on {len({r["date"] for r in R})} days, {miss} without')
old=[r for r in json.load(open(W+'/research/past_observations.json')) if (r.get('face_m_est') or 0)>.45]; U=collections.defaultdict(list); [U[ID.get(r['spot'],r['spot'])].append(math.log(r['face_m_est']/1.16)) for r in old]; G=st.median(x for v in U.values() for x in v)
usual=lambda s:(sum(U[s])+3*G)/(len(U[s])+3)
def boot(v,f,n=400):
    by=collections.defaultdict(list); [by[x['key']].append(x) for x in v]; ks=sorted(by,key=str); rnd=random.Random(1); B=sorted(f([x for k in rnd.choices(ks,k=len(ks)) for x in by[k]]) for _ in range(n)); return B[int(.025*n)],B[int(.975*n)]
gap=lambda g:lambda v:math.exp(st.mean(abs(g(x)) for x in v))-1
def size(n,v):
    if len(v)<8: return
    ours=lambda x:math.log(max(.3,x['face_m_est'])/max(.3,x['said'])); base=lambda x:math.log(max(.3,x['face_m_est']))-usual(x['s']); a,b=boot(v,gap(ours)); d=boot(v,lambda w:gap(base)(w)-gap(ours)(w))
    print(f"  {n:<34} n={len(v):<4} ours {gap(ours)(v):.0%} [{a:.0%}, {b:.0%}]  usual size {gap(base)(v):.0%}  better by {gap(base)(v)-gap(ours)(v):+.0%} [{d[0]:+.0%}, {d[1]:+.0%}]  bias x{math.exp(st.mean(map(ours,v))):.2f}  within 30% {st.mean(abs(ours(x))<.3 for x in v):.0%}")
A=[r for r in R if r.get('tier')=='A' and r.get('face_m_est') is not None and not r.get('flat')]
print('SIZE (tier A, not flat)'); size('all',A); size('no forecast figure on the page',[r for r in A if not r.get('forecast_figure_seen')]); size('since Oct 2021 (better weather)',[r for r in A if not r['era']]); size('before (coarse weather)',[r for r in A if r['era']])
for g in('west','sagres','south'): size(g,[r for r in A if r['reg']==g])
for b in sorted({r.get('face_basis') for r in A},key=str): size(f'basis {str(b)[:24]}',[r for r in A if r.get('face_basis')==b])
size('tier B and below, by words',[r for r in R if r.get('tier')!='A' and r.get('face_m_est') and not r.get('flat')])
def auc(p,q): return sum((a>b)+.5*(a==b) for a in p for b in q)/(len(p)*len(q)) if p and q else float('nan')
fl=[r for r in R if r.get('flat')]; ok=[r for r in R if not r.get('flat') and (r.get('quality_1to5') or 0)>=3]
print('FLAT DAYS',len(fl),': we say under 0.6 m on',f"{st.mean(r['said']<.6 for r in fl):.0%}" if fl else '-','| real surf days',len(ok),': we say 0.6 m or more on',f"{st.mean(r['said']>=.6 for r in ok):.0%}" if ok else '-','| flat ranked below surf in',f"{auc([r['said'] for r in ok],[r['said'] for r in fl]):.0%} of pairs")
g=[r for r in R if (r.get('quality_1to5') or 0)>=4]; b=[r for r in R if 0<(r.get('quality_1to5') or 0)<=2]
for n,k in(('best of advanced and expert','score'),('advanced','adv')): print(f"QUALITY {n}: good {len(g)}, bad {len(b)}; good day gets the higher score in {auc([r[k] for r in g],[r[k] for r in b]):.0%} of pairs {tuple(round(x,2) for x in boot(g+b,lambda v:auc([r[k] for r in v if r['quality_1to5']>=4],[r[k] for r in v if r['quality_1to5']<=2])))}")
same=[(a,c) for a in g for c in b if a['s']==c['s']]; print(f"   at the same beach: {st.mean((a['score']>c['score'])+.5*(a['score']==c['score']) for a,c in same):.0%} of {len(same)} pairs") if same else None
c=[r for r in R if r.get('shape')=='closing']; p=[r for r in R if r.get('shape')=='open']; print(f"CLOSE-OUTS {len(c)}, open {len(p)}: higher risk said on closing days in {auc([r['shut'] for r in c],[r['shut'] for r in p]):.0%} of pairs")
cl=[r for r in R if (r.get('surface') or '') in('glassy','clean')]; bu=[r for r in R if (r.get('surface') or '') in('bumpy','blown out')]; print(f"WIND clean {len(cl)}, rough {len(bu)}: better wind score on clean days in {auc([r['ws'] for r in cl],[r['ws'] for r in bu]):.0%} of pairs")
