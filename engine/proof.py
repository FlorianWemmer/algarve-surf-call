"""THE TEST of the forecast. One table of every ruler, one primary number, fixed splits, a written rule.

  python3 engine/proof.py                       the engine as it is: rulers, noise, scores on the development weeks
  SURF_X=1 python3 engine/proof.py --against main   a candidate (environment and/or changed files) against main, paired
  python3 engine/proof.py --final               also open the final period (every look is counted in research/proof/log.csv)
  python3 engine/proof.py --self-check          shuffled dates must show no gain; a planted gain must be found; smallest visible gain
  --procs N (default 4)

RULE, written on 29 Dec 2026 before any candidate was run, not to be changed after looking:
  e         = log(reading / scale of its ruler) - log(forecast for that beach and hour); sizes below 0.3 m count as 0.3 m.
  primary   = TRUE SIZE ERROR = sqrt(mean over beach-days of (mean e)^2 - noise variance of that mean), on webcam and own days
              (rulers cam, cam_log, live, live_blind, eye, video). Lower is better. Log units: 0.25 = typically 28% off.
  intervals = 95%, resampling whole ISO weeks, 1000 draws, the same draws for main and candidate (paired).
  BETTER    = the interval of (primary of main - primary of candidate) lies above zero, AND no level loses more than
              2 points of good sessions (called good and good at the size seen, as a share of all beach-hours read).
  WORSE     = that interval lies below zero, or a level loses more than 2 points. Else NO PROVEN DIFFERENCE.
  The verdict is given on the development weeks. The final period is judged once: open it with --final.

SPLITS (fixed by date):
  tune   before 2025-10-01           anything may be fitted here
  dev    2025-10-01 to 2026-10-31    cross-validation: fold = ISO week number mod 5 (folds())
  final  from 2026-11-01, and every live day (own sightings)   looked at with --final only; each look is logged

Rulers and their noise are measured from the data each run and written to research/proof/rulers.json.
Other helpers may add rulers as research/proof/rulers/<name>.json: [{"date","time","spot","size","ruler","reader"}, ...]
and real forecasts made beforehand as research/proof/forecasts/<made>.json in the shape of shared/forecasts.
Plain Python 3.9, no packages. research/proof.md explains the numbers.
"""
import glob, gzip, hashlib, json, math, os, random, subprocess, sys, tempfile, time
from datetime import date, datetime
from pathlib import Path
from statistics import NormalDist

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = ROOT / "research/proof"
CACHE = ROOT / "data/proof_cache"
TUNE_END, FINAL_START = "2025-10-01", "2026-11-01"
PRIMARY = ("cam", "cam_log", "live", "live_blind", "eye", "video")
LEVELS = ("beginner", "intermediate", "advanced", "expert")
GOOD, WASTED, FLOOR, DRAWS, Z80 = 6, 3, .3, 1000, NormalDist().inv_cdf(.9)
REGION = {}


def split(d, live=False):
    return "final" if live or d >= FINAL_START else "tune" if d < TUNE_END else "dev"


def week(d):
    y, w, _ = date.fromisoformat(d).isocalendar()
    return f"{y}-{w:02d}"


def folds(d):
    """cross-validation fold (0-4) of a development day"""
    return date.fromisoformat(d).isocalendar()[1] % 5


def hm(t, default=12.0):
    try:
        return int(t[:2]) + int(t[3:5]) / 60
    except (TypeError, ValueError):
        return default


