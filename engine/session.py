"""What the session itself will be like, beyond how good the wave is: the paddle out, waves per person, light, sun, warnings, what to wear.

    python3 engine/session.py            reads today's official warnings again and prints them
"""
import json, math
from datetime import datetime, timedelta
from functools import lru_cache

import sets, trip
from geometry import angdiff, lerp
from model import breaking, codes, thunder
from trip import ROOT, read

# ---------- the paddle out ----------
SLOPE = {b["id"]: [b["slope"][k] for k in ("low", "mid", "high_at_least")] for b in read("data/geo/sandbanks.json")["beaches"] if b.get("slope")}      # of the sand, from satellites
USUAL = {"west": (.02, .03, .04), "sagres": (.03, .05, .06), "south": (.03, .05, .09)}      # where that is not known
ROUND = {"arrifana-point": 350, "carrapateira-left": 200, "ingrina": 150, "zavial-point": 250}      # points: metres round the side, mostly in deep water
DEPTH = 1.56                        # main sets break in 1.56 x their face
WADE = 1.0                          # m: up to here you walk
SPEED = {"beginner": .6, "intermediate": .75, "advanced": .85, "expert": 1.1}      # m/s
UNDER, BACK = 4.0, 4.0              # per broken wave: seconds under and coming up again, and metres pushed back per metre of white water
BORE = .5                           # white water is about half as high as the water is deep


def way_out(spot, level, face, z, every):
    """(metres to paddle, minutes, duck dives) from where you can still stand to where the main sets break, straight through the white water.
    face: main set face, z: water level above the mean, every: seconds between waves. Beginners stay where they can stand."""
    if level == "beginner" or face <= 0 or not every:
        return 0, 0.0, 0
    v, deep = SPEED[level], DEPTH * face
    if spot["id"] in ROUND:
        legs = [(ROUND[spot["id"]] / 10, deep * (.5 + k / 18), .3) for k in range(10)]
    else:
        slopes, legs, d = SLOPE.get(spot["id"]) or USUAL[spot["region"]], [], WADE
        while d < deep:                                              # metres, depth, share of the white water in the way
            legs.append((.1 / slopes[(z - d >= -.65) + (z - d >= .25)], d + .05, 1))
            d += .1
    out = t = n = 0.0
    for metres, depth, part in legs:
        broken = sets.share(depth / deep) * part
        seconds = metres / (v * max(.15, 1 - broken * (UNDER + BACK * BORE * depth / v) / every))      # never slower than this: there are lulls
        out += metres
        t += seconds
        n += broken * seconds / every
    return round(out), t / 60, round(n)


def effort(spot, level, now):
    """{"metres", "minutes", "dives", "hold": share of the time spent paddling only to stay in place, "word"}"""
    hold = min(1.0, now["drift"] / SPEED[level])
    if level == "beginner":
        return {"metres": 0, "minutes": 0.0, "dives": 0, "hold": round(hold, 2), "word": "easy" if spot.get("current", 1) <= 1 else "normal"}
    m, t, n = way_out(spot, level, now["face"], now["tide_m"], sets.rhythm(now["parts"], now["face"])["wave_every"])
    word = "hard" if t > 9 or hold >= .45 or n > 25 else "easy" if t < 4 and hold < .3 else "normal"
    return {"metres": m, "minutes": round(t, 1), "dives": n, "hold": round(hold, 2), "word": word}


# ---------- waves for you ----------
PER_PEAK = 8                        # surfers on one peak when a beach feels full
RIDE, REST = 13, 90                 # seconds: an average ride, and to rest and choose a wave
TAKE = .43                          # scaled so that six surfers on a peak in ordinary surf get what GPS watches count
SKILL = {"intermediate": .5, "advanced": .8, "expert": 1.3}      # share of the waves you get against the average surfer beside you
SPREAD = (.8, 1.25)                 # on top of the range of the crowd


