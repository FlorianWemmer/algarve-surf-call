"""Offshore forecast -> what each spot does, hour by hour, and who it suits.

Steps, per spot and hour
 1 swell   three wave trains from the wave model, plus whatever its total holds beyond them
 2 shelter how much of each train reaches the beach
           west coast: open cell off the beach x what the real coastline lets through (engine/geometry.py)
           south coast: Atlantic swell on the open west side x a share per spot, direction and period, because the wave
           models disagree up to 19-fold inside the bays: geometric mean of rays traced over the real sea floor
           (research/seafloor.md) and an estimate from diffraction (engine/geometry.py); plus local S-E sea
 3 break   deep-water height + period -> breaking face height (Komar & Gaughan 1973, scaled to faces)
 4 learn   multiply by the correction learned from our own diary (engine/learn.py); on trial: size and range learned from every old sighting at once (engine/sizes.py)
 5 wind    how each wind direction behaves at that beach, from local knowledge
 6 tide    where we are between low and high, against what the spot likes
 7 shape   the chance that the whole beach closes out: size against what the banks hold, and tide
 8 fit     size x wind x tide x period x shape x spot quality, per surfing level, 0-10
 9 sure    the same session a hundred times with the misses we usually make: how often it is good, how often wasted
"""
import json, math, os, statistics as st
from datetime import datetime, timedelta
from pathlib import Path
from statistics import NormalDist

import session as after, sizes, terrain, tide, trip

ROOT = Path(__file__).resolve().parent.parent
LEVELS = ("beginner", "intermediate", "advanced", "expert")         # weakest first
FACE = 1.0                       # sizes are set waves (1.27 x the average large wave) as surfers call them (0.8 of trough to crest)
G = 9.81
BUOY = {"ncep_gfswave016": 1.05}                  # measured / modelled at the Sines buoys, five winters (research/buoy_validation.md)
MIX = {"meteofrance_wave": 3, "ecmwf_wam": 2, "ncep_gfswave016": 1}       # height off the coast is this weighted mean; EWAM and GWAM did not help off Sines
GROW = [(3, 1.0), (7, 1.05)]                      # by days ahead: in winter the models run low the further out they look
RANGE = [(0, .11), (3, .14), (5, .16), (7, .21)]  # by days ahead: 8 days in 10 the measured height off Sines was within this share of ours
APART = .25                                       # highest minus lowest of the three models, as a share of the mean. Beyond this the range is 1.45 x as wide
# Shares traced over the real sea floor: "blend" with the older estimate on the Sagres and south coast, "off", or "trace" alone everywhere
SEAFLOOR = os.environ.get("SURF_SEAFLOOR", "blend")
_f = ROOT / "data/geo/seafloor.json"
TRANSFER = json.loads(_f.read_text(encoding="utf-8")) if _f.exists() else {}
AT_BEACH = (.65, 1.45)              # 8 of 10 sizes read off webcams on ordinary days lay between these shares of ours (research/statistics_audit.md)
LONG = .10                         # round the cape and in the bays, waves come in this much smaller per 3 s of period above 12 s, and bigger below:
                                   # 200 webcam pictures on 110 ordinary days say .15 (.11 to .20), guides' reports .09. Direction showed nothing reliable.
if sizes.ON:
    LONG = 0.0                     # period and direction are fitted per beach in sizes.json
# Same, for easterly sea on the south coast, by period: 1.23 at the Faro buoys, and half of the cut for short sea (SHORT) undone. With the whole
# cut, webcams saw easterly days 1.2 to 1.3 x bigger than we said (41 sightings before July 2026, 37 after). The west coast showed no such thing.
EASTERLY = [(6, 1.69), (9, 1.39), (12, 1.23)] if not sizes.ON else [(0, 1.23)]      # sizes.json was fitted to the plain 1.23
SHORT = [(6, .6), (9, .82), (12, 1.0)]
SPREAD = [(5, 30), (9, 22), (13, 16), (18, 13)]   # degrees either side of the main direction, by period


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


# ---------- 1 swell ----------
PEAK, ENERGY = 1.31, 1.19        # peak and energy period of a wave train, as multiples of the mean period Meteo-France gives


def missing(parts, total, period, direction):
    """[(height, mean period, from-direction)] of the swell that is in the model's total but in none of its parts.

    Meteo-France hands out two swells at most, and only one for past days. What is left over follows from the total's
    energy, energy flux and mean direction (tested where the second swell is known, research/long_swell.md).
    """
    rest = total ** 2 - sum(h * h for h, _, _ in parts)
    if rest <= 0.1 * total ** 2 or not period or direction is None:
        return []
    t = (total ** 2 * period / ENERGY - sum(h * h * t for h, t, _ in parts)) / rest
    side = -sum(h * h * math.sin(math.radians(angdiff(d, direction))) for h, _, d in parts if d is not None) / rest
    return [(math.sqrt(rest), max(3.0, min(16.0, t)), (direction + math.degrees(math.asin(max(-1, min(1, side))))) % 360)]


