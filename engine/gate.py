"""What to check from the sand before paddling out at the first pick, and where to go when it fails. Text only, changes no score.

A check "fails" where the model's own score of the pick's hours drops under model.WASTED, everything else staying as forecast:
  size     sets under or over these faces
  surface  the wind score, said as the surface word and as the onshore wind that gives it
  closing  the share of sets that close out across the whole beach
In 76 days with webcam pictures this brought wasted first picks from 37 to 32%.
"""
import math

import model

MARGINAL = 5.0                      # below this score about half of the picks were wasted
STEP, STEPS = .04, 35               # the grid of model.works: 4% steps, a quarter to four times the forecast
DAYS = 3                            # today, tomorrow and the day after
CALM, CLOSING = .02, .05            # steps of the wind score and of the share of close-outs
SURFACE = [(.85, "clean"), (.7, "mostly clean"), (.45, "bumpy"), (.2, "messy"), (-1, "blown out")]


def surface(ws):
    return next(word for top, word in SURFACE if ws > top)


def onshore(spot, ws, gusty):
    """The wind (km/h) from the beach's most onshore side at which the wind score falls to ws. gusty: gusts as a multiple of the wind."""
    side = min(range(8), key=lambda k: spot["wind8"][k]) * 45
    return next((v for v in range(61) if model.wind_score(v, v * gusty, side, spot)[0] <= ws), None)


def limits(spot, level, hours, a, b, **known):
    """Where the pick's hours a to b (indices) stop being worth it: {"small", "big": m, "calm": wind score, "surface": its word, "wind": onshore km/h,
    "closing": share}, None for a limit that is never reached. None when the forecast itself does not pass."""
    fails = lambda **x: model.session(spot, level, hours, a, b, **x, **known) < model.WASTED
    if fails():
        return None
    rows = hours[a:b]
    mean = lambda f: sum(map(f, rows)) / len(rows)

    def edge(sign):
        """The last size that still passes, going outward from the forecast."""
        k = next((k for k in range(1, STEPS + 1) if fails(size=math.exp(sign * STEP * k))), None)
        return k and mean(lambda r: r["face"]) * math.exp(sign * STEP * (k - 1))

    out = {"small": edge(-1), "big": edge(1), "calm": None, "surface": None, "wind": None, "closing": None}
    calm = mean(lambda r: r["ws"])
    ws = next((k * CALM for k in range(math.floor(calm / CALM), -1, -1) if fails(surface=k * CALM)), None)
    if ws is not None and ws < calm:
        out |= {"surface": surface(ws), "calm": round(ws, 2), "wind": onshore(spot, ws, mean(lambda r: max(1, r["gust"] / max(1, r["wind"]))))}
    now = mean(lambda r: model.shape(spot, r, known.get("hold", 1.0) * r.get("held", 1.0)))
    shut = next((k * CLOSING for k in range(math.ceil(now / CLOSING), round(1 / CLOSING) + 1) if fails(closing=k * CLOSING)), 0)
    if shut > now:                                              # else already that bad in the forecast: the size limit says it
        out["closing"] = round(shut, 2)
    return out


def lines(score, until_b, names, lim, b):
    """The words for the call: marginal or not, the check from the sand, plan B. b: build.plan_b() or None."""
    out = [f"Marginal at {score:g}/10: go only if the check from the sand passes."] if score < MARGINAL else []
    if lim:
        size = " or ".join(f"{word} {lim[k]:.1f} m" for word, k in (("under", "small"), ("over", "big")) if lim[k])
        when = [f"sets are {size}"] if size else []
        if lim["surface"]:
            when.append(f"the surface is {lim['surface']}" + " or worse" * (lim["surface"] != SURFACE[-1][1]) + (f" (onshore wind {lim['wind']} km/h or more)" if lim["wind"] else ""))
        if lim["closing"]:
            when.append(f"{round(10 * lim['closing'])} in 10 sets or more close out")
        if when:
            out.append(f"Check from the sand: {'switch to ' + names[b['spot']] if b else 'leave it'} if {', or '.join(filter(None, (', '.join(when[:-1]), when[-1])))}.")
    return out + [f"Plan B: {names[b['spot']]} {b['from']:02d}:00 to {until_b}, {b['score']:g}/10." if b else "No plan B within reach: rest and look again after the next update."]


def pick(spot, level, hours, a, b, score, plan_b, until_b, names, **known):
    """Everything the call says about one level's first pick. a, b: indices of the window's hours."""
    lim = limits(spot, level, hours, a, b, **known)
    return {**{k: round(v, 2) if isinstance(v, float) else v for k, v in (lim or {}).items()}, "lines": lines(score, until_b, names, lim, plan_b)}
