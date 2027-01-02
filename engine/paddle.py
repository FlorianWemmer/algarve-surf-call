"""The way out: where to paddle out at a beach, for one hour, and how sure that is. Places: data/geo/channels.json.

 1 A place beside a headland, a rock point or a harbour stays where it is. How often it had clearly less white water to cross than the rest of
   the beach on satellite pictures is the confidence; reports add a little. The tide matters only where the data say so (by_tide).
 2 A gap between sandbanks does not last: it never gets a line, only a hint.
 3 Bigger waves break further out, and at low tide they do too: the line ends outside the white water of the sets.
 4 Above the size the channel holds, or with swell from outside the known directions, the confidence falls.
 5 Below LINE, or when no report names the place, no line is drawn. Places marked hidden are never shown.
A channel is usually a rip current. Lines are for surfers who paddle out on their own, never for beginners.
"""
import math
from datetime import date

from geometry import angdiff, lerp
from trip import read

LINE = .6                   # below this confidence there is no line
CHANCE = .18                # any place in the middle of a beach has 15% less effort than the beach median this often
MOVING = {1: (.10, 14), 2: (.25, 30)}       # a gap seen on one picture, or on two running, adds this much; days until half of it is gone
SAME = 8                    # pictures at the same tide count fully only when there are many
REPORT, GUIDE, MOST = .08, .03, .2          # what a first-hand report and a guide add, and the most they add together
TOP = .8
OUTSIDE = 25                # metres beyond the white water of the sets
BREAKS = 1.5                # sets break in water this many times as deep as their face
DEPTHS = (1.5, 2, 3, 4, 5, 6)
BEACHES = read("data/geo/channels.json")["spots"]
DEGREE = 111195             # metres


def gap(a, b):
    return math.hypot((a[0] - b[0]) * DEGREE, (a[1] - b[1]) * DEGREE * math.cos(math.radians(a[0])))


def waterline(row, sea):
    return lerp(sea, [(-1.4, row[4]), (-.4, row[5]), (.6, row[6])])


def at(spot, s, sea, out=0.0):
    """[lat, lon] on the beach s metres from its left end, `out` metres seaward of the waterline at this sea level."""
    rows = spot["shore"]
    s = max(rows[0][0], min(rows[-1][0], s))
    a, b = next((a, b) for a, b in zip(rows, rows[1:]) if s <= b[0])
    f = (s - a[0]) / (b[0] - a[0])
    row = [x + (y - x) * f for x, y in zip(a[:7], b[:7])]
    bearing, metres = math.radians(a[3] + angdiff(b[3], a[3]) * f), waterline(row, sea) + out
    return [row[1] + metres * math.cos(bearing) / DEGREE, row[2] + metres * math.sin(bearing) / (DEGREE * math.cos(math.radians(row[1])))]


def place(spot, s, sea, out=0.0):
    return [round(v, 5) for v in at(spot, s, sea, out)]


def edge(spot, s, sea, face):
    """Metres from the waterline to where the sets start to break: the further of the white water on satellite pictures (per metre of face) and the
    survey of the sea floor."""
    seen = spot["break_m"] * face
    row = min(spot["shore"], key=lambda r: abs(r[0] - s))
    pts = [(d, m) for d, m in zip(DEPTHS, row[7]) if m is not None]
    floor = lerp(BREAKS * face - sea, pts) - waterline(row, sea) if len(pts) > 1 else 0
    out = max(seen, min(floor, seen + 80))
    if spot.get("sits"):                                          # where people were seen waiting, the survey is only needed for bigger waves
        out = lerp(face, [(spot["sits"]["to_face"], seen), (spot["sits"]["to_face"] + .6, out)])
    return max(35, min(450, out))


def tide_word(sea):
    return "low" if sea < -.8 else "mid" if sea <= 0 else "high"


