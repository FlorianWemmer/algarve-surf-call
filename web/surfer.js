import {hashed, strideTime, turnTo} from './shore.js';
// Who surfs, how a wave is ridden and how a body moves. Pure functions of numbers, so a jump in time shows the same picture.
const softly=(v,a,b)=>{ const u=Math.min(1,Math.max(0,(v-a)/(b-a))); return u*u*(3-2*u); };

// ---------- people ----------
// Boards: length and width against the drawn hull, the ankles from the middle and the deck in metres, and how deep the
// board lies under a surfer against a shortboard (`low`).
const boardKinds={
  short:{hull:'short',low:1,long:.97,wide:1,back:-.60,front:.05,deck:.045},
  mid:{hull:'short',low:.7,long:1.17,wide:1.08,back:-.56,front:.12,deck:.046},
  long:{hull:'round',low:.5,long:1.15,wide:.98,back:-.50,front:.20,deck:.044},
  soft:{hull:'round',low:.5,long:1,wide:1,back:-.46,front:.20,deck:.050},
  body:{hull:'body',long:1,wide:1,deck:.0585}};
// A longboard needs room for the nose on the drop. Allow two metres of run per metre of rise and no pitching lip.
const faceRun=(height,steep)=>3.6*Math.sqrt(Math.max(.7,height))*steep;
const longboardWave=(height,steep=1,throws=false)=>!throws && height<=1.6 && faceRun(height,steep)>=2*height;
// Everybody on a bodyboard has the same build, black suit and yellow board.
const regular={female:false,goofy:false,kind:'body',size:1,build:1.4,hair:null,suit:0,paint:0};
// Skill runs from 0, the first week, to 1. A big day keeps learners ashore.
function surferOf(n,face,learner=false,steep=1) {
  const h=j=>hashed(7.31*n+j);
  // Spread evenly, so that a handful of people is as mixed as a crowd.
  const even=step=>(.5+step*n)%1;
  const big=softly(face,.9,2.1), r=even(.75487766), female=even(.56984029)<(learner ? .5 : .42), pick=h(.57);
  const skill=learner ? .04+.18*r : r<.15*(1-big) ? .26+.12*h(.71) : r<.62-.30*big ? .45+.2*h(.71) : .74+.26*h(.71);
  const tone=Math.floor(6*h(.37)), seed=6.283*h(.07);
  // Four in ten lie on a bodyboard.
  if (!learner && even(.31662479)<.4) return {n,skill,...regular,tone,seed};
  const long=longboardWave(face,steep);
  const kind=learner ? 'soft' : skill<.4 ? (pick<.65 ? 'soft' : 'mid') : skill<.7 ? (pick<.45 ? 'mid' : long && pick<.80-.3*big ? 'long' : 'short') : long && pick<.14*(1-big) ? 'long' : pick<.24 ? 'mid' : 'short';
  return {n,skill,female,goofy:h(.41)<.35,kind,size:female ? .915+.055*h(.83) : .965+.075*h(.83),build:2*h(.97)-1,
    hair:female ? ['tail','tail','plait','knot','loose'][Math.floor(5*h(.63))] : h(.63)<.15 ? (h(.77)<.5 ? 'knot' : 'loose') : null,
    tone,suit:Math.floor(8*h(.47)),paint:Math.floor(8*h(.53)),seed};
}

