"""The rhythm of the surf at one beach and hour: how often main sets come, how many waves they have, how long the lulls
are, and what comes in between. Input is only what the model knows: height, peak period and direction of each wave train.

What we call a set
  main set wave   face of at least 85% of the main set face (`face` in engine/model.py)
  main set        two or more of them with at most two smaller waves between neighbours
  smaller wave    not in a set, but at least half the main set face and at least `ride` metres
Off the beach a wave's face goes with its height to the power 0.8 (Komar & Gaughan 1973, as in the model).

How it works
  1 heights       Forristall 1978: share of waves above x significant heights = exp(-2.263 x^2.126)
  2 memory        a big wave is followed by a big one because the swell is narrow-banded. Each train keeps its memory for
                  some periods; two trains of different period beat against each other (Longuet-Higgins 1984)
  3 sets          chance that a large wave has another one, two or three waves later (Kimura 1980, bivariate Rayleigh),
                  chained into sets
Three constants are tuned (SHORT, MEMORY, SEA), on half of the days at six buoys, and tested on other days and other buoys:
out/report.md. There the interval of sets scatters 18% round the measured one over three hours; chance alone gives 19%.
Averages only: which wave is the big one can not be known. Inside the broken water sets fade (measured at Duck); these numbers
are for the line-up, where the waves start to break.
"""
import cmath, math, random

BIG, GAP, HALF = 0.85, 3, 0.5     # definition above: share of the main set face, neighbours at most 3 waves apart, smallest share worth taking
SHORT = 1.10                      # tuned: a train's mean wave comes this much faster than its peak period says
MEMORY = 0.59                     # tuned: a train forgets this much per period (memory falls as exp(-0.59 n)). 0 would be one endless regular swell
SEA = 0.10                        # tuned: share of energy in short sea (6 s) that wave models do not list
RIDE = 0.6                        # metres of face from which a wave is worth taking, unless the caller knows better
_TURN = complex(-MEMORY, 2 * math.pi)       # per period of a train: turns once, forgets a little
WAIT, LULL = (.2, 2.15), (.17, .70, 2.2)    # 8 waits in 10, as multiples of the mean, and the middle one: 60-hour simulations; the buoys agree once cut-off waits are allowed for
STEADY, LONG, RARE = 7.0, 8.5, .12          # minutes between sets, and share of waves worth taking, that change the word (our choice)

A, B, TOP = 2.263, 2.126, 1.27    # Forristall; the main set face stands for 1.27 significant heights
# chance that a wave is large if one that resembles it by 0, .05, .1 ... .95, 1 is large (integral of the bivariate Rayleigh)
NEXT = (.0870, .0883, .0922, .0986, .1078, .1195, .1339, .1511, .1711, .1940, .2200, .2495, .2826, .3200, .3624, .4107, .4665, .5326, .6141, .7241, 1.0)


def _share(f):
    """Share of all waves with at least f times the main set face."""
    return math.exp(-A * (TOP * f ** 1.25) ** B)


def _face(share):
    """The other way round: face, as a multiple of the main set face, that this share of waves reaches."""
    return ((-math.log(share) / A) ** (1 / B) / TOP) ** 0.8


def _means():
    """Mean face of all waves above f, for f = 0, .01 ... 3."""
    out, n, s = [0.0] * 301, 0.0, 0.0
    for i in range(300, -1, -1):
        w = _share(i / 100) - _share((i + 1) / 100)
        n += w; s += w * (i + .5) / 100
        out[i] = s / n
    return out


LARGE, MEAN = _share(BIG), _means()


def _above(f):
    return MEAN[min(300, int(round(f * 100)))]


def _next(k):
    x = min(k, 1.0) * 20
    i = min(19, int(x))
    return NEXT[i] + (NEXT[i + 1] - NEXT[i]) * (x - i)


def _parts(trains):
    """[(share of energy, waves per second)] of the trains and the short sea, and the mean time between waves."""
    tr = [(t[0], t[1]) for t in trains if t[0] > 0.02 and t[1] >= 4.5]
    e = sum(h * h for h, _ in tr)
    if not e:
        return [], 0.0
    out = [((1 - SEA) * h * h / e, min(SHORT / t, .19)) for h, t in tr] + [(SEA, SHORT / 6)]
    return out, 1 / math.sqrt(sum(s * f * f for s, f in out))


