"""Which sun lit each aerial photo in web/land? Fits `photoSun` in web/ocean.js.

The DGT orthophotos of 2025 were flown between March and July, at different hours on the west and the
south coast. Their pixels hold the shading of that hour: a slope that faced the sun is brighter than the
same scrub on a slope that faced away. The 3D scene lights the land again with the sun of the hour shown,
so it divides that old shading out first.

For each beach this takes the 20 m survey (from the built page) and the photo, and looks for the sun
(azimuth, elevation) and the share of sky light A for which log(photo) - log(A + max(0, n.sun)) varies
least over the land, that is, for which the brightness left over depends least on the slope.
Elevations are held to 35-70 degrees, the range of an afternoon flight in those months; lower and higher
fits explain the same within a percent.

Slopes that only the sky lit are also bluer: blue/red is 0.07 to 0.23 higher on the 20 % of cells that faced
away than on the 20 % that faced the sun. Fitted channel by channel, the sky's light against the sun's is
red 0.26-0.80, green 1, blue 1.3-6.6 (median 0.57 : 1 : 1.95), noisy because north slopes also grow
greener scrub. The shader takes the mildest, Arrifana's 0.72 : 1 : 1.35, which removes 60 % of that blue
on average and overshoots nowhere by more than 0.02. `--colour` prints the check.

    python3 research/lab/photo_sun.py        # after python3 surf.py rebuild
"""
import json
import math
import pathlib
import re
import sys

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]


def survey():
    page = (ROOT / "web/index.html").read_text(encoding="utf-8")
    detail = json.loads(re.search(r'<script id="survey" type="application/json">(.*?)</script>', page, re.S).group(1).replace("<\\/", "</"))
    grid = json.loads(re.search(r"const survey = (\{.*?\});", page).group(1))
    return detail["beaches"], grid["n"], grid["cell_m"]


def cells(spot, heights, n, step):
    photo = Image.open(ROOT / f"web/land/{spot}.webp").convert("RGBA").resize((8*n, 8*n), Image.BOX)
    a = np.asarray(photo).astype(float)/255
    # Row 0 of the photo is its north edge, row 0 of the survey its south edge.
    lum = (.3*a[..., 0]+.59*a[..., 1]+.11*a[..., 2]).reshape(n, 8, n, 8).mean((1, 3))[::-1]
    sea = a[..., 3].reshape(n, 8, n, 8).mean((1, 3))[::-1]
    h = np.array([v if v is not None else -999 for v in heights], float).reshape(n, n)*.1
    east, north = np.zeros((n, n)), np.zeros((n, n))
    east[:, 1:-1] = (h[:, 2:]-h[:, :-2])/(2*step)
    north[1:-1, :] = (h[2:, :]-h[:-2, :])/(2*step)
    normal = np.stack([-east, -north, np.ones_like(h)], -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    up = normal[..., 2]
    # Land above the beach, neither flat nor a wall that the aircraft saw edge on.
    keep = (h > 8) & (sea > .98) & (up > .5) & (up < .995) & (lum > .03)
    keep[0, :] = keep[-1, :] = keep[:, 0] = keep[:, -1] = False
    return normal[keep], np.log(lum[keep])


def fit(normal, log_lum):
    best = (np.var(log_lum), 180, 60, 9.)
    for elevation in range(35, 75, 5):
        for azimuth in range(0, 360, 10):
            e, z = math.radians(elevation), math.radians(azimuth)
            sun = np.array([math.sin(z)*math.cos(e), math.cos(z)*math.cos(e), math.sin(e)])
            lit = np.clip(normal @ sun, 0, None)
            for sky in (.15, .25, .4, .6, .9, 1.3, 2.):
                spread = np.var(log_lum-np.log(sky+lit))
                if spread < best[0]:
                    best = (spread, azimuth, elevation, sky)
    return best


SKY = np.array([.72, 1., 1.35])/(.3*.72+.59+.11*1.35)  # as in web/ocean.js, luminance 1


def colour_check(beaches, n, step):
    table = json.loads(re.search(r"const photoSun=(\{.*?\});", (ROOT/"web/ocean.js").read_text()).group(1))
    for spot, (azimuth, elevation, sky) in table.items():
        photo = Image.open(ROOT / f"web/land/{spot}.webp").convert("RGBA").resize((8*n, 8*n), Image.BOX)
        a = np.asarray(photo).astype(float)/255
        rgb = a[..., :3].reshape(n, 8, n, 8, 3).mean((1, 3))[::-1]
        sea = a[..., 3].reshape(n, 8, n, 8).mean((1, 3))[::-1]
        h = np.array([v if v is not None else -999 for v in beaches[spot]], float).reshape(n, n)*.1
        east, north = np.zeros((n, n)), np.zeros((n, n))
        east[:, 1:-1] = (h[:, 2:]-h[:, :-2])/(2*step)
        north[1:-1, :] = (h[2:, :]-h[:-2, :])/(2*step)
        normal = np.stack([-east, -north, np.ones_like(h)], -1)
        normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
        e, z = math.radians(elevation), math.radians(azimuth)
        sun = np.array([math.sin(z)*math.cos(e), math.cos(z)*math.cos(e), math.sin(e)])
        lit = np.clip(normal @ sun, 0, None)[..., None]
        keep = (h > 8) & (sea > .98) & (normal[..., 2] > .5) & (normal[..., 2] < .995)
        away = keep & (lit[..., 0] < np.percentile(lit[keep], 20))
        toward = keep & (lit[..., 0] > np.percentile(lit[keep], 80))

        def bluer(image):
            b, t = image[away].mean(0), image[toward].mean(0)
            return b[2]/b[0]-t[2]/t[0]
        grey = np.clip((sky+lit)/(sky+sun[2]), .62, 1.6)
        coloured = np.clip((sky*SKY+lit)/(sky*SKY+sun[2]), .62, 1.6)
        print(f"{spot:18s} blue/red away minus toward: photo {bluer(rgb):+.3f}, grey {bluer(rgb/grey):+.3f}, coloured {bluer(rgb/coloured):+.3f}")


if __name__ == "__main__":
    beaches, n, step = survey()
    if "--colour" in sys.argv:
        colour_check(beaches, n, step)
        sys.exit()
    table = {}
    for spot, heights in beaches.items():
        if not (ROOT / f"web/land/{spot}.webp").exists():
            continue
        normal, log_lum = cells(spot, heights, n, step)
        if len(log_lum) < 100:
            continue
        spread, azimuth, elevation, sky = fit(normal, log_lum)
        gain = 1-spread/np.var(log_lum)
        print(f"{spot:18s} sun {azimuth:3d} deg, {elevation:2d} up, sky {sky:4.2f}: {100*gain:3.0f}% less spread over {len(log_lum)} cells")
        # Below 8 % the slope explains too little to be worth a correction.
        if gain >= .08:
            table[spot] = [azimuth, elevation, sky]
    print("const photoSun=" + json.dumps(table, separators=(",", ":")) + ";")
