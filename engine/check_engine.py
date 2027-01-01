"""Self-test of the engine, no network, a few seconds:  python3 engine/check_engine.py

The parts run side by side in processes of their own: as many as CHECK_JOBS says, else one per core. They are printed in the order of PARTS.
python3 engine/check_engine.py physics gates runs only these; without:unchanged all but that one (engine/checks.py runs golden.py on its own).

Each check guards against a fault that once sent, or could have sent, people to the wrong beach. Run it after every change to engine/.
"""
import contextlib, copy, gzip, io, itertools, json, math, os, subprocess, sys, tempfile, traceback
from concurrent.futures import ProcessPoolExecutor
from datetime import date, datetime, timedelta
from pathlib import Path
from unittest.mock import patch

import backtest, beachmap, build, currents, fetch, gate, journal, learn, model, paddle, recommend, session, sets, sizes, terrain, tide, trip, two_sizes

SPOTS = model.load_spots()
VIEWS = json.loads((model.ROOT / "data/geo/exposure.json").read_text(encoding="utf-8"))
MF = "meteofrance_wave"
bad = []


def check(name, ok, detail=""):
    print(f"{'ok  ' if ok else 'FAIL'} {name}{'' if ok else f': {detail}'}")
    if not ok:
        bad.append(name)


def sea(*trains):
    """One hour of the same sea in every wave cell. trains: (height, mean period, from-direction)"""
    c = {"noaa_scale": 1.0, f"wave_height_{MF}": [math.sqrt(sum(h * h for h, _, _ in trains))], f"wave_period_{MF}": [trains[0][1]], f"wave_direction_{MF}": [trains[0][2] % 360]}
    for p, (h, t, d) in zip(("swell_wave", "secondary_swell_wave", "wind_wave"), trains):
        c |= {f"{p}_height_{MF}": [h], f"{p}_period_{MF}": [t], f"{p}_direction_{MF}": [d % 360]}
    return {"waves": {k: c for k in fetch.CELLS}}


def face(spot, *trains):
    off = {"k": 1.0, "peak": model.PEAK}
    return model.breaking(model.arriving(spot, sea(*trains), {"W3": [off], "SW": [off]}, VIEWS[spot["id"]], 0)[0])


def physics():
    turn = max((abs(a - b), s["id"], d, t) for s in SPOTS for t in (6, 12) for f in [[face(s, (2.5, t, d)) for d in range(360)]] for d, (a, b) in enumerate(zip(f, f[1:] + f[:1])))
    check("one degree of swell direction never moves a 2.5 m swell by more than 0.4 m", turn[0] < .4, turn)
    less = [(s["id"], d, t) for s in SPOTS for d in range(0, 360, 15) for t in (5, 8, 11, 14) if not face(s, (1, t, d)) <= face(s, (1.5, t, d)) <= face(s, (4, t, d))]
    check("a higher swell never makes a smaller wave", not less, less[:3])
    less = [(s["id"], d, t2) for s in SPOTS for d in (200, 250, 300, 330) for t2 in (3, 5, 8) for h2 in (.4, 1.5) if face(s, (2, 10, d), (h2, t2, d)) < face(s, (2, 10, d)) - .02]
    check("a second swell on top never makes a smaller wave", not less, less[:3])
    one = model.face_height(2, 12)                                # Komar & Gaughan by hand: 0.39 x 9.81^0.2 x (12 x 2 x 2)^0.4 = 2.90
    check("2 m at 12 s breaks at 2.90 m", abs(one - 2.90 * model.FACE) < .01, one)
    jump = max((abs(model.wind_score(v, v * 1.4, d, s)[0] - model.wind_score(v, v * 1.4, d + 1, s)[0]), s["id"], v, d) for s in SPOTS for v in (5, 15, 30) for d in range(360))
    check("one degree of wind direction never moves the wind score by more than 0.05", jump[0] < .05, jump)
    worse = [(s["id"], d) for s in SPOTS for d in range(0, 360, 45) if model.wind_score(45, 60, d, s)[0] > model.wind_score(15, 20, d, s)[0] + .01]
    check("a gale is never better than a breeze", not worse, worse[:3])
    beach = next(s for s in SPOTS if s["id"] == "amado")
    f = lambda w, bias: model.fit(beach, "advanced", 1.7, 12, w, .5, bias)
    check("a rating stays between 0 and 10 and rises with the wind score", all(0 <= f(w / 50, b) <= f(w / 50 + .02, b) <= 10 for w in range(50) for b in (-2.5, 0, 2.5)))
    check("what we learned never lifts a hopeless hour", f(.02, 2.5) < 1, f(.02, 2.5))
    check("a level that has no business at a spot gets 0", all(model.fit(s, lv, x / 4, 12, 1, .5, 2.5) == 0 for s in SPOTS for lv in model.LEVELS if not s["quality"][lv] for x in range(20)))
    left = {lv: [model.pulled(lv, 10.0, {"word": w}) for w in ("weak", "noticeable", "strong", "dangerous")] for lv in model.LEVELS}
    check("a noticeable current (from .5 m/s) takes 6% off for intermediates, a strong or dangerous one (from .9) 16%, and nothing for the other levels", left.pop("intermediate") == [10, 9.4, 8.4, 8.4] and all(x == [10] * 4 for x in left.values())
          and model.pulled("intermediate", 10.0, None) == 10, left)


