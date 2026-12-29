"""Set-wave size and its honest range, as learned from all sightings at once (research/fusion.md; numbers in engine/sizes.json).

  log(size) = log(physics) + b . x         x: 1, size, period, direction, low tide, high tide, easterly share
  spread    = what we don't know about this beach in this kind of sea (x'Vx), the error of the day (shared along the coast),
              the error of beach and day, of the hour, and what the forecast adds further ahead
Errors are about constant in metres, not in percent: `small` makes the spread grow where waves are small.
On trial and switched off: SURF_SIZE=new in the environment turns it on. engine/two_sizes.py compares it with the model in use,
on days that had not happened yet; the rule is in research/tests/two_versions/README.md.
"""
import json, math, os
from pathlib import Path

FILE = Path(os.environ.get("SURF_SIZES") or Path(__file__).resolve().parent / "sizes.json")
P = json.loads(FILE.read_text(encoding="utf-8")) if FILE.exists() and os.environ.get("SURF_SIZE") == "new" else None
ON = P is not None
Z80 = 1.2816
MID = math.log(1.3)                          # sizes are compared with a 1.3 m wave
CAM_NOISE = 2.1                              # as fitted, a webcam reading moves its beach 40 to 55% of the way today, 20 to 30% tomorrow, 5% next week.
                                             # The group's rule was a sixth; 2.1 brings today down to 20 to 30%


def clip(x, a, b):
    return max(a, min(b, x))


def pure(spot):
    """The spot without the numbers that used to be tuned on sightings: they are all in sizes.json now."""
    s = {**spot, "factor": 1.0, "north": 0, "floor_scale": 1}
    if s["region"] != "west":
        s["wrap_scale"] = 1
    s.pop("tide_size", None)
    if s.get("closes") and s["id"] in P.get("closes", {}):
        s["closes"] = {**s["closes"], "face": P["closes"][s["id"]][0], "tide": P["closes"][s["id"]][1:]}
    return s


def features(spot, face, parts, period, tide):
    flux = [(h * h * t, d) for h, t, d in parts]
    tot = sum(f for f, _ in flux) or 1e-9
    sea = [(f, d) for f, d in flux if not 45 <= d % 360 < 215]
    u, v = (sum(f * g(math.radians(d)) for f, d in sea) for g in (math.sin, math.cos))
    turn = ((math.degrees(math.atan2(u, v)) if sea else 310) - 310 + 180) % 360 - 180
    return [1, clip(math.log(max(.05, face)) - MID, -1.5, 1.5), clip(((period or 9) - 12) / 3, -2, 2), clip(turn / 20, -2.5, 2.5),
            min(1, max(0, .5 - tide) / .4), min(1, max(0, tide - .5) / .4), 0 if spot["region"] == "west" else 1 - sum(f for f, _ in sea) / tot]


def side(region):
    return 0 if region == "west" else 1


def small(face, what="true"):
    """How much bigger a relative error is at this size than at 1.3 m."""
    return math.exp(-P["small"][what] * clip(math.log(max(.05, face)) - MID, -1.5, 1.0))


def fused(spot, face, parts, period, tide, ahead=0.0):
    """(size of the set waves, spread of its logarithm). face: what the physics says. ahead: extra spread of the forecast in log height."""
    q, x = P["beach"][spot["id"]], features(spot, face, parts, period, tide)
    n, s, k = len(x), side(spot["region"]), 0
    var = 0.0
    for i in range(n):
        for j in range(i, n):
            var += q["v"][k] * x[i] * x[j] * (1 if i == j else 2)
            k += 1
    grow = small(face)
    var += grow ** 2 * (P["day"][s] ** 2 + P["beachday"][s] ** 2) + P["hour"][s] ** 2 + (.8 * ahead) ** 2
    return face * math.exp(sum(a * b for a, b in zip(q["b"], x))), math.sqrt(max(var, .01))


