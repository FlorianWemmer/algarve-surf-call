"""Backward ray tracing from just outside the surf zone to deep water, and the height share K(direction, peak period).

  venv/bin/python out/trace.py            traces and writes out/rays/<tag>.npz
Method: Longuet-Higgins (1957), O'Reilly & Guza (1991). Along a ray S(f, dir) * c * cg stays constant, so at the beach
  Hb^2 / H0^2 = Ks^2 * integral of D(offshore direction of the ray) * kb/k0 over beach angle.
We drop the shoaling Ks^2 = cg0/cgb, because face_height() starts from an unshoaled deep-water height. What is left,
K^2 = integral D * kb/k0 dtheta, is refraction + sheltering. On straight parallel contours it is cos(a0)/cos(ab).
"""
import json, math, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from grid import CELL, ROOT, grid, sample, smooth, xy

G = 9.81
RAD = math.pi / 180
PERIODS = [3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22]
SPOTS = json.loads((ROOT / "engine/spots.json").read_text())
EXTRA = [{"id": "monte-clerigo", "lat": 37.3405, "lon": -8.8560, "facing": 290}]      # open neighbour in the published SWAN run
POINTS = {"arrifana-point", "zavial-point", "carrapateira-left"}                      # waves peel along rock, no beach-normal angle
CELLS = {"S1": (37.000, -8.917), "S2": (37.000, -8.833), "S3": (37.000, -8.750), "S4": (37.000, -8.667), "S5": (37.000, -8.583), "S6": (37.000, -8.500)}


def wavenumber(h, T):
    """Linear dispersion, Newton from Eckart's estimate."""
    w2 = (2 * math.pi / T) ** 2 / G
    a = w2 * h
    k = w2 / np.sqrt(np.tanh(np.maximum(a, 1e-6)))
    for _ in range(8):
        t = np.tanh(k * h)
        k = k - (k * t - w2) / (t + k * h * (1 - t * t))
    return k


def starts(h, spot, depth, half=.2, step=.1):
    """Points at the given depth along a stretch of beach: shift sideways, then walk out to sea."""
    H, x0, y0 = h
    px, py = xy(spot["lon"], spot["lat"]); a = spot["facing"] * RAD
    out = []
    for o in np.arange(-half, half + 1e-9, step):
        d = np.arange(-.2, 2.5, .01)
        x = px + d * math.sin(a) + o * math.cos(a); y = py + d * math.cos(a) - o * math.sin(a)
        z = sample(H, (y - y0) / CELL, (x - x0) / CELL)
        wet = np.nonzero(z >= depth)[0]
        dry = np.nonzero(z[:wet[0]] < .3)[0] if len(wet) else []
        if len(wet) and wet[0] > 0:
            out.append((x[wet[0]], y[wet[0]]))
    return out


def trace(H, Hs, x0, y0, xs, ys, dirs, T, far=1.0):
    """Trace one period. dirs: compass bearing towards which we look from the beach, i.e. where the wave comes from.

    Returns the offshore direction the wave came from (nan = land) .
    """
    k = wavenumber(Hs, T)
    lc = -np.log(k)                                                  # ln c, up to a constant
    gy, gx = np.gradient(lc, CELL)
    x, y = xs.copy(), ys.copy()
    th = (90 - dirs) * RAD                                           # maths angle of travel, seawards
    res = np.full(len(x), np.nan)
    live = np.arange(len(x))
    ny, nx = H.shape

    def rate(x, y, th):
        i, j = (y - y0) / CELL, (x - x0) / CELL
        return np.cos(th), np.sin(th), np.sin(th) * sample(gx, i, j) - np.cos(th) * sample(gy, i, j)
    for n in range(6000):
        X, Y, A = x[live], y[live], th[live]
        h = sample(H, (Y - y0) / CELL, (X - x0) / CELL)
        ds = np.clip(h * .004, .03, .4) * far
        a1 = rate(X, Y, A)
        a2 = rate(X + ds / 2 * a1[0], Y + ds / 2 * a1[1], A + ds / 2 * a1[2])
        X2, Y2, A2 = X + ds * a2[0], Y + ds * a2[1], A + ds * a2[2]
        x[live], y[live], th[live] = X2, Y2, A2
        i, j = (Y2 - y0) / CELL, (X2 - x0) / CELL
        out = (i < 1) | (j < 1) | (i > ny - 2) | (j > nx - 2)
        dry = sample(H, np.clip(i, 0, ny - 1), np.clip(j, 0, nx - 1)) < .8
        if out.any():
            e = live[out]
            kk = sample(k, np.clip(i[out], 1, ny - 2), np.clip(j[out], 1, nx - 2)); k0 = (2 * math.pi / T) ** 2 / G
            s = kk * np.sin(th[e]) / k0                              # still on the shelf at the edge: contours run north-south there, so
            c = np.cos(th[e])                                        # the northward wavenumber is what stays the same out to deep water
            ok = np.abs(s) <= 1
            res[e[ok]] = (90 - np.degrees(np.arctan2(s[ok], np.sign(c[ok]) * np.sqrt(1 - s[ok] ** 2)))) % 360
        live = live[~(out | dry)]
        if not len(live):
            break
    return res


