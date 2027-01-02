"""How hard the water moves at each beach, which way, and where it goes out.

1 along    waves arriving at an angle drive a current along the beach (Komar 1979), plus wind drift
2 out      the strongest of three, never the sum
   channel    more waves break on the bank than in the gap, water piles up and runs out there (Castelle et al. 2025)
   headland   the current along the beach hits a headland and is turned out to sea (Scott et al. 2016)
   sheltered  water runs from the end with big waves to the end behind a headland (Loureiro et al. 2012), slowed by friction
3 bay      small bay, big surf: one or two rips empty the whole bay (Short 1999)
4 tide     strongest around low, stronger while the tide drops

Never measured here, good to a factor of 1.5.
"""
import math

from geometry import BAYS, angdiff, lerp, sheltered
from trip import read

PATHS = read("data/geo/swellpaths.json")      # points between the sea and the beaches, traced over the sea floor. For the coast map only
G = 9.81
SETS = 1.016            # face of the set waves / significant breaker height
KOMAR = 1.17            # current half way through the surf = this x sqrt(g x rms height) x sin x cos of the angle at breaking
BREAK = .42             # rms height / depth where waves break (Thornton & Guza 1983)
SETUP = .16             # water piled up by breaking, per metre of height lost (Castelle et al. 2025)
RANDOM = .23            # breaker index in the same paper
BAR = {"west": -3.0, "sagres": -2.0, "south": -2.0}      # bank top against mean sea level
GAP = {"deep": 2.0, "shallow": .7, "none": .2}            # m below the bank top
MEASURED = .7           # frictionless formula -> measured speed
FRICTION = .003         # bottom drag in the surf, the usual order of magnitude
EBB = 1.15              # rips run stronger on the ebb than on the flood (Bruneau et al. 2014)
DRIFT = .03             # surface drift per wind speed
WORDS = ("weak", "noticeable", "strong", "dangerous")
HOLD = (.5, .9, 1.3)    # m/s from which the next word holds, for somebody on a board: tired arms, a 400 m race, nobody holds it
CROSS = (.64, 99, 99)   # the same for a gap you can paddle out of sideways
LEARN = 1               # from this word on the current is too strong for somebody learning: recommend.pulls()
HUGE = 2.5              # significant breaker height from which no current is called weak
SIDES = ("left", "right")
WAY = ("north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west")
# Where satellite pictures show the way out, if not in the middle
PLACE = {"vale-figueira": "right end", "telheiro": "right end", "ponta-ruiva": "left end", "barranco": "right end", "zavial-point": "right end",
         "cabanas-velhas": "left end", "praia-da-rocha": "left end"}


def towards(spot, direction, period, end=None):
    """geometry.sheltered() for the nearest 3 degrees and full second."""
    return sheltered(spot, 3 * round(direction / 3), round(period), end)


def depth_at(hb):
    """Depth in which waves of this breaker height break."""
    return hb / math.sqrt(2) / BREAK


def incident_sine(spot, depth, period, direction):
    """Snell from deep water to breaking depth, positive from the right."""
    return math.sin(towards(spot, direction, period)[0]) * min(1.0, math.sqrt(G * depth) * 2 * math.pi / (G * period))


# ---------- for the 3D scene and the coast map ----------
def incidence(spot, row):
    """[mean direction at the break, spread between the trains, in degrees, [period, direction, share] of the second strongest train]"""
    hb = row["face"] / SETS
    trains = [(h * h * t, math.asin(incident_sine(spot, depth_at(hb), t, d)), t) for h, t, d in row["parts"] if h > 0 and t > 0] if hb > .1 else []
    if row["gone"] or not trains:
        return None
    mean = math.atan2(sum(w * math.sin(a) for w, a, _ in trains), sum(w * math.cos(a) for w, a, _ in trains))
    flux = sum(w for w, _, _ in trains)
    angles = [round(math.degrees(mean), 2), round(math.degrees(math.sqrt(sum(w * (a - mean) ** 2 for w, a, _ in trains) / flux)), 2)]
    if len(trains) > 1:
        power, angle, period = sorted(trains, reverse=True)[1]
        if round(power / flux, 4):
            angles.append([round(period, 2), round(math.degrees(angle), 2), round(power / flux, 4)])
    return angles


