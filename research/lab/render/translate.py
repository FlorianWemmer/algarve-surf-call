"""Translate the shaders of a checkout as its own wgsl.py does, without that script's waiting.

    python translate.py CHECKOUT THREE_MODULE SLANGC          writes CHECKOUT/web/gpu/shaders.json
    python translate.py CHECKOUT THREE_MODULE SLANGC --check  also walks the beaches the old way (4 more minutes) and compares

Every branch has its own research/lab/gpu/wgsl.py (its DEPTHS, its digest), and that one is run, to the letter. Two
things are exchanged:
- collect(), which slept 4.5 s at each beach, for collect.py next to the kit's wgsl.py (it waits for the page's signals);
- slangc for the same source, flags and compiler is not run a second time: its output is kept in SLANG_CACHE
  (default: ~/.cache/surf-wgsl). Only good runs are kept.
Exit codes, for run.js, which runs the branch's own wgsl.py after every failure but 4:
4  the shaders were collected, and the branch's wgsl.py then failed on them (GLSL that Slang refuses): so would the old way
5  the branch changed collect() or its walk itself (KNOWN lists the walks replaced here): nothing was done. After such a change
   run this with --check on that branch; if both walks agree, add the new number to KNOWN, or every translation takes 4 minutes again
On 1 Jan 2027 the result was byte for byte the committed shaders.json of every branch tried (research/lab/render/README.md).
"""
import ast, hashlib, os, subprocess, sys, tempfile, time, types
from pathlib import Path

KIT = Path(__file__).resolve().parent
KNOWN = {"c7674c2f83", "4d4da9e79a", "a0c3503c4e"}        # sha1 of wgsl.py from "BLIND = " to its end


def slang_cache(slangc):
    """subprocess for wgsl.py, whose only use of it is slangc: [slangc, flags..., -reflection-json J, -o W, SOURCE]."""
    folder = Path(os.environ.get("SLANG_CACHE") or Path.home() / ".cache/surf-wgsl")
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
            count["kept"] += 1
            return subprocess.CompletedProcess(cmd, 0, "", "")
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


def main(checkout, three, slangc, check=False):
    start = time.time()
    script = Path(checkout).resolve() / "research/lab/gpu/wgsl.py"
    text = script.read_text(encoding="utf-8")
    walk = hashlib.sha1(text[text.index("BLIND = "):].encode("utf-8")).hexdigest()[:10] if "BLIND = " in text else "none"
    if walk not in KNOWN:
        print(f"translate: this branch has a walk of its own ({walk}): run its research/lab/gpu/wgsl.py", file=sys.stderr)
        raise SystemExit(5)

    # The script without its last block, as a module; then that block, in the same module.
    tree = ast.parse(text, str(script))
    last = tree.body[-1]
    if not (isinstance(last, ast.If) and "__main__" in ast.unparse(last.test)):
        raise SystemExit("translate: wgsl.py does not end with its main block")
    wgsl = types.ModuleType("wgsl")
    wgsl.__file__ = str(script)
    exec(compile(ast.Module(tree.body[:-1], []), str(script), "exec"), wgsl.__dict__)
    slow, tools, walked = wgsl.collect, slang_cache(slangc), []
    wgsl.subprocess = tools
    sys.path[:0] = [str(KIT.parent / "gpu"), str(KIT)]
    import collect, forecast_cache
    forecast_cache.install(sys.modules["model"])            # replay.py, which wgsl.py imports, has loaded the engine

    def fast(module):
        found = collect.collect(wgsl, module)
        print(f"translate: {len(found)} programs collected in {time.time() - start:.1f} s", file=sys.stderr)
        if check:
            old = slow(module)
            if {k: list(v) for k, v in old.items()} != {k: list(v) for k, v in found.items()}:
                raise SystemExit(f"translate: the old walk found {len(old)} programs, this one {len(found)}; only old {sorted(old.keys() - found.keys())}, only new {sorted(found.keys() - old.keys())}")
            print("translate: the old walk finds the same programs", file=sys.stderr)
        walked.append(len(found))
        return found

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
    args = [a for a in sys.argv[1:] if a != "--check"]
    if len(args) != 3:
        raise SystemExit(__doc__)
    main(*args, check="--check" in sys.argv)
