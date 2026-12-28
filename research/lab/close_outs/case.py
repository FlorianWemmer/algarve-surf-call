import sys,json; sys.path.insert(0,'engine')
import model
raw=model.load(); run=model.run(raw); V=json.load(open('data/geo/exposure.json')); S={s['id']:s for s in run['spots']}; T=run['times']
def row(sp,day,h):
    i=T.index(f'{day}T{h:02d}:00'); r=run['hours'][sp][i]; p,_=model.arriving(S[sp],raw,run['offshore'],V[sp],i); o=run['offshore']['W3'][i]
    x=model.shape(S[sp],{'face':r['raw_face'],'tide':r['tide'],'parts':p})
    print(f"{sp:9} {day[5:]} {h:02d}h offshore {o['hs']:.2f} m {o['tp']:.0f}s {o['dir']:.0f} | face {r['raw_face']:.2f} tide {r['tide']:.2f}{'+' if r['trend']>0 else '-'} wind {r['wind']:.0f} from {r['wdir']:.0f} crest {model.crest(p,S[sp]['facing']):.0f} m -> {x:.2f} {model.shape_word(x)} | {[(round(a,2),round(b,1),round(c)) for a,b,c in p]} fit {r['fit']}")
for h in (9,10,11,12,13,14,15,16,17,18,19,20,21): row('arrifana','2026-12-28',h)
for h in (12,13): row('tonel','2026-12-27',h)
for h in (13,14): row('tonel','2026-12-28',h)
