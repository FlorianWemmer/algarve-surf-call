import sys; sys.path.insert(0,'out'); sys.path.insert(0,'engine')
import variants as v, model, statistics as st
H={'2012-2019':('2012-01-01','2019-12-31'),'2020-mid 2025':('2020-01-01','2025-06-30'),'all':('2012-01-01','2025-06-30')}
def line(n):
    print(f'{n:24}',' | '.join(f"{k}: rank {st.mean(x[0] for x in c):.4f} top5 {sum(x[0]<=4/25 for x in c)/len(c):.3f} missed {sum(x[1]<2 for x in c)}" for k,f in H.items() for c in [v.choices(*f)]))
full=dict(model.CLOSING); model.CLOSING.update(beginner=0,advanced=0,expert=0); line('shape off (= old)'); model.CLOSING.update(full); line('full')
c=model.crest; model.crest=lambda p,f:c([(1,12,0)],0); line('without crest length'); 
ls=model.load_spots
def flat():
    x=ls()
    for s in x:
        if s.get('closes'): s['closes']['tide']=[1,1]
    return x
model.load_spots=flat; line('size only'); model.crest=c; line('without tide'); model.load_spots=ls
for f in (.8,1.2):
    def sc():
        x=ls()
        for s in x:
            if s.get('closes'): s['closes']['face']*=f
        return x
    model.load_spots=sc; line(f'closing size x{f}')
model.load_spots=ls
for b in (200,800):
    model.BANK=b; model.NORMAL=model.math.exp(-b/c([(1,12,0)],0)); line(f'bank spacing {b} m')
