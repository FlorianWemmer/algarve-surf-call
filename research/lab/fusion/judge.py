"""Unseen weeks: how good is the fused model, by source, against the present model and simple rules?
  venv/bin/python out/judge.py fit [folds] [name] [option=value ...]     fits without each tenth of the weeks, stores predictions (about 5 minutes on 4 cores)
  venv/bin/python out/judge.py show [name]                               tables
options: select=0, use=cam+eye+video+sat, west=1, wide=2, centre=shipped, slope=1 (size slope fixed), tau=3, draws=400
"""
import json, math, os, statistics as st, sys
from multiprocessing import Pool

import numpy as np

os.environ["SURF_SIZE"] = "old"
import fusion as f

FLOOR = {"cam": .3, "photo": .15, "words": .15, "eye": .25, "video": .25, "diary photo": .3, "diary words": .3, "travel": .3, "film": .3}
OPEN = ("diary photo", "diary words", "travel")            # written or photographed on good, bad and flat days alike


def folds(D, k):
    """Whole ISO weeks, dealt out so that every fold gets its share of sightings."""
    n = {}
    for w, s in zip(D.week[D.o_d], D.sat):
        n[w] = n.get(w, 0) + (0 if s else 1)
    rng = np.random.default_rng(7)
    order = sorted(n, key=lambda w: (-n[w], rng.random()))
    load, out = [0] * k, [[] for _ in range(k)]
    for w in order:
        i = int(np.argmin(load))
        out[i].append(w)
        load[i] += n[w]
    return out


def keep(F):
    def g(x):
        p = F.unpack(x)
        return {k: np.array(p[k]) for k in ("h", "B", "A", "S", "O", "pop", "m", "c", "M", "rho")}
    return g


def centre(D, how):
    if how != "shipped":
        return None
    from model import load_spots
    s = {q["id"]: q for q in load_spots()}
    return np.array([math.log(s[b]["factor"] * s[b].get("floor_scale", 1) ** .8) if b in s else 0.0 for b in D.ids])


def wq(v, w, qs):
    o = np.argsort(v)
    c = np.cumsum(w[o])
    return [float(v[o][min(len(v) - 1, np.searchsorted(c, q * c[-1]))]) for q in qs]


