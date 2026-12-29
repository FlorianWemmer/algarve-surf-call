from lib import *
F=['risk','face','seen','tide','tide_m','trend','period','absang','cross','peel','crest','crestb','second','long','wind','onsh','side','ws','power','Lb','steep','along','out','mdir','ww']
sets={'cam all':[r for r in rows if r['src']=='cam'],'cam west':[r for r in rows if r['src']=='cam' and r['spot'] in('arrifana','amado')],'cam south':[r for r in rows if r['src']=='cam' and r['spot'] not in('arrifana','amado')],
 'rep':[r for r in rows if r['src']=='rep' and r['label']!=1],'rep since10/21':[r for r in rows if r['src']=='rep' and r['label']!=1 and r['date']>'2021-10'],'txt':[r for r in rows if r['src']=='txt' and r['label']!=1],'vid':[r for r in rows if r['src']=='vid'],'pho':[r for r in rows if r['src']=='pho']}
print(f"{'':10}"+''.join(f'{k:>16}' for k in sets)); print(f"{'n (yes)':10}"+''.join(f"{len(v):>9} ({sum(r['label']>=(2 if k!='vid' and k!='pho' else 1) for r in v):>3}) " for k,v in sets.items()))
for f in F:
    t=f'{f:10}'
    for k,v in sets.items():
        v=[r for r in v if r.get(f) is not None]; y=[r['label']>=(2 if k not in('vid','pho') else 1) for r in v]
        if len(v)<8 or not any(y): t+=f"{'':>16}"; continue
        w=wts(v); x=[r[f] for r in v]; t+=f"{auc(y,x,w):>8.2f}/{auc(y,x,w,[r['spot'] for r in v]):.2f}   "
    print(t)
