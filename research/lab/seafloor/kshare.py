"""Rays -> share K(offshore direction, peak period) for a directionally spread swell."""
import json, math, sys
import numpy as np
from grid import ROOT
from trace import RAD, wavenumber, G

DIRS = list(range(0, 360, 10))
PEAKS = [6, 8, 10, 12, 14, 16, 18]


def lerp(x, pts):
    return float(np.interp(x, [p[0] for p in pts], [p[1] for p in pts]))


SPREAD = [(6, 30), (9, 25), (12, 19), (15, 16), (18, 15)]                  # degrees: wind sea 25-30, swell 15-20


SMAX = [(6, 10), (10, 15), (12, 25), (16, 40), (20, 60)]                 # Goda: 10 wind sea, 25 young swell, 75 old swell


def fan(a, f, fp, smax):
    """Mitsuyasu-Goda spreading cos^2s(a/2), a in degrees; s is largest at the peak, so the rest of the spectrum fans out wider."""
    s = (smax * np.where(f <= fp, (f / fp) ** 5., (f / fp) ** -2.5))[:, None]
    lg = np.vectorize(math.lgamma)
    n = np.exp(2 * lg(s + 1) - lg(2 * s + 1) + (2 * s - 1) * math.log(2)) / math.pi
    return n * np.maximum(np.cos(a * RAD / 2), 1e-12) ** (2 * s)


def jonswap(f, fp, gamma=3.3):
    s = np.where(f <= fp, .07, .09)
    return f ** -5. * np.exp(-1.25 * (fp / f) ** 4) * gamma ** np.exp(-((f - fp) ** 2) / (2 * s * s * fp * fp))


def load(tag):
    return np.load(ROOT / f"out/rays/{tag}.npz")


def table(r, dirs=DIRS, peaks=PEAKS, spread=SPREAD, last=True, br=2.0, add=0.0, goda=None):
    """{id: K[dir][period]}. last: carry the energy flux through the surf zone's outer slope to depth br (beach-normal part only)."""
    T, off, who, h, ds = r["periods"], r["off"], r["who"], r["h"], float(r["dstep"]) * RAD
    f = 1 / T
    df = np.abs(np.gradient(f))
    out = {}
    for n, sid in enumerate(r["ids"]):
        m = who[:, 0] == n
        np_ = len(set(who[m][:, 1]))
        gain = []
        for t in T:
            kb = wavenumber(h[m], t); k0 = (2 * math.pi / t) ** 2 / G
            g = kb / k0
            if last and not r["free"][n]:
                b = (r["dir"][m] - r["facing"][n] + 180) % 360 - 180
                sb = np.sin(b * RAD); kk = wavenumber(np.array([br]), t)[0]
                g = g * np.sqrt(1 - sb ** 2) / np.sqrt(1 - (sb * kb / kk) ** 2)
            gain.append(g)
        gain = np.array(gain)                                       # periods x rays
        o = off[:, m]
        K = np.zeros((len(dirs), len(peaks)))
        for j, tp in enumerate(peaks):
            w = jonswap(f, 1 / tp) * df; w /= w.sum()
            s = math.hypot(lerp(tp, spread), add)
            for i, d in enumerate(dirs):
                a = (o - d + 180) % 360 - 180
                D = np.where(np.isnan(o), 0, np.exp(-.5 * (np.nan_to_num(a) / s) ** 2)) / (s * RAD * math.sqrt(2 * math.pi))
                if goda:
                    D = np.where(np.isnan(o), 0, fan(np.nan_to_num(a), f, 1 / tp, lerp(tp, goda)))
                K[i, j] = math.sqrt(float((w[:, None] * D * gain).sum()) * ds / np_)
        out[str(sid)] = K
    return out


def show(tab, ids=None, dirs=(250, 270, 290, 310, 330), t=14):
    for sid in ids or tab:
        print(f"{sid:<18}", " ".join(f"{d}:{tab[sid][DIRS.index(d)][PEAKS.index(t)]:.2f}" for d in dirs))


if __name__ == "__main__":
    tab = table(load(sys.argv[1] if len(sys.argv) > 1 else "base"))
    show(tab)
