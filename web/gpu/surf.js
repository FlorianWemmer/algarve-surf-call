// White water as a simulation. The forecast wave of web/ocean.js stays the skeleton: how high it
// is, where and when it breaks. The scene draws what the simulation has to know into two small
// pictures (waveMaps() in ocean.js):
//   waves  from above: height, how much it breaks, speed toward the beach, speed upward
//   lip    along the crest: where it is, its speed, how high it is and how much it throws
// From these lip.js lets the crest throw its sheet of water. Another compute pass lets drops fly
// where the sheet tears and lands, and a third carries the foam that all this leaves behind.
import {createLip, NODE} from './lip.js';

const COMMON=`
struct Sea{
  frame:vec4f,        // middle of the field, its size, metres
  wind:vec4f,         // m/s along x and z, then face in m and speed of the crest in m/s
  time:vec4f,         // clock, step, number of the step, drift along the beach
  sun:vec4f,          // way to the sun, how much of it comes through
  sunlight:vec4f, sky:vec4f, haze:vec4f,
  view:mat4x4f, projection:mat4x4f,
  size:vec4f,         // cells across and down, drops, shutter in s
  lip:vec4f,          // half length of the lip line, columns, height of the picture in pixels, foam life in s
};
@group(0) @binding(0) var<uniform> sea:Sea;
fn hash(n:u32)->u32{
  var x=n*747796405u+2891336453u;
  x=((x>>((x>>28u)+4u))^x)*277803737u;
  return (x>>22u)^x;
}
fn uvOf(p:vec2f)->vec2f{return (p-sea.frame.xy)/sea.frame.zw+.5;}
fn lattice(p:vec2f)->f32{
  let i=vec2i(floor(p)); let f=fract(p); let u=f*f*(3.-2.*f);
  let a=vec2u(i+vec2i(40000));
  let h=vec4f(f32(hash(a.x+hash(a.y))),f32(hash(a.x+1u+hash(a.y))),f32(hash(a.x+hash(a.y+1u))),f32(hash(a.x+1u+hash(a.y+1u))))/4294967295.;
  return mix(mix(h.x,h.y,u.x),mix(h.z,h.w,u.x),u.y);
}`;