def waves(spot, level, now, people, full):
    """(waves ridden per person and hour, low, high). people: [expected surfers in the water, low, high]; full: number from which the beach feels crowded."""
    if now["face"] <= 0:
        return 0.0, 0.0, 0.0
    if level == "beginner":                                          # white water comes for everybody; walking back and resting set the pace
        w = 12 * min(1, now["face"] / .4)
        return round(w, 1), round(w * .65, 1), round(w * 1.4, 1)
    r = sets.rhythm(now["parts"], now["face"])
    if not r["wave_every"] or not r["worth"]:
        return 0.0, 0.0, 0.0
    offered = 3600 / r["wave_every"] * r["worth"] * (1 - now["shape"])      # per peak and hour, worth taking and not closing out
    alone = 3600 / (RIDE + REST + 30 * way_out(spot, level, now["face"], now["tide_m"], r["wave_every"])[1])
    share = lambda n: 1 / (1 / alone + 1 / max(.05, offered * TAKE * SKILL[level] / max(1.0, (n + 1) * PER_PEAK / full)))
    n, low, high = people
    return round(share(n), 1), round(share(high) * SPREAD[0], 1), round(min(alone, share(low) * SPREAD[1]), 1)


CROWD_COST = [[1, 1.2], [3, .6], [6, 0]]      # waves an hour each -> points off the ranking, not off the rating


def crowd_cost(w, level):
    return 0.0 if level == "beginner" else lerp(w, CROWD_COST)


# ---------- sun and light ----------
def sun(when, lat=37.05, lon=-8.9):
    """(azimuth, height) of the sun in degrees at a Portuguese local time, by NOAA's formulas."""
    u = trip.to_utc(when)
    g = 2 * math.pi / 365 * (u.timetuple().tm_yday - 1 + (u.hour + u.minute / 60 - 12) / 24)
    eq = 229.18 * (.000075 + .001868 * math.cos(g) - .032077 * math.sin(g) - .014615 * math.cos(2 * g) - .040849 * math.sin(2 * g))
    dec = .006918 - .399912 * math.cos(g) + .070257 * math.sin(g) - .006758 * math.cos(2 * g) + .000907 * math.sin(2 * g) - .002697 * math.cos(3 * g) + .00148 * math.sin(3 * g)
    ha, la = math.radians((u.hour * 60 + u.minute + eq + 4 * lon) / 4 - 180), math.radians(lat)
    up = math.asin(math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(ha))
    az = math.degrees(math.atan2(math.sin(ha), math.cos(ha) * math.sin(la) - math.tan(dec) * math.cos(la))) + 180
    return az % 360, math.degrees(up)


def glare(spot, when, code=None):
    """0-1: how much the sun stands behind the waves you are watching. Clouds (weather code 3 and above) end it."""
    if code is not None and code >= 3:
        return 0.0
    az, up = sun(when)
    return round(lerp(abs(angdiff(az, spot["facing"])), [(25, 1), (60, 0)]) * lerp(up, [(-1, 0), (0, 1), (12, 1), (35, 0)]), 2)


def ends(to, out_by):
    """When a window really ends, HH:MM: the full hour, or when it is time to be out of the water."""
    return min(f"{to:02d}:00", out_by)


@lru_cache(maxsize=None)
def light(day):
    """First minute of light to surf in, sunrise, sunset, time to be out of the water (on your way in 10 minutes after sunset) and dusk."""
    minutes = [datetime.fromisoformat(day) + timedelta(minutes=k) for k in range(1440)]
    up = lambda t, height: sun(t)[1] >= height
    rise, set_ = next(t for t in minutes[:720] if up(t, -.83)), next(t for t in reversed(minutes[721:]) if up(t, -.83))
    out = set_ + timedelta(minutes=10)
    return {"first": rise - timedelta(minutes=15), "rise": rise, "set": set_, "out_by": out - timedelta(minutes=out.minute % 5),
            "dusk": next((t for t in reversed(minutes[721:]) if up(t, -6)))}


# ---------- weather ----------
def fog(wind, i):
    cs = codes(wind, i)
    return bool(cs) and sum(c in (45, 48) for c in cs) * 2 >= len(cs)


