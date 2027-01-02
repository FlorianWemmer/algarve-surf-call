// Which Chrome, with which flags, and the warm shader cache: shared by scene.js, run.js and lab/lab.js.
//
// env  GPU=1       the machine's own graphics card: Metal on macOS, Vulkan on Linux. Without it: SwiftShader, the
//                  software GPU, exactly as the renders of 30-31 Dec 2026 were made.
//      CHROME      unset: Playwright's own Chromium (`npx playwright install chromium`), in the new headless mode.
//                  chrome, chrome-beta, msedge: an installed browser of that channel. A path: that executable.
//      GPU_ARGS    replaces the graphics flags of GPU mode (space separated), if the defaults below do not find the card.
//      CHROME_ARGS more flags, added in both modes.
const fs=require('fs'), os=require('os'), path=require('path'), {execFileSync}=require('child_process');
// Playwright, or playwright-core (the same API without browsers of its own: then CHROME=chrome or a path).
function playwright() { try { return require('playwright'); } catch(e) { if (e.code!=='MODULE_NOT_FOUND') throw e; return require('playwright-core'); } }
const env=process.env;
const KIT=__dirname;
const GPU=!!env.GPU && env.GPU!=='0';
const MODE=GPU ? 'gpu' : 'swiftshader';

// The software GPU (render/README.md of 30 Dec 2026): Dawn and ANGLE on SwiftShader's Vulkan. The canvas never presents
// (scene.js), so the GPU process does not crash at the first present.
const SOFT=['--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader','--enable-unsafe-swiftshader','--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan',
  '--use-vulkan=swiftshader','--use-angle=vulkan'];
// The real card. WebGPU needs --enable-unsafe-webgpu where Chrome does not ship it for that card or system (Linux);
// the developer features give unrounded timestamps (frame_ms) and the adapter's name. Linux: Vulkan for Dawn and ANGLE,
// and no Vulkan surface, because headless Chrome has no window to present to (Chrome for Developers, "WebGPU in headless
// Chrome", 2024). macOS: Dawn on Metal is the default; ANGLE on Metal too.
const CARD={
  darwin:['--enable-unsafe-webgpu','--enable-webgpu-developer-features','--ignore-gpu-blocklist','--use-angle=metal'],
  linux:['--enable-unsafe-webgpu','--enable-webgpu-developer-features','--ignore-gpu-blocklist','--enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan',
    '--use-angle=vulkan','--disable-vulkan-surface'],
  win32:['--enable-unsafe-webgpu','--enable-webgpu-developer-features','--ignore-gpu-blocklist','--use-angle=d3d11'],
};
const COMMON=['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--disable-gpu-process-crash-limit',
  '--disable-renderer-backgrounding','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows'];

function args() {
  const card=env.GPU_ARGS ? env.GPU_ARGS.split(/\s+/).filter(Boolean) : (CARD[process.platform]||CARD.linux);
  return [...COMMON.slice(0,1),...(GPU ? card : SOFT),...COMMON.slice(1),`--gpu-disk-cache-size-kb=${CACHE_KB}`,...(env.CHROME_ARGS||'').split(/\s+/).filter(Boolean)];
}

// Options for chromium.launch / launchPersistentContext.
function launchOptions() {
  const o={headless:true,args:args(),ignoreDefaultArgs:['--enable-automation']};
  const c=env.CHROME;
  if (!c) o.channel='chromium';                      // the full Chromium, new headless mode (not the headless shell)
  else if (/^(chrome|chrome-beta|chrome-dev|chrome-canary|msedge|msedge-beta|msedge-dev|chromium)$/.test(c)) o.channel=c;
  else o.executablePath=c;
  return o;
}

// Defaults that differ by mode. A frame on SwiftShader with 4 cores: 2-4 minutes to open warm, 30-65 s per drawn frame.
const DEFAULTS=GPU ? {timeout:180,shot:30,close:10} : {timeout:870,shot:120,close:20};

