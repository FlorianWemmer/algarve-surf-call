#!/usr/bin/env python3
"""Tests farm.py against a throwaway remote, with a stand-in for run.js. No network, no browser, no graphics card.

  python3 research/lab/farm/farm_test.py [case ...]     all cases, four at once
  FARMTEST=/some/folder   where the remotes and clones go (default: a new temporary folder)
  AT_ONCE=4               cases at once

Every case has a bare remote, and per worker a clone, a kit, a tools and a work folder of its own, and runs the real farm.py as
a process. The stand-in writes results.json as run.js does and a line per start and end, from which order and overlap are read.
"""
import json, os, random, re, shutil, signal, subprocess, sys, tempfile, threading, time, traceback
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = Path(os.environ.get("FARMTEST") or tempfile.mkdtemp(prefix="farmtest-"))
ME = {"GIT_AUTHOR_NAME": "test", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "test", "GIT_COMMITTER_EMAIL": "t@example.com"}
sys.path.insert(0, str(HERE)); sys.dont_write_bytecode = True
import farm

RUN_JS = r"""// Stand-in for the kit's run.js. The farm looks for the word GPU_SLOTS here before it runs several files at once.
const fs=require('fs'), path=require('path'), env=process.env, T=env.FARM_TOOLS;
if (process.argv[2]==='--probe') { const sick=fs.existsSync(path.join(T,'no-chrome')); console.log('probing'); console.log(JSON.stringify({software:sick ? null : false})); process.exit(sick ? 1 : 0); }
const raw=JSON.parse(fs.readFileSync(process.argv[2],'utf8')), jobs=Array.isArray(raw) ? raw : raw.jobs, stub=raw.stub||{}, OUT=env.OUT, id=path.basename(OUT);
const say=what=>fs.appendFileSync(env.EVENTS,JSON.stringify({t:Date.now(),what,id,pid:process.pid,prio:env.PRIO,slots:env.SLOTS,jobs:env.JOBS,fetch:env.FETCH})+'\n');
const wait=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms), count=path.join(T,'runs-'+id), n=(fs.existsSync(count) ? +fs.readFileSync(count,'utf8') : 0)+1; fs.writeFileSync(count,String(n)); say('start');
fs.mkdirSync(path.join(OUT,'logs'),{recursive:true}); fs.copyFileSync(process.argv[2],path.join(OUT,'jobs.json'));
if (n<=(stub.enospc||0)) { console.log("run.js: ENOSPC: no space left on device, write"); process.exit(2); }
if (n<=(stub.chrome||0)) { console.log('GPU=1, but WebGPU has no hardware adapter here (see --probe; GPU_ARGS, CHROME).'); process.exit(2); }
if (n<=(stub.killed||0)) process.kill(process.pid,'SIGKILL');
if (n<=(stub.hang||0)) wait(600000);
if (stub.crash) { console.log('run.js: '+stub.crash); process.exit(2); }
const results={settings:{jobs:+env.JOBS,probe:{adapter:{vendor:'apple',architecture:'stub'}}},builds:{},jobs:[]};
const save=()=>fs.writeFileSync(path.join(OUT,'results.json'),JSON.stringify(results,null,1));
save();
jobs.forEach((j,i)=>{
  wait(j.sleep||0);
  const out=j.out||(j.type==='translate' ? j.name+'.json' : j.name+'.png'), f=path.join(OUT,out); fs.mkdirSync(path.dirname(f),{recursive:true});
  if (j.type==='translate') { const s=JSON.parse(fs.readFileSync(path.join(T,'sources.json'),'utf8')); fs.writeFileSync(f,JSON.stringify({source:s[j.build.replace('origin/','')],one:{},two:{}})); }
  else fs.writeFileSync(f,require('crypto').randomBytes(j.bytes||1500));
  results.jobs.push({i,name:j.name,type:j.type||'render',build:j.build,out,ok:!j.bad,seconds:1}); save();
});
fs.writeFileSync(path.join(OUT,'sheet.webp'),'sheet'); results.finished=new Date().toISOString(); save(); say('end'); process.exit(jobs.some(j=>j.bad) ? 1 : 0);
"""
CHECK_JS = "const fs=require('fs'); const s=JSON.parse(fs.readFileSync('web/gpu/shaders.json','utf8')).source; if (fs.existsSync('web/BAD')) { console.log('AssertionError: too large'); process.exit(1); } console.log('source '+s); console.log('Ocean checks passed');\n"
COMPILE_JS = "// runs on darwin too\nconsole.log('All 2 heavy programs compile within 400 MB');\n"
WAVECHECK = '#!/bin/bash\nmkdir -p "$2"; [ -f "$1/web/ocean.js" ] && echo \'{"a": 1, "b": 2}\' > "$2/summary.json"; echo "wavecheck done"\n'
GLSL = "const a=`uniform float %s; void main(){}`;\nconst B=3;\n"

def git(repo, *a, input=None, check=True):
    p = subprocess.run(["git", "-C", str(repo), *a], input=input, capture_output=True, env={**os.environ, **ME})
    if check and p.returncode: raise RuntimeError(f"git {a}: {p.stderr.decode()}")
    return p.stdout.decode(errors="replace").strip()

def slow(): return max(1, 1.5 * os.getloadavg()[0] / (os.cpu_count() or 4))      # the live farm shares this machine: then everything waits longer
def until(what, cond, limit=25):
    limit = round(limit * slow()); end = time.monotonic() + limit
    while time.monotonic() < end:
        v = cond()
        if v: return v
        time.sleep(.1)
    raise AssertionError(f"not within {limit} s: {what}")


class Bed:
    """One case: a remote and its workers."""
    def __init__(self, name, **env):
        self.dir = BASE / name
        if self.dir.exists():
            assert (self.dir / ".farmtest").exists(), f"{self.dir} is not from this test"
            shutil.rmtree(self.dir)
        self.dir.mkdir(parents=True); (self.dir / ".farmtest").touch()
        self.remote, self.events, self.procs, self.env = self.dir / "remote.git", self.dir / "events.jsonl", [], env
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(self.remote)], check=True)
        self.put("main", {"README.md": "main\n", "research/lab/wavecheck/run_all.sh": WAVECHECK})
        self.put(farm.KITS, {"research/lab/render/run.js": RUN_JS, "research/lab/render/package.json": "{}\n"})
        self.put(farm.QUEUE, {"FARM.md": "jobs\n"}); self.put(farm.RENDERS, {"README.md": "pictures\n", "renders/old/x.png": "x"})
        self.sources, self.known = {}, {}

    def put(self, branch, files, parent=True, msg="test"):
        """Commit straight into the remote, as another person would."""
        old = git(self.remote, "rev-parse", "--verify", "--quiet", f"refs/heads/{branch}", check=False) if parent else ""
        s = f"commit refs/heads/{branch}\ncommitter t <t@example.com> {int(time.time())} +0000\ndata {len(msg)}\n{msg}\n" + (f"from {old}\n" if old else "")
        for p, t in files.items(): s += f"D {p}\n" if t is None else f"M 100{'755' if p.endswith('.sh') else '644'} inline {p}\ndata {len(t.encode())}\n{t}\n"
        git(self.remote, "fast-import", "--quiet", "--force", input=s.encode())

    def jobs(self, **files):
        """jobs(**{"007a": {...}}): a number is that many quick jobs."""
        self.put(farm.QUEUE, {f"jobs/{k}.json": json.dumps({"jobs": [{"name": f"p{i}", "sleep": 120} for i in range(v)]} if isinstance(v, int) else v) if not isinstance(v, str) else v for k, v in files.items()})

    def gpu(self, name, bad=False, **files):
        text = GLSL % name.replace("-", "_")
        glsl = re.findall(r"`[^`]*`", text); import hashlib
        self.sources[f"gpu/{name}"] = hashlib.sha256("\n".join(glsl + re.findall(farm.CONSTS[0], text, re.M)).encode()).hexdigest()[:16]
        self.put(f"gpu/{name}", {"web/ocean.js": text, "web/shore.js": "", "web/gpu/shaders.json": '{"source":"old"}', "engine/ocean_check.js": CHECK_JS,
                                 "research/lab/gpu/compile_check.js": COMPILE_JS, **({"web/BAD": "x"} if bad else {}), **files}, parent=False)

    def worker(self, name="w1", **env): return Worker(self, name, {**self.env, **env})

    # what came out
    def log(self, branch=farm.RENDERS): return git(self.remote, "log", "--reverse", "--format=%s", branch).splitlines()
    def once(self, branch, *a):
        """Asked again only when the branch has moved: waiting must not load the machine."""
        ref = self.remote / "refs/heads" / branch; tip = ref.read_text().strip() if ref.exists() else branch
        if (tip, *a) not in self.known: self.known[(tip, *a)] = git(self.remote, *(x.replace("@", tip) for x in a), check=False)
        return self.known[(tip, *a)]
    def files(self, branch=farm.RENDERS): return self.once(branch, "ls-tree", "-r", "--name-only", "@").splitlines()
    def text(self, path, branch=farm.RENDERS): return self.once(branch, "show", "@:" + path)
    def state(self, path="queue.json"):
        try: return json.loads(self.text(path, farm.STATE) or "{}")
        except ValueError: return {}
    def done(self): return {p[5:-5]: self.state(p) for p in self.files(farm.STATE) if p.startswith("done/")}
    def up(self, *ids): return all(self.state(f"done/{i}.json").get("uploaded") for i in ids)
    def seen(self, what="start"):
        rows = [json.loads(l) for l in (self.events.read_text().splitlines() if self.events.exists() else [])]
        return [r for r in rows if r["what"] == what] if what else rows
    def starts(self): return [r["id"] for r in self.seen()]
    def spans(self):
        """(id, start, end) of every run that came to its end."""
        ends = {r["pid"]: r["t"] for r in self.seen("end")}; return [(r["id"], r["t"], ends[r["pid"]]) for r in self.seen() if r["pid"] in ends]
    def complete(self, *ids):
        """Each of these is on the branch exactly once: one first commit, one last."""
        for i in ids:
            mine = [m for m in self.log() if re.match(rf"Renders: {re.escape(i)} on ", m) and not re.search(r", files \d+ to \d+ of ", m)]      # pieces of a part on a weak line
            single = [m for m in mine if "part" not in m.split("(")[0]]; first = [m for m in mine if ", part 1 (" in m]; last = [m for m in mine if ", last part (" in m]
            assert len(single) + len(first) == 1 and len(single) + len(last) == 1, f"{i}: {mine}"
            assert f"renders/{i}/results.json" in self.files(), i
    def close(self):
        for p in self.procs:
            if p.poll() is None:
                try: os.killpg(p.pid, signal.SIGKILL)
                except OSError: pass
                p.wait()
        ps = farm.processes()
        for pid, (_, c) in ps.items():
            if str(self.dir) + "/" in c and pid != os.getpid():
                try: os.kill(pid, signal.SIGKILL)
                except OSError: pass


