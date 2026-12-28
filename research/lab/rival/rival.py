"""A second, independent size model for the beaches between Arrifana and Portimao. Plain Python, no packages.

    import json, rival
    raw = json.load(open("data/raw/latest.json"))
    rival.predict(raw, "amado", "2026-12-29T10:00")   ->  {"face_m": 1.6, "sd": 0.33, "low": 1.1, "high": 2.4, ...}

hour: an ISO time in the data, or the position in the hourly lists (fractions allowed).
How it works
1. The sea off the coast is split into its parts (swells, wind sea), each with height, peak period and direction.
2. rival_params.json holds, per beach, peak period and direction, the share of that energy which reaches the 8 m line and heads for the
   beach. It comes from tracing about 97,000 wave rays backwards over the EMODnet sea floor, not from any report.
3. Energy flux gives the breaking height (Komar and Gaughan 1972), without tuning.
4. A dozen numbers fitted to reports before July 2025 and part of the webcam readings turn that into what people call the size:
   slope, tide, region, and a cautious correction per beach (model A). Model B uses offshore height, period, direction, wind and tide only,
   without any rays. The answer is a fixed mix of the two in log size.
"sd" is the spread of log size of one report around the answer; low and high hold about 80% of the reports."""
import json, math, sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILE = ROOT / "rival_params.json"
if str(ROOT / "engine") not in sys.path:
    sys.path.insert(0, str(ROOT / "engine"))
import tide

WEST = {"W1": 37.333, "W2": 37.25, "W3": 37.167, "W4": 37.083}
WIND = {"arrifana": (37.294, -8.866), "carrapateira": (37.18, -8.905), "vilabispo": (37.09, -8.95), "sagres": (37.01, -8.94),
        "zavial": (37.046, -8.87), "burgau": (37.071, -8.775), "lagos": (37.10, -8.65), "portimao": (37.117, -8.54)}
WAVE_MODELS = ["meteofrance_wave", "ecmwf_wam", "ewam", "gwam", "ncep_gfswave016"]
TP = [5, 6, 8, 10, 12, 14, 16, 20]          # peak periods and directions (every 10 degrees) of the table
REGIONS = ["west", "sagres", "south"]
_P = {}


def params():
    if not _P:
        _P.update(json.loads(FILE.read_text(encoding="utf-8")))
    return _P


def at(series, x, circular=False):
    if not series:
        return None
    i = max(0, min(len(series) - 1, math.floor(x)))
    j, f = min(i + 1, len(series) - 1), min(max(x - i, 0), 1)
    a, b = series[i], series[j]
    if a is None or b is None:
        return a if b is None else b
    return (a + ((b - a + 180) % 360 - 180) * f) % 360 if circular else a + (b - a) * f


def parts(cell, x, era5=False):
    """[(height, peak period, from-direction, kind)] off the coast; kind s swell, w wind sea, t whole sea (no split on file)."""
    for m in WAVE_MODELS:
        g = lambda k, c=False: at(cell.get(f"{k}_{m}"), x, c)
        H, D, T = g("wave_height"), g("wave_direction", True), g("wave_period")
        if H is None or D is None or T is None:
            continue
        if era5:                                        # ERA5 runs 9% lower and 7% shorter than Meteo-France off Sines (28,759 hours)
            return [(H / 0.91, T * 1.25, D, "t")]
        out = []
        for k, kind in (("swell", "s"), ("secondary_swell", "s"), ("wind", "w")):
            h, d, t = g(k + "_wave_height"), g(k + "_wave_direction", True), g(k + "_wave_period")
            if h is None or d is None or not t or h < 0.03:
                continue
            out.append((h, min(t * (1.1 if kind == "w" else 1.25 if m in ("meteofrance_wave", "ecmwf_wam") else 1.0), 22), d, kind))
        if not out:
            return [(H, T * 1.16, D, "t")]
        q = min(max(H / math.sqrt(sum(p[0] ** 2 for p in out)), 0.8), 1.25)
        return [(h * q, t, d, kind) for h, t, d, kind in out]
    return []


def share(table, tp, direction):
    """Energy share for one beach and kind of sea: bilinear in peak period and direction."""
    tp = min(max(tp, TP[0]), TP[-1])
    i = max(k for k in range(len(TP) - 1) if TP[k] <= tp)
    a, x = (tp - TP[i]) / (TP[i + 1] - TP[i]), direction % 360 / 10
    j, b = int(x) % 36, x - int(x)
    row = lambda r: (1 - b) * r[j] + b * r[(j + 1) % 36]
    return ((1 - a) * row(table[i]) + a * row(table[i + 1])) / 1000


