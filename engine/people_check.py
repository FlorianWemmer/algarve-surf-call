"""Who goes where: recommend.py and recommend.js give the same answers, and nobody is sent into closed hours or a current.  python3 engine/people_check.py

Works on a stored run at a fixed time (RUN, NOW) with made-up warnings, thunder and a gap in the data, default taste and no diary."""
import copy, gzip, itertools, json, os, subprocess, sys
from datetime import datetime
from unittest.mock import patch

os.environ["SURF_DEFAULT_TASTE"] = "1"
import build, currents, model, recommend

ROOT = model.ROOT
RUN, NOW = "2026-12-28T2216", datetime(2026, 12, 28, 22, 16)
MIXED, ORANGE = "2026-12-31", "2027-01-01"      # thunder 08, orange 10-12, red 14-15 and no wind at Arrifana around 11; orange all day
TEMPTING = "2026-12-30"      # MIXED with every hour a 10 and a strong current from 12 to 14: an average would hide the hours nobody may use
DAYS = ("2026-12-29", MIXED, ORANGE, "2027-01-02")
LEVELS, STANCES, BOARDS, ARMS = model.LEVELS, (None, "regular", "goofy"), (None, "shortboard", "fish", "hybrid", "longboard", "foam"), (None, "building", "normal", "strong")
bad = []


def check(name, ok, detail=""):
    print(f"{'ok  ' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")
    if not ok:
        bad.append(name)


def who(level=None, stance=None, board=None, paddle=None):
    return {"level": level, "stance": stance, "board": board, "paddle": paddle}


PEOPLE = [*map(who, LEVELS), who("beginner", None, "shortboard"), who("beginner", "goofy", "foam", "strong"), who("intermediate", "goofy", "longboard"), who("intermediate", None, "shortboard", "strong"),
          who("advanced", "goofy"), who("advanced", "regular", None, "strong"), who("advanced", None, "fish", "building"), who("advanced", None, "longboard"), who("expert", "goofy", "longboard", "normal")]
ODD = [{}, None, {"level": "advanced"}, {"level": "alien", "board": "door"}]


def page():
    """The page's data as they were at NOW."""
    raw = json.loads(gzip.decompress((ROOT / f"data/runs/{RUN}.json.gz").read_bytes()))
    zero = raw["sea"]["sagres"]["time"].index(f"{MIXED}T00:00")
    for k, v in raw["wind"]["sagres"].items():
        if k.startswith("weather_code"):
            v[zero + 8] = 95
    for k, v in raw["wind"]["arrifana"].items():
        if k.startswith("wind_"):
            v[zero + 9:zero + 14] = [None] * 5      # shorter gaps are filled from the hours beside them
    warn = [{"area": "FAR", "kind": "waves", "level": level, "from": a, "to": b} for level, a, b in (
        ("orange", f"{MIXED}T10:00", f"{MIXED}T12:00"), ("red", f"{MIXED}T14:00", f"{MIXED}T15:00"), ("orange", f"{ORANGE}T00:00", f"{ORANGE}T23:59"))]
    with patch.object(build.learn, "corrections", lambda raw, today: {"height": {}, "daily": {}, "quality": {}, "closes": {}, "log": [], "score": None}), \
            patch.object(build.trip, "settings", lambda: {"first": "2026-12-27", "last": "2027-01-10"}), patch.object(build.crowd, "learned", dict), \
            patch.object(build.session, "warnings", lambda now=None: {"until": "2027-01-03T00:00", "list": warn}):
        D = json.loads(json.dumps(build.main(NOW, raw=raw, write=False)))
    D["days"] = [d for d in D["days"] if d["d"] in DAYS]
    tempting = copy.deepcopy(D["days"][1])
    tempting["d"] = TEMPTING
    for s, rows in tempting["h"].items():
        tempting["personal"]["pull"][s] = "".join("01"[12 <= h < 14] for h in D["hours"])
        for r in rows:
            r[6], r[7], r[8], r[10] = [0.0 if r[1] is None else 10.0] * 4
    D["days"].append(tempting)
    return D


TWIN = """
const fs = require("fs"), recommend = require("./engine/recommend.js"), {data, cases} = JSON.parse(fs.readFileSync(0, "utf8"));
const R = recommend(data), day = Object.fromEntries(data.days.map(d => [d.d, d])), before = JSON.stringify(data);
const answers = cases.map(([call, d, who, ...more]) => R[call](who, ...(call === "score" ? [day[d], ...more] : [day[d]])));
console.log(JSON.stringify({answers, changed: JSON.stringify(data) !== before}));
"""


def javascript(D, cases):
    """What recommend.js answers to [(function, day, person or people, spot, hour)]"""
    p = subprocess.run(["node", "-e", TWIN], cwd=ROOT, input=json.dumps({"data": D, "cases": cases}), capture_output=True, text=True, encoding="utf-8")
    if p.returncode:
        raise SystemExit(f"FAIL recommend.js: {p.stderr[-1000:]}")
    return json.loads(p.stdout)


