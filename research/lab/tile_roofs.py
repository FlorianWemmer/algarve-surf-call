"""Run python research/lab/tile_roofs.py after refreshing towns.py or coast-osm.json.

Offline bake requires Pillow, py_straight_skeleton==0.1.0 and shapely==2.1.2.
Uses the checked-in DGT crops and OSM outlines. No network or CI dependency.
See data/geo/LICENSE.md for sources and limitations.
"""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw
from shapely import Polygon, constrained_delaunay_triangles
from py_straight_skeleton import compute_skeleton

from towns import CENTRES


def tile_colour(photo, points, centre):
    """Take the median clay colour inside the footprint, away from its eaves."""
    east, north = centre
    uv = [(math.floor(512+2*(x-east)), math.floor(512-2*(y-north))) for x, y in points]
    w, h = photo.size
    if any(x < 0 or x >= w or y < 0 or y >= h for x, y in uv):
        return None
    x0, y0 = map(min, zip(*uv))
    x1, y1 = map(max, zip(*uv))
    tile = photo.crop((x0, y0, x1+1, y1+1))
    outline = [(x-x0, y-y0) for x, y in uv]
    mask = Image.new('1', tile.size)
    draw = ImageDraw.Draw(mask)
    draw.polygon(outline, fill=1)
    draw.line(outline + [outline[0]], fill=0, width=5)
    total, hits = 0, []
    for y in range(tile.height):
        for x in range(tile.width):
            if mask.getpixel((x, y)):
                r, g, b = tile.getpixel((x, y))
                total += 1
                if r-g > 24 and g-b > 5 and r > 100:
                    hits.append((r, g, b))
    if total < 20 or 3*len(hits) < 2*total:
        return None
    return [sorted(channel)[len(hits)//2] for channel in zip(*hits)]


def hipped(points):
    """Raise a shared vertex for each interior event of the straight skeleton."""
    footprint = Polygon(points)
    if not footprint.is_valid or not 16 <= footprint.area <= 1000:
        return None
    order = list(range(len(points)))
    if not footprint.exterior.is_ccw:
        order.reverse()
    skeleton = compute_skeleton([points[i] for i in order], holes=[])
    pitch = min(.34, 1.8 / max(n.time for n in skeleton.nodes))
    ridges = [[round(n.position.x, 3), round(n.position.y, 3), round(pitch*n.time, 3)]
              for n in skeleton.nodes[len(points):]]
    coords = points + [(x, y) for x, y, _ in ridges]
    lookup = {p: i for i, p in enumerate(coords)}
    if len(lookup) != len(coords):
        return None
    order.extend(range(len(points), len(coords)))
    triangles = []
    area = 0
    for ids in skeleton.get_faces():
        face = Polygon([coords[order[i]] for i in ids])
        if not face.is_valid or not footprint.covers(face):
            return None
        for triangle in constrained_delaunay_triangles(face).geoms:
            area += triangle.area
            triangles.extend(lookup[p] for p in triangle.exterior.coords[:-1])
    if not math.isclose(area, footprint.area):
        return None
    return [ridges, triangles]


def tile_roofs(photo, ways, centre):
    roofs = {}
    for size, *xy in ways:
        if size <= 0:
            continue
        points = [(x/10, y/10) for x, y in zip(xy[::2], xy[1::2])]
        colour = tile_colour(photo, points, centre)
        if colour:
            roof = hipped(points)
            if roof:
                roofs[",".join(map(str, xy))] = [*roof, colour]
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
