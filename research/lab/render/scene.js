// One picture of the 3D scene of a served page.
//
//   node research/lab/render/scene.js <out.png> [route=arrifana] [WxH=1440x900] [clock=2026-12-31T11:00 Lisbon]
//
// route is what follows #/ in the page's address, e.g. amado?h=16. Usually run.js calls this; it can also run alone.
//   env  BASE    the page server (default http://127.0.0.1:8766)
//        GPU=1   the real graphics card instead of SwiftShader; CHROME which browser (see chrome.js)
//        WARM    the warm shader cache to start from and to update (default cache/warm/default-<mode>); COLD=1 without it
//        THREE   three.module.min.js r160, for the pages that ask for it (chrome.js threePath: each page gets the version it asks for)
//        FRAMES  frames drawn after the scene opens before the picture (default 0: the first picture the page fades in)
//        STEP    ms the page sees between drawn frames (default 16.7, a 60 Hz screen)
//        AT      seconds from the break of the set's biggest wave (patches.js): opens there with the scene clock frozen
//        ZOOM    x,y,dblclicks,wheels: close in on that point of the canvas as a person would, as the scene opens
//        HIDE    parts not drawn: sky,land,sea,lip,heap,spray,riders,people (patches.js)
//        RAW=1   also <out>.raw.png (the canvas pixels alone; PACK=whole: <out>.raw.webp, webp.js); RAW=only nothing but that one, no picture of the page
//        FILM    {"frames":60,"step":33}: also <out>.film/000.png ... , a run of frames after the picture (see 6 below)
//        FULL=1  the whole page, DPR (default 1)
//        FONT=net  the web font from the network, as until 1 Jan 2027 (font.js)
//        STEADY=0  the clock of the computer, as until 1 Jan 2027 (see 5 below)
//        TIMEOUT seconds for the picture (default 870 on SwiftShader, 180 on a card), TRACE=1 per-pass GPU times,
//        DRAWS=1 per-draw GPU times inside the big passes (draws.js), DEBUG=1 more errors in the JSON
// Prints one JSON line: out, route, size, when, mode, built, warm, build_s (until the picture), frame_ms (GPU ms of the main
// picture's passes in the frame that was taken), total_s, adapter, chrome, nowgsl (every "No WGSL" message), lipat, errors.
//
// How it works (render/README.md of 30 Dec 2026):
// 1. The WebGPU canvas never presents. getCurrentTexture() returns an offscreen texture that is read back with mapAsync
//    and painted as the canvas's CSS background for the element screenshot: the same pixels, the page's overlays on top.
// 2. requestAnimationFrame waits until the graphics card has finished the last frame, as a swap chain would; the page
//    sees STEP ms between frames that drew, on any machine. So it animates, sizes its pixels and blends its TAA the same
//    way on SwiftShader and on a fast card: only how long it takes differs.
// 3. Dawn's shader and pipeline caches are copied from WARM into a fresh profile, and written back after a run.
// 4. The picture is the frame with which the scene opens (or FRAMES later); then animation stops.
// 5. STEADY (on unless STEADY=0, TRACE or DRAWS): the picture does not depend on how busy the computer is. Until 1 Jan 2027
//    performance.now() and Date were real: the page judged the card's speed by them, opened after six seconds with what was
//    there, and drew textures and shaders from whichever frame they had arrived by. Now the page's clocks stand on the
//    time of its drawn frames, and no frame is drawn while a file, a picture, a pipeline or a read-back is on its way.
//    (The two cameras one view came out with had another cause: the web font, font.js.)
//    What is left: about one picture in ten differs in 4 to 54 pixels, most by one or two levels (one surfer's outline).
// 6. FILM: the picture is taken as always and is frame 0, and from there the page sees film.step ms between drawn frames and
//    every one is kept. With AT the wave clock stands still until frame 0 and then runs. At the end the clock stops and two more
//    frames are drawn, no-surf.png without lip, white water and spray, no-water.png also without the sea: metrics.js finds the
//    wave pixels with them. Something that arrives late (the sharp photo of the land, about 1.6 s after the opening) comes with
//    a cut: the page would hold the last picture over the scene and fade it for half a second. "cuts" in the JSON are those frames.
//    All frames come from one open page, so frame k carries what a page carries along: the foam, the
//    picture before it (TAA on a computer), the exposure, k steps of them. It is not the picture that FRAMES=k or a later AT
//    would give. Compare film with film of the same view, AT, FRAMES, STEP and film; only frame 0 is comparable with pictures.
//    Without RAW a film writes <out>.raw.png alone, as RAW=only.
//
// node scene.js --serve keeps the browser open for several pictures: one JSON job per line on stdin ({id, out, route, size,
// when, base, at, zoom, frames, ...}), one JSON line per picture on stdout. Every picture gets a fresh page with empty
// storage. run.js uses it, and takes a picture again in a browser of its own when anything goes wrong in one that is shared.
const fs=require('fs');const path=require('path');
const C=require('./chrome.js'), P=require('./patches.js'), F=require('./font.js'), {chromium}=C.playwright();
const env=process.env, SERVE=process.argv[2]==='--serve', on=x=>!!x && x!=='0';
// What one picture needs. Undefined means the default.
function job(o) {
  const [w,h]=String(o.size||'1440x900').split('x').map(Number), at=o.at!=null && o.at!=='' ? +o.at : null, hide=o.hide||'';
  const bad=hide.split(',').filter(x=>x && !P.PARTS.includes(x)); if (bad.length) throw new Error('HIDE: unknown part '+bad.join(',')+'; parts: '+P.PARTS.join(','));
  if (!o.out || !w || !h) throw new Error('needs out and size WxH');
  const film=typeof o.film==='string' && o.film ? JSON.parse(o.film) : o.film||null;
  if (film && !(Number.isInteger(film.frames) && film.frames>=3 && film.frames<=600 && film.step>0)) throw new Error('film: {"frames": 3 to 600, "step": ms}');
  return {...o,w,h,at,hide,film,raw:o.raw||(film ? 'only' : o.raw),route:o.route||'arrifana',when:o.when||'2026-12-31T11:00',base:o.base||'http://127.0.0.1:8766',frames:+(o.frames||0),step:+o.step||1000/60,
    dpr:+(o.dpr||1),timeout:1000*(+o.timeout||C.DEFAULTS.timeout),zoom:o.zoom ? String(o.zoom).split(',').map(Number) : null,steady:!on(o.trace) && !on(o.draws) && o.steady!==false && o.steady!=='0'};
}

