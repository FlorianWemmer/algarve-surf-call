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
//    "raw": "only" writes <out>.raw.png and no picture of the page; "film": {"frames": 60, "step": 33} a run of frames after the
//    picture (scene.js), of which every tenth stays ("keep": true: all); "boxes", "ratios", "against": for metrics.js; "refs", "refs_crop": refs.js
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
//      FETCH=0 never git fetch (default: fetch once when a job names a branch, or a commit that is not here; the code
//              branches only, never claude/mac-renders with its gigabytes of pictures)
//      SLOTS   a folder shared by all runs on this machine (slots.js): GPU_SLOTS pictures at once among them (default JOBS),
//              TRANSLATIONS quick ones (default 6), GUESS=0 no pictures before the translation is through, AFTER_SLOTS steps after the pictures (default 2, WORKERS threads each, default 4), PRIO says whose turn is first (lower first, default 5)
//      SHARED=0  a browser for every picture (default with GPU=1: a browser takes up to 24 of them, one after another)
//      TRANSLATE=old  every translation with the branch's own wgsl.py alone, waits and all (4 minutes more)
//      WRAP    a command put before every browser run, e.g. "flock /path/to/lock" on a machine shared with others
//      PYTHON  python with playwright for translations (default python3)
//      METRICS=0  without metrics.json and the contact sheets (metrics.js, sheet.js), made when all pictures are there
//      WEBP=1  the raw pictures as lossless WebP instead of PNG, WEBP=delta variants as the difference to their base (lossless.js);
//              the same for one job file: "webp": true or "delta" in its defaults. Without it the PNGs are only written
//              again smaller, same names, same pixels (SHRINK=0: as Chrome made them)
//      DRY=1   check out, build and serve every page and check what translations need, without a browser
//      ALLOW_SOFTWARE=1  with GPU=1, go on even if Chrome finds no hardware adapter (it stops otherwise)
const fs=require('fs'), path=require('path'), os=require('os'), http=require('http'), crypto=require('crypto'), {spawn,execFileSync}=require('child_process');
const C=require('./chrome.js'), S=require('./slots.js');
const KIT=__dirname, ROOT=path.resolve(KIT,'../../..'), env=process.env;
const CACHE=path.resolve(env.CACHE||path.join(KIT,'cache'));
const STAMP=new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
const OUT=path.resolve(env.OUT||path.join(KIT,'out',STAMP));
const JOBS=Math.max(1,+(env.JOBS||C.defaultJobs()));
const NOW=env.NOW||'2026-12-31T12:00', RUN=env.RUN||'2026-12-29T1250';
const GPU_SLOTS=Math.max(1,+(env.GPU_SLOTS||JOBS)), PRIO=env.PRIO||'5', SHARED=C.GPU && env.SHARED!=='0';
const PAGES=Math.max(2,Math.floor((+env.CPU_SLOTS||os.cpus().length)/3));
const WRAP=(env.WRAP||'').split(/\s+/).filter(Boolean);
const PYTHON=env.PYTHON||'python3';
const DRY=!!env.DRY && env.DRY!=='0';
const SLANGC=path.resolve(env.SLANGC||path.join(CACHE,'slang/bin/slangc'));
const t0=Date.now(), clock=()=>new Date().toISOString().slice(11,19), say=(...a)=>console.log(`[${clock()}]`,...a);
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex');

