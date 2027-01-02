// The wave lab: one break of one wave, start to finish, in one page load.
//
//   node research/lab/render/lab/lab.js <outdir> [spot=amado?h=16] [lisbon time=2026-12-31T16:30]   (or a job of type "lab" in run.js)
//
// Copied into the render kit as it stood on 31 Dec 2026 about 20:15 UTC while it was still being built; it may change. Only the
// paths, the browser launch (GPU=1, CHROME: ../chrome.js) and the warm cache (WARM, ../cache/warm) are the kit's.
//
// The page opens once (frozen scene clock, lipat-patch.js), with only the sea, the lip, the white heap and the spray
// drawn. Then the scene's own clock is stepped through the throw of one column of the crest, and at every moment:
//   (a) side view: a long lens (2.5 degrees, parallel to 1%) looking along the crest (+x) at that column, clipped to a
//       slab SLAB metres thick around it, so the cross-section (face, lip, tube, heap) reads as a section drawing.
//       Drawn once in colour and once per part (sea, lip, heap, spray) against a key colour: the masks.
//   (b) the beach's default camera at phone size, as the page draws it (grade and all), land etc. hidden unless KEEP.
//   numbers, in units of the local formation height H of that column (lip.js form.x, the H the throw is scaled by):
//       the lip tip from the simulated sheet itself (gpu/lip.js nodes, read back), the tube from the masks (bounding
//       box and equivalent ellipse of the air under the lip), the face slope at mid-height, the white top above the crest.
// Moments are normalized throw times t of that column (jetSection() in web/ocean.js): t = 1 where the tip lands,
// the tip leaves at 1-.74*sqrt(throws) (~.26), the sheet exists for -1.5 < t < 2.75. Seconds = t*T, T = lipTime(P)*sqrt(H/g).
//
// env  BASE      page server (default http://127.0.0.1:8891, the lab worktree)
//      TN        moments as throw times t, comma list (default -0.6,-0.3,0,0.25,0.5,0.75,1,1.3,1.7,2.3)
//      ATS       moments as AT seconds (lipat-patch.js: clock = wave*P+2+AT) instead of TN
//      AT0       where the page opens, in AT seconds; default: OPEN s after the predicted break of the set's highest
//                crest (LIPAT "half"), OPEN default -1.6. The lab searches forward from there for a throwing column.
//      XCUT      metres along the crest of the cut (default 0, the centre of the line-up); within XR m (default 15) of it the
//                column that throws hardest is taken, once one throws at least .3 (lip.js "throws")
//      SIDE      side view size (default 480x270), PHONE phone size (default 390x844), NOB=1 no phone view (fastest)
//      PHONES    moments with a phone picture: all, or a comma list of t (default 0,0.75,1.3,2.3: face, lip in the air,
//                tube, bore; the moment nearest each). A phone picture costs 10-13 s on SwiftShader, a side view 3.5 s.
//      FRAME     side view window in H: zmin,zmax,ymin (default -2.6,4.6,-1.25; height follows the aspect)
//      SLAB      slab thickness in m (default 1.2)
//      CROP      rows of the phone picture drawn round the cut (default 300; 0: the whole picture). The page's own camera,
//                grade and pixel scale, only the band with the wave is drawn (camera.setViewOffset), so it costs less.
//      KEEP      parts kept in the phone view: sky,land,riders,people or all (default none: only the sea)
//      BUILD     phone (default: touch device, the phone build) or fine (the desktop build at phone size)
//      SUB       largest step of the simulations between moments in s (default .12, the page's longest step)
//      FULL=1    the page's own foam warm-up (12 s of foam history, 24 steps of .06 s; about 40 s more) and SUB .06.
//                Without it the warm-up keeps 1.5 s of foam history and takes 6 steps of .24 s: the lip, the heap and the
//                drops are the same, the old lace on the water is thinner.
//      WARM      shader cache profile (default ../cache/warm/lab-<build>-<mode>); COLD=1 without it
//      TIMEOUT   s for the whole run (default 840), TRACE=1 per-pass GPU times, TILES=1 also every tile as its own PNG
// Writes <outdir>/side.png, phone.png, lab.json (numbers, moments, timings); prints one JSON summary line.
const fs=require('fs');const path=require('path');
const K=require('../chrome.js'), {chromium}=K.playwright();
const env=process.env, T0=Date.now(), el=()=>+((Date.now()-T0)/1000).toFixed(1);
const BASE=env.BASE||'http://127.0.0.1:8891';
const [out=path.join(K.KIT,'out/lab'),spot='amado?h=16',when='2026-12-31T16:30']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const BUILD=env.BUILD||'phone', [pw,ph]=(env.PHONE||'390x844').split('x').map(Number), [sw,sh]=(env.SIDE||'480x270').split('x').map(Number);
const list=s=>s.split(',').filter(x=>x!=='').map(Number);
const opt={tn:list(env.TN||'-0.6,-0.3,0,0.25,0.5,0.75,1,1.3,1.7,2.3'),ats:env.ATS?list(env.ATS):null,at0:env.AT0!=null&&env.AT0!=='' ? +env.AT0 : null,
  open:+(env.OPEN??-1.6),xcut:+(env.XCUT||0),xr:+(env.XR||15),full:!!env.FULL,
  side:[sw,sh],frame:list(env.FRAME||'-2.6,4.6,-1.25'),slab:+(env.SLAB||1.2),keep:(env.KEEP||'').split(','),nob:!!env.NOB,sub:+(env.SUB||(env.FULL ? .06 : .12)),
  tiles:!!env.TILES,trace:!!env.TRACE,step:1000,crop:+(env.CROP??300),
  phones:env.PHONES==='all' ? 'all' : list(env.PHONES||'0,0.75,1.3,2.3')};
