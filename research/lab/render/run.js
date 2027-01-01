#!/usr/bin/env node
// The render kit's job runner: pictures of the 3D scene of any commit, several at once, with a warm shader cache per build.
//
//   node research/lab/render/run.js jobs.json        run the jobs, write PNGs, logs and results.json to OUT
//   node research/lab/render/run.js --probe          which WebGPU adapter Chrome finds in this mode (a few seconds)
//   node research/lab/render/run.js --prune          remove the cached build checkouts (the warm caches stay)
//
// jobs.json: a list of jobs, or {"defaults": {...}, "jobs": [...]} where defaults go into every job. A job:
//   {"build": "<commit, branch or tag>" or a list of them (one job per build, out under <build>/),
//    "route": "amado?h=16", "size": "1280x720", "clock": "2026-12-31T16:30",
//    "at": -4.15, "zoom": "645,300,2,0", "frames": 6, "step": 400, "hide": "sky,land", "raw": true, "out": "r2/x.png",
//    "full", "dpr", "timeout", "cold", "trace", "draws", "name", "env": {...},
//    "dir": "/path/to/a/checkout" instead of build (used as it is, page rebuilt), "base": "http://..." (a served page: no build)}
//   {"type": "translate", "build": "...", "keep": false}   web/gpu/shaders.json from the GLSL of that commit, and its hash
//                                                          (translate.py, about 20 s; "walk": "old" for the branch's wgsl.py alone)
//   {"type": "lab", "build": "...", "route": "amado?h=16", "clock": "...", "out": "lab/a16", "env": {"NOB": "1"}}   the wave lab
//   {"type": "probe"}                                          as --probe
// Per build: a cached checkout (cache/wt/<sha>), the page built by build_page.py (fixed forecast and build clock), served
// on a free port, a warm shader cache per build and mode (cache/warm/<sha>-<mode>), translations before pictures.
//
// env  OUT     results folder (default research/lab/render/out/<UTC time>)     CACHE  checkouts and caches (default ./cache)
//      JOBS    pictures at once (default: graphics cards with GPU=1, else half the cores)
//      GPU=1   the real graphics card; CHROME, GPU_ARGS, CHROME_ARGS: see chrome.js
//      THREE   three.module.min.js r160 (default cache/three.module.min.js)   SLANGC  slangc (default cache/slang/bin/slangc)
//      NOW, RUN  build clock and forecast pull of the page (build_page.py)    TIMEOUT seconds per picture (overrides the mode's)
//      FETCH=0 never git fetch (default: fetch once when a job names a branch, or a commit that is not here)
//      TRANSLATE=old  every translation with the branch's own wgsl.py alone, waits and all (4 minutes more)
//      WRAP    a command put before every browser run, e.g. "flock /path/to/lock" on a machine shared with others
//      PYTHON  python with playwright for translations (default python3)
//      DRY=1   check out, build and serve every page and check what translations need, without a browser
//      ALLOW_SOFTWARE=1  with GPU=1, go on even if Chrome finds no hardware adapter (it stops otherwise)
const fs=require('fs'), path=require('path'), os=require('os'), http=require('http'), crypto=require('crypto'), {spawn,execFileSync}=require('child_process');
const C=require('./chrome.js');
const KIT=__dirname, ROOT=path.resolve(KIT,'../../..'), env=process.env;
const CACHE=path.resolve(env.CACHE||path.join(KIT,'cache'));
const STAMP=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
const OUT=path.resolve(env.OUT||path.join(KIT,'out',STAMP));
const JOBS=Math.max(1,+(env.JOBS||C.defaultJobs()));
const NOW=env.NOW||'2026-12-31T12:00', RUN=env.RUN||'2026-12-29T1250';
const WRAP=(env.WRAP||'').split(/\s+/).filter(Boolean);
const PYTHON=env.PYTHON||'python3';
const DRY=!!env.DRY && env.DRY!=='0';
const SLANGC=path.resolve(env.SLANGC||path.join(CACHE,'slang/bin/slangc'));
const t0=Date.now(), clock=()=>new Date().toISOString().slice(11,19), say=(...a)=>console.log(`[${clock()}]`,...a);
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex');