# ---------------------------------------------------------------- 1. every ruler in one table
def rulers_table():
    spots = {s["id"]: s for s in json.loads((ROOT / "engine/spots.json").read_text(encoding="utf-8"))}
    REGION.update({k: s["region"] for k, s in spots.items()})
    rows, alias = [], {"zavial": "zavial-beach"}

    def add(d, t, spot, size, ruler, reader, live=False, **x):
        spot = alias.get(spot, spot)
        if spot in spots and d and size is not None and size > 0:
            rows.append({"id": len(rows), "date": d, "t": t, "spot": spot, "size": size, "ruler": ruler, "reader": reader or "-",
                         "live": live, "split": split(d, live), "week": week(d), **x})

    for c in json.loads((ROOT / "research/cam_archive.json").read_text(encoding="utf-8")):
        add(c["date"], hm(c["time"]), c["spot"], c.get("face_m"), "cam", c.get("reader"))
    for f in sorted(glob.glob(str(ROOT / "shared/sightings/*.json"))):
        for o in (lambda v: v if isinstance(v, list) else [v])(json.loads(Path(f).read_text(encoding="utf-8"))):
            src = o.get("source")
            ruler = ("live_blind" if o.get("reader") == "blind" else "live") if src == "cam" and o.get("live") else "cam_log" if src == "cam" else "video" if src == "video" else "eye"
            t = (hm(o.get("from")) + hm(o.get("to"), hm(o.get("from")))) / 2
            add(o["date"], t, o["spot"], o.get("face_m"), ruler, o.get("by"), live=True, approx=bool(o.get("approx")), shown=o.get("predicted_m"))
    for f, key in (("videos_west", "main_face_m"), ("videos_south", "face_main_m")):
        for v in json.loads((ROOT / f"research/{f}.json").read_text(encoding="utf-8")):
            if v.get("date") and v.get("date_sure", True):
                a, b = v.get("first_reading_m"), v.get("second_reading_m")
                add(v["date"], hm(v.get("time")), v["spot"], v.get(key), "film", v["id"], twice=[a, b] if a and b else None)
    for r in json.loads((ROOT / "research/past_observations.json").read_text(encoding="utf-8")):
        t = {"morning": 10.0, "afternoon": 15.0}.get(r.get("time"), hm(r.get("time")))
        add(r["date"], t, r["spot"], r.get("face_m_est"), "guide", r.get("source_type"))
    for f in sorted(glob.glob(str(OUT / "rulers/*.json"))):
        got = json.loads(Path(f).read_text(encoding="utf-8"))
        for o in got if isinstance(got, list) else got.get("rows") or got.get("scenes") or []:     # a list, or rows with notes beside them
            spot, size = o.get("spot") or o.get("beach"), o.get("size") or o.get("size_m")
            if spot and size:
                add(o["date"], hm(o.get("time")), spot, size, o.get("ruler") or Path(f).stem, o.get("reader"))
    return rows


def lg(x):
    return math.log(max(FLOOR, x))


def scales(rows):
    """What each reading is divided by to give the set face as a surfer calls it. Not taken from the forecast."""
    cs = json.loads((ROOT / "engine/cam_scale.json").read_text(encoding="utf-8"))
    every = [v["factor"] for b in cs["size"].values() for v in b.values()]
    pooled = math.exp(sum(map(math.log, every)) / len(every))
    how = {"cam": f"divided by 1/(engine/cam_scale.json beach x reader factor from horizon geometry (pooled {pooled:.2f} where missing), times {cs['set']['factor']} for sets a still misses)",
           "guide": "research/past_observations.json sizes divided by 1.16 (backtest.PHOTO: photos favour good waves); chosen days",
           "*": "1: read as set face by the person or measured with a rider"}
    for r in rows:
        f = 1 / (cs["size"].get(r["spot"], {}).get(r["reader"], {}).get("factor", pooled) * cs["set"]["factor"]) if r["ruler"] == "cam" else 1.16 if r["ruler"] == "guide" else 1.0
        r["scale"], r["y"] = f, lg(r["size"] / f)
    return how


def sd_pairs(d):
    """sd of one reading from differences of pairs read independently (each pair: log a - log b)"""
    return math.sqrt(sum(x * x for x in d) / len(d) / 2) if d else None


def ci_sd(groups, f, n=400):
    random.seed(2)
    keys = list(groups)
    v = sorted(f([x for k in random.choices(keys, k=len(keys)) for x in groups[k]]) for _ in range(n))
    return [round(v[int(.025 * n)], 3), round(v[int(.975 * n)], 3)]


