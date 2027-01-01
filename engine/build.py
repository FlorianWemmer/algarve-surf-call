"""Model output -> the day's picks, the words, and one self-contained page (web/index.html)."""
import functools, gzip, hashlib, json, math, re, statistics as st
from datetime import date, datetime, timedelta
from pathlib import Path

import beachmap, character, crowd, currents, gate, journal, learn, model, paddle, recommend, session, sets, share, sizes, terrain, tide, trip, two_sizes
from basemap import project
from geometry import xy

ROOT = Path(__file__).resolve().parent.parent
LEARNING = ("beginner", "intermediate")       # an official orange warning for waves closes the sea for them
MIN_SCORE = {"beginner": 3.5, "intermediate": 3.5, "advanced": 3.0, "expert": 3.0}      # below this we say so instead of picking
# Beaches are ranked by their score alone: no drive time, no sticking to an earlier call. The call, the plan and the page name the same beach (Florian, 30 Dec 2026: "We are NOT a route planner").

BODY = [(.25, "flat"), (.5, "ankle to knee"), (.75, "knee to waist"), (1.0, "waist to chest"), (1.3, "chest high"),
        (1.6, "shoulder to head high"), (2.0, "head high plus"), (2.5, "overhead"), (3.2, "well overhead"), (99, "double overhead or more")]
COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]


def temperature(value):
    return round(value) if value is not None else None


def min_or_none(values):
    return min((x for x in values if x is not None), default=None)


def tidal(ev):
    """[metres between high and low, word]. The average here is 2 m; springs run 3 m and more, so the good hours are shorter and the water moves further."""
    hi, lo = [z for _, z, k in ev if k == "high"], [z for _, z, k in ev if k == "low"]
    if not hi or not lo:
        return None
    r = max(hi) - min(lo)
    return [round(r, 1), "spring" if r >= 2.6 else "neap" if r <= 1.5 else "average"]


def body(m):
    return next(w for top, w in BODY if m < top)


RHYTHM = ("steady", "clear sets", "long lulls")


def compass(d):
    return COMPASS[round(d / 45) % 8]


def hhmm(x):
    x = max(0, x) % 24
    h, m = int(x), int(round(x % 1 * 60 / 5) * 5)
    return f"{(h + (m == 60)) % 24:02d}:{m % 60:02d}"


def available(row, level):
    """A closed or missing hour breaks a session even when its neighbours score well."""
    return not row["gone"] and level not in row.get("closed", ()) and row["storm"] < session.STORMY


def shut(warn, region, at):
    """2: closed for beginners this hour, 3: for everybody. Orange waves, and any red warning for waves, wind or thunder; the west coast also follows Beja."""
    level = lambda kind: max(session.warned(warn, kind, at, at + timedelta(hours=1), area) for area in (("FAR", "BJA") if region == "west" else ("FAR",)))
    waves = level("waves")
    return 3 if 3 in (waves, level("wind"), level("thunder")) else waves


def window(rows, level, pull=True):
    """The best two hours, stretched for as long as it stays nearly as good (five hours at most). None when there are no two hours in a row.

    rows: [(hour, model row)] in daylight. Hours with missing wind or waves are gaps: a window never touches or crosses one.
    Nor, for beginners, an hour with a strong current. Its score stays as it is. pull=False asks what there would be without that rule.
    """
    fit = [r["fit"][level] for _, r in rows]
    good = [available(r, level) and not (pull and level == "beginner" and recommend.pulls(r)) for _, r in rows]
    joined = [good[i] and good[i + 1] and rows[i + 1][0] == rows[i][0] + 1 for i in range(len(rows) - 1)]
    if not any(joined):
        return None
    a = max((i for i, ok in enumerate(joined) if ok), key=lambda i: fit[i] + fit[i + 1])
    b, core = a + 2, (fit[a] + fit[a + 1]) / 2
    while b - a < 5:
        left, right = fit[a - 1] if a and joined[a - 1] else -1, fit[b] if b < len(fit) and joined[b - 1] else -1
        if max(left, right) < .86 * core:
            break
        a, b = (a - 1, b) if left > right else (a, b + 1)
    part = rows[a:b]
    return {"from": part[0][0], "to": part[-1][0] + 1, "score": recommend.one(sum(fit[a:b]) / len(part)),
            "face": sum(r["face"] for _, r in part) / len(part), "rows": part}


