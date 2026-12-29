"""One model of the true set-wave size, learned from every kind of sighting at once. numpy and scipy only.

  y = log true face at beach b, day d, hour h
    = physics + B[b] . (1, size, period, direction, low tide, high tide, easterly share) + weather-archive offset
      + day error of the coast + day error of the beach (both fade within about two days) + error of the hour
  B is pooled: whole coast -> west / Sagres / south -> beach, neighbours in one bay alike.

  a reading = its scale + its slope x (y - middle) + noise; readings under a floor only say "small".
  choice: a guide writes about beach b with weight exp(popularity + k q(size) + k wind + k tide), and posts at all more often on good days.
Everything is sampled together (HMC, all effects as standard normals).
"""
import json, math, os, sys
from datetime import date
from pathlib import Path

import numpy as np
import scipy.sparse as sp
from scipy.special import log_ndtr

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "out/work"
sys.path.insert(0, str(ROOT / "engine"))
os.environ.setdefault("SURF_SIZE", "old")                 # here the engine only lends its physics and the present sizes to compare with
K = ("one", "size", "per", "dir", "low", "high", "east")
Y0 = math.log(1.3)
REG = ("west", "sagres", "south")
USE = ("cam", "report", "eye", "video", "film")      # "sat" (white water seen from space) can be added: it changed nothing on unseen weeks
WEST = .25                                  # on the open west coast the physics needs little more than a factor per beach: more freedom made unseen weeks worse (1 = as free as elsewhere)
CHOOSERS = ("choice", "diary", "film")          # guides and visitors, the man with the diary, film-makers
TAU = 1.5                                   # days: how long a day's error lasts (exp(-days / TAU)); 0.5 and 3 are tried in checks
ISO = lambda d: "%d-%02d" % date.fromisoformat(d).isocalendar()[:2]

#            whole coast, region, beach (middle of a lognormal, spread .35)
PRIOR = {"one": (.12, .10, .18), "size": (.12, .06, .06), "per": (.05, .05, .05), "dir": (.05, .06, .06), "low": (.08, .06, .08), "high": (.08, .06, .08), "east": (.20, .10, .12), "other": (.4, .2, .1)}
BAY = {frozenset(p): r for p, r in ((("zavial-beach", "zavial-point"), .8), (("arrifana", "arrifana-point"), .5), (("mareta", "martinhal"), .3), (("cordoama", "castelejo"), .4),
                                    (("beliche", "tonel"), .2), (("vau", "praia-da-rocha"), .4), (("cabanas-velhas", "burgau"), .3), (("barranco", "ingrina"), .3), (("bordeira", "vale-figueira"), .3))}


def angdiff(a, b):
    return (np.asarray(a) - b + 180) % 360 - 180


