"""Fit everything and write the small file the engine reads.
  venv/bin/python out/export.py                 all evidence -> out/params.json and engine/sizes.json (about 4 minutes)
  venv/bin/python out/export.py 2026-11-16 f    without anything seen from that day on -> f (for replay.py)
"""
import json, math, os, sys
from datetime import date
from multiprocessing import Pool

os.environ["SURF_SIZE"] = "old"
import numpy as np

import fusion as f
import judge


def chain(job):
    seed, hold, warm, draws = job
    D = f.Data()
    F = f.Fusion(D, hold=hold)
    out, info = f.hmc(F, F.dim, warm, draws, seed, judge.keep(F))
    info.pop("last")
    return out, info


def closes(D, ratio):
    """Arrifana's and Amado's close-out limits were read off webcams in the old model's metres: carry them over at the size of the limit."""
    from model import load_spots
    out = {}
    for s in load_spots():
        if s["id"] in ("arrifana", "amado"):
            c = s["closes"]
            out[s["id"]] = [round(c["face"] * ratio(s["id"], c["face"]), 2), *c["tide"]]
    return out


def main(until=None, to=None):
    D = f.Data()
    hold = [w for w in sorted(set(D.week)) if until and w >= f.ISO(until)]
    with Pool(4) as P:
        R = P.map(chain, [(s, hold, *((600, 1200) if not until else (400, 400))) for s in range(4)])
    names = ("h", "B", "A", "S", "O", "M", "pop", "rho", "m")
    X = {k: np.stack([[p[k] for p in r[0]] for r in R]) for k in names}               # chains x draws x ...
    flat = {k: v.reshape(-1, *v.shape[2:]) for k, v in X.items()}
    F = f.Fusion(D, hold=hold)
    i = F.hi
    fit = {}
    for k in ("h", "B", "A", "S"):
        v = X[k].reshape(X[k].shape[0], X[k].shape[1], -1)
        v = v[:, :, v.reshape(-1, v.shape[2]).std(0) > 1e-9]
        rh, ess = f.rhat(v)
        fit[k] = {"rhat max": round(float(rh.max()), 3), "ess min": int(ess.min())}
    print("convergence", fit, "diverged", sum(r[1]["diverged"] for r in R))
    H = flat["h"]
    m = lambda n: round(float(np.exp(np.log(H[:, i[n]]).mean())), 4)
    pair = lambda n: [m(f"{n} W"), m(f"{n} S")]
    nk, B = len(D.K), flat["B"]
    rho = float(flat["rho"].mean())
    # typical sea at each beach: winter days with some surf
    win = np.array([int(d[5:7]) in (10, 11, 12, 1, 2, 3, 4) for d in D.days])
    T = {k: v[win][:, :, 8:18] for k, v in D.T.items()}
    typ = np.array([[np.nanmean(q[(T["logp"][:, b] > math.log(.4)) & np.isfinite(T["logp"][:, b])]) for q in np.moveaxis(D.features({k: T[k][:, b] for k in T}, b), -1, 0)] for b in range(26)])
    g = np.einsum("sbk,bk->sb", B[:, :26], typ)
    lasting = np.cov(g.T)
    iu = np.triu_indices(nk)
    beach = {}
    for b in range(26):
        V = np.cov(B[:, b].T)
        beach[str(D.ids[b])] = {"b": [round(float(v), 4) for v in B[:, b].mean(0)], "v": [round(float(v), 5) for v in V[iu]]}
    A, S = flat["A"], flat["S"]
    cams = {}
    rng = np.random.default_rng(0)
    for c in sorted({w.split("|")[0] for w in D.who}):
        own = [n for n, w in enumerate(D.scales) if w.startswith(c + "|")]
        a = A[:, own].mean(1) + .12 / math.sqrt(len(own)) * rng.normal(size=len(A))          # a new reader brings a scale of his own
        cams[c] = [round(float(a.mean()), 3), round(float(math.hypot(a.std(), .08)), 3)]
    allw = A[:, :len(D.who)].mean()
    cams["other"] = [round(float(allw), 3), .22]
    sc = lambda n: (round(float(A[:, D.scales.index(n)].mean()), 3), round(float(A[:, D.scales.index(n)].std()), 3))
    out = {"made": str(date.today()), "from": {"sightings": int((~D.sat).sum()), "satellite": int(D.sat.sum()), "days": len(set(D.o_d[~D.sat])), "until": until}, "K": list(D.K), "beach": beach,
           "day": pair("day"), "beachday": pair("beachday"), "hour": pair("hour"), "small": {"true": m("small true"), "read": m("small read")}, "tau": f.TAU, "used": max([date.fromisoformat(o["date"]).toordinal() for o in D.obs if o["src"] in ("eye", "video") and f.ISO(o["date"]) not in hold] or [0]),
           "share": {"sagres-south": round(rho + .45 * (1 - rho), 2), "west-south": round(rho, 2)}, "order": [str(b) for b in D.ids[:26]], "lasting": [[round(float(lasting[a, b]), 4) for b in range(a + 1)] for a in range(26)],
           "read": {"cam": {"sd": pair("read cam"), "slope": round(float(S[:, 0].mean()), 3)}, "cams": cams,
                    "eye": {"sd": m("read eye"), "slope": round(float(S[:, 3].mean()), 3), "scale": sc("eye")[0], "scale_sd": sc("eye")[1], "mid": round(math.log(1.6), 3)},
                    "video": {"sd": m("read video"), "slope": 1.0, "scale": sc("video")[0], "scale_sd": sc("video")[1]},
                    **{n: {"sd": m("read " + n), "scale": sc(n)[0], "scale_sd": sc(n)[1]} for n in ("photo", "words", "diary photo", "diary words", "travel", "film")}}}
    # what changes at each beach: fused against shipped over winter daylight hours
    change = {}
    L, said = T["logp"], T["said"]
    for b in range(26):
        x = D.features({k: T[k][:, b] for k in T}, b)
        new = L[:, b] + x @ B[:, b].mean(0)
        ok = np.isfinite(new) & (said[:, b] > math.log(.4))
        band = lambda a, z: ok & (said[:, b] >= math.log(a)) & (said[:, b] < math.log(z))
        r = lambda w: round(float(np.exp((new - said[:, b])[w].mean())), 2) if w.sum() > 15 else None
        sd = float((np.einsum("sk,k->s", B[:, b], x[ok].mean(0))).std())
        change[str(D.ids[b])] = {"all": r(ok), "under 1 m": r(band(.4, 1)), "1 to 2 m": r(band(1, 2)), "over 2 m": r(band(2, 9)), "sure": round(sd, 2)}
    def ratio(id, face):
        b = D.ids.index(id)
        x = D.features({k: T[k][:, b] for k in T}, b)
        new = L[:, b] + x @ B[:, b].mean(0)
        w = np.isfinite(new) & (np.abs(said[:, b] - math.log(face)) < .2)
        return float(np.exp((new - said[:, b])[w].mean()))
    out["closes"] = closes(D, ratio)
    (f.ROOT / (to or "out/params.json")).write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    q = lambda v: [round(float(z), 3) for z in np.quantile(v, [.1, .5, .9])]
    rep = {"fit": fit, "change": change, "h": {n: q(H[:, i[n]]) for n in F.hn}, "scale": {n: q(np.exp(A[:, k])) for k, n in enumerate(D.scales) if not n.startswith("sat")}, "slope": {n: q(S[:, k]) for k, n in enumerate(D.slopes) if not n.startswith("sat")},
           "region": {f.REG[r]: {k: q(flat["M"][:, r, n]) for n, k in enumerate(D.K)} for r in range(3)}, "beach": {str(b): {k: q(B[:, j, n]) for n, k in enumerate(D.K)} for j, b in enumerate(D.ids)}, "pop": {str(b): [q(flat["pop"][:, c, j]) for c in range(3)] for j, b in enumerate(D.ids[:26])}, "rho": q(flat["rho"]), "favourite size": [q(np.exp(flat["m"][:, c])) for c in range(3)],
           "west level": q(np.exp(B[:, [D.ids.index(b) for b in ("arrifana", "amado", "cordoama", "castelejo", "bordeira")], 0].mean(1)))}
    if not to:
        (f.WORK / "fit.json").write_text(json.dumps(rep, indent=1))
    for k in ("h", "scale", "slope", "region", "rho", "favourite size"):
        print(k, json.dumps(rep[k]))
    for b, c in change.items():
        print(f"{b:<18}", c)


if __name__ == "__main__":
    main(*sys.argv[1:3])
