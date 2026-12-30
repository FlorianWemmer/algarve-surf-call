"""Forecasts as they were known before the day, ready for the engine. Plain Python 3.9, no packages.

    import sys; sys.path.insert(0, "research/proof/forecasts"); import load
    raw = load.as_known("2026-01-15", lead=1)      # engine input for 15 Jan as forecast 24 h ahead, or None
    run = model.run(raw)                             # same as backtest.day(d) gives for hindsight
    load.hindsight("2026-01-15")                     # the stored day itself (lead 0)
    load.leads("2026-01-15")                         # leads on file for that day, e.g. [0, 1, 2, 3, 5, 7]
    load.real_runs()                                 # the real pulls of data/runs: [(issued, path)], model.run(load.real_run(path))
    load.coverage()                                  # {month: {lead: days}}

How a past lead is built (the only way: the archive has lead forecasts at two points, not at the engine's cells):
the stored hindsight day (data/backtest*, Meteo-France) is multiplied, hour by hour, by what the lead forecast got wrong
at the nearest archive point: height x (lead / fresh), swell period x (lead / fresh), directions + (lead - fresh).
West cells and SW take the Sines point; south cells mix in the Faro point the further east they lie (S1 3%, S6 44%).
Apr-Sep 2026 has heights only (Sines), so there period and direction stay as in hindsight. Wind stays as in hindsight.
"""
import copy, gzip, json, math, os, sys
from datetime import datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent.parent
sys.path.insert(0, str(ROOT / "engine"))
_K = {}


def _kind(name):
    if name not in _K:
        _K[name] = json.loads((HERE / f"{name}.json").read_text(encoding="utf-8"))
    return _K[name]


def _pack():
    if "pack" not in _K:
        p, q = ROOT / "data/backtest_days.json.gz", ROOT / "data/backtest_partitions.json.gz"
        _K["pack"] = json.loads(gzip.open(p, "rt").read()) if p.exists() else {}
        for d, cells in (json.loads(gzip.open(q, "rt").read()) if q.exists() else {}).items():
            for c in _K["pack"].get(d, {"waves": {}})["waves"].keys() & cells.keys():
                _K["pack"][d]["waves"][c] |= {k: v for k, v in cells[c].items() if not k.endswith("meteofrance_wave")}
    return _K["pack"]


def _stored(d):
    """The hindsight day as stored (before conversion to clock time), or None."""
    f = ROOT / "data/backtest" / f"{d}.json"
    if d in _pack():
        return copy.deepcopy(_pack()[d])
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    return None


def _local(raw):
    import backtest                                     # sets the default taste, like every replay
    return backtest.local(raw, raw.get("offset", 0))


def hindsight(d):
    raw = _stored(d)
    return None if raw is None else _local(raw)


def _series(point, d, lead, var):
    """{utc hour: value} for one archive point, valid day d (UTC), lead in days."""
    day = _kind("offshore_lead")["days"][point].get(d, {}).get(str(lead), {})
    h0 = _kind("offshore_lead")["hours_utc"][0]
    return {h0 + i: v for i, v in enumerate(day.get(var) or []) if v is not None}


def leads(d):
    w = _kind("offshore_lead")["days"]["west"].get(d, {})
    return sorted(int(k) for k, v in w.items() if "0" in w and v.get("hs_mf"))


def _w_south(cell):
    import fetch
    lon = fetch.CELLS[cell][1]
    return 0.0 if cell[0] in "W" or cell == "SW" else max(0.0, min(1.0, (lon + 8.95) / 1.03))


def _wrap(a):
    return (a + 180) % 360 - 180


def as_known(d, lead=1):
    """Engine input for day d as it was forecast `lead` days ahead; None if the day or the lead is not on file."""
    raw = _stored(d)
    if raw is None or (lead and lead not in leads(d)):
        return None
    if not lead:
        return _local(raw)
    off = raw.get("offset", 0)
    pert = {}
    for p in ("west", "south"):
        H0, H1 = _series(p, d, 0, "hs_mf"), _series(p, d, lead, "hs_mf")
        T0, T1 = _series(p, d, 0, "swper_mf"), _series(p, d, lead, "swper_mf")
        D0, D1 = _series(p, d, 0, "dir_mf"), _series(p, d, lead, "dir_mf")
        S0, S1 = _series(p, d, 0, "swdir_mf"), _series(p, d, lead, "swdir_mf")
        pert[p] = {h: (math.log(max(.05, H1[h]) / max(.05, H0[h])) if h in H0 and h in H1 else None,
                       math.log(T1[h] / T0[h]) if T0.get(h) and T1.get(h) else None,
                       _wrap(D1[h] - D0[h]) if h in D0 and h in D1 else None,
                       _wrap(S1[h] - S0[h]) if h in S0 and h in S1 else None) for h in range(24)}
    for cell, c in raw["waves"].items():
        ws = _w_south(cell)
        for i, t in enumerate(c["time"]):
            u = datetime.fromisoformat(t) - timedelta(seconds=off)
            if u.strftime("%Y-%m-%d") != d:
                continue
            a, b = pert["west"][u.hour], pert["south"][u.hour]
            mix = lambda j: None if a[j] is None else (a[j] if b[j] is None else (1 - ws) * a[j] + ws * b[j])
            lh, lt, dd, sd = mix(0), mix(1), mix(2), mix(3)
            for k, v in c.items():
                if not isinstance(v, list) or i >= len(v) or v[i] is None or k == "time":
                    continue
                if k.startswith("wind_wave_") and "_height" not in k:
                    continue                     # wind sea follows the wind, which stays as in hindsight
                if "_height" in k and lh is not None:
                    v[i] = round(v[i] * math.exp(lh), 3)
                elif "_period" in k and lt is not None:
                    v[i] = round(v[i] * math.exp(lt), 2)
                elif "_direction" in k:
                    s = sd if "swell" in k else dd
                    if s is not None:
                        v[i] = round((v[i] + s) % 360, 1)
    raw["lead_days"] = lead
    return _local(raw)


def real_runs():
    return [(r["issued"], r["file"]) for r in _kind("runs")["runs"]]


def real_run(path):
    """A pull of data/runs as the engine used it then (call model.run on it; clock time already)."""
    return json.loads(gzip.open(ROOT / path, "rt").read())


def beach_sizes():
    """{issued: {valid day: {beach: face m, mean 08-17}}} as published."""
    return _kind("beach_sizes")["issues"]


def coverage():
    out = {}
    for d, L in _kind("offshore_lead")["days"]["west"].items():
        if "0" not in L:
            continue
        for k in L:
            if L[k].get("hs_mf"):
                m = out.setdefault(d[:7], {})
                m[k] = m.get(k, 0) + 1
    return dict(sorted(out.items()))


if __name__ == "__main__":
    for m, v in coverage().items():
        print(m, " ".join(f"lead{k}:{n}" for k, n in sorted(v.items())))
