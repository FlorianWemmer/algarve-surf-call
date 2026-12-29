"""Evidence table: every sized sighting on the south-facing side (and the rest, for control) with what the bare model said."""
import sys,os,json,math,statistics as st,pickle,time
os.environ["SURF_DEFAULT_TASTE"]="1"
W='WORK/smallbays/proj'; P='.'
sys.path.insert(0,W+'/engine'); os.chdir(W)
import model,backtest,learn
from datetime import date
K={s['id']:s for s in model.load_spots()}; ID={"zavial":"zavial-beach","luz":"luz-beach"}
def when(t):
    t=(t or 'unknown').lower()
    for w,h in(('early',[8,9]),('morning',[9,10,11]),('midday',[12,13]),('noon',[12,13]),('late afternoon',[16,17]),('afternoon',[14,15,16]),('evening',[17,18]),('unknown',[10,12,14,16]),('day',[10,12,14,16])):
        if w in t: return h
    try: return [h for h in backtest.hours(t) if h<24] or [10,12,14,16]
    except ValueError: return [10,12,14,16]
R=[]
def add(kind,d,spot,hs,seen,scale=1.0,**k):
    spot=ID.get(spot,spot)
    if spot in K and seen: R.append(dict(kind=kind,date=d,spot=spot,hs=hs,seen=seen/scale,**k))
for r in json.load(open(W+'/research/past_observations.json')):
    if (r.get('face_m_est') or 0)>.45: add('guide',r['date'],r['spot'],when(r.get('time')) if r.get('time') else list(range(9,17)),r['face_m_est'],1.16,text=r.get('size_text'),basis=r.get('face_basis'),by=r.get('source_type'))
for r in json.load(open(P+'/private/tests/open_half.json')):
    if r.get('face_m_est') is not None: add('report',r['date'],r['spot'],when(r.get('time')),r['face_m_est'],1.0,text=r.get('size_text'),basis=r.get('face_basis'),by=r.get('author'))
for f in('south','west'):
    v=json.load(open(W+f'/research/videos_{f}.json')); v=v if isinstance(v,list) else v.get('sessions') or next(x for x in v.values() if isinstance(x,list))
    for r in v:
        size=r.get('face_main_m') or r.get('main_face_m'); d=r.get('date') or ''
        if size and str(r.get('date_sure'))=='True' and len(d)==10: add('film',d,r['spot'],when(r.get('time')) if r.get('time') else [10,12,14,16],size,1.0,test=str(r.get('use_for_test')),basis=r.get('size_basis') or r.get('scale'),between=r.get('face_between_m'),biggest=r.get('face_max_m'))
for r in json.load(open(W+'/research/cam_archive.json')):
    if r.get('face_m'): add('cam',r['date'],r['spot'],[min(23,round(int(r['time'][:2])+int(r['time'][3:])/60))],r['face_m'],1.0,by=r.get('reader'))
def feats(r,run,raw):
    s=K[r['spot']]; H=[run['hours'][r['spot']][h] for h in r['hs']]; H=[(h,x) for h,x in zip(r['hs'],H) if not x['gone']]
    if not H: return None
    m=lambda k:st.mean(x[k] for _,x in H); i=H[len(H)//2][0]
    o=run['offshore']['SW'][i]; c=raw['waves']['SW']; at,_=model.trains(c,i,o)
    flux=[(a*a*t,d) for a,t,d in at if not 45<=d%360<215]; tot=sum(f for f,_ in flux) or 1e-9
    u,v=(sum(f*g(math.radians(d)) for f,d in flux) for g in(math.sin,math.cos))
    cell=raw['waves'].get(s['cell'] if s['cell'].startswith('S') and s['cell']!='SW' else 'S1',{})
    g=lambda c,n:(c.get(n+'_meteofrance_wave') or [None]*99)[i]
    return dict(said=m('raw_face'),tide=m('tide'),per=m('period'),hs_sw=o['hs'],tp=o['tp'],k=o['k'],peak=o['peak'],dirw=(math.degrees(math.atan2(u,v))%360) if flux else None,trains=at,parts=H[len(H)//2][1]['parts'],i=i,
      cellh=g(cell,'wave_height'),cellt=g(cell,'wave_period'),celld=g(cell,'wave_direction'),s2=[g(raw['waves']['S2'],n) for n in('wave_height','wave_period','wave_direction')],s3=[g(raw['waves']['S3'],n) for n in('wave_height','wave_period','wave_direction')],
      wind=m('wind'),wdir=m('wdir'),region=s['region'])
t0=time.time(); runs={}; out=[]; missing=0
stored=backtest.stored()
for r in R:
    d=r['date']
    if d>='2026-12-27': continue
    if d not in runs:
        ok=d in stored or (backtest.CACHE/f'{d}.json').exists()
        raw=backtest.day(d) if ok else None; runs[d]=(raw and model.run(raw,lazy=True),raw)
    run,raw=runs[d]
    if not run: missing+=1; continue
    try: f=feats(r,run,raw)
    except (TypeError,IndexError,KeyError) as e: f=None
    if not f: missing+=1; continue
    y,w,_=date.fromisoformat(d).isocalendar(); out.append(dict(r,**f,week=f'{y}-{w:02d}',new=d>='2021-10-01'))
# our own days
raw=model.load(W+'/data/raw/latest.json'); run=model.run(raw,lazy=True); T=run['times']
for o in learn.entries():
    if o.get('face_m') is None or o['spot'] not in K: continue
    a,b=(int(o[k][:2])+int(o[k][3:5])/60 for k in('from','to')); hs=[i for i,t in enumerate(T) if t.startswith(o['date']) and a-1<int(t[11:13])<=b] or [T.index(f"{o['date']}T{int(a):02d}:00")]
    r=dict(kind='own-'+(o.get('source') or 'eye'),date=o['date'],spot=o['spot'],hs=hs,seen=o['face_m'],notes=o.get('notes')); out.append(dict(r,**feats(r,run,raw),week='own',new=True))
pickle.dump(out,open(os.environ.get('OUT','../work/ev.pkl'),'wb')); print(len(out),'rows',missing,'without weather',round(time.time()-t0),'s')
