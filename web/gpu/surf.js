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
  sunlight:vec4f, sky:vec4f, haze:vec4f,   // in w of sunlight and sky: blow and life of sprayFor()
  view:mat4x4f, projection:mat4x4f,
  size:vec4f,         // cells across and down, drops, shutter in s
  lip:vec4f,          // half length of the lip line, columns, height of the picture in pixels, foam life in s
  veil:vec4f,         // the crest's veil of spray (veilFor()): rise, trail, side, gain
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

// SPRAY: what the wind of the hour does to spray, worked out on the CPU and handed to the drops.
// engine/ocean_check.js reads this part. Splash drops fly on their own and fall back within a
// second or so. Fine mist is a small part of it. It is seen only while it is dense, and it goes
// where the wind takes it: without wind none is torn off, and what a landing lip throws up stays
// within a metre or two. In m/s across the beach and toward it (a wave runs toward +z):
//   blow: 0 under 3 m/s, 1 from 12 m/s. How much spray the wind tears off the crest and how much
//         of any splash turns to mist.
//   life: seconds that mist stays dense enough to see, .5 to 1.5.
// Mist takes on the wind's speed at drag per second, within a sixth of a second as fine drops do,
// sinks at sink m/s and is stirred only by gusts.
const MIST={drag:6,sink:.55,stir:2.2};
// Drops: every one is let go with these seconds to fly, so the draw knows how long it has flown.
const DROP_LIFE=3;
function sprayFor(wx,wz) {
  const blow=Math.min(1,Math.max(0,(Math.hypot(wx,wz)-3)/9));
  return {blow,life:.5+blow};
}
// Where a parcel of mist is when it fades, metres from where it left with speed v: the flight of
// fly() below, at the 80% of the wind near the water.
function mistReach(wx,wz,v=[0,1.5,1.5]) {
  const {life}=sprayFor(wx,wz), dt=.01, w=[.8*wx,0,.8*wz], at=[0,0,0], s=[...v];
  for (let t=0;t<life;t+=dt) for (let i=0;i<3;i++) {
    s[i]=w[i]+(s[i]-w[i])*Math.exp(-MIST.drag*dt)-(i===1 ? MIST.sink*dt : 0);
    at[i]+=s[i]*dt;
  }
  return Math.hypot(at[0],at[2]);
}
// The veil. Offshore wind blows spray back off a breaking crest: a band .2 to .5 of the face above it, up to
// about the whole face in a strong wind, a few L* brighter than what lies behind it and without colour (50 of 62
// barrel photos of these beaches; critic, 1 Jan 2027). It comes off where the lip tears or has landed, and in a
// strong wind off the crest itself, in tufts (the shader's source()). What carries it is the air that blows
// against the face: the offshore part of the wind and half of the part across the beach (tear), from 1.5 m/s,
// all of it from 10.
// Onshore wind presses it down onto the face, across the beach it drifts along the crest and stays lower.
// As shares of the face, for a metre up:
//   rise   how high its top stands over the crest
//   trail  metres it leans back out to sea, toward the beach where negative
//   side   metres it drifts along the crest (+x)
//   gain   how dense it is, 0 without wind
function veilFor(wx,wz) {
  const speed=Math.hypot(wx,wz), toward=wz/Math.max(.1,speed), seaward=Math.max(0,-toward), landward=Math.max(0,toward);
  const tear=Math.min(1,Math.max(0,(Math.max(0,-wz)+.5*Math.abs(wx)-1.5)/8.5));
  return {rise:tear>0 ? (.15+.6*tear)*(.3+.7*Math.sqrt(seaward))*(1-.75*landward) : 0,
    trail:-toward*(.8+1.6*tear), side:wx/Math.max(.1,speed)*(.6+1.6*tear),
    gain:Math.sqrt(tear)*(.25+.75*(.5-.5*toward))};
}
// /SPRAY

