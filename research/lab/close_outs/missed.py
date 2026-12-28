import sys; sys.path.insert(0,'out'); sys.path.insert(0,'engine')
import variants as v, model, json, backtest, statistics as st
model.VARIANT='old'; a=v.choices('2012-01-01','2025-06-30'); model.VARIANT=sys.argv[1]; b=v.choices('2012-01-01','2025-06-30')
R={(r['date'],{'zavial':'zavial-beach'}.get(r['spot'],r['spot'])):r for r in json.load(open('research/past_observations.json'))}
S={s['id']:s for s in model.load_spots()}
for x,y in zip(a,b):
    if (x[1]<2)!=(y[1]<2) or x[1]-y[1]>1.5:
        r=R[x[2],x[3]]; run=model.run(backtest.day(x[2])); hs=list(backtest.hours(r.get('time'))); rows=[run['hours'][x[3]][h] for h in hs]
        print(x[2],x[3],f"score {x[1]:.1f}->{y[1]:.1f} rank {x[0]:.2f}->{y[0]:.2f} face {st.mean(q['raw_face'] for q in rows):.1f} seen {r.get('face_m_est')} shape {st.mean(q['shape'] for q in rows):.2f} C {S[x[3]].get('closes',{}).get('face')} |",r['size_text'][:60])
