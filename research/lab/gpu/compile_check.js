#!/usr/bin/env node
// What a graphics card without a shader cache has to compile, measured: each heavy program of web/gpu/shaders.json
// is drawn once in a fresh headless Chrome on SwiftShader (that is when SwiftShader compiles it to machine code),
// and the peak memory of Chrome's GPU process is watched meanwhile.
//
// Why: the loop guard in engine/ocean_check.js counts the WGSL of the largest loop with every call written out.
// It missed a cliff on 31 Dec 2026: one ternary in spillDepth(), inlined six times in each pass of the heap's
// loop, took the heap from 24 s / 338 MB to 69 s / 932 MB, while the loop grew by 2.6 K (68.6 to 71.2 K) and
// the number of if blocks in it stayed the same (193 and 192). Only a compile shows it.
//
// Needs Chrome with SwiftShader and Playwright for node (NODE_PATH pointing at its node_modules). Takes about
// 1 to 2 minutes. Run it when the ship branch is put together, after the shaders are translated; it is not part
// of the page gate. It fails when a program takes more than COMPILE_MB (400) in the GPU process; the seconds
// depend on the load of the machine and are only written down. Every result is appended to
// research/lab/gpu/compile_times.jsonl with the commit.
//
//   node research/lab/gpu/compile_check.js                    the heavy programs of web/gpu/shaders.json
//   node research/lab/gpu/compile_check.js other/shaders.json [key,key,...]
//   COMPILE_MB=400 CHROME=/usr/bin/google-chrome NODE_PATH=... node research/lab/gpu/compile_check.js
//   COMPILE_JOBS=4 node research/lab/gpu/compile_check.js     four programs at a time, each in a process and a Chrome of its own.
//                                                             On a busy machine a look every 150 ms can come late, so the kernel's own
//                                                             high-water mark (VmHWM) counts too
//
// On a Mac (darwin): Chrome gives the SwiftShader adapter only without the three Vulkan flags, and ps and footprint
// take the place of /proc. The larger of the two counts: ps misses what macOS has compressed on a busy machine, and
// footprint misses part of what the compiler holds. Held against the container's numbers in compile_times.jsonl, the same
// 28 programs of four builds (156 to 270 MB there) read 8 to 106 MB higher here (1 Jan 2027), never lower; the heap before
// and after the cliff above read 389 and 883 MB, for 338 and 932 there. So the limit of 400 MB holds here too: a program
// a little over it on a Mac may still pass in the container, and the container has the last word on that one. The loop
// is counted from the text and is the same on both. Results from a Mac go to COMPILE_LOG if that is set, not into
// compile_times.jsonl, which is the container's.
"use strict";
const fs=require('fs'), path=require('path'), {execFileSync,spawn}=require('child_process');
const mac=process.platform==='darwin', jobs=+(process.env.COMPILE_JOBS||1), beside=process.env.COMPILE_BESIDE==='1';      // beside: one of several at a time
const root=path.join(__dirname,'../../..');
const file=path.resolve(process.argv[2]||path.join(root,'web/gpu/shaders.json'));
const programs=JSON.parse(fs.readFileSync(file,'utf8'));
const gate=+(process.env.COMPILE_MB||400), kill=2500, log=process.env.COMPILE_LOG||(mac ? null : path.join(__dirname,'compile_times.jsonl'));
const chrome=process.env.CHROME||['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>fs.existsSync(p));

// The loop guard's measure (engine/ocean_check.js): the largest loop in characters of WGSL, every call written out.
function loopSize(code) {
  const body={}, block=(t,i)=>{ let depth=1, j=i; while (depth && j<t.length) { const c=t[j++]; if (c==='{') depth++; else if (c==='}') depth--; } return t.slice(i,j-1); };
  for (const m of code.matchAll(/\nfn (\w+)\([^{]*\{/g)) body[m[1]]=block(code,m.index+m[0].length);
  const names=Object.keys(body), calls=t=>names.map(g=>[g,(t.match(new RegExp('(?<![\\w.])'+g+'\\(','g'))||[]).length]).filter(x=>x[1]);
  const size={}, visit=f=>{ if (f in size) return; size[f]=body[f].length; for (const [g,n] of calls(body[f])) if (g!==f) { visit(g); size[f]+=n*size[g]; } };
  names.forEach(visit);
  let loop=0;
  for (const f of names) for (const m of body[f].matchAll(/\bloop\s*\{/g)) {
    const t=block(body[f],m.index+m[0].length); let s=t.length;
    for (const [g,n] of calls(t)) s+=n*size[g];
    loop=Math.max(loop,s);
  }
  return loop;
}
// Heavy: 40 K of vertex WGSL, or a loop of 40 K. Everything else compiles in a second or two.
const keys=process.argv[3] ? process.argv[3].split(',') : Object.keys(programs).filter(k=>programs[k]?.vertex?.code
  && (programs[k].vertex.code.length>=40000 || loopSize(programs[k].vertex.code)>=40000));

function tree(top) {
  const kids={};
  for (const p of fs.readdirSync('/proc')) { if (!/^\d+$/.test(p)) continue;
    try { const s=fs.readFileSync(`/proc/${p}/stat`,'utf8'); (kids[+s.slice(s.lastIndexOf(')')+2).split(' ')[1]]??=[]).push(+p); } catch {} }
  const out=[], stack=[top]; while (stack.length) { const p=stack.pop(); out.push(p); stack.push(...(kids[p]||[])); } return out;
}
const gpuProcesses=()=>tree(process.pid).filter(p=>{ try { return fs.readFileSync(`/proc/${p}/cmdline`,'utf8').includes('--type=gpu-process'); } catch { return false; } });
const rss=p=>{ try { return +fs.readFileSync(`/proc/${p}/status`,'utf8').match(/VmRSS:\s+(\d+)/)[1]/1024; } catch { return 0; } };
const highest=p=>{ try { return +fs.readFileSync(`/proc/${p}/status`,'utf8').match(/VmHWM:\s+(\d+)/)[1]/1024; } catch { return 0; } };
// The same on a Mac, from one ps.
function macMemory(top) {
  const rows=execFileSync('ps',['-axo','pid=,ppid=,rss=,command='],{encoding:'utf8',maxBuffer:1e8}).split('\n').map(l=>l.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)/)).filter(Boolean);
  const mine=new Set([top]); let n;
  do { n=mine.size; for (const [,p,parent] of rows) if (mine.has(+parent)) mine.add(+p); } while (mine.size>n);
  return rows.filter(([,p,,,command])=>mine.has(+p) && command.includes('--type=gpu-process')).map(([,p,,kb])=>[+p,kb/1024]);
}
const gpuMemory=()=>mac ? macMemory(process.pid) : gpuProcesses().map(p=>[p,rss(p)]);
// The most a process of the Mac ever held, in MB, compressed memory included.
function footprint(p) {
  const m=execFileSync('footprint',['-p',String(p)],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).match(/phys_footprint_peak: ([\d.]+) (KB|MB|GB)/);
  return m[1]*{KB:1/1024,MB:1,GB:1024}[m[2]];
}

// In the page: build the bind groups the program declares, its pipeline, and draw one triangle.
async function draw([vc,fc,inputs,mac]) {
  const a=await navigator.gpu.requestAdapter(), L=a.limits;
  if (mac && a.info.architecture!=='swiftshader') return {err:'not SwiftShader: '+a.info.vendor+' '+a.info.architecture};
  const dev=await a.requestDevice({requiredLimits:{maxInterStageShaderVariables:L.maxInterStageShaderVariables,maxVertexAttributes:L.maxVertexAttributes,
    maxVertexBuffers:L.maxVertexBuffers,maxSampledTexturesPerShaderStage:L.maxSampledTexturesPerShaderStage,maxSamplersPerShaderStage:L.maxSamplersPerShaderStage}});
  let lost=null; dev.lost.then(i=>lost=i.message||'lost');
  const groups={};
  for (const [code,vis] of [[vc,GPUShaderStage.VERTEX],[fc||'',GPUShaderStage.FRAGMENT]])
    for (const m of code.matchAll(/@binding\((\d+)\)\s*@group\((\d+)\)\s*var(<[^>]*>)?\s*(\w+)\s*:\s*([^;]+);/g)) {
      const [,bi,g,space,,type]=m; (groups[g]??={})[bi]??={type:type.trim(),space,vis:0}; groups[g][bi].vis|=vis; }
  const layouts=[], binds=[], view=(size,format,o={})=>dev.createTexture({size,format,usage:GPUTextureUsage.TEXTURE_BINDING,...o});
  for (const g of Object.keys(groups).map(Number).sort((x,y)=>x-y)) {
    const entries=[], res=[];
    for (const [bi,e] of Object.entries(groups[g])) {
      const binding=+bi, visibility=e.vis, t=e.type;
      if (e.space?.includes('uniform')) { entries.push({binding,visibility,buffer:{type:'uniform'}}); res.push({binding,resource:{buffer:dev.createBuffer({size:65536,usage:GPUBufferUsage.UNIFORM})}}); }
      else if (e.space?.includes('storage')) { const ro=!e.space.includes('read_write'); entries.push({binding,visibility:ro ? visibility : visibility&~GPUShaderStage.VERTEX,buffer:{type:ro ? 'read-only-storage' : 'storage'}}); res.push({binding,resource:{buffer:dev.createBuffer({size:1<<20,usage:GPUBufferUsage.STORAGE})}}); }
      else if (t==='sampler') { entries.push({binding,visibility,sampler:{type:'filtering'}}); res.push({binding,resource:dev.createSampler({magFilter:'linear'})}); }
      else if (t==='sampler_comparison') { entries.push({binding,visibility,sampler:{type:'comparison'}}); res.push({binding,resource:dev.createSampler({compare:'less'})}); }
      else if (t.startsWith('texture_depth_2d')) { entries.push({binding,visibility,texture:{sampleType:'depth'}}); res.push({binding,resource:view([4,4],'depth32float').createView()}); }
      else if (t.startsWith('texture_2d_array')) { entries.push({binding,visibility,texture:{sampleType:'float',viewDimension:'2d-array'}}); res.push({binding,resource:view([4,4,2],'rgba8unorm').createView({dimension:'2d-array'})}); }
      else if (t.startsWith('texture_3d')) { entries.push({binding,visibility,texture:{sampleType:'float',viewDimension:'3d'}}); res.push({binding,resource:view([4,4,4],'rgba8unorm',{dimension:'3d'}).createView()}); }
      else if (t.startsWith('texture_2d')) { entries.push({binding,visibility,texture:{sampleType:'float'}}); res.push({binding,resource:view([4,4],'rgba8unorm').createView()}); }
      else return {err:'unknown binding '+t};
    }
    while (layouts.length<g) { layouts.push(dev.createBindGroupLayout({entries:[]})); binds.push(null); }
    const l=dev.createBindGroupLayout({entries}); layouts.push(l); binds.push(dev.createBindGroup({layout:l,entries:res}));
  }
  let targets=1;
  if (fc) { const r=fc.match(/@fragment[\s\S]*?->\s*(@location\(\d+\)\s*)?(\w+)/); if (r && !r[1]) { const s=fc.match(new RegExp('struct\\s+'+r[2]+'\\s*\\{[^}]*\\}')); if (s) targets=(s[0].match(/@location/g)||[]).length; } }
  const pre='diagnostic(off,derivative_uniformity);\n';
  dev.pushErrorScope('validation');
  const pipe=await dev.createRenderPipelineAsync({layout:dev.createPipelineLayout({bindGroupLayouts:layouts}),
    vertex:{module:dev.createShaderModule({code:pre+vc}),entryPoint:'main',buffers:inputs.length ? [{arrayStride:16*inputs.length,
      attributes:inputs.map(([,loc,size],i)=>({shaderLocation:loc,offset:16*i,format:size===1 ? 'float32' : 'float32x'+size}))}] : []},
    ...(fc ? {fragment:{module:dev.createShaderModule({code:pre+fc}),entryPoint:'main',targets:Array.from({length:Math.max(1,targets)},()=>({format:'rgba16float'}))}} : {}),
    depthStencil:{format:'depth24plus',depthCompare:'less',depthWriteEnabled:true}}).catch(e=>e);
  if (pipe instanceof Error) return {err:'pipeline '+pipe.message.slice(0,200)};
  const target=(format,o)=>dev.createTexture({size:[64,64],format,usage:GPUTextureUsage.RENDER_ATTACHMENT}).createView(o);
  const enc=dev.createCommandEncoder(), pass=enc.beginRenderPass({
    colorAttachments:Array.from({length:fc ? Math.max(1,targets) : 0},()=>({view:target('rgba16float'),loadOp:'clear',storeOp:'store'})),
    depthStencilAttachment:{view:target('depth24plus'),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}});
  pass.setPipeline(pipe); binds.forEach((b,i)=>b && pass.setBindGroup(i,b));
  if (inputs.length) pass.setVertexBuffer(0,dev.createBuffer({size:4096,usage:GPUBufferUsage.VERTEX}));
  pass.draw(3); pass.end(); dev.queue.submit([enc.finish()]); await dev.queue.onSubmittedWorkDone();
  const e=await dev.popErrorScope();
  return {err:e ? e.message.slice(0,200) : null,lost};
}

// Several at a time: this file again for each program, the longest loops first.
async function together() {
  const size=Object.fromEntries(keys.map(k=>[k,programs[k]?.vertex ? loopSize(programs[k].vertex.code) : 0])), waiting=[...keys].sort((a,b)=>size[b]-size[a]);
  let bad=0;
  await Promise.all(Array.from({length:jobs},async()=>{
    for (let key; (key=waiting.shift());) await new Promise(done=>{
      let out='';
      const child=spawn(process.execPath,[__filename,file,key],{env:{...process.env,COMPILE_JOBS:'1',COMPILE_BESIDE:'1'},stdio:['ignore','pipe','pipe']});
      for (const s of [child.stdout,child.stderr]) s.on('data',d=>{ out+=d; });
      child.on('close',code=>{ if (code) bad++; console.log(out.trimEnd().replace(/\n[^\n]*heavy programs compile within[^\n]*$/,'')||`${key} exit ${code}`); done(); });
    });
  }));
  console.log(bad ? `${bad} of ${keys.length} programs over ${gate} MB or failing` : `All ${keys.length} heavy programs compile within ${gate} MB`);
  process.exit(bad ? 1 : 0);
}

(async()=>{
  let chromium;
  for (const name of ['playwright','playwright-core']) try { chromium??=require(name).chromium; } catch {}
  if (!chromium || !chrome) { console.log(chromium ? 'No Chrome found: set CHROME' : 'No Playwright for node: set NODE_PATH to a node_modules that has it'); process.exit(1); }
  if (jobs>1 && keys.length>1) return together();
  let commit='';
  try { commit=execFileSync('git',['-C',path.dirname(file),'rev-parse','--short=12','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim(); } catch {}
  const source=programs.source||'', rows=[];
  for (const key of keys) {
    const prog=programs[key]; if (!prog?.vertex) { console.log(key,'missing'); rows.push({ok:false}); continue; }
    const browser=await chromium.launch({executablePath:chrome,headless:true,args:['--headless=new','--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader',
      '--enable-unsafe-swiftshader',...(mac ? [] : ['--enable-features=Vulkan','--use-vulkan=swiftshader','--use-angle=vulkan']),'--no-sandbox','--disable-gpu-watchdog']});
    let peak=0, killed=false;
    // Over 2.5 GB it is killed at once: the machine is shared.
    const watch=setInterval(()=>{ for (const [p,r] of gpuMemory()) { peak=Math.max(peak,r); if (r>kill && !killed) { killed=true; try { process.kill(p,'SIGKILL'); } catch {} } } },150);
    const t0=Date.now(); let res;
    try {
      const page=await browser.newPage();
      await page.route('http://127.0.0.1:1/x',r=>r.fulfill({contentType:'text/html',body:'<p>x'})); await page.goto('http://127.0.0.1:1/x');
      res=await page.evaluate(draw,[prog.vertex.code,prog.fragment?.code||null,prog.vertex.inputs||[],mac]);
      if (mac) for (const [p,r] of macMemory(process.pid)) peak=Math.max(peak,r,footprint(p));
      else if (beside) for (const p of gpuProcesses()) peak=Math.max(peak,highest(p));
    } catch (e) { res={err:'crash '+String(e.message).slice(0,120)}; }
    clearInterval(watch);
    try { await browser.close(); } catch {}
    const row={date:new Date().toISOString(),commit,source,key,vertexKB:+(prog.vertex.code.length/1024).toFixed(1),loopK:+(loopSize(prog.vertex.code)/1000).toFixed(1),
      s:+((Date.now()-t0)/1000).toFixed(1),peakMB:Math.round(peak),killed,err:res?.err||res?.lost||(peak ? null : 'memory not measured')};
    if (mac) row.platform='darwin';
    row.ok=!row.killed && !row.err && row.peakMB<=gate;
    rows.push(row); if (log) fs.appendFileSync(log,JSON.stringify(row)+'\n');
    console.log(`${key.padEnd(15)} loop ${String(row.loopK).padStart(5)} K  ${String(row.s).padStart(6)} s  ${String(row.peakMB).padStart(5)} MB  ${row.ok ? 'ok' : row.err || (row.killed ? 'killed' : 'over '+gate+' MB')}`);
  }
  const bad=rows.filter(r=>!r.ok);
  console.log(bad.length ? `${bad.length} of ${rows.length} programs over ${gate} MB or failing` : `All ${rows.length} heavy programs compile within ${gate} MB`);
  process.exit(bad.length ? 1 : 0);
})();
