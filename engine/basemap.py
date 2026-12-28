"""Coast + main roads -> data/geo/basemap.json, SVG paths in map pixels. Run once.

Needs a roads file from OpenStreetMap (Overpass API: ways with highway=motorway|trunk|primary|secondary, "out geom"),
passed as the only argument. The finished basemap.json is included, so this is only for changing the map frame.

Map frame: x grows east, y grows south, SCALE pixels per km. project() is shared with the page builder.
"""
import json, math, sys
from pathlib import Path
from geometry import KX, KY, simplify

ROOT = Path(__file__).resolve().parent.parent
SCALE = 14.0
LON0, LAT0 = -9.175, 37.362            # top left
W, H = 1330, 692


def project(lon, lat):
    return (lon - LON0) * KX * SCALE, (LAT0 - lat) * KY * SCALE


def path(pts, close=False):
    out, last = [], None
    for x, y in pts:
        p = (round(x, 1), round(y, 1))
        if p != last:
            out.append(p)
        last = p
    return "M" + "L".join(f"{x:g} {y:g}" for x, y in out) + ("Z" if close else "")


def main(roads):
    c = json.loads((ROOT / "data/geo/coastline.json").read_text(encoding="utf-8"))
    main_line = simplify([project(*p) for p in max(c["chains"], key=len)], 0.35)
    land = main_line + [(W + 400, main_line[-1][1]), (W + 400, -400), (main_line[0][0], -400)]
    isles = [simplify([project(*p) for p in r], 0.3) for r in c["rings"] if len(r) > 60 and r[0][0] > -8.1]
    e = json.loads(Path(roads).read_text(encoding="utf-8"))["elements"]
    keep = {"A 22", "EN 125", "EN125", "EN 268", "ER 268", "EN 120", "IC 4"}
    lines = []
    for w in e:
        ref = w["tags"].get("ref", "")
        if any(r in keep for r in ref.split(";")):
            pts = simplify([project(p["lon"], p["lat"]) for p in w["geometry"]], 0.5)
            if all(-20 < x < 555 and -20 < y < H for x, y in pts):
                lines.append(pts)
    towns = {"Aljezur": (-8.79, 37.319), "Carrapateira": (-8.888, 37.189), "Vila do Bispo": (-8.905, 37.083), "Lagos": (-8.70, 37.112)}
    out = {"towns": [[n, *(round(v) for v in project(*p))] for n, p in towns.items()], "w": W, "h": H, "land": path(land, True) + "".join(path(r, True) for r in isles if len(r) > 3),
           "roads": "".join(path(p) for p in lines)}
    (ROOT / "data/geo/basemap.json").write_text(json.dumps(out), encoding="utf-8")
    print({k: len(v) if isinstance(v, str) else v for k, v in out.items()})


if __name__ == "__main__":
    main(sys.argv[1])
