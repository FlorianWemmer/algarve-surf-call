"""Self-test of the recommendation for people, no network:  python3 engine/people_check.py          then:  node engine/people_check.js

    python3 engine/people_check.py write     work out engine/people_cases.json again (after a wanted change of the rules)
    python3 engine/people_check.py replay    ten kinds of people on 30 stored winter days

The cases come from a stored run (data/runs/, RUN below) at a fixed time, so both twins and the page can be tested against the same answers.
"""
import collections, copy, gzip, itertools, json, os, sys
from datetime import datetime

os.environ["SURF_DEFAULT_TASTE"] = "1"                       # the cases must not move when the group changes its taste
import backtest, build, currents, model, recommend, session, trip

ROOT = recommend.ROOT
RUN, NOW, DAYS = "2026-12-28T2216", datetime(2026, 12, 28, 22, 16), ("2026-12-29", "2026-12-31", "2027-01-01", "2027-01-02")
MADE_UP, ORANGE = "2026-12-31", "2027-01-01"                 # days with warnings and thunder that were never there, to test closed hours
CASES = ROOT / "engine/people_cases.json"
LEVELS, STANCES, BOARDS, ARMS = model.LEVELS, (None, "regular", "goofy"), (None, "shortboard", "fish", "hybrid", "longboard", "foam"), (None, "building", "normal", "strong")
bad = []


def check(name, ok, detail=""):
    print(f"{'ok  ' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")
    if not ok:
        bad.append(name)


def who(level=None, stance=None, board=None, paddle=None):
    return {"level": level, "stance": stance, "board": board, "paddle": paddle}


TEN = {"beginner": who("beginner"), "beginner, shortboard": who("beginner", None, "shortboard"), "the group (advanced)": who("advanced"), "advanced goofy": who("advanced", "goofy"), "advanced regular, strong": who("advanced", "regular", None, "strong"),
       "advanced, shortboard, normal": who("advanced", None, "shortboard", "normal"), "advanced, fish": who("advanced", None, "fish"), "advanced, longboard": who("advanced", None, "longboard"),
       "expert": who("expert"), "expert goofy, longboard, normal": who("expert", "goofy", "longboard", "normal")}
ALL = TEN | {"intermediate": who("intermediate"), "intermediate goofy, longboard": who("intermediate", "goofy", "longboard"), "intermediate, shortboard, strong": who("intermediate", None, "shortboard", "strong"), "intermediate, foam": who("intermediate", "regular", "foam")}


def page():
    """The page data as they were at NOW, from the stored run alone. Today's diary is left out: it would change the answers.
    One day gets made-up closures: thunder at 08:00 around Sagres, orange from 10 to 12, red from 14 to 15, and no wind data for Arrifana around 11. The day after is orange from morning to night."""
    raw = json.loads(gzip.decompress((ROOT / f"data/runs/{RUN}.json.gz").read_bytes()))
    zero = raw["sea"]["sagres"]["time"].index(f"{MADE_UP}T00:00")
    for k, v in raw["wind"]["sagres"].items():
        if k.startswith("weather_code"):
            v[zero + 8] = 95
    for k, v in raw["wind"]["arrifana"].items():
        if k.startswith("wind_"):
            v[zero + 9:zero + 14] = [None] * 5              # shorter gaps are filled from the hours beside them
    warn = {"until": "2027-01-03T00:00", "list": [{"area": "FAR", "kind": "waves", "level": c, "from": f"{MADE_UP}T{a}:00", "to": f"{MADE_UP}T{b}:00"} for c, a, b in (("orange", "10", "12"), ("red", "14", "15"))]
            + [{"area": "FAR", "kind": "waves", "level": "orange", "from": f"{ORANGE}T00:00", "to": f"{ORANGE}T23:59"}]}
    keep = build.learn.corrections, build.last_call, trip.settings, session.warnings, build.crowd.learned
    build.learn.corrections = lambda raw, today: {"height": {}, "daily": {}, "quality": {}, "closes": {}, "log": [], "score": None}
    build.last_call, trip.settings, session.warnings = (lambda day: {}), (lambda: {"first": "2026-12-27", "last": "2027-01-10"}), (lambda now=None: warn)
    build.crowd.learned = lambda: {}
    try:
        return json.loads(json.dumps(build.main(NOW, raw=raw, write=False)))
    finally:
        build.learn.corrections, build.last_call, trip.settings, session.warnings, build.crowd.learned = keep


