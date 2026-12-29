"""Build an archived page in memory and run Chrome offline with a local Three.js module."""
import gzip
import json
import os
from datetime import datetime
from pathlib import Path
import sys
from unittest.mock import patch

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "engine"))
os.environ["SURF_DEFAULT_TASTE"] = "1"
import build, journal


def archived_page():
    with gzip.open(ROOT / "data/runs/2026-12-28T2216.json.gz") as file:
        raw = json.load(file)
    with patch.object(journal, "record", return_value={}), patch.object(Path, "write_text") as output:
        build.main(datetime(2026, 12, 28, 22, 16), raw=raw)
    html = next(call.args[0] for call in output.call_args_list if "function oceanScene" in call.args[0])
    return html


def replay(three, html, check):
    origin = "http://localhost/"

    def serve(route):
        url = route.request.url
        if url == origin:
            route.fulfill(body=html, content_type="text/html; charset=utf-8")
        elif url.endswith("/three.module.min.js"):
            route.fulfill(path=three, content_type="application/javascript", headers={"Access-Control-Allow-Origin": "*"})
        elif url.startswith(origin) and url.endswith(("algarve.jpg", "terrain.png", ".webp")):
            route.fulfill(path=ROOT / "web" / url[len(origin):])
        else:
            route.fulfill(status=204)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 780, "height": 520}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", errors.append)
        page.route("**/*", serve)
        # The scene loads on demand. Open a beach full screen.
        page.add_init_script("localStorage.setItem('surf-level','expert')")
        page.goto(origin + "#/arrifana")
        page.click("[data-full]")
        page.wait_for_selector("#scene.full #ocean:not([hidden])")
        check(page)
        browser.close()
        if errors:
            raise RuntimeError(errors)
