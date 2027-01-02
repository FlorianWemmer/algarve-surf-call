"""A finished page for every commit that differs only in its 3D files, for page builds of the kit.

Builders change the 3D scene. Since 2 Jan 2027 its files stand beside web/index.html, which holds only their names and, as ?v=...,
ten digits of a hash over them. Each commit still cost a whole build: 4 s of work, 15 to 40 s on a busy computer. Here a finished page is
kept under a key of every tracked file the build may read, and for another commit with the same key only those ten digits are replaced.

Kept is a page only if all of this held while it was built: it read nothing outside the key (OUTSIDE says what the key leaves out, an
audit hook watches every file that is opened), the checkout had no changed or new file in the key, and the ten digits are what fingerprint()
says. Otherwise, and for the old form of the page, for NOW=real, RUN=keep and WARNINGS=keep, everything is built as before.
PAGE_CACHE=0 switches it off, another value is the folder (default ~/.cache/surf-pages).
"""
import hashlib, json, os, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path

KEEP = 60                                                       # newest pages kept, 2 MB each
SCENE = re.compile(r"web/(?:ocean|shore|surfer|cinema)\.js$|web/gpu/[^/]+\.js(?:on)?$")
OUTSIDE = re.compile(r"(?:agents|research|wave-pictures|docs|private|trips|\.github|\.claude|data/runs|data/archive|shared/forecasts|web/land)/|engine/(?!recommend\.js$)[^/]+\.js$|[^/]+\.md$|\.git")
MADE = re.compile(r"data/raw/latest\.json$|data/today\.json$|web/(?:survey\.json|index\.html)$|.*__pycache__/")      # by the build itself


def fingerprint(web, names):
    """As page() in engine/build.py; checked against a real build before anything is kept."""
    return hashlib.sha256(b"".join((web / n).read_bytes() for n in names)).hexdigest()[:10]


class Page:
    def __init__(self, checkout, run, now):
        self.root, self.key, self.opened = Path(checkout), None, set()
        where, e = os.environ.get("PAGE_CACHE", ""), os.environ
        self.folder = Path(where or Path.home() / ".cache/surf-pages")
        if where == "0" or run == "keep" or now == "real" or e.get("WARNINGS") == "keep":
            return
        git = lambda *a: subprocess.run(["git", "-C", str(self.root), *a], capture_output=True, text=True, check=True).stdout
        try:
            build = (self.root / "engine/build.py").read_text(encoding="utf-8")
            scene = re.search(r"^SCENE = \(([^)]*)\)", build, re.M)
            if not scene or 'hexdigest()[:10]' not in build:
                return
            self.names = [*re.findall(r'"([^"]+)"', scene[1]), *sorted(f"gpu/{p.name}" for p in (self.root / "web/gpu").glob("*.js*")), "survey.json"]
            counts = lambda path: not SCENE.match(path) and not OUTSIDE.match(path)
            if any(counts(l[3:].strip('"')) for l in git("status", "--porcelain", "-uall").splitlines()):
                return
            files = [l for l in git("ls-tree", "-r", "HEAD").splitlines() if counts(l.split("\t", 1)[1])]
            kit = Path(__file__).resolve().parent
            own = [hashlib.sha256((kit / n).read_bytes()).hexdigest() for n in ("page_cache.py", "build_page.py", "forecast_cache.py")]
            env = sorted((k, v) for k, v in e.items() if k.startswith("SURF_"))
            self.key = hashlib.sha256(json.dumps([files, self.names, run, now, sys.version, own, env]).encode()).hexdigest()
        except (OSError, subprocess.CalledProcessError):
            pass

    def put(self):
        """The kept page, also one that another run is making at this moment. False: this run has to build it."""
        if not self.key:
            return False
        if self.take():
            return True
        try:
            import fcntl
            self.folder.mkdir(parents=True, exist_ok=True)
            self.lock = open(self.folder / f"{self.key}.lock", "w")      # until this process ends
            fcntl.flock(self.lock, fcntl.LOCK_EX)
        except (ImportError, OSError):
            return False
        return self.take()

    def take(self):
        """Writes the kept page for this commit's 3D files. False: there is none."""
        try:
            at, web = self.folder / self.key, self.root / "web"
            html, old = (at / "index.html").read_bytes(), (at / "hash").read_text()
            shutil.copyfile(at / "survey.json", web / "survey.json")
            new = fingerprint(web, self.names)
            (web / "index.html.part").write_bytes(html.replace(old.encode(), new.encode()))
            os.replace(web / "index.html.part", web / "index.html")
            os.utime(at)
            return True
        except (OSError, TypeError):
            if self.key:                                        # none, or a damaged one: it makes room for the next
                shutil.rmtree(self.folder / self.key, ignore_errors=True)
            return False

    def watch(self):
        root = os.path.realpath(self.root) + os.sep

        def hook(event, args):
            if event == "open" and isinstance(args[0], (str, bytes, os.PathLike)):
                path = os.path.realpath(os.fsdecode(args[0]))
                if path.startswith(root):
                    self.opened.add(path[len(root):])
        if self.key:
            sys.addaudithook(hook)

    def keep(self, run):
        """After a real build."""
        if not self.key:
            return
        web = self.root / "web"
        try:
            odd = sorted(p for p in self.opened if OUTSIDE.match(p) and not p.startswith((".git", "shared/")) and p != f"data/runs/{run}.json.gz")
            tracked = set(subprocess.run(["git", "-C", str(self.root), "ls-files"], capture_output=True, text=True, check=True).stdout.splitlines())
            odd += sorted(p for p in self.opened if p not in tracked and not MADE.match(p) and not p.startswith((".git", "shared/")) and (self.root / p).is_file())
            html, now = (web / "index.html").read_bytes(), fingerprint(web, self.names)
            if odd or self.imports(html, now) != sum(n.endswith(".js") for n in self.names) or b"function oceanScene(" in html:
                print(f"page_cache: not kept: {'reads ' + ', '.join(odd[:4]) if odd else 'its form is not known'}", file=sys.stderr)
                return
            self.folder.mkdir(parents=True, exist_ok=True)
            new = Path(tempfile.mkdtemp(dir=self.folder, prefix=".new-"))
            (new / "index.html").write_bytes(html)
            shutil.copyfile(web / "survey.json", new / "survey.json")
            (new / "hash").write_text(now)
            try:
                os.replace(new, self.folder / self.key)
            except OSError:                                     # somebody else kept the same page
                shutil.rmtree(new, ignore_errors=True)
            for old in self.folder.glob("*.lock"):
                if time.time() - old.stat().st_mtime > 86400:
                    old.unlink(missing_ok=True)
            for old in sorted((p for p in self.folder.iterdir() if p.is_dir()), key=lambda p: p.stat().st_mtime)[:-KEEP]:
                shutil.rmtree(old, ignore_errors=True)
        except (OSError, subprocess.CalledProcessError) as e:
            print(f"page_cache: not kept: {e}", file=sys.stderr)

    def imports(self, html, now):
        """How many of the scene's scripts stand in the import map with these ten digits."""
        return sum(f'"./{n}?v={now}"'.encode() in html for n in self.names if n.endswith(".js"))
