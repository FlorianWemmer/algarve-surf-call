import json,os,sys,time,urllib.request,urllib.parse
S={'sines_off':(37.675,-9.725,['2022-06-01/2022-12-31','2023-01-01/2023-12-31','2024-01-01/2024-12-31','2025-01-01/2025-11-28']),
   'faro_off':(36.3983,-8.0683,['2021-10-01/2021-12-31','2022-06-01/2022-12-31','2023-01-01/2023-12-31','2024-01-01/2024-12-31','2025-01-01/2025-12-31','2026-01-01/2026-04-30']),
   'sines_coast':(37.92111,-8.92889,['2025-02-02/2025-12-31','2026-01-01/2026-12-28']),
   'faro_coast':(36.90472,-7.89833,['2025-02-16/2025-12-31','2026-01-01/2026-12-28'])}
M='meteofrance_wave,ewam,gwam,ncep_gfswave016,ecmwf_wam025,ecmwf_wam,era5_ocean'
V='wave_height,wave_direction,wave_period,wave_peak_period,swell_wave_period'
def get(name,q):
    p='om/%s.json'%name
    if os.path.exists(p): return
    u='https://marine-api.open-meteo.com/v1/marine?'+urllib.parse.urlencode(q,safe=',')
    for k in range(2):
        try:
            b=urllib.request.urlopen(u,timeout=60).read(); json.loads(b); open(p,'wb').write(b); print(name,len(b),flush=True); break
        except Exception as e: print(name,e,getattr(e,'read',lambda:b'')()[:200],flush=True); time.sleep(20)
    time.sleep(6)
for s,(la,lo,ps) in S.items():
    for r in ps:
        a,b=r.split('/'); get('%s_%s'%(s,a),dict(latitude=la,longitude=lo,hourly=V,models=M,start_date=a,end_date=b))
# what was forecast 1,3,5,7 days ahead, last winter + this autumn
L=','.join('wave_height_previous_day%d'%d for d in (1,2,3,5,7))
for s in ('sines_coast','faro_off'):
    la,lo,_=S[s]
    e='2026-11-30' if s=='sines_coast' else '2026-04-30'
    get('lead_%s'%s,dict(latitude=la,longitude=lo,hourly='wave_height,'+L,models='meteofrance_wave,ewam,ncep_gfswave016,ecmwf_wam025',start_date='2025-10-01',end_date=e))
