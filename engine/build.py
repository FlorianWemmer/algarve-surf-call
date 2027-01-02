"""Model output -> the day's picks, the words, and the page: web/index.html, and web/survey.json that loads after it."""
import functools, hashlib, json, math
from datetime import date, datetime, timedelta

import beachmap, character, crowd, currents, gate, journal, learn, model, paddle, recommend, session, sets, share, sizes, terrain, tide, trip, two_sizes
from geometry import BAYS, project, xy
from journal import compass
from learn import average
from model import LEVELS
from recommend import LEARNING
from trip import COMPACT, ROOT, read

MIN_SCORE = {"beginner": 3.5, "intermediate": 3.5, "advanced": 3.0, "expert": 3.0}      # below this we say so instead of picking
BODY = [(.25, "flat"), (.5, "ankle to knee"), (.75, "knee to waist"), (1.0, "waist to chest"), (1.3, "chest high"),
        (1.6, "shoulder to head high"), (2.0, "head high plus"), (2.5, "overhead"), (3.2, "well overhead"), (99, "double overhead or more")]
RHYTHM = ("steady", "clear sets", "long lulls")
SCRIPTS = (("CSS", "web/app.css"), ("ICONS", "web/icons.js"), ("FACTS", "web/facts.js"), ("BEACHMAP", "web/beachmap.js"), ("RECOMMEND", "engine/recommend.js"), ("APP", "web/app.js"), ("SWELL", "web/swell.js"))
SCENE = ("ocean.js", "shore.js", "surfer.js", "cinema.js")      # files of their own, as gpu/

upper = lambda text: text[:1].upper() + text[1:]
rounded = lambda x, digits=None: None if x is None else round(x, digits)
lowest = lambda values: min((x for x in values if x is not None), default=None)


def tidal(ev):
    """[metres between high and low, word]. The average here is 2 m."""
    hi, lo = ([z for _, z, k in ev if k == kind] for kind in ("high", "low"))
    if not hi or not lo:
        return None
    r = max(hi) - min(lo)
    return [round(r, 1), "spring" if r >= 2.6 else "neap" if r <= 1.5 else "average"]


def hhmm(x):
    """A decimal hour as HH:MM, to 5 minutes."""
    m = round(max(0, x) % 24 * 12) * 5
    return f"{m // 60 % 24:02d}:{m % 60:02d}"


# ---------- windows ----------
def available(row, level):
    """A closed or missing hour breaks a session even when its neighbours score well."""
    return not row["gone"] and level not in row.get("closed", ()) and row["storm"] < model.STORMY


def shut(warn, region, at):
    """2: closed for learners this hour, 3: for everybody. Orange waves, and any red warning for waves, wind or thunder; the west coast also follows Beja."""
    level = lambda kind: max(session.warned(warn, kind, at, at + timedelta(hours=1), area) for area in (("FAR", "BJA") if region == "west" else ("FAR",)))
    return 3 if 3 in map(level, ("waves", "wind", "thunder")) else level("waves")


def window(rows, level, pull=True):
    """The best two hours, stretched for as long as it stays nearly as good (recommend.best_window). rows: [(hour, model row)] in daylight.
    For beginners no window contains an hour with a strong current. pull=False asks what there would be without that rule."""
    fit = [r["fit"][level] if available(r, level) and not (pull and level == "beginner" and recommend.pulls(r)) else None for _, r in rows]
    span = recommend.best_window([h for h, _ in rows], fit)
    if not span:
        return None
    a, b = span
    return {"from": rows[a][0], "to": rows[b - 1][0] + 1, "score": recommend.one(sum(fit[a:b]) / (b - a)), "face": average([r for _, r in rows[a:b]], "face"), "rows": rows[a:b]}


