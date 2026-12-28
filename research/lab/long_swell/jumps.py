import sys,os,json; from pathlib import Path
R=Path(__file__).resolve().parent.parent; sys.path[:0]=[str(R/'lab'),str(R/'engine')]; os.environ["SURF_DEFAULT_TASTE"]="1"
import backtest,model
D=backtest.stored(); spots={s['id']:s for s in model.load_spots()}; views=json.load(open(R/'data/geo/exposure.json'))
f=lambda t:[tuple(round(a,1) for a in x) for x in t]
for d,s,i in (('2024-11-14','tonel',10),('2024-11-14','tonel',12),('2024-11-14','tonel',15),('2026-03-01','zavial-beach',14),('2026-03-01','zavial-beach',16)):
    raw=D[d]; off=model.prepare(raw); c=raw['waves']['SW']; g=lambda k,m='meteofrance_wave':(c.get(f'{k}_{m}') or [None]*24)[i]
    print(d,s,i,'MF total',g('wave_height'),g('wave_period'),g('wave_direction'),'EWAM',g('wave_height','ewam'),g('wave_period','ewam'),g('wave_direction','ewam'),'NOAA',g('wave_height',model.NOAA),f([x if x[2] is not None else [0,0,0] for x in model.parts(c,i,model.NOAA)]))
    for st in ('none','close,peak,period','close,peak,period,split'):
        model.STEP=set(st.split(',')); print('   %-24s'%st,f(model.trains(c,i,off['SW'][i])[0]),'reach',f(model.arriving(spots[s],raw,off,views[s],i)[0]))
raw=model.load(); P=json.load(open(R/'data/raw/latest_partitions.json'))
c=raw['waves']['SW']; p=P['SW']
print('live SW, NOAA parts incl. third')
for i,t in enumerate(c['time']):
    if t[:10]>='2027-01-06' and t[11:13] in('09','15'):
        n=[(p[f'{a}_{b}_ncep_gfswave016'][i]) for a in('swell_wave','secondary_swell_wave','tertiary_swell_wave','wind_wave') for b in('height','period','direction')]
        print(t,'tot',p['wave_height_ncep_gfswave016'][i],n,'MF',c['wave_height_meteofrance_wave'][i])
