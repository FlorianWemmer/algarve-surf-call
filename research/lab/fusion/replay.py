"""Does the daily update help, replayed day by day?   venv/bin/python out/export.py 2026-11-16 out/work/early.json, then venv/bin/python out/replay.py
Parameters come from before the first replayed day. Each webcam reading is forecast from the readings of earlier days (or earlier the same day)."""
import json, math, os, sys
from datetime import date

import numpy as np

os.environ["SURF_SIZE"] = "new"
os.environ["SURF_SIZES"] = str(__import__("pathlib").Path(__file__).resolve().parent / (sys.argv[1] if len(sys.argv) > 1 else "work/early.json"))
import fusion as f
sys.path.insert(0, str(f.ROOT / "engine"))
import learn, model, sizes

P = sizes.P
START = P["from"]["until"] or "2026-11-16"          # with out/params.json the beach levels already know these days: only the day part is tested
D = f.Data(use=("cam",))
SPOTS = model.load_spots()
KNOWN = {s["id"]: s for s in SPOTS}
rows = []
for n, o in enumerate(D.obs):
    if o["spot"] not in KNOWN:
        continue
    b, L = np.array(P["beach"][o["spot"]]["b"]), D.oL[n]
    rows.append({"spot": o["spot"], "date": o["date"], "n": date.fromisoformat(o["date"]).toordinal(), "h": o["hours"][0], "face_m": o["m"], "source": "cam", "who": o["who"], "new": math.exp(L + D.oX[n] @ b), "old": math.exp(D.said[n])})
rows.sort(key=lambda r: (r["n"], r["h"]))
early, late = [r for r in rows if r["date"] < START], [r for r in rows if r["date"] >= START]
lg = lambda x: math.log(max(.3, x))
off = lambda who, key: (lambda g: (sum(g) + 3 * np.mean([lg(r["face_m"]) - lg(r[key]) for r in early])) / (len(g) + 3))([lg(r["face_m"]) - lg(r[key]) for r in early if r["who"] == who])
slope = P["read"]["cam"]["slope"]


def gap(r):
    y, sd, rsd, ruler = sizes.reading(r, r["new"], KNOWN[r["spot"]]["region"])
    return {"spot": r["spot"], "n": r["n"], "gap": max(-1.2, min(1.2, y - math.log(max(.05, r["new"])))), "sd": sd, "ruler": ruler, "ruler_sd": rsd, "face": max(.05, r["new"])}


out = []
for mode in ("earlier days", "earlier the same day too"):
    cache = {}
    for t in late:
        past = [r for r in late if r["n"] < t["n"] or (mode != "earlier days" and r["n"] == t["n"] and r["h"] < t["h"])]
        own = [t["n"] - r["n"] for r in past if r["spot"] == t["spot"]]
        same = [t["n"] - r["n"] for r in past if r["spot"] != t["spot"] and (KNOWN[r["spot"]]["region"] == "west") == (KNOWN[t["spot"]]["region"] == "west")]
        g = [gap(r) for r in past]
        c, v = sizes.update(g, [(t["spot"], t["n"], max(.05, t["new"]))], SPOTS)[0] if past else (0, 0)
        read = lambda y: slope * (y - sizes.MID) + sizes.MID + P["read"]["cams"][t["spot"]][0]
        old = [(r["spot"], max(-1.2, min(1.2, math.log(max(.1, r["face_m"]) / max(.05, r["old"])))), t["n"] - r["n"], (1 if min(r["face_m"], r["old"]) > .4 else 1.8) * learn.cam_noise(KNOWN[r["spot"]]), r["n"]) for r in past]
        eye = [(*q[:3], q[3] / learn.cam_noise(KNOWN[q[0]]) * 1.6, q[4]) for q in old]
        k = learn.posterior(old, SPOTS, "height", t["n"]).get(t["spot"], 0) if old else 0
        k2 = learn.posterior(eye, SPOTS, "height", t["n"]).get(t["spot"], 0) if eye else 0
        if past:                                                  # the present engine also shifts the whole coast when three beaches were seen
            two = [{**r, "_model": r["old"]} for r in past if r["n"] >= t["n"] - 1]
            e = learn.shared_day(two, learn.posterior(old, SPOTS, "height") and {b: math.exp(v) for b, v in learn.posterior(old, SPOTS, "height").items()})
            day = lambda back: next((v for d, v in e.items() if date.fromisoformat(d).toordinal() == t["n"] - back), None)
            k += day(0) if day(0) is not None else learn.NEXT_DAY * (day(1) or 0)
        y = lg(t["face_m"])
        fl = lambda x: max(math.log(.3), x)
        out.append({"mode": mode, "week": f.ISO(t["date"]), "age": min(own) if own else None, "near": min(same) if same else None, "spot": t["spot"], "region": KNOWN[t["spot"]]["region"],
                    "present": abs(y - fl(math.log(t["old"]) + off(t["who"], "old"))), "present, learning": abs(y - fl(math.log(t["old"]) + off(t["who"], "old") + k)), "present, as our eyes": abs(y - fl(math.log(t["old"]) + off(t["who"], "old") + k2)),
                    "fused": abs(y - fl(read(math.log(t["new"])))), "fused, learning": abs(y - fl(read(math.log(t["new"]) + c))), "move": abs(c)})
