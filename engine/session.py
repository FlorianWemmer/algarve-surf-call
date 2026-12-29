"""What the session itself will be like, beyond how good the wave is: the paddle out, how many waves you get, light, sun, warnings, what to wear.

    python3 engine/session.py            check against measured numbers, no network
    python3 engine/session.py warnings   today's official warnings

Where each number comes from is written beside it:  [M] measured or published, [D] worked out from measured things, [G] our guess.
Sources and tests: research/session.md. Nothing in here needs a feed that the forecast does not already pull, except the warnings
(IPMA open data, no key). Hooks for better numbers, used when a spot or an hour has them:
    spot["channel"]  0-1, share of the white water a surfer avoids who knows the way out (0 = straight through)
    now["drift"]     m/s along the beach at the line-up; without it the guides' word for the current is used
"""
import json, math, sys
from datetime import datetime, timedelta
from functools import lru_cache
from pathlib import Path

import sets, trip

ROOT = Path(__file__).resolve().parent.parent


def lerp(x, pts):
    if x <= pts[0][0]:
        return pts[0][1]
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        if x <= x2:
            return y1 + (y2 - y1) * (x - x1) / (x2 - x1)
    return pts[-1][1]


# ---------- the paddle out ----------
# [M] slope of the sand at low, mid and high water from 23 to 27 satellite passes per beach (research/sandbanks.md)
_f = ROOT / "data/geo/sandbanks.json"
SLOPE = {b["id"]: (b["slope"]["low"], b["slope"]["mid"], b["slope"]["high_at_least"]) for b in json.loads(_f.read_text(encoding="utf-8"))["beaches"] if b.get("slope")} if _f.exists() else {}
USUAL = {"west": (.02, .03, .04), "sagres": (.03, .05, .06), "south": (.03, .05, .09)}      # [D] middle of the beaches we have, for those we don't
STANDARD = (.025, .035, .045)       # [D] the beach an ordinary paddle out is compared with
ROUND = {"arrifana-point": 350, "carrapateira-left": 200, "ingrina": 150, "zavial-point": 250}      # [G] points: metres round the side, mostly in deep water
DEPTH = 1.56                        # [D] main sets break in 1.56 x their face: face = 0.8 of trough to crest, which breaks at 0.8 of the depth
#                                     Against 14 satellite readings on 9 beaches: on average 15% too far, typically off by a factor 1.5, by 3 in very small surf
WADE = 1.0                          # [G] up to here you walk
SPEED = {"beginner": .6, "advanced": .85, "expert": 1.1}      # m/s. [M] 0.8-1.1 over six minutes for trained surfers, 1.15 for competitors; "advanced" at the low end: back after a break [G]
UNDER, BACK = 4.0, 4.0              # [G] per broken wave: seconds under and coming up again, and metres pushed back per metre of white water
BORE = .5                           # [M] white water is about half as high as the water is deep


def _slope(slope, level):
    """level: metres above mean sea level. The satellite slopes belong to -1.1, -0.2 and +0.7 m."""
    return slope[0] if level < -.65 else slope[1] if level < .25 else slope[2]


def way_out(spot, level, face, z, every, slope=None):
    """(metres to paddle, minutes, duck dives) from where you can still stand to where the main sets break.

    face: main set face, z: water level above the mean, every: seconds between waves (sets.rhythm()["wave_every"]).
    Straight through the white water, without waiting for a lull. A channel makes it easier, bad timing harder.
    """
    if level == "beginner" or face <= 0 or not every:                # they stay where they can stand
        return 0, 0.0, 0
    v, miss = SPEED[level], 1 - spot.get("channel", 0)
    out = t = n = 0.0
    def leg(dx, depth, part):
        nonlocal out, t, n
        broken = sets._share(depth / (DEPTH * face)) * part          # share of waves that have already broken where it is this deep
        lost = broken * (UNDER + BACK * BORE * depth / v)
        net = v * max(.15, 1 - lost / every)                         # never slower than this: there are lulls
        out += dx; t += dx / net; n += broken * dx / net / every
    if spot["id"] in ROUND and slope is None:
        for k in range(10):
            leg(ROUND[spot["id"]] / 10, DEPTH * face * (.5 + k / 18), .3 * miss)
        return round(out), t / 60, round(n)
    slope = slope or SLOPE.get(spot["id"]) or USUAL[spot["region"]]
    d = WADE
    while d < DEPTH * face:
        leg(.1 / _slope(slope, z - d), d + .05, miss)
        d += .1
    return round(out), t / 60, round(n)


