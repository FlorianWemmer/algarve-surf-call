"""Mild-slope equation (Berkhoff 1972): refraction, shoaling and true diffraction, wave by wave, no waves thrown back from the shore.

  div(c cg grad f) + k^2 c cg f = 0, quadratic triangles a quarter of a wavelength wide, sparse direct solver (MUMPS).
By reciprocity one source at a beach gives the answer to a plane wave from every direction at once:
  f(P) = integral over a line C in the open sea of c cg (G df_in/dn - f_in dG/dn), G = field of a unit source at P.
The sea deeper than HMAX is taken as HMAX deep, so the open sea is uniform; what is left of refraction further out follows Snell.

  python mild.py <tag> <level> T T T ...      -> work/mild/<tag>_<T>.npz: P[point][direction] = |f|^2 per unit wave at HMAX
"""
import math, sys, time
import numpy as np, gmsh, scipy.sparse as sp
from floor import ROOT, SPOTS, merged, nodes, xy
from balance import group
from mesh import lagoons
from run import CELLS

BOX = (-16500.0, 38500.0, -11000.0, 16500.0)
SPONGE = 1500.0
QP = np.array([[1 / 3, 1 / 3]] + [[a, b] for a, b in ((.0597158717, .4701420641), (.4701420641, .0597158717), (.4701420641, .4701420641), (.7974269853, .1012865073), (.1012865073, .7974269853), (.1012865073, .1012865073))])
QW = np.array([.225] + [.1323941527] * 3 + [.1259391805] * 3)


def shape(r, s):
    t = 1 - r - s
    N = np.array([t * (2 * t - 1), r * (2 * r - 1), s * (2 * s - 1), 4 * t * r, 4 * r * s, 4 * s * t])
    dr = np.array([1 - 4 * t, 4 * r - 1, 0 * r, 4 * (t - r), 4 * s, -4 * s])
    ds = np.array([1 - 4 * t, 0 * r, 4 * s - 1, -4 * r, 4 * r, 4 * (t - s)])
    return N, dr, ds


def triangles(box, size, step):
    """gmsh mesh of a box with the size given on a raster of `step` metres"""
    x0, x1, y0, y1 = box; ny, nx = size.shape
    gmsh.initialize(); gmsh.option.setNumber("General.Terminal", 0)
    P = [gmsh.model.geo.addPoint(a, b, 0) for a, b in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    L = [gmsh.model.geo.addLine(P[i], P[(i + 1) % 4]) for i in range(4)]
    gmsh.model.geo.addPlaneSurface([gmsh.model.geo.addCurveLoop(L)]); gmsh.model.geo.synchronize()
    v = gmsh.view.add("s"); gx, gy = x0 + np.arange(nx) * step, y0 + np.arange(ny) * step; d = np.empty((ny - 1, nx - 1, 16))
    for c, (i, j) in enumerate(((0, 0), (0, 1), (1, 1), (1, 0))):
        d[..., c] = gx[None, j:nx - 1 + j]; d[..., 4 + c] = gy[i:ny - 1 + i, None]; d[..., 8 + c] = 0; d[..., 12 + c] = size[i:ny - 1 + i, j:nx - 1 + j]
    gmsh.view.addListData(v, "SQ", (ny - 1) * (nx - 1), d.ravel())
    f = gmsh.model.mesh.field.add("PostView"); gmsh.model.mesh.field.setNumber(f, "ViewTag", v); gmsh.model.mesh.field.setAsBackgroundMesh(f)
    for o in ("MeshSizeExtendFromBoundary", "MeshSizeFromPoints", "MeshSizeFromCurvature"):
        gmsh.option.setNumber("Mesh." + o, 0)
    gmsh.option.setNumber("Mesh.Algorithm", 5); gmsh.model.mesh.generate(2)
    tags, X, _ = gmsh.model.mesh.getNodes(); X = X.reshape(-1, 3)[:, :2]; t = gmsh.model.mesh.getElementsByType(2)[1].reshape(-1, 3).astype(int)
    pos = np.zeros(int(tags.max()) + 1, int); pos[tags.astype(int)] = np.arange(len(tags)); gmsh.finalize()
    return X, pos[t]


def quadratic(X, tri):
    """Adds the midpoints of the edges: nodes, elements with 6 nodes"""
    e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1)
    u, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True)
    m = len(tri); T = np.c_[tri, len(X) + inv[:m], len(X) + inv[m:2 * m], len(X) + inv[2 * m:]]
    rim = np.nonzero(cnt == 1)[0]
    return np.r_[X, X[u].mean(1)], T, np.c_[u[rim], len(X) + rim]                 # last: the outer edges (end, end, middle)


