"""Everything per beach -> work/terrain_raw.json (numbers only; hazards, confidence and text are added in finish.py)"""
import sys; sys.path.insert(0,'work')
from rocks import *
import transects as TR, backwash as BW
from shapely.geometry import LineString
SD=np.load(R/'work/rough.npy'); C=json.load(open(R/'data/geo/coastline.json')); EXP=json.load(open(R/'data/geo/exposure.json')); SUN=json.load(open(R/'work/sun.json'))
CAPES=[(e['tags'].get('name'),e['lat'],e['lon']) for e in OSM if e['type']=='node' and e['tags'].get('natural')=='cape' and e['tags'].get('name')]
WEST={s['id'] for s in SPOTS if s['region']=='west'}
r0=lambda v:int(round(float(v)))
def outline(P,tol=4):
    P=P.simplify(tol); P=max(P.geoms,key=lambda g:g.area) if P.geom_type!='Polygon' else P
    return [[r0(x),r0(y)] for x,y in P.exterior.coords][:-1]
def osm_local(s,pred,dist,kinds=('way','relation','node')):
    for e in OSM:
        if e['type'] not in kinds or not pred(e.get('tags',{})): continue
        for g in geoms(e):
            p=np.array(g); x,y=ll2m(p[:,0],p[:,1],s['lat'],s['lon'])
            if np.hypot(x,y).min()<dist: yield e,np.c_[x,y]
def rocks_of(s):
    X,Y,la,lo,z,main,dm,L=find(s); out=[]; used=set()
    osm=[]
    for e,p in RO:
        if p.geom_type!='Polygon' or p.distance(Point(s['lat'],s['lon']))>.009: continue
        q=Polygon([ll2m(a[0],a[1],s['lat'],s['lon']) for a in p.exterior.coords]).buffer(0)
        if q.is_empty or q.area>40000: continue
        osm.append((e,q))
    def item(P,T,foot,src,m,name=None):
        c=P.centroid; la1,lo1=m2ll(c.x,c.y,s['lat'],s['lon']); top=T-MSL
        d=float(bil(dm,np.array([(c.y+HALF)/H-.5]),np.array([(c.x+HALF)/H-.5]))[0])
        f=foam(s,la,lo,m) if m is not None and m.any() else None
        lw=LOW[np.clip(((la[m]-LA0)/ST).astype(int),0,LOW.shape[0]-1),np.clip(((lo[m]-LO0)/ST).astype(int),0,LOW.shape[1]-1)] if f is not None else np.array([np.nan]); whole=float(np.nanmax(lw))-MSL if np.isfinite(lw).any() else None      # what a whole 14 m cell reaches, not just one echo
        return {'at':[round(la1,5),round(lo1,5)],'xy':[r0(c.x),r0(c.y)],'outline':outline(P),'top_m':round(top,1),'foot_m':None if foot is None else round(foot-MSL,1),'area_m2':r0(P.area),'to_land_m':r0(d),'from':src,'white_2026':None if f is None else f>1.8,'whole_cell_m':None if whole is None else round(whole,1),**({'name':name} if name else {})}
    for m,a,T in L:
        P=unary_union([box(x-H/2,y-H/2,x+H/2,y+H/2) for x,y in zip(X[m],Y[m])]).buffer(3).buffer(-3)
        if P.geom_type!='Polygon': P=max(P.geoms,key=lambda g:g.area)
        hit=[(e,q) for e,q in osm if q.intersects(P)]; used|={e['id'] for e,_ in hit}
        ring=(nd.distance_transform_edt(~m)*H<25)&~m&np.isfinite(z); foot=float(np.nanpercentile(z[ring],25)) if ring.any() else None
        big=max(hit,key=lambda t:t[1].intersection(P).area,default=None); src='LiDAR'
        if big and T>HI and .3<big[1].area/P.area<2 : P,src=big[1],f"LiDAR, outline OSM {big[0]['id']}"
        out.append(item(P,T,foot,src,m,next((e['tags']['name'] for e,_ in hit if e['tags'].get('name')),None)))
    for e,q in osm:
        if e['id'] in used or q.area<40: continue
        c=q.centroid
        if max(abs(c.x),abs(c.y))>HALF-15: continue
        i,j=int((c.y+HALF)/H),int((c.x+HALF)/H)
        m=np.zeros_like(main); 
        from shapely import contains_xy
        m=contains_xy(q.buffer(4),X,Y)
        if dm[i,j]<10 or (m&main).sum()>.3*max(1,m.sum()): continue       # part of the cliff, not a rock of its own
        zi=np.nanmedian(z[m]) if m.any() and np.isfinite(z[m]).any() else np.nan
        la1,lo1=m2ll(X[m],Y[m],s['lat'],s['lon'])
        tp=TOP[np.clip(((la1-LA0)/ST).astype(int),0,TOP.shape[0]-1),np.clip(((lo1-LO0)/ST).astype(int),0,TOP.shape[1]-1)] if m.any() else np.array([np.nan])
        T=float(np.nanmax(tp)) if np.isfinite(tp).any() else None
        if T is None:
            gx,gy=np.meshgrid(np.arange(q.bounds[0],q.bounds[2]+8,8),np.arange(q.bounds[1],q.bounds[3]+8,8)); G=float(np.nanmax(glo(*m2ll(gx,gy,s['lat'],s['lon']))))
            it=item(q,MSL+G+.8,None,f"OSM {e['id']}, height GLO-30, may be 5 m off" if G>1 else f"OSM {e['id']}, no height",m,e['tags'].get('name'))
            if G<=1: it['top_m']=None
        else:
            ring=(nd.distance_transform_edt(~m)*H<25)&~m&np.isfinite(z); foot=float(np.nanpercentile(z[ring],25)) if ring.any() else None
            if foot is not None and foot>HI+.5: continue                    # stands on dry land
            it=item(q,T,foot,f"OSM {e['id']}, height LiDAR",m,e['tags'].get('name'))
        out.append(it)
    out.sort(key=lambda r:math.hypot(*r['xy'])/(1+min(3,r['area_m2']/1500)))
    return out[:22],(X,Y,la,lo,z,main,dm)
