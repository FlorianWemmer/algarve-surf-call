"""Does the lip rule in character.py hold?   python3 engine/character_check.py

Labels: research/lab/labels/ (photos of guides, judged by eye, one row per beach and day) and labels/*.json (dated texts: {"date", "time", "spot", "lip": [classes], "from": "words"}).
Fits on days up to LAST, tests on later ones, then on every day with that day left out, against simpler rules, and asks what else would help.
"""
import json, math, os, random, statistics as st

os.environ["SURF_DEFAULT_TASTE"] = "1"
import archive_day, backtest, model

LAST, ROOT = "2025-06-30", backtest.ROOT
ID = {"zavial": "zavial-beach"}


def labels():
    """y: share of the day's judged waves that throw. A text says barrel (1) or soft (0); vaguer ones are left out."""
    out, photos = [], {p["number"]: p for p in json.loads((ROOT / "research/lab/labels/photo_labels.json").read_text(encoding="utf-8"))["photos"]}
    for s in json.loads((ROOT / "research/lab/labels/sessions.json").read_text(encoding="utf-8"))["sessions"]:
        lips = [photos[n]["lip"] for n in s["photos"] if photos[n]["lip"] is not None]
        if lips:
            out.append({"date": s["date"], "time": s["from_time"], "spot": s["spot"], "y": sum(x >= 2 for x in lips) / len(lips), "words": 0.0, "photo": s["face_m_typical"], "shoulder": s["shoulder_mean"]})
    have = {(x["date"], x["spot"]) for x in out}
    for f in sorted((ROOT / "research/lab/labels").glob("words*.json")):
        for o in json.loads(f.read_text(encoding="utf-8")):
            key, lip = (o["date"], ID.get(o["spot"], o["spot"])), o.get("lip") or []
            lip = lip if isinstance(lip, list) else [lip]
            if key not in have and lip and (min(lip) >= 2 or max(lip) <= 1):
                have.add(key)
                out.append({"date": key[0], "time": o.get("time"), "spot": key[1], "y": float(min(lip) >= 2), "words": float(o.get("from") == "words"), "photo": None, "shoulder": None})
    return out


def replay(L):
    spots, runs, out = {s["id"]: s for s in model.load_spots()}, {}, []
    for x in L:
        s = spots.get(x["spot"])
        if s and x["date"] not in runs:
            raw = backtest.stored().get(x["date"]) or archive_day.day(x["date"])
            runs[x["date"]] = model.run(raw) if raw else None
        if not s or not runs[x["date"]]:
            continue
        run = runs[x["date"]]
        rows = [(run["hours"][s["id"]][h], run["sea"][h]) for h in backtest.hours(x["time"]) if h < 24 and not run["hours"][s["id"]][h]["gone"]]
        if rows:
            m = lambda f: st.mean(f(r, z) for r, z in rows)
            against = lambda r, z: -r["wind"] * math.cos(math.radians(r["wdir"] - s["facing"]))
            out.append({**x, "size": m(lambda r, z: math.log(max(.2, r["raw_face"]))), "low tide": m(lambda r, z: -z), "offshore wind": m(against), "period": m(lambda r, z: r["period"]),
                        "hollow": s["hollow"], "shape": m(lambda r, z: r["shape"])})
    return out


def solve(A, b):
    n, M = len(b), [r[:] + [c] for r, c in zip(A, b)]
    for i in range(n):
        p = max(range(i, n), key=lambda k: abs(M[k][i])); M[i], M[p] = M[p], M[i]
        for k in range(n):
            if k != i:
                q = M[k][i] / M[i][i]
                M[k] = [a - q * c for a, c in zip(M[k], M[i])]
    return [M[i][n] / M[i][i] for i in range(n)]


def fit(T, cols):
    """Logistic: constant, one weight per column, and an offset for texts, whose writers mention barrels more readily. Extra columns are held back a little."""
    mu, sd = {c: st.mean(x[c] for x in T) for c in cols}, {c: st.pstdev(x[c] for x in T) or 1 for c in cols}
    row = lambda x: [1.0, x["words"]] + [(x[c] - mu[c]) / sd[c] for c in cols]
    n, w = len(cols) + 2, [0.0] * (len(cols) + 2)
    p = lambda r: 1 / (1 + math.exp(-max(-30, min(30, sum(a * b for a, b in zip(w, r))))))
    X = [(row(x), x["y"]) for x in T]
    for _ in range(25):
        g, H = [0.0] * n, [[1e-6 * (i == j) for j in range(n)] for i in range(n)]
        for r, y in X:
            q = p(r)
            for i in range(n):
                g[i] += (y - q) * r[i]
                for j in range(n):
                    H[i][j] += q * (1 - q) * r[i] * r[j]
        for i in range(3, n):
            g[i] -= w[i]; H[i][i] += 1
        w = [a + b for a, b in zip(w, solve(H, g))]
    plain = (w[0] - w[2] * mu["size"] / sd["size"], w[2] / sd["size"]) if cols == ["size"] else None
    return (lambda x: p(row(x))), plain


loss = lambda p, y: -(y * math.log(max(1e-6, p)) + (1 - y) * math.log(max(1e-6, 1 - p)))


