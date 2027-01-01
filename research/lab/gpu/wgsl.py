"""Translate every shader of the 3D scene to WGSL for the WebGPU renderer (web/gpu/renderer.js).

    python research/lab/gpu/wgsl.py THREE_MODULE SLANGC

The GLSL in web/ocean.js and web/shore.js stays the only source. This opens the page in Chrome,
walks through all beaches as a computer and as a phone, collects the materials, translates them
with Slang (https://github.com/shader-slang/slang, tested with 2026.24.2) and writes
web/gpu/shaders.json, keyed by a hash of the GLSL. Run it after every change to a shader: a page
whose GLSL is not in the file stays on WebGL. Needs Playwright and Chrome, as replay.py does.
"""
from concurrent.futures import ThreadPoolExecutor
import hashlib, json, re, subprocess, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from replay import ROOT, archived_page

HERE = Path(__file__).resolve().parent
# Textures read cell by cell, depth and full floats. WebGPU cannot filter them.
DEPTHS = {"shoreDepth", "depths", "lipPlaces", "lipNormals", "lipWaters", "lipAbove", "footing"}
# What three.js declares for every material, here only if the shader uses it.
BUILTIN = {"modelMatrix": "mat4", "modelViewMatrix": "mat4", "projectionMatrix": "mat4", "viewMatrix": "mat4", "normalMatrix": "mat3", "cameraPosition": "vec3"}
ATTRIBUTES = {"position": "vec3", "normal": "vec3", "uv": "vec2", "color": "vec3", "instanceMatrix": "mat4", "instanceColor": "vec3"}
QUAD = """
  vec2 c_=vec2(gl_VertexIndex&1,gl_VertexIndex>>1);
  spriteAt=vec2(c_.x,1.-c_.y);
  gl_Position.xy+=(2.*c_-1.)*pointSize_/pointView_*gl_Position.w;"""


def digest():
    """A fingerprint of all GLSL and the constants that go into it. engine/ocean_check.js compares it.
    Every top-level const counts whole: its first line and the lines that go on from it (indented, or
    closing a bracket), also a table over several lines whose numbers a shader reads."""
    text = "".join((ROOT / "web" / f).read_text(encoding="utf-8").replace("\r\n", "\n") for f in ("ocean.js", "shore.js"))
    parts = [t for t in re.findall(r"`(?:[^`\\]|\\.)*`", text) if re.search(r"\b(?:uniform|varying|vec[234]|float)\b", t)] + re.findall(r"^const [^\n]*(?:\n[ \t}\])][^\n]*)*", text, re.M)
    return hashlib.sha256("\n".join(parts).encode("utf-8")).hexdigest()[:16]


def key(vertex, fragment, defines):
    """The same 53-bit hash (cyrb53) as shaderKey() in renderer.js."""
    text = vertex + "\0" + fragment + "\0" + json.dumps(defines, separators=(",", ":"), ensure_ascii=False)
    a, b, m = 0xdeadbeef, 0x41c6ce57, 0xffffffff
    for c in text:
        o = ord(c)
        a = ((a ^ o) * 2654435761) & m
        b = ((b ^ o) * 1597334677) & m
    a = (((a ^ (a >> 16)) * 2246822507) & m) ^ (((b ^ (b >> 13)) * 3266489909) & m)
    b = (((b ^ (b >> 16)) * 2246822507) & m) ^ (((a ^ (a >> 13)) * 3266489909) & m)
    return format(4294967296 * (2097151 & b) + a, "x")


def uncommented(s):
    return re.sub(r"/\*.*?\*/", "", re.sub(r"//[^\n]*", "", s), flags=re.S)


