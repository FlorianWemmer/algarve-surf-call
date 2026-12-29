"""Open-water checks of the balance: Meteo-France's own cells S1-S6 (over 30 m deep), and the published SWAN runs at Arrifana."""
import json, sys
import numpy as np
from table import *
lo, hi = (sys.argv[1:3] + ["main_low", "main_high"][len(sys.argv) - 1:]) if len(sys.argv) > 1 else ("main_low", "main_high")
r = Runs(lo); W, _ = mix("goda", r.T); e = {}
for k in CELLS:
    E = r.S[:, list(r.name).index(k)] * 3; e[k] = np.einsum("pdtr,tjr->pd", W, E, optimize=True), (270 - np.degrees(np.arctan2(np.einsum("pdtr,tjr,j->pd", W, E, np.sin(r.t * RAD), optimize=True), np.einsum("pdtr,tjr,j->pd", W, E, np.cos(r.t * RAD), optimize=True)))) % 360
J = json.loads((ROOT / "research/wrap_ratios.json").read_text()); D = J["focus_2_3m_mean_period_9.6_12s_dir_plus_minus_5"]["total"]
print("Height at the cell / height off the coast, 2-3 m, about 14 s peak. Meteo-France (12 km off the coast to 8 km grid) against ours; mean direction in brackets")
p = list(PEAKS).index(14)
for d in sorted(D, key=int):
    j = int(d) // 10
    print(d, " ".join(f"{k} {D[d][k]['median']:.2f}/{np.sqrt(e[k][0][p, j] / e['W4'][0][p, j]):.2f} ({D[d][k]['dir']}/{e[k][1][p, j]:.0f})" for k in ("S1", "S2", "S3", "S4", "S5", "S6")))
print("open cells, energy against the open sea at 310:", {k: round(float(np.sqrt(e[k][0][p, 31])), 2) for k in ("W1", "W2", "W3", "W4", "SW")})
for sid, pub in (("arrifana", (1.0, 1.9, 2.8)), ("monte-clerigo", (1.7, 3.1, 4.4))):
    s = next(s for s in SPOTS if s["id"] == sid); out = []
    for (H, T), b in zip(((1.7, 11), (2.8, 13), (4.7, 14)), pub):
        K = spectral(r, W, 5, -1)[0][sid]; q = K[:, 30]; k = np.sqrt(np.interp(T, PEAKS, q)); Hb = .39 * 9.81 ** .2 * (T * (H * k) ** 2) ** .4
        out.append(f"{H} m {T} s: K {k:.2f}, breaker {Hb:.2f} m, published {b}")
    print(sid, "; ".join(out))