def noise(rows):
    """Noise of one reading per ruler, MEASURED where the data allow; the method goes with the number."""
    out = {}

    def pairs(sel, minutes, other=None):
        g = {}
        A = [r for r in rows if sel(r)]
        B = [r for r in rows if other(r)] if other else A
        for i, a in enumerate(A):
            for b in (B if other else A[i + 1:]):
                if a is not b and a["spot"] == b["spot"] and a["date"] == b["date"] and abs(a["t"] - b["t"]) * 60 <= minutes:
                    g.setdefault(a["date"], []).append(a["y"] - b["y"])
        return g

    for name, sel, m in (("cam", lambda r: r["ruler"] == "cam", 60), ("live", lambda r: r["ruler"] in ("live", "live_blind"), 60)):
        g = pairs(sel, m)
        d = [x for v in g.values() for x in v]
        if len(d) >= 5:
            out[name] = {"sd": round(sd_pairs(d), 3), "ci": ci_sd(g, sd_pairs), "n_pairs": len(d), "days": len(g),
                         "how": f"two readings of the same beach at most {m} min apart (independent pictures): sd of the difference / sqrt 2. "
                                "Real change within the hour counts as noise, a shared mood of one reader does not."}
    films = {r["reader"]: [math.log(r["twice"][0] / r["twice"][1])] for r in rows if r["ruler"] == "film" and r.get("twice")}
    if films:
        d = [x for v in films.values() for x in v]
        out["film"] = {"sd": round(sd_pairs(d), 3), "ci": ci_sd(films, sd_pairs), "n_pairs": len(d), "how": "films measured twice from their pixels: sd of the difference / sqrt 2"}
    cam = out.get("cam", {"sd": .16})["sd"]
    g = pairs(lambda r: r["ruler"] == "eye", 120, lambda r: r["ruler"] in ("cam", "cam_log", "live", "live_blind"))
    d = [x for v in g.values() for x in v]
    if len(d) >= 3:
        v = sum(x * x for x in d) / len(d) - cam ** 2
        out["eye"] = {"sd": round(math.sqrt(max(v, .05 ** 2)), 3), "n_pairs": len(d), "how": f"own eye against a webcam of the same beach within 2 h: variance of the difference minus the webcam's ({cam}); few pairs"}
    else:
        out["eye"] = {"sd": .15, "how": "ASSUMED, not measured: no pair yet"}
    out.setdefault("live", {"sd": .13, "how": "ASSUMED from buoys: 3 minutes of video read 0.13 (fresh_ocean), not measured here"})
    out["live_blind"] = {**out["live"], "how": "as live: " + out["live"]["how"]}
    out["cam_log"] = {**out.get("cam", {"sd": .16}), "how": "as cam (stills read during the trip, scale 1)"}
    out["video"] = {**out["film"], "how": "as film: " + out["film"]["how"]} if "film" in out else {"sd": .11, "how": "ASSUMED"}
    out["guide"] = {"sd": 0.0, "how": "NOT MEASURABLE: no guide report is read twice. Nothing removed, so its error is an upper bound; chosen good days"}
    for r in rows:
        r["noise"] = out.get(r["ruler"], {"sd": .2})["sd"]
    return out


def triple(rows, fc):
    """Triple collocation: forecast, ruler A, ruler B on the same beach-days: noise of A and B without assuming either."""
    bd = {}
    for r in rows:
        if r["id"] in fc:
            bd.setdefault((r["date"], r["spot"]), {}).setdefault(r["ruler"], []).append(r["y"])
    res = {}
    names = sorted({k for v in bd.values() for k in v})
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            T = [(st_mean(v[a]), st_mean(v[b]), fcmean(k, fc, rows)) for k, v in bd.items() if a in v and b in v]
            T = [t for t in T if t[2] is not None]
            if len(T) >= 10:
                ma, mb, mf = (sum(t[j] for t in T) / len(T) for j in range(3))
                cov = lambda p, q: sum((t[p] - [ma, mb, mf][p]) * (t[q] - [ma, mb, mf][q]) for t in T) / (len(T) - 1)
                if cov(1, 2) and cov(0, 2):
                    res[f"{a}+{b}"] = {"n": len(T), a: round(math.sqrt(max(0, cov(0, 0) - cov(0, 1) * cov(0, 2) / cov(1, 2))), 3),
                                       b: round(math.sqrt(max(0, cov(1, 1) - cov(0, 1) * cov(1, 2) / cov(0, 2))), 3)}
    return res


def st_mean(v):
    return sum(v) / len(v)


_bdf = {}


def fcmean(k, fc, rows):
    if not _bdf:
        for r in rows:
            if r["id"] in fc:
                _bdf.setdefault((r["date"], r["spot"]), []).append(lg(fc[r["id"]]["face"]))
    v = _bdf.get(k)
    return st_mean(v) if v else None


# ---------------------------------------------------------------- 2. the forecast for each row, in its own process
def engine_key(eng, env):
    h = hashlib.sha1()
    for f in sorted(Path(eng).glob("*.py")) + sorted(Path(eng).glob("*.json")) + [Path(__file__)]:
        h.update(f.name.encode() + f.read_bytes())
    h.update(json.dumps(sorted(env.items())).encode())
    return h.hexdigest()[:12]


def surf_env():
    return {k: v for k, v in os.environ.items() if k.startswith("SURF_") and k != "SURF_DEFAULT_TASTE" and k != "SURF_NAME"}


def forecasts(rows, eng=HERE, env=None, procs=4, label="this"):
    """{row id: {face, lo, hi, said{lv}, seen{lv}, lead?}} from the engine in folder eng (subprocess, cached)."""
    env = surf_env() if env is None else env
    jobs = [{k: r[k] for k in ("id", "date", "t", "spot", "y", "live")} for r in rows]
    key = engine_key(eng, env) + hashlib.sha1(json.dumps(jobs).encode()).hexdigest()[:8]
    f = CACHE / f"{key}.json"
    if not f.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        t0 = time.time()
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as tmp:
            json.dump(jobs, tmp)
        clean = {k: v for k, v in os.environ.items() if not k.startswith("SURF_")}
        subprocess.run([sys.executable, str(Path(__file__).resolve()), "--worker", str(eng), tmp.name, str(f), str(procs)], check=True, env={**clean, **env, "SURF_DEFAULT_TASTE": "1"})
        print(f"  forecasts of {label} ({eng}, {env or 'no switches'}) in {time.time() - t0:.0f} s", file=sys.stderr)
    return {int(k): v for k, v in json.loads(f.read_text()).items()}


