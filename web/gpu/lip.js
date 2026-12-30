// The breaking lip as a simulated sheet of water. The forecast wave of web/ocean.js says where a
// crest throws, when, how high it is and how fast it runs. What it throws is free from then on:
//
//   Every column of the crest lets go of water row by row, the tip first. Each node keeps the
//   speed it left with, falls, is held up or pressed down by the forecast wind, and pulls on its
//   neighbours. The sheet thins as it is drawn out, for its water stays the same. Where it gets
//   too thin it tears, and holes spread. Where it meets the wave below it bursts.
//
// The speed at the crest is set so that an even sheet without wind lands where Erinin et al.
// (2023) measured it for a moderate plunger: .70 of the height ahead and .62 below.

// Place and state (0 still in the crest, 1 flying, 2 landed), speed and how whole the sheet is,
// water per metre of crest, number of the wave, seconds in this state, thickness.
export const NODE=`
struct Node{at:vec3f,state:f32,speed:vec3f,whole:f32,water:f32,wave:f32,since:f32,thick:f32};`;

const SHEET=NODE+`
struct Slice{dt:f32,lag:f32};
@group(0) @binding(1) var<uniform> slice:Slice;    // the step, and how far its end lies behind the picture
@group(0) @binding(2) var<storage,read> old:array<Node>;
@group(0) @binding(3) var<storage,read_write> nodes:array<Node>;
@group(0) @binding(4) var crest:texture_2d<f32>;
@group(0) @binding(5) var waves:texture_2d<f32>;
@group(0) @binding(6) var soft:sampler;
@group(0) @binding(7) var<storage,read_write> landed:array<atomic<u32>>;
const G=9.81;
// When a row leaves after the tip, in units of the measured time to impact. Near the tip, where
// the sheet bends and tears most, the rows lie closer.
fn leaves(row:i32)->f32{
  let q=1.-f32(row)/f32(ROWS-1);
  return .75*q*(.5+.5*q);
}
// Thin where it left first, about an eighth of the height at the root.
fn depthOf(row:i32,H:f32)->f32{return H*mix(.026,.12,smoothstep(0.,.8,leaves(row)/.75));}
fn cavity(s:f32)->f32{
  let u=clamp(s/.85,0.,1.);
  return u*(.5+u*(2.-1.5*u));
}
fn at(column:i32,row:i32)->Node{return old[row*COLUMNS+column];}
@compute @workgroup_size(64) fn fly(@builtin(global_invocation_id) id:vec3u){
  let i=i32(id.x);
  if(i>=COLUMNS*ROWS){return;}
  let column=i%COLUMNS; let row=i/COLUMNS;
  let edge=textureLoad(crest,vec2i(column,0),0);    // the crest, how much it throws
  let run=textureLoad(crest,vec2i(column,1),0);     // its speed, how far the throw is
  let form=textureLoad(crest,vec2i(column,2),0);    // height, number of the wave
  let dt=slice.dt; let throws=clamp(edge.w,0.,1.);
  let T=1.616889*sqrt(max(.1,form.x)/G); let t=run.w-slice.lag/T;
  let pace=vec3f(0.,0.,run.z);
  let root=edge.xyz-pace*slice.lag;
  var n=old[i];
  if(throws<.05 || t<.1 || t>2.4 || (n.state>0. && abs(n.wave-form.y)>.5)){
    nodes[i]=Node(root,0.,pace,1.,0.,form.y,0.,0.);
    return;
  }
  // A weaker throw is a smaller one, on the way for a shorter time.
  let H=form.x*throws; let s=sqrt(throws); let V=sqrt(G*H);
  if(n.state<.5){
    let leaving=1.-.74*s+s*leaves(row);
    // The last row never leaves. It ties the sheet to the crest.
    if(row==0 || t<leaving){
      nodes[i]=Node(root,0.,pace,1.,0.,form.y,0.,.09*H);
      return;
    }
    let ago=(t-leaving)*T; let late=leaves(row)/.75;
    // The wave arrives uneven. Ribs run along the flow, wider on bigger waves, stronger in wind.
    let w=form.y*17.3; let x=root.x;
    let a=lattice(vec2f(x/(.95*H+.3),w+1.6*late));
    let b=lattice(vec2f(x/(.36*H+.2)+31.,w-2.1*late));
    let c=lattice(vec2f(x*1.9+77.,w+3.3*late));
    let rough=mix(.09,.20,smoothstep(2.,11.,length(sea.wind.xy)));
    let ribs=1.25*(a-.5)+.85*(b-.5)+.45*(c-.5);
    let ahead=.588*(1.-.20*late)*(1.+2.*rough*ribs*(1.-.55*late));
    let up=.08-.12*late+rough*(.55*(b-.5)+.30*(a-.5));
    let aside=rough*.55*(lattice(vec2f(x/(.6*H+.3)+9.,w+2.*late))-.5);
    n.speed=pace+V*vec3f(aside,up,ahead);
    n.thick=depthOf(row,H)*(.72+.56*a);
    let next=select(row-1,row+1,row<ROWS-1);
    n.water=n.thick*V*length(vec2f(ahead,up))*abs(leaves(next)-leaves(row))*s*T;
    // A hand's breadth of water does not hold together as a sheet, it leaves as spray.
    n.whole=smoothstep(.08,.5,H); n.wave=form.y; n.state=1.; n.since=ago;
    // It left between two steps, or long before the first one.
    n.at=root-pace*ago+n.speed*ago-vec3f(0.,.5*G*ago*ago,0.);
    n.speed.y-=G*ago;
    nodes[i]=n;
    return;
  }
  n.since+=dt;
  if(n.state>1.5){
    // It has joined the wave. For a moment it still feeds the burst.
    n.at+=vec3f(0.,-.9*dt,pace.z*dt);
    nodes[i]=n;
    return;
  }
  // Neighbours on the same wave. The sheet ends at the first and last column.
  var l=at(max(column-1,0),row); var r=at(min(column+1,COLUMNS-1),row);
  let back=at(column,max(row-1,0)); var front=at(column,min(row+1,ROWS-1));
  let was=old[i];
  if(l.state!=1. || abs(l.wave-n.wave)>.5){l=was;}
  if(r.state!=1. || abs(r.wave-n.wave)>.5){r=was;}
  if(front.state!=1.){front=was;}
  var across=r.at-l.at;
  if(abs(across.x)<.1*DX){across=vec3f(DX,0.,0.);}
  let turned=cross(front.at-back.at,across); let size=length(turned);
  let lost=select(1.,2.,any(front.at!=n.at));
  // The same water over a larger area is a thinner sheet. Where it is pushed together it gathers
  // to a rim at the most.
  if(size>1e-5){n.thick+=(1.-exp(-30.*dt))*(clamp(n.water*lost*abs(across.x)/size,.0015,max(.0015,1.4*depthOf(row,H)))-n.thick);}
  let normal=select(vec3f(0.,1.,0.),turned/max(1e-6,size),size>1e-5);
  // What is left of its speed without the fall: that is what neighbours share.
  let fall=vec3f(0.,G,0.); let own=n.speed+fall*(n.since-dt);
  let hold=(1.-exp(-3.5*dt))*n.whole;
  n.speed+=hold*(.35*l.whole*(l.speed+fall*l.since-own)+.35*r.whole*(r.speed+fall*r.since-own)+.15*(front.speed+fall*front.since-own));
  // Water that catches up with the water ahead of it pushes it on. It cannot pass through.
  let push=1.-exp(-22.*dt);
  if(any(front.at!=n.at)){
    let gap=front.at-n.at; let closing=min(0.,dot(front.speed+fall*front.since-own,gap))/max(1e-6,dot(gap,gap));
    n.speed+=.5*push*closing*gap;
  }
  if(back.state==1.){
    let gap=n.at-back.at; let closing=min(0.,dot(own-back.speed-fall*back.since,gap))/max(1e-6,dot(gap,gap));
    n.speed-=.5*push*closing*gap;
  }
  // Wind on the sheet: pressure along its normal, on both sides. Solved in one go, or thin water
  // would overshoot the speed of the wind.
  let wind=.75*vec3f(sea.wind.x,0.,sea.wind.y);
  let through=dot(n.speed-wind,normal);
  let drag=.5*1.2*.00122/max(.02,n.thick);
  n.speed-=normal*(through-through/(1.+drag*abs(through)*dt));
  // Thin water breaks up, and a tear runs on into its neighbours.
  let grain=lattice(vec2f(root.x*2.3,f32(row)*.33+n.wave*5.));
  let thin=1.-smoothstep(.006,.034,n.thick);
  let torn=max(max(1.-l.whole,1.-r.whole),max(1.-front.whole,select(0.,1.-back.whole,back.state==1.)));
  n.whole=max(0.,n.whole-dt*(5.5*thin*(.25+1.5*grain)+2.6*torn*torn*thin+select(0.,.55,row==ROWS-1)+5.*smoothstep(1.15,1.45,t)));
  n.at+=n.speed*dt-vec3f(0.,.5*G*dt*dt,0.);
  // A thick sheet does not fold sharply.
  if(any(l.at!=was.at) && any(r.at!=was.at)){
    n.at+=vec3f(0.,.5,.5)*(1.-exp(-7.*dt))*(.5*(l.at+r.at)-was.at);
  }
  n.speed.y-=G*dt;
  // The face below, hollow under the lip.
  let place=uvOf(n.at.xz+vec2f(0.,pace.z*slice.lag)); let below=(n.at.z-root.z)/(.704023*H);
  let ground=select(root.y-.622605*H*cavity(below),textureSampleLevel(waves,soft,place,0.).x,below>.5);
  if(n.at.y<ground && n.speed.y<0. && below>.12){
    n.state=2.; n.since=0.; n.at.y=ground;
    // White water begins where the sheet comes down.
    let cells=vec2i(sea.size.xy); let cell=vec2i(place*sea.size.xy);
    if(all(cell>=vec2i(1)) && all(cell<cells-1)){
      let blow=min(1.,.09*n.water*DX*length(n.speed-pace)*sea.size.x*sea.size.y/(sea.frame.z*sea.frame.w));
      for(var k=0;k<4;k++){atomicAdd(&landed[(cell.y+(k>>1u))*cells.x+cell.x+(k&1)],u32(1024.*blow));}
    }
  }
  nodes[i]=n;
}`;

