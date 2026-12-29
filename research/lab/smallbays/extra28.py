import sys; sys.path.insert(0,'WORK/smallbays/work')
from lib import *
raw=model.load(W+'/data/raw/latest.json'); off=model.prepare(raw); T=raw['waves']['SW']['time']; i=T.index('2026-12-28T15:00')
tr,_=model.trains(raw['waves']['SW'],i,off['SW'][i]); H=off['SW'][i]['hs']; print('trains',[(round(a,2),round(b,1),round(c)) for a,b,c in tr],'H',round(H,2))
for s,seen in(('zavial-beach',2.9),('cabanas-velhas',1.5),('beliche',1.5),('mareta',.55),('tonel',2.3)):
    need=((seen/K[s]['factor'])/(.39*9.81**.2))**1.25/math.sqrt(tr[0][1]); now=[round(share(s,d,13.7),2) for d in range(200,341,20)]; ns=[round(sim(s,d,13.7),2) for d in range(200,341,20)]
    print(f"{s:15} needs share {need/H:.2f} with its factor, {((seen)/(.39*9.81**.2))**1.25/math.sqrt(tr[0][1])/H:.2f} without | engine by direction 200..340 {now} | simulation {ns} | biggest the engine can say at any direction {max(size(s,[(H,13.7,d)]) for d in range(200,360,5)):.2f}")
print('\na second, hidden swell: height needed for Zavial 2.9 and what it does elsewhere')
for d2 in(180,200,220,240,260,280):
    for t2 in(12,16):
        for h2 in [x/10 for x in range(1,60)]:
            q=lambda s:(size(s,tr+[(h2,t2,d2)]))
            if q('zavial-beach')>=2.9: print(d2,t2,'s: needs',h2,'m; then',{s:round(q(s),2) for s in('zavial-beach','cabanas-velhas','beliche','mareta','tonel','luz-beach','meia-praia','praia-da-rocha')}); break
        else: print(d2,t2,'never')
print('\nMeteo-France cells taken at face value, no shelter, no factor, at 15:00: height -> face')
for c in('SW','S1','S2','S3','S4','S6'):
    h,t,d=(raw['waves'][c][n+'_meteofrance_wave'][i] for n in('wave_height','wave_period','wave_direction')); print(c,h,t,d,'face',round(model.face_height(h,t*1.31/1.19),2))