def job(a):
    T, H, Hs, x0, y0, xs, ys, dirs, far = a
    return trace(H, Hs, x0, y0, xs, ys, dirs, T, far)


def run(tag, sigma=.15, depth=7.0, dstep=.5, half=.2, cell=None, periods=PERIODS, far=1.0, workers=8):
    H, x0, y0 = grid()
    Hs = smooth(H, sigma)
    places = [(s["id"], starts((np.minimum(H, 1e9), x0, y0), s, depth, half), s["facing"], s["id"] in POINTS) for s in SPOTS + EXTRA]
    if cell:
        places = [(k, [xy(b, a)], 180, True) for k, (a, b) in CELLS.items()]
    who, xs, ys, dd = [], [], [], []
    for n, (sid, pts, facing, free) in enumerate(places):
        rng = np.arange(0, 360, dstep) if free else facing + np.arange(-88, 88 + 1e-9, dstep)
        for m, (px, py) in enumerate(pts):
            who += [(n, m)] * len(rng); xs += [px] * len(rng); ys += [py] * len(rng); dd += list(rng % 360)
    xs, ys, dd = map(np.array, (xs, ys, dd))
    h0 = sample(Hs, (ys - y0) / CELL, (xs - x0) / CELL)
    with ProcessPoolExecutor(workers) as ex:
        off = list(ex.map(job, [(T, H, Hs, x0, y0, xs, ys, dd, far) for T in periods]))
    f = ROOT / "out/rays"; f.mkdir(exist_ok=True)
    np.savez_compressed(f / f"{tag}.npz", who=np.array(who), dir=dd, h=h0, off=np.array(off), periods=np.array(periods), ids=np.array([p[0] for p in places]),
                        facing=np.array([p[2] for p in places]), free=np.array([p[3] for p in places]), npts=np.array([len(p[1]) for p in places]), dstep=dstep)
    print(tag, len(xs), "rays x", len(periods), "periods; points per place", dict(zip([p[0] for p in places], [len(p[1]) for p in places])), flush=True)


if __name__ == "__main__":
    import time
    V = {"base": {}, "cells": {"cell": True}, "smooth0": {"sigma": .08}, "smooth1": {"sigma": .1}, "smooth2": {"sigma": .2}, "smooth3": {"sigma": .3}, "smooth5": {"sigma": .5}, "depth5": {"depth": 5.5}, "depth10": {"depth": 10.0},
         "step1": {"dstep": 1.0}, "step025": {"dstep": .25}, "raw": {"sigma": 0, "depth": 5.5}, "raw4": {"sigma": 0, "depth": 4.0}, "wide": {"half": .4}, "narrow": {"half": .0}, "half_ds": {"far": .5}}
    for tag in sys.argv[1:] or ["base", "cells"]:
        t = time.time(); run(tag, **V[tag]); print(round(time.time() - t), "s", flush=True)
