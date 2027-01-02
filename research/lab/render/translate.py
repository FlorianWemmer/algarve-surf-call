"""Translate the shaders of a checkout as its own wgsl.py does, without that script's waiting.

    python translate.py CHECKOUT THREE_MODULE SLANGC          writes CHECKOUT/web/gpu/shaders.json
    python translate.py CHECKOUT THREE_MODULE SLANGC --check  also walks the beaches the old way (4 more minutes) and compares

Every branch has its own research/lab/gpu/wgsl.py (its DEPTHS, its digest), and that one is run, to the letter. Two
things are exchanged:
- collect(), which slept 4.5 s at each beach, for collect.py next to the kit's wgsl.py (it waits for the page's signals);
- the walk itself, when the page differs from one already walked only inside its pieces of GLSL: the programs are then the
  same compositions with the new pieces (collect.py), kept in SLANG_CACHE/walks. TRANSLATE_WALK=1 walks all the same;
- the page of the stored forecast, which is the same for every commit with the same engine, data and page scripts: SLANG_CACHE/pages;
- with env ROUGH=<file>, a page that must be walked gets a guess first (guess() in collect.py), written there and announced with the
  line "ROUGH <programs>" on stdout, while the walk goes on, and a second one with what the walk has seen at its first beaches. A page asks for a program by a key over its whole text: with a guess it
  finds the right one or none ("No WGSL for ..."), never a wrong one. run.js takes pictures with it and repeats those that missed one;
- slangc for the same source, flags and compiler is not run a second time: its output is kept in SLANG_CACHE
  (default: ~/.cache/surf-wgsl). Only good runs are kept.
Exit codes, for run.js, which runs the branch's own wgsl.py after every failure but 4:
4  the shaders were collected, and the branch's wgsl.py then failed on them (GLSL that Slang refuses): so would the old way
5  the branch changed collect() or its walk itself (KNOWN lists the walks replaced here): nothing was done. After such a change
   run this with --check on that branch; if both walks agree, add the new number to KNOWN, or every translation takes 4 minutes again
On 1 Jan 2027 the result was byte for byte the committed shaders.json of every branch tried (research/lab/render/README.md).
"""
import ast, contextlib, copy, hashlib, json, os, queue, re, shutil, subprocess, sys, tempfile, threading, time, types
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

KIT = Path(__file__).resolve().parent
KNOWN = {"ee7bb35fa7", "471dc2c500", "073f4364ba"}        # sha1 of wgsl.py from "BLIND = " to its end, without the text of BLIND: the walk here takes the branch's own


WALKS = 2          # walks at once on this machine: each keeps four pages busy
CACHE = Path(os.environ.get("SLANG_CACHE") or Path.home() / ".cache/surf-wgsl")


def sha(*parts):
    h = hashlib.sha256()
    for p in parts:
        b = p if isinstance(p, bytes) else str(p).encode("utf-8")
        h.update(f"{len(b)} ".encode() + b)
    return h.hexdigest()


def kept(name, text=None, most=0):
    """A file of the cache: its text, or None. With `text` it is written, and only the `most` used last stay."""
    f = CACHE / name
    try:
        if text is None:
            made = f.read_text(encoding="utf-8")
            os.utime(f)
            return made
        f.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile("w", dir=f.parent, delete=False, encoding="utf-8") as aside:
            aside.write(text)
        os.replace(aside.name, f)
        for old in sorted(f.parent.iterdir(), key=lambda x: -x.stat().st_mtime)[most:]:
            old.unlink(missing_ok=True)
    except OSError as e:          # not there; or a full disk, which must not stop a translation
        if text is not None:
            print(f"translate: not kept: {e}", file=sys.stderr)
    return None


def inputs(root, *paths, but=()):
    """A name for what these files of a checkout hold, as they lie there: git's own numbers, and the content of changed and new files."""
    git = lambda *a: subprocess.run(["git", "-C", str(root), *a, "--", *paths], capture_output=True, check=True).stdout.decode("utf-8", "surrogateescape").split("\0")
    held = {l.split("\t", 1)[1]: l.split("\t", 1)[0] for l in git("ls-files", "-s", "-z") if l}
    for line in git("status", "--porcelain", "-z", "--no-renames", "-uall"):
        if line:
            f = Path(root) / line[3:]
            held[line[3:]] = sha(f.read_bytes()) if f.is_file() else "gone"
    return sha(json.dumps(sorted(x for x in held.items() if x[0] not in but)))