def words(spot, w, rows, level):
    """Two short sentences: what the wave looks like, then what decides the timing."""
    r = [x for _, x in w["rows"]]
    mean = lambda f: sum(map(f, r)) / len(r)
    wind, tide_, closing = average(r, "wind"), average(r, "tide"), average(r, "shape")
    sector = max((x["sector"] for x in r), key=[x["sector"] for x in r].count)                       # a tie goes to the earlier hour
    came = compass(math.degrees(math.atan2(mean(lambda x: math.sin(math.radians(x["wdir"]))), mean(lambda x: math.cos(math.radians(x["wdir"]))))) % 360)
    if wind < 6:
        air = "hardly any wind"
    elif mean(lambda x: x["lee"]) > .5:
        air = f"sheltered from the {came} wind"
    else:
        air = f"{'light' if wind < 14 else 'moderate' if wind < 24 else 'strong'} {came} {sector if sector != 'cross' else 'cross-wind'}"
    shape = model.shape_word(closing)                             # said only when it is a warning: "peaks" is too often wrong
    look = ", ".join((upper(next(word for top, word in BODY if w["face"] < top)), gate.surface(average(r, "ws")), *([shape] if shape != "open" else []), air))

    feel = ""
    if level != "beginner":
        bounce = [x["backwash"] for x in r if x["backwash"] is not None]
        backwash = bounce and sum(bounce) / len(bounce) >= .5 and terrain.BEACH[spot["id"]]["backwash"]["reaches_lineup"]
        feel = upper(", ".join(filter(None, (character.describe(spot, w["face"], average(r, "period"), tide_, closing)["phrase"], backwash and "backwash"))))

    turn = next((h for (h, x), (_, y) in zip(w["rows"], w["rows"][1:]) if x["trend"] != y["trend"]), None)
    if turn is None:
        timing = f"{'Low' if tide_ < .25 else 'High' if tide_ > .75 else 'Mid'} tide, {'rising' if mean(lambda x: x['trend']) > 0 else 'dropping'}"
    else:
        timing = f"{'Low' if r[0]['trend'] < 0 else 'High'} tide around {turn + 1:02d}:00"

    first, last, here = r[0], r[-1], mean(lambda x: x["fit"][level])
    before, after = [x for h, x in rows if h < w["from"]], [x for h, x in rows if h >= w["to"]]
    nxt = after[min(1, len(after) - 1)] if after else None
    edge = lambda x: x["shape"] - closing > .1 and x["shape"] > .3                # closes out more just outside the window
    tail = ""
    if nxt and edge(nxt):
        tail = f"Close-outs likelier after {w['to']:02d}:00"
    elif before and edge(before[-1]):
        tail = f"Close-outs likelier before {w['from']:02d}:00"
    elif after and after[0]["fit"][level] < here - 1.2:
        why = "windy" if nxt["ws"] < last["ws"] - .12 else "" if abs(nxt["tide"] - last["tide"]) <= .12 else "full" if last["trend"] > 0 else "low"
        tail = why and f"Too {why} after {w['to']:02d}:00"
    elif before and before[-1]["fit"][level] < here - 1.2:
        tail = f"Too {'windy' if before[-1]['ws'] < first['ws'] - .12 else 'low' if first['trend'] > 0 else 'full'} before {w['from']:02d}:00"
    return " ".join(f"{x}." for x in (look, feel, timing, tail) if x)


def why_not(day_rows, level, spots):
    """One line when nothing suits a level."""
    rows = [r for v in day_rows.values() for _, r in v]
    if any(level in r.get("closed", ()) for r in rows):
        return "Official warning for dangerous waves: " + {"beginner": "not a day to learn.", "intermediate": "not a day for your level."}.get(level, "nobody goes in.")
    if rows and sum(r["storm"] >= model.STORMY for r in rows) * 2 > len(rows):
        return "Thunderstorms most of the day."
    beaches = [[r for _, r in day_rows[s["id"]]] for s in spots if s["quality"][level]]
    gone = [r["gone"] for v in beaches for r in v]
    if sum(map(bool, gone)) * 2 > len(gone):
        return f"No forecast: the {' and '.join(dict.fromkeys(x for g in gone for x in g))} data are missing."
    beaches = [v for v in beaches if v]
    if not beaches:
        return "No daylight left."
    faces = [average(v, "face") for v in beaches]
    if level == "beginner":
        if any(w and w["score"] >= MIN_SCORE[level] for w in (window(day_rows[s["id"]], level, pull=False) for s in spots if s["quality"][level])):
            return "The current is too strong for beginners."
        return "Too big or rough everywhere for beginners." if min(faces) > 1.0 else "Too windy or too small to learn on."
    if max(faces) < .8:
        return "Too small everywhere."
    if level == "intermediate" and min(faces) > 1.6:
        return "Too big everywhere for intermediates."
    if sum(average(v, "shape") > .85 for v in beaches) > len(beaches) / 2:
        return "Too big for the sandbanks: most waves break all at once."
    return "Too much wind everywhere." if max(r["ws"] for v in beaches for r in v) < .45 else "Wave size, wind and tide never fit together."


def plan_b(spots, rows, level, first, w, unseen):
    """The best other beach when the first choice turns out bad, from an hour after the first window starts (to look, decide and change)."""
    found = []
    for s in spots:
        x = window([r for r in rows[s["id"]] if r[0] > w["from"]], level) if s["id"] != first["id"] and s["quality"][level] else None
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
    if not t or not all(x["spot"] for x in t["people"]):
        return None
    return {"area": t["area"], "from": t["from"], "to": t["to"], "until": t["until"], "who": {lv: x["spot"] for lv, x in zip(group, t["people"])}}


# ---------- one hour for the page ----------
def incoming_energy(r):
    """The kJ surfers know: energy of one wave per metre of crest, to two digits, as the big surf sites count it: density (rho g H² / 8) times length of a
    wave in deep water (g T² / 2 pi). Several swells add up. What we learned about the size at a beach counts for its energy too."""
    if "wave" in r["gone"]:
        return None
    raw = model.breaking(r["parts"])
    kj = 1.025 * 9.81 ** 2 / (16 * math.pi) * sum((h * t) ** 2 for h, t, _ in r["parts"]) * ((r["face"] / raw) ** 2.5 if raw else 0)
    return int(float(f"{kj:.2g}")) if kj >= 1 else 0


def cell(r):
    """[set waves m, wind, gusts, from, sector, period, rating of beginner, advanced, expert, chance of close-outs, rating of intermediate], see recommend.LEVEL"""
    return [None if "wave" in r["gone"] else round(r["face"], 2), *([None] * 3 if "wind" in r["gone"] else (round(r[k]) for k in ("wind", "gust", "wdir"))),
            {"onshore": "n", "cross": "c", "offshore": "x"}[r["sector"]], round(r["period"], 1), *(r["fit"][lv] for lv in ("beginner", "advanced", "expert")), round(r["shape"], 2), r["fit"]["intermediate"]]


