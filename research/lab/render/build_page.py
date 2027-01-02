"""Build web/index.html of a checkout the same way on every machine, for the render kit.

    python3 research/lab/render/build_page.py [CHECKOUT]       (default: the checkout this file is in)

It is `python3 surf.py rebuild`, with three things held still so that two machines build the same page:
- the forecast: data/raw/latest.json is seeded from a forecast pull that is in git (data/runs/<RUN>.json.gz,
  env RUN, default 2026-12-29T1250, which is the latest.json the renders of 31 Dec 2026 were made from).
  RUN=keep leaves an existing data/raw/latest.json alone (a fresh clone has none: it would fetch a new one).
- the build clock: trip.now() returns NOW (Portuguese time, env NOW, default 2026-12-31T12:00). The page holds the
  wave character, set rhythm and crowd only for the week after NOW, and the learned corrections depend on its date.
  NOW=real uses the computer's clock, as surf.py does.
- the official sea warnings: data/raw/warnings.json is left out (WARNINGS=keep uses it).
Afterwards the files the build writes into shared/ (README.md, the day logs) are put back, as after
`git checkout -q shared/README.md`. Nothing is fetched and nothing is pushed.
"""
import gzip, os, runpy, shutil, subprocess, sys
from datetime import datetime
from pathlib import Path

KIT_ROOT = Path(__file__).resolve().parents[3]


def dirty(checkout):
    """Changed and new files under shared/: {path: untracked}."""
    out = subprocess.run(["git", "-C", str(checkout), "status", "--porcelain", "-uall", "--", "shared"],
                         capture_output=True, text=True, check=True).stdout
    return {line[3:].strip('"'): line.startswith("??") for line in out.splitlines() if line[3:]}


def main(checkout):
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import forecast_cache
    forecast_cache.first()
    checkout = Path(checkout).resolve()
    run, now = os.environ.get("RUN", "2026-12-29T1250"), os.environ.get("NOW", "2026-12-31T12:00")
    import page_cache
    page = page_cache.Page(checkout, run, now)
    if page.put():
        print(f"built {checkout / 'web/index.html'} from a page that differs only in its 3D files, forecast {run}, clock {now}", file=sys.stderr)
        return
    page.watch()
    latest = checkout / "data/raw/latest.json"
    if run != "keep" or not latest.exists():
        stamp = "2026-12-29T1250" if run == "keep" else run
        # The pull from the checkout itself, or from the kit's own checkout (older commits do not have every pull).
        source = next((p for p in (checkout / f"data/runs/{stamp}.json.gz", KIT_ROOT / f"data/runs/{stamp}.json.gz") if p.exists()), None)
        if source is None:
            raise SystemExit(f"build_page: no data/runs/{stamp}.json.gz in {checkout} or {KIT_ROOT}")
        latest.parent.mkdir(parents=True, exist_ok=True)
        with gzip.open(source, "rb") as f, open(latest, "wb") as g:
            shutil.copyfileobj(f, g)
    sys.path.insert(0, str(checkout / "engine"))
    os.chdir(checkout)
    import model, session, trip
    forecast_cache.install(model)
    if os.environ.get("WARNINGS") != "keep":
        # Official sea warnings (data/raw/warnings.json, fetched by `surf.py update`) are not in git either: without them
        # every machine builds the same page. WARNINGS=keep uses the file.
        session.WARN = checkout / "data/raw/no-warnings-for-renders.json"
    if now != "real":
        fixed = datetime.fromisoformat(now)
        trip.now = lambda: fixed
    before = dirty(checkout)
    sys.argv = [str(checkout / "surf.py"), "rebuild"]
    try:
        runpy.run_path(str(checkout / "surf.py"), run_name="__main__")
    finally:
        # The build writes the readable log into shared/; a render build keeps the commit as it is. Only what this
        # build changed goes back: files that were already changed or new before it are left alone (sightings!).
        for path, untracked in dirty(checkout).items():
            if path in before:
                continue
            if untracked:
                (checkout / path).unlink(missing_ok=True)
            else:
                subprocess.run(["git", "-C", str(checkout), "checkout", "-q", "--", path], check=False)
    html = checkout / "web/index.html"
    if not html.exists():
        raise SystemExit("build_page: web/index.html was not written")
    page.keep(run)
    print(f"built {html} ({html.stat().st_size // 1024} KB), forecast {run}, clock {now}", file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else KIT_ROOT)
