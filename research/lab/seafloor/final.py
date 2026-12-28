"""Learn the per-spot factor that goes with the blended share, test it on unseen days, and store it in out/transfer.json ("scale", on the Atlantic share; local S-E sea keeps the factor in spots.json)."""
import sys; sys.path.insert(0, "out")
import json, math, statistics as st
import test as t, test2, model
from test3 import boot, notwest


def factor(g, s, skip=None, n0=4):
    own = [x for a, _, d, x in g if a == s and d != skip]
    return math.exp(sum(own) / (len(own) + n0)) if own else 1.0


unseen = lambda g: [(s, r, d, x - math.log(factor(g, s, d))) for s, r, d, x in g]
seen = lambda g: [(s, r, d, x - math.log(factor(g, s))) for s, r, d, x in g]
if __name__ == "__main__":
    old, bl = test2.run("off", use_log=False)[0], test2.run("blend", west=False, use_log=False)[0]
    tr = test2.run("trace", west=False, use_log=False)[0]
    for n, g in (("old", old), ("traced", tr), ("blend", bl)):
        t.line(n + " bare", g); t.line(n + " refitted, same days", seen(g)); t.line(n + " refitted, unseen days", unseen(g))
    print("unseen days, blend against old, south+sagres:", boot(notwest(unseen(old)), notwest(unseen(bl))))
    w = test2.run("trace", use_log=False)[0]
    f = lambda g: [x for x in g if x[1] == "west" and not x[0].startswith("arrifana")]
    t.line("west without Arrifana, old", f(old) * 1 + notwest(old)); t.line("west without Arrifana, traced", f(w) + notwest(old))
    p = model.ROOT / "out/transfer.json"; tab = json.loads(p.read_text())
    have = {x[0] for x in notwest(bl)}
    for s in model.load_spots():
        if s["region"] != "west":
            twin = {"zavial-point": "zavial-beach"}.get(s["id"], s["id"])
            new = factor(bl, twin) if twin in have else s["factor"]
            tab[s["id"]]["scale"] = round((new / s["factor"]) ** 1.25, 2)      # face height goes with share^0.8
            tab[s["id"]].pop("factor", None)
    print({k: v["scale"] for k, v in tab.items() if "scale" in v})
    p.write_text(json.dumps(tab, separators=(",", ":")))
