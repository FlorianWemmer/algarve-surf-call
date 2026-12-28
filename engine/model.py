"""Offshore forecast -> what each spot does, hour by hour, and who it suits.

Steps, per spot and hour
 1 swell   three wave trains from the wave model, plus whatever its total holds beyond them
 2 shelter how much of each train reaches the beach
           west coast: open cell off the beach x what the real coastline lets through (engine/geometry.py)
           south coast: Atlantic swell on the open west side x a share per spot, direction and period, because the wave
           models disagree up to 19-fold inside the bays: geometric mean of rays traced over the real sea floor
           (research/seafloor.md) and an estimate from diffraction (engine/geometry.py); plus local S-E sea
 3 break   deep-water height + period -> breaking face height (Komar & Gaughan 1973, scaled to faces)
 4 learn   multiply by the correction learned from our own diary (engine/learn.py)
 5 wind    how each wind direction behaves at that beach, from local knowledge
 6 tide    where we are between low and high, against what the spot likes
 7 shape   does it peel or close out: size against what the banks hold, tide, and how long the wave crests are
 8 fit     size x wind x tide x period x shape x spot quality, per surfing level, 0-10
"""
import json, math, os, statistics as st
from datetime import datetime, timedelta
from pathlib import Path

import tide

ROOT = Path(__file__).resolve().parent.parent
LEVELS = ("beginner", "advanced", "expert")
FACE = 1.0                       # sizes are set waves (1.27 x the average large wave) as surfers call them (0.8 of trough to crest)
G = 9.81
WRAP_PERIOD = [(6, .7), (9, .85), (12, 1.0), (18, 1.05)]                  # local rule: short swell hardly gets round
BUOY = {"ncep_gfswave016": 1.05}                  # measured / modelled at the Sines buoys, five winters (research/buoy_validation.md)
MIX = {"meteofrance_wave": 3, "ecmwf_wam": 2, "ncep_gfswave016": 1}       # height off the coast is this weighted mean; EWAM and GWAM did not help off Sines
GROW = [(3, 1.0), (7, 1.05)]                      # by days ahead: in winter the models run low the further out they look
RANGE = [(0, .11), (3, .14), (5, .16), (7, .21)]  # by days ahead: 8 days in 10 the measured height off Sines was within this share of ours
APART = .25                                       # highest minus lowest of the three models, as a share of the mean. Beyond this the range is 1.45 x as wide
# Shares traced over the real sea floor: "blend" with the older estimate on the Sagres and south coast, "off", or "trace" alone everywhere
SEAFLOOR = os.environ.get("SURF_SEAFLOOR", "blend")
_f = ROOT / "data/geo/seafloor.json"
TRANSFER = json.loads(_f.read_text(encoding="utf-8")) if _f.exists() else {}
EASTERLY = 1.23                                   # same, for easterly sea on the south coast (Faro buoys)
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
    parts = lambda mod: [(v(f"{p}_height", mod) or 0, v(f"{p}_period", mod) or 0, v(f"{p}_direction", mod)) for p in ("swell_wave", "secondary_swell_wave", "tertiary_swell_wave", "wind_wave")]
    if v("wave_height") is not None:
        first, *others = parts(m)
        if whole:
            others += missing([first, *others], v("wave_height"), v("wave_period"), v("wave_direction"))
        out = [(first[0], first[1] * offshore["peak"], first[2])] + [(h, t * PEAK, d) for h, t, d in others]
        k, src = offshore["k"], m
    else:                                            # beyond Meteo-France range: NOAA, scaled to match it where both exist
        src = "ncep_gfswave016"
        out, k = parts(src), cell["noaa_scale"]
    return [(h * k, t, d) for h, t, d in out if h > 0.05 and t > 2 and d is not None], src


def days_ahead(raw, t):
    """How far ahead an hour is, counted from the moment the forecast was pulled. Past days replayed: 0."""
    made = raw.get("fetched")
    return max(0.0, (datetime.fromisoformat(t) - datetime.fromisoformat(made)).total_seconds() / 86400) if made else 0.0


def size_range(lead, spread):
    """Honest range of the height off the coast, as a share: 0.14 means +-14% on 8 days in 10. Not measured beyond 7 days: None.

    The step from there to the beach adds its own, larger miss."""
    return lerp(lead, RANGE) * (1.45 if spread > APART else 1) if lead <= 7 else None


