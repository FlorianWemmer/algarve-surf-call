import sys,os,random,statistics as st; sys.path.insert(0,'engine')
import bench,model,backtest,json
def choices(first,last):
    """per session (rank, score) so variants can be compared session by session"""
    recs=json.loads((backtest.ROOT/'research/past_observations.json').read_text()); S={s['id'] for s in model.load_spots()}; runs={}; out=[]
    for r in recs:
        sp={'zavial':'zavial-beach'}.get(r['spot'],r['spot'])
        if sp not in S or not first<=r['date']<=last or r['date'] not in backtest.stored() or (r.get('quality_1to5') or 4)<3: continue
        run=runs.setdefault(r['date'],model.run(backtest.stored()[r['date']])); hs=[h for h in backtest.hours(r.get('time')) if h<24]
        sc={k:max(st.mean(v[h]['fit'][lv] for h in hs) for lv in('advanced','expert')) for k,v in run['hours'].items()}
        o=sorted(sc,key=sc.get,reverse=True); out.append((o.index(sp)/(len(o)-1),sc[sp],r['date'],sp,round(sc[sp],1)))
    return out
if __name__=='__main__':
    base=None
    for v in sys.argv[1:] or ['old','A','B','C','D']:
        model.VARIANT=v; r=bench.sheet('2012-01-01','2025-06-30',verbose=False); c=choices('2012-01-01','2025-06-30'); base=base or c
        d=[a[0]-b[0] for a,b in zip(c,base)]
        print(v,{k:r[k] for k in('rank','top5','missed','typical_gap','flat')},'n',len(c),'sessions better/worse',sum(x<-1e-9 for x in d),sum(x>1e-9 for x in d))
