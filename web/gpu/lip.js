// The breaking lip as a simulated sheet of water. The forecast wave of web/ocean.js says where a
// crest throws, when, how high it is and how fast it runs. What it throws is free from then on:
//
//   Every column of the crest lets go of water row by row, the tip first. Each node keeps the
//   speed it left with, falls, is held up or pressed down by the forecast wind, and pulls on its
//   neighbours. The sheet thins as it is drawn out, for its water stays the same. Where it gets
//   too thin it tears, and holes spread. Where it meets the wave below it bursts.
//
// The speed at the crest is set so that an even sheet without wind lands where the wave's plunge
// says (lipSpan() and lipDrop() in web/ocean.js): .70 of the height ahead for a moderate plunger, as Erinin et
// al. (2023) measured it, further out for a barrel, and near the foot of the face, .75 to .90 below, as in photos.
// The jet is not in free fall: the water behind it still pushes, so it falls at .8 g and gains .12 g forward
// (Erinin et al. 2023, table 2: .75 to .82 g and .10 to .13 g; the overturn run of lipThrow: .80 to .86 g).

// Place and state (0 still in the crest, 1 flying, 2 landed, 3 splashing up again), speed and how whole the sheet is,
// water per metre of crest, number of the wave, seconds in this state, thickness.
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
// Each node's height over the face it lands on, in heights of its wave: 9 where that does not matter (in the crest, and
// near it, where the sheet is the face's own top), 0 once landed, from 0 to -1 as it sinks. The shaders fade the sheet
// out just over the face, where the face's depth would cut it in a straight raster edge (the tube builder, 1 Jan 2027).
@group(0) @binding(9) var<storage,read_write> aboves:array<f32>;
const G=9.81; const PUSH=.12;
// A landed sheet holds as the tube's front wall for 1.45 of the throw's time, 2.4 sqrt(H/g) (the papers: the tube
// stays whole to about 2.4 sqrt(H/g) after touchdown), then sinks over SINK seconds, in which the shaders part its
// white billow by billow. Cut off in one step, 136 px of Amado's landed white went from L* 74 to 46 in .12 s (the seam
// auditor and the tube builder, 1 Jan 2027: one body of water, nothing vanishes).
const HOLD=1.45; const SINK=.6;
// When a row leaves after the tip, in units of the measured time to impact. Near the tip, where
// the sheet bends and tears most, the rows lie closer.
fn leaves(row:i32)->f32{
  let q=1.-f32(row)/f32(ROWS-1);
  return .75*q*(.5+.5*q);
}
// A wedge, thin where it left first: .056 of the height at the tip, .05 once stretched to the floor of the flight, and
// .10 at the root (21 photos: .04 to .12 at the tip, .07 to .20 at the root; the barrel critic, 1 Jan 2027: at least
// .04 H), the tip thicker on small waves, .09 under 1.2 m. At the root it is as thick as the cap of the sea's
// overturned face at the nose, .10 H.
fn depthOf(row:i32,H:f32)->f32{
  let small=1.-smoothstep(1.,1.6,H);
  return H*mix(mix(.056,.09,small),.10,smoothstep(0.,.8,leaves(row)/.75));
}
// Where the tip leaves, in H ahead of and below the crest, is LEAD (lipThrow.lead): the nose of the face the sea draws
// overturned. Every row leaves from the nose as it is at that moment, along the face's top from the crest to the
// nose, so the sheet goes on where the face ends.
// The throw of a wave that plunges with P, as shares of its height: as lipSpan(), lipDrop() and lipTime().
fn spanOf(P:f32)->f32{return SPAN.x+SPAN.y*P;}
fn dropOf(P:f32)->f32{return DROP.x+DROP.y*P;}
fn timeOf(P:f32)->f32{return (UP+sqrt(UP*UP+2.*FALL*dropOf(P)))/FALL;}
// The receiving face at the throw's age t, as cavity() in web/ocean.js.
fn cavity(s:f32,P:f32,t:f32)->f32{
  let u=clamp(s/.85,0.,1.); let m=1.6+(.4+1.2*P)*smoothstep(.2,.6,t)*smoothstep(.3,.6,P);
  let wall=pow(max(1.-pow(max(1.-clamp(s/.9,0.,1.),0.),m),0.),1./m);
  return mix(u*(.5+u*(2.-1.5*u)),wall,min(1.,2.*P));
}
fn at(column:i32,row:i32)->Node{return old[row*COLUMNS+column];}
// Along the crest the wave arrives uneven, but in no regular ribs: real crest lines wander by sigma .023 to .036 H
// over 1.2 H (three photos, the barrel critic, 1 Jan 2027). Three octaves of smooth noise at periods from 1.2 H
// down to .23 H, at ratios that never repeat, each faded out where it would be finer than three columns (finer,
// one column stood out from the next as a comb of strips; widened to three columns it drew regular bands every
// 0.8 to 1.1 m, the tube builder on barrel-r9). Unit sigma where all three show, less where the columns lie far
// apart. s picks the draw: a new one for each wave and for each use.
fn wander(x:f32,s:f32,H:f32,dx:f32)->f32{
  let p=vec3f(1.2,.52,.23)*max(H,.6)+vec3f(.3,.15,.08);
  let on=vec3f(1.,.6,.35)*smoothstep(vec3f(3.),vec3f(4.5),p/max(dx,.001));
  let n=vec3f(lattice(vec2f(x/p.x+5.,s)),lattice(vec2f(x/p.y+61.,s+2.3)),lattice(vec2f(x/p.z+19.,s-4.1)))-.5;
  return dot(on,n)/(.22*1.2176);
}
// A pattern with one period, faded out where it would be finer than three columns.
fn fine(period:f32,dx:f32)->f32{return smoothstep(3.,4.5,period/max(dx,.001));}
// The sheet is a little thicker and thinner along the crest, so the light through it is uneven (critics, 31 Dec 2026:
// a flat fill reads as glass): .88 to 1.12, from the same kind of field.
fn streaks(x:f32,w:f32,H:f32,column:f32)->f32{return 1.+.12*clamp(wander(x,w*.37+41.,.5*H,lipDX(column)),-1.,1.);}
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
  // The nose, by the crest's own weight, as the sea draws it: grown out to LEAD by the time the tip leaves, then drawn
  // back along the top toward the crest as the rows after it leave. The taper and the short-section rule make the jet
  // that flies from it smaller, never the place it leaves from.
  let w=clamp(edge.w,0.,1.); let sw=sqrt(max(w,.01)); let Hw=form.x*w;
  let lateNow=clamp((t-1.+.74*sw)/(.75*sw),0.,1.);
  let nose=root+Hw*vec3f(0.,-LEAD.y,LEAD.x)*(1.-lateNow);
  var n=old[i];
  // A landed sheet that sinks goes on till it is down (below), even when the crest's throw or age ends first: then it
  // waits there, gone, till they do (ended earlier, a row the throw still wanted would leave the nose again). Only
  // another wave takes its place at once.
  let down=n.state==2. && abs(n.wave-form.y)<.5;
  let ended=(throws<.05 || t<.1 || t>select(2.4,2.75,n.state>=2.)) && (!down || n.since>HOLD*T+n.least);
  if(ended || (n.state>0. && abs(n.wave-form.y)>.5)){
    nodes[i]=Node(root,0.,pace,1.,0.,form.y,0.,0.,0.);
    return;
  }
  // A weaker throw is a smaller one. The tip leaves at .26 and lands near 1.
  let H=form.x*throws; let V=sqrt(G*H);
  // It leaves the nose along the face's top, C1 with it (the barrel critic, 1 Jan 2027: one surface per column), and
  // flies under the jet's own pull, FALL of g down and PUSH of g forward, to the landing point of this plunge:
  // spanOf() ahead of the crest and dropOf() below it. Along a fixed direction that sets both the speed and the time,
  // 1.25 to 1.28 sqrt(H/g) (Erinin et al. 2023: 1.49 to 1.63 from vertical, less the .31 to .46 the nose grows).
  let lean=LEAD.y/LEAD.x; let reach=spanOf(P)-LEAD.x;
  let flight=sqrt(max(.25,(dropOf(P)-LEAD.y-lean*reach)/(.5*FALL-.5*lean*PUSH)));
  let forth=(reach-.5*PUSH*flight*flight)/flight; let launch=vec2f(forth,-lean*forth);
  let jet=vec3f(0.,-FALL*G,PUSH*G);
  if(n.state<.5){
    let leaving=1.-.74*sw+sw*leaves(row);
    // The last row never leaves: after the others it ties the sheet to the crest. Until they leave, the rows wait at
    // the nose, all in one place, so the sheet draws nothing the face already does.
    if(row==0 || t<leaving){
      nodes[i]=Node(nose,0.,pace,1.,0.,form.y,0.,depthOf(0,Hw),0.);
      return;
    }
    let ago=(t-leaving)*T; let late=leaves(row)/.75;
    // The wave arrives uneven along the crest (wander()): the launch speed varies by sigma 7.5% in calm air and 9.2% in
    // wind, so a plunger's landing wanders by .023 to .036 H (.31 to .39 H per unit of it), as real crest lines do.
    let wave=form.y*17.3; let x=root.x; let dx=lipDX(f32(column));
    let rough=mix(.075,.092,smoothstep(2.,11.,length(sea.wind.xy)));
    let ribs=wander(x,wave+1.6*late,H,dx);
    // Its leading rim leaves in fingers some .45 m apart, as capillary waves on a stretched rim grow (Longuet-Higgins
    // 1995), only where the columns lie close enough to draw them.
    let finger=(lattice(vec2f(x/.45+13.,wave*1.3))-.5)*fine(.45,dx);
    // Every row leaves the nose along the face's top as the nose is then. Rows that leave later leave nearer the
    // crest, so the sheet is the path of the water itself: along the top from the crest, then curving down to the
    // tip, a roof over the tube and no plank from the crest to the landing (the wave check, 31 Dec 2026: .19 H^2 under
    // a plank at 58 degrees).
    let ahead=launch.x*(1.+rough*ribs*(1.-.55*late))*(1.+.16*finger*(1.-smoothstep(0.,.12,late)));
    let up=-lean*ahead+.08*rough*wander(x,wave-2.1*late+7.7,H,dx);
    let aside=.12*rough*wander(x,wave+2.*late+13.,H,dx);
    n.speed=pace+V*vec3f(aside,up,ahead);
    // As thick as the crest's own water (Hw, as the face's cap), whatever the taper and the short-section rule leave
    // of the throw, and never thinner in flight than .9 of that: fixed here, so that a section growing or shrinking
    // beside it while it flies changes nothing (Zavial, 1 Jan 2027 15:00: the tip went .034, .052, .039 H in one flight).
    n.thick=depthOf(row,Hw)*streaks(x,wave,Hw,f32(column)); n.least=.9*n.thick;
    let next=select(row-1,row+1,row<ROWS-1);
    n.water=n.thick*V*length(vec2f(ahead,up))*abs(leaves(next)-leaves(row))*sw*T;
    // A hand's breadth of water does not hold together as a sheet, it leaves as spray.
    n.whole=smoothstep(.08,.5,H); n.wave=form.y; n.state=1.; n.since=ago;
    // It left between two steps, or long before the first one.
    n.at=root+Hw*vec3f(0.,-LEAD.y,LEAD.x)*(1.-late)-pace*ago+n.speed*ago+.5*jet*ago*ago;
    n.speed+=jet*ago;
    nodes[i]=n;
    return;
  }
  n.since+=dt;
  if(n.state==2.){
    // It has joined the wave. For a moment it still feeds the burst. While the tube stays open (SHUT of the throw's
    // time) the landed sheet holds as its front wall; where it came down it breaks up into white at once, from the
    // landing line up, unevenly along the crest; then it sinks and is gone, over the seconds its least now keeps (it
    // no longer thins): SINK for the jet, less for what splashed up and came down again. Torn in half of that, thin
    // and down by the end.
    let sinking=n.since>HOLD*T; let under=clamp((n.since-HOLD*T)/max(n.least,.05),0.,1.);
    n.whole=max(0.,n.whole-dt*(1.+1.5*lattice(vec2f(root.x/max(1.11,3.*lipDX(f32(column))),n.wave*7.))));
    n.at+=vec3f(0.,select(0.,-.9*dt,sinking),pace.z*dt);
    if(sinking){n.thick*=exp(-dt/(.25*n.least)); n.whole*=exp(-dt/(.17*n.least));}
    aboves[i]=select(0.,-under,sinking);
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
  // The same water over a larger area is a thinner sheet. Where it is pushed together it gathers
  // to a rim at the most.
  // A jet fed from behind stays thick: drawn out freely, its tip thinned to .006 H in the wave lab, against .05 H
  // measured (the physicist, 31 Dec 2026; the barrel critic, 1 Jan 2027: .0045 to .0125 H). It thins to .9 of the
  // wedge it left as at most, so its tip stays .045 H.
  let least=max(.0015,n.least);
  if(size>1e-5){n.thick+=(1.-exp(-30.*dt))*(clamp(n.water*lost*abs(across.x)/size,least,1.56*least)-n.thick);}
  let normal=select(vec3f(0.,1.,0.),turned/max(1e-6,size),size>1e-5);
  // What is left of its speed without the fall: that is what neighbours share. The jet falls under its own pull,
  // what splashes up again under g.
  let fall=select(vec3f(0.,G,0.),-jet,n.state==1.); let own=n.speed+fall*(n.since-dt);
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
  // Wind on the sheet: pressure along its normal, on both sides. Solved in one go, or thin water
  // would overshoot the speed of the wind.
  let wind=.75*vec3f(sea.wind.x,0.,sea.wind.y);
  let through=dot(n.speed-wind,normal);
  let drag=.5*1.2*.00122/max(.02,n.thick);
  n.speed-=normal*(through-through/(1.+drag*abs(through)*dt));
  // A sheet centimetres thick stays whole in flight: a hole opens at the Taylor-Culick speed sqrt(2 sigma/rho h),
  // 7 cm/s at 3 cm, and grows a few centimetres before the sheet lands. Only water under about 5 mm breaks
  // up, the leading rim frays into fingers some .4 m apart (Longuet-Higgins 1995), and an offshore wind
  // tears ligaments off its top (feathering). The rest is clear water until it lands.
  let grain=lattice(vec2f(root.x/max(.435,3.*lipDX(f32(column))),f32(row)*.33+n.wave*5.));
  let thin=1.-smoothstep(.002,.005,n.thick);
  let rim=smoothstep(.88,1.,f32(row)/f32(ROWS-1));
  let feather=smoothstep(1.,6.,-sea.wind.y)*smoothstep(.5,1.,f32(row)/f32(ROWS-1));
  let torn=max(max(1.-l.whole,1.-r.whole),max(1.-front.whole,select(0.,1.-back.whole,back.state==n.state)));
  // What splashes up again is torn water and air from the start, and comes apart on the way.
  let splashing=select(0.,1.,n.state==3.);
  n.whole=max(0.,n.whole-dt*(5.5*thin*(.25+1.5*grain)+2.6*torn*torn*thin+rim*(.3+2.4*grain)+feather*(.2+1.6*grain)
    +splashing*(1.2+2.4*grain)));
  n.at+=n.speed*dt-.5*fall*dt*dt;
  // A thick sheet does not fold sharply.
  if(any(l.at!=was.at) && any(r.at!=was.at)){
    n.at+=vec3f(0.,.5,.5)*(1.-exp(-7.*dt))*(.5*(l.at+r.at)-was.at);
  }
  n.speed-=fall*dt;
  // The face below, hollow under the lip.
  let place=uvOf(n.at.xz+vec2f(0.,pace.z*slice.lag)); let below=(n.at.z-root.z)/(spanOf(P)*H);
  let ground=select(root.y-dropOf(P)*H*cavity(below,P,t),textureSampleLevel(waves,soft,place,0.).x,below>.5);
  if(below>.12){aboves[i]=(n.at.y-ground)/max(.3,H);}
  if(n.at.y<ground && n.speed.y<0. && below>.12){
    // White water begins where the sheet comes down: on the cell it lands in and, at half, the eight around it. The
    // jet's own landing gives 2.5 times what its mass alone would, for it drives air into the water it lands on (what
    // splashed up and comes down again gives its mass alone). Over two cells at its mass alone, most of the field
    // under Amado's landed lobes got none: fresh white .51 to .78 and a p90 of .86, the gaps between the columns'
    // landings (the foam builder, 1 Jan 2027).
    let cells=vec2i(sea.size.xy); let cell=vec2i(place*sea.size.xy);
    if(all(cell>=vec2i(1)) && all(cell<cells-1)){
      let blow=min(1.,.09*n.water*dx*length(n.speed-pace)*sea.size.x*sea.size.y/(sea.frame.z*sea.frame.w))*select(1.,2.5,n.state==1.);
      for(var k=0;k<9;k++){
        let o=vec2i(k%3-1,k/3-1);
        atomicAdd(&landed[(cell.y+o.y)*cells.x+cell.x+o.x],u32(1024.*blow*select(.5,1.,k==4)));
      }
    }
    // The jet drives the water it lands on up again, as a sheet from the landing line, nearly upright, for the jet
    // came down nearly upright (Brucker et al. 2010). Torn water and air from the start, it rises to about .6 H over
    // still water (the papers session, 31 Dec 2026: the wave lab had .78 to .83), highest 1.0 to 1.25 sqrt(H/g) later (Erinin et al. 2023: the splash is the highest
    // point of the wave 1.7 sqrt(H/g) after the impact; judged footage 1.0), and its front runs ahead at 1.25 to 1.37
    // times the crest's speed (Erinin et al. 2023, table 3). Its own front part does, where the jet came down hard.
    // What comes down from the splash joins the wave.
    let reach=f32(row)/f32(ROWS-1);
    let rise=(dropOf(P)-.2)*H*mix(.8,1.05,grain)*smoothstep(.3,.6,P)*smoothstep(.3,.7,reach)*smoothstep(.8,1.4,H);
    if(n.state==1. && rise>.1){
      n.state=3.; n.since=0.; n.at.y=ground; aboves[i]=0.;
      n.speed=vec3f(.3*n.speed.x,sqrt(2.*G*rise),pace.z*(1.25+.12*grain));
      n.whole=min(n.whole,.3);
    } else {
      // What splashed up and comes down again goes into the wave in .2 s; the jet holds as the tube's front wall.
      n.least=select(SINK,.2,n.state==3.); n.since=select(0.,HOLD*T,n.state==3.);
      n.state=2.; n.at.y=ground; aboves[i]=0.;
    }
  }
  nodes[i]=n;
}`;

// A section's throw dies away toward its ends over two of its heights along the crest (Hutt et al. 2001, Erinin et
// al. 2023: 2 to 2.7 H), never cut off where the crest beside it does not throw (critics, 31 Dec 2026: panes with
// vertical ends). A short section throws less as a whole: its width, the throw summed along it over its strongest,
// from a crumble at 1 H to full from 3 H (lead, 1 Jan 2027: two small panes at Tonel), so a narrow peak pitches a
// small lip. Its width counts the columns that throw before or after this one too (a negative weight, jetSection()),
// and it is looked for 3 H to each side, beyond which a section counts as long. Once a picture for each column.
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
// The finished sheet for the shaders of the scene: place and thickness, normal and how whole it
// is, and the water itself, by its place along the crest and its way from the tip in metres.
const SHOW=NODE+`
@group(0) @binding(1) var<storage,read> nodes:array<Node>;
@group(0) @binding(2) var places:texture_storage_2d<rgba32float,write>;
@group(0) @binding(3) var normals:texture_storage_2d<rgba32float,write>;
@group(0) @binding(4) var waters:texture_storage_2d<rgba32float,write>;
@group(0) @binding(5) var above:texture_storage_2d<rgba32float,write>;
@group(0) @binding(6) var<storage,read> aboves:array<f32>;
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
  let reach=f32(cell.y)/f32(ROWS-1);
  // Once its tip is down, the curtain turns white from the landing line up, row by row, unevenly along the crest: never
  // all at once (critics, 31 Dec 2026: real curtains whiten upward from the landing over .5 to 1 s, and hold as a wall
  // till the tube closes). First only near the landing, the lower .4 of the sheet in .3 s; the curtain above stays a
  // clear sheet while the tube stands (the lead and the reference photos, 1 Jan 2027: whitened to the crest in .75 s,
  // it hung as a flat white slab and bag over the tube, cinema critic 2, 1b). From .6 s on the white climbs on and
  // reaches the crest a second after the landing, so the sheet still ends white and breaks up as before.
  let down=at(cell.x,ROWS-1);
  let rise=select(-1.,down.since/.75,down.state>=2.);
  let jitter=.24*(lattice(vec2f(lipX(f32(cell.x))/max(1.43,3.*lipDX(f32(cell.x))),n.wave*3.1))-.5);
  let climb=min(rise,.4)+1.5*max(0.,rise-.8)+jitter;
  let aerated=1.-smoothstep(climb-.18,climb,1.-reach);
  // The tip is a round bead, a little thinner, never under .042 H (the barrel critic's pass test: .04 H). From its
  // first moment the sheet is as thick as the cap of the face it leaves (the sea's overturned face), so it need not
  // swell out of the crest.
  let thick=n.thick*(1.-.05*smoothstep(.9,1.,reach));
  textureStore(places,cell,vec4f(n.at,thick));
  // Its end at the crest turns white only as the white climbs to it from the landing line (aerated): a tear grows
  // from white next to it. Torn at the crest end as soon as the last row left, a whole section of it went from clear
  // to white in one step (Amado, e3a, -1.76 to -1.64 s: 119 of its cells, 60 with no white beside them; the seam
  // auditor's T4).
  let whole=n.whole*(1.-aerated);
  textureStore(normals,cell,vec4f(normalize(turned),whole));
  let flies=down.state>0.;
  // Metres along the crest to where the sheet ends, two at most: the shaders fade its last half metre, so no
  // section ends in a cut (critics, 31 Dec 2026), and none hangs between two waves.
  var end=select(0.,2.,one && flies);
  if(end>0.){
    let here=lipX(f32(cell.x));
    for(var k=1;k<=6;k++){
      for(var side=-1;side<=1;side+=2){
        let c=cell.x+side*k; let o=at(c,ROWS-1);
        if(c<0 || c>=COLUMNS || o.state<=0. || abs(o.wave-n.wave)>.5){end=min(end,abs(lipX(f32(c))-here));}
      }
    }
  }
  // Metres along the sheet from its tip, for the froth on it. The row stretched the froth as the sheet
  // was drawn out, the distance from the crest let the water run through it: from the tip the froth
  // rides with the water, and grows only as much as the water is drawn out.
  var fromTip=0.;
  for(var k=ROWS-1;k>cell.y;k--){fromTip+=distance(at(cell.x,k).at,at(cell.x,k-1).at);}
  // Where the white has climbed, the shaders draw it as landed water: white froth, never a hole.
  textureStore(waters,cell,vec4f(lipX(f32(cell.x)),fromTip,end,max(n.state,2.*aerated)));
  // Its height over the face it lands on (in heights of its wave), for the shaders' fade into it.
  // And the seconds since this row began to turn white (from the landing line up, as above) or since its node landed,
  // whichever came first; below zero before. The shaders break the whitened curtain up with it into froth and spray,
  // as a landing lip goes into its splash (the lead, 1 Jan 2027: at Zavial it stood as a smooth grey dome).
  let level=1.-reach-jitter; let passed=select(.8+(level-.4)/1.5,level,level<=.4);
  let whitened=.75*(rise-passed);
  let age=max(whitened,select(-1.,n.since,n.state==2.));
  textureStore(above,cell,vec4f(aboves[cell.y*COLUMNS+cell.x],age,0.,0.));
}`;

export function createLip(T,renderer,{common,sea,maps,landed,soft}) {
  const {device}=renderer, queue=device.queue, {columns,rows}=maps, U=GPUBufferUsage;
  const {span,drop,up,fall,shut,lead}=maps.lipThrow, f=x=>x.toFixed(4);
  const head=common+`\nconst COLUMNS=${columns}; const ROWS=${rows}; const DX=${(2*maps.lipHalf/(columns-1)).toFixed(6)};
