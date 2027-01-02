"""Self-tests of the engine, without network:  python3 engine/check_engine.py [part ...]

Each guards against a fault that sent, or could have sent, people to the wrong beach. After every change to engine/."""
import contextlib, copy, gzip, io, itertools, json, math, re, subprocess, sys, tempfile, traceback
from concurrent.futures import ProcessPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import backtest, beachmap, board, build, currents, fetch, gate, gonow, journal, learn, model, paddle, recommend, session, sets, terrain, tide, trip, two_sizes

sys.path.append(str(model.ROOT))
import surf

SPOTS = model.load_spots()
S = {s["id"]: s for s in SPOTS}
LEVELS = model.LEVELS
MF = "meteofrance_wave"
bad = []


def check(name, ok, detail=""):
    print(f"ok   {name}" if ok else f"FAIL {name}: {detail}")
    if not ok:
        bad.append(name)


def none(name, wrong):
    """wrong: the cases that break the rule"""
    wrong = list(wrong)
    check(name, not wrong, wrong[:3])


def same(name, *pairs):
    """Every (got, wanted) is equal"""
    none(name, [p for p in pairs if p[0] != p[1]])


def load(name):
    with (gzip.open if name.endswith(".gz") else open)(model.ROOT / name, "rt", encoding="utf-8") as f:
        return json.load(f)


def page():
    """The days of the last page, if there is one"""
    return load("data/today.json") if (model.ROOT / "data/today.json").exists() else None


# ---------- the model ----------
def face(spot, *trains):
    """Size at a beach when every wave cell has this sea. trains: (height, mean period, from-direction)"""
    cell = {"noaa_scale": 1.0, f"wave_height_{MF}": [math.sqrt(sum(h * h for h, _, _ in trains))], f"wave_period_{MF}": [trains[0][1]], f"wave_direction_{MF}": [trains[0][2] % 360]}
    for kind, train in zip(("swell_wave", "secondary_swell_wave", "wind_wave"), trains):
        cell |= {f"{kind}_{what}_{MF}": [x] for what, x in zip(("height", "period", "direction"), (*train[:2], train[2] % 360))}
    off = {"k": 1.0, "peak": model.PEAK}
    return model.breaking(model.arriving(spot, {"waves": dict.fromkeys(fetch.CELLS, cell)}, {"W3": [off], "SW": [off]}, 0)[0])


def physics():
    wind = lambda *a: model.wind_score(*a)[0]
    none("one degree of swell direction never moves a 2.5 m swell by more than 0.4 m",
         [(s["id"], d, t) for s in SPOTS for t in (6, 12) for f in [[face(s, (2.5, t, d)) for d in range(360)]] for d in range(360) if abs(f[d] - f[d - 1]) >= .4])
    none("a higher swell never makes a smaller wave",
         [(s["id"], d, t) for s in SPOTS for d in range(0, 360, 15) for t in (5, 8, 11, 14) if not face(s, (1, t, d)) <= face(s, (1.5, t, d)) <= face(s, (4, t, d))])
    none("a second swell on top never makes a smaller wave",
         [(s["id"], d, t) for s in SPOTS for d in (200, 250, 300, 330) for t in (3, 5, 8) for h in (.4, 1.5) if face(s, (2, 10, d), (h, t, d)) < face(s, (2, 10, d)) - .02])
    one = model.breaking([(2, 12, None)])           # Komar & Gaughan by hand: 0.39 x 9.81^0.2 x (12 x 2 x 2)^0.4
    check("2 m at 12 s breaks at 2.90 m", abs(one - 2.90) < .01, one)
    none("one degree of wind direction never moves the wind score by more than 0.05",
         [(s["id"], v, d) for s in SPOTS for v in (5, 15, 30) for d in range(360) if abs(wind(v, v * 1.4, d, s) - wind(v, v * 1.4, d + 1, s)) >= .05])
    none("a gale is never better than a breeze", [(s["id"], d) for s in SPOTS for d in range(0, 360, 45) if wind(45, 60, d, s) > wind(15, 20, d, s) + .01])
    fit = lambda w, bias: model.fit(S["amado"], "advanced", 1.7, 12, w, .5, bias)
    none("a rating stays between 0 and 10 and rises with the wind score", [(w, b) for w in range(50) for b in (-2.5, 0, 2.5) if not 0 <= fit(w / 50, b) <= fit(w / 50 + .02, b) <= 10])
    check("what we learned never lifts a hopeless hour", fit(.02, 2.5) < 1, fit(.02, 2.5))
    none("a level that has no business at a beach gets 0", [(s["id"], lv, x) for s in SPOTS for lv in LEVELS if not s["quality"][lv] for x in range(20) if model.fit(s, lv, x / 4, 12, 1, .5, 2.5)])
    pulled = lambda lv: [model.pulled(lv, 10.0, {"word": w}) for w in currents.WORDS]
    same("a current takes 6% off for intermediates, a strong one 16%, and nothing for the others", (pulled("intermediate"), [10, 9.4, 8.4, 8.4]), (model.pulled("intermediate", 10.0, None), 10),
         *((pulled(lv), [10] * 4) for lv in LEVELS if lv != "intermediate"))
    none("the range reaches back towards the bare model when our sightings moved it",
         [x for x, ok in ((1, lambda r: r == model.AT_BEACH), (1.4, lambda r: r[0] < .56 and r[1] == model.AT_BEACH[1]), (.7, lambda r: r[1] > 1.7 and r[0] == model.AT_BEACH[0])) if not ok(model.at_beach(x))])