class Data:
    """Evidence as arrays. hold: set of ISO weeks whose sightings are not shown to the fit."""

    def __init__(self, use=USE, tau=TAU, records=None, quiet=None):
        Z = np.load(WORK / "days.npz")
        E = records if records is not None else json.loads((WORK / "evidence.json").read_text())
        self.ids, self.days, self.kind = list(Z["ids"]), list(Z["days"]), Z["kind"]
        self.reg = np.array([REG.index(r) for r in Z["region"]])
        self.grp = (self.reg > 0).astype(int)
        self.K = K + (("other",) if "other" in Z.files else ())
        self.T = {k: Z[k] for k in Z.files if Z[k].ndim == 3}
        di, bi = {d: i for i, d in enumerate(self.days)}, {b: i for i, b in enumerate(self.ids)}
        self.kd = np.array([{"full": 0, "archive": 1, "era5": 2}[k] for k in self.kind])
        self.kd[Z["quiet"] & ~np.isin(self.days, [r["date"] for r in E])] = 0        # posted days have full weather, quiet ones the archive: that must not look like a reason to post
        self.week = np.array([ISO(d) for d in self.days])
        from model import load_spots, lerp
        tide = {s["id"]: s["tide"] for s in load_spots()}
        E = [r for r in E if r["src"] in use]
        E = self.merge(E)
        obs, rep = [], []
        for r in E:
            if r["spot"] not in bi or r["date"] not in di:
                continue
            r = {**r, "d": di[r["date"]], "b": bi[r["spot"]]}
            if r.get("kind") in ("guide", "visitor", "again", "diary", "film"):
                rep.append(r)
            y = r["m"] if r["src"] != "sat" else (r["width"] + r["width90"]) / 2 if r["width"] is not None and r["width90"] is not None else None
            if y is not None:
                obs.append({**r, "y": y})
        # ---- rows for the choice: every report, then the quiet days
        self.rep = rep
        still = np.where(Z["quiet"])[0] if quiet is None else quiet
        quiet = [(i, list(range(9, 17))) for i in still] if "report" in use else []
        rows = [(r["d"], r["hours"]) for r in rep] + quiet
        self.nrep, self.nb = len(rep), 26
        self.row_d = np.array([d for d, _ in rows], int)
        inwin = np.array(["2021-10-01" <= self.days[d] <= "2024-04-30" for d, _ in rows], bool)
        first = {}
        for n, r in enumerate(rep):
            if r["kind"] == "guide":
                first.setdefault(r["d"], n)
        guide = np.array([r["kind"] == "guide" and first.get(r["d"]) == n for n, r in enumerate(rep)] + [True] * len(quiet), bool)
        self.row_who = np.array([{"diary": 1, "film": 2}.get(r["kind"], 0) for r in rep] + [0] * len(quiet), int)          # who chose: 0 guides, 1 the man with the diary, 2 film-makers
        self.post = np.array([1.0] * len(rep) + [0.0] * len(quiet))
        self.dayrow = inwin & guide if len(rows) else np.zeros(0, bool)
        self.chosen = np.array([r["b"] for r in rep], int)
        if rows:
            f = lambda k: np.stack([np.nanmean(self.T[k][d][:self.nb][:, h], axis=1) for d, h in rows])
            self.cL, self.cX, self.cws = f("logp"), self.features({k: f(k) for k in self.T}, np.arange(self.nb)), f("ws")
            tf = f("tf")
            self.ct = np.stack([[lerp(x, [(.1, tide[b][0]), (.5, tide[b][1]), (.9, tide[b][2])]) for x, b in zip(row, self.ids[:self.nb])] for row in tf])
            bad = ~np.isfinite(self.cL).all(1)
            assert not bad.any(), "choice rows without weather"
        # ---- sightings
        self.obs = obs
        self.o_d, self.o_b = (np.array([r[k] for r in obs], int) for k in ("d", "b"))
        g = lambda k: np.array([np.nanmean(self.T[k][r["d"], r["b"], [min(23, int(round(h))) for h in r["hours"]]]) for r in obs])
        tab = {k: g(k) for k in self.T}
        ok = np.isfinite(tab["logp"])
        assert ok.all(), "sightings without weather"
        self.oL, self.oX, self.said = tab["logp"], self.features(tab, self.o_b), tab["said"]
        self.src = np.array([r["src"] if r["src"] != "report" else r["who"] for r in obs])
        self.who = sorted({r["who"] for r in obs if r["src"] == "cam"})
        satb = sorted({r["b"] for r in obs if r["src"] == "sat"})
        self.scales = self.who + ["photo", "words", "diary photo", "diary words", "travel", "film", "eye", "video"] + [f"sat|{self.ids[b]}" for b in satb]
        si = {s: n for n, s in enumerate(self.scales)}
        self.o_scale = np.array([si[r["who"]] if r["src"] == "cam" else si[f"sat|{r['spot']}"] if r["src"] == "sat" else si[s] for r, s in zip(obs, self.src_name(obs))], int)
        self.slopes = ["cam", "photo", "one", "eye", "still"] + [f"sat|{self.ids[b]}" for b in satb]
        li = {s: n for n, s in enumerate(self.slopes)}
        key = {"cam": "cam", "photo": "photo", "words": "one", "eye": "eye", "video": "one", "film": "one", "diary photo": "still", "travel": "still", "diary words": "one"}
        names = self.src_name(obs)
        self.o_slope = np.array([li[f"sat|{r['spot']}"] if r["src"] == "sat" else li[key[s]] for r, s in zip(obs, names)], int)
        self.noises = ["cam W", "cam S", "photo", "words", "diary photo", "diary words", "travel", "film", "eye", "video", "sat W", "sat S"]
        self.o_rough = np.array([r.get("rough") or 1.0 for r in obs])
        self.o_noise = np.array([self.noises.index(f"{s} {'WS'[self.grp[r['b']]]}" if s in ("cam", "sat") else s) for r, s in zip(obs, names)], int)
        self.o_nu = np.array([{"cam": 30., "photo": 6., "words": 4., "diary photo": 6., "diary words": 4., "travel": 6., "film": 6., "eye": 6., "video": 6., "sat": 6.}[s] for s in names])
        self.o_y0 = np.array([{"eye": math.log(1.6)}.get(s, Y0) for s in names])
        floor = {"cam": .5, "photo": .3, "words": .3, "diary photo": .35, "diary words": .35, "travel": .35, "film": .3, "eye": .3, "video": .2, "sat": 15.}
        raw = np.array([r["y"] for r in obs], float)
        lim = np.array([floor[s] for s in names])
        self.cens = raw < lim
        self.y = np.log(np.maximum(raw, lim))
        self.o_grp = self.grp[self.o_b]
        sat = np.array([s == "sat" for s in names])
        self.sat = sat
        # The width of the white water is not a size: it may only say how period, direction and easterly sea change ONE beach against the others.
        # What all beaches share (period, direction, glint, clear water) and how each beach's width goes with the tide gets its own coefficients.
        self.oX[np.ix_(sat, [0, 1, 4, 5])] = 0
        self.oN = np.zeros((len(obs), 2 + self.nb))
        self.oN[sat, 0], self.oN[sat, 1] = self.oX[sat, 2], self.oX[sat, 3]
        self.oN[sat, 2 + self.o_b[sat]] = tab["tf"][sat] - .5
        sc = {}
        self.o_scene = np.array([sc.setdefault((r["d"], self.grp[r["b"]]), len(sc)) if s else -1 for r, s in zip(obs, sat)], int)
        self.nscene = len(sc)
        self.names = np.array(names)
        # ---- (day, beach) pairs that matter, and how errors last from day to day
        cells = {}
        for d, b in list(zip(self.o_d[~sat], self.o_b[~sat])) + [(d, b) for d in self.row_d for b in range(self.nb)]:
            cells.setdefault((int(d), int(b)), 0)
        order = sorted(cells, key=lambda c: (c[1], c[0]))
        cells = {c: n for n, c in enumerate(order)}
        self.c_d, self.c_b = np.array([c[0] for c in order]), np.array([c[1] for c in order])
        with np.errstate(all="ignore"):
            day_ = np.nanmean(self.T["logp"][:, :, 8:18], axis=2)
        self.xc = np.clip(day_[self.c_d, self.c_b] - Y0, -1.5, 1.0)               # small surf: every error is a bigger share of the size
        self.xo = np.clip(self.oL - Y0, -1.5, 1.0) * ~sat
        self.o_cell = np.array([cells.get((int(d), int(b)), 0) for d, b in zip(self.o_d, self.o_b)], int)
        self.row_cell = np.array([[cells[int(d), b] for b in range(self.nb)] for d in self.row_d], int).reshape(-1, self.nb)
        num = np.array([date.fromisoformat(d).toordinal() for d in self.days])
        self.num = num
        self.Kday = self.chol(num, tau)
        self.Kcell = sp.block_diag([self.chol(num[self.c_d[self.c_b == b]], tau) for b in sorted(set(self.c_b))], format="csr")
        self.C = np.eye(len(self.ids))
        for p, r in BAY.items():
            i, j = (bi[x] for x in p)
            self.C[i, j] = self.C[j, i] = r
        self.C = np.linalg.cholesky(self.C)
        self.fresh = {}
        for f in sorted((ROOT / "new").glob("cam_scale*.json")):
            for beach, v in json.loads(f.read_text())["size"].items():
                self.fresh.update({f"{beach}|{q}": (-math.log(w["factor"]), w["sd"]) for q, w in v.items() if f"{beach}|{q}" in self.who})

    @staticmethod
    def src_name(obs):
        return [r["src"] if r["src"] != "report" else "photo" if r["who"].startswith("photo") else r["who"] for r in obs]

    @staticmethod
    def merge(E):
        """Two readers of the same photos make one sighting: the second reads 9% lower (48 pairs)."""
        second = {(r["date"], r["spot"]): r for r in E if r.get("who") == "photo2"}
        out, met = [], set()
        for r in E:
            k = (r["date"], r["spot"])
            if r.get("who") == "photo2":
                continue
            if r["src"] == "report" and r["who"] == "photo" and r["m"] and k in second:
                r, met = {**r, "m": math.sqrt(r["m"] * second[k]["m"] * 1.099)}, met | {k}
            elif r["src"] == "report" and k in second and not r["m"]:
                r, met = {**r, "who": "photo", "m": second[k]["m"] * 1.099}, met | {k}
            out.append(r)
        return out + [{**r, "who": "photo", "m": r["m"] * 1.099} for k, r in second.items() if k not in met]

    def features(self, t, b):
        west = self.reg[b] == 0
        X = [np.ones_like(t["logp"]), np.clip(t["logp"] - Y0, -1.5, 1.5), np.clip((t["per"] - 12) / 3, -2, 2), np.clip(angdiff(t["dir"], 310) / 20, -2.5, 2.5), t["low"], t["high"], np.where(west, 0, t["east"])]
        if "other" in self.K:
            X.append(np.clip(t["other"], -1.5, 1.5))
        return np.stack(X, -1)

    @staticmethod
    def chol(num, tau):
        """Lower factor of exp(-|days| / tau), sparse (a Markov chain; beyond 10 days nothing is left)."""
        n = len(num)
        A = np.linalg.cholesky(np.exp(-np.abs(num[:, None] - num[None]) / tau) + 1e-9 * np.eye(n))
        A[np.abs(A) < 1e-4] = 0
        return sp.csr_matrix(A)