def rain(wind, i, hours=72):
    """mm in the hours before. The first days of a pull know less than that."""
    return sum(x or 0 for x in (wind.get("precipitation_best_match") or [])[max(0, i - hours):i])


# within 350 m of the peak on OpenStreetMap, or a sewage incident in APA's bulletins of 2024-26 (Mareta, Martinhal)
STREAM = {"arrifana": "stream", "vale-figueira": "stream", "bordeira": "river mouth", "carrapateira-left": "river mouth", "amado": "stream", "castelejo": "stream", "telheiro": "stream",
          "mareta": "town drain", "martinhal": "stream", "barranco": "stream", "zavial-beach": "stream", "zavial-point": "stream", "salema": "stream", "luz-beach": "stream", "porto-de-mos": "stream"}
WET = 2.5                           # mm in 24 hours


def dirty(spot, wind, i):
    """Rain in the last three days beside a stream or drain."""
    return spot["id"] in STREAM and max((rain(wind, i - back, 24) for back in (0, 24, 48) if i >= back), default=0) >= WET


def wear(water, air, wind):
    """Wetsuit by water temperature; one step warmer when it feels colder than 8 degrees in the wind."""
    if water is None:
        return None
    k = (water < 21) + (water < 18) + (water < 14.5) + (water < 12)
    feels = air if air is None or air > 10 or wind < 5 else 13.12 + .6215 * air - 11.37 * wind ** .16 + .3965 * air * wind ** .16
    if feels is not None and feels < 8 and k in (1, 2):
        return ("3/2", "4/3")[k - 1] + " with boots, and a hood if you feel cold"
    return ("shorts or a shorty", "3/2", "4/3", "5/4 with boots", "5/4 with boots, gloves and hood")[k]


def board(level, face):
    small, big, words = {"beginner": (0, 99, ("", "soft-top, 8 foot or longer", "")), "intermediate": (0, 99, ("", "a longboard, or a hybrid of 7 foot or more", "")),
                         "advanced": (1.0, 2.0, ("your biggest board", "your everyday board with some extra volume", "a longer board you trust")),
                         "expert": (1.3, 2.3, ("small-wave board", "shortboard", "step-up"))}[level]
    return words[(face >= small) + (face >= big)]


# ---------- official warnings ----------
WARN = ROOT / "data/raw/warnings.json"
KINDS = {"Agitação Marítima": "waves", "Vento": "wind", "Trovoada": "thunder", "Nevoeiro": "fog", "Precipitação": "rain"}
AREAS = {"FAR": "Algarve", "BJA": "coast just north"}      # the west coast up to Arrifana sees what Beja district is warned of
COLOUR = ("green", "yellow", "orange", "red")


def fetch_warnings(get):
    """Saves what applies here. IPMA looks three days ahead. get: fetch.get"""
    new = [{"area": w["idAreaAviso"], "kind": KINDS[w["awarenessTypeName"]], "level": w["awarenessLevelID"], "from": w["startTime"][:16], "to": w["endTime"][:16]}
           for w in get("https://api.ipma.pt/open-data/forecast/warnings/warnings_www.json", {}, tries=2) if w["idAreaAviso"] in AREAS and w["awarenessTypeName"] in KINDS]
    trip.write(WARN, {"read": trip.now().isoformat(timespec="minutes"), "until": max((w["to"] for w in new), default=None), "list": [w for w in new if w["level"] != "green"]})


def warnings(now=None):
    """The file, or None when there is none or it is older than a day: then say that you don't know, never that there is no warning."""
    d = read(WARN) if WARN.exists() else None
    return d if d and (now or trip.now()) - datetime.fromisoformat(d["read"]) < timedelta(hours=24) else None


def warned(d, kind, start, end, area="FAR"):
    """Highest official level (0 green to 3 red) between two datetimes."""
    return max((COLOUR.index(w["level"]) for w in (d or {}).get("list", []) if w["kind"] == kind and w["area"] == area
                and datetime.fromisoformat(w["from"]) < end and datetime.fromisoformat(w["to"]) > start), default=0)