// ---------- git ----------
const git=(args,opts={})=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],...opts}).trim();
const revParse=(x,repo=ROOT)=>{ try { return git(['-C',repo,'rev-parse','--verify','--quiet',x+'^{commit}']); } catch(_) { return null; } };
let fetched=false;
function fetchAll() {
  if (fetched || env.FETCH==='0') return; fetched=true;
  try { git(['-C',ROOT,'fetch','-q','origin'],{timeout:600000}); say('git fetch origin'); } catch(e) { say('git fetch failed, using the commits that are here:',(e.stderr||e.message).toString().trim().slice(0,200)); }
}
function resolve(b) {
  const sha=/^[0-9a-f]{7,40}$/i.test(b), local=/^HEAD([~^]\d*)*$/.test(b);
  if (!sha && !local) fetchAll();            // a branch moves: take where it is now
  let r=revParse(b);
  if (!r && !local) { fetchAll(); r=revParse(b)||revParse('origin/'+b); }
  if (!r && /^[0-9a-f]{40}$/i.test(b) && env.FETCH!=='0') { try { git(['-C',ROOT,'fetch','-q','origin',b],{timeout:600000}); r=revParse(b); } catch(_) {} }
  if (!r) throw new Error('unknown build: '+b);
  return r;
}

// ---------- a build: checkout, page, server ----------
const builds=new Map();       // sha -> state
// A build is a commit (checked out in cache/wt/<sha>) or a folder that is already a checkout ("dir": used as it is,
// uncommitted changes included, page rebuilt every run).
function buildState(sha,name,local) {
  const key=local ? 'dir:'+local : sha, tag=local ? 'dir-'+sha256(local).slice(0,8) : sha.slice(0,12);
  if (!builds.has(key)) builds.set(key,{key,sha,local,tag,names:new Set(),dir:local||path.join(CACHE,'wt',tag),translating:false,translatesLeft:0,gate:null,gateDone:false,
    warm:env.WARM||path.join(CACHE,'warm',tag+'-'+C.MODE)});
  const s=builds.get(key); s.names.add(name); return s;
}
function run(cmd,args,opts,logFile,killAfter,wrap=false) {
  // A child in its own process group, so that a timeout also ends its browser. Resolves {code, out, seconds}.
  return new Promise(res=>{
    const start=Date.now(), full=[...(wrap ? WRAP : []),cmd,...args];
    const ch=spawn(full[0],full.slice(1),{...opts,detached:true,stdio:['ignore','pipe','pipe']});
    let out='', timer=null, killed=false;
    const log=logFile ? fs.createWriteStream(logFile) : null;
    ch.stdout.on('data',d=>{ out+=d; log?.write(d); });
    ch.stderr.on('data',d=>{ log?.write(d); });
    if (killAfter) timer=setTimeout(()=>{ killed=true; try { process.kill(-ch.pid,'SIGKILL'); } catch(_) {} },killAfter*1000);
    ch.on('error',e=>{ clearTimeout(timer); log?.end(); res({code:-1,out,error:e.message,seconds:(Date.now()-start)/1000}); });
    ch.on('close',code=>{ clearTimeout(timer); log?.end(); res({code,out,killed,seconds:+((Date.now()-start)/1000).toFixed(1)}); });
  });
}
const memo=new Map(), once=(k,f)=>{ if (!memo.has(k)) memo.set(k,f()); return memo.get(k); };
function checkout(s) {
  return once('co:'+s.key,async()=>{
    if (s.local) return s.dir;
    if (fs.existsSync(path.join(s.dir,'.git'))) {
      git(['-C',s.dir,'checkout','-q','--detach',s.sha]); git(['-C',s.dir,'reset','-q','--hard',s.sha]);
    } else {
      try { git(['-C',ROOT,'worktree','prune']); } catch(_) {}
      fs.rmSync(s.dir,{recursive:true,force:true}); fs.mkdirSync(path.dirname(s.dir),{recursive:true});
      git(['-C',ROOT,'worktree','add','-q','--detach',s.dir,s.sha]);
    }
    return s.dir;
  });
}
function page(s) {
  return once('page:'+s.key,async()=>{
    await checkout(s);
    // Built once per commit, forecast pull, build clock and build script; again only when one of them changes.
    // A folder is built every run: its files may have changed.
    const key=JSON.stringify({sha:s.sha,now:NOW,run:RUN,script:sha256(fs.readFileSync(path.join(KIT,'build_page.py')))});
    const mark=path.join(CACHE,'built',s.tag+'.json');
    if (s.local || !(fs.existsSync(mark) && fs.readFileSync(mark,'utf8')===key && fs.existsSync(path.join(s.dir,'web/index.html')))) {
      fs.mkdirSync(path.dirname(mark),{recursive:true}); fs.rmSync(mark,{force:true});
      say(`build ${s.tag} (${[...s.names].join(', ')}): page`);
      const r=await run(PYTHON,[path.join(KIT,'build_page.py'),s.dir],{cwd:s.dir,env:{...env,NOW,RUN}},path.join(OUT,'logs','build-'+s.tag+'.log'),900);
      if (r.code!==0) throw new Error(`page build of ${s.tag} failed (exit ${r.code}), see logs/build-${s.tag}.log`);
      s.build_s=r.seconds; if (!s.local) fs.writeFileSync(mark,key);
    }
    s.server=await serve(path.join(s.dir,'web'));
    s.base='http://127.0.0.1:'+s.server.address().port;
    return s.base;
  });
}
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json',
  '.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm','.bin':'application/octet-stream'};
