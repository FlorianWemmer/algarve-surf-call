"""The rhythm of the surf: how often main sets come, how many waves they have, and what comes in between. Tested on buoys.

  main set wave   at least 85% of the main set face
  main set        two or more of them with at most two smaller waves between neighbours
  smaller wave    not in a set, but at least half the main set face and at least `ride` metres

Heights follow Forristall 1978. A big wave is followed by a big one because the swell is narrow-banded: each train keeps its memory for some
periods, and two trains beat against each other (Longuet-Higgins 1984, Kimura 1980).
"""
import cmath, math

BIG, GAP, HALF = 0.85, 3, 0.5     # the definitions above
SHORT = 1.10                      # tuned on buoys: a train's mean wave comes this much faster than its peak period says
MEMORY = 0.59                     # tuned: a train forgets this much per period
SEA = 0.10                        # tuned: share of energy in short sea (6 s) that wave models do not list
TURN = complex(-MEMORY, 2 * math.pi)
WAIT = (.2, 2.15)                 # 8 waits in 10, as multiples of the mean
STEADY, LONG, RARE = 7.0, 8.5, .12          # minutes between sets, and share of waves worth taking, that change the word
A, B, TOP = 2.263, 2.126, 1.27    # Forristall; the main set face stands for 1.27 significant heights
# chance that a wave is large if one that resembles it by 0, .05 ... 1 is large (integral of the bivariate Rayleigh)
NEXT = (.0870, .0883, .0922, .0986, .1078, .1195, .1339, .1511, .1711, .1940, .2200, .2495, .2826, .3200, .3624, .4107, .4665, .5326, .6141, .7241, 1.0)
FLAT = dict.fromkeys(("set_every", "set_every_range", "set_waves", "biggest", "small_face", "small_every", "wave_every")) | {"worth": 0.0, "word": "flat"}


def share(f):
    """Share of all waves with at least f times the main set face."""
    return math.exp(-A * (TOP * f ** 1.25) ** B)


def _means():
    """Mean face of all waves above f, for f = 0, .01 ... 3."""
    out, n, s = [0.0] * 301, 0.0, 0.0
    for i in range(300, -1, -1):
        w = share(i / 100) - share((i + 1) / 100)
        n += w
        s += w * (i + .5) / 100
        out[i] = s / n
    return out


LARGE, MEAN = share(BIG), _means()


def _next(k):
    x = min(k, 1.0) * 20
    i = min(19, int(x))
    return NEXT[i] + (NEXT[i + 1] - NEXT[i]) * (x - i)


def rhythm(trains, face, ride=0.6):
    """trains: [(height, peak period, direction)] at the beach; face: main set face in m; ride: smallest face worth taking.

    set_every min and set_every_range, set_waves, biggest m in an hour, small_face m and small_every s (None if nothing below the sets is worth
    taking), worth: share of all waves worth taking, wave_every s, word: steady / clear sets / long lulls / flat.
    """
    trains = [(h, t) for h, t, _ in trains if h > 0.02 and t >= 4.5]
    e = sum(h * h for h, _ in trains)
    if not e or face <= 0:
        return FLAT
    parts = [((1 - SEA) * h * h / e, min(SHORT / t, .19)) for h, t in trains] + [(SEA, SHORT / 6)]      # share of energy, waves per second
    t = 1 / math.sqrt(sum(s * f * f for s, f in parts))
    left, chain = 1.0, 0.0
    for lag in range(1, GAP + 1):                       # does another large wave follow within so many waves?
        q = left * _next(abs(sum(s * cmath.exp(TURN * f * t * lag) for s, f in parts)))
        left -= q
        chain += q
    every = t / (LARGE * chain * (1 - chain)) / 60
    in_sets = LARGE * (1 - (1 - chain) ** 2)
    low = max(HALF, ride / face)
    worth = share(low)
    small = worth - in_sets if low < BIG else 0.0
    above = lambda f: MEAN[min(300, int(round(f * 100)))]
    highest = ((-math.log(1 / (3600 / t * 1.781)) / A) ** (1 / B) / TOP) ** 0.8      # mean of the highest wave in an hour (1.781 = e to Euler's constant)
    return {"set_every": round(every, 1), "set_every_range": [round(every * k, 1) for k in WAIT], "set_waves": round(1 + 1 / (1 - chain), 1), "biggest": round(face * highest, 2),
            "small_face": round(face * (worth * above(low) - in_sets * above(BIG)) / small, 2) if small > .01 else None,
            "small_every": round(t / small) if small > .01 else None, "worth": round(worth, 2), "wave_every": round(t, 1),
            "word": "steady" if every < STEADY and worth > .3 else "long lulls" if every > LONG or worth < RARE else "clear sets"}
