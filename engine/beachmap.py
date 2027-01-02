"""The map of each beach (data/geo/beachmaps.json) and its peaks for the 3D scene.

Metres seen from the sand: [to the right, out to sea], from the point in engine/spots.json, turned so that `view` (the way the beach faces) is up,
drawn for a tide of -0.4 m and waves of 1.5 m. Edit the file itself; after moving a spot its places have to move too.
peaks: p place, d way the wave runs for the surfer (L left, R right, B both, Lr left and a shorter right, Rl right and a shorter left), lv least
level, n name, who, t sentence, r how far off it can be in metres, sure: seen = people were counted there, said = guides name the place, guess = only
the kind of place is known. max: per level, the lower of max_face in engine/spots.json and what the way out holds (face_max in channels.json).
rips: gaps between the banks on satellite pictures, wall: the whole beach peels that way as one long wall.
"""
import math

from trip import read

EXPERT = 3
OPENS = {"beliche": -120, "zavial-point": 126}      # where the scene opens beside the mapped peak
TRUST = {"seen": 1, "said": .7, "guess": .4}


def load():
    return read("data/geo/beachmaps.json")


def lineups():
    """Metres to the right of the marker. home: the peak the scene opens on, 0 when the marker is as good. share: part of the people. spread: how far
    they sit apart. enter, leave: where they go in and come out. banks: 1 where the scene bends and breaks the waves round the peaks and the gaps."""
    out = {}
    for id, b in load().items():
        peaks, reach = [], {}
        for p in b["peaks"]:
            seen = [c for c in b.get("crowd", []) if c[4] > -1.3 and abs(c[0] - p["p"][0]) < 60]
            x = round(sum(c[0] * c[8] for c in seen) / sum(c[8] for c in seen)) if seen else p["p"][0]
            reach[x] = p["r"]
            peaks.append({"x": x, "dir": p["d"], "lv": p["lv"], "share": p.get("share", TRUST[p["sure"]]), "spread": max((c[3] for c in seen), default=14), "sure": p["sure"]})
        home = OPENS.get(id, 0)
        if not home and peaks:
            best = max(peaks, key=lambda p: p["share"] * math.exp(-abs(p["x"]) / 300) * (.5 if p["lv"] == EXPERT and len(peaks) > 1 else 1))["x"]
            home = best if abs(best) > reach[best] else 0
        ways = [*b["hint"], *b["steps"], b["in"]]
        out[id] = {"home": home, "max": b["max"], "enter": ways[0][0], "leave": b["in"][0], "peaks": peaks}
        if b.get("banks"):
            out[id] |= {"banks": 1, "rips": [{"x": r["p"][0], **{k: r[k] for k in ("w", "sure", "big") if k in r}} for r in b.get("rips", [])]}
        if b.get("wall"):
            out[id]["wall"] = b["wall"]["dir"]
    return out