function serve(root) {
  return new Promise((res,rej)=>{
    const s=http.createServer((q,r)=>{
      let p; try { p=decodeURIComponent(new URL(q.url,'http://x').pathname); } catch(_) { r.writeHead(400); return r.end(); }
      if (p.endsWith('/')) p+='index.html';
      const f=path.join(root,path.normalize(p));
      if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
      fs.stat(f,(e,st)=>{
        if (e || !st.isFile()) { r.writeHead(404); return r.end('not found'); }
        r.writeHead(200,{'content-type':TYPES[path.extname(f).toLowerCase()]||'application/octet-stream','content-length':st.size,'cache-control':'no-store','access-control-allow-origin':'*'});
        if (q.method==='HEAD') return r.end();
        fs.createReadStream(f).pipe(r);
      });
    });
    s.on('error',rej); s.listen(0,'127.0.0.1',()=>res(s));
  });
}
// A build that has no warm cache yet starts from the newest one of the same mode: Dawn keeps its entries per shader,
// so most of the programs of a neighbouring commit are already compiled.
function seedWarm(s) {
  if (C.has(s.warm)) return 'warm';
  const dir=path.join(CACHE,'warm');
  const seeds=fs.existsSync(dir) ? fs.readdirSync(dir).filter(d=>d.endsWith('-'+C.MODE) && C.has(path.join(dir,d)))
    .map(d=>[path.join(dir,d),fs.statSync(path.join(dir,d)).mtimeMs]).sort((a,b)=>b[1]-a[1]) : [];
  if (!seeds.length) return 'cold';
  try { fs.cpSync(seeds[0][0],s.warm,{recursive:true}); return 'seeded from '+path.basename(seeds[0][0]); } catch(_) { return 'cold'; }
}

