"""Tuning for the beaches with a webcam, from everything seen in the past:  python3 engine/tune.py [last day of reports to use]

Size: old reports (research/past_observations.json) and the webcam archive (research/cam_archive.json) against the
model without beach factors. Each spot starts at 1 (+-25%) and moves as far as its evidence allows. A cam's own scale
is uncertain by 20%, so it counts as one witness, however many pictures there are.
Beaches without a cam keep their factor: retuning them made reports it had not seen worse (28 Dec 2026).
Close-outs: for cams where size clearly matters, the size at which the beach shuts down and how low and high tide change it.
Our own sightings are not used here: engine/learn.py applies those on top.
"""
import json, math, os, statistics as st, sys

os.environ["SURF_DEFAULT_TASTE"] = "1"
import backtest, model

ROOT = backtest.ROOT
SHUTS = ("arrifana", "amado")          # Rocha closes out at low tide whatever the size; the others have too few pictures
PRIOR, REPORT, CAM_SCALE, CAM_DAY = .25, .35, .20, .30


def photo(r):
    """Sizes read off a picture run high, sizes that were written down do not (research/error_hunt.md)."""
    return 1.2 if "photo" in (r.get("face_basis") or "").lower() and "reported" not in (r.get("face_basis") or "").lower() else 1.0


def gaps(last):
    spots = {s["id"]: s for s in model.load_spots()}
    runs, rep, cam, shapes = {}, {}, {}, {}
    def at(day, spot, hours):
        run = runs.setdefault(day, model.run(backtest.stored()[day]))
        return [run["hours"][spot][h] for h in hours]
    for r in json.loads((ROOT / "research/past_observations.json").read_text(encoding="utf-8")):
        id, seen = {"zavial": "zavial-beach"}.get(r["spot"], r["spot"]), r.get("face_m_est")
        if id in spots and seen and seen > .45 and r["date"] <= last and r["date"] in backtest.stored():
            said = st.mean(x["raw_face"] for x in at(r["date"], id, [h for h in backtest.hours(r.get("time")) if h < 24])) / spots[id]["factor"]
            rep.setdefault(id, {}).setdefault(r["date"], []).append(math.log(seen / photo(r) / max(.15, said)))
    for c in json.loads((ROOT / "research/cam_archive.json").read_text(encoding="utf-8")):
        if c["spot"] in spots and c["spot"] != "beliche" and c["date"] in backtest.stored():      # Beliche is too far from its camera to judge
            x = at(c["date"], c["spot"], [min(23, round(int(c["time"][:2]) + int(c["time"][3:]) / 60))])[0]
            if c["face_m"]:
                cam.setdefault(c["spot"], {}).setdefault(c["date"], []).append(math.log(max(.3, c["face_m"]) / max(.3, x["raw_face"] / spots[c["spot"]]["factor"])))
            if c["closing_out"] is not None:
                shapes.setdefault(c["spot"], []).append((c["date"], c["closing_out"], x))
    return spots, rep, cam, shapes


def factor(rep, cam):
    w, m = 1 / PRIOR ** 2, 0.0
    odd = lambda x: max(-.6, min(.6, x))                           # a day almost twice off tells about its weather data, not about the beach
    if rep:
        days = [odd(st.mean(v)) for v in rep.values()]
        k = len(days) / REPORT ** 2
        w, m = w + k, m + k * st.mean(days)
    if cam:
        days = [odd(st.mean(v)) for v in cam.values()]
        k = 1 / (CAM_SCALE ** 2 + CAM_DAY ** 2 / len(days))
        w, m = w + k, m + k * st.mean(days)
    return math.exp(m / w)


def closes(spot, seen, scale):
    """(even odds at this face, share left at low, share left at high): best average, starting from what the guides say."""
    g, per = spot["closes"]["guides"], {}
    for d, *_ in seen:
        per[d] = per.get(d, 0) + 1
    tot = [0.0] * 4
    for i in range(-7, 10):
        for lo in range(-8, 5):
            for hi in range(-8, 5):
                m, a, b = g[0] * math.exp(.1 * i), g[1] * math.exp(.1 * lo), g[2] * math.exp(.1 * hi)
                s, lp = {**spot, "closes": {"face": m, "tide": [a, b]}}, -.5 * (i * i + lo * lo + hi * hi) * .01 / .3 ** 2
                for d, code, x in seen:
                    p = .02 + .96 * model.shape(s, {"face": x["raw_face"] * scale, "tide": x["tide"]})
                    lp += math.log(p if code == 2 else 1 - p) / per[d]
                w = math.exp(lp)
                for n, v in enumerate((1, math.log(m), math.log(a), math.log(b))):
                    tot[n] += w * v
    return [math.exp(t / tot[0]) for t in tot[1:]]


def main(last="2099-01-01", write=True):
    spots, rep, cam, shapes = gaps(last)
    L = json.loads((ROOT / "engine/spots.json").read_text(encoding="utf-8"))
    for s in L:
        id, old = s["id"], s["factor"]
        if id not in cam:
            continue
        s["factor"] = round(factor(rep.get(id) if len(rep.get(id, {})) > 2 else None, cam[id]), 2)      # one or two reports are the days people found worth writing about
        note = ""
        if id in SHUTS:
            f, a, b = closes(spots[id], shapes[id], s["factor"] / old)
            note = f"  even odds at {f:.1f} m, x{a:.2f} at low, x{b:.2f} at high"
            s["closes"] = {"face": round(f, 2), "tide": [round(a, 2), round(b, 2)], "guides": s["closes"]["guides"], "from": f"{len(shapes[id])} webcam pictures on {len({d for d, *_ in shapes[id]})} days (engine/tune.py)"}
        print(f"{id:<18} {old:.2f} -> {s['factor']:.2f}   reports {len(rep.get(id, {})):>2} days, cam {len(cam.get(id, {})):>2} days{note}")
    if write:
        (ROOT / "engine/spots.json").write_text(json.dumps(L, indent=1, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main(*sys.argv[1:2])