// Every drop: place and seconds left, speed and size. The sign of the size tells mist from water.
const DROPS=NODE+`
struct Drop{at:vec3f,left:f32,speed:vec3f,size:f32};
@group(0) @binding(1) var<storage,read_write> drops:array<Drop>;
@group(0) @binding(2) var<storage,read_write> landed:array<atomic<u32>>;
@group(0) @binding(3) var waves:texture_2d<f32>;
@group(0) @binding(4) var lip:texture_2d<f32>;
@group(0) @binding(5) var soft:sampler;
@group(0) @binding(6) var<storage,read> nodes:array<Node>;
@group(0) @binding(7) var<storage,read_write> tallies:array<u32>;
var<private> seed:u32;
fn rnd()->f32{seed=hash(seed); return f32(seed)/4294967296.;}
fn along(row:i32,column:f32)->vec4f{
  let i=clamp(i32(column),0,i32(sea.lip.y)-2);
  return mix(textureLoad(lip,vec2i(i,row),0),textureLoad(lip,vec2i(i+1,row),0),clamp(column-f32(i),0.,1.));
}
fn launch(id:u32)->Drop{
  var d=Drop(vec3f(0.),0.,vec3f(0.),0.);
  let dt=sea.time.y; let face=sea.wind.z; let pace=sea.wind.w;
  let kind=rnd();
  if(kind<.62){
    if(kind<.54){
      let i=min(i32(rnd()*f32(COLUMNS*ROWS)),COLUMNS*ROWS-1); let n=nodes[i];
      let H=textureLoad(lip,vec2i(i%COLUMNS,2),0).x;
      if(kind<.20){
        // Where the sheet tears, its water flies on as drops.
        if(n.state!=1.){return d;}
        let torn=1.-n.whole; let tip=select(0.,1.,i/COLUMNS==ROWS-1);
        if(rnd()>dt*(30.*torn*smoothstep(0.,.06,n.whole)+5.*torn+7.*tip)){return d;}
        let mix_=vec3f(rnd()-.5,rnd()-.5,rnd()-.5);
        d.at=n.at+mix_*vec3f(1.2*DX,.10,.14);
        d.speed=n.speed*(.94+.10*rnd())+mix_*1.3;
        d.size=.003+.020*pow(rnd(),4.);
        d.left=2.5;
      }else{
        // Where it lands. What comes down hard and thick throws up the most.
        if(n.state!=2. || n.since>.26){return d;}
        let burst=lattice(vec2f(n.at.x*.8,n.wave*1.7+floor(sea.time.x*.6)));
        if(rnd()>dt*190.*mix(.25,1.5,burst*burst*1.6)*smoothstep(0.,.004*H*sqrt(H),n.water)*(1.-n.since/.26)){return d;}
        let r=rnd(); let depth=.62*H; let blow=length(n.speed-vec3f(0.,0.,pace));
        d.at=n.at+vec3f((rnd()-.5)*max(.7,DX),0.,(rnd()-.4)*.45*depth);
        d.at.y=textureSampleLevel(waves,soft,uvOf(d.at.xz),0.).x+.04+.1*rnd();
        // It bounces ahead, away from the face it fell on.
        let up=blow*(.16+.70*r*r+.34*step(.93,r)*rnd())*mix(.75,1.3,burst);
        d.speed=vec3f((rnd()-.5)*(1.2+.35*blow)+.4*n.speed.x,up,pace*(.55+.5*rnd())+(rnd()-.38)*blow*.55);
        d.size=.004+.036*pow(rnd(),4.);
        d.left=3.;
        if(rnd()<.018){d.size=-(.18+.40*rnd()); d.left=.9+1.2*rnd(); d.speed*=.55;}
      }
    }else{
      // Offshore wind tears the crest and carries it out to sea.
      let against=smoothstep(1.5,9.,-sea.wind.y);
      let column=rnd()*(sea.lip.y-1.); let crest=along(3,column); let H=along(2,column).x;
      if(crest.w<.05 || rnd()>crest.w*dt*(1.2+16.*against)){return d;}
      d.at=crest.xyz+vec3f(rnd()-.5,.04+.12*rnd(),(rnd()-.5)*.3*H);
      d.speed=vec3f((rnd()-.5)*.8,.7+1.5*rnd()*(1.+against),pace*(.75+.2*rnd()));
      // A strong offshore wind feathers a crest that has torn, a lip in the air or a crest well
      // into breaking: much of what it tears off is fine mist that hangs as a veil behind the lip.
      // Not before. Phones draw less of it.
      let rent=max(smoothstep(.5,.95,crest.w),smoothstep(.05,.30,along(0,column).w)*smoothstep(.12,.40,along(1,column).w));
      if(rnd()<.10+FEATHER*against*rent){d.size=-(.14+.30*rnd()); d.left=.9+1.4*rnd();}
      else{d.size=.002+.009*pow(rnd(),3.); d.left=2.4;}
    }
  }else{
    // Anywhere the water tumbles.
    let p=vec2f(rnd()-.5,rnd()-.5);
    let w=textureSampleLevel(waves,soft,p+.5,0.);
    let boil=lattice(p*sea.frame.zw*.55+vec2f(0.,-sea.time.x*1.3));
    if(rnd()>w.y*w.y*dt*34.*mix(.2,1.7,boil*boil)){return d;}
    let head=min(4.6,sqrt(9.81*face));
    let r=rnd();
    d.at=vec3f(sea.frame.x+p.x*sea.frame.z,w.x+.12,sea.frame.y+p.y*sea.frame.w);
    d.speed=vec3f((rnd()-.5)*1.6,head*(.22+.55*r*r)*mix(.6,1.3,boil),max(w.z,pace*.55)*(.8+.4*rnd()));
    d.size=.008+.05*pow(rnd(),3.2);
    d.left=2.2;
    if(rnd()<.016){d.size=-(.20+.35*rnd()); d.left=.7+1.*rnd();}
  }
  return d;
}
// One drop, one step further. Returns the seconds it has left.
fn carry(i:u32)->f32{
  if(i>=u32(sea.size.z)){return 0.;}
  seed=hash(i*7919u+u32(sea.time.z)*104729u);
  var d=drops[i];
  let dt=sea.time.y;
  if(d.left<=0.){
    d=launch(i);
    // Spread the births over the step, or they come in sheets.
    if(d.left>0.){d.at+=d.speed*dt*rnd();}
    drops[i]=d;
    return d.left;
  }
  let mist=d.size<0.;
  let wind=vec3f(sea.wind.x,0.,sea.wind.y)*.8;
  // Small drops soon move with the air, big ones hardly notice it.
  let drag=select(clamp(.0055/d.size,.04,2.4),2.1,mist);
  let gravity=select(9.81,.55,mist);
  let calm=exp(-drag*dt);
  d.speed=wind+(d.speed-wind)*calm;
  d.speed.y-=gravity*dt;
  if(mist){d.speed+=(vec3f(rnd(),rnd(),rnd())-.5)*2.2*dt;}
  d.at+=d.speed*dt;
  d.left-=dt;
  let uv=uvOf(d.at.xz);
  if(any(uv<vec2f(0.)) || any(uv>vec2f(1.))){d.left=0.; drops[i]=d; return 0.;}
  let w=textureSampleLevel(waves,soft,uv,0.);
  if(d.at.y<w.x && d.speed.y<w.w+.6){
    // It falls back in and leaves its bubbles, or skips once more.
    if(!mist){
      let cell=vec2u(uv*sea.size.xy);
      let area=sea.frame.z*sea.frame.w/(sea.size.x*sea.size.y);
      atomicAdd(&landed[cell.y*u32(sea.size.x)+cell.x],u32(1024.*min(1.,26.*d.size*d.size/area)));
    }
    if(mist || rnd()<.72 || d.size<.02){d.left=0.;}
    else{
      d.at.y=w.x+.01;
      d.speed=vec3f(d.speed.x*.5+(rnd()-.5)*.8,(-d.speed.y+w.w)*(.10+.24*rnd()),mix(d.speed.z,w.z,.5));
      d.size*=.62;
    }
  }
  drops[i]=d;
  return d.left;
}
var<workgroup> flying:atomic<u32>;
@compute @workgroup_size(64) fn fly(@builtin(global_invocation_id) id:vec3u,@builtin(workgroup_id) block:vec3u,@builtin(local_invocation_index) place:u32){
  if(carry(id.x)>0.){atomicAdd(&flying,1u);}
  workgroupBarrier();
  if(place==0u){tallies[block.x]=atomicLoad(&flying);}
}`;