def small(D):
    """Only what recommend() reads."""
    day = lambda d: {k: d[k] for k in ("d", "light", "surf_light", "h", "personal", "current")} | {"picks": {lv: {k: v for k, v in d["picks"][lv].items() if k in ("spots", "why")} for lv in LEVELS},
                                                                                       "best": {lv: {s: d["best"][lv][s][:3] for s in d["picks"][lv]["spots"]} for lv in LEVELS}}
    return {"built": D["built"], "hours": D["hours"], "levels": D["levels"], "people": D["people"], "spots": [{k: s[k] for k in ("id", "name", "drive")} for s in D["spots"]], "days": [day(d) for d in D["days"] if d["d"] in DAYS]}


def questions():
    """[(function, day, arguments)]"""
    singles = [*TEN.values(), {}, None, {"level": "advanced"}, who("advanced", None, "hybrid", "building"), who("advanced", "goofy", "fish", "normal"), who("expert", "regular"), who("expert", None, "fish", "building"), who("beginner", "goofy", None, "strong"), {"level": "alien", "board": "door"}]
    groups = [[who("advanced"), who("advanced", "goofy", "fish")], [who("beginner"), who("advanced"), who("expert")], [who("beginner", "regular", "foam"), who("advanced", "goofy", "longboard", "normal"), who("advanced", "regular", "shortboard", "strong"), who("expert", "goofy", "shortboard")],
              [who("expert"), who("beginner")], [who("advanced", None, "longboard"), who("expert", None, "shortboard")], [who("advanced")], [who("beginner", None, "shortboard"), who("advanced", "regular")]]
    middle = [p for p in ALL.values() if p["level"] == "intermediate"]
    for d in DAYS:
        yield from (("best", d, [p]) for p in singles)
        yield from (("together", d, [g]) for g in groups)
        yield from (("score", d, [p, s, h]) for p in [singles[k] for k in (0, 3, 5, 7, 9)] for s, h in (("arrifana", 10), ("cabanas-velhas", 14), ("tonel", 9), ("ingrina", 13), ("mareta", 11), ("arrifana", 5)))
        yield from (("best", d, [p]) for p in middle)
        yield from (("together", d, [g]) for g in ([who("beginner"), middle[0]], [middle[1], who("advanced", "goofy")], [middle[0], middle[2], who("expert")], [who(lv) for lv in LEVELS]))
        yield from (("score", d, [p, s, h]) for p in middle for s, h in (("arrifana", 10), ("beliche", 14), ("tonel", 9), ("mareta", 11)))


def ask(D):
    R, day = recommend.Recommend(D), {d["d"]: d for d in D["days"]}
    out = []
    for f, d, a in questions():
        got = R.score(a[0], day[d], *a[1:]) if f == "score" else getattr(R, f)(a[0], day[d])
        out.append({"call": f, "day": d, "args": a, "expect": got})
    return out


