// The 3D scene on WebGPU: the part of THREE.WebGLRenderer that web/ocean.js uses. three.js keeps the scene graph,
// cameras, geometry and maths. shaders.json is the GLSL of the scene, translated by research/lab/gpu/wgsl.py.
//
// Pictures are drawn bottom row first, as WebGL does, so that every shader finds what it expects in gl_FragCoord,
// dFdy and the pictures of earlier passes. Only the last copy, to the canvas, turns them over.

const FLOAT=1015, FORMAT={1023:['rgba8unorm',4],1028:['r8unorm',1],1030:['rg8unorm',2]}, HALF=1016;
const WRAP={1000:'repeat',1001:'clamp-to-edge',1002:'mirror-repeat'};
const LINEAR=new Set([1006,1007,1008]), MIPPED=new Set([1004,1005,1007,1008]);
const FACTOR={200:'zero',201:'one',202:'src',203:'one-minus-src',204:'src-alpha',205:'one-minus-src-alpha',206:'dst-alpha',207:'one-minus-dst-alpha',208:'dst',209:'one-minus-dst'};
const RING=1<<21;

// The same 53-bit hash (cyrb53) as key() in wgsl.py, of the GLSL without comments and whitespace.
export function shaderKey(vertex,fragment,defines) {
  const bare=s=>s.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,'').replace(/\s/g,'');
  const text=bare(vertex)+'\0'+bare(fragment)+'\0'+JSON.stringify(defines);
  let a=0xdeadbeef, b=0x41c6ce57;
  for (let i=0;i<text.length;i++) {
    const c=text.charCodeAt(i);
    a=Math.imul(a^c,2654435761);
    b=Math.imul(b^c,1597334677);
  }
  a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);
  b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);
  return (4294967296*(2097151&b)+(a>>>0)).toString(16);
}

// The WGSL of a stage, from the parts that share() in wgsl.py made. Each part counts its own names from 0, here all
// are counted through: no name may mean two things.
const BARE=/[?&]bare=(\w+)/.exec(globalThis.location?.hash ?? '')?.[1];
const bareLook={
  code:`let f=(atan2(n.y,n.z)+1.5707963)/4.712389; o=vec3<f32>(.1+.85*f,fract(27.*f),clamp(.1+.85*log2(r)/12.,0.,1.));`,
  yaw:`let f=atan2(n.x,length(n.yz))/3.1415927+.5; o=vec3<f32>(.1+.85*f,fract(18.*f),abs(fract(IN.rest_0.x/32.)*2.-1.));`,
  clay:`let h=reflect(-v,n); o=vec3<f32>(.06+.62*max(0.,dot(n,normalize(vec3<f32>(.55,.55,.62))))+.22*smoothstep(-.2,.9,h.y)); o=pow(o,vec3<f32>(.75));`,
  zebra:`let h=reflect(-v,n); let s=sin(38.*h.y+10.*h.x); o=vec3<f32>(.5+.42*s/sqrt(.06+s*s));`,
  place:`o=vec3<f32>(select(.3,.8,IN.follows_0.x<-3.5),fract(IN.rest_0.x),clamp(.5+IN.rest_0.x/64.,.02,1.));`,
  rows:`o=vec3<f32>(fract(IN.rest_0.y),fract(IN.rest_0.y/10.),clamp(.5+.5*n.y,.02,1.));`,
  ahead:`o=vec3<f32>(fract(IN.rest_0.x),clamp(.5+IN.rest_0.x/40.,.02,1.),clamp(.5+.5*n.y,.02,1.));`,
  facet:`let g=normalize(cross(dpdx(w),dpdy(w))); let u=g*sign(g.y); o=vec3<f32>(.06+.7*max(0.,dot(u,normalize(vec3<f32>(.55,.55,.62))))+.2*fract(37.*(u.x+u.z)));`};
function bared(code,{fragmentShader:f,defines}) {
  if (!/varying vec3 [^;]*swellNormal/.test(f) || defines?.JET) return !f.includes('sceneTint') ? code :
    code.replace(/=(\w+)\((\w+)\);\s*return (\w+);\s*}\s*$/,(_,out,c,name)=>`=${out}(vec4<f32>(0.,0.,0.,${c}.w));\nreturn ${name};\n}`);
  const input=/@fragment\s*fn main\(\s*(?:@\w+(?:\([^)]*\))?\s*)*(\w+)\s*:/.exec(code)[1];
  return code.replace(/var (\w+):(\w+)=(\w+)\((\w+)\);\s*return (\w+);\s*}\s*$/,(_,a,type)=>
    `let w=IN.world_0; let n=normalize(IN.swellNormal_0); let e=globalParams_0.cameraPosition_0-w; let r=length(e); let v=e/r; var o:vec3<f32>;
${bareLook[BARE]}
var ${a}:${type}=${type}(vec4<f32>(o,1.));
return ${a};
}`.replaceAll('IN.',input+'.'));
}
export function wgsl(parts,stage) {
  const next={_S:0}, shared={};
  return stage.parts.map(i=>{
    const own={};
    return parts[i].replace(/(?<![\w.])(_S|[A-Za-z_]\w*?_)(g?)\d+\b/g,(name,base,g)=>(g ? shared : own)[name]??=base+(next[base]=(next[base] ?? -1)+1));
  }).join('\n');
}

// Everything that has to be awaited, before the scene is built. Null where WebGPU is missing.
export async function prepare(folder,version) {
  if (!navigator.gpu) return null;
  const coming=fetch(folder+'shaders.json?v='+version).then(r=>{ if(!r.ok) throw r; return r.json(); });
  coming.catch(()=>{});
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if (!adapter) return null;
  const requiredFeatures=['timestamp-query','float32-filterable'].filter(f=>adapter.features.has(f)), {maxStorageBufferBindingSize,maxBufferSize}=adapter.limits;
  const [device,shaders]=await Promise.all([adapter.requestDevice({requiredFeatures,requiredLimits:{maxStorageBufferBindingSize,maxBufferSize}}),coming]);
  return {device,...shaders};
}

