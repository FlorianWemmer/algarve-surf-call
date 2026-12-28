import csv,glob,json,math,os
B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITES={'sines_off':'6201081','faro_off':'6200200','sines_coast':'Sines-coast-buoy','faro_coast':'Faro-coast-buoy'}
MODELS=['meteofrance_wave','ewam','gwam','ncep_gfswave016','ecmwf_wam025','ecmwf_wam','era5_ocean']
def buoy(site):
    R={}
    for r in csv.DictReader(open(f'{B}/csv/{SITES[site]}.csv')):
        R[r['time']]={k:(float(v) if v else None) for k,v in r.items() if k!='time'}
    ks=sorted(R)
    if site.endswith('coast'):            # deployment day, sensor still settling
        d=ks[0][:10]; ks=[k for k in ks if k[:10]>d]
    out={}; drop=0
    for i,k in enumerate(ks):             # spike check against the neighbours
        w=sorted(R[j]['hs'] for j in ks[max(0,i-3):i+4]); m=w[len(w)//2]; h=R[k]['hs']
        if abs(h-m)>max(1.0,0.4*m): drop+=1; continue
        r=R[k]
        if r['tp'] and not 2<=r['tp']<=25: r['tp']=None
        out[k]=r
    return out,drop
def models(site):
    out={}
    for f in sorted(glob.glob(f'{B}/om/{site}_*.json')):
        h=json.load(open(f))['hourly']
        for m in MODELS:
            d=out.setdefault(m,{}); g=lambda v:h.get(f'{v}_{m}') or [None]*len(h['time'])
            for t,a,b,c,e,s in zip(h['time'],g('wave_height'),g('wave_direction'),g('wave_period'),g('wave_peak_period'),g('swell_wave_period')):
                if a is not None: d[t]=(a,b,c,e,s)
    return out