// The finished sheet for the shaders of the scene: place and thickness, normal and how whole it
// is, and the water itself, by its place along the crest and its row.
const SHOW=NODE+`
@group(0) @binding(1) var<storage,read> nodes:array<Node>;
@group(0) @binding(2) var places:texture_storage_2d<rgba32float,write>;
@group(0) @binding(3) var normals:texture_storage_2d<rgba32float,write>;
@group(0) @binding(4) var waters:texture_storage_2d<rgba32float,write>;
fn at(column:i32,row:i32)->Node{return nodes[clamp(row,0,ROWS-1)*COLUMNS+clamp(column,0,COLUMNS-1)];}
@compute @workgroup_size(8,8) fn show(@builtin(global_invocation_id) id:vec3u){
  let cell=vec2i(id.xy);
  if(cell.x>=COLUMNS || cell.y>=ROWS){return;}
  let n=at(cell.x,cell.y); let l=at(cell.x-1,cell.y); let r=at(cell.x+1,cell.y);
  // Two waves can be on their way along the crest. No sheet hangs between them.
  let one=abs(l.wave-n.wave)<.5 && abs(r.wave-n.wave)<.5;
  var turned=cross(at(cell.x,cell.y+1).at-at(cell.x,cell.y-1).at,r.at-l.at);
  if(dot(turned,turned)<1e-10){turned=vec3f(0.,1.,.35);}
  turned=normalize(turned);
  // The outer side of the sheet faces up and ahead, in a fold as well.
  let out=vec3f(0.,.707,.707);
  turned+=out*(max(.12,dot(turned,out))-dot(turned,out));
  let sunk=select(0.,smoothstep(0.,.16,n.since),n.state==2.);
  let reach=f32(cell.y)/f32(ROWS-1);
  // The tip is a round bead that ends in nothing.
  // It swells as it leaves the crest, or its first edge would stand up as a slab.
  let tip=at(cell.x,ROWS-1);
  let grown=select(0.,smoothstep(0.,.22,select(tip.since,1.,tip.state==2.)),tip.state>0.);
  let thick=n.thick*(1.-.75*smoothstep(.9,1.,reach))*(1.-sunk)*grown;
  textureStore(places,cell,vec4f(n.at-vec3f(0.,.25*sunk,0.),thick));
  // Once the crest has nothing more to give, the end of the sheet parts from it.
  let gone=smoothstep(.35,1.1,distance(at(cell.x,1).at,at(cell.x,0).at)/max(.3,8.*at(cell.x,0).thick));
  let whole=n.whole*(1.-sunk)*(1.-gone*(1.-smoothstep(0.,4.,f32(cell.y))));
  textureStore(normals,cell,vec4f(normalize(turned),whole));
  let flies=at(cell.x,ROWS-1).state>0.;
  textureStore(waters,cell,vec4f((f32(cell.x)-.5*f32(COLUMNS-1))*DX,f32(cell.y),select(0.,1.,one && flies),n.state));
}`;