// Needs a multiple of 4096 drops. Only a few drops in a hundred are in the air. List them, in their own order, so that the rest
// need not be drawn: add up how many fly before each block of 64, then give each its place.
const LIST=`
struct Drop{at:vec3f,left:f32,speed:vec3f,size:f32};
@group(0) @binding(0) var<storage,read> drops:array<Drop>;
@group(0) @binding(1) var<storage,read_write> tallies:array<u32>;
@group(0) @binding(2) var<storage,read_write> list:array<u32>;
@group(0) @binding(3) var<storage,read_write> order:array<u32,4>;
// 64 at work side by side, each on its own stretch of the blocks: first its sum, then what flies before it.
var<workgroup> sums:array<u32,64>;
@compute @workgroup_size(64) fn sum(@builtin(local_invocation_index) me:u32){
  let stretch=arrayLength(&tallies)/64u; let first=me*stretch;
  var own=0u;
  for(var i=0u;i<stretch;i++){own+=tallies[first+i];}
  sums[me]=own;
  workgroupBarrier();
  var n=0u;
  for(var i=0u;i<me;i++){n+=sums[i];}
  if(me==63u){order[0]=4u; order[1]=n+own; order[2]=0u; order[3]=0u;}
  for(var i=first;i<first+stretch;i++){let one=tallies[i]; tallies[i]=n; n+=one;}
}
var<workgroup> flying:array<atomic<u32>,2>;
@compute @workgroup_size(64) fn gather(@builtin(global_invocation_id) id:vec3u,@builtin(workgroup_id) block:vec3u,@builtin(local_invocation_index) place:u32){
  let flies=drops[id.x].left>0.; let word=place>>5u; let bit=1u<<(place&31u);
  if(flies){atomicOr(&flying[word],bit);}
  workgroupBarrier();
  if(!flies){return;}
  var before=countOneBits(atomicLoad(&flying[word])&(bit-1u));
  if(word==1u){before+=countOneBits(atomicLoad(&flying[0]));}
  list[tallies[block.x]+before]=id.x;
}`;

