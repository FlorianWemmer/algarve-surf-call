import sys,os,math,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from data import *; from analyze import st,boot,win,dbin
H=json.load(open(f'{B}/res_hs.json')); X=json.load(open(f'{B}/res_more.json')); T=json.load(open(f'{B}/res_transfer.json'))
POS={'sines_coast':(37.92111,-8.92889,'Sines coastal'),'sines_off':(37.675,-9.725,'6201081 Sines offshore'),'faro_off':(36.3983,-8.0683,'6200200 Faro offshore'),'faro_coast':(36.90472,-7.89833,'Faro coastal')}
P={'Arrifana':(37.295,-8.87),'Sagres':(37.0,-8.95),'Portimao':(37.115,-8.53)}
def km(a,b):
    p=math.pi/180; x=(b[1]-a[1])*p*math.cos((a[0]+b[0])/2*p); y=(b[0]-a[0])*p; return round(6371*math.hypot(x,y))
sites={}
for s,(la,lo,nm) in POS.items():
    b,_=buoy(s); M=models(s); o=dict(source=f'{nm} buoy, Instituto Hidrografico via Copernicus Marine in situ (Ifremer host), QC flag 1',lat=la,lon=lo,km_to={k:km((la,lo),v) for k,v in P.items()},period=None,n={},bias_ratio_by_model={},ci90={},scatter_index={},rmse_m={},by_direction={},by_model_hs_m={},by_buoy_tp_s={},nw_and_tp12plus={})
    ps=[]
    for m,r in H[s].items():
        w=r['winter']
        if not w: continue
        ps.append(r['period']); o['n'][m]=w['n']; o['bias_ratio_by_model'][m]=w['ratio']; o['ci90'][m]=w['ci90']; o['scatter_index'][m]=w['si']; o['rmse_m'][m]=w['rmse']
        for k,dst in (('dir','by_direction'),('hsbin','by_model_hs_m'),('tpbin','by_buoy_tp_s')):
            o[dst][m]={n:{'ratio':v['ratio'],'n':v['n'],'si':v['si']} for n,v in r[k].items() if v}
        d=M[m]; j=[(t,b[t]['hs'],d[t][0]) for t in b if win(t) and t in d and d[t][1] is not None and 300<=d[t][1]<345 and (b[t]['tp'] or 0)>=12]
        q=st([(x,y) for _,x,y in j])
        if q: o['nw_and_tp12plus'][m]={'ratio':q['ratio'],'ci90':boot(j),'n':q['n'],'si':q['si']}
    o['period']=[min(p[0] for p in ps),max(p[1] for p in ps),'Nov-Mar only; each model from the date its archive starts']
    sites[s]=o
    print(s,o['km_to'],o['period'],o['bias_ratio_by_model'],'\n   NW&Tp>=12',{m:(v['ratio'],v['ci90'],v['n']) for m,v in o['nw_and_tp12plus'].items()})
sites['faro_coast']['by_offshore_direction']={k:{m:{'ratio':v['ratio'],'ci90':v['ci90'],'n':v['n'],'si':v['si']} for m,v in d.items()} for k,d in T['faro_by_offshore'].items()}
wc={}
for m in ('meteofrance_wave','ewam','gwam','ncep_gfswave016','ecmwf_wam025'):
    a,c=sites['sines_coast']['bias_ratio_by_model'][m],sites['sines_off']['bias_ratio_by_model'][m]; wc[m]={'factor':round(math.sqrt(a*c),2),'plus_minus':round(abs(a-c)/2,2)}
wc['ecmwf_wam']={'factor':1.0,'plus_minus':0.04,'note':'1.02 at Sines coastal, 0.95 at Faro offshore'}
prim=sites['sines_coast']
J={'definition':'ratio = measured Hs / modelled Hs, ratio of means; multiply the model by it. scatter_index = std(model-buoy)/mean(buoy). Open-Meteo archive = lead time under about a day.',
 'computed':'2026-12-28','label':'computed from raw buoy records, except recommended.* which is judgement based on them',
 'source':prim['source'],'period':prim['period'],'n':prim['n'],'bias_ratio_by_model':prim['bias_ratio_by_model'],'by_direction':prim['by_direction'],'scatter_index':prim['scatter_index'],
 'recommended':{'west_coast_offshore_hs':wc,'west_coast_gfs_when_tp_14s_plus':1.1,
   'south_coast_shadowed_hs_nw_swell':{'use':'mean of meteofrance_wave and ewam','factor':1.0,'plus_minus':0.05,'do_not_use':['ncep_gfswave016','gwam','era5_ocean']},
   'south_coast_easterly_sea':{m:round(v['ratio'],2) for m,v in T['faro_by_offshore']['easterly sea (buoy peak dir 90-180)'].items()},
   'peak_period_from_mean':{m:round((X['te']['sines_coast'][m]['Tp_over_model_mean']+X['te']['sines_off'][m]['Tp_over_model_mean'])/2,2) for m in ('meteofrance_wave','ewam','gwam','ecmwf_wam')},
   'peak_period_from_swell1_period':{m:round((X['te']['sines_coast'][m]['Tp_over_model_swell1']+X['te']['sines_off'][m]['Tp_over_model_swell1'])/2,2) for m in ('meteofrance_wave','ewam','gwam')},
   'hmax_over_hs':1.5},
 'sites':sites,'faro_over_sines_height_by_offshore_direction':X['shadow'],'peak_period':X['tp'],'period_conversions':X['te'],
 'lead_time_days':{s:{m:{l:{'ratio':v['ratio'],'rmse_m':v['rmse'],'scatter_index':v['si'],'n':v['n']} for l,v in d.items()} for m,d in e.items()} for s,e in X['lead'].items()},
 'out_of_sample':X['oos'],'blends':X['blend'],'hmax_over_hs':X['hmax'],'direction_model_minus_buoy_deg':{s:v for s,v in X['dir'].items() if s!='faro_off'},'neighbour_buoy_transfer':T['transfer'],
 'live_2026_12':{'definition':'daily mean buoy Hs / model Hs at lead 0, 1, 2, 3 days; 28 Dec to 20:00 UTC','note':'no Sines or Faro reading reachable for 27-28 Dec'}}
import subprocess,re,ast
cur=None
for l in subprocess.run([sys.executable,'-I',f'{B}/code/live.py'],capture_output=True,text=True).stdout.splitlines():
    a=re.match(r'== (\d+) (.+?):',l); 
    if a: cur=a[2]
    a=re.match(r'\s+(12-\d\d) n (\d+) mean Hs ([\d.]+) max ([\d.]+) buoy/model at lead 0,1,2,3: (.*)',l)
    if a: J['live_2026_12'].setdefault(cur,{})[a[1]]={'n':int(a[2]),'buoy_mean_hs':float(a[3]),'buoy_max_hs':float(a[4]),'ratio_by_lead':ast.literal_eval(a[5])}
json.dump(J,open('REPO/research/buoy_validation.json','w'),indent=1)
print(json.dumps(J['recommended'],indent=0)); print(json.dumps(J['live_2026_12'])[:600]); print(X['oos']['faro_coast']); print(X['blend']['faro_coast']['mf+ewam'],X['blend']['sines_coast']['mf+ec025']); print(X['dir']['sines_off'])
