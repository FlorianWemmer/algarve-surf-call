# Do Meteo-France's parts add up to its total, in energy and energy period? And can a missing second swell be rebuilt from the rest?
import json,gzip,math,statistics as st
d=json.loads(gzip.open('data/backtest_days.json.gz','rt').read()); L=json.load(open('data/raw/latest.json'))
cells=[(k,c['waves'][w]) for k,c in d.items() if k>='2025' for w in ('W1','W3','SW')]+[('live',L['waves'][w]) for w in ('W1','W3','SW')]
m='_meteofrance_wave'; ang=lambda a,b:abs((a-b+180)%360-180)
E=[];rows=[];rec=[]
for k,c in cells:
    for i in range(len(c['time'])):
        g=lambda n:c[n+m][i]
        H,T,D=g('wave_height'),g('wave_period'),g('wave_direction')
        if H is None or H<.8: continue
        p=[(g(a+'_height') or 0,g(a+'_period') or 0,g(a+'_direction') or 0) for a in ('swell_wave','secondary_swell_wave','wind_wave')]
        E.append(math.sqrt(sum(h*h for h,_,_ in p))/H)
        rows.append((H,T,D,p,k))
print('hours',len(E),'parts/total Hs: median %.3f p5 %.3f p95 %.3f'%(st.median(E),*[sorted(E)[int(len(E)*q)] for q in (.05,.95)]))
sw=[T/p[0][1] for H,T,D,p,k in rows if p[0][0]**2>.95*H*H]; print('total Te / swell1 period when swell1 is >95%% of energy: %.3f n=%d'%(st.median(sw),len(sw)))
ws=[T/p[2][1] for H,T,D,p,k in rows if p[2][0]**2>.85*H*H and p[2][1]]; print('same for wind sea', st.median(ws) if ws else None,len(ws))
# rebuild swell 2 where it is known
res=[]
sd=lambda a,b:(a-b+180)%360-180
for H,T,D,p,k in rows:
    (h1,t1,d1),(h2,t2,d2),(hw,tw,dw)=p
    if h2*h2<.1*H*H: continue
    known=[(h1,t1,d1),(hw,tw,dw)]
    r2=H*H-sum(h*h for h,_,_ in known)
    if r2<=.05*H*H: res.append((None,)); continue
    te=(H*H*T-sum(h*h*1.19*t for h,t,_ in known))/r2
    s=-sum(h*h*math.sin(math.radians(sd(dd,D))) for h,_,dd in known)/r2
    dr=(D+math.degrees(math.asin(max(-1,min(1,s)))))%360
    res.append((math.sqrt(r2)/h2, te-1.19*t2, sd(dr,d2), h2/H, t2*1.31, te*1.10, k, h1,t1,h2))
ok=[r for r in res if r[0]]
q=lambda x:[round(sorted(x)[int(len(x)*a)],2) for a in (.1,.25,.5,.75,.9)]
print('mixed hours',len(res),'rebuilt',len(ok),'days',len({r[6] for r in ok}))
print('height ratio',q([r[0] for r in ok])); print('period error (energy period, s)',q([r[1] for r in ok])); print('direction error',q([r[2] for r in ok]))
big=[r for r in ok if r[3]>.5]; print('swell2 over half of Hs: n',len(big),'period err',q([r[1] for r in big]),'dir err',q([r[2] for r in big]))
lng=[r for r in ok if r[4]>12]; print('true swell2 Tp>12: n',len(lng),'rebuilt Tp',q([r[5] for r in lng]) if lng else '','true',q([r[4] for r in lng]) if lng else '')