// The foam on the water: r fresh and thick, g the lace it turns into, b how long it has lain there.
const FOAM=COMMON+`
@group(0) @binding(1) var before:texture_2d<f32>;
@group(0) @binding(2) var<storage,read_write> landed:array<atomic<u32>>;
@group(0) @binding(3) var waves:texture_2d<f32>;
@group(0) @binding(4) var after:texture_storage_2d<rgba16float,write>;
@group(0) @binding(5) var soft:sampler;
// Eddies left by the breaker stir the foam into streaks and cells.
fn stream(p:vec2f)->f32{
  let t=sea.time.x;
  return 7.*lattice(p*.055+vec2f(.021*t,-.013*t))+1.9*lattice(p*.19+vec2f(.05*t,-.03*t))+.42*lattice(p*.53+vec2f(-.09*t,.06*t)+17.)+.12*lattice(p*1.37+vec2f(.13*t,.17*t)+41.);
}
@compute @workgroup_size(8,8) fn drift(@builtin(global_invocation_id) id:vec3u){
  let cells=vec2u(sea.size.xy);
  if(any(id.xy>=cells)){return;}
  let dt=sea.time.y; let cell=sea.frame.zw/sea.size.xy;
  let uv=(vec2f(id.xy)+.5)/sea.size.xy;
  let p=sea.frame.xy+(uv-.5)*sea.frame.zw;
  let w=textureSampleLevel(waves,soft,uv,0.);
  let e=.35;
  let turn=vec2f(stream(p+vec2f(0.,e))-stream(p-vec2f(0.,e)),stream(p-vec2f(e,0.))-stream(p+vec2f(e,0.)))/(2.*e);
  let here=textureSampleLevel(before,soft,uv,0.);
  // White water is pushed ahead by the bore, old foam rides to and fro with the swell.
  let speed=vec2f(sea.time.w,.22)+vec2f(0.,w.z)*mix(.72,.94,w.y)+turn*(.75+2.6*here.x+1.2*w.y);
  let was=textureSampleLevel(before,soft,uv-speed*dt/sea.frame.zw,0.);
  let ripe=1.-exp(-dt/2.6);
  var fresh=was.x*(1.-ripe);
  // Where eddies pull the foam apart dark water opens, where they meet it gathers.
  let gathers=.62+.62*lattice(p*.31+vec2f(.03*sea.time.x,-.22*sea.time.x));
  var lace=was.y+was.x*ripe*min(1.,gathers);
  // Foam thins out faster where there is little of it. Patches outlive specks.
  // Water that wells up clears whole patches, and between them threads stay along the way the bore ran.
  let q=p-vec2f(0.,.22*sea.time.x);
  let bend=4.*lattice(q*.11+3.);
  let thread=lattice(vec2f(q.x*.50+bend,q.y*.14))*.55+lattice(vec2f(q.x*1.5+bend,q.y*.40)+13.)*.45;
  let open=smoothstep(.22,.72,.55*thread+.45*lattice(q*.075+23.));
  let life=sea.lip.w*mix(1.,2.5,smoothstep(.05,.5,lace))*mix(.62,2.9,open);
  lace*=exp(-dt/life);
  let drops=f32(atomicExchange(&landed[id.y*cells.x+id.x],0u))/1024.;
  // It breaks in clumps along the crest. The gaps close as the foam spreads.
  let clump=lattice(vec2f(p.x*.42,p.y*.30-1.9*sea.time.x))*.6+lattice(vec2f(p.x*1.3+7.,p.y*.9-2.3*sea.time.x))*.4;
  // The forecast wave lets go in straight sections. Real ones lean and overlap.
  let lean=vec2f(lattice(vec2f(p.x*.11,p.y*.13+.35*sea.time.x))-.5+.45*(lattice(p*.41+31.)-.5),0.)*9.;
  let born=max(w.y*smoothstep(.2,.9,w.y),textureSampleLevel(waves,soft,uv+lean/sea.frame.zw,0.).y);
  fresh=max(fresh,born*smoothstep(-.15,.55,clump+born-.45));
  fresh=min(1.,fresh+.5*drops);
  lace=min(1.,lace+.6*drops);
  let age=select((was.z+dt),0.,w.y>.35);
  let rim=smoothstep(0.,.02,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  textureStore(after,vec2i(id.xy),vec4f(fresh,lace,min(60.,age),1.)*vec4f(vec2f(rim),1.,1.));
}`;