def words(spot, w, rows, level):
    """Two short sentences: what the wave looks like, then what decides the timing."""
    r = [x for _, x in w["rows"]]
    ws = sum(x["ws"] for x in r) / len(r)
    wind = sum(x["wind"] for x in r) / len(r)
    sector = max((x["sector"] for x in r), key=[x["sector"] for x in r].count)                       # a tie goes to the earlier hour
    lee = sum(x["lee"] for x in r) * 2 > len(r)
    per = sum(x["period"] for x in r) / len(r)
    came = compass(math.degrees(math.atan2(sum(math.sin(math.radians(x["wdir"])) for x in r), sum(math.cos(math.radians(x["wdir"])) for x in r))) % 360)
    face = gate.surface(ws)
    force = "hardly any" if wind < 6 else "light" if wind < 14 else "moderate" if wind < 24 else "strong"
    air = "hardly any wind" if wind < 6 else f"sheltered from the {came} wind" if lee else f"{force} {came} {sector if sector != 'cross' else 'cross-wind'}"
    size = body(w["face"])
    shape = model.shape_word(sum(x["shape"] for x in r) / len(r))          # said only when it is a warning: "peaks" is too often wrong (engine/shape_check.py)
    line = {"some close-outs": ", some close-outs", "closing out": ", closing out"}.get(shape, "")
    first, last = r[0], r[-1]
    move = "rising" if sum(x["trend"] for x in r) > 0 else "dropping"
    at = sum(x["tide"] for x in r) / len(r)
    where = "low" if at < .25 else "high" if at > .75 else "mid"
    turn = next((h for (h, x), (_, y) in zip(w["rows"], w["rows"][1:]) if x["trend"] != y["trend"]), None)      # the tide turns inside the window
    tide_ = f"{where.capitalize()} tide, {move}" if turn is None else f"{'Low' if first['trend'] < 0 else 'High'} tide around {turn + 1:02d}:00"
    after = [x for h, x in rows if h >= w["to"]]
    before = [x for h, x in rows if h < w["from"]]
    here = sum(x["fit"][level] for x in r) / len(r)
    tail = ""
    edge = lambda x: x["shape"] - sum(y["shape"] for y in r) / len(r) > .1 and x["shape"] > .3                # closes out more just outside the window
    if after and edge(after[min(1, len(after) - 1)]):
        tail = f" Close-outs likelier after {w['to']:02d}:00."
    elif before and edge(before[-1]):
        tail = f" Close-outs likelier before {w['from']:02d}:00."
    elif after and after[0]["fit"][level] < here - 1.2:
        nxt = after[min(1, len(after) - 1)]
        if nxt["ws"] < last["ws"] - .12:
            tail = f" Too windy after {w['to']:02d}:00."
        elif abs(nxt["tide"] - last["tide"]) > .12:
            tail = f" Too {'full' if last['trend'] > 0 else 'low'} after {w['to']:02d}:00."
    elif before and before[-1]["fit"][level] < here - 1.2:
        tail = f" Too {'windy' if before[-1]['ws'] < first['ws'] - .12 else 'low' if first['trend'] > 0 else 'full'} before {w['from']:02d}:00."
    feel = character.describe(spot, w["face"], per, at, sum(x["shape"] for x in r) / len(r))["phrase"]
    bounce = [x["backwash"] for x in r if x["backwash"] is not None]
    if bounce and sum(bounce) / len(bounce) >= .5 and terrain.BEACH[spot["id"]]["backwash"]["reaches_lineup"]:
        feel = f"{feel}, backwash" if feel else "backwash"
    feel = f" {feel[0].upper()}{feel[1:]}." if feel and level != "beginner" else ""
    return f"{size[0].upper()}{size[1:]}, {face}{line}, {air}.{feel} {tide_}.{tail}"


def why_not(day_rows, level, spots):
    """One line when nothing suits a level."""
    rows = [r for v in day_rows.values() for _, r in v]
    if any(r.get("closed") and level in r["closed"] for r in rows):
        return {"beginner": "Official warning for dangerous waves: not a day to learn.", "intermediate": "Official warning for dangerous waves: not a day for your level."}.get(level, "Official warning for dangerous waves: nobody goes in.")
    if rows and sum(r["storm"] >= session.STORMY for r in rows) * 2 > len(rows):
        return "Thunderstorms most of the day."
    ok = [s for s in spots if s["quality"][level]]
    gone = [r["gone"] for s in ok for _, r in day_rows[s["id"]]]
    if sum(map(bool, gone)) * 2 > len(gone):
        return f"No forecast: the {' and '.join(dict.fromkeys(x for g in gone for x in g))} data are missing."
    faces = [sum(r["face"] for _, r in day_rows[s["id"]]) / max(1, len(day_rows[s["id"]])) for s in ok]
    winds = [max(r["ws"] for _, r in day_rows[s["id"]]) for s in ok if day_rows[s["id"]]]
    if not faces:
        return "No daylight left."
    if level == "beginner":
        if any(w and w["score"] >= MIN_SCORE[level] for w in (window(day_rows[s["id"]], level, pull=False) for s in ok)):
            return "The current is too strong for beginners."
        return "Too big or rough everywhere for beginners." if min(faces) > 1.0 else "Too windy or too small to learn on."
    if max(faces) < .8:
        return "Too small everywhere."
    if level == "intermediate" and min(faces) > 1.6:
        return "Too big everywhere for intermediates."
    shut = [st.mean(r["shape"] for _, r in day_rows[s["id"]]) for s in ok if day_rows[s["id"]]]
    if sum(x > .85 for x in shut) > len(shut) / 2:
        return "Too big for the sandbanks: most waves break all at once."
    return "Too much wind everywhere." if winds and max(winds) < .45 else "Wave size, wind and tide never fit together."


def half(spots, rows, level, doubt, lo, hi):
    """Best three options in one half of the day, by score: [[spot, from, to, score, face, words], ...]. doubt only breaks ties."""
    out = []
    for s in spots:
        part = [r for r in rows[s["id"]] if lo <= r[0] < hi]
        w = window(part, level) if s["quality"][level] else None
        if w and w["score"] >= MIN_SCORE[level]:
            out.append(((w["score"], -doubt[s["id"]]), [s["id"], w["from"], w["to"], w["score"], round(w["face"], 2), words(s, w, rows[s["id"]], level)]))
    return [x for _, x in sorted(out, key=lambda p: p[0], reverse=True)[:3]]


def plan_b(spots, rows, level, first, w, unseen):
    """The best other beach when the first choice turns out bad: the best score in what is left of the day, an hour after the first window starts
    (to look, decide and change). No drive time: where to go is ours, how to get there is yours (Florian, 30 Dec 2026)."""
    found = []
    for s in spots:
        if s["id"] == first["id"] or not s["quality"][level]:
            continue
        start = w["from"] + 1
        x = window([r for r in rows[s["id"]] if r[0] >= start], level)
        if x and x["score"] >= MIN_SCORE[level]:
            found.append((x["score"], -unseen[s["id"]], s["id"], x["from"], x["to"]))
    if not found:
        return None
    score, _, id, a, b = max(found)
    return {"spot": id, "from": a, "to": b, "score": score}


def together(R, day):
    """One area for the levels of the trip, by the same rules as the planner on the page. None when one of them has to stay out."""
    group = trip.levels()
    t = R.together([{"level": lv} for lv in group], day) if len(group) > 1 else None
    return {"area": t["area"], "from": t["from"], "to": t["to"], "until": t["until"], "who": {lv: x["spot"] for lv, x in zip(group, t["people"])}} if t and all(x["spot"] for x in t["people"]) else None