const HALF=${maps.lipHalf.toFixed(1)}; const WARP=${maps.lipWarp.toFixed(3)};
// Where a column lies along the crest, and the metres to the next. The columns lie twice as close in the middle,
// where the picture looks, as on average, and half as close at the ends (the crest pass in web/ocean.js).
fn lipX(column:f32)->f32{let v=2.*column/f32(COLUMNS-1)-1.; return HALF*v*(WARP+(1.-WARP)*v*v);}
fn lipDX(column:f32)->f32{let v=2.*column/f32(COLUMNS-1)-1.; return DX*(WARP+3.*(1.-WARP)*v*v);}
const SPAN=vec2f(${f(span[0])},${f(span[1])}); const DROP=vec2f(${f(drop[0])},${f(drop[1])}); const LEAD=vec2f(${f(lead[0])},${f(lead[1])}); const UP=${f(up)}; const FALL=${f(fall)}; const SHUT=${f(shut)};`;
  const nodes=[0,1].map(i=>device.createBuffer({label:'lip'+i,size:64*columns*rows,usage:U.STORAGE|U.COPY_DST}));
  const most=48, slices=device.createBuffer({size:256*most,usage:U.UNIFORM|U.COPY_DST});
  const pictures=[0,1,2,3].map(()=>device.createTexture({size:[columns,rows],format:'rgba32float',usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING}));
  const textures=pictures.map(gpu=>{ const t=new T.Texture(); t.isSimulated=true; renderer.adopt(t,gpu); return t; });
  const kinds={u:{buffer:{type:'uniform'}},v:{buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:8}},r:{buffer:{type:'read-only-storage'}},s:{buffer:{type:'storage'}},t:{texture:{}},l:{texture:{sampleType:'unfilterable-float'}},p:{sampler:{}},w:{storageTexture:{format:'rgba32float'}}};
  const layout=types=>device.createBindGroupLayout({entries:[...types].map((k,binding)=>({binding,visibility:GPUShaderStage.COMPUTE,...kinds[k]}))});
  const group=(l,...resources)=>device.createBindGroup({layout:l,entries:resources.map((resource,binding)=>({binding,resource}))});
  // Made in the background; the first picture waits for them (renderer.compute).
  const compute=(code,entryPoint,l)=>renderer.compute({layout:device.createPipelineLayout({bindGroupLayouts:[l]}),compute:{module:device.createShaderModule({code:head+code}),entryPoint}});
  const moves=layout('uvrsltpsrs'), shows=layout('urwwwwr'), tapers=layout('uls');
  const move=compute(SHEET,'fly',moves), show=compute(SHOW,'show',shows), taper=compute(TAPER,'taper',tapers);
  const tapered=device.createBuffer({label:'lip taper',size:4*columns,usage:U.STORAGE}), aboves=device.createBuffer({label:'lip above',size:4*columns*rows,usage:U.STORAGE});
  const showing=nodes.map(buffer=>group(shows,{buffer:sea},{buffer},...pictures.map(p=>p.createView()),{buffer:aboves}));
  let turn=0, moving=null, tapering=null, of='';
  return {
    textures,head,
    nodes:()=>nodes[turn],
    clear(encoder) { for (const b of nodes) encoder.clearBuffer(b); },
    // Steps of at most 12 ms, however long the picture took.
    advance(pass,dt) {
      const crest=renderer.picture(maps.lip.texture), waves=renderer.picture(maps.waves.texture), key=crest.id+','+waves.id;
      if (key!==of) {
        moving=[0,1].map(i=>group(moves,{buffer:sea},{buffer:slices,size:8},{buffer:nodes[i]},{buffer:nodes[1-i]},crest.view,waves.view,soft,{buffer:landed},{buffer:tapered},{buffer:aboves}));
        tapering=group(tapers,{buffer:sea},crest.view,{buffer:tapered});
        of=key;
      }
      const count=Math.min(most,Math.max(1,Math.ceil(dt/.012))), all=new Float32Array(64*count);
      for (let i=0;i<count;i++) all.set([dt/count,dt*(count-1-i)/count],64*i);
      queue.writeBuffer(slices,0,all);
      pass.setPipeline(taper.gpu);
      pass.setBindGroup(0,tapering);
      pass.dispatchWorkgroups(Math.ceil(columns/64));
      pass.setPipeline(move.gpu);
      for (let i=0;i<count;i++) {
        pass.setBindGroup(0,moving[turn],[256*i]);
        pass.dispatchWorkgroups(Math.ceil(columns*rows/64));
        turn=1-turn;
      }
      pass.setPipeline(show.gpu);
      pass.setBindGroup(0,showing[turn]);
      pass.dispatchWorkgroups(Math.ceil(columns/8),Math.ceil(rows/8));
    }
  };
}
