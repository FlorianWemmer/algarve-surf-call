// Who surfs, how a wave is ridden and how a body moves. Everything here is a pure function of numbers: the same
// clock gives the same picture, forwards, backwards or after a jump. ocean.js reads the sea and draws the result.

// ---------- people ----------
// Boards in metres: length and width against the drawn hull, where the ankles stand from the middle, and the hull. `low`:
// how deep it lies in the water under a surfer, against a shortboard.
// Nobody stands on a bodyboard, `body`: it is ridden on the belly, with fins on the feet.
const boardKinds={
  short:{hull:'short',low:1,long:.97,wide:1,back:-.60,front:.05,deck:.045},
  mid:{hull:'short',low:.7,long:1.17,wide:1.08,back:-.56,front:.12,deck:.046},
  long:{hull:'round',low:.5,long:1.15,wide:.98,back:-.50,front:.20,deck:.044},
  soft:{hull:'round',low:.5,long:1,wide:1,back:-.46,front:.20,deck:.050},
  body:{hull:'body',long:1,wide:1,deck:.0585}};
// Skill runs from 0, the first week, to 1. A small day brings more people who learn, a big one keeps them ashore.
// About four in ten are women, one in three stands with the right foot in front and one in ten lies on a bodyboard.
function surferOf(n,face,learner=false) {
  const h=j=>hashed(7.31*n+j), ease=(v,a,b)=>{ const u=Math.min(1,Math.max(0,(v-a)/(b-a))); return u*u*(3-2*u); };
  // Spread evenly, so that a handful of people is as mixed as a crowd.
  const even=step=>(.5+step*n)%1;
  const big=ease(face,.9,2.1), r=even(.75487766), female=even(.56984029)<(learner ? .5 : .42), pick=h(.57);
  const skill=learner ? .04+.18*r : r<.15*(1-big) ? .26+.12*h(.71) : r<.62-.30*big ? .45+.2*h(.71) : .74+.26*h(.71);
  const lies=!learner && even(.41421356)<.06;
  const kind=lies ? 'body' : learner ? 'soft' : skill<.4 ? (pick<.65 ? 'soft' : 'mid') : skill<.7 ? (pick<.45 ? 'mid' : pick<.80-.3*big ? 'long' : 'short') : pick<.14*(1-big) ? 'long' : pick<.24 ? 'mid' : 'short';
  return {n,skill,female,goofy:!lies && h(.41)<.35,kind,size:female ? .915+.055*h(.83) : .965+.075*h(.83),build:2*h(.97)-1,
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
// Where a wave is caught: on the shoulder of a peak. The peak is the place that breaks before everything around it.
// From there the foam runs along the crest, over the first metres often at once, and where it slows down the shoulder
// begins: there a surfer waits, close to the foam and with an open face ahead. A place far from any peak, or one where
// the foam comes from the wrong side, is not a takeoff. `ways` are the sides on which this peak is ridden, `fast` the
// speed along the beach that is still possible. The longest open face near the usual spot, `centre`, first.
const peakReach=4;
function takeoffs(front,{centre=0,reach=45,ways=[1,-1],fast=7}) {
  const found=[], from=Math.ceil((centre-reach)/lineStep), to=Math.floor((centre+reach)/lineStep), quick=lineStep/fast;
  for (let i=from;i<=to;i++) for (const way of ways) {
    const t=front.at(i), step=j=>front.at(i+way*j)-front.at(i+way*(j-1));
    if (!Number.isFinite(t) || t<=lineFrom || step(1)<.6*quick) continue;
    // Right on the peak only when the foam leaves it slowly.
    if (step(0)<-.1 && step(1)<=1.6) continue;
    // Back along the foam to the peak it came from.
    let top=0;
    while (top<=peakReach && front.at(i-way*(top+1))<front.at(i-way*top)-.02) top++;
    if (top>peakReach || t-front.at(i-way*top)>1.6) continue;
    let open=0, slack=0;
    for (let j=1;j<=24;j++) {
      const more=step(j);
      if (!Number.isFinite(more)) { if (more>0) open+=2; break; }
      // A quick section can be made with the lead that was won before it.
      slack=Math.min(1.4,slack+more-quick);
      if (slack<-.9) break;
      open+=more;
    }
    if (open>1) found.push({x:i*lineStep+2*way,way,time:t,open,peak:(i-way*top)*lineStep});
  }
  const worth=s=>Math.min(7,s.open)-Math.abs(s.x-centre)/11;
  return found.sort((a,b)=>worth(b)-worth(a));
}
// A wave that shuts down along the whole beach has no shoulder. Now and then somebody takes it all the same, where it
// leaves him the most time to get up, and goes straight in front of the foam.
function closeout(front,{centre=0,reach=15,ways=[1,-1]}) {
  let best=null, most=-Infinity;
  for (let i=Math.ceil((centre-reach)/lineStep);i*lineStep<=centre+reach;i++) for (const way of ways) {
    const t=front.at(i), before=t-front.at(i-way), after=front.at(i+2*way)-t, worth=after-Math.abs(i*lineStep-centre)/40;
    if (Number.isFinite(t) && t>lineFrom && before>-.1 && after>.1 && worth>most) { most=worth; best={x:i*lineStep+2*way,way,time:t,open:0,peak:i*lineStep,shut:true}; }
  }
  return best;
}
// How fast somebody gets along a face of this height, metres per second along the beach. With the way of the wave
// itself a good surfer comes to 7.6 on a face of 1.5 m and an average one to 6.2: recreational surfers peak at 6.1
// and the best of a competition at 9.3 (GPS, Barlow 2013).
const lineSpeed=(height,skill)=>(.70+.95*skill)*Math.sqrt(9.81*Math.max(.3,height));
// One ride from the last strokes to the end, in steps of rideStep. Time 0 is the start of the pop-up, `start` the same
// moment on the clock of the wave. `x` runs along the beach, `lead` is how far the board is ahead of the crest and
// `lift` where that is on the face: 0 at the foot, 1 at the lip. `crest(x,t)` gives the depth line and the height.
// Who lies on a bodyboard only slides up onto it. He goes later, where it is steeper, and is a little slower on the way.
// The smallest face that carries somebody along, in metres: a short board needs a real wave, a long or a soft one glides on
// less. On a big day, `face`, nobody paddles for the small ones in between.
const leastWave=({kind},face)=>Math.max({short:.80,mid:.68,body:.68}[kind] ?? .55,.5*face);
const rideStep=.05, popTime=skill=>1.9-1.15*softly(skill,.05,.85), slideTime=.7;
function rideLine(front,crest,{x:peak,way,time,open},who,{speed,room=()=>true,steep=1}) {
  const {skill,seed}=who, lies=who.kind==='body', pop=lies ? slideTime : popTime(skill), high=lies ? .94 : .86, out=[];
  // On the feet, or nearly, when the foam reaches the place of the takeoff.
  const start=time-(lies ? .15+.25*skill : .35+.45*skill)*Math.min(1,.4+open/3), at0=crest(peak,start), most=Math.min(4.8,Math.max(1.5,1.75*at0.height))*steep;
  const luck=j=>hashed(3.7*who.n+1.31*Math.round(peak)+.17*Math.round(10*time)+j);
  // Falling is part of it: somebody good slips on every tenth wave, an average surfer on every fourth and whoever has just
  // left the white water on every third, more often when it is big. Most of it happens on the way down.
  const risk=(.44*(1-skill)**1.2+.09)*(.8+.4*softly(at0.height,.8,2.2))*(lies ? .7 : 1);
  const slip=luck(.3)<risk ? (luck(.5)<.55 ? pop*(.62+.75*luck(.6)) : pop+1+4*luck(.7)) : Infinity;
  const beat=(2.7+.55*Math.min(2,at0.height)+.5*luck(.9))*(1.25-.25*skill), swing=softly(skill,.2,.85);
  let x=peak, vx=way*(.5+.9*skill), end='kick', t=0, lift=high, lost=0;
  const push=(more={})=>out.push({x,lift,lead:most*(1-lift)+.25,...more});
  push();
  for (;t<26;t+=rideStep) {
    const now=start+t, {height}=crest(x,now), top=lineSpeed(height,skill)*(lies ? .88 : 1);
    // Aim for the place that breaks a moment from now: the pocket. Better surfers stay closer to it.
    const later=.55+.5*(1-skill)+.12*Math.sin(.9*t+seed);
    let goal=x;
    for (let j=0;j<=14;j++) { goal=x+way*(j-3); if (front.time(goal)>now+later) break; }
    const ahead=Math.max(-3,Math.min(9,way*(goal-x)));
    // Turns: down the face, a long arc at the foot, up to the lip and round again. x swings along with them.
    const phase=2*Math.PI*(t-pop-.75)/beat, settled=softly(t,pop+.1,pop+1.1), riding=settled*(1-.45*(1-swing)*(1-.8*softly(t,pop+.8,pop+2.6)));
    const wave=Math.cos(phase)+.18*Math.sin(2*phase+seed);
    const want=way*Math.max(-.32*top*swing,Math.min(top,1.25*ahead+(.36+.30*skill)*top))*(1+.22*swing*settled*Math.cos(phase-.5));
    const fresh=softly(t,.35*pop,pop+.5), grip=(3.2+3.4*skill)*rideStep*fresh;
    vx+=Math.max(-grip,Math.min(grip,want-vx));
    x+=vx*rideStep;
    // The drop, and then around the middle of the face.
    const drop=high-(high-.12)*softly(t,.25*pop,pop+.75)*(1-.25*(1-skill)), line=.50+.05*skill-.38*swing*wave-.10*(1-swing)*Math.sin(.8*t+seed);
    lift=drop+(line-drop)*riding;
    push();
    const foam=front.time(x);
    // Overtaken: a moment in the foam is part of it, longer is the end.
    lost=foam<now-.12 ? lost+rideStep : 0;
    if (t>=slip) { end='fall'; break; }
    if (lost>.25+.5*skill && t>.5*pop) { end=luck(.2)<.75-.65*skill ? 'fall' : skill>.62 && luck(.4)<.7 ? 'kick' : 'straight'; break; }
    if (height<.72*leastWave(who,0) || !room(x,now) || t>7+9*skill+4*luck(.8)) { end=skill>.4 ? 'kick' : 'straight'; break; }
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
// The head turns on the foot of its neck, which stays in the collar however far the back leans. headField() in ocean.js ends
// the neck there, .122 m below the middle of the head and .050 m behind it.
function neckTo([turn,tilt]) {
  const up=.122*Math.cos(tilt)-.050*Math.sin(tilt), ahead=.122*Math.sin(tilt)+.050*Math.cos(tilt);
  return vec(ahead*Math.sin(turn),up,ahead*Math.cos(turn));
}
function bodyOf(p) {
  const spine=unit3(plus(p.collar,p.hip,-1)), collar=plus(p.hip,spine,body.spine);
  const facing=(a,turn)=>{ const v=vec(Math.cos(a),0,Math.sin(a)); return around3(unit3(plus(v,spine,-inner3(v,spine))),spine,turn); };
  const pelvis=facing(p.pelvis,.35*p.turn), across=facing(p.chest,p.turn), front=cross3(across,spine);
  // The upper back leans on with the bend, so the shoulders and the neck do too.
  const lean=Math.max(-.6,Math.min(.6,-2.2*p.arch)), upper=unit3(plus(spine,front,lean));
  const twist=Math.atan2(inner3(cross3(pelvis,across),spine),inner3(pelvis,across));
  const [turnTo,tilt]=p.gaze, look=vec(Math.sin(turnTo)*Math.cos(tilt),-Math.sin(tilt),Math.cos(turnTo)*Math.cos(tilt));
  const out={hip:p.hip,collar,spine,across,pelvis,front,twist,arch:p.arch,look,gaze:p.gaze,head:plus(plus(collar,upper,.018),neckTo(p.gaze)),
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
  [0,.180,-.235,.440, .80,.45,.05],[.09,.190,-.350,.365, .92,.34,.02],[.20,.205,-.440,.175, .95,.20,-.20],[.31,.200,-.450,-.050, .88,.15,-.45],
  [.42,.175,-.380,-.280, .70,.20,-.70],[.51,.175,-.225,-.420, .78,.26,-.58],[.60,.265,-.175,-.335, .95,.10,-.25],[.72,.325,-.160,-.060, .98,.10,-.15],
  [.84,.290,-.135,.215, .96,.22,.02],[.93,.205,-.170,.385, .85,.42,.05]];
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
  const p=pose(hip,collar,{arch:.050+.012*skill,turn:roll,chest:-.10*effort*Math.cos(2*Math.PI*phase),gaze:[look,-.05+.10*(1-skill)+.03*Math.sin(2*Math.PI*2*phase+1)]});
  const {shoulders}=bodyOf({...p,hands:pair(.2,.1,.4),elbows:pair(1,0,0),feet:pair(.06,.1,-1),knees:pair(0,-1,0)});
  p.hands=[];p.elbows=[];p.palms=[];p.feet=[];p.knees=[];p.toes=[];
  for (const i of [0,1]) {
    const side=2*i-1, at=phase+.5*i, [x,y,z,ex,ey,ez]=strokeAt(at), rest=vec(.215*side,.085,.36);
    p.hands.push(mix3(rest,plus(shoulders[i],vec(x*side,y,z)),effort));
    p.elbows.push(mix3(vec(.8*side,.25,-.55),vec(ex*side,ey,ez),effort));
    p.palms.push([1-effort,strokePull(at)*effort]);
    // Whoever is new to it lets the feet hang apart over the tail.
    const apart=.052+.085*(1-softly(skill,.1,.6)), beat=.15*softly(Math.sin(.31*phase+seed+3*i),.1,.95)+(.012+.035*sprint)*Math.sin(2*Math.PI*(phase+.5*i)+seed);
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
// one foot while the other leg rises, `knee` brings that foot forward, `duck` lies flat along the board again.
function diving(p,{grip,press,kick,duck,knee},{long,wide}) {
  if (!(grip>0)) return p;
  const q={...p,hip:plus(p.hip,vec(0,.27*press+.09*kick,.12*press)),collar:plus(p.collar,vec(0,.26*press-.13*duck,.10*press)),arch:p.arch*(1-grip)-.03*press-.02*duck,
    turn:p.turn*(1-grip),gaze:[p.gaze[0]*(1-grip),mixed(p.gaze[1],.45*press+.15,grip)]};
  q.hands=p.hands.map((h,i)=>mix3(h,vec(.232*wide*(2*i-1),.062,.31*long),grip));
  q.elbows=p.elbows.map((e,i)=>mix3(e,vec(.6*(2*i-1),.45,-.65),grip));
  q.palms=p.palms.map(([a,b])=>[mixed(a,1,grip),b*(1-grip)]);
  q.feet=[mix3(p.feet[0],vec(-.05,.40+.32*kick,-1.02),kick),mix3(p.feet[1],vec(.05,.100,-.72*long),knee)];
  q.knees=[p.knees[0],mix3(p.knees[1],vec(.55,-.4,.7),knee)];
  q.toes=[p.toes[0],[mixed(p.toes[1][0],0,knee),mixed(p.toes[1][1],.95,knee)]];
  return q;
}
// On the feet, left foot in front. The chest looks to the toes, that is to -x.
//   crouch 0 to 1        toe      + leans into a turn over the toes, - over the heels
//   backside   1 with the back to the wave: lower, the chest turned to the nose, both arms ahead
//   coil   shoulders     ahead of the hips in a turn: + opens the chest to the nose, - winds it back
//   wind   what the arms still trail behind       up  + rises over the legs at the lip
function ridePose({crouch=.5,toe=0,coil=0,trail=0,look=0,skill=1,seed=0,clock=0,back=-.60,front=.05,deck=.045,wobble=0,backside=0,sweep=0}) {
  const stiff=1-softly(skill,.15,.75), n=(a,b)=>.6*Math.sin(a*clock+seed)+.4*Math.sin(b*clock+2.1*seed), shake=.45*wobble*stiff;
  const wide=.5*(front-back), mid=.5*(front+back), low=Math.min(1.1,Math.max(0,crouch+.10*backside+.02*n(.9,1.7)*(1+2*shake)));
  // Learners bend at the waist and stand on straight legs, the others sink into the knees and keep the back up.
  const drop=(.36-.13*stiff)*low, fold=.33+(.46+.20*stiff)*low+.28*skill*Math.max(0,toe)+.08*backside, aside=.40+.30*coil-.15*toe+.38*backside;
  const hip=vec(.045+.150*low-.10*toe+.03*shake*n(1.6,2.7),deck+.835-drop,mid+.16*wide-.04*low+.05*Math.abs(toe)+.03*shake*n(1.3,2.3));
  const collar=plus(hip,unit3(vec(-Math.sin(fold)*Math.cos(aside)-.10*toe+.10*shake*n(1.4,2.5),Math.cos(fold),Math.sin(fold)*Math.sin(aside)+.06*shake*n(1.2,2.1))),body.spine);
  const p=pose(hip,collar,{arch:-.018-.055*low+.02*stiff,pelvis:1.10-.22*coil-.10*stiff,chest:.98-.62*coil-.42*backside+.05*n(.6,1.1)*(.4+shake),gaze:[look,.10+.10*stiff]});
  const turned=p.chest, left=vec(Math.cos(turned),0,Math.sin(turned)), ahead=vec(-Math.sin(turned),0,Math.cos(turned));
  const {shoulders}=bodyOf({...p,hands:pair(.2,.1,.4),elbows:pair(1,0,0),feet:pair(.06,.1,-1),knees:pair(0,-1,0)});
  // The front hand leads low over the nose, the back hand follows bent beside the hip. In a turn both trail the
  // shoulders. Learners hold two stiff arms out like a tightrope walker.
  const loose=.04*n(.8,1.5), reach=[[-.235-.05*trail+.17*backside,-.185+.07*Math.max(0,-toe)+loose+.08*sweep,.205-.12*trail+.10*backside],[.255+.05*coil-.10*backside,-.215+.04*n(.7,1.3)-.09*sweep+.05*backside,.255-.10*trail+.05*toe+.03*n(.6,1.2)]];
  const spread=[[-.47,-.04+.16*shake*n(1.9,3.1),.10],[.47,-.01+.16*shake*n(1.7,2.9),.13]];
  p.hands=[0,1].map(i=>{ const [o,h,f]=reach[i].map((v,k)=>v+(spread[i][k]-v)*.85*stiff); return plus(plus(plus(shoulders[i],left,o),ahead,f),vec(0,h,0)); });
  // A hard turn takes the inside hand down to the water: over the toes the back hand in front of the feet, over the
  // heels the front hand behind them.
  const down=skill*softly(toe,.22,.62), sit=skill*softly(-toe,.25,.70);
  p.hands[0]=mix3(p.hands[0],plus(shoulders[0],vec(-.27,-.49,.08)),down);
  p.hands[1]=mix3(p.hands[1],plus(shoulders[1],vec(.24,-.47,.12)),.8*sit);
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
  if (t>=1.4) return ride;
  const slow=1-softly(skill,.1,.6), toes=vec(0,.125,-1.00);
  const planted=pose(vec(0,.150,-.205),plus(vec(0,.150,-.205),unit3(vec(0,.30,.95)),body.spine),{arch:.055,gaze:[0,-.02],hands:pair(.215,deck+.035,.145),elbows:pair(.28,.62,-.73),
    palms:[[1,0],[1,0]],feet:pair(.075,.115,-1.04),knees:pair(.15,-1,0),toes:[[-.1,2.6],[.1,2.6]]});
  const pushed={...planted,hip:vec(0,.345,-.245),collar:plus(vec(0,.345,-.245),unit3(vec(0,.50,.87)),body.spine),arch:.045,elbows:pair(.55,.25,-.75),feet:pair(.085,.150,toes.z+.02),toes:[[-.1,1.25],[.1,1.25]]};
  const tucked={...ride,hip:vec(.05,.69-.17*slow,mixed(back,front,.38)),collar:plus(vec(.05,.69-.17*slow,mixed(back,front,.38)),unit3(vec(-.10,.02+.14*slow,.80)),body.spine),arch:-.055,pelvis:.55,chest:.28,
    gaze:[mixed(0,ride.gaze[0],.4),.02],hands:pair(.215,deck+.035,.17),elbows:pair(.7,.1,-.6),palms:[[1,0],[1,0]]};
  let p=between2(prone,planted,softly(t,-.3,0));
  p=between2(p,pushed,softly(t,0,.36));
  const rear=softly(t,.26+.10*slow,.56+.12*slow), lead=softly(t,.32+.24*slow,.66+.26*slow);
  p=between2(p,tucked,softly(t,.26,.62+.12*slow),{hands:[0,0],feet:[rear,lead]});
  // Both feet are lifted clear of the deck on the way, one knee can touch down.
  p.feet[0]=plus(p.feet[0],vec(-.05,.075-.03*slow,0),Math.sin(Math.PI*rear));
  p.feet[1]=plus(p.feet[1],vec(.075,.10,0),Math.sin(Math.PI*lead));
  p.knees=[mix3(p.knees[0],vec(-.45,-.35,.8),Math.sin(Math.PI*rear)),mix3(p.knees[1],vec(.75,.2,.6),Math.sin(Math.PI*lead))];
  const rise=softly(t,.58+.14*slow,1.4);
  return between2(p,ride,rise,{hands:[softly(t,.70+.1*slow,1.25),softly(t,.62+.1*slow,1.15)],feet:[1,1].map((_,i)=>[rear,lead][i]>=1 ? rise : 0),gaze:softly(t,.4,.9)});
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
// ---------- on a bodyboard ----------
// The toes in line with the leg, a fin on each of them.
const legLine=(hip,foot)=>Math.PI+Math.atan2(foot.y-hip.y,hip.z-foot.z);
// Which way an elbow points so that it rests on the deck beside the body, `side` -1 or 1. Without the reach it hangs over it.
function elbowRest(shoulder,hand,side) {
  const to=plus(hand,shoulder,-1), far=Math.min(size3(to),.998*(body.upper+body.fore)), axis=unit3(to), along=(body.upper**2-body.fore**2+far*far)/(2*far);
  const across=unit3(cross3(axis,vec(0,-side,0))), up=cross3(across,axis), high=up.y<0 ? scaled(up,-1) : up, round=Math.sqrt(Math.max(1e-9,body.upper**2-along**2));
  const c=Math.max(-1,Math.min(1,(boardKinds.body.deck+.042-shoulder.y-axis.y*along)/(round*high.y)));
  return plus(scaled(high,c),across,Math.sqrt(1-c*c));
}
// Paddling: the chest on the deck, hips and legs behind the tail in the water. The fins beat from the hip all the time.
// Now and then an arm takes a rest with the hand on the nose, never both, and none of them in a sprint.
function kickPose({phase=0,effort=1,sprint=0,skill=1,seed=0,look=0}) {
  const roll=.15*effort*Math.sin(2*Math.PI*(phase+.02)), sway=.014*effort*Math.cos(2*Math.PI*phase), pitch=.17+.03*skill-.04*sprint;
  const hip=vec(-.4*sway,.150,-.585), collar=plus(hip,vec(sway,Math.sin(pitch),Math.cos(pitch)),body.spine);
  const p=pose(hip,collar,{arch:.040,turn:roll,chest:-.08*effort*Math.cos(2*Math.PI*phase),gaze:[look,-.06+.03*Math.sin(2*Math.PI*2*phase+1)]});
  const {shoulders}=bodyOf({...p,hands:pair(.2,.1,.4),elbows:pair(1,0,0),feet:pair(.06,.1,-1.4),knees:pair(0,-1,0)});
  p.hands=[];p.elbows=[];p.palms=[];p.feet=[];p.knees=[];p.toes=[];
  for (const i of [0,1]) {
    const side=2*i-1, at=phase+.5*i, [x,y,z,ex,ey,ez]=strokeAt(at), pull=effort*Math.max(sprint,softly(Math.sin(.19*phase+seed+Math.PI*i),-.75,-.3));
    p.hands.push(mix3(vec(.135*side,.090,.40),plus(shoulders[i],vec((x+.02)*side,y,z)),pull));
    p.elbows.push(mix3(vec(.7*side,-.3,-.4),vec(ex*side,ey,ez),pull));
    p.palms.push([1-pull,strokePull(at)*pull]);
    const kick=2*Math.PI*2.5*phase+Math.PI*i+seed, wide=(.07+.05*effort)*(1+.3*sprint), foot=vec(.085*side,.02+wide*Math.sin(kick),-1.405+.03*Math.cos(kick));
    p.feet.push(foot);
    p.knees.push(vec(.15*side,-1,0));
    // The blade gives way to the water, up on the way down.
    p.toes.push([.08*side,legLine(hip,foot)-.40*Math.cos(kick)]);
  }
  return p;
}
// Waiting: he hangs on the board, the forearms on the deck and the legs down in the water, and kicks slowly.
function hangPose({clock,seed,skill=1,scan=0}) {
  const slow=Math.sin(.31*clock+seed), sway=.015*Math.sin(.53*clock+seed)+.006*Math.sin(1.7*clock+2*seed), low=.02*Math.sin(.21*clock+2*seed);
  const collar=vec(sway,.335-low,-.415), hip=plus(collar,unit3(vec(.05*slow,-.79,-.61+.5*low)),body.spine);
  const p=pose(hip,collar,{arch:.030,chest:-.18*scan,pelvis:.08*slow,gaze:[scan,.02+.05*slow]});
  p.hands=[0,1].map(i=>vec((.115+.02*Math.sin(.17*clock+seed+2*i))*(2*i-1),.085,.005+.02*slow*(2*i-1)));
  const {shoulders}=bodyOf({...p,elbows:p.hands,feet:p.hands,knees:p.hands});
  p.elbows=[0,1].map(i=>elbowRest(shoulders[i],p.hands[i],2*i-1));
  p.palms=[[1,0],[1,0]];
  const beat=(1.9+.3*Math.sin(seed))*clock+.5*Math.sin(.4*clock+seed), wide=.15+.05*Math.sin(.23*clock+seed)+.03*(1-skill);
  p.feet=[0,1].map(i=>{ const a=beat+Math.PI*i; return vec((.12+.02*Math.sin(.7*a))*(2*i-1),hip.y-.745+.04*Math.cos(2*a),hip.z-.13+wide*Math.sin(a)); });
  p.knees=pair(.12,0,1);
  p.toes=p.feet.map((f,i)=>[.15*(2*i-1),legLine(hip,f)-.25-.35*Math.cos(beat+Math.PI*i)]);
  return p;
}
// On the wave, on the belly: the hips on the tail, the head up. The hand on the side of the wave, `way`, holds the corner
// of the nose, the other one the rail across from it, both elbows on the deck.
//   lean   -1 to 1, + to the left: the weight goes to the inner rail, the legs swing out
//   trim   + slides ahead for speed, - back over the tail to stall
//   rough  1 in the foam: the legs come down and apart to keep the balance
function pronePose({way=1,lean=0,trim=0,look=0,skill=1,seed=0,clock=0,rough=0}) {
  const n=(a,b)=>.6*Math.sin(a*clock+seed)+.4*Math.sin(b*clock+2.1*seed), shake=.3+.7*Math.max(rough,1-skill);
  const pitch=.41-.04*trim+.03*n(1.3,2.9)*shake, hip=vec(.045*lean+.012*shake*n(2.7,4.4),.160,-.375+.065*trim);
  const collar=plus(hip,unit3(vec(.13*lean+.04*shake*n(2.3,3.9),Math.sin(pitch),Math.cos(pitch))),body.spine);
  const p=pose(hip,collar,{arch:.045,turn:-.24*lean,pelvis:.10*lean,chest:-.10*way,gaze:[look,-.02+.05*Math.max(0,trim)]});
  const inner=way>0 ? 1 : 0;
  p.hands=[0,1].map(i=>i===inner ? vec(.150*way,.085,.435) : vec(-.283*way,.062,.205));
  const {shoulders}=bodyOf({...p,elbows:p.hands,feet:p.hands,knees:p.hands});
  p.elbows=[0,1].map(i=>elbowRest(shoulders[i],p.hands[i],2*i-1));
  p.palms=[0,1].map(i=>[i===inner ? .85 : .6,0]);
  // Some cross the lifted shins, others let the legs trail over the water. Nobody holds them still.
  const up=(.55+.45*softly(Math.sin(.37*clock+2.3*seed),-.5,.4))*(1-.8*rough)*(.4+.6*skill), crossed=softly(Math.sin(1.7*seed)+.35*Math.sin(.29*clock),-.25,.35)*(1-rough);
  p.feet=[0,1].map(i=>{ const s=2*i-1;
    return vec(mixed(.10+.07*rough,-.045,crossed)*s-.13*lean+.02*n(1.7+.3*i,3.1),.115+.29*up+.045*crossed*s+.03*n(2.1+.4*i,3.6)*(1+rough),hip.z-.825+.12*up); });
  p.knees=pair(.30,-1,0);
  p.toes=p.feet.map((f,i)=>[.08*(2*i-1),legLine(hip,f)+.45*up-.10]);
  return p;
}
// From paddling to riding: one hand after the other goes to its place, and the arms pull the hips onto the tail.
function slideUp(from,to,t) {
  if (t<=-.3) return from;
  if (t>=1.05) return to;
  return between2(from,to,softly(t,-.1,1.05),{hands:[softly(t,-.3,.45),softly(t,-.2,.6)],feet:[softly(t,0,1.05),softly(t,-.1,1)],gaze:softly(t,-.3,.7)});
}
// Under a wave, with the same words as diving(): both hands on the nose, straight arms push it down, one knee pushes the
// tail after it and the other fin kicks up. Then flat along the board again.
function kneeDive(p,{grip,press,kick,duck,knee}) {
  if (!(grip>0)) return p;
  const flat=pose(vec(0,.150,-.47),plus(vec(0,.150,-.47),unit3(vec(0,.16,1)),body.spine),{arch:.03,gaze:[0,.12],hands:pair(.185,.080,.42),elbows:pair(.8,-.1,-.5),palms:[[1,0],[1,0]],
    feet:pair(.07,.10,-1.29),knees:pair(.15,-1,0),toes:[[-.08,3],[.08,3]]});
  const over=pose(vec(0,.47,-.47),plus(vec(0,.47,-.47),unit3(vec(0,.03,1)),body.spine),{arch:-.03,gaze:[0,.55],hands:pair(.185,.080,.42),elbows:pair(.8,.2,-.5),palms:[[1,0],[1,0]],
    feet:[vec(-.08,.75,-1.20),vec(.09,.10,-.86)],knees:[vec(-.15,-1,0),vec(.12,-.5,1)],toes:[[-.08,3.6],[.08,3.1]]});
  const up=Math.max(press,.9*kick), q=between2(flat,over,up,{feet:[kick,Math.max(up,.6*kick)*knee]});
  q.hip=plus(q.hip,vec(0,-.02*duck,0));
  return between2(p,q,grip);
}
// Off a bodyboard he slides over the rail on his side, the arms ahead, and the fins come after.
function slidePose(t,seed) {
  const open=softly(t,.05,.35)*(1-softly(t,.7,1.2)), flail=a=>Math.sin(a*t+seed), hip=vec(0,.19,-.42);
  return pose(hip,plus(hip,unit3(vec(.12*flail(3),.10+.10*open,1)),body.spine),{arch:.05*open-.05*(1-open),chest:.25*flail(4),pelvis:-.15*flail(4),gaze:[.2*flail(2),-.05],
    hands:[0,1].map(i=>{ const s=2*i-1; return vec((.20+.22*open)*s,.20+.12*flail(6-i)*open,.42+.10*flail(5+i)*open); }),elbows:pair(.8,.2,-.5),palms:[[.3,0],[.3,0]],
    feet:[0,1].map(i=>{ const s=2*i-1; return vec((.09+.13*open)*s,.20+.13*flail(6)*s,-1.20+.05*open*flail(4)); }),knees:pair(.3,-1,0),toes:[[-.1,3.1],[.1,3.1]]});
}
// ---------- the first weeks, in the white water ----------
// One lesson after the other: wait beside the board until a bore comes, climb on, let it push, get up or not, and
// wade back out. `t` counts seconds from the bore at the place, `run` is the way in metres that it carries a board
// at the speed `pace`. Learners take one wave in so many that there is time to walk back.
const wadePace=.5, mountTime=3;
function lessonOf(n,wave,{run,pace,skill}) {
  const luck=j=>hashed(5.1*n+.73*wave+j), pop=popTime(skill), ride=run/pace, up=.45+.7*luck(.1);
  // Three in ten stay on the belly, as does everybody without the time to get up.
  const lies=luck(.2)<.3-.6*skill || ride<up+pop+.5, end=lies ? 'prone' : luck(.3)<.62-1.2*skill ? 'fall' : 'step';
  const time=end==='fall' ? Math.min(ride-.2,up+pop*(.62+.5*luck(.4))+2.2*luck(.5)**2) : ride, off={prone:2.4,fall:4.8,step:1.4}[end];
  return {n,wave,up,pop,end,time,off,side:hashed(2.3*n)<.5 ? 1 : -1,crouch:.30+.62*luck(.6)};
}
// How long until the same surfer is ready for another one, without the wait.
const lessonTime=(run,pace)=>run/pace+4.8+3+strideTime(run+4,wadePace,1)+3.4+mountTime+3;
const offsetPose=(p,by)=>({...p,hip:plus(p.hip,by),collar:plus(p.collar,by),hands:p.hands.map(h=>plus(h,by)),feet:p.feet.map(f=>plus(f,by))});
// On foot in the water, the board on `side`, +1 to the left. `depth` of the water, `step` counts strides, `stride` how
// much of a full one. One hand stays on the deck, the other arm keeps the balance, and the head turns to the waves.
function wadePose({depth,side,step=0,stride=0,turned=0,clock=0,seed=0,hop=0}) {
  const swing=Math.sin(2*Math.PI*step), slow=Math.sin(.7*clock+seed), low=.07+.05*stride+.10*hop, bend=.10+.12*stride+.10*Math.max(0,1-depth);
  const hip=vec(.03*stride*Math.cos(2*Math.PI*step)+.015*slow+.05*side*hop,.885-low+.02*Math.abs(swing)*stride,-.04-.08*bend);
  const collar=plus(hip,unit3(vec(-.05*side*stride-.10*side*hop+.02*slow,1,bend)),body.spine), left=1.2*turned;
  const p=pose(hip,collar,{arch:-.012,pelvis:-.28*left+.12*swing*stride,chest:-.55*left-.10*swing*stride,gaze:[Math.max(-1.75,Math.min(1.75,1.45*turned+.18*slow)),.06+.10*stride*(1-Math.abs(turned))]});
  p.hands=[0,1].map(i=>{ const s=2*i-1, near=s===side;
    return near ? vec(.36*s,Math.max(depth,.9*.72+.1*depth)+.09,.16+.03*slow) : vec((.36+.05*slow+.10*hop)*s,Math.max(.92,depth+.18)+.06*Math.sin(1.1*clock+seed)+.12*hop,.16-.10*swing*s*stride); });
  p.elbows=[0,1].map(i=>vec(.8*(2*i-1),-.1,-.6));
  p.palms=[0,1].map(i=>[2*i-1===side ? .9 : .2,0]);
  p.feet=[0,1].map(i=>{ const s=2*i-1, phase=(step+(s>0 ? .75 : .25))%1, on=softly(phase,.5,1);
    return vec((.13+.03*hop)*s,.045+.17*stride*Math.sin(Math.PI*on),.62*stride*(.25-phase+on)+.05*s); });
  p.knees=pair(.2,.1,1);
  p.toes=[0,1].map(i=>[.18*(2*i-1),.15*stride]);
  return p;
}
// Backwards into the shallow water: the seat goes first, then the back and the head, with the feet in the air. Up again
// with both hands on the bottom.
function seatPose(t,seed) {
  const over=softly(t,.05,.62)*(1-softly(t,.85,1.55)), push=softly(t,.95,1.5), reach=1-softly(t,.35,.95), lean=.28+1.15*over, hip=vec(0,0,0);
  const turn=.22*Math.sin(5*t+seed)*(1-push), collar=plus(hip,unit3(vec(.5*turn,Math.cos(lean),-Math.sin(lean))),body.spine);
  return pose(hip,collar,{arch:-.05*over+.01,chest:turn,gaze:[.3*Math.sin(3*t+seed)*(1-push),-.45*over+.25*push],
    hands:[0,1].map(i=>{ const s=2*i-1, u=5.5*t+2.3*i+seed;
      return mix3(plus(collar,vec((.40+.06*Math.sin(u))*s,.24*reach-.06+.09*Math.cos(u),.16+.12*Math.sin(u+1))),vec(.30*s,-.05,-.26-.04*i),push); }),
    elbows:pair(.8,-.2,-.5),palms:[[.2+.9*push,0],[.2+.9*push,0]],
    feet:[0,1].map(i=>vec((.15+.05*over)*(2*i-1),-.05+(.36-.13*i)*over+.05*Math.sin(7*t+2*i)*over,.68-.10*over-.16*push)),knees:pair(.35,1,.4),toes:[[0,-.7+.5*over],[0,-.6+.6*over]]});
}
// Treading water beside the board, chin just clear of it: the hip hangs under the collar, the arms scull.
function floatPose(clock,seed) {
  const a=2.6*clock+seed, hip=vec(0,-.62,-.05), kick=.12;
  return pose(hip,plus(hip,unit3(vec(.03*Math.sin(a),1,.16)),body.spine),{arch:.01,gaze:[.3*Math.sin(.7*clock+seed),-.12],
    hands:[0,1].map(i=>vec((.40+.09*Math.sin(a+i))*(2*i-1),-.16+.03*Math.cos(a+i),.22+.06*Math.cos(a+i))),elbows:pair(.6,-.5,-.5),palms:[[.8,.2],[.8,.2]],
    feet:[0,1].map(i=>vec(.14*(2*i-1),-1.38+kick*Math.sin(a+Math.PI*i),-.10+kick*Math.cos(a+Math.PI*i))),knees:pair(.3,0,1),toes:[[0,.9],[0,.9]]});
}
// ---------- the leash, and the board without its surfer ----------
// Metres of cord between the back ankle and the tail, on a bodyboard between the upper arm and the board, and from the middle of the board to its tail.
const leashOf={short:1.8,mid:2.1,soft:2.4,long:2.7,body:1.5}, tailOf=({hull,long})=>({round:1.22,body:.52}[hull] ?? .96)*long;
// The end of the cord, no further from the ankle than it is long.
function tethered(ankle,end,length) {
  const to=plus(end,ankle,-1), far=size3(to);
  return far>length ? plus(ankle,to,length/far) : end;
}
// The cord in `bits` pieces: straight when it is tight, else a bow of the same length that hangs towards `hang`.
function cordOf(a,b,length,bits,hang) {
  const to=plus(b,a,-1), far=size3(to), tight=Math.min(1,far/length), sag=.5*length*Math.sqrt(1-tight*tight)*(1-.134*tight), along=unit3(to);
  // Square to the line between the ends, or it would only be a line with a hook.
  const way=unit3(plus(hang,along,-inner3(hang,along)*Math.min(1,4*tight)));
  return Array.from({length:bits+1},(_,j)=>{ const u=j/bits; return plus(mix3(a,b,u),way,4*sag*u*(1-u)); });
}
// On a wave it trails behind the tail as a narrow loop. `bend` moves the end of the loop to the side, `drop` lets it hang.
function trailOf(a,b,length,bits,bend,drop=.2) {
  return Array.from({length:bits+1},(_,j)=>{ const u=j/bits, far=.36*length*4*u*(1-u); return plus(mix3(a,b,u),vec(bend*far+.09*Math.sin(2*Math.PI*u),-drop*far,-far)); });
}
// The share of the paddlers caught by a breaking wave of this height who lose the board to it.
const losesBoard=({skill,kind},height)=>(.01+.99*(1-skill)**1.6)*(.18+.72*softly(height,.7,2.3))*({long:1.35,soft:1.35,mid:1}[kind] ?? .75);
// Without the board: up again after `up` seconds, then a look round, the leash hand over hand, the rail, and back on.
// It all goes quicker when the next wave leaves less `room`. `pace` tells how much, 1 without a hurry.
function apartOf({kind},{cause,side,flips,up,room}) {
  const length=leashOf[kind], pulls=Math.round(length/.5), all=4+.5*pulls, pace=Math.min(1,(room-up)/all), at=s=>up+pace*s, hauled=1.1+.5*pulls;
  return {cause,side,flips,up,pace,length,pulls,tail:tailOf(boardKinds[kind]),from:cause==='bail' ? -1.75 : cause==='held' ? -.35 : 0,
    turn:[at(.6),at(1.2)],pull:[at(1.1),at(hauled)],grab:[at(hauled),at(hauled+1.25)],climb:[at(hauled+1.2),at(all)],end:at(all)};
}
// How a ride ends in the water. At the takeoff the nose digs in, later the rail catches, and now and then the weight
// is too far back and the board shoots away.
function spillOf(who,{wave,way,early,height,room}) {
  const luck=j=>hashed(3.1*who.n+2.7*wave+j), pick=luck(.1), cause=early ? (pick<.72 ? 'dig' : pick<.88 ? 'back' : 'rail') : pick<.45 ? 'rail' : pick<.68 ? 'back' : 'dig';
  // Most go down the face. A goofy foot is drawn mirrored.
  return apartOf(who,{cause,side:(luck(.3)<.7 ? -way : way)*(who.goofy ? -1 : 1),flips:luck(.5)<.5,up:1.8+(.5+.6*luck(.7))*softly(height,.8,2.4),room});
}
// The half second before it, `u` from 0 to 1: the weight is where it should not be and the arms fly up. With the nose under
// water the board stops and he goes on over it.
function losing(p,{cause,side},u) {
  if (!(u>0)) return p;
  const by={dig:vec(0,-.10,.30),back:vec(0,-.04,-.26),rail:vec(.26*side,-.06,.04)}[cause];
  return {...p,hip:plus(p.hip,by,.35*u),collar:plus(p.collar,by,u),hands:p.hands.map((h,i)=>plus(plus(h,by,.8*u),vec(.12*(2*i-1),.26,.10),u)),gaze:[p.gaze[0]*(1-.5*u),mixed(p.gaze[1],.35,u)]};
}
// How far the nose points down by then, and how soon the board comes to a stop.
const noseDown={dig:.42,back:-.22,rail:.05}, runsOn={dig:.05,back:.35,rail:.35};
// Where body and board are `e` seconds after the wave or the fall, in the frame of the board that he left and will
// climb onto again. Turns are pitch, yaw and roll. In a fall the board runs ahead, a wave takes it back to the beach.
const spillBody={dig:{x:.30,z:2.1,pitch:2.2,roll:-.35},back:{x:.3,z:-.7,pitch:-1.15,roll:-.4},rail:{x:1.3,z:.5,pitch:.4,roll:-1.35}};
function apartAt(e,{cause,side,flips,up,length,tail,from,turn,pull,pulls,grab,climb}) {
  const caught=cause==='bail' || cause==='held', afloat=softly(e,up-.95,up), near=softly(e,...grab), on=softly(e,...climb), turned=softly(e,...turn), bump=(a,b)=>Math.sin(Math.PI*softly(e,a,b));
  // One hand after the other, and the board comes with each pull.
  const beat=(e-pull[0])/(pull[1]-pull[0])*pulls, hauled=Math.min(pulls,Math.max(0,Math.floor(beat)+softly(beat-Math.floor(beat),0,.8)))/pulls;
  const haul=softly(e,pull[0]-.3,pull[0]+.05)*(1-softly(e,pull[1]-.05,pull[1]+.35)), slack=.95*Math.sqrt(length*length-1.9);
  const out={caught,afloat,near,on,haul,beat,wipe:softly(e,up,up+.3)*(1-softly(e,turn[0],turn[1])),look:softly(e,up-.1,up+.3)*(1-softly(e,turn[0],turn[1]))};
  let body, spin, end, tip;
  if (caught) {
    // Over the rail first, then down. Whoever holds on is torn off.
    const quick=cause==='bail' ? 1.1 : .5, beside=softly(e,from,from+.65*quick), below=softly(e,from+.4*quick,from+1.25*quick)*(1-afloat);
    out.swim=softly(e,from+.1*quick,from+quick);
    body=vec(.5*side*beside,-1.1*below,0);
    spin=[.65*bump(from+.3*quick,from+1.4*quick),-.92*Math.PI*side*turned*(1-near),side*(cause==='bail' ? .4 : 1.3)*bump(from+.4*quick,up-.3)];
    // The foam takes the board until the leash holds the tail. There it stands on its tail over the diver, or flips.
    const taken=softly(e,Math.max(from,-.45),.4), settled=softly(e,up-.8,up+.3), stands=(flips ? .25 : 1)*softly(e,.2,.65)*(1-settled);
    end=vec(.5*side*taken,-.45*stands,mixed(mixed(-tail,-tail-length-1,taken),-slack,settled));
    tip=[(-1.2+.10*Math.sin(7*e))*stands,-Math.PI*side*softly(e,.05,1),(flips ? 2*Math.PI*side*softly(e,.05,.95) : .3*Math.sin(5*e)*stands)-.22*side*bump(from,from+quick)];
  } else {
    const {x,z,pitch,roll}=spillBody[cause], go=softly(e,0,cause==='rail' ? .6 : .85), back=softly(e,up,grab[0]), spun=(1-afloat)*softly(e,.05,cause==='back' ? .75 : 1.15), rise=cause==='dig' ? 1.9 : .9, air=e<.72 ? rise*e-(rise+.9)*e*e/.72 : -.648;
    out.swim=0;
    body=vec(side*mixed(x*go,.5,back),mixed(air-.55*softly(e,.6,1.1),0,afloat),z*go*(1-back));
    spin=[pitch*spun,0,side*roll*spun];
    const dug=cause==='dig' ? softly(e,0,.22)*(1-softly(e,.3,.75)) : 0, start={dig:.5,back:0,rail:.2}[cause], shot=softly(e,start,start+{dig:1.1,back:.7,rail:1}[cause]), settled=softly(e,up-.6,up+.4);
    const hop={dig:.9,back:.15,rail:.35}[cause]*bump(Math.max(0,start-.15),start+.75);
    end=vec(mixed(0,body.x,shot)-side*(cause==='dig' ? .8 : .1)*Math.sin(Math.PI*shot),hop+.6*dug,mixed(-tail,body.z+mixed(slack+.7,slack,settled),shot));
    tip=[.95*dug-(cause==='back' ? .5*softly(e,0,.18)*(1-softly(e,.4,.95)) : 0),.4*side*bump(.2,up),cause==='back' && !flips ? .4*side*bump(.1,.9) : 2*Math.PI*side*softly(e,start+(cause==='back' ? .35 : -.1),start+(cause==='back' ? 1.3 : .85))];
  }
  // Pulled in, tail first, and then turned until it lies beside him with the nose out.
  end=mix3(end,vec(body.x,0,caught ? -.5 : .5),hauled);
  const [a,b,c]=tip, middle=plus(end,vec(Math.sin(b)*Math.cos(a),-Math.sin(a),Math.cos(b)*Math.cos(a)),tail);
  out.board=middle; out.tip=[a,b*(1-near),c];
  if (near>0) {
    const way=mixed(caught ? -Math.PI*side : 0,-.5*Math.PI*side,near), far=mixed(.5+tail,.5,near);
    out.board=vec(.5*side+far*Math.sin(way),0,far*Math.cos(way));
  }
  body.x*=1-on;
  return {...out,body,spin};
}
// Flat under the wave, the hands over the head.
function swimPose(e,seed) {
  const hip=vec(0,.10,-.20), kick=i=>.09*Math.sin(5*e+seed+Math.PI*i);
  return pose(hip,plus(hip,unit3(vec(0,-.04,1)),body.spine),{arch:.01,gaze:[0,.35],hands:pair(.09,.17,.62),elbows:pair(.9,.1,.5),palms:[[.6,0],[.6,0]],
    feet:[0,1].map(i=>vec(.11*(2*i-1),.08+kick(i),-1.03)),knees:pair(.2,-1,0),toes:[[-.1,2.7],[.1,2.7]]});
}
// Upright in the water beside or behind the board. `side` tells where the board will be, `beat` counts the pulls.
function fetchPose(e,clock,seed,{wipe,look,haul,beat,near},side,back) {
  const p=floatPose(clock,seed);
  p.gaze=[p.gaze[0]+back*look,p.gaze[1]];
  p.hands[0]=mix3(p.hands[0],vec(-.05+.05*Math.sin(9*e),.17,.14),wipe);
  p.elbows[0]=mix3(p.elbows[0],vec(-.7,-.5,.3),wipe);
  p.hands=p.hands.map((h,i)=>{
    // Far along the cord, to the chest, and over the other hand again.
    const f=(.5*beat+.5*i)%1, u=f<0 ? f+1 : f, held=1-softly(u,.5,.98), drawn=softly(u,0,.42);
    return mix3(mix3(h,vec(.05*(2*i-1),.03+.12*(1-held)*softly(u,.5,.7)-.05*drawn,.14+.38*(1-drawn*held)),haul),vec(-.46*side,.12,.24*(2*i-1)*side+.02),near);
  });
  p.palms=p.palms.map(([a,b])=>[a*(1-haul),b*(1-haul)]);
  return p;
}
// The same pose for the other foot in front.
function flipped(p) {
  const over=v=>vec(-v.x,v.y,v.z), both=list=>[over(list[1]),over(list[0])];
  return {...p,hip:over(p.hip),collar:over(p.collar),pelvis:-p.pelvis,chest:-p.chest,turn:-p.turn,gaze:[-p.gaze[0],p.gaze[1]],hands:both(p.hands),elbows:both(p.elbows),
    palms:[p.palms[1],p.palms[0]],feet:both(p.feet),knees:both(p.knees),toes:[1,0].map(i=>[-p.toes[i][0],p.toes[i][1]])};
}