class Problem:
    """depth: function (x, y, size) -> metres of water. shore: share of the wave height that land throws back"""
    def __init__(s, T, depth, box, hmax, per=4.0, friction=.038, shore=0.0, sponge=SPONGE, surf=True, dry=.9, step=100.0, sides=(1, 1, 1, 1), cache=None):
        s.T, s.box, s.hmax = T, box, hmax; w = 2 * math.pi / T
        gx, gy = np.arange(box[0], box[1] + step, step), np.arange(box[2], box[3] + step, step); A, B = np.meshgrid(gx, gy)
        h = np.clip(depth(A.ravel(), B.ravel(), np.full(A.size, step)), .5, hmax).reshape(A.shape)
        lam = 2 * math.pi / group(np.maximum(h, 3.0), T)[2]
        from scipy import ndimage as nd
        lam = nd.minimum_filter(lam, 3)
        if cache and cache.exists():
            X, tri = (np.load(cache)[k] for k in ("X", "tri"))
        else:
            X, tri = triangles((box[0], gx[-1], box[2], gy[-1]), lam / per, step)
            if cache:
                np.savez(cache, X=X, tri=tri)
        s.box = box = (box[0], gx[-1], box[2], gy[-1])
        hh = depth(X[:, 0], X[:, 1], np.full(len(X), 40.0)); keep = hh[tri].mean(1) > dry
        tri = tri[keep]; used = np.unique(tri); new = np.full(len(X), -1); new[used] = np.arange(len(used)); X, tri = X[used], new[tri]
        d = (X[tri[:, 1]] - X[tri[:, 0]]); e = (X[tri[:, 2]] - X[tri[:, 0]]); neg = d[:, 0] * e[:, 1] - d[:, 1] * e[:, 0] < 0; tri[neg] = tri[neg][:, ::-1]
        s.X, s.E, rim = quadratic(X, tri)
        x, y = s.X.T; h = np.clip(depth(x, y, np.full(len(x), 40.0)), .7, hmax); s.h = h
        cg, c, k = group(h, T); s.a = c * cg; s.k = k
        D = friction * (w / (9.81 * np.sinh(np.minimum(k * h, 40)))) ** 2 / cg                       # energy lost per metre
        if surf:
            D = D + .15 / h * np.clip((4 - h) / 1.5, 0, 1)
        out = np.maximum.reduce([(box[0] + sponge - x) * sides[0], (x - box[1] + sponge) * sides[1], (box[2] + sponge - y) * sides[2], (y - box[3] + sponge) * sides[3], 0 * x]) / sponge
        D = D + 3 * 2 * 6.0 / sponge * out ** 2                                                     # sponge at the rim: e^-6 in height, one way
        s.k2 = k * k + 1j * k * D
        s.assemble(rim, shore)

    def assemble(s, rim, shore):
        E, X = s.E, s.X; m = len(E)
        J = np.stack([X[E[:, 1]] - X[E[:, 0]], X[E[:, 2]] - X[E[:, 0]]], 1); det = J[:, 0, 0] * J[:, 1, 1] - J[:, 0, 1] * J[:, 1, 0]
        iu = [(i, j) for i in range(6) for j in range(i + 1)]
        V = np.zeros((m, 21), np.complex128); a, ak = s.a[E], (s.a * s.k2)[E]
        for (r, t), w in zip(QP, QW):
            N, dr, ds = shape(r, t); aq, kq = a @ N, ak @ N; W = w * det / 2
            gx = (J[:, 1, 1, None] * dr - J[:, 0, 1, None] * ds) / det[:, None]; gy = (-J[:, 1, 0, None] * dr + J[:, 0, 0, None] * ds) / det[:, None]
            for q, (i, j) in enumerate(iu):
                V[:, q] += W * (aq * (gx[:, i] * gx[:, j] + gy[:, i] * gy[:, j]) - kq * N[i] * N[j])
        I = np.concatenate([E[:, i] for i, _ in iu]); K = np.concatenate([E[:, j] for _, j in iu]); V = V.T.ravel()
        # rim: waves leave (open sea) or are swallowed / partly thrown back (land): a df/dn = i k a (1-R)/(1+R) f
        A, B, M = rim.T; L = np.hypot(*(X[A] - X[B]).T); x0, x1, y0, y1 = s.box; xm, ym = X[M].T
        sea = (np.abs(xm - x0) < 1) | (np.abs(xm - x1) < 1) | (np.abs(ym - y0) < 1) | (np.abs(ym - y1) < 1)
        g = 1j * s.k[M] * s.a[M] * np.where(sea, 1, (1 - shore) / (1 + shore)) * L
        for p, q, w in ((A, A, 2 / 15), (B, B, 2 / 15), (M, M, 8 / 15), (A, M, 1 / 15), (B, M, 1 / 15), (A, B, -1 / 30)):
            I = np.r_[I, p]; K = np.r_[K, q]; V = np.r_[V, -g * w]
        lo, hi = np.minimum(I, K), np.maximum(I, K); n = len(X)                 # upper triangle
        s.A = sp.coo_matrix((V, (lo, hi)), (n, n)).tocsc()                                           # symmetric: the other half is not stored
        s.A.sum_duplicates()

    def factor(s, single=False):
        import mumps
        A = s.A.tocoo()
        if single:
            A = sp.coo_matrix((A.data.astype(np.complex64), (A.row, A.col)), A.shape)
        s.c = mumps.Context(); s.c.set_matrix(A, symmetric=True); s.c.factor(ordering="metis"); return s.c

    def weights(s, px, py):
        """Interpolation of the solution at points: sparse matrix [node, point]"""
        from scipy.spatial import cKDTree
        X, E = s.X, s.E; t = cKDTree(X[E[:, :3]].mean(1)); R, C, V = [], [], []
        for n, (a, b) in enumerate(zip(px, py)):
            for e in t.query([a, b], 30)[1]:
                p, q, r = X[E[e, :3]]; det = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])
                u = ((a - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (b - p[1])) / det; v = ((q[0] - p[0]) * (b - p[1]) - (a - p[0]) * (q[1] - p[1])) / det
                if u > -1e-6 and v > -1e-6 and u + v < 1 + 1e-6:
                    R += list(E[e]); C += [n] * 6; V += list(shape(u, v)[0]); break
        return sp.csc_matrix((V, (R, C)), (len(X), len(px)))

    def far(s, frm, inset):
        """(nodes, M): M @ G[nodes] is the response at each source point to a unit plane wave coming from `frm` (nautical), an integral over the layer around the box C = BOX minus inset (volume form with a cut-off function: as exact as the solution itself)."""
        x, y = s.X.T; x0, x1, y0, y1 = s.box; r = np.maximum.reduce([x0 + inset - x, x - x1 + inset, y0 + inset - y, y - y1 + inset]) / 600
        chi = np.clip(1 - r, 0, 1); chi = chi * chi * (3 - 2 * chi)                                   # 1 inside, 0 outside, over 600 m
        el = np.nonzero((chi[s.E].max(1) > 0) & (chi[s.E].min(1) < 1))[0]; E = s.E[el]; X = s.X
        k = float(group(np.array([s.hmax]), s.T)[2][0]); th = np.radians(270 - np.asarray(frm, float)); kx, ky = k * np.cos(th), k * np.sin(th)
        J = np.stack([X[E[:, 1]] - X[E[:, 0]], X[E[:, 2]] - X[E[:, 0]]], 1); det = J[:, 0, 0] * J[:, 1, 1] - J[:, 0, 1] * J[:, 1, 0]
        use, loc = np.unique(E, return_inverse=True); loc = loc.reshape(E.shape)
        rows = np.zeros((len(use), len(th)), np.complex128)                                           # vectors to be multiplied with G
        for (a, b), w in zip(QP, QW):
            N, dr, ds = shape(a, b); W = w * det / 2 * (s.a[E] @ N)
            gx = (J[:, 1, 1, None] * dr - J[:, 0, 1, None] * ds) / det[:, None]; gy = (-J[:, 1, 0, None] * dr + J[:, 0, 0, None] * ds) / det[:, None]
            cx, cy = (gx * chi[E]).sum(1), (gy * chi[E]).sum(1); px, py = (X[E, 0] @ N), (X[E, 1] @ N)
            A = [W * (cx * gx[:, i] + cy * gy[:, i]) for i in range(6)]
            for q in range(len(th)):
                f = np.exp(1j * (kx[q] * px + ky[q] * py)); g = -1j * W * (cx * kx[q] + cy * ky[q]) * f
                # f(P) = int a [ f grad(chi).grad(G) - G grad(chi).grad(f) ]
                for i in range(6):
                    v = f * A[i] + N[i] * g
                    rows[:, q] += np.bincount(loc[:, i], v.real, len(use)) + 1j * np.bincount(loc[:, i], v.imag, len(use))
        return use, rows.T


def coast_depth(level):
    F, E, _ = merged()
    def depth(x, y, size):
        z = lagoons(x, y, nodes(F, E, x, y, size)); h = level - z
        # the shelf north of 37.10 and east of the box is let down to deep water towards the rim, so that the open sea is uniform there
        far = np.clip(np.maximum((y - 11000) / 3500 * (x < 0), (x - 34500) / 2500), 0, 1)
        return np.where(h > 1, h + far * 100, h)
    return depth


def beach_points(depth_m=6.0, level=0.0):
    F, _, _ = merged(); names, X, Y = [], [], []
    for s in SPOTS:
        px, py = xy(s["lon"], s["lat"]); a = math.radians(s["facing"]); d = np.arange(-450, 3000, 4.0)
        if s["lat"] > 37.13 and s["region"] == "west":
            continue
        for o in np.arange(-200, 201, 40):
            x, y = px + d * math.sin(a) + o * math.cos(a), py + d * math.cos(a) - o * math.sin(a); z = F.at(x, y)
            i = next((i for i in range(1, len(d)) if z[i] <= -depth_m and (z[:i] > -.5).any()), None)
            if i:
                names.append(s["id"]); X.append(x[i]); Y.append(y[i])
    for k in ("S1", "S2", "S3", "S4", "S5", "S6"):
        a, b = xy(CELLS[k][1], CELLS[k][0]); names.append(k); X.append(float(a)); Y.append(float(b))
    return np.array(names), np.array(X), np.array(Y)


FROM = np.arange(80, 366, 2)


def main(tag, level, periods, **kw):
    (ROOT / "work/mild").mkdir(exist_ok=True); depth = coast_depth(level); names, px, py = beach_points()
    for T in periods:
        t = time.time(); hmax = float(np.clip(.36 * 9.81 * T * T / (2 * math.pi), 45, 100))
        p = Problem(T, depth, BOX, hmax, cache=ROOT / f"work/mild/mesh_{T:g}.npz", **kw); print(f"T {T} depth cap {hmax:.0f} m, {len(p.X)} nodes, {time.time() - t:.0f} s", flush=True)
        c = p.factor(); print(f"   factor {time.time() - t:.0f} s, {c.factor_stats}", flush=True)
        W = p.weights(px, py); out = []; use, M = p.far(FROM, SPONGE + 650); print(f"   far field {time.time() - t:.0f} s", flush=True)
        for a in range(0, len(px), 48):
            G = c.solve(W[:, a:a + 48].toarray().astype(complex)); out.append(M @ G[use])
        R = np.concatenate(out, 1)
        np.savez(ROOT / f"work/mild/{tag}_{T:g}.npz", P=np.abs(R.T) ** 2, frm=FROM, name=names, x=px, y=py, hmax=hmax, T=T)
        print(f"   done {time.time() - t:.0f} s", flush=True); del p, c


if __name__ == "__main__":
    main(sys.argv[1], float(sys.argv[2]), [float(t) for t in sys.argv[3:]])