def feel(s, r):
    """[chance that the lip throws, 0 soft / 1 solid / 2 punchy / 3 heavy, 0 long walls / 1 short shoulders / 2 close-out or null, 1 = one wall at low tide, backwash in the line-up 0 to 1]"""
    if r["gone"]:
        return None
    x = character.describe(s, r["face"], r["period"], r["tide"], r["shape"])
    return [x["throws"], character.POWERS.index(x["power"]), character.WALLS.index(x["open_face"]) if x["open_face"] else None, int(x["wall"]),
            r["backwash"] if terrain.BEACH.get(s["id"], {}).get("backwash", {}).get("reaches_lineup") else 0]


def rhythm(r, scene=False):
    """[minutes between main sets, 8 of 10 waits from, to, waves per set, m of the smaller waves, s between them, biggest in an hour, word]. scene: the first five."""
    x = None if r["gone"] else sets.rhythm(r["parts"], r["face"])
    if not x or not x["set_every"]:
        return None
    timing = [x["set_every"], *x["set_every_range"], x["set_waves"], rounded(x["small_face"], 1)]
    return timing if scene else timing + [rounded(x["small_every"], 0), round(x["biggest"], 1), RHYTHM.index(x["word"])]


def flow(r):
    """[m/s along the beach, + to the right seen from the sand; m/s out to sea; 0 weak / 1 noticeable / 2 strong / 3 dangerous; where it goes out]"""
    c = r["current"]
    return None if r["gone"] else [c["along"], c["out"], currents.WORDS.index(c["word"]), c["where"]]


# ---------- how sure ----------
def forecast_lead(raw, day, today):
    """Days ahead, by the oldest wave or wind feed, for the daily confidence and the odds."""
    born = min(date.fromisoformat(((raw.get("stale") or {}).get(name) or raw["fetched"])[:10]) for name in ("waves", "wind"))
    return max((day - born).days, round(model.days_ahead(raw, f"{day}T12:00")) if day >= today else 0)


def confidence(lead, spread):
    """high: measured height off Sines within 12% of ours on 8 days in 10. medium: 16%. low: 23%."""
    agree = spread <= model.APART
    return "high" if lead <= 3 and agree else "medium" if lead <= 3 or lead <= 5 and agree else "low"


def snapshot(out, now):
    """What we forecast at this moment for the next three days, so a sighting can be compared with what we really said."""
    days = [(now.date() + timedelta(days=n)).isoformat() for n in range(3)]
    at = [i for i, t in enumerate(out["times"]) if t[:10] in days and 6 <= int(t[11:13]) <= 21]
    times = [out["times"][i] for i in at]
    f = ROOT / "shared/forecasts" / f"{now:%Y-%m-%dT%H%M}_{share.slug(share.me())}.json"
    f.parent.mkdir(parents=True, exist_ok=True)
    if f.exists() and two_sizes.double(f.read_text(encoding="utf-8")):      # a retry in the same minute would lose the forecast on trial
        return
    f.write_text(json.dumps({"made": now.isoformat(timespec="minutes"), **two_sizes.second(now, times), "times": times, "faces": two_sizes.at_hours(out, at)}, **COMPACT) + "\n", encoding="utf-8")


