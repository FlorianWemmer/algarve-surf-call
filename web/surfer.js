// Who surfs, how a wave is ridden and how a body moves. Everything here is a pure function of numbers: the same
// clock gives the same picture, forwards, backwards or after a jump. ocean.js reads the sea and draws the result.

// ---------- people ----------
// Boards in metres: length and width against the drawn hull, where the ankles stand from the middle, and the hull.
const boardKinds={
  short:{hull:'short',long:.97,wide:1,back:-.60,front:.05,deck:.045},
  mid:{hull:'short',long:1.17,wide:1.08,back:-.56,front:.12,deck:.046},
  long:{hull:'round',long:1.15,wide:.98,back:-.50,front:.20,deck:.044},
  soft:{hull:'round',long:1,wide:1,back:-.46,front:.20,deck:.050}};
// Skill runs from 0, the first week, to 1. A small day brings more people who learn, a big one keeps them ashore.
// About four in ten are women and one in three stands with the right foot in front.
function surferOf(n,face,learner=false) {
  const h=j=>hashed(7.31*n+j), ease=(v,a,b)=>{ const u=Math.min(1,Math.max(0,(v-a)/(b-a))); return u*u*(3-2*u); };
  // Spread evenly, so that a handful of people is as mixed as a crowd.
  const even=step=>(.5+step*n)%1;
  const big=ease(face,.9,2.1), r=even(.75487766), female=even(.56984029)<(learner ? .5 : .42), pick=h(.57);
  const skill=learner ? .04+.18*r : r<.26*(1-big) ? .26+.12*h(.71) : r<.62-.30*big ? .45+.2*h(.71) : .74+.26*h(.71);
  const kind=skill<.4 ? (pick<.75 ? 'soft' : 'mid') : skill<.7 ? (pick<.45 ? 'mid' : pick<.80-.3*big ? 'long' : 'short') : pick<.14*(1-big) ? 'long' : pick<.24 ? 'mid' : 'short';
  return {n,skill,female,goofy:h(.41)<.35,kind,size:female ? .915+.055*h(.83) : .965+.075*h(.83),build:2*h(.97)-1,
    // Loose, in a tail, in a plait or in a knot. Three in twenty of the men wear it long too.
    hair:female ? ['tail','tail','plait','knot','loose'][Math.floor(5*h(.63))] : h(.63)<.15 ? (h(.77)<.5 ? 'knot' : 'loose') : null,
    tone:Math.floor(6*h(.37)),suit:Math.floor(8*h(.47)),paint:Math.floor(8*h(.53)),seed:6.283*h(.07)};
}

