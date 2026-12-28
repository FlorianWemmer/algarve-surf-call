from kshare import *; from build import ensemble
v={"gauss":{}, "goda":dict(goda=SMAX), "g10":dict(goda=[(14,10)]), "g25":dict(goda=[(14,25)]), "g75":dict(goda=[(14,75)])}
T={k:ensemble(**a) for k,a in v.items()}
for d in (290,310,330):
    print("\n",d,"deg 14 s     "," ".join(f"{k:>6}" for k in T))
    for i in T["gauss"]: print(f"{i:<18}"," ".join(f"{T[k][i][DIRS.index(d)][PEAKS.index(14)]:6.2f}" for k in T))
