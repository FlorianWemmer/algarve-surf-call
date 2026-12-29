"""Optional offline bake from repo root. python -m pip install Pillow==12.2.0
python research/lab/ortho.py web/land

Ortofotos 25 cm Portugal Continental 2025, cropped, resampled, offshore masked,
WebP encoded. Fonte: Direção-Geral do Território (DGT), CC BY 4.0.
https://creativecommons.org/licenses/by/4.0/
https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d
Mask derived from data/geo/terrain_heights.json.gz, see data/geo/LICENSE.md.
Never needed at runtime or in CI.
"""
import argparse
import gzip
import io
import json
import math
import time
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw

# 2025 DGT 25 cm orthos traced in metres east/north of each marker.
# Also visible in 2023 imagery and co-located with rock cells in
# shallows.json.gz. The alpha mask changes colour only, never elevation.
OUTCROPS = {
    "amado": [[(124,297), (129,298), (134,300), (140,296), (143,291),
               (142,282), (138,273), (132,272), (128,277), (130,279),
               (126,280), (124,287), (125,290)],
              [(149,302), (151,300), (150,294), (148,294)]],
    "ingrina": [[(38,41), (53,49), (61,44), (67,40), (80,35), (84,27),
                 (81,12), (76,5), (71,-3), (68,-18), (61,-14), (63,-2),
                 (56,-6), (52,-6), (60,13), (54,17), (45,18), (39,16)]],
}


def url(spot):
    # Match engine/geometry.py. WMS 1.3.0 uses latitude first in EPSG:4326.
    lat, lon = spot["lat"], spot["lon"]
    x = 800 / (111320 * math.cos(math.radians(37.1)))
    y = 800 / 110960
    return ("https://geo.dgterritorio.gov.pt/wms/ortos2025?LAYERS=Ortos2025-RGB&STYLES=&FORMAT=image/jpeg"
            f"&CRS=EPSG:4326&WIDTH=1600&HEIGHT=1600&BBOX={lat-y},{lon-x},{lat+y},{lon+x}"
            "&VERSION=1.3.0&SERVICE=WMS&REQUEST=GetMap")


def get(spot):
    for attempt in range(3):
        time.sleep(.4 * 4**attempt)
        try:
            with urllib.request.urlopen(url(spot), timeout=30) as response:
                return response.read()
        except OSError:
            if attempt == 2:
                raise


def bake(raw, grid, key):
    with Image.open(io.BytesIO(raw), formats=["JPEG"]) as frame:
        if frame.size != (1600, 1600):
            raise ValueError("Expected 1600 m square at 1 m per pixel")
        image = frame.convert("RGB")
    if image.convert("L").getextrema()[1] < 25:
        raise ValueError("Empty image")
    # Keep every potentially dry 20 m cell and a full cell of padding.
    # Grid rows run towards the north, image rows towards the south.
    for y in range(80):
        for x in range(80):
            if max(grid[81*(80-j)+i] for j in range(max(0,y-1), min(81,y+3))
                   for i in range(max(0,x-1), min(81,x+3))) < 0:
                image.paste((140,131,108), (20*x,20*y,20*x+20,20*y+20))
    buf = io.BytesIO()
    image = image.resize((1024,1024), Image.Resampling.LANCZOS)
    if key in OUTCROPS:
        mask = Image.new("L", (3200,3200), 255)
        draw = ImageDraw.Draw(mask)
        for path in OUTCROPS[key]:
            draw.polygon([(1600+2*e,1600-2*n) for e,n in path], fill=32)
        image.putalpha(mask.resize(image.size, Image.Resampling.BOX))
    image.save(buf, "WEBP", quality=78, method=5)
    return buf.getvalue()


def main():
    parser = argparse.ArgumentParser(description="Bake one local colour texture per beach")
    parser.add_argument("output", type=Path)
    out = parser.parse_args().output
    spots = json.loads(Path("engine/spots.json").read_text(encoding="utf8"))
    with gzip.open("data/geo/terrain_heights.json.gz", "rt", encoding="utf8") as f:
        survey = json.load(f)
    if survey["cell_m"] != 20 or survey["n"] != 81:
        raise ValueError("Unexpected survey extent")
    tiles = {}
    for spot in spots:
        key = spot["id"]
        tiles[key] = bake(get(spot), survey["beaches"][key], key)
        print(key, len(tiles[key]))
    out.mkdir(parents=True, exist_ok=True)
    for key, data in tiles.items():
        (out / (key + ".webp")).write_bytes(data)


if __name__ == "__main__":
    main()