// ---------- the line on a wave ----------
const softly=(v,a,b)=>{ const u=Math.min(1,Math.max(0,(v-a)/(b-a))); return u*u*(3-2*u); };
// When the crest turns white at each place along the beach, in seconds from its arrival in the middle. The white
// water starts at a peak and runs along the crest from there, and a surfer rides just ahead of it.
// `white(x,t)` is the foam on the crest, 0 to 1. Without foam by the end the place stays open: Infinity.
const lineStep=5, lineFrom=-5, lineTo=11;
function foamFront(white) {
  const kept=new Map(), solve=i=>{
    let a=lineFrom, b=null;
    if (white(i*lineStep,a)>=.5) return a;
    for (let t=a+1;t<=lineTo;t++) { if (white(i*lineStep,t)>=.5) { b=t; break; } a=t; }
    if (b===null) return Infinity;
    for (let j=0;j<4;j++) { const m=.5*(a+b); if (white(i*lineStep,m)>=.5) b=m; else a=m; }
    return b;
  };
  const at=i=>{ if (!kept.has(i)) kept.set(i,solve(i)); return kept.get(i); };
  // Between the places the front moves evenly.
  return {at,time(x) {
    const f=x/lineStep, i=Math.floor(f), u=f-i, a=at(i), b=at(i+1);
    return Number.isFinite(a+b) ? a+(b-a)*u : u<.5 ? a : b;
  }};
}
// Where a wave can be caught: next to a place that breaks before its neighbours, on the side where the foam comes
// late enough to stay ahead of it. `ways` are the sides on which this peak is ridden, `fast` the speed along the
// beach that is still possible. The longest open face first.
function takeoffs(front,{centre=0,reach=45,ways=[1,-1],fast=7}) {
  const found=[], from=Math.ceil((centre-reach)/lineStep), to=Math.floor((centre+reach)/lineStep), quick=lineStep/fast;
  for (let i=from;i<=to;i++) {
    const t=front.at(i);
    if (!Number.isFinite(t) || t<=lineFrom) continue;
    for (const way of ways) {
      // The first steps of the front away from its peak, not a spot in the middle of a longer shoulder.
      if (front.at(i-way)<t-.05) continue;
      let open=0, x=i, slack=0;
      for (let j=1;j<=24;j++) {
        const step=front.at(i+way*j)-front.at(i+way*(j-1));
        if (!Number.isFinite(step)) { if (step>0) open+=2; break; }
        // A quick section can be made with the lead that was won before it.
        slack=Math.min(1.4,slack+step-quick);
        if (slack<-.9) break;
        open+=step;
        x+=way;
      }
      if (open>.5) found.push({x:i*lineStep+2.5*way,way,time:t,open});
    }
  }
  return found.sort((a,b)=>b.open-a.open);
}
// How fast somebody gets along a face of this height, metres per second along the beach. With the way of the wave
// itself a good surfer comes to 7.6 on a face of 1.5 m and an average one to 6.2: recreational surfers peak at 6.1
// and the best of a competition at 9.3 (GPS, Barlow 2013).
const lineSpeed=(height,skill)=>(.70+.95*skill)*Math.sqrt(9.81*Math.max(.3,height));
// One ride from the last strokes to the end, in steps of rideStep. Time 0 is the start of the pop-up, `start` the same
// moment on the clock of the wave. `x` runs along the beach, `lead` is how far the board is ahead of the crest and
// `lift` where that is on the face: 0 at the foot, 1 at the lip. `crest(x,t)` gives the depth line and the height.
const rideStep=.05, popTime=skill=>1.9-1.15*softly(skill,.05,.85);
function rideLine(front,crest,{x:peak,way,time,open},who,{speed,room=()=>true,steep=1}) {
  const {skill,seed}=who, pop=popTime(skill), out=[];
  // On the feet, or nearly, when the foam reaches the place of the takeoff.
  const start=time-(.35+.45*skill)*Math.min(1,.4+open/3), at0=crest(peak,start), most=Math.min(4.8,Math.max(1.5,1.75*at0.height))*steep;
  const luck=j=>hashed(3.7*who.n+1.31*Math.round(peak)+.17*Math.round(10*time)+j);
  // Everybody falls now and then: at the takeoff, or at a turn.
  const slip=luck(.3)<.30*(1-skill)**1.5+.03 ? (luck(.5)<.45 ? pop*(.75+.5*luck(.6)) : pop+1+4*luck(.7)) : Infinity;
  const beat=(2.7+.55*Math.min(2,at0.height)+.5*luck(.9))*(1.25-.25*skill), swing=softly(skill,.2,.85);
  let x=peak, vx=way*(.5+.9*skill), end='kick', t=0, lift=.86, lost=0;
  const push=(more={})=>out.push({x,lift,lead:most*(1-lift)+.25,...more});
  push();
  for (;t<26;t+=rideStep) {
    const now=start+t, {height}=crest(x,now), top=lineSpeed(height,skill);
    // Aim for the place that breaks a moment from now: the pocket. Better surfers stay closer to it.
    const later=.55+.5*(1-skill)+.12*Math.sin(.9*t+seed);
    let goal=x;
    for (let j=0;j<=14;j++) { goal=x+way*(j-3); if (front.time(goal)>now+later) break; }
    const ahead=Math.max(-3,Math.min(9,way*(goal-x)));
    // Turns: down the face, a long arc at the foot, up to the lip and round again. x swings along with them.
    const phase=2*Math.PI*(t-pop-.75)/beat, settled=softly(t,pop+.1,pop+1.1), riding=settled*(1-.45*(1-swing));
    const wave=Math.cos(phase)+.18*Math.sin(2*phase+seed);
    const want=way*Math.max(-.32*top*swing,Math.min(top,1.25*ahead+(.36+.30*skill)*top))*(1+.22*swing*settled*Math.cos(phase-.5));
    const fresh=softly(t,.35*pop,pop+.5), grip=(3.2+3.4*skill)*rideStep*fresh;
    vx+=Math.max(-grip,Math.min(grip,want-vx));
    x+=vx*rideStep;
    // The drop, and then around the middle of the face.
    const drop=.86-.74*softly(t,.25*pop,pop+.75)*(1-.25*(1-skill)), line=.42+.05*skill-.40*swing*wave-.10*(1-swing)*Math.sin(.8*t+seed);
    lift=drop+(line-drop)*riding;
    push();
    const foam=front.time(x);
    // Overtaken: a moment in the foam is part of it, longer is the end.
    lost=foam<now-.12 ? lost+rideStep : 0;
    if (t>=slip) { end='fall'; break; }
    if (lost>.25+.5*skill && t>.5*pop) { end=luck(.2)<.75-.75*skill ? 'fall' : skill>.62 && luck(.4)<.7 ? 'kick' : 'straight'; break; }
    if (height<.34+.12*skill || !room(x,now) || t>7+9*skill+4*luck(.8)) { end=skill>.4 ? 'kick' : 'straight'; break; }
  }
  if (t<pop+.3 && end==='kick') end='straight';
  return {start,way,pop,end,time:t,most,points:out,height:at0.height,speed};
}
// Any moment of it, with the speeds, from the steps on both sides (Catmull and Rom).
function lineAt({points},t) {
  const f=Math.max(0,t/rideStep), n=points.length-1, i=Math.min(n-1,Math.floor(f)), u=Math.min(1,f-i);
  const [a,b,c,d]=[Math.max(0,i-1),i,Math.min(n,i+1),Math.min(n,i+2)].map(j=>points[j]), out={};
  for (const k of ['x','lift','lead']) {
    out[k]=b[k]+.5*u*(c[k]-a[k]+u*(2*a[k]-5*b[k]+4*c[k]-d[k]+u*(3*(b[k]-c[k])+d[k]-a[k])));
    out['d'+k]=.5*(c[k]-a[k]+u*(2*(2*a[k]-5*b[k]+4*c[k]-d[k])+3*u*(3*(b[k]-c[k])+d[k]-a[k])))/rideStep;
  }
  return out;
}