def rules(D):
    """What must hold whatever the numbers in people.json are."""
    R, spots = recommend.Recommend(D), [s["id"] for s in D["spots"]]
    pick = lambda d, lv: (lambda s: s and (s[0], *d["best"][lv][s[0]][:3]))(d["picks"][lv]["spots"])
    four = lambda x: x and tuple(x[k] for k in ("spot", "from", "to", "score"))
    plain = [who(lv) for lv in LEVELS] + [who("advanced", None, "hybrid", "building"), who("expert", None, "shortboard", "strong"), who("beginner", "goofy", "foam", "strong")]
    check("without preferences, or with the usual ones, everybody gets the call of the day", all((four(R.best(p, d)) or []) == (pick(d, p["level"]) or []) for d in D["days"] for p in plain))
    found = lambda d, lv: next(iter(R._all(R.person({"level": lv}), d)), None)
    H = D["hours"]
    diff = [(d["d"], lv, x, y) for d in D["days"] for lv in LEVELS for x, y in [(found(d, lv), pick(d, lv))] if (x and (x[1], H[x[2]], H[x[3] - 1] + 1, x[4])) != (y or None)]
    check("the twin finds the same beach, hours and score on its own", not diff, diff[:3])
    every = [(d, s, n) for d in D["days"][1::3] for s in spots for n in range(1, len(H), 2)]
    val = lambda p, d, s, n: (lambda x: None if x is None else x[0])(R._hour(R.person(p), d, s, n))
    worse = [(d["d"], s, n, lv, b) for d, s, n in every for lv in LEVELS[1:] for b in BOARDS for v in [[val(who(lv, None, b, a), d, s, n) for a in ARMS[1:]]] if v[0] is not None and not v[0] <= v[1] + 1e-9 <= v[2] + 2e-9]
    check("a stronger paddler never scores lower", not worse, worse[:3])
    P = D["people"]["spots"]
    odd = []
    for d, s, n in every:
        for lv in LEVELS:
            l, r, o = (val(who(lv, x), d, s, n) for x in ("goofy", "regular", None))
            if l is None:
                continue
            left = d["personal"]["left"][R.at[s]]
            if (not P[s]["sure"] or left == 50 or lv == "beginner") and not l == r == o or (left - 50) * (l - r) < -1e-9 or abs(l - r) > 2.5 or lv != "beginner" and 0 < o < 9 and P[s]["sure"] and abs((l + r) / 2 - o) > .1:
                odd.append((d["d"], s, H[n], lv, l, r, o))
    check("goofy and regular differ only where the direction is known, the right way round, by 2.5 points at most", not odd, odd[:3])
    all_ = [who(*x) for x in itertools.product(LEVELS, STANCES, BOARDS, ARMS)]
    wrong = [(d["d"], s, n, p) for d, s, n in every[::3] for p in all_ for x in [val(p, d, s, n)] if x is not None and (not 0 <= x <= 10 or x > 0 and (not d["personal"]["clean"][R.at[s]][n] or (d["h"][s][n][6] == 0 if p["level"] == "beginner" else not P[s]["quality"][p["level"]])))]
    check("scores stay between 0 and 10, and 0 where the level has no business", not wrong, wrong[:3])
    jump, most = {lv: [0, None] for lv in LEVELS[1:]}, {"intermediate": 1.1}      # their curve climbs from nothing to good within 38 cm, a longboard squeezes the steepest part into 12: steep, but no step
    for s, lv, b, st in itertools.product(spots, LEVELS[1:], BOARDS[1:], STANCES[1:]):
        q = R.person(who(lv, st, b))
        v = [R._parts(q, s, f / 100, 13, .3, 950, 30)["raw"] for f in range(20, 500, 2)]
        jump[lv] = max(jump[lv], [max(abs(x - y) for x, y in zip(v, v[1:])), (s, b)], key=lambda x: x[0])
    check("no cliffs: 2 cm more never move anybody's score by more than one point, 1.1 for intermediates (the level itself: up to 0.4, intermediates 0.7)", all(x[0] < most.get(lv, 1) for lv, x in jump.items()), jump)
    print("     steepest:", {lv: (round(x, 2), *at) for lv, (x, at) in jump.items()})
    d = next(d for d in D["days"] if d["d"] == MADE_UP)
    shut = lambda p, s, h: not R._open(R.person(p), d, s, H.index(h))
    check("closed hours are marked: thunder and red for everybody, orange for beginners and intermediates", d["personal"]["closed"]["tonel"][1:9] == "22110020" and d["personal"]["closed"]["amado"][1:9] == "00110020", d["personal"]["closed"])
    check("and only on those days", {x["d"] for x in D["days"] if x["personal"]["closed"]} == {MADE_UP, ORANGE})
    into = [(p, x) for p in all_ for x in [R.best(p, d)] if x and any(shut(p, x["spot"], h) for h in range(x["from"], x["to"]))]
    into += [(g, x) for g in map(list, itertools.combinations_with_replacement(ALL.values(), 2)) for t in [R.together(g, d)] if t for p, x in zip(g, t["people"]) if x["spot"] and any(shut(p, x["spot"], h) for h in range(t["from"], t["to"]))]
    check("no window, alone or together, contains a closed hour or a gap", not into, into[:2])
    learners = [p for p in all_ if p["level"] == "beginner"]
    strong = lambda day, s, h: day["personal"]["pull"].get(s, "")[H.index(h):H.index(h) + 1] == "1"
    marked = [(day, s, n) for day in D["days"] for s, v in day["personal"]["pull"].items() for n, x in enumerate(v) if x == "1"]
    swept = [(day["d"], p, x) for day in D["days"] for p in learners for x in [R.best(p, day)] if x and any(strong(day, x["spot"], h) for h in range(x["from"], x["to"]))]
    swept += [(day["d"], g, x) for day in D["days"] for g in ([who("beginner"), who("advanced")], [who("beginner", None, "shortboard"), who("expert")], [who("beginner"), who("intermediate")]) for t in [R.together(g, day)] if t
              for p, x in zip(g, t["people"]) if p["level"] == "beginner" and x["spot"] and any(strong(day, x["spot"], h) for h in range(t["from"], t["to"]))]
    swept += [(day["d"], s, w) for day in D["days"] for s, w in day["best"]["beginner"].items() if any(strong(day, s, h) for h in range(w[0], w[1]))]
    check("no window for a beginner, alone or together, contains a strong current", marked and not swept, (len(marked), swept[:2]))
    told = [(day["d"], s, n) for day in D["days"] for s, flow in (day["current"] or {}).items() for n, c in enumerate(flow) if c and (c[2] >= 2 and day["h"][s][n][6] > 0) != ((day["d"], s, n) in {(a["d"], b, c_) for a, b, c_ in marked})]
    check("and exactly the hours the page calls strong or dangerous are marked", not told, told[:3])
    check("such an hour keeps its score", all(R.score(who("beginner"), day, s, H[n])["score"] == day["h"][s][n][6] for day, s, n in marked if day["personal"]["closed"].get(s, "0" * 24)[n] == "0"))
    tempting = copy.deepcopy(d)
    for s in spots:                                             # perfect everywhere, also in the closed hours: an average would swallow them
        for r in tempting["h"][s]:
            r[6], r[7], r[8], r[10] = [10.0 if r[1] is not None else 0.0] * 4
    lure = [(q["level"], x) for lv in LEVELS for q in [R.person(who(lv))] for x in R._all(q, tempting) if any(shut(q, x[1], H[n]) for n in range(x[2], x[3]))]
    both = R.together([who("beginner"), who("expert")], tempting)
    check("not even when every hour is rated 10", not lure and both and not any(shut(p, x["spot"], h) for p, x in zip((who("beginner"), who("expert")), both["people"]) for h in range(both["from"], both["to"])), (lure[:2], both))
    storm = next(x for x in D["days"] if x["d"] == ORANGE)
    told = [R.best(p, storm) for p in ALL.values() if p["level"] not in recommend.LEARNING]
    check("on an orange day everybody who may still go is told to look first", all(x["reason"].startswith("Official orange warning, look first") for x in told if x) and any(told), told)
    check("a closed hour says so", R.score(who("advanced", "goofy"), d, "tonel", 14) == {"score": 0, "forecast": 0, "personal": 0, "reason": recommend.SHUT} and R.score(who("beginner"), d, "mareta", 11)["reason"] == recommend.SHUT and R.score(who("advanced"), d, "arrifana", 11) is None)
    for day_, digit, name in ((1, "1", "orange"), (4, "2", "red")):
        d = copy.deepcopy(D["days"][day_ + 1])
        d["personal"]["closed"] = {s: digit * len(H) for s in spots}
        for lv in recommend.LEARNING if digit == "1" else LEVELS:
            d["picks"][lv] = {"spots": [], "why": "Official warning for dangerous waves: nobody goes in."}
        t = R.together([who("beginner"), who("advanced"), who("beginner", None, "longboard")], d)
        if digit == "1":
            check("orange all day: beginners and intermediates stay out whatever their board, the others still get a plan", R.best(who("beginner", None, "shortboard"), d) is None and R.best(who("intermediate"), d) is None and R.best(who("intermediate", "goofy", "longboard"), d) is None and t and [bool(x["spot"]) for x in t["people"]] == [False, True, False] and t["people"][0]["reason"] == d["picks"]["beginner"]["why"], t)
        else:
            check("red all day: nobody goes in, alone or together", t is None and not any(R.best(p, d) for p in all_))
    crews, unfair = [list(c) for c in itertools.combinations(ALL.values(), 3)][::4], []
    for d in D["days"]:
        for g in crews:
            t = R.together(g, d)
            for p, x in zip(g, t["people"] if t else []):
                least = max(D["people"]["group"]["least"], D["people"]["levels"][p["level"]]["least"])
                hours = [val(p, d, x["spot"], H.index(h)) for h in range(t["from"], t["to"])] if x["spot"] else []
                if x["spot"] and (x["score"] < least or min(hours) <= 0) or not x["spot"] and R.best(p, d):
                    unfair.append((d["d"], p, x))
            back = R.together(g[::-1], d)
            if (t and [x["score"] for x in t["people"]]) != (back and [x["score"] for x in back["people"]][::-1]):
                unfair.append((d["d"], "order"))
    check("a group never goes where one of them scores under the minimum or has a closed hour, and the order of names does not matter", not unfair, unfair[:3])