def same(a, b):
    """Equal, numbers within .05: the languages round the last digit differently."""
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(map(same, a, b))
    numbers = all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in (a, b))
    return abs(a - b) <= .0501 if numbers else a == b


def twins(D):
    R, day = recommend.Recommend(D), {d["d"]: d for d in D["days"]}
    groups = [list(g) for g in itertools.combinations(PEOPLE, 2)][::4] + [list(g) for g in itertools.combinations(PEOPLE, 3)][::29] + [PEOPLE[:4], [who("advanced")]]
    cases = [("best", d, p) for d in day for p in PEOPLE + ODD] + [("together", d, g) for d in day for g in groups]
    cases += [("score", d, p, s, h) for d in day for p in PEOPLE[::2] for s, h in (("arrifana", 10), ("arrifana", 5), ("cabanas-velhas", 14), ("tonel", 9), ("beliche", 14), ("mareta", 11))]
    mine = [R.score(p, day[d], *more) if call == "score" else getattr(R, call)(p, day[d]) for call, d, p, *more in cases]
    got = javascript(D, cases)
    off = [(c, a, b) for c, a, b in zip(cases, json.loads(json.dumps(mine)), got["answers"]) if not same(a, b)]
    check(f"recommend.js answers {len(cases)} questions as recommend.py does", not off and not got["changed"], off[:1])


def strong_current(D):
    """The list of all beaches exists in recommend.js only."""
    swept, best = copy.deepcopy(D), {}      # once more with a strong current all day at each day's best beach
    for d in swept["days"]:
        if d["picks"]["beginner"]["spots"]:
            best[d["d"]] = s = d["picks"]["beginner"]["spots"][0]
            d["personal"]["pull"][s] = "1" * len(D["hours"])
            del d["best"]["beginner"][s]
    wrong, told = [], 0
    for data in (D, swept):
        cases = [("rank", d["d"], [who("beginner", None, board)]) for d in data["days"][:len(DAYS)] for board in (None, "shortboard", "longboard")]
        for (_, day, people), rows in zip(cases, javascript(data, cases)["answers"]):
            pull = next(d for d in data["days"] if d["d"] == day)["personal"]["pull"]
            for x in rows:
                flow = "" if x["from"] is None else pull.get(x["spot"], "")[data["hours"].index(x["from"]):data["hours"].index(x["to"] - 1) + 1]
                if data is swept and x["spot"] == best.get(day) and not people[0]["board"]:
                    told += 1
                    wrong += [] if x.get("pull") and not x["ok"] else [(day, x)]
                elif x["ok"] and (x.get("pull") or "1" in flow):
                    wrong.append((day, x))
    check("the list of beaches keeps beginners out of a strong current and says so", told and not wrong, wrong[:2])


