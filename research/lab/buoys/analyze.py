import sys,os,math,random,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from data import *
def st(p):
    """p: [(obs,model)]"""
    n=len(p)
    if n<100: return None
    o=sum(a for a,_ in p)/n; m=sum(b for _,b in p)/n; b=m-o
    sd=math.sqrt(sum((y-x-b)**2 for x,y in p)/n); so=math.sqrt(sum((x-o)**2 for x,_ in p)/n); sm=math.sqrt(sum((y-m)**2 for _,y in p)/n)
    r=sum((x-o)*(y-m) for x,y in p)/n/so/sm if so and sm else 0
    return dict(n=n,obs=round(o,2),mod=round(m,2),ratio=round(o/m,3),bias=round(b,2),rmse=round(math.hypot(sd,b),2),si=round(sd/o,3),r=round(r,3))
def boot(rows,k=300):
    """90% interval of obs/model, resampling 5-day blocks"""
    B={}
    for t,o,m in rows:
        d=(int(t[:4])*372+int(t[5:7])*31+int(t[8:10]))//5; x=B.setdefault(d,[0,0]); x[0]+=o; x[1]+=m
    v=list(B.values()); random.seed(1); q=[]
    for _ in range(k):
        s=random.choices(v,k=len(v)); q.append(sum(a for a,_ in s)/sum(b for _,b in s))
    q.sort(); return [round(q[int(k*.05)],3),round(q[int(k*.95)],3)]
DIR=[('SE',90,180),('SW',180,255),('W',255,300),('NW',300,345),('N',345,390)]
def dbin(d):
    if d is None: return None
    for n,a,b in DIR:
        if a<=d<b or a<=d+360<b: return n
HB=[(0,1),(1,2),(2,3),(3,4),(4,6),(6,99)]; PB=[(0,8),(8,10),(10,12),(12,14),(14,16),(16,30)]
win=lambda t:t[5:7] in('11','12','01','02','03')
if __name__=='__main__':
    res={}
    for s in SITES:
        b,drop=buoy(s); M=models(s); print(f'\n##### {s}  buoy hours {len(b)}, spikes dropped {drop}')
        for m in MODELS:
            j=[(t,b[t],M[m][t]) for t in sorted(b) if t in M[m]]
            if len(j)<500: continue
            R=res.setdefault(s,{}).setdefault(m,{})
            hs=lambda f:[(t,o['hs'],x[0]) for t,o,x in j if f(t,o,x)]
            two=lambda r:[(a,c) for _,a,c in r]
            R['period']=[j[0][0][:10],j[-1][0][:10]]
            R['all']=st(two(hs(lambda *a:1))); R['all']['ci90']=boot(hs(lambda *a:1))
            w=hs(lambda t,o,x:win(t)); R['winter']=st(two(w)); 
            if R['winter']: R['winter']['ci90']=boot(w)
            R['summer']=st(two(hs(lambda t,o,x:not win(t))))
            R['trip']=st(two(hs(lambda t,o,x:'12-15'<=t[5:10] or t[5:10]<='01-20')))
            R['lastwinter']=st(two(hs(lambda t,o,x:'2025-11'<=t<'2026-04')))
            R['dir']={n:st(two(hs(lambda t,o,x:win(t) and dbin(x[1])==n))) for n,_,_ in DIR}
            R['hsbin']={f'{a}-{c}':st(two(hs(lambda t,o,x:win(t) and a<=x[0]<c))) for a,c in HB}
            R['tpbin']={f'{a}-{c}':st(two(hs(lambda t,o,x:win(t) and o['tp'] and a<=o['tp']<c))) for a,c in PB}
            f=lambda k:'-' if k is None else f"{k['ratio']:.2f}({k['n']})"
            a=R['all'];print(f"{m:17s} n{a['n']:6d} obs{a['obs']:5.2f} mod{a['mod']:5.2f} buoy/model {a['ratio']:.3f} {a['ci90']} rmse {a['rmse']} SI {a['si']} r {a['r']}")
            w=R['winter']; print('   winter',w and (w['n'],w['ratio'],w['ci90'],'bias',w['bias'],'rmse',w['rmse'],'SI',w['si']),'| summer',f(R['summer']),'| trip dates',f(R['trip']),'| winter25/26',f(R['lastwinter']))
            for k in('dir','hsbin','tpbin'): print('   ',k,' '.join(f'{n}:{f(v)}' for n,v in R[k].items() if v))
    json.dump(res,open(f'{B}/res_hs.json','w'))
