#!/usr/bin/env python3
"""The render farm: runs the job files of the branch claude/gpu-jobs, several at once, on one or more machines.

No packages, Python 3.9 or newer, no LLM. It took the place of farm.sh + pusher.sh (31 Dec 2026) and keeps what others use:
  claude/gpu-jobs     jobs/<id>.json, run once each, in name order (so 0003-ship... before 007aa-...)
  claude/mac-renders  renders/<id>/: results.json, logs/, and FAILED.txt with the reason when something went wrong. Pictures only of
                      files that came from elsewhere or say "upload": true; the others stay in out/<id> on the machine (PICTURES.txt)
  gpu/<branch>        gets the shaders.json that a job translated, after engine/ocean_check.js passes there
New: claude/farm-state (written only by the farm):
  STATUS.md, queue.json   what runs, what waits, what is done, free disk. Read these instead of asking or polling
  claims/<id>.json        who runs a file now; a claim without a beat for 10 min may be taken over
  done/<id>.json          how a file ended, and whether its pictures are all up
  workers/<name>.json     one per machine

  farm.py             the loop (one per machine; a second one says so and ends)
  farm.py watch       keeps the loop alive: starts it when it is gone, unless the file PAUSE exists
  farm.py status      is it alive, and the last STATUS.md
  farm.py submit FILE [--wait]   from this machine: starts within a second, without the way over GitHub. The farm puts the file on
                      claude/gpu-jobs itself, for everybody to see. --wait returns when it is done: 0 good, 1 not; says where the
                      pictures are. Several files at once are fine; the id is the file's name
  farm.py wait ID     the same for a file that is queued already
  farm.py gate [REF]  in any checkout on this machine: that commit (HEAD) through the gate, see "type": "gate". It need not be pushed.
                      Waits, prints each check and the failing lines; 0 good, 1 not good, 2 not asked
  farm.py withdraw ID take a file that still waits out of the queue (yours; requeue brings it back)
  farm.py requeue ID  run this file again
  farm.py post ID     commit the translations and publish an out folder that already ran (no browser)
  farm.py send ID     the pictures of this file go up after all
  farm.py stop        PAUSE, let the running files finish and their pictures go up, then end the loop

A job file is a list for run.js (research/lab/render/README.md), or {"defaults": {}, "jobs": []}. On top of that:
  "type": "wavecheck", "build": "origin/gpu/b"   research/lab/wavecheck of that build, into wc/ (whole file, or one of its jobs)
  "type": "check", "build": "origin/gpu/b"       translate when needed, then engine/ocean_check.js and
                      research/lab/gpu/compile_check.js at the same time; logs/ and checks.json; shaders pushed as above
  "type": "gate", "build": "<commit or branch>"  a whole file: `surf.py rebuild` and all of engine/checks.py for that commit, alone on
                      the machine, as GitHub does before it publishes; checks.json, and FAILED.txt with the failing lines
  "exclusive": true   nothing else runs meanwhile, for timings. Also: any job with trace or draws, and ids with
                      perf, cost, boot, grid or depth in them ("exclusive": false for the file overrules that)
  "upload": true      its pictures go onto claude/mac-renders, for somebody without this machine. They stay there for good: on
                      2 Jan 2027 GitHub warned that the repository nears its size quota, 82 GB had gone up that day
  "needs": "vulkan"   which machine: metal, vulkan, gpu (any card), cpu. Pictures without it run on Metal only, as all
                      until now, because pictures of different cards differ. One file always stays on one machine.

How it works. One loop reads the queue every POLL s, naming the branches it fetches (a plain fetch pulls all pictures, 9.8 GB).
Each file runs in a thread of its own: claim (pushed while it prepares, so it costs no time), fetch its builds, add missing
translations, run.js, shaders onto their branches, commit, done. run.js takes browser slots from a folder that all runs share
(SLOTS, here ~/surf-gpu-tools/farm/slots: give a run.js that you start by hand the same one), lowest PRIO first. A kit without that (no GPU_SLOTS in run.js) gets one file at a time.
  - Done is written only after the result is committed. A kill at any point loses nothing and runs nothing twice: what ran is
    published at the next start, what did not finish runs again.
  - The machine's faults (disk, network, git, Chrome does not start, a killed process) are not the job's: RETRIES more tries, each
    after a longer wait, then FAILED.txt. While the machine itself is unwell (disk under MIN_GB, no network, Chrome does not
    start in a test) nothing starts and no try counts.
  - Results are committed without a checkout of the pictures (git fast-import) and go up in parts of about 8 MB, results.json,
    metrics.json and the contact sheet in the first. The last part's commit says "last part". First go the ids in the file ORDER
    on claude/gpu-jobs (one per line; anybody who queues jobs may write it), then ship candidates, then the others.

Settings: a file of that name in ~/surf-gpu-tools (read again every time), else the environment, else the default:
  FILES 4      job files at once                      JOBS 6       pictures at once per file (run.js)
  SPARE 2      small files (up to 4 pictures, no long film) that may run beyond FILES: they never wait behind large ones
  GPU_SLOTS    browsers on the card, all files together (JOBS)     CPU_SLOTS  the same for work without it (cores)
  MIN_GB 20    free disk below which nothing starts   STOP_GB 8    below this, running files stop and run again later
  CLEAN 0      1: remove checkouts unused for 2 days, and out/<id> a day after it is on the remote, also while files run
  BUDGET_GB 40 with CLEAN: what the farm may keep in all (checkouts, out/, shader caches, git). Above that, and with less than
  ROOM_GB 100  free, they go sooner, the longest unused first, but nothing used or sent up in the last 6 hours
  MAINT 1      merge git's packs when idle, once a day at most (0: never)
  MAX_UP 2000  MB one job may send; above that only every tenth frame of its films goes up, and LEFT_OUT.txt says so
  PICS 0       1: the pictures of every file go up, as until 2 Jan 2027
  LOCAL_H 0    with CLEAN: hours after which pictures that are on this machine only may go when room is short (0: never).
               The ids in the file KEEP there, one per line, # for remarks, stay whatever else holds, also when they are on the branch
  WEBP 1       raw pictures go up as lossless WebP, 42 % of the PNG (0: PNG). A job file decides for itself with "webp": false,
               true or "delta" (differences to the base) in its defaults
Environment only: FARM_TOOLS, FARM_CLONE, FARM_KIT, FARM_WORK (folders), KIND (metal, vulkan, cpu), WORKER (name), and the
times below. A second machine: clone with --filter=blob:none, so that it does not get the other machines' pictures.
Never main, never a force push, never a branch deleted. Tests: farm_test.py.
"""
import ast, contextlib, ctypes, faulthandler, fcntl, hashlib, json, os, random, re, shutil, signal, socket, struct, subprocess, sys, tempfile, threading, time, traceback, uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ENV = os.environ
ENV["PATH"] = ENV.get("FARM_PATH", "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:") + ENV.get("PATH", "")
T = Path(ENV.get("FARM_TOOLS", Path.home() / "surf-gpu-tools"))          # done.txt, farm.log, PAUSE, settings
C = Path(ENV.get("FARM_CLONE", Path.home() / "surf-gpu"))                # the clone
K = Path(ENV.get("FARM_KIT", Path.home() / "surf-gpu-kit"))              # worktree of the kit's branch
W = Path(ENV.get("FARM_WORK", Path.home() / "surf-gpu-work"))
R, OUTS, WT, S = K / "research/lab/render", W / "out", W / "wt", T / "farm"   # S: the farm's own notes
DONE, LOG, INBOX = T / "done.txt", T / "farm.log", S / "inbox"
QUEUE, STATE, RENDERS, KITS = "claude/gpu-jobs", "claude/farm-state", "claude/mac-renders", "claude/loving-allen-ogemzt"
DEFAULTS = {"FILES": 4, "SPARE": 2, "JOBS": 6, "GPU_SLOTS": 0, "CPU_SLOTS": 0, "MIN_GB": 20, "STOP_GB": 8, "CLEAN": 0, "MAINT": 1, "WEBP": 1, "ROOM_GB": 100, "BUDGET_GB": 40, "MAX_UP": 2000, "PICS": 0, "LOCAL_H": 0}
POLL = float(ENV.get("POLL", 5))                       # s between two looks at the queue
STATUS_EVERY = float(ENV.get("STATUS_EVERY", 30))      # s between two STATUS.md, at least
BEAT = float(ENV.get("BEAT", 120))                     # s between two signs of life while files run (idle: 2.5 times that)
CLAIM_TTL = float(ENV.get("CLAIM_TTL", 600))           # s without a beat after which a claim is free
RETRIES, BACKOFF = int(ENV.get("RETRIES", 3)), float(ENV.get("BACKOFF", 30))   # tries after the first; first wait, then 4 times longer
PATIENCE = float(ENV.get("PATIENCE", 900))             # s after which a waiting exclusive file goes before its neighbours
FILE_LIMIT = float(ENV.get("FILE_LIMIT", 14400))       # s for one run.js or wave check
CHUNK = int(ENV.get("CHUNK", 8_000_000))               # bytes per pushed part
AIM, PUSH_MAX = float(ENV.get("AIM", 25)), int(ENV.get("PUSH_MAX", 200_000_000))     # s and bytes: how long one push should take, and how large it may get
UP_GB = float(ENV.get("UP_GB", 1))                     # how large the repository of the pictures may get before it is made again
LARGE = 60                                             # pictures from which a file is called large in the status
CO = "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
MARK = "--in-place-of=farm.sh"   # in our command line: the old farm.sh and watchdog.sh look for "farm.sh" there and leave us alone
NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*")
GPU_BRANCH = re.compile(r"(?:origin/)?gpu/([A-Za-z0-9._-]+)")


class Net(Exception):
    """git could not reach the remote, or the remote refused."""
class Machine(Exception):
    """Not the job's fault. kind: disk, net, chrome, killed, other."""
    def __init__(self, kind, why): super().__init__(why); self.kind = kind
class JobFault(Exception):
    """The job file itself cannot run."""
class Lost(Exception):
    """Somebody else has this file, or it is done."""
class Cancelled(Exception):
    """Stopped from outside: the file runs again later."""


# ---------- small things ----------
def log(*a):
    try:
        with open(LOG, "a") as f: f.write(f"{datetime.now(timezone.utc):%F %T} {' '.join(map(str, a))}\n")
    except OSError: pass                               # a full disk must not stop the loop

def setting(name):
    for v in (read(T / name), ENV.get(name)):
        try: return type(DEFAULTS[name])(float(v.strip()))
        except (ValueError, AttributeError): pass
    return DEFAULTS[name]

def read(path):
    try: return Path(path).read_text(errors="replace")
    except OSError: return None

def read_json(path, default=None):
    """Garbage, an empty file (a full disk leaves those) and no file all count as the default."""
    try: v = json.loads(read(path) or "")
    except ValueError: return default
    return v if default is None or isinstance(v, type(default)) else default

def write(path, text):
    """All or nothing: a full disk or a kill leaves the old file."""
    path = Path(path); path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.{threading.get_ident()}")
    try:
        with open(tmp, "w") as f: f.write(text); f.flush(); os.fsync(f.fileno())
        os.replace(tmp, path)
    finally: tmp.unlink(missing_ok=True)

