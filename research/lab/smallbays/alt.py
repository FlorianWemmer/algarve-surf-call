import sys; sys.path.insert(0,'WORK/smallbays/work')
from rules import *
N=pickle.load(open(B+'work/ev_new.pkl','rb')); assert len(N)==len(R) and all(a['date']==b['date'] and a['spot']==b['spot'] for a,b in zip(R,N)); nw={id(a):b['said'] for a,b in zip(R,N)}
G3=('beliche','zavial-beach','zavial-point','cabanas-velhas')
rows=[r for r in R if r['new'] and r['spot'] in G3 and r['kind'] in('film','guide','report')]; own=[r for r in R if r['spot'] in G3 and r['kind'] in('own-eye','own-video')]
def const(tr,per):                                              # one constant, or one per beach, pulled to none
    q=lambda v,to=0:(sum(v)+3*to)/(len(v)+3); a=q([gap(r) for r in tr]); b={s:q([gap(r) for r in tr if r['spot'].split('-')[0]==s],a) for s in('beliche','zavial','cabanas')}
    return (lambda r:b[r['spot'].split('-')[0]]) if per else (lambda r:a)
def loo(per,train):
    o={}
    for w in {r['week'] for r in rows}:
        f=const([r for r in rows if r['week']!=w and r['kind'] in train],per)
        for r in rows:
            if r['week']==w: o[id(r)]=f(r)
    return o
A={'one constant for the three, learned from other weeks':loo(0,('film','guide','report')),'a constant per beach, learned from other weeks':loo(1,('film','guide','report')),'one constant learned from other films only':loo(0,('film',)),'model on trial (SURF_SIZE=new; has seen these reports)':{id(r):math.log(max(.3,nw[id(r)])/max(.3,r['said'])) for r in rows},'always x1.35':{id(r):.3 for r in rows}}
sets=[('films',[r for r in rows if r['kind']=='film']),('guide and reports',[r for r in rows if r['kind']!='film']),('all',rows)]
print({n:(len(q),len({r['week'] for r in q}),'miss as is',round(st.mean(abs(gap(r)) for r in q),3)) for n,q in sets})
for n,p in A.items(): judge(n,lambda r:p[id(r)],sets)
f=const([r for r in rows if r['kind']=='film'],0); print('constant from films x%.2f, from everything x%.2f'%(math.exp(f(rows[0])),math.exp(const(rows,0)(rows[0]))))
for r in own: print(r['date'],r['spot'],r['kind'],'seen',r['seen'],'old',round(r['said'],2),'new',round(nw[id(r)],2),'old x films constant',round(r['said']*math.exp(f(r)),2))