// ---------- git ----------
const git=(args,opts={})=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],...opts}).trim();
const revParse=(x,repo=ROOT)=>{ try { return git(['-C',repo,'rev-parse','--verify','--quiet',x+'^{commit}']); } catch(_) { return null; } };
const CODE=['+refs/heads/main:refs/remotes/origin/main','+refs/heads/gpu/*:refs/remotes/origin/gpu/*'];
let fetched=false; const named=new Set();
function fetchAll(b='') {
  if (env.FETCH==='0') return;
  const fetch=(what,refs)=>{ try { git(['-C',ROOT,'fetch','-q','--no-tags','origin',...refs],{timeout:600000}); say('git fetch origin '+what); } catch(e) { say(`git fetch of ${what} failed, using the commits that are here:`,(e.stderr||e.message).toString().trim().slice(0,200)); } };
  if (!fetched) { fetched=true; fetch('main gpu/*',CODE); }
  const name=b.replace(/^origin\//,''), other=/^[\w./-]+$/.test(name) && !/^(main$|gpu\/)/.test(name) && !/^[0-9a-f]{7,40}$/i.test(name);
  if (other && !named.has(name)) { named.add(name); fetch(name,[`+refs/heads/${name}:refs/remotes/origin/${name}`]); }
}
function resolve(b) {
  const sha=/^[0-9a-f]{7,40}$/i.test(b), local=/^HEAD([~^]\d*)*$/.test(b);
  if (!sha && !local) fetchAll(b);           // a branch moves: take where it is now
  let r=revParse(b);
  if (!r && !local) { fetchAll(b); r=revParse(b)||revParse('origin/'+b); }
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
  if (!builds.has(key)) builds.set(key,{key,sha,local,tag,names:new Set(),dir:local||path.join(CACHE,'wt',tag),translating:false,translatesLeft:0,guess:null,missed:false,held:[],gate:null,gateDone:false,
    warm:env.WARM||path.join(CACHE,'warm',tag+'-'+C.MODE)});
  const s=builds.get(key); s.names.add(name); return s;
}
const children=new Set();
// Browsers leave the processor to checks, page builds and translations: pictures come by the hundred, and others wait for a check.
// On a Mac nice reaches only part of it: Chrome asks for the highest class for its own threads (priority 47, others have 31). Capping
// them (taskpolicy -c utility) halved the pictures, 37 a minute instead of 66 (2 Jan 2027); so page builds and translations, which
// others wait for, ask for the same class instead (first() in forecast_cache.py).
const behind=ch=>{ try { if (ch.pid) os.setPriority(ch.pid,10); } catch(_) {} return ch; };
function run(cmd,args,opts,logFile,killAfter,wrap=false) {
  // A child in its own process group, so that a timeout also ends its browser. Resolves {code, out, seconds}.
  return new Promise(res=>{
    const start=Date.now(), full=[...(wrap ? WRAP : []),cmd,...args];
    const ch=spawn(full[0],full.slice(1),{...opts,detached:true,stdio:['ignore','pipe','pipe']}); children.add(ch); ch.on('close',()=>children.delete(ch)); if (opts.behind || args.some(a=>/scene\.js$/.test(a)) && !opts.env?.TRACE && !opts.env?.DRAWS) behind(ch);
    let out='', timer=null, killed=false;
    const log=logFile ? fs.createWriteStream(logFile) : null;
    ch.stdout.on('data',d=>{ out+=d; log?.write(d); opts.heard?.(out); });
    ch.stderr.on('data',d=>{ log?.write(d); });
    if (killAfter) timer=setTimeout(()=>{ killed=true; try { process.kill(-ch.pid,'SIGKILL'); } catch(_) {} },killAfter*1000);
    ch.on('error',e=>{ clearTimeout(timer); log?.end(); res({code:-1,out,error:e.message,seconds:(Date.now()-start)/1000}); });
    ch.on('close',code=>{ clearTimeout(timer); log?.end(); res({code,out,killed,seconds:+((Date.now()-start)/1000).toFixed(1)}); });
  });
}
const memo=new Map(), once=(k,f)=>{ if (!memo.has(k)) memo.set(k,f()); return memo.get(k); };
// Several runs on one machine may want the same build: one at a time makes its checkout, its page, its translation.
async function alone(s,work) { const release=await S.take('build-'+s.tag,1,PRIO); try { return await work(); } finally { release(); } }
function checkout(s) {
  return once('co:'+s.key,async()=>s.local ? s.dir : alone(s,()=>{
    const D=require('./checkout.js');
    D.touch(s.dir);                                                 // the farm removes what was not used for a while
    // Left alone when it is as the commit has it: another run may be serving it.
    const clean=()=>{ try { return git(['-C',s.dir,'rev-parse','HEAD'])===s.sha && !git(['-C',s.dir,'status','--porcelain','-uno']); } catch(_) { return false; } };
    if (fs.existsSync(path.join(s.dir,'.git'))) {
      if (!clean()) { git(['-C',s.dir,'checkout','-q','--detach','-f',s.sha]); git(['-C',s.dir,'reset','-q','--hard',s.sha]); }
    } else {
      D.make(ROOT,s.dir,s.sha,[path.dirname(s.dir)]);               // on a Mac a clone of the last one used: 3 MB instead of 90
    }
    return s.dir;
  }));
}
function page(s) {
  return once('page:'+s.key,async()=>{
    await checkout(s);
    await alone(s,()=>built(s));
    // The translation as this commit has it, or as this run has made it (translate with keep), from memory: in the
    // checkout another run may be translating.
    const own=s.local ? null : ['/gpu/shaders.json',()=>s.shaders ??= committed(s)];
    s.server=await serve(path.join(s.dir,'web'),own);
    s.base='http://127.0.0.1:'+s.server.address().port;
    return s.base;
  });
}
const committed=s=>{ try { return execFileSync('git',['-C',s.dir,'show',(s.sha||'HEAD')+':web/gpu/shaders.json'],{maxBuffer:1<<30,stdio:['ignore','pipe','ignore']}); } catch(_) { return null; } };
async function built(s) {
    // Built once per commit, forecast pull, build clock and build script; again only when one of them changes.
    // A folder is built every run: its files may have changed.
    const key=JSON.stringify({sha:s.sha,now:NOW,run:RUN,script:sha256(fs.readFileSync(path.join(KIT,'build_page.py')))});
    const mark=path.join(CACHE,'built',s.tag+'.json');
    if (s.local || !(fs.existsSync(mark) && fs.readFileSync(mark,'utf8')===key && fs.existsSync(path.join(s.dir,'web/index.html')))) {
      fs.mkdirSync(path.dirname(mark),{recursive:true}); fs.rmSync(mark,{force:true});
      say(`build ${s.tag} (${[...s.names].join(', ')}): page`);
      const turn=await S.take('page',PAGES,PRIO);                  // each keeps one core busy
      const r=await run(PYTHON,[path.join(KIT,'build_page.py'),s.dir],{cwd:s.dir,env:{...env,NOW,RUN}},path.join(OUT,'logs','build-'+s.tag+'.log'),900).finally(turn);
      if (r.code!==0) throw new Error(`page build of ${s.tag} failed (exit ${r.code}), see logs/build-${s.tag}.log`);
      s.build_s=r.seconds; if (!s.local) fs.writeFileSync(mark,key);
    }
}
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json',
  '.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm','.bin':'application/octet-stream'};
