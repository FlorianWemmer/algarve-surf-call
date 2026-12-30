"""Builds research/proof/forecasts/<kind>.json from the stored forecast archives (no downloads).
usage: python3 -I build_kinds.py <unpacked open_meteo_history dir> <worktree>"""
import json, gzip, glob, os, sys, collections
U, W = sys.argv[1], sys.argv[2]
OUT = os.path.join(W, "research/proof/forecasts")
LEADS = (0, 1, 2, 3, 5, 7)
HOURS = range(5, 21)          # UTC hours kept: covers 06-21 clock time all year

def r(v, n):
    return None if v is None else round(v, n)

# ---------- kind 1: offshore_lead (Open-Meteo previous runs at Sines and Faro coast) ----------
pts = {"west": {"lat": 37.917, "lon": -8.917, "near": "Sines coast, Meteo-France grid point"},
       "south": {"lat": 36.917, "lon": -7.917, "near": "Faro coast, Meteo-France grid point"}}
days = {"west": collections.defaultdict(dict), "south": collections.defaultdict(dict)}

def put(point, t, lead, var, val, nd):
    d, h = t[:10], int(t[11:13])
    if h not in HOURS or val is None:
        return
    slot = days[point][d].setdefault(str(lead), {})
    slot.setdefault(var, [None] * len(HOURS))[h - HOURS.start] = r(val, nd)

# heights, 4 models, leads 0,1,2,3,5,7 at Sines coast (Oct 2025 - Nov 2026)
o = json.load(open(f"{U}/buoy/om/lead_sines_coast.json"))["hourly"]
MODELS = {"meteofrance_wave": "mf", "ecmwf_wam025": "ec", "ncep_gfswave016": "gfs", "ewam": "ewam"}
for m, tag in MODELS.items():
    for k in LEADS:
        key = f"wave_height_{m}" if k == 0 else f"wave_height_previous_day{k}_{m}"
        for t, v in zip(o["time"], o.get(key, [])):
            put("west", t, k, f"hs_{tag}", v, 2)
# Meteo-France direction and swell period/direction at both points (Nov 2025-Mar 2026, Oct-Nov 2026)
for season in "wn":
    L = json.load(open(f"{U}/swarm/blend/work/om/lead_{season}_meteofrance_wave.json"))
    for point, p in zip(("west", "south"), L):
        h = p["hourly"]
        for k in LEADS:
            suf = "" if k == 0 else f"_previous_day{k}"
            for var, tag, nd in (("wave_height", "hs_mf", 2), ("wave_direction", "dir_mf", 0),
                                 ("swell_wave_direction", "swdir_mf", 0), ("swell_wave_period", "swper_mf", 1)):
                if point == "west" and var == "wave_height":
                    continue                       # already from lead_sines_coast, same grid point
                for t, v in zip(h["time"], h.get(var + suf, [])):
                    put(point, t, k, tag, v, nd)
kind = {"about": "Offshore forecasts as they were known before the day. lead k = the value predicted k*24 h before the valid hour "
                 "(Open-Meteo Previous Runs API; k=0 is the freshest run, close to hindsight). For a call the evening before "
                 "(model run of 12 UTC, valid 08-17 next day: 20-29 h after the run) lead 1 is the nearest, slightly staler (24-35 h).",
        "source": "Open-Meteo.com Previous Runs API, CC BY 4.0, pulled Nov-Dec 2026 (private/raw/weather/open_meteo_history_01.tar.xz)",
        "time": "UTC", "hours_utc": [HOURS.start, HOURS.stop - 1], "points": pts,
        "vars": {"hs_<model>": "significant wave height m (mf Meteo-France, ec ECMWF WAM 0.25, gfs NOAA GFS-Wave 0.16, ewam DWD EWAM)",
                 "dir_mf": "mean wave direction, deg from", "swdir_mf": "swell direction, deg from", "swper_mf": "swell period s"},
        "days": {p: dict(sorted(v.items())) for p, v in days.items()}}
json.dump(kind, open(f"{OUT}/offshore_lead.json", "w"), separators=(",", ":"))

# ---------- kind 2: runs (real engine input pulls, issue time = fetched) ----------
idx = []
for f in sorted(glob.glob(f"{W}/data/runs/*.json.gz")):
    raw = json.load(gzip.open(f, "rt"))
    t = raw["waves"]["W3"]["time"]
    issue = raw["fetched"]
    valid = sorted({x[:10] for x in t})
    idx.append({"issued": issue, "file": "data/runs/" + os.path.basename(f), "clock": "Europe/Lisbon",
                "valid": [valid[0], valid[-1]],
                "models": sorted({k.rsplit("_", 1)[-1] if False else k[len("wave_height_"):] for k in raw["waves"]["W3"] if k.startswith("wave_height_")})})
json.dump({"about": "Full engine inputs exactly as pulled by `surf.py update`, with their issue time. model.run(raw) on them is the call as made then. "
                    "Lead of a valid day = its date minus `issued`.", "runs": idx}, open(f"{OUT}/runs.json", "w"), indent=1)

# ---------- kind 3: beach_sizes (what the page said, per beach, per issue) ----------
by = {}
for f in sorted(glob.glob(f"{W}/shared/forecasts/*_forecast.json")):
    o = json.load(open(f))
    rows = collections.defaultdict(lambda: collections.defaultdict(list))
    for i, t in enumerate(o["times"]):
        if 8 <= int(t[11:13]) <= 17:
            for b, v in o["faces"].items():
                if v[i] is not None:
                    rows[t[:10]][b].append(v[i])
    by[o["made"]] = {d: {b: round(sum(v) / len(v), 2) for b, v in bs.items()} for d, bs in rows.items()}
keep, last = {}, None
for k in sorted(by):
    if by[k] != last:
        keep[k] = by[k]
    last = by[k]
by = keep
json.dump({"about": "Set-wave face (m) the engine published, mean of 08-17 clock hours, per issue time ('made', clock time) and valid day. "
                    "From shared/forecasts/*_forecast.json. Only 28-29 Dec 2026 so far; grows with every update. Issues whose numbers equal the previous issue are left out.", "issues": by},
          open(f"{OUT}/beach_sizes.json", "w"), separators=(",", ":"))
for f in sorted(glob.glob(f"{OUT}/*.json")):
    print(os.path.basename(f), os.path.getsize(f))
print({p: len(v) for p, v in days.items()})
