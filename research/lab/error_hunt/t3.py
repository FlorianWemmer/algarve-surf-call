from base import *
st=backtest.stored(); used={r["date"] for r in R}
import collections
n=collections.Counter(); D=[]
for d in sorted(used):
    w=st[d]
    if w["model"]!="meteofrance_wave": continue
    for c in ("W3","SW"):
        x=w["waves"][c]; g=lambda k,i:x[k+"_meteofrance_wave"][i]
        sec=sum(v is not None for v in x["secondary_swell_wave_height_meteofrance_wave"])
        n[(c,"sec present" if sec else "sec None")]+=1
        i=12; tot=g("wave_height",i); p=[g(k+"_height",i) or 0 for k in("swell_wave","secondary_swell_wave","wind_wave")]
        rest=tot*tot-sum(a*a for a in p)
        if c=="SW": D.append((d,sec,tot,p,round(rest/tot/tot,2),g("wave_direction",i),g("wave_period",i),g("swell_wave_direction",i),g("swell_wave_period",i),g("wind_wave_direction",i)))
print(n)
for x in D: print(*x)