def _work(job):
    src, rows = job
    import backtest, model
    if src.startswith("run:"):
        raw = json.loads(gzip.open(src[4:], "rt").read()) if src.endswith(".gz") else model.load(src[4:])
    elif src == "latest":
        raw = model.load()
    else:
        raw = backtest.stored()[src]
    try:
        run = model.run(raw)
    except Exception as e:                      # a pull the engine can not read: no forecast from it
        return {}
    times = run.get("times") or []
    spots = {s["id"]: s for s in model.load_spots()}
    out = {}
    for r in rows:
        h = min(23, max(0, round(r["t"])))
        if src in ("latest",) or src.startswith("run:"):
            k = f"{r['date']}T{h:02d}:00"
            if k not in times:
                continue
            i = times.index(k)
        else:
            i = h
        hours = run["hours"].get(r["spot"])
        if not hours or i >= len(hours):
            continue
        x = hours[i]
        if x.get("gone") or not x.get("face"):
            continue
        true = math.exp(r["y"])
        o = {"face": x["face"], "raw": x.get("raw_face"), "lo": x.get("lo"), "hi": x.get("hi"), "said": dict(x["fit"])}
        try:
            o["seen"] = {lv: model.session(spots[r["spot"]], lv, hours, i, i + 1, size=true / x["face"]) for lv in LEVELS}
        except Exception:
            o["seen"] = None
        out[r["id"]] = o
    return out


def worker(eng, fin, fout, procs):
    sys.path.insert(0, eng)
    os.chdir(str(Path(eng).parent))
    import backtest
    rows = json.loads(Path(fin).read_text())
    stored = backtest.stored()
    groups = {}
    for r in rows:
        groups.setdefault(r["date"] if r["date"] in stored else "latest", []).append(r)
    runs = sorted(glob.glob(str(Path(eng).parent / "data/runs/*.json.gz")))
    live = [r for r in rows if r["date"] >= "2026-12-20"]
    for f in runs:                                                     # real forecasts with lead time: weather as pulled then
        made = datetime.strptime(Path(f).name[:15], "%Y-%m-%dT%H%M")
        mine = [r for r in live if datetime.fromisoformat(r["date"]) .replace(hour=int(r["t"]), minute=int(r["t"] % 1 * 60)) > made]
        if mine:
            groups["run:" + f] = [{**r, "id": f"{r['id']}@{Path(f).name[:15]}"} for r in mine]
    jobs = sorted(groups.items())
    if procs > 1:
        from multiprocessing import Pool
        with Pool(procs) as p:
            res = p.map(_work, jobs, chunksize=4)
    else:
        res = list(map(_work, jobs))
    out = {}
    for (src, _), d in zip(jobs, res):
        for k, v in d.items():
            if isinstance(k, str) and "@" in k:
                i, made = k.split("@")
                out.setdefault(i, {}).setdefault("lead", {})[made] = v["face"]
            else:
                out[str(k)] = {**out.get(str(k), {}), **v}
    Path(fout).write_text(json.dumps({k: v for k, v in out.items() if "face" in v}))


def shown(rows):
    """What the page said before the reading: shared/forecasts and research/proof/forecasts, latest made before it."""
    files = sorted(glob.glob(str(ROOT / "shared/forecasts/*_forecast.json")) + glob.glob(str(OUT / "forecasts/*.json")))
    F = [json.loads(Path(f).read_text(encoding="utf-8")) for f in files]
    out = {}
    for r in rows:
        if not r["live"] and r["date"] < "2026-12-20":
            continue
        when = f"{r['date']}T{int(r['t']):02d}:{int(r['t'] % 1 * 60):02d}"
        k = f"{r['date']}T{min(23, round(r['t'])):02d}:00"
        best = [x for x in F if x["made"] < when and k in x["times"] and r["spot"] in x["faces"]]
        if best:
            x = max(best, key=lambda x: x["made"])
            v = x["faces"][r["spot"]][x["times"].index(k)]
            if v:
                out[r["id"]] = (v, (datetime.fromisoformat(when) - datetime.fromisoformat(x["made"])).total_seconds() / 3600)
    return out


