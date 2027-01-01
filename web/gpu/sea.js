// The wind sea as a spectrum. Four square patches of water, from 187 m down to 2.3 m across,
// each the sum of 65,536 waves that travel at their own speed, added up by a Fourier transform
// in every frame. Size and direction follow the forecast wind of the hour. The swell is not in
// here: the breaking wave comes from the forecast directly (unfolded() in web/ocean.js).
//
// The spectrum is Phillips' equilibrium range with the peak of a sea that has grown for a while
// (Hasselmann et al. 1973), and the short waves of Elfouhaily et al. (1997) on top. Together
// their slopes reach 80 to 90% of what Cox and Munk (1954) measured from the glitter of the sun
// from 3 to 12 m/s of wind; without the short waves it was 70% at 5 m/s and 37% at 12. The shader
// adds the rest to the roughness. A little sea from outside the bay is left on a calm day.

export const PATCHES=[187,43,9.7,2.3];

const code=n=>`
struct Wind{to:vec2f,speed:f32,clock:f32};
@group(0) @binding(0) var<uniform> wind:Wind;
@group(0) @binding(1) var<storage,read_write> waves:array<vec4f>;
@group(0) @binding(2) var slopes:texture_storage_2d_array<rgba16float,write>;
@group(0) @binding(3) var heights:texture_storage_2d_array<rgba16float,write>;
const N=${n}u; const BITS=${Math.log2(n)}u; const TAU=6.28318530718;
const LENGTH=vec4f(${PATCHES.map(l=>l.toFixed(1)).join()});
fn hash(n:u32)->u32{
  var x=n*747796405u+2891336453u;
  x=((x>>((x>>28u)+4u))^x)*277803737u;
  return (x>>22u)^x;
}
// Two independent numbers with a normal distribution for each wave.
fn chance(q:vec2i,patch_:u32)->vec2f{
  let a=hash(u32(q.x+1024)+hash(u32(q.y+1024)+hash(patch_*9176u+14u))); let b=hash(a);
  let r=sqrt(-2.*log(max(1e-7,f32(a)/4294967295.))); let t=TAU*f32(b)/4294967295.;
  return r*vec2f(cos(t),sin(t));
}
// Energy of the waves around this wave vector, m^4.
fn energy(k:vec2f)->f32{
  let s=max(1e-4,length(k)); let way=k/s;
  let u=max(1.4,wind.speed);
  // The peak of the sea that this wind raises over some tens of kilometres.
  let peak=9.81/(u*u)*1.55;
  let along=dot(way,wind.to);
  let far=smoothstep(1.,12.,s/peak);
  // Near the peak the waves run with the wind, short ones go nearly every way.
  let spread=mix(pow(max(0.,.5+.5*along),7.)*2.7,.62+.38*(2.*along*along-1.)*.75+.18*along,far)/TAU;
  let blown=.0081*smoothstep(.4,4.5,wind.speed)*exp(-1.25*pow(peak/s,2.))*(1.+1.6*exp(-pow((sqrt(s/peak)-1.)/.10,2.)*.5))*spread;
  let swell=normalize(vec2f(.35,1.)); let onward=dot(way,swell);
  // Even glassy water is never a mirror. Its last ripples run every way.
  let left=(.0030*exp(-1.25*pow(.55/s,2.))*exp(-pow(s/9.,1.5))*(.25+.75*max(0.,onward))*1.6+.0021*smoothstep(3.,20.,s)*exp(-pow(s/150.,2.)))/TAU;
  // Short gravity and capillary waves, under half a metre. The wind raises them at once, more
  // than in proportion, and they carry most of the slopes that Cox and Munk measured: the
  // saturation range of Elfouhaily et al. (1997, eq. 41 to 44 and 57), with the friction
  // velocity of Wu's (1982) drag. Nearly the same every way. Heights do not change.
  let friction=max(.001,wind.speed*sqrt((.8+.065*u)*1e-3));
  let ruled=.01*select(1.+3.*log(friction/.23),1.+log(friction/.23),friction<=.23);
  let speed=sqrt(9.81/s+7.4e-5*s);
  let even=tanh(.1733+.13*friction/.23*pow(.23/speed,2.5));
  // Multiplied out: WGSL leaves pow() of a negative number open.
  let off=s/370.-1.;
  let ripples=max(0.,ruled)*(.23/speed)*exp(-.25*off*off)*smoothstep(3.,12.,s)*(1.+even*(2.*along*along-1.))/TAU;
  // The skin of the water stops waves of a few millimetres.
  return .5*(blown+left+ripples)/(s*s*s*s)*exp(-pow(s/420.,2.));
}
fn start(q:vec2i,patch_:u32)->vec2f{
  let size=LENGTH[patch_]; let k=TAU*vec2f(q)/size; let s=length(k);
  if(q.x==0 && q.y==0){return vec2f(0.);}
  // Every wave belongs to one patch. The finer patch takes over where it fits six times.
  var share=1.;
  if(patch_<3u){share*=1.-smoothstep(.8,1.2,s*LENGTH[patch_+1u]/TAU/6.);}
  if(patch_>0u){share*=smoothstep(.8,1.2,s*size/TAU/6.);}
  return .5*chance(q,patch_)*sqrt(energy(k)*share)*TAU/size;
}
fn times(a:vec2f,b:vec2f)->vec2f{return vec2f(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
@compute @workgroup_size(8,8) fn evolve(@builtin(global_invocation_id) id:vec3u){
  let q=vec2i(select(vec2i(id.xy),vec2i(id.xy)-vec2i(i32(N)),id.xy>=vec2u(N/2u)));
  let k=TAU*vec2f(q)/LENGTH[id.z]; let s=length(k);
  let rate=sqrt(9.81*s*tanh(min(20.,8.*s))+7.4e-5*s*s*s);
  let turn=vec2f(cos(rate*wind.clock),-sin(rate*wind.clock));
  let a=times(start(q,id.z),turn); let b=start(-q,id.z);
  let h=a+times(vec2f(b.x,-b.y),vec2f(turn.x,-turn.y));
  // Two real fields travel through one complex transform: height with slope along x, slope along z.
  let ih=vec2f(-h.y,h.x);
  let sx=ih*k.x; let sz=ih*k.y;
  waves[id.z*N*N+id.y*N+id.x]=vec4f(h+vec2f(-sx.y,sx.x),sz);
}
var<workgroup> line:array<vec4f,N>;
fn transform(j:u32){
  for(var s=0u;s<BITS;s++){
    let half=1u<<s; let at=j&(half-1u); let i=(j>>s)*(half<<1u)+at;
    let angle=TAU*f32(at)/f32(half<<1u); let w=vec2f(cos(angle),sin(angle));
    let a=line[i]; let b=line[i+half]; let c=vec4f(times(b.xy,w),times(b.zw,w));
    line[i]=a+c; line[i+half]=a-c;
    workgroupBarrier();
  }
}
fn reversed(i:u32)->u32{return reverseBits(i)>>(32u-BITS);}
@compute @workgroup_size(N/2u) fn rows(@builtin(local_invocation_id) l:vec3u,@builtin(workgroup_id) g:vec3u){
  let base=g.z*N*N+g.x*N; let j=l.x;
  line[2u*j]=waves[base+reversed(2u*j)]; line[2u*j+1u]=waves[base+reversed(2u*j+1u)];
  workgroupBarrier();
  transform(j);
  waves[base+2u*j]=line[2u*j]; waves[base+2u*j+1u]=line[2u*j+1u];
}
fn keep(p:vec2u,patch_:u32,v:vec4f){
  textureStore(slopes,p,patch_,vec4f(v.y,v.z,v.y*v.y+v.z*v.z,0.));
  if(patch_<2u){textureStore(heights,p,patch_,vec4f(v.x,0.,0.,0.));}
}
@compute @workgroup_size(N/2u) fn columns(@builtin(local_invocation_id) l:vec3u,@builtin(workgroup_id) g:vec3u){
  let base=g.z*N*N+g.x; let j=l.x;
  line[2u*j]=waves[base+reversed(2u*j)*N]; line[2u*j+1u]=waves[base+reversed(2u*j+1u)*N];
  workgroupBarrier();
  transform(j);
  keep(vec2u(g.x,2u*j),g.z,line[2u*j]); keep(vec2u(g.x,2u*j+1u),g.z,line[2u*j+1u]);
}`;
// Each level averages four cells of the one above. For the squared slope that keeps the
// roughness which a distant pixel can no longer resolve.
const SHRINK=`
@group(0) @binding(0) var above:texture_2d_array<f32>;
@group(0) @binding(1) var below:texture_storage_2d_array<rgba16float,write>;
@compute @workgroup_size(8,8) fn shrink(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=textureDimensions(below))){return;}
  let p=id.xy*2u; let i=id.z;
  textureStore(below,id.xy,i,.25*(textureLoad(above,p,i,0)+textureLoad(above,p+vec2u(1u,0u),i,0)+textureLoad(above,p+vec2u(0u,1u),i,0)+textureLoad(above,p+vec2u(1u,1u),i,0)));
}`;