# ---------- change during the session ----------
def trend(first, last):
    """What the swell does between two hours, tide left out."""
    a, b = breaking(first["parts"]), breaking(last["parts"])
    if a < .2:
        return "steady"
    before, after = (max((t for h, t, _ in r["parts"] if h >= .15), default=0) for r in (first, last))
    if after >= before + 3 and after >= 14:                          # the first waves of a far storm: few, long and much bigger than the rest
        return "new long swell"
    return "building" if b > 1.12 * a else "fading" if b < .88 * a else "steady"


def load(log, today):
    """{"days": how many days in a row somebody surfed up to yesterday, "hours": hours in the last three days} from our own diary."""
    done = {}
    for o in log:
        if o.get("surfed"):
            start, end = (60 * int(t[:2]) + int(t[3:]) for t in (o["from"], o["to"]))
            who = done.setdefault(o["date"], {})
            who[o.get("by") or ""] = who.get(o.get("by") or "", 0) + (end - start) / 60
    day, n = lambda k: (today - timedelta(days=k)).isoformat(), 0
    while day(n + 1) in done:
        n += 1
    return {"days": n, "hours": round(sum(max(done.get(day(k), {"": 0}).values()) for k in (1, 2, 3)), 1)}


# ---------- one pick, everything a surfer asks ----------
def plan(spot, level, rows, feed, zero, day, people, full, warn=None):
    """Everything about one session. rows: [(hour, model row)] of the window; feed: the wind feed of this beach, zero: its index of hour 0;
    people(hour) -> [n, low, high, word] or None."""
    mid = rows[len(rows) // 2][1]
    who = [p for p in (people(h) for h, _ in rows) if p]
    n = [sum(p[k] for p in who) / len(who) for k in range(3)] if who else None
    w = waves(spot, level, mid, n or [4, 1, 10], full)
    start, end = (datetime.fromisoformat(day) + timedelta(hours=h) for h in (rows[0][0], rows[-1][0] + 1))
    sky = [codes(feed, zero + h)[:1] or [None] for h, _ in rows]
    out = {"paddle": effort(spot, level, mid), "waves": list(w) if n else None, "trend": trend(rows[0][1], rows[-1][1]),
           "glare": round(max(glare(spot, start + timedelta(hours=k, minutes=30), code) for k, (code,) in enumerate(sky)), 2), "board": board(level, mid["face"]),
           "thunder": round(max(thunder(feed, zero + h) for h, _ in rows), 2), "fog": any(fog(feed, zero + h) for h, _ in rows), "dirty": dirty(spot, feed, zero + rows[0][0]),
           "warning": max(warned(warn, "waves", start, end, area) for area in (AREAS if spot["region"] == "west" else ("FAR",))),
           "alone": bool(n) and n[0] < 1.5 and spot.get("current", 1) >= 2}
    return out | {"watch": watch(spot, level, out, rows)}


def brief(spot, level, now, when, code, people, full):
    """One hour for the page: [paddling 0 easy / 1 normal / 2 hard, minutes out, duck dives, waves per person and hour, from, to, sun in the eyes 0 or 1]"""
    if now["gone"] or not spot["quality"][level] or now["face"] < .3:
        return None
    w = waves(spot, level, now, people[:3], full)
    e = effort(spot, level, now)
    return [("easy", "normal", "hard").index(e["word"]), max(1, round(e["minutes"])) if e["minutes"] else 0, e["dives"], *(round(x) for x in w), int(glare(spot, when + timedelta(minutes=30), code) >= .6)]


def watch(spot, level, p, rows):
    """What could spoil or endanger this session, the worst first. The page and the call show the first one or two."""
    words, learner = [(r.get("current") or {}).get("word") for _, r in rows], level == "beginner"
    hazard = next((word for word in ("dangerous", "strong") if word in words), None)
    current = []
    if hazard:
        current.append(f"{hazard.capitalize()} current" + ("." if set(words) == {hazard} else f" at {rows[words.index(hazard)][0]:02d}:00."))
    if learner and hazard != "dangerous" and spot.get("current", 1) >= 2:
        current = (current or ["Current."]) + ["Stay where you can stand."]
    if not learner and hazard == "strong" and p["paddle"]["hold"] >= .45:
        current.append("Pick a mark on land.")
    offshore = max(r["wind"] for _, r in rows) >= 25 and rows[len(rows) // 2][1].get("sector") == "offshore"
    return [text for true, text in (
        (p["warning"] >= 2, f"Official {COLOUR[p['warning']]} warning for waves. Look from the cliff, not from the rocks."),
        (p["thunder"] > 0, "Thunderstorms possible: out at the first thunder, back in 30 minutes after the last."),
        (p["warning"] == 1, "Official yellow warning for waves."),
        (p["trend"] == "new long swell", "New long swell arrives: watch 15 minutes, its sets are rare and much bigger."),
        (p["trend"] == "building", "Swell builds during the session."),
        (current, " ".join(current)),
        (learner and offshore, "Strong wind off the land: it pushes learners out to sea, stay where you can stand."),
        (p["alone"], "Probably nobody else there: not alone."),
        (p["fog"], "Fog likely: if you can't see the line-up, stay out."),
        (p["dirty"], f"Rain in the last three days: keep away from the {STREAM.get(spot.get('id'))}."),
        (p["glare"] >= .6 and not learner, "Sun behind the waves: sets are hard to see coming."),
        (p["trend"] == "fading", "Swell fades: earlier is better.")) if true]


# ---------- the call in four lines ----------
def verdict(odds, warning, thunder):
    """odds: [share of good sessions, share of wasted ones, average]. An orange warning or thunder about: never a plain go."""
    return "Look first" if warning >= 2 else "Go" if odds[0] >= .45 and odds[1] <= .25 and not thunder else "Maybe"


def lines(name, a, until, score, face, near, text, p, crowd, odds, works, other):
    """Go or not and what it looks like, when it stops being worth it, how hard and how many waves, what to watch.
    text: build.words(), its first sentence is the look, the rest the timing. near: likely range of the size. crowd: (word, surfers) or None. other: text of plan B."""
    look, _, timing = text.partition(". ")
    e, w = p["paddle"], p["waves"]
    one = f"{verdict(odds, p['warning'], p['thunder'])}: {name} {a:02d}:00 to {until}, {score:g}/10. {look}. Sets {face:.1f} m, likely {near[0]:.1f} to {near[1]:.1f}."
    limits = [f"Fine with sets of {works[0]:.1f} to {works[1]:.1f} m"] * bool(works) + [f"{'otherwise' if works else 'Otherwise'} {other}"] * bool(other)
    two = f"{timing} {', '.join(limits)}." if limits else timing
    three = "White water, where you can stand."
    if e["minutes"]:
        dives = "hardly any duck dives" if e["dives"] < 2 else f"about {e['dives']} duck dives"
        three = f"{e['word'].capitalize()} paddling: {max(1, round(e['minutes']))} min out, {dives}."
    if crowd:
        three += f" {crowd[0].capitalize()}, about {crowd[1]} surfers" if crowd[1] > 2 else " Hardly anybody"
        three += f": about {max(1, round(w[0]))} waves an hour each ({max(1, round(w[1]))} to {max(2, round(w[2]))})." if w and e["minutes"] else "."
    four = "Watch: " + " ".join(p["watch"][:2]) if p["watch"] else "Before you go in: watch ten minutes for the biggest set and the current."
    return [x.replace("..", ".").strip() for x in (one, two, three, four)]


def instead(why):
    """What to do on a day without a session, by the reason build.why_not() gives."""
    if "small" in why:
        return "Instead: paddle half an hour in the bay at Martinhal and practise standing up, or rest."
    if "warning" in why or "big" in why.lower() or "close out" in why:
        return "Instead: watch it from a clifftop, well back from the edge. Stay off rocks, piers and the sand below cliffs."
    return "Instead: rest arms and shoulders, look again after the next update."


if __name__ == "__main__":
    import fetch
    fetch_warnings(fetch.get)
    print(json.dumps(warnings(), indent=1))
