import json,os,sys,datetime as D,math; B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MS=['meteofrance_wave','ewam','gwam','ncep_gfswave016','ecmwf_wam']; N={'2342':'Golfo de Cadiz','2248':'Cabo Silleiro','2246':'Villano-Sisargas','2442':'Gran Canaria'}
f=lambda x:'  - ' if x is None else f'{x:4.1f}'
for c in N:
    r=json.load(open(f'{B}/live/{c}.json')); rows=r[1] if len(r)>1 else []; O={}
    for x in rows:
        t=D.datetime.fromtimestamp(x[0],D.timezone.utc).strftime('%Y-%m-%dT%H:00'); O[t]=[(v[0] if v and v[1] in(1,2) else None) for v in x[1:]]
    h=json.load(open(f'{B}/live/om_{c}.json'))['hourly']; [h.setdefault(f'wave_height{l}_{m}',[None]*len(h['time'])) for m in MS for l in ('','_previous_day1','_previous_day2','_previous_day3')]; ix={t:i for i,t in enumerate(h['time'])}
    print(f'\n== {c} {N[c]}: {len(O)} rows',(min(O),max(O)) if O else '', 'QC flags',sorted({v[1] for x in rows for v in x[1:] if v}))
    if not O: continue
    for t in sorted(O):
        if int(t[11:13])%6==0 and t>='2026-12-26': i=ix[t]; print(t[5:13],'buoy',*map(f,O[t]),'| Hs',*[f(h['wave_height_'+m][i]) for m in MS],'| Tp gfs/ec',f(h['wave_period_ncep_gfswave016'][i]),f(h['wave_peak_period_ecmwf_wam'][i]))
    for a,b in (('2026-12-26','2026-12-27'),('2026-12-27','2026-12-28'),('2026-12-28','2026-12-29')):
        T=[t for t in O if a<=t<b and O[t][0]]
        if not T: continue
        s=sum(O[t][0] for t in T); out={}
        for m in MS:
            for l in ('','_previous_day1','_previous_day2','_previous_day3'):
                v=[(O[t][0],h[f'wave_height{l}_{m}'][ix[t]]) for t in T if h[f'wave_height{l}_{m}'][ix[t]] is not None]
                if v: out.setdefault(m,[]).append(round(sum(p for p,_ in v)/sum(q for _,q in v),2))
        print('  ',a[5:],'n',len(T),'mean Hs',round(s/len(T),2),'max',max(O[t][0] for t in T),'buoy/model at lead 0,1,2,3:',out)
