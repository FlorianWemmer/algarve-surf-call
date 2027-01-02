"""Offshore forecast -> what each spot does, hour by hour, and who it suits.

Steps, per spot and hour
 1 swell   three wave trains from the wave model, plus whatever its total holds beyond them
 2 shelter how much of each train reaches the beach. West coast: the open cell off the beach x what the coastline lets through.
           South coast: Atlantic swell on the open west side x a share per spot, direction and period, because the wave models disagree up to
           19-fold inside the bays: geometric mean of rays traced over the sea floor and of diffraction; plus local S-E sea
 3 break   deep-water height + period -> breaking face height (Komar & Gaughan 1973, scaled to faces)
 4 learn   multiply by the correction learned from our own diary (engine/learn.py). On trial: size and range from every old sighting (engine/sizes.py)
 5 wind    how each wind direction behaves at that beach, from local knowledge
 6 tide    where we are between low and high, against what the spot likes
 7 shape   the chance that the whole beach closes out: size against what the banks hold, and tide
 8 fit     size x wind x tide x period x shape x spot quality, per surfing level, 0-10
 9 sure    the same session a hundred times with the misses we usually make: how often it is good, how often wasted
"""
import math, os, statistics as st
from datetime import datetime, timedelta
from statistics import NormalDist

import currents, sizes, terrain, tide, trip
from currents import G
from geometry import angdiff, lerp, sheltered, total
from trip import LEVELS, ROOT, read

MF, NOAA = "meteofrance_wave", "ncep_gfswave016"
MIX = {MF: 3, "ecmwf_wam": 2, NOAA: 1}            # height off the coast is this weighted mean
BUOY = {NOAA: 1.05}                               # measured / modelled at the Sines buoys, five winters
GROW = [(3, 1.0), (7, 1.05)]                      # by days ahead: in winter the models run low the further out they look
RANGE = [(0, .11), (3, .14), (5, .16), (7, .21)]  # by days ahead: 8 days in 10 the measured height off Sines was within this share of ours
APART = .25                                       # highest minus lowest model, as a share of the mean. Beyond this the range is 1.45 x as wide
AT_BEACH = (.65, 1.45)                            # 8 of 10 sizes read off webcams lay between these shares of ours
TRANSFER = read("data/geo/seafloor.json")
LONG = 0.0 if sizes.ON else .10                   # round the cape waves come in this much smaller per 3 s of period above 12 s, and bigger below
# Factor on easterly sea on the south coast by period, from the Faro buoys and webcams. The trial was fitted to the plain 1.23
EASTERLY = [(0, 1.23)] if sizes.ON else [(6, 1.69), (9, 1.39), (12, 1.23)]
SHORT = [(6, .6), (9, .82), (12, 1.0)]            # short sea breaks smaller than the formula says (Caldwell & Aucan 2007)


def at(cell, key, i):
    v = cell.get(key)
    return v[i] if v else None


# ---------- 1 swell ----------
PEAK, ENERGY = 1.31, 1.19        # peak and energy period of a wave train, as multiples of the mean period Meteo-France gives
RANGE_OK = {"height": 20, "period": 30, "direction": 360, "speed": 200, "gusts": 300}      # beyond this a number is a fault in the feed, not weather
PARTS = ("swell_wave", "secondary_swell_wave", "tertiary_swell_wave", "wind_wave")


def missing(parts, total, period, direction):
    """[(height, mean period, from-direction)] of the swell that is in the model's total but in none of its parts: Meteo-France hands out two
    at most. It follows from the total's energy, energy flux and mean direction."""
    rest = total ** 2 - sum(h * h for h, _, _ in parts)
    if rest <= 0.1 * total ** 2 or not period or direction is None:
        return []
    t = (total ** 2 * period / ENERGY - sum(h * h * t for h, t, _ in parts)) / rest
    side = -sum(h * h * math.sin(math.radians(angdiff(d, direction))) for h, _, d in parts if d is not None) / rest
    return [(math.sqrt(rest), max(3.0, min(16.0, t)), (direction + math.degrees(math.asin(max(-1, min(1, side))))) % 360)]


