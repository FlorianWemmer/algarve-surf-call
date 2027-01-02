"""Plane geometry, and what each beach can see of the sea.

After moving a spot or changing its `facing`:  python3 engine/geometry.py
works out again from the real coastline: data/geo/bays.json (shape of each bay; view: distance to land every 2 degrees, None = open sea)
and wrap.json (share of Atlantic swell that gets round the cape).
"""
import json, math, sys
from functools import lru_cache

from trip import COMPACT, ROOT, read

KX, KY = 111.32 * math.cos(math.radians(37.1)), 110.96        # km per degree
MAP_SCALE = 14.0                                              # pixels per km on the coast map
RANGE_KM = 9.0                                                # shelter further away is already in the wave model
STEP = 2


def lerp(x, pts):
    """Piecewise linear through [(x, y), ...], flat outside."""
    if x <= pts[0][0]:
        return pts[0][1]
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        if x <= x2:
            return y1 + (y2 - y1) * (x - x1) / (x2 - x1)
    return pts[-1][1]


def angdiff(a, b):
    return (a - b + 180) % 360 - 180


def total(values):
    """Added one by one: newer versions of sum() add more exactly, older ones and JavaScript do not."""
    t = 0.0
    for x in values:
        t += x
    return t


# ---------- shelter ----------
SPREAD = [(5, 30), (9, 22), (13, 16), (18, 13)]   # degrees either side of the main direction, by period
BEND = [(6, 6), (10, 12), (14, 19), (18, 24)]     # longer periods bend further round headlands
BAYS = read("data/geo/bays.json")
_sheltered = {}


@lru_cache(maxsize=None)
def _beam(direction, period):
    """Energy of a train every 2 degrees, and its sum."""
    sigma = math.hypot(lerp(period, SPREAD), lerp(period, BEND))
    w = [math.exp(-.5 * (angdiff(2 * j, direction) / sigma) ** 2) for j in range(180)]
    return w, total(w)


@lru_cache(maxsize=None)
def _open(id, facing, end):
    """[(place in the beam, cos, sin of the angle to the shore normal)] of the open sea in front of a beach, or of one end of its bay."""
    view = BAYS[id]["ends"][end] if end else BAYS[id]["view"]
    angles = ((j, angdiff(2 * j, facing)) for j, land in enumerate(view) if land is None)
    return [(j, math.cos(math.radians(a)), math.sin(math.radians(a))) for j, a in angles if abs(a) < 90]


def sheltered(spot, direction, period, end=None):
    """(angle to the shore normal, share of height) of what the land lets through of a train. + comes from the right, seen from the sand.
    Energy counts where the sea is open, weighted by how squarely it meets the beach."""
    key = spot["id"], end, direction % 360, period
    if key not in _sheltered:
        w, whole = _beam(direction % 360, period)
        sea = _open(spot["id"], spot["facing"], end)
        x, y = total(w[j] * c for j, c, _ in sea), total(w[j] * s for j, _, s in sea)
        _sheltered[key] = math.atan2(y, x) if x or y else 0.0, math.sqrt(total(w[j] * c ** .5 for j, c, _ in sea) / whole)
    return _sheltered[key]


# ---------- the plane ----------
def xy(lon, lat):
    """Kilometres east and north."""
    return (lon + 8.9) * KX, (lat - 37.0) * KY


def project(lon, lat):
    """Pixels on the coast map (data/geo/basemap.json)."""
    return (lon + 9.175) * KX * MAP_SCALE, (37.362 - lat) * KY * MAP_SCALE


def simplify(pts, tol):
    """Douglas-Peucker. tol in the units of pts."""
    keep, stack = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        length = dx * dx + dy * dy
        best, at = 0, None
        for i in range(a + 1, b):
            x, y = pts[i]
            t = max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / length)) if length else 0
            d = math.hypot(x - x1 - t * dx, y - y1 - t * dy)
            if d > best:
                best, at = d, i
        if best > tol:
            keep.add(at)
            stack += [(a, at), (at, b)]
    return [pts[i] for i in sorted(keep)]


def hits(px, py, segs, bearing):
    """Distance in km to the nearest land along a compass bearing, or None."""
    ux, uy = math.sin(math.radians(bearing)), math.cos(math.radians(bearing))
    near = None
    for x1, y1, x2, y2 in segs:
        ex, ey = x2 - x1, y2 - y1
        den = ux * ey - uy * ex
        if abs(den) < 1e-12:
            continue
        wx, wy = x1 - px, y1 - py
        t, s = (wx * ey - wy * ex) / den, (wx * uy - wy * ux) / den
        if t > 0 and 0 <= s <= 1 and (near is None or t < near):
            near = t
    return near


def on_land(px, py, segs):
    return sum((y1 > py) != (y2 > py) and px < x1 + (py - y1) * (x2 - x1) / (y2 - y1) for x1, y1, x2, y2 in segs) % 2 == 1


# ---------- after moving a spot ----------
# Height ratio against the angle inside the shadow of a headland, random waves (Goda 1978); negative = in the open.
GODA = [(-40, 1.0), (-20, .95), (0, .70), (15, .50), (30, .32), (45, .20), (60, .12), (75, .08), (90, .05), (105, .04), (120, .03)]
# Share of offshore height in the wave cell nearest the shore, by swell direction, five winters
NEAR_FROM = (225, 260, 292, 307, 327)
NEAR = {"SW": (1, .92, .82, .77, .69), "S1": (1, .92, .82, .77, .69), "S2": (1, .86, .71, .64, .55), "S3": (1, .50, .32, .28, .25),
        "S4": (1, .49, .28, .22, .18), "S5": (1, .49, .28, .21, .17), "S6": (1, .49, .28, .21, .16)}
