import subprocess,re,json,shutil,os
from concurrent.futures import ThreadPoolExecutor
S='WORK'; N=S+'/next'; T=S+'/hidden/tmp'
src=open(N+'/engine/model.py').read(); line=re.search(r'^TOTAL = .*$',src,re.M).group(0)
old={s['id']:s for s in json.load(open(S+'/hidden/spots_before.json'))}; cur=json.load(open(N+'/engine/spots.json'))
G='TOTAL = [(.05, 0), (.5, .2), (.75, .4), (.88, .7), (.97, 1)]'
def spots(use,rocha=None):
    L=json.loads(json.dumps(cur))
    for s in L:
        if s['id'] in('arrifana','amado','praia-da-rocha') and s['id'] not in use: s['closes']=old[s['id']]['closes']
        if s['id']=='praia-da-rocha' and rocha: s['closes']={**old[s['id']]['closes'],'tide':rocha}
    return L
V={'old limits':spots(()),'Arrifana cam':spots(('arrifana',)),'Arrifana+Amado cam':spots(('arrifana','amado')),'A+A, Rocha low tide':spots(('arrifana','amado'),[.65,1])}
jobs=[(f"{n} | {c}",L,l) for n,L in V.items() for c,l in (('now',line),('gentle',G))]
def go(j):
    n,L,l=j; w=T+'/'+re.sub(r'\W+','_',n); shutil.rmtree(w,ignore_errors=True); os.makedirs(w)
    for d in os.listdir(N):
        if d!='engine': os.symlink(N+'/'+d,w+'/'+d)
    shutil.copytree(N+'/engine',w+'/engine',ignore=shutil.ignore_patterns('__pycache__'))
    json.dump(L,open(w+'/engine/spots.json','w'),ensure_ascii=False); open(w+'/engine/model.py','w').write(src.replace(line,l))
    with ThreadPoolExecutor(2) as p:
        a=p.submit(subprocess.run,['python3',S+'/hidden/judge.py',w],capture_output=True,text=True); b=p.submit(subprocess.run,['python3','engine/bench.py','2012-01-01','2025-06-30'],cwd=w,capture_output=True,text=True)
        j=a.result().stdout; b=json.loads(b.result().stdout)
    return f"{n:<32} hidden {re.search(r'rank.*',j).group(0)} | open rank {b['rank']} top5 {b['top5']} missed {b['missed']}"
with ThreadPoolExecutor(4) as p:
    for r in p.map(go,jobs): print(r,flush=True)
