"""Tide for Sagres from harmonic constants, so it reaches the end of the trip and does not move between runs.

refit about once a year:  python3 engine/tide.py fit      least squares on a year of modelled sea level -> data/geo/tide.json
Heights are above mean sea level; table() turns them into the figures printed in the Lagos tide table (within 5 cm).
Arrifana runs 3-7 minutes later than this, Portimao up to 3 minutes earlier.
"""
import json, math, sys
from datetime import date, datetime, timedelta
from pathlib import Path

import trip

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "data/geo/tide.json"
T0 = datetime(2026, 1, 1)


def table(z):
    return 0.95 * z + 2.38


# degrees per hour
SPEED = {"M2": 28.9841042, "S2": 30.0, "N2": 28.4397295, "K2": 30.0821373, "NU2": 28.5125831, "MU2": 27.9682084, "L2": 29.5284789, "T2": 29.9589333,
         "2N2": 27.8953548, "K1": 15.0410686, "O1": 13.9430356, "P1": 14.9589314, "Q1": 13.3986609, "M4": 57.9682084, "MS4": 58.9841042, "MN4": 57.4238337,
         "SA": 0.0410686, "SSA": 0.0821373}


def fit():
    from fetch import get
    from learn import solve
    d = get("https://marine-api.open-meteo.com/v1/marine", {"latitude": 37.0, "longitude": -8.917, "hourly": "sea_level_height_msl",
            "timezone": "UTC", "start_date": (date.today() - timedelta(days=366)).isoformat(), "end_date": (date.today() - timedelta(days=1)).isoformat()})["hourly"]
    rows = [((datetime.fromisoformat(t) - T0).total_seconds() / 3600, z) for t, z in zip(d["time"], d["sea_level_height_msl"]) if z is not None]
    n = 1 + 2 * len(SPEED)
    A, b = [[0.0] * n for _ in range(n)], [0.0] * n
    for h, z in rows:
        x = [1.0]
        for s in SPEED.values():
            a = math.radians(s * h % 360)
            x += [math.cos(a), math.sin(a)]
        for i in range(n):
            b[i] += x[i] * z
            for j in range(n):
                A[i][j] += x[i] * x[j]
    c = solve(A, b)
    out = {"mean": c[0], "c": {k: [c[1 + 2 * i], c[2 + 2 * i]] for i, k in enumerate(SPEED)}}
    FILE.write_text(json.dumps(out, indent=1), encoding="utf-8")
    err = [z - level(h, out) for h, z in rows]
    print(len(rows), "hours, rms", round(math.sqrt(sum(e * e for e in err) / len(err)), 3), "m, M2", round(math.hypot(*out["c"]["M2"]), 3), "m")


def level(h, k):
    return k["mean"] + sum(a * math.cos(math.radians(s * h % 360)) + b * math.sin(math.radians(s * h % 360)) for s, (a, b) in ((SPEED[n], v) for n, v in k["c"].items()))


def series(times):
    """Level at each ISO time, given in Portuguese local time. The constants run on UTC."""
    k = json.loads(FILE.read_text(encoding="utf-8"))
    return [level((trip.to_utc(datetime.fromisoformat(t)) - T0).total_seconds() / 3600, k) for t in times]


def extremes(first, last):
    """[(datetime, level, 'high'|'low')] between two datetimes, to the minute. Local time in and out."""
    k = json.loads(FILE.read_text(encoding="utf-8"))
    first, last = trip.to_utc(first), trip.to_utc(last)
    f = lambda m: level((first - T0).total_seconds() / 3600 + m / 60, k)
    out, n = [], int((last - first).total_seconds() / 60)
    a, b = f(-6), f(0)
    for m in range(6, n + 6, 6):
        c = f(m)
        if b >= a and b > c or b <= a and b < c:
            den = a - 2 * b + c
            at = m - 6 + (3 * (a - c) / den if den else 0)
            out.append((trip.to_local(first + timedelta(minutes=round(at))), b, "high" if b > c else "low"))
        a, b = b, c
    return out


if __name__ == "__main__":
    if sys.argv[1:] == ["fit"]:
        fit()
    for t, z, kind in extremes(datetime.combine(date.today(), datetime.min.time()), datetime.combine(date.today(), datetime.min.time()) + timedelta(days=3)):
        print(t.strftime("%a %d %H:%M"), kind, round(table(z), 2))