class Worker:
    def __init__(self, bed, name, env):
        self.bed, self.name, d = bed, name, bed.dir / name; self.tools, self.clone, self.kit, self.work = d / "tools", d / "clone", d / "kit", d / "work"
        for x in (self.tools, self.work): x.mkdir(parents=True)
        subprocess.run(["git", "clone", "-q", str(bed.remote), str(self.clone)], check=True, env={**os.environ, **ME})
        # As on the real machine, the name is in the clone's own settings and nowhere else: on 2 Jan 2027 the repository for the pictures had none.
        for k, v in (("user.name", "test"), ("user.email", "t@example.com"), ("http.postbuffer", "524288000")): subprocess.run(["git", "-C", str(self.clone), "config", k, v], check=True)
        git(self.clone, "worktree", "add", "-q", "--detach", str(self.kit), f"origin/{farm.KITS}")
        import hashlib; (self.tools / ".kit-npm").write_text(hashlib.sha1(b"{}\n").hexdigest()[:12])
        (self.tools / "sources.json").write_text(json.dumps(bed.sources))
        self.env = {**os.environ, "GIT_CONFIG_GLOBAL": "/dev/null", "FARM_TOOLS": str(self.tools), "FARM_CLONE": str(self.clone), "FARM_KIT": str(self.kit), "FARM_WORK": str(self.work), "WORKER": name, "KIND": "metal",
                    "EVENTS": str(bed.events), "POLL": ".3", "STATUS_EVERY": ".7", "BEAT": "2", "BACKOFF": ".3", "MIN_GB": "0", "STOP_GB": "0", "MAINT": "0", "SPARE": "0", "PICS": "1", "WATCH_EVERY": ".5", **{k: str(v) for k, v in env.items()}}
    def cmd(self, *a): return subprocess.run([sys.executable, str(HERE / "farm.py"), *a], env=self.env, capture_output=True, text=True, timeout=40)
    def start(self, what="run"):
        o = open(self.tools / "farm.out", "a"); p = subprocess.Popen([sys.executable, str(HERE / "farm.py"), what], env=self.env, stdout=o, stderr=o, start_new_session=True); self.bed.procs.append(p); self.p = p; return p
    def log(self): p = self.tools / "farm.log"; return p.read_text() if p.exists() else ""
    def done(self): p = self.tools / "done.txt"; return p.read_text().split() if p.exists() else []
    def kill(self): self.p.kill(); self.p.wait()
    def term(self, limit=30): self.p.send_signal(signal.SIGTERM); self.p.wait(limit)


# ---------- the cases ----------
def case_choose():
    """The rule for what starts next, without any process."""
    q = lambda i, x=False, since=0: {"id": i, "exclusive": x, "since": since}; ids = lambda l: [w["id"] for w in l]
    assert ids(farm.choose([q("007b"), q("0001-ship"), q("007a")], [], 2)) == ["0001-ship", "007a"]
    assert ids(farm.choose([q("007a")], [q("x"), q("y")], 2)) == []
    names = lambda *l, run=(): ids(farm.turns([q(f"0102-{n}", since=s) for n, s in l], [q(f"0102-{r}") for r in run], 10))
    assert names(("crater-1", 1), ("crater-2", 1), ("foam-1", 2), ("sealight-9", 3)) == ["0102-crater-1", "0102-foam-1", "0102-sealight-9", "0102-crater-2"], "one of every topic"
    assert names(("crater-3", 1), ("foam-1", 2), run=["crater-1"]) == ["0102-foam-1", "0102-crater-3"], "what runs counts"
    assert names(("foam-b", 1), ("foam-a", 2)) == ["0102-foam-b", "0102-foam-a"], "of one topic the first that came"
    shown = {**q("x"), "shown": True}; assert ids(farm.choose([q("007a"), q("007b")], [shown, q("y")], 2)) == ["007a"], "pictures done: its place is free"
    assert ids(farm.choose([q("007a", True)], [shown], 2)) == [], "but nothing exclusive beside its checks"
    assert ids(farm.choose([q("007a", True), q("007b")], [], 4)) == ["007a"], "alone"
    assert ids(farm.choose([q("007a", True), q("007b")], [q("006")], 4)) == [], "what comes after it waits too"
    assert ids(farm.choose([q("007a"), q("007b", True), q("007c")], [], 4)) == ["007a"], "only what comes before it"
    assert ids(farm.choose([q("007c")], [q("007b", True)], 4)) == [], "nothing beside an exclusive file"
    assert ids(farm.choose([q("007a", True), q("007b"), q("007c")], [], 4, others_first=True)) == ["007b", "007c"], "then the others once"
    assert ids(farm.choose([q("0001-perf", True), q("007c")], [], 4, others_first=True)) == ["0001-perf"], "but a ship candidate does not wait for sweeps"
    assert ids(farm.choose([q("007z-perf", True, 0), q("007a", False, 990)], [], 4, now=1000)) == ["007z-perf"], "patience"
    assert ids(farm.choose([q("007z-perf", True, 0), q("0009-ship", False, 990)], [], 4, now=1000)) == ["0009-ship"], "patience counts within a lane"
    small = lambda i: {**q(i), "small": True}
    assert ids(farm.choose([q("007a"), small("007b"), small("007c"), small("007d")], [q("x"), q("y")], 2, spare=2)) == ["007b", "007c"], "small files pass, two at most"
    assert ids(farm.choose([small("007b")], [q("x", True)], 2, spare=2)) == [] and ids(farm.choose([q("007a", True), small("007b")], [q("x"), q("y")], 2, spare=2)) == [], "but nothing exclusive"
    assert farm.describe("a", [{}])["small"] and not farm.describe("a", [{}] * 5)["small"] and not farm.describe("a", [{"film": {"frames": 400}}])["small"] and not farm.describe("a", {"type": "check", "build": "b"})["small"]
    # Files keep coming with early names: both kinds get through.
    wait, run, turn, seen = [q("007m-perf", True, 0), q("007n-perf", True, 0)], [], False, []
    for t in range(40):
        wait.append(q(f"007a{t:02d}", False, t * 100)); new = farm.choose(wait, [], 2, turn, t * 100)
        for w in new: wait.remove(w); seen.append(w["id"]); turn = w["exclusive"] or (turn and w["exclusive"])
    assert {"007m-perf", "007n-perf"} <= set(seen) and seen.index("007n-perf") - seen.index("007m-perf") > 1 and sum(not s.endswith("perf") for s in seen) > 30, seen
    d = farm.describe("007x", {"defaults": {"build": ["a", "b"]}, "jobs": [{"route": "x"}] * 31 + [{"type": "translate"}]})
    assert (d["total"], d["pictures"], d["large"], d["exclusive"], d["needs"]) == (64, 62, True, False, ["metal"]), d
    assert farm.describe("007be-boot4-a", [{}])["exclusive"] and farm.describe("007x", [{"trace": True}])["exclusive"] and not farm.describe("007-grid", {"exclusive": False, "jobs": []})["exclusive"]
    assert farm.describe("007x", {"type": "check", "build": "origin/gpu/a"})["needs"] == ["cpu"]
    for path in ("a b.png", 'x"y', "é/ü.png", "-a"): assert farm.quoted(path)

def case_submit():
    """Submitted on this machine: it starts at once although the queue is looked at rarely, and stands on claude/gpu-jobs afterwards; --wait says how it ended."""
    b = Bed("submit", FILES=1, SPARE=1, POLL=4); w = b.worker(); b.jobs(**{"007z": {"jobs": [{"name": f"p{i}", "sleep": 900} for i in range(9)]}}); w.start(); until("the large one runs", lambda: b.starts() == ["007z"]); time.sleep(.5)
    d = b.dir / "mine"; d.mkdir(); f = lambda n, doc: ((d / f"{n}.json").write_text(doc if isinstance(doc, str) else json.dumps(doc)), str(d / f"{n}.json"))[1]
    t = time.monotonic(); o = w.cmd("submit", f("0102-a", [{"name": "p"}]), "--wait"); took = time.monotonic() - t
    assert o.returncode == 0 and "0102-a: 1/1 ok" in o.stdout and b.starts() == ["007z", "0102-a"] and not b.seen("end")[1:], (took, o.stdout, o.stderr)      # beside the large one, which still runs
    o = w.cmd("submit", f("0102-b", [{"name": "p", "bad": 1}]), f("0102-c", [{"name": "p"}]), "--wait"); assert o.returncode == 1 and "0102-b: FAILED" in o.stdout and "0102-c: 1/1 ok" in o.stdout, o.stdout
    for name, doc, why in (("0102-a", [{}], "used already"), ("007z", [{}], "used already"), ("0102-d", "{no json", "Expecting"), ("0102-e", {"x": 1}, "not a job file"), ("0102 f", [{}], "letters, digits")):
        o = w.cmd("submit", f(name, doc)); assert o.returncode == 2 and why in o.stdout, (name, o.stdout, o.stderr)
    until("all on the branch", lambda: {f"jobs/0102-{x}.json" for x in "abc"} <= set(b.files(farm.QUEUE))); assert "FARM.md" in b.files(farm.QUEUE) and "jobs/007z.json" in b.files(farm.QUEUE)
    until("the inbox is empty", lambda: not list((w.tools / "farm/inbox").glob("*.json"))); b.jobs(**{"0102-g": 1}); until("up", lambda: b.up("0102-a", "0102-b", "0102-c", "0102-g", "007z")); b.complete("0102-a", "0102-c", "0102-g", "007z")
    assert sorted(b.starts()) == ["007z", "0102-a", "0102-b", "0102-c", "0102-g"], b.starts()
    w.term(); o = w.cmd("submit", f("0102-h", [{"name": "p"}])); assert o.returncode == 0 and "not running" in o.stdout; w.start(); until("it waited", lambda: b.up("0102-h")); assert w.cmd("wait", "0102-h").returncode == 0

def case_withdraw():
    """A waiting file is taken out of the queue, never runs, and can come back; one that runs or is done stays."""
    b = Bed("withdraw", FILES=1); w = b.worker(); b.jobs(**{"007a": {"jobs": [{"name": f"p{i}", "sleep": 1200} for i in range(5)]}, "007b": 1, "007c": 1}); w.start(); until("a runs", lambda: b.starts() == ["007a"])
    for id, code, why in (("007b", 0, "withdrawn"), ("007b", 1, "done already"), ("007a", 1, "runs already"), ("007x", 1, "no file")):
        o = w.cmd("withdraw", id); assert o.returncode == code and why in o.stdout, (id, o.stdout, o.stderr)
    o = w.cmd("wait", "007b"); assert o.returncode == 1 and "withdrawn" in o.stdout, o.stdout
    until("a and c", lambda: b.up("007a", "007c")); time.sleep(1); assert b.starts() == ["007a", "007c"] and "withdrawn" in str(b.state("done/007b.json")), b.starts()
    assert w.cmd("requeue", "007b").returncode == 0; until("b after all", lambda: b.up("007b")); b.complete("007a", "007b", "007c")

