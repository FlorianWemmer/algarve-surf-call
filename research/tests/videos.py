"""Measured public videos against the frozen model: judged once, before tuning on them.  videos.py <workspace> <videos.json>"""
import sys,os,json,math,random,statistics as st,collections; W,F=sys.argv[1:3]; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,W+'/engine'); os.chdir(W)
import model,backtest
K={s['id']:s for s in model.load_spots()}; V=json.load(open(F)); V=V if isinstance(V,list) else V.get('sessions') or next(v for v in V.values() if isinstance(v,list)); runs={}; R=[]; miss=[]
ok=lambda x:x is True or str(x)=='True'
for v in V:
    s={"zavial":"zavial-beach","luz":"luz-beach"}.get(v['spot'],v['spot']); d=v.get('date') or ''
    if not ok(v.get('date_sure')) or len(d)!=10 or s not in K: continue
    if not(d in backtest.stored() or (backtest.CACHE/f'{d}.json').exists()): miss.append(d); continue
    r=runs.setdefault(d,model.run(backtest.day(d))); t=str(v.get('time') or '')
    try: hs=[h for h in backtest.hours(t) if h<24]
    except Exception: hs=[]
    hs=hs or [10,12,14,16]; H=[r['hours'][s][h] for h in hs if not r['hours'][s][h]['gone']]
    m=lambda k:st.mean(h[k] for h in H); R.append(dict(v,s=s,reg=K[s]['region'],said=m('raw_face'),ws=m('ws'),shut=m('shape'),adv=max(st.mean(h['fit'][l] for h in H) for l in('advanced','expert')),era=d<'2021-10-01'))
Z=[v for v in R if v.get('main_face_m')]; g=lambda v:math.log(v['main_face_m']/max(.3,v['said']))
def boot(q,f):
    D=sorted({v['date'] for v in q}); rnd=random.Random(2); B=sorted(f([v for d in rnd.choices(D,k=len(D)) for v in q if v['date']==d]) for _ in range(500)); return B[12],B[487]
gap=lambda q:math.exp(st.mean(abs(g(v)) for v in q))-1
def show(n,q):
    if len(q)>=4: a,b=boot(q,gap); print(f"  {n:<30} n={len(q):<3} gap {gap(q):.0%} [{a:.0%}, {b:.0%}]  seen/said x{math.exp(st.mean(map(g,q))):.2f}  within 30% {st.mean(abs(g(v))<.3 for v in q):.0%}")
print(len(R),'sessions with sure date and weather, without weather',len(miss)); show('all',Z); show('weather since Oct 2021',[v for v in Z if not v['era']]); show('coarse weather before',[v for v in Z if v['era']])
for c in sorted({str(v.get('clip')) for v in Z}): show('clip '+c[:22],[v for v in Z if str(v.get('clip'))==c])
show('no size named in the film',[v for v in Z if not v.get('film_text_names_size_or_swell')])
for r in('west','sagres','south'): show(r,[v for v in Z if v['reg']==r])
o=[v for v in Z if v['said']>0]; print('  rank correlation seen/said',round(st.correlation([sorted(x['said'] for x in o).index(v['said']) for v in o],[sorted(x['main_face_m'] for x in o).index(v['main_face_m']) for v in o]),2) if len(o)>5 else '-')
for v in sorted(Z,key=lambda v:v['date']): print('   ',v['date'],v['s'][:15].ljust(15),'measured',v['main_face_m'],'said %.1f'%v['said'],'| lip',v.get('lip'),'| wind',v.get('wind'),'score %.2f'%v['ws'],'|',v.get('clip'),'| closeouts',v.get('closeout_share'),'risk %.2f'%v['shut'])
