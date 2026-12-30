"""Replay: learn from looks before a cut-off, predict later looks the same day at beaches already seen. Old rules against new."""
import sys, os, math, json
from datetime import date
from pathlib import Path
ROOT = sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).resolve().parents[3])
sys.path.insert(0, ROOT + "/engine"); os.chdir(ROOT)
import learn, model
raw = model.load()
ALL = learn.entries()
orig_own, orig_same = learn.own_day, learn.same_day
res = {"old": [], "new": []}
shape_ll = {"old": [], "new": []}
for d, cut in (("2026-12-28", "11:00"), ("2026-12-28", "14:00"), ("2026-12-29", "09:00"), ("2026-12-29", "10:00"), ("2026-12-29", "13:00"), ("2026-12-30", "08:05")):
    before = [o for o in ALL if (o["date"], o["from"]) < (d, cut)]
    after = [o for o in ALL if o["date"] == d and o["from"] >= cut]
    for kind in ("old", "new"):
        learn.entries = lambda b=before: [dict(o) for o in b]
        learn.own_day = orig_own if kind == "new" else (lambda seen, height: {})
        learn.same_day = orig_same if kind == "new" else (lambda *a: {})
        c = learn.corrections(raw, date.fromisoformat(d))
        out = model.run(raw, c)
        seen_today = {o["spot"] for o in before if o["date"] == d}
        for o in after:
            if o.get("face_m") is None or o["spot"] not in out["hours"]:
                continue
            rows = learn.mean_at(out["hours"][o["spot"]], out["times"], d, o["from"], o["to"])
            f = sum(r["face"] for r in rows) / len(rows)
            res[kind].append((o["spot"] in seen_today, o["spot"], o["from"], round(f, 2), o["face_m"], abs(math.log(max(.3, o["face_m"]) / max(.3, f)))))
            if learn.shaped(o) and o["spot"] in seen_today:
                x = min(.97, max(.03, sum(r["shape"] for r in rows) / len(rows)))
                sh, op = o.get("waves_closed"), o.get("waves_open")
                if sh is not None and op is not None and sh + op:
                    shape_ll[kind].append(sh * math.log(x) + op * math.log(1 - x))
                elif o.get("shape") in ("open", "closing"):
                    shape_ll[kind].append(math.log(x if o["shape"] == "closing" else 1 - x))
for kind in ("old", "new"):
    for own in (True, False):
        e = [r[-1] for r in res[kind] if r[0] == own]
        print(kind, "seen earlier that day" if own else "not seen earlier", len(e), "mean |log miss|", round(sum(e) / max(1, len(e)), 3))
    print(kind, "close-out log-likelihood of later looks at seen beaches", round(sum(shape_ll[kind]), 2), len(shape_ll[kind]))