def case_order():
    """Name order, two at once, results in parts with the numbers first, ship candidates up first, the status branch."""
    b = Bed("order", FILES=2, CHUNK=4000); w = b.worker()
    b.jobs(**{"007c": 3, "007b": 3, "0001-ship-a": {"jobs": [{"name": f"p{i}", "sleep": 150, "bytes": 3000} for i in range(4)]}, "007a": 3})
    big = {"defaults": {"sleep": 1}, "jobs": [{"name": f"q{i}", "bytes": 10} for i in range(61)]}; b.jobs(**{"007d": big}); b.put("claude/huge", {"x": "never fetch me"})
    w.start(); ids = ["0001-ship-a", "007a", "007b", "007c", "007d"]
    until("the status shows what waits", lambda: any(q["id"] == "007c" for q in b.state().get("waiting", []))); q = b.state()
    assert [x for x in q["waiting"] if x["id"] == "007d"][0]["large"] and "007d: 61 pictures LARGE" in b.text("STATUS.md", farm.STATE), q["waiting"]
    until("all up", lambda: b.up(*ids)); b.complete(*ids); assert set(b.starts()[:2]) == {"0001-ship-a", "007a"} and sorted(b.starts()) == ids and all(abs(ids.index(s) - k) < 2 for k, s in enumerate(b.starts())), b.starts()      # two at once may change places
    most = max(sum(s <= t < e for _, s, e in b.spans()) for _, t, _ in b.spans()); assert most == 2, most
    first = [c for c in git(b.remote, "log", "--reverse", "--format=%H", farm.RENDERS).splitlines() if "0001-ship-a on the Mac's GPU, part 1 (4/4 ok" in git(b.remote, "log", "-1", "--format=%s", c)]
    names = git(b.remote, "show", "--name-only", "--format=", first[0]).split(); assert {"renders/0001-ship-a/results.json", "renders/0001-ship-a/sheet.webp"} <= set(names), names
    assert "last part" in [m for m in b.log() if "0001-ship-a" in m][-1]
    assert all(r["prio"] == r["id"] and r["slots"] and r["fetch"] == "0" for r in b.seen())
    until("nothing claimed", lambda: not [f for f in b.files(farm.STATE) if f.startswith("claims/")]); q = until("status is final", lambda: (s := b.state()) and not s["running"] and not s["waiting"] and s)
    assert {d["id"] for d in q["done"]} == set(ids) and q["disk_free_gb"] > 0 and w.done().sort() == None and sorted(w.done()) == ids
    assert "claude/huge" not in git(w.clone, "branch", "-r"), "a plain fetch was made"
    w.term(); assert b.text("renders/old/x.png") == "x" and "stopped" in b.text("STATUS.md", farm.STATE)

def case_exclusive():
    """Timing files run alone, and neither kind starves the other."""
    b = Bed("exclusive", FILES=3); w = b.worker()
    long = {"jobs": [{"name": "p", "sleep": 1200}]}; b.jobs(**{"007a": long, "007b": long, "007c-perf": 2, "007d-perf": 2, "007e": {"jobs": [{"name": "t", "trace": True, "sleep": 250}]}, "007f": 2, "007g": 2, "007h": {"exclusive": True, "jobs": [{"name": "x", "sleep": 200}]}})
    w.start(); ids = ["007a", "007b", "007c-perf", "007d-perf", "007e", "007f", "007g", "007h"]
    until("all done", lambda: len(b.done()) == 8, 40); spans = {i: (s, e) for i, s, e in b.spans()}; alone = ["007c-perf", "007d-perf", "007e", "007h"]
    for x in alone:
        for i, (s, e) in spans.items(): assert i == x or e <= spans[x][0] or s >= spans[x][1], f"{i} ran beside {x}"
    o = sorted(spans, key=lambda i: spans[i][0]); assert set(o[:2]) == {"007a", "007b"} and o[2] == "007c-perf" and set(o[3:5]) == {"007f", "007g"}, o
    assert spans["007a"][1] > spans["007b"][0], "a and b at once"; until("up", lambda: b.up(*ids)); b.complete(*ids)

def case_still():
    """Beside an exclusive file nothing goes up and nothing is cleaned, and all of it goes on afterwards. What runs outside the farm is named."""
    b = Bed("still", CHUNK=300000, PUSH_MAX=300000, FILES=2); w = b.worker(); hook = b.remote / "hooks/pre-receive"; seen = b.dir / "pushes.txt"
    hook.write_text(f'#!/bin/bash\nread a b ref; [ "$ref" = refs/heads/{farm.RENDERS} ] || exit 0\nt=$(perl -MTime::HiRes=time -e "print time"); sleep 1.5; echo "$t $(perl -MTime::HiRes=time -e "print time")" >> "{seen}"\n'); hook.chmod(0o755)
    b.jobs(**{"007a": {"jobs": [{"name": f"p{i}", "bytes": 250000} for i in range(7)]}}); w.start(); until("the first goes up", lambda: seen.exists()); b.jobs(**{"007b": {"exclusive": True, "jobs": [{"name": "t", "sleep": 4000}]}})
    until("both up", lambda: b.up("007a", "007b"), 60); b.complete("007a", "007b"); s, e = next((s, e) for i, s, e in b.spans() if i == "007b"); k = 1 if s < 1e11 else 1000
    pushes = [tuple(float(x) * k for x in l.split()) for l in seen.read_text().splitlines()]; assert not [p for p in pushes if p[0] < e and p[1] > s], (s, e, pushes)
    assert [p for p in pushes if p[1] <= s] and [p for p in pushes if p[0] >= e], (s, e, pushes)
    # a program with a name of its own: python runs in the other cases too
    (b.dir / "farmprobe").symlink_to("/usr/bin/yes"); kinds, farm.KINDS = farm.KINDS, [("probe", r"^farmprobe$")]
    busy = subprocess.Popen([str(b.dir / "farmprobe")], stdout=subprocess.DEVNULL); calm = subprocess.Popen(["sleep", "60"])
    try: until("the stranger", lambda: farm.strangers(calm.pid).get("probe", 0) >= 5); assert "probe" not in farm.strangers(busy.pid)
    finally: busy.kill(); calm.kill(); farm.KINDS = kinds

def case_disk():
    """Below the threshold nothing starts and nothing is marked done. A full disk in the middle of a run: tried again."""
    b = Bed("disk"); w = b.worker(MIN_GB=0); (w.tools / "MIN_GB").write_text("99999999")
    b.jobs(**{"007a": 2, "007b": {"stub": {"enospc": 2}, "jobs": [{"name": "p"}]}}); w.start()
    until("the status says so", lambda: "disk:" in str((b.state().get("workers") or [{}])[0].get("hold"))); time.sleep(1)
    assert not b.seen() and not w.done() and not b.done() and [q["id"] for q in b.state()["waiting"]] == ["007a", "007b"]
    (w.tools / "MIN_GB").write_text("0"); until("both up", lambda: b.up("007a", "007b")); b.complete("007a", "007b")
    assert b.starts().count("007b") == 3 and b.starts().count("007a") == 1 and "renders/007b/FAILED.txt" not in b.files()
    (w.tools / "STOP_GB").write_text("99999999"); b.jobs(**{"007c": 4}); time.sleep(.1)
    until("on hold again or stopped", lambda: "007c" in str(b.state().get("waiting")) or "disk almost full" in w.log()); (w.tools / "STOP_GB").write_text("0")
    until("c up", lambda: b.up("007c")); b.complete("007c")

def case_faults():
    """The machine's faults are tried again, the job's are not. While Chrome does not start at all, no try counts."""
    b = Bed("faults", RETRIES=2); w = b.worker()
    b.jobs(**{"007a": {"stub": {"killed": 9}, "jobs": [{"name": "p"}]}, "007b": {"stub": {"crash": "two jobs write the same out: x.png"}, "jobs": [{"name": "p"}]}, "007c": {"jobs": [{"name": "p"}, {"name": "q", "bad": True}]},
               "007d": "{not json", "007e": {"stub": {"killed": 1}, "jobs": [{"name": "p"}]}}); w.start()
    until("all ended", lambda: b.up("007a", "007b", "007c", "007d", "007e")); n = {i: b.starts().count(i) for i in ("007a", "007b", "007c", "007d", "007e")}
    assert n == {"007a": 3, "007b": 1, "007c": 1, "007d": 0, "007e": 2}, n
    a, bb, c, d = (b.text(f"renders/007{x}/FAILED.txt") for x in "abcd"); assert "killed (signal 9)" in a and "3 tries; the machine's fault" in a and "two jobs write the same out" in bb.split("\n")[0] and "results.json written" in c and "not JSON" in d, (a, bb, c, d)
    assert "--- last 80 lines of logs/farm-run.log ---" in bb and "renders/007e/FAILED.txt" not in b.files() and "renders/007c/p.png" in b.files()
    (w.tools / "no-chrome").touch(); b.jobs(**{f"007{x}": {"stub": {"chrome": 1}, "jobs": [{"name": "p"}]} for x in "fghi"})
    until("hold", lambda: "Chrome does not start" in str(b.state().get("workers"))); k = len(b.seen()); time.sleep(1.5); assert len(b.seen()) <= k + 1 and not set(w.done()) & {"007f", "007g", "007h", "007i"}
    (w.tools / "no-chrome").unlink(); until("all four", lambda: b.up("007f", "007g", "007h", "007i")); b.complete("007f", "007g", "007h", "007i"); assert not [f for f in b.files() if re.match(r"renders/007[f-i]/FAILED", f)]

def case_crash():
    """Killed without warning, again and again: nothing is lost, nothing is published twice."""
    b = Bed("crash", FILES=2, CHUNK=2500); w = b.worker(); ids = ["0001-ship", "007a", "007b", "007c", "007d"]
    b.jobs(**{i: {"stub": {"hang": i == "0001-ship"}, "jobs": [{"name": f"p{k}", "sleep": 150} for k in range(4)]} for i in ids}); w.start()
    until("first runs", lambda: len(b.seen()) == 2); time.sleep(.2); old = [r["pid"] for r in b.seen() if r["id"] == "0001-ship"]; w.kill()
    assert any(p in farm.processes() for p in old), "run.js outlives a killed farm"; w.start(); until("the old ones are ended", lambda: not set(old) & set(farm.processes()))
    for _ in range(3): time.sleep(random.uniform(.5, 2.2)); w.kill(); w.start()
    until("all up", lambda: b.up(*ids), 40); b.complete(*ids); assert sorted(w.done()) == ids and len(w.done()) == 5, w.done()
    ended = [i for i, _, _ in b.spans()]; print(f"    crash: 4 kills, {len(b.seen())} starts for 5 files, {len(ended)} ran to the end")
    w.term(); assert not git(w.clone, "for-each-ref", "refs/farm/out/"), "half commits are left"
    k = len(b.seen()); w.start(); time.sleep(1.5); assert len(b.seen()) == k, "done stays done"

POINTS = ("claimed", "ran", "shaders", "committed"), ("listed", "done", "sent", "all sent")
def case_points():
    """Killed where it would hurt most, before the result is listed: published once, and nothing renders twice."""
    points("points", POINTS[0])
def case_points2():
    """The same after the result is listed."""
    points("points2", POINTS[1])

