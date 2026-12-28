"""One marine call per stored day since Oct 2024: partitions of NOAA (3 swells), EWAM, GWAM and ECMWF peak period.
Resumable; stops on 429. Writes data/backtest_partitions.json.gz: {date: {cell: {var_model: [24]}}}"""
import gzip, json, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "engine"))
import fetch
F = ROOT / "data/backtest_partitions.json.gz"
CELLS = {k: fetch.CELLS[k] for k in ("W1", "W2", "W3", "W4", "SW")} | {"CADIZ": (36.49, -6.96)}
VARS = fetch.WAVE_VARS + [f"tertiary_swell_wave_{x}" for x in ("height", "direction", "period")]
def call(a, b):
    lat, lon = fetch.points(CELLS)
    q = urllib.parse.urlencode({"latitude": lat, "longitude": lon, "hourly": ",".join(VARS), "models": ",".join(fetch.WAVE_MODELS),
                                "timezone": "Europe/Lisbon", "start_date": a, "end_date": b}, safe=",")
    r = json.load(urllib.request.urlopen("https://marine-api.open-meteo.com/v1/marine?" + q, timeout=60))
    return {k: {n: v for n, v in w["hourly"].items() if any(x is not None for x in v)} for k, w in zip(CELLS, r)}
if __name__ == "__main__":
    have = json.loads(gzip.open(F, "rt").read()) if F.exists() else {}
    days = sorted(d for d in json.loads(gzip.open(ROOT / "data/backtest_days.json.gz", "rt").read()) if d >= "2024-10-01")
    calls = 0
    for d in days:
        if d in have: continue
        if calls >= 60: break
        try:
            have[d] = call(d, d); calls += 1
        except urllib.error.HTTPError as e:
            print("stopped at", d, e.code, e.read()[:200]); break
        time.sleep(6)          # 1 a second hits the per-minute limit: each call counts for many
    with gzip.open(F, "wt") as f: json.dump(have, f, separators=(",", ":"))
    print("calls", calls, "days on file", len(have), "of", len(days))
    L = ROOT / "data/raw/latest_partitions.json"
    if not L.exists() and len(have) == len(days):
        t = json.loads((ROOT / "data/raw/latest.json").read_text())["waves"]["W3"]["time"]
        L.write_text(json.dumps(call(t[0][:10], t[-1][:10]), separators=(",", ":"))); print("coming days stored")
