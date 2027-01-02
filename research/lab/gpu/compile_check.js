#!/usr/bin/env node
// Can a computer without a graphics card compile the 3D scene? Draws the heavy programs of web/gpu/shaders.json,
// each in a fresh Chrome on SwiftShader, and fails when its GPU process took more than COMPILE_MB of memory.
// The loop guard in engine/ocean_check.js does not see everything: one more ternary in a function that a loop
// calls six times once took a program from 338 to 932 MB.
//
//   node research/lab/gpu/compile_check.js [key ...]     takes minutes, needs Chrome and Playwright for node (NODE_PATH)
"use strict";
const fs=require('fs'), path=require('path'), {execFileSync}=require('child_process'), {chromium}=require('playwright');
const web=path.join(__dirname,'../../../web/gpu/'), {wgsl}=require(web+'renderer.js'), {parts,programs}=JSON.parse(fs.readFileSync(web+'shaders.json','utf8'));
const {platform}=process, limit=+process.env.COMPILE_MB || {darwin:375,win32:500}[platform] || 400;    // the same program reads lower on a Mac, higher on Windows
const HEAVY=40000;      // characters of vertex WGSL, the rest compiles in a second or two

// The most memory a process ever held, in MB.
function peak(pid) {
  const run=(...command)=>execFileSync(command[0],command.slice(1),{encoding:'utf8'});
  if (platform==='win32') return run('powershell','-NoProfile','-Command',`(Get-Process -Id ${pid}).PeakPagedMemorySize64`)/2**20;
  if (platform==='darwin') { const [,n,unit]=run('footprint','-p',String(pid)).match(/phys_footprint_peak: ([\d.]+) (KB|MB|GB)/); return n*{KB:1/1024,MB:1,GB:1024}[unit]; }
  return fs.readFileSync(`/proc/${pid}/status`,'utf8').match(/VmHWM:\s+(\d+)/)[1]/1024;
}

// In the page: one triangle, with empty textures and uniforms.
async function draw(stages) {
  const adapter=await navigator.gpu.requestAdapter();
  if (adapter?.info.architecture!=='swiftshader') return 'this Chrome has no SwiftShader adapter';
  const device=await adapter.requestDevice();
  device.pushErrorScope('validation');
  const target=format=>device.createTexture({size:[64,64],format,usage:GPUTextureUsage.RENDER_ATTACHMENT}).createView();
  const texture=kind=>device.createTexture({size:[4,4,kind===3 ? 2 : 1],format:['rgba8unorm','depth32float','rgba32float','rgba8unorm'][kind],usage:GPUTextureUsage.TEXTURE_BINDING})
    .createView({dimension:kind===3 ? '2d-array' : '2d'});
  const groups=stages.map(({at,size,textures},i)=>{
    const visibility=[GPUShaderStage.VERTEX,GPUShaderStage.FRAGMENT][i], entries=[], resources=[];
    const bind=(binding,layout,resource)=>{ entries.push({binding,visibility,...layout}); resources.push({binding,resource}); };
    if (at>=0) bind(at,{buffer:{}},{buffer:device.createBuffer({size,usage:GPUBufferUsage.UNIFORM})});
    for (const [,binding,sampler,kind] of textures) {
      bind(binding,{texture:{sampleType:['float','depth','unfilterable-float','float'][kind],viewDimension:kind===3 ? '2d-array' : '2d'}},texture(kind));
      bind(sampler,{sampler:{type:['filtering','comparison','non-filtering','filtering'][kind]}},device.createSampler(kind===1 ? {compare:'less'} : {}));
    }
    const layout=device.createBindGroupLayout({entries});
    return {layout,group:device.createBindGroup({layout,entries:resources})};
  });
  const [vertex,fragment]=stages.map(s=>({module:device.createShaderModule({code:'diagnostic(off,derivative_uniformity);\n'+s.code}),entryPoint:'main'})), {inputs}=stages[0];
  const pipeline=await device.createRenderPipelineAsync({layout:device.createPipelineLayout({bindGroupLayouts:groups.map(g=>g.layout)}),
    vertex:{...vertex,buffers:inputs.length ? [{arrayStride:16*inputs.length,attributes:inputs.map(([,shaderLocation,size],i)=>({shaderLocation,offset:16*i,format:size===1 ? 'float32' : 'float32x'+size}))}] : []},
    fragment:{...fragment,targets:[{format:'rgba16float'}]},depthStencil:{format:'depth24plus',depthCompare:'less',depthWriteEnabled:true}}).catch(e=>e);
  if (pipeline instanceof Error) return pipeline.message;
  const encoder=device.createCommandEncoder(), pass=encoder.beginRenderPass({colorAttachments:[{view:target('rgba16float'),loadOp:'clear',storeOp:'store'}],
    depthStencilAttachment:{view:target('depth24plus'),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}});
  pass.setPipeline(pipeline);
  groups.forEach((g,i)=>pass.setBindGroup(i,g.group));
  if (inputs.length) pass.setVertexBuffer(0,device.createBuffer({size:4096,usage:GPUBufferUsage.VERTEX}));
  pass.draw(3);
  pass.end();
  device.queue.submit([encoder.finish()]);
  await device.queue.onSubmittedWorkDone();
  return (await device.popErrorScope())?.message;
}

async function check(key) {
  const stages=['vertex','fragment'].map(s=>({...programs[key][s],code:wgsl(parts,programs[key][s])})), start=Date.now();
  const browser=await chromium.launch({...process.env.CHROME ? {executablePath:process.env.CHROME} : {channel:'chrome'},args:['--enable-unsafe-webgpu','--use-webgpu-adapter=swiftshader',
    '--enable-unsafe-swiftshader','--no-sandbox','--disable-gpu-watchdog',...platform==='linux' ? ['--enable-features=Vulkan','--use-vulkan=swiftshader','--use-angle=vulkan'] : []]});
  let error, memory=0;
  try {
    const page=await browser.newPage();
    await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:''}));
    await page.goto('http://localhost/');       // WebGPU needs a secure page
    error=await page.evaluate(draw,stages);
    const {processInfo}=await (await browser.newBrowserCDPSession()).send('SystemInfo.getProcessInfo');
    memory=peak(processInfo.find(p=>p.type==='GPU').id);
    if (memory>limit) error??=`over ${limit} MB`;
  } catch (e) { error=e.message; }
  await browser.close();
  console.log(`${key.padEnd(15)} ${((Date.now()-start)/1000).toFixed(1).padStart(6)} s ${memory.toFixed(0).padStart(5)} MB  ${error ? 'FAIL '+error.slice(0,300) : 'ok'}`);
  return !error;
}

(async()=>{
  const named=process.argv.slice(2), keys=named.length ? named : Object.keys(programs).filter(k=>wgsl(parts,programs[k].vertex).length>HEAVY);
  let failed=0;
  for (const key of keys) if (!await check(key)) failed++;
  console.log(failed ? `${failed} of ${keys.length} programs failed` : `All ${keys.length} programs compile within ${limit} MB`);
  process.exit(failed || !keys.length ? 1 : 0);
})();