def predict(D, F, draws, idx, seed=0):
    """Readings we should have expected, from parameters alone (no knowledge of that week)."""
    rng = np.random.default_rng(seed)
    i, out = F.hi, []
    row = {}
    for n, r in enumerate(D.rep):
        row.setdefault((r["d"], r["b"], r["m"]), n)
    H = np.stack([p["h"] for p in draws])
    spr = np.exp(np.stack([np.zeros(len(H)), np.log(H[:, i["spread archive"]]), np.log(H[:, i["spread era5"]])], 1))
    Bs, As, Ss, Os = (np.stack([p[k] for p in draws]) for k in ("B", "A", "S", "O"))
    for n in idx:
        o, b, g, k = D.obs[n], D.o_b[n], D.o_grp[n], D.kd[D.o_d[n]]
        wsn = "WS"[g]
        fix = D.oL[n] + Bs[:, b] @ D.oX[n] + Os[:, k, g]
        sp_ = spr[:, k]
        grow, rough = np.exp(-H[:, i["small true"]] * np.clip(D.oL[n] - f.Y0, -1.5, 1)), np.exp(-H[:, i["small read"]] * D.xo[n])
        sp_ = sp_ * grow
        sh = np.sqrt((sp_ * H[:, i["day " + wsn]]) ** 2 + (sp_ * H[:, i["beachday " + wsn]]) ** 2)
        rep = 8
        fx = np.repeat(fix, rep)
        e = np.repeat(sh, rep) * rng.normal(size=len(fx))
        hr = np.repeat(H[:, i["hour " + wsn]], rep) * rng.normal(size=len(fx))
        a, s = np.repeat(As[:, D.o_scale[n]], rep), np.repeat(Ss[:, D.o_slope[n]], rep)
        nz = np.repeat(H[:, i["read cam W"] + D.o_noise[n]] * rough * D.o_rough[n], rep) * rng.standard_t(D.o_nu[n], size=len(fx))
        read = lambda y: a + s * (y + hr - D.o_y0[n]) + D.o_y0[n] + nz
        w = np.ones(len(fx))
        rec = {"n": int(n), "true": wq(fx + e + hr, w, (.1, .5, .9)), "read": wq(read(fx + e), w, (.1, .5, .9)), "sd": float(np.std(fx + e + hr)), "L": float(D.oL[n]), "part": [round(float(v), 4) for v in Bs[:, b].mean(0) * D.oX[n]]}
        key = (o["d"], o["b"], o.get("m"))
        if F.select and o.get("kind") in ("guide", "visitor", "again", "diary", "film") and any(q["d"] == o["d"] and q["b"] == o["b"] for q in D.rep):
            q = next(m for m, r in enumerate(D.rep) if r["d"] == o["d"] and r["b"] == o["b"])
            j = np.repeat(np.arange(len(H)), rep)
            z = rng.normal(size=(len(j), 5))
            rho = np.array([p["rho"] for p in draws])[j][:, None]
            u = (np.sqrt(rho) * z[:, :1] + np.sqrt(1 - rho) * (z @ F.W[D.reg[:26]].T)) * np.where(D.grp[:26], H[j, i["day S"]][:, None], H[j, i["day W"]][:, None])
            v = rng.normal(size=(len(j), 26)) * np.where(D.grp[:26], H[j, i["beachday S"]][:, None], H[j, i["beachday W"]][:, None])
            y = D.cL[q] + np.einsum("bk,sbk->sb", D.cX[q], Bs[j][:, :26]) + Os[j][:, k][:, D.grp[:26]] + (spr[:, k])[j][:, None] * np.exp(-H[j, i["small true"]][:, None] * np.clip(D.cL[q] - f.Y0, -1.5, 1)) * (u + v)
            c = D.row_who[q]
            hc = lambda what: H[j, i[f"{f.CHOOSERS[c]} {what}"]][:, None]
            U = np.stack([p["pop"][c] for p in draws])[j] + hc("size") * np.exp(-.5 * ((y - np.array([p["m"][c] for p in draws])[j][:, None]) / hc("width")) ** 2) + hc("wind") * D.cws[q] + hc("tide") * D.ct[q]
            w = np.exp(U[:, b] - np.logaddexp.reduce(U, axis=1))
            rec["chosen"] = wq(read(y[:, b]), w, (.1, .5, .9))
            rec["place"] = float(np.mean(np.exp(U - np.logaddexp.reduce(U, axis=1, keepdims=True)), axis=0)[b])
        out.append(rec)
    return out


def one(job):
    k, hold, opt = job
    use = tuple(opt["use"].split("+")) if opt.get("use") else f.USE
    D = f.Data(use=use, tau=float(opt.get("tau", f.TAU)))
    F = f.Fusion(D, select=opt.get("select", "1") == "1", hold=hold, wide=float(opt.get("wide", 1)), centre=centre(D, opt.get("centre")), slope_known=opt.get("slope") == "1", west=float(opt.get("west", f.WEST)))
    F.on = F.on[np.isin([D.obs[n]["src"] for n in F.on], use)]
    n = int(opt.get("draws", 400))
    dr, info = f.hmc(F, F.dim, n, n, k, keep(F))
    idx = [n for n in range(len(D.obs)) if D.week[D.o_d[n]] in set(hold) and not D.sat[n]]
    return predict(D, F, dr[::2], idx, k), {k_: v for k_, v in info.items() if k_ != "last"}


