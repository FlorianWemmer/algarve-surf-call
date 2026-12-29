"""Bake regional land elevations with NumPy and Pillow.

From the repo root:
python research/lab/terrain/regional_relief.py research/lab/terrain/mapzen.png web/terrain.png

The input is the original 512 px Mapzen EU-DEM raster. The coastal
EMODnet 2011 LiDAR uses the same 2.4 m datum offset as stack_grid.py.
Source credits in research/sea_preview.md and data/geo/LICENSE.md.
"""
import argparse
import math
from pathlib import Path

import numpy as np
from PIL import Image


def bake(source):
    with Image.open(source) as image:
        if image.mode != "L" or image.size != (512, 512):
            raise ValueError("Expected the original 512 px grayscale Mapzen terrain")
        size = 1024
        metres = np.array(image.resize((size, size), Image.Resampling.BILINEAR), dtype=float) * 4

    with np.load("data/archive/seafloor_lidar_2011.npz") as data:
        step, west, south = (float(data[k]) for k in ("step", "lon0", "lat0"))
        dm = data["mean_dm"][::-1]  # north up
    north = south + dm.shape[0] * step
    east = west + dm.shape[1] * step
    # Same WGS84 pixel edges as web/algarve.jpg. Only sample complete
    # target pixels inside the survey extent.
    x0, y0 = -9.002, 37.61
    dx, dy = .84 / size, .67 / size
    left = max(0, math.ceil((west - x0) / dx))
    top = max(0, math.ceil((y0 - north) / dy))
    right = min(size, math.floor((east - x0) / dx))
    bottom = min(size, math.floor((y0 - south) / dy))
    crop = ((x0 + left*dx - west) / step, (north - y0 + top*dy) / step,
            (x0 + right*dx - west) / step, (north - y0 + bottom*dy) / step)

    def average(samples):
        raster = Image.fromarray(np.ascontiguousarray(samples, dtype=np.float32))
        return np.asarray(raster.resize((right-left, bottom-top), Image.Resampling.BOX, box=crop))

    # Surveyed water contributes zero to this land-only mesh. Keep the
    # original relief in proportion to missing cells within each footprint.
    valid = dm != -32768
    land = np.maximum(0., dm.astype(float) * .1 - 2.4)
    region = metres[top:bottom, left:right]
    region[:] = region * (1 - average(valid)) + average(land)
    return Image.fromarray(np.clip(np.rint(metres / 4), 0, 255).astype(np.uint8))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Refresh the regional terrain raster")
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.source.resolve() == args.output.resolve():
        parser.error("Keep the Mapzen source separate from the output")
    bake(args.source).save(args.output, optimize=True)