def trains(cell, i, offshore, whole=True):
    """[(height, peak period, from-direction)] and the model that supplied them. whole: add what the parts leave out."""
    m = "meteofrance_wave"
    v = lambda name, mod=m: (cell.get(f"{name}_{mod}") or [None] * (i + 1))[i]
    full = lambda h, t, d: (h, t, d) if h and t and d is not None else (0, 0, None)           # a train without period or direction counts as not listed
    parts = lambda mod: [full(*(v(f"{p}_{q}", mod) for q in ("height", "period", "direction"))) for p in PARTS]
    if v("wave_height") is not None:
        first, *others = parts(m)
        if whole:
            others += missing([first, *others], v("wave_height"), v("wave_period"), v("wave_direction"))
        out = [(first[0], first[1] * offshore["peak"], first[2])] + [(h, t * PEAK, d) for h, t, d in others]
        k, src = offshore["k"], m
    else:                                            # beyond Meteo-France range: NOAA, scaled to match it where both exist
        src = "ncep_gfswave016"
        out, k = parts(src), offshore.get("noaa") or cell["noaa_scale"]
        if v("wave_height", src) is None:
            return [], None                          # no wave model for this hour
    return [(h * k, t, d) for h, t, d in out if h > 0.05 and t > 2 and d is not None], src


RANGE_OK = {"height": 20, "period": 30, "direction": 360, "speed": 200, "gusts": 300}      # beyond this a number is a fault in the feed, not weather
PARTS = ("swell_wave", "secondary_swell_wave", "tertiary_swell_wave", "wind_wave")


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
    """Meteo-France gives every third hour (NOAA too, far ahead); Open-Meteo draws straight lines in between, also when two swells
    swap places in the list. 302 deg at 06:00 and 122 deg at 09:00 became a 182 deg swell at 08:00 that nobody ever forecast, and a
    south beach three times too big. Where a train turns or changes that much, the hours between take the nearest real one."""
    real = [i for i, t in enumerate(c["time"]) if trip.to_utc(datetime.fromisoformat(t)).hour % 3 == 0]
    for m in ("meteofrance_wave", "ncep_gfswave016"):
        mine = [k for k in c if k.endswith(m) and c[k]]
        for a, b in zip(real, real[1:]):
            if m != "meteofrance_wave" and (c.get("wave_height_meteofrance_wave") or [None] * (a + 1))[a] is not None:
                continue
            for p in PARTS:
                (h1, h2), (t1, t2), (d1, d2) = (((c.get(f"{p}_{q}_{m}") or [None] * (b + 1))[i] for i in (a, b)) for q in ("height", "period", "direction"))
                if None in (h1, h2, t1, t2, d1, d2) or max(h1, h2) < .3:
                    continue
                if abs(angdiff(d1, d2)) > 40 or p != "wind_wave" and max(t1, t2) > 1.5 * min(t1, t2):
                    for k in mine:
                        c[k][a + 1:b] = [c[k][a if i - a <= b - i else b] for i in range(a + 1, b)]
                    break


def days_ahead(raw, t):
    """How far ahead an hour is, counted from the moment its waves were pulled (an older copy is further away). Past days replayed: 0."""
    made = (raw.get("stale") or {}).get("waves") or raw.get("fetched")
    return max(0.0, (datetime.fromisoformat(t) - datetime.fromisoformat(made)).total_seconds() / 86400) if made else 0.0


def size_range(lead, spread):
    """Honest range of the height off the coast, as a share: 0.14 means +-14% on 8 days in 10. Not measured beyond 7 days: None.

    The step from there to the beach adds its own, larger miss."""
    return lerp(lead, RANGE) * (1.45 if spread > APART else 1) if lead <= 7 else None