def wilson(k, n):
    if not n:
        return "-"
    p, z = k / n, 1.96
    m, r = (p + z * z / 2 / n) / (1 + z * z / n), z * math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / (1 + z * z / n)
    return f"{k}/{n} {p:.0%} ({m - r:.0%}-{m + r:.0%})"


def beats(A, B, D, n=2000):
    """Mean difference in loss and its 95% range, days resampled"""
    by = {}
    for a, b, x in zip(A, B, D):
        by.setdefault(x["date"], []).append(a - b)
    random.seed(3)
    q = sorted(st.mean(v for d in random.choices(list(by), k=len(by)) for v in by[d]) for _ in range(n))
    return f"{st.mean(a - b for a, b in zip(A, B)):+.3f} ({q[n // 40]:+.3f} to {q[-n // 40]:+.3f})"


def simple(train):
    P = [x for x in train if not x["words"]]
    own = {s: st.mean(x["y"] for x in P if x["spot"] == s) >= .5 for s in {x["spot"] for x in P}}
    cut = max((0, .5, 1, 1.5, 2, 3), key=lambda c: sum((x["hollow"] >= c) == (x["y"] >= .5) for x in P))
    return {"never throws": lambda x: False, "beach's usual lip": lambda x: own.get(x["spot"], False), "'hollow' in spots.json": lambda x: x["hollow"] >= cut, "throws from 1.6 m": lambda x: x["size"] >= math.log(1.6)}


def show(title, D, P, R):
    yes, no = [i for i, x in enumerate(D) if x["y"] >= .5], [i for i, x in enumerate(D) if x["y"] < .5]
    print(f"\n{title}: {len(D)} beach-days, {len(yes)} threw")
    for name, f in [("size, even odds", [p >= .5 for p in P])] + [(k, v) for k, v in R.items()]:
        print(f"  {name:<24} all {wilson(sum(f[i] for i in yes) + sum(not f[i] for i in no), len(D)):<22} threw {wilson(sum(f[i] for i in yes), len(yes)):<22} soft {wilson(sum(not f[i] for i in no), len(no))}")
    print(f"  a throwing day gets the higher number: {sum((P[a] > P[b]) + .5 * (P[a] == P[b]) for a in yes for b in no) / len(yes) / len(no):.0%} of pairs")
    print("  threw, by our size: " + ", ".join(f"{a}-{b} m {wilson(sum(D[i]['y'] >= .5 for i in q), len(q))}" for a, b in ((0, 1.2), (1.2, 2), (2, 9)) for q in [[i for i, x in enumerate(D) if a <= math.exp(x["size"]) < b]]))


if __name__ == "__main__":
    T = replay(labels())
    old, D = [x for x in T if x["date"] <= LAST], [x for x in T if not x["words"]]
    new = [x for x in D if x["date"] > LAST]
    f, k = fit(old, ["size"])
    print(f"up to {LAST}: START {k[0]:.2f}, STEEP {k[1]:.2f};  all days: " + "START {:.2f}, STEEP {:.2f}".format(*fit(T, ["size"])[1]))
    show(f"After {LAST}, never used", new, [f(x) for x in new], {n: [r(x) for x in new] for n, r in simple(old).items()})
    print("  loss against always the average: " + beats([loss(f(x), x["y"]) for x in new], [loss(st.mean(y["y"] for y in old if not y["words"]), x["y"]) for x in new], new))
    out = {}
    for cols in (["size"], ["size", "low tide"], ["size", "offshore wind"], ["size", "period"], ["size", "hollow"], ["size", "low tide", "offshore wind", "period", "hollow"]):
        out["+".join(cols)] = [fit([y for y in T if y["date"] != x["date"]], cols)[0](x) for x in D]
    rules = [simple([y for y in T if y["date"] != x["date"]]) for x in D]
    show("All days, each left out in turn", D, out["size"], {n: [r[n](x) for r, x in zip(rules, D)] for n in rules[0]})
    L = {n: [loss(p, x["y"]) for p, x in zip(P, D)] for n, P in out.items()}
    print("\nwhat else helps (loss, less is better; 95% range):")
    print(f"  size alone {st.mean(L['size']):.3f}; against always the average {beats(L['size'], [loss(st.mean(y['y'] for y in D if y['date'] != x['date']), x['y']) for x in D], D)}")
    for n in list(L)[1:]:
        print(f"  {n:<52} {beats(L[n], L['size'], D)}")
    S = [x for x in D if x["shoulder"] is not None and x["shape"] > 0]
    a, b = [x["shape"] for x in S if x["shoulder"] < 1], [x["shape"] for x in S if x["shoulder"] >= 1.5]
    print(f"\nopen face: shape() is higher where photos show no shoulder ({len(a)}) than where they show a long one ({len(b)}) in {sum((p > q) + .5 * (p == q) for p in a for q in b) / len(a) / len(b):.0%} of pairs")
    n = {}
    for x in T:
        n[x["spot"]] = n.get(x["spot"], 0) + 1
    print("beach-days per beach:", dict(sorted(n.items(), key=lambda x: -x[1])), "\nnone:", [s["id"] for s in model.load_spots() if s["id"] not in n])