def prepare(vertex, fragment, defines):
    """One pair of sources with numbered inputs and varyings, as Slang takes them."""
    head = "".join(f"#define {k} {'' if v is True else v}\n" for k, v in defines.items())
    out, names = {}, []
    for stage, s in (("vertex", vertex), ("fragment", fragment)):
        s = uncommented(s)
        s = re.sub(r"^\s*precision\s+\w+\s+\w+\s*;", "", s, flags=re.M)
        s = re.sub(r"\b(highp|mediump|lowp)\b\s*", "", s)
        s = re.sub(r"^\s*#extension.*$", "", s, flags=re.M)
        s = re.sub(r"\buniform\s+bool\s+(\w+)\s*;", r"uniform int \1_b;\n#define \1 (\1_b!=0)", s)
        used = set(re.findall(r"\w+", s))
        declared = {n for names_ in re.findall(r"\b(?:uniform|attribute)\s+\w+\s+([\w, ]+)", s) for n in re.findall(r"\w+", names_)}
        s = "".join(f"uniform {t} {n};\n" for n, t in BUILTIN.items() if n in used - declared) + s
        if stage == "vertex":
            s = "".join(f"attribute {t} {n};\n" for n, t in ATTRIBUTES.items() if n in used - declared) + s
        out[stage] = s

    def varyings(s, to):
        # Every varying gets the same number on both sides.
        def one(m):
            text = ""
            for name in re.findall(r"\w+", m[2]):
                if name not in names:
                    names.append(name)
                text += f"layout(location={names.index(name)}) {to} {m[1]} {name};\n"
            return text
        return re.sub(r"\bvarying\s+(\w+)\s+([\w\s,]+);", one, s)

    at = [0]

    def attribute(m):
        text = ""
        for name in re.findall(r"\w+", m[2]):
            if m[1] == "mat4":
                text += "".join(f"layout(location={at[0] + i}) in vec4 {name}_{i};\n" for i in range(4)) + f"#define {name} mat4({name}_0,{name}_1,{name}_2,{name}_3)\n"
                at[0] += 4
            else:
                text += f"layout(location={at[0]}) in {m[1]} {name};\n"
                at[0] += 1
        return text

    v = re.sub(r"\battribute\s+(\w+)\s+([\w\s,]+);", attribute, varyings(out["vertex"], "out"))
    f = varyings(out["fragment"], "in")
    points = "gl_PointSize" in v
    v = re.sub(r"\bvoid\s+main\s*\(\s*(void)?\s*\)", "void main_()", v.replace("gl_PointSize", "pointSize_"))
    if points:
        # WebGPU has no point sprites. Each point is a quad, its corner comes from the vertex number.
        v = f"float pointSize_=1.;\nuniform vec2 pointView_;\nlayout(location={len(names)}) out vec2 spriteAt;\n" + v
        if "gl_PointCoord" in f:
            f = f"layout(location={len(names)}) in vec2 spriteAt;\n" + f.replace("gl_PointCoord", "spriteAt")
    # Rows from the bottom up as in WebGL, depth from 0 to 1.
    v += "\nvoid main(){\n  main_();" + (QUAD if points else "") + "\n  gl_Position=vec4(gl_Position.x,-gl_Position.y,.5*(gl_Position.z+gl_Position.w),gl_Position.w);\n}\n"
    f = "layout(location=0) out vec4 colour_;\n" + f.replace("gl_FragColor", "colour_")
    # A depth texture allows no smooth sampler, so its calls need a function of their own.
    f = re.sub(r"\btexture(?:2D|Lod)\((" + "|".join(DEPTHS) + r"),", r"depthAt_(\1,", f)
    # A scene drawn smaller than the screen picks its detail for the pixels of the screen: what is added to
    # the level of a texture, and what the width of a pixel is multiplied by. What moves takes less of it.
    finer = "finerMoving_" if "swellDepth" in f else "finer_"
    prelude = (HERE / "prelude.slang").read_text(encoding="utf-8")
    stage = {"VERTEX": "", "FRAGMENT": f"\nuniform vec2 {finer};\n#define FINER {finer}"}
    return [prelude.replace("//STAGE//", f"#define STAGE_{n} 1" + stage[n]) + head + s for n, s in (("VERTEX", v), ("FRAGMENT", f))], points, names + ["spriteAt"]


