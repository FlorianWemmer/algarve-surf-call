"""Collect the shaders of the 3D scene for wgsl.py: every beach, as a computer and as a phone, without fixed waits.

The page itself says when a beach stands: oceanScene's function has returned for it and, for the first picture, the
scene has opened (class "wait" gone). Until 1 Jan 2027 collect() slept 4.5 s at each of 26 beaches instead, twice, to let
the camera fly there: 249 s of a 257 s translation, in which nothing was computed.

Two pages per device share the beaches; more of them only take the fast cores from each other. Each opens its first beach as
a visitor does. Then its flights are switched off (the page's own path for prefers-reduced-motion), so that the land of the
next beach is built at once. At its end the first page flies once more, to the last beach, and opens the map of the coast.

What a walk finds is a composition: pieces of GLSL (the template literals of ocean.js and the other MODULES) and the values
between them. compositions() keeps it, for translate.py: a commit that changes nothing but the text inside those pieces makes the
same compositions, so its programs are put together from the new pieces without a browser (composed()). Anything else that the page
runs or reads is part of the name it is kept under.

A beach that never reports, a page that gives up on its 3D view, or a beach that was not visited is an error, never a
shorter list. `check` compares with the old walk: python research/lab/gpu/collect.py THREE_MODULE (about 5 minutes).
"""
import asyncio, collections, difflib, json, os, posixpath, re, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from mimetypes import guess_type
from pathlib import Path

GATE, MARK = ".js'), graphics()])", "oceanScene(three,"
# Every material the scene makes, and every beach it has finished building.
NOTE = """
const __noted=(f,onMap,loading)=>(three,...rest)=>{
  window.__loading=loading;
  const g=f({...three,ShaderMaterial:class extends three.ShaderMaterial{constructor(p){super(p);(window.__materials??=[]).push(this);}}},...rest);
  return window.__scene=new Proxy(g,{apply(t,self,a){ const r=Reflect.apply(t,self,a); (window.__shown??=new Set()).add(onMap() ? 'map' : a[1].id); return r; }});
};
addEventListener('DOMContentLoaded',()=>{
  const s=document.getElementById('scene'), look=()=>{ if (s.className && !s.hidden && !s.classList.contains('wait')) window.__opened=true; };
  new MutationObserver(look).observe(s,{attributes:true});
});
"""
SEEN = """()=>[...new Map(__materials.map(m=>{ const d={...m.defines}; return [m.vertexShader+m.fragmentShader+JSON.stringify(d),[m.vertexShader,m.fragmentShader,d]]; })).values()]"""
# What the scene still loads: a name of the page's own script, and since 2 Jan 2027 one of ocean.js, a module of its own.
LOADS = b"\n;globalThis.__awaiting=()=>awaiting.size;\n"
LIMIT = 120000
# s for a place to report after an error of the page: a scene that throws in its drawing loop never reports (2 Jan 2027: 120 s of silence).
THREW = 45
# The moment to open on is searched wave by wave, a seventh of a walk. It is a time of the clock and makes no material.
# A plain function, or since 2 Jan 2027 a generator.
MOMENT = re.compile(rb"function\*? bestWave\(\) \{")
# Pages side by side as a computer and as a phone, and the flight with the map in beaches of such a page.
PAGES, FLIGHT = (2, 2), (4, 14)
MODULES = ("ocean.js", "shore.js", "surfer.js", "cinema.js")
# A piece of GLSL carries its number from the source to the material. OPEN number MID text END; these letters are in no source.
OPEN, MID, END = "\ue000", "\ue001", "\ue002"
PIECE = re.compile(f"{OPEN}(\\d+){MID}([^{END}]*){END}")
# Would the page look into a shader's text, its next step could depend on that text, and compositions would prove nothing.
GUARD = """<script>for (const [o,names] of [[String.prototype,'replace replaceAll split slice substring substr indexOf lastIndexOf includes match matchAll search charAt charCodeAt codePointAt at trim startsWith endsWith localeCompare toLowerCase toUpperCase normalize'],[RegExp.prototype,'test exec']])
  for (const n of names.split(' ')) { const f=o[n], has=String.prototype.indexOf; if (!f) continue;
    Object.defineProperty(o,n,{configurable:true,writable:true,value:function(...a){ const s=typeof this==='string' ? this : o===RegExp.prototype ? a[0] : null;
      if (typeof s==='string' && s.length>40 && Reflect.apply(has,s,['\ue000'])>=0) (window.__looked??=[]).push(n+' '+String(new Error().stack).slice(0,300)); return Reflect.apply(f,this,a); }}); }</script>"""


