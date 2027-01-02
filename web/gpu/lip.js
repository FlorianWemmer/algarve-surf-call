// The breaking lip as a simulated sheet of water. The forecast wave of web/ocean.js says where a crest throws, when,
// how high it is and how fast it runs. What it throws is free from then on: every column of the crest lets go of
// water row by row, the tip first. Each node keeps the speed it left with, falls, is pushed by the wind and pulls on
// its neighbours. The sheet thins as it is drawn out, tears where it gets too thin and bursts where it meets the wave.
//
// An even sheet without wind lands where the wave's plunge says (lipSpan() and lipDrop() in web/ocean.js). The water
// behind the jet still pushes, so it falls at .8 g and gains .12 g forward (Erinin et al. 2023, table 2).

// state: 0 still in the crest, 1 flying, 2 landed. whole: 1 untorn. water: per metre of crest.
// wave: its number. since: seconds in this state. least: the thinnest it gets.
export const NODE=`
struct Node{at:vec3f,state:f32,speed:vec3f,whole:f32,water:f32,wave:f32,since:f32,thick:f32,least:f32};`;

const SHEET=NODE+`
struct Slice{dt:f32,lag:f32};
@group(0) @binding(1) var<uniform> slice:Slice;    // the step, and how far its end lies behind the picture
@group(0) @binding(2) var<storage,read> old:array<Node>;
@group(0) @binding(3) var<storage,read_write> nodes:array<Node>;
@group(0) @binding(4) var crest:texture_2d<f32>;
@group(0) @binding(5) var waves:texture_2d<f32>;
@group(0) @binding(6) var soft:sampler;
@group(0) @binding(7) var<storage,read_write> landed:array<atomic<u32>>;
@group(0) @binding(8) var<storage,read> tapered:array<f32>;
// Each node's height over the face it lands on, in heights of its wave: 9 where that does not matter, from 0 to -1 as
// it sinks. The shaders fade the sheet out just over the face, where the depth would cut it in a raster edge.
@group(0) @binding(9) var<storage,read_write> aboves:array<f32>;
const G=9.81; const PUSH=.12;
// A landed row sinks into the wave's foam over SINK seconds.
const SINK=.25;
// How far behind the crest the sheet begins, in H. It fades in there on the sea's own water.
const BEHIND=.2;
// When a row leaves after the tip, in units of the time to impact: the crest feeds the sheet until the tube
// shuts. The rows lie closer near the tip, where it bends most.
const LAST=1.25;
fn leaves(row:i32)->f32{
  let q=1.-f32(row)/f32(ROWS-1);
  return LAST*q*(.375+.625*q);
}
// A wedge: .05 of the height at the tip, thicker on small waves, .12 at the root, as thick as the cap of the sea's face.
fn depthOf(row:i32,H:f32)->f32{
  let small=1.-smoothstep(1.,1.6,H);
  return H*mix(mix(.05,.09,small),.12,smoothstep(0.,.8,leaves(row)/.75));
}
// What a wave that plunges with P throws, as shares of its height: as lipSpan(), lipDrop() and lipTime().
fn spanOf(P:f32)->f32{return SPAN.x+SPAN.y*P;}
fn dropOf(P:f32)->f32{return DROP.x+DROP.y*P;}
// Where the tip leaves, in H ahead of and below the crest.
fn leadOf(P:f32)->vec2f{return vec2f(LEAD.x+LEAD.y*P,BELOW.x+BELOW.y*P);}
fn flightOf(P:f32)->f32{return FLIGHT.x+FLIGHT.y*P;}
fn timeOf(P:f32)->f32{return flightOf(P)/.74;}
// How fast it falls, in g, so that it has dropped by dropOf() after flightOf().
fn fallOf(P:f32)->f32{let f=flightOf(P); return 2.*(dropOf(P)-leadOf(P).y)/(f*f);}
fn at(column:i32,row:i32)->Node{return old[row*COLUMNS+column];}
// How uneven the wave arrives along the crest: three octaves of smooth noise whose periods never repeat, each faded
// out where it would be finer than three columns and draw a comb. Sigma about 1. s picks the draw.
fn wander(x:f32,s:f32,H:f32,dx:f32)->f32{
  let p=vec3f(1.2,.52,.23)*max(H,.6)+vec3f(.3,.15,.08);
  let on=vec3f(1.,.6,.35)*smoothstep(vec3f(3.),vec3f(4.5),p/max(dx,.001));
  let n=vec3f(lattice(vec2f(x/p.x+5.,s)),lattice(vec2f(x/p.y+61.,s+2.3)),lattice(vec2f(x/p.z+19.,s-4.1)))-.5;
  return dot(on,n)/(.22*1.2176);
}
// A pattern with one period, faded out where it would be finer than three columns.
fn fine(period:f32,dx:f32)->f32{return smoothstep(3.,4.5,period/max(dx,.001));}
// .88 to 1.12 of its thickness along the crest, or the light through it is flat as glass.
fn streaks(x:f32,w:f32,H:f32,column:f32)->f32{return 1.+.12*clamp(wander(x,w*.37+41.,.5*H,lipDX(column)),-1.,1.);}
// White water begins where the sheet comes down: on the cell it lands in and, at half, the eight around it. The jet's own
// landing gives 2.5 times what its mass alone would, for it drives air into the water. carried: square metres x m/s.
fn whiten(place:vec2f,carried:f32){
  let cells=vec2i(sea.size.xy); let cell=vec2i(place*sea.size.xy);
  if(any(cell<vec2i(1)) || any(cell>=cells-1)){return;}
  let blow=min(1.,.09*carried*sea.size.x*sea.size.y/(sea.frame.z*sea.frame.w))*2.5;
  for(var k=0;k<9;k++){
    let o=vec2i(k%3-1,k/3-1);
    atomicAdd(&landed[(cell.y+o.y)*cells.x+cell.x+o.x],u32(1024.*blow*select(.5,1.,k==4)));
  }
}
@compute @workgroup_size(64) fn fly(@builtin(global_invocation_id) id:vec3u){
  let i=i32(id.x);
  if(i>=COLUMNS*ROWS){return;}
  aboves[i]=9.;
  let column=i%COLUMNS; let row=i/COLUMNS;
  let edge=textureLoad(crest,vec2i(column,0),0);    // the crest, how much it throws
  let run=textureLoad(crest,vec2i(column,1),0);     // its speed, how far the throw is
  let form=textureLoad(crest,vec2i(column,2),0);    // height, number of the wave, how hard it throws
  let dt=slice.dt; let throws=select(0.,tapered[column],edge.w>=.05); let P=clamp(form.z,0.,1.);
  let T=timeOf(P)*sqrt(max(.1,form.x)/G); let t=run.w-slice.lag/T;
  let pace=vec3f(0.,0.,run.z);
  let root=edge.xyz-pace*slice.lag;
  // The taper makes the jet smaller, never the place it leaves from.
  let w=clamp(edge.w,0.,1.); let sw=sqrt(max(w,.01)); let Hw=form.x*w;
  var n=old[i];
  // A landed sheet sinks till it is down, even when the throw ends first, or a row would leave the nose again.
  let down=n.state==2. && abs(n.wave-form.y)<.5;
  let ended=(throws<.05 || t<.1 || t>2.4) && (!down || n.since>SINK);
  if(ended || (n.state>0. && abs(n.wave-form.y)>.5)){
    nodes[i]=Node(root,0.,pace,1.,0.,form.y,0.,0.,0.);
    return;
  }
  // A weaker throw is a smaller one. The tip leaves at .26 and lands near 1.
  let H=form.x*throws; let V=sqrt(G*H);
  // The tip leaves the nose, the rows after it further back along the top, from the crest at last. All leave level and fly
  // under the jet's own pull to the landing point of this plunge, so the crest's top runs on into a roof.
  let late=min(1.,leaves(row)/.75); let lead=leadOf(P); let start=vec2f(lead.x,lead.y*(1.-late))*(1.-late);
  let fall=fallOf(P); let flight=sqrt(2.*(dropOf(P)-start.y)/fall);
  let forth=(spanOf(P)-start.x-.5*PUSH*flight*flight)/flight;
  let jet=vec3f(0.,-fall*G,PUSH*G);
  if(n.state<.5){
    let leaving=1.-.74*sw+sw*leaves(row);
    // A row lies on the crest before it leaves and comes over it from BEHIND, with the water that feeds the lip.
    if(t<leaving){
      let over=start.x+max(-BEHIND,(t-leaving)*timeOf(P)*forth);
      let high=select(-.36,-lead.y/(lead.x*lead.x),over>0.)*over*over;
      nodes[i]=Node(root+Hw*vec3f(0.,high,over),0.,pace,1.,0.,form.y,min(0.,over)/BEHIND,depthOf(0,Hw),0.);
      return;
    }
    let ago=(t-leaving)*T;
    // So much that a plunger's landing wanders by .023 to .036 H, as real crest lines do.
    let wave=form.y*17.3; let x=root.x; let dx=lipDX(f32(column));
    let rough=mix(.036,.043,smoothstep(2.,11.,length(sea.wind.xy)));
    let ribs=wander(x,wave+1.6*late,H,dx);
    // Its leading rim leaves in fingers some .45 m apart, as waves on a stretched rim grow (Longuet-Higgins 1995).
    let finger=(lattice(vec2f(x/.45+13.,wave*1.3))-.5)*fine(.45,dx);
    let ahead=forth*(1.+rough*ribs*(1.-.55*late))*(1.+.16*finger*(1.-smoothstep(0.,.12,late)));
    let up=.08*rough*wander(x,wave-2.1*late+7.7,H,dx);
    let aside=.12*rough*wander(x,wave+2.*late+13.,H,dx);
    n.speed=pace+V*vec3f(aside,up,ahead);
    // As thick as the crest's own water, whatever the taper leaves of the throw. Fixed here, so that a section growing
    // or shrinking beside it while it flies changes nothing.
    n.thick=depthOf(row,Hw)*streaks(x,wave,Hw,f32(column)); n.least=.9*n.thick;
    let next=select(row-1,row+1,row<ROWS-1);
    n.water=n.thick*V*length(vec2f(ahead,up))*abs(leaves(next)-leaves(row))*sw*T;
    // A hand's breadth of water does not hold together as a sheet, it leaves as spray.
    n.whole=smoothstep(.08,.5,H); n.wave=form.y; n.state=1.; n.since=ago;
    // It left between two steps, or long before the first one.
    n.at=root+Hw*vec3f(0.,-start.y,start.x)-pace*ago+n.speed*ago+.5*jet*ago*ago;
    n.speed+=jet*ago;
    nodes[i]=n;
    return;
  }
  n.since+=dt;
  if(n.state==2.){
    // It has joined the wave: it breaks up into white at once, unevenly along the crest, and sinks.
    n.whole=max(0.,n.whole-dt*(1.+1.5*lattice(vec2f(root.x/max(1.11,3.*lipDX(f32(column))),n.wave*7.))))*exp(-dt/(.17*SINK));
    n.thick*=exp(-dt/(.25*SINK));
    n.at+=vec3f(0.,-.9*dt,pace.z*dt);
    aboves[i]=-min(1.,n.since/SINK);
    nodes[i]=n;
    return;
  }
  // Neighbours on the same wave and in the same flight. The sheet ends at the first and last column.
  var l=at(max(column-1,0),row); var r=at(min(column+1,COLUMNS-1),row);
  let back=at(column,max(row-1,0)); var front=at(column,min(row+1,ROWS-1));
  let was=old[i];
  if(l.state!=n.state || abs(l.wave-n.wave)>.5){l=was;}
  if(r.state!=n.state || abs(r.wave-n.wave)>.5){r=was;}
  if(front.state!=n.state){front=was;}
  var across=r.at-l.at;
  let dx=lipDX(f32(column));
  if(abs(across.x)<.1*dx){across=vec3f(dx,0.,0.);}
  let turned=cross(front.at-back.at,across); let size=length(turned);
  let lost=select(1.,2.,any(front.at!=n.at));
  // The same water over a larger area is a thinner sheet, down to its least: a jet fed from behind stays thick. Where
  // it is pushed together it gathers to a rim at the most.
  let least=max(.0015,n.least);
  if(size>1e-5){n.thick+=(1.-exp(-30.*dt))*(clamp(n.water*lost*abs(across.x)/size,least,1.56*least)-n.thick);}
  let normal=select(vec3f(0.,1.,0.),turned/max(1e-6,size),size>1e-5);
  // What is left of its speed without the fall: that is what neighbours share.
  let fall=-jet; let own=n.speed+fall*(n.since-dt);
  let hold=(1.-exp(-3.5*dt))*n.whole;
  n.speed+=hold*(.35*l.whole*(l.speed+fall*l.since-own)+.35*r.whole*(r.speed+fall*r.since-own)+.15*(front.speed+fall*front.since-own));
  // Water that catches up with the water ahead of it pushes it on. It cannot pass through.
  let push=1.-exp(-22.*dt);
  if(any(front.at!=n.at)){
    let gap=front.at-n.at; let closing=min(0.,dot(front.speed+fall*front.since-own,gap))/max(1e-6,dot(gap,gap));
    n.speed+=.5*push*closing*gap;
  }
  if(back.state==n.state){
    let gap=n.at-back.at; let closing=min(0.,dot(own-back.speed-fall*back.since,gap))/max(1e-6,dot(gap,gap));
    n.speed-=.5*push*closing*gap;
  }
  // Wind presses along the normal, on both sides. Solved in one go, or thin water would overshoot the speed of the wind.
  let wind=.75*vec3f(sea.wind.x,0.,sea.wind.y);
  let through=dot(n.speed-wind,normal);
  let drag=.5*1.2*.00122/max(.02,n.thick);
  n.speed-=normal*(through-through/(1.+drag*abs(through)*dt));
  // A sheet centimetres thick stays whole in flight. Only water under about 5 mm breaks up, the leading rim frays into
  // fingers, and an offshore wind tears ligaments off its top (feathering).
  let grain=lattice(vec2f(root.x/max(.435,3.*lipDX(f32(column))),f32(row)*.33+n.wave*5.));
  let thin=1.-smoothstep(.002,.005,n.thick);
  let rim=smoothstep(.88,1.,f32(row)/f32(ROWS-1));
  let feather=smoothstep(1.,6.,-sea.wind.y)*smoothstep(.5,1.,f32(row)/f32(ROWS-1));
  let torn=max(max(1.-l.whole,1.-r.whole),max(1.-front.whole,select(0.,1.-back.whole,back.state==n.state)));
  // When the tube shuts, what still flies comes apart in its collapse.
  let shut=smoothstep(1.5*SHUT,2.3*SHUT,t-1.);
  let held=n.whole;
  n.whole=max(0.,n.whole-dt*(5.5*thin*(.25+1.5*grain)+2.6*torn*torn*thin+rim*(.3+2.4*grain)+feather*(.2+1.6*grain)+shut*(3.+9.*grain)));
  n.at+=n.speed*dt-.5*fall*dt*dt;
  // A thick sheet does not fold sharply.
  if(any(l.at!=was.at) && any(r.at!=was.at)){
    n.at+=vec3f(0.,.5,.5)*(1.-exp(-7.*dt))*(.5*(l.at+r.at)-was.at);
  }
  n.speed-=fall*dt;
  // The sea below, as it is drawn. Under its own crest and roof, which the map from above shows, it is the tube's floor.
  let place=uvOf(n.at.xz+vec2f(0.,pace.z*slice.lag)); let below=(n.at.z-root.z)/(spanOf(P)*H);
  let seen=textureSampleLevel(waves,soft,place,0.).x;
  let ground=mix(seen,min(seen,root.y-.9*form.x),smoothstep(.25,.75,w));
  // What comes apart in the collapse falls where it is, and no longer lands with the sheet.
  if(shut>0.){
    let kept=n.whole/max(.001,held);
    whiten(place,(1.-kept)*n.water*dx*length(n.speed-pace)); n.water*=kept;
  }
  if(below>.12){aboves[i]=(n.at.y-ground)/max(.3,H);}
  if(n.at.y<ground && n.speed.y<0. && below>.12){
    whiten(place,n.water*dx*length(n.speed-pace));
    n.state=2.; n.since=0.; n.at.y=ground; aboves[i]=0.;
  }
  nodes[i]=n;
}`;