def prepare(raw):
    """Per hour: blended height and agreement of the wave models offshore. Per cell: NOAA-to-Meteo-France ratio."""
    if not raw.get("mended"):
        for c in [*raw["waves"].values(), *raw["wind"].values()]:
            mend(c)
        for c in raw["waves"].values():
            untangle(c)
        raw["mended"] = True
    off = {}
    for key in ("W3", "SW"):
        c, rows = raw["waves"][key], []
        for i in range(len(c["time"])):
            hs = {m: c[f"wave_height_{m}"][i] * BUOY.get(m, 1) for m in MIX if c.get(f"wave_height_{m}") and c[f"wave_height_{m}"][i] is not None}
            mean = sum(MIX[m] * h for m, h in hs.items()) / sum(MIX[m] for m in hs) if hs else None
            best = mean * lerp(days_ahead(raw, c["time"][i]), GROW) if hs else None
            base = hs.get("meteofrance_wave")
            k = 1.0 if not base or base < 0.3 else max(0.75, min(1.35, best / base))
            spread = (max(hs.values()) - min(hs.values())) / mean if len(hs) > 2 and mean else 0.5
            # Meteo-France gives a mean period; the others give the peak, which is what sets breaking size and bend.
            g = lambda n: (c.get(n) or [None] * (i + 1))[i]
            peaks = [p for p in (g("swell_wave_peak_period_gwam"), g("swell_wave_period_ncep_gfswave016"), g("wave_peak_period_ecmwf_wam")) if p]
            tm = g("swell_wave_period_meteofrance_wave")
            peak = max(1.05, min(1.5, st.median(peaks) / tm)) if peaks and tm else PEAK
            noaa = g("wave_height_ncep_gfswave016")
            rows.append({"k": k, "noaa": best / noaa if best and noaa and noaa > .3 else None, "spread": spread, "n": len(hs), "hs": best, "peak": peak,
                         "lead": days_ahead(raw, c["time"][i]), "tp": st.median(peaks) if peaks else None, "dir": g("wave_direction_meteofrance_wave") or g("wave_direction_ncep_gfswave016")})
        off[key] = rows
    for c in raw["waves"].values():
        a, b = (c.get(f"wave_height_{m}") or [] for m in ("meteofrance_wave", "ncep_gfswave016"))
        r = [x / y for x, y in zip(a, b) if x is not None and y and y > 0.3]
        # south cells: NOAA has no cell inside the bays, so the ratio also absorbs that
        c["noaa_scale"] = max(0.4, min(1.4, st.median(r))) if len(r) > 24 else 1.0
    return off


# ---------- 2 shelter ----------
_cache = {}


def exposure(spot, view, direction, period):
    """Share of deep-water wave height that reaches the beach, 0-1.

    The train is spread over directions; long periods bend further round headlands, so they get a wider spread.
    Energy counts where the sea is open, weighted by how squarely it meets the beach.
    """
    a, b = direction / 3 % 1, period % 1                             # worked out every 3 deg and every second, linear in between
    if a or b:
        j, t = direction // 3 * 3, period // 1
        return ((1 - a) * ((1 - b) * exposure(spot, view, j, t) + b * exposure(spot, view, j, t + 1))
                + a * ((1 - b) * exposure(spot, view, j + 3, t) + b * exposure(spot, view, j + 3, t + 1)))
    key = (spot["id"], direction % 360, period)
    if key in _cache:
        return _cache[key]
    sigma = math.hypot(lerp(period, SPREAD), lerp(period, [(6, 6), (10, 12), (14, 19), (18, 24)]))
    tot = got = 0.0
    for j, land in enumerate(view):
        b = j * 2
        w = math.exp(-0.5 * (angdiff(b, direction) / sigma) ** 2)
        tot += w
        if land is None:
            got += w * max(0.0, math.cos(math.radians(angdiff(b, spot["facing"])))) ** 0.5
    k = math.sqrt(got / tot) if tot else 0.0
    _cache[key] = k
    return k


def wrap(spot, direction, period):
    """Share of open-Atlantic swell height that gets round the cape to a south-coast spot.

    wrap_scale comes from a local guide's log: the swells on which each beach was really surfed (research/calibration.md).
    """
    north = direction % 360
    k = lerp(north if north > 180 else north + 360, spot["wrap"]) * spot.get("wrap_scale", 1)      # 5 deg lies beyond 345, not before 230
    return min(1.0, k)


