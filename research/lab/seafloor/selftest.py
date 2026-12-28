"""Plane beach, straight contours: K must equal sqrt(cos a0 / cos ab) for a narrow swell, and energy must be conserved."""
import math, numpy as np
import trace as t
from kshare import table
H = np.zeros((900, 1000)); X = np.arange(1000) * .1
H[:] = np.maximum(-5, (90 - X) * 8)                    # deep in the west, shore at x = 90 km, slope 8 m per km
x0 = y0 = 0.
for T in (10, 14, 18):
    for a0 in (0, 30, 60):
        dirs = np.arange(-88, 88.01, .05) + 270
        xs = np.full(len(dirs), 90 - 7 / 8); ys = np.full(len(dirs), 45.)
        off = t.trace(H, np.maximum(H, 1), x0, y0, xs, ys, dirs % 360, T)
        d = (off - (270 + a0) + 180) % 360 - 180; s = 3
        D = np.where(np.isnan(off), 0, np.exp(-.5 * (np.nan_to_num(d) / s) ** 2)) / (s * t.RAD * math.sqrt(2 * math.pi))
        kb = t.wavenumber(np.array([7.]), T)[0]; k0 = (2 * math.pi / T) ** 2 / t.G
        K = math.sqrt((D * kb / k0).sum() * .05 * t.RAD)
        want = math.sqrt(math.cos(a0 * t.RAD) / math.sqrt(1 - (math.sin(a0 * t.RAD) * k0 / kb) ** 2))
        print(T, a0, "ray", round(K, 3), "theory", round(want, 3))
