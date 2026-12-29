"""Runs -> share K(direction, peak period) per metre at the wave-model cell the engine reads.

  python table.py [--spread goda|gauss] [--depth 5] [--low main_low --high main_high] [--out name]
K^2 = energy flux towards the beach just outside the break / deep-water flux of the open sea; the engine's breaking formula starts from it.
"""
import argparse, json, math
import numpy as np
from scipy.optimize import nnls
from balance import ND, FROM, WIDE, group, wavenumber
from floor import ROOT, SPOTS
from run import CELLS

DIRS, PEAKS = np.arange(0, 360, 10), np.array([5, 6, 8, 10, 12, 14, 16, 18, 20.0])
POINTS = {"arrifana-point", "zavial-point", "carrapateira-left"}
SMAX = [(6, 10), (10, 15), (12, 25), (16, 40), (20, 60)]
GAUSS = [(6, 30), (9, 25), (12, 19), (15, 16), (18, 15)]
RAD = math.pi / 180
wrap = lambda a: (a + 180) % 360 - 180
ip = lambda x, pts: float(np.interp(x, *zip(*pts)))


def jonswap(f, fp, gamma=3.3):
    s = np.where(f <= fp, .07, .09)
    return f ** -5. * np.exp(-1.25 * (fp / f) ** 4) * gamma ** np.exp(-((f - fp) ** 2) / (2 * s * s * fp * fp))


def fan(a, f, tp, kind):
    """Directional distribution per degree, a in degrees off the main direction"""
    if kind == "gauss":
        s = ip(tp, GAUSS); D = np.exp(-.5 * (wrap(a) / s) ** 2)
    else:
        r = f * tp; s = ip(tp, SMAX) * (r ** 5 if r <= 1 else r ** -2.5); D = np.maximum(np.cos(wrap(a) * RAD / 2), 1e-9) ** (2 * s)
    return D


def bands(T):
    f = 1 / T; return f, np.abs(np.gradient(f))


FINE = np.arange(0, 360, 2.0)
_basis = np.exp(-.5 * (wrap(FINE[:, None] - FROM[None]) / WIDE) ** 2); _basis /= _basis.sum(0) * 2


def mix(kind, T):
    """[peak, direction, period, incoming run]: weights that build the wanted sea from the 36 narrow runs; and the fine fans"""
    f, df = bands(T); W = np.zeros((len(PEAKS), len(DIRS), len(T), len(FROM))); fans = np.zeros((len(PEAKS), len(T), len(FINE)))
    for p, tp in enumerate(PEAKS):
        e = jonswap(f, 1 / tp) * df; e /= e.sum()
        for t in range(len(T)):
            D = fan(FINE, f[t], tp, kind); D /= D.sum() * 2; fans[p, t] = D * e[t]
            w = nnls(_basis, D)[0]; w *= e[t] / w.sum()
            for d in range(len(DIRS)):
                W[p, d, t] = np.roll(w, d)
    return W, fans


class Runs:
    def __init__(s, tag):
        r = np.load(ROOT / f"work/bal/{tag}.npz"); s.S, s.T, s.name, s.q = r["S"].astype(np.float64), r["periods"], r["name"], r["q"]
        s.t = (np.arange(ND) + .5) * 360 / ND

    def gains(s, h, facing, free):
        """[period, travel direction]: energy density -> flux towards the beach at 2 m / deep-water flux"""
        g = np.zeros((len(s.T), ND)); b = wrap(270 - s.t - facing)                          # came from, against the beach normal
        for i, T in enumerate(s.T):
            cg, _, k = (float(v[0]) for v in group(np.array([h]), T)); cg0 = 9.81 * T / (4 * math.pi); r = cg / cg0 * np.ones(ND)
            if not free:
                k2 = float(wavenumber(np.array([2.0]), T)[0]); sn = np.sin(b * RAD); r = np.where(np.abs(b) < 89, r * np.sqrt(1 - sn ** 2) / np.sqrt(1 - np.minimum(1, sn * k / k2) ** 2), 0)
            g[i] = r
        return g