def _busy(minutes, hold, waves):
    """Minutes of paddling in an hour: out once per hour and a half, half the way back after each wave, 25 s to get into one [G], and staying in place."""
    b = minutes / 1.5 + waves * (.5 * minutes + .4)
    return min(60.0, b + hold * max(0, 60 - b - waves * .22))


@lru_cache(maxsize=None)
def _extra(id, region, channel, current, face, tide):
    spot, z = {"id": id, "region": region, "channel": channel, "current": current}, (tide - .5) * 2      # [M] high and low lie 1 m either side of the mean on an average day
    here, usual = ((way_out(spot, "advanced", face, z, 11, flat)[1], drift({"current": c}, face) / SPEED["advanced"]) for flat, c in ((None, current), (STANDARD, 1)))
    return _busy(*here, 6) / _busy(*usual, 6)


def paddle_factor(spot, face, tide, weight):
    """For the score: 1 when an hour here costs no more paddling than usual FOR THIS SIZE, 1 - weight when it costs twice as much:
    flat beaches with wide white water, and strong current. Size itself is not counted, the power limit does that already."""
    if not weight:
        return 1.0
    x = _extra(spot["id"], spot["region"], spot.get("channel", 0), spot.get("current", 1), round(face, 1), round(tide, 1))
    return 1 - weight * max(0.0, min(1.0, math.log2(max(1.0, x))))


def drift(spot, face):
    """[G] m/s along the beach at the line-up from the guides' word for the current (0 none to 3 strong) and the size."""
    return min(1.0, .15 * spot.get("current", 1) * math.sqrt(max(0, face) / 1.5))


def effort(spot, level, now, waves):
    """{"metres", "minutes", "dives", "hold" share of the time spent paddling only to stay in place, "per_hour" minutes of paddling, "word"}

    Recreational surfers paddle 27 minutes of an hour (SD 6) at 80% of their highest heart rate [M, Barlow 2014].
    """
    beat = sets.rhythm(now["parts"], now["face"])["wave_every"]
    m, t, n = way_out(spot, level, now["face"], now["tide_m"], beat)
    hold = min(1.0, now.get("drift", drift(spot, now["face"])) / SPEED[level])
    if level == "beginner":
        word = "easy" if spot.get("current", 1) <= 1 else "normal"
        return {"metres": 0, "minutes": 0.0, "dives": 0, "hold": round(hold, 2), "per_hour": None, "word": word}
    word = "hard" if t > 9 or hold >= .45 or n > 25 else "easy" if t < 4 and hold < .3 else "normal"      # [G] limits, set on our own six notes
    return {"metres": m, "minutes": round(t, 1), "dives": n, "hold": round(hold, 2), "per_hour": round(_busy(t, hold, waves)), "word": word}


# ---------- waves for you ----------
PER_PEAK = 8                        # [G] surfers on one peak when a beach feels full; gives Arrifana 3 peaks and Beliche 2, as seen on site
RIDE = 13                           # [M] seconds, average ride of 39 recreational surfers in 60 sessions
REST = 90                           # [D] seconds to rest and choose a wave: makes 19 waves an hour alone in easy surf, measured 20.6 (SD 11)
TAKE = .43                          # [D] scaled so that six surfers on a peak in ordinary surf get 6.4 each: 68,008 waves in 7,969 sessions
#                                     of GPS watch wearers worldwide is 8.5 per session, about 80 minutes long
SKILL = {"advanced": .8, "expert": 1.3}      # [G] share of the waves you get against the average surfer beside you
SPREAD = (.8, 1.25)                 # [G] on top of the range of the crowd; single surfers differ more: SD 55% of the mean in the same study


