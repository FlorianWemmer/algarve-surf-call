"""Extract the isolated shoal at Arrifana Point from the archived 2011 LiDAR.

From repo root with NumPy: python research/lab/terrain/stack_grid.py data/geo/arrifana_shoal.json
"""
import argparse
import json
import math
from pathlib import Path

import numpy as np


def extract():
    beach = json.loads(Path("data/geo/terrain.json").read_text(encoding="utf8"))["beaches"]["arrifana-point"]
    rock = next(r for r in beach["rocks"] if "outline OSM 1255800801" in r["from"])
    lat, lon = beach["origin"]
    kx, ky = 111320 * math.cos(math.radians(lat)), 110960
    with np.load("data/archive/seafloor_lidar_2011.npz") as src:
        mean = src["mean_dm"]
        step, lat0, lon0 = (float(src[k]) for k in ("step", "lat0", "lon0"))
    # Follow 8-connected cells above chart datum, starting inside the rock.
    # Keep a full submerged cell on each side so no cut faces are exposed.
    x, y = rock["xy"]
    seed = (int((lon + x/kx - lon0)/step), int((lat + y/ky - lat0)/step))
    todo, seen = [seed], {seed}
    while todo:
        i, j = todo.pop()
        if len(seen) > 500 or not (0 < i < mean.shape[1]-1 and 0 < j < mean.shape[0]-1):
            raise ValueError("Expected an isolated shoal")
        for a in range(i-1, i+2):
            for b in range(j-1, j+2):
                if mean[b, a] > 0 and (a, b) not in seen:
                    seen.add((a, b))
                    todo.append((a, b))
    xs, ys = zip(*seen)
    i0, j0, i1, j1 = min(xs)-1, min(ys)-1, max(xs)+1, max(ys)+1
    # Only include this connected group. Missing samples or unrelated
    # dry cells outside the submerged perimeter must not add geometry.
    dm = []
    for j in range(j0, j1+1):
        for i in range(i0, i1+1):
            value = int(mean[j, i])
            if value == -32768:
                raise ValueError("Incomplete shoal survey")
            dm.append(value-24 if value <= 0 or (i, j) in seen else None)
    if max(h for h in dm if h is not None) != round(rock["top_m"]*10):
        raise ValueError("Check the rock height and survey datum")
    return dict(x=round((lon0+(i0+.5)*step-lon)*kx, 3), y=round((lat0+(j0+.5)*step-lat)*ky, 3),
                dx=round(step*kx, 5), dy=round(step*ky, 5), n=i1-i0+1, dm=dm)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.parse_args().output.write_text(json.dumps(extract(), separators=(",", ":"))+"\n",
                                          encoding="utf8", newline="\n")