TEXT = re.compile(r"(?:[^`\\$]|\\.|\$(?!\{))*", re.S)
CODE = re.compile(r"""(?P<skip>\s+|//[^\n]*|/\*.*?\*/)|(?P<word>[\w$]+)|(?P<string>'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")|(?P<other>.)""", re.S)
REGEX = re.compile(r"/(?:[^/\\\[\n]|\\.|\[(?:[^\]\\\n]|\\.)*\])+/\w*")


def templates(source):
    """The template literals of a script: [(where, its pieces of text as (from, to))], also those inside another's ${}.
    None when something is left open, which means this reader took a letter for something else."""
    found, stack, i, n, before = [], [], 0, len(source), ""
    while i < n:
        if stack and stack[-1][0] == "`":                  # in the text of a template
            top = stack[-1]
            end = TEXT.match(source, i).end()
            if end >= n: return None
            top[2].append((i, end))
            if source[end] == "`":
                stack.pop(); found.append((top[1], top[2])); before, i = "`", end + 1
            else:
                stack.append(["{"]); before, i = "{", end + 2
            continue
        m = CODE.match(source, i)
        kind, c = m.lastgroup, m[0]
        if kind == "other":
            if c in "'\"" or source.startswith("/*", i): return None
            if c == "/" and (not before or before in "(,=:[!&|?{};+-*%<>~^" or before in ("return", "typeof", "case", "of", "in")):
                m = REGEX.match(source, i)
                if not m: return None
            elif c == "`":
                stack.append(["`", i, []])
            elif c == "{":
                stack.append(["("])
            elif c == "}":
                if not stack: return None
                stack.pop()                                # of ${} too: then the text of its template is on top again
        if kind != "skip":
            before = c
        i = m.end()
    return None if stack else sorted(found)


def pieces(source, first=0):
    """A script's GLSL taken apart: (the script with a number for the text of each piece, the texts). Only the literals that
    digest() in wgsl.py counts as GLSL; any other stays in the script. None when a text can not be read for certain."""
    found = templates(source)
    if found is None or OPEN in source or MID in source or END in source: return None
    glsl = [spans for _, spans in found if re.search(r"\b(?:uniform|varying|vec[234]|float)\b", "".join(source[a:b] for a, b in spans))]
    flat, texts, out, at = sorted(s for spans in glsl for s in spans), [], [], 0
    for a, b in flat:
        text = source[a:b].replace("\r\n", "\n")
        if "\\" in text:
            if re.search(r"\\[^nt\\`$]", text): return None
            text = re.sub(r"\\(.)", lambda m: {"n": "\n", "t": "\t"}.get(m[1], m[1]), text)
        out += [source[at:a], f"{OPEN}{first + len(texts)}{MID}", source[a:b], END]; texts.append(text); at = b
    return "".join([*out, source[at:]]), texts


def taken_apart(web):
    """All MODULES of a page whose scene is a module of its own: ({name: script with numbers}, texts), or None."""
    scripts, texts = {}, []
    for name in MODULES:
        if not (web / name).is_file(): return None
        made = pieces((web / name).read_text(encoding="utf-8"), len(texts))
        if not made: return None
        scripts[name] = made[0]; texts += made[1]
    return scripts, texts


def helpers(web):
    """The other scripts that MODULES import, and theirs: since 2 Jan 2027 gpu/outline.js, numbers for the wave without any GLSL. They stay
    whole, and their bytes are part of the name a walk is kept under."""
    found, todo = {}, list(MODULES)
    while todo:
        name = todo.pop()
        for other in re.findall(r"""\b(?:from|import)\s*\(?\s*['"](\.{1,2}/[^'"?]+\.js)['"]""", (web / name).read_text(encoding="utf-8")):
            other = posixpath.normpath(posixpath.join(posixpath.dirname(name), other))
            if other not in MODULES and other not in found and (web / other).is_file():
                found[other] = (web / other).read_bytes(); todo.append(other)
    return found


