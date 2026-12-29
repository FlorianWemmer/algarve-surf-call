"""Videos: the model against simple rules that may learn from the other videos (one day left out). The model learns nothing here."""
import sys,os,json,math,random,statistics as st; S='WORK/'; W=S+'hidden/final/frozen'; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,W+'/engine'); os.chdir(W)
import model,backtest,baselines as B
K={s['id']:s for s in model.load_spots()}; ok=lambda x:str(x)=='True'
w=json.load(open(S+'videos_west/out/videos.json')); w=w if isinstance(w,list) else w.get('sessions') or next(v for v in w.values() if isinstance(v,list)); V=[v for v in w if ok(v.get('date_sure')) and v.get('main_face_m')]+json.load(open(S+'hidden/final/south_test.json')); R=[]; runs={}
for v in V:
    s,d=v['spot'],v['date']; raw=backtest.day(d); r=runs.setdefault(d,model.run(raw)); t=str(v.get('time') or '')
    try: hs=[h for h in backtest.hours(t) if h<24]
    except Exception: hs=[]
    hs=hs or [10,12,14,16]; hs=[h for h in hs if not r['hours'][s][h]['gone']]; x=B.row(d,s,hs,v['main_face_m'],'video',raw,r['hours'][s]); x['lip']=v.get('lip'); x['new']=d>='2021-10-01'; x['adj']=st.mean(r['hours'][s][h]['face'] for h in hs); R.append(x)
def loo(rule,Q):
    out={}
    for d in {r['day'] for r in Q}:
        f=rule([r for r in Q if r['day']!=d])
        for r in Q:
            if r['day']==d: out[id(r)]=f(r)
    return out
gap=lambda e:math.exp(st.mean(map(abs,e)))-1
def cmp(name,Q):
    print(f"\n{name}: {len(Q)} videos, {len({r['day'] for r in Q})} days"); days=sorted({r['day'] for r in Q}); own={id(r):r['said'] for r in Q}
    P={'our model (never saw a video)':own}; bias=lambda T:(lambda m:(lambda r:r['said']+m))(st.mean(r['seen']-r['said'] for r in T)); P['our model, one shift learnt']=loo(bias,Q)
    for n,f in B.RULES.items(): P[n]=loo(f,Q)
    for n,p in P.items():
        e={id(r):abs(r['seen']-p[id(r)]) for r in Q}; o={id(r):abs(r['seen']-r['said']) for r in Q}; rnd=random.Random(3); bs=[]
        for _ in range(600):
            z=[r for d in rnd.choices(days,k=len(days)) for r in Q if r['day']==d]; bs.append(st.mean(e[id(r)]-o[id(r)] for r in z))
        bs.sort(); print(f"  {n:<40} {gap(e.values()):5.0%} off   within 30% {st.mean(x<.3 for x in e.values()):4.0%}   worse than ours by {st.mean(e.values())-st.mean(o.values()):+.2f} [{bs[15]:+.2f}, {bs[584]:+.2f}]")
cmp('weather as good as today',[r for r in R if r['new']]); cmp('all years',R)
import character
L=[r for r in R if r['new'] and r['lip'] is not None]; print('\nlip, weather as good as today: said size -> judged lip'); f=lambda r:math.exp(r['said'])
for a,b,n in((0,1.2,'said "mostly soft"'),(1.2,2,'said "may throw"'),(2,9,'said "likely throws"')):
    q=[float(r['lip']) for r in L if a<=f(r)<b]; print(f"  {n:<22} n={len(q)} threw or barrelled (2+) {sum(x>=2 for x in q)}, between (1.5) {sum(x==1.5 for x in q)}, soft (0-1) {sum(x<=1 for x in q)}")
g=[(character.throws(f(a)),character.throws(f(b))) for a in L for b in L if float(a['lip'])>=2 and float(b['lip'])<=1]; print('  thrown day gets the higher chance in',f"{st.mean((x>y)+.5*(x==y) for x,y in g):.0%}",'of',len(g),'pairs')
