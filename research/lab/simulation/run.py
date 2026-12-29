"""SWAN runs: one per direction of the open-sea swell, all periods at once (refraction, shoaling and friction are linear).

  python run.py <mesh> <level m> <friction> <tag> dir dir ...     -> work/runs/<tag>_<dir>.npz with full spectra at every point
"""
import math, os, re, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from floor import ROOT, SPOTS, merged, xy

G = 9.81
F = .04 * 1.1 ** np.arange(21)                      # Hz: periods 25 s to 3.7 s
ND = 120
TH = np.arange(ND) * 360 / ND + 180 / ND            # directions of travel, degrees anticlockwise from east
WIDE = 7.0                                          # spread of one run; runs every 10 degrees add up to any wider sea
CELLS = {"W1": (37.333, -9.000), "W2": (37.250, -9.000), "W3": (37.167, -9.083), "W4": (37.083, -9.083), "SW": (36.917, -9.083), "S1": (37.000, -8.917),
         "S2": (37.000, -8.833), "S3": (37.000, -8.750), "S4": (37.000, -8.667), "S5": (37.000, -8.583), "S6": (37.000, -8.500)}
DEPTHS = (4, 5, 7, 10)                              # below mean sea level
SHIFTS = (-200, -100, 0, 100, 200)


def places():
    """[(name, x, y, depth)]: model cells, then five points along each beach on four depth lines"""
    f = ROOT / "work/points.npz"
    if not f.exists():
        R, _, _ = merged(); out = [(k, *map(float, xy(b, a)), 0) for k, (a, b) in CELLS.items()]
        for s in SPOTS:
            px, py = xy(s["lon"], s["lat"]); a = math.radians(s["facing"]); d = np.arange(-450, 3000, 4.0)
            for o in SHIFTS:
                X, Y = px + d * math.sin(a) + o * math.cos(a), py + d * math.cos(a) - o * math.sin(a)
                z = R.at(X, Y)
                for q in DEPTHS:
                    i = next((i for i in range(1, len(d)) if z[i] <= -q and (z[:i] > -.5).any()), None)
                    if i:
                        out.append((f"{s['id']}|{o}|{q}", X[i], Y[i], q))
        np.savez(f, name=[p[0] for p in out], x=[p[1] for p in out], y=[p[2] for p in out], q=[p[3] for p in out])
    p = np.load(f)
    return p["name"], p["x"], p["y"], p["q"]


def spectrum(path, frm):
    """Boundary file: the same energy in every frequency band, narrow in direction. frm: nautical, where it comes from"""
    to = (270 - frm) % 360
    a = (TH - to + 180) % 360 - 180
    D = np.exp(-.5 * (a / WIDE) ** 2); D /= D.sum() * 360 / ND
    E = (1 / F)[:, None] * D[None]                                          # m2/Hz/deg, band energy E f dlnf constant
    fac = E.max() / 90000
    with open(path, "w") as o:
        o.write("SWAN   1\nLOCATIONS\n1\n0. 0.\nAFREQ\n%d\n" % len(F) + "".join(f"{x:.6f}\n" for x in F) + "CDIR\n%d\n" % ND + "".join(f"{t:.3f}\n" for t in TH))
        o.write("QUANT\n1\nVaDens\nm2/Hz/degr\n-0.9900E+02\nFACTOR\n%.8E\n" % fac)
        for r in np.rint(E / fac).astype(int):
            o.write(" ".join(map(str, r)) + "\n")


