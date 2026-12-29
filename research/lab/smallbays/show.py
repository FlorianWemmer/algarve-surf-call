import pickle,math,statistics as st,collections
R=pickle.load(open('WORK/smallbays/work/ev.pkl','rb'))
for r in R: r['g']=math.log(max(.3,r['seen'])/max(.3,r['said']))
print('level by beach and source, since Oct 2021 | all years:  exp(mean gap) (n, sd)')
S=['beliche','tonel','mareta','martinhal','barranco','ingrina','zavial-point','zavial-beach','salema','cabanas-velhas','burgau','luz-beach','porto-de-mos','meia-praia','vau','praia-da-rocha','arrifana','amado','cordoama','castelejo','bordeira']
kinds=['guide','report','film','cam','own-eye','own-video','own-cam']
f=lambda v:f"x{math.exp(st.mean(v)):.2f} ({len(v)}, {st.pstdev(v):.2f})" if v else '-'
for s in S: print(f"{s:15}",' '.join(f"{k}: {f([r['g'] for r in R if r['spot']==s and r['kind']==k and r['new']])} | {f([r['g'] for r in R if r['spot']==s and r['kind']==k])};" for k in kinds if any(r['spot']==s and r['kind']==k for r in R)))
for s in('zavial-beach','zavial-point','cabanas-velhas','beliche'):
    print('\n##',s)
    for r in sorted((r for r in R if r['spot']==s),key=lambda r:r['date']):
        if r['new'] or r['kind']=='film': print(r['date'],f"{r['kind']:9} {str(r.get('test',''))[:1]} seen {r['seen']:.2f} said {r['said']:.2f} gap {r['g']:+.2f} | SW {r['hs_sw']:.1f} m tp {r['tp'] or 0:.1f} dir {r['dirw'] or 0:.0f} per {r['per']:.1f} tide {r['tide']:.2f} | cell {r['cellh']} {r['cellt']} {r['celld']} |",' '.join(f'{h:.1f}/{t:.0f}/{d:.0f}' for h,t,d in r['trains'] if h>.2),'|',(r.get('text') or '')[:60])