# ---------------------------------------------------------------- 3. scores
def beachdays(rows, fc, sel):
    """(date, spot) -> e (mean of the readings), noise variance of that mean, week, region, and the rows"""
    g = {}
    for r in rows:
        if sel(r) and r["id"] in fc:
            g.setdefault((r["date"], r["spot"]), []).append(r)
    out = {}
    for k, v in g.items():
        e = [r["y"] - lg(fc[r["id"]]["face"]) for r in v]
        out[k] = {"e": st_mean(e), "v": sum(r["noise"] ** 2 for r in v) / len(v) ** 2, "week": v[0]["week"], "region": REGION[k[1]], "rows": v}
    return out


def true_error(bd):
    return math.sqrt(max(0.0, st_mean([b["e"] ** 2 - b["v"] for b in bd]))) if bd else float("nan")


def resample(bdays, fs, n=DRAWS, seed=1):
    """the same week draws for every f in fs: list of [values per draw]"""
    rnd = random.Random(seed)
    weeks = {}
    for b in bdays:
        weeks.setdefault(b["week"], []).append(b)
    keys = sorted(weeks)
    res = [[] for _ in fs]
    for _ in range(n):
        pick = [b for k in rnd.choices(keys, k=len(keys)) for b in weeks[k]]
        for i, f in enumerate(fs):
            res[i].append(f(pick))
    return res


def ci(v):
    v = sorted(x for x in v if x == x)
    return (v[int(.025 * len(v))], v[min(len(v) - 1, int(.975 * len(v)))]) if v else (float("nan"),) * 2


def decision(rows, fc):
    """per level: share of beach-hours called good (score >= 6) and good at the size seen; wasted share of those called"""
    out = {}
    R = [r for r in rows if r["id"] in fc and fc[r["id"]].get("seen")]
    for lv in LEVELS:
        called = [r for r in R if fc[r["id"]]["said"][lv] >= GOOD]
        good = sum(fc[r["id"]]["seen"][lv] >= GOOD for r in called)
        out[lv] = {"n": len(R), "called": len(called), "good_pts": 100 * good / max(1, len(R)), "wasted_pct": 100 * sum(fc[r["id"]]["seen"][lv] < WASTED for r in called) / max(1, len(called)),
                   "could": 100 * sum(fc[r["id"]]["seen"][lv] >= GOOD for r in R) / max(1, len(R))}
    return out


def coverage(rows, fc):
    inside, expect, n = 0, 0.0, 0
    for r in rows:
        x = fc.get(r["id"])
        if x and x.get("lo") and x.get("hi") and x["hi"] > x["lo"]:
            hw = (math.log(x["hi"]) - math.log(x["lo"])) / 2
            mid = (math.log(x["hi"]) + math.log(x["lo"])) / 2
            inside += abs(r["y"] - mid) <= hw
            expect += 2 * NormalDist().cdf(hw / math.sqrt((hw / Z80) ** 2 + r["noise"] ** 2)) - 1
            n += 1
    return n, 100 * inside / max(1, n), 100 * expect / max(1, n)


def order(bd):
    """same day, two beaches clearly different in the readings: share the forecast puts in the same order"""
    days = {}
    for (d, s), b in bd.items():
        days.setdefault(d, []).append(b)
    ok = n = 0
    for v in days.values():
        for i, a in enumerate(v):
            for b in v[i + 1:]:
                ya, yb = (st_mean([r["y"] for r in x["rows"]]) for x in (a, b))
                if abs(ya - yb) > 2 * math.sqrt(a["v"] + b["v"]):
                    n += 1
                    ok += (ya - yb) * ((ya - a["e"]) - (yb - b["e"])) > 0
    return n, 100 * ok / max(1, n)


