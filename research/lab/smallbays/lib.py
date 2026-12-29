"""Flexible copy of the shelter step: turn the swell, widen its spread, swap the share table. Same formulas as engine/model.py."""
import sys,os,json,math,statistics as st,pickle,random
os.environ.setdefault("SURF_DEFAULT_TASTE","1")
B='WORK/smallbays/'; W=B+'proj'
sys.path.insert(0,W+'/engine')
import model
K={s['id']:s for s in model.load_spots()}; V=json.load(open(W+'/data/geo/exposure.json'))
SIM=json.load(open(B+'../simulation/out/transfer_sim.json'))
fade=lambda d,*p: model.lerp(d if d>40 else d+360,p); north=lambda d:fade(d,(360,1),(380,0)); west=lambda d:fade(d,(215,0),(235,1))
def sim(spot,d,t):
    T=SIM['spots'].get(spot)
    if not T: return None
    n=len(SIM['dirs']); step=10; j,f=int(d%360//step)%n,d%360/step%1
    a,b=(model.lerp(t,list(zip(SIM['periods'],T['share'][q]))) for q in(j,(j+1)%n)); return a*(1-f)+b*f
def base(spot,d,t,table='blend'):
    """share of deep-water height for the west swell, one direction"""
    s=K[spot]; d%=360
    if s['region']=='west':
        if 'wrap' in s: return model.wrap(s,d,t)*fade(d,(190,0),(210,1))*north(d)
        return model.exposure(s,V[spot],d,t)
    if table=='sim': return sim(spot,d,t)*north(d)*west(d)**.5
    return model.reach(s,d,t,model.wrap(s,d,t))*north(d)*west(d)**.5
_c={}
def share(spot,d,t,wide=0,table='blend'):
    if not wide: return base(spot,d,t,table)
    k=(spot,round(d),round(t*2),wide,table)
    if k not in _c:
        tot=got=0
        for x in range(-60,61,4):
            w=math.exp(-.5*(x/wide)**2); tot+=w; got+=w*base(spot,round(d)+x,round(t*2)/2,table)**2
        _c[k]=math.sqrt(got/tot)
    return _c[k]
def size(spot,trains,local=(),turn=0,wide=0,scale=1,table='blend',factor=True):
    p=[(h*scale*share(spot,d+turn,t,wide,table),t,d) for h,t,d in trains]+list(local)
    f=model.breaking(p); return f*(K[spot]['factor'] if factor else 1)