// The lines of a page's log that go into results.json: what ended the picture, then errors, then warnings. Lines that differ only in
// their numbers stand there once, or six harmless ones hide the error behind them (2 Jan 2027, WebGPU had refused the sea's pipelines).
function listed(log) {
  const rank=l=>/^(PAGEERROR|error@)/.test(l) ? 1 : /^(warning|log|info|debug)@/.test(l) ? 2 : 0, same=new Map();
  for (const l of log) { const k=l.replace(/\d+/g,'#'), s=same.get(k); if (s) s.n++; else same.set(k,{l,n:1}); }
  return [...same.values()].sort((a,b)=>rank(a.l)-rank(b.l)).map(({l,n})=>n>1 ? `${l} (${n} like this)` : l);
}
async function picture(ctx,o,warm) {
 const t0=Date.now(), T=()=>((Date.now()-t0)/1000).toFixed(0)+'s', {out,w,h,at,hide}=o;
 fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true});
 const p=await ctx.newPage(); await p.setViewportSize({width:w,height:h});
 const log=[], nowgsl=[];let lipat=null, patchError=null;
 // Shaders that are only a guess so far (run.js): every program the page asks for, found or not, is written down.
 if (o.asked) await p.addInitScript(()=>{ const json=Response.prototype.json; window.__asked=new Set();
   Response.prototype.json=async function() { const r=await json.call(this); if (/\/shaders\.json/.test(this.url) && r?.programs) r.programs=new Proxy(r.programs,{get(t,k) { if (typeof k==='string') window.__asked.add(k); return t[k]; }}); return r; }; });
 // A page that gave up on its 3D view (a build that does not parse, a shader that fails) never takes a picture:
 // stop at once instead of waiting the whole timeout.
 let gaveUp=null, onGiveUp; const givenUp=new Promise(r=>onGiveUp=r);
 p.on('console',m=>{const t=m.text();
   if(/^3D view:/.test(t)&&!gaveUp){gaveUp=t.slice(0,300);onGiveUp();}
   if(/^LIPAT/.test(t)){console.log(T(),t);try{lipat=JSON.parse(t.slice(6))}catch(_){} return;}
   if(/No WGSL/.test(t))nowgsl.push(t.slice(0,300));
   if((on(o.trace)&&/^TRACE/.test(t))||(on(o.draws)&&/^TRACE DRAW/.test(t)))console.log(T(),t.slice(0,600));
   if(['error','warning'].includes(m.type())||/LOST|STEP/.test(t))log.push(m.type()+'@'+T()+': '+t.slice(0,200))});
 // A page that threw may have lost its drawing loop for good (cinema.js, 1 Jan 2027: films of 420 s that stood still after 7 frames,
 // twice each). If its clock then stands for STILL seconds, it has given up. On a card only: on SwiftShader one frame takes minutes.
 let threw=null, stood=null;
 const STILL=12, looks=C.GPU && o.steady ? setInterval(async()=>{ if (!threw || gaveUp) return;
   const now=await p.evaluate(()=>window.__taken!==undefined ? 'taken' : window.__clock?.now).catch(()=>null);
   if (now==='taken' || now==null) return; if (!stood || stood.now!==now) { stood={now,at:Date.now()}; return; }
   if (Date.now()-stood.at>STILL*1000 && !gaveUp) { gaveUp=`the page stopped drawing after an error: ${threw}`; onGiveUp(); } },2000) : null;
 p.on('pageerror',e=>{threw=threw||String(e.stack||e.message).split('\n').slice(0,3).map(x=>x.trim()).join(' ').slice(0,260);log.push('PAGEERROR@'+T()+' '+e.message); if(/No WGSL/.test(e.message))nowgsl.push(e.message.slice(0,300));});
 let crashed=false; p.on('crash',()=>{crashed=true;gaveUp='the page crashed';onGiveUp();});
 const from=await C.three(p);
 await p.route(/windy\.com|youtube|beachcam/,r=>r.fulfill({contentType:'text/html',body:'<body style="background:#33566b"></body>'}));
 const font=await F.use(p,o.base);
 // A film needs the same two hooks for its last two frames. A build without them gives a film without those.
 let masks=!!o.film, patched=!(o.at!=null || o.hide || o.film);
 if (o.film) { await p.addInitScript('window.__hideParts='+P.HIDE_IN_PAGE);
   const dir=out.replace(/\.png$/,'')+'.film';
   await require('./film.js').into(p,dir,o.film); }
 if (at!=null || hide || o.film) {
   if (at!=null) await p.addInitScript(v=>{window.__lipAt=v},at);
   // The scene's code is part of index.html, or since 2 Jan 2027 a file of its own.
   await p.route(/\/(index\.html|ocean\.js)(\?|$)/,async r=>{const res=await r.fetch(), script=/\/ocean\.js/.test(r.request().url()); let body=await res.text();
     if (!body.includes('function oceanScene(')) return r.fulfill({response:res,body});
     patched=true;
     // A hook that is gone would give a picture of another moment: stop at once instead.
     try { if (at!=null) body=P.lipAt(body); if (hide) body=P.hide(body);
       if (o.film) try { let b=body; if (at==null) b=P.lipAt(b); if (!hide) b=P.hide(b); body=b; } catch(e) { masks=false; log.push('FILM without wave pixels: '+e.message); }
       const note=`window.__masks=${masks}`;
       if (o.film) body=script ? body+`\n;${note};` : body.replace(/<head[^>]*>/,m=>m+`<script>${note}</script>`); } catch(e) { patchError=e.message;
         body=script ? "window.__taken=null; throw new Error('patch failed');" : '<!doctype html><title>patch failed</title><script>window.__taken=null</script>'; }
     r.fulfill({response:res,body});});
   if (hide) await p.addInitScript(P.HIDE_IN_PAGE,hide);
 }
 // Every picture starts with empty storage, also in a browser that took others before.
 await p.addInitScript(()=>{ try { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('surf-profile',JSON.stringify({level:'advanced'})); } catch(_) {} });
 // The page's clock: Lisbon time (WET in winter, WEST from April to October).
 const {when}=o, target=new Date(when+':00'+(when.slice(5,7)>'03'&&when.slice(5,7)<'11'?'+01:00':'+00:00')).getTime();
 const pack=on(o.raw) && env.PACK==='whole'; if (pack) await p.addInitScript(require('./webp.js').PAGE);
 await p.addInitScript(o=>{window.__opt=o},{pack,only:o.raw==='only',film:o.film,hide,frames:o.frames,step:o.step,trace:on(o.trace),zoom:o.zoom,steady:o.steady,target,patience:C.GPU ? 60000 : 600000});
 await p.addInitScript(CLOCK);
 await p.addInitScript(C.ADAPTER);
 await p.addInitScript(PASSES);
 if (on(o.draws)) await p.addInitScript(require('./draws.js'));
 await p.addInitScript(OFFSCREEN);
 let built=true;
 try { await p.goto(o.base+'/index.html#/'+o.route,{waitUntil:'domcontentloaded',timeout:Math.min(o.timeout,120000)});
   await Promise.race([p.waitForFunction('window.__taken!==undefined',null,{timeout:o.timeout,polling:GPU_POLL()}),
   givenUp.then(()=>{throw new Error('3D view gave up')})]); } catch(e) { built=false; if (!gaveUp) log.unshift('WAIT '+e.message.slice(0,200)); }
 clearInterval(looks);
 if (gaveUp) { built=false; log.unshift('GAVE UP '+gaveUp); }
 if (!patched && built) patchError='oceanScene() is neither in index.html nor in ocean.js: nothing was patched';
 if (patchError) { built=false; log.unshift('PATCH '+patchError); }
 const first=(Date.now()-t0)/1000, only=o.raw==='only';
 let ms=-1, adapter=null, chrome=null, held=null, flat=null;
 try { [adapter,chrome,held]=await p.evaluate(()=>[window.__adapter||null,navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1]||null,window.__held||null]); } catch(_) {}
 // A frame that did not wait for everything is a picture that may not come out the same again.
 if (held?.late) log.unshift('NOT STEADY a frame was drawn while still waiting for '+held.late);
 if (built) {
   const shot=await p.evaluate(()=>window.__taken);
   if (!shot) built=false; else {
     ms=shot.ms; flat=shot.flat; if (flat) log.unshift('ONE COLOUR the whole picture is '+flat);
     const stem=out.replace(/\.png$/,'')+'.raw.'; for (const e of ['png','webp']) fs.rmSync(stem+e,{force:true});
     if (on(o.raw)) fs.writeFileSync(stem+(shot.webp ? 'webp' : 'png'),Buffer.from(shot.webp||shot.png.split(',')[1],'base64'));
     if (!only) { await p.evaluate(async url=>{const i=new (window.__Image||Image)();i.src=url;await i.decode();const c=document.getElementById('ocean');c.style.background=`url(${url}) 0 0/100% 100%`;},shot.png);
       await p.waitForTimeout(C.GPU ? 500 : 1500); }
   }
 }
 if (!only || !built) {
   const opts={path:out,timeout:1000*C.DEFAULTS.shot,animations:'disabled'};
   try { if (on(o.full)) await p.screenshot({...opts,fullPage:true}); else { const el=await p.$('#ocean'); await (el&&built?el.screenshot(opts):p.screenshot(opts)); } }
   catch(e) { log.push('SCREENSHOT '+e.message.slice(0,200)); }
 }
 const asked=o.asked ? await p.evaluate(()=>[...window.__asked]).catch(()=>[]) : undefined;
 const errors=listed(log.filter(l=>!/favicon|windy|webcam/.test(l)));
 const r={id:o.id,out,route:o.route,size:`${w}x${h}`,when,mode:C.MODE,built,warm,build_s:+first.toFixed(1),frame_ms:+(+ms).toFixed(C.GPU?2:0),
   total_s:+((Date.now()-t0)/1000).toFixed(1),adapter,software:adapter ? C.software(adapter) : null,chrome,three:from.three||null,at,zoom:o.zoom ? o.zoom.join(',') : null,hide:hide||null,
   film:o.film ? {...o.film,masks,...await p.evaluate(()=>window.__filmed||null).catch(()=>null)} : undefined,frames:o.frames,font,steady:o.steady && !held?.late,flat:flat||undefined,asked,nowgsl,lipat,errors:errors.slice(0,on(o.debug)?12:6)};
 await Promise.race([p.close().catch(()=>{}),new Promise(r=>setTimeout(r,1000*C.DEFAULTS.close))]);
 return {r,crashed};
}

