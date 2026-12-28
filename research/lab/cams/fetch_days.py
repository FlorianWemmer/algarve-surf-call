import sys, json, time, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(R / "engine"))
import fetch, backtest
_g = fetch.get
fetch.get = lambda u, p, tries=1: _g(u, p, 1)            # one try only, so a 429 stops us
dates = sorted({r["date"] for r in json.load(open(R / "out/cam_observations.sealed.json")) if r["face_m"] is not None})
n = 0
for d in dates:
    if d in backtest.stored() or (backtest.CACHE / f"{d}.json").exists(): continue
    if n >= 60: break
    try: raw = backtest.day(d)
    except Exception as e:
        print("STOP", d, e); break
    n += 1
    if raw["waves"]["W3"]["wave_height_meteofrance_wave"][11] is None: print("no waves", d)
    time.sleep(1)
print(n, "day-calls")
