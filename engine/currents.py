"""How hard the water moves at each beach, which way, and where it goes out. Built from published formulas, tests and sources in research/currents.md.

current(spot, trains, face, tide, wind) -> {"along", "out", "pulse", "where", "word", "say", ...}, speeds in m/s
  along    push along the beach in the line-up, + is to the right as seen from the beach
  out      the outward flow where it is strongest. "where": left end / right end / both ends / middle channels / spread
  pulse    what that flow can reach for some minutes, mostly after big sets
  word     weak / noticeable / strong / dangerous, for somebody on a board: under .5, .5 to .9, .9 to 1.3, from 1.3 m/s. Weak is not safe: every surf beach can pull people out.
           For somebody learning "noticeable" is already too strong (LEARN)
  swim     rip index 1 to 5 for swimmers and beginners in the white water

1 along    waves arriving at an angle drive a current: Komar 1979, as in the US Coastal Engineering Manual II-4-40. Plus wind drift, 3% of the wind
2 out      the strongest of three, never the sum
   channel    more waves break on the bank than in the gap, water piles up and runs out there: Castelle et al. 2025
   headland   the current along the beach hits a headland and is turned out to sea: Scott et al. 2016
   sheltered  water runs from the end with big waves to the end behind a headland (Loureiro et al. 2012 at Arrifana), slowed by friction
3 bay      small bay, big surf: one or two rips empty the whole bay. Short 1999, checked at Arrifana by Loureiro et al. 2012
4 tide     strongest around low, stronger while the tide drops

rebuild the bay shapes after moving a spot:  python3 engine/currents.py bays
"""
import json, math, sys
from pathlib import Path

from model import G, SPREAD, angdiff, lerp

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "data/geo/bays.json"
BAYS = json.loads(FILE.read_text(encoding="utf-8")) if FILE.exists() else {}
PATHS = ROOT / "data/geo/swellpaths.json"
_paths = None

SETS = 1.016            # face of the set waves / significant breaker height: 0.8 x 1.27, as sizes are defined in model.py
KOMAR = 1.17            # current half way through the surf = this x sqrt(g x rms height) x sin x cos of the angle at breaking
BREAK = .42             # rms height / depth where waves break (Thornton & Guza 1983)
SETUP = .16             # water piled up by breaking, per metre of height lost (Castelle et al. 2025, eq. 1)
RANDOM = .23            # breaker index in the same paper
BAR = {"west": -3.0, "sagres": -2.0, "south": -2.0}      # bank top against mean sea level: fitted there -3 m, -2 m did nearly as well
GAP = {"deep": 2.0, "shallow": .7, "none": .2}            # m below the bank top. Theirs: best 6.5, but 2 m did as well (r .75 against .77) and lets the flow level off
MEASURED = .7           # frictionless formula -> measured speed: 0.50 m/s at Duck wants .5, 0.8 m/s at Biscarrosse wants .9
FRICTION = .003         # bottom drag in the surf: the usual order of magnitude, not measured here
PULSE = 2.0             # headland rips swing to 2-3 x their mean within the hour (Mouragues et al. 2021), channel rips pulse too
EBB = 1.15              # rips run 20-45% stronger on the ebb than on the flood (Bruneau et al. 2014)
DRIFT = .03             # surface drift per wind speed
WORDS = ("weak", "noticeable", "strong", "dangerous")
HOLD = (.5, .9, 1.3)    # the words for somebody on a board (Florian, 30 Dec 2026: "not that bad, not a reason to flag everything"): .5 is our mark for tired arms,
                        # no study measured them; recreational surfers race 400 m at .9, rested (7 people, 452 s, PMC6915460); 1.3 nobody holds, as in load().
                        # Swimmers are in danger from .2 (Moulton et al. 2017), a surfer on a board is not. The formula is good to a factor of 1.5
