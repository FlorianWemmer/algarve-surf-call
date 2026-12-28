"""How many surfers will be in the water?  python3 engine/crowd.py [fit | check | show 2026-12-31]

    n = surfers in the water at the whole beach, students included, as you would count them by eye from the shore

    n = usual number at the spot x day type x hour x how good the surf is there x how good it is elsewhere

research/crowd_counts*.csv   every count we have. Columns: date, time, spot, surfers (a number, or quiet / some / busy when somebody only said so),
                             source ("eye", or "cam ..." with the name of whoever counted), sees (share of the beach in the picture),
                             face_m and surface as seen in the picture. Add lines or another file, then run "fit".
engine/crowd.json            what the counts taught us, written by "fit". Beaches without counts keep the guides' order, at the level of the counted ones.

Counts are mostly zeros with a few packed days, so they are fitted with a negative binomial, pulled towards the tables
below (the starting beliefs) as long as there are few of them. "check" predicts every day without having seen it and
compares that with the simplest rule, the beach's own median in that half of the year.
"""
import csv, json, math, statistics as st, sys
from datetime import date, datetime, timedelta
from pathlib import Path

import model, tide

ROOT = Path(__file__).resolve().parent.parent
LEARNED = ROOT / "engine/crowd.json"

# Starting beliefs ----------------------------------------------------------------------------------------------------
# (surfers on a good winter weekday around 10-11, number from which the beach feels crowded). Estimates from guides' crowd words, parking,
# peaks and school rules, about twice too high for what our cams show: they only set the order, the counts set the level (LEVEL).
SPOTS = {
    "arrifana": (22, 24), "arrifana-point": (4, 6), "vale-figueira": (2, 12), "bordeira": (8, 28), "carrapateira-left": (3, 6),
    "amado": (15, 30), "cordoama": (9, 32), "castelejo": (8, 15), "ponta-ruiva": (2, 8), "telheiro": (1, 6), "beliche": (12, 14),
    "tonel": (16, 18), "mareta": (10, 18), "martinhal": (3, 14), "barranco": (5, 9), "ingrina": (2, 5), "zavial-point": (12, 8),
    "zavial-beach": (12, 15), "salema": (1, 14), "cabanas-velhas": (3, 10), "burgau": (6, 12), "luz-beach": (6, 10),
    "porto-de-mos": (10, 22), "meia-praia": (14, 40), "vau": (4, 8), "praia-da-rocha": (9, 18),
}
LEVEL, LEVEL_SD, BASE_SD = math.log(.7), .7, .8      # one factor on all of SPOTS, and how far a single spot may lie from its place in the order (logs)
CAM_SEES = .7                     # share of the beach in a picture, where nobody noted it
COUNTERS = {"cam archive": (math.log(.7), .2), "cam west": (0.0, .3), "cam south": (0.0, .3)}      # whoever counted, against the careful count: 64 to 102 on ten shared pictures
SURFACE = {"glassy": .97, "clean": .92, "bumpy": .59, "blown out": .23}      # our usual wind score when a picture looks like that; for days without weather on file
# The course of a winter day, 10-11 = 1. A guess (camera studies elsewhere: fewest at first light). Nearly all counts so far are from 10 to 12.
HOURS = [(7, .2), (8, .5), (9, .8), (10, 1), (11, 1), (12, .9), (13, .8), (14, .9), (15, 1), (16, .9), (17, .5), (18, .05)]
NEW_YEAR = [(8, .2), (9, .35), (10, .6), (11, .85), (12, .9)] + HOURS[6:]       # 1 January starts late, also a guess
PARTS = {"early": (0, 9.5), "after noon": (12.5, 15.5), "evening": (15.5, 24)}      # counts from these hours correct the table; 9:30-12:30 is the yardstick
# Holidays outside summer (first day, last day, how much of them): Portuguese schools, and .4 while only Spain and part of Germany are still off
HOLIDAYS = [("2025-12-17", "2026-01-04", 1), ("2026-02-16", "2026-02-18", 1), ("2026-03-30", "2026-04-10", 1),
            ("2026-12-16", "2027-01-03", 1), ("2027-01-04", "2027-01-10", .4), ("2027-02-08", "2027-02-10", 1), ("2027-03-22", "2027-04-02", 1)]