class Fusion:
    """log posterior and gradient over one long vector of standard normals."""

    def __init__(self, data, select=True, hold=(), wide=1.0, centre=None, slope_known=False, west=WEST):
        D = self.D = data
        self.select = select and D.nrep > 0
        hold = set(hold)
        on = ~np.isin(D.week[D.o_d], list(hold)) if hold else np.ones(len(D.o_d), bool)
        self.on = np.where(on)[0]
        self.row_on = ~np.isin(D.week[D.row_d], list(hold)) if hold else np.ones(len(D.row_d), bool)
        self.wide = wide
        nk, nb = len(D.K), len(D.ids)
        # linear maps from standard normals: value = V0 + V @ z
        TM = np.zeros((3 * nk, nk + 3 * nk))
        for k, n in enumerate(D.K):
            for r in range(3):
                TM[r * nk + k, k] = PRIOR[n][0] * wide
                TM[r * nk + k, nk + r * nk + k] = PRIOR[n][1] * wide
        if slope_known:                                     # sensitivity: size exactly as the physics says
            TM[[r * nk + 1 for r in range(3)]] = 0
        TM[1:nk] *= west
        self.free = np.where((D.reg == 0)[:, None] & (np.arange(nk) > 0), west, 1.0)
        self.TM, self.M0 = TM, np.zeros(3 * nk)
        if "other" in D.K:
            self.M0[[r * nk + nk - 1 for r in range(3)]] = .5
        self.off = np.zeros(nb) if centre is None else centre
        readers, cams = sorted({w.split("|")[1] for w in D.who}), sorted({w.split("|")[0] for w in D.who})
        nA = len(D.scales)
        TA, A0 = np.zeros((nA, nA + len(readers) + len(cams) + 1)), np.zeros(nA)
        self.set0 = -math.log(1.15) if D.fresh else -.07              # a still misses the best wave of a set (new/perspective.md): all cameras alike, x1.15 give or take 10%
        for i, s in enumerate(D.scales):
            if s in D.who:
                TA[i, i] = .06 * wide
                TA[i, nA + readers.index(s.split("|")[1])] = .12 * wide
                TA[i, nA + len(readers) + cams.index(s.split("|")[0])] = .12 * wide
                A0[i], TA[i, -1] = self.set0, .10 * wide
            elif s.startswith("sat"):
                A0[i], TA[i, i] = math.log(60), .7
            else:
                A0[i], TA[i, i] = {"photo": (.08, .12 * wide), "words": (0, .15 * wide), "diary photo": (-.05, .12 * wide), "diary words": (0, .15 * wide), "travel": (-.08, .12 * wide), "film": (.04, .07), "eye": (0, .12 * wide), "video": (0, .05)}[s]
        self.TA, self.A0 = TA, A0
        ns = len(D.slopes)
        TS, S0 = np.zeros((ns, ns + 1)), np.ones(ns)
        for i, s in enumerate(D.slopes):
            if s.startswith("sat"):
                S0[i], TS[i, i], TS[i, ns] = 1.1, .2, .2
            else:
                S0[i], TS[i, i] = {"cam": (1, .10), "photo": (1, .08), "still": (1, .08), "one": (1, 0), "eye": (1.25, .2)}[s]
        self.TS, self.S0 = TS, S0
        # log-normal spreads: name, middle, spread of the log
        H = [(f"beach {k}", PRIOR[k][2] * wide, .35) for k in D.K]
        H += [("day W", .07, .4), ("day S", .14, .4), ("beachday W", .10, .4), ("beachday S", .16, .4), ("hour W", .09, .3), ("hour S", .10, .3)]
        H += [("read cam W", .19, .25), ("read cam S", .20, .25), ("read photo", .18, .3), ("read words", .30, .3), ("read diary photo", .20, .3), ("read diary words", .30, .3), ("read travel", .25, .3), ("read film", .17, .25), ("read eye", .20, .3), ("read video", .10, .2), ("read sat W", .30, .4), ("read sat S", .40, .4), ("scene W", .20, .5), ("scene S", .25, .5)]
        H += [("spread archive", 1.1, .2), ("spread era5", 1.4, .25), ("small read", .25, .6), ("small true", .20, .6)]
        H += [("choice size", 3.0, .4), ("choice wind", 2.0, .4), ("choice tide", 1.0, .5), ("choice width", .5, .25), ("choice places", 1.0, .2), ("choice day", .7, .5)]
        H += [("diary size", 1.5, .7), ("diary wind", 1.5, .6), ("diary tide", .7, .6), ("diary width", .6, .3), ("diary places", 1.2, .2)]
        H += [("film size", 3.0, .5), ("film wind", 1.5, .5), ("film tide", .7, .6), ("film width", .5, .3), ("film places", 1.0, .2)]
        self.hn = [h[0] for h in H]
        self.h0, self.hs = np.log([h[1] for h in H]), np.array([h[2] for h in H])
        self.hi = {n: i for i, n in enumerate(self.hn)}
        self.shape, at = {}, 0
        for n, s in (("h", (len(H),)), ("M", (TM.shape[1],)), ("B", (nb, nk)), ("A", (TA.shape[1],)), ("S", (TS.shape[1],)), ("O", (2, 2)), ("N", (2 + D.nb,)), ("m", (3,)), ("c", (1,)), ("rho", (1,)), ("pop", (3, 26)),
                     ("scene", (D.nscene,)), ("day", (len(D.days), 5)), ("cell", (len(D.c_d),))):
            k = int(np.prod(s))
            self.shape[n] = (slice(at, at + k), s)
            at += k
        self.dim = at
        self.spr = np.array([[0, 0], [1, 0], [0, 1]], float)[D.kd]              # which spread a day carries
        # the day's error: one part for every beach (its share rho is fitted), the rest for the west, or for Sagres and the south, which share .45 of theirs
        self.W = np.array([[0, 0, 1, 0, 0], [0, math.sqrt(.45), 0, math.sqrt(.55), 0], [0, math.sqrt(.45), 0, 0, math.sqrt(.55)]])
        self.OS = np.array([.08, .12])
        self.creg, self.cgrp = D.reg[D.c_b], D.grp[D.c_b]

    def get(self, x, n):
        s, sh = self.shape[n]
        return x[s].reshape(sh)

    def unpack(self, x):
        """Plain values of the parameters worth keeping."""
        D, nk = self.D, len(self.D.K)
        h = np.exp(self.h0 + self.hs * self.get(x, "h"))
        M = (self.M0 + self.TM @ self.get(x, "M")).reshape(3, nk)
        B = M[D.reg] + (D.C @ self.get(x, "B")) * h[:nk] * self.free
        B[:, 0] += self.off
        O = np.vstack([np.zeros(2), self.OS[:, None] * self.get(x, "O")])
        return {"h": h, "M": M, "B": B, "A": self.A0 + self.TA @ self.get(x, "A"), "S": self.S0 + self.TS @ self.get(x, "S"), "O": O,
                "m": np.array([Y0 + .15, Y0 - .1, Y0 + .2]) + np.array([.15, .25, .20]) * self.get(x, "m"), "c": 1.5 * self.get(x, "c")[0], "rho": 1 / (1 + math.exp(1.0 - .8 * self.get(x, "rho")[0])),
                "pop": h[[self.hi[f"{w} places"] for w in CHOOSERS]][:, None] * self.get(x, "pop"), "N": .25 * self.get(x, "N")}

    def latent(self, x, p=None):
        """(day part per cell, pieces for the gradient)"""
        D, p = self.D, p or self.unpack(x)
        h, i = p["h"], self.hi
        kd = D.Kday @ self.get(x, "day")                                         # days x 5
        kc = D.Kcell @ self.get(x, "cell")
        ls = self.spr @ np.log(h[[i["spread archive"], i["spread era5"]]])
        sd = np.exp(ls)[D.c_d] * np.exp(-h[i["small true"]] * D.xc)
        su, sv = h[[i["day W"], i["day S"]]][self.cgrp], h[[i["beachday W"], i["beachday S"]]][self.cgrp]
        rest = np.einsum("ij,ij->i", kd[D.c_d], self.W[self.creg])
        mix = math.sqrt(p["rho"]) * kd[D.c_d, 0] + math.sqrt(1 - p["rho"]) * rest
        U, V = sd * su * mix, sd * sv * kc
        return p["O"][D.kd[D.c_d], self.cgrp] + U + V, (kd, kc, sd, su, sv, U, V, rest)

    def __call__(self, x):
        D, i = self.D, self.hi
        nk = len(D.K)
        p = self.unpack(x)
        h, B, A, S = p["h"], p["B"], p["A"], p["S"]
        E, (kd, kc, sd, su, sv, U, V, rest) = self.latent(x, p)
        lp = -.5 * x @ x
        gh = np.zeros(len(h))                       # d lp / d log h
        gB, gE, gA, gS = np.zeros_like(B), np.zeros(len(E)), np.zeros_like(A), np.zeros_like(S)
        gN, gsc = np.zeros(2 + D.nb), np.zeros(D.nscene)
        gm, gc = np.zeros(3), 0.0
        gpop = np.zeros((3, 26))
        # ---- sightings
        o = self.on
        b, cell = D.o_b[o], D.o_cell[o]
        y = D.oL[o] + np.einsum("ij,ij->i", D.oX[o], B[b]) + np.where(D.sat[o], 0, E[cell])          # a picture from space carries its day error in its own scene effect
        sl, y0 = S[D.o_slope[o]], D.o_y0[o]
        sat = D.sat[o]
        scn = np.append(p_sc := self.get(x, "scene"), 0.0)[D.o_scene[o]]
        hs = h[[i["scene W"], i["scene S"]]][D.o_grp[o]]
        base = np.where(sat, 0.0, y0)
        mu = A[D.o_scale[o]] + sl * (y - y0) + base + D.oN[o] @ p["N"] + sat * hs * scn
        nz, hr = i["read cam W"] + D.o_noise[o], i["hour W"] + D.o_grp[o]
        fr = h[i["small read"]]
        v1, v2 = (h[nz] * D.o_rough[o] * np.exp(-fr * D.xo[o])) ** 2, (sl * h[hr] * ~sat) ** 2
        s = np.sqrt(v1 + v2)
        r, nu, cz = D.y[o] - mu, D.o_nu[o], D.cens[o]
        q = nu * s * s + r * r
        dmu = (nu + 1) * r / q
        ds = -1 / s + (nu + 1) * r * r / (s * q)
        l = -np.log(s) - (nu + 1) / 2 * np.log1p(r * r / (nu * s * s))
        if cz.any():
            t = r[cz] / s[cz]
            ln = log_ndtr(t)
            ra = np.exp(-.5 * t * t - .9189385332 - ln)
            l[cz], dmu[cz], ds[cz] = ln, -ra / s[cz], -ra * t / s[cz]
        lp += l.sum()
        dy = dmu * sl
        np.add.at(gB, b, dy[:, None] * D.oX[o])
        gE += np.bincount(cell[~sat], dy[~sat], len(E))
        gA += np.bincount(D.o_scale[o], dmu, len(A))
        gS += np.bincount(D.o_slope[o], dmu * (y - y0) + ds * v2 / (s * sl), len(S))
        gh += np.bincount(nz, ds * v1 / s, len(h)) + np.bincount(hr, ds * v2 / s, len(h))
        gh[i["small read"]] -= (ds * v1 / s * D.xo[o]).sum() * fr
        gN += D.oN[o].T @ dmu
        g = dmu * hs * sat
        gsc += np.bincount(D.o_scene[o][sat], g[sat], D.nscene)
        gh[[i["scene W"], i["scene S"]]] += np.bincount(D.o_grp[o], g * scn, 2)
        gset = 0.0
        for w, (m_, sd_) in D.fresh.items():
            n = D.scales.index(w)
            z = (A[n] - m_ - self.set0 - .10 * self.wide * self.get(x, "A")[-1]) / sd_
            lp -= .5 * z * z
            gA[n] -= z / sd_
            gset += z / sd_ * .10 * self.wide
        # ---- where the guide went, and whether he wrote at all
        if self.select:
            R = self.row_on
            cellr = D.row_cell[R]
            yc = D.cL[R] + np.einsum("rbk,bk->rb", D.cX[R], B[:26]) + E[cellr]
            who = D.row_who[R]
            at = {n: np.array([i[f"{c} {n}"] for c in CHOOSERS])[who] for n in ("size", "wind", "tide", "width")}
            ks, kw, kt, w = (h[at[n]][:, None] for n in ("size", "wind", "tide", "width"))
            kdy = h[i["choice day"]]
            t = (yc - p["m"][who][:, None]) / w
            qy = np.exp(-.5 * t * t)
            Uc = p["pop"][who] + ks * qy + kw * D.cws[R] + kt * D.ct[R]
            top = Uc.max(1, keepdims=True)
            e = np.exp(Uc - top)
            tot = e.sum(1, keepdims=True)
            P, lse = e / tot, (top + np.log(tot))[:, 0]
            nr = int(R[:D.nrep].sum())
            ch = D.chosen[R[:D.nrep]]
            lp += (Uc[np.arange(nr), ch] - lse[:nr]).sum()
            gU = np.zeros_like(Uc)
            gU[:nr] = -P[:nr]
            gU[np.arange(nr), ch] += 1
            dr = D.dayrow[R]
            eta = p["c"] + kdy * (lse[dr] - 5.0)
            post = D.post[R][dr]
            lp += (post * eta - np.logaddexp(0, eta)).sum()
            ge = post - 1 / (1 + np.exp(-eta))
            gc += ge.sum()
            gh[i["choice day"]] += (ge * (lse[dr] - 5.0)).sum() * kdy
            gU[dr] += (ge * kdy)[:, None] * P[dr]
            np.add.at(gpop, who, gU)
            gy = gU * ks * qy * -t / w
            for n, v in (("size", gU * qy * ks), ("wind", gU * D.cws[R] * kw), ("tide", gU * D.ct[R] * kt), ("width", -gy * t * w)):
                gh += np.bincount(at[n], v.sum(1), len(h))
            gm -= np.bincount(who, gy.sum(1), 3)
            gB[:26] += np.einsum("rb,rbk->bk", gy, D.cX[R])
            gE += np.bincount(cellr.ravel(), gy.ravel(), len(E))
        # ---- back through the hierarchy
        out = -x.copy()
        put = lambda n, v: out.__setitem__(self.shape[n][0], out[self.shape[n][0]] + np.asarray(v).ravel())
        put("M", self.TM.T @ np.stack([gB[D.reg == r].sum(0) for r in range(3)]).ravel())
        CtZ = (D.C @ self.get(x, "B")) * self.free
        put("B", (D.C.T @ (gB * self.free)) * h[:nk])
        gh[:nk] += (gB * CtZ).sum(0) * h[:nk]
        ga = self.TA.T @ gA
        ga[-1] += gset
        put("A", ga)
        put("S", self.TS.T @ gS)
        put("N", .25 * gN)
        put("m", np.array([.15, .25, .20]) * gm)
        put("c", 1.5 * gc)
        for n, v in enumerate(CHOOSERS):
            gh[i[f"{v} places"]] += gpop[n] @ p["pop"][n]
            gpop[n] *= h[i[f"{v} places"]]
        put("pop", gpop)
        put("scene", gsc)
        kc_, g_ = D.kd[D.c_d], self.cgrp
        gO = np.bincount(kc_ * 2 + g_, gE, 6).reshape(3, 2)[1:]
        put("O", gO * self.OS[:, None])
        put("cell", D.Kcell.T @ (gE * sd * sv))
        gd = np.zeros_like(kd)
        gmix, rho = gE * sd * su, p["rho"]
        np.add.at(gd, D.c_d, (math.sqrt(1 - rho) * gmix)[:, None] * self.W[self.creg])
        gd[:, 0] += math.sqrt(rho) * np.bincount(D.c_d, gmix, len(gd))
        put("rho", .8 * rho * (1 - rho) * (gmix @ (.5 / math.sqrt(rho) * kd[D.c_d, 0] - .5 / math.sqrt(1 - rho) * rest)))
        put("day", D.Kday.T @ gd)
        gh[[i["day W"], i["day S"]]] += np.bincount(g_, gE * U, 2)
        gh[[i["beachday W"], i["beachday S"]]] += np.bincount(g_, gE * V, 2)
        gh[[i["spread archive"], i["spread era5"]]] += self.spr[D.c_d].T @ (gE * (U + V))
        gh[i["small true"]] -= (gE * (U + V) * D.xc).sum() * h[i["small true"]]
        put("h", gh * self.hs)
        return lp, out


