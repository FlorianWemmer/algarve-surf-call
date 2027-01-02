"""The one judge of the forecast: sizes read at the beach against what the engine says for that beach and hour.

  python3 engine/proof.py                            the engine as it is, on the development weeks
  SURF_X=1 python3 engine/proof.py --against main    a candidate (environment and changed files) against main
  python3 engine/proof.py --final                    also the final period; research/proof/log.csv counts every look

RULE, fixed before any candidate was run. Do not change it after looking.
  e        = log(size read, on one scale) - log(size forecast); sizes under 0.3 m count as 0.3 m. 0.25 is typically 28% off.
  ERROR    = sqrt(mean over beach-days of (mean e)^2 - noise of that mean), on webcams and our own eyes (PRIMARY)
  interval = 95%, drawing whole weeks, the same ones for main and the candidate
  BETTER   = the error falls, with its interval above zero, and no level loses over 2 points of good sessions
             (called good and good at the size seen, in % of all beach-hours read)
  WORSE    = the interval lies below zero, or a level loses over 2 points. Else NO PROVEN DIFFERENCE.
Anything may be fitted on days before TUNE_END. The verdict falls on the development weeks from there to FINAL_START. What came
later, and everything we saw ourselves, is opened once, with --final.

Further readings: research/proof/rulers/<name>.json, [{"date", "time", "spot", "size", "reader"}]. Numbers explained: research/README.md."""
import argparse, csv, json, math, os, random, shutil, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from datetime import date, datetime
from pathlib import Path
from statistics import NormalDist, mean

ENGINE = Path(__file__).resolve().parent
ROOT = ENGINE.parent
LOG = ROOT / "research/proof/log.csv"
TUNE_END, FINAL_START = "2025-10-01", "2026-11-01"
PRIMARY = ("cam", "cam_log", "live", "live_blind", "eye", "video")
LEVELS = ("beginner", "intermediate", "advanced", "expert")
GOOD, FLOOR, DRAWS = 6, .3, 1000
# How far one reading is off (log): webcams and live video from two readings of a beach within an hour, films from measuring twice,
# eyes against webcams within two hours. No guide's report is read twice, so that error is an upper bound.
NOISE = {"cam": .199, "cam_log": .199, "live": .091, "live_blind": .091, "eye": .316, "film": .14, "video": .14, "guide": 0}
PHOTO = 1.16        # guides photograph good waves


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def clock(time):
    """A time like 09:30, or the word for a part of the day, as a number"""
    try:
        return int(time[:2]) + int(time[3:5]) / 60
    except (TypeError, ValueError):
        return {"morning": 10.0, "afternoon": 15.0}.get(time, 12.0)


def readings():
    """Every size anyone read: [{date, t, spot, y: log size on one scale, ruler, split, week}]"""
    known, out = {s["id"] for s in read(ENGINE / "spots.json")}, []
    scale = read(ENGINE / "cam_scale.json")
    usual = math.exp(mean(math.log(v["factor"]) for beach in scale["size"].values() for v in beach.values()))

    def add(day, t, spot, size, ruler, reader=None, ours=False, **more):
        spot = {"zavial": "zavial-beach"}.get(spot, spot)
        if spot in known and day and size:
            split = "final" if ours or day >= FINAL_START else "tune" if day < TUNE_END else "dev"
            year, week, _ = date.fromisoformat(day).isocalendar()
            if ruler == "cam":
                size *= scale["size"].get(spot, {}).get(reader, {}).get("factor", usual) * scale["set"]["factor"]
            elif ruler == "guide":
                size /= PHOTO
            out.append({"id": len(out), "date": day, "t": t, "spot": spot, "y": math.log(max(FLOOR, size)), "ruler": ruler, "split": split, "week": f"{year}-{week:02d}", **more})

    for o in read(ROOT / "research/cam_archive.json"):
        add(o["date"], clock(o["time"]), o["spot"], o.get("face_m"), "cam", o.get("reader"))
    for f in sorted((ROOT / "shared/sightings").glob("*.json")):
        o = read(f)
        ruler = o.get("source") or "eye"
        if ruler == "cam":
            ruler = "cam_log" if not o.get("live") else "live_blind" if o.get("reader") == "blind" else "live"
        add(o["date"], (clock(o["from"]) + clock(o["to"])) / 2, o["spot"], o.get("face_m"), ruler, ours=True)
    for name, size in (("videos_west", "main_face_m"), ("videos_south", "face_main_m")):
        for o in read(ROOT / f"research/{name}.json"):
            if o.get("date_sure", True):
                add(o.get("date"), clock(o.get("time")), o["spot"], o.get(size), "film")
    for o in read(ROOT / "research/past_observations.json"):
        add(o["date"], clock(o.get("time")), o["spot"], o.get("face_m_est"), "guide", chosen=(o.get("quality_1to5") or 4) >= 3)
    for f in sorted((ROOT / "research/proof/rulers").glob("*.json")):
        found = read(f)
        for o in found if isinstance(found, list) else found.get("rows") or found.get("scenes"):
            add(o["date"], clock(o.get("time")), o.get("spot") or o.get("beach"), o.get("size") or o.get("size_m"), o.get("ruler") or f.stem, o.get("reader"))
    return out