def composed(compositions, texts):
    """The programs of these compositions with the texts of another commit: [vertex, fragment, defines] each."""
    full = lambda s: re.sub(f"{OPEN}(\\d+){MID}{END}", lambda m: texts[int(m[1])], s)
    return [[full(v), full(f), d] for v, f, d in compositions]


def guess(walks, texts):
    """The programs this commit probably has, from walks of others: [{"texts", "made"}]. The walk with the most pieces in common is
    taken, its pieces are matched with the new ones in their order, and a composition with a piece that has no counterpart is left out.
    Only a guess: what the JavaScript puts between the pieces may have changed. Whoever uses it must ask for a program by its key."""
    have = collections.Counter(texts)
    best = max(walks, key=lambda w: sum((have & collections.Counter(w["texts"])).values()), default=None)
    if best is None: return []
    to = {}
    for kind, a, b, c, d in difflib.SequenceMatcher(None, best["texts"], texts, autojunk=False).get_opcodes():
        if kind == "equal" or kind == "replace" and b - a == d - c:
            to.update(zip(range(a, b), range(c, d)))
        elif kind == "replace":                    # some are new or gone: each goes with the one it has most lines in common with
            for i in range(a, b):
                lines = best["texts"][i].split("\n")
                close, k = max((difflib.SequenceMatcher(None, lines, texts[k].split("\n"), autojunk=False).ratio(), -k) for k in range(c, d))
                if close > .3:
                    to[i] = -k
    used = re.compile(f"{OPEN}(\\d+){MID}")
    return composed([m for m in best["made"] if all(int(n) in to for s in m[:2] for n in used.findall(s))], {n: texts[k] for n, k in to.items()})