const golden=env.WARM||path.join(C.KIT,'cache/warm/default-'+C.MODE);
async function open(o,cold) {          // a browser with a profile of its own, the warm shader cache copied in
  const {work,warm,root}=C.profile(golden,cold);
  const ctx=await chromium.launchPersistentContext(work,{...C.launchOptions(),viewport:{width:o.w,height:o.h},deviceScaleFactor:o.dpr,isMobile:o.w<800,hasTouch:o.w<800,timezoneId:'Europe/Lisbon',locale:'en-GB'});
  return {ctx,warm,kind:[o.w<800,o.dpr].join(),
    async close(keep) { await Promise.race([ctx.close().catch(()=>{}),new Promise(r=>setTimeout(r,1000*C.DEFAULTS.close))]); if (keep) C.keep(work,golden,root); try { fs.rmSync(work,{recursive:true,force:true}); } catch(_) {} }};
}

async function single() {
  const [out,route='arrifana',size='1440x900',when='2026-12-31T11:00']=process.argv.slice(2); let o;
  try { o=job({out,route,size,when,base:env.BASE,frames:env.FRAMES,step:env.STEP,at:env.AT,zoom:env.ZOOM,hide:env.HIDE,raw:env.RAW,full:env.FULL,dpr:env.DPR,timeout:env.TIMEOUT,trace:env.TRACE,draws:env.DRAWS,debug:env.DEBUG,steady:env.STEADY,film:env.FILM}); }
  catch(e) { console.error(e.message+'\nusage: node scene.js <out.png> [route] [WxH] [YYYY-MM-DDTHH:MM]'); process.exit(2); }
  let b;
  try { const t0=Date.now(); b=await open(o,on(env.COLD)); const {r}=await picture(b.ctx,o,b.warm); r.total_s=+((Date.now()-t0)/1000).toFixed(1); console.log(JSON.stringify(r));
    // A run that opened leaves its graphics caches behind for the next one; with a WARM of its own also a run that did not
    // (Dawn's entries are per shader, so a partial cache still helps the next cold start).
    await b.close(r.built || !!env.WARM); process.exit(r.built ? 0 : 3);
  } catch(e) { console.log(JSON.stringify({out,route,size,when,mode:C.MODE,built:false,error:'ERR '+e.message.slice(0,300)})); await b?.close(false); process.exit(1); }
}