# Everything else: (start, how unsure). Exponents, or logs of a factor.
EFFECTS = {
    "clean": (3.0, 1.0),          # surfers ~ wind score to this power
    "big": (3.0, 1.0),            # ~ (2 m / face) to this power, above 2 m
    "small": (2.0, 1.0),          # ~ (face / 1 m) to this power, below 1 m
    "low water": (0.0, .7),       # log of the factor at dead low, fading out by mid tide. Not a belief: the counts asked for it
    "elsewhere": (-.3, .3),       # ~ (how much of the coast's usual crowd has good waves elsewhere) to this power: people move to where it works
    "weekend": (math.log(1.6), .3),       # factor on Saturdays, Sundays and public holidays; 1.5 to 2.2 in camera studies elsewhere
    "holidays": (math.log(1.4), .3),      # factor in the holidays, New Year included
    "summer": (math.log(2.5), .5),        # factor in mid-July against mid-January, a smooth wave in between
    **{p: (0.0, .5) for p in PARTS},
}
NEEDS = {s["id"]: s["min_face"] for s in json.loads((ROOT / "engine/spots.json").read_text(encoding="utf-8")) if s.get("min_face")}      # points and reefs that need size
SPREAD = (.15, .2, .3, .4, .55, .75, 1.0, 1.4)      # candidates for the spread of the counts at 5 surfers; small = many zeros and a few packed days
CUT = .15                         # cut off at each end of the range. On unseen weeks this held 83% at Arrifana, 89% in winter, 76% from April to October
WORDS = ("quiet", "some", "busy")