if (opt.keep.includes('all')) opt.keep=['sky','land','riders','people'];
const TIMEOUT=1000*(+env.TIMEOUT||(K.GPU ? 300 : 840));
const golden=env.WARM||path.join(K.KIT,'cache/warm/lab-'+BUILD+'-'+K.MODE);
const {work,warm,root}=K.profile(golden,!!env.COLD);
const finish=code=>{ try{fs.rmSync(work,{recursive:true,force:true})}catch(_){} process.exit(code); };

// Harness-side rewrite of the served page (never of tracked files): the frozen AT clock of lip/probe, and three hooks.
const lipAt=require('./lipat-lab.js');
const {LAB}=require('./lab-page.js');   // the lab inside the page: stepping, side views, numbers, strips
// The foam warm-up of gpu/surf.js, shortened unless FULL (see the header).
function surfPatch(body){
  if (opt.full) return body;
  const rep=(a,b)=>{ if (body.split(a).length!==2) throw new Error('lab: surf.js changed: '+a.slice(0,50)); body=body.replace(a,b); };
  // Older builds (main until 31 Dec 2026) warm 30 s without a memory; a build with neither is left as it is.
  const warm=['const WARM=12, HISTORY=300;','const warm=30, coarse=.6;'].find(a=>body.split(a).length===2);
  if (!warm) { console.warn('lab: surf.js warm-up not found, kept as the page has it'); return body; }
  rep(warm,warm.replace(/12|30/,'1.5'));
  // The same loop on one line, or on several since 2 Jan 2027.
  const loop=/for \(let i=23;i>=0;i--\) \{(?:\s*if \(i%8===7\) renderer\.flush\(\);)?\s*uniforms\.clock\.value=now-\.06\*i;\s*advance\(\.06,true(,!i)?\);\s*\}/g;
  if (body.match(loop)?.length!==1) throw new Error('lab: surf.js changed: its warm-up loop');
  body=body.replace(loop,(_,last='')=>`for (let i=5;i>=0;i--) { uniforms.clock.value=now-.24*i; advance(.24,true${last}); }`);
  return body;
}
function labPatch(body){
  const rep=(a,b)=>{ if (body.split(a).length!==2) throw new Error('lab: anchor not unique, ocean.js changed: '+a.trim().slice(0,50)); body=body.replace(a,b); };
  // Handles on the scene's own objects, for the lab only.
  rep('  function render(ms) {','  window.__lab={T,scene,camera,renderer,uniforms,maps,surf,sea,deepSea,puffs,sky,lipMesh,lipCaster,waterGroup,reflected,riders,film,seaGrid,overview,windSea,'+
    'get coast(){return coast},get beach(){return beach},get view(){return view},invalidate:()=>invalidate()};\n  function render(ms) {');
  // Every frame, after the page has set what is visible and where the camera is, before it draws.
  rep('      paint=()=>{','      window.__labBefore?.();\n      paint=()=>{');
  // The mirror of land and riders, when neither is drawn.
  rep('reflectCoast(focus,floor,near);','if(!window.__labSkip?.reflect) reflectCoast(focus,floor,near);');
  // Build (link) only the programs the lab draws: the page links all of the scene, the sky and the film before it opens,
  // hidden or not, and every program costs seconds on SwiftShader even with a warm cache.
  // Two forms: the page before and after its pipelines were made in the background (gpu/boot-r2, trial c).
  const linkOld='      const all=[coast ? scene : overview.region,sky,veil.mesh,...film.passes];';
  const linkNew='      const all=[coast ? scene : overview.region,sky,...offscreen,...coast ? [[coast,targetView]] : []];';
  if (body.includes(linkOld)) rep(linkOld,'      const all=window.__labLink ? window.__labLink({scene,waterGroup,sky,veil,film}) : [coast ? scene : overview.region,sky,veil.mesh,...film.passes];');
  else rep(linkNew,'      const all=window.__labLink ? window.__labLink({scene,waterGroup,sky,veil,film}) : [coast ? scene : overview.region,sky,...offscreen,...coast ? [[coast,targetView]] : []];');
  // NOB: the page's own picture is never looked at; neither it nor the shadows are drawn.
  rep('      paint=()=>{','      paint=()=>{ if (window.__labSkip?.paint) return;');
  rep('castShadows();','if(!window.__labSkip?.shadows) castShadows();');
  return body;
}

