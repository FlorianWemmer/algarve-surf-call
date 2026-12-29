"""Triangle mesh for SWAN, sized by depth: about 25 m at the beaches, 60-150 m round the capes, 2.5 km in the open.

  python mesh.py <tag> <factor>      factor 1 = standard, 1.41 = coarse, .71 = fine
Writes work/mesh/<tag>.node/.ele/.bot and .npz. Marks: 1 south, 2 east, 3 north, 4 west, 0 inside. Land stays in the mesh as dry nodes.
"""
import sys
import numpy as np, gmsh
from scipy import ndimage as nd
from floor import ROOT, SPOTS, merged, nodes, xy, smooth_bar

DX = 100.0                      # raster on which the size is worked out


def size_raster(F, E, factor):
    x0, y0 = E.x0 + 300, E.y0 + 300
    x1, y1 = E.x0 + (E.z.shape[1] - 1) * E.dx - 300, E.y0 + (E.z.shape[0] - 1) * E.dy - 300
    X, Y = np.meshgrid(np.arange(x0, x1, DX), np.arange(y0, y1, DX))
    z = lagoons(X, Y, nodes(F, E, X.ravel(), Y.ravel(), np.full(X.size, 150.0)).reshape(X.shape))
    d = np.maximum(-z, 0)
    near = np.min([np.hypot(X - a, Y - b) for a, b in (xy(s["lon"], s["lat"]) for s in SPOTS)], axis=0)
    base = np.interp(d, [0, 6, 10, 20, 40, 80, 150, 500], [55, 60, 75, 110, 200, 450, 1000, 2500])
    fine = np.interp(d, [0, 7, 10, 20, 40, 80], [25, 28, 38, 80, 170, 400])
    f = np.clip((near - 900) / 1200, 0, 1)
    s = fine * (1 - f) + base * f
    cape = (X > -11500) & (X < -1000) & (Y > -3000) & (Y < 5000)          # both capes and the shoal at their foot
    s = np.where(cape, np.minimum(s, np.interp(d, [0, 10, 30, 60, 100], [45, 60, 90, 150, 400])), s)
    s = np.where(nd.minimum_filter(z, 5) > 3, 3000, s) * factor
    g = .25                                                                # a triangle is at most this much bigger per metre of distance
    for _ in range(60):
        t = s.copy()
        for ax in (0, 1):
            for k in (1, -1):
                r = np.roll(t, k, ax); edge = [slice(None)] * 2; edge[ax] = 0 if k == 1 else -1; r[tuple(edge)] = 1e9
                s = np.minimum(s, r + g * DX)
        for ky in (1, -1):
            for kx in (1, -1):
                r = np.roll(np.roll(t, ky, 0), kx, 1); r[0 if ky == 1 else -1, :] = 1e9; r[:, 0 if kx == 1 else -1] = 1e9
                s = np.minimum(s, r + g * DX * 1.414)
        if np.abs(s - t).max() < .5:
            break
    return s, x0, y0, X[0, -1], Y[-1, 0]


def lagoons(x, y, z):
    """Alvor and Arade behind the beaches: no swell gets in, so no nodes are spent on them."""
    return np.where((x > 19000) & (y > 13900), np.maximum(z, 8), z)


def trim(tri, z, rings=3):
    """Without the inland part: only triangles within a few rings of water stay, in one piece without pinched corners."""
    n = len(z); near = z < 1.5
    for _ in range(rings):
        t = near[tri].any(1); near = np.zeros(n, bool); near[tri[t]] = True
    out = ~near[tri].any(1)                                                 # candidates to go
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1); who = np.tile(np.arange(len(tri)), 3)
    o = np.lexsort((e[:, 1], e[:, 0])); e, who = e[o], who[o]
    same = (e[1:] == e[:-1]).all(1); a, b = who[:-1][same], who[1:][same]
    both = out[a] & out[b]
    lab = connected_components(coo_matrix((np.ones(both.sum()), (a[both], b[both])), (len(tri), len(tri))), directed=False)[1]
    big = np.bincount(lab[out]).argmax(); keep = ~(out & (lab == big))
    for _ in range(50):
        ee = np.sort(np.concatenate([tri[keep][:, [0, 1]], tri[keep][:, [1, 2]], tri[keep][:, [2, 0]]]), 1)
        u, c = np.unique(ee, axis=0, return_counts=True)
        deg = np.bincount(u[c == 1].ravel(), minlength=n)
        if (deg <= 2).all():
            break
        keep |= (deg > 2)[tri].any(1)
    n_, lab = connected_components(coo_matrix((np.ones(len(a)), (a, b)), (len(tri), len(tri))).tocsr()[keep][:, keep], directed=False)
    keep[np.nonzero(keep)[0][lab != np.bincount(lab).argmax()]] = False         # ponds and crumbs
    ee = np.sort(np.concatenate([tri[keep][:, [0, 1]], tri[keep][:, [1, 2]], tri[keep][:, [2, 0]]]), 1)
    u, c = np.unique(ee, axis=0, return_counts=True); deg = np.bincount(u[c == 1].ravel(), minlength=n)
    print("triangles kept", keep.sum(), "of", len(tri), "pinched corners", (deg > 2).sum())
    return keep