export function createSea(T,renderer,{uniforms,fine}) {
  const {device}=renderer, queue=device.queue, n=fine ? 256 : 128, levels=1+Math.log2(n), U=GPUBufferUsage, X=GPUTextureUsage;
  const wind=device.createBuffer({size:16,usage:U.UNIFORM|U.COPY_DST}), waves=device.createBuffer({size:16*4*n*n,usage:U.STORAGE});
  const make=layers=>device.createTexture({size:[n,n,layers],format:'rgba16float',mipLevelCount:levels,usage:X.STORAGE_BINDING|X.TEXTURE_BINDING});
  const slopes=make(4), heights=make(2), store=(t,level)=>t.createView({dimension:'2d-array',baseMipLevel:level,mipLevelCount:1});
  for (const [name,gpu] of [['seaSlope',slopes],['seaHeight',heights]]) {
    const t=new T.Texture();
    Object.assign(t,{isSimulated:true,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,magFilter:T.LinearFilter,minFilter:T.LinearMipmapLinearFilter,anisotropy:fine ? 8 : 4});
    renderer.adopt(t,gpu,'2d-array');
    uniforms[name].value=t;
  }
  const view=GPUShaderStage.COMPUTE, wet={access:'write-only',format:'rgba16float',viewDimension:'2d-array'};
  const layout=device.createBindGroupLayout({entries:[{binding:0,visibility:view,buffer:{type:'uniform'}},{binding:1,visibility:view,buffer:{type:'storage'}},
    {binding:2,visibility:view,storageTexture:wet},{binding:3,visibility:view,storageTexture:wet}]});
  const module=device.createShaderModule({code:code(n)}), pipes=['evolve','rows','columns'].map(entryPoint=>renderer.compute({layout:device.createPipelineLayout({bindGroupLayouts:[layout]}),compute:{module,entryPoint}}));
  const group=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:wind}},{binding:1,resource:{buffer:waves}},{binding:2,resource:store(slopes,0)},{binding:3,resource:store(heights,0)}]});
  // Its own layout, so that it too is made in the background (renderer.compute).
  const halving=device.createBindGroupLayout({entries:[{binding:0,visibility:view,texture:{sampleType:'unfilterable-float',viewDimension:'2d-array'}},{binding:1,visibility:view,storageTexture:wet}]});
  const shrink=renderer.compute({layout:device.createPipelineLayout({bindGroupLayouts:[halving]}),compute:{module:device.createShaderModule({code:SHRINK}),entryPoint:'shrink'}});
  const steps=[];
  for (const [t,layers] of [[slopes,4],[heights,2]]) for (let i=1;i<levels;i++)
    steps.push([device.createBindGroup({layout:halving,entries:[{binding:0,resource:store(t,i-1)},{binding:1,resource:store(t,i)}]}),Math.max(1,n>>i>>3),layers]);
  let last=null;
  return {update() {
    const v=uniforms.windVelocity.value, speed=Math.hypot(v.x,v.y), clock=uniforms.clock.value, key=[v.x,v.y,clock].join();
    if (key===last) return;
    last=key;
    queue.writeBuffer(wind,0,new Float32Array([speed>.05 ? v.x/speed : 0,speed>.05 ? v.y/speed : 1,speed,clock]));
    const encoder=device.createCommandEncoder(), pass=encoder.beginComputePass();
    pass.setBindGroup(0,group);
    pass.setPipeline(pipes[0].gpu);
    pass.dispatchWorkgroups(n/8,n/8,4);
    pass.setPipeline(pipes[1].gpu);
    pass.dispatchWorkgroups(n,1,4);
    pass.setPipeline(pipes[2].gpu);
    pass.dispatchWorkgroups(n,1,4);
    pass.setPipeline(shrink.gpu);
    for (const [g,size,layers] of steps) { pass.setBindGroup(0,g); pass.dispatchWorkgroups(size,size,layers); }
    pass.end();
    queue.submit([encoder.finish()]);
  }};
}