def waves(spot, level, now, people, full, minutes=None):
    """(waves ridden per person and hour, low, high). people: [expected surfers in the water, low, high]; full: number from which the beach feels crowded."""
    if now["face"] <= 0:
        return 0.0, 0.0, 0.0
    if level == "beginner":                                          # [G] white water comes for everybody; walking back and resting set the pace
        w = 12 * min(1, now["face"] / .4)
        return round(w, 1), round(w * .65, 1), round(w * 1.4, 1)
    r = sets.rhythm(now["parts"], now["face"])
    if not r["wave_every"] or not r["worth"]:
        return 0.0, 0.0, 0.0
    offered = 3600 / r["wave_every"] * r["worth"] * (1 - now["shape"])      # per peak and hour, worth taking and not closing out
    if minutes is None:
        minutes = way_out(spot, level, now["face"], now["tide_m"], r["wave_every"])[1]
    alone = 3600 / (RIDE + REST + 30 * minutes)
    def share(n):
        each = max(1.0, (n + 1) * PER_PEAK / full)
        return 1 / (1 / alone + 1 / max(.05, offered * TAKE * SKILL[level] / each))
    n, low, high = people
    return round(share(n), 1), round(share(high) * SPREAD[0], 1), round(min(alone, share(low) * SPREAD[1]), 1)


def crowd_cost(w, level):
    """Points off the ranking, not off the rating, when a crowd leaves few waves. [G] At most about what an hour's drive costs."""
    return 0.0 if level == "beginner" else lerp(w, [(1, 1.2), (3, .6), (6, 0)])


# ---------- sun and light ----------
def sun(when, lat=37.05, lon=-8.9):
    """(azimuth, height) of the sun in degrees at a Portuguese local time. [M] NOAA's formulas, good to a few tenths of a degree."""
    u = trip.to_utc(when)
    g = 2 * math.pi / 365 * (u.timetuple().tm_yday - 1 + (u.hour + u.minute / 60 - 12) / 24)
    eq = 229.18 * (.000075 + .001868 * math.cos(g) - .032077 * math.sin(g) - .014615 * math.cos(2 * g) - .040849 * math.sin(2 * g))
    dec = .006918 - .399912 * math.cos(g) + .070257 * math.sin(g) - .006758 * math.cos(2 * g) + .000907 * math.sin(2 * g) - .002697 * math.cos(3 * g) + .00148 * math.sin(3 * g)
    ha = math.radians((u.hour * 60 + u.minute + eq + 4 * lon) / 4 - 180)
    la = math.radians(lat)
    up = math.asin(math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(ha))
    az = math.degrees(math.atan2(math.sin(ha), math.cos(ha) * math.sin(la) - math.tan(dec) * math.cos(la))) + 180
    return az % 360, math.degrees(up)


def glare(spot, when, code=None):
    """0-1: how much the sun stands behind the waves you are watching. [G] limits: within 50 degrees of straight out to sea, below 30 degrees.
    Clouds end it: weather code 3 and above."""
    if code is not None and code >= 3:
        return 0.0
    az, up = sun(when)
    side = abs((az - spot["facing"] + 180) % 360 - 180)
    return round(lerp(side, [(25, 1), (60, 0)]) * lerp(up, [(-1, 0), (0, 1), (12, 1), (35, 0)]), 2)


def ends(to, out_by):
    """When a window really ends, HH:MM: the full hour, or when it is time to be out of the water."""
    return min(f"{to:02d}:00", out_by)


@lru_cache(maxsize=None)
def light(day):
    """(first, last) minute of light to surf in, and civil dawn and dusk, as datetimes. [G] 10 minutes after sunset you should be on your way in."""
    t0 = datetime.fromisoformat(day)
    def when(height, rising):
        m = range(0, 720) if rising else range(1439, 720, -1)
        return next((t0 + timedelta(minutes=k) for k in m if sun(t0 + timedelta(minutes=k))[1] >= height), None)
    rise, set_ = when(-.83, True), when(-.83, False)
    out = set_ + timedelta(minutes=10)
    return {"dawn": when(-6, True), "first": rise - timedelta(minutes=15), "rise": rise, "set": set_, "out_by": out - timedelta(minutes=out.minute % 5), "dusk": when(-6, False)}


# ---------- weather ----------
MODELS = ("best_match", "ecmwf_ifs", "meteofrance_arpege_europe", "gfs_seamless")


def codes(wind, i):
    return [c for c in ((wind.get(f"weather_code_{m}") or [None] * (i + 1))[i] for m in MODELS) if c is not None]


def thunder(wind, i):
    """Share of the weather models with a thunderstorm in this hour or the one before. Out of the water until 30 minutes after the last thunder [M, CDC and Surf Life Saving]."""
    return max((sum(c >= 95 for c in cs) / len(cs) for cs in (codes(wind, j) for j in (max(0, i - 1), i)) if cs), default=0.0)