def incoming_energy(r):
    """The kJ surfers know: energy of one wave per metre of crest, for the waves that break here, to two digits.

    Density (rho g H² / 8) times length of a wave in deep water (g T² / 2 pi), so size and period both count twice. The big surf
    sites use the same: 2.5 m at 14 s is 2400 kJ (Surf-Forecast: 2450), 1 m at 8 s is 125. Several swells add up.
    What we saw at a beach corrects the wave size (its factor, the sightings, the tide). The same correction belongs into the energy, turned
    round through the breaker formula (size = flux ** 0.4): else Zavial had 1.9 m with 80 kJ beside Amado's 2.0 m with 590."""
    if "wave" in r["gone"]:
        return None
    kj = 1.025 * 9.81 ** 2 / (16 * math.pi) * sum((h * t) ** 2 for h, t, _ in r["parts"])
    raw = model.breaking(r["parts"])
    kj *= (r["face"] / raw) ** 2.5 if raw else 0
    return int(float(f"{kj:.2g}")) if kj >= 1 else 0


def cell(r):
    """One beach and hour for the page: [set waves m, wind, gusts, from, sector, period, rating of beginner, advanced, expert, chance of close-outs, rating of intermediate]
    The newest level stands last, so that every other number keeps its place (recommend.LEVEL)."""
    return [None if "wave" in r["gone"] else round(r["face"], 2), *([None] * 3 if "wind" in r["gone"] else [round(r["wind"]), round(r["gust"]), round(r["wdir"])]), {"onshore": "n", "cross": "c", "offshore": "x"}[r["sector"]], round(r["period"], 1),
            *(r["fit"][lv] for lv in ("beginner", "advanced", "expert")), round(r["shape"], 2), r["fit"]["intermediate"]]


def forecast_lead(raw, day, today):
    """Use the oldest wave or wind feed for both daily confidence and session odds."""
    stale = raw.get("stale") or {}
    born = min(date.fromisoformat((stale.get(name) or raw["fetched"])[:10]) for name in ("waves", "wind"))
    noon = round(model.days_ahead(raw, f"{day}T12:00")) if day >= today else 0
    return max((day - born).days, noon)


def confidence(lead, spread):
    """high: measured height off Sines within 12% of ours on 8 days in 10. medium: 16%. low: 23%. The wind call fades at the same pace."""
    together = spread <= model.APART
    if lead <= 3 and together:
        return "high"
    return "medium" if lead <= 3 or lead <= 5 and together else "low"


def snapshot(out, now):
    """What we forecast at this moment for the next three days, so a sighting can be compared with what we really said."""
    days = [(now.date() + timedelta(days=n)).isoformat() for n in range(3)]
    at = [i for i, t in enumerate(out["times"]) if t[:10] in days and 6 <= int(t[11:13]) <= 21]
    f = ROOT / "shared/forecasts" / f"{now:%Y-%m-%dT%H%M}_{share.slug(share.me())}.json"
    f.parent.mkdir(parents=True, exist_ok=True)
    # A retry in the same minute shares this name. The trial is throttled,
    # so replacing the file would discard the only paired forecast.
    if f.exists() and "new" in json.loads(f.read_text(encoding="utf-8")):
        return
    f.write_text(json.dumps({"made": now.isoformat(timespec="minutes"), **two_sizes.second(now, [out["times"][i] for i in at]), "times": [out["times"][i] for i in at],
                             "faces": two_sizes.at_hours(out, at)}, separators=(",", ":")) + "\n", encoding="utf-8")


