"""Does the fit find the truth when guides only report good days? Invented worlds with known parameters on the real days.
  venv/bin/python out/simulate.py [worlds] [sea|forecast]        about 10 minutes on 4 cores
forecast: the guide decides by a forecast that knows nothing of the day's error, which the fit does not know (a wrong assumption on purpose).
Truth: physics slope exactly right, beach factors, day errors, noise drawn from the model; a guide who chooses as strongly as the real one seems to."""
import json, sys
from multiprocessing import Pool

import numpy as np

import fusion as f

KEEP = lambda F: lambda x: (lambda p: np.concatenate([p["B"].ravel(), p["M"].ravel(), p["h"], p["m"][:1]]))(F.unpack(x))


def world(seed, by="sea"):
    """(records, quiet days, true parameters, D0, true size on every choice row)"""
    rng = np.random.default_rng(100 + seed)
    D = f.Data(records=[r for r in json.loads((f.WORK / "evidence.json").read_text()) if r.get("kind") not in ("diary", "travel", "film", "film contest")])      # guides, webcams, satellite, our own: the sources known at first
    D.fresh = {}
    F = f.Fusion(D)
    x = rng.normal(size=F.dim)
    x[F.shape["h"][0]] *= .5
    nk = len(D.K)
    M = F.shape["M"][0]
    z = x[M]
    z[1], z[[nk + 1, 2 * nk + 1, 3 * nk + 1]] = 0, 0               # slope: as the physics says
    x[M] = z
    for n, v in (("choice size", 4.5), ("choice width", .5), ("choice day", .5), ("choice wind", 1.8)):
        x[F.shape["h"][0].start + F.hi[n]] = (np.log(v) - F.h0[F.hi[n]]) / F.hs[F.hi[n]]
    x[F.shape["m"][0]] = 0
    p = F.unpack(x)
    E, _ = F.latent(x, p)
    h, i = p["h"], F.hi
    yc = D.cL + np.einsum("rbk,bk->rb", D.cX, p["B"][:26]) + E[D.row_cell]
    go = yc if by == "sea" else yc - E[D.row_cell]
    U = p["pop"][0] + h[i["choice size"]] * np.exp(-.5 * ((go - p["m"][0]) / h[i["choice width"]]) ** 2) + h[i["choice wind"]] * D.cws + h[i["choice tide"]] * D.ct
    lse = np.log(np.exp(U).sum(1))
    eta = h[i["choice day"]] * (lse - np.median(lse[D.dayrow])) * 1.0 + .3
    went = np.where(D.dayrow, rng.random(len(eta)) < 1 / (1 + np.exp(-eta)), D.post > 0)
    sd = lambda n, g: np.hypot(h[i[n]], h[i["hour S" if g else "hour W"]])
    recs, quiet = [], []
    rows = [(r["d"], r["hours"]) for r in D.rep] + [(d, list(range(9, 17))) for d in D.row_d[D.nrep:]]
    for n, (d, hrs) in enumerate(rows):
        if not went[n]:
            quiet.append(d)
            continue
        P = np.exp(U[n] - lse[n])
        b = rng.choice(26, p=P / P.sum())
        m = np.exp(p["A"][D.scales.index("photo")] + p["S"][1] * (yc[n, b] - f.Y0) + f.Y0 + np.hypot(h[i["read photo"]] * np.exp(-h[i["small read"]] * np.clip(D.cL[n, b] - f.Y0, -1.5, 1)), h[i["hour S" if D.grp[b] else "hour W"]]) * rng.normal())
        recs.append({"src": "report", "who": "photo", "kind": "guide", "date": str(D.days[d]), "hours": [int(v) for v in hrs], "spot": str(D.ids[b]), "m": float(max(.31, m))})
    b, c = D.o_b, D.o_cell
    y = D.oL + np.einsum("ij,ij->i", D.oX, p["B"][b]) + np.where(D.sat, 0, E[c])
    sl = p["S"][D.o_slope]
    scn = np.append(x[F.shape["scene"][0]], 0)[D.o_scene] * h[[i["scene W"], i["scene S"]]][D.o_grp]
    mu = p["A"][D.o_scale] + sl * (y - D.o_y0) + np.where(D.sat, 0, D.o_y0) + D.oN @ p["N"] + D.sat * scn
    s = np.hypot(h[i["read cam W"] + D.o_noise] * D.o_rough * np.exp(-h[i["small read"]] * D.xo), ~D.sat * sl * h[i["hour W"] + D.o_grp])
    r = np.exp(mu + s * rng.normal(size=len(mu)))
    for o, v, name in zip(D.obs, r, D.names):
        if name == "sat":
            recs.append({**o, "width": float(v), "width90": float(v)})
        elif o["src"] != "report":
            recs.append({**o, "m": float(v)})
        elif o["kind"] == "contest":
            recs.append({**o, "m": float(v)})
    return recs, np.array(sorted(set(quiet)), int), p, D, F, yc


