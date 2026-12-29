"""Which size model is closer? The one in use against the one on trial (engine/sizes.py), on days that had not happened yet.

    python3 engine/two_sizes.py         the score so far, by the rule in research/tests/two_versions/README.md

Every update also saves what the model on trial says (key "new" in shared/forecasts), at most every three hours."""
import json, math, os, statistics as st, subprocess, sys
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FORECASTS = ROOT / "shared/forecasts"
START, NEED, OWN = "2026-12-29", 25, ("cabanas-velhas", "zavial-beach", "zavial-point", "beliche")
RANK = {"video": 0, "eye": 1, "cam": 2}                          # what is taken when a beach was seen more than once on a day


def second(now, times):
    """{"new": {beach: sizes at times}} for the forecast file, or nothing. Whatever goes wrong here must never stop an update."""
    try:
        for f in sorted(FORECASTS.glob("*.json"))[::-1]:
            if f.name[:15] < f"{now - timedelta(hours=3):%Y-%m-%dT%H%M}":
                break
            if '"new"' in f.read_text(encoding="utf-8")[:120]:
                return {}
        got = subprocess.run([sys.executable, __file__, "faces", now.isoformat()], input=json.dumps(times), capture_output=True, text=True, timeout=90,
                             env={**os.environ, "SURF_SIZE": "new"})
        return {"new": json.loads(got.stdout)} if got.returncode == 0 else {}
    except Exception:
        return {}


def faces(now, times):
    import learn, model
    raw = model.load()
    out = model.run(raw, learn.corrections(raw, now.date()))
    at = [out["times"].index(t) for t in times]
    return {s: [None if "wave" in rows[i]["gone"] else round(rows[i]["face"], 2) for i in at] for s, rows in out["hours"].items()}


def pairs():
    """[(day, beach, source, seen, said by the model in use, said by the one on trial)], one per beach and day, from the last double forecast made before the look."""
    import learn
    files = [json.loads(t) for f in sorted(FORECASTS.glob("*.json")) if f.name >= START for t in [f.read_text(encoding="utf-8")] if '"new"' in t[:120]]
    best = {}
    for o in learn.entries():
        if o["date"] < START or o.get("face_m") is None:
            continue
        # Use the diary's half-open interval and nearest sample for a
        # point. Select on a complete day first so a partial archive cannot
        # silently substitute its nearest available hour for a missing one.
        day, start = o["date"], o["from"]
        hours = [f"{day}T{h:02d}:00" for h in range(24)]
        rows = learn.mean_at([{"time": t} for t in hours], hours, day, start, o.get("to") or start)
        want = [r["time"] for r in rows]
        f = next((f for f in reversed(files) if f["made"] < f"{day}T{start}" and all(t in f["times"] for t in want)), None)
        if not f:
            continue
        said = [[f[k][o["spot"]][f["times"].index(t)] for t in want] for k in ("faces", "new")]
        if any(x is None for v in said for x in v):
            continue
        kind = o["source"] if o.get("source") in ("cam", "video") else "eye"
        key = (o["date"], o["spot"])
        if key not in best or RANK[kind] < RANK[best[key][2]]:
            best[key] = (*key, kind, o["face_m"], *map(st.mean, said))
    return sorted(best.values())


def main():
    P = pairs()
    if not P:
        return print("Nothing to compare yet: no size seen since the first double forecast.")
    miss = lambda q, k: st.mean(abs(math.log(max(.3, r[3]) / max(.3, r[k]))) for r in q)
    pct = lambda q, k: f"{math.exp(miss(q, k)) - 1:.0%}"
    for r in P:
        print(f"{r[0]}  {r[1]:<18}{r[2]:<6} seen {r[3]:.1f}   in use {r[4]:.1f}   on trial {r[5]:.1f}")
    own = [r for r in P if r[1] in OWN]
    print(f"\n{len(P)} beach-days: in use {pct(P, 4)} off, on trial {pct(P, 5)} off" + (f"; Cabanas, Zavial, Beliche ({len(own)}): {pct(own, 4)} and {pct(own, 5)}" if own else ""))
    if len(P) < NEED:
        print(f"Too early: {NEED - len(P)} more beach-days are needed.")
    elif not own:
        print("Too early: nobody has seen Cabanas, Zavial or Beliche yet.")
    else:
        print("The model on trial wins: switch it on." if miss(P, 5) <= miss(P, 4) and miss(own, 5) <= miss(own, 4) else "The model in use stays.")


if __name__ == "__main__":
    if sys.argv[1:2] == ["faces"]:
        print(json.dumps(faces(datetime.fromisoformat(sys.argv[2]), json.load(sys.stdin)), separators=(",", ":")))
    else:
        main()