(async()=>{
 const ctx=await chromium.launchPersistentContext(work,{...K.launchOptions(),
   viewport:{width:pw,height:ph},deviceScaleFactor:1,isMobile:BUILD==='phone',hasTouch:BUILD==='phone',timezoneId:'Europe/Lisbon',locale:'en-GB'});
 const p=ctx.pages()[0]||await ctx.newPage(); const log=[];
 p.on('console',m=>{const t=m.text(); if(/^LAB/.test(t)) console.log(el()+'s',t.slice(0,400)); else if(opt.trace&&/^TRACE/.test(t)) console.log(el()+'s',t.slice(0,700));
   if(['error','warning'].includes(m.type())&&!/^LIPAT|^LAB/.test(t)) log.push(m.type()+'@'+el()+': '+t.slice(0,200)); if(/^LIPAT/.test(t)) log.push(t.slice(0,300));});
 p.on('pageerror',e=>log.push('PAGEERROR@'+el()+' '+e.message));
 await K.three(p);
 await p.route(/windy\.com|youtube|beachcam/,r=>r.fulfill({contentType:'text/html',body:'<body style="background:#33566b"></body>'}));
 await p.addInitScript(([at,half])=>{window.__lipAt=at??0; if (at==null) window.__lipAtHalf=half;},[opt.at0,opt.open]);
 // The scene's code is part of index.html, or since 2 Jan 2027 a file of its own.
 await p.route(/\/(index\.html|ocean\.js)(\?|$)/,async r=>{let res; try { res=await r.fetch(); } catch(e) { log.push('PAGEERROR server: '+e.message.slice(0,80)); return r.abort(); } const body=await res.text(); r.fulfill({response:res,body:body.includes('function oceanScene(') ? labPatch(lipAt(body)) : body});});
 await p.route('**/gpu/surf.js*',async r=>{let res; try { res=await r.fetch(); } catch(e) { log.push('PAGEERROR server: '+e.message.slice(0,80)); return r.abort(); } r.fulfill({response:res,body:surfPatch(await res.text())});});
 await p.addInitScript(()=>localStorage.setItem('surf-profile',JSON.stringify({level:'advanced'})));
 const target=new Date(when+':00'+(when.slice(5,7)>'03'&&when.slice(5,7)<'11'?'+01:00':'+00:00')).getTime();
 await p.addInitScript(target=>{const shift=target-Date.now(),D=Date;class F extends D{constructor(...a){super(...(a.length?a:[D.now()+shift]))}static now(){return D.now()+shift}};window.Date=F},target);
 await p.addInitScript(o=>{window.__opt=o},opt);
 if (opt.trace) await p.addInitScript(PASSES);
 await require('../font.js').use(p,BASE);
 await p.addInitScript(SHIM);
 await p.addInitScript(LAB);
 await p.goto(BASE+'/index.html#/'+spot,{waitUntil:'domcontentloaded'});
 let res=null;
 try { await p.waitForFunction('window.__labResult!==undefined',null,{timeout:TIMEOUT,polling:500}); res=await p.evaluate(()=>window.__labResult); }
 catch(e) { res={error:'timeout after '+el()+' s: '+e.message.slice(0,100)}; }
 const files=[];
 const save=(name,url)=>{ if (!url) return; const f=path.join(out,name); fs.writeFileSync(f,Buffer.from(url.split(',')[1],'base64')); files.push(f); };
 if (res && !res.error) {
   save('side.png',res.strips.side); save('phone.png',res.strips.phone);
   if (opt.tiles) res.tiles.forEach((t,i)=>{ save(`side-${String(i).padStart(2,'0')}.png`,t.side); if (t.phone) save(`phone-${String(i).padStart(2,'0')}.png`,t.phone); });
   delete res.strips; delete res.tiles;
 }
 const summary={out,spot,when,build:BUILD,warm,total_s:el(),...res,errors:log.slice(0,8)};
 fs.writeFileSync(path.join(out,'lab.json'),JSON.stringify(summary,null,1));
 console.log(JSON.stringify({out,spot,when,warm,total_s:summary.total_s,open_s:res?.timing?.open_s,error:res?.error,files,errors:log.filter(l=>!/^LIPAT/.test(l)).slice(0,4)}));
 await Promise.race([ctx.close(),new Promise(r=>setTimeout(r,20000))]);
 // The shader cache of this run goes back for the next one, opened or not.
 K.keep(work,golden,root);
 finish(res && !res.error ? 0 : 2);
})().catch(e=>{console.log('ERR',e.message.slice(0,300));finish(1)});