def stamp(t=None): return datetime.fromtimestamp(time.time() if t is None else t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
def when(text):
    try: return datetime.strptime(text, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp()
    except (TypeError, ValueError): return 0.0
def free_gb(): return shutil.disk_usage(W).free / 2**30
def aslist(x): return x if isinstance(x, list) else [x]
def brief(text, n=300): return " ".join(str(text).replace(str(Path.home()), "~").split())[:n]      # one line, and no home folder: the repository is public
def line_with(pattern, text, flags=0):
    """The first line that matches, 240 characters of it round the match, or "". Never as one pattern "[^\\n]*...[^\\n]*": on a line of
    80,000 characters (the file names of a failed film) that took the square of it and stopped the whole farm, 1 Jan 2027, 22:54."""
    m = re.search(pattern, text, flags)
    return text[max(m.start() - 120, text.rfind("\n", 0, m.start()) + 1):m.end() + 120].split("\n")[0].strip() if m else ""
def secs(s): s = int(s); return f"{s} s" if s < 120 else f"{s // 60} min" if s < 7200 else f"{s / 3600:.1f} h"


def point(name):
    """A moment at which a kill would hurt most: farm_test.py ends the farm here, without warning."""
    if ENV.get("FARM_DIE") == name: log(f"killed at: {name}"); os.kill(os.getpid(), signal.SIGKILL)


# ---------- processes ----------
def processes():
    out = subprocess.run(["ps", "-axo", "pid=,ppid=,command="], capture_output=True, text=True, errors="replace").stdout
    return {int(p): (int(pp), cmd) for p, pp, cmd in (l.split(None, 2) for l in out.splitlines() if len(l.split(None, 2)) == 3)}

def kill_tree(pid, mine=None, grace=5):
    """End a process and all below it. run.js starts every browser in a group of its own, so the group is not enough."""
    def below(ps):
        found, todo = [], [pid]
        while todo: p = todo.pop(); found.append(p); todo += [q for q, (pp, _) in ps.items() if pp == p]
        return found
    def send(pids, sig):
        for p in pids:
            try: os.kill(p, sig)
            except OSError: pass
    pids = below(processes()); send(pids, signal.SIGTERM); end = time.monotonic() + grace
    while time.monotonic() < end:
        if mine: mine.poll()                           # else it stays as a zombie
        ps = processes(); left = [p for p in pids if p in ps and "<defunct>" not in ps[p][1]]
        if not left: return
        time.sleep(.1)
    send(left, signal.SIGKILL)
    if mine: mine.wait(10)

def call(cmd, cwd=None, env=None, input=None, timeout=120, cancel=None, to=None, started=None):
    """Run a command in its own session. (code, stdout, stderr), or with `to` everything into that file."""
    p = subprocess.Popen([str(c) for c in cmd], cwd=cwd, env=env, stdin=subprocess.PIPE if input is not None else subprocess.DEVNULL,
                         stdout=to or subprocess.PIPE, stderr=subprocess.STDOUT if to else subprocess.PIPE, start_new_session=True)
    if started: started(p)
    end = time.monotonic() + timeout
    while True:
        try:
            o, e = p.communicate(input, timeout=max(.01, min(.5, end - time.monotonic())))
            return p.returncode, o or b"", e or b""
        except subprocess.TimeoutExpired:
            input = None                               # communicate() keeps what it was given the first time
            why = cancel and cancel()
            if why or time.monotonic() > end:
                kill_tree(p.pid, p)
                if why: raise Cancelled(why)
                return 124, b"", f"stopped after {timeout:.0f} s".encode()


# ---------- git ----------
GIT = ["git", "-c", "gc.auto=0", "-c", "maintenance.auto=false", "-c", "core.ignorecase=false", "-c", "http.lowSpeedLimit=1000", "-c", "http.lowSpeedTime=90"]
GIT_ENV = dict(ENV, GIT_TERMINAL_PROMPT="0", LC_ALL="C")
BUSY = re.compile(r"cannot lock ref|Unable to create '[^']*\.lock'|another git process", re.I)
WEAK = re.compile(r"\b408\b|too slow|unexpected disconnect|RPC failed|hung up|stopped after", re.I)
MOVED = re.compile(r"\[rejected\]|non-fast-forward|fetch first|stale info|cannot lock ref|failed to update ref|incorrect old value|reference already exists", re.I)
locks, locks_mu = {}, threading.Lock()

def lock(name):
    """One lock per name, inside this process: only one farm runs per machine, so no lock files."""
    with locks_mu: return locks.setdefault(name, threading.RLock())

class Several:
    """with several: many at once. with several.alone(): nobody else, and who comes meanwhile waits."""
    def __init__(self): self.change, self.n, self.shut = threading.Condition(), 0, False
    def __enter__(self):
        with self.change:
            self.change.wait_for(lambda: not self.shut); self.n += 1
    def __exit__(self, *_):
        with self.change: self.n -= 1; self.change.notify_all()
    @contextlib.contextmanager
    def alone(self):
        with self.change:
            self.change.wait_for(lambda: not self.shut); self.shut = True; self.change.wait_for(lambda: not self.n)
        try: yield
        finally:
            with self.change: self.shut = False; self.change.notify_all()

UP = S / "up.git"                                      # only for what goes up, see Uploads.renew()
here = threading.local()
def repo(): return getattr(here, "repo", C)
def genv(): return GIT_ENV if repo() == C else {**GIT_ENV, "GIT_NO_LAZY_FETCH": "1"}       # there, a picture that only the remote has is never fetched by the way
class inside:
    """with inside(UP): git(), commits(), fetch() and push() of this thread work in that repository."""
    def __init__(self, where): self.where = where
    def __enter__(self): self.before = repo(); here.repo = self.where
    def __exit__(self, *_): here.repo = self.before
def pictures(f):
    def run(*a, **k):
        with inside(UP): return f(*a, **k)
    return run

def git(*a, cwd=None, input=None, timeout=300, check=True, cancel=None):
    for i in range(6):                                 # another git in the same clone holds a lock for a moment
        code, o, e = call([*GIT, "-C", cwd or repo(), *a], env=genv(), input=input, timeout=timeout, cancel=cancel)
        err = e.decode(errors="replace").strip()
        if code == 0 or not BUSY.search(err) or a[0] == "push": break
        time.sleep(.2 * 2**i)
    if code and check: raise Machine("disk" if "No space left" in err else "other", f"git {a[0]}: {brief(err) or f'exit {code}'}")
    return o if code == 0 else None

def rev(name):
    o = git("rev-parse", "--verify", "--quiet", f"{name}^{{commit}}", check=False)
    return o.decode().strip() if o else None

def show(what):
    o = git("show", what, check=False)
    return o.decode("utf-8", "replace") if o is not None else None

def ancestor(a, b): return git("merge-base", "--is-ancestor", a, b, check=False) is not None

def fetch(*branches, timeout=600, cancel=None, depth=0):
    """Always by name. Returns the branches the remote does not have; raises Net."""
    left, missing, tries = sorted(set(branches)), [], 0
    while left:
        held = [lock("ref:" + b) for b in left]
        for l in held: l.acquire()
        try:
            code, _, e = call([*GIT, "-C", repo(), "fetch", "-q", "--no-tags", "--no-write-fetch-head", *([f"--depth={depth}"] if depth else []), "origin",
                               *(f"+refs/heads/{b}:refs/remotes/origin/{b}" for b in left)], env=genv(), timeout=timeout, cancel=cancel)
        finally:
            for l in held: l.release()
        if code == 0: break
        err = e.decode(errors="replace").strip(); gone = re.search(r"couldn't find remote ref (?:refs/heads/)?(\S+)", err)
        if gone and gone[1] in left: left.remove(gone[1]); missing.append(gone[1])
        elif BUSY.search(err) and tries < 5: tries += 1; time.sleep(.3 * 2**tries)
        else: raise Net(f"git fetch: {brief(err) or f'exit {code}'}")
    return missing

def push(commit, branch, timeout=120, cancel=None):
    """True, or False when the branch has moved meanwhile; raises Net. Never forced."""
    if branch not in (STATE, RENDERS, QUEUE) and not GPU_BRANCH.fullmatch(branch): raise ValueError(f"the farm never pushes to {branch}")
    code, _, e = call([*GIT, "-C", repo(), "push", "-q", "--no-thin", "origin", f"{commit}:refs/heads/{branch}"], env=genv(), timeout=timeout, cancel=cancel)
    err = e.decode(errors="replace").strip()
    if code == 0: return True
    if MOVED.search(err): return False
    raise Net(f"git push: {brief(err) or f'exit {code}'}")

def quoted(path):
    b = path.encode()
    return b if re.fullmatch(rb"[\w./@+=, ()-]+", b) and b[:1] != b" " else b'"' + b"".join(
        bytes([c]) if 32 <= c < 127 and c not in b'"\\' else b"\\%03o" % c for c in b) + b'"'

def commits(todo):
    """Write commits without any checkout: [(ref, parent or None, message, {path: bytes, Path, blob id or None})]. None
    removes the file or folder. Returns their ids."""
    who = git("var", "GIT_COMMITTER_IDENT").strip()    # level 1: pictures are packed already, more only takes time (252 MB: 6.6 s, not 13.5, the same size)
    p = subprocess.Popen([*GIT, "-C", str(repo()), "-c", "pack.compression=1", "fast-import", "--quiet", "--force", "--done", "--depth=0"], env=genv(), stdin=subprocess.PIPE,
                         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, start_new_session=True)
    guard = threading.Timer(900, p.kill); guard.start()
    try:
        w = p.stdin.write
        for ref, parent, msg, files in todo:
            msg = msg.encode(); w(b"commit %s\ncommitter %s\ndata %d\n%s\n" % (ref.encode(), who, len(msg), msg))
            if parent: w(b"from %s\n" % parent.encode())
            for path, v in sorted(files.items(), key=lambda x: x[1] is not None):      # removals first
                if v is None: w(b"D %s\n" % quoted(path)); continue
                if isinstance(v, str): w(b"M 100644 %s %s\n" % (v.encode(), quoted(path))); continue
                data = v.read_bytes() if isinstance(v, Path) else v
                w(b"M 100644 inline %s\ndata %d\n" % (quoted(path), len(data))); w(data); w(b"\n")
            w(b"\n")
        w(b"done\n")
    except BrokenPipeError: pass                       # git says why, below
    finally:
        try: p.stdin.close()                           # without "done" before it, git drops the whole stream
        except OSError: pass
        err = p.stderr.read().decode(errors="replace").strip(); code = p.wait(); guard.cancel()
    if code: raise Machine("disk" if "No space left" in err else "other", f"git fast-import: {brief(err) or f'exit {code}'}")
    return [git("rev-parse", "--verify", ref).decode().strip() for ref, *_ in todo]

def listing(commit, *paths):
    """{path: blob} of a commit."""
    o = git("ls-tree", "-r", "-z", commit, *paths)
    return {l.split("\t", 1)[1]: l.split("\t", 1)[0].split()[2] for l in o.decode(errors="surrogateescape").split("\0") if l}

def weigh(ids):
    """{id: bytes} of many blobs."""
    o = git("cat-file", "--batch-check=%(objectname) %(objectsize)", input="".join(f"{s}\n" for s in ids).encode()) or b""
    return {l.split()[0]: int(l.split()[1]) for l in o.decode().splitlines() if l.split()[-1].isdigit()}

def disk(folder):
    """Bytes that would come free without this folder. A file that is a clone of another (APFS) counts with what is its own."""
    total, ask, got = 0, struct.pack("HHIIIII", 5, 0, 0, 0, 0, 0, 0x8), ctypes.create_string_buffer(64)          # getattrlist(ATTR_CMNEXT_PRIVATESIZE)
    for at, _, names in os.walk(folder):
        for n in names:
            p = os.path.join(at, n)
            try: total += struct.unpack_from("<Iq", got.raw)[1] if LIBC and not LIBC.getattrlist(os.fsencode(p), ask, got, 64, ctypes.c_ulong(0x21)) else os.lstat(p).st_blocks * 512
            except OSError: pass
    return total
LIBC = ctypes.CDLL(None) if sys.platform == "darwin" else None

def address():
    """This machine's address on the way out, or None without a network. Nothing is sent."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try: s.connect(("192.0.2.1", 9)); return s.getsockname()[0]
        except OSError: return None

def blobs(ids):
    """{id: bytes} of many blobs with one git process."""
    o, out, i = git("cat-file", "--batch", input="".join(f"{s}\n" for s in ids).encode()) if ids else b"", {}, 0
    while i < len(o):
        end = o.index(b"\n", i); head = o[i:end].split(); i = end + 1
        if len(head) == 3: n = int(head[2]); out[head[0].decode()] = o[i:i + n]; i += n + 1
    return out


# ---------- job files ----------
def split(raw):
    """What is in a job file: (wavecheck builds, check builds, the rest for run.js or None)."""
    if gates(raw): return [], [], None
    if isinstance(raw, dict) and raw.get("type") in ("wavecheck", "check"):
        bs = [str(b or "") for b in aslist(raw.get("build"))]
        return (bs, [], None) if raw["type"] == "wavecheck" else ([], bs, None)
    jobs = raw if isinstance(raw, list) else raw.get("jobs") if isinstance(raw, dict) else None
    if not isinstance(jobs, list) or not all(isinstance(j, dict) for j in jobs): raise JobFault('not a job file: a list of jobs, or {"defaults": {}, "jobs": []}')
    found, rest, d = {"wavecheck": [], "check": []}, [], defaults(raw)
    for j in jobs:
        t = j.get("type")
        if t == "gate": raise JobFault('"type": "gate" is a file of its own: {"type": "gate", "build": "<commit>"}')
        if t in found: found[t] += [str(b or "") for b in aslist(j.get("build") or d.get("build"))]
        else: rest.append(j)
    return found["wavecheck"], found["check"], (rest if isinstance(raw, list) else dict(raw, jobs=rest)) if rest else None

def gates(raw): return [str(b or "") for b in aslist(raw.get("build"))] if isinstance(raw, dict) and raw.get("type") == "gate" else []

def defaults(raw): return (raw.get("defaults") or {}) if isinstance(raw, dict) else {}

def expand(raw):
    """The jobs as run.js counts them: defaults filled in, one per build."""
    return [{**defaults(raw), **j, "build": b} for j in ([] if raw is None else raw if isinstance(raw, list) else raw["jobs"])
            for b in aslist({**defaults(raw), **j}.get("build"))]

def describe(id, raw):
    """What the queue needs to know about a file, before it runs."""
    wc, ck, rest = split(raw); jobs = expand(rest); flag = raw.get("exclusive") if isinstance(raw, dict) else None
    pictures = sum(j.get("type") in (None, "render") for j in jobs)
    quiet = flag if flag is not None else bool(gates(raw) or re.search(r"perf|cost|boot|grid|depth", id, re.I) or any(j.get("trace") or j.get("draws") or j.get("exclusive") for j in jobs))
    needs = (raw.get("needs") if isinstance(raw, dict) else None) or next((j["needs"] for j in jobs if j.get("needs")), None)
    if not needs: needs = "metal" if wc or gates(raw) or any(j.get("type") != "translate" for j in jobs) else "cpu"
    frames = max([f.get("frames") or 0 for j in jobs if isinstance(f := j.get("film"), dict)], default=0)
    return {"id": id, "total": len(jobs), "pictures": pictures, "large": pictures > LARGE, "exclusive": bool(quiet), "small": 0 < pictures <= 4 and frames <= 60 and not wc and not ck, "needs": [str(n) for n in aslist(needs)],
            "kind": "gate" if gates(raw) else "check" if ck and not pictures else "wavecheck" if wc and not pictures else "pictures" if pictures else "other"}

CONSTS = (r"^const [^\n]*(?:\n[ \t}\])][^\n]*)*",      # digest() in research/lab/gpu/wgsl.py since 1 Jan 2027: a const counts whole, over several lines
          r"^const [^\n]*;$")                          # before: one line each. A build counts as translated if either fingerprint matches.
def own_digest(sha):
    """What digest() of that commit's own research/lab/gpu/wgsl.py says: it changes now and then (on 2 Jan 2027 comments and spaces stopped counting).
    Only the functions of that file are taken, and its web/ is read from git. None when it does not work like that."""
    class File:
        def __init__(self, path): self.path = path
        def __truediv__(self, name): return File(f"{self.path}/{name}".lstrip("/"))
        def read_text(self, **_): return show(f"{sha}:{self.path}").replace("\r\n", "\n")
    try:
        tree = ast.parse(show(f"{sha}:research/lab/gpu/wgsl.py") or ""); own = {"ROOT": File(""), "re": re, "hashlib": hashlib, "json": json}
        exec(compile(ast.Module([f for f in tree.body if isinstance(f, ast.FunctionDef) and f.name in ("digest", "uncommented", "bare")], []), "wgsl.py", "exec"), own)
        made = own["digest"](); return made if isinstance(made, str) else None
    except Exception: return None

ONE_FILE = "28d905fdfcbb"                              # main's last commit whose page held the scene's code in index.html
def digests(sha):
    own = own_digest(sha)
    text = "".join((show(f"{sha}:web/{f}") or "").replace("\r\n", "\n") for f in ("ocean.js", "shore.js"))
    glsl = [t for t in re.findall(r"`(?:[^`\\]|\\.)*`", text) if re.search(r"\b(?:uniform|varying|vec[234]|float)\b", t)]
    return list(dict.fromkeys(filter(None, [own, *(hashlib.sha256("\n".join(glsl + re.findall(c, text, re.M)).encode()).hexdigest()[:16] for c in CONSTS)])))

def translations_needed(raw, checks, notes):
    """Builds whose shaders.json does not match their GLSL and that the file does not translate itself: gpu/* branches, and commits
    given by their number. Those used to fail with "No WGSL" in every picture (007bh-face-sea-dbg, 1 Jan 2027)."""
    jobs = expand(raw); drawn = {str(j["build"]) for j in jobs}; own = {m[1] for j in jobs if j.get("type") == "translate" and (m := GPU_BRANCH.fullmatch(str(j["build"])))}
    add = []
    for b in dict.fromkeys([*checks, *(str(j["build"]) for j in jobs)]):
        m = GPU_BRANCH.fullmatch(b)
        if not m or m[1] in own or m[1] in add: continue
        sha = rev(f"origin/gpu/{m[1]}")
        if not sha: notes.append(f"gpu/{m[1]}: not found"); continue
        try: source = json.loads(show(f"{sha}:web/gpu/shaders.json") or "{}").get("source")
        except (ValueError, AttributeError): source = None
        d = digests(sha); notes.append(f"gpu/{m[1]} {sha[:7]}: shaders {source} glsl {' or '.join(d)}")
        if source not in d: add.append(m[1])
    found = [{"type": "translate", "build": f"origin/gpu/{n}", "keep": bool(drawn & {f"gpu/{n}", f"origin/gpu/{n}"}), "name": f"auto-translate-{n}"} for n in add]
    seen = {rev(f"origin/gpu/{n}") for n in add} | {rev(str(j["build"]) if not GPU_BRANCH.fullmatch(str(j["build"])) else f"origin/gpu/{GPU_BRANCH.fullmatch(str(j['build']))[1]}") for j in jobs if j.get("type") == "translate"}
    for b in sorted(b for b in drawn if re.fullmatch(r"[0-9a-fA-F]{7,40}", b)):
        sha = rev(b); made = sha and show(f"{sha}:web/gpu/shaders.json")
        if not made or sha in seen: continue                       # not here, from before the WebGPU scene, or translated already
        try: source = json.loads(made).get("source")
        except (ValueError, AttributeError): source = None
        seen.add(sha); d = digests(sha); notes.append(f"{sha[:7]}: shaders {source} glsl {' or '.join(d)}")
        if source not in d: found.append({"type": "translate", "build": sha, "keep": True, "name": f"auto-translate-{sha[:12]}"})
    return found


# ---------- what starts next ----------
def turns(waiting, running, now=0.0):
    """The waiting files in the order in which they get a place: by lane (the first three characters), and there one file of every topic
    (sealight in 0102-sealight-t11) after the other, what runs counted in; of one topic the first that came. Until 2 Jan 2027 it went
    by name, and with twelve agents at work "sealight" waited 32 minutes. An exclusive file that has waited PATIENCE goes to the head."""
    lane, topic = lambda w: w["id"][:3], lambda w: (re.match(r"\d+-([A-Za-z]+)", w["id"]) or ("", ""))[1]
    have, turn = {}, {}
    for w in [*running, *sorted(waiting, key=lambda w: (w.get("since", now), w["id"]))]:
        k = lane(w), topic(w); turn[w["id"]] = have[k] = have.get(k, -1) + 1
    return sorted(waiting, key=lambda w: (lane(w), not (w["exclusive"] and now - w.get("since", now) > PATIENCE), turn[w["id"]], w.get("since", now), w["id"]))

KINDS = [("Chrome", r"chrom"), ("node", r"^node$"), ("python", r"^python"), ("git", r"^git"), ("slangc", r"^slangc$")]
def strangers(root):
    """{kind: % of one core} of what runs on this machine and does not belong to process `root`. Kinds only, no names: this goes onto a public branch."""
    rows = [l.split(None, 3) for l in subprocess.run(["ps", "-Ao", "pid=,ppid=,pcpu=,comm="], capture_output=True, text=True, errors="replace").stdout.splitlines()]
    parent, found = {int(r[0]): int(r[1]) for r in rows if len(r) == 4}, {}
    def ours(p):
        for _ in range(40):
            if p == root: return True
            if p not in parent or p < 2: return False
            p = parent[p]
    for pid, _, cpu, name in (r for r in rows if len(r) == 4):
        if float(cpu) < 5 or ours(int(pid)): continue
        name = name.rpartition("/")[2]; kind = next((k for k, x in KINDS if re.search(x, name, re.I)), "other programs"); found[kind] = found.get(kind, 0) + float(cpu)
    return {k: round(v) for k, v in found.items()}

def choose(waiting, running, files, others_first=False, now=0.0, spare=0):
    """The waiting files to start now, in the order of turns(). An exclusive file waits until nothing runs, and nothing that comes after it
    starts meanwhile, so it gets its turn. After an exclusive file the others of its lane (same first three characters: 000
    are ship candidates, 007 sweeps) get one round before the next exclusive one. An exclusive file that has waited PATIENCE
    goes to the head of its lane, whatever arrives with an earlier name. Small files may take `spare` places beyond `files`.
    A running file whose pictures are done ("shown": checks, commit) needs no place any more; an exclusive one still waits for it."""
    if not waiting or any(r["exclusive"] for r in running): return []
    lane = lambda w: w["id"][:3]
    order = turns(waiting, running, now)
    start = []
    for w in order:
        if w["exclusive"]:
            if others_first and any(not x["exclusive"] and lane(x) == lane(w) for x in order): continue
            return start if running or start else [w]
        n = sum(not r.get("shown") for r in running) + len(start)
        if n >= files + spare: break
        if n < files or w.get("small"): start.append(w)
    return start


# ---------- the shared state: claude/farm-state ----------
class Op:
    def __init__(self, kind, id, data=None): self.kind, self.id, self.data, self.event, self.result = kind, id, data or {}, threading.Event(), None

class View:
    """The branch's files with our changes on top, for one commit."""
    def __init__(self, state, files): self.state, self.files, self.changes = state, files, {}
    def get(self, path):
        if path in self.changes: return json.loads(self.changes[path]) if self.changes[path] else None
        return self.state.docs.get(self.files.get(path))
    def put(self, path, doc): self.changes[path] = None if doc is None else (json.dumps(doc, indent=1) + "\n").encode() if not isinstance(doc, str) else doc.encode()
    def all(self, folder):
        names = {p for p in [*self.files, *self.changes] if p.startswith(folder + "/") and p.endswith(".json")}
        return {p[len(folder) + 1:-5]: d for p in sorted(names) if isinstance(d := self.get(p), dict)}

class State:
    """All writing goes through one thread: it applies what is waiting to the newest state, commits, pushes. A push that is not
    a fast-forward means another worker was quicker: fetch, look again, and a claim may find the file taken."""
    def __init__(self, farm):
        self.farm, self.mu, self.net = farm, threading.RLock(), threading.Lock(); self.cv = threading.Condition(self.mu)
        self.tip, self.files, self.docs, self.ops = None, {}, {}, []
        self.last_push, self.last_page = 0, -1e9; self.body = None; self.down_since = None; self.closing = False

    def load(self, new=None):
        new = new or rev(f"origin/{STATE}")
        with self.mu:
            if not new or new == self.tip: return
            if self.tip and ancestor(new, self.tip): return          # an older answer than what we know already
            files = listing(new)
            want = {s for p, s in files.items() if p.startswith(("claims/", "done/", "workers/")) and s not in self.docs}
            for s, b in blobs(want).items():
                try: self.docs[s] = json.loads(b)
                except ValueError: self.docs[s] = None
            self.tip, self.files = new, files
            if len(self.docs) > 5000: now = set(files.values()); self.docs = {s: d for s, d in self.docs.items() if s in now}

    def refresh(self, *more):
        """One fetch for the queue, the kit and the state. Returns where they are now."""
        with self.net:
            fetch(STATE, *more, timeout=120); names = [f"refs/remotes/origin/{b}" for b in (STATE, *more)]
            at = dict(l.split()[::-1] for l in git("for-each-ref", "--format=%(objectname) %(refname)", *names).decode().splitlines())
            if names[0] in at: self.load(at[names[0]])
        return {b: at.get(n) for b, n in zip((STATE, *more), names)}

    def view(self):
        with self.mu: return View(self, dict(self.files))

    def op(self, kind, id, **data):
        with self.cv:
            for o in self.ops:
                if (o.kind, o.id) == (kind, id): o.data.update(data); return o
            o = Op(kind, id, data); self.ops.append(o); self.cv.notify_all(); return o

    def withdraw(self, o):
        with self.mu: self.ops = [x for x in self.ops if x is not o]

    def held(self, c):
        """Somebody else holds this claim."""
        return isinstance(c, dict) and c.get("worker") != self.farm.worker and time.time() - when(c.get("beat")) < CLAIM_TTL

    def apply(self, o, v):
        claim, done = f"claims/{o.id}.json", f"done/{o.id}.json"; c = v.get(claim)
        if o.kind == "claim":
            if v.get(done) is not None: return "done"
            if self.held(c): return "taken"
            if c and c.get("worker") != self.farm.worker: log(f"{o.id}: claim of {c.get('worker')} has no beat since {c.get('beat')}, taken over")
            v.put(claim, {"worker": self.farm.worker, "kind": self.farm.kind, "at": stamp(), "beat": stamp()}); return "ok"
        if o.kind == "release":
            if c and c.get("worker") == self.farm.worker: v.put(claim, None)
        elif o.kind == "done":
            if self.held(c): return "taken"
            v.put(done, {**(v.get(done) or {}), **o.data});
            if c: v.put(claim, None)
        elif o.kind == "note":
            if v.get(done) is not None: v.put(done, {**v.get(done), **o.data})
        elif o.kind == "undone" and done in v.files: v.put(done, None)
        return "ok"

    def sync(self, page):
        for i in range(20):
            with self.net: sent = self.attempt(page)                # nobody fetches between our look at the state and the push
            if sent or i > 2 and not self.ops and not self.closing: return          # a status alone can wait for the next round
            time.sleep(random.random() * .1 * (i + 1))
        raise Net(f"{STATE} moves too fast")

    def attempt(self, page):
        """One commit with everything that waits by now, on the newest state we know. False when somebody was quicker."""
        with self.mu: tip, v, ops = self.tip, self.view(), list(self.ops)
        results = [self.apply(o, v) for o in ops]
        # A refused claim needs no push: the file's thread can go on with another one at once.
        self.settle([(o, r) for o, r in zip(ops, results) if r != "ok"]); ops = [o for o, r in zip(ops, results) if r == "ok"]
        busy = {r.id for r in self.farm.runs()}
        for id, c in v.all("claims").items():
            if c.get("worker") == self.farm.worker and id in busy and time.time() - when(c.get("beat")) > BEAT / 2: v.put(f"claims/{id}.json", {**c, "beat": stamp()})
        body = self.pages(v) if page else None
        v.changes = {p: b for p, b in v.changes.items() if b is not None or p in v.files}
        if v.changes:
            what = ", ".join(f"{o.kind} {o.id}" for o in ops[:4]) or "status"
            new = commits([("refs/farm/state", tip, f"Farm: {what}{f' and {len(ops) - 4} more' if len(ops) > 4 else ''}", v.changes)])[0]
            if not push(new, STATE): fetch(STATE, timeout=60); self.load(); return False
            self.load(); self.last_push = time.time()
        if page: self.last_page, self.body = time.monotonic(), body
        self.settle([(o, "ok") for o in ops]); return True

    def settle(self, pairs):
        with self.mu:
            for o, r in list(pairs): o.result = r; o.event.set(); self.ops = [x for x in self.ops if x is not o]

    def loop(self):
        wait = 0
        while True:
            with self.cv:
                self.cv.wait_for(lambda: self.closing or any(o.kind != "note" for o in self.ops), timeout=max(wait, min(2, STATUS_EVERY / 4)))
                closing, urgent = self.closing, any(o.kind != "note" for o in self.ops)
            try:
                now = time.monotonic(); page = closing or now - self.last_page >= STATUS_EVERY
                beat = now - max(self.last_page, 0) >= BEAT * (1 if self.farm.runs() else 2.5)
                if page and not beat and not closing: page = self.ops or self.pages(self.view()) != self.body
                if urgent or page or closing: self.sync(bool(page))
                if self.down_since: log("the remote takes our state again")
                wait, self.down_since = 0, None
            except (Net, Machine) as e:
                if not self.down_since: self.down_since = time.monotonic(); log(f"{STATE} not written: {str(e)[:200]}")
                wait = min(30, max(1, wait * 2))
                if not closing: time.sleep(min(wait, POLL))
            except Exception: log("state: " + traceback.format_exc().replace("\n", " | ")); wait = 5; time.sleep(1)
            if closing: return

    # STATUS.md and queue.json, from everybody's notes. Returns what has to change before they are written again.
    def pages(self, v):
        f, now = self.farm, time.time(); me = f.note(); v.put(f"workers/{f.worker}.json", me)
        workers = {n: w for n, w in v.all("workers").items() if now - when(w.get("beat")) < 7 * 86400}
        claims, done = v.all("claims"), v.all("done"); queue = f.known()
        running = [dict(r, worker=n) for n, w in workers.items() if now - when(w.get("beat")) < CLAIM_TTL for r in w.get("running", [])]
        ids = {r["id"] for r in running}
        up = [dict(u, worker=n) for n, w in workers.items() for u in w.get("uploading", [])]
        able = {c for w in workers.values() if now - when(w.get("beat")) < CLAIM_TTL for c in caps(w.get("kind"))}
        waiting = []
        for q in sorted((q for id, q in queue.items() if f"done/{id}.json" not in v.files and f"done/{id}.json" not in v.changes and id not in ids and id not in f.finished), key=lambda q: q["id"]):
            c = claims.get(q["id"]); t = f.tries.get(q["id"]) or {}; notes = []
            if c and c.get("worker") != f.worker and self.held(c): notes.append(f"claimed by {c['worker']}")
            if not set(q["needs"]) <= able: notes.append(f"needs {', '.join(q['needs'])}: no such worker")
            if t: notes.append(f"try {t.get('n', 0) + 1}, after: {t.get('why', '')[:120]}")
            waiting.append({**{k: q[k] for k in ("id", "kind", "total", "pictures", "large", "exclusive", "needs")}, **({"note": "; ".join(notes)} if notes else {})})
        place = {w["id"]: n for n, w in enumerate(turns([{"id": q["id"], "exclusive": q["exclusive"], "since": f.seen_at.get(q["id"], time.monotonic())} for q in waiting], running, time.monotonic()))}
        waiting.sort(key=lambda q: place[q["id"]])
        last = sorted(((id, d) for id, d in done.items() if d.get("at")), key=lambda x: x[1]["at"], reverse=True)
        v.put("queue.json", {"updated": stamp(now), "disk_free_gb": min((w.get("free_gb", 0) for w in workers.values() if now - when(w.get("beat")) < CLAIM_TTL), default=None),
                             "workers": [{k: w.get(k) for k in ("name", "kind", "since", "beat", "free_gb", "gpu_now", "gpu_10min", "hold")} for w in workers.values()],
                             "running": running, "waiting": waiting, "uploading": up, "done": [dict(d, id=id) for id, d in last[:40]]})
        clock = lambda s: (s or "")[11:16]
        size = lambda q: f"{q['pictures']} pictures" + (" LARGE" if q.get("large") else "") if q.get("pictures") else q.get("kind", "")
        L = ["# Render farm", "", f"Written {stamp(now)[:16].replace('T', ' ')} UTC. The farm writes this at least every {max(1, round(BEAT * 2.5 / 60))} min while it is alive; an older page means it is not running.",
             "The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).", "",
             "| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |", "|---|---|---|---|---|---|---|"]
        L += [f"| {n} | {w.get('kind')} | {(w.get('since') or '')[:16].replace('T', ' ')} | {clock(w.get('beat'))}{'' if now - when(w.get('beat')) < CLAIM_TTL else ' **silent**'} | {w.get('free_gb')} GB | "
              f"{w.get('gpu_now')} %, {w.get('gpu_10min')} % | {w.get('hold') or ('working' if w.get('running') else 'idle')} |" for n, w in workers.items()]
        L += ["", f"## Running ({len(running)})", ""]
        L += [f"- **{r['id']}** {str(r['done']) + ' of ' + str(r['total']) + (' LARGE' if r.get('large') else '') + ', ' if r.get('total') else ''}{r['stage']}, since {clock(r['since'])}, {r['worker']}{', exclusive' if r.get('exclusive') else ''}" for r in running] or ["Nothing."]
        L += ["", f"## Waiting ({len(waiting)}), in order", ""]
        L += [f"{i}. {q['id']}: {size(q)}{', exclusive' if q['exclusive'] else ''}{', ' + q['note'] if q.get('note') else ''}" for i, q in enumerate(waiting, 1)] or ["Nothing."]
        L += ["", "## Pictures going up", ""] + ([f"- {u['id']}: {u['up']} of {u['parts']} parts" for u in up] or ["All up."]) + [f"- {n} cannot send: {w['upload_trouble']}" for n, w in workers.items() if w.get("upload_trouble")]
        L += ["", "## Last 10 finished", "", "| File | At | Took | Result | Pictures up |", "|---|---|---|---|---|"]
        L += [f"| {id} | {d['at'][5:16].replace('T', ' ')} | {secs(d.get('seconds') or 0)} | {str(d.get('failed') or d.get('result') or '').replace('|', '/')[:160]} | {('numbers, pictures here' if d.get('here') else 'yes') if d.get('uploaded') else 'not yet'} |" for id, d in last[:10]]
        text = "\n".join(L) + "\n"; v.put("STATUS.md", text); f.page = text
        return json.dumps([[w.get("hold") for w in workers.values()], [[r["id"], r["done"], r["stage"]] for r in running], waiting, up, last[:10]])

def caps(kind): return {"metal": {"gpu", "metal", "cpu"}, "vulkan": {"gpu", "vulkan", "cpu"}}.get(kind, {"cpu"})


# ---------- results onto claude/mac-renders ----------
def our_files(out, pictures=True):
    """Our own renders only: pictures, JSON, logs. Nothing over 95 MB (GitHub stops at 100). The numbers and contact sheets first.
    Without pictures: the numbers and logs, and PICTURES.txt says what stayed here."""
    found = []; (out / "PICTURES.txt").unlink(missing_ok=True)
    for folder, dirs, names in os.walk(out):
        dirs[:] = [d for d in dirs if d not in ("warm", "profiles")]
        for n in names:
            p = Path(folder, n); rel = p.relative_to(out).as_posix()
            if p.is_symlink() or p.suffix not in (".png", ".webp", ".json", ".log", ".txt"): continue
            size = p.stat().st_size
            if size > 95_000_000: log(f"{out.name}: {rel} is {size // 10**6} MB, left out"); continue
            rank = 0 if rel in ("results.json", "metrics.json", "checks.json", "FAILED.txt") or re.fullmatch(r"sheet[\w-]*\.webp", rel) else 1 if p.suffix not in (".png", ".webp") else 2
            found.append((rank, rel, size))
    here = [x for x in found if x[1].endswith((".png", ".webp"))]
    if here and not pictures:
        found = [x for x in found if x not in here and (x[0] == 0 or x[2] <= 1_000_000)]
        (out / "PICTURES.txt").write_text(f"{len(here)} pictures ({sum(s for *_, s in here) / 1e6:.0f} MB) are on the machine that made them, in out/{out.name}, and not on this branch: GitHub's size quota.\n"
                                          f"`farm.py send {out.name}` there sends them up, as does \"upload\": true in a job file.\n")
        return sorted({*found, (0, "PICTURES.txt", (out / "PICTURES.txt").stat().st_size)})
    # What goes up stays on the branch for good, and everybody who fetches it gets it. 12 GB of film frames nearly did on 1 Jan 2027.
    total = sum(s for *_, s in found); frame = lambda rel: re.search(r"\.film/(\d+)\.(?:png|webp|delta\.webp)$", rel)
    if total > setting("MAX_UP") * 1e6:
        kept = [x for x in found if not frame(x[1]) or frame(x[1])[1].endswith("0")]; kept_size = sum(s for *_, s in kept)
        (out / "LEFT_OUT.txt").write_text(f"This job has {total / 1e9:.1f} GB. The farm sends {setting('MAX_UP') / 1000:g} GB at most per job, so of its films only every tenth frame went up ({len(found) - len(kept)} frames left out, {kept_size / 1e9:.1f} GB sent).\n"
                                          "Smaller: fewer frames, a smaller size, or without \"keep\". The numbers in metrics.json are of all frames.\n")
        log(f"{out.name}: {total / 1e9:.1f} GB, only every tenth film frame goes up"); found = [*kept, (0, "LEFT_OUT.txt", (out / "LEFT_OUT.txt").stat().st_size)]
    return sorted(set(found))

def summary(out):
    r = read_json(out / "results.json"); c = read_json(out / "checks.json")
    if c: said = ", ".join(f"{b['build']} {'ok' if b['ok'] else 'NOT ok' if b['ok'] is False else 'not all run'}" for b in c["builds"])
    if c and c.get("gate"): return f"gate: {said}"
    if not r: return f"check: {said}" if c else f"wavecheck, {len(read_json(out / 'wc/summary.json'))} cases" if read_json(out / "wc/summary.json") else "FAILED, see FAILED.txt"
    js = r.get("jobs", []); ad = (r.get("settings", {}).get("probe") or {}).get("adapter") or {}; s = [j.get("seconds") or 0 for j in js if j.get("type") == "render"]
    return f"{sum(bool(j.get('ok')) for j in js)}/{len(js)} ok, JOBS {r.get('settings', {}).get('jobs')}, adapter {ad.get('vendor', '?')}/{ad.get('architecture', '?')}" + (
        f", render mean {sum(s) / len(s):.1f} s" if s else "") + (f"; check: {said}" if c else "")

class Uploads:
    """Each finished file waits as commits of its own under refs/farm/out/<id>/<part>, listed in farm/spool/<id>.json. This
    thread puts them on top of claude/mac-renders, one commit per part. Nothing is ever rebased. On a weak line a push of 8 MB
    takes so long that GitHub ends it (HTTP 408, 1 Jan 2027, 18:04 to 18:36), on a good one each push takes 2 s however small
    it is. So a push is as large as the line carried in AIM seconds last time: single files, or many parts at once."""
    def __init__(self, farm): self.farm, self.mu, self.fails, self.down, self.room, self.size, self.address, self.seen, self.adding, self.sending = farm, threading.RLock(), 0, None, CHUNK, 0, None, (None, ""), Several(), False; self.renewing = False

    def refs(self, id): return f"refs/farm/out/{id.replace('.', '_')}/"       # a dot at some places is no valid ref

    def renew(self):
        """The repository in which results become commits: what waits, and soon the tip of claude/mac-renders without its pictures
        (3 MB). The clone kept every picture ever sent, 28 GB by 2 Jan 2027. This one is made again when it has grown over UP_GB,
        so they are gone with it. What waits comes along; a commit that is lost all the same is made again from out/<id>."""
        missing = not (UP / "HEAD").exists()
        with lock("renew"):
            if missing and (UP / "HEAD").exists(): return          # somebody else just made it
            new, old = UP.with_name("up.new.git"), UP if (UP / "HEAD").exists() else C; worn = UP.with_name("up.old.git"); shutil.rmtree(new, ignore_errors=True); shutil.rmtree(worn, ignore_errors=True); t = time.monotonic()
            def bring_waiting(cancel=None):
                with inside(new):
                    wait = git("for-each-ref", "--format=%(refname)", "refs/farm/out/", cwd=old).decode().split()
                    if wait: git("fetch", "-q", "--no-tags", "--no-write-fetch-head", old, "+refs/farm/out/*:refs/farm/out/*", timeout=900, cancel=cancel)
                    return wait
            new.parent.mkdir(parents=True, exist_ok=True); subprocess.run(["git", "init", "-q", "--bare", str(new)], check=True, env=GIT_ENV, stdout=subprocess.DEVNULL)
            keys = [l.split("\n", 1) for l in (git("config", "-z", "--get-regexp", r"^(user|http|credential|url)\.|^core\.sshcommand$", cwd=C, check=False) or b"").decode().split("\0") if "\n" in l]
            for k, v in [*keys, ("remote.origin.url", git("config", "remote.origin.url", cwd=old).decode().strip()), ("remote.origin.fetch", f"+refs/heads/{RENDERS}:refs/remotes/origin/{RENDERS}"), ("remote.origin.promisor", "true"), ("remote.origin.partialclonefilter", "blob:none"), ("pack.window", "0")]: git("config", "--add", k, v, cwd=new)
            # Gigabytes, minutes: results are committed and sent meanwhile. An exclusive file does not wait for it, then it is done later.
            bring_waiting(None if missing else lambda: self.farm.stopping() or "an exclusive file is next" if self.farm.stopping() or self.farm.hush() else None)
            with lock("push"), self.adding.alone():
                if not missing and (S / "pushing.json").exists(): raise Cancelled("a push is not accounted for yet")
                wait = bring_waiting()                     # only what came since
                with inside(new):                          # and without what was sent since
                    gone = set(git("for-each-ref", "--format=%(refname)", "refs/farm/out/").decode().split()) - set(wait)
                    if gone: git("update-ref", "--stdin", input="".join(f"delete {r}\n" for r in gone).encode())
                if old == UP: UP.rename(worn)
                new.rename(UP)
                if old == C and wait: git("update-ref", "--stdin", input="".join(f"delete {r}\n" for r in wait).encode(), cwd=C, check=False)
            shutil.rmtree(worn, ignore_errors=True)
            log(f"pusher: a fresh repository for the pictures in {time.monotonic() - t:.0f} s, {len(wait)} waiting commits taken along")

    def bring(self, ids):
        """Files that are in the clone only, for commits of the old farm."""
        pack = git("pack-objects", "--stdout", "-q", input="".join(f"{i}\n" for i in ids).encode(), cwd=C)
        if ids: git("index-pack", "--stdin", input=pack, cwd=UP)

    def grown(self):
        """Time for renew(): over UP_GB of it was sent and can go, and half as much as still waits: all that waits is copied each time."""
        if self.adding.n: return False                  # a commit and its note belong together: size and notes are compared when none is under way
        with self.adding.alone():
            left = sum(sum(m["bytes"][m["up"]:]) if "bytes" in m else CHUNK * (len(m["parts"]) - m["up"]) for m, _ in self.waiting())
            return not (UP / "HEAD").exists() or disk(UP) - left > max(UP_GB * 2**30, left / 2) and not any("files" in m for m, _ in self.waiting()) and not (S / "pushing.json").exists()

    def order(self):
        """What goes up first: the ids in the file ORDER of this machine (~/surf-gpu-tools), then those in ORDER on claude/gpu-jobs,
        one per line, # for remarks. Anybody who queues jobs may write the second one. Everything else follows as before."""
        with inside(C):
            tip = rev(f"origin/{QUEUE}")
            if self.seen[0] != tip: self.seen = tip, (show(f"{tip}:ORDER") or "") if tip else ""
        ids = [l.split("#")[0].strip().removesuffix(".json") for l in ((read(T / "ORDER") or "") + "\n" + self.seen[1]).splitlines()]
        return {id: i for i, id in reversed(list(enumerate(i for i in ids if i)))}

    def waiting(self):
        found, first = [(read_json(p), p) for p in (S / "spool").glob("*.json")], self.order()
        return sorted(((m, p) for m, p in found if isinstance(m, dict) and m.get("parts")), key=lambda x: (first.get(x[0]["id"], len(first)), x[0]["id"][:3], x[0]["at"], x[0]["id"]))

    def wanted(self, id):
        """Do its pictures go up? What is on the branch stays there for good, and who queues here sees them in out/<id>. So only when the
        file says so, when it was not submitted on this machine, or after farm.py send."""
        if setting("PICS") or id in (read(T / "UPLOAD") or "").split(): return True
        with inside(C):
            text = show(f"origin/{QUEUE}:jobs/{id}.json")
            if text is None: text = (self.farm.known().get(id) or {}).get("text") or ""        # submitted here, not on the branch yet
            try: said = json.loads(text)
            except ValueError: said = None
            if isinstance(said, dict) and isinstance(said.get("upload"), bool): return said["upload"]
            by = (git("log", "-1", "--diff-filter=A", "--format=%s", f"origin/{QUEUE}", "--", f"jobs/{id}.json", check=False) or b"").decode().strip()
        return bool(by) and f"(submitted on {self.farm.worker})" not in by

    def spare(self):
        """Once, before the first push: what waits from before that rule goes up without its pictures too."""
        for m, _ in self.waiting():
            out = OUTS / m["id"]
            if "files" in m or not out.is_dir() or (out / "PICTURES.txt").exists() or self.wanted(m["id"]): continue
            self.add(m["id"], out, m.get("run"), pictures=False)
            with inside(UP):
                old = [r for r in git("for-each-ref", "--format=%(refname)", self.refs(m["id"])).decode().split() if rev(r) in m["parts"]]
                if old: git("update-ref", "--stdin", input="".join(f"delete {r}\n" for r in old).encode())
            log(f"{m['id']}: its pictures stay here, the numbers go up")

    def add(self, id, out, run=None, pictures=None):
        if pictures is None: pictures = self.wanted(id)
        what, where = summary(out), "the Mac's GPU" if self.farm.kind == "metal" else f"{self.farm.worker} ({self.farm.kind})"
        parts, weights, size = [[]], [0], 0
        for _, rel, n in our_files(out, pictures):
            if size >= CHUNK: parts.append([]); weights.append(0); size = 0
            parts[-1].append(rel); size += n; weights[-1] += n
        if not parts[0]: raise JobFault("nothing to publish")
        name = lambda i: f", last part ({what})" if i == len(parts) else f", part {i} ({what})"
        text = [f"Renders: {id} on {where}{name(i) if len(parts) > 1 else f' ({what})'}\n\n{CO}\n" for i in range(1, len(parts) + 1)]
        at = stamp()
        if not (UP / "HEAD").exists(): self.renew()
        with self.adding, inside(UP):                   # side by side: until 2 Jan 2027 a job of 780 MB held all the others up for minutes
            made = commits([(f"{self.refs(id)}{at.replace(':', '')}-{i}", None, t, {f"renders/{id}/{rel}": out / rel for rel in p}) for i, (p, t) in enumerate(zip(parts, text), 1)])
            point("committed")
            with self.mu:
                ups = read_json(S / "uploaded.json", {})
                if ups.pop(id, None): write(S / "uploaded.json", json.dumps(ups, indent=0))      # an earlier run of this file
                write(S / "spool" / f"{id}.json", json.dumps({"id": id, "run": run, "at": at, "up": 0, "parts": made, "bytes": weights, "text": text, "what": what}))
        return len(parts)

    def adopt(self):
        """Commits that farm.sh made and pusher.sh did not send."""
        old = rev("refs/heads/farm-renders"); base = rev(f"origin/{RENDERS}"); known = read(S / "adopted") or ""
        if not old or not base or old == known.strip() or ancestor(old, base): return
        todo = []
        for c in git("rev-list", "--reverse", "--no-merges", f"{base}..{old}").decode().split():
            rows = git("diff-tree", "-r", "-z", "--root", "--no-commit-id", "--no-renames", c).decode(errors="surrogateescape").split("\0")
            files = {path: (head.split()[3] if head.split()[4] != "D" else None) for head, path in zip(rows[::2], rows[1::2])}
            if files and all(p.startswith("renders/") for p in files): todo.append((c, files, git("log", "-1", "--format=%B", c).decode()))
        log(f"adopting {len(todo)} commits of the old farm that were not sent")
        if not (UP / "HEAD").exists(): self.renew()
        self.bring({v for _, files, _ in todo for v in files.values() if v})
        for i, (c, files, text) in enumerate(todo):
            write(S / "spool" / f"0-old-{i:04d}.json", json.dumps({"id": f"0-old-{i:04d}", "at": stamp(), "up": 0, "parts": [c], "text": [text], "what": "", "files": files}))
        write(S / "adopted", old)

    def pieces(self, todo):
        """The next push: parts of one or more files in their order, about self.room bytes together, a part that is larger in
        pieces. [{m, p, i, files, upto, more, title, text, bytes}]"""
        picked, size = [], 0
        for m, p in todo:
            for i in range(m["up"], len(m["parts"])):
                if "files" not in m and not rev(m["parts"][i]):       # a note without its commit must not hold up the others
                    if picked: return picked
                    log(f"{m['id']}: its commit is gone, made again from {OUTS / m['id']}"); p.unlink()
                    if (OUTS / m["id"]).is_dir(): self.add(m["id"], OUTS / m["id"], m.get("run"))
                    return []
                all_ = list((m.get("files") or listing(m["parts"][i])).items()); begun = m.get("sent", 0) if i == m["up"] else 0; weight = weigh(v for _, v in all_ if v)
                files, mine, upto = {}, 0, begun
                for path, v in all_[begun:]:
                    if (picked or files) and size + mine + weight.get(v, 0) > self.room: break
                    files[path] = v; mine += weight.get(v, 0); upto += 1
                if not files and all_[begun:]: return picked
                more, title, text = upto < len(all_), m["text"][i].split("\n")[0], m["text"][i]
                if more:                               # the last piece has the part's own title: "last part" is said only when everything is up
                    note, tail = f", files {begun + 1} to {upto} of {len(all_)}", f" ({m['what']})"; head = title[:-len(tail)] if m["what"] and title.endswith(tail) else title
                    title = head.replace(", last part", f", part {i + 1}") + note + title[len(head):]; text = f"{title}\n\n{CO}\n"
                if i == 0 and not begun and "files" not in m: files = {f"renders/{m['id']}": None, **files}     # a file that ran before leaves nothing behind
                picked.append({"m": m, "p": p, "i": i, "files": files, "upto": upto, "more": more, "title": title, "text": text, "bytes": mine}); size += mine
                if more or size >= self.room or len(picked) >= 40: return picked
        return picked

    @pictures
    def one(self):
        """One push. False when there is nothing to send."""
        if not (UP / "HEAD").exists(): self.renew()
        elif not self.renewing and not self.farm.hush() and self.grown(): self.renew_beside()
        with lock("push"): return self.send()

    def renew_beside(self):
        """renew() in a thread of its own: until 2 Jan 2027 nothing was sent meanwhile, 27 minutes of 3 hours."""
        self.renewing = True
        def go():
            try: self.renew()
            except (Cancelled, Machine, Net, OSError) as e: log(f"pusher: the fresh repository comes later: {str(e)[:160]}"); shutil.rmtree(UP.with_name("up.new.git"), ignore_errors=True); self.farm.stop.wait(min(60, POLL * 3))
            except Exception: log("pusher: " + traceback.format_exc().replace("\n", " | ")); self.farm.stop.wait(min(60, POLL * 3))
            finally: self.renewing = False; self.farm.wake.set()
        threading.Thread(target=go, name="renew", daemon=True).start()

    @pictures
    def send(self):
        if (S / "pushing.json").exists(): fetch(RENDERS, timeout=1800, cancel=self.cancel); self.book()     # killed or cut off in the middle: did it arrive?
        with self.mu: todo = self.waiting()
        if not todo: return False
        todo_parts = sum(len(x["parts"]) - x["up"] for x, _ in todo); push_ = self.pieces(todo)
        if not push_: return True
        size = sum(x["bytes"] for x in push_); self.size = size; start = time.monotonic(); self.address = address()
        if not rev(f"origin/{RENDERS}"): fetch(RENDERS, timeout=1800, cancel=self.cancel, depth=1)      # else only when a push says that it moved
        tree = lambda c: git("rev-parse", f"{c}^{{tree}}")
        for _ in range(8):
            tip = at = rev(f"origin/{RENDERS}"); notes = []
            for x in push_:
                new = commits([("refs/farm/upload", at, x["text"], x["files"])])[0]; x["new"] = not (at and tree(new) == tree(at))      # else it is there already
                if x["new"]: at = new
                notes.append({"id": x["m"]["id"], "parts": x["m"]["parts"], "i": x["i"], "upto": x["upto"], "more": x["more"], "head": at})
            write(S / "pushing.json", json.dumps({"head": at, "pieces": notes}))
            if at == tip or push(at, RENDERS, timeout=max(90, size / 30_000), cancel=self.cancel): break
            fetch(RENDERS, timeout=1800, cancel=self.cancel)
        else: raise Net(f"{RENDERS} moves too fast")
        point("sent"); took = time.monotonic() - start; self.book()
        for k, x in enumerate(push_):
            if x["new"]: log(f"pusher: pushed {x['title'].replace(' on the Mac' + chr(39) + 's GPU', '')[:70]} " + (f"in {took:.0f} s, {size / 1e6:.1f} MB ({todo_parts - sum(not y['more'] for y in push_)} to go)" if k == len(push_) - 1 else "with the next"))
        # As much as the line carries in AIM seconds, at most four times as much as now. A push that was small for want of more says nothing against larger ones.
        fits = size / max(took, .1) * AIM; self.room = min(PUSH_MAX, max(fits, self.room if took < AIM else 0), max(self.room, size) * 4)
        return True

    def cancel(self):
        """Why a transfer should end: the farm stops, or the Mac has another address, and the old connection would hang until its time is up."""
        now = address()
        return self.farm.stopping() or (f"the address changed from {self.address} to {now}" if self.address and now and now != self.address else None)

    def book(self):
        """Note what the last push brought up, if it did. Safe to do twice."""
        b = read_json(S / "pushing.json", {}); there = b.get("head") and ancestor(b["head"], f"origin/{RENDERS}"); done = []
        for x in b.get("pieces", []) if there else []:
            with self.mu:
                p = S / "spool" / f"{x['id']}.json"; now = read_json(p)
                if not now or now.get("parts") != x["parts"] or now["up"] != x["i"]: continue             # published again meanwhile, or noted already
                if x["more"]: now["sent"] = x["upto"]; write(p, json.dumps(now)); continue
                now["up"] = x["i"] + 1; now.pop("sent", None)
                if now["up"] < len(now["parts"]): write(p, json.dumps(now)); continue
                if "files" not in now:
                    self.farm.state.op("note", x["id"], uploaded=True, commit=x["head"])
                    ups = read_json(S / "uploaded.json", {}); ups[x["id"]] = {"commit": x["head"], "at": stamp()}; write(S / "uploaded.json", json.dumps(ups, indent=0))
                p.unlink(missing_ok=True); point("all sent"); done.append(x)
        for x in done:
            git("update-ref", "--stdin", input="".join(f"delete {r}\n" for r in git("for-each-ref", "--format=%(refname)", self.refs(x["id"])).decode().split()
                                                       if rev(r) in x["parts"]).encode(), check=False)
        (S / "pushing.json").unlink(missing_ok=True)

    def loop(self):
        spared = False
        while not self.farm.stop.is_set():
            try:
                self.sending = True                        # first said, then looked: the farm does it the other way round
                if self.farm.hush():
                    self.sending = False
                    if self.farm.alone_next: self.farm.wake.set()
                    self.farm.stop.wait(1); continue
                if not spared: self.spare(); spared = True
                more = self.one(); self.fails = 0; self.sending = False
                if self.down: log("pusher: the remote takes our pictures again"); self.down = None
                if not more: self.farm.stop.wait(min(POLL, 2))
            except (Net, Machine, Cancelled) as e:
                self.sending = False                       # nothing is under way while it waits for the next try
                if self.farm.stop.is_set(): return
                self.fails += 1; self.down = str(e)[:200]
                if WEAK.search(str(e)): self.room = max(1, min(self.room, self.size or self.room) / 2)        # got through, but not in time: no connection at all says nothing about the size
                log(f"pusher: push failed, try {self.fails}: {self.down}")
                self.farm.stop.wait(min(120, POLL * 3 * self.fails))
            except Exception: self.sending = False; log("pusher: " + traceback.format_exc().replace("\n", " | ")); self.farm.stop.wait(10)


# ---------- the farm ----------
class Run:
    def __init__(self, q): self.q, self.id, self.stage, self.since, self.t0, self.cancel, self.gpu, self.total, self.why, self.sure = q, q["id"], "claim", stamp(), time.monotonic(), None, None, q["total"], [], False; self.key, self.most, self.more = uuid.uuid4().hex[:12], 0, False; self.beside = []
    out = property(lambda r: OUTS / r.id)

FAULTS = [("disk", r"ENOSPC|No space left on device"),
          ("chrome", r"no hardware adapter here|Failed to launch|browserType\.launch\w*: |Executable doesn't exist|Timed out .* waiting for the browser"),
          ("net", r"Could not resolve host|unable to access 'https?:|Connection reset by peer|ENETUNREACH|ENOTFOUND"),
          ("other", r"EMFILE|ENFILE|\bEAGAIN\b|Cannot allocate memory|Resource temporarily unavailable")]

class Farm:
    def __init__(self):
        for d in (S / "running", S / "spool", S / "requests", S / "slots", INBOX, OUTS, WT): d.mkdir(parents=True, exist_ok=True)
        DONE.touch()
        self.kind = ENV.get("KIND") or ("metal" if sys.platform == "darwin" else "cpu")
        name = ENV.get("WORKER") or (read(S / "worker") or "").strip()
        if not NAME.fullmatch(name): name = f"{'mac' if sys.platform == 'darwin' else 'linux'}-{self.kind}-{uuid.uuid4().hex[:4]}"
        write(S / "worker", name + "\n"); self.worker, self.born = name, stamp()
        self.mu, self.wake, self.stop = threading.RLock(), threading.Event(), threading.Event()
        self.running, self.queue, self.metas, self.finished, self.seen_at = {}, {}, {}, set(), {}
        self.tips, self.read_at, self.finished_then, self.kit_at = {}, None, set(), None; self.local, self.listed, self.posted = {}, set(), set()
        self.tries = read_json(S / "tries.json", {}); self.holding = None; self.others_first = False
        self.chrome_sick = None; self.gpu = []; self.page = ""; self.offline = None; self.last_probe = self.npm_after = -1e9; self.repacking = False
        self.state, self.uploads = State(self), Uploads(self); self.last_clean = time.monotonic(); self.last_look = -1e9
        self.cleaning, self.over, self.weights, self.spared, self.alone_next = False, False, {}, set(), False

    def runs(self):
        with self.mu: return list(self.running.values())
    def stopping(self): return "stop" if self.stop.is_set() else None

    def note(self):
        """This worker, for everybody to read. No path, no host name: the repository is public."""
        g = [u for t, u in self.gpu if time.monotonic() - t < 600]
        return {"name": self.worker, "kind": self.kind, "since": self.born, "beat": stamp(), "free_gb": round(free_gb()), "gpu_now": g[-1] if g else None, "gpu_10min": round(sum(g) / len(g)) if g else None,
                "hold": "stopped" if self.stop.is_set() else self.holding,
                "running": [{"id": r.id, "since": r.since, "stage": r.stage, "done": self.progress(r), "total": r.total,
                             "large": r.q["large"], "exclusive": r.q["exclusive"]} for r in self.runs()],
                "uploading": [{"id": m["id"], "up": m["up"], "parts": len(m["parts"])} for m, _ in self.uploads.waiting()], "upload_trouble": self.uploads.down}

    def progress(self, r):
        if r.stage not in ("claim", "prepare"): r.most = max(r.most, len(read_json(r.out / "results.json", {}).get("jobs", [])))     # half written counts as 0
        return r.most

    # ----- done.txt: one id per line, as farm.sh kept it. People edit it too: an id taken out runs again, one added is skipped.
    def done_lines(self, path=DONE): return list(dict.fromkeys(l.strip() for l in (read(path) or "").splitlines() if l.strip()))

    def add_done(self, ids):
        with done_lock():
            text = read(DONE) or ""; new = [i for i in ids if i not in text.split()]
            if new:
                with open(DONE, "a") as f: f.write(("" if text.endswith("\n") or not text else "\n") + "".join(i + "\n" for i in new)); f.flush(); os.fsync(f.fileno())

    def merge_done(self):
        """Bring done.txt and done/ on the branch together. done.seen: what the branch had the last time."""
        with self.mu:                                  # no file may finish between the reading and the result
            docs = self.state.view().all("done"); here, there = set(self.done_lines()), set(docs); seen = set(self.done_lines(S / "done.seen")) if self.state.tip else set()
            asked = {(o.kind, o.id) for o in self.state.ops}; many = max(20, len(seen) // 2)
            if len(seen - here) > many: log(f"done.txt lost {len(seen - here)} of {len(seen)} files at once: taken for damage, put back"); self.add_done(sorted(seen)); here |= seen
            gone = {i for i in seen & here if i not in there and ("done", i) not in asked}
            if len(gone) > many: log(f"{STATE} lost {len(gone)} finished files at once: taken for damage, put back")
            elif gone: log("run again, asked for elsewhere:", *sorted(gone)); drop_done(gone); here -= gone
            again = (seen - here) & there              # taken out of done.txt, by hand or by requeue
            for i in again:
                if ("undone", i) not in asked: log(f"{i}: run again"); self.state.op("undone", i); self.forget(i)
            new = [i for i in here - there if ("done", i) not in asked]; ended = read_json(S / "ended.json", {}) if new else {}
            for i in new: self.state.op("done", i, **(ended.get(i) or {"worker": self.worker, "result": "before this farm, or by hand"}))
            ups = read_json(S / "uploaded.json", {})       # all its pictures are up, but a kill came before that was noted
            for i in there - again:
                if i in ups and not (v := docs[i]).get("uploaded") and v.get("worker") == self.worker and ("note", i) not in asked: self.state.op("note", i, uploaded=True, commit=ups[i]["commit"])
            self.add_done(sorted(there - here - again))
            if there != seen: write(S / "done.seen", "".join(i + "\n" for i in sorted(there)))
            self.finished = (here | there) - again

    def forget(self, id):
        with self.mu: self.seen_at.pop(id, None); e = read_json(S / "ended.json", {}); e.pop(id, None); write(S / "ended.json", json.dumps(e, indent=0))
        self.tried(id, None)

    def tried(self, id, t):
        with self.mu:
            if t: self.tries[id] = t
            elif not self.tries.pop(id, None): return
            write(S / "tries.json", json.dumps(self.tries))

    # ----- the queue
    def read_queue(self):
        tip = self.tips.get(QUEUE)
        if not tip or tip == self.read_at and not (self.finished_then - self.finished): return          # as it was, and nothing to run again
        found = {p[5:-5]: s for p, s in listing(tip, "jobs/").items() if p.count("/") == 1 and p.endswith(".json")}; self.listed = set(found)
        new = {s for i, s in found.items() if (i, s) not in self.metas and i not in self.finished}
        texts = blobs(new)
        for i, s in found.items():
            if s not in new: continue
            if not NAME.fullmatch(i): log(f"jobs/{i}.json: a name for a job file has only letters, digits, . _ -"); self.metas[i, s] = None; continue
            try: q = describe(i, json.loads(texts[s]))
            except Exception as e: q = {"id": i, "total": 0, "pictures": 0, "large": False, "exclusive": False, "needs": ["cpu"], "kind": "broken", "bad": str(e)[:200]}   # runs, fails, and says why
            q["text"] = texts[s]; self.metas[i, s] = q
        self.queue = {i: q for i, s in found.items() if (q := self.metas.get((i, s)))}; self.read_at, self.finished_then = tip, set(self.finished)

    def read_inbox(self):
        """The files of farm.py submit: known at once. They leave the inbox when the branch has them."""
        found = {}
        for p in sorted(INBOX.glob("*.json")):
            i = p.stem
            if i in self.listed: p.unlink(missing_ok=True); self.posted.discard(i); continue
            if i in self.local: found[i] = self.local[i]; continue
            try:
                text = p.read_bytes()
                try: q = describe(i, json.loads(text))
                except Exception as e: q = {"id": i, "total": 0, "pictures": 0, "large": False, "exclusive": False, "needs": ["cpu"], "kind": "broken", "bad": str(e)[:200]}
                q["text"] = text; found[i] = q; log(f"{i}: submitted here")
            except OSError: continue                   # taken back just now
        self.local = found

    def known(self): return {**self.queue, **self.local}

    def post_inbox(self):
        """Puts submitted files on claude/gpu-jobs. Nothing waits for it."""
        trouble = None
        while not self.stop.wait(min(.5, POLL)):
            try:
                todo = {p.stem: p for p in INBOX.glob("*.json") if p.stem in self.local and p.stem not in self.posted}
                if not todo or self.offline: continue
                for _ in range(8):
                    tip = rev(f"origin/{QUEUE}"); have = listing(tip, "jobs/")
                    new = {f"jobs/{i}.json": self.local[i]["text"] for i in todo if f"jobs/{i}.json" not in have and i in self.local}
                    if not new or push(commits([("refs/farm/queue", tip, f"GPU jobs: {', '.join(sorted(todo))} (submitted on {self.worker})", new)])[0], QUEUE): self.posted |= set(todo); trouble = None; break
                    fetch(QUEUE, timeout=60)           # somebody else queued a file meanwhile
            except Exception as e:
                if not trouble: log(f"submitted files are not on {QUEUE} yet: {brief(e, 200)}")
                trouble = e; self.stop.wait(POLL)

    def waiting(self):
        now, v, out = time.monotonic(), self.state.view(), []
        busy = {r.id for r in self.runs()}
        for i, q in self.known().items():
            if i in self.finished or i in busy or not set(q["needs"]) <= caps(self.kind): continue
            if (self.tries.get(i) or {}).get("after", 0) > time.time() or self.state.held(v.get(f"claims/{i}.json")): continue
            out.append({"id": i, "exclusive": q["exclusive"], "small": q.get("small"), "since": self.seen_at.setdefault(i, now)})
        return out

    # ----- one job file, in its own thread
    def work(self, r):
        try: self.file(r)
        except Lost as e: log(f"{r.id}: not ours ({e})"); self.unmark(r)
        except Cancelled as e:
            log(f"{r.id}: stopped ({e}), runs again later")
            if str(e) == "claim lost": self.unmark(r)
            else: self.state.op("release", r.id)
        except Exception as e:
            if not isinstance(e, (Machine, Net, OSError)): log(f"{r.id}: " + traceback.format_exc().replace("\n", " | "))
            try: self.again(r, e if isinstance(e, Machine) else Machine("net" if isinstance(e, Net) else "disk" if getattr(e, "errno", 0) == 28 else "other", f"{type(e).__name__}: {e}"))
            except Exception as e2: log(f"{r.id}: {type(e2).__name__}: {e2}; runs again later"); self.state.op("release", r.id); self.tries[r.id] = {**(self.tries.get(r.id) or {"n": 0}), "after": time.time() + BACKOFF}
        finally:
            with self.mu:
                self.running.pop(r.id, None)
                if r.q["exclusive"]: self.others_first = True
            self.wake.set()

    def file(self, r):
        claim = self.state.op("claim", r.id); old = read_json(S / "running" / f"{r.id}.json", {})
        res = read_json(r.out / "results.json", {})                            # it ran before a stop: only publish
        ran = r.out.exists() and (old.get("stage") in ("shaders", "commit") or old.get("stage") == "pictures" and bool(res.get("finished"))
                                  and r.q["kind"] == "pictures" and not old.get("more") and all(j.get("ok") for j in res["jobs"]))
        if ran: r.why, r.key = old.get("why", []), old.get("run"); log(f"{r.id}: ran already, publishing")
        else:
            try: self.render(r, claim)
            except JobFault as e: self.need(r, claim); self.fail(r, str(e))
        self.need(r, claim)
        if time.time() - self.state.last_push > CLAIM_TTL / 2: self.need(r, self.state.op("claim", r.id))   # cut off for long: is it still ours?
        self.at(r, "shaders"); self.shaders_of(r)
        self.at(r, "commit"); self.publish(r)

    def need(self, r, claim):
        """Wait until the claim is on the remote."""
        while not claim.event.wait(.2):
            if self.stop.is_set(): self.state.withdraw(claim); raise Cancelled("stop")
            if self.state.down_since and time.monotonic() - self.state.down_since > max(3, POLL): self.state.withdraw(claim); raise Machine("net", "the claim could not be pushed")
        if claim.result != "ok": raise Lost(claim.result)
        r.sure = True

    def at(self, r, stage, p=None):
        r.stage = stage; write(S / "running" / f"{r.id}.json", json.dumps({"stage": stage, "run": r.key, "why": r.why, "more": r.more, "pid": p.pid if p else None, "cmd": " ".join(map(str, p.args)) if p else None}))
    def unmark(self, r): (S / "running" / f"{r.id}.json").unlink(missing_ok=True)

    def spawn(self, r, cmd, to, cwd, env=None, limit=FILE_LIMIT, note=True):
        with open(to, "ab") as f:
            return call(cmd, cwd=cwd, env=env, to=f, timeout=limit, cancel=lambda: r.cancel or self.stopping(), started=(lambda p: self.at(r, r.stage, p)) if note else None)[0]

    def fail(self, r, why):
        """FAILED.txt for the builders, who cannot see this machine."""
        r.why.append(why); (r.out / "logs").mkdir(parents=True, exist_ok=True)
        tail = "\n".join((read(r.out / "logs/farm-run.log") or "").splitlines()[-80:])
        write(r.out / "FAILED.txt", f"{r.id}: " + "\n".join(r.why) + f"\n\n--- last 80 lines of logs/farm-run.log ---\n{tail}\n"); log(f"{r.id} FAILED: {brief(why, 300)}")

    def render(self, r, claim):
        out, logs = r.out, r.out / "logs"
        if out.exists(): out.rename(OUTS / f"{r.id}.prev-{time.time():.0f}")
        logs.mkdir(parents=True); self.at(r, "prepare"); n = setting("JOBS"); log(f"start {r.id} (JOBS {n})")
        (OUTS / f"{r.id}.json").write_bytes(r.q["text"])                          # the job file as it was when it ran
        try: raw = json.loads(r.q["text"])
        except ValueError as e: raise JobFault(f"jobs/{r.id}.json is not JSON: {e}")
        wc, ck, rest = split(raw); r.more = bool(ck)                              # something comes after the pictures
        self.fetch_builds(r, [*wc, *ck, *gates(raw), *(str(j["build"]) for j in expand(rest) if j.get("build"))])
        notes = []; add = translations_needed(rest, ck, notes); write(logs / "prepare.log", "".join(x + "\n" for x in notes))
        if add: log(f"{r.id}: shaders out of date, translating first: {' '.join(a['build'] for a in add)}")
        self.need(r, claim); point("claimed")
        for k, b in enumerate(wc, 1): self.wavecheck(r, b, "wc" if k == 1 else f"wc-{k}")
        if rest or add:
            run = add + rest if isinstance(rest, list) else {**(rest or {}), "jobs": add + (rest or {"jobs": []})["jobs"]}
            write(OUTS / f"{r.id}.jobs.json", json.dumps(run, indent=1)); r.total = len(expand(run)); self.pictures(r, n)
        if ck: self.checks(r, ck)
        if gates(raw): self.gate(r, gates(raw))

    def fetch_builds(self, r, names):
        """Every build of the file, by name. run.js then needs no fetch (FETCH=0)."""
        shas = {b for b in names if re.fullmatch(r"[0-9a-fA-F]{7,40}", b)}; branches = set()
        for b in set(names) - shas:
            n = re.sub(r"^(?:refs/remotes/)?origin/", "", b); n = re.split(r"[~^:]", n)[0]
            if not n.startswith("HEAD") and re.fullmatch(r"[\w][\w./-]*", n): branches.add(n)
        if any(not rev(s) for s in shas): branches |= {"gpu/*", KITS, "main"}
        missing = fetch(*branches, cancel=lambda: r.cancel or self.stopping()) if branches else []
        for s in shas:
            if len(s) == 40 and not rev(s): call([*GIT, "-C", C, "fetch", "-q", "--no-tags", "--no-write-fetch-head", "origin", s], env=GIT_ENV, timeout=300)
        for b in missing: log(f"{b}: no such branch on the remote")

    def say_beside(self, r):
        if r.beside:                                       # the farm cannot keep others still, but it can say that they were not
            most = {k: max(b.get(k, 0) for b in r.beside) for k in {k for b in r.beside for k in b}}; loud = {k: v for k, v in most.items() if v >= 50 and k != "other programs"}
            log(f"{r.id}: " + ("beside it, from outside the farm (at most, % of one core): " + ", ".join(f"{k} {v}" for k, v in sorted(loud.items(), key=lambda x: -x[1])) + "; when: logs/beside.log" if loud else "nothing of weight ran beside it"))

    def pictures(self, r, n):
        out = r.out; to = out / "logs/farm-run.log"; py = T / "venv/bin/python"; r.gpu = []; self.at(r, "pictures"); t = time.monotonic()
        env = dict(ENV, OUT=str(out), JOBS=str(n), PYTHON=str(py if py.exists() else "python3"), FETCH="0", SLOTS=ENV.get("SLOTS") or str(S / "slots"), PRIO=r.id,
                   GPU_SLOTS=str(setting("GPU_SLOTS") or n), CPU_SLOTS=str(setting("CPU_SLOTS") or os.cpu_count() or 4), WEBP=str(setting("WEBP")))
        if self.kind != "cpu": env.update(GPU="1", CHROME=ENV.get("CHROME", "chrome"))
        rc = self.spawn(r, ["node", "run.js", OUTS / f"{r.id}.jobs.json"], to, R, env); point("ran"); g, r.gpu = r.gpu, None
        log(f"run {r.id} rc={rc} in {time.monotonic() - t:.0f} s, GPU busy " + (f"{sum(g) / len(g):.0f}% mean, {max(g)}% max" if g else "not measured"))
        self.say_beside(r)
        for b in read_json(out / "results.json", {}).get("builds", {}).values():
            if str(b.get("dir") or "").startswith("research/lab/render/cache/wt/"): self.used(K / b["dir"])
        if rc == 0: return
        text = read(to) or ""; res = read_json(out / "results.json", {}); bad = [j for j in res.get("jobs", []) if not j.get("ok")]
        if rc < 0 or rc in (137, 143): raise Machine("killed", f"run.js was killed (signal {-rc if rc < 0 else rc - 128})")
        if rc == 124: return self.fail(r, f"stopped after {FILE_LIMIT:.0f} s")
        says = text + "\n".join([json.dumps([{k: v for k, v in j.items() if k != "files"} for j in bad]), *((read(out / "logs" / (str(j.get("name")).replace("/", "_") + ".log")) or "")[-4000:] for j in bad)])
        for kind, pattern in FAULTS:
            if found := line_with(pattern, says): raise Machine(kind, f"run.js rc={rc}: {found}")
        if not res: self.fail(r, f"run.js rc={rc}, no results.json: {line_with('error|two jobs|usage|cannot|not found|unknown build', text, re.I)}")
        else: self.fail(r, f"run.js rc={rc} (results.json written; see logs/)")

    # ----- checkouts of our own, ~/surf-gpu-work/wt/<name>, one user at a time
    def worktree(self, name, commit):
        d = WT / re.sub(r"[^\w.-]", "_", name); self.used(d)
        for i in range(3):
            if not (d / ".git").exists():
                with lock("worktrees"): self.checkout(d, commit)
            try: unlock_index(d); git("checkout", "-q", "--detach", "-f", commit, cwd=d); git("clean", "-qfd", "web/gpu", "research/lab/gpu", cwd=d); break
            except Machine as e:
                if e.kind == "disk" or i == 2: raise
                log(f"{d.name}: checkout broken, made again: {str(e)[:160]}"); shutil.rmtree(d, ignore_errors=True)
        (d / "data/raw").mkdir(parents=True, exist_ok=True)
        if (C / "data/today.json").exists(): shutil.copy2(C / "data/today.json", d / "data/today.json")
        if (C / "data/raw").is_dir(): shutil.copytree(C / "data/raw", d / "data/raw", dirs_exist_ok=True)
        return d

    def checkout(self, d, commit):
        """A new one, where it can as a clone of its neighbour (render/checkout.js): 3 MB instead of 90."""
        tool = R / "checkout.js"; shutil.rmtree(d, ignore_errors=True)
        if tool.exists() and call(["node", tool, C, d, commit, WT, R / "cache/wt"], env=GIT_ENV, timeout=300)[0] == 0: return
        shutil.rmtree(d, ignore_errors=True); git("worktree", "add", "-q", "-f", "--detach", d, commit)

    def used(self, path):
        with lock("used"):
            u = read_json(S / "worktrees.json", {}); u[str(path)] = stamp(); write(S / "worktrees.json", json.dumps(u, indent=0))
            if (Path(path) / ".git").is_file(): os.utime(Path(path) / ".git")

    # ----- shaders onto their gpu/* branch
    def shaders_of(self, r):
        """Every ok translation of a gpu/* build in results.json, several branches at once."""
        checked = {b["build"] for b in (read_json(r.out / "checks.json", {})).get("builds", [])}; todo = {}
        for j in read_json(r.out / "results.json", {}).get("jobs", []):
            m = GPU_BRANCH.fullmatch(str(j.get("build") or ""))
            if j.get("type") == "translate" and j.get("ok") and m and f"gpu/{m[1]}" not in checked: todo[m[1]] = (r.out / j["out"], j.get("sha") or "")
        if todo:
            with ThreadPoolExecutor(4) as pool:
                for f in [pool.submit(self.shaders, r, n, file, sha, f"check-{n}.log") for n, (file, sha) in todo.items()]: f.result()

    def shaders(self, r, n, file, sha, ocean_log, compile_log=None):
        """Commit shaders.json onto gpu/<n> when ocean_check passes there; with compile_log, compile_check beside it."""
        row = {"build": f"gpu/{n}", "commit": None, "translated": bool(file), "shaders_commit": None, "programs": None}; path = "web/gpu/shaders.json"
        with lock("wt:" + n):
            for i in range(6):
                if fetch(f"gpu/{n}"): log(f"{r.id}: gpu/{n} is gone"); return row
                tip = rev(f"origin/gpu/{n}"); wt = self.worktree(n, tip); row["commit"] = row["commit"] or tip
                if file: shutil.copyfile(file, wt / path)
                made = read_json(wt / path, {}); row["programs"] = len(made["programs"]) if isinstance(made.get("programs"), dict) else max(0, len(made) - 1)
                same = git("diff", "--quiet", "--", path, cwd=wt, check=False) is not None
                if same and file: log(f"gpu/{n}: shaders.json already as translated")
                if same and not compile_log: return row
                # The branch may have moved since the translation: the check compares the file's source hash with the GLSL there.
                with ThreadPoolExecutor(2) as pool:
                    o = pool.submit(self.node_check, r, wt, wt / "engine/ocean_check.js", ocean_log, "Ocean checks passed")
                    if compile_log and "compile_check" not in row: row["compile_check"] = pool.submit(self.compile_check, r, wt, compile_log).result()
                    row["ocean_check"] = o.result()
                if not row["ocean_check"]["ok"]:
                    log(f"gpu/{n}: ocean_check failed{', shaders not committed' if not same else ''}: {row['ocean_check']['said'][:300]}"); git("checkout", "-q", "-f", "HEAD", "--", path, cwd=wt); return row
                if same: return row
                what = f"{row['programs']} programs, {(wt / path).stat().st_size // 1024} KB"
                git("commit", "-q", "-m", f"Shaders: translated on the Mac's GPU farm ({what}, from {sha[:7]})", "-m", CO, "--", path, cwd=wt); new = git("rev-parse", "HEAD", cwd=wt).decode().strip()
                if push(new, f"gpu/{n}", cancel=self.stopping): log(f"gpu/{n}: shaders pushed {new[:8]}"); point("shaders"); row["shaders_commit"] = new; return row
                log(f"gpu/{n}: the branch moved, checking again on its new state")
            raise Net(f"gpu/{n} moves too fast")

    def node_check(self, r, cwd, script, to, passed=None, env=None):
        to = r.out / "logs" / to; t = time.monotonic(); quick = R.parent / "farm" / {"ocean_check.js": "quick_ocean.js", "compile_check.js": "quick_compile.js"}.get(Path(script).name, "none")
        # The same assertions four times as fast, and the heavy programs side by side. Only the branch's own file, untouched, can say no.
        for cmd in ([["node", quick, script]] if quick.exists() else []) + [["node", script]]:
            to.unlink(missing_ok=True); rc = self.spawn(r, cmd, to, cwd, env, limit=1800, note=False)
            said = [l for l in (read(to) or "").splitlines() if l.strip()]; ok = rc == 0 and (passed is None or any(passed in l for l in said))
            if ok or rc < 0 or said and re.fullmatch(r"\d+ of \d+ programs failed", said[-1]): break      # quick_compile.js has measured those again alone, by the branch's own check()
        if rc < 0: raise Machine("killed", f"{Path(script).name} was killed (signal {-rc})")
        why = next((l for l in said if re.search(r"Error", l)), None) if not ok else None
        return {"ok": ok, "seconds": round(time.monotonic() - t, 1), "log": f"logs/{to.name}", "said": (why or (said[-1] if said else f"exit {rc}"))[:300]}

    def compile_check(self, r, wt, to):
        """The build's own compile_check.js, or the kit's; it has to know this system (/proc exists only on Linux)."""
        fits = [p for p in (wt / "research/lab/gpu/compile_check.js", K / "research/lab/gpu/compile_check.js") if (t := read(p)) and (sys.platform != "darwin" or "darwin" in t)]
        if not fits: return {"ok": None, "seconds": 0, "log": None, "said": f"not run: no compile_check.js for {sys.platform}, neither in the build nor in the kit"}
        mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; env = dict(ENV, NODE_PATH=str(R / "node_modules"))
        if os.path.exists(mac): env.setdefault("CHROME", mac)
        env.setdefault("COMPILE_JOBS", "3"); env.setdefault("COMPILE_KEPT", str(S / "compiled"))      # programs at a time; verdicts kept
        # Another copy than the build's own reads the build's shaders.json by its path.
        tool = fits[0] if fits[0].is_relative_to(wt) else Path(shutil.copy2(fits[0], wt / "research/lab/gpu/compile_check.farm.js"))
        return self.node_check(r, wt, tool, to, "programs compile within", env)

    def checks(self, r, builds):
        """{"type": "check"}: is this candidate fit to ship, without a picture."""
        self.at(r, "checks"); made = {}; res = read_json(r.out / "results.json", {})
        for j in res.get("jobs", []):
            if j.get("type") == "translate" and (m := GPU_BRANCH.fullmatch(str(j.get("build")))): made[m[1]] = j
        def one(b):
            m = GPU_BRANCH.fullmatch(b)
            if not m: self.fail(r, f"check: build must be a gpu/* branch, not '{b}'"); return {"build": b, "ok": False, "said": "not a gpu/* branch"}
            j = made.get(m[1])
            if j and not j.get("ok"): self.fail(r, f"check of {b}: the translation failed"); return {"build": f"gpu/{m[1]}", "ok": False, "said": "the translation failed, see logs/"}
            row = self.shaders(r, m[1], r.out / j["out"] if j else None, (j or {}).get("sha") or "", f"ocean_check-{m[1]}.log", f"compile_check-{m[1]}.log")
            if "ocean_check" not in row: self.fail(r, f"check: {b} is not on the remote"); return {**row, "ok": False}
            oks = [row["ocean_check"]["ok"], row["compile_check"]["ok"]]; return {**row, "ok": False if False in oks else None if None in oks else True}
        with ThreadPoolExecutor(2) as pool: rows = list(pool.map(one, dict.fromkeys(builds)))
        write(r.out / "checks.json", json.dumps({"ok": False if any(x["ok"] is False for x in rows) else None if any(x["ok"] is None for x in rows) else True, "builds": rows}, indent=1))
        log(f"{r.id}: {summary(r.out)}")

    def forecast(self, wt):
        """The newest forecast on this machine into a checkout: the clone's, or that of the folder named in the file FORECAST (a data/ that somebody keeps up to date)."""
        have = [d for d in (C / "data", Path((read(T / "FORECAST") or "").strip() or C / "data")) if (d / "raw/latest.json").exists()]
        if not have: return None
        d = max(have, key=lambda d: (d / "raw/latest.json").stat().st_mtime); shutil.rmtree(wt / "data/raw", ignore_errors=True); shutil.copytree(d / "raw", wt / "data/raw"); (wt / "data/today.json").unlink(missing_ok=True)
        return stamp((d / "raw/latest.json").stat().st_mtime)

    def gate(self, r, builds):
        """{"type": "gate"}: what GitHub does before it publishes. Its page check draws the 3D scene in software on all cores: 443 s beside a busy farm on 2 Jan 2027."""
        self.at(r, "gate"); rows = []; r.gpu = []
        for b in dict.fromkeys(builds):
            sha = rev(b) if re.fullmatch(r"[0-9a-fA-F]{7,40}", b) else rev("origin/" + re.sub(r"^origin/", "", b)) if b else None
            if not sha: rows.append({"build": b, "ok": False, "said": "no such commit here or on the remote"}); self.fail(r, f"gate: {b or 'no build'}: no such commit here or on the remote"); continue
            row = {"build": b[:12] if sha.startswith(b) else b, "commit": sha, "ok": False, "checks": {}, "lines": []}; rows.append(row); t = time.monotonic(); n = sha[:10]
            with lock("wt:gate"):
                wt = self.worktree("gate", sha); git("clean", "-qfd", cwd=wt); row["forecast"] = self.forecast(wt); env = dict(ENV, SURF_NAME="farm", SURF_NO_RUNS="1")
                mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
                if os.path.exists(mac): env.setdefault("CHROME", mac)
                for what, cmd in (("rebuild", ["surf.py", "rebuild"]), ("checks", ["engine/checks.py"])):
                    to = r.out / f"logs/gate-{n}-{what}.log"; begun = time.monotonic(); rc = self.spawn(r, [sys.executable, *cmd], to, wt, env, limit=1200)
                    if rc < 0 or rc in (137, 143): raise Machine("killed", f"{cmd[0]} was killed (signal {-rc if rc < 0 else rc - 128})")
                    said = [l.rstrip().replace(str(wt) + "/", "").replace(str(Path.home()), "~") for l in (read(to) or "").splitlines() if l.strip()]
                    if what == "rebuild": row["rebuild_s"] = round(time.monotonic() - begun, 1)
                    for l in said:
                        if what == "checks" and (m := re.match(r"(ok|FAIL)\s+(\w+)\s+([\d.]+) s$", l)): row["checks"][m[2]] = {"ok": m[1] == "ok", "seconds": float(m[3])}
                    if rc:
                        first = next((i for i, l in enumerate(said) if l.startswith("--- ")), max(0, len(said) - 30)); row["lines"] = [l for l in said[first:] if not l.startswith("NOT GOOD")][:120] or [f"{cmd[0]}: exit {rc}"]
                        row["said"] = ("rebuild failed" if what == "rebuild" else "failed: " + ", ".join(k for k, v in row["checks"].items() if not v["ok"])); break
                else: row["ok"] = True
            row["seconds"] = round(time.monotonic() - t, 1); log(f"{r.id}: gate of {n} {'ok' if row['ok'] else row['said']} in {row['seconds']:.0f} s: " + ", ".join(f"{k} {v['seconds']:.0f}" for k, v in row["checks"].items()))
            if not row["ok"]: self.fail(r, f"gate of {n}, {row['said']}\n" + "\n".join(row["lines"]))
        r.gpu = None; self.say_beside(r); write(r.out / "checks.json", json.dumps({"gate": True, "ok": all(x["ok"] for x in rows), "builds": rows}, indent=1))

    # ----- a wave check of one build (research/lab/wavecheck, from main)
    def wavecheck(self, r, b, wc):
        n = re.sub(r"^origin/", "", b); self.at(r, "wavecheck"); t = time.monotonic()
        if n in ("", "main") or not re.fullmatch(r"[\w./-]+", n): return self.fail(r, f"wavecheck: no valid build in the job file ('{n}')")
        if not rev(f"origin/{n}"): return self.fail(r, f"wavecheck: fetch of {n} failed")
        # The newest wave check, or for a page that is still one file (before 2 Jan 2027) the last one that reads such a page. And its own three.js.
        fetch("main"); app = show(f"origin/{n}:web/app.js") or ""; main = "origin/main" if "import('./ocean.js')" in app or not rev(ONE_FILE) else ONE_FILE
        three = re.search(r"https://cdn\.jsdelivr\.net/npm/three@[\d.]+/build/[\w.]+\.js", app)
        tree = git("rev-parse", "--verify", "--quiet", f"{main}:research/lab/wavecheck", check=False)
        if not tree: return self.fail(r, "wavecheck: research/lab/wavecheck is not on main")
        tools = S / "tools" / tree.decode().strip()[:12]; tools.mkdir(parents=True, exist_ok=True)
        for p, s in listing(main, "research/lab/wavecheck/").items():
            f = tools / Path(p).name
            if f.suffix in (".sh", ".js", ".py") and not f.exists(): f.write_bytes(blobs([s])[s]); f.chmod(0o755)
        with lock("wt:wc-" + n):
            wt = self.worktree("wc-" + n, f"origin/{n}"); log(f"{r.id}: wavecheck of {n} at {git('rev-parse', '--short', 'HEAD', cwd=wt).decode().strip()}")
            quick = R.parent / "farm/wave_all.js"; quick = quick.exists() and call(["node", quick, "--knows", tools])[0] == 0 and quick       # the same steps, several cases at once
            env = dict(ENV, KIT=str(R), THREE_URL=three[0] if three else "", SLOTS=ENV.get("SLOTS") or str(S / "slots"), PRIO=r.id, GPU_SLOTS=str(setting("GPU_SLOTS") or setting("JOBS")), LAB_WARM=str(W / "wavecheck/warm/lab-fine-gpu"))
            rc = self.spawn(r, [*(["node", quick, tools] if quick else [tools / "run_all.sh"]), wt, r.out / wc], r.out / f"logs/{wc}-run.log", W, env)
        shutil.copyfile(r.out / f"logs/{wc}-run.log", r.out / "logs/farm-run.log")
        if rc < 0: raise Machine("killed", f"the wave check was killed (signal {-rc})")
        if not (r.out / wc / "summary.json").exists(): self.fail(r, f"wavecheck of {n} rc={rc}, no summary.json" + (": its shaders are not translated, queue a translate job first" if rc == 4 else ""))
        log(f"run {r.id} wavecheck of {n} rc={rc} in {time.monotonic() - t:.0f} s")

    # ----- publish, and only then done
    def publish(self, r, done=True):
        out = r.out
        if not any((out / f).exists() for f in ("results.json", "FAILED.txt", "checks.json", "wc/summary.json")): self.fail(r, "no results.json")
        parts = self.uploads.add(r.id, out, r.key); point("listed"); what = summary(out); log(f"committed {r.id} for the pusher: {what}")
        if not done: return
        js = read_json(out / "results.json", {}).get("jobs", [])
        end = {"at": stamp(), "worker": self.worker, "seconds": round(time.monotonic() - r.t0), "ok": sum(bool(j.get("ok")) for j in js), "total": len(js) or r.total, "result": what,
               "failed": brief("; ".join(r.why), 400) or None, "parts": parts, "uploaded": False, **({"here": True} if (out / "PICTURES.txt").exists() else {})}
        with self.mu:
            e = read_json(S / "ended.json", {}); e[r.id] = end; write(S / "ended.json", json.dumps(dict(list(e.items())[-400:]), indent=0))
            self.add_done([r.id]); point("done"); self.finished.add(r.id); self.state.op("done", r.id, **end); self.unmark(r); log(f"done {r.id}")
        self.tried(r.id, None)

    def again(self, r, e):
        """The machine's fault: try later. A try counts only when the machine itself is well."""
        ill = None
        if free_gb() < setting("MIN_GB"): ill = "disk"
        elif e.kind == "net" and (self.state.down_since or not self.reachable()): ill = "no network"
        elif e.kind == "chrome" and (self.chrome_sick or not self.chrome_starts()): ill = self.chrome_sick = "Chrome does not start"
        t = dict(self.tries.get(r.id) or {"n": 0}); t["n"] += not ill; t["why"] = brief(e)
        if t["n"] > RETRIES:
            self.fail(r, f"{e} ({t['n']} tries; the machine's fault, not the job's: queue it again when that is fixed)"); return self.publish(r)
        wait = BACKOFF * (4 ** (t["n"] - 1) if t["n"] and not ill else 1); t["after"] = time.time() + wait; self.tried(r.id, t)
        log(f"{r.id}: {e.kind}: {str(e)[:300]}; {f'not counted ({ill})' if ill else 'try ' + str(t['n'] + 1) + ' of ' + str(RETRIES + 1)} in {wait:.0f} s or later"); self.state.op("release", r.id)

    def reachable(self): return call([*GIT, "-C", C, "ls-remote", "origin", f"refs/heads/{QUEUE}"], env=GIT_ENV, timeout=30)[0] == 0

    def chrome_starts(self):
        self.last_probe = time.monotonic(); env = dict(ENV, **({"GPU": "1", "CHROME": ENV.get("CHROME", "chrome")} if self.kind != "cpu" else {}))
        try: p = json.loads((o := call(["node", "run.js", "--probe"], cwd=R, env=env, timeout=90, cancel=self.stopping)[1])[o.index(b"{"):])
        except ValueError: return False
        return p.get("software") is False or self.kind == "cpu" and bool(p.get("adapter"))

    # ----- the kit: always the tip of its branch, but never changed under a running file
    def kit(self):
        tip = self.tips.get(KITS)
        if not tip: raise Machine("other", f"{KITS} is not on the remote")
        if tip != (git("rev-parse", "HEAD", cwd=K, check=False) or b"").decode().strip():
            unlock_index(K); git("checkout", "-q", "--detach", "-f", tip, cwd=K); log(f"kit at {tip[:8]}")
        h = lambda: hashlib.sha1(b"".join((R / f).read_bytes() for f in ("package.json", "package-lock.json") if (R / f).exists())).hexdigest()[:12]
        if (read(T / ".kit-npm") or "").strip() != h() and time.monotonic() > self.npm_after:
            log("npm install in the kit"); rc, _, e = call(["npm", "install", "--silent"], cwd=R, timeout=600)
            if rc: log(f"npm install in the kit failed, going on with what is there: {e.decode(errors='replace')[-200:]}"); self.npm_after = time.monotonic() + 600
            else: write(T / ".kit-npm", h() + "\n")                # after it: npm writes package-lock.json, which is not in git
        self.kit_at = tip

    # ----- the loop
    def hold(self):
        """Why nothing may start now, or None."""
        pause, free = read(T / "PAUSE"), free_gb()
        if pause is not None and pause.startswith("disk low") and free >= setting("MIN_GB"): (T / "PAUSE").unlink(missing_ok=True); log(f"disk has room again ({free:.0f} GB free): PAUSE lifted"); pause = None
        if free < setting("STOP_GB"):
            for r in self.runs(): r.cancel = r.cancel or "disk almost full"
        if pause is not None: return f"PAUSE: {' '.join(pause.split())[:120] or 'by hand'}"
        if free < setting("MIN_GB"): return f"disk: {free:.0f} GB free, needs {setting('MIN_GB')}"
        if self.offline: return f"no network: {self.offline}"
        if self.state.down_since and time.monotonic() - self.state.down_since > max(3, POLL): return f"no claims: {STATE} cannot be written"
        if self.chrome_sick:
            if time.monotonic() - self.last_probe > min(60, BACKOFF * 2) and self.chrome_starts(): log("Chrome starts again"); self.chrome_sick = None
            else: return self.chrome_sick
        return None

    def tick(self, net=True):
        """With net False only what was submitted here is new: no look at the remote, so it starts at once."""
        (S / "alive").touch(); self.tidy()
        try:
            if net:
                self.tips = self.state.refresh(QUEUE, KITS)
                if self.offline: log("network is back"); self.offline = None
                self.merge_done(); self.read_queue()
        except Net as e:
            if not self.offline: log(f"fetch failed: {str(e)[:200]}")
            self.offline = brief(e, 120)
        self.read_inbox()
        v = self.state.view()
        for r in self.runs():
            if r.sure and self.state.held(v.get(f"claims/{r.id}.json")) and not r.cancel: log(f"{r.id}: {v.get(f'claims/{r.id}.json')['worker']} has taken it over"); r.cancel = "claim lost"
        why = self.hold()
        if why != self.holding:
            if (why or "").split(":")[0] != (self.holding or "").split(":")[0]: log(f"on hold, {why if why[:5] != 'PAUSE' else 'PAUSE'}" if why else "no longer on hold")      # never the word that watch and watchdog.sh look for
            self.holding = why
        if why or self.stop.is_set():
            self.alone_next = False
            if (why or "").startswith("disk:") and not self.runs() and not self.stop.is_set(): self.idle()       # too full to start anything: then above all tidy up
            return
        running = self.runs(); stale = self.tips.get(KITS) != self.kit_at
        if stale and running: return                   # let them finish, then everybody gets the new kit
        if not running and (stale or self.waiting()):
            try: self.kit()
            except Machine as e:
                if not (self.holding or "").startswith("kit"): log(f"kit not updated: {e}")
                self.holding = f"kit not updated: {brief(e, 120)}"; self.alone_next = False; return
        shares = "GPU_SLOTS" in (read(R / "run.js") or ""); files = setting("FILES") if shares else 1
        busy = [{**r.q, "shown": r.stage in ("shaders", "commit")} for r in running] + ([{"id": "git", "exclusive": False}] if self.repacking else [])        # nothing exclusive beside a repack
        chosen = choose(self.waiting(), busy, files + self.repacking, self.others_first, time.monotonic(), setting("SPARE") if shares else 0)
        self.alone_next = bool(chosen and chosen[0]["exclusive"])
        if self.alone_next and (self.cleaning or self.uploads.sending or self.uploads.renewing): return
        for q in chosen:
            r = Run(self.known()[q["id"]])
            with self.mu: self.running[r.id] = r; self.others_first = self.others_first and r.q["exclusive"]
            threading.Thread(target=self.work, args=(r,), name=r.id, daemon=True).start()
        self.alone_next = False                            # it runs now
        if not self.runs(): self.idle()

    def idle(self):
        """Nothing runs: merge git's packs. Its own maintenance is off in this clone, it wrote a full copy of 9 GB per commit."""
        last = read_json(S / "maintenance.json", {})
        if not setting("MAINT") or self.repacking or self.waiting() or self.uploads.waiting() or time.time() - when(last.get("at")) < 86400 or time.monotonic() - self.last_look < 300: return
        self.last_look = time.monotonic()
        n = dict(l.split(": ", 1) for l in git("count-objects", "-v").decode().splitlines() if ": " in l)
        if int(n["count"]) < 5000 and int(n["packs"]) < 50: return
        need = (int(n["size-pack"]) / 2**10 - max((p.stat().st_size for p in (C / ".git/objects/pack").glob("*.pack")), default=0) / 2**20) / 2**10 + setting("MIN_GB")      # the small packs become one before they go, a large one stays as it is
        if free_gb() < need: log(f"git: packs not merged, that needs {need:.0f} GB free"); return
        if any(re.search(r"\bgit\b.*\s(repack|gc)(\s|$)", c) for _, c in processes().values()): return      # not our own "-c gc.auto=0"
        write(S / "maintenance.json", json.dumps({"at": stamp(), **n}))
        def repack():
            t = time.monotonic()
            try: git("repack", "--geometric=2", "-d", "-l", "-q", timeout=3600, cancel=self.stopping); log(f"git: {n['packs']} packs and {n['count']} loose objects merged in {time.monotonic() - t:.0f} s")
            except (Machine, Cancelled) as e: log(f"git: packs not merged: {str(e)[:200]}")
            finally: self.repacking = False
        self.repacking = True; threading.Thread(target=repack, name="repack", daemon=True).start()

    def hush(self):
        """An exclusive file runs or is the next: uploads and cleaning stand still until it is done, and it waits until they do."""
        return self.alone_next or any(r.q["exclusive"] for r in self.runs())

    def tidy(self):
        """Cleaning goes on beside the files that run, in a thread of its own."""
        if not setting("CLEAN") or self.cleaning or self.hush() or time.monotonic() - self.last_clean < float(ENV.get("CLEAN_EVERY", 300)): return
        self.last_clean = time.monotonic(); self.cleaning = True
        def go():
            try: self.clean()
            except (Machine, Cancelled, OSError) as e: log(f"cleaning: {str(e)[:200]}")
            except Exception: log("cleaning: " + traceback.format_exc().replace("\n", " | "))
            finally: self.cleaning = False; self.wake.set()
        threading.Thread(target=go, name="clean", daemon=True).start()

    def last_used(self, d, note):
        """When a checkout was last used: our note or the date of its .git (run.js sets it), whichever is later. In WT, where people work
        too, also git's index; not in the kit's cache, where on 2 Jan 2027 one git command over all of them kept 45 GB alive."""
        try:
            g = d / ".git"; index = Path(g.read_text().partition("gitdir:")[2].strip()) / "index"
            return max(when(note), g.stat().st_mtime, index.stat().st_mtime if d.parent == WT and index.exists() else 0)
        except OSError: return max(when(note), d.stat().st_mtime) if d.exists() else 0

    def clean(self):
        """Keeps the farm inside BUDGET_GB. Only what it made and can make again, or what is proven to be on the remote; each one logged."""
        now, young = time.time(), 6 * 3600; notes = read_json(S / "worktrees.json", {}); ups = read_json(S / "uploaded.json", {}); items = []
        for root in (WT, R / "cache/wt"):
            for d in (root.iterdir() if root.is_dir() else ()):
                if not d.is_dir() or d.is_symlink(): continue
                if d.name.startswith(".trash-") or d.name.endswith(".part"):        # left by a kill
                    if now - d.stat().st_mtime > young: shutil.rmtree(d, ignore_errors=True)
                    continue
                at = self.last_used(d, notes.get(str(d))); items.append((at, "checkout", d, self.weight(d, at)))
        busy = {r.id for r in self.runs()}
        for d in (OUTS.iterdir() if OUTS.is_dir() else ()):
            if not d.is_dir() or d.is_symlink(): continue
            id, prev, _ = d.name.partition(".prev-"); up = ups.get(id)
            if not up or id in busy or (S / "spool" / f"{id}.json").exists(): items.append((now, "waits", d, self.weight(d, d.stat().st_mtime))); continue
            at = max(when(up["at"]), d.stat().st_mtime); here = (OUTS / id / "PICTURES.txt").exists() or (d / "PICTURES.txt").exists()
            items.append((at, "only here" if here else "earlier try" if prev else "pictures", d, self.weight(d, at)))
        fixed = {"shader caches": disk(R / "cache/warm"), "git": disk(C / ".git") + disk(UP)}
        kept = sum(w for *_, w in items) + sum(fixed.values()) + (90 * 2**20 if items else 0)      # clones count with what is theirs alone; what they share, once
        start, gone = kept, 0
        for at, kind, d, size in sorted(items, key=lambda x: x[0]):
            if now - at < young or self.stop.is_set() or self.hush(): break
            tight = free_gb() < setting("ROOM_GB") or kept > setting("BUDGET_GB") * 2**30
            if kind == "only here" and not (tight and 0 < setting("LOCAL_H") * 3600 <= now - at): continue      # nowhere else: never without somebody's word
            if kind == "waits" or not tight and now - at < (2 * 86400 if kind == "checkout" else 86400): continue
            # read anew each time: somebody may add an id while this goes on. Also when it is on the branch: that may go one day
            if kind != "checkout" and d.name.partition(".prev-")[0] in {l.split("#")[0].strip() for l in (read(T / "KEEP") or "").splitlines()}: continue
            if self.drop(d, at, notes) if kind == "checkout" else self.drop_pictures(d, kind, ups): kept -= size; gone += 1
        with lock("used"):                             # notes of folders that are gone
            u = read_json(S / "worktrees.json", {}); left = {p: at for p, at in u.items() if Path(p).exists()}
            if left != u: write(S / "worktrees.json", json.dumps(left, indent=0))
        self.weights = {p: v for p, v in self.weights.items() if p.exists()}
        over = kept > setting("BUDGET_GB") * 2**30
        if gone or over != self.over: log(f"disk: the farm keeps {kept / 2**30:.1f} GB of {setting('BUDGET_GB')} (was {start / 2**30:.1f}, {gone} folders removed; {', '.join(f'{k} {v / 2**30:.1f}' for k, v in fixed.items())}), {free_gb():.0f} GB free" + (": over, but the rest is in use, not sent up yet, or younger than 6 hours" if over else ""))
        self.over = over

    def weight(self, d, at):
        """What a folder alone takes. Measured again when it was used since, and every 6 hours: its relatives come and go."""
        old = self.weights.get(d)
        if not old or old[0] != at or time.time() - old[1] > 21600: old = self.weights[d] = (at, time.time(), disk(d))
        return old[2]

    def drop(self, d, before, notes):
        """A checkout, unless somebody used it a moment ago or changed a file in it. It loses its name first: who wants it then makes a new one."""
        changed = git("--no-optional-locks", "-c", "core.fileMode=false", "status", "--porcelain", "-uall", cwd=d, check=False)
        if changed is not None and [l for l in changed.decode(errors="replace").splitlines() if l[3:] != "web/gpu/shaders.json"]:
            if d not in self.spared: self.spared.add(d); log(f"{d}: unused, but it has changes that are nowhere else; left alone")
            return False
        trash = d.with_name(f".trash-{d.name}-{os.getpid()}")
        with lock("used"):
            if self.last_used(d, read_json(S / "worktrees.json", {}).get(str(d))) > before: return False
            admin = (read(d / ".git") or "").partition("gitdir:")[2].strip(); d.rename(trash)
        if admin and Path(admin).parent == C / ".git/worktrees" and not (d / ".git").exists() and Path((read(Path(admin) / "gitdir") or "").strip()).parent == d: shutil.rmtree(admin, ignore_errors=True)
        shutil.rmtree(trash, ignore_errors=True); log(f"cleaned {d}: checkout not used since {stamp(before)}"); return True

    def drop_pictures(self, d, kind, ups):
        """out/<id>, when every picture and every number in it is on the remote with the same content. An earlier try goes once a later one is there."""
        if kind == "pictures":
            with inside(UP): there = listing(f"origin/{RENDERS}", f"renders/{d.name}/") if (UP / "HEAD").exists() else {}
            mine = sorted(p for p in d.rglob("*") if p.suffix in (".png", ".webp", ".json") and p.is_file() and not p.is_symlink() and not {"warm", "profiles"} & set(p.relative_to(d).parts))
            ids = (git("hash-object", "--no-filters", "--stdin-paths", input="".join(f"{p}\n" for p in mine).encode()) or b"").decode().split() if mine else []
            left_out = f"renders/{d.name}/LEFT_OUT.txt" in there      # only every tenth frame was meant to go up
            lost = [p for p, i in zip(mine, ids) if there.get(f"renders/{d.name}/{p.relative_to(d).as_posix()}") != i and not (left_out and re.search(r"\.film/\d+[1-9]\.", str(p)))]
            if not there or len(ids) != len(mine) or lost:
                if d not in self.spared: self.spared.add(d); log(f"{d}: not removed, {len(lost) or 'all'} files of it are not on {RENDERS} as they are here: {', '.join(p.name for p in lost[:3])}")
                return False
        if (S / "spool" / f"{d.name}.json").exists() or d.name in self.running: return False
        if kind == "only here": shutil.rmtree(d, ignore_errors=True); log(f"cleaned {d}: pictures that were here only, older than LOCAL_H ({setting('LOCAL_H')} h)"); return True
        shutil.rmtree(d, ignore_errors=True); log(f"cleaned {d}: {'an earlier try, a later one is' if kind != 'pictures' else 'every file is'} on {RENDERS} since {ups[d.name.partition('.prev-')[0]]['at']}"); return True

    def sample(self):
        """GPU use every 5 s, into the gpu-util.log of whatever renders (ioreg, no sudo): the measure for JOBS and FILES."""
        while not self.stop.wait(5):
            try:
                if sys.platform == "darwin": m = re.findall(rb'"Device Utilization %"=(\d+)', call(["ioreg", "-r", "-d", "1", "-c", "IOAccelerator"], timeout=10)[1])
                elif self.kind == "vulkan": m = re.findall(rb"\d+", call(["nvidia-smi", "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"], timeout=10)[1])
                else: return
                if not m: continue
                u = int(m[-1]); self.gpu = [*self.gpu[-130:], (time.monotonic(), u)]; line = f"{datetime.now(timezone.utc):%T} {u} {{ {' '.join(f'{x:.2f}' for x in os.getloadavg())} }}\n"
                for r in self.runs():
                    if r.gpu is not None:
                        r.gpu.append(u)
                        if r.q["exclusive"]:
                            who = strangers(os.getpid()); r.beside.append(who)
                            with open(r.out / "logs/beside.log", "a") as f: f.write(f"{datetime.now(timezone.utc):%T} " + (", ".join(f"{k} {v} %" for k, v in sorted(who.items(), key=lambda x: -x[1])) or "nothing") + "\n")
                        with open(r.out / "logs/gpu-util.log", "a") as f: f.write(line)
            except Exception: pass                     # a measure, never a reason to stop

    def leftovers(self):
        """After a kill: end what still runs of the old farm, keep what had run to its end, drop half commits."""
        for p in (S / "running").glob("*.json"):
            m, ps = read_json(p, {}), processes()
            if m.get("cmd") and m.get("pid") in ps and m["cmd"] in ps[m["pid"]][1]: log(f"{p.stem}: still running from before, stopped"); kill_tree(m["pid"])
            if p.stem in self.done_lines(): p.unlink()
        known = {c for m, _ in self.uploads.waiting() for c in m["parts"]}
        for where in (C, UP) if (UP / "HEAD").exists() else (C,):
            for l in git("for-each-ref", "--format=%(objectname) %(refname)", "refs/farm/out/", cwd=where).decode().splitlines():
                if l.split()[0] not in known: git("update-ref", "-d", l.split()[1], cwd=where)
        for m, p in self.uploads.waiting():            # committed, killed before it was noted as done
            note = S / "running" / f"{m['id']}.json"
            if m.get("run") and m["run"] == read_json(note, {}).get("run"): log(f"{m['id']}: was committed before the stop"); self.add_done([m["id"]]); note.unlink()
        d = T / "renders.lock"                         # of farm.sh and pusher.sh, which are not running: an empty pid file in it made them wait forever
        if d.is_dir(): (d / "pid").unlink(missing_ok=True); d.rmdir(); log("removed a dead renders.lock")

    def setup(self):
        while not self.stop.is_set():
            (S / "alive").touch()                      # old by now, and watch looks at it
            try: self.state.refresh(QUEUE, KITS); return True
            except Net as e: log(f"setup failed, retry in {BACKOFF:.0f} s: {str(e)[:200]}"); self.stop.wait(BACKOFF)
        return False

    def requests(self):
        for p in sorted((S / "requests").glob("post-*")):
            p.unlink(); self.post(p.name[5:])
        for p in sorted((S / "requests").glob("withdraw-*")):
            p.unlink(); said = self.withdraw(p.name[9:]); write(S / "requests" / f"answer-{p.name[9:]}", said)

    def withdraw(self, id):
        """Takes a waiting file out of the queue. One that runs goes on: its pictures are half made, and somebody may look at them."""
        with self.mu:
            if id in self.running: return "it runs already, left alone"
            if id in self.finished: return "it is done already"
            if id not in self.known(): return "no file of this name waits"
            end = {"at": stamp(), "worker": self.worker, "seconds": 0, "ok": 0, "total": self.known()[id].get("total", 0), "result": "withdrawn", "failed": "withdrawn before it started", "parts": 0, "uploaded": False}
            e = read_json(S / "ended.json", {}); e[id] = end; write(S / "ended.json", json.dumps(dict(list(e.items())[-400:]), indent=0))
            self.add_done([id]); self.finished.add(id); self.state.op("done", id, **end); log(f"{id}: withdrawn"); return "withdrawn"

    def post(self, id):
        r = Run({"id": id, "total": 0, "large": False, "exclusive": False})
        if id in self.running: log(f"post {id}: it runs just now"); return
        if not r.out.is_dir(): log(f"post {id}: no folder {r.out}"); return
        try: (r.out / "logs").mkdir(exist_ok=True); self.shaders_of(r); self.publish(r, done=False)
        except (Machine, Net, JobFault, OSError) as e: log(f"post {id} failed: {e}")

    def main(self):
        for s in (signal.SIGTERM, signal.SIGINT): signal.signal(s, lambda *_: (self.stop.set(), self.wake.set()))
        faulthandler.register(signal.SIGUSR1)           # kill -USR1 <pid>: what every thread does now, into farm.out
        write(T / "farm.pid", f"{os.getpid()}\n"); self.leftovers()
        if not self.setup(): return self.end([])
        self.uploads.adopt()
        mine = {i for i, c in self.state.view().all("claims").items() if c.get("worker") == self.worker}
        for i in mine: self.state.op("release", i)
        log(f"farm up (pid {os.getpid()}, {self.worker}, FILES {setting('FILES')}, JOBS {setting('JOBS')}, every {POLL:g} s)")
        service = [threading.Thread(target=f, name=n, daemon=True) for n, f in (("state", self.state.loop), ("pusher", self.uploads.loop), ("gpu", self.sample), ("inbox", self.post_inbox))]
        for t in service: t.start()
        net = True
        while not self.stop.is_set():
            self.wake.clear()
            try: self.requests(); self.tick(net); write(S / "now.json", json.dumps({"hold": self.holding, "running": [r.id for r in self.runs()]}))
            except OSError as e: log(f"loop: {e}")
            except Exception as e: log(f"loop: {e}" if isinstance(e, Machine) else "loop: " + traceback.format_exc().replace("\n", " | "))
            net = self.nap(POLL if not self.offline else min(30, POLL * 3))
        self.end(service)

    def nap(self, limit):
        """Until the time is over or a file has ended (True), or something new lies in the inbox (False)."""
        end = time.monotonic() + limit
        while (left := end - time.monotonic()) > 0:
            if self.wake.wait(min(.2, left)): return True
            if {n[:-5] for n in os.listdir(INBOX) if n.endswith(".json") and n[0] != "."} - set(self.local): return False
        return True

    def end(self, service):
        """SIGTERM: what is being committed finishes, everything else stops and runs again. Under 40 s."""
        limit = time.monotonic() + 25
        for t in threading.enumerate():
            if t.name in self.running: t.join(max(.1, limit - time.monotonic()))
        with self.state.cv: self.state.closing = True; self.state.cv.notify_all()
        for t in service: t.join(12)
        write(S / "STATUS.md", self.page); (T / "farm.pid").unlink(missing_ok=True); log(f"farm stopped (pid {os.getpid()})")


# ---------- files that more than one program touches ----------
class done_lock:
    """done.txt is changed by the loop and by `farm.py requeue`. The kernel drops the lock when its holder dies."""
    def __enter__(self): S.mkdir(parents=True, exist_ok=True); self.f = open(S / "done.lock", "a"); fcntl.flock(self.f, fcntl.LOCK_EX)
    def __exit__(self, *_): self.f.close()

def drop_done(ids):
    with done_lock(): write(DONE, "".join(l + "\n" for l in (read(DONE) or "").split("\n") if l.strip() and l.strip() not in ids))

def unlock_index(d):
    """A git that was killed leaves index.lock behind. These checkouts are ours alone, so an old one is dead."""
    o = git("rev-parse", "--git-path", "index.lock", cwd=d, check=False)
    p = Path(d, o.decode().strip()) if o else None
    while p and p.exists():
        if time.time() - p.stat().st_mtime > 60: p.unlink(missing_ok=True); log(f"removed a dead {p}")
        else: time.sleep(1)

def single(name):
    """The lock that makes this the only one on the machine, or None. What is written in the file does not matter."""
    S.mkdir(parents=True, exist_ok=True); f = open(S / name, "a+")
    try: fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB); return f
    except OSError: f.close(); return None

def old_farm():
    """farm.sh or pusher.sh still at work here? They use the same done.txt and the same clone."""
    ps = processes()
    for name in ("farm.pid", "pusher.pid"):
        p = (read(T / name) or "").strip(); c = ps.get(int(p), (0, ""))[1] if p.isdigit() else ""
        if re.search(r"(farm|pusher)\.sh", c) and "farm.py" not in c: return f"{c.strip()} (pid {p})"

def watch():
    me = single("watch.lock")
    if not me: print("already watched"); return 0
    write(S / "watch.pid", f"{os.getpid()}\n"); every = float(ENV.get("WATCH_EVERY", 120)); log(f"watchdog: up (pid {os.getpid()})"); quit, silent = threading.Event(), 0
    for s in (signal.SIGTERM, signal.SIGINT): signal.signal(s, lambda *_: quit.set())
    while not quit.is_set():
        try:
            pause = read(T / "PAUSE"); l = single("farm.lock")
            if pause and pause.startswith("disk low") and free_gb() >= setting("MIN_GB"): (T / "PAUSE").unlink(missing_ok=True); log("watchdog: disk has room again: PAUSE lifted"); pause = None
            if l:
                l.close(); said = [x for x in (read(LOG) or "")[-200000:].splitlines() if re.search(r"paused|farm up|restarted", x)]
                if pause is None and not old_farm() and not (said and "paused" in said[-1]):
                    log("watchdog: farm not running: starting it")
                    with open(T / "farm.out", "a") as o: subprocess.Popen([sys.executable, os.path.abspath(__file__), "run", MARK], stdout=o, stderr=o, stdin=subprocess.DEVNULL, start_new_session=True, cwd=T)
            else:                                      # twice in a row: after the computer has slept, the first look finds an old sign
                silent = silent + 1 if time.time() - (S / "alive").stat().st_mtime > max(900, every * 5) else 0
                if silent > 1 and (p := (read(T / "farm.pid") or "").strip()).isdigit():
                    log(f"watchdog: no sign of life from the farm for 15 min: ending pid {p}"); kill_tree(int(p), grace=60); silent = 0
        except Exception as e: log(f"watchdog: {type(e).__name__}: {e}")
        quit.wait(every)
    return 0

def status():
    f = single("farm.lock")
    print("The farm is not running on this machine." if f else f"The farm runs here (pid {(read(T / 'farm.pid') or '?').strip()}).", end="\n\n")
    if f: f.close()
    try: fetch(STATE, timeout=30)
    except Net: print("(no network: the last state this machine knows)\n")
    print(show(f"origin/{STATE}:STATUS.md") or "No STATUS.md yet."); return 0

def submit(a):
    """farm.py submit FILE ... [--wait], farm.py wait ID ..."""
    wait, names, ids = "--wait" in a or a[0] == "wait", [x for x in a[1:] if x != "--wait"], []
    if not names or any(x.startswith("-") for x in names): print("farm.py submit FILE ... [--wait]   or   farm.py wait ID ..."); return 2
    for x in names:
        i = x if a[0] == "wait" else Path(x).stem; ids.append(i)
        if a[0] == "wait": continue
        try: text = Path(x).read_bytes(); q = describe(i, json.loads(text))
        except (OSError, ValueError, JobFault, AttributeError, TypeError) as e: print(f"{x}: {e}"); return 2
        if not NAME.fullmatch(i): print(f"{i}: a name for a job file has only letters, digits, . _ -"); return 2
        if i in (read(DONE) or "").split() or (INBOX / f"{i}.json").exists() or show(f"origin/{QUEUE}:jobs/{i}.json") is not None: print(f"{i}: this id was used already. Take a new one (or: farm.py requeue {i})"); return 2
        INBOX.mkdir(parents=True, exist_ok=True); tmp = INBOX / f".{i}.{os.getpid()}"; tmp.write_bytes(text); os.replace(tmp, INBOX / f"{i}.json")
        print(f"{i}: submitted, {q['total'] or 1} job(s); results in {OUTS / i}", flush=True)
    l = single("farm.lock")
    if l: l.close(); print("The farm is not running on this machine: the files wait for it.", flush=True)
    if not wait: return 0
    bad, left = 0, list(ids)
    while left:
        ended = read_json(S / "ended.json", {})
        for i in [i for i in left if i in ended]:
            e = ended[i]; left.remove(i); bad += bool(e.get("failed")); sheet = OUTS / i / "sheet.webp"
            print(f"{i}: {'FAILED, ' + str(e['failed']) if e.get('failed') else e.get('result')}, {e.get('seconds')} s; {sheet if sheet.exists() else OUTS / i}", flush=True)
        for i in [i for i in left if i in (read(DONE) or "").split() and i not in read_json(S / "ended.json", {})]: left.remove(i); print(f"{i}: done before; {OUTS / i}", flush=True)
        if left: time.sleep(.2)
    return 1 if bad else 0

def gate(a):
    """farm.py gate [REF]: a commit of the checkout in which it is called, pushed or not. The commit alone goes into the farm's clone, nothing into the checkout."""
    ref = a[1] if len(a) > 1 else "HEAD"; here_ = os.getcwd(); ask = lambda *x: subprocess.run(["git", "-C", here_, *x], capture_output=True, text=True)
    sha = ask("rev-parse", "--verify", "--quiet", f"{ref}^{{commit}}").stdout.strip()
    if not sha: print(f"gate: no commit '{ref}' in {here_}"); return 2
    if ref == "HEAD" and (n := len(ask("status", "--porcelain", "-uno").stdout.splitlines())): print(f"gate: {n} changed file(s) here are not committed, and so not in this check", flush=True)
    i = f"000-gate-{sha[:10]}"; known = (read(DONE) or "").split(); k = 2
    while i in known or (INBOX / f"{i}.json").exists() or show(f"origin/{QUEUE}:jobs/{i}.json") is not None: i = f"000-gate-{sha[:10]}-{k}"; k += 1
    if not rev(sha):
        p = ask("push", "--no-verify", "-q", str(C), f"{sha}:refs/farm/gate/{sha}")
        if p.returncode: print(f"gate: the commit could not be handed over: {p.stderr.strip()[:400]}"); return 2
    with tempfile.TemporaryDirectory() as d:
        f = Path(d, f"{i}.json"); f.write_text(json.dumps({"type": "gate", "build": sha})); t = time.monotonic(); rc = submit(["submit", str(f), "--wait"])
    c = read_json(OUTS / i / "checks.json", {})
    for b in c.get("builds", []):
        print("".join(f"{'ok  ' if v['ok'] else 'FAIL'} {k:8}{v['seconds']:6.1f} s\n" for k, v in b.get("checks", {}).items()) + "\n".join(b.get("lines", [])))
        print(f"{'all good' if b['ok'] else 'NOT GOOD, ' + str(b.get('said'))}: {sha[:10]}, {b.get('seconds')} s alone on the Mac, {time.monotonic() - t:.0f} s with the wait; forecast of {b.get('forecast')}")
    git("update-ref", "-d", f"refs/farm/gate/{sha}", check=False)
    return 0 if c.get("ok") and not rc else 1

def main(a):
    what, id = a[0] if a else "run", a[1] if len(a) > 1 else ""
    if what in ("-h", "--help", "help"): print(__doc__); return 0
    if what == "status": return status()
    if what == "watch": return watch()
    if what in ("submit", "wait"): return submit(a)
    if what == "gate": return gate(a)
    if what in ("requeue", "post", "send", "withdraw") and not NAME.fullmatch(id): print(f"farm.py {what} <id>"); return 2
    if what == "requeue":
        if id not in (read(DONE) or "").split(): print(f"{id} is not in done.txt: it waits or runs already"); return 1
        drop_done({id}); print(f"{id} runs again"); return 0
    if what == "stop":
        if l := single("farm.lock"): l.close(); print("not running"); return 0
        if not (T / "PAUSE").exists(): write(T / "PAUSE", f"farm.py stop at {stamp()}\n")
        print("PAUSE written; waiting for the running files and their pictures")
        while not (str((n := read_json(S / "now.json", {})).get("hold")).startswith("PAUSE") and not n["running"] and not list((S / "spool").glob("*.json"))): time.sleep(1)
        os.kill(int(read(T / "farm.pid")), signal.SIGTERM)
        while not (l := single("farm.lock")): time.sleep(.5)
        l.close(); print("stopped. To go on: remove PAUSE, and farm.py watch starts it"); return 0
    if what == "withdraw":
        if l := single("farm.lock"): l.close(); print("the farm is not running here: start it first"); return 2
        answer = S / "requests" / f"answer-{id}"; answer.unlink(missing_ok=True); write(S / "requests" / f"withdraw-{id}", ""); end = time.monotonic() + 60
        while not answer.exists() and time.monotonic() < end: time.sleep(.1)
        said = read(answer) or "no answer from the farm within a minute, it will still do it"; answer.unlink(missing_ok=True); print(f"{id}: {said}"); return 0 if said == "withdrawn" else 1
    if what == "send":
        if not (OUTS / id).is_dir(): print(f"no folder {OUTS / id}"); return 1
        with open(T / "UPLOAD", "a") as f: f.write(id + "\n")
        what = "post"
    me = single("farm.lock")
    if what == "post":
        if not me: write(S / "requests" / f"post-{id}", ""); print("the running farm does it"); return 0
        f = Farm(); f.setup(); f.post(id)
        while f.uploads.one(): pass
        return 0
    if what != "run": print(__doc__); return 2
    if not me: print(f"farm already running (pid {(read(T / 'farm.pid') or '?').strip()})"); return 0
    if o := old_farm(): print(f"the old farm is still at work: {o}. Stop it first."); return 3
    if MARK not in a: me.close(); os.execv(sys.executable, [sys.executable, os.path.abspath(__file__), "run", MARK])
    try: Farm().main(); return 0
    except Exception: log("farm ended: " + traceback.format_exc().replace("\n", " | ")); raise      # watch starts it again

if __name__ == "__main__": sys.exit(main(sys.argv[1:]))
