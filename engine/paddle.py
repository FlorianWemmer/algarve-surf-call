"""The way out: where to paddle out at a beach, for one hour, and how sure that is.

    import paddle
    paddle.route("arrifana", row, "2026-12-29T09:00", sea=-0.22, swell=321)
    python3 engine/paddle.py arrifana 2026-12-29T09:00        # uses the last forecast in data/raw

row is the hour from model.hour: face (m, set waves) and tide (0 low, 1 high) are used. sea is the sea level of engine/tide.py,
swell the direction off the coast. Places, sources and counts: data/geo/channels.json. How it was tested: out/report.md.

The rule
 1 A place beside a headland, a rock point or a harbour stays where it is. How often it had clearly less white water to cross
   than the rest of the beach on satellite pictures is the confidence; reports add a little. At Zavial and Beliche the tide
   matters, elsewhere it made no difference. What the last two pictures showed made no difference either.
 2 A gap between sandbanks does not last: seen once, it is there again within five days in 27 of 100 cases, against 17 by
   chance. It never gets a line, only a hint.
 3 Bigger waves break further out, and at low tide they do too: the line ends outside the white water of the sets.
 4 Above the size the channel holds, or with swell from outside the known directions, the confidence falls.
   Places marked hidden were measured but have rocks or too few pictures: never shown.
 5 Below LINE, or when no report names the place, no line is drawn: "Watch for ten minutes from the cliff first."
A channel is usually a rip current. Lines are for surfers who paddle out on their own (intermediate and better), never for beginners.
"""
import json, math, sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "data/geo/channels.json"
LINE = .6                   # below this confidence there is no line
CHANCE = .18                # any place in the middle of a beach has 15% less effort than the beach median this often
MOVING = {1: (.10, 14), 2: (.25, 30)}       # a gap seen on one picture, or on two running, adds this much; days until half of it is gone
SAME = 8                    # pictures at the same tide count fully only when there are many: best of 0 to 99 on winters left out
REPORT, GUIDE, MOST = .08, .03, .2          # what a first-hand report and a guide add, and the most they add together
TOP = .8                    # places called .87 on the winters left out came true in .79
OUTSIDE = 25                # metres beyond the white water of the sets
BREAKS = 1.5                # sets break in water this many times as deep as their face; fits the outer edge of the white water at six beaches, usual miss 15 to 60 m
DEPTHS = (1.5, 2, 3, 4, 5, 6)
WATCH = "Watch for ten minutes from the cliff first."
SAFETY = ["No lifeguards in winter. Emergency: 112.", "Never alone. If the current takes you where you don't want to go, paddle across it, not against it."]
_data = {}


def data():
    if not _data:
        _data.update(json.loads(FILE.read_text(encoding="utf-8"))["spots"])
    return _data


def lerp(x, pts):
    if x <= pts[0][0]:
        return pts[0][1]
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        if x <= x2:
            return y1 + (y2 - y1) * (x - x1) / (x2 - x1)
    return pts[-1][1]


def move(p, bearing, metres):
    b = math.radians(bearing)
    return [p[0] + metres * math.cos(b) / 111195, p[1] + metres * math.sin(b) / (111195 * math.cos(math.radians(p[0])))]


def gap(a, b):
    return math.hypot((a[0] - b[0]) * 111195, (a[1] - b[1]) * 111195 * math.cos(math.radians(a[0])))


def at(spot, s, sea, out=0.0):
    """Point on the beach s metres from its left end, `out` metres seaward of the waterline at this sea level."""
    rows = spot["shore"]
    s = max(rows[0][0], min(rows[-1][0], s))
    i = next(k for k in range(len(rows) - 1) if s <= rows[k + 1][0])
    a, b = rows[i], rows[i + 1]
    f = (s - a[0]) / (b[0] - a[0])
    mix = lambda k: a[k] + (b[k] - a[k]) * f
    bearing = a[3] + ((b[3] - a[3] + 180) % 360 - 180) * f
    water = lerp(sea, [(-1.4, mix(4)), (-.4, mix(5)), (.6, mix(6))])
    return move([mix(1), mix(2)], bearing, water + out)


def edge(spot, s, sea, face):
    """Metres from the waterline to where the sets start to break: the further of two estimates, the white water on satellite
    pictures (per metre of face) and the survey of the sea floor. Checked against 21 days of surfers on webcam stills (research/lineup.md)."""
    seen = spot["break_m"] * face
    rows = spot["shore"]
    row = min(rows, key=lambda r: abs(r[0] - s))
    pts = [(d, m) for d, m in zip(DEPTHS, row[7]) if m is not None]
    water = lerp(sea, [(-1.4, row[4]), (-.4, row[5]), (.6, row[6])])
    floor = lerp(BREAKS * face - sea, pts) - water if len(pts) > 1 else 0
    out = max(seen, min(floor, seen + 80))
    if spot.get("sits"):                                          # where people were seen waiting, the survey is only needed for bigger waves
        out = lerp(face, [(spot["sits"]["to_face"], seen), (spot["sits"]["to_face"] + .6, out)])
    return max(35, min(450, out))


def tide_word(sea):
    return "low" if sea < -.8 else "mid" if sea <= 0 else "high"


