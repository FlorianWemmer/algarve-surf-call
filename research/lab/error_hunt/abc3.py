# likelihood-ish comparison: best 200 worlds with exponent near .8 against best 200 anywhere, for both guide tastes
import numpy as np
for nm in ("abc","abcadv"):
    Z=[np.load(f"lab/{nm}{s}.npz") for s in (1,2,3,4)]; P=np.concatenate([z["P"] for z in Z]); Q=np.concatenate([z["Q"] for z in Z]); obs=Z[0]["obs"]
    sd=np.array([.088,.045,.078,.042,.019,.059,.073,.041]); d=np.sqrt((((Q-obs)/sd)**2).sum(1))
    for lo in np.arange(-.6,.11,.1):
        m=(P[:,0]>=lo)&(P[:,0]<lo+.1); print(nm,"exponent %.2f"%(.85+lo),"mean dist of best 100: %.2f"%np.sort(d[m])[:100].mean())