def confidence(ch, sea, face, swell, day):
    """0 to 1: the chance that this way out costs at least 15% less effort than the usual place on this beach at this hour. It says nothing about safety."""
    if ch["type"] == "fixed":
        hits, pictures = (sum(v[i] for v in ch["open"].values()) for i in (0, 1))
        k, n = ch["open"][tide_word(sea)] if ch.get("by_tide") else (0, 0)
        p = (k + SAME * (hits + 2 * CHANCE) / (pictures + 2)) / (n + SAME)
    else:
        age = (date.fromisoformat(day[:10]) - date.fromisoformat(ch["last_seen"])).days if ch.get("last_seen") else 60
        add, half = MOVING[2 if ch.get("twice") else 1]
        p = CHANCE + add * .5 ** (max(0, age) / half)
    first = sum(bool(s.get("first_hand")) for s in ch["sources"])
    p += (1 - p) * min(MOST, REPORT * first + GUIDE * (len(ch["sources"]) - first))
    p *= lerp(face / ch["face_max"], [(.85, 1), (1, .75), (1.2, .2)])
    if swell is not None and not ch["from"][0] - 5 <= swell <= ch["from"][1] + 5:
        p *= .6                                                   # not seen on any picture
    return round(min(TOP, p), 2)


def line(spot, ch, sea, face):
    start, pts = at(spot, ch["entry_s"], sea, -5), []
    far_out = edge(spot, ch.get("turn_s", ch["entry_s"]), sea, face) + OUTSIDE
    for v in ch.get("via", []):
        keep = min(1.0, far_out / gap(start, v)) if "turn_s" in ch else 1.0
        pts.append([a + (b - a) * keep for a, b in zip(start, v)])
    if "turn_s" in ch:
        pts.append(at(spot, ch["turn_s"], sea, far_out))
    end = ch["takeoff"] if "takeoff" in ch else at(spot, ch["takeoff_s"], sea, edge(spot, ch["takeoff_s"], sea, face) + 10)
    return [[round(a, 5), round(b, 5)] for a, b in (start, *pts, end)]


def route(id, row, when, sea, swell, limits):
    """Everything the map and the text need, or None when we know nothing about this beach. row: the hour from model.hour(). sea: the sea level,
    swell: the direction off the coast, limits: max_face per level from spots.json."""
    spot, face = BEACHES.get(id), row["face"]
    if not spot:
        return None
    ranked = [(confidence(c, sea, face, swell, when), c) for c in spot["channels"] if face >= c.get("face_min", 0) and not c.get("hidden")]
    p, ch = max(ranked, key=lambda x: x[0], default=(0.0, {}))
    levels = [lv for lv in ch.get("level", ["intermediate", "advanced", "expert"]) if face <= limits.get(lv, 99)]
    out = {"ok": bool(ch and levels and ch["sources"]) and p >= LINE, "confidence": p, "type": ch.get("type"), "seen_on": ch.get("last_seen"), "levels": levels, "why": ch.get("why"), "warn": ch.get("warn", [])}
    if out["ok"]:
        way = line(spot, ch, sea, face)
        out |= {"line": way, "exit": place(spot, spot["exit"]["s"], sea), "metres": round(sum(map(gap, way, way[1:]))), "text": ch["say"]}
    elif ch and face > max([limits.get(lv, 99) for lv in ch.get("level", ["expert"])] or [99]):
        out["text"] = "Too big to paddle out here."
    else:
        k, n = ch["open"][tide_word(sea)] if ch else (0, 0)
        hint = f" At {tide_word(sea)} tide the usual way ({ch['landmark']}) rarely helps." if ch.get("by_tide") and k < .4 * n else f" Often easier: {ch['landmark']}." if ch and p >= .3 else ""
        out["text"] = " ".join(filter(None, ("Watch for ten minutes from the cliff first.", spot.get("watch")))) + hint
    b = spot.get("beginner") or {}
    stay = b.get("s") is not None and face <= limits.get("beginner", 99)
    out["beginner"] = {"stay": place(spot, b["s"], sea) if stay else None, "text": b.get("text", "") if stay or b.get("s") is None else "Too big for beginners now. Stay on the sand."}
    return out
