"""Learn from the diary: how far off was the forecast at each spot, and what does that say about the others?

shared/sightings/ holds one file per surf check and person. Each one compares the face height we saw with what the
model said. The gap is split into three parts, each starting at zero and moved only as far as the evidence allows:

    log(seen / predicted) = whole coast + this stretch of coast + this spot + eyeballing error

The whole-coast part is small because buoys show the offshore forecast is right within a few percent.

So one observation at Amado moves Amado a lot, its neighbours a little, and Lagos hardly at all.
Older observations fade (sandbanks move): their error grows with a 10-day half-life.
Quality scores (1-5 stars) are learned the same way, as points on the 0-10 rating.
"""
import json, math
from datetime import date, datetime, timedelta
from pathlib import Path

import model, share, sizes

ROOT = Path(__file__).resolve().parent.parent
SIGHTINGS = ROOT / "shared/sightings"
SD = {"height": {"all": .07, "region": .13, "spot": .22, "noise": .20},
      "quality": {"all": .5, "region": .5, "spot": 1.1, "noise": 1.6}}
SPOT_SD = {"sagres": .34, "south": .40}      # height: starting values are weaker where swell has to wrap, so learn faster there
CAP = {"height": math.log(1.8), "quality": 2.5}
HALF_LIFE = 10.0
SWELL = .12                                  # spread of the miss that belongs to one swell and fades within a day or two
CAM_SHARE = 1 / 6                            # how far one webcam still moves its own spot, on every coast
LIVE_SHARE = 1 / 3                           # the same for running video ("live") read by somebody who did not know the forecast ("reader": "blind"). A choice, 29 Dec 2026,
                                             # not a fit. Who knows the forecast reads too close to it: on that day 1.8 against 2.2 m at Arrifana, half an hour apart


def entries():
    """Everything the group saw, oldest first."""
    found = [json.loads(f.read_text(encoding="utf-8")) for f in SIGHTINGS.glob("*.json")] if SIGHTINGS.exists() else []
    return sorted(found, key=lambda o: (o["date"], o["from"], o["spot"], o.get("by") or ""))


def file_of(o):
    """One file per sighting and person. Logging the same spot and start time again replaces your own entry."""
    cam = "_cam" if o.get("source") == "cam" else ""
    return SIGHTINGS / f"{o['date']}_{o['from'].replace(':', '')}_{o['spot']}_{share.slug(o.get('by') or '')}{cam}.json"