def prepare(raw):
    """Per hour: blended height and agreement of the wave models offshore. Per cell: NOAA-to-Meteo-France ratio."""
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
            rows.append({"k": k, "spread": spread, "n": len(hs), "hs": best, "peak": peak,
                         "tp": st.median(peaks) if peaks else None, "dir": g("wave_direction_meteofrance_wave") or g("wave_direction_ncep_gfswave016")})
        off[key] = rows
    for c in raw["waves"].values():
        a, b = c["wave_height_meteofrance_wave"], c["wave_height_ncep_gfswave016"]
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
    key = (spot["id"], round(direction / 3), round(period))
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
    return min(1.0, k * lerp(period, WRAP_PERIOD))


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
    return new if SEAFLOOR == "trace" else min(1.1, math.sqrt(new * old) * spot.get("floor_scale", 1))


def arriving(spot, raw, off, view, i):
    """[(height at the beach line in deep-water terms, period, offshore direction)] and the model used."""
    w3 = off["W3"][i]
    if spot["region"] == "west" and "wrap" in spot:          # a sheltered west beach with published shares (Arrifana)
        tr, src = trains(raw["waves"][spot["cell"]], i, w3)
        return [(h * wrap(spot, d, t), t, d) for h, t, d in tr if 200 <= d <= 360], src
    if spot["region"] == "west":
        tr, src = trains(raw["waves"][spot["cell"]], i, w3)
        return [(h * exposure(spot, view, d, t), t, d) for h, t, d in tr], src
    atlantic, src = trains(raw["waves"]["SW"], i, off["SW"][i])
    local, _ = trains(raw["waves"][spot["cell"]], i, {"k": 1.0, "peak": w3["peak"]}, whole=False)      # in a bay the rest is mostly Atlantic swell, counted above
    out = [(h * reach(spot, d, t, wrap(spot, d, t)), t, d) for h, t, d in atlantic if 225 <= d <= 360 or d < 20]
    out += [(h * EASTERLY * exposure(spot, view, d, t), t, d) for h, t, d in local if 70 <= d < 225]
    return out, src


# ---------- 3 break ----------
def face_height(h0, period):
    """Short-period sea breaks smaller than the formula says (Caldwell & Aucan 2007), hence the cut below 12 s."""
    return FACE * lerp(period, SHORT) * 0.39 * G ** 0.2 * (period * h0 * h0) ** 0.4 if h0 > 0 else 0.0


# ---------- 5 wind ----------
def wind_score(speed, gust, wdir, spot):
    """(score 0-1, sector, sheltered). Wind direction is where it blows from.

    spot["wind8"] rates N, NE, E ... NW from local knowledge: 1 stays clean, 0.5 behaves like cross-shore, 0 straight
    onshore. That covers cliffs and headlands, which plain angles miss.
    """
    v = 0.7 * speed + 0.3 * max(speed, gust * 0.75)
    for a, b, k in spot.get("calm", []):                          # tucked under a cliff: only part of the wind gets in
        if (wdir - a) % 360 <= (b - a) % 360:
            v *= k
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
BANK = 400            # metres between sandbanks: mean of the inner bar at Truc Vert, the nearest surveyed Atlantic beach (Castelle)
CHOP = 7              # seconds: shorter waves roughen the face but do not break up the lines


def crest(parts, facing):
    """How far along the beach a wave stays in line, in metres.

    Bending over the shallows keeps the alongshore wavenumber of every train, so its spread offshore sets the length of
    the crests at the beach. Long period and one direction: long lines. Short period or two crossing swells: short peaks.
    """
    e = m = q = 0.0
    for h, t, d in parts:
        if t >= CHOP and h > 0:
            k = (2 * math.pi) ** 2 / (G * t * t)
            y = k * math.sin(math.radians(max(-70, min(70, angdiff(d, facing)))))      # further round than that has bent round a headland
            e += h * h; m += h * h * y; q += h * h * (y * y + (k * math.radians(lerp(t, SPREAD))) ** 2)
    return math.pi / math.sqrt(q / e - (m / e) ** 2) if e else 50.0


NORMAL = math.exp(-BANK / crest([(1, 12, 0)], 0))      # the guides' closing sizes are quoted for swell of about 12 s