const DRAW=COMMON+`
struct Drop{at:vec3f,left:f32,speed:vec3f,size:f32};
@group(0) @binding(1) var<storage,read> drops:array<Drop>;
@group(0) @binding(2) var shade:texture_depth_2d;
@group(0) @binding(3) var compare:sampler_comparison;
@group(0) @binding(4) var<uniform> shadeVP:mat4x4f;
@group(0) @binding(5) var waves:texture_2d<f32>;
@group(0) @binding(6) var soft:sampler;
@group(0) @binding(7) var<storage,read> list:array<u32>;
struct V{@builtin(position) at:vec4f,@location(0) p:vec2f,@location(1) @interpolate(flat) look:vec4f,@location(2) @interpolate(flat) light:vec4f,@location(3) above:f32};
@vertex fn vertex(@builtin(vertex_index) corner:u32,@builtin(instance_index) order:u32)->V{
  var v:V;
  let i=list[order]; let d=drops[i];
  v.at=vec4f(2.,2.,2.,1.);
  if(d.left<=0.){return v;}
  let c=vec2f(f32(corner&1u),f32(corner>>1u))*2.-1.;
  let eye=(sea.view*vec4f(d.at,1.)).xyz;
  if(eye.z>-.6){return v;}
  let mist=d.size<0.;
  // The shutter draws a drop out along its way. It covers more and hides less.
  let moved=(sea.view*vec4f(d.speed,0.)).xyz*sea.size.w;
  let pace=moved.xy-eye.xy*moved.z/eye.z;
  let long=length(pace);
  let way=select(vec2f(0.,1.),pace/max(long,1e-5),long>1e-5);
  let metre=.5*sea.lip.z*sea.projection[1][1]/-eye.z;
  let grown=select(1.,1.+1.6*(1.-clamp(d.left/1.6,0.,1.)),mist);
  var radius=abs(d.size)*grown*select(.62,1.,mist);
  // Less than a pixel wide it fades instead of flickering.
  let wide=radius*metre; let least=.62;
  let thin=min(1.,wide/least);
  radius=max(radius,least/metre);
  let half=select(vec2f(radius,radius+.5*long),vec2f(radius),mist);
  let offset=way.yx*vec2f(1.,-1.)*c.x*half.x+way*c.y*half.y;
  v.at=sea.projection*vec4f(eye+vec3f(offset,0.),1.);
  v.at=vec4f(v.at.x,-v.at.y,.5*(v.at.z+v.at.w),v.at.w);
  v.p=c;
  // How high this corner stands above the water under the drop, in radii. A cloud of mist that
  // reaches into the sea fades out there instead of ending in a cut (soft particles).
  let ground=textureSampleLevel(waves,soft,uvOf(d.at.xz),0.).x;
  v.above=(d.at.y-ground+dot(sea.view[1].xyz,vec3f(offset,0.)))/max(radius,.02);
  let away=length(eye);
  let q=shadeVP*vec4f(d.at,1.); let s=q.xyz*.5+.5;
  let inside=all(s.xy>vec2f(0.)) && all(s.xy<vec2f(1.));
  let sun=sea.sun.w*select(1.,mix(select(.5,.85,mist),1.,textureSampleCompareLevel(shade,compare,s.xy,s.z-.0002)),inside);
  let near=smoothstep(1.2,5.,-eye.z);
  let cover=select(thin*thin*min(1.,2.*radius/(2.*radius+long)+.25),.045*smoothstep(0.,.5,d.left),mist)*near;
  v.look=vec4f(cover,select(0.,1.,mist),f32(hash(i)&1023u)/1023.,1.-exp(-away*sea.haze.w));
  // Drops pass light on forward, so they glow against the sun: half of it scattered evenly among
  // the drops, half in one Henyey-Greenstein lobe of g = .7, whose mean over the sphere is 1. The
  // lobe is cut at 4, about 28 degrees off the sun: closer in, a camera exposed for the beach clips.
  // A cloud of drops scatters light many times, so with the sun aside or behind they stay as
  // bright as before (.70) and never turn grey like smoke.
  let ahead=dot(normalize((transpose(mat3x3f(sea.view[0].xyz,sea.view[1].xyz,sea.view[2].xyz))*eye)),sea.sun.xyz);
  let lobe=min(4.,.51/pow(1.49-1.4*ahead,1.5));
  // Deep in the cloud little light arrives. Its top and its rim are bright.
  let open=mix(select(.72,.94,mist),1.,smoothstep(-.1,.5*max(.6,sea.wind.z),d.at.y-ground))*(.86+.28*f32(hash(i+77u)&255u)/255.);
  v.light=vec4f((sea.sky.rgb*vec3f(.66,.72,.76)+sea.sunlight.rgb*vec3f(.42,.40,.355)*sun*max(.70,.45+.55*lobe))*open*select(1.12,1.75,mist),smoothstep(1.5,5.,wide));
  return v;
}
@fragment fn fragment(v:V)->@location(0) vec4f{
  let r=dot(v.p,v.p);
  if(r>1.){discard;}
  // A clot of water is ragged and full of holes, only the smallest drops are round.
  let q=v.p*2.3+v.look.z*vec2f(61.,37.);
  let torn=mix(lattice(q)*.62+lattice(q*2.7+9.)*.38,lattice(q*.6),.75*v.look.y);
  let drop=1.-smoothstep(.35,1.,r+1.1*v.light.a*(torn-.42));
  let soft=select(drop,(1.-r)*(1.-r)*smoothstep(.05,.85,torn),v.look.y>.5);
  let a=min(1.,v.look.x*soft)*smoothstep(-.15,.55,v.above);
  let c=mix(v.light.rgb,sea.haze.rgb,v.look.w);
  return vec4f(c*a,a);
}`;

