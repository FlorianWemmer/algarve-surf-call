"""Learn from the diary: how far off was the forecast at each spot, and what does that say about the others?

shared/sightings/ holds one file per surf check and person. The gap between the face height we saw and what the model said is split into parts,
each starting at zero and moved only as far as the evidence allows:

    log(seen / predicted) = whole coast + this stretch of coast + this spot + eyeballing error

So one observation at Amado moves Amado a lot, its neighbours a little, and Lagos hardly at all. Older observations fade (sandbanks move).
Quality scores (1-5 stars) are learned the same way, as points on the 0-10 rating.
"""
import json, math
from datetime import date, datetime, timedelta

import model, share, sizes, trip
from trip import ROOT

SIGHTINGS = ROOT / "shared/sightings"
SD = {"height": {"all": .07, "region": .13, "spot": .22, "noise": .20},
      "quality": {"all": .5, "region": .5, "spot": 1.1, "noise": 1.6}}
SPOT_SD = {"sagres": .34, "south": .40}      # height: starting values are weaker where swell has to wrap, so learn faster there
CAP = {"height": math.log(1.8), "quality": 2.5}
HALF_LIFE = 10.0                             # days
SWELL = .12                                  # spread of the miss that belongs to one swell and fades within a day or two
CAM_SHARE, LIVE_SHARE = 1 / 6, 1 / 3         # how far one webcam picture, or running video read by somebody who did not know the forecast, moves its own spot
SHAPES = ("open", "mixed", "closing")
LIPS = ("crumbling", "soft", "throwing", "barrelling")
ALIKE = .2                                   # how alike two waves of one look are when we count close-outs
DAY_SD = .15                                 # spread (log) of the part of a beach's close-out limit that belongs to one day
SHARED, OWN, NEXT_DAY = .027, .065, .4       # variance of the miss all beaches share on one day; of the rest plus reading one picture; what is left of it a day later

average = lambda rows, key: sum(r[key] for r in rows) / len(rows)
minutes = lambda t: 60 * int(t[:2]) + int(t[3:5])
clip = lambda x, most: max(-most, min(most, x))


# ---------- the diary ----------
def entries():
    """Everything the group saw, oldest first."""
    return sorted((json.loads(f.read_text(encoding="utf-8")) for f in SIGHTINGS.glob("*.json")), key=lambda o: (o["date"], o["from"], o["spot"], o.get("by") or ""))


def save(o):
    """One file per sighting and person. Logging the same spot and start time again replaces your own entry."""
    cam = "_cam" if o.get("source") == "cam" else ""
    trip.write(SIGHTINGS / f"{o['date']}_{o['from'].replace(':', '')}_{o['spot']}_{share.slug(o.get('by') or '')}{cam}.json", o)


def ratings(o):
    """{level: stars}. Simple entries carry one level and its stars."""
    return o.get("ratings") or ({o["level"]: o["stars"]} if o.get("stars") and o.get("level") else {})


def entry(o):
    """What the page and the journal show for one diary entry."""
    blind = o.get("predicted_m") is not None
    said = o["predicted_m"] if blind else o["_model"]
    keep = ("date", "from", "to", "spot", "face_m", "approx", "surfed", "source", "shape", "lip", "set_gap_min", "set_waves", "small_m", "crowd", "wave_s", "live", "waves_seen", "waves_closed", "waves_open", "dumps", "reader", "short", "notes", "by")
    return {k: o.get(k) for k in keep} | {"ratings": ratings(o), "said": None if said is None else round(said, 2), "blind": blind}


def watched(log, today):
    """{beach: what the newest look at running video showed, today only}, for the page."""
    out = {}
    for o in sorted(log, key=lambda o: o["from"]):
        if o.get("live") and o["date"] == today.isoformat():
            got = {"date": o["date"], "time": o["to"], "face_m": o["face_m"], "period_s": o.get("wave_s"), "people": o.get("crowd")}
            out[o["spot"]] = {k: v for k, v in got.items() if v is not None}
    return out


def mean_at(series, times, day, start, end):
    """Hourly blocks overlapping [start, end), or the nearest hour for a point check."""
    a, b = minutes(start) / 60, minutes(end) / 60
    overlap = (series[i] for i, t in enumerate(times) if t.startswith(day) and a < b and a - 1 < int(t[11:13]) < b)
    rows = [h for h in overlap if not h.get("gone")]
    if rows:
        return rows
    point = datetime.fromisoformat(f"{day}T{start}")
    return [series[min(range(len(times)), key=lambda i: abs(datetime.fromisoformat(times[i]) - point))]]