def confidence(ch, sea, face, swell=None, day=None):
    """0 to 1: the chance that this way out costs at least 15% less effort than the usual place on this beach at this hour.
    Effort: a metre of white water counts as five of flat water. It says nothing about safety."""
    K, N = (sum(v[i] for v in ch["open"].values()) for i in (0, 1))
    whole = (K + 2 * CHANCE) / (N + 2)
    if ch["type"] == "fixed":
        k, n = ch["open"][tide_word(sea)] if ch.get("by_tide") else (0, 0)
        p = (k + SAME * whole) / (n + SAME)
    else:
        age = (date.fromisoformat(day[:10]) - date.fromisoformat(ch["last_seen"])).days if day and ch.get("last_seen") else 60
        add, half = MOVING[2 if ch.get("twice") else 1]
        p = CHANCE + add * .5 ** (max(0, age) / half)
    first = sum(1 for s in ch["sources"] if s.get("first_hand"))
    p += (1 - p) * min(MOST, REPORT * first + GUIDE * (len(ch["sources"]) - first))
    p *= lerp(face / ch["face_max"], [(.85, 1), (1, .75), (1.2, .2)])
    if swell is not None and not (ch["from"][0] - 5 <= swell <= ch["from"][1] + 5):
        p *= .6                                                   # not seen on any picture
    return round(min(TOP, p), 2)


def line(spot, ch, sea, face):
    pts = [at(spot, ch["entry_s"], sea, -5)]
    far_out = edge(spot, ch.get("turn_s", ch["entry_s"]), sea, face) + OUTSIDE
    turn = at(spot, ch["turn_s"], sea, far_out) if "turn_s" in ch else None
    for v in ch.get("via", []):
        far = gap(pts[0], v)
        keep = min(1.0, far_out / far) if turn else 1.0
        pts.append([pts[0][j] + (v[j] - pts[0][j]) * keep for j in (0, 1)])
    if turn:
        pts.append(turn)
    pts.append(ch["takeoff"] if "takeoff" in ch else at(spot, ch["takeoff_s"], sea, edge(spot, ch["takeoff_s"], sea, face) + 10))
    return [[round(a, 5), round(b, 5)] for a, b in pts]


def route(spot_id, row, when=None, sea=None, swell=None, drift=0.0, limits=None):
    """Everything the map and the text need, or None when we know nothing about this beach.

    drift: current along the beach in m/s, + towards the right as seen from the sand. limits: max_face per level from spots.json.
    """
    spot = data().get(spot_id)
    if not spot:
        return None
    face = row["face"]
    if sea is None:
        sea = -1.4 + 2 * row["tide"]
    ranked = sorted(((confidence(c, sea, face, swell, when), c) for c in spot["channels"] if face >= c.get("face_min", 0) and not c.get("hidden")), key=lambda x: -x[0])
    p, ch = ranked[0] if ranked else (0.0, None)
    limits = limits or {}
    levels = [lv for lv in (ch or {}).get("level", ["intermediate", "advanced", "expert"]) if face <= limits.get(lv, 99)]
    out = {"spot": spot_id, "when": when, "ok": bool(ch) and p >= LINE and bool(levels) and bool(ch["sources"]), "confidence": p, "side": ch and ch["side"], "landmark": ch and ch["landmark"],
           "type": ch and ch["type"], "seen_on": ch and ch.get("last_seen"), "levels": levels, "line": [], "entry": None, "takeoff": None, "exit": None,
           "why": ch and ch["why"], "warn": list(ch["warn"]) if ch else [], "avoid": [dict(a, at=[round(v, 5) for v in at(spot, a["s"], sea)]) for a in spot.get("avoid", [])],
           "safety": SAFETY}
    if out["ok"]:
        out["line"] = line(spot, ch, sea, face)
        out["entry"], out["takeoff"] = out["line"][0], out["line"][-1]
        out["exit"] = [round(v, 5) for v in at(spot, spot["exit"]["s"], sea)]
        out["exit_text"] = spot["exit"]["text"]
        out["metres"] = round(sum(gap(a, b) for a, b in zip(out["line"], out["line"][1:])))
        out["text"] = ch["say"]
    elif ch and face > max([limits.get(lv, 99) for lv in ch.get("level", ["expert"])] or [99]):
        out["text"] = "Too big to paddle out here."
    else:
        k, n = ch["open"][tide_word(sea)] if ch else (0, 0)
        if ch and ch.get("by_tide") and k < .4 * n:
            hint = f" At {tide_word(sea)} tide the usual way ({ch['landmark']}) rarely helps."
        else:
            hint = f" Often easier: {ch['landmark']}." if ch and p >= .3 else ""
        if abs(drift) >= .2:                                      # start upstream, so the current carries you to the peak
            hint += f" The current runs to the {'right' if drift > 0 else 'left'}: start further {'left' if drift > 0 else 'right'}."
        out["text"] = WATCH + (" " + spot["watch"] if spot.get("watch") else "") + hint
    b = spot.get("beginner") or {}
    stay = b.get("s") is not None and face <= limits.get("beginner", 99)
    out["beginner"] = {"stay": [round(v, 5) for v in at(spot, b["s"], sea)] if stay else None,
                       "text": b.get("text", "") if stay or b.get("s") is None else "Too big for beginners now. Stay on the sand."}
    return out


def main(spot_id, when):
    import model
    r = model.run()
    i = r["times"].index(when)
    spot = next(s for s in r["spots"] if s["id"] == spot_id)
    o = r["offshore"]["W3" if spot["region"] == "west" else "SW"][i]
    return route(spot_id, r["hours"][spot_id][i], when, r["sea"][i], o["dir"], limits=spot["max_face"])


if __name__ == "__main__":
    print(json.dumps(main(sys.argv[1], sys.argv[2]), ensure_ascii=False, indent=1))
