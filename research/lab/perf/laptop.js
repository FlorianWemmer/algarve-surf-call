// The scene running in real time on this machine's graphics card, as a laptop shows it: which size it settles on,
// pictures per second and the card's time per pass. Measurement only: the served page gets one read-only handle
// (window.__perf, in flight), no tracked file changes.
//
//   node research/lab/perf/laptop.js <route> [seconds=30] [WxH=1440x803] [dpr=2]     e.g. 'cabanas-velhas?h=13'
//
// Serve a built web/ first (research/lab/render/build_page.py, then any static server) and pass it as BASE.
// env  BASE  page server (default http://127.0.0.1:8931)   KIT  the render kit (default ~/surf-gpu-kit/research/lab/render)
//      GLASS_OFF=1 turns the glass panels' backdrop blur off. Per second also beat (ms per picture the page aims at) and seaGrid.dense.
//      GPU=1 CHROME=chrome as for the kit. HEADED=1 opens a real window (a real swap chain and the display's refresh, as on a
//      laptop); headless has neither, so its pictures per second and the size the page settles on are not a laptop's.
// Prints one JSON object: per second the scene's size (renderer.main), canvas, pixel budget and pictures; then the last
// 10 s: median pictures per second, median GPU ms per picture, and the passes by median GPU ms.
const path=require('path'), os=require('os'), env=process.env;
const KIT=env.KIT||path.join(os.homedir(),'surf-gpu-kit/research/lab/render'), C=require(path.join(KIT,'chrome.js'));
const [route='arrifana?h=16', secs='30', size='1440x803', dpr='2']=process.argv.slice(2);
const [W,H]=size.split('x').map(Number), BASE=env.BASE||'http://127.0.0.1:8931';

