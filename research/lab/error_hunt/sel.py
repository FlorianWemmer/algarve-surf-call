from cv import *
t=y-l0; q=np.array([r.get("quality_1to5") or 0 for r in SZ]); stp=np.array([r["source_type"] for r in SZ])
def slope(m,name):
    X=np.c_[np.ones(m.sum()),photo[m],era[m],lo[m]-lo[m].mean()]; b=fit(X,[1,.3,.3,1],t[m],W[m]); g=np.random.default_rng(2); idx=np.nonzero(m)[0]
    bs=[]
    for _ in range(300):
        i=g.choice(len(idx),len(idx)); bs.append(fit(X[i],[1,.3,.3,1],t[m][i],W[m][i])[3])
    print(f"{name:<38} n={m.sum():<4} height exponent .8{b[3]:+.2f} -> {.8+b[3]:.2f}  90% [{.8+np.percentile(bs,5):.2f},{.8+np.percentile(bs,95):.2f}]  sd(log h0) {lo[m].std():.2f}")
A=np.ones(n,bool)
slope(A,"all"); slope(era==0,"MF"); slope(era>0,"ERA5"); slope(l0>np.log(.3),"without said<.3")
for r in("west","sagres","south"): slope(reg==r,r)
slope(stp=="contest","contest"); slope(stp=="school","school"); slope(photo>0,"photo"); slope(photo==0,"not photo"); slope(rel=="high","high rel"); slope((q>0)&(q<=3),"quality 1-3"); slope(q>=4,"quality 4-5")
slope(lo<np.median(lo),"lower half of h0"); slope(lo>=np.median(lo),"upper half of h0")
# within spot
S2=np.array([lo[spot==s].mean() for s in spot]); X=np.c_[N0,lo-S2,S2-S2.mean()]; b=fit(X,[1,.3,.3,1,1],t,W); print("within-spot exponent %.2f, between-spot %.2f"%(.8+b[3],.8+b[4]))
print("sd log said",l0.std(),"sd log seen",y.std(),"within spot said",(l0-np.array([l0[spot==s].mean() for s in spot])).std(),"within-spot seen",(y-np.array([y[spot==s].mean() for s in spot])).std())