def trains(cell, i, offshore, whole=True):
    """[(height, peak period, from-direction)], and whether there is a wave model for this hour. whole: add what the parts leave out."""
    def parts(m):
        got = (tuple(at(cell, f"{p}_{q}_{m}", i) for q in ("height", "period", "direction")) for p in PARTS)
        return [(h, t, d) if h and t and d is not None else (0, 0, None) for h, t, d in got]
    total = at(cell, f"wave_height_{MF}", i)
    if total is not None:
        k, out = offshore["k"], parts(MF)
        if whole:
            out += missing(out, total, at(cell, f"wave_period_{MF}", i), at(cell, f"wave_direction_{MF}", i))
        out = [(h, t * (PEAK if n else offshore["peak"]), d) for n, (h, t, d) in enumerate(out)]
    elif at(cell, f"wave_height_{NOAA}", i) is not None:          # beyond Meteo-France range: NOAA, scaled to match it where both exist
        k, out = offshore.get("noaa") or cell["noaa_scale"], parts(NOAA)
    else:
        return [], False
    return [(h * k, t, d) for h, t, d in out if h > 0.05 and t > 2 and d is not None], True


def mend(c):
    """Impossible numbers become gaps, gaps of up to two hours take the nearest hour. Longer ones stay empty: hour() then gives no rating."""
    for key, v in c.items():
        top = next((RANGE_OK[w] for w in RANGE_OK if f"_{w}_" in f"_{key}_"), None)
        if top is None or not isinstance(v, list):
            continue
        v[:] = [x if x is not None and 0 <= x <= top else None for x in v]
        for i in [i for i in range(1, len(v) - 1) if v[i] is None and v[i - 1] is not None]:
            end = next((j for j in range(i, min(i + 3, len(v))) if v[j] is not None), None)
            if end:
                v[i:end] = [v[i - 1] if j - i + 1 <= end - j else v[end] for j in range(i, end)]


def untangle(c):
    """The models give every third hour and Open-Meteo draws straight lines in between, also when two swells swap places in the list: that makes
    swells nobody forecast. Where a train turns or changes that much, the hours between take the nearest real one."""
    real = [i for i, t in enumerate(c["time"]) if trip.to_utc(datetime.fromisoformat(t)).hour % 3 == 0]
    for m in (MF, NOAA):
        mine = [k for k in c if k.endswith(m) and c[k]]
        for a, b in zip(real, real[1:]):
            if m == NOAA and at(c, f"wave_height_{MF}", a) is not None:
                continue
            for p in PARTS:
                (h1, h2), (t1, t2), (d1, d2) = ((at(c, f"{p}_{q}_{m}", i) for i in (a, b)) for q in ("height", "period", "direction"))
                if None in (h1, h2, t1, t2, d1, d2) or max(h1, h2) < .3:
                    continue
                if abs(angdiff(d1, d2)) > 40 or p != "wind_wave" and max(t1, t2) > 1.5 * min(t1, t2):
                    for k in mine:
                        c[k][a + 1:b] = [c[k][a if i - a <= b - i else b] for i in range(a + 1, b)]
                    break


def days_ahead(raw, t):
    """How far ahead an hour is, counted from the moment its waves were pulled. Past days replayed: 0."""
    made = (raw.get("stale") or {}).get("waves") or raw.get("fetched")
    return max(0.0, (datetime.fromisoformat(t) - datetime.fromisoformat(made)).total_seconds() / 86400) if made else 0.0


def size_range(lead, spread):
    """Honest range of the height off the coast, as a share: 0.14 means +-14% on 8 days in 10. Not measured beyond 7 days: None."""
    return lerp(lead, RANGE) * (1.45 if spread > APART else 1) if lead <= 7 else None