def fit(job):
    seed, use, select, by = job
    recs, quiet, p, D0, F0, yc = world(seed, by)
    if use == "reports":
        recs = [r for r in recs if r["src"] == "report" and r["kind"] == "guide"]
    D = f.Data(records=recs, quiet=quiet, use=f.USE)
    D.fresh = {}
    F = f.Fusion(D, select=select)
    out, info = f.hmc(F, F.dim, 350, 350, seed, KEEP(F))
    a = np.array(out)
    nb, nk = len(D.ids), len(D.K)
    B = a[:, :nb * nk].reshape(-1, nb, nk)
    M = a[:, nb * nk:nb * nk + 3 * nk].reshape(-1, 3, nk)
    # what a beach does on an average, a small and a big day: error of the size everywhere, not only where he went
    X, L = D0.cX, D0.cL
    e = np.einsum("rbk,bk->rb", X, B.mean(0)[:26] - p["B"][:26])
    real = L > np.log(.4)
    small, big = real & (L < np.log(.9)), L > np.log(2.2)
    q = np.quantile(B[:, :, 0], [.1, .9], axis=0)
    slope = B[:, :26, 1].mean(1)
    ql = np.quantile(slope, [.1, .9])
    t = p["B"][:26, 1].mean()
    return {"seed": seed, "use": use, "select": select, "slope": float(slope.mean() - t), "slope in 80%": bool(ql[0] <= t <= ql[1]), "small": float(e[small].mean()), "big": float(e[big].mean()), "all": float(np.abs(e[real]).mean()),
            "level": float((B.mean(0) - p["B"])[:26, 0].mean()), "factor rmse": float(np.sqrt(((B.mean(0) - p["B"])[:26, 0] ** 2).mean())), "factor in 80%": float(((q[0] <= p["B"][:, 0]) & (p["B"][:, 0] <= q[1]))[:26].mean()),
            "day W": float(a[:, nb * nk + 3 * nk + F.hi["day W"]].mean() / p["h"][F.hi["day W"]]), "accept": info["accept"], "best size": float(a[:, -1].mean() - p["m"][0])}


if __name__ == "__main__":
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 10
    by = sys.argv[2] if len(sys.argv) > 2 else "sea"
    jobs = [(s, u, c, by) for s in range(n) for u in ("all", "reports") for c in (True, False)]
    with Pool(4) as P:
        R = P.map(fit, jobs, chunksize=1)
    (f.WORK / f"simulate_{by}.json").write_text(json.dumps(R, indent=1))
    for u in ("all", "reports"):
        for c in (True, False):
            q = [r for r in R if r["use"] == u and r["select"] == c]
            print(f"{u:<8} {'choice modelled' if c else 'naive':<16}", "  ".join(f"{k} {np.mean([r[k] for r in q]):+.3f} (se {np.std([r[k] for r in q]) / len(q) ** .5:.3f})" for k in ("slope", "slope in 80%", "small", "big", "all", "level", "factor rmse", "factor in 80%", "best size")))