def reefs(s,g):
    X,Y,la,lo,z,main,dm=g; sd=lid(la,lo,SD); wst=s['id'] in WEST or s['id'] in('beliche','tonel')
    m=(sd>(.42 if wst else .30))&(z>-9)&(z<(0 if wst else .8))&(dm>35); m=nd.binary_opening(nd.binary_closing(m,np.ones((3,3))),np.ones((3,3))); lab,n=nd.label(m); out=[]
    for k in range(1,n+1):
        q=lab==k; a=q.sum()*H*H
        if a<2500: continue
        P=unary_union([box(x-H/2,y-H/2,x+H/2,y+H/2) for x,y in zip(X[q],Y[q])]).buffer(12).buffer(-12)
        zs=z[q]; out.append({'outline':outline(P,9),'area_m2':r0(a),'depth_at_lowest_tide_m':[round(-float(np.nanpercentile(zs,p)),1) for p in (90,50,10)],'maybe_sandbar':bool(wst and np.nanmedian(zs)>-4)})
    out.sort(key=lambda r:-r['area_m2']); return out[:6]
def headlands(s):
    v=EXP[s['id']]; f=s['facing']; n=len(v); a=math.radians(f); out={}
    T=TR.transects(s); shore=np.median([t[0]*math.sin(a)+t[1]*math.cos(a) for t in T]) if T else 0      # beach line along the facing
    P=np.array([p for c in C['chains'] for p in c]); x,y=ll2m(P[:,1],P[:,0],s['lat'],s['lon']); keep=np.hypot(x,y)<9500; x,y=x[keep],y[keep]
    along=x*math.sin(a)+y*math.cos(a); side=x*math.cos(a)-y*math.sin(a)      # side > 0: right when looking out to sea
    for nm,sg in (('left',-1),('right',1)):
        q=(sg*side>120)&(sg*side<1300)&(np.hypot(x,y)<2200)
        if not q.any(): continue
        i=np.nonzero(q)[0][np.argmax(along[q])]; h={'end_of_bay':{'bearing':r0(math.degrees(math.atan2(x[i],y[i]))%360),'distance_m':r0(math.hypot(x[i],y[i])),'sticks_out_m':r0(along[i]-shore)}}
        j=int(round(f/2))%n; k=0
        while v[(j+sg*k)%n] is None and k<90: k+=1
        d=v[(j+sg*k)%n]
        if d is not None: h['cuts_swell_from']={'bearing':((j+sg*k)%n)*2,'distance_km':d}
        for key,b,dd in (('end_of_bay',h['end_of_bay']['bearing'],h['end_of_bay']['distance_m']),)+((('cuts_swell_from',h['cuts_swell_from']['bearing'],d*1000),) if d is not None else ()):
            px,py=dd*math.sin(math.radians(b)),dd*math.cos(math.radians(b)); best=min(((math.hypot(*(np.array(ll2m(la,lo,s['lat'],s['lon']))-(px,py))),nme) for nme,la,lo in CAPES))
            if best[0]<max(250,.12*dd): h[key]['name']=best[1]
        out[nm]=h
    return out
