import sys,os,math,json,glob,datetime as D; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from data import *; from analyze import st,boot,win
import csv
def corr(p):
    n=len(p); a=sum(x for x,_ in p)/n; b=sum(y for _,y in p)/n
    c=sum((x-a)*(y-b) for x,y in p)/math.sqrt(sum((x-a)**2 for x,_ in p)*sum((y-b)**2 for _,y in p)); return round(c,2)
BS,_=buoy('sines_coast'); MS=models('sines_coast')
SITES['cadiz']='6200085'; BC,_=buoy('cadiz'); MC=models('cadiz')
sil={}
for f in glob.glob(f'{B}/hist/2248_*.json'):
    for x in json.load(open(f))[1]:
        if x[1] and x[1][0] and x[1][1]==1: sil[D.datetime.fromtimestamp(x[0],D.timezone.utc).strftime('%Y-%m-%dT%H:00')]={'hs':x[1][0]}
ML=models('silleiro'); out={}
def daily(b,m,f=lambda t:True):
    d={}
    for t in b:
        if t in m and win(t) and f(t): d.setdefault(t[:10],[]).append((b[t]['hs'],m[t][0]))
    return {k:sum(a for a,_ in v)/sum(c for _,c in v) for k,v in d.items() if len(v)>=16}
nx=lambda k:(D.date.fromisoformat(k)+D.timedelta(days=1)).isoformat()
for m in ('meteofrance_wave','ncep_gfswave016','ecmwf_wam'):
    nw=lambda t:t in MS['meteofrance_wave'] and 295<=MS['meteofrance_wave'][t][1]<=345
    s=daily(BS,MS[m]); snw=daily(BS,MS[m],nw)
    for nm,b,mm in (('silleiro',sil,ML[m]),('cadiz',BC,MC[m])):
        a=daily(b,mm)
        r={}
        for lab,S in (('all',s),('NW days',snw)):
            p0=[(a[k],S[k]) for k in a if k in S]; p1=[(a[k],S[nx(k)]) for k in a if nx(k) in S]
            hi=[y for x,y in p0 if x>=1.05]; lo=[y for x,y in p0 if x<=0.97]
            r[lab]=dict(days=len(p0),corr_same_day=corr(p0),corr_next_day=corr(p1),sines_ratio_when_high=(round(sum(hi)/len(hi),3),len(hi)) if hi else None,sines_ratio_when_low=(round(sum(lo)/len(lo),3),len(lo)) if lo else None)
        r['site_ratio']=st([(b[t]['hs'],mm[t][0]) for t in b if t in mm and win(t)]); out[f'{nm}->{m}']=r; print(nm,m,r)
    # persistence at Sines itself: does yesterday's miss predict today's?
    print('  persistence at Sines',m,corr([(s[k],s[nx(k)]) for k in s if nx(k) in s]), 'sd of daily ratio',round(math.sqrt(sum((v-sum(s.values())/len(s))**2 for v in s.values())/len(s)),3)); out[f'persistence_{m}']=corr([(s[k],s[nx(k)]) for k in s if nx(k) in s])
print('== Faro coast factor by OFFSHORE direction (Meteo-France at Sines), winter, buoy peak dir at Faro 200-300')
BF,_=buoy('faro_coast'); MF=models('faro_coast'); ref=MS['meteofrance_wave']; S={}
for n,a,b in (('SW 225-255',225,255),('W 255-285',255,285),('WNW 285-300',285,300),('NW 300-345',300,345)):
    for m in MODELS:
        d=MF.get(m,{}); r=[(t,BF[t]['hs'],d[t][0]) for t in BF if win(t) and t in ref and t in d and a<=ref[t][1]<b and 200<=(BF[t]['pdir'] or 0)<=300 and BF[t]['hs']>=.3]
        q=st([(o,x) for _,o,x in r])
        if q: q['ci90']=boot(r); S.setdefault(n,{})[m]=q
    print(n,{m:(v['ratio'],v['ci90'],v['si'],v['n']) for m,v in S.get(n,{}).items()})
E_={}
for m in MODELS:
    d=MF.get(m,{}); r=[(t,BF[t]['hs'],d[t][0]) for t in BF if win(t) and t in d and 90<=(BF[t]['pdir'] or 0)<=180]
    q=st([(o,x) for _,o,x in r])
    if q: q['ci90']=boot(r); E_[m]=q
S['easterly sea (buoy peak dir 90-180)']=E_; print('easterly',{m:(v['ratio'],v['ci90'],v['si'],v['n']) for m,v in E_.items()})
json.dump({'transfer':out,'faro_by_offshore':S},open(f'{B}/res_transfer.json','w'))
