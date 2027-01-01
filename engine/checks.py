"""All checks before a round, side by side:

    python3 engine/checks.py                                    everything
    python3 engine/checks.py --only ocean_check,compile_check   after a translation of the shaders
    python3 engine/checks.py -j 4                               as if this computer had four cores

One line per check with its time. Exit 1 if one fails, stops, takes too long, is not there, or ends without the line it ends with when all is
well; then its whole output follows. Every check can also be run alone, with the command in CHECKS. Nothing is remembered from one run to the
next. compile_check needs Chrome and Playwright for node (NODE_PATH); on Linux it adds its results to research/lab/gpu/compile_times.jsonl.
The gate before the page goes online is engine/page_gate.py."""
import argparse, os, signal, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable
CHECKS = {      # the longest first: command, what its output must hold when all is well, files it needs, seconds it may take
    "compile_check": (["node", "research/lab/gpu/compile_check.js"], "heavy programs compile within", ["web/gpu/shaders.json"], 900),
    "check_engine": ([PY, "engine/check_engine.py"], "\nall good", ["data/raw/latest.json", "data/today.json"], 300),      # without the last pull it would leave out the whole page
    "facts_check": (["node", "engine/facts_check.js"], "ok  ", ["data/today.json"], 300),
    "ocean_check": (["node", "engine/ocean_check.js"], "Ocean checks passed", [], 300),
    "golden": ([PY, "engine/golden.py"], "0 of 1248 values moved", [], 300),
    "people_check": (["node", "engine/people_check.js"], "ok   all", [], 300),
}


def stop(p):
    """The check and what it started. First politely: Playwright then closes its Chrome."""
    for sign in (signal.SIGTERM, signal.SIGKILL):
        try:
            os.killpg(p.pid, sign)
            p.wait(5)
        except (ProcessLookupError, PermissionError, subprocess.TimeoutExpired):
            pass


def run(name, jobs, more=()):
    """(name, None or what is wrong, output, seconds)"""
    cmd, last, needs, limit = CHECKS[name]
    gone = [f for f in (cmd[1], *needs) if not (ROOT / f).exists()]
    if gone:
        return name, f"{' and '.join(gone)} not there", "", 0.0
    t = time.time()
    env = {**os.environ, "CHECK_JOBS": str(jobs), "COMPILE_JOBS": str(jobs)}
    try:
        p = subprocess.Popen([*cmd, *more], cwd=ROOT, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", start_new_session=True)
    except OSError as e:
        return name, f"cannot start: {e}", "", 0.0
    running.append(p)
    try:
        out, late = p.communicate(timeout=limit)[0], False
    except subprocess.TimeoutExpired:
        stop(p)
        out, late = p.communicate()[0], True
    wrong = f"stopped after {limit} s" if late else f"exit {p.returncode}" if p.returncode else None if last in out else f"ended without {last.strip()!r}"
    return name, wrong, out, time.time() - t


running = []


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--only", help="names with commas between them: " + ", ".join(CHECKS))
    a.add_argument("-j", "--jobs", type=int, default=os.cpu_count() or 2, help="cores to use (default: all)")
    a = a.parse_args()
    names = list(CHECKS) if a.only is None else [n.strip() for n in a.only.split(",")]
    unknown = [n for n in names if n not in CHECKS]
    if unknown:
        sys.exit(f"no such check: {', '.join(map(repr, unknown))}. There are {', '.join(CHECKS)}")
    names = [n for n in CHECKS if n in names]
    # Each check divides its own work too. The compile check takes longest and may use every core, the others half of them.
    inner = lambda n: a.jobs if n == names[0] else max(1, a.jobs // 2)
    # golden.py is also the last part of check_engine.py: once is enough.
    more = {"check_engine": ["without:unchanged"]} if "golden" in names else {}
    t, bad = time.time(), []
    signal.signal(signal.SIGTERM, signal.default_int_handler)    # stopped from outside: as with Ctrl-C, nothing stays behind
    pool = ThreadPoolExecutor(max(1, a.jobs))
    try:
        for f in as_completed([pool.submit(run, n, inner(n), more.get(n, ())) for n in names]):
            name, wrong, out, took = f.result()
            print(f"{'FAIL' if wrong else 'ok  '} {name:13} {took:6.1f} s{'   ' + wrong if wrong else ''}", flush=True)
            if wrong:
                bad.append(name)
                print("".join(f"     | {line}\n" for line in out.splitlines()), end="", flush=True)
    except KeyboardInterrupt:
        for p in running:
            if p.poll() is None:
                stop(p)
        os._exit(130)
    print(f"\n{'NOT GOOD: ' + ', '.join(bad) if bad else 'all good'}: {len(names) - len(bad)} of {len(names)} checks in {time.time() - t:.1f} s")
    sys.exit(bool(bad))


if __name__ == "__main__":
    main()