def hmc(f, dim, warm=500, draws=500, seed=0, keep=None, length=1.4, start=None, target=.8, log=None):
    """Hamiltonian Monte Carlo: step size by dual averaging, diagonal metric from the second half of the warm-up."""
    rng = np.random.default_rng(seed)
    x = rng.normal(size=dim) * .1 if start is None else start.copy()
    met = np.ones(dim)                        # variances
    lp, g = f(x)
    eps, mu, hbar, le = .05, math.log(.1), 0.0, 0.0
    m = 0
    mean, m2, n = np.zeros(dim), np.zeros(dim), 0
    out, acc, bad = [], [], 0
    for it in range(warm + draws):
        e = eps if it < warm else math.exp(le)
        e *= rng.uniform(.8, 1.2)
        L = max(1, min(80, int(round(length * rng.uniform(.6, 1.2) / e))))
        v = rng.normal(size=dim) / np.sqrt(met)          # momentum
        x1, g1, lp1 = x.copy(), g, lp
        h0 = lp - .5 * (v * v * met).sum()
        v = v + .5 * e * g1
        for k in range(L):
            x1 = x1 + e * met * v
            lp1, g1 = f(x1)
            if not np.isfinite(lp1) or lp1 < lp - 1e4:
                lp1 = -np.inf
                break
            v = v + (e if k < L - 1 else .5 * e) * g1
        h1 = lp1 - .5 * (v * v * met).sum() if np.isfinite(lp1) else -np.inf
        a = math.exp(min(0, h1 - h0)) if np.isfinite(h1) else 0.0
        bad += it >= warm and h1 < h0 - 1000
        if rng.random() < a:
            x, lp, g = x1, lp1, g1
        if it < warm:
            m += 1
            hbar = (1 - 1 / (m + 10)) * hbar + (target - a) / (m + 10)
            l = mu - math.sqrt(m) / .05 * hbar
            eps = math.exp(l)
            w = m ** -.75
            le = w * l + (1 - w) * le
            if it >= warm * .3:
                n += 1
                d = x - mean
                mean += d / n
                m2 += d * (x - mean)
            if it == int(warm * .75):
                var = (m2 / (n - 1)) * n / (n + 5) + 5 / (n + 5)
                met = np.clip(var, 1e-3, 3)
                m, hbar, mu = 0, 0.0, math.log(5 * eps)
        else:
            acc.append(a)
            out.append(keep(x) if keep else x.copy())
        if log and it % log == 0:
            print(it, round(lp, 1), "eps %.3f" % eps, "L", L, "acc %.2f" % a, flush=True)
    return out, {"accept": float(np.mean(acc)), "eps": math.exp(le), "diverged": int(bad), "last": x}