@contextlib.contextmanager
def turn(name, n=1):
    """One of n turns over all translations of this machine. A process that ends, however, gives its turn back."""
    try:
        import fcntl
        (CACHE / "turns").mkdir(parents=True, exist_ok=True)
        files = [open(CACHE / "turns" / f"{name}-{i}", "w") for i in range(n)]
    except (ImportError, OSError):
        yield
        return
    try:
        have = None
        while have is None:
            for f in files:
                try:
                    fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    have = f
                    break
                except OSError:
                    pass
            else:
                time.sleep(.05)
        yield
    finally:
        for f in files:
            f.close()


def old_slang(days=10):
    """Once a day: what slangc made goes when nobody asked for it in `days`."""
    mark = CACHE / "cleaned"
    try:
        if mark.exists() and time.time() - mark.stat().st_mtime < 86400:
            return
        mark.parent.mkdir(parents=True, exist_ok=True)
        mark.touch()
        for f in [*CACHE.glob("[0-9a-f][0-9a-f]/*"), *CACHE.glob("turns/*")]:
            if time.time() - f.stat().st_mtime > days * 86400:
                f.unlink(missing_ok=True)
    except OSError:
        pass


def slang_cache(slangc):
    """subprocess for wgsl.py, whose only use of it is slangc: [slangc, flags..., -reflection-json J, -o W, SOURCE]."""
    folder = CACHE
    stat = Path(slangc).resolve().stat()
    compiler = f"{stat.st_size} {stat.st_mtime_ns}"
    count = {"kept": 0, "made": 0}

    def run(cmd, **options):
        try:
            reflection, code, source = cmd.index("-reflection-json") + 1, cmd.index("-o") + 1, len(cmd) - 1
            flags = [a for i, a in enumerate(cmd) if i not in (0, reflection, code, source)]
            name = hashlib.sha256("\0".join([compiler, *flags, Path(cmd[source]).read_text(encoding="utf-8")]).encode("utf-8")).hexdigest()
        except (ValueError, OSError):
            return subprocess.run(cmd, **options)
        kept = [folder / name[:2] / f"{name}{end}" for end in (".json", ".wgsl")]
        if all(k.is_file() for k in kept):
            for k, to in zip(kept, (cmd[reflection], cmd[code])):
                Path(to).write_bytes(k.read_bytes())
                if time.time() - k.stat().st_mtime > 86400:          # used: old_slang() leaves it
                    os.utime(k)
            count["kept"] += 1
            return subprocess.CompletedProcess(cmd, 0, "", "")
        with turn("slangc", os.cpu_count() or 8):
            done = subprocess.run(cmd, **options)
        count["made"] += 1
        if done.returncode == 0:
            try:
                kept[0].parent.mkdir(parents=True, exist_ok=True)
                for k, made in zip(kept, (cmd[reflection], cmd[code])):
                    with tempfile.NamedTemporaryFile(dir=k.parent, delete=False) as f:
                        f.write(Path(made).read_bytes())
                    os.replace(f.name, k)
            except OSError as e:          # a full disk must not stop a translation
                print(f"translate: not kept: {e}", file=sys.stderr)
        return done

    return types.SimpleNamespace(run=run, count=count)


class Walker:
    """The walk in a thread of its own. What it has to say comes in `news`: ("early", programs), then ("end", None)."""
    def __init__(self, walk):
        self.found = self.wrong = None
        self.news = queue.SimpleQueue()
        self.thread = threading.Thread(target=self.go, args=(walk,), daemon=True)
        self.thread.start()

    def go(self, walk):
        try:
            self.found = walk(lambda programs: self.news.put(("early", programs)))
        except BaseException as e:
            self.wrong = e
        self.news.put(("end", None))

    def end(self):
        self.thread.join()
        if self.wrong:
            raise self.wrong
        return self.found