function serve(root,own) {
  return new Promise((res,rej)=>{
    const s=http.createServer((q,r)=>{
      let p; try { p=decodeURIComponent(new URL(q.url,'http://x').pathname); } catch(_) { r.writeHead(400); return r.end(); }
      if (p.endsWith('/')) p+='index.html';
      const f=path.join(root,path.normalize(p));
      if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
      const body=own && p===own[0] ? own[1]() : null;
      if (body) { r.writeHead(200,{'content-type':'application/json','content-length':body.length,'cache-control':'no-store','access-control-allow-origin':'*'}); return r.end(q.method==='HEAD' ? undefined : body); }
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
// With shared browsers there is one warm cache for all builds: what two of them have in common is there once.
function seedWarm(s) {
  if (SHARED && !env.WARM) s.warm=path.join(CACHE,'warm','shared-'+C.MODE);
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
const KNOBS={at:'AT',zoom:'ZOOM',frames:'FRAMES',step:'STEP',hide:'HIDE',raw:'RAW',full:'FULL',dpr:'DPR',cold:'COLD',trace:'TRACE',draws:'DRAWS',timeout:'TIMEOUT',debug:'DEBUG',film:'FILM'};
function childEnv(j,base,warm) {
  const e={...env,BASE:base,WARM:warm};
  for (const k of Object.values(KNOBS)) delete e[k];
  if (env.TIMEOUT) e.TIMEOUT=env.TIMEOUT;
  for (const [k,v] of Object.entries(KNOBS)) if (j[k]!=null && j[k]!==false && j[k]!=='') e[v]=j[k]===true ? '1' : k==='film' ? JSON.stringify(j[k]) : String(j[k]);
  for (const [k,v] of Object.entries(j.env||{})) e[k]=String(v);
  return e;
}
const lastJson=out=>{ const l=out.split('\n').filter(x=>x.startsWith('{')).pop(); try { return l ? JSON.parse(l) : null; } catch(_) { return null; } };
const exists=f=>fs.existsSync(f);

// A browser that takes several pictures (scene.js --serve), in a slot of the machine. Every picture has a page of its own
// with empty storage; on 1 Jan 2027 the pictures were byte for byte those of a browser of their own.
const SHOT=['at','zoom','frames','step','hide','raw','full','dpr','timeout','debug','film'];
const fits=j=>SHARED && j.type==='render' && !WRAP.length && !j.trace && !j.draws && !j.cold && !Object.keys(j.env||{}).length;
const kind=j=>[+String(j.size).split('x')[0]<800,j.dpr||1].join();
class Browser {
  constructor(release) {
    this.release=release; this.kind=null; this.taken=0; this.buf=''; this.answer=null; this.tail='';
    const e={...env,WARM:env.WARM||path.join(CACHE,'warm','shared-'+C.MODE)}; for (const k of [...Object.values(KNOBS),'BASE']) delete e[k];
    this.child=behind(spawn('node',[path.join(KIT,'scene.js'),'--serve'],{cwd:ROOT,env:e,detached:true,stdio:['pipe','pipe','pipe']}));
    this.child.stdin.on('error',()=>{});
    this.child.stdout.on('data',d=>{ this.buf+=d; for (let n; (n=this.buf.indexOf('\n'))>=0;) { const l=this.buf.slice(0,n); this.buf=this.buf.slice(n+1);
      if (l.startsWith('{')) { try { const a=JSON.parse(l); this.answer?.(a); } catch(_) {} } else this.tail=(this.tail+l+'\n').slice(-4000); } });
    this.child.stderr.on('data',d=>{ this.tail=(this.tail+d).slice(-4000); });
    this.gone=new Promise(r=>{ this.child.on('close',r); this.child.on('error',r); }).then(()=>{ this.ended=true; this.answer?.({built:false,error:'the shared browser ended'}); this.release(); });
  }
  async take(job,limit) {
    let timer; this.taken++;
    const a=await new Promise(res=>{ if (this.ended) return res({built:false,error:'the shared browser ended'}); this.answer=res; timer=setTimeout(()=>res({built:false,killed:true,error:`no picture after ${limit} s`}),limit*1000); this.child.stdin.write(JSON.stringify(job)+'\n'); });
    clearTimeout(timer); this.answer=null;
    if (a.killed) this.kill();
    return a;
  }
  kill() { try { process.kill(-this.child.pid,'SIGKILL'); } catch(_) {} }
  close() { this.child.stdin.end(); setTimeout(()=>{ if (!this.ended) this.kill(); },20000).unref(); return this.gone; }
}
const browsers=new Set();
// Stopped from outside (the farm's time limit, Ctrl-C): no browser and no slot stays behind.
process.on('exit',()=>{ for (const b of browsers) if (!b.ended) b.kill(); for (const c of children) try { process.kill(-c.pid,'SIGKILL'); } catch(_) {} });
for (const x of ['SIGTERM','SIGINT','SIGHUP']) process.on(x,()=>{ say('stopped by '+x); process.exit(143); });
async function render(j,s,b,guess) {
  const base=j.base||env.BASE||await page(s);
  const png=path.join(OUT,j.out), stem=png.replace(/\.png$/,''), raws=[stem+'.raw.webp',stem+'.raw.png'], only=j.raw==='only' || !!j.film && !j.raw, log=path.join(OUT,'logs',j.name.replace(/\//g,'_')+'.log'); fs.mkdirSync(path.dirname(png),{recursive:true});
  if (j.film?.frames && !j.timeout && !env.TIMEOUT && C.GPU) j.timeout=C.DEFAULTS.timeout+j.film.frames;      // a film of 600 frames took 50 s, and over 180 s beside eight others
  const limit=(+(j.timeout||env.TIMEOUT)||C.DEFAULTS.timeout)+(C.GPU ? 90 : 180), warnings=[];
  // Nothing of an earlier try stays: with raw:"only" the PNG is only written when the scene gave up, and one of a guess that lacked
  // a shader lay beside the good picture that was taken after it (2 Jan 2027).
  let scene=null, r=null; const clear=()=>{ for (const f of [png,...raws]) fs.rmSync(f,{force:true}); }; clear();
  if (b) {
    const start=Date.now(), shot=Object.fromEntries(SHOT.filter(k=>j[k]!=null && j[k]!==false && j[k]!=='').map(k=>[k,j[k]===true ? 1 : j[k]]));
    if (env.TIMEOUT && !j.timeout) shot.timeout=+env.TIMEOUT;
    scene=await b.take({id:j.i,out:png,route:j.route,size:j.size,when:j.clock,base,...shot,...guess ? {asked:1} : {}},limit);
    fs.writeFileSync(log,JSON.stringify(scene)+'\n'+b.tail);
    r={seconds:+((Date.now()-start)/1000).toFixed(1),code:scene.built ? 0 : 3,killed:!!scene.killed};
    // Anything wrong in a shared browser: once more in one of its own, which has the last word. A page that gave up on its 3D view would do so again.
    if (!guess && !scene.built && !/^GAVE UP (?!the page crashed)|^PATCH/.test(scene.errors?.[0]||'') || !guess && scene.built && (scene.steady===false || scene.flat)) {
      warnings.push(`taken again in a browser of its own: ${(scene.error||scene.errors?.[0]||'not steady').slice(0,160)}`); scene=null; clear(); }
  }
  if (!scene) {
    const warm=env.WARM||path.join(CACHE,'warm',SHARED ? 'shared-'+C.MODE : s ? s.tag+'-'+C.MODE : 'base-'+C.MODE);
    r=await run('node',[path.join(KIT,'scene.js'),png,j.route,j.size,j.clock],{cwd:ROOT,env:childEnv(j,base,warm)},log,limit,true);
    scene=lastJson(r.out)||{};
  }
  const film=j.film && exists(stem+'.film') ? fs.readdirSync(stem+'.film').filter(f=>/\.(png|webp)$/.test(f)).sort().map(f=>path.join(stem+'.film',f)) : [];
  const raw=raws.find(exists)||raws[1], files=[png,raw,...film].filter(exists).map(f=>path.relative(OUT,f));
  if (C.GPU && scene.software===true) warnings.push('GPU=1 but the page got a software adapter: check GPU_ARGS / --probe');
  if (/^the fallback/.test(scene.font||'')) warnings.push('without the web font: '+scene.font);
  if (r.killed) warnings.push(`killed after ${limit} s`);
  // Nothing but one colour is no picture, and what the page said about it stands beside it.
  const said=(scene.errors||[]).filter(l=>/^(PAGEERROR|error@)/.test(l)); if (said.length) warnings.push(`the page reported ${said.length} kind${said.length>1 ? 's' : ''} of error, the first: ${said[0].slice(0,200)}`);
  const error=scene.flat ? `the whole picture is one colour, ${scene.flat}`+(said[0] ? '; '+said[0].slice(0,300) : '') : scene.nowgsl?.length ? `No WGSL: ${scene.nowgsl.length} message(s), the first: ${scene.nowgsl[0].split('\n')[0].slice(0,120)}; translate this build (type "translate")` : undefined;
  return {error,ok:!error && !!scene.built && files.includes(path.relative(OUT,only ? raw : png)),seconds:r.seconds,exit:r.code,files,warnings,scene};
}
// translate.py first: the same wgsl.py, without its fixed waits. If it can not collect the shaders, the branch's own
// wgsl.py runs as before 1 Jan 2027, and the result says so. TRANSLATIONS quick ones at once on the machine (default 6); what
// keeps all cores busy, the walks and slangc, takes turns in translate.py.
//
// The guess. A commit that changed the JavaScript of the scene needs a walk through all beaches, 20 s. Its programs are nearly always
// known after 3 s (guess() in collect.py), so its pictures begin with those. A page finds a program by a key over the whole text of its
// shaders, so a guess can lack one, never give a wrong one. Each such picture writes down which programs it asked for and waits for the
// translation (s.held): it counts when every one is in the finished shaders.json, and is taken again when one is not. One that lacks a program is taken again with the next guess.
const QUICK=Math.max(1,+(env.TRANSLATIONS||6)), quick=new Set(); let pump=()=>{};
const walksQuick=j=>j.walk!=='old' && env.TRANSLATE!=='old';
async function wgsl(j,s,dir,three,restore) {
  const logs=path.join(OUT,'logs',j.name.replace(/\//g,'_')), own=()=>run(PYTHON,['research/lab/gpu/wgsl.py',three,SLANGC],{cwd:dir,env},logs+(walksQuick(j) ? '-old' : '')+'.log',+(j.timeout||3600),true);
  if (!walksQuick(j)) return {...await own(),walk:'old'};
  const turn=await S.take('translate',QUICK,PRIO);
  const rough=logs+'-guess.json', wanted=j.keep && !s.local && s.pictures && env.GUESS!=='0';
  let guesses=0; const heard=out=>{ const n=(out.match(/^ROUGH \d+\n/gm)||[]).length; if (n===guesses) return; guesses=n;
    try { const b=fs.readFileSync(rough), f=JSON.parse(b); if (!f.programs || !f.parts) return; s.guess=s.shaders=b; s.missed=false; say(`${j.name}: pictures go on with a guess of ${Object.keys(f.programs).length} programs, each is checked against the translation`); pump(); } catch(e) { say(`${j.name}: no guess: ${e.message}`); } };
  const r=await run(PYTHON,[path.join(KIT,'translate.py'),dir,three,SLANGC],{cwd:dir,env:wanted ? {...env,ROUGH:rough} : env,...wanted ? {heard} : {}},logs+'.log',600,true).finally(()=>{ turn(); fs.rmSync(rough,{force:true}); });
  quick.delete(j);
  if (r.code===0 || r.code===4) return {...r,walk:'quick'};
  const why=r.code===5 ? 'this branch has a walk of its own in wgsl.py' : `translate.py ${r.killed ? 'took over 600 s' : 'failed (exit '+r.code+')'}, see its log`;
  say(`${j.name}: ${why}; now the branch's own wgsl.py`); restore(true); pump();
  const o=await own(); return {...o,seconds:+(r.seconds+o.seconds).toFixed(1),walk:'old',why};
}
async function translate(j,s) {
  const three=C.threePath();
  if (!three) throw new Error('translate needs three.module.min.js r160: env THREE or cache/three.module.min.js (README)');
  if (!exists(SLANGC)) throw new Error('translate needs slangc 2026.24.2: env SLANGC or cache/slang/bin/slangc (README)');
  const dir=await checkout(s);
  if (j.keep && !s.local && s.pictures) await page(s).catch(()=>{});      // pictures that begin with the guess need it, and both take the checkout for themselves
  return s.local ? translateIn(j,s,dir,three) : alone(s,()=>translateIn(j,s,dir,three));
}
async function translateIn(j,s,dir,three) {
  const file=path.join(dir,'web/gpu/shaders.json'), before=s.local ? exists(file) ? fs.readFileSync(file) : null : committed(s);
  if (!s.local && before) fs.writeFileSync(file,before);           // whatever a run that was stopped left there
  // keep: in a folder of somebody's the file stays; of a cached checkout only this run's server gives out the new one.
  const restore=always=>{ if (always || !j.keep || !s.local) before ? fs.writeFileSync(file,before) : fs.rmSync(file,{force:true}); };
  const r=await wgsl(j,s,dir,three,restore);
  const was=committed(s);
  if (r.code!==0) { restore();
    return {ok:false,seconds:r.seconds,exit:r.code,walk:r.walk,warnings:['wgsl.py failed, see the log',r.why].filter(Boolean),tail:r.out.trim().split('\n').slice(-5)}; }
  const made=fs.readFileSync(file), json=JSON.parse(made), old=was ? JSON.parse(was) : {};
  // By key: all of the file but "source", and since 2 Jan 2027 what stands under "programs", with the code in shared "parts".
  const programs=f=>f.programs && f.parts ? f.programs : Object.fromEntries(Object.entries(f).filter(([k])=>k!=='source'));
  const now=programs(json), then=programs(old), keys=Object.keys(now), had=Object.keys(then);
  const dest=path.join(OUT,j.out); fs.mkdirSync(path.dirname(dest),{recursive:true}); fs.copyFileSync(file,dest);
  restore(); if (j.keep) s.shaders=made;
  const same=was ? sha256(made)===sha256(was) : false;
  return {ok:true,seconds:r.seconds,exit:r.code,walk:r.walk,files:[j.out],sha256:sha256(made),committed_sha256:was ? sha256(was) : null,same_as_commit:same,
    source:json.source,committed_source:old.source||null,programs:keys.length,added:keys.filter(k=>!(k in then)).length,removed:had.filter(k=>!(k in now)).length,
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

// What is made of the pictures once they are all there. A failure here is said, and never fails the run.
async function after() {
  try { await numbers(); } finally { thin(); }
}
// Of a film every tenth frame stays ("keep": true: all), also of one that failed or was not measured: 600 frames are 1.2 GB,
// and what goes up stays on the branch of pictures for good.
function thin() {
  let n=0; for (const r of results.jobs) if (r.type==='render' && r.film) {
    const dir=path.join(OUT,r.out.replace(/\.png$/,'')+'.film'); for (const f of ['sums.json','sums.f32']) fs.rmSync(path.join(dir,f),{force:true}); if (r.film.keep) continue;
    const drop=exists(dir) ? fs.readdirSync(dir).filter(f=>/\.(png|webp)$/.test(f) && !/^\d*0\.(png|webp)$/.test(f)) : [];
    for (const f of drop) { fs.rmSync(path.join(dir,f),{force:true}); n++; }
    r.files=(r.files||[]).filter(f=>exists(path.join(OUT,f)));
  }
  if (n) say(`films: every tenth frame kept, ${n} removed`);
}
// What comes after the pictures (numbers, sheets, packing) shares the machine: AFTER_SLOTS of these steps at once over all runs,
// WORKERS threads each; packing behind everything else, numbers and sheets not: somebody waits for them. On 2 Jan 2027 three runs at once took 8 cores each and the load was 200.
const AFTER_SLOTS=Math.max(1,+(env.AFTER_SLOTS||2)), AFTER={...env,WORKERS:env.WORKERS||String(Math.max(1,Math.min(4,Math.floor(os.cpus().length/AFTER_SLOTS))))};
async function afterwards(name,args,log,limit,behind=true) {
  const release=await S.take('after',AFTER_SLOTS,PRIO);
  try { return await run('node',[path.join(KIT,name),...args],{cwd:ROOT,env:AFTER,behind},path.join(OUT,'logs',log),limit); } finally { release(); }
}
async function numbers() {
  const made=results.jobs.filter(r=>r.type==='render' && r.ok); if (!made.length || DRY || env.METRICS==='0') return;
  const step=async(name,...args)=>{ const r=await afterwards(name,args,name.replace('.js','.log'),limit,false);
    say(`${name}: ${r.code===0 ? r.out.trim().split('\n').pop() : 'FAILED, see logs/'+name.replace('.js','.log')}`); results.after[name]={ok:r.code===0,seconds:r.seconds}; return r.code===0; };
  // 4800 frames of 780x1288 took 163 s on the busy Mac (1 Jan 2027); until then every run had 300.
  const limit=300+Math.ceil(made.reduce((a,r)=>a+(r.film?.frames||0),0)/4); results.after={};
  await step('metrics.js',OUT,'--quiet'); await step('sheet.js',OUT);
}

// The answer of the last probe on this machine, if it found a card within the last half hour with the same Chrome and flags: it costs a
// browser, 1 to 5 s before every run. A run that then loses a job asks again at its end, and the next one does too.
const PROBED=path.join(CACHE,'probe.json'), now=()=>JSON.stringify([C.launchOptions(),C.args(),fs.statSync(KIT+'/chrome.js').mtimeMs]); let trusted=false;
async function card() {
  try { const k=JSON.parse(fs.readFileSync(PROBED,'utf8')); if (k.for===now() && Date.now()-k.at<18e5 && k.pr.software===false) { trusted=true; return k.pr; } } catch(_) {}
  const pr=await C.probe(); try { if (pr.software===false) { fs.writeFileSync(PROBED+'.'+process.pid,JSON.stringify({for:now(),at:Date.now(),pr})); fs.renameSync(PROBED+'.'+process.pid,PROBED); } } catch(_) {} return pr;
}
const NO_CARD='GPU=1, but WebGPU has no hardware adapter here (see --probe; GPU_ARGS, CHROME). ALLOW_SOFTWARE=1 runs anyway.';

// ---------- results ----------
const results={kit:'research/lab/render',started:new Date(t0).toISOString(),finished:null,
  machine:{platform:process.platform,arch:process.arch,os:os.release(),cpus:os.cpus().length,cpu:os.cpus()[0]?.model,memory_gb:Math.round(os.totalmem()/2**30),node:process.version,gpus:C.gpuCount()},
  settings:{mode:C.MODE,jobs:JOBS,gpu_slots:GPU_SLOTS,shared_browsers:SHARED,now:NOW,run:RUN,timeout:+env.TIMEOUT||C.DEFAULTS.timeout,chrome:env.CHROME||'playwright chromium',args:C.args(),three:C.threePath() ? 'local' : 'cdn',kit_commit:revParse('HEAD')},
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
  const jobs=load(arg), asked=JSON.parse(fs.readFileSync(arg,'utf8')), pack=asked.webp??asked.defaults?.webp??env.WEBP;
  const PACK=pack===true || pack==='1' ? 'whole' : pack && pack!=='0' ? String(pack) : null;
  if (PACK && !['whole','delta'].includes(PACK)) throw new Error('webp: true or "delta"');
  env.PACK=PACK||'';                                               // film.js writes a film's frames in the right form at once
  fs.mkdirSync(path.join(OUT,'logs'),{recursive:true});
  fs.copyFileSync(arg,path.join(OUT,'jobs.json'));
  if (!C.threePath()) say('no local three.module.min.js (env THREE or cache/three.module.min.js): the pages load it from jsdelivr');
  for (const j of jobs) if (j.type!=='probe' && (j.build || j.dir) && !j.base) {
    let s;
    if (j.dir) { const d=path.resolve(j.dir); if (!exists(path.join(d,'surf.py'))) throw new Error('dir is not a checkout of the repository: '+d);
      j.sha=revParse('HEAD',d); s=buildState(j.sha,d,d); }
    else { j.sha=resolve(String(j.build)); s=buildState(j.sha,String(j.build)); }
    j.key=s.key;
    if (j.type==='translate') s.translatesLeft++; else if (j.type==='render') s.pictures=true;
  }
  for (const s of builds.values()) s.warmState=seedWarm(s);
  say(`${jobs.length} job(s), ${builds.size} build(s), ${JOBS} at once, ${C.MODE}${DRY ? ', DRY: builds and servers only' : ''}; results in ${OUT}`);
  // With GPU=1, make sure Chrome finds the card before a picture that would take minutes on the software fallback.
  if (C.GPU && !DRY && jobs.some(j=>j.type==='render' || j.type==='lab')) {
    const pr=await card(); results.settings.probe={chrome:pr.chrome,adapter:pr.adapter||null,software:pr.software};
    say('adapter:',JSON.stringify(pr.adapter||null));
    if (pr.software!==false && !env.ALLOW_SOFTWARE) { save(); say(NO_CARD); process.exit(2); }
  }
  save();
  // Translations go beside the pictures and take no slot of theirs. Pictures run in JOBS lanes; a lane keeps its browser
  // from one picture to the next, prefers the kind of page it has open, and gives its slot away when a more urgent run
  // on this machine waits for one. Pictures whose times are wanted (trace, draws, exclusive) come last, each alone.
  const queue=jobs.slice(), alone=j=>!!(j.trace || j.draws || j.exclusive), renders=j=>j.type!=='translate';
  let done=0, active=0, still=0, wake=()=>{}, change=new Promise(r=>wake=r);
  const changed=()=>{ const w=wake; change=new Promise(r=>wake=r); w(); };
  const eligible=j=>{
    const s=j.key && builds.get(j.key);
    if (j.type==='translate') return !s.translating && !(quick.size>=QUICK && walksQuick(j));
    if (still || alone(j) && active) return false;
    if (!s) return true;
    if (s.translatesLeft>0 && !(s.guess && !s.missed && j.type==='render' && fits(j) && !alone(j))) return false;      // its pictures are of the translated build
    if (j.type==='render' && !C.GPU && s.warmState==='cold' && !s.gateDone) return !s.gate;   // a cold build: first picture alone
    return true;
  };
  const exec=async(j,b)=>{
    const s=j.key && builds.get(j.key), start=Date.now(), guess=j.type==='render' && b && s?.translatesLeft>0 ? s.guess : null; let r;
    if (guess) guessing++;
    say(`start ${j.name} (${j.type}${s ? ' '+s.tag : ''})`);
    try { r=DRY ? await dry(j,s) : j.type==='translate' ? await translate(j,s) : j.type==='lab' ? await lab(j,s) : j.type==='probe' ? {ok:true,probe:await C.probe()} : await render(j,s,b,guess); }
    catch(e) { r={ok:false,error:e.message.slice(0,500)}; }
    const wall=(Date.now()-start)/1000;
    if (guess) {
      const asked=r.scene?.asked||[]; delete r.scene?.asked; r.guess=true;
      if (!r.ok || r.scene.steady===false || r.scene.nowgsl?.length || !asked.length) {
        guessing--; if (guess===s.guess) s.missed=true;            // the next ones would lack it too: they wait for a better guess or the translation
        say(`not yet: ${j.name} ${r.scene?.nowgsl?.length ? 'lacks a shader of the guess' : r.error||'failed'}, taken again`); queue.unshift(j); return changed();
      }
      s.held.push({j,asked,count:()=>record(j,r,start,wall)}); say(`taken ${j.name} ${r.seconds}s, counts when the translation has its ${asked.length} programs`); return settle(s);
    }
    record(j,r,start,wall);
  };
  // After the translation: a picture counts, or goes back into the queue. Also when it failed: then the committed shaders are the ones.
  let guessing=0;
  const settle=s=>{
    if (s.translatesLeft>0 || !s.held.length) return;
    let known=new Set(); try { known=new Set(Object.keys(JSON.parse(s.shaders ??= committed(s)).programs||{})); } catch(_) {}
    const held=s.held.splice(0), again=held.filter(h=>!h.asked.every(k=>known.has(k))); guessing-=held.length;
    for (const h of held) if (again.includes(h)) queue.unshift(h.j); else h.count();
    say(`${s.tag}: ${held.length-again.length} pictures of the guess count${again.length ? ', taken again: '+again.map(h=>h.j.name).join(', ').slice(0,200) : ''}`); changed();
  };
  const record=(j,r,start,wall)=>{
    const {i,name,type,build,dir,sha,route,size,clock,at,zoom,frames,step,hide,raw,film,out}=j;
    results.jobs.push({i,name,type,build,dir,sha,route,size,clock,at,zoom,frames,step,hide,raw,film,out,...r,wall_s:+wall.toFixed(1),waited_s:+((start-t0)/1000).toFixed(1)});
    done++;
    say(`${r.ok ? 'done' : 'FAILED'} ${j.name} ${r.seconds ?? ''}s (${done}/${jobs.length})${r.error ? ': '+r.error : ''}${r.warnings?.length ? ' ['+r.warnings.join('; ')+']' : ''}`);
    save();
  };
  // Pages are made ahead, and a lane takes a picture whose page is there before one that would have to wait for it.
  const there=j=>{ const s=j.key && builds.get(j.key); return !s || !!s.base || DRY || j.type==='probe'; };
  if (!DRY) for (const s of builds.values()) if (jobs.some(j=>j.key===s.key && !['translate','probe'].includes(j.type))) page(s).then(()=>changed(),()=>{ changed(); });
  const take=(test,prefer)=>{
    const can=queue.filter(j=>test(j) && eligible(j)), now=can.filter(j=>!alone(j) && there(j)), j=now.find(j=>prefer?.(j)) || now[0] || can.find(j=>!alone(j)) || can[0];
    if (j) queue.splice(queue.indexOf(j),1); return j;
  };
  const lane=async()=>{
    let b=null; const close=()=>{ if (b) b.close(); b=null; };
    for (;;) {
      const j=take(renders,b && (j=>fits(j) && kind(j)===b.kind));
      if (!j) { if (!queue.some(renders) && !guessing) break; close(); await change; continue; }
      const s=j.key && builds.get(j.key); active++; if (alone(j)) still++;
      if (!there(j)) { close(); await page(s).catch(()=>{}); }      // no slot and no browser while the page is made; exec() reports a failure
      if (j.type==='render' && !C.GPU && s?.warmState==='cold' && !s.gateDone && !s.gate) s.gate=j;
      try {
        if (DRY || j.type==='probe') await exec(j);
        else if (fits(j)) {
          if (b && (b.ended || S.wanted('gpu',PRIO))) close();
          if (!b) { b=new Browser(await S.take('gpu',GPU_SLOTS,PRIO)); browsers.add(b); }
          b.kind=kind(j); await exec(j,b);
        } else { close(); const release=await S.take('gpu',GPU_SLOTS,PRIO); try { await exec(j); } finally { release(); } }
      } finally { active--; if (alone(j)) still--; if (s && s.gate===j) { s.gate=null; s.gateDone=true; } changed(); }
    }
    close();
  };
  const translations=async()=>{
    const open=new Set();
    for (;;) {
      const j=take(j=>j.type==='translate');
      if (!j) { if (!queue.some(j=>j.type==='translate')) break; await change; continue; }
      const s=builds.get(j.key); s.translating=true; if (walksQuick(j)) quick.add(j);
      const p=exec(j).finally(()=>{ quick.delete(j); s.translating=false; if (!--s.translatesLeft) { if (s.guess && s.shaders===s.guess) s.shaders=null; settle(s); } open.delete(p); changed(); }); open.add(p);
    }
    await Promise.all(open);
  };
  pump=changed;
  await Promise.all([translations(),...Array.from({length:Math.min(JOBS,Math.max(1,jobs.filter(renders).length))},lane)]);
  await Promise.all([...browsers].map(b=>b.gone));                 // their warm cache goes back first
  save(); await after();
  results.finished=new Date().toISOString(); save();
  const made=e=>results.jobs.some(r=>(r.files||[]).some(f=>e.test(f)) || r.type==='lab');
  // pack is for what the page could not pack itself (webp.js), and for --delta. It renames the raw pictures in results.json; png writes what stays PNG again, smaller, under the same name.
  if (!DRY && results.jobs.some(r=>r.type==='render' && r.ok)) for (const [what,...more] of [PACK && made(/\.raw\.png$|\.film\/.*\.png$/) && ['pack',...PACK==='delta' ? ['--delta'] : []],env.SHRINK!=='0' && made(/\.png$/) && ['png']].filter(Boolean)) {
    const r=await afterwards('lossless.js',[what,OUT,...more],`lossless-${what}.log`,1200), said=r.out.trim().split('\n')[0];
    if (r.code!==0 || !/^0 pictures/.test(said)) say(`lossless.js: ${r.code===0 ? said : 'FAILED, the PNGs stay, see logs/lossless-'+what+'.log'}`); }
  for (const s of builds.values()) s.server?.close();
  const swept=DRY ? [] : C.sweep(CACHE); if (swept.length) say(`cleaned: ${swept.length} old profiles and warm caches`);
  const bad=results.jobs.filter(r=>!r.ok);
  if (trusted && (bad.length || results.jobs.some(r=>r.scene?.software===true))) { fs.rmSync(PROBED,{force:true}); const pr=await C.probe(); if (pr.software!==false && !env.ALLOW_SOFTWARE) { say(NO_CARD); process.exit(2); } }
  say(`${results.jobs.length-bad.length} of ${results.jobs.length} ok in ${((Date.now()-t0)/1000).toFixed(0)} s: ${path.join(OUT,'results.json')}`);
  process.exit(bad.length ? 1 : 0);
}
main().catch(e=>{ console.error('run.js:',e.message); process.exit(2); });
