# how much each step moves the face, over every stored day with NOAA partitions, all 26 spots, 08-18h, faces over 0.4 m
import sys,os,json,gzip,math,statistics as st
from pathlib import Path
R=Path(__file__).resolve().parent.parent; sys.path[:0]=[str(R/'lab'),str(R/'engine')]; os.environ["SURF_DEFAULT_TASTE"]="1"
import backtest,model
days=sorted(json.loads(gzip.open(R/'data/backtest_partitions.json.gz','rt').read()))
D=backtest.stored(); base='close,peak,period'
def go(step): model.STEP=set(step.split(',')); return {d:model.run(D[d]) for d in days}
A=go('none'); B=go(base)
def cmp(X,Y,t):
    ch=[(Y[d]['hours'][s][i]['raw_face']/X[d]['hours'][s][i]['raw_face']-1,Y[d]['hours'][s][i]['raw_face']-X[d]['hours'][s][i]['raw_face'],max(Y[d]['hours'][s][i]['fit'][l] for l in('advanced','expert'))-max(X[d]['hours'][s][i]['fit'][l] for l in('advanced','expert')),d,s,i) for d in days for s in X[d]['hours'] for i in range(8,19) if X[d]['hours'][s][i]['raw_face']>.4]
    r=sorted(c[0] for c in ch); q=lambda p:100*r[int(len(r)*p)]
    w=max(ch,key=lambda c:abs(c[1]))
    print('%-34s n%d  face change %%: p5 %+.1f  median %+.1f  p95 %+.1f | over 5%%: %.0f%% of hours | score change over 1: %.0f%% | biggest %+.2f m %s %s %dh'%(t,len(ch),q(.05),q(.5),q(.95),100*sum(abs(x)>.05 for x in r)/len(r),100*sum(abs(c[2])>1 for c in ch)/len(ch),w[1],w[3],w[4],w[5]))
print(len(days),'days'); cmp(A,B,'adopted against before')
for s,t in ((base+',split','+ NOAA split'),(base+',flux','+ short-sea cut per train'),(base+',rss','+ root sum of squares'),(base+',width','+ spectral width')): cmp(B,go(s),t)
