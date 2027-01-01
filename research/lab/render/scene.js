// One picture of the 3D scene of a served page.
//
//   node research/lab/render/scene.js <out.png> [route=arrifana] [WxH=1440x900] [clock=2026-12-31T11:00 Lisbon]
//
// route is what follows #/ in the page's address, e.g. amado?h=16. Usually run.js calls this; it can also run alone.
//   env  BASE    the page server (default http://127.0.0.1:8766)
//        GPU=1   the real graphics card instead of SwiftShader; CHROME which browser (see chrome.js)
//        WARM    the warm shader cache to start from and to update (default cache/warm/default-<mode>); COLD=1 without it
//        THREE   three.module.min.js r160 (default cache/three.module.min.js; without one the page loads it from jsdelivr)
//        FRAMES  frames drawn after the scene opens before the picture (default 0: the first picture the page fades in)
//        STEP    ms the page sees between drawn frames (default 16.7, a 60 Hz screen)
//        AT      seconds from the break of the set's biggest wave (patches.js): opens there with the scene clock frozen
//        ZOOM    x,y,dblclicks,wheels: close in on that point of the canvas as a person would, as the scene opens
//        HIDE    parts not drawn: sky,land,sea,lip,heap,spray,riders,people (patches.js)
//        RAW=1   also <out>.raw.png (the canvas pixels alone), FULL=1 the whole page, DPR (default 1)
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
const fs=require('fs');const path=require('path');
const C=require('./chrome.js'), P=require('./patches.js'), {chromium}=C.playwright();
const env=process.env, BASE=env.BASE||'http://127.0.0.1:8766';
const [out,spot='arrifana',size='1440x900',when='2026-12-31T11:00']=process.argv.slice(2);const [w,h]=size.split('x').map(Number);
if (!out || !w || !h) { console.error('usage: node scene.js <out.png> [route] [WxH] [YYYY-MM-DDTHH:MM]'); process.exit(2); }
const FRAMES=+(env.FRAMES||0), TIMEOUT=1000*(+env.TIMEOUT||C.DEFAULTS.timeout), DPR=+(env.DPR||1);
const THREE_FILE=C.threePath(), THREE=THREE_FILE && fs.readFileSync(THREE_FILE,'utf8');
const golden=env.WARM||path.join(C.KIT,'cache/warm/default-'+C.MODE);
const {work,warm,root}=C.profile(golden,!!env.COLD);
const at=env.AT!=null && env.AT!=='' ? +env.AT : null, hide=env.HIDE||'';
const bad=hide.split(',').filter(x=>x && !P.PARTS.includes(x)); if (bad.length) { console.error('HIDE: unknown part '+bad.join(',')+'; parts: '+P.PARTS.join(',')); process.exit(2); }
let ctx;
const finish=(code)=>{ try{fs.rmSync(work,{recursive:true,force:true})}catch(_){} process.exit(code); };
(async()=>{const t0=Date.now();const T=()=>((Date.now()-t0)/1000).toFixed(0)+'s';
 fs.mkdirSync(path.dirname(path.resolve(out)),{recursive:true});
 ctx=await chromium.launchPersistentContext(work,{...C.launchOptions(),
   viewport:{width:w,height:h},deviceScaleFactor:DPR,isMobile:w<800,hasTouch:w<800,timezoneId:'Europe/Lisbon',locale:'en-GB'});
 const p=ctx.pages()[0]||await ctx.newPage();const log=[], nowgsl=[];let lipat=null, patchError=null;
 // A page that gave up on its 3D view (a build that does not parse, a shader that fails) never takes a picture:
 // stop at once instead of waiting the whole timeout.
 let gaveUp=null, onGiveUp; const givenUp=new Promise(r=>onGiveUp=r);
 p.on('console',m=>{const t=m.text();
   if(/^3D view:/.test(t)&&!gaveUp){gaveUp=t.slice(0,300);onGiveUp();}
   if(/^LIPAT/.test(t)){console.log(T(),t);try{lipat=JSON.parse(t.slice(6))}catch(_){} return;}
   if(/No WGSL/.test(t))nowgsl.push(t.slice(0,300));
   if((env.TRACE&&/^TRACE/.test(t))||(env.DRAWS&&/^TRACE DRAW/.test(t)))console.log(T(),t.slice(0,600));
   if(['error','warning'].includes(m.type())||/LOST|STEP/.test(t))log.push(m.type()+'@'+T()+': '+t.slice(0,200))});
 p.on('pageerror',e=>{log.push('PAGEERROR@'+T()+' '+e.message); if(/No WGSL/.test(e.message))nowgsl.push(e.message.slice(0,300));});
 if (THREE) await p.route('**/three.module.min.js',r=>r.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:THREE}));
 await p.route(/windy\.com|youtube|beachcam/,r=>r.fulfill({contentType:'text/html',body:'<body style="background:#33566b"></body>'}));
 if (at!=null || hide) {
   if (at!=null) await p.addInitScript(v=>{window.__lipAt=v},at);
   await p.route('**/index.html*',async r=>{const res=await r.fetch(); let body=await res.text();
     // A hook that is gone would give a picture of another moment: stop at once instead.
     try { if (at!=null) body=P.lipAt(body); if (hide) body=P.hide(body); } catch(e) { patchError=e.message; body='<!doctype html><title>patch failed</title><script>window.__taken=null</script>'; }
     r.fulfill({response:res,body});});
   if (hide) await p.addInitScript(P.HIDE_IN_PAGE,hide);
 }
 await p.addInitScript(()=>localStorage.setItem('surf-profile',JSON.stringify({level:'advanced'})));
 // The page's clock: Lisbon time (WET in winter, WEST from April to October).
 const target=new Date(when+':00'+(when.slice(5,7)>'03'&&when.slice(5,7)<'11'?'+01:00':'+00:00')).getTime();
 await p.addInitScript(target=>{const shift=target-Date.now(),D=Date;class F extends D{constructor(...a){super(...(a.length?a:[D.now()+shift]))}static now(){return D.now()+shift}};window.Date=F},target);
 await p.addInitScript(o=>{window.__opt=o},{frames:FRAMES,step:+env.STEP||1000/60,trace:!!env.TRACE,zoom:env.ZOOM?env.ZOOM.split(',').map(Number):null});
 await p.addInitScript(C.ADAPTER);
 await p.addInitScript(PASSES);
 if (env.DRAWS) await p.addInitScript(require('./draws.js'));
 await p.addInitScript(OFFSCREEN);
 await p.goto(BASE+'/index.html#/'+spot,{waitUntil:'domcontentloaded'});
 let built=true;try{await Promise.race([p.waitForFunction('window.__taken!==undefined',null,{timeout:TIMEOUT,polling:GPU_POLL()}),
   givenUp.then(()=>{throw new Error('3D view gave up')})])}catch(e){built=false}
 if (gaveUp) { built=false; log.unshift('GAVE UP '+gaveUp); }
 if (patchError) { built=false; log.unshift('PATCH '+patchError); }
 const first=(Date.now()-t0)/1000;
 let ms=-1, adapter=null, chrome=null;
 try { [adapter,chrome]=await p.evaluate(()=>[window.__adapter||null,navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1]||null]); } catch(_) {}
 if (built) {
   const shot=await p.evaluate(()=>window.__taken);
   ms=shot.ms;
   if (env.RAW) fs.writeFileSync(out.replace(/\.png$/,'')+'.raw.png',Buffer.from(shot.png.split(',')[1],'base64'));
   await p.evaluate(url=>{const c=document.getElementById('ocean');c.style.background=`url(${url}) 0 0/100% 100%`;},shot.png);
   await p.waitForTimeout(C.GPU ? 500 : 1500);
 }
 const opts={path:out,timeout:1000*C.DEFAULTS.shot,animations:'disabled'};
 try { if (env.FULL) await p.screenshot({...opts,fullPage:true}); else { const el=await p.$('#ocean'); await (el&&built?el.screenshot(opts):p.screenshot(opts)); } }
 catch(e) { log.push('SCREENSHOT '+e.message.slice(0,200)); }
 const errors=log.filter(l=>!/favicon|windy|webcam/.test(l));
 console.log(JSON.stringify({out,route:spot,size,when,mode:C.MODE,built,warm,build_s:+first.toFixed(1),frame_ms:+(+ms).toFixed(C.GPU?2:0),
   total_s:+((Date.now()-t0)/1000).toFixed(1),adapter,software:adapter ? C.software(adapter) : null,chrome,three:THREE_FILE?'local':'cdn',at,zoom:env.ZOOM||null,hide:hide||null,
   frames:FRAMES,nowgsl,lipat,errors:errors.slice(0,env.DEBUG?12:6)}));
 await Promise.race([ctx.close(),new Promise(r=>setTimeout(r,1000*C.DEFAULTS.close))]);
 // A run that opened leaves its graphics caches behind for the next one; with a WARM of its own also a run that did not
 // (Dawn's entries are per shader, so a partial cache still helps the next cold start).
 if (built || env.WARM) C.keep(work,golden,root);
 finish(built ? 0 : 3)})().catch(e=>{console.log(JSON.stringify({out,route:spot,size,when,mode:C.MODE,built:false,error:'ERR '+e.message.slice(0,300)}));finish(1)});