MEASURED_BAYS = {"arrifana": (2050, 1340), "salema": (1300, 1235), "cabanas-velhas": (835, 715)}      # shoreline, chord in m (Loureiro et al. 2012)


def wrap_table(spot, view):
    """[[swell direction, share of its height]]: halfway between diffraction alone and the wave model's share in the nearest cell."""
    edge = max(i * STEP for i, d in enumerate(view) if d is None and 90 <= i * STEP <= 320)
    near = list(zip(NEAR_FROM, NEAR[spot["cell"]]))
    return [[d, round((lerp(d - edge, GODA) * min(1, lerp(d, near))) ** .5, 2)] for d in (230, 250, 270, 290, 300, 310, 320, 330, 345)]


def bay(spot, shore, view, land, slope, gap):
    """Scale, headlands and the view from both ends. Left and right as seen from the sand."""
    px, py = xy(spot["lon"], spot["lat"])
    f = math.radians(spot["facing"])
    sea, right = (math.sin(f), math.cos(f)), (math.cos(f), -math.sin(f))
    start = min(range(len(shore)), key=lambda i: math.hypot(shore[i][0] - px, shore[i][1] - py))
    walk = {}
    for step in (1, -1):                                          # 4 km of shore either way: (m walked, m to the right, m out to sea)
        d, i, path = 0.0, start, []
        while 0 <= i + step < len(shore) and d < 4:
            d += math.dist(shore[i], shore[i + step])
            i += step
            x, y = shore[i][0] - shore[start][0], shore[i][1] - shore[start][1]
            path.append((1000 * d, 1000 * (x * right[0] + y * right[1]), 1000 * (x * sea[0] + y * sea[1])))
        walk["right" if path[min(15, len(path) - 1)][1] > 0 else "left"] = path

    def tip(path, need, drop):
        """The first headland that sticks out this far before the coast falls back."""
        best = (0, 0, 0)
        for p in path:
            if p[2] > best[2]:
                best = p
            elif best[2] >= need and best[2] - p[2] > drop:
                break
        return best

    outcrop, headland = ({e: tip(walk[e], *size) for e in ("left", "right")} for size in ((50, 5), (80, 25)))
    scales = [(t["left"][0] + t["right"][0]) ** 2 / 100 / math.dist(t["left"][1:], t["right"][1:]) for t in (outcrop, headland)]
    line, chord = MEASURED_BAYS.get(spot["id"], (0, 1))
    aside, ends = {}, {}
    for e, t in outcrop.items():                                  # two thirds of the way to the first outcrop, at the depth of the spot
        aside[e] = max(-500, min(500, .67 * t[1])) / 1000
        x, y = px + aside[e] * right[0], py + aside[e] * right[1]
        for _ in range(20):
            if not on_land(x, y, land):
                break
            x, y = x + .05 * sea[0], y + .05 * sea[1]
        ends[e] = view(x, y)
    return {"scale": round(line * line / 100 / chord or math.sqrt(scales[0] * scales[1]), 1), "tip": {e: round(t[2]) for e, t in headland.items()},
            "slope": slope, "gap": gap, "width": round(1000 * (aside["right"] - aside["left"])), "view": view(px, py), "ends": ends}


def main():
    coast = read("data/geo/coastline.json")
    shore = [xy(*p) for p in max(coast["chains"], key=len)]
    lines = [simplify([xy(*p) for p in c], .012) for c in coast["chains"] + [r for r in coast["rings"] if len(r) > 25]]
    segs = [(*a, *b) for c in lines for a, b in zip(c, c[1:])]
    m = max(lines, key=len)
    ring = m + [(400, m[-1][1]), (400, 400), (m[0][0], 400), m[0]]      # the mainland, closed far inland
    land = [(*a, *b) for a, b in zip(ring, ring[1:])]

    def view(x, y):
        found = [hits(x, y, segs, b) for b in range(0, 360, STEP)]
        return [None if d is None or d > RANGE_KM else round(d, 2) for d in found]

    spots = read("engine/spots.json")
    bad = [s["id"] for s in spots if on_land(*xy(s["lon"], s["lat"]), land)]
    if bad:
        sys.exit(f"on land, fix lat/lon first: {bad}")
    slopes = {b["id"]: (b.get("slope") or {}).get("low") for b in read("data/geo/sandbanks.json")["beaches"]}
    # "gap" (deep, shallow or none: the gaps between the banks on satellite pictures) is kept: change it in bays.json itself
    bays = {s["id"]: bay(s, shore, view, land, slopes.get(s["id"]) or .025, BAYS.get(s["id"], {"gap": "none"})["gap"]) for s in spots}
    wraps = {s["id"]: {"share": wrap_table(s, bays[s["id"]]["view"])} for s in spots if s["region"] != "west"}
    for name, data in (("wrap", wraps), ("bays", bays)):
        (ROOT / f"data/geo/{name}.json").write_text(json.dumps(data, **COMPACT), encoding="utf-8")
    for id, b in bays.items():
        print(f"{id:<18} open {STEP * b['view'].count(None):>3} deg  bay scale {b['scale']:5.1f}  headlands {b['tip']}  ends {b['width']} m apart")


if __name__ == "__main__":
    main()
