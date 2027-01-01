// Wave check: how closely the page's 3D wave follows the forecast and real breaking-wave physics.
// Measurement only: the served page is rewritten in flight (handles on the scene's objects, a frozen
// clock), never the tracked files, and no shader is changed.
//
//   node research/lab/wavecheck/wavecheck.js <outdir> <spot> <day YYYY-MM-DD> <hour>
//
// Before: build the page with a fixed forecast and clock, and serve web/ (any static server):
//   python3 ~/surf-gpu-kit/research/lab/render/build_page.py .     (forecast 2026-12-29T1250, clock 2026-12-31T12:00)
//   (cd web && python3 -m http.server 8931 --bind 127.0.0.1)
// Then per case (about 12 s on an M3 Pro), and python3 research/lab/wavecheck/analyse.py for the comparison.
// The lip itself (tip, tube, face angle) comes from the render kit's wave lab, run against the same server:
//   cd ~/surf-gpu-kit/research/lab/render && GPU=1 CHROME=chrome BASE=http://127.0.0.1:8931 BUILD=fine \
//     WARM=~/surf-gpu-work/wavecheck/warm/lab-fine PROFILES=~/surf-gpu-work/wavecheck/profiles \
//     TN=-0.6,-0.3,0,0.25,0.5,0.75,1,1.15,1.3,1.5,1.7,2,2.3 node lab/lab.js ~/surf-gpu-work/wavecheck/lab/<case>-fine '<spot>?d=<day>&h=<hour>' 2026-12-31T12:00
//
// It opens the beach on the card (GPU=1 CHROME=chrome) with the render kit's chrome.js and the wave lab's
// frozen clock (lipat-lab.js), at the predicted break of the set's highest crest. Then, through the
// page's own GLSL (the material of the `waves` map of waveMaps() in web/ocean.js, which runs unfolded()
// and receiverAt() exactly as the sea does), it draws its own fine height fields from above:
//   track   cross-shore strips at x = XS (default 0,-15,15) from 300 m outside the bank to the sand,
//           every DT s (default .1) for 40 s before to 25 s after the break: every crest is followed,
//           its face (crest to the lowest water ahead of it), its steepest front, whether it breaks
//           (the map's breaking channel) and where; also the page's own waves map (peel along the crest,
//           face along the crest), its lip map (where the lip leaves, jetSection()) and its foam field
//           (gpu/surf.js), the white-water simulation stepped as the page steps it.
//   sets    one fixed point 45 m outside the bank, a full cycle of the set plan (setPlan(): it repeats),
//           every P/24 s: wave by wave heights, sets by the definition of engine/sets.py.
// Writes <outdir>/wavecheck.json (all numbers) and prints a one-line summary.
//
// env  BASE   page server (default http://127.0.0.1:8931)   KIT  the render kit (default ~/surf-gpu-kit/research/lab/render)
//      XS     strip columns in m, DT step in s, BEFORE/AFTER s round the break, DZ strip resolution in m (default .1)
//      PHONE=1 the phone build (touch, coarse maps) instead of the desktop one (fine maps)
//      WARM   shader cache (default ~/surf-gpu-work/wavecheck/warm/wc-<build>), PROFILES (default ~/surf-gpu-work/wavecheck/profiles)
const fs=require('fs'), path=require('path'), os=require('os');
const env=process.env, HOME=os.homedir();
const KIT=env.KIT||path.join(HOME,'surf-gpu-kit/research/lab/render');
env.PROFILES??=path.join(HOME,'surf-gpu-work/wavecheck/profiles');
const K=require(path.join(KIT,'chrome.js')), {chromium}=K.playwright(), lipAt=require(path.join(KIT,'lab/lipat-lab.js'));
const [out,spot,day,hour]=process.argv.slice(2);
if (!out || !spot || !day || !hour) { console.error('usage: wavecheck.js <outdir> <spot> <YYYY-MM-DD> <hour>'); process.exit(1); }
fs.mkdirSync(out,{recursive:true});
const BASE=env.BASE||'http://127.0.0.1:8931', PHONE=!!env.PHONE;
const opt={xs:(env.XS||'0,-15,15').split(',').map(Number),dt:+(env.DT||.1),before:+(env.BEFORE||40),after:+(env.AFTER||25),dz:+(env.DZ||.1),
  spot,day,hour:+hour,setsPerWave:24,calm:!!env.CALM,wait:+(env.WAIT||90),gpuWait:+(env.GPU_WAIT||30)};
const TOTAL=1000*+(env.TIMEOUT||420);   // the whole case; every wait inside the page has its own, shorter limit (WAIT, GPU_WAIT)
const T0=Date.now(), el=()=>+((Date.now()-T0)/1000).toFixed(1);
const THREE_FILE=K.threePath(), THREE=THREE_FILE && fs.readFileSync(THREE_FILE,'utf8');
const golden=env.WARM||path.join(HOME,'surf-gpu-work/wavecheck/warm/wc-'+(PHONE ? 'phone' : 'fine')+'-'+K.MODE);
const {work,root}=K.profile(golden,!!env.COLD);

// Handles on the scene's own objects (as the wave lab's labPatch), and nothing else.
function handles(body){
  const a='  function render(ms) {';
  if (body.split(a).length!==2) throw new Error('wavecheck: anchor not unique, ocean.js changed');
  return body.replace(a,'  window.__lab={T,scene,camera,renderer,uniforms,maps,surf,windSea,lipMesh,get coast(){return coast},get beach(){return beach}};\n'+a);
}