export function createLip(T,renderer,{common,sea,maps,landed,soft}) {
  const {device}=renderer, queue=device.queue, {columns,rows}=maps, U=GPUBufferUsage;
  const head=common+`\nconst COLUMNS=${columns}; const ROWS=${rows}; const DX=${(2*maps.lipHalf/(columns-1)).toFixed(6)};`;
  const nodes=[0,1].map(i=>device.createBuffer({label:'lip'+i,size:48*columns*rows,usage:U.STORAGE|U.COPY_DST}));
  const most=48, slices=device.createBuffer({size:256*most,usage:U.UNIFORM|U.COPY_DST});
  const pictures=[0,1,2].map(()=>device.createTexture({size:[columns,rows],format:'rgba32float',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}));
  const textures=pictures.map(gpu=>{ const t=new T.Texture(); t.isSimulated=true; renderer.adopt(t,gpu); return t; });
  const kinds={u:{buffer:{type:'uniform'}},v:{buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:8}},r:{buffer:{type:'read-only-storage'}},s:{buffer:{type:'storage'}},t:{texture:{}},l:{texture:{sampleType:'unfilterable-float'}},p:{sampler:{}},w:{storageTexture:{format:'rgba32float'}}};
  const layout=types=>device.createBindGroupLayout({entries:[...types].map((k,binding)=>({binding,visibility:GPUShaderStage.COMPUTE,...kinds[k]}))});
  const group=(l,...resources)=>device.createBindGroup({layout:l,entries:resources.map((resource,binding)=>({binding,resource}))});
  const compute=(code,entryPoint,l)=>device.createComputePipeline({layout:device.createPipelineLayout({bindGroupLayouts:[l]}),compute:{module:device.createShaderModule({code:head+code}),entryPoint}});
  const moves=layout('uvrsltps'), shows=layout('urwww');
  const move=compute(SHEET,'fly',moves), show=compute(SHOW,'show',shows);
  const showing=nodes.map(buffer=>group(shows,{buffer:sea},{buffer},...pictures.map(p=>p.createView())));
  let turn=0, moving=null, of='';
  return {
    textures,head,
    nodes:()=>nodes[turn],
    clear(encoder) { for (const b of nodes) encoder.clearBuffer(b); },
    // Steps of at most 12 ms, however long the picture took.
    advance(pass,dt) {
      const crest=renderer.picture(maps.lip.texture), waves=renderer.picture(maps.waves.texture), key=crest.id+','+waves.id;
      if (key!==of) {
        moving=[0,1].map(i=>group(moves,{buffer:sea},{buffer:slices,size:8},{buffer:nodes[i]},{buffer:nodes[1-i]},crest.view,waves.view,soft,{buffer:landed}));
        of=key;
      }
      const count=Math.min(most,Math.max(1,Math.ceil(dt/.012))), all=new Float32Array(64*count);
      for (let i=0;i<count;i++) all.set([dt/count,dt*(count-1-i)/count],64*i);
      queue.writeBuffer(slices,0,all);
      pass.setPipeline(move);
      for (let i=0;i<count;i++) {
        pass.setBindGroup(0,moving[turn],[256*i]);
        pass.dispatchWorkgroups(Math.ceil(columns*rows/64));
        turn=1-turn;
      }
      pass.setPipeline(show);
      pass.setBindGroup(0,showing[turn]);
      pass.dispatchWorkgroups(Math.ceil(columns/8),Math.ceil(rows/8));
    }
  };
}