def between(height, period, direction):
    """[height, from] at each traced point of a swell at sea, read between the traced directions and periods. None where nothing arrives."""
    T, tens = PATHS["periods"], int(direction // 10)
    period = min(T[-1], max(T[0], period))
    j = min(len(T) - 2, sum(x <= period for x in T[1:-1]))
    fd, ft = direction / 10 - tens, (period - T[j]) / (T[j + 1] - T[j])
    corners = [(a % 36, b, wa * wb) for a, wa in ((tens, 1 - fd), (tens + 1, fd)) for b, wb in ((j, 1 - ft), (j + 1, ft))]
    out = []
    for q in PATHS["points"]:
        k = x = y = 0.0
        for a, b, w in corners:
            s, f = q["share"][a][b], q["from"][a][b]
            k += w * s
            if f is not None:
                x += w * s * s * math.cos(math.radians(f))
                y += w * s * s * math.sin(math.radians(f))
        out.append(None if k < .03 or not (x or y) else [round(10 * height * k), round(math.degrees(math.atan2(y, x))) % 360])
    return out


def _joined(parts):
    """(height, period, direction) of several trains together."""
    e = sum(h * h for h, _, _ in parts)
    x, y = (sum(h * h * f(math.radians(d)) for h, _, d in parts) for f in (math.cos, math.sin))
    return math.sqrt(e), sum(h * h * t for h, t, _ in parts) / e, math.degrees(math.atan2(y, x)) % 360


def _alike(a, b, degrees, stretch):
    return abs(angdiff(a[2], b[2])) <= degrees and max(a[1], b[1]) <= stretch * min(a[1], b[1])


def _swells(trains):
    """Trains within 25 degrees and a quarter of the period are one swell. The strongest first."""
    left, out = sorted(trains, key=lambda p: -p[0] ** 2 * p[1]), []
    while left:
        out.append(_joined([p for p in left if _alike(p, left[0], 25, 1.25)]))
        left = [p for p in left if not _alike(p, left[0], 25, 1.25)]
    return out


def swells(spots, rows, points):
    """The one or two swells of an hour for the coast map: [[height, period, from], [height, from] per point, per beach, per traced point].

    points: {name: trains}, open Atlantic at W1 to W4 and SW, what else runs in the bays at S1 to S6. rows: {id: hour}. The second swell is there
    from half a metre and four tenths of the first. Heights in decimetres, whole degrees, None where the forecast has nothing."""
    at = {name: _swells(trains or []) for name, trains in points.items()}
    east = lambda s: 60 <= s[2] < 215                            # the points in the bays see these first, the open sea off the west coast all others
    found = sorted([s for s in at.get("W3", []) if not east(s)] + [s for s in at.get("SW", []) if east(s)], key=lambda s: -s[0] ** 2 * s[1])

    def there(s, name):
        if not points[name] or name[0] == "S" and name != "SW" and not east(s):
            return None
        mine = min((p for p in at[name] if _alike(p, s, 45, 1.33)), key=lambda p: abs(angdiff(p[2], s[2])) / 45 + abs(math.log(p[1] / s[1])) / .3, default=None)
        return [round(10 * mine[0]), round(mine[2]) % 360] if mine else [0, round(s[2]) % 360]

    def beach(s, spot):
        r = rows[spot["id"]]
        parts = [p for p in r["parts"] if p[0] > 0 and _alike(p, s, 45, 1.33)]
        if r["gone"] or not parts:
            return None
        full = .39 * G ** .2 * sum(h * h * t for h, t, _ in r["parts"]) ** .4            # what we learned about the size at the beach counts for its swell too
        h, t, d = _joined(parts)
        turn = math.degrees(math.asin(incident_sine(spot, depth_at(max(.1, r["face"] / SETS)), t, d)))
        return [round(10 * h * min(2, max(.4, r["face"] / full)) ** 1.25), round(spot["facing"] + turn) % 360]

    return [[[round(s[0], 1), round(s[1], 1), round(s[2]) % 360], [there(s, name) for name in points], [beach(s, spot) for spot in spots], between(*s)]
            for s in found[:1] + [s for s in found[1:] if s[0] >= max(.5, .4 * found[0][0])][:1]]


# ---------- the current of an hour ----------
def _channel(hb, level, region, gap):
    """Outward flow through a gap this much deeper than the bank."""
    lost = lambda depth: max(0.0, hb - RANDOM * max(.1, depth)) ** 2 / hb
    bank = level - BAR[region]
    return MEASURED * math.sqrt(2 * G * SETUP * max(0.0, lost(bank) - lost(bank + gap)))


def current(spot, trains, face, tide, wind):
    """trains: [(height, period, direction)] at the beach. face: set waves in m. tide: (0 low to 1 high, metres above mean sea level, +1 rising or
    -1 falling). wind: (km/h, gust, from-direction).

    along, out: m/s, along is + to the right seen from the sand. where: left end / right end / both ends / middle channels / spread."""
    frac, level, trend = tide
    bay, region = BAYS[spot["id"]], spot["region"]
    hb = max(0.0, face) / SETS
    along, rips = -DRIFT * wind[0] / 3.6 * math.cos(math.radians(angdiff(wind[2], spot["facing"] + 90))), {}
    if hb > .1:
        depth, lee = depth_at(hb), 0.0
        if trains:
            push = low = flux = 0.0
            for h, t, d in trains:
                f, s = h * h * t, incident_sine(spot, depth, t, d)
                left, right = (towards(spot, d, t, end)[1] for end in SIDES)
                push += f * s * math.sqrt(1 - s * s)
                low += f * (right - left) / max(left, right, 1e-9)
                flux += f
            lee = low / flux                                      # + the right end gets more
            if region != "west":
                lee = math.copysign(1 - math.sqrt(1 - min(1, abs(lee))), lee)                 # around the cape the shadow is softer than straight rays say
            along += -KOMAR * math.sqrt(G * hb / math.sqrt(2)) * push / flux
        ebb = EBB if trend < 0 else 1 / EBB if trend > 0 else 1
        wide = lerp(bay["scale"] / hb, [(8, 1), (19, 0)]) * lerp(hb, [(2, 0), (3, 1)])         # big surf in a small bay digs its own way out
        gap = GAP[bay["gap"]]
        rips["middle channels"] = _channel(hb, level, region, gap + (GAP["deep"] - gap) * wide)
        end, quiet = SIDES[along > 0], SIDES[lee < 0]
        rips[f"{end} end"] = abs(along) * lerp(bay["tip"][end] / (depth / bay["slope"]), [(.5, 0), (1.25, 1)]) * lerp(frac, [(0, 1), (1, .6)])
        if bay["tip"][quiet] >= 80:
            v = MEASURED * math.sqrt(2 * G * SETUP * hb * abs(lee) / (1 + 2 * FRICTION * bay["width"] / (depth / 2)))
            rips[f"{quiet} end"] = max(rips.get(f"{quiet} end", 0), v)
        rips = {k: v * ebb for k, v in rips.items()}
    out = max(rips.values(), default=0.0)
    where = max(rips, key=rips.get) if out >= .1 else "spread"
    if where == "middle channels":
        where = PLACE.get(spot["id"]) or ("spread" if bay["gap"] == "none" else where)
    if where.endswith("end") and min(rips.get("left end", 0), rips.get("right end", 0)) >= .7 * out:
        where = "both ends"

    step = lambda v, marks: sum(v >= m for m in marks)
    force = max(step(max(abs(along), *(v for k, v in rips.items() if k != "middle channels"), 0), HOLD), step(rips.get("middle channels", 0), CROSS))
    if hb > HUGE:
        force = max(force, 2 if out >= HOLD[1] else LEARN)
    return {"along": round(along, 2), "out": round(out, 2), "where": where, "word": WORDS[force], "say": say(spot, along, out, where, WORDS[force], frac)}


def say(spot, along, out, where, word, frac):
    """One short sentence for people."""
    way = WAY[round((spot["facing"] + (90 if along > 0 else -90)) % 360 / 45) % 8]
    push = f"pushes {SIDES[along > 0]} ({way})" if abs(along) >= .2 else "little push along the beach"
    pull = "little going out" if out < .1 else {"middle channels": "goes out through the gaps", "both ends": "goes out at both ends",
                                                "spread": "seeps out all along, no fixed place"}.get(where, f"goes out at the {where}")
    low = ", worst around low tide" if out > abs(along) and frac > .5 else ""
    more = {"weak": "still watch for rips", "noticeable": "check your mark on land", "strong": "go with it and paddle across, not against it", "dangerous": "faster than anybody can paddle"}[word]
    return f"{word.capitalize()} current: {push}, {pull}{low}; {more}."
