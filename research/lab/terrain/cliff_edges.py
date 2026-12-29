"""Bake dry cliff-edge midpoints from the archived 2011 coastal LiDAR.

From the repo root with NumPy installed, run
python research/lab/terrain/cliff_edges.py data/geo/cliff_edges.json.gz
"""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np

MSL_DM = 24  # Survey zero to mean sea level, as in common.py.


def edges(grid, heights, origin, lidar):
    # Horizontal, vertical and NE/SW diagonal edge midpoints in the same
    # triangulation as headlands(). Retain original posts and wet edges.
    n = grid["n"]
    h = np.asarray(heights).reshape(n, n)
    row, col = np.mgrid[:2*n-1, :2*n-1]
    a = h[(row+1)//2, col//2]
    b = h[row//2, (col+1)//2]
    use = (np.minimum(a, b) >= 25) & (np.abs(a-b) >= 70)
    row, col, a, b = row[use], col[use], a[use], b[use]
    lat, lon = origin
    scale = grid["cell_m"] / 2
    north = (row-n+1)*scale
    east = (col-n+1)*scale
    # Cell centres in the survey frame (research/lab/terrain/common.py).
    y = (lat + north/110960 - lidar["lat0"]) / lidar["step"] - .5
    x = (lon + east/(111320*np.cos(np.radians(lat))) - lidar["lon0"]) / lidar["step"] - .5
    j, i = np.floor(y).astype(int), np.floor(x).astype(int)
    fy, fx = y-j, x-i
    z = lidar["mean_dm"]
    valid = (j >= 0) & (j+1 < z.shape[0]) & (i >= 0) & (i+1 < z.shape[1])
    j, i = j.clip(0, z.shape[0]-2), i.clip(0, z.shape[1]-2)
    value = np.zeros(len(i))
    for dy in (0, 1):
        for dx in (0, 1):
            sample = z[j+dy, i+dx]
            valid &= sample != -32768
            value += sample * (fx if dx else 1-fx) * (fy if dy else 1-fy)
    # Decimetres above MSL. Avoid new local extrema on a surveyed edge.
    value = np.clip(np.rint(value-MSL_DM), np.minimum(a, b), np.maximum(a, b)).astype(int)
    keep = valid & (np.abs(value-.5*(a+b)) >= 10)
    index = (row*(2*n-1)+col)[keep]
    return np.column_stack((np.diff(index, prepend=0), value[keep])).ravel().tolist()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    geo = Path("data/geo")
    with gzip.open(geo/"terrain_heights.json.gz", "rt", encoding="utf8") as file:
        grid = json.load(file)
    beaches = json.loads((geo/"terrain.json").read_text(encoding="utf8"))["beaches"]
    with np.load("data/archive/seafloor_lidar_2011.npz") as src:
        lidar = {key: src[key] for key in ("mean_dm", "step", "lat0", "lon0")}
    samples = {key: edges(grid, h, beaches[key]["origin"], lidar) for key, h in grid["beaches"].items()}
    args.output.write_bytes(gzip.compress(json.dumps(samples, separators=(",", ":")).encode(), mtime=0))


if __name__ == "__main__":
    main()