def energy():
    row = model.run(copy.deepcopy(backtest.stored()["2026-12-28"]))["hours"]["amado"][12]
    sea = lambda *parts, size=1: build.incoming_energy(row | {"parts": list(parts), "face": size * model.breaking(parts)})
    same("energy in kJ as the big surf sites count it: two swells add up, twice the period is four times as much", (sea((2.5, 14, 300)), 2400), (sea((1, 8, 300)), 130), (sea((1, 16, 300)), 500),
         (sea((1.2, 9, 290), (1.6, 13, 310)), 1100), (sea(), 0), (build.incoming_energy(row | {"gone": ["wave"]}), None))
    check("a beach with bigger waves than its swell says has their energy too", abs(sea((1.5, 13, 300), size=1.2) / sea((1.5, 13, 300)) - 1.2 ** 2.5) < .05)


def feeds():
    """Holes in the forecast we get"""
    day = backtest.stored()["2026-12-28"]

    def rows(change=lambda raw: None):
        raw = copy.deepcopy(day)
        change(raw)
        return model.run(raw)["hours"]

    def without(part, hours, value=None):
        def change(raw):
            for cell in raw[part].values():
                for k, v in cell.items():
                    if k != "time" and isinstance(v, list) and len(v) == 24:
                        for h in hours:
                            v[h] = value
        return rows(change)

    def no_direction(raw):
        for c in raw["waves"].values():
            c[f"swell_wave_direction_{MF}"] = [None] * 24

    def one_model_less(raw):
        for c in raw["waves"].values():
            for k in [k for k in c if k.endswith("ncep_gfswave016")]:
                del c[k]

    good = rows()
    off = lambda r: max(abs(r[k][12]["face"] - good[k][12]["face"]) for k in good)
    for part, hours in itertools.product(("wind", "waves"), (range(8, 18), range(24))):
        none(f"no {part} for {len(hours)} hours: no rating at any beach, and it says so", [(id, h) for id, v in without(part, hours).items() for h in range(9, 17) if not v[h]["gone"] or any(v[h]["fit"].values())])
    why = build.why_not({k: [(h, v[h]) for h in range(9, 17)] for k, v in without("wind", range(24)).items()}, "advanced", SPOTS)
    check("the reason given is the missing feed, not the sea", "missing" in why, why)
    for value in (None, -999, 9999):
        r = without("waves", [12], value)
        check(f"one hour of waves reading {value}: taken from the hour next to it", off(r) < .5 and not r["amado"][12]["gone"], off(r))
        none(f"one hour of wind reading {value}: taken from the hour next to it", [k for k, v in without("wind", [12], value).items() if not 0 < v[12]["wind"] < 100])
    check("a swell without a direction is not a flat sea", off(rows(no_direction)) < .8)
    check("a wave model that disappears from the answer does not stop us", bool(rows(one_model_less)))

    cell = {"time": [f"2026-12-24T{h:02d}:00" for h in range(12)]}
    line = lambda a, b: [a] * 7 + [a + (b - a) / 3, a + (b - a) * 2 / 3] + [b] * 3
    for kind, height, period, way in (("swell_wave", 1, line(7, 17), line(114, 302)), ("secondary_swell_wave", .8, line(18, 7), line(302, 122))):
        cell |= {f"{kind}_height_{MF}": [height] * 12, f"{kind}_period_{MF}": period, f"{kind}_direction_{MF}": way}
    model.untangle(cell)
    same("no invented swell between two that swap places", ({*cell[f"swell_wave_direction_{MF}"], *cell[f"secondary_swell_wave_direction_{MF}"]}, {114, 302, 122}))


def one_cell():
    """One wave cell without data must not make the sea smaller: the neighbour steps in. With none left there is no rating."""
    raw = load("data/runs/2026-12-28T2216.json.gz")
    raw.pop("offshore", None)
    times = raw["sea"]["sagres"]["time"]
    at = range(len(times) - 40, len(times) - 28)

    def without(*cells, **how):
        r = copy.deepcopy(raw)
        for v in (v for c in cells for k, v in r["waves"][c].items() if k != "time" and isinstance(v, list) and len(v) == len(times)):
            v[at.start:at.stop] = [None] * len(at)
        return model.run(r, **how)["hours"]

    full, one, gone = without(), without("S2"), without(*(c for c in fetch.CELLS if c[0] == "S" and c != "SW"))
    none("one wave cell without data never moves a beach by more than 0.3 m", [(s, i) for s in one for i in at if abs(one[s][i]["raw_face"] - full[s][i]["raw_face"]) > .3])
    check("without any cell off the south coast there is no rating there", all(gone["salema"][i]["gone"] for i in at))
    with patch.object(model, "hour", wraps=model.hour) as worked:
        lazy = without(lazy=True)
        windows = (("arrifana", times, times[24][:10], "09:30", "11:00"), ("tonel", times, times[24][:10], "12:30", "12:30"))
        same("a diary sample reads the same from hours worked out when asked for", *((learn.mean_at(lazy[s], *w), learn.mean_at(full[s], *w)) for s, *w in windows))
        check("and only those hours are worked out", worked.call_count == 3, worked.call_count)
    same("both size forecasts sample the same hours and gaps", (two_sizes.at_hours({"hours": lazy}, at), two_sizes.at_hours({"hours": full}, at)), (two_sizes.at_hours({"hours": gone}, at)["salema"], [None] * len(at)))


def unchanged():
    got = subprocess.run([sys.executable, str(model.ROOT / "engine/golden.py")], capture_output=True, text=True)
    check("the forecast of twelve stored days has not changed by accident (meant and proven? python3 engine/golden.py write)", got.returncode == 0, (got.stdout or got.stderr)[-300:])


