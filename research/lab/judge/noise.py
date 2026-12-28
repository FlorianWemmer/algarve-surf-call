"""How much of the gap to the webcams is the model's, and how much is the reading of single pictures?"""
import sys; sys.argv=['x','REPO']
src=open('WORK/hidden/tune_archive.py').read().replace('tune.main()',''); exec(src)
import math,statistics as st,collections,random
ORIG=set(json.loads(gzip.open('data/backtest_days.json.gz','rt').read())); K={s['id']:s for s in model.load_spots()}; RR={}; V=[]
import os
WANT=os.environ['WANT']=='1'
for c in json.load(open('research/cam_archive.json')):
    if c['face_m'] and c['spot'] in K and c['spot']!='beliche' and c['date'] in D and ((c['date'] in ORIG)==WANT):
        r=RR.setdefault(c['date'],model.run(D[c['date']])); h=min(23,round(int(c['time'][:2])+int(c['time'][3:])/60)); x=r['hours'][c['spot']][h]
        if not x['gone'] and x['raw_face']>.5: V.append((c['spot'],c['reader'],c['date'],int(c['time'][:2])+int(c['time'][3:])/60,math.log(max(.3,c['face_m'])),math.log(x['raw_face']),c['date'] in STORED if 'STORED' in globals() else True))
def level(v): m=collections.defaultdict(list); [m[(a[0],a[1])].append(a[4]-a[5]) for a in v]; return {k:st.mean(x) for k,x in m.items()}
L=level(V); E=[(a[0],a[1],a[2],a[3],a[4]-a[5]-L[(a[0],a[1])]) for a in V]; tot=st.pvariance(e[4] for e in E)
print(len(E),'readings where we say more than 0.5 m; total scatter once each reader has his own scale: %.3f (typical gap %.0f%%)'%(math.sqrt(tot),100*(math.exp(st.mean(abs(e[4]) for e in E))-1)))
P=collections.defaultdict(list); [P[(e[0],e[2])].append(e) for e in E]; near=[];far=[];cross=[]
for v in P.values():
    for i,a in enumerate(v):
        for b in v[i+1:]:
            d=(a[4]-b[4])**2/2; dt=abs(a[3]-b[3])
            (cross if a[1]!=b[1] and dt<1.6 else near if dt<1.6 else far).append(d)
for n,x in(('same beach within 1.5 h, same reader',near),('same beach within 1.5 h, different readers',cross),('same beach and day, further apart',far)):
    if x: print(f"  {n:<44} pairs {len(x):<4} noise of one reading {math.sqrt(st.mean(x)):.3f}")
n2=st.mean(near+cross) if near+cross else 0; m=tot-n2; print('so the model itself scatters by %.3f, a typical gap of %.0f%% (reading noise alone would give %.0f%%)'%(math.sqrt(max(0,m)),100*(math.exp(.8*math.sqrt(max(0,m)))-1),100*(math.exp(.8*math.sqrt(n2))-1)))
# what is left on the model's side: shared by all beaches that day, or single beaches?
by=collections.defaultdict(lambda:collections.defaultdict(list)); [by[e[2]][e[0]].append(e[4]) for e in E]; prod=[st.mean(a)*st.mean(b) for d in by.values() for i,(s,a) in enumerate(d.items()) for t,b in list(d.items())[i+1:]]
print('shared by two beaches on the same day: covariance %.4f of %.4f model variance, from %d pairs'%(st.mean(prod),m,len(prod)))
for g,f in(('west',{'arrifana','amado'}),('south',{'mareta','martinhal','luz-beach','meia-praia','praia-da-rocha'})):
    q=[e[4] for e in E if e[0] in f]; print(f"  {g}: total {st.pstdev(q):.3f}, model {math.sqrt(max(0,st.pvariance(q)-n2)):.3f}, typical gap {100*(math.exp(.8*math.sqrt(max(0,st.pvariance(q)-n2)))-1):.0f}%")
