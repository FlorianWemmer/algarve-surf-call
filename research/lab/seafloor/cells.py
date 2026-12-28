"""Check in open water: our tracing against the wave model's own shares at the cells south of Sagres (research/wrap_ratios.json)."""
from kshare import *
import trace as T
from grid import *
r = load("cells"); spec = [(6, 32), (9, 28), (12, 24), (18, 20)]
H, x0, y0 = grid()
print("depth at the cells", {k: round(float(sample(H, np.array([(xy(b, a)[1] - y0) / CELL]), np.array([(xy(b, a)[0] - x0) / CELL]))[0])) for k, (a, b) in T.CELLS.items()})
w = json.loads((ROOT / "research/wrap_ratios.json").read_text())["focus_2_3m_mean_period_9.6_12s_dir_plus_minus_5"]["total"]
tab = table(r, dirs=[270,280,290, 300, 310, 320, 330], peaks=[14], **(dict(goda=[(14, float(sys.argv[1]))]) if len(sys.argv) > 1 else dict(spread=spec)))
ks = {}
for n, k in enumerate(r["ids"]):
    h = float(r["h"][r["who"][:, 0] == n][0]); kk = wavenumber(np.array([h]), 14)[0]; k0 = (2 * math.pi / 14) ** 2 / G
    cg = .5 * (1 + 2 * kk * h / math.sinh(2 * kk * h)) / kk; ks[str(k)] = math.sqrt(.5 / k0 / cg)
for i, d in enumerate([270,280,290, 300, 310, 320, 330]):
    print(d, "  ".join(f"{k}: us {tab[k][i][0] * ks[k]:.2f} wave model {w.get(str(d), {}).get(k, {}).get('median', '-')}" for k in tab))
