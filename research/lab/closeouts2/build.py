"""One row per labelled scene with everything the model knows at that hour. -> work/rows.json"""
import json, math, os, sys, statistics as st
R='WORK/closeouts2/repo'
sys.path.insert(0,R+'/engine'); os.environ["SURF_DEFAULT_TASTE"]="1"; os.environ["SURF_SIZE"]="old"; os.chdir(R)
import backtest, model, tune, currents
S={s['id']:s for s in model.load_spots()}
ID={"zavial":"zavial-beach","luz":"luz-beach"}
runs={}
def weather(d):
    raw,coarse=tune.weather(d)
    if raw is None and (backtest.CACHE/f'{d}.json').exists(): raw,coarse=backtest.day(d),False
    return raw,coarse
def run(d):
    if d not in runs:
        raw,c=weather(d); runs[d]=(model.run(raw) if raw else None,c)
    return runs[d]
def feat(spot,H,hours):
    s=S[spot]; out=[]
    for r in H:
        if r['gone']: continue
        inc=currents.incidence(s,r,scene=True)
        parts=[(h,t,d) for h,t,d in r['parts'] if h>0 and t>0]
        fl=[h*h*t for h,t,_ in parts]; F=sum(fl) or 1e-9; en=[h*h for h,_,_ in parts]
        # alongshore wavenumber (kept under refraction): mean and spread, rad/m
        kys=[]; 
        for (h,t,d),f in zip(parts,fl):
            a,_=currents._towards(spot,currents.BAYS[spot]['view'],s['facing'],d,t) if spot in currents.BAYS else (0,0)
            k0=(2*math.pi/t)**2/9.81; sig=math.radians(model.lerp(t,model.SPREAD))
            kys.append((f,k0*math.sin(a),k0*sig*max(.3,math.cos(a))))
        mky=sum(f*k for f,k,_ in kys)/F; var=sum(f*((k-mky)**2+w*w) for f,k,w in kys)/F; between=sum(f*(k-mky)**2 for f,k,_ in kys)/F
        hb=r['face']/currents.SETS; depth=max(.2,hb/math.sqrt(2)/currents.BREAK); c=math.sqrt(9.81*depth)
        ang=math.radians(abs(inc[0])) if inc else 0
        w=r['wind']; off=math.radians(model.angdiff(r['wdir'],s['facing']))   # 0 onshore, 180 offshore
        order=sorted(zip(fl,parts),reverse=True)
        out.append(dict(face=r['raw_face'],tide=r['tide'],tide_m=r['tide_m'] or 0,trend=r['trend'],period=r['period'],risk=r['shape'],
          ang=inc[0] if inc else 0,cross=inc[1] if inc else 0,absang=abs(inc[0]) if inc else 0,
          peel=c/max(.03,math.sin(ang)) if ang else c/.03, crest=2*math.pi/math.sqrt(var) if var>0 else 2000, crestb=math.sqrt(between)*1000,
          second=order[1][0]/F if len(order)>1 else 0, long=sum(f for f,(h,t,d) in zip(fl,parts) if t>=12)/F, ntr=len(parts),
          wind=w, onsh=w*math.cos(off), side=abs(w*math.sin(off)), ws=r['ws'], gust=r['gust'], power=r['raw_face']**2*r['period'],
          Lb=c*r['period'], steep=r['raw_face']/(1.56*max(3,r['period'])**2), spread=r['spread'],
          mdir=math.degrees(math.atan2(sum(f*math.sin(math.radians(d)) for f,(h,t,d) in zip(fl,parts)),sum(f*math.cos(math.radians(d)) for f,(h,t,d) in zip(fl,parts))))%360,
          along=abs(r['current']['along']),out=r['current']['out'],backwash=0))
    if not out: return None
    m={k:st.mean(x[k] for x in out) for k in out[0]}
    return m
rows=[]
def add(src,spot,date,hours,label,**k):
    if spot not in S: return 'nospot'
    r,c=run(date)
    if not r: return 'noweather'
    H=[r['hours'][spot][h] for h in hours if h<24]; f=feat(spot,H,hours)
    if not f: return 'gone'
    rows.append(dict(src=src,spot=spot,date=date,hour=st.mean(hours),label=label,coarse=c,**k,**f)); return 'ok'
