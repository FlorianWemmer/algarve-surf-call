"""Labels from the words only, written before shape() existed and before looking at any conditions.
Rules: 'closing out', 'too big, nobody out', 'outgrown' -> close. Closing 'partly/a little', uneven, pockets -> mixed.
Peaks, A-frames, lefts and rights, peelers, good shape, tubes that people rode -> peel. Size or fun alone says nothing about shape -> no label.
weak = the words only imply it. kind point = rock or point wave, shape() does not apply there. n = row in past_observations.json."""
import json
from pathlib import Path
R=Path(__file__).resolve().parent.parent
rec=json.load(open(R/'research/past_observations.json'))
close={32:'strong',93:'strong',38:'strong'}
mixed={9:'strong',12:'weak',36:'strong',70:'strong',72:'weak',113:'weak'}
closeweak={16:'weak',17:'weak',18:'weak'}
peel_strong=[5,11,13,22,46,54,63,65,68,69,79,80,82,88,91,95,110,129,131,135,139,144,146,149,151,172,174,178,186,188,193,198,200,201,203,207,208,209,216,217,218,220]
peel_weak=[35,39,47,67,96,98,107,112,114,119,136]
point=[0,14,40,45,53,83,122,125,167,210]
out=[]
def add(i,l,s,**k):
    r=rec[i]; out.append({**{'n':i,'date':r['date'],'time':r.get('time'),'spot':{'zavial':'zavial-beach'}.get(r['spot'],r['spot']),'label':l,'sure':s,'text':r['size_text']},**k})
for d,l in ((close,'close'),(closeweak,'close'),(mixed,'mixed')):
    for i,s in d.items(): add(i,l,s)
for i in peel_strong: add(i,'peel','strong')
for i in peel_weak: add(i,'peel','weak')
for i in point: add(i,'peel','strong',kind='point')
# what the same people said about the beaches they left
add(0,'close','weak',spot='arrifana',text='beach peak outgrown (moved to the point)')
add(24,'close','weak',spot='tonel',text='far too big')
add(35,'close','strong',spot='cordoama',text='west coast strong, closing out')
json.dump(sorted(out,key=lambda o:o['date']),open(R/'out/labels.json','w'),indent=1,ensure_ascii=False)
from collections import Counter
print(Counter((o['label'],o['sure'],o.get('kind','beach')) for o in out))
