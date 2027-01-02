"""The gate: every check side by side, and the finished page in Chrome.

    python3 engine/checks.py                  all, after `python3 surf.py update` or `rebuild`
    python3 engine/checks.py engine ocean     only these
    python3 engine/checks.py compile          also: do the heavy shaders compile (minutes; needs Playwright for node)

Exit 1 if one fails. GitHub runs it before it publishes, so a broken page never replaces the last good one."""
import os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor, wait
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIMIT = 480         # seconds for one check
CHECKS = {
    "engine": ([sys.executable, "engine/check_engine.py"], "the engine, and twelve stored days that must not change"),
    "people": ([sys.executable, "engine/people_check.py"], "who goes where, the same in Python and in the page"),
    "facts": (["node", "engine/facts_check.js"], "the forecast in words, all beaches, days and hours"),
    "ocean": (["node", "engine/ocean_check.js"], "the 3D coast, waves and surfers"),
    "page": (["node", "engine/page_check.js"], "the start page in Chrome, every level"),
}
ON_DEMAND = {"compile": (["node", "research/lab/gpu/compile_check.js"], "the heavy shaders compile in time")}


def run(name):
    start = time.time()
    try:
        done = subprocess.run({**CHECKS, **ON_DEMAND}[name][0], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=LIMIT)
        code, out = done.returncode, done.stdout
    except subprocess.TimeoutExpired as e:
        code, out = 1, (e.stdout or b"") + f"\nstopped after {LIMIT} s".encode()
    except OSError as e:
        code, out = 1, str(e).encode()
    print(f"{'FAIL' if code else 'ok  '} {name:8}{time.time() - start:6.1f} s", flush=True)
    return name, code, out.decode("utf-8", "replace").strip()


def main(names):
    unknown = [n for n in names if n not in CHECKS and n not in ON_DEMAND]
    if unknown:
        sys.exit(f"no such check: {', '.join(unknown)}. There are {', '.join([*CHECKS, *ON_DEMAND])}")
    if not (ROOT / "data/today.json").exists():
        sys.exit("nothing to check yet: python3 surf.py rebuild")
    names = names or list(CHECKS)
    with ThreadPoolExecutor() as pool:
        jobs = {n: pool.submit(run, n) for n in names if n != "page"}
        if "page" in names:             # Chrome draws on all cores: only the ocean check, which needs one, runs beside it
            wait([job for n, job in jobs.items() if n != "ocean"])
            jobs["page"] = pool.submit(run, "page")
        results = [job.result() for job in jobs.values()]
    failed = [(name, out) for name, code, out in results if code]
    for name, out in failed:
        lines = [x for x in out.splitlines() if x.strip() and not x.startswith("ok ")]
        print(f"\n--- {name}: {({**CHECKS, **ON_DEMAND})[name][1]}", *lines[-60:], sep="\n")
        if os.environ.get("GITHUB_ACTIONS"):
            why = [x for x in lines if "FAIL" in x or "Error" in x] or lines[-3:]
            print(f"::error title=Not published, {name} failed::{' / '.join(why)[:900]}")
    print(f"\nNOT GOOD: {', '.join(name for name, _ in failed)}" if failed else "\nall good")
    sys.exit(bool(failed))


if __name__ == "__main__":
    main(sys.argv[1:])
