"""Tuning for the beaches with a webcam, from everything seen in the past:  python3 engine/tune.py [last day of reports to use]

Size: old reports (research/past_observations.json) and the webcam archive (research/cam_archive.json) against the
model without beach factors. Each spot starts at 1 (+-25%) and moves as far as its evidence allows. Readings are first put on
one measured scale (engine/cam_scale.json: camera, viewing angle and reader; research/perspective.md). What stays unsure about
that scale is 15 to 25% per camera, so a cam counts as one witness, however many pictures there are.
Picture days whose own weather is not on file use the season archive, October to April.
Beaches without a cam keep their factor: retuning them made reports it had not seen worse (28 Dec 2026).
Close-outs: for cams where size clearly matters, the size at which the beach shuts down and how low and high tide change it.
Our own sightings are not used here: engine/learn.py applies those on top.
"""
import gzip, json, math, os, statistics as st, sys

os.environ["SURF_DEFAULT_TASTE"] = "1"
os.environ["SURF_SIZE"] = "old"              # tunes the factors in spots.json, which only count while engine/sizes.json is switched off
import backtest, model

ROOT = backtest.ROOT
SHUTS = ("arrifana", "amado")          # Rocha closes out at low tide whatever the size; the others have too few pictures
PRIOR, REPORT, CAM_DAY, COARSE_DAY = .25, .35, .30, .15
SCALE = json.loads((ROOT / "engine/cam_scale.json").read_text(encoding="utf-8"))
HEADLAND = 1753099420                  # the turning camera; its readings of other beaches have a scale of their own


def photo(r):
    """Sizes read off a picture run high, sizes that were written down do not (research/error_hunt.md)."""
    return 1.2 if "photo" in (r.get("face_basis") or "").lower() and "reported" not in (r.get("face_basis") or "").lower() else 1.0


SEASONS = {"W1": 0, "W2": 0, "W3": 0, "W4": 0, "SW": 0, "S1": 1, "S2": 2, "S3": 3, "S4": 3, "S5": 4, "S6": 4}      # our cells -> nearest point of the season archive
_coarse = {}


def coarse():
    """{date: day in the format of backtest.stored()} for October to April days whose own weather is not on file, from the season archive.

    One point off the cape stands for the whole west side and there is one swell instead of two; COARSE_DAY allows for that."""
    if not _coarse:
        f = ROOT / "data/archive/swell_seasons_2021_2026.json.gz"
        d = json.loads(gzip.open(f, "rt").read()) if f.exists() else {}
        wind = d["wind"][0]["hourly"] if d else {"time": []}
        at = {t: i for i, t in enumerate(wind["time"])}
        for k in [k for k in d if k.startswith("om_")]:
            H = [p["hourly"] for p in d[k]]
            T = H[0]["time"]
            for i in range(0, len(T) - 23, 24):
                day, j = T[i][:10], at.get(T[i])
                if day in backtest.stored() or j is None:
                    continue
                waves = {c: {"time": T[i:i + 24], "wave_height_ncep_gfswave016": [None] * 24,
                             **{f"{v}_meteofrance_wave": x[i:i + 24] for v, x in H[n].items() if v != "time"}} for c, n in SEASONS.items()}
                w = {f"{v}_best_match": x[j:j + 24] for v, x in wind.items() if v != "time"}
                _coarse[day] = {"model": "season archive", "waves": waves, "sea": {"sagres": {"time": T[i:i + 24]}}, "wind": {k: dict(w) for k in backtest.fetch.WIND_SITES}}
    return _coarse


def weather(day):
    """(that day's weather or None, whether it is the coarse kind)"""
    if day in backtest.stored():
        return backtest.stored()[day], False
    raw = coarse().get(day)
    if raw and not raw.get("local"):
        backtest.local(raw)                            # UTC to clock time, once
        raw["local"] = True
    return raw, True


def scale(c):
    """(factor on the size read off this picture, how unsure that is as a log)"""
    k = SCALE["size"].get("headland" if c.get("webcam_id") == HEADLAND else c["spot"], {}).get(c.get("reader"), {"factor": 1, "sd": .25})
    return k["factor"] * SCALE["set"]["factor"], math.hypot(k["sd"], SCALE["set"]["sd"])


def gaps(last):
    spots = {s["id"]: s for s in model.load_spots()}
    runs, rep, cam, shapes = {}, {}, {}, {}
    def at(day, spot, hours):
        run = runs[day] = runs.get(day) or model.run(weather(day)[0])
        return [run["hours"][spot][h] for h in hours]
    for r in json.loads((ROOT / "research/past_observations.json").read_text(encoding="utf-8")):
        id, seen = {"zavial": "zavial-beach"}.get(r["spot"], r["spot"]), r.get("face_m_est")
        if id in spots and seen and seen > .45 and r["date"] <= last and r["date"] in backtest.stored():
            said = st.mean(x["raw_face"] for x in at(r["date"], id, [h for h in backtest.hours(r.get("time")) if h < 24])) / spots[id]["factor"]
            rep.setdefault(id, {}).setdefault(r["date"], []).append(math.log(seen / photo(r) / max(.15, said)))
    for c in json.loads((ROOT / "research/cam_archive.json").read_text(encoding="utf-8")):
        if c["spot"] in spots and c["spot"] not in SCALE["blind"] and weather(c["date"])[0]:
            x = at(c["date"], c["spot"], [min(23, round(int(c["time"][:2]) + int(c["time"][3:]) / 60))])[0]
            if x["raw_face"] is None:
                continue
            if c["face_m"]:
                f, sd = scale(c)
                cam.setdefault(c["spot"], {}).setdefault(c["date"], []).append((math.log(max(.3, c["face_m"] * f) / max(.3, x["raw_face"] / spots[c["spot"]]["factor"])), sd))
            if c["closing_out"] is not None:
                shapes.setdefault(c["spot"], []).append((c["date"], c["closing_out"], x))
    return spots, rep, cam, shapes


def factor(rep, cam):
    w, m = 1 / PRIOR ** 2, 0.0
    odd = lambda x: max(-.6, min(.6, x))                           # a day almost twice off tells about its weather data, not about the beach
    if rep:                                                        # so a report day that far off is left out; clipped it still pulled (Amado: one 2013 day at x8.7, research/levels.md)
        days = [st.mean(v) for v in rep.values() if abs(st.mean(v)) <= .6]
        if days:
            k = len(days) / REPORT ** 2
            w, m = w + k, m + k * st.mean(days)
    if cam:
        days = [odd(st.mean(x for x, _ in v)) for v in cam.values()]
        noise = st.mean(CAM_DAY ** 2 + (0 if d in backtest.stored() else COARSE_DAY ** 2) for d in cam)
        k = 1 / (st.mean(sd for v in cam.values() for _, sd in v) ** 2 + noise / len(days))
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


def candidate():
    """Beach levels only, without the close-out limits, into engine/levels_candidate.json. model.load_spots() uses them with SURF_LEVELS=1."""
    spots, rep, cam, _ = gaps("2099-01-01")
    got = {id: round(factor(rep.get(id) if len(rep.get(id, {})) > 2 else None, cam[id]), 2) for id in cam}
    (ROOT / "engine/levels_candidate.json").write_text(json.dumps(got, indent=1) + "\n", encoding="utf-8")
    print({id: (spots[id]["factor"], f) for id, f in got.items()})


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
    candidate() if sys.argv[1:2] == ["candidate"] else main(*sys.argv[1:2])