# ---------- what an engine says, in a process of its own ----------
def one_day(job):
    import backtest, model
    day, rows = job
    raw = backtest.stored().get(day) or model.load()
    offshore = {"west": raw["waves"]["W3"]["wave_height_meteofrance_wave"][:]}
    offshore["south"] = offshore["sagres"] = raw["waves"]["SW"]["wave_height_meteofrance_wave"][:]
    run, spots, out = model.run(raw), {s["id"]: s for s in model.load_spots()}, {}
    for r in rows:
        stamp, spot, hours = f"{r['date']}T{min(23, round(r['t'])):02d}:00", spots[r["spot"]], run["hours"][r["spot"]]
        if stamp not in run["times"]:
            continue
        i = run["times"].index(stamp)
        x = hours[i]
        if x["gone"] or not x["face"]:
            continue
        best = {id: max(v[i]["fit"]["advanced"], v[i]["fit"]["expert"]) for id, v in run["hours"].items()}
        out[r["id"]] = {"face": x["face"], "lo": x["lo"], "hi": x["hi"], "said": x["fit"], "above": sum(v > best[r["spot"]] for v in best.values()),
                        "seen": {lv: model.session(spot, lv, hours, i, i + 1, size=math.exp(r["y"]) / x["face"]) for lv in LEVELS},
                        "offshore": max(.15, offshore[spot["region"]][i] or 0)}
    return out


def worker(engine):
    sys.path.insert(0, engine)
    import backtest
    days = {}
    for r in json.load(sys.stdin):
        days.setdefault(r["date"] if r["date"] in backtest.stored() else "the last pull", []).append(r)
    with ProcessPoolExecutor() as pool:
        json.dump({k: v for part in pool.map(one_day, days.items(), chunksize=8) for k, v in part.items()}, sys.stdout)


def forecasts(rows, root, switches):
    """{reading: what the engine in this folder says}"""
    env = {k: v for k, v in os.environ.items() if not k.startswith("SURF_")} | switches
    done = subprocess.run([sys.executable, __file__, "--worker", str(root / "engine")], input=json.dumps(rows), stdout=subprocess.PIPE, text=True, env=env, cwd=root, check=True)
    return {int(k): v for k, v in json.loads(done.stdout).items()}


def checkout(ref, box):
    """The engine of a git ref (the shared one first) in the folder box, with our observations beside it"""
    def git(*args):
        return subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True).stdout
    commit = (git("rev-parse", "--verify", "-q", f"origin/{ref}") or git("rev-parse", "--verify", ref)).decode().strip()
    for name in ("data", "shared", "research"):
        shutil.copytree(ROOT / name, box / name, ignore=shutil.ignore_patterns("archive", "runs", "lab", "proof*"))
    (box / "engine").mkdir()
    for name in git("ls-tree", "--name-only", commit, "engine/", "data/geo/").decode().split():      # the facts per beach belong to the engine
        (box / name).write_bytes(git("show", f"{commit}:{name}"))
    return box