// ---------- the skeleton ----------
// Metres in the frame of the board: x to the left of whoever looks at the nose, y up, z to the nose. Side -1 is the
// right hand and foot, +1 the left. Lengths for 1.75 m: hip to collar, thigh, shin, upper arm, forearm to the wrist.
const body={spine:.55,thigh:.425,shin:.42,upper:.295,fore:.265,shoulder:.163,socket:.088};
const vec=(x,y,z)=>({x,y,z}), plus=(a,b,s=1)=>vec(a.x+s*b.x,a.y+s*b.y,a.z+s*b.z), scaled=(a,s)=>vec(s*a.x,s*a.y,s*a.z);
const inner3=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z, size3=a=>Math.sqrt(inner3(a,a)), unit3=a=>scaled(a,1/(size3(a)||1));
const cross3=(a,b)=>vec(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x), mix3=(a,b,t)=>vec(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);
const around3=(v,axis,a)=>{ const c=Math.cos(a), s=Math.sin(a); return plus(plus(scaled(v,c),cross3(axis,v),s),axis,inner3(axis,v)*(1-c)); };
// A pose names only what a surfer controls: hip, collar, how far the back bends, which way hip and chest face, the
// look, hands and feet and where elbows and knees point. bodyOf() finds the joints between.
// `arch`: how far the middle of the back lies in front of the line from hip to collar, negative when it is round.
// `pelvis` and `chest`: the way the left side points, 0 to the left rail, a quarter turn to the nose. `turn` rolls
// the chest about the spine. A toe is [turn, tilt], a palm [flat on the deck, pull against the water].
const pose=(hip,collar,more)=>({hip,collar,arch:0,pelvis:0,chest:0,turn:0,gaze:[0,0],...more});
const mixed=(a,b,t)=>typeof a==='number' ? a+(b-a)*t : Array.isArray(a) ? a.map((v,i)=>mixed(v,b[i],t)) : mix3(a,b,t);
// From one pose to another. Hands, feet and gaze can come earlier or later than the trunk.
function between2(a,b,t,{hands=[t,t],feet=[t,t],gaze=t}={}) {
  const out={};
  for (const k of ['hip','collar','arch','pelvis','chest','turn']) out[k]=mixed(a[k],b[k],t);
  out.gaze=mixed(a.gaze,b.gaze,gaze);
  for (const [k,u] of [['hands',hands],['elbows',hands],['palms',hands],['feet',feet],['knees',feet],['toes',feet]]) out[k]=a[k].map((v,i)=>mixed(v,b[k][i],u[i]));
  return out;
}
// Two bones from a to b. Whoever reaches further than they are long gets as far as they go.
function bent(a,b,first,second,way) {
  const to=plus(b,a,-1), far=size3(to), reach=Math.min(.998*(first+second),Math.max(Math.abs(first-second)+.01,far)), axis=far>1e-6 ? scaled(to,1/far) : vec(0,-1,0);
  let side=plus(way,axis,-inner3(way,axis));
  if (size3(side)<1e-4) side=cross3(axis,vec(0,0,1));
  side=unit3(side);
  const along=(first*first-second*second+reach*reach)/(2*reach);
  return {joint:plus(plus(a,axis,along),side,Math.sqrt(Math.max(0,first*first-along*along))),end:plus(a,axis,reach)};
}
function bodyOf(p) {
  const spine=unit3(plus(p.collar,p.hip,-1)), collar=plus(p.hip,spine,body.spine);
  const facing=(a,turn)=>{ const v=vec(Math.cos(a),0,Math.sin(a)); return around3(unit3(plus(v,spine,-inner3(v,spine))),spine,turn); };
  const pelvis=facing(p.pelvis,.35*p.turn), across=facing(p.chest,p.turn), front=cross3(across,spine);
  // The upper back leans on with the bend, so the shoulders and the neck do too.
  const lean=Math.max(-.6,Math.min(.6,-2.2*p.arch)), upper=unit3(plus(spine,front,lean));
  const twist=Math.atan2(inner3(cross3(pelvis,across),spine),inner3(pelvis,across));
  const [turnTo,tilt]=p.gaze, look=vec(Math.sin(turnTo)*Math.cos(tilt),-Math.sin(tilt),Math.cos(turnTo)*Math.cos(tilt));
  const out={hip:p.hip,collar,spine,across,pelvis,front,twist,arch:p.arch,look,gaze:p.gaze,head:plus(plus(plus(collar,upper,.075),vec(0,1,0),.055),look,.035),
    shoulders:[],elbows:[],hands:[],sockets:[],knees:[],feet:[],toes:p.toes,palms:p.palms};
  for (const i of [0,1]) {
    const side=2*i-1, shoulder=plus(plus(collar,across,side*(p.shoulder ?? body.shoulder)),upper,-.075), arm=bent(shoulder,p.hands[i],body.upper,body.fore,p.elbows[i]);
    const socket=plus(p.hip,pelvis,side*(p.socket ?? body.socket)), leg=bent(socket,p.feet[i],body.thigh,body.shin,p.knees[i]);
    out.shoulders.push(shoulder); out.elbows.push(arm.joint); out.hands.push(arm.end);
    out.sockets.push(socket); out.knees.push(leg.joint); out.feet.push(leg.end);
  }
  return out;
}
const pair=(x,y,z)=>[vec(-x,y,z),vec(x,y,z)];

