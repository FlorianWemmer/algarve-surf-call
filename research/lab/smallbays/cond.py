import json,sys
raw=json.load(open('data/raw/latest.json'))
print(raw.keys(), raw.get('fetched'), raw.get('stale'))
c0=raw['waves']['SW']; print([k for k in c0 if k!='time'])
T=c0['time']
for day in ('2026-12-26','2026-12-27','2026-12-28','2026-12-29','2026-12-30'):
  for h in ('09','15'):
    t=f'{day}T{h}:00'
    if t not in T: continue
    i=T.index(t); print('\n##',t)
    for cell in ('W3','SW','S1','S2','S3','S5'):
      c=raw['waves'][cell]; g=lambda n:(c.get(n) or [None]*(i+1))[i]
      for m in ('meteofrance_wave','ewam','gwam','ncep_gfswave016','ecmwf_wam'):
        tot=[g(f'wave_{q}_{m}') for q in('height','period','peak_period','direction')]
        if tot[0] is None: continue
        parts=[(p[:4],[g(f'{p}_{q}_{m}') for q in('height','period','direction')]) for p in('swell_wave','secondary_swell_wave','tertiary_swell_wave','wind_wave')]
        print(f'{cell:3} {m[:9]:9}',tot,' '.join(f'{a}:{b}' for a,b in parts if b[0]))