(async()=>{
  const ctx=await chromium.launchPersistentContext(work,{...K.launchOptions(),viewport:PHONE ? {width:390,height:844} : {width:1280,height:720},
    deviceScaleFactor:1,isMobile:PHONE,hasTouch:PHONE,timezoneId:'Europe/Lisbon',locale:'en-GB'});
  const p=ctx.pages()[0]||await ctx.newPage(), log=[];
  // A shader the page has no WGSL for means the branch changed its GLSL after the last translation
  // (research/lab/gpu/wgsl.py): the scene never opens, so the case stops at once instead of waiting.
  let fatal=null;
  const stop=new Promise(res=>{ fatal=res; });
  p.on('console',m=>{ const t=m.text(); if (/^WC /.test(t)) console.log(el()+'s',t.slice(0,300)); else if (['error','warning'].includes(m.type())) log.push(m.type()+': '+t.slice(0,300));
    const miss=t.match(/No WGSL for (\w+)/);
    if (miss) fatal({error:`web/gpu/shaders.json has no translation for program ${miss[1]}: the GLSL of this build changed after its last translation; translate it (research/lab/gpu/wgsl.py) and run again`});
    else if (/^3D view: /.test(t)) fatal({error:'the page gave up on the 3D view: '+t.slice(0,300)}); });
  p.on('pageerror',e=>{ log.push('PAGEERROR '+e.message); console.log(el()+'s PAGEERROR',e.message.slice(0,300)); });
  if (THREE) await p.route('**/three.module.min.js',r=>r.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:THREE}));
  await p.route(/windy\.com|youtube|beachcam/,r=>r.fulfill({contentType:'text/html',body:'<body></body>'}));
  await p.addInitScript(()=>{ window.__lipAt=0; window.__lipAtHalf=-1.6; });
  await p.route('**/index.html*',async r=>{ const res=await r.fetch(); r.fulfill({response:res,body:handles(lipAt(await res.text()))}); });
  await p.addInitScript(()=>localStorage.setItem('surf-profile',JSON.stringify({level:'advanced'})));
  // The page's own day: noon of 31 Dec 2026, the build's clock (build_page.py NOW).
  const target=new Date('2026-12-31T12:00:00+00:00').getTime();
  await p.addInitScript(target=>{ const shift=target-Date.now(), D=Date; class F extends D { constructor(...a){ super(...(a.length ? a : [D.now()+shift])); } static now(){ return D.now()+shift; } } window.Date=F; },target);
  await p.addInitScript(o=>{ window.__wc=o; },opt);
  await p.addInitScript(SHIM);
  await p.addInitScript(PAGE);
  await p.goto(`${BASE}/index.html#/${spot}?d=${day}&h=${hour}`,{waitUntil:'domcontentloaded'});
  let res;
  try { res=await Promise.race([stop,p.waitForFunction('window.__wcResult!==undefined',null,{timeout:TOTAL,polling:500}).then(()=>p.evaluate(()=>window.__wcResult))]); }
  catch(e) { const state=await p.evaluate(()=>window.__wcState?.()).catch(x=>'page did not answer: '+x.message.slice(0,80));
    res={error:`no result within ${TOTAL/1000} s: ${JSON.stringify(state)}`}; }
  if (res?.error) console.log(el()+'s ERROR',res.error.slice(0,600));
  const summary={spot,day,hour:+hour,build:PHONE ? 'phone' : 'fine',adapter:await p.evaluate(()=>window.__adapter??null).catch(()=>null),total_s:el(),...res,errors:log.slice(0,12)};
  fs.writeFileSync(path.join(out,'wavecheck.json'),JSON.stringify(summary));
  console.log(JSON.stringify({out,spot,day,hour,total_s:summary.total_s,error:res?.error,errors:log.slice(0,3)}));
  await Promise.race([ctx.close(),new Promise(r=>setTimeout(r,15000))]);
  K.keep(work,golden,root);
  try { fs.rmSync(work,{recursive:true,force:true}); } catch(_) {}
  process.exit(res && !res.error ? 0 : 2);
})().catch(e=>{ console.log('ERR',e.stack); process.exit(1); });

// ---- in the page ----
// The canvas never presents; animation frames run only until the check holds them (as the wave lab's SHIM).
// Textures that compute passes write (lip sheet, foam field) can be copied out: COPY_SRC only.
function SHIM() {
  const C=window.GPUCanvasContext?.prototype; if (!C) return;
  const cfg=new WeakMap(); let ctx=null;
  const ct=GPUDevice.prototype.createTexture;
  GPUDevice.prototype.createTexture=function(d){ if (d && (d.usage&GPUTextureUsage.STORAGE_BINDING)) d={...d,usage:d.usage|GPUTextureUsage.COPY_SRC}; return ct.call(this,d); };
  const ra=GPU.prototype.requestAdapter;
  GPU.prototype.requestAdapter=async function(o){ const a=await ra.call(this,o); try { const i=a.info||{}; window.__adapter={vendor:i.vendor,architecture:i.architecture,description:i.description}; } catch(_) {} return a; };
  C.configure=function(o){ cfg.set(this,{...o}); ctx=this; };
  C.unconfigure=function(){ cfg.delete(this); };
  C.getConfiguration=function(){ return cfg.get(this)??null; };
  C.getCurrentTexture=function(){
    const o=cfg.get(this), cv=this.canvas; let t=this.__tex;
    if (!t || t.width!==cv.width || t.height!==cv.height) { t?.destroy(); t=this.__tex=o.device.createTexture({size:[cv.width,cv.height],format:o.format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC}); }
    return t;
  };
  const device=()=>ctx && cfg.get(ctx)?.device;
  const raf=window.requestAnimationFrame.bind(window);
  let gate=Promise.resolve(), list=[], armed=false, id=0, hold=false;
  const dead=new Set();
  const arm=()=>{ if (!armed && !hold) { armed=true; gate.then(()=>raf(run)); } };
  const run=ts=>{
    armed=false; if (hold) return;
    const now=list; list=[];
    for (const [i,cb] of now) if (!dead.has(i)) cb(ts);
    dead.clear();
    gate=new Promise(res=>queueMicrotask(()=>{ const d=device(); (d ? d.queue.onSubmittedWorkDone() : Promise.resolve()).then(res); }));
  };
  window.requestAnimationFrame=cb=>{ list.push([++id,cb]); arm(); return id; };
  window.cancelAnimationFrame=i=>{ dead.add(i); };
  window.__wcHold=async()=>{ hold=true; await gate; await device()?.queue.onSubmittedWorkDone(); };
  window.__wcCanvas=()=>({configured:!!ctx,texture:!!ctx?.__tex,frames:id});
  addEventListener('DOMContentLoaded',()=>{
    const scene=document.getElementById('scene'); if (!scene) return;
    const watch=new MutationObserver(()=>{ if (scene.classList.contains('wait') || !ctx?.__tex) return; watch.disconnect(); window.__wcOpen=performance.now(); });
    watch.observe(scene,{attributes:true,attributeFilter:['class']});
  });
}

