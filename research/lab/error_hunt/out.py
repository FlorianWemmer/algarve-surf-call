import sys; sys.path.insert(0,"lab")
from diag import S
print()
for r in sorted(S,key=lambda r:r["g"]):
    if abs(r["g"]-.14)>.6: 
        h=r["H"][len(r["H"])//2]
        print(r["date"],r["spot"],r["era"],"seen",r["seen"],"said %.2f"%r["said"],"q",r["q"],r["basis"],r["rel"],"| hs",r["hs"],r["dir"],r["tm"],"| tr",[(round(a,2),round(b,1),c) for a,b,c in h["tr"]],[(round(a,2),round(b,1),c) for a,b,c in h["loc"]],"wind %d %d"%(h["wind"],h["wdir"]),"|",(r["size_text"] or "")[:80])
