"""Turn the real coastline into two things: a land shape for the map, and what each spot can 'see'.

Run once, and again whenever a spot's position changes:  python3 engine/geometry.py
exposure[spot][bearing/2] = how open the sea is in that direction, 0 (land within RANGE_KM) to 1 (open).
Shelter beyond RANGE_KM is already in the wave model cells, so it is not counted twice.
"""
import json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KX = 111.32 * math.cos(math.radians(37.1))
KY = 110.96
RANGE_KM = 9.0
STEP = 2


def xy(lon, lat):
    return (lon + 8.9) * KX, (lat - 37.0) * KY


def simplify(pts, tol):
    """Douglas-Peucker, iterative. tol in the units of pts."""
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = pts[a], pts[b]
        dx, dy = x2 - x1, y2 - y1
        L2 = dx * dx + dy * dy
        best, at = 0, None
        for i in range(a + 1, b):
            x, y = pts[i]
            t = 0 if L2 == 0 else max(0, min(1, ((x - x1) * dx + (y - y1) * dy) / L2))
            d = math.hypot(x - x1 - t * dx, y - y1 - t * dy)
            if d > best:
                best, at = d, i
        if best > tol:
            keep[at] = True
            stack += [(a, at), (at, b)]
    return [p for p, k in zip(pts, keep) if k]


def hits(px, py, segs, brg):
    """Distance in km to the nearest land along a compass bearing, or None."""
    ux, uy = math.sin(math.radians(brg)), math.cos(math.radians(brg))
    near = None
    for x1, y1, x2, y2 in segs:
        ex, ey = x2 - x1, y2 - y1
        den = ux * ey - uy * ex
        if abs(den) < 1e-12:
            continue
        wx, wy = x1 - px, y1 - py
        t = (wx * ey - wy * ex) / den
        s = (wx * uy - wy * ux) / den
        if t > 0 and 0 <= s <= 1 and (near is None or t < near):
            near = t
    return near


def on_land(px, py, segs):
    """Even-odd test against the mainland, closed far inland to the north-east."""
    n = 0
    for x1, y1, x2, y2 in segs:
        if (y1 > py) != (y2 > py) and px < x1 + (py - y1) * (x2 - x1) / (y2 - y1):
            n += 1
    return n % 2 == 1


# Height ratio against the angle inside the shadow of a headland, random waves (Goda 1978, Smax 25); negative = in the open.
GODA = [(-40, 1.0), (-20, .95), (0, .70), (15, .50), (30, .32), (45, .20), (60, .12), (75, .08), (90, .05), (105, .04), (120, .03)]


# Share of offshore height in the model cell nearest the shore, five winters (research/south_notes.md, data_sources.md)
NEAR = {"S1": [(260, .92), (292, .82), (307, .77), (327, .69)], "S2": [(260, .86), (292, .71), (307, .64), (327, .55)],
        "S3": [(260, .50), (292, .32), (307, .28), (327, .25)], "S4": [(260, .49), (292, .28), (307, .22), (327, .18)],
        "S5": [(260, .49), (292, .28), (307, .21), (327, .17)], "S6": [(260, .49), (292, .28), (307, .21), (327, .16)]}


def wrap_table(spot, row):
    """Share of open-sea swell height that reaches a spot, by swell direction.

    Floor: diffraction only. Ceiling: the wave model's own share in the cell nearest the shore. We take the geometric
    midpoint, which is a judgement (research/nearshore.md); guide logs and the diary correct it.
    """
    from model import lerp
    edge = max(i * STEP for i, d in enumerate(row) if d is None and 90 <= i * STEP <= 320)
    near = [(225, 1.0)] + NEAR[spot["cell"] if spot["cell"] != "SW" else "S1"]
    return edge, [[d, round((lerp(d - edge, GODA) * min(1, lerp(d, near))) ** .5, 2)] for d in (230, 250, 270, 290, 300, 310, 320, 330, 345)]


def log_scale(spot, table, log):
    """Correction from a local guide's log: on his median day the face should be about chest to shoulder high.

    Pulled towards 1 when there are few sessions. See research/calibration.md.
    """
    import model
    hs, d, tp = log["offshore_hs_m"][1], log["offshore_swell_dir_deg"][1], 1.29 * log["open_meteo_swell_period_s"][1]
    want = {"tonel": 1.75, "meia-praia": .95}.get(spot["id"], 1.45)          # Meia Praia is surfed smaller, on longboards
    share = model.lerp(d, table) * model.lerp(tp, model.WRAP_PERIOD)
    need = ((want / model.face_height(1, tp)) ** 1.25) / hs
    return round((need / share) ** (log["n"] / (log["n"] + 8)), 2), [round(model.face_height(h * share, tp), 2) for h in log["offshore_hs_m"]]


def main():
    logs = {r["id"]: r.get("logged_sessions") for r in json.loads((ROOT / "research/spots_south.json").read_text(encoding="utf-8"))}
    wraps = {}
    coast = json.loads((ROOT / "data/geo/coastline.json").read_text(encoding="utf-8"))
    lines = [simplify([xy(*p) for p in c], 0.012) for c in coast["chains"] + [r for r in coast["rings"] if len(r) > 25]]
    segs = [(*a, *b) for c in lines for a, b in zip(c, c[1:])]
    m = max(lines, key=len)
    ring = m + [(400, m[-1][1]), (400, 400), (m[0][0], 400), m[0]]
    land = [(*a, *b) for a, b in zip(ring, ring[1:])]
    spots = json.loads((ROOT / "engine/spots.json").read_text(encoding="utf-8"))
    out, bad = {}, []
    for s in spots:
        px, py = xy(s["lon"], s["lat"])
        if on_land(px, py, land):
            bad.append(s["id"])
        shore = hits(px, py, segs, (s["facing"] + 180) % 360)
        near = [g for g in segs if min(abs(g[0] - px), abs(g[2] - px)) < RANGE_KM + 2 and min(abs(g[1] - py), abs(g[3] - py)) < RANGE_KM + 2]
        row = []
        for b in range(0, 360, STEP):
            d = hits(px, py, near, b)
            row.append(None if d is None or d > RANGE_KM else round(d, 2))
        out[s["id"]] = row
        if s["region"] != "west":
            edge, table = wrap_table(s, row)
            k, faces = log_scale(s, table, logs[s["id"]]) if logs.get(s["id"]) else (1.0, None)
            wraps[s["id"]] = {"share": table, "scale": k}
            print(f"{s['id']:<18} open to {edge}, share " + " ".join(f"{d}:{v}" for d, v in table) + f"  log {(logs.get(s['id']) or {}).get('n', 0)} faces {faces} x{k}")
        free = [i * STEP for i, d in enumerate(row) if d is None]
        print(f"{s['id']:<18} open {len(free) * STEP:>3} deg  {free[:1]} .. {free[-1:]}  beach {('%.2f km' % shore) if shore else 'NOT FOUND'} behind{'  ON LAND' if s['id'] in bad else ''}")
    if bad:
        sys.exit(f"on land, fix lat/lon first: {bad}")
    (ROOT / "data/geo/wrap.json").write_text(json.dumps(wraps, separators=(",", ":")), encoding="utf-8")
    (ROOT / "data/geo/exposure.json").write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
