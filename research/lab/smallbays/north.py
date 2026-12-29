import sys; sys.path.insert(0,'WORK/smallbays/work')
from rules import *
f=lambda r:-.8*K[r['spot']].get('north',0)*sum(h*h*t*max(-40,min(40,model.angdiff(d,310)))/20 for h,t,d in r['trains'] if not 45<=d%360<215)/(sum(h*h*t for h,t,d in r['trains'] if not 45<=d%360<215) or 1)
S=[s for s in K if K[s].get('north')]; q=[r for r in R if r['spot'] in S and r['new'] and not r['kind'].startswith('own') and r['kind']!='cam']
judge('without the NW extra of 28 Dec (north .12)',f,[('7 bays',[r for r in q if r['spot']!='tonel']),('all with it',q),('all years',[r for r in R if r['spot'] in S and not r['kind'].startswith('own') and r['kind']!='cam'])])
