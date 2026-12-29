"""Known answers for mild.py: (1) free sea, (2) half-infinite breakwater (Sommerfeld 1896), (3) plane slope (Snell)."""
import math, numpy as np
from scipy.special import fresnel
from mild import Problem
from balance import group

def sommerfeld(r, th, th0, k):
    """|f| behind a screen along th=0, wave coming from angle th0, screen that swallows nothing (hard)"""
    def F(u):                                  # integral of exp(-i t^2) dt from u to infinity ... in Fresnel form
        S, C = fresnel(np.sqrt(2 / math.pi) * u); return math.sqrt(math.pi / 2) * ((.5 - C) + 1j * (.5 - S))
    g = lambda a: np.exp(-1j * k * r * np.cos(a)) * F(-np.sqrt(2 * k * r) * np.cos(a / 2))
    return np.abs(np.exp(-1j * math.pi / 4) / math.sqrt(math.pi) * (g(th - th0) + g(th + th0)))

def run(name, depth, pts, frm, T, hmax, box, **kw):
    p = Problem(T, depth, box, hmax, friction=0, surf=False, **kw); p.factor()
    G = p.c.solve(p.weights(*np.array(pts).T).toarray().astype(complex)); use, M = p.far(frm, kw["sponge"] + 650); return np.abs(M @ G[use]).T, len(p.X)

if __name__ == "__main__":
    T, H = 12.0, 20.0; box = (-5000., 5000., -5000., 5000.); k = float(group(np.array([H]), T)[2][0]); frm = [180, 200, 225, 250, 270, 290]
    pts = [(300, 400), (-900, 700), (1500, -200)]
    a, n = run("free", lambda x, y, s: np.full(len(x), H), pts, frm, T, H, box, sponge=1200)
    print("free sea, should be 1:", a.min().round(3), a.max().round(3), n, "nodes")
    # breakwater: thin land strip along y = 0 from x = 0 to the left rim; waves from the south; hard wall
    depth = lambda x, y, s: np.where((x < 0) & (np.abs(y) < 45), -2.0, H)     # 90 m thick, so that no triangle bridges it
    pts = [(-r * math.sin(math.radians(b)), r * math.cos(math.radians(b))) for r in (600, 1500, 2500) for b in (-30, 0, 15, 30, 45, 60)]
    a, n = run("breakwater", depth, pts, [180], T, H, box, sponge=1200, shore=1.0, dry=.5)
    print("breakwater, height / open sea at r = 600, 1500, 2500 m and -30, 0, 15, 30, 45, 60 deg inside the shadow")
    # screen along negative x: measure angles from the screen direction; wave comes from the south (angle 90 from screen, measured through the south side)
    for i, r in enumerate((600, 1500, 2500)):
        want = [sommerfeld(r, math.radians(360 - 90 + b), math.radians(90), k) for b in (-30, 0, 15, 30, 45, 60)]
        print("  ", r, "solver", a[6 * i:6 * i + 6, 0].round(3), "exact", np.round(want, 3))
    # plane slope: depth from 45 m in the south to 5 m in the north over 4 km; wave from 210 deg (30 deg off normal)
    T, H = 12.0, 45.0; box = (-9000., 9000., -5000., 4000.)
    slope = lambda x, y, s: np.clip(H - (y + 1500) / 4000 * 42, 3.0, H)
    ys = [-1000, 0, 1000, 1500, 2000]; pts = [(x, y) for y in ys for x in (-150, -75, 0, 75, 150)]
    a, n = run("slope", slope, pts, [180, 210], T, H, box, sponge=1200, sides=(1, 1, 1, 1))
    cg0, c0 = (float(v[0]) for v in group(np.array([H]), T)[:2])
    for i, y in enumerate(ys):
        h = float(slope(0, y, 0)); cg, c = (float(v[0]) for v in group(np.array([h]), T)[:2])
        for q, b in enumerate((0, 30)):
            sn = math.sin(math.radians(b)) * c / c0; want = math.sqrt(cg0 / cg * math.cos(math.radians(b)) / math.sqrt(1 - sn ** 2))
            print(f"   slope, {h:.1f} m deep, {b} deg off: solver {math.sqrt((a[5 * i:5 * i + 5, q] ** 2).mean()):.3f}, Snell {want:.3f}")