# ---------- scores ----------
def beach_days(rows, said):
    """One entry per beach and day: e, its noise, and the readings"""
    days = {}
    for r in rows:
        days.setdefault((r["date"], r["spot"]), []).append(r)
    return [{"date": day, "spot": spot, "week": v[0]["week"], "rows": v, "y": mean(r["y"] for r in v),
             "e": mean(r["y"] - math.log(max(FLOOR, said[r["id"]]["face"])) for r in v),
             "noise": sum(NOISE.get(r["ruler"], .2) ** 2 for r in v) / len(v) ** 2} for (day, spot), v in days.items()]


def error(days):
    return math.sqrt(max(0, sum(d["e"] ** 2 - d["noise"] for d in days) / len(days)))


def bias(days):
    return sum(d["e"] for d in days) / len(days)


def gain(pairs):
    """How much smaller the error of b is than that of a, on the same days"""
    return error([p["a"] for p in pairs]) - error([p["b"] for p in pairs])


def paired(a, b):
    return [{"week": x["week"], "a": x, "b": y} for x, y in zip(a, b)]


def measured(f, days):
    """(f of these days, its 95% interval when whole weeks are drawn)"""
    weeks, draw = {}, random.Random(1)
    for d in days:
        weeks.setdefault(d["week"], []).append(d)
    keys = sorted(weeks)
    got = sorted(f([d for k in draw.choices(keys, k=len(keys)) for d in weeks[k]]) for _ in range(DRAWS))
    return f(days), got[int(.025 * DRAWS)], got[int(.975 * DRAWS)]


def good_points(rows, said):
    """{level: % of all readings that we called good and that were}"""
    return {lv: 100 * mean(said[r["id"]]["said"][lv] >= GOOD <= said[r["id"]]["seen"][lv] for r in rows) for lv in LEVELS}


def napkin(days, said):
    """The same days by a simple rule: height offshore times a constant of the beach, learned in the other weeks"""
    gaps, out = [d["y"] - math.log(said[d["rows"][0]["id"]]["offshore"]) for d in days], []
    for d, own in zip(days, gaps):
        others = [(x["spot"], g) for x, g in zip(days, gaps) if x["week"] != d["week"]]
        here = [g for spot, g in others if spot == d["spot"]]
        out.append({**d, "e": own - (sum(here) + 4 * mean(g for _, g in others)) / (len(here) + 4)})
    return out


def calibration(rows, said):
    """(% of the readings inside our 80% range, % a fair range would hold of readings this noisy)"""
    inside, fair, normal = [], [], NormalDist()
    for r in rows:
        low, high = math.log(said[r["id"]]["lo"]), math.log(said[r["id"]]["hi"])
        half = (high - low) / 2
        inside.append(low <= r["y"] <= high)
        fair.append(2 * normal.cdf(half / math.hypot(half / normal.inv_cdf(.9), NOISE.get(r["ruler"], .2))) - 1)
    return 100 * mean(inside), 100 * mean(fair)


def order(days):
    """Of two beaches that clearly differ on a day: was the bigger one said to be bigger?"""
    return [(a["y"] - b["y"]) * (a["y"] - a["e"] - b["y"] + b["e"]) > 0 for i, a in enumerate(days) for b in days[i + 1:]
            if a["date"] == b["date"] and abs(a["y"] - b["y"]) > 2 * math.sqrt(a["noise"] + b["noise"])]


def report(rows, said, split):
    region = {s["id"]: s["region"] for s in read(ENGINE / "spots.json")}
    rows = [{**r, "ruler_": "PRIMARY" if r["ruler"] in PRIMARY else r["ruler"]} for r in rows if r["split"] == split]
    line = "{:.3f} [{:.3f}, {:.3f}]".format
    print(f"\n{split}")
    for name in sorted({r["ruler_"] for r in rows}):
        part = [r for r in rows if r["ruler_"] == name]
        days = beach_days(part, said)
        if len(days) < 5:
            continue
        print(f"  {name:<10}{len(days):>4} beach-days   ERROR {line(*measured(error, days))}")
        if name == "guide":
            above = [said[r["id"]]["above"] for r in part if r["chosen"]]
            print(f"    the beach a guide chose is among our first five on {100 * mean(n < 5 for n in above):.0f}% of {len(above)} days (by chance {500 / len(region):.0f}%)")
        if name == "PRIMARY":
            print(f"    better than offshore height x beach constant by {line(*measured(gain, paired(napkin(days, said), days)))}")
            for place in ("west", "sagres", "south"):
                here = [d for d in days if region[d["spot"]] == place]
                if len(here) >= 5:
                    print(f"    {place:<7} bigger than said by {line(*measured(bias, here))}, {len(here)} beach-days")
            right = order(days)
            print("    80% range: {:.0f}% of the readings inside, a fair one would hold {:.0f}%".format(*calibration(part, said)))
            if right:
                print(f"    the bigger of two beaches said to be bigger: {100 * mean(right):.0f}% of {len(right)} pairs")
            print("    good sessions found, points: " + ", ".join(f"{lv} {x:.1f}" for lv, x in good_points(part, said).items()))


