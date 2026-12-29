"""Directional energy balance for all directions of incoming swell at once (balance.c): refraction, shoaling, friction, shelter.

  python balance.py <mesh> <level m> <friction> <tag> [bot file]     -> work/bal/<tag>.npz
S[period][point][direction][incoming direction]: energy density (per degree of travel direction) at each output point, for incoming
swell with a Gaussian spread of 7 deg whose offshore energy is 1. Incoming every 10 degrees, 0 to 350, nautical.
"""
import ctypes, math, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from floor import ROOT
from run import WIDE, places

G = 9.81
PERIODS = np.array([4, 4.6, 5.3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 25.0])
ND = 120
FROM = np.arange(0, 360, 10)
LIB = ROOT / "tools/balance.dylib"


def points():
    """Output points of run.py plus those of the mild-slope model, so that both can be compared at the same places."""
    f = ROOT / "work/points_all.npz"
    if not f.exists():
        from mild import beach_points
        n, x, y, q = places(); N, X, Y = beach_points(); b = np.char.startswith(N, "S") & (np.char.str_len(N) == 2)
        np.savez(f, name=np.r_[n, np.char.add("m|", N[~b])], x=np.r_[x, X[~b]], y=np.r_[y, Y[~b]], q=np.r_[q, np.full((~b).sum(), 6)])
    p = np.load(f)
    return p["name"], p["x"], p["y"], p["q"]


def wavenumber(h, T):
    w2 = (2 * math.pi / T) ** 2 / G
    h = np.maximum(h, .02); k = w2 / np.sqrt(np.tanh(w2 * h))
    for _ in range(12):
        t = np.tanh(k * h); k = k - (k * t - w2) / (t + k * h * (1 - t * t))
    return k


def group(h, T):
    k = wavenumber(h, T); w = 2 * math.pi / T; kh2 = 2 * k * np.maximum(h, .02)
    n = .5 * (1 + np.where(kh2 > 60, 0, kh2 / np.sinh(np.minimum(kh2, 60))))
    return n * w / k, w / k, k


def upwave(x, y, tri, nd):
    """For every node and travel direction: the two up-wave nodes and their weights. -1 where the mesh ends."""
    n = len(x); u2 = np.full((n, nd), -1, np.int32); u3 = u2.copy(); wa = np.zeros((n, nd), np.float32); wb = wa.copy()
    t = (np.arange(nd) + .5) * 2 * math.pi / nd; ux, uy = np.cos(t), np.sin(t)
    for c in range(3):
        i, p, q = tri[:, c], tri[:, (c + 1) % 3], tri[:, (c + 2) % 3]
        ax, ay, bx, by = x[p] - x[i], y[p] - y[i], x[q] - x[i], y[q] - y[i]
        det = ax * by - ay * bx
        for j in range(nd):
            a = (-ux[j] * by + uy[j] * bx) / det; b = (-uy[j] * ax + ux[j] * ay) / det
            ok = (a >= -1e-9) & (b >= -1e-9)
            u2[i[ok], j], u3[i[ok], j], wa[i[ok], j], wb[i[ok], j] = p[ok], q[ok], np.maximum(a[ok], 0), np.maximum(b[ok], 0)
    return u2, u3, wa, wb