// One stroke of an arm, from the shoulder: when, then outward, up and ahead for the wrist, then where the elbow
// points. The hand goes in ahead of the shoulder a hand's width outside it, the elbow stays above it while it pulls
// close along the rail, leaves the water at the hip and swings forward low with a loose, bent arm.
const strokePath=[
  [0,.075,-.235,.470, .65,.75,.05],[.09,.095,-.355,.385, .85,.50,.02],[.20,.125,-.455,.180, .92,.25,-.20],[.31,.135,-.465,-.050, .85,.15,-.45],
  [.42,.125,-.385,-.285, .60,.25,-.75],[.51,.120,-.225,-.430, .45,.60,-.65],[.60,.180,-.110,-.330, .65,.75,-.25],[.72,.250,-.060,-.060, .75,.70,-.05],
  [.84,.225,-.085,.210, .75,.70,.05],[.93,.115,-.160,.415, .68,.74,.05]];
function strokeAt(phase) {
  const n=strokePath.length, f=phase-Math.floor(phase), i=strokePath.findLastIndex(k=>k[0]<=f), at=j=>strokePath[(j+n)%n][0]+Math.floor(j/n);
  const [a,b,c,d]=[i-1,i,i+1,i+2], span=at(c)-at(b), u=(f-at(b))/span;
  return Array.from({length:6},(_,k)=>{
    const v=j=>strokePath[(j+n)%n][k+1], from=(v(c)-v(a))/(at(c)-at(a))*span, to=(v(d)-v(b))/(at(d)-at(b))*span;
    return v(b)*(1+2*u)*(1-u)**2+v(c)*u*u*(3-2*u)+from*u*(1-u)**2-to*u*u*(1-u);
  });
}
// The hand presses from the catch to the hip. That is when the board gets faster.
const strokePull=phase=>{ const f=phase-Math.floor(phase); return softly(f,.05,.16)*(1-softly(f,.42,.52)); };
// On the belly: chest up, eyes ahead, legs together. `phase` counts strokes of the right arm, `effort` how much of a
// full stroke the arms take, `glide` 1 leaves the hands on the deck. In a sprint the chest goes down and the legs kick.
function paddlePose({phase=0,effort=1,sprint=0,skill=1,seed=0,look=0}) {
  const pitch=.24+.06*skill-.05*sprint, roll=.21*effort*Math.sin(2*Math.PI*(phase+.02)), sway=.018*effort*Math.cos(2*Math.PI*phase);
  const hip=vec(-.4*sway,.150,-.205), collar=plus(hip,vec(sway,Math.sin(pitch),Math.cos(pitch)),body.spine);
  const p=pose(hip,collar,{arch:.050+.012*skill,turn:roll,gaze:[look,-.05+.10*(1-skill)+.03*Math.sin(2*Math.PI*2*phase+1)]});
  const {shoulders}=bodyOf({...p,hands:pair(.2,.1,.4),elbows:pair(1,0,0),feet:pair(.06,.1,-1),knees:pair(0,-1,0)});
  p.hands=[];p.elbows=[];p.palms=[];p.feet=[];p.knees=[];p.toes=[];
  for (const i of [0,1]) {
    const side=2*i-1, at=phase+.5*i, [x,y,z,ex,ey,ez]=strokeAt(at), rest=vec(.215*side,.085,.36);
    p.hands.push(mix3(rest,plus(shoulders[i],vec(x*side,y,z)),effort));
    p.elbows.push(mix3(vec(.8*side,.25,-.55),vec(ex*side,ey,ez),effort));
    p.palms.push([1-effort,strokePull(at)*effort]);
    // Whoever is new to it lets the feet hang apart over the tail.
    const apart=.052+.085*(1-softly(skill,.1,.6)), beat=.045*softly(Math.sin(.23*phase+seed+3*i),.2,.9)+(.012+.035*sprint)*Math.sin(2*Math.PI*(phase+.5*i)+seed);
    p.feet.push(vec(apart*side,.115+beat+.03*(1-skill),-1.05));
    p.knees.push(vec(.15*side,-1,0));
    p.toes.push([.12*side,2.72]);
  }
  return p;
}
// Astride the board, the legs in the water, a round back. The hands rest on the thighs, on the deck or on a rail.
function sitPose({clock,seed,skill=1,scan=0}) {
  const slow=Math.sin(.31*clock+seed), sway=.020*Math.sin(.53*clock+seed)+.008*Math.sin(1.7*clock+2*seed), slump=.10+.05*Math.sin(.17*clock+2*seed)+.05*Math.sin(seed);
  const hip=vec(0,.165,-.10), collar=plus(hip,unit3(vec(sway+.05*Math.sin(scan)*Math.sin(.2*clock+seed),1,.10+slump)),body.spine);
  const p=pose(hip,collar,{arch:-.045-.12*slump,chest:-.28*scan,gaze:[scan,.04+.05*slow]});
  const lap=[0,1].map(i=>softly(Math.sin(.13*clock+seed+2.1*i),-.35,.25));
  p.hands=[0,1].map(i=>{ const side=2*i-1; return mix3(vec(.125*side,.085,.21+.03*slow*side),vec(.165*side,.265,.115),lap[i]); });
  p.elbows=pair(.75,-.35,-.55);
  p.palms=lap.map(v=>[.9-.25*v,0]);
  // The feet tread water in slow, uneven circles, wider the less they are used to it.
  const tread=.035+.05*(1-skill);
  p.feet=[0,1].map(i=>{ const side=2*i-1, a=(.95+.2*Math.sin(seed))*clock+seed+2.6*i; return vec((.275+tread*Math.cos(a))*side,-.43+.3*tread*Math.sin(2*a),.10+tread*Math.sin(a)); });
  p.knees=pair(.55,.15,1);
  p.toes=[0,1].map(i=>[.25*(2*i-1),.62+.18*Math.sin(clock+seed+2*i)]);
  return p;
}
// From the seat onto the belly: lean forward onto the hands, slide back, and the legs come round behind the rails.
function lieDown(sit,prone,t) {
  if (t<=0) return sit;
  if (t>=1) return prone;
  const p=between2(sit,prone,softly(t,.05,.85),{hands:[softly(t,.35,.95),softly(t,.30,.90)],feet:[softly(t,.12,.92),softly(t,.18,1)],gaze:t});
  const plant=softly(t,0,.25)*(1-softly(t,.5,.85));
  p.hands=p.hands.map((h,i)=>mix3(h,vec(.225*(2*i-1),.075,.30),plant));
  p.palms=p.palms.map(([a,b])=>[Math.max(a,plant),b]);
  // Round the rail, not through the board.
  const swing=Math.sin(Math.PI*softly(t,.15,.95));
  p.feet=p.feet.map((f,i)=>plus(f,vec((2*i-1)*.17,-.12,0),swing));
  p.arch+=.03*swing;
  return p;
}
// Under a wave: `grip` holds the rails, `press` straightens the arms over the nose, `kick` pushes the tail down with
// one foot while the other leg rises, `duck` lies flat along the board again.
function diving(p,{grip,press,kick,duck},{long,wide}) {
  if (!(grip>0)) return p;
  const q={...p,hip:plus(p.hip,vec(0,.27*press+.09*kick,.12*press)),collar:plus(p.collar,vec(0,.26*press-.13*duck,.10*press)),arch:p.arch*(1-grip)-.03*press-.02*duck,
    turn:p.turn*(1-grip),gaze:[p.gaze[0]*(1-grip),mixed(p.gaze[1],.45*press+.15,grip)]};
  q.hands=p.hands.map((h,i)=>mix3(h,vec(.232*wide*(2*i-1),.062,.31*long),grip));
  q.elbows=p.elbows.map((e,i)=>mix3(e,vec(.6*(2*i-1),.45,-.65),grip));
  q.palms=p.palms.map(([a,b])=>[mixed(a,1,grip),b*(1-grip)]);
  q.feet=[mix3(p.feet[0],vec(-.05,.40+.32*kick,-1.02),kick),mix3(p.feet[1],vec(.05,.100,-.72*long),grip)];
  q.knees=[p.knees[0],mix3(p.knees[1],vec(.55,-.4,.7),grip)];
  q.toes=[p.toes[0],[mixed(p.toes[1][0],0,grip),mixed(p.toes[1][1],.95,grip)]];
  return q;
}
// On the feet, left foot in front. The chest looks to the toes, that is to -x.
//   crouch 0 to 1        toe      + leans into a turn over the toes, - over the heels
//   coil   shoulders     ahead of the hips in a turn: + opens the chest to the nose, - winds it back
//   wind   what the arms still trail behind       up  + rises over the legs at the lip
function ridePose({crouch=.5,toe=0,coil=0,trail=0,look=0,skill=1,seed=0,clock=0,back=-.60,front=.05,deck=.045,wobble=0}) {
  const stiff=1-softly(skill,.15,.75), n=(a,b)=>.6*Math.sin(a*clock+seed)+.4*Math.sin(b*clock+2.1*seed), shake=wobble*(.4+.6*stiff);
  const wide=.5*(front-back), mid=.5*(front+back), low=Math.min(1.1,Math.max(0,crouch+.05*n(1.7,3.1)*(1+shake)));
  // Learners bend at the waist and stand on straight legs, the others sink into the knees and keep the back up.
  const drop=(.36-.13*stiff)*low, fold=.22+(.52+.20*stiff)*low+.10*Math.max(0,toe), aside=.40+.30*coil-.15*toe;
  const hip=vec(.045+.150*low-.10*toe+.03*shake*n(2.7,4.4),deck+.835-drop,mid+.06*wide-.05*low+.05*Math.abs(toe)+.03*shake*n(2.1,3.7));
  const collar=plus(hip,unit3(vec(-Math.sin(fold)*Math.cos(aside)-.10*toe+.10*shake*n(2.3,3.9),Math.cos(fold),Math.sin(fold)*Math.sin(aside)+.06*shake*n(1.9,3.3))),body.spine);
  const p=pose(hip,collar,{arch:-.018-.055*low+.02*stiff,pelvis:1.10-.22*coil-.10*stiff,chest:.98-.62*coil+.10*n(.9,1.6)*(.4+shake),gaze:[look,.10+.10*stiff]});
  const turned=p.chest, left=vec(Math.cos(turned),0,Math.sin(turned)), ahead=vec(-Math.sin(turned),0,Math.cos(turned));
  const {shoulders}=bodyOf({...p,hands:pair(.2,.1,.4),elbows:pair(1,0,0),feet:pair(.06,.1,-1),knees:pair(0,-1,0)});
  // The front hand leads low over the nose, the back hand follows bent beside the hip. In a turn both trail the
  // shoulders. Learners hold two stiff arms out like a tightrope walker.
  const reach=[[-.235-.05*trail,-.185+.07*Math.max(0,-toe)+.05*n(1.2,2.6),.205-.12*trail],[.255+.05*coil,-.215-.10*Math.max(0,toe)+.04*n(1.5,2.2),.255-.10*trail+.05*toe]];
  const spread=[[-.47,-.04+.13*shake*n(3.1,4.7),.10],[.47,-.01+.13*shake*n(2.8,5.1),.13]];
  p.hands=[0,1].map(i=>{ const [o,h,f]=reach[i].map((v,k)=>v+(spread[i][k]-v)*.85*stiff); return plus(plus(plus(shoulders[i],left,o),ahead,f),vec(0,h,0)); });
  p.elbows=[0,1].map(i=>plus(plus(vec(0,-.85,0),ahead,-.40),left,.35*(2*i-1)));
  p.palms=[[.12,0],[.12,0]];
  // Heels over one rail, toes over the other: the ankle stands a little to the heel side of the middle.
  const spreadFeet=.03*stiff;
  p.feet=[vec(.058,deck+.041,back-spreadFeet),vec(.050,deck+.041,front+spreadFeet)];
  // The back knee drops in behind the front one, which points over its toes.
  p.knees=[vec(-.72+.25*stiff,.30,.62-.75*stiff),vec(-.80,.25,.42+.10*stiff)];
  p.toes=[[-1.48+.12*stiff,0],[-1.02-.22*stiff,0]];
  return p;
}
// From the belly to the feet in one go. `t` runs from 0, hands beside the ribs, to 1, standing low. The hands carry the
// weight until both feet are down, the back foot lands first. Learners take a knee on the way.
function popUp(prone,ride,t,{skill=1,back,front,deck}) {
  if (t<=-.3) return prone;
  if (t>=1.05) return ride;
  const slow=1-softly(skill,.1,.6), toes=vec(0,.125,-1.00);
  const planted=pose(vec(0,.150,-.205),plus(vec(0,.150,-.205),unit3(vec(0,.30,.95)),body.spine),{arch:.055,gaze:[0,-.02],hands:pair(.215,deck+.035,.145),elbows:pair(.28,.62,-.73),
    palms:[[1,0],[1,0]],feet:pair(.075,.115,-1.04),knees:pair(.15,-1,0),toes:[[-.1,2.6],[.1,2.6]]});
  const pushed={...planted,hip:vec(0,.345,-.245),collar:plus(vec(0,.345,-.245),unit3(vec(0,.50,.87)),body.spine),arch:.045,elbows:pair(.55,.25,-.75),feet:pair(.085,.150,toes.z+.02),toes:[[-.1,1.25],[.1,1.25]]};
  const tucked={...ride,hip:vec(.05,.60-.10*slow,mixed(back,front,.42)),collar:plus(vec(.05,.60-.10*slow,mixed(back,front,.42)),unit3(vec(-.10,.18,.80)),body.spine),arch:-.055,pelvis:.55,chest:.28,
    gaze:[mixed(0,ride.gaze[0],.4),.02],hands:pair(.215,deck+.035,.17),elbows:pair(.7,.1,-.6),palms:[[1,0],[1,0]]};
  let p=between2(prone,planted,softly(t,-.3,0));
  p=between2(p,pushed,softly(t,0,.36));
  const rear=softly(t,.26+.10*slow,.56+.12*slow), lead=softly(t,.32+.24*slow,.66+.26*slow);
  p=between2(p,tucked,softly(t,.26,.62+.12*slow),{hands:[0,0],feet:[rear,lead]});
  // Both feet are lifted clear of the deck on the way, one knee can touch down.
  p.feet[0]=plus(p.feet[0],vec(-.05,.075-.03*slow,0),Math.sin(Math.PI*rear));
  p.feet[1]=plus(p.feet[1],vec(.075,.10,0),Math.sin(Math.PI*lead));
  p.knees=[mix3(p.knees[0],vec(-.45,-.35,.8),Math.sin(Math.PI*rear)),mix3(p.knees[1],vec(.75,.2,.6),Math.sin(Math.PI*lead))];
  const rise=softly(t,.58+.14*slow,1.05);
  return between2(p,ride,rise,{hands:[softly(t,.70+.1*slow,1.05),softly(t,.62+.1*slow,.98)],feet:[1,1].map((_,i)=>[rear,lead][i]>=1 ? rise : 0),gaze:softly(t,.4,.9)});
}
// In the air and in the water after a fall: arms and legs open, and close in front of the face under water.
function tumblePose(t,seed) {
  const open=softly(t,.05,.35)*(1-softly(t,.7,1.2)), flail=a=>Math.sin(a*t+seed);
  const hip=vec(0,.62,0), collar=plus(hip,unit3(vec(.10*flail(3),1,.15+.35*(1-open))),body.spine);
  return pose(hip,collar,{arch:.05*open-.06*(1-open),chest:.25*flail(4),pelvis:-.15*flail(4),gaze:[.2*flail(2),.25],
    hands:[0,1].map(i=>{ const s=2*i-1; return mix3(vec(.12*s,1.27,.24),vec((.52+.08*flail(7+i))*s,1.18+.16*flail(6-i),.12*flail(5+i)),open); }),
    elbows:pair(.8,-.3,-.5),palms:[[.1,0],[.1,0]],feet:[0,1].map(i=>{ const s=2*i-1; return vec((.15+.14*open)*s,-.05+.18*(1-open)+.10*flail(6)*s,-.18*open+.22*open*s*flail(4)); }),
    knees:pair(.35,.1,1),toes:[[0,.5],[0,.7]]});
}
// Treading water beside the board, chin just clear of it: the hip hangs under the collar, the arms scull.
function floatPose(clock,seed) {
  const a=2.6*clock+seed, hip=vec(0,-.62,-.05), kick=.12;
  return pose(hip,plus(hip,unit3(vec(.03*Math.sin(a),1,.16)),body.spine),{arch:.01,gaze:[.3*Math.sin(.7*clock+seed),-.12],
    hands:[0,1].map(i=>vec((.40+.09*Math.sin(a+i))*(2*i-1),-.16+.03*Math.cos(a+i),.22+.06*Math.cos(a+i))),elbows:pair(.6,-.5,-.5),palms:[[.8,.2],[.8,.2]],
    feet:[0,1].map(i=>vec(.14*(2*i-1),-1.38+kick*Math.sin(a+Math.PI*i),-.10+kick*Math.cos(a+Math.PI*i))),knees:pair(.3,0,1),toes:[[0,.9],[0,.9]]});
}