def main(tag="m", factor=1.0):
    F, E, ok = merged()
    s, x0, y0, x1, y1 = size_raster(F, E, factor)
    print("wanted nodes about", int((DX * DX / (.866 * s * s)).sum()), flush=True)
    look = lambda x, y: float(nd.map_coordinates(s, [[(y - y0) / DX], [(x - x0) / DX]], order=1, mode="nearest")[0])
    gmsh.initialize(); gmsh.option.setNumber("General.Terminal", 0)
    P = [gmsh.model.geo.addPoint(a, b, 0) for a, b in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    L = [gmsh.model.geo.addLine(P[i], P[(i + 1) % 4]) for i in range(4)]                 # south, east, north, west
    gmsh.model.geo.addPlaneSurface([gmsh.model.geo.addCurveLoop(L)]); gmsh.model.geo.synchronize()
    view = gmsh.view.add("size")                                                         # size on a regular grid of quads
    ny, nx = s.shape
    gx, gy = x0 + np.arange(nx) * DX, y0 + np.arange(ny) * DX
    data = np.empty((ny - 1, nx - 1, 16))
    for c, (i, j) in enumerate(((0, 0), (0, 1), (1, 1), (1, 0))):
        data[..., c] = gx[None, j:nx - 1 + j]; data[..., 4 + c] = gy[i:ny - 1 + i, None]; data[..., 8 + c] = 0; data[..., 12 + c] = s[i:ny - 1 + i, j:nx - 1 + j]
    gmsh.view.addListData(view, "SQ", (ny - 1) * (nx - 1), data.ravel())
    f = gmsh.model.mesh.field.add("PostView"); gmsh.model.mesh.field.setNumber(f, "ViewTag", view)
    gmsh.model.mesh.field.setAsBackgroundMesh(f)
    for o in ("MeshSizeExtendFromBoundary", "MeshSizeFromPoints", "MeshSizeFromCurvature"):
        gmsh.option.setNumber("Mesh." + o, 0)
    gmsh.option.setNumber("Mesh.Algorithm", 5)
    gmsh.option.setNumber("Mesh.Optimize", 1); gmsh.option.setNumber("Mesh.Smoothing", 8)
    gmsh.model.mesh.generate(2)
    tags, xyz, _ = gmsh.model.mesh.getNodes(); xyz = xyz.reshape(-1, 3)
    tri = gmsh.model.mesh.getElementsByType(2)[1].reshape(-1, 3)
    pos = np.zeros(int(tags.max()) + 1, int); pos[tags.astype(int)] = np.arange(len(tags))
    tri = pos[tri.astype(int)]; x, y = xyz[:, 0], xyz[:, 1]
    gmsh.finalize()
    area = (x[tri[:, 1]] - x[tri[:, 0]]) * (y[tri[:, 2]] - y[tri[:, 0]]) - (x[tri[:, 2]] - x[tri[:, 0]]) * (y[tri[:, 1]] - y[tri[:, 0]])
    tri[area < 0] = tri[area < 0][:, ::-1]
    loc = nd.map_coordinates(s, [(y - y0) / DX, (x - x0) / DX], order=1, mode="nearest")
    z = lagoons(x, y, nodes(F, E, x, y, loc))
    keep = trim(tri, z); used = np.unique(tri[keep]); new = np.full(len(x), -1); new[used] = np.arange(len(used))
    tri, x, y, z, loc = new[tri[keep]], x[used], y[used], z[used], loc[used]
    val = np.bincount(tri.ravel(), minlength=len(x))
    mark = np.zeros(len(x), int); e = 1e-3
    ee = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1); u, c = np.unique(ee, axis=0, return_counts=True)
    mark[u[c == 1].ravel()] = 5                                             # the edge on land
    mark[np.abs(y - y1) < e] = 3; mark[np.abs(x - x1) < e] = 2; mark[np.abs(x - x0) < e] = 4; mark[np.abs(y - y0) < e] = 1
    bar = lagoons(x, y, nodes(smooth_bar(F), E, x, y, loc))
    print(tag, len(x), "nodes", len(tri), "triangles; triangles per node", np.bincount(val[mark == 0]), "wet", (z < 0).mean().round(2), "narrowest", loc.min().round(1))
    B = ROOT / "work/mesh"
    with open(B / f"{tag}.node", "w") as f:
        f.write(f"{len(x)} 2 0 1\n" + "".join(f"{i + 1} {a:.2f} {b:.2f} {m}\n" for i, (a, b, m) in enumerate(zip(x, y, mark))))
    with open(B / f"{tag}.ele", "w") as f:
        f.write(f"{len(tri)} 3 0\n" + "".join(f"{i + 1} {a + 1} {b + 1} {c + 1}\n" for i, (a, b, c) in enumerate(tri)))
    np.savetxt(B / f"{tag}.bot", -z, fmt="%.3f"); np.savetxt(B / f"{tag}_plane.bot", -bar, fmt="%.3f")
    np.savez_compressed(B / f"{tag}.npz", x=x, y=y, tri=tri, z=z, bar=bar, size=loc, mark=mark)


if __name__ == "__main__":
    main(sys.argv[1], float(sys.argv[2]))
