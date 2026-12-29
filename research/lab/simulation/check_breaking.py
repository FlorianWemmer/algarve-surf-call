"""Does breaking on outer reefs matter before the beach? SWAN, coarse mesh, 4 m / 14 s from 310 and 260 deg, breaking on against off: height at 7 and 10 m depth."""
import subprocess, shutil, os, re, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from floor import ROOT, SPOTS
from run import swn, places

def go(a):
    frm, brk = a; w = ROOT / f"work/tmp/brk_{frm}_{brk}"; shutil.rmtree(w, ignore_errors=True); w.mkdir(parents=True)
    for e in ("node", "ele", "bot"):
        os.symlink(ROOT / f"work/mesh/c.{e}", w / f"g.{e}")
    n, x, y, q = places(); np.savetxt(w / "pts.loc", np.c_[x, y], fmt="%.2f")
    t = swn("g", 0, .038, frm, extra="BREAKING CONSTANT 1.0 0.73" if brk else "")
    t = re.sub(r"(BOUNDSPEC SIDE \d) CONSTANT FILE '.*'", lambda m: f"{m[1]} CONSTANT PAR 4.0 14.0 {(270 - frm) % 360} 17.", t).replace("BOUNDSPEC SIDE 1", "BOUND SHAPE JONSWAP 3.3 PEAK DSPR DEGREES\nBOUNDSPEC SIDE 1")
    t = "\n".join(l for l in t.split("\n") if not l.startswith("SPEC")); (w / "INPUT").write_text(t)
    subprocess.run([str(ROOT / "tools/swan.exe")], cwd=w, capture_output=True)
    r = np.array([[float(v) for v in l.split()] for l in open(w / "pts.tab") if not l.startswith("%")]); shutil.rmtree(w); return r[:, 3]

if __name__ == "__main__":
    J = [(f, b) for f in (310, 260) for b in (0, 1)]
    with ThreadPoolExecutor(4) as ex:
        H = dict(zip(J, ex.map(go, J)))
    n, x, y, q = places(); np.savez(ROOT / "work/breaking.npz", **{f"{f}_{b}": v for (f, b), v in H.items()})
    for f in (310, 260):
        for d in (7, 10):
            print(f, d, "m:", " ".join(f"{s['id']} {np.mean(H[f, 1][m]) / np.mean(H[f, 0][m]):.2f}" for s in SPOTS for m in [np.array([k.startswith(s['id'] + '|') and z == d for k, z in zip(n, q)])]))
