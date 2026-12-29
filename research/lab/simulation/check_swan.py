"""balance.c against SWAN itself: total energy and mean direction at every output point, same mesh, same friction.
  python check_swan.py <swan tag> <mesh> <level> <friction>"""
import sys, glob, re
import numpy as np
from balance import *

tag, mesh, level, fr = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
M = Mesh(mesh); g = np.load(ROOT / f"work/mesh/{mesh}_up.npz"); geo = [g[k] for k in ("u2", "u3", "wa", "wb")]
runs = {int(re.search(r"_(\d{3})\.npz", f)[1]): np.load(f) for f in glob.glob(str(ROOT / f"work/runs/{tag}_???.npz"))}
one = next(iter(runs.values())); fs = one["f"]; name, _, _, q = places(); beach = q == 5
for i in (2, 5, 8, 11, 14):
    S, it, h, m = solve(M, geo, 1 / fs[i], level, fr, pts=(g["I"], g["W"]))
    for d, r in sorted(runs.items()):
        a = r["S"][:, i]                                   # m2/Hz/deg; directions in r["d"] are of travel
        order = np.argsort(r["d"] % 360); a = a[:, order]; c = list(name).index("SW")
        inc = (1 / fs[i])                                    # incoming energy density over frequency, integral over direction
        Hs = np.sqrt(np.nansum(a, 1) * 3 / inc); Hb = np.sqrt(S[:, :, d // 10].sum(1) * 3)
        t = np.radians((np.arange(ND) + .5) * 3); mean = lambda e: np.degrees(np.arctan2(e @ np.sin(t), e @ np.cos(t)))
        turn = (mean(a) - mean(S[:, :, d // 10]) + 180) % 360 - 180; ok = beach & (Hs > .03)
        print(f"T {1 / fs[i]:4.1f} s from {d}: height ratio solver/SWAN at {ok.sum()} beach points: median {np.median(Hb[ok] / Hs[ok]):.3f}, 5-95% {np.percentile(Hb[ok] / Hs[ok], 5):.3f}-{np.percentile(Hb[ok] / Hs[ok], 95):.3f}; direction off by {np.abs(turn[ok]).mean():.1f} deg", flush=True)
