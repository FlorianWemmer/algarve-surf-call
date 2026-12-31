"""Forecast against the rendered wave, per case, from the outputs of wavecheck.js and the wave lab (lab.js).

    python3 research/lab/wavecheck/analyse.py [WORK=~/surf-gpu-work/wavecheck] [CHECKOUT=the checkout this file is in]

CHECKOUT is the checkout whose page was measured: its web/index.html gives the page data and its engine/ the forecast's
mean wave interval (sets.py), so the scripts can run from one checkout against the build of another.

Reads <WORK>/pagedata.json (the page's data; taken from web/index.html of this checkout if missing), <WORK>/<case>/wavecheck.json and <WORK>/lab/<case>-fine/lab.json.
Writes <WORK>/summary.json and prints one block per case.
"""
import json, math, os, statistics as st, sys

WORK = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/surf-gpu-work/wavecheck")
CHECKOUT = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.."))
CASES = [("arrifana", "2027-01-05", 9), ("arrifana", "2027-01-01", 11), ("amado", "2027-01-01", 10), ("amado", "2027-01-04", 15),
         ("zavial-point", "2027-01-02", 12), ("zavial-point", "2027-01-05", 15), ("praia-da-rocha", "2027-01-03", 12)]
G = 9.81
# engine/sets.py
A, B, TOP, BIG = 2.263, 2.126, 1.27, .85
share = lambda f: math.exp(-A * (TOP * f ** 1.25) ** B)


def r(x, n=2):
    return None if x is None else round(x, n)


def forecast(D, spot, day, hour):
    d = next(x for x in D["days"] if x["d"] == day)
    i = D["hours"].index(hour)
    h = d["h"][spot][i]
    feel = (d.get("feel") or {}).get(spot, [None] * 12)[i]
    brk = (d.get("breaker") or {}).get(spot, [None] * 12)[i]
    rh = ((d.get("rhythm") or {}).get(spot) or (d.get("setTiming") or {}).get(spot))[i]
    return {"face": h[0], "period": h[5], "closeouts": h[9], "throws": (feel or brk)[0], "walls": feel[2] if feel else None,
            "rhythm": rh, "incidence": d["incidence"][spot][i][:2]}


def depth_at(bed, z):
    best = min(bed, key=lambda b: abs(b[0] - z))
    return best[1] if abs(best[0] - z) <= 2.5 else None


def engine_rhythm(cases):
    """The forecast's mean time between waves (sets.rhythm wave_every), from the engine on the same forecast pull."""
    try:
        sys.path.insert(0, os.path.join(CHECKOUT, "engine"))
        from datetime import date
        import model, learn, sets
        raw = model.load()
        out = model.run(raw, learn.corrections(raw, date(2026, 12, 31)))
        res = {}
        for spot, day, hour in cases:
            r = out["hours"][spot][out["times"].index(f"{day}T{hour:02d}:00")]
            res[(spot, day, hour)] = sets.rhythm(r["parts"], r["face"])
        return res
    except Exception as e:                                         # the engine is optional here
        print("no engine:", e)
        return {}