def prepare(raw):
    """Mends the feeds. Returns per hour the blended height and the agreement of the wave models offshore."""
    if not raw.get("mended"):
        for c in [*raw["waves"].values(), *raw["wind"].values()]:
            mend(c)
        for c in raw["waves"].values():
            untangle(c)
        raw["mended"] = True
    off = {}
    for key in ("W3", "SW"):
        c, off[key] = raw["waves"][key], []
        for i, t in enumerate(c["time"]):
            g = lambda n: at(c, n, i)
            hs = {m: g(f"wave_height_{m}") * BUOY.get(m, 1) for m in MIX if g(f"wave_height_{m}") is not None}
            mean = sum(MIX[m] * h for m, h in hs.items()) / sum(MIX[m] for m in hs) if hs else None
            best = mean * lerp(days_ahead(raw, t), GROW) if hs else None
            base, noaa, tm = hs.get(MF), g(f"wave_height_{NOAA}"), g(f"swell_wave_period_{MF}")
            # Meteo-France gives a mean period; the others give the peak, which is what sets breaking size and bend
            peaks = [p for p in (g("swell_wave_peak_period_gwam"), g(f"swell_wave_period_{NOAA}"), g("wave_peak_period_ecmwf_wam")) if p]
            off[key].append({"k": 1.0 if not base or base < 0.3 else max(0.75, min(1.35, best / base)), "noaa": best / noaa if best and noaa and noaa > .3 else None,
                             "spread": (max(hs.values()) - min(hs.values())) / mean if len(hs) > 2 and mean else 0.5, "hs": best, "lead": days_ahead(raw, t), "tp": st.median(peaks) if peaks else None,
                             "peak": max(1.05, min(1.5, st.median(peaks) / tm)) if peaks and tm else PEAK, "dir": g(f"wave_direction_{MF}") or g(f"wave_direction_{NOAA}")})
    for c in raw["waves"].values():
        r = [x / y for x, y in zip(*(c.get(f"wave_height_{m}") or [] for m in (MF, NOAA))) if x is not None and y and y > 0.3]
        c["noaa_scale"] = max(0.4, min(1.4, st.median(r))) if len(r) > 24 else 1.0
    return off


# ---------- 2 shelter ----------
def exposure(spot, direction, period):
    """Share of deep-water wave height that reaches the beach, 0-1. Worked out every 3 deg and every second, linear in between."""
    a, b, j, t = direction / 3 % 1, period % 1, direction // 3 * 3, period // 1
    share = lambda d, p: sheltered(spot, d, p)[1]
    return (1 - a) * ((1 - b) * share(j, t) + b * share(j, t + 1)) + a * ((1 - b) * share(j + 3, t) + b * share(j + 3, t + 1))


def wrap(spot, direction):
    """Share of open-Atlantic swell height that gets round the cape (or into Arrifana), by diffraction."""
    north = direction % 360
    return min(1.0, lerp(north if north > 180 else north + 360, spot["wrap"]) * spot.get("wrap_scale", 1))