def swn(mesh, level, friction, frm, extra="", bot=None, tol="0.002 0.004 0.002 99.8", itmax=60, limit=""):
    sides = "\n".join(f"BOUNDSPEC SIDE {k} CONSTANT FILE 'bnd{k}.spc'" for k in (1, 2, 3, 4))
    return f"""PROJ 'algarve' '{int(frm) % 360:03d}'
SET LEVEL={level} DEPMIN=0.10
MODE STATIONARY TWODIMENSIONAL
CGRID UNSTRUCTURED CIRCLE {ND} {F[0]:.6f} {F[-1]:.6f} {len(F) - 1}
READGRID UNSTRUCTURED TRIANGLE '{mesh}'
INPGRID BOTTOM UNSTRUCTURED
READINP BOTTOM 1. '{bot or mesh + ".bot"}' 1 0 FREE
{sides}
OFF QUAD
OFF WCAP
{"" if "BREAKING" in extra else "OFF BREAKING"}
{f"FRICTION JONSWAP CONSTANT {friction}" if friction else ""}
{extra}
NUM STOPC DABS=0.0005 DREL={tol.split()[1]} CURVAT={tol.split()[2]} NPNTS={tol.split()[3]} STAT MXITST={itmax} LIMITER=1000. DIRIMPL 0.5{limit}
POINTS 'pts' FILE 'pts.loc'
SPEC 'pts' SPEC2D ABS 'out.spc'
TABLE 'pts' HEAD 'pts.tab' XP YP DEP HS DIR DSPR TM01
TEST 1,0
COMPUTE
STOP
"""


def read_spec(path):
    """[point, frequency, direction] in m2/Hz/deg"""
    L = open(path).read().split("\n"); i = 0
    while not L[i].startswith(("LOCATIONS", "LONLAT")):
        i += 1
    n = int(L[i + 1].split()[0]); i += 2 + n
    while not L[i].strip().startswith("VaDens"):
        if "CDIR" in L[i] or "NDIR" in L[i]:
            nd = int(L[i + 1].split()[0]); dirs = np.array([float(x) for x in L[i + 2:i + 2 + nd]]); kind = L[i][:4]
        if "FREQ" in L[i]:
            nf = int(L[i + 1].split()[0]); fr = np.array([float(x) for x in L[i + 2:i + 2 + nf]])
        i += 1
    i += 3
    out = np.zeros((n, nf, nd), np.float32)
    for p in range(n):
        while L[i].strip()[:4] not in ("FACT", "ZERO", "NODA"):
            i += 1
        if L[i].strip() == "FACTOR":
            fac = float(L[i + 1]); out[p] = np.array([L[i + 2 + k].split() for k in range(nf)], float) * fac; i += 2 + nf
        else:
            out[p] = np.nan if L[i].strip() == "NODATA" else 0; i += 1
    return out, fr, dirs, kind


def one(mesh, level, friction, tag, frm, **kw):
    f = ROOT / f"work/runs/{tag}_{int(frm) % 360:03d}.npz"
    if f.exists():
        return
    w = ROOT / f"work/tmp/{tag}_{int(frm) % 360:03d}"; shutil.rmtree(w, ignore_errors=True); w.mkdir(parents=True); f.parent.mkdir(exist_ok=True)
    base = str(ROOT / "work/mesh" / mesh)
    for e in ("node", "ele", "bot"):
        os.symlink(f"{base}.{e}", w / f"g.{e}")
    if kw.get("bot"):
        os.symlink(ROOT / "work/mesh" / kw["bot"], w / "alt.bot"); kw["bot"] = "alt.bot"
    name, x, y, q = places()
    np.savetxt(w / "pts.loc", np.c_[x, y], fmt="%.2f"); [spectrum(w / f"bnd{k}.spc", frm) for k in (1, 2, 3, 4)]
    (w / "INPUT").write_text(swn("g", level, friction, frm, **kw))
    t = time.time(); r = subprocess.run([str(ROOT / "tools/swan.exe")], cwd=w, capture_output=True, text=True)
    it = re.findall(r"iteration\s+(\d+)", r.stdout)
    S, fr, dirs, kind = read_spec(w / "out.spc")
    np.savez_compressed(f, S=S, f=fr, d=dirs, name=name, kind=kind)
    err = [l for l in open(w / "PRINT") if "rror" in l or "arning" in l][:4]
    acc = [l for l in open(w / "PRINT") if "accuracy OK" in l][-1:]
    print(f"{tag} {frm:>4}: {time.time() - t:.0f} s, iterations {it[-1:] }, {''.join(acc).strip()} {err}", flush=True)
    shutil.rmtree(w)


if __name__ == "__main__":
    mesh, level, fr, tag, *dirs = sys.argv[1:]
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(lambda d: one(mesh, float(level), float(fr), tag, float(d)), dirs))
