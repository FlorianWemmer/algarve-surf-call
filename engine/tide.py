"""Tide for Sagres from harmonic constants (data/geo/tide.json), so it reaches the end of the trip and does not move between runs.

Once a year:  python3 engine/tide.py fits them again to a year of modelled sea level.
Heights are above mean sea level. Arrifana runs 3-7 minutes later than this, Portimao up to 3 minutes earlier.
"""
import json, math
from datetime import date, datetime, timedelta

from trip import ROOT, read, to_local, to_utc

FILE = ROOT / "data/geo/tide.json"
T0 = datetime(2026, 1, 1)
# degrees per hour
SPEED = {"M2": 28.9841042, "S2": 30.0, "N2": 28.4397295, "K2": 30.0821373, "NU2": 28.5125831, "MU2": 27.9682084, "L2": 29.5284789, "T2": 29.9589333,
         "2N2": 27.8953548, "K1": 15.0410686, "O1": 13.9430356, "P1": 14.9589314, "Q1": 13.3986609, "M4": 57.9682084, "MS4": 58.9841042, "MN4": 57.4238337,
         "SA": 0.0410686, "SSA": 0.0821373}


def table(z):
    """As printed in the Lagos tide table."""
    return 0.95 * z + 2.38


def hours(utc):
    return (utc - T0).total_seconds() / 3600


def level(h, k):
    return k["mean"] + sum(a * math.cos(math.radians(SPEED[n] * h % 360)) + b * math.sin(math.radians(SPEED[n] * h % 360)) for n, (a, b) in k["c"].items())


def series(times):
    """Level at each ISO time, given in Portuguese local time."""
    k = read(FILE)
    return [level(hours(to_utc(datetime.fromisoformat(t))), k) for t in times]


def extremes(first, last):
    """[(datetime, level, 'high'|'low')] between two datetimes, to the minute. Local time in and out."""
    k, first, last = read(FILE), to_utc(first), to_utc(last)
    f = lambda m: level(hours(first) + m / 60, k)
    out, n = [], int((last - first).total_seconds() / 60)
    a, b = f(-6), f(0)
    for m in range(6, n + 6, 6):
        c = f(m)
        if b >= a and b > c or b <= a and b < c:
            bend = a - 2 * b + c
            at = m - 6 + (3 * (a - c) / bend if bend else 0)
            out.append((to_local(first + timedelta(minutes=round(at))), b, "high" if b > c else "low"))
        a, b = b, c
    return out


def fit():
    from fetch import get
    from learn import solve
    ago = lambda days: (date.today() - timedelta(days=days)).isoformat()
    d = get("https://marine-api.open-meteo.com/v1/marine", {"latitude": 37.0, "longitude": -8.917, "hourly": "sea_level_height_msl", "timezone": "UTC",
                                                            "start_date": ago(366), "end_date": ago(1)})["hourly"]
    n = 1 + 2 * len(SPEED)
    A, b = [[0.0] * n for _ in range(n)], [0.0] * n
    rows = [(hours(datetime.fromisoformat(t)), z) for t, z in zip(d["time"], d["sea_level_height_msl"]) if z is not None]
    for h, z in rows:
        x = [1.0] + [f(math.radians(s * h % 360)) for s in SPEED.values() for f in (math.cos, math.sin)]
        for i in range(n):
            b[i] += x[i] * z
            for j in range(n):
                A[i][j] += x[i] * x[j]
    mean, *c = solve(A, b)
    new = {"mean": mean, "c": dict(zip(SPEED, map(list, zip(c[::2], c[1::2]))))}
    FILE.write_text(json.dumps(new, indent=1), encoding="utf-8")
    print(len(rows), "hours, rms", round(math.sqrt(sum((z - level(h, new)) ** 2 for h, z in rows) / len(rows)), 3), "m")


if __name__ == "__main__":
    fit()
