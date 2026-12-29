"""How long is a surprise on a webcam worth something?  python3 research/lab/judge/carry_over.py   (about 40 s, four processes, tracked files only)

Pairs of webcam readings of one beach, some days apart. The mean surprise of the first day times a share s is the forecast for the later one.
"centred": every beach and reader against its own usual level. "raw": the level left in. Intervals: first days resampled."""
import collections, json, math, os, random, statistics as st, sys
from datetime import date
from multiprocessing import Pool
from pathlib import Path
ROOT = Path(__file__).resolve().parents[3]; sys.path.insert(0, str(ROOT / "engine")); os.chdir(ROOT); os.environ["SURF_DEFAULT_TASTE"] = "1"
import backtest, model
WEST, SHARES = {"arrifana", "amado"}, (0, .1, .17, .25, .33, .5, .6)


def one(job):
    d, cs = job
    run = model.run(backtest.stored()[d]); out = []
    for c in cs:
        x = run["hours"][c["spot"]][min(23, round(int(c["time"][:2]) + int(c["time"][3:]) / 60))]
        if not x["gone"] and (x["raw_face"] or 0) > .2:
            out.append((c["spot"], c["reader"], date.fromisoformat(d).toordinal(), math.log(max(.15, c["face_m"]) / x["raw_face"])))
    return out


if __name__ == "__main__":
    days = collections.defaultdict(list); known = {s["id"] for s in model.load_spots()} - {"beliche"}
    for c in json.loads(Path("research/cam_archive.json").read_text(encoding="utf-8")):
        if c["face_m"] is not None and c["spot"] in known and c["date"] in backtest.stored(): days[c["date"]].append(c)
    with Pool(4) as p: R = [r for part in p.map(one, sorted(days.items()), chunksize=8) for r in part]
    level = collections.defaultdict(list); [level[r[:2]].append(r[3]) for r in R]; every = st.mean(r[3] for r in R)
    own = {k: (sum(v) + 2 * every) / (len(v) + 2) for k, v in level.items()}
    for centred in (True, False):
        by = collections.defaultdict(lambda: collections.defaultdict(list)); [by[r[0]][r[2]].append(r[3] - (own[r[:2]] if centred else 0)) for r in R]
        for name, west in (("bays", False), ("west", True)):
            for a, b in ((1, 1), (2, 10)):
                P = [(d, st.mean(q[d]), st.mean(q[f])) for s, q in by.items() if (s in WEST) == west for d in q for f in q if a <= f - d <= b]
                g = collections.defaultdict(list); [g[z[0]].append(z) for z in P]; k, rnd = sorted(g), random.Random(1)
                rms = lambda P, s: math.sqrt(st.mean((y - s * x) ** 2 for _, x, y in P)); D = [[z for d in rnd.choices(k, k=len(k)) for z in g[d]] for _ in range(400)]
                gain = lambda lo, hi: (lambda B: f"{lo} against {hi} {B[200]:+.3f} [{B[10]:+.3f}, {B[389]:+.3f}]")(sorted(rms(q, lo) - rms(q, hi) for q in D))
                print("centred" if centred else "raw    ", name, f"{a}-{b} days, {len(P)} pairs:", " ".join(f"{s}:{rms(P, s):.3f}" for s in SHARES), "|", gain(.33, .5), "|", gain(.17, .33))
