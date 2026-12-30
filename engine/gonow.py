"""Shall we go now? Go, wait or plan B for the next two hours at one beach, from a fresh look and the station.

Candidate, OFF by default: go_now() returns None unless SURF_GO_NOW=1. Wind in km/h, as model.wind_score expects. Changes no forecast, no score, no pick,
so engine/golden.py does not move. Test written down in advance: research/tests/go_now/README.md.

Inputs (all for one beach):
  level             beginner / intermediate / advanced / expert
  model_face(h)     the engine's set face at now+h, m (h = 0, 1, 2)
  look              {"face_m": seen now, "age_h": hours since the look, "waves_closed": n, "waves_open": n} or None
  wind_fc(h)        (speed km/h, direction from) the engine said for now+h
  wind_now          (speed km/h, direction from) measured at the nearest station now (IPMA gives km/h), or None
  said_close(h)     the engine's close-out share for now+h (0-1), or None

Rules (fitted or set before the next five days of looks, see prereg.md):
  size   face(h) = model_face(h) * (seen/model_face(0)) ** w,  w = 0.7 if the look is at most 1.5 h old, 0.25 up to 3 h, else 0
  wind   (u,v)(h) = fc(h) + 0.8 * 0.9**h * (station - fc(0)), as vectors   [speed-only .8*.7**h is the fallback]
  close  p(h) = (closed + 5 * said(h)) / (5 + closed + open), only with 5+ clear waves and a look at most 3 h old
  ok(h)  SIZE[level](face) >= 0.6 and wind_score >= 0.74 and p < 1/3
  go     ok(0) (or ok(0.5) when the paddle out is long);  wait: not ok(0) but ok(1) or ok(2);  plan B: none of them
"""
import math
import os

try:
    from engine import model
except ImportError:      # run from engine/
    import model

W_FRESH, W_OLD, FRESH_H, MAX_H = 0.7, 0.25, 1.5, 3.0
WIND_A, WIND_B = 0.8, 0.9
N0, MIN_CLEAR, CLOSE_LIMIT = 5, 5, 1 / 3
SIZE_OK, WIND_OK = 0.6, 0.74


def on():
    return os.environ.get("SURF_GO_NOW") == "1"


def _uv(s, d):
    r = math.radians(d)
    return s * math.sin(r), s * math.cos(r)


def _sd(u, v):
    return math.hypot(u, v), (math.degrees(math.atan2(u, v)) + 360) % 360


def size_at(h, model_face, look):
    m = model_face(h)
    if not look or not look.get("face_m") or look.get("age_h", 99) > MAX_H or model_face(0) <= 0:
        return m, 0.0
    w = W_FRESH if look["age_h"] + h <= FRESH_H else W_OLD
    return m * (look["face_m"] / model_face(0)) ** w, w


def wind_at(h, wind_fc, wind_now):
    s, d = wind_fc(h)
    if not wind_now:
        return s, d
    k = WIND_A * WIND_B ** h
    fu, fv = _uv(*wind_fc(0))
    mu, mv = _uv(*wind_now)
    gu, gv = _uv(s, d)
    return _sd(gu + k * (mu - fu), gv + k * (mv - fv))


def close_at(h, said_close, look):
    p = said_close(h) if said_close else None
    if not look or look.get("age_h", 99) > MAX_H:
        return p
    c, o = look.get("waves_closed"), look.get("waves_open")
    if c is None or o is None or c + o < MIN_CLEAR:
        return p
    base = p if p is not None else 0.2
    return (c + N0 * base) / (N0 + c + o)


def check(h, spot, level, model_face, look, wind_fc, wind_now, said_close):
    face, w = size_at(h, model_face, look)
    spd, wdir = wind_at(h, wind_fc, wind_now)
    p = close_at(h, said_close, look)
    fit = model.lerp(face, model.SIZE[level])
    ws = model.wind_score(spd, spd * 1.35, wdir, spot)[0]
    why = []
    if fit < SIZE_OK:
        why.append("size %.1f m" % face)
    if ws < WIND_OK:
        why.append("wind %.0f km/h from %.0f" % (spd, wdir))
    if p is not None and p >= CLOSE_LIMIT:
        why.append("closing %.0f%%" % (100 * p))
    return not why, dict(h=h, face=round(face, 2), w=w, wind=(round(spd, 1), round(wdir)), close=p, why=why)


def go_now(spot, level, model_face, look=None, wind_fc=None, wind_now=None, said_close=None, hours=(0, 1, 2)):
    """('go' | 'wait' | 'plan B', details) or None when the candidate is off."""
    if not on():
        return None
    wind_fc = wind_fc or (lambda h: (0.0, 0.0))
    res = [check(h, spot, level, model_face, look, wind_fc, wind_now, said_close) for h in hours]
    if res[0][0]:
        return "go", [r[1] for r in res]
    if any(ok for ok, _ in res[1:]):
        return "wait", [r[1] for r in res]
    return "plan B", [r[1] for r in res]


if __name__ == "__main__":      # self-test, no data needed
    import json, pathlib
    os.environ["SURF_GO_NOW"] = "1"
    spots = {s["id"]: s for s in json.loads((pathlib.Path(__file__).resolve().parent / "spots.json").read_text())}
    sp = spots["arrifana"]
    mf = lambda h: 1.6
    # look says bigger, station says the east wind is already stronger than forecast
    v, d = go_now(sp, "advanced", mf, {"face_m": 1.9, "age_h": 0.2, "waves_closed": 2, "waves_open": 10},
                  lambda h: (6, 80), (10, 80), lambda h: 0.2)
    assert v in ("go", "wait", "plan B"), v
    assert abs(d[0]["face"] - 1.6 * (1.9 / 1.6) ** 0.7) < 0.01
    os.environ["SURF_GO_NOW"] = "0"
    assert go_now(sp, "advanced", mf) is None
    print("gonow ok:", v, d[0])