# ---------- time and place ----------
def clocks():
    hours = lambda first, n, shift=0: {"time": [(first + timedelta(hours=i)).isoformat(timespec="minutes") for i in range(n)], "x": [first + timedelta(hours=i - shift) for i in range(n)]}
    wrong = []
    for first, shift in ((datetime(2027, 3, 25), 0), (datetime(2026, 10, 20), 1), (datetime(2026, 12, 26), 0), (datetime(2026, 7, 1), 1)):
        feed = fetch.clock(hours(first, 192, shift), shift * 3600)         # x: the true UTC hour of each value
        wrong += [t for t, x in zip(feed["time"], feed["x"]) if x and x != trip.to_utc(datetime.fromisoformat(t))]
    none("a forecast across a clock change keeps Portuguese clock time", wrong)
    same("our clock turns when Portugal's does, at 01:00 UTC", *((trip.to_local(datetime(*t)) - datetime(*t), timedelta(hours=h)) for t, h in
         (((2026, 3, 29, 0), 0), ((2026, 3, 29, 1), 1), ((2026, 10, 25, 0), 1), ((2026, 10, 25, 1), 0), ((2027, 3, 28, 0), 0), ((2027, 3, 28, 1), 1), ((2027, 10, 31, 0), 1), ((2027, 10, 31, 1), 0))))

    old, new = datetime(2027, 1, 11), datetime(2027, 1, 12)
    for stale in ("waves", "sea", "wind"):
        got = fetch.shared_hours({p: {"a": hours(old if p == stale else new, 96)} for p in ("waves", "sea", "wind")}, date(2027, 1, 13))
        same(f"{stale} from yesterday are lined up with the other feeds, hour by hour", *(([t.isoformat(timespec="minutes") for t in got[p]["a"]["x"]], hours(new, 72)["time"]) for p in got), *((got[p]["a"]["time"], hours(new, 72)["time"]) for p in got))
    two_days = {p: {"a": hours(old, 48)} for p in ("waves", "sea", "wind")}
    same("two complete days cover the forecast", (fetch.shared_hours(copy.deepcopy(two_days), new.date()), two_days))
    try:
        fetch.shared_hours(two_days, date(2027, 1, 13))
        check("matching times do not make an expired forecast current", False)
    except fetch.Offline:
        pass
    lead = lambda feed: build.forecast_lead({"fetched": "2027-01-12T01:00", "stale": {feed: "2027-01-11T01:00"}}, date(2027, 1, 15), new.date())
    same("old waves or wind count as a longer way ahead", (lead("waves"), 4), (lead("wind"), 4), (lead("sea"), 3))

    published = "28 05:10 28 11:31 28 17:44 28 23:40 29 06:02 29 18:39 30 06:59 30 19:39 31 08:02 31 20:46".split()      # Lagos, tide-forecast.com
    ours = [e[0] for e in tide.extremes(datetime(2026, 12, 28), datetime(2027, 1, 2))]
    none("high and low tide within 10 minutes of the published times", [(d, t) for d, t in zip(published[::2], published[1::2]) if min(abs(x - datetime.fromisoformat(f"2026-12-{d}T{t}")) for x in ours) > timedelta(minutes=10)])
    z = tide.series([f"2026-12-28T{h:02d}:00" for h in range(24)])
    check("the hourly tide peaks where the tide table does", z.index(max(z[:9])) == 5 and z.index(min(z[8:16])) in (11, 12), z)
    sun = session.light("2026-12-28")
    none("sunrise and sunset within 3 minutes of the feed", [k for k, t in (("rise", "07:48"), ("set", "17:25")) if abs(sun[k] - datetime.fromisoformat(f"2026-12-28T{t}")) > timedelta(seconds=200)])
    glare = lambda h, m=0: session.glare(S["arrifana"], datetime(2026, 12, 28, h, m))
    check("the evening sun blinds at a west beach, never at noon or after dark", glare(16, 30) > .5 and not glare(12) and not glare(18))


def facts():
    same("beach ids are unique", (len(S), len(SPOTS)))
    none("every beach has a cell, a wind site and a view", [s["id"] for s in SPOTS if s["cell"] not in fetch.CELLS or s["wind"] not in fetch.WIND_SITES or s["id"] not in currents.BAYS])
    none("wind from the sea is never rated clean, wind from the land never onshore",
         [(s["id"], 45 * i) for s in SPOTS for i, v in enumerate(s["wind8"]) for a in [abs(model.angdiff(45 * i, s["facing"]))] if a < 45 and v > .5 or a > 140 and v < .5])
    none("positions, car parks and drive times are plausible", [s["id"] for s in SPOTS if not (36.9 < s["lat"] < 37.4 and -9.05 < s["lon"] < -8.4 and 0 < s["drive"] < 90 and 0 <= s["facing"] < 360
         and math.hypot(s["lat"] - s["park"][0], s["lon"] - s["park"][1]) < .02)])
    none("no camera whose owner forbids it is embedded", [c["url"] for c in load("engine/cams.json")["cameras"].values() if ("youtube" in c["url"]) != c["embed"] or "beachcam" in c["url"]])
    most = lambda s: [s["max_face"][lv] if lv == "beginner" else min(s["max_face"][lv], max((c["face_max"] for c in paddle.BEACHES[s["id"]]["channels"] if not c.get("hidden") and c["type"] == "fixed"), default=99)) for lv in LEVELS]
    none("the beach maps carry today's size limits (else: correct max in beachmaps.json)", [(s["id"], most(s)) for s in SPOTS if math.dist(most(s), beachmap.load()[s["id"]]["max"]) > .01])