// How many renders at once: one per graphics card, or half the cores on the software GPU.
function gpuCount() {
  try {
    if (process.platform==='darwin') return 1;
    try { const n=execFileSync('nvidia-smi',['-L'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).split('\n').filter(l=>/^GPU \d/.test(l)).length; if (n) return n; } catch(_) {}
    return Math.max(1,fs.readdirSync('/dev/dri').filter(f=>/^renderD\d+$/.test(f)).length);
  } catch(_) { return 1; }
}
function defaultJobs() { return GPU ? gpuCount() : Math.max(1,Math.floor(os.cpus().length/2)); }

// Three.js as the page asks for it at jsdelivr: a local copy keeps renders offline. Each page gets the version in its address:
// r160 until 2 Jan 2027 (THREE or cache/three.module.min.js, also without an address), any other from cache/three/<version>/<file>.
// Without a copy of that version the page loads it from the network, as a visitor does; never another version instead.
// THREE_URL: the address, for scripts that ask without one (the wave check; the farm sets it from the build).
function threePath(url) {
  const [,version,file]=String(url||env.THREE_URL||'').match(/three@([\d.]+)\/build\/([\w.]+\.js)/)||[];
  const places=version && version!=='0.160.0' ? [path.join(KIT,'cache/three',version,file)] : [env.THREE, path.join(KIT,'cache/three.module.min.js')];
  for (const p of places) if (p && fs.existsSync(p)) return path.resolve(p);
  return null;
}
// For a page that is about to open. from.three says afterwards where its three.js came from.
async function three(page,from={}) {
  await page.route('**/three@*/**',r=>{ const url=r.request().url(), file=threePath(url); from.three=(file ? 'local ' : 'cdn ')+(url.match(/three@([\d.]+)/)?.[1]||'');
    return file ? r.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},path:file}) : r.continue(); });
  return from;
}

// ---- the warm shader cache ----
// Dawn's shader and pipeline caches only (no HTTP cache, so a changed ocean.js or shaders.json is always fetched fresh).
// They are per graphics adapter and driver: a SwiftShader cache does nothing on a card, and the other way round.
const CACHES=['Default/DawnWebGPUCache','Default/GPUCache','Default/DawnGraphiteCache','GPUPersistentCache'];
const has=dir=>fs.existsSync(path.join(dir,'Default/DawnWebGPUCache'));
// What the index of such a cache says (Chrome's disk_cache, blockfile format): the last external file and the entries, both of
// which grow with everything it takes in, and its bytes.
function filled(dir) {
  try { const f=fs.openSync(path.join(dir,'Default/DawnWebGPUCache/index')), b=Buffer.alloc(56); try { fs.readSync(f,b,0,56,0); } finally { fs.closeSync(f); }
    return b.readUInt32LE(0)===0xc103cac3 ? {last:b.readInt32LE(16),entries:b.readInt32LE(8),bytes:Number(b.readBigInt64LE(48))} : null; } catch(_) { return null; }
}
const newer=(a,b)=>!!a && (!b || a.last>b.last || a.last===b.last && a.entries>b.entries);
// Chrome gives this cache 6 MB, hardly ever trims it in our short runs, and throws it away whole when it opens one of 80 MB more
// than that. So from 1 Jan 2027, 23:12, at 90.2 MB, every browser of the farm began without a shader and compiled them all
// (the first picture of a browser took 10 s, the next 3). Now the limit is far above WARM_MAX, where it begins again from empty.
const CACHE_KB=262144, WARM_MAX=150e6;
// As a clone where the disk can do that (APFS, Btrfs): no second copy of 90 MB for every browser.
function clone(from,to) {
  fs.mkdirSync(to,{recursive:true});
  for (const e of fs.readdirSync(from,{withFileTypes:true})) { const a=path.join(from,e.name), b=path.join(to,e.name); if (e.isDirectory()) clone(a,b); else fs.copyFileSync(a,b,fs.constants.COPYFILE_FICLONE); }
}
function copyCaches(from,to) { for (const c of CACHES) if (fs.existsSync(path.join(from,c))) clone(path.join(from,c),path.join(to,c)); }
// A fresh profile for one run, with the warm caches copied in. Returns {work, warm}.
function profile(golden,cold) {
  const root=env.PROFILES||path.join(KIT,'cache/profiles');
  fs.mkdirSync(root,{recursive:true});
  const work=fs.mkdtempSync(path.join(root,'run-')), mine=()=>fs.writeFileSync(path.join(work,'.owner'),String(process.pid)); mine();
  let warm=false;
  if (!cold && has(golden)) for (let k=0;k<2 && !warm;k++) { try { copyCaches(golden,work); warm=true; } catch(_) { fs.rmSync(work,{recursive:true,force:true}); fs.mkdirSync(work); mine(); } }
  return {work,warm,root};
}
// What nobody needs any more: profiles whose process is gone (a browser that was killed leaves 14 MB; without a note of its
// process after two hours), and warm caches of single builds but the newest four (43 MB each; on a card all builds share one).
// So cache/warm stays under about 1 GB: four of those, and the shared, lab and base ones of at most WARM_MAX. Returns what went.
function sweep(cache) {
  const gone=[], ls=d=>{ try { return fs.readdirSync(d); } catch(_) { return []; } }, age=f=>{ try { return (Date.now()-fs.statSync(f).mtimeMs)/36e5; } catch(_) { return 0; } };
  const drop=f=>{ try { fs.rmSync(f,{recursive:true,force:true}); gone.push(f); } catch(_) {} }, alive=pid=>{ try { process.kill(pid,0); return true; } catch(e) { return e.code==='EPERM'; } };
  const root=env.PROFILES||path.join(cache,'profiles'), warm=path.join(cache,'warm');
  for (const n of ls(root)) if (/^(run|next|old)-/.test(n)) { const f=path.join(root,n); let pid=0; try { pid=+fs.readFileSync(path.join(f,'.owner'),'utf8'); } catch(_) {}
    if (pid ? !alive(pid) || age(f)>24 : age(f)>2) drop(f); }
  ls(warm).filter(n=>/^[0-9a-f]{12}-(gpu|swiftshader)$/.test(n)).map(n=>path.join(warm,n)).sort((a,b)=>age(a)-age(b)).slice(4).forEach(drop);
  return gone;
}
// After a run: its caches become the warm ones, if they took in more than those (written aside, then swapped in).
function keep(work,golden,root) {
  if (!fs.existsSync(path.join(work,'Default/DawnWebGPUCache'))) return false;
  const now=filled(work);
  if (now?.bytes>WARM_MAX) { const old=path.join(root,'old-'+process.pid+'-'+Date.now()); try { fs.renameSync(golden,old); fs.rmSync(old,{recursive:true,force:true}); } catch(_) {} return false; }
  if (has(golden) && !newer(now,filled(golden))) return false;
  let next=null;
  try {
    next=fs.mkdtempSync(path.join(root,'next-')); copyCaches(work,next);
    fs.mkdirSync(path.dirname(golden),{recursive:true});
    const old=path.join(root,'old-'+process.pid+'-'+Date.now());
    if (fs.existsSync(golden)) fs.renameSync(golden,old);
    fs.renameSync(next,golden); next=null; fs.rmSync(old,{recursive:true,force:true});
    return true;
  } catch(_) { if (next) fs.rmSync(next,{recursive:true,force:true}); return false; }
}