function PAGE() {
  const o=window.__wc, t0=performance.now(), now=()=>+((performance.now()-t0)/1000).toFixed(2);
  const say=(...a)=>console.log('WC '+a.join(' '));
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const HALF=new Float32Array(65536);
  for (let i=0;i<65536;i++) { const e=(i>>10)&31, m=i&1023, v=e===0 ? m*2**-24 : e===31 ? (m ? NaN : Infinity) : (1+m/1024)*2**(e-15); HALF[i]=i>>15 ? -v : v; }
  const r3=x=>x==null || !Number.isFinite(x) ? null : +x.toFixed(3);
  // Every wait has a limit: a page that no longer matches the rewrites fails fast and says where.
  let stage='loading';
  window.__wcState=()=>({stage,lab:!!window.__lab,open:!!window.__wcOpen,scene:document.getElementById('scene')?.className??null,
    canvas:window.__wcCanvas?.(),lipat:window.__lipAtUsed??null,hash:location.hash,t:now()});
  const timed=(promise,what,s=o.gpuWait)=>Promise.race([promise,new Promise((_,no)=>setTimeout(()=>no(new Error(`${what}: nothing within ${s} s`)),1000*s))]);
  async function until(test,what,s=o.wait) { const end=performance.now()+1000*s; while (!test()) { if (performance.now()>end) throw new Error(`${what}: not within ${s} s`); await sleep(200); } }
  const sstep=(a,b,x)=>{ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };

  // Copy a rectangle of a texture out: Float32 values (rgba32float, 4 per texel) or half floats decoded.
  async function read(dev,tex,{x=0,y=0,w=tex.width,h=tex.height}={}) {
    const half=tex.format==='rgba16float', bpp=half ? 8 : 16, bpr=Math.ceil(w*bpp/256)*256;
    const buf=dev.createBuffer({size:bpr*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const e=dev.createCommandEncoder(); e.copyTextureToBuffer({texture:tex,origin:{x,y}},{buffer:buf,bytesPerRow:bpr},[w,h]); dev.queue.submit([e.finish()]);
    await timed(buf.mapAsync(GPUMapMode.READ),'reading a texture back (mapAsync)');
    const out=new Float32Array(4*w*h), map=buf.getMappedRange();
    for (let r=0;r<h;r++) {
      if (half) { const s=new Uint16Array(map,r*bpr,4*w); for (let i=0;i<4*w;i++) out[4*w*r+i]=HALF[s[i]]; }
      else out.set(new Float32Array(map,r*bpr,4*w),4*w*r);
    }
    buf.unmap(); buf.destroy();
    return out;
  }

  async function main() {
    stage='waiting for the scene (window.__lab from the handles rewrite, then the first drawn frame)';
    await until(()=>window.__lab && window.__wcOpen,'the scene to open');
    stage='holding the render loop';
    await timed(window.__wcHold(),'holding the render loop',o.wait);
    stage='measuring';
    const L=window.__lab, U=L.uniforms, T=L.T, R=L.renderer, dev=R.device, key=L.beach.spot.id;
    const lipat=window.__lipAtUsed||{}, P=2*Math.PI/U.omega.value, k=U.k.value, w=U.omega.value, inc=U.incidence.value;
    const face=U.face.value, g=9.81;
    // CALM=1 (diagnosis only): no forecast wind in the wind sea, to see how much of a face it adds.
    if (o.calm) U.windVelocity.value.set(0,0);
    say('open',now(),'s',key,'face',face.toFixed(2),'P',P.toFixed(2),'pitching',U.pitching.value.toFixed(2),'wave',lipat.wave,'group',lipat.group?.toFixed(3),'shift',lipat.shift?.toFixed(1));
    // ---- the beach under the wave: depth along a line across the shore, in rendered z ----
    const section=breakFrame(L.beach.spot), offset=L.coast.position.z, a=section.facing*Math.PI/180, cs=Math.cos(a), sn=Math.sin(a);
    const bow=x=>bendAt(U.bay.value,U.halfWidth.value,x);
    // Still water depth under rendered (x,z): the bank line d=29 lies at q=offset+bow(x), drawn at z=-29-bow(x).
    const depth=(x,z)=>{ const q=offset-29-z; return U.tide.value-groundAt(section,cs*x+sn*q,-sn*x+cs*q); };
    const shoreAt=x=>{ for (let z=-29-bow(x)-40;z<400;z+=.25) if (!(depth(x,z)>0)) return z; return null; };
    const bankZ=x=>-29-bow(x);
    // ---- strips across the shore through the page's own waves-map program ----
    // The renderer keys a program by the material's shader text and defines alone (shaderKey() and program() in
    // gpu/renderer.js), never by the geometry, the object or the target. So the strips draw with the very material of
    // the mesh that draws maps.waves in waveMaps(): whatever the page can draw, the strips can. maps.parts lists that
    // mesh alone (main until January 2027) or as a [mesh, target] pair (from ship-r7h on); it is found by its target,
    // else by its shader (the one that writes the water's motion after receiverAt()).
    const parts=(L.maps.parts||[]).map(q=>Array.isArray(q) ? {mesh:q[0],target:q[1]} : {mesh:q,target:null});
    const drawsWaves=m=>!!m?.material?.isShaderMaterial && /receiverAt\(/.test(m.material.vertexShader) && /\bmotion\s*=/.test(m.material.vertexShader);
    const wavesPart=parts.find(q=>q.target===L.maps.waves && drawsWaves(q.mesh)) ?? parts.find(q=>drawsWaves(q.mesh));
    if (!wavesPart) throw new Error('the mesh that draws the waves map was not found in maps.parts (waveMaps() changed: '+parts.length+' parts, '+
      parts.map(q=>q.mesh?.material?.type ?? typeof q.mesh).join(',')+')');
    const material=wavesPart.mesh.material;
    // Where the mesh's vertices lie: base z = position.y + this (frame.z+10 in waveMaps()).
    const lift=+(material.vertexShader.match(/vec3 base=vec3\(position\.x,0\.,position\.y\+?(-?[\d.]+)\)/)?.[1] ?? NaN);
    if (!Number.isFinite(lift)) throw new Error('the waves map mesh no longer places its vertices as vec3(position.x,0.,position.y+z0): waveMaps() changed');
    function strip(x0,zFrom,zTo,dz) {
      const n=Math.round((zTo-zFrom)/dz), Lz=n*dz, b=bow(x0), margin=16;
      const b0=zFrom+b-margin, b1=zTo+b+margin, rows=Math.ceil((b1-b0)/(dz/2));
      const geo=new T.PlaneGeometry(3,b1-b0,3,rows); geo.translate(x0,(b0+b1)/2-lift,0);
      const mesh=new T.Mesh(geo,material); mesh.frustumCulled=false;
      const cam=new T.OrthographicCamera(1,-1,Lz/2,-Lz/2,1,81), zc=zFrom+Lz/2;
      cam.position.set(x0,40,zc); cam.up.set(0,0,1); cam.lookAt(x0,0,zc); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const target=new T.WebGLRenderTarget(4,n,{type:T.FloatType});
      return {x0,zFrom,dz,n,z:i=>zFrom+(i+.5)*dz,async draw(){
        R.setRenderTarget(target); R.setClearColor(0,0); R.render(mesh,cam); R.setRenderTarget(null);
        const f=await read(dev,R.picture(target.texture).gpu,{x:1,w:1});
        const y=new Float32Array(n), br=new Float32Array(n), u=new Float32Array(n);
        for (let i=0;i<n;i++) { y[i]=f[4*i]; br[i]=f[4*i+1]; u[i]=f[4*i+2]; }
        return {y,br,u};
      }};
    }
    // phaseAt() of the shader (valid inside d=65, where the offshore path does not apply), and the d where wave n stands.
    // Read from the program the strips draw with: main's has a spread wiggle, from ship-r7h on the crest's plan comes
    // from the bankLine table (crestPlan(), barsAt()). Another form falls back to the straight crest, and says so.
    const phaseBody=material.vertexShader.match(/float phaseAt\(float x, *float d, *float time\) *\{([\s\S]*?)\n\}/)?.[1] ?? '';
    const planned=phaseBody.match(/alongWave\(x,d\+\(([\d.]+)-170\.\*texture2D\(bankLine,vec2\(x\*\.0009765625\+\.5,\.5\)\)\.z\)\*\(1\.-smoothstep\(29\.,([\d.]+?)\.?,d\)\)\)/);
    let phaseKind, phaseAt;
    if (planned && typeof barsAt==='function' && U.bankLine) {
      const range=+planned[1], fade=+planned[2];
      phaseKind='crest plan (bankLine)';
      phaseAt=(x,d,t)=>k*(inc.x*x+inc.y*(d+(range-170*barsAt(U,x,2))*(1-sstep(29,fade,d))-29))+w*(t-2);
    } else if (/spread\*\(\.28\*sin\(x\*\.087\+d\*\.04\) \+ \.12\*sin\(x\*\.28\)\)/.test(phaseBody)) {
      phaseKind='spread wiggle';
      phaseAt=(x,d,t)=>k*(inc.x*x+inc.y*(d-29))+w*(t-2)+inc.z*sstep(0,400,x*x+(d-29)*(d-29))*(.28*Math.sin(x*.087+d*.04)+.12*Math.sin(x*.28));
    } else {
      phaseKind='straight crest (phaseAt() not recognised: crests are labelled less surely)';
      phaseAt=(x,d,t)=>k*(inc.x*x+inc.y*(d-29))+w*(t-2);
    }
    const crestD=(x,n,t)=>{ let d=29+(2*Math.PI*n-w*(t-2)-k*inc.x*x)/(k*inc.y); for (let j=0;j<6;j++) d-=(phaseAt(x,d,t)-2*Math.PI*n)/(k*inc.y); return d; };
    const waveOf=(x,z,t)=>Math.round(phaseAt(x,-(z+bow(x)),t)/(2*Math.PI));
    const L0=g*P*P/(2*Math.PI);
    const info={face,P,k,omega:w,L_bank:2*Math.PI/k,c_bank:w/k,incidence:[inc.x,inc.y,inc.z].map(r3),pitching:r3(U.pitching.value),uneven:r3(U.uneven.value),closing:r3(U.closing.value),
      between:r3(U.between.value),interval:r3(U.interval.value),peelGain:r3(U.peelGain.value),tide:r3(U.tide.value),excursion:r3(U.excursion.value),groupSpeed:r3(U.groupSpeed.value),
      halfWidth:r3(U.halfWidth.value),shelf0:r3(U.shelf.value[0].z),rising:r3(U.rising.value),plan:[...U.setPlan.value],heights:[...U.setHeights.value].map(r3),lipat,
      offset:r3(offset),bow0:r3(bow(0)),L0:r3(L0),phase:phaseKind,program:{part:parts.indexOf(wavesPart),paired:!!wavesPart.target,lift}};
    // Bed along the centre line: depth every 2 m from 300 m out to the sand.
    info.bed=[]; for (let z=bankZ(0)-300;z<bankZ(0)+250;z+=2) { const h=depth(0,z); info.bed.push([r3(z),r3(h)]); if (!(h>0)) break; }
    info.shore0=r3(shoreAt(0));

    // ---- 1. a break followed: from BEFORE s before the predicted break of the set's highest crest to AFTER s after ----
    const tBreak=lipat.wave*P+2+lipat.half, tStart=tBreak-o.before, tEnd=tBreak+o.after;
    const strips=o.xs.map(x=>strip(x,bankZ(x)-300,(shoreAt(x)??bankZ(x)+150)+10,o.dz));
    // The page's waves map (waveMaps(): 384 x 192 m round (0,-16), row 0 seaward) and lip map, and the foam field.
    const wm=L.maps.waves, wcols=wm.width, wrows=wm.height, fr=L.maps.frame;
    const wz=r=>fr.z-fr.depth/2+(r+.5)*fr.depth/wrows, wx=c=>fr.x-fr.width/2+(c+.5)*fr.width/wcols;
    const rowOf=z=>Math.round((z-(fr.z-fr.depth/2))/fr.depth*wrows-.5);
    const r0=Math.max(0,rowOf(bankZ(0)-75)), r1=Math.min(wrows-1,rowOf(bankZ(0)+30)), band=r1-r0+1;
    const frames=[], lipFrames=[], foamFrames=[], Lb=2*Math.PI/k, nTop=lipat.wave;
    // Peel, streamed: per column of the waves map (every 2nd, |x|<=110 m) the first time the crest of the highest wave
    // breaks (breaking channel > .5 within 4 m of it), and its largest face before that.
    const crestZ=(x,t)=>-crestD(x,nTop,t)-bow(x), fw=Math.max(4,Math.min(4.8*face,Lb/3));   // the front face: up to 4 set faces ahead
    const pcols=[]; for (let c=0;c<wcols;c+=2) if (Math.abs(wx(c))<=110) pcols.push({c,x:wx(c),onset:null,face:0,faceAt:null,zOn:null});
    // Lip columns: evenly spread (main), or twice as dense in the middle with lipWarp (lipX() in gpu/lip.js, ship-r7h on).
    const lipCols=L.maps.columns, warp=L.maps.lipWarp ?? 1, lipX=c=>{ const v=2*c/(lipCols-1)-1; return L.maps.lipHalf*v*(warp+(1-warp)*v*v); }, sheetMax={};
    let tm={draw:0,read:0,step:0};
    for (let i=0, t=tStart;t<=tEnd+1e-6;i++, t=tStart+i*o.dt) {
      let a0=performance.now();
      U.clock.value=t; L.windSea.update(); L.surf.update(key);
      await timed(dev.queue.onSubmittedWorkDone(),'the white-water step (surf.update)');
      tm.step+=performance.now()-a0; a0=performance.now();
      const fr_={t:r3(t-tBreak),s:[]};
      for (const s of strips) fr_.s.push(await s.draw());
      tm.draw+=performance.now()-a0; a0=performance.now();
      frames.push(fr_);
      // Round the break: the waves map band (height, breaking), the lip map, the foam field along x=0.
      if (t>=tBreak-14 && t<=tBreak+o.after) {
        const m=await read(dev,R.picture(wm.texture).gpu,{y:r0,h:band}), tt=t-tBreak;
        for (const pc of pcols) {
          const zc=crestZ(pc.x,t); let gmax=0, ymax=-1e9, zy=null;
          for (let r=0;r<band;r++) { const z=wz(r0+r); if (z>=zc-3 && z<=zc+fw) { const q=4*(r*wcols+pc.c); gmax=Math.max(gmax,m[q+1]); if (z<=zc+4 && m[q]>ymax) { ymax=m[q]; zy=z; } } }
          if (pc.onset==null && zy!=null) { let lo=1e9; for (let r=0;r<band;r++) { const z=wz(r0+r); if (z>zy && z<zy+Lb/2) lo=Math.min(lo,m[4*(r*wcols+pc.c)]); } if (lo<1e8 && ymax-lo>pc.face) { pc.face=ymax-lo; pc.faceAt=tt; } }
          if (pc.onset==null && gmax>.5) { pc.onset=tt; pc.zOn=zc; }
        }
        const lp=await read(dev,R.picture(L.maps.lip.texture).gpu);
        const W=new Float32Array(lipCols), Tn=new Float32Array(lipCols), Hl=new Float32Array(lipCols), Nw=new Float32Array(lipCols);
        for (let c=0;c<lipCols;c++) { W[c]=lp[4*c+3]; Tn[c]=lp[4*(lipCols+c)+3]; Hl[c]=lp[4*(2*lipCols+c)]; Nw[c]=lp[4*(2*lipCols+c)+1]; }
        lipFrames.push({t:t-tBreak,W,Tn,Hl,Nw});
        // The simulated sheet (gpu/lip.js): thickness of the flying rows, every 0.2 s from 1 s before to 5 s after the break.
        if (U.pitching.value>0 && tt>=-1 && tt<=5 && Math.abs(tt*5-Math.round(tt*5))<1e-6 && L.surf.sheet) {
          const [pl,,wt]=L.surf.sheet.map(x=>R.picture(x).gpu), Pn=await read(dev,pl), Wn=await read(dev,wt), sc=pl.width, sr=pl.height;
          for (let c=0;c<sc;c++) { const x=lipX(c); if (Math.abs(x)>60) continue;
            const th=[]; for (let r=0;r<sr;r++) { const q=4*(r*sc+c); if (Wn[q+3]>.5 && Wn[q+3]<1.5) th.push(Pn[q+3]); }
            if (th.length<3) continue; th.sort((a,b)=>a-b);
            const Hc=lp[4*(2*lipCols+c)], rec=sheetMax[c]??={max:0,med:0,n:0,H:Hc};
            if (th[th.length-1]>rec.max) { rec.max=th[th.length-1]; rec.med=th[th.length>>1]; rec.n=th.length; rec.H=Hc; rec.t=tt; } }
        }
        const field=U.foamField.value && R.picture(U.foamField.value).gpu;
        if (field && field.width>1) {
          const c0=Math.round((0-(fr.x-fr.width/2))/fr.width*field.width-.5);
          const f=await read(dev,field,{x:c0,w:1});
          const fresh=new Float32Array(field.height), lace=new Float32Array(field.height);
          for (let j=0;j<field.height;j++) { fresh[j]=f[4*j]; lace[j]=f[4*j+1]; }
          foamFrames.push({t:t-tBreak,fresh,lace,rows:field.height});
        }
      }
      tm.read+=performance.now()-a0;
      if (i%100===0) say('step',i,'t',(t-tBreak).toFixed(1),'at',now(),'s');
    }
    say('pass done',now(),'s','step',(tm.step/1000).toFixed(1),'draw',(tm.draw/1000).toFixed(1),'read',(tm.read/1000).toFixed(1));

    // ---- crests in the strips, followed from frame to frame ----
    const smooth=(y,h)=>{ const n=y.length, s=new Float32Array(n); let acc=0; const q=[]; for (let i=0;i<n;i++) { acc+=y[i]; q.push(y[i]); if (q.length>2*h+1) acc-=q.shift(); s[Math.max(0,i-h)]=acc/q.length; } return s; };
    function crestsOf(s,fr) {
      const {y,br,u}=fr, n=y.length, dz=s.dz, ys=smooth(y,Math.round(1/dz)), win=Math.round(Lb/3/dz), out=[];
      for (let i=1;i<n-1;i++) {
        if (!(ys[i]>=ys[i-1] && ys[i]>ys[i+1])) continue;
        let lo=Infinity, hi=Infinity;
        for (let j=Math.max(0,i-win);j<i;j++) lo=Math.min(lo,ys[j]);
        for (let j=i+1;j<Math.min(n,i+win);j++) hi=Math.min(hi,ys[j]);
        if (ys[i]-Math.max(lo,hi)<.12*face) continue;
        // The crest itself (raw) within 1.5 m, then the lowest water ahead (shoreward) before the next rise.
        let c=i; for (let j=Math.max(0,i-Math.round(1.5/dz));j<=Math.min(n-1,i+Math.round(1.5/dz));j++) if (y[j]>y[c]) c=j;
        let tr=c; const end=Math.min(n-1,c+Math.round(Lb/2/dz));
        for (let j=c+1;j<=end;j++) { if (y[j]<y[tr]) tr=j; if (ys[j]>y[tr]+.25*face && j>tr+Math.round(2/dz)) break; }
        // Steepest front between crest and trough over 0.2 m, and the mean front slope over the face.
        let steep=0, at=c; const st=Math.max(1,Math.round(.2/dz));
        for (let j=c;j+st<=tr;j++) { const sl=(y[j]-y[j+st])/(st*dz); if (sl>steep) { steep=sl; at=j; } }
        let lo2=Infinity; for (let j=Math.max(0,c-Math.round(Lb/2/dz));j<c;j++) lo2=Math.min(lo2,y[j]);
        // breaking anywhere from just behind the crest down its front face to the trough ahead (the roller rides the face)
        let brk=0; for (let j=Math.max(0,c-Math.round(1/dz));j<=Math.max(tr,Math.min(n-1,c+Math.round(3/dz)));j++) brk=Math.max(brk,br[j]);
        out.push({z:s.z(c),y:y[c],face:y[c]-y[tr],back:y[c]-lo2,ztr:s.z(tr),ytr:y[tr],steep:Math.atan(steep)*180/Math.PI,steepAt:s.z(at),
          mean:Math.atan((y[c]-y[tr])/Math.max(dz,s.z(tr)-s.z(c)))*180/Math.PI,br:brk,u:u[c]});
      }
      return out;
    }
    // Which wave a crest is: phaseAt() of the shader = 2 pi n near the bank (d<65), d = -(z+bow).
    // Every crest inside d=65 is labelled by its phase; further out (the shelf path, where phaseAt() alone does not
    // hold) it is followed back in time from the first frame where it was labelled.
    const tracks=strips.map(()=>new Map());
    strips.forEach((s,j)=>{
      const per=frames.map(f=>crestsOf(s,f.s[j]).map(c=>({t:f.t,...c})));
      const put=(n,c,front)=>{ if (!tracks[j].has(n)) tracks[j].set(n,[]); const tr=tracks[j].get(n);
        const same=tr.findIndex(r=>r.t===c.t); if (same>=0) { if (c.face>tr[same].face) tr[same]=c; return; } front ? tr.unshift(c) : tr.push(c); };
      // only crests within a fifth of a wavelength of their phase crest: the bumps between crests are not waves
      // (within 4 m or 8% of a wavelength outside the bank, 15% inside it where the bore may run ahead), and only inside d=58
      per.forEach((cs,fi)=>cs.forEach(c=>{ const d=-(c.z+bow(s.x0)); if (d>=58) return; const ph=phaseAt(s.x0,d,c.t+tBreak)/(2*Math.PI), n=Math.round(ph);
        if (Math.abs(ph-n)*Lb<(d>29 ? Math.max(4,.08*Lb) : .15*Lb)) put(n,c,false); }));
      for (let fi=per.length-1;fi>=0;fi--) for (const c of per[fi]) {
        const d=-(c.z+bow(s.x0)); if (d<58) continue;
        let best=null;
        for (const [n,tr] of tracks[j]) { const f0=tr[0], gap=f0.t-c.t; if (gap>o.dt/2 && gap<3.5*o.dt && f0.z-c.z>-4 && f0.z-c.z<4+12*gap && (!best || Math.abs(f0.z-c.z)<best[1])) best=[n,Math.abs(f0.z-c.z)]; }
        if (best) put(best[0],c,true);
      }
    });
    // Per wave: where and when it starts to break (breaking channel > .5 at the crest), its face there, the build-up,
    // the steepest front before it overturns, and the bore after it.
    function waveSummary(x0,tr,n) {
      tr=tr.filter(r=>r.z>bankZ(x0)-320);
      if (tr.length<20) return null;
      const on=tr.findIndex(r=>r.br>.5);
      const crestY=Math.max(...tr.map(r=>r.y));
      const sum={n,frames:tr.length};
      // What the scene means this wave to be at its own bank: face x group x crestRise (groupHeight(), crestRise() in ocean.js).
      { const ph=2*Math.PI*n, lull=U.between.value*(1+.14*Math.cos(.39*ph+x0*.021)), beat=.94+.06*Math.cos(.72*ph+x0*.037);
        let G=1, d=29; for (let it=0;it<3;it++) { const tn=2+(ph-k*inc.y*(d-29))/w, local=tn-2+inc.y*(d-29)/U.groupSpeed.value;
          G=groupHeight(local,w,U.interval.value,U.setPlan.value,U.setHeights.value,lull,beat,T.MathUtils.smoothstep);
          d=29+offshoreShift(U.profileRoller.value.image.data,x0,G); }
        sum.group=r3(G); sum.own_bank=r3(d-29); sum.intended=r3(face*G*crestRise(x0,ph,U.uneven.value,U)); }
      const before=on>0 ? tr.slice(0,on+1) : tr;
      const peak=before.reduce((b,r)=>r.face>b.face ? r : b,before[0]);
      sum.max_face_before_break=r3(peak.face); sum.max_face_at_dz=r3(peak.z-bankZ(x0));
      // The same up to 1 s before it goes white: before a lip leaves. Once it flies, receiverAt() digs the face under it,
      // and the water seen from above drops into that cavity, which would count as a deeper trough.
      const pre=tr.filter(r=>on<0 || r.t<=tr[on].t-1);
      sum.max_face_pre=pre.length ? r3(Math.max(...pre.map(r=>r.face))) : null;
      if (on>=0) {
        const b=tr[on], h=depth(x0,b.z), shore=shoreAt(x0);
        sum.break={t:r3(b.t),z_rel_bank:r3(b.z-bankZ(x0)),face:r3(b.face),crest:r3(b.y),trough:r3(b.ytr),steep_deg:r3(b.steep),mean_front_deg:r3(b.mean),depth:r3(h),H_over_h:r3(b.face/h),
          to_shore:shore!=null ? r3(shore-b.z) : null,beach_slope:shore!=null && h>0 ? r3(h/(shore-b.z)) : null,crest_speed:null};
        // crest speed round the break (m/s)
        const a=tr.find(r=>r.t>=b.t-1.05), c=tr.find(r=>r.t>=b.t-.05);
        if (a && c && c.t>a.t) sum.break.crest_speed=r3((c.z-a.z)/(c.t-a.t));
        // the steepest front in the 2 s before and the 1 s after onset (before the lip hides the face from above)
        sum.steep_before_2s=r3(Math.max(...tr.filter(r=>r.t>=b.t-2 && r.t<=b.t).map(r=>r.steep)));
        sum.steep_after_1s=r3(Math.max(...tr.filter(r=>r.t>=b.t && r.t<=b.t+1).map(r=>r.steep)));
        // build-up: face and mean front slope 50, 100, 150, 200 m outside the break point, as shares of the break face
        sum.build=[25,50,100,150,200].map(dd=>{ const r=tr.filter(q=>q.t<b.t).reduce((best,q)=>Math.abs(q.z-(b.z-dd))<Math.abs((best?.z??1e9)-(b.z-dd)) ? q : best,null);
          return r && Math.abs(r.z-(b.z-dd))<3 ? {out:dd,face:r3(r.face),share:r3(r.face/b.face),front_deg:r3(r.mean),steep_deg:r3(r.steep),depth:r3(depth(x0,r.z))} : {out:dd,face:null}; });
        // bore: face after onset by distance travelled, and where it is down to half
        const after=tr.slice(on).filter(r=>r.t<=b.t+o.after);
        sum.bore=[0,5,10,20,30,40,60,80,100].map(dd=>{ const r=after.find(q=>q.z>=b.z+dd); return r ? [dd,r3(r.face),r3(r.y),r3(depth(x0,r.z))] : [dd,null]; });
        const maxAfter=after.slice(0,40).reduce((m,r)=>Math.max(m,r.face),0);
        const half=after.find((r,i)=>i>5 && r.face<.5*maxAfter);
        sum.bore_peak=r3(maxAfter); sum.bore_half_at=half ? r3(half.z-b.z) : null;
        const Lbk=P*Math.sqrt(g*Math.max(.1,h));
        sum.L_break=r3(Lbk); sum.bore_half_in_L=half ? r3((half.z-b.z)/Lbk) : null;
        sum.white_frames=after.filter(r=>r.br>.5).length;
      }
      return sum;
    }
    const waves=strips.map((s,j)=>{ const out=[]; for (const [n,tr] of tracks[j]) if (typeof n==='number') { const w_=waveSummary(s.x0,tr,n); if (w_) out.push(w_); } return {x:s.x0,bank:r3(bankZ(s.x0)),shore:r3(shoreAt(s.x0)),waves:out.sort((a,b)=>a.n-b.n)}; });
    // A few raw profiles of the highest wave at x0=0, from the strips, for later comparison (every 0.5 s round the break, 0.5 m steps).
    const profiles=[];
    for (const f of frames) if (Math.abs(f.t-Math.round(f.t*2)/2)<1e-6 && f.t>=-12 && f.t<=14) {
      const s=strips[0], y=f.s[0].y, step=Math.round(.5/s.dz), z0=bankZ(0)-60, i0=Math.max(0,Math.round((z0-s.zFrom)/s.dz)), i1=Math.min(s.n,i0+Math.round(140/s.dz));
      const ys=[], gs=[]; for (let i=i0;i<i1;i+=step) { ys.push(r3(y[i])); let g_=0; for (let j=i;j<Math.min(i1,i+step);j++) g_=Math.max(g_,f.s[0].br[j]); gs.push(+g_.toFixed(2)); }
      profiles.push({t:f.t,z0:r3(s.z(i0)),dz:.5,y:ys,br:gs});
    }

    // ---- peel: along the crest of the highest wave, when each column starts to break ----
    const peel={columns:pcols.map(pc=>[r3(pc.x),pc.onset==null ? null : r3(pc.onset),r3(pc.face),pc.zOn==null ? null : r3(pc.zOn-bankZ(pc.x))])};
    // lip map (jetSection()): when the lip leaves (t crosses .26 with a throw weight > .3) along the crest
    peel.lip=[];
    // lip thickness: per column the thickest flying node and the median one at that moment, as shares of the lip map's H
    peel.sheet=Object.entries(sheetMax).map(([c,r])=>[r3(lipX(+c)),r3(r.max/r.H),r3(r.med/r.H),r.n,r3(r.H),r.t]);
    for (let c=0;c<lipCols;c+=2) {
      let leave=null, wmax=0, Hmax=0, wLeave=null;
      for (let i=1;i<lipFrames.length;i++) { const f=lipFrames[i], q=lipFrames[i-1]; if (Math.round(f.Nw[c])!==nTop || Math.round(q.Nw[c])!==nTop) continue; wmax=Math.max(wmax,f.W[c]); Hmax=Math.max(Hmax,f.Hl[c]);
        if (leave==null && f.W[c]>.05 && q.Tn[c]<.26 && f.Tn[c]>=.26 && f.Tn[c]<1) { leave=q.t+(.26-q.Tn[c])/(f.Tn[c]-q.Tn[c])*(f.t-q.t); wLeave=f.W[c]; } }
      // x, when the lip leaves (s from the predicted break), the largest throw weight, H of the throw, the weight as it leaves
      peel.lip.push([r3(lipX(c)),leave==null ? null : r3(leave),r3(wmax),r3(Hmax),r3(wLeave)]);
    }
    // ---- foam along x=0 after the break: fresh and lace at fixed points shoreward of the break ----
    const fz=(j,rows)=>fr.z-fr.depth/2+(j+.5)*fr.depth/rows;
    const brk0=waves[0].waves.find(v=>v.n===nTop)?.break;
    const foam={points:[]};
    if (foamFrames.length && brk0) {
      const rows=foamFrames[0].rows, zb=bankZ(0)+brk0.z_rel_bank;
      for (const dd of [5,15,30,50]) {
        const j=Math.round((zb+dd-(fr.z-fr.depth/2))/fr.depth*rows-.5); if (j<0 || j>=rows) continue;
        const series=foamFrames.map(f=>[r3(f.t),r3(f.fresh[j]),r3(f.lace[j])]);
        // the bore of the highest wave arrives: fresh rises above .5 after its break
        const i0=series.findIndex(s=>s[0]>=brk0.t && s[1]>.5);
        let peakI=i0; if (i0>=0) for (let i=i0;i<series.length && series[i][0]<series[i0][0]+3;i++) if (series[i][1]>series[peakI][1]) peakI=i;
        const pk=i0>=0 ? series[peakI] : null;
        const fall=frac=>{ if (!pk) return null; const s=series.slice(peakI).find(s=>s[1]<frac*pk[1]); return s ? r3(s[0]-pk[0]) : null; };
        foam.points.push({out:dd,z:r3(zb+dd),arrive:i0>=0 ? series[i0][0] : null,peak:pk,fresh_half_s:fall(.5),fresh_tenth_s:fall(.1),
          lace_at_peak:pk?.[2],series:series.filter((_,i)=>i%5===0)});
      }
    }
    foam.life_s=r3(3.4+7.6*sstep(.3,2.3,face));

    // ---- 2. the set rhythm at one point 45 m outside the bank, one whole cycle of the set plan ----
    const d0=29+45, z0=-d0-bow(0), shoal=riseAt(U,0,d0,29);
    const plan=U.setPlan.value, cycle=plan[20] || Math.round(3600/P);
    const probe=strip(0,z0-1,z0+1,.1), per=o.setsPerWave, ts=[];
    const tA=Math.ceil((tEnd+30)/P)*P;   // start on a crest count so a cycle closes
    let a1=performance.now();
    for (let i=0;i<cycle*per;i++) {
      const t=tA+i*P/per; U.clock.value=t;
      const f=await probe.draw(); ts.push(f.y[10]);
    }
    say('sets pass',((performance.now()-a1)/1000).toFixed(1),'s',cycle,'waves');
    // One wave per period, as the scene makes them: the samples are P/per apart, so crest k lies in the same column
    // of every period. Its window is one period round that column; its height is the crest minus the lowest water in
    // the three quarters of a period before it (the trough in front of it). Zero crossings alone are fooled by a long
    // flat trough near the mean level with ripples on it: they split it into waves of a few centimetres.
    const col=new Float64Array(per); ts.forEach((v,i)=>{ col[i%per]+=v; });
    const ph=col.indexOf(Math.max(...col)), byPeriod=[];
    for (let c=ph;c+per/2<ts.length;c+=per) {
      let top=c; for (let i=Math.max(0,c-per/2);i<Math.min(ts.length,c+per/2);i++) if (ts[i]>ts[top]) top=i;
      let low=Infinity; for (let i=Math.max(0,top-Math.round(.75*per));i<top;i++) low=Math.min(low,ts[i]);
      if (top-Math.round(.75*per)>=0) byPeriod.push({t:top*P/per,dur:P,H:(ts[top]-low)/shoal});
    }
    // zero down-crossing waves, for comparison: a trough, then the crest behind it
    const mean=ts.reduce((s,v)=>s+v,0)/ts.length, wavesT=[];
    let last=null, lo=Infinity, hi=-Infinity, prevTrough=null;
    for (let i=1;i<ts.length;i++) {
      const v=ts[i]-mean, u_=ts[i-1]-mean;
      if (u_>=0 && v<0) { if (last!=null) wavesT.push({t:last,dur:(i-last)*P/per,hi,lo}); last=i; hi=-Infinity; lo=Infinity; }
      hi=Math.max(hi,ts[i]); lo=Math.min(lo,ts[i]);
    }
    // a wave's height: its crest minus the trough before it (the trough ahead of the crest when it reaches the bank)
    const crossings=wavesT.map(q=>({t:q.t*P/per,dur:q.dur,H:(q.hi-q.lo)/shoal}));
    const hs=byPeriod;
    const sets={d0,shoal:r3(shoal),samples:ts.length,cycle,waves:hs.length,period_mean:r3(P),
      heights:hs.map(q=>r3(q.H/face)),
      crossings:{waves:crossings.length,period_mean:r3(crossings.reduce((s,q)=>s+q.dur,0)/crossings.length),below_tenth:crossings.filter(q=>q.H<.1*face).length}};
    // engine/sets.py: main set wave >= .85 face; a set is two or more with at most two smaller waves between neighbours
    const big=hs.map(q=>q.H>=.85*face);
    const found=[]; let run=[];
    hs.forEach((q,i)=>{ if (big[i]) { if (run.length && i-run[run.length-1]>3) { if (run.length>1) found.push([run[0],run[run.length-1]]); run=[]; } run.push(i); } });
    if (run.length>1) found.push([run[0],run[run.length-1]]);
    const starts=found.map(([a])=>hs[a].t), waits=starts.slice(1).map((s,i)=>(s-starts[i])/60);
    // wrap the cycle: the last set to the first one of the next cycle
    if (starts.length>1) waits.push((starts[0]+cycle*P-starts[starts.length-1])/60);
    const sorted=[...waits].sort((a,b)=>a-b), pct=q=>sorted.length ? sorted[Math.min(sorted.length-1,Math.floor(q*sorted.length))] : null;
    const inSet=new Set(); found.forEach(([a,b])=>{ for (let i=a;i<=b;i++) inSet.add(i); });
    const setWaves=found.map(([a,b])=>{ let n=0; for (let i=a;i<=b;i++) if (big[i]) n++; return n; });
    const small=hs.filter((q,i)=>!inSet.has(i) && q.H>=Math.max(.5*face,.6));
    const setH=hs.filter((q,i)=>inSet.has(i) && big[i]).map(q=>q.H);
    Object.assign(sets,{sets:found.length,wait_mean_min:r3(waits.reduce((s,v)=>s+v,0)/Math.max(1,waits.length)),wait_p10:r3(pct(.1)),wait_p90:r3(pct(.9)),
      waves_per_set:r3(setWaves.reduce((s,v)=>s+v,0)/Math.max(1,setWaves.length)),set_face_mean:r3(setH.reduce((s,v)=>s+v,0)/Math.max(1,setH.length)),set_face_max:r3(Math.max(...setH)),
      small_face_mean:small.length ? r3(small.reduce((s,q)=>s+q.H,0)/small.length) : null,small_count:small.length,small_every_s:small.length ? r3(cycle*P/small.length) : null,
      below_half:hs.filter(q=>q.H<.5*face).length,biggest_per_hour:r3(Math.max(...hs.map(q=>q.H))),
      share_big:r3(big.filter(Boolean).length/hs.length),waits:waits.map(r3),set_sizes:setWaves});
    // The scene's own shoaling (riseAt(): share of the height at the bank) outside the bank of the highest wave, by metres out.
    { const ob=29+(lipat.shift??0); sets.designed_shoal=[0,25,50,100,150,200].map(dd=>[dd,r3(riseAt(U,0,ob+dd,ob)),r3(depth(0,-(ob+dd)-bow(0)))]); }
    // The track of the highest wave at each strip, every 0.5 s: t, crest z from the bank, crest y, face, steepest front, breaking.
    const topTracks=strips.map((s_,j)=>(tracks[j].get(nTop)||[]).filter(r=>Math.abs(r.t*2-Math.round(r.t*2))<1e-6).map(r=>[r3(r.t),r3(r.z-bankZ(s_.x0)),r3(r.y),r3(r.face),r3(r.steep),r3(r.br)]));
    return {topTracks,timing:{total_s:now(),step_s:r3(tm.step/1000),draw_s:r3(tm.draw/1000),read_s:r3(tm.read/1000)},info,waves,profiles,peel,foam,sets};
  }
  addEventListener('DOMContentLoaded',()=>{ main().then(r=>{ window.__wcResult=r; },e=>{ window.__wcResult={error:e.message+' :: '+JSON.stringify(window.__wcState())+' :: '+(e.stack||'').split('\n').slice(1,4).join(' | ')}; }); });
}
