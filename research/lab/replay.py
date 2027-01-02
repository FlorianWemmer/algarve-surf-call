"""Build the page of a stored run in memory, for wgsl.py."""
import gzip
import json
import os
from datetime import datetime
from pathlib import Path
import sys
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "engine"))
os.environ["SURF_DEFAULT_TASTE"] = "1"
import build, journal


def archived_page():
    """web/index.html as text. Of all files only web/survey.json is written, which is the same for every run."""
    with gzip.open(ROOT / "data/runs/2026-12-28T2216.json.gz") as file:
        raw = json.load(file)
    texts, write = {}, Path.write_text

    def keep(path, text, **how):
        texts[path.name] = text
        if path.name == "survey.json":
            write(path, text, **how)

    with patch.object(journal, "record", return_value={}), patch.object(Path, "write_text", keep):
        build.main(datetime(2026, 12, 28, 22, 16), raw=raw)
    return texts["index.html"]