CROSS = (.64, 99, 99)   # a gap you can paddle out of sideways, the way surfers get out: .64 is where lifeguards start calling it moderate (Castelle et al. 2025, .91 x MEASURED)
LEARN = 1               # from this word on the current is too strong for somebody learning (.5 m/s, the same bar as before 30 Dec 2026): recommend.pulls()
HUGE = 2.5              # significant breaker height from which New Zealand's lifeguard forecast is at its top level whatever the beach and tide
SIDES = ("left", "right")
WAY = ("north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west")

_seen = {}


def _towards(key, view, facing, direction, period):
    """(angle to the shore normal, share of height) of what is left of a train once the land has cut it. + comes from the right."""
    k = (key, round(direction / 3), round(period))
    if k not in _seen:
        direction, period = 3 * k[1], k[2]                    # the middle of the bin, so the order of calls does not matter
        sigma = math.hypot(lerp(period, SPREAD), lerp(period, [(6, 6), (10, 12), (14, 19), (18, 24)]))        # as in model.exposure
        x = y = got = tot = 0.0
        for j, land in enumerate(view):
            a = angdiff(2 * j, facing)
            w = math.exp(-.5 * (angdiff(2 * j, direction) / sigma) ** 2)
            tot += w
            if land is None and abs(a) < 90:
                x += w * math.cos(math.radians(a)); y += w * math.sin(math.radians(a))
                got += w * math.cos(math.radians(a)) ** .5
        _seen[k] = (math.atan2(y, x) if x or y else 0.0, math.sqrt(got / tot))
    return _seen[k]


def _incident_sine(spot, depth, period, direction):
    """Snell from deep water to breaking depth, positive from the right."""
    key = spot["id"]
    a, _ = _towards(key, BAYS[key]["view"], spot["facing"], direction, period)
    return math.sin(a) * min(1.0, math.sqrt(G * depth) * 2 * math.pi / (G * period))


def incidence(spot, row, *, scene=False):
    """Scene only. Flux-weighted direction and between-train spread in degrees."""
    hb = row["face"] / SETS
    if row["gone"] or hb <= .1:
        return None
    depth = hb / math.sqrt(2) / BREAK
    trains = [(h*h*t, math.asin(_incident_sine(spot, depth, t, d)), t) for h, t, d in row["parts"] if h > 0 and t > 0]
    if not trains:
        return None
    mean = math.atan2(sum(w*math.sin(a) for w, a, _ in trains), sum(w*math.cos(a) for w, a, _ in trains))
    flux = sum(w for w, _, _ in trains)
    spread = math.sqrt(sum(w*(a-mean)**2 for w, a, _ in trains) / flux)
    angles = [round(math.degrees(mean), 2), round(math.degrees(spread), 2)]
    if scene and len(trains) > 1:
        # The strongest other train supplies the offshore interference component.
        power, angle, period = sorted(trains, reverse=True)[1]
        if round(power/flux, 4):
            angles.append([round(period, 2), round(math.degrees(angle), 2), round(power/flux, 4)])
    return angles


def paths():
    """The points between the sea and the beaches, traced over the sea floor (data/geo/swellpaths.json). Map only, never the forecast."""
    global _paths
    if _paths is None:
        _paths = json.loads(PATHS.read_text(encoding="utf-8")) if PATHS.exists() else {"dirs": [], "periods": [], "points": []}
    return _paths


