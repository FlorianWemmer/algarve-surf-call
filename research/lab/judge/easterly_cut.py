"""Easterly sea on the south coast: the whole cut for short periods, or half of it?  python3 research/lab/judge/easterly_cut.py   (under a minute, tracked files only)

Every old reading is judged with both versions. The usual level of each beach and reader is learned without the week that is judged. Intervals: weeks resampled."""
import collections, json, math, os, random, statistics as st, sys
from datetime import date
from multiprocessing import Pool
from pathlib import Path
ROOT = Path(__file__).resolve().parents[3]; sys.path.insert(0, str(ROOT / "engine")); os.chdir(ROOT); os.environ["SURF_DEFAULT_TASTE"] = "1"
import backtest, model
FULL, HALF, NONE = [(0, 1.23)], [(6, 1.69), (9, 1.39), (12, 1.23)], [(6, 1.23 * .6 ** -1.25), (9, 1.23 * .82 ** -1.25), (12, 1.23)]
SOUTH = {s["id"] for s in model.load_spots() if s["region"] != "west"} - {"tonel"}


def one(job):
    d, items = job; runs = []
    for e in (FULL, HALF, NONE):
        model.EASTERLY = e; runs.append(model.run(backtest.stored()[d]))
    out = []
    for spot, who, hours, seen in items:
        x = [[r["hours"][spot][h] for h in hours] for r in runs]
        if any(q["gone"] or not q["raw_face"] for v in x for q in v): continue
        p = x[0][len(hours) // 2]["parts"]; e = sum(h * h * t for h, t, _ in p) or 1
        out.append((d, date.fromisoformat(d).toordinal() // 7, spot, who, math.log(max(.15, seen)), [math.log(max(.15, st.mean(q["raw_face"] for q in v))) for v in x], sum(h * h * t for h, t, q in p if q and 60 < q < 215) / e))
    return out


if __name__ == "__main__":
    J = collections.defaultdict(list)
    for c in json.loads(Path("research/cam_archive.json").read_text(encoding="utf-8")):
        if c["face_m"] is not None and c["spot"] in SOUTH and c["spot"] != "beliche" and c["date"] in backtest.stored():
            J[c["date"]].append((c["spot"], "cam " + (c["reader"] or ""), [min(23, round(int(c["time"][:2]) + int(c["time"][3:]) / 60))], c["face_m"]))
    for r in json.loads(Path("research/past_observations.json").read_text(encoding="utf-8")):
        s = {"zavial": "zavial-beach"}.get(r["spot"], r["spot"])
        if s in SOUTH and r["date"] in backtest.stored() and r.get("face_m_est"):
            J[r["date"]].append((s, "report", [h for h in backtest.hours(r.get("time")) if h < 24], r["face_m_est"] / backtest.PHOTO))
    with Pool(3) as p: R = [x for part in p.map(one, sorted(J.items()), chunksize=6) for x in part]
    def left(k):                                                 # what is wrong after the level of beach and reader, learned without that week
        by = collections.defaultdict(list); [by[r[2], r[3]].append((r[1], r[4] - r[5][k])) for r in R]; every = collections.defaultdict(list); [every[r[3]].append((r[1], r[4] - r[5][k])) for r in R]
        out = []
        for r in R:
            a = [g for w, g in every[r[3]] if w != r[1]]; own = [g for w, g in by[r[2], r[3]] if w != r[1]]; m = st.mean(a) if a else 0
            out.append(r[4] - r[5][k] - (sum(own) + 3 * m) / (len(own) + 3))
        return out
    E = [left(k) for k in range(3)]
    parts = {"all": lambda r: True, "easterly": lambda r: r[6] >= .35, "other": lambda r: r[6] < .35}
    when = {"before July 2026": lambda r: r[0] < "2026-07-01", "since July 2026": lambda r: r[0] >= "2026-07-01", "all days": lambda r: True}
    for kind in ("cam", "report", ""):
        for w, inw in when.items():
            for p, inp in parts.items():
                I = [i for i, r in enumerate(R) if r[3].startswith(kind) and inw(r) and inp(r)]
                if len(I) < 12: continue
                g = collections.defaultdict(list); [g[R[i][1]].append(i) for i in I]; ks, rnd = sorted(g), random.Random(1)
                rms = lambda I, k: math.sqrt(st.mean(E[k][i] ** 2 for i in I)); D = [[i for q in rnd.choices(ks, k=len(ks)) for i in g[q]] for _ in range(400)]; txt = []
                for k, n in ((1, "half"), (2, "none")):
                    B = sorted(rms(q, k) - rms(q, 0) for q in D); txt.append(f"{n} {100 * (rms(I, k) - rms(I, 0)):+.1f} [{100 * B[10]:+.1f}, {100 * B[389]:+.1f}]")
                print(f"{kind or 'both':<7}{w:<17}{p:<9} n={len(I):<4} whole cut {rms(I, 0):.3f} | {' | '.join(txt)}")
