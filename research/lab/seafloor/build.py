"""Write out/transfer.json: mean energy over three grid smoothings (100, 150, 200 m), so no single caustic decides."""
import json
from kshare import *

def ensemble(tags=("smooth1", "base", "smooth2"), **kw):
    t = [table(load(x), **kw) for x in tags]
    return {i: np.sqrt(np.mean([a[i] ** 2 for a in t], axis=0)) for i in t[0]}

def write(tab, name="transfer.json"):
    (ROOT / "out" / name).write_text(json.dumps({i: {"dirs": DIRS, "periods": PEAKS, "share": [[round(float(v), 3) for v in row] for row in k]} for i, k in tab.items() if i != "monte-clerigo"}, separators=(",", ":")))

if __name__ == "__main__":
    tab = ensemble(); write(tab); show(tab, dirs=(230, 250, 270, 290, 310, 330, 350))
    a, m = tab["arrifana"], tab["monte-clerigo"]
    print("Arrifana / Monte Clerigo breakers at 300 deg:", [(p, round((a[30][j] / m[30][j]) ** .8, 2)) for j, p in enumerate(PEAKS)])