def cliffs(s):
    T=TR.transects(s); M=[TR.measure(t,p) for *_,t,p,_ in T]; out={}
    fx=np.array([m['foot_x'] for m in M]); hw=np.array([m['hw_x'] for m in M]); 
    tops=[]
    for (x,y,nx,ny,t,p,_),m in zip(T,M):
        if np.isnan(m['foot_x']): continue
        d=np.arange(m['foot_x'],m['foot_x']+150,8.); la,lo=m2ll(x+d*nx,y+d*ny,s['lat'],s['lon']); zz=lid(la,lo); g=glo(la,lo)+2.9; tops.append(np.nanmax(np.where(np.isfinite(zz),zz,g))-m['foot_z'])
    has=np.isfinite(fx)&(fx<100)
    out={'share_of_beach':round(float(has.mean()),2),'height_m':[r0(np.percentile(tops,q)) for q in (25,50,90)] if len(tops)>2 else None,
         'behind_mean_waterline_m':[r0(np.nanpercentile(fx,q)) for q in (25,50,75)] if has.any() else None,'dry_sand_at_spring_high_m':r0(np.nanmedian((fx-np.where(np.isnan(hw),0,hw))[has])) if has.any() else None,
         'foot_above_sea_level_m':round(float(np.nanmedian([m['foot_z'] for m in M]))-MSL,1) if has.any() else None}
    sl=lambda k:round(float(np.nanmedian([m[k] for m in M])),3); out2={'length_m':len(T)*15,'slope_mid_tide':sl('slope_mid'),'slope_high_tide':sl('slope_high')}
    return out,out2,T
def bw(s,T):
    at=[-1.3,0,.6,1.1,1.6]; v=[float(np.mean([BW.index(T,MSL+z,sand=k)[0] for k in (0,.7)])) for z in at]; wall=float(np.mean([BW.index(T,MSL+1.1,sand=k)[1] for k in (0,.7)]))
    sz={f:round(float(np.mean([BW.index(T,MSL+.9,face=f,sand=k)[0] for k in (0,.7)])/np.mean([BW.index(T,MSL+.9,sand=k)[0] for k in (0,.7)])),2) for f in (.6,1,2.5,4)}
    gap=[]
    for *_,t,p,_ in T:
        m=TR.measure(t,p); k=np.nonzero(p<=MSL+1.1-1.5/.78)[0]
        if len(k) and not np.isnan(m['foot_x']): gap.append(m['foot_x']-t[k[-1]])
    return {'at_sea_level_m':at,'raw':[round(x,3) for x in v],'wall_part':round(wall/max(v[3],.01),2),'break_to_wall_m':r0(np.median(gap)) if len(gap)>.3*len(T) else None,'size':sz}