def report(rows, fc, title, splits=("tune", "dev")):
    print(f"\n== {title}")
    res = {}
    for sp in splits:
        for name, sel in (("webcam and own (PRIMARY)", lambda r: r["ruler"] in PRIMARY), ("films", lambda r: r["ruler"] == "film"), ("guides, chosen days", lambda r: r["ruler"] == "guide")) + \
                tuple((f"ruler {x}", (lambda x: lambda r: r["ruler"] == x)(x)) for x in sorted({r["ruler"] for r in rows} - set(PRIMARY) - {"film", "guide"})):
            bd = beachdays(rows, fc, lambda r: sel(r) and r["split"] == sp)
            if len(bd) < 5:
                continue
            B = list(bd.values())
            raw = math.sqrt(st_mean([b["e"] ** 2 for b in B]))
            te = true_error(B)
            (c,) = resample(B, [true_error])
            lo, hi = ci(c)
            floor = math.sqrt(st_mean([b["v"] for b in B]))
            print(f"  {sp:<5} {name:<26} beach-days {len(B):>3} weeks {len({b['week'] for b in B}):>3} | as read {raw:.3f} | noise floor {floor:.3f} | TRUE ERROR {te:.3f} [{lo:.3f}, {hi:.3f}]")
            res[f"{sp}:{name}"] = {"n": len(B), "true": round(te, 4), "ci": [round(lo, 4), round(hi, 4)], "as_read": round(raw, 4), "floor": round(floor, 4)}
            if name.startswith("webcam"):
                for g in ("west", "sagres", "south"):
                    Bg = [b for b in B if b["region"] == g]
                    if len(Bg) >= 5:
                        (m,) = resample(Bg, [lambda p: st_mean([b["e"] for b in p])], n=400)
                        a, z = ci(m)
                        print(f"        bias {g:<7} mean e {st_mean([b['e'] for b in Bg]):+.3f} [{a:+.3f}, {z:+.3f}] (+ = bigger than said)  n {len(Bg)}")
                R = [r for b in B for r in b["rows"]]
                n, cov, exp_ = coverage(R, fc)
                print(f"        80% range: readings inside {cov:.0f}% of {n}; a calibrated range would hold {exp_:.0f}% of these noisy readings")
                n, o = order(bd)
                print(f"        order of beaches, same day, clearly different: forecast right in {o:.0f}% of {n} pairs (chance 50%)")
                D = decision(R, fc)
                print("        decision (beach-hours): " + " | ".join(f"{lv[:3]} called {d['called']}, good {d['good_pts']:.1f} pts of {d['could']:.0f} possible, wasted {d['wasted_pct']:.0f}%" for lv, d in D.items()))
                res[f"{sp}:decision"] = D
    return res


# ---------------------------------------------------------------- 5. candidate against a reference
def snapshot(ref):
    """the engine of git ref in data/proof_cache/<hash>/, with this repository's data beside it"""
    h = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--verify", "origin/" + ref], capture_output=True, text=True).stdout.strip()      # the shared main first
    if not h:
        h = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--verify", ref], capture_output=True, text=True, check=True).stdout.strip()
    d = CACHE / f"ref_{h[:10]}"
    if not (d / "engine/model.py").exists():
        d.mkdir(parents=True, exist_ok=True)
        a = subprocess.run(["git", "-C", str(ROOT), "archive", h, "engine"], capture_output=True, check=True).stdout
        subprocess.run(["tar", "-x", "-C", str(d)], input=a, check=True)
        for x in ("data", "research", "shared", "private", "web"):
            if not (d / x).exists() and (ROOT / x).exists():
                (d / x).symlink_to((ROOT / x).resolve())
    return d / "engine", h[:10]


def paired(rows, fa, fb, sp="dev"):
    """main fa, candidate fb: same beach-days, same week draws"""
    sel = lambda r: r["ruler"] in PRIMARY and r["split"] == sp and r["id"] in fa and r["id"] in fb
    A, B = beachdays(rows, fa, sel), beachdays(rows, fb, sel)
    keys = sorted(A.keys() & B.keys())
    both = [{"week": A[k]["week"], "a": A[k], "b": B[k]} for k in keys]
    if len(both) < 5:
        return None
    f = lambda p: true_error([x["a"] for x in p]) - true_error([x["b"] for x in p])
    (g,) = resample(both, [f])
    lo, hi = ci(g)
    R = [r for r in rows if sel(r)]
    da, db = decision(R, fa), decision(R, fb)
    loss = {lv: round(db[lv]["good_pts"] - da[lv]["good_pts"], 1) for lv in LEVELS}
    ta, tb = true_error([x["a"] for x in both]), true_error([x["b"] for x in both])
    verdict = "BETTER" if lo > 0 and min(loss.values()) >= -2 else "WORSE" if hi < 0 or min(loss.values()) < -2 else "NO PROVEN DIFFERENCE"
    moved = math.sqrt(st_mean([(x["a"]["e"] - x["b"]["e"]) ** 2 for x in both]))
    return {"split": sp, "n": len(both), "moved": round(moved, 4), "main": round(ta, 4), "cand": round(tb, 4), "gain": round(ta - tb, 4), "ci": [round(lo, 4), round(hi, 4)], "good_pts_change": loss, "verdict": verdict}


def show_paired(p, label):
    if not p:
        return print(f"  {label}: too few beach-days")
    print(f"  {label} {p['split']}: beach-days {p['n']}, forecast moved {p['moved']:.3f} log (rms) | true error main {p['main']:.3f} candidate {p['cand']:.3f} | gain {p['gain']:+.3f} [{p['ci'][0]:+.3f}, {p['ci'][1]:+.3f}] "
          f"| good sessions change (pts) {p['good_pts_change']} | VERDICT: {p['verdict']}")