def keys(wgsl, programs):
    """{key: program}. key() of wgsl.py goes through a source letter by letter, 2 of 3 s here. shaderKey() in the page's renderer.js,
    which looks the programs up, is the same function: node asks that one, and two programs are compared with key()."""
    programs = [tuple(p) for p in programs]
    script = "import(process.argv[1]).then(({shaderKey})=>{ let s=''; process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.stringify(JSON.parse(s).map(p=>shaderKey(...p))))); })"
    try:
        made = json.loads(subprocess.run(["node", "-e", script, (wgsl.ROOT / "web/gpu/renderer.js").resolve().as_uri()], input=json.dumps(programs), capture_output=True, text=True, encoding="utf-8", timeout=60, check=True).stdout)
        short = sorted(range(len(programs)), key=lambda i: len(programs[i][0]) + len(programs[i][1]))
        if len(made) == len(programs) and all(made[i] == wgsl.key(*programs[i]) for i in (short[0], short[len(short) // 4])):
            return dict(zip(made, programs))
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        pass
    return {wgsl.key(*p): p for p in programs}


def lacking(wgsl):
    """Functions that the page's renderer has and the stand-in does not, as ones that do nothing. On 2 Jan 2027 the scene called a new one,
    renderer.scope(), in every picture, and no build on top of that main could be translated. Values are left alone: one that is there counts."""
    file = wgsl.ROOT / "web/gpu/renderer.js"
    source = file.read_text(encoding="utf-8") if file.is_file() else ""
    api = re.search(r"\n  const api=\{\n(.*?)\n  \};?\n", source, re.S)
    names = re.findall(r"^    (?:async )?([a-zA-Z_]\w*)\([^\n]*\{", api[1], re.M) if api else []
    return "".join(f"__blind.{n}??=()=>{{}};" for n in dict.fromkeys(names) if n not in ("if", "for", "while", "switch", "get", "set")) + "\n"


def whole(s): return PIECE.sub(lambda m: m[2], s)
def hollow(s): return PIECE.sub(lambda m: f"{OPEN}{m[1]}{MID}{END}", s)


def server(html, web, scripts=None, served=None):
    class Files(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *_):
            pass

        def do_GET(self):
            path = self.path.split("?")[0]
            file = (web / path.lstrip("/")).resolve()
            if path == "/":
                code, body, kind = 200, html, "text/html; charset=utf-8"
            elif web in file.parents and file.is_file():
                code, body, kind = 200, file.read_bytes(), guess_type(file.name)[0] or "application/octet-stream"
                if served is not None:
                    served.add(path)
                if scripts and path[1:] in scripts:
                    body = scripts[path[1:]].encode("utf-8")
                if path == "/ocean.js":
                    body = MOMENT.sub(lambda m: m[0] + b" return uniforms.clock.value;", body, count=1) + LOADS
            else:
                code, body, kind = 204, b"", "text/plain"
            self.send_response(code)
            self.send_header("Content-Type", kind)
            if code == 200:
                self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

    s = ThreadingHTTPServer(("127.0.0.1", 0), Files)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


async def walk(browser, origin, module, phone, beaches, fly, early):
    """One page through its beaches; `fly`: then with a flight to that beach, and to the map. Returns its shaders and the places that reported."""
    context = await browser.new_context(viewport={"width": 390 if phone else 1000, "height": 700}, has_touch=phone, is_mobile=phone)
    page = await context.new_page()
    gave_up, threw = [], []
    page.on("pageerror", lambda e: threw.append((time.time(), " ".join(str(e.stack or e.message or e).split())[:300])))
    page.on("console", lambda m: gave_up.append(m.text[:400]) if m.text.startswith("3D view:") else None)
    await page.route("**/three@*/**", lambda r: r.fulfill(body=module, content_type="application/javascript", headers={"Access-Control-Allow-Origin": "*"}))
    await page.route(lambda url: not url.startswith(origin) and "/three@" not in url, lambda r: r.fulfill(status=204))
    await page.add_init_script("localStorage.setItem('surf-level','advanced')")

    async def until(what, test):
        begun, waiting = time.time(), asyncio.ensure_future(page.wait_for_function(test, timeout=LIMIT))
        while not waiting.done():
            await asyncio.wait([waiting], timeout=.25)
            if gave_up and not waiting.done():
                waiting.cancel()
                raise SystemExit(f"collect: {what}: {gave_up[0]}")
            if threw and time.time() - max(threw[0][0], begun) > THREW and not waiting.done():
                waiting.cancel()
                raise SystemExit(f"collect: {what} did not report, and the page had an error: {threw[0][1]}")
        try:
            waiting.result()
        except Exception as e:
            raise SystemExit(f"collect: {what} did not report within {LIMIT // 1000} s ({str(e)[:200]})")

    device, start, times = "phone" if phone else "computer", time.time(), []
    lap = lambda what: times.append(f"{what} {time.time() - start:.1f}")
    await page.goto(f"{origin}#/{beaches[0]}")
    await until(f"{beaches[0]} ({device})", f"window.__opened&&window.__shown?.has('{beaches[0]}')")
    lap(beaches[0])
    if early:
        early(await page.evaluate(SEEN))
    await page.emulate_media(reduced_motion="reduce")
    for beach in beaches[1:]:
        await page.evaluate("id=>{location.hash='#/'+id}", beach)
        await until(f"{beach} ({device})", f"window.__shown.has('{beach}')&&!window.__scene.flying?.()")
        lap(beach)
    if fly:
        await page.emulate_media(reduced_motion="no-preference")
        await page.evaluate("id=>{window.__flew=0; const look=()=>{ if (window.__scene.flying?.()) window.__flew++; requestAnimationFrame(look); }; look(); window.__shown.delete(id); location.hash='#/'+id}", fly)
        await until(f"the flight to {fly} ({device})", f"window.__shown.has('{fly}')&&!window.__scene.flying?.()")
        lap(f"flight of {await page.evaluate('window.__flew')} frames")
        await page.evaluate("openScene(true)")
        await until(f"the map ({device})", "window.__shown.has('map')&&!window.__scene.flying?.()")
    # What a beach still loads may bring a material of its own (none did in any build so far). The page counts its open loads
    # itself. Playwright's "networkidle" is no help: it never comes when a change of beach cancels a request.
    await until(f"the last loads ({device})", "window.__loading()===0")
    await page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    shaders, shown = await page.evaluate(SEEN), await page.evaluate("[...window.__shown]")
    looked = await page.evaluate("window.__looked||[]")
    await context.close()
    lap("end")
    if os.environ.get("COLLECT_TIMES"):
        print(f"{device}{' with a flight' if fly else ''}: {', '.join(times)}", file=sys.stderr)
    return shaders, shown, looked


def shares(beaches, n, flight):
    """The beaches of n pages. The first page also flies and opens the map, which takes it as long as `flight` beaches."""
    n = min(n, len(beaches))
    first = len(beaches) if n == 1 else max(1, min(len(beaches) - n + 1, round((len(beaches) + flight) / n - flight)))
    mine = [beaches[i * len(beaches) // first] for i in range(first)]
    rest = [b for b in beaches if b not in mine]
    return [mine, *(rest[i::n - 1] for i in range(n - 1))]


async def gather(html, web, three, beaches, pages, scripts=None, served=None, early=None):
    from playwright.async_api import async_playwright
    files, module = server(html, web, scripts, served), Path(three).read_bytes()
    origin = f"http://localhost:{files.server_port}/"
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="chrome", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] if sys.platform == "win32" else [])
        jobs = []
        for phone, n in zip((False, True), pages):
            for i, share in enumerate(shares(beaches, n, FLIGHT[phone])):
                jobs.append((phone, share, i == 0 and (beaches[-1] if beaches[-1] != share[-1] else beaches[0])))

        first = []

        def opened(shaders):                     # by all pages: what they have seen of their first beaches
            first.append(shaders)
            if len(first) == len(jobs):
                early([x for shaders in first for x in shaders])

        async def one(phone, share, fly):
            return phone, await walk(browser, origin, module, phone, share, fly, early and opened)

        done = await asyncio.gather(*(one(*job) for job in jobs))
        await browser.close()
    files.shutdown()
    found = []
    for phone in (False, True):
        shown = {place for p, (_, places, _) in done if p == phone for place in places}
        missed = {*beaches, "map"} - shown
        if missed:
            raise SystemExit(f"collect: not visited as a {'phone' if phone else 'computer'}: {', '.join(sorted(missed))}")
    for _, (shaders, _, _) in done:
        found += shaders
    return found, [x for _, (_, _, looked) in done for x in looked]


def collect(wgsl, three, html=None, pages=None, apart=None, keep=None, early=None):
    """What wgsl.collect() returned: {key: (vertex, fragment, defines)}. `wgsl` is that module, of any branch.
    With `apart` (taken_apart()) the pieces carry their numbers, and keep(compositions) gets what can be put together again.
    early(programs) is called once, when every page stands at its first beach: nearly all there are, in a third of the time."""
    html = html or wgsl.archived_page()
    assert html.count(GATE) == 1 and html.count(MARK) == 1
    html = html.replace(GATE, ".js'), () => __blind])").replace("<head>", "<head><script>" + wgsl.BLIND + lacking(wgsl) + NOTE + "</script>" + (GUARD if apart else ""), 1).replace(MARK, "__noted(oceanScene,()=>S.overview,()=>(window.__awaiting||(()=>awaiting.size))())(three,")
    web = (wgsl.ROOT / "web").resolve()
    beaches = sorted(p.stem for p in (web / "land").glob("*.webp"))
    pages, served = pages or [int(n) for n in os.environ.get("COLLECT_PAGES", "").split(",") if n] or PAGES, set()
    found, looked = asyncio.run(gather(html.encode("utf-8"), web, three, beaches, pages, apart and apart[0], served, early and (lambda found: early([(whole(v), whole(f), d) for v, f, d in found]))))
    once = {(v, f, json.dumps(d)): (v, f, d) for v, f, d in found}
    if apart:
        made = [(hollow(v), hollow(f), d) for v, f, d in once.values()]
        scripts = {p[1:] for p in served if p.endswith(".js")} - helpers(web).keys()
        right = [list(x) for x in composed(made, apart[1])] == [[whole(v), whole(f), d] for v, f, d in once.values()]
        if looked or not right or not scripts <= set(MODULES):
            print(f"collect: compositions not kept: {'the page looked into a shader, ' + looked[0] if looked else 'they do not give the programs back' if not right else 'it also runs ' + ', '.join(sorted(scripts - set(MODULES)))}", file=sys.stderr)
        elif keep:
            keep(made)
        once = {(v, f, json.dumps(d)): (v, f, d) for v, f, d in ((whole(v), whole(f), d) for v, f, d in once.values())}
    return keys(wgsl, once.values())