from collections import Counter
C=Counter()
hm=lambda t:int(t[:2])+int(t[3:5])/60
for n,c in enumerate(json.load(open('research/cam_archive.json'))):
    if c['closing_out'] is None or c['spot'] in tune.SCALE['blind']: C['cam','nolabel']+=1; continue
    spot=c['spot']; f,sd=(tune.scale(c) if spot in S else (1,.25))
    C['cam',add('cam',spot,c['date'],[min(23,round(hm(c['time'])))],c['closing_out'],row=n,reader=c['reader'],seen=c['face_m']*f if c['face_m'] else None,conf=c['confidence'],ww=c.get('whitewater_share'),headland=c.get('webcam_id')==tune.HEADLAND,time=c['time'])]+=1
def when(t):
    t=(t or 'unknown').lower()
    for w,h in(('early',[8,9]),('morning',[9,10,11]),('midday',[12,13]),('noon',[12,13]),('late afternoon',[16,17]),('afternoon',[14,15,16]),('evening',[17,18]),('unknown',[10,12,14,16]),('day',[10,12,14,16])):
        if w in t: return h
    try: return [h for h in backtest.hours(t) if h<24] or [10,12,14,16]
    except ValueError: return [10,12,14,16]
SH={'closing':2,'mixed':1,'open':0}
for r in json.load(open('private/tests/open_half.json')):
    if r.get('shape') in SH: C['rep',add('rep',ID.get(r['spot'],r['spot']),r['date'],when(r.get('time')),SH[r['shape']],author=r['author'],seen=r.get('face_m_est'),tier=r['tier'],basis=r.get('face_basis'),q=r.get('quality_1to5'),text=r['size_text'],timed=(r.get('time') or 'unknown')!='unknown')]+=1
LB={'close':2,'mixed':1,'peel':0}
for r in json.load(open('research/shape_labels.json')):
    if r.get('kind')!='point': C['txt',add('txt',r['spot'],r['date'],[h for h in backtest.hours(r.get('time')) if h<24],LB[r['label']],sure=r['sure'],text=r['text'],seen=None)]+=1
for s in json.load(open('research/lab/labels/sessions.json'))['sessions']:
    if s['shoulder_mean'] is not None:
        a,b=(int(s[k][:2]) if s.get(k) else None for k in('from_time','to_time')); hs=list(range(a,b+1)) if a is not None else [10,12,14]
        C['pho',add('pho',s['spot'],s['date'],hs,2-s['shoulder_mean'],seen=s['face_m_typical'],nw=s['n_waves'])]+=1
def vlab(o,cs):
    if cs is not None: return 2 if cs>=.6 else 1 if cs>=.3 else 0
    o=(o or '').lower()
    if 'mostly close' in o or 'most close' in o or 'whole bay' in o: return 2
    if 'many close' in o or 'close-out' in o or 'sets close' in o or 'sets closing' in o: return 1
    if 'open shoulder' in o or 'long shoulder' in o or 'long wall' in o or 'short shoulder' in o or 'peaks' in o or 'shoulder' in o: return 0
    return None
for f in('west','south'):
    for v in json.load(open(f'research/videos_{f}.json')):
        l=vlab(v['open_face'],v['closeout_share'])
        if v['date'] and v['date_sure'] and l is not None:
            C['vid',add('vid',v['spot'],v['date'],when(v.get('time')),l,seen=v.get('main_face_m',v.get('face_main_m')),clip=v['clip'],text=v['open_face'])]+=1
import glob
for f in sorted(glob.glob('shared/sightings/*.json')):
    o=json.load(open(f))
    if o.get('shape'): rows.append(dict(src='own',spot=o['spot'],date=o['date'],hour=hm(o['from']),label={'open':0,'mixed':1,'closing':2}[o['shape']],seen=o.get('face_m'),model_m=o.get('model_m')))
for k in sorted(C): print(k,C[k])
json.dump(rows,open('../work/rows.json','w'))
print(len(rows))