def feeds():
    day = backtest.stored()["2026-12-28"]
    def rows(change=lambda raw: None):
        raw = copy.deepcopy(day)
        change(raw)
        return model.run(raw)["hours"]
    lists = lambda raw, part: [(c, k) for c in raw[part].values() for k, v in c.items() if isinstance(v, list) and len(v) == 24 and k != "time"]
    def blank(part, hours, value=None):
        def change(raw):
            for c, k in lists(raw, part):
                for h in hours:
                    c[k][h] = value
        return change
    good = rows()
    sea = lambda *parts, size=1: good["amado"][12] | {"parts": list(parts), "face": size * model.breaking(parts)}
    kj = lambda *parts, size=1: build.incoming_energy(sea(*parts, size=size))
    two = sea((1.2, 9, 290), (1.6, 13, 310))
    check("energy in kJ as the big surf sites count it", (kj((2.5, 14, 300)), kj((1, 8, 300))) == (2400, 130), (kj((2.5, 14, 300)), kj((1, 8, 300))))
    check("two swells add their energy, twice the period is four times the energy", build.incoming_energy(two) == 1100 and kj((1, 16, 300)) == 500, (build.incoming_energy(two), kj((1, 16, 300))))
    check("a calm sea has zero incoming energy", kj() == 0)
    check("a beach with bigger waves than its swell says has their energy too", kj((1.5, 13, 300), size=1.2) == float(f"{1.2 ** 2.5 * 1.025 * 9.81 ** 2 / (16 * math.pi) * (1.5 * 13) ** 2:.2g}"), kj((1.5, 13, 300), size=1.2))
    check("missing waves have no energy reading", build.incoming_energy(two | {"gone": ["wave"]}) is None)
    for part, hours in (("wind", range(8, 18)), ("waves", range(8, 18)), ("wind", range(24)), ("waves", range(24))):
        r = rows(blank(part, hours))
        check(f"no {part} for {len(hours)} hours: no rating at any beach, and it says so", all(x["gone"] and not any(x["fit"].values()) for v in r.values() for x in v[9:17]))
    why = build.why_not({k: [(h, v[h]) for h in range(9, 17)] for k, v in rows(blank("wind", range(24))).items()}, "advanced", SPOTS)
    check("the reason given is the missing feed, not the sea", "missing" in why, why)
    near = lambda r: max(abs(r[k][12]["face"] - good[k][12]["face"]) for k in good)
    for value in (None, -999, 9999):
        r = rows(blank("waves", [12], value))
        check(f"one hour of waves reading {value}: taken from the hour next to it", near(r) < .5 and not r["amado"][12]["gone"], near(r))
        r = rows(blank("wind", [12], value))
        check(f"one hour of wind reading {value}: taken from the hour next to it", all(0 < v[12]["wind"] < 100 for v in r.values()))
    def no_direction(raw):
        for c in raw["waves"].values():
            c[f"swell_wave_direction_{MF}"] = [None] * 24
    check("a swell without a direction is not a flat sea", near(rows(no_direction)) < .8, near(rows(no_direction)))
    def no_key(raw):
        for c in raw["waves"].values():
            for k in [k for k in c if k.endswith("ncep_gfswave016")]:
                del c[k]
    check("a wave model that disappears from the answer does not stop us", bool(rows(no_key)))

    c = {"time": [f"2026-12-24T{h:02d}:00" for h in range(12)]}      # two swells swap places between 06:00 and 09:00
    line = lambda a, b: [a] * 7 + [a + (b - a) / 3, a + (b - a) * 2 / 3] + [b] * 3
    for p, h, t, d in (("swell_wave", 1, line(7, 17), line(114, 302)), ("secondary_swell_wave", .8, line(18, 7), line(302, 122))):
        c |= {f"{p}_height_{MF}": [h] * 12, f"{p}_period_{MF}": t, f"{p}_direction_{MF}": d}
    model.untangle(c)
    check("no invented swell between two that swap places", {*c[f"swell_wave_direction_{MF}"], *c[f"secondary_swell_wave_direction_{MF}"]} == {114, 302, 122}, c)


def one_cell():
    """One wave cell without data must not make the sea smaller: the neighbour steps in, and with none left there is no rating."""
    # Pin the outage replay so a clean clone and later weather runs test the same swell.
    with gzip.open(model.ROOT / "data/runs/2026-12-28T2216.json.gz", "rt", encoding="utf-8") as run:
        raw = json.load(run)
    raw.pop("offshore", None)
    t = raw["sea"]["sagres"]["time"]
    at = range(len(t) - 40, len(t) - 28)
    def blank(cells):
        r = copy.deepcopy(raw)
        for c in cells:
            for k, v in r["waves"][c].items():
                if k != "time" and isinstance(v, list) and len(v) == len(t):
                    for i in at:
                        v[i] = None
        return model.run(r)["hours"]
    full, one, none = model.run(copy.deepcopy(raw))["hours"], blank(["S2"]), blank(["S1", "S2", "S3", "S4", "S5", "S6"])
    with patch.object(model, "hour", wraps=model.hour) as evaluated:
        lazy = model.run(copy.deepcopy(raw), lazy=True)["hours"]
        for spot, start, end in (("arrifana", "09:30", "11:00"), ("tonel", "12:30", "12:30")):
            window = (t, t[24][:10], start, end)
            check(f"{spot} diary samples agree with the full run",
                  learn.mean_at(lazy[spot], *window) == learn.mean_at(full[spot], *window))
        check("two overlapping hours and one point require three model rows", evaluated.call_count == 3)
    check("both size forecasts sample the same hours and gaps",
          two_sizes.at_hours({"hours": lazy}, at) == two_sizes.at_hours({"hours": full}, at)
          and all(x is None for x in two_sizes.at_hours({"hours": none}, at)["salema"]))
    worst = max(abs(one[s][i]["raw_face"] - full[s][i]["raw_face"]) for s in one for i in at)
    check("one wave cell without data never moves a beach by more than 0.3 m", worst <= .3, round(worst, 2))
    check("without any cell off the south coast there is no rating there", all(none["salema"][i]["gone"] for i in at))


def daylight():
    """No sentence and no window we hand out ends after it is time to be out of the water."""
    import re
    call = {"out_by": "17:35"}
    check("the journal clips late calls without rewriting historical hours",
          journal.window(call, 16, 18) == "16:00–17:35" and journal.window(call, 15, 17) == "15–17h"
          and journal.window({}, 16, 18) == "16–18h")
    late = []
    data = json.loads((backtest.ROOT / "data/today.json").read_text(encoding="utf-8")) if (backtest.ROOT / "data/today.json").exists() else {"days": []}
    for D in data["days"]:
        out = D["surf_light"][1]
        for lv, p in D["picks"].items():
            if not isinstance(p, dict) or "spots" not in p:
                continue
            said = [t for x in p.get("plan", {}).values() for line in x["lines"] for t in re.findall(r"to (\d\d:\d\d)", line)] + [x["until"] for x in p.get("plan", {}).values()] + [(p.get("plan_b") or {}).get("until", "00:00")]
            late += [(D["d"], lv, t) for t in said if t > out]
    check("nobody is told to surf after dark", not late, late[:3])


