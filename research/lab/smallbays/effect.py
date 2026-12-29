import sys,os; sys.path.insert(0,'WORK/smallbays/proj2/engine'); os.chdir('WORK/smallbays/proj2')
import learn,model; from datetime import date
raw=model.load(); 
for t,d in((date(2026,12,29),'2026-12-30'),(date(2027,1,3),'2027-01-03')):
    c=learn.corrections(raw,t); r=model.run(raw,c,lazy=True); i=r['times'].index(d+'T14:00'); print(os.environ.get('SURF_SURPRISE') or 'off',d,{s:(round(c['daily'][d][s],2),round(r['hours'][s][i]['face'],2)) for s in('zavial-beach','cabanas-velhas','beliche','barranco','tonel','mareta','luz-beach')})
