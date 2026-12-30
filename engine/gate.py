"""Plan B with a gate: what to check from the sand before paddling out at the first pick, and where to go when it fails. On since 30 Dec 2026
(Florian); SURF_GATE=0 turns it off. Text only: no score changes.

Why: on 76 days with webcam pictures of the beaches, our first pick was a wasted session (under 3 on the picture) 37% of the time, against the
2 in 10 the page states. Judging the pick from the sand and driving on to the best other beach when it fails brought that to 32% (advanced
40% to 28%), whole days resampled; picks scoring 3 to 5 were wasted about half the time, 5 to 7 in 28%, 7 and more in 20%
(the decision team, 29 Dec 2026). The numbers below say exactly what "fails" means: the observable change at which the model's own score of
the pick's hours drops under model.WASTED. Everything else stays as forecast, so each limit holds on its own.

  size     sets under / over these faces (m). The same scan as model.works, but only as far as the score stays good from the forecast outward
  surface  the wind score (model.wind_score, 0 blown out to 1 glassy) at which the score drops, in every hour alike; said as the surface word of
           words() and as the wind from the beach's most onshore side (its wind8) that gives that score, gusts as forecast relative to the wind
  closing  the share of sets that close out across the whole beach, the number counted from live video (waves_closed / waves_seen)
  marginal the pick scores under MARGINAL: go only if the check passes

Plan B is build.plan_b(): the best other beach for the rest of the day after the drive from the pick, minus the drive. Not computed twice here.
Nothing here changes a score; golden.py does not move.
"""
import math, os

import model

ON = os.environ.get("SURF_GATE", "1") != "0"
MARGINAL = 5.0                      # wasted on webcam pictures, all levels: 0.49 at scores 3 to 4 (135 level-days), 0.46 at 4 to 5 (121), 0.28 at 5 to 6 (116)
STEP, STEPS = .04, 35               # the grid of model.works: 4% steps, a quarter to four times the forecast
DAYS = 3                            # today, tomorrow and the day after: a check on the day, and the page carries 0.4 KB a level and day
CALM, CLOSING = .02, .05            # wind score in steps of 0.02; share of close-outs in steps of 5%
SURFACE = [(.85, "clean"), (.7, "mostly clean"), (.45, "bumpy"), (.2, "messy"), (-1, "blown out")]      # build.words() says the same


def surface(ws):
    return next(word for top, word in SURFACE if ws > top)


def onshore(spot, ws, gusty):
    """The wind (km/h) from the beach's most onshore side at which the wind score falls to ws. gusty: gusts as a multiple of the wind."""
    side = min(range(8), key=lambda k: spot["wind8"][k]) * 45
    return next((v for v in range(61) if model.wind_score(v, v * gusty, side, spot)[0] <= ws), None)


def _edge(score, sign):
    """Outward from the forecast in 4% steps: the last factor whose score still passes, or None when it passes to the end of the grid."""
    for k in range(1, STEPS + 1):
        if score(math.exp(sign * STEP * k)) < model.WASTED:
            return math.exp(sign * STEP * (k - 1))
    return None


def limits(spot, level, hours, a, b, **known):
    """Where the pick's hours a to b (indices) stop being worth it. None when the forecast itself does not pass.
    {"face": mean forecast face, "small": m or None, "big": m or None, "calm": wind score or None, "surface": its word, "wind": onshore km/h or None, "closing": share or None}"""
    score = lambda **x: model.session(spot, level, hours, a, b, **x, **known)
    if score() < model.WASTED:
        return None
    rows = hours[a:b]
    face = sum(r["face"] for r in rows) / len(rows)
    lo, hi = (_edge(lambda m: score(size=m), s) for s in (-1, 1))
    out = {"face": face, "small": lo and face * lo, "big": hi and face * hi, "calm": None, "surface": None, "wind": None, "closing": None}
    calm = sum(r["ws"] for r in rows) / len(rows)
    ws = next((k * CALM for k in range(math.floor(calm / CALM), -1, -1) if score(surface=k * CALM) < model.WASTED), None)
    if ws is not None and ws < calm:                            # the first surface that spoils it, and the onshore wind that makes it
        out |= {"surface": surface(ws), "calm": round(ws, 2), "wind": onshore(spot, ws, sum(max(1, r["gust"] / max(1, r["wind"])) for r in rows) / len(rows))}
    now = sum(model.shape(spot, {"face": r["face"], "tide": r["tide"]}, known.get("hold", 1.0) * r.get("held", 1.0)) for r in rows) / len(rows)
    for k in range(math.ceil(now / CLOSING), round(1 / CLOSING) + 1):
        if score(closing=k * CLOSING) < model.WASTED:
            out["closing"] = round(k * CLOSING, 2) if k * CLOSING > now else None      # already that bad in the forecast: the size limit says it
            break
    return out


def lines(pick, score, until_b, names, lim, b):
    """The words for the call: marginal or not, the check from the sand, plan B. pick: spot id, score: its window score, b: build.plan_b() or None."""
    out = []
    if score < MARGINAL:
        out.append(f"Marginal at {score:g}/10: go only if the check from the sand passes.")
    if lim:
        size = " or ".join(x for x in (f"under {lim['small']:.1f} m" if lim["small"] else "", f"over {lim['big']:.1f} m" if lim["big"] else "") if x)
        when = [f"sets are {size}" if size else "",
                f"the surface is {lim['surface']}" + " or worse" * (lim["surface"] != SURFACE[-1][1]) + (f" (onshore wind {lim['wind']} km/h or more)" if lim["wind"] else "") if lim["surface"] else "",
                f"{round(10 * lim['closing'])} in 10 sets or more close out" if lim["closing"] else ""]
        when = [x for x in when if x]
        if when:
            out.append(f"Check from the sand: {'switch to ' + names[b['spot']] if b else 'leave it'} if " + (", ".join(when[:-1]) + ", or " + when[-1] if len(when) > 1 else when[0]) + ".")
    if b:
        out.append(f"Plan B: {names[b['spot']]} {b['from']:02d}:00 to {until_b}, {b['score']:g}/10, {b['drive']} min from {names[pick]}.")
    else:
        out.append("No plan B within reach: rest and look again after the next update.")
    return out


def pick(spot, level, hours, a, b, score, plan_b, until_b, names, **known):
    """Everything the call says about one level's first pick. a, b: indices of the window's hours."""
    lim = limits(spot, level, hours, a, b, **known)
    nums = {k: round(v, 2) if isinstance(v, float) else v for k, v in (lim or {}).items() if k != "face"}
    return {"marginal": score < MARGINAL, **nums, "lines": lines(spot["id"], score, until_b, names, lim, plan_b)}