def fit(k=10, name="main", **opt):
    D = f.Data(use=tuple(opt["use"].split("+"))) if opt.get("use") else f.Data()
    jobs = [(i, h, opt) for i, h in enumerate(folds(D, k))]
    with Pool(4) as P:
        R = P.map(one, jobs, chunksize=1)
    print("acceptance", [round(i["accept"], 2) for _, i in R], "diverged", sum(i["diverged"] for _, i in R))
    rows = []
    for fold, (p, _) in enumerate(R):
        for r in p:
            n = r["n"]
            o = D.obs[n]
            rows.append({**r, "fold": fold, "src": str(D.names[n]), "kind": o.get("kind"), "stars": o.get("stars"), "who": o["who"], "date": o["date"], "week": str(D.week[D.o_d[n]]), "spot": o["spot"], "region": f.REG[D.reg[D.o_b[n]]], "seen": float(o["y"]), "hour": o["hours"][0],
                         "said": float(D.said[n]), "flat": bool(o.get("flat")), "tier": o.get("tier"), "weather": str(D.kind[D.o_d[n]]), **{q: float(np.nanmean(D.T[q][D.o_d[n], D.o_b[n], o["hours"]])) for q in ("per", "dir", "hs", "tm", "tf")}})
    (f.WORK / f"judge_{name}.json").write_text(json.dumps(rows))
    show(name)


# ---------- tables ----------
def rules(rows):
    """The present model with each source's scale, its factors relearned, and the best simple rule: all without the fold in question."""
    import baselines, tune
    from model import load_spots
    fac = {s["id"]: s["factor"] for s in load_spots()}
    for r in rows:
        fl = math.log(FLOOR[r["src"]])
        r["y"], r["ship"] = max(fl, math.log(r["seen"])), max(fl, r["said"])
    for k in sorted({r["fold"] for r in rows}):
        tr, te = [r for r in rows if r["fold"] != k], [r for r in rows if r["fold"] == k]
        src = {s: st.mean(r["y"] - r["ship"] for r in tr if r["src"] == s) if any(r["src"] == s for r in tr) else 0 for s in FLOOR}
        cam, rep = {}, {}
        for r in tr:
            g = max(math.log(.3), math.log(r["seen"])) - max(math.log(.3), r["said"] - math.log(fac.get(r["spot"], 1)))
            if r["src"] == "cam":
                cam.setdefault(r["spot"], {}).setdefault(r["date"], []).append(g)
            elif r["src"] in ("photo", "words") and r["kind"] != "travel" and r["seen"] > .45:
                rep.setdefault(r["spot"], {}).setdefault(r["date"], []).append(g - (math.log(1.2) if r["src"] == "photo" else 0))
        new = {b: math.log(tune.factor(rep.get(b) if len(rep.get(b, {})) > 2 else None, cam[b])) for b in cam}
        for r in te:
            own = [q["y"] - q["ship"] for q in tr if q["who"] == r["who"] and q["src"] == r["src"]] if r["src"] == "cam" else []
            r["ship+"] = r["ship"] + (sum(own) + 3 * src[r["src"]]) / (len(own) + 3)
            r["tuned"] = max(math.log(FLOOR[r["src"]]), r["said"] - math.log(fac.get(r["spot"], 1)) + new.get(r["spot"], math.log(fac.get(r["spot"], 1))))
        for part in (("cam",), ("photo", "words"), OPEN, ("film",)):
            a, b = [{**r, "seen": r["y"]} for r in tr if r["src"] in part], [r for r in te if r["src"] in part]
            if a and b:
                rule = baselines.power_law(a)
                for r in b:
                    r["rule"] = rule(r)
    for r in rows:
        fl = math.log(FLOOR[r["src"]])
        r["raw"], r["fused"] = max(fl, r["true"][1]), max(fl, (r.get("chosen") or r["read"])[1])
        r["plain"] = max(fl, r["read"][1])
    n = {}
    for r in rows:
        n[r["src"], r["spot"], r["date"]] = n.get((r["src"], r["spot"], r["date"]), 0) + 1
    for r in rows:
        r["w"] = 1 / n[r["src"], r["spot"], r["date"]]                     # ten pictures of one beach on one day are one witness
    return rows


