"""Collect the shaders of the 3D scene for wgsl.py: every beach, as a computer and as a phone, without fixed waits.

The page itself says when a beach stands: oceanScene's function has returned for it and, for the first picture, the
scene has opened (class "wait" gone). Until 1 Jan 2027 collect() slept 4.5 s at each of 26 beaches instead, twice, to let
the camera fly there: 249 s of a 257 s translation, in which nothing was computed.

Several pages share the beaches. Each opens its first beach as a visitor does. Then its flights are switched off (the
page's own path for prefers-reduced-motion), so that the land of the next beach is built at once. One more page per
device does fly, and opens the map of the coast, as the walk before did.

A beach that never reports, a page that gives up on its 3D view, or a beach that was not visited is an error, never a
shorter list. `check` compares with the old walk: python research/lab/gpu/collect.py THREE_MODULE (about 5 minutes).
"""
import asyncio, json, os, sys, threading, time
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


def server(html, web):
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
                if path == "/ocean.js":
                    body += LOADS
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


async def walk(browser, origin, module, phone, beaches, fly):
    """One page through its beaches. Returns its shaders and the places that reported."""
    context = await browser.new_context(viewport={"width": 390 if phone else 1000, "height": 700}, has_touch=phone, is_mobile=phone)
    page = await context.new_page()
    gave_up = []
    page.on("console", lambda m: gave_up.append(m.text[:400]) if m.text.startswith("3D view:") else None)
    await page.route("**/three@*/**", lambda r: r.fulfill(body=module, content_type="application/javascript", headers={"Access-Control-Allow-Origin": "*"}))
    await page.route(lambda url: not url.startswith(origin) and "/three@" not in url, lambda r: r.fulfill(status=204))
    await page.add_init_script("localStorage.setItem('surf-level','advanced')")

    async def until(what, test):
        waiting = asyncio.ensure_future(page.wait_for_function(test, timeout=LIMIT))
        while not waiting.done():
            await asyncio.wait([waiting], timeout=.25)
            if gave_up and not waiting.done():
                waiting.cancel()
                raise SystemExit(f"collect: {what}: {gave_up[0]}")
        try:
            waiting.result()
        except Exception as e:
            raise SystemExit(f"collect: {what} did not report within {LIMIT // 1000} s ({str(e)[:200]})")

    device, start, times = "phone" if phone else "computer", time.time(), []
    lap = lambda what: times.append(f"{what} {time.time() - start:.1f}")
    await page.goto(f"{origin}#/{beaches[0]}")
    await until(f"{beaches[0]} ({device})", f"window.__opened&&window.__shown?.has('{beaches[0]}')")
    lap(beaches[0])
    if not fly:
        await page.emulate_media(reduced_motion="reduce")
    for beach in beaches[1:]:
        await page.evaluate("id=>{location.hash='#/'+id}", beach)
        await until(f"{beach} ({device})", f"window.__shown.has('{beach}')&&!window.__scene.flying?.()")
        lap(beach)
    if fly:
        await page.evaluate("openScene(true)")
        await until(f"the map ({device})", "window.__shown.has('map')&&!window.__scene.flying?.()")
    # What a beach still loads may bring a material of its own (none did in any build so far). The page counts its open loads
    # itself. Playwright's "networkidle" is no help: it never comes when a change of beach cancels a request.
    await until(f"the last loads ({device})", "window.__loading()===0")
    await page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    shaders, shown = await page.evaluate(SEEN), await page.evaluate("[...window.__shown]")
    await context.close()
    lap("end")
    if os.environ.get("COLLECT_TIMES"):
        print(f"{device}{' with flights' if fly else ''}: {', '.join(times)}", file=sys.stderr)
    return shaders, shown


async def gather(html, web, three, beaches, pages):
    from playwright.async_api import async_playwright
    files, module = server(html, web), Path(three).read_bytes()
    origin = f"http://localhost:{files.server_port}/"
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="chrome", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] if sys.platform == "win32" else [])
        jobs = []
        for phone in (False, True):
            jobs += [(phone, beaches[i::pages], False) for i in range(min(pages, len(beaches)))] + [(phone, [beaches[0], beaches[-1]], True)]
        room = asyncio.Semaphore(2 * pages + 2)

        async def one(phone, share, fly):
            async with room:
                return phone, await walk(browser, origin, module, phone, share, fly)

        done = await asyncio.gather(*(one(*job) for job in jobs))
        await browser.close()
    files.shutdown()
    found = []
    for phone in (False, True):
        shown = {place for p, (_, places) in done if p == phone for place in places}
        missed = {*beaches, "map"} - shown
        if missed:
            raise SystemExit(f"collect: not visited as a {'phone' if phone else 'computer'}: {', '.join(sorted(missed))}")
    for _, (shaders, _) in done:
        found += shaders
    return found


def collect(wgsl, three, html=None, pages=None):
    """What wgsl.collect() returned: {key: (vertex, fragment, defines)}. `wgsl` is that module, of any branch."""
    html = html or wgsl.archived_page()
    assert html.count(GATE) == 1 and html.count(MARK) == 1
    html = html.replace(GATE, ".js'), () => __blind])").replace("<head>", "<head><script>" + wgsl.BLIND + NOTE + "</script>", 1).replace(MARK, "__noted(oceanScene,()=>S.overview,()=>(window.__awaiting||(()=>awaiting.size))())(three,")
    web = (wgsl.ROOT / "web").resolve()
    beaches = sorted(p.stem for p in (web / "land").glob("*.webp"))
    pages = pages or int(os.environ.get("COLLECT_PAGES") or max(1, min(6, (os.cpu_count() or 4) // 2)))
    found = asyncio.run(gather(html.encode("utf-8"), web, three, beaches, pages))
    # key() goes through the source letter by letter, 11 s for what all pages have seen: once per shader is enough.
    once = {(v, f, json.dumps(d)): (v, f, d) for v, f, d in found}
    return {wgsl.key(v, f, d): (v, f, d) for v, f, d in once.values()}