def ground():
    grid, cliffs = load("data/geo/terrain_heights.json.gz"), load("data/geo/cliff_edges.json.gz")
    before, n, wrong = copy.deepcopy(grid["beaches"]), grid["n"], []
    for id, samples in cliffs.items():
        index = 0
        for step, z in zip(samples[::2], samples[1::2]):
            index += step
            row, col = divmod(index, 2 * n - 1)
            a, b = before[id][(row + 1) // 2 * n + col // 2], before[id][row // 2 * n + (col + 1) // 2]
            wrong += [(id, index)] if step <= 0 or abs(a - b) < 70 or not 25 <= min(a, b) <= z <= max(a, b) else []
    none("cliff detail stays between the dry survey posts", wrong + [*(cliffs.keys() ^ before.keys())])
    terrain.update_sand(grid, S)
    moved = {id: [(a, b) for a, b in zip(before[id], now) if a != b] for id, now in grid["beaches"].items()}
    none("new sand depths stay on the submerged shelf", [(id, p) for id, v in moved.items() for p in v if not (-60 < p[0] < -16 and -60 <= p[1] <= -16)])
    check("Beliche has usable sand depths", moved["beliche"])
    clear = grid["unrocked"]
    check("the places without rock lie on the shallow survey", clear["tonel"] and clear.keys() == before.keys() and all(-40 < before[k][i] < 14 for k, cells in clear.items() for i in cells))

    near, ways = [], 0
    for s in paddle.BEACHES.keys() & terrain.BEACH.keys():
        lat, lon = terrain.BEACH[s]["origin"]
        east = 111320 * math.cos(math.radians(lat))
        stones = [r for r in terrain.BEACH[s]["rocks"] if r["kind"] != "under water"]
        for size, (level, z) in itertools.product((.8, 1.2, 1.7, 2.3, 3), ((0, -1.5), (.5, -.3), (1, .9))):
            way = (paddle.route(s, {"face": size, "tide": level}, "2026-12-29T09:00", z, 310, {}) or {}).get("line") or []
            way = [((b - lon) * east, (a - lat) * 110960) for a, b in way]
            steps = [(a[0] + (b[0] - a[0]) * i / 20, a[1] + (b[1] - a[1]) * i / 20) for a, b in zip(way, way[1:]) for i in range(21)]
            ways += bool(way)
            near += [(s, size, r["xy"]) for r in stones if any(math.dist(p, q) < 40 for p in steps for q in r["outline"])]
    none("every line for the way out stays 40 m off every rock", near)
    check("and there are such lines", ways > 20, ways)


# ---------- the water ----------
def water():
    swell = {"face": 1.64, "gone": [], "parts": [(1, 13, 320)]}
    heading, spread = currents.incidence(S["arrifana"], swell)
    check("a single NW swell reaches Arrifana from the right, all from one side", 0 < heading < 20 and spread == 0, (heading, spread))
    two = currents.incidence(S["arrifana"], swell | {"parts": [(1, 13, 320), (1, 10, 220)]})
    check("an opposing swell widens the angles and keeps its period and share", two[1] > 0 and two[2][0] == 10 and two[2][2] == round(10 / 23, 4), two)
    same("a current is weak under .5 m/s, noticeable to .9, strong to 1.3, then dangerous; learners stop at noticeable", (currents.HOLD, (.5, .9, 1.3)), (currents.WORDS[currents.LEARN], "noticeable"))
    at_sea = {"W3": [(2, 13, 320), (1.5, 12, 310), (1.4, 6, 350), (.4, 5, 130)], "SW": [(2.4, 13, 322)], "S3": [(1, 13, 318)]}
    drawn = currents.swells([S["arrifana"]], {"arrifana": swell}, at_sea)
    same("the coast map joins what is one swell, keeps a second one and leaves out the rest", ([x[0] for x in drawn], [[2.5, 12.6, 316], [1.4, 6, 350]]))
    same("it says nothing about Atlantic swell in the bays, and a swell that is missing at a point is 0 there", (drawn[0][1], [[25, 316], [24, 322], None]), (drawn[1][1][1:], [[0, 350], None]))
    blind = swell | {"gone": ["wave"]}
    same("no swell and no heading without wave data", (currents.swells([S["arrifana"]], {"arrifana": blind}, {"W3": []}), []), (currents.incidence(S["arrifana"], blind), None))
    height, way = currents.between(2.0, 14, 310)[[q["spot"] for q in currents.PATHS["points"]].index("mareta")]
    check("off Mareta a 2 m north-westerly comes round the cape from the south-west, at under half its height", 215 <= way <= 235 and height < 10, (height, way))

    out = lambda id, size, z=0: session.way_out(S[id], "advanced", size, z, 11)
    none("bigger surf never makes the paddle out shorter", [(s, f) for s in S for f in (1.2, 1.8, 2.4) if out(s, f)[1] > out(s, f + .4)[1]])
    neap = {"face": 2.5, "parts": [(2.5 / 1.6, 12, 300)], "tide_m": .305, "shape": .2, "tide": .99, "gone": []}      # near high at neaps: almost 1, and only 30 cm above mean sea level
    minutes = session.way_out(S["amado"], "advanced", 2.5, .305, sets.rhythm(neap["parts"], 2.5)["wave_every"])[1]
    same("the planner uses the same tide in metres as the way out", (recommend.offer(S["amado"], neap, [5, 3, 8]) % 100, round(minutes)))
    waves = [session.waves(S["beliche"], "advanced", neap | {"face": 1.5, "parts": [(1.5 / 1.6, 12, 300)], "tide_m": 0}, [n] * 3, 14)[0] for n in range(0, 40, 4)]
    check("more surfers never mean more waves for you, alone about 20 an hour", waves == sorted(waves, reverse=True) and 12 < waves[0] < 25, waves)


# ---------- who may go in ----------
def windows():
    day = copy.deepcopy(backtest.stored()["2026-12-28"])
    for site in day["wind"].values():
        site |= {f"weather_code_{m}": [95 if h == 12 else 1 for h in range(24)] for m in model.WEATHER}
    run = model.run(day)
    same("hourly water levels stay in metres above mean sea level", ([x["tide_m"] for x in run["hours"]["amado"]], list(run["sea"])))
    rated = lambda h: any(any(v[h]["fit"].values()) for v in run["hours"].values())
    same("no rating in a thunderstorm and the hour after it", ([rated(h) for h in (12, 13, 14)], [False, False, True]))

    open_hour = {"fit": dict.fromkeys(LEVELS, 9), "gone": [], "storm": 0, "face": 1, "ws": .9}
    shut = {"fit": dict.fromkeys(LEVELS, 0)}
    for why, middle, closed in (("an orange warning closes the hour for intermediates too, not for advanced", {"closed": build.LEARNING}, ("beginner", "intermediate")),
                                ("an hour closed for beginners is closed for nobody else", {"closed": ("beginner",)}, ("beginner",)),
                                ("a red warning closes it for everybody", {"closed": LEVELS, **shut}, LEVELS), ("a thunderstorm too", {"storm": model.STORMY, **shut}, LEVELS)):
        rows = [(8, open_hour), (9, open_hour | middle), (10, open_hour)]
        same(f"no session across a closed hour: {why}", *((bool(build.window(rows, lv)), lv not in closed) for lv in LEVELS))
    rows = [(h, open_hour | {"current": {"word": word}}) for h, word in enumerate(("weak", "weak", "noticeable", "dangerous", "weak"), 8)]
    span = lambda *a, **k: [build.window(rows, *a, **k)[x] for x in ("from", "to")]
    same("beginners never get an hour with a noticeable current, the others do", (span("beginner"), [8, 10]), (span("beginner", pull=False), [8, 13]), (span("intermediate"), [8, 13]), (span("advanced"), [8, 13]))
    same("two hours apart are no session: then the reason is the current", (build.window(rows[2:], "beginner"), None),
         (build.why_not({"mareta": rows[2:]}, "beginner", [S["mareta"]]), "The current is too strong for beginners."))

    warning = lambda **k: {"list": [{"area": "FAR", "kind": "waves", "level": "red", "from": "2026-12-31T06:00", "to": "2026-12-31T18:00", **k}]}
    at, orange = (lambda h: datetime(2026, 12, 31, h)), warning(level="orange")
    same("an official warning counts from its first to its last hour", (session.warned(orange, "waves", at(17), at(19)), 2), (session.warned(orange, "waves", at(18), at(20)), 0), (session.warned(None, "waves", at(8), at(9)), 0))
    same("a red warning for Beja closes the west coast and only that", (build.shut(warning(area="BJA"), "west", at(9)), 3), (build.shut(warning(area="BJA"), "south", at(9)), 0))
    same("red wind or thunder closes every beach", *((build.shut(warning(kind=k), r, at(9)), 3) for k in ("wind", "thunder") for r in ("west", "sagres", "south")))
    same("orange wind closes nothing, orange waves close the sea for learners", (build.shut(warning(kind="wind", level="orange"), "west", at(9)), 0), (build.shut(orange, "south", at(9)), 2))

    call = {"out_by": "17:35"}
    same("the journal clips late calls", (journal.window(call, 16, 18), "16:00–17:35"), (journal.window(call, 15, 17), "15–17h"), (journal.window({}, 16, 18), "16–18h"))
    late = []
    for D in (page() or {"days": []})["days"]:
        for lv, p in D["picks"].items():
            if isinstance(p, dict) and "spots" in p:
                plans = p.get("plan", {}).values()
                said = [t for x in plans for line in x["lines"] for t in re.findall(r"to (\d\d:\d\d)", line)] + [x["until"] for x in plans] + [(p.get("plan_b") or {}).get("until", "00:00")]
                late += [(D["d"], lv, t) for t in said if t > D["surf_light"][1]]
    none("nobody is told to surf after dark", late)


def warnings():
    """What is said about currents and the way out"""
    def notes(along, level="expert", **route):
        way = {"expert": {"bay": {"h": 10, "text": "west", "current": "strong", "ok": True, "levels": [level], **route}}} if route.get("ok", True) else None
        return build.paddle_notes({"best": {"expert": {"bay": [8, 12]}}, "current": {"bay": [[0, 0, along]]}, **({"paddle": way} if way else {})}, [10], "expert", "bay")
    same("a dangerous current or another level hides the way out and never the current", (notes(2), ("west", "strong")), (notes(2, "advanced"), ("strong",)), (notes(3, current="dangerous"), ("dangerous",)),
         (notes(3, ok=False), ("Dangerous current",)))

    def said(hold, *words, level="expert", trend=""):
        p = dict(warning=0, thunder=0, trend=trend, paddle={"hold": hold}, alone=False, fog=False, dirty=False, glare=0)
        return " ".join(session.watch({"current": 2}, level, p, [(h, {"face": 1, "wind": 5, "current": {"word": word}}) for h, word in enumerate(words, 8)])[:2])
    none("the worst current of the session is named, by its hour if it comes later, and beginners get no paddling advice", [words for words, ok in (
        (said(.5, "strong", trend="building"), lambda x: "Strong current. Pick a mark" in x), (said(.5, "dangerous", level="beginner"), lambda x: x == "Dangerous current."),
        (said(.1, "dangerous", "dangerous"), lambda x: x.startswith("Dangerous current.")), (said(.5, "strong", "dangerous"), lambda x: x.startswith("Dangerous current at 09:00.")),
        (said(.1, "strong", "strong"), lambda x: x.startswith("Strong current.")), (said(.5, "noticeable"), lambda x: "Strong current" not in x)) if not ok(words)])
    same("a session ending at midnight counts on its day", (session.load([{"date": "2026-12-28", "from": "20:30", "to": "24:00", "surfed": True}], date(2026, 12, 29)), {"days": 1, "hours": 3.5}))


def gates():
    """Plan B: the limits sit where the score of the session crosses 3"""
    s, lv, names = S["arrifana"], "advanced", {k: v["name"] for k, v in S.items()}
    hours = [{"face": 1.5, "period": 12, "wind": 4, "gust": 7, "wdir": 90, "tide": .5, "trend": 1, "current": None, "ws": model.wind_score(4, 7, 90, s)[0], "h": h} for h in range(8, 14)]
    score, lim, step = lambda **k: model.session(s, lv, hours, 1, 4, **k), gate.limits(s, lv, hours, 1, 4), math.exp(gate.STEP)
    onshore = min(range(8), key=lambda k: s["wind8"][k]) * 45
    none("one step past a limit of size, surface or close-outs the score is under 3", [what for what, inside, past in (
        ("now", {}, None), ("small", {"size": lim["small"] / 1.5}, {"size": lim["small"] / 1.5 / step}), ("big", {"size": lim["big"] / 1.5}, {"size": lim["big"] / 1.5 * step}),
        ("surface", {"surface": lim["calm"] + gate.CALM}, {"surface": lim["calm"]}), ("closing", {"closing": lim["closing"] - gate.CLOSING}, {"closing": lim["closing"]}))
        if score(**inside) < 3 or past and score(**past) >= 3])
    check("the wind named is the onshore wind at that surface", lim["surface"] == gate.surface(lim["calm"]) and model.wind_score(lim["wind"] - 1, (lim["wind"] - 1) * 7 / 4, onshore, s)[0] > lim["calm"], lim)
    lines = lambda x: gate.lines(x, "15:00", names, lim, {"spot": "amado", "from": 12, "to": 15, "score": 5.5})
    check("a pick under 5 is marginal, and the check names plan B and its limits", lines(4.2)[0].startswith("Marginal") and "switch to Amado if sets are under" in lines(4.2)[1]
          and lines(4.2)[2] == "Plan B: Amado 12:00 to 15:00, 5.5/10." and not lines(5.0)[0].startswith("Marginal"), lines(4.2))
    rows = {id: [(h, {"fit": {lv: 6.0}, "gone": [], "storm": 0, "face": 1.5}) for h in range(9, 17)] for id in ("tonel", "amado", "bordeira")}
    first = build.window(rows["tonel"], lv)
    other = build.plan_b([S[id] for id in rows], rows, lv, S["tonel"], first, dict.fromkeys(rows, 0))
    check("plan B is another beach, an hour after the first window starts", other and other["spot"] != "tonel" and other["from"] >= first["from"] + 1, other)
    picks = [D["picks"][lv] for D in (page() or {"days": []})["days"] for lv in LEVELS if D["picks"][lv].get("gate")]
    none("on the page every gated pick has plan B elsewhere or says there is none",
         [p["spots"] for p in picks if not p["gate"]["lines"][-1].startswith("Plan B: " if p["plan_b"] else "No plan B") or p["plan_b"] and p["plan_b"]["spot"] == p["spots"][0]])
    check("the go-now rule is off by default", gonow.on() or gonow.go_now(s, lv, lambda h: 1.6) is None)


# ---------- what we learn from sightings ----------
def diary():
    entry = {"spot": "tonel", "date": "2026-12-28", "from": "12:00", "to": "13:00", "shape": "closing"}

    def accepted(**more):
        with patch.object(trip, "now", return_value=datetime(2026, 12, 29)):
            try:
                return bool(surf.clean(entry | more, S))
            except SystemExit:
                return False
    same("the log takes a check from the sand and a move to another known beach, and nothing else", (accepted(look="arrival", moved_to="beliche"), True), (accepted(look="yes"), False),
         (accepted(moved_to="tonel"), False), (accepted(moved_to="nowhere"), False))
    same("stars go from 1 to 5, in both ways to write them", *((accepted(**how), good) for v, good in ((True, False), (0, False), (1, True), (3.5, True), (5, True), (6, False)) for how in ({"ratings": {"advanced": v}}, {"level": "advanced", "stars": v})))

    factors = {"height": {"tonel": 1.1}, "daily": {"2026-12-29": {"tonel": 1.2}}}
    same("size adjustments follow the day of the forecast", *((model.size_factors(factors, f"2026-12-{d}")["tonel"], x) for d, x in ((29, 1.2), (30, 1.1))))
    moves = lambda days=0, by=math.log(1.5): learn.posterior([("amado", by, days, 1, 1 - days)], SPOTS, "height", 1)
    k = moves()
    check("a sighting moves its own beach most, its coast a little, others hardly", k["amado"] > 2 * k["cordoama"] > 2 * k["meia-praia"] > 0, k)
    check("an old sighting counts less than a new one", moves(60)["amado"] < .5 * k["amado"])
    check("no single sighting moves a beach by more than a factor 1.8", max(map(abs, learn.posterior([("amado", 9, 0, 1, 1)], SPOTS, "height").values())) <= math.log(1.8) + 1e-9)
    share = lambda spot, live: learn.posterior([(spot, 1, 0, learn.cam_noise(S[spot], live=live), 1)], SPOTS, "height", 1)[spot]
    none("running video moves its beach by about a third, a still by a sixth", [s for s in ("arrifana", "mareta") if not (.28 < share(s, True) < .38 and .13 < share(s, False) < .2)])
    look = lambda t, **more: {"spot": "meia-praia", "date": "2026-12-29", "from": t, "to": t, "face_m": 1.0, "source": "cam", **more}
    three = [look("07:50"), look("09:20", live=True, reader="blind"), look("16:42", live=True, reader="blind")]
    weight = lambda o, day: learn.carried(o, three, S["meia-praia"], day)
    used = lambda day: learn.posterior([("meia-praia", 1, 0, learn.cam_noise(S["meia-praia"], live=bool(o.get("live"))) * weight(o, day), 0) for o in three], SPOTS, "height", day)["meia-praia"]
    check("three webcam looks say much about their day, a third at most about the next and a fifth about later ones", used(0) > .4 and used(1) < .34 and used(3) < .2, [used(d) for d in (0, 1, 3)])
    same("what people report is carried on in full", (weight(look("10:00", source=None), 5), 1))

    day = date(2026, 12, 30)
    seen = lambda **more: {"date": "2026-12-30", "from": "08:00", "to": "08:10", "spot": "arrifana", "face_m": 1.8, "live": True, "wave_s": 13.5, "crowd": None, **more}
    same("only today's newest look at running video goes to the page", (learn.watched([seen(), seen(**{"from": "09:00", "to": "09:10", "crowd": 16}), seen(spot="amado", live=None), seen(spot="tonel", date="2026-12-29")], day),
         {"arrifana": {"date": "2026-12-30", "time": "09:10", "face_m": 1.8, "period_s": 13.5, "people": 16}}))


def close_outs():
    """What close-outs seen by the group do to the size at which a beach shuts down"""
    hour = {"face": 2.0, "tide": .5, "gone": []}
    sized = {"hours": {"arrifana": [hour] * 24}, "times": [f"2026-12-30T{h:02d}:00" for h in range(24)]}
    look = lambda **more: {"date": "2026-12-30", "from": "10:00", "to": "11:00", "spot": "arrifana", "face_m": 2.0, "source": "cam", **more}
    limit = lambda *o: learn.limits(list(o), sized, S).get("arrifana", 1)
    shut, opened, risk = limit(look(shape="closing")), limit(look(shape="open")), round(100 * model.shape(S["arrifana"], hour))
    check("a close-out lowers the limit of a beach, open waves raise it", shut < .99 and opened > 1, (shut, opened))
    check("counted waves say more than a word", limit(look(waves_seen=12, waves_closed=10, waves_open=2)) < shut - .02)
    check("counts that match the forecast change nothing", abs(limit(look(waves_seen=100, waves_closed=risk, waves_open=100 - risk)) - 1) < .02)
    same("waves that only dump on the sand and days without a forecast don't count", (limit(look(waves_seen=9, waves_closed=9, dumps=True)), 1), (limit(look(shape="closing", date="2026-12-29")), 1),
         (limit(look(shape="closing"), look(shape="closing", date="2026-12-29")), shut))

    today = lambda *o: learn.same_day(list(o), sized, S, {}).get("2026-12-30", {}).get("arrifana")
    live = look(live=True, waves_seen=9, waves_closed=6, waves_open=1)
    now = today(live)
    check("a close-out seen on live video lowers that beach for the day", now and now[0] < 0, now)
    none("mixed waves, a still or dumps do not", [x for x in ({"live": True, "shape": "mixed", "waves_seen": 9, "waves_closed": 3, "waves_open": 4}, {"shape": "closing"}, {"live": True, "shape": "closing", "dumps": True}) if today(look(**x))])
    later = today(live, look(**{"from": "12:00", "to": "12:10"}, live=True, waves_seen=9, waves_closed=0, waves_open=8))
    check("an open look later that day pulls it back", (later or [0])[0] > now[0], later)
    f = lambda h, size=2.0, level=.5: model.today(now, h, size, level)
    check("it fades with the hours, the tide and smaller sets, not with bigger ones", f(10.5) < f(14) < f(20) < 1 and f(10.5) < f(10.5, level=.9) and f(10.5) < f(10.5, 1.4) and f(10.5, 2.6) == f(10.5) and model.today(None, 10, 2, .5) == 1)
    same("a beach's own reading that day wins over the coast: towards it, never past or against it", *((learn.coast(*a), want) for *a, want in
         ((-.1, None, 0, -.1), (-.14, (.07, -.14), 0, 0), (.11, (.18, .11), .03, .11), (-.1, (-.6, -.02), 0, -.02), (-.3, (-.2, -.3), 0, -.2))))


def forecasts():
    """What we had said before somebody looked, and the second size model on trial"""
    times = [f"2026-12-30T{h:02d}:00" for h in range(6, 22)]
    made = lambda when, size, t=("2026-12-29T21:00", *times): {"made": when, "times": list(t), "faces": {"beliche": [size] * len(t)}}
    earlier, missing = made("2026-12-29T20:00", 2), made("2026-12-30T08:00", None)
    said = lambda start, end, *files: learn.prior_forecast({"date": "2026-12-30", "spot": "beliche", "from": start, "to": end}, files)
    same("a look is compared with the last forecast before it, for its own hours and never with a gap", (said("00:00", "00:30", earlier), None), (said("05:30", "06:30", earlier), None),
         (said("10:00", "11:00", earlier, missing), None), (said("05:50", "05:50", earlier), 2), (said("08:00", "08:30", earlier, missing), 2))

    look = {"date": "2026-12-30", "spot": "beliche", "from": "10:00", "to": "11:00"}
    with tempfile.TemporaryDirectory() as d, patch.object(two_sizes, "FORECASTS", Path(d)):
        for hour in (7, 10):
            sizes = [h - 5 + (hour == 10) * 4 for h in range(6, 22)]
            data = {"made": f"2026-12-30T{hour:02d}:00", "new": {"beliche": [v + 1 for v in sizes]}, "times": times, "faces": {"beliche": sizes}}
            (Path(d) / f"2026-12-30T{hour:02d}00_x.json").write_text(json.dumps(data, **trip.COMPACT), encoding="utf-8")

        def pairs(*looks):
            with patch.object(learn, "entries", return_value=[look | x for x in looks]):
                return two_sizes.pairs()
        same("a video counts before a webcam, a forecast of the same minute and old days not at all",
             (pairs({"face_m": 3.0, "source": "cam"}, {"face_m": 0.0, "source": "video"}, {"date": "2026-12-27", "face_m": 1.0}), [("2026-12-30", "beliche", "video", 0.0, 5, 6)]))
        same("both forecasts are read for the hours of the look", *((pairs({"from": a, "to": b, "face_m": 1.0})[0][-2:], (x, x + 1)) for a, b, x in (("10:50", "10:50", 10), ("10:30", "11:00", 9), ("10:30", "11:01", 9.5))))
    with tempfile.TemporaryDirectory() as d, patch.object(build, "ROOT", Path(d)), patch.object(two_sizes, "second", side_effect=[{"new": {"beliche": [2]}}, {}]):
        for size in (1, 3):
            build.snapshot({"times": times[4:5], "hours": {"beliche": [{"face": size, "gone": []}]}}, datetime(2026, 12, 30, 7))
        saved = trip.read(next((Path(d) / "shared/forecasts").glob("*.json")))
        same("a retry in the same minute keeps both forecasts together", (saved["new"], {"beliche": [2]}), (saved["faces"], {"beliche": [1]}))
    if (model.ROOT / "data/raw/latest.json").exists():
        raw = model.load()
        with tempfile.TemporaryDirectory() as d, patch.object(two_sizes, "FORECASTS", Path(d)):
            got = two_sizes.second(datetime.fromisoformat(raw["fetched"]), raw["sea"]["sagres"]["time"][30:33]).get("new", {})
        same("an update stores the forecast of the model on trial", ({k: len(v) for k, v in got.items()}, dict.fromkeys(S, 3)))


def logs():
    """A trip without advanced surfers gets its log too, also for days called before their level existed"""
    pick = {"mareta": [11, 13, 6.5, .9, "Waist to chest high."]}
    day = {"d": "2026-12-29", "light": list(range(8, 18)), "conf": "high", "swell": [[1.5, 12.0, 310]] * 12, "h": {"tonel": [[1.0, 10, 14, 20, "x", 12.0]] * 12}, "tides": [["05:46", 2.9, "high"]], "sun": ["07:48", "17:25"],
           "surf_light": ["07:33", "17:35", "17:53"], "water": 16, "best": dict.fromkeys(LEVELS, pick), "picks": {**dict.fromkeys(LEVELS, {"spots": ["mareta"]}), "together": None}}
    seen = {"date": "2026-12-29", "from": "11:00", "to": "12:00", "spot": "mareta", "face_m": 1.0, "ratings": {"intermediate": 4}, "source": "eye", "surfed": True, "approx": False, "shape": "open", "said": .9, "blind": True, "notes": "", "by": "x"}
    diary = {"log": [seen], "height": {}}
    for group in (["beginner", "intermediate"], ["intermediate"]):
        with tempfile.TemporaryDirectory() as d, patch.object(journal, "DIR", Path(d) / "days"), patch.object(trip, "settings", return_value={"levels": group}):
            data = {"fetched": "2026-12-29T07:00", "hours": list(range(7, 19)), "days": [day], "spots": SPOTS, "levels": trip.levels()}
            calls = journal.record(data, diary, datetime(2026, 12, 29, 8))
            call = calls["2026-12-29"]
            (Path(d) / "days/2026-12-28").mkdir()
            journal.write({"2026-12-28": call | {"picks": {k: v for k, v in call["picks"].items() if k != "intermediate"}}} | calls, data, diary)
            text, before, index = ((Path(d) / f).read_text(encoding="utf-8") for f in ("days/2026-12-29/README.md", "days/2026-12-28/README.md", "README.md"))
        check(f"the log works for a trip with only {' and '.join(group)}", text.count(":** Mareta 11–13h, 6.5/10") == len(group) and "**Intermediate:**" in text and "**Advanced:**" not in text and "**Intermediate:**" not in before
              and "Call (intermediate)" in index and "| Mareta 11–13h | Mareta 1.0 m 4/5 |" in index and "km/h N | – | – |" in index, (text, before, index))
    data = page()
    if data:
        data["built"] = data["days"][-1]["d"] + "T22:10"
        with contextlib.redirect_stdout(io.StringIO()) as said:
            build.show(data)
        check("the last evening of a trip still prints a call", said.getvalue())


def messages():
    """The board clears itself: what stays is young, open, rightly named and at most ten"""
    now = datetime(2027, 1, 2, 12, tzinfo=timezone.utc)
    name = lambda hours, topic: f"{now - timedelta(hours=hours):%Y%m%dT%H%M%SZ}-{topic}.md"
    with tempfile.TemporaryDirectory() as folder:
        put = lambda n, text="- State | question\n": (Path(folder) / n).write_text(text)
        stays = ["README.md", name(1, "young"), name(23.9, "last-hour")]
        goes = [name(24, "a-day-old"), name(900, "ancient"), name(-50, "from-the-future"), name(2, "closed"), "no-time.md", "20279999T000000Z-no-date.md"]
        for n in stays + goes:
            put(n, "- State | closed\n" if "closed" in n else "- State | question, not closed\n")
        gone = board.tidy(Path(folder), now)
        same("the board drops old, closed and misnamed posts", (sorted(gone), sorted(goes)), (sorted(p.name for p in Path(folder).iterdir()), sorted(stays)))
        for i in range(300):
            put(name(20 - i / 20, f"flood-{i}"))
        board.tidy(Path(folder), now)
        left = sorted(p.name for p in Path(folder).iterdir())
        same("the board never holds more than ten posts, the newest", (len(left), board.POSTS + 1), (sum("flood-29" in n for n in left), board.POSTS - 1))


PARTS = {f.__name__: f for f in (one_cell, unchanged, physics, energy, feeds, clocks, facts, ground, water, windows, warnings, gates, diary, close_outs, forecasts, logs, messages)}


def run(name):
    """(what the part printed, what failed), in a process of the pool"""
    bad.clear()
    with contextlib.redirect_stdout(io.StringIO()) as said:
        try:
            PARTS[name]()
        except (Exception, SystemExit):
            check(f"{name} runs to its end", False, traceback.format_exc())
    return said.getvalue(), list(bad)


if __name__ == "__main__":
    with ProcessPoolExecutor() as pool:
        failed = []
        for said, wrong in pool.map(run, sys.argv[1:] or PARTS):
            print(said, end="", flush=True)
            failed += wrong
    print(f"\n{len(failed)} failed: {'; '.join(failed)}" if failed else "\nall good")
    sys.exit(bool(failed))