// ---- in the page ----
// The canvas never presents (scene3d.js): getCurrentTexture() is an offscreen texture. Animation frames wait for the
// graphics card, and once the lab has the scene, they run only when the lab asks for one (__labStep).
function SHIM() {
  const C=window.GPUCanvasContext?.prototype; if (!C) return;
  const opt=window.__opt, cfg=new WeakMap(); let presented=0, ctx=null;
  // The lip's sheet (rgba32float storage textures) can be read back: copies only, no shader changes, the cache stays warm.
  const ct=GPUDevice.prototype.createTexture;
  GPUDevice.prototype.createTexture=function(d){ if (d && d.format==='rgba32float' && (d.usage&GPUTextureUsage.STORAGE_BINDING)) d={...d,usage:d.usage|GPUTextureUsage.COPY_SRC}; return ct.call(this,d); };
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
  const raf=window.requestAnimationFrame.bind(window);
  let gate=Promise.resolve(), list=[], armed=false, id=0, virt=0, hold=false, stepped=null;
  const dead=new Set();
  const arm=()=>{ if (!armed && !hold) { armed=true; gate.then(()=>raf(run)); } };
  const run=ts=>{
    armed=false;
    if (hold) return;
    virt=virt ? virt+opt.step : ts;
    const f=window.__frameStart=performance.now();
    const now=list; list=[];
    for (const [i,cb] of now) if (!dead.has(i)) cb(virt);
    dead.clear();
    if (stepped) { const s=stepped; stepped=null; hold=true; queueMicrotask(s); }
    gate=new Promise(res=>queueMicrotask(()=>{ window.__drawnFrame=f; const d=device(); (d ? d.queue.onSubmittedWorkDone() : Promise.resolve()).then(res); }));
  };
  window.requestAnimationFrame=cb=>{ list.push([++id,cb]); arm(); return id; };
  window.cancelAnimationFrame=i=>{ dead.add(i); };
  window.__labDevice=device;
  window.__labHold=async()=>{ hold=true; await gate; await device()?.queue.onSubmittedWorkDone(); };
  // One batch of animation frames, until one of them drew; then the page waits again.
  window.__labStep=async()=>{
    for (let k=0;k<12;k++) {
      const before=presented;
      await new Promise(res=>{ stepped=res; hold=false; arm(); });
      await gate; await device().queue.onSubmittedWorkDone();
      if (presented!==before) return true;
    }
    return false;
  };
  window.__labCanvas=()=>ctx && {tex:ctx.__tex,format:cfg.get(ctx).format};
  addEventListener('DOMContentLoaded',()=>{
    const scene=document.getElementById('scene'); if (!scene) return;
    const watch=new MutationObserver(()=>{
      if (scene.classList.contains('wait') || (!ctx?.__tex && !opt.nob)) return;
      watch.disconnect();
      window.__labOpen=performance.now();
    });
    watch.observe(scene,{attributes:true,attributeFilter:['class']});
  });
}

