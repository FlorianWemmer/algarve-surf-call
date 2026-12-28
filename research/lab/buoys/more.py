import sys,os,math,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from data import *; from analyze import st,boot,dbin,win
O={}
BU={s:buoy(s)[0] for s in SITES}; MO={s:models(s) for s in SITES}
rat=lambda p:sum(a for a,_ in p)/sum(b for _,b in p)
med=lambda v:sorted(v)[len(v)//2]
print('== SHADOW: Faro coast / Sines coast height, by offshore (Sines) direction; easterly/local sea at Faro excluded (buoy peak dir 200-300)')
D=[('240-270',240,270),('270-285',270,285),('285-300',285,300),('300-315',300,315),('315-345',315,345)]
ref=MO['sines_coast']['meteofrance_wave']
O['shadow']={}
for pn,pa,pb in (('all',0,99),('tp<12',0,12),('tp>=12',12,99)):
    for n,a,b in D:
        T=[t for t in BU['faro_coast'] if win(t) and t in BU['sines_coast'] and t in ref and a<=ref[t][1]<b and BU['faro_coast'][t]['pdir'] and 200<=BU['faro_coast'][t]['pdir']<=300 and BU['sines_coast'][t]['tp'] and pa<=BU['sines_coast'][t]['tp']<pb and BU['sines_coast'][t]['hs']>=1]
        if len(T)<60: continue
        r={'n':len(T),'buoy':round(rat([(BU['faro_coast'][t]['hs'],BU['sines_coast'][t]['hs']) for t in T]),2)}
        for m in MODELS:
            A,B_=MO['faro_coast'].get(m,{}),MO['sines_coast'].get(m,{}); p=[(A[t][0],B_[t][0]) for t in T if t in A and t in B_]
            if len(p)>=60: r[m]=round(rat(p),2)
        k=[(BU['faro_coast'][t]['hs'],MO['faro_coast'][m2][t][0]) for m2 in ('meteofrance_wave',) for t in T]
        r['mf_buoy_over_model']=round(rat(k),2); r['ewam_buoy_over_model']=round(rat([(BU['faro_coast'][t]['hs'],MO['faro_coast']['ewam'][t][0]) for t in T]),2)
        O['shadow'].setdefault(pn,{})[n]=r; print(pn,n,r)
print('== PEAK PERIOD: buoy Tp vs model peak (GFS wave_period=PERPW, ECMWF/ERA5 pp1d)')
O['tp']={}
for s in SITES:
    for m,i in (('ncep_gfswave016',2),('ecmwf_wam025',3),('ecmwf_wam',3),('era5_ocean',3)):
        d=MO[s].get(m,{}); p=[(BU[s][t]['tp'],d[t][i]) for t in BU[s] if win(t) and t in d and d[t][i] and BU[s][t]['tp']]
        q=st(p)
        if q:
            e=[y-x for x,y in p]; q['median_err']=round(med(e),2); q['within2s']=round(sum(abs(x)<=2 for x in e)/len(e),2)
            for a,b in ((8,11),(11,14),(14,17),(17,25)):
                z=[y-x for x,y in p if a<=y<b]
                if len(z)>80: q[f'mederr_model{a}-{b}s']=round(med(z),2)
            O['tp'].setdefault(s,{})[m]=q; print(s,m,q)
print('== MEAN period to peak: buoy Tp / model energy period, and buoy Tm02 / model')
O['te']={}
for s in SITES:
    for m in ('meteofrance_wave','ewam','gwam','ecmwf_wam','ecmwf_wam025'):
        d=MO[s].get(m,{}); p=[(BU[s][t]['tp'],d[t][2],BU[s][t]['tm02'],d[t][4]) for t in BU[s] if win(t) and t in d and d[t][2] and BU[s][t]['tp'] and BU[s][t]['tm02']]
        if len(p)<300: continue
        q={'n':len(p),'Tp_over_model_mean':round(rat([(a,b) for a,b,_,_ in p]),2),'Tm02_over_model_mean':round(rat([(c,b) for _,b,c,_ in p]),2)}
        z=[(a,x) for a,_,_,x in p if x]
        if len(z)>300: q['Tp_over_model_swell1']=round(rat(z),2)
        k=q['Tp_over_model_mean']; q['rmse_Tp_from_mean']=round(math.sqrt(sum((a-k*b)**2 for a,b,_,_ in p)/len(p)),2)
        O['te'].setdefault(s,{})[m]=q; print(s,m,q)
print('== DIRECTION: model minus buoy, degrees (winter, Hs>=1)')
O['dir']={}
for s in SITES:
    for m in MODELS:
        for key in ('mdir','pdir'):
            d=MO[s].get(m,{}); e=[((d[t][1]-BU[s][t][key]+180)%360)-180 for t in BU[s] if win(t) and t in d and d[t][1] is not None and BU[s][t].get(key) is not None and BU[s][t]['hs']>=1 and (key!='pdir' or 0<=BU[s][t][key]<=360)]
            if len(e)<300: continue
            c=med(e); r=dict(n=len(e),median=round(c,1),mad=round(med([abs(x-c) for x in e]),1)); O['dir'].setdefault(s,{}).setdefault(m,{})[key]=r
    print(s,{m:{k:(v['median'],v['mad']) for k,v in x.items()} for m,x in O['dir'].get(s,{}).items()})
print('== HMAX/HS at buoys, winter')
O['hmax']={}
for s in SITES:
    e=[r['hmax']/r['hs'] for t,r in BU[s].items() if win(t) and r.get('hmax') and r['hs']>=1 and r['hmax']<3*r['hs']]
    e.sort(); O['hmax'][s]={'n':len(e),'median':round(med(e),2),'p90':round(e[int(.9*len(e))],2)}; print(s,O['hmax'][s])
print('== LEAD TIME')
O['lead']={}
for s in ('sines_coast','faro_off'):
    h=json.load(open(f'{B}/om/lead_{s}.json'))['hourly']
    for m in ('meteofrance_wave','ewam','ncep_gfswave016','ecmwf_wam025'):
        for l in ('','_previous_day1','_previous_day2','_previous_day3','_previous_day5','_previous_day7'):
            v=h.get(f'wave_height{l}_{m}'); 
            q=st([(BU[s][t]['hs'],x) for t,x in zip(h['time'],v) if x is not None and t in BU[s] and win(t) and (BU[s][t]['hs'])])
            if q: O['lead'].setdefault(s,{}).setdefault(m,{})[l[-1:] or '0']=q
    for m,x in O['lead'][s].items(): print(s,m,{k:(v['n'],v['ratio'],v['rmse'],v['si']) for k,v in x.items()})
print('== OUT OF SAMPLE: factor from winters before Oct 2025, tested on Nov 2025-Mar 2026')
O['oos']={}
for s in SITES:
    for m in MODELS:
        d=MO[s].get(m,{}); tr=[(BU[s][t]['hs'],d[t][0]) for t in BU[s] if win(t) and t in d and t<'2025-10']; te=[(BU[s][t]['hs'],d[t][0]) for t in BU[s] if win(t) and t in d and '2025-11'<=t<'2026-04']
        if len(tr)<700 or len(te)<300: continue
        k=rat(tr); a,b=st(te),st([(o,k*x) for o,x in te]); O['oos'].setdefault(s,{})[m]=dict(factor=round(k,3),n=a['n'],rmse_raw=a['rmse'],rmse_corr=b['rmse'],ratio_test=a['ratio']); print(s,m,O['oos'][s][m])
print('== BLENDS winter (all hours where members exist)')
O['blend']={}
for s in SITES:
    for name,ms in (('mf+ec025',('meteofrance_wave','ecmwf_wam025')),('mf+ewam',('meteofrance_wave','ewam')),('mf+ecwam',('meteofrance_wave','ecmwf_wam')),('mf+ewam+ecwam',('meteofrance_wave','ewam','ecmwf_wam')),('mf+ewam+ecwam+gfs',('meteofrance_wave','ewam','ecmwf_wam','ncep_gfswave016'))):
        ds=[MO[s].get(m,{}) for m in ms]; T=[t for t in BU[s] if t>='2025-11' and win(t) and all(t in d for d in ds)]
        q=st([(BU[s][t]['hs'],sum(d[t][0] for d in ds)/len(ds)) for t in T])
        if q: O['blend'].setdefault(s,{})[name]=q; print(s,name,q['n'],q['ratio'],'rmse',q['rmse'],'SI',q['si'],{m:st([(BU[s][t]['hs'],MO[s][m][t][0]) for t in T])['rmse'] for m in ms})
json.dump(O,open(f'{B}/res_more.json','w'))
