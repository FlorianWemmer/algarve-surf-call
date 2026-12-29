"""Merged sea floor: 2011 LiDAR (14 m) where it has data, EMODnet 2024 (115 m) elsewhere, seam blended.

Heights in metres above mean sea level (negative = under water), local metres: x east, y north of 37.0N 8.9W.
"""
import json, math
from pathlib import Path
import numpy as np, tifffile
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
KX, KY = 111320 * math.cos(math.radians(37.1)), 110960.0          # as engine/geometry.py, in metres
MSL = 2.1                                                          # above lowest tide
xy = lambda lon, lat: ((np.asarray(lon) + 8.9) * KX, (np.asarray(lat) - 37.0) * KY)


class Raster:
    """z[row, col], first row southmost; x0, y0 centre of cell 0,0"""
    def __init__(s, z, x0, y0, dx, dy):
        s.z, s.x0, s.y0, s.dx, s.dy = z.astype(np.float32), x0, y0, dx, dy

    def at(s, x, y, z=None):
        return nd.map_coordinates(s.z if z is None else z, [(np.asarray(y) - s.y0) / s.dy, (np.asarray(x) - s.x0) / s.dx], order=1, mode="nearest")

    def inside(s, x, y, pad=0):
        return (x > s.x0 + pad) & (x < s.x0 + (s.z.shape[1] - 1) * s.dx - pad) & (y > s.y0 + pad) & (y < s.y0 + (s.z.shape[0] - 1) * s.dy - pad)


def emodnet():
    p = tifffile.TiffFile(ROOT / "data/archive/seafloor_emodnet_2024.tif").pages[0]
    a = p.tags["ModelTransformationTag"].value
    z = p.asarray().astype(float)[::-1] - MSL
    n = z.shape[0]
    x0, y0 = xy(a[3] + a[0] * .5, a[7] + a[5] * (n - .5))
    return Raster(z, float(x0), float(y0), a[0] * KX, -a[5] * KY)


def lidar():
    f = np.load(ROOT / "facts/seafloor_lidar_2011.npz")
    z = f["mean_dm"].astype(float)
    ok = z > -32000
    x0, y0 = xy(float(f["lon0"]) + .5 * float(f["step"]), float(f["lat0"]) + .5 * float(f["step"]))
    return np.where(ok, z / 10 - MSL, np.nan), ok, float(x0), float(y0), float(f["step"]) * KX, float(f["step"]) * KY


def merged(reach=250.0):
    """(fine raster over the LiDAR box, EMODnet raster, mask of real LiDAR cells). Outside the survey EMODnet is shifted by the
    difference to the LiDAR nearby, fading over `reach` metres."""
    E = emodnet()
    z, ok, x0, y0, dx, dy = lidar()
    X, Y = np.meshgrid(x0 + np.arange(z.shape[1]) * dx, y0 + np.arange(z.shape[0]) * dy)
    e = E.at(X, Y)
    diff = np.where(ok, np.nan_to_num(z) - e, 0)
    sig = (reach / 2 / dy, reach / 2 / dx)
    w = nd.gaussian_filter(ok.astype(np.float32), sig)
    d = nd.gaussian_filter(np.clip(diff, -10, 10).astype(np.float32), sig) / np.maximum(w, 1e-4)
    far = nd.distance_transform_edt(~ok, sampling=(dy, dx))
    out = np.where(ok, np.nan_to_num(z), e + d * np.clip(1 - far / (2 * reach), 0, 1) * (w > 1e-3))
    return Raster(out, x0, y0, dx, dy), E, ok


def smooth_bar(F, deep=-7.0, sigma=90.0):
    """The same floor without its sand bars: cells between 0.5 m above and 7 m below mean sea level, smoothed over water."""
    wet = (F.z < .5) & (F.z > -14)
    s = (sigma / F.dy, sigma / F.dx)
    w = nd.gaussian_filter(wet.astype(np.float32), s)
    m = nd.gaussian_filter(np.where(wet, F.z, 0), s) / np.maximum(w, 1e-3)
    f = np.clip((F.z - deep + 2) / 2, 0, 1) * (F.z < .5)            # full effect above -7 m, none below -9 m
    return Raster(F.z * (1 - f) + m * f, F.x0, F.y0, F.dx, F.dy)


def nodes(F, E, x, y, size):
    """Depth for mesh nodes: averaged over about a third of the local mesh width, so nothing between nodes is missed or doubled."""
    levels = [0, 15, 30, 60, 120, 240, 480]
    s = np.clip(np.asarray(size) * .35, 0, 480)
    def pyramid(R):
        return [R.at(x, y, nd.gaussian_filter(R.z, (l / R.dy, l / R.dx)) if l else None) for l in levels]
    fine, coarse = np.array(pyramid(F)), np.array(pyramid(E))
    k = np.interp(s, levels, range(len(levels)))
    i = np.minimum(k.astype(int), len(levels) - 2); f = k - i; n = np.arange(len(x))
    pick = lambda P: P[i, n] * (1 - f) + P[i + 1, n] * f
    edge = np.minimum.reduce([x - F.x0, F.x0 + (F.z.shape[1] - 1) * F.dx - x, y - F.y0, F.y0 + (F.z.shape[0] - 1) * F.dy - y])
    w = np.clip(edge / 500, 0, 1)
    return pick(fine) * w + pick(coarse) * (1 - w)


SPOTS = json.loads((ROOT / "engine/spots.json").read_text()) + [{"id": "monte-clerigo", "lat": 37.3405, "lon": -8.8560, "facing": 290, "region": "west"}]

if __name__ == "__main__":
    F, E, ok = merged()
    print("fine", F.z.shape, F.dx, F.dy, "LiDAR cells", ok.mean())
    for s in SPOTS:
        px, py = xy(s["lon"], s["lat"]); a = math.radians(s["facing"])
        d = np.arange(-100, 1501, 10)
        X, Y = px + d * math.sin(a), py + d * math.cos(a)
        z = F.at(X, Y); has = F.at(X, Y, ok.astype(np.float32)); e = E.at(X, Y)
        at = lambda h: next((int(q) for q, v in zip(d, z) if q > 0 and v < h), None)
        last = max([int(q) for q, v in zip(d, has) if v > .5] or [0])
        print(f"{s['id']:<18} 5 m at {at(-5)}  7 m at {at(-7)}  10 m at {at(-10)}  LiDAR out to {last} m, z there {F.at([px + last * math.sin(a)], [py + last * math.cos(a)])[0]:.1f}; coarse-fine in 3-10 m {np.mean((e - z)[(z < -3) & (z > -10) & (has > .5)]):+.1f}")
