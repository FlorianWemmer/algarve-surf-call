// The 3D scene on WebGPU. Implements the part of THREE.WebGLRenderer that web/ocean.js uses and
// keeps three.js for the scene graph, cameras, geometry and maths. The shaders come from
// shaders.json, translated from the GLSL of the scene by research/lab/gpu/wgsl.py.
//
// Pictures are drawn bottom row first, as WebGL does, so that every shader finds what it expects
// in gl_FragCoord, dFdy and the pictures of earlier passes. Only present() turns them over.

const FLOAT=1015, FORMAT={1023:['rgba8unorm',4],1028:['r8unorm',1],1030:['rg8unorm',2]}, HALF=1016;
const WRAP={1000:'repeat',1001:'clamp-to-edge',1002:'mirror-repeat'};
const LINEAR=new Set([1006,1007,1008]), MIPPED=new Set([1004,1005,1007,1008]);
const FACTOR={200:'zero',201:'one',202:'src',203:'one-minus-src',204:'src-alpha',205:'one-minus-src-alpha',206:'dst-alpha',207:'one-minus-dst-alpha',208:'dst',209:'one-minus-dst'};
const RING=1<<21;

// The same 53-bit hash (cyrb53) as key() in wgsl.py.
export function shaderKey(vertex,fragment,defines) {
  const text=vertex+'\0'+fragment+'\0'+JSON.stringify(defines);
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

// Everything that has to be awaited, before the scene is built. Null where WebGPU is missing.
export async function prepare(folder,version) {
  if (!navigator.gpu) return null;
  // The programs come over the network while the graphics card is asked for.
  const coming=fetch(folder+'shaders.json?v='+version).then(r=>{ if(!r.ok) throw r; return r.json(); });
  coming.catch(()=>{});
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if (!adapter) return null;
  const want=['timestamp-query','float32-filterable'].filter(f=>adapter.features.has(f));
  const [device,programs]=await Promise.all([
    adapter.requestDevice({requiredFeatures:want,requiredLimits:{maxStorageBufferBindingSize:adapter.limits.maxStorageBufferBindingSize,maxBufferSize:adapter.limits.maxBufferSize}}),
    coming]);
  return {adapter,device,programs};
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

export function createRenderer(T,canvas,{adapter,device,programs}) {
  const context=canvas.getContext('webgpu'), shown=navigator.gpu.getPreferredCanvasFormat();
  context.configure({device,format:shown,alphaMode:'opaque'});
  const queue=device.queue, COPY=GPUTextureUsage;
  const everything=COPY.TEXTURE_BINDING|COPY.COPY_DST|COPY.COPY_SRC|COPY.RENDER_ATTACHMENT;
  let serial=0, target=null, clearsDepth=false, scheduled=false;
  const clearColour={r:0,g:0,b:0,a:1};

  // ---- textures ----
  const pictures=new WeakMap(), samplers=new Map();
  const wrapPicture=(gpu,extra)=>({gpu,view:gpu.createView(extra.dimension ? {dimension:extra.dimension} : {}),id:++serial,...extra});
  const blank=(()=>{
    const gpu=device.createTexture({size:[1,1],format:'rgba8unorm',usage:everything});
    return wrapPicture(gpu,{version:0});
  })();
  const blankDepth=wrapPicture(device.createTexture({size:[1,1],format:'depth32float',usage:COPY.TEXTURE_BINDING|COPY.RENDER_ATTACHMENT}),{version:0});
  const blankStack=wrapPicture(device.createTexture({size:[1,1,2],format:'rgba8unorm',usage:everything}),{version:0,dimension:'2d-array'});
  const samplerFor=(t,kind)=>{
    const key=t ? [kind,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.anisotropy].join() : 'x'+kind;
    let s=samplers.get(key);
    if (!s) {
      const plain=kind===2, mag=plain || !t || !LINEAR.has(t.magFilter) ? 'nearest' : 'linear', min=plain || !t || !LINEAR.has(t.minFilter) ? 'nearest' : 'linear';
      const mip=plain || !t || t.minFilter!==1008 && t.minFilter!==1005 ? 'nearest' : 'linear', all=mag==='linear' && min==='linear' && mip==='linear';
      s=device.createSampler({addressModeU:WRAP[t?.wrapS] ?? 'clamp-to-edge',addressModeV:WRAP[t?.wrapT] ?? 'clamp-to-edge',magFilter:mag,minFilter:min,mipmapFilter:mip,
        maxAnisotropy:all ? Math.max(1,Math.min(16,t.anisotropy ?? 1)) : 1,...kind===1 ? {compare:'less-equal'} : {}});
      samplers.set(key,s);
    }
    return s;
  };
  const blitModule=device.createShaderModule({code:BLIT}), blitLayout=device.createBindGroupLayout({entries:[
    {binding:0,visibility:GPUShaderStage.FRAGMENT,texture:{}},{binding:1,visibility:GPUShaderStage.FRAGMENT,sampler:{}}]});
  const blits=new Map(), soft=device.createSampler({magFilter:'linear',minFilter:'linear'}), blitLayouts=device.createPipelineLayout({bindGroupLayouts:[blitLayout]});
  const blitDescriptor=(entry,format)=>({layout:blitLayouts,vertex:{module:blitModule,entryPoint:'v'},fragment:{module:blitModule,entryPoint:entry,targets:[{format}]}});
  function blitPipeline(entry,format) {
    const key=entry+format;
    let found=blits.get(key);
    if (!found) blits.set(key,found={});
    return found.gpu??=device.createRenderPipeline(blitDescriptor(entry,format));
  }
  // A pipeline made in the background. Whoever needs it first before it is there makes it at once.
  function ahead(found,descriptor) {
    device.createRenderPipelineAsync(descriptor).then(gpu=>{ found.gpu??=gpu; },error=>{ found.error=error; console.error('WebGPU pipeline',error.message); });
    return found;
  }
  // What a view needs to be copied from, kept with it.
  const sources=new WeakMap();
  function blit(encoder,entry,from,to,format) {
    let group=sources.get(from);
    if (!group) sources.set(from,group=device.createBindGroup({layout:blitLayout,entries:[{binding:0,resource:from},{binding:1,resource:soft}]}));
    const pass=encoder.beginRenderPass({colorAttachments:[{view:to,loadOp:'clear',storeOp:'store'}]});
    pass.setPipeline(blitPipeline(entry,format));
    pass.setBindGroup(0,group);
    pass.draw(3);
    pass.end();
  }
  const levels=(w,h)=>1+Math.floor(Math.log2(Math.max(w,h))), chains=new WeakMap();
  function mipmaps(gpu,encoder) {
    const own=!encoder;
    encoder??=device.createCommandEncoder();
    let chain=chains.get(gpu);
    if (!chain) chains.set(gpu,chain=Array.from({length:gpu.mipLevelCount},(_,i)=>gpu.createView({baseMipLevel:i,mipLevelCount:1})));
    for (let i=1;i<chain.length;i++) blit(encoder,'half',chain[i-1],chain[i],gpu.format);
    if (own) queue.submit([encoder.finish()]);
  }
  function forget(event) {
    const t=event.target, kept=pictures.get(t);
    t.removeEventListener('dispose',forget);
    pictures.delete(t);
    kept?.gpu.destroy();
  }
  const own=(t,entry)=>{ if (!pictures.has(t)) t.addEventListener('dispose',forget); pictures.set(t,entry); return entry; };
  function store(t,width,height,format,mips) {
    const kept=pictures.get(t);
    if (kept && kept.gpu.width===width && kept.gpu.height===height && kept.gpu.format===format && kept.gpu.mipLevelCount===mips) return kept;
    kept?.gpu.destroy();
    return own(t,wrapPicture(device.createTexture({size:[width,height],format,mipLevelCount:mips,usage:everything}),{version:-1}));
  }
  function picture(t) {
    if (!t) return blank;
    const kept=pictures.get(t);
    if (t.isSimulated || t.isRenderTargetTexture || t.isDepthTexture || t.isFramebufferTexture) return kept ?? (t.isDepthTexture ? blankDepth : blank);
    if (kept && kept.version===t.version) return kept;
    const image=t.image;
    if (!t.version || !image || image.complete===false || !(image.width>0)) return kept ?? blank;
    const mips=t.generateMipmaps && MIPPED.has(t.minFilter) ? levels(image.width,image.height) : 1;
    let entry;
    if (t.isDataTexture) {
      const [format,bytes]=t.type===HALF ? ['rgba16float',8] : FORMAT[t.format];
      entry=store(t,image.width,image.height,format,mips);
      queue.writeTexture({texture:entry.gpu},image.data,{bytesPerRow:image.width*bytes},[image.width,image.height]);
    } else {
      entry=store(t,image.width,image.height,'rgba8unorm',mips);
      queue.copyExternalImageToTexture({source:image,flipY:t.flipY},{texture:entry.gpu},[image.width,image.height]);
    }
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
  const screen={width:1,height:1,gpu:null};
  // The finished picture, until something is drawn over it. It goes to the canvas without a copy.
  let finished=null;
  // Its texture goes with the target it belongs to, as when a phone is turned.
  const drop=owned=>{ for (const x of owned ?? []) { if (finished?.gpu===x) finished=null; x.destroy(); } };
  function resize(width,height) {
    screen.gpu?.destroy();
    screen.width=canvas.width=Math.floor(width);
    screen.height=canvas.height=Math.floor(height);
    screen.gpu=device.createTexture({size:[screen.width,screen.height],format:'rgba8unorm',usage:everything});
    screen.view=screen.gpu.createView();
    screen.drawn=false;
    finished=null;
  }
  resize(canvas.width,canvas.height);
  // The formats a render pass into this target draws with, as surface() gives them, without making any texture.
  function shape(t) {
    if (!t) return {format:'rgba8unorm',samples:1,depthFormat:undefined};
    const shadow=!!t.depthTexture?.compareFunction;
    return {format:shadow ? null : t.texture.type===HALF ? 'rgba16float' : t.texture.type===FLOAT ? 'rgba32float' : FORMAT[t.texture.format][0],
      samples:t.samples>1 ? 4 : 1,depthFormat:t.depthBuffer || t.depthTexture ? 'depth32float' : undefined};
  }
  // What a render pass draws into: views and formats of a render target, or of the screen.
  function surface(t) {
    if (!t) return {width:screen.width,height:screen.height,view:screen.view,format:'rgba8unorm',samples:1,depthFormat:undefined,drawn:screen.drawn};
    const kept=surfaces.get(t), wantsDepth=!!t.depthBuffer || !!t.depthTexture;
    if (kept && kept.width===t.width && kept.height===t.height && kept.depthTexture===(t.depthTexture ?? null)) return kept;
    drop(kept?.owned);
    const {width,height}=t, size=[width,height], samples=t.samples>1 ? 4 : 1, owned=[];
    const make=(format,sampleCount,usage,mipLevelCount=1,at=size)=>device.createTexture({size:at,format,sampleCount,usage,mipLevelCount});
    const s={width,height,samples,owned,depthTexture:t.depthTexture ?? null,format:null,depthFormat:wantsDepth ? 'depth32float' : undefined};
    // A shadow map is depth alone.
    const shadow=!!t.depthTexture?.compareFunction;
    if (!shadow) {
      s.format=t.texture.type===HALF ? 'rgba16float' : t.texture.type===FLOAT ? 'rgba32float' : FORMAT[t.texture.format][0];
      const gpu=make(s.format,1,everything,t.texture.generateMipmaps ? levels(width,height) : 1), entry=wrapPicture(gpu,{version:0});
      owned.push(gpu);
      pictures.set(t.texture,entry);
      s.colour=gpu;
      s.view=gpu.createView({mipLevelCount:1});
      if (samples>1) { const many=make(s.format,samples,COPY.RENDER_ATTACHMENT); owned.push(many); s.many=many.createView(); }
    }
    if (wantsDepth) {
      const read=!!t.depthTexture, gpu=make('depth32float',samples,COPY.RENDER_ATTACHMENT|(read ? COPY.TEXTURE_BINDING : 0));
      owned.push(gpu);
      s.depth=gpu.createView();
      if (read) {
        let single=gpu;
        if (samples>1) { single=make('depth32float',1,COPY.RENDER_ATTACHMENT|COPY.TEXTURE_BINDING,1,size.map(n=>Math.ceil(n/2))); owned.push(single); s.single=single.createView(); }
        pictures.set(t.depthTexture,wrapPicture(single,{version:0}));
      }
    }
    if (!kept) t.addEventListener('dispose',function gone() { t.removeEventListener('dispose',gone); drop(surfaces.get(t)?.owned); surfaces.delete(t); pictures.delete(t.texture); if (t.depthTexture) pictures.delete(t.depthTexture); });
    surfaces.set(t,s);
    return s;
  }
  const nearest=device.createShaderModule({code:NEAREST_DEPTH}), depthFound={};
  const depthDescriptor={layout:'auto',vertex:{module:nearest,entryPoint:'v'},fragment:{module:nearest,entryPoint:'f',targets:[]},depthStencil:{format:'depth32float',depthCompare:'always',depthWriteEnabled:true}};
  function resolveDepth(encoder,s) {
    const depthPipeline=depthFound.gpu??=device.createRenderPipeline(depthDescriptor);
    s.resolver??=device.createBindGroup({layout:depthPipeline.getBindGroupLayout(0),entries:[{binding:0,resource:s.depth}]});
    const pass=encoder.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:s.single,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'}});
    pass.setPipeline(depthPipeline);
    pass.setBindGroup(0,s.resolver);
    pass.draw(3);
    pass.end();
  }

  // ---- geometry ----
  const buffers=new WeakMap(), known=new WeakSet();
  // Everything but floats is spread out to floats. Three-byte colours do not exist here.
  function floats(a) {
    if (a.array instanceof Float32Array) return a.array;
    const out=new Float32Array(a.count*a.itemSize), get=['getX','getY','getZ','getW'];
    for (let i=0;i<a.count;i++) for (let k=0;k<a.itemSize;k++) out[i*a.itemSize+k]=a[get[k]](i);
    return out;
  }
  // used: how many of its entries this draw reads. An array for the most people there can be is
  // rarely half full.
  function upload(a,index,used=a.count) {
    let b=buffers.get(a);
    if (b && b.version===a.version && b.used>=used) return b;
    if (b && used<a.count && !a.isInterleavedBufferAttribute && a.array instanceof Float32Array && b.gpu.size>=a.array.byteLength) {
      queue.writeBuffer(b.gpu,0,a.array,0,used*a.itemSize);
      b.version=a.version;
      b.used=used;
      return b;
    }
    let data=index ? a.array : floats(a);
    if (data.byteLength%4) { const more=new data.constructor(data.length+1); more.set(data); data=more; }
    if (!b || b.gpu.size<data.byteLength) {
      b?.gpu.destroy();
      b={gpu:device.createBuffer({size:Math.max(16,data.byteLength),usage:GPUBufferUsage.COPY_DST|(index ? GPUBufferUsage.INDEX : GPUBufferUsage.VERTEX|GPUBufferUsage.STORAGE)}),format:data instanceof Uint32Array ? 'uint32' : 'uint16'};
      buffers.set(a,b);
    }
    queue.writeBuffer(b.gpu,0,data);
    b.version=a.version;
    b.used=a.count;
    return b;
  }
  function watch(geometry) {
    if (known.has(geometry)) return;
    known.add(geometry);
    geometry.addEventListener('dispose',()=>{
      for (const a of [geometry.index,...Object.values(geometry.attributes)]) if (a) { buffers.get(a)?.gpu.destroy(); buffers.delete(a); }
      known.delete(geometry);
    });
  }
  // Eight buffers are all that every device takes. The four rows of a matrix share one, and
  // if there are still too many, everything that belongs to an instance goes into a single one.
  const packed=new WeakMap();
  function wiring(wires,object) {
    const slots=new Map();
    for (const w of wires) {
      const id=w.attribute ?? w;
      if (!slots.has(id)) slots.set(id,{attribute:w.attribute,stride:w.stride,instanced:w.instanced,parts:[]});
      slots.get(id).parts.push(w);
    }
    let list=[...slots.values()];
    if (list.length>8) {
      const own=list.filter(s=>s.instanced && s.attribute), stride=own.reduce((n,s)=>n+s.stride,0);
      let base=0;
      const parts=own.flatMap(s=>{ const at=base; base+=s.stride; return s.parts.map(w=>({...w,offset:w.offset+at})); });
      list=[...list.filter(s=>!own.includes(s)),{pack:own.map(s=>s.attribute),owner:object.geometry,stride,instanced:true,parts}];
    }
    return list;
  }
  function pack({pack:list,owner,stride}) {
    const version=list.map(a=>a.version).join(), n=stride/4, count=Math.min(...list.map(a=>a.count));
    let b=packed.get(owner);
    if (b?.version===version) return b.gpu;
    if (!b) packed.set(owner,b={gpu:device.createBuffer({size:stride*count,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST}),data:new Float32Array(n*count)});
    let base=0;
    for (const a of list) {
      const from=a.array, k=a.itemSize;
      for (let i=0;i<count;i++) for (let j=0;j<k;j++) b.data[n*i+base+j]=from[k*i+j];
      base+=k;
    }
    queue.writeBuffer(b.gpu,0,b.data);
    b.version=version;
    return b.gpu;
  }
  const nothing=device.createBuffer({size:16,usage:GPUBufferUsage.VERTEX|GPUBufferUsage.COPY_DST});

  // ---- programs and pipelines ----
  const ring=device.createBuffer({size:RING,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const staging=new ArrayBuffer(RING), F=new Float32Array(staging), I=new Int32Array(staging);
  const compiled=new Map(), kept=new WeakMap(), pipelines=new Map();
  const VISIBLE=[GPUShaderStage.VERTEX,GPUShaderStage.FRAGMENT];
  function program(material) {
    const before=kept.get(material);
    if (before?.version===material.version) return before.p;
    const key=material.isMeshDepthMaterial ? 'caster' : shaderKey(material.vertexShader,material.fragmentShader,material.defines ?? {});
    let p=compiled.get(key);
    if (!p) {
      const source=key==='caster' ? CASTER : programs[key];
      if (!source) throw new Error('No WGSL for '+(material.name || key));
      const stages=[source.vertex,source.fragment].map((stage,i)=>stage && {...stage,visibility:VISIBLE[i],
        module:device.createShaderModule({code:'diagnostic(off,derivative_uniformity);\n'+stage.code}),
        layout:device.createBindGroupLayout({entries:[
          ...stage.at<0 ? [] : [{binding:stage.at,visibility:VISIBLE[i],buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:stage.size}}],
          ...stage.textures.flatMap(([,at,sampler,kind])=>[
            {binding:at,visibility:VISIBLE[i],texture:{sampleType:['float','depth','unfilterable-float','float'][kind],viewDimension:kind===3 ? '2d-array' : '2d'}},
            {binding:sampler,visibility:VISIBLE[i],sampler:{type:['filtering','comparison','non-filtering','filtering'][kind]}}])]}),groups:new Map()});
      p={key,id:++serial,points:source.points,stages,layout:device.createPipelineLayout({bindGroupLayouts:stages.filter(Boolean).map(s=>s.layout)})};
      compiled.set(key,p);
    }
    kept.set(material,{p,version:material.version});
    return p;
  }
  const blend=m=>{
    if (m.blending===5) {
      const src=FACTOR[m.blendSrc], dst=FACTOR[m.blendDst], part=(a,b)=>({srcFactor:a,dstFactor:b,operation:'add'});
      return {color:part(src,dst),alpha:part(FACTOR[m.blendSrcAlpha] ?? src,FACTOR[m.blendDstAlpha] ?? dst)};
    }
    if (!m.transparent || !m.blending) return undefined;
    const on=m.blending===2 ? 'one' : 'one-minus-src-alpha';
    return {color:{srcFactor:'src-alpha',dstFactor:on,operation:'add'},alpha:{srcFactor:'one',dstFactor:on,operation:'add'}};
  };
  // Which buffer feeds which input. An attribute that the geometry lacks reads as zero.
  function inputs(p,object) {
    const g=object.geometry;
    return p.stages[0].inputs.map(([name,location,size])=>{
      const matrix=/^instanceMatrix_(\d)$/.exec(name);
      if (matrix) return {location,size:4,attribute:object.instanceMatrix,offset:16*matrix[1],stride:64,instanced:true};
      const attribute=name==='instanceColor' ? object.instanceColor : g.attributes[name];
      const n=attribute?.itemSize ?? size;
      return {location,size:Math.min(n,4),attribute,offset:0,stride:attribute ? 4*n : 0,instanced:p.points===1 || name==='instanceColor' || !!attribute?.isInstancedBufferAttribute};
    });
  }
  // The last answers for each object: naming the pipeline of a draw takes longer than the draw.
  const answers=new WeakMap();
  const fed=(object,name)=>name==='instanceColor' ? object.instanceColor : object.geometry.attributes[name];
  function pipelineOf(p,object,m,side,s) {
    const flipped=object.matrixWorld.determinant()<0, names=p.stages[0].inputs;
    let list=answers.get(object);
    if (!list) answers.set(object,list=[]);
    for (const a of list) if (a.p===p && a.m===m && a.version===m.version && a.geometry===object.geometry && a.side===side && a.flipped===flipped && a.format===s.format && a.samples===s.samples && a.depthFormat===s.depthFormat
      && a.transparent===m.transparent && a.blending===m.blending && a.depthTest===m.depthTest && a.depthWrite===m.depthWrite && a.matrix===object.instanceMatrix && names.every(([name],i)=>a.attributes[i]===fed(object,name))) return a.answer;
    const answer=pipeline(p,object,m,side,s);
    if (list.length>7) list.shift();
    list.push({p,m,version:m.version,geometry:object.geometry,side,flipped,format:s.format,samples:s.samples,depthFormat:s.depthFormat,
      transparent:m.transparent,blending:m.blending,depthTest:m.depthTest,depthWrite:m.depthWrite,matrix:object.instanceMatrix,attributes:names.map(([name])=>fed(object,name)),answer});
    return answer;
  }
  function pipeline(p,object,m,side,s,later) {
    const wires=wiring(inputs(p,object),object), flipped=(side===1)!==(object.matrixWorld.determinant()<0), depth=!!s.depthFormat;
    const mix=blend(m), key=[p.id,s.format,s.samples,s.depthFormat,side,flipped,m.depthTest,m.depthWrite,m.depthFunc,m.colorWrite,m.alphaToCoverage,m.polygonOffset && [m.polygonOffsetFactor,m.polygonOffsetUnits],
      mix && JSON.stringify(mix),wires.map(w=>[w.stride,w.instanced,w.parts.map(x=>[x.location,x.size,x.offset])])].join('|');
    let found=pipelines.get(key);
    if (found?.gpu || found && later) return {wires,found};
    const [v,f]=p.stages, targets=s.format ? [{format:s.format,writeMask:m.colorWrite ? 15 : 0,...mix ? {blend:mix} : {}}] : [];
    const descriptor={layout:p.layout,
      vertex:{module:v.module,entryPoint:'main',buffers:wires.map(w=>({arrayStride:w.stride,stepMode:w.instanced ? 'instance' : 'vertex',attributes:w.parts.map(x=>({shaderLocation:x.location,offset:x.offset,format:x.size===1 ? 'float32' : 'float32x'+x.size}))}))},
      ...f ? {fragment:{module:f.module,entryPoint:'main',targets}} : targets.length ? {fragment:undefined} : {},
      // Turning the picture over also turns the way its triangles run.
      primitive:{topology:p.points ? 'triangle-strip' : 'triangle-list',frontFace:flipped ? 'ccw' : 'cw',cullMode:side===2 || p.points ? 'none' : 'back'},
      ...depth ? {depthStencil:{format:s.depthFormat,depthWriteEnabled:m.depthTest && m.depthWrite,depthCompare:m.depthTest ? 'less-equal' : 'always',
        ...m.polygonOffset && !p.points ? {depthBias:m.polygonOffsetUnits,depthBiasSlopeScale:m.polygonOffsetFactor} : {}}} : {},
      multisample:{count:s.samples,alphaToCoverageEnabled:!!m.alphaToCoverage && s.samples>1}};
    if (later) {
      found={gpu:null};
      pipelines.set(key,found);
      device.createRenderPipelineAsync(descriptor).then(gpu=>{ found.gpu??=gpu; },error=>{ found.error=error; console.error('WebGPU pipeline',error.message); });
    } else {
      found??={};
      found.gpu=device.createRenderPipeline(descriptor);
      pipelines.set(key,found);
    }
    return {wires,found};
  }

  // ---- drawing ----
  const viewProjection=new T.Matrix4(), frustum=new T.Frustum(), at=new T.Vector3(), modelView=new T.Matrix4(), normal=new T.Matrix3();
  const vector=(o,kind,value)=>{
    if (value.isColor) { F[o]=value.r; F[o+1]=value.g; F[o+2]=value.b; return; }
    F[o]=value.x; F[o+1]=value.y;
    if (kind>2) F[o+2]=value.z;
    if (kind>3) F[o+3]=value.w;
  };
  function write(base,[name,offset,kind,count],value) {
    const o=(base+offset)>>2;
    if (value==null) return;
    if (kind===16) { if (count===1) F.set(value.elements,o); else value.forEach((m,i)=>F.set(m.elements,o+16*i)); return; }
    if (kind===9) { const e=value.elements; for (let c=0;c<3;c++) for (let r=0;r<3;r++) F[o+4*c+r]=e[3*c+r]; return; }
    if (kind===0) { I[o]=+value; return; }
    if (count===1) return kind===1 ? void (F[o]=value) : vector(o,kind,value);
    const flat=typeof value[0]==='number';
    for (let i=0;i<count;i++) {
      if (!flat) { if (value[i]) vector(o+4*i,kind,value[i]); }
      else for (let k=0;k<kind;k++) F[o+4*i+k]=value[kind*i+k] ?? 0;
    }
  }
  function collect(object,camera,items,background) {
    if (!object.visible) return;
    if (object.native) items[1].push({object,native:object.native,z:0,order:object.renderOrder});
    else if (object.layers.test(camera.layers) && (object.isMesh || object.isPoints)) {
      if (!object.frustumCulled || frustum.intersectsObject(object)) {
        at.setFromMatrixPosition(object.matrixWorld).applyMatrix4(viewProjection);
        const m=object.material;
        if (m.visible && object.geometry) items[m.transparent ? 1 : 0].push({object,m,z:at.z,order:object.renderOrder});
      }
    }
    for (const child of object.children) collect(child,camera,items,background);
  }
  // A large mesh can say which part of it lies where: g.cells=[{start,count,box}], in triangles'
  // corners or in instances. Only what the camera can see is drawn. g.shifted moves a box to where
  // the shader puts its corners.
  const box=new T.Box3(), cells=[];
  // With g.nearFirst they come in that order: less is shaded and then painted over.
  const spot=new T.Vector3();
  function seen(g,object) {
    cells.length=0;
    for (const cell of g.cells) {
      // Two objects can share a mesh and each take the cells that are marked as its own.
      if (object.deep!==undefined && object.deep!==!!cell.deep) continue;
      box.copy(cell.box);
      g.shifted?.(box);
      if (!frustum.intersectsBox(box.applyMatrix4(object.matrixWorld))) continue;
      const last=cells[cells.length-1];
      if (g.nearFirst) cells.push({start:cell.start,count:cell.count,away:box.distanceToPoint(spot)});
      else if (last && last.start+last.count===cell.start) last.count+=cell.count;
      else cells.push({start:cell.start,count:cell.count});
    }
    return g.nearFirst ? cells.sort((a,b)=>a.away-b.away) : cells;
  }
  function lay() {
    if (!finished) return;
    const encoder=device.createCommandEncoder();
    encoder.copyTextureToTexture({texture:finished.gpu},{texture:screen.gpu},[screen.width,screen.height]);
    queue.submit([encoder.finish()]);
    finished=null;
    screen.drawn=true;
  }
  const view=new T.Vector2(), finer=[new T.Vector2(),new T.Vector2()];
  function render(root,camera) {
    if (!target) lay();
    if (root.matrixWorldAutoUpdate) root.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(viewProjection);
    spot.setFromMatrixPosition(camera.matrixWorld);
    const items=[[],[]];
    collect(root,camera,items);
    items[0].sort((a,b)=>a.order-b.order || a.m.id-b.m.id || a.z-b.z || a.object.id-b.object.id);
    items[1].sort((a,b)=>a.order-b.order || b.z-a.z || a.object.id-b.object.id);
    const s=surface(target), encoder=device.createCommandEncoder(), clears=api.autoClear || !s.drawn;
    const back=root.background?.isColor ? root.background : clearColour;
    view.set(s.width,s.height).multiplyScalar(api.finer[1]);
    api.finer.forEach((f,i)=>finer[i].set(-Math.log2(f),1/f));
    const pass=encoder.beginRenderPass({
      colorAttachments:s.format ? [{view:s.many ?? s.view,...s.many ? {resolveTarget:s.view} : {},clearValue:{r:back.r,g:back.g,b:back.b,a:root.background?.isColor ? 1 : clearColour.a},
        loadOp:clears ? 'clear' : 'load',storeOp:s.many && !api.continues ? 'discard' : 'store'}] : [],
      ...s.depth ? {depthStencilAttachment:{view:s.depth,depthClearValue:1,depthLoadOp:clears || clearsDepth ? 'clear' : 'load',depthStoreOp:s.single && api.keepsDepth || s.samples===1 && s.depthTexture || api.continues ? 'store' : 'discard'}} : {}});
    if (api.region) { pass.setViewport(...api.region,0,1); pass.setScissorRect(...api.region); }
    clearsDepth=false;
    s.drawn=true;
    if (!target) screen.drawn=true;
    let used=0, last=null;
    const draw=({object,m},side)=>{
      const g=object.geometry, p=program(m), {wires,found}=pipelineOf(p,object,m,side,s);
      const count=object.isInstancedMesh ? object.count : g.isInstancedBufferGeometry ? g.instanceCount : 1;
      if (!count) return;
      const parts=g.cells && seen(g,object);
      if (parts && !parts.length) return;
      watch(g);
      if (found.gpu!==last) pass.setPipeline(last=found.gpu);
      modelView.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld);
      p.stages.forEach((stage,i)=>{
        if (!stage) return;
        const offset=used;
        if (stage.at>=0) {
          if (used+stage.size>RING) throw new Error('Too many draws for the ring of uniforms');
          for (const u of stage.uniforms) {
            const name=u[0];
            write(offset,u,name==='modelMatrix' ? object.matrixWorld : name==='viewMatrix' ? camera.matrixWorldInverse : name==='projectionMatrix' ? camera.projectionMatrix
              : name==='modelViewMatrix' ? modelView : name==='normalMatrix' ? normal.getNormalMatrix(modelView) : name==='cameraPosition' ? at.setFromMatrixPosition(camera.matrixWorld)
              : name==='pointView_' ? view : name==='finer_' ? finer[0] : name==='finerMoving_' ? finer[1] : m.uniforms?.[name.replace(/_b$/,'')]?.value ?? m.uniforms?.[name]?.value);
          }
          used+=Math.ceil(stage.size/256)*256;
        }
        const pictures_=stage.textures.map(([name,,,kind])=>{
          const t=m.uniforms[name]?.value;
          const e=picture(t);
          return e!==blank ? e : kind===1 ? blankDepth : kind===3 ? blankStack : e;
        });
        const key=pictures_.map((e,k)=>e.id+(stage.textures[k][3]===1 ? 'c' : '')).join();
        let group=stage.groups.get(key);
        if (!group) {
          if (stage.groups.size>48) stage.groups.clear();
          group=device.createBindGroup({layout:stage.layout,entries:[
            ...stage.at<0 ? [] : [{binding:stage.at,resource:{buffer:ring,size:stage.size}}],
            ...stage.textures.flatMap(([name,where,sampler,kind],k)=>[{binding:where,resource:pictures_[k].view},{binding:sampler,resource:samplerFor(m.uniforms[name]?.value,kind)}])]});
          stage.groups.set(key,group);
        }
        pass.setBindGroup(i,group,stage.at<0 ? [] : [offset]);
      });
      const range=g.drawRange, position=g.attributes.position;
      wires.forEach((w,i)=>{
        const a=w.attribute;
        pass.setVertexBuffer(i,w.pack ? pack(w) : a ? upload(a,false,w.instanced ? Math.min(a.count,p.points ? range.start+range.count : count) : a.count).gpu : nothing);
      });
      if (p.points) pass.draw(4,Math.min(position.count-range.start,range.count),0,range.start);
      else if (g.index) {
        const b=upload(g.index,true);
        pass.setIndexBuffer(b.gpu,b.format);
        if (parts) for (const part of parts) g.isInstancedBufferGeometry ? pass.drawIndexed(g.index.count,part.count,0,0,part.start) : pass.drawIndexed(part.count,count,part.start);
        else pass.drawIndexed(Math.min(g.index.count-range.start,range.count),count,range.start);
      } else if (parts) for (const part of parts) pass.draw(position.count,part.count,0,part.start);
      else pass.draw(Math.min(position.count-range.start,range.count),count,range.start);
    };
    for (const list of items) for (const item of list) {
      // Drawn by a simulation from its own buffers.
      if (item.native) { item.native(pass,{camera,surface:s}); last=null; }
      else if (item.m.transparent && item.m.side===2 && !item.m.forceSinglePass) { draw(item,1); draw(item,0); }
      else draw(item,item.m.side);
    }
    pass.end();
    if (s.single && api.keepsDepth) resolveDepth(encoder,s);
    if (s.colour?.mipLevelCount>1) mipmaps(s.colour,encoder);
    if (used) queue.writeBuffer(ring,0,staging,0,used);
    queue.submit([encoder.finish()]);
    if (!target) schedule();
  }
  function schedule() {
    if (!scheduled) { scheduled=true; queueMicrotask(present); }
  }
  function present() {
    scheduled=false;
    const encoder=device.createCommandEncoder();
    blit(encoder,'turn',(finished ?? screen).view,context.getCurrentTexture().createView(),shown);
    queue.submit([encoder.finish()]);
  }
  // Build what the main picture needs without waiting for it, or a pass that draws into a picture of its own:
  // into is a render target, or null for the screen.
  // The renderer's own pipelines and those of the simulations are waited for with every call.
  const waiting=new WeakMap(), copies={}, ours=[];
  waiting.set(copies,ours);
  function compile(root,_camera,_scene,...into) {
    const found=new Set(), s=into.length ? shape(into[0]) : api.main ? surface(api.main) : surface(null);
    if (!copies.asked) {
      copies.asked=true;
      // The copies the first picture makes: mipmaps of both kinds of picture, the nearest depth, the canvas.
      ours.push(...[['half','rgba8unorm'],['half','rgba16float'],['turn',shown]].map(([entry,format])=>{
        const key=entry+format;
        if (!blits.has(key)) blits.set(key,ahead({},blitDescriptor(entry,format)));
        return blits.get(key);
      }),depthFound.gpu ? depthFound : ahead(depthFound,depthDescriptor));
    }
    found.add(copies);
    root.traverse(object=>{
      // A simulation that draws from its own buffers can make its pipelines for this picture ahead.
      const ready=object.native?.prepare?.(s);
      if (ready) { waiting.set(object,[ready].flat()); found.add(object); }
      const m=object.material;
      if (!m || !object.geometry) return;
      found.add(m);
      const p=program(m), list=waiting.get(m) ?? [];
      waiting.set(m,list);
      const sides=m.transparent && m.side===2 && !m.forceSinglePass ? [1,0] : [m.side];
      for (const side of sides) list.push(pipeline(p,object,m,side,!into.length && object.frustumCulled===false && !object.parent && !m.depthTest ? {...s,samples:1,depthFormat:undefined,format:s.format} : s,true).found);
    });
    return found;
  }

  let copied=null, reading=false;
  const api={
    device,autoClear:true,main:null,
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
    render,compile,pour,present,picture,surface,
    // Show the picture of a render target that is as large as the canvas.
    show(t) { finished=picture(t); schedule(); },
    // A texture that a compute pass fills, for shaders that read it as any other.
    adopt(t,gpu,dimension) { pictures.set(t,wrapPicture(gpu,{version:0,dimension})); },
    setSize:resize,
    getDrawingBufferSize:v=>v.set(screen.width,screen.height),
    setRenderTarget(t) { target=t ?? null; if (target) surface(target); },
    setClearColor(colour,alpha=1) { const c=new T.Color(colour); Object.assign(clearColour,{r:c.r,g:c.g,b:c.b,a:alpha}); },
    clearDepth() { clearsDepth=true; },
    initTexture:picture,
    copyFramebufferToTexture(_,t) {
      lay();
      const {width,height}=screen, entry=store(t,width,height,'rgba8unorm',1), encoder=device.createCommandEncoder();
      encoder.copyTextureToTexture({texture:screen.gpu},{texture:entry.gpu},[width,height]);
      queue.submit([encoder.finish()]);
    },
    // The first columns of a small picture of numbers, a picture or two later. While they are on their way nobody asks again.
    read(t,columns,then) {
      if (reading) return;
      const {colour,height}=surface(t), row=256*Math.ceil(columns*16/256), size=row*height;
      if (!(copied?.size>=size)) { copied?.destroy(); copied=device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}); }
      const encoder=device.createCommandEncoder(), from=copied;
      encoder.copyTextureToBuffer({texture:colour},{buffer:from,bytesPerRow:row},[columns,height]);
      queue.submit([encoder.finish()]);
      reading=true;
      from.mapAsync(GPUMapMode.READ,0,size).then(()=>{ then(new Float32Array(from.getMappedRange(0,size).slice(0)),row/4); from.unmap(); reading=false; },()=>{ reading=false; });
    },
    isReady:m=>(waiting.get(m) ?? []).every(x=>('made' in x ? x.made : x.gpu) || x.error),
    // A compute pipeline made in the background, for a simulation to set as .gpu. The first picture waits
    // for it; whoever asks for it before it is there gets it made at once.
    compute(descriptor) {
      const found={made:null,get gpu() { return this.made??=device.createComputePipeline(descriptor); }};
      device.createComputePipelineAsync(descriptor).then(p=>{ found.made??=p; },error=>{ found.error=error; console.error('WebGPU pipeline',error.message); });
      ours.push(found);
      return found;
    },
    // Resolves once the graphics card has finished everything so far.
    done:()=>queue.onSubmittedWorkDone(),
    dispose() { device.destroy(); }
  };
  return api;
}