// The shared browser: jobs one after another. It starts again for another kind of device, after MANY pictures, and after
// anything that went wrong.
async function serveJobs() {
  const MANY=+(env.MANY||24); let b=null, n=0;
  const lines=require('readline').createInterface({input:process.stdin});
  for await (const line of lines) {
    if (!line.trim()) continue;
    let o, answer;
    try { o=job(JSON.parse(line));
      if (b && (b.kind!==[o.w<800,o.dpr].join() || n>=MANY)) { await b.close(true); b=null; }
      if (!b) { b=await open(o,false); n=0; }
      const {r,crashed}=await picture(b.ctx,o,n ? 'shared' : b.warm); n++; answer={...r,shared:n};
      if (!r.built || crashed) { await b.close(false); b=null; }
    } catch(e) { let id=null; try { id=JSON.parse(line).id; } catch(_) {} answer={id,built:false,error:'ERR '+e.message.slice(0,300)}; await b?.close(false); b=null; }
    console.log(JSON.stringify(answer));
  }
  await b?.close(true); process.exit(0);
}
SERVE ? serveJobs() : single();

function GPU_POLL(){ return C.GPU ? 200 : 1000; }

// ---- in the page ----
// The page's clocks and what it still waits for. Real timers go on: what they start is awaited here too.
function CLOCK() {
  const opt=window.__opt, real=performance.now.bind(performance), D=Date, shift=opt.target-D.now();
  window.__realNow=real;
  if (!opt.steady) { class F extends D{constructor(...a){super(...(a.length?a:[D.now()+shift]))}static now(){return D.now()+shift}}; window.Date=F; return; }
  const clock=window.__clock={now:1000};           // ms, moved on by OFFSCREEN with every frame
  performance.now=()=>clock.now;
  class F extends D{constructor(...a){super(...(a.length?a:[F.now()]))}static now(){return Math.round(opt.target+clock.now-1000)}}; window.Date=F;
  // On its way: files and what is made of them, pictures, pipelines, read-backs. An entry leaves two tasks after it is
  // done, so that what follows from it (blob, then bitmap, then texture) is on the list before the list is empty.
  const open=window.__open=new Map(); let id=0;
  const until=(what,promise)=>{ const k=++id, go=()=>setTimeout(()=>setTimeout(()=>open.delete(k))); open.set(k,what); promise.then(go,go); return promise; };
  const wrap=(o,name,what)=>{ const f=o?.[name]; if (f) o[name]=function(...a){ const r=f.apply(this,a); return r?.then ? until(typeof what==='function' ? what(a) : what,r) : r; }; };
  wrap(window,'fetch',a=>'file '+String(a[0]?.url||a[0]).slice(-60));
  for (const n of ['blob','json','arrayBuffer','text']) wrap(Response.prototype,n,n);
  wrap(window,'createImageBitmap','bitmap');
  wrap(window.GPUDevice?.prototype,'createRenderPipelineAsync','pipeline'); wrap(window.GPUDevice?.prototype,'createComputePipelineAsync','pipeline');
  wrap(window.GPUBuffer?.prototype,'mapAsync','read-back');
  const I=window.__Image=window.Image, src=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  window.Image=function(w,h){ const i=new I(w,h);
    Object.defineProperty(i,'src',{configurable:true,get(){return src.get.call(i)},set(v){ until('picture '+String(v).slice(-60),new Promise(r=>{ i.addEventListener('load',r,{once:true}); i.addEventListener('error',r,{once:true}); })); src.set.call(i,v); }}); return i; };
  window.Image.prototype=I.prototype;
  // Resolves when nothing is on its way, in a task of its own. After a minute (SwiftShader: ten) the frame goes ahead
  // and the picture says so.
  window.__settled=()=>new Promise(res=>{ const from=real(); (function look(){
    if (!open.size) return res();
    if (real()-from>opt.patience) { (window.__held??={}).late=[...new Set(open.values())].slice(0,5).join(', '); open.clear(); return res(); }
    setTimeout(look,2); })(); });
}
function OFFSCREEN() {
  const C=window.GPUCanvasContext?.prototype; if (!C) return;
  const opt=window.__opt, cfg=new WeakMap(); let presented=0, ctx=null, frozen=false;
  C.configure=function(o){ cfg.set(this,{...o}); ctx=this; };
  C.unconfigure=function(){ cfg.delete(this); };
  C.getConfiguration=function(){ return cfg.get(this)??null; };
  C.getCurrentTexture=function(){
    const o=cfg.get(this), cv=this.canvas; let t=this.__tex;
    presented++;
    if (!t || t.width!==cv.width || t.height!==cv.height) {
      t?.destroy();
      t=this.__tex=o.device.createTexture({size:[cv.width,cv.height],format:o.format,label:'offscreen canvas',
        usage:(o.usage??GPUTextureUsage.RENDER_ATTACHMENT)|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
    }
    return t;
  };
  const device=()=>ctx && cfg.get(ctx)?.device;
  // Back-pressure, as a swap chain gives it: the next animation frame waits until the graphics card has finished the last.
  const raf=window.requestAnimationFrame.bind(window);
  let busy=null, gate=Promise.resolve(), list=[], armed=false, id=0, realLast=0, virt=0, drew=false, opened=false;
  const dead=new Set();
  const run=ts=>{
    armed=false;
    if (frozen) return;
    const before=presented, clock=window.__clock;
    // Before the scene opens, a frame that drew nothing is only the page looking whether it can: how many of those there
    // are depends on the computer, so the steady clock hardly moves for them.
    if (clock) virt=clock.now+=drew || opened ? opt.step : .001;
    else virt=realLast ? virt+(drew ? opt.step : Math.min(ts-realLast,opt.step)) : ts;
    realLast=ts;
    const f=window.__frameStart=window.__realNow();
    const now=list; list=[];
    for (const [i,cb] of now) if (!dead.has(i)) cb(virt);
    dead.clear();
    // After the microtasks of the frame (present() is one), so that its last submit counts.
    gate=new Promise(res=>queueMicrotask(()=>{ drew=presented!==before; if (drew) { window.__drawnFrame=f; window.__frameDrawn?.(); } const d=device(); (d ? d.queue.onSubmittedWorkDone() : Promise.resolve()).then(res); }));
  };
  window.requestAnimationFrame=cb=>{ list.push([++id,cb]); if (!armed && !frozen) { armed=true; (opt.film ? gate.then(()=>busy) : gate).then(()=>window.__settled?.()).then(()=>raf(run)); } return id; };
  window.cancelAnimationFrame=i=>{ dead.add(i); };
  // Copy the canvas now: commands already submitted are in it, later ones are not.
  async function grab(more,name) {
    const o=cfg.get(ctx), t=ctx.__tex, d=o.device, w=t.width, h=t.height, bpr=Math.ceil(w*4/256)*256;
    const buf=d.createBuffer({size:bpr*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const e=d.createCommandEncoder(); e.copyTextureToBuffer({texture:t},{buffer:buf,bytesPerRow:bpr},[w,h]); d.queue.submit([e.finish()]);
    const ms=window.__lastFrameGpu?.()??-1;
    frozen=!more;
    await buf.mapAsync(GPUMapMode.READ);
    const src=new Uint8Array(buf.getMappedRange()), bgra=o.format.startsWith('bgra');
    if (name) { await window.__film.take(name,src,w,h,bpr,bgra); if (name!=='000') { buf.unmap(); buf.destroy(); return null; } }
    const px=new Uint8ClampedArray(w*h*4);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) { const s=y*bpr+x*4, q=(y*w+x)*4; px[q]=src[s+(bgra?2:0)]; px[q+1]=src[s+1]; px[q+2]=src[s+(bgra?0:2)]; px[q+3]=255; }
    buf.unmap(); buf.destroy();
    const P=new Uint32Array(px.buffer), flat=P.every(v=>v===P[0]) ? '#'+[...px.subarray(0,3)].map(v=>v.toString(16).padStart(2,'0')).join('') : null;
    const f=opt.pack && await window.__packed(px,w,h), c=document.createElement('canvas'); if (!f || !opt.only) { c.width=w; c.height=h; c.getContext('2d').putImageData(new ImageData(px,w,h),0,0); }
    const shot={flat,webp:f ? window.__b64(f) : null,png:f && opt.only ? null : c.toDataURL('image/png'),ms:await ms,width:w,height:h}; if (!opt.film) window.__taken=shot; return shot;
  }
  // The picture, then the film: one frame after every frame that drew. The next waits until film.js has measured this one.
  function film() {
    const {frames,step}=opt.film, last=frames+(window.__masks ? 2 : 0), at=[], cuts=[]; let k=0, first=null;
    const sharp=()=>{ const before=window.__kitBefore; window.__kitBefore=()=>{ const v=window.__kit?.veil; if (v?.left>0) { v.left=0; cuts.push(k); } before?.(); }; };
    const next=()=>{
      const i=k++, name=i<frames ? String(i).padStart(3,'0') : i===frames ? 'no-surf' : 'no-water', end=k===last;
      if (i<frames) at.push(window.__clock ? window.__clock.now : performance.now());
      busy=grab(!end,name).then(s=>{ if (!i) first=s; });
      // For the frames from here on: what this one drew is already on its way to the graphics card.
      if (!i) { opt.step=step; window.__lipAt=null; sharp(); }
      if (k>=frames && !end) { window.__lipAt=0; window.__hideParts((opt.hide ? opt.hide+',' : '')+(k===frames ? 'lip,heap,spray' : 'lip,heap,spray,sea')); sharp(); }
      if (end) { window.__frameDrawn=null; busy.then(()=>window.__film.end()).then(()=>{ const d=at.slice(1).map((t,i)=>t-at[i]); window.__filmed={step_min:+Math.min(...d).toFixed(2),step_max:+Math.max(...d).toFixed(2),cuts}; window.__taken=first; }); }
    };
    window.__frameDrawn=()=>queueMicrotask(next); next();
  }
  // The scene opens when #scene loses class 'wait' (app.js). Take that picture, or the one FRAMES frames later.
  addEventListener('DOMContentLoaded',()=>{
    const scene=document.getElementById('scene'); if (!scene) return;
    const watch=new MutationObserver(()=>{
      if (scene.classList.contains('wait') || !ctx?.__tex) return;
      watch.disconnect(); opened=true;
      let left=opt.frames;
      // ZOOM: close in on a point with double clicks and wheel turns, as a person would.
      if (opt.zoom) { const c=document.getElementById('ocean'); for (let k=0;k<opt.zoom[2];k++) c.dispatchEvent(new MouseEvent('dblclick',{clientX:opt.zoom[0],clientY:opt.zoom[1],bubbles:true}));
        for (let k=0;k<(opt.zoom[3]||0);k++) c.dispatchEvent(new WheelEvent('wheel',{clientX:opt.zoom[0],clientY:opt.zoom[1],deltaY:-300,bubbles:true,cancelable:true})); }
      if (!left) return opt.film ? film() : grab();
      window.__frameDrawn=()=>{ if (--left===0) { window.__frameDrawn=null; queueMicrotask(opt.film ? film : grab); } };
    });
    watch.observe(scene,{attributes:true,attributeFilter:['class']});
  });
}
// Graphics-card time of every render and compute pass, from timestamp queries. frame_ms sums the passes of the last frame
// that drew, without the foam simulation's steps (its warm-up runs at the first frame and at the opening).
function PASSES() {
  if (!window.GPUDevice) return;
  const D=GPUDevice.prototype, E=GPUCommandEncoder.prototype, Q=GPUQueue.prototype, TX=GPUTexture.prototype, trace=window.__opt.trace;
  const cv=TX.createView; TX.createView=function(d){ const v=cv.call(this,d); v.__t=this; return v; };
  const ce=D.createCommandEncoder; D.createCommandEncoder=function(d){ const e=ce.call(this,d); e.__d=this; return e; };
  const who=()=>new Error().stack.split('\n').slice(3,7).map(l=>(l.match(/at (\S+)/)||[])[1]||'?').join('<');
  const add=(e,label,desc)=>{
    const d=e.__d; if (!d || !d.features.has('timestamp-query') || desc.timestampWrites) return desc;
    if (!e.__q) { e.__q=d.createQuerySet({type:'timestamp',count:128}); e.__l=[]; }
    const i=e.__l.length; if (i>=64) return desc;
    e.__l.push({label,frame:window.__frameStart});
    return {...desc,timestampWrites:{querySet:e.__q,beginningOfPassWriteIndex:2*i,endOfPassWriteIndex:2*i+1}};
  };
  const brp=E.beginRenderPass; E.beginRenderPass=function(desc){
    const c=desc.colorAttachments?.[0]?.view?.__t, z=desc.depthStencilAttachment?.view?.__t, t=c||z;
    const label='R '+(t?t.width+'x'+t.height+(c?' '+c.format:'')+(t.sampleCount>1?' x'+t.sampleCount:'')+(z?' +'+z.format:''):'?')+' '+who();
    return brp.call(this,add(this,label,desc));
  };
  const bcp=E.beginComputePass; E.beginComputePass=function(desc={}){ return bcp.call(this,add(this,'C '+who(),desc)); };
  const fin=E.finish; E.finish=function(d){
    if (!this.__q) return fin.call(this,d);
    const n=2*this.__l.length, r=this.__d.createBuffer({size:8*n,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}), m=this.__d.createBuffer({size:8*n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    this.resolveQuerySet(this.__q,0,n,r,0); this.copyBufferToBuffer(r,0,m,0,8*n);
    const b=fin.call(this,d); b.__m=m; b.__l=this.__l; b.__q=this.__q; b.__r=r; return b;
  };
  const passes=[], pending=[];
  const sb=Q.submit; Q.submit=function(bufs){ const r=sb.call(this,bufs);
    for (const b of bufs) if (b.__m) { const {__m:m,__l:l,__q:q,__r:rb}=b; pending.push(m.mapAsync(GPUMapMode.READ).then(()=>{ const t=new BigInt64Array(m.getMappedRange()); l.forEach((x,i)=>{ const ms=Number(t[2*i+1]-t[2*i])/1e6; if (ms>=0) passes.push([ms,x.label,x.frame]); }); m.unmap(); m.destroy(); rb.destroy(); q.destroy(); },()=>{})); }
    return r; };
  window.__lastFrameGpu=async()=>{
    const f=window.__drawnFrame; await Promise.all(pending.splice(0));
    return passes.filter(p=>p[2]===f && !/advance/.test(p[1])).reduce((a,p)=>a+p[0],0);
  };
  if (trace) setInterval(()=>{ const p=passes.filter(x=>!x.seen); if (!p.length) return; p.forEach(x=>x.seen=1); const by=new Map(); for (const [ms,k] of p) { const v=by.get(k)||[0,0]; v[0]+=ms; v[1]++; by.set(k,v); }
    console.log('TRACE passes '+p.length+' total '+(p.reduce((a,b)=>a+b[0],0)/1000).toFixed(1)+'s :: '+[...by].sort((a,b)=>b[1][0]-a[1][0]).slice(0,8).map(([k,v])=>(v[0]/1000).toFixed(2)+'s/'+v[1]+' '+k).join(' || ')); },3000);
}
