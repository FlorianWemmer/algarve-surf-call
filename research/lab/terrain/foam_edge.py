"""Outer edge of the white water on 24 and 26 December 2026, 11:20, against the place where the water is k faces deep."""
import sys,os,json,gzip,math,statistics as st; P='./'; os.environ["SURF_DEFAULT_TASTE"]="1"; sys.path.insert(0,P+'engine'); os.chdir(P)
import model,backtest,terrain
B=json.loads(gzip.open('data/geo/shallows.json.gz','rt').read())['beaches']; K={s['id']:s for s in model.load_spots()}
def rle(v):
    out=[];b=v[0]
    for n in v[1:]: out+=[b]*n; b^=1
    return out
rows=[]
for d in('2026-12-24','2026-12-26'):
    try: r=model.run(backtest.day(d))
    except Exception as e: print(d,repr(e)[:200]); continue
    for s,b in B.items():
        k=K[s]; h=r['hours'][s][11]
        if h['gone']: continue
        face=h['raw_face']; f=rle(b['foam_'+d[8:]+'dec']); la,lo=b['lat'],b['lon']; mx=111320*math.cos(math.radians(k['lat']))
        z=r['sea'][11]*2/3+r['sea'][12]/3
        a=math.radians(k['facing']); ok=lambda x,y:(int(round((k['lat']+y/110960-la[0])/(la[1]-la[0])*(la[2]-1))),int(round((k['lon']+x/mx-lo[0])/(lo[1]-lo[0])*(lo[2]-1))))
        for side in range(-300,301,50):
            line=[]
            for q in range(-300,700,8):
                x=q*math.sin(a)+side*math.cos(a); y=q*math.cos(a)-side*math.sin(a); i,j=ok(x,y)
                line.append((q,None if not(0<=i<la[2] and 0<=j<lo[2]) or b['depth_dm'][i*lo[2]+j]==-999 else (b['depth_dm'][i*lo[2]+j]/10+z,f[i*lo[2]+j],b['error_dm'][i*lo[2]+j]/10)))
            line=[(q,*v) for q,v in line if v]
            foam=[q for q,w,g,e in line if g and w>0]
            if not foam or len(line)<40: continue
            edge=max(foam); at={}
            for kk in(.8,1,1.28,1.5,1.8,2.2):
                c=[q for q,w,g,e in line if w<=kk*face and w>0]; at[kk]=max(c)-edge if c else None
            dep=[w for q,w,g,e in line if q==edge][0]; rows.append((d,s,side,face,dep,at,k['region']))
print(len(rows),'profiles'); 
for g in('all','west','sagres','south'):
    q=[r for r in rows if g in('all',r[6])]
    if not q: continue
    print(g,len(q),'water at the outer foam edge / face: median %.2f'%st.median(r[4]/r[3] for r in q),'| model edge minus foam edge, median m (typical miss):',{kk:(round(st.median(v)),round(st.median(map(abs,v)))) for kk in(.8,1,1.28,1.5,1.8,2.2) for v in[[r[5][kk] for r in q if r[5][kk] is not None]]})
by={}
for r in rows: by.setdefault((r[0][8:],r[1]),[]).append(r)
print('worst for k = 1.28:'); 
for k,v in sorted(by.items(),key=lambda t:-abs(st.median([r[5][1.28] for r in t[1] if r[5][1.28] is not None] or [0])))[:12]: x=[r[5][1.28] for r in v if r[5][1.28] is not None]; print('  ',k,'profiles',len(v),'face %.1f'%v[0][3],'edge',round(st.median(x)) if x else None,'m, depth there %.1f'%st.median(r[4] for r in v))
