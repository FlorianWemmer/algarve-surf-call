import sys; sys.path.insert(0,'WORK/smallbays/work')
from lib import *
raw=model.load(W+'/data/raw/latest.json'); off=model.prepare(raw); T=raw['waves']['SW']['time']
OBS=[('27',[('mareta',12,.5),('tonel',13,2.8),('beliche',16,1.5)]),('28',[('mareta',11,.55),('beliche',13,1.5),('tonel',13,2.3),('arrifana',15,1.9),('cabanas-velhas',15,1.5),('zavial-beach',15,2.9),('beliche',17,1.5)]),('29',[('amado',8,2.35),('arrifana',8,1.8),('mareta',8,.4),('luz-beach',8,.6),('meia-praia',8,.7)])]
def said(s,i,mod='mf',**k):
    west=K[s]['region']=='west'; c=raw['waves'][K[s]['cell'] if west else 'SW']; o=off['W3' if west else 'SW'][i]
    tr,_=model.trains(c,i,o)
    if mod=='gfs':
        g=lambda n:(c.get(n+'_ncep_gfswave016') or [None]*999)[i]
        q=[(g(p+'_height'),g(p+'_period'),g(p+'_direction')) for p in model.PARTS]; q=[(a,b,d) for a,b,d in q if a and b and d is not None]; m=math.sqrt(sum(a*a for a,_,_ in q)); tr=[(a*o['hs']/m,b,d) for a,b,d in q]
    if mod=='ew':
        g=lambda n:(c.get(n+'_ewam') or [None]*999)[i]
        q=[(g(p+'_height'),(g(p+'_period') or 0)*1.18,g(p+'_direction')) for p in model.PARTS]; q=[(a,b,d) for a,b,d in q if a and b>2 and d is not None]; m=math.sqrt(sum(a*a for a,_,_ in q)); tr=[(a*o['hs']/m,b,d) for a,b,d in q]
    return size(s,tr,**k)
idx=lambda day,h:T.index(f'2026-12-{day}T{h:02d}:00')
def table(**k): return [(d,s,h,seen,said(s,idx(d,h),**k)) for d,v in OBS for s,h,seen in v]
print('seen, then said by variant');rows=[('MF',{}),('GFS parts',dict(mod='gfs')),('EWAM parts',dict(mod='ew')),('turn -10',dict(turn=-10)),('turn -20',dict(turn=-20)),('wide 15',dict(wide=15)),('wide 25',dict(wide=25)),('-10 wide 20',dict(turn=-10,wide=20)),('sim',dict(table='sim'))]
for j,(d,s,h,seen,_) in enumerate(table()): print(d,f'{s:15}{h:3} seen {seen:.2f} |',' '.join(f'{n} {table(**k)[j][4]:.2f}' for n,k in rows))
print('\nbest turn, spread, height for one day; rms of log misses (weights equal), and what is left at the bays')
for d in('28','all'):
    for tab in('blend','sim'):
        best=[]
        for turn in range(-50,31,5):
            for wide in(0,10,15,20,25,30,40):
                v=[(s,math.log(seen/said(s,idx(q,h),turn=turn,wide=wide,table=tab))) for q,w in OBS if d in(q,'all') for s,h,seen in w]
                a=st.mean(x for _,x in v); best.append((math.sqrt(st.mean((x-a)**2 for _,x in v)),turn,wide,round(math.exp(a),2),[(s[:7],round(x-a,2)) for s,x in v])); 
                if (turn,wide)==(0,0): zero=best[-1]
        best.sort(); print(d,tab,'\n  as is ',zero,'\n  best  ',best[0],'\n  within turn +-10, wide<=15:',min(b for b in best if abs(b[1])<=10 and b[2]<=15))