def seafloor(spot, direction, period):
    """Share traced over the real sea floor: refraction and shelter, no shoaling. None where there is no table."""
    t = TRANSFER.get(spot["id"]) if SEAFLOOR != "off" else None
    if not t:
        return None
    n, step = len(t["dirs"]), t["dirs"][1] - t["dirs"][0]                  # directions go all the way round
    j, f = int(direction % 360 // step) % n, direction % 360 / step % 1
    a, b = (lerp(period, list(zip(t["periods"], t["share"][q]))) for q in (j, (j + 1) % n))
    return a * (1 - f) + b * f


def reach(spot, direction, period, old):
    """The share we use. The west coast keeps the older one: the depth grid is too coarse for its headlands and gained nothing."""
    new = seafloor(spot, direction, period)
    if new is None or (SEAFLOOR == "blend" and spot["region"] == "west"):
        return old
    share = new if SEAFLOOR == "trace" else math.sqrt(new * old) * spot.get("floor_scale", 1)
    turn = max(-40, min(40, angdiff(direction, 310))) / 20 * spot.get("north", 0)       # Beliche, Tonel and the bays from Barranco to Porto de Mos get more
    return min(1.1, share * math.exp(turn - LONG * (max(6, min(18, period)) - 12) / 3))  # from NW than from W: guides say .28, two measured videos agree, half is used


def cell_near(raw, cell, i):
    """The wave cell of this beach, or its nearest neighbour on the same coast when it has no data for this hour. A gap is not a flat sea."""
    has = lambda c: c in raw["waves"] and any((raw["waves"][c].get(f"wave_height_{m}") or [None] * (i + 1))[i] is not None for m in ("meteofrance_wave", "ncep_gfswave016"))
    if cell[1:].isdigit():
        same = sorted((c for c in raw["waves"] if c[0] == cell[0] and c[1:].isdigit()), key=lambda c: abs(int(c[1:]) - int(cell[1:])))
        cell = next((c for c in same[:4] if has(c)), cell)
    return raw["waves"][cell]


def arriving(spot, raw, off, view, i):
    """[(height at the beach line in deep-water terms, period, offshore direction)] and the model used."""
    w3 = off["W3"][i]
    # Shares fade over 20 deg where they start and end: a swell must not vanish, or count twice, by turning one degree.
    fade = lambda d, *pts: lerp(d if d > 40 else d + 360, pts)
    north, west = lambda d: fade(d, (360, 1), (380, 0)), lambda d: fade(d, (215, 0), (235, 1))
    if spot["region"] == "west" and "wrap" in spot:          # a sheltered west beach with published shares (Arrifana)
        tr, src = trains(cell_near(raw, spot["cell"], i), i, w3)
        return [(h * wrap(spot, d, t) * fade(d, (190, 0), (210, 1)) * north(d), t, d) for h, t, d in tr], src
    if spot["region"] == "west":
        tr, src = trains(cell_near(raw, spot["cell"], i), i, w3)
        return [(h * exposure(spot, view, d, t), t, d) for h, t, d in tr], src
    atlantic, src = trains(raw["waves"]["SW"], i, off["SW"][i])
    local, near = trains(cell_near(raw, spot["cell"], i), i, {"k": 1.0, "peak": w3["peak"]}, whole=False)      # in a bay the rest is mostly Atlantic swell, counted above
    out = [(h * reach(spot, d, t, wrap(spot, d, t)) * north(d) * west(d) ** .5, t, d) for h, t, d in atlantic]
    out += [(h * lerp(t, EASTERLY) * exposure(spot, view, d, t) * fade(d, (60, 0), (80, 1)) * (1 - west(d)) ** .5, t, d) for h, t, d in local]      # 215-235 deg: both cells carry the same swell and share its energy
    return out, src if near else None                            # without the sea off the beach we do not know: easterly swell would be missing


# ---------- 3 break ----------
def face_height(h0, period):
    """Short-period sea breaks smaller than the formula says (Caldwell & Aucan 2007), hence the cut below 12 s."""
    return breaking([(h0, period, None)])


def breaking(parts):
    """The same for several trains: energy flux adds up, breaker heights do not. The cut for short sea goes with its own train:
    on the mean period it made the whole wave smaller when a wind sea came on top."""
    return FACE * 0.39 * G ** 0.2 * sum(h * h * t * lerp(t, SHORT) ** 2.5 for h, t, _ in parts) ** 0.4


# ---------- 5 wind ----------
def local_wind(site, speed, gust, wdir):
    """The blended forecast, corrected where a station measured it (research/wind.md). Cape: Sagres, 2021-26, north wind as forecast, the
    rest 10 to 25% weaker and turned 10 to 25 degrees anticlockwise. Lagos to Portimao: Praia da Rocha and the airfield, 2020-26, east to
    south-east wind up to 25% stronger, nothing from south-west over north to north-east. Elsewhere no station stands for the beaches: no change."""
    if site in ("lagos", "portimao"):
        k = 1 + .25 * max(0, math.cos(math.radians(wdir - 110)))
        return speed * k, gust * k, wdir
    if site != "sagres":
        return speed, gust, wdir
    c = math.cos(math.radians(wdir))
    return speed * (.88 + .16 * c), gust * (.88 + .16 * c), (wdir - 13 + 11 * c) % 360


def wind_score(speed, gust, wdir, spot):
    """(score 0-1, sector, sheltered). Wind direction is where it blows from.

    spot["wind8"] rates N, NE, E ... NW from local knowledge: 1 stays clean, 0.5 behaves like cross-shore, 0 straight
    onshore. That covers cliffs and headlands, which plain angles miss.
    """
    v = 0.7 * speed + 0.3 * max(speed, gust * 0.75)
    for a, b, k in spot.get("calm", []):                          # tucked under a cliff: only part of the wind gets in
        out = min((a - wdir) % 360, (wdir - b) % 360) if (wdir - a) % 360 > (b - a) % 360 else -min((wdir - a) % 360, (b - wdir) % 360)
        v *= lerp(out, [(-10, k), (10, 1)])                       # degrees outside the shelter: it opens over 20 deg, not at one
    j = wdir % 360 / 45
    lo, f = int(j) % 8, j % 1
    side = spot["wind8"][lo] * (1 - f) + spot["wind8"][(lo + 1) % 8] * f
    on_ = lerp(v, [(0, .97), (6, .92), (11, .74), (16, .50), (22, .28), (30, .10), (40, .03)])
    cr = lerp(v, [(0, .97), (8, .94), (14, .80), (20, .62), (28, .40), (38, .20), (50, .08)])
    of = lerp(v, [(0, .97), (5, 1.0), (22, 1.0), (32, .82), (42, .55), (55, .25)])
    s = lerp(side, [(.1, on_), (.5, cr), (.9, of)])
    off = abs(angdiff(wdir, spot["facing"]))                      # 0 = straight onshore, 180 = straight offshore
    sector = "onshore" if off < 60 else "cross" if off < 115 else "offshore"
    return s, sector, side >= .75 and sector != "offshore"


# ---------- 6 tide ----------
def tide_state(z, ext, i):
    """Where the water is between the nearest low (0) and high (1), and which way it moves."""
    lo = [e for e in ext if e[2] == "low"]
    hi = [e for e in ext if e[2] == "high"]
    if not lo or not hi or z[i] is None:
        return 0.5, 0
    a = min(lo, key=lambda e: abs(e[0] - i))[1]
    b = min(hi, key=lambda e: abs(e[0] - i))[1]
    f = max(0.0, min(1.0, (z[i] - a) / (b - a))) if b > a else 0.5
    nxt = z[i + 1] if i + 1 < len(z) and z[i + 1] is not None else z[i]
    return f, 1 if nxt > z[i] else -1


# ---------- 7 shape ----------
SHUTS = 2.4           # how fast the risk grows with size: 1.7 at Arrifana, 3.1 at Amado, 151 webcam pictures on 95 days (engine/tune.py)


def shape(spot, now, hold=1.0):
    """The chance that the whole beach closes out, 0 to 1. Many close-outs with open sections in between do not count.

    now: {"face": m, "tide": 0-1}
    hold: what our own sightings taught us about this beach's limit (engine/learn.py), 1 = as given
    spot["closes"]: "face" = set-wave face at which it is even odds, "tide" = how much of that is left at low and at high.
    Size decides; how lined-up the swell is did not help to predict it (28 Dec 2026).
    """
    c = spot.get("closes")
    if not c or now["face"] <= 0:                                  # points and reefs: the rock makes them peel
        return 0.0
    limit = hold * c["face"] * lerp(now["tide"], [(.1, c["tide"][0]), (.5, 1), (.9, c["tide"][1])])
    return 1 / (1 + (limit / now["face"]) ** SHUTS)


DAY_HALF, DAY_TIDE, DAY_SMALLER = 3.0, .35, .15     # a close-out seen today: half gone after this many hours; gone with this change in tide (0 low, 1 high), and in waves this much smaller (log)


def today(seen, hour, face, tide):
    """Factor on the limit for one hour of the day a beach was seen closing. seen: [log shift, hour, face, tide] from learn.same_day(), or None.
    At that size and bigger it holds; it fades with the hours, with the tide and once the sets are clearly smaller."""
    if not seen:
        return 1.0
    shift, at, f, t = seen
    small = min(0.0, math.log(max(.05, face) / max(.05, f)) + .1)
    return math.exp(shift * .5 ** (abs(hour - at) / DAY_HALF) * math.exp(-((tide - t) / DAY_TIDE) ** 2 - (small / DAY_SMALLER) ** 2))


def shape_word(x):
    return "open" if x < .35 else "some close-outs" if x < .6 else "closing out"


# ---------- 8 fit ----------
_mine = ROOT / "shared/profile.json"
PROFILE = json.loads((_mine if _mine.exists() and not os.environ.get("SURF_DEFAULT_TASTE") else ROOT / "engine/profile.json").read_text(encoding="utf-8"))     # "advanced" is the group itself
_a, _b = PROFILE["sweet_spot_m"]
_p = PROFILE["power_ok"]
MY_SIZE = [(.35 * _a, 0), (.62 * _a, .35), (.83 * _a, .7), (_a, 1), (_b, 1), (1.12 * _b, .7), (1.27 * _b, .3), (1.46 * _b, 0)]
MY_POWER = [(_p, 1), (1.33 * _p, .8), (1.78 * _p, .45), (2.22 * _p, .2), (2.9 * _p, 0)]
SIZE = {
    "beginner": [(0.22, 0), (0.4, .75), (0.5, 1), (0.8, 1), (1.0, .6), (1.25, .15), (1.4, 0)],      # above waist high only with an instructor
    "intermediate": [(.42, 0), (.52, .3), (.6, .6), (.8, 1), (1.2, 1), (1.35, .75), (1.5, .4), (1.7, 0)],      # [G] waist to chest high, from the guides' words for the peaks
    "advanced": MY_SIZE,
    "expert":   [(0.85, 0), (1.3, .4), (1.9, .85), (2.3, 1), (3.7, 1), (4.7, .7), (5.8, .3), (6.8, 0)],
}
PERIOD = {
    "beginner": [(4.5, .1), (6, .45), (8, .9), (12, 1), (15, .9), (18, .75)],      # below 6 s it is wind chop, not surf
    "intermediate": [(4.5, .1), (6, .4), (8, .85), (10, 1), (15, 1), (18, .85)],
    "advanced": [(5, .15), (7, .5), (9, .85), (12, 1), (18, 1)],
    "expert":   [(5, .1), (7, .4), (9, .75), (12, .95), (14, 1), (18, 1)],
}


TASTE = {"intermediate": {"power_ok": 24, "current_weight": .2, "hollow_weight": .2},      # [G] about half the power of "advanced"; steep waves cost more, the current of the hour does in PULL
         "advanced": PROFILE}


CLOSING = {"beginner": .3, "intermediate": 1.0, "advanced": 1.0, "expert": 1.0}    # score lost when every set closes out: no open face, no surf (beginners still have white water)


USUAL = .3                                                    # this much risk is part of every beach break


CAP = [(0.85, 1), (1.0, .7), (1.2, .15), (1.35, 0)]           # set waves as a share of what the beach holds at this level


def fit(spot, level, face, period, wind, tide_frac, bias=0.0, rising=True, closing=0.0):
    q = spot["quality"][level]
    if not q:
        return 0.0
    cap = lerp(face / spot["max_face"][level], CAP)
    open_ = 1 - CLOSING[level] * max(0, closing - USUAL) / (1 - USUAL)
    size = lerp(face, SIZE[level]) * min(cap, open_)
    if level in TASTE:
        me = TASTE[level]
        power = face * face * period * (1 + me["current_weight"] * (spot["current"] - 1)) * _p / me["power_ok"]
        throw = me["hollow_weight"] * spot["hollow"] * lerp(face, [(1.2, .6), (1.8, 1), (2.5, 2)])      # hollow spots start barrelling with size
        size *= lerp(power, MY_POWER) * max(0, 1 - throw)
    if spot.get("min_face"):                                      # points and reefs that need size before they break
        size *= lerp(face / spot["min_face"], [(.7, 0), (.95, .8), (1.1, 1)])
    t = lerp(tide_frac, [(0.1, spot["tide"][0]), (0.5, spot["tide"][1]), (0.9, spot["tide"][2])])
    t *= 1 if rising else spot.get("falling", 1)                   # some beaches are clearly better on the way in
    s = 10 * q * size * wind ** (0.8 if level == "beginner" else 1.0) * t * lerp(period, PERIOD[level])
    return round(max(0.0, min(10.0, s + bias * min(1, s / 2.5))), 1)      # what we learned fades in, so a hopeless hour stays hopeless


PULL = {"intermediate": (0, .06, .16, .16)}                   # [G] share of the score a weak, noticeable, strong, dangerous current takes with little paddle power. Small on purpose (Florian, 29 Dec 2026): with enough power it is fine, see people.json.
                                                              # The same m/s as before the words moved up a step on 30 Dec 2026: from .5 a little, from .9 more


def pulled(level, score, water):
    """The current of this hour takes a little off. For the older levels only the value of the beach counts: their hours did not get better with it."""
    return round(score * (1 - PULL[level][currents.WORDS.index(water["word"])]), 1) if level in PULL and water else score


# ---------- 9 how sure ----------
GOOD, WASTED = 6, 3                                              # scores: a good session, and one not worth the drive
MISS_DAY, MISS_BEACH = .20, {"west": .15, "sagres": .30, "south": .30}      # usual miss in set size, as a share: new every day, and belonging to a beach nobody checked
MISS_WIND, MISS_START, MISS_TURN = 5, 1.2, 20                    # usual miss in wind: km/h, hours early or late, degrees
_z = NormalDist().inv_cdf
DRAWS = [[_z((i + .5) / 100)] + [_z((i + .5) * a % 1) for a in (.8192, .6711, .5497)] for i in range(100)]      # evenly spread, the same for every beach and every run


def session(spot, level, hours, a, b, size=1.0, wind=0.0, late=0.0, turn=0.0, bias=0.0, hold=1.0, closing=None, surface=None):
    """Mean score of the hours a to b (indices), had the size been that many times bigger and the wind stronger, later or turned.
    closing, surface: this share of close-outs or this wind score in every hour instead of the forecast one (engine/gate.py)."""
    tot = 0.0
    for i in range(a, b):
        r = hours[i]
        x = max(0.0, min(len(hours) - 1.001, i - late))
        p, q, f = hours[int(x)], hours[int(x) + 1], x % 1
        speed, gust = (max(0.0, p[k] * (1 - f) + q[k] * f + wind * w) for k, w in (("wind", 1), ("gust", 1.3)))
        ws = wind_score(speed, max(speed, gust), (p["wdir"] + angdiff(q["wdir"], p["wdir"]) * f + turn) % 360, spot)[0] if surface is None else surface
        face = r["face"] * size
        tot += pulled(level, fit(spot, level, face, r["period"], ws, r["tide"], bias, r["trend"] > 0, shape(spot, {"face": face, "tide": r["tide"]}, hold * r.get("held", 1.0)) if closing is None else closing), r.get("current"))
    return tot / (b - a)


def odds(spot, level, hours, a, b, lead=0.0, looks=0, **known):
    """[share of good sessions, share of wasted ones, average score] over a hundred versions of the day.

    looks: how often we have seen this beach ourselves. That narrows the part of the miss that belongs to the beach.
    """
    own = [r["sd"] for r in hours[a:b] if r.get("sd") is not None]
    sd = sum(own) / len(own) if own else math.sqrt(MISS_DAY ** 2 + (lerp(lead, RANGE) / 1.28) ** 2 + MISS_BEACH[spot["region"]] ** 2 / (1 + 2 * looks))
    got = [session(spot, level, hours, a, b, math.exp(sd * s), MISS_WIND * w, MISS_START * l, MISS_TURN * t, **known) for s, w, l, t in DRAWS]
    return [round(sum(x >= GOOD for x in got) / len(got), 2), round(sum(x < WASTED for x in got) / len(got), 2), round(sum(got) / len(got), 1)]


TRUST, OFTEN = .5, (.4, .3)      # how far our own odds are believed; how often sessions in surfable size were good and bad anyway (100 reports nobody selected, research/score_check.md)
HOPELESS = .15                    # below this chance of a good session (above 1 - this of a wasted one) the pull fades out: see honest()


def honest(odds):
    """The odds as we may state them. On old reports "0 in 100" came true in a third of the cases: the spread we price in is not all that can go
    differently, and people differ. Half trust is a choice: the reports, with their coarse weather, would trust us even less.

    The pull towards OFTEN fades out on hours we call hopeless. Pulled all the way, such hours read "2 in 10 good" where 1 in 100 came true: on the
    hours the page shows, 281 webcam days of tune and dev weeks, intermediates were told 31% and got 17%, now 23%. Where the call is open (our own
    chance 15% or more) and at the top, nothing changes (research/odds.md, 30 Dec 2026)."""
    good, bad = odds[0], odds[1]
    pg, pb = (1 - TRUST) * min(1, good / HOPELESS), (1 - TRUST) * min(1, (1 - bad) / HOPELESS)
    return [round(good + pg * (OFTEN[0] - good), 2), round(bad + pb * (OFTEN[1] - bad), 2), odds[2]]


def at_beach(lift=1.0):
    """The honest range as shares of the size we state. lift: what our own sightings added to the bare model. Whether that lasts beyond a few days
    nobody has shown (research/small_bays.md), so the range reaches half of the way back to what the bare model would allow."""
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


def hour(spot, raw, off, z, ext, view, i, corr, day=None):
    o = off["W3" if spot["region"] == "west" else "SW"][i]
    parts, src = arriving(spot, raw, off, view, i)
    e, flux = sum(h * h for h, _, _ in parts), sum(h * h * t for h, t, _ in parts)
    raw_face = breaking(parts)
    per = sum(h * h * t * t for h, t, _ in parts) / flux if e else 0  # each train counts by the flux it brings to the break
    tf, trend = tide_state(z, ext, i)
    raw_face *= spot["factor"]
    sd = None
    if sizes.ON:
        ahead = lerp(o["lead"], RANGE) * (1.45 if o["spread"] > APART and o["lead"] > 1 else 1)          # today's forecast error is part of the fitted day error
        raw_face, sd = sizes.fused(spot, raw_face, parts, per, tf, math.sqrt(max(0, ahead ** 2 - RANGE[0][1] ** 2)) / sizes.Z80)
    elif spot.get("tide_size"):                                     # beaches that nearly stop breaking at some tide
        raw_face *= lerp(tf, [(0.1, spot["tide_size"][0]), (0.5, spot["tide_size"][1]), (0.9, spot["tide_size"][2])])
    face = raw_face * size_factors(corr, day).get(spot["id"], 1.0)
    if sd is not None:
        sd = sizes.narrower(spot, sd, corr.get("sure", {}).get(day, {}).get(spot["id"], 0.0))          # what fresh sightings tell us narrows the range
    held = today(corr.get("closes_day", {}).get(day, {}).get(spot["id"]), int(raw["sea"]["sagres"]["time"][i][11:13]) + .5, face, tf) if day else 1.0
    closing = shape(spot, {"face": face, "tide": tf}, corr.get("closes", {}).get(spot["id"], 1.0) * held)
    w = raw["wind"][spot["wind"]]
    sp, gu, wd = blend_wind(w, i)
    if sp is not None:
        sp, gu, wd = local_wind(spot["wind"], sp, gu, wd)
    gone = [n for n, x in (("wave", src), ("wind", sp)) if x is None]      # without wind or waves there is no rating: a gap must never read as a glassy or a flat hour
    if sp is None:
        sp = gu = wd = 0.0
    ws, sector, lee = wind_score(sp, gu, wd, spot)
    storm = after.thunder(w, i)
    water = currents.current(spot, parts, face, (tf, z[i], trend), (sp, gu, wd))                # for information: in the score it did not beat the value from local knowledge
    lo, hi = (math.exp(-sizes.Z80 * sd), math.exp(sizes.Z80 * sd)) if sd is not None else at_beach(size_factors(corr, day).get(spot["id"], 1.0))
    return {"gone": gone, "storm": storm, "parts": parts, "face": face, "lo": face * lo, "hi": face * hi, "sd": sd, "raw_face": raw_face, "period": per, "wind": sp, "gust": gu, "wdir": wd, "sector": sector, "lee": lee,
            "ws": ws, "tide": tf, "tide_m": z[i], "trend": trend, "shape": closing, "held": held, "current": water, "drift": abs(water["along"]), "backwash": terrain.backwash(spot["id"], z[i]), "spread": o["spread"], "src": src,
            "fit": {lv: pulled(lv, fit(spot, lv, face, per, ws, tf, corr["quality"].get(lv, {}).get(spot["id"], 0), trend > 0, closing), water) if not gone and storm < after.STORMY else 0.0 for lv in LEVELS}}


def blend_wind(w, i):
    """Vector mean of the wind models, speed kept as the mean of speeds. (None, None, None) when no model has the hour."""
    us = vs = sp = gu = n = g = 0
    for m in ("ecmwf_ifs", "ecmwf_ifs", "best_match", "meteofrance_arpege_europe", "gfs_seamless"):  # ECMWF counts double. Other weights came out within 3% at Sagres, Sines and Faro
        s, d = (w.get(f"wind_speed_10m_{m}") or [None] * (i + 1))[i], (w.get(f"wind_direction_10m_{m}") or [None] * (i + 1))[i]
        if s is None or d is None:
            continue
        us += s * math.sin(math.radians(d)); vs += s * math.cos(math.radians(d)); sp += s; n += 1
        q = (w.get(f"wind_gusts_10m_{m}") or [None] * (i + 1))[i]
        if q is not None:
            gu += q; g += 1
    if not n:
        return None, None, None
    return sp / n, gu / g if g else sp / n, math.degrees(math.atan2(us, vs)) % 360


def load(path=ROOT / "data/raw/latest.json"):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def load_spots():
    spots = json.loads((ROOT / "engine/spots.json").read_text(encoding="utf-8"))
    f = ROOT / "data/geo/wrap.json"
    wraps = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    if os.environ.get("SURF_LEVELS") == "1":                   # candidate beach levels, on trial (engine/tune.py candidate, research/levels.md)
        new = json.loads((ROOT / "engine/levels_candidate.json").read_text(encoding="utf-8"))
        for s in spots:
            s["factor"] = new.get(s["id"], s["factor"])
    for s in spots:
        if s["region"] != "west":
            s["wrap"], s["wrap_scale"] = wraps[s["id"]]["share"], wraps[s["id"]]["scale"]
            if SEAFLOOR == "blend" and "scale" in TRANSFER.get(s["id"], {}):      # the log correction, refitted for the blend
                s["wrap_scale"], s["floor_scale"] = 1, TRANSFER[s["id"]]["scale"]
    return [sizes.pure(s) for s in spots] if sizes.ON else spots


class _Hours:
    """Diary passes read individual hours by index, often at only one or two beaches."""
    def __init__(self, at):
        self.at = at

    def __getitem__(self, i):
        return self.at(i)


def run(raw=None, corr=None, *, lazy=False):
    raw = raw or load()
    corr = corr or {"height": {}, "quality": {}}
    spots = load_spots()
    views = json.loads((ROOT / "data/geo/exposure.json").read_text(encoding="utf-8"))
    off = prepare(raw)
    times = raw["sea"]["sagres"]["time"]
    z, t0 = tide.series(times), datetime.fromisoformat(times[0])
    ext = [((t - t0).total_seconds() / 3600, v, k) for t, v, k in tide.extremes(t0 - timedelta(hours=8), t0 + timedelta(hours=len(times) + 8))]

    def series(spot):
        def at(i):
            return hour(spot, raw, off, z, ext, views[spot["id"]], i, corr, times[i][:10])
        return _Hours(at) if lazy else [at(i) for i in range(len(times))]

    return {"times": times, "tides": ext, "sea": z, "offshore": off, "spots": spots,
            "hours": {s["id"]: series(s) for s in spots}}


import currents  # noqa: E402  last, because it uses the helpers above
