"""Skyline seen from the sand and from the line-up, and the hours of direct sun it leaves in winter."""
import sys; sys.path.insert(0,'work')
from common import *
from datetime import datetime,timedelta,timezone
AZ=np.arange(0,360,5)
def height(la,lo):
    a=lid(la,lo)-MSL; g=glo(la,lo); return np.where(np.isfinite(a),a,g)
def horizon(lat,lon,eye):
    d=np.r_[np.arange(10,300,8),np.arange(300,1500,25),np.arange(1500,12000,100)]; out=[]
    for a in AZ:
        h=np.full(1,-9.)
        for da in (-2,0,2):
            r=math.radians(a+da); la,lo=m2ll(d*math.sin(r),d*math.cos(r),lat,lon)
            z=height(la,lo); h=np.maximum(h,np.nanmax(np.degrees(np.arctan2(z-eye-d*d/1.7e7,d))))
        out.append(max(0,float(h[0])))
    return out
def sun(t,lat,lon):
    """elevation (with refraction near the horizon) and azimuth, degrees; NOAA short form"""
    d=(t-datetime(2000,1,1,12,tzinfo=timezone.utc)).total_seconds()/86400
    g=math.radians(357.529+.98560028*d); q=280.459+.98564736*d; L=math.radians(q+1.915*math.sin(g)+.02*math.sin(2*g)); e=math.radians(23.439-3.6e-7*d)
    ra=math.atan2(math.cos(e)*math.sin(L),math.cos(L)); dec=math.asin(math.sin(e)*math.sin(L))
    ha=math.radians((18.697374558+24.06570982441908*d)%24*15+lon)-ra; p=math.radians(lat)
    el=math.asin(math.sin(p)*math.sin(dec)+math.cos(p)*math.cos(dec)*math.cos(ha)); az=math.atan2(-math.sin(ha),math.tan(dec)*math.cos(p)-math.sin(p)*math.cos(ha))
    el=math.degrees(el); return el+(.0167/math.tan(math.radians(max(el,-.5)+10.3/(max(el,-.5)+5.11)))),math.degrees(az)%360
def hours(hz,day,lat,lon):
    """[(from, to)] of direct sun, clock time (winter: UTC)"""
    on=[]; t0=datetime(*day,tzinfo=timezone.utc)
    for m in range(0,1440,5):
        t=t0+timedelta(minutes=m); el,az=sun(t,lat,lon)
        if el>-.3 and el>np.interp(az,np.r_[AZ,360],hz+[hz[0]]): on.append(m)
    r=[]
    for m in on:
        if r and m-r[-1][1]<=5: r[-1][1]=m
        else: r.append([m,m])
    return [(a,b) for a,b in r if b-a>=10]
f=lambda m:f'{m//60:02d}:{m%60:02d}'
if __name__=='__main__':
    from transects import transects
    out={}
    for s in SPOTS:
        T=transects(s); x=np.array([[a[0]+18*a[2],a[1]+18*a[3]] for a in T]); 
        c=x[np.argmin(np.hypot(*(x-np.median(x,axis=0)).T))]          # middle of the beach, 18 m up the sand from mean sea level
        la,lo=m2ll(c[0],c[1],s['lat'],s['lon'])
        hs,hl=horizon(la,lo,max(1.5,float(height(la,lo))+1.5)),horizon(s['lat'],s['lon'],.8)
        out[s['id']]={'sand_at':[round(la,5),round(lo,5)],'sand':[round(v,1) for v in hs],'water':[round(v,1) for v in hl]}
        for d in ((2026,12,28),(2027,2,15)):
            out[s['id']][f'{d[0]}-{d[1]:02d}-{d[2]:02d}']={k:[f'{f(a)}-{f(b)}' for a,b in hours(h,d,la,lo)] for k,h in (('sand',hs),('water',hl))}
        print(s['id'],'28 Dec sand',out[s['id']]['2026-12-28']['sand'],'water',out[s['id']]['2026-12-28']['water'],'| 15 Feb sand',out[s['id']]['2027-02-15']['sand'])
    json.dump(out,open(R/'work/sun.json','w'))