def rhythm(trains, face, ride=RIDE):
    """trains: [(height, peak period, direction)] at the beach, from model.arriving(); face: main set face in metres; ride: smallest face worth taking.

    set_face m, set_every min and set_every_range (8 waits in 10, start to start), set_waves and set_waves_range,
    lull min (the usual one: half are shorter) and lull_range, biggest m (in an average hour), biggest_10 m (one hour in ten),
    small_face m, small_every s (None if nothing below the sets is worth taking), worth 0-1 (share of all waves worth taking),
    wave_every s, word: steady / clear sets / long lulls, or flat.
    """
    parts, t = _parts(trains)
    if not parts or face <= 0:
        return {"set_face": 0.0, "set_every": None, "set_every_range": None, "set_waves": None, "set_waves_range": None, "lull": None, "lull_range": None,
                "biggest": 0.0, "biggest_10": 0.0, "small_face": None, "small_every": None, "worth": 0.0, "wave_every": None, "word": "flat"}
    left, chain, steps = 1.0, 0.0, 0.0
    for lag in range(1, GAP + 1):                       # does another large wave follow, and after how many waves?
        q = left * _next(abs(sum(s * cmath.exp(_TURN * f * t * lag) for s, f in parts)))
        left -= q; chain += q; steps += lag * q
    every = t / (LARGE * chain * (1 - chain))           # seconds between the starts of sets
    waves = 1 + 1 / (1 - chain)
    lull = every - steps / chain * (waves - 1) * t      # mean time from the last wave of a set to the first of the next
    in_sets = LARGE * (1 - (1 - chain) ** 2)
    low = max(HALF, ride / face)
    worth = _share(low)
    small = worth - in_sets if low < BIG else 0.0
    n = 3600 / t
    top = _face(1 / (n * 1.781))                        # mean of the highest of n waves (1.781 = e to Euler's constant)
    ten = _face(-math.log(.9) / n)
    most = 2 + math.floor(math.log(.1) / math.log(chain))
    word = "steady" if every < STEADY * 60 and worth > .3 else "long lulls" if every > LONG * 60 or worth < RARE else "clear sets"
    return {"set_face": round(face, 2), "set_every": round(every / 60, 1), "set_every_range": [round(every / 60 * k, 1) for k in WAIT],
            "set_waves": round(waves, 1), "set_waves_range": [2, most],
            "lull": round(lull / 60 * LULL[1], 1), "lull_range": [round(lull / 60 * LULL[0], 1), round(lull / 60 * LULL[2], 1)],
            "biggest": round(face * top, 2), "biggest_10": round(face * ten, 2),
            "small_face": round(face * (worth * _above(low) - in_sets * _above(BIG)) / small, 2) if small > .01 else None,
            "small_every": round(t / small) if small > .01 else None,
            "worth": round(worth, 2), "wave_every": round(t, 1), "word": word}


def typical(trains, face, minutes=30, seed=1):
    """An EXAMPLE of what such surf looks like, for a picture: [(seconds, face in metres)], one per wave. Not a prediction of single waves.

    Every train is a turning arrow that slowly forgets where it was; their sum is long in a set and short in a lull.
    Same statistics as rhythm(). The same seed gives the same waves.
    """
    parts, t = _parts(trains)
    if not parts or face <= 0:
        return []
    rnd = random.Random(seed)
    new = lambda s: complex(rnd.gauss(0, 1), rnd.gauss(0, 1)) * math.sqrt(s / 2)
    arrows = [new(s) for s, _ in parts]
    keep = [cmath.exp(_TURN * f * t) for _, f in parts]
    out, now = [], rnd.random() * t
    while now < minutes * 60:
        size = max(1e-9, abs(sum(arrows)) ** 2)         # its size is exponential, so the share of waves above is exp(-size)
        out.append((round(now, 1), round(face * _face(math.exp(-min(size, 50))), 2)))
        arrows = [a * k + new(s * (1 - abs(k) ** 2)) for a, k, (s, _) in zip(arrows, keep, parts)]
        now += t * max(.6, rnd.gauss(1, .15))
    return out


def find_sets(waves, face):
    """[(first, last)]: places in the list of waves [(seconds, face)] where main sets start and end, by the definition above."""
    out, run = [], []
    for i, (_, f) in enumerate(waves):
        if f >= BIG * face:
            if run and i - run[-1] > GAP:
                if len(run) > 1:
                    out.append((run[0], run[-1]))
                run = []
            run.append(i)
    if len(run) > 1:
        out.append((run[0], run[-1]))
    return out