def narrower(spot, sd, known):
    """The spread once sightings have removed this share of it. How one hour differs from the next stays unknown."""
    hour = P["hour"][side(spot["region"])] ** 2
    return math.sqrt(hour + max(0.0, sd * sd - hour) * (1 - known))


# ---------- learning from new sightings ----------
def kin(a, b, regions):
    """How alike the day errors of two beaches are."""
    if regions[a] == regions[b]:
        return 1.0
    return P["share"]["sagres-south"] if "west" not in (regions[a], regions[b]) else P["share"]["west-south"]


def reading(o, face, region):
    """(true log size a sighting stands for, its spread, spread of the ruler it was read with, name of the ruler)."""
    kind = "cam" if o.get("source") == "cam" else "video" if o.get("source") == "video" else "eye"
    r = P["read"][kind]
    if kind == "cam":
        scale, unsure = P["read"]["cams"].get(o["spot"], P["read"]["cams"]["other"])
    else:
        scale, unsure = r["scale"], r["scale_sd"]
    noise = (CAM_NOISE if kind == "cam" else 1) * (r["sd"][side(region)] if isinstance(r["sd"], list) else r["sd"]) * small(face, "read")
    mid = r.get("mid", MID)
    return (math.log(max(.15, o["face_m"])) - scale - mid) / r["slope"] + mid, math.hypot(noise / r["slope"], P["hour"][side(region)]), unsure / r["slope"], f"{kind} {o['spot'] if kind == 'cam' else o.get('by')}"


def update(seen, targets, spots):
    """seen: [{"spot", "n" (day number), "gap" (log true / said), "sd", "ruler", "ruler_sd", "face" (said)}]
    targets: [(spot, day number, face said)] -> [(log correction, share of the uncertainty that is gone, the hour's own error not counted)]

    A miss is: something lasting about the beach (and what it shares with its neighbours) + the day along this coast + this beach
    and day. The last two fade within days (P["tau"]). Sightings the big fit has already used only speak about their own days."""
    if not seen:
        return [(0.0, 0.0) for _ in targets]
    reg, bay, at = {s["id"]: s["region"] for s in spots}, {s["id"]: s.get("bay") or s["id"] for s in spots}, {b: i for i, b in enumerate(P["order"])}

    def cov(a, da, fa, b, db, fb, last=True):
        i, j = max(at[a], at[b]), min(at[a], at[b])
        t = math.exp(-abs(da - db) / P["tau"])
        c = P["lasting"][i][j] if last else 0.0
        if t < .001:
            return c
        sa, sb = side(reg[a]), side(reg[b])
        day = P["day"][sa] * P["day"][sb] * kin(a, b, reg) + P["beachday"][sa] * P["beachday"][sb] * (1 if a == b else .5 if bay[a] == bay[b] else 0)
        return c + t * small(fa) * small(fb) * day

    new = [o["n"] > P.get("used", 0) for o in seen]
    n, L = len(seen), []
    for i, a in enumerate(seen):                                  # Cholesky factor, row by row
        row = []
        for j in range(i + 1):
            b = seen[j]
            k = cov(a["spot"], a["n"], a["face"], b["spot"], b["n"], b["face"], new[i] and new[j]) + (a["sd"] ** 2 if i == j else 0) + (a["ruler_sd"] * b["ruler_sd"] if a["ruler"] == b["ruler"] else 0)
            k -= sum(x * y for x, y in zip(row, L[j])) if j < i else sum(x * x for x in row)
            row.append(k / L[j][j] if j < i else math.sqrt(max(k, 1e-6)))
        L.append(row)
    def down(v):
        out = []
        for i in range(n):
            out.append((v[i] - sum(x * y for x, y in zip(L[i], out))) / L[i][i])
        return out
    z, out = down([o["gap"] for o in seen]), []
    for t in targets:
        k = down([cov(*t, o["spot"], o["n"], o["face"], w) for o, w in zip(seen, new)])
        out.append((sum(a * b for a, b in zip(k, z)), min(.95, sum(a * a for a in k) / cov(*t, *t))))
    return out