const BLIT=`
@group(0) @binding(0) var source:texture_2d<f32>;
@group(0) @binding(1) var soft:sampler;
struct V{@builtin(position) at:vec4f,@location(0) uv:vec2f};
@vertex fn v(@builtin(vertex_index) i:u32)->V{
  let c=vec2f(f32((i<<1)&2),f32(i&2));
  return V(vec4f(c*2.-1.,0.,1.),vec2f(c.x,c.y));
}
// Level by level a picture keeps its rows, on the canvas the first row is the top.
@fragment fn half(p:V)->@location(0) vec4f{return textureSampleLevel(source,soft,vec2f(p.uv.x,1.-p.uv.y),0.);}
@fragment fn turn(p:V)->@location(0) vec4f{return textureLoad(source,vec2i(vec2f(textureDimensions(source))*p.uv),0);}`;
// The next smaller copies of a picture, up to four at once: a group of 8 x 8 begins with 16 x 16 pixels, and each copy
// averages four pixels of the one before.
const SHRINK=(format,count)=>`
@group(0) @binding(0) var above:texture_2d_array<f32>;
@group(0) @binding(1) var soft:sampler;
${Array.from({length:count},(_,i)=>`@group(0) @binding(${i+2}) var copy${i}:texture_storage_2d_array<${format},write>;`).join('\n')}
var<workgroup> cells:array<vec4f,64>;
@compute @workgroup_size(8,8) fn shrink(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) i:u32){
  let layer=id.z;
  // Read where four pixels meet.
  var mean=textureSampleLevel(above,soft,vec2f(2u*id.xy+1u)/vec2f(textureDimensions(above)),layer,0.);
  cells[i]=mean;
  textureStore(copy0,id.xy,layer,mean);
${Array.from({length:count-1},(_,i)=>`  workgroupBarrier();
  if(all(id.xy%${2<<i}u==vec2u(0u))){
    mean=.25*(mean+cells[i+${1<<i}u]+cells[i+${8<<i}u]+cells[i+${9<<i}u]);
    cells[i]=mean;
    textureStore(copy${i+1},id.xy/${2<<i}u,layer,mean);
  }`).join('\n')}
}`;
// Every second pixel of every second row. What reads the depth is soft and needs no more.
const NEAREST_DEPTH=`
@group(0) @binding(0) var source:texture_depth_multisampled_2d;
@vertex fn v(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{return vec4f(vec2f(f32((i<<1)&2),f32(i&2))*2.-1.,0.,1.);}
@fragment fn f(@builtin(position) p:vec4f)->@builtin(frag_depth) f32{return textureLoad(source,2*vec2i(p.xy),0);}`;
// Depth alone, for the cached shadow of the land.
const CASTER={points:0,vertex:{at:0,size:128,uniforms:[['modelViewMatrix',0,16,1],['projectionMatrix',64,16,1]],textures:[],inputs:[['position',0,3]],code:`
struct U{view:mat4x4f,projection:mat4x4f};
@group(0) @binding(0) var<uniform> u:U;
@vertex fn main(@location(0) position:vec3f)->@builtin(position) vec4f{
  let p=u.projection*u.view*vec4f(position,1.);
  return vec4f(p.x,-p.y,.5*(p.z+p.w),p.w);
}`},fragment:null};

