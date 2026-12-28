"""Tables for other choices, to see whether the skill depends on them. Writes out/var_<name>.json."""
import sys; sys.path.insert(0, "out")
from build import *
V = {"gauss": {}, "goda": dict(goda=SMAX), "smax10": dict(goda=[(14, 10)]), "smax75": dict(goda=[(14, 75)]), "nolast": dict(last=False), "wide30": dict(spread=[(14, 30)])}
for k, a in V.items(): write(ensemble(**a), f"var_{k}.json")
for k in ("raw", "smooth0", "smooth1", "base", "smooth2", "smooth3", "smooth5", "depth5", "depth10"): write(table(load(k)), f"var_{k}.json")
for k in ("raw4", "raw", "smooth0", "base", "smooth3"):
    t = table(load(k)); print(k, "Arrifana/Monte Clerigo breakers, 300 deg, 11/13/14 s", [round(float(np.interp(T, PEAKS, t["arrifana"][30]) / np.interp(T, PEAKS, t["monte-clerigo"][30])) ** .8, 2) for T in (11, 13, 14)])
