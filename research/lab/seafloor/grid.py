"""EMODnet depth grid -> regular 100 m grid in local km coordinates (same projection as engine/geometry.py)."""
import math, sys
from pathlib import Path
import numpy as np, tifffile

ROOT = Path(__file__).resolve().parent.parent
sys.path.append(str(ROOT / "engine"))
from geometry import KX, KY, xy                     # noqa: E402

TIF = ROOT / "dl/emodnet/emodnet__mean.tif"
CELL = .1                                            # km
MSL = 2.0                                            # mean sea level above lowest tide (LAT), Lagos/Sagres


def raw():
    """z (m, up, LAT), lon of columns, lat of rows (north to south)."""
    p = tifffile.TiffFile(TIF).pages[0]
    a = p.tags["ModelTransformationTag"].value
    z = p.asarray().astype(float)
    return z, a[3] + a[0] * (np.arange(z.shape[1]) + .5), a[7] + a[5] * (np.arange(z.shape[0]) + .5)


def sample(z, fi, fj):
    """Bilinear at fractional row, column."""
    i = np.clip(fi.astype(int), 0, z.shape[0] - 2); j = np.clip(fj.astype(int), 0, z.shape[1] - 2)
    u, v = fi - i, fj - j
    return (z[i, j] * (1 - u) + z[i + 1, j] * u) * (1 - v) + (z[i, j + 1] * (1 - u) + z[i + 1, j + 1] * u) * v


def grid():
    """depth (m below mean sea level, negative = land) on [iy, ix], and x0, y0 in km."""
    z, lon, lat = raw()
    x0, y0 = xy(lon[1], lat[-2]); x1, y1 = xy(lon[-2], lat[1])
    X, Y = np.meshgrid(np.arange(x0, x1, CELL), np.arange(y0, y1, CELL))
    fj = (X / KX - 8.9 - lon[0]) / (lon[1] - lon[0]); fi = (Y / KY + 37.0 - lat[0]) / (lat[1] - lat[0])
    return MSL - sample(z, fi, fj), x0, y0


def blur(a, s):
    if s <= 0:
        return a
    r = int(3.5 * s + 1); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    p = np.pad(a, r, mode="edge")
    p = np.apply_along_axis(np.convolve, 0, p, k, "valid")
    return np.apply_along_axis(np.convolve, 1, p, k, "valid")


def smooth(h, sigma_km, floor=1.0):
    """Gaussian smoothing over water only, so cliffs do not make the water beside them shallow."""
    wet = (h > 0).astype(float)
    s = sigma_km / CELL
    w = blur(wet, s) if s > 0 else wet
    out = blur(np.where(h > 0, np.maximum(h, floor), 0), s) / np.maximum(w, 1e-6)
    return np.where(w > .02, np.maximum(out, floor), floor)