function timing() {            // in the page: every render and compute pass timed, per presented picture
  if (!window.GPUDevice) return;
  const D=GPUDevice.prototype, E=GPUCommandEncoder.prototype, Q=GPUQueue.prototype, TX=GPUTexture.prototype;
  const P=window.__passes=[]; let picture=0;
  const gct=GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture=function(){ window.__pictures=(window.__pictures||0)+1; picture++; return gct.call(this); };
  const cv=TX.createView; TX.createView=function(d){ const v=cv.call(this,d); v.__t=this; return v; };
  const ce=D.createCommandEncoder; D.createCommandEncoder=function(d){ const e=ce.call(this,d); e.__d=this; return e; };
  const add=(e,label,desc)=>{
    const d=e.__d; if (!d || !d.features.has('timestamp-query') || desc.timestampWrites) return desc;
    if (!e.__q) { e.__q=d.createQuerySet({type:'timestamp',count:128}); e.__l=[]; }
    const i=e.__l.length; if (i>=64) return desc;
    e.__l.push(label);
    return {...desc,timestampWrites:{querySet:e.__q,beginningOfPassWriteIndex:2*i,endOfPassWriteIndex:2*i+1}};
  };
  const brp=E.beginRenderPass; E.beginRenderPass=function(desc){
    const c=desc.colorAttachments?.[0]?.view?.__t, z=desc.depthStencilAttachment?.view?.__t, t=c||z;
    const label='R '+(t?t.width+'x'+t.height+(c?' '+c.format:'')+(t.sampleCount>1?' x'+t.sampleCount:''):'?')+(desc.label?' '+desc.label:'');
    return brp.call(this,add(this,label,desc));
  };
  const bcp=E.beginComputePass; E.beginComputePass=function(desc={}){ return bcp.call(this,add(this,'C'+(desc.label?' '+desc.label:''),desc)); };
  const fin=E.finish; E.finish=function(d){
    if (!this.__q) return fin.call(this,d);
    const n=2*this.__l.length, r=this.__d.createBuffer({size:8*n,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}), m=this.__d.createBuffer({size:8*n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    this.resolveQuerySet(this.__q,0,n,r,0); this.copyBufferToBuffer(r,0,m,0,8*n);
    const b=fin.call(this,d); b.__m=m; b.__l=this.__l; b.__r=r; b.__p=picture; return b;
  };
  const sb=Q.submit; Q.submit=function(bufs){ const res=sb.call(this,bufs);
    for (const b of bufs) if (b.__m) { const {__m:m,__l:l,__r:rb,__p:p}=b, at=performance.now();
      m.mapAsync(GPUMapMode.READ).then(()=>{ const t=new BigInt64Array(m.getMappedRange()); l.forEach((x,i)=>{ const ms=Number(t[2*i+1]-t[2*i])/1e6; if (ms>=0 && ms<1000) P.push([at,p,x,ms]); }); m.unmap(); m.destroy(); rb.destroy(); }).catch(()=>{}); }
    return res; };
}
const hook=body=>{
  const a='  function render(ms) {';
  if (body.split(a).length!==2) throw new Error('render() not found once in the page');
  const b='      const budget=moving && (near>0 || flight) ? pixelBudget : most;';   // BUDGET=<pixels> holds the size there
  if (body.split(b).length!==2) throw new Error('the budget line not found once in the page');
  return body.replace(b,'      const budget=window.__perfBudget ?? (moving && (near>0 || flight) ? pixelBudget : most);')
    .replace(a,'  window.__perf={get main(){try{const m=renderer.main;return m&&[m.width,m.height]}catch(_){return null}},get budget(){try{return pixelBudget}catch(_){return null}},get canvas(){return [canvas.width,canvas.height]},get work(){try{return work_}catch(_){return null}},get timed(){try{return timed}catch(_){return null}},get beat(){try{return beat}catch(_){return null}},get dense(){try{return seaGrid.dense}catch(_){return null}}};\n'+a);
};
const med=a=>{ const s=[...a].sort((x,y)=>x-y); return s.length ? s[Math.floor(s.length/2)] : null; };

(async()=>{
  const o=C.launchOptions();
  if (env.HEADED) { o.headless=false; o.args=(o.args||[]).filter(a=>!/^--headless/.test(a)); }
  const {chromium}=C.playwright(), b=await chromium.launch(o);
  const ctx=await b.newContext({viewport:{width:W,height:H},deviceScaleFactor:+dpr,isMobile:W<800,hasTouch:W<800,timezoneId:'Europe/Lisbon',locale:'en-GB'});
  const p=await ctx.newPage(); const errors=[];
  await p.addInitScript(()=>localStorage.setItem('surf-profile',JSON.stringify({level:'advanced'})));   // past the first-visit setup, as the kit does
  if (env.BUDGET) await p.addInitScript(v=>{window.__perfBudget=v},+env.BUDGET);
  let broken=null;   // a build without its shaders or with a script error: stop at once, as the kit does
  p.on('console',m=>{ const t=m.text(); if (/error/i.test(m.type())) errors.push(t.slice(0,200)); if (/No WGSL|^3D view:/.test(t)) broken=broken||t.slice(0,200); });
  await p.route(/windy\.com|youtube|beachcam/,r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
  await p.route('**/index.html*',async r=>{ const res=await r.fetch(); r.fulfill({response:res,body:hook(await res.text())}); });
  await p.addInitScript(timing);
  await p.goto(BASE+'/index.html#/'+route,{waitUntil:'domcontentloaded'});
  for (let w=0; !(await p.evaluate(()=>!!(window.__perf && window.__perf.main))); w++) { if (broken) throw new Error('page: '+broken); if (w>240) throw new Error('no scene after 120 s'); await p.waitForTimeout(500); }
  if (env.GLASS_OFF) await p.addStyleTag({content:'*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'});   // the glass panels' blur, which the kit cannot time
  const adapter=await p.evaluate(async()=>{ const a=await navigator.gpu?.requestAdapter(); const i=a?.info||{}; return {vendor:i.vendor,architecture:i.architecture,description:i.description,fallback:a?.isFallbackAdapter}; });
  const per=[]; let last=await p.evaluate(()=>window.__pictures||0), t0=Date.now();
  // TRACE_FROM/TRACE_TO (s) and TRACE_OUT: a Chrome trace over that stretch (main thread, GPU process, compositor).
  const traceCats=['devtools.timeline','disabled-by-default-devtools.timeline','disabled-by-default-devtools.timeline.frame','toplevel','gpu','viz','blink','v8','disabled-by-default-gpu.service','cc'];
  console.error(JSON.stringify({t0:new Date(t0).toISOString()}));
  for (let s=1; s<=+secs; s++) {
    if (env.TRACE_FROM && s===+env.TRACE_FROM) await b.startTracing(p,{path:env.TRACE_OUT,categories:traceCats});
    if (env.TRACE_TO && s===+env.TRACE_TO) await b.stopTracing();
    await p.waitForTimeout(t0+1000*s-Date.now());
    const v=await p.evaluate(()=>({main:window.__perf.main,canvas:window.__perf.canvas,budget:window.__perf.budget,work:window.__perf.work,beat:window.__perf.beat,dense:window.__perf.dense,pictures:window.__pictures||0}));
    per.push({s,main:v.main,canvas:v.canvas,budget:v.budget==null?null:Math.round(v.budget),beat:v.beat,dense:v.dense,work_ms:v.work==null?null:+v.work.toFixed(2),fps:v.pictures-last}); last=v.pictures;
  }
  const passes=await p.evaluate(()=>window.__passes);
  const from=passes.length ? passes[passes.length-1][0]-10000 : 0, tail=passes.filter(x=>x[0]>=from);
  const byPic=new Map(), byPass=new Map();
  for (const [,pic,label,ms] of tail) { byPic.set(pic,(byPic.get(pic)||0)+ms); if (!byPass.has(label)) byPass.set(label,new Map()); const m=byPass.get(label); m.set(pic,(m.get(pic)||0)+ms); }
  const shown=per.slice(-10).reduce((a,x)=>a+x.fps,0)||1, pics=shown;   // passes go with the picture shown after them: per picture = all pass time of the last 10 s / pictures shown
  const gpuPerPic=tail.reduce((a,x)=>a+x[3],0)/shown;
  const top=[...byPass].map(([k,m])=>[k,+(med([...m.values()])).toFixed(3),+([...m.values()].reduce((a,x)=>a+x,0)/pics).toFixed(3),m.size]).sort((a,b)=>b[2]-a[2]).slice(0,15);
  console.log(JSON.stringify({route,size,dpr:+dpr,secs:+secs,adapter,settled:per.at(-1),
    last10:{fps_median:med(per.slice(-10).map(x=>x.fps)),work_ms_median:med(per.slice(-10).map(x=>x.work_ms).filter(x=>x!=null)),gpu_ms_per_picture_mean:+gpuPerPic.toFixed(2),pictures_shown:shown,
      passes_ms:top.map(([k,medMs,meanPerPic,n])=>({pass:k,median_ms:medMs,mean_ms_per_picture:meanPerPic,in_pictures:n}))},
    per_second:per,errors:errors.slice(0,5)},null,1));
  await b.close();
})().catch(e=>{ console.log(JSON.stringify({route,error:e.message.slice(0,400)})); process.exit(1); });