def points(name, where):
    b = Bed(name, CHUNK=2500, FILES=1); b.gpu("ok"); w = b.worker()
    for k, p in enumerate(where):
        i = f"007{k}-{p.replace(' ', '-')}"; b.jobs(**{i: {"jobs": [{"name": "p", "bytes": 3000}, {"name": "q"}, *([{"name": "r", "build": "origin/gpu/ok"}] if p == "shaders" else [])]}})
        w.env["FARM_DIE"] = p; w.start(); until(f"killed at {p}", lambda: w.p.poll() is not None); assert f"killed at: {p}" in w.log()
        w.env.pop("FARM_DIE"); w.start(); until(f"{i} up", lambda: b.up(i)); b.complete(i); assert b.starts().count(i) == 1, (i, b.starts()); w.kill()
    assert len(w.done()) == 4 and len(set(w.done())) == 4 and git(b.remote, "rev-list", "--count", "gpu/ok") == ("2" if "shaders" in where else "1")

def case_race():
    """Two workers, one queue: every file runs exactly once."""
    b = Bed("race", FILES=2); ids = [f"007{x}" for x in "abcdefghij"]; b.jobs(**{i: {"jobs": [{"name": "p", "sleep": 800}]} for i in ids})
    a, c = b.worker("w1"), b.worker("w2"); a.start(); c.start(); until("all up", lambda: b.up(*ids), 45); b.complete(*ids)
    assert sorted(b.starts()) == ids, b.starts(); by = {d["worker"] for d in b.done().values()}; assert by == {"w1", "w2"}, by
    until("both know all", lambda: sorted(a.done()) == ids and sorted(c.done()) == ids); print(f"    race: {sum(d['worker'] == 'w1' for d in b.done().values())} and {sum(d['worker'] == 'w2' for d in b.done().values())} files")
    assert a.cmd("requeue", "007c").returncode == 0; until("once more", lambda: b.starts().count("007c") == 2); until("done again", lambda: b.up("007c") and "007c" in a.done() and "007c" in c.done()); time.sleep(1); assert len(b.seen()) == 11, b.starts()

def case_claims():
    """A claim without a beat is taken over, a live one is not; a file that somebody took from us is dropped."""
    b = Bed("claims", FILES=3); stamp = lambda ago: farm.stamp(time.time() - ago); ghost = lambda ago: json.dumps({"worker": "ghost", "kind": "metal", "at": stamp(9999), "beat": stamp(ago)})
    b.put(farm.STATE, {"claims/007a.json": ghost(700), "claims/007b.json": ghost(20), "done/007z.json": json.dumps({"worker": "ghost", "at": stamp(99)})}); b.jobs(**{"007a": 1, "007b": 1, "007c": {"jobs": [{"name": "p", "sleep": 400000}]}, "007z": 1, "007v": {"needs": "vulkan", "jobs": [{"name": "p"}]}})
    w = b.worker(); w.start(); until("a taken over", lambda: b.up("007a")); assert "claim of ghost has no beat" in w.log() and set(b.starts()) == {"007a", "007c"}, b.starts()
    q = {x["id"]: x.get("note", "") for x in b.state()["waiting"]}; assert "claimed by ghost" in q["007b"] and "no such worker" in q["007v"] and "007z" in w.done(), q
    b.put(farm.STATE, {"claims/007c.json": ghost(0)}); until("c given up", lambda: "007c: ghost has taken it over" in w.log()); time.sleep(.7)
    assert "007c" not in b.done() and not [f for f in b.files() if "007c" in f] and not [r for r in b.seen("end") if r["id"] == "007c"] and b.state("claims/007c.json")["worker"] == "ghost"

def case_locks():
    """Empty and garbage lock files, damaged notes, a second copy, the old farm."""
    b = Bed("locks"); w = b.worker(); b.jobs(**{"007a": 1}); t = w.tools; (t / "farm").mkdir()
    for f, v in {"farm.pid": "", "pusher.pid": "garbage", "farm/farm.lock": "99999 \x00\x01", "farm/done.lock": "", "farm/tries.json": "{\"007a\": ", "farm/uploaded.json": "", "farm/worker": "", "farm/done.seen": "", "farm/worktrees.json": "[]"}.items(): (t / f).write_text(v)
    (t / "renders.lock").mkdir(); (t / "renders.lock/pid").write_text(""); (t / "farm/running").mkdir(); (t / "farm/running/007a.json").write_text("{"); (t / "farm/spool").mkdir(); (t / "farm/spool/007q.json").write_text("")
    (t / "farm/spool/0007-gone.json").write_text(json.dumps({"id": "0007-gone", "at": "x", "up": 0, "parts": ["1" * 40], "text": ["x"]})); o = w.work / "out/0007-gone"; o.mkdir(parents=True); (o / "results.json").write_text("{\"jobs\": []}")
    b.put(farm.KITS, {"new.txt": "the kit moved"}); lock = Path(git(w.kit, "rev-parse", "--path-format=absolute", "--git-path", "index.lock")); lock.write_text(""); os.utime(lock, (1, 1))
    fake = t / "farm.sh"; fake.write_text("#!/bin/bash\nsleep 60 & wait\n"); fake.chmod(0o755); old = subprocess.Popen([str(fake)], start_new_session=True); b.procs.append(old); (t / "farm.pid").write_text(f"{old.pid}\n")
    time.sleep(.2); r = w.cmd("run"); assert r.returncode == 3 and "old farm" in r.stdout, r; os.killpg(old.pid, signal.SIGKILL); old.wait(); (t / "farm.pid").write_text("")
    w.start(); until("runs all the same", lambda: b.up("007a")); b.complete("007a"); until("made again", lambda: "renders/0007-gone/results.json" in b.files()); assert not (t / "renders.lock").exists() and not lock.exists() and (w.kit / "new.txt").exists()
    r = w.cmd("run"); assert r.returncode == 0 and "already running" in r.stdout, r
    c = farm.processes()[int((t / "farm.pid").read_text())][1]; assert "farm.sh" in c, "watchdog.sh and farm.sh must take us for the farm"; r = w.cmd("status"); assert "runs here" in r.stdout and "007a" in r.stdout, r.stdout

def case_network():
    """The remote refuses or is gone for a while: results wait and go up later, nothing runs twice."""
    b = Bed("network", CHUNK=2500, FILES=2); w = b.worker(); hook = b.remote / "hooks/pre-receive"; n = b.dir / "refused"
    hook.write_text(f'#!/bin/bash\nread a b ref; if [ "$ref" = refs/heads/{farm.RENDERS} ] && [ $(wc -l < "{n}" 2>/dev/null || echo 0) -lt 4 ]; then echo x >> "{n}"; echo "The requested URL returned error: 408"; exit 1; fi\n'); hook.chmod(0o755)
    b.jobs(**{"007a": 3, "007b": 1}); w.start(); until("pushes refused", lambda: w.log().count("push failed") >= 1); b.jobs(**{"0002-ship": 1}); until("a done while its pictures wait", lambda: "007a" in b.done())
    until("all up", lambda: b.up("007a", "007b", "0002-ship")); b.complete("007a", "007b", "0002-ship"); o = [re.search(r"Renders: (\S+)", m)[1] for m in b.log() if "Renders" in m]
    assert o[0] == "0002-ship" and len([1 for x, y in zip(o, o[1:]) if x != y]) == 2, f"the ship candidate goes up first, then one file after the other: {o}"; assert len(n.read_text().split()) == 4 and [b.starts().count(i) for i in ("007a", "007b")] == [1, 1]

def case_quick():
    """A good line: many parts, also of several files, go up in one push, each still a commit of its own. A new address ends a dead push."""
    b = Bed("quick", CHUNK=900, FILES=1); w = b.worker(); hook = b.remote / "hooks/pre-receive"; stop = b.dir / "stop"; stop.write_text(""); n = b.dir / "pushes"
    hook.write_text(f'#!/bin/bash\nread a b ref; if [ "$ref" = refs/heads/{farm.RENDERS} ]; then [ -e "{stop}" ] && exit 1; echo x >> "{n}"; fi; exit 0\n'); hook.chmod(0o755)
    b.jobs(**{"007a": 4, "007b": 4, "007c": 3}); w.start(); until("all rendered", lambda: {"007a", "007b", "007c"} <= set(w.done())); stop.unlink(); until("all up", lambda: b.up("007a", "007b", "007c")); b.complete("007a", "007b", "007c")
    m = [x for x in b.log() if "Renders" in x]; pushes = len(n.read_text().split()); assert len(m) >= 9 and pushes <= len(m) / 2, (len(m), pushes)
    u = farm.Uploads(type("F", (), {"stopping": lambda self: None})()); real = farm.address
    try:
        farm.address = lambda: "10.0.0.1"; u.address = "10.0.0.1"; assert u.cancel() is None; farm.address = lambda: None; assert u.cancel() is None, "no address for a moment says nothing"
        farm.address = lambda: "10.0.0.2"; assert "changed" in u.cancel()
    finally: farm.address = real

def case_longline():
    """A failed job whose results name thousands of files in one line: the farm finds the reason at once and goes on."""
    t = time.monotonic(); text = "a\n" + "x" * 400_000 + " ENOSPC " + "y" * 400_000 + "\nlast"
    assert "ENOSPC" in farm.line_with("No space left|ENOSPC", text) and farm.line_with("nothing", text) == "" and farm.line_with("last", text) == "last"; assert time.monotonic() - t < 2 * slow()
    b = Bed("longline", FILES=2); w = b.worker(); w.start(); b.jobs(**{"007a": {"jobs": [{"name": "p", "fail": "x" * 150_000}]}}); b.jobs(**{"007b": 1}); t = time.monotonic(); until("both", lambda: b.up("007a", "007b")); assert time.monotonic() - t < 15 * slow(); b.complete("007a", "007b")

def case_large():
    """A job with more than MAX_UP sends only every tenth frame of its films, and says so; without films everything goes up."""
    farm.LOG = BASE / "large.log"; d = BASE / "large"; (d / "x/a.film").mkdir(parents=True, exist_ok=True); (d / "results.json").write_text("{}"); old = farm.setting
    for i in range(30): (d / f"x/a.film/{i:03d}.webp").write_bytes(b"1" * 1000)
    (d / "x/a.raw.webp").write_bytes(b"1" * 1000); names = lambda: {r for _, r, _ in farm.our_files(d)}
    try:
        farm.setting = lambda n: {"MAX_UP": 1}.get(n, 0); assert len(names()) == 32 and not (d / "LEFT_OUT.txt").exists()
        farm.setting = lambda n: {"MAX_UP": .01}.get(n, 0); got = names(); assert got == {"results.json", "LEFT_OUT.txt", "x/a.raw.webp", *(f"x/a.film/{i:03d}.webp" for i in (0, 10, 20))}, got; assert names() == got
    finally: farm.setting = old; shutil.rmtree(d)