def line_things(s,Tx):
    sh=np.array([[t[0],t[1]] for t in Tx]); near=lambda q:float(np.min(np.hypot(q[:,None,0]-sh[None,:,0],q[:,None,1]-sh[None,:,1])))
    st=[];steps=[];walls=[];moles=[]
    for e,q in osm_local(s,lambda t:t.get('waterway') in('stream','river','drain','ditch','canal') and t.get('tunnel') not in('culvert','yes'),900,('way',)):
        d=near(q)
        if d<110:
            k=np.argmin(np.min(np.hypot(q[:,None,0]-sh[None,:,0],q[:,None,1]-sh[None,:,1]),axis=1)); st.append((d,{'xy':[r0(q[k,0]),r0(q[k,1])],'kind':e['tags']['waterway'],**({'name':e['tags']['name']} if e['tags'].get('name') else {}),**({'seasonal':True} if e['tags'].get('intermittent')=='yes' else {})}))
    st=[a for i,(d,a) in enumerate(sorted(st,key=lambda v:v[0])) if not any(math.dist(a['xy'],b['xy'])<60 for _,b in sorted(st,key=lambda v:v[0])[:i])]
    for e,q in osm_local(s,lambda t:t.get('highway')=='steps',900,('way',)):
        d=near(q)
        if d<130: steps.append((d,{'from':[r0(v) for v in q[0]],'to':[r0(v) for v in q[-1]],'length_m':r0(np.hypot(*np.diff(q,axis=0).T).sum())}))
    for e,q in osm_local(s,lambda t:t.get('barrier') in('retaining_wall','wall','city_wall') or t.get('man_made')=='embankment',900,('way',)):
        d=near(q); L=np.hypot(*np.diff(q,axis=0).T).sum()
        if d<60 and L>25: walls.append((d,{'line':[[r0(a),r0(b)] for a,b in q[::max(1,len(q)//12)]],'length_m':r0(L),'behind_mean_waterline_m':r0(d)}))
    for e,q in osm_local(s,lambda t:t.get('man_made') in('breakwater','groyne','pier'),900,('way',)):
        L=np.hypot(*np.diff(q,axis=0).T).sum()
        if L<30: continue
        la,lo=m2ll(q[:,0],q[:,1],s['lat'],s['lon']); tp=lid(la,lo,TOP); moles.append((np.hypot(*q.T).min(),{'kind':e['tags']['man_made'],'line':[[r0(a),r0(b)] for a,b in np.array(LineString(q).simplify(3).coords)],'closed':bool(np.allclose(q[0],q[-1])),'crest_m':round(float(np.nanpercentile(tp,75))-MSL,1) if np.isfinite(tp).any() else None}))
    k=lambda v,n:[b for a,b in sorted(v,key=lambda t:t[0])[:n]]
    return st[:3],k(steps,5),k(walls,5),k(moles,5)
if __name__=='__main__':
    out={}
    for s in SPOTS:
        rk,g=rocks_of(s); cl,be,T=cliffs(s); st,sp,wa,mo=line_things(s,T)
        out[s['id']]={'origin':[s['lat'],s['lon']],'beach':be,'headlands':headlands(s),'cliff':cl,'walls':wa,'breakwaters':mo,'rocks':rk,'reefs':reefs(s,g),'streams':st,'steps':sp,'backwash':bw(s,T),'sun':SUN[s['id']]}
        q=out[s['id']]; print(s['id'],'rocks',len(rk),'reefs',len(q['reefs']),'streams',[(a.get('name'),a['xy']) for a in st],'steps',len(sp),'walls',[(w['length_m'],w['behind_mean_waterline_m']) for w in wa],'moles',len(mo),'cliff',cl,'head',q['headlands'],'bw',q['backwash'],flush=True)
    json.dump(out,open(R/'work/terrain_raw.json','w'))