def rhat(chains):
    """split R-hat and effective size for an array chains x draws x params"""
    c = np.concatenate([chains[:, :chains.shape[1] // 2], chains[:, chains.shape[1] // 2:2 * (chains.shape[1] // 2)]], 0)
    m, n = c.shape[:2]
    W, Bv = c.var(1, ddof=1).mean(0), n * c.mean(1).var(0, ddof=1)
    V = (n - 1) / n * W + Bv / n
    R = np.sqrt(V / W)
    ess = []
    for j in range(c.shape[2]):
        z = c[:, :, j] - c[:, :, j].mean(1, keepdims=True)
        f = np.fft.rfft(z, 2 * n, axis=1)
        ac = np.fft.irfft(f * f.conj(), axis=1)[:, :n].mean(0) / n
        rho = 1 - (W[j] - ac * n / (n - 1)) / V[j]
        s, t = 0.0, 1
        while t + 1 < n and rho[t] + rho[t + 1] > 0:
            s += rho[t] + rho[t + 1]
            t += 2
        ess.append(m * n / (1 + 2 * s))
    return R, np.array(ess)


if __name__ == "__main__":
    import time
    D = Data()
    print("sightings", {k: int((D.names == k).sum()) for k in set(D.names)}, "reports for the choice", D.nrep, "rows", len(D.row_d), "day rows", D.dayrow.sum(), "cells", len(D.c_d))
    F = Fusion(D)
    rng = np.random.default_rng(0)
    x = rng.normal(size=F.dim) * .5
    lp, g = F(x)
    print("dim", F.dim, "lp", lp)
    for n, (s, _) in F.shape.items():                              # gradient check, block by block
        for j in rng.choice(np.arange(s.start, s.stop), min(4, s.stop - s.start), replace=False):
            d = np.zeros(F.dim); d[j] = 1e-5
            num = (F(x + d)[0] - F(x - d)[0]) / 2e-5
            if abs(num - g[j]) > 1e-3 * (1 + abs(num)):
                print("GRADIENT", n, j - s.start, num, g[j])
    t = time.time()
    for _ in range(100):
        F(x)
    print("ms per gradient", (time.time() - t) * 10)
