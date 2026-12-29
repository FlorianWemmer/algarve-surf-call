"""Run from the repository: python3 research/lab/paddle/water_under_the_lines.py (needs numpy). Least water over the bottom along every line for the way out, 20 m either side, with the extremes the right way round."""
import sys,json,math,numpy as np; P='./'; sys.path.insert(0,P+'engine'); import paddle
Z=np.load(P+'data/archive/seafloor_lidar_2011.npz'); LO,LA,ST=float(Z['lon0']),float(Z['lat0']),float(Z['step']); G={k:np.where(Z[k]==-32768,np.nan,Z[k].astype(float)/10-2.4) for k in('mean_dm','top_dm','low_dm')}
at=lambda k,la,lo:G[k][int(round((la-LA)/ST-.5)),int(round((lo-LO)/ST-.5))]
C=json.load(open(P+'data/geo/channels.json'))['spots']; print('least water over the highest echo, beyond the first 40 m; rough = more than 1.2 m within a cell')
for id in C:
    for ch in C[id]['channels']:
        rows={}
        for sea in(-1.4,-.4,.6):
            for face in(1,1.6,2.4):
                r=paddle.route(id,{'face':face,'tide':(sea+1.4)/2},'2026-12-29T09:00',sea=sea,swell=315)
                if not r or not r.get('line') or r['landmark']!=ch['landmark']: continue
                d=0; low=[]; rough=[]
                for a,b in zip(r['line'],r['line'][1:]):
                    L=paddle.gap(a,b); n=max(1,int(L/7)); brg=math.degrees(math.atan2((b[1]-a[1])*math.cos(math.radians(a[0])),b[0]-a[0]))
                    for q in range(n+1):
                        f=q/n; p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]
                        for w in(-20,-10,0,10,20):
                            o=paddle.move(p,brg+90,w); t,l,m=at('top_dm',*o),at('low_dm',*o),at('mean_dm',*o)
                            if t==t and d+L*f>40: low.append((round(sea-t,1),round(d+L*f),w)); 
                            if t==t and t-l>1.2 and d+L*f>40: rough.append((round(d+L*f),w,round(sea-t,1),round(sea-m,1)))
                    d+=L
                if low: rows[sea,face]=(min(low),sorted(set(rough),key=lambda x:x[2])[:3],r['metres'])
        for k,v in rows.items():
            if v[0][0]<1 or v[1]: print(f"{id:15}{ch['id']:17} sea {k[0]:+.1f} face {k[1]} length {v[2]} least water {v[0][0]} m at {v[0][1]} m, {v[0][2]:+d} m aside | rough {v[1]}")
        if rows and all(v[0][0]>=1 and not v[1] for v in rows.values()): print(f"{id:15}{ch['id']:17} fine: at least {min(v[0][0] for v in rows.values())} m of water, smooth floor")
