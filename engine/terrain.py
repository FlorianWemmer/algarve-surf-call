"""Land and rock facts per beach (data/geo/terrain.json). For information, not part of the score."""
import math

from geometry import lerp
from trip import read

BEACH = read("data/geo/terrain.json")["beaches"]
AT = (-1.3, 0, .6, 1.1, 1.6)          # sea levels above the mean, in metres, at which the backwash is known


def backwash(id, z):
    """How much of a wave comes back off the cliff, wall or steep sand, 0 to 1. z: sea level in metres above its mean."""
    return None if id not in BEACH or z is None else round(lerp(z, list(zip(AT, BEACH[id]["backwash"]["value"]))), 2)


def update_sand(survey, spots):
    """Blend the depths seen from space in December into the submerged sand of the 3D scene."""
    shallows, n, step = read("data/geo/shallows.json.gz")["beaches"], survey["n"], survey["cell_m"]

    def axis(bounds, origin, scale):
        first, last, count = bounds
        return [(origin + (i - (n - 1) / 2) * step / scale - first) * (count - 1) / (last - first) for i in range(n)]

    survey["unrocked"] = {}
    for key, grid in survey["beaches"].items():
        b, spot = shallows[key], spots[key]
        x = axis(b["lon"], spot["lon"], 111320 * math.cos(math.radians(spot["lat"])))
        y = axis(b["lat"], spot["lat"], 110960)
        cols, rows = b["lon"][2], b["lat"][2]
        rock, bit = bytearray(), b["rock"][0]                     # run lengths
        for length in b["rock"][1:]:
            rock.extend(bytes([bit]) * length)
            bit ^= 1
        clear = survey["unrocked"][key] = []
        for i, height in enumerate(grid):
            u, v = x[i % n], y[i // n]
            if not (-60 < height < 14 and 0 <= u < cols - 1 and 0 <= v < rows - 1):
                continue
            j = int(v) * cols + int(u)
            corners = (j, j + 1, j + cols, j + cols + 1)
            if any(rock[k] or b["depth_dm"][k] == -999 or not 0 < b["error_dm"][k] <= 6 for k in corners):
                continue
            a, c, d, e = (b["depth_dm"][k] for k in corners)
            u, v = u % 1, v % 1
            depth = (a * (1 - u) + c * u) * (1 - v) + (d * (1 - u) + e * u) * v
            if height > -40 and abs(depth + height) <= 6:         # close to the independent survey: surely sand
                clear.append(i)
            if height < -16:                                      # the survey keeps the intertidal zone and deep water, fading over a metre
                weight = max(0, min(1, (min(-height, depth) - 16) / 10, (60 - max(-height, depth)) / 10))
                grid[i] = round(height - weight * (depth + height))