// ---------- jobs ----------
function load(file) {
  const raw=JSON.parse(fs.readFileSync(file,'utf8')), list=Array.isArray(raw) ? raw : raw.jobs, defaults=Array.isArray(raw) ? {} : raw.defaults||{};
  if (!Array.isArray(list)) throw new Error('jobs.json: a list of jobs, or {"defaults":{},"jobs":[]}');
  const jobs=[];
  for (const j0 of list) {
    const j={...defaults,...j0,env:{...(defaults.env||{}),...(j0.env||{})}};
    j.type=j.type||'render';
    const several=Array.isArray(j.build);
    for (const b of several ? j.build : [j.build]) {
      const x={...j,build:b};
      if (several) x.prefix=String(b).replace(/[^\w.-]+/g,'-');
      jobs.push(x);
    }
  }
  jobs.forEach((j,i)=>{
    j.i=i;
    if (j.type==='probe') { j.name=j.name||'probe'; return; }
    if (!j.build && !j.dir && !j.base && !env.BASE) j.build='HEAD';
    if (j.type!=='translate') { j.route=j.route||'arrifana'; j.size=j.size||'390x844'; j.clock=j.clock||'2026-12-31T11:00'; }
    const auto=`${String(i).padStart(2,'0')}-${String(j.route).replace(/[^\w]+/g,'-')}-${j.size}`;
    if (j.type==='translate') j.out=j.out||`${j.name||'shaders-'+String(j.build||path.basename(j.dir||'base')).replace(/[^\w.-]+/g,'-')}.json`;
    else if (j.type==='lab') j.out=j.out||`lab-${auto}`;
    else j.out=j.out||`${j.name||auto}.png`;
    if (j.prefix) j.out=path.join(j.prefix,j.out);
    j.out=path.normalize(j.out);
    j.name=j.name ? (j.prefix ? j.prefix+'/'+j.name : j.name) : j.out.replace(/\.(png|json)$/,'');
  });
  const outs=jobs.filter(j=>j.type!=='probe').map(j=>j.out), dup=outs.filter((o,k)=>outs.indexOf(o)!==k);
  if (dup.length) throw new Error('two jobs write the same out: '+[...new Set(dup)].join(', '));
  return jobs;
}
const KNOBS={at:'AT',zoom:'ZOOM',frames:'FRAMES',step:'STEP',hide:'HIDE',raw:'RAW',full:'FULL',dpr:'DPR',cold:'COLD',trace:'TRACE',draws:'DRAWS',timeout:'TIMEOUT',debug:'DEBUG'};
function childEnv(j,base,warm) {
  const e={...env,BASE:base,WARM:warm};
  for (const k of Object.values(KNOBS)) delete e[k];
  if (env.TIMEOUT) e.TIMEOUT=env.TIMEOUT;
  for (const [k,v] of Object.entries(KNOBS)) if (j[k]!=null && j[k]!==false && j[k]!=='') e[v]=j[k]===true ? '1' : String(j[k]);
  for (const [k,v] of Object.entries(j.env||{})) e[k]=String(v);
  return e;
}
const lastJson=out=>{ const l=out.split('\n').filter(x=>x.startsWith('{')).pop(); try { return l ? JSON.parse(l) : null; } catch(_) { return null; } };
const exists=f=>fs.existsSync(f);

