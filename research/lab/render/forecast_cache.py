"""model.run() of a checkout, calculated once for all commits that share it, for page builds and translations of the kit.

Builders change the 3D scene, not the forecast: the newest 60 gpu/* branches of 1 Jan 2027 all had the same Python engine.
Each still spent two thirds of every page build on the same forecast. install(model) keeps the result under a key of
everything it is made from: the engine's .py and .json files, data/geo, the group's taste and trip (shared/*.json), the
SURF_* environment, the version of Python, and the forecast pull and corrections it is called with. Any change of these
is another key. A lazy run is never kept, nor one that changes what it was given. FORECAST_CACHE=0 switches it off,
another value is the folder (default ~/.cache/surf-forecast-runs).
"""
import ctypes, hashlib, os, pickle, sys, tempfile
from pathlib import Path

KEEP = 40                                                       # newest results kept, a few MB each


def first():
    """This thread runs beside the browsers, not after them. On a Mac Chrome puts its threads in the highest class: a page build, 3 s of work, took 10 to 27 s."""
    if sys.platform == "darwin":
        try:
            ctypes.CDLL(None).pthread_set_qos_class_self_np(0x21, 0)                # QOS_CLASS_USER_INTERACTIVE
        except (OSError, AttributeError):
            pass


def plain(x):
    """The same text for the same content: learn.corrections() fills one table in the order of a set, another every run."""
    if isinstance(x, dict):
        return "{" + ",".join(sorted(f"{plain(k)}:{plain(v)}" for k, v in x.items())) + "}"
    if isinstance(x, (set, frozenset)):
        return "s(" + ",".join(sorted(map(plain, x))) + ")"
    if isinstance(x, (list, tuple)):
        return type(x).__name__ + "[" + ",".join(map(plain, x)) + "]"
    return f"{type(x).__name__} {x!r}"


def install(model):
    where = os.environ.get("FORECAST_CACHE", "")
    if where == "0":
        return
    folder, root, run = Path(where or Path.home() / ".cache/surf-forecast-runs"), Path(model.ROOT), model.run
    files = sorted(p for d, ends in (("engine", (".py", ".json")), ("data/geo", ("",)), ("shared", (".json",))) for p in (root / d).glob("*") if p.is_file() and p.name.endswith(ends))
    made_of = hashlib.sha256(repr((sys.version, sorted((k, v) for k, v in os.environ.items() if k.startswith("SURF_")))).encode("utf-8"))
    for p in files:
        made_of.update(f"\0{p.relative_to(root)}\0{hashlib.sha256(p.read_bytes()).hexdigest()}".encode("utf-8"))

    def kept(raw=None, corr=None, **options):
        if raw is None or options:
            return run(raw, corr, **options)
        given = pickle.dumps(raw, 5) + plain(corr).encode("utf-8")
        file = folder / f"{hashlib.sha256(made_of.digest() + given).hexdigest()}.pickle"
        try:
            out = pickle.loads(file.read_bytes())
            os.utime(file)
            return out
        except (OSError, EOFError, pickle.UnpicklingError):
            pass
        out = run(raw, corr)
        if pickle.dumps(raw, 5) + plain(corr).encode("utf-8") == given:
            try:
                folder.mkdir(parents=True, exist_ok=True)
                with tempfile.NamedTemporaryFile(dir=folder, suffix=".part", delete=False) as f:
                    pickle.dump(out, f, 5)
                os.replace(f.name, file)
                for old in sorted(folder.glob("*.pickle"), key=lambda p: p.stat().st_mtime)[:-KEEP]:
                    old.unlink(missing_ok=True)
            except OSError as e:                                # a full disk must not stop a build
                print(f"forecast_cache: not kept: {e}", file=sys.stderr)
        return out

    model.run = kept