def save(o):
    SIGHTINGS.mkdir(parents=True, exist_ok=True)
    file_of(o).write_text(json.dumps(o, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def company(o, others, minutes=60):
    """How many of us looked at the same spot within the hour. Two people at one beach are not two separate proofs."""
    t = lambda x: int(x["from"][:2]) * 60 + int(x["from"][3:5])
    return sum(x["spot"] == o["spot"] and x["date"] == o["date"] and x.get("face_m") is not None and abs(t(x) - t(o)) <= minutes
               and (x.get("source") == "cam") == (o.get("source") == "cam") for x in others)


def carried(o, others, spot, days):
    """How much less a webcam says about a day this many days away from its own (None: about what lasts), as a factor on its uncertainty.

    Several looks at one beach on one day measure the miss of that day better, not what lasts: for other days they count as one. From the
    second day on, running video counts no more than a picture. 1,255 pairs of old readings: a surprise is worth .3 the next day and .1 to
    .2 later, on every coast; three live looks carried on .5 (research/carry_over.md). What people report stays as it was."""
    if o.get("source") != "cam" or days == 0:
        return 1.0
    once = math.sqrt(company(o, others, 24 * 60) / company(o, others))
    live = o.get("live") and o.get("reader") == "blind" and (days is None or abs(days) > 1)
    return once * (cam_noise(spot) / cam_noise(spot, live=True) if live else 1)


def ratings(o):
    """{level: stars}. Older or simple entries carry one level and its stars."""
    return o.get("ratings") or ({o["level"]: o["stars"]} if o.get("stars") and o.get("level") else {})


def cam_noise(spot, kind="height", live=False):
    """The uncertainty that makes one webcam reading move its spot by CAM_SHARE (LIVE_SHARE on running video), as a multiple of the usual one."""
    sd = SD[kind]
    own = SPOT_SD.get(spot["region"], sd["spot"]) if kind == "height" else sd["spot"]
    prior = sd["all"] ** 2 + sd["region"] ** 2 + own ** 2 + (SWELL ** 2 if kind == "height" else 0)
    return math.sqrt(prior * (1 / (LIVE_SHARE if live else CAM_SHARE) - 1)) / sd["noise"]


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
    """obs: [(spot id, gap, age in days, noise factor, day number)] -> {spot id: correction}.

    Best linear estimate under the priors in SD. With day (a day number) the estimate is for that day: part of every
    miss belongs to the swell of the moment, so a sighting this morning says more about today than about next week.
    """
    if not obs:
        return {}
    sd, reg, bay = SD[kind], {s["id"]: s["region"] for s in spots}, {s["id"]: s.get("bay") or s["id"] for s in spots}

    def cov(a, b):
        own = SPOT_SD.get(reg[a], sd["spot"]) if kind == "height" else sd["spot"]
        same = 1 if a == b else .8 if bay[a] == bay[b] else 0       # Zavial beach and point share one bay
        return sd["all"] ** 2 + (sd["region"] ** 2 if reg[a] == reg[b] else 0) + same * own ** 2

    def now(a, b, da, db):
        if kind != "height" or da is None or db is None:
            return 0
        return SWELL ** 2 * math.exp(-abs(da - db)) * (1 if bay[a] == bay[b] else .6 if reg[a] == reg[b] else .2)

    K = [[cov(a[0], b[0]) + now(a[0], b[0], a[4], b[4]) + ((sd["noise"] * a[3]) ** 2 * 2 ** (a[2] / HALF_LIFE) if i == j else 0) for j, b in enumerate(obs)] for i, a in enumerate(obs)]
    w = solve(K, [o[1] for o in obs])
    out = {}
    for s in spots:
        g = sum((cov(s["id"], o[0]) + now(s["id"], o[0], day, o[4])) * x for o, x in zip(obs, w))
        out[s["id"]] = max(-CAP[kind], min(CAP[kind], g))
    return out


def fitted(seen, base, today):
    """(lasting correction, {day: correction}, {day: share of the uncertainty that is gone}) with the fitted error structure. seen: sightings with _model."""
    reg, near = {s["id"]: s["region"] for s in base["spots"]}, lambda o: max(.05, o["_model"])
    S = []
    for o in seen:
        if o.get("face_m") is None or (o["_model"] or 0) <= .1 or date.fromisoformat(o["date"]) > today:
            continue
        y, sd, ruler_sd, ruler = sizes.reading(o, o["_model"], reg[o["spot"]])
        flat = o["face_m"] < .4 and o["_model"] < .5                    # near flat: ratios say little
        S.append({"spot": o["spot"], "n": date.fromisoformat(o["date"]).toordinal(), "gap": max(-1.2, min(1.2, y - math.log(near(o)))),
                  "sd": sd * math.sqrt(company(o, seen)) * (1.8 if flat else 1), "ruler": ruler, "ruler_sd": ruler_sd, "face": near(o)})
    days = sorted({t[:10] for t in base["times"]})
    light = {d: [i for i, t in enumerate(base["times"]) if t.startswith(d) and 8 <= int(t[11:13]) <= 17] for d in days}
    ids = [s["id"] for s in base["spots"]]
    said = lambda id, d: math.exp(sum(math.log(max(.05, base["hours"][id][i]["raw_face"])) for i in light[d]) / max(1, len(light[d])))
    ask = [(id, date.fromisoformat(d).toordinal(), said(id, d)) for d in days for id in ids]
    far = [(id, today.toordinal() + 60, 1.3) for id in ids]              # when all that is left is what lasts
    got = sizes.update(S, ask + far, base["spots"])
    size = lambda g: math.exp(max(-CAP["height"], min(CAP["height"], g)))
    it = iter(got)
    daily, sure = {d: {} for d in days}, {d: {} for d in days}
    for d in days:
        for id in ids:
            g, v = next(it)
            daily[d][id], sure[d][id] = size(g), v
    return {id: size(next(it)[0]) for id in ids}, daily, sure


SHAPES = ("open", "mixed", "closing")
ALIKE = .2                                   # how alike two waves of one look are when we count close-outs. A guess until there are enough counts
LIPS = ("crumbling", "soft", "throwing", "barrelling")


def shaped(o):
    """A look that says something about the size the banks hold: open, mixed or closing, or counted. Not waves that only dump on the sand."""
    return (o.get("shape") in SHAPES or o.get("waves_seen")) and not o.get("dumps")


def limits(seen, sized, known, centre=None, spread=.25):
    """{spot: factor} on the size at which a beach closes out, from sightings that say open, mixed or closing.

    We start from the guides' limit, +-25%, and weigh every possible limit by how well it explains what was seen. Counted waves say more than a
    word. Waves that only dump on the sand ("dumps") say nothing about the size the banks can hold.
    centre, spread: start from these factors instead, with this spread (log); same_day() uses it for the part of the limit that belongs to one day.
    """
    grid = [math.exp(-.92 + .02 * i) for i in range(91)]           # even steps in per cent, so that no evidence means no change
    out = {}
    days = {t[:10] for t in sized["times"]}
    matched = [o for o in seen if shaped(o) and o["date"] in days]
    for id in {o["spot"] for o in matched}:
        spot, w, c = known[id], [math.exp(-.5 * (math.log(m) / spread) ** 2) for m in grid], (centre or {}).get(id, 1.0)
        if not spot.get("closes"):
            continue
        for o in matched:
            if o["spot"] != id:
                continue
            rows = mean_at(sized["hours"][id], sized["times"], o["date"], o["from"], o["to"])
            face = o["face_m"] if o.get("face_m") is not None else sum(r["face"] for r in rows) / len(rows)
            now = {"face": face, "tide": sum(r["tide"] for r in rows) / len(rows)}
            power = .5 if o.get("source") == "cam" else 1.0            # one picture is one moment
            shut = o.get("waves_closed") or 0
            clear = shut + o["waves_open"] if o.get("waves_open") is not None else o.get("waves_seen") or 0
            if clear:                                              # waves of one look are alike: ten count like three and a half independent ones
                alike = 1 / (1 + (clear - 1) * ALIKE)
                for i, m in enumerate(grid):
                    x = min(.97, max(.03, model.shape(spot, now, c * m)))
                    w[i] *= (x ** shut * (1 - x) ** (clear - shut)) ** alike
                continue
            for i, m in enumerate(grid):
                x = model.shape(spot, now, c * m)
                fits = .05 + .9 * x if o["shape"] == "closing" else .05 + .9 * (1 - x) if o["shape"] == "open" else .1 + .9 * math.exp(-((x - .4) / .25) ** 2)
                w[i] *= fits ** power
        out[id] = c * math.exp(sum(math.log(m) * x for m, x in zip(grid, w)) / sum(w))
    return out


DAY_SD = .15             # spread (log) of the part of a beach's close-out limit that belongs to one day: banks, swell and tide of the moment. A choice
                         # (30 Dec 2026), kept small because the evidence is weak: research/close_outs_2.md, "Seen closing today"


def closed_out(o):
    """The whole beach seen closing: the word, or two thirds of the clear waves counted (research/close_outs_live.md). Mixed is fine."""
    if not shaped(o):
        return False
    shut, open_ = o.get("waves_closed"), o.get("waves_open")
    if shut is not None and open_ is not None and shut + open_ >= 3:
        return shut >= 2 * open_
    return o.get("shape") == "closing"


def same_day(seen, sized, known, closes):
    """{day: {spot: [log shift of the limit, hour, face, tide of the newest look]}} on days when people or running video saw a beach close out.

    One still is one moment (research/close_outs_2.md), so only people and live video start it. Every shaped look of that beach and day counts,
    so an open one later pulls it back. It only lowers the limit; model.today() lets it fade with time, tide and smaller waves."""
    days = {t[:10] for t in sized["times"]}
    out = {}
    for d, id in sorted({(o["date"], o["spot"]) for o in seen if closed_out(o) and (o.get("source") != "cam" or o.get("live")) and o["date"] in days}):
        looks = [o for o in seen if o["date"] == d and o["spot"] == id and shaped(o)]
        got = limits(looks, sized, known, closes, DAY_SD).get(id)
        if not got or got >= closes.get(id, 1.0):
            continue
        last = max(looks, key=lambda o: o["from"])
        rows = mean_at(sized["hours"][id], sized["times"], d, last["from"], last["to"])
        face = last["face_m"] if last.get("face_m") is not None else sum(r["face"] for r in rows) / len(rows)
        at = (int(last["from"][:2]) + int(last["from"][3:5]) / 60 + int(last["to"][:2]) + int(last["to"][3:5]) / 60) / 2
        out.setdefault(d, {})[id] = [round(math.log(got / closes.get(id, 1.0)), 3), round(at, 2), face, round(sum(r["tide"] for r in rows) / len(rows), 2)]
    return out


def mean_at(series, times, day, start, end):
    """Hourly blocks overlapping [start, end), as in build.window. Use the nearest sample for a point check."""
    a, b = (int(t[:2]) + int(t[3:5]) / 60 for t in (start, end))
    # Filter timestamps first so diary fitting evaluates only the overlapping hours.
    overlap = (series[i] for i, t in enumerate(times) if t.startswith(day) and a < b and a - 1 < int(t[11:13]) < b)
    rows = [h for h in overlap if not h.get("gone")]
    if rows:
        return rows
    point = datetime.fromisoformat(f"{day}T{start}")
    nearest = min(range(len(times)), key=lambda i: abs(datetime.fromisoformat(times[i]) - point))
    return [series[nearest]]


def prior_forecast(o, forecasts, *fields):
    """Means from the latest earlier snapshot covering the entire observation."""
    day, start = o["date"], o["from"]
    # Resolve intervals and point checks on a full day before looking at
    # partial archives. A missing hour must not move the observation.
    hours = [f"{day}T{h:02d}:00" for h in range(24)]
    rows = mean_at([{"time": t} for t in hours], hours, day, start, o.get("to") or start)
    want = [r["time"] for r in rows]
    eligible = (f for f in forecasts if f["made"] < f"{day}T{start}" and all(t in f["times"] for t in want))
    best = max(eligible, key=lambda f: f["made"], default=None)
    if not best:
        return None
    indices = [best["times"].index(t) for t in want]
    means = []
    for field in fields:
        values = best.get(field, {}).get(o["spot"])
        if not values or any(i >= len(values) or values[i] is None for i in indices):
            return None
        means.append(sum(values[i] for i in indices) / len(indices))
    return means


def entry(o):
    """What the page and the journal show for one diary entry."""
    said = o.get("predicted_m") if o.get("predicted_m") is not None else o["_model"]
    keep = ("date", "from", "to", "spot", "face_m", "approx", "surfed", "source", "shape", "lip", "set_gap_min", "set_waves", "small_m", "crowd", "wave_s", "live", "waves_seen", "waves_closed", "waves_open", "dumps", "reader", "short", "notes", "by")
    return {k: o.get(k) for k in keep} | {"ratings": ratings(o), "said": None if said is None else round(said, 2), "blind": o.get("predicted_m") is not None}


def watched(log, today):
    """{beach: what the newest look at running video showed, today only}, for the page."""
    out = {}
    for o in sorted(log, key=lambda o: (o["date"], o["from"])):
        if o.get("live") and o["date"] == today.isoformat():
            got = {"date": o["date"], "time": o["to"], "face_m": o["face_m"], "period_s": o.get("wave_s"), "people": o.get("crowd")}
            out[o["spot"]] = {k: v for k, v in got.items() if v is not None}
    return out


SHARED, OWN, NEXT_DAY = .027, .065, .4      # variance of the miss all beaches share on one day; of the rest plus reading one picture; what is left of it a day later


def shared_day(seen, height):
    """{day: log factor for every beach} on days when at least three beaches were seen, by people, on video or on the webcams.

    On some days the whole coast is bigger or smaller than forecast. 222 webcam readings on 71 days: 44% of the model's variance is shared like
    this. With three other beaches seen earlier the same day the typical miss fell from 28 to 21%, but the interval just touches zero
    (research/morning_check.md). Two days later nothing is left.
    """
    days = {}
    for o in seen:
        if o.get("face_m") is not None and (o["_model"] or 0) > .5:
            days.setdefault(o["date"], {}).setdefault(o["spot"], []).append(math.log(max(.3, o["face_m"]) / (o["_model"] * height.get(o["spot"], 1.0))))
    out = {}
    for d, spots in days.items():
        n = len(spots)
        if n >= 3:
            out[d] = max(-.35, min(.35, n * SHARED / (n * SHARED + OWN) * sum(sum(v) / len(v) for v in spots.values()) / n))
    return out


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

    A beach seen that day keeps its own reading: the other beaches may pull it towards what was seen there, never past it or against it.
    On 30 Dec 2026 0.3 m at Luz and 0.5 at Rocha took Amado from 2.0 to 1.8 m, while Amado itself was read at 2.2 on live video."""
    if own is None:
        return e
    left, other = own[0] - now, own[1]
    return max(min(0.0, left), min(max(0.0, left), other))


def corrections(raw, today=None):
    """Two passes: size first, then quality judged at the corrected size. Returns what model.run() takes, plus the log."""
    today = today or date.today()
    base = model.run(raw, lazy=True)
    known = {s["id"]: s for s in base["spots"]}
    seen = [o for o in entries() if o["spot"] in known]
    age = lambda o: max(0, (today - date.fromisoformat(o["date"])).days)
    covered = {t[:10] for t in base["times"]}
    H, looks = [], []
    for o in seen:
        if o["date"] in covered:
            rows = mean_at(base["hours"][o["spot"]], base["times"], o["date"], o["from"], o["to"])
            o["_model"] = None if rows[0]["gone"] else sum(r["raw_face"] for r in rows) / len(rows)
        else:                                                    # older than the loaded weather: what the model said back then
            o["_model"] = o.get("model_m")
        if o.get("face_m") is not None and (o["_model"] or 0) > .1:
            H.append((o["spot"], max(-1.2, min(1.2, math.log(max(.1, o["face_m"]) / o["_model"]))), age(o),
                      math.sqrt(company(o, seen)) * (1 if min(o["face_m"], o["_model"]) > .4 else 1.8) * (cam_noise(known[o["spot"]], live=o.get("live") and o.get("reader") == "blind") if o.get("source") == "cam" else 1.6 if o.get("approx") else 1),
                      date.fromisoformat(o["date"]).toordinal()))   # near flat or not measured: ratios say less
            looks.append(o)
    sure = {}
    def size(day=None):
        away = lambda h: None if day is None else day - h[4]
        obs = [(*h[:3], h[3] * carried(o, seen, known[h[0]], away(h)), h[4]) for h, o in zip(H, looks)]
        return {k: math.exp(v) for k, v in posterior(obs, base["spots"], "height", day).items()}

    height = size()
    daily = {d: size(date.fromisoformat(d).toordinal()) for d in sorted({t[:10] for t in base["times"]})} if H else {}
    today_ = {} if sizes.ON else shared_day(seen, height)        # the fitted structure has its own share for a day the whole coast is off
    own = {} if sizes.ON else own_day(seen, height)
    for d in daily:
        for back, keep in ((0, 1.0), (1, NEXT_DAY)):
            on = (date.fromisoformat(d) - timedelta(days=back)).isoformat()
            e = today_.get(on)
            if e:
                daily[d] = {s: daily[d].get(s, 1.0) * math.exp(keep * coast(e, own.get(on, {}).get(s), math.log(daily[d].get(s, 1.0) / height.get(s, 1.0)))) for s in known}
                break
    if sizes.ON:
        height, daily, sure = fitted(seen, base, today) if H else ({}, {}, {})
    sized = model.run(raw, {"height": height, "daily": daily, "quality": {}}, lazy=True) if height else base
    closes = limits(seen, sized, known)
    shut = same_day(seen, sized, known, closes)                     # seen closing today: lower for the rest of the day, fading
    if closes:
        sized = model.run(raw, {"height": height, "daily": daily, "quality": {}, "closes": closes, "closes_day": shut}, lazy=True)
    Q, log = {}, []
    for o in seen:
        if o["date"] not in covered:
            log.append(entry(o))
            continue
        rows = mean_at(sized["hours"][o["spot"]], sized["times"], o["date"], o["from"], o["to"])
        for lv, stars in (ratings(o) if not rows[0]["gone"] else {}).items():      # no forecast for that hour: nothing to compare the stars with
            said = sum(r["fit"][lv] for r in rows) / len(rows)
            gap = 0 if said < 2 and stars <= 1.5 else (stars - .5) * 2 - said       # both say no: nothing to learn
            Q.setdefault(lv, []).append((o["spot"], gap, age(o), cam_noise(known[o["spot"]], "quality") if o.get("source") == "cam" else 1, None))
        log.append(entry(o))
    # judged separately: what we saw ourselves, and what we read off the webcams
    miss = lambda p: round(sum(abs(o["face_m"] - o["said"]) for o in p) / len(p), 2) if p else None
    sized_ = [o for o in log if o["face_m"] is not None and o["said"] is not None]
    ours, cams = [o for o in sized_ if o["source"] != "cam"], [o for o in sized_ if o["source"] == "cam"]
    blind = [o for o in ours if o["blind"]]
    return {"closes": closes, "closes_day": shut, "height": height, "daily": daily, "sure": sure, "quality": {lv: posterior(q, base["spots"], "quality") for lv, q in Q.items()}, "log": log,
            "score": {"checks": len(ours), "miss": miss(ours), "blind": len(blind), "blind_miss": miss(blind),
                      "cams": sum(o["source"] == "cam" for o in log), "cam_sized": len(cams), "cam_miss": miss(cams)}}