def gradient(v, x, y, tri, wet):
    """Area-weighted mean of the triangle gradients; zero at nodes that touch dry ones, as in SWAN."""
    a, b, c = tri.T
    det = (x[b] - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (y[b] - y[a])
    gx = ((v[b] - v[a]) * (y[c] - y[a]) - (v[c] - v[a]) * (y[b] - y[a])); gy = ((v[c] - v[a]) * (x[b] - x[a]) - (v[b] - v[a]) * (x[c] - x[a]))
    n = len(x); s = np.zeros(n); X = np.zeros(n); Y = np.zeros(n); dry = np.zeros(n, bool)
    bad = ~(wet[a] & wet[b] & wet[c])
    for q in (a, b, c):
        s += np.bincount(q, det, n); X += np.bincount(q, gx, n); Y += np.bincount(q, gy, n); dry |= np.bincount(q, bad, n) > 0
    return np.where(dry, 0, X / s), np.where(dry, 0, Y / s)


class Mesh:
    def __init__(s, tag, bot=None):
        m = np.load(ROOT / f"work/mesh/{tag}.npz"); s.x, s.y, s.tri, s.mark = m["x"], m["y"], m["tri"], m["mark"]
        s.z = np.asarray(m["z"] if bot is None else bot, float)


def incoming():
    """[direction of travel, incoming direction]: Gaussian, integral 1 over degrees"""
    t = (np.arange(ND) + .5) * 360 / ND
    a = (t[:, None] - (270 - FROM[None]) + 180) % 360 - 180
    D = np.exp(-.5 * (a / WIDE) ** 2)
    return (D / (D.sum(0) * 360 / ND)).astype(np.float32)


def orders(x, y, wet):
    out = []
    for k in (0, 4, 2, 6, 1, 5, 3, 7):
        a = k * math.pi / 4 + .2; out.append(np.argsort(x * math.cos(a) + y * math.sin(a)))
    return np.ascontiguousarray(np.array(out), np.int32)


def locate(x, y, tri, px, py):
    """Triangle and weights for each output point"""
    from scipy.spatial import cKDTree
    c = cKDTree(np.c_[x[tri].mean(1), y[tri].mean(1)]); I, W = [], []
    for a, b in zip(px, py):
        for t in c.query([a, b], 40)[1]:
            i, j, k = tri[t]; det = (x[j] - x[i]) * (y[k] - y[i]) - (x[k] - x[i]) * (y[j] - y[i])
            u = ((a - x[i]) * (y[k] - y[i]) - (x[k] - x[i]) * (b - y[i])) / det; v = ((x[j] - x[i]) * (b - y[i]) - (a - x[i]) * (y[j] - y[i])) / det
            if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6:
                I.append((i, j, k)); W.append((1 - u - v, u, v)); break
        else:
            raise ValueError((a, b))
    return np.array(I), np.array(W)


def solve(M, geo, T, level, friction, mu=.5, tol=2e-3, maxit=160, whole=False, pts=None):
    u2, u3, wa, wb = geo
    h = level - M.z; wet = h > .1
    cg, c, k = group(h, T); cg = np.where(wet, cg, 0).astype(np.float32)
    gx, gy = gradient(np.log(c), M.x, M.y, M.tri, wet)
    w = 2 * math.pi / T
    damp = np.where(wet, friction * (w / (G * np.sinh(np.minimum(k * np.maximum(h, .1), 40)))) ** 2, 0)
    n = len(h); u2 = u2.copy(); sea = (M.mark >= 1) & (M.mark <= 4)
    u2[sea[:, None] & (u2 == -1)] = -2
    inc = np.ascontiguousarray(incoming()); R = inc.shape[1]
    E = np.zeros((n, ND, R), np.float32)
    E[wet & (h > 15)] = inc                                                  # first guess: open sea everywhere
    o = orders(M.x, M.y, wet); hist = np.zeros(2 * maxit, np.float32)
    lib = ctypes.CDLL(str(LIB)); f = lib.solve; P = lambda a: a.ctypes.data_as(ctypes.c_void_p)
    f.argtypes = [ctypes.c_int] * 3 + [ctypes.c_void_p] * 12 + [ctypes.c_int, ctypes.c_double, ctypes.c_double, ctypes.c_int, ctypes.c_void_p]
    arr = [np.ascontiguousarray(a, d) for a, d in ((u2, np.int32), (u3, np.int32), (wa, np.float32), (wb, np.float32), (cg, np.float32), (gx, np.float32), (gy, np.float32), (damp, np.float32), (wet, np.int32), (inc, np.float32))]
    it = f(n, ND, R, *map(P, arr), P(E), P(o), len(o), mu, tol, maxit, P(hist))
    if whole:
        return E, it, hist
    I, W = pts; W = W * wet[I]; W = W / np.maximum(W.sum(1, keepdims=True), .2)      # dry corners say nothing about the water beside them
    return np.einsum("pk,pkdr->pdr", W, E[I]).astype(np.float32), it, hist, E.sum(1)[:, ::3] * 360 / ND


def job(a):
    mesh, bot, level, friction, T, mu = a
    t = time.time(); M = Mesh(mesh, None if bot is None else -np.loadtxt(ROOT / "work/mesh" / bot))
    g = np.load(ROOT / f"work/mesh/{mesh}_up.npz"); name, x, y, q = points()
    S, it, hist, m = solve(M, [g[k] for k in ("u2", "u3", "wa", "wb")], T, level, friction, mu, pts=locate(M.x, M.y, M.tri, x, y))
    print(f"  T {T:>4}: {it} sweeps, moving {hist[2 * it - 2]:.1e}, {time.time() - t:.0f} s", flush=True)
    return S, m.astype(np.float16)


def main(mesh, level, friction, tag, bot=None, mu=.5, workers=5, periods=PERIODS):
    f = ROOT / f"work/mesh/{mesh}_up.npz"
    if not f.exists():
        M = Mesh(mesh); u2, u3, wa, wb = upwave(M.x, M.y, M.tri, ND)
        np.savez(f, u2=u2, u3=u3, wa=wa, wb=wb)
    with ProcessPoolExecutor(workers) as ex:
        out = list(ex.map(job, [(mesh, bot, float(level), float(friction), T, mu) for T in periods]))
    (ROOT / "work/bal").mkdir(exist_ok=True)
    np.savez_compressed(ROOT / f"work/bal/{tag}.npz", S=np.array([o[0] for o in out]), periods=periods, name=points()[0], q=points()[3], maps=np.array([o[1] for o in out]) if tag.startswith("main") else 0)


if __name__ == "__main__":
    import os; t = time.time(); main(*sys.argv[1:6], workers=int(os.environ.get("WORKERS", 5))); print(sys.argv[4], round(time.time() - t), "s")