export function createRenderer(T,canvas,{device,parts,programs}) {
  const context=canvas.getContext('webgpu'), shown=navigator.gpu.getPreferredCanvasFormat();
  context.configure({device,format:shown,alphaMode:'opaque'});
  const {queue}=device, TEXTURE=GPUTextureUsage, BUFFER=GPUBufferUsage, STAGE=GPUShaderStage;
  const everything=TEXTURE.TEXTURE_BINDING|TEXTURE.COPY_DST|TEXTURE.COPY_SRC|TEXTURE.RENDER_ATTACHMENT;
  let serial=0, target=null, clearsDepth=false;
  const clearColour={r:0,g:0,b:0,a:1};

  // ---- recording ----
  // All passes of one turn of the event loop go to the graphics card together, with their uniforms. What is written
  // to the queue meanwhile arrives before all of them: whoever changes what an earlier pass reads calls flush() first.
  const ring=device.createBuffer({size:RING,usage:BUFFER.UNIFORM|BUFFER.COPY_DST|BUFFER.COPY_SRC});
  const staging=new ArrayBuffer(RING), F=new Float32Array(staging), I=new Int32Array(staging);
  let encoder=null, computes=null, used=0, batch=1, presents=false;
  function recording() {
    computes?.end();
    computes=null;
    if (!encoder) {
      encoder=device.createCommandEncoder();
      queueMicrotask(()=>{ const shows=presents; if (shows) present(); flush(); if (shows) sent(); });
    }
    return encoder;
  }
  // The compute pass that is open, or a new one. It ends where anything else is recorded: what follows each other
  // shares one.
  const computing=()=>computes??=recording().beginComputePass();
  function flush() {
    if (!encoder) return;
    recording();
    if (used) queue.writeBuffer(ring,0,staging,0,used);
    queue.submit([encoder.finish()]);
    encoder=null;
    used=0;
    batch++;
  }
  function room(size) {
    const at=used;
    used+=Math.ceil(size/256)*256;
    if (used>RING) throw new Error('Too many draws for the ring of uniforms');
    return at;
  }
  // Floats into a uniform buffer, in the order of the passes.
  function send(buffer,data,size=data.byteLength) {
    if (used+data.byteLength>RING) flush();
    const at=room(size);
    F.set(data,at>>2);
    recording().copyBufferToBuffer(ring,at,buffer,0,size);
  }
  function destroy(gpu) { if (gpu) { flush(); gpu.destroy(); } }

  // ---- time ----
  // What the card needs for a picture: by its own clock from time() to the copy to the canvas, or else until it is done,
  // from handing it over or from the end of the one before. One picture at a time. Safari ends a pass on its clock when
  // the corners are done, not the pixels (WebKit bug 338195), and a slow picture would look like a fast one.
  let clock=device.features.has('timestamp-query') && !navigator.vendor.startsWith('Apple') && {querySet:device.createQuerySet({type:'timestamp',count:2}),
    ticks:device.createBuffer({size:16,usage:BUFFER.QUERY_RESOLVE|BUFFER.COPY_SRC}),copy:device.createBuffer({size:16,usage:BUFFER.COPY_DST|BUFFER.MAP_READ})};
  let timing=null, reads=false, queued=0, ended=0;
  function time(then) {
    if (timing || reads) return;
    timing=then;
    if (clock) recording().beginComputePass({timestampWrites:{querySet:clock.querySet,beginningOfPassWriteIndex:0}}).end();
  }
  function sent() {
    const then=timing, from=performance.now(), tell=ms=>{ reads=false; then(ms); }, own=clock;
    timing=null;
    reads||=!!then;
    queued++;
    queue.onSubmittedWorkDone().then(()=>{
      const end=performance.now(), ms=end-Math.max(from,ended);
      ended=end;
      queued--;
      if (then && !own) tell(ms);
    });
    if (!then || !own) return;
    clock.copy.mapAsync(GPUMapMode.READ).then(()=>{
      const [a,b]=new BigInt64Array(clock.copy.getMappedRange()), ms=Number(b-a)/1e6;
      clock.copy.unmap();
      if (ms>0 && ms<2000) tell(ms);
      else clock=reads=false;
    },()=>{});
  }

  // ---- pipelines ----
  // Made in the background. Whoever needs one before it is there makes it at once.
  const ours=[];
  function made(kind,descriptor,early=true) {
    const found={done:null,error:null,get gpu() { return this.done??=device[`create${kind}Pipeline`](descriptor); }};
    if (early) device[`create${kind}PipelineAsync`](descriptor).then(gpu=>{ found.done??=gpu; },error=>{ found.error=error; console.error('WebGPU pipeline',error.message); });
    return found;
  }
  // For the simulations: a letter for each binding.
  const KINDS={u:{buffer:{type:'uniform'}},v:{buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:8}},r:{buffer:{type:'read-only-storage'}},s:{buffer:{type:'storage'}},
    t:{texture:{}},l:{texture:{sampleType:'unfilterable-float'}},d:{texture:{sampleType:'depth'}},p:{sampler:{}},c:{sampler:{type:'comparison'}},
    h:{storageTexture:{format:'rgba16float'}},f:{storageTexture:{format:'rgba32float'}},b:{texture:{viewDimension:'2d-array'}},g:{storageTexture:{format:'rgba16float',viewDimension:'2d-array'}},i:{storageTexture:{format:'rgba8unorm',viewDimension:'2d-array'}}};
  const layout=(kinds,visibility=STAGE.COMPUTE)=>device.createBindGroupLayout({entries:[...kinds].map((k,binding)=>({binding,visibility,...KINDS[k]}))});
  const group=(layout,...resources)=>device.createBindGroup({layout,entries:resources.map((r,binding)=>({binding,resource:r instanceof GPUBuffer ? {buffer:r} : r}))});
  const only=layout=>device.createPipelineLayout({bindGroupLayouts:[layout]}), shader=code=>device.createShaderModule({code});
  // The first picture waits for these.
  function compute(module,entryPoint,layout) {
    const found=made('Compute',{layout:only(layout),compute:{module,entryPoint}});
    ours.push(found);
    return found;
  }

  // ---- textures ----
  const pictures=new WeakMap(), samplers=new Map();
  const wrapPicture=(gpu,dimension)=>({gpu,view:gpu.createView({dimension}),id:++serial,version:-1});
  const blank=wrapPicture(device.createTexture({size:[1,1],format:'rgba8unorm',usage:everything}));
  const blankDepth=wrapPicture(device.createTexture({size:[1,1],format:'depth32float',usage:TEXTURE.TEXTURE_BINDING|TEXTURE.RENDER_ATTACHMENT}));
  const blankStack=wrapPicture(device.createTexture({size:[1,1,2],format:'rgba8unorm',usage:everything}),'2d-array');
  function samplerFor(t,kind) {
    const key=t ? [kind,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.anisotropy].join() : 'x'+kind;
    let s=samplers.get(key);
    if (!s) {
      const linear=on=>t && kind!==2 && on ? 'linear' : 'nearest';
      const magFilter=linear(LINEAR.has(t?.magFilter)), minFilter=linear(LINEAR.has(t?.minFilter)), mipmapFilter=linear(t?.minFilter===1008 || t?.minFilter===1005);
      s=device.createSampler({addressModeU:WRAP[t?.wrapS] ?? 'clamp-to-edge',addressModeV:WRAP[t?.wrapT] ?? 'clamp-to-edge',magFilter,minFilter,mipmapFilter,
        maxAnisotropy:[magFilter,minFilter,mipmapFilter].every(f=>f==='linear') ? Math.max(1,Math.min(16,t.anisotropy ?? 1)) : 1,compare:kind===1 ? 'less-equal' : undefined});
      samplers.set(key,s);
    }
    return s;
  }
  const blitModule=shader(BLIT), blitLayout=layout('tp',STAGE.FRAGMENT), soft=device.createSampler({magFilter:'linear',minFilter:'linear'});
  const blits=new Map(), sources=new WeakMap();
  function blitPipeline(entryPoint,format) {
    const key=entryPoint+format;
    if (!blits.has(key)) blits.set(key,made('Render',{layout:only(blitLayout),vertex:{module:blitModule,entryPoint:'v'},fragment:{module:blitModule,entryPoint,targets:[{format}]}}));
    return blits.get(key);
  }
  function blit(entry,from,to,format,timestampWrites) {
    if (!sources.has(from)) sources.set(from,group(blitLayout,from,soft));
    const pass=recording().beginRenderPass({colorAttachments:[{view:to,loadOp:'clear',storeOp:'store'}],timestampWrites});
    pass.setPipeline(blitPipeline(entry,format).gpu);
    pass.setBindGroup(0,sources.get(from));
    pass.draw(3);
    pass.end();
  }
  const levels=(w,h)=>1+Math.floor(Math.log2(Math.max(w,h)));
  function mipmaps(gpu) {
    const chain=Array.from({length:gpu.mipLevelCount},(_,i)=>gpu.createView({baseMipLevel:i,mipLevelCount:1}));
    for (let i=1;i<chain.length;i++) blit('half',chain[i-1],chain[i],gpu.format);
  }
  // The same by compute shader, for what changes with every picture: one pass, not one for each level.
  const shrinkers=new Map(), shrinks=new WeakMap();
  function shrinker(format,count) {
    const key=format+count;
    if (!shrinkers.has(key)) {
      const bound=layout('bp'+(format==='rgba8unorm' ? 'i' : 'g').repeat(count));
      shrinkers.set(key,{bound,made:compute(shader(SHRINK(format,count)),'shrink',bound)});
    }
    return shrinkers.get(key);
  }
  function shrink(gpu) {
    let steps=shrinks.get(gpu);
    if (!steps) {
      const {width,height,mipLevelCount,depthOrArrayLayers}=gpu, level=baseMipLevel=>gpu.createView({dimension:'2d-array',baseMipLevel,mipLevelCount:1});
      shrinks.set(gpu,steps=[]);
      for (let from=0;from<mipLevelCount-1;from+=4) {
        const count=Math.min(4,mipLevelCount-1-from), {bound,made}=shrinker(gpu.format,count);
        steps.push([made,group(bound,level(from),soft,...Array.from({length:count},(_,i)=>level(from+1+i))),[width,height].map(n=>Math.ceil(Math.max(1,n>>from)/16)),depthOrArrayLayers]);
      }
    }
    const pass=computing();
    for (const [{gpu:pipeline},bound,size,layers] of steps) {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0,bound);
      pass.dispatchWorkgroups(...size,layers);
    }
  }
  function forget({target:t}) {
    t.removeEventListener('dispose',forget);
    destroy(pictures.get(t)?.gpu);
    pictures.delete(t);
  }
  function store(t,width,height,format,mipLevelCount) {
    const kept=pictures.get(t);
    if (kept) flush();
    if (kept?.gpu.width===width && kept.gpu.height===height && kept.gpu.format===format && kept.gpu.mipLevelCount===mipLevelCount) return kept;
    if (kept) kept.gpu.destroy();
    else t.addEventListener('dispose',forget);
    const entry=wrapPicture(device.createTexture({size:[width,height],format,mipLevelCount,usage:everything}));
    pictures.set(t,entry);
    return entry;
  }
  function picture(t) {
    if (!t) return blank;
    const kept=pictures.get(t);
    if (t.isSimulated || t.isRenderTargetTexture || t.isDepthTexture || t.isFramebufferTexture) return kept ?? (t.isDepthTexture ? blankDepth : blank);
    if (kept?.version===t.version) return kept;
    const {image}=t;
    if (!t.version || !image || image.complete===false || !(image.width>0)) return kept ?? blank;
    const size=[image.width,image.height], mips=t.generateMipmaps && MIPPED.has(t.minFilter) ? levels(...size) : 1;
    const [format,bytes]=!t.isDataTexture ? ['rgba8unorm'] : t.type===HALF ? ['rgba16float',8] : FORMAT[t.format], entry=store(t,...size,format,mips);
    if (t.isDataTexture) queue.writeTexture({texture:entry.gpu},image.data,{bytesPerRow:image.width*bytes},size);
    else queue.copyExternalImageToTexture({source:image,flipY:t.flipY},{texture:entry.gpu},size);
    if (mips>1) mipmaps(entry.gpu);
    entry.version=t.version;
    return entry;
  }
  // A big photo in strips, one per frame, so that the waves run on.
  function pour(t,late,then) {
    const {width,height}=t.image, strip=Math.max(64,Math.ceil(height/24));
    if (pictures.has(t) || !(typeof ImageBitmap==='function' && t.image instanceof ImageBitmap)) return then();
    const entry=store(t,width,height,'rgba8unorm',levels(width,height));
    let row=0;
    (function next() {
      if (late()) return then();
      if (row<height) {
        const rows=Math.min(strip,height-row);
        queue.copyExternalImageToTexture({source:t.image,origin:[0,row]},{texture:entry.gpu,origin:[0,row]},[width,rows]);
        row+=rows;
        return requestAnimationFrame(next);
      }
      mipmaps(entry.gpu);
      entry.version=t.version;
      requestAnimationFrame(then);
    })();
  }

  // ---- targets ----
  const surfaces=new WeakMap();
  // The finished picture goes to the canvas without a copy. Only while something is drawn over it the screen has a
  // picture of its own.
  let screen=null, finished=null;
  const drop=owned=>{ for (const x of owned ?? []) { if (finished?.gpu===x) finished=null; destroy(x); } };
  function resize(width,height) {
    destroy(screen?.colour);
    canvas.width=Math.floor(width);
    canvas.height=Math.floor(height);
    screen=finished=null;
  }
  // The formats a render pass into this target draws with, null for the screen.
  function shape(t) {
    if (!t) return {format:'rgba8unorm',samples:1,depthFormat:undefined};
    const {type,format}=t.texture, shadow=!!t.depthTexture?.compareFunction;
    return {format:shadow ? null : type===HALF ? 'rgba16float' : type===FLOAT ? 'rgba32float' : FORMAT[format][0],
      samples:t.samples>1 ? 4 : 1,depthFormat:t.depthBuffer || t.depthTexture ? 'depth32float' : undefined};
  }
  function surface(t) {
    if (!t) {
      if (!screen) {
        const {width,height}=canvas, colour=device.createTexture({size:[width,height],format:'rgba8unorm',usage:everything});
        screen={...shape(null),width,height,colour,view:colour.createView(),drawn:false};
      }
      return screen;
    }
    const kept=surfaces.get(t), depthTexture=t.depthTexture ?? null, {width,height}=t;
    if (kept?.width===width && kept.height===height && kept.depthTexture===depthTexture) return kept;
    drop(kept?.owned);
    const owned=[], s={...shape(t),width,height,owned,depthTexture}, {samples,format}=s;
    const make=(format,sampleCount,usage,mipLevelCount=1,size=[width,height])=>{
      const gpu=device.createTexture({size,format,sampleCount,usage,mipLevelCount});
      owned.push(gpu);
      return gpu;
    };
    if (format) {
      const copies=t.texture.generateMipmaps ? Math.min(t.texture.copies ?? 8,levels(width,height)-1) : 0;
      s.colour=make(format,1,everything|(copies && TEXTURE.STORAGE_BINDING),1+copies);
      pictures.set(t.texture,wrapPicture(s.colour));
      s.view=s.colour.createView({mipLevelCount:1});
      if (samples>1) s.many=make(format,samples,TEXTURE.RENDER_ATTACHMENT).createView();
    }
    if (s.depthFormat) {
      const usage=TEXTURE.RENDER_ATTACHMENT|(depthTexture ? TEXTURE.TEXTURE_BINDING : 0), depth=make(s.depthFormat,samples,usage);
      s.depth=depth.createView();
      if (depthTexture && samples>1) {
        const half=make(s.depthFormat,1,usage,1,[Math.ceil(width/2),Math.ceil(height/2)]);
        s.single=half.createView();
        pictures.set(depthTexture,wrapPicture(half));
      } else if (depthTexture) pictures.set(depthTexture,wrapPicture(depth));
    }
    if (!kept) t.addEventListener('dispose',function gone() {
      t.removeEventListener('dispose',gone);
      drop(surfaces.get(t)?.owned);
      surfaces.delete(t);
      pictures.delete(t.texture);
      if (t.depthTexture) pictures.delete(t.depthTexture);
    });
    surfaces.set(t,s);
    return s;
  }
  const nearest=shader(NEAREST_DEPTH), depthLayout=device.createBindGroupLayout({entries:[{binding:0,visibility:STAGE.FRAGMENT,texture:{sampleType:'depth',multisampled:true}}]});
  let depthPipeline=null;
  const halfDepth=()=>depthPipeline??=made('Render',{layout:only(depthLayout),vertex:{module:nearest,entryPoint:'v'},fragment:{module:nearest,entryPoint:'f',targets:[]},
    depthStencil:{format:'depth32float',depthCompare:'always',depthWriteEnabled:true}});
  function resolveDepth(s) {
    const pass=recording().beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:s.single,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
    pass.setPipeline(halfDepth().gpu);
    pass.setBindGroup(0,s.resolver??=group(depthLayout,s.depth));
    pass.draw(3);
    pass.end();
  }

  // ---- geometry ----
  const buffers=new WeakMap(), known=new WeakSet(), packed=new WeakMap();
  // Everything but floats is spread out to floats. Three-byte colours do not exist here.
  function floats(a) {
    if (a.array instanceof Float32Array) return a.array;
    const out=new Float32Array(a.count*a.itemSize), get=['getX','getY','getZ','getW'];
    for (let i=0;i<a.count;i++) for (let k=0;k<a.itemSize;k++) out[i*a.itemSize+k]=a[get[k]](i);
    return out;
  }
  // count: how many of its entries this draw reads. An array for the most people there can be is rarely half full.
  function upload(a,index,count=a.count) {
    let b=buffers.get(a);
    if (b?.version===a.version && b.count>=count) return b;
    let data=index ? a.array : floats(a), size=Math.min(data.length,count*a.itemSize);
    if (data.byteLength%4) { const more=new data.constructor(++size); more.set(data); data=more; }
    if (b?.batch===batch) flush();
    if (!(b?.gpu.size>=data.byteLength)) {
      destroy(b?.gpu);
      b={gpu:device.createBuffer({size:Math.max(16,data.byteLength),usage:BUFFER.COPY_DST|(index ? BUFFER.INDEX : BUFFER.VERTEX)}),format:data instanceof Uint32Array ? 'uint32' : 'uint16'};
      buffers.set(a,b);
    }
    queue.writeBuffer(b.gpu,0,data,0,size);
    b.version=a.version;
    b.count=count;
    return b;
  }
  function watch(geometry) {
    if (known.has(geometry)) return;
    known.add(geometry);
    geometry.addEventListener('dispose',()=>{
      for (const a of [geometry.index,...Object.values(geometry.attributes)]) if (a) { destroy(buffers.get(a)?.gpu); buffers.delete(a); }
      destroy(packed.get(geometry)?.gpu);
      packed.delete(geometry);
      known.delete(geometry);
    });
  }
  // Eight buffers are all that every device takes. The four rows of a matrix share one, and
  // if there are still too many, everything that belongs to an instance goes into a single one.
  function wiring(wires,object) {
    const slots=new Map();
    for (const w of wires) {
      const id=w.attribute ?? w;
      if (!slots.has(id)) slots.set(id,{attribute:w.attribute,stride:w.stride,instanced:w.instanced,parts:[]});
      slots.get(id).parts.push(w);
    }
    const list=[...slots.values()];
    if (list.length<=8) return list;
    const own=list.filter(s=>s.instanced && s.attribute);
    let stride=0;
    const parts=own.flatMap(s=>{ const at=stride; stride+=s.stride; return s.parts.map(w=>({...w,offset:w.offset+at})); });
    return [...list.filter(s=>!own.includes(s)),{pack:own.map(s=>s.attribute),owner:object.geometry,stride,instanced:true,parts}];
  }
  function pack({pack:list,owner,stride},count) {
    const n=stride/4;
    let b=packed.get(owner);
    if (b && b.count>=count && list.every((a,i)=>a.version===b.versions[i])) return b;
    if (b?.batch===batch) flush();
    if (!b) {
      const most=Math.min(...list.map(a=>a.count));
      packed.set(owner,b={gpu:device.createBuffer({size:stride*most,usage:BUFFER.VERTEX|BUFFER.COPY_DST}),data:new Float32Array(n*most)});
    }
    let base=0;
    for (const {array,itemSize} of list) {
      for (let i=0;i<count;i++) for (let j=0;j<itemSize;j++) b.data[n*i+base+j]=array[itemSize*i+j];
      base+=itemSize;
    }
    queue.writeBuffer(b.gpu,0,b.data,0,n*count);
    b.versions=list.map(a=>a.version);
    b.count=count;
    return b;
  }
  const nothing={gpu:device.createBuffer({size:16,usage:BUFFER.VERTEX|BUFFER.COPY_DST})};

  // ---- programs ----
  const viewProjection=new T.Matrix4(), frustum=new T.Frustum(), at=new T.Vector3(), eye=new T.Vector3(), modelView=new T.Matrix4(), normal=new T.Matrix3();
  const view=new T.Vector2(), finer=[new T.Vector2(),new T.Vector2()];
  // The uniforms that come from the object and the camera, not from the material.
  const given={modelMatrix:o=>o.matrixWorld,viewMatrix:(o,camera)=>camera.matrixWorldInverse,projectionMatrix:(o,camera)=>camera.projectionMatrix,modelViewMatrix:()=>modelView,
    normalMatrix:()=>normal.getNormalMatrix(modelView),cameraPosition:()=>eye,pointView_:()=>view,finer_:()=>finer[0],finerMoving_:()=>finer[1]};
  const compiled=new Map(), programOf=new WeakMap(), pipelines=new Map();
  const VISIBLE=[STAGE.VERTEX,STAGE.FRAGMENT], SAMPLE=['float','depth','unfilterable-float','float'], SAMPLER=['filtering','comparison','non-filtering','filtering'];
  function program(material) {
    const before=programOf.get(material);
    if (before?.version===material.version) return before.p;
    const key=material.isMeshDepthMaterial ? 'caster' : shaderKey(material.vertexShader,material.fragmentShader,material.defines ?? {});
    let p=compiled.get(key);
    if (!p) {
      const source=key==='caster' ? CASTER : programs[key];
      if (!source) throw new Error('No WGSL for '+(material.name || key));
      const stages=[source.vertex,source.fragment].map((stage,i)=>stage && {...stage,
        // wgsl.py gives bools, as ints, a name of their own.
        uniforms:stage.uniforms.map(([name,offset,kind,count])=>({name:name.replace(/_b$/,''),given:given[name],offset:offset>>2,kind,count})),
        module:shader('diagnostic(off,derivative_uniformity);\n'+(i && BARE && !stage.code ? bared(wgsl(parts,stage),material) : stage.code ?? wgsl(parts,stage))),
        layout:device.createBindGroupLayout({entries:[
          ...stage.at<0 ? [] : [{binding:stage.at,visibility:VISIBLE[i],buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:stage.size}}],
          ...stage.textures.flatMap(([,binding,sampler,kind])=>[
            {binding,visibility:VISIBLE[i],texture:{sampleType:SAMPLE[kind],viewDimension:kind===3 ? '2d-array' : '2d'}},
            {binding:sampler,visibility:VISIBLE[i],sampler:{type:SAMPLER[kind]}}])]}),
        groups:new Map(),bound:[],last:null,asked:{},wrote:{}});
      p={id:++serial,points:source.points,stages,layout:device.createPipelineLayout({bindGroupLayouts:stages.filter(Boolean).map(s=>s.layout)})};
      compiled.set(key,p);
    }
    programOf.set(material,{p,version:material.version});
    return p;
  }
  // Counts the calls of render(). Within one the values of a material stay as they are.
  let turn=0;
  // The bind group for the textures of this material. Mostly they are those of the last draw.
  function texturesOf(stage,m) {
    const {textures,bound,asked}=stage;
    if (asked.m===m && asked.turn===turn) return stage.last;
    asked.m=m;
    asked.turn=turn;
    let same=!!stage.last;
    for (let k=0;k<textures.length;k++) {
      const [name,,,kind]=textures[k];
      let e=picture(m.uniforms[name]?.value);
      if (e===blank) e=kind===1 ? blankDepth : kind===3 ? blankStack : blank;
      if (bound[k]!==e) { bound[k]=e; same=false; }
    }
    if (same) return stage.last;
    const key=bound.map(e=>e.id).join();
    let found=stage.groups.get(key);
    if (!found) {
      if (stage.groups.size>48) stage.groups.clear();
      found=device.createBindGroup({layout:stage.layout,entries:[
        ...stage.at<0 ? [] : [{binding:stage.at,resource:{buffer:ring,size:stage.size}}],
        ...textures.flatMap(([name,binding,sampler,kind],k)=>[{binding,resource:bound[k].view},{binding:sampler,resource:samplerFor(m.uniforms[name]?.value,kind)}])]});
      stage.groups.set(key,found);
    }
    return stage.last=found;
  }
  function blend(m) {
    if (m.blending===5) {
      const src=FACTOR[m.blendSrc], dst=FACTOR[m.blendDst];
      return {color:{srcFactor:src,dstFactor:dst},alpha:{srcFactor:FACTOR[m.blendSrcAlpha] ?? src,dstFactor:FACTOR[m.blendDstAlpha] ?? dst,
        operation:m.blendEquationAlpha===102 ? 'reverse-subtract' : 'add'}};
    }
    if (!m.transparent || !m.blending) return undefined;
    const dstFactor=m.blending===2 ? 'one' : 'one-minus-src-alpha';
    return {color:{srcFactor:'src-alpha',dstFactor},alpha:{srcFactor:'one',dstFactor}};
  }
  // Which buffer feeds which input. An attribute that the geometry lacks reads as zero.
  const fed=(object,name)=>name==='instanceColor' ? object.instanceColor : object.geometry.attributes[name];
  function inputs(p,object) {
    return p.stages[0].inputs.map(([name,location,size])=>{
      const row=/^instanceMatrix_(\d)$/.exec(name);
      if (row) return {location,size:4,attribute:object.instanceMatrix,offset:16*row[1],stride:64,instanced:true};
      const attribute=fed(object,name), n=attribute?.itemSize ?? size;
      return {location,size:Math.min(n,4),attribute,offset:0,stride:attribute ? 4*n : 0,instanced:p.points===1 || name==='instanceColor' || !!attribute?.isInstancedBufferAttribute};
    });
  }
  // The last answers for each object: naming the pipeline of a draw takes longer than the draw.
  const answers=new WeakMap();
  function pipelineOf(p,object,m,side,s) {
    const {inputs}=p.stages[0], {geometry,instanceMatrix}=object, {version,transparent,blending,depthTest,depthWrite}=m, mirrored=object.matrixWorld.determinant()<0;
    let list=answers.get(object);
    if (!list) answers.set(object,list=[]);
    search: for (const a of list) {
      if (a.p!==p || a.m!==m || a.side!==side || a.format!==s.format || a.samples!==s.samples || a.depthFormat!==s.depthFormat || a.version!==version || a.mirrored!==mirrored || a.geometry!==geometry
        || a.transparent!==transparent || a.blending!==blending || a.depthTest!==depthTest || a.depthWrite!==depthWrite || a.instanceMatrix!==instanceMatrix) continue;
      for (let i=0;i<inputs.length;i++) if (a.fed[i]!==fed(object,inputs[i][0])) continue search;
      return a;
    }
    const answer={p,m,side,format:s.format,samples:s.samples,depthFormat:s.depthFormat,version,mirrored,geometry,transparent,blending,depthTest,depthWrite,instanceMatrix,
      fed:inputs.map(([name])=>fed(object,name)),...pipeline(p,object,m,side,s,false)};
    if (list.length>7) list.shift();
    list.push(answer);
    return answer;
  }
  function pipeline(p,object,m,side,s,early) {
    const wires=wiring(inputs(p,object),object), flipped=(side===1)!==(object.matrixWorld.determinant()<0), mix=blend(m);
    const key=JSON.stringify([p.id,s.format,s.samples,s.depthFormat,side,flipped,m.depthTest,m.depthWrite,m.colorWrite,m.alphaToCoverage,m.polygonOffset && [m.polygonOffsetFactor,m.polygonOffsetUnits],
      mix,wires.map(w=>[w.stride,w.instanced,w.parts.map(x=>[x.location,x.size,x.offset])])]);
    if (!pipelines.has(key)) {
      const [v,f]=p.stages;
      pipelines.set(key,made('Render',{layout:p.layout,
        vertex:{module:v.module,entryPoint:'main',buffers:wires.map(w=>({arrayStride:w.stride,stepMode:w.instanced ? 'instance' : 'vertex',
          attributes:w.parts.map(x=>({shaderLocation:x.location,offset:x.offset,format:x.size===1 ? 'float32' : 'float32x'+x.size}))}))},
        fragment:f ? {module:f.module,entryPoint:'main',targets:s.format ? [{format:s.format,writeMask:m.colorWrite ? 15 : 0,blend:mix}] : []} : undefined,
        // Turning the picture over also turns the way its triangles run.
        primitive:{topology:p.points ? 'triangle-strip' : 'triangle-list',frontFace:flipped ? 'ccw' : 'cw',cullMode:side===2 || p.points ? 'none' : 'back'},
        depthStencil:s.depthFormat ? {format:s.depthFormat,depthWriteEnabled:m.depthTest && m.depthWrite,depthCompare:m.depthTest ? 'less-equal' : 'always',
          ...m.polygonOffset && !p.points ? {depthBias:m.polygonOffsetUnits,depthBiasSlopeScale:m.polygonOffsetFactor} : {}} : undefined,
        multisample:{count:s.samples,alphaToCoverageEnabled:!!m.alphaToCoverage && s.samples>1}},early));
    }
    return {wires,found:pipelines.get(key)};
  }
  const sidesOf=m=>m.transparent && m.side===2 && !m.forceSinglePass ? [1,0] : [m.side];

  // ---- drawing ----
  function vector(o,kind,value) {
    if (value.isColor) { F[o]=value.r; F[o+1]=value.g; F[o+2]=value.b; return; }
    F[o]=value.x; F[o+1]=value.y;
    if (kind>2) F[o+2]=value.z;
    if (kind>3) F[o+3]=value.w;
  }
  // kind: how many floats, 9 and 16 for matrices, 0 for an int. Each entry of an array of vectors takes four floats.
  function write(o,kind,count,value) {
    if (value==null) return;
    if (kind===16) { if (count===1) F.set(value.elements,o); else value.forEach((m,i)=>F.set(m.elements,o+16*i)); }
    else if (kind===9) { for (let i=0;i<9;i++) F[o+i+(i/3|0)]=value.elements[i]; }
    else if (kind===0) I[o]=+value;
    else if (count===1) { if (kind===1) F[o]=value; else vector(o,kind,value); }
    else if (typeof value[0]==='number') { for (let i=0;i<count;i++) for (let k=0;k<kind;k++) F[o+4*i+k]=value[kind*i+k] ?? 0; }
    else for (let i=0;i<count;i++) if (value[i]) vector(o+4*i,kind,value[i]);
  }
  function collect(object,camera,solid,clear) {
    if (!object.visible) return;
    const order=object.renderOrder, m=object.material;
    if (api.leaveOut?.(object));
    else if (object.native) clear.push({object,z:0,order});
    else if (object.layers.test(camera.layers) && (object.isMesh || object.isPoints) && m.visible && object.geometry && (!object.frustumCulled || frustum.intersectsObject(object)))
      (m.transparent ? clear : solid).push({object,m,z:at.setFromMatrixPosition(object.matrixWorld).applyMatrix4(viewProjection).z,order});
    for (const child of object.children) collect(child,camera,solid,clear);
  }
  // A large mesh can say which part of it lies where: g.cells=[{start,count,box}], in triangles' corners or in
  // instances. Only what the camera can see is drawn. g.shifted moves a box to where the shader puts its corners.
  // Cells that follow each other are one draw. With g.nearFirst the nearest come first: less is shaded and then painted over.
  const box=new T.Box3(), walls=new Float64Array(24);
  function seen(g,object) {
    const cells=[], e=object.matrixWorld.elements;
    // The planes of the view in the metres of the object, so that its boxes can stay as they are.
    frustum.planes.forEach(({normal:{x,y,z},constant},i)=>{
      for (let k=0;k<4;k++) walls[4*i+k]=e[4*k]*x+e[4*k+1]*y+e[4*k+2]*z;
      walls[4*i+3]+=constant;
    });
    const hidden=({min,max})=>{
      if (/[?&]cull=0/.test(globalThis.location?.hash ?? '')) return false;
      for (let i=0;i<24;i+=4) {
        const x=walls[i], y=walls[i+1], z=walls[i+2];
        if (x*(x>0 ? max.x : min.x)+y*(y>0 ? max.y : min.y)+z*(z>0 ? max.z : min.z)+walls[i+3]<0) return true;
      }
      return false;
    };
    for (const cell of g.cells) {
      // Two objects can share a mesh and each take the cells that are marked as its own.
      if (object.deep!==undefined && object.deep!==!!cell.deep) continue;
      box.copy(cell.box);
      g.shifted?.(box);
      if (hidden(box)) continue;
      const last=cells[cells.length-1], away=g.nearFirst ? box.applyMatrix4(object.matrixWorld).distanceToPoint(eye) : 0;
      if (last && last.start+last.count===cell.start) { last.count+=cell.count; last.away=Math.min(last.away,away); }
      else cells.push({start:cell.start,count:cell.count,away});
    }
    if (g.cells.length>1000 && /[?&]cam=|[?&]life=/.test(globalThis.location?.hash ?? '') && (globalThis.__seen=(globalThis.__seen ?? 0)+1)%7===1) console.warn('LIPAT '+JSON.stringify({deep:object.deep,cells:g.cells.length,draws:cells.length,share:+(cells.reduce((s,c)=>s+c.count,0)/g.index.count).toFixed(3)}));
    return g.nearFirst ? cells.sort((a,b)=>a.away-b.away) : cells;
  }
  // What a draw reads, brought to the graphics card before the pass begins.
  function ready({object,m},side,s) {
    const g=object.geometry, {drawRange:range,index}=g, count=object.isInstancedMesh ? object.count : g.isInstancedBufferGeometry ? g.instanceCount : 1;
    const parts=count && g.cells && seen(g,object);
    if (!count || parts && !parts.length) return null;
    watch(g);
    const p=program(m), {wires,found}=pipelineOf(p,object,m,side,s);
    return {object,m,p,g,count,parts,pipeline:found.gpu,groups:p.stages.map(stage=>stage && texturesOf(stage,m)),index:index && upload(index,true),
      vertices:wires.map(({pack:list,attribute:a,instanced},i)=>list ? pack(wires[i],count) : a ? upload(a,false,instanced ? Math.min(a.count,p.points ? range.start+range.count : count) : a.count) : nothing)};
  }
  // held: the bind groups and offsets that the pass has already.
  function draw(pass,held,{object,m,p,g,count,parts,groups,vertices,index},camera) {
    const bind=(i,offset)=>{
      if (held[2*i]===groups[i] && held[2*i+1]===offset) return;
      held[2*i]=groups[i];
      held[2*i+1]=offset;
      if (offset) pass.setBindGroup(i,groups[i],offset);
      else pass.setBindGroup(i,groups[i]);
    };
    modelView.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld);
    p.stages.forEach((stage,i)=>{
      if (!stage) return;
      if (stage.at<0) return bind(i);
      // Many draws differ only in their mesh: the parts of all surfers, for one. They read the same uniforms.
      const {wrote}=stage;
      if (wrote.turn!==turn || wrote.m!==m || !wrote.place.equals(object.matrixWorld)) {
        const offset=room(stage.size);
        for (const u of stage.uniforms) write((offset>>2)+u.offset,u.kind,u.count,u.given ? u.given(object,camera) : m.uniforms[u.name]?.value);
        wrote.turn=turn;
        wrote.m=m;
        (wrote.place??=new T.Matrix4()).copy(object.matrixWorld);
        wrote.offset=[offset];
      }
      bind(i,wrote.offset);
    });
    vertices.forEach((b,i)=>{ b.batch=batch; pass.setVertexBuffer(i,b.gpu); });
    if (index) { index.batch=batch; pass.setIndexBuffer(index.gpu,index.format); }
    const {start,count:most}=g.drawRange, corners=g.attributes.position.count;
    if (p.points) pass.draw(4,Math.min(corners-start,most),0,start);
    else if (parts) for (const part of parts) {
      if (!index) pass.draw(corners,part.count,0,part.start);
      else if (g.isInstancedBufferGeometry) pass.drawIndexed(g.index.count,part.count,0,0,part.start);
      else pass.drawIndexed(part.count,count,part.start);
    }
    else if (index) pass.drawIndexed(Math.min(g.index.count-start,most),count,start);
    else pass.draw(Math.min(corners-start,most),count,start);
  }
  function render(root,camera) {
    if (BARE && !target) return;
    const s=surface(target), {continues,keepsDepth,region}=api;
    turn++;
    if (!target) {
      if (finished) {
        recording().copyTextureToTexture({texture:finished.gpu},{texture:s.colour},[s.width,s.height]);
        finished=null;
        s.drawn=true;
      }
      show();
    }
    if (root.matrixWorldAutoUpdate) root.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    eye.setFromMatrixPosition(camera.matrixWorld);
    view.set(s.width,s.height).multiplyScalar(api.finer[1]);
    api.finer.forEach((f,i)=>finer[i].set(-Math.log2(f),1/f));
    const solid=[], clear=[], draws=[];
    collect(root,camera,solid,clear);
    solid.sort((a,b)=>a.order-b.order || a.m.id-b.m.id || a.z-b.z || a.object.id-b.object.id);
    clear.sort((a,b)=>a.order-b.order || b.z-a.z || a.object.id-b.object.id);
    if (used>RING/2) flush();
    for (const item of solid.concat(clear)) {
      if (item.object.native) draws.push(item.object);
      else for (const side of sidesOf(item.m)) { const one=ready(item,side,s); if (one) draws.push(one); }
    }
    const clears=api.autoClear || !s.drawn, back=root.background?.isColor ? {r:root.background.r,g:root.background.g,b:root.background.b,a:1} : clearColour;
    const pass=recording().beginRenderPass({
      colorAttachments:s.format ? [{view:s.many ?? s.view,resolveTarget:s.many && !continues ? s.view : undefined,clearValue:back,
        loadOp:clears ? 'clear' : 'load',storeOp:s.many && !continues ? 'discard' : 'store'}] : [],
      depthStencilAttachment:s.depth ? {view:s.depth,depthClearValue:1,depthLoadOp:clears || clearsDepth ? 'clear' : 'load',
        depthStoreOp:s.single && keepsDepth || s.samples===1 && s.depthTexture || continues ? 'store' : 'discard'} : undefined});
    if (region) { pass.setViewport(...region,0,1); pass.setScissorRect(...region); }
    clearsDepth=false;
    s.drawn=true;
    let last=null, held=[];
    for (const one of draws) {
      // Drawn by a simulation from its own buffers.
      if (one.native) { one.native(pass,{camera,surface:s}); last=null; held=[]; continue; }
      if (one.pipeline!==last) pass.setPipeline(last=one.pipeline);
      draw(pass,held,one,camera);
    }
    pass.end();
    if (continues) return;
    if (s.single && keepsDepth) resolveDepth(s);
    if (s.colour?.mipLevelCount>1) shrink(s.colour);
  }
  function show() { presents=true; recording(); }
  function present() {
    presents=false;
    if (finished && screen) { destroy(screen.colour); screen=null; }
    const ends=timing && clock;
    blit('turn',(finished ?? surface(null)).view,context.getCurrentTexture().createView(),shown,ends ? {querySet:clock.querySet,endOfPassWriteIndex:1} : undefined);
    if (!ends) return;
    encoder.resolveQuerySet(clock.querySet,0,2,clock.ticks,0);
    encoder.copyBufferToBuffer(clock.ticks,0,clock.copy,0,16);
  }
  // Build what a picture needs without waiting for it: the main one, that of a render target, or the screen (null).
  // The renderer's own pipelines and those of the simulations are waited for with every call.
  const waiting=new WeakMap([[ours,ours]]);
  function compile(root,into=api.main) {
    const found=new Set([ours]), s=shape(into);
    if (!depthPipeline) {
      ours.push(halfDepth(),blitPipeline('half','rgba8unorm'),blitPipeline('half','rgba16float'),blitPipeline('turn',shown));
      for (const format of ['rgba8unorm','rgba16float']) shrinker(format,4);
    }
    root.traverse(object=>{
      const m=object.material, native=object.native?.prepare(s);
      if (native) { waiting.set(object,native); found.add(object); }
      if (!m || !object.geometry) return;
      found.add(m);
      if (!waiting.has(m)) waiting.set(m,[]);
      for (const side of sidesOf(m)) waiting.get(m).push(pipeline(program(m),object,m,side,s,true).found);
    });
    return found;
  }

  let copied=null, reading=false;
  const api={
    device,autoClear:true,main:null,precise:!!clock,
    // Two pictures are on their way to the screen: one more would only wait there and come late.
    get behind() { return queued>1; },
    // Marks where a part of the work for a picture begins. For profile.js, which also sets leaveOut() and tempo.
    scope() {},
    // The part of the target to draw into, as x, y, width and height. Clearing always takes all of it.
    region:null,
    // How many pixels of the screen one of the picture stands for, each way, for what stands still and for
    // what moves. Textures and points take their detail from it.
    finer:[1,1],
    // Set while a second pass will go on drawing into the same picture.
    continues:false,
    // Whether a pass after this one reads the depth of a multisampled picture.
    keepsDepth:true,
    capabilities:{maxTextureSize:device.limits.maxTextureDimension2D},
    render,compile,pour,picture,initTexture:picture,setSize:resize,
    recording,computing,shrink,flush,send,time,made,layout,group,only,shader,compute,
    // Show the picture of a render target that is as large as the canvas.
    show(t) { finished=picture(BARE ? api.main.texture : t); show(); },
    // A picture that a compute pass fills, as a texture for the shaders of the scene.
    adopt(gpu,settings,dimension) {
      const t=Object.assign(new T.Texture(),{isSimulated:true},settings);
      pictures.set(t,wrapPicture(gpu,dimension));
      return t;
    },
    getDrawingBufferSize:v=>v.set(canvas.width,canvas.height),
    setRenderTarget(t) { target=t; if (t) surface(t); },
    setClearColor(colour,alpha) { const {r,g,b}=new T.Color(colour); Object.assign(clearColour,{r,g,b,a:alpha}); },
    clearDepth() { clearsDepth=true; },
    copyFramebufferToTexture(t) {
      if (BARE) return;
      const size=[canvas.width,canvas.height], entry=store(t,...size,'rgba8unorm',1);
      recording().copyTextureToTexture({texture:finished?.gpu ?? surface(null).colour},{texture:entry.gpu},size);
    },
    // The first columns of a small picture of numbers, a picture or two later. While they are on their way nobody asks again.
    read(t,columns,then) {
      if (reading) return;
      const {colour,height}=surface(t), bytesPerRow=256*Math.ceil(columns*16/256), size=bytesPerRow*height;
      if (!(copied?.size>=size)) { destroy(copied); copied=device.createBuffer({size,usage:BUFFER.COPY_DST|BUFFER.MAP_READ}); }
      const from=copied;
      recording().copyTextureToBuffer({texture:colour},{buffer:from,bytesPerRow},[columns,height]);
      flush();
      reading=true;
      from.mapAsync(GPUMapMode.READ,0,size).then(()=>{ then(new Float32Array(from.getMappedRange(0,size).slice(0)),bytesPerRow/4); from.unmap(); reading=false; },()=>{ reading=false; });
    },
    isReady:m=>(waiting.get(m) ?? []).every(x=>x.done || x.error),
    // Resolves once the graphics card has finished everything so far.
    done() { flush(); return queue.onSubmittedWorkDone(); }
  };
  return api;
}