// In the page: the adapter the page got, so results.json says which card (or SwiftShader) drew the picture.
function ADAPTER() {
  if (!window.GPU) return;
  const ra=GPU.prototype.requestAdapter;
  GPU.prototype.requestAdapter=async function(o){ const a=await ra.call(this,o);
    try { const i=a&&a.info||{}; window.__adapter={vendor:i.vendor,architecture:i.architecture,device:i.device,description:i.description,
      fallback:!!(i.isFallbackAdapter??a.isFallbackAdapter),features:a?[...a.features].length:0}; } catch(_) {}
    return a; };
}
const software=a=>!a || a.fallback || /swiftshader/i.test(`${a.architecture} ${a.description} ${a.device}`);

// A quick look at what WebGPU finds in this mode: node run.js --probe
async function probe() {
  const {chromium}=playwright();
  const t0=Date.now(), b=await chromium.launch(launchOptions());
  try {
    const p=await b.newPage();
    // WebGPU needs a secure context: localhost is one (the route answers, nothing listens there).
    await p.route('http://localhost:9/probe',r=>r.fulfill({contentType:'text/html',body:'<title>probe</title>'}));
    await p.goto('http://localhost:9/probe');
    const r=await p.evaluate(async()=>{
      if (!navigator.gpu) return {webgpu:false};
      const a=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
      if (!a) return {webgpu:true,adapter:null};
      const i=a.info||{};
      return {webgpu:true,adapter:{vendor:i.vendor,architecture:i.architecture,device:i.device,description:i.description,fallback:!!(i.isFallbackAdapter??a.isFallbackAdapter)},
        features:[...a.features].sort(),limits:{maxTextureDimension2D:a.limits.maxTextureDimension2D,maxBufferSize:a.limits.maxBufferSize,
          maxStorageBufferBindingSize:a.limits.maxStorageBufferBindingSize,maxInterStageShaderVariables:a.limits.maxInterStageShaderVariables,
          maxSampledTexturesPerShaderStage:a.limits.maxSampledTexturesPerShaderStage,maxColorAttachmentBytesPerSample:a.limits.maxColorAttachmentBytesPerSample}};
    });
    r.software=r.adapter ? software(r.adapter) : null;
    return {mode:MODE,platform:process.platform,chrome:b.version(),launch:{...launchOptions(),args:args()},seconds:+((Date.now()-t0)/1000).toFixed(1),...r};
  } finally { await b.close(); }
}

module.exports={playwright,GPU,MODE,KIT,args,launchOptions,DEFAULTS,defaultJobs,gpuCount,threePath,three,profile,keep,sweep,has,ADAPTER,software,probe};