def clocks():
    stamps = lambda first, days, shift: {"time": [(first + timedelta(hours=i)).isoformat(timespec="minutes") for i in range(24 * days)], "x": [first + timedelta(hours=i - shift) for i in range(24 * days)]}
    wrong = []
    for first, shift in ((datetime(2027, 3, 25), 0), (datetime(2026, 10, 20), 1), (datetime(2026, 12, 26), 0), (datetime(2026, 7, 1), 1)):      # "x" is the true UTC hour of each value
        h = fetch.clock(stamps(first, 8, shift), shift * 3600)
        wrong += [t for t, x in zip(h["time"], h["x"]) if x and x != trip.to_utc(datetime.fromisoformat(t))]
    check("a forecast across a clock change keeps Portuguese clock time", not wrong, wrong[:3])
    try:
        from zoneinfo import ZoneInfo
        from datetime import timezone
        z, t = ZoneInfo("Europe/Lisbon"), [datetime(2026, 1, 1) + timedelta(hours=i) for i in range(24 * 365 * 3)]
        check("our clock agrees with the time zone database", all(trip.to_local(u) == u.replace(tzinfo=timezone.utc).astimezone(z).replace(tzinfo=None) for u in t))
    except Exception:                                             # Python on Windows may come without the database
        print("skip the time zone database is not installed")
    hours = lambda first, n: {"time": [(first + timedelta(hours=i)).isoformat(timespec="minutes") for i in range(n)], "x": [(first + timedelta(hours=i)).isoformat(timespec="minutes") for i in range(n)]}
    new, old = datetime(2027, 1, 12), datetime(2027, 1, 11)
    ok = True
    for stale in ("waves", "sea", "wind"):
        d = {p: {"a": hours(old if p == stale else new, 96)} for p in ("waves", "sea", "wind")}
        d = fetch.shared_hours(d, max(datetime.fromisoformat(f["time"][0]) for f in [*d["waves"].values(), *d["sea"].values(), *d["wind"].values()]).date() + timedelta(days=1))
        ok &= all(f["x"] == f["time"] == d["sea"]["a"]["time"] and len(f["x"]) == 72 for p in ("waves", "sea", "wind") for f in d[p].values())
    check("a feed from yesterday is lined up with today's, hour by hour", ok)
    aligned = {p: {"a": hours(old, 48)} for p in ("waves", "sea", "wind")}
    check("two complete aligned days cover the forecast", fetch.shared_hours(aligned, new.date()) == aligned)
    try:
        fetch.shared_hours(aligned, new.date() + timedelta(days=1))
    except fetch.Offline:
        expired = True
    else:
        expired = False
    check("matching timestamps cannot make an expired cache current", expired)

    forecast = date(2027, 1, 15)
    for feed in ("waves", "wind", "sea"):
        cached = {"fetched": new.replace(hour=1).isoformat(), "stale": {feed: old.replace(hour=1).isoformat()}}
        check(f"lead for odds and confidence with cached {feed}",
              build.forecast_lead(cached, forecast, new.date()) == (3 if feed == "sea" else 4))

    published = "28 05:10 28 11:31 28 17:44 28 23:40 29 06:02 29 18:39 30 06:59 30 19:39 31 08:02 31 20:46".split()      # Lagos, tide-forecast.com, read 28 Dec 2026
    got = [e[0] for e in tide.extremes(datetime(2026, 12, 28), datetime(2027, 1, 2))]
    off = max(min(abs((g - datetime(2026, 12, int(d), int(t[:2]), int(t[3:]))).total_seconds()) / 60 for g in got) for d, t in zip(published[::2], published[1::2]))
    check("high and low tide within 10 minutes of the published Lagos times", off <= 10, off)
    z = tide.series([f"2026-12-28T{h:02d}:00" for h in range(24)])
    check("the hourly tide curve peaks where the tide table does", z.index(max(z[:9])) == 5 and z.index(min(z[8:16])) in (11, 12))


def facts():
    ids = [s["id"] for s in SPOTS]
    check("spot ids are unique and there is a cell, a wind site and a view for each", len(set(ids)) == len(ids) and all(s["cell"] in fetch.CELLS and s["wind"] in fetch.WIND_SITES and s["id"] in VIEWS for s in SPOTS))
    odd = [(s["id"], i * 45) for s in SPOTS for i, v in enumerate(s["wind8"]) for a in [abs(model.angdiff(i * 45, s["facing"]))] if a < 45 and v > .5 or a > 140 and v < .5]
    check("wind from the sea is never rated clean, wind from the land never onshore", not odd, odd)
    odd = [s["id"] for s in SPOTS if not (36.9 < s["lat"] < 37.4 and -9.05 < s["lon"] < -8.4 and math.hypot(s["lat"] - s["park"][0], s["lon"] - s["park"][1]) < .02 and 0 < s["drive"] < 90 and 0 <= s["facing"] < 360)]
    check("positions, car parks and drive times are plausible", not odd, odd)


def diary():
    known = {s["id"]: s for s in SPOTS}
    factors = {"height": {"tonel": 1.1}, "daily": {"2026-12-29": {"tonel": 1.2}}}
    check("size adjustments follow the forecast date", model.size_factors(factors, "2026-12-29")["tonel"] == 1.2
          and model.size_factors(factors, "2026-12-30")["tonel"] == 1.1)
    shape = {"spot": "tonel", "date": "2026-12-28", "from": "12:00", "to": "13:00", "shape": "closing"}
    with patch.object(sys, "path", [str(model.ROOT), *sys.path]), patch.object(trip, "now", return_value=datetime(2026, 12, 29)):
        import surf

        def accepts(fields):
            try:
                surf.clean(dict(shape, **fields), known)
            except SystemExit:
                return False
            return True

        import gonow
        check("the go-now rule is off by default", gonow.go_now(known["arrifana"], "advanced", lambda h: 1.6) is None if not gonow.on() else True)
        check("the check from the sand can be logged: look arrival, moved to another known beach",
              accepts({"look": "arrival", "moved_to": "beliche"}) and not accepts({"look": "yes"}) and not accepts({"moved_to": "tonel"}) and not accepts({"moved_to": "nowhere"}))
        for value in (True, False, 0, 1, 3.5, 5, 6):
            expected = type(value) is not bool and 1 <= value <= 5
            check(f"star input {value} has the same rules in both diary formats",
                  accepts({"ratings": {"advanced": value}}) == accepts({"level": "advanced", "stars": value}) == expected)
    sized = {"times": ["2026-12-29T12:00"], "hours": {"tonel": [{"face": 2, "tide": .5}]}}
    check("an unmatched shape leaves the guide limit alone", not learn.limits([shape], sized, known))
    current = dict(shape, date="2026-12-29")
    limit = learn.limits([current], sized, known)
    check("only matched shapes inform the limit", "tonel" in limit and learn.limits([shape, current], sized, known) == limit)
    sighting = [("amado", math.log(1.5), 0, 1, 1)]
    k = learn.posterior(sighting, SPOTS, "height", 1)
    check("a sighting moves its own beach most, its coast a little, others hardly", k["amado"] > 2 * k["cordoama"] > 2 * k["meia-praia"] > 0, {x: round(k[x], 3) for x in ("amado", "cordoama", "meia-praia")})
    old = learn.posterior([("amado", math.log(1.5), 60, 1, -59)], SPOTS, "height", 1)
    check("an old sighting counts less than a new one", old["amado"] < .5 * k["amado"])
    check("no single sighting moves a beach by more than a factor 1.8", max(map(abs, learn.posterior([("amado", 9, 0, 1, 1)], SPOTS, "height").values())) <= math.log(1.8) + 1e-9)
    share = lambda live: [learn.posterior([(s, 1, 0, learn.cam_noise(known[s], live=live), 1)], SPOTS, "height", 1)[s] for s in ("arrifana", "mareta")]
    check("running video moves its spot by about a third, a still by a sixth", all(.28 < x < .38 for x in share(True)) and all(.13 < x < .2 for x in share(False)), (share(True), share(False)))
    look = lambda t, **k: {"spot": "meia-praia", "date": "2026-12-29", "from": t, "to": t, "face_m": 1.0, "source": "cam", **k}
    three = [look("07:50"), look("09:20", live=True, reader="blind"), look("16:42", live=True, reader="blind")]
    def used(day):                                              # share of one day's surprise that a beach takes to a day so many days later
        obs = [("meia-praia", 1, 0, learn.cam_noise(known["meia-praia"], live=bool(o.get("live"))) * learn.carried(o, three, known["meia-praia"], day), 0) for o in three]
        return learn.posterior(obs, SPOTS, "height", day)["meia-praia"]
    check("three webcam looks on one day say much about that day, a third at most about the next and a fifth about later ones", used(0) > .4 and used(1) < .34 and used(3) < .2, (used(0), used(1), used(3)))
    mine = {**look("10:00"), "source": None}
    check("what people report is carried on as before", learn.carried(mine, [mine], known["meia-praia"], 5) == 1)
    check("a webcam reading moves its spot by about a sixth", all(abs(learn.posterior([(s, 1, 0, learn.cam_noise(known[s]), 1)], SPOTS, "quality")[s]) < 1 for s in ("arrifana", "mareta")))
    f = model.ROOT / "data/today.json"
    if f.exists():
        data = json.loads(f.read_text(encoding="utf-8"))
        data["built"] = data["days"][-1]["d"] + "T22:10"
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                build.show(data)
            check("the last evening of a trip still prints a call", True)
        except SystemExit as e:
            check("the last evening of a trip still prints a call", False, e)


