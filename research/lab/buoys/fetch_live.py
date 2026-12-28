import json,os,time,urllib.request,urllib.parse
P={'2342':(36.49,-6.96),'2248':(42.12,-9.43),'2246':(43.5,-9.21),'2442':(28.2,-15.8),'sines':(37.92111,-8.92889),'cape':(37.05,-9.1)}
V='wave_height,wave_direction,wave_period,wave_peak_period,wave_height_previous_day1,wave_height_previous_day2,wave_height_previous_day3'
M='meteofrance_wave,ewam,gwam,ncep_gfswave016,ecmwf_wam'
def get(p,q):
    u='https://marine-api.open-meteo.com/v1/marine?'+urllib.parse.urlencode(q,safe=','); b=urllib.request.urlopen(u,timeout=60).read(); open(p,'wb').write(b); print(p,len(b)); time.sleep(3)
for k,(a,o) in P.items(): get(f'live/om_{k}.json',dict(latitude=a,longitude=o,hourly=V,models=M,start_date='2026-12-25',end_date='2026-12-29'))
for a,b in (('2025-02-02','2025-12-31'),('2026-01-01','2026-11-30')):
    get(f'om/cadiz_{a}.json',dict(latitude=36.49,longitude=-6.96,hourly='wave_height,wave_direction,wave_period',models='meteofrance_wave,ncep_gfswave016,ecmwf_wam,ewam',start_date=a,end_date=b))