def case_form():
    """Old and new pages: the shader fingerprint is what the branch's own wgsl.py says; programs are counted in both forms of shaders.json; the wave check that fits."""
    old = farm.show; glsl = "const A = 1; // one\nconst G = `uniform float a; /* b */\n float  c;`;\n"; new = ("import re, hashlib\nfrom replay import ROOT\n" "def uncommented(s):\n    return re.sub(r'//[^\\n]*|/\\*[\\s\\S]*?\\*/', '', s)\n"
        "def bare(s):\n    return re.sub(r'\\s', '', uncommented(s))\ndef digest():\n    return 'own' + str(len(bare(''.join((ROOT / 'web' / f).read_text(encoding='utf-8') for f in ('ocean.js', 'shore.js')))))\nraise SystemExit('only functions are taken')\n")
    tree = {"web/ocean.js": glsl, "web/shore.js": "", "research/lab/gpu/wgsl.py": new}
    try:
        farm.show = lambda what: tree.get(what.partition(":")[2]); assert farm.own_digest("x") == "own40", farm.own_digest("x"); d = farm.digests("x"); assert d[0] == "own40" and len(d) in (2, 3), d
        tree["web/ocean.js"] = glsl.replace("// one", "// two  words"); assert farm.digests("x")[0] == "own40"          # a comment needs no translation
        tree["web/ocean.js"] = glsl.replace("float  c", "float  cc"); assert farm.digests("x")[0] == "own41"            # new GLSL does
        for broken in (None, "def digest(:", "def digest():\n    return 1/0\n", "x = 1\n"):
            tree["research/lab/gpu/wgsl.py"] = broken; assert farm.own_digest("x") is None and len(farm.digests("x")) in (1, 2), broken
    finally: farm.show = old

def case_room():
    """Cleaning: with room on the disk nothing younger than two days goes; without, the longest unused first, none of the last 6 hours."""
    def aged(d, h):
        t = time.time() - h * 3600
        for f in (Path(d) / ".git", git(d, "rev-parse", "--path-format=absolute", "--git-path", "index")): os.utime(f, (t, t))
        return farm.stamp(t)
    b = Bed("room", CLEAN=1, CLEAN_EVERY=0, ROOM_GB=0); w = b.worker(); b.jobs(**{"007a": 1}); w.start(); until("up", lambda: b.up("007a")); w.term(); note, hours = {}, {"new": 1, "day": 24, "seven": 7}
    for n, h in hours.items():
        d = w.work / "wt" / n; git(w.clone, "worktree", "add", "-q", "--detach", str(d), "origin/main"); note[str(d)] = aged(d, h)
    (w.tools / "farm/worktrees.json").write_text(json.dumps(note)); here = lambda: {n for n in hours if (w.work / "wt" / n).exists()}
    w.start(); time.sleep(2); assert here() == set(hours), here(); (w.tools / "ROOM_GB").write_text("1000000"); until("the old ones go", lambda: here() == {"new"}); time.sleep(.6)
    # in the kit's cache only run.js and the farm say when a checkout was used, git's index does not
    k = w.kit / "research/lab/render/cache/wt/abc"; git(w.clone, "worktree", "add", "-q", "--detach", str(k), "origin/main"); o = time.time() - 9 * 3600; os.utime(k / ".git", (o, o)); until("the cached one goes", lambda: not k.exists())
    # too full to start a file: the cleaning goes on all the same
    d = w.work / "wt/late"; hours["late"] = 9; git(w.clone, "worktree", "add", "-q", "--detach", str(d), "origin/main"); t = aged(d, 9)
    (w.tools / "MIN_GB").write_text("1000000"); until("on hold", lambda: "on hold, disk" in w.log()); f = w.tools / "farm/worktrees.json"; f.write_text(json.dumps({**json.loads(f.read_text()), str(d): t})); until("late goes", lambda: here() == {"new"})
    assert here() == {"new"} and [re.search(r"wt/(\w+): ", l)[1] for l in w.log().splitlines() if "cleaned " in l] == ["day", "seven", "abc", "late"], w.log()[-600:]

def case_here():
    """Pictures of files submitted here stay here, the numbers go up. Those from elsewhere, and those asked for, go up whole. What is here only is never cleaned away unasked."""
    b = Bed("here", CLEAN=1, CLEAN_EVERY=0, ROOM_GB=1000000); w = b.worker(); hook = b.remote / "hooks/pre-receive"; stop = b.dir / "stop"; stop.write_text("")
    hook.write_text(f'#!/bin/bash\nread a b ref; [ "$ref" = refs/heads/{farm.RENDERS} ] && [ -e "{stop}" ] && exit 1; exit 0\n'); hook.chmod(0o755)
    d = b.dir / "mine"; d.mkdir(); f = lambda n, doc: ((d / f"{n}.json").write_text(json.dumps(doc)), str(d / f"{n}.json"))[1]; of = lambda i: sorted(x.split("/", 2)[2] for x in b.files() if x.startswith(f"renders/{i}/") and "/logs/" not in x and not x.endswith("/jobs.json"))
    # two files of the time before: made, and waiting for the line with their pictures
    w.start(); assert w.cmd("submit", f("0102-old", [{"name": "p"}]), "--wait").returncode == 0; b.jobs(**{"007old": 1}); until("both wait for the line", lambda: len(list((w.tools / "farm/spool").glob("*.json"))) == 2 and "0102-old" in str(b.files(farm.QUEUE))); w.term()
    (w.tools / "PICS").write_text("0"); w.start(); until("spared", lambda: "0102-old: its pictures stay here" in w.log()); stop.unlink(); until("up", lambda: b.up("0102-old", "007old"))
    assert of("0102-old") == ["PICTURES.txt", "results.json"] and of("007old") == ["p0.png", "results.json", "sheet.webp"], (of("0102-old"), of("007old"))
    b.jobs(**{"007a": 1}); o = w.cmd("submit", f("0102-a", [{"name": "p"}]), f("0102-b", {"upload": True, "jobs": [{"name": "p"}]}), f("0102-c", [{"name": "q"}]), "--wait"); assert o.returncode == 0, o.stdout
    until("all up", lambda: b.up("007a", "0102-a", "0102-b", "0102-c")); b.complete("007a", "0102-a", "0102-b", "0102-c")
    assert of("0102-a") == of("0102-c") == ["PICTURES.txt", "results.json"] and of("0102-b") == ["p.png", "results.json", "sheet.webp"] and of("007a") == ["p0.png", "results.json", "sheet.webp"], [of(i) for i in ("0102-a", "0102-b", "0102-c", "007a")]
    assert "2 pictures" in b.text("renders/0102-a/PICTURES.txt") and str(w.work) not in b.text("renders/0102-a/PICTURES.txt") and "pictures here" in b.text("STATUS.md", farm.STATE)
    assert w.cmd("send", "0102-c").returncode == 0; until("sent after all", lambda: "p.png" not in of("0102-c") and "q.png" in of("0102-c"))
    # 30 hours later, with no room: what is up goes, what is here only stays until somebody allows it
    out = w.work / "out"; until("the last one is noted", lambda: "0102-c" in (w.tools / "farm/uploaded.json").read_text() and not list((w.tools / "farm/spool").glob("*.json"))); w.term(); u = w.tools / "farm/uploaded.json"; old = time.time() - 30 * 3600
    u.write_text(json.dumps({k: {**v, "at": farm.stamp(old)} for k, v in json.loads(u.read_text()).items()})); [os.utime(x, (old, old)) for x in out.iterdir()]; (w.tools / "KEEP").write_text("007a\n"); w.start(); left = lambda: {x.name for x in out.iterdir() if x.is_dir()}
    until("what is up goes", lambda: not left() & {"007old", "0102-b", "0102-c"}); time.sleep(1.5); assert left() == {"0102-old", "0102-a", "007a"}, left(); (w.tools / "KEEP").unlink(); until("no longer kept", lambda: "007a" not in left()); assert left() == {"0102-old", "0102-a"} and (out / "0102-a/p.png").exists(), left()
    (w.tools / "LOCAL_H").write_text("40"); time.sleep(1.5); assert left() == {"0102-old", "0102-a"}, left(); (w.tools / "KEEP").write_text("# films\n0102-a  # the good one\n")
    (w.tools / "LOCAL_H").write_text("24"); until("allowed now", lambda: left() == {"0102-a"}); time.sleep(1.5); assert left() == {"0102-a"}; (w.tools / "KEEP").unlink(); until("nobody wants it", lambda: not left())

def case_uporder():
    """ORDER on the jobs branch says whose pictures go up first, also between two parts of another file."""
    b = Bed("uporder", CHUNK=900, FILES=1); w = b.worker(); hook = b.remote / "hooks/pre-receive"; stop = b.dir / "stop"; stop.write_text("")
    hook.write_text(f'#!/bin/bash\nread a b ref; [ "$ref" = refs/heads/{farm.RENDERS} ] && [ -e "{stop}" ] && exit 1; exit 0\n'); hook.chmod(0o755)
    b.jobs(**{"0001-ship": 2, "007a": 2, "007b": 2, "007c": 1}); w.start(); until("all rendered", lambda: {"0001-ship", "007a", "007b", "007c"} <= set(w.done()))
    b.put(farm.QUEUE, {"ORDER": "# what matters now\n007c.json\nnot-there\n007b  # then this\n"}); time.sleep(1.5); stop.unlink(); until("all up", lambda: b.up("0001-ship", "007a", "007b", "007c"))
    b.complete("0001-ship", "007a", "007b", "007c"); o = list(dict.fromkeys(re.search(r"Renders: (\S+)", m)[1] for m in b.log() if "Renders" in m)); assert o == ["007c", "007b", "0001-ship", "007a"], o

def case_backlog():
    """A long queue for the line: what waits is not copied into a fresh repository again and again; what was sent makes room."""
    b = Bed("backlog", CHUNK=300000, UP_GB=.001); w = b.worker(); hook = b.remote / "hooks/pre-receive"; stop = b.dir / "stop"; stop.write_text("")
    hook.write_text(f'#!/bin/bash\nread a b ref; [ "$ref" = refs/heads/{farm.RENDERS} ] && [ -e "{stop}" ] && exit 1; exit 0\n'); hook.chmod(0o755); fresh = lambda: w.log().count("a fresh repository")
    big = {"jobs": [{"name": f"p{i}", "bytes": 250000} for i in range(6)]}; b.jobs(**{"007a": big, "007b": big, "007c": big}); w.start(); until("all rendered", lambda: {"007a", "007b", "007c"} <= set(w.done()))
    assert sum(f.stat().st_size for f in (w.tools / "farm/up.git").rglob("*") if f.is_file()) > 4e6; time.sleep(3); assert fresh() == 1, w.log()[-800:]
    stop.unlink(); until("all up", lambda: b.up("007a", "007b", "007c")); b.complete("007a", "007b", "007c"); b.jobs(**{"007d": big}); until("d up", lambda: b.up("007d")); until("made again", lambda: fresh() > 1); b.complete("007d")