def rules(D):
    """What must hold whatever the numbers in people.json are."""
    R, spots, H = recommend.Recommend(D), [s["id"] for s in D["spots"]], D["hours"]
    day, P = {d["d"]: d for d in D["days"]}, D["people"]["spots"]
    real = [day[d] for d in DAYS]
    call = lambda d, lv: next(([s, *d["best"][lv][s][:3]] for s in d["picks"][lv]["spots"]), None)
    odd = [(d["d"], lv, x) for d in real for lv in LEVELS for x in [R.best(who(lv), d)] if (x and [x["spot"], x["from"], x["to"], x["score"]]) != call(d, lv)]
    check("without preferences everybody gets the call of the day", not odd, odd[:3])

    def value(p, d, s, n):
        x = R._hour(R.person(p), d, s, n)
        return None if x is None else x[0]

    some = [(d, s, n) for d in real[::2] for s in spots for n in range(1, len(H), 3)]
    odd = [(d["d"], s, n, lv, b) for d, s, n in some for lv in LEVELS[1:] for b in BOARDS[::2] for v in [[value(who(lv, None, b, a), d, s, n) for a in ARMS[1:]]] if v[0] is not None and sorted(v) != v]
    check("a stronger paddler never scores lower", not odd, odd[:3])
    odd = []
    for d, s, n in some:
        for lv in LEVELS:
            goofy, regular = (value(who(lv, x), d, s, n) for x in ("goofy", "regular"))
            left = d["personal"]["left"][R.at[s]] - 50
            if goofy is not None and (abs(goofy - regular) > 2.5 or left * (goofy - regular) < 0 or (lv == "beginner" or not P[s]["sure"]) and goofy != regular):
                odd.append((d["d"], s, n, lv, goofy, regular))
    check("the stance counts only where the direction is known, the right way round, by 2.5 points at most", not odd, odd[:3])
    everybody = [who(*x) for x in itertools.product(LEVELS, STANCES, BOARDS, ARMS)]
    may = lambda p, d, s, n: d["personal"]["clean"][R.at[s]][n] and (d["h"][s][n][6] if p["level"] == "beginner" else P[s]["quality"][p["level"]])
    odd = [(d["d"], s, n, p) for d, s, n in some[::4] for p in everybody for x in [value(p, d, s, n)] if x is not None and not (0 <= x <= 10 and (x == 0 or may(p, d, s, n)))]
    check("scores stay between 0 and 10, and 0 where the level has no business", not odd, odd[:3])
    steps = {lv: max(abs(a - b) for s in spots for board in BOARDS[1:] for q in [R.person(who(lv, "goofy", board))] for v in [[R._parts(q, s, f / 100, 13, .3, 950, 30)["raw"] for f in range(20, 500, 2)]] for a, b in zip(v, v[1:])) for lv in LEVELS[1:]}
    check("2 cm more never move a score by more than one point, 1.1 for intermediates", all(x < (1.1 if lv == "intermediate" else 1) for lv, x in steps.items()), steps)

    mixed = day[MIXED]
    check("thunder and red close an hour for everybody, orange for beginners and intermediates", mixed["personal"]["closed"]["tonel"][1:9] == "22110020" and mixed["personal"]["closed"]["amado"][1:9] == "00110020", mixed["personal"]["closed"])
    shut = lambda p, d, s, h: not R._open(R.person(p), d, s, H.index(h)) or p["level"] == "beginner" and d["personal"]["pull"].get(s, "")[H.index(h):][:1] == "1"
    plans = [(d, p, {"spot": x[1], "from": H[x[2]], "to": H[x[3] - 1] + 1}) for d in D["days"] for p in everybody[::5] for x in R._all(R.person(p), d)]
    plans += [(d, p, {**x, "from": t["from"], "to": t["to"]}) for d in (day[MIXED], day[ORANGE], day[TEMPTING]) for g in list(itertools.combinations(PEOPLE, 2))[::2] for t in [R.together(list(g), d)] if t for p, x in zip(g, t["people"]) if x["spot"]]
    into = [(d["d"], p, x) for d, p, x in plans if any(shut(p, d, x["spot"], h) for h in range(x["from"], x["to"]))]
    check("no window, alone or together, holds a closed hour, a gap or a strong current for a beginner", plans and not into, into[:2])
    marked = {(d["d"], s, n) for d in real for s, v in d["personal"]["pull"].items() for n, x in enumerate(v) if x == "1"}
    flows = {(d["d"], s, n) for d in real for s, flow in (d["current"] or {}).items() for n, c in enumerate(flow) if c and c[2] >= currents.LEARN and d["h"][s][n][6] > 0}
    check("exactly the hours the page calls too strong for learners are marked", marked and marked == flows, sorted(marked ^ flows)[:3])

    told = [R.best(p, day[ORANGE]) for p in PEOPLE if p["level"] not in recommend.LEARNING]
    check("on an orange day whoever may still go is told to look first", any(told) and all(x["reason"].startswith("Official orange warning, look first") for x in told if x), told)
    for digit, levels in (("1", recommend.LEARNING), ("2", LEVELS)):
        d = copy.deepcopy(day["2027-01-02"])
        d["personal"]["closed"] = {s: digit * len(H) for s in spots}
        for lv in levels:
            d["picks"][lv] = {"spots": [], "why": "Nobody goes in."}
        out, t = [p for p in everybody if p["level"] in levels and R.best(p, d)], R.together([who("beginner"), who("advanced")], d)
        check(f"{'red' if digit == '2' else 'orange'} all day: {', '.join(levels)} stay out, alone or together", not out and (t is None if digit == "2" else t and [bool(x["spot"]) for x in t["people"]] == [False, True]), (out[:1], t))

    unfair = []
    for d, g in itertools.product(real, [list(c) for c in itertools.combinations(PEOPLE, 3)][::12]):
        t, back = R.together(g, d), R.together(g[::-1], d)
        for p, x in zip(g, t["people"] if t else []):
            least = max(D["people"]["group"]["least"], D["people"]["levels"][p["level"]]["least"])
            if x["spot"] and (x["score"] < least or min(value(p, d, x["spot"], H.index(h)) for h in range(t["from"], t["to"])) <= 0) or not x["spot"] and R.best(p, d):
                unfair.append((d["d"], p, x))
        if (t and [x["score"] for x in t["people"]]) != (back and [x["score"] for x in back["people"]][::-1]):
            unfair.append((d["d"], "the order of names matters"))
    check("a group never goes where one of them scores under the minimum, in any order of names", not unfair, unfair[:3])


if __name__ == "__main__":
    data = page()
    twins(data)
    strong_current(data)
    rules(data)
    sys.exit(f"{len(bad)} checks failed" if bad else 0)
