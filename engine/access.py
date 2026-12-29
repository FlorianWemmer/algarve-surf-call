"""Roads, car parks and the walk to the sand for the 3D scene.  python3 engine/access.py  writes data/geo/access.json and adds
the beaches without a village to data/geo/coast-osm.json. Needs the internet once: OpenStreetMap through Overpass, kept in data/raw/osm.

Metres in the frame of data/geo/beachmaps.json: [to the right, out to sea] seen from the sand, from the point in engine/spots.json.
walk: from the car park to dry sand, the cheapest way over the survey, on mapped paths wherever there are some.
drive: from the edge of the survey to the car park. through: roads on which cars pass. stalls: [right, out, heading], those of
the car park first. Positions of single cars, lamps and trees between mapped things are illustrative.
"""
import gzip, heapq, json, math, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW, FILE, TOWNS = ROOT / "data/raw/osm", ROOT / "data/geo/access.json", ROOT / "data/geo/coast-osm.json"
KX, KY = 111320 * math.cos(math.radians(37.1)), 110960      # as engine/beachmap.py
N, STEP = 81, 20                                            # the survey: cells and their size
EDGE, CELL = 780, 4                                         # metres from the marker, size of a cell of the search
WIDTH = {"motorway": 9, "trunk": 9, "primary": 8, "secondary": 7, "tertiary": 6, "unclassified": 5, "residential": 5.5, "living_street": 4.5, "service": 3.5, "pedestrian": 5}
CARS = {**{k: 1 for k in ("motorway", "trunk", "primary", "secondary", "tertiary")}, "unclassified": 1.3, "residential": 1.6, "living_street": 2, "service": 7, "track": 12}
DRAWN = 4.5                                                 # narrower ones are not drawn as a road, no traffic there
STALL, LANE = (2.6, 5.0), 6.0
NEAREST = 8                                                 # stalls kept free for those who are seen arriving


def overpass(spot):
    file = RAW / f"{spot['id']}.json"
    if not file.exists():
        near = f"(around:1150,{spot['lat']},{spot['lon']})"
        kinds = ("way{0}[highway];way{0}[amenity=parking];way{0}[building];node{0}[natural=tree];node{0}[highway=street_lamp];").format(near)
        body = urllib.parse.urlencode({"data": f"[out:json][timeout:90];({kinds});out tags geom;"}).encode()
        request = urllib.request.Request("https://overpass-api.de/api/interpreter", body, {"User-Agent": "algarve-surf-call"})
        for wait in (15, 30, 60, None):
            try:
                with urllib.request.urlopen(request, timeout=120) as answer:
                    data = answer.read()
                json.loads(data)
                break
            except (OSError, ValueError):
                if wait is None:
                    raise
                time.sleep(wait)
        RAW.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)
    return json.loads(file.read_text(encoding="utf-8"))["elements"]


def chance(*seed):
    """The same number between 0 and 1 for the same place, on every run and computer."""
    x = math.sin(sum(v * k for v, k in zip(seed, (12.9898, 78.233, 37.719)))) * 43758.5453
    return x - math.floor(x)


def inside(p, ring):
    hit = False
    for (x, y), (u, v) in zip(ring, ring[1:] + ring[:1]):
        if (y > p[1]) != (v > p[1]) and p[0] < (u - x) * (p[1] - y) / (v - y) + x:
            hit = not hit
    return hit