def scene_depths():
    with gzip.open(model.ROOT / "data/geo/terrain_heights.json.gz", "rt", encoding="utf-8") as f:
        grid = json.load(f)
    original = copy.deepcopy(grid["beaches"])
    with gzip.open(model.ROOT / "data/geo/cliff_edges.json.gz", "rt") as f:
        cliffs = json.load(f)
    n = grid["n"]
    bad_edges = []
    for key, samples in cliffs.items():
        heights, index = original[key], 0
        for delta, z in zip(samples[::2], samples[1::2], strict=True):
            index += delta
            row, col = divmod(index, 2*n-1)
            a = heights[((row+1)//2)*n + col//2]
            b = heights[(row//2)*n + (col+1)//2]
            if delta <= 0 or abs(a-b) < 70 or not 25 <= min(a,b) <= z <= max(a,b):
                bad_edges.append((key, index))
    check("cliff detail stays between the dry survey posts", cliffs.keys() == original.keys() and not bad_edges, bad_edges[:3])
    terrain.update_sand(grid, {s["id"]: s for s in SPOTS})
    changed = [(a, b) for k, values in grid["beaches"].items() for a, b in zip(original[k], values) if a != b]
    check("scene depth updates stay on submerged shelf", changed and all(-60 < a < -16 and -60 <= b <= -16 for a, b in changed))
    clear = grid["unrocked"]
    check("optical mask stays on the shallow survey", clear["tonel"] and clear.keys() == original.keys()
          and all(-40 < original[k][i] < 14 for k, cells in clear.items() for i in cells))
    check("Beliche has usable sand depths", original["beliche"] != grid["beaches"]["beliche"])


def sessions():
    route = {"h": 10, "text": "west", "current": "strong", "ok": True, "levels": ["expert"]}
    day = {"best": {"expert": {"bay": [8, 12]}}, "current": {"bay": [[0, 0, 2]]}, "paddle": {"expert": {"bay": route}}}
    notes = lambda: build.paddle_notes(day, [10], "expert", "bay")
    check("even windows use the same middle hour as the session plan", notes() == ("west", "strong"))
    route["levels"] = ["advanced"]
    check("a line restricted to another level stays hidden", notes() == ("strong",))
    route.update(levels=["expert"], current="dangerous")
    day["current"]["bay"][0][2] = 3
    check("dangerous currents suppress the line but retain the warning", notes() == ("dangerous",))
    day["paddle"] = {"bay": dict(route, h=16, current="weak")}
    check("a legacy afternoon route cannot override the morning current", notes() == ("Dangerous current",))

    def warning(hold, *words, level="expert", trend=""):
        p = dict(warning=0, thunder=0, trend=trend, paddle={"hold": hold}, alone=False, fog=False, dirty=False, glare=0)
        rows = [(h, {"face": 1, "wind": 5, "current": {"word": word}}) for h, word in enumerate(words, 8)]
        return " ".join(session.watch({"current": 2}, level, p, rows)[:2])
    check("current and advice share one of the two visible warnings", "Strong current. Pick a mark" in warning(.5, "strong", trend="building"))
    check("beginners see the dangerous current without paddle advice", warning(.5, "dangerous", level="beginner") == "Dangerous current.")
    check("a dangerous rip can coincide with little alongshore drift", warning(.1, "dangerous", "dangerous").startswith("Dangerous current."))
    check("a worsening current names its hour", warning(.5, "strong", "dangerous").startswith("Dangerous current at 09:00."))
    check("strong rips are reported even with little drift", warning(.1, "strong", "strong").startswith("Strong current."))
    check("paddling effort cannot upgrade a moderate current", "Strong current" not in warning(.5, "noticeable"))

    log = [{"date": "2026-12-28", "from": "20:30", "to": "24:00", "surfed": True}]
    check("a session ending at midnight counts on its diary day", session.load(log, date(2026, 12, 29)) == {"days": 1, "hours": 3.5})
    S = {s["id"]: s for s in SPOTS}
    row = lambda face, tide_m=0, shape=.2: {"face": face, "parts": [(face / 1.6, 12, 300)], "tide_m": tide_m, "shape": shape}
    out = lambda id, face, z=0: session.way_out(S[id], "advanced", face, z, 11)
    worse = [(s["id"], f) for s in SPOTS for f in (1.2, 1.8, 2.4) if not out(s["id"], f)[1] <= out(s["id"], f + .4)[1]]
    check("bigger surf never makes the paddle out shorter", not worse, worse[:3])
    # Near high tide at neaps, a fraction close to 1 can mean just 30 cm above mean sea level.
    neap = dict(row(2.5, .305), tide=.99, gone=[])
    args = S["amado"], "advanced", neap, [5, 3, 8], 16
    beat = sets.rhythm(neap["parts"], neap["face"])["wave_every"]
    minutes = session.way_out(*args[:2], neap["face"], neap["tide_m"], beat)[1]
    check("wave count and planner use the same tide in metres as the paddle route",
          session.waves(*args) == session.waves(*args, minutes=minutes)
          and recommend.offer(args[0], neap, args[3]) % 100 == round(minutes))
    w = [session.waves(S["beliche"], "advanced", row(1.5), [n, n, n], 14)[0] for n in range(0, 40, 4)]
    check("more surfers never mean more waves for you, alone about 20 an hour", w == sorted(w, reverse=True) and 12 < w[0] < 25, w)
    check("paddling only ever lowers a rating, by the weight at most", all(.8 - 1e-9 <= session.paddle_factor(s, f / 4, t / 4, .2) <= 1 for s in SPOTS for f in range(1, 16) for t in range(5)))
    L = session.light("2026-12-28")
    check("sunrise and sunset within 3 minutes of the feed", abs((L["rise"] - datetime(2026, 12, 28, 7, 48)).total_seconds()) < 200 and abs((L["set"] - datetime(2026, 12, 28, 17, 25)).total_seconds()) < 200, L)
    check("the evening sun blinds at a west beach, never at noon or after dark", session.glare(S["arrifana"], datetime(2026, 12, 28, 16, 30)) > .5 and not session.glare(S["arrifana"], datetime(2026, 12, 28, 12, 0)) and not session.glare(S["arrifana"], datetime(2026, 12, 28, 18, 0)))
    day = copy.deepcopy(backtest.stored()["2026-12-28"])
    for w_ in day["wind"].values():
        w_ |= {f"weather_code_{m}": [95 if h == 12 else 1 for h in range(24)] for m in session.MODELS}
    forecast = model.run(day)
    r = forecast["hours"]
    check("hourly water levels stay in metres above mean sea level", [x["tide_m"] for x in r["amado"]] == list(forecast["sea"]))
    check("no rating in a thunderstorm and the hour after it", not any(any(v[h]["fit"].values()) for v in r.values() for h in (12, 13)) and any(any(v[14]["fit"].values()) for v in r.values()))
    swell = {"face": 1.64, "gone": [], "parts": [(1, 13, 320)]}
    heading, spread = currents.incidence(S["arrifana"], swell)
    check("a single NW swell reaches Arrifana from the right with no between-train spread", 0 < heading < 20 and spread == 0)
    mixed = dict(swell, parts=[(1, 13, 320), (1, 10, 220)])
    arriving = currents.incidence(S["arrifana"], mixed)
    check("the words for a surfer: weak under .5 m/s, noticeable to .9, strong to 1.3, then dangerous; learners stop at noticeable",
          currents.HOLD == (.5, .9, 1.3) and currents.WORDS[currents.LEARN] == "noticeable")
    check("opposing trains widen the incident angle distribution", arriving[1] > 0)
    scene = currents.incidence(S["arrifana"], mixed, scene=True)
    check("a second train keeps its period and share without rotating the local swell",
          scene[:2] == arriving and scene[2][0] == 10 and scene[2][2] == round(10/23, 4))
    sea = {"W3": [(2, 13, 320), (1.5, 12, 310), (1.4, 6, 350), (.4, 5, 130)], "SW": [(2.4, 13, 322)], "S3": [(1, 13, 318)]}
    drawn = currents.swells([S["arrifana"]], {"arrifana": swell}, sea)
    check("the coast map joins what is one swell, keeps a second one and leaves out the rest", [x[0] for x in drawn] == [[2.5, 12.6, 316], [1.4, 6, 350]], drawn)
    check("the coast map says nothing about Atlantic swell at the points in the bays, and a swell that is missing at a point is 0 there",
          drawn[0][1] == [[25, 316], [24, 322], None] and drawn[1][1][1:] == [[0, 350], None], drawn)
    check("no swell on the coast map without wave data", currents.swells([S["arrifana"]], {"arrifana": dict(swell, gone=["wave"])}, {"W3": []}) == [])
    traced = currents.paths()["points"]
    off_mareta = currents.between((2.0, 14, 310))[[q["spot"] for q in traced].index("mareta")]
    check("the coast map's traced points: 700 m off Mareta a 2 m north-westerly comes round the cape from the south-west, at under half its height",
          len(drawn[0][3]) == len(traced) > 50 and 215 <= off_mareta[1] <= 235 and off_mareta[0] < 10, off_mareta)
    check("no inferred heading without wave data", currents.incidence(S["arrifana"], dict(swell, gone=["wave"])) is None)
    open_hour = {"fit": dict.fromkeys(model.LEVELS, 9), "gone": [], "storm": 0, "face": 1}
    rows = [(h, open_hour) for h in (8, 9, 10)]
    rows[1] = (9, dict(open_hour, closed=build.LEARNING))
    check("an orange warning closes the hour for intermediates too, not for advanced", not build.window(rows, "intermediate") and bool(build.window(rows, "advanced")))
    rows[1] = (9, dict(open_hour, closed=("beginner",)))
    check("an hour closed for beginners closes nothing for experts", not build.window(rows, "beginner") and bool(build.window(rows, "expert")))
    rows = [(h, dict(open_hour, ws=.9, current={"word": word})) for h, word in ((8, "weak"), (9, "weak"), (10, "noticeable"), (11, "dangerous"), (12, "weak"))]
    span = lambda *a, **k: (lambda w: w and (w["from"], w["to"]))(build.window(rows, *a, **k))
    check("beginners never get an hour with a current from .5 m/s (noticeable for a surfer), the others do", span("beginner") == (8, 10) and span("beginner", pull=False) == span("intermediate") == span("advanced") == (8, 13), (span("beginner"), span("advanced")))
    check("two hours apart are no session: then the reason is the current", not build.window(rows[2:], "beginner")
          and build.why_not({"mareta": rows[2:]}, "beginner", [S["mareta"]]) == "The current is too strong for beginners.")
    rows = [(h, open_hour) for h in (8, 9, 10)]
    for reason in ({"closed": model.LEVELS}, {"storm": session.STORMY}):
        rows[1] = (9, dict(open_hour, fit=dict.fromkeys(model.LEVELS, 0), **reason))
        check(f"no session across {reason}", not build.window(rows, "expert"))      # group picks: engine/people_check.py
    d = {"list": [{"area": "FAR", "kind": "waves", "level": "orange", "from": "2026-12-31T06:00", "to": "2026-12-31T18:00"}]}
    t = lambda h: datetime(2026, 12, 31, h)
    check("an official warning counts from its first to its last hour", session.warned(d, "waves", t(17), t(19)) == 2 and session.warned(d, "waves", t(18), t(20)) == 0 and session.warned(None, "waves", t(8), t(9)) == 0)
    red = lambda **k: {"list": [dict({"area": "FAR", "kind": "waves", "level": "red", "from": "2026-12-31T06:00", "to": "2026-12-31T18:00"}, **k)]}
    check("a red warning for Beja closes the west coast and only that", build.shut(red(area="BJA"), "west", t(9)) == 3 and build.shut(red(area="BJA"), "south", t(9)) == 0)
    check("a red warning for wind or thunder closes every beach", all(build.shut(red(kind=k), r, t(9)) == 3 for k in ("wind", "thunder") for r in ("west", "sagres", "south")))
    check("orange wind closes nothing, orange waves close the sea for beginners", build.shut(red(kind="wind", level="orange"), "west", t(9)) == 0 and build.shut(d, "south", t(9)) == 2)


def rocks():
    """No line for the way out may lead over a rock that comes near the surface."""
    spots, near, n = json.loads(paddle.FILE.read_text(encoding="utf-8"))["spots"], [], 0
    for s in spots.keys() & terrain.BEACH.keys():
        lat, lon = terrain.BEACH[s]["origin"]
        east = 111320 * math.cos(math.radians(lat))
        stones = [r for r in terrain.BEACH[s]["rocks"] if r["kind"] != "under water"]
        for face, (tide, z) in itertools.product((.8, 1.2, 1.7, 2.3, 3), ((0, -1.5), (.5, -.3), (1, .9))):
            way = (paddle.route(s, {"face": face, "tide": tide}, "2026-12-29T09:00", sea=z, swell=310) or {}).get("line") or []
            way = [((b - lon) * east, (a - lat) * 110960) for a, b in way]
            n += bool(way)
            steps = [(a[0] + (b[0] - a[0]) * i / 20, a[1] + (b[1] - a[1]) * i / 20) for a, b in zip(way, way[1:]) for i in range(21)]
            near += [(s, face, r["xy"], round(d)) for r in stones for d in [min((math.dist(p, q) for p in steps for q in r["outline"]), default=999)] if d < 40]
    check("every line for the way out stays 40 m off every rock", n > 20 and not near, near[:3] or n)


def fitted():
    """The learned sizes and ranges (engine/sizes.json)."""
    if not sizes.ON:
        return print("skip learned sizes are switched off")
    P, known = sizes.P, {s["id"]: s for s in SPOTS}
    check("learned sizes cover every beach", set(P["beach"]) == set(known) == set(P["order"]) and sizes.FILE.stat().st_size < 100_000)
    def at(spot, *trains, t=.5):
        off = {"k": 1.0, "peak": model.PEAK}
        parts = model.arriving(spot, sea(*trains), {"W3": [off], "SW": [off]}, VIEWS[spot["id"]], 0)[0]
        flux = sum(h * h * p for h, p, _ in parts)
        return sizes.fused(spot, model.breaking(parts), parts, sum(h * h * p * p for h, p, _ in parts) / flux if flux else 0, t)
    seas = [(h, p, d) for h in (.5, 1, 2, 3.5, 6) for p in (5, 8, 11, 14) for d in (180, 230, 270, 300, 315, 330, 350)]
    less = [(s["id"], a) for s in SPOTS for a in seas if at(s, (a[0] * 1.3, *a[1:]))[0] < at(s, a)[0] - .01]
    check("a higher swell never makes a smaller wave, with what we learned", not less, less[:3])
    odd = [(s["id"], a, round(k, 2)) for s in SPOTS for a in seas if face(s, a) > .3 for t in (.1, .5, .9) for k in [at(s, a, t=t)[0] / face(s, a)] if not .4 < k < 3]
    check("what we learned stays within x0.4 to x3 of the bare physics", not odd, odd[:3])
    wide = [(s["id"], a, round(z, 2)) for s in SPOTS for a in seas for f, z in [at(s, a)] if f > .5 and not .1 <= z <= .85]
    check("ranges are neither certain nor endless", not wide, wide[:3])
    n = P.get("used", 0) + 1
    move = lambda src, days, spot: sizes.update([{"spot": "amado", "n": n, "gap": math.log(1.4), "sd": sd, "ruler": r, "ruler_sd": rs, "face": 1.3} for y, sd, rs, r in [sizes.reading({"spot": "amado", "source": src, "face_m": 1.8, "by": "x"}, 1.3, "west")]], [(spot, n + days, 1.3)], SPOTS)[0][0]
    check("a video says more than an eye, an eye more than a webcam", move("video", 0, "amado") > move("eye", 0, "amado") > move("cam", 0, "amado") > 0)
    check("a sighting says more about today than tomorrow, tomorrow than next week", move("video", 0, "amado") > move("video", 1, "amado") > move("video", 7, "amado") >= 0)
    check("and more about its own beach than about others", move("video", 0, "amado") > move("video", 0, "cordoama") > move("video", 0, "meia-praia") >= 0)


def beach_maps():
    """data/geo/beachmaps.json is what engine/beachmap.py makes today. A new constant once took the name of the tide: the peaks moved by 10 to 50 m and nobody noticed."""
    check("places on the beach maps are drawn for a tide of -0.4 m and waves of 1.5 m", (beachmap.MID, beachmap.FACE) == (-.4, 1.5), (beachmap.MID, beachmap.FACE))
    with patch.object(beachmap, "wider", return_value=[]):        # the slow part: new sand, no places
        new, old = beachmap.build(), beachmap.load()
    places = lambda m: [*(x["p"] for x in m["peaks"] + m["no"]), m["in"][:2], *([m["stand"][:2]] if m["stand"] else [])]
    check("a fresh build has the same beaches and places", {k: len(places(m)) for k, m in new.items()} == {k: len(places(m)) for k, m in old.items()})
    off = [(k, a, b) for k in new.keys() & old.keys() for a, b in zip(places(new[k]), places(old[k])) if math.dist(a, b) > 1.5]
    check("and puts every peak, rip, rock and way in where the stored map has it", not off, off[:3])
    old_max = [(k, new[k]["max"], old[k]["max"]) for k in new.keys() & old.keys() if any(abs(a - b) > .01 for a, b in zip(new[k]["max"], old[k]["max"]))]
    check("the stored maps carry today's size limits (else: python3 engine/beachmap.py)", not old_max, old_max[:3])


def small_groups():
    """A trip without "advanced" surfers gets its log too, also for days called before their level existed. Nothing is written into shared/."""
    pick = {"mareta": [11, 13, 6.5, .9, "Waist to chest high."]}
    day = {"d": "2026-12-29", "light": list(range(8, 18)), "conf": "high", "swell": [[1.5, 12.0, 310]] * 12, "h": {"tonel": [[1.0, 10, 14, 20, "x", 12.0]] * 12}, "tides": [["05:46", 2.9, "high"]], "sun": ["07:48", "17:25"],
           "surf_light": ["07:33", "17:35", "17:53"], "water": 16, "best": {lv: pick for lv in model.LEVELS}, "picks": {lv: {"spots": ["mareta"]} for lv in model.LEVELS} | {"together": None}}
    seen = {"date": "2026-12-29", "from": "11:00", "to": "12:00", "spot": "mareta", "face_m": 1.0, "ratings": {"intermediate": 4}, "source": "eye", "surfed": True, "approx": False, "shape": "open", "said": .9, "blind": True, "notes": "", "by": "x"}
    for group in (["beginner", "intermediate"], ["intermediate"]):
        with tempfile.TemporaryDirectory() as d, patch.object(journal, "DIR", Path(d) / "days"), patch.object(trip, "settings", return_value={"levels": group}):
            data = {"fetched": "2026-12-29T07:00", "hours": list(range(7, 19)), "days": [day], "spots": SPOTS, "levels": trip.levels()}
            calls = journal.record(data, {"log": [seen], "height": {}}, datetime(2026, 12, 29, 8))
            old = {k: v for k, v in calls["2026-12-29"]["picks"].items() if k != "intermediate"}
            (Path(d) / "days/2026-12-28").mkdir()
            journal.write({"2026-12-28": dict(calls["2026-12-29"], picks=old)} | calls, data, {"log": [seen], "height": {}})
            text, before, index = ((Path(d) / f).read_text(encoding="utf-8") for f in ("days/2026-12-29/README.md", "days/2026-12-28/README.md", "README.md"))
        check(f"the log works for a trip with only {' and '.join(group)}", text.count(":** Mareta 11–13h, 6.5/10") == len(group) and "**Intermediate:**" in text and "**Advanced:**" not in text and "**Intermediate:**" not in before
              and "Call (intermediate)" in index and "| Mareta 11–13h | Mareta 1.0 m 4/5 |" in index and "km/h N | – | – |" in index, (text, before, index))


def live():
    """What was seen on running video reaches the page on its own day only."""
    o = lambda **k: {"date": "2026-12-30", "from": "08:00", "to": "08:10", "spot": "arrifana", "face_m": 1.8, "live": True, "wave_s": 13.5, "crowd": None, **k}
    day = date(2026, 12, 30)
    got = learn.watched([o(), o(**{"from": "09:00", "to": "09:10", "crowd": 16}), o(spot="amado", live=None), o(spot="tonel", date="2026-12-29")], day)
    check("only today's newest look at running video goes to the page, without unknowns", got == {"arrifana": {"date": "2026-12-30", "time": "09:10", "face_m": 1.8, "period_s": 13.5, "people": 16}}, got)
    cams = [c for v in json.loads((model.ROOT / "engine/cams.json").read_text(encoding="utf-8")).values() for c in v]
    check("no camera whose owner forbids it is embedded", all(("youtube" in c["url"]) == c["embed"] and "beachcam" not in c["url"] for c in cams))


def unchanged():
    """The forecast itself, on twelve stored days."""
    got = subprocess.run([sys.executable, str(model.ROOT / "engine/golden.py")], capture_output=True, text=True, env={k: v for k, v in os.environ.items() if k != "SURF_SIZE"})      # on its own: the group's taste must not matter
    check("the forecast has not changed by accident (meant and proven? python3 engine/golden.py write)", got.returncode == 0, (got.stdout or got.stderr)[-300:])


def close_outs():
    """What close-outs seen by the group do to the size at which a beach shuts down."""
    known = {s["id"]: s for s in SPOTS}
    hours = {"arrifana": [{"face": 2.0, "tide": .5, "gone": []} for _ in range(24)]}
    sized = {"hours": hours, "times": [f"2026-12-30T{h:02d}:00" for h in range(24)]}
    look = lambda **k: {"date": "2026-12-30", "from": "10:00", "to": "11:00", "spot": "arrifana", "face_m": 2.0, "source": "cam", **k}
    got = lambda *o: learn.limits(list(o), sized, known).get("arrifana", 1)
    check("a close-out lowers the limit of a beach, open waves raise it", got(look(shape="closing")) < .99 and got(look(shape="open")) > 1.0, (got(look(shape="closing")), got(look(shape="open"))))
    check("a counted look says more than a word", got(look(waves_seen=12, waves_closed=10, waves_open=2)) < got(look(shape="closing")) - .02)
    risk = model.shape(known["arrifana"], hours["arrifana"][0])
    n = round(100 * risk)
    check("counts that match the forecast change nothing", abs(got(look(waves_seen=100, waves_closed=n, waves_open=100 - n)) - 1) < .02, got(look(waves_seen=100, waves_closed=n, waves_open=100 - n)))
    check("waves that only dump on the sand don't move the limit", got(look(waves_seen=9, waves_closed=9, dumps=True)) == 1)
    day = lambda *o: learn.same_day(list(o), sized, known, {}).get("2026-12-30", {}).get("arrifana")
    shut = day(look(live=True, waves_seen=9, waves_closed=6, waves_open=1))
    check("a close-out seen on live video lowers that beach for the same day; mixed, a still or dumps do not",
          shut and shut[0] < 0 and not day(look(live=True, shape="mixed", waves_seen=9, waves_closed=3, waves_open=4)) and not day(look(shape="closing"))
          and not day(look(live=True, shape="closing", dumps=True)), shut)
    check("an open look later that day pulls it back", (day(look(live=True, waves_seen=9, waves_closed=6, waves_open=1), look(**{"from": "12:00", "to": "12:10"}, live=True, waves_seen=9, waves_closed=0, waves_open=8)) or [0])[0] > shut[0])
    f = lambda h, face=2.0, tide=.5: model.today(shut, h, face, tide)
    check("it fades with the hours, the tide and smaller sets, not with bigger ones",
          f(10.5) < f(14) < f(20) < 1 and f(10.5) < f(10.5, tide=.9) and f(10.5) < f(10.5, face=1.4) and f(10.5, face=2.6) == f(10.5) and model.today(None, 10, 2, .5) == 1, (f(10.5), f(14), f(20)))
    c = learn.coast
    check("a beach's own reading that day wins over the coast factor: towards it, never past or against it",
          c(-.1, None, 0) == -.1 and c(-.14, (.07, -.14), 0) == 0 and c(.11, (.18, .11), .03) == .11 and c(-.1, (-.6, -.02), 0) == -.02 and c(-.3, (-.2, -.3), 0) == -.2)


def ranges():
    """The range we state."""
    f = model.at_beach
    check("the range reaches back towards the bare model when our sightings moved it", f(1) == model.AT_BEACH and f(1.4)[0] < .56 and f(1.4)[1] == model.AT_BEACH[1] and f(.7)[1] > 1.7 and f(.7)[0] == model.AT_BEACH[0], (f(1.4), f(.7)))


def trial():
    """The comparison of the two size models (engine/two_sizes.py) on made-up days."""
    with tempfile.TemporaryDirectory() as d:
        t = [f"2026-12-30T{h:02d}:00" for h in range(6, 22)]
        def forecast(hour, first):
            made = f"2026-12-30T{hour:02d}:00"
            values = [first + h - 10 for h in range(6, 22)]
            data = {"made": made, "new": {"beliche": [v+1 for v in values]}, "times": t, "faces": {"beliche": values}}
            (Path(d) / f"{made.replace(':', '')}_x.json").write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")

        forecast(7, 5)
        forecast(10, 9)
        look = {"date": "2026-12-30", "spot": "beliche", "from": "10:00", "to": "11:00"}
        # The available hours straddle midnight but omit 22:00 through 05:00.
        times = ["2026-12-29T21:00", *t]
        earlier = {"made": "2026-12-29T20:00", "times": times, "faces": {"beliche": [2] * len(times)}}
        def prior(start, end, *files):
            return learn.prior_forecast(dict(look, **{"from": start, "to": end}), files, "faces")
        check("a midnight check cannot borrow yesterday's last forecast", prior("00:00", "00:30", earlier) is None)
        check("a partly covered observation cannot be shortened", prior("05:30", "06:30", earlier) is None)
        missing = dict(earlier, made="2026-12-30T08:00", faces={"beliche": [None] * len(times)})
        check("a missing face cannot borrow a nearby value", prior("10:00", "11:00", earlier, missing) is None)
        check("a point uses the nearest hour only when available", prior("05:50", "05:50", earlier) == [2])
        check("same-minute forecasts do not count", prior("08:00", "08:30", earlier, missing) == [2])
        observations = [dict(look, face_m=3.0, source="cam"), dict(look, face_m=0.0, source="video"),
                        dict(look, date="2026-12-27", face_m=1.0)]
        with patch.object(two_sizes, "FORECASTS", Path(d)), patch.object(learn, "entries", return_value=observations):
            got = two_sizes.pairs()
            check("trial keeps flat video, excludes same-minute forecast, end hour and old days",
                  got == [("2026-12-30", "beliche", "video", 0.0, 5.0, 6.0)], got)
            for start, end, expected in [("10:50", "10:50", 10), ("10:30", "11:00", 9), ("10:30", "11:01", 9.5)]:
                observations[:] = [dict(look, **{"from": start, "to": end}, face_m=1.0)]
                got = two_sizes.pairs()
                check(f"trial matches diary at {start} to {end}", got and got[0][-2:] == (expected, expected+1), got)

        with patch.object(build, "ROOT", Path(d)), patch.object(build.share, "me", return_value="test"), \
                patch.object(two_sizes, "second", side_effect=[{"new": {"beliche": [2]}}, {}]):
            now = datetime(2026, 12, 30, 7)
            for height in (1, 3):
                build.snapshot({"times": [t[4]], "hours": {"beliche": [{"face": height, "gone": []}]}}, now)
            saved = json.loads(next((Path(d) / "shared/forecasts").glob("*.json")).read_text(encoding="utf-8"))
            check("same-minute retry preserves both forecasts together", saved.get("new") == {"beliche": [2]}
                  and saved["faces"] == {"beliche": [1]})


def gates():
    """Plan B with a gate (engine/gate.py, on unless SURF_GATE=0): the limits sit where the score crosses 3, plan B is another beach, and off it changes nothing."""
    S = {s["id"]: s for s in SPOTS}
    s, lv = S["arrifana"], "advanced"
    hour = lambda h: {"face": 1.5, "period": 12, "wind": 4, "gust": 7, "wdir": 90, "tide": .5, "trend": 1, "current": None, "ws": model.wind_score(4, 7, 90, s)[0], "h": h}
    hours = [hour(h) for h in range(8, 14)]
    score = lambda **k: model.session(s, lv, hours, 1, 4, **k)
    lim = gate.limits(s, lv, hours, 1, 4)
    up, down = math.exp(gate.STEP), math.exp(-gate.STEP)
    check("the size limits of the gate bracket the score-3 crossing", score() >= 3 and score(size=lim["small"] / 1.5) >= 3 > score(size=lim["small"] / 1.5 * down)
          and score(size=lim["big"] / 1.5) >= 3 > score(size=lim["big"] / 1.5 * up), lim)
    check("the surface limit brackets it too, from the beach's onshore side", score(surface=lim["calm"] + gate.CALM) >= 3 > score(surface=lim["calm"])
          and lim["surface"] == gate.surface(lim["calm"]) and lim["wind"] and model.wind_score(lim["wind"] - 1, (lim["wind"] - 1) * 7 / 4, min(range(8), key=lambda k: s["wind8"][k]) * 45, s)[0] > lim["calm"], lim)
    check("and so does the share of close-outs", score(closing=lim["closing"]) < 3 <= score(closing=lim["closing"] - gate.CLOSING), lim)
    names = {k: v["name"] for k, v in S.items()}
    b = {"spot": "amado", "from": 12, "to": 15, "score": 5.5}
    said = gate.lines("arrifana", 4.2, "15:00", names, lim, b)
    check("a pick under 5 is marginal, the check names plan B and its limits", said[0].startswith("Marginal") and "switch to Amado if sets are under" in said[1]
          and said[2] == "Plan B: Amado 12:00 to 15:00, 5.5/10." and not gate.lines("arrifana", 5.0, "", names, lim, b)[0].startswith("Marginal"), said)
    row = {"fit": {lv: 6.0}, "gone": [], "storm": 0, "face": 1.5}
    rows = {id: [(h, row) for h in range(9, 17)] for id in ("arrifana", "amado", "bordeira")}
    first = build.window(rows["arrifana"], lv)
    other = build.plan_b([S[id] for id in rows], rows, lv, s, first, dict.fromkeys(rows, 0))
    check("plan B is another beach, an hour after the first window starts", other and other["spot"] != "arrifana" and other["from"] >= first["from"] + 1, other)
    got = subprocess.run([sys.executable, "-c", "import gate; print(gate.ON)"], capture_output=True, text=True, cwd=model.ROOT / "engine", env={k: v for k, v in os.environ.items() if k != "SURF_GATE"})
    check("the gate is on by default", got.stdout.strip() == "True", got.stdout + got.stderr)
    off = subprocess.run([sys.executable, "-c", "import gate; print(gate.ON)"], capture_output=True, text=True, cwd=model.ROOT / "engine", env={**os.environ, "SURF_GATE": "0"})
    check("SURF_GATE=0 turns the gate off", off.stdout.strip() == "False", off.stdout + off.stderr)


def whole(on):
    """The data of the whole page and the lines of the call from the last pull, with the gate on or off."""
    now = datetime.fromisoformat(json.loads((model.ROOT / "data/raw/latest.json").read_text(encoding="utf-8"))["fetched"][:13] + ":00")
    with patch.object(gate, "ON", on):
        data = build.main(now=now, write=False)
        data.pop("base", None)
        text = io.StringIO()
        with contextlib.redirect_stdout(text):
            build.show(data)
    return data, text.getvalue().splitlines()


def gated():
    """The whole page with and without the gate: on, it only adds."""
    if not (model.ROOT / "data/raw/latest.json").exists():
        return
    with ProcessPoolExecutor(1) as other:                       # one of the two in another process, at the same time
        off = other.submit(whole, False)
        run = {True: whole(True), False: off.result()}
    strip = lambda x: {k: strip(v) for k, v in x.items() if k != "gate"} if isinstance(x, dict) else [strip(v) for v in x] if isinstance(x, list) else x
    picks = [D["picks"][lv_] for D in run[True][0]["days"] for lv_ in model.LEVELS]
    check("off, nothing of the gate is in the data or the call; on, it only adds", "gate" not in json.dumps(run[False][0]) and strip(run[True][0]) == run[False][0]
          and [x for x in run[True][1] if x not in run[False][1]] and all(x in run[True][1] for x in run[False][1]))
    check("every gated pick has plan B elsewhere or says there is none", any(p.get("gate") for p in picks) and all(
        (p["plan_b"]["spot"] != p["spots"][0] and p["gate"]["lines"][-1].startswith("Plan B: ")) if p["plan_b"] else p["gate"]["lines"][-1].startswith("No plan B") for p in picks if p.get("gate")))


PARTS = (physics, feeds, one_cell, daylight, clocks, facts, diary, scene_depths, sessions, rocks, fitted, trial, beach_maps, small_groups, live, close_outs, ranges, gates, gated, unchanged)


def alone(name):
    """One part in a process of the pool: what it printed and what failed. A part that stops has failed."""
    bad.clear()
    said = io.StringIO()
    with contextlib.redirect_stdout(said):
        try:
            globals()[name]()
        except (Exception, SystemExit) as e:
            traceback.print_exc(file=said)
            check(f"{name} runs to its end", False, repr(e))
    return said.getvalue(), list(bad)


if __name__ == "__main__":
    asked, names = sys.argv[1:], [part.__name__ for part in PARTS]
    unknown = {a.replace("without:", "") for a in asked} - set(names)
    if unknown:
        sys.exit(f"no such part: {', '.join(sorted(unknown))}. There are {', '.join(names)}")
    only = [a for a in asked if not a.startswith("without:")]
    names = [n for n in names if (not only or n in only) and f"without:{n}" not in asked]
    with ProcessPoolExecutor(int(os.environ.get("CHECK_JOBS") or 0) or os.cpu_count()) as pool:
        runs = {n: pool.submit(alone, n) for n in sorted(names, key=lambda n: n not in ("gated", "one_cell", "unchanged"))}      # the long ones first
        for n in names:
            said, wrong = runs[n].result()
            print(said, end="", flush=True)
            bad += wrong
    print(f"\n{len(bad)} failed: {'; '.join(bad)}" if bad else "\nall good")
    sys.exit(bool(bad))