def spectral(run, W, depth, level):
    """{spot: K^2[peak, dir]} , {spot: mean direction it comes from}, {cell: (energy, direction)}"""
    K, way, ref = {}, {}, {}
    for s in SPOTS:
        m = np.array([n.startswith(s["id"] + "|") and q == depth for n, q in zip(run.name, run.q)])
        E = run.S[:, m].mean(1)                                                              # period, travel, incoming
        g = run.gains(max(depth + level, .5), s["facing"], s["id"] in POINTS)
        K[s["id"]] = np.einsum("pdtr,tr->pd", W, np.einsum("tjr,tj->tr", E, g) * 3)
        c, n = np.cos(run.t * RAD), np.sin(run.t * RAD); fx = np.einsum("pdtr,tjr,tj,j->pd", W, E, g, c, optimize=True); fy = np.einsum("pdtr,tjr,tj,j->pd", W, E, g, n, optimize=True)
        way[s["id"]] = (270 - np.degrees(np.arctan2(fy, fx))) % 360
    for k in CELLS:
        E = run.S[:, list(run.name).index(k)] * 3; c, n = np.cos(run.t * RAD), np.sin(run.t * RAD); e = np.einsum("pdtr,tjr->pd", W, E, optimize=True)
        ref[k] = e, (270 - np.degrees(np.arctan2(np.einsum("pdtr,tjr,j->pd", W, E, n, optimize=True), np.einsum("pdtr,tjr,j->pd", W, E, c, optimize=True)))) % 360
    return K, way, ref