def during(o, run):
    """The hours of a model run that a diary entry is about."""
    return mean_at(run["hours"][o["spot"]], run["times"], o["date"], o["from"], o["to"])


def prior_forecast(o, forecasts, key="faces"):
    """The size said for a diary entry by the latest earlier snapshot that covers all of it, or None. key: "new" for the size model on trial."""
    day, start = o["date"], o["from"]
    hours = [f"{day}T{h:02d}:00" for h in range(24)]              # of the full day: a missing hour must not move the observation
    want = mean_at([{"time": t} for t in hours], hours, day, start, o.get("to") or start)
    eligible = (f for f in forecasts if f["made"] < f"{day}T{start}" and all(r["time"] in f["times"] for r in want))
    best = max(eligible, key=lambda f: f["made"], default=None)
    said = dict(zip(best["times"], best.get(key, {}).get(o["spot"]) or [])) if best else {}      # a snapshot can be cut short
    values = [said.get(r["time"]) for r in want]
    return None if None in values else sum(values) / len(values)


# ---------- size and stars ----------
def company(o, others, within=60):
    """How many of us looked at the same spot within so many minutes. Two people at one beach are not two separate proofs."""
    return sum(x["spot"] == o["spot"] and x["date"] == o["date"] and x.get("face_m") is not None and abs(minutes(x["from"]) - minutes(o["from"])) <= within
               and (x.get("source") == "cam") == (o.get("source") == "cam") for x in others)


def spot_sd(region, kind):
    return SPOT_SD.get(region, SD[kind]["spot"]) if kind == "height" else SD[kind]["spot"]


def cam_noise(spot, kind="height", live=False):
    """The uncertainty that makes one webcam reading move its spot by CAM_SHARE (LIVE_SHARE on running video), as a multiple of the usual one."""
    sd = SD[kind]
    prior = sd["all"] ** 2 + sd["region"] ** 2 + spot_sd(spot["region"], kind) ** 2 + (SWELL ** 2 if kind == "height" else 0)
    return math.sqrt(prior * (1 / (LIVE_SHARE if live else CAM_SHARE) - 1)) / sd["noise"]


def is_live(o):
    return bool(o.get("live")) and o.get("reader") == "blind"


def carried(o, others, spot, days):
    """Factor on the uncertainty of a webcam look for a day this many days away from its own (None: about what lasts). For other days all looks at
    one beach on one day count as one, and from the second day on running video counts no more than a picture."""
    if o.get("source") != "cam" or days == 0:
        return 1.0
    once = math.sqrt(company(o, others, 24 * 60) / company(o, others))
    return once * (cam_noise(spot) / cam_noise(spot, live=True) if is_live(o) and (days is None or abs(days) > 1) else 1)


def solve(A, b):
    """Gaussian elimination with pivoting."""
    n = len(b)
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(M[r][c]))
        M[c], M[p] = M[p], M[c]
        for r in range(n):
            if r != c and M[r][c]:
                f = M[r][c] / M[c][c]
                M[r] = [x - f * y for x, y in zip(M[r], M[c])]
    return [M[i][n] / M[i][i] for i in range(n)]


def posterior(obs, spots, kind, day=None):
    """obs: [(spot id, gap, age in days, noise factor, day number)] -> {spot id: correction}, the best linear estimate under the priors in SD.
    With day (a day number) it is for that day: a sighting this morning says more about today than about next week."""
    if not obs:
        return {}
    sd, reg, bay = SD[kind], {s["id"]: s["region"] for s in spots}, {s["id"]: s.get("bay") or s["id"] for s in spots}

    def cov(a, b, da, db):
        same = 1 if a == b else .8 if bay[a] == bay[b] else 0
        lasting = sd["all"] ** 2 + (sd["region"] ** 2 if reg[a] == reg[b] else 0) + same * spot_sd(reg[a], kind) ** 2
        if kind != "height" or da is None or db is None:
            return lasting
        return lasting + SWELL ** 2 * math.exp(-abs(da - db)) * (1 if bay[a] == bay[b] else .6 if reg[a] == reg[b] else .2)

    K = [[cov(a[0], b[0], a[4], b[4]) + ((sd["noise"] * a[3]) ** 2 * 2 ** (a[2] / HALF_LIFE) if a is b else 0) for b in obs] for a in obs]
    w = solve(K, [o[1] for o in obs])
    return {s["id"]: clip(sum(cov(s["id"], o[0], day, o[4]) * x for o, x in zip(obs, w)), CAP[kind]) for s in spots}


