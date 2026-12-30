"""Webcam days: engine size with hindsight input (lead 0) against the same engine on the forecast known 1, 2, 3, 5, 7 days ahead.
Truth = webcam reading of the set face (research/cam_archive.json, confidence > 0). Writes rows to lead_rows.json.
usage: venv/python -I lead_test.py <worktree> <out dir> [leads]"""
import json, sys, math, os, collections as C, time
W, OUT = sys.argv[1], sys.argv[2]
LEADS = [int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else "0,1,2,3,5,7").split(",")]
os.chdir(W); sys.path.insert(0, W + "/research/proof/forecasts"); sys.path.insert(0, W + "/engine")
import load, model
spots = {s["id"] for s in model.load_spots()}
cam = [x for x in json.load(open("research/cam_archive.json"))
       if "2025-11-17" <= x["date"] <= "2026-11-30" and x["spot"] in spots and (x.get("confidence") or 0) > 0 and x.get("face_m") is not None]
days = sorted({x["date"] for x in cam})
rows, t0 = [], time.time()
for d in days:
    L = load.leads(d)
    runs = {}
    for k in LEADS:
        if k in L or k == 0:
            raw = load.as_known(d, k)
            if raw is not None:
                runs[k] = model.run(raw)["hours"]
    off = {k: (load._series("west", d, k, "hs_mf").get(10), load._series("west", d, k, "hs_mf").get(11)) for k in LEADS}
    for x in cam:
        if x["date"] != d or 0 not in runs:
            continue
        h = int(x["time"][:2])
        said = {k: round(r[x["spot"]][h]["face"], 3) for k, r in runs.items()}
        rows.append({"date": d, "time": x["time"], "spot": x["spot"], "reader": x["reader"], "seen": x["face_m"], "conf": x["confidence"],
                     "said": said, "off_hs_11utc": {k: v[1] for k, v in off.items()}})
print(len(days), "days", len(rows), "readings", round(time.time() - t0), "s")
json.dump(rows, open(OUT + "/lead_rows.json", "w"))
