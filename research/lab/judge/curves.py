import subprocess,re,json
S='WORK'; N=S+'/next'; p=N+'/engine/model.py'; src=open(p).read()
line=re.search(r'^TOTAL = .*$',src,re.M).group(0)
C={'now':line,
 'gentle':'TOTAL = [(.05, 0), (.5, .2), (.75, .4), (.88, .7), (.97, 1)]',
 'risk':'TOTAL = [(.05, 0), (.5, .4), (.75, .65), (.88, .85), (.97, 1)]',
 'full risk':'TOTAL = [(0, 0), (1, 1)]'}
for n,l in C.items():
    open(p,'w').write(src.replace(line,l))
    j=subprocess.run(['python3',S+'/hidden/judge.py',N],capture_output=True,text=True).stdout
    b=json.loads(subprocess.run(['python3','engine/bench.py','2012-01-01','2025-06-30'],cwd=N,capture_output=True,text=True).stdout)
    print(f"{n:<10} hidden {re.search(r'rank.*',j).group(0)} | open rank {b['rank']} top5 {b['top5']} missed {b['missed']}",flush=True)
open(p,'w').write(src)