// A section's throw dies away toward its ends over two of its heights along the crest, and a short section throws less
// as a whole: from a crumble at 1 H wide to full from 3 H. Its width counts the columns that throw before or after this
// one too (a negative weight, jetSection()). It is looked for 3 H to each side, beyond which a section counts as long.
const TAPER=`
@group(0) @binding(1) var crest:texture_2d<f32>;
@group(0) @binding(2) var<storage,read_write> tapered:array<f32>;
@compute @workgroup_size(64) fn taper(@builtin(global_invocation_id) id:vec3u){
  let column=i32(id.x);
  if(column>=COLUMNS){return;}
  let form=textureLoad(crest,vec2i(column,2),0);
  let own=textureLoad(crest,vec2i(column,0),0).w;
  var throws=clamp(own,0.,1.);
  let here=lipX(f32(column)); let reach=2.*max(.6,form.x); let H=max(.6,form.x);
  let width=abs(lipX(f32(column)+.5)-lipX(f32(column)-.5));
  var sum=min(abs(own),1.)*width; var strongest=min(abs(own),1.);
  for(var side=-1;side<=1;side+=2){
    var open=throws>0.;
    for(var k=1;k<=COLUMNS;k++){
      let c=column+side*k; let away=abs(lipX(f32(c))-here);
      if(away>3.*H || !open){break;}
      let o=clamp(c,0,COLUMNS-1);
      let same=c==o && abs(textureLoad(crest,vec2i(o,2),0).y-form.y)<.5;
      let w=textureLoad(crest,vec2i(o,0),0).w;
      let beside=select(0.,clamp(w,0.,1.),same);
      if(away<=reach){throws=min(throws,beside+away/reach);}
      let part=select(0.,min(abs(w),1.),same);
      open=part>.02;
      sum+=part*abs(lipX(f32(c)+.5)-lipX(f32(c)-.5)); strongest=max(strongest,part);
    }
  }
  tapered[column]=throws*smoothstep(1.,3.,sum/max(strongest,.05)/H);
}`;
// The finished sheet for the shaders of the scene: place and thickness, normal and how whole it is, and the water
// itself, by its place along the crest and its way from the tip in metres.
const SHOW=NODE+`
@group(0) @binding(1) var<storage,read> nodes:array<Node>;
@group(0) @binding(2) var places:texture_storage_2d<rgba32float,write>;
@group(0) @binding(3) var normals:texture_storage_2d<rgba32float,write>;
@group(0) @binding(4) var waters:texture_storage_2d<rgba32float,write>;
@group(0) @binding(5) var above:texture_storage_2d<rgba32float,write>;
@group(0) @binding(6) var<storage,read> aboves:array<f32>;
@group(0) @binding(7) var crest:texture_2d<f32>;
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
  let down=at(cell.x,ROWS-1);
  // Metres along the sheet from its tip, for the froth on it, which so rides with the water.
  var fromTip=0.;
  for(var k=ROWS-1;k>cell.y;k--){fromTip+=distance(at(cell.x,k).at,at(cell.x,k-1).at);}
  // Its two sides meet at the tip, or an open edge would be drawn twice.
  // At the crest it is as thick as the lip's root in the outline, so that the sea's own stub stays inside.
  let form=textureLoad(crest,vec2i(cell.x,2),0); let root=textureLoad(crest,vec2i(cell.x,0),0);
  let over=(n.at.z-root.z)/max(.3,form.x);
  let thick=n.thick+.13*form.x*(1.-smoothstep(.1,.6,over));
  textureStore(places,cell,vec4f(n.at,min(thick,.17*fromTip)));
  textureStore(normals,cell,vec4f(normalize(turned),n.whole));
  let flies=down.state>0.;
  // Metres along the crest to where the sheet ends, three at most: the shaders thin it there to a point,
  // and none hangs between two waves.
  var end=select(0.,3.,one && flies);
  if(end>0.){
    let here=lipX(f32(cell.x));
    for(var k=1;f32(k)*lipDX(f32(cell.x))<3.;k++){
      for(var side=-1;side<=1;side+=2){
        let c=cell.x+side*k; let o=at(c,ROWS-1);
        if(c<0 || c>=COLUMNS || o.state<=0. || abs(o.wave-n.wave)>.5){end=min(end,abs(lipX(f32(c))-here));}
      }
    }
  }
  // Landed rows are not painted: a flag that jumps from row to row draws a comb. The sheet fades out at the face, where
  // the foam it made takes over.
  textureStore(waters,cell,vec4f(lipX(f32(cell.x)),fromTip,end,min(n.state,1.)));
  // Its height over the face it lands on, the seconds since it landed, below zero before, and how far it has taken over
  // from the sea, whose own top runs on under it to .1 H ahead of the crest.
  textureStore(above,cell,vec4f(aboves[cell.y*COLUMNS+cell.x],select(-1.,n.since,n.state==2.),smoothstep(-.15,.12,over),0.));
}`;

