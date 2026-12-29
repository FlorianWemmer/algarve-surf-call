"""Optional offline bake from repo root. python -m pip install Pillow==12.2.0
python research/lab/ortho.py web/land
python research/lab/ortho.py web/land --sharp

Ortofotos 25 cm Portugal Continental 2025, cropped, resampled, offshore masked,
WebP encoded. Fonte: Direção-Geral do Território (DGT), CC BY 4.0.
https://creativecommons.org/licenses/by/4.0/
https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d
Local mask from data/geo/terrain_heights.json.gz, wider coast mask from
data/geo/coastline.json, © OpenStreetMap contributors (ODbL 1.0).
See data/geo/LICENSE.md.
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

from PIL import Image, ImageDraw, ImageFilter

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


def url(spot, side=1600, pixels=1600):
    # Match engine/geometry.py. WMS 1.3.0 uses latitude first in EPSG:4326.
    lat, lon = spot["lat"], spot["lon"]
    x = side / 2 / (111320 * math.cos(math.radians(37.1)))
    y = side / 2 / 110960
    return ("https://geo.dgterritorio.gov.pt/wms/ortos2025?LAYERS=Ortos2025-RGB&STYLES=&FORMAT=image/jpeg"
            f"&CRS=EPSG:4326&WIDTH={pixels}&HEIGHT={pixels}&BBOX={lat-y},{lon-x},{lat+y},{lon+x}"
            "&VERSION=1.3.0&SERVICE=WMS&REQUEST=GetMap")


def get(spot, side=1600, pixels=1600):
    for attempt in range(3):
        time.sleep(.4 * 4**attempt)
        try:
            with urllib.request.urlopen(url(spot, side, pixels), timeout=30) as response:
                return response.read()
        except OSError:
            if attempt == 2:
                raise


def quarters(spot):
    """The same square at the full 25 cm, from four requests."""
    image = Image.new("RGB", (6400, 6400))
    for row in range(2):
        for col in range(2):
            part = {"lat": spot["lat"] + (400 - 800*row) / 110960,
                    "lon": spot["lon"] + (800*col - 400) / (111320 * math.cos(math.radians(37.1)))}
            with Image.open(io.BytesIO(get(part, 800, 3200)), formats=["JPEG"]) as frame:
                if frame.size != (3200, 3200):
                    raise ValueError("Expected 800 m square at 25 cm per pixel")
                image.paste(frame.convert("RGB"), (3200*col, 3200*row))
    return image


def bake(image, grid, key, size=1024, quality=78):
    cell = image.width // 80
    if image.convert("L").getextrema()[1] < 25:
        raise ValueError("Empty image")
    # Keep every potentially dry 20 m cell and a full cell of padding.
    # Grid rows run towards the north, image rows towards the south.
    for y in range(80):
        for x in range(80):
            if max(grid[81*(80-j)+i] for j in range(max(0,y-1), min(81,y+3))
                   for i in range(max(0,x-1), min(81,x+3))) < 0:
                image.paste((140,131,108), (cell*x,cell*y,cell*x+cell,cell*y+cell))
    buf = io.BytesIO()
    image = image.resize((size,size), Image.Resampling.LANCZOS)
    if key in OUTCROPS:
        mask = Image.new("L", (3200,3200), 255)
        draw = ImageDraw.Draw(mask)
        for path in OUTCROPS[key]:
            draw.polygon([(1600+2*e,1600-2*n) for e,n in path], fill=32)
        image.putalpha(mask.resize(image.size, Image.Resampling.BOX))
    image.save(buf, "WEBP", quality=quality, method=5)
    return buf.getvalue()


def whole(raw):
    with Image.open(io.BytesIO(raw), formats=["JPEG"]) as frame:
        if frame.size != (1600, 1600):
            raise ValueError("Expected 1600 m square at 1 m per pixel")
        return frame.convert("RGB")


def uplands(raw, spot, coast):
    """5 m regional colour, with the coast masked out before compression."""
    with Image.open(io.BytesIO(raw), formats=["JPEG"]) as frame:
        if frame.size != (2048, 2048):
            raise ValueError("Expected 5120 m square at 2.5 m per pixel")
        image = frame.convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
    # The main chain runs from the north of this area to its eastern edge.
    kx = 111320 * math.cos(math.radians(37.1))
    points = [(512+(lon-spot["lon"])*kx/5, 512+(spot["lat"]-lat)*110960/5) for lon,lat in coast]
    mask = Image.new("L", image.size)
    ImageDraw.Draw(mask).polygon(points + [(points[-1][0], points[0][1])], fill=255)
    mask = mask.filter(ImageFilter.MinFilter(5))
    hist = image.convert("L").histogram(mask)
    if sum(hist[25:245]) < image.width * image.height * .05:
        raise ValueError("Missing mainland data")
    image.putalpha(mask)
    buf = io.BytesIO()
    image.save(buf, "WEBP", quality=78, method=5)
    return buf.getvalue()


def main():
    parser = argparse.ArgumentParser(description="Bake one local colour texture per beach")
    parser.add_argument("output", type=Path)
    parser.add_argument("--uplands", action="store_true", help="Bake the wider 5.12 km regional tiles")
    parser.add_argument("--sharp", action="store_true", help="Bake the 4096 and 2048 pixel tiles that follow the first picture")
    args = parser.parse_args()
    out = args.output
    if args.uplands:
        out = out / "uplands"
        coast = max(json.loads(Path("data/geo/coastline.json").read_text(encoding="utf8"))["chains"], key=len)
    spots = json.loads(Path("engine/spots.json").read_text(encoding="utf8"))
    with gzip.open("data/geo/terrain_heights.json.gz", "rt", encoding="utf8") as f:
        survey = json.load(f)
    if survey["cell_m"] != 20 or survey["n"] != 81:
        raise ValueError("Unexpected survey extent")
    if args.sharp:
        out = out / "sharp"
        (out / "small").mkdir(parents=True, exist_ok=True)
        for spot in spots:
            key, image = spot["id"], quarters(spot)
            large = bake(image, survey["beaches"][key], key, 4096, 72)
            (out / (key + ".webp")).write_bytes(large)
            (out / "small" / (key + ".webp")).write_bytes(bake(image, survey["beaches"][key], key, 2048, 72))
            print(key, len(large))
        return
    tiles = {}
    for spot in spots:
        key = spot["id"]
        if args.uplands:
            tiles[key] = uplands(get(spot, 5120, 2048), spot, coast)
        else:
            tiles[key] = bake(whole(get(spot)), survey["beaches"][key], key)
        print(key, len(tiles[key]))
    out.mkdir(parents=True, exist_ok=True)
    for key, data in tiles.items():
        (out / (key + ".webp")).write_bytes(data)


if __name__ == "__main__":
    main()
