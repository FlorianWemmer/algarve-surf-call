"""How much the shares move with mesh, friction, depth, spread, sand bar: median and 90% range of the ratio to the main table, by coast.
Only cases with a share of at least 0.05, swell from 230 to 340 degrees, 10 to 18 s."""
import sys
import numpy as np
from table import *
REG = {s["id"]: s["region"] for s in SPOTS if s["id"] != "monte-clerigo"}

def pick(t, kind="S"):
    return {i: t[i][kind if kind in t[i] else "S"]["share"][3:8, 23:35] for i in REG}

def show(name, a, b):
    row = []
    for g in ("west", "sagres", "south"):
        x, y = (np.concatenate([t[i].ravel() for i in REG if REG[i] == g]) for t in (a, b)); ok = np.maximum(x, y) >= .05; r = y[ok] / np.maximum(x[ok], .01)
        row.append(f"{g} x{np.median(r):.2f} ({np.percentile(r, 5):.2f}-{np.percentile(r, 95):.2f})")
    print(f"{name:<44}", "  ".join(row), flush=True)

if __name__ == "__main__":
    base = build(diffraction=False); B = pick(base)
    show("mesh 1.4 times coarser", B, pick(build("coarse_low", "coarse_high", diffraction=False)))
    for n, k in (("no bottom friction", "nofric"), ("sand bars of 2011 smoothed away", "plane"), ("EMODnet floor instead of LiDAR", "emod"), ("mesh 1.4 times finer", "fine")):
        if (ROOT / f"work/bal/{k}_high.npz").exists():
            show(n, B, pick(build(f"{k}_low", f"{k}_high", diffraction=False)))
    show("Gaussian spread", B, pick(build(spread="gauss", diffraction=False)))
    show("taken at 7 m instead of 5 m", B, pick(build(depth=7, diffraction=False)))
    show("taken at 4 m", B, pick(build(depth=4, diffraction=False)))
    lo, hi = ({i: base[i]["S"][q][3:8, 23:35] for i in REG} for q in ("low", "high")); show("water 1 m high instead of 1 m low", lo, hi)
    if len(sys.argv) > 1:
        d = build(); show("diffraction (mild slope) instead of balance", B, {i: (d[i]["D"] if REG[i] != "west" else d[i]["S"])["share"][3:8, 23:35] for i in REG})
        show("diffraction, west beaches inside its box", {i: B[i] if "D" in d[i] else B[i] * 0 for i in REG}, {i: d[i]["D"]["share"][3:8, 23:35] if "D" in d[i] else B[i] * 0 for i in REG})
