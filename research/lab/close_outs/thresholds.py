import sys,json; sys.path.insert(0,'engine')
import model
S={s['id']:s for s in model.load_spots()}
V=json.load(open('data/geo/exposure.json'))
big={'arrifana':2.5,'vale-figueira':2.75,'bordeira':4,'amado':3,'cordoama':3,'castelejo':2.75,'beliche':3.5,'tonel':2.5,'barranco':3.5,'zavial-beach':3.0,'praia-da-rocha':4.0,'luz-beach':5.5}
R={x['id']:x for f in('west','south') for x in json.load(open(f'research/spots_{f}.json'))}
for k,s in S.items():
    r=R.get(k,{})
    row=[]
    for d in (285,300,320):
        hs=big.get(k)
        if hs:
            sh=model.wrap(s,d,14) if 'wrap' in s else model.exposure(s,V[k],d,14)
            row.append(round(model.face_height(hs*sh,14)*s['factor'],2))
    print(f"{k:18} closeout {r.get('closeout_face_m')} x1.22={round((r.get('closeout_face_m') or 0)*1.22,2)} works {r.get('works_face_m')} | offshore too big {big.get(k)} -> face at 285/300/320: {row} | max adv/exp {s['max_face']['advanced']} {s['max_face']['expert']} tide_size {s.get('tide_size')}")