function GPU_POLL(){ return C.GPU ? 200 : 1000; }

// ---- in the page ----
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
  let gate=Promise.resolve(), list=[], armed=false, id=0, realLast=0, virt=0, drew=false;
  const dead=new Set();
  const run=ts=>{
    armed=false;
    if (frozen) return;
    const before=presented;
    virt=realLast ? virt+(drew ? opt.step : Math.min(ts-realLast,opt.step)) : ts; realLast=ts;
    const f=window.__frameStart=performance.now();
    const now=list; list=[];
    for (const [i,cb] of now) if (!dead.has(i)) cb(virt);
    dead.clear();
    // After the microtasks of the frame (present() is one), so that its last submit counts.
    gate=new Promise(res=>queueMicrotask(()=>{ drew=presented!==before; if (drew) { window.__drawnFrame=f; window.__frameDrawn?.(); } const d=device(); (d ? d.queue.onSubmittedWorkDone() : Promise.resolve()).then(res); }));
  };
  window.requestAnimationFrame=cb=>{ list.push([++id,cb]); if (!armed && !frozen) { armed=true; gate.then(()=>raf(run)); } return id; };
  window.cancelAnimationFrame=i=>{ dead.add(i); };
  // Copy the canvas now: commands already submitted are in it, later ones are not.
  async function grab() {
    const o=cfg.get(ctx), t=ctx.__tex, d=o.device, w=t.width, h=t.height, bpr=Math.ceil(w*4/256)*256;
    const buf=d.createBuffer({size:bpr*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const e=d.createCommandEncoder(); e.copyTextureToBuffer({texture:t},{buffer:buf,bytesPerRow:bpr},[w,h]); d.queue.submit([e.finish()]);
    const ms=window.__lastFrameGpu?.()??-1;
    frozen=true;
    await buf.mapAsync(GPUMapMode.READ);
    const src=new Uint8Array(buf.getMappedRange()), px=new Uint8ClampedArray(w*h*4), bgra=o.format.startsWith('bgra');
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) { const s=y*bpr+x*4, q=(y*w+x)*4; px[q]=src[s+(bgra?2:0)]; px[q+1]=src[s+1]; px[q+2]=src[s+(bgra?0:2)]; px[q+3]=255; }
    buf.unmap(); buf.destroy();
    const c=document.createElement('canvas'); c.width=w; c.height=h; c.getContext('2d').putImageData(new ImageData(px,w,h),0,0);
    window.__taken={png:c.toDataURL('image/png'),ms:await ms,width:w,height:h};
  }
  // The scene opens when #scene loses class 'wait' (app.js). Take that picture, or the one FRAMES frames later.
  addEventListener('DOMContentLoaded',()=>{
    const scene=document.getElementById('scene'); if (!scene) return;
    const watch=new MutationObserver(()=>{
      if (scene.classList.contains('wait') || !ctx?.__tex) return;
      watch.disconnect();
      let left=opt.frames;
      // ZOOM: close in on a point with double clicks and wheel turns, as a person would.
      if (opt.zoom) { const c=document.getElementById('ocean'); for (let k=0;k<opt.zoom[2];k++) c.dispatchEvent(new MouseEvent('dblclick',{clientX:opt.zoom[0],clientY:opt.zoom[1],bubbles:true}));
        for (let k=0;k<(opt.zoom[3]||0);k++) c.dispatchEvent(new WheelEvent('wheel',{clientX:opt.zoom[0],clientY:opt.zoom[1],deltaY:-300,bubbles:true,cancelable:true})); }
      if (!left) return grab();
      window.__frameDrawn=()=>{ if (--left===0) { window.__frameDrawn=null; queueMicrotask(grab); } };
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
