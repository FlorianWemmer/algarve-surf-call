"""The size model on trial: set-wave size and its honest range, learned from all sightings at once. Numbers: sizes.json.

  log(size) = log(physics) + b . x         x: 1, size, period, direction, low tide, high tide, easterly share
  spread    = what we don't know about this beach in this kind of sea (x'Vx), the error of the day (shared along the coast),
              the error of beach and day, of the hour, and what the forecast adds further ahead
Errors are about constant in metres, not in percent: `small` makes the spread grow where waves are small.
Off unless SURF_SIZE=new. engine/two_sizes.py compares it with the model in use, on days that had not happened yet.
"""
import math, os
from datetime import date

from trip import read

ON = os.environ.get("SURF_SIZE") == "new"
P = read("engine/sizes.json") if ON else None
Z80 = 1.2816
MID = math.log(1.3)                          # sizes are compared with a 1.3 m wave
CAM_NOISE = 2.1                              # brings a webcam reading down to moving its beach 20 to 30% of the way today


def clip(x, a, b):
    return max(a, min(b, x))


def pure(spot):
    """The spot without the numbers tuned on sightings: here they are all in sizes.json."""
    s = {**spot, "factor": 1.0, "north": 0, "floor_scale": 1, "tide_size": None}
    if s["region"] != "west":
        s["wrap_scale"] = 1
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
    s, k, var = side(spot["region"]), 0, 0.0
    for i in range(len(x)):
        for j in range(i, len(x)):
            var += q["v"][k] * x[i] * x[j] * (1 if i == j else 2)
            k += 1
    var += small(face) ** 2 * (P["day"][s] ** 2 + P["beachday"][s] ** 2) + P["hour"][s] ** 2 + (.8 * ahead) ** 2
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
    kind = o["source"] if o.get("source") in ("cam", "video") else "eye"
    r = P["read"][kind]
    scale, unsure = P["read"]["cams"].get(o["spot"], P["read"]["cams"]["other"]) if kind == "cam" else (r["scale"], r["scale_sd"])
    noise = (CAM_NOISE if kind == "cam" else 1) * (r["sd"][side(region)] if isinstance(r["sd"], list) else r["sd"]) * small(face, "read")
    mid = r.get("mid", MID)
    true = (math.log(max(.15, o["face_m"])) - scale - mid) / r["slope"] + mid
    return true, math.hypot(noise / r["slope"], P["hour"][side(region)]), unsure / r["slope"], f"{kind} {o['spot'] if kind == 'cam' else o.get('by')}"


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
            k = cov(a["spot"], a["n"], a["face"], b["spot"], b["n"], b["face"], new[i] and new[j])
            k = k + (a["sd"] ** 2 if i == j else 0) + (a["ruler_sd"] * b["ruler_sd"] if a["ruler"] == b["ruler"] else 0)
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


def fitted(seen, base, today, company, cap):
    """What learn.corrections() needs: height (what lasts), daily (by day) and sure (share of the uncertainty that is gone, by day).
    seen: sightings with _model. company: learn.company. cap: most a correction may be, in logs."""
    region, number, looks = {s["id"]: s["region"] for s in base["spots"]}, lambda d: date.fromisoformat(d).toordinal(), []
    for o in seen:
        if o.get("face_m") is None or (o["_model"] or 0) <= .1 or date.fromisoformat(o["date"]) > today:
            continue
        said = max(.05, o["_model"])
        y, sd, ruler_sd, ruler = reading(o, o["_model"], region[o["spot"]])
        flat = 1.8 if o["face_m"] < .4 and o["_model"] < .5 else 1          # near flat ratios say little
        looks.append({"spot": o["spot"], "n": number(o["date"]), "gap": clip(y - math.log(said), -1.2, 1.2), "sd": sd * math.sqrt(company(o, seen)) * flat,
                      "ruler": ruler, "ruler_sd": ruler_sd, "face": said})
    days, size = sorted({t[:10] for t in base["times"]}), lambda g: math.exp(clip(g, -cap, cap))

    def said_on(id, d):
        light = [i for i, t in enumerate(base["times"]) if t.startswith(d) and 8 <= int(t[11:13]) <= 17]
        return math.exp(sum(math.log(max(.05, base["hours"][id][i]["raw_face"])) for i in light) / max(1, len(light)))

    ask = [(d, id) for d in days for id in region]
    far = [(id, today.toordinal() + 60, 1.3) for id in region]           # when all that is left is what lasts
    got = update(looks, [(id, number(d), said_on(id, d)) for d, id in ask] + far, base["spots"])
    out = {"height": {id: size(g) for id, (g, _) in zip(region, got[len(ask):])}, "daily": {d: {} for d in days}, "sure": {d: {} for d in days}}
    for (d, id), (g, gone) in zip(ask, got):
        out["daily"][d][id], out["sure"][d][id] = size(g), gone
    return out
