"""Translate every shader of the 3D scene to WGSL for the WebGPU renderer (web/gpu/renderer.js).

    python research/lab/gpu/wgsl.py THREE_MODULE SLANGC

Run it after every change to a shader: a page whose GLSL is not in web/gpu/shaders.json shows no 3D view.
It opens the page in Chrome, walks through all beaches as a computer and as a phone, collects the materials
and translates them with Slang (https://github.com/shader-slang/slang, tested with 2026.24.2).
Needs Playwright and Chrome, as replay.py does.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import hashlib, json, re, struct, subprocess, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from replay import ROOT, archived_page

HERE = Path(__file__).resolve().parent
# Textures read cell by cell, depth and full floats. WebGPU cannot filter them.
DEPTHS = {"shoreDepth", "depths", "lipPlaces", "lipNormals", "lipWaters", "lipAbove", "footing", "light"}
# Of those, the ones read by stages that also read pictures with a smooth sampler.
CELLS = {"thrownColumns", "crestColumns", "drawnPlaces", "tracedPlaces", "metPlaces", "sweptPlaces", "sweptLight"}
DEPTHS |= CELLS
# What three.js declares for every material, here only if the shader uses it.
BUILTIN = {"modelMatrix": "mat4", "modelViewMatrix": "mat4", "projectionMatrix": "mat4", "viewMatrix": "mat4", "normalMatrix": "mat3", "cameraPosition": "vec3"}
ATTRIBUTES = {"position": "vec3", "normal": "vec3", "uv": "vec2", "color": "vec3", "instanceMatrix": "mat4", "instanceColor": "vec3"}
QUAD = """
  vec2 c_=vec2(gl_VertexIndex&1,gl_VertexIndex>>1);
  spriteAt=vec2(c_.x,1.-c_.y);
  gl_Position.xy+=(2.*c_-1.)*pointSize_/pointView_*gl_Position.w;"""


def uncommented(s):
    return re.sub(r"//[^\n]*|/\*[\s\S]*?\*/", "", s)


def bare(s):
    """Only this counts in key() and digest(), so a new comment needs no new translation."""
    return re.sub(r"\s", "", uncommented(s))


def digest():
    """A fingerprint of all GLSL and the constants that go into it. engine/ocean_check.js compares it.
    Every top-level const counts whole: its first line and the lines that go on from it (indented, or
    closing a bracket), also a table over several lines whose numbers a shader reads."""
    text = "".join((ROOT / "web" / f).read_text(encoding="utf-8") for f in ("ocean.js", "shore.js"))
    text = re.sub(r"\s*\n", "\n", uncommented(text))
    parts = [t for t in re.findall(r"`(?:[^`\\]|\\.)*`", text) if re.search(r"\b(?:uniform|varying|vec[234]|float)\b", t)] + re.findall(r"^const [^\n]*(?:\n[ \t}\])][^\n]*)*", text, re.M)
    return hashlib.sha256(bare("\n".join(parts)).encode("utf-8")).hexdigest()[:16]


def key(vertex, fragment, defines):
    """The same 53-bit hash (cyrb53) as shaderKey() in renderer.js."""
    text = bare(vertex) + "\0" + bare(fragment) + "\0" + json.dumps(defines, separators=(",", ":"), ensure_ascii=False)
    a, b, m = 0xdeadbeef, 0x41c6ce57, 0xffffffff
    for c in text:
        o = ord(c)
        a = ((a ^ o) * 2654435761) & m
        b = ((b ^ o) * 1597334677) & m
    a = (((a ^ (a >> 16)) * 2246822507) & m) ^ (((b ^ (b >> 13)) * 3266489909) & m)
    b = (((b ^ (b >> 16)) * 2246822507) & m) ^ (((a ^ (a >> 13)) * 3266489909) & m)
    return format(4294967296 * (2097151 & b) + a, "x")


def prepare(vertex, fragment, defines):
    """Both sources with numbered inputs and varyings, as Slang takes them, then: do they draw points, and the varyings."""
    varyings, inputs = [], 0

    def complete(s, **builtin):
        """Without comments and precision, and with declarations of what three.js adds by itself."""
        s = re.sub(r"\b(highp|mediump|lowp)\b\s*", "", uncommented(s))
        s = re.sub(r"\buniform\s+bool\s+(\w+)\s*;", r"uniform int \1_b;\n#define \1 (\1_b!=0)", s)
        declared = set(re.findall(r"\w+", " ".join(re.findall(r"\b(?:uniform|attribute)\s+\w+\s+([\w, ]+)", s))))
        missing = set(re.findall(r"\w+", s)) - declared
        return "".join(f"{kind} {t} {n};\n" for kind, names in builtin.items() for n, t in names.items() if n in missing) + s

    def number_varyings(s, way):
        # Every varying gets the same number on both sides.
        def one(m):
            names = re.findall(r"\w+", m[2])
            varyings.extend(n for n in names if n not in varyings)
            return "".join(f"layout(location={varyings.index(n)}) {way} {m[1]} {n};\n" for n in names)
        return re.sub(r"\bvarying\s+(\w+)\s+([\w\s,]+);", one, s)

    def number_attributes(m):
        nonlocal inputs
        text = ""
        for name in re.findall(r"\w+", m[2]):
            matrix = m[1] == "mat4"
            rows = [f"{name}_{i}" for i in range(4)] if matrix else [name]
            for row in rows:
                text += f"layout(location={inputs}) in {'vec4' if matrix else m[1]} {row};\n"
                inputs += 1
            if matrix:
                text += f"#define {name} mat4({','.join(rows)})\n"
        return text

    v = number_varyings(complete(vertex, attribute=ATTRIBUTES, uniform=BUILTIN), "out")
    v = re.sub(r"\battribute\s+(\w+)\s+([\w\s,]+);", number_attributes, v)
    f = number_varyings(complete(fragment, uniform=BUILTIN), "in")
    points = "gl_PointSize" in v
    v = re.sub(r"\bvoid\s+main\s*\(\s*\)", "void main_()", v.replace("gl_PointSize", "pointSize_"))
    if points:
        # WebGPU has no point sprites. Each point is a quad, its corner comes from the vertex number.
        corner = f"layout(location={len(varyings)}) %s vec2 spriteAt;\n"
        v = "float pointSize_=1.;\nuniform vec2 pointView_;\n" + corner % "out" + v
        if "gl_PointCoord" in f:
            f = corner % "in" + f.replace("gl_PointCoord", "spriteAt")
    # Rows from the bottom up as in WebGL, depth from 0 to 1.
    v += "\nvoid main(){\n  main_();" + (QUAD if points else "") + "\n  gl_Position=vec4(gl_Position.x,-gl_Position.y,.5*(gl_Position.z+gl_Position.w),gl_Position.w);\n}\n"
    f = "layout(location=0) out vec4 colour_;\n" + f.replace("gl_FragColor", "colour_")
    # A depth texture allows no smooth sampler, so its calls need a function of their own.
    f = re.sub(r"\btexture(?:2D|Lod)\((" + "|".join(DEPTHS) + r"),", r"depthAt_(\1,", f)
    # Full floats are read without a sampler.
    v, f = (re.sub(r"\btexelFetch\((" + "|".join(CELLS) + r"),", r"cell_(\1,", x) for x in (v, f))
    # A scene drawn smaller than the screen picks its detail for the pixels of the screen: what is added to
    # the level of a texture, and what the width of a pixel is multiplied by. What moves takes less of it.
    finer = "finerMoving_" if "swellDepth" in f else "finer_"
    prelude = (HERE / "prelude.slang").read_text(encoding="utf-8") + "".join(f"#define {k} {v}\n" for k, v in defines.items())
    return {"vertex": f"#define STAGE_VERTEX\n{prelude}{v}",
            "fragment": f"#define STAGE_FRAGMENT\nuniform vec2 {finer};\n#define FINER {finer}\n{prelude}{f}"}, points, varyings + ["spriteAt"]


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


def shrink(code):
    code = re.sub(r"\bi32\((\d+)\)", r"\1", re.sub(r"//[^\n]*", "", code))
    # Slang writes out every matrix element by element. Take the columns instead.
    for n, rows in ((2, ".xy"), (3, ".xyz"), (4, "")):
        cells = r"([\w.()]+)\[0\]\[0\]" + "".join(rf", \1\[{i % n}\]\[{i // n}\]" for i in range(1, n * n))
        columns = ",".join(rf"\1[{i}]{rows}" for i in range(n))
        code = re.sub(rf"mat{n}x{n}<f32>\({cells}\)", f"transpose(mat{n}x{n}<f32>({columns}))", code)
    code = re.sub(r"\n\s*", "\n", re.sub(r"[ \t]+", " ", code))
    return re.sub(r" ?([{}(),;:=+*\[\]]) ?", r"\1", code).strip()


def translate(job, slangc, folder):
    key, material = job
    sources, points, varyings = prepare(*material)
    out = {"points": int(points)}
    for group, (stage, source) in enumerate(sources.items()):
        glsl, wgsl, reflection = (Path(folder, f"{key}.{stage}.{end}") for end in ("glsl", "wgsl", "json"))
        glsl.write_text(source, encoding="utf-8")
        run = subprocess.run([slangc, "-lang", "glsl", "-allow-glsl", "-stage", stage, "-entry", "main", "-target", "wgsl", "-line-directive-mode", "none", "-matrix-layout-row-major",
                              "-reflection-json", reflection, "-o", wgsl, glsl], capture_output=True, text=True, encoding="utf-8", errors="replace")
        if run.returncode:
            log = run.stdout + run.stderr
            raise SystemExit(f"{key} {stage}: " + log[log.find("error"):][:1500])
        code = wgsl.read_text(encoding="utf-8")
        out[stage] = layout(json.loads(reflection.read_text(encoding="utf-8")), code)
        if stage == "vertex":
            inputs = re.search(r"struct vertexInput_0\s*\{(.*?)\};", code, re.S)
            out[stage]["inputs"] = [[name, int(at), int(size or 1)] for at, name, size in re.findall(r"@location\((\d+)\) (\w+)_0 : (?:vec(\d)|f32)", inputs[1])] if inputs else []
        out[stage]["code"] = shrink(renumber(code, varyings).replace("@group(0)", f"@group({group})"))
    return key, out


NAME = re.compile(r"(?<![\w.])(_S|[A-Za-z_]\w*?_)\d+\b")
DECLARED = re.compile(r"(?:@\w+(?:\(\w+\))?\s*)*(?:fn|struct|var(?:<\w+>)?) ?(\w+)")
FLOAT = re.compile(r"(?<![\w.])(\d+\.\d+(?:e[-+]?\d+)?)f")


def short(m):
    """The shortest number that is the same 32-bit float."""
    bits = struct.pack("f", float(m[1]))
    value = next(v for v in (float(f"{float(m[1]):.{digits}g}") for digits in range(1, 18)) if struct.pack("f", v) == bits)
    return re.sub(r"\.0$|^0(?=\.\d*[1-9])|(?<=e-)0", "", repr(value)) + "f"


def parts(code):
    """The functions, structs and variables of a shader, one by one."""
    part, depth = [], 0
    for line in code.split("\n"):
        part.append(line)
        depth += line.count("{") - line.count("}")
        if not depth and line.endswith((";", "}")):
            yield "\n".join(part)
            part = []


def share(stages):
    """Takes the code out of all stages into one list of parts, and leaves the numbers of its parts in each.

    Slang counts names through a whole shader (a_0, a_1 ...), so the same function reads differently in each.
    Here every part counts its own names from 0, and a name that other parts use has a g: max_g2 is the third
    function called max. wgsl() in renderer.js counts them through again. The list is sorted by name, so that
    similar parts lie together (gzip) and a change moves few lines (git)."""
    names, versions = {}, Counter()
    for stage in stages:
        shared, stage["parts"] = {}, []
        for text in parts(FLOAT.sub(short, stage.pop("code"))):
            declared, own, count = DECLARED.match(text)[1], {}, Counter()

            def rename(m):
                name, base = m[0], m[1]
                if name == declared:
                    return "\0"
                if name not in shared and name not in own:
                    own[name] = f"{base}{count[base]}"
                    count[base] += 1
                return shared.get(name) or own[name]
            part = NAME.sub(r"\1", declared), NAME.sub(rename, text), 0
            while part in stage["parts"]:       # two variables of the same type are still two
                part = *part[:2], part[2] + 1
            if part not in names:
                names[part] = f"{part[0]}g{versions[part[0]]}"
                versions[part[0]] += 1
            shared[declared] = names[part]
            stage["parts"].append(part)
    order = sorted(names)
    number = {part: i for i, part in enumerate(order)}
    for stage in stages:
        stage["parts"] = [number[part] for part in stage["parts"]]
    return [text.replace("\0", names[base, text, twin]) for base, text, twin in order]


def write(programs):
    """One part and one program per line. The keys change with the GLSL, so the order goes by the code."""
    programs = sorted(programs.items(), key=lambda p: (p[1]["vertex"]["code"], p[1]["fragment"]["code"]))
    table = share([program[stage] for _, program in programs for stage in ("vertex", "fragment")])
    dump = lambda value: json.dumps(value, separators=(",", ":"), sort_keys=True)
    lines = ",\n".join(map(dump, table)), ",\n".join(f'"{key}":{dump(program)}' for key, program in programs)
    text = '{"source":"%s",\n"parts":[\n%s\n],\n"programs":{\n%s\n}}\n' % (digest(), *lines)
    (ROOT / "web/gpu/shaders.json").write_text(text, encoding="utf-8", newline="\n")
    print(len(programs), "programs,", len(table), "parts,", len(text) // 1000, "KB")


BLIND = """
const none=()=>{}, __blind={capabilities:{maxTextureSize:8192},autoClear:true,
  render:none,setRenderTarget:none,setClearColor:none,clearDepth:none,initTexture:none,copyFramebufferToTexture:none,present:none,show:none,scope:none,done:()=>Promise.resolve(),pour:(map,late,then)=>then(),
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
        elif "/three@" in url:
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
    with tempfile.TemporaryDirectory() as folder, ThreadPoolExecutor(8) as pool:
        write(dict(pool.map(lambda job: translate(job, slangc, folder), collect(three).items())))