def boot(rows, g, n=2000):
    """95% interval of a weighted mean of g(row), drawing whole weeks."""
    wk = sorted({r["week"] for r in rows})
    a = np.array([[sum(r["w"] * g(r) for r in rows if r["week"] == w), sum(r["w"] for r in rows if r["week"] == w)] for w in wk])
    rng = np.random.default_rng(1)
    s = a[rng.integers(0, len(wk), (n, len(wk)))].sum(1)
    m = s[:, 0] / s[:, 1]
    return a[:, 0].sum() / a[:, 1].sum(), *np.quantile(m, [.025, .975])


def line(name, rows, a="ship", b="raw"):
    if len(rows) < 6:
        return print(f"  {name:<30} only {len(rows)}")
    P = lambda x: 100 * (math.exp(x) - 1)
    m = {k: boot(rows, lambda r: abs(r["y"] - r[k])) for k in (a, b)}
    d = boot(rows, lambda r: abs(r["y"] - r[a]) - abs(r["y"] - r[b]))
    bias = {k: math.exp(boot(rows, lambda r: r["y"] - r[k], 2)[0]) for k in (a, b)}
    print(f"  {name:<30} n={len(rows):<4} {a:>6} {P(m[a][0]):3.0f}% [{P(m[a][1]):.0f}, {P(m[a][2]):.0f}] x{bias[a]:.2f}   {b:>6} {P(m[b][0]):3.0f}% [{P(m[b][1]):.0f}, {P(m[b][2]):.0f}] x{bias[b]:.2f}   gain {100 * d[0]:+.1f} [{100 * d[1]:+.1f}, {100 * d[2]:+.1f}]")


def order(rows, key, far=.2):
    """Share of pairs of beaches, seen the same day within two hours, that come out in the right order."""
    good, tot, wk = 0, 0, {}
    for i, a in enumerate(rows):
        for b in rows[i + 1:]:
            if a["date"] == b["date"] and a["spot"] != b["spot"] and abs(a["hour"] - b["hour"]) <= 2 and abs(a["y"] - b["y"]) > far:
                ok = (a["y"] - b["y"]) * (a[key] - b[key])
                v = wk.setdefault(a["week"], [0, 0])
                v[0] += 1 if ok > 0 else .5 if ok == 0 else 0
                v[1] += 1
    v = np.array(list(wk.values()), float)
    rng = np.random.default_rng(1)
    s = v[rng.integers(0, len(v), (2000, len(v)))].sum(1)
    return v[:, 0].sum() / v[:, 1].sum(), *np.quantile(s[:, 0] / s[:, 1], [.025, .975]), int(v[:, 1].sum())