// Every drop: place and seconds left, speed and size. The sign of the size tells mist from water.
const DROPS=NODE+`
const MIST_DRAG=${MIST.drag}; const MIST_SINK=${MIST.sink}; const MIST_STIR=${MIST.stir}; const DROP_LIFE=${DROP_LIFE}.;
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
      // The columns lie closer in the middle (lipX()). Each stands for its own metres of crest.
      let dx=lipDX(f32(i%COLUMNS)); let share=dx/DX;
      if(kind<.20){
        // Where the sheet tears, its water flies on as drops. A flying lip sheds them only at its tip, in
        // front of the face: in any wind its torn edge sheds a few as it comes down onto the water, which
        // fall with it and land at once, and offshore wind tears off more on the way (feathering) and blows
        // them back. None from inside the flying sheet: they would hang as specks in the dark of the tube.
        // What splashes up again comes apart into drops all the way (lip.js).
        if(n.state!=1. && n.state!=3.){return d;}
        if(n.state==1. && (i/COLUMNS!=ROWS-1 || n.speed.y>0.)){return d;}
        let torn=1.-n.whole; let tip=select(0.,1.,i/COLUMNS==ROWS-1);
        let tears=select(smoothstep(1.5,9.,-sea.wind.y),1.,n.state==3.);
        // In the last .6 H of its fall the tip tears into fingers, where its rim runs ahead (the fingers of lip.js,
        // some .4 to .6 m apart), and they fly on at the jet's speed and come apart into drops as it hits the water.
        let landing=select(1.-smoothstep(.05*H,.6*H,n.at.y-textureSampleLevel(waves,soft,uvOf(n.at.xz),0.).x),0.,n.state==3.);
        let finger=lattice(vec2f(lipX(f32(i%COLUMNS))/max(.45,2.2*dx)+13.,n.wave*17.3*1.3));
        let fingers=90.*landing*(.15+.85*smoothstep(.45,.75,finger));
        let rest=tears*(7.*tip+30.*torn*smoothstep(0.,.06,n.whole)+5.*torn);
        if(rnd()>share*dt*(fingers+rest)){return d;}
        let mix_=vec3f(rnd()-.5,rnd()-.5,rnd()-.5);
        if(rnd()*(fingers+rest)<fingers){
          // A finger a centimetre or three thick, drawn out along its way; one in three a spray of fine drops off it.
          let shred=rnd()<.35;
          d.at=n.at+mix_*vec3f(.6*dx,.06,.10);
          d.speed=n.speed*(.97+.06*rnd())+mix_*select(.5,2.2,shred);
          d.size=select(.010+.025*rnd()*rnd(),.002+.006*rnd(),shred);
          d.left=DROP_LIFE;
          return d;
        }
        d.at=n.at+mix_*vec3f(1.2*dx,.10,.14);
        d.speed=n.speed*(.94+.10*rnd())+mix_*1.3;
        d.size=.003+.020*pow(rnd(),4.);
        d.left=DROP_LIFE;
      }else{
        // Where it lands. What comes down hard and thick throws up the most.
        if(n.state!=2. || n.since>.26){return d;}
        let burst=lattice(vec2f(n.at.x*.8,n.wave*1.7+floor(sea.time.x*.6)));
        if(rnd()>share*dt*190.*mix(.25,1.5,burst*burst*1.6)*smoothstep(0.,.004*H*sqrt(H),n.water)*(1.-n.since/.26)){return d;}
        let r=rnd(); let depth=.62*H; let blow=length(n.speed-vec3f(0.,0.,pace));
        d.at=n.at+vec3f((rnd()-.5)*max(.7,dx),0.,(rnd()-.4)*.45*depth);
        d.at.y=textureSampleLevel(waves,soft,uvOf(d.at.xz),0.).x+.04+.1*rnd();
        // It splashes up nearly vertically and ahead of the wave. Its front runs at 1.25 to 1.37 times the
        // crest's speed, and its top is the highest point of the wave 1.7 tau after the impact, tau =
        // sqrt(H/g) (Erinin et al. 2023, JFM 967 A35, tables 2 and 3): only the fastest drops get there.
        let up=sqrt(9.81*max(.3,face))*(.2+1.5*r*r)*mix(.9,1.1,burst);
        d.speed=vec3f((rnd()-.5)*(1.2+.35*blow)+.4*n.speed.x,up,pace*(1.+.37*rnd()));
        d.size=.004+.036*pow(rnd(),4.);
        d.left=DROP_LIFE;
        // A little of it is fine enough to stay in the air, if there is wind to hold it. An onshore
        // wind presses it back down onto the white water.
        if(rnd()<.02*sea.sunlight.w*(1.-.7*max(0.,sea.wind.y/max(.1,length(sea.wind.xy))))){d.size=-(.08+.16*rnd()); d.left=sea.sky.w*(.6+.4*rnd()); d.speed*=.55;}
      }
    }else{
      // The wind tears spray off the crest of a wave about to break and off its lip, the more the
      // harder it blows, and none in a calm. Offshore it is blown back over the crest out to sea in
      // plumes and thin streaks, onshore pushed forward and down onto the face, where it lands at
      // once. Across the beach it drifts along the crest with the wind (carry() below).
      let blow=sea.sunlight.w;
      let toward=sea.wind.y/max(.1,length(sea.wind.xy)); let seaward=max(0.,-toward); let landward=max(0.,toward);
      // How much of what it tears stays in the air: all offshore, half across, none onshore.
      let outward=.5-.5*toward;
      // As many per metre of crest wherever the columns lie closer.
      let column=rnd()*(sea.lip.y-1.); let crest=along(3,column); let H=along(2,column).x;
      if(blow<=0. || crest.w<.05 || rnd()>crest.w*dt*30.*blow*(.35+.65*seaward)*lipDX(column)/DX){return d;}
      d.at=crest.xyz+vec3f(rnd()-.5,.04+.12*rnd(),(rnd()-.5)*.3*H);
      // It leaves the crest upward as fast as a bigger wave rises, so the air holds it at about a
      // quarter of the face above the crest, at most half.
      let rise=sqrt(9.8*max(.3,face));
      d.speed=vec3f((rnd()-.5)*.8,mix((.17+.37*rnd()*(1.+seaward))*rise,-.5+.4*rnd(),landward),pace*(.75+.2*rnd()));
      // Offshore every crest about to break trails a thin veil of mist back out to sea, not only a
      // lip that throws (our own footage, Zavial 28 Dec 2026); more where the crest has torn, a lip
      // in the air or a crest well into breaking. Across the beach less of it stays up, onshore none.
      // Phones draw less of it.
      let rent=max(smoothstep(.5,.95,crest.w),smoothstep(.05,.30,along(0,column).w)*smoothstep(.12,.40,along(1,column).w));
      if(rnd()<min(.8,(.3+.6*seaward+FEATHER*rent)*sqrt(blow))*outward){d.size=-(.06+.14*rnd()); d.left=sea.sky.w*(.6+.4*rnd());}
      else{d.size=.002+.009*pow(rnd(),3.); d.left=DROP_LIFE;}
    }
  }else{
    // Anywhere the water tumbles. It bursts in clumps a metre or two wide that last a few tenths
    // of a second, not evenly as confetti: a fifth of the white water throws at a time, and the
    // drops of one burst leave together. Six in ten of the drops this threw evenly.
    let p=vec2f(rnd()-.5,rnd()-.5);
    let w=textureSampleLevel(waves,soft,p+.5,0.);
    let cell=p*sea.frame.zw*.55+vec2f(0.,-sea.time.x*1.3)+37.*floor(sea.time.x*2.5);
    let boil=smoothstep(.70,.95,lattice(cell));
    if(boil<=0. || rnd()>w.y*w.y*dt*34.*5.*boil){return d;}
    let head=min(4.6,sqrt(9.81*face));
    let r=lattice(cell+91.)*(.8+.4*rnd());
    d.at=vec3f(sea.frame.x+p.x*sea.frame.z,w.x+.12,sea.frame.y+p.y*sea.frame.w);
    d.speed=vec3f((rnd()-.5)*1.6,head*(.22+.55*r*r)*mix(.8,1.3,boil),max(w.z,pace*.55)*(.8+.4*rnd()));
    d.size=.008+.05*pow(rnd(),3.2);
    d.left=DROP_LIFE;
    // White water throws drops, no mist: what looks like steam over the foam is not there.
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
  // Small drops soon move with the air, big ones hardly notice it. What flies is drops under a
  // centimetre and a bit, however much water a parcel carries (size), so the wind takes it.
  let drag=select(clamp(.0055/min(d.size,.012),.04,2.4),MIST_DRAG,mist);
  let gravity=select(9.81,MIST_SINK,mist);
  let calm=exp(-drag*dt);
  d.speed=wind+(d.speed-wind)*calm;
  d.speed.y-=gravity*dt;
  // Only gusts stir mist. In still air it does not hang.
  if(mist){d.speed+=(vec3f(rnd(),rnd(),rnd())-.5)*MIST_STIR*dt*sea.sunlight.w;}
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

// How long foam lasts (research/sea_preview.md). Fresh foam turns into lace in RIPE seconds, as fast as
// whitecaps fade on the open sea (Callaghan et al. 2012: 1.4 to 4.8 s, area-weighted). What surfactants
// hold together then lasts far longer (Callaghan, Deane and Stokes 2013): LACE seconds in a thin patch,
// CLEARS times that where boils clear it, THREADS times that in the threads, and up to 2.5 times more
// where it lies thick. GATHERS is the mean share of the fresh foam that eddies gather into lace.
// RIPE is 2.5 s behind a bore in the surf zone: the water a bore's white covered stays white for 2 to 5 s, some 10 to 25 m,
// then opens into lace (the realism critic's #4). At 1 s it went from .91 to .09 of close Amado (900,420,1280,600) within
// 1.1 s of the bore passing; at 2.5 s it held .73 at 1.9 s, the sea's white from the desk .16 at Amado and .14 at Arrifana
// (photos 20 to 34 %); at 4 s it lay .57 over the whole sea close up 2 s on, one sheet (foam builder, 1 Jan 2027, 007abz).
// LACE_MAX is as thick as lace grows where bore after bore feeds it: old foam opens into cells with the water between.
// Saturated, lace drawn at 16 s lay as one white sheet from the break to the beach: 72 % of the sea close up at Amado
// against 22 % live; at .5, 30 % (foam builder, 1 Jan 2027, 007aab).
const LACE=16, RIPE=2.5, CLEARS=.62, THREADS=2.9, GATHERS=.88, LACE_MAX=.5;
// Seconds of foam the field lives through when a view opens. All before comes from the memory.
const WARM=12, HISTORY=300;
// How much fresh foam a crest leaves in the memory where it breaks, for as much as the field makes. Half: at 1 the lace
// beyond the field stood too dense (31 Dec 2026). Inside the field it changes nothing seen.
const GAIN=.5;

// Water that wells up clears whole patches of lace, and between them threads stay along the way the
// bore ran: 0 where it clears, 1 in a thread. The drift and the seed share it.
const OPENING=`
const RULE=vec4f(${CLEARS},${THREADS},${RIPE},${GATHERS});
fn opening(p:vec2f)->f32{
  let q=p-vec2f(0.,.22*sea.time.x);
  let bend=4.*lattice(q*.11+3.);
  let thread=lattice(vec2f(q.x*.50+bend,q.y*.14))*.55+lattice(vec2f(q.x*1.5+bend,q.y*.40)+13.)*.45;
  return smoothstep(.22,.72,.55*thread+.45*lattice(q*.075+23.));
}`;

// The foam on the water: r fresh and thick, g the lace it turns into, b how long it has lain there.
const FOAM=COMMON+OPENING+`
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
  let ripe=1.-exp(-dt/RULE.z);
  var fresh=was.x*(1.-ripe);
  // Where eddies pull the foam apart dark water opens, where they meet it gathers.
  let gathers=.62+.62*lattice(p*.31+vec2f(.03*sea.time.x,-.22*sea.time.x));
  var lace=was.y+was.x*ripe*min(1.,gathers);
  // Lace is foam that surfactants hold together. It thins out faster where there is little of it,
  // patches outlive specks, and boils clear it sooner than threads. See LACE below.
  let life=sea.lip.w*mix(1.,2.5,smoothstep(.05,.5,lace))*mix(RULE.x,RULE.y,opening(p));
  lace*=exp(-dt/life);
  let drops=f32(atomicExchange(&landed[id.y*cells.x+id.x],0u))/1024.;
  // It breaks in clumps along the crest. The gaps close as the foam spreads.
  let clump=lattice(vec2f(p.x*.42,p.y*.30-1.9*sea.time.x))*.6+lattice(vec2f(p.x*1.3+7.,p.y*.9-2.3*sea.time.x))*.4;
  // The forecast wave lets go in straight sections. Real ones lean and overlap.
  let lean=vec2f(lattice(vec2f(p.x*.11,p.y*.13+.35*sea.time.x))-.5+.45*(lattice(p*.41+31.)-.5),0.)*9.;
  let born=max(w.y*smoothstep(.2,.9,w.y),textureSampleLevel(waves,soft,uv+lean/sea.frame.zw,0.).y);
  // White builds where the wave makes it within about .15 s, as long as a few centimetres of dense bubbles
  // take to turn white, never at once (research/sea_preview.md).
  let birth=born*smoothstep(-.15,.55,clump+born-.45);
  fresh+=max(0.,birth-fresh)*(1.-exp(-dt/.15));
  fresh=min(1.,fresh+.5*drops);
  lace=min(${LACE_MAX.toFixed(3)},lace+.6*drops);
  // Its clock restarts wherever white is born: where the wave makes it here, where a leaning section makes it (born
  // above), and where the lip lands. On the wave's own map alone, a face drawn white by the leaning sections or by a
  // landing kept the clock of the lace that lay there before, seconds old.
  let age=select((was.z+dt),0.,max(max(w.y,birth),.5*drops)>.35);
  let rim=smoothstep(0.,.02,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  textureStore(after,vec2i(id.xy),vec4f(fresh,lace,min(60.,age),1.)*vec4f(vec2f(rim),1.,1.));
}`;

// The field when a view opens: what the earlier waves of the hour left, from the coarse memory of the
// whole bay that waveMaps() in ocean.js keeps. Its rows follow the bent bank line, so a cell first
// finds its distance offshore of it.
const SEED=COMMON+OPENING+`
@group(0) @binding(1) var memory:texture_2d<f32>;
@group(0) @binding(2) var soft:sampler;
@group(0) @binding(3) var after:texture_storage_2d<rgba16float,write>;
struct Bend{range:vec4f,bow:array<vec4f,25>};
@group(0) @binding(4) var<uniform> bend:Bend;
fn bowAt(x:f32)->f32{
  let u=clamp((x-sea.frame.x+.5*sea.frame.z)/4.,0.,95.999);
  let i=u32(u); let j=i+1u;
  return mix(bend.bow[i/4u][i%4u],bend.bow[j/4u][j%4u],fract(u));
}
@compute @workgroup_size(8,8) fn seed(@builtin(global_invocation_id) id:vec3u){
  let cells=vec2u(sea.size.xy);
  if(any(id.xy>=cells)){return;}
  let uv=(vec2f(id.xy)+.5)/sea.size.xy;
  let p=sea.frame.xy+(uv-.5)*sea.frame.zw;
  let d=-(p.y+bowAt(p.x));
  let m=textureSampleLevel(memory,soft,vec2f((p.x-bend.range.x)/(bend.range.y-bend.range.x),(bend.range.w-d)/(bend.range.w-bend.range.z)),0.);
  // The memory keeps the lace for the shortest and the longest life. In between, as for the lace of one
  // wave, it goes with the inverse of the life.
  let w=(1./RULE.x-1./mix(RULE.x,RULE.y,opening(p)))/(1./RULE.x-1./RULE.y);
  let lace=min(1.,pow(max(m.g,1e-5),1.-w)*pow(max(m.b,1e-5),w));
  let rim=smoothstep(0.,.02,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  textureStore(after,vec2i(id.xy),vec4f(m.r*rim,min(${LACE_MAX.toFixed(3)},select(lace,0.,lace<2e-4))*rim,m.a,1.));
}`;

const DRAW=COMMON+`
const DROP_LIFE=${DROP_LIFE}.;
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
  // Drawn out along its way it covers more and hides less: mist far, along the way the wind takes it, drops only
  // the fastest, and short. Every drop drawn out over a twenty-fifth of a second, the spray of a landing stood as
  // straight needles 15 to 20 times as long as wide (cinema critic, phone-05, 1 Jan 2027), where it is clumps and
  // sheets coming apart into drops, streaked only where a drop flies fast.
  let fast=smoothstep(5.,11.,length(d.speed));
  let moved=(sea.view*vec4f(d.speed,0.)).xyz*select(max(sea.size.w,.04)*mix(.35,1.,fast),.15,mist);
  let pace=moved.xy-eye.xy*moved.z/eye.z;
  let long=length(pace);
  let way=select(vec2f(0.,1.),pace/max(long,1e-5),long>1e-5);
  let metre=.5*sea.lip.z*sea.projection[1][1]/-eye.z;
  // Mist spreads as it dilutes: its cover falls with the area it takes.
  let grown=select(1.,1.+.9*(1.-clamp(d.left/max(.1,sea.sky.w),0.,1.)),mist);
  // A drop over a centimetre breaks up in the air, so a parcel of water flies as many drops, at most
  // 1.2 cm across and finer the longer they fly, that part as they go. It is drawn as a streak as
  // wide as its water at first and twice that after a second, never as a clot of all its water. Its
  // cover is what its drops hide of it: their number times their area, over the streak's.
  let flown=DROP_LIFE-d.left; let parted=min(1.,flown);
  let fine=min(d.size,.012)*mix(.45,1.,exp(-1.5*flown));
  var radius=select(.62*d.size*(1.+parted),abs(d.size)*grown,mist);
  let hides=min(1.,d.size/max(fine,1e-4)/((1.+parted)*(1.+parted)));
  // Less than a pixel wide it fades instead of flickering.
  let wide=radius*metre; let least=.62;
  let thin=min(1.,wide/least);
  radius=max(radius,least/metre);
  // A drop's streak is at most six times as long as it is wide.
  let streak=select(min(long,6.*radius),long,mist);
  // In the shadow of the wave or of the lip a drop is a clear bead of water: it shows what lies behind
  // it more than light of its own. So it fades there instead of turning dark: never a black speck in
  // front of sunlit foam, never a white one in the dark of a tube. Mist is a cloud and stays.
  let q=shadeVP*vec4f(d.at,1.); let s=q.xyz*.5+.5;
  let lit=select(1.,textureSampleCompareLevel(shade,compare,s.xy,s.z-.0002),all(s.xy>vec2f(0.)) && all(s.xy<vec2f(1.)));
  let near=smoothstep(1.2,5.,-eye.z)*select(mix(.15,1.,lit),1.,mist);
  let cover=select(thin*thin*hides,.05*smoothstep(0.,.25,d.left)/(grown*grown),mist)*min(1.,2.*radius/(2.*radius+streak)+.25)*near;
  // What would not show is not drawn.
  if(cover<.004){return v;}
  let half=vec2f(radius,radius+.5*streak)*select(vec2f(1.),vec2f(.6,1.),mist);
  let offset=way.yx*vec2f(1.,-1.)*c.x*half.x+way*c.y*half.y;
  v.at=sea.projection*vec4f(eye+vec3f(offset,0.),1.);
  v.at=vec4f(v.at.x,-v.at.y,.5*(v.at.z+v.at.w),v.at.w);
  v.p=c;
  // How high this corner stands above the water under the drop, in radii. A cloud of mist that
  // reaches into the sea fades out there instead of ending in a cut (soft particles).
  let ground=textureSampleLevel(waves,soft,uvOf(d.at.xz),0.).x;
  v.above=(d.at.y-ground+dot(sea.view[1].xyz,vec3f(offset,0.)))/max(radius,.02);
  let away=length(eye);
  // What light a drop or the mist still has in shadow comes on through the water and the cloud around it.
  let sun=sea.sun.w*mix(.5,1.,lit);
  v.look=vec4f(cover,select(.45*parted,1.,mist),f32(hash(i)&1023u)/1023.,1.-exp(-away*sea.haze.w));
  // Drops pass light on forward, so they glow against the sun: half of it scattered evenly among
  // the drops, half in one Henyey-Greenstein lobe of g = .7, whose mean over the sphere is 1. The
  // lobe is cut at 4, about 28 degrees off the sun: closer in, a camera exposed for the beach clips.
  // A cloud of drops scatters light many times, so with the sun aside or behind they stay as
  // bright as before (.70) and never turn grey like smoke.
  let ahead=dot(normalize((transpose(mat3x3f(sea.view[0].xyz,sea.view[1].xyz,sea.view[2].xyz))*eye)),sea.sun.xyz);
  let lobe=min(4.,.51/pow(max(.09,1.49-1.4*ahead),1.5));
  // Deep in the cloud little light arrives. Its top and its rim are bright. Mist is lit as the drops
  // are, never brighter than the foam.
  let open=mix(.72,1.,smoothstep(-.1,.5*max(.6,sea.wind.z),d.at.y-ground))*(.86+.28*f32(hash(i+77u)&255u)/255.);
  v.light=vec4f((sea.sky.rgb*vec3f(.66,.72,.76)+sea.sunlight.rgb*vec3f(.42,.40,.355)*sun*max(.70,.45+.55*lobe))*open*select(1.12,1.,mist),smoothstep(1.5,5.,wide));
  return v;
}
@fragment fn fragment(v:V)->@location(0) vec4f{
  let r=dot(v.p,v.p);
  if(r>1.){discard;}
  // Water just thrown is ragged and full of holes, only the smallest drops are round. As its drops
  // part, and in mist, it comes apart in filaments along its way (v.p.y), not in round puffs.
  let mist=v.look.y>.5; let parted=select(min(1.,v.look.y/.45),1.,mist);
  let q=v.p*mix(vec2f(2.3),vec2f(6.,1.),parted)+v.look.z*vec2f(61.,37.);
  let torn=mix(lattice(q)*.62+lattice(q*2.7+9.)*.38,lattice(q),.75*parted);
  let drop=1.-smoothstep(.35,1.,r+1.1*v.light.a*(torn-.42));
  let wisp=(1.-r)*smoothstep(.25,.75,torn);
  let soft=mix(drop,wisp,parted);
  let a=min(1.,v.look.x*soft)*smoothstep(-.15,.55,v.above);
  let c=mix(v.light.rgb,sea.haze.rgb,v.look.w);
  return vec4f(c*a,a);
}`;

// The veil of spray the wind blows off the crest (veilFor()), drawn as a sheet along the lip line that rises from
// the crest and leans with the wind, VEIL_ROWS quads up. Not puffs of smoke: it is thin, streaked along the way the
// spray flies, ragged at its top and made of gusts along the crest. It is lit as the drops are, forward: against the
// sun it glows, aside it is a pale grey haze. It fades where it meets the water, and where its strands would be
// finer than a pixel they blur instead of flickering.
const VEIL_ROWS=6;
// How it looks: metres between its strands across the wind, how much they vary it (0 an even haze), and the most
// light it adds, as a share of its own (farm sweep 007aat2: .09 to .18 gave +3 to +9 L*).
const VEIL_LOOK={strand:.25,contrast:.3,cap:.10};
const VEIL=COMMON+`
const ROWS=${VEIL_ROWS}u;
@group(0) @binding(1) var lip:texture_2d<f32>;
@group(0) @binding(2) var waves:texture_2d<f32>;
@group(0) @binding(3) var soft:sampler;
struct V{@builtin(position) at:vec4f,@location(0) world:vec3f,@location(1) light:vec4f,@location(2) form:vec4f,@location(3) haze:f32};
// Spray comes only off water that has come apart (seam audit, trial e3a: along a lip that had not torn the veil drew
// a thin bright line, +13 L* on Amado's crest, and a band over Zavial's shoulder, where live shows none). Two sources:
// - the lip's torn share: how much of the sheet of lip.js has torn in flight (its rim frays, an offshore wind tears
//   its top) or whitened where it landed. A whole lip throws none. It goes on while the tube stays open behind the
//   lip, for the curtain is torn water then (critic, trial c2: in photos the mist streams off an open tube);
// - the wind stripping the crest itself, as it stands up to throw or breaks on a shoulder: only in a strong offshore
//   wind, from about 5 m/s, and in tufts that drift along the crest, never all along it.
// The sheet's own pictures (lip.js, show()): w of the normals how whole the sheet is, w of the waters its state (1
// in flight, 2 landed, 3 splashing up) or twice how far it has whitened.
@group(0) @binding(4) var sheetTurn:texture_2d<f32>;
@group(0) @binding(5) var sheetWater:texture_2d<f32>;
// The share of a column's sheet that has come apart, over six rows from root to tip: a node counts as torn as how
// whole it is falls from .6 to .15, about where the lip's shader draws it torn white (frayed below .7, web/ocean.js).
// 0 while it flies whole or only its rim frays a little, up to 1 where it has landed and whitened.
fn tornShare(c:i32)->f32{
  let rows=i32(textureDimensions(sheetWater).y);
  var sum=0.;
  for(var k=0;k<6;k++){
    let cell=vec2i(c,((2*k+1)*rows)/12);
    let here=textureLoad(sheetWater,cell,0).w>.5;
    sum+=select(0.,1.-smoothstep(.15,.6,textureLoad(sheetTurn,cell,0).w),here);
  }
  return sum/6.;
}
// How dense the veil leaves one column of the crest, and the face there: from the jet of the lip picture (row 0;
// below 0 the crest of a breaker outside its throw) and the throw's age in throw times (row 1, -9 before, 9 after).
// It ends before the section closes (the sheet's nodes go at 2.4). Even so it stays a thin mist, +4 to +6 L* over
// what lies behind it and at most half the face high in a moderate wind (critic, 1 Jan 2027).
fn source(c:i32)->vec3f{
  let crest=textureLoad(lip,vec2i(c,0),0); let age=textureLoad(lip,vec2i(c,1),0).w; let H=textureLoad(lip,vec2i(c,2),0).x;
  let jet=crest.w; let face=max(.3,sea.wind.z); let throws=clamp(jet,0.,1.);
  let torn=throws*min(1.,1.6*tornShare(c))*(1.-smoothstep(1.8,2.4,age));
  let standing=max(throws*smoothstep(-1.,-.2,age)*(1.-smoothstep(.26,.7,age)),select(0.,.5*clamp(-jet,0.,1.),age<0.));
  let tuft=smoothstep(.5,.75,lattice(vec2f((crest.x-.8*sea.wind.x*sea.time.x)/5.+61.,.3*sea.time.x)));
  let stripped=smoothstep(.55,1.,sea.veil.w)*standing*tuft;
  return vec3f(sea.veil.w*max(torn,stripped),select(face,clamp(H,.5*face,2.*face),jet>=.05),torn);
}
@vertex fn vertex(@builtin(vertex_index) corner:u32,@builtin(instance_index) segment:u32)->V{
  var v:V;
  v.at=vec4f(2.,2.,2.,1.);
  let first=i32(segment); let c=first+i32(corner&1u);
  let a=source(first); let b=source(first+1);
  // Where neither end of a stretch gives spray, nothing is drawn.
  if(max(a.x,b.x)<.003){return v;}
  let s=select(a,b,(corner&1u)==1u);
  let up=f32(corner>>1u)/f32(ROWS);
  // It leaves from the crest where the lip leaves (row 0), which stays on top of the wave as the lip flies.
  let crest=textureLoad(lip,vec2i(c,0),0).xyz;
  // Its top is uneven along the crest and in time.
  let h=sea.veil.x*s.y*(.8+.4*lattice(vec2f(crest.x/7.+3.,sea.time.x*.25)));
  // From the crest up, bending away with the wind as it leaves the air the wave pushes up before it.
  let p=crest+h*vec3f(sea.veil.z*pow(clamp(up,0.,1.),1.3),up,-sea.veil.y*pow(clamp(up,0.,1.),1.5));
  let eye=(sea.view*vec4f(p,1.)).xyz;
  v.at=sea.projection*vec4f(eye,1.);
  v.at=vec4f(v.at.x,-v.at.y,.5*(v.at.z+v.at.w),v.at.w);
  v.world=p;
  // A veil only a few pixels high on the screen, a low one in a light or cross wind seen from afar or edge on, is
  // no mist but a bright line along the crest (seam audit, trial e3a: S4 at Amado): it fades out below 12 pixels,
  // and its drops alone are left.
  let foot=sea.projection*vec4f((sea.view*vec4f(crest,1.)).xyz,1.);
  let head=sea.projection*vec4f((sea.view*vec4f(crest+h*vec3f(sea.veil.z,1.,-sea.veil.y),1.)).xyz,1.);
  let tall=.5*sea.lip.z*length((head.xy/max(head.w,1e-3)-foot.xy/max(foot.w,1e-3))*vec2f(sea.projection[1][1]/sea.projection[0][0],1.));
  v.form=vec4f(crest.x,up,s.x*smoothstep(4.,12.,tall),h);
  // Seen along the sheet the way through the spray is longer: more of it, within bounds.
  let turn=mat3x3f(sea.view[0].xyz,sea.view[1].xyz,sea.view[2].xyz);
  let look=normalize(transpose(turn)*eye);
  let way=vec3f(sea.veil.z*1.3*pow(clamp(up,1e-3,1.),.3),1.,-sea.veil.y*1.5*sqrt(clamp(up,0.,1.)));
  let across=abs(dot(normalize(vec3f(0.,-way.z,way.y)),look));
  // Lit as the drops: half the sun scattered evenly, half in one Henyey-Greenstein lobe of g = .7, cut at 4.
  let ahead=dot(look,sea.sun.xyz);
  let lobe=min(4.,.51/pow(max(.09,1.49-1.4*ahead),1.5));
  v.light=vec4f(sea.sky.rgb*vec3f(.66,.72,.76)+sea.sunlight.rgb*vec3f(.42,.40,.355)*sea.sun.w*max(.70,.45+.55*lobe),clamp(.45/max(across,.05),.6,1.8));
  v.haze=1.-exp(-length(eye)*sea.haze.w);
  return v;
}
@fragment fn fragment(v:V)->@location(0) vec4f{
  // Interpolated, its height can come out a hair above 1 at the top row: clamped, or the power below is NaN and
  // draws a dark dotted line along the crest (critics, trial d2a).
  let x=v.form.x; let up=clamp(v.form.y,0.,1.); let h=max(v.form.w,.05);
  // Metres along the crest in a pixel: the finest strands blur out where they would be thinner than that.
  let pixel=fwidth(x);
  let t=sea.time.x;
  // Spray streams up and out of the crest at about the speed the crest rises, and the wind takes it on.
  let lift=.35*sqrt(9.81*max(.3,sea.wind.z))+.25*length(sea.wind.xy);
  // The top is ragged. It comes in gusts along the crest, which drift with the wind along it.
  let top=.7+.3*lattice(vec2f(x/2.3+7.,t*.8));
  let drift=x-.8*sea.wind.x*t;
  let gust=.75+.25*smoothstep(.3,.75,lattice(vec2f(drift/8.+19.,t*.5)));
  // A soft, even mist, drawn out a little by the wind: faint bands along its way and finer strands in them, of low
  // contrast, that part as it spreads on the way up. Where the strands would be finer than a pixel they blur to
  // their mean, so it looks the same on every screen: on a phone of 2.1 pixels a side the strands at full
  // contrast read as beads (critic, trial c2).
  let apart=1.+1.5*up;
  let plume=.85+.2*smoothstep(.2,.8,lattice(vec2f(drift/(.8*apart)+5.,(up*h-lift*t)/5.)));
  let q=vec2f(drift/(${VEIL_LOOK.strand.toFixed(3)}*apart),(up*h-lift*t)/${(4*VEIL_LOOK.strand).toFixed(3)});
  let fine=1.-smoothstep(.02,.08,pixel); let coarse=1.-smoothstep(.07,.25,pixel);
  let strands=.55*lattice(q)+.3*lattice(q*vec2f(2.6,1.7)+9.)+.15*mix(.5,lattice(q*vec2f(6.3,3.1)+31.),fine);
  // Thin where it leaves the crest, behind the lip that throws in front of it, densest a quarter to half of the way
  // up, and sparser as it spreads and rises. Its foot is as ragged as its top, a twentieth to a quarter of the
  // way up, so that no edge runs along the crest (seam audit, trial e3a).
  let foot=.04+.2*lattice(vec2f(drift/1.9+41.,t*.6));
  let dense=2.*v.form.z*pow(clamp(1.-up,0.,1.),1.3)*smoothstep(foot,foot+.25,up)*(1.-smoothstep(top-.35,top,up))*mix(${(1-VEIL_LOOK.contrast/2).toFixed(3)},${(1-VEIL_LOOK.contrast).toFixed(3)}+${VEIL_LOOK.contrast.toFixed(3)}*smoothstep(.2,.8,strands),coarse)*plume*gust;
  // It thins out where it meets the water, no edge, and eases into its densest, an even haze, fading into its top.
  // It only adds the light its drops scatter and takes none away: nothing behind it ever turns darker, not even
  // white water brighter than the mist (critics, trial d2a).
  let ground=textureSampleLevel(waves,soft,uvOf(v.world.xz),0.).x;
  let a=${VEIL_LOOK.cap.toFixed(3)}*(1.-exp(-6.*dense*v.light.a))*smoothstep(0.,.12*h+.05,v.world.y-ground);
  let c=mix(v.light.rgb,sea.haze.rgb,v.haze);
  return vec4f(c*a,0.);
}`;

const SIZE=(16*7+64*2+16*3);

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
  // Made in the background; the first picture waits for them (renderer.compute).
  const compute=(code,entryPoint,l)=>renderer.compute({layout:device.createPipelineLayout({bindGroupLayouts:[l]}),compute:{module:device.createShaderModule({code}),entryPoint}});
  const foamLayout=layout(S.COMPUTE,'utstwp'), drawLayout=layout(S.VERTEX|S.FRAGMENT,'urdcutpr');
  const flight=layout(S.COMPUTE,'usstlprs'), listing=layout(S.COMPUTE,'rsss'), sheet=createLip(T,renderer,{common:COMMON,sea,maps,landed,soft});
  const fly=compute(sheet.head+`\nconst FEATHER=${fine ? '.22' : '.08'};`+DROPS,'fly',flight), drift=compute(FOAM,'drift',foamLayout);
  const [sum,gather]=['sum','gather'].map(entry=>compute(LIST,entry,listing)), listed=group(listing,drops,tallies,list,order);
  const seedLayout=layout(S.COMPUTE,'utpwu'), seeding=compute(SEED,'seed',seedLayout), bend=device.createBuffer({size:416,usage:U.UNIFORM|U.COPY_DST});
  const memory={life:LACE,drift:.22,gain:GAIN,rule:[CLEARS,THREADS,RIPE,GATHERS]};
  const module=device.createShaderModule({code:DRAW}), pipelines=new Map();
  const veilLayout=layout(S.VERTEX|S.FRAGMENT,'ultpll'), veilModule=device.createShaderModule({code:VEIL});
  // One pipeline for each kind of picture the spray and its veil are drawn into. prepare() makes them in the
  // background before the first picture (renderer.compile); a picture that comes first makes its own at once.
  const described=(s,veil)=>{
    const [l,m]=veil ? [veilLayout,veilModule] : [drawLayout,module];
    return {layout:device.createPipelineLayout({bindGroupLayouts:[l]}),
      vertex:{module:m,entryPoint:'vertex'},fragment:{module:m,entryPoint:'fragment',targets:[{format:s.format,blend:{color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]},
      primitive:{topology:'triangle-strip'},multisample:{count:s.samples},...s.depthFormat ? {depthStencil:{format:s.depthFormat,depthWriteEnabled:false,depthCompare:'less-equal'}} : {}};
  };
  const keyOf=(s,veil)=>s.format+s.samples+s.depthFormat+(veil ? 'v' : '');
  const pipeline=(s,veil)=>{
    const key=keyOf(s,veil);
    let found=pipelines.get(key);
    if (!found) pipelines.set(key,found={});
    return found.gpu??=device.createRenderPipeline(described(s,veil));
  };
  const block=new Float32Array(SIZE/4);
  let turn=0, last=null, step=0, alive=false;
  function fill(dt,camera,height) {
    const v=name=>uniforms[name].value, tint=v('sceneTint'), wind=v('windVelocity'), sun=v('sunDir');
    const pace=Math.min(9,v('omega')/Math.max(1e-3,v('k'))), spray=sprayFor(wind.x,wind.y), veil=veilFor(wind.x,wind.y);
    block.set([frame.x,frame.z,frame.width,frame.depth, wind.x,wind.y,v('face'),pace, v('clock'),dt,step,v('alongshore') ?? 0, sun.x,sun.y,sun.z,v('directSun'),
      tint[5].x*tint[0].x,tint[5].y*tint[0].y,tint[5].z*tint[0].z,spray.blow, tint[6].x*tint[0].x,tint[6].y*tint[0].y,tint[6].z*tint[0].z,spray.life,
      .5*(tint[1].x+tint[2].x)*tint[0].x,.5*(tint[1].y+tint[2].y)*tint[0].y,.5*(tint[1].z+tint[2].z)*tint[0].z,.00022+.00012*tint[8].x]);
    if (camera) { block.set(camera.matrixWorldInverse.elements,28); block.set(camera.projectionMatrix.elements,44); }
    block.set([cells[0],cells[1],count,1/90, maps.lipHalf,maps.columns,height ?? 1,LACE, veil.rise,veil.trail,veil.side,veil.gain],60);
    queue.writeBuffer(sea,0,block);
    return veil;
  }
  const groups=new Map();
  const once=(key,make)=>{ if (!groups.has(key)) { if (groups.size>24) groups.clear(); groups.set(key,make()); } return groups.get(key); };
  function advance(dt,throwing) {
    step++;
    maps.draw(throwing);
    // The memory of the whole bay goes on with the field, four times a second and a crest at most per step.
    const since=maps.memory.since();
    if (since>=.25) maps.memory.step(Math.min(since,2*Math.PI/uniforms.omega.value),memory);
    fill(dt);
    const waves=renderer.picture(maps.waves.texture), lip=renderer.picture(maps.lip.texture);
    const encoder=device.createCommandEncoder(), pass=encoder.beginComputePass();
    if (throwing) {
      sheet.advance(pass,dt);
      const nodes=sheet.nodes();
      pass.setPipeline(fly.gpu);
      pass.setBindGroup(0,once('f'+waves.id+lip.id+nodes.label,()=>group(flight,sea,drops,landed,waves.view,lip.view,soft,nodes,tallies)));
      pass.dispatchWorkgroups(count/64);
      pass.setBindGroup(0,listed);
      pass.setPipeline(sum.gpu);
      pass.dispatchWorkgroups(1);
      pass.setPipeline(gather.gpu);
      pass.dispatchWorkgroups(count/64);
    }
    pass.setPipeline(drift.gpu);
    pass.setBindGroup(0,once('d'+turn+waves.id,()=>group(foamLayout,sea,fields[turn].createView(),landed,waves.view,fields[1-turn].createView(),soft)));
    pass.dispatchWorkgroups(Math.ceil(cells[0]/8),Math.ceil(cells[1]/8));
    pass.end();
    queue.submit([encoder.finish()]);
    turn=1-turn;
  }
  // The field as the earlier waves left it, at the clock. The whole field is written.
  function seed() {
    const data=new Float32Array(104);
    data.set(maps.memory.range);
    for (let i=0;i<97;i++) data[4+i]=maps.memory.bend(frame.x-frame.width/2+4*i);
    queue.writeBuffer(bend,0,data);
    fill(0);
    const remembered=renderer.picture(maps.memory.texture());
    const encoder=device.createCommandEncoder(), pass=encoder.beginComputePass();
    pass.setPipeline(seeding.gpu);
    pass.setBindGroup(0,once('s'+turn+remembered.id,()=>group(seedLayout,sea,remembered.view,soft,fields[turn].createView(),bend)));
    pass.dispatchWorkgroups(Math.ceil(cells[0]/8),Math.ceil(cells[1]/8));
    pass.end();
    queue.submit([encoder.finish()]);
  }
  function clear() {
    const encoder=device.createCommandEncoder();
    encoder.clearBuffer(drops);
    encoder.clearBuffer(landed);
    encoder.clearBuffer(order);
    sheet.clear(encoder);
    queue.submit([encoder.finish()]);
  }
  // Bring the white water to the time of the clock. After a jump or at another beach the field
  // starts from what the waves of the last minutes left (seed()) and lives through the last
  // seconds quickly, so that no picture starts without foam. Another hour of the same beach goes
  // on with the foam that lies there.
  function update(key) {
    const now=uniforms.clock.value, passed=now-(last?.time ?? -1e9);
    if (!last || last.key!==key || passed<0 || passed>.5) {
      clear();
      const warm=WARM, coarse=.6;
      uniforms.clock.value=now-warm-coarse;
      maps.memory.start(HISTORY,memory);
      seed();
      for (let t=warm;t>1.4;t-=coarse) { uniforms.clock.value=now-t; advance(coarse,false); }
      for (let i=23;i>=0;i--) { uniforms.clock.value=now-.06*i; advance(.06,true); }
      uniforms.clock.value=now;
    } else if (passed>0) advance(passed,true);
    last={time:now,key};
    alive=true;
    uniforms.foamField.value=field[turn];
  }
  const spray=new T.Object3D();
  // After the clear lip (ocean.js, renderOrder 3.5), or it would cover the spray in front of it.
  spray.renderOrder=4;
  spray.native=(pass,{camera,surface})=>{
    if (!alive) return;
    const veil=fill(0,camera,surface.height);
    queue.writeBuffer(shadeVP,0,new Float32Array(shade.vp().elements));
    const depth=renderer.picture(shade.depth()), waves=renderer.picture(maps.waves.texture);
    // The veil first, behind the drops it carries. Without wind there is none.
    if (veil.gain>0) {
      const lip=renderer.picture(maps.lip.texture), [turned,water]=[1,2].map(i=>renderer.picture(sheet.textures[i]));
      pass.setPipeline(pipeline(surface,true));
      pass.setBindGroup(0,once('v'+lip.id+'w'+waves.id+'s'+turned.id+','+water.id,()=>group(veilLayout,sea,lip.view,waves.view,soft,turned.view,water.view)));
      pass.draw(2*(VEIL_ROWS+1),maps.columns-1);
    }
    pass.setPipeline(pipeline(surface));
    pass.setBindGroup(0,once('p'+depth.id+'w'+waves.id,()=>group(drawLayout,sea,drops,depth.view,compare,shadeVP,waves.view,soft,list)));
    pass.drawIndirect(order,0);
  };
  spray.native.prepare=s=>[false,true].map(veil=>{
    const key=keyOf(s,veil);
    if (pipelines.has(key)) return pipelines.get(key);
    const found={};
    pipelines.set(key,found);
    device.createRenderPipelineAsync(described(s,veil)).then(gpu=>{ found.gpu??=gpu; },error=>{ found.error=error; });
    return found;
  });
  return {update,spray,sheet:sheet.textures};
}