const SIZE=(16*7+64*2+16*2);

export function createSurf(T,renderer,{uniforms,maps,shade,fine}) {
  const {device}=renderer, queue=device.queue, cells=maps.cells, frame=maps.frame, count=fine ? 262144 : 49152;
  const U=GPUBufferUsage, S=GPUShaderStage;
  const sea=device.createBuffer({size:SIZE,usage:U.UNIFORM|U.COPY_DST}), shadeVP=device.createBuffer({size:64,usage:U.UNIFORM|U.COPY_DST});
  const drops=device.createBuffer({size:32*count,usage:U.STORAGE|U.COPY_DST}), landed=device.createBuffer({size:4*cells[0]*cells[1],usage:U.STORAGE|U.COPY_DST});
  const tallies=device.createBuffer({size:count/16,usage:U.STORAGE}), list=device.createBuffer({size:4*count,usage:U.STORAGE}), order=device.createBuffer({size:16,usage:U.STORAGE|U.INDIRECT|U.COPY_DST});
  const soft=device.createSampler({magFilter:'linear',minFilter:'linear'}), compare=device.createSampler({compare:'less-equal',magFilter:'linear',minFilter:'linear'});
  // Two fields, one read and one written, swapped with every step.
  const fields=[0,1].map(()=>device.createTexture({size:cells,format:'rgba16float',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST}));
  const field=[0,1].map(i=>{ const t=new T.Texture(); t.isSimulated=true; t.magFilter=t.minFilter=T.LinearFilter; renderer.adopt(t,fields[i]); return t; });
  const kinds={u:{buffer:{type:'uniform'}},r:{buffer:{type:'read-only-storage'}},s:{buffer:{type:'storage'}},t:{texture:{}},l:{texture:{sampleType:'unfilterable-float'}},d:{texture:{sampleType:'depth'}},p:{sampler:{}},c:{sampler:{type:'comparison'}},w:{storageTexture:{format:'rgba16float'}}};
  const layout=(visibility,types)=>device.createBindGroupLayout({entries:[...types].map((k,binding)=>({binding,visibility,...kinds[k]}))});
  const group=(l,...resources)=>device.createBindGroup({layout:l,entries:resources.map((r,binding)=>({binding,resource:r instanceof GPUBuffer ? {buffer:r} : r}))});
  const compute=(code,entryPoint,l)=>device.createComputePipeline({layout:device.createPipelineLayout({bindGroupLayouts:[l]}),compute:{module:device.createShaderModule({code}),entryPoint}});
  const foamLayout=layout(S.COMPUTE,'utstwp'), drawLayout=layout(S.VERTEX|S.FRAGMENT,'urdcutpr');
  const flight=layout(S.COMPUTE,'usstlprs'), listing=layout(S.COMPUTE,'rsss'), sheet=createLip(T,renderer,{common:COMMON,sea,maps,landed,soft});
  const fly=compute(sheet.head+`\nconst FEATHER=${fine ? '.22' : '.08'};`+DROPS,'fly',flight), drift=compute(FOAM,'drift',foamLayout);
  const [sum,gather]=['sum','gather'].map(entry=>compute(LIST,entry,listing)), listed=group(listing,drops,tallies,list,order);
  const module=device.createShaderModule({code:DRAW}), pipelines=new Map();
  const pipeline=s=>{
    const key=s.format+s.samples+s.depthFormat;
    if (!pipelines.has(key)) pipelines.set(key,device.createRenderPipeline({layout:device.createPipelineLayout({bindGroupLayouts:[drawLayout]}),
      vertex:{module,entryPoint:'vertex'},fragment:{module,entryPoint:'fragment',targets:[{format:s.format,blend:{color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]},
      primitive:{topology:'triangle-strip'},multisample:{count:s.samples},...s.depthFormat ? {depthStencil:{format:s.depthFormat,depthWriteEnabled:false,depthCompare:'less-equal'}} : {}}));
    return pipelines.get(key);
  };
  const block=new Float32Array(SIZE/4);
  let turn=0, last=null, step=0, alive=false;
  function fill(dt,camera,height) {
    const v=name=>uniforms[name].value, tint=v('sceneTint'), wind=v('windVelocity'), sun=v('sunDir');
    const pace=Math.min(9,v('omega')/Math.max(1e-3,v('k')));
    block.set([frame.x,frame.z,frame.width,frame.depth, wind.x,wind.y,v('face'),pace, v('clock'),dt,step,v('alongshore') ?? 0, sun.x,sun.y,sun.z,v('directSun'),
      tint[5].x*tint[0].x,tint[5].y*tint[0].y,tint[5].z*tint[0].z,0, tint[6].x*tint[0].x,tint[6].y*tint[0].y,tint[6].z*tint[0].z,0,
      .5*(tint[1].x+tint[2].x)*tint[0].x,.5*(tint[1].y+tint[2].y)*tint[0].y,.5*(tint[1].z+tint[2].z)*tint[0].z,.00022+.00012*tint[8].x]);
    if (camera) { block.set(camera.matrixWorldInverse.elements,28); block.set(camera.projectionMatrix.elements,44); }
    block.set([cells[0],cells[1],count,1/90, maps.lipHalf,maps.columns,height ?? 1,3.4+7.6*T.MathUtils.smoothstep(v('face'),.3,2.3)],60);
    queue.writeBuffer(sea,0,block);
  }
  const groups=new Map();
  const once=(key,make)=>{ if (!groups.has(key)) { if (groups.size>24) groups.clear(); groups.set(key,make()); } return groups.get(key); };
  function advance(dt,throwing) {
    step++;
    maps.draw(throwing);
    fill(dt);
    const waves=renderer.picture(maps.waves.texture), lip=renderer.picture(maps.lip.texture);
    const encoder=device.createCommandEncoder(), pass=encoder.beginComputePass();
    if (throwing) {
      sheet.advance(pass,dt);
      const nodes=sheet.nodes();
      pass.setPipeline(fly);
      pass.setBindGroup(0,once('f'+waves.id+lip.id+nodes.label,()=>group(flight,sea,drops,landed,waves.view,lip.view,soft,nodes,tallies)));
      pass.dispatchWorkgroups(count/64);
      pass.setBindGroup(0,listed);
      pass.setPipeline(sum);
      pass.dispatchWorkgroups(1);
      pass.setPipeline(gather);
      pass.dispatchWorkgroups(count/64);
    }
    pass.setPipeline(drift);
    pass.setBindGroup(0,once('d'+turn+waves.id,()=>group(foamLayout,sea,fields[turn].createView(),landed,waves.view,fields[1-turn].createView(),soft)));
    pass.dispatchWorkgroups(Math.ceil(cells[0]/8),Math.ceil(cells[1]/8));
    pass.end();
    queue.submit([encoder.finish()]);
    turn=1-turn;
  }
  function clear() {
    const encoder=device.createCommandEncoder();
    encoder.clearBuffer(drops);
    encoder.clearBuffer(landed);
    encoder.clearBuffer(order);
    sheet.clear(encoder);
    const zero=new Uint8Array(8*cells[0]*cells[1]);
    queue.writeTexture({texture:fields[turn]},zero,{bytesPerRow:8*cells[0]},cells);
    queue.submit([encoder.finish()]);
  }
  // Bring the white water to the time of the clock. After a jump or at another beach it lives
  // through the last half minute quickly, so that no picture starts without foam. Another hour
  // of the same beach goes on with the foam that lies there.
  function update(key) {
    const now=uniforms.clock.value, passed=now-(last?.time ?? -1e9);
    if (!last || last.key!==key || passed<0 || passed>.5) {
      clear();
      const warm=30, coarse=.6;
      for (let t=warm;t>1.4;t-=coarse) { uniforms.clock.value=now-t; advance(coarse,false); }
      for (let i=23;i>=0;i--) { uniforms.clock.value=now-.06*i; advance(.06,true); }
      uniforms.clock.value=now;
    } else if (passed>0) advance(passed,true);
    last={time:now,key};
    alive=true;
    uniforms.foamField.value=field[turn];
  }
  const spray=new T.Object3D();
  spray.renderOrder=2;
  spray.native=(pass,{camera,surface})=>{
    if (!alive) return;
    fill(0,camera,surface.height);
    queue.writeBuffer(shadeVP,0,new Float32Array(shade.vp().elements));
    const depth=renderer.picture(shade.depth()), waves=renderer.picture(maps.waves.texture);
    pass.setPipeline(pipeline(surface));
    pass.setBindGroup(0,once('p'+depth.id+'w'+waves.id,()=>group(drawLayout,sea,drops,depth.view,compare,shadeVP,waves.view,soft,list)));
    pass.drawIndirect(order,0);
  };
  return {update,spray,sheet:sheet.textures};
}
