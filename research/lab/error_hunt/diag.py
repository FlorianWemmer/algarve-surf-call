import pickle,numpy as np,collections,math,sys
sys.path.insert(0,"lab")
rows,runs=pickle.load(open("lab/feat.pkl","rb"))
S=[r for r in rows if r["seen"] is not None]
for r in S: r["g"]=math.log(max(.15,r["seen"])/max(.15,r["said"]))
g=np.array([r["g"] for r in S])
print("n",len(S),"dates",len({r["date"] for r in S}),"mean",g.mean().round(3),"sd",g.std().round(3))
def tab(name,f):
    G=collections.defaultdict(list)
    for r in S: G[f(r)].append(r)
    print("\n"+name)
    for k in sorted(G,key=str):
        x=np.array([r["g"] for r in G[k]]); print(f"  {str(k):<22} n={len(x):<3} days={len({r['date'] for r in G[k]}):<3} mean {x.mean():+.2f} se {x.std()/max(1,len(x))**.5:.2f} sd {x.std():.2f}  seen {np.median([r['seen'] for r in G[k]]):.2f} said {np.median([r['said'] for r in G[k]]):.2f}")
cut=lambda k,e:(lambda r:int(np.searchsorted(e,r[k])))
tab("era",lambda r:r["era"]); tab("era region",lambda r:(r["era"],r["region"])); tab("basis",lambda r:r["basis"]); tab("stype",lambda r:r["stype"]);tab("basis,era",lambda r:(r["basis"],r["era"]));tab("rel",lambda r:r["rel"])
tab("hs [1,1.5,2,3,4]",cut("hs",[1,1.5,2,3,4])); tab("said [.8,1.1,1.5,2]",cut("said",[.8,1.1,1.5,2])); tab("seen [.8,1.1,1.5,2] (selection on outcome)",cut("seen",[.8,1.1,1.5,2]))
tab("dir [240,280,300,315,330]",lambda r:(r["region"]=="west",int(np.searchsorted([240,280,300,315,330],r["dir"]))))
tab("per [8,10,12,14]",cut("per",[8,10,12,14])); tab("tide",cut("tf",[.25,.5,.75]));tab("trend",lambda r:round(r["trend"])if r["timed"] else "untimed")
tab("month",lambda r:(r["month"]%12)//3); tab("onshore [-15,-7,0,7]",cut("onsh",[-15,-7,0,7])); tab("spot",lambda r:(r["region"],r["spot"]));tab("wind",cut("wind",[8,15,25]))
tab("quality",lambda r:r["q"])
