from lib import *
A=json.load(open(W+'repo/research/cam_archive.json'))
C=[r for r in rows if r['src']=='cam']
for r in C: r['br']=A[r['row']].get('breaking'); r['note']=A[r['row']]['note']; r['tl']=A[r['row']].get('tide_look')
print(collections.Counter((r['br'],r['label']) for r in C if r['reader']=='C'))
def tab(R,name):
    print(name,len(R))
    for lo,hi in((0,.5),(.5,.8),(.8,1.2),(1.2,1.6),(1.6,2.2),(2.2,3),(3,9)):
        q=[r for r in R if lo<=r['face']<hi]; s=[r for r in R if r['seen'] and lo<=r['seen']<hi]
        f=lambda q: f"{sum(r['label']==2 for r in q)}/{len(q)}"
        print(f"  {lo}-{hi}: ours total {f(q):>7} risk {np.mean([r['risk'] for r in q]) if q else 0:.2f} | seen {f(s):>7}")
W2=('arrifana','amado')
for s in ('arrifana','amado','mareta','martinhal','luz-beach','meia-praia','praia-da-rocha'): 
    R=[r for r in C if r['spot']==s]; tab(R,s); w=wts(R); y=[r['label']==2 for r in R]
    print('  auc ours',round(auc(y,[r['face'] for r in R],w),2),'seen',round(auc([r['label']==2 for r in R if r['seen']],[r['seen'] for r in R if r['seen']]),2),'risk',round(auc(y,[r['risk'] for r in R],w),2),'tide',round(auc(y,[r['tide'] for r in R],w),2),'days',len({r['date'] for r in R}))
    for rd in 'ABC':
        q=[r for r in R if r['reader']==rd]
        if q: print('   reader',rd,'total',sum(r['label']==2 for r in q),'of',len(q),'seen auc',round(auc([r['label']==2 for r in q if r['seen']],[r['seen'] for r in q if r['seen']]),2))
print('own proper surf zone only (reader C):')
R=[r for r in C if r['reader']=='C' and r['br'] and 'proper' in r['br']]; tab(R,'C proper')
R=[r for r in C if r['reader']=='C' and r['br'] and 'proper' not in r['br']]; tab(R,'C other')
