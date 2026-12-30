"""The gate before the page goes online: the fast self-tests, then the finished page in a real browser.

    python3 engine/page_gate.py          after `python3 surf.py update` (the checks read data/today.json and web/index.html)
    python3 engine/page_gate.py -j 4     four at a time (the page workflow does this on GitHub's four cores)

Exit 1 if anything fails, with the reason on top. The page workflow runs it between the update and the publishing,
so a page that would break never replaces the last good one: tonight's empty start page (22:24 to 22:42, two scripts
defining `track`) would have stayed offline; the page of 22:19 would have stayed up until the fix at 22:37.
Plain Python 3.9, no packages; the browser check needs node and Chrome (on GitHub's ubuntu-latest both are there)."""
import os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TESTS = [  # name, command, what it guards
    ("engine", [sys.executable, "engine/check_engine.py"], "about 40 self-tests of the engine"),
    ("golden", [sys.executable, "engine/golden.py"], "twelve stored days must not change by accident"),
    ("people", ["node", "engine/people_check.js"], "who goes where, same rules as recommend.py"),
    ("facts", ["node", "engine/facts_check.js"], "the forecast in words, all beaches, days and hours"),
    ("ocean", ["node", "engine/ocean_check.js"], "the 3D coast and waves"),
]
BROWSER = ("page", ["node", "engine/page_check.js"], "the start page in Chrome, every level: no script error, a beach, a score, the day")
CI = bool(os.environ.get("GITHUB_ACTIONS"))


def run(test, limit=240):
    name, cmd, _ = test
    t = time.time()
    try:
        p = subprocess.run(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=limit)
        code, out = p.returncode, p.stdout
    except subprocess.TimeoutExpired as e:
        o = e.stdout or ""
        code, out = 124, (o.decode("utf-8", "replace") if isinstance(o, bytes) else o) + f"\nstopped after {limit} s"
    except FileNotFoundError as e:
        code, out = 127, str(e)
    return name, code, out, time.time() - t


def reason(out):
    """The lines that say what went wrong, else the last ones."""
    lines = [x for x in out.strip().splitlines() if x.strip()]
    bad = [x for x in lines if x.lstrip().upper().startswith(("FAIL", "WRONG", "OFF ", "ERROR", "TRACEBACK", "ASSERTION")) or " FAIL" in x[:12]]
    return (bad or lines[-3:] or ["no output"])[:8]


def main():
    jobs = int(sys.argv[sys.argv.index("-j") + 1]) if "-j" in sys.argv else 2
    env_page = {"PAGE_CHECK_PARALLEL": str(jobs)}
    t0, results = time.time(), []
    with ThreadPoolExecutor(jobs) as pool:
        results += list(pool.map(run, TESTS))
    os.environ.update(env_page)
    results.append(run(BROWSER, limit=300))
    failed = [r for r in results if r[1]]
    for name, code, out, took in results:
        print(f"{'ok  ' if not code else 'FAIL'} {name:7} {took:5.1f} s   {dict((t[0], t[2]) for t in TESTS + [BROWSER])[name]}")
    for name, code, out, took in failed:
        print(f"\n--- {name} (exit {code}) ---")
        print("\n".join(out.strip().splitlines()[-25:]))
        if CI:
            print(f"::error title=Gate: {name}::" + " / ".join(reason(out)).replace("\n", " ")[:900])
    if CI and os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(("### Not published: " + ", ".join(r[0] for r in failed) + " failed. The last good page stays online.\n\n" if failed else "### Gate passed\n\n")
                    + "| check | result | seconds |\n|---|---|---|\n" + "".join(f"| {n} | {'ok' if not c else 'FAIL'} | {t:.0f} |\n" for n, c, _, t in results)
                    + "".join(f"\n**{n}**: " + "; ".join(reason(o)) + "\n" for n, c, o, _ in failed))
    print(f"\n{'all good' if not failed else 'NOT GOOD: ' + ', '.join(r[0] for r in failed)} in {time.time() - t0:.0f} s")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