export function createLip(T,renderer,{common,sea,maps,landed,soft}) {
  const {device,layout,group,shader,compute}=renderer, {columns,rows}=maps, U=GPUBufferUsage;
  const {span,drop,flight,shut,lead,below}=maps.lipThrow, f=x=>x.toFixed(4);
  const head=common+`\nconst COLUMNS=${columns}; const ROWS=${rows}; const DX=${(2*maps.lipHalf/(columns-1)).toFixed(6)};
const HALF=${maps.lipHalf.toFixed(1)}; const WARP=${maps.lipWarp.toFixed(3)};
// Where a column lies along the crest, and the metres to the next: twice as close in the middle as on average, half as
// close at the ends (the crest pass in web/ocean.js).
fn lipX(column:f32)->f32{let v=2.*column/f32(COLUMNS-1)-1.; return HALF*v*(WARP+(1.-WARP)*v*v);}
fn lipDX(column:f32)->f32{let v=2.*column/f32(COLUMNS-1)-1.; return DX*(WARP+3.*(1.-WARP)*v*v);}
const SPAN=vec2f(${f(span[0])},${f(span[1])}); const DROP=vec2f(${f(drop[0])},${f(drop[1])}); const LEAD=vec2f(${f(lead[0])},${f(lead[1])}); const BELOW=vec2f(${f(below[0])},${f(below[1])}); const FLIGHT=vec2f(${f(flight[0])},${f(flight[1])}); const SHUT=${f(shut)};`;
  const nodes=[0,1].map(i=>device.createBuffer({label:'lip'+i,size:64*columns*rows,usage:U.STORAGE|U.COPY_DST})), buffer=(size,usage)=>device.createBuffer({size,usage});
  const tapered=buffer(4*columns,U.STORAGE), aboves=buffer(4*columns*rows,U.STORAGE);
  const most=48, slices=buffer(256*most,U.UNIFORM|U.COPY_DST), cuts=new Float32Array(64*most);
  const pictures=[0,1,2,3].map(()=>device.createTexture({size:[columns,rows],format:'rgba32float',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}));
  const moves=layout('uvrsltpsrs'), shows=layout('urffffrl'), tapers=layout('uls');
  const [taper,move,show]=[[TAPER,'taper',tapers],[SHEET,'fly',moves],[SHOW,'show',shows]].map(([code,entry,kinds])=>compute(shader(head+code),entry,kinds));
  let turn=0, moving=null, tapering=null, showing=null, of='';
  return {
    textures:pictures.map(gpu=>renderer.adopt(gpu)),head,
    nodes:()=>nodes[turn],
    clear(encoder) { for (const b of nodes) encoder.clearBuffer(b); },
    // Steps of at most 12 ms, however long the picture took. Their lengths go out before the pass begins.
    cut(dt) {
      const count=Math.min(most,Math.max(1,Math.ceil(dt/.012)));
      for (let i=0;i<count;i++) { cuts[64*i]=dt/count; cuts[64*i+1]=dt*(count-1-i)/count; }
      renderer.send(slices,cuts,256*count);
      return count;
    },
    advance(pass,count,shown) {
      const crest=renderer.picture(maps.lip.texture), waves=renderer.picture(maps.waves.texture), key=crest.id+','+waves.id;
      if (key!==of) {
        moving=[0,1].map(i=>group(moves,sea,{buffer:slices,size:8},nodes[i],nodes[1-i],crest.view,waves.view,soft,landed,tapered,aboves));
        tapering=group(tapers,sea,crest.view,tapered);
        showing=nodes.map(b=>group(shows,sea,b,...pictures.map(p=>p.createView()),aboves,crest.view));
        of=key;
      }
      pass.setPipeline(taper.gpu);
      pass.setBindGroup(0,tapering);
      pass.dispatchWorkgroups(Math.ceil(columns/64));
      pass.setPipeline(move.gpu);
      for (let i=0;i<count;i++) {
        pass.setBindGroup(0,moving[turn],[256*i]);
        pass.dispatchWorkgroups(Math.ceil(columns*rows/64));
        turn=1-turn;
      }
      if (!shown) return;
      pass.setPipeline(show.gpu);
      pass.setBindGroup(0,showing[turn]);
      pass.dispatchWorkgroups(Math.ceil(columns/8),Math.ceil(rows/8));
    }
  };
}
