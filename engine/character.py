"""What the wave feels like, per beach and hour, in words people use.

lip     The chance that the set waves throw (pitch or barrel) instead of crumbling or breaking softly. It depends on size and nothing else:
        tide, wind, period, slope and what guides call the beach were all tried on 91 beach-days judged from photos, and none of them made it
        better, not even with the size read off the photo itself (python3 engine/character_check.py).
power   face squared x period, in words. The same number the score uses; the words are ours.
open    model.shape() in words.
Peel speed and how hard the take-off is are not here: we have nothing to check them against.
"""
import math

START, STEEP = -1.60, 2.82          # chance = s(START + STEEP x ln(face in m)): even odds at 1.8 m. Fitted by character_check.py
POWERS, WALLS = ("gentle", "solid", "punchy", "heavy"), ("long walls", "short shoulders", "close-out")
POWER = (15, 30, 55)                # waist to chest high is 15 to 20, head high about 40 (AGENTS.md)
# Beach-days with a judged lip, photos and dated texts.
SEEN = {"zavial-beach": 21, "beliche": 19, "tonel": 17, "cordoama": 14, "cabanas-velhas": 10, "porto-de-mos": 7, "barranco": 6, "ingrina": 6, "mareta": 5, "burgau": 4,
        "castelejo": 4, "praia-da-rocha": 4, "zavial-point": 3, "meia-praia": 3, "luz-beach": 2, "arrifana": 2, "bordeira": 2, "martinhal": 2, "vau": 2, "amado": 1, "vale-figueira": 1}
WALL_AT_LOW = ("zavial-beach", "amado", "arrifana", "praia-da-rocha")       # one unbroken line at low tide from space on 26 Dec 2026. Look again after the next storm


def throws(face):
    """The chance that the lip throws. face: our set-wave face in m, with its usual error priced in."""
    return 1 / (1 + math.exp(-START - STEEP * math.log(max(.2, face))))


def lip_word(face):
    """Firm only from 2 m: there it threw on 19 of 19 judged days. Below that nobody can tell: trained without the oldest texts the rule
    was right on 18 of 35 later days, no better than always saying soft, and 17 of 27 dated texts under 1.2 m say it threw.
    On 35 videos nobody had used (research/tests): soft on 7 of 7 days under 1.2 m, thrown on 11 of 12 from 2 m, 6 of 16 in between."""
    return "lip mostly soft" if face < 1.2 else "lip may throw" if face < 2 else "lip likely throws"


def describe(spot, face, period, tide, closing=0.0):
    """face in m, tide = 0 at low to 1 at high (model.tide_state), closing = model.shape()"""
    open_ = None if not spot.get("closes") else "long walls" if closing < .15 else "short shoulders" if closing < .6 else "close-out"
    out = {"throws": round(throws(face), 2), "lip": lip_word(face), "power": POWERS[sum(face * face * period >= c for c in POWER)],
           "open_face": open_, "wall": spot["id"] in WALL_AT_LOW and tide < .25 and face >= .8, "known": SEEN.get(spot["id"], 0), "phrase": None}
    if face >= .4:
        out["phrase"] = ", ".join(x for x in (out["power"], out["lip"], "may close out at low tide" if out["wall"] else open_) if x)
    return out