def main(checkout, three, slangc, check=False, only_page=False):
    start = time.time()
    if str(KIT) not in sys.path:
        sys.path.append(str(KIT))
    from forecast_cache import first
    first()
    script = Path(checkout).resolve() / "research/lab/gpu/wgsl.py"
    text = script.read_text(encoding="utf-8")
    walk = hashlib.sha1(re.sub(r'(?s)BLIND = """.*?"""', "BLIND", text[text.index("BLIND = "):], count=1).encode("utf-8")).hexdigest()[:10] if "BLIND = " in text else "none"
    if walk not in KNOWN:
        print(f"translate: this branch has a walk of its own ({walk}): run its research/lab/gpu/wgsl.py", file=sys.stderr)
        raise SystemExit(5)

    # The script without its last block, as a module; then that block, in the same module.
    tree = ast.parse(text, str(script))
    last = tree.body[-1]
    if not (isinstance(last, ast.If) and "__main__" in ast.unparse(last.test)):
        raise SystemExit("translate: wgsl.py does not end with its main block")
    root = script.parents[3]
    # replay.py builds the page of the stored forecast. It loads the engine for that, a second: only when the page is not kept.
    replay, its = types.ModuleType("replay"), {}
    replay.ROOT = root

    def archived_page():
        if not its:
            own = types.ModuleType("replay_of_the_branch")
            own.__file__ = str(script.parents[1] / "replay.py")
            exec(compile(Path(own.__file__).read_text(encoding="utf-8"), own.__file__, "exec"), own.__dict__)
            sys.path.insert(0, str(KIT))
            import forecast_cache
            forecast_cache.install(sys.modules["model"])
            its["page"] = own.archived_page()
        return its["page"]

    replay.archived_page = archived_page
    sys.modules["replay"] = replay
    wgsl = types.ModuleType("wgsl")
    wgsl.__file__ = str(script)
    exec(compile(ast.Module(tree.body[:-1], []), str(script), "exec"), wgsl.__dict__)
    slow, tools, walked = wgsl.collect, slang_cache(slangc), []
    wgsl.subprocess = tools
    sys.path[:0] = [str(KIT.parent / "gpu"), str(KIT)]
    import collect
    web, survey = root / "web", root / "web/survey.json"
    old_slang()

    def page():
        """The page, with web/survey.json beside it. Kept by what it is made of: all but the scripts it loads by themselves."""
        if not apart:
            return archived_page()
        name = "pages/" + inputs(root, "engine", "data", "shared", "web", "research/lab/replay.py", but={f"web/{m}" for m in collect.MODULES} | {"web/gpu/shaders.json", "web/survey.json", "web/index.html"}) + ".json"
        have = json.loads(kept(name) or "null")
        if not have:
            with contextlib.nullcontext() if only_page else turn(name[6:22]):      # several builds of one main at once: the first makes the page, the others take it
                have = json.loads(kept(name) or "null")
                if not have and not only_page:
                    # In a process of its own: while replay.py builds, Path.write_text does nothing in all of its process, and a guess writes files.
                    subprocess.run([sys.executable, __file__, str(checkout), three, slangc, "--page"])
                    have = json.loads(kept(name) or "null")
                if not have:
                    made = archived_page()
                    if survey.is_file():
                        kept(name, json.dumps({"page": made, "survey": survey.read_text(encoding="utf-8")}), 12)
                    return made
        if not survey.is_file() or survey.read_text(encoding="utf-8") != have["survey"]:
            survey.write_text(have["survey"], encoding="utf-8")
        return have["page"]

    def guessed():
        walks = []
        for f in sorted((CACHE / "guess").glob("*.json"), key=lambda x: -x.stat().st_mtime):
            try:
                walks.append(json.loads(f.read_text(encoding="utf-8")))
            except (OSError, ValueError):
                pass
        return collect.keys(wgsl, made) if (made := collect.guess(walks, apart[1])) else None

    def guesses(walker):
        """Writes one guess after the other until the walk is through; then what it found."""
        made, wrong, folder = {}, [], tempfile.mkdtemp()

        def translated(item):
            try:
                return wgsl.translate(item, slangc, folder)
            except (Exception, SystemExit) as e:          # a program that was guessed wrong, or one for the end to complain about
                wrong.append(f"{type(e).__name__}: {str(e)[:160]}")
                return item[0], None

        def rough(programs):
            new = {k: p for k, p in programs.items() if k not in made}
            if not new:
                return
            with ThreadPoolExecutor(8) as pool:
                made.update(pool.map(translated, new.items()))
            good = {k: p for k, p in made.items() if p}
            wgsl.write(copy.deepcopy(good))           # it takes them apart
            shutil.copyfile(web / "gpu/shaders.json", os.environ["ROUGH"] + ".part")
            os.replace(os.environ["ROUGH"] + ".part", os.environ["ROUGH"])
            print(f"ROUGH {len(good)}", flush=True)
            print(f"translate: a guess of {len(good)} programs after {time.time() - start:.1f} s, page and walk go on{f'; {len(wrong)} did not translate, the first: {wrong[0]}' if wrong else ''}", file=sys.stderr)

        def attempt(make):
            try:
                rough(make() or {})
            except (Exception, SystemExit) as e:
                print(f"translate: no guess: {type(e).__name__}: {str(e)[:300]}", file=sys.stderr)

        attempt(guessed)
        while True:
            what, programs = walker.news.get()
            if what == "end":
                shutil.rmtree(folder, ignore_errors=True)
                found = walker.end()
                print(f"translate: {len(found.keys() - {k for k, p in made.items() if p})} of the programs were in no guess", file=sys.stderr)
                return found
            attempt(lambda: collect.keys(wgsl, [(v, f, d) for v, f, d in programs]))

    def collected(module, early=None):
        """The programs of this page: put together from an earlier walk, or walked."""
        html, parts = page(), apart
        if not parts or "function oceanScene(" in html or not survey.is_file():
            with turn("walk", WALKS):
                return collect.collect(wgsl, module, html)
        # Everything the page runs or reads, but the text of its GLSL. Of the photos of the land only which there are.
        files = sorted(f for f in web.rglob("*") if f.is_file() and f.parent.name != "gpu" and f.name not in (*collect.MODULES, "index.html", "template.html"))
        name = "walks/" + sha(re.sub(r"\?v=\w+", "", html), *(x for m in collect.MODULES for x in (m, collect.hollow(parts[0][m]))), wgsl.BLIND, (KIT.parent / "gpu/collect.py").read_bytes(), Path(module).read_bytes(),
                              *(x for n, b in sorted(collect.helpers(web).items()) for x in (n, b)),
                              *(x for f in files for x in (f.relative_to(web).as_posix(), b"" if "land" in f.parts else f.read_bytes()))) + ".json"

        def known():
            made = None if os.environ.get("TRANSLATE_WALK") else json.loads(kept(name) or "null")
            if made:
                print("translate: the page differs from one walked before only in the text of its GLSL", file=sys.stderr)
                return collect.keys(wgsl, collect.composed(made, parts[1]))

        def keep(made):
            kept(name, json.dumps(made), 300)
            kept("guess/" + name.rpartition("/")[2], json.dumps({"texts": parts[1], "made": made}), 16)

        if found := known():
            return found
        with turn(name[6:22]):                       # the same page in another translation: its walk serves both
            if found := known():
                return found
            with turn("walk", WALKS):
                return collect.collect(wgsl, module, html, apart=parts, keep=keep, early=early)

    def fast(module):
        # A guess needs only the text of the GLSL. The page, which a new main builds again (20 s on a busy Mac), and the walk go on beside it.
        found = guesses(Walker(lambda early: collected(module, early))) if apart and os.environ.get("ROUGH") and not check else collected(module)
        print(f"translate: {len(found)} programs collected in {time.time() - start:.1f} s", file=sys.stderr)
        if check:
            old = slow(module)
            if {k: list(v) for k, v in old.items()} != {k: list(v) for k, v in found.items()}:
                raise SystemExit(f"translate: the old walk found {len(old)} programs, this one {len(found)}; only old {sorted(old.keys() - found.keys())}, only new {sorted(found.keys() - old.keys())}")
            print("translate: the old walk finds the same programs", file=sys.stderr)
        walked.append(len(found))
        return found

    # Only for a page that loads the scene's scripts as modules; until 2 Jan 2027 they were written into index.html.
    apart = collect.taken_apart(web) if "import('./ocean.js')" in (web / "app.js").read_text(encoding="utf-8") else None
    if only_page:
        page()
        return
    wgsl.collect = fast
    sys.argv = [str(script), three, slangc]
    try:
        exec(compile(ast.Module(last.body, []), str(script), "exec"), wgsl.__dict__)
    except (Exception, SystemExit) as e:
        if not walked:
            raise
        print(f"translate: wgsl.py of this branch failed on the collected shaders: {type(e).__name__}: {e}", file=sys.stderr)
        raise SystemExit(4)
    print(f"translate: {tools.count['made']} stages through slangc, {tools.count['kept']} kept from before, {time.time() - start:.1f} s in all", file=sys.stderr)


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a not in ("--check", "--page")]
    if len(args) != 3:
        raise SystemExit(__doc__)
    main(*args, check="--check" in sys.argv, only_page="--page" in sys.argv)
