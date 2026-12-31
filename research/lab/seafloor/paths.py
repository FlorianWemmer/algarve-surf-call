"""Swell directions between the coast map's points at sea and the beaches, traced backwards over the EMODnet sea floor.

Points: for every beach, 0.7, 1.5 and 3 km out along the way it faces, where the water is 5 m deep or more, none closer than 0.6 km to another.
At each point rays leave in every direction (1 degree apart) and are traced out to deep water (trace.py). A swell from offshore direction d
with peak period T then arrives there from the energy-weighted mean of the ray directions whose deep-water end lies in its spread
(JONSWAP over frequency, a Gaussian spread as in kshare.py), with the height share K = sqrt(integral D * kb/k0), as for the beaches.

  ~/.venvs/surf-lab/bin/python out/paths.py       writes out/paths.json, copied to data/geo/swellpaths.json (needs numpy and tifffile; the layout as for trace.py)
"""
import json, math, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from grid import CELL, ROOT, grid, sample, smooth, xy, KX, KY
from trace import PERIODS, RAD, G, SPOTS, trace, wavenumber
from kshare import DIRS, PEAKS, SPREAD, jonswap, lerp

OUT = [.7, 1.5, 3.0]          # km out from the beach
DEEP = 5.0                    # m: shallower is the surf zone or rock
APART = .6                    # km
STEP = 1.0                    # degrees between rays


def places(H, Hs, x0, y0):
    pts = []
    for s in SPOTS:
        px, py = xy(s["lon"], s["lat"]); a = s["facing"] * RAD
        for d in OUT:
            x, y = px + d * math.sin(a), py + d * math.cos(a)
            h = float(sample(Hs, np.array([(y - y0) / CELL]), np.array([(x - x0) / CELL]))[0])
            raw = float(sample(H, np.array([(y - y0) / CELL]), np.array([(x - x0) / CELL]))[0])
            if min(h, raw) < DEEP or any(math.hypot(x - q["x"], y - q["y"]) < APART for q in pts):
                continue
            pts.append({"spot": s["id"], "out": d, "x": x, "y": y, "depth": round(raw, 1), "lat": round(37.0 + y / KY, 5), "lon": round(x / KX - 8.9, 5)})
    return pts


def job(a):
    T, H, Hs, x0, y0, xs, ys, dirs = a
    return trace(H, Hs, x0, y0, xs, ys, dirs, T)


def tables(pts, off, h0, rng):
    """Per point: share K and local from-direction, each [len(DIRS)][len(PEAKS)]."""
    T = np.array(PERIODS); f = 1 / T; df = np.abs(np.gradient(f)); n = len(rng)
    for p, q in enumerate(pts):
        o = off[:, p * n:(p + 1) * n]                              # periods x rays
        gain = np.array([wavenumber(np.full(n, h0[p]), t) / ((2 * math.pi / t) ** 2 / G) for t in T])
        K, A = np.zeros((len(DIRS), len(PEAKS))), np.zeros((len(DIRS), len(PEAKS)), dtype=object)
        for j, tp in enumerate(PEAKS):
            w = jonswap(f, 1 / tp) * df; w /= w.sum(); s = lerp(tp, SPREAD)
            for i, d in enumerate(DIRS):
                a = (o - d + 180) % 360 - 180
                D = np.where(np.isnan(o), 0, np.exp(-.5 * (np.nan_to_num(a) / s) ** 2)) / (s * RAD * math.sqrt(2 * math.pi))
                e = w[:, None] * D * gain                           # energy per ray and frequency
                tot = float(e.sum()) * STEP * RAD
                K[i, j] = math.sqrt(tot)
                ex = (e * np.sin(rng * RAD)[None]).sum(); ey = (e * np.cos(rng * RAD)[None]).sum()
                A[i, j] = None if tot < 1e-4 else round(math.degrees(math.atan2(ex, ey)) % 360)
        q["share"] = [[round(float(v), 2) for v in row] for row in K]
        q["from"] = [list(row) for row in A]


if __name__ == "__main__":
    t0 = time.time()
    H, x0, y0 = grid(); Hs = smooth(H, .15)
    pts = places(H, Hs, x0, y0)
    rng = np.arange(0, 360, STEP)
    xs = np.repeat([p["x"] for p in pts], len(rng)); ys = np.repeat([p["y"] for p in pts], len(rng)); dd = np.tile(rng, len(pts))
    h0 = np.array([float(sample(Hs, np.array([(p["y"] - y0) / CELL]), np.array([(p["x"] - x0) / CELL]))[0]) for p in pts])
    print(len(pts), "points,", len(xs), "rays x", len(PERIODS), "periods", flush=True)
    with ProcessPoolExecutor(int(sys.argv[1]) if len(sys.argv) > 1 else 10) as ex:
        off = np.array(list(ex.map(job, [(T, H, Hs, x0, y0, xs, ys, dd) for T in PERIODS])))
    np.savez_compressed(ROOT / "out/paths_rays.npz", off=off, h0=h0, rng=rng)
    tables(pts, off, h0, rng)
    for p in pts:
        del p["x"], p["y"]
    (ROOT / "out/paths.json").write_text(json.dumps({"dirs": DIRS, "periods": PEAKS, "points": pts}, separators=(",", ":")))
    print(round(time.time() - t0), "s", flush=True)
