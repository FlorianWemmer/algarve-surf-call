from fair import *
R=[r for r in rows if r['src']=='rep']; reg={s['id']:s['region'] for s in S.values()}
print('by region/label mean face, risk'); 
for g in('west','sagres','south'):
    for l in(2,1,0):
        q=[r for r in R if reg[r['spot']]==g and r['label']==l]; 
        if q: print(g,l,len(q),'said',round(np.mean([r['face'] for r in q]),2),'risk',round(np.mean([r['risk'] for r in q]),2),'seen',round(np.mean([r['seen'] for r in q if r['seen']]),2) if any(r['seen'] for r in q) else None)
def A(R,f,sel=lambda r:True,same=False):
    Q=[r for r in R if r['label']!=1 and sel(r)]; y=np.array([r['label']==2 for r in Q]); x=[f(r) for r in Q]; g=[r['spot'] for r in Q] if same else None
    if y.sum()<3 or (~y).sum()<3: return 'n/a'
    ci=boot([r['wk'] for r in Q],lambda ii:np.array([auc(y[ii],np.array(x)[ii],None,None if g is None else [g[i] for i in ii])]),300)
    return f"{auc(y,x,None,g):.2f} [{ci[0][0]:.2f},{ci[1][0]:.2f}] ({y.sum()}v{(~y).sum()})"
small=lambda r:-r['face']
sel={'all':lambda r:True,'diary-A only':lambda r:r['author']=='diary-A','others':lambda r:r['author']!='diary-A','timed':lambda r:r['timed'],'untimed':lambda r:not r['timed'],'west':lambda r:reg[r['spot']]=='west','sagres':lambda r:reg[r['spot']]=='sagres','south':lambda r:reg[r['spot']]=='south',
 'said>=1.2':lambda r:r['face']>=1.2,'said<1.2':lambda r:r['face']<1.2,'seen>=1.2':lambda r:(r['seen'] or 0)>=1.2,'seen<1.2':lambda r:0<(r['seen'] or 9)<1.2,'tonel':lambda r:r['spot']=='tonel','mareta':lambda r:r['spot']=='mareta'}
for k,s in sel.items(): print(f"{k:14} rule {A(R,lambda r:r['risk'],s):32} face {A(R,lambda r:r['face'],s):32} period {A(R,lambda r:r['period'],s)}")
print('seen size',A(R,lambda r:r['seen'],lambda r:bool(r['seen'])),'|seen-1.3| U',A(R,lambda r:abs(math.log(r['seen']/1.3)),lambda r:bool(r['seen'])), 'said U',A(R,lambda r:abs(math.log(max(.1,r['face'])/1.3))))
q=[r for r in R if r['label']==2 and r['seen']]; print('closing with seen<1:',sum(r['seen']<1 for r in q),'1-1.8',sum(1<=r['seen']<1.8 for r in q),'>=1.8',sum(r['seen']>=1.8 for r in q)); q=[r for r in R if r['label']==0 and r['seen']]; print('open seen<1',sum(r['seen']<1 for r in q),'1-1.8',sum(1<=r['seen']<1.8 for r in q),'>=1.8',sum(r['seen']>=1.8 for r in q))
sb=[r for r in R if r['label']==2 and any(w in r['text'] for w in('shore','close to','dump'))]; print('shore break in words',len(sb),[ (r['spot'],r['seen']) for r in sb])
