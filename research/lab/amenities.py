"""Project a local Overpass export for the 3D coast, without network access.

Run python research/lab/amenities.py export.json with the JSON from this query.

[out:json][timeout:90][bbox:36.992,-8.997,37.308,-8.515];
(
  nwr["amenity"~"^(cafe|restaurant|ice_cream|bar|bench|fast_food|waste_basket|drinking_water|bicycle_parking|shelter|fountain)$"];
  node["highway"="street_lamp"];
  node["tourism"="information"];
);
out center;
"""
import json, math, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "engine"))
from geometry import xy
from trip import COMPACT, ROOT, read

FOOD = {"cafe", "restaurant", "ice_cream", "bar", "fast_food"}
FURNITURE = {"bench", "waste_basket", "drinking_water", "bicycle_parking", "shelter", "fountain"}


def locations(elements):
    # A node with an exact position wins over the centre of a mapped building.
    for item in sorted(elements, key=lambda e: (e["type"] != "node", e["type"], e["id"])):
        tags = item.get("tags", {})
        kind = tags.get("amenity")
        if tags.get("highway") == "street_lamp":
            kind = "street_lamp"
        elif tags.get("tourism") == "information" and tags.get("information") in ("board", "map"):
            kind = "information"
        elif kind not in FOOD and kind not in FURNITURE:
            continue
        point = item.get("center", item)
        yield kind, xy(point["lon"], point["lat"])


def local(spot, places):
    """Metres in the same rotated frame as the roads in townRoads()."""
    x0, y0 = xy(spot["lon"], spot["lat"])
    angle = math.radians(spot["facing"])
    c, s = math.cos(angle), math.sin(angle)
    kept = []
    for kind, (u, v) in places:
        e, n = 1000 * (u - x0), 1000 * (v - y0)
        if math.hypot(e, n) > 650:
            continue
        x, z = round(c * e - s * n, 1), round(-29 - s * e - c * n, 1)
        # Food venues can have both a building outline and an entrance node.
        gap = 6 if kind in FOOD or kind == "street_lamp" else 2
        if any((other == kind or kind in FOOD and other in FOOD) and math.hypot(x - a, z - b) < gap
               for other, a, b in kept):
            continue
        kept.append([kind, x, z])
    return sorted(kept, key=lambda p: math.hypot(p[1], p[2] + 29))


if __name__ == "__main__":
    data = json.loads(Path(sys.argv[1]).read_bytes())
    if data.get("remark") or not data.get("elements"):
        raise ValueError("Empty or incomplete Overpass export")
    places = list(locations(data["elements"]))
    result = {spot["id"]: local(spot, places) for spot in read("engine/spots.json")}
    (ROOT / "data/geo/amenities.json").write_text(json.dumps(result, **COMPACT) + "\n", encoding="utf-8")