def reach(spot, direction, period):
    """Share of Atlantic swell height that reaches a beach on the south coast, by the sea floor and by diffraction. Without shoaling."""
    t = TRANSFER[spot["id"]]
    n, step = len(t["dirs"]), t["dirs"][1] - t["dirs"][0]
    j, f = int(direction % 360 // step) % n, direction % 360 / step % 1
    a, b = (lerp(period, list(zip(t["periods"], t["share"][q]))) for q in (j, (j + 1) % n))
    share = math.sqrt((a * (1 - f) + b * f) * wrap(spot, direction)) * spot["floor_scale"]
    turn = max(-40, min(40, angdiff(direction, 310))) / 20 * spot.get("north", 0)       # some bays get more from NW than from W, say guides and videos
    return min(1.1, share * math.exp(turn - LONG * (max(6, min(18, period)) - 12) / 3))


def cell_near(raw, cell, i):
    """The wave cell of this beach, or its nearest neighbour on the same coast when it has no data for this hour. A gap is not a flat sea."""
    if cell[1:].isdigit():
        same = sorted((c for c in raw["waves"] if c[0] == cell[0] and c[1:].isdigit()), key=lambda c: abs(int(c[1:]) - int(cell[1:])))
        cell = next((c for c in same[:4] if any(at(raw["waves"][c], f"wave_height_{m}", i) is not None for m in (MF, NOAA))), cell)
    return raw["waves"][cell]


def arriving(spot, raw, off, i):
    """[(height at the beach line in deep-water terms, period, offshore direction)], and whether the waves of this hour are known."""
    # Shares fade over 20 deg where they start and end: a swell must not vanish, or count twice, by turning one degree.
    fade = lambda d, *pts: lerp(d if d > 40 else d + 360, pts)
    north, west = lambda d: fade(d, (360, 1), (380, 0)), lambda d: fade(d, (215, 0), (235, 1))
    near = cell_near(raw, spot["cell"], i)
    if spot["region"] == "west":
        tr, known = trains(near, i, off["W3"][i])
        if "wrap" in spot:                                        # Arrifana: sheltered, with published shares
            return [(h * wrap(spot, d) * fade(d, (190, 0), (210, 1)) * north(d), t, d) for h, t, d in tr], known
        return [(h * exposure(spot, d, t), t, d) for h, t, d in tr], known
    atlantic, far = trains(raw["waves"]["SW"], i, off["SW"][i])
    local, known = trains(near, i, {"k": 1.0, "peak": off["W3"][i]["peak"]}, whole=False)      # in a bay the rest is mostly Atlantic swell, counted above
    out = [(h * reach(spot, d, t) * north(d) * west(d) ** .5, t, d) for h, t, d in atlantic]
    out += [(h * lerp(t, EASTERLY) * exposure(spot, d, t) * fade(d, (60, 0), (80, 1)) * (1 - west(d)) ** .5, t, d) for h, t, d in local]
    return out, far and known


# ---------- 3 break ----------
def breaking(parts):
    """Set-wave face in m (1.27 x the average large wave, 0.8 of trough to crest) of several trains: energy flux adds up, breaker heights do not."""
    return 0.39 * G ** 0.2 * sum(h * h * t * lerp(t, SHORT) ** 2.5 for h, t, _ in parts) ** 0.4


# ---------- 5 wind ----------
def blend_wind(w, i):
    """(speed, gusts, direction): vector mean of the wind models, speed kept as the mean of speeds. None when no model has the hour."""
    rows = []
    for m in ("ecmwf_ifs", "ecmwf_ifs", "best_match", "meteofrance_arpege_europe", "gfs_seamless"):      # ECMWF counts double
        s, g, d = (at(w, f"wind_{k}_10m_{m}", i) for k in ("speed", "gusts", "direction"))
        if s is not None and d is not None:
            rows.append((s, g, math.radians(d)))
    if not rows:
        return None
    speed, gusts = total(s for s, _, _ in rows) / len(rows), [g for _, g, _ in rows if g is not None]
    return speed, total(gusts) / len(gusts) if gusts else speed, math.degrees(math.atan2(total(s * math.sin(d) for s, _, d in rows), total(s * math.cos(d) for s, _, d in rows))) % 360


def local_wind(site, speed, gust, wdir):
    """Corrected where a station measured it: Sagres, and Lagos to Portimao."""
    if site in ("lagos", "portimao"):
        k = 1 + .25 * max(0, math.cos(math.radians(wdir - 110)))
    elif site == "sagres":
        c = math.cos(math.radians(wdir))
        k, wdir = .88 + .16 * c, (wdir - 13 + 11 * c) % 360
    else:
        return speed, gust, wdir
    return speed * k, gust * k, wdir


def wind_score(speed, gust, wdir, spot):
    """(score 0-1, sector, sheltered). Wind direction is where it blows from.

    spot["wind8"] rates N, NE, E ... NW from local knowledge: 1 stays clean, 0.5 behaves like cross-shore, 0 straight onshore. That covers
    cliffs and headlands, which plain angles miss."""
    v = 0.7 * speed + 0.3 * max(speed, gust * 0.75)
    for a, b, k in spot.get("calm", []):                          # tucked under a cliff: only part of the wind gets in
        out = min((a - wdir) % 360, (wdir - b) % 360) if (wdir - a) % 360 > (b - a) % 360 else -min((wdir - a) % 360, (b - wdir) % 360)
        v *= lerp(out, [(-10, k), (10, 1)])
    j = wdir % 360 / 45
    lo, f = int(j) % 8, j % 1
    side = spot["wind8"][lo] * (1 - f) + spot["wind8"][(lo + 1) % 8] * f
    on_ = lerp(v, [(0, .97), (6, .92), (11, .74), (16, .50), (22, .28), (30, .10), (40, .03)])
    cr = lerp(v, [(0, .97), (8, .94), (14, .80), (20, .62), (28, .40), (38, .20), (50, .08)])
    of = lerp(v, [(0, .97), (5, 1.0), (22, 1.0), (32, .82), (42, .55), (55, .25)])
    off = abs(angdiff(wdir, spot["facing"]))                      # 0 = straight onshore, 180 = straight offshore
    sector = "onshore" if off < 60 else "cross" if off < 115 else "offshore"
    return lerp(side, [(.1, on_), (.5, cr), (.9, of)]), sector, side >= .75 and sector != "offshore"


WEATHER = ("best_match", "ecmwf_ifs", "meteofrance_arpege_europe", "gfs_seamless")
STORMY = .5                       # half the models or more with a thunderstorm: no rating for this hour


def codes(wind, i):
    return [c for c in (at(wind, f"weather_code_{m}", i) for m in WEATHER) if c is not None]


def thunder(wind, i):
    """Share of the weather models with a thunderstorm in this hour or the one before."""
    return max((sum(c >= 95 for c in cs) / len(cs) for cs in (codes(wind, j) for j in (max(0, i - 1), i)) if cs), default=0.0)


# ---------- 6 tide ----------
def tide_state(z, ext, i):
    """Where the water is between the nearest low (0) and high (1), and which way it moves."""
    lo, hi = ([e for e in ext if e[2] == kind] for kind in ("low", "high"))
    if not lo or not hi or z[i] is None:
        return 0.5, 0
    a, b = (min(x, key=lambda e: abs(e[0] - i))[1] for x in (lo, hi))
    nxt = z[i + 1] if i + 1 < len(z) and z[i + 1] is not None else z[i]
    return max(0.0, min(1.0, (z[i] - a) / (b - a))) if b > a else 0.5, 1 if nxt > z[i] else -1


def thirds(tide, values):
    """A value known at low, mid and high water, for a tide from 0 to 1."""
    return lerp(tide, list(zip((.1, .5, .9), values)))


# ---------- 7 shape ----------
SHUTS = 2.4           # how fast the risk grows with size, from webcam pictures
DAY_HALF, DAY_TIDE, DAY_SMALLER = 3.0, .35, .15     # a close-out seen today: half gone after so many hours; gone with this change in tide or in size (log)


def shape(spot, now, hold=1.0):
    """The chance that the whole beach closes out, 0 to 1. now: {"face": m, "tide": 0-1}. hold: what our sightings taught us about its limit.
    spot["closes"]: "face" = size at which it is even odds, "tide" = how much of that is left at low and at high. Points and reefs have none."""
    c = spot.get("closes")
    if not c or now["face"] <= 0:
        return 0.0
    limit = hold * c["face"] * thirds(now["tide"], (c["tide"][0], 1, c["tide"][1]))
    return 1 / (1 + (limit / now["face"]) ** SHUTS)


def today(seen, hour, face, tide):
    """Factor on the limit for one hour of the day a beach was seen closing. seen: [log shift, hour, face, tide] from learn.same_day(), or None.
    At that size and bigger it holds; it fades with the hours, with the tide and once the sets are clearly smaller."""
    if not seen:
        return 1.0
    shift, hour0, face0, tide0 = seen
    small = min(0.0, math.log(max(.05, face) / max(.05, face0)) + .1)
    return math.exp(shift * .5 ** (abs(hour - hour0) / DAY_HALF) * math.exp(-((tide - tide0) / DAY_TIDE) ** 2 - (small / DAY_SMALLER) ** 2))


def shape_word(x):
    return "open" if x < .35 else "some close-outs" if x < .6 else "closing out"


# ---------- 8 fit ----------
# "advanced" is the group itself
PROFILE = read("engine/profile.json" if os.environ.get("SURF_DEFAULT_TASTE") or not (ROOT / "shared/profile.json").exists() else "shared/profile.json")
MY_SIZE = [(k * PROFILE["sweet_spot_m"][top], y) for top, k, y in ((0, .35, 0), (0, .62, .35), (0, .83, .7), (0, 1, 1), (1, 1, 1), (1, 1.12, .7), (1, 1.27, .3), (1, 1.46, 0))]
MY_POWER = [(k * PROFILE["power_ok"], y) for k, y in ((1, 1), (1.33, .8), (1.78, .45), (2.22, .2), (2.9, 0))]
SIZE = {
    "beginner": [(0.22, 0), (0.4, .75), (0.5, 1), (0.8, 1), (1.0, .6), (1.25, .15), (1.4, 0)],      # above waist high only with an instructor
    "intermediate": [(.42, 0), (.52, .3), (.6, .6), (.8, 1), (1.2, 1), (1.35, .75), (1.5, .4), (1.7, 0)],
    "advanced": MY_SIZE,
    "expert": [(0.85, 0), (1.3, .4), (1.9, .85), (2.3, 1), (3.7, 1), (4.7, .7), (5.8, .3), (6.8, 0)],
}
PERIOD = {
    "beginner": [(4.5, .1), (6, .45), (8, .9), (12, 1), (15, .9), (18, .75)],
    "intermediate": [(4.5, .1), (6, .4), (8, .85), (10, 1), (15, 1), (18, .85)],
    "advanced": [(5, .15), (7, .5), (9, .85), (12, 1), (18, 1)],
    "expert": [(5, .1), (7, .4), (9, .75), (12, .95), (14, 1), (18, 1)],
}
TASTE = {"intermediate": {"power_ok": 24, "current_weight": .2, "hollow_weight": .2}, "advanced": PROFILE}
CLOSING = {"beginner": .3, "intermediate": 1.0, "advanced": 1.0, "expert": 1.0}    # score lost when every set closes out (beginners still have white water)
USUAL = .3                                                    # this much risk is part of every beach break
CAP = [(0.85, 1), (1.0, .7), (1.2, .15), (1.35, 0)]           # set waves as a share of what the beach holds at this level
PULL = {"intermediate": (0, .06, .16, .16)}                   # share of the score a weak, noticeable, strong, dangerous current takes. The others judge it themselves


def fit(spot, level, face, period, wind, tide_frac, bias=0.0, rising=True, closing=0.0):
    q = spot["quality"][level]
    if not q:
        return 0.0
    size = lerp(face, SIZE[level]) * min(lerp(face / spot["max_face"][level], CAP), 1 - CLOSING[level] * max(0, closing - USUAL) / (1 - USUAL))
    if level in TASTE:
        me = TASTE[level]
        power = face * face * period * (1 + me["current_weight"] * (spot["current"] - 1)) * PROFILE["power_ok"] / me["power_ok"]
        throw = me["hollow_weight"] * spot["hollow"] * lerp(face, [(1.2, .6), (1.8, 1), (2.5, 2)])      # hollow spots start barrelling with size
        size *= lerp(power, MY_POWER) * max(0, 1 - throw)
    if spot.get("min_face"):                                      # points and reefs that need size before they break
        size *= lerp(face / spot["min_face"], [(.7, 0), (.95, .8), (1.1, 1)])
    t = thirds(tide_frac, spot["tide"]) * (1 if rising else spot.get("falling", 1))
    s = 10 * q * size * wind ** (0.8 if level == "beginner" else 1.0) * t * lerp(period, PERIOD[level])
    return round(max(0.0, min(10.0, s + bias * min(1, s / 2.5))), 1)      # what we learned fades in, so a hopeless hour stays hopeless


def pulled(level, score, water):
    """The score after what the current of this hour takes off."""
    return round(score * (1 - PULL[level][currents.WORDS.index(water["word"])]), 1) if level in PULL and water else score


# ---------- 9 how sure ----------
GOOD, WASTED = 6, 3                                              # scores: a good session, and one not worth the drive
MISS_DAY, MISS_BEACH = .20, {"west": .15, "sagres": .30, "south": .30}      # usual miss in size, as a share: new every day, and belonging to a beach nobody checked
MISS_WIND, MISS_START, MISS_TURN = 5, 1.2, 20                    # usual miss in wind: km/h, hours early or late, degrees
_z = NormalDist().inv_cdf
DRAWS = [[_z((i + .5) / 100)] + [_z((i + .5) * a % 1) for a in (.8192, .6711, .5497)] for i in range(100)]      # evenly spread, the same in every run
TRUST, OFTEN, HOPELESS = .5, (.4, .3), .15                       # for honest()


def session(spot, level, hours, a, b, size=1.0, wind=0.0, late=0.0, turn=0.0, bias=0.0, hold=1.0, closing=None, surface=None):
    """Mean score of the hours a to b (indices), had the size been that many times bigger and the wind stronger, later or turned.
    closing, surface: this share of close-outs or this wind score in every hour instead of the forecast one (engine/gate.py)."""
    tot = 0.0
    for i in range(a, b):
        r = hours[i]
        ws = surface
        if ws is None:
            x = max(0.0, min(len(hours) - 1.001, i - late))
            p, q, f = hours[int(x)], hours[int(x) + 1], x % 1
            speed, gust = (max(0.0, p[k] * (1 - f) + q[k] * f + wind * w) for k, w in (("wind", 1), ("gust", 1.3)))
            ws = wind_score(speed, max(speed, gust), (p["wdir"] + angdiff(q["wdir"], p["wdir"]) * f + turn) % 360, spot)[0]
        face = r["face"] * size
        shut = shape(spot, {"face": face, "tide": r["tide"]}, hold * r.get("held", 1.0)) if closing is None else closing
        tot += pulled(level, fit(spot, level, face, r["period"], ws, r["tide"], bias, r["trend"] > 0, shut), r.get("current"))
    return tot / (b - a)


def odds(spot, level, hours, a, b, lead=0.0, looks=0, **known):
    """[share of good sessions, share of wasted ones, average score] over a hundred versions of the day.
    looks: how often we have seen this beach ourselves. That narrows the part of the miss that belongs to the beach."""
    own = [r["sd"] for r in hours[a:b] if r["sd"] is not None]
    sd = sum(own) / len(own) if own else math.sqrt(MISS_DAY ** 2 + (lerp(lead, RANGE) / 1.28) ** 2 + MISS_BEACH[spot["region"]] ** 2 / (1 + 2 * looks))
    got = [session(spot, level, hours, a, b, math.exp(sd * s), MISS_WIND * w, MISS_START * l, MISS_TURN * t, **known) for s, w, l, t in DRAWS]
    return [round(sum(x >= GOOD for x in got) / len(got), 2), round(sum(x < WASTED for x in got) / len(got), 2), round(sum(got) / len(got), 1)]


def honest(odds):
    """The odds as we may state them, pulled half way to how often sessions were good and bad anyway (OFTEN), because "0 in 100" came true in a
    third of the cases. The pull fades out on hours we call hopeless."""
    good, bad, mean = odds
    pg, pb = ((1 - TRUST) * min(1, x / HOPELESS) for x in (good, 1 - bad))
    return [round(good + pg * (OFTEN[0] - good), 2), round(bad + pb * (OFTEN[1] - bad), 2), mean]


def at_beach(lift=1.0):
    """The honest range as shares of the size we state. lift: what our own sightings added to the bare model. The range reaches half of the way
    back to what the bare model would allow."""
    back = math.sqrt(max(.4, min(2.5, lift)))
    return AT_BEACH[0] / max(1, back), AT_BEACH[1] / min(1, back)


def works(spot, level, hours, a, b, **known):
    """(smallest, biggest) set waves in metres with which these hours are still worth it, everything else as forecast."""
    face = sum(hours[i]["face"] for i in range(a, b)) / (b - a)
    ok = [m for m in (math.exp(.04 * k) for k in range(-35, 36)) if session(spot, level, hours, a, b, m, **known) >= WASTED]
    return (round(face * ok[0], 1), round(face * ok[-1], 1)) if ok else None


# ---------- everything ----------
def size_factors(corr, day):
    return corr.get("daily", {}).get(day, corr["height"])


def hour(spot, raw, off, z, ext, i, corr):
    day, clock = raw["sea"]["sagres"]["time"][i].split("T")
    learned = lambda what: corr.get(what, {}).get(day, {}).get(spot["id"])
    parts, known = arriving(spot, raw, off, i)
    flux = sum(h * h * t for h, t, _ in parts)
    period = sum(h * h * t * t for h, t, _ in parts) / flux if flux else 0      # each train counts by the flux it brings to the break
    level, trend = tide_state(z, ext, i)
    raw_face = breaking(parts) * spot["factor"] * (thirds(level, spot["tide_size"]) if spot.get("tide_size") else 1)
    lift, sd = size_factors(corr, day).get(spot["id"], 1.0), None
    lo, hi = at_beach(lift)
    if sizes.ON:
        o = off["W3" if spot["region"] == "west" else "SW"][i]
        ahead = lerp(o["lead"], RANGE) * (1.45 if o["spread"] > APART and o["lead"] > 1 else 1)          # today's forecast error is part of the fitted day error
        raw_face, sd = sizes.fused(spot, raw_face, parts, period, level, math.sqrt(max(0, ahead ** 2 - RANGE[0][1] ** 2)) / sizes.Z80)
        sd = sizes.narrower(spot, sd, learned("sure") or 0.0)
        lo, hi = math.exp(-sizes.Z80 * sd), math.exp(sizes.Z80 * sd)
    face = raw_face * lift
    held = today(learned("closes_day"), int(clock[:2]) + .5, face, level)
    closing = shape(spot, {"face": face, "tide": level}, corr.get("closes", {}).get(spot["id"], 1.0) * held)
    feed = raw["wind"][spot["wind"]]
    wind = blend_wind(feed, i)
    gone = ["wave"] * (not known) + ["wind"] * (not wind)         # no rating then: a gap must never read as a glassy or a flat hour
    speed, gust, wdir = local_wind(spot["wind"], *wind) if wind else (0.0, 0.0, 0.0)
    ws, sector, lee = wind_score(speed, gust, wdir, spot)
    storm = thunder(feed, i)
    water = currents.current(spot, parts, face, (level, z[i], trend), (speed, gust, wdir))      # information: the score uses the guides' word for the beach
    rated = lambda lv: pulled(lv, fit(spot, lv, face, period, ws, level, corr["quality"].get(lv, {}).get(spot["id"], 0), trend > 0, closing), water)
    return {"gone": gone, "storm": storm, "parts": parts, "face": face, "lo": face * lo, "hi": face * hi, "sd": sd, "raw_face": raw_face, "period": period,
            "wind": speed, "gust": gust, "wdir": wdir, "sector": sector, "lee": lee, "ws": ws, "tide": level, "tide_m": z[i], "trend": trend, "shape": closing, "held": held,
            "current": water, "drift": abs(water["along"]), "backwash": terrain.backwash(spot["id"], z[i]),
            "fit": {lv: rated(lv) if not gone and storm < STORMY else 0.0 for lv in LEVELS}}


def load(path="data/raw/latest.json"):
    return read(path)


def load_spots():
    spots, wraps = read("engine/spots.json"), read("data/geo/wrap.json")
    for s in spots:
        if s["region"] != "west":
            s["wrap"], s["floor_scale"] = wraps[s["id"]]["share"], TRANSFER[s["id"]]["scale"]
    if os.environ.get("SURF_LEVELS") == "1":                      # beach levels on trial: compare them with engine/proof.py
        levels = read("engine/levels_candidate.json")
        for s in spots:
            s["factor"] = levels.get(s["id"], s["factor"])
    return [sizes.pure(s) for s in spots] if sizes.ON else spots


class _Hours:
    """Hours worked out when asked for: the diary needs a few, often at only one or two beaches."""
    def __init__(self, at):
        self.at = at

    def __getitem__(self, i):
        return self.at(i)


def run(raw=None, corr=None, *, lazy=False):
    raw = raw or load()
    corr = corr or {"height": {}, "quality": {}}
    spots, off, times = load_spots(), prepare(raw), raw["sea"]["sagres"]["time"]
    z, t0 = tide.series(times), datetime.fromisoformat(times[0])
    ext = [((t - t0).total_seconds() / 3600, v, k) for t, v, k in tide.extremes(t0 - timedelta(hours=8), t0 + timedelta(hours=len(times) + 8))]

    def series(spot):
        one = lambda i: hour(spot, raw, off, z, ext, i, corr)
        return _Hours(one) if lazy else [one(i) for i in range(len(times))]

    return {"times": times, "tides": ext, "sea": z, "offshore": off, "spots": spots, "hours": {s["id"]: series(s) for s in spots}}