// ---------- the line on a wave ----------
// When the crest turns white at each place along the beach, in seconds from its arrival in the middle. `white(x,t)` is
// the foam on the crest, 0 to 1. A place without foam by the end stays open: Infinity.
const lineStep=5, lineFrom=-5, lineTo=11;
function foamFront(white) {
  const kept=new Map(), solve=i=>{
    // Hardly ever far from the time of the place beside it: look there first.
    const beside=kept.get(i-1) ?? kept.get(i+1), foamy=t=>white(i*lineStep,t)>=.5;
    let a=lineFrom, b=null;
    if (beside>a+1 && beside<lineTo-1 && !foamy(beside-1) && foamy(beside+1)) { a=beside-1; b=beside+1; }
    else {
      if (foamy(a)) return a;
      for (let t=a+1;t<=lineTo;t++) { if (foamy(t)) { b=t; break; } a=t; }
      if (b===null) return Infinity;
    }
    for (let j=0;j<4;j++) { const m=.5*(a+b); if (foamy(m)) b=m; else a=m; }
    return b;
  };
  const at=i=>{ if (!kept.has(i)) kept.set(i,solve(i)); return kept.get(i); };
  return {at,time(x) {
    const f=x/lineStep, i=Math.floor(f), u=f-i, a=at(i), b=at(i+1);
    return Number.isFinite(a+b) ? a+(b-a)*u : u<.5 ? a : b;
  }};
}
// Where a wave is caught, best first: just ahead of the foam, where it is slow enough to stay ahead. `fast` is the speed
// still possible.
function takeoffs(front,{reach=45,ways=[1,-1],fast=7}) {
  const found=[], most=Math.floor(reach/lineStep), quick=lineStep/fast;
  for (let i=-most;i<=most;i++) for (const way of ways) {
    const t=front.at(i), step=j=>front.at(i+way*j)-front.at(i+way*(j-1));
    if (!Number.isFinite(t) || t<=lineFrom || step(1)<.6*quick) continue;
    // Right on the peak only when the foam leaves it slowly.
    if (step(0)<-.1 && step(1)<=1.6) continue;
    let top=0;
    while (top<4 && front.at(i-way*(top+1))<front.at(i-way*top)-.02) top++;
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
  const worth=s=>Math.min(9,s.open)-Math.abs(s.x)/20;
  return found.sort((a,b)=>worth(b)-worth(a));
}
// A wave that shuts down everywhere is taken where it leaves the most time to get up.
function closeout(front,{ways=[1,-1]}) {
  let best=null, most=-Infinity;
  for (let i=-3;i<=3;i++) for (const way of ways) {
    const t=front.at(i), before=t-front.at(i-way), after=front.at(i+2*way)-t, worth=after-Math.abs(i*lineStep)/40;
    if (Number.isFinite(t) && t>lineFrom && before>-.1 && after>.1 && worth>most) { most=worth; best={x:i*lineStep+2*way,way,time:t,open:0,peak:i*lineStep,shut:true}; }
  }
  return best;
}
// The speed along the wave, in metres per second, that the push of a face of this height keeps up at its foot. Higher up
// gravity has taken its share. With the speed of the wave it makes 6 to 9 over the ground (GPS, Barlow 2013).
const lineSpeed=(height,skill)=>(1.05+.70*skill)*Math.sqrt(9.81*Math.max(.3,height));
// The smallest face that carries somebody along, in metres. On a big day, `face`, nobody paddles for the small ones.
const leastWave=({kind},face)=>Math.max({short:1.05,mid:.90,body:.85}[kind] ?? .80,.65*face);
const turnSpeed=(height,hard)=>Math.max(3.5+1.2*hard,(1.16+.26*hard)*Math.sqrt(9.81*height));
// Metres per second through the water below which a board no longer planes and sinks.
const planes={short:3,mid:2.75,long:2.5,soft:2.5,body:1.5};
// Speed squared that the whole face gives on the way down and takes on the way up.
const fallOf=height=>2*9.81*.85*height;
const rideStep=.05, popTime=skill=>1.8-1.15*softly(skill,.05,.6), slideTime=.7;
// The water on the face climbs: fast at the foot, hardly under the lip. The nose points the way the board moves over this
// water, not over the ground.
const climbing=(lift,speed)=>speed*(.54-.44*Math.min(1,Math.max(0,lift)));
// A ride is a chain of legs, [name, least seconds, lift at its end, share of his speed that goes along the beach there,
// how much less of it in between].
const inSteps=seconds=>rideStep*Math.max(4,Math.round(seconds/rideStep));
// One ride in steps of rideStep. Time 0 is the start of the pop-up, `start` the same moment on the clock of the wave.
// `x` runs along the beach, `lead` is how far the board is ahead of the crest, `lift` how high it is on the face: 0 at the
// foot, 1 at the lip. `crest(x,t)` gives the height.
// Seen from the wave the face stands still and gravity does all the work: `power`, his speed squared at the foot, pays for
// every metre he climbs. The push of the wave restores it, turns use it up.
function rideLine(front,crest,{x:peak,way,time,open},who,{speed,room=()=>true,steep=1}) {
  const {skill}=who, lies=who.kind==='body', pop=lies ? slideTime : popTime(skill), high=lies ? .94 : .88, out=[], least=planes[who.kind];
  // On the feet, or nearly, when the foam reaches the place of the takeoff. Who lies goes a little later, but is on his way before the foam.
  const start=time-(lies ? .30+.55*skill : .40+.75*skill)*Math.min(1,.4+open/3), at0=crest(peak,start), most=faceRun(at0.height,steep);
  if (who.kind==='long' && !longboardWave(at0.height,steep)) return null;
  const leadAt=lift=>most*(1-.86*lift), size=Math.hypot(most,at0.height)/most;
  const luck=j=>hashed(3.7*who.n+1.31*Math.round(peak)+.17*Math.round(10*time)+j);
  const risk=(.44*(1-skill)**1.2+.07)*(.8+.4*softly(at0.height,.8,2.2))*(lies ? .7 : 1);
  const slip=luck(.3)<risk ? (luck(.5)<.55 ? pop*(.62+.75*luck(.6)) : pop+1+4*luck(.7)) : Infinity;
  const flair=softly(skill,.16,.76)*({long:.70,mid:.85,body:.60}[who.kind] ?? 1), slow=Math.min(1.5,Math.max(.9,(at0.height/1.3)**.4))*(1+.55*(1-flair));
  const foot=.30+.05*(1-flair), lip=.94-.42*(1-flair);
  const topSpeed=()=>lineSpeed(face,skill)*(lies ? .88 : 1), flat=.8*leastWave(who,0);
  let t=0, end, exit, lost=0, slower=0, tilt=0, face=at0.height, top=topSpeed(), now={x:peak,lift:high,share:1,v:0,down:0,turned:0,d:at0.d,power:fallOf(face)*high+(.5+.9*skill)**2};
  const freeAt=({power},lift)=>Math.sqrt(Math.max(.04,power-fallOf(face)*lift));
  // No higher than his speed carries him, and no faster than gravity pulls him down.
  const begun=(from,[name,seconds,lift,share,...rest])=>{
    if (name==='wait') return [name,seconds,lift,share,...rest];
    const to=Math.min(lift,Math.max(.25,(from.power-(name==='up' ? .8 : 1)*(least/Math.max(.5,share))**2)/fallOf(face))), far=size*(leadAt(to)-leadAt(from.lift)), free=freeAt(from,.5*(from.lift+to));
    return [name,Math.max(seconds,1.5*Math.abs(far)/(far>0 ? .8*free : Math.max(.5,share*free*free/(2*speed)))),to,share,...rest];
  };
  // Climbing costs way toward the beach. He climbs only as fast as his speed along the crest, which may come in at an angle,
  // `tilt`, makes up for: over the ground he stays as fast as the wave.
  const moved=(s,from,[,,lift,share,dip=0],u,dt)=>{
    const e=u*u*(3-2*u), part=from.share+(share-from.share)*e-dip*Math.sin(Math.PI*u)**2, spare=(part*freeAt(s,s.lift)-speed*tilt)**2-.06*speed*speed;
    const climb=Math.max(0,spare)/(speed+Math.sqrt(Math.max(0,speed*speed+((part*size)**2-1)*spare))), to=Math.min(from.lift+(lift-from.lift)*e,s.lift+climb*dt/(.86*most));
    const free=freeAt(s,to), down=size*(leadAt(to)-leadAt(s.lift))/dt, v=part*Math.sqrt(Math.max(.1*free*free,free*free-down*down)), turned=Math.atan2(down,v);
    const power=s.power+dt*(top*top-s.power)/1.8-.05*s.power*Math.abs(Math.atan2(Math.sin(turned-s.turned),Math.cos(turned-s.turned)));
    return {x:s.x+way*.5*(s.v+v)*dt,d:s.d,lift:to,share:part,v,down,turned,power};
  };
  const through=s=>Math.hypot(s.v,climbing(s.lift,speed)+s.down);
  // Seconds until the foam is at a place, metres back to it, and how long he could stay ahead of it from there.
  const foamIn=(x,t)=>front.time(x)-start-t;
  const behind=(x,t)=>{ let d=0; while (d<14 && foamIn(x-way*d,t)>0) d++; return d; };
  const left=(x,t)=>Math.max(...[-.25,.15,.5,.9].map(u=>{ let s=0; while (s<3 && foamIn(x+way*u*.85*top*s,t+s)>.12) s+=.25; return s; }));
  let last='', turns=0, was=.6, stake=0;
  // The move worth the most of all that are possible from here: ahead of the foam, with somewhere to go, and not the same
  // one again.
  const plan=()=>{
    const {x,lift,power}=now, far=behind(x,t), u=j=>luck(2.3+1.7*turns+j), all=[], low=lift<.5*(foot+lip), fast=freeAt(now,.5);
    const spare=hard=>Math.sqrt(power)-turnSpeed(face,hard);
    // `hard` goes from a wide round carve to a snap.
    const depth=foot+.05*u(.2), up=(go,hard)=>['up',(.92-.26*hard)*slow,lip-(.04+.12*(1-hard))*flair*u(.1),go*(1-.06*hard),.05*flair];
    const down=(go,hard)=>[['down',(.92-.26*hard)*slow,depth+.08*(1-hard),.95*go,(.12+.5*hard)*flair],['low',(.22+.16*hard+.26*u(.6))*slow,depth+.05*(1-hard),go]];
    const add=(kind,worth,...legs)=>{ const c={kind,worth:worth+.6*u(all.length+.37),legs}; all.push(c); return c; };
    const again=(kind,cost)=>last===kind ? cost : 0;
    for (const [go,bite] of [[.8,1],[.9,1],[1,.5],[1,.1]]) {
      const hard=bite*softly(flair,.3,.9);
      if (spare(hard)<0) continue;
      add('turn',(.66+.25*hard)*flair-(last==='turn' ? .5 : .15)*flair*(1-Math.abs(hard-was)),...(low ? [] : down(go,hard)),up(go,hard)).hard=hard;
    }
    add('race',.5-.35*flair-again('race',.5),low ? ['up',.75*slow,.45+.12*flair,1] : ['low',.6*slow,foot+.04,1]);
    if (low) add('race',.2-.35*flair,['low',.5*slow,foot+.04,1]);
    else {
      if (flair>.7 && spare(.6)>0) add('pocket',.35*flair-again('pocket',.8),['down',.66*slow,.34,.9,.1],up(.9,.6));
      const back=Math.min(.5,Math.max(.25,(far-1.5)/(1.05*slow*fast)));
      if (skill>.7 && spare(0)>0) add('cutback',flair*(1.7*softly(far,2.5,7)-.3)-again('cutback',1.3),['cut',1.2*slow,.40,-back],['back',.4*slow,.34,-back],['off',1.2*slow,.26,1]);
      const pulse=[['press',.44*slow,.36,1],['rise',.44*slow,.50,1]];
      if (flair>.25) for (const more of [[],pulse]) add('pump',(.85+.5*(spare(.5)<0))*flair-again('pump',.4),...pulse,...pulse,...more);
      if (flair>.7 && !lies && spare(.3)>0) add('floater',.2,['mount',.45*slow,.985,.95],['float',.55*slow,.97,.9],['down',.75*slow,foot+.05,.9]);
    }
    // Slower, where the foam is far: the face is good only close to it.
    for (const share of [.8+.2*u(.6),.55]) add('trim',.7-.45*flair-again('trim',.2),['hold',(.9+.7*u(.4))*slow,.36+.12*u(.5)-.08*(1-flair),share]);
    for (const c of all) {
      let s=now, when=t, near=9, weak=9;
      for (const wanted of c.legs) {
        const from=s, leg=begun(from,wanted), [name,seconds]=leg, n=Math.ceil(seconds/.1), over=name==='float' || name==='mount' ? .7 : 0;
        for (let i=1;i<=n;i++) {
          s=moved(s,from,leg,i/n,seconds/n);
          near=Math.min(near,foamIn(s.x,when+i*seconds/n)+over);
          weak=Math.min(weak,through(s));
        }
        when+=seconds;
      }
      c.near=near;
      c.worth+=.9*Math.min(2,left(s.x,when))-5*Math.max(0,.3-Math.max(near,-.5))-.05*Math.max(0,behind(s.x,when)-6)-.6*Math.max(0,Math.min(4,foamIn(s.x,when))-1);
      if (c.kind==='floater' && near>.9) c.worth-=2;
      // Nobody good spends the last of his speed on a turn. A cutback has to slow down.
      if (c.kind!=='cutback') c.worth-=4*skill*Math.max(0,least+.2-weak);
    }
    const best=all.reduce((a,b)=>b.worth>a.worth ? b : a);
    // A hard turn close to the speed it needs goes wrong most often.
    stake=best.kind==='turn' ? .01+.06*best.hard+.10*Math.max(0,1-spare(best.hard)/.8)*(1-.5*skill) : 0;
    was=best.hard ?? .6; last=best.kind; turns++;
    return best;
  };
  const legs=[], queue=[['wait',.25*pop,high,1],['down',.75*pop+.5,foot+.04+.08*(1-skill),1],['low',(.18+.32*luck(.75))*flair,foot+.03,1]];
  let from=now, leg=null, leaves=false, shut=false, sunk=false;
  const enter=wanted=>{
    from=now;
    leg=begun(from,wanted);
    leg[1]=inSteps(leg[1]);
    legs.push({name:leg[0],from:t,to:t+leg[1]});
  };
  const next=()=>{
    if (!queue.length) {
      if (shut) return false;
      const rising=leg[0]==='up', best=leaves ? null : plan();
      if (best && best.near>=.4*flair-.6) queue.push(...best.legs);
      else {
        // Over the back of the wave at the next lip. Somebody good may still hit the lip and go straight in from there.
        if (rising && !(flair>.5 && foamIn(now.x,t)<1 && luck(.85)<.35)) return false;
        leaves=true;
        if (!lies && !rising && luck(.95)<.22) { sunk=true; return false; }
        if (rising) { shut=true; queue.push(['down',.72*slow,foot,.7]); }
        else queue.push(...best?.legs ?? [['up',.8*slow,lip,.9]]);
      }
    }
    enter(queue.shift());
    return true;
  };
  next();
  out.push(now);
  while (t<26) {
    const part=legs.at(-1), u=Math.min(1,(t+rideStep-part.from)/leg[1]);
    const before=now;
    now=moved(before,from,leg,u,rideStep);
    t+=rideStep;
    out.push(now);
    const {x,lift}=now, clock=start+t, foam=front.time(x), atLip=part.name==='up' && u>=1, step=way*(x-before.x);
    ({d:now.d,height:face}=crest(x,clock));
    if (step>.1) tilt+=.15*(Math.min(.7,Math.max(-.7,(now.d-before.d+speed*rideStep)/step))-tilt);
    top=topSpeed();
    lost=foam<clock-.12 && part.name!=='float' ? lost+rideStep : 0;
    // Too slow to plane, or overtaken by the wave: the board sinks under him.
    const old=out[Math.max(0,out.length-7)], ground=Math.hypot(x-old.x,leadAt(lift)-now.d-leadAt(old.lift)+old.d)/(rideStep*Math.min(6,out.length-1));
    slower=t>pop && ground<speed ? slower+4*rideStep : t>pop+.4 && through(now)<least ? slower+rideStep : 0;
    // Whoever is good falls where he tries the most, in the turn at the lip.
    if (t>=slip && (flair<.5 || t<pop+.9 || atLip || t>slip+2) || atLip && stake && luck(.45+1.3*turns)<stake) { end='fall'; break; }
    // The foam throws off whoever stands three times as often as somebody who lies.
    if (lost>.25+.5*skill && t>.5*pop) { end=luck(.2)<(.70-.50*skill)*(lies ? .3 : 1) ? 'fall' : 'caught'; break; }
    // On his feet he gets along on less than he needs to catch a wave, but not where the face is flat.
    if (face<flat || !room(x,clock)) { end='off'; break; }
    if (t>7+9*skill+4*luck(.8)) leaves=true;
    if (slower>1) { sunk=true; end='over'; break; }
    if (u>=1-1e-6 ? !next() : leaves && !shut && lift>.8 && part.name!=='up') { end=shut ? 'caught' : 'over'; break; }
  }
  // Nearly every ride ends in the water. A kick out over the back of the wave is rare, a few let the foam carry them in,
  // the rest get off. On a bodyboard all of it goes lying down.
  if (end!=='fall') {
    const early=t<pop+.3;
    if (lies) end=end==='caught' || early ? 'straight' : 'kick';
    else if (early && (t<pop || luck(.4)<.3)) end=luck(.45)<.35 ? 'straight' : 'fall';
    else if (end==='over' && !sunk && skill>.6 && luck(.4)<.10) end='kick';
    else if (end==='caught' && luck(.4)<.2) end='straight';
    else { exit=sunk ? 'sit' : end==='over' && skill>.35 ? 'dive' : 'hop'; end='off'; }
  }
  // Where the nose points, yaw, and the speed over the water, pace, as means over a few tenths of a second.
  const n=out.length-1;
  const mean=(list,i,reach)=>{ let sum=0, all=0; for (let j=-Math.ceil(reach);j<=Math.ceil(reach);j++) { const w=1+Math.cos(Math.PI*j/(reach+1)); sum+=w*list[Math.max(0,Math.min(n,i+j))]; all+=w; } return sum/all; };
  for (const p of out) p.lead=leadAt(p.lift);
  const rate=(k,i)=>{ const a=Math.max(0,i-1), b=Math.min(n,i+1); return (out[b][k]-out[a][k])/(rideStep*(b-a)); };
  const along=out.map((_,i)=>way*rate('x',i)), ashore=out.map((p,i)=>{
    const c=climbing(p.lift,speed), fresh=softly(i*rideStep,.2*pop,pop+.4);
    return speed+(c-speed)*fresh+size*rate('lead',i);
  });
  // Keep the same steering interval through the whole arc, including the lip.
  const reach=9+4*(1-flair), moving=out.map((_,i)=>[mean(along,i,2),mean(ashore,i,2)]), turned=moving.map(v=>Math.atan2(...v));
  // Average across the angle seam without steering a full circle.
  for (let i=1;i<=n;i++) turned[i]=turned[i-1]+turnTo(turned[i-1],turned[i]);
  out.forEach((p,i)=>{ p.yaw=way*mean(turned,i,reach); p.pace=Math.hypot(...moving[i]); });
  return {start,way,pop,end,exit,time:t,most,points:out,height:at0.height,moves:movesOf(legs,out,way,pop,t)};
}
// The moves in order. A turn reaches from the middle of one leg to the middle of the next. `peak` is the moment of the
// hardest pressure, `power` the sideways push there, 1 from two g, `swing` how far the nose comes round toward the lip.
const legMoves={wait:[],down:['top','bottom'],up:['bottom','top'],low:['bottom'],off:['bottom'],cut:['cutback'],back:['cutback'],press:['pump'],rise:['bottom']};
function movesOf(legs,points,way,pop,time) {
  const found=[], add=(kind,from,to)=>{
    const last=found.at(-1);
    to=Math.min(to,time);
    if (from<pop-.35 || to-from<.1) return;
    // A cutback begins at the lip, as the same turn.
    const goesOn=last && Math.abs(last.to-from)<.01 && (last.kind===kind && kind!=='pump' || last.kind==='top' && kind==='cutback');
    if (goesOn) Object.assign(last,{kind,to});
    else found.push({kind,from,to});
  };
  for (const {name,from,to} of legs) {
    const last=found.at(-1), [first,second]=legMoves[name] ?? ['trim'], middle=.5*(from+to);
    if (name==='rise' && last?.kind==='pump') last.to=Math.min(to,time);
    else if (first) add(first,from,second ? middle : to);
    if (second) add(second,middle,to);
  }
  const at=t=>Math.min(points.length-1,Math.max(0,Math.round(t/rideStep)));
  for (const m of found) {
    const a=at(m.from), b=at(m.to);
    let push=-1, peak=a+1;
    for (let i=a+1;i<b;i++) { const g=Math.abs(points[i+1].yaw-points[i-1].yaw)/(2*rideStep)*points[i].pace/9.81; if (g>push) { push=g; peak=i; } }
    m.peak=Math.min(m.to-.02,Math.max(m.from+.02,peak*rideStep));
    m.power=Math.min(1,Math.max(0,push)/2);
    m.swing=way*(points[b].yaw-points[a].yaw);
  }
  return found;
}
const moveAt=({moves},t)=>moves.find(m=>t>=m.from && t<m.to);
// Any moment of a ride, with the speeds dx and dlift, from the steps on both sides (Catmull and Rom).
function lineAt({points},t) {
  const f=Math.max(0,t/rideStep), n=points.length-1, i=Math.min(n-1,Math.floor(f)), u=Math.min(1,f-i);
  const a=points[Math.max(0,i-1)], b=points[i], c=points[Math.min(n,i+1)], d=points[Math.min(n,i+2)];
  const at=(a,b,c,d)=>b+.5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
  const rate=(a,b,c,d)=>.5*(c-a+u*(2*(2*a-5*b+4*c-d)+3*u*(3*(b-c)+d-a)))/rideStep;
  return {x:at(a.x,b.x,c.x,d.x),lift:at(a.lift,b.lift,c.lift,d.lift),lead:at(a.lead,b.lead,c.lead,d.lead),yaw:at(a.yaw,b.yaw,c.yaw,d.yaw),pace:at(a.pace,b.pace,c.pace,d.pace),
    dx:rate(a.x,b.x,c.x,d.x),dlift:rate(a.lift,b.lift,c.lift,d.lift)};
}

// ---------- the skeleton ----------
// Metres in the frame of the board: x to the left of whoever looks at the nose, y up, z to the nose. Side -1 is the
// right hand and foot, +1 the left. Lengths for 1.75 m: hip to collar, thigh, shin, upper arm, forearm to the wrist.
const body={spine:.55,thigh:.425,shin:.42,upper:.295,fore:.265,shoulder:.163,socket:.088};
const vec=(x,y,z)=>({x,y,z}), plus=(a,b,s=1)=>vec(a.x+s*b.x,a.y+s*b.y,a.z+s*b.z), scaled=(a,s)=>vec(s*a.x,s*a.y,s*a.z);
const inner3=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z, size3=a=>Math.sqrt(inner3(a,a)), unit3=a=>scaled(a,1/(size3(a)||1));
const cross3=(a,b)=>vec(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x), mix3=(a,b,t)=>vec(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);
const around3=(v,axis,a)=>{ const c=Math.cos(a), s=Math.sin(a); return plus(plus(scaled(v,c),cross3(axis,v),s),axis,inner3(axis,v)*(1-c)); };
const sides=f=>[f(-1,0),f(1,1)], pair=(x,y,z)=>sides(s=>vec(s*x,y,z)), both=v=>[v,v];
// The collar over a hip, up the spine in this direction.
const collarOver=(hip,x,y,z)=>plus(hip,unit3(vec(x,y,z)),body.spine);
// A pose names only what a surfer controls. bodyOf() finds the joints between.
//   arch   how far the back lies in front of the line from hip to collar     turn   rolls the chest about the spine
//   pelvis, chest   the way the left side points, 0 to the left rail, a quarter turn to the nose
//   gaze   [turn, tilt, roll]     toes   [turn, tilt]     palms   [flat on the deck, pull against the water]
//   elbows, knees   the way they point
const pose=(hip,collar,more)=>({hip,collar,arch:0,pelvis:0,chest:0,turn:0,gaze:[0,0],...more});
const mixed=(a,b,t)=>typeof a==='number' ? a+(b-a)*t : Array.isArray(a) ? a.map((v,i)=>mixed(v,b[i],t)) : mix3(a,b,t);
// From one pose to another. Hands, feet and gaze can come earlier or later than the trunk.
function between2(a,b,t,{hands=[t,t],feet=[t,t],gaze=t}={}) {
  const out={};
  for (const k of ['hip','collar','arch','pelvis','chest','turn']) out[k]=mixed(a[k],b[k],t);
  out.gaze=[0,1,2].map(i=>mixed(a.gaze[i] ?? 0,b.gaze[i] ?? 0,gaze));
  for (const k of ['hands','elbows','palms']) out[k]=a[k].map((v,i)=>mixed(v,b[k][i],hands[i]));
  for (const k of ['feet','knees','toes']) out[k]=a[k].map((v,i)=>mixed(v,b[k][i],feet[i]));
  return out;
}
// Two bones from a to b. Whoever reaches further than they are long gets as far as they go.
function bent(a,b,first,second,way) {
  const to=plus(b,a,-1), far=size3(to), reach=Math.min(.998*(first+second),Math.max(Math.abs(first-second)+.01,far)), axis=far>1e-6 ? scaled(to,1/far) : vec(0,-1,0);
  let side=plus(way,axis,-inner3(way,axis));
  if (size3(side)<1e-4) side=cross3(axis,vec(0,0,1));
  const along=(first*first-second*second+reach*reach)/(2*reach);
  return {joint:plus(plus(a,axis,along),unit3(side),Math.sqrt(Math.max(0,first*first-along*along))),end:plus(a,axis,reach)};
}
// The head turns on the foot of its neck, .122 m below its middle and .050 m behind it: there headField() in ocean.js
// ends the neck.
function neckTo([turn,tilt,roll=0]) {
  const high=.122*Math.cos(roll), aside=-.122*Math.sin(roll), up=high*Math.cos(tilt)-.050*Math.sin(tilt), ahead=high*Math.sin(tilt)+.050*Math.cos(tilt);
  return vec(ahead*Math.sin(turn)+aside*Math.cos(turn),up,ahead*Math.cos(turn)-aside*Math.sin(turn));
}
function trunkOf(p) {
  const spine=unit3(plus(p.collar,p.hip,-1)), collar=plus(p.hip,spine,body.spine);
  const facing=(a,turn)=>{ const v=vec(Math.cos(a),0,Math.sin(a)); return around3(unit3(plus(v,spine,-inner3(v,spine))),spine,turn); };
  const across=facing(p.chest,p.turn), front=cross3(across,spine);
  // The upper back leans on with the bend, so the shoulders and the neck do too.
  const upper=unit3(plus(spine,front,Math.max(-.6,Math.min(.6,-2.2*p.arch))));
  return {spine,collar,across,front,upper,pelvis:facing(p.pelvis,.35*p.turn),
    shoulders:sides(s=>plus(plus(collar,across,s*(p.shoulder ?? body.shoulder)),upper,-.075))};
}
function bodyOf(p) {
  const {spine,collar,across,front,upper,pelvis,shoulders}=trunkOf(p);
  const [turnTo,tilt]=p.gaze, look=vec(Math.sin(turnTo)*Math.cos(tilt),-Math.sin(tilt),Math.cos(turnTo)*Math.cos(tilt));
  const sockets=sides(s=>plus(p.hip,pelvis,s*(p.socket ?? body.socket)));
  const arms=sides((_,i)=>bent(shoulders[i],p.hands[i],body.upper,body.fore,p.elbows[i])), legs=sides((_,i)=>bent(sockets[i],p.feet[i],body.thigh,body.shin,p.knees[i]));
  return {hip:p.hip,collar,spine,across,front,look,arch:p.arch,gaze:p.gaze,toes:p.toes,palms:p.palms,shoulders,sockets,
    twist:Math.atan2(inner3(cross3(pelvis,across),spine),inner3(pelvis,across)),head:plus(plus(collar,upper,.018),neckTo(p.gaze)),
    elbows:arms.map(b=>b.joint),hands:arms.map(b=>b.end),knees:legs.map(b=>b.joint),feet:legs.map(b=>b.end)};
}

// One stroke of an arm: when, then the wrist from the shoulder (outward, up, ahead), then where the elbow points.
const strokePath=[
  [0,.180,-.235,.440, .80,.45,.05],[.09,.190,-.350,.365, .92,.34,.02],[.20,.205,-.440,.175, .95,.20,-.20],[.31,.200,-.450,-.050, .88,.15,-.45],
  [.42,.175,-.380,-.280, .70,.20,-.70],[.51,.175,-.225,-.420, .78,.26,-.58],[.60,.265,-.175,-.335, .95,.10,-.25],[.72,.325,-.160,-.060, .98,.10,-.15],
  [.84,.290,-.135,.215, .96,.22,.02],[.93,.205,-.170,.385, .85,.42,.05]];
function strokeAt(phase) {
  const n=strokePath.length, f=phase-Math.floor(phase), i=strokePath.findLastIndex(k=>k[0]<=f);
  const a=strokePath[(i+n-1)%n], b=strokePath[i], c=strokePath[(i+1)%n], d=strokePath[(i+2)%n];
  const start=b[0], end=c[0]+(i+1>=n), span=end-start, before=a[0]-(i<1), after=d[0]+(i+2>=n), u=(f-start)/span;
  const ofB=(1+2*u)*(1-u)**2, ofC=u*u*(3-2*u), leave=u*(1-u)**2*span/(end-before), reach=u*u*(1-u)*span/(after-start), out=[];
  for (let k=1;k<7;k++) out.push(b[k]*ofB+c[k]*ofC+(c[k]-a[k])*leave-(d[k]-b[k])*reach);
  return out;
}
const strokePull=phase=>{ const f=phase-Math.floor(phase); return softly(f,.05,.16)*(1-softly(f,.42,.52)); };
// On the belly the trunk rolls with the strokes. limb(side, index, shoulder, phase of the arm, hip) gives hand, elbow, palm,
// foot, knee and toe.
function stroking({phase,effort,look},{roll,sway,twist,pitch,z,arch,tilt},limb) {
  const beat=Math.cos(2*Math.PI*phase), aside=sway*effort*beat, hip=vec(-.4*aside,.150,z);
  const p=pose(hip,plus(hip,vec(aside,Math.sin(pitch),Math.cos(pitch)),body.spine),{arch,turn:roll*effort*Math.sin(2*Math.PI*(phase+.02)),chest:-twist*effort*beat,gaze:[look,tilt+.03*Math.sin(2*Math.PI*2*phase+1)]});
  const {shoulders}=trunkOf(p), [right,left]=sides((s,i)=>limb(s,i,shoulders[i],phase+.5*i,hip));
  ['hands','elbows','palms','feet','knees','toes'].forEach((k,i)=>p[k]=[right[i],left[i]]);
  return p;
}
// `phase` counts strokes of the right arm, `effort` is the share of a full stroke.
function paddlePose({phase=0,effort=1,sprint=0,skill=1,seed=0,look=0}) {
  const apart=.052+.085*(1-softly(skill,.1,.6));
  return stroking({phase,effort,look},{roll:.21,sway:.018,twist:.10,pitch:.24+.06*skill-.05*sprint,z:-.205,arch:.050+.012*skill,tilt:-.05+.10*(1-skill)},(s,i,shoulder,at)=>{
    const [x,y,z,ex,ey,ez]=strokeAt(at), beat=.15*softly(Math.sin(.31*phase+seed+3*i),.1,.95)+(.012+.035*sprint)*Math.sin(2*Math.PI*at+seed);
    return [mix3(vec(.215*s,.085,.36),plus(shoulder,vec(x*s,y,z)),effort),mix3(vec(.8*s,.25,-.55),vec(ex*s,ey,ez),effort),[1-effort,strokePull(at)*effort],
      vec(apart*s,.115+beat+.03*(1-skill),-1.05),vec(.15*s,-1,0),[.12*s,2.72]];
  });
}
function sitPose({clock,seed,skill=1,scan=0}) {
  const slow=Math.sin(.31*clock+seed), sway=.020*Math.sin(.53*clock+seed)+.008*Math.sin(1.7*clock+2*seed), slump=.10+.05*Math.sin(.17*clock+2*seed)+.05*Math.sin(seed);
  const hip=vec(0,.165,-.10), lap=sides((_,i)=>softly(Math.sin(.13*clock+seed+2.1*i),-.35,.25));
  const tread=.035+.05*(1-skill);
  return pose(hip,collarOver(hip,sway+.05*Math.sin(scan)*Math.sin(.2*clock+seed),1,.10+slump),{arch:-.045-.12*slump,chest:-.28*scan,gaze:[scan,.04+.05*slow],
    hands:sides((s,i)=>mix3(vec(.125*s,.085,.21+.03*slow*s),vec(.165*s,.265,.115),lap[i])),elbows:pair(.75,-.35,-.55),palms:lap.map(v=>[.9-.25*v,0]),
    feet:sides((s,i)=>{ const a=(.95+.2*Math.sin(seed))*clock+seed+2.6*i; return vec((.275+tread*Math.cos(a))*s,-.43+.3*tread*Math.sin(2*a),.10+tread*Math.sin(a)); }),
    knees:pair(.55,.15,1),toes:sides((s,i)=>[.25*s,.62+.18*Math.sin(clock+seed+2*i)])});
}
function lieDown(sit,prone,t) {
  if (t<=0) return sit;
  if (t>=1) return prone;
  const p=between2(sit,prone,softly(t,.05,.85),{hands:[softly(t,.35,.95),softly(t,.30,.90)],feet:[softly(t,.12,.92),softly(t,.18,1)],gaze:t});
  const plant=softly(t,0,.25)*(1-softly(t,.5,.85)), swing=Math.sin(Math.PI*softly(t,.15,.95)), deck=pair(.225,.075,.30), round=pair(.17,-.12,0);
  p.hands=p.hands.map((h,i)=>mix3(h,deck[i],plant));
  p.palms=p.palms.map(([a,b])=>[Math.max(a,plant),b]);
  p.feet=p.feet.map((f,i)=>plus(f,round[i],swing));
  p.arch+=.03*swing;
  return p;
}
// Under a wave: `grip` holds the rails, `press` straightens the arms, `kick` pushes the tail down with one foot, `knee`
// brings that foot forward, `duck` lies flat along the board again.
function diving(p,{grip,press,kick,duck,knee},{long,wide}) {
  if (!(grip>0)) return p;
  const rails=pair(.232*wide,.062,.31*long), out=pair(.6,.45,-.65);
  return {...p,hip:plus(p.hip,vec(0,.27*press+.09*kick,.12*press)),collar:plus(p.collar,vec(0,.26*press-.13*duck,.10*press)),arch:p.arch*(1-grip)-.03*press-.02*duck,
    turn:p.turn*(1-grip),gaze:[p.gaze[0]*(1-grip),mixed(p.gaze[1],.45*press+.15,grip),(p.gaze[2] ?? 0)*(1-grip)],
    hands:p.hands.map((h,i)=>mix3(h,rails[i],grip)),elbows:p.elbows.map((e,i)=>mix3(e,out[i],grip)),palms:p.palms.map(([a,b])=>[mixed(a,1,grip),b*(1-grip)]),
    feet:[mix3(p.feet[0],vec(-.05,.40+.32*kick,-1.02),kick),mix3(p.feet[1],vec(.05,.100,-.72*long),knee)],
    knees:[p.knees[0],mix3(p.knees[1],vec(.55,-.4,.7),knee)],toes:[p.toes[0],mixed(p.toes[1],[0,.95],knee)]};
}
// ---------- the weight of whoever stands ----------
// What legs and arms do with the turns of a ride, each from -1 to 1. The parts overlap: the body is ready before the board.
//   fore   + over the front foot, - over the back foot     press   + the legs bend under the load, - they stretch
//   drive  the back leg pushes the tail     low   a hand goes to the water     back   shoulders and eyes on the foam
//   wound, thrown   the back arm stays behind before a turn at the lip, then comes through
const arc=(t,a,b,c,d)=>softly(t,a,b)*(1-softly(t,c,d));
function weightAt(line,t,{skill}) {
  const out={fore:0,press:0,drive:0,low:0,back:0,wound:0,thrown:0}, sure=.25+.75*softly(skill,.15,.75);
  t-=.16*(1-skill);
  for (const {kind,peak,power,...move} of line.moves) {
    // Give the body time to load and release even when the board turns late.
    const a=Math.max(.35,peak-move.from), b=Math.max(.35,move.to-peak), from=peak-a, to=peak+b;
    if (t<from-1 || t>to+1) continue;
    const much=sure*softly(move.to-move.from,0,.6)*(.5+.5*power), add=(k,v)=>{ out[k]+=much*v; };
    if (kind==='bottom') {
      add('press',arc(t,from-.35*a,from+.6*a,peak+.25*b,to));
      add('fore',.45*arc(t,from-.6*a,from,from+.2*a,peak)-.45*arc(t,from+.3*a,peak,peak+.2*b,to)+.45*arc(t,peak+.4*b,to,to,to+.35));
      add('low',arc(t,from+.35*a,peak-.1*a,peak+.3*b,peak+.9*b));
    } else if (kind==='top') {
      add('press',1.05*arc(t,from+.5*a,peak+.2*b,peak+.4*b,to)-.95*arc(t,from-.45,from-.05,from+.1*a,from+.75*a));
      add('fore',.9*arc(t,peak+.5*b,to+.1,to+.15,to+.65)-arc(t,from-.1,peak-.25*a,peak+.3*b,to));
      add('drive',arc(t,peak-.1*a,peak+.5*b,peak+.7*b,to+.15));
      add('wound',arc(t,from-.3,from+.3*a,from+.5*a,peak+.3*b));
      add('thrown',arc(t,peak-.4*a,peak+.6*b,to,to+.5));
    } else if (kind==='cutback') {
      add('press',.75*arc(t,from,from+.6*a,peak+.3*b,peak+.8*b)-.6*arc(t,from-.4,from-.05,from+.1*a,from+.5*a));
      add('fore',.6*arc(t,peak+.6*b,to,to,to+.6)-.6*arc(t,from-.1,from+.6*a,peak+.3*b,peak+.9*b));
      add('drive',.6*arc(t,peak-.3*a,peak+.2*b,peak+.4*b,to));
      add('back',arc(t,from-.25,from+.6*a,peak,peak+.75*b));
      add('wound',.6*arc(t,from-.3,from+.2*a,from+.5*a,peak));
      add('thrown',.7*arc(t,from+.5*a,peak+.2*b,peak+.4*b,to));
    } else if (kind==='pump') {
      add('press',.55*arc(t,from-.15,from+.6*a,from+.7*a,peak+.3*b)-.55*arc(t,peak-.1*a,peak+.6*b,peak+.6*b,to+.2));
      add('fore',.5*arc(t,peak-.3*a,peak+.5*b,peak+.6*b,to+.2));
    }
  }
  return out;
}
// The head stays level while the board rolls by `roll` about the nose.
function levelled([turn,tilt],roll) {
  const c=Math.cos(roll), s=Math.sin(roll), x=Math.sin(turn)*Math.cos(tilt), y=-Math.sin(tilt);
  return [Math.atan2(c*x-s*y,Math.cos(turn)*Math.cos(tilt)),-Math.asin(s*x+c*y),Math.atan2(s*Math.cos(turn),s*Math.sin(turn)*Math.sin(tilt)+c*Math.cos(tilt))];
}
const unrest=(clock,seed)=>(a,b)=>.6*Math.sin(a*clock+seed)+.4*Math.sin(b*clock+2.1*seed);
// On the feet, left foot in front, the chest to the toes, that is to -x.
//   toe    + leans into a turn over the toes, - over the heels     fore   + the weight over the front foot, - over the back
//   coil   + opens the chest to the nose, - winds it back; the `hips` follow later     drive   the back leg pushes the tail
//   trail  what the arms still trail behind     swing   + the back arm comes through, - it is thrown up and back
//   aim    where the front arm points     dip   how much the inner hand may go to the water     level   how far the head rolls
//   backside   1 with the back to the wave
function ridePose({crouch=.5,toe=0,fore=0,drive=0,coil=0,hips=.8*coil,trail=0,swing=0,look=0,tilt=0,aim=look,dip=1,level=0,skill=1,seed=0,clock=0,back=-.60,front=.05,deck=.045,wobble=0,backside=0}) {
  const stiff=1-softly(skill,.15,.75), n=unrest(clock,seed), shake=.28*wobble*stiff;
  const wide=.5*(front-back), mid=.5*(front+back), low=Math.min(1.15,Math.max(0,crouch+.10*backside+.008*n(.9,1.7)*(1+4*shake)));
  const toes=Math.max(0,toe), heels=Math.max(0,-toe), ahead=Math.max(0,fore), feet=[vec(.058,deck+.041,back-.03*stiff),vec(.050,deck+.041,front+.03*stiff)];
  const drop=(.35-.12*stiff)*low*(1-.20*Math.max(0,-fore)-.15*Math.max(0,drive)-.32*heels), fold=.20+(.53+.13*stiff)*low-.10*toes+.10*heels+.06*backside, aside=.40+.38*coil-.15*toe+.38*backside+.25*ahead;
  // The board leans more than the trunk, which bends back toward upright at the waist.
  const spine=around3(vec(-Math.sin(fold)*Math.cos(aside)+.10*shake*n(1.0,1.8),Math.cos(fold),Math.sin(fold)*Math.sin(aside)+.06*shake*n(.8,1.5)),vec(0,0,1),.75*level);
  // `share` of the weight on the front foot, and a little over the rail that is in the water.
  // Two fifths of a body above its hips move with the collar, a sixth stays with the feet.
  const share=.50+.03*stiff+.19*fore, held=(to,foot,reach)=>(to-.16*foot-.42*body.spine*reach)/.84;
  const hip=vec(held(.03-.07*toe+.03*shake*n(1.1,1.9),.054,spine.x),deck+.835-drop,held(back+share*(front-back)+.03*shake*n(.9,1.6),mid,spine.z));
  // Keep a bend in both knees even when weighting the tail.
  for (const foot of feet) { const most=foot.y+Math.sqrt(.65-Math.min(.5,(hip.x-foot.x)**2+(hip.z-foot.z)**2)), over=hip.y-most; hip.y-=.5*(over+Math.sqrt(over*over+.0009)); }
  // The shoulders follow the leading hand into the turn. As the board catches up, unwind through the rear arm.
  const lead=.28*(1-.7*stiff)*Math.tanh(aim-.7*coil);
  const turned=.98-.62*coil-.42*backside-lead-.14*swing+.02*n(.6,1.1)*(.4+shake), left=vec(Math.cos(turned),0,Math.sin(turned)), facing=vec(-Math.sin(turned),0,Math.cos(turned));
  const p=pose(hip,plus(hip,spine,body.spine),{arch:-.018-.055*low+.02*stiff+.03*toes,pelvis:1.10-.30*hips-.10*stiff-.10*backside,chest:turned,
    gaze:levelled([1.6*Math.tanh((look+turned)/1.6)-turned,.10+.10*stiff+tilt],level)}), {shoulders}=trunkOf(p);
  const through=Math.max(0,swing), thrown=Math.max(0,-swing), loose=.02*n(.8,1.5);
  // Let the rear hand trail low in trim. Lift the outside arm as the rail bites.
  const reach=[[-.34-.04*trail+.12*backside+.15*through-.05*thrown,-.32+.29*heels+loose+.10*through+.15*thrown,.09-.12*trail+.08*backside+.19*through-.18*thrown],
    [.31+.04*coil-.08*backside,-.245+.02*n(.7,1.3)+.04*backside-.08*thrown+.20*toes,.285-.08*trail+.04*toe+.06*through]];
  const spread=[[-.47,-.04+.16*shake*n(1.2,2.0),.10],[.47,-.01+.16*shake*n(1.1,1.9),.13]];
  p.hands=reach.map((to,i)=>{ const [o,h,f]=to.map((v,k)=>v+(spread[i][k]-v)*.85*stiff); return plus(plus(plus(shoulders[i],left,o),facing,f),vec(0,h,0)); });
  const point=.7*Math.tanh(.8*(Math.max(-1.3,Math.min(1.1,aim))-.78+turned))*(1-.8*stiff);
  p.hands[1]=plus(shoulders[1],around3(plus(p.hands[1],shoulders[1],-1),vec(0,1,0),point));
  p.hands[0]=mix3(p.hands[0],plus(shoulders[0],vec(-.29,-.47,.06)),dip*skill*softly(toe,.22,.62));
  p.hands[1]=mix3(p.hands[1],plus(shoulders[1],vec(.27,-.43,.16)),.75*(dip*skill*softly(-toe,.25,.70)));
  p.elbows=sides(s=>plus(plus(vec(0,-.85,0),facing,-.40),left,.35*s));
  p.palms=[[.04,.35+.2*heels],[.12,.18+.22*toes]];
  p.feet=feet;
  // Flex the back knee toward the nose as the rider compresses on the toe rail.
  p.knees=[vec(-.72+.25*stiff,.30,.62-.75*stiff-.25*heels*skill+.55*low*toes*skill),vec(-.80,.25,.42+.10*stiff+.15*ahead)];
  p.toes=[[-1.48+.12*stiff,0],[-1.02-.22*stiff,0]];
  return p;
}
// From the belly to the feet: `t` runs from 0, hands beside the ribs, to 1, standing low.
function popUp(prone,ride,t,{skill=1,back,front,deck}) {
  if (t<=-.3) return prone;
  if (t>=1.4) return ride;
  const slow=1-softly(skill,.1,.6), flat=both([1,0]), lying=vec(0,.150,-.205), raised=vec(0,.345,-.245), over=vec(.05,.59-.08*slow,mixed(back,front,.38));
  const planted=pose(lying,collarOver(lying,0,.30,.95),{arch:.055,gaze:[0,-.02],hands:pair(.215,deck+.035,.145),elbows:pair(.28,.62,-.73),
    palms:flat,feet:pair(.075,.115,-1.04),knees:pair(.30,-1,0),toes:[[-.1,2.6],[.1,2.6]]});
  const pushed={...planted,hip:raised,collar:collarOver(raised,0,.43,.90),arch:.045,elbows:pair(.55,.25,-.75),feet:pair(.085,.150,-.98),knees:pair(.70,-.7,.10),toes:[[-.1,1.25],[.1,1.25]]};
  const tucked={...ride,hip:over,collar:collarOver(over,-.10,.04+.12*slow,.80),arch:-.055,pelvis:.55,chest:.28,
    gaze:[mixed(0,ride.gaze[0],.4),.02]};
  // Draw the feet under the body during the push. The lead knee travels forward as the hands release.
  const rear=softly(t,.20+.10*slow,.61+.12*slow), lead=softly(t,.24+.20*slow,.77+.20*slow), lifted=Math.sin(Math.PI*rear), led=Math.sin(Math.PI*lead);
  const p=between2(between2(between2(prone,planted,softly(t,-.3,0)),pushed,softly(t,0,.36)),tucked,softly(t,.26,.62+.12*slow),{hands:[0,0],feet:[rear,lead]});
  p.feet=[plus(p.feet[0],vec(-.05,.075-.03*slow,0),lifted),plus(p.feet[1],vec(.075,.10,0),led)];
  p.knees=[mix3(p.knees[0],vec(-.45,-.35,.8),lifted),mix3(p.knees[1],vec(.20,.25,1),led)];
  const rise=softly(t,.58+.14*slow,1.4);
  return between2(p,ride,rise,{hands:[softly(t,.57+.1*slow,1.29),softly(t,.53+.1*slow,1.19)],feet:[0,0],gaze:softly(t,.4,.9)});
}
// Thrown about: how far the limbs are open, and their flailing.
const thrownOpen=t=>softly(t,.05,.35)*(1-softly(t,.7,1.2)), flailing=(t,seed)=>a=>Math.sin(a*t+seed);
function tumblePose(t,seed) {
  const open=thrownOpen(t), flail=flailing(t,seed), hip=vec(0,.62,0);
  return pose(hip,collarOver(hip,.10*flail(3),1,.15+.35*(1-open)),{arch:.05*open-.06*(1-open),chest:.25*flail(4),pelvis:-.15*flail(4),gaze:[.2*flail(2),.25],
    hands:sides((s,i)=>mix3(vec(.12*s,1.27,.24),vec((.52+.08*flail(7+i))*s,1.18+.16*flail(6-i),.12*flail(5+i)),open)),elbows:pair(.8,-.3,-.5),palms:both([.1,0]),
    feet:sides(s=>vec((.15+.14*open)*s,-.05+.18*(1-open)+.10*flail(6)*s,-.18*open+.22*open*s*flail(4))),knees:pair(.35,.1,1),toes:[[0,.5],[0,.7]]});
}
// The same for whoever gets off himself: seat first, feet first or head first.
function leapPose(cause,t,seed) {
  const sway=.03*Math.sin(5*t+seed), out=softly(t,.10,.45), hip=vec(0,{sit:.50,hop:.68,dive:.62}[cause],cause==='sit' ? -.12 : 0);
  const limbs={
    sit:{hands:sides(s=>vec((.34+.12*out)*s,1.00+sway*s,.30)),feet:sides((s,i)=>vec(.16*s,.02+.16*out,.38+.14*out-.10*i)),gaze:[0,.15]},
    hop:{hands:sides(s=>vec((.34+.14*out)*s,1.16+.22*out+sway*s,.16)),feet:sides((s,i)=>vec((.11+.05*out)*s,.12-.24*out,.10-.10*out+.10*i)),gaze:[0,.35]},
    dive:{hands:sides(s=>vec(mixed(.30,.07,out)*s,mixed(1.25,1.60,out),mixed(.34,.16,out))),feet:sides((s,i)=>vec(.09*s,mixed(.05,-.17,out),-.06+.06*i)),gaze:[0,.25],arch:.02,toes:both([0,1.2])},
  }[cause];
  return pose(hip,collarOver(hip,sway,1,{sit:-.30,hop:.16*(1-out),dive:.10}[cause]),{arch:-.02,elbows:pair(.8,-.2,-.4),palms:both([.2,0]),knees:pair(.30,.2,1),toes:[[0,.1],[0,.2]],...limbs});
}
// ---------- on a bodyboard ----------
// The toes in line with the leg, a fin on each of them.
const legLine=(hip,foot)=>Math.PI+Math.atan2(foot.y-hip.y,hip.z-foot.z);
// Which way the elbows point so that they rest on the deck beside the body. Without the reach they hang over it.
const elbowsRest=p=>trunkOf(p).shoulders.map((shoulder,i)=>{
  const to=plus(p.hands[i],shoulder,-1), far=Math.min(size3(to),.998*(body.upper+body.fore)), axis=unit3(to), along=(body.upper**2-body.fore**2+far*far)/(2*far);
  const across=unit3(cross3(axis,vec(0,1-2*i,0))), up=cross3(across,axis), high=up.y<0 ? scaled(up,-1) : up, round=Math.sqrt(Math.max(1e-9,body.upper**2-along**2));
  const c=Math.max(-1,Math.min(1,(boardKinds.body.deck+.042-shoulder.y-axis.y*along)/(round*high.y)));
  return plus(scaled(high,c),across,Math.sqrt(1-c*c));
});
function kickPose({phase=0,effort=1,sprint=0,skill=1,seed=0,look=0}) {
  return stroking({phase,effort,look},{roll:.15,sway:.014,twist:.08,pitch:.17+.03*skill-.04*sprint,z:-.585,arch:.040,tilt:-.06},(s,i,shoulder,at,hip)=>{
    const [x,y,z,ex,ey,ez]=strokeAt(at), pull=effort*Math.max(sprint,softly(Math.sin(.19*phase+seed+Math.PI*i),-.75,-.3));
    const kick=2*Math.PI*2.5*phase+Math.PI*i+seed, wide=(.07+.05*effort)*(1+.3*sprint), foot=vec(.085*s,.02+wide*Math.sin(kick),-1.405+.03*Math.cos(kick));
    return [mix3(vec(.135*s,.090,.40),plus(shoulder,vec((x+.02)*s,y,z)),pull),mix3(vec(.7*s,-.3,-.4),vec(ex*s,ey,ez),pull),[1-pull,strokePull(at)*pull],
      foot,vec(.15*s,-1,0),[.08*s,legLine(hip,foot)-.40*Math.cos(kick)]];
  });
}
function hangPose({clock,seed,skill=1,scan=0}) {
  const slow=Math.sin(.31*clock+seed), sway=.015*Math.sin(.53*clock+seed)+.006*Math.sin(1.7*clock+2*seed), low=.02*Math.sin(.21*clock+2*seed);
  const collar=vec(sway,.335-low,-.415), hip=collarOver(collar,.05*slow,-.79,-.61+.5*low);
  const beat=(1.9+.3*Math.sin(seed))*clock+.5*Math.sin(.4*clock+seed), wide=.15+.05*Math.sin(.23*clock+seed)+.03*(1-skill);
  const p=pose(hip,collar,{arch:.030,chest:-.18*scan,pelvis:.08*slow,gaze:[scan,.02+.05*slow],palms:both([1,0]),knees:pair(.12,0,1),
    hands:sides((s,i)=>vec((.115+.02*Math.sin(.17*clock+seed+2*i))*s,.085,.005+.02*slow*s)),
    feet:sides((s,i)=>{ const a=beat+Math.PI*i; return vec((.12+.02*Math.sin(.7*a))*s,hip.y-.745+.04*Math.cos(2*a),hip.z-.13+wide*Math.sin(a)); })});
  p.elbows=elbowsRest(p);
  p.toes=sides((s,i)=>[.15*s,legLine(hip,p.feet[i])-.25-.35*Math.cos(beat+Math.PI*i)]);
  return p;
}
// On the wave, on the belly. The hand on the side of the wave, `way`, holds the corner of the nose, the other one the rail.
//   lean   + to the left     trim   + slides ahead for speed, - back to stall     rough   1 in the foam
function pronePose({way=1,lean=0,trim=0,look=0,skill=1,seed=0,clock=0,rough=0}) {
  const n=unrest(clock,seed), shake=.3+.7*Math.max(rough,1-skill);
  const pitch=.41-.04*trim+.03*n(1.3,2.9)*shake, hip=vec(.045*lean+.012*shake*n(2.7,4.4),.160,-.375+.065*trim);
  const up=(.55+.45*softly(Math.sin(.37*clock+2.3*seed),-.5,.4))*(1-.8*rough)*(.4+.6*skill), crossed=softly(Math.sin(1.7*seed)+.35*Math.sin(.29*clock),-.25,.35)*(1-rough);
  const p=pose(hip,collarOver(hip,.13*lean+.04*shake*n(2.3,3.9),Math.sin(pitch),Math.cos(pitch)),{arch:.045,turn:-.24*lean,pelvis:.10*lean,chest:-.10*way,gaze:[look,-.02+.05*Math.max(0,trim)],
    hands:sides(s=>s===way ? vec(.150*way,.085,.435) : vec(-.283*way,.062,.205)),palms:sides(s=>[s===way ? .85 : .6,0]),knees:pair(.30,-1,0),
    feet:sides((s,i)=>vec(mixed(.10+.07*rough,-.045,crossed)*s-.13*lean+.02*n(1.7+.3*i,3.1),.115+.29*up+.045*crossed*s+.03*n(2.1+.4*i,3.6)*(1+rough),hip.z-.825+.12*up))});
  p.elbows=elbowsRest(p);
  p.toes=sides((s,i)=>[.08*s,legLine(hip,p.feet[i])+.45*up-.10]);
  return p;
}
function slideUp(from,to,t) {
  if (t<=-.3) return from;
  if (t>=1.05) return to;
  return between2(from,to,softly(t,-.1,1.05),{hands:[softly(t,-.3,.45),softly(t,-.2,.6)],feet:[softly(t,0,1.05),softly(t,-.1,1)],gaze:softly(t,-.3,.7)});
}
// Under a wave, with the same words as diving().
function kneeDive(p,{grip,press,kick,duck,knee}) {
  if (!(grip>0)) return p;
  const low=vec(0,.150,-.47), high=vec(0,.47,-.47), hands=pair(.185,.080,.42), palms=both([1,0]);
  const flat=pose(low,collarOver(low,0,.16,1),{arch:.03,gaze:[0,.12],hands,elbows:pair(.8,-.1,-.5),palms,feet:pair(.07,.10,-1.29),knees:pair(.15,-1,0),toes:[[-.08,3],[.08,3]]});
  const over=pose(high,collarOver(high,0,.03,1),{arch:-.03,gaze:[0,.55],hands,elbows:pair(.8,.2,-.5),palms,
    feet:[vec(-.08,.75,-1.20),vec(.09,.10,-.86)],knees:[vec(-.15,-1,0),vec(.12,-.5,1)],toes:[[-.08,3.6],[.08,3.1]]});
  const up=Math.max(press,.9*kick), q=between2(flat,over,up,{feet:[kick,Math.max(up,.6*kick)*knee]});
  q.hip=plus(q.hip,vec(0,-.02*duck,0));
  return between2(p,q,grip);
}
function slidePose(t,seed) {
  const open=thrownOpen(t), flail=flailing(t,seed), hip=vec(0,.19,-.42);
  return pose(hip,collarOver(hip,.12*flail(3),.10+.10*open,1),{arch:.05*open-.05*(1-open),chest:.25*flail(4),pelvis:-.15*flail(4),gaze:[.2*flail(2),-.05],
    hands:sides((s,i)=>vec((.20+.22*open)*s,.20+.12*flail(6-i)*open,.42+.10*flail(5+i)*open)),elbows:pair(.8,.2,-.5),palms:both([.3,0]),
    feet:sides(s=>vec((.09+.13*open)*s,.20+.13*flail(6)*s,-1.20+.05*open*flail(4))),knees:pair(.3,-1,0),toes:[[-.1,3.1],[.1,3.1]]});
}
// ---------- the first weeks, in the white water ----------
// Climb on before a bore, let it push, get up or not, and wade back out. `t` counts seconds from the bore at the place,
// `run` is the way in metres that it carries a board at the speed `pace`.
const wadePace=.5, mountTime=3;
function lessonOf(n,wave,{run,pace,skill}) {
  const luck=j=>hashed(5.1*n+.73*wave+j), pop=popTime(skill), ride=run/pace, up=.45+.7*luck(.1);
  const lies=luck(.2)<.3-.6*skill || ride<up+pop+.5, end=lies ? 'prone' : luck(.3)<.62-1.2*skill ? 'fall' : 'step';
  const time=end==='fall' ? Math.min(ride-.2,up+pop*(.62+.5*luck(.4))+2.2*luck(.5)**2) : ride, off={prone:2.4,fall:4.8,step:1.4}[end];
  return {up,pop,end,time,off,side:hashed(2.3*n)<.5 ? 1 : -1,crouch:.30+.62*luck(.6)};
}
const lessonTime=(run,pace)=>run/pace+4.8+3+strideTime(run+4,wadePace,1)+3.4+mountTime+3;
const offsetPose=(p,by)=>({...p,hip:plus(p.hip,by),collar:plus(p.collar,by),hands:p.hands.map(h=>plus(h,by)),feet:p.feet.map(f=>plus(f,by))});
// On foot in the water, the board on `side`, +1 to the left. `step` counts strides, `stride` is the share of a full one.
function wadePose({depth,side,step=0,stride=0,turned=0,clock=0,seed=0,hop=0}) {
  const swing=Math.sin(2*Math.PI*step), slow=Math.sin(.7*clock+seed), low=.07+.05*stride+.10*hop, bend=.10+.12*stride+.10*Math.max(0,1-depth), left=1.2*turned;
  const hip=vec(.03*stride*Math.cos(2*Math.PI*step)+.015*slow+.05*side*hop,.885-low+.02*Math.abs(swing)*stride,-.04-.08*bend);
  return pose(hip,collarOver(hip,-.05*side*stride-.10*side*hop+.02*slow,1,bend),{arch:-.012,pelvis:-.28*left+.12*swing*stride,chest:-.55*left-.10*swing*stride,gaze:[Math.max(-1.75,Math.min(1.75,1.45*turned+.18*slow)),.06+.10*stride*(1-Math.abs(turned))],
    hands:sides(s=>s===side ? vec(.36*s,Math.max(depth,.9*.72+.1*depth)+.09,.16+.03*slow) : vec((.36+.05*slow+.10*hop)*s,Math.max(.92,depth+.18)+.06*Math.sin(1.1*clock+seed)+.12*hop,.16-.10*swing*s*stride)),
    elbows:pair(.8,-.1,-.6),palms:sides(s=>[s===side ? .9 : .2,0]),
    feet:sides(s=>{ const phase=(step+(s>0 ? .75 : .25))%1, on=softly(phase,.5,1); return vec((.13+.03*hop)*s,.045+.17*stride*Math.sin(Math.PI*on),.62*stride*(.25-phase+on)+.05*s); }),
    knees:pair(.2,.1,1),toes:sides(s=>[.18*s,.15*stride])});
}
function seatPose(t,seed) {
  const over=softly(t,.05,.62)*(1-softly(t,.85,1.55)), push=softly(t,.95,1.5), reach=1-softly(t,.35,.95), lean=.28+1.15*over, hip=vec(0,0,0);
  const turn=.22*Math.sin(5*t+seed)*(1-push), collar=collarOver(hip,.5*turn,Math.cos(lean),-Math.sin(lean));
  return pose(hip,collar,{arch:-.05*over+.01,chest:turn,gaze:[.3*Math.sin(3*t+seed)*(1-push),-.45*over+.25*push],
    hands:sides((s,i)=>{ const u=5.5*t+2.3*i+seed; return mix3(plus(collar,vec((.40+.06*Math.sin(u))*s,.24*reach-.06+.09*Math.cos(u),.16+.12*Math.sin(u+1))),vec(.30*s,-.05,-.26-.04*i),push); }),
    elbows:pair(.8,-.2,-.5),palms:both([.2+.9*push,0]),
    feet:sides((s,i)=>vec((.15+.05*over)*s,-.05+(.36-.13*i)*over+.05*Math.sin(7*t+2*i)*over,.68-.10*over-.16*push)),knees:pair(.35,1,.4),toes:[[0,-.7+.5*over],[0,-.6+.6*over]]});
}
// ---------- the leash, and the board without its surfer ----------
// Metres of cord between the back ankle (on a bodyboard the upper arm) and the board, and from its middle to its tail.
const leashOf={short:1.8,mid:2.1,soft:2.4,long:2.7,body:1.5}, tailOf=({hull,long})=>({round:1.22,body:.52}[hull] ?? .96)*long;
function tethered(ankle,end,length) {
  const to=plus(end,ankle,-1), far=size3(to);
  return far>length ? plus(ankle,to,length/far) : end;
}
// The cord in `bits` pieces: straight when it is tight, else a bow of the same length that hangs towards `hang`.
function cordOf(a,b,length,bits,hang) {
  const to=plus(b,a,-1), far=size3(to), tight=Math.min(1,far/length), sag=.5*length*Math.sqrt(1-tight*tight)*(1-.134*tight), along=unit3(to);
  const way=unit3(plus(hang,along,-inner3(hang,along)*Math.min(1,4*tight)));
  return Array.from({length:bits+1},(_,j)=>{ const u=j/bits; return plus(mix3(a,b,u),way,4*sag*u*(1-u)); });
}
// On a wave it trails behind the tail. `bend` moves the end of the loop to the side, `drop` lets it hang.
function trailOf(a,b,length,bits,bend,drop=.2) {
  return Array.from({length:bits+1},(_,j)=>{ const u=j/bits, far=.36*length*4*u*(1-u); return plus(mix3(a,b,u),vec(bend*far+.09*Math.sin(2*Math.PI*u),-drop*far,-far)); });
}
const losesBoard=({skill,kind},height)=>(.01+.99*(1-skill)**1.6)*(.18+.72*softly(height,.7,2.3))*({long:1.35,soft:1.35,mid:1}[kind] ?? .75);
// Without the board: up again after `up` seconds, a look round, the leash hand over hand, the rail, and back on. All of it
// goes quicker, by `pace`, when the next wave leaves less `room`.
function apartOf({kind},{cause,side,flips,up,room}) {
  const length=leashOf[kind], pulls=Math.round(length/.5), all=4+.5*pulls, pace=Math.min(1,(room-up)/all), at=s=>up+pace*s, hauled=1.1+.5*pulls;
  return {cause,side,flips,up,pace,length,pulls,tail:tailOf(boardKinds[kind]),from:cause==='bail' ? -1.75 : cause==='held' ? -.35 : 0,
    turn:[at(.6),at(1.2)],pull:[at(1.1),at(hauled)],grab:[at(hauled),at(hauled+1.25)],climb:[at(hauled+1.2),at(all)],end:at(all)};
}
// How a ride ends in the water. Whoever gets off himself, `exit`, is soon up again.
function spillOf(who,{wave,way,early,exit,height,room}) {
  const luck=j=>hashed(3.1*who.n+2.7*wave+j), pick=luck(.1);
  const cause=exit ?? (early ? (pick<.72 ? 'dig' : pick<.88 ? 'back' : 'rail') : pick<.45 ? 'rail' : pick<.68 ? 'back' : 'dig');
  const against=exit ? exit==='sit' && luck(.3)<.5 : luck(.3)<.7, up=exit ? {sit:1.0,hop:1.25,dive:1.5}[exit]+.4*luck(.7)*softly(height,.8,2.4) : 1.8+(.5+.6*luck(.7))*softly(height,.8,2.4);
  // A goofy foot is drawn mirrored.
  return apartOf(who,{cause,side:(against ? -way : way)*(who.goofy ? -1 : 1),flips:!exit && luck(.5)<.5,up,room});
}
// The half second before it, `u` from 0 to 1.
function losing(p,{cause,side},u) {
  if (!(u>0)) return p;
  const {off:[x,aside,y,z],flip}=spills[cause], by=vec(x+aside*side,y,z), own=flip ? 0 : 1;
  return {...p,hip:plus(p.hip,by,(.35+.45*own)*u),collar:plus(p.collar,by,u),hands:p.hands.map((h,i)=>plus(plus(h,by,.8*u),vec(.12*(2*i-1),.26-.18*own,.10),u)),gaze:[p.gaze[0]*(1-.5*u),mixed(p.gaze[1],.35,u),(p.gaze[2] ?? 0)*(1-u)]};
}
// Every way off the board.
//   off           where the weight goes before it: x, x toward the side, y, z
//   nose          how far it points down by then     runs, slow   how long the board keeps its speed, and how soon it is lost
//   x, z, go      where the body goes, and in how many seconds     pitch, roll, spin   how it turns, and in how many
//   rise, deep    metres per second off the deck, and metres below the surface
//   from, shot    when and for how long the board shoots away, `far` of the leash long, and how high it hops
//   flip          when it turns over, which it only does when nobody meant to leave it
const spills={
  dig:{off:[0,0,-.10,.30],nose:.42,runs:.05,slow:.35,x:.30,z:2.1,pitch:2.2,roll:-.35,go:.85,spin:1.15,rise:1.9,deep:.55,from:.5,shot:1.1,far:1,hop:.9,flip:[-.1,.85],big:1},
  back:{off:[0,0,-.04,-.26],nose:-.22,runs:.35,slow:.75,x:.3,z:-.7,pitch:-1.15,roll:-.4,go:.85,spin:.75,rise:.9,deep:.55,from:0,shot:.7,far:1,hop:.15,flip:[.35,1.3],big:1},
  rail:{off:[0,.26,-.06,.04],nose:.05,runs:.35,slow:.75,x:1.3,z:.5,pitch:.4,roll:-1.35,go:.6,spin:1.15,rise:.9,deep:.55,from:.2,shot:1,far:1,hop:.35,flip:[-.1,.85],big:1},
  sit:{off:[0,0,-.20,-.16],nose:-.12,runs:0,slow:.30,x:.25,z:-.60,pitch:-.50,roll:-.12,go:.85,spin:.9,rise:.35,deep:.15,from:.1,shot:1.3,far:.45,hop:0,big:.6},
  hop:{off:[0,.05,-.20,.05],nose:0,runs:.05,slow:.45,x:1.0,z:-.25,pitch:-.12,roll:-.20,go:.70,spin:.9,rise:1.9,deep:.35,from:0,shot:1,far:.8,hop:.05,big:.9},
  dive:{off:[0,.22,-.20,.06],nose:-.05,runs:0,slow:.35,x:1.7,z:.45,pitch:.45,roll:-1.45,go:.75,spin:.65,rise:1.6,deep:.45,from:.05,shot:1,far:1,hop:.10,big:.6},
};
// Where body and board are `e` seconds after the wave or the fall, in the frame of the board that he left and will
// climb onto again. Turns are pitch, yaw and roll.
function apartAt(e,{cause,side,flips,up,length,tail,from,turn,pull,pulls,grab,climb}) {
  const caught=cause==='bail' || cause==='held', afloat=softly(e,up-.95,up), near=softly(e,...grab), on=softly(e,...climb), turned=softly(e,...turn), bump=(a,b)=>Math.sin(Math.PI*softly(e,a,b));
  const beat=(e-pull[0])/(pull[1]-pull[0])*pulls, hauled=Math.min(pulls,Math.max(0,Math.floor(beat)+softly(beat-Math.floor(beat),0,.8)))/pulls;
  const haul=softly(e,pull[0]-.3,pull[0]+.05)*(1-softly(e,pull[1]-.05,pull[1]+.35)), slack=.95*Math.sqrt(length*length-1.9);
  const out={caught,afloat,near,on,haul,beat,wipe:softly(e,up,up+.3)*(1-turned),look:softly(e,up-.1,up+.3)*(1-turned),swim:0};
  let body, spin, end, tip;
  if (caught) {
    const quick=cause==='bail' ? 1.1 : .5, beside=softly(e,from,from+.65*quick), below=softly(e,from+.4*quick,from+1.25*quick)*(1-afloat);
    out.swim=softly(e,from+.1*quick,from+quick);
    body=vec(.5*side*beside,-1.1*below,0);
    spin=[.65*bump(from+.3*quick,from+1.4*quick),-.92*Math.PI*side*turned*(1-near),side*(cause==='bail' ? .4 : 1.3)*bump(from+.4*quick,up-.3)];
    const taken=softly(e,Math.max(from,-.45),.4), settled=softly(e,up-.8,up+.3), stands=(flips ? .25 : 1)*softly(e,.2,.65)*(1-settled);
    end=vec(.5*side*taken,-.45*stands,mixed(mixed(-tail,-tail-length-1,taken),-slack,settled));
    tip=[(-1.2+.10*Math.sin(7*e))*stands,-Math.PI*side*softly(e,.05,1),(flips ? 2*Math.PI*side*softly(e,.05,.95) : .3*Math.sin(5*e)*stands)-.22*side*bump(from,from+quick)];
  } else {
    const s=spills[cause], {x,z,pitch,roll,rise,flip,from:start}=s, go=softly(e,0,s.go), back=softly(e,up,grab[0]), spun=(1-afloat)*softly(e,.05,s.spin), air=e<.72 ? rise*e-(rise+.9)*e*e/.72 : -.648;
    body=vec(side*mixed(x*go,.5,back),mixed(air-s.deep*softly(e,.6,1.1),0,afloat),z*go*(1-back));
    spin=[pitch*spun,0,side*roll*spun];
    const dug=cause==='dig' ? softly(e,0,.22)*(1-softly(e,.3,.75)) : 0, shot=softly(e,start,start+s.shot), settled=softly(e,up-.6,up+.4);
    const hop=s.hop*bump(Math.max(0,start-.15),start+.75);
    end=vec(mixed(0,body.x,shot)-side*(cause==='dig' ? .8 : .1)*Math.sin(Math.PI*shot),hop+.6*dug,mixed(-tail,body.z+s.far*mixed(slack+.7,slack,settled),shot));
    tip=[.95*dug-(cause==='back' ? .5*softly(e,0,.18)*(1-softly(e,.4,.95)) : 0),.4*side*bump(.2,up),!flip ? .12*side*bump(0,.9) : cause==='back' && !flips ? .4*side*bump(.1,.9) : 2*Math.PI*side*softly(e,start+flip[0],start+flip[1])];
  }
  end=mix3(end,vec(body.x,0,caught ? -.5 : .5),hauled);
  const [a,b,c]=tip;
  out.board=plus(end,vec(Math.sin(b)*Math.cos(a),-Math.sin(a),Math.cos(b)*Math.cos(a)),tail);
  out.tip=[a,b*(1-near),c];
  if (near>0) {
    const way=mixed(caught ? -Math.PI*side : 0,-.5*Math.PI*side,near), far=mixed(.5+tail,.5,near);
    out.board=vec(.5*side+far*Math.sin(way),0,far*Math.cos(way));
  }
  body.x*=1-on;
  return {...out,body,spin};
}
function swimPose(e,seed) {
  const hip=vec(0,.10,-.20);
  return pose(hip,collarOver(hip,0,-.04,1),{arch:.01,gaze:[0,.35],hands:pair(.09,.17,.62),elbows:pair(.9,.1,.5),palms:both([.6,0]),
    feet:sides((s,i)=>vec(.11*s,.08+.09*Math.sin(5*e+seed+Math.PI*i),-1.03)),knees:pair(.2,-1,0),toes:[[-.1,2.7],[.1,2.7]]});
}
// Afloat beside the board: wipes the eyes, looks round, hauls the leash hand over hand and takes the rail.
function fetchPose(e,clock,seed,{wipe,look,haul,beat,near},side,back) {
  const a=2.6*clock+seed, hip=vec(0,-.62,-.05), kick=.12, elbows=pair(.6,-.5,-.5);
  elbows[0]=mix3(elbows[0],vec(-.7,-.5,.3),wipe);
  const hands=sides((s,i)=>{
    const f=(.5*beat+.5*i)%1, u=f<0 ? f+1 : f, held=1-softly(u,.5,.98), drawn=softly(u,0,.42);
    const afloat=vec((.40+.09*Math.sin(a+i))*s,-.16+.03*Math.cos(a+i),.22+.06*Math.cos(a+i)), free=i ? afloat : mix3(afloat,vec(-.05+.05*Math.sin(9*e),.17,.14),wipe);
    return mix3(mix3(free,vec(.05*s,.03+.12*(1-held)*softly(u,.5,.7)-.05*drawn,.14+.38*(1-drawn*held)),haul),vec(-.46*side,.12,.24*s*side+.02),near);
  });
  return pose(hip,collarOver(hip,.03*Math.sin(a),1,.16),{arch:.01,gaze:[.3*Math.sin(.7*clock+seed)+back*look,-.12,0],hands,elbows,palms:both([.8*(1-haul),.2*(1-haul)]),
    feet:sides((s,i)=>vec(.14*s,-1.38+kick*Math.sin(a+Math.PI*i),-.10+kick*Math.cos(a+Math.PI*i))),knees:pair(.3,0,1),toes:both([0,.9])});
}
function flipped(p) {
  const over=v=>vec(-v.x,v.y,v.z), swapped=([a,b])=>[over(b),over(a)], [turn,tilt,roll=0]=p.gaze;
  return {...p,hip:over(p.hip),collar:over(p.collar),pelvis:-p.pelvis,chest:-p.chest,turn:-p.turn,gaze:[-turn,tilt,-roll],hands:swapped(p.hands),elbows:swapped(p.elbows),
    palms:[p.palms[1],p.palms[0]],feet:swapped(p.feet),knees:swapped(p.knees),toes:[1,0].map(i=>[-p.toes[i][0],p.toes[i][1]])};
}
export {
  apartAt, apartOf, between2, boardKinds, body, bodyOf, closeout, cordOf, diving, fetchPose, flipped, foamFront, hangPose, inner3, kickPose, kneeDive,
  leapPose, leashOf, leastWave, lessonOf, lessonTime, lieDown, lineAt, lineSpeed, longboardWave, losesBoard, losing, mix3, mixed, mountTime, moveAt, offsetPose,
  paddlePose, pair, plus, popUp, pose, pronePose, rideLine, ridePose, scaled, seatPose, sitPose, size3, slidePose, slideUp, softly, spillOf, spills,
  surferOf, swimPose, tailOf, takeoffs, tethered, trailOf, tumblePose, unit3, vec, wadePace, wadePose, weightAt};
