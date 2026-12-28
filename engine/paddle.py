"""The way out: where to paddle out at a beach, for one hour, and how sure that is.

    import paddle
    paddle.route("arrifana", row, "2026-12-29T09:00", sea=-0.22, swell=321)
    python3 engine/paddle.py arrifana 2026-12-29T09:00        # uses the last forecast in data/raw

row is the hour from model.hour: face (m, set waves) and tide (0 low, 1 high) are used. sea is the sea level of engine/tide.py,
swell the direction off the coast. Places, sources and counts: data/geo/channels.json. How it was tested: out/report.md.

The rule
 1 A channel beside a headland or harbour stays where it is. How often it had clearly less white water than the rest of the
   beach on satellite pictures, at this state of the tide, is the start of the confidence. First-hand reports raise it.
 2 A gap between sandbanks does not last: a month later nothing is left of it. It never gets a line, only a hint.
 3 Waves break further out when they are bigger: the line ends outside the white water of the sets.
 4 Above the size the channel holds, or with swell from outside the known directions, the confidence falls.
   Places marked hidden were measured but have rocks or too few pictures: never shown.
 5 Below LINE no line is drawn: "Watch for ten minutes from the cliff first."
A channel is usually a rip current. Lines are for advanced and expert surfers, never for beginners.
"""
import json, math, sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "data/geo/channels.json"
LINE = .5                   # below this confidence there is no line
CHANCE = .19                # any place in the middle of a beach has 15% less white water to cross than the beach median this often
MOVING = .18                # a gap seen on the last pictures adds this much on day 0 ...
HALF_LIFE = 10              # ... and half of it is gone after this many days
OUTSIDE = 25                # metres beyond the white water of the sets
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


def tide_word(sea):
    return "low" if sea < -.8 else "mid" if sea <= 0 else "high"


def confidence(ch, sea, face, swell=None, day=None):
    """0 to 1: the chance that this way out costs clearly less white water than the rest of the beach at this hour."""
    k, n = ch["open"][tide_word(sea)]
    K, N = (sum(v[i] for v in ch["open"].values()) for i in (0, 1))
    whole = (K + 2 * CHANCE) / (N + 2)
    if ch["type"] == "fixed":
        p = (k + 3 * whole) / (n + 3)
    else:
        age = (date.fromisoformat(day[:10]) - date.fromisoformat(ch["last_seen"])).days if day and ch.get("last_seen") else 60
        p = CHANCE + MOVING * .5 ** (max(0, age) / HALF_LIFE)
    first = sum(1 for s in ch["sources"] if s.get("first_hand"))
    p += (1 - p) * min(.4, .15 * first + .05 * (len(ch["sources"]) - first))
    p *= lerp(face / ch["face_max"], [(.85, 1), (1, .75), (1.2, .2)])
    if swell is not None and not (ch["from"][0] - 5 <= swell <= ch["from"][1] + 5):
        p *= .6                                                   # not seen on any picture
    return round(min(.85, p), 2)


def line(spot, ch, sea, face, drift=0.0):
    edge = max(35, min(450, spot["break_m"] * face))              # outer edge of the white water of the sets
    s = ch["entry_s"] - (30 * max(-1, min(1, drift / .5)) if ch["side"] == "middle" else 0)      # start upstream of the current along the beach
    pts = [at(spot, s, sea, -5)]
    turn = at(spot, ch["turn_s"], sea, edge + OUTSIDE) if "turn_s" in ch else None
    for v in ch.get("via", []):
        far = gap(pts[0], v)
        keep = min(1.0, (edge + OUTSIDE) / far) if turn else 1.0
        pts.append([pts[0][j] + (v[j] - pts[0][j]) * keep for j in (0, 1)])
    if turn:
        pts.append(turn)
    pts.append(ch["takeoff"] if "takeoff" in ch else at(spot, ch["takeoff_s"], sea, edge + 10))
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
    levels = [lv for lv in (ch or {}).get("level", ["advanced", "expert"]) if face <= limits.get(lv, 99)]
    out = {"spot": spot_id, "when": when, "ok": bool(ch) and p >= LINE and bool(levels), "confidence": p, "side": ch and ch["side"], "landmark": ch and ch["landmark"],
           "type": ch and ch["type"], "seen_on": ch and ch.get("last_seen"), "levels": levels, "line": [], "entry": None, "takeoff": None, "exit": None,
           "why": ch and ch["why"], "warn": list(ch["warn"]) if ch else [], "avoid": [dict(a, at=[round(v, 5) for v in at(spot, a["s"], sea)]) for a in spot.get("avoid", [])],
           "safety": SAFETY}
    if out["ok"]:
        out["line"] = line(spot, ch, sea, face, drift)
        out["entry"], out["takeoff"] = out["line"][0], out["line"][-1]
        out["exit"] = [round(v, 5) for v in at(spot, spot["exit"]["s"], sea)]
        out["exit_text"] = spot["exit"]["text"]
        out["metres"] = round(sum(gap(a, b) for a, b in zip(out["line"], out["line"][1:])))
        out["text"] = ch["say"]
    elif ch and face > max([limits.get(lv, 99) for lv in ch.get("level", ["expert"])] or [99]):
        out["text"] = "Too big to paddle out here."
    else:
        hint = f" Often easier: {ch['landmark']}." if ch and p >= .3 else ""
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