def show(name="main"):
    rows = rules(json.loads((f.WORK / f"judge_{name}.json").read_text()))
    cam = [r for r in rows if r["src"] == "cam"]
    rep = [r for r in rows if r["src"] in ("photo", "words")]
    guide = [r for r in rep if r["kind"] in ("guide", "visitor", "again")]
    own = [r for r in rows if r["src"] in ("eye", "video")]
    free = [r for r in rows if r["src"] in OPEN]
    surf = [r for r in free if not r["flat"]]
    good = [r for r in surf if r["tier"] == "A"]
    film = [r for r in rows if r["src"] == "film"]
    print(f"\n=== {name}: unseen weeks. Typical miss [95%], x = seen / said, gain in log points (positive: the second is better)")
    print("As the app shows it (no scale of the webcam or reader):")
    for a in ("ship", "tuned"):
        line("webcams", cam, a, "raw")
    line("own and video", own, "ship", "raw")
    line("reports of good days", rep, "ship", "raw")
    for n, q in (("ALL-DAY REPORTS, tier A", good), ("  the same, relearned", good), ("  diary photos", [r for r in good if r["src"] == "diary photo"]), ("  travellers' photos", [r for r in good if r["src"] == "travel"]), ("  since Oct 2021", [r for r in good if r["weather"] != "era5"]), ("  before", [r for r in good if r["weather"] == "era5"]), ("  tier B", [r for r in surf if r["tier"] != "A"]), ("  all, flat days too", free)):
        line(n, q, "tuned" if "relearned" in n else "ship", "raw")
    for g in f.REG:
        line("  tier A, " + g, [r for r in good if r["region"] == g], "ship", "raw")
    for n, g in (("FILMS", lambda r: True), ("  since Oct 2021", lambda r: r["date"] >= "2021-10-01"), ("  before", lambda r: r["date"] < "2021-10-01"), *[("  " + k, lambda r, k=k: r["region"] == k) for k in f.REG]):
        line(n, [r for r in film if g(r)], "ship", "raw")
    print("With each source's own scale (learned from other weeks):")
    line("webcams", cam, "ship+", "fused")
    line("webcams, simple rule", cam, "rule", "fused")
    line("guides, choice allowed for", guide, "ship+", "fused")
    line("guides, choice ignored", guide, "ship+", "plain")
    line("ALL-DAY REPORTS, tier A", good, "ship+", "fused")
    line("  all, flat days too", free, "ship+", "fused")
    line("  simple rule", free, "rule", "fused")
    for n, q in (("FILMS", film), ("  since Oct 2021", [r for r in film if r["date"] >= "2021-10-01"])):
        line(n, q, "ship+", "fused")
        line(n + ", simple rule", q, "rule", "fused")
    line("contests", [r for r in rep if r["kind"] == "contest"], "ship+", "fused")
    line("reports, simple rule", rep, "rule", "fused")
    for title, sets in (("coast", [(g, lambda r, g=g: r["region"] == g) for g in f.REG]),
                        ("size said by both", [("under 0.7 m", lambda r: r["mid"] < math.log(.7)), ("0.7 to 1.5 m", lambda r: math.log(.7) <= r["mid"] < math.log(1.5)), ("1.5 to 2.5 m", lambda r: math.log(1.5) <= r["mid"] < math.log(2.5)), ("over 2.5 m", lambda r: r["mid"] >= math.log(2.5))]),
                        ("direction", [("W, up to 295", lambda r: r["dir"] < 295), ("NW 295-320", lambda r: 295 <= r["dir"] < 320), ("over 320", lambda r: r["dir"] >= 320)]),
                        ("period", [("under 10 s", lambda r: r["per"] < 10), ("10 to 13 s", lambda r: 10 <= r["per"] < 13), ("over 13 s", lambda r: r["per"] >= 13)]),
                        ("weather", [(k, lambda r, k=k: r["weather"] == k) for k in ("full", "archive")])):
        print(f"Webcams by {title}:")
        for r in cam:
            r["mid"] = (r["ship"] + r["raw"]) / 2
        for n, g in sets:
            line(n, [r for r in cam if g(r)], "ship+", "fused")
    print("Reports by coast:")
    for g in f.REG:
        line(g, [r for r in guide if r["region"] == g], "ship+", "fused")
    print("Order of two beaches on a webcam the same day:", "  ".join(f"{k} {a:.0%} [{lo:.0%}, {hi:.0%}]" for k in ("ship", "ship+", "rule", "raw", "fused") for a, lo, hi, n in [order(cam, k)]), f"({order(cam, 'raw')[3]} pairs)")
    print("80% ranges, share of readings inside:")
    for n, q in (("webcams", cam), ("guides", guide), ("all-day reports", free), ("films", film), ("contests", [r for r in rep if r["kind"] == "contest"]), ("own and video", own)):
        inside = lambda r: math.log(max(1e-3, r["seen"])) >= (r.get("chosen") or r["read"])[0] - 1e-9 and math.log(r["seen"]) <= (r.get("chosen") or r["read"])[2] or (r["seen"] < .5 and r["src"] == "cam" and (r["read"][0] < math.log(.5)))
        flat = lambda r: r["said"] + math.log(.65) <= math.log(r["seen"]) <= r["said"] + math.log(1.45) or (r["seen"] < .5 and r["src"] == "cam" and r["said"] + math.log(.65) < math.log(.5))
        if q:
            wide = st.mean((r.get("chosen") or r["read"])[2] - (r.get("chosen") or r["read"])[0] for r in q)
            a, b = boot(q, inside), boot(q, flat)
            print(f"  {n:<14} fused {a[0]:.0%} [{a[1]:.0%}, {a[2]:.0%}], width x{math.exp(wide):.2f} from low to high   present x0.65 to 1.45: {b[0]:.0%} [{b[1]:.0%}, {b[2]:.0%}], width x2.23")
    # the same by size and coast, and the interval score (width plus 10 x how far outside; smaller is better), each range moved to the source's scale
    for r in cam:
        c = r["ship+"] - r["ship"]
        r["R1"], r["R2"] = (r["read"][0], r["read"][2]), (r["said"] + c + math.log(.65), r["said"] + c + math.log(1.45))
        for k in ("R1", "R2"):
            r[k] = tuple(max(math.log(.3), v) for v in r[k])
    wink = lambda R, y: R[1] - R[0] + 10 * max(0, R[0] - y) + 10 * max(0, y - R[1])
    for n, g in [("under 0.7 m", lambda r: r["mid"] < math.log(.7)), ("0.7 to 1.5 m", lambda r: math.log(.7) <= r["mid"] < math.log(1.5)), ("1.5 to 2.5 m", lambda r: math.log(1.5) <= r["mid"] < math.log(2.5)), ("over 2.5 m", lambda r: r["mid"] >= math.log(2.5)),
                 *[(k, lambda r, k=k: r["region"] == k) for k in f.REG], ("all webcams", lambda r: True)]:
        q = [r for r in cam if g(r)]
        inn = {k: st.mean(r[k][0] - 1e-9 <= r["y"] <= r[k][1] + 1e-9 for r in q) for k in ("R1", "R2")}
        wid = {k: math.exp(st.mean(r[k][1] - r[k][0] for r in q)) for k in ("R1", "R2")}
        d = boot(q, lambda r: wink(r["R2"], r["y"]) - wink(r["R1"], r["y"]))
        print(f"  {n:<14} n={len(q):<4} fused {inn['R1']:.0%} inside, width x{wid['R1']:.2f}   flat {inn['R2']:.0%} inside, width x{wid['R2']:.2f}   score: flat {st.mean(wink(r['R2'], r['y']) for r in q):.2f}, fused better by {d[0]:+.2f} [{d[1]:+.2f}, {d[2]:+.2f}]")
    q = np.array([r["true"][2] - r["true"][0] for r in rows])
    print("  true size, 80%% range from low to high: x%.2f (west %.2f, Sagres %.2f, south %.2f)" % (math.exp(np.mean(q)), *[math.exp(np.mean([r["true"][2] - r["true"][0] for r in rows if r["region"] == g])) for g in f.REG]))
    fl, wave = [r for r in free if r["flat"]], [r for r in surf if (r["stars"] or 0) >= 3]
    for k in ("ship", "raw"):
        print(f"Flat days {len(fl)}: {k} says under 0.6 m on {st.mean(math.exp(r[k]) < .6 for r in fl):.0%}; surf days {len(wave)}: 0.6 m or more on {st.mean(math.exp(r[k]) >= .6 for r in wave):.0%}; flat ranked below surf in {st.mean((a[k] > b[k]) + .5 * (a[k] == b[k]) for a in wave for b in fl):.0%} of pairs")
    for who, kinds in (("guide", ("guide", "visitor", "again")), ("diary", ("diary",)), ("film", ("film",))):
        gp = [r["place"] for r in rows if "place" in r and r["kind"] in kinds]
        if gp:
            print(f"Choice of the beach, {who}: geometric mean chance given {math.exp(np.mean(np.log(gp))):.3f} (1/26 = 0.038)")


if __name__ == "__main__":
    a = [x for x in sys.argv[2:] if "=" not in x]
    if sys.argv[1] == "fit":
        fit(int(a[0]) if a else 10, a[1] if len(a) > 1 else "main", **dict(x.split("=") for x in sys.argv[2:] if "=" in x))
    else:
        show(*a[:1])