# ---------------------------------------------------------------- 6. self-check
def self_check(rows, fc):
    print("\n== SELF-CHECK on the development weeks (webcam and own days)")
    bd = beachdays(rows, fc, lambda r: r["ruler"] in PRIMARY and r["split"] == "dev")
    B = sorted(bd.values(), key=lambda b: b["week"])
    rnd = random.Random(7)
    # (a) real data, a 'correction' taken from shuffled dates: moves as much as a real one, knows nothing
    perm = B[:]
    rnd.shuffle(perm)
    fake = [{"week": b["week"], "a": b, "b": {**b, "e": b["e"] - .3 * p["e"]}} for b, p in zip(B, perm)]
    (g,) = resample(fake, [lambda p: true_error([x["a"] for x in p]) - true_error([x["b"] for x in p])])
    lo, hi = ci(g)
    print(f"  (a) candidate = main corrected by 30% of the error of a shuffled date: gain {st_mean(g):+.3f} [{lo:+.3f}, {hi:+.3f}] -> {'NO GAIN found: right' if lo <= 0 else 'GAIN found: the test is broken'}")
    # (b) simulation with a known truth: day error shared by the coast, beach-day error, ruler noise as measured
    te = true_error(B)
    days = {}
    for b in B:
        days.setdefault(b["rows"][0]["date"], []).append(b)
    sd_day, sd_bd = te * math.sqrt(.55), te * math.sqrt(.45)          # split of the error, from anchor/gp.py: coast-wide 0.17-0.21 of 0.27
    print(f"  (b) simulated truth on the same {len(B)} beach-days and weeks: true error {te:.3f} (coast-wide part {sd_day:.3f}, beach-day {sd_bd:.3f}), noise as measured")
    found = {}
    for su in (0.0, .10):                      # su: the candidate also moves the forecast at random by this much (log), as real rewrites do
        print(f"      candidate {'moves only towards the truth' if not su else f'also moves the forecast at random by {su} log'}:")
        for gain in (0.0, .03, .05, .10, .20):
            k = (1 - gain) ** 2 - (su / te) ** 2
            if k <= 0:
                continue
            g, hits, sims = 1 - math.sqrt(k), 0, 30
            for s in range(sims):
                r2 = random.Random(100 + s)
                dd = {d: (r2.gauss(0, sd_day), r2.gauss(0, su * math.sqrt(.5))) for d in days}
                sim = []
                for b in B:
                    day = dd[b["rows"][0]["date"]]
                    t = day[0] + r2.gauss(0, sd_bd)
                    u = day[1] + r2.gauss(0, su * math.sqrt(.5))
                    n = r2.gauss(0, math.sqrt(b["v"]))
                    sim.append({"week": b["week"], "a": {"e": t + n, "v": b["v"]}, "b": {"e": (1 - g) * t - u + n, "v": b["v"]}})
                (x,) = resample(sim, [lambda p: true_error([y["a"] for y in p]) - true_error([y["b"] for y in p])], n=200, seed=s)
                hits += ci(x)[0] > 0
            found[f"{su}:{gain}"] = hits / sims
            print(f"        planted gain {gain:>4.0%} of the true error ({gain * te:.3f} log): found in {hits}/{sims} runs")
        seen = [g for g in (.03, .05, .10, .20) if found.get(f"{su}:{g}", 0) >= .8]
        print(f"        smallest planted gain found in 4 runs of 5: " + (f"{seen[0]:.0%} of the error ({seen[0] * te:.3f} log)" if seen else "none up to 20%"))
    return {"shuffled": [round(lo, 4), round(hi, 4)], "planted_found": found}


# ---------------------------------------------------------------- the run
def git_hash():
    h = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--short", "HEAD"], capture_output=True, text=True).stdout.strip()
    dirty = subprocess.run(["git", "-C", str(ROOT), "status", "--porcelain", "engine"], capture_output=True, text=True).stdout.strip()
    return h + ("+changes" if dirty else "")


def log_line(env, against, final, numbers):
    f = OUT / "log.csv"
    new = not f.exists()
    with f.open("a", encoding="utf-8") as w:
        if new:
            w.write("when,git,environment,against,final_opened,numbers\n")
        w.write(f"{datetime.now():%Y-%m-%d %H:%M},{git_hash()},\"{json.dumps(env)}\",{against or ''},{int(final)},\"{json.dumps(numbers).replace(chr(34), chr(39))}\"\n")
    looks = [l for l in f.read_text(encoding="utf-8").splitlines()[1:] if l.split(",")[4:5] == ["1"]] if f.exists() else []
    return len(looks)