def main(now=None, keep=False, raw=None, write=True):
    """write=False: only the page data, nothing saved and nothing remembered (the tests replay a stored run this way)."""
    now = now or trip.now()
    raw = raw or model.load()
    corr = learn.corrections(raw, now.date())
    out = model.run(raw, corr)
    if keep:
        snapshot(out, now)
    times, spots = out["times"], out["spots"]
    warn = session.warnings(now)
    for i, t in enumerate(times):                               # official warnings outrank our own numbers: orange waves close the sea for beginners and intermediates, any red one for everybody. West coast beaches also follow Beja
        at = datetime.fromisoformat(t)
        for s in spots:
            red = shut(warn, s["region"], at)
            if red >= 2:
                r = out["hours"][s["id"]][i]
                r["closed"] = model.LEVELS if red == 3 else LEARNING
                r["fit"] = {lv: 0.0 if lv in r["closed"] else x for lv, x in r["fit"].items()}
    # A sheltered beach none of us has looked at yet has the least certain sizes: between equal scores the other one comes first.
    seen = {o["spot"] for o in corr["log"]}
    unseen = {s["id"]: 1.0 if s["region"] != "west" and s["id"] not in seen else 0 for s in spots}
    looks = {s["id"]: len({(o["date"], o["from"]) for o in corr["log"] if o["spot"] == s["id"] and o["source"] != "cam" and o["face_m"] is not None}) for s in spots}
    known = lambda s, lv: {"bias": corr["quality"].get(lv, {}).get(s["id"], 0), "hold": corr.get("closes", {}).get(s["id"], 1.0)}
    by_id = {s["id"]: s for s in spots}
    idx = {t: i for i, t in enumerate(times)}
    z = out["sea"]
    sun = raw["sun"]
    hour_of = lambda t: datetime.fromisoformat(t).hour
    HOURS = list(range(min([7] + [hour_of(t) for t in sun["sunrise"]]), max([18] + [hour_of(t) for t in sun["sunset"]]) + 1))   # longer days in summer
    know = crowd.learned()
    @functools.lru_cache(maxsize=None)
    def people(s, day, h):                                      # [surfers at the whole beach, low, high, 0 quiet / 1 some / 2 busy]
        now_ = {k: v[idx[f"{day}T{h:02d}:00"]] for k, v in out["hours"].items()}
        if now_[s]["gone"]:
            return None
        c = crowd.crowd(s, day, h, now_, know)
        return [c["n"], c["low"], c["high"], crowd.WORDS.index(c["word"])]
    def feel(s, r):                                             # [chance that the lip throws, 0 soft / 1 solid / 2 punchy / 3 heavy, 0 long walls / 1 short shoulders / 2 close-out or null, 1 = one wall at low tide, backwash in the line-up 0 to 1]
        if r["gone"]:
            return None
        x = character.describe(s, r["face"], r["period"], r["tide"], r["shape"])
        b = r["backwash"] if terrain.BEACH.get(s["id"], {}).get("backwash", {}).get("reaches_lineup") else 0
        return [x["throws"], character.POWERS.index(x["power"]), character.WALLS.index(x["open_face"]) if x["open_face"] else None, int(x["wall"]), b]
    def rhythm(r, scene=False):                                 # [minutes between main sets, 8 of 10 waits from, to, waves per set, m of the smaller waves, s between them, biggest in an hour, word]
        if r["gone"]:
            return None
        x = sets.rhythm(r["parts"], r["face"])
        if x["word"] == "flat" or not x["set_every"]:
            return None
        n = lambda v, d: None if v is None else round(v, d)
        timing = [n(x["set_every"], 1), n(x["set_every_range"][0], 1), n(x["set_every_range"][1], 1), n(x["set_waves"], 1), n(x["small_face"], 1)]
        return timing if scene else timing + [n(x["small_every"], 0), n(x["biggest"], 1), RHYTHM.index(x["word"])]
    def in_short(s, day, h):                                    # paddling, duck dives, waves per person, sun: see session.brief()
        i = idx[f"{day}T{h:02d}:00"]
        sky = session.codes(raw["wind"][s["wind"]], i)
        return session.brief(s, trip.main_level(), out["hours"][s["id"]][i], datetime.fromisoformat(times[i]), sky[0] if sky else None, people(s["id"], day, h) or [4, 1, 10], crowd.SPOTS[s["id"]][1])
    def flow(r):                                                # [m/s along the beach, + to the right seen from the sand; m/s out to sea; 0 weak / 1 noticeable / 2 strong / 3 dangerous; where it goes out]
        c = r["current"]
        return None if r["gone"] else [c["along"], c["out"], currents.WORDS.index(c["word"]), c["where"]]
    def way_out(s, key, level, w):
        h = session_hour(w)
        i = idx[f"{key}T{h:02d}:00"]
        r, o = out["hours"][s["id"]][i], out["offshore"]["W3" if s["region"] == "west" else "SW"][i]
        if not available(r, level):
            return None
        x = paddle.route(s["id"], r, times[i], out["sea"][i], o["dir"], limits=s["max_face"])
        if x and not available(r, "beginner"):
            x["beginner"] = {"text": "", "stay": None}
        return x and {"h": h, "ok": x["ok"], "sure": x["confidence"], "text": x["text"], "current": r["current"]["say"], "beginner": x["beginner"]["text"], "stay": x["beginner"]["stay"],
                      **({k: x[k] for k in ("line", "exit", "exit_text", "why", "warn", "levels", "type", "seen_on", "metres")} if x["ok"] else {})}
    # The same for every hour of light, for the map of a beach: what repeats is kept once in `phrases`, a cell is [its number, how sure, line, exit, metres, place to stand, number of the current's sentence]
    phrases = {}
    once = lambda x: phrases.setdefault(json.dumps(x, ensure_ascii=False, separators=(",", ":")), len(phrases))
    def ways(s, key, h):
        x = way_out(s, key, "expert", (h, h + 1))
        if not x:
            return None
        return [once({k: x[k] for k in ("ok", "text", "beginner", "exit_text", "why", "warn", "levels", "type", "seen_on") if k in x}), x["sure"], x.get("line"), x.get("exit"), x.get("metres"), x["stay"], once(x["current"])]
    dates = sorted({t[:10] for t in times})
    first, last = date.fromisoformat(dates[1]), date.fromisoformat(dates[-1])         # the first day is only run-up
    fitted = recommend.Recommend({"people": recommend.constants(spots, corr, unseen, MIN_SCORE), "spots": spots, "hours": HOURS, "levels": trip.levels(), "built": now.isoformat(timespec="minutes")})
    days, d = [], first
    while d <= last:
        key = d.isoformat()
        rise, set_ = (datetime.fromisoformat(raw["sun"][k][raw["sun"]["time"].index(key)]) for k in ("sunrise", "sunset"))
        light = [h for h in HOURS if h + .75 >= rise.hour + rise.minute / 60 and h + .5 <= set_.hour + set_.minute / 60 + 1 / 6]      # half an hour of it must be light enough, ten minutes after sunset included
        left = [h for h in light if h >= now.hour] if d == now.date() else light
        open_ = left if len(left) >= 2 else light                   # day over: keep showing what it was
        rows = {s["id"]: [(h, out["hours"][s["id"]][idx[f"{key}T{h:02d}:00"]]) for h in open_] for s in spots}
        full = {s["id"]: [(h, out["hours"][s["id"]][idx[f"{key}T{h:02d}:00"]]) for h in light] for s in spots}
        best = {lv: {} for lv in model.LEVELS}
        sunlight = session.light(key)
        lead = forecast_lead(raw, d, now.date())
        picks, zero = {}, idx[f"{key}T00:00"]
        soon = 0 <= (d - now.date()).days < 7                       # the days with a crowd forecast
        for lv in model.LEVELS:
            cand, wins, few = [], {}, dict.fromkeys(unseen, 0.0)
            for s in spots:
                w = window(rows[s["id"]] or full[s["id"]], lv)      # the whole day only once it is over: never hours that have passed
                if w:
                    best[lv][s["id"]] = [w["from"], w["to"], w["score"], round(w["face"], 2), words(s, w, rows[s["id"]] or full[s["id"]], lv)]
                    if rows[s["id"]] and s["quality"][lv]:
                        wins[s["id"]] = w
                        h, r = w["rows"][len(w["rows"]) // 2]
                        n = people(s["id"], key, h) if soon and w["score"] >= MIN_SCORE[lv] else None
                        if n:                                   # a full line-up costs waves, so it costs points in the ranking
                            few[s["id"]] = session.crowd_cost(session.waves(s, lv, r, n[:3], crowd.SPOTS[s["id"]][1])[0], lv)
                        cand.append((w["score"], -few[s["id"]] - unseen[s["id"]], s["id"]))      # score first, as on the page; a full line-up or an unseen beach only breaks ties
            risky = {id: any(r["current"]["word"] == "dangerous" for _, r in w["rows"]) for id, w in wins.items()}
            cand.sort(key=lambda c: (not risky[c[2]], c[0], c[1]), reverse=True)     # a dangerous current comes last, as on the page ("Dangerous current" under the list)
            good = [c for c in cand if c[0] >= MIN_SCORE[lv]]
            doubt = {id: few[id] + unseen[id] for id in unseen}
            picks[lv] = {"spots": [c[2] for c in good[:3]]} if good else {"spots": [], "why": why_not({s["id"]: rows[s["id"]] or full[s["id"]] for s in spots}, lv, spots)}
            sure = lambda id, a, b: model.honest(model.odds(by_id[id], lv, out["hours"][id], zero + a, zero + b, lead, looks[id], **known(by_id[id], lv)))
            if good:                                                    # new for the page: how sure, when to turn round, and where to go then
                top, w = by_id[good[0][2]], wins[good[0][2]]
                picks[lv]["odds"] = {c[2]: sure(c[2], wins[c[2]]["from"], wins[c[2]]["to"]) for c in good[:3]}
                picks[lv]["works"] = model.works(top, lv, out["hours"][top["id"]], zero + w["from"], zero + w["to"], **known(top, lv))
                picks[lv]["plan_b"] = b = plan_b(spots, rows, lv, top, w, unseen)
                if b:
                    b["odds"] = sure(b["spot"], b["from"], b["to"])
                picks[lv]["plan"] = {}
                for n, c in enumerate(good[:3]):                    # what the session itself will be like
                    q, x = by_id[c[2]], wins[c[2]]
                    pl = session.plan(q, lv, x["rows"], (raw["wind"][q["wind"]], zero), key, lambda h, id=c[2]: people(id, key, h) if soon else None, crowd.SPOTS[c[2]][1], model.breaking, warn)
                    dusk = f"{sunlight['out_by']:%H:%M}"
                    pl["until"] = session.ends(x["to"], dusk)
                    if b and not n:
                        b["until"] = session.ends(b["to"], dusk)
                    c_ = [p for p in (people(c[2], key, h) for h, _ in x["rows"]) if p] if soon else []
                    size_ = model.works(q, lv, out["hours"][c[2]], zero + x["from"], zero + x["to"], **known(q, lv)) if n else picks[lv]["works"]
                    other = f"{by_id[b['spot']]['name']} {b['from']:02d}:00 to {session.ends(b['to'], dusk)}" if b and not n else ""
                    pl["lines"] = session.lines(q["name"], x["from"], pl["until"], x["score"], x["face"], [st.mean(r_[k] for _, r_ in x["rows"]) for k in ("lo", "hi")], best[lv][c[2]][4],
                                                pl, (crowd.WORDS[max(p[3] for p in c_)], round(sum(p[0] for p in c_) / len(c_))) if c_ else None, picks[lv]["odds"][c[2]], size_, other)
                    picks[lv]["plan"][c[2]] = pl
                if gate.ON and 0 <= (d - now.date()).days < gate.DAYS:   # what to check from the sand, and where to go when it fails (engine/gate.py; SURF_GATE=0 turns it off)
                    picks[lv]["gate"] = gate.pick(top, lv, out["hours"][top["id"]], zero + w["from"], zero + w["to"], w["score"], b, b and b["until"], {k: v["name"] for k, v in by_id.items()}, **known(top, lv))
            am, pm = half(spots, rows, lv, doubt, 0, 13), half(spots, rows, lv, doubt, 12, 24)
            if am and pm and am[0][0] == pm[0][0] and len(pm if am[0][3] >= pm[0][3] else am) > 1:
                weaker = pm if am[0][3] >= pm[0][3] else am             # same spot wins twice: offer something else for the other half
                weaker[0], weaker[1] = weaker[1], weaker[0]
            picks[lv]["half"] = {"Morning": am, "Afternoon": pm}
        mid = idx[f"{key}T12:00"]
        o = out["offshore"]["W3"]
        ev = [[hhmm(e[0] % 24), round(tide.table(e[1]), 1), e[2]] for e in out["tides"] if times[0] and int(e[0] // 24) == (d - date.fromisoformat(times[0][:10])).days]
        days.append({
            "d": key, "sun": [rise.strftime("%H:%M"), set_.strftime("%H:%M")], "light": light, "tides": ev,
            "sea": [round(z[idx[f"{key}T{h:02d}:00"]], 2) for h in HOURS],
            "swell": [[None if o[idx[f"{key}T{h:02d}:00"]][k] is None else round(o[idx[f"{key}T{h:02d}:00"]][k], 1) for k in ("hs", "tp", "dir")] for h in HOURS],
            "water": next((round(x) for x in reversed(raw["sea"]["sagres"]["sea_surface_temperature"][:mid + 1]) if x is not None), None),      # beyond the feed: the last value
            "air": [None if x is None else round(x) for x in (raw["wind"]["sagres"]["temperature_2m_best_match"][idx[f"{key}T{h:02d}:00"]] for h in HOURS)],
            "rain": round(sum(raw["wind"]["sagres"]["precipitation_best_match"][idx[f"{key}T{h:02d}:00"]] or 0 for h in light), 1),
            "conf": "low" if any(r["gone"] for part in rows.values() for _, r in part) else confidence(lead, o[mid]["spread"]), "spread": round(o[mid]["spread"], 2), "within": round(model.size_range(lead, o[mid]["spread"]) or 0, 2) or None,
            "surf_light": [f"{sunlight[k]:%H:%M}" for k in ("first", "out_by", "dusk")], "warnings": None if warn is None or f"{key}T12:00" > (warn["until"] or "") else [w for w in warn["list"] if w["from"][:10] <= key and w["to"] > f"{key}T00:00"],
            "wear": session.wear(next((x for x in reversed(raw["sea"]["sagres"]["sea_surface_temperature"][:mid + 1]) if x is not None), None), *(min_or_none(raw["wind"]["sagres"]["temperature_2m_best_match"][mid - 3:mid + 5]), st.mean(r["wind"] for _, r in full["tonel"]))),
            "tide_range": tidal(ev), "rain72": round(session.rain(raw["wind"]["sagres"], mid), 1), "load": session.load(corr["log"], d) if d <= now.date() + timedelta(days=1) else None,
            "picks": picks, "best": best, "crowd": {s["id"]: [people(s["id"], key, h) for h in HOURS] for s in spots} if 0 <= (d - now.date()).days < 7 else None,
            "session": {s["id"]: [in_short(s, key, h) for h in HOURS] for s in spots} if soon else None,
            "current": {s["id"]: [flow(out["hours"][s["id"]][idx[f"{key}T{h:02d}:00"]]) for h in HOURS] for s in spots} if soon else None,
            "feel": {s["id"]: [feel(s, out["hours"][s["id"]][idx[f"{key}T{h:02d}:00"]]) for h in HOURS] for s in spots} if 0 <= (d - now.date()).days < 7 else None,
            "paddle": {lv: {id: way_out(by_id[id], key, lv, w) for id, w in windows.items() if id in paddle.data()}
                       for lv, windows in best.items()} if 0 <= (d - now.date()).days < 4 else None,
            "ways": {s["id"]: [ways(s, key, h) if h in light else None for h in HOURS] for s in spots if s["id"] in paddle.data()} if 0 <= (d - now.date()).days < 4 else None,
            "rhythm": {s["id"]: [rhythm(out["hours"][s["id"]][idx[f"{key}T{h:02d}:00"]]) for h in HOURS] for s in spots} if 0 <= (d - now.date()).days < 7 else None,
            **({"range": {s["id"]: [None if "wave" in x["gone"] else [round(x["lo"], 1), round(x["hi"], 1)] for x in (out["hours"][s["id"]][idx[f"{key}T{h:02d}:00"]] for h in HOURS)] for s in spots}} if sizes.ON else {}),      # 8 days in 10 the main sets lie between these
            "sizeChange": {id: round(100 * (factor - 1)) for id, factor in model.size_factors(corr, key).items()},
            "energy": {s["id"]: [incoming_energy(out["hours"][s["id"]][idx[f"{key}T{h:02d}:00"]]) for h in HOURS] for s in spots},
            "h": {s["id"]: [cell(out["hours"][s["id"]][idx[f"{key}T{h:02d}:00"]]) for h in HOURS] for s in spots},
            "personal": recommend.hourly(spots, out["hours"], [zero + h for h in HOURS], [zero + h for h in light], lambda s, i: people(s, key, i - zero) if soon else None),      # what recommend.js needs to fit the day to one person
        })
        picks["together"] = together(fitted, days[-1])
        d += timedelta(days=1)

    names = {s["id"]: s["name"] for s in spots}
    for n, D in enumerate(days):                                    # a day without a session says when the next one is, and what to do instead
        for lv in model.LEVELS:
            p = D["picks"][lv]
            if p["spots"]:
                continue
            nxt = next((x for x in days[n + 1:] if x["picks"][lv]["spots"]), None)
            if nxt:
                id = nxt["picks"][lv]["spots"][0]
                p["next"] = {"d": nxt["d"], "spot": id, "from": nxt["best"][lv][id][0], "to": nxt["best"][lv][id][1], "score": nxt["best"][lv][id][2], "conf": nxt["conf"], "until": session.ends(nxt["best"][lv][id][1], nxt["surf_light"][1])}
            when = date.fromisoformat(nxt["d"]) if nxt else None
            p["lines"] = [f"No session. {p['why']}", f"Next chance: {when:%a} {when.day} {when:%b}, {names[p['next']['spot']]} {p['next']['from']:02d}:00 to {p['next']['until']}, {p['next']['score']:g}/10" + ("." if nxt["conf"] == "high" else f", {nxt['conf']} confidence.") if nxt else "No better day in sight yet.",
                          session.instead(p["why"])]

    rocks = json.loads((ROOT / "data/geo/rocks.json").read_text(encoding="utf-8"))
    exposure = json.loads((ROOT / "data/geo/exposure.json").read_text(encoding="utf-8"))
    keep = ("id", "name", "facing", "region", "bottom", "drive", "hazard", "tip", "park", "label", "good", "cams", "more", "tide")
    S, live = [], learn.watched(corr["log"], now.date())
    cams = json.loads((ROOT / "engine/cams.json").read_text(encoding="utf-8")) if (ROOT / "engine/cams.json").exists() else {}
    for s in spots:
        s["cams"] = cams.get(s["id"], [])
        # The 3D view uses these map pixels as shared origins (14 px/km).
        x, y = project(s["lon"], s["lat"])
        east, north = xy(s["lon"], s["lat"])
        stacks = [{"way": r["osm_way"], "width": r["across_m"],
                   "points": [[round((u-east)*1000, 1), round((v-north)*1000, 1)]
                              for u, v in (xy(lon, lat) for lat, lon in r["outline"])]}
                  for r in rocks if r["spot"] == s["id"] and r["kind"] == "rock"]
        S.append({k: s.get(k) for k in keep} | {"watched": live.get(s["id"])} | {"rocks": stacks, "land": exposure[s["id"]], "x": round(x, 3), "y": round(y, 3), "levels": [lv for lv in model.LEVELS if s["quality"][lv]],
                                                 "counted": know.get("spot_days", {}).get(s["id"], 0) >= 3, "lip_seen": character.SEEN.get(s["id"], 0), "closes": round(s["closes"]["face"] * corr["closes"].get(s["id"], 1.0), 1) if s.get("closes") else None})
    data = {"title": trip.settings().get("title", "Surf call"), "home": trip.settings().get("base", "Sagres"), "levels": trip.levels(), "built": now.isoformat(timespec="minutes"), "fetched": raw["fetched"], "at_beach": model.AT_BEACH, "hours": HOURS, "days": days, "spots": S, "diary": corr["log"],
            "score": corr["score"], "notes": journal.texts("note"), "stale": raw.get("stale"), "base": json.loads((ROOT / "data/geo/basemap.json").read_text(encoding="utf-8"))}
    data["people"] = fitted.P
    data["phrases"] = [json.loads(x) for x in phrases]
    if not write:
        return data
    data["calls"] = {d: {"made": c["made"], "kind": c["kind"]} for d, c in journal.record(data, corr, now).items()}
    (ROOT / "data/today.json").write_text(json.dumps({k: v for k, v in data.items() if k != "base"}, separators=(",", ":")), encoding="utf-8")
    template = (ROOT / "web/template.html").read_text(encoding="utf-8")
    names = {}
    for mark, file in (("CSS", "web/app.css"), ("ICONS", "web/icons.js"), ("FACTS", "web/facts.js"), ("BEACHMAP", "web/beachmap.js"), ("RECOMMEND", "engine/recommend.js"), ("APP", "web/app.js"), ("SWELL", "web/swell.js"), ("SHORE", "web/shore.js"), ("SURFER", "web/surfer.js"), ("CINEMA", "web/cinema.js"), ("OCEAN", "web/ocean.js")):
        source = (ROOT / file).read_text(encoding="utf-8")
        # All scripts share one page: a name two of them define breaks it (29 Dec 2026: track() in app.js and shore.js, the start page stayed empty).
        for name in re.findall(r"^(?:async )?(?:function\*? *|const +|let +|var +|class +)([A-Za-z_$][\w$]*)", source, re.M) if file.endswith(".js") else ():
            if names.setdefault(name, file) != file:
                raise SystemExit(f"{file} and {names[name]} both define {name}: rename one, the page would break")
        template = template.replace(f"/*{mark}*/", source)
    # The files of the 3D view are their own, and a browser may still hold the last ones: ask for them by what is in them.
    template = template.replace("GPU_VERSION", hashlib.sha256(b"".join(f.read_bytes() for f in sorted((ROOT / "web/gpu").iterdir()) if f.is_file())).hexdigest()[:10])
    # Keep the surveyed ground on the page only, out of journals and forecasts.
    with gzip.open(ROOT / "data/geo/terrain_heights.json.gz", "rt", encoding="utf-8") as file:
        survey = json.load(file)
    terrain.update_sand(survey, by_id)
    survey["rocks"] = {key: [{"xy": r["xy"], "top": r["top_m"], "foot": r["foot_m"], "outline": r["outline"],
                              "clearance": r["to_land_m"], "mapped": "outline OSM" in r["from"]}
                             for r in beach["rocks"] if r["kind"] != "under water" and not r.get("doubtful")] for key, beach in terrain.BEACH.items()}
    # The Arrifana Point shoal has a measured summit and adjacent reefs.
    shoal = next(r for r in terrain.BEACH["arrifana-point"]["rocks"] if "outline OSM 1255800801" in r["from"])
    cap = next(r for r in survey["rocks"]["arrifana-point"] if r["xy"] == shoal["xy"])
    cap["grid"] = json.loads((ROOT / "data/geo/arrifana_shoal.json").read_text(encoding="utf-8"))
    # Distant landmarks outside the survey patch, in the same local metres.
    def metres(spot, point):
        origin = xy(spot["lon"], spot["lat"])
        return [round(1000*(v-u), 1) for u, v in zip(origin, xy(*point))]

    for rock in json.loads((ROOT / "data/geo/landmarks.json").read_text(encoding="utf-8")):
        for key in rock["spots"]:
            spot = by_id[key]
            survey["rocks"][key].append({"way": rock["osm_way"], "xy": metres(spot, rock["summit"]), "top": rock["top_m"], "foot": None,
                                         "outline": [metres(spot, point) for point in rock["outline"]]})
    grid = {key: survey[key] for key in ("n", "cell_m")}
    detail = {key: survey[key] for key in ("beaches", "rocks", "unrocked")}
    # Closed OSM polygons only. Open lines include pontoons with unknown widths.
    detail["harbour"] = {key: [{"ring": b["line"][:-1], "crest": b["crest_m"]}
                               for b in beach["breakwaters"] if b["closed"] and b["crest_m"] is not None]
                         for key, beach in terrain.BEACH.items() if beach["breakwaters"]}
    with gzip.open(ROOT / "data/geo/cliff_edges.json.gz", "rt", encoding="utf-8") as file:
        detail["cliffs"] = json.load(file)
    detail["foreshore"] = {key: beach["beach"]["slope_high_tide"] for key, beach in terrain.BEACH.items()}
    detail["lineups"] = beachmap.lineups()
    detail["access"] = json.loads((ROOT / "data/geo/access.json").read_text(encoding="utf-8"))
    detail["villages"] = json.loads((ROOT / "data/geo/coast-osm.json").read_text(encoding="utf-8"))
    roofs = json.loads((ROOT / "data/geo/tile-roofs.json").read_text(encoding="utf-8"))
    for key, village in detail["villages"].items():
        village["roofs"] = roofs.get(key, {})
    template = template.replace("/*GRID*/null", json.dumps(grid))
    template = template.replace("/*SURVEY*/null", json.dumps(detail, separators=(",", ":")).replace("</", "<\\/"))
    # Keep wave headings and local sun angles out of the forecast and journals.
    scene_days = []
    cells = sorted((k for k in raw["waves"] if raw["waves"][k].get("at")), key=lambda k: (k[0] != "W", k != "SW", k))
    for day in days:
        at = [idx[f"{day['d']}T{h:02d}:00"] for h in HOURS]
        angles = {s["id"]: [currents.incidence(s, out["hours"][s["id"]][i], scene=True) for i in at] for s in spots}
        solar = {s["id"]: [[round(v, 1) for v in session.sun(datetime.fromisoformat(times[i]), s["lat"], s["lon"])]
                           for i in at] for s in spots}
        sky = {}
        for spot in spots:
            codes = raw["wind"][spot["wind"]].get("weather_code_best_match")
            sky[spot["id"]] = [codes[i] if codes else None for i in at]
        # The last half-cycle of hourly tide samples sets an illustrative damp-sand limit.
        recent_high = [round(max(z[max(0,i-6):i+1]), 2) for i in at]
        # The swells for the coast map, at the points where the forecast has them, read as model.arriving() does.
        swells = []
        for i in at:
            w3 = out["offshore"]["W3"][i]
            points = {k: model.trains(raw["waves"][k], i, out["offshore"]["SW"][i] if k == "SW" else w3 if k[0] == "W" else {"k": 1.0, "peak": w3["peak"]}, whole=k[0] == "W" or k == "SW")[0] for k in cells}
            swells.append(currents.swells(spots, {s["id"]: out["hours"][s["id"]][i] for s in spots}, points))
        scene = dict({k: v for k, v in day.items() if k != "paddle"}, incidence=angles, solar=solar, sky=sky, recentHigh=recent_high, swells=swells)
        # The detailed wait forecast covers seven days. Other scenes still
        # need the wait range, group size and smaller waves for playback.
        if day["rhythm"] is None:
            scene["setTiming"] = {s["id"]: [rhythm(out["hours"][s["id"]][i], scene=True) for i in at] for s in spots}
            # Keep the renderer on the same lip and drift model beyond the
            # seven-day guide without extending the detailed current advice.
            scene["breaker"] = {
                s["id"]: [None if r["gone"] else [round(character.throws(r["face"]), 2), r["current"]["along"]]
                          for r in (out["hours"][s["id"]][i] for i in at)] for s in spots}
        scene_days.append(scene)
    page = template.replace("Sagres surf call", data["title"]).replace("/*DATA*/null", json.dumps(dict(data, days=scene_days, cells=[[k, *(round(v, 3) for v in raw["waves"][k]["at"])] for k in cells], between=[[q["lat"], q["lon"]] for q in currents.paths()["points"]], maps=beachmap.load()), separators=(",", ":"), ensure_ascii=False).replace("</", "<\\/"))
    (ROOT / "web/index.html").write_text(page, encoding="utf-8")
    return data


def chances(o):
    n = lambda x: "hardly ever" if x < .05 else "nearly always" if x > .95 else f"{max(1, min(9, round(x * 10)))} in 10"
    return f"Good session: {n(o[0])}. Wasted: {n(o[1])}. Average {o[2]}/10."


def session_hour(w):
    """Same middle row as session.plan, with an exclusive end hour."""
    return (w[0] + w[1]) // 2


def paddle_notes(day, hours, level, spot):
    if level == "beginner":
        return ()
    hour = session_hour(day["best"][level][spot])
    routes = day.get("paddle") or {}
    # Earlier saved calls carry one hour per beach, shared across levels.
    way = routes.get(level, routes).get(spot)
    flow = (day.get("current") or {}).get(spot)
    current = flow[hours.index(hour)] if flow else None
    if not way or way["h"] != hour:
        return (currents.WORDS[current[2]].capitalize() + " current",) if current and current[2] >= 2 else ()
    if not current or current[2] == 3 or way["ok"] and level not in way.get("levels", ()):
        return (way["current"],)
    return (" ".join([way["text"], *(way.get("warn") or [])[:2]]), way["current"])


def show(data, day=None):
    """The same call as text, for the terminal and for the daily chat."""
    now = datetime.fromisoformat(data["built"])
    sunset = next((x["sun"][1] for x in data["days"] if x["d"] == now.date().isoformat()), "17:00")
    want = day or min((now.date() + timedelta(days=now.strftime("%H:%M") > sunset)).isoformat(), data["days"][-1]["d"])      # last evening of a trip: there is no tomorrow
    D = next((x for x in data["days"] if x["d"] == want), None)
    if D is None:
        raise SystemExit(f"No forecast for {want}. Loaded: {data['days'][0]['d']} to {data['days'][-1]['d']}.")
    name = {s["id"]: s for s in data["spots"]}
    mid = [0 if x is None else x for x in D["swell"][5]]
    age = (now - datetime.fromisoformat(data["fetched"])).total_seconds() / 3600
    if age > 6:
        print(f"WARNING: this forecast is {age:.0f} hours old. Run: python3 surf.py update")
    for name_, since in (data["stale"] or {}).items():
        print(f"WARNING: {name_} not refreshed since {since.replace('T', ' ')}")
    within = f" (swell +-{D['within']:.0%})" if D["within"] else ""
    def waits(id, a, b):
        c = [x for h, x in zip(data["hours"], D["rhythm"][id]) if a <= h < b and x] if D.get("rhythm") else []
        if not c:
            return ""
        m = lambda k: sum(x[k] for x in c if x[k] is not None) / max(1, sum(x[k] is not None for x in c))
        between = f", {m(4):.1f} m in between every {round(m(5) / 5) * 5:.0f} s" if any(x[4] for x in c) else ""
        return f" Main sets about every {m(0):.0f} min{between}, biggest in an hour {m(6):.1f} m."
    print(f"{D['d']}  swell {mid[0]} m {mid[1]} s {compass(mid[2])}  confidence {D['conf']}{within}  light {D['sun'][0]}-{D['sun'][1]}")
    print("tides  " + "  ".join(f"{k} {t} ({v:.1f} m)" for t, v, k in D["tides"]) + (f"  {D['tide_range'][1]} tide, {D['tide_range'][0]:.1f} m" if D["tide_range"] else ""))
    print(f"wear   {D['wear'] or 'water temperature unknown'}, water {D['water']} C, air {min((x for x in D['air'] if x is not None), default='?')} to {max((x for x in D['air'] if x is not None), default='?')} C")
    if D["warnings"] is None:
        print("official warnings: not known for this day, see ipma.pt")
    for w in D["warnings"] or []:
        print(f"OFFICIAL {w['level'].upper()} WARNING for {w['kind']}, {session.AREAS[w['area']]}, {w['from'][5:].replace('T', ' ')} to {w['to'][5:].replace('T', ' ')}")
    if D["load"] and D["load"]["days"] >= 3:
        print(f"{D['load']['days']} days of surfing in a row: take the easier pick and stop while it is still fun.")
    for lv in data["levels"]:
        p = D["picks"][lv]
        if not p["spots"]:
            print(f"\n{lv.upper():9} {p['lines'][0]}")
        for n, s in enumerate(p["spots"]):
            print(f"\n{lv.upper() if n == 0 else '   or':9} " + "\n          ".join(p["plan"][s]["lines"]))
            if n == 0 and p.get("gate"):
                print("          " + "\n          ".join(p["gate"]["lines"]))
            for more in paddle_notes(D, data["hours"], lv, s):
                if more:
                    print(f"          {more}")
            print(f"          {chances(p['odds'][s])}{waits(s, *D['best'][lv][s][:2])}")
        if not p["spots"]:
            print("          " + "\n          ".join(p["lines"][1:]))
    t = D["picks"]["together"]
    print("\nTOGETHER ", f"around {t['area']} {t['from']:02d}:00 to {t['until']}: " + ", ".join(f"{lv} {name[s]['name']}" for lv, s in t["who"].items()) if t else "no area suits everyone")


if __name__ == "__main__":
    show(main())