def easter(y):
    a, b, c = y % 19, y // 100, y % 100
    h = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    l = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
    m = (a + 11 * h + 22 * l) // 451
    return date(y, (h + l - 7 * m + 114) // 31, (h + l - 7 * m + 114) % 31 + 1)


def off_work(d):
    """Saturday, Sunday or a public holiday in Portugal."""
    e = easter(d.year)
    return d.weekday() > 4 or (d.month, d.day) in {(1, 1), (4, 25), (5, 1), (6, 10), (8, 15), (10, 5), (11, 1), (12, 1), (12, 8), (12, 25)} or d in (e - timedelta(2), e + timedelta(60))


def holidays(d):
    return max([share for a, b, share in HOLIDAYS if a <= d.isoformat() <= b], default=0)


def course(d, hour):
    return math.log(max(.02, model.lerp(hour, NEW_YEAR if (d.month, d.day) == (1, 1) else HOURS)))


def size(spot, face):
    """(log of how much too small, log of how much too big), 0 in between. Between 1 and 2 m is fine; points need more."""
    need, f = NEEDS.get(spot, 0), max(.25, face)
    return min(0, math.log(f / max(1, need))), min(0, math.log(max(2, 1.3 * need) / f))


def appeal(spot, row):
    """How much of its usual crowd a spot draws at the start values, 0-1. Free of our own taste: wind and size only."""
    small, big = size(spot, row["face"])
    return max(.05, row["ws"]) ** 3 * math.exp(2 * small + 3 * big)


def features(spot, day, hour, now):
    """now: {spot id: that hour's row from model.run()}"""
    d, r = date.fromisoformat(day), now[spot]
    rest = {k: SPOTS[k][0] for k in SPOTS if k != spot and k in now}
    share = sum(n * appeal(k, now[k]) for k, n in rest.items()) / sum(rest.values()) if rest else .4
    small, big = size(spot, r["face"])
    return {"clean": math.log(max(.05, r["ws"])), "big": big, "small": small,
            "low water": max(0, 1 - 2 * r["tide"]), "elsewhere": math.log((share + .1) / .5), "weekend": float(off_work(d)), "holidays": float(holidays(d)),
            "summer": (1 - math.cos(2 * math.pi * (d.timetuple().tm_yday - 15) / 365)) / 2,
            **{p: float(a <= hour < b) for p, (a, b) in PARTS.items()}}


def learned():
    return json.loads(LEARNED.read_text(encoding="utf-8")) if LEARNED.exists() else {}


def expected(spot, day, hour, now, know):
    """(surfers at the whole beach, how unsure that is as a log)"""
    x, eff = features(spot, day, hour, now), know.get("effects", {})
    v = math.log(know.get("usual", {}).get(spot) or SPOTS[spot][0] * know.get("level", math.exp(LEVEL))) + course(date.fromisoformat(day), hour)
    v += sum(eff.get(k, EFFECTS[k][0]) * x[k] for k in EFFECTS)
    return math.exp(max(-6, min(5, v))), know.get("unsure", {}).get(spot) or math.hypot(BASE_SD, know.get("level_unsure", LEVEL_SD))


def steady(k, m):
    """Bigger crowds scatter less in proportion: the spread grows with the number (it is quoted for 5 surfers)."""
    return k * max(.2, m / 5)


def chances(mean, unsure, spread, top=100):
    """Probability of 0, 1, 2 ... surfers: negative binomial, averaged over what we don't know about the mean."""
    out = [0.0] * (top + 1)
    for z, w in ((-1.73, 1 / 6), (0, 2 / 3), (1.73, 1 / 6)):
        m = mean * math.exp(z * unsure - unsure ** 2 / 2)          # keeps the mean where it is
        k = steady(spread, m)
        p = (k / (k + m)) ** k
        for n in range(top + 1):
            out[n] += w * p
            p *= (n + k) / (n + 1) * m / (k + m)
    s = sum(out)
    return [p / s for p in out]


def quantile(ps, q):
    s = 0
    for n, p in enumerate(ps):
        s += p
        if s >= q:
            return n
    return len(ps) - 1


def steps(spot):
    """Up to which number a beach is quiet, and from which it feels crowded."""
    full = SPOTS[spot][1]
    return max(2, round(full / 3)), full


def crowd(spot, day, hour, now, know=None):
    """{"n": expected surfers in the water at the whole beach, "low", "high": eight times out of ten between these,
    "word": quiet / some / busy, "busy": chance that it feels crowded, "guess": True while we have no counts from this beach}

    day "2026-12-31", hour 11 or 10.8, now: {spot id: row of model.run() for that hour} for all spots.
    """
    know = learned() if know is None else know
    m, u = expected(spot, day, hour, now, know)
    ps = chances(m, u, know.get("spread", .75))
    some, full = steps(spot)
    return {"n": round(m), "low": quantile(ps, CUT), "high": quantile(ps, 1 - CUT), "word": WORDS[(m >= some) + (m >= full * .8)],
            "busy": round(sum(ps[full:]), 2), "guess": spot not in know.get("usual", {})}


# Learning ------------------------------------------------------------------------------------------------------------
def counts():
    """Every count on file, once per picture and counter, and the numbers from our own diary."""
    import learn
    rows = {}
    for o in learn.entries():
        if o.get("crowd") is not None and o["spot"] in SPOTS and o.get("source") != "cam":
            mid = sum(int(o[k][:2]) * 60 + int(o[k][3:5]) for k in ("from", "to")) // 2
            rows[o["date"], f"{mid // 60:02d}:{mid % 60:02d}", o["spot"], "eye"] = {"date": o["date"], "time": f"{mid // 60:02d}:{mid % 60:02d}", "spot": o["spot"], "surfers": str(o["crowd"]), "source": "eye",
                                                                                 "sees": "1", "face_m": str(o.get("face_m") or ""), "surface": "clean"}
    for f in sorted((ROOT / "research").glob("crowd_counts*.csv")):
        for r in csv.DictReader(f.open(encoding="utf-8")):
            if r["spot"] in SPOTS and r["surfers"]:
                rows[r["date"], r["time"][:5], r["spot"], r.get("source") or "cam"] = r
    return [rows[k] for k in sorted(rows)]


def seen(r, h):
    """Conditions as the picture shows them, for days whose weather is not on file. The tide can be worked out for any day."""
    if not r.get("face_m") or r.get("surface") not in SURFACE:
        return None
    t0 = datetime.fromisoformat(r["date"])
    z = tide.series([(t0 + timedelta(hours=i)).isoformat(timespec="minutes") for i in range(24)])
    ext = [((t - t0).total_seconds() / 3600, v, k) for t, v, k in tide.extremes(t0 - timedelta(hours=8), t0 + timedelta(hours=32))]
    return {r["spot"]: {"face": float(r["face_m"]), "ws": SURFACE[r["surface"]], "tide": model.tide_state(z, ext, min(23, round(h)))[0]}}


def load():
    """[count with its features, starting value and weight]. Weather comes from the days on file, else from the picture itself."""
    import backtest
    runs, extra, same, lost, data = {}, model.run() if (ROOT / "data/raw/latest.json").exists() else {"times": []}, {}, set(), []
    for r in counts():
        d, h = r["date"], int(r["time"][:2]) + int(r["time"][3:5]) / 60
        if d not in runs and d in backtest.stored():
            runs[d] = (model.run(backtest.stored()[d]), 0)
        elif d not in runs and d + "T00:00" in extra["times"]:       # today or yesterday: the latest forecast pull still holds it
            runs[d] = (extra, extra["times"].index(d + "T00:00"))
        now = {s: v[runs[d][1] + min(23, round(h))] for s, v in runs[d][0]["hours"].items() if s in SPOTS} if d in runs else seen(r, h)
        if not now:
            lost.add(d)
            continue
        some, full = steps(r["spot"])
        said = {"quiet": (0, some - 1), "some": (some, full - 1), "busy": (full, 100)}.get(r["surfers"])
        who = r.get("source") or "cam"
        data.append({"date": d, "spot": r["spot"], "hour": h, "n": None if said else int(float(r["surfers"])), "said": said, "who": who, "forecast": d in runs,
                     "sees": float(r.get("sees") or (CAM_SEES if who.startswith("cam") else 1)), "now": now, "x": features(r["spot"], d, h, now)})
        same[r["spot"], d] = same.get((r["spot"], d), 0) + 1
    if lost:
        print(f"no weather and no size for the counts of {', '.join(sorted(lost))}: left out")
    return [start({**r, "w": same[r["spot"], r["date"]] ** -.5}) for r in data]      # ten pictures of one day are not ten days


def start(r):
    """Adds the logarithm of the count to expect before learning anything."""
    return {**r, "base": math.log(SPOTS[r["spot"]][0] * r["sees"]) + LEVEL + course(date.fromisoformat(r["date"]), r["hour"])
            + sum(EFFECTS[k][0] * r["x"][k] for k in EFFECTS) + COUNTERS.get(r["who"], (0, 0))[0]}


def like(n, m, k):
    k = steady(k, m)
    return math.lgamma(n + k) - math.lgamma(k) - math.lgamma(n + 1) + k * math.log(k / (k + m)) + n * math.log(m / (k + m))


def likely(said, m, k):
    """Number to expect when we only know that it lies in this range."""
    ps = chances(m, 0, k)[said[0]:said[1] + 1]
    return sum(n * p for n, p in enumerate(ps, said[0])) / max(1e-12, sum(ps)) if sum(ps) > 1e-12 else said[0]


def fit(data):
    """Most likely values under the starting beliefs, by Newton steps. Everything is learned as a difference from the tables."""
    import learn
    names = sorted({r["spot"] for r in data}) + list(EFFECTS) + sorted({r["who"] for r in data} & COUNTERS.keys()) + ["level"]
    sd = [BASE_SD if n in SPOTS else LEVEL_SD if n == "level" else (EFFECTS.get(n) or COUNTERS[n])[1] for n in names]
    X = [[1.0 if n in (r["spot"], r["who"], "level") else r["x"].get(n, 0.0) for n in names] for r in data]
    P, best, t = range(len(names)), None, [0.0] * len(names)
    for k in SPREAD:
        for step in range(25):
            H = [[(1 / sd[a] ** 2 if a == b else 0.0) for b in P] for a in P]
            g = [-t[a] / sd[a] ** 2 for a in P]
            for r, x in zip(data, X):
                m = math.exp(max(-6, min(4.6, r["base"] + sum(a * b for a, b in zip(x, t)))))
                n = likely(r["said"], m, k) if r["said"] else r["n"]
                q = steady(k, m)
                e, c = r["w"] * (n - m) * q / (q + m), r["w"] * m * q / (q + m)
                nz = [a for a in P if x[a]]
                for a in nz:
                    g[a] += e * x[a]
                    for b in nz:
                        H[a][b] += c * x[a] * x[b]
            move = learn.solve(H, g)
            t = [a + max(-1, min(1, b)) for a, b in zip(t, move)]
            if max(map(abs, move)) < 1e-3:
                break
        fitv = [math.exp(max(-6, min(4.6, r["base"] + sum(a * b for a, b in zip(x, t))))) for r, x in zip(data, X)]
        score = sum(r["w"] * like(r["n"], m, k) for r, m in zip(data, fitv) if not r["said"]) - sum((a / s) ** 2 for a, s in zip(t, sd)) / 2 - (math.log(k / .5) / .7) ** 2 / 2
        if best is None or score > best[0]:
            best = (score, k, t[:], H)
    _, k, t, H = best
    cov = [learn.solve(H, [float(a == i) for a in P]) for i in P]
    unsure, got, L = {n: math.sqrt(cov[i][i]) for i, n in enumerate(names)}, dict(zip(names, t)), len(names) - 1
    return {"counts": len(data), "days": len({r["date"] for r in data}), "spot_days": {n: len({r["date"] for r in data if r["spot"] == n}) for n in names if n in SPOTS}, "spread": k, "level": round(math.exp(LEVEL + got["level"]), 3), "level_unsure": round(unsure["level"], 2),
            "usual": {n: round(SPOTS[n][0] * math.exp(LEVEL + got["level"] + got[n]), 2) for n in names if n in SPOTS},
            "unsure": {n: round(math.sqrt(cov[i][i] + cov[L][L] + 2 * cov[i][L]), 2) for i, n in enumerate(names) if n in SPOTS},
            "effects": {n: round(EFFECTS[n][0] + got[n], 3) for n in EFFECTS}, "effects_unsure": {n: round(unsure[n], 2) for n in EFFECTS},
            "counters": {n: round(math.exp(COUNTERS[n][0] + got[n]), 2) for n in names if n in COUNTERS}}


# Checking ------------------------------------------------------------------------------------------------------------
def miss(ps, n):
    """Continuous ranked probability score: like the absolute miss, but it also rewards an honest range. Lower is better."""
    s = c = 0
    for i, p in enumerate(ps):
        c += p
        s += (c - (i >= n)) ** 2
    return s


def check(data, block=1):
    """Every day (or run of days) predicted without having seen it."""
    group = {d: date.fromisoformat(d).toordinal() // block for d in {r["date"] for r in data}}
    warm, out = lambda r: r["date"][5:7] in ("04", "05", "06", "07", "08", "09", "10"), []
    for g in sorted(set(group.values())):
        train, test = [r for r in data if group[r["date"]] != g], [r for r in data if group[r["date"]] == g]
        know = fit(train)
        for r in test:
            scale = lambda q: q["sees"] * know["counters"].get(q["who"], 1)
            m, u = expected(r["spot"], r["date"], r["hour"], r["now"], know)
            some, full = steps(r["spot"])
            if r["said"]:
                out.append({**r, "mean": m, "word": 0 if not r["said"][0] else 1 if r["said"][1] < 100 else 2, "said_word": (m >= some) + (m >= full * .8)})
                continue
            m *= scale(r)
            ps = chances(m, u, know["spread"])
            own = [q["n"] / scale(q) * scale(r) for q in train if q["spot"] == r["spot"] and not q["said"] and warm(q) == warm(r)] or [0]
            hist = [0.0] * 101
            for n in own:
                hist[min(100, round(n))] += 1 / len(own)
            word = lambda v, room=1: (v >= some * scale(r)) + (v >= full * scale(r) * room)
            a = math.ceil(some * scale(r))
            out.append({**r, "mean": m, "mid": quantile(ps, .5), "median": round(st.median(own)), "crps": miss(ps, r["n"]), "crps0": miss(hist, r["n"]), "in": quantile(ps, CUT) <= r["n"] <= quantile(ps, 1 - CUT),
                        "word": word(r["n"]), "said_word": word(m, .8), "word0": word(st.median(own)), "p": sum(ps[a:]), "p0": sum(hist[a:])})
    return out


def table(out):
    av = lambda rows, f: sum(f(r) * r["w"] ** 2 for r in rows) / sum(r["w"] ** 2 for r in rows)
    print(f"{'':<16}{'counts':>7}{'days':>6} | {'miss, median':>13}{'ours':>6} | {'score, own past':>16}{'ours':>6} | {'word, median':>13}{'ours':>6} | in range")
    num = [r for r in out if not r["said"]]
    for s in ["forecast days", "picture days", "winter", "warm half"] + sorted({r["spot"] for r in num}):
        rows = [r for r in num if (r["forecast"] if s == "forecast days" else not r["forecast"] if s == "picture days" else r["spot"] == s if s in SPOTS else (r["date"][5:7] in ("11", "12", "01", "02", "03")) == (s == "winter"))]
        if rows:
            print(f"{s:<16}{len(rows):>7}{len({r['date'] for r in rows}):>6} | {av(rows, lambda r: abs(r['n'] - r['median'])):>13.2f}{av(rows, lambda r: abs(r['n'] - r['mid'])):>6.2f} | "
                  f"{av(rows, lambda r: r['crps0']):>16.2f}{av(rows, lambda r: r['crps']):>6.2f} | {av(rows, lambda r: r['word'] == r['word0']):>13.0%}{av(rows, lambda r: r['word'] == r['said_word']):>6.0%} | {av(rows, lambda r: r['in']):.0%}")
    for r in out:
        if r["said"]:
            print(f"  {r['date']} {r['hour']:.0f}h {r['spot']}: a surfer said {WORDS[r['word']]}, we {WORDS[r['said_word']]} ({r['mean']:.0f})")


def main(what="fit", day=None):
    if what == "show":
        out = model.run()
        for s in SPOTS:
            line = []
            for h in (9, 11, 13, 15):
                i = out["times"].index(f"{day}T{h:02d}:00")
                c = crowd(s, day, h, {k: v[i] for k, v in out["hours"].items()})
                line.append(f"{h}h {c['word']:<5} {c['n']:>3} ({c['low']}-{c['high']})")
            print(f"{s:<18}" + "   ".join(line))
        return
    data = load()
    if what == "check":
        for block in (1, 7):
            print(f"\n{'one day' if block == 1 else 'one week'} left out at a time")
            table(check(data, block))
        return
    know = fit(data)
    LEARNED.write_text(json.dumps(know, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(know, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:3])