def case_beside():
    """A large job that is being committed holds no other one up; the repository is not swapped under it, and both are in the new one, which is copied while results go up."""
    b = Bed("beside"); w = b.worker(); w.start(); until("the repository", lambda: (w.tools / "farm/up.git/HEAD").exists()); w.kill(); code = f"""
import os, sys, threading, time
sys.path.insert(0, {str(Path(farm.__file__).parent)!r}); import farm
from pathlib import Path
go, real, came = threading.Event(), farm.commits, threading.Event()
def slow(todo):
    if "/big/" in todo[0][0]: came.set(); assert go.wait(20)
    return real(todo)
farm.commits = slow; F = type("F", (), {{"kind": "metal", "worker": "t", "stopping": lambda self: None, "hush": lambda self: quiet.is_set(), "stop": threading.Event(), "wake": threading.Event(), "state": type("St", (), {{"op": lambda self, *a, **k: None}})(), "mu": threading.RLock(), "finished": set()}})(); quiet = threading.Event(); u = farm.Uploads(F); note = lambda i: (farm.S / "spool" / (i + ".json")).exists()
for i in ("big", "small", "late"): (farm.OUTS / i).mkdir(parents=True); (farm.OUTS / i / "a.png").write_bytes(os.urandom(9000)); (farm.OUTS / i / "results.json").write_text('{{"jobs": []}}')
add = lambda i: threading.Thread(target=u.add, args=(i, farm.OUTS / i), daemon=True)
big = add("big"); big.start(); assert came.wait(20); u.add("small", farm.OUTS / "small"); assert note("small") and not note("big"), "the small one waited"
farm.UP_GB = 0; assert not u.grown(), "compared while one is under way"
new = threading.Thread(target=u.renew, daemon=True); new.start(); time.sleep(2); assert new.is_alive(), "swapped under a commit"
late = add("late"); late.start(); time.sleep(.5); assert not note("late"), "came in while the swap waited"
go.set(); [x.join(20) for x in (big, new, late)]; assert not new.is_alive() and note("big") and note("late")
for i in ("big", "small", "late"):
    for c in farm.read_json(farm.S / "spool" / (i + ".json"))["parts"]: farm.git("cat-file", "-e", c + "^{{tree}}", cwd=farm.UP)
# while the next one is being copied, results go up; what was sent meanwhile does not come back with it
farm.UP_GB = 99; git, copying, on = farm.git, threading.Event(), threading.Event()
def held(*a, **k):
    if a[0] == "fetch" and "+refs/farm/out/*:refs/farm/out/*" in a and k.get("cancel"):
        if quiet.is_set(): assert k["cancel"](), "an exclusive file would wait for it"; raise farm.Cancelled("quiet")
        o = git(*a, **k); copying.set(); assert on.wait(20); return o
    return git(*a, **k)
farm.git = held; before = (farm.UP / "config").stat().st_ino; u.renew_beside(); assert copying.wait(20) and u.renewing
assert u.one() and not note("big") and u.renewing, "nothing was sent meanwhile"; on.set()
for _ in range(200):
    if not u.renewing: break
    time.sleep(.1)
assert not u.renewing and (farm.UP / "config").stat().st_ino != before, "not swapped"; left = {{i for i in ("big", "small", "late") if note(i)}}
assert len(farm.git("for-each-ref", "refs/farm/out/", cwd=farm.UP).decode().splitlines()) == len(left), "what was sent came back"
while u.one(): pass
assert not any(note(i) for i in ("big", "small", "late")); u.add("small", farm.OUTS / "small"); before = (farm.UP / "config").stat().st_ino; quiet.set(); u.farm.stop.set(); u.renew_beside()
for _ in range(200):
    if not u.renewing: break
    time.sleep(.1)
assert not u.renewing and (farm.UP / "config").stat().st_ino == before and not farm.UP.with_name("up.new.git").exists(), "cancelled, and nothing left behind"
print("fine")
"""
    r = subprocess.run([sys.executable, "-c", code], env=w.env, capture_output=True, text=True, timeout=90); assert r.stdout.strip().endswith("fine"), r.stdout[-500:] + r.stderr[-1500:]
    there = b.files(); assert all(f"renders/{i}/a.png" in there for i in ("big", "small", "late")), there

def case_weak():
    """A line too weak for a whole part: it goes up in pieces, complete, and "last part" is said only at the end."""
    b = Bed("weak", CHUNK=10**7); w = b.worker(); hook = b.remote / "hooks/pre-receive"
    hook.write_text(f'#!/bin/bash\nread a b ref; if [ "$ref" = refs/heads/{farm.RENDERS} ] && [ $(git diff-tree -r --root --name-only --no-commit-id $b | wc -l) -gt 3 ]; then echo "The requested URL returned error: 408"; exit 1; fi\n'); hook.chmod(0o755)
    b.jobs(**{"007a": 6}); w.start(); until("first pieces", lambda: any("files 1 to" in m for m in b.log())); w.kill(); w.start(); until("up", lambda: b.up("007a")); b.complete("007a")
    m = [x for x in b.log() if "Renders: 007a" in x]; assert len(m) >= 3 and ", files " not in m[-1] and all(re.search(r"GPU, files \d+ to \d+ of \d+ \(", x) for x in m[:-1]), m
    here = {"renders/007a/" + rel for _, rel, _ in farm.our_files(w.work / "out/007a")}; there = {f for f in b.files() if f.startswith("renders/007a/")}; assert here == there and len(here) > 6, here ^ there

def case_refused():
    """The state branch cannot be written for a while: no file starts without its claim, and no try is counted."""
    b = Bed("refused", RETRIES=0); w = b.worker(); hook = b.remote / "hooks/pre-receive"; hook.write_text(f'#!/bin/bash\nread a b ref; [ "$ref" = refs/heads/{farm.STATE} ] && exit 1; exit 0\n'); hook.chmod(0o755)
    b.jobs(**{"007a": 1}); w.start(); until("on hold", lambda: "on hold, no claims" in w.log()); time.sleep(1); assert not b.seen(); hook.unlink(); until("up", lambda: b.up("007a")); b.complete("007a"); assert "renders/007a/FAILED.txt" not in b.files()

def case_offline():
    """No network while a file runs: it finishes, waits, and goes up when the remote is back."""
    b = Bed("offline"); w = b.worker(); w.start(); b.jobs(**{"007c": {"jobs": [{"name": "p", "sleep": 900}]}}); until("c runs", lambda: "007c" in b.starts()); gone = b.dir / "gone.git"; b.remote.rename(gone)
    until("noticed", lambda: "fetch failed" in w.log()); time.sleep(2.5); gone.rename(b.remote); b.jobs(**{"007d": 1}); until("both", lambda: b.up("007c", "007d")); b.complete("007c", "007d")
    assert b.starts().count("007c") == 1 and "network is back" in w.log() and not [f for f in b.files() if f.endswith("FAILED.txt")]

def case_shaders():
    """Translations are added when needed and pushed only after ocean_check; checks; wave checks."""
    b = Bed("shaders", FILES=4)
    for n, bad in (("ok", 0), ("bad", 1), ("cand", 0), ("sink", 1), ("fresh", 0), ("odd", 0)): b.gpu(n, bool(bad))
    b.put("gpu/fresh", {"web/gpu/shaders.json": json.dumps({"source": b.sources["gpu/fresh"], "one": {}})}); b.put("gpu/odd", {"research/lab/gpu/compile_check.js": "fs.readdirSync('/proc')\n"}); w = b.worker()
    b.jobs(**{"007a": {"jobs": [{"name": "x", "build": "gpu/ok"}, {"name": "y", "build": "origin/gpu/bad"}, {"name": "z", "build": "origin/gpu/fresh"}]}, "0003-check": {"type": "check", "build": "origin/gpu/cand"}, "0004-check": {"type": "check", "build": "origin/gpu/sink"},
               "0005-check": {"type": "check", "build": "origin/gpu/odd"}, "007w": {"jobs": [{"type": "wavecheck", "build": "origin/gpu/ok"}, {"name": "x", "build": "origin/main"}]}, "007m": {"type": "wavecheck", "build": "main"}, "007n": {"type": "check", "build": "main"}})
    before = {n: git(b.remote, "rev-parse", f"gpu/{n}") for n in ("ok", "bad", "cand", "sink", "fresh")}; w.start(); ids = ["007a", "0003-check", "0004-check", "0005-check", "007w", "007m", "007n"]; until("all up", lambda: b.up(*ids), 40)
    # commits given by their number: translated when they need it, once, and nothing is pushed for them
    b.jobs(**{"007s": {"jobs": [{"name": "s", "build": before["sink"]}, {"name": "f", "build": before["fresh"]}]}}); until("s up", lambda: b.up("007s")); js = json.loads(b.text("renders/007s/jobs.json"))["jobs"]
    assert [j["name"] for j in js] == [f"auto-translate-{before['sink'][:12]}", "s", "f"] and js[0]["build"] == before["sink"] and js[0]["keep"], js
    js = json.loads(b.text("renders/007a/jobs.json"))["jobs"]; assert [j["name"] for j in js] == ["auto-translate-ok", "auto-translate-bad", "x", "y", "z"] and js[0]["keep"], js
    for n in ("ok", "cand"): assert git(b.remote, "rev-parse", f"gpu/{n}~1") == before[n] and git(b.remote, "show", "--name-only", "--format=", f"gpu/{n}") == "web/gpu/shaders.json" and json.loads(b.text("web/gpu/shaders.json", f"gpu/{n}"))["source"] == b.sources[f"gpu/{n}"], n
    for n in ("bad", "sink", "fresh"): assert git(b.remote, "rev-parse", f"gpu/{n}") == before[n], n
    c = json.loads(b.text("renders/0003-check/checks.json")); row = c["builds"][0]; assert c["ok"] is True and row["shaders_commit"] == git(b.remote, "rev-parse", "gpu/cand") and row["commit"] == before["cand"] and row["programs"] == 2 and row["ocean_check"]["ok"] and "compile within" in row["compile_check"]["said"], c
    assert {"renders/0003-check/logs/ocean_check-cand.log", "renders/0003-check/logs/compile_check-cand.log"} <= set(b.files()) and "renders/0003-check/FAILED.txt" not in b.files()
    s = json.loads(b.text("renders/0004-check/checks.json")); assert s["ok"] is False and "too large" in s["builds"][0]["ocean_check"]["said"] and s["builds"][0]["shaders_commit"] is None and "renders/0004-check/FAILED.txt" not in b.files(), s
    o = json.loads(b.text("renders/0005-check/checks.json")); assert sys.platform != "darwin" or o["ok"] is None and o["builds"][0]["compile_check"]["said"].startswith("not run"), o
    assert json.loads(b.text("renders/007w/wc/summary.json")) == {"a": 1, "b": 2} and "renders/007w/x.png" in b.files() and "no valid build" in b.text("renders/007m/FAILED.txt") and "must be a gpu/* branch" in b.text("renders/007n/FAILED.txt")