def verdict(rows, main, candidate, split):
    rows = [r for r in rows if r["ruler"] in PRIMARY and r["split"] == split]
    both = paired(beach_days(rows, main), beach_days(rows, candidate))
    less, low, high = measured(gain, both)
    was, new = good_points(rows, main), good_points(rows, candidate)
    change = {lv: round(new[lv] - was[lv], 1) for lv in LEVELS}
    word = "WORSE" if high < 0 or min(change.values()) < -2 else "BETTER" if low > 0 else "NO PROVEN DIFFERENCE"
    print(f"\n{split}: {word}. The error falls by {less:+.3f} [{low:+.3f}, {high:+.3f}] on {len(both)} beach-days; good sessions, points: {change}")
    return {"split": split, "verdict": word, "gain": [round(x, 4) for x in (less, low, high)], "good_points": change}


def as_shown(rows):
    """What the page had said before each of our own readings (shared/forecasts), with all it had learned by then"""
    files, off, ahead = [read(f) for f in sorted((ROOT / "shared/forecasts").glob("*.json"))], [], []
    for r in rows:
        when, stamp = f"{r['date']}T{int(r['t']):02d}:{int(r['t'] % 1 * 60):02d}", f"{r['date']}T{min(23, round(r['t'])):02d}:00"
        before = [f for f in files if f["made"] < when and stamp in f["times"] and r["spot"] in f["faces"]]
        if r["ruler"] in PRIMARY and before:
            last = max(before, key=lambda f: f["made"])
            face = last["faces"][r["spot"]][last["times"].index(stamp)]
            if face:
                off.append({"e": r["y"] - math.log(max(FLOOR, face)), "noise": NOISE[r["ruler"]] ** 2})
                ahead.append((datetime.fromisoformat(when) - datetime.fromisoformat(last["made"])).total_seconds() / 3600)
    if off:
        print(f"\nas the page had said, typically {sorted(ahead)[len(ahead) // 2]:.0f} hours ahead: ERROR {error(off):.3f} on {len(off)} readings, bigger than said by {bias(off):+.3f}")


def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--against", metavar="REF")
    args.add_argument("--final", action="store_true")
    args = args.parse_args()
    switches = {k: v for k, v in os.environ.items() if k.startswith("SURF_") and k not in ("SURF_NAME", "SURF_NO_RUNS")}
    rows, splits, found = readings(), ("dev", "final") if args.final else ("dev",), []
    with tempfile.TemporaryDirectory() as box, ThreadPoolExecutor() as pool:
        ours = pool.submit(forecasts, rows, ROOT, switches)
        theirs = args.against and forecasts(rows, checkout(args.against, Path(box)), {})
        ours = ours.result()
    rows = [r for r in rows if r["id"] in ours and (not theirs or r["id"] in theirs)]
    for split in ("tune", *splits):
        report(rows, ours, split)
    if args.final:
        as_shown(rows)
    if theirs:
        found = [verdict(rows, theirs, ours, split) for split in splits]
    if theirs or args.final:
        commit = subprocess.run(["git", "-C", str(ROOT), "describe", "--always", "--dirty"], capture_output=True, text=True).stdout.strip()
        with LOG.open("a", encoding="utf-8", newline="") as f:
            csv.writer(f, lineterminator="\n").writerow([f"{datetime.now():%Y-%m-%d %H:%M}", commit, json.dumps(switches), args.against or "", int(args.final), json.dumps(found)])


if __name__ == "__main__":
    worker(sys.argv[2]) if sys.argv[1:2] == ["--worker"] else main()