def off(p, a, b):
    """Distance from a point to a segment."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)))
    return math.dist(p, (a[0] + t * dx, a[1] + t * dy))


def thin(line, tolerance):
    if len(line) < 3:
        return line
    k = max(range(1, len(line) - 1), key=lambda i: off(line[i], line[0], line[-1]))
    if off(line[k], line[0], line[-1]) <= tolerance:
        return [line[0], line[-1]]
    return thin(line[:k + 1], tolerance)[:-1] + thin(line[k:], tolerance)


def along(line, step, start=0.):
    """Points every `step` metres with the direction of the line there."""
    left = start
    for a, b in zip(line, line[1:]):
        size = math.dist(a, b)
        while left < size:
            t = left / size
            yield (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])), ((b[0] - a[0]) / size, (b[1] - a[1]) / size)
            left += step
        left -= size


class Place:
    def __init__(self, spot, heights, sea):
        a = math.radians(spot["facing"])
        self.id, self.c, self.s, self.grid, self.map = spot["id"], math.cos(a), math.sin(a), heights, sea          # as drawn: without the sand added since
        self.turn = lambda lat, lon: self.frame((lon - spot["lon"]) * KX, (lat - spot["lat"]) * KY)
        self.houses, self.roads, self.paths, self.lots, self.trees, self.lamps = [], [], [], [], [], []
        for w in overpass(spot):
            tags = w.get("tags", {})
            if w["type"] == "node":
                (self.trees if tags.get("natural") == "tree" else self.lamps).append(self.turn(w["lat"], w["lon"]))
                continue
            line, kind = [self.turn(p["lat"], p["lon"]) for p in w["geometry"]], tags.get("highway")
            if "building" in tags:
                self.houses.append((line[:-1], tags))
            elif tags.get("amenity") == "parking" and tags.get("parking", "surface") in ("surface", "street_side"):
                self.lots.append((line[:-1], tags))
            elif tags.get("tunnel") in (None, "no") and tags.get("area") != "yes" and kind:
                if kind in WIDTH and kind != "pedestrian":
                    self.roads.append((line, kind, w["geometry"]))
                elif kind == "track":
                    self.paths.append((line, 1.05, w["geometry"]))
                elif kind in ("path", "footway", "steps", "pedestrian", "cycleway", "bridleway"):
                    self.paths.append((line, 1, None))

    def frame(self, east, north):
        return self.c * east - self.s * north, self.s * east + self.c * north

    def height(self, p):
        """Metres above the mean sea, on the two triangles of a cell the scene draws."""
        east, north = self.c * p[0] + self.s * p[1], self.c * p[1] - self.s * p[0]
        x, y = east / STEP + 40, north / STEP + 40
        if not (0 <= x < N - 1 and 0 <= y < N - 1):
            return None
        i, u, v, g = int(y) * N + int(x), x % 1, y % 1, self.grid
        return .1 * (g[i] * (1 - u - v) + g[i + 1] * u + g[i + N] * v if u + v <= 1 else g[i + N + 1] * (u + v - 1) + g[i + 1] * (1 - v) + g[i + N] * (1 - u))

    def slope(self, p, d=6):
        h = [self.height((p[0] + x, p[1] + y)) for x, y in ((d, 0), (-d, 0), (0, d), (0, -d))]
        return 9 if None in h else math.hypot(h[0] - h[1], h[2] - h[3]) / 2 / d

    # ---------- on foot ----------
    def walk(self, home):
        """Cheapest way from dry sand near the peak to every cell, then back from the best car park."""
        size = 2 * EDGE // CELL
        cell = lambda p: (int((p[0] + EDGE) // CELL), int((p[1] + EDGE) // CELL))
        middle = lambda i, j: ((i + .5) * CELL - EDGE, (j + .5) * CELL - EDGE)
        ok = lambda i, j: 0 <= i < size and 0 <= j < size
        easy, wall = {}, set()
        for line, cost, _ in self.paths + [(line, 1.15, 0) for line, kind, _ in self.roads if kind not in ("motorway", "trunk", "primary")]:
            for p, _ in along(line, 1.5):
                easy[cell(p)] = min(cost, easy.get(cell(p), 9))
        for ring, _ in self.houses:
            xs, ys = zip(*ring)
            for i in range(cell((min(xs), 0))[0], cell((max(xs), 0))[0] + 1):
                for j in range(cell((0, min(ys)))[1], cell((0, max(ys)))[1] + 1):
                    if (i, j) not in easy and inside(middle(i, j), ring):
                        wall.add((i, j))

        cost = {}
        def price(k):
            if k not in cost:
                p = middle(*k)
                h, grade = self.height(p), self.slope(p)
                cost[k] = math.inf if h is None or k in wall or h < (-.3 if k in easy else .4) else easy[k] + .6 * max(0, grade - .5) if k in easy \
                    else 1.5 + 6 * max(0, grade - .12) + 80 * max(0, grade - .45)
            return cost[k]

        shore = self.map["shore"]
        west, east = min(x for x, _ in shore) - 5, max(x for x, _ in shore) + 5
        best, before, heap = {}, {}, []
        # A point wave has no sand below it: there people start where the beach map lets them out.
        for goal, reach, low, high, steep in ((home, 170, 1.4, 3.4, .2), (home, 170, 1.2, 4.6, .3), (self.map["in"][0], 90, 1.2, 5, .5)):
            for i in range(size):
                for j in range(size):
                    p = middle(i, j)
                    if abs(p[0] - goal) > reach or not west < p[0] < east or min(off(p, a, b) for a, b in zip(shore, shore[1:])) > (60 if low > 1.3 else 130):
                        continue
                    h = self.height(p)
                    if h is not None and low < h < high and self.slope(p) < steep:
                        best[i, j] = .7 * abs(p[0] - goal)
                        heap.append((best[i, j], (i, j)))
            if heap:
                break
        heapq.heapify(heap)
        moves = [(i, j, math.hypot(i, j) * CELL) for i in (-2, -1, 0, 1, 2) for j in (-2, -1, 0, 1, 2) if math.gcd(i, j) == 1]
        while heap:
            far, k = heapq.heappop(heap)
            if far > best[k]:
                continue
            for i, j, d in moves:
                n = k[0] + i, k[1] + j
                if ok(*n) and (new := far + d * (price(k) + price(n)) / 2) < best.get(n, math.inf):
                    best[n], before[n] = new, k
                    heapq.heappush(heap, (new, n))
        # The car park of the beach guide where it lies on the survey, otherwise the one with the shortest walk.
        options = []
        for ring, tags in self.lots:
            if tags.get("access") in ("private", "customers", "no"):
                continue
            stalls = self.stalls(ring)
            if len(stalls) < 4:
                continue
            for x, y, _ in stalls:
                if (far := best.get(cell((x, y)))) is not None:
                    guide = min(math.dist((x, y), self.map["park"]), 150)
                    options.append((far + 3 * guide, len(options), (x, y), ring))
        if options:
            _, _, start, ring = min(options)
        else:
            near = [k for k in best if math.dist(middle(*k), self.map["park"]) < 60]
            if not near:
                return None
            k = min(near, key=lambda k: math.dist(middle(*k), self.map["park"]))
            start, ring = middle(*k), None
        k, line = cell(start), [start]
        while k in before:
            k = before[k]
            line.append(middle(*k))
        return thin(line, 2.2), ring

    # ---------- cars ----------
    def stalls(self, ring):
        """Rows of cars in a mapped car park: along its longest side, with room to drive between them."""
        a, b = max(zip(ring, ring[1:] + ring[:1]), key=lambda e: math.dist(*e))
        size = math.dist(a, b)
        u = (b[0] - a[0]) / size, (b[1] - a[1]) / size
        v = -u[1], u[0]
        local = [((x - a[0]) * u[0] + (y - a[1]) * u[1], (x - a[0]) * v[0] + (y - a[1]) * v[1]) for x, y in ring]
        if sum(q for _, q in local) < 0:
            v, local = (-v[0], -v[1]), [(p, -q) for p, q in local]
        left, right = min(p for p, _ in local), max(p for p, _ in local)
        deep, (w, l), out = max(q for _, q in local), STALL, []
        rows, at = [], .2
        while at + l <= deep + .8:
            rows.append((at + l / 2, 1 if len(rows) % 2 == 0 else -1))
            at += l + (LANE if len(rows) % 2 else .3)
        for q, look in rows:
            p = left + w / 2 + .3
            while p < right:
                corners = [(p + i * w / 2, q + j * l / 2) for i in (-.8, .8) for j in (-.8, .8)]
                if all(inside(k, local) for k in corners):
                    x, y = a[0] + p * u[0] + q * v[0], a[1] + p * u[1] + q * v[1]
                    h = self.height((x, y))
                    # A mapped car park can include the road that runs through it.
                    clear = all(off((x, y), s, t) >= WIDTH[kind] / 2 + l / 2 + .3 for line, kind, _ in self.roads for s, t in zip(line, line[1:]))
                    if clear and h is not None and h > 1.5 and self.slope((x, y)) < .36:
                        out.append((x, y, math.atan2(-look * v[0], look * v[1])))
                p += w
        return out

    def network(self, traffic=False):
        nodes, places = {}, {}
        for line, kind, raw in self.roads + [(line, "track", raw) for line, _, raw in self.paths if raw]:
            if traffic and WIDTH.get(kind, 0) < DRAWN:
                continue
            keys = [(round(p["lat"] * 1e6), round(p["lon"] * 1e6)) for p in raw]
            places.update(zip(keys, line))
            for a, b, p, q in zip(keys, keys[1:], line, line[1:]):
                if max(map(abs, p + q)) > EDGE:
                    continue
                d = math.dist(p, q) * CARS.get(kind, 3)
                nodes.setdefault(a, []).append((b, d))
                nodes.setdefault(b, []).append((a, d))
        return nodes, places

    def drives(self, goal):
        """The way from the edge of the survey to the car park, and roads that pass through."""
        nodes, places = self.network()
        if not nodes:
            return [], [], []

        def reach(start, nodes=nodes):
            far, back, heap = {start: 0}, {}, [(0, start)]
            while heap:
                d, k = heapq.heappop(heap)
                if d > far[k]:
                    continue
                for n, step in nodes[k]:
                    if d + step < far.get(n, math.inf):
                        far[n], back[n] = d + step, k
                        heapq.heappush(heap, (d + step, n))
            return far, back

        def chain(back, k):
            out = [k]
            while k in back:
                k = back[k]
                out.append(k)
            return out

        line = lambda keys, places: thin([places[k] for k in keys], .7)

        rim = lambda k: max(map(abs, places[k])) > EDGE - 170
        # Skip pieces of road that end before they reach any other.
        for start in sorted(nodes, key=lambda k: math.dist(places[k], goal)):
            far, back = reach(start)
            if any(map(rim, far)):
                break
        ends = sorted((d - 1.2 * max(map(abs, places[k])), k) for k, d in far.items() if rim(k) and math.dist(places[k], goal) > 160) or sorted((-d, k) for k, d in far.items())
        keys = chain(back, ends[0][1])
        drive, lanes, through = line(keys, places), [], []
        nodes, streets = self.network(traffic=True)
        # The last part often follows a lane that is not drawn with the town.
        fresh = True
        for a, b in zip(keys, keys[1:]):
            if any(n == b for n, _ in nodes.get(a, [])):
                fresh = True
                continue
            if fresh:
                lanes.append([places[a]])
            lanes[-1].append(places[b])
            fresh = False
        places = streets
        streets = [k for k in nodes if rim(k)]
        for k in streets[::max(1, len(streets) // 12)]:
            far, back = reach(k, nodes)
            for n in streets:
                if n in far and math.dist(places[k], places[n]) > 650:
                    way = line(chain(back, n), places)
                    size = sum(map(math.dist, way, way[1:]))
                    through.append((far[n] / size + size / 4000, way))
        picks = []
        for _, way in sorted(through, key=lambda t: t[0]):
            if len(picks) < 2 and all(max(min(off(p, a, b) for a, b in zip(o, o[1:])) for p, _ in along(way, 40)) > 90 for o in picks):
                picks.append(way)
        return drive, picks, [thin(l, .4) for l in lanes if sum(map(math.dist, l, l[1:])) > 60]

    def kerbside(self):
        """Cars, lamps and trees along the streets between houses."""
        cars, lamps, trees = [], list(self.lamps), list(self.trees)
        walls = [(ring, sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)) for ring, _ in self.houses]
        lanes = [(line, WIDTH[kind]) for line, kind, _ in self.roads]

        def free(p, room, road=0.):
            if self.height(p) is None or self.height(p) < 2 or self.slope(p) > .25:
                return False
            for ring, x, y in walls:
                if math.dist(p, (x, y)) < 60 and (inside(p, ring) or min(off(p, a, b) for a, b in zip(ring, ring[1:] + ring[:1])) < room):
                    return False
            return all(off(p, a, b) >= w / 2 + road for line, w in lanes for a, b in zip(line, line[1:]) if math.dist(p, a) < 90 + math.dist(a, b))

        def town(p):
            return sum(math.dist(p, (x, y)) < 45 for _, x, y in walls) >= 3

        for line, kind, _ in self.roads:
            if kind in ("residential", "living_street", "unclassified", "tertiary"):
                for (x, y), (u, v) in along(line, 6.4, 5):
                    q = WIDTH[kind] / 2 + 1.05
                    p = x - v * q, y + u * q
                    if max(map(abs, p)) < EDGE - 10 and chance(*p) < .34 and town(p) and free(p, 1.4, .8):
                        cars.append((*p, math.atan2(u, -v)))
            if kind not in ("service", "motorway", "trunk"):
                for (x, y), (u, v) in along(line, 34, 12):
                    q = WIDTH[kind] / 2 + .7
                    p = x + v * q, y - u * q
                    if max(map(abs, p)) < EDGE - 10 and town(p) and free(p, .5, .5) and all(math.dist(p, o) > 20 for o in lamps):
                        lamps.append(p)
        for ring, x, y in walls:
            if chance(x, y, 3) < .30:
                a = 6.283 * chance(x, y, 5)
                r = max(math.dist((x, y), p) for p in ring) + 2.5
                p = x + r * math.cos(a), y + r * math.sin(a)
                if max(map(abs, p)) < EDGE - 10 and free(p, 1.6, 1.5):
                    trees.append(p)
        return cars, lamps, trees

    # ---------- roofs and streets, in the format of coast-osm.json ----------
    def town(self):
        ways, tall = [], {"praia-da-rocha": 7, "vau": 4, "meia-praia": 3}.get(self.id, 2)
        flat = lambda line: [round(10 * v) for p in line for v in (self.c * p[0] + self.s * p[1], self.c * p[1] - self.s * p[0])]
        near = lambda line: any(math.hypot(*p) < 750 for p in line)
        for line, kind, _ in self.roads:
            if near(line):
                ways.append([-WIDTH[kind], *flat(thin(line, .4))])
        for ring, tags in self.houses:
            area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2
            if not near(ring) or area < 12:
                continue
            number = lambda key: float("".join(c for c in tags.get(key, "") if c in "0123456789.") or 0)
            flats = tags["building"] in ("apartments", "hotel") or area > 330 and tags["building"] in ("yes", "residential")
            floors = number("building:levels") or (tall if flats else 1 if area < 60 or tags["building"] in ("garage", "hut", "kiosk", "shed", "roof") else 1 + (chance(*ring[0]) < .55))
            ways.append([round(min(60, number("height") or 3 * floors + .3), 1), *flat(ring)])
        return ways


def build():
    spots = json.loads((ROOT / "engine/spots.json").read_text(encoding="utf-8"))
    maps = json.loads((ROOT / "data/geo/beachmaps.json").read_text(encoding="utf-8"))
    towns = json.loads(TOWNS.read_text(encoding="utf-8"))
    mapped = {id for key, t in towns.items() if not t.get("generated") for id in t["offsets"]}
    with gzip.open(ROOT / "data/geo/terrain_heights.json.gz", "rt", encoding="utf-8") as f:
        heights = json.load(f)["beaches"]
    import beachmap
    seats, out = beachmap.lineups(maps), {}
    whole = lambda line: [[round(x), round(y)] for x, y in line]
    for spot in spots:
        id = spot["id"]
        place = Place(spot, heights[id], maps[id])
        found = place.walk(seats[id]["home"])
        walk, ring = found or ([], None)
        lots = sorted((r for r, _ in place.lots), key=lambda r: math.dist(r[0], walk[0] if walk else (0, 0)))
        mine = sorted(place.stalls(ring), key=lambda s: math.dist(s[:2], walk[0])) if ring else []
        rest = [s for r in lots if r is not ring for s in place.stalls(r) if chance(*s) < .62]
        drive, through, lanes = place.drives(walk[0]) if walk else ([], [], [])
        cars, lamps, trees = place.kerbside()
        middle = lambda p: math.dist(p[:2], walk[0] if walk else (0, 0))
        parked = mine[:NEAREST] + [s for s in mine[NEAREST:] if chance(*s) < .72][:70] + sorted(rest, key=middle)[:60] + sorted(cars, key=middle)[:70]
        close = [p for p in trees if math.hypot(*p) < 760]
        lot = NEAREST + sum(chance(*s) < .72 for s in mine[NEAREST:][:70]) if len(mine) > NEAREST else len(mine)
        out[id] = {"walk": whole(walk), "drive": whole(drive), "through": [whole(t) for t in through], "lanes": [[[round(x, 1), round(y, 1)] for x, y in l] for l in lanes], "own": min(NEAREST, len(mine)), "lot": lot,
                   "stalls": [[round(x, 1), round(y, 1), round(a, 2)] for x, y, a in parked],
                   "lamps": whole(sorted(lamps, key=middle)[:80]), "trees": whole(sorted(close, key=middle)[:140])}
        if id not in mapped and (ways := place.town()):
            towns[id] = {"generated": True, "offsets": {id: [0, 0]}, "ways": ways}
        length = lambda line: round(sum(map(math.dist, line, line[1:])))
        print(f"{id:18} walk {length(walk):4} m, drive {length(drive):4} m, through {[length(t) for t in through]}, {len(parked)} cars, {len(lamps)} lamps, {len(trees)} trees, "
              f"steepest {max((place.slope(p) for p, _ in along(walk, 5)), default=0):.2f}, ends at {walk[-1] if walk else None}", flush=True)
    return out, towns


def write(file, data):
    file.write_text("{\n" + ",\n".join(f'"{k}":{json.dumps(v, separators=(",", ":"))}' for k, v in data.items()) + "\n}\n", encoding="utf-8")
    print(file.name, file.stat().st_size, "bytes")


if __name__ == "__main__":
    access, towns = build()
    write(FILE, access)
    write(TOWNS, towns)
