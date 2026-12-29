"""Bake optional close village views from DGT's 2025 25 cm RGB orthos.

Fonte: Direção-Geral do Território (DGT), CC BY 4.0. Attribution, licence
and WMS details in ortho.py. Reuses the same marker projection.
Run from the repo root: python research/lab/towns.py web/land/towns
"""
import argparse
import io
import json
import math
from pathlib import Path

from PIL import Image

from ortho import get

# Metres east and north from the shared village origin used by village().
AREAS = Path(__file__).resolve().parents[2] / "data/geo/coast-osm.json"
CENTRES = {k: v["crop"] for k, v in json.loads(AREAS.read_text(encoding="utf8")).items() if "crop" in v}


def main():
    parser = argparse.ArgumentParser(description="Bake 512 m village crops at 50 cm per pixel")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    spots = {s["id"]: s for s in json.loads(Path("engine/spots.json").read_text(encoding="utf8"))}
    for key, (east, north) in CENTRES.items():
        spot = spots[key]
        centre = {"lat": spot["lat"] + north/110960,
                  "lon": spot["lon"] + east/(111320*math.cos(math.radians(37.1)))}
        with Image.open(io.BytesIO(get(centre, 512, 2048)), formats=["JPEG"]) as image:
            if image.size != (2048, 2048) or image.convert("L").getextrema()[1] < 25:
                raise ValueError(f"Unexpected DGT tile at {key}")
            photo = image.convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
            photo.save(args.output / f"{key}.webp", quality=81, method=5)


if __name__ == "__main__":
    main()