def main(argv):
    if argv[:1] == ["--worker"]:
        return worker(argv[1], argv[2], argv[3], int(argv[4]))
    procs = int(argv[argv.index("--procs") + 1]) if "--procs" in argv else 4
    against = argv[argv.index("--against") + 1] if "--against" in argv else None
    final = "--final" in argv
    OUT.mkdir(parents=True, exist_ok=True)
    rows = rulers_table()
    how = scales(rows)
    nz = noise(rows)
    env = surf_env()
    fc = forecasts(rows, HERE, env, procs, "this engine")
    tri = triple(rows, fc)
    (OUT / "rulers.json").write_text(json.dumps({"made": f"{date.today()}", "readings": {k: sum(r["ruler"] == k for r in rows) for k in sorted({r["ruler"] for r in rows})},
                                                 "scale": how, "noise": nz, "triple_collocation": tri}, indent=1), encoding="utf-8")
    print("RULERS (readings, noise of one reading in log, how measured: research/proof/rulers.json)")
    for k in sorted({r["ruler"] for r in rows}):
        R = [r for r in rows if r["ruler"] == k]
        z = nz.get(k, {})
        print(f"  {k:<11} {len(R):>4} readings {len({(r['date'], r['spot']) for r in R}):>4} beach-days | noise {z.get('sd', '?')} {z.get('ci', '')} {'' if z.get('n_pairs') is None else '(' + str(z['n_pairs']) + ' pairs)'} {'ASSUMED' if 'ASSUMED' in z.get('how', '') else ''}")
    if tri:
        print("  triple collocation with the forecast: " + "; ".join(f"{k} n {v['n']}: " + ", ".join(f"{a} {b}" for a, b in v.items() if a != "n") for k, v in tri.items()))
    splits = ("tune", "dev", "final") if final else ("tune", "dev")
    numbers = {"this": report(rows, fc, f"THIS ENGINE ({env or 'no switches'}), hindsight: the weather as it came", splits)}
    if final:
        sh = shown(rows)
        if True:
            print("\n== REAL LEAD TIME (final period only: forecasts made before the reading)")
            for name, get in (("engine now, weather as pulled then (data/runs)", lambda r: min(fc[r["id"]].get("lead", {}).items(), key=lambda kv: -int(kv[0].replace("-", "").replace("T", "")), default=None)),):
                e, e0, leads = [], [], []
                for r in rows:
                    if r["ruler"] in PRIMARY and r["id"] in fc and fc[r["id"]].get("lead"):
                        made, face = max(fc[r["id"]]["lead"].items())
                        e.append(r["y"] - lg(face)); e0.append(r["y"] - lg(fc[r["id"]]["face"]))
                        leads.append((datetime.fromisoformat(f"{r['date']}T{int(r['t']):02d}:00") - datetime.strptime(made, "%Y-%m-%dT%H%M")).total_seconds() / 3600)
                if e:
                    v = st_mean([r["noise"] ** 2 for r in rows if r["ruler"] in PRIMARY and r["id"] in fc and fc[r["id"]].get("lead")])
                    print(f"  {name}: {len(e)} readings, lead {min(leads):.0f}-{max(leads):.0f} h (median {sorted(leads)[len(leads) // 2]:.0f}) | true error {math.sqrt(max(0, st_mean([x * x for x in e]) - v)):.3f}, hindsight on the same {math.sqrt(max(0, st_mean([x * x for x in e0]) - v)):.3f} (single readings, no interval: {len({r['date'] for r in rows if r['ruler'] in PRIMARY and r['id'] in fc and fc[r['id']].get('lead')})} days)")
            e = [(r["y"] - lg(sh[r["id"]][0]), sh[r["id"]][1], r["noise"]) for r in rows if r["id"] in sh and r["ruler"] in PRIMARY]
            if e:
                print(f"  as the page showed it then (shared/forecasts, with sightings learned): {len(e)} readings, lead median {sorted(x[1] for x in e)[len(e) // 2]:.0f} h | true error {math.sqrt(max(0, st_mean([x[0] ** 2 - x[2] ** 2 for x in e]))):.3f}, mean e {st_mean([x[0] for x in e]):+.3f}")
    if against:
        eng, h = snapshot(against)
        fm = forecasts(rows, eng, {}, procs, f"{against} ({h})")
        print(f"\n== CANDIDATE ({env or 'no switches'}, files at {git_hash()}) AGAINST {against} ({h}), paired")
        for sp in (("dev", "final") if final else ("dev",)):
            p = paired(rows, fm, fc, sp)
            show_paired(p, "")
            numbers[f"vs_{against}_{sp}"] = p
        numbers["main"] = report(rows, fm, f"{against} for reference", ("dev",))
    if "--self-check" in argv:
        numbers["self_check"] = self_check(rows, fc)
    n = log_line(env, against, final, {k: v for k, v in numbers.items() if k != "main"})
    print(f"\nlogged to research/proof/log.csv. The final period has been opened {n} time(s) in this log.")


if __name__ == "__main__":
    main(sys.argv[1:])