def case_gate():
    """A commit through rebuild and engine/checks.py, alone: good, not good, a rebuild that breaks, a commit that is not pushed yet, and one that does not exist."""
    b = Bed("gate", FILES=3); surf = "import json, os, pathlib, sys\nassert sys.argv[1:] == ['rebuild'] and not pathlib.Path('left.txt').exists(); pathlib.Path('left.txt').write_text('x')\n%sf = json.load(open('data/raw/latest.json')); json.dump(f, open('data/today.json', 'w')); print('page of', f)\n"
    checks = f"""import json, os, pathlib, sys, time
json.load(open('data/today.json')); t = time.time(); time.sleep(1.2); bad = pathlib.Path('BAD').exists()
open({str(b.dir / 'gates.txt')!r}, 'a').write(f"{{t}} {{time.time()}}\\n"); print('ok   engine     1.2 s', flush=True); print(('FAIL' if bad else 'ok  ') + ' page       0.5 s')
print('\\n--- page: the start page in Chrome\\nError: no beach on the start page\\n\\nNOT GOOD: page' if bad else '\\nall good'); sys.exit(bad)
"""
    b.put("main", {"surf.py": surf % "", "engine/checks.py": checks, ".gitignore": "data/raw/\ndata/today.json\n"}); b.put("ship", {"surf.py": surf % "", "engine/checks.py": checks, "BAD": "x"}); b.put("broken", {"surf.py": surf % "raise ValueError('trip.json')\n", "engine/checks.py": checks}); w = b.worker()
    old, new = w.clone / "data/raw", b.dir / "fresh/raw"
    for d, text, at in ((old, '"old"', time.time() - 9999), (new, '"new"', time.time())): d.mkdir(parents=True); (d / "latest.json").write_text(text); os.utime(d / "latest.json", (at, at))
    (w.tools / "FORECAST").write_text(f"{new.parent}\n"); long = {"jobs": [{"name": "p", "sleep": 1500}]}
    b.jobs(**{"007a": long, "007b": long, "007-gate": {"type": "gate", "build": "main"}, "008-gate": {"type": "gate", "build": ["origin/ship", "broken"]}, "009-gate": {"type": "gate", "build": "1234567890abcdef"}, "009c": long}); w.start(); ids = ["007a", "007b", "007-gate", "008-gate", "009-gate", "009c"]; until("all up", lambda: b.up(*ids), 40)
    c = json.loads(b.text("renders/007-gate/checks.json")); x = c["builds"][0]; assert c["ok"] is True and x["checks"] == {"engine": {"ok": True, "seconds": 1.2}, "page": {"ok": True, "seconds": .5}} and "page of new" in b.text("renders/007-gate/logs/gate-" + x["commit"][:10] + "-rebuild.log") and "renders/007-gate/FAILED.txt" not in b.files(), c
    c = json.loads(b.text("renders/008-gate/checks.json")); ship, broken = c["builds"]; why = b.text("renders/008-gate/FAILED.txt"); assert c["ok"] is False and ship["said"] == "failed: page" and "Error: no beach on the start page" in ship["lines"] and not ship["checks"]["page"]["ok"] and ship["checks"]["engine"]["ok"], c
    assert broken["said"] == "rebuild failed" and any("trip.json" in l for l in broken["lines"]) and "no beach on the start page" in why and "trip.json" in why, (broken, why); assert "no such commit" in b.text("renders/009-gate/FAILED.txt")
    for s, e in [map(float, l.split()) for l in (b.dir / "gates.txt").read_text().splitlines()]: assert not [i for i, p, q in b.spans() if p < e * (1000 if p > 1e11 else 1) and q > s * (1000 if p > 1e11 else 1)], "something ran beside the gate"
    # from somebody's own checkout, with a commit that is nowhere else
    mine = b.dir / "mine"; subprocess.run(["git", "clone", "-q", str(b.remote), str(mine)], check=True); me = ["-c", "user.name=t", "-c", "user.email=t@example.com"]; go = lambda *a: subprocess.run([sys.executable, str(HERE / "farm.py"), "gate", *a], cwd=mine, env=w.env, capture_output=True, text=True, timeout=60)
    (mine / "note.txt").write_text("x"); git(mine, "add", "note.txt"); git(mine, *me, "commit", "-q", "-m", "good"); good = git(mine, "rev-parse", "HEAD"); (mine / "note.txt").write_text("y"); r = go(); assert r.returncode == 0 and "all good" in r.stdout and "1 changed file(s) here are not committed" in r.stdout and "ok   page" in r.stdout, r.stdout + r.stderr
    (mine / "BAD").write_text("x"); git(mine, "add", "BAD"); git(mine, *me, "commit", "-q", "-m", "bad"); r = go(); assert r.returncode == 1 and "Error: no beach on the start page" in r.stdout and "NOT GOOD" in r.stdout, r.stdout + r.stderr
    r = go(good); assert r.returncode == 0 and f"000-gate-{good[:10]}-2" in r.stdout, r.stdout + r.stderr; assert go("nothing").returncode == 2 and not git(w.clone, "for-each-ref", "refs/farm/gate/") and git(mine, "status", "--porcelain") == "M note.txt", git(mine, "status", "--porcelain")

def case_stop():
    """SIGTERM puts the running file back; PAUSE, stop, requeue, post, done.txt by hand; the watchdog starts it again."""
    b = Bed("stop", FILES=1); w = b.worker(); b.jobs(**{"007a": {"jobs": [{"name": "p", "sleep": 2500}]}}); w.start(); until("runs", lambda: b.seen()); pid = b.seen()[0]["pid"]; t = time.monotonic(); w.term(); took = time.monotonic() - t
    assert took < 15 * slow() and pid not in farm.processes() and not w.done() and not [f for f in b.files(farm.STATE) if "claims/" in f] and not (w.tools / "farm.pid").exists(), took
    (w.tools / "PAUSE").write_text("paused for a test\n"); w.start(); until("says so", lambda: "PAUSE: paused for a test" in str(b.state().get("workers"))); time.sleep(.6); assert len(b.seen()) == 1
    (w.tools / "PAUSE").unlink(); until("a up", lambda: b.up("007a")); b.complete("007a"); assert len(b.seen()) == 2
    # by hand: skip one, run one again
    with open(w.tools / "done.txt", "a") as f: f.write("007b\n")
    until("b is skipped", lambda: "007b" in b.done()); b.jobs(**{"007b": 1}); time.sleep(.8); assert "007b" not in b.starts()
    b.put(farm.RENDERS, {"renders/007b/old.png": "from an earlier run"})
    assert w.cmd("requeue", "007b").returncode == 0; until("b runs", lambda: b.up("007b")); b.complete("007b"); assert "renders/007b/old.png" not in b.files()
    shutil.copytree(w.work / "out/007b", w.work / "out/007p"); assert "running farm does it" in w.cmd("post", "007p").stdout; until("posted", lambda: "renders/007p/results.json" in b.files()); assert "007p" not in w.done()
    b.jobs(**{"007c": 1}); until("c up", lambda: b.up("007c")); assert b.starts() == ["007a", "007a", "007b", "007c"], b.starts(); w.term()

def case_watch():
    """farm.py stop, and the watchdog: it starts the farm when it is gone, lifts the PAUSE of a full disk, respects any other."""
    b = Bed("watch"); w = b.worker(); w.start(); b.jobs(**{"007a": 2}); until("a runs", lambda: b.seen()); r = w.cmd("stop"); assert b.up("007a") or "007a" in w.done(), r
    assert "stopped" in r.stdout and w.p.wait(5) is not None and (w.tools / "PAUSE").exists(); (w.tools / "PAUSE").write_text("disk low (3 GB free)\n")
    b.jobs(**{"007d": 1}); w.start("watch"); until("the watchdog lifts it and starts the farm", lambda: b.up("007d")); p = int((w.tools / "farm.pid").read_text()); os.kill(p, signal.SIGKILL); b.jobs(**{"007e": 1}); until("and again", lambda: b.up("007e"))
    (w.tools / "PAUSE").write_text("by hand"); os.kill(int((w.tools / "farm.pid").read_text()), signal.SIGTERM); until("down", lambda: not (w.tools / "farm.pid").exists()); time.sleep(1.5); assert not (w.tools / "farm.pid").exists(), "the watchdog leaves a paused farm alone"

def case_switch():
    """From farm.sh: its done.txt is taken over, its unsent commits go up, a kit without slots gets one file at a time. Cleaning."""
    b = Bed("switch", FILES=3, CLEAN=1, CLEAN_EVERY=0); w = b.worker(); old = [f"00{i}-old" for i in range(30)]; (w.tools / "done.txt").write_text("\n".join(old)); b.jobs(**{i: 1 for i in old}, **{"007a": 2, "007b": 2})
    m = w.tools / "renders-wt"; git(w.clone, "worktree", "add", "-q", "-B", "farm-renders", str(m), f"origin/{farm.RENDERS}")
    for i in (1, 2): (m / "renders/late").mkdir(exist_ok=True); (m / f"renders/late/{i}.png").write_text(str(i)); git(m, "add", "-A"); git(m, "commit", "-q", "-m", f"Renders: late, part {i}")
    b.put(farm.RENDERS, {"renders/other/y.png": "y"}); b.put(farm.KITS, {"research/lab/render/run.js": RUN_JS.replace("GPU_SLOTS", "slots")})
    o = w.work / "out/mine"; o.mkdir(parents=True); (o / "x").write_text("not the farm's"); w.start(); until("all up", lambda: b.up("007a", "007b") and "renders/late/2.png" in b.files()); b.complete("007a", "007b")
    assert sorted(b.starts()) == ["007a", "007b"] and [m for m in b.log() if "late" in m] == ["Renders: late, part 1", "Renders: late, part 2"] and "renders/other/y.png" in b.files()
    assert [git(w.tools / "farm/up.git", "config", k).strip() for k in ("user.name", "http.postbuffer")] == ["test", "524288000"], "the repository for the pictures has the clone's settings"
    (s1, e1), (s2, e2) = sorted((s, e) for _, s, e in b.spans()); assert s2 >= e1, "a kit without slots: one at a time"; assert len(b.done()) == 32 and not b.state("done/000-old.json").get("at")
    until("idle", lambda: not b.state().get("running")); w.term(); a = w.work / "out/007a"; u = w.tools / "farm/uploaded.json"; d = json.loads(u.read_text()); d["007a"]["at"] = "2026-01-01T00:00:00Z"; u.write_text(json.dumps(d)); os.utime(a, (1, 1))
    wt = w.work / "wt/gone"; git(w.clone, "worktree", "add", "-q", "--detach", str(wt), "origin/main"); fresh = w.work / "wt/fresh"; git(w.clone, "worktree", "add", "-q", "--detach", str(fresh), "origin/main")
    os.utime(git(wt, "rev-parse", "--path-format=absolute", "--git-path", "index"), (1, 1)); os.utime(wt / ".git", (1, 1)); (w.tools / "farm/worktrees.json").write_text(json.dumps({str(wt): "2026-01-01T00:00:00Z", str(fresh): "2026-01-01T00:00:00Z", str(w.work / "out/mine"): "2026-01-01T00:00:00Z"}))
    w.start(); until("cleaned", lambda: not a.exists() and not wt.exists()); time.sleep(.5); assert (o / "x").exists() and fresh.exists() and (w.work / "out/007b").exists() and w.log().count("cleaned ") == 2, [l for l in w.log().splitlines() if "cleaned" in l]