def layout(reflection, code):
    """Where each uniform lies: [name, offset, floats per element (5, 9 and 16 are matrices, 0 an int), elements]."""
    uniforms, size = [], 0
    for p in reflection["parameters"]:
        if p["binding"]["kind"] != "uniform":
            continue
        t, count = p["type"], 1
        if t["kind"] == "array":
            count, t = t["elementCount"], t["elementType"]
        kind = {"scalar": 1, "vector": t.get("elementCount"), "matrix": {2: 5, 3: 9, 4: 16}.get(t.get("rowCount"))}[t["kind"]]
        if t["kind"] == "scalar" and t["scalarType"] != "float32":
            kind = 0
        uniforms.append([p["name"], p["binding"]["offset"], kind, count])
        size = max(size, p["binding"]["offset"] + p["binding"]["size"])
    block = re.search(r"@binding\((\d+)\) @group\(0\) var<uniform>", code)
    textures = [[n, int(b), int(re.search(rf"@binding\((\d+)\) @group\(0\) var {n}_sampler_0\b", code)[1]), 1 if "depth" in kind else 2 if n in DEPTHS else 3 if "array" in kind else 0]
                for b, n, kind in re.findall(r"@binding\((\d+)\) @group\(0\) var (\w+)_texture_0 : (\w+)", code)]
    return {"at": int(block[1]) if block else -1, "size": (size + 15) // 16 * 16, "uniforms": uniforms if block else [], "textures": textures}


def renumber(code, names):
    """Slang numbers the varyings of each stage on its own. Give both sides the numbers of the list."""
    def one(m):
        fields = m[2] if m[1].startswith("vertexInput") else re.sub(r"@location\(\d+\) (\w+?)(_\d+) :", lambda n: f"@location({names.index(n[1])}) {n[1]}{n[2]} :" if n[1] in names else n[0], m[2])
        return f"struct {m[1]}\n{{{fields}}};"
    return re.sub(r"struct (\w+)\s*\{([^}]*@location[^}]*)\};", one, code)


def columns(m):
    n, parts = int(m[1]), re.findall(r"([\w.()]+\.data_\d+)\[i32\((\d)\)\]\[i32\((\d)\)\]", m[2])
    if len(parts) != n * n or any((int(c), int(r)) != (i % n, i // n) for i, (_, c, r) in enumerate(parts)):
        return m[0]
    swizzle = {2: ".xy", 3: ".xyz", 4: ""}[n]
    return f"transpose(mat{n}x{n}<f32>(" + ",".join(f"{parts[0][0]}[{i}]{swizzle}" for i in range(n)) + "))"


def shrink(code):
    # Slang writes out every matrix element by element. Take the columns instead.
    code = re.sub(r"mat(\d)x\d<f32>\(((?:[\w.()]+\.data_\d+\[i32\(\d\)\]\[i32\(\d\)\](?:, )?)+)\)", columns, code)
    code = re.sub(r"\bi32\((\d+)\)", r"\1", re.sub(r"//[^\n]*", "", code))
    code = re.sub(r"\n\s*", "\n", re.sub(r"[ \t]+", " ", code))
    return re.sub(r" ?([{}(),;:=+*\[\]]) ?", r"\1", code).strip()


def translate(job, slangc, folder):
    name, (vertex, fragment, defines) = job
    sources, points, names = prepare(vertex, fragment, defines)
    out = {"points": int(points)}
    for i, (stage, s) in enumerate(zip(("vertex", "fragment"), sources)):
        base = f"{folder}/{name}.{stage}"
        Path(base + ".glsl").write_text(s, encoding="utf-8")
        run = subprocess.run([slangc, "-lang", "glsl", "-allow-glsl", "-stage", stage, "-entry", "main", "-target", "wgsl", "-D__VERSION__=300", "-line-directive-mode", "none", "-matrix-layout-row-major",
                              "-reflection-json", base + ".json", "-o", base + ".wgsl", base + ".glsl"], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if run.returncode:
            log = run.stdout + run.stderr
            raise SystemExit(f"{name} {stage}: " + log[log.find("error"):][:1500])
        code = Path(base + ".wgsl").read_text(encoding="utf-8")
        part = layout(json.loads(Path(base + ".json").read_text(encoding="utf-8")), code)
        if stage == "vertex":
            inputs = re.search(r"struct vertexInput_0\s*\{(.*?)\};", code, re.S)
            part["inputs"] = [[re.sub(r"_0$", "", n), int(l), 1 if t == "f32" else int(re.search(r"vec(\d)", t)[1])] for l, n, t in re.findall(r"@location\((\d+)\) (\w+) : ([\w<>]+)", inputs[1])] if inputs else []
        part["code"] = shrink(renumber(code, names).replace("@group(0)", f"@group({i})"))
        out[stage] = part
    return name, out


BLIND = """
const none=()=>{}, __blind={capabilities:{maxTextureSize:8192},autoClear:true,
  render:none,setRenderTarget:none,setClearColor:none,clearDepth:none,initTexture:none,copyFramebufferToTexture:none,present:none,show:none,done:()=>Promise.resolve(),pour:(map,late,then)=>then(),
  compile(o){const s=new Set();o.traverse(x=>x.material&&s.add(x.material));return s;},setSize(w,h){this.w=w;this.h=h;},getDrawingBufferSize(v){return v.set(this.w||1,this.h||1);},
  isReady:()=>true,windSea:()=>({update:none}),simulate:()=>({update:none,sheet:[],spray:{isObject3D:true,parent:null,removeFromParent:none,dispatchEvent:none,traverse:none,updateMatrixWorld:none}})};
"""

COLLECT = """async beaches=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  for (const id of beaches) { location.hash='#/'+id; await wait(4500); }
  openScene(true); await wait(5000);
  const seen=new Map();
  for (const m of __materials) {
    const defines={...m.defines};
    seen.set(m.vertexShader+m.fragmentShader+JSON.stringify(defines),[m.vertexShader,m.fragmentShader,defines]);
  }
  return [...seen.values()];
}"""


def collect(three):
    from playwright.sync_api import sync_playwright
    html, mark = archived_page(), "oceanScene(three,"
    assert html.count(mark) == 1
    # A renderer that draws nothing is enough to make every material, and needs no WGSL yet.
    gate = ".js'), graphics()])"
    assert html.count(gate) == 1
    html = html.replace(gate, ".js'), () => __blind])").replace("<head>", "<head><script>" + BLIND + "</script>", 1)
    html = html.replace(mark, "oceanScene({...three,ShaderMaterial:class extends three.ShaderMaterial{constructor(p){super(p);(window.__materials??=[]).push(this);}}},")
    beaches = sorted(p.stem for p in (ROOT / "web/land").glob("*.webp"))
    found, origin = {}, "http://localhost/"

    def serve(route):
        url = route.request.url
        local = ROOT / "web" / url[len(origin):].partition("?")[0] if url.startswith(origin) else None
        if url == origin:
            route.fulfill(body=html, content_type="text/html; charset=utf-8")
        elif url.endswith("/three.module.min.js"):
            route.fulfill(path=three, content_type="application/javascript", headers={"Access-Control-Allow-Origin": "*"})
        elif local and local.is_file():
            route.fulfill(path=local)
        else:
            route.fulfill(status=204)

    with sync_playwright() as pw:
        for phone in (False, True):
            browser = pw.chromium.launch(channel="chrome", args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] if sys.platform == "win32" else [])
            page = browser.new_page(viewport={"width": 390 if phone else 1000, "height": 700}, has_touch=phone, is_mobile=phone)
            page.route("**/*", serve)
            page.add_init_script("localStorage.setItem('surf-level','advanced')")
            page.goto(origin + "#/arrifana")
            page.wait_for_function("!document.querySelector('#scene.wait')", timeout=120000)
            for vertex, fragment, defines in page.evaluate(COLLECT, beaches):
                found[key(vertex, fragment, defines)] = (vertex, fragment, defines)
            browser.close()
    return found


if __name__ == "__main__":
    three, slangc = sys.argv[1:3]
    jobs = collect(three)
    with tempfile.TemporaryDirectory() as folder, ThreadPoolExecutor(8) as pool:
        programs = dict(pool.map(lambda job: translate(job, slangc, folder), sorted(jobs.items())))
    target = ROOT / "web/gpu/shaders.json"
    programs["source"] = digest()
    target.write_text(json.dumps(programs, separators=(",", ":"), sort_keys=True), encoding="utf-8")
    print(len(programs) - 1, "programs,", target.stat().st_size // 1024, "KB")
