import sys,io,contextlib,statistics as st,copy; sys.path.insert(0,'engine')
import shape_check, model
def auc(out,f=lambda r:r[2]):
    c=[f(r) for r in out if r[0]=='close']; p=[f(r) for r in out if r[0]=='peel']
    return sum((a>b)+.5*(a==b) for a in c for b in p)/len(c)/len(p)
def go(size):
    with contextlib.redirect_stdout(io.StringIO()): return shape_check.main(size)
S={s['id']:s for s in model.load_spots()}
for size in('said','seen'):
    o=go(size); face=(lambda r:r[4]) if size=='said' else (lambda r:r[5]/1.16)
    print(size,'full',round(auc(o),2),'| size alone',round(auc(o,face),2),'| size / old expert limit',round(auc(o,lambda r:face(r)/S[r[3]['spot']]['max_face']['expert']),2),'| size / closing size',round(auc(o,lambda r:face(r)/S[r[3]['spot']]['closes']['face']),2))
    c=model.crest; model.crest=lambda p,f:c([(1,12,0)],0); a=go(size); model.crest=c
    print('   without crest length',round(auc(a),2), 'closing days called peaks', sum(r[0]=='close' and r[1]=='peaks' for r in a),'peeling called not-peaks',sum(r[0]=='peel' and r[1]!='peaks' for r in a))
    ls=model.load_spots
    def flat():
        x=ls()
        for s in x:
            if s.get('closes'): s['closes']['tide']=[1,1]
        return x
    model.load_spots=flat; a=go(size); model.load_spots=ls
    print('   without tide',round(auc(a),2),'closing days called peaks', sum(r[0]=='close' and r[1]=='peaks' for r in a),'peeling called not-peaks',sum(r[0]=='peel' and r[1]!='peaks' for r in a))
    print('   full: closing called peaks',sum(r[0]=='close' and r[1]=='peaks' for r in o),'peeling called not-peaks',sum(r[0]=='peel' and r[1]!='peaks' for r in o))
