import sys; sys.path.insert(0,'out'); sys.path.insert(0,'engine')
import variants as v, model, statistics as st
H={'2012-2019':('2012-01-01','2019-12-31'),'2020-mid 2025':('2020-01-01','2025-06-30'),'all':('2012-01-01','2025-06-30')}
def line(n):
    out=[]
    for k,f in H.items():
        c=v.choices(*f); out.append(f"{k} n{len(c)}: rank {st.mean(x[0] for x in c):.3f} top5 {sum(x[0]<=4/25 for x in c)/len(c):.3f} missed {sum(x[1]<2 for x in c)}")
    print(n,' | '.join(out))
model.VARIANT='old'; line('old        ')
for var in('A','D'):
    model.VARIANT=var
    for k in(1,.8,.6,.5,.4):
        model.CLOSING.update(advanced=k,expert=k); line(f'{var} k={k:<4}')
model.CLOSING.update(advanced=0,expert=0); model.VARIANT='A'; line('A k=0 (no cap, no shape)')