def between(swell):
    """[height, from] of one swell ([height, period, from] at sea) at each traced point: the share of its height that gets there and the
    direction it then comes from, read between the traced directions and periods. None where nothing arrives."""
    p = paths()
    if not p["points"]:
        return []
    h, t, d = swell
    i = int(d // 10) % 36, int(d // 10 + 1) % 36
    fd = d / 10 - int(d // 10)
    T = p["periods"]
    t = min(T[-1], max(T[0], t))
    j = min(len(T) - 2, sum(1 for x in T[1:-1] if x <= t))
    ft = (t - T[j]) / (T[j + 1] - T[j])
    out = []
    for q in p["points"]:
        k = x = y = 0.0
        for a, wa in ((i[0], 1 - fd), (i[1], fd)):
            for b, wb in ((j, 1 - ft), (j + 1, ft)):
                s, f = q["share"][a][b], q["from"][a][b]
                k += wa * wb * s
                if f is not None:
                    x += wa * wb * s * s * math.cos(math.radians(f))
                    y += wa * wb * s * s * math.sin(math.radians(f))
        out.append(None if k < .03 or not (x or y) else [round(10 * h * k), round(math.degrees(math.atan2(y, x))) % 360])
    return out


def swells(spots, rows, points):
    """Scene only. The one or two swells of an hour for the coast map: [[height, period, from] at the main point, [height, from] per point, [height, from] per beach,
    [height, from] per point traced between them (between())].

    points: {name: trains} as model.arriving() uses them: open Atlantic at W1 to W4 and SW, what else runs in the bays at S1 to S6. rows: {id: hour}.
    Trains within 25 degrees and a quarter of the period count as one swell and add their energy. The second one is there from half a metre and
    four tenths of the first. Heights in decimetres, whole degrees, None where the forecast has nothing."""
    near = lambda a, b: abs((a[2] - b[2] + 180) % 360 - 180) <= 25 and max(a[1], b[1]) <= 1.25 * min(a[1], b[1])

    def one(parts):
        e = sum(h * h for h, _, _ in parts)
        x, y = (sum(h * h * f(math.radians(d)) for h, _, d in parts) for f in (math.cos, math.sin))
        return math.sqrt(e), sum(h * h * t for h, t, _ in parts) / e, math.degrees(math.atan2(y, x)) % 360

    def told(trains):
        """The trains of one point as swells, the strongest first."""
        left, out = sorted(trains, key=lambda p: -p[0] ** 2 * p[1]), []
        while left:
            first = left[0]
            out.append(one([p for p in left if near(p, first)]))
            left = [p for p in left if not near(p, first)]
        return out

    east = lambda d: 60 <= d < 215                                                             # these the points in the bays see first, all others the open sea off the west coast
    found = [s for s in told(points.get("W3") or []) if not east(s[2])] + [s for s in told(points.get("SW") or []) if east(s[2])]
    found.sort(key=lambda s: -s[0] ** 2 * s[1])
    out = []
    for s in found[:1] + [s for s in found[1:] if s[0] >= max(.5, .4 * found[0][0])][:1]:
        # The same swell elsewhere: turned by up to 45 degrees, with the period a third longer or shorter. Of the two swells it belongs to the nearer one.
        same = lambda p: abs((p[2] - s[2] + 180) % 360 - 180) <= 45 and max(p[1], s[1]) <= 1.33 * min(p[1], s[1])
        off = lambda p: abs((p[2] - s[2] + 180) % 360 - 180) / 45 + abs(math.log(p[1] / s[1])) / .3
        at, beach = [], []
        for name, trains in points.items():
            mine = min((p for p in told(trains) if same(p)), key=off, default=None) if name[0] != "S" or name == "SW" or east(s[2]) else None
            at.append(None if not trains or name[0] == "S" and name != "SW" and not east(s[2]) else [round(10 * mine[0]), round(mine[2]) % 360] if mine else [0, round(s[2]) % 360])
        for spot in spots:
            r = rows[spot["id"]]
            parts = [p for p in r["parts"] if p[0] > 0 and same(p)]
            if r["gone"] or not parts:
                beach.append(None)
                continue
            full = .39 * G ** .2 * sum(h * h * t for h, t, _ in r["parts"]) ** .4            # face height without the cut for short sea; what we learned about the beach counts for its swell too
            h, t, d = one(parts)
            depth = max(.1, r["face"] / SETS) / math.sqrt(2) / BREAK
            turn = math.degrees(math.asin(_incident_sine(spot, depth, t, d)))
            beach.append([round(10 * h * min(2, max(.4, r["face"] / full)) ** 1.25), round(spot["facing"] + turn) % 360])
        out.append([[round(s[0], 1), round(s[1], 1), round(s[2]) % 360], at, beach, between(s)])
    return out


def _channel(hb, level, region, gap):
    """Outward flow through a gap this much deeper than the bank."""
    lost = lambda depth: max(0.0, hb - RANDOM * max(.1, depth)) ** 2 / hb
    bank = level - BAR[region]
    return MEASURED * math.sqrt(2 * G * SETUP * max(0.0, lost(bank) - lost(bank + gap)))


def current(spot, trains, face, tide, wind):
    """trains: [(height, period, direction)] from model.arriving. face: set waves in m.
    tide: (0 low to 1 high, metres above mean sea level, +1 rising or -1 falling), or only the first. wind: (km/h, gust, from-direction)."""
    frac, level, trend = tide if isinstance(tide, (tuple, list)) else (tide, 2.2 * (tide - .5), 0)
    bay, region = BAYS[spot["id"]], spot["region"]
    facing, hb = spot["facing"], max(0.0, face) / SETS
    flow = angle = lee = 0.0
    if hb > .1 and trains:
        rms, depth = hb / math.sqrt(2), hb / math.sqrt(2) / BREAK
        push = low = flux = 0.0
        for h, t, d in trains:
            f = h * h * t
            s = _incident_sine(spot, depth, t, d)
            ends = [_towards(f"{spot['id']}/{e}", bay["ends"][e], facing, d, t)[1] for e in SIDES]
            r = (ends[1] - ends[0]) / max(max(ends), 1e-9)                                    # + the right end gets more
            push += f * s * math.sqrt(1 - s * s); low += f * r; flux += f
        angle, lee = push / flux, low / flux
        if region != "west":
            lee = math.copysign(1 - math.sqrt(1 - min(1, abs(lee))), lee)                     # around the cape the shadow is softer than straight rays say
        flow = -KOMAR * math.sqrt(G * rms) * angle
    drift = -DRIFT * wind[0] / 3.6 * math.cos(math.radians(angdiff(wind[2], facing + 90)))
    along = flow + drift

    rips = {}
    if hb > .1:
        cells = bay["scale"] / hb                                                             # under 8 one circulation fills the bay, over 19 headlands hardly matter
        open_ = lerp(cells, [(8, 1), (19, 0)]) * lerp(hb, [(2, 0), (3, 1)])                      # and only big surf digs its own way out
        gap = GAP[bay["gap"]]
        rips["middle channels"] = _channel(hb, level, region, gap + (GAP["deep"] - gap) * open_)
        width, ebb = depth / bay["slope"], EBB if trend < 0 else 1 / EBB if trend > 0 else 1
        end = SIDES[along > 0]
        turned = lerp(bay["tip"][end] / width, [(.5, 0), (1.25, 1)])
        rips[f"{end} end"] = abs(along) * turned * lerp(frac, [(0, 1), (1, .6)])              # Anglet: high tide leaves 0.6 of it in big surf
        quiet = SIDES[lee < 0]
        if bay["tip"][quiet] >= 80:
            v = MEASURED * math.sqrt(2 * G * SETUP * hb * abs(lee) / (1 + 2 * FRICTION * bay["width"] / (depth / 2)))
            rips[f"{quiet} end"] = max(rips.get(f"{quiet} end", 0), v)
        rips = {k: v * ebb for k, v in rips.items()}
    else:
        cells = 99.0
    out = max(rips.values(), default=0.0)
    where = max(rips, key=rips.get) if out >= .1 else "spread"
    if where == "middle channels":
        where = PLACE.get(spot["id"]) or ("spread" if bay["gap"] == "none" else where)        # water runs out everywhere a little, but no gap to point at
    if where.endswith("end") and min(rips.get("left end", 0), rips.get("right end", 0)) >= .7 * out:
        where = "both ends"

    step = lambda v, marks: sum(v >= m for m in marks)
    level_ = max(step(max(abs(along), *(v for k, v in rips.items() if k.endswith("end"))) if rips else abs(along), HOLD),
                 step(rips.get("middle channels", 0), CROSS))
    if hb > HUGE:                                                                             # big surf: never "weak", and the bar for learners always
        level_ = max(level_, 2 if out >= HOLD[1] else LEARN)
    word = WORDS[level_]
    return {"along": round(along, 2), "out": round(out, 2), "pulse": round(PULSE * out, 2), "where": where, "word": word,
            "whole_bay": cells < 8 and hb >= 2, "swim": swim(hb, frac, bay["gap"] != "none"), "rips": {k: round(v, 2) for k, v in rips.items()}, "say": say(spot, along, out, where, word, frac)}


def swim(hb, frac, bars):
    """Rip index 1 (low) to 5 for people without a board: breaker height, tide, bars or none. Caught 98% of 8,911 rescues in New Zealand (Stokes et al. 2026)."""
    return 1 if hb <= .5 else 5 if hb > HUGE else 2 + (hb > 1) + (bars and frac < .3)


def load(c):
    """The current on the 0 to 3 scale of spots.json: 1 = noticeable (.5 m/s), 2 = strong (.9), 3 = nobody holds it (1.3).

    model.fit takes the larger of this and the guides' value for the beach, so a formula can only add caution, never remove it."""
    return lerp(max(abs(c["along"]), c["out"]), [(.2, 0), (.5, 1), (.9, 2), (1.3, 3)])


def say(spot, along, out, where, word, frac):
    """One short sentence for people."""
    side = SIDES[along > 0]
    way = WAY[round((spot["facing"] + (90 if along > 0 else -90)) % 360 / 45) % 8]
    push = f"pushes {side} ({way})" if abs(along) >= .2 else "little push along the beach"
    pull = {"middle channels": "goes out through the gaps", "both ends": "goes out at both ends", "spread": "seeps out all along, no fixed place"}.get(where, f"goes out at the {where}")
    if out < .1:
        pull = "little going out"
    more = {"weak": "still watch for rips", "noticeable": "check your mark on land", "strong": "go with it and paddle across, not against it", "dangerous": "faster than anybody can paddle"}[word]
    return f"{word.capitalize()} current: {push}, {pull}{', worst around low tide' if out > abs(along) and frac > .5 else ''}; {more}."


# ---------- bay shapes from the coastline ----------
PUBLISHED = {"arrifana": (2050, 1340), "salema": (1300, 1235), "cabanas-velhas": (835, 715)}     # shoreline and chord in m, Loureiro et al. 2012


def bays():
    from geometry import RANGE_KM, STEP, hits, on_land, simplify, xy
    coast = json.loads((ROOT / "data/geo/coastline.json").read_text(encoding="utf-8"))
    line = [xy(*p) for p in max(coast["chains"], key=len)]
    lines = [simplify([xy(*p) for p in c], .012) for c in coast["chains"] + [r for r in coast["rings"] if len(r) > 25]]
    segs = [(*a, *b) for c in lines for a, b in zip(c, c[1:])]
    m = max(lines, key=len)
    ring = m + [(400, m[-1][1]), (400, 400), (m[0][0], 400), m[0]]
    land = [(*a, *b) for a, b in zip(ring, ring[1:])]
    seen = ROOT / "data/geo/sandbanks.json"                             # slopes from satellite waterlines; without the file .025
    sand = {b["id"]: b for b in json.loads(seen.read_text(encoding="utf-8"))["beaches"]} if seen.exists() else {}
    out = {}
    for s in json.loads((ROOT / "engine/spots.json").read_text(encoding="utf-8")):
        px, py = xy(s["lon"], s["lat"])
        f = math.radians(s["facing"])
        sea, right = (math.sin(f), math.cos(f)), (math.cos(f), -math.sin(f))
        i0 = min(range(len(line)), key=lambda i: math.hypot(line[i][0] - px, line[i][1] - py))
        walk = {}
        for step in (1, -1):
            d, i, path = 0.0, i0, []
            while 0 <= i + step < len(line) and d < 4:
                d += math.dist(line[i], line[i + step]); i += step
                x, y = line[i][0] - line[i0][0], line[i][1] - line[i0][1]
                path.append((1000 * d, 1000 * (x * right[0] + y * right[1]), 1000 * (x * sea[0] + y * sea[1])))
            walk[SIDES[path[min(15, len(path) - 1)][1] > 0]] = path

        def tip(path, need, drop):                                # first headland that sticks out this far before the coast falls back
            best = (0, 0, 0)
            for p in path:
                if p[2] > best[2]:
                    best = p
                elif best[2] >= need and best[2] - p[2] > drop:
                    break
            return best
        size = []
        for need, drop in ((50, 5), (80, 25)):                    # first outcrop, main headland: the truth in the published bays lies between
            l, r = tip(walk["left"], need, drop), tip(walk["right"], need, drop)
            size.append(((l[0] + r[0]) ** 2 / 100 / math.dist(l[1:], r[1:]), l, r))
        scale = math.sqrt(size[0][0] * size[1][0])
        if s["id"] in PUBLISHED:
            a, b = PUBLISHED[s["id"]]
            scale = a * a / 100 / b
        view = lambda x, y: [None if (d := hits(x, y, segs, b)) is None or d > RANGE_KM else round(d, 2) for b in range(0, 360, STEP)]
        ends = {}
        for e, t in zip(SIDES, size[0][1:]):                      # two thirds of the way to the first outcrop, at the depth of the spot
            a = max(-500, min(500, .67 * t[1])) / 1000
            x, y = px + a * right[0], py + a * right[1]
            for _ in range(20):
                if not on_land(x, y, land):
                    break
                x, y = x + .05 * sea[0], y + .05 * sea[1]
            ends[e] = (view(x, y), a)
        sl = (sand.get(s["id"], {}).get("slope") or {}).get("low") or .025
        out[s["id"]] = {"scale": round(scale, 1), "tip": {e: round(t[2]) for e, t in zip(SIDES, size[1][1:])}, "slope": sl, "gap": GAPS[s["id"]],
                        "width": round(1000 * (ends["right"][1] - ends["left"][1])), "view": view(px, py), "ends": {e: v[0] for e, v in ends.items()}}
        print(f"{s['id']:<18} bay scale {scale:5.1f}  headlands {out[s['id']]['tip']}  ends {out[s['id']]['width']} m apart  slope {sl}")
    FILE.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")


# Gaps in the banks, 28 satellite pictures up to 26 December 2026 (facts/sandbanks_report.md). Open west beaches never count as "none": one storm can cut a gap.
GAPS = {"arrifana": "shallow", "arrifana-point": "none", "vale-figueira": "deep", "bordeira": "deep", "carrapateira-left": "none", "amado": "deep", "cordoama": "deep", "castelejo": "deep",
        "ponta-ruiva": "shallow", "telheiro": "deep", "beliche": "deep", "tonel": "deep", "mareta": "none", "martinhal": "none", "barranco": "none", "ingrina": "none", "zavial-point": "none",
        "zavial-beach": "shallow", "salema": "none", "cabanas-velhas": "none", "burgau": "none", "luz-beach": "none", "porto-de-mos": "deep", "meia-praia": "none", "vau": "none",
        "praia-da-rocha": "none"}

# Where the pictures show the way out, if not in the middle. Headland rips are placed by the formulas.
PLACE = {"vale-figueira": "right end", "telheiro": "right end", "ponta-ruiva": "left end", "barranco": "right end", "zavial-point": "right end",
         "cabanas-velhas": "left end", "praia-da-rocha": "left end"}

if __name__ == "__main__":
    if sys.argv[1:] == ["bays"]:
        bays()