def replay(n=30):
    """The same rules on stored winter days. No crowds and no diary there."""
    spots, H = model.load_spots(), list(range(7, 19))
    P = recommend.constants(spots, {}, {s["id"]: 0 for s in spots}, build.DRIVE_COST, build.MIN_SCORE)
    days = [d for d in sorted(backtest.stored()) if d[5:7] in ("11", "12", "01", "02", "03") and d >= "2021-10"]
    days = days[::max(1, len(days) // n)][:n]
    tally, rows = {k: collections.Counter() for k in ALL}, []
    for key in days:
        out = model.run(backtest.stored()[key])
        t = session.light(key)
        light = [h for h in H if h + .75 >= t["rise"].hour + t["rise"].minute / 60 and h + .5 <= t["set"].hour + t["set"].minute / 60 + 1 / 6]
        D = {"people": P, "spots": spots, "hours": H, "levels": list(LEVELS), "built": "2000-01-01T00:00"}
        day = {"d": key, "light": light, "surf_light": [f"{t[k]:%H:%M}" for k in ("first", "out_by", "dusk")], "h": {s["id"]: [build.cell(out["hours"][s["id"]][h]) for h in H] for s in spots},
               "personal": recommend.hourly(spots, out["hours"], H, light, lambda s, i: None), "picks": {}, "best": {},
               "current": {s["id"]: [None if r["gone"] else [0, 0, currents.WORDS.index(r["current"]["word"]), None] for r in (out["hours"][s["id"]][h] for h in H)] for s in spots}}
        R = recommend.Recommend(D)
        for lv in LEVELS:
            x = R._all(R.person({"level": lv}), day)
            day["picks"][lv], day["best"][lv] = {"spots": [y[1] for y in x[:3]], "why": "Nothing suits."}, {y[1]: [H[y[2]], H[y[3] - 1] + 1, y[4]] for y in x}
        got = {k: R.best(p, day) for k, p in ALL.items()}
        for k, x in got.items():
            tally[k][x["spot"] if x else "-"] += 1
        rows.append((key, out["offshore"]["W3"][12], got))
    for key, sea, got in rows:
        print(f"\n{key}  {sea['hs']:.1f} m {sea['tp'] or 0:.0f} s {sea['dir']:.0f}")
        for k, x in got.items():
            print(f"  {k:<33}" + (f"{x['spot']:<18}{x['from']:02d}-{x['until']} {x['score']:>4}  {x['reason']}" if x else "-"))
    print()
    for k, c in tally.items():
        print(f"{k:<33}" + ", ".join(f"{s} {n}" for s, n in c.most_common(7)))


def main(what=""):
    if what == "replay":
        return replay()
    D = page()
    if what == "write":
        F = small(D)
        CASES.write_text(json.dumps({"about": f"Made by engine/people_check.py from data/runs/{RUN}.json.gz as of {NOW:%Y-%m-%d %H:%M}, default taste, no diary. {MADE_UP} carries made-up closures (thunder at Sagres 08:00, orange 10-12, red 14-15, no wind data at Arrifana around 11), {ORANGE} a made-up orange warning all day, to test closed hours. data is a page with four days, cut down to what recommend() reads. Every case: call, day, args (score: person, spot, clock hour), expect. Scores may differ by 0.05.",
                                     "data": F, "cases": ask(F)}, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
        print("written:", CASES.relative_to(ROOT), f"{CASES.stat().st_size / 1000:.0f} KB")
    F = json.loads(CASES.read_text(encoding="utf-8"))
    check("the stored cases are what a fresh build of that run gives", same(json.loads(json.dumps(small(D))), F["data"], .02), "rules or model changed: run write if that was wanted")
    now = json.loads(json.dumps(ask(F["data"])))
    off = [(x, y["expect"]) for x, y in zip(F["cases"], now) if not same(x["expect"], y["expect"])]
    check(f"all {len(F['cases'])} cases", len(now) == len(F["cases"]) and not off, off[:2])
    rules(D)
    extra = sum(len(json.dumps(x, separators=(",", ":"), ensure_ascii=False).encode()) for x in (D["people"], *(d["personal"] for d in D["days"])))
    check("at most 60 KB more on the page", extra <= 60000, extra)
    print(f"{extra / 1000:.1f} KB more on the page")
    if bad:
        raise SystemExit(f"{len(bad)} checks failed")


def same(a, b, share=0):
    """Equal, numbers within 0.05, or within a share of themselves: Python versions add and round the last digit differently."""
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(a[k], b[k], share) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(same(x, y, share) for x, y in zip(a, b))
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        return abs(a - b) <= max(.0501 if not share else .1001, share * abs(a))
    return a == b


if __name__ == "__main__":
    main(*sys.argv[1:2])