def lines(parts, facing):
    """How lined-up the swell is, against ordinary 12 s swell (1). More: longer walls. Less: more peaks."""
    return math.exp(-BANK / crest(parts, facing)) / NORMAL


def shape(spot, now, hold=1.0):
    """0 = peels, 1 = the whole beach closes out: the share of set waves that break all at once.

    now: {"face": m, "tide": 0-1, "lines": how lined-up the swell is}
    hold: what our own sightings taught us about this beach's limit (engine/learn.py), 1 = as the guides say
    spot["closes"]: "face" = set-wave face at which half the sets close out, "tide" = how much of that is left at low and at high.
    Below that size a wave breaks on the bank and leaves a shoulder in the channel; above it, it breaks in the channel too.
    Wave heights inside a swell follow Rayleigh (Longuet-Higgins 1952), which gives the curve. engine/shape_check.py prints how often it is right.
    """
    c = spot.get("closes")
    if not c or now["face"] <= 0:                                  # points and reefs: the rock makes them peel
        return 0.0
    limit = hold * c["face"] * lerp(now["tide"], [(.1, c["tide"][0]), (.5, 1), (.9, c["tide"][1])])
    p = min(1.0, 3 * math.exp(-1.79 * (limit / now["face"]) ** 2))
    return 1 - (1 - p) ** now["lines"]


def shape_word(x):
    return "open" if x < .5 else "some close-outs" if x < .85 else "closing out"


# ---------- 8 fit ----------
_mine = ROOT / "shared/profile.json"
PROFILE = json.loads((_mine if _mine.exists() and not os.environ.get("SURF_DEFAULT_TASTE") else ROOT / "engine/profile.json").read_text(encoding="utf-8"))     # "advanced" is the group itself
_a, _b = PROFILE["sweet_spot_m"]
_p = PROFILE["power_ok"]
MY_SIZE = [(.35 * _a, 0), (.62 * _a, .35), (.83 * _a, .7), (_a, 1), (_b, 1), (1.12 * _b, .7), (1.27 * _b, .3), (1.46 * _b, 0)]
MY_POWER = [(_p, 1), (1.33 * _p, .8), (1.78 * _p, .45), (2.22 * _p, .2), (2.9 * _p, 0)]
SIZE = {
    "beginner": [(0.22, 0), (0.4, .75), (0.5, 1), (0.8, 1), (1.0, .6), (1.25, .15), (1.4, 0)],      # above waist high only with an instructor
    "advanced": MY_SIZE,
    "expert":   [(0.85, 0), (1.3, .4), (1.9, .85), (2.3, 1), (3.7, 1), (4.7, .7), (5.8, .3), (6.8, 0)],
}
PERIOD = {
    "beginner": [(4.5, .1), (6, .45), (8, .9), (12, 1), (15, .9), (18, .75)],      # below 6 s it is wind chop, not surf
    "advanced": [(5, .15), (7, .5), (9, .85), (12, 1), (18, 1)],
    "expert":   [(5, .1), (7, .4), (9, .75), (12, .95), (14, 1), (18, 1)],
}


CLOSING = {"beginner": .3, "advanced": 1.0, "expert": 1.0}    # score lost when every set closes out: no open face, no surf (beginners still have white water)


TOTAL = [(.05, 0), (.5, .2), (.75, .4), (.88, .7), (.97, 1)]  # many close-outs with open sections in between are fine, but the risk of a total one counts; that one is no surf


def fit(spot, level, face, period, wind, tide_frac, bias=0.0, rising=True, closing=0.0):
    q = spot["quality"][level]
    if not q:
        return 0.0
    cap = lerp(face / spot["max_face"][level], [(0.85, 1), (1.0, .7), (1.2, .15), (1.35, 0)])
    open_ = 1 - CLOSING[level] * lerp(closing, TOTAL)
    size = lerp(face, SIZE[level]) * min(cap, open_)
    if level == "advanced":
        power = face * face * period * (1 + PROFILE["current_weight"] * (spot["current"] - 1))
        throw = PROFILE["hollow_weight"] * spot["hollow"] * lerp(face, [(1.2, .6), (1.8, 1), (2.5, 2)])      # hollow spots start barrelling with size
        size *= lerp(power, MY_POWER) * max(0, 1 - throw)
    if spot.get("min_face"):                                      # points and reefs that need size before they break
        size *= lerp(face / spot["min_face"], [(.7, 0), (.95, .8), (1.1, 1)])
    t = lerp(tide_frac, [(0.1, spot["tide"][0]), (0.5, spot["tide"][1]), (0.9, spot["tide"][2])])
    t *= 1 if rising else spot.get("falling", 1)                   # some beaches are clearly better on the way in
    s = 10 * q * size * wind ** (0.8 if level == "beginner" else 1.0) * t * lerp(period, PERIOD[level])
    return round(max(0.0, min(10.0, s + (bias if s > 1 else 0))), 1)


