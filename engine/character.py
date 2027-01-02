"""What the wave feels like, per beach and hour, in words people use.

lip     the chance that the set waves throw instead of crumbling. Size decides; tide, wind, period and slope did not help
power   face squared x period, as in the score
open    model.shape() in words
"""
import math

START, STEEP = -1.60, 2.82          # even odds at 1.8 m, fitted to judged pictures
POWERS, WALLS = ("gentle", "solid", "punchy", "heavy"), ("long walls", "short shoulders", "close-out")
POWER = (15, 30, 55)
WALL_AT_LOW = ("zavial-beach", "amado", "arrifana", "praia-da-rocha")       # one unbroken line at low tide from space on 26 Dec 2026


def throws(face):
    """The chance that the lip throws. face: our set-wave face in m, with its usual error priced in."""
    return 1 / (1 + math.exp(-START - STEEP * math.log(max(.2, face))))


def describe(spot, face, period, tide, closing=0.0):
    """tide: 0 at low to 1 at high. closing: model.shape()"""
    lip = "lip mostly soft" if face < 1.2 else "lip may throw" if face < 2 else "lip likely throws"
    power = POWERS[sum(face * face * period >= c for c in POWER)]
    open_ = WALLS[(closing >= .15) + (closing >= .6)] if spot.get("closes") else None
    wall = spot["id"] in WALL_AT_LOW and tide < .25 and face >= .8
    words = (power, lip, "may close out at low tide" if wall else open_)
    return {"throws": round(throws(face), 2), "power": power, "open_face": open_, "wall": wall, "phrase": ", ".join(filter(None, words)) if face >= .4 else None}
