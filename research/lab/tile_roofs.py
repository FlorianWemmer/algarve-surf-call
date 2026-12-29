"""Run python research/lab/tile_roofs.py after refreshing towns.py or coast-osm.json.

Uses the checked-in DGT crops and OSM outlines. No network or CI dependency.
See data/geo/LICENSE.md for sources and limitations.
"""
import json
import math
from pathlib import Path

from PIL import Image

from towns import CENTRES


def tile_roofs(photo, ways, centre):
    """Fit illustrative hips only to simple rectangles with interior red tile."""
    east, north = centre
    roofs = {}
    for size, *points in ways:
        if size <= 0 or len(points) != 8:
            continue
        p = [complex(x, y) * .1 for x, y in zip(points[::2], points[1::2])]
        edges = [p[(i+1) % 4] - p[i] for i in range(4)]
        if min(map(abs, edges)) < 4 or max(map(abs, edges)) > 35:
            continue
        # A consistent turn within 9 degrees of square excludes concavity.
        turns = [edges[i] / edges[i-1] for i in range(4)]
        if any(t.imag * turns[0].imag <= 0 or abs(t.real) > .15 * abs(t) for t in turns):
            continue
        hits = 0
        for u in (.25, .5, .75):
            for v in (.25, .5, .75):
                q = (1-u)*((1-v)*p[0]+v*p[1]) + u*((1-v)*p[3]+v*p[2])
                x, y = math.floor(512+2*(q.real-east)), math.floor(512-2*(q.imag-north))
                if 0 <= x < 1024 and 0 <= y < 1024:
                    r, g, b = photo.getpixel((x, y))
                    hits += r-g > 24 and g-b > 5 and r > 100
        if hits < 7:
            continue
        # Place the ridge along the longest wall. Use the complete footprint
        # as key so that a later OSM edit invalidates this fit automatically.
        first = max(range(4), key=lambda i: abs(edges[i]))
        width = min(abs(edges[first-1]), abs(edges[(first+1) % 4]))
        inset = min(.45, .5*width / abs(edges[first]))
        rise = min(1.8, .17*width)
        roofs[",".join(map(str, points))] = [first, round(inset, 4), round(rise, 2)]
    return roofs


def main():
    geo = Path("data/geo")
    areas = json.loads((geo / "coast-osm.json").read_text(encoding="utf8"))
    roofs = {}
    for key, centre in CENTRES.items():
        with Image.open(Path("web/land/towns") / f"{key}.webp") as photo:
            if photo.size != (1024, 1024):
                raise ValueError(f"Unexpected village crop size for {key}")
            roofs[key] = tile_roofs(photo.convert("RGB"), areas[key]["ways"], centre)
    (geo / "tile-roofs.json").write_text(json.dumps(roofs, separators=(",", ":")) + "\n", encoding="utf8", newline="\n")


if __name__ == "__main__":
    main()