STORMY = .5                         # [G] half the models or more: no rating for this hour


def fog(wind, i):
    cs = codes(wind, i)
    return bool(cs) and sum(c in (45, 48) for c in cs) * 2 >= len(cs)


def rain(wind, i, hours=72):
    """mm in the hours before. The first days of a pull know less than that."""
    v = wind.get("precipitation_best_match") or []
    return sum(x or 0 for x in v[max(0, i - hours):i])


# [M] a stream, or a drain in a town, that OpenStreetMap shows within 350 m of the peak, or a sewage incident in APA's bulletins of 2024-26 (Mareta, Martinhal)
STREAM = {"arrifana": "stream", "vale-figueira": "stream", "bordeira": "river mouth", "carrapateira-left": "river mouth", "amado": "stream", "castelejo": "stream", "telheiro": "stream",
          "mareta": "town drain", "martinhal": "stream", "barranco": "stream", "zavial-beach": "stream", "zavial-point": "stream", "salema": "stream", "luz-beach": "stream", "porto-de-mos": "stream"}
WET = 2.5                           # [M] mm in 24 hours counts as wet weather in the San Diego surfer study: 3 times the ear infections, highest in the first 3 days


def dirty(spot, wind, i):
    """Rain in the last three days beside a stream or drain. How dirty it gets here nobody has measured."""
    worst = max((rain(wind, i - back, 24) for back in (0, 24, 48) if i >= back), default=0)
    return spot["id"] in STREAM and worst >= WET


def wear(water, air, wind):
    """Wetsuit. [M] makers' bands by water temperature (Rip Curl, Blue Tomato); one step warmer when it feels colder than 8 degrees in the wind [G]."""
    if water is None:
        return None
    k = 0 if water >= 21 else 1 if water >= 18 else 2 if water >= 14.5 else 3 if water >= 12 else 4
    feels = air if air is None or air > 10 or wind < 5 else 13.12 + .6215 * air - 11.37 * wind ** .16 + .3965 * air * wind ** .16      # wind chill, only defined for cold air
    if feels is not None and feels < 8 and k in (1, 2):
        return ("3/2", "4/3")[k - 1] + " with boots, and a hood if you feel the cold"
    return ("shorts or a shorty", "3/2", "4/3", "5/4 with boots", "5/4 with boots, gloves and hood")[k]


def board(level, face, closing=0.0):
    """[G] what coaches advise: foam and length to learn on, more volume than usual after a break, more length once it is overhead."""
    if level == "beginner":
        return "soft-top, 8 foot or longer"
    if level == "advanced":
        return "your biggest board" if face < 1.0 else "your everyday board with some extra volume" if face < 2.0 else "a longer board you trust"
    return "small-wave board" if face < 1.3 else "shortboard" if face < 2.3 else "step-up"


# ---------- official warnings ----------
WARN = ROOT / "data/raw/warnings.json"
KINDS = {"Agitação Marítima": "waves", "Vento": "wind", "Trovoada": "thunder", "Nevoeiro": "fog", "Precipitação": "rain"}
AREAS = {"FAR": "Algarve", "BJA": "coast just north"}      # the west coast up to Arrifana sees what Beja district is warned of
COLOUR = ("green", "yellow", "orange", "red")


def fetch_warnings(get):
    """Saves what applies here. IPMA looks three days ahead. get: fetch.get"""
    new = [{"area": w["idAreaAviso"], "kind": KINDS[w["awarenessTypeName"]], "level": w["awarenessLevelID"], "from": w["startTime"][:16], "to": w["endTime"][:16]}
           for w in get("https://api.ipma.pt/open-data/forecast/warnings/warnings_www.json", {}, tries=2) if w["idAreaAviso"] in AREAS and w["awarenessTypeName"] in KINDS]
    WARN.parent.mkdir(parents=True, exist_ok=True)
    WARN.write_text(json.dumps({"read": trip.now().isoformat(timespec="minutes"), "until": max((w["to"] for w in new), default=None), "list": [w for w in new if w["level"] != "green"]}, indent=1), encoding="utf-8")