# ---------- everything ----------
def hour(spot, raw, off, z, ext, view, i, corr, day=None):
    o = off["W3" if spot["region"] == "west" else "SW"][i]
    parts, src = arriving(spot, raw, off, view, i)
    e, flux = sum(h * h for h, _, _ in parts), sum(h * h * t for h, t, _ in parts)
    raw_face = face_height(math.sqrt(e), flux / e) if e else 0.0      # energy flux adds up over the trains, breaker heights do not
    per = sum(h * h * t * t for h, t, _ in parts) / flux if e else 0  # each train counts by the flux it brings to the break
    tf, trend = tide_state(z, ext, i)
    raw_face *= spot["factor"]
    if spot.get("tide_size"):                                     # beaches that nearly stop breaking at some tide
        raw_face *= lerp(tf, [(0.1, spot["tide_size"][0]), (0.5, spot["tide_size"][1]), (0.9, spot["tide_size"][2])])
    face = raw_face * corr.get("daily", {}).get(day, corr["height"]).get(spot["id"], 1.0)
    lined = lines(parts, spot["facing"])
    closing = shape(spot, {"face": face, "tide": tf, "lines": lined}, corr.get("closes", {}).get(spot["id"], 1.0))
    w = raw["wind"][spot["wind"]]
    sp, gu, wd = blend_wind(w, i)
    ws, sector, lee = wind_score(sp, gu, wd, spot)
    return {"face": face, "raw_face": raw_face, "period": per, "wind": sp, "gust": gu, "wdir": wd, "sector": sector, "lee": lee,
            "ws": ws, "tide": tf, "trend": trend, "shape": closing, "lines": lined, "spread": o["spread"], "src": src,
            "fit": {lv: fit(spot, lv, face, per, ws, tf, corr["quality"].get(lv, {}).get(spot["id"], 0), trend > 0, closing) for lv in LEVELS}}


def blend_wind(w, i):
    """Vector mean of the wind models, speed kept as the mean of speeds."""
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
        return 0.0, 0.0, 0.0
    return sp / n, gu / g if g else sp / n, math.degrees(math.atan2(us, vs)) % 360


def load(path=ROOT / "data/raw/latest.json"):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def load_spots():
    spots = json.loads((ROOT / "engine/spots.json").read_text(encoding="utf-8"))
    f = ROOT / "data/geo/wrap.json"
    wraps = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    for s in spots:
        if s["region"] != "west":
            s["wrap"], s["wrap_scale"] = wraps[s["id"]]["share"], wraps[s["id"]]["scale"]
            if SEAFLOOR == "blend" and "scale" in TRANSFER.get(s["id"], {}):      # the log correction, refitted for the blend
                s["wrap_scale"], s["floor_scale"] = 1, TRANSFER[s["id"]]["scale"]
    return spots


def run(raw=None, corr=None):
    raw = raw or load()
    corr = corr or {"height": {}, "quality": {}}
    spots = load_spots()
    views = json.loads((ROOT / "data/geo/exposure.json").read_text(encoding="utf-8"))
    off = prepare(raw)
    times = raw["sea"]["sagres"]["time"]
    z, t0 = tide.series(times), datetime.fromisoformat(times[0])
    ext = [((t - t0).total_seconds() / 3600, v, k) for t, v, k in tide.extremes(t0 - timedelta(hours=8), t0 + timedelta(hours=len(times) + 8))]
    return {"times": times, "tides": ext, "sea": z, "offshore": off, "spots": spots,
            "hours": {s["id"]: [hour(s, raw, off, z, ext, views[s["id"]], i, corr, times[i][:10]) for i in range(len(times))] for s in spots}}