def shared_day(seen, height):
    """{day: log factor for every beach} on days when at least three beaches were seen: on some days the whole coast is bigger or smaller than
    forecast."""
    days = {}
    for o in seen:
        if o.get("face_m") is not None and (o["_model"] or 0) > .5:
            days.setdefault(o["date"], {}).setdefault(o["spot"], []).append(math.log(max(.3, o["face_m"]) / (o["_model"] * height.get(o["spot"], 1.0))))
    return {d: clip(n * SHARED / (n * SHARED + OWN) * sum(sum(v) / len(v) for v in spots.values()) / n, .35) for d, spots in days.items() for n in [len(spots)] if n >= 3}


def own_day(seen, height):
    """{day: {beach: (its own gap, the coast factor from the other beaches alone)}} for every beach seen with a size, also near flat ones."""
    gaps = {}
    for o in seen:
        if o.get("face_m") is not None and (o["_model"] or 0) > .1:
            gaps.setdefault(o["date"], {}).setdefault(o["spot"], []).append(math.log(max(.3, o["face_m"]) / max(.3, o["_model"] * height.get(o["spot"], 1.0))))
    return {d: {s: (sum(v) / len(v), shared_day([o for o in seen if o["date"] == d and o["spot"] != s], height).get(d, 0.0)) for s, v in spots.items()}
            for d, spots in gaps.items()}


def coast(e, own, now):
    """The coast factor (log) for one beach. own: (its own gap that day, the coast factor without it) or None; now: its day correction so far, log.
    A beach seen that day keeps its own reading: the other beaches may pull it towards what was seen there, never past it or against it."""
    if own is None:
        return e
    left, other = own[0] - now, own[1]
    return max(min(0.0, left), min(max(0.0, left), other))


# ---------- close-outs ----------
def shaped(o):
    """A look that says something about the size the banks hold: open, mixed or closing, or counted. Not waves that only dump on the sand."""
    return (o.get("shape") in SHAPES or o.get("waves_seen")) and not o.get("dumps")


def looked(o, sized):
    """Size and tide at a look."""
    rows = during(o, sized)
    return {"face": o["face_m"] if o.get("face_m") is not None else average(rows, "face"), "tide": average(rows, "tide")}


def limits(seen, sized, known, centre=None, spread=.25):
    """{spot: factor} on the size at which a beach closes out. We start from the guides' limit (centre: from these factors), +-spread, and weigh every
    possible limit by how well it explains what was seen. Counted waves say more than a word."""
    grid = [math.exp(-.92 + .02 * i) for i in range(91)]
    days, looks, out = {t[:10] for t in sized["times"]}, {}, {}
    for o in seen:
        if shaped(o) and o["date"] in days and known[o["spot"]].get("closes"):
            looks.setdefault(o["spot"], []).append(o)
    for id, found in looks.items():
        w, c = [math.exp(-.5 * (math.log(m) / spread) ** 2) for m in grid], (centre or {}).get(id, 1.0)
        for o in found:
            now = looked(o, sized)
            shut = o.get("waves_closed") or 0
            clear = shut + o["waves_open"] if o.get("waves_open") is not None else o.get("waves_seen") or 0
            if clear:                                              # ten waves of one look count like three and a half independent ones
                power = 1 / (1 + (clear - 1) * ALIKE)
            else:                                                  # one picture is one moment
                power = .5 if o.get("source") == "cam" else 1.0
            for i, m in enumerate(grid):
                x = model.shape(known[id], now, c * m)
                if clear:
                    x = min(.97, max(.03, x))
                    fits = x ** shut * (1 - x) ** (clear - shut)
                else:
                    fits = {"closing": .05 + .9 * x, "open": .05 + .9 * (1 - x), "mixed": .1 + .9 * math.exp(-((x - .4) / .25) ** 2)}.get(o.get("shape"), 1)
                w[i] *= fits ** power
        out[id] = c * math.exp(sum(math.log(m) * x for m, x in zip(grid, w)) / sum(w))
    return out


def closed_out(o):
    """The whole beach seen closing: the word, or two thirds of the clear waves counted."""
    shut, open_ = o.get("waves_closed"), o.get("waves_open")
    if shut is not None and open_ is not None and shut + open_ >= 3:
        return shaped(o) and shut >= 2 * open_
    return shaped(o) and o.get("shape") == "closing"