# ---------- everything for the page ----------
class Forecast:
    def __init__(self, raw, now):
        self.raw, self.now, self.warn = raw, now, session.warnings(now)
        self.corr = learn.corrections(raw, now.date())
        self.out = model.run(raw, self.corr)
        self.times, self.spots, self.hours = (self.out[k] for k in ("times", "spots", "hours"))
        self.by_id = {s["id"]: s for s in self.spots}
        for i, t in enumerate(self.times):                          # official warnings outrank our own numbers
            for s in self.spots:
                red = shut(self.warn, s["region"], datetime.fromisoformat(t))
                if red >= 2:
                    r = self.hours[s["id"]][i]
                    r["closed"] = LEVELS if red == 3 else LEARNING
                    r["fit"] = {lv: 0.0 if lv in r["closed"] else x for lv, x in r["fit"].items()}
        log = self.corr["log"]
        seen = {o["spot"] for o in log}
        self.unseen = {s["id"]: 1.0 if s["region"] != "west" and s["id"] not in seen else 0 for s in self.spots}      # the least certain sizes: between equal scores the other one comes first
        self.looks = {s: len({(o["date"], o["from"]) for o in log if o["spot"] == s and o["source"] != "cam" and o["face_m"] is not None}) for s in self.by_id}
        clock = lambda what: [int(t[11:13]) for t in raw["sun"][what]]
        self.clock = list(range(min(7, *clock("sunrise")), max(18, *clock("sunset")) + 1))      # the hours of the page, more in summer
        self.index = {t: i for i, t in enumerate(self.times)}
        self.know, self.main_level, self.phrases = crowd.learned(), trip.main_level(), {}
        self.people = functools.lru_cache(maxsize=None)(self._people)

    def _people(self, id, i):
        """[surfers at the whole beach, low, high, 0 quiet / 1 some / 2 busy]"""
        now = {k: v[i] for k, v in self.hours.items()}
        return None if now[id]["gone"] else crowd.crowd(id, self.times[i][:10], int(self.times[i][11:13]), now, self.know)

    def learned(self, id, level):
        return {"bias": self.corr["quality"].get(level, {}).get(id, 0), "hold": self.corr.get("closes", {}).get(id, 1.0)}

    def brief(self, s, i):
        sky = model.codes(self.raw["wind"][s["wind"]], i)
        return session.brief(s, self.main_level, self.hours[s["id"]][i], datetime.fromisoformat(self.times[i]), sky[0] if sky else None, self.people(s["id"], i) or [4, 1, 10], crowd.SPOTS[s["id"]][1])

    def way_out(self, s, level, i):
        r, o = self.hours[s["id"]][i], self.out["offshore"]["W3" if s["region"] == "west" else "SW"][i]
        x = paddle.route(s["id"], r, self.times[i], self.out["sea"][i], o["dir"], s["max_face"]) if available(r, level) else None
        if not x:
            return None
        if not available(r, "beginner"):
            x["beginner"] = {"text": "", "stay": None}
        return {"h": int(self.times[i][11:13]), "ok": x["ok"], "sure": x["confidence"], "text": x["text"], "current": r["current"]["say"], "beginner": x["beginner"]["text"], "stay": x["beginner"]["stay"],
                **({k: x[k] for k in ("line", "exit", "why", "warn", "levels", "type", "seen_on", "metres")} if x["ok"] else {})}

    def phrase(self, x):
        """The number of something that repeats. The page keeps it once."""
        return self.phrases.setdefault(json.dumps(x, ensure_ascii=False, **COMPACT), len(self.phrases))

    def way(self, s, i):
        """The way out at an hour, for the map of a beach: [number of its phrase, how sure, line, exit, metres, place to stand, number of the current's sentence]"""
        x = self.way_out(s, "expert", i)
        return x and [self.phrase({k: x[k] for k in ("ok", "text", "beginner", "why", "warn", "levels", "type", "seen_on") if k in x}), x["sure"], *(x.get(k) for k in ("line", "exit", "metres")), x["stay"], self.phrase(x["current"])]

    def level_picks(self, lv, key, rows, lead, soon):
        """(the picks of a day for one level, {beach: its best window})"""
        zero, dusk = self.index[f"{key}T00:00"], f"{session.light(key)['out_by']:%H:%M}"
        best, wins, doubt = {}, {}, dict(self.unseen)
        for s in self.spots:
            id, w = s["id"], window(rows[s["id"]], lv)
            if not w:
                continue
            best[id] = [w["from"], w["to"], w["score"], round(w["face"], 2), words(s, w, rows[id], lv)]
            if s["quality"][lv]:
                wins[id] = w
                h, r = w["rows"][len(w["rows"]) // 2]
                n = self.people(id, zero + h) if soon and w["score"] >= MIN_SCORE[lv] else None
                if n:                                               # a full line-up costs waves: it breaks ties
                    doubt[id] += session.crowd_cost(session.waves(s, lv, r, n[:3], crowd.SPOTS[id][1])[0], lv)
        # As on the page: a dangerous current last, then the score; a full line-up or an unseen beach only breaks ties
        calm = {id: all(r["current"]["word"] != "dangerous" for _, r in w["rows"]) for id, w in wins.items()}
        good = sorted((id for id in wins if wins[id]["score"] >= MIN_SCORE[lv]), key=lambda id: (calm[id], wins[id]["score"], -doubt[id]), reverse=True)[:3]
        picks = self.chosen(lv, key, zero, good, wins, best, rows, lead, soon, dusk) if good else {"spots": [], "why": why_not(rows, lv, self.spots)}
        return picks, best

    def chosen(self, lv, key, zero, good, wins, best, rows, lead, soon, dusk):
        span = lambda id, w: (self.by_id[id], lv, self.hours[id], zero + w["from"], zero + w["to"])
        sure = lambda id, w: model.honest(model.odds(*span(id, w), lead, self.looks[id], **self.learned(id, lv)))
        top, names = good[0], {id: s["name"] for id, s in self.by_id.items()}
        b = plan_b(self.spots, rows, lv, self.by_id[top], wins[top], self.unseen)
        works = {id: model.works(*span(id, wins[id]), **self.learned(id, lv)) for id in good}
        picks = {"spots": good, "odds": {id: sure(id, wins[id]) for id in good}, "works": works[top], "plan_b": b, "plan": {}}
        if b:
            b |= {"odds": sure(b["spot"], b), "until": session.ends(b["to"], dusk)}
        for id in good:                                             # what the session itself will be like
            s, w = self.by_id[id], wins[id]
            people = lambda h: self.people(id, zero + h) if soon else None
            plan = session.plan(s, lv, w["rows"], self.raw["wind"][s["wind"]], zero, key, people, crowd.SPOTS[id][1], self.warn)
            plan["until"] = session.ends(w["to"], dusk)
            n = [p for p in (people(h) for h, _ in w["rows"]) if p]
            plan["lines"] = session.lines(s["name"], w["from"], plan["until"], w["score"], w["face"], [average([r for _, r in w["rows"]], k) for k in ("lo", "hi")], best[id][4], plan,
                                          (crowd.WORDS[max(p[3] for p in n)], round(sum(p[0] for p in n) / len(n))) if n else None, picks["odds"][id], works[id],
                                          f"{names[b['spot']]} {b['from']:02d}:00 to {b['until']}" if b and id == top else "")
            picks["plan"][id] = plan
        if 0 <= (date.fromisoformat(key) - self.now.date()).days < gate.DAYS:
            picks["gate"] = gate.pick(*span(top, wins[top]), wins[top]["score"], b, b and b["until"], names, **self.learned(top, lv))
        return picks

    def day(self, d, R):
        """Everything about one day. R: the recommendation for people."""
        raw, hours, today = self.raw, self.hours, self.now.date()
        key, ahead = d.isoformat(), (d - today).days
        zero, soon, sagres = self.index[f"{key}T00:00"], 0 <= ahead < 7, raw["wind"]["sagres"]      # soon: the days with a crowd forecast
        mid, at = zero + 12, [zero + h for h in self.clock]
        rise, set_ = (datetime.fromisoformat(raw["sun"][k][raw["sun"]["time"].index(key)]) for k in ("sunrise", "sunset"))
        light = [h for h in self.clock if h + .75 >= rise.hour + rise.minute / 60 and h + .5 <= set_.hour + set_.minute / 60 + 1 / 6]      # half an hour of it must be light enough, ten minutes after sunset included
        left = [h for h in light if h >= self.now.hour] if ahead == 0 else light
        rows = {s: [(h, v[zero + h]) for h in (left if len(left) >= 2 else light)] for s, v in hours.items()}      # day over: keep showing what it was
        lead, spread, sunlight = forecast_lead(raw, d, today), self.out["offshore"]["W3"][mid]["spread"], session.light(key)
        picks, best = {}, {}
        for lv in LEVELS:
            picks[lv], best[lv] = self.level_picks(lv, key, rows, lead, soon)
        ev = [[hhmm(h % 24), round(tide.table(z), 1), kind] for h, z, kind in self.out["tides"] if h // 24 == zero // 24]
        sea = next((x for x in reversed(raw["sea"]["sagres"]["sea_surface_temperature"][:mid + 1]) if x is not None), None)      # beyond the feed: the last value
        air = sagres["temperature_2m_best_match"]
        table = lambda f: {s["id"]: [f(s, i) for i in at] for s in self.spots}
        per_row = lambda f: table(lambda s, i: f(hours[s["id"]][i]))
        D = {
            "d": key, "sun": [f"{t:%H:%M}" for t in (rise, set_)], "light": light, "tides": ev, "sea": [round(self.out["sea"][i], 2) for i in at],
            "swell": [[rounded(self.out["offshore"]["W3"][i][k], 1) for k in ("hs", "tp", "dir")] for i in at], "water": rounded(sea), "air": [rounded(air[i]) for i in at],
            "rain": round(sum(sagres["precipitation_best_match"][zero + h] or 0 for h in light), 1),
            "conf": "low" if any(r["gone"] for v in rows.values() for _, r in v) else confidence(lead, spread), "spread": round(spread, 2), "within": round(model.size_range(lead, spread) or 0, 2) or None,
            "surf_light": [f"{sunlight[k]:%H:%M}" for k in ("first", "out_by", "dusk")],
            "warnings": None if self.warn is None or f"{key}T12:00" > (self.warn["until"] or "") else [w for w in self.warn["list"] if w["from"][:10] <= key and w["to"] > f"{key}T00:00"],
            "wear": session.wear(sea, lowest(air[mid - 3:mid + 5]), average([hours["tonel"][zero + h] for h in light], "wind")),
            "tide_range": tidal(ev), "rain72": round(session.rain(sagres, mid), 1), "load": session.load(self.corr["log"], d) if ahead <= 1 else None,
            "picks": picks, "best": best, "crowd": table(lambda s, i: self.people(s["id"], i)) if soon else None, "session": table(self.brief) if soon else None,
            "current": per_row(flow) if soon else None, "feel": table(lambda s, i: feel(s, hours[s["id"]][i])) if soon else None,
            "paddle": {lv: {id: self.way_out(self.by_id[id], lv, zero + middle(w)) for id, w in best[lv].items() if id in paddle.BEACHES} for lv in LEVELS} if 0 <= ahead < 4 else None,
            "ways": {s["id"]: [self.way(s, zero + h) if h in light else None for h in self.clock] for s in self.spots if s["id"] in paddle.BEACHES} if 0 <= ahead < 4 else None,
            "rhythm": per_row(rhythm) if soon else None,
            **({"range": per_row(lambda r: None if "wave" in r["gone"] else [round(r["lo"], 1), round(r["hi"], 1)])} if sizes.ON else {}),
            "energy": per_row(incoming_energy), "h": per_row(cell),
            "personal": recommend.hourly(self.spots, hours, at, [zero + h for h in light], lambda s, i: self.people(s, i) if soon else None),
        }
        picks["together"] = together(R, D)
        return D

    def beaches(self):
        """The facts of each beach for the page."""
        rocks, cams, live, out = read("data/geo/rocks.json"), read("engine/cams.json"), learn.watched(self.corr["log"], self.now.date()), []
        for s in self.spots:
            id, (x, y), (east, north) = s["id"], project(s["lon"], s["lat"]), xy(s["lon"], s["lat"])
            outline = lambda r: [[round((u - east) * 1000, 1), round((v - north) * 1000, 1)] for u, v in (xy(lon, lat) for lat, lon in r["outline"])]
            out.append({k: s.get(k) for k in ("id", "name", "facing", "region", "bottom", "drive", "hazard", "tip", "park", "label", "good")} | {
                "cams": [cams["cameras"][c] | here for c, here in cams["beaches"].get(id, {}).items()], "more": s.get("more"), "tide": s["tide"], "watched": live.get(id),
                "rocks": [{"way": r["osm_way"], "width": r["across_m"], "points": outline(r)} for r in rocks if r["spot"] == id and r["kind"] == "rock"],
                "land": BAYS[id]["view"], "x": round(x, 3), "y": round(y, 3), "levels": [lv for lv in LEVELS if s["quality"][lv]], "counted": self.know.get("spot_days", {}).get(id, 0) >= 3,
                "closes": round(s["closes"]["face"] * self.corr["closes"].get(id, 1.0), 1) if s.get("closes") else None})
        return out


def no_session(days, names):
    """A day without a session says when the next one is, and what to do instead."""
    for n, D in enumerate(days):
        for lv in LEVELS:
            p = D["picks"][lv]
            if p["spots"]:
                continue
            nxt, hope = next((x for x in days[n + 1:] if x["picks"][lv]["spots"]), None), "No better day in sight yet."
            if nxt:
                id, when = nxt["picks"][lv]["spots"][0], date.fromisoformat(nxt["d"])
                a, b, score = nxt["best"][lv][id][:3]
                p["next"] = {"d": nxt["d"], "spot": id, "from": a, "to": b, "score": score, "conf": nxt["conf"], "until": session.ends(b, nxt["surf_light"][1])}
                hope = f"Next chance: {when:%a} {when.day} {when:%b}, {names[id]} {a:02d}:00 to {p['next']['until']}, {score:g}/10" + ("." if nxt["conf"] == "high" else f", {nxt['conf']} confidence.")
            p["lines"] = [f"No session. {p['why']}", hope, session.instead(p["why"])]


def main(now=None, keep=False, raw=None, write=True):
    """keep: remember what we forecast now. write=False: only the page data, nothing saved (the tests replay a stored run this way)."""
    now, raw = now or trip.now(), raw or model.load()
    f = Forecast(raw, now)
    if keep:
        snapshot(f.out, now)
    levels, built, settings = trip.levels(), now.isoformat(timespec="minutes"), trip.settings()
    R = recommend.Recommend({"people": recommend.constants(f.spots, f.corr, f.unseen, MIN_SCORE), "spots": f.spots, "hours": f.clock, "levels": levels, "built": built})
    days = [f.day(date.fromisoformat(d), R) for d in sorted({t[:10] for t in f.times})[1:]]      # the first day is only run-up
    no_session(days, {s["id"]: s["name"] for s in f.spots})
    data = {"title": settings.get("title", "Surf call"), "home": settings.get("base", "Sagres"), "levels": levels, "built": built, "fetched": raw["fetched"], "at_beach": model.AT_BEACH, "hours": f.clock,
            "days": days, "spots": f.beaches(), "diary": f.corr["log"], "score": f.corr["score"], "notes": journal.texts("note"), "stale": raw.get("stale"), "base": read("data/geo/basemap.json"),
            "people": R.P, "phrases": [json.loads(x) for x in f.phrases]}
    if write:
        data["calls"] = {d: {"made": c["made"], "kind": c["kind"]} for d, c in journal.record(data, f.corr, now).items()}
        (ROOT / "data/today.json").write_text(json.dumps({k: v for k, v in data.items() if k != "base"}, **COMPACT), encoding="utf-8")
        (ROOT / "web/index.html").write_text(page(data, f), encoding="utf-8")
    return data


# ---------- the page ----------
def ground(by_id):
    """The surveyed ground for the 3D scene and the beach maps: depths, rocks, cliffs, harbours, streets."""
    survey = read("data/geo/terrain_heights.json.gz")
    terrain.update_sand(survey, by_id)
    rocks = {key: [{"xy": r["xy"], "top": r["top_m"], "foot": r["foot_m"], "outline": r["outline"], "clearance": r["to_land_m"], "mapped": "outline OSM" in r["from"]}
                   for r in beach["rocks"] if r["kind"] != "under water" and not r.get("doubtful")] for key, beach in terrain.BEACH.items()}
    shoal = next(r for r in terrain.BEACH["arrifana-point"]["rocks"] if "outline OSM 1255800801" in r["from"])
    next(r for r in rocks["arrifana-point"] if r["xy"] == shoal["xy"])["grid"] = read("data/geo/arrifana_shoal.json")
    for rock in read("data/geo/landmarks.json"):                  # outside the survey patch, in the same local metres
        for key in rock["spots"]:
            origin = xy(by_id[key]["lon"], by_id[key]["lat"])
            metres = lambda point: [round(1000 * (v - u), 1) for u, v in zip(origin, xy(*point))]
            rocks[key].append({"way": rock["osm_way"], "xy": metres(rock["summit"]), "top": rock["top_m"], "foot": None, "outline": [metres(p) for p in rock["outline"]]})
    villages, roofs = read("data/geo/coast-osm.json"), read("data/geo/tile-roofs.json")
    for key, village in villages.items():
        village["roofs"] = roofs.get(key, {})
    amenities, access = read("data/geo/amenities.json"), read("data/geo/access.json")
    for key, places in amenities.items():
        # The lamp mesh accepts 80 positions. Reserve the closest mapped
        # lights first, undoing the scene's z shift for the access coordinate.
        mapped = [[x, round(-29 - z, 1)] for kind, x, z in places if kind == "street_lamp"]
        amenities[key] = [p for p in places if p[0] != "street_lamp"]
        if mapped:
            lamps = []
            for point in mapped + access[key]["lamps"]:
                if all(math.dist(other, point) >= 6 for other in lamps):
                    lamps.append(point)
                    if len(lamps) == 80:
                        break
            access[key]["lamps"] = lamps
    return {
        "n": survey["n"], "cell_m": survey["cell_m"], "beaches": survey["beaches"], "rocks": rocks, "unrocked": survey["unrocked"],
        "harbour": {key: [{"ring": b["line"][:-1], "crest": b["crest_m"]} for b in beach["breakwaters"] if b["closed"] and b["crest_m"] is not None]
                    for key, beach in terrain.BEACH.items() if beach["breakwaters"]},
        "cliffs": read("data/geo/cliff_edges.json.gz"), "foreshore": {key: beach["beach"]["slope_high_tide"] for key, beach in terrain.BEACH.items()},
        "lineups": beachmap.lineups(), "access": access, "villages": villages, "amenities": amenities}


def scene(f, day, cells):
    """A day for the page: without the sentences of the call as text, with what only the 3D view and the coast map need."""
    at, waves, off = [f.index[f"{day['d']}T{h:02d}:00"] for h in f.clock], f.raw["waves"], f.out["offshore"]
    table = lambda get: {s["id"]: [get(s, i) for i in at] for s in f.spots}

    def swells(i):
        """At the points where the forecast has them, read as model.arriving() does."""
        bay = {"k": 1.0, "peak": off["W3"][i]["peak"]}
        points = {k: model.trains(waves[k], i, off["SW"][i] if k == "SW" else off["W3"][i] if k[0] == "W" else bay, whole=k[0] == "W" or k == "SW")[0] for k in cells}
        return currents.swells(f.spots, {id: v[i] for id, v in f.hours.items()}, points)

    plans = lambda p: {"plan": {id: {k: plan.get(k) for k in ("thunder", "watch")} for id, plan in p.get("plan", {}).items()}}
    out = {k: v for k, v in day.items() if k != "paddle"} | {
        "best": {lv: {id: w[:3] for id, w in best.items()} for lv, best in day["best"].items()},
        "picks": {lv: day["picks"][lv] | plans(day["picks"][lv]) for lv in LEVELS},
        "incidence": table(lambda s, i: currents.incidence(s, f.hours[s["id"]][i])),
        "solar": table(lambda s, i: [round(v, 1) for v in session.sun(datetime.fromisoformat(f.times[i]), s["lat"], s["lon"])]),
        "sky": table(lambda s, i: model.at(f.raw["wind"][s["wind"]], "weather_code_best_match", i)),
        "recentHigh": [round(max(f.out["sea"][max(0, i - 6):i + 1]), 2) for i in at],      # how far up the sand is still wet
        "swells": [swells(i) for i in at]}
    if day["rhythm"] is None:                                     # beyond the detailed forecast the waves still need their timing, lip and drift
        out["setTiming"] = table(lambda s, i: rhythm(f.hours[s["id"]][i], scene=True))
        out["breaker"] = table(lambda s, i: (lambda r: None if r["gone"] else [round(character.throws(r["face"]), 2), r["current"]["along"]])(f.hours[s["id"]][i]))
    return out


def page(data, f):
    web = ROOT / "web"
    html = (web / "template.html").read_text(encoding="utf-8")
    for mark, file in SCRIPTS:
        html = html.replace(f"/*{mark}*/", (ROOT / file).read_text(encoding="utf-8"))
    (web / "survey.json").write_text(json.dumps(ground(f.by_id), **COMPACT), encoding="utf-8")
    # A browser may still hold the files of the last build: ask for them by what is in them
    files = [*SCENE, *sorted(f"gpu/{p.name}" for p in (web / "gpu").glob("*.js*")), "survey.json"]
    build = hashlib.sha256(b"".join((web / name).read_bytes() for name in files)).hexdigest()[:10]
    imports = {f"./{name}": f"./{name}?v={build}" for name in files if name.endswith(".js")}
    html = html.replace("/*IMPORTS*/", json.dumps({"imports": imports})).replace("BUILD_ID", build)
    waves = f.raw["waves"]
    cells = sorted((k for k in waves if waves[k].get("at")), key=lambda k: (k[0] != "W", k != "SW", k))
    full = data | {"days": [scene(f, day, cells) for day in data["days"]], "cells": [[k, *(round(v, 3) for v in waves[k]["at"])] for k in cells],
                   "between": [[q["lat"], q["lon"]] for q in currents.PATHS["points"]], "maps": beachmap.load()}
    text = json.dumps(full, **COMPACT, ensure_ascii=False).replace("</", "<\\/")
    return html.replace("Sagres surf call", data["title"]).replace("/*DATA*/null", text)


# ---------- the call as text ----------
def middle(w):
    """The middle hour of [from, to, ...], as in session.plan()."""
    return (w[0] + w[1]) // 2


def chances(o):
    n = lambda x: "hardly ever" if x < .05 else "nearly always" if x > .95 else f"{max(1, min(9, round(x * 10)))} in 10"
    return f"Good session: {n(o[0])}. Wasted: {n(o[1])}. Average {o[2]}/10."


def paddle_notes(day, hours, level, spot):
    if level == "beginner":
        return ()
    hour = middle(day["best"][level][spot])
    way, flows = (day.get("paddle") or {}).get(level, {}).get(spot), (day.get("current") or {}).get(spot)
    now = flows[hours.index(hour)] if flows else None
    if not way:
        return (currents.WORDS[now[2]].capitalize() + " current",) if now and now[2] >= 2 else ()
    if not now or now[2] == 3 or way["ok"] and level not in way["levels"]:
        return (way["current"],)
    return " ".join([way["text"], *way.get("warn", [])[:2]]), way["current"]


def waits(data, D, level, id):
    a, b = D["best"][level][id][:2]
    c = [x for h, x in zip(data["hours"], D["rhythm"][id]) if a <= h < b and x] if D.get("rhythm") else []
    if not c:
        return ""
    m = lambda k: (lambda v: sum(v) / max(1, len(v)))([x[k] for x in c if x[k] is not None])
    between = f", {m(4):.1f} m in between every {round(m(5) / 5) * 5:.0f} s" if any(x[4] for x in c) else ""
    return f" Main sets about every {m(0):.0f} min{between}, biggest in an hour {m(6):.1f} m."


def show(data, day=None):
    """The same call as text, for the terminal and for the daily chat."""
    now = datetime.fromisoformat(data["built"])
    sunset = next((x["sun"][1] for x in data["days"] if x["d"] == now.date().isoformat()), "17:00")
    want = day or min((now.date() + timedelta(days=now.strftime("%H:%M") > sunset)).isoformat(), data["days"][-1]["d"])      # last evening of a trip: there is no tomorrow
    D = next((x for x in data["days"] if x["d"] == want), None)
    if D is None:
        raise SystemExit(f"No forecast for {want}. Loaded: {data['days'][0]['d']} to {data['days'][-1]['d']}.")
    name, indent = {s["id"]: s["name"] for s in data["spots"]}, "\n          "
    age = (now - datetime.fromisoformat(data["fetched"])).total_seconds() / 3600
    if age > 6:
        print(f"WARNING: this forecast is {age:.0f} hours old. Run: python3 surf.py update")
    for feed, since in (data["stale"] or {}).items():
        print(f"WARNING: {feed} not refreshed since {since.replace('T', ' ')}")
    hs, tp, from_ = (x or 0 for x in D["swell"][5])
    within = f" (swell +-{D['within']:.0%})" if D["within"] else ""
    print(f"{D['d']}  swell {hs} m {tp} s {compass(from_)}  confidence {D['conf']}{within}  light {D['sun'][0]}-{D['sun'][1]}")
    print("tides  " + "  ".join(f"{k} {t} ({v:.1f} m)" for t, v, k in D["tides"]) + (f"  {D['tide_range'][1]} tide, {D['tide_range'][0]:.1f} m" if D["tide_range"] else ""))
    air = [x for x in D["air"] if x is not None] or ["?"]
    print(f"wear   {D['wear'] or 'water temperature unknown'}, water {D['water']} C, air {min(air)} to {max(air)} C")
    if D["warnings"] is None:
        print("official warnings: not known for this day, see ipma.pt")
    for w in D["warnings"] or []:
        print(f"OFFICIAL {w['level'].upper()} WARNING for {w['kind']}, {session.AREAS[w['area']]}, {w['from'][5:].replace('T', ' ')} to {w['to'][5:].replace('T', ' ')}")
    if D["load"] and D["load"]["days"] >= 3:
        print(f"{D['load']['days']} days of surfing in a row: take the easier pick and stop while it is still fun.")
    for lv in data["levels"]:
        p = D["picks"][lv]
        if not p["spots"]:
            print(f"\n{lv.upper():9} " + indent.join(p["lines"]))
        for n, s in enumerate(p["spots"]):
            more = p["gate"]["lines"] if n == 0 and p.get("gate") else []
            print(f"\n{'   or' if n else lv.upper():9} " + indent.join([*p["plan"][s]["lines"], *more, *filter(None, paddle_notes(D, data["hours"], lv, s)), chances(p["odds"][s]) + waits(data, D, lv, s)]))
    t = D["picks"]["together"]
    print("\nTOGETHER ", f"around {t['area']} {t['from']:02d}:00 to {t['until']}: " + ", ".join(f"{lv} {name[s]}" for lv, s in t["who"].items()) if t else "no area suits everyone")


if __name__ == "__main__":
    show(main())
