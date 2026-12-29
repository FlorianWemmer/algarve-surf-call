"""Land and rock facts per beach (data/geo/terrain.json, made by research/lab/terrain):  python3 engine/terrain.py [day]

backwash() how much of a wave comes back off the cliff, wall or steep sand, 0 to 1. For information: it did not improve the choice of beach.
sunny()    hours of direct sun on the sand or in the line-up, from the skyline.
"""
import gzip, json, math, sys
from datetime import date, datetime, timedelta
from pathlib import Path

FILE = Path(__file__).resolve().parent.parent / "data/geo/terrain.json"
BEACH = json.loads(FILE.read_text(encoding="utf-8"))["beaches"] if FILE.exists() else {}
AT = (-1.3, 0, .6, 1.1, 1.6)          # sea level above its mean, in metres


def update_sand(survey, spots):
    """Blend the December depth model into submerged sand on the scene grid only."""
    with gzip.open(FILE.with_name("shallows.json.gz"), "rt", encoding="utf-8") as f:
        shallows = json.load(f)["beaches"]
    n, step = survey["n"], survey["cell_m"]

    def axis(bounds, origin, scale):
        first, last, count = bounds
        return [(origin + (i - (n-1)/2)*step/scale - first)*(count-1)/(last-first) for i in range(n)]

    survey["unrocked"] = {}
    for key, grid in survey["beaches"].items():
        b, spot = shallows[key], spots[key]
        x = axis(b["lon"], spot["lon"], 111320*math.cos(math.radians(spot["lat"])))
        y = axis(b["lat"], spot["lat"], 110960)
        cols, rows = b["lon"][2], b["lat"][2]
        rock, bit = bytearray(), b["rock"][0]
        for length in b["rock"][1:]:
            rock.extend(bytes([bit])*length)
            bit ^= 1
        clear = survey["unrocked"][key] = []
        for i, height in enumerate(grid):
            if not -60 < height < 14:
                continue
            u, v = x[i%n], y[i//n]
            if not (0 <= u < cols-1 and 0 <= v < rows-1):
                continue
            j = int(v)*cols + int(u)
            corners = (j, j+1, j+cols, j+cols+1)
            if any(rock[k] or b["depth_dm"][k] == -999 or not 0 < b["error_dm"][k] <= 6 for k in corners):
                continue
            a, c, d, e = (b["depth_dm"][k] for k in corners)
            u, v = u%1, v%1
            depth = (a*(1-u)+c*u)*(1-v)+(d*(1-u)+e*u)*v
            # Optical proxy only. All four cells are unflagged, depth
            # uncertainty <= 0.6 m and close to the independent survey.
            if height > -40 and abs(depth + height) <= 6:
                clear.append(i)
            if height >= -16:
                continue
            # Taper over one metre at both ends. Keep the intertidal zone
            # and deep water from the survey. Depth is positive down.
            weight = max(0, min(1, (min(-height, depth)-16)/10, (60-max(-height, depth))/10))
            grid[i] = round(height - weight*(depth+height))


def backwash(id, z):
    """z: sea level in metres above its mean, as tide.series() gives it."""
    if id not in BEACH or z is None:
        return None
    v = BEACH[id]["backwash"]["value"]
    for i in range(len(AT) - 1):
        if z <= AT[i + 1]:
            return round(v[i] + (v[i + 1] - v[i]) * max(0, (z - AT[i]) / (AT[i + 1] - AT[i])), 2)
    return v[-1]


def sun(t, lat, lon):
    """(elevation, azimuth) in degrees. t in universal time."""
    d = (t - datetime(2000, 1, 1, 12)).total_seconds() / 86400
    g, e = math.radians(357.529 + .98560028 * d), math.radians(23.439 - 3.6e-7 * d)
    L = math.radians(280.459 + .98564736 * d + 1.915 * math.sin(g) + .02 * math.sin(2 * g))
    dec, p = math.asin(math.sin(e) * math.sin(L)), math.radians(lat)
    ha = math.radians((18.697374558 + 24.06570982441908 * d) % 24 * 15 + lon) - math.atan2(math.cos(e) * math.sin(L), math.cos(L))
    el = math.degrees(math.asin(math.sin(p) * math.sin(dec) + math.cos(p) * math.cos(dec) * math.cos(ha)))
    az = math.degrees(math.atan2(-math.sin(ha), math.tan(dec) * math.cos(p) - math.sin(p) * math.cos(ha))) % 360
    return el + .0167 / math.tan(math.radians(max(el, -.5) + 10.3 / (max(el, -.5) + 5.11))), az


def sunny(id, day, where="sand"):
    """[(from, to)] in universal time, which is clock time here from November to March. where: sand or water"""
    b, out = BEACH[id], []
    line, (lat, lon) = b["skyline"][where], b["skyline"]["sand_at"]
    for m in range(0, 1440, 5):
        t = datetime(day.year, day.month, day.day) + timedelta(minutes=m)
        el, az = sun(t, lat, lon)
        j, f = int(az // 5) % 72, az / 5 % 1
        if el > max(-.3, line[j] * (1 - f) + line[(j + 1) % 72] * f):
            if out and t - out[-1][1] <= timedelta(minutes=5):
                out[-1][1] = t
            else:
                out.append([t, t])
    return [(a.strftime("%H:%M"), b.strftime("%H:%M")) for a, b in out if b - a >= timedelta(minutes=10)]


if __name__ == "__main__":
    day = date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else date.today()
    for id, b in BEACH.items():
        w = b["backwash"]
        print(f"{id:<18} sun on the sand {', '.join('-'.join(x) for x in sunny(id, day))}   backwash low {backwash(id, -1.3)}, mid {backwash(id, 0)}, high {backwash(id, 1.1)}{' in the line-up' if w['reaches_lineup'] else ''}")
