"""Days like 28 December (2.2-3.6 m, 311-331 deg, 12-15.5 s): what did unselected pictures and all reports show at the bays?  And how rare is that day's pattern?"""
import sys,io,contextlib; sys.path.insert(0,'WORK/smallbays/work')
with contextlib.redirect_stdout(io.StringIO()): from recent import *
like=lambda h,d,t:2.2<=h<=3.6 and 311<=d<=331 and 12<=t<=15.5
S3=('beliche','zavial-beach','cabanas-velhas'); by={(r['spot'],r['date']):r for r in rows}
for s in G3+('barranco','ingrina','burgau','tonel','mareta','arrifana','amado','luz-beach','praia-da-rocha'):
    v=[(d,e) for (k,d),e in res.items() if k==s and like(by[(k,d)]['hs'],by[(k,d)]['dir'],by[(k,d)]['per'])]
    if len(v)>1: print(f"{s:15} n={len(v)} mean leftover {st.mean(e for _,e in v):+.2f} +- {st.stdev(e for _,e in v)/math.sqrt(len(v)):.2f}",' '.join(f'{d[2:]}:{e:+.2f}' for d,e in v))
R=pickle.load(open(B+'work/ev.pkl','rb')); g=lambda r:math.log(max(.3,r['seen'])/max(.3,r['said']))
v=[r for r in R if r['spot'] in G6+('zavial-point',) and not r['kind'].startswith('own') and r['kind']!='cam' and r['new'] and like(r['hs_sw'],r['dirw'] or 0,r['per'])]
print('\nreports on such days',len(v),'mean gap %+.2f'%st.mean(map(g,v))); [print('  ',r['date'],r['spot'],r['kind'],round(r['seen'],2),'said',round(r['said'],2),f'{g(r):+.2f}') for r in v]
# contrast: three bays minus the rest, on days with at least 2 bays and 2 others
C=[]
for d in ds:
    a=[res[(s,d)] for s in S3 if (s,d) in res]; b=[res[(s,d)] for s in('tonel','mareta','arrifana','amado') if (s,d) in res]
    if len(a)>=2 and len(b)>=2: C.append((st.mean(a)-st.mean(b),st.mean(a),d))
own=.35-(-.19); sd=st.pstdev(c for c,_,_ in C); print(f'\ncontrast on {len(C)} picture days: sd {sd:.2f}; 28 Dec +{own:.2f}; days at least as far to that side {sum(c>=own for c,_,_ in C)}/{len(C)}, to either side {sum(abs(c)>=own for c,_,_ in C)}/{len(C)}; bays alone above +.35: {sum(a>=.35 for _,a,_ in C)}/{len(C)}')
