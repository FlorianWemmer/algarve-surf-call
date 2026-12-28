"""Everything is shared: code, sightings, calls, forecasts, trip and taste live in one branch and sync by themselves.

`update`, `log` and `sync` pull first and push at the end, once the page was built without an error.
Every sighting, call and forecast is its own file, so two people can add things at the same time.
Without a git remote everything simply stays on this computer.
"""
import getpass, os, re, subprocess

import trip

ROOT = trip.ROOT


def git(*args):
    try:
        r = subprocess.run(["git", "-C", str(ROOT), *args], capture_output=True, text=True, timeout=90, env={**os.environ, "GIT_TERMINAL_PROMPT": "0"})
        return r.returncode == 0, (r.stdout + r.stderr).strip()
    except (OSError, subprocess.TimeoutExpired) as e:
        return False, str(e)


def last(text):
    return text.splitlines()[-1] if text else "no answer"


def me():
    """Who is logging: SURF_NAME, git config surf.name, the git name, or the computer's user name."""
    if os.environ.get("SURF_NAME"):
        return os.environ["SURF_NAME"]
    for key in ("surf.name", "user.name"):
        ok, name = git("config", key)
        if ok and name:
            return name
    return getpass.getuser()


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "someone"


def connected():
    return (ROOT / ".git").exists() and git("remote", "get-url", "origin")[0]


def branch():
    return git("branch", "--show-current")[1] or "main"


def commit(message):
    git("add", "-A")
    if git("diff", "--cached", "--quiet")[0]:
        return
    ok, why = git("commit", "-m", message)
    if not ok:
        print("Not committed:", last(why))


def pull():
    """Bring in what the others did, code and data. True if we are up to date."""
    if not connected():
        return True
    git("config", "merge.keep.driver", "true")               # written files (.gitattributes): keep ours, they are rebuilt anyway
    commit(f"Changes by {me()}")
    ok, why = git("fetch", "origin", branch())
    if ok:
        ok, why = git("merge", "--no-edit", f"origin/{branch()}")
        if not ok:
            git("merge", "--abort")
            print("Your changes and somebody else's touch the same lines. Nothing is lost; merge them by hand (or let your agent do it):")
    if not ok:
        print("Not refreshed from the others:", last(why))
    return ok


def push(message):
    """Send our changes to everyone. True if they arrived."""
    if not connected():
        return True
    commit(message)
    for _ in range(5):
        ok, why = git("push", "origin", f"HEAD:{branch()}")
        if ok:
            return True
        if not ("rejected" in why and pull()):                # rejected: somebody was faster, take theirs in and try again
            break
    print("Saved here, not sent to the others yet; the next update tries again.")
    return False
