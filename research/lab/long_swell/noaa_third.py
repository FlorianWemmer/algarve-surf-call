# Energy period implied by the trains, against ECMWF's own energy period (never used by the engine) and Meteo-France's total.
import json,gzip,math,statistics as st,sys
P=json.loads(gzip.open('data/backtest_partitions.json.gz','rt').read()); D=json.loads(gzip.open('data/backtest_days.json.gz','rt').read())
L=json.load(open('data/raw/latest.json'))['waves']
sets=[(k,{**D[k]['waves'][c],**P[k][c]}) for k in P for c in ('W3','SW')]+[('live',L[c]) for c in ('W3','SW')]
sd=lambda a,b:(a-b+180)%360-180
out=[]; third=[]
for k,c in sets:
    for i in range(len(c['time'])):
        g=lambda n,m='meteofrance_wave':(c.get(f'{n}_{m}') or [None]*(i+1))[i]
        H=g('wave_height')
        if H is None or H<.8: continue
        N='ncep_gfswave016'
        n=[(g(a+'_height',N) or 0,g(a+'_period',N) or 0,g(a+'_direction',N) or 0) for a in ('swell_wave','secondary_swell_wave','tertiary_swell_wave')]
        w=(g('wind_wave_height',N) or 0,g('wind_wave_period',N) or 0)
        HN=g('wave_height',N)
        if HN: third.append((n[2][0]**2/HN**2, math.sqrt(sum(x[0]**2 for x in n)+w[0]**2)/HN, n[1][0]**2/HN**2,k))
        te=g('wave_period','ecmwf_wam')
        if not te or not HN: continue
        s1,s2,ww=[(g(a+'_height') or 0,g(a+'_period') or 0) for a in ('swell_wave','secondary_swell_wave','wind_wave')]
        pk=[p for p in (g('swell_wave_peak_period','gwam'),n[0][1],g('wave_peak_period','ecmwf_wam')) if p]
        peak=max(1.05,min(1.5,st.median(pk)/s1[1])) if s1[1] and pk else 1.31
        E=s1[0]**2+s2[0]**2+ww[0]**2
        now=(s1[0]**2*s1[1]*peak+s2[0]**2*s2[1]*1.1+ww[0]**2*ww[1]*1.15)/E
        al=(s1[0]**2*s1[1]+s2[0]**2*s2[1]+ww[0]**2*ww[1])*1.31/E
        no=(sum(x[0]**2*x[1] for x in n)+w[0]**2*w[1])/(sum(x[0]**2 for x in n)+w[0]**2)
        out.append((now/(1.1*te),al/(1.1*te),no/(1.1*te),1.31/1.19*g('wave_period')/(1.1*te),k,(s2[0]**2+ww[0]**2)/E))
q=lambda x:[round(sorted(x)[int(len(x)*a)],3) for a in (.1,.25,.5,.75,.9)]
def rep(o,t):
    print(t,'hours',len(o),'days',len({x[4] for x in o}))
    for j,nm in enumerate(('engine now','1.31 on every MF part','NOAA parts','MF total period')): print('  %-24s ratio %s  typical miss %.1f%%'%(nm,q([x[j] for x in o]),100*st.mean(abs(math.log(x[j])) for x in o)))
rep(out,'all'); rep([x for x in out if x[5]>.25],'mixed (>25% outside swell 1)')
print('third NOAA swell share of energy',q([t[0] for t in third]),'max %.2f'%max(t[0] for t in third),'hours with >5%%: %d of %d'%(sum(t[0]>.05 for t in third),len(third)),'closure',q([t[1] for t in third]))
print('second NOAA swell share >10%%: %d'%sum(t[2]>.1 for t in third))
