"""Same comparison, with the guide-log correction recomputed for each variant exactly as engine/geometry.py does, and spot factors at 1 or relearned."""
import sys; sys.path.insert(0, "out")
import json, math
import test as t, model, geometry
ROOT = model.ROOT
LOGS = {r["id"]: r.get("logged_sessions") for r in json.loads((ROOT / "research/spots_south.json").read_text())}


def run(mode, table=None, west=True, use_log=True, keep_factor=False, only_log=None):
    """logs() with factor 1 and the log scale refitted to this variant's own share. west False: keep the old path on the west coast."""
    old_table = model.TRANSFER
    if table is not None: model.TRANSFER = table
    mode = "blend-all" if mode == "blend" else mode
    model.SEAFLOOR = mode; model._cache.clear()
    reach0, load0 = model.reach, model.load_spots
    base = load0()
    scale = {}
    for s in base:
        if s["region"] == "west" or not use_log: continue
        lg = LOGS.get(s["id"])
        if lg:
            q = dict(s, wrap_scale=1, floor_scale=1)
            f = lambda d, tp: reach0(q, d, tp, lambda: model.lerp(d, q["wrap"]) * model.lerp(tp, model.WRAP_PERIOD))
            share = f(lg["offshore_swell_dir_deg"][1], 1.29 * lg["open_meteo_swell_period_s"][1])
            hs, tp = lg["offshore_hs_m"][1], 1.29 * lg["open_meteo_swell_period_s"][1]
            want = {"tonel": 1.75, "meia-praia": .95}.get(s["id"], 1.45)
            scale[s["id"]] = (((want / model.face_height(1, tp)) ** 1.25 / hs) / share) ** (lg["n"] / (lg["n"] + 8))
    def reach(spot, d, tp, old):
        if spot["region"] == "west":
            return reach0(spot, d, tp, old) if west else old()
        return min(1.05, reach0(spot, d, tp, old) * scale.get(spot["id"], 1))
    def load():
        s = load0()
        for q in s:
            if not keep_factor: q["factor"] = 1.0
            if "wrap_scale" in q: q["wrap_scale"] = 1.0
            q["floor_scale"] = 1.0
        return s
    model.reach, model.load_spots = reach, load
    try:
        return t.logs(mode, True), scale
    finally:
        model.reach, model.load_spots, model.TRANSFER = reach0, load0, old_table


if __name__ == "__main__":
    for name, a in {"old": ("off",), "traced": ("trace",), "blend": ("blend",)}.items():
        for lg in (True, False):
            g, sc = run(*a, use_log=lg)
            t.report(name + (" +log" if lg else " bare"), g)
        print({k: round(v, 2) for k, v in run(*a)[1].items()}, "\n")
    for name, a in {"traced south only": ("trace",), "blend south only": ("blend",)}.items():
        for lg in (True, False):
            t.report(name + (" +log" if lg else " bare"), run(*a, west=False, use_log=lg)[0])