def case_wave():
    """The wave check's cases side by side: same files, lines and exit codes; a case that fails beside others counts only when it fails alone too."""
    d = BASE / "wave"; shutil.rmtree(d, ignore_errors=True); [(d / x).mkdir(parents=True) for x in ("tools", "co/web", "kit/lab")]; (d / "co/web/index.html").write_text("x"); shutil.copy2(HERE.parent / "render/slots.js", d / "kit/slots.js")
    (d / "tools/run_all.sh").write_text('CASES=${CASES:-"a:2027-01-05:9 b:2027-01-01:11 c:2027-01-01:10"}\nTN=-1,0,1\n'); (d / "kit/build_page.py").write_text("import os, sys\nsys.exit(os.path.exists('NOBUILD') and 'no such page' or 0)\n")
    (d / "tools/wavecheck.js").write_text("""const fs=require('fs'), [out,spot,day,hour]=process.argv.slice(2), T=process.env.T, n=fs.existsSync(T+'/'+spot) ? +fs.readFileSync(T+'/'+spot,'utf8') : 0; fs.writeFileSync(T+'/'+spot,String(n+1)); fs.appendFileSync(T+'/events','+'); fs.mkdirSync(out,{recursive:true});
setTimeout(()=>{ fs.appendFileSync(T+'/events','-'); if ((process.env.BAD||'')===spot && n<+process.env.TIMES) { console.log('3s ERROR '+process.env.WHY); process.exit(2); } fs.writeFileSync(out+'/wavecheck.json',JSON.stringify({spot,day,hour})); },400);""")
    (d / "kit/lab/lab.js").write_text("const fs=require('fs'); fs.mkdirSync(process.argv[2],{recursive:true}); if (process.argv[3].startsWith('c')) { console.log('LAB no throwing column'); process.exit(2); } fs.writeFileSync(process.argv[2]+'/lab.json','{}');")
    (d / "tools/analyse.py").write_text("import glob, json, os, sys\nos.environ.get('NOSUM') and sys.exit('no numbers')\njson.dump(sorted(json.load(open(f))['spot'] for f in glob.glob(sys.argv[1] + '/*/wavecheck.json')), open(sys.argv[1] + '/summary.json', 'w'))\n")
    def go(name, **env):
        t = d / f"t-{name}"; t.mkdir(); w = d / f"w-{name}"; e = {**{k: v for k, v in os.environ.items() if k != "CASES"}, "KIT": str(d / "kit"), "SLOTS": str(d / "slots"), "T": str(t), "LANES": "3", "GPU_SLOTS": "3", "TIMES": "9", "WHY": "x", **env}
        r = subprocess.run(["node", HERE / "wave_all.js", d / "tools", d / "co", w], capture_output=True, text=True, env=e, timeout=60); log = (w / "run.log").read_text(); ev = (t / "events").read_text() if (t / "events").exists() else ""
        assert not list((d / "slots").glob("*.held")) if (d / "slots").exists() else True; return r.returncode, r.stdout, log, json.loads((w / "summary.json").read_text()) if (w / "summary.json").exists() else None, ev
    rc, out, log, s, ev = go("good"); assert rc == 0 and s == ["a", "b", "c"] and ev.startswith("+++") and all(f"{c} done" in log for c in ("a-0105-9", "b-0101-11", "c-0101-10")) and "wavecheck done" in out, (rc, out, log, s, ev)
    rc, out, log, s, ev = go("once", BAD="b", TIMES="1"); assert rc == 0 and s == ["a", "b", "c"] and "measured again alone: good" in log and "failed (exit" not in out, (rc, out, log, s)
    rc, out, log, s, ev = go("bad", BAD="b"); assert rc == 1 and s == ["a", "c"] and "b-0101-11: wavecheck failed (exit 2): 3s ERROR x" in out and ev.count("+") == 4, (rc, out, log, s, ev)
    rc, out, log, s, ev = go("untranslated", BAD="a", WHY="web/gpu/shaders.json has no translation for program 12"); assert rc == 4 and s is None and "stopped: translate" in out, (rc, out, log, s)
    rc, out, log, s, ev = go("nosum", NOSUM="1"); assert rc == 3 and "analyse failed: no numbers" in out, (rc, out)
    (d / "co/NOBUILD").write_text(""); rc, out, log, s, ev = go("nobuild"); assert rc == 2 and "page build failed: no such page" in out and not ev, (rc, out)
    assert subprocess.run(["node", HERE / "wave_all.js", "--knows", d / "tools"]).returncode == 1, "another run_all.sh runs as it is"; shutil.rmtree(d)

def case_compile():
    """Heavy programs side by side: a no is measured again alone; a yes with room is kept while nothing that matters has changed, a no never."""
    d = BASE / "compile"; shutil.rmtree(d, ignore_errors=True); [(d / f"node_modules/{x}").mkdir(parents=True) for x in ("playwright", "playwright-core")]
    for x in ("playwright", "playwright-core"): (d / f"node_modules/{x}/package.json").write_text('{"version": "1.0.0", "main": "index.js"}'); (d / f"node_modules/{x}/index.js").write_text("")
    script = """#!/usr/bin/env node
"use strict";
const fs=require('fs'), wgsl=(parts,s)=>s.parts.map(i=>parts[i]).join(''), {parts,programs}=JSON.parse(fs.readFileSync(__dirname+'/shaders.json','utf8'));
const limit=+process.env.COMPILE_MB || 375; let now=0;
async function check(key) {
  const {mb,flaky}=programs[key], beside=++now>1; fs.appendFileSync(__dirname+'/events',key+(beside ? '* ' : ' ')); await new Promise(r=>setTimeout(r,150)); now--; const ok=mb<=limit && !(flaky && beside);
  console.log(`${key.padEnd(15)} ${(1.5).toFixed(1).padStart(6)} s ${String(mb).padStart(5)} MB  ${ok ? 'ok' : 'FAIL over'}`); return ok;
}
(async()=>{
  const named=process.argv.slice(2), keys=named.length ? named : Object.keys(programs);
  let failed=0;
  for (const key of keys) if (!await check(key)) failed++;
  console.log(failed ? `${failed} of ${keys.length} programs failed` : `All ${keys.length} programs compile within ${limit} MB`);
  process.exit(failed ? 1 : 0);
})();
"""
    chrome = d / "chrome"; chrome.write_text("#!/bin/sh\necho Chrome 1\n"); chrome.chmod(0o755); (d / "compile_check.js").write_text(script)
    P = {k: {"mb": 200, "vertex": {"parts": [i]}, "fragment": {"parts": [0]}} for i, k in enumerate("abcd")}; parts = ["p0", "p1", "p2", "p3"]
    def go(tool=HERE / "quick_compile.js", **env):
        (d / "events").unlink(missing_ok=True); (d / "shaders.json").write_text(json.dumps({"parts": parts, "programs": P})); e = {**os.environ, "NODE_PATH": str(d / "node_modules"), "CHROME": str(chrome), "COMPILE_KEPT": str(d / "kept"), "COMPILE_JOBS": "4", **env}
        r = subprocess.run(["node", *([tool] if tool else []), d / "compile_check.js"], capture_output=True, text=True, env=e, timeout=60); ev = (d / "events").read_text().split() if (d / "events").exists() else []; return r.returncode, r.stdout, sorted(x.rstrip("*") for x in ev), r.stderr
    rc, out, ev, err = go(); assert rc == 0 and ev == list("abcd") and "All 4 programs compile within 375 MB" in out and (d / "events").read_text().count("*") == 3, (rc, out, ev, err)
    rc, out, ev, err = go(); assert rc == 0 and ev == [] and out.count("ok, kept from") == 4, (rc, out, ev, err)
    parts[1] = "new code"; rc, out, ev, err = go(); assert rc == 0 and ev == ["b"], (out, ev)                                    # its code
    chrome.write_text("#!/bin/sh\necho Chrome 2\n"); assert go()[2] == list("abcd") and go()[2] == []                            # another Chrome
    assert go(COMPILE_MB="300")[2] == list("abcd"); (d / "compile_check.js").write_text(script.replace("now=0;", "now=0; ")); assert go()[2] == list("abcd")     # the limit, the script
    P["c"].update(mb=400, fragment={"parts": [1]}); rc, out, ev, err = go(); assert rc == 1 and ev == ["c", "c"] and out.strip().endswith("1 of 4 programs failed") and "again, alone: c" in out, (out, ev); assert go()[2] == ["c", "c"], "a no is never kept"
    P["c"].update(mb=370); rc, out, ev, err = go(); assert rc == 0 and ev == ["c", "c"] and go()[2] == ["c", "c"], "near the limit it is measured alone, and every time"
    P["c"].update(mb=200); P["d"].update(flaky=1, fragment={"parts": [2]}); P["a"].update(fragment={"parts": [3]}); rc, out, ev, err = go(); assert rc == 0 and "again, alone: d" in out and ev == list("acdd"), (out, ev)
    (d / "compile_check.js").write_text(script.replace("for (const key of keys) if (!await check(key)) failed++;", "for (const k of keys) if (!await check(k)) failed++;")); rc, out, ev, err = go(); assert "as it is" in out and ev == list("abcd") and rc == 0, (out, ev, err)
    shutil.rmtree(d)


def run(name, f):
    t = time.monotonic()
    try: f(); return name, None, time.monotonic() - t
    except BaseException as e:
        for b in beds.get(name, []):
            for p in b.procs:
                if p.poll() is None: p.send_signal(signal.SIGUSR1)
        time.sleep(.5); logs = "".join(f"--- end of {p.parent.parent.name}/farm.log\n" + "".join(p.read_text().splitlines(True)[-12:]) for b in beds.get(name, []) for p in b.dir.glob("*/tools/farm.log"))
        kept = [shutil.copytree(b.dir, BASE / f"{name}.failed-{time.time():.0f}", symlinks=True, ignore=shutil.ignore_patterns("*.lock")) for b in beds.get(name, []) if b.dir.exists()]
        return name, "".join(traceback.format_exception(type(e), e, e.__traceback__)[-3:]) + logs + f"    kept in {kept}", time.monotonic() - t
    finally:
        for b in beds.pop(name, []): b.close()

beds, made = {}, Bed.__init__
def noted(self, name, **env): beds.setdefault(name, []).append(self); made(self, name, **env)
Bed.__init__ = noted

def main():
    cases = {k[5:]: f for k, f in globals().items() if k.startswith("case_")}; want = sys.argv[1:] or list(cases); t = time.monotonic()
    want.sort(key=lambda n: -{"points": 10, "points2": 10, "crash": 9, "stop": 8, "race": 7, "disk": 6, "faults": 6, "exclusive": 5}.get(n, 1)); BASE.mkdir(parents=True, exist_ok=True); bad = 0
    with ThreadPoolExecutor(int(os.environ.get("AT_ONCE", 4))) as pool:
        for f in [pool.submit(run, n, cases[n]) for n in want]:
            name, err, s = f.result(); bad += bool(err); print(f"{'FAILED' if err else 'ok    '} {name:10s} {s:5.1f} s  {(cases[name].__doc__ or '').strip().splitlines()[0]}" + (f"\n{err}" if err else ""), flush=True)
    print(f"{len(want) - bad} of {len(want)} cases passed in {time.monotonic() - t:.0f} s, load {os.getloadavg()[0]:.0f} on {os.cpu_count()} cores"); return 1 if bad else 0

if __name__ == "__main__": sys.exit(main())