async function render(j,s) {
  const base=j.base||env.BASE||await page(s), warm=s ? s.warm : env.WARM||path.join(CACHE,'warm','base-'+C.MODE);
  const png=path.join(OUT,j.out); fs.mkdirSync(path.dirname(png),{recursive:true});
  const e=childEnv(j,base,warm), limit=(+e.TIMEOUT||C.DEFAULTS.timeout)+(C.GPU ? 90 : 180);
  const r=await run('node',[path.join(KIT,'scene.js'),png,j.route,j.size,j.clock],{cwd:ROOT,env:e},path.join(OUT,'logs',j.name.replace(/\//g,'_')+'.log'),limit,true);
  const scene=lastJson(r.out)||{};
  const files=[png,png.replace(/\.png$/,'')+'.raw.png'].filter(exists).map(f=>path.relative(OUT,f));
  const warnings=[];
  if (scene.nowgsl?.length) warnings.push(`No WGSL: ${scene.nowgsl.length} message(s); translate this build (type "translate")`);
  if (C.GPU && scene.software===true) warnings.push('GPU=1 but the page got a software adapter: check GPU_ARGS / --probe');
  if (r.killed) warnings.push(`killed after ${limit} s`);
  return {ok:!!scene.built && files.includes(j.out),seconds:r.seconds,exit:r.code,files,warnings,scene};
}
// translate.py first: the same wgsl.py, without its fixed waits. If it can not collect the shaders, the branch's own
// wgsl.py runs as before 1 Jan 2027, and the result says so. One quick translation at a time: it keeps all cores busy.
let quick=null, pump=()=>{};
const walksQuick=j=>j.walk!=='old' && env.TRANSLATE!=='old';
async function wgsl(j,dir,three,restore) {
  const logs=path.join(OUT,'logs',j.name.replace(/\//g,'_')), own=()=>run(PYTHON,['research/lab/gpu/wgsl.py',three,SLANGC],{cwd:dir,env},logs+(walksQuick(j) ? '-old' : '')+'.log',+(j.timeout||3600),true);
  if (!walksQuick(j)) return {...await own(),walk:'old'};
  const r=await run(PYTHON,[path.join(KIT,'translate.py'),dir,three,SLANGC],{cwd:dir,env},logs+'.log',300,true);
  if (quick===j) quick=null;
  if (r.code===0 || r.code===4) return {...r,walk:'quick'};
  const why=r.code===5 ? 'this branch has a walk of its own in wgsl.py' : `translate.py ${r.killed ? 'took over 300 s' : 'failed (exit '+r.code+')'}, see its log`;
  say(`${j.name}: ${why}; now the branch's own wgsl.py`); restore(true); pump();
  const o=await own(); return {...o,seconds:+(r.seconds+o.seconds).toFixed(1),walk:'old',why};
}
async function translate(j,s) {
  const three=C.threePath();
  if (!three) throw new Error('translate needs three.module.min.js r160: env THREE or cache/three.module.min.js (README)');
  if (!exists(SLANGC)) throw new Error('translate needs slangc 2026.24.2: env SLANGC or cache/slang/bin/slangc (README)');
  const dir=await checkout(s), file=path.join(dir,'web/gpu/shaders.json'), before=exists(file) ? fs.readFileSync(file) : null;
  const restore=always=>{ if ((always || !j.keep) && before) fs.writeFileSync(file,before); };
  const r=await wgsl(j,dir,three,restore);
  let committed=null; try { committed=execFileSync('git',['-C',dir,'show',(s.sha||'HEAD')+':web/gpu/shaders.json'],{maxBuffer:1<<30}); } catch(_) {}
  if (r.code!==0) { restore();
    return {ok:false,seconds:r.seconds,exit:r.code,walk:r.walk,warnings:['wgsl.py failed, see the log',r.why].filter(Boolean),tail:r.out.trim().split('\n').slice(-5)}; }
  const made=fs.readFileSync(file), json=JSON.parse(made), old=committed ? JSON.parse(committed) : {};
  const keys=Object.keys(json).filter(k=>k!=='source'), had=Object.keys(old).filter(k=>k!=='source');
  const dest=path.join(OUT,j.out); fs.mkdirSync(path.dirname(dest),{recursive:true}); fs.copyFileSync(file,dest);
  restore();
  const same=committed ? sha256(made)===sha256(committed) : false;
  return {ok:true,seconds:r.seconds,exit:r.code,walk:r.walk,files:[j.out],sha256:sha256(made),committed_sha256:committed ? sha256(committed) : null,same_as_commit:same,
    source:json.source,committed_source:old.source||null,programs:keys.length,added:keys.filter(k=>!(k in old)).length,removed:had.filter(k=>!(k in json)).length,
    kept:!!j.keep,warnings:same ? [r.why].filter(Boolean) : [r.why,'shaders.json of this commit is not what its GLSL translates to'+(j.keep ? ' (kept: the pictures of this build in this run use the new one)' : '')].filter(Boolean),
    tail:r.out.trim().split('\n').slice(-2)};
}
async function lab(j,s) {
  const base=j.base||env.BASE||await page(s), warm=s ? s.warm : env.WARM||path.join(CACHE,'warm','base-'+C.MODE);
  const dir=path.join(OUT,j.out); fs.mkdirSync(dir,{recursive:true});
  const e=childEnv(j,base,warm), limit=(+e.TIMEOUT||C.DEFAULTS.timeout)+(C.GPU ? 90 : 180);
  const r=await run('node',[path.join(KIT,'lab/lab.js'),dir,j.route,j.clock],{cwd:ROOT,env:e},path.join(OUT,'logs',j.name.replace(/\//g,'_')+'.log'),limit,true);
  const res=lastJson(r.out)||{};
  return {ok:r.code===0 && !res.error,seconds:r.seconds,exit:r.code,files:fs.readdirSync(dir).map(f=>path.join(j.out,f)),lab:res,warnings:res.error ? [res.error] : []};
}

// DRY=1: everything but the browser. Checks out and builds every page, serves it, and checks what translations need.
async function dry(j,s) {
  if (j.type==='probe') return {ok:true,dry:true};
  if (j.type==='translate') {
    await checkout(s);
    const miss=[!C.threePath() && 'three.module.min.js (THREE)',!exists(SLANGC) && 'slangc (SLANGC)'].filter(Boolean);
    const py=await run(PYTHON,['-c','import playwright'],{env},null,60);
    if (py.code!==0) miss.push(`python playwright (${PYTHON} -m pip install playwright)`);
    return {ok:!miss.length,dry:true,warnings:miss.map(m=>'missing '+m)};
  }
  const base=j.base||env.BASE||await page(s);
  const status=await new Promise(res=>http.get(base+'/index.html',r=>{ r.resume(); res(r.statusCode); }).on('error',e=>res(e.message)));
  return {ok:status===200,dry:true,base,index:status};
}

// ---------- results ----------
const results={kit:'research/lab/render',started:new Date(t0).toISOString(),finished:null,
  machine:{platform:process.platform,arch:process.arch,os:os.release(),cpus:os.cpus().length,cpu:os.cpus()[0]?.model,memory_gb:Math.round(os.totalmem()/2**30),node:process.version,gpus:C.gpuCount()},
  settings:{mode:C.MODE,jobs:JOBS,now:NOW,run:RUN,timeout:+env.TIMEOUT||C.DEFAULTS.timeout,chrome:env.CHROME||'playwright chromium',args:C.args(),three:C.threePath() ? 'local' : 'cdn',kit_commit:revParse('HEAD')},
  builds:{},jobs:[]};
function save() {
  results.builds=Object.fromEntries([...builds.values()].map(s=>[s.key,{sha:s.sha,names:[...s.names],dir:s.local||path.relative(ROOT,s.dir),base:s.base||null,build_s:s.build_s??null,warm:s.warmState||null}]));
  results.jobs.sort((a,b)=>a.i-b.i);
  fs.writeFileSync(path.join(OUT,'results.json'),JSON.stringify(results,null,1));
}

async function main() {
  const arg=process.argv[2];
  if (!arg || arg==='--help' || arg==='-h') { const head=fs.readFileSync(__filename,'utf8').split('\n').slice(1); console.log(head.slice(0,head.findIndex(l=>!l.startsWith('//'))).map(l=>l.replace(/^\/\/ ?/,'')).join('\n')); return; }
  if (arg==='--probe') { console.log(JSON.stringify(await C.probe(),null,1)); return; }
  if (arg==='--prune') {
    const wt=path.join(CACHE,'wt');
    for (const d of exists(wt) ? fs.readdirSync(wt) : []) { try { git(['-C',ROOT,'worktree','remove','--force',path.join(wt,d)]); } catch(_) { fs.rmSync(path.join(wt,d),{recursive:true,force:true}); } }
    try { git(['-C',ROOT,'worktree','prune']); } catch(_) {}
    fs.rmSync(path.join(CACHE,'built'),{recursive:true,force:true});
    console.log('removed the cached checkouts in',wt); return;
  }
  const jobs=load(arg);
  fs.mkdirSync(path.join(OUT,'logs'),{recursive:true});
  fs.copyFileSync(arg,path.join(OUT,'jobs.json'));
  if (!C.threePath()) say('no local three.module.min.js (env THREE or cache/three.module.min.js): the pages load it from jsdelivr');
  for (const j of jobs) if (j.type!=='probe' && (j.build || j.dir) && !j.base) {
    let s;
    if (j.dir) { const d=path.resolve(j.dir); if (!exists(path.join(d,'surf.py'))) throw new Error('dir is not a checkout of the repository: '+d);
      j.sha=revParse('HEAD',d); s=buildState(j.sha,d,d); }
    else { j.sha=resolve(String(j.build)); s=buildState(j.sha,String(j.build)); }
    j.key=s.key;
    if (j.type==='translate') s.translatesLeft++;
  }
  for (const s of builds.values()) s.warmState=seedWarm(s);
  say(`${jobs.length} job(s), ${builds.size} build(s), ${JOBS} at once, ${C.MODE}${DRY ? ', DRY: builds and servers only' : ''}; results in ${OUT}`);
  // With GPU=1, make sure Chrome finds the card before a picture that would take minutes on the software fallback.
  if (C.GPU && !DRY && jobs.some(j=>j.type==='render' || j.type==='lab')) {
    const pr=await C.probe(); results.settings.probe={chrome:pr.chrome,adapter:pr.adapter||null,software:pr.software};
    say('adapter:',JSON.stringify(pr.adapter||null));
    if (pr.software!==false && !env.ALLOW_SOFTWARE) { save(); say('GPU=1, but WebGPU has no hardware adapter here (see --probe; GPU_ARGS, CHROME). ALLOW_SOFTWARE=1 runs anyway.'); process.exit(2); }
  }
  save();
  const queue=jobs.slice(), running=new Set();
  let done=0;
  const eligible=j=>{
    const s=j.key && builds.get(j.key); if (!s) return true;
    if (j.type==='translate') return !s.translating && !(quick && walksQuick(j));
    if (s.translatesLeft>0) return false;                         // a translation changes shaders.json under the server
    if (j.type==='render' && !C.GPU && s.warmState==='cold' && !s.gateDone) return !s.gate;   // a cold build: first picture alone
    return true;
  };
  await new Promise(finished=>{
    pump=()=>{
      while (running.size<JOBS && queue.length) {
        let k=queue.findIndex(eligible);
        if (k<0) { if (running.size) break; k=0; }
        const j=queue.splice(k,1)[0], s=j.key && builds.get(j.key);
        if (s && j.type==='translate') { s.translating=true; if (walksQuick(j)) quick=j; }
        if (s && j.type==='render' && !C.GPU && s.warmState==='cold' && !s.gateDone && !s.gate) s.gate=j;
        const start=Date.now();
        say(`start ${j.name} (${j.type}${j.key ? ' '+builds.get(j.key).tag : ''})`);
        const p=(async()=>{
          try {
            const r=DRY ? await dry(j,s) : j.type==='translate' ? await translate(j,s) : j.type==='lab' ? await lab(j,s) : j.type==='probe' ? {ok:true,probe:await C.probe()} : await render(j,s);
            return r;
          } catch(e) { return {ok:false,error:e.message.slice(0,500)}; }
        })().then(r=>{
          const {i,name,type,build,dir,sha,route,size,clock,at,zoom,frames,step,hide,raw,out}=j;
          results.jobs.push({i,name,type,build,dir,sha,route,size,clock,at,zoom,frames,step,hide,raw,out,...r,wall_s:+((Date.now()-start)/1000).toFixed(1),waited_s:+((start-t0)/1000).toFixed(1)});
          done++;
          say(`${r.ok ? 'done' : 'FAILED'} ${j.name} ${r.seconds ?? ''}s (${done}/${jobs.length})${r.error ? ': '+r.error : ''}${r.warnings?.length ? ' ['+r.warnings.join('; ')+']' : ''}`);
          if (quick===j) quick=null;
          if (s && j.type==='translate') { s.translating=false; s.translatesLeft--; }
          if (s && s.gate===j) { s.gate=null; s.gateDone=true; }
          save();
        }).finally(()=>{ running.delete(p); pump(); if (!queue.length && !running.size) finished(); });
        running.add(p);
      }
    };
    pump();
    if (!queue.length && !running.size) finished();
  });
  results.finished=new Date().toISOString(); save();
  for (const s of builds.values()) s.server?.close();
  const bad=results.jobs.filter(r=>!r.ok);
  say(`${results.jobs.length-bad.length} of ${results.jobs.length} ok in ${((Date.now()-t0)/1000).toFixed(0)} s: ${path.join(OUT,'results.json')}`);
  process.exit(bad.length ? 1 : 0);
}
main().catch(e=>{ console.error('run.js:',e.message); process.exit(2); });