def case(D, spot, day, hour, eng=None):
    name = f"{spot}-{day[5:7]}{day[8:10]}-{hour}"
    w = json.load(open(f"{WORK}/{name}/wavecheck.json"))
    F = forecast(D, spot, day, hour)
    info, face, P = w["info"], w["info"]["face"], w["info"]["P"]
    out = {"case": name, "forecast": F, "scene": {"face": face, "period": P, "pitching": info["pitching"], "between": info["between"], "interval_s": info["interval"],
                                                   "closing": info["closing"], "uneven": info["uneven"]}}
    # ---- 1. face ----
    x0 = w["waves"][0]
    top = next(v for v in x0["waves"] if v["n"] == info["lipat"]["wave"])
    sets = [v for v in x0["waves"] if v["group"] >= BIG]
    out["face"] = {"top_wave": {"group": top["group"], "intended": top["intended"], "rendered_max": top["max_face_before_break"],
                                "ratio_to_forecast": r(top["max_face_before_break"] / face), "ratio_to_intended": r(top["max_face_before_break"] / top["intended"])},
                   "set_waves_tracked": [[v["n"], v["group"], v["intended"], v["max_face_before_break"]] for v in sets],
                   "set_waves_mean_ratio_to_intended": r(st.mean(v["max_face_before_break"] / v["intended"] for v in sets)) if sets else None,
                   # before any lip leaves (1 s before the white): the face as it stands up, against the set plan (face x group)
                   "top_pre_over_plan": r(top["max_face_pre"] / (face * top["group"])) if top.get("max_face_pre") else None,
                   "top_pre_over_forecast": r(top["max_face_pre"] / face) if top.get("max_face_pre") else None,
                   "set_waves_pre_over_plan": r(st.mean(v["max_face_pre"] / (face * v["group"]) for v in sets)) if sets and all(v.get("max_face_pre") for v in sets) else None,
                   "biggest_of_each_set_over_face": r(st.mean(max(info["heights"][4 * k:4 * k + 4]) for k in range(10) if info["plan"][20])),
                   "d0_set_face_mean_over_face": r(w["sets"]["set_face_mean"] / face), "d0_set_face_max_over_face": r(w["sets"]["set_face_max"] / face)}
    cols = [c for c in w["peel"]["columns"] if abs(c[0]) <= 60 and c[2]]
    if cols:
        fs = sorted(c[2] for c in cols)
        out["face"]["along_crest_top_wave"] = {"p10": r(fs[len(fs) // 10]), "median": r(fs[len(fs) // 2]), "p90": r(fs[9 * len(fs) // 10]), "over_intended_x0": r(fs[len(fs) // 2] / top["intended"])}
    # ---- 2. rhythm ----
    s, rh = w["sets"], F["rhythm"]
    worth = share(max(.5, .6 / F["face"]))
    def pct(v, q):
        v = sorted(v); x = q * (len(v) - 1); i = int(x)
        return None if not v else v[i] if i + 1 >= len(v) else v[i] + (x - i) * (v[i + 1] - v[i])
    low = max(.5, .6 / face)
    x = (eng or {}).get((spot, day, hour)) or {}
    out["rhythm"] = {"period": [F["period"], s["period_mean"]], "mean_wave_interval_s": [x.get("wave_every"), s["period_mean"]],
                     "set_every_min": [rh[0], s["wait_mean_min"]], "set_every_p10": [rh[1], r(pct(s["waits"], .1))], "set_every_p90": [rh[2], r(pct(s["waits"], .9))],
                     "waves_per_set": [rh[3], s["waves_per_set"]], "small_face": [rh[4], s["small_face_mean"]],
                     "small_every_s": [rh[5] if len(rh) > 5 else None, s["small_every_s"]], "biggest_hour": [rh[6] if len(rh) > 6 else None, s["biggest_per_hour"]],
                     "share_below_worth": [r(1 - worth), r(sum(h < low for h in s["heights"]) / len(s["heights"]))], "share_in_sets": [None, s["share_big"]],
                     "lowest_wave_over_face": r(min(s["heights"])),
                     "zero_crossings_per_cycle": [s["cycle"], (s.get("crossings") or {}).get("waves")],
                     "share_below_half_face": [r(1 - share(.5)), r(sum(h < .5 for h in s["heights"]) / len(s["heights"]))],
                     "half_face_interval_s": [r(x["wave_every"] / share(.5)) if x.get("wave_every") else None, r(s["period_mean"] * len(s["heights"]) / max(1, sum(h >= .5 for h in s["heights"])))],
                     "sets_per_cycle": s["sets"], "cycle_waves": s["cycle"]}
    # ---- 3/4/6 from the track of the highest wave at x=0: [t, z from the bank, crest y, face, steepest front deg, breaking] ----
    tr, bed, bank = w["topTracks"][0], info["bed"], x0["bank"]
    zone = [e for e in tr if -60 <= e[1] <= 30]
    im = max(range(len(tr)), key=lambda i: tr[i][3] if -60 <= tr[i][1] <= 30 else -1)
    m = tr[im]
    hb = depth_at(bed, m[1] + bank)
    on = next((e for e in tr if e[5] > .5), None)
    shore = x0["shore"]
    slope = hb / (shore - (m[1] + bank)) if hb and shore else None
    L0 = G * P * P / (2 * math.pi)
    H0 = (F["face"] / (.39 * G ** .2 * P ** .4)) ** 1.25          # Komar & Gaughan (1972), inverted
    xi0 = slope / math.sqrt(H0 / L0) if slope else None
    xib = slope / math.sqrt(F["face"] / L0) if slope else None
    kind = lambda xi: None if xi is None else "spilling" if xi < .5 else "plunging" if xi < 3.3 else "surging"
    Lb = P * math.sqrt(G * hb) if hb else None
    out["break"] = {"max_face": m[3], "at_from_bank_m": m[1], "t_s": m[0], "depth": hb, "H_over_h": r(m[3] / hb) if hb else None,
                    "white_onset_from_bank_m": on[1] if on else None, "white_lag_m": r(on[1] - m[1]) if on else None, "white_lag_s": r(on[0] - m[0]) if on else None,
                    "face_at_white_onset_over_max": r(on[3] / m[3]) if on else None,
                    "beach_slope": r(slope, 3), "xi0": r(xi0), "xib": r(xib), "battjes": kind(xi0), "scene": "plunging" if info["pitching"] > .5 else "mixed" if info["pitching"] > 0 else "spilling"}
    # build-up
    b = []
    for dd in (25, 50, 100, 150, 200):
        e = min(tr[:im + 1], key=lambda q: abs(q[1] - (m[1] - dd)))
        if abs(e[1] - (m[1] - dd)) > 4:
            b.append([dd, None]); continue
        h = depth_at(bed, e[1] + bank)
        b.append([dd, r(e[3] / m[3]), r((hb / h) ** .25, 2) if h and hb else None, r(e[4], 1), r(h, 2)])
    # local bed slope round the break: depth 25 m outside against 25 m inside
    ha, hc = depth_at(bed, m[1] + bank - 25), depth_at(bed, m[1] + bank + 25)
    out["break"]["local_slope"] = r((ha - hc) / 50, 3) if ha and hc else None
    if out["break"]["local_slope"] and out["break"]["local_slope"] > 0:
        out["break"]["xi0_local"] = r(out["break"]["local_slope"] / math.sqrt(H0 / L0))
    out["build"] = {"designed_shoal": w["sets"].get("designed_shoal"), "rows": b, "steep_at_max_face": m[4], "steepest_2s_before": max((e[4] for e in tr if m[0] - 2 <= e[0] <= m[0]), default=None),
                    "steepest_1s_after": max((e[4] for e in tr if m[0] <= e[0] <= m[0] + 1), default=None)}
    # bore
    after = [e for e in tr if e[0] > m[0]]
    half = next((e for e in after if e[3] < .5 * m[3]), None)
    bore = []
    for dd in (10, 20, 40, 60):
        e = next((q for q in after if q[1] >= m[1] + dd), None)
        h = depth_at(bed, e[1] + bank) if e else None
        bore.append([dd, r(e[3] / m[3]) if e else None, r(e[3] / h) if e and h and h > 0 else None])
    out["bore"] = {"half_at_m": r(half[1] - m[1], 1) if half else None, "L_break": r(Lb, 1), "half_in_L": r((half[1] - m[1]) / Lb) if half and Lb else None,
                   "rows_H_over_Hmax_and_H_over_h": bore}
    f = w["foam"]
    out["foam"] = {"life_s": f["life_s"], "points": [[p["out"], p["fresh_half_s"], p["fresh_tenth_s"], p["lace_at_peak"]] for p in f["points"] if p["peak"]]}
    # ---- 5. peel along the crest of the highest wave (waves map, |x| <= 60 m) ----
    pc = sorted((c for c in w["peel"]["columns"] if abs(c[0]) <= 60 and c[1] is not None), key=lambda c: c[0])
    if pc:
        t0 = min(c[1] for c in pc)
        speeds = []
        for i in range(len(pc)):
            win = [c for c in pc if abs(c[0] - pc[i][0]) <= 5]
            if len(win) < 6:
                continue
            mx, mt = st.mean(c[0] for c in win), st.mean(c[1] for c in win)
            sxx = sum((c[0] - mx) ** 2 for c in win)
            k = sum((c[0] - mx) * (c[1] - mt) for c in win) / sxx        # s per m
            speeds.append(min(100, 1 / abs(k)) if abs(k) > 1e-6 else 100)
        c_b = math.sqrt(G * hb) if hb else info["c_bank"]
        vp = st.median(speeds) if speeds else None
        # separate starts: local minima of the onset time along the crest that lie 0.5 s or more below the highest onset
        # between them and the next start on either side (prominence)
        ts = [c[1] for c in pc]
        mins = []
        for i in range(len(ts)):
            if any(ts[j] < ts[i] for j in range(max(0, i - 2), min(len(ts), i + 3))):
                continue
            left = next((j for j in range(i - 1, -1, -1) if ts[j] < ts[i]), None)
            right = next((j for j in range(i + 1, len(ts)) if ts[j] < ts[i]), None)
            pl = max(ts[left:i]) - ts[i] if left is not None else 9
            pr = max(ts[i + 1:right + 1]) - ts[i] if right is not None else 9
            if min(pl, pr) >= .5 and not (mins and ts[mins[-1]] == ts[i] and all(ts[j] >= ts[i] for j in range(mins[-1], i))):
                mins.append(i)
        mins = [pc[i] for i in mins]
        out["peel"] = {"onset_spread_s": r(max(c[1] for c in pc) - t0), "share_within_1s": r(sum(c[1] <= t0 + 1 for c in pc) / len(pc)),
                       "share_within_2s": r(sum(c[1] <= t0 + 2 for c in pc) / len(pc)),
                       "median_speed_ms": r(vp, 1), "p25_speed": r(sorted(speeds)[len(speeds) // 4], 1) if speeds else None, "p75_speed": r(sorted(speeds)[3 * len(speeds) // 4], 1) if speeds else None,
                       "crest_speed": r(c_b, 1), "peel_angle_deg": r(math.degrees(math.atan2(c_b, vp)), 0) if vp else None, "separate_starts": len(mins),
                       "starts_at_x": [c[0] for c in mins], "columns": len(pc)}
    # lip weight as the lip leaves, and the sheet's thickness
    lips = [c for c in w["peel"]["lip"] if abs(c[0]) <= 60 and c[1] is not None]
    sh = w["peel"].get("sheet") or []
    out["lip"] = {"pitching": info["pitching"], "forecast_throws": F["throws"], "columns_throwing": f"{len(lips)}/{len([c for c in w['peel']['lip'] if abs(c[0]) <= 60])}",
                  "weight_at_leave_median": r(st.median(c[4] for c in lips)) if lips else 0,
                  "sheet_root_thick_over_H": r(st.median(q[1] for q in sh), 3) if sh else None, "sheet_median_thick_over_H": r(st.median(q[2] for q in sh), 3) if sh else None}
    lab = f"{WORK}/lab/{name}-fine/lab.json"
    if os.path.exists(lab):
        L = json.load(open(lab))
    if os.path.exists(lab) and "moments" not in L:              # a wave that does not throw: the lab finds no column
        out["lip"]["lab"] = (L.get("error") or "no result")[:120]
    elif os.path.exists(lab):
        ms = [q for q in L["moments"] if q["t"] <= 1.3]
        landed = next((q for q in L["moments"] if q.get("tip") and q["tip"]["state"] == 2), None)
        tubes = [q["tube"] for q in L["moments"] if q.get("tube")]
        tb = max(tubes, key=lambda t: t["area"]) if tubes else None
        out["lip"].update({"lab_column_x": L["cut"]["x"], "lab_H": L["cut"]["H"],
                           "face_deg_max_t0_1.3": max(q.get("face_deg", 0) for q in ms if q["t"] >= 0),
                           "tip_landing_ahead_H": landed["tip"]["z"] if landed else None, "tip_landing_y_H": landed["tip"]["y"] if landed else None,
                           "tip_thick_H": max((q["tip"]["thick"] for q in L["moments"] if q.get("tip")), default=None),
                           "tube_box_w_h_H": [tb["width"], tb["height"]] if tb else None, "tube_box_ratio": r(tb["width"] / tb["height"]) if tb else None,
                           "tube_ellipse_ratio": r(tb["ellipse"][0] / tb["ellipse"][1]) if tb else None, "tube_area_H2": tb["area"] if tb else None,
                           "white_over_crest_H": max((q.get("white_over_crest") or -9 for q in L["moments"]), default=None),
                           # the front, crest to trough, in H, while the lip is in the air (t .5 to 1)
                           "front_length_H": [r(q["trough"][0] - q["crest"][0]) for q in L["moments"] if .5 <= q["t"] <= 1 and q.get("trough") and q.get("crest")],
                           "face_height_lab_H": max(q.get("face_height", 0) for q in L["moments"])})
    return out


def main():
    if not os.path.exists(f"{WORK}/pagedata.json"):              # the page's data, from the page the cases were measured on
        import re
        page = open(os.path.join(CHECKOUT, "web/index.html"), encoding="utf-8").read()
        open(f"{WORK}/pagedata.json", "w").write(re.search(r'<script id="data" type="application/json">(.*?)</script>', page, re.S).group(1))
    D = json.load(open(f"{WORK}/pagedata.json"))
    # only the cases that were measured (and did not fail)
    path = lambda c: f"{WORK}/{c[0]}-{c[1][5:7]}{c[1][8:10]}-{c[2]}/wavecheck.json"
    done = [c for c in CASES if os.path.exists(path(c)) and "error" not in json.load(open(path(c)))]
    for c in CASES:
        if c not in done:
            print("not measured:", *c)
    eng = engine_rhythm(done)
    res = [case(D, *c, eng=eng) for c in done]
    json.dump(res, open(f"{WORK}/summary.json", "w"), indent=1)
    for c in res:
        print("=" * 100)
        print(c["case"], json.dumps(c["forecast"]))
        for k in ("scene", "face", "rhythm", "break", "build", "bore", "foam", "peel", "lip"):
            print(f"  {k}: {json.dumps(c.get(k))}")


if __name__ == "__main__":
    main()