pct = lambda x: f"{100 * (math.exp(np.mean(x)) - 1):4.0f}%"
keys = ("present", "present, learning", "present, as our eyes", "fused", "fused, learning")
print(f"from {START}: {len(late)} readings, {len(set(r['date'] for r in late))} days\n{'':<44}" + "  ".join(f"{k:>20}" for k in keys) + "   gain of the fitted update, log points [95%, by day]")
rng = np.random.default_rng(0)
days = [r["date"] for r in late] * 2
for name, q in (("all, from earlier days", [(r, d) for r, d in zip(out, days) if r["mode"] == "earlier days"]), ("this beach seen the day before", [(r, d) for r, d in zip(out, days) if r["mode"] == "earlier days" and r["age"] == 1]),
                ("this beach seen 2 to 3 days before", [(r, d) for r, d in zip(out, days) if r["mode"] == "earlier days" and r["age"] in (2, 3)]), ("4 to 10 days before", [(r, d) for r, d in zip(out, days) if r["mode"] == "earlier days" and r["age"] and 4 <= r["age"] <= 10]),
                ("same day too", [(r, d) for r, d in zip(out, days) if r["mode"] != "earlier days"]), ("this beach earlier the same day", [(r, d) for r, d in zip(out, days) if r["mode"] != "earlier days" and r["age"] == 0]),
                ("a neighbour earlier the same day, not this one", [(r, d) for r, d in zip(out, days) if r["mode"] != "earlier days" and r["age"] != 0 and r["near"] == 0]),
                ("  the same, Sagres and south", [(r, d) for r, d in zip(out, days) if r["mode"] != "earlier days" and r["age"] != 0 and r["near"] == 0 and r["region"] != "west"]),
                ("Sagres and south, from earlier days", [(r, d) for r, d in zip(out, days) if r["mode"] == "earlier days" and r["region"] != "west"]), ("west, from earlier days", [(r, d) for r, d in zip(out, days) if r["mode"] == "earlier days" and r["region"] == "west"])):
    if len(q) < 5:
        print(f"{name:<44} only {len(q)}"); continue
    by = {}
    for r, d in q:
        by.setdefault(d, []).append(r["fused"] - r["fused, learning"])
    a = np.array([[sum(v), len(v)] for v in by.values()])
    s = a[rng.integers(0, len(a), (2000, len(a)))].sum(1)
    print(f"{name + f' ({len(q)})':<44}" + "  ".join(f"{pct([r[k] for r, _ in q]):>20}" for k in keys) + f"   {100 * a[:, 0].sum() / a[:, 1].sum():+.1f} [{100 * np.quantile(s[:, 0] / s[:, 1], .025):+.1f}, {100 * np.quantile(s[:, 0] / s[:, 1], .975):+.1f}]")
print("\nHow much one new sighting that is 40% bigger than said moves things (1.3 m said):")
for spot, src in (("amado", "video"), ("amado", "eye"), ("amado", "cam"), ("zavial-beach", "video"), ("zavial-beach", "eye"), ("mareta", "eye"), ("mareta", "cam")):
    o = {"spot": spot, "source": src, "face_m": 1.3 * 1.4, "by": "x"}
    y, sd, rsd, ruler = sizes.reading(o, 1.3, KNOWN[spot]["region"])
    near = {"amado": ("cordoama", "arrifana", "zavial-beach"), "zavial-beach": ("ingrina", "beliche", "amado"), "mareta": ("martinhal", "beliche", "luz-beach")}[spot]
    t = [(b, d, 1.3) for b in (spot, *near) for d in (1, 2, 8, 60)]
    u = sizes.update([{"spot": spot, "n": 1 + P.get("used", 0), "gap": math.log(1.4), "sd": sd, "ruler": ruler, "ruler_sd": rsd, "face": 1.3}], [(b, d + P.get("used", 0), x) for b, d, x in t], SPOTS)
    print(f"  {spot} {src:<6}", "; ".join(f"{b}: " + "/".join(f"{math.exp(u[4 * i + j][0]) - 1:+.0%}" for j in range(4)) for i, b in enumerate((spot, *near))), " (today/tomorrow/next week/for good)")