def same_day(seen, sized, known, closes):
    """{day: {spot: [log shift of the limit, hour, face, tide of the newest look]}} on days when people or running video saw a beach close out.
    Every shaped look of that beach and day counts, so an open one later pulls it back. It only lowers the limit; model.today() lets it fade."""
    days, out = {t[:10] for t in sized["times"]}, {}
    for d, id in sorted({(o["date"], o["spot"]) for o in seen if closed_out(o) and (o.get("source") != "cam" or o.get("live")) and o["date"] in days}):
        looks = [o for o in seen if o["date"] == d and o["spot"] == id and shaped(o)]
        usual = closes.get(id, 1.0)
        got = limits(looks, sized, known, closes, DAY_SD).get(id)
        if got and got < usual:
            last = max(looks, key=lambda o: o["from"])
            now = looked(last, sized)
            out.setdefault(d, {})[id] = [round(math.log(got / usual), 3), round((minutes(last["from"]) + minutes(last["to"])) / 120, 2), now["face"], round(now["tide"], 2)]
    return out


# ---------- everything ----------
def corrections(raw, today=None):
    """Two passes: size first, then quality judged at the corrected size. Returns what model.run() takes, plus the log."""
    today = today or date.today()
    base = model.run(raw, lazy=True)
    known, covered = {s["id"]: s for s in base["spots"]}, sorted({t[:10] for t in base["times"]})
    seen = [o for o in entries() if o["spot"] in known]
    age = lambda o: max(0, (today - date.fromisoformat(o["date"])).days)
    number = lambda d: date.fromisoformat(d).toordinal()
    sized_looks = []
    for o in seen:
        o["_model"] = o.get("model_m")                            # older than the loaded weather: what the model said back then
        if o["date"] in covered:
            rows = during(o, base)
            o["_model"] = None if rows[0]["gone"] else average(rows, "raw_face")
        if o.get("face_m") is not None and (o["_model"] or 0) > .1:
            noise = cam_noise(known[o["spot"]], live=is_live(o)) if o.get("source") == "cam" else 1.6 if o.get("approx") else 1
            flat = 1.8 if min(o["face_m"], o["_model"]) <= .4 else 1          # near flat ratios say less
            sized_looks.append((o, clip(math.log(max(.1, o["face_m"]) / o["_model"]), 1.2), math.sqrt(company(o, seen)) * flat * noise))

    def size(day=None):
        obs = [(o["spot"], gap, age(o), noise * carried(o, seen, known[o["spot"]], None if day is None else day - number(o["date"])), number(o["date"])) for o, gap, noise in sized_looks]
        return {k: math.exp(v) for k, v in posterior(obs, base["spots"], "height", day).items()}

    height = size()
    daily = {d: size(number(d)) for d in covered} if sized_looks else {}
    whole, own = shared_day(seen, height), own_day(seen, height)
    for d in daily:
        for back, keep in ((0, 1.0), (1, NEXT_DAY)):
            on = (date.fromisoformat(d) - timedelta(days=back)).isoformat()
            if whole.get(on):
                daily[d] = {s: k * math.exp(keep * coast(whole[on], own.get(on, {}).get(s), math.log(k / height[s]))) for s, k in daily[d].items()}
                break
    corr = {"height": height, "daily": daily, "quality": {}}
    if sizes.ON and sized_looks:
        corr |= sizes.fitted(seen, base, today, company, CAP["height"])
        height = corr["height"]
    sized = model.run(raw, dict(corr), lazy=True) if height else base
    corr["closes"] = limits(seen, sized, known)
    corr["closes_day"] = same_day(seen, sized, known, corr["closes"])
    if corr["closes"]:
        sized = model.run(raw, corr, lazy=True)
    stars = {}
    for o in seen:
        rows = during(o, sized) if o["date"] in covered else []
        for lv, n in (ratings(o) if rows and not rows[0]["gone"] else {}).items():
            said = sum(r["fit"][lv] for r in rows) / len(rows)
            gap = 0 if said < 2 and n <= 1.5 else (n - .5) * 2 - said       # both say no: nothing to learn
            stars.setdefault(lv, []).append((o["spot"], gap, age(o), cam_noise(known[o["spot"]], "quality") if o.get("source") == "cam" else 1, None))
    log = [entry(o) for o in seen]
    # judged separately: what we saw ourselves, and what we read off the webcams
    miss = lambda p: round(sum(abs(o["face_m"] - o["said"]) for o in p) / len(p), 2) if p else None
    compared = [o for o in log if o["face_m"] is not None and o["said"] is not None]
    ours, cams = ([o for o in compared if (o["source"] == "cam") == cam] for cam in (False, True))
    blind = [o for o in ours if o["blind"]]
    return corr | {"quality": {lv: posterior(q, base["spots"], "quality") for lv, q in stars.items()}, "log": log,
                   "score": {"checks": len(ours), "miss": miss(ours), "blind": len(blind), "blind_miss": miss(blind),
                             "cams": sum(o["source"] == "cam" for o in log), "cam_sized": len(cams), "cam_miss": miss(cams)}}