def warnings(now=None):
    """The file, or None when there is none or it is older than a day: then say that you don't know, never that there is no warning."""
    d = json.loads(WARN.read_text(encoding="utf-8")) if WARN.exists() else None
    now = now or trip.now()
    return d if d and now - datetime.fromisoformat(d["read"]) < timedelta(hours=24) else None


def warned(d, kind, start, end, area="FAR"):
    """Highest official level (0 green to 3 red) between two datetimes."""
    return max((COLOUR.index(w["level"]) for w in (d or {}).get("list", []) if w["kind"] == kind and w["area"] == area
                and datetime.fromisoformat(w["from"]) < end and datetime.fromisoformat(w["to"]) > start), default=0)


# ---------- change during the session ----------
def trend(first, last, size):
    """What the swell does between two hours, tide left out. size: model.breaking"""
    a, b = size(first["parts"]), size(last["parts"])
    if a < .2:
        return "steady"
    long_ = lambda r: max((t for h, t, _ in r["parts"] if h >= .15), default=0)
    if long_(last) >= long_(first) + 3 and long_(last) >= 14:        # [G] the first waves of a far storm: few, long and much bigger than the rest
        return "new long swell"
    return "building" if b > 1.12 * a else "fading" if b < .88 * a else "steady"      # [G] 12% is what a surfer would notice in two hours


def load(log, today):
    """{"days": how many days in a row somebody surfed up to yesterday, "hours": hours in the last three days} from our own diary. Shoulders and arms need this, not the forecast."""
    done = {}
    for o in log:
        if o.get("surfed"):
            # The diary accepts 24:00 as the end of the recorded day.
            start, end = (60 * int(t[:2]) + int(t[3:]) for t in (o["from"], o["to"]))
            h = (end - start) / 60
            k = o.get("by") or ""
            done.setdefault(o["date"], {})[k] = done.get(o["date"], {}).get(k, 0) + h
    n, d = 0, today - timedelta(days=1)
    while d.isoformat() in done:
        n += 1; d -= timedelta(days=1)
    return {"days": n, "hours": round(sum(max(done.get((today - timedelta(days=k)).isoformat(), {"": 0}).values()) for k in (1, 2, 3)), 1)}


# ---------- one pick, everything a surfer asks ----------
HELP = {"luz-beach": "Lagos beach patrol 09-17h: 927 389 316", "porto-de-mos": "Lagos beach patrol 09-17h: 927 389 316", "meia-praia": "Lagos beach patrol 09-17h: 927 389 316"}      # [M] Barlavento, July 2025
HOSPITAL = (37.103, -8.674)         # [M] Lagos, basic emergency day and night; Portimão is the full hospital