def mild(tag, run, fans, level):
    """{spot: K^2[peak, dir]} with diffraction: energy at 6 m from mild.py, brought to the beach with the directions of the balance"""
    import glob, re
    files = sorted((float(re.search(r"_([\d.]+)\.npz", f)[1]), f) for f in glob.glob(str(ROOT / f"work/mild/{tag}_*.npz")))
    Tm = np.array([t for t, _ in files]); R = [np.load(f) for _, f in files]; ids = [s["id"] for s in SPOTS if (R[0]["name"] == s["id"]).any()]
    out = {}
    for sid in ids:
        spot = next(s for s in SPOTS if s["id"] == sid); P = np.zeros((len(Tm), len(FINE)))
        for i, r in enumerate(R):
            T, H = float(r["T"]), float(r["hmax"]); cg, c, k = (float(v[0]) for v in group(np.array([H]), T)); cg0, k0 = 9.81 * T / (4 * math.pi), (2 * math.pi / T) ** 2 / 9.81
            p = r["P"][r["name"] == sid].mean(0); fr = r["frm"] % 360
            # deep-water direction -> direction at the cap depth: contours run north-south off the west coast, east-west in the south
            d = FINE; west = (d > 225) | (d < 45); sn = np.where(west, np.cos(d * RAD), np.sin(d * RAD)) * k0 / k; cs0 = np.where(west, np.abs(np.sin(d * RAD)), np.abs(np.cos(d * RAD))); cs = np.sqrt(1 - sn ** 2)
            at = np.where(west, np.degrees(np.arctan2(-cs, sn)) % 360, np.degrees(np.arctan2(sn, -cs)) % 360)
            o = np.argsort(np.where(fr < 45, fr + 360, fr)); fx = np.where(fr < 45, fr + 360, fr)[o]; a = np.where(at < 45, at + 360, at)
            P[i] = np.interp(a, fx, p[o], left=0, right=0) * cg0 / cg * np.minimum(cs0 / np.maximum(cs, .05), 1.5)
        # the balance at the same points: what a unit of energy at 6 m is worth at the beach, and the energy itself (for periods below the shortest wave run)
        m = run.name == "m|" + sid; E = run.S[:, m].mean(1); g = run.gains(6 + level, spot["facing"], sid in POINTS)
        tot = E.sum(1) * 3; worth = np.einsum("tjr,tj->tr", E, g) * 3 / np.maximum(tot, 1e-9)
        wide = lambda v: np.array([np.interp(FINE, np.r_[FROM, 360], np.r_[x, x[0]]) for x in v])
        tot, worth = wide(tot), wide(worth)
        sm = lambda v: np.apply_along_axis(lambda x: np.convolve(np.r_[x[-10:], x, x[:10]], np.exp(-.5 * (np.arange(-10, 11) * 2 / WIDE) ** 2) / np.exp(-.5 * (np.arange(-10, 11) * 2 / WIDE) ** 2).sum(), "valid"), 1, v)
        Q = np.array([[np.interp(math.log(T), np.log(Tm), P[:, j]) for j in range(len(FINE))] for T in run.T])
        lowest = np.array([np.interp(FINE, FINE, np.array([np.interp(math.log(Tm[0]), np.log(run.T), tot[:, j]) for j in range(len(FINE))]))])
        ratio = np.clip(sm(P[:1]) / np.maximum(lowest, 1e-6), .5, 3)
        for t, T in enumerate(run.T):
            if T < Tm[0]:
                Q[t] = tot[t] * ratio[0]
        F = Q * worth                                                                          # [period, deep direction]
        out[sid] = np.array([[sum((np.roll(fans[p, t], int(d // 2)) * F[t]).sum() for t in range(len(run.T))) * 2 for d in DIRS] for p in range(len(PEAKS))])
    return out


def at_cell(K2, e, way):
    """Share per metre at the cell, against the direction the cell itself reports"""
    out = np.zeros_like(K2)
    for p in range(len(PEAKS)):
        ok = np.nonzero(e[p] > .12)[0]; x = DIRS[ok] + wrap(way[p, ok] - DIRS[ok]); y = np.sqrt(K2[p, ok] / e[p, ok]); o = np.argsort(x); x, y = x[o], y[o]
        x, y = np.r_[x[-1] - 360, x, x[0] + 360], np.r_[y[-1], y, y[0]]; v = np.interp(DIRS, x, y)
        gap = np.min(np.abs(wrap(DIRS[:, None] - x[None])), 1); out[p] = np.where(gap > 30, 0, v)
    return out


def build(low="main_low", high="main_high", spread="goda", depth=5, diffraction=True, mtag=("low", "high")):
    A = [Runs(low), Runs(high)]; W, fans = mix(spread, A[0].T); lev = (-1, 1)
    S = [spectral(a, W, depth, l) for a, l in zip(A, lev)]
    M = [mild(t, a, fans, l) for t, a, l in zip(mtag, A, lev)] if diffraction else [{}, {}]
    out = {}
    for s in SPOTS:
        i = s["id"]; row = {}
        for kind, src in (("S", [x[0] for x in S]), ("D", M)):
            if i not in src[0]:
                continue
            K = [src[l][i] for l in (0, 1)]; cell = "SW" if s["region"] != "west" else s.get("cell", "W1")
            f = lambda K2, c: at_cell(K2, S[0][2][c][0], S[0][2][c][1])
            row[kind] = {"share": f((K[0] + K[1]) / 2, cell), "low": f(K[0], cell), "high": f(K[1], cell)}
            if s["region"] != "west":
                row[kind]["local"] = f((K[0] + K[1]) / 2, s["cell"])
        row["way"] = S[0][1][i]; out[i] = row
    return out


def save(tab, kind, path):
    """kind D: with diffraction at Sagres and in the south, S elsewhere"""
    j = {"dirs": DIRS.tolist(), "periods": PEAKS.tolist(), "made": "out/code/table.py", "spots": {}}
    for i, r in tab.items():
        spot = next(s for s in SPOTS if s["id"] == i)
        if i == "monte-clerigo":
            continue
        k = r["D"] if kind == "D" and spot["region"] != "west" and "D" in r else r["S"]
        j["spots"][i] = {q: np.round(k[q].T, 3).tolist() for q in ("share", "local") if q in k}
        j["spots"][i]["tide"] = np.round(np.sqrt(k["high"][:, :].mean(1) / np.maximum(k["low"].mean(1), 1e-6)), 2).tolist()
        j["spots"][i]["from"] = np.round(r["way"][5]).astype(int).tolist()                     # direction just outside the break, 14 s
    (ROOT / path).write_text(json.dumps(j, separators=(",", ":")))


if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("--spread", default="goda"); a.add_argument("--depth", type=int, default=5); a.add_argument("--low", default="main_low"); a.add_argument("--high", default="main_high")
    a.add_argument("--out", default="sim"); a.add_argument("--no-diffraction", action="store_true"); a = a.parse_args()
    t = build(a.low, a.high, a.spread, a.depth, not a.no_diffraction)
    for k in ("S",) if a.no_diffraction else ("S", "D"):
        save(t, k, f"work/{a.out}_{k}.json")
    for i, r in t.items():
        for k in ("S", "D"):
            if k in r:
                print(f"{i:<18}{k} 14 s  " + " ".join(f"{d}:{r[k]['share'][5][d // 10]:.2f}" for d in (200, 230, 250, 270, 290, 300, 310, 320, 330)) + f"   310: 8 s {r[k]['share'][2][31]:.2f} 18 s {r[k]['share'][7][31]:.2f}")