def breaking(seas, spot_id):
    """Breaking height from energy flux, Komar and Gaughan 1972."""
    t = params()["rays"][spot_id]
    e = sum(tp * h * h * (share(t[kind], tp, d) + params()["leak"]) for h, tp, d, kind in seas)
    return 0.39 * 9.81 ** 0.2 * max(e, 1e-4) ** 0.4


def look(raw, spot_id, x):
    """Everything the two models read at hour position x."""
    s = params()["spots"][spot_id]
    era5 = raw.get("model") == "era5_ocean"
    cell = min(WEST, key=lambda c: abs(WEST[c] - s["lat"])) if s["region"] == "west" and spot_id != "telheiro" else "SW"
    w = raw["waves"][cell]
    seas = parts(w, x, era5)
    if not seas:
        return None
    n = len(w["time"])
    i = min(max(int(math.floor(x)), 0), n - 2)
    a, b = tide.series([w["time"][i], w["time"][i + 1]])
    z = a + (b - a) * min(max(x - i, 0), 1)
    v = raw["wind"][min(WIND, key=lambda k: (WIND[k][0] - s["lat"]) ** 2 + ((WIND[k][1] - s["lon"]) * .8) ** 2)]
    speed = on = 0.0
    for m in ("best_match", "ecmwf_ifs", "meteofrance_arpege_europe", "gfs_seamless"):
        sp, di = at(v.get("wind_speed_10m_" + m), x), at(v.get("wind_direction_10m_" + m), x, True)
        if sp is not None and di is not None:
            speed, on = sp / 20, sp / 20 * math.cos(math.radians(di - s["facing"]))
            break
    H = math.sqrt(sum(p[0] ** 2 for p in seas))
    lead = max(seas, key=lambda p: p[0] ** 2 * p[1])
    return dict(seas=seas, tide=z, wind=speed, on=on, lh=math.log(max(H, .2)) - .8, lt=math.log(lead[1] / 12.5), dr=math.radians(lead[2] - 300),
                x=math.log(breaking(seas, spot_id)) - .5, region=s["region"], spot=spot_id)


def columns(f):
    """Named inputs of model A (rays) and model B (offshore sea only). Everything is in log size."""
    r, s, z = f["region"], f["spot"], f["tide"]
    a = {"one": 1, "x": f["x"], "tide": z, "tide2": z * z - .6, "in " + r: 1, "at " + s: 1}
    b = {"one": 1, "tide": z, "tide2": z * z - .6, "in " + r: 1, "at " + s: 1, "h": f["lh"], "h in " + r: f["lh"], "h at " + s: f["lh"],
         "t": f["lt"], "t in " + r: f["lt"], "sin in " + r: math.sin(f["dr"]), "cos in " + r: math.cos(f["dr"]) - .9, "on": f["on"], "wind": f["wind"]}
    return a, b


def both(f):
    p = params()
    return [sum(p[m].get(k, 0) * v for k, v in c.items()) for m, c in zip(("A", "B"), columns(f))]


def position(raw, hour):
    if not isinstance(hour, str):
        return hour
    t = next(iter(raw["waves"].values()))["time"]
    h = datetime.fromisoformat(hour)
    return (h - datetime.fromisoformat(t[0])).total_seconds() / 3600


def predict(raw, spot_id, hour):
    f = look(raw, spot_id, position(raw, hour))
    if f is None:
        return None
    p, (a, b) = params(), both(f)
    m = min(max(p["mix"] * a + (1 - p["mix"]) * b, math.log(.1)), math.log(9))
    sd = math.hypot(p["spread"]["region"][f["region"]], p["spread"]["beach"][spot_id])      # scatter of reports, and how little we know the beach
    return {"face_m": round(math.exp(m), 2), "sd": round(sd, 2), "low": round(math.exp(m - 1.28 * sd), 2), "high": round(math.exp(m + 1.28 * sd), 2),
            "rays": round(math.exp(a), 2), "statistics": round(math.exp(b), 2)}


if __name__ == "__main__":
    raw = json.loads((ROOT / "data/raw/latest.json").read_text(encoding="utf-8"))
    when = sys.argv[1] if len(sys.argv) > 1 else raw["waves"]["W1"]["time"][36]
    print(when)
    for s in params()["spots"]:
        r = predict(raw, s, when)
        print(f"{s:20} {r['face_m']:4.1f} m   {r['low']:.1f} to {r['high']:.1f}")