// Graphics-card time per pass (scene3d.js), with TRACE=1.
function PASSES() {
  if (!window.GPUDevice) return;
  const D=GPUDevice.prototype, E=GPUCommandEncoder.prototype, Q=GPUQueue.prototype, TX=GPUTexture.prototype;
  const cv=TX.createView; TX.createView=function(d){ const v=cv.call(this,d); v.__t=this; return v; };
  const ce=D.createCommandEncoder; D.createCommandEncoder=function(d){ const e=ce.call(this,d); e.__d=this; return e; };
  const who=()=>new Error().stack.split('\n').slice(3,7).map(l=>(l.match(/at (\S+)/)||[])[1]||'?').join('<');
  const add=(e,label,desc)=>{
    const d=e.__d; if (!d || !d.features.has('timestamp-query') || desc.timestampWrites) return desc;
    if (!e.__q) { e.__q=d.createQuerySet({type:'timestamp',count:128}); e.__l=[]; }
    const i=e.__l.length; if (i>=64) return desc;
    e.__l.push({label});
    return {...desc,timestampWrites:{querySet:e.__q,beginningOfPassWriteIndex:2*i,endOfPassWriteIndex:2*i+1}};
  };
  const brp=E.beginRenderPass; E.beginRenderPass=function(desc){
    const c=desc.colorAttachments?.[0]?.view?.__t, z=desc.depthStencilAttachment?.view?.__t, t=c||z;
    return brp.call(this,add(this,'R '+(t?t.width+'x'+t.height+(c?' '+c.format:''):'?')+' '+who(),desc));
  };
  const bcp=E.beginComputePass; E.beginComputePass=function(desc={}){ return bcp.call(this,add(this,'C '+who(),desc)); };
  const fin=E.finish; E.finish=function(d){
    if (!this.__q) return fin.call(this,d);
    const n=2*this.__l.length, r=this.__d.createBuffer({size:8*n,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}), m=this.__d.createBuffer({size:8*n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    this.resolveQuerySet(this.__q,0,n,r,0); this.copyBufferToBuffer(r,0,m,0,8*n);
    const b=fin.call(this,d); b.__m=m; b.__l=this.__l; b.__q=this.__q; b.__r=r; return b;
  };
  const passes=[];
  const sb=Q.submit; Q.submit=function(bufs){ const r=sb.call(this,bufs);
    for (const b of bufs) if (b.__m) { const {__m:m,__l:l,__q:q,__r:rb}=b; m.mapAsync(GPUMapMode.READ).then(()=>{ const t=new BigInt64Array(m.getMappedRange()); l.forEach((x,i)=>{ const ms=Number(t[2*i+1]-t[2*i])/1e6; if (ms>=0) passes.push([ms,x.label]); }); m.unmap(); m.destroy(); rb.destroy(); q.destroy(); },()=>{}); }
    return r; };
  setInterval(()=>{ const p=passes.splice(0); if (!p.length) return; const by=new Map(); for (const [ms,k] of p) { const v=by.get(k)||[0,0]; v[0]+=ms; v[1]++; by.set(k,v); }
    console.log('TRACE passes '+p.length+' total '+(p.reduce((a,b)=>a+b[0],0)/1000).toFixed(1)+'s :: '+[...by].sort((a,b)=>b[1][0]-a[1][0]).slice(0,8).map(([k,v])=>(v[0]/1000).toFixed(2)+'s/'+v[1]+' '+k).join(' || ')); },5000);
}