def plan(spot, level, rows, wind, day, people, full, size, warn=None):
    """Everything about one session. rows: [(hour, model row)] of the window; wind: the wind feed of
    this beach with the index of hour 0; people(hour) -> [n, low, high, word] or None."""
    feed, zero = wind
    mid = rows[len(rows) // 2]
    who = [p for p in (people(h) for h, _ in rows) if p]
    n = [sum(p[k] for p in who) / len(who) for k in range(3)] if who else None
    out = {}
    w = waves(spot, level, mid[1], n or [4, 1, 10], full)
    e = effort(spot, level, mid[1], w[0])
    start, end = (datetime.fromisoformat(day) + timedelta(hours=h) for h in (rows[0][0], rows[-1][0] + 1))
    sky = [codes(feed, zero + h) for h, _ in rows]
    shine = [glare(spot, start + timedelta(hours=k, minutes=30), sky[k][0] if sky[k] else None) for k in range(len(rows))]
    out |= {"paddle": e, "waves": list(w) if n else None, "trend": trend(rows[0][1], rows[-1][1], size), "glare": round(max(shine), 2), "board": board(level, mid[1]["face"]),
            "thunder": round(max(thunder(feed, zero + h) for h, _ in rows), 2), "fog": any(fog(feed, zero + h) for h, _ in rows), "dirty": dirty(spot, feed, zero + rows[0][0]),
            "warning": max(warned(warn, "waves", start, end), warned(warn, "waves", start, end, "BJA") if spot["region"] == "west" else 0),
            "alone": bool(n) and n[0] < 1.5 and spot.get("current", 1) >= 2, "help": HELP.get(spot["id"])}
    out["hospital"] = round(5 + 1.6 * math.hypot((spot["lat"] - HOSPITAL[0]) * 111.2, (spot["lon"] - HOSPITAL[1]) * 88.7))      # [D] minutes, roughly
    out["watch"] = watch(spot, level, out, rows, end)
    return out


def brief(spot, level, now, when, code, people, full):
    """One hour for the page: [paddling 0 easy / 1 normal / 2 hard, minutes out, duck dives, waves per person and hour, from, to, sun in the eyes 0 or 1]"""
    if now["gone"] or not spot["quality"][level] or now["face"] < .3:
        return None
    w = waves(spot, level, now, people[:3], full)
    e = effort(spot, level, now, w[0])
    return [("easy", "normal", "hard").index(e["word"]), max(1, round(e["minutes"])) if e["minutes"] else 0, e["dives"], *(round(x) for x in w), int(glare(spot, when + timedelta(minutes=30), code) >= .6)]


def watch(spot, level, p, rows, end):
    """What could spoil or endanger this session, the worst first. The page and the call show the first one or two."""
    face, dark = max(r["face"] for _, r in rows), light(end.date().isoformat())["out_by"]
    say = []
    if p["warning"] >= 2:
        say.append(f"Official {COLOUR[p['warning']]} warning for waves. Look from the cliff, not from the rocks.")
    if p["thunder"] > 0:
        say.append("Thunderstorms possible: out at the first thunder, back in 30 minutes after the last.")
    if p["warning"] == 1:
        say.append("Official yellow warning for waves.")
    if p["trend"] == "new long swell":
        say.append("New long swell arrives: watch 15 minutes, its sets are rare and much bigger.")
    if p["trend"] == "building":
        say.append("Swell builds during the session.")
    # Paddle effort measures holding position along the beach. The
    # current estimate also includes rips through channels and at the ends.
    words = [r.get("current", {}).get("word") for _, r in rows]
    hazard = next((word for word in ("dangerous", "strong") if word in words), None)
    current = ""
    if hazard:
        when = "" if all(w == hazard for w in words) else f" at {rows[words.index(hazard)][0]:02d}:00"
        current = f"{hazard.capitalize()} current{when}."
    if hazard != "dangerous":
        if level == "beginner" and spot.get("current", 1) >= 2:
            current = (current or "Current.") + " Stay where you can stand."
        if level != "beginner" and p["paddle"]["hold"] >= .45:
            current = (current or "Current along the beach.") + " Pick a mark on land, and get out if you can't hold it."
    if current:
        say.append(current)
    if level == "beginner" and max(r["wind"] for _, r in rows) >= 25 and rows[len(rows) // 2][1]["sector"] == "offshore":
        say.append("Strong wind off the land: it pushes learners out to sea, stay where you can stand.")
    if p["alone"]:
        say.append("Probably nobody else there: not alone.")
    if end > dark:
        say.append(f"Out of the water by {dark:%H:%M}, dark by {light(end.date().isoformat())['dusk']:%H:%M}.")
    if p["fog"]:
        say.append("Fog likely: if you can't see the line-up, stay out.")
    if p["dirty"]:
        say.append(f"Rain in the last three days: keep away from the {STREAM[spot['id']]}.")
    if p["glare"] >= .6 and level != "beginner":
        say.append("Sun behind the waves: sets are hard to see coming.")
    if p["trend"] == "fading":
        say.append("Swell fades: earlier is better.")
    return say


# ---------- the call in four lines ----------
def verdict(odds, warning=0, thunder=0.0):
    """odds: [share of good sessions, share of wasted ones, average]. An orange warning or thunder about: never a plain go."""
    if warning >= 2:
        return "Look first"
    return "Go" if odds and odds[0] >= .45 and odds[1] <= .25 and not thunder else "Maybe"


def lines(name, a, until, drive, base, score, face, near, text, p, crowd, odds, works, other):
    """At most four lines per pick: go or not and what it looks like, when it stops being worth it, how hard and how many waves, what to watch.
    text: build.words(), its first sentence is the look, the rest the timing. near: likely range of the size. crowd: (word, surfers) or None. other: text of plan B."""
    look, _, timing = text.partition(". ")
    e, w = p["paddle"], p["waves"]
    leave = datetime(2000, 1, 1, a) - timedelta(minutes=(drive + 10 + 4) // 5 * 5)      # 10 minutes to park and look, as on the page
    one = f"{verdict(odds, p['warning'], p['thunder'])}: {name} {a:02d}:00 to {until}, {score:g}/10. {look}. Sets {face:.1f} m, likely {near[0]:.1f} to {near[1]:.1f}." + (f" Leave {base} {leave:%H:%M}." if drive >= 10 else "")
    two = timing + (f" Fine with sets of {works[0]:.1f} to {works[1]:.1f} m" if works else "") + ((", otherwise " if works else " Otherwise ") + other if other else "") + "." * bool(works or other)
    if e["minutes"]:
        dives = "hardly any duck dives" if e["dives"] < 2 else f"about {e['dives']} duck dives"
        three = f"{e['word'].capitalize()} paddling: {max(1, round(e['minutes']))} min out, {dives}."
    else:
        three = "White water, where you can stand."
    if crowd:
        three += f" {crowd[0].capitalize()}, about {crowd[1]} surfers" * (crowd[1] > 2) + " Hardly anybody" * (crowd[1] <= 2) + (f": about {max(1, round(w[0]))} waves an hour each ({max(1, round(w[1]))} to {max(2, round(w[2]))})." if w and level_shares(p) else ".")
    four = "Watch: " + " ".join(p["watch"][:2]) if p["watch"] else "Before you go in: watch ten minutes for the biggest set and the current."
    return [x.replace("..", ".").strip() for x in (one, two, three, four)]


def level_shares(p):
    return bool(p["paddle"]["minutes"])                              # beginners in white water do not queue for waves


def instead(why):
    """[G] What to do on a day without a session, by the reason build.why_not() gives."""
    if "small" in why:
        return "Instead: paddle half an hour in the bay at Martinhal and practise standing up, or rest."
    if "warning" in why or "big" in why.lower() or "close out" in why:
        return "Instead: watch it from a clifftop, well back from the edge. Stay off rocks, piers and the sand below cliffs."
    return "Instead: rest arms and shoulders, look again after the next update."


# ---------- check ----------
def check():
    """Against numbers measured by others and our own notes."""
    import model
    S = {s["id"]: s for s in model.load_spots()}
    row = lambda face, per, tide=.5, shape=.3: {"face": face, "parts": [(face / 1.6, per, 300)], "tide_m": (tide - .5) * 2, "shape": shape}
    print("alone in easy chest-high surf:", waves(S["cabanas-velhas"], "advanced", row(1.1, 10), [0, 0, 0], 10)[0], "waves an hour; measured 20.6, SD 11.4 (Barlow 2014)")
    print("six on a peak, head high:", waves(S["arrifana"], "advanced", row(1.6, 12), [17, 10, 25], 24), "world mean of GPS watches about 6.4 (skill 1)")
    for name, face, tide, said in (("beliche", 1.5, .7, "our choice twice, no complaint"), ("cabanas-velhas", 1.5, .45, "4 stars"), ("arrifana", 1.9, .5, "busy, clean"), ("zavial-beach", 2.9, .45, "intense, a lot of white water"),
                                   ("tonel", 2.3, .3, "too powerful: current"), ("tonel", 2.8, .4, "very strong current"), ("telheiro", 3.0, .5, "too much for our paddle fitness"), ("amado", 3.2, .3, "nobody in")):
        w = waves(S[name], "advanced", row(face, 13, tide), [8, 3, 15], 16)
        e = effort(S[name], "advanced", row(face, 13, tide), w[0])
        print(f"{name:<15}{face:.1f} m  {e['metres']:>4} m out, {e['minutes']:>4.1f} min, {e['dives']:>3} dives, hold {e['hold']:.2f}, {e['per_hour']} min/h, {e['word']:<7} we said: {said}")
    d = light("2026-12-28")
    print("28 Dec: sunrise", f"{d['rise']:%H:%M}, sunset {d['set']:%H:%M}, dusk {d['dusk']:%H:%M}; the feed says 07:48 and 17:25")
    for id in ("arrifana", "beliche", "tonel", "zavial-beach"):
        print(f"glare {id:<14}", " ".join(f"{h}h {glare(S[id], datetime(2026, 12, 28, h, 30)):.1f}" for h in range(8, 18)))


if __name__ == "__main__":
    if sys.argv[1:] == ["warnings"]:
        import fetch
        fetch_warnings(fetch.get)
        print(json.dumps(warnings(), indent=1))
    else:
        check()
