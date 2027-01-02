import {carKinds, carStands, gradeRoads, hashed, metresAfter, pavedRoads, planTrips, roadRows, stays, streetLife, strideTime, trackWay, tripAt, turnTo} from './shore.js';
import {
  apartAt, apartOf, between2, boardKinds, body, bodyOf, closeout, cordOf, diving, fetchPose, flipped, foamFront, hangPose, inner3, kickPose, kneeDive,
  leapPose, leashOf, leastWave, lessonOf, lessonTime, lieDown, lineAt, lineSpeed, longboardWave, losesBoard, losing, mix3, mixed, mountTime, moveAt, offsetPose,
  paddlePose, pair, plus, popUp, pose, pronePose, rideLine, ridePose, scaled, seatPose, sitPose, size3, slidePose, slideUp, softly, spillOf, spills,
  surferOf, swimPose, tailOf, takeoffs, tethered, trailOf, tumblePose, unit3, vec, wadePace, wadePose, weightAt} from './surfer.js';
import {direct, reelHour} from './cinema.js';
import {bakeHeight} from './gpu/outline.js';
// The surf scene. Metres and seconds: x along the beach, y up, +z toward the shore.
// Random numbers from 0 to 1, the same after every start.
function seeded(seed) {
  return ()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
}
// Linear dispersion at breaking depth (height/.78). Radians per metre.
function waveNumber(period, height) {
  const omega = 2 * Math.PI / period, depth = Math.max(.2, height / .78);
  let k = omega / Math.sqrt(9.81 * depth);
  for (let i = 0; i < 6; i++) {
    const t = Math.tanh(k * depth);
    k -= (k * t - omega * omega / 9.81) / (t + k * depth * (1 - t * t));
  }
  return k;
}

// Ten sets as crest numbers: first and last of each, then the cycle length. All 0 without a rhythm.
function setPlan(period,rhythm) {
  const plan=new Float32Array(22);
  if (!(rhythm?.[1]>0 && rhythm[2]>rhythm[1] && rhythm[3]>=2)) return plan;
  const [mean,lo,hi,waves]=rhythm;
  const cycle=Math.round(600*mean/period);
  if (cycle<70) return plan;
  const extra=Math.round(10*(waves-2));
  const four=Math.round(10*(1-1/(waves-1))**2);
  const ranks=[4,0,7,3,9,2,6,8,1,5];
  let elapsed=0;
  for(let i=0;i<10;i++){
    const rank=(2+7*i)%10;
    const count=rank<four ? 4 : rank<extra-four ? 3 : 2;
    const p=(ranks[i]+.5)/10;
    elapsed+=60*(lo+(hi-lo)*Math.log(.9/(1-p))/Math.log(9))/period;
    const start=plan[i*2];
    plan[i*2+1]=start+count-1;
    plan[i*2+2]=Math.max(start+count+3,Math.min(cycle-7*(9-i),Math.round(elapsed)));
  }
  plan[20]=cycle;
  return plan;
}
function crestIndex(wave,gap) {
  const i=Math.floor(wave/gap);
  return wave>=Math.round((i+1)*gap) ? i+1 : i;
}
// [first crest of this set, of the next set, number of the next set].
function setWindow(wave,gap,plan) {
  if (plan?.[20]) {
    const cycle=Math.floor(wave/plan[20]), base=plan[20]*cycle;
    let i=0;
    while(plan[i+2]<=wave-base)i+=2;
    return [base+plan[i],base+plan[i+2],cycle*10+i/2+1];
  }
  const i=crestIndex(wave,gap);
  return [Math.round(i*gap),Math.round((i+1)*gap),i+1];
}
// Up to four waves per set, as shares of the face: Forristall's tail above .85.
function setHeights(plan) {
  const heights=new Float32Array(40);
  if (!plan[20]) return heights;
  const order=[], random=seeded(14);
  for (let i=0;i<40;i++) {
    const luck=random(), start=2*Math.floor(i/4);
    if(i%4<=plan[start+1]-plan[start]) order.push({i,luck});
  }
  order.sort((a,b)=>a.luck-b.luck);
  const tail=Math.exp(-2.263*(1.27*.85**1.25)**2.126);
  order.forEach(({i},rank)=>{
    const share=tail*(rank+.5)/order.length;
    heights[i]=((-Math.log(share)/2.263)**(1/2.126)/1.27)**.8;
  });
  for (let i=0;i<10;i++) {
    const count=plan[2*i+1]-plan[2*i]+1, set=Array.from(heights.subarray(4*i,4*i+count)).sort((a,b)=>b-a);
    (count===2 ? [0,1] : count===3 ? [1,0,2] : [2,0,1,3]).forEach((r,j)=>heights[4*i+j]=set[r]);
  }
  return heights;
}
// Waves between the sets: Forristall below .85. Capped, or they would count as set waves.
const lullShare=.08696, lullMean=.649, lullCap=.78;
const lullFace=(q,lull,beat)=>beat*Math.min(lullCap,q+Math.max(0,q-.5)*(lull-lullMean)/(lullMean-.5));
function lullDraw(m) {
  let h=(Math.imul(m,747796405)+2891336453)>>>0;
  h=Math.imul((h>>>((h>>>28)+4))^h,277803737)>>>0;
  h=((h>>>22)^h)>>>0;
  return Math.round(((Math.max(0,-Math.log(lullShare+(1-lullShare)*h*2.3283064e-10))/2.263)**(1/2.126)/1.27)**.8/.85*255)/255*.85;
}
function lullWaves(j,cycle) {
  const i=((j%cycle)+cycle)%cycle&2047;
  return [lullDraw(i),lullDraw((i+1)%cycle&2047)];
}
function lullTable(data,cycle) {
  if (cycle>0) for (let i=0;i<2048;i++) lullWaves(i,cycle).forEach((q,c)=>data[4*(2048+i)+c]=Math.round(q/.85*255));
}
// Wave height at a time, as a share of the face. Twin of groupHeight() in setShader.
function groupHeight(time,omega,interval,plan,heights,lull,beat) {
  return groupAlong(time,omega,interval,plan,heights)(lull,beat);
}
// The same for many places along one crest: lull and beat differ from place to place, the rest is worked out once.
function groupAlong(time,omega,interval,plan,heights) {
  const cycle=plan[20];
  if (!cycle) {
    const between=softly(Math.abs(time-interval*Math.round(time/interval))*omega,4.7,11);
    return (lull,beat)=>beat*(1+(lull-1)*between);
  }
  const waves=time*omega/(2*Math.PI);
  const t=waves-cycle*Math.floor((waves+1)/cycle), j=Math.floor(t), [here,next]=lullWaves(j,cycle);
  for (let i=0;i<10;i++) {
    const start=plan[2*i], end=plan[2*i+1];
    const edge=Math.max(start-t,t-end);
    if (edge>=1) continue;
    const u=Math.max(0,Math.min(end,t)-start), j=Math.min(2,Math.floor(u));
    const a=4*i+j, off=softly(edge,0,1), beside=t>end ? next : here;
    const set=heights[a]+(heights[a+1]-heights[a])*softly(u-j,0,1);
    return (lull,beat)=>set+(lullFace(beside,lull,beat)-set)*off;
  }
  const on=softly(t-j,0,1);
  return (lull,beat)=>{ const a=lullFace(here,lull,beat); return a+(lullFace(next,lull,beat)-a)*on; };
}
// Height bands along a crest: amplitude, rad per metre, turn per wave phase, start. For crestLead() and barUneven().
const crestBands=[[.40,.071,-.19,0],[.46,.19,0,.071*29-Math.PI/2],[.20,.038,0,.13*29-Math.PI/2]], crestCentre=20;
const crestFade=x=>Math.exp(-((x/crestCentre)**2)), crestBend=(r,fade)=>r*(1-.3*Math.max(0,r))+.03*(1-fade);
// A wave keeps its height rise(number) and passes over to the next one's only in the trough.
function fromWaveTo(rise,phase) {
  const waves=phase/(2*Math.PI), n=Math.floor(waves), t=Math.max(0,Math.min(1,(waves-n-.25)/.5)), here=rise(n);
  return here+(t ? rise(n+1)-here : 0)*t*t*(3-2*t);
}
// Pinned to 0 at x=0, where the forecast face stands.
function crestShape(x,phase) {
  const [[a0,l0,w0,s0],[a1,l1,w1,s1],[a2,l2,w2,s2]]=crestBands, fade=crestFade(x);
  const bands=(x,phase)=>a0*Math.cos(l0*x+w0*phase+s0)+a1*Math.cos(l1*x+w1*phase+s1)+a2*Math.cos(l2*x+w2*phase+s2);
  const rise=n=>bands(x,2*Math.PI*n)-bands(0,2*Math.PI*n)*fade;
  return fromWaveTo(rise,phase);
}
// The crest as drawn: two slow bands that also place the break, two short ones from the beach's seed.
const crestSlow=[[.40625,.0703125,0,-.19],[.203125,.0390625,.13*29-Math.PI/2,0]], crestShort=[[.40625,.078125,.0625],[.21875,.15625,.078125]],
  crestSteps=[.618034,.7548777], crestDrawnTop={cap:.1875,deep:.546875,floor:1.375,lift:.08203125,knee:.25,flip:.125};
const crestHigh=(x,n)=>crestSlow.reduce((sum,[a,along,start,wave])=>sum+a*Math.cos(along*x+start+2*Math.PI*wave*n),0);
function crestDrawnBend(r,fade) {
  const {cap,deep,floor,lift,knee}=crestDrawnTop, low=Math.max(0,-r);
  return (r>0 ? r*(1-cap*r) : -floor*Math.tanh(low*(1+deep*smooth01(low/knee))/floor))+lift*(1-fade);
}
function crestSeedOf(id) {
  let h=2166136261;
  for (const c of id ?? '') h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
  return [(h&1023)/1024,(h>>>10&1023)/1024];
}
// Twin of crestRise() in setShader: the riders' wave is as high as the drawn one.
function crestDrawn(x,phase,uneven,sea,rise=crestDrawnShape(x,phase,sea)) {
  const focus=sea?.bankLine ? barFocus(sea,x) : 1;
  return uneven ? (1+uneven*crestDrawnBend(rise,crestFade(x)))*focus : focus;
}
function crestWave(x,n,sx,sy) {
  const [[a0,l0,s0,w0],[a1,l1,s1,w1]]=crestSlow, [[b0,m0,r0],[b1,m1,r1]]=crestShort, turn=2*Math.PI;
  const u=frac(crestSteps[0]*n+sx), v=frac(crestSteps[1]*n+sy);
  return a0*Math.cos(l0*x+s0+turn*w0*n)+a1*Math.cos(l1*x+s1+turn*w1*n)+b0*Math.cos((m0+r0*u)*x+turn*v)+b1*Math.cos((m1+r1*v)*x+turn*u+2);
}
const crestNone={x:0,y:0,z:0};
function crestDrawnShape(x,phase,sea) {
  const seed=sea?.crestSeed?.value ?? crestNone, fade=crestFade(x);
  const rise=n=>crestWave(x,n,seed.x,seed.y)-crestWave(0,n,seed.x,seed.y)*fade;
  const r=fromWaveTo(rise,phase), {flip}=crestDrawnTop, a=r<flip && sea?.bankLine ? barsAt(sea,x,3) : 0;
  return a ? r-2*a*Math.max(0,Math.min(1,1-(1-barsAt(sea,x,1))*seed.z))*r*(1-smooth01((r+flip)/(2*flip))) : r;
}
// Earliest throw in metres past the bank: a close-out starts at its highest places, not all at once.
function throwFirst(sea,x,phase) {
  const apart=Math.min(20,Math.max(8,5*sea.face.value));
  return -7+peelSlope*apart*(1-smooth01((crestDrawnShape(x,phase,{crestSeed:sea.crestSeed})+1.4)/2.6))*(1-crestFade(x));
}
// bankLine: one texel per metre, x from -512 to 512. A table, as the wave shader is near its size limit.
// r start of the break, g crest height, a how much bars count.
// r has a row per wave, the others are the same in all. After 21 waves crestSlow is back (.19 * 21 = 3.99 turns).
const barTexels=1024, barWaves=21;
const barOrigin=r=>5.1*r-2.56, barByte=origin=>Math.round(50*(Math.max(-2.56,Math.min(2.54,origin))+2.56));
const bars={
  // pace in sqrt(g H), sway and round in face heights, angle in degrees, steep in peelSlope, shut in m/s, the others in metres or shares.
  pace:1.1,
  sway:[3.5,7],
  round:.65,
  angle:[30,60],
  steep:.95,
  shut:30,
  lead:6,
  late:12,
  far:26,
  between:-3,
  apart:36,
  back:4,
  gap:30,
  width:30,
  excess:.15,
  wall:.06,
  seen:150};
const barSure={seen:1,said:.6,inferred:.6,guess:.3};
const barHash=p=>{ p*=.1031; p-=Math.floor(p); p*=p+33.33; p*=p+p; return p-Math.floor(p); };
// How the waves of an hour break along their crests: run(x,n), the metres past the bank at which wave n goes white.
// Each starts at its peaks and peels from them at one angle: the mapped peaks, or the middle and the crest's highs.
// As many waves as the hour has close-outs shut: they run off every peak faster than anybody can ride.
function breakPlan(sea,spot,face,wet=()=>200) {
  const lineup=survey.lineups?.[spot.id], banks=!!lineup?.banks, lateral=spot.lateral??0, ease=(a,b)=>softly(face,a,b), rad=Math.PI/180;
  const crest=sea.omega.value/Math.max(sea.k.value,1e-3), pace=bars.pace*Math.sqrt(9.81*Math.max(.3,face)), high=Math.max(.5,face);
  const way=!banks ? 0 : lineup.wall==="L" ? 1 : lineup.wall==="R" ? -1 : 0;      // a wall peels one way, and closes steeply on the other
  // A wave runs in unbroken until it is too high for the depth: about a third of the surf zone there, less the last 6 m,
  // where a bore would not show, and further over a rip. In a narrow zone it peels flatter, so that peaks stay apart.
  const every=12, wide=Array.from({length:89},(_,i)=>wet(every*(i-44))), third=wide.map((w,i)=>.34*Math.max(0,Math.min(w,wide[i-1] ?? w,wide[i+1] ?? w)-6));
  const local=x=>{ const u=Math.max(0,Math.min(87.999,x/every+44)), i=Math.floor(u); return third[i]+(third[i+1]-third[i])*(u-i); };
  const most=Math.min(2.6/Math.max(sea.peelGain.value,1e-3),.34*wide.slice(41,48).sort((a,b)=>a-b)[3]), far=Math.max(2,way ? most : Math.min(bars.far,most));
  // The closed side of a wall rises nearly twice as fast as the open one, or it would be an A-frame.
  const slope=Math.min(way ? bars.steep*peelSlope/1.8 : Infinity,Math.tan(bars.angle[1]*rad),2*(far-bars.between)/bars.apart,Math.max(Math.tan(bars.angle[0]*rad),crest/pace));
  // The peel angle counts from the crest, which meets the bank at an angle of its own: metres past the bank per metre.
  // A little under what the throw can follow (peelSlope), or the lip falls where the wave has yet to break.
  const oblique=sea.incidence?.value ?? {x:0,y:1}, lean=side=>s=>Math.max(.05,Math.min(bars.steep*peelSlope,(slope*s+side*oblique.x)/Math.max(.3,oblique.y))), up=lean(1), down=lean(-1);
  const toUp=up(way<0 ? bars.back : 1), toDown=down(way>0 ? bars.back : 1), pitch=(far-bars.between)*(1/toUp+1/toDown);
  // The forecast face stands at the home peak, x=0. Peaks within 48 m are merged into it.
  const home={x:0,sure:.3,focus:1,plus:!banks,minus:!banks,short:2.5,first:true}, peaks=[home], gaps=[];
  if (banks) {
    for (const {x:at,dir:named,lv,sure} of lineup.peaks) {
      const dir=lineup.wall ?? named, x=at-lateral, w=barSure[sure]*(lv===3 && lineup.peaks.length>1 ? .04+.96*ease(1.1,1.9) : 1);
      const plus=/^[LB]/.test(dir), minus=/^[RB]/.test(dir);
      if (Math.abs(x)<48) Object.assign(home,{sure:Math.max(home.sure,w),plus:home.plus || plus,minus:home.minus || minus});
      else if (Math.abs(x)<500) peaks.push({x,sure:w,focus:w,plus,minus,short:dir.length>1 ? 1.5 : 2.5});
    }
    if (way) for (const p of peaks) p.short=bars.back;
    for (const {x:at,w,sure,big} of lineup.rips ?? []) {
      const x=at-lateral;
      if (Math.abs(x)<560) gaps.push({x,half:w/2,sure:barSure[sure]*(big ? ease(big-.6,big) : 1)});
    }
  }
  const top=x=>peaks.reduce((high,p)=>Math.max(high,p.focus*Math.exp(-(((x-p.x)/bars.width)**2))),0);
  const reach=x=>Math.min(most,local(x),far+bars.gap*Math.min(1,gaps.reduce((sum,g)=>sum+g.sure*Math.exp(-(((x-g.x)/g.half)**2)),0)));
  // Which waves of a round of the table shut, spread evenly over it. flat: their peel against the others'.
  const flat=Math.min(1,crest/(bars.shut*slope)), first=Math.floor(barWaves*barHash(crestSeedOf(spot.id)[0])), shuts=n=>((13*n+first)%barWaves+barWaves)%barWaves+.5<barWaves*sea.closing.value;
  // Every wave has an angle of its own, a quarter flatter to a tenth steeper, dealt out evenly over the round.
  const turn=n=>barHash(17*n+503+991*crestSeedOf(spot.id)[0]), turns=Array.from({length:barWaves},(_,n)=>n).sort((a,b)=>turn(a)-turn(b)), own=n=>.77*1.42**(turns.indexOf(n)/(barWaves-1));
  // r: metres past the bank at which a start breaks, later where the crest is lower. up, down: how fast that grows towards +x and -x.
  function starts(n) {
    const luck=i=>barHash(17*n+i+991*crestSeedOf(spot.id)[0]), fast=shuts(n) ? () => flat : s=>s*own(n), all=peaks.map(p=>({x:p.x,
      r:(p.first ? 0 : (1-p.sure)*bars.late)-bars.lead,up:up(fast(p.plus ? 1 : p.short)),down:down(fast(p.minus ? 1 : p.short))}));
    if (!banks) for (let x=-508;x<=508;x+=4) {
      const h=crestHigh(x,n);
      if (Math.abs(x)>.6*pitch && h>=crestHigh(x-4,n) && h>crestHigh(x+4,n)) all.push({x,r:10*Math.max(0,.6-h)-bars.lead,up:up(fast(1)),down:down(fast(1))});
    }
    all.sort((a,b)=>a.x-b.x);
    // Smaller peaks between two that lie further apart than they can peel.
    const found=[], ends=[{x:-540},...all,{x:540}];
    for (let i=1;i<ends.length;i++) {
      const a=ends[i-1], b=ends[i], deep=b.up && a.up ? reach((a.x+b.x)/2) : far, from=a.x+(a.up ? (deep-a.r)/a.up : 0), spare=b.x-(b.down ? (deep-b.r)/b.down : 0)-from;
      const more=spare>.35*pitch ? Math.max(1,Math.round(spare/pitch)) : 0;
      for (let j=0;j<more;j++) found.push({x:from+spare*(j+.5-.5*way)/more+(way ? 0 : .2*pitch*(luck(7*i+j)-.5)),r:bars.between+3*(luck(7*i+j+.5)-.5),up:up(fast(way<0 ? bars.back : 1)),down:down(fast(way>0 ? bars.back : 1))});
      if (b.up) found.push(b);
    }
    for (let i=1;i<found.length;i++) found[i].r=Math.min(found[i].r,found[i-1].r+found[i-1].up*(found[i].x-found[i-1].x));
    for (let i=found.length-2;i>=0;i--) found[i].r=Math.min(found[i].r,found[i+1].r+found[i+1].down*(found[i+1].x-found[i].x));
    return found;
  }
  // A side s metres from its peak. Parts of it peel faster and slower, softly: each side reads the same pattern from a place of its own, key.
  const sway=Array.from({length:3*barTexels},(_,i)=>bars.sway.reduce((sum,wide)=>{ const l=wide*high/(2*Math.PI); return sum+.22*l*Math.sin(i/l); },0));
  function side(steep,s,key) {
    const from=Math.floor(barTexels*barHash(key)), i=Math.min(3*barTexels-2,from+Math.floor(s)), t=s-Math.floor(s);
    return steep*s+Math.min(steep,slope)*(sway[i]+(sway[i+1]-sway[i])*t-sway[from]);
  }
  const plans=[];
  function run(x,n,deep=reach(x)) {
    const s=plans[n]??=starts(n);
    let i=0;
    while (i<s.length && s[i].x<=x) i++;
    const a=s[i-1], b=s[i];
    return Math.min(deep,a ? a.r+side(a.up,x-a.x,a.x+31*n) : 1e3,b ? b.r+side(b.down,b.x-x,b.x+31*n+7) : 1e3);
  }
  // run() at every texel, rounded over the peaks and where two breaks meet, for lip, sea, foam and riders alike.
  const limits=Array.from({length:barTexels},(_,i)=>reach(i-511.5)), half=Math.ceil(2.5*bars.round*high);
  const bell=Array.from({length:2*half+1},(_,i)=>Math.exp(-.5*((i-half)/(bars.round*high))**2)), whole=bell.reduce((a,b)=>a+b,0);
  function row(n) {
    const sharp=limits.map((deep,i)=>run(i-511.5,n,deep));
    return sharp.map((_,i)=>{ let sum=0; for (let j=-half;j<=half;j++) sum+=bell[j+half]*sharp[Math.max(0,Math.min(barTexels-1,i+j))]; return sum/whole; });
  }
  return {banks,peaks,wall:banks ? lineup.wall : null,slope,far,pitch,top,reach,shuts,starts,side,run,row,excess:way ? bars.wall : bars.excess};
}
// Fills bankLine from the plan. counts: how much mapped bars shape the crest, 0 on a day of close-outs.
function barField(sea,spot,face,counts,wet) {
  const map=sea.bankLine.value, data=map.image.data, plan=breakPlan(sea,spot,face,wet), {banks,top,row,excess}=plan;
  map.needsUpdate=true;
  const straight=banks ? 1 : sea.sectionBands?.value ?? 1, on=banks ? counts : 0;
  const high=Array.from({length:barTexels},(_,i)=>Math.round(255*(1-on*excess*(1-top(i-511.5)))));
  for (let n=0;n<data.length/(4*barTexels);n++) row(n).forEach((run,i)=>{
    const at=4*(n*barTexels+i);
    data[at]=barByte(.375-Math.max(-2,Math.min(2.875,sea.peelGain.value*straight*run)));
    data[at+1]=high[i];
    data[at+3]=Math.round(255*on);
  });
  return banks && {...plan,on};
}
const seenAlong=Array.from({length:2*bars.seen/5+1},(_,i)=>5*i-bars.seen);
// The bars already make the crest uneven. Turns the bands down so that the total spread stays the same.
// own: the bands of some waves along the crest without bars, barred: with them.
function unevenOver(sea,uneven,own,barred=own) {
  const share=v=>{ const mean=v.reduce((a,b)=>a+b,0)/v.length; return Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/v.length)/mean; };
  const focus=seenAlong.map(x=>barFocus(sea,x)), crest=u=>share(barred.map((b,i)=>focus[i%focus.length]*(1+u*b))), wanted=share(own.map(b=>1+uneven*b));
  let low=0, high=1.5*uneven;
  if (crest(high)<=wanted) return high;
  for (let n=0;n<20;n++) { const u=(low+high)/2; if (crest(u)<wanted) low=u; else high=u; }
  return high;
}
const barUneven=(sea,uneven)=>unevenOver(sea,uneven,[0,1,2,3].flatMap(n=>seenAlong.map(x=>crestBend(crestShape(x,2*Math.PI*n),crestFade(x)))));
function barUnevenDrawn(sea,uneven) {
  const seed=sea.crestSeed?.value ?? crestNone, alone={crestSeed:{value:{x:seed.x,y:seed.y,z:0}}};
  const bands=on=>[0,1,2,3,4,5,6,7].flatMap(n=>seenAlong.map(x=>crestDrawnBend(crestDrawnShape(x,2*Math.PI*n,on),crestFade(x))));
  return unevenOver(sea,uneven,bands(alone),bands(sea));
}
const frac=v=>v-Math.floor(v);
// One channel of bankLine at x, 0 to 1, filtered as the GPU does it. row: peelRow().
function barsAt(sea,x,c,row=0) {
  const data=sea.bankLine.value.image.data, u=Math.max(0,Math.min(barTexels-1,x+511.5)), i=Math.min(barTexels-2,Math.floor(u));
  const rows=data.length/(4*barTexels), n=Math.floor(row), t=row-n;
  const cell=n=>{ const k=4*(barTexels*(((n%rows)+rows)%rows)+i)+c; return data[k]+(data[k+4]-data[k])*(u-i); };
  return (t ? cell(n)*(1-t)+cell(n+1)*t : cell(n))/255;
}
// Row of bankLine for a crest phase: a wave keeps its own and passes over to the next one's in the trough.
function peelRow(phase) {
  const w=phase/(2*Math.PI), n=Math.floor(w);
  return n+smooth01((w-n-.25)/.5);
}
const planRange=85, planStep=4, planReach=300, planFade=250;
// Refraction: runs each part of the crest in over the bed for the time the home peak needs.
function refractionLag(spot,offset,width,arc,tide,face,period) {
  const a=spot.facing*Math.PI/180, sin=Math.sin(a), cos=Math.cos(a), k0=(2*Math.PI/period)**2/9.81, omega=2*Math.PI/period;
  const breaking=Math.max(.65,face/.78), step=2, cols=Math.round(1024/planStep)+1, home=Math.round(512/planStep);
  const depth=(x,q)=>{ const h=tide-groundAt(spot,cos*x+sin*q,-sin*x+cos*q); return Number.isFinite(h) ? h : 60; };
  const slow=h=>k0/omega/Math.sqrt(Math.tanh(k0*Math.min(60,Math.max(breaking,h))));
  const bank=x=>offset+(width ? bendAt(arc,width,x) : 0);
  let due=0;
  for (let q=bank(0)+planReach;q>bank(0);q-=step) due+=step*slow(depth(0,q-.5*step));
  const plan=new Float64Array(cols);
  for (let j=0;j<cols;j++) {
    const x=planStep*j-512, edge=bank(x);
    let t=0, q=edge+planReach;
    while (q>edge-200) {
      const h=depth(x,q-.5*step), dt=step*slow(h);
      if (h<=0) break;
      if (t+dt>=due) { q-=step*(due-t)/dt; break; }
      t+=dt; q-=step;
    }
    plan[j]=q-edge;
  }
  const even=new Float64Array(cols);
  for (let j=0;j<cols;j++) {
    let sum=0, weight=0;
    for (let i=-5;i<=5;i++) { const n=j+i; if (n<0 || n>=cols) continue; const w=Math.exp(-.5*(i*planStep/8)**2); sum+=w*plan[n]; weight+=w; }
    even[j]=sum/weight;
  }
  let sx=0, sy=0, sxx=0, sxy=0, n=0;
  for (let i=-6;i<=6;i++) { const x=i*planStep, y=even[home+i]; sx+=x; sy+=y; sxx+=x*x; sxy+=x*y; n++; }
  const slope=(n*sxy-sx*sy)/(n*sxx-sx*sx), level=sy/n;
  for (let j=0;j<cols;j++) even[j]-=level+slope*planStep*(j-home);
  for (let j=home+1;j<cols;j++) even[j]=Math.max(even[j-1]-planStep,Math.min(even[j-1]+planStep,even[j]));
  for (let j=home-1;j>=0;j--) even[j]=Math.max(even[j+1]-planStep,Math.min(even[j+1]+planStep,even[j]));
  return even;
}
// Fills crestBend: how far the crest at x runs ahead of the plain wave, in metres. Half floats, as 8 bits make stairs of 67 cm in it, and
// a curve without corners through the knots of refractionLag().
function crestPlan(sea,spot,offset,width,arc,tide,face,period) {
  if (!sea.incidence) return;
  const map=sea.crestBend.value, {metres,half}=map, {y,z}=sea.incidence.value, rate=sea.k.value*Math.max(.3,y);
  const lag=spot && survey.beaches?.[spot.id] ? refractionLag(spot,offset,width,arc,tide,face,period) : null;
  for (let i=0;i<barTexels;i++) {
    const x=i-511.5, wiggle=z*smooth01(x*x/400)*(.28*Math.sin(.087*x+1.16)+.12*Math.sin(.28*x));
    let bend=0;
    if (lag) {
      const u=(x+512)/planStep, j=Math.floor(u), f=u-j, g=1-f, knot=n=>lag[Math.max(0,Math.min(lag.length-1,j+n))];
      bend=(g*g*g*knot(-1)+(4-3*f*f*(2-f))*knot(0)+(4-3*g*g*(2-g))*knot(1)+f*f*f*knot(2))/6;
    }
    metres[i]=Math.max(-planRange,Math.min(planRange,bend-wiggle/rate));
    map.image.data[4*i]=half(metres[i]);
  }
  map.needsUpdate=true;
}
function crestPlanAt(sea,x) {
  const {metres}=sea.crestBend.value, u=Math.max(0,Math.min(barTexels-1,x+511.5)), i=Math.min(barTexels-2,Math.floor(u));
  return metres[i]+(metres[i+1]-metres[i])*(u-i);
}
function barFocus(sea,x) {
  return barsAt(sea,x,1);
}
// How soon the crest at x breaks: half white at .375, peelGain per metre past the bank. Twin in GLSL.
function peelDrive(sea,x,crestPhase) {
  return peelWait(sea,x,crestPhase)[0];
}
const pointBreaks=new Set(['arrifana-point','carrapateira-left','ponta-ruiva','ingrina','zavial-point']);
// At a point the crest meets the bank at an angle and peels by itself: the bands fade out there.
function sectionBandsFor(spot,along,across) {
  return pointBreaks.has(spot.id) ? 1-smooth01((Math.abs(along)/Math.max(.3,across)-.47)/(.70-.47)) : 1;
}
// Over mapped bars a leading part of the crest waits, so the break still starts where the bars say.
function peelWait(sea,x,crestPhase=0) {
  const origin=barOrigin(barsAt(sea,x,0,peelRow(crestPhase))), late=Math.max(-2.56,origin+barsAt(sea,x,3)*sea.peelGain.value*Math.min(0,crestPlanAt(sea,x)));
  return [late,late-origin];
}
// High parts of a crest (rise: crestDrawnShape()) stand up first, low ones catch up at the bank. out: metres outside it.
function crestLag(rise,uneven,out) {
  return uneven && out>8 ? 1-.6*smooth01((out-8)/62)*smooth01(uneven/.1)*(1-smooth01((rise+1.1)/1.1)) : 1;
}
const smooth01=t=>{ t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };
// Logistic chance that a wave throws, by the log of its face. Must match throws() in character.py.
const lipChance={start:-1.60,steep:2.82};
function throwOdds(face) {
  return 1/(1+Math.exp(-lipChance.start-lipChance.steep*Math.log(Math.max(.2,face))));
}
// How a wave breaks. Its lip lands X wave heights ahead of the crest: limit, plus what its height gives (throwOdds(), spread is how much
// waves of one height differ), the slope of the bed where it breaks, the period and the wind. Below the limit it crumbles, without any lip.
// A tank gives .6 for bed and period (ln of slope and of period). Films of our beaches show height clearly and the bed hardly, so they count less.
const throwLaw={limit:.72,spread:.09,bed:.15,slope:1/29,period:.35,usual:13,wind:.09,least:1.1};
const heightPush=H=>throwLaw.spread*(lipChance.start+lipChance.steep*Math.log(Math.max(.2,H)));
const bedPush=slope=>throwLaw.bed*Math.log(Math.min(.3,Math.max(.004,slope))/throwLaw.slope);
// onshore: wind toward the beach in m/s. It counts against the speed of the wave.
const hourPush=(face,period,onshore)=>throwLaw.period*Math.log(period/throwLaw.usual)-throwLaw.wind*Math.min(2,Math.max(-1,onshore/Math.sqrt(9.81*Math.max(.3,face)/.78)));
const luckPush=draw=>{ const q=Math.min(.998,Math.max(.002,draw)); return throwLaw.spread*Math.log((1-q)/q); };
// push: of bed, hour and luck together.
const landsAt=(H,push)=>throwLaw.limit+heightPush(H)+push;
// Strength P, 0 to 1, of a wave that lands at X, and whether it throws: small waves need more, under a metre none does.
// The outline (gpu/outline.js) has no lip up to the first strength of lipEdge and a whole one from the second: no wave stands between.
const lipEdge=[.4,.45];
const strengthOf=X=>X<throwLaw.limit ? lipEdge[0]*Math.min(1,Math.max(0,(X-.33)/(throwLaw.limit-.33))) : lipEdge[1]+(1-lipEdge[1])*Math.min(1,(X-throwLaw.limit)/(1.2-throwLaw.limit));
// Along the crest, where so much of a lip (0 to 1, evened out over throwEven) is left: see waveMaps().
const strengthAt=(P,lip)=>{ const much=softly(lip,0,1), low=Math.min(P,lipEdge[0]); return low+(lipEdge[0]-low)*softly(lip,0,.01)+(lipEdge[1]-lipEdge[0])*softly(much,0,.8)+Math.max(0,P-lipEdge[1])*softly(much,.7,1); };
// The throw of whole stretches of crest, from what each column decides for itself. each(i): the cell i places aside: when it throws (metres of
// run), 1 a lip, 0 crumbles, -1 the wave does not break there, its height, its strength.
// No stretch of lip, and no gap in one, is shorter than throwLong faces: a lip needs .7 wave heights on either side to grow out of the crest, so
// a shorter one would never be whole. Toward its ends it gets weaker over the same length.
// Water that does not break starts nothing, it follows its neighbours as an open shoulder: the lip beside it begins inside and comes later
// toward that end, peelSlope m per metre of crest, and the shoulder goes on like that.
const throwLong=1.5, throwLeast=face=>Math.min(18,Math.max(1,Math.round(throwLong*face*(throwCells-1)/(2*throwHalf))));
function wholeThrow(each,least) {
  const later=peelSlope*2*throwHalf/(throwCells-1), reach=(from,way)=>{ let last=0, first=0; for (let i=1;i-last<=least && last<2*least;i++) if (each(from+way*i)[1]>0) { last=i; first||=i; } return [last,first]; };
  // When the breaking water on these sides, i cells away or more, gets here as a shoulder, if that is before most. All sides at once: the near one ends the search.
  const followed=(sides,i,most)=>{
    for (;sides.length && later*i+throwOuter<most;i++) sides=sides.filter(way=>{
      if (each(way*i)[1]<0) return true;
      const long=each(way*i)[1]>0 ? reach(way*i,way)[0]+1 : 0, far=i+(long<least ? 0 : Math.min(least,long>>1));
      most=Math.min(most,each(way*far)[0]+later*far);
      return false;
    });
    return most;
  };
  const [run,own,tall,P]=each(0), [a,from]=reach(0,-1), [b,to]=reach(0,1);
  if ((own>0 || from && to && from+to-1<least) && a+b+1>=least) {
    const far=Math.min(least,(a+b+1)>>1), inside=a<far && each(-a-1)[1]<0 ? far-a : b<far && each(b+1)[1]<0 ? b-far : 0;
    const when=Math.min(lipCarry,each(inside)[0]+later*Math.abs(inside));
    return [inside ? followed([-Math.sign(inside)],(inside>0 ? a : b)+1,when) : when,1,tall,lipEdge[1]+Math.max(0,P-lipEdge[1])*softly(Math.min(a,b)+.5,0,least)];
  }
  const when=own<0 ? followed([-1,1],1,lipCarry) : run;
  return [when,0,tall,Math.min(P,lipEdge[0])];
}
// When a column throws that waits for its neighbours. each(i): the cell i places aside, as above. later(i): how much later the crest gets to
// that place than here, by its bend and the swell's angle, in the same metres. latest(i): the most that each(i)[0]+later(i) can be.
// Water that does not break keeps nobody waiting.
function waitedThrow(each,later,latest) {
  const step=waitSlope*2*throwHalf/(throwCells-1), own=each(0);
  let when=own[0];
  if (own[1]>=0) for (let i=1;i<=waitCells;i++) for (const at of [-i,i]) if (latest(at)-step*i>when) {
    const there=each(at);
    if (there[1]>=0) when=Math.max(when,there[0]+later(at)-step*i);
  }
  return [when,...own.slice(1)];
}
const throwsWith=(H,push)=>heightPush(H)+push>=10*Math.max(0,throwLaw.least-H);
function waveDraw(n) {
  let h=Math.imul(n,2)+0x2545f491|0;
  h=Math.imul(h^h>>>16,0x85ebca6b); h=Math.imul(h^h>>>13,0xc2b2ae35);
  return ((h^h>>>16)>>>0)/4294967296;
}
function waveSeed(n,salt) {
  const permute=x=>((34*x+1)*x)%289;
  return permute(permute(((n%289)+289)%289)+17*salt)/289;
}
// The plunges texture has one column per wave number modulo 2048.
const plungeWaves=2048;
// Row 0: r strength and a throws or not, both in the middle of the beach, g the push of hour and luck. Row 1: lullTable(), b a seed.
// Row 2: four seeds. Rows 3 to 5: bedTable().
const plungeRows=6, pushRange=[-1.2,2], bedRange=[-.35,.7], bedSteps=[-20,8], bedColumns=1024;
const packed=(v,[from,wide])=>Math.round(255*Math.min(1,Math.max(0,(v-from)/wide))), unpacked=(v,[from,wide])=>from+wide*v/255;
function plungeTable(data,face,period,interval,plan,heights,between,onshore=0,slopeFor=()=>throwLaw.slope) {
  const omega=2*Math.PI/period, cycle=plan[20], hour=hourPush(face,period,onshore), beds=Array.from({length:33},(_,i)=>bedPush(slopeFor(face*i/20)));
  // The highest wave of a set has the luckiest draw of that set, the wave it comes from takes the other one: as many throw as without.
  const top=s=>{ let best=0; for (let j=1;j<=plan[2*s+1]-plan[2*s] && j<4;j++) if (heights[4*s+j]>heights[4*s+best]) best=j; return plan[2*s]+best; };
  const sets=cycle ? Array.from({length:10},(_,s)=>({from:plan[2*s],to:plan[2*s+1],top:top(s)})) : [];
  function drawOf(n) {
    const base=cycle ? cycle*Math.floor((n+1)/cycle) : 0, set=sets.find(s=>n-base>=s.from && n-base<=s.to);
    if (!set) return waveDraw(n);
    let lucky=base+set.top;
    for (let j=set.from;j<=set.to;j++) if (waveDraw(base+j)<waveDraw(lucky)) lucky=base+j;
    return waveDraw(n===base+set.top ? lucky : n===lucky ? base+set.top : n);
  }
  let any=false;
  for (let i=0;i<plungeWaves;i++) {
    const n=i<plungeWaves-256 ? i : i-plungeWaves, m=2*Math.PI*n;
    const size=groupHeight(n*period,omega,interval,plan,heights,between*(1+.14*Math.cos(.39*m)),.94+.06*Math.cos(.72*m)), H=face*size;
    data[4*i+1]=packed(hour+luckPush(drawOf(n)),pushRange);
    const push=unpacked(data[4*i+1],pushRange)+beds[Math.min(32,Math.round(20*size))], throws=face>1 && throwsWith(H,push);
    data[4*i]=Math.round(255*strengthOf(landsAt(H,push)));
    data[4*i+3]=throws ? 255 : 0;
    for (let k=0;k<4;k++) data[4*(2*plungeWaves+i)+k]=Math.round(255*waveSeed(n,k+1));
    data[4*(plungeWaves+i)+2]=Math.round(255*waveSeed(n,8));
    any||=throws;
  }
  return any;
}
// What the bed gives each metre of crest where the wave breaks there: 12 places, from 20 m outside the bank inwards, 8 m apart.
// depthAt(x,into): water into metres inside the bank. The slope is the one the wave comes over, 24 m outside to 12 m inside the place,
// as the mean over 32 m of crest, along: cosine of the angle at which it comes in.
function bedSlope(depthAt,x,into,along=1) {
  let sum=0, count=0;
  for (let dx=-16;dx<=16;dx+=8) {
    const out=depthAt(x+dx,into-24), inside=Math.max(0,depthAt(x+dx,into+12));
    if (Number.isFinite(out) && Number.isFinite(inside)) { sum+=(out-inside)/36; count++; }
  }
  return count ? along*sum/count : throwLaw.slope;
}
function bedTable(data,depthAt,along) {
  const step=8, lines=bedColumns/step+1, rows=Array.from({length:12},(_,k)=>Array.from({length:lines},(_,i)=>bedPush(bedSlope(depthAt,step*i-bedColumns/2,bedSteps[0]+bedSteps[1]*k,along))));
  rows.forEach((line,k)=>{
    for (let i=0;i<bedColumns;i++) { const u=i/step, j=Math.floor(u); data[4*((3+(k>>2))*plungeWaves+i)+k%4]=packed(line[j]+(line[j+1]-line[j])*(u-j),bedRange); }
  });
}
// Twin of bedOf() in GLSL.
function bedAt(sea,x,into) {
  const data=sea.plunges.value.image.data, i=Math.min(bedColumns-1,Math.max(0,Math.floor(x+bedColumns/2))), v=Math.min(11,Math.max(0,(into-bedSteps[0])/bedSteps[1])), k=Math.min(10,Math.floor(v));
  const at=k=>data[4*((3+(k>>2))*plungeWaves+i)+k%4];
  return unpacked(at(k)+(at(k+1)-at(k))*(v-k),bedRange);
}
const plungeCell=(sea,n,channel)=>sea.plunges.value.image.data[4*(((Math.round(n)%plungeWaves)+plungeWaves)%plungeWaves)+channel];
const wavePush=(sea,n)=>unpacked(plungeCell(sea,n,1),pushRange);
const plungeAt=(sea,n)=>plungeCell(sea,n,0)/255, throwsAt=(sea,n)=>plungeCell(sea,n,3)>127;
// The thrown lip in wave heights H and sqrt(H/g), as the outline in gpu/outline.js has it. Pairs: for hardness 0, and what
// hardness 1 adds. span, drop: reach and fall of its tip. flight: from leaving the crest to landing. lead, below: where it leaves,
// ahead of and below the crest, level. shut: how long the tube stays open after landing. gpu/lip.js reads it too.
const lipThrow={span:[.33,.87],drop:[.714,.191],flight:[1.336,.336],lead:[.025,.345],below:[.006,.054],shut:.45};
const lipSpan=P=>lipThrow.span[0]+lipThrow.span[1]*P, lipDrop=P=>lipThrow.drop[0]+lipThrow.drop[1]*P;
// The tip flies from age .26 to 1.
const lipTime=P=>(lipThrow.flight[0]+lipThrow.flight[1]*P)/.74;
// Age of a throw: 0 face vertical, .26 the tip leaves, 1 it lands.
const lipAge=(P,sec,H)=>sec/Math.sqrt(Math.max(.1,H)/9.81)/lipTime(P)+.5;
const bankShader=`
uniform sampler2D bankLine, crestBend;
float bendOf(float x){ return texture2D(crestBend,vec2(x*.0009765625+.5,.5)).r; }
`;
// GLSL twins of the functions above: change both.
const setShader=`
uniform vec2 setPlan[11];
uniform vec4 setHeights[10];
uniform float uneven;
uniform vec4 crestSeed;
float crestLead(float x,float phase){
  vec2 X=vec2(x,0.), b=${crestBands.map(([a,along,wave,start])=>`${a.toFixed(2)}*cos(${along.toFixed(3)}*X${wave ? `+(${wave.toFixed(2)})*phase` : ''}${start ? `+(${start.toFixed(5)})` : ''})`).join('+')};
  return b.x-b.y*exp(-x*x/${(crestCentre**2).toFixed(1)});
}
vec4 crestWaves(float x,float n){
  vec4 w=vec4(n,n+1.,n,n+1.), u=fract(${crestSteps[0]}*w+crestSeed.x), v=fract(${crestSteps[1]}*w+crestSeed.y), X=vec4(x,x,0.,0.);
  return ${crestSlow.map(([a,along,start,turns])=>`${a}*cos(${along}*X${turns ? `+(${(2*Math.PI*turns).toFixed(7)})*w` : ''}${start ? `+(${start.toFixed(7)})` : ''})`).join('+')}
    +${crestShort.map(([a,along,range],i)=>`${a}*cos((${along}+${range}*${i ? 'v' : 'u'})*X+6.2831853*${i ? 'u+2.' : 'v'})`).join('+')};
}
// How high the crest stands in its own pattern. fade: 1 in the middle, where the forecast face is kept.
float crestShapeAt(float x,float phase,float fade){
  float waves=phase/6.2831853, n=floor(waves);
  vec4 b=crestWaves(x,n);
  return mix(b.x-b.z*fade,b.y-b.w*fade,smoothstep(.25,.75,waves-n));
}
float crestFade(float x){ return exp(-x*x/${(crestCentre**2).toFixed(1)}); }
float lag=1.;
float crestRise(float x,float phase,float out_){
  float fade=crestFade(x), rise=crestShapeAt(x,phase,fade);
  vec4 bar=texture2D(bankLine,vec2(x*.0009765625+.5,.5));
  rise-=2.*bar.w*clamp(1.-(1.-bar.y)*crestSeed.z,0.,1.)*rise*(1.-smoothstep(-${crestDrawnTop.flip},${crestDrawnTop.flip},rise));
  lag=1.-.6*smoothstep(8.,70.,out_)*smoothstep(0.,.1,uneven)*(1.-smoothstep(-1.1,0.,rise));
  float high=.5*(rise+abs(rise)), low=high-rise;
  return (1.+crestSeed.w*(high*(1.-${crestDrawnTop.cap}*high)-${crestDrawnTop.floor}*tanh(low*(1.+${crestDrawnTop.deep}*smoothstep(0.,${crestDrawnTop.knee},low))/${crestDrawnTop.floor})+${crestDrawnTop.lift}*(1.-fade)))*bar.y;
}
uniform sampler2D plunges;
float groupHeight(float time,float rate,float gap,float lull,float beat) {
  float cycle=setPlan[10].x;
  if(cycle<=0.) return beat*mix(1.,lull,smoothstep(4.7,11.,abs(mod(time+.5*gap,gap)-.5*gap)*rate));
  float t=mod(time*rate/6.2831853+1.,cycle)-1., j=floor(t);
  vec2 q=texelFetch(plunges,ivec2(int(mod(j,cycle))&2047,1),0).rg*.85;
  q=beat*min(vec2(${lullCap}),q+max(q-.5,0.)*(lull-${lullMean})*${(1/(lullMean-.5)).toFixed(4)});
  for(int i=0;i<10;i++){
    vec2 span=setPlan[i];
    float edge=max(span.x-t,t-span.y);
    if(edge>=1.) continue;
    float u=clamp(t,span.x,span.y)-span.x;
    vec4 h=setHeights[i];
    float height=mix(h.x,h.y,smoothstep(0.,1.,u));
    height=mix(height,h.z,smoothstep(1.,2.,u));
    height=mix(height,h.w,smoothstep(2.,3.,u));
    return mix(height,t>span.y ? q.y : q.x,smoothstep(0.,1.,edge));
  }
  return mix(q.x,q.y,smoothstep(0.,1.,t-j));
}`;

// Seconds that paddlers start before the crest arrives, and that a set is seen coming.
const sprintLead=3, setApproach=4+sprintLead;
function nextSetTime(clock,period,interval,plan) {
  const [,next]=setWindow(Math.floor((clock+setApproach)/period),interval/period,plan);
  return next*period-setApproach+1e-6;
}

const peelTime=3.2;
const rideTimes=[.5,1.4,2.3,3.2,4.1];
const easeIn=.3, easeOut=.45;
function cruise(u) {
  const ramp=x=>x*x*x*(1-.5*x), area=1-.5*(easeIn+easeOut);
  u=Math.min(1,Math.max(0,u));
  return (u<easeIn ? easeIn*ramp(u/easeIn) : u>1-easeOut ? area-easeOut*ramp((1-u)/easeOut) : u-.5*easeIn)/area;
}
// Camera flight by the optimal zoom and pan of van Wijk and Nuij. work: its length as seen on screen.
function flightPath(from,to,top,tilt,turn) {
  top=Math.max(top,1.02*from.r,1.02*to.r);
  const distance=Math.hypot(to.x-from.x,to.z-from.z);
  const c=Math.acosh(top/from.r), length=c+Math.acosh(top/to.r);
  const start=Math.tanh(c), span=start+Math.tanh(length-c), steps=128, step=length/steps;
  const place=p=>{
    const r=top/Math.cosh(p-c), u=(Math.tanh(p-c)+start)/span;
    const low=Math.log(from.r)+u*Math.log(to.r/from.r);
    const high=Math.min(1,Math.max(0,(Math.log(r)-low)/(Math.log(top)-low)));
    const level=from.pitch+u*(to.pitch-from.pitch);
    return {r,x:from.x+u*(to.x-from.x),z:from.z+u*(to.z-from.z),pitch:level+high*(tilt-level)};
  };
  const cost=[], done=[0];
  for(let i=0;i<=steps;i++) {
    const p=i*step, a=place(p-.01), b=place(p+.01);
    cost.push(Math.hypot(.45,(b.pitch-a.pitch)/.014,distance/(.73*top*span*Math.cosh(p-c))));
    if(i) done.push(done[i-1]+.5*(cost[i-1]+cost[i])*step);
  }
  return {work:done[steps],at(u) {
    const share=cruise(u), goal=share*done[steps];
    let i=1;
    while(i<steps && done[i]<goal) i++;
    const a=cost[i-1], slope=(cost[i]-a)/step, rest=Math.max(0,goal-done[i-1]);
    const view=place((i-1)*step+2*rest/(a+Math.sqrt(Math.max(0,a*a+2*slope*rest))));
    view.yaw=from.yaw+turn*share;
    return view;
  }};
}
// Long work is a generator that yields between slices. This runs one to its end.
function complete(job) {
  let step;
  do step=job.next(); while(!step.done);
  return step.value;
}
function between(a,b,t) {
  if(typeof b==='number') return a+(b-a)*t;
  if(b.lerpVectors) {
    const v=b.clone().lerpVectors(a,b,t), unit=x=>Math.abs(x.length()-1)<1e-5;
    return b.isVector3 && unit(a) && unit(b) && v.length()>1e-3 ? v.normalize() : v;
  }
  return Array.from(b,(x,i)=>between(a[i],x,t));
}
const copied=v=>typeof v==='number' ? v : v.clone ? v.clone() : Array.from(v,copied);
// Writes into the old object, because shaders keep a reference to it.
function assign(uniform,value) {
  const old=uniform.value;
  if(typeof value==='number') uniform.value=value;
  else if(old.copy) old.copy(value);
  else value.forEach((x,i)=>{ if(typeof x==='number') old[i]=x; else old[i].copy(x); });
}
// The clock that shows the same moment of the same wave after the period or the set plan changed.
function sameWave(clock,before,after) {
  const n=Math.floor(clock/before.period), f=clock/before.period-n;
  const [a,b]=setWindow(n,before.interval/before.period,before.plan);
  const [c,d]=setWindow(Math.floor(clock/after.period),after.interval/after.period,after.plan);
  const m=n-a<=b-n ? Math.min(d-1,c+n-a) : Math.max(c,d-(b-n));
  return (m+f)*after.period;
}

function bankTangent(arc,width) {
  return width ? (arc[centreIndex+1]-arc[centreIndex-1])*4/width : 0;
}
function straightenSpan(arc,width) {
  return width ? Math.max(220,3.75*Math.max(...arc),-3.75*Math.min(...arc)) : 220;
}
// Depth every 50 m going out: median of five transects, the last known one outside the survey.
function traceShelf(spot,offset,width,arc,tide,period,h0,count,visit) {
  const a=spot.facing*Math.PI/180, s=Math.sin(a), c=Math.cos(a);
  function depthAt(r,last) {
    const depths=[];
    for(const x of [-100,-50,0,50,100]) {
      const d=offset+bendAt(arc,width,x)+r;
      const depth=tide-groundAt(spot,c*x+s*d,-s*x+c*d);
      if(Number.isFinite(depth) && depth>0) depths.push(depth);
    }
    return depths.length>=3 ? Math.max(h0,depths.sort((u,v)=>u-v)[depths.length>>1]) : last;
  }
  let h=h0, knot=depthAt(36,h0);
  visit(0,h0,0,depthAt(0,h0),knot);
  for(let j=1;j<count;j++) {
    h=depthAt(36+(j-.5)*50,h);
    knot=depthAt(36+j*50,knot);
    visit(j,h,waveNumber(period,.78*h),0,knot);
  }
}
// Shoaling above linear theory (Shuto 1974), damped to what tanks and the field show.
const cnoidalGain=.28;
function buildUp(period,face,hb) {
  const speed=h=>{ const k=waveNumber(period,.78*h), x=2*k*h; return (1+x/Math.sinh(x))/k; };
  const u=Math.sqrt(9.81*face)*period/hb, s=u>3.4642 ? u/(u-3.4641) : 9;
  const power=Math.max(0,(2.5-s)/(1+.5*s)-.25)/cnoidalGain, atBank=speed(hb);
  return h=>h<=hb ? 1 : Math.sqrt(atBank/speed(h))*Math.exp(cnoidalGain*((hb/h)**power-1));
}
// A table read smoothly between its cells.
function smoothMap(T,data,width,height,format=T.RGBAFormat) {
  const map=new T.DataTexture(data,width,height,format);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
// A square pattern with smaller copies of itself for the distance, repeated without end.
function patterned(T,data,size,anisotropy,wrap=T.RepeatWrapping) {
  const map=smoothMap(T,data,size,size);
  if (data instanceof Uint16Array) map.type=T.HalfFloatType;
  map.wrapS=map.wrapT=wrap;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=anisotropy;
  return map;
}
function waveUniforms(T) {
  const heights=bakeHeight(), heightMap=smoothMap(T,heights.data,heights.width,heights.height);
  heightMap.type=T.HalfFloatType;
  return {heightMap:{value:heightMap},face:{value:0},tide:{value:0},k:{value:0},omega:{value:0},
          closing:{value:0},pitching:{value:0},halfWidth:{value:0},uneven:{value:0},crestSeed:{value:new T.Vector4()},peelGain:{value:.065},sectionBands:{value:1},
          setPlan:{value:new Float32Array(22)},setHeights:{value:new Float32Array(40)},
          crestBend:{value:Object.assign(smoothMap(T,new Uint16Array(4*barTexels),barTexels,1),{type:T.HalfFloatType,metres:new Float32Array(barTexels),half:T.DataUtils.toHalfFloat})},
          bankLine:{value:Object.assign(smoothMap(T,new Uint8Array(4*barTexels*barWaves).map((_,i)=>[128,255,0,0][i%4]),barTexels,barWaves),{wrapT:T.RepeatWrapping})},
          plunges:{value:new T.DataTexture(new Uint8Array(4*plungeRows*plungeWaves),plungeWaves,plungeRows,T.RGBAFormat)},lipAny:{value:0},shoreGrade:{value:.05},
          groupSpeed:{value:0},interval:{value:0},between:{value:0},
          crossing:{value:new T.Vector4()},shelf:{value:Array.from({length:17},()=>new T.Vector4())},rising:{value:0}};
}
// Metres of water inside the bank at x, 200 at most.
function wetInside(spot,offset,width,arc,tide) {
  const a=spot.facing*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
  return x=>{
    let d=0;
    for (const start=offset+bendAt(arc,width,x);d<200 && groundAt(spot,c*x+s*(start-d),-s*x+c*(start-d))<tide;) d+=2;
    return d;
  };
}
const surfZone=(...at)=>[-36,-24,-12,0,12,24,36].map(wetInside(...at)).sort((a,b)=>a-b)[3];
// Wave uniforms for a beach and hour. h[0] face, h[1] wind km/h, h[3] its direction, h[9] close-outs.
function setTrains(sea,spot,offset,width,arc,h,period,tide) {
  const face=h[0];
  const chance=day().feel?.[spot.id]?.[S.hour]?.[0] ?? day().breaker?.[spot.id]?.[S.hour]?.[0];
  sea.halfWidth.value=width;
  sea.closing.value=h[9];
  const zone=surfZone(spot,offset,width,arc,tide);
  sea.peelGain.value=.065*Math.min(5,Math.max(1,35/(.3*zone)));
  const spread=day().incidence?.[spot.id]?.[S.hour]?.[1] ?? 0;
  sea.uneven.value=(.5+.12*Math.min(1,spread/15))*(1-.4*h[9]);
  // Metres of water at x, into metres inside the bank.
  const a=spot.facing*Math.PI/180, c=Math.cos(a), s=Math.sin(a), depthAt=(x,into)=>{ const q=offset+(width ? bendAt(arc,width,x) : (1-h[9])*(6*Math.sin(.093*x)+3*Math.sin(.21*x)))-into; return tide-groundAt(spot,c*x+s*q,-s*x+c*q); };
  const along=sea.incidence?.value.y ?? 1, slopeFor=H=>{ let into=-20; while (into<68 && !(depthAt(0,into)<=H/.78)) into+=2; return bedSlope(depthAt,0,into,along); };
  const onshore=h[3]==null || !(spot.facing>=0) ? 0 : (h[1]??0)/3.6*Math.cos((h[3]-spot.facing)*Math.PI/180);
  const bed=(bedPush(slopeFor(face))+hourPush(face,period,onshore))/throwLaw.spread;
  sea.pitching.value=chance==null ? 0 : softly(1/(1+(1/Math.min(.999,Math.max(.001,chance))-1)*Math.exp(-bed)),.25,.59);
  const rhythm=day().rhythm?.[spot.id]?.[S.hour] ?? day().setTiming?.[spot.id]?.[S.hour];
  const minutes=rhythm?.[0], small=rhythm?.[4];
  const k=waveNumber(period,face),kh=k*Math.max(.2,face/.78);
  sea.face.value=face;
  sea.tide.value=tide;
  sea.k.value=k;
  sea.omega.value=2*Math.PI/period;
  crestPlan(sea,spot,offset,width,arc,tide,face,period);
  const counts=1-softly(h[9],.15,.6), barred=barField(sea,spot,face,counts,wetInside(spot,offset,width,arc,tide));
  const dip=barred ? barred.on*barred.excess : 0;
  sea.crestSeed.value.set(...crestSeedOf(spot.id),dip>1e-3 ? 1/dip : 0,sea.uneven.value);
  if (barred) { sea.crestSeed.value.w=barUnevenDrawn(sea,sea.uneven.value); sea.uneven.value=barUneven(sea,sea.uneven.value); }
  sea.groupSpeed.value=.5*sea.omega.value/k*(1+2*kh/Math.sinh(2*kh));
  sea.setPlan.value=setPlan(period,rhythm);
  sea.setHeights.value=setHeights(sea.setPlan.value);
  sea.interval.value=Math.max(4*period,(minutes ?? 0)*60);
  const cap=sea.setPlan.value[20] ? .84 : 1;
  // Capped below .85, the line from which sets.py counts a wave as part of a set.
  sea.between.value=small!=null && face>0 ? Math.min(cap,small/face) : .78;
  const plunges=sea.plunges.value;
  sea.lipAny.value=plungeTable(plunges.image.data,face,period,sea.interval.value,sea.setPlan.value,sea.setHeights.value,sea.between.value,onshore,slopeFor) ? 1 : 0;
  bedTable(plunges.image.data,depthAt,along);
  lullTable(plunges.image.data,sea.setPlan.value[20]);
  plunges.needsUpdate=true;
  sea.shoreGrade.value=survey.foreshore?.[spot.id] ?? .05;
  shelfProfile(spot,offset,width,arc,sea,period,day().incidence[spot.id][S.hour]?.[2]);
}
// shelf[j] every 50 m out: phase, delay in s, height share, phase of the second swell.
function shelfProfile(spot,offset,width,arc,sea,period,second) {
  const h0=Math.max(.2,sea.face.value/.78);
  const [p2,angle,share]=second || [period,0,0];
  const k2=waveNumber(p2,h0*.78);
  const theta=angle*Math.PI/180, cos=Math.cos(theta);
  const tangent=bankTangent(arc,width);
  sea.crossing.value.set(k2*(Math.sin(theta)+cos*tangent),2*Math.PI/p2,share,cos);
  const shelf=sea.shelf.value;
  let rise, size=1;
  traceShelf(spot,offset,width,arc,sea.tide.value,period,h0,shelf.length,(j,h,k,bank,knot)=>{
    if(!j) {
      rise=buildUp(period,sea.face.value,bank);
      shelf[0].set(0,0,size=Math.min(1,rise(knot)),36*k2);
      return;
    }
    const kh=k*h;
    const speed=.5*sea.omega.value/k*(1+2*kh/Math.sinh(2*kh));
    const prev=shelf[j-1], q=share ? waveNumber(p2,.78*h) : k;
    shelf[j].set(prev.x+50*k,prev.y+50/speed,size=Math.min(size,rise(knot)),prev.w+50*q);
  });
  const near=(shelf[0].z-1)/29, far=(shelf[1].z-shelf[0].z)/50;
  sea.rising.value=near*far>0 ? 2*near*far/(near+far) : 0;
}

function shelfAt(sea,x,d) {
  const r=d-65, f=softly(r,0,sea.straighten.value);
  const u=(r+f*bendAt(sea.bay.value,sea.halfWidth.value,x))/50;
  const j=Math.min(15,Math.floor(u)), t=Math.min(1,u-j), shelf=sea.shelf.value;
  function path(key,initial) {
    const a=shelf[j][key], b=shelf[j+1][key];
    const m=j ? .5*(b-shelf[j-1][key]) : initial;
    const n=j===15 ? b-a : .5*(shelf[j+2][key]-a);
    return a+(b-a)*t*t*(3-2*t)+t*(1-t)*((1-t)*m-t*n)+(key==='z' ? 0 : Math.max(0,u-16)*(b-a));
  }
  const tilt=sea.bankSlope.value*x, span=Math.hypot(48,3*tilt);
  const shift=(key,rate)=>{
    const value=path(key,50*rate);
    return sea.incidence.value.y*(value-rate*(r+tilt*softly(value,0,rate*span)));
  };
  return {phase:shift('x',sea.k.value), delay:shift('y',1/sea.groupSpeed.value),
          shoal:path('z',50*sea.rising.value)};
}
// Height share d metres out, 1 up to 7 m outside the bank at most. As shoal in unfolded().
function riseAt(sea,x,d,bank) {
  if(d>65) return shelfAt(sea,x,d).shoal;
  const room=65-bank, lead=Math.min(7,.2*room), u=Math.min(1,Math.max(0,(d-bank-lead)/(room-lead)));
  return 1+(sea.shelf.value[0].z-1)*u*u*(3-2*u)+u*u*(u-1)*(room-lead)*sea.rising.value;
}

// Broken waves over the survey: 161 columns 5 m apart, with a row every 2 m from the bank to the shore.
const profileSize=161, lateralStep=5, shoreStep=2;
// RGBA: four wave sizes. Page 0: 1/4 to 4/4 of the face, page 1: 17/16 to 20/16. Then one extra row.
const profileRows=2*profileSize+1, profileBytes=4*profileSize**2, outerLimit=20;
const centreIndex=26, baySize=2*centreIndex+1, flankStep=20;
// Dally, Dean and Dalrymple (1985): the flux H^2 sqrt(h) decays to that of a stable height of .4 h.
function propagate(depths,incident,heights,rollers,start,stride) {
  let flux=0, breaking=false, dry=false;
  for (let j=0;j<depths.length;j++) {
    const h=depths[j], index=start+j*stride;
    if (!(h>0) || !Number.isFinite(h)) dry=true;
    if (dry || !incident) {
      heights[index]=rollers[index]=0;
      continue;
    }
    const root=Math.sqrt(h);
    if (!j) flux=incident*incident*root;
    const stable=(.4*h)**2*root;
    if (j && breaking) flux+=Math.max(0,flux-stable)*Math.expm1(-.08*shoreStep/h);
    if (j && breaking) flux=Math.min(flux,(.78*h)**2*root);
    const height=Math.sqrt(flux/root);
    if (flux<=stable) breaking=false;
    else if (height>=.78*(h-.01)) breaking=true;
    heights[index]=Math.min(255,Math.round(170*height/incident));
    rollers[index]=breaking ? Math.round(255*Math.min(1,(1-stable/flux)/.73)) : 0;
    if (j===1 && breaking && depths[0]>h) {
      const atBank=incident-.78*(depths[0]-.01);
      const next=incident*(depths[0]/h)**.25-.78*(h-.01);
      const fraction=Math.min(1,Math.max(0,.5+atBank/(next-atBank)));
      rollers[start]=Math.round((rollers[start] || rollers[index])*fraction);
    }
  }
}
// Twice the mean of the wet columns within 15 m. only: dry columns stay dry.
function spreadAlong(line,wet,only) {
  const last=profileSize-1;
  for (let pass=0;pass<2;pass++) line=line.map((_,i)=>{
    let sum=0, count=0;
    for (let j=Math.max(0,i-3);j<=Math.min(last,i+3);j++) if (wet(j)) { sum+=line[j]; count++; }
    return count && !(only && !wet(i)) ? sum/count : 0;
  });
  return line;
}
// White water spreads to columns within about 30 m. Otherwise it would end on a straight line.
function blendRollers(heights,rollers) {
  for (let page=0;page<2;page++) for (let col=0;col<4*profileSize;col++) {
    let last=0, ended=false;
    for (let j=0;j<profileSize;j++) {
      const k=page*profileBytes+4*j*profileSize+col, share=rollers[k];
      if (!heights[k]) { last=0; continue; }
      ended||=last>0 && !share;
      last=Math.max(last-255*shoreStep/14,ended ? Math.min(last+255*shoreStep/9,share) : share,0);
      rollers[k]=Math.round(last);
    }
  }
  for (let at=0;at<2*profileBytes;at+=at%4<3 ? 1 : 4*profileSize-3)
    spreadAlong(Float32Array.from({length:profileSize},(_,i)=>rollers[at+4*i]),i=>heights[at+4*i],true).forEach((v,i)=>rollers[at+4*i]=Math.round(v));
}
// Extra row of heights: how far inside the full set's break each size breaks, in half metres.
function breakLeads(heights,rollers) {
  const leads=[0,1,2,3].map(()=>new Float32Array(profileSize));
  for (let i=0;i<profileSize;i++) {
    const at=[0,1,2,3].map(band=>{
      for (let j=0;j<profileSize;j++) {
        const k=4*(j*profileSize+i)+band, share=rollers[k];
        if (!heights[k]) return shoreStep*j;
        if (share>=127.5) return j ? shoreStep*(j-1+(127.5-rollers[k-4*profileSize])/(share-rollers[k-4*profileSize])) : 0;
      }
      return shoreStep*(profileSize-1);
    });
    leads.forEach((line,band)=>line[i]=Math.max(0,at[band]-at[3]));
  }
  leads.forEach((line,band)=>spreadAlong(line,i=>heights[4*i+band]).forEach((v,i)=>heights[2*profileBytes+4*i+band]=Math.min(255,Math.round(2*v))));
}
// edge: waterline per column. rg its z (16 bits, 1/32 m, +800), b slope of the sand, a its row.
function* traceProfiles(spot,offset,width,arc,tide,face,closing,heights,rollers,edge,k=0) {
  const a=spot.facing*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
  const outer=Math.min(outerLimit,1.9/k);
  const offshore=new Float32Array(outerLimit/shoreStep+1);
  const depths=new Float32Array(profileSize), shifted=new Float32Array(profileSize);
  for (let i=0;i<profileSize;i++) {
    if (i%24===0) yield;
    const x=(i-(profileSize-1)/2)*lateralStep;
    const bank=width ? bendAt(arc,width,x) : (1-closing)*(6*Math.sin(.093*x)+3*Math.sin(.21*x));
    for (let j=0;j<profileSize;j++) {
      const q=offset+bank-j*shoreStep;
      depths[j]=tide-groundAt(spot,c*x+s*q,-s*x+c*q);
    }
    const j=depths.findIndex(d=>d<=0), u=i*4;
    edge.fill(0,u,u+4);
    if (j>0 && j<profileSize-1) {
      const distance=shoreStep*(j-1+depths[j-1]/(depths[j-1]-depths[j]));
      const z=distance-29-bank;
      const stored=Math.round((z+800)*32), q=offset+771-stored/32;
      const slope=(depths[j-1]-depths[j])/shoreStep;
      if (slope<.2 && Math.abs(groundAt(spot,c*x+s*q,-s*x+c*q)-tide)<.10) {
        edge[u]=stored>>8;
        edge[u+1]=stored&255;
        edge[u+2]=Math.max(1,Math.round(slope*1275));
        edge[u+3]=1+Math.round((distance-(width ? 0 : bank)+10)/1.35);
      }
    }
    offshore[0]=depths[0];
    for (let j=1;j<offshore.length;j++) {
      const q=offset+bank+j*shoreStep;
      offshore[j]=tide-groundAt(spot,c*x+s*q,-s*x+c*q);
    }
    for (let band=0;band<4;band++) {
      const col=i*4+band;
      propagate(depths,face*(band+1)/4,heights,rollers,col,4*profileSize);
      const incident=face*(1+(band+1)/16), target=incident/.78;
      let shift=0;
      for (let j=1;j<offshore.length;j++) {
        const before=offshore[j-1], after=offshore[j];
        if (!(before>0 && before<target && after>0 && Number.isFinite(after))) break;
        if (after>=target) {
          shift=shoreStep*(j-1+(target-before)/(after-before));
          break;
        }
        if (after>offshore[0]) shift=j*shoreStep;
      }
      const encoded=Math.round(255*Math.min(outer,shift)/outerLimit);
      // Extra row of rollers: how far outside the bank a wave bigger than the face breaks.
      rollers[2*profileBytes+col]=encoded;
      const steps=encoded*outerLimit/(255*shoreStep);
      for(let j=0;j<profileSize;j++) {
        const row=j-steps, lo=Math.floor(row);
        const start=lo<0 ? offshore[-lo] : depths[lo];
        const end=lo<0 ? offshore[-lo-1] : depths[Math.min(profileSize-1,lo+1)];
        shifted[j]=start+(row-lo)*(end-start);
      }
      propagate(shifted,incident,heights,rollers,profileBytes+col,4*profileSize);
    }
  }
  yield;
  blendRollers(heights,rollers);
  breakLeads(heights,rollers);
  let previous=null;
  for (let i=0;i<edge.length;i+=4) {
    const z=edge[i+2] ? (edge[i]*256+edge[i+1])/32 : null;
    if (z!==null && previous!==null && Math.abs(previous-z)>12) edge[i+2]=edge[i-2]=0;
    previous=z;
  }
  for (let i=0;i<edge.length;i+=4) {
    if (!edge[i+2]) edge.fill(0,i,i+4);
    else if (!edge[i-2] || !edge[i+6]) edge[i+2]=255;
  }
}
function profileAt(data,x,distance,group,page=0) {
  const u=Math.min(profileSize-1,Math.max(0,(profileSize-1)/2+x/lateralStep)), v=Math.min(profileSize-1,Math.max(0,distance/shoreStep));
  const i=Math.min(profileSize-2,Math.floor(u)), j=Math.min(profileSize-2,Math.floor(v));
  const band=Math.max(0,Math.min(3,4*group-1)), b=Math.min(2,Math.floor(band)), f=band-b;
  const k=page*profileBytes+(j*profileSize+i)*4+b, m=k+profileSize*4;
  const a00=data[k]+f*(data[k+1]-data[k]), a10=data[k+4]+f*(data[k+5]-data[k+4]);
  const a01=data[m]+f*(data[m+1]-data[m]), a11=data[m+4]+f*(data[m+5]-data[m+4]);
  return ((1-v+j)*((1-u+i)*a00+(u-i)*a10)+(v-j)*((1-u+i)*a01+(u-i)*a11))/255;
}

// The extra last row of a profile map at x: what is stored for one wave size.
function extraRow(data,x,band) {
  const u=Math.max(0,Math.min(profileSize-1,(profileSize-1)/2+x/lateralStep)), i=Math.min(profileSize-2,Math.floor(u)), k=2*profileBytes+4*i+band;
  return data[k]+(u-i)*(data[k+4]-data[k]);
}
function offshoreShift(data,x,group) {
  if (group<=1) return 0;
  const at=Math.min(4,16*(group-1)), b=Math.min(3,Math.floor(at)), sample=j=>j<0 ? 0 : extraRow(data,x,j);
  return (sample(b-1)*(1-at+b)+sample(b)*(at-b))*outerLimit/255;
}
function waveProfile(data,x,distance,group) {
  if (group<=1) return profileAt(data,x,distance,group);
  const high=profileAt(data,x,distance,4*(group-1),1);
  if(group>=1.0625) return high;
  const base=profileAt(data,x,distance,1);
  return base+(high-base)*16*(group-1);
}
// How far inside the bank a wave smaller than the face breaks. Twin in GLSL.
function ownLine(sea,x,group) {
  const band=Math.max(1,Math.min(4,4*group)), lo=Math.floor(band), [a,b]=[lo,Math.min(4,lo+1)].map(size=>extraRow(sea.profileHeight.value.image.data,x,size-1)/2);
  return a+(b-a)*(band-lo);
}
// Share of the wave that breaks. Twin of rollerAt() in GLSL: each of two sizes is read from its own break line.
function rollerAt(sea,x,distance,group) {
  const rollers=sea.profileRoller.value.image.data, band=Math.max(1,4*group), lo=Math.floor(band), f=band-lo;
  if (group>=1 || !f) return waveProfile(rollers,x,distance,group);
  const [a,b]=[lo,lo+1].map(size=>extraRow(sea.profileHeight.value.image.data,x,size-1)/2), own=a+(b-a)*f;
  const share=(size,lead)=>{
    const from=distance-own+lead, here=from>=distance+.01 ? profileAt(rollers,x,distance,size/4) : 0;
    return Math.max(profileAt(rollers,x,from,size/4),here)*(1-(1-softly(from,-4,0))*softly(distance-from,0,2));
  };
  return (1-f)*share(lo,a)+f*share(lo+1,b);
}

const rollerDuration = 'clamp(2.*face*k/omega,.18,.19*cycle)';

const lipHalf=110, lipReach=44, lipRun=24, lipWarp=.5;
// A lip needs a wave that breaks: this much of it three heights behind the throw point.
const lipBreaks=.175;
// Metres a crest runs in per metre the break moves along it: a peel angle of 49 degrees.
const peelSlope=1.15;
// Places along the crest that hold a column's throw back, metres aside: up to 24, because breaks that meet start up to 27 m apart.
const peelAsides=42, peelAside=i=>.4*i+.6*Math.sign(i)*Math.max(0,Math.abs(i)-30);
const lipCarry=lipRun+12*peelSlope;
// Where a big wave meets another bar its bank jumps, and the throw with it. But water hangs together: per metre of crest no column throws more
// than waitSlope m of the wave's way before another, or the tube is pressed into a slit. The early one waits. It looks waitCells to either side.
const waitSlope=1.8, waitCells=64;
// The farthest out that any wave throws, in metres past the line 29 m out.
const throwOuter=-7-outerLimit-9;
// The breaking wave is one surface swept along its crest: curve after curve of gpu/outline.js, one per column, as old and as
// strong as the throw is there. It lies in two pictures that waveMaps() draws. Columns stand closer together in the middle.
//   crestColumns, rows: crest height and z, its place at rest, how much the swept surface counts | age, height, strength,
//   wave number | sea ahead, chop on the crest, stretch of an oblique crest, drawn | age, height and weight of the throw, slope.
//   sweptPlaces, lower half: y, z, label behind, label ahead. Upper half: the same per s.
const sweptRows=(fine=true)=>fine ? 120 : 76, sweptTip=.4;
// Rows per piece of the curve, from the end at the sea (q 0) to the lip's edge (q 1), for the back and the front: how close they stand at
// both ends. At the sea they have to follow its chop as its own rows do, at the edge the round where the lip runs into the water.
const sweptClose=[[.45,.5],[.7,.6]];
const sweptAt=(q,[a,b])=>q*(a+q*(3-2*a-b+q*(a+b-2)));
const lipForm=`
float lipSpanOf(float P){ return ${lipThrow.span[0].toFixed(3)}+${lipThrow.span[1].toFixed(3)}*P; }
float lipDropOf(float P){ return ${lipThrow.drop[0].toFixed(3)}+${lipThrow.drop[1].toFixed(3)}*P; }
float lipTimeOf(float P){ return (${lipThrow.flight[0].toFixed(3)}+${lipThrow.flight[1].toFixed(3)}*P)/.74; }`;
const sweptShader=`
uniform highp sampler2D crestColumns, sweptPlaces;
uniform sampler2D outlineNet;
float columnX(float c,float count){ float v=2.*c/(count-1.)-1.; return ${lipHalf.toFixed(1)}*v*(${lipWarp.toFixed(2)}+${(1-lipWarp).toFixed(2)}*v*v); }
// Backwards, as long as lipWarp is .5.
float columnOf(float x,float count){ float v=clamp(x/${lipHalf.toFixed(1)},-1.,1.), r=sqrt(v*v+.037037); return .5*(1.+pow(r+v,.3333333)-pow(r-v,.3333333))*(count-1.); }
float outlineTip(){ return texelFetch(outlineNet,ivec2(1,0),0).z; }
// Rows above and below the lip's edge, which has two: each side of the sheet has its own water.
float sweptPart(float q,vec2 near){ return q*(near.x+q*(3.-2.*near.x-near.y+q*(near.x+near.y-2.))); }
float sweptS(float row,float rows,float tip){
  float t=floor(${sweptTip}*rows), q=row<=t ? row/t : (rows-1.-row)/(rows-2.-t);
  return row<=t ? tip*sweptPart(q,vec2(${sweptClose[0]})) : 1.-(1.-tip)*sweptPart(q,vec2(${sweptClose[1]}));
}
float sweptRow(float s,float rows,float tip){
  float t=floor(${sweptTip}*rows), f=s<=tip ? s/tip : (1.-s)/(1.-tip), q=f;
  vec2 near=s<=tip ? vec2(${sweptClose[0]}) : vec2(${sweptClose[1]});
  for(int i=0;i<3;i++) q-=(sweptPart(q,near)-f)/(near.x+q*(2.*(3.-2.*near.x-near.y)+3.*q*(near.x+near.y-2.)));
  return s<=tip ? q*t : rows-1.-q*(rows-2.-t);
}
// Smooth noise along the crest, -1 to 1, with a period in metres. Left out where it would be finer than four columns.
float uneven1(float x,float period,float seed,float dx){
  float i=floor(x/period), f=x/period-i, a=fract(sin(mod(i+seed,911.)*12.9898)*43758.5453), b=fract(sin(mod(i+1.+seed,911.)*12.9898)*43758.5453);
  return (2.*mix(a,b,f*f*f*(f*(6.*f-15.)+10.))-1.)*smoothstep(3.,5.,period/dx);
}
// How the lip differs from the curve. x, y: how much farther ahead and lower its edge lies, in H, because no two places throw alike. It is
// uneven in sizes without a common beat, in some stretches of the crest more, in others hardly, and grows with the fall. z: how far the edge
// alone hangs past the curve's, as a share of its way from the crest. Once it has landed it lies evenly deeper, or its round rim would
// stand out of the water like a hose.
vec3 lipLobes(float x,float wave,float age,float H,float dx){
  float falls=smoothstep(.26,.5,age)*(1.-smoothstep(.95,1.08,age)), much=.35+.85*smoothstep(-.5,.4,uneven1(x,2.3*H,53.*wave,dx));
  vec2 uneven=much*(.16*vec2(uneven1(x,1.25*H,29.*wave,dx),uneven1(x,1.1*H,17.*wave,dx))+.24*vec2(uneven1(x,.6*H,37.*wave,.7*dx),uneven1(x,.53*H,23.*wave,.7*dx))
    +.12*vec2(uneven1(x,.29*H,41.*wave,.6*dx),uneven1(x,.33*H,47.*wave,.6*dx)));
  // However they add up, the sheet keeps its form: moved too far, it would fold.
  return vec3(.6*falls*uneven/(1.+6.*abs(uneven)),.08*smoothstep(.85,1.05,age));
}
float ease5(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*t*(t*(6.*t-15.)+10.); }
// How much of the swept surface shows u heights ahead of the crest at rest. At its ends it is the sea itself.
float sweptShare(float u){ return ease5(-1.95,-.7,u)*(1.-ease5(1.9,2.95,u)); }
float sweptPlace(float u){
  float at=clamp((u+2.)/5.4,0.,1.)*63.; int i=int(min(floor(at),62.));
  return mix(texelFetch(outlineNet,ivec2(i,1),0).r,texelFetch(outlineNet,ivec2(i+1,1),0).r,at-float(i));
}`;
// Coarse foam memory of the bay: cells, then x from, to and metres offshore of the bank from, to.
const memoryCells=[256,128], memoryRange=[-464,464,-291,65];
const throwHalf=128, throwCells=513, throwEven=.5;
const sectionShader=`
uniform float face, closing, pitching, halfWidth;
${bankShader}
float bankAt(float x) { return halfWidth>0. ? 29. : 29. + (1. - closing) * (6.*sin(.093*x) + 3.*sin(.21*x)); }
uniform float peelGain;
// GLSL globals like this one carry side results of the function below them.
float waited=0.;
float peelDrive(float x,float crestPhase){
  float waves=crestPhase*.15915494, n=floor(waves);
  vec4 bar=texture2D(bankLine,vec2(x*.0009765625+.5,(n+smoothstep(.25,.75,waves-n)+.5)*${(1/barWaves).toFixed(8)}));
  float origin=5.1*bar.x-2.56, late=max(origin+bar.w*peelGain*min(0.,bendOf(x)),-2.56);
  waited=late-origin;
  return late;
}
float seam=0.;
float crestSeam=0.;
vec2 spill=vec2(0.);
float peeling(float x,float crestPhase,float run){
  float spread=.375+.25*max(0.,face-1.5)*pitching;
  seam=peelDrive(x,crestPhase)+peelGain*run;
  crestSeam=seam-waited;
  return smoothstep(.375-spread,.375+spread,seam);
}
`;
const seaPatches=`
// Widths of the wind sea's patches in metres. Must match PATCHES in gpu/sea.js.
const vec4 seaPatch=vec4(187.,43.,9.7,2.3);
`;
// The wave in GLSL, shared by all that lies on it. Metres: x along the beach, d = -z offshore, y up.
const waves = `
uniform float clock, omega, k, wind;
uniform sampler2DArray seaHeight;
uniform float seaCells;
${seaPatches}// Wind sea in the last height from unfolded(), metres. The sea mesh takes it out and adds it at the end.
float lifted=0.;
// Height of the same water without its breaking face, metres.
float level=0.;
${sectionShader}
uniform float excursion, groupSpeed, interval, between;
${setShader}
uniform float lipAny, shoreGrade;
// Texel of plungeTable() for crest phase m. Row 0 g: push of hour and luck. Row 1 b and row 2: seeds.
vec4 waveRow(float m,int row){
  return texelFetch(plunges,ivec2(int(mod(floor(m/6.2831853+.5),${plungeWaves.toFixed(1)})),row),0);
}
float rollerFoam=0.;
// The dense white of a crest without a lip: 1 closed, less where it opens towards its lower edge. Past the edge of a young one it runs
// below 0 and is cut off only at the pixel, not at the corners of the mesh.
float crestFoam=0.;
// The small lip of a spilling crest lands spillDepth() below the crest after spillLands(), in H and sqrt(H/g).
// No branches: SwiftShader compiles them very slowly.
float spillDepth(float I){ return mix(.2+.85*I-.2*I*I,1.15*I*tan(radians(62.+13.*(1.-I/.15))),1.-step(.15,I)); }
float spillLands(float I){ return (.08+sqrt(.0064+1.2*spillDepth(I)))/.6; }
// How far down a crest's white may reach there, in H below it. along: how far it has broken past this place, in crest heights.
float spillReach(float along){ return .08+.47*smoothstep(0.,1.,along)+.35*smoothstep(1.,2.2,along); }
// Top and toe of a spilling crest's white in H below the crest. t counts from the landing.
vec3 spillWhite(float I,float t,float along){
  float D=max(spillDepth(I),.05), clear=smoothstep(.24,.4,I);
  float byPlace=spillReach(along);
  float fold=.5*t+D, early=max(1.-step(-2.*D,t),step(1.,clear));
  vec3 before=mix(vec3(clear*fold,min(fold,byPlace),t),vec3(1.,0.,t),early);
  float byTime=D+(.9-D)*(1.-exp(-max(t,0.)/(2.5-1.5*I)));
  return mix(vec3(clear*D*max(0.,1.-t/(1.+.5*smoothstep(.35,.6,I))),min(byTime,byPlace),t),before,1.-step(0.,t));
}
vec2 rollerOn(float depth,vec3 white,float I){
  if(white.y<=0.) return vec2(0.);
  float s=clamp(depth/white.y,0.,1.);
  float lift=(.12+.1*I)*smoothstep(0.,2.,white.z)*6.25*pow(max(s,1.e-5),.9)*pow(max(1.-s,1.e-5),2.1);
  return vec2(smoothstep(white.x-.04,white.x,depth)*(1.-smoothstep(white.y-.04,white.y+.02,depth)),lift);
}
// Twins of lipSpan(), lipDrop(), lipTime() and lipAge() in JS, in H and sqrt(H/g). P: hardness, 0 to 1.
${lipForm}
// Age of a throw: 0 face vertical, .26 a full lip leaves, 1 it lands. sec: since it reached its throw point.
float lipAgeOf(float P,float sec,float H){ return sec/sqrt(max(.1,H)/9.81)/lipTimeOf(P)+.5; }
float plungeFrom(vec4 j){
  float r=j.y/max(.01,j.x);
  return clamp((${lipThrow.span[0].toFixed(3)}*r-${lipThrow.drop[0].toFixed(3)})/(${lipThrow.drop[1].toFixed(3)}-${lipThrow.span[1].toFixed(3)}*r),0.,1.);
}
${sweptShader}
uniform vec3 incidence;
uniform vec4 shelf[17], crossing;
uniform float rising;
uniform float bay[${baySize}];
uniform sampler2D profileHeight,profileRoller;
uniform float straighten, bankSlope;
// Bend of the shore's depth contour at x in metres, a cubic through bay[]. Twin of bendAt() in JS.
float contour(float x) {
  float margin=max(0.,abs(x)-halfWidth);
  float j=${centreIndex}.+sign(x)*(min(8.,8.*abs(x)/halfWidth)+min(${centreIndex-8}.,margin/${flankStep}.));
  int i=int(min(${baySize-2}.,j));
  float t=j-float(i), a=bay[i], b=bay[i+1];
  float m=.5*(b-bay[i==0 ? 0 : i-1]), n=.5*(bay[i==${baySize-2} ? ${baySize-1} : i+2]-a);
  float factor=2.*(margin>0. ? ${8*flankStep}. : halfWidth)/(halfWidth+${8*flankStep}.);
  if(i==${centreIndex-8} || i==${centreIndex+8}) m*=factor;
  if(i==${centreIndex-9} || i==${centreIndex+7}) n*=factor;
  return mix(a,b,t*t*(3.-2.*t))+t*(1.-t)*((1.-t)*m-t*n);
}
vec4 bandWeights(float band) {
  return max(vec4(0.),1.-abs(vec4(1.,2.,3.,4.)-band));
}
// The extra last row of the profile maps.
vec2 lastRow(float x){ return vec2(.5+x/${(profileSize*lateralStep).toFixed(1)},1.-.5/${profileRows.toFixed(1)}); }
float outerShift(float x,float group){
  if(group<=1.) return 0.;
  return ${outerLimit.toFixed(1)}*dot(texture2D(profileRoller,lastRow(x)),bandWeights(min(4.,16.*(group-1.))));
}
// A wave smaller than the face breaks this far inside the bank. Its peel counts from there, or all of it goes at once.
// Twin: ownLine() in JS.
float ownLine(float x,float group){ return 127.5*dot(texture2D(profileHeight,lastRow(x)),bandWeights(clamp(4.*group,1.,4.))); }
// Bank of the largest set waves. Lips pick their wave here, or a big set is dropped while its lip flies.
float lipBank(float x){
  vec4 s=texture2D(profileRoller,lastRow(x));
  return bankAt(x)+${outerLimit.toFixed(1)}*max(max(s.r,s.g),max(s.b,s.a));
}
float crestGroup(float x,float m){
  float lull=between*(1.+.14*cos(.39*m+x*.021));
  return groupHeight(m/omega,omega,interval,lull,.94+.06*cos(.72*m+x*.037));
}
float alongWave(float x, float d) {
  return dot(incidence.xy,vec2(x,d-29.));
}
// Swell phase in radians, crests at multiples of 2 pi. The bank lies at d = 29. crestBend bends the crest.
float phaseAt(float x, float d, float time) {
  return k*alongWave(x,d-bendOf(x)*(1.-smoothstep(29.,${29+planFade}.,d))) + omega*(time-2.);
}
// Where each column throws, a row for every third wave (waveMaps()): metres past the bank, how much of a lip, height in faces,
// strength P, 0 to 1 (strengthOf() in JS). Waves without a lip have one too: how steep they crumble.
uniform sampler2D throws;
float throwAlone(float x,float m){
  return (.375-peelDrive(x,m))/peelGain+ownLine(x,crestGroup(x,m));
}
// Asked only where lips are, which lies within the picture.
vec4 throwRun(float x,float m){
  return textureLod(throws,vec2(.5+x*${(.5*(throwCells-1)/throwCells/throwHalf).toFixed(8)},(mod(floor(m/6.2831853+.5),3.)+.5)/3.),0.);
}
float plungeOf(float x,float m){ return throwRun(x,m).a; }
// How near wave m throws a lip along its crest: 1 up to 12 m beside it, 0 from about 32 m. In steps of 4 m, or the fade shows its stairs.
// A small share of a lip is a lip too.
float lipBeside(float x,float m){
  float most=smoothstep(.01,.2,throwRun(x,m).y);
  for(int i=1;i<8;i++) most=max(most,min(1.,1.6-.2*float(i))*smoothstep(.01,.2,max(throwRun(x-4.*float(i),m).y,throwRun(x+4.*float(i),m).y)));
  return most;
}
// Crest phase of the wave to follow here. It changes 2 radians before the next crest arrives.
float carrier(float phase){ return 6.2831853*floor((phase+2.)/6.2831853); }
float permute289(float x){ return mod((34.*x+1.)*x,289.); }
float waveSeed(float m,float salt){ return permute289(permute289(mod(floor(m/6.2831853+.5),289.))+17.*salt)/289.; }
float jetWave=0.;
// Height of a wave over its trough, 1 at the crest (gpu/outline.js). ahead: place before the crest in wave heights, age: as lipAgeOf().
uniform sampler2D heightMap;
float outlineHeight(float ahead,float age,float P){
  P=clamp(P,0.,1.);
  // Layers at P 0, .40, .45, .63, .82 and 1, rows even in age after -.5 and squeezed before, as gpu/outline.js bakes them.
  float p=P<.40 ? P/.40 : P<.45 ? 1.+20.*(P-.40) : 2.+3.*(P-.45)/.55, low=min(4.,floor(p)), behind=1./cosh(.46*min(ahead,0.));
  float row=clamp(((age>=-.5 ? age : -.5-.5*log(1.+(-.5-age)*2.))+1.5)/4.,0.,1.);
  vec2 uv=vec2((clamp((ahead+2.)/5.,0.,1.)*127.+.5)/128.,(low*64.+row*63.+.5)/384.);
  float h=mix(textureLod(heightMap,uv,0.).r,textureLod(heightMap,uv+vec2(0.,1./6.),0.).r,p-low);
  return ahead<-2. ? h*behind*behind/.4731 : h;
}
float compression(float dz) { return 1.-smoothstep(.32,.80,dz/.05); }
// Where the profile maps hold a place: metres past the bank. nextPage: the sizes above the face.
vec2 profileCell(float x,float distance){ return vec2(.5+x/${(profileSize*lateralStep).toFixed(1)},(.5+clamp(distance/${shoreStep.toFixed(1)},0.,${(profileSize-1).toFixed(1)}))/${profileRows.toFixed(1)}); }
const vec2 nextPage=vec2(0.,${(profileSize/profileRows).toFixed(8)});
// Breaking share between two wave sizes, each read relative to its own break line (breakLeads() in JS).
float rollerOf(float x,float distance,float from,vec4 here,vec4 size){
  return dot(max(texture2D(profileRoller,profileCell(x,from)),here*step(distance+.01,from)),size)
    *mix(1.,smoothstep(-4.,0.,from),smoothstep(0.,2.,distance-from));
}
float rollerAt(float x,float distance,float band,vec4 here){
  const vec4 sizes=vec4(1.,2.,3.,4.);
  vec4 w=bandWeights(band), lead=127.5*texture2D(profileHeight,lastRow(x));
  vec4 a=vec4(equal(sizes,vec4(floor(band)))), b=vec4(equal(sizes,vec4(floor(band)+1.)));
  float own=distance-dot(lead,w);
  return rollerOf(x,distance,own+dot(lead,a),here,w*a)+rollerOf(x,distance,own+dot(lead,b),here,w*b);
}
float rollerBefore(float x,float distance,float group){
  float high=clamp(16.*(group-1.),0.,4.);
  vec2 uv=profileCell(x,distance);
  return max(0.,1.-high)*rollerAt(x,distance,clamp(4.*group,1.,4.),texture2D(profileRoller,uv))
    +dot(texture2D(profileRoller,uv+nextPage),bandWeights(high));
}
// x: height share, y: breaking share, z: height of a full set, w: breaking share of the next smaller size.
vec4 sampleProfile(float x,float distance,float group,float offshore){
  vec2 uvBed=profileCell(x,distance);
  vec4 weights=bandWeights(clamp(4.*group,1.,4.));
  vec4 heightBands=texture2D(profileHeight,uvBed);
  float attenuation=1.5*dot(heightBands,weights);
  vec4 rollers=texture2D(profileRoller,uvBed);
  float activeRoller=rollerAt(x,distance,clamp(4.*group,1.,4.),rollers);
  if(group>1.){
    vec2 uv=uvBed+nextPage;
    float high=min(4.,16.*(group-1.));
    vec4 upper=bandWeights(high);
    float baseWeight=max(0.,1.-high);
    attenuation=baseWeight*attenuation+1.5*dot(texture2D(profileHeight,uv),upper);
    activeRoller=baseWeight*activeRoller+dot(texture2D(profileRoller,uv),upper);
    vec2 lower=profileCell(x,distance-offshore);
    heightBands=texture2D(profileHeight,lower);
    rollers=texture2D(profileRoller,lower);
  }
  return vec4(attenuation,activeRoller,1.5*heightBands.w,dot(rollers,vec4(weights.yzw,0.)));
}
float profileBand(sampler2D map,float x,float distance,float group){
  vec2 uv=profileCell(x,distance);
  float high=clamp(16.*(group-1.),0.,4.);
  return max(0.,1.-high)*dot(texture2D(map,uv),bandWeights(clamp(4.*group,1.,4.)))
        +dot(texture2D(map,uv+nextPage),bandWeights(high));
}
// Point at rest to wave surface. crest: phase, lip, bore white, height in faces. H: metres. frontAge: s.
// cell: sample spacing in metres, too short waves fade. Also sets lifted, level, seam, spill and rollerFoam.
vec3 unfolded(vec3 base, float time, vec2 cell, out vec4 crest,out float H,out float frontAge) {
  frontAge=0.; rollerFoam=crestFoam=level=0.;
  float stepAngle=k*dot(abs(incidence.xy),cell);
  float x = base.x, d = -base.z;
  float bank = bankAt(x);
  float bow=halfWidth>0. ? contour(x) : 0.;
  float beach = halfWidth>0. ? 1.-smoothstep(400.,465.,abs(x)) : 1.;
  float phase = phaseAt(x,d,time);
  float delay=0., shoal=1., sidePhase=0., sideAmp=0., sidePass=0.;
  // Beyond 65 m the swell follows shelf[], a knot every 50 m: phase, delay, height, phase of the side swell.
  if(d>65.){
    float r=d-65., f=min(1.,r/straighten);
    float rateOff=1.+bow*6.*f*(1.-f)/straighten;
    float u=(r+bow*f*f*(3.-2.*f))/50.;
    int j=int(min(15.,u));
    vec4 a0=shelf[j], b0=shelf[j+1];
    vec4 delta=b0-a0;
    vec4 m=j==0 ? vec4(50.*k,50./groupSpeed,50.*rising,delta.w) : .5*(b0-shelf[j-1]);
    vec4 n=j==15 ? delta : .5*(shelf[j+2]-a0);
    float t=min(1.,u-float(j));
    vec4 path=mix(a0,b0,t*t*(3.-2.*t))+t*(1.-t)*((1.-t)*m-t*n);
    path+=max(0.,u-16.)*vec4(delta.x,delta.y,0.,delta.w);
    vec4 rate=6.*t*(1.-t)*delta+(1.-t)*(1.-3.*t)*m+t*(3.*t-2.)*n;
    float tilt=bankSlope*x, span=length(vec2(48.,3.*tilt));
    vec3 initial=vec3(k,1./groupSpeed,shelf[0].w/36.);
    vec3 q=clamp((path.xyw-shelf[0].xyw)/(initial*span),0.,1.);
    vec3 ease=q*q*(3.-2.*q), slope=6.*q*(1.-q);
    path.xyw-=initial*tilt*ease;
    vec3 gradient=vec3(1.)-tilt*slope/span;
    vec3 lateral=bankSlope*(ease-slope*q*(9.*tilt*tilt/(span*span)));
    float bendSlope=halfWidth>0. ? 4.*(contour(x+.25)-bow) : 0.;
    vec3 across=gradient*rate.xyw*(bendSlope*f*f*(3.-2.*f)/50.)-initial*lateral;
    rate.xyw*=rateOff*gradient;
    phase+=incidence.y*(path.x-r*k);
    delay=incidence.y*(path.y-r/groupSpeed);
    shoal=path.z;
    if(crossing.z>0.){
      sideAmp=sqrt(crossing.z)*smoothstep(0.,1.5,u);
      sidePhase=x*crossing.x+path.w*crossing.w+crossing.y*(time-2.);
      float sideStep=abs(crossing.x+crossing.w*across.z)*cell.x+abs(crossing.w)*rate.w/50.*cell.y;
      sidePass=1.-smoothstep(1.2,3.14,sideStep);
    }
    stepAngle=abs(k*incidence.x+incidence.y*across.x)*cell.x+abs(incidence.y)*rate.x/50.*cell.y;
  }
  float localTime = time-2.+alongWave(x,d)/groupSpeed+delay;
  float lull = between*(1.+.14*cos(.39*phase+x*.021));
  float group = groupHeight(localTime,omega,interval,lull,.94+.06*cos(.72*phase+x*.037));
  // A wave that breaks farther out keeps its own bank for all its water and lets go of it towards the trough. Where the height of the
  // swell passes 1 on the way there the bank would come in faster than one moves on, and the sea would fold.
  float near=6.2831853*floor(phase/6.2831853+.5), off=phase-near;
  float offshore=mix(outerShift(x,crestGroup(x,near)),outerShift(x,group),smoothstep(1.,3.1415927,abs(off)));
  bank+=offshore;
  if(d<=65.){
    float room=65.-bank, lead=min(7.,.2*room), u=clamp((d-bank-lead)/(room-lead),0.,1.);
    shoal=1.+(shelf[0].z-1.)*u*u*(3.-2.*u)+u*u*(u-1.)*(room-lead)*rising;
  }
  float db = (d-bank)/max(1.,.21*excursion);
  vec4 profile=sampleProfile(x,bank-d,group,offshore);
  float attenuation=profile.x, activeRoller=beach*profile.y;
  float plunge=pitching, jetted=0.;
  if(activeRoller>0.){
    float m=carrier(phase), held=phase-m, own=smoothstep(-2.,-1.4,held)*(1.-smoothstep(3.6,4.2,held));
    vec4 thrown=throwRun(x,m);
    plunge=mix(pitching,thrown.a,own);
    jetted=own*thrown.y;
  }
  float inside=activeRoller*(1.-smoothstep(-10.,0.,db));
  float fresh=0.;
  if(inside>0. && db<-8.){
    float near=rollerBefore(x,bank-d-3.,group);
    // A ramp from -8: a step stands in the water as a row of dark bars.
    fresh=(1.-smoothstep(-11.,-8.,db))*smoothstep(.05,.35,activeRoller-beach*near)*(1.-smoothstep(.1,.3,beach*min(near,rollerBefore(x,bank-d-8.,group))));
  }
  float breaking=activeRoller*smoothstep(-12.,0.,db)*(1.-smoothstep(0.,7.,db));
  float peak = cos(phase), slope = sin(phase);
  float toBank=bank-d+slope/(k*max(.38,incidence.y)), run=max(0.,toBank);
  float lip=peeling(x,phase-slope,run-ownLine(x,group));
  float loss=group*mix(1.,mix(max(attenuation,1.),attenuation,lip),beach*(1.-smoothstep(0.,6.,db)));
  // Half the wave height. crestRise() also sets lag, which the next lines need.
  float a = .5*face*loss*shoal*crestRise(x,phase,d-bank);
  a*=lag;
  float travel = min(.72/k,excursion*loss*shoal*lag);
  float p2 = peak*peak;
  vec3 pass = 1.-smoothstep(vec3(1.2),vec3(3.14),stepAngle*vec3(1.,2.,3.));
  float form = (pass.x*peak + pass.y*.18*(2.*p2-1.) + pass.z*.05*peak*(4.*p2-3.))/1.05;
  float gathered=(1.-smoothstep(200.,420.,d-bank))*(1.-smoothstep(.3,1.2,stepAngle));
  // Place before the nearest crest and the age of its throw there: one outline from swell to white water.
  float rate=k*incidence.y, tall=max(.1,2.07*a);
  float place=(pass.x*travel*slope*incidence.y-off/rate)/tall;
  vec4 throwing=throwRun(x,near);
  float lipped=throwing.y, hard=throwing.a;
  float born=lipAgeOf(hard,(off+(bank-clamp(throwing.x,-7.,${lipCarry.toFixed(1)})-d)*rate)/omega,tall);
  // While the lip flies the table holds its top. Here the face below counts, which stays as it stood at the throw until the lip is down:
  // the swept surface joins it and the lip looks for its ground there.
  born=mix(born,min(born,max(0.,2.25*(born-1.))),smoothstep(0.,.3,lipped));
  // Out in deeper water the same wave is longer for its height (solitary wave).
  place/=pow(1.+.0195*max(0.,d-bank)/max(.1,face),1.5);
  float crestHeight=outlineHeight(place,born,hard)*(1.-smoothstep(2.2,3.14,abs(off)));
  // The crest stands 1.5 a over still water, the trough lies .57 a under it: a steep wave draws the water ahead of it down.
  form=mix(form,2.07*crestHeight-.57,gathered);
  level=2.07*a*gathered*crestHeight;
  float y=a*form;
  if(sideAmp>0.) y=y*sqrt(1.-sideAmp*sideAmp)+a*sideAmp*sidePass*cos(sidePhase);
  float z = -d + pass.x*travel*slope*incidence.y;
  float stepLength=max(max(cell.x,cell.y),.05);
  float radius=.70*a;
  float sheet=plunge*smoothstep(.9,1.5,2.*a)*(1.-smoothstep(5.,14.,abs(db)));
  float ridge=beach*smoothstep(.35,.95,a)*(1.-smoothstep(12.,28.,abs(db)));
  sheet=max(max(sheet,inside),ridge)*smoothstep(.1,.82,peak);
  vec2 lies=vec2(x,-d-bow);
  lifted=textureLod(seaHeight,vec3(lies/seaPatch.x,0.),max(0.,log2(stepLength*seaCells/seaPatch.x*1.6))).w/(1.+sheet*radius*radius*1.6)
        +textureLod(seaHeight,vec3(lies/seaPatch.y,1.),max(0.,log2(stepLength*seaCells/seaPatch.y*1.6))).w/(1.+sheet*radius*radius*7.);
  y+=lifted;
  H=2.*a;
  float outer=incidence.y<.3 ? 1. : smoothstep(${(lipHalf-5).toFixed(1)},${lipHalf.toFixed(1)},abs(x));
  float again=0.;
  if(fresh>0.){
    float surfSimilarity=shoreGrade/sqrt(max(.05,H)*omega*omega/61.62);
    again=smoothstep(.05,.065,shoreGrade)*clamp(.15+.75*(surfSimilarity-.4),0.,.8)
         *(1.-smoothstep(.05,.2,1.5*profileBand(profileHeight,x,bank-d+6.,group)));
    again=max(again,.8*plunge*(1.-jetted));
  }
  float curl=max(outer,1.-jetted)*breaking*plunge*smoothstep(.5,1.6,face*group)*(.23+.77*lip)
             *smoothstep(.3,.83,peak)*(1.-smoothstep(.12,.32,stepAngle));
  curl=max(curl,fresh*again/.8*smoothstep(.2,.6,H)*smoothstep(.3,.83,peak)*(1.-smoothstep(.12,.32,stepAngle)));
  float drop=smoothstep(-.13,.04,slope)*(1.-smoothstep(.04,.23,slope));
  float localGroup=min(1.,loss/max(1./170.,profile.z));
  float fill=profile.w;
  float settled=fill*smoothstep(0.,16.,min(run,(seam-.375)/peelGain));
  // Where no lip lands the white starts at the crest and runs down the front, by how long this wave has been breaking here. How far
  // in it breaks does not count, or its whole front would turn white at once and end along one column.
  float crumbles=max(outer,1.-jetted), along=max(0.,seam-.3)/(.3*max(.4,H)), covers=spillReach(along);
  float bore=mix(inside,activeRoller,crumbles)*mix(lip,1.,settled);
  bore*=mix(1.,max(smoothstep(2.2,3.5,along),smoothstep(-.3,0.,place)*(1.-smoothstep(covers-.04,covers+.06,1.-crestHeight))),crumbles);
  spill=vec2(max(inside,breaking),settled);
  float onset=1.;
  // Steepens the face, then forms the bore. age: since breaking, in sqrt(face/g), negative before.
  if(activeRoller>0. && incidence.y>.38 && H>.1){
    float angle=mod(-phase,6.2831853);
    float rate=k*incidence.y;
    float age=(slope+(bank-d)*rate)*sqrt(9.81/face)/omega;
    float ageWindow=max(1.05,4.*(1.+abs(peak))*rate*sqrt(9.81/face)/omega);
    float developed=mix(smoothstep(-1.2,2.1,seam),1.,settled)*smoothstep(2.025-.5*ageWindow,2.025+.5*ageWindow,age);
    float approach=smoothstep(-10.,-.75,age)*(1.-developed)*smoothstep(-.85,-.12,peak)
       *smoothstep(.04,.55,activeRoller)*(1.-smoothstep(12.,34.,abs(db)));
    float shape=approach+inside*developed;
    if(shape>0.){
      float orbital=1.-travel*rate*incidence.y;
      float ahead=uneven*(3.2*crestLead(x,phase-slope)+1.6*sin(.113*x+.31*(phase-slope)+1.7));
      ahead/=1.+.6*abs(ahead);
      float gated=smoothstep(.38,.48,incidence.y)*smoothstep(.1,.18,H);
      float since=(age+ahead+.35)*sqrt(face/max(.1,H)), lands=spillLands(.8*plunge);
      onset=mix(1.,max(developed,smoothstep(-.1,.3,since-lands)),gated);
      frontAge=developed*min(3.14159265,min(.5*run,2.91*H)*rate/orbital)/omega*smoothstep(.2,.3,H);
      // Then the bore takes over. A weak roller is smaller, not fainter.
      float spilling=crumbles*smoothstep(.02,.25,activeRoller)*smoothstep(.3,.45,seam)*(1.-smoothstep(3.5,6.,along));
      // On top of it the crest turns dense as long as the wave rolls, and before a section breaks in places. It comes down in seconds, in
      // tongues of which none is as wide as the next. On a small wave it stays in the upper half. From 1 m it fades, and from 1.5 m there is
      // none: a tall wave has its own torn front. So has the stretch beside a lip, also after that has landed.
      float soft=min(1.,2.-2.*smoothstep(1.,1.5,face));
      float lobes=sin(1.9*x+2.3*sin(.43*x+phase-slope))+.7*sin(3.7*x+1.7*sin(.9*x)+1.);
      float rolling=soft*smoothstep(.6,1.,crumbles)*smoothstep(.02,.12,activeRoller)*mix(.55*smoothstep(-.4,.8,lobes),1.,smoothstep(.3,.45,seam));
      float comes=min(min(along,1.1*max(0.,(toBank-ownLine(x,group))*rate/omega+.2)),mix(1.,4.,smoothstep(.6,1.4,H)));
      if(max(max(spilling,rolling),fresh)>0. && abs(place-1.1)<1.1){
        float depth=1.-crestHeight, I=.8*plunge;
        float inner=smoothstep(.3,.7,fresh/(fresh+spilling+1.e-4));
        float late=mix(min(since-lands,6.*activeRoller),3.*fresh,inner); along=mix(along,9.,inner); I=mix(I,again,inner);
        vec3 rolls=spillWhite(I,late,along);
        vec2 roll=max(spilling,fresh)*rollerOn(depth,rolls,I);
        roll.y*=1.-developed*(1.-inner);
        y+=pass.z*H*roll.y;
        rollerFoam=roll.x*gated;
        vec3 white=spillWhite(I,late,mix(comes,9.,inner));
        float toe=min(1.,white.y*(1.05+.12*lobes+.5*smoothstep(.5,1.6,lobes)*(.55+.45*sin(.83*x+1.1))));
        // The roller's own edge is narrower than the mesh is fine, and a slanted one ran in stairs. Here it is wide enough for foam to tear.
        crestFoam=gated*max(soft*max(spilling,fresh)*smoothstep(rolls.x-.04,rolls.x,depth)*clamp(.5+(rolls.y-.01-depth)/clamp(.8*rolls.y,.06,.3),-8.,1.),
                            max(rolling,soft*fresh)*smoothstep(white.x-.04,white.x,depth)*clamp((1.12*toe-depth)/max(.02,min(.38,.9*toe)),-8.,1.));
        if(crestFoam!=0. && lipAny>0.) crestFoam*=1.-lipBeside(x,near);
      }
    }
  }
  y+=(.46-.33*gathered)*a*beach*(1.-smoothstep(8.,45.,db))*smoothstep(.2,.9,H);
  level=y-level;
  crest=vec4(phase,lip*breaking*(1.-.69*curl*(1.-.72*drop)),bore*onset,mix(group*shoal*lag,localGroup,inside));
  z-=bow;
  return vec3(x,y,z);
}
vec3 unfolded(vec3 base,float time,vec2 cell,out vec4 crest,out float H){
  float ignored;
  return unfolded(base,time,cell,crest,H,ignored);
}
// The throw of wave m in column x: height, age (lipAgeOf()), weight, seconds since it began. d: its crest, -1e4: none here.
vec4 throwOf(float x,float m,float time,out float d){
  d=-1.e4; jetWave=m;
  if(lipAny<=0. || incidence.y<.3 || face<=1.) return vec4(0.);
  float group=crestGroup(x,m);
  float shift=outerShift(x,group), bank=bankAt(x)+shift;
  float over=(phaseAt(x,bank,time)-m)/omega;
  if(over<-3. || over>14.) return vec4(0.);
  vec4 line=throwRun(x,m);
  if(line.y<=0.) return vec4(0.);
  float past=clamp(line.x,-7.,${lipCarry.toFixed(1)}), H=face*line.z, P=line.a;
  float a=(phaseAt(x,bank-past,time)-m)/omega;
  if(a>5.) return vec4(0.);
  float w=line.y*(1.-smoothstep(${(lipHalf-5).toFixed(1)},${lipHalf.toFixed(1)},abs(x)));
  float edge=phaseAt(x,lipBank(x),time)-m;
  w*=smoothstep(-2.,-1.5,edge)*(1.-smoothstep(3.7,4.28,edge))*smoothstep(-3.,-2.4,over);
  d=29.+(m-omega*(time-2.)-k*incidence.x*x)/(k*incidence.y);
  for(int j=0;j<4;j++) d-=(phaseAt(x,d,time)-m)/(k*incidence.y);
  return vec4(H,lipAgeOf(P,a,H),w,a);
}
// Span and drop in metres, age, weight. Weight below 0: no sheet, only its white water, age -9 before and 9 after.
vec4 jetSection(float x,float m,float time,out float d){
  vec4 q=throwOf(x,m,time,d);
  if(d<-1.e3) return vec4(0.);
  float P=plungeOf(x,m);
  if(q.y<-1.5 || q.y>2.75) return vec4(lipSpanOf(P)*q.x,0.,q.y<0. ? -9. : 9.,-q.z*(1.-smoothstep(3.2,5.,q.w)));
  return vec4(lipSpanOf(P)*q.x,lipDropOf(P)*q.x,q.y,q.z);
}
vec4 jetAnchor(float x,float m,float time,out vec3 C){
  float d;
  vec4 j=jetSection(x,m,time,d);
  C=vec3(x,0.,-29.);
  if(d>-1.e3){ vec4 c; float passing; C=unfolded(vec3(x,0.,-d),time,vec2(0.),c,passing); }
  return j;
}
vec4 localSection(vec3 base,out float d){
  d=-1.e4;
  if(abs(base.x)>=${lipHalf.toFixed(1)} || abs(base.z+29.)>=${lipReach.toFixed(1)} || lipAny<=0. || face<=1.) return vec4(0.);
  float m=carrier(phaseAt(base.x,lipBank(base.x),clock));
  vec4 j=jetSection(base.x,m,clock,d);
  j.w*=1.-smoothstep(${(lipReach-3).toFixed(1)},${lipReach.toFixed(1)},abs(base.z+29.));
  return j;
}
vec4 localJet(vec3 base,out vec3 C){
  float d;
  vec4 j=localSection(base,d);
  C=abs(base.x)>=${lipHalf.toFixed(1)} || abs(base.z+29.)>=${lipReach.toFixed(1)} || lipAny<=0. || face<=1. ? base : vec3(base.x,0.,-29.);
  if(d>-1.e3){ vec4 c; float passing; C=unfolded(vec3(base.x,0.,-d),clock,vec2(0.),c,passing); }
  return j;
}
float jetSplash(float s,float age,float crash){
  float dx=s-1.-.8*max(0.,age-1.);
  return crash*(1.-smoothstep(.12,.81,abs(dx)));
}
// White water where the sheet lands.
vec3 receiverAt(vec3 p,vec3 C,vec4 j,inout vec4 crest,out float impact){
  impact=0.;
  vec4 seeds=6.2831853*waveRow(jetWave,2);
  float tongue=.24*sin(2.3*p.x+seeds.x)+.17*sin(5.3*p.x+seeds.y)+.10*sin(11.7*p.x+seeds.z);
  if(j.x>0.){
    float weight=abs(j.w), off=(p.z-C.z)/max(.01,j.x), s=off/max(weight,.35);
    float born=j.z-1.-.10-.20*tongue;
    float shutting=smoothstep(${(lipThrow.shut-.25).toFixed(2)},${(lipThrow.shut-.1).toFixed(2)},born);
    float above=1.05-1.9*born*shutting+tongue*(.5+born), ahead=1.10+2.2*max(0.,born)+1.4*tongue;
    float reached=smoothstep(-.03,.12,born)*smoothstep(above-.32,above+.22,s)*(1.-smoothstep(ahead-.35,ahead+.45,s));
    float held=smoothstep(.12,.55,weight)*(1.-smoothstep(1.15,1.75,born))*smoothstep(-5.,-3.,off)*(1.-smoothstep(2.8,4.4,off));
    float made=.95*smoothstep(.05,.4,weight)*smoothstep(-.03,.12,born)*smoothstep(-2.,-.9,off)*(1.-smoothstep(2.3,3.5,off));
    crest.z=max(crest.z,made)*mix(1.,reached,held);
  }
  if(j.w>0.){
    float w=smoothstep(.0,.25,j.w)*smoothstep(-1.05,.55,j.z)*(1.-smoothstep(1.05,2.6,j.z)), s=(p.z-C.z)/max(.01,j.x*j.w);
    float crash=w*smoothstep(.95,1.5,j.z+.05*sin(1.1*p.x+seeds.w))*(1.-smoothstep(1.45,1.95,j.z));
    float closed=smoothstep(${(lipThrow.shut-.15).toFixed(2)},${lipThrow.shut.toFixed(2)},j.z-1.);
    float spent=crash*smoothstep(1.,1.21,j.z)*smoothstep(mix(.6,-.08,closed),mix(.9,.85,closed),s)*(1.-smoothstep(1.,1.45,s));
    impact=max(jetSplash(s,j.z,crash),spent);
    crest.y*=1.-.92*w*(1.-smoothstep(1.25,3.5,abs(s)))*(1.-smoothstep(.96,1.64,j.z));
  }
  return p;
}
// Set by surfaceAt() and the sea: how far a place follows the swept surface. Callers reduce its white by it.
float turned=0.;
struct Swept{vec3 C;vec4 j;float off,on,age,D,lean,chop,column,nose;};
// The breaking wave at x, between two columns.
Swept sweptColumn(float x){
  float count=float(textureSize(crestColumns,0).x), c=columnOf(x,count), i=min(floor(c),count-2.), f=c-i;
  vec4 r[4];
  for(int k=0;k<4;k++) r[k]=mix(texelFetch(crestColumns,ivec2(int(i),k),0),texelFetch(crestColumns,ivec2(int(i)+1,k),0),f);
  jetWave=6.2831853*texelFetch(crestColumns,ivec2(int(c+.5),1),0).w;
  Swept w=Swept(vec3(x,r[0].xy),vec4(lipSpanOf(r[1].z)*r[3].y,lipDropOf(r[1].z)*r[3].y,r[3].x,r[3].z),r[0].z,r[0].w,r[1].x,r[1].y,r[2].z,r[2].y,c,smoothstep(${lipEdge[0].toFixed(2)},${lipEdge[1].toFixed(2)},r[1].z));
  if(abs(x)>=${lipHalf.toFixed(1)} || lipAny<=0. || face<=1.) { w.on=0.; w.j=vec4(0.); }
  return w;
}
vec3 sweptPoint(Swept w,float s){
  ivec2 size=textureSize(sweptPlaces,0);
  float rows=.5*float(size.y), r=sweptRow(s,rows,outlineTip());
  ivec2 i=ivec2(min(floor(vec2(w.column,r)),vec2(float(size.x),rows)-2.));
  vec2 f=vec2(w.column,r)-vec2(i);
  vec4 q=mix(mix(texelFetch(sweptPlaces,i,0),texelFetch(sweptPlaces,i+ivec2(1,0),0),f.x),
             mix(texelFetch(sweptPlaces,i+ivec2(0,1),0),texelFetch(sweptPlaces,i+ivec2(1,1),0),f.x),f.y);
  return vec3(w.C.x,q.xy);
}
// The drawn water at a place at rest. Under a lip it is the wall, never the lip itself. passed: 1 there, 0 from the crest on.
float passed=0.;
vec3 surfaceAt(vec3 base, out vec4 crest) {
  float impact, H;
  Swept w=sweptColumn(base.x);
  vec3 p=receiverAt(unfolded(base,clock,vec2(0.),crest,H),w.C,w.j,crest,impact);
  float u=(p.z-w.C.z)/max(.01,w.D*w.lean), on=sweptShare(u)*w.on;
  turned=on; passed=0.;
  if(on<=0.) return p;
  float s=sweptPlace(u), old=smoothstep(0.,.4,w.age), under=smoothstep(0.,.3,u);
  // Between the crest and the wall it goes straight through the wave. The curve itself leads around the lip's edge there.
  vec3 top=sweptPoint(w,mix(s,min(s,sweptPlace(0.)),old)), wall=sweptPoint(w,mix(s,max(s,outlineTip()+.28),old));
  passed=on*old*under;
  return mix(p,mix(top,wall,under),on);
}`;

// Pictures of the wave for gpu/surf.js and gpu/lip.js, the throw line, and the foam memory of the bay.
function waveMaps(T,renderer,uniforms,fine) {
  const lipColumns=fine ? 800 : 384, lipRows=fine ? 40 : 24, frame={x:0,z:-16,width:384,depth:192}, cells=fine ? [1024,512] : [512,256];
  const waves_=new T.WebGLRenderTarget(cells[0],cells[1],{type:T.HalfFloatType}), lip=new T.WebGLRenderTarget(lipColumns,4,{type:T.FloatType,depthBuffer:false});
  const columns=fine ? 420 : 210, rows=fine ? 300 : 150, wide=frame.width+24, deep=frame.depth+130;
  const top=new T.OrthographicCamera(frame.width/2,-frame.width/2,frame.depth/2,-frame.depth/2,1,81);
  top.position.set(frame.x,40,frame.z);
  // Row 0 is the seaward edge. The camera's left and right are swapped, or the view from above mirrors x.
  top.up.set(0,0,1);
  top.lookAt(frame.x,0,frame.z);
  top.updateMatrixWorld();
  const surface=new T.Mesh(new T.PlaneGeometry(wide,deep,columns,rows),new T.ShaderMaterial({uniforms,side:T.DoubleSide,
    vertexShader:waves+`
    varying vec4 crest, motion;
    varying float impact, front, rolled;
    void main(){
      vec3 base=vec3(position.x,0.,position.y+${(frame.z+10).toFixed(1)}), C, now=vec3(0.);
      vec4 j=localJet(base,C);
      const float dt=.05;
      for(int i=0;i<2;i++){
        vec4 c;
        float H, age, hit=0.;
        vec3 p=unfolded(base,clock-(i==1 ? dt : 0.),vec2(${(wide/columns).toFixed(3)},${(deep/rows).toFixed(3)}),c,H,age);
        if(i==0){
          rolled=rollerFoam;
          p=receiverAt(p,C,j,c,hit);
          now=p; crest=c; impact=hit; front=age;
        }
        else motion=vec4(now.y,(now.z-p.z)/dt,j.w>0. ? 0. : (now.y-p.y)/dt,0.);
      }
      gl_Position=projectionMatrix*viewMatrix*vec4(now,1.);
    }`,
    fragmentShader:`
    uniform float omega, k, face;
    uniform vec3 incidence;
    varying vec4 crest, motion;
    varying float impact, front, rolled;
    void main(){
      float elapsed=mod(crest.x,6.2831853)/omega, cycle=6.2831853/omega, duration=${rollerDuration};
      float reach=.5*.704023*duration*(1.+smoothstep(.55,1.,crest.z)), ahead=max(reach,front);
      float roller=1.-min(smoothstep(.12*duration,duration,elapsed),smoothstep(.12*reach+.53*(ahead-reach),ahead,cycle-elapsed));
      float breaks=smoothstep(.17,.80,crest.w*roller*max((1.-step(.38,incidence.y))*crest.y,.84*crest.z));
      // Height, how much it breaks, speed toward the beach, speed up, in metres and m/s.
      gl_FragColor=vec4(motion.x,max(max(breaks,smoothstep(.06,.62,impact)),smoothstep(.05,.6,rolled))*smoothstep(.1,.65,face),clamp(motion.y,-9.,9.),clamp(motion.z,-9.,9.));
    }`}));
  surface.frustumCulled=false;
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:waves+ragShader+`
    void main(){
      // Columns lie closer in the middle. Must match lipX() in gpu/lip.js.
      float v=2.*floor(gl_FragCoord.x)/${(lipColumns-1).toFixed(1)}-1.;
      float x=${lipHalf.toFixed(1)}*v*(${lipWarp.toFixed(2)}+${(1-lipWarp).toFixed(2)}*v*v);
      int row=int(gl_FragCoord.y);
      float m=carrier(phaseAt(x,lipBank(x),clock));
      vec3 C, before;
      const float dt=.04;
      vec4 j=jetAnchor(x,m,clock,C);
      jetAnchor(x,m,clock-dt,before);
      vec4 c;
      float H;
      vec3 crest=unfolded(vec3(x,0.,C.z+(halfWidth>0. ? contour(x) : 0.)),clock,vec2(0.),c,H);
      float P=plungeOf(x,m), high=j.x/lipSpanOf(P);
      vec3 drawn=C+vec3(0.,.04*high*smoothstep(.6,1.4,high)*(1.-smoothstep(55.,80.,abs(x)))*crestRag(x,m).x,0.);
      // Rows: crest, weight; its speed, throw age; height, wave number, hardness; crest as is, how much it breaks.
      gl_FragColor=row==0 ? vec4(drawn,j.w)
        : row==1 ? vec4((C-before)/dt,j.z)
        : row==2 ? vec4(high,m/6.2831853,P,0.)
        : vec4(crest+vec3(0.,.05,0.),smoothstep(.1,.6,c.y)*smoothstep(.6,1.5,H));
    }`}));
  quad.frustumCulled=false;
  // The columns of the breaking wave, first as the throw gives them, then evened out along the crest within their wave.
  const inRows=(rows,fragmentShader)=>{
    const mesh=new T.Mesh(quad.geometry,new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:quad.material.vertexShader,fragmentShader}));
    mesh.frustumCulled=false;
    return [mesh,new T.WebGLRenderTarget(lipColumns,rows,{type:T.FloatType,depthBuffer:false})];
  };
  const thrown=inRows(3,waves+`
    void main(){
      float x=columnX(floor(gl_FragCoord.x),${lipColumns.toFixed(1)}), m=carrier(phaseAt(x,lipBank(x),clock)), d, chop=0., ahead=0.;
      int row=int(gl_FragCoord.y);
      vec4 q=throwOf(x,m,clock,d);
      vec3 C=vec3(x,0.,0.);
      // The sea draws its water together around a crest: from the place at rest to the place where it lies takes a few steps.
      float far=3.*q.x;
      if(d>-1.e3) for(int i=0;i<4;i++){
        vec4 seen; float tall;
        vec3 p=unfolded(vec3(x,0.,-d+(i>0 ? far : 0.)),clock,vec2(0.),seen,tall);
        p.y-=lifted;
        if(i==0){ C=p; chop=lifted; } else { ahead=p.y; far+=2.6*q.x-(p.z-C.z); }
      }
      gl_FragColor=row==0 ? vec4(C.yz,d,q.z*(1.-smoothstep(3.2,5.,q.w))) : row==1 ? vec4(clamp(q.y,-6.,6.),q.x,plungeOf(x,m),m/6.2831853) : vec4(ahead,chop,0.,0.);
    }`);
  // Rows: crest (height, place, place at rest, share) | age, height of the wave, strength, wave | sea ahead, chop, lean, drawn | as the
  // throw gave them: age, height, weight, slope | the landing: s where the tip meets the water, seconds since, m/s of the lip, metres it fell.
  const evened=inRows(5,`
    uniform highp sampler2D thrownColumns;
    ${sweptShader}
    ${lipForm}
    void main(){
      ivec2 at=ivec2(gl_FragCoord.xy);
      vec4 own=texelFetch(thrownColumns,ivec2(at.x,0),0), form=texelFetch(thrownColumns,ivec2(at.x,1),0);
      gl_FragColor=vec4(0.);
      if(own.z<-1.e3) return;
      float x=columnX(float(at.x),${lipColumns.toFixed(1)}), wide=.35*max(.6,form.y), S0=0., S1=0., S2=0., all=0.;
      vec4 a=vec4(0.), b=vec4(0.), c=vec4(0.), A=vec4(0.), B=vec4(0.), E=vec4(0.);
      for(int i=-20;i<=20;i++){
        int n=at.x+i;
        if(n<0 || n>${lipColumns-1}) continue;
        vec4 p=texelFetch(thrownColumns,ivec2(n,0),0), q=texelFetch(thrownColumns,ivec2(n,1),0), r=texelFetch(thrownColumns,ivec2(n,2),0);
        float dx=columnX(float(n),${lipColumns.toFixed(1)})-x, g=exp(-.5*dx*dx/(wide*wide));
        all+=g;
        if(p.z<-1.e3 || abs(q.w-form.w)>.5) continue;
        S0+=g; S1+=g*dx; S2+=g*dx*dx;
        a+=g*p; A+=g*dx*p; b+=g*q; B+=g*dx*q; c+=g*r; E+=g*dx*r;
      }
      // A straight line through the neighbours: the crest stays where it is at the end of its wave too.
      float det=S0*S2-S1*S1, flat_=step(det,1.e-4*S0*S0);
      vec2 w=mix(vec2(S2,-S1)/max(det,1.e-6),vec2(1./S0,0.),flat_);
      float slope=(S0*A.y-S1*a.y)/max(det,1.e-6)*(1.-flat_);
      a=w.x*a+w.y*A; b=w.x*b+w.y*B; c=w.x*c+w.y*E;
      float H=max(.1,b.y), t=b.x+.05*uneven1(x,.95*H,31.*form.w,columnX(float(at.x)+1.,${lipColumns.toFixed(1)})-x), weight=clamp(a.w,0.,1.), lean=sqrt(1.+min(slope*slope,2.));
      float age=min(t,2.5);
      // All of it ends before the wave's own last column does.
      float on=smoothstep(.6,.97,S0/all)*smoothstep(0.,.12,weight)*ease5(-2.2,-.9,t)*(1.-ease5(2.4,3.2,t));
      // What the wave still has to grow before it throws, and what it loses after the lip has left, is in the outline.
      float tall=a.x-c.x, D=max(.1,mix(tall/mix(.865,.998,smoothstep(-2.,.3,age)),max(tall,H),smoothstep(.2,1.,t)));
      gl_FragColor=at.y==0 ? vec4(c.x+D,a.y,a.z,on) : at.y==1 ? vec4(age,D,min(b.z,1.),form.w) : at.y==2 ? vec4(c.x,c.y,lean,1.) : at.y==3 ? vec4(t,H,weight,slope)
        : vec4(.8,(age-1.)*lipTimeOf(b.z)*sqrt(H/9.81),sqrt(9.81*D)*1.5,lipDropOf(b.z)*D);
    }`);
  // Where the sea draws the water that rests so many heights from the crest: heights ahead of the crest.
  const drawnTo=inRows(33,waves+`
    void main(){
      ivec2 at=ivec2(gl_FragCoord.xy);
      vec4 a=texelFetch(crestColumns,ivec2(at.x,0),0), b=texelFetch(crestColumns,ivec2(at.x,1),0), e=texelFetch(crestColumns,ivec2(at.x,2),0);
      float unit=b.y*e.z, lies=-5.+.5*float(at.y);
      if(e.w>0.){
        vec4 seen; float tall;
        vec3 p=unfolded(vec3(columnX(float(at.x),${lipColumns.toFixed(1)}),0.,-a.z+lies*unit),clock,vec2(0.),seen,tall);
        lies=(p.z-a.y)/max(.01,unit);
      }
      gl_FragColor=vec4(lies,0.,0.,0.);
    }`);
  const swept=inRows(2*sweptRows(fine),`
    uniform highp sampler2D drawnPlaces;
    uniform float face;
    ${sweptShader}
    // Place at rest of the water drawn u heights ahead of the crest, and how fast it changes with u. Smooth and always rising.
    vec2 restOf(int column,float u){
      float w[33]; int k=1;
      for(int r=0;r<33;r++){
        float lies=texelFetch(drawnPlaces,ivec2(column,r),0).r;
        w[r]=r>0 ? max(lies,w[r-1]+.03) : lies;
        if(r<31 && r>1 && w[r]<=u) k=r;
      }
      float h=w[k+1]-w[k], m=.5/h, before=.5/(w[k]-w[k-1]), after=.5/(w[k+2]-w[k+1]), t=clamp((u-w[k])/h,0.,1.);
      float m0=2.*m*before/(m+before)*h, m1=2.*m*after/(m+after)*h, r=1.-t;
      return vec2(-5.+.5*float(k)+.5*t*t*(3.-2.*t)+m0*t*r*r-m1*t*t*r,(3.*t*r+m0*r*(1.-3.*t)+m1*t*(3.*t-2.))/h);
    }
    vec4 spline(float t){ float u=1.-t; return vec4(u*u*u,3.*t*t*t-6.*t*t+4.,3.*u*u*u-6.*u*u+4.,t*t*t)/6.; }
    vec4 splineSlope(float t){ float u=1.-t; return .5*vec4(-u*u,3.*t*t-4.*t,4.*u-3.*u*u,t*t); }
    void main(){
      const float rows=${sweptRows(fine).toFixed(1)};
      int c=int(gl_FragCoord.x);
      float row=floor(gl_FragCoord.y), upper=step(rows,row);
      vec4 a=texelFetch(crestColumns,ivec2(c,0),0), b=texelFetch(crestColumns,ivec2(c,1),0), e=texelFetch(crestColumns,ivec2(c,2),0);
      gl_FragColor=vec4(0.);
      if(e.w<=0.) return;
      vec4 head=texelFetch(outlineNet,ivec2(0,0),0), more=texelFetch(outlineNet,ivec2(1,0),0);
      float s=sweptS(row-upper*rows,rows,more.z), u=more.x+(more.y-more.x)*s, i=min(head.x-4.,floor(u));
      vec4 along=spline(u-i), onward=splineSlope(u-i)*(more.y-more.x);
      float v=clamp(((b.x>=-.5 ? b.x : -.5-.5*log(1.+(-.5-b.x)/.5))-head.z)/head.w,0.,head.y-1.), k=min(head.y-2.,floor(v));
      vec4 old=spline(v-k);
      float j=0., lo=0., hi=1.;
      for(int l=0;l<int(more.w)-1;l++){
        float p=texelFetch(outlineNet,ivec2(2+l,0),0).r;
        if(l==0 || b.z>p){ j=float(l); lo=p; hi=texelFetch(outlineNet,ivec2(3+l,0),0).r; }
      }
      vec2 share=vec2(0.,clamp((b.z-lo)/(hi-lo),0.,1.)); share.x=1.-share.y;
      // The water of this row before the wave threw, and where the sea has it at rest.
      float at=63.*s, n=min(floor(at),62.), f=at-n, g=1.-f;
      vec2 left=texelFetch(outlineNet,ivec2(int(n),1),0).gb, right=texelFetch(outlineNet,ivec2(int(n)+1,1),0).gb;
      float stood=g*g*(1.+2.*f)*left.x+f*f*(3.-2.*f)*right.x+f*g*(g*left.y-f*right.y)/63.;
      float pace=63.*6.*f*g*(right.x-left.x)+g*(1.-3.*f)*left.y+f*(3.*f-2.)*right.y;
      vec2 rests=restOf(c,stood)*vec2(1.,pace)*b.y*e.z;
      vec4 q=vec4(0.), q1=vec4(0.);
      for(int l=0;l<2;l++) for(int y=0;y<4;y++) for(int x=0;x<4;x++){
        vec4 point=share[l]*old[y]*texelFetch(outlineNet,ivec2(int(i)+x,2+int((j+float(l))*(head.y+2.)+k)+y),0);
        q+=along[x]*point; q1+=onward[x]*point;
      }
      float x=columnX(float(c),${lipColumns.toFixed(1)}), dx=columnX(float(c)+1.,${lipColumns.toFixed(1)})-x;
      // Spaced by the face of the hour: the height here changes while the lip falls, and the bumps would slide along the edge.
      vec3 far=lipLobes(x,b.w,b.x,face,dx);
      // The underside goes along over a longer stretch: it is shorter there, and would come through the sheet.
      vec2 width=vec2(s<more.z ? .19 : .28,.09), apart=clamp((s-more.z)/width,-1.,1.), swing=.5+.5*cos(3.1415927*apart), turn=-1.5707963*sin(3.1415927*apart)/width, from=q.xy-vec2(.1,-.01);
      vec2 moved=vec2(far.x,-far.y);
      q1.xy=q1.xy*(1.+far.z*swing.y)+from*far.z*turn.y+moved*turn.x;
      q.xy+=from*far.z*swing.y+moved*swing.x;
      gl_FragColor=upper>.5 ? vec4(b.y*q1.y,b.y*q1.x*e.z,rests) : vec4(a.x+b.y*q.y,a.y+b.y*e.z*q.x,b.y*q.zw);
    }`);
  // Where the landed lip goes into the water, in the plane of each column. Rows:
  // 0 height and place of the contact ahead, angle between lip and floor there, over how many metres to each side the light runs across it
  // 1 s of that contact on the lip and on the floor, from 0 to 1 whether there is one, from 0 to 1 how far the tube behind it is shut: by
  //   age, and where the wave ends along the crest
  // 2 rows between which the curve lies inside the water: under the lip from its edge to x, on the floor from y to w, on the lip from z
  // 3 height and place where the tube ends inside, how high it stands open there in metres
  const met=inRows(4,`
    uniform highp sampler2D tracedPlaces;
    ${sweptShader}
    const int rows=${sweptRows(fine)}, edge=${Math.floor(sweptTip*sweptRows(fine))};
    vec2 placeAt(int c,int row){ return texelFetch(tracedPlaces,ivec2(c,row),0).xy; }
    // Both lead ahead, a piece of the curve from row r on by step and the floor from row f on, so each is walked once. Where the piece
    // first goes under the floor: height, place, its row, the floor's row. gap: how far it stood above before.
    bool meets(int c,int r,int step_,int last_,int f,float least,out vec4 at,out float gap){
      vec2 a=placeAt(c,f), b=placeAt(c,f+1), last=vec2(0.);
      float above=-1.;
      gap=0.;
      for(int i=0;i<2*rows;i++){
        vec2 p=placeAt(c,r);
        if(p.y>b.y && f<rows-2){ f++; a=b; b=placeAt(c,f+1); continue; }
        float over=p.y<a.y ? 1.e-3 : p.x-mix(a.x,b.x,clamp((p.y-a.y)/max(1.e-4,b.y-a.y),0.,1.));
        if(over<0. && above>=0. && gap>least){
          float t=above/(above-over);
          last=mix(last,p,t);
          at=vec4(last,float(r)-float(step_)*(1.-t),float(f)+clamp((last.y-a.y)/max(1.e-4,b.y-a.y),0.,1.));
          return true;
        }
        above=over; gap=max(gap,over); last=p; 
        if(r==last_) break;
        r+=step_;
      }
      return false;
    }
    void main(){
      int c=int(gl_FragCoord.x), row=int(gl_FragCoord.y), wall=edge+1;
      float R=float(rows), E=float(edge);
      gl_FragColor=row==0 ? vec4(0.,0.,0.,1.) : row==1 ? vec4(outlineTip(),.8,0.,0.) : row==2 ? vec4(E,R,E+1.,R) : vec4(0.);
      if(texelFetch(crestColumns,ivec2(c,2),0).w<=0.) return;
      vec4 form=texelFetch(crestColumns,ivec2(c,1),0), at, inside;
      float back=1.e4, gap, shut=smoothstep(2.1,2.35,form.x);
      if(row==1) gl_FragColor.w=shut;
      for(int r=edge+1;r<rows-1;r++){ float z=placeAt(c,r).y; if(z<back){ back=z; wall=r; } }
      if(!meets(c,0,1,edge,wall,-1.,at,gap)) return;
      float touch=smoothstep(0.,.06*form.y,distance(at.xy,placeAt(c,edge)));
      if(row==0){
        vec2 onLip=texelFetch(tracedPlaces,ivec2(c,int(at.z)+rows),0).xy, onFloor=texelFetch(tracedPlaces,ivec2(c,int(at.w)+rows),0).xy;
        gl_FragColor=vec4(at.xy,(atan(onFloor.x,onFloor.y)-atan(onLip.x,onLip.y))*touch,form.y*mix(.06,.18,smoothstep(1.,1.5,form.x)));
      } else if(row==1) gl_FragColor=vec4(sweptS(at.z,R,outlineTip()),sweptS(at.w,R,outlineTip()),touch,max(shut,touch*(1.-smoothstep(.7,.98,texelFetch(crestColumns,ivec2(c,0),0).w))));
      else {
        bool open=wall>edge+1 && meets(c,wall,-1,edge+1,wall,.01*form.y,inside,gap);
        if(!open) inside=vec4(placeAt(c,wall),float(wall),float(wall));
        gl_FragColor=row==2 ? vec4(inside.z,inside.w,at.z,at.w) : vec4(inside.xy,gap,touch);
      }
    }`);
  // The same surface, its slopes turned so that lip and water share one at the contact. What lies under the water ahead of the contact
  // goes up to .3 heights deeper, both sides of the lip alike: the sea may draw the trough there lower than the curve, and the lip's edge
  // would come out as a splinter. As the tube shuts, all that lies behind the contact draws together in it. Left as a flat fold it would
  // open again where the curve turns back into the sea.
  const joined=inRows(2*sweptRows(fine),`
    uniform highp sampler2D crestColumns, tracedPlaces, metPlaces;
    void main(){
      const int rows=${sweptRows(fine)}, edge=${Math.floor(sweptTip*sweptRows(fine))};
      ivec2 at=ivec2(gl_FragCoord.xy);
      vec4 q=texelFetch(tracedPlaces,at,0), sunk=texelFetch(metPlaces,ivec2(at.x,2),0), touch=texelFetch(metPlaces,ivec2(at.x,1),0);
      float D=texelFetch(crestColumns,ivec2(at.x,1),0).y, n=float(at.y<rows ? at.y : at.y-rows);
      vec2 contact=texelFetch(metPlaces,ivec2(at.x,0),0).xy;
      bool met=touch.z>0.;
      // Where the lip hangs just over the floor its edge stands for the contact.
      if(!met) contact=texelFetch(tracedPlaces,ivec2(at.x,edge),0).xy;
      bool hidden=met ? n>sunk.z && n<sunk.w : n>float(edge) && texelFetch(tracedPlaces,ivec2(at.x,int(n)),0).y<contact.y;
      if(at.y<rows){
        if(n>sunk.z && n<sunk.x) q.x-=.3*D*min(1.,.5*(sunk.x-n))*touch.z*smoothstep(0.,.25*D,q.y-contact.y);
        if(hidden) q.xy=mix(q.xy,contact,touch.w);
        gl_FragColor=q;
        return;
      }
      gl_FragColor=q;
      // Where the curve hardly moves on it has no direction of its own: there its neighbours' counts.
      if(hidden) q.xy=mix(q.xy,texelFetch(tracedPlaces,ivec2(at.x,rows+(met ? int(sunk.z) : edge)),0).xy,touch.w);
      float pace=length(q.xy);
      if(pace<.1*D) q.xy+=(1.-smoothstep(.05*D,.1*D,pace))*.5*(texelFetch(tracedPlaces,ivec2(at.x,max(rows,at.y-2)),0).xy+texelFetch(tracedPlaces,ivec2(at.x,min(2*rows-1,at.y+2)),0).xy);
      gl_FragColor=q;
      vec4 m=texelFetch(metPlaces,ivec2(at.x,0),0);
      float far=distance(texelFetch(tracedPlaces,at-ivec2(0,rows),0).xy,m.xy)/m.w;
      if(m.z==0. || far>=1.) return;
      float side=at.y-rows<=edge ? .5 : -.5*smoothstep(0.,.3,q.y/max(1.e-4,length(q.xy))), by=side*m.z*(1.-far*far)*(1.-far*far);
      gl_FragColor.xy=vec2(q.y*sin(by)+q.x*cos(by),q.y*cos(by)-q.x*sin(by));
    }`);
  // What lip and wall do to the light of each place, in the plane of its column: share of the sky they hide, the angle over the
  // horizon ahead where they begin, metres of water under it to the other side of the sheet (9: none).
  const shaded=inRows(sweptRows(fine),`
    uniform highp sampler2D crestColumns, tracedPlaces, sweptPlaces, metPlaces;
    float across(vec2 a,vec2 b){ return a.x*b.y-a.y*b.x; }
    float seenOf(float lo,float hi,float f){ return max(0.,sin(hi-f)-sin(lo-f)); }
    void main(){
      const int rows=${sweptRows(fine)}, edge=${Math.floor(sweptTip*sweptRows(fine))}, parts=48;
      ivec2 at=ivec2(gl_FragCoord.xy);
      gl_FragColor=vec4(0.,3.1415927,9.,0.);
      if(texelFetch(crestColumns,ivec2(at.x,2),0).w<=0.) return;
      vec2 old=texelFetch(crestColumns,ivec2(at.x,1),0).xy;
      float D=old.y, top=3.1415927, thick=9., next=9., into=0., leaves=0., enters=0.;
      vec2 P=texelFetch(tracedPlaces,at,0).yx, T=normalize(texelFetch(sweptPlaces,at+ivec2(0,rows),0).yx+vec2(1.e-5,0.)), N=vec2(-T.y,T.x), last=vec2(0.);
      vec4 sunk=texelFetch(metPlaces,ivec2(at.x,2),0), end=texelFetch(metPlaces,ivec2(at.x,3),0);
      for(int i=0;i<parts;i++){
        int row=i*(rows-1)/(parts-1);
        vec2 q=texelFetch(tracedPlaces,ivec2(at.x,row),0).yx, a=last-P, b=q-P, e=q-last;
        last=q;
        float n=float(row);
        bool within=row<=edge ? n>sunk.z : n<sunk.x || (n>sunk.y && n<sunk.w);
        // Seaward and lower it lies under the horizon behind, beyond 180 degrees, and hides nothing.
        if(row<at.y && dot(b,N)>.004*D && (b.x>0. || b.y>0.)) top=min(top,max(0.,atan(b.y,b.x)));
        float den=across(-N,e), t=across(a,e)/(abs(den)<1.e-5 ? 1.e-5 : den), k=across(a,-N)/(abs(den)<1.e-5 ? 1.e-5 : den);
        if(i>0 && (abs(row-at.y)>4 || (row>edge)!=(at.y>edge)) && k>=0. && k<=1. && t>.002*D){
          float there=n-(1.-k)*float(row-(i-1)*(rows-1)/(parts-1));
          if(t<thick){ next=thick; enters=leaves; thick=t; leaves=there; into=within ? 1. : 0.; } else if(t<next){ next=t; enters=there; }
        }
      }
      // Light passes the landed curtain as long as there is air behind it. Towards the end of the tube, and where it is hardly open,
      // the water gets solid by degrees.
      vec2 tip=texelFetch(tracedPlaces,ivec2(at.x,edge),0).xy;
      float deep=distance(texelFetch(metPlaces,ivec2(at.x,0),0).xy,tip);
      float solid=end.w*smoothstep(0.,.5*D,deep)*max(max(into,1.-smoothstep(0.,.5*D,distance(P-thick*N,end.yx))),1.-smoothstep(.03*D,.15*D,end.z));
      // So it does towards the back of the tube, where ever less air follows before the next water. Behind it there is none at all. The back
      // is where the wall between the two is short, however small the tube. Once the lip has landed it is away from the lip's edge.
      float back=mix(1.-smoothstep(.12,.3,abs(enters-leaves)/float(rows)),smoothstep(.2*D,.6*D,distance(P,tip.yx)),smoothstep(.9,1.05,old.x));
      float close=(1.-smoothstep(0.,.5*D,next-thick))*back;
      // And where the wave gives way to the sea beside it, its lip folds open.
      thick=min(9.,thick+D*max(max(3.*solid*solid,.4*close),1.-texelFetch(crestColumns,ivec2(at.x,0),0).w));
      float f=atan(N.y,N.x), lo=max(0.,f-1.5707963), hi=max(lo,min(3.1415927,f+1.5707963));
      // Last: how far the water over this place stands out of its plane. 0 on a face that hides nothing, so that nothing starts at once.
      float shut=texelFetch(metPlaces,ivec2(at.x,1),0).w;
      gl_FragColor=vec4((1.-shut)*(1.-seenOf(lo,min(hi,top),f)/max(.05,seenOf(lo,hi,f))),min(hi,top),mix(thick,9.,shut),(1.-shut)*max(0.,hi-top));
    }`);
  const flat=new T.Camera();
  const [raw,waits,whole,line]=[6,3,3,3].map(rows=>new T.WebGLRenderTarget(throwCells,rows,{type:T.HalfFloatType,depthBuffer:false}));
  const spread=new T.Mesh(quad.geometry,new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:quad.material.vertexShader,
    fragmentShader:waves+`
    // What the bed gives at x for a wave that breaks so many metres inside the bank. Twin: bedAt().
    float bedOf(float x,float into){
      float v=clamp((into-(${bedSteps[0].toFixed(1)}))/${bedSteps[1].toFixed(1)},0.,11.), sum=0.;
      for(int i=0;i<3;i++) sum+=dot(texelFetch(plunges,ivec2(int(clamp(x+${(bedColumns/2).toFixed(1)},0.,${(bedColumns-1).toFixed(1)})),3+i),0),max(vec4(0.),1.-abs(vec4(0.,1.,2.,3.)+4.*float(i)-v)));
      return ${bedRange[0].toFixed(2)}+${bedRange[1].toFixed(2)}*sum;
    }
    void main(){
      float x=${throwHalf.toFixed(1)}*(2.*floor(gl_FragCoord.x)/${(throwCells-1).toFixed(1)}-1.), row=floor(gl_FragCoord.y), order=mod(row,3.);
      // A wave gets its row long before it breaks: a column must know by then that its neighbours are late.
      float phase=phaseAt(x,lipBank(x),clock), m=phase+6.5-mod(phase+6.5-6.2831853*order,18.8495559);
      float run=1.e4, own=1.e4;
      // A column throws at most peelSlope m later per metre of crest than its neighbours. Twin: throwAt().
      for(int i=-${peelAsides};i<=${peelAsides};i++){
        float aside=float(i), there=x+.4*aside+.6*sign(aside)*max(0.,abs(aside)-30.);
        float apart=clamp(5.*face,8.,20.);
        float first=-7.+${peelSlope.toFixed(2)}*apart*(1.-smoothstep(-1.4,1.2,crestShapeAt(there,m,crestFade(there))))*(1.-crestFade(there));
        float from=max(first,throwAlone(there,m)), r=from+${peelSlope.toFixed(2)}*abs(there-x);
        if(r<run){ run=r; own=from; }
      }
      float group=crestGroup(x,m), shift=outerShift(x,group), lead=bankAt(x)+shift-29.;
      own=min(own,run);
      vec4 formed=sampleProfile(x,max(2.,clamp(own,-7.,${lipRun.toFixed(1)})),group,shift);
      float tall=group*max(formed.x,1.)*crestRise(x,m,0.);
      // Height, hour, luck and the bed where this wave breaks here decide whether it throws, and how far. Twins: landsAt(), throwsWith(), strengthOf().
      float H=max(.2,face*tall*min(formed.x,1.)), more=${(throwLaw.spread*lipChance.start).toFixed(4)}+${(throwLaw.spread*lipChance.steep).toFixed(4)}*log(H)+${pushRange[0].toFixed(2)}+${pushRange[1].toFixed(2)}*waveRow(m,0).g+bedOf(x,run-shift);
      float P=mix(${lipEdge[0].toFixed(2)}*clamp(1.+more/${(throwLaw.limit-.33).toFixed(2)},0.,1.),${lipEdge[1].toFixed(2)}+${(1-lipEdge[1]).toFixed(2)}*min(1.,more/${(1.2-throwLaw.limit).toFixed(2)}),step(0.,more));
      float lip=step(10.*max(0.,${throwLaw.least.toFixed(2)}-H),more)*step(own,${lipRun.toFixed(1)})*step(abs(x),${(lipHalf-5).toFixed(1)});
      // g: 1 a lip, 0 crumbles, -1 does not break here. a: the wave, and its strength behind the point.
      if(sampleProfile(x,max(2.,own+3.*H),group,shift).y<${lipBreaks.toFixed(3)}) lip=-1.;
      // r: metres past the line 29 m out. Rows 3 to 5: how far outside it this wave has its bank, and the bend of the crest.
      gl_FragColor=row>2.5 ? vec4(lead,bendOf(x),0.,0.) : vec4(clamp(run,-7.,${lipCarry.toFixed(1)})-lead,lip,tall,mod(floor(m/6.2831853+.5),4.)+.9*P);
    }`}));
  spread.frustumCulled=false;
  // Who throws far ahead of a neighbour waits for it. Twin: waitedThrow().
  uniforms.throwsAlone={value:raw.texture};
  const wait=new T.Mesh(quad.geometry,new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:quad.material.vertexShader,
    fragmentShader:`uniform sampler2D throwsAlone;
    uniform vec3 incidence;
    void main(){
      ivec2 cell=ivec2(gl_FragCoord.xy);
      vec4 here=texelFetch(throwsAlone,cell,0);
      float bend=texelFetch(throwsAlone,cell+ivec2(0,3),0).y, slant=incidence.x/max(.1,incidence.y), when=here.x;
      if(here.y>-.5) for(int i=-${waitCells};i<=${waitCells};i++){
        ivec2 at=ivec2(clamp(cell.x+i,0,${throwCells-1}),cell.y);
        vec4 there=texelFetch(throwsAlone,at,0);
        if(there.y<-.5 || abs(floor(there.w)-floor(here.w))>.5) continue;
        float far=${(2*throwHalf/(throwCells-1)).toFixed(6)}*float(at.x-cell.x);
        when=max(when,there.x+texelFetch(throwsAlone,at+ivec2(0,3),0).y-bend-slant*far-${waitSlope.toFixed(2)}*abs(far));
      }
      gl_FragColor=vec4(when,here.yzw);
    }`}));
  wait.frustumCulled=false;
  // Each column decided for itself, here whole stretches of crest do. Twin: wholeThrow().
  uniforms.throwsEach={value:waits.texture};
  const stretch=new T.Mesh(quad.geometry,new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:quad.material.vertexShader,
    fragmentShader:`uniform sampler2D throwsEach;
    uniform float face;
    const float later=${(peelSlope*2*throwHalf/(throwCells-1)).toFixed(6)}, carry=${lipCarry.toFixed(1)};
    vec4 each(ivec2 cell,int i){ return texelFetch(throwsEach,ivec2(clamp(cell.x+i,0,${throwCells-1}),cell.y),0); }
    bool same(vec4 a,vec4 b){ return abs(floor(a.w)-floor(b.w))<.5; }
    // Cells of lip to one side, over short gaps, and the first of them. Beyond the end of this wave it goes on as here.
    vec2 reached(ivec2 cell,int way,float least){
      vec4 here=each(cell,0);
      float last=0., first=0.;
      for(int i=1;i<=54;i++){
        if(float(i)-last>least || last>=2.*least) break;
        vec4 there=each(cell,way*i);
        if((same(here,there) ? there.y : here.y)>.5){ last=float(i); if(first<.5) first=last; }
      }
      return vec2(last,first);
    }
    // When the breaking water to one side, so many cells away or more, gets here as a shoulder, if that is before most.
    float followed(ivec2 cell,int way,int away,float most){
      vec4 here=each(cell,0);
      float least=clamp(floor(${(throwLong*(throwCells-1)/(2*throwHalf)).toFixed(6)}*face+.5),1.,18.);
      int at=0;
      for(int i=away;i<=${Math.ceil((lipCarry-throwOuter)/(peelSlope*2*throwHalf/(throwCells-1)))};i++){
        if(later*float(i)+${throwOuter.toFixed(1)}>=most) break;
        vec4 there=each(cell,way*i);
        if(there.y>-.5 && same(here,there)){ at=i; break; }
      }
      if(at==0) return most;
      ivec2 first=ivec2(clamp(cell.x+way*at,0,${throwCells-1}),cell.y);
      float whole=each(first,0).y>.5 ? reached(first,way,least).x+1. : 0., far=float(at)+(whole<least ? 0. : min(least,floor(.5*whole)));
      return min(most,each(cell,way*int(far)).x+later*far);
    }
    void main(){
      ivec2 cell=ivec2(gl_FragCoord.xy);
      vec4 here=each(cell,0);
      float least=clamp(floor(${(throwLong*(throwCells-1)/(2*throwHalf)).toFixed(6)}*face+.5),1.,18.), P=fract(here.w)/.9, run=here.x, lip=0.;
      vec2 a=reached(cell,-1,least), b=reached(cell,1,least);
      if((here.y>.5 || (a.y>.5 && b.y>.5 && a.y+b.y-1.<least)) && a.x+b.x+1.>=least){
        float far=min(least,floor(.5*(a.x+b.x+1.))), inside=0.;
        if(a.x<far && each(cell,-int(a.x)-1).y<-.5) inside=far-a.x;
        else if(b.x<far && each(cell,int(b.x)+1).y<-.5) inside=b.x-far;
        lip=1.;
        run=min(carry,each(cell,int(inside)).x+later*abs(inside));
        if(inside>0.) run=followed(cell,-1,int(a.x)+1,run);
        if(inside<0.) run=followed(cell,1,int(b.x)+1,run);
        P=${lipEdge[1].toFixed(2)}+max(0.,P-${lipEdge[1].toFixed(2)})*smoothstep(0.,least,min(a.x,b.x)+.5);
      }else{
        if(here.y<-.5) run=followed(cell,1,1,followed(cell,-1,1,carry));
        P=min(P,${lipEdge[0].toFixed(2)});
      }
      gl_FragColor=vec4(run,lip,here.z,floor(here.w)+.9*P);
    }`}));
  stretch.frustumCulled=false;
  // Water hangs together over about half a wave height of crest: no gate above may make a step. Only within one wave. Twin: throwOf().
  uniforms.throwsRaw={value:whole.texture};
  const even=new T.Mesh(quad.geometry,new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:quad.material.vertexShader,
    fragmentShader:`uniform sampler2D throwsRaw, throwsAlone;
    uniform float face;
    void main(){
      ivec2 cell=ivec2(gl_FragCoord.xy);
      vec4 here=texelFetch(throwsRaw,cell,0), sum=vec4(0.);
      float all=0.;
      float width=clamp(${throwEven.toFixed(2)}*face*here.z,.4,2.)*${((throwCells-1)/(2*throwHalf)).toFixed(6)};
      for(int i=-12;i<=12;i++){
        vec4 there=texelFetch(throwsRaw,ivec2(clamp(cell.x+i,0,${throwCells-1}),cell.y),0);
        float near=exp(-.5*float(i*i)/(width*width))*step(abs(floor(there.w)-floor(here.w)),.5);
        sum+=vec4(there.xyz,fract(there.w)/.9)*near;
        all+=near;
      }
      sum/=all;
      // Where a lip begins it crosses the strengths of lipEdge slowly: the nose grows out of the crest. Twin: strengthAt().
      float much=smoothstep(0.,1.,sum.y), low=mix(min(sum.w,${lipEdge[0].toFixed(2)}),${lipEdge[0].toFixed(2)},smoothstep(0.,.01,sum.y));
      gl_FragColor=vec4(sum.x+texelFetch(throwsAlone,cell+ivec2(0,3),0).x,sum.yz,low+${(lipEdge[1]-lipEdge[0]).toFixed(2)}*smoothstep(0.,.8,much)+max(0.,sum.w-${lipEdge[1].toFixed(2)})*smoothstep(.7,1.,much));
    }`}));
  even.frustumCulled=false;
  // Foam memory. r: fresh, g and b: lace with a short and a long life, a: seconds since the water broke.
  const remembered=[0,1].map(()=>new T.WebGLRenderTarget(memoryCells[0],memoryCells[1],{type:T.HalfFloatType,depthBuffer:false}));
  remembered.forEach(t=>t.texture.magFilter=t.texture.minFilter=T.LinearFilter);
  Object.assign(uniforms,{foamMemory:{value:null},memoryBefore:{value:null},memoryStep:{value:new T.Vector4()},memoryRule:{value:new T.Vector4()}});
  const recall=new T.Mesh(quad.geometry,new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:quad.material.vertexShader,
    fragmentShader:waves+`
    uniform sampler2D memoryBefore;
    // Step s, lace life s, drift m/s, gain. Rule: life factors of g and b, ripening time s, share that ripens.
    uniform vec4 memoryStep, memoryRule;
    uniform float alongshore;
    float ripened(float life,float age){
      return memoryRule.w*life/max(.1,life-memoryRule.z)*(exp(-age/life)-exp(-age/memoryRule.z));
    }
    void main(){
      vec2 uv=gl_FragCoord.xy/vec2(${memoryCells[0].toFixed(1)},${memoryCells[1].toFixed(1)});
      float x=${memoryRange[0].toFixed(1)}+uv.x*${(memoryRange[1]-memoryRange[0]).toFixed(1)}, d=${memoryRange[3].toFixed(1)}-uv.y*${(memoryRange[3]-memoryRange[2]).toFixed(1)};
      float dt=memoryStep.x;
      vec4 was=texture2D(memoryBefore,uv-vec2(alongshore/${(memoryRange[1]-memoryRange[0]).toFixed(1)},memoryStep.z/${(memoryRange[3]-memoryRange[2]).toFixed(1)})*dt);
      float lo=memoryStep.y*memoryRule.x*mix(1.5,2.5,smoothstep(.05,.35,was.g)), hi=memoryStep.y*memoryRule.y*mix(1.5,2.5,smoothstep(.05,.35,was.b));
      vec4 now=vec4(was.r*exp(-dt/memoryRule.z),min(1.,was.g*exp(-dt/lo)+was.r*ripened(lo,dt)),min(1.,was.b*exp(-dt/hi)+was.r*ripened(hi,dt)),min(60.,was.a+dt));
      float phase=phaseAt(x,d,clock), n=floor(phase/6.2831853);
      if(dt>0. && n>floor((phase-omega*dt)/6.2831853)){
        float age=(phase-6.2831853*n)/omega, H;
        vec4 c;
        unfolded(vec3(x,0.,-d),clock-age,vec2(0.),c,H);
        float broke=smoothstep(.17,.80,c.w*max(c.y,.84*c.z))*smoothstep(.1,.65,face), fresh=min(1.,memoryStep.w*broke);
        now.r=max(now.r,fresh*exp(-age/memoryRule.z));
        now.g=min(1.,now.g+fresh*ripened(lo,age));
        now.b=min(1.,now.b+fresh*ripened(hi,age));
        if(broke>.35) now.a=age;
      }
      gl_FragColor=now;
    }`}));
  recall.frustumCulled=false;
  let held=0, kept=null, lined=Infinity;
  const memory={cells:memoryCells,range:memoryRange,texture:()=>remembered[held].texture,
    bend:x=>bendAt(uniforms.bay.value,uniforms.halfWidth.value,x),
    step(dt,{life,drift,gain,rule}) {
      uniforms.memoryBefore.value=kept===null ? null : remembered[held].texture;
      uniforms.memoryStep.value.set(dt,life,drift,gain);
      uniforms.memoryRule.value.set(...rule);
      const next=kept===null ? held : 1-held;
      renderer.setRenderTarget(remembered[next]);
      renderer.render(recall,flat);
      renderer.setRenderTarget(null);
      held=next;
      kept=uniforms.clock.value;
      uniforms.foamMemory.value=remembered[held].texture;
    },
    start(span,how) {
      const now=uniforms.clock.value, period=2*Math.PI/uniforms.omega.value, steps=Math.min(40,Math.ceil(span/period));
      kept=null;
      for (let i=steps-1;i>=0;i--) { uniforms.clock.value=now-i*period; memory.step(period,how); }
      uniforms.clock.value=now;
    },
    since:()=>kept===null ? null : uniforms.clock.value-kept};
  return {throws:line.texture,frame,cells,columns:lipColumns,rows:lipRows,lipHalf,lipWarp,lipThrow,waves:waves_,lip,memory,columnsThrown:thrown[1].texture,drawnPlaces:drawnTo[1].texture,crestColumns:evened[1].texture,tracedPlaces:swept[1].texture,metPlaces:met[1].texture,sweptPlaces:joined[1].texture,sweptLight:shaded[1].texture,sweptEdge:Math.floor(sweptTip*sweptRows(fine)),parts:[[spread,raw],[stretch,whole],[even,line],[surface,waves_],[quad,lip],thrown,evened,drawnTo,swept,met,joined,shaded,[recall,remembered[0]]],draw(throwing) {
    // Where a wave throws stays the same as it runs in. Ten times a second is soon enough for the next one.
    if (Math.abs(uniforms.clock.value-lined)>=.1) {
      lined=uniforms.clock.value;
      renderer.setRenderTarget(raw);
      renderer.render(spread,flat);
      renderer.setRenderTarget(waits);
      renderer.render(wait,flat);
      renderer.setRenderTarget(whole);
      renderer.render(stretch,flat);
      renderer.setRenderTarget(line);
      renderer.render(even,flat);
    }
    renderer.setRenderTarget(waves_);
    renderer.setClearColor(0,0);
    renderer.render(surface,top);
    if (throwing) {
      renderer.setRenderTarget(lip);
      renderer.render(quad,flat);
      for (const [mesh,into] of [thrown,evened,drawnTo,swept,met,joined,shaded]) { renderer.setRenderTarget(into); renderer.render(mesh,flat); }
    }
    renderer.setRenderTarget(null);
  }};
}

// Grid of the breaking wave, in the columns of the sea's grid it belongs to: see the attributes of the sea's vertex stage. With other
// columns than the sea's there would be slits between the two wherever a break ends.
function breaker(T,wide,outline,fine) {
  const columns=wide+1, rows=sweptRows(fine), edge=Math.floor(sweptTip*rows), corners=new Float32Array(3*columns*rows), spacing=new Float32Array(2*columns*rows), index=[];
  for (let r=0;r<rows;r++) {
    const tip=outline?.tip ?? .4, s=r<=edge ? tip*sweptAt(r/edge,sweptClose[0]) : 1-(1-tip)*sweptAt((rows-1-r)/(rows-2-edge),sweptClose[1]), at=outline?.rest ?? (x=>5*x-2), u=at(s), rate=.002/(at(Math.min(1,s+.001))-at(Math.max(0,s-.001)))*(s<.001 || s>.999 ? .5 : 1);
    for (let c=0;c<columns;c++) {
      corners.set([2*c/wide-1,1+r,u],3*(r*columns+c));
      spacing.set([2/wide,rate],2*(r*columns+c));
    }
  }
  // The rows beside the lip's edge come last, the underside first.
  const beside=Math.ceil(edge/4), late=r=>r>edge && r<=edge+beside ? 1 : r<edge && r>=edge-beside ? 2 : 0;
  for (const r of Array.from({length:rows-1},(_,r)=>r).filter(r=>r!==edge).sort((a,b)=>late(a)-late(b) || a-b))
    for (let a=r*columns;a<(r+1)*columns-1;a++) index.push(a,a+columns,a+1,a+1,a+columns,a+columns+1);
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.BufferAttribute(corners,3));
  shape.setAttribute('spacing',new T.BufferAttribute(spacing,2));
  shape.setIndex(new T.BufferAttribute(new Uint32Array(index),1));
  // body and rim: all but those rows, and only those. They share its numbers.
  const split=index.length-12*beside*wide;
  [shape.body,shape.rim]=[[0,split],[split,index.length-split]].map(range=>{
    const part=new T.BufferGeometry();
    for (const name of ['position','spacing']) part.setAttribute(name,shape.attributes[name]);
    part.setIndex(shape.index);
    part.setDrawRange(...range);
    return part;
  });
  return shape;
}

// Columns: knots of the table of their places, and the share at each end that runs out to the horizon, in metres.
const laneKnots=64, laneSkirt=.08, seaHorizon=34000;
const laneShader=`
// Where the columns stand in metres, as seaLanes() lays them out for the camera: place and slope at ${laneKnots+1} knots, a cubic between.
uniform vec4 lanes[${laneKnots/2+1}];
vec3 laneAt(float u){
  float s=clamp(.5+.5*u,0.,1.)*${laneKnots.toFixed(1)}, i=min(${(laneKnots-1).toFixed(1)},floor(s)), f=s-i, g=1.-f;
  int k=int(i)/2;
  vec4 l=lanes[k];
  vec2 a=l.xy, b=l.zw;
  if(mod(i,2.)>.5){ a=l.zw; b=lanes[k+1].xy; }
  float out_=max(0.,1.-(1.-abs(u))/${laneSkirt.toFixed(2)});
  // Place, metres per unit of u, the same without the skirt out to the horizon.
  float rate=${(laneKnots/2).toFixed(1)}*(6.*f*g*(b.x-a.x)+g*(1.-3.*f)*a.y-f*(2.-3.*f)*b.y);
  return vec3(g*g*(1.+2.*f)*a.x+f*f*(1.+2.*g)*b.x+f*g*(g*a.y-f*b.y)+sign(u)*${seaHorizon.toFixed(1)}*out_*out_*out_,rate+${(3*seaHorizon/laneSkirt).toFixed(1)}*out_*out_,rate);
}
`;
// Reads the pictures of the breaking wave at any place along the crest: a cubic over four columns that are drawn and belong to one wave.
const acrossShader=`
int firstAcross=0;
vec4 weightAcross=vec4(0.), slopeAcross=vec4(0.);
// Below 0 where no breaking wave is drawn.
float acrossAt(float x){
  int count=textureSize(crestColumns,0).x;
  float c=columnOf(x,float(count)), v=2.*c/float(count-1)-1.;
  firstAcross=clamp(int(floor(c))-1,0,count-4);
  float f=clamp(c-float(firstAcross+1),0.,1.), g=1.-f;
  int near=clamp(int(floor(c+.5)),0,count-1);
  if(abs(x)>=${lipHalf.toFixed(1)} || texelFetch(crestColumns,ivec2(near,2),0).w<=0.) return -1.;
  float wave=texelFetch(crestColumns,ivec2(near,1),0).w;
  vec4 counts;
  for(int k=0;k<4;k++) counts[k]=step(1.e-6,texelFetch(crestColumns,ivec2(firstAcross+k,2),0).w)*step(abs(texelFetch(crestColumns,ivec2(firstAcross+k,1),0).w-wave),.5);
  weightAcross=counts*vec4(g*g*g,4.-3.*f*f*(2.-f),4.-3.*g*g*(2.-g),f*f*f)/6.;
  slopeAcross=counts*vec4(-g*g,f*(3.*f-4.),g*(4.-3.*g),f*f)*${((1)/(2*lipHalf)).toFixed(8)}*float(count-1)/(1.+3.*v*v);
  float sum=dot(weightAcross,vec4(1.));
  weightAcross/=sum;
  slopeAcross=slopeAcross/sum-weightAcross*dot(slopeAcross,vec4(1.))/sum;
  return 1.;
}
${[['crestAcross','crestColumns'],['placeAcross','sweptPlaces'],['lightAcross','sweptLight']].map(([name,map])=>`vec4 ${name}(int row,vec4 by){
  return by.x*texelFetch(${map},ivec2(firstAcross,row),0)+by.y*texelFetch(${map},ivec2(firstAcross+1,row),0)+by.z*texelFetch(${map},ivec2(firstAcross+2,row),0)+by.w*texelFetch(${map},ivec2(firstAcross+3,row),0);
}`).join('\n')}`;
// Whether the breaking wave is drawn in the column at x.
const breaksShader=`
bool breaksAt(float x){ return face>1. && lipAny>0. && acrossAt(x)>=0. && crestAcross(0,weightAcross).w>1.e-4; }`;
const roughShader=`
uniform sampler2DArray seaSlope;
varying float rough;
void findRough(){
  rough=1.e-6;
  for(int i=0;i<4;i++) rough+=textureLod(seaSlope,vec3(.5,.5,float(i)),12.).z;
}`;
const surfRows={near:6,wide:40.32};
// Rows gather on a wave from up to so many metres away, around a place ahead of its crest (in faces).
const rowReach=20, rowMiddle=.3;
// Uneven crest top, only drawn: boards follow the smooth surface. x: height, y: its slope along x.
const ragShader=`
vec2 crestRag(float x,float m){
  float a=1.7*x+6.2831853*waveSeed(m,5.), b=3.9*x+6.2831853*waveSeed(m,6.)+.8*clock, c=.83*x+6.2831853*waveSeed(m,7.);
  return vec2(.55*sin(a)+.30*sin(b)+.25*sin(c),.935*cos(a)+1.17*cos(b)+.21*cos(c));
}`;
// Limits troughs and crests by the water depth, or troughs over shallow ledges leave holes in the sea.
const bedShader=`
uniform sampler2D bathymetry;
uniform vec4 bedFrame;
uniform float lateral, tide;
float eased(float x,float limit){
  float h=max(.01,.5*limit);
  return x<h ? x : h+h*(1.-exp((h-x)/h));
}
float overBed(vec3 p){
  vec2 cell=.5+mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(p.xz+vec2(lateral,bedFrame.z))*bedFrame.w;
  float surveyed=1.-smoothstep(.44,.49,max(abs(cell.x-.5),abs(cell.y-.5)));
  if(surveyed<=0.) return p.y;
  // Depth of still water. bathymetry.r: bed level from -18 m, 0.1 m per step of the byte.
  float still=max(0.,tide+18.-25.5*texture2D(bathymetry,cell).r);
  return mix(p.y,p.y<0. ? -eased(-p.y,.70*still) : eased(p.y,1.1*still+.3),surveyed);
}`;
const surface = waves + ragShader + roughShader + bedShader + laneShader + `
uniform highp sampler2D sweptLight;` + acrossShader + breaksShader + `
// position.x: column, from -1 to 1. position.z: in the sea the row at rest, in metres, in the breaking wave its place at rest in heights
// ahead of the crest. position.y: 0 in the sea, in the breaking wave 1 and its row. spacing: step of a column in the measure of
// position.x, and in the sea the step of a row in metres, in the breaking wave how fast s runs over position.z.
attribute vec2 spacing;
// Metres from the steep part of a wave at which its rows lie 1.4 times as far apart as in its middle.
uniform float gather, rowPitch;
uniform vec2 rowGrowth;
// x: above 0 the sea steps aside for the breaking wave, in the breaking wave -4 less its age, -2.5 or later. y: how far this place follows it. z: label along its curve in metres.
varying vec3 follows;
varying vec3 rest;
varying vec3 world;
varying vec3 swellNormal;
varying vec4 crest;
varying float sourceFoam,impactFoam,frontAge,section;
varying vec4 spilled;
// In the breaking wave: share of the sky it hides, share of the mirror it fills, metres of water under this place, metres along
// the curve to the lip's edge (below 0: on the underside).
varying vec4 tube;
// Phase the shelf adds beyond 65 m. Must follow the same path as unfolded().
float shelfPhase(float x,float d,float bow){
  if(d<=65.) return 0.;
  float r=d-65., f=min(1.,r/straighten), u=(r+bow*f*f*(3.-2.*f))/50.;
  int j=int(min(15.,u));
  float a0=shelf[j].x, b0=shelf[j+1].x, delta=b0-a0, t=min(1.,u-float(j));
  float m=j==0 ? 50.*k : .5*(b0-shelf[j-1].x), n=j==15 ? delta : .5*(shelf[j+2].x-a0);
  float path=mix(a0,b0,t*t*(3.-2.*t))+t*(1.-t)*((1.-t)*m-t*n)+max(0.,u-16.)*delta;
  float tilt=bankSlope*x, q=clamp((path-shelf[0].x)/(k*length(vec2(48.,3.*tilt))),0.,1.);
  return incidence.y*(path-k*tilt*q*q*(3.-2.*q)-r*k);
}
// The column stands where laneAt() puts it. The rows gather on the face of the nearest crest, closest in its middle and ever
// wider to both sides, and the wave runs through them: no row jumps, and neighbour columns agree. cell: steps of the grid, metres.
vec3 onCrest(out vec2 cell){
  vec3 lane=laneAt(incidence.x>0. ? -position.x : position.x);
  vec3 p=vec3(lane.x,position.yz);
  cell=vec2(lane.y*spacing.x,spacing.y);
  float rate=k*incidence.y, d=-p.z, c=d;
  if(incidence.y<.3 || d<-20. || d>240.) return p;
  float bow=halfWidth>0. ? contour(p.x) : 0.;
  float m=6.2831853*floor((phaseAt(p.x,d,clock)+shelfPhase(p.x,d,bow))/6.2831853+.5);
  for(int i=0;i<4;i++) c-=(phaseAt(p.x,c,clock)+shelfPhase(p.x,c,bow)-m)/rate;
  float reach=min(${rowReach.toFixed(1)},2.6/rate), middle=c-${rowMiddle.toFixed(2)}*face, q=d-middle;
  if(abs(q)>=reach) return p;
  float held=smoothstep(0.,12.,c)*(1.-smoothstep(170.,210.,c)), w=min(gather,.5*reach), a=reach/w;
  a=log(a+sqrt(a*a+1.))/reach;
  float e=exp(a*q);
  p.z=-mix(d,middle+.5*w*(e-1./e),held);
  cell.y*=mix(1.,.5*w*a*(e+1./e),held);
  return p;
}
// Step between the sea's rows that onCrest() lays at the place d, beside a crest at rest at c: even through the break, growing evenly to
// both sides of it. Short waves fade by it, so with a step of its own the breaking wave would be steeper than the sea beside it.
float rowStep(float d,float c){
  float reach=min(${rowReach.toFixed(1)},2.6/(k*incidence.y)), w=min(gather,.5*reach), a=reach/w, q=abs(d-c+${rowMiddle.toFixed(2)}*face);
  a=log(a+sqrt(a*a+1.))/reach;
  float held=q<reach ? smoothstep(0.,12.,c)*(1.-smoothstep(170.,210.,c)) : 0.;
  return (rowPitch+rowGrowth.x*max(0.,${surfRows.near.toFixed(1)}-d)+rowGrowth.y*max(0.,d-${(surfRows.near+surfRows.wide).toFixed(2)}))*mix(1.,a*sqrt(w*w+q*q),held);
}
void main() {
  findRough();
  bool own=position.y>.5;
  int row=int(position.y)-1, here=textureSize(sweptPlaces,0).y/2;
  float stride, u=0., on=0.;
  vec2 grid;
  // In the breaking wave: crest, place and place at rest in this column, and how they change along the crest.
  vec4 crestHere=vec4(0.), crestSlope=vec4(0.), placeHere=vec4(0.), placeSlope=vec4(0.), restHere=vec4(0.), restSlope=vec4(0.);
  Swept wave;
  vec3 base;
  follows=vec3(-8.,0.,0.);
  if(own){
    // Columns without a throw are not drawn: their corners lie in one point each, and are so steep in follows.x that nothing shows of
    // what hangs beside them. The first of them stands where the wave ends and lies in the sea there: seen along the crest the columns
    // are metres apart, the last one with a throw can hang in the air, and one would look in below it. Where two such ends would stand
    // side by side, only the left one does, or a surface would hang between them.
    vec3 lane=laneAt(position.x);
    bool last=!breaksAt(lane.x);
    if(last) {
      float ends=laneAt(position.x-spacing.x).x, beyond=clamp(lane.x,-${lipHalf.toFixed(1)},${lipHalf.toFixed(1)});
      bool drawn=breaksAt(ends);
      if(!drawn && !breaksAt(laneAt(position.x-2.*spacing.x).x)) { ends=laneAt(position.x+spacing.x).x; drawn=breaksAt(ends); }
      if(!drawn) { follows.x=1.e5; gl_Position=projectionMatrix*viewMatrix*vec4(ends,0.,-sweptColumn(ends).off,1.); return; }
      for(int i=0;i<9;i++){
        float between=.5*(ends+beyond);
        if(breaksAt(between)) ends=between; else beyond=between;
      }
      lane.x=ends;
      breaksAt(ends);
    }
    crestHere=crestAcross(0,weightAcross); crestSlope=crestAcross(0,slopeAcross);
    if(last) { crestHere.w=0.; crestSlope.w=0.; }
    placeHere=placeAcross(row,weightAcross); placeSlope=placeAcross(row,slopeAcross);
    restHere=placeAcross(row+here,weightAcross); restSlope=placeAcross(row+here,slopeAcross);
    wave=sweptColumn(lane.x);
    u=position.z;
    base=vec3(lane.x,0.,-crestHere.z+restHere.z);
    grid=vec2(lane.y*spacing.x,rowStep(-base.z,crestHere.z));
  } else {
    base=onCrest(grid);
    wave=sweptColumn(base.x);
  }
  stride=clamp(grid.x,.15,4.);
  rest=vec3(base.xz,base.z-(halfWidth>0. ? contour(base.x) : 0.));
  // A loop, so that the wave is compiled once. Normals span the neighbour columns, finer ones show stripes.
  // The sea's rows lie up to 1.5 m apart and smooth out what the closer rows of the breaking wave would show. Where that one still is mostly
  // sea, its slope is taken as wide as the sea smooths it between two rows, .7 steps to each side, or its ends show as darker patches.
  float keen=own ? smoothstep(.05,.6,crestHere.w*sweptShare(u)) : 1., behindBy=.7*(1.-keen)*grid.y, aheadBy=max(.05,behindBy);
  vec3 dx, dz, open;
  vec4 j=wave.j;
  float height, rolled=0., crested=0.;
  for(int i=0;i<4;i++){
    float aside=i==1 ? -stride : i==2 ? stride : 0., share=0.;
    float onward=i==0 ? 0. : i==3 ? aheadBy : -behindBy;
    vec3 from=base+vec3(aside,0.,onward), to;
    if(own){
      // The same row beside this column, and a step along the curve.
      float ds=onward/max(.01,max(restHere.w,(1.-keen)*length(restHere.xy))), ahead=u+ds/spacing.y;
      to=vec3(from.x,placeHere.xy+aside*placeSlope.xy+restHere.xy*ds);
      from.z+=aside*(restSlope.z-crestSlope.z);
      // Held to what a share can be: where the wave ends within a step, its slope would lead far past that and turn the normal over.
      share=clamp(crestHere.w+aside*crestSlope.w,0.,1.)*sweptShare(ahead);
    }
    vec4 bent;
    float tall, age, landed;
    vec3 p=to;
    if(i==0 || share<1.){
      p=unfolded(from,clock,grid,bent,tall,age);
      p.y-=lifted;
      if(i==0){
        section=crestSeam; open=vec3(spill,lifted); rolled=max(rollerFoam,crestFoam); crested=crestFoam; on=share;
        p=receiverAt(p,wave.C,j,bent,landed);
        crest=bent; height=tall; frontAge=age; impactFoam=landed;
      }
      p=mix(p,to,share);
    }
    if(i==0) world=p;
    else if(i==1) { dx=-p; dz=-.5*p; }
    else if(i==2) { dx+=p; dz-=.5*p; }
    else dz=(p+mix(dz,-world,keen))*.05/(aheadBy+behindBy*(1.-keen));
  }
  // The sea steps aside from the third row of the breaking wave to its third last, by where their water lies at rest: there both draw the
  // same. The breaking wave is drawn first and lies nearer, so of the two layers, both a little see-through, only one shows.
  // Only where it is drawn in the columns to both sides too, or the sea would open beside it. From row to row
  // it stays straight down to -8, or where the sea's rows lie far apart it would end farther ahead than the wave. All the rest of the sea
  // has -8 too: pixels at the rim of a triangle are worked out a little beyond it, and a step there would throw single ones away. At the ends it gets there by way of -3.
  if(!own){
    float u=incidence.x>0. ? -position.x : position.x;
    bool amid=breaksAt(laneAt(u-spacing.x).x) && breaksAt(laneAt(u+spacing.x).x);
    if(breaksAt(base.x)){
      float lies=base.z+crestAcross(0,weightAcross).z;
      follows.x=clamp(min(amid ? 10.*(wave.on-.05) : -3.,min(lies-placeAcross(here+3,weightAcross).z,placeAcross(2*here-4,weightAcross).z-lies)/max(.1,wave.D)),-8.,1.);
    }
  }
  else {
    // Metres along the curve, counted from the end on this side of the lip's edge, where they are the sea's own.
    bool behind=float(row)<=floor(${sweptTip}*float(here));
    int end=behind ? 0 : here-1;
    vec2 label=placeHere.zw-placeAcross(end,weightAcross).zw;
    follows=vec3(-4.-max(-2.5,wave.age),on,rest.z-base.z-crestHere.z+placeAcross(end+here,weightAcross).z+wave.lean*(behind ? label.x : label.y));
    float green=on*wave.nose*(1.-smoothstep(1.2,2.2,wave.age));
    crest.yz*=1.-green; frontAge*=1.-green; rolled*=1.-green; crested*=1.-green;
    // Over the lip, its tube and where it lands, 1.2 to 1.3 heights ahead, the chop is that of the crest: the lip meets the water at the
    // height that metPlaces has.
    float over=on*ease5(-.3,.1,u)*(1.-ease5(1.35,2.3,u));
    open.z=mix(open.z,wave.chop,over);
    // The white of the landing is a surface of its own there, whitewater(). Below 0: from the crest over lip and tube to where that white
    // ends, the sea leaves out as much of what the foam field holds where this water lay at rest, until the wave has crumbled.
    float s=sweptS(float(row),float(here),outlineTip());
    impactFoam=impactFoam*(1.-on)-on*ease5(-.3,.1,u)*(1.-smoothstep(.82,.95,s))*(1.-smoothstep(1.2,2.2,wave.age));
  }
  // Where the tube has shut, its points lie together and have no slope of their own.
  vec3 upright=cross(dz,dx);
  float steepness=dot(upright,upright);
  swellNormal = steepness>1.e-16 ? upright*inversesqrt(steepness) : vec3(0.,1.,0.);
  tube=vec4(0.,0.,9.,99.);
  if(own){
    vec4 shadow=lightAcross(row,weightAcross);
    vec3 mirrored=reflect(normalize(world-cameraPosition),swellNormal);
    float seen=atan(mirrored.y,mirrored.z);
    if(seen<-1.5707963) seen+=6.2831853;
    int edge=int(floor(${sweptTip}*float(here)));
    bool behind=row<=edge;
    vec2 toEdge=placeAcross(edge+(behind ? 0 : 1),weightAcross).zw-placeHere.zw;
    // The curve is longer than the same water at rest. Both sides share the difference, so that the ripples run on over the crest. What a
    // thrown lip adds, over .7 heights, stays a jump at its edge.
    vec2 whole=vec2(placeAcross(edge,weightAcross).z-placeAcross(0,weightAcross).z,placeAcross(here-1,weightAcross).w-placeAcross(edge+1,weightAcross).w);
    float surplus=max(placeAcross(2*here-1,weightAcross).z-placeAcross(here,weightAcross).z-wave.lean*(whole.x+whole.y),-.7*wave.D*wave.lean);
    float nearEdge=clamp(behind ? 1.-toEdge.x/max(.01,whole.x) : 1.+toEdge.y/max(.01,whole.y),0.,1.);
    follows.z+=(behind ? .5 : -.5)*surplus*nearEdge*nearEdge*(3.-2.*nearEdge);
    // The mirror shows the lip above its own angle, and whatever points down shows dark water, ahead or behind.
    float darkly=max(smoothstep(-.25,.25,seen-shadow.y),smoothstep(0.,.5,-mirrored.y));
    tube=vec4(on*shadow.x,on*darkly*smoothstep(0.,.6,shadow.w),shadow.z,behind ? toEdge.x+4.*smoothstep(1.,1.3,wave.age)+2.*(1.-wave.nose) : toEdge.y-2.*(1.-wave.nose));
  }
  world.y+=open.z;
  float peakAt=6.2831853*floor(crest.x/6.2831853+.5);
  float ragged=.04*height*smoothstep(.72,.97,cos(crest.x))*smoothstep(.6,1.4,height)
    *(1.-smoothstep(55.,80.,abs(base.x)));
  vec2 rag=ragged*crestRag(base.x,peakAt);
  world.y+=rag.x;
  swellNormal=normalize(swellNormal-vec3(rag.y*swellNormal.y,0.,0.));
  float free=world.y;
  world.y=overBed(world);
  swellNormal=normalize(mix(vec3(0.,1.,0.),swellNormal,abs(free)<.01 ? 1. : clamp(world.y/free,.15,1.)));
  float beach=halfWidth>0. ? 1.-smoothstep(400.,465.,abs(base.x)) : 1.;
  float db=(-base.z-bankAt(base.x))/max(1.,.21*excursion);
  spilled=vec4(open.xy,.4*smoothstep(1.4,3.2,face)*beach*(1.-smoothstep(-16.,0.,db)),crested);
  // Below 0: white of the spilling roller. Above 0: lip share, as the sheet of gpu/lip.js sends it.
  crest.y=incidence.y>.38 ? -rolled : crest.y*(.18+.82*compression(dz.z));
  sourceFoam=max(smoothstep(.04,.55,max(abs(crest.y),crest.z)),spilled.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
  // Where the swept surface lies on the sea, it is the one that shows: 2 to 4 cm nearer in depth.
  if(own){
    vec3 sight=cameraPosition-world;
    vec4 nearer=projectionMatrix*viewMatrix*vec4(world+(1.-on)*(.02+.02*smoothstep(10.,60.,length(sight)))*normalize(sight),1.);
    gl_Position.z=nearer.z/nearer.w*gl_Position.w;
  }
}`;

// Metres per heapTile, and the largest slope in its ba channels. r: billows, g: small lobes.
const heapRepeat=22, heapSteep=2;
const heapRelief=1.5;
const lumpShader=`
uniform sampler2D heapTile;
vec4 heapFroth(vec2 q){ return texture2D(heapTile,q*${(1/heapRepeat).toFixed(6)}); }
vec4 heapFrothAt(vec2 q,float lod){ return textureLod(heapTile,q*${(1/heapRepeat).toFixed(6)},lod); }
const vec4 heapMean=vec4(.702,.856,.5,.5);
const vec4 tileMean=vec4(.500,.484,.549,.856);
vec4 twoPhase(vec4 a,vec4 b,float w,vec4 mean){ return mean+(w*a+(1.-w)*b-mean)*inversesqrt(w*w+(1.-w)*(1.-w)); }
const float heapCycle=1.3;
// Froth slides down in two phases half a cycle apart, each laid anew while faded out. w: share of the first.
vec4 heapFlows(vec2 at,float t,float shift,float run,out float w){
  vec2 cycle=t/heapCycle+shift+vec2(0.,.5), u=fract(cycle), n=mod(floor(cycle),89.);
  w=1.-abs(2.*u.x-1.);
  return vec4(at.x,at.y-run*u.x,at.x,at.y-run*u.y)+fract(n.xxyy*vec4(.6180,.7549,.6180,.7549)+vec4(0.,0.,.5,.5))*vec4(37.,29.,37.,29.);
}
`;
const rollerShader=`
uniform sampler2D foamTile;
// Crest phase, metres offshore, radians past the bank. order 0 or 1: each strip follows every other crest.
vec3 crestLine(float x,float order){
  float rate=k*incidence.y, bank=bankAt(x), phase=phaseAt(x,bank,clock);
  float ahead=mod(phase+2.-6.2831853*order,12.5663706)-2.;
  float peak=phase-ahead, d=bank-ahead/rate;
  d-=(phaseAt(x,d,clock)-peak)/rate;
  return vec3(peak,d,ahead);
}
uniform vec4 wakes[2];
float pocket(vec2 p){
  float open=1.;
  for(int i=0;i<2;i++) open*=1.-wakes[i].w*(1.-smoothstep(.75,2.1,length((p-wakes[i].xy)*vec2(.8,1.))));
  return open;
}
// Point down metres ahead of the crest.
vec3 onRoller(float x,vec3 line,float down,out float strength,out float H){
  vec4 c, j=vec4(0.);
  vec3 C=vec3(x,0.,-29.);
  float impact=0., d=-1.e4, rolled=0.;
  bool lip=line.z<4.28 && abs(x)<${lipHalf.toFixed(1)} && lipAny>0. && face>1.;
  if(lip) j=jetSection(x,line.x,clock,d);
  vec3 p;
  for(int i=0;i<2;i++){
    if(i==1 && d<-1.e3) break;
    vec4 seen; float tall;
    vec3 q=unfolded(vec3(x,0.,i==0 ? -line.y+down : -d),clock,vec2(0.),seen,tall);
    if(i==0){ p=q; c=seen; H=tall; rolled=rollerFoam; } else C=q;
  }
  if(lip) p=receiverAt(p,C,j,c,impact);
  strength=max(max(smoothstep(.10,.55,c.z),.9*impact),.8*rolled)*pocket(vec2(x,-line.y+down));
  return p;
}
float rollerLength(){ return 1.7*clamp(face,.6,3.4); }
${lumpShader}
vec2 heapAt(float x,float peak,float down){
  return vec2(x+31.*peak,down+3.*sin(.030*x)+3.*sin(.041*x+2.1));
}
float heapShift(float x,float order){
  float c=x/14.+3.7*order, i=floor(c), f=c-i;
  vec2 h=fract(vec2(i,i+1.)*.6180340+.31);
  return .5*mix(h.x,h.y,f*f*(3.-2.*f));
}
float heapRun(){ return .55*omega/k*heapCycle; }
`;
const foamTone='.64', foamWrap='.45', foamSky='vec3(.95,.99,1.04)', foamHue='.55';
const frothDay=`
// Foam is one layer of bubbles. Its thickness alone says how much water shows through, 1 hides 95 %.
float foamHides(float thick){ return 1.-exp(-3.*thick); }
// White under sun and sky, nothing else. It shows about half their hue, as to an eye used to the light of the hour.
vec3 foamLight(vec3 n,vec3 sun,float direct,float lit,float open){
  float facing=dot(n,sun), up=dot(n,normalize(sun+vec3(0.,1.2,0.))), sunny=lit*max(0.,(facing+${foamWrap})/(1.+${foamWrap}));
  // The sky is brighter towards the sun, but a front turned away from it still has its share of sky. Where no sun reaches it that is
  // the blue of the high sky.
  float shaded=direct*(1.-smoothstep(0.,.25,sunny));
  vec3 fill=mix(sceneTint[6],sceneTint[4]*luma(sceneTint[6])/max(.01,luma(sceneTint[4])),shaded);
  vec3 sky=mix(1.16,.98,direct)*mix(.43,.71,max(smoothstep(-.3,1.,up),.5+.5*n.y))*mix(.52,1.,open)*${foamSky}*fill;
  vec3 c=daylit(sceneTint[11],sky,vec3(${foamTone})*mix(.35,1.,open),sunny,n.y,.06,facing);
  return mix(vec3(luma(c)),c,${foamHue});
}
// Light wanders sideways through thick foam: a shadow takes a fifth of it.
float foamSun(float sun,float shadow,float thick){ return sun*(1.-shadow*(1.-.8*thick)); }
float frothHash(vec2 p){ vec3 h=fract(vec3(p.xyx)*.1031); h+=dot(h,h.yzx+33.33); return fract((h.x+h.y)*h.z); }
float frothNoise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(frothHash(i),frothHash(i+vec2(1.,0.)),f.x),mix(frothHash(i+vec2(0.,1.)),frothHash(i+vec2(1.,1.)),f.x),f.y);
}`;
const frothLight=frothDay+`
uniform vec3 sunDir;
uniform float directSun;
float frothSun=0.;
vec3 frothColourAt(vec3 n,vec3 place,vec3 shadeAt,float open,float relief){
  float dark=0., lit=directSun;
  if(directSun>0.){ dark=swellShade(shadeAt+vec3(0.,.35,0.)); lit*=1.-landShadow(place,vec3(0.,1.,0.)); }
  frothSun=foamSun(lit,dark,1.);
  return foamLight(n,sunDir,directSun,frothSun*relief,open);
}
vec3 frothColour(vec3 n,vec3 place,float open,float relief){ return frothColourAt(n,place,place,open,relief); }
// Glow of thin froth against the sun. Needs frothSun, so call frothColour() first.
vec3 frothThrough(vec3 place,float thin){
  vec3 eye=cameraPosition-place;
  float toward=-dot(eye,sunDir)*inversesqrt(max(dot(eye,eye),1.e-6));
  float lobe=.125/pow(max(.25,1.25-toward),1.5);
  return frothSun*thin*lobe*sceneTint[5]*.39;
}`;
const airborneVertex=`
uniform float pixelHeight;
varying vec2 way,cut;
varying float opacity,grown;
varying vec3 place;
void emit(vec3 p,vec3 speed,float size,float amount){
  vec4 eye=viewMatrix*vec4(p,1.);
  if(eye.z>-1. || amount<.01) return;
  float px=.5*pixelHeight*projectionMatrix[1][1]*size/-eye.z;
  vec3 v=mat3(viewMatrix)*speed;
  vec2 s=vec2(1.,-1.)*(v.xy-eye.xy*v.z/eye.z);
  way=s/(1.2+length(s));
  opacity=amount*min(1.,px*.7)*smoothstep(1.,2.5,-eye.z);
  place=p;
  grown=smoothstep(14.,44.,px);
  gl_PointSize=clamp(px,1.5,64.);
  gl_Position=projectionMatrix*eye;
}`;
const airborneFragment=`
uniform sampler2D foamTile;
uniform float directSun;
varying vec2 way,cut;
varying float opacity,grown;
varying vec3 place;
void main(){
  vec2 p=2.*gl_PointCoord-1.;
  float r=length(p), l=length(way);
  if(r>1.) discard;
  vec2 a=(way+vec2(1.e-4,0.))/(l+1.e-4);
  vec2 q=vec2(dot(p,a),dot(p,vec2(-a.y,a.x))/mix(1.,.24,l));
  vec3 f=texture2D(foamTile,cut+p*.07).rgb;
  float one=1.-smoothstep(0.,1.,length(q)), many=smoothstep(.34,.70,.55*f.b+.5*f.r);
  float streak=one*one*mix(1.7,2.2*many,grown);
  vec3 c=vec3(.70,.77,.82)*sceneTint[6]+directSun*sceneTint[5]*vec3(.33,.29,.24);
  gl_FragColor=vec4(air(c,place,1.),min(1.,opacity*streak));
}`;
// The white that the lip throws up where it lands, the drops over rolling fronts, and the spray off the boards.
function whitewater(T,uniforms,{rows,clumps}) {
  const group=new T.Group();
  const white=vertexShader=>new T.ShaderMaterial({
    // Blended, its colour times what it hides. The rows run from the sea to the beach, so those behind are drawn first.
    // It writes no depth: finish() would draw the shade of a solid along its foot, a dark seam across the white.
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,blendEquationAlpha:T.ReverseSubtractEquation,
    vertexShader,
    fragmentShader:atmosphere+staticShadow+swellLight+frothLight+`
      uniform sampler2D foamTile;
      uniform float clock;
      ${lumpShader}
      varying vec3 place, normalAt, heapPlace, heapBase;
      varying float body, tall, heapRunning, foot, pixelAt, middle, facing;
      void main(){
        if(body<.06) discard;
        float r=length(cameraPosition-place);
        float phase;
        vec4 flows=heapFlows(heapPlace.xy,clock,heapPlace.z,heapRunning,phase);
        const mat2 turn=mat2(.94,.34,-.34,.94);
        vec4 b=twoPhase(texture2D(foamTile,flows.yx*.23+.3),texture2D(foamTile,flows.wz*.23+.3),phase,tileMean),
             d=twoPhase(texture2D(foamTile,flows.xy*.83+.6),texture2D(foamTile,flows.zw*.83+.6),phase,tileMean),
             g=twoPhase(texture2D(foamTile,flows.yx*2.9),texture2D(foamTile,flows.wz*2.9),phase,tileMean),
             jet=twoPhase(texture2D(foamTile,turn*flows.xy*.40+.2),texture2D(foamTile,turn*flows.zw*.40+.2),phase,tileMean);
        float near=1.-smoothstep(14.,80.,r);
        // Spray has no outline: a sheet is gone, raggedly, where it turns edge-on. Its sign changes between two columns: only the pixels see the 0.
        float clear=smoothstep(.03,.32,abs(facing)+.35*(jet.r-.5)), held=body*clear;
        float torn=held+min(1.,3.*held)*(1.-smoothstep(.25,.55,held))*(.7341*(.35*b.r+.35*jet.r+.30*d.r-.5)+.25*near*(d.a-.5));
        // Smooth across the triangles, as derivatives of place are not.
        vec3 across=normalize(normalAt), toEye=(cameraPosition-place)/r;
        float rim=abs(dot(across,toEye)), px=pixelAt/max(.25,rim), detail=1.-smoothstep(.03,.12,px), lobes=1.-smoothstep(.25,1.,px);
        vec3 sideways=normalize(vec3(1.,0.,0.)-across.x*across), along=cross(sideways,across);
        vec2 toSun=vec2(dot(sunDir,sideways),dot(sunDir,along));
        float level=length(toSun), rise=max(0.,dot(sunDir,across))/max(.05,level);
        vec2 u=level>1.e-4 ? toSun/max(level,1.e-4) : vec2(1.,0.);
        float height=${heapRelief.toFixed(2)}*tall*smoothstep(.05,.5,body);
        vec4 here=twoPhase(heapFroth(flows.xy),heapFroth(flows.zw),phase,heapMean);
        float ahead=twoPhase(heapFroth(flows.xy+.40*u),heapFroth(flows.zw+.40*u),phase,heapMean).r;
        vec2 grad=${heapSteep.toFixed(1)}*(2.*here.ba-1.), slope=height*grad;
        slope*=mix(.35,1.15,max(detail,lobes))/(1.+.60*length(slope));
        slope*=mix(1.,.65,smoothstep(.25,.75,1.-abs(across.y)));
        vec3 n=normalize(across-slope.x*sideways-slope.y*along);
        float block=height*max(.5*dot(grad,u),(ahead-here.r)/.40)-rise;
        float relit=1.-smoothstep(0.,.80,block)*mix(.15,.55,max(detail,lobes));
        float open=.90+.10*mix(.5,smoothstep(.25,.60,here.r),detail);
        open*=1.-.16*foot;
        vec3 lightN=normalize(n+.65*(normalize(sunDir+vec3(0.,1.3,0.))-across)+vec3(0.,1.e-4,0.));
        vec3 c=frothColourAt(lightN,place,heapBase,open,relit)*(.80+.27*mix(.5,.4*d.g+.6*g.g,1.-smoothstep(12.,30.,r)));
        // All lumps ride on the same flow, or they would swim through each other.
        float w1=1.-smoothstep(.20,.45,px), w2=1.-smoothstep(.07,.16,px);
        float clumps=(phase*(.6*w1*(frothNoise(flows.xy/.45)-.5)+.4*w2*(frothNoise(flows.xy/.16+3.1)-.5))
          +(1.-phase)*(.6*w1*(frothNoise(flows.zw/.45)-.5)+.4*w2*(frothNoise(flows.zw/.16+3.1)-.5)))*inversesqrt(phase*phase+(1.-phase)*(1.-phase));
        float gap=(1.-smoothstep(.15,.65,.38*jet.r+.22*b.r+.40*here.r))*(1.-smoothstep(60.,200.,r));
        // Metres of way through the froth, over the water and through its rounding at a rim, times how densely it packs: lumps of three
        // sizes with gaps between them. At 1 it hides 95 %.
        float packed=exp(7.5*(here.r-heapMean.r)+1.6*clumps+2.*w2*(d.r-.5))*(1.-.6*gap);
        float way=clear*min(max(0.,place.y-heapBase.y),3.*tall*rim);
        float thick=way/max(.12,.28*tall)*packed*smoothstep(.05,.45,torn);
        float alpha=foamHides(thick);
        // Films of real waves show no water in the middle of a rolling front: what would be a hole there is shade between the lumps.
        float whole=smoothstep(.30,.65,middle+1.2*(.35*b.r+.35*jet.r+.30*d.r-.5))*smoothstep(.01,.16,way/max(.1,tall));
        // Soft lumps of some decimetres, lit from above: each has a light top, its foot lies in the shade of the one over it, deeper down the front.
        float soft=log2(.8*max(.15,px)*float(textureSize(heapTile,0).x)/${heapRepeat.toFixed(1)});
        vec4 wide=.8*flows, over=wide-vec2(0.,.20*tall).xyxy;
        float under=(twoPhase(heapFrothAt(over.xy,soft),heapFrothAt(over.zw,soft),phase,heapMean).r-twoPhase(heapFrothAt(wide.xy,soft),heapFrothAt(wide.zw,soft),phase,heapMean).r)/.055;
        float shaded=smoothstep(0.,.3,middle)*.32*smoothstep(-.8,1.5,under);
        // Shade is the sky's light without the sun's, or it would turn brown.
        c=mix(c,foamLight(lightN,sunDir,directSun,0.,open)*.62,shaded+.4*whole*(1.-shaded)*(1.-foamHides(.55*packed)));
        alpha=mix(alpha,max(alpha,.97),whole);
        if(alpha<.02) discard;
        c+=frothThrough(place,1.-alpha);
        gl_FragColor=vec4(alpha*air(c,place,1.),alpha);
      }`
  });
  // White water that the lip throws up where it lands, in five thin pieces on the breaking wave's columns: a layer on the water across
  // the landing line, a little up the lip's front (row 0) and ahead to wherever its front is (last row), three sheets that stand
  // on the line, free and torn at the top, and the floor of the tube, white from the line inwards. Each is 0 thick at its edges. Size over time follows a computed landing, in D and sqrt(D/g).
  const onSwept=`
      uniform highp sampler2D metPlaces;
      // Where acrossAt() stands: s where lip and water meet, seen from outside, on the lip and on the water, and metres the tube stands
      // open behind them. The lip's edge itself dives under.
      vec3 meets(){
        vec4 sum=vec4(0.);
        for(int k=0;k<4;k++){
          vec4 m=texelFetch(metPlaces,ivec2(firstAcross+k,1),0);
          sum+=max(0.,weightAcross[k])*step(1.e-3,m.z)*vec4(m.xy,texelFetch(metPlaces,ivec2(firstAcross+k,3),0).z,1.);
        }
        return sum.w>1.e-4 ? sum.xyz/sum.w : vec3(.363,.81,0.);
      }
      // Height and place where lip and water meet, where acrossAt() stands. Beside the contact's end: the last column's.
      vec2 contactAt(vec2 beside){
        vec3 sum=vec3(0.);
        for(int k=0;k<4;k++)
          sum+=max(0.,weightAcross[k])*step(1.e-3,texelFetch(metPlaces,ivec2(firstAcross+k,1),0).z)*vec3(texelFetch(metPlaces,ivec2(firstAcross+k,0),0).xy,1.);
        return sum.z>.05 ? sum.xy/sum.z : beside;
      }
      // From 0 to 1: seconds after its landing, at a height of D, the white lies on its own.
      float landedFor(float seconds,float D){ return smoothstep(.3,.6,max(0.,seconds)/sqrt(D/9.81)); }
      float contactIn(int c){ return step(1.e-3,texelFetch(metPlaces,ivec2(c,1),0).z); }
      // Where the contact of lip and water ends along the crest, seen from x, where acrossAt() stands: its height and place, its x, and how many
      // metres x lies behind it, below 0 ahead of it. Far from an end 99, without contact -99. The end runs on between the columns: to where
      // the lip's edge stands more than close above the water.
      vec4 cornerNear(float x,float close){
        int c=firstAcross+1, last=textureSize(metPlaces,0).x-1, on=-1, side=1, edge=int(floor(${sweptTip}*float(textureSize(sweptPlaces,0).y/2)));
        bool within=contactIn(c)+contactIn(c+1)>1.5;
        // As far back as the white takes to climb.
        if(within) for(int k=1;k<${rows>30 ? 14 : 8} && on<0;k++){
          if(contactIn(min(c+1+k,last))<.5) on=c+k;
          else if(contactIn(max(c-k,0))<.5){ on=c+1-k; side=-1; }
        } else for(int k=0;k<12 && on<0;k++){
          if(c-k>=0 && contactIn(c-k)>.5) on=c-k;
          else if(c+1+k<=last && contactIn(c+1+k)>.5){ on=c+1+k; side=-1; }
        }
        if(on<0) return vec4(0.,0.,x,within ? 99. : -99.);
        vec2 meet=texelFetch(metPlaces,ivec2(on,0),0).xy;
        float end=float(on), before=min(0.,texelFetch(sweptPlaces,ivec2(on,edge),0).x-meet.x);
        for(int k=1;k<4;k++){
          float over=texelFetch(sweptPlaces,ivec2(clamp(on+side*k,0,last),edge),0).x-meet.x;
          if(over>close){ end+=float(side)*(close-before)/(over-before); break; }
          end+=float(side); before=over;
        }
        end=columnX(end,float(last+1))-.02*float(side);
        // Open is only a corner whose next columns have not landed yet. Where a weak lip there came down long ago and has no contact any more,
        // white lies on both sides and runs through.
        int next=clamp(on+3*side,0,last);
        float behind=float(side)*(end-x), D=max(.1,texelFetch(crestColumns,ivec2(next,1),0).y);
        float closed=landedFor(texelFetch(crestColumns,ivec2(next,4),0).y,D)*min(1.,2.*max(0.,texelFetch(crestColumns,ivec2(next,0),0).w-.02));
        return vec4(meet,end,behind+closed*(D+abs(behind)));
      }
      // Place on the swept surface at s, where acrossAt() stands, and how it runs on along the curve.
      vec4 onSwept(float s,int onwards){
        int R=textureSize(sweptPlaces,0).y/2;
        float r=sweptRow(s,float(R),outlineTip()), i=min(floor(r),float(R)-2.);
        return mix(placeAcross(onwards*R+int(i),weightAcross),placeAcross(onwards*R+int(i)+1,weightAcross),r-i);
      }
      // Turns a length along the curve into s, by its own length there: label 0 from behind, 1 from ahead.
      float sweptFrom(float s,float metres,int label,float least,float most,float D){
        vec4 at=onSwept(s,0);
        float from=label==0 ? at.z : at.w;
        // The curve runs about 5 D per s, but turns on the spot at the lip's edge: a step there must not leap up the wave.
        for(int k=0;k<3;k++){
          vec4 on=onSwept(s,1);
          s=clamp(s+(metres-(label==0 ? at.z : at.w)+from)/max(2.5*D,length(on.xy)),least,most);
          at=onSwept(s,0);
        }
        return s;
      }`;
  const splash=(wide,across)=>{
    const columns=wide+1, places=new Float32Array(15*columns*(across+1)), order=[];
    for (let sheet=0;sheet<5;sheet++) for (let r=0;r<=across;r++) for (let c=0;c<columns;c++) {
      const a=(sheet*(across+1)+r)*columns+c;
      places.set([2*c/wide-1,r/across,sheet],3*a);
      if (c<wide && r<across) order.push(a,a+columns,a+1,a+1,a+columns,a+columns+1);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(places,3));
    g.setIndex(new T.BufferAttribute(new Uint32Array(order),1));
    return g;
  };
  // In the columns of the sea's near grid, as breaker().
  const landed=rows>30 ? splash(seaGrids.fine[0][0],18) : splash(seaGrids.phone[0][0],12);
  group.add(new T.Mesh(landed,white(waves+rollerShader+laneShader+`
      uniform highp sampler2D sweptLight;`+acrossShader+`
      varying vec3 place, normalAt, heapPlace, heapBase;
      varying float body, tall, heapRunning, foot, pixelAt, middle, facing;
      uniform float pixelHeight;
      ${onSwept}
      void main(){
        gl_Position=vec4(2.,2.,2.,1.);
        body=0.;
        foot=0.;
        middle=0.;
        facing=1.;
        vec3 lane=laneAt(position.x);
        float wide=max(.05,lane.y*${(2/(rows>30 ? seaGrids.fine : seaGrids.phone)[0][0]).toFixed(7)}), sheet=position.z, way=0., nearer=.35, least=.05, found=0.;
        if(face<=1. || lipAny<=0. || acrossAt(lane.x)<0.) return;
        vec3 dx=vec3(0.), dq=vec3(0.);
        // This place, its neighbour columns and a step onwards, for the normal. A column that has not touched yet lies flat on the line,
        // or the triangles to its neighbour would stretch across the picture.
        for(int i=0;i<4;i++){
          float q=position.y+(i==3 ? .02 : 0.), x=lane.x+(i==1 ? -wide : i==2 ? wide : 0.);
          if(acrossAt(x)<0.){ x=lane.x; acrossAt(x); }
          // The white hangs on the lip's corner, not on a time: the corner runs faster along the crest than any white would spread. Columns
          // ahead of it stand in it. After .6 of its time the white lies on its own.
          vec4 corner=cornerNear(x,.05*max(.1,crestAcross(1,weightAcross).y));
          float old=landedFor(crestAcross(4,weightAcross).y,max(.1,crestAcross(1,weightAcross).y));
          if(corner.w<0. && corner.w>-50.){ x=mix(corner.z,x,old); acrossAt(x); }
          vec4 crest=crestAcross(0,weightAcross), f=crestAcross(1,weightAcross), e=crestAcross(2,weightAcross), l=crestAcross(4,weightAcross), at, on;
          // The wave's number is a seed: a whole number again after the reading between columns, or the noise jumps.
          f.w=floor(f.w+.5);
          vec3 met=meets();
          float D=max(.1,f.y), t=max(0.,l.y)/sqrt(D/9.81), wave=6.2831853*f.w, s=met.y, far=0., thick=0., edge=1.,
            behind=corner.w/D, begun=max(smoothstep(0.,.07,behind),old);
          // Measured on the face of the hour: on the height of the moment the pattern would slide along as the wave grows lower.
          // No two places along the line throw alike, but all throw: bursts about as wide as they are high, and single fingers in them.
          float uneven=1.+.25*uneven1(x,1.3*face,41.*f.w+7.*sheet,wide)+.25*uneven1(x,.4*face,43.*f.w+7.*sheet,wide);
          float burst=.5+.5*uneven1(x,.9*face,47.*f.w+11.*sheet,wide), finger=.5+.5*uneven1(x,.28*face,53.*f.w+13.*sheet,wide), lean=uneven1(x,.55*face,59.*f.w+17.*sheet,wide);
          // Low and torn at the lip's corner, it climbs evenly to its full height over .65 wave heights, whiteClimb in gpu/surf.js.
          float climb=max(clamp(behind/.65+.25*lean*min(1.,4.*max(0.,behind)),0.,1.),corner.w<0. ? old : smoothstep(.9,1.8,t));
          // It is there from the moment the lip touches, low and thin, and grows from then on.
          float white=begun*mix(.6,1.,1.-exp(-pow(t/.16,1.5)))*(1.-smoothstep(3.6,5.6,t))*min(1.,2.*(crest.w-.02));
          vec3 to;
          if(sheet<.5 || sheet>3.5){
            float front=(.05*begun+.75*(1.-exp(-t/.8))+.17*t)*uneven*max(.1,climb), back=(.05*begun+.05*smoothstep(0.,.1,t)+.10*smoothstep(.1,.8,t)+.30*smoothstep(.8,1.45,t)+.34*smoothstep(1.45,2.,t))*uneven*climb;
            bool inside=sheet>3.5, lip=q<.3 && !inside;
            if(lip) s=met.x;
            else if(!inside){ // Not beyond 2.5 heights ahead, where the sea takes over: there it would be cut straight.
              float most=(onSwept(.96,0).w-onSwept(s,0).w)/D*(.85+.15*uneven1(x,.5*face,61.*f.w,wide));
              front=most*(1.-exp(-front/max(.05,most)));
            }
            far=inside ? -.55*smoothstep(.3,1.5,t)*uneven*q : lip ? (q/.3-1.)*back : (q-.3)/.7*front;
            // Searched once, its neighbours lie at the same s.
            if(i==0){ s=sweptFrom(s,far*D,lip ? 0 : 1,lip ? .05 : inside ? .70 : met.y,lip ? met.x : inside ? met.y : .96,D); found=s; }
            else if(i==3) s=found+.02*(inside ? -.55*smoothstep(.3,1.5,t)*uneven : lip ? back/.3 : front/.7)*D/max(2.5*D,length(onSwept(found,1).xy));
            else s=found;
            at=onSwept(s,0); on=onSwept(s,1);
            // Near the corner the curves of lip and floor, read between columns, miss each other, and white would hang from one to the other like
            // a curtain: both start in the contact. At the corner itself all lies flat in it.
            if(abs(corner.w)<50.){
              if(!inside) at.xy+=(contactAt(corner.xy)-onSwept(lip ? met.x : met.y,0).xy)*(1.-smoothstep(0.,.3,abs(far)))*(1.-old);
              at.xy=mix(corner.xy,at.xy,begun);
            }
            edge=inside ? 1.-q : lip ? q/.3 : 1.-(q-.3)/.7;
            // Once the tube is shut, its floor lies close under the lip and would show through it. Later there is no tube any more.
            if(inside) white*=smoothstep(.04,.18,met.z/D)*(1.-smoothstep(1.,1.5,t));
            vec2 up=normalize(vec2(on.y,-on.x)+vec2(1.e-5,0.));
            // Up the lip it thins out to threads and wet sheen. It lies close to the water at the line, or its lift would show as a ledge.
            thick=(.08+.08*smoothstep(0.,.8,t))*(lip || inside ? .6*edge*edge : edge);
            // Ahead it stays closed along the line and tears further out, or its holes would line up as a dark seam.
            edge*=lip || inside ? .75 : .75*(2.-edge);
            to=vec3(x,at.x+e.y,at.y)+(.01+.3*thick*D*smoothstep(0.,.35,1.-edge/.75))*vec3(0.,up);
            // Ahead of the landing the sea has its own chop again, which this layer does not know.
            nearer=inside ? 0. : lip ? .35 : .35+min(1.2,.9*far*D);
            if(!inside && !lip) least=nearer;
          } else {
            // No two stand on one line, or it would show as a crease in the white.
            at=onSwept(s,0);
            if(abs(corner.w)<50.) at.xy=mix(corner.xy,at.xy,begun);
            at+=vec4(0.,D*(.05*(sheet-1.)+.06+.06*uneven1(x,.7*face,67.*f.w+19.*sheet,wide))*smoothstep(0.,.3,t),0.,0.);
            // It leaves flat and fast and stands up within .3 of its time. The three stand apart and differ in height.
            float turn=.2+.75*(1.-exp(-t/.22))+.38*(sheet-2.), high=.8*(1.-exp(-pow(t/.8,1.2)))*(.60+.55*burst*burst+.40*finger*finger)*(sheet<1.5 ? .7 : sheet<2.5 ? 1. : .8);
            high=(high+.05)*(1.-smoothstep(1.9,3.5,t))*climb;
            float reaches=high/max(.45,sin(turn));
            far=q*reaches;
            // Torn all over, and more so towards the top. At its root it is part of the layer on the water.
            edge=mix(.62,.45,smoothstep(.6,1.6,t))*(1.-q)*(1.-.4*q)*mix(.45,1.,smoothstep(0.,.35,(1.-q)*reaches));
            thick=(.05-.02*smoothstep(0.,.25,t)+.02*smoothstep(0.,.8,t))*(.25+1.2*mix(burst,finger,.5))*(1.-.5*q)*smoothstep(0.,.3,1.-q)*smoothstep(0.,.12,q)*mix(1.,.6,smoothstep(.8,1.8,t));
            // What left first is slowed most by its weight: the sheet bends over, each burst to its own side, from its own place at the line.
            // Neighbours lean alike: where two leaned towards each other the sheet would fold, and the fold is a straight upright edge.
            float bent=1.2*smoothstep(.15,1.1,t), climbs=high*((1.+bent)*q-bent*q*q);
            to=vec3(x,at.x+e.y,at.y)+D*vec3(.25*uneven1(x,2.*face,59.*f.w+17.*sheet,wide)*far,climbs,far*cos(turn)+.20*q*far+.07*lean*min(1.,4.*t));
          }
          if(i==0){
            place=to; way=thick*white*D*mix(.3,1.,climb); if(sheet<.5) middle=smoothstep(.35,.70,edge)*min(1.,2.*white); body=edge*min(1.,8.*white)*mix(sheet<.5 && q<.3 ? .2 : .5,1.,climb); tall=min(1.7,D);
            heapPlace=vec3(heapAt(x,wave,far*D+5.*sheet),heapShift(x,wave+sheet));
            // Light comes from above: deep in the splash it is in the shade of its own white.
            foot=sheet<.5 || sheet>3.5 ? 1.2*edge*smoothstep(.1,.8,t) : 1.2*(1.-q)*smoothstep(.1,.8,t);
            // Later the splash is a heap of lumps that shade each other: the same noise as the heap's, at two sizes.
            float phase, rough=log2(max(.5,2.*wide)*float(textureSize(heapTile,0).x)/${heapRepeat.toFixed(1)});
            vec4 flows=heapFlows(heapPlace.xy,clock,heapPlace.z,heapRun(),phase);
            float lump=clamp((twoPhase(heapFrothAt(flows.xy*.5,rough-1.),heapFrothAt(flows.zw*.5,rough-1.),phase,heapMean).r-heapMean.r)/.055,-2.,2.)
              +.5*clamp((twoPhase(heapFrothAt(flows.xy,rough),heapFrothAt(flows.zw,rough),phase,heapMean).r-heapMean.r)/.055,-2.,2.);
            float heaped=smoothstep(.5,1.5,t);
            way*=exp(.45*heaped*lump);
            foot+=.8*heaped*max(0.,.3-lump);
          } else if(i==1) dx-=to; else if(i==2) dx+=to; else dq=to-place;
        }
        // A sheet pulled wide between a high burst and a low one is the same froth on more surface: thinner, and torn.
        float pulled=sheet>.5 && sheet<3.5 ? max(1.,length(dx)/(2.*wide)/1.6) : 1.;
        way/=pulled; body/=sqrt(pulled);
        vec3 n=cross(dq,dx), eye=cameraPosition-place;
        if(sheet>.5 && sheet<3.5){
          facing=dot(n,eye)/max(1.e-9,length(n)*length(eye));
          // Gone before an eye that stands in the spray would see the sheet cut by the near limit.
          float clear=smoothstep(.4,1.8,length(eye));
          way*=1.5*clear; body*=clear;
        }
        // Froth scatters the light: a thin sheet is as bright below as above.
        normalAt=normalize((dot(n,n)>1.e-14 ? normalize(n) : vec3(0.,1.,0.))+vec3(0.,.35,0.));
        heapRunning=heapRun();
        heapBase=place-vec3(0.,way,0.);
        // Nearer along the line of sight, so that the water's own chop does not cut it. It stays where it is in the picture. Not from
        // behind or out of the tube, or it would shine through the lip.
        vec3 toward=cameraPosition-place;
        float away=max(1.,length(toward));
        place+=toward*min(.1,mix(min(least,nearer),nearer,smoothstep(0.,.35,toward.z/away))/away);
        pixelAt=2.*length(toward)/(max(1.,pixelHeight)*projectionMatrix[1][1]);
        gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
      }`)));
  const random=seeded(5), drops=clumps>4000 ? clumps : clumps>>1, seeds=new Float32Array(3*drops);
  for (let i=0;i<drops;i++) {
    const x=2*(i+.5)/drops-1;
    seeds.set([x*(34+42*x*x),random(),random()],3*i);
  }
  const loose=new T.BufferGeometry();
  loose.setAttribute('position',new T.BufferAttribute(seeds,3));
  group.add(new T.Points(loose,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,...seeThrough(T),
    vertexShader:waves+rollerShader+`
      uniform float pixelHeight;
      varying vec2 patchUV;
      varying vec3 place;
      varying float open, tear;
      void main(){
        gl_Position=vec4(2.,2.,2.,1.);
        gl_PointSize=1.;
        if(incidence.y<.38 || face<=.35) return;
        float span=.55+.5*fract(position.y*37.);
        float turn=clock/span+position.y, u=fract(turn);
        vec3 h=fract(sin(vec3(127.1,269.5,419.2)*(floor(mod(turn,512.))*.137+position.z))*43758.5453);
        float x=position.x+1.6*(h.x-.5), reach=rollerLength();
        vec3 line=crestLine(x,step(.5,fract(position.z*53.)));
        bool ahead=h.y>.72;
        float from=ahead ? .62 : -.20+.42*h.y, down=(from+(ahead ? .34 : .30)*u)*reach;
        float strength,H;
        vec3 p=onRoller(x,line,down,strength,H);
        if(strength<.1) return;
        float size=min(.09,min(1.5,H)*(.022+.085*h.z*h.z*h.z))*strength*smoothstep(0.,.1,u);
        float rise=ahead ? .16 : .10+.66*h.x*h.x*h.x*h.x;
        p.y+=min(1.6,H)*strength*(rise*(4.*u*(1.-u))+.10);
        p.x+=.5*(h.x-.5)*u;
        vec4 eye=viewMatrix*vec4(p,1.);
        float across=pixelHeight*projectionMatrix[1][1]*size/max(.2,-eye.z);
        if(eye.z>-1.2 || across<1.) return;
        open=mix(.80,1.,h.x);
        tear=u;
        patchUV=vec2(h.x,h.y)*7.;
        place=p;
        gl_PointSize=min(across*(1.+.35*u),64.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:atmosphere+staticShadow+swellLight+frothLight+`
      uniform sampler2D foamTile;
      varying vec2 patchUV;
      varying vec3 place;
      varying float open, tear;
      void main(){
        vec2 p=2.*gl_PointCoord-1.;
        float r=length(p);
        if(r>1.) discard;
        vec3 a=texture2D(foamTile,patchUV+p*.06).rgb, b=texture2D(foamTile,patchUV*1.7+p*.17).rgb;
        vec3 fleck=texture2D(foamTile,patchUV*2.3+p*.11).rgb;
        float limit=.56+.32*r+.20*tear;
        float alpha=smoothstep(limit,limit+.07,.62*fleck.g+.5*b.r)*(1.-r*r*r*r);
        if(alpha<.12) discard;
        vec3 n=normalize(vec3(.6*p.x+(a.b-.5),.5-.6*p.y+(b.b-.5),.8));
        vec3 c=frothColour(n*mat3(viewMatrix),place,open,1.)*(.88+.2*a.g);
        c+=frothThrough(place,.35+.4*tear);
        gl_FragColor=vec4(air(c,place,1.),alpha);
      }`
  })));
  const airborne=(seeds,main)=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(seeds,3));
    group.add(new T.Points(g,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,...seeThrough(T),
      vertexShader:waves+rollerShader+airborneVertex+main,fragmentShader:atmosphere+airborneFragment})));
  };
  const fan=[];
  for (let i=0;i<Math.min(4200,clumps);i++) fan.push(i%2,random(),random());
  airborne(fan,`
    void main(){
      gl_Position=vec4(2.,2.,2.,1.);
      gl_PointSize=1.; opacity=0.;
      vec4 w=position.x<.5 ? wakes[0] : wakes[1], unused;
      if(w.w<.02) return;
      vec3 g=fract(sin(vec3(91.7,173.3,311.9)*(position.z+position.y*7.))*24634.6345);
      cut=g.xy*7.;
      vec2 dir=vec2(sin(w.z),cos(w.z)), beam=vec2(dir.y,-dir.x);
      float span=.42+.40*g.x, age=fract(clock/span+position.y)*span;
      float side=position.z<.5 ? -1. : 1., speed=min(6.5,.85*omega/k);
      vec2 from=w.xy-dir*(.55+speed*age)+beam*side*.16;
      vec3 p=surfaceAt(vec3(from.x,0.,from.y),unused);
      float up=(1.1+2.9*g.y*g.y)*w.w, wide=(.5+2.1*g.z)*w.w;
      vec3 v=vec3(beam.x*side*wide+dir.x*speed*.25,up,beam.y*side*wide+dir.y*speed*.25);
      p+=age*vec3(v.x,up-4.905*age,v.z);
      v.y=up-9.81*age;
      emit(p,v,.014+.065*g.x*g.x*g.x,.80*w.w*smoothstep(0.,.04,age)*(1.-smoothstep(.55,1.,age/span)));
    }`);
  // Drops of the landing. Each leaves the line at its own moment and then flies by itself, by speeds fitted to a computed landing.
  const burst=[];
  for (let i=0;i<clumps;i++) burst.push((i+random())/clumps,random(),random());
  airborne(burst,'uniform highp sampler2D sweptLight;'+acrossShader+`
    ${onSwept}
    void main(){
      gl_Position=vec4(2.,2.,2.,1.);
      gl_PointSize=1.; opacity=0.;
      if(face<=1. || lipAny<=0.) return;
      float x=columnX(position.x*float(textureSize(crestColumns,0).x-1),float(textureSize(crestColumns,0).x));
      if(acrossAt(x)<0.) return;
      vec4 crest=crestAcross(0,weightAcross), f=crestAcross(1,weightAcross), e=crestAcross(2,weightAcross), l=crestAcross(4,weightAcross);
      f.w=floor(f.w+.5);
      float D=max(.1,f.y), leaves=1.4*position.y, age=l.y/sqrt(D/9.81)-leaves;
      if(crest.w<=.1 || age<=0. || age>4.) return;
      vec3 g=fract(sin(vec3(91.7,173.3,311.9)*(position.z+position.y*7.+.37*f.w))*24634.6345);
      float up=2.05*exp(-.33*leaves)*(.45+.55*g.x), ahead=2.*exp(-leaves/.3)-.15+.5*(g.y-.5), aside=.6*(g.z-.5), rise=up*age-.5*age*age;
      if(rise<-.05) return;
      vec4 at=onSwept(meets().y,0);
      cut=g.xy*7.;
      vec3 p=vec3(x,at.x+e.y,at.y)+D*vec3(aside*age,rise,ahead*age/(1.+.3*age));
      float size=fract(g.x*17.+g.y*5.);
      emit(p,sqrt(9.81*D)*vec3(aside,up-age,ahead),D*(.008+.05*size*size*size*size),.85*smoothstep(0.,.05,age)*min(1.,2.*(crest.w-.1)));
    }`);
  for (const part of group.children) {
    // The landing comes after sea and lip (.45), whose depth hides what lies behind them, and before the drops. None writes depth.
    part.renderOrder=part.geometry===landed ? 3.4 : 4;
    part.frustumCulled=false;
  }
  return group;
}

// The frame's alpha tells finish() what is what: 1 for solids, 0 for water and its lip, below 0 by how much froth hides the water.
// Drops leave it as it is.
const seeThrough=T=>({blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor});
// Post passes: glare, exposure, ambient occlusion, grading, and temporal anti-aliasing if fine (computers).
function finish(T,renderer,fine) {
  const type=T.HalfFloatType, frame=new T.WebGLRenderTarget(1,1,{type,samples:4});
  frame.depthTexture=new T.DepthTexture(1,1);
  // gpu/renderer.js reads it: programs linked without a target are linked for this one.
  renderer.main=frame;
  const hollow=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false}));
  const glare=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2)), eye=new T.Camera();
  quad.frustumCulled=false;
  const pass=fragmentShader=>new T.ShaderMaterial({uniforms:{frame:{value:frame.texture},glare:{value:glare.texture},texel:{value:new T.Vector2()},grade:{value:0},vivid:{value:1.2},past:{value:null},keep:{value:0},light:{value:null},depths:{value:frame.depthTexture},shut:{value:null},unproject:{value:new T.Matrix4()},project:{value:new T.Matrix4()},occlusion:{value:0},step:{value:new T.Vector2()},nudge:{value:new T.Vector2()},share:{value:1},stands:{value:0},upward:{value:new T.Vector4()},seed:{value:0},balance:{value:new T.Vector3(1,1,1)},facing:{value:0},flare:{value:0},sunView:{value:new T.Vector3()}},
    depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform sampler2D frame,glare,past,shut;uniform highp sampler2D depths,light;uniform mat4 unproject,project;uniform float occlusion;uniform vec2 texel,step,nudge;uniform vec3 balance,sunView;uniform vec4 upward;uniform float share,grade,vivid,keep,seed,facing,flare,stands;varying vec2 at;float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}'+fragmentShader});
  // An eighth of the screen, in multiples of 16: its four smaller copies divide evenly.
  glare.texture.copies=4;
  // Glare: what exceeds .94 of white. Alpha holds the log of the brightness, for the meter.
  const bright=pass(`
    vec4 tap(vec2 p){vec3 c=clamp(texture2D(frame,p).rgb,0.,3.);return vec4(max(c-.94,0.)/(1.+max(c.r,max(c.g,c.b))),log(max(luma(c),.001)));}
    void main(){
      vec4 sum=vec4(0.);
      for(int i=0;i<4;i++) for(int j=0;j<4;j++) sum+=tap(at+texel*(2.*vec2(float(i),float(j))-3.));
      gl_FragColor=sum/16.;
    }`);
  // The depth copy has half the rows and columns of the frame. Read it by texel: by uv the taps flip.
  const sounding=`
    ivec2 pixelAt(vec2 p){ivec2 size=textureSize(depths,0);return clamp(ivec2(floor(p*vec2(size))),ivec2(0),size-1);}`;
  // Scalable ambient obscurance (McGuire et al. 2012). smoothen averages its 4 x 4 pattern away.
  const occlude=pass(sounding+`
    vec3 place(vec2 p){ivec2 i=pixelAt(p);vec4 q=unproject*vec4(2.*vec3((2.*vec2(i)+.5)*texel,texelFetch(depths,i,0).r)-1.,1.);return q.xyz/q.w;}
    // How much of the sky or sun froth hides o metres beside c. It has no depth, so the water behind it tells where it is: it
    // must be the same piece of water, and not lie below c, as behind a crest. Thin froth also stands lower.
    float veil(vec3 c,vec3 o){
      vec4 q=project*vec4(c+o,1.);
      vec2 p=.5+.5*q.xy/q.w;
      vec3 v=place(p)-c;
      float far=length(o)+.5*stands;
      float hides=clamp(-texture2D(frame,p).a,0.,1.);
      return hides*(.5+.5*hides)*(1.-smoothstep(1.5,3.,length(v-o)/far))*smoothstep(-.25,.05,dot(v,upward.xyz)/far);
    }
    void main(){
      vec3 c=place(at);
      if(-c.z>900.){gl_FragColor=vec4(1.,0.,0.,1.);return;}
      vec2 next=2.*texel;
      vec3 l=c-place(at-vec2(next.x,0.)), o=place(at+vec2(next.x,0.))-c, d=c-place(at-vec2(0.,next.y)), u=place(at+vec2(0.,next.y))-c;
      vec3 n=cross(abs(l.z)<abs(o.z)?l:o,abs(d.z)<abs(u.z)?d:u);
      n*=inversesqrt(max(dot(n,n),1e-20));
      // Creases of the water's own mesh are no hollows: what is near on the same water shades nothing.
      float wet=1.-clamp(texture2D(frame,at).a,0.,1.);
      float reach=max(.75,-.016*c.z), radius=min(.12,.5*reach*project[1][1]/-c.z), sum=0.;
      vec2 cell=mod(floor(gl_FragCoord.xy),4.);
      float turn=6.2831853*fract((cell.x+4.*cell.y)*.4375+.13*cell.y), aspect=texel.x/texel.y;
      for(int i=0;i<8;i++){
        float k=(float(i)+.5)/8., a=turn+float(i)*2.3999632;
        vec2 p=at+radius*k*vec2(cos(a)*aspect,sin(a));
        vec3 v=place(p)-c;
        float far=dot(v,v), up=dot(v,n)-.008*reach-.0007*-c.z, same=wet*(1.-clamp(texture2D(frame,p).a,0.,1.));
        sum+=max(0.,1.-far/(reach*reach))*max(0.,up)/sqrt(far+.0004)*(1.-same*(1.-.6*smoothstep(.1,.6,far/(reach*reach))));
      }
      float direct=.74*max(0.,dot(n,sunView)), shade=0.;
      if(stands*project[1][1]>-.024*c.z){
        // Froth is a ceiling stands metres up, twice its height: photos show its shade that wide. Seen from the water, equal shares of the
        // sky lie at stands*sqrt(u/(1-u)) metres. Without froth in the first half of them there is no shade.
        vec3 level=normalize(n+upward.xyz), side=normalize(cross(level,vec3(1.,0.,0.))), ahead=cross(level,side);
        float part=fract((5.*cell.x+3.*cell.y)/16.+.03), sky=0., sun=0., rise=dot(sunView,upward.xyz);
        for(int i=0;i<8;i++){
          if(i==4 && sky==0.) break;
          float k=mod(5.*float(i),8.), u=.115*(k+part), a=turn+k*2.3999632;
          sky+=veil(c,stands*sqrt(u/(1.-u))*(cos(a)*side+sin(a)*ahead))/8.;
        }
        // Its shadow in the sun, from the height of its top down to the water, blurred as froth scatters.
        vec3 along=(sunView-rise*upward.xyz)/max(rise,.35*length(sunView)+1.e-4);
        if(rise>0. && sky>0.) for(int i=0;i<4;i++){
          float high=.5*(float(i)+part)*stands, a=turn+float(i)*2.3999632;
          sun+=veil(c,high*along+.6*high*(cos(a)*side+sin(a)*ahead))/4.;
        }
        // Froth swallows no light, it scatters it: a gap between white walls is brighter than the water in front of them.
        shade=1.-(1.-sky*(1.-.65*sky))*(1.-.12*length(sunView)*sun*(1.-.5*sky));
      }
      gl_FragColor=vec4(mix(max(0.,1.-.62*sum),1.,direct/(.6+direct)),shade,0.,1.);
    }`);
  const smoothen=pass(sounding+`
    float deep(vec2 p){vec4 q=unproject*vec4(0.,0.,2.*texelFetch(depths,pixelAt(p),0).r-1.,1.);return -q.z/q.w;}
    void main(){
      vec2 sum=vec2(0.);
      float z=deep(at), all=0.;
      for(int i=-2;i<2;i++) for(int j=-2;j<2;j++){
        vec2 p=at+(vec2(float(i),float(j))+.5)*step;
        float w=max(.001,1.-abs(deep(p)-z)/(.4+.03*z));
        sum+=w*texture2D(shut,p).rg; all+=w;
      }
      // No shade far away, where neighbours at the horizon have nothing to do with each other.
      gl_FragColor=vec4(sum/all*vec2(1.,smoothstep(.024,.060,stands*project[1][1]/z)),0.,1.);
    }`);
  // Mean log brightness of the water (what lies under 1.5 to 4 m), or of the whole picture with little in view.
  // Looks at 16 x 16 points, all of them for a first picture, then 16 with each, one in every row and column.
  // x: the result. yzw: running means of all, of the water and of its share, in full floats: half ones lose small steps.
  const meter=pass('uniform float hidden;'+sounding+`
    void main(){
      vec3 sum=vec3(0.);
      int rounds=keep>0. ? 1 : 16;
      for(int j=0;j<rounds;j++) for(int i=0;i<16;i++){
        vec2 p=(vec2(float(i),mod(float(7*i+j)+seed,16.))+.5)/16.;
        float d=texelFetch(depths,pixelAt(p),0).r, w=0., l;
        // Behind the forecast nothing is drawn: the water right above it stands for what lies there, and goes on getting
        // darker towards the eye as it does there.
        float under=d<.0001 ? hidden-p.y : 0.;
        if(under>0.){ p.y=hidden; d=texelFetch(depths,pixelAt(p),0).r; }
        l=textureLod(glare,p,4.).a;
        if(under>0.) l-=.7*min(under,.2)/.12*clamp(textureLod(glare,p+vec2(0.,.12),4.).a-l,0.,.4);
        if(occlusion>0. && d<1.){
          vec4 q=unproject*vec4(2.*vec3(p,d)-1.,1.);
          w=1.-smoothstep(1.5,4.,dot(upward.xyz,q.xyz/q.w)+upward.w);
        }
        sum+=vec3(l,w*l,w);
      }
      sum=mix(sum/float(16*rounds),texelFetch(light,ivec2(0),0).gba,keep);
      gl_FragColor=vec4(mix(sum.x,sum.y/max(sum.z,1.e-4),smoothstep(.03,.12,sum.z)),sum);
    }`), hidden=meter.uniforms.hidden={value:0}, meters=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{type:T.FloatType,depthBuffer:false}));
  let metered=0, filmed={};
  // Grading: upscale, occlusion, glare, white balance, exposure, tone curve, motion blur, dither.
  const develop=pass(`
    float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    vec3 scene(){
      if(share>.99) return texture2D(frame,at).rgb;
      vec2 s=at/texel, c=floor(s-.5)+.5, f=s-c, w0=f*(-.5+f*(1.-.5*f)), w3=f*f*(.5*f-.5), w2=f*(.5+f*(2.-1.5*f)), w=1.-w0-w3;
      vec2 low=(c-1.)*texel, mid=(c+w2/w)*texel, high=(c+2.)*texel;
      float all=w.x*w.y+w0.x*w.y+w3.x*w.y+w.x*w0.y+w.x*w3.y;
      vec3 big=(w.x*w.y*texture2D(frame,mid).rgb+w0.x*w.y*texture2D(frame,vec2(low.x,mid.y)).rgb+w3.x*w.y*texture2D(frame,vec2(high.x,mid.y)).rgb
        +w.x*w0.y*texture2D(frame,vec2(mid.x,low.y)).rgb+w.x*w3.y*texture2D(frame,vec2(mid.x,high.y)).rgb)/all;
      vec3 a=texture2D(frame,c*texel).rgb, b=texture2D(frame,(c+vec2(1.,0.))*texel).rgb, d=texture2D(frame,(c+vec2(0.,1.))*texel).rgb, e=texture2D(frame,(c+1.)*texel).rgb;
      return clamp(big,min(min(a,b),min(d,e)),max(max(a,b),max(d,e)));
    }
    void main(){
      vec3 raw=scene(), c=min(raw,vec3(3.));
      if(occlusion>0.){
        // The froth's shade lies on the water, not on solids or on the froth over it, which is about 2.5 times as bright. Decided here,
        // at full size: on the half-size grid the gaps between lumps would jump as they move.
        vec2 open=texture2D(shut,at).rg;
        float flag=texture2D(frame,at).a, over=clamp(-flag,0.,1.), water=(1.-clamp(flag,0.,1.))*(1.-over)/(1.+1.5*over);
        c*=mix(vec3(1.),mix(vec3(.12,.19,.25),vec3(1.),open.r),occlusion)*(1.-water*open.g*vec3(1.,.96,.92));
      }
      c+=.55*textureLod(glare,at,.5).rgb+.5*textureLod(glare,at,2.2).rgb+.4*textureLod(glare,at,3.8).rgb;
      c*=balance;
      // The sea should reach .40, by a gain of 1.8 at most. Highlights are spared.
      float opened=mix(1.,clamp(.40/exp(texelFetch(light,ivec2(0),0).r),1.,1.8),grade);
      c*=pow(opened,1.-smoothstep(-1.4,.4,log(max(luma(c),1e-4))));
      float peak=max(c.r,max(c.g,c.b));
      if(peak>.70){
        float rolled=.70+.30*(1.-exp((.70-peak)/.45)), excess=peak-rolled;
        c=mix(c*(rolled/peak),vec3(rolled),1.-exp(-excess*sqrt(max(excess,0.))));
      }
      c=mix(c,c*c*(3.-2.*c),.22);
      vec3 rich=max(mix(vec3(luma(c)),c,vivid),0.);
      rich=mix(rich,1.-(1.-min(rich,1.))*(1.-min(rich,1.)),.05);
      rich=clamp(mix(rich,rich*rich*(3.-2.*rich),.12)*1.03,0.,1.);
      float y=luma(rich);
      rich*=1.-(.55+.135*facing)*exp(-pow(max(y,0.)/(.25+.055*facing),2.83));
      float top=max(rich.r,max(rich.g,rich.b));
      if(top>.62) rich*=(.62+.55*(top-.62)+.036*(1.-exp((.62-top)/.08)))/top;
      // Glare inside the lens, added in linear light. step is a uniform here, so clamp() picks the sRGB branch.
      if(flare>0.){
        vec3 l=mix(rich/12.92,pow((rich+.055)/1.055,vec3(2.4)),clamp((rich-.04045)*1e6,0.,1.))+flare;
        rich=mix(12.92*l,1.055*pow(l,vec3(1./2.4))-.055,clamp((l-.0031308)*1e6,0.,1.));
      }
      c=mix(c,rich,grade);
      // Motion blur. The last picture counts only where it fits the pixels round this one, or moving faces trail.
      if(keep>0.){
        vec3 last=texture2D(past,at).rgb, W=vec3(.2126,.7152,.0722);
        float r=dot(raw,W), lo=r, hi=r;
        for(int i=0;i<4;i++){
          float n=dot(texture2D(frame,at+texel*vec2(i==0 ? 1. : i==1 ? -1. : 0.,i==2 ? 1. : i==3 ? -1. : 0.)).rgb,W);
          lo=min(lo,n); hi=max(hi,n);
        }
        float y=dot(c,W), spread=y*max(hi-r,r-lo)/max(r,.02)+.012;
        c=mix(c,last,keep*(1.-smoothstep(spread,2.*spread,abs(dot(last,W)-y))));
      }
      vec2 p=gl_FragCoord.xy+5.588238*seed;
      gl_FragColor=vec4(c+(hash(p)+hash(p.yx+vec2(47.,13.))-1.)/255.,1.);
    }`);
  // Temporal anti-aliasing: shifted pictures add up while the camera rests. Also scales a small scene up.
  const resolve=pass(sounding+`
    vec3 ycocg(vec3 c){return vec3(.25*c.r+.5*c.g+.25*c.b,.5*c.r-.5*c.b,-.25*c.r+.5*c.g-.25*c.b);}
    vec3 near(vec2 p){return ycocg(min(texture2D(frame,p).rgb,vec3(3.)));}
    void main(){
      vec2 p=at-nudge, own=(floor(p/texel)+.5)*texel;
      vec3 h;
      if(share>.99){
        vec2 off=(p-own)/texel;
        vec3 c=near(own), a=near(own+vec2(texel.x,0.)), b=near(own-vec2(texel.x,0.)), d=near(own+vec2(0.,texel.y)), e=near(own-vec2(0.,texel.y));
        vec3 mean=(c+a+b+d+e)/5., spread=sqrt(max((c*c+a*a+b*b+d*d+e*e)/5.-mean*mean,0.))+.002;
        h=ycocg(texture2D(past,at).rgb)-mean;
        vec3 r=abs(h)/spread;
        h=mix(mean+h/max(1.,max(r.x,max(r.y,r.z))),c,keep<1. ? min(1.,keep*exp(-2.*dot(off,off))/.73) : 1.);
      } else {
        vec3 narrow=vec3(0.), broad=vec3(0.), mean=vec3(0.), square=vec3(0.);
        float wn=0., wb=0., wm=0.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
          vec2 q=own+vec2(float(x),float(y))*texel, d=(q-p)/texel;
          float far=dot(d,d), n=exp(-1.3*far/(share*share)), b=exp(-2.9*far), m=exp(-.9*far);
          vec3 c=near(q);
          narrow+=n*c; wn+=n; broad+=b*c; wb+=b; mean+=m*c; square+=m*c*c; wm+=m;
        }
        broad/=wb; mean/=wm; h=broad;
        if(keep<1.){
          vec4 q=unproject*vec4(2.*vec3(p,texelFetch(depths,pixelAt(p),0).r)-1.,1.);
          float still=smoothstep(0.,1.,dot(upward,vec4(q.xyz/q.w,1.)));
          vec3 spread=(sqrt(max(square/wm-mean*mean,0.))+.002+.008*still)*(1.15+1.35*still);
          h=ycocg(texture2D(past,at).rgb)-mean;
          vec3 r=abs(h)/spread;
          float cut=max(1.,max(r.x,max(r.y,r.z)));
          h=mix(mean+h/cut,narrow/max(wn,1.e-5),min(1.,keep*mix(1.3,1.,still)*wn/(2.4*share*share)));
          h=mix(h,broad,.8*smoothstep(1.5,4.,cut)*(1.-still));
        }
      }
      gl_FragColor=vec4(h.x+h.y-h.z,h.x+h.z,h.x-h.y-h.z,texture2D(frame,p).a);
    }`);
  const history=fine ? [0,1].map(()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})) : [];
  let rested=0;
  let films=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false})), exposed=false, age=0, rests=false, hollowed=false;
  const size=new T.Vector2(), drawn=new T.Vector2(), ahead=new T.Vector3();
  return {
    passes:[[bright,glare],[meter,meters[0]],[occlude,hollow[0]],[smoothen,hollow[1]],[develop,films[0]],...fine ? [[resolve,history[0]]] : []].map(([m,t])=>[new T.Mesh(quad.geometry,m),t]),
    // still: the camera has not moved. share: scene size over screen size. finer: see renderer.finer.
    begin(still,camera,share=1,finer) {
      renderer.finer=finer ?? [1,1];
      renderer.getDrawingBufferSize(size);
      drawn.set(Math.max(1,Math.round(size.x*share)),Math.max(1,Math.round(size.y*share)));
      rested=fine && still && camera ? rested+1 : 0;
      resolve.uniforms.nudge.value.set(0,0);
      if (rested) {
        // Halton shift within a pixel. It changes the camera's projection, which the caller restores after end().
        const k=rested%Math.ceil(8/(share*share))+1, halton=b=>{ let f=1, r=0; for (let i=k;i>0;i=Math.floor(i/b)) { f/=b; r+=f*(i%b); } return r-.5; };
        const P=camera.projectionMatrix.elements;
        resolve.uniforms.nudge.value.set(halton(2),halton(3)).divide(drawn);
        P[8]+=2*resolve.uniforms.nudge.value.x;
        P[9]+=2*resolve.uniforms.nudge.value.y;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      if (frame.width!==drawn.x || frame.height!==drawn.y || films[0].width!==size.x || films[0].height!==size.y) {
        // Past pictures have the size of the screen. They stay when only the scene changes its size, or the sea flashes sharp.
        exposed&&=films[0].width===size.x && films[0].height===size.y;
        frame.setSize(drawn.x,drawn.y);
        glare.setSize(16*Math.ceil(size.x/128),16*Math.ceil(size.y/128));
        for (const f of films) f.setSize(size.x,size.y);
        for (const f of history) f.setSize(size.x,size.y);
        resolve.uniforms.texel.value.set(1/drawn.x,1/drawn.y);
        resolve.uniforms.share.value=drawn.y/size.y;
        if (!exposed) rested=Math.min(rested,1);
        for (const f of hollow) f.setSize(Math.ceil(drawn.x/2),Math.ceil(drawn.y/2));
        occlude.uniforms.texel.value.set(1/drawn.x,1/drawn.y);
        smoothen.uniforms.step.value.set(1/hollow[0].width,1/hollow[0].height);
        bright.uniforms.texel.value.set(.125/glare.width,.125/glare.height);
      }
      // At rest the shade in hollows is renewed every third picture, and smoothed in the one after.
      rests=!fine && still && exposed && hollowed;
      age=!rests || age>=2 ? 0 : age+1;
      renderer.keepsDepth=!age;
      renderer.setRenderTarget(frame);
    },
    // keep: share of the last picture. view: the camera, or null for no occlusion. tint: hourLight().
    // direct: share of the sun. calm: height in metres above which nothing moves. adapt: seconds. take: film shot. stands: how wide
    // froth lays shade on the water, in metres. top: of what the forecast hides, from 0 to 1.
    end(grade,low,keep,cloud,view,tint,direct=0,calm=0,adapt=0,take=null,stands=0,top=0) {
      renderer.finer=[1,1];
      hidden.value=top+.04;
      develop.uniforms.grade.value=grade;
      const balance=develop.uniforms.balance.value.set(1,1,1);
      if (tint) {
        const light=[0,1,2].map(i=>.45*tint[6].getComponent(i)+.6*direct*tint[5].getComponent(i));
        const white=.2126*light[0]+.7152*light[1]+.0722*light[2], gain=light.map((x,i)=>1+(white/x-1)*[.45,0,0][i]);
        balance.set(...gain.map(x=>1+(x/gain[1]-1)*grade));
      }
      let facing=0, flare=0;
      if (view && tint) {
        const {smoothstep}=T.MathUtils, e=tint[8].y, flat=Math.sqrt(Math.max(0,1-e*e)), altitude=Math.asin(e)*180/Math.PI;
        view.getWorldDirection(ahead);
        const cos=ahead.x*tint[7].x*flat+ahead.y*e+ahead.z*tint[7].z*flat;
        const corner=Math.atan(Math.tan(view.fov*Math.PI/360)*Math.hypot(1,view.aspect))*180/Math.PI;
        const toward=1-smoothstep(Math.acos(Math.min(1,Math.max(-1,cos)))*180/Math.PI,corner,corner+15);
        facing=toward*smoothstep(altitude,6,12)*(1-smoothstep(altitude,25,40))*(1-tint[8].x);
        flare=toward*smoothstep(altitude,0,3)*(1-smoothstep(altitude,25,40))*(1-tint[8].x);
      }
      // A shot keeps the exposure of its first picture, and a ride its colour through all its shots.
      const shot=take?.shot, held=!!shot && shot===filmed.shot;
      if (held || shot?.ride && shot.ride===filmed.shot?.ride) facing=filmed.facing;
      filmed={shot,facing};
      develop.uniforms.facing.value=facing*grade;
      develop.uniforms.flare.value=.006*flare*grade;
      develop.uniforms.seed.value=(develop.uniforms.seed.value+1)%64;
      develop.uniforms.vivid.value=.95*(.97-.04*low-.10*cloud-.35*facing);
      const draw=(material,target)=>{ quad.material=material; renderer.setRenderTarget(target); renderer.render(quad,eye); };
      bright.uniforms.frame.value=develop.uniforms.frame.value=frame.texture;
      if (rested || fine && frame.height<size.y) {
        resolve.uniforms.past.value=history[0].texture;
        if (view) {
          const m=view.matrixWorld.elements;
          resolve.uniforms.unproject.value.copy(view.projectionMatrixInverse);
          resolve.uniforms.upward.value.set(m[1],m[5],m[9],m[13]-calm);
        }
        resolve.uniforms.keep.value=rested ? Math.max(.15,1/rested) : 1;
        draw(resolve,history[1]);
        bright.uniforms.frame.value=develop.uniforms.frame.value=history[1].texture;
        history.reverse();
      }
      draw(bright,glare);
      const now=performance.now();
      // A shot holds the exposure of its first picture.
      if (!held) {
        meter.uniforms.light.value=meters[0].texture;
        meter.uniforms.seed.value=develop.uniforms.seed.value;
        meter.uniforms.occlusion.value=view ? 1 : 0;
        if (view) {
          const m=view.matrixWorld.elements;
          meter.uniforms.unproject.value.copy(view.projectionMatrixInverse);
          meter.uniforms.upward.value.set(m[1],m[5],m[9],m[13]);
        }
        meter.uniforms.keep.value=!shot && metered && adapt ? Math.exp(-Math.min(.1,(now-metered)/1000)/adapt) : 0;
        draw(meter,meters[1]);
        develop.uniforms.light.value=meters[1].texture;
        meters.reverse();
      }
      metered=now;
      develop.uniforms.occlusion.value=view ? .70 : 0;
      hollowed=!!view;
      if (view && !age) {
        const u=occlude.uniforms, m=view.matrixWorld.elements;
        u.unproject.value.copy(view.projectionMatrixInverse);
        u.project.value.copy(view.projectionMatrix);
        u.stands.value=stands;
        u.upward.value.set(m[1],m[5],m[9],m[13]);
        const sun=occlude.uniforms.sunView.value.set(0,0,0);
        if (tint) {
          const e=tint[8].y, flat=Math.sqrt(Math.max(0,1-e*e));
          sun.set(tint[7].x*flat,e,tint[7].z*flat).transformDirection(view.matrixWorldInverse).multiplyScalar(direct);
        }
        draw(occlude,hollow[0]);
      }
      if (view && (!rests || age===1)) {
        smoothen.uniforms.unproject.value.copy(view.projectionMatrixInverse);
        smoothen.uniforms.project.value.copy(view.projectionMatrix);
        smoothen.uniforms.stands.value=stands;
        smoothen.uniforms.shut.value=hollow[0].texture;
        draw(smoothen,hollow[1]);
        develop.uniforms.shut.value=hollow[1].texture;
      }
      const input=develop.uniforms.frame.value===frame.texture ? frame : history[0];
      develop.uniforms.share.value=input===frame && frame.height<size.y ? frame.height/size.y : 1;
      develop.uniforms.texel.value.set(1/input.width,1/input.height);
      develop.uniforms.past.value=films[0].texture;
      develop.uniforms.keep.value=exposed ? keep : 0;
      draw(develop,films[1]);
      renderer.show(films[1].texture);
      renderer.setRenderTarget(null);
      films.reverse();
      exposed=true;
    }
  };
}

// Largest slope the slopes tile can hold, as a multiple of its rms. windLayer() decodes it.
const slopeRange=4;
// Bakes the repeating tiles. Fixed seeds: every visit and replay shows the same surface.
// slopes: RG slope. foam: R rank, G bubbles, B billows, A height.
// Uses nothing from outside but seeded(), as phones run its text in a worker: bakeSeaTiles().
function seaTiles(fine,{slopeRange,heapRepeat,heapSteep}) {
  let random=seeded(77);
  const byte=v=>Math.max(0,Math.min(255,Math.round(v)));
  const n=fine ? 512 : 256, wide=2*Math.PI/n;
  const bell=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random());
  const height=[new Float32Array(n*n),new Float32Array(n*n)], pull=[new Float32Array(n*n),new Float32Array(n*n)];
  let steep=0;
  for (let v=-(n>>1);v<n>>1;v++) for (let u=-(n>>1);u<n>>1;u++) {
    const q=Math.hypot(u,v);
    if (q<1.9 || q>n/12) continue;
    const ahead=v/q, spread=q/(n/12);
    const much=Math.sqrt((1-.55*spread)*ahead**4+.10+.30*spread)/(q*q)*(ahead<0 ? .35 : 1);
    const j=((v+n)%n)*n+(u+n)%n, re=much*bell(), im=much*bell();
    height[0][j]=re; height[1][j]=im;
    pull[0][j]=re/q; pull[1][j]=im/q;
    steep+=.5*(re*re+im*im)*(q*wide)**2;
  }
  const cosine=Float32Array.from({length:n},(_,i)=>Math.cos(wide*i)), sine=Float32Array.from({length:n},(_,i)=>Math.sin(wide*i));
  const lineRe=new Float32Array(n), lineIm=new Float32Array(n), order=new Uint16Array(n);
  for (let i=1;i<n;i++) order[i]=order[i>>1]>>1 | (i&1 ? n>>1 : 0);
  function transform([re,im]) {
    for (const [step,row] of [[1,n],[n,1]]) for (let k=0;k<n*row;k+=row) {
      for (let i=0;i<n;i++) { lineRe[order[i]]=re[k+i*step]; lineIm[order[i]]=im[k+i*step]; }
      for (let half=1;half<n;half*=2) for (let l=0;l<half;l++) {
        const c=cosine[l*(n>>1)/half], s=sine[l*(n>>1)/half];
        for (let a=l;a<n;a+=2*half) {
          const b=a+half, x=lineRe[b]*c-lineIm[b]*s, y=lineRe[b]*s+lineIm[b]*c;
          lineRe[b]=lineRe[a]-x; lineIm[b]=lineIm[a]-y;
          lineRe[a]+=x; lineIm[a]+=y;
        }
      }
      for (let i=0;i<n;i++) { re[k+i*step]=lineRe[i]; im[k+i*step]=lineIm[i]; }
    }
    return re;
  }
  const at=(field,x,y)=>{
    const i=Math.floor(x), k=Math.floor(y), a=x-i, b=y-k;
    const x0=i&(n-1), x1=i+1&(n-1), y0=(k&(n-1))*n, y1=(k+1&(n-1))*n;
    return (field[y0+x0]*(1-a)+field[y0+x1]*a)*(1-b)+(field[y1+x0]*(1-a)+field[y1+x1]*a)*b;
  };
  const crest=transform(height), carry=transform(pull), moved=new Float32Array(n*n);
  const reach=.28/Math.sqrt(steep)/wide/2;
  for (let y=0,j=0;y<n;y++) for (let x=0;x<n;x++,j++) {
    let a=x, b=y;
    for (let t=0;t<3;t++) {
      const dx=at(carry,a+1,b)-at(carry,a-1,b), dy=at(carry,a,b+1)-at(carry,a,b-1);
      a+=.75*(x-reach*dx-a);
      b+=.75*(y-reach*dy-b);
    }
    moved[j]=at(crest,a,b);
  }
  const sx=new Float32Array(n*n), sy=new Float32Array(n*n);
  let power=0;
  for (let y=0,j=0;y<n;y++) for (let x=0;x<n;x++,j++) {
    sx[j]=moved[y*n+(x+1&(n-1))]-moved[y*n+(x-1&(n-1))];
    sy[j]=moved[(y+1&(n-1))*n+x]-moved[(y-1&(n-1))*n+x];
    power+=(sx[j]**2+sy[j]**2)/(n*n);
  }
  const gain=1/Math.sqrt(power), slopes=new Uint8Array(4*n*n);
  for (let j=0;j<n*n;j++) {
    const x=sx[j]*gain, y=sy[j]*gain;
    slopes.set([byte(128+127*x/slopeRange),byte(128+127*y/slopeRange),0,255],4*j);
  }
  random=seeded(222060429);
  const m=fine ? 512 : 256;
  function billow(cells) {
    const knots=Float32Array.from({length:cells*cells},()=>random()), out=new Float32Array(m*m);
    const at=(p,q)=>knots[q%cells*cells+p%cells];
    for (let y=0,j=0;y<m;y++) for (let x=0;x<m;x++,j++) {
      const a=x*cells/m, b=y*cells/m, i=Math.floor(a), k=Math.floor(b);
      let u=a-i, v=b-k;
      u*=u*(3-2*u); v*=v*(3-2*v);
      out[j]=(at(i,k)*(1-u)+at(i+1,k)*u)*(1-v)+(at(i,k+1)*(1-u)+at(i+1,k+1)*u)*v;
    }
    return out;
  }
  function bubbles(cells,warp,reach) {
    const px=Float32Array.from({length:cells*cells},()=>random()), py=Float32Array.from({length:cells*cells},()=>random());
    const near=new Float32Array(m*m), wall=new Float32Array(m*m), cell=new Uint16Array(m*m);
    for (let y=0,j=0;y<m;y++) for (let x=0;x<m;x++,j++) {
      const a=x*cells/m+(warp[0][j]-.5)*reach+cells, b=y*cells/m+(warp[1][j]-.5)*reach+cells;
      const i=Math.floor(a), k=Math.floor(b);
      let first=9, second=9;
      for (let q=k-1;q<=k+1;q++) for (let p=i-1;p<=i+1;p++) {
        const c=q%cells*cells+p%cells, dx=p+px[c]-a, dy=q+py[c]-b, d=dx*dx+dy*dy;
        if (d<first) { second=first; first=d; cell[j]=c; } else if (d<second) second=d;
      }
      near[j]=Math.sqrt(first);
      wall[j]=Math.sqrt(second)-near[j];
    }
    return {near,wall,cell,px,py};
  }
  const low=billow(5), mid=billow(13), high=billow(37), grit=billow(111);
  const warp=[new Float32Array(m*m),new Float32Array(m*m)];
  for (let j=0;j<m*m;j++) {
    const k=(j+m*(m>>1)+(m>>2))%(m*m);
    warp[0][j]=.6*mid[j]+.4*high[j];
    warp[1][j]=.6*mid[k]+.4*high[k];
  }
  const large=bubbles(9,warp,1.5), small=bubbles(27,warp,1.9), fizz=bubbles(fine ? 80 : 48,warp,1);
  const lace=new Float32Array(m*m), foam=new Uint8Array(4*m*m);
  for (let j=0;j<m*m;j++) {
    lace[j]=1.25*Math.exp(-large.wall[j]*4.2)+.55*Math.exp(-small.wall[j]*4)+.30*(low[j]-.5)+.38*(mid[j]-.5)
      +.3*(high[j]-.5)+.22*(.5-fizz.near[j])+.16*(grit[j]-.5);
    foam[4*j+1]=byte(255*(1.02-.95*fizz.near[j]-.3*small.near[j]+.16*(grit[j]-.5)));
    foam[4*j+2]=byte(255*(.3*low[j]+.34*mid[j]+.22*high[j]+.17*Math.max(0,1-small.near[j])));
    const o=(j+m*(m>>1)+(m>>1))%(m*m), dome=b=>Math.sqrt(Math.max(0,1-(b.near[o]/.95)**2));
    foam[4*j+3]=byte(255*(.50*dome(large)+.31*dome(small)+.19*dome(fizz)));
  }
  const bins=new Uint32Array(65536), bin=v=>Math.max(0,Math.min(65535,Math.floor((v+2)*13000)));
  for (const v of lace) bins[bin(v)]++;
  for (let i=1;i<bins.length;i++) bins[i]+=bins[i-1];
  for (let j=0;j<m*m;j++) foam[4*j]=byte(255*bins[bin(lace[j])]/(m*m));
  // heap, heapRepeat metres a tile: R billows, G small lobes, BA slope per metre in units of heapSteep.
  const wrap=m-1, look=(f,x,y)=>f[(y&wrap)*m+(x&wrap)];
  const boxed=(f,k)=>{
    const across=new Float32Array(m*m), out=new Float32Array(m*m), r=k>>1;
    for (let y=0;y<m;y++) {
      let t=0;
      for (let i=-r;i<=r;i++) t+=look(f,i,y);
      for (let x=0;x<m;x++) { across[y*m+x]=t/k; t+=look(f,x+r+1,y)-look(f,x-r,y); }
    }
    for (let x=0;x<m;x++) {
      let t=0;
      for (let i=-r;i<=r;i++) t+=look(across,x,i);
      for (let y=0;y<m;y++) { out[y*m+x]=t/k; t+=look(across,x,y+r+1)-look(across,x,y-r); }
    }
    return out;
  };
  const domes=Float32Array.from({length:m*m},(_,j)=>foam[4*j+3]/255), soft=Float32Array.from({length:m*m},(_,j)=>foam[4*j+2]/255);
  const domes3=boxed(domes,3), domes7=boxed(domes,7), relief=new Float32Array(m*m), heap=new Uint8Array(4*m*m);
  for (let y=0,j=0;y<m;y++) for (let x=0;x<m;x++,j++) {
    const small=look(domes3,3*y+(m>>4),3*x+(m*3>>4)), smaller=look(domes7,7*y+(m>>1),(m>>1)-7*x);
    const billows=.50*soft[j]+.34*look(domes,y+(m/5|0),(m*3>>3)-x)+.16*small;
    relief[j]=billows+.05*(small+smaller);
    heap[4*j]=byte(255*billows);
    heap[4*j+1]=byte(255*.5*(small+smaller));
  }
  const apart=2*heapRepeat/m;
  for (let y=0,j=0;y<m;y++) for (let x=0;x<m;x++,j++) {
    heap[4*j+2]=byte(127.5+127.5*(look(relief,x+1,y)-look(relief,x-1,y))/apart/heapSteep);
    heap[4*j+3]=byte(127.5+127.5*(look(relief,x,y+1)-look(relief,x,y-1))/apart/heapSteep);
  }
  // rock: R relief of split blocks, G joints, B stains.
  const slab=bubbles(7,warp,1.1), block=bubbles(19,warp,.9), chip=bubbles(53,warp,.8), rock=new Float32Array(4*m*m);
  const facet=(b,j,cells)=>{
    const c=b.cell[j], turn=6.2832*b.px[c]*7, x=(j%m)*cells/m, y=Math.floor(j/m)*cells/m;
    let dx=x-c%cells-b.px[c], dy=y-Math.floor(c/cells)-b.py[c];
    dx-=Math.round(dx/cells)*cells;
    dy-=Math.round(dy/cells)*cells;
    return b.py[c]*.75+.42*(dx*Math.cos(turn)+dy*Math.sin(turn));
  };
  for (let j=0;j<m*m;j++) {
    const ridge=1-Math.abs(2*mid[j]-1), joint=Math.min(1,3.4*slab.wall[j])*Math.min(1,.45+3*block.wall[j])*Math.min(1,.7+2*chip.wall[j]);
    rock[4*j]=.08+.34*facet(slab,j,7)+.25*facet(block,j,19)+.12*facet(chip,j,53)+.16*ridge+.12*low[j]+.05*grit[j];
    rock[4*j+1]=joint;
    rock[4*j+2]=.45*low[j]+.35*mid[j]+.2*high[j];
    rock[4*j+3]=1;
  }
  return {slopes,foam,heap,rock};
}
// The tiles as textures, blank until they are baked. Computers bake at once, phones in a worker, or here if it fails.
function bakeSeaTiles(T,fine) {
  const {toHalfFloat,fromHalfFloat}=T.DataUtils, limits={slopeRange,heapRepeat,heapSteep}, tiles={};
  for (const name of ['slopes','foam','heap']) tiles[name]=patterned(T,new Uint8Array(4),1,fine ? 8 : 4);
  for (const name of ['rock','rockSlope']) tiles[name]=patterned(T,new Uint16Array(4),1,fine ? 8 : 2);
  let done=false, worker=null;
  const fill=made=>{
    if (done) return;
    done=true;
    worker?.terminate();
    const m=Math.sqrt(made.rock.length/4), rock=Uint16Array.from(made.rock,v=>toHalfFloat(Math.min(1,Math.max(0,v)))), rockSlope=new Uint16Array(4*m*m);
    // rockSlope: slope of R in RG, of B in BA.
    for (const c of [0,2]) for (let y=0;y<m;y++) for (let x=0;x<m;x++) {
      const at=(x,y)=>fromHalfFloat(rock[4*((y+m)%m*m+(x+m)%m)+c]), j=4*(y*m+x)+c;
      rockSlope[j]=toHalfFloat(.5*m*(at(x+1,y)-at(x-1,y)));
      rockSlope[j+1]=toHalfFloat(.5*m*(at(x,y+1)-at(x,y-1)));
    }
    for (const [name,data] of Object.entries({...made,rock,rockSlope})) {
      const size=Math.sqrt(data.length/4);
      tiles[name].image={data,width:size,height:size};
      tiles[name].needsUpdate=true;
    }
  };
  const here=()=>{ if (!done) fill(seaTiles(fine,limits)); };
  if (fine) here();
  else try {
    const code=`${seeded}${seaTiles}onmessage=({data})=>{ const made=seaTiles(false,data); postMessage(made,Object.values(made).map(a=>a.buffer)); }`;
    worker=new Worker(URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
    worker.onmessage=({data})=>fill(data);
    worker.onerror=here;
    worker.postMessage(limits);
  } catch { here(); }
  return {tiles,baked:()=>done,hurry:here};
}

// sceneTint is hourLight(): 0 whole scene, 1 horizon away from the sun, 2 towards it, 3 low sky, 4 high sky,
// 5 sunlight, 6 skylight, 7 xz way to the sun, y how low it is, 8 cloud cover, sine of its height, aureole,
const atmosphere = `
// 9 x how low the sun is for the sky's colours, yz for daylit(), 10 sun as seen in the sky,
// 11 balance of sky, sun and ground light for white water, 12 the same for land, with the sun held back.
uniform vec3 sceneTint[13];
// Sun and sky add as squares of display colours. lit: share of the sun, up: normal.y, ground: albedo nearby.
vec3 daylit(vec3 p,vec3 sky,vec3 tone,float lit,float up,float ground,float facing){
  vec3 t=tone*tone, sun=sceneTint[5]*sceneTint[5]*mix(vec3(luma(t)),t,.24);
  float back=ground*(.5-.5*clamp(up,-1.,1.));
  float open=(1.-smoothstep(.94,.99,up))*sceneTint[9].z*max(1.-smoothstep(-.10,.05,facing),.5-.5*smoothstep(0.,.15,lit));
  return sqrt(max((p.x+(1.-p.x)*open)*sky*sky+(p.y*max(lit,0.)+back*p.z)*sun+back*sceneTint[9].y*sceneTint[6]*sceneTint[6],0.));
}
vec3 daylight(vec3 sky,vec3 tone,float lit,float up,float ground,float facing){ return daylit(sceneTint[12],sky,tone,lit,up,ground,facing); }
float sunSide(vec3 way){
  float side=.5+.5*dot(way.xz,sceneTint[7].xz)*inversesqrt(max(dot(way.xz,way.xz),1e-12));
  return side*side*mix(1.,side*side,sceneTint[9].x);
}
vec3 horizonLight(vec3 way){ return mix(sceneTint[1],sceneTint[2],sunSide(way)); }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
// Cosine of the angle to the sun.
float towardSun(vec3 way){
  float e=sceneTint[8].y, across=sqrt(max(0.,1.-e*e));
  return dot(way,vec3(sceneTint[7].x*across,e,sceneTint[7].z*across))*inversesqrt(max(dot(way,way),1e-12));
}
vec3 aureole(vec3 way){
  float c=towardSun(way);
  float q=max(1.5625-1.5*c,.0625);
  vec3 sun=mix(vec3(luma(sceneTint[10])),sceneTint[10],.35);
  float glow=sceneTint[8].z*max(0.,(1.+c*c)/(q*sqrt(q))-1.);
  float held=mix(.60,.13,smoothstep(.22,.36,sceneTint[8].y));
  glow=held*log(1.+glow/held);
  return sun*vec3(1.,.94,.84)*glow;
}
vec3 sunHaze(vec3 way,vec3 c){
  float e=sceneTint[8].y, r=inversesqrt(max(dot(way,way),1e-12)), h=max(0.,way.y*r);
  float near=smoothstep(.55,.95,towardSun(way));
  vec3 sun=sceneTint[10]/max(luma(sceneTint[10]),.001);
  return mix(c,.64*mix(vec3(1.),sun,.12),near*exp(-26.*h*h)*smoothstep(-.02,.09,e)*(1.-sceneTint[8].x));
}
vec3 farLight(vec3 way){ vec3 c=sunHaze(way,horizonLight(way)); return sqrt(c*c+.25*aureole(way)); }
float veil(vec3 way,float haze){
  float once=min(1.,pow(1.5625/max(1.5625-1.5*towardSun(way),.0625),1.5));
  return mix(1.,mix(once,1.,.4),(1.-haze)*(1.-sceneTint[8].x)*smoothstep(-.02,.09,sceneTint[8].y));
}
float regionalAir() { return 1.-smoothstep(1450.,6000.,cameraPosition.y); }
// The mirror camera hangs upside down. Its height tells nothing: in a trough the film is below the mean sea too.
bool inMirror() { return viewMatrix[1][1]<0.; }
// Haze of three exponential layers: aerosol 1200 m deep, air 8000 m, salt thrown up by the surf 14 m.
vec3 air(vec3 colour, vec3 point, float weight) {
  vec3 path = cameraPosition-point;
  float range = length(path);
  vec3 scale=vec3(1200.,8000.,14.);
  float eye=abs(cameraPosition.y), ground=max(0.,point.y);
  vec3 dz=max(vec3(.001),abs(eye-ground)/scale);
  vec3 density=exp(-min(eye,ground)/scale)*(1.-exp(-dz))/dz;
  float haze=1.-exp(-range*dot(density,vec3(mix(.20,.34,sceneTint[8].x)/1200.,.00001356,1./2800.)));
  // The mirror picture is dimmed once, when the water is shaded.
  vec3 tint=inMirror() ? vec3(1.) : sceneTint[0];
  return mix(colour,farLight(-path)*veil(-path,haze),weight*haze)*tint;
}`;

// Carry the same coastal veil across shrub and terrain levels of detail.
// Keep the waterline clear, and lift the veil for the overhead map.
const uplandAir=atmosphere+`
vec3 hillAir(vec3 colour,vec3 point,float weight) {
  float range=distance(point,cameraPosition);
  float haze=smoothstep(2.,12.,point.y)*(1.-smoothstep(140.,820.,abs(cameraPosition.y)));
  haze*=.16*smoothstep(340.,1150.,range)+.32*smoothstep(850.,2600.,range);
  return air(mix(colour,farLight(point-cameraPosition),haze),point,weight);
}`;

const light = `
uniform vec3 sunDir;
uniform float directSun, skySun;
uniform sampler2D grain;
uniform float clock;
float noiseAt(vec2 p){return texture2D(grain,p/256.).r;}
// The same at a size set by hand: cells per pixel.
float grainAt(vec2 p,float cells){return textureLod(grain,p/256.,log2(max(1.,cells))).r;}
float noiseAcross(vec2 p,vec2 dx,vec2 dy){
  vec2 major=dot(dx,dx)>dot(dy,dy) ? dx : dy;
  float big=length(major), small=abs(dx.x*dy.y-dx.y*dy.x)/max(big,1.e-6);
  float lod=log2(max(max(small,big/3.),1.e-3));
  vec2 q=p/256., d=major/768.;
  return (textureLod(grain,q-d,lod).r+textureLod(grain,q,lod).r+textureLod(grain,q+d,lod).r)/3.;
}
vec3 cloudGrain(vec2 at,float pixel){
  vec3 direct=texture2D(grain,at).rgb;
  return pixel>0. ? direct : textureLod(grain,at,1.5).rgb;
}
uniform vec2 windVelocity;
uniform float cloudBias;
#ifdef VOLUME_SKY
uniform int cloudSteps;
#endif
// pixel: angle of a pixel, 0 for a reflection. cloudTransmission() repeats the clouds in JS: change both.
vec3 sky(vec3 v,float pixel){
  float h=max(0.,v.y), sun=max(dot(v,sunDir),0.);
  float low=sceneTint[9].x, shine=sceneTint[7].y;
  vec3 band=mix(sceneTint[3],vec3(luma(sceneTint[3]))*vec3(1.02,1.,.96),low*sunSide(v));
  vec3 c=mix(mix(horizonLight(v),band,1.-exp(-mix(8.5,13.,low)*h)),sceneTint[4],1.-exp(-mix(16.,24.,low)*h*h));
  c=sunHaze(v,c);
  c=sqrt(c*c+aureole(v));
  vec2 drift=windVelocity*clock/1200.;
  vec2 ray=v.xz/max(.055,h);
  float haze=smoothstep(.05,.23,h);
  float transmission=1.;
  float overcast=smoothstep(.05,.25,cloudBias);
  float under=overcast*smoothstep(.03,.26,h)*(1.-low);
  float deck=.85*overcast*(1.-low*smoothstep(.10,.32,h));
  vec3 cover=mix(mix(horizonLight(v),vec3(.772,.785,.798),1.-exp(-7.*h)),mix(sceneTint[3],mix(sceneTint[3],sceneTint[4],.62),1.-exp(-6.*h)),.85*low);
  c=mix(c,cover,overcast*mix(1.,smoothstep(.0,.17,h),low));
#ifdef VOLUME_SKY
  if(h>.05 && cloudBias>-.5){
    vec3 scatter=vec3(0.);
    vec3 illumination=mix(vec3(.97,.99,1.),mix(sceneTint[3],sceneTint[2],.62),shine);
    vec2 mid=(ray*1.075-drift)*2.35;
    float erosion=.095*cloudGrain((mid*9.)/256.,pixel).r+.046*cloudGrain((mid*23.)/256.,pixel).r+.019*cloudGrain((mid*45.)/256.,pixel).r;
    for(int i=0;i<cloudSteps;i++){
      float y=(float(i)+.5)/float(cloudSteps);
      vec2 p=(ray*(1.+.15*y)-drift)*2.35;
      vec2 n=cloudGrain(p/256.,pixel).rg;
      float macro=mix(n.x,n.y,y*.66);
      vec2 detail=cloudGrain(mix(mid,p,.55)*(3.5/256.),pixel).gb;
      float shape=.625*macro+.215*mix(detail.x,detail.y,y)+erosion;
      float density=max(0.,shape+cloudBias-.5-.59*(y-.44)*(y-.44));
      vec2 sunSample=cloudGrain((p+.32*sunDir.xz)/256.,pixel).rg;
      float lightCloud=mix(sunSample.x,sunSample.y,(y+.2)*.66);
      float lightness=clamp(.8+2.4*(macro-lightCloud)+.53*y-2.4*density-.47*macro,0.,1.);
      vec3 lit=mix(mix(vec3(.38,.50,.68),mix(sceneTint[3],sceneTint[4],.25+.5*clamp(2.5*h,0.,1.)),shine),illumination*mix(vec3(1.),vec3(.84,.88,.925),under),.12+.88*max(skySun,deck)*lightness+.22*overcast*shine);
      float opacity=1.-exp(-density*15.75/float(cloudSteps)/max(.24,h));
      scatter+=transmission*opacity*lit;
      transmission*=1.-opacity;
    }
    c=mix(c,c*transmission+scatter,haze);
  }
#else
  vec2 p=(ray*1.075-drift)*2.35;
  float cloud=.63*cloudGrain((p)/256.,pixel).r+.25*cloudGrain((3.5*p)/256.,pixel).r+.12*cloudGrain((11.*p)/256.,pixel).r;
  transmission=1.-smoothstep(.46,.76,cloud+cloudBias);
  c=mix(c,mix(vec3(.95,.96,.95),mix(sceneTint[3],sceneTint[2],.7),shine)-overcast*vec3(.32,.26,.17)*(1.+.9*under),(1.-transmission)*haze);
#endif
  if(overcast>0.){
    vec2 q=v.xz/(h+.13)-.6*drift;
    float roll=.52*cloudGrain((q*2.1+3.)/256.,pixel).r+.30*cloudGrain((q*vec2(5.7,7.9))/256.,pixel).r+.18*cloudGrain((q*19.)/256.,pixel).r;
    c*=mix(1.,.90+.19*smoothstep(.20,.80,roll),overcast*smoothstep(.0,.14,h));
  }
  float wide=sun*sun; wide*=wide; wide*=wide;
  c+=sceneTint[10]*vec3(.24,.17,.10)*low*(1.-overcast)*wide*exp(-6.*h);
  float light=skySun*mix(1.,transmission,haze);
  c+=light*sceneTint[10]*vec3(1.,.92,.80)*.34*pow(sun,1800.);
  if(pixel>0.) {
    float radius=.004652;
    float disc=1.-smoothstep(radius-.5*pixel,radius+.5*pixel,length(v-sunDir));
    c+=disc*light*(1.-overcast)*vec3(1.,.89,.72);
  }
  return c;
}`;

const staticShadow = `
// 1 in full shadow. bias is a share of the 2600 m depth range of the light's camera.
float shadowAt(highp sampler2DShadow depthMap, mat4 vp, vec3 p, float bias) {
  vec3 q=(vp*vec4(p,1.)).xyz*.5+.5;
  q.z-=bias;
  float edge=max(abs(q.x-.5),abs(q.y-.5));
  return edge>=.5 ? 0. : (1.-texture(depthMap,q))*(1.-smoothstep(.43,.5,edge));
}
// Two maps side by side: the whole beach, and finer the ground before the camera.
// One texture, as the sea shader already samples 16, the default limit of WebGPU.
uniform highp sampler2DShadow groundDepth;
uniform mat4 groundVP[2];
// x: how dark. y: how far inside the map, 0 at its rim.
vec2 landMap(int part, vec3 p, vec3 n) {
  mat4 vp=groundVP[part];
  vec3 across=vec3(vp[0].x,vp[1].x,vp[2].x), up=vec3(vp[0].y,vp[1].y,vp[2].y), away=vec3(vp[0].z,vp[1].z,vp[2].z);
  float size=float(textureSize(groundDepth,0).y), flat2=dot(across,across), deep=dot(away,away), facing=dot(n,away);
  if (facing>0.) { n=-n; facing=-facing; }
  float cosine=clamp(-facing*inversesqrt(deep),0.,1.);
  vec3 q=(vp*vec4(p+n*(1.45*inversesqrt(flat2)/size*sqrt(1.-cosine*cosine)+.02),1.)).xyz*.5+.5;
  float inside=1.-smoothstep(.43,.49,max(abs(q.x-.5),abs(q.y-.5)));
  if (inside<=0.) return vec2(0.);
  vec2 slope=-vec2(dot(n,across),dot(n,up))/flat2*deep/min(facing,-.06*sqrt(deep));
  vec2 f=fract(q.xy*size-.5), a=3.-2.*f, b=1.+2.*f, lo=-((1.-f)/a+f)/size, hi=(1.+f/b-f)/size;
  float lit=0.;
  for(int i=0;i<4;i++){
    bool right=i==1 || i==3, top=i>1;
    vec2 d=vec2(right ? hi.x : lo.x,top ? hi.y : lo.y);
    lit+=(right ? b.x : a.x)*(top ? b.y : a.y)*texture(groundDepth,vec3((q.x+d.x+float(part))*.5,q.y+d.y,q.z-.00005+dot(d,slope)));
  }
  return vec2(1.-lit/16.,inside);
}
// 1 where the edge that throws the shadow is far towards the sun, so that the shadow is soft.
float landFar(vec3 p) {
  vec3 q=(groundVP[0]*vec4(p,1.)).xyz*.5+.5;
  int size=textureSize(groundDepth,0).y;
  ivec2 at=clamp(ivec2(floor(q.xy*float(size)-.5)),ivec2(1),ivec2(size-3));
  float first=min(min(texelFetch(groundDepth,at-1,0),texelFetch(groundDepth,at+2,0)),min(texelFetch(groundDepth,at+ivec2(2,-1),0),texelFetch(groundDepth,at+ivec2(-1,2),0)));
  return smoothstep(20.,60.,2600.*(q.z-first));
}
float landShadow(vec3 p, vec3 n) {
  float soft=landFar(p);
  vec2 near=soft<1. ? landMap(1,p,n) : vec2(0.);
  near.y*=1.-soft;
  if (near.y>=1.) return near.x;
  vec2 all=landMap(0,p,n);
  return mix(all.x*all.y,near.x,near.y);
}
`;
const swellLight=`
uniform highp sampler2DShadow swellDepth;
uniform mat4 swellVP;
uniform float swellCast;
float swellShade(vec3 p){
  if(swellCast<=0.) return 0.;
  float dark=0.;
  for(int i=0;i<4;i++){
    vec2 at=vec2(float(i)-1.5,mod(float(i)*2.,4.)-1.5+step(2.,float(i)));
    dark+=shadowAt(swellDepth,swellVP,p+.42*vec3(at.x,0.,at.y),.06/2600.);
  }
  return swellCast*smoothstep(.25,1.,.25*dark);
}
`;
const landLight = staticShadow + `
float visibilityAt(vec3 point,vec3 plane) {
  return 1.-landShadow(point,plane);
}`;
// Wash at the waterline, in the sea and the land shader. They supply face, omega, k, clock and foamTile.
const swashLayer=`
uniform vec3 incidence;
float swashReach(float grade){
  float scale=sqrt((face/1.5)*1.56*(.563*grade*grade+.004))*6.2831853/omega;
  return min(17.,.35*scale/grade);
}
float swashAge(vec2 p){
  float phase=omega*(clock-2.)+k*p.x*incidence.x;
  return fract(phase/6.2831853+.35*(texture2D(grain,vec2(p.x*.00018,.37)).g-.5))*6.2831853/omega;
}
struct Wash { float weight, film, amount, thick, damp; vec2 flow; };
// height: ground above the still water in metres. grade: its slope. flow: place that moves with the film.
Wash washAt(vec2 p,float strength,float height,float grade) {
  Wash w=Wash(0.,0.,0.,0.,0.,p);
  float weight=strength*(1.-smoothstep(.15,.26,grade))*smoothstep(.08,.47,face)
    *(1.-smoothstep(640.,740.,max(abs(p.x),abs(p.y))));
  float slope0=clamp(grade,.022,.12);
  float along=height/slope0+5.*(texture2D(grain,p*.00033).b-.5)+2.6*(texture2D(grain,p*.0011).g-.5);
  if (weight<.01 || along>21. || along<-16.) return w;
  w.weight=weight*smoothstep(-16.,-10.,along);
  vec3 detail=texture2D(grain,p*.0042).rgb-.5;
  vec3 bands=texture2D(grain,p*.00038).rgb-.5;
  float cycle=swashAge(p)*omega/6.2831853;
  float t=min(cycle/.36,(1.-cycle)/.64);
  float reach=swashReach(slope0)*(.78+.34*bands.b);
  float excursion=reach*t*(2.-t);
  w.flow=vec2(p.x,p.y-.84*excursion);
  float front=excursion+.64*detail.r+1.32*bands.r+.40*(texture2D(foamTile,p*vec2(.19,.11)).b-.5)+.16*(texture2D(foamTile,p*.83).b-.5);
  float depth=front-along, inside=max(0.,depth);
  float rush=1.-smoothstep(.28,.44,cycle), recede=smoothstep(.28,.55,cycle)*(1.-smoothstep(.94,1.,cycle));
  w.film=smoothstep(-.04,.07,depth);
  w.thick=max(0.,-height)+slope0*min(6.,inside)*.35;
  w.damp=1.-smoothstep(-.6,1.1,along-reach-1.32*bands.r-.64*detail.r);
  float patches=.25+1.5*smoothstep(.34,.70,texture2D(grain,w.flow*vec2(.0019,.0034)).g);
  float lip=(.74+.30*rush)*exp(-inside/(.16+.42*rush));
  w.amount=clamp(max(lip,patches*(.40*exp(-inside/2.6)+.26*exp(-inside/9.))),0.,.97)*w.film;
  w.amount=max(w.amount,.24*recede*patches*exp(min(0.,depth)/1.1)*(1.-w.film));
  return w;
}`;

const foamShader=frothDay+`
uniform sampler2D foamTile;
float patchOf(vec2 at,float layer){return 7.*noiseAt(at*.61+31.*layer+17.);}
vec4 laid(vec2 at,vec2 dx,vec2 dy,float k,float layer){
  float i=floor(k), t=smoothstep(.2,.8,k-i);
  i+=11.*layer;
  vec2 first=fract(vec2(i*.6180,i*.7549)), second=fract(vec2((i+1.)*.6180,(i+1.)*.7549));
  bool odd=mod(i,2.)>.5;
  vec4 a=vec4(0.), b=vec4(0.);
  if(t<1.) a=odd ? textureGrad(foamTile,at.yx+first,dx.yx,dy.yx) : textureGrad(foamTile,at+first,dx,dy);
  if(t>0.) b=odd ? textureGrad(foamTile,at+second,dx,dy) : textureGrad(foamTile,at.yx+second,dx.yx,dy.yx);
  return mix(a,b,t);
}
vec4 scattered(vec2 at,vec2 dx,vec2 dy,float layer){return laid(at,dx,dy,patchOf(at,layer),layer);}
vec4 foamAt(vec2 p,vec2 px,vec2 py,float c,float pixel){
  const mat2 turn=mat2(.82,.57,-.57,.82);
  vec4 a=scattered(p*.137,px*.137,py*.137,0.), b=scattered(turn*p*.413,turn*px*.413,turn*py*.413,1.);
  float z=.80*a.r+.20*b.r;
  z=z<.20 ? z*z/.32 : z>.80 ? 1.-(1.-z)*(1.-z)/.32 : (z-.10)/.80;
  const mat2 other=mat2(.47,-.88,.88,.47);
  float crumb=textureGrad(foamTile,other*p*1.31+.71,other*px*1.31,other*py*1.31).r-.5;
  z+=.30*crumb*min(1.,5.*c*(1.-c))*(1.-smoothstep(.03,.22,pixel));
  float width=.085+.175*smoothstep(.004,.25,pixel);
  float lace=smoothstep(-width,width,c*(1.+2.*width)-width-(1.-z));
  return vec4(mix(lace,c,smoothstep(.18,.9,pixel)),max(0.,c-1.+z),
              mix(a.g,b.g,.55),.6*a.b+.4*b.b);
}
// Foam lies as thick on average as lies says, 1 hides 95 %. It drains and tears, so the thinner, the less of the water it covers.
float foamSpread(float lies){ return 1.-exp(-2.8*pow(lies,.65)); }
// Old foam is a single layer of bubbles, which never hides all. Only thick foam does. Its holes grow, but what is left between them
// stays white until it tears.
float foamTop(float lies){ return foamHides(max(.12+1.6*lies,.42*smoothstep(0.,.05,lies))); }
// What it hides on average: it thickens with the square of the way from the rim of a hole, so most of a thread is thin
// and only its knots are white.
float foamMean(float lies,float covers){ float a=3.*sqrt(max(1.e-6,lies/max(1.e-4,covers))); return foamTop(lies)*covers*(1.-.886*tanh(1.129*a)/a); }
// over: how far past its own edge, below 0 in holes. height in metres.
struct Froth{float over,thick,height,lump,grain;};
Froth frothAt(vec2 p,float sheet,vec2 px,vec2 py,float c,float fresh,vec3 seen,float edge){
  const mat2 turn=mat2(.82,.57,-.57,.82), other=mat2(.47,-.88,.88,.47);
  vec4 a=laid(p*.061,px*.061,py*.061,sheet,0.), b=textureGrad(foamTile,turn*p*.227+.37,turn*px*.227,turn*py*.227),
       d=textureGrad(foamTile,other*p*.93+.71,other*px*.93,other*py*.93);
  // Small bubbles burst first, so old foam is left in broad strands.
  vec3 share=seen*mix(vec3(.40,.46,.14),vec3(.32,.50,.18),fresh);
  float z=smoothstep(.085,.915,.5+.653*dot(vec3(a.r,b.r,d.r)-.5,share)/max(.06,length(share)));
  Froth f;
  f.over=c*(1.+2.*edge)-edge-1.+z;
  f.thick=1.-exp(-7.*max(0.,f.over));
  f.lump=(.50*a.a+.33*b.a+.17*d.a);
  f.height=f.thick*(.04+(.06+.34*fresh)*a.a+(.06+.12*fresh)*b.a+.030*d.a);
  f.grain=mix(a.g,d.g,.7);
  return f;
}`;

const water = atmosphere + light + staticShadow + swellLight + foamShader + `
uniform sampler2D slopeTile, foamField, foamMemory;
uniform sampler2DArray seaSlope;
varying float rough;
uniform vec4 foamFrame;
${seaPatches}vec2 windLayer(vec2 p,vec2 dx,vec2 dy){ return (textureGrad(slopeTile,p,dx,dy).rg*255.-128.)*${(slopeRange/127).toFixed(8)}; }
#ifdef JET
// JET is the thrown lip (gpu/lip.js). Metres along the crest and from the tip, thickness, how whole.
varying vec4 jetWater;
varying float jetU;
varying float jetHere;
// Height over the face in wave heights, 9 near the crest, and seconds since it turned white or landed.
varying vec2 jetAbove;
#endif
uniform float face, wind, alongshore, k, omega, pixelHeight;
${swashLayer}
uniform mat4 projectionMatrix;
#ifndef JET
// rest.xy: x and z before the wave moves them. rest.z: z without the bend of the bank. Open sea is at -z.
varying vec3 rest, swellNormal, follows;
// tube: x share of the sky that lip and wall hide, y share of the mirror they fill, z metres of water under this place, w metres to the lip's
// edge along the curve, below 0 on its underside.
varying vec4 tube;
#else
varying vec3 jetNormal;
const vec4 tube=vec4(0.,0.,9.,99.);
#endif
varying vec3 world;
varying vec4 crest;
varying float sourceFoam,frontAge,section;
#ifdef JET
const float impactFoam=0.;
#else
varying float impactFoam;
#endif
varying vec4 spilled;
uniform vec3 reef;
uniform sampler2D rockBed, bathymetry, shoreView, riderView;
uniform highp sampler2DShadow riderDepth;
uniform mat4 riderVP;
uniform highp sampler2D shoreDepth;
uniform vec2 shoreRange;
uniform mat4 shoreMatrix;
uniform float shoreWeight, riderWeight;
// Box of all surfers in the mirror picture and seen through the water: left, bottom, right, top, from -1 to 1.
uniform vec4 mirroredIn, sunkIn;
bool within(vec2 p,vec4 box){ return p.x>box.x && p.y>box.y && p.x<box.z && p.y<box.w; }
#ifndef JET
uniform sampler2D sunkView;
// Boards and legs under water. Alpha of sunkView is 1 / view depth, below 0 for what is not under water.
vec4 sunkAt(vec2 place,float surface,float stretch,float lower,float toCrest,inout vec3 light){
  ivec2 size=textureSize(sunkView,0);
  vec2 texel=place*vec2(size)-.5, part=fract(texel);
  vec4 sum=vec4(0.);
  for(int i=0;i<4;i++){
    ivec2 corner=ivec2(i%2,i/2);
    vec4 found=texelFetch(sunkView,clamp(ivec2(floor(texel))+corner,ivec2(0),size-1),0);
    if(found.a==0.) continue;
    float weight=(i%2==1 ? part.x : 1.-part.x)*(i>1 ? part.y : 1.-part.y), way=stretch*(1./found.a-surface);
    if(found.a<0. || way<0.) { sum.a+=weight; continue; }
    // The loss of the bed, squared: here light is added, there its root.
    vec3 through=weight*exp(-vec3(.82,.37,.46)*way*(1.+lower));
    through*=1.-smoothstep(.8,1.2,way/max(.01,toCrest));
    sum.rgb+=through;
    light+=through*found.rgb*found.rgb;
  }
  return sum;
}
#endif
// Place, heading in radians, strength, 0 to 1.
uniform vec4 wakes[2];
#ifdef BOARD_CONTACT
uniform sampler2D waiting;
uniform bool hasWaiting;
#endif
#ifndef JET
float focusing(vec2 src,vec3 sun,float height){
  const float eta=.75;
  const vec4 kx=vec4(9.4,-6.8,19.3,-19.7);
  const vec4 kz=vec4(5.1,13.6,-7.8,-18.7);
  vec4 phase=kx*src.x+kz*src.y-clock*sqrt(9.81*sqrt(kx*kx+kz*kz));
  vec4 offset=textureLod(grain,src*.006+clock*vec2(.0003,.001),0.);
  vec4 bands=cos(phase+offset*6.8)*vec4(.0029,.0014,.0008,.00046);
  float crossTerm=dot(bands,kx*kz);
  mat2 slopes=mat2(dot(bands,kx*kx),crossTerm,crossTerm,dot(bands,kz*kz));
  vec2 ray=sun.xz/sun.y;
  mat2 jac=mat2(1.)-height*(1.+eta*sunDir.y/sun.y)*
           (mat2(1.)+outerProduct(ray,ray))*slopes;
  float area=determinant(jac);
  return inversesqrt(.09+area*area)-1.16;
}
#endif
uniform vec4 bedFrame;
uniform float lateral;
uniform float tide;
float wallHides(float below,float away){
  away+=.5;
  return .45*below*below/(below*below+away*away)*smoothstep(.15,.8,below);
}
float smithLambda(float cosine,float s2){
  float a=cosine*inversesqrt(max(1.e-6,2.*s2*(1.-cosine*cosine)));
  return a<1.6 ? (1.-1.259*a+.396*a*a)/(3.535*a+2.181*a*a) : 0.;
}
// Loss per metre in red, green, blue. Sea, face and lip all take their light from the functions below.
const vec3 waterAbsorb=vec3(.45,.09,.12);
vec3 waterPassed(float metres,float scatter){ return exp(-(waterAbsorb+scatter)*max(metres,0.)); }
float waterPhase(float cosine){ return .0509/pow(max(.16,1.36-1.2*cosine),1.5); }
float waterFresnel(float cosine,float sigma){
  return .021+.979*pow(1.-clamp(cosine,0.,1.),5.*exp(-2.69*sigma))/(1.+22.7*sigma*sqrt(sigma));
}
vec3 waterSky(vec3 way){
  float up=max(0.,way.y);
  return mix(mix(horizonLight(way),sceneTint[3],1.-exp(-8.5*up)),sceneTint[4],1.-exp(-16.*up*up));
}
// Deep water sends back what it scatters over what it loses: the losses of the way to the bed, fine sand that scatters
// blue a little more (1/wavelength), and the light of a blue sky. Square root, at luminance 1.
const vec3 waterOwn=vec3(.600,1.071,1.198);
vec3 waterDeep(float sun){ return waterOwn*mix(.201,.237,sun)*mix(1.,.76,sceneTint[7].y); }
vec3 waterLevel(vec3 skyward,float cosine,float sun,vec3 fill,float sigma){
  vec3 deep=waterDeep(sun)*fill, sky=waterSky(skyward);
  return mix(deep*deep,sky*sky+.5*aureole(skyward),waterFresnel(cosine,sigma));
}
float waterCalm(float seaward,float depth){
  float breaking=1.5*max(.65,face/.78);
  return (1.-smoothstep(0.,1.,log(max(seaward,65.)/65.)/log(1500./65.)))
    *(1.-smoothstep(0.,1.,log(max(depth,breaking)/breaking)/log(4./1.5)));
}
vec3 waterSeen(vec3 inside,vec3 mirrored,float fresnel){ return sqrt(mix(inside*inside,mirrored*mirrored,fresnel)); }
float waterGlitter(vec3 n,vec3 v,float s2){
  vec3 bisector=sunDir+v;
  bisector*=inversesqrt(max(1.e-6,dot(bisector,bisector)));
  float zH=max(.2,dot(n,bisector)), zV=max(.03,dot(n,v)), zL=max(.03,dot(n,sunDir));
  vec3 tilt=bisector/zH-n;
  float lobe=exp(-.5*dot(tilt,tilt)/s2)/(6.2831853*s2);
  float toward=1.-clamp(dot(v,bisector),0.,1.), toward2=toward*toward;
  float mirrored=.0204+.9796*toward2*toward2*toward;
  float seenLit=1./(1.+smithLambda(zV,s2)+smithLambda(zL,s2));
  return 3.14159265*mirrored*lobe*seenLit/(4.*zV*zH*zH*zH*zH)*step(0.,sunDir.y);
}
vec3 waterGlint(vec3 c,float glitter){
  vec3 glint=vec3(1.,.95,.86)*sceneTint[5];
  return sqrt(c*c+1.2*(1.-exp(-glitter/1.2))*glint*glint);
}
void main(){
#ifndef JET
  if(follows.x>0.) discard;
  // At the rim of a thin triangle a pixel's middle lies beside it, and what the corners give runs out of its range there: specks on the lip's edge.
  vec3 follows=vec3(follows.x,clamp(follows.y,0.,1.),follows.z);
  vec4 tube=vec4(clamp(tube.xy,0.,1.),max(0.,tube.z),tube.w);
#endif
  vec3 v = normalize(cameraPosition-world);
  float r = length(cameraPosition-world);
  vec2 p = world.xz;
  vec2 local = p+vec2(lateral,bedFrame.z);
  vec2 uv = .5 + mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*local*bedFrame.w;
  float edge = max(abs(uv.x-.5),abs(uv.y-.5));
  // Height of the bed in metres. Encoded where bottom.image is filled: change both.
  float bed = texture2D(bathymetry,uv).r*25.5-18.;
  float depth = mix(tide-bed,18.,smoothstep(.45,.49,edge));
  float column = max(0.,depth+world.y);
  float breeze=length(windVelocity);
  vec2 along=breeze>.1 ? windVelocity/breeze : vec2(0.,1.);
  float unresolved=smoothstep(60.,420.,r);
  float offshore=0.;
#ifndef JET
  offshore=directSun*smoothstep(65.,130.,-rest.y)*smoothstep(.19,.57,v.y);
#endif
#ifdef JET
  vec3 pixelX=dFdx(world), pixelY=dFdy(world);
#else
  // Pixel footprint from the smooth normal: dFdx(world) jumps between triangles and leaves 2 x 2 blocks.
  vec3 plane=dot(v,swellNormal)<0. ? -swellNormal : swellNormal;
  vec3 level=dot(v.xz,v.xz)>1.e-6 ? normalize(vec3(v.z,0.,-v.x)) : vec3(1.,0.,0.), steep=cross(v,level);
  float pixelAngle=2.*r/(pixelHeight*projectionMatrix[1][1]), slant=max(.045,dot(v,plane));
  vec3 pixelX=pixelAngle*(level-v*(dot(level,plane)/slant)), pixelY=pixelAngle*(steep-v*(dot(steep,plane)/slant));
#endif
#ifdef JET
  vec2 lies=jetWater.xy*vec2(1.,.65), liesX=dFdx(jetWater.xy)*vec2(1.,.65), liesY=dFdy(jetWater.xy)*vec2(1.,.65);
#else
  float unfold=.8*smoothstep(.3,1.2,face*crest.w);
  vec2 lies=rest.xz-vec2(0.,unfold*world.y);
  vec2 liesX=pixelX.xz-vec2(0.,unfold*pixelX.y), liesY=pixelY.xz-vec2(0.,unfold*pixelY.y);
  // On the breaking wave the water's own place counts along its curve: lip, roof and wall lie over one another.
  vec3 alongCurve=vec3(0.,-swellNormal.z,swellNormal.y)*inversesqrt(max(1.e-4,dot(swellNormal.yz,swellNormal.yz)));
  lies.y=mix(lies.y,follows.z,follows.y);
  liesX.y=mix(liesX.y,dot(pixelX,alongCurve),follows.y); liesY.y=mix(liesY.y,dot(pixelY,alongCurve),follows.y);
  vec2 unfoldedRest=lies, unfoldedX=liesX, unfoldedY=liesY;
#endif
  lies+=vec2(3.7*sin(.021*p.y+1.3*sin(.013*p.x))+1.6*sin(.047*p.y-.031*p.x),
                         3.3*sin(.019*p.x+1.1*sin(.017*p.y+2.))+1.5*sin(.053*p.x+.029*p.y));
  float gust=.55+.9*smoothstep(.25,.75,noiseAt(p*.021-clock*.03)*.6+noiseAt(p*.083-clock*.05)*.4);
  vec2 tilt_=vec2(0.);
  float unseen=0., whole=rough;
  for(int i=0;i<4;i++){
    float across=seaPatch[i], stir=i>1 ? gust : .85+.3*gust;
    vec4 s=textureGrad(seaSlope,vec3(lies/across,float(i)),liesX/across,liesY/across);
    tilt_+=s.xy*stir;
    unseen+=max(0.,s.z-dot(s.xy,s.xy))*stir*stir;
  }
  vec3 sea=vec3(dot(tilt_,vec2(along.y,-along.x)),dot(tilt_,along),unseen/whole);
  sea.xy*=inversesqrt(2.*whole);
  vec2 fine=.35*sea.xy;
  float pixelSpan=2.*r*r/(pixelHeight*projectionMatrix[1][1]*max(1.,cameraPosition.y));
#ifdef JET
  float footprint=length(vec2(dFdx(crest.x),dFdy(crest.x)));
#else
  vec2 train=1.5*k*incidence.xy;
  float footprint=length(vec2(dot(train,pixelX.xz),dot(train,pixelY.xz)));
#endif
  float resolved=(1.-smoothstep(.75,2.5,footprint))*exp(-footprint*footprint/24.);
#ifdef JET
  vec3 sheetNormal=normalize(jetNormal+vec3(0.,.002,.01)), n=sheetNormal;
  float sheetFacing=dot(sheetNormal,v);
  bool backSide=sheetFacing<-.02;
  if(backSide && jetWater.w>.99 && jetWater.y>1.) discard;
  if(backSide){ sheetNormal=-sheetNormal; n=sheetNormal; sheetFacing=-sheetFacing; }
#else
  vec3 n = normalize(mix(vec3(0.,1.,0.),swellNormal,resolved));
  // The roof of the tube looks down.
  if(n.y<0. && dot(n,v)<0.) n=-n;
#endif
  float wallSlope=smoothstep(.08,.72,abs(n.z));
  float sunFacing=smoothstep(0.,max(.12,sunDir.y),dot(n,sunDir));
  vec2 perturb=tilt_;
  float drawnFace=0.;
#ifndef JET
  // lipThin: 1 in the thin water of the lip, as thick as it is from side to side there. Its edge is round, once there is one: before
  // the throw the same line lies on the thick crest of a standing wave. It gets thin slowly, or the lip's light begins in a dark tip.
  float lipH=max(.5,face*crest.w), toTip=abs(tube.w), lipDepth=min(tube.z,1.6*toTip+.05+lipH*(1.-smoothstep(-1.2,.4,-follows.x-4.))), lipThin=follows.y*(1.-smoothstep(.14,.34,lipDepth/lipH));
  float drawn=smoothstep(.20,.55,abs(swellNormal.z))*(1.-smoothstep(12.,45.,r))
    *smoothstep(.3,1.2,face*crest.w);
  vec2 u=unfoldedRest, ux=unfoldedX, uy=unfoldedY;
  vec3 spanned=cross(pixelX,pixelY);
  drawn*=1.-smoothstep(1.6,2.4,sqrt(dot(spanned,spanned))/max(1.e-8,abs(ux.x*uy.y-ux.y*uy.x)));
  // In flight the water keeps only what draws it out: threads from the crest to the tip instead of ripples.
  perturb*=1.-.8*lipThin; drawn*=1.-lipThin;
  if(drawn>0.){
    float sway=2.6*(noiseAt(vec2(u.x*.13,u.y*.10))-.5), patchy=.35+1.1*noiseAt(vec2(u.x*.21+7.,u.y*.16));
    vec2 ribs=windLayer(vec2(u.y*.11,u.x*.31+.04*u.y+.8*sway),
      vec2(ux.y*.11,ux.x*.31+.04*ux.y),vec2(uy.y*.11,uy.x*.31+.04*uy.y));
    vec2 fineRibs=windLayer(vec2(.55*u.x-.05*u.y-sway,.27*u.y),
      vec2(.55*ux.x-.05*ux.y,.27*ux.y),vec2(.55*uy.x-.05*uy.y,.27*uy.y));
    perturb+=.7*drawn*patchy*vec2(.06*ribs.y+.05*fineRibs.x,.045*ribs.x+.06*fineRibs.y);
    drawnFace=clamp(.6*ribs.y+.5*fineRibs.x+.3*fineRibs.y,-1.,1.)*drawn*patchy;
  }
  if(lipThin>0.){
    float waver=.5*(grainAt(vec2(.4*rest.x,.5*tube.w),.5*length(pixelX))-.5);
    vec2 lines=windLayer(vec2(.10*tube.w,.85*rest.x+waver),vec2(.10*ux.y,.85*ux.x),vec2(.10*uy.y,.85*uy.x));
    vec2 fineLines=windLayer(vec2(.24*tube.w,2.1*rest.x-waver)+11.,vec2(.24*ux.y,2.1*ux.x),vec2(.24*uy.y,2.1*uy.x));
    perturb+=lipThin*vec2(.045*lines.y+.035*fineLines.y,.005*lines.x+.004*fineLines.x);
  }
#endif
  float contactShade=0.;
#ifdef BOARD_CONTACT
  if(hasWaiting && r<28.){
    vec2 cell=floor(rest.xz)+.5;
    vec4 board=texture2D(waiting,(cell-floor(cameraPosition.xz)+32.)/64.);
    if(board.a>0.){
      vec2 delta=rest.xz-cell-(board.xy-.5)*5.;
      vec2 axis=vec2(sin(board.z*6.283185),cos(board.z*6.283185));
      float aft=dot(delta,axis), lateral=dot(delta,vec2(axis.y,-axis.x));
      float strength=board.a*(1.-smoothstep(16.,28.,r));
      contactShade=.225*strength*(1.-smoothstep(.08,1.,.81*aft*aft+4.1*lateral*lateral));
      vec2 arm=delta-axis*clamp(aft,-.22,.22);
      float d=length(arm);
      float ring=cos(18.*d-13.29*clock+.43*fine.r+.8*aft);
      perturb+=.062*strength*(1.-smoothstep(.24,1.24,d))*ring*arm/max(.1,d);
    }
  }
#endif
  perturb*=1.-.6*tube.x;
#ifndef JET
  perturb*=1.+3.*wallSlope;
#endif
  vec3 rippleBase=n;
  vec2 toEye=v.xz/max(.001,length(v.xz));
  float lean=max(0.,-dot(perturb,toEye)), room=.34*max(.04,dot(n,v))/max(.05,length(v.xz));
  float folded=lean-room*log(1.+lean/room);
  perturb+=toEye*folded;
#ifdef JET
  vec3 crestWay=normalize(cross(vec3(0.,1.,0.),n)+vec3(1.e-4,0.,0.)), alongThrow=cross(n,crestWay);
  vec2 sw=jetWater.xy, swX=dFdx(sw), swY=dFdy(sw);
  float waver=2.4*(noiseAt(vec2(sw.x*.19,sw.y*.31)+5.)-.5), patches=.3+1.2*noiseAt(vec2(sw.x*.27+7.,sw.y*.21));
  vec2 lines=windLayer(vec2(sw.y*.3,sw.x*.85+.5*waver),vec2(swX.y*.3,swX.x*.85),vec2(swY.y*.3,swY.x*.85));
  vec2 fineLines=windLayer(vec2(sw.y*.7,2.1*sw.x-.9*waver)+11.,vec2(swX.y*.7,2.1*swX.x),vec2(swY.y*.7,2.1*swY.x));
  perturb+=patches*smoothstep(.05,.3,jetU)*vec2(.03*lines.y+.02*fineLines.y,.01*lines.x+.007*fineLines.x);
  float drawnU=smoothstep(.05,.3,jetU);
  drawnFace=clamp(.6*lines.y+.5*fineLines.y,-1.,1.)*drawnU*patches;
  float band=noiseAt(vec2(sw.x*1.6,sw.y*.12)+23.), few=smoothstep(.55,.8,noiseAt(vec2(sw.x*.3,sw.y*.15)+31.));
  perturb.x+=.16*drawnU*few*(band-.5);
  float sheetRough=.004+.03*drawnU;
  n=normalize(n+mix(1.,.5,smoothstep(0.,.18,jetU))*(perturb.x*crestWay+perturb.y*alongThrow));
#else
  vec3 acrossFace=vec3(1.,0.,0.)-n.x*n;
  acrossFace*=inversesqrt(max(dot(acrossFace,acrossFace),1.e-4));
  n = normalize(n+perturb.x*acrossFace+perturb.y*cross(acrossFace,n));
#endif
  float seen=dot(n,v), kept=.5*(seen+.09+sqrt((seen-.09)*(seen-.09)+.02));
  n=normalize(n+v*(kept-seen));
  vec3 ray = reflect(-v,n);
  float dip=ray.y;
  if(dip<0.) ray.y=.11*(1.-exp(5.*dip));
  // On a face many ripples cross the horizon: their spread rounds it off, or each one would mirror the land as a thin line.
  float low=dip-.11;
  ray.y=mix(ray.y,.11+.5*(low+sqrt(low*low+.02)),wallSlope*(1.-unresolved)*smoothstep(.12,.55,face*crest.w));
  float slopeVariance=.003+.00512*max(breeze,2.7);
  float lost=clamp(sea.z,0.,1.);
  float variance=slopeVariance*max(unresolved,lost);
  float sigma=sqrt(.5*variance);
  float tiltAway=dot(perturb,v.xz/max(1.e-3,length(v.xz)))*(1.-unresolved);
#ifndef JET
  float seenLevel=dot(rippleBase,v);
  tiltAway=(seen-seenLevel)/max(.2,sqrt(max(0.,1.-seenLevel*seenLevel)))*(1.-unresolved);
#endif
  float fresnel=waterFresnel(dot(n,v),sigma);
#ifndef JET
  float calm=waterCalm(-rest.y,depth);
#else
  float calm=1.;
#endif
  float levelSigma=(1.-calm)*sqrt(.5*slopeVariance);
#ifndef JET
  fresnel=mix(fresnel,max(fresnel,mix(.26,.42,sceneTint[7].y)),calm*smoothstep(35.,260.,r)*(1.-smoothstep(.04,.24,v.y)));
#else
  float grazeCos=max(dot(n,v),1.e-3), grazeTan2=(1.-grazeCos*grazeCos)/(grazeCos*grazeCos);
  fresnel/=1.+.5*(sqrt(1.+sheetRough*grazeTan2)-1.)*smoothstep(0.,.18,jetU);
#endif
#ifndef JET
  float levelFresnel=.85*(.021+.979*pow(1.-clamp(dot(normalize(mix(plane,n,.7)),v),0.,1.),3.6));
  float faceShare=smoothstep(.12,.55,face*crest.w)*max(wallSlope*(1.-unresolved),smoothstep(.02,.25,abs(swellNormal.z)));
  float faceSigma=sqrt(.5*slopeVariance);
  fresnel=max(fresnel,mix(mix(fresnel,levelFresnel,calm),.021+.979*pow(1.-clamp(dot(plane,v),0.,1.),5.*exp(-2.69*faceSigma))
    /(1.+22.7*faceSigma*sqrt(faceSigma)),faceShare));
#endif
  vec3 body = waterOwn*mix(.181,.318,.1768+.21*crest.z);
#ifndef JET
  // A crest stands in the light on both sides: traced through the water, up to a third more comes out of it than beside it.
  body*=1.+.15*smoothstep(.3,.8,world.y/max(.4,face*crest.w));
#endif
  float shade=0.;
  if (directSun>0.) {
    shade=max(landShadow(world,vec3(0.,1.,0.)),shadowAt(riderDepth,riderVP,world,.025/2600.));
  }
  float skyLeg=mix(1.204,inversesqrt(.4375+.5625*sunDir.y*sunDir.y),directSun);
#ifdef JET
  float viewLeg=inversesqrt(.4375+.5625*v.y*v.y);
#else
  // Bent at the slope of the wave, so the way to the bed is longer through its face.
  vec3 eyeInto=refract(-v,plane,.75);
  float viewLeg=1./max(.45,-eyeInto.y);
#endif
  float path=.5*column*(viewLeg+skyLeg);
  vec3 bottomLight=vec3(.60,.52,.39);      // wet sand under the daylight
#ifndef JET
  if(column>.05 && column<4. && v.y>.08 && n.y>.45 && r<150. && edge<.43){
    vec3 into=refract(-v,n,.75);
    float cosine=max(.45,-into.y);
    vec2 hit=p+into.xz*(column/cosine);
    vec2 uv2=uv+mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(hit-p)*bedFrame.w;
    vec2 sampled=textureLod(bathymetry,uv2,0.).rg;
    float drop=world.y+tide+18.-sampled.r*25.5;
    float visibleBed=smoothstep(.05,.26,column)*(1.-smoothstep(2.4,4.,column))*
               smoothstep(.08,.45,v.y)*smoothstep(.45,.87,n.y)*(1.-smoothstep(50.,150.,r));
    path=mix(path,.5*max(0.,drop)*(1./cosine+skyLeg),visibleBed);
    float mask=smoothstep(.91,1.,sampled.g)*smoothstep(.18,.45,drop)*(1.-smoothstep(1.65,2.35,drop));
    if(mask>0. && directSun>0. && sunDir.y>.13 && shade<1. && r<60.){
      vec3 lightRay=refract(-sunDir,vec3(0.,1.,0.),.75);
      vec2 src=hit+lightRay.xz*(drop/lightRay.y);
      vec3 entry=vec3(src.x,world.y,src.y);
      vec2 shadowUV=(groundVP[0]*vec4(entry,1.)).xy;
      float known=1.-smoothstep(.84,.97,max(abs(shadowUV.x),abs(shadowUV.y)));
      float open=1.-max(shade,landShadow(entry,vec3(0.,1.,0.)));
      known*=1.-smoothstep(.06,.46,textureLod(rockBed,uv2,0.).r);
      float lit=directSun*smoothstep(.13,.43,sunDir.y)*(1.-smoothstep(.35,.82,wind));
      float detail=(1.-smoothstep(18.,60.,r))*lit;
      float caustic=focusing(src,lightRay,drop)*detail;
      float grainy=textureLod(grain,hit*.023,0.).r-.5;
      bottomLight+=visibleBed*mask*known*open*vec3(1.,.88,.57)*(.046*lit+.045*grainy+.14*caustic)*(1.-smoothstep(30.,60.,r));
    }
  }
#endif
  // Water takes red first: sand shows in the shallows, then pale green, then the deep colour. Nothing else tints it.
  vec3 transmission=exp(-vec3(.82,.37,.46)*path);
  body=mix(body,bottomLight,transmission);
#ifndef JET
  // Light in the water of a face: from the share of sky it sees and from the lit water before it. Seen more level than
  // through flat water, it is brighter: the eye's way gets less deep.
  // At the rim of a very thin triangle, as at the lip's edge, the normal is worked out far beyond its range. Less than no sky would give a
  // colour without a value, which stays a black dot even under the water that is drawn over it.
  float openSky=clamp(.5+.5*swellNormal.y,0.,1.), levelWay=-refract(-v,vec3(0.,1.,0.),.75).y;
  float faceLight=(openSky+(.1+dot(body*body,vec3(.2126,.7152,.0722)))*(1.-openSky))*max(1.,(1.+levelWay)/(1.+max(0.,-eyeInto.y)));
  tiltAway*=1.-.5*wallSlope*(1.-unresolved)*smoothstep(.12,.55,face*crest.w);
#endif
  float leaning=mix(1.5,1.3,wallSlope)*tiltAway;
  float below=smoothstep(.22,.62,v.y);
  leaning*=1.+1.3*below;
  body *= 1.-mix(.38,.21,sceneTint[8].x)*leaning/sqrt(1.+leaning*leaning);
#ifndef JET
  // across: how far the eye's way leads through the crest. Only its run over the crest counts: along the crest it never comes out.
  vec2 acrossCrest=incidence.xy*inversesqrt(max(dot(incidence.xy,incidence.xy),1.e-6));
  float run=abs(dot(eyeInto.xz,acrossCrest)), drop=max(0.,-eyeInto.y);
  float frontSide=smoothstep(-.03,.03,swellNormal.z), across=smoothstep(.6,1.4,run/max(.05,drop));
  // The ripples shade the water around the mean of the face they stand on.
  vec3 waveSlope=normalize(mix(vec3(0.,1.,0.),swellNormal,resolved));
  body *= mix(1.04*(.74 + .3*n.y + .35*n.z)/(.74 + .3*waveSlope.y + .35*waveSlope.z),
              1.04+.19*n.z+(1.-shade)*dot(n.xz,sunDir.xz),offshore)*sqrt(mix(1.,faceLight,resolved));
#else
  body *= mix(.74 + .3*n.y + .35*n.z,
              1.04+.19*n.z+(1.-shade)*dot(n.xz,sunDir.xz),offshore);
#endif
  float H=face*crest.w;
  float wall=wallSlope*(1.-unresolved)*smoothstep(.12,.55,H);
  float lipSun=directSun*(1.-shade), backlight=lipSun*smoothstep(.03,.9,-dot(v,sunDir));
  if (directSun>0. && r<260.) shade=max(shade,swellShade(world+vec3(0.,.34,0.)+.22*n));
  float through=exp(-4.6*max(0.,.586*H-world.y)/max(.6,H));
  through*=.55+.45*through;
#ifdef JET
  float alongCrest=.35+1.25*noiseAt(vec2(world.x*.11,crest.x));
  vec3 rimLight=vec3(.050,.096,.109)+mix(vec3(1.),sceneTint[5],.5)*vec3(.062,.150,.110)*backlight*(1.+.46*fine.g);
#else
  float alongCrest=.7+.6*noiseAt(vec2(world.x*.11,crest.x));
  vec3 rimLight=vec3(.056,.096,.088);
#endif
  rimLight*=mix(vec3(.62,.46,.52),vec3(.92),directSun)*alongCrest;
  float height0=smoothstep(-.1,.75,world.y/max(.4,H)), streaks=.5+.5*drawnFace;
#ifdef JET
  body=mix(body,body*mix(vec3(.60,.70,.72),vec3(.80,.90,.88),height0)*mix(.82,1.17,streaks)+rimLight*through*mix(.86,1.13,streaks),wall);
#else
  body*=mix(1.,mix(.96,1.04,streaks),wall*frontSide);
  float viewThrough=1.-smoothstep(.5,1.,drop/max(1.e-4,run*clamp(1.5*k*H,.02,.58)));
  body+=rimLight*through*(1.-wall)*smoothstep(.6,.95,height0)*smoothstep(.3,.9,H)*viewThrough*frontSide;
#endif
#ifndef JET
  float behind=max(0.,-dot(v,sunDir)), behind2=behind*behind, turned=.5-.5*dot(sunDir,plane);
  float glowing=directSun*(1.-shade)*(1.-wall)*resolved*through*smoothstep(.1,.6,H)*behind2*behind2*turned*turned*turned;
  body+=mix(vec3(1.),sceneTint[5],.5)*vec3(.080,.150,.125)*1.6*glowing;
#endif
  float missing=max(lost,.5*smoothstep(.03,.30,pixelSpan));
  float spreadY=min(.19,sqrt(2.*slopeVariance*missing));
  float above=smoothstep(-.24-.07*unresolved-spreadY,.17+.07*unresolved+spreadY,dip);
  float visibility=above;
  fresnel*=mix(mix(.80,1.,smoothstep(22.,95.,r)),1.,above);
  above=mix(mix(.70,.90,smoothstep(15.,140.,r)),1.,above);
  vec3 lifted=normalize(ray+vec3(0.,mix(1.25,.45,sceneTint[7].y)*sqrt(variance)*(1.-abs(v.y)),0.));
  lifted.y*=mix(1.,.5,sceneTint[7].y);
  lifted=normalize(lifted);
  vec3 bounce=mix(body,sky(lifted,0.),above);
  float shored=0.;
  if (shoreWeight>0.) {
    vec4 start=shoreMatrix*vec4(world,1.);
    vec4 dir=shoreMatrix*vec4(ray,0.);
    vec4 projected=start+100.*dir;
    vec2 ndc=projected.xy/max(.05,projected.w);
    float probe=250.;
    vec2 delta=reef.xy-world.xz;
    float along=dot(delta,ray.xz)/max(.1,dot(ray.xz,ray.xz));
    if(reef.z>0. && along>.75*reef.z && along<110.){
      float miss=length(delta-along*ray.xz);
      float hit=max(3.,along-.62*reef.z);
      probe=mix(hit,probe,smoothstep(.9,1.25,miss/reef.z));
    }
    vec4 guess=start+probe*dir;
    vec2 sampleUV=.5+.5*guess.xy/max(.05,guess.w);
    float z=textureLod(shoreDepth,sampleUV,0.).r;
    float range=shoreRange.x/(1.-z*(1.-shoreRange.x/shoreRange.y));
    float t=(range-start.w)/max(.1,dir.w);
    vec4 atDepth=start+t*dir;
    vec2 corrected=atDepth.xy/max(.05,atDepth.w);
    float trust=smoothstep(1.,8.,t)*(1.-smoothstep(550.,900.,range))*smoothstep(.15,.6,dir.w);
    float checkZ=textureLod(shoreDepth,corrected*.5+.5,0.).r;
    float checkRange=shoreRange.x/(1.-checkZ*(1.-shoreRange.x/shoreRange.y));
    trust*=1.-smoothstep(.04,.5,abs(checkRange-range)/max(1.,range));
    trust*=1.-smoothstep(.10,.45,lost);
    ndc=mix(ndc,corrected,trust);
    float gain=(1.-smoothstep(.15,.45,world.y/max(.5,H)))*shoreWeight*smoothstep(1.,30.,projected.w)*(1.-smoothstep(.86,.995,max(abs(ndc.x),abs(ndc.y))));
    vec4 shore=textureLod(shoreView,ndc*.5+.5,2.2+wind+2.6*lost);
    gain*=.72*smoothstep(-.12,.10,dip);
    shored=gain*shore.a;
    float clear=1.-shored;
    visibility*=clear;
    bounce=sqrt(bounce*bounce*clear+gain*shore.rgb*shore.rgb);
    if (riderWeight>0.) {
      vec4 rider=shoreMatrix*vec4(world+ray*(.46/max(.04,ray.y)),1.);
      vec2 uvR=rider.xy/max(.05,rider.w)+vec2(.10,.03)*fine;
      float riderLod=-1.;
#ifndef JET
      vec3 riderRay=reflect(-v,normalize(mix(plane,n,.4)));
      rider=shoreMatrix*vec4(world+riderRay*(.46/max(.04,riderRay.y)),1.);
      uvR=rider.xy/max(.05,rider.w);
      if(within(uvR,mirroredIn)){
      vec3 spreadRay=normalize(riderRay+vec3(0.,1.41*sqrt(slopeVariance),0.));
      vec4 riderUp=shoreMatrix*vec4(world+spreadRay*(.46/max(.04,spreadRay.y)),1.);
      riderLod=log2(max(1.,length(riderUp.xy/max(.05,riderUp.w)-uvR)*float(textureSize(riderView,0).y)));
#endif
      float presence=riderWeight*smoothstep(.01,.09,ray.y)*(1.-smoothstep(.87,1.,max(abs(uvR.x),abs(uvR.y))))*(.85-.5*smoothstep(0.,.10,folded))*(1.-.6*smoothstep(12.,70.,r));
      vec4 figure=riderLod>=0. ? textureLod(riderView,uvR*.5+.5,riderLod) : texture2D(riderView,uvR*.5+.5,-1.);
      // Undoes the view depth z that the riders' shader packs into blue as z / (z + 32).
      float depth=32.*figure.b/max(.001,figure.a-figure.b);
      presence*=smoothstep(-.3,.5,depth-start.w);
      float climb=k*dot(incidence.xy,vec2(ray.x,-ray.z)), turn=mod(crest.x,6.2831853);
      float toCrest=(climb>0. ? 6.2831853-turn : turn)/max(1.e-4,abs(climb));
      float beyond=smoothstep(.6,.85,(depth-start.w)/max(.05,dir.w)/max(.1,toCrest));
      presence*=1.-beyond*(1.-smoothstep(.8,2.,world.y+ray.y*toCrest-.7*face*crest.w));
      visibility*=1.-presence*figure.a;
      bounce=bounce*(1.-presence*figure.a)+presence*figure.rgg;
#ifndef JET
      }
#endif
    }
  }
  float lipBack=directSun*smoothstep(-.1,.8,-sunDir.z);
  bounce=mix(bounce,sceneTint[6]*vec3(.30,.47,.46)+lipBack*sceneTint[5]*vec3(.10,.30,.25),.8*tube.y);
  float diffuseShade=directSun*shade*clamp(sunDir.y/.20,0.,1.);
  vec3 fillLight=sceneTint[6], sunLight=sceneTint[5];
  body*=mix(1.,.76,sceneTint[7].y);
  float ahead=mod(-crest.x,6.2831853)/k, hidden=wallHides(max(0.,.62*H-world.y),ahead);
#ifndef JET
  hidden*=1.-follows.y;
#endif
#ifdef JET
  body*=(1.-hidden)*mix(vec3(1.),vec3(.34,.50,.49),tube.x);
#else
  body*=min(1.-hidden*across,1.-.5*tube.x);
#endif
  bounce=mix(bounce,vec3(luma(bounce)),.14);
  vec3 inner=body*fillLight*(1.-.20*diffuseShade*sunFacing);
#ifdef JET
  vec2 place=vec2(0.);
#else
  vec2 place=(mix(world.xz,rest.xz,follows.y)-foamFrame.xy)/foamFrame.zw+.5;
#endif
  float simulated=smoothstep(0.,.15,min(min(place.x,place.y),min(1.-place.x,1.-place.y)));
#ifdef JET
  simulated=0.;
#endif
  // Foam field of gpu/surf.js: r fresh white, g lace, b age in seconds, a bubbles under the surface.
  vec4 left_=simulated>0. ? textureLod(foamField,place,0.) : vec4(0.);
#ifndef JET
  if(simulated>0.){
    vec2 r=.5/foamFrame.zw;
    left_.r=(2.*left_.r+textureLod(foamField,place+vec2(r.x,0.),0.).r+textureLod(foamField,place-vec2(r.x,0.),0.).r
      +textureLod(foamField,place+vec2(0.,r.y),0.).r+textureLod(foamField,place-vec2(0.,r.y),0.).r)/6.;
  }
  // After the smoothing, which reads the neighbours as they are.
  left_.rga*=1.+min(0.,impactFoam);
#endif
  float older=0.;
  vec4 kept_=vec4(0.);
#ifndef JET
  if(simulated<1.){
    vec2 memoryAt=vec2((rest.x-(${memoryRange[0].toFixed(1)}))/${(memoryRange[1]-memoryRange[0]).toFixed(1)},(${memoryRange[3].toFixed(1)}+rest.y)/${(memoryRange[3]-memoryRange[2]).toFixed(1)});
    // Beyond the field: g lace of the shortest life, b of the longest, a seconds since a wave broke here.
    kept_=textureLod(foamMemory,memoryAt,0.);
    older=pow(max(kept_.g,1.e-5),.2)*pow(max(kept_.b,1.e-5),.8)*smoothstep(0.,.03,min(min(memoryAt.x,memoryAt.y),min(1.-memoryAt.x,1.-memoryAt.y)));
  }
#endif
#ifndef JET
  // Bubbles that the breaking wave drove under: a soft cloud with no edge. Its light has crossed the water, so it has a third of its hue.
  float cloud=mix(max(kept_.r,.6*older),left_.a,simulated);
  cloud=1.-exp(-.9*cloud*sqrt(cloud));
  if(cloud>.003){
    vec3 milky=.74*foamLight(rippleBase,sunDir,directSun,foamSun(directSun,shade,.5),1.-hidden)*mix(vec3(1.),inner/max(.02,luma(inner)),.32);
    inner=sqrt(mix(inner*inner,milky*milky,cloud));
  }
#endif
#ifndef JET
  vec4 at=projectionMatrix*viewMatrix*vec4(world,1.);
  if (r<60. && within(at.xy/at.w,sunkIn)) {
    vec2 here=.5+.5*at.xy/at.w;
    float stretch=length(cameraPosition-world)/at.w, lower=skyLeg*max(0.,-refract(-v,n,.75).y);
    float straight=textureLod(sunkView,here,0.).a;
    vec3 shaken=world+.3*(refract(-v,n,.75)-eyeInto)*(straight>0. ? clamp(stretch*(1./straight-at.w),0.,.7) : .15);
    vec4 bent=projectionMatrix*viewMatrix*vec4(shaken,1.);
    vec3 under=vec3(0.);
    float eyeRise=k*dot(incidence.xy,vec2(-v.x,v.z)), eyeTurn=mod(crest.x,6.2831853);
    float eyeToCrest=(eyeRise>0. ? 6.2831853-eyeTurn : eyeTurn)/max(1.e-4,abs(eyeRise));
    vec4 first=sunkAt(.5+.5*bent.xy/bent.w,at.w,stretch,lower,eyeToCrest,under);
    vec3 under0=vec3(0.);
    if (first.a>0.) { vec4 second=sunkAt(here,at.w,stretch,lower,eyeToCrest,under0); first.rgb+=first.a*second.rgb; under+=first.a*under0; }
    float gain=.8*(1.-smoothstep(45.,60.,r));
    inner=sqrt(inner*inner*(1.-gain*first.rgb)+gain*under);
  }
  vec2 onward=plane.xz*inversesqrt(max(dot(plane.xz,plane.xz),1.e-4));
  float fromBehind=max(0.,-dot(sunDir.xz,onward)), toSun=max(0.,-dot(v,sunDir));
  vec3 looking=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
  float intoSun=lipSun*smoothstep(.8,.95,max(toSun,dot(looking,sunDir)));
#else
  inner+=.10*tube.x*lipBack*sunLight*vec3(.55,.75,.70);
#endif
#ifndef JET
  // Light that crosses the crest to the eye, in and out again, by the loss on the way to the bed: most under the crest, none at the foot.
  // The sky's is scattered on its way and has the water's own colour, the sun's comes straight and greener.
  vec3 crossed=exp(-vec3(.82,.37,.46)*2.*(2.3*max(0.,.586*H-world.y)+.18*H));
  float passes=wall*frontSide*across*(1.-lipThin), own=luma(inner*inner);
  inner*=sqrt(1.+.10*passes*luma(crossed*fillLight*fillLight)/max(own,1.e-5));
  inner=sqrt(inner*inner+.8*passes*lipSun*smoothstep(.05,.4,fromBehind)*(sunDir.y+.3*fromBehind)*waterPhase(toSun)*crossed*sunLight*sunLight);
  // The lip's inner side hardly sees the sky. Its light comes in on the outer side and through the water between, the less the thicker it is.
  // None at its rounded edge: seen aslant it would be a bright line there.
  float inLip=follows.y*(1.-frontSide)*(1.-lipThin)*smoothstep(0.,.25,-tube.w)*smoothstep(.05,.2,abs(dot(swellNormal,v)));
  vec3 outerLight=follows.y>0. ? .24*fillLight*fillLight+1.2*directSun*smoothstep(-.05,.25,-dot(swellNormal,sunDir))*waterPhase(toSun)*sunLight*sunLight : vec3(0.);
  inner=sqrt(inner*inner+inLip*exp(-vec3(.82,.37,.46)*(1.1+1.2*max(0.,lipDepth)))*outerLight);
  if(lipThin>0.){
    // Little water scatters little light and lets through what lies behind it: the dark tube, or the sky over its roof.
    // It hangs in streaks, thicker and thinner.
    float lipPixel=max(length(dFdx(world)),length(dFdy(world)));
    float streaks=.55*grainAt(vec2(2.6*rest.x,.14*tube.w),2.6*lipPixel)+.45*grainAt(vec2(7.5*rest.x,.4*tube.w+9.),7.5*lipPixel)-.5;
    float lipWay=lipDepth*clamp(1.+.8*streaks,.7,1.4)/max(.22,abs(dot(swellNormal,v))), lipClear=luma(waterPassed(lipWay,8.)), roof=smoothstep(0.,.25,-v.y)*smoothstep(0.,.3,-swellNormal.y);
    vec3 lipPassed=exp(-vec3(.82,.37,.46)*(1.1+2.4*lipWay+1.2*min(toTip,1.5))), skyThrough=horizonLight(-v);
    vec3 lit=lipPassed*outerLight;
    vec3 behind=mix(.35*inner*inner,lipPassed*skyThrough*skyThrough,roof);
    inner=sqrt(mix(inner*inner,mix(.6*inner*inner+lit,behind,lipClear),lipThin));
  }
  // On a face, the share of the ripples that mirror the wave's own wall: the ray at the slope of the wave, and their spread around it.
  vec3 wallRay=mix(ray,reflect(-v,plane),wall); float wallBlur=mix(.02+spreadY,2.66*sqrt(slopeVariance),wall);
  float climbs=k*dot(incidence.xy,vec2(wallRay.x,-wallRay.z)), crestTurn=mod(crest.x,6.2831853);
  float toWall=(climbs>0. ? 6.2831853-crestTurn : crestTurn)/max(1.e-4,abs(climbs)), belowCrest=max(0.,.62*H-world.y);
  float walled=(1.-smoothstep(-wallBlur,wallBlur,(wallRay.y*toWall-belowCrest)/max(.5,toWall)))
    *smoothstep(.12,.55,H)*smoothstep(.15,.8,belowCrest);
  bounce=mix(bounce,inner,walled);
#endif
  vec3 c=waterSeen(inner,bounce,fresnel);
#ifndef JET
  // Keeps a face from turning black: about half the light of the level water before it, less into the sun.
  float floorWeight=max(faceShare,walled);      // also where the water mirrors the face
  if (floorWeight>0.) {
    vec2 ashore=(cameraPosition-world).xz;
    vec3 fromFront=normalize(vec3(ashore,0.).xzy*max(.2,1.-H/max(length(ashore),1.e-3))+vec3(0.,max(.01,cameraPosition.y+.2*H),0.));
    vec3 skyward=normalize(vec3(-fromFront.x,max(.001,fromFront.y+mix(1.25,.45,max(sceneTint[7].y,smoothstep(40.,160.,r)))*sqrt(slopeVariance)*(1.-abs(fromFront.y))),-fromFront.z));
    skyward.y*=mix(1.,.5,max(sceneTint[7].y,smoothstep(40.,200.,r)));
    skyward=normalize(skyward);
    vec3 flatSea=waterLevel(skyward,fromFront.y,directSun,fillLight,levelSigma);
    vec3 toned=body*body, lumW=vec3(.2126,.7152,.0722);
    float seenLum=dot(c*c,lumW), floorLum=.50*(1.-intoSun)*dot(flatSea,lumW);
    float raised=pow(seenLum*seenLum*seenLum+floorLum*floorLum*floorLum,1./3.);
    c=sqrt(c*c+toned*(max(0.,raised-seenLum)*floorWeight/max(dot(toned,lumW),1.e-6)));
    // Limits hue and chroma in CIELAB, or the lights added up turn a thin crest lime green.
    vec3 fxyz=pow(max(mat3(.4124,.2126,.0193,.3576,.7152,.1192,.1805,.0722,.9505)*(c*c)/vec3(.9505,1.,1.089),vec3(1.e-7)),vec3(1./3.));
    float litL=116.*fxyz.y, aStar=500.*(fxyz.x-fxyz.y), bStar=min(200.*(fxyz.y-fxyz.z),.364*max(0.,-aStar));
    float capC=min(14.5,.55*litL);
    vec2 abC=vec2(aStar,bStar)*min(1.,capC/max(length(vec2(aStar,bStar)),1.e-4));
    vec3 fBack=vec3(fxyz.y+abC.x/500.,fxyz.y,fxyz.y-abC.y/200.);
    vec3 linBack=mat3(3.2406,-.9689,.0557,-1.5372,1.8758,-.2040,-.4986,.0415,1.0570)*(fBack*fBack*fBack*vec3(.9505,1.,1.089));
    c=mix(c,sqrt(max(linBack,vec3(0.))),floorWeight);
  }
  float line=1.-exp(-folded/.055);
  c+=mix(.30,.17,sceneTint[8].x)*line*line*line*(1.-smoothstep(45.,170.,r))*(1.-wallSlope)*(1.-.55*shored)*max(vec3(0.),mix(horizonLight(ray),sceneTint[3],.35)*fillLight-c);
#else
  // Toward its end along the crest the sheet gets thinner until it is clear.
  float here=smoothstep(0.,3.,jetHere);
  float through_=jetWater.z*here*(1.+.4*(noiseAt(jetWater.xy*vec2(.4,.06)+3.)-.5)+.5*drawnFace);
  float viewPath=through_/max(.22,abs(sheetFacing));
  // The water of the face, in a sheet: light from behind crosses it, most at the thin tip. From here c is the sheet's
  // own light and sheetOpacity what it hides.
  float joined=1.-smoothstep(0.,.18,jetU);
  float sheetOpacity=mix(1.-sqrt(luma(waterPassed(viewPath,8.))*(1.-fresnel*here)),1.,joined*here);
  vec3 crossed=exp(-vec3(.82,.37,.46)*(2.*viewPath+2.*jetWater.y));
  float behindSun=lipSun*smoothstep(-.05,.25,-dot(sheetNormal,sunDir));
  inner=sqrt(inner*inner+(1.-joined)*crossed*(.10*fillLight*fillLight+.8*behindSun*waterPhase(-dot(v,sunDir))*sunLight*sunLight));
  c=waterSeen(inner,bounce,fresnel)*sheetOpacity;
  vec2 clumpAt=jetWater.xy*vec2(1.,.45), clumpX=dFdx(clumpAt), clumpY=dFdy(clumpAt);
  float jetClumps=.65*noiseAcross(clumpAt*2.2+41.5,clumpX*2.2,clumpY*2.2)+.35*noiseAcross(clumpAt*5.5+43.5,clumpX*5.5,clumpY*5.5);
  vec2 tearAt=jetWater.xy*vec2(1.3,.45);
  float jetTears=.6*noiseAcross(tearAt+51.5,dFdx(tearAt),dFdy(tearAt))+.4*jetClumps;
  float billows=.6*noiseAcross(clumpAt*1.2+61.5,clumpX*1.2,clumpY*1.2)+.4*jetClumps;
  float landedMass=smoothstep(0.,.25,jetAbove.y)*(1.-smoothstep(.08,.35,jetAbove.x));
#endif
  float s2=.0005+.5*slopeVariance*(missing+.5*unresolved);
#ifdef JET
  vec3 turnX=dFdx(sheetNormal), turnY=dFdy(sheetNormal);
  s2+=.125*(dot(turnX,turnX)+dot(turnY,turnY));
#endif
  float glitter=waterGlitter(n,v,s2);
  glitter*=.03*visibility*directSun*smoothstep(.15,.6,directSun)*(1.-shade);
  glitter*=1.-.75*wallSlope;
  c=waterGlint(c,glitter);
  // Seconds since the crest passed. The roller below repeats the one in waveMaps(): change both.
  float elapsed=mod(crest.x,6.2831853)/omega;
  float cycle=6.2831853/omega;
  float duration=${rollerDuration};
  float reach=.5*.704023*duration*(1.+smoothstep(.55,1.,crest.z));
  float front=max(reach,frontAge);
  float roller=1.-min(smoothstep(.12*duration,duration,elapsed),
      smoothstep(.12*reach+.53*(front-reach),front,cycle-elapsed));
#ifdef JET
  vec2 driftFoam=jetWater.xy, pulled=driftFoam, filmX=dFdx(jetWater.xy), filmY=dFdy(jetWater.xy);
  const float threadsLong=1., inshore=0.;
#else
  vec2 driftFoam=rest.xz-vec2(alongshore,1.12)*clock, pulled=driftFoam*vec2(1.,.42);
  vec2 filmX=vec2(pixelX.x,mix(.62*pixelX.z-.78*pixelX.y,.62*dot(pixelX,alongCurve),follows.y));
  vec2 filmY=vec2(pixelY.x,mix(.62*pixelY.z-.78*pixelY.y,.62*dot(pixelY,alongCurve),follows.y));
  const float threadsLong=1.55;
  float inshore=smoothstep(1.,8.,rest.y+29.);
#endif
  float pixel=max(sqrt(length(filmX)*length(filmY)),.125*max(length(filmX),length(filmY)));
  float cap=texture2D(rockBed,uv).r*5.1-3.1;
  float gate=smoothstep(.1,.65,face), size=smoothstep(.35,2.4,H), shoal=0.;
  float eddy=.7, curls=.5, cover=0.;
  vec3 bubblesRGB=.95*foamLight(rippleBase,sunDir,directSun,foamSun(directSun,shade,0.),1.-hidden);
  float drawnUp=0.;
#ifndef JET
  drawnUp=wall*(1.-smoothstep(30.,48.,-rest.y))*smoothstep(.8,1.8,H);
#endif
  bool bare=simulated>=1. && drawnUp<.02 && left_.r+left_.g<.004 && impactFoam<.01 && column>1.65 && (cap<-3.09 || edge>.499);
#ifndef JET
  for(int i=0;i<2;i++) if(wakes[i].w!=0.) {
    vec2 delta=rest.xy-wakes[i].xy;
    if(dot(delta,delta)<12.3) bare=false;
  }
#endif
  float coarse=fwidth(older)+2.*fwidth(left_.r)+fwidth(left_.g);
  if(!bare){
    curls=noiseAt(mat2(.88,.47,-.47,.88)*pulled*.59);
    vec2 threads_=(pulled+vec2(3.4*(noiseAt(driftFoam*.071)-.5)+1.5*(curls-.5),0.))*vec2(1.,threadsLong);
    eddy = .85*noiseAt(mat2(.96,.28,-.28,.96)*threads_*.23)+.53*noiseAt(mat2(.94,-.34,.34,.94)*threads_*.087)
      +.3*curls-.14
      +.42*(noiseAt(mat2(.61,.79,-.79,.61)*driftFoam*.031+9.)-.5);
#ifdef JET
    vec2 film=jetWater.xy;
#else
    vec2 film=vec2(driftFoam.x,mix(driftFoam.y*.62-world.y*.78,.62*(follows.z-1.12*clock),follows.y))
      +vec2(1.1,1.5)*(vec2(curls,noiseAt(mat2(.94,.34,-.34,.94)*driftFoam*.33+40.))-.5);
#endif
    shoal=(1.-smoothstep(.486,.499,edge))*smoothstep(-3.1,-2.45,cap)*smoothstep(-.44-.55*min(2.,face),.34,cap-tide+.5*(eddy-.65));
    c *= 1.-.36*shoal;
    float froth=0., washYoung=0.;
    if(simulated<1.){
      float life=mix(3.5,13.,smoothstep(.3,2.3,face));
      float residual=exp(-elapsed/life)*mix(exp(-cycle/life),1.,smoothstep(0.,.5*duration,elapsed));
      float meanFoam=life*(1.-exp(-cycle/life))/cycle;
      residual=mix(meanFoam,residual,smoothstep(.04,.7,max(abs(crest.y),crest.z)));
      froth = max(crest.w*roller*max(crest.y,.84*crest.z),-crest.y);
      float wander=8.*(noiseAt(mat2(.91,.41,-.41,.91)*driftFoam*.034+5.)-.5)+2.2*(curls-.5)+2.4*(noiseAt(mat2(.74,.67,-.67,.74)*driftFoam*.24+2.)-.5)+4.*(noiseAt(mat2(.80,-.60,.60,.80)*driftFoam*.105)-.5);
      float ends=section+wander+.12-.30*clamp(eddy-.3,0.,1.)-.55*curls-min(.5,.10*elapsed)+1.5*inshore;
      float left=max(smoothstep(.0,.95,spilled.x*mix(smoothstep(-1.4,2.2,section+wander),1.,spilled.y)+.05*wander),spilled.z);
      float source=mix(sourceFoam,left,smoothstep(.03,.14,elapsed/cycle)*(1.-smoothstep(.82,.98,elapsed/cycle)));
      washYoung=mix(.10,1.,sqrt(size*(2.-size)))*source*smoothstep(-1.1,1.7,ends)*residual*smoothstep(.45,.9,residual)*(.42+1.12*eddy)*(1.+min(0.,impactFoam));
    }
    float swash = 1.-smoothstep(.04,.28+.19*face,column+.18*(eddy-.6));
    float bore=1.;
#ifndef JET
    bore=.1+.9*exp(-swashAge(p)/4.);
#endif
    float runup = max(mix(.5,.71,size)*swash*bore,.55*shoal)*(.26+.73*eddy);
    float fronted=froth+runup, spread=2.*fwidth(fronted);
    // How thick the foam lies, 1 hides 95 %. White that was just born drains within seconds, the lace it leaves goes slowly.
    float newest=max(.93*smoothstep(.17-spread,.80+spread,froth)*gate,min(.96,washYoung)*gate), lace=older, age=kept_.a;
    float steepOff=0.;
#ifndef JET
    steepOff=smoothstep(.15,.45,length(swellNormal.xz))*smoothstep(.12,.55,H);
    newest=mix(newest,left_.r,simulated); lace=mix(lace,left_.g,simulated); age=mix(age,left_.b,simulated);
    float strands=smoothstep(2.5,14.,age)*(1.-smoothstep(.035,.13,pixel));
    if(strands>0.) lace*=mix(1.,.55+.9*smoothstep(.45,.98,1.-abs(2.*noiseAt(driftFoam*vec2(.02,.16)+.09*eddy)-1.)),strands);
#endif
    // It lies in rafts of 3 to 15 m with nearly clear water between them, the more the older it is.
    float rafts=eddy-.7, patches=min(2.2,mix(.9*exp(2.*rafts),.65*exp(5.*rafts),smoothstep(.5,4.,age))), drained=newest*min(1.2,patches);
    // What fresh white turns into lies thick at first and opens over about ten seconds.
    float lies=.95*pow(drained,1.25)+(.32+.8*exp(-.25*age)*(1.-exp(-age)))*(1.-steepOff)*lace*patches;
    // Fresh white on the front of a wave means that it still rolls there: decimetres of bubbles, closed. The bubbles below tell how
    // long it has been turning, so it is torn at the foot and closed above. Behind the crest it drains to the net.
    float rolls=0.;
#ifndef JET
    rolls=smoothstep(.12,.9,newest+.55*(curls-.5)+.3*(eddy-.7))*smoothstep(.3,.6,newest)*smoothstep(.03,.16,swellNormal.z);
    rolls*=smoothstep(-.02,.075,cloud+.13*(curls-.5)+.05*(eddy-.7));
#endif
    lies=mix(lies,max(lies,1.6*newest),rolls);
    float swashed=.93*smoothstep(.17,.80,runup)*gate;
    lies=max(lies,.5*swashed*swashed);
    lies=max(lies,.09*drawnUp*smoothstep(.55,1.05,eddy)*gate*smoothstep(.02,.25,max(left_.r+left_.g,older)));
    float landing=smoothstep(.25,.70,impactFoam);
    float struck=.97*smoothstep(.10,.80,impactFoam*mix(.40+.62*eddy+.55*(curls-.35),1.15,landing));
    lies=max(lies,.95*struck*sqrt(struck));
    if(column<1.6){
      float cell=20.*bedFrame.w;
      vec2 fall=vec2(texture2D(bathymetry,uv+vec2(cell,0.)).r-texture2D(bathymetry,uv-vec2(cell,0.)).r,
                     texture2D(bathymetry,uv+vec2(0.,cell)).r-texture2D(bathymetry,uv-vec2(0.,cell)).r)*25.5/40.;
      Wash edgeWash=washAt(p,(1.-shoal)*(1.-smoothstep(.7,1.6,column)),-depth,length(fall));
      float edging=edgeWash.amount*edgeWash.weight;
      lies=max(lies,.5*edging*edging);
    }
    float drawn=wall*(1.-smoothstep(.1,.8,max(froth,impactFoam)));
    float proud=0.;
#ifndef JET
    proud=landing;
    // Thinner than this it has burst.
    lies=max(0.,(1.-.7*drawn)*lies-.006);
    film.y+=.55*drawn*(1.-follows.y)*world.y; filmX.y+=.55*drawn*(1.-follows.y)*pixelX.y; filmY.y+=.55*drawn*(1.-follows.y)*pixelY.y;
    // The pattern is bent and drawn out on the way here, so one pixel covers more of it. dFdx(film) would know how much, but only in
    // blocks of two pixels.
    filmX*=1.5; filmY*=1.5;
    pixel=max(pixel,max(sqrt(length(filmX)*length(filmY)),.125*max(length(filmX),length(filmY))));
#endif
    // The crest of a wave without a lip lies on top of that, see below.
    float tumbles=0.;
#ifndef JET
    tumbles=simulated*clamp(spilled.w,0.,1.)*(1.-smoothstep(1.,1.5,face));
#endif
    float amount=max(foamSpread(lies),.004*step(1.e-3,tumbles)), steep=max(coarse,fwidth(amount)*(1.-smoothstep(.8,.99,simulated)));
    // All pixels of a 2 x 2 block must enter the branch below, or its derivatives mean nothing.
    float someOf=fwidth(step(.003,amount)), crestHides=0.;
    vec3 crestRGB=c;
    float young=max(mix(smoothstep(.1,.8,froth),smoothstep(.10,.75,left_.r),simulated),smoothstep(.2,.8,impactFoam));
    if(amount>.003 || someOf>0.){
    float fresher=max(max(young,smoothstep(.1,.6,washYoung)),smoothstep(.17,.8,runup));
    vec3 sizes=1.-smoothstep(vec3(.50,.13,.035),vec3(1.8,.45,.12),vec3(pixel));
    float rim=.035+.13*smoothstep(.01,.5,pixel), resolves=1.-smoothstep(-3.5,.2,log(pixel));
    float sheet=patchOf(film*.061,0.);
    Froth f=frothAt(film,sheet,filmX,filmY,amount,young,sizes,0.);
    // How much of a thread one pixel spans, from the size of the pixel alone. Its neighbours would know better, but only in blocks
    // of two that stand still on the screen while the foam drifts through, so threads would jump.
    float spans=.21*(1.-exp(-70.*pixel));
    float feather=clamp(max(mix(1.,3.5,wall)*spans,.75*(1.+2.*rim)*steep),rim,1.5);
    // Thread by thread where a pixel can tell, else what all of it hides on average.
    float edgeWidth=clamp(.5*feather,.05,.15);
    // Bubbles of many sizes lie loosely, so light comes through between them too.
    float slack=3.*lies/max(1.e-5,amount*amount*amount), above=edgeWidth*log(1.+exp(f.over/edgeWidth));
    float each=foamTop(lies)*foamHides(slack*above*above*(.35+1.3*f.grain));
    cover=mix(foamMean(lies,amount),each,resolves*(1.-smoothstep(.25,1.,feather)));
    // Where it rolls it bulges: light on the domes, a soft shade with the sky in it between them.
    float domes=smoothstep(.72,.9,f.lump);
#ifndef JET
    // Fresh foam stands some centimetres high: the flatter one looks across it, the less one sees down its holes.
    cover=1.-(1.-cover)*exp(-.08*young*max(0.,1./slant-2.5)-rolls*rolls*(1.+2.4*domes));
#endif
    float near_=(1.-smoothstep(.10,.42,pixel))*(1.-wall), rise=0., shaded=0.;
    vec2 sunward=sunDir.xz*inversesqrt(max(dot(sunDir.xz,sunDir.xz),1.e-4));
    if(near_>0. && f.over>-.6){
      // One look a hand's breadth toward the sun: how the foam slopes there, and whether it stands in the light of the water here.
      float apart=max(.09,pixel);
      Froth g=frothAt(film+apart*sunward*vec2(1.,.62),sheet,filmX,filmY,amount,young,sizes,0.);
      rise=near_*(g.height-f.height)/apart;
      rise/=1.+5.*abs(rise);
      float aside=edgeWidth*log(1.+exp(g.over/edgeWidth));
      shaded=near_*foamTop(lies)*foamHides(slack*aside*aside);
    }
    // Foam lies on the wave, not on the ripples of the water, which run on under it.
    vec3 foamN=normalize(rippleBase-rise*vec3(sunward.x,0.,sunward.y));
    vec3 toLight=foamN+.65*proud*shade*(normalize(sunDir+vec3(0.,1.3,0.))-rippleBase);
    foamN=dot(toLight,toLight)>1.e-8 ? normalize(toLight) : foamN;
#ifdef JET
    foamN.y=abs(foamN.y);
#endif
    float open=mix(1.,smoothstep(.10,.62,f.lump),(.55+.40*young)*near_);
#ifndef JET
    float billowed=.9*fresher*(1.-smoothstep(.32,.63,pixel));
    if(billowed>0.){
      vec2 q=film/1.4;
      float h0=.65*noiseAt(q)+.35*noiseAt(2.1*q+vec2(37.,11.));
      float hx=.65*noiseAt(q+vec2(.2,0.))+.35*noiseAt(2.1*(q+vec2(.2,0.))+vec2(37.,11.));
      float hy=.65*noiseAt(q+vec2(0.,.2))+.35*noiseAt(2.1*(q+vec2(0.,.2))+vec2(37.,11.));
      vec2 tilt=billowed*vec2(hx-h0,hy-h0)/.28;
      tilt/=1.+4.*length(tilt);
      vec3 billow=foamN-tilt.x*vec3(1.,0.,0.)-tilt.y*vec3(0.,-rippleBase.z,rippleBase.y);
      foamN=dot(billow,billow)>1.e-8 ? normalize(billow) : foamN;
      open*=1.-.4*(1.-smoothstep(.30,.70,h0))*smoothstep(0.,.2,billowed);
    }
#endif
    open=mix(open,1.,max(.9*landing,proud))*(1.-hidden*(1.-proud));
#ifdef JET
    float litFoam=foamSun(directSun,shade,1.-smoothstep(.35,.98,jetWater.w))*mix(1.,.55,smoothstep(.35,.70,jetWater.w));
#else
    float litFoam=foamSun(directSun,shade,proud);
#endif
    bubblesRGB=foamLight(foamN,sunDir,directSun,litFoam,open)*(.90+.10*f.grain)*(1.-rolls*(1.-domes)*vec3(.19,.17,.14));
#ifdef JET
    bubblesRGB*=.7+.4*smoothstep(.2,.8,jetClumps);
    float frothThrough=1./(1.+jetWater.z*(.3+1.4*f.lump)*(.6+.8*jetClumps)/.02);
    float backLit=smoothstep(-.15,.25,-dot(n,sunDir))*mix(.5,max(0.,-dot(n,sunDir)),.4);
    bubblesRGB=sqrt(bubblesRGB*bubblesRGB+sceneTint[11].y*lipSun*backLit*frothThrough*sunLight*sunLight);
#endif
    // The lace floats on the water and throws a faint soft shade beside itself, as the sun comes in from the side. Not on a face
    // turned away from the sun.
#ifndef JET
    if(tumbles>.001){
      // Dense white from the same web: closed on top, where its holes are only a faint shade, and towards its lower edge it opens as foam
      // does, in holes, threads and single streaks that run on into the thin white.
      float area=.985*smoothstep(.02,.85,tumbles+.55*(1.-tumbles)*(curls-.5)), thick=pow(-log(1.-area)/2.8,1.54), woven=f.over+1.-amount;
      float past=edgeWidth*log(1.+exp((woven+area-1.)/edgeWidth));
      crestHides=mix(foamMean(thick,area),foamTop(thick)*foamHides(3.*thick/max(1.e-5,area*area*area)*past*past*(.35+1.3*f.grain)),resolves*(1.-smoothstep(.25,1.,feather)));
      crestHides=1.-(1.-crestHides)*exp(-2.5*smoothstep(.5,1.,tumbles));
      // Its light and shade come from the relief of the bubbles, its brightness from the sky above a round crest.
      vec3 stands=normalize(mix(rippleBase,foamN,.6)+vec3(0.,mix(.3,.75,smoothstep(.2,.9,tumbles)),0.));
      crestRGB=foamLight(stands,sunDir,directSun,foamSun(directSun,shade,.55),1.-.5*hidden)*(.84+.16*f.grain)
        *(1.-((1.-smoothstep(.15,.85,woven))*.65+.35*(1.-smoothstep(.35,.75,f.lump)))*vec3(.19,.165,.135));
    }
#endif
    c*=1.-.20*shaded*directSun*(1.-shade)*(1.-cover)*smoothstep(0.,.2,dot(rippleBase,sunDir));
    }
    c=mix(c,bubblesRGB,cover);
#ifndef JET
    c=mix(c,crestRGB,crestHides);
#endif
#ifdef JET
    sheetOpacity=1.-(1.-sheetOpacity)*(1.-cover);
#endif
  }
#ifndef JET
  vec2 restX=dFdx(rest.xy), restY=dFdy(rest.xy);
  if (r<150.) for(int i=0;i<2;i++) {
    vec4 w=wakes[i];
    vec2 delta=rest.xy-w.xy;
    if(w.w>0. && dot(delta,delta)<12.25) {
      vec2 axis=vec2(sin(w.z),cos(w.z));
      float aft=-dot(delta,axis), side=abs(dot(delta,vec2(axis.y,-axis.x)));
      float wet=w.w*(1.-smoothstep(65.,150.,r));
      float contact=1.-smoothstep(.25,1.,4.*side*side+aft*aft);
      c*=1.-.22*contact*wet;
      float trail=smoothstep(-.31,.25,aft)*(1.-smoothstep(.61,3.4,aft));
      float lane=.21+.16*max(0.,aft)+(.04+.12*max(0.,aft))*(eddy-.76);
      float rail=1.-smoothstep(.015,.09+.07*max(0.,aft),abs(side-lane));
      float churn=.46*smoothstep(.62,1.15,aft)*(1.-smoothstep(0.,.28+max(0.,aft)*.11,side));
      vec2 track=vec2(dot(delta,vec2(axis.y,-axis.x)),aft-.8*clock);
      vec4 torn=foamAt(track*vec2(3.1,1.2),vec2(3.1*dot(restX,vec2(axis.y,-axis.x)),-1.2*dot(restX,axis)),vec2(3.1*dot(restY,vec2(axis.y,-axis.x)),-1.2*dot(restY,axis)),clamp(.80*wet*trail*max(rail,1.2*churn),0.,.86),5.4*pixel);
      c=mix(c,bubblesRGB*(.80+.2*torn.z),torn.x);
    }
  }
  // At the round of the edge one pixel spans much of the curve, and there it is taken for the edge.
  float clear=0., onePixel=min(.15,fwidth(tube.w)/max(.5,H));
  // The falling lip turns milky toward its edge, over an uneven width and in faint streaks along its fall, some
  // ten times longer than wide. In the landed one the white of the splash takes over. Texture sizes are set by hand, so it may branch.
  float since=-follows.x-4., falls=smoothstep(.3,.95,since)*(1.-smoothstep(1.05,1.5,since)), rimAt=toTip/max(.5,H);
  if(rimAt<.8 && follows.y*falls>.01){
    float rimPixel=max(length(dFdx(world)),length(dFdy(world)));
    vec2 rim=vec2(rest.x+.06*(grainAt(vec2(1.3*rest.x,.6*tube.w),1.3*rimPixel)-.5),tube.w);
    float lobes=.6*grainAt(vec2(1.1*rest.x,7.5+.8*tube.w),1.1*rimPixel)+.4*grainAt(vec2(4.3*rim.x,19.5+2.*tube.w),4.3*rimPixel);
    float strands=.5*grainAt(rim*vec2(9.,.8),9.*rimPixel)+.5*grainAt(rim*vec2(23.,2.1)+5.,23.*rimPixel), threads=.6*strands+.4*grainAt(rim*vec2(47.,5.)+11.,47.*rimPixel);
    // Torn in places, whole and clear between them: stretches of a few metres with finer and finer gaps, so that none has a side.
    float torn=smoothstep(.30,.70,.45*grainAt(vec2(.55*rest.x,71.5),.55*rimPixel)+.30*grainAt(vec2(2.1*rim.x,57.5+.3*tube.w),2.1*rimPixel)+.25*grainAt(vec2(6.7*rim.x,91.5+.6*tube.w),6.7*rimPixel));
    // The edge itself runs out clear, and the wall of the tube shows through: the white threads reach farther than the water between them,
    // and where there is little white it ends nearly even. It begins once the lip's blunt nose is as thin as the sheet, and closes as it lands.
    float runs=smoothstep(.5,.68,since)*(1.-smoothstep(.8,.91,since)), ends=runs*(.012+.033*(1.-smoothstep(.07,.14,lipDepth/lipH))*mix(.12,smoothstep(.36,.58,1.-strands),torn));
    float soft=max(.01+.04*runs,2.*onePixel), solid=clamp((rimAt-onePixel-ends)/soft,0.,1.);
    clear=(1.-solid*solid*(3.-2.*solid)*mix(solid,1.,solid))*follows.y*smoothstep(0.,.1,runs);
    // The sheet's far side, seen from inside through such a gap, would be a dark line.
    if(rimAt<.2 && runs>.05 && dot(swellNormal,v)<0.) clear=1.;
    // Along the crest one would look into the sheet and out at its end: there it stays closed, and its white leaves gaps instead.
    float closed=smoothstep(.7,.9,abs(v.x));
    clear*=1.-closed;
    float behind=max(0.,rimAt-ends);
    // The bright line along it comes and goes, wider and narrower.
    float line=smoothstep(.39,.58,.6*grainAt(vec2(.9*rest.x,33.5),.9*rimPixel)+.4*grainAt(vec2(3.1*rest.x,45.5),3.1*rimPixel));
    float milk=mix(.10,1.,torn)*((.5-.3*closed)*exp(-behind/mix(.05,.22,smoothstep(.35,.7,lobes)))+mix(.55*(1.-closed),.9,line)*exp(-behind/mix(.004,.035,smoothstep(.35,.7,threads))));
    // Single threads run down the whole lip.
    milk+=.12*smoothstep(.55,.85,grainAt(vec2(10.*rest.x,.22*tube.w+83.),10.*rimPixel))*(1.-smoothstep(.2,.8,rimAt));
    vec3 rimRGB=.95*foamLight(normalize(swellNormal+vec3(0.,2.5,0.)),sunDir,directSun,foamSun(directSun,shade,1.),1.);
    c=mix(c,rimRGB,foamHides(falls*milk*mix(.95,.25+1.5*smoothstep(.3,.75,threads),smoothstep(0.,.06,behind))));
  }
#endif
  c*=1.-.03*diffuseShade;
  c*=1.-contactShade*(1.-.55*cover);
  float alpha=mix(smoothstep(.03,.34,column),1.,shoal);
#ifndef JET
  alpha=1.-(1.-clamp(fresnel,0.,1.))*(1.-alpha);
  alpha*=1.-clear;
  if(clear>.95) discard;
#endif
#ifdef JET
  vec2 rim=jetWater.xy*vec2(1.,2.5);
  vec2 rimX=dFdx(rim), rimY=dFdy(rim);
  vec2 strandPx=vec2(max(length(rimX*vec2(3.1,.9)),length(rimY*vec2(3.1,.9))),max(length(rimX*vec2(9.,2.6)),length(rimY*vec2(9.,2.6))));
  vec2 strandKept=1.-smoothstep(vec2(.25),vec2(.6),strandPx);
  float strands=.09+.50*mix(.5,noiseAt(rim*vec2(3.1,.9)),strandKept.x)+.32*mix(.5,noiseAt(rim*vec2(9.,2.6)+4.),strandKept.y);
  float crestPx=fwidth(jetWater.x);
  float fingerLine=.7*noiseAt(vec2(jetWater.x*2.5,17.5))+.3*mix(.5,noiseAt(vec2(jetWater.x*6.1,23.5)),1.-smoothstep(.25,.6,6.1*crestPx));
  float fingerEdge=max(.08,1.5*fwidth(fingerLine));
  float fingers=smoothstep(.54-fingerEdge,.54+fingerEdge,fingerLine);
  float young=smoothstep(.4,1.9,jetHere), rimWhite=mix(1.,fingers,smoothstep(.78,.9,jetU))*young;
  float hold=jetWater.w*(1.-.55*fingers*smoothstep(.84,1.,jetU));
  hold=clamp(hold+.35*(jetClumps-.5)*(1.-abs(2.*jetWater.w-1.)),0.,1.);
  float holding=hold-.95*strands, holdingPx=fwidth(holding);
  float strung=smoothstep(-max(.10,1.5*holdingPx),max(.10,1.5*holdingPx),holding);
  float frayWidth=max(.25,1.5*fwidth(hold));
  float frayed=1.-smoothstep(.7-frayWidth,.7+frayWidth,hold);
  float rimmed=.92*(1.-smoothstep(0.,max(.35,3.*holdingPx),-holding));
  float tornWhite=frayed*max(strung,rimmed)*rimWhite;
  tornWhite=max(tornWhite,landedMass*(.9+.1*strands));
  float fringe=max(.05,max(.5,H)*(.025+.05*noiseAt(vec2(jetWater.x*1.7,5.))+.015*(strands-.5)));
  float tornBack=.45*(1.-smoothstep(.35,.6,jetClumps))*young;
  float tipWidth=max(.05,fringe*(.5+1.5*fingers)), tipFrom=jetWater.y-tornBack, tipSpread=max(tipWidth,3.*fwidth(tipFrom));
  float tipTorn=(1.-smoothstep(0.,tipSpread,tipFrom))*(tipWidth/tipSpread)*max(fingers,1.-smoothstep(.3,.6,jetClumps))*young;
  tornWhite=max(tornWhite,tipTorn*(.55+.45*strands));
  float rimBand=smoothstep(.78,.9,jetU);
  tornWhite*=mix(.5,1.,clamp(sheetFacing/max(.04,3.*fwidth(sheetFacing)),0.,1.));
  float tearEdge=max(.1,3.*fwidth(jetTears));
  float holes=frayed*(1.-rimBand)*(1.-smoothstep(.45-tearEdge,.45,jetTears))*(1.-landedMass);
  tornWhite*=1.-holes;
  tornWhite*=mix(.75+.25*smoothstep(.2,.6,jetClumps),1.,landedMass);
  tornWhite=foamHides(tornWhite*tornWhite);
  float glassy=sheetOpacity*max(strung*(1.-frayed),.85*holes)*(1.-rimBand*(1.-fingers)*young);
  if(backSide) glassy=min(glassy,cover);
  alpha=tornWhite+glassy*(1.-tornWhite);
  if(alpha<.03 || jetHere<.02) discard;
  vec3 massRGB=foamLight(vec3(0.,1.,0.),sunDir,directSun,foamSun(directSun,shade,1.),1.);
  bubblesRGB=mix(bubblesRGB,massRGB*(.76+.34*smoothstep(.1,.9,billows)),landedMass);
  // Blended by alpha later, so the light of froth and clear sheet is divided by it here.
  c=(bubblesRGB*tornWhite+c/max(.01,sheetOpacity)*glassy*(1.-tornWhite))/alpha;
  float ragged=(1.-fingers)*fringe*(.6+1.6*jetClumps)+tornBack;
  float tipCut=jetWater.y-.08*(strands-.5)-ragged;
  alpha*=smoothstep(0.,max(.35*fringe,3.*fwidth(tipCut)),tipCut);
  alpha*=smoothstep(0.,max(.04,4.5*fwidth(jetAbove.x)),jetAbove.x);
  float partEdge=max(.05,3.*fwidth(billows)), parts=mix(-.1,-.1+1.2*max(clamp(-jetAbove.x,0.,1.),.5*smoothstep(1.5,4.,jetAbove.y)),landedMass);
  alpha*=smoothstep(parts-partEdge,parts+partEdge,billows);
#endif
  gl_FragColor=vec4(air(c,world,1.),alpha);
#ifndef JET
  // At the horizon the middle of a pixel can lie past the edge of the sea. Its place comes out far too distant or behind the camera.
  float inFront=dot(cameraPosition-world,vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]));
  if(inFront<0. || inFront>5.e4) gl_FragColor=vec4(farLight(inFront<0. ? v : -v)*sceneTint[0],1.);
#endif
}`;

// Requests still under way. The first picture waits until this is empty, or 6 s.
const awaiting=new Set();
// Returns load(url, done, fail). Chromium decodes with createImageBitmap, others with an image element.
function pictures(T) {
  const loader=new T.TextureLoader(), agent=navigator.userAgent;
  const bitmaps=typeof createImageBitmap==='function' && location.protocol!=='file:' && /Chrom(e|ium)\//.test(agent);
  return (url,done,fail=()=>{})=>{
    const request={};
    const end=(use,value)=>{ if(!awaiting.delete(request)) return; use(value); };
    awaiting.add(request);
    const plain=()=>loader.load(url,map=>{
      const ready=()=>end(done,map);
      map.image.decode ? map.image.decode().then(ready,ready) : ready();
    },undefined,()=>end(fail));
    if(!bitmaps) { plain(); return request; }
    fetch(url).then(r=>{ if(!r.ok) throw r; return r.blob(); })
      .then(blob=>createImageBitmap(blob,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'}))
      .then(image=>{
        const map=new T.Texture(image);
        map.flipY=false;
        map.needsUpdate=true;
        end(done,map);
      },plain);
    return request;
  };
}
function onScene(id, absent) {
  const frame=$('scene').getBoundingClientRect(), el=id==='sceneTop' ? $(id).firstElementChild : $(id), r=el.getBoundingClientRect();
  if (!r.width || !r.height) return absent;
  return {left:r.left-frame.left,right:r.right-frame.left,top:r.top-frame.top,bottom:r.bottom-frame.top};
}
// What app.js hands to oceanScene(): its elements, forecast and state, and the coastal survey,
// a 20 m grid per beach, rows from south to north, decimetres above mean sea level.
let $, D, S, at, day, TOWNS, drawMarks, selectBeach, showRegion, swellMap, survey = {};
// Bed height in metres, east and north of the map pin. Splits cells into the same triangles as the mesh.
function groundAt(spot,east,north) {
  east+=spot.shiftE??0;
  north+=spot.shiftN??0;
  const {n,cell_m:step} = survey, grid=survey.beaches[spot.id], mid=(n-1)/2;
  const x=mid+east/step, y=mid+north/step;
  if (x<0 || y<0 || x>=n-1 || y>=n-1) return -Infinity;
  const i=Math.floor(y)*n+Math.floor(x), u=x%1, v=y%1;
  return .1*(u+v <= 1
    ? grid[i]*(1-u-v)+grid[i+1]*u+grid[i+n]*v
    : grid[i+n+1]*(u+v-1)+grid[i+1]*(1-v)+grid[i+n]*(1-u));
}
// Bend of the break line at x, in metres. Twin of contour() in the shader, keep both equal.
function bendAt(arc,width,x) {
  if (!width) return 0;
  const margin=Math.max(0,Math.abs(x)-width);
  const j=centreIndex+Math.sign(x)*(Math.min(8,8*Math.abs(x)/width)+Math.min(centreIndex-8,margin/flankStep));
  const i=Math.min(baySize-2,Math.floor(j)), t=j-i;
  const a=arc[i], b=arc[i+1];
  const factor=2*(margin>0 ? 8*flankStep : width)/(width+8*flankStep);
  const m=.5*(b-(arc[i-1]??a))*(Math.abs(i-centreIndex)===8 ? factor : 1);
  const n=.5*((arc[i+2]??b)-a)*(Math.abs(i+1-centreIndex)===8 ? factor : 1);
  return a+(b-a)*t*t*(3-2*t)+t*(1-t)*((1-t)*m-t*n);
}
function riderZ(sea,x,z) {
  return z-bendAt(sea.bay.value,sea.halfWidth.value,x);
}
// Moves the scene along the shore from the map pin to the main peak. groundAt() applies the shift.
function breakFrame(spot) {
  const lateral=survey.lineups?.[spot.id]?.home;
  if (!lateral) return spot;
  const a=spot.facing*Math.PI/180;
  return {...spot,lateral,shiftE:lateral*Math.cos(a),shiftN:-lateral*Math.sin(a)};
}
// Ride directions of a peak. A surfer faces the sand, so his left is +x.
const ways=dir=>({plus:/[LB]/i.test(dir),minus:/[RB]/i.test(dir)});
// Spreads count people over the peaks by share, level and wave height. The first is the middle one.
function peaksOf(spot,face,count) {
  const {peaks=[],max=[]}=survey.lineups?.[spot.id] ?? {}, lateral=spot.lateral??0;
  const ease=(a,b)=>softly(face,a,b), home={x:0,spread:14,share:0,way:{plus:false,minus:false}}, all=[home];
  for (const {x:at,dir,lv,share,spread} of peaks) {
    const x=at-lateral, weight=share*(lv===3 && peaks.length>1 ? .04+.96*ease(1.1,1.9) : lv ? 1 : 1-.75*ease(max[1]??1.3,max[2]??2.4));
    if (Math.abs(x)>380) continue;
    if (Math.abs(x)>=48) { all.push({x,spread,share:weight,way:ways(dir)}); continue; }
    const {plus,minus}=ways(dir);
    home.share+=weight;
    home.spread=Math.max(home.spread,spread);
    home.way={plus:home.way.plus || plus,minus:home.way.minus || minus};
  }
  if (!home.share) { home.share=.5; home.way={plus:true,minus:true}; }
  const total=all.reduce((sum,p)=>sum+p.share,0);
  for (const p of all) p.count=Math.floor(p.part=count*p.share/total);
  let left=count-all.reduce((sum,p)=>sum+p.count,0);
  for (const p of [...all].sort((a,b)=>b.part%1-a.part%1)) if (left-->0) p.count++;
  if (!home.count) { const most=all.reduce((a,b)=>b.count>a.count ? b : a); if (most.count) { most.count--; home.count++; } }
  return all.filter(p=>p===home || p.count);
}
// Fits the line where waves of this height break, into arc. Returns {width, offset}, or null.
function breakContour(spot,tide,face,arc) {
  const a=spot.facing*Math.PI/180, s=Math.sin(a), c=Math.cos(a);
  const bed=tide-Math.max(.65,face/.78);
  const height=(x,q)=>groundAt(spot,c*x+s*q,-s*x+c*q);
  function crossing(x) {
    let deep=height(x,252);
    if (deep>=bed) return null;
    for (let q=248;q>=-348;q-=4) {
      const shallow=height(x,q);
      if (shallow>=bed) return q+4*(shallow-bed)/(shallow-deep);
      deep=shallow;
    }
    return null;
  }
  const offset=crossing(0);
  if (offset==null) return null;
  widths: for (const width of [400,300,200,160,120,80,60,40]) {
    const samples=[];
    for (let i=-8;i<=8;i++) {
      const q=i===0 ? offset : crossing(width*i/8);
      if (q==null) continue widths;
      samples.push(q);
    }
    const smooth=i=>((samples[i-1] ?? samples[i])+2*samples[i]+(samples[i+1] ?? samples[i]))/4;
    function setArc(centre,curve=smooth) {
      for (let i=-8;i<=8;i++) arc[centreIndex+i]=i ? curve(i+8)-centre : 0;
      arc.fill(arc[centreIndex-8],0,centreIndex-8);
      arc.fill(arc[centreIndex+8],centreIndex+9);
    }
    function fit(centre,curve) {
      setArc(centre,curve);
      let previous, error=0, core=0;
      for (let i=-80;i<=80;i++) {
        const x=i*width/80, q=offset+bendAt(arc,width,x);
        const floor=height(x,q);
        if (floor>tide-.25 || Math.abs(floor-bed)>Math.max(.5,.35*(tide-bed))) return null;
        if (i>-80 && Math.abs(q-previous)>1.5*width/80) return null;
        if (i%5===0) {
          for (let d=20;d<=100;d+=20) {
            if (height(x,q-d)<bed-.5 || height(x,q+d)>bed+.5) return null;
          }
        }
        error+=Math.abs(floor-bed);
        if (Math.abs(x)<=100) core+=Math.abs(floor-bed);
        previous=q;
      }
      return {error,core};
    }
    const centre=smooth(8), original=fit(centre);
    if (!original) continue widths;
    let best=original;
    if (centre!==offset && face/.78>=.65) {
      const pinned=fit(offset);
      if (!pinned || pinned.error>=original.error || pinned.core>original.core) setArc(centre);
      else best=pinned;
    }
    if (width/8>survey.cell_m && face/.78>=.65) {
      const before=arc.slice();
      const q=samples.map((d,i)=>{
        const x=width*(i-8)/8;
        return ((crossing(x-survey.cell_m) ?? d)+2*d+(crossing(x+survey.cell_m) ?? d))/4;
      });
      const updated=fit(offset,i=>q[i]);
      if(!updated || updated.error>=best.error || updated.core>best.core) arc.set(before);
    }
    for (const side of [-1,1]) {
      let q=offset+arc[centreIndex+side*8], connected=true;
      for (let j=9;j<=centreIndex;j++) {
        const x=side*(width+(j-8)*flankStep);
        const next=connected && Math.abs(x)<=400 ? crossing(x) : null;
        connected=next!==null && Math.abs(next-q)<=1.5*flankStep;
        for(let d=20;connected && d<=100;d+=20)
          if(height(x,next-d)<bed-.5 || height(x,next+d)>bed+.5) connected=false;
        if(connected) q=next;
        arc[centreIndex+side*j]=q-offset;
      }
    }
    return {width,offset};
  }
  return null;
}
// Fallback without a fitted line: the nearest breaking depth straight out from the middle, in metres.
function offshoreDistance(spot, tide, face) {
  const angle=spot.facing*Math.PI/180, depth=Math.max(.65,face/.78);
  const east=Math.sin(angle), north=Math.cos(angle);
  const gap=d=>tide-groundAt(spot,d*east,d*north)-depth;
  let previous=gap(0);
  const step=previous<0 ? 2 : -2;
  for (let d=step;Math.abs(d)<(survey.n-1)*survey.cell_m/2;d+=step) {
    const current=gap(d);
    if (current*previous<=0) return d-step*current/(current-previous);
    previous=current;
  }
  return 0;
}
// u, v and w split edges ab, bc and ca respectively. A missing split is zero.
function splitFace(indices,a,b,c,u,v,w) {
  if (u && v && w) indices.push(a,u,w,u,b,v,w,v,c,u,v,w);
  else if (!u && !v && !w) indices.push(a,b,c);
  else {
    if (u && w) [a,b,c,u,v,w]=[c,a,b,w,u,v];
    else if (!u && v) [a,b,c,u,v,w]=[b,c,a,v,w,u];
    else if (!u) [a,b,c,u,v,w]=[c,a,b,w,u,v];
    if (v) indices.push(a,u,c,u,v,c,u,b,v);
    else indices.push(a,u,c,u,b,c);
  }
}

// Splits steep dry triangles. Further out than 350 m the last time only at the foot, where sand meets rock: the
// others would be a few pixels large. Neighbours share each midpoint, so there are no cracks. Survey points stay.
function* refineCliffs(vertices,indices,step,n,samples,fine,schist) {
  // Measured midpoints as pairs: step to the next key on the half-step grid, height in decimetres.
  const heights=new Map();
  for(let i=0,key=0;i<samples.length;i+=2) {
    key+=samples[i];
    heights.set(key,.1*samples[i+1]);
  }
  const source=indices.splice(0), slope=new Array(vertices.length/3).fill(0);
  const y=i=>vertices[3*i+1];
  for (let i=0;i<source.length;i+=3) {
    const a=source[i], b=source[i+1], c=source[i+2];
    const grade=(Math.max(y(a),y(b),y(c))-Math.min(y(a),y(b),y(c)))/step;
    for (const j of [a,b,c]) slope[j]=Math.max(slope[j],grade);
  }
  const edges=new Map(), surveyed=new Set(), passes=fine ? 3 : 2;
  let reach=Infinity;
  function midpoint(a,b) {
    if (Math.max(y(a),y(b))<2 || slope[a]+slope[b]<.68) return 0;
    const x=.5*(vertices[3*a]+vertices[3*b]), z=.5*(vertices[3*a+2]+vertices[3*b+2]);
    if (Math.min(y(a),y(b))>8 && Math.hypot(x,z+29)>reach) return 0;
    const key=Math.min(a,b)*1000000+Math.max(a,b);
    let m=edges.get(key);
    if (m===undefined) {
      m=slope.length;
      edges.set(key,m);
      const h=.5*(y(a)+y(b)), grade=.5*(slope[a]+slope[b]);
      slope.push(grade);
      if (a<n*n && b<n*n && Math.min(y(a),y(b))>=2.5) {
        const key=(Math.floor(a/n)+Math.floor(b/n))*(2*n-1)+a%n+b%n;
        const measured=heights.get(key);
        if (measured!==undefined) {
          vertices.push(x,measured,z);
          surveyed.add(m);
          return m;
        }
      }
      const seam=Math.sin(x*.61+z*.41+h*.09)*Math.cos(x*.15-z*.31)+.5*Math.sin(h*1.6-x*.32);
      const scale=Math.min(.95,grade*.84)*Math.min(1,Math.max(0,(h-1.5)/3));
      const span=Math.hypot(vertices[3*a]-vertices[3*b],vertices[3*a+2]-vertices[3*b+2]);
      let relief=.18*span;
      if (Math.min(y(a),y(b))>=2.5+1.5*relief) relief=Math.min(relief,Math.abs(y(a)-y(b))/3);
      vertices.push(x,h+seam*scale*relief,z);
    }
    return m;
  }
  for (let pass=0;pass<passes;pass++) {
    if (pass) reach=350*(passes-pass);
    const triangles=pass ? indices.splice(0) : source;
    for (let i=0;i<triangles.length;i+=3) {
      if (i%2400===0) yield;
      let a=triangles[i], b=triangles[i+1], c=triangles[i+2];
      let u=midpoint(a,b), v=midpoint(b,c), w=midpoint(c,a);
      splitFace(indices,a,b,c,u,v,w);
    }
  }
  if (!fine) return;
  const count=vertices.length/3, normal=new Float32Array(3*count);
  for (let i=0;i<indices.length;i+=3) {
    if (i%15000===0) yield;
    const [a,b,c]=[3*indices[i],3*indices[i+1],3*indices[i+2]], v=vertices;
    const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2], wx=v[c]-v[a],wy=v[c+1]-v[a+1],wz=v[c+2]-v[a+2];
    const nx=uy*wz-uz*wy, ny=uz*wx-ux*wz, nz=ux*wy-uy*wx;
    for (const j of [a,b,c]) { normal[j]+=nx; normal[j+1]+=ny; normal[j+2]+=nz; }
  }
  for (let i=n*n;i<count;i++) {
    if (i%8000===0) yield;
    if (surveyed.has(i)) continue;
    const j=3*i, x=vertices[j], h=vertices[j+1], z=vertices[j+2];
    const flat=Math.hypot(normal[j],normal[j+2]), length=Math.hypot(flat,normal[j+1]);
    const steep=Math.min(1,Math.max(0,(flat/length-.5)/.3))*Math.min(1,Math.max(0,(h-3)/4));
    if (!steep) continue;
    const u=x-schist*.45*h, w=z+schist*.3*h;
    const gully=1-Math.abs(Math.sin(.21*u+.17*w+1.4*Math.sin(.083*u-.12*w)));
    const rib=Math.sin(.67*u-.53*w+.9*Math.sin(.31*w));
    const bed=Math.sin(1.35*h+.5*Math.sin(.13*x+.1*z));
    const shift=steep*(-1.35*gully*gully+.32*rib+(schist ? .12 : .42)*bed)*Math.sign(normal[j+1] || 1);
    vertices[j]+=shift*normal[j]/flat;
    vertices[j+2]+=shift*normal[j+2]/flat;
  }
}

// Carve the surveyed mesh itself. A joint crosses many triangles, with schist
// breaking into inclined plates and limestone into deep horizontal benches.
function* fracturedRock(v,ix,streets,fine,slate,amado,s,c) {
  const reserved=new Set(), cell=(x,z)=>Math.floor(x/8)*1024+Math.floor(z/8);
  for (const {rows,half} of streets?.roads ?? []) for (const row of rows) {
    if (!row.ok) continue;
    const r=Math.ceil((half+row.edge+3)/8);
    for(let a=-r;a<=r;a++) for(let b=-r;b<=r;b++) reserved.add(cell(row.x,row.z)+1024*a+b);
  }
  for(let pass=0;pass<(fine ? 2 : 1);pass++) {
    const count=v.length/3, edges=new Map(), cut=new Uint8Array(count);
    const radius=pass ? 203 : fine ? 350 : 270;
    const key=(a,b)=>a<b ? a*count+b : b*count+a;
    function cleave(a,b,nx,nz) {
      const k=key(a,b);
      if(edges.has(k)) return;
      const i=3*a,j=3*b;
      let x=.5*(v[i]+v[j]), y=.5*(v[i+1]+v[j+1]), z=.5*(v[i+2]+v[j+2]);
      if(y<3 || reserved.has(cell(x,z))) return;
      const span=Math.hypot(v[j]-v[i],v[j+1]-v[i+1],v[j+2]-v[i+2]);
      if(span<(pass ? 1.55 : 2.15)) return;
      const slateHere=amado ? Math.min(1,Math.max(0,(s*x+c*(z+29)-160)/140)) : slate;
      // Move the cut along the edge towards the nearest stratum. Keep it
      // clear of the ends, where a tiny triangle would fold under displacement.
      const east=.09+.75*slateHere, south=.035-.52*slateHere;
      const dx=v[j]-v[i],dy=v[j+1]-v[i+1],dz=v[j+2]-v[i+2], cross=dy+east*dx+south*dz;
      const level=y+east*x+south*z+.48*Math.sin(.23*x+.16*z);
      const spacing=Math.PI/1.83;
      const along=Math.abs(cross)<.4 ? 0 : Math.max(-.21,Math.min(.21,(spacing*(Math.round(level/spacing-.5)+.5)-level)/cross));
      x+=along*dx; y+=along*dy; z+=along*dz;
      if(y<3 || reserved.has(cell(x,z))) return;
      const bed=level+along*cross;
      const joint=.59*x-.73*z+.22*y+.61*Math.sin(.34*x+.43*z);
      const crack=Math.abs(Math.sin(joint+.23*Math.sin(1.73*bed)));
      const layer=Math.sin(1.83*bed+.48*Math.sin(.49*bed))+.36*Math.sin(4.9*bed);
      // The soft seam retreats under a harder cap. Long bedding planes
      // break at the joints rather than displacing every cut independently.
      const shelf=Math.max(-1,Math.min(1,2.6*layer));
      const seam=Math.max(0,Math.cos(1.83*bed+.48*Math.sin(.49*bed)))**6;
      const chip=Math.sin(3.4*x+1.27*y)*Math.sin(2.25*z-4.7*y);
      const offset=pass ? .16*chip+.24*shelf-.34*(1-crack)**5-.22*seam
                        : .68*shelf+.14*chip-.94*(1-crack)**4+.32*Math.sin(.65*bed)-.37*seam;
      const limit=Math.min(1.1,(.5-Math.abs(along))*.48*span);
      const shift=Math.max(-limit,Math.min(limit,offset));
      edges.set(k,v.length/3);
      cut[a]=cut[b]=1;
      v.push(x+nx*shift,y,z+nz*shift);
    }
    // A single midpoint on both sides of a seam. Preserve all original survey
    // posts and stitch even a flat neighbour sharing just one of the cut edges.
    for(let i=0;i<ix.length;i+=3) {
      if(i%9000===0) yield;
      const a=ix[i]*3,b=ix[i+1]*3,d=ix[i+2]*3;
      if(Math.min(v[a+1],v[b+1],v[d+1])<2.5) continue;
      const x=(v[a]+v[b]+v[d])/3,z=(v[a+2]+v[b+2]+v[d+2])/3;
      if(x*x+(z+29)**2>radius*radius || reserved.has(cell(x,z))) continue;
      const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2];
      const wx=v[d]-v[a],wy=v[d+1]-v[a+1],wz=v[d+2]-v[a+2];
      const nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;
      const wall=Math.sqrt(nx*nx+nz*nz);
      if(wall<=(pass ? 1.3 : .94)*Math.abs(ny)) continue;
      const dx=nx/wall,dz=nz/wall;
      cleave(ix[i],ix[i+1],dx,dz);
      cleave(ix[i+1],ix[i+2],dx,dz);
      cleave(ix[i+2],ix[i],dx,dz);
    }
    if(!edges.size) break;
    const original=ix.length;
    for(let i=0;i<original;i+=3) {
      if(i%18000===0) yield;
      const a=ix[i],b=ix[i+1],d=ix[i+2];
      if(!cut[a] && !cut[b] && !cut[d]) continue;
      const u=edges.get(key(a,b)),w=edges.get(key(b,d)),t=edges.get(key(d,a));
      if(!u && !w && !t) continue;
      splitFace(ix,a,b,d,u,w,t);
      ix[i+2]=ix.pop(); ix[i+1]=ix.pop(); ix[i]=ix.pop();
    }
  }
  return (x,z)=>reserved.has(cell(x,z));
}

function fallenStone(v,ix,random,slate,X,Y,Z,r,angle,shelf,chip) {
  const height=r*(shelf ? .22+.24*random() : .48+.56*random());
  const turn=angle+(shelf ? .22 : .7)*(random()-.5), cs=Math.cos(turn),sn=Math.sin(turn);
  const base=v.length/3, tilt=shelf ? -.09*cs-.035*sn+slate*(.52*sn-.4*cs) : .46*(random()-.5)+.26*slate;
  const breadth=shelf ? .38+.2*random() : .52+.36*random();
  // Small chips only need two rings. Keep the lip on the main blocks.
  const sides=chip ? 4 : 6, rings=chip ? 2 : 3;
  for(let j=0;j<sides;j++) {
    const phase=(j+.34*random())*2*Math.PI/sides;
    const dx=Math.cos(phase)*r, dz=Math.sin(phase)*r*breadth*(.84+.26*random());
    const side=dx*cs-dz*sn, forward=dx*sn+dz*cs;
    const cap=shelf ? .77+.18*random() : .38+.43*random();
    const rise=dx*tilt;
    v.push(X+side*.77,Y-height*.64+.77*rise,Z+forward*.77);
    if(!chip) v.push(X+side,Y+height*(.09+.27*random())+rise,Z+forward);
    v.push(X+side*cap,Y+height*(.72+.2*random())+rise*cap,Z+forward*cap);
  }
  for(let j=0;j<sides;j++) {
    const p=base+rings*j,q=base+rings*((j+1)%sides), top=rings-1;
    for(let t=p,bottom=q;t<p+top;t++,bottom++) ix.push(t,t+1,bottom,bottom,t+1,bottom+1);
    if(j>0 && j<sides-1) ix.push(base+top,q+top,p+top,base,p,q);
  }
}

// On measured stacks break up the broad shoulders between tide marks. Keep
// each block inside its host triangle's incircle and below the surveyed peak.
function reefBlocks(v,ix,first,peak,slate,fine,random) {
  const end=ix.length;
  for(let i=first;i<end;i+=3) {
    const a=3*ix[i],b=3*ix[i+1],d=3*ix[i+2];
    const twiceArea=(v[b+2]-v[a+2])*(v[d]-v[a])-(v[b]-v[a])*(v[d+2]-v[a+2]);
    if(twiceArea<.25) continue;
    const u=Math.hypot(v[b]-v[d],v[b+2]-v[d+2]),w=Math.hypot(v[d]-v[a],v[d+2]-v[a+2]);
    const t=Math.hypot(v[a]-v[b],v[a+2]-v[b+2]),perimeter=u+w+t;
    const axis=j=>(u*v[a+j]+w*v[b+j]+t*v[d+j])/perimeter;
    const x=axis(0),y=axis(1),z=axis(2);
    if(y< -2.1 || y>1.6 || random()>(fine ? .72 : .38)) continue;
    const r=Math.min(twiceArea/perimeter,1+1.3*random(),(peak-y)/1.4);
    if(r<(fine ? .22 : .4)) continue;
    fallenStone(v,ix,random,slate,x,y,z,r,random()*Math.PI,false,r<.55);
  }
}

const cliffRing=Array.from({length:8},(_,i)=>[17*Math.cos(i*Math.PI/4),17*Math.sin(i*Math.PI/4)]);
function cliffStrength(spot,east,north,y,scale=1) {
  let rise=0;
  for(const [de,dn] of cliffRing) {
    rise=Math.max(rise,groundAt(spot,east+scale*de,north+scale*dn)-y);
    if(rise>=20) return 1;
  }
  return rise>9 ? .2+.8*(rise-9)/11 : 0;
}

// Green holds the shingle fraction even beyond the individual mesh budget.
// Use the same north-first grid as the beach mask, independent of photo load.
function shingleMap(spot,reserved,data) {
  const bearing=spot.facing*Math.PI/180,c=Math.cos(bearing),s=Math.sin(bearing);
  for(let row=1;row<319;row++) for(let col=1;col<319;col++) {
    const east=(col-159.5)*5,north=(159.5-row)*5;
    const y=groundAt(spot,east,north);
    if(y<1.25 || y>7 || reserved(c*east-s*north,-s*east-c*north-29)) continue;
    // Smaller fragments spread about eight metres farther out than
    // boulders. Keep this outer skirt lighter than the source at the foot.
    const toe=cliffStrength(spot,east,north,y);
    const skirt=cliffStrength(spot,east,north,y,1.5);
    const strength=.25*toe+.75*skirt;
    data[2*(row*320+col)+1]=Math.round(255*strength);
  }
}

// Water-worn cobbles have broad shoulders and a low crown. Follow the
// host slope so the downhill side stays buried even on a steep apron.
function roundedStone(v,ix,random,X,Y,Z,r,gx,gz) {
  const base=v.length/3, angle=random()*Math.PI, c=Math.cos(angle),s=Math.sin(angle);
  const breadth=.56+.36*random(), height=r*(.29+.34*random());
  // A low triangular table over a wider pentagon. The two rings
  // keep a flat top without paying for a third ring on every pebble.
  for(let j=0;j<8;j++) {
    const top=j>=5, phase=(top ? (j-5)/3 : j/5)*Math.PI*2+.22*random();
    const radius=top ? r*(.43+.26*random()) : r;
    const a=radius*Math.cos(phase), b=radius*breadth*Math.sin(phase);
    const dx=a*c-b*s,dz=a*s+b*c;
    const h=top ? height*(.72+.28*random()) : -.21*r;
    v.push(X+dx,Y+gx*dx+gz*dz+h,Z+dz);
  }
  for(const i of [0,1,2,0,2,3,0,3,4, 5,7,6,
                  0,5,1,1,5,6,1,6,2,2,6,3,3,6,7,3,7,4,4,7,5,4,5,0]) ix.push(base+i);
}

// Resistant courses jut out of steep faces. On lower slopes the same
// stone breaks into a fan of rubble. Anchor each piece in a host triangle.
function* scree(v,ix,fine,slate,reserved,strength,shingle=false) {
  const ledgeRandom=seeded(1567),toeRandom=seeded(3751), end=ix.length;
  // Extending the strip along the coast must not reshuffle nearby stones.
  const chips=seeded(9451),nearCobbles=seeded(1167),farStones=seeded(3749);
  const reach=fine ? 350 : 270;
  for(let i=0;i<end;i+=3) {
    if(i%18000===0) yield;
    const a=3*ix[i],b=3*ix[i+1],d=3*ix[i+2];
    const y=(v[a+1]+v[b+1]+v[d+1])/3;
    if(y<1.8 || y>48) continue;
    const x=(v[a]+v[b]+v[d])/3,z=(v[a+2]+v[b+2]+v[d+2])/3;
    const radial=x*x+(z+29)**2, distant=radial>reach*reach;
    if(distant && (!shingle || y>=5.5 || radial>620*620)) continue;
    if(reserved(x,z)) continue;
    const ux=v[b]-v[a],uy=v[b+1]-v[a+1],uz=v[b+2]-v[a+2];
    const wx=v[d]-v[a],wy=v[d+1]-v[a+1],wz=v[d+2]-v[a+2];
    const horizontal=uz*wx-ux*wz;
    if(horizontal<=0) continue;
    const nx=uy*wz-uz*wy,nz=ux*wy-uy*wx;
    const wall=Math.hypot(nx,nz), slope=wall/horizontal;
    const shelf=slope>1.85;
    // Lower, flatter triangles only catch rockfall near a surveyed cliff.
    const toe=y<5.5 && slope<.5 && strength ? strength(x,y,z) : 0;
    if(!toe && (distant || slope<.5 || (!shelf && y>13) || y<3.6 || Math.min(v[a+1],v[b+1],v[d+1])<2.6)) continue;
    // Sample ledges by exposed area, not by their nearly zero footprint.
    const random=distant ? farStones : toe ? toeRandom : ledgeRandom;
    const area=shelf ? wall : horizontal, spacing=shelf ? 188 : toe ? 19 : 27;
    const distance=1+(x*x+(z+29)**2)/36500;
    // The higher the cliff rises within 17 m, the thicker the apron.
    // Break the band into fans with bare sand between them.
    if(toe) {
      const cobbles=distant ? farStones : nearCobbles;
      const fan=.5+.25*Math.sin(.43*x+.24*z)+.25*Math.sin(.18*x-.56*z);
      const load=toe*(.38+1.42*fan)*(.75+1.6*slope)*(.8+.85*slate);
      // At the outer ends the material carries the fine gravel. Keep
      // only enough larger cobbles to break the silhouette of the shore.
      const density3D=distant ? (fine ? .55 : .12) : (fine ? 1.45 : .44);
      const stones=Math.min(fine ? 32 : 11,Math.floor(area*load*density3D/Math.sqrt(distance)+cobbles()));
      for(let j=0;j<stones;j++) {
        const t=Math.sqrt(cobbles()), u=t*cobbles(), w=t-u;
        const X=v[a]+ux*u+wx*w,Y=v[a+1]+uy*u+wy*w,Z=v[a+2]+uz*u+wz*w;
        if(Y<1.8 || Y>5.5 || reserved(X,Z)) continue;
        const rise=strength(X,Y,Z);
        if(!rise) continue;
        const r=(fine ? .21 : .27)+(.33+.38*rise)*cobbles()**1.45;
        roundedStone(v,ix,cobbles,X,Y,Z,r,-nx/horizontal,-nz/horizontal);
      }
    }
    if(toe && !distant) {
      const density=(fine ? 1.1 : .37)*(.55+1.8*slope)*(shingle ? 1.6 : 1.);
      const count=Math.min(fine ? 8 : 4,Math.floor(.5*area*density/distance+chips()));
      for(let j=0;j<count;j++) {
        const t=Math.sqrt(chips()), u=t*chips(), w=t-u;
        const X=v[a]+ux*u+wx*w,Y=v[a+1]+uy*u+wy*w,Z=v[a+2]+uz*u+wz*w;
        if(Y<1.8 || Y>5.5 || reserved(X,Z) || !strength(X,Y,Z)) continue;
        const r=(fine ? .065 : .14)+(.16+.22*slope)*chips()**2;
        // Partly bury loose fragments in the sand.
        fallenStone(v,ix,chips,slate,X,Y-.18*r,Z,r,chips()*Math.PI,false,true);
      }
    }
    if(random()*spacing*(fine ? 1 : 2.4)*distance>area) continue;
    const radius=shelf ? 1.45+2.15*random() : toe ? .32+random()**2*1.36 : .56+random()**2*1.73;
    const angle=shelf ? Math.atan2(-nx,nz) : random()*Math.PI;
    const pieces=shelf ? 1 : fine ? 4 : 2;
    for(let k=0;k<pieces;k++) {
      const u=k ? random()*.83 : 1/3, w=k ? random()*(1-u) : 1/3;
      const X=v[a]+ux*u+wx*w,Y=v[a+1]+uy*u+wy*w,Z=v[a+2]+uz*u+wz*w;
      if(Y<(toe ? 1.8 : 3) || reserved(X,Z)) continue;
      if(toe && k && (Y>5.5 || !strength(X,Y,Z))) continue;
      const r=k ? radius*(.1+.38*random()) : radius;
      fallenStone(v,ix,random,slate,X,Y,Z,r,angle,shelf,k);
    }
  }
}

// Returns height(x,z), the top of the mesh there or -Infinity. step is the cell size of its index: the triangles of all
// cells lie one after another in `lists`, those of cell k from starts[k] to starts[k+1].
function* indexHeights(geometry,step) {
  // Built meshes already have stable typed buffers. Only the construction arrays
  // passed before road grading need a snapshot.
  const positions=geometry.attributes.position.array, indices=geometry.index.array;
  const p=ArrayBuffer.isView(positions) ? positions : Float64Array.from(positions);
  const t=ArrayBuffer.isView(indices) ? indices : Uint32Array.from(indices), cell=v=>Math.floor(v/step);
  if (!t.length) return ()=>-Infinity;
  let west=Infinity, east=-Infinity, north=Infinity, south=-Infinity;
  for (const i of t) {
    west=Math.min(west,p[3*i]); east=Math.max(east,p[3*i]);
    north=Math.min(north,p[3*i+2]); south=Math.max(south,p[3*i+2]);
  }
  const left=cell(west), top=cell(north), columns=cell(east)-left+1, rows=cell(south)-top+1, starts=new Uint32Array(columns*rows+2);
  let lists=null;
  yield;
  // First count, then fill: starts runs one cell ahead and has moved into place at the end.
  for (const fill of [false,true]) {
    for (let i=0;i<t.length;i+=3) {
      if (i%15000===0) yield;
      const a=3*t[i], b=3*t[i+1], c=3*t[i+2];
      const from=cell(Math.min(p[a],p[b],p[c]))-left, to=cell(Math.max(p[a],p[b],p[c]))-left, low=cell(Math.min(p[a+2],p[b+2],p[c+2]))-top, high=cell(Math.max(p[a+2],p[b+2],p[c+2]))-top;
      for (let z=low;z<=high;z++) for (let k=z*columns+from;k<=z*columns+to;k++) {
        if (fill) lists[starts[k+1]++]=i;
        else starts[k+2]++;
      }
    }
    if (fill) break;
    for (let k=2;k<starts.length;k++) starts[k]+=starts[k-1];
    lists=new Uint32Array(starts[starts.length-1]);
  }
  return (x,z)=>{
    const column=cell(x)-left, row=cell(z)-top;
    let y=-Infinity;
    if (!(column>=0 && column<columns && row>=0 && row<rows)) return y;
    const k=row*columns+column, end=starts[k+1];
    for (let n=starts[k];n<end;n++) {
      const i=lists[n], a=3*t[i], b=3*t[i+1], c=3*t[i+2];
      const u=p[b]-p[a], v=p[b+2]-p[a+2], w=p[c]-p[a], q=p[c+2]-p[a+2];
      const d=u*q-v*w;
      if (Math.abs(d)<1e-9) continue;
      const dx=x-p[a], dz=z-p[a+2], B=(dx*q-dz*w)/d, C=(dz*u-dx*v)/d;
      if (B>=-1e-6 && C>=-1e-6 && B+C<=1.000001)
        y=Math.max(y,p[a+1]+B*(p[b+1]-p[a+1])+C*(p[c+1]-p[a+1]));
    }
    return y;
  };
}

// Sorts parts into nx by nz cells of equal count. gpu/renderer.js skips the cells outside the view.
// x and z: the middle of each part.
function* inCells(T,geometry,x,z,nx,nz,boxed) {
  const parts=x.length, order=ranked(x), cells=[];
  for (let i=0;i<nx;i++) {
    yield;
    const from=Math.round(parts*i/nx), across=order.slice(from,Math.round(parts*(i+1)/nx));
    const strip=ranked(Float32Array.from(across,part=>z[part])).map(k=>across[k]);
    order.set(strip,from);
    for (let j=0;j<nz;j++) {
      const start=Math.round(strip.length*j/nz), end=Math.round(strip.length*(j+1)/nz), box=new T.Box3();
      for (let k=start;k<end;k++) boxed(strip[k],box);
      if (end>start) cells.push({start:from+start,count:end-start,box});
    }
  }
  yield;
  geometry.cells=cells;
  return order;
}
// The places of these numbers from the smallest to the largest, equal ones in the order they have: a radix sort by the
// bits of the floats, many times faster than sort() with a function that compares.
function ranked(values) {
  const n=values.length, keys=new Uint32Array(Float32Array.from(values).buffer);
  let places=new Uint32Array(n), next=new Uint32Array(n);
  for (let i=0;i<n;i++) {
    places[i]=i;
    keys[i]=keys[i]>>>31 ? ~keys[i] : keys[i]|2**31;
  }
  for (const shift of [0,11,22]) {
    const starts=new Uint32Array(2049);
    for (let i=0;i<n;i++) starts[(keys[i]>>>shift&2047)+1]++;
    for (let k=1;k<2049;k++) starts[k]+=starts[k-1];
    for (let i=0;i<n;i++) next[starts[keys[places[i]]>>>shift&2047]++]=places[i];
    [places,next]=[next,places];
  }
  return places;
}
// along: -1 puts the cells of a strip in the order from large to small z.
function* meshInCells(T,geometry,nx,nz,along=1) {
  const index=geometry.index.array, p=geometry.attributes.position.array, v=new T.Vector3(), sorted=new index.constructor(index.length);
  const x=new Float32Array(index.length/3), z=new Float32Array(index.length/3);
  for (let i=0;i<x.length;i++) {
    const a=3*index[3*i], b=3*index[3*i+1], c=3*index[3*i+2];
    x[i]=p[a]+p[b]+p[c];
    z[i]=along*(p[a+2]+p[b+2]+p[c+2]);
  }
  yield;
  const order=yield* inCells(T,geometry,x,z,nx,nz,(i,box)=>{ for (let k=0;k<3;k++) box.expandByPoint(v.fromArray(p,3*index[3*i+k])); });
  for (let to=0;to<order.length;to++) for (let k=0;k<3;k++) sorted[3*to+k]=index[3*order[to]+k];
  for (const cell of geometry.cells) { cell.start*=3; cell.count*=3; }
  geometry.setIndex(new T.BufferAttribute(sorted,1));
}
// geometry.computeVertexNormals() in slices.
function* vertexNormals(T,geometry) {
  const p=geometry.attributes.position.array, index=geometry.index.array, normal=new Float32Array(p.length);
  for (let i=0;i<index.length;i+=3) {
    if (i%90000===0) yield;
    const a=3*index[i], b=3*index[i+1], c=3*index[i+2];
    const ux=p[c]-p[b], uy=p[c+1]-p[b+1], uz=p[c+2]-p[b+2], vx=p[a]-p[b], vy=p[a+1]-p[b+1], vz=p[a+2]-p[b+2];
    const x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx;
    for (const j of [a,b,c]) { normal[j]+=x; normal[j+1]+=y; normal[j+2]+=z; }
  }
  yield;
  for (let j=0;j<normal.length;j+=3) {
    const length=Math.sqrt(normal[j]**2+normal[j+1]**2+normal[j+2]**2) || 1;
    for (let k=0;k<3;k++) normal[j+k]/=length;
  }
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3));
}

function twig(T) {
  // Four sprig silhouettes in one mipmapped texture. Keep the tips inside
  // their quadrants so filtering never picks up a clipped edge up close.
  const n=256, size=2*n, data=new Uint8Array(4*size*size), random=seeded(7);
  let origin;
  for (let j=0;j<data.length;j+=4) { data[j]=150; data[j+1]=110; }
  // The two sides of each leaf catch different light along a bright central rib.
  function leaf(x,y,turn,long,wide,light,tip,petal=0) {
    const c=Math.cos(turn), s=Math.sin(turn), rx=Math.abs(c)*long+Math.abs(s)*wide+1, ry=Math.abs(s)*long+Math.abs(c)*wide+1;
    const first=Math.max(0,Math.floor(x-rx)), last=Math.min(n-1,x+rx);
    for (let py=Math.max(0,Math.floor(y-ry));py<=y+ry && py<n;py++) for (let px=first;px<=last;px++) {
      const a=px-x, b=py-y, along=(a*c+b*s)/long, across=b*c-a*s;
      const e=wide*(1-along*along)-Math.abs(across)+.5;
      if (e<=0) continue;
      const at=origin+4*(py*size+px), over=Math.min(1,e), rib=Math.abs(across)<.5 ? 32 : across>0 ? 13 : -14;
      data[at]+=(Math.min(255,light+rib)-data[at])*over;
      data[at+1]+=(255*tip-data[at+1])*over;
      data[at+2]+=(petal-data[at+2])*over;
      data[at+3]=Math.max(data[at+3],255*over);
    }
  }
  // Broad evergreen leaves, fine rosemary needles, flowering rockrose
  // and open silver scrub. Shorter inner shoots leave gaps at the rim.
  for(let patch=0;patch<4;patch++) {
    origin=4*n*((patch%2)+size*Math.floor(patch/2));
    const shoots=[68,104,73,89][patch], breadth=[.39,.18,.33,.23][patch];
    for(let k=0;k<shoots;k++){
      let turn=2.39996*k+.2*random(), x=n/2, y=n/2;
      // Vary the length of adjacent branches together to leave an uneven silhouette.
      const stride=8.1+1.2*random(), steps=9+Math.floor(1.35+.9*Math.sin(3*turn+patch)+.75*random());
      for(let j=1;j<=steps;j++) {
        turn+=.42*(random()-.5);
        x+=stride*Math.cos(turn); y+=stride*Math.sin(turn);
        leaf(x,y,turn,stride,.89,96,j/15);
        for(const side of [-1,1]) {
          const angle=turn+side*(.38+.8*random()), length=6+4*random();
          leaf(x+length*.84*Math.cos(angle),y+length*.84*Math.sin(angle),angle,length,
               length*breadth*(.74+.52*random()),104+107*random()+2*j,j/steps);
        }
      }
      if(patch===2 && random()<.12) {
        for(let j=0;j<5;j++) {
          const angle=turn+j*2*Math.PI/5;
          leaf(x+3*Math.cos(angle),y+3*Math.sin(angle),angle,3.4,2.5,226,1,255);
        }
        leaf(x,y,turn,1.9,1.7,192,1,135);
      }
    }
  }
  return patterned(T,data,size,2,T.ClampToEdgeWrapping);
}

// Two grasses with pale seed heads and two mats of fleshy, red-tipped
// succulent leaves like the low cover beside the Arrifana cliff paths.
function meadow(T) {
  const n=128, size=2*n, data=new Uint8Array(size*size*4), random=seeded(173);
  for(let patch=0;patch<4;patch++) {
    const mat=patch>=2, origin=n*((patch%2)+size*Math.floor(patch/2));
    for(let i=0;i<(mat ? 23 : 12);i++) {
      const root=23+82*random(), height=mat ? 56+46*random() : 39+72*random();
      const bend=15*(random()-.5);
      for(let j=0;j<(mat ? 13 : 19);j++) {
        const lean=bend+(random()-.5)*32, length=height*(.32+.68*random()), light=110+145*random();
        const red=mat && random()<(patch===2 ? .12 : .36);
        for(let y=0;y<length;y++) {
          const t=y/length, x=root+lean*t*(mat ? 1 : .4+.6*t)+5*t, seed=!mat && j<3 && t>.82;
          const width=mat ? .55+2.35*Math.sqrt(1-t*t) : seed ? 1.7 : .3+1.25*(1-t);
          for(let q=Math.max(2,Math.floor(x-width));q<n-2 && q<x+width+1;q++) {
            const k=4*(origin+y*size+q), alpha=255*Math.min(1,width+.5-Math.abs(x-q));
            if(alpha<=0 || (!mat && alpha<=data[k+3])) continue;
            data[k]=mat ? light*(q<x ? .72 : 1) : light;
            data[k+1]=seed ? 255 : 0;
            data[k+2]=red ? 255*Math.max(0,(t-.68)/.32) : 0;
            data[k+3]=Math.max(alpha,data[k+3]);
          }
        }
      }
    }
  }
  return patterned(T,data,size,2,T.ClampToEdgeWrapping);
}

// Share the sorted, road-free planting sites. Each root carries a tussock,
// a low companion plant and a stone. Companions fade first.
function groundCover(T,sites,uniforms) {
  const g=new T.InstancedBufferGeometry();
  g.maxDistance=82;
  g.cells=sites.cells;
  g.instanceCount=sites.instanceCount;
  for(const key of ['bush','grade']) g.setAttribute(key,sites.attributes[key]);
  g.setAttribute('position',new T.Float32BufferAttribute([
    -1,0,0, 1,0,0, 1,1,0, -1,1,0, 0,0,-1, 0,0,1, 0,1,1, 0,1,-1,
    -.9,0,-.6, .8,0,-.8, 1,0,.42, -.5,0,.78, -.46,.63,-.12, .39,.76,-.33, .18,.87,.44,
    -.8,0,-.6, .8,0,.6, .8,1,.6, -.8,1,-.6, .6,0,-.8, -.6,0,.8, -.6,1,.8, .6,1,-.8],3));
  g.setAttribute('uv',new T.Float32BufferAttribute([
    0,0, 1,0, 1,1, 0,1, 0,0, 1,0, 1,1, 0,1, -1,0, -1,0, -1,0, -1,0, -1,.63, -1,.76, -1,.87,
    3,0, 2,0, 2,1, 3,1, 3,0, 2,0, 2,1, 3,1],2));
  g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7,8,12,9,9,12,13,9,13,10,10,13,14,10,14,11,11,14,12,11,12,8,12,14,13,15,16,17,15,17,18,19,20,21,19,21,22]);
  const mesh=new T.Mesh(g,new T.ShaderMaterial({side:T.DoubleSide,alphaToCoverage:true,
    uniforms:{...uniforms,blades:{value:groundCover.blades??=meadow(T)}},vertexShader:`
      attribute vec4 bush;
      attribute vec2 grade;
      uniform sampler2D ortho,roadMask,sandMap;
      uniform float hasYards;
      uniform vec4 bedFrame;
      uniform float mapped,tide;
      varying vec2 mark,tile;
      varying vec3 point,tint;
      varying float fade;
      void main(){
        // Use separate UV intervals for the stone, main tuft and its companion.
        bool extra=uv.x>1.;
        tile=vec2(0.);
        mark=extra ? uv-vec2(2.,0.) : uv;
        point=vec3(0.); tint=vec3(0.);
        gl_Position=vec4(2.,2.,2.,1.);
        vec4 eye=viewMatrix*modelMatrix*vec4(bush.xyz,1.);
        bool stone=uv.x<0.;
        fade=mapped*(1.-smoothstep(26.,stone ? 49. : extra ? 72. : ${g.maxDistance}.,length(eye.xyz)));
        if(fade<=0.) return;
        // Put the grasses at the sunlit edge of each crown. Test the new
        // position against the yard mask as well as the original root.
        float seed=extra ? fract(31.13*bush.w) : bush.w;
        float turn=bush.w*76.+(extra ? 1.45+2.4*seed : 0.), c=cos(turn), s=sin(turn), shape=fract(seed*37.1);
        vec2 offset=stone ? vec2(0.) : vec2(c,s)*(.62+1.03*bush.w*bush.w+(extra ? .46 : 0.))*(1.-smoothstep(.12,.52,length(grade)));
        if(hasYards>.5){
          vec3 lot=textureLod(roadMask,clamp(.5+bush.xz/1600.,0.,1.),0.).rgb;
          if(!stone) lot=max(lot,textureLod(roadMask,clamp(.5+(bush.xz+offset)/1600.,0.,1.),0.).rgb);
          if(max(lot.r,lot.b)>.25) return;
        }
        vec2 place=.5+mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(bush.xz+offset+vec2(0.,29.))/1600.;
        if(textureLod(sandMap,vec2(place.x,1.-place.y),0.).r>.45) return;
        vec3 cover=textureLod(ortho,place,1.).rgb;
        float dry=smoothstep(.24,.56,dot(cover,vec3(.3,.59,.11)));
        if(!stone && dry>.56+.39*fract(seed*53.)) return;
        if(extra && length(grade)>.41) return;
        vec3 p=position;
        if(stone){
          p.x+=p.y*.37*(fract(bush.w*41.)-.5);
          p*=vec3(.19,.09+.046*fract(bush.w*32.),.105+.075*fract(bush.w*26.))*(.32+.91*shape);
          p.x+=.21;
          tint=mix(vec3(.28,.25,.23),vec3(.64,.56,.44),fract(bush.w*17.7));
        }else{
          bool mat=extra || fract(bush.w*13.7)<.26;
          tile=vec2(step(.5,fract(seed*11.7)),mat ? 1. : 0.);
          p.xz*=mat ? .69+.53*shape : .43+.46*shape;
          p.y*=(mat ? .23 : .28)+(mat ? .20 : .41)*fract(seed*18.3);
          p.x+=p.y*.28*(shape-.5);
          tint=mat ? mix(vec3(.135,.234,.09),vec3(.37,.42,.17),.48*dry+.52*shape)
                   : mix(vec3(.235,.27,.112),vec3(.54,.446,.255),.48*dry+.52*shape);
        }
        p.xz=mat2(c,s,-s,c)*p.xz+offset;
        p.y+=dot(grade,p.xz)-(stone ? .028 : .054);
        point=(modelMatrix*vec4(bush.xyz+p,1.)).xyz-vec3(0.,tide,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,fragmentShader:atmosphere+light+landLight+`
      uniform sampler2D blades;
      varying vec2 mark,tile;
      varying vec3 point,tint;
      varying float fade;
      void main(){
        vec4 blade=texture2D(blades,.5*(tile+mark));
        bool stone=mark.x<-.5;
        float alpha=fade*(stone ? 1. : smoothstep(.16,.52,blade.a));
        vec3 facet=cross(dFdx(point),dFdy(point));
        if(alpha<.1) discard;
        vec3 n=stone ? normalize(facet)*sign(facet.y) : vec3(0.,1.,0.);
        float direct=directSun*max(0.,dot(n,sunDir))*visibilityAt(point,n);
        vec3 colour=stone ? tint : mix(tint*(.68+.64*blade.r),vec3(.77,.64,.38),blade.g);
        if(!stone) colour=mix(colour,vec3(.48,.155,.086),blade.b);
        colour*=.47+.78*smoothstep(0.,.72,mark.y);
        colour*=daylight((vec3(.49,.53,.59)+.24*n.y)*sceneTint[6],vec3(.80,.72,.50),direct,n.y,.12,dot(n,sunDir));
        gl_FragColor=vec4(air(colour,point,1.),alpha);
      }`}));
  mesh.name='ground cover';
  mesh.layers.set(1);
  mesh.frustumCulled=false;
  return mesh;
}

function* plantSites(T,at,gradient,n,bound) {
  const geometry=new T.InstancedBufferGeometry(), v=new T.Vector3(), laid=new Float32Array(4*n);
  const along=axis=>Float32Array.from({length:n},(_,i)=>at[4*i+axis]);
  const order=yield* inCells(T,geometry,along(0),along(2),8,8,(i,box)=>{ for (const s of [-bound,bound]) box.expandByPoint(v.set(at[4*i]+s,at[4*i+1]+s,at[4*i+2]+s)); });
  const slopes=new Float32Array(2*n);
  for (let to=0;to<n;to++) {
    const from=order[to];
    for (let k=0;k<4;k++) laid[4*to+k]=at[4*from+k];
    slopes[2*to]=gradient[2*from];
    slopes[2*to+1]=gradient[2*from+1];
  }
  geometry.setAttribute('bush',new T.InstancedBufferAttribute(laid,4));
  geometry.setAttribute('grade',new T.InstancedBufferAttribute(slopes,2));
  geometry.instanceCount=n;
  return geometry;
}

// Bushes as instanced cards. The vertex shader reads the aerial photo and drops those where nothing grows.
function* scrub(T,coast,fine,pixelHeight) {
  // Trade overlapping cards for more roots at the same triangle budget.
  const cards=fine ? 8 : 5, most=Math.floor((fine ? 896000 : 104000)/cards);
  const {soil:height,rooftop,paved}=coast.geometry.userData, reach=fine ? 560 : 380, at=new Float32Array(4*most);
  const random=seeded(41), spread=seeded(53), gradient=new Float32Array(2*most);
  let n=0;
  function plant(x,z,own) {
    const y=height(x,z);
    if (!(y>3.4)) return false;
    const dx=height(x+1.6,z)-y;
    if(dx*dx>=1.96) return false;
    const dz=height(x,z+1.6)-y;
    if (!(dx*dx+dz*dz<1.96) || rooftop?.(x,z)>-Infinity || paved?.(x,z)) return false;
    // A ledge can look flat in both forward samples yet drop off directly
    // behind the root. Check the opposite side before placing the crown.
    if(Math.abs(height(x-1.1,z-1.1)-y)>1.36) return false;
    gradient[2*n]=dx/1.6;
    gradient[2*n+1]=dz/1.6;
    at.set([x,y,z,own],4*n++);
    return true;
  }
  for (let tries=0;n<most && tries<(fine ? 256000 : 52000);tries++) {
    if (tries%640===0) yield;
    const r=reach*random()**.62, turn=2*Math.PI*random(), x=r*Math.cos(turn), z=r*Math.sin(turn)-29, own=random();
    // Smaller plants gather around mature shrubs, each tested on its own patch of ground.
    if (plant(x,z,own) && own>.54 && n<most) {
      const bearing=2*Math.PI*spread(), shoots=own>.79 ? 3 : 1;
      for(let j=0;j<shoots && n<most;j++) {
        const gap=1.15+2.1*spread(), a=bearing+j*2.4+spread()*.6;
        plant(x+gap*Math.cos(a),z+gap*Math.sin(a),.24+.58*spread());
      }
    }
  }
  // A single footprint map grounds the crowns without a second draw of all
  // their alpha-tested leaves. The material masks it by the same aerial cover.
  const dim=fine ? 1536 : 768, shade=new Uint8Array(dim*dim), scale=dim/1152;
  for(let i=0;i<n;i++) {
    if(i%4000===0) yield;
    const x=dim*.5+at[4*i]*scale, z=dim*.5+(at[4*i+2]+29)*scale;
    const radius=scale*(1.42+1.19*at[4*i+3]**2);
    for(let row=Math.ceil(z-radius);row<z+radius;row++) for(let col=Math.ceil(x-radius);col<x+radius;col++) {
      const intensity=1-((row-z)**2+(col-x)**2)/(radius*radius);
      const j=row*dim+col;
      if(intensity>0) shade[j]=Math.max(shade[j],255*intensity*intensity);
    }
  }
  const roots=smoothMap(T,shade,dim,dim,T.RedFormat);
  coast.material.uniforms.roots={value:roots};
  coast.material.addEventListener('dispose',()=>roots.dispose());
  const corners=[], marks=[], faces=[], c=new T.Vector3(), u=new T.Vector3(), w=new T.Vector3();
  for (let k=0;k<cards;k++) {
    const y=1-1.25*(k+.5)/cards, a=2.39996*k, r=Math.sqrt(Math.max(0,1-y*y));
    c.set(r*Math.cos(a),y,r*Math.sin(a));
    u.set(random()-.5,random()-.5,random()-.5).cross(c).normalize();
    w.crossVectors(c,u).addScaledVector(c,.9*(random()-.5)).normalize();
    for (const [p,q] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      corners.push(...[0,1,2].map(d=>.56*c.getComponent(d)+.65*(p*u.getComponent(d)+q*w.getComponent(d))));
      marks.push(.5+.5*p,.5+.5*q);
    }
    faces.push(4*k,4*k+1,4*k+2,4*k,4*k+2,4*k+3);
  }
  const geometry=yield* plantSites(T,at,gradient,n,6);
  geometry.setAttribute('position',new T.Float32BufferAttribute(corners,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(marks,2));
  geometry.setIndex(faces);
  const local=coast.material.uniforms;
  const coverUniforms={...local,roadMask:local.roadMask??local.ortho,hasYards:{value:local.roadMask ? 1 : 0}};
  const bushes=new T.Mesh(geometry,new T.ShaderMaterial({uniforms:{...coverUniforms,pixelHeight,sprig:{value:scrub.twig??=twig(T)}},side:T.DoubleSide,alphaToCoverage:true,vertexShader:`
      attribute vec4 bush;
      attribute vec2 grade;
      uniform sampler2D ortho,roadMask,sandMap;
      uniform float hasYards;
      uniform vec4 bedFrame;
      uniform float mapped, tide, pixelHeight;
      varying vec3 point, axis, tint, within;
      varying vec2 mark, clear;
      varying float high;
      void main(){
        vec2 place=.5+mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(bush.xz+vec2(0.,29.))/1600.;
        vec3 seen=textureLod(ortho,place,1.).rgb, around=textureLod(ortho,place,5.).rgb;
        float light=dot(seen,vec3(.3,.59,.11)), wide=dot(around,vec3(.3,.59,.11));
        // Keep plants through blue shadows, let bright paths and exposed rock interrupt the cover.
        float grows=mapped*(1.-smoothstep(.42,.57,light))*(1.-smoothstep(.065,.17,light-wide));
        grows*=mix(.65,1.,smoothstep(-.055,.025,seen.g-seen.b));
        if(bush.y<7.) grows*=1.-smoothstep(.15,.55,textureLod(sandMap,vec2(place.x,1.-place.y),0.).r);
        vec4 eye=viewMatrix*modelMatrix*vec4(bush.xyz,1.);
        float size=(.53+1.06*bush.w*bush.w)*(1.+.34*(1.-smoothstep(.14,.37,light)))*smoothstep(.10,.65,grows)*(1.-smoothstep(560.,720.,-eye.z));
        gl_Position=vec4(2.,2.,2.,1.);
        point=vec3(0.); axis=vec3(0.,1.,0.); tint=vec3(0.); mark=vec2(0.); within=vec3(0.); high=0.;
        // By its size in pixels: x how much is drawn, y how much its leaves stand out. Crumbs would flicker.
        float pixels=.5*size*pixelHeight*projectionMatrix[1][1]/max(.1,-eye.z);
        clear=smoothstep(vec2(.85,2.),vec2(2.,7.),vec2(pixels));
        if(size<.08 || clear.x<=0.) return;
        if(hasYards>.5){
          vec3 lot=textureLod(roadMask,clamp(.5+bush.xz/1600.,0.,1.),0.).rgb;
          if(max(lot.r,lot.b)>.25) return;
        }
        float turn=bush.w*47., c=cos(turn), s=sin(turn);
        float species=floor(4.*fract(bush.w*21.27));
        // Tall, narrow shoots among spreading crowns. Keep a common lean
        // within each plant while the broad exposure follows local terrain.
        float upright=step(.5,species)*(1.-step(1.5,species))*(.55+.45*fract(bush.w*29.7));
        float silver=step(2.5,species);
        vec3 lump=position*(1.+.20*sin(position.yzx*2.7+bush.w*31.)+.14*sin(position.zxy*3.9-bush.w*57.));
        lump.x+=.29*max(lump.y,0.)*(1.-.5*upright);
        lump.xz=mat2(c,s,-s,c)*lump.xz;
        // Low spreading mats on exposed slopes, taller green scrub in sheltered patches.
        float kind=clamp(.56*fract(bush.w*23.1)+.44*smoothstep(.18,.42,wide)+.24*length(grade),0.,1.);
        vec3 wide_=vec3(1.18+.5*kind+.24*fract(bush.w*13.7),1.34-.82*kind+.24*fract(bush.w*7.3),1.14+.36*kind);
        wide_*=vec3(1.-.34*upright,1.+.54*upright-.17*silver,1.-.25*upright);
        // Young crowns spread into the gaps below mature scrub before
        // growing tall. Leave the mature silhouette and number of cards intact.
        float matting=1.-smoothstep(.35,.92,bush.w);
        wide_.xz*=1.+matting*(.22+.16*kind);
        wide_.y*=1.-.16*matting;
        vec3 shoot=lump*wide_;
        shoot.y+=.09*wide_.y+.77*dot(grade,shoot.xz);
        point=(modelMatrix*vec4(bush.xyz+size*shoot,1.)).xyz-vec3(0.,tide,0.);
        axis=normalize(lump/wide_-.45*vec3(grade.x,0.,grade.y));
        high=clamp(.28+.78*lump.y,0.,1.);
        within=position;
        mark=.5*(uv+vec2(mod(species,2.),floor(species*.5)));
        vec3 green=mix(vec3(.195,.245,.126),vec3(.286,.306,.186),smoothstep(.23,.63,kind));
        green=mix(green,vec3(.36,.31,.176),smoothstep(.76,1.,kind));
        green=mix(green,vec3(.253,.32,.245),.63*silver);
        green=mix(green,vec3(.198,.282,.119),.37*matting);
        green*=mix(vec3(1.),vec3(.74,.88,.82),upright);
        tint=green*(.88+.28*fract(bush.w*71.3));
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,fragmentShader:uplandAir+light+landLight+`
      uniform sampler2D sprig;
      varying vec3 point, axis, tint, within;
      varying vec2 mark, clear;
      varying float high;
      void main(){
        vec4 twigs=texture2D(sprig,mark);
        float alpha=clear.x*clamp((twigs.a-.38)/max(.02,fwidth(twigs.a))+.5,0.,1.);
        if(alpha<.1) discard;
        vec3 n=normalize(normalize(axis)+.55*vec3(twigs.r-.72,.35,.72-twigs.r));
        float open=visibilityAt(point,normalize(axis)), direct=directSun*max(0.,.10+.90*dot(n,sunDir))*open;
        // Dense basal leaves receive little sky. Keep this gradient past individual leaf resolution.
        vec3 colour=tint*mix(.32,1.09,mix(.55,high,.7+.3*clear.y))*mix(1.07,1.56,mix(.7,smoothstep(.50,.95,length(within)),clear.y))*(.62+.60*twigs.r)*mix(.72,1.,twigs.g);
        vec3 bloom=mix(vec3(.94,.62,.16),vec3(.97,.94,.84),smoothstep(.55,.88,twigs.b));
        colour=mix(colour,bloom,clear.y*smoothstep(.30,.52,twigs.b));
        colour*=daylight((vec3(.49,.53,.59)+.24*n.y)*sceneTint[6]*mix(1.,.70+.14*n.y,sceneTint[8].x),vec3(.80,.72,.50),direct,n.y,.12,dot(n,sunDir));
        gl_FragColor=vec4(hillAir(colour,point,1.),alpha);
      }`}));
  bushes.frustumCulled=false;
  // Only the main camera draws layer 1, so the bushes are missing from the mirror of the water.
  bushes.layers.set(1);
  bushes.add(yield* groves(T,coast,fine,coverUniforms,pixelHeight));
  bushes.add(groundCover(T,geometry,coverUniforms));
  return bushes;
}

// Several overlapping crowns per stand. Leave gaps down to ground level
// and bake the shadow between branches so it survives mip filtering.
function canopy(T) {
  const n=128, size=4*n, data=new Uint8Array(4*size*size), random=seeded(439);
  for(let patch=0;patch<16;patch++) {
    const origin=(patch%4+size*Math.floor(patch/4))*n;
    for(let k=0;k<6;k++) {
      const cx=k===0 ? .48 : .14+.72*random(), h=k===0 ? .37 : .09+.29*random();
      const radius=.065+.09*random(), tone=.5+.45*random();
      for(let j=0;j<95;j++) {
        const a=6.283*random(), r=Math.sqrt(random());
        const x=n*(cx+radius*r*Math.cos(a)), y=n*(.37+h*(.34+.63*r*Math.sin(a)));
        const w=1+4*random(), tall=w*(.75+random());
        for(let v=Math.ceil(y-tall);v<=y+tall;v++) for(let u=Math.ceil(x-w);u<=x+w;u++) {
          if(u<2 || u>=n-2 || v<2 || v>=n-2 || ((u-x)/w)**2+((v-y)/tall)**2>1) continue;
          const i=4*(origin+v*size+u);
          data[i]=255*tone*(.54+.36*(v-y)/tall+.10*random());
          data[i+3]=255;
        }
      }
    }
  }
  return patterned(T,data,size,2,T.ClampToEdgeWrapping);
}

// Beyond individual leaf resolution each card represents a stand of scrub.
// Sample the full surveyed hills, including the band behind the near bushes.
function* groveSites({soil,rooftop,paved},fine) {
  const random=seeded(197);
  const tries=fine ? 84000 : 42000, at=new Float32Array(4*tries), grade=new Float32Array(2*tries);
  let n=0;
  for(let i=0;i<tries;i++) {
    if(i%1200===0) yield;
    const x=1520*(random()-.5), z=1520*(random()-.5)-29, y=soil(x,z);
    if(!(y>5) || rooftop?.(x,z)>-Infinity || paved?.(x,z)) continue;
    const dx=(soil(x+3,z)-soil(x-3,z))/6, dz=(soil(x,z+3)-soil(x,z-3))/6;
    if(!(dx*dx+dz*dz<.47)) continue;
    grade[2*n]=dx;
    grade[2*n+1]=dz;
    at.set([x,y,z,random()],4*n++);
  }
  return {at,grade,n};
}
function* groves(T,coast,fine,uniforms,pixelHeight) {
  const {at,grade,n}=yield* groveSites(coast.geometry.userData,fine);
  const g=yield* plantSites(T,at,grade,n,12);
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  const mesh=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{...uniforms,pixelHeight,crowns:{value:groves.canopy??=canopy(T)}},side:T.DoubleSide,alphaToCoverage:true,
    vertexShader:`
      attribute vec4 bush;
      attribute vec2 grade;
      uniform sampler2D ortho,roadMask,sandMap;
      uniform vec4 bedFrame;
      uniform float mapped,hasYards,tide,pixelHeight;
      varying vec3 point,tint,slope;
      varying vec2 mark,lotUV;
      varying float fade;
      void main(){
        gl_Position=vec4(2.,2.,2.,1.);
        point=vec3(0.); slope=vec3(0.,1.,0.); tint=vec3(0.); mark=vec2(0.); lotUV=vec2(0.); fade=0.;
        vec3 root=(modelMatrix*vec4(bush.xyz,1.)).xyz-vec3(0.,tide,0.);
        float dist=length(root-cameraPosition);
        if(dist<180. || dist>2400. || mapped<.5) return;
        vec2 place=.5+mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(bush.xz+vec2(0.,29.))/1600.;
        if(max(abs(place.x-.5),abs(place.y-.5))>.49) return;
        vec3 seen=textureLod(ortho,place,2.).rgb;
        float lightness=dot(seen,vec3(.3,.59,.11));
        float grows=1.-smoothstep(.35,.55,lightness);
        if(grows<.1 || (bush.y<7. && textureLod(sandMap,vec2(place.x,1.-place.y),0.).r>.4)) return;
        if(hasYards>.5){
          vec3 lot=textureLod(roadMask,.5+bush.xz/1600.,0.).rgb;
          if(max(lot.r,lot.b)>.15) return;
        }
        float tall=pow(bush.w,5.)*(1.-smoothstep(.20,.42,lightness));
        float height=(1.4+1.7*bush.w+2.6*tall)*grows;
        float pixels=height*pixelHeight*projectionMatrix[1][1]/(2.*dist);
        fade=smoothstep(180.,480.,dist)*(1.-smoothstep(1550.,2400.,dist))*smoothstep(.65,2.,pixels);
        if(fade<.04) return;
        slope=normalize(vec3(-grade.x,1.,-grade.y));
        float width=2.35+2.95*fract(39.*bush.w);
        vec2 offset=vec2(viewMatrix[0][0],viewMatrix[2][0])*width*position.x;
        lotUV=.5+(bush.xz+offset)/1600.;
        point=root+vec3(offset.x,height*(position.y+.31)+dot(grade,offset),offset.y);
        float species=floor(16.*fract(13.*bush.w));
        mark=.25*(.5+.5*position.xy+vec2(mod(species,4.),floor(.25*species)));
        tint=mix(vec3(.10,.13,.075),vec3(.24,.23,.145),smoothstep(.17,.46,lightness))*(.83+.35*fract(bush.w*71.3));
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,fragmentShader:uplandAir+light+landLight+`
      uniform sampler2D crowns,roadMask;
      uniform float hasYards;
      varying vec3 point,tint,slope;
      varying vec2 mark,lotUV;
      varying float fade;
      void main(){
        vec4 leaves=texture2D(crowns,mark);
        float alpha=fade*smoothstep(.17,.88,leaves.a);
        // A stand can straddle a path even when the root is clear.
        if(hasYards>.5){
          vec3 lot=textureLod(roadMask,lotUV,0.).rgb;
          alpha*=1.-smoothstep(.08,.32,max(lot.r,lot.b));
        }
        if(alpha<.08) discard;
        vec3 n=slope;
        float sun=max(0.,dot(n,sunDir))*visibilityAt(point,n);
        vec3 colour=tint*(.68+.93*leaves.r);
        colour*=daylight(vec3(.65,.69,.75)*sceneTint[6],vec3(.80,.72,.50),directSun*sun,n.y,.12,dot(n,sunDir));
        gl_FragColor=vec4(hillAir(colour,point,1.),alpha);
      }`
  }));
  mesh.name='distant scrub';
  mesh.layers.set(1);
  mesh.frustumCulled=false;
  return mesh;
}

// The colours of an aerial photo, and how much its own sun lit ground with normal n.
const photoShader=`
  uniform vec4 photoSun;
  vec3 photoTone(vec3 rgb){ return clamp((rgb-.12)*vec3(1.13,1.12,1.06),0.,1.); }
  vec3 photoLight(vec3 n){
    vec3 sky=photoSun.w*vec3(.754,1.048,1.414);
    return photoSun.w>0. ? clamp((sky+max(0.,dot(n,photoSun.xyz)))/(sky+photoSun.y),.62,1.6) : vec3(1.);
  }`;
// Aerial photo of a town, 512 m wide, north up. townFrame: centre east and north, z is 1 once loaded.
const villageMap=`
  uniform sampler2D town;
  uniform vec3 townFrame;
  vec4 street(vec2 en) {
    vec2 d=abs(en-townFrame.xy);
    float weight=townFrame.z*(1.-smoothstep(222.,255.,max(d.x,d.y)));
    if (weight<=0.) return vec4(0.);
    vec3 col=texture2D(town,.5+(en-townFrame.xy)/512.).rgb;
    return vec4(photoTone(col),weight);
  }`;

function townRoads(spot,{villages,access}=survey) {
  const area=Object.values(villages).find(v=>v.offsets[spot.id]);
  if (!area) return null;
  const [ox,oy]=area.offsets[spot.id], a=spot.facing*Math.PI/180, c=Math.cos(a), s=Math.sin(a), ways=[];
  for (const [size,...v] of area.ways) {
    if (size>-4.5) continue;
    const points=[];
    for (let j=0;j<v.length;j+=2) { const e=(v[j]-ox)*.1, n=(v[j+1]-oy)*.1; points.push({x:c*e-s*n,z:-29-s*e-c*n}); }
    if (points.some(p=>Math.hypot(p.x,p.z)<750)) ways.push({points,width:-size});
  }
  for (const lane of access?.[spot.id]?.lanes ?? []) ways.push({points:lane.map(([x,q])=>({x,z:-29-q})),width:4.4});
  const {walk=[],drive=[],stalls=[],lot=0}=access?.[spot.id] ?? {}, open=stalls.slice(0,lot).map(([x,q])=>({x,z:-29-q,room:9}));
  for (const way of [walk,drive].filter(w=>w.length>1).map(w=>trackWay(w.map(([x,q])=>({x,z:-29-q})),3))) for (let m=0;m<=way.length;m+=1.5) open.push({...way.point(m),room:2.4});
  // Roadside parking was observed on the Arrifana descent. Both views
  // share that survey, while equally steep roads elsewhere may be empty.
  return {ways,open,parkOnDescent:area===villages.arrifana,town:area.ways.filter(w=>w[0]>0).length>80};
}
function streetBox(point,ix) {
  return (x,z,y,w,d,top,rgb)=>{
    let k;
    for(const h of [y,top]) for(const [a,c] of [[-1,-1],[-1,1],[1,1],[1,-1]]) {
      const index=point(x+a*w*.5,h,z+c*d*.5,rgb);
      k??=index;
    }
    for(let i=0;i<4;i++) {
      const a=k+i,c=k+(i+1)%4;
      ix.push(a,c,c+4,a,c+4,a+4);
    }
    ix.push(k+4,k+5,k+6,k+4,k+6,k+7,k,k+2,k+1,k,k+3,k+2);
  };
}

// A mapped eatery can be inside the building, with no entrance bearing.
// Match a single clear wall within 12 m. Prefer an entrance on a gentler grade.
function matchFronts(places,walls,ground) {
  const shops=[], furniture=[];
  for(const [kind,x,z] of places) {
    if(!['restaurant','cafe','bar','ice_cream','fast_food'].includes(kind)) {
      furniture.push([kind,x,z]);
      continue;
    }
    let best, score=Infinity;
    for(const b of walls) {
      if(b.shop) continue;
      const {prev,p,side}=b;
      if(x<Math.min(prev.x,p.x)-12 || x>Math.max(prev.x,p.x)+12 ||
         z<Math.min(prev.y,p.y)-12 || z>Math.max(prev.y,p.y)+12) continue;
      const length=prev.distanceTo(p), width=Math.min(7,length-.6);
      if(width<3 || Math.abs(b.grade)*b.span*width/length>.52) continue;
      const dx=(p.x-prev.x)/length,dz=(p.y-prev.y)/length;
      const u=Math.max(.5*width+.25,Math.min(length-.5*width-.25,(x-prev.x)*dx+(z-prev.y)*dz));
      const a=prev.x+dx*u,c=prev.y+dz*u;
      const distance=Math.hypot(a-x,c-z);
      const cost=distance+Math.abs(b.grade)+(b.entry<0 ? 2 : 0);
      if(distance>12 || cost>=score) continue;
      const y=ground(a+.16*side*dz,c-.16*side*dx);
      if(!(y>1.6 && b.roof-y>2.88)) continue;
      best={b,kind,x:a,z:c,y,width,u,dx,dz};
      score=cost;
    }
    if(best) {
      best.b.shop={u:best.u,width:best.width};
      shops.push(best);
    }
  }
  return {shops,furniture,pads:[]};
}

// Use the same building batch, surface heights and occupancy grid as the yards.
function furnishStreet({shops,furniture,pads},ground,built,occupied,cell,ix,add,roads) {
  function frame(owner,x,y,z,dx,dz,side) {
    const point=(u,h,v,rgb)=>add(owner,x+u*dx+side*v*dz,y+h,z+u*dz-side*v*dx,rgb,h,dx,dz);
    return [streetBox(point,ix),point];
  }
  for(const {b,kind,x,y,z,dx,dz,width} of shops) {
    const {side,house}=b;
    const cells=[];
    let depth=.25,low=y,high=y,used=0;
    for(const v of [.55,1.25,1.8,2.5,3.3]) {
      let clear=true;
      for(let u=-width/2;u<=width/2+.01;u+=width/10) {
        const a=x+u*dx+side*v*dz,c=z+u*dz-side*v*dx;
        const h=ground(a,c), key=cell(a,c);
        if(!Number.isFinite(h) || Math.abs(h-y)>(v>1.25 ? .14 : .36) || built(a,c)>h+2.35 || occupied.has(key)) clear=false;
        cells.push(key);
        low=Math.min(low,h);
        high=Math.max(high,h);
      }
      if(!clear) break;
      if(v===1.25 || (v===3.3 && high-low<.24 && b.roof-high>2.88)) {
        depth=v;
        used=cells.length;
      }
    }
    const base=depth>2.5 ? high+.025 : y;
    const [box,point]=frame(house,x,base,z,dx,dz,side);
    if(depth>2.5) box(0,depth/2,low-base-.09,width,depth,0,[.69,.63,.55]);
    box(0,.085,-.32,width,.17,.02,[.49,.45,.38]);
    cafeFront(kind,width,depth,house,box,point,ix);
    for(let i=0;i<used;i++) occupied.add(cells[i]);
  }
  const sizes={bench:[1.85,.62],shelter:[3,1.8],bicycle_parking:[2.2,1.45],information:[1.26,.48],fountain:[1.86,1.86]};
  for(const [kind,x,z] of furniture) {
    const [w,d]=sizes[kind]??[.75,.75];
    const cells=[];
    let low=Infinity,high=-Infinity;
    // Seats face the sea. Shelters and maps open toward the closest road.
    let dx=1,dz=0,nearest=36;
    if(kind==='shelter' || kind==='information') for(const {rows} of roads) for(const r of rows) {
      const distance=Math.hypot(r.x-x,r.z-z);
      if(!r.ok || distance>=nearest || distance<.01) continue;
      nearest=distance;
      dx=(z-r.z)/distance;
      dz=(r.x-x)/distance;
    }
    for(const u of [-w/2,0,w/2]) for(const v of [-d/2,0,d/2]) {
      const a=x+dx*u+dz*v,c=z+dz*u-dx*v,h=ground(a,c),key=cell(a,c);
      if(!Number.isFinite(h) || h<1.35 || built(a,c)>h+.08 || occupied.has(key)) low=-Infinity;
      high=Math.max(h,high); low=Math.min(low,h);
      cells.push(key);
    }
    if(!(high-low<.20)) continue;
    const [box,point]=frame(hashed(x+z),x,(high+low)*.5,z,dx,dz,1);
    pads.push({line:[{x:x-dx*w*.5,y:z-dz*w*.5},{x:x+dx*w*.5,y:z+dz*w*.5}],width:d+2.4});
    streetFurniture(kind,box,point,ix);
    for(const key of cells) occupied.add(key);
  }
}

// Surveyed street furniture. Heights are relative to the pavement, with
// the seat, map or tap facing local +z. Keep all parts in the village mesh.
function streetFurniture(kind,box,point,ix) {
  const steel=[.23,.27,.26], iron=[.11,.15,.16], zinc=[.59,.63,.64];
  const timber=[.53,.31,.17], oak=[.65,.42,.24], stone=[.77,.72,.62];
  const lime=[.93,.91,.85], blue=[.13,.33,.52], water=[.24,.48,.53];
  function bench() {
    for(const side of [-1,1]) {
      const x=side*.64;
      for(const z of [-.18,.18]) box(x,z,-.12,.07,.07,.39,iron);
      box(x,0,.36,.08,.5,.42,iron);
      box(x,-.249,.37,.055,.052,.85,iron);
    }
    for(let j=0;j<5;j++) box(0,j*.098-.19,.41,1.85,.087,.462,j%2 ? oak : timber);
    for(let j=0;j<3;j++) box(0,-.2,.55+j*.114,1.85,.05,.65+j*.114,j===1 ? oak : timber);
  }
  // Revolve a continuous section, including the return over the rim.
  function vessel(n,profile) {
    let last;
    for(const [r,y,rgb] of profile) {
      const ring=[];
      for(let i=0;i<n;i++) {
        const a=2*Math.PI*i/n;
        ring.push(point(r*Math.cos(a),y,r*Math.sin(a),rgb));
      }
      if(last) for(let i=0;i<n;i++) {
        const j=(i+1)%n;
        ix.push(last[i],ring[i],ring[j],last[i],ring[j],last[j]);
      }
      last=ring;
    }
    for(let i=1;i<n-1;i++) ix.push(last[0],last[i+1],last[i]);
  }
  if(kind==='bench') bench();
  else if(kind==='shelter') {
    // White rendered bus shelter with an open front and blue tiled skirt.
    box(0,0,-.14,2.82,1.68,.035,stone);
    box(0,-.72,.035,2.76,.15,2.24,lime);
    for(const x of [-1.29,1.29]) {
      box(x,.05,.035,.17,1.39,.43,blue);
      box(x,.05,.43,.17,1.39,2.24,lime);
    }
    box(0,0,2.24,2.94,1.78,2.37,blue);
    box(0,0,2.37,2.86,1.73,2.44,lime);
    bench();
  } else if(kind==='waste_basket') {
    vessel(10,[[.18,-.10,iron],[.18,.11,iron],[.23,.14,steel],[.24,.72,steel],
      [.26,.735,iron],[.26,.80,iron],[.19,.80,zinc],[.18,.62,[.035,.04,.04]]]);
    for(const x of [-.22,.22]) box(x,0,.78,.026,.16,.96,iron);
    box(0,0,.95,.51,.38,1,steel);
  } else if(kind==='information') {
    for(const x of [-.51,.51]) box(x,0,-.18,.09,.10,1.97,timber);
    box(0,.063,.86,1.16,.064,1.89,timber);
    box(0,.10,.925,1.04,.018,1.82,lime);
    box(0,.115,1.68,1.04,.018,1.82,blue);
    // A coastline diagram and a small location marker.
    for(let i=0;i<6;i++) {
      const w=.20+.034*i+.05*Math.cos(1.5*i);
      box(-.47+w/2,.115,.99+.108*i,w,.013,1.098+.108*i,water);
    }
    box(-.08,.13,1.21,.068,.026,1.29,[.81,.18,.09]);
    box(0,0,1.96,1.26,.48,2.035,oak);
  } else if(kind==='drinking_water') {
    vessel(10,[[.24,-.12,stone],[.24,.09,stone],[.14,.14,stone],[.14,.72,stone],
      [.30,.85,zinc],[.30,.91,zinc],[.265,.91,lime],[.11,.82,steel]]);
    box(0,-.24,.87,.064,.065,1.10,zinc);
    box(0,-.16,1.065,.064,.21,1.115,zinc);
    box(0,-.08,1.025,.045,.045,1.065,steel);
  } else if(kind==='bicycle_parking') {
    // Inverted U racks, each anchored through two base plates.
    for(const x of [-.94,-.31,.31,.94]) {
      for(const z of [-.49,.49]) {
        box(x,z,-.07,.13,.15,.036,steel);
        box(x,z,.036,.05,.05,.78,zinc);
      }
      box(x,0,.78,.05,1.03,.83,zinc);
    }
  } else if(kind==='fountain') {
    vessel(16,[[.89,-.18,stone],[.89,.31,stone],[.93,.34,lime],[.93,.42,lime],
      [.76,.42,lime],[.76,.32,stone],[.75,.32,water]]);
    vessel(12,[[.27,.31,stone],[.27,.45,lime],[.13,.58,stone],[.13,.89,stone],
      [.47,1.04,lime],[.47,1.13,lime],[.39,1.13,lime],[.37,1.08,water]]);
    vessel(8,[[.065,1.07,steel],[.04,1.21,zinc]]);
  }
}
// Dress one outward-facing yard per nearby building. Use the existing house
// batch so these small silhouettes also enter its depth and shadow passes.
function* courtyards(facades,streets,ground,pos,ix,add,places) {
  // Some village centres are hundreds of metres uphill from the beach marker.
  // Spend detail on the nearest street even there, with a limit for dense towns.
  if(!facades.length && !places?.furniture.length && !places?.shops.length) return;
  const nearest=facades.slice().sort((a,b)=>a.prev.lengthSq()-b.prev.lengthSq());
  const reach=Math.max(260,(nearest[0]?.prev.length()??0)+140);
  const built=yield* indexHeights({attributes:{position:{array:pos}},index:{array:ix}},6);
  const occupied=new Set(), dressed=new Set(), cell=(x,z)=>Math.floor(x)*4096+Math.floor(z);
  const margins=new Set();
  for(const [x,q] of places?.lamps??[]) occupied.add(cell(x,-29-q));
  let samples=0, furnished=0;
  for(const {rows,half} of streets?.roads ?? []) for(const row of rows) {
    if(++samples%500===0) yield;
    if(!row.ok || row.x*row.x+row.z*row.z>Math.max(places ? 700 : 0,reach+55)**2) continue;
    const r=Math.ceil(half+row.edge+1);
    for(let i=-r;i<=r;i++) for(let j=-r;j<=r;j++) if(i*i+j*j<=r*r) {
      const key=cell(row.x+i,row.z+j);
      if(i*i+j*j<=(half+.6)**2) occupied.add(key);
      else margins.add(key);
    }
  }
  if(places) furnishStreet(places,ground,built,occupied,cell,ix,add,streets?.roads??[]);
  // Garden walls need more setback than public furniture on the pavement.
  for(const key of margins) occupied.add(key);
  const plaster=[.94,.90,.80], clay=[.68,.31,.17], wood=[.37,.22,.12], iron=[.13,.16,.16];
  for(const [j,b] of nearest.entries()) {
    const yard=dressed.size<90 && b.prev.length()<=reach;
    if(!yard && furnished>=128) break;
    if(j%12===0) yield;
    const {prev,p,side,house}=b;
    const width=prev.distanceTo(p);
    const groundFloor=yard && !b.shop && width>=4.2 && !dressed.has(house);
    if(!groundFloor && !b.decks) continue;
    const dx=(p.x-prev.x)/width,dz=(p.y-prev.y)/width;
    const east=(x,z)=>prev.x+dx*x+side*dz*z, south=(x,z)=>prev.y+dz*x-side*dx*z;
    const paint=house<.36 ? [.16,.36,.56] : house<.73 ? [.19,.34,.28] : [.65,.43,.21];
    function place(x,z,r,depth=r) {
      let top=-Infinity,low=Infinity;
      for(const u of [-r,0,r]) for(const w of [-depth,0,depth]) {
        const a=east(x+u,z+w),c=south(x+u,z+w),h=ground(a,c);
        if(!Number.isFinite(h) || h<2.8 || built(a,c)>h || occupied.has(cell(a,c))) return;
        top=Math.max(top,h);low=Math.min(low,h);
      }
      if(top-low>Math.min(1.18,r*1.04)) return;
      return {top,low};
    }
    let base;
    function point(x,y,z,rgb) {
      return add(house,east(x,z),y,south(x,z),rgb,y-base);
    }
    const box=streetBox(point,ix);
    function planter(x,z,y) {
      const k=pos.length/3;
      for(const [r,h] of [[.20,-.13],[.31,.47],[.34,.55]]) for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        point(x+r*Math.cos(a),y+h,z+r*Math.sin(a),clay);
        const u=k+i,v=k+(i+1)%8;
        if(h<0) ix.push(u,v,v+8,u,v+8,u+8);
        else if(h<.5) ix.push(u+8,v+8,v+16,u+8,v+16,u+16);
      }
      for(let i=1;i<7;i++) ix.push(k+16,k+16+i,k+17+i);
      // Two whorls of pointed, folded agave leaves.
      for(let i=0;i<14;i++) {
        const a=i*2.4+house*7,u=Math.cos(a),v=Math.sin(a),r=.58-.025*i;
        const leaf=i%2 ? [.23,.36,.25] : [.34,.46,.31];
        const root=point(x,y+.54,z,leaf);
        point(x+u*r*.52-v*.098,y+.69,z+v*r*.52+u*.098,leaf);
        point(x+u*r,y+.73+.045*i,z+v*r,leaf);
        point(x+u*r*.52+v*.098,y+.69,z+v*r*.52-u*.098,leaf);
        ix.push(root,root+1,root+2,root,root+2,root+3);
      }
    }
    function flowers(x,z,y,length,seed) {
      box(x,z,y,length,.31,y+.21,house<.65 ? clay : paint);
      box(x,z,y+.18,length+.04,.35,y+.24,house<.65 ? [.79,.43,.25] : plaster);
      // Uneven foliage and occasional pink or scarlet flower heads.
      const bloom=hashed(seed+.27)<.45 ? [.94,.23,.32] : [.86,.12,.11];
      for(let m=-2;m<=2;m++) {
        const a=hashed(seed+5*m), u=x+m*.17*length;
        const k=pos.length/3, leaf=[.14+.11*a,.29+.24*a,.13], h=y+.32+.22*a;
        for(let l=0;l<5;l++) {
          const turn=l*Math.PI*.4;
          point(u+.18*Math.cos(turn),y+.21,z+.23*Math.sin(turn),leaf);
        }
        point(u,h,z+.04,a>.57 ? bloom : leaf);
        for(let l=0;l<5;l++) ix.push(k+l,k+(l+1)%5,k+5);
      }
    }
    // Keep balcony furniture independent of whether a garden fits below.
    // Adjacent doors onto the same slab share its footprint.
    if(b.decks) for(const [bay,deck] of b.decks.entries()) {
      if(furnished>=128) break;
      if(!deck || deck===b.decks[bay-1]) continue;
      const {left,right,depth,levels,railHeight}=deck, span=right-left;
      if(span<1.35) continue;
      for(let level=1;level<=levels && furnished<128;level++) {
        const seed=house+bay*23+level*7, choice=hashed(seed);
        if(choice>.63) continue;
        base=b.roof-level*3;
        const end=hashed(seed+.33)<.5 ? left+.68 : right-.68;
        if(choice<.35) {
          flowers(end,depth-.12,base+railHeight,.81,seed);
        } else if(choice<.51 && depth>1.52 && span>2.1) {
          planter(end,depth-.76,base);
        } else {
          // A striped beach towel folded over the rail.
          const y=base+railHeight, z=depth-.12, cloth=choice>.56 ? paint : clay;
          box(end,z,y-.012,.68,.21,y+.025,cloth);
          box(end,z+.092,y-.66,.68,.026,y,cloth);
          box(end,z+.092,y-.57,.68,.03,y-.51,plaster);
        }
        furnished++;
      }
    }
    if(!groundFloor) continue;
    // Rainwater pipes, a wall lantern and planted window boxes also fit
    // hillside houses where the terrain rules out a level terrace.
    const near=prev.length()<reach-45;
    base=b.last;
    if(near && b.roof>base+2.5) {
      dressed.add(house);
      box(.23,.10,base-.25,.098,.11,b.roof-.19,[.52,.51,.45]);
      box(.63,.14,base+1.92,.18,.28,base+2.01,iron);
      box(.63,.20,base+2.01,.15,.15,base+2.24,[.95,.84,.55]);
      box(.63,.20,base+2.24,.24,.24,base+2.32,iron);
      const bay=width/b.span;
      for(let j=0;j<b.span;j++) {
        const x=(j+.5)*bay, y=b.roof-2.23;
        if(b.decks?.[j] || (j===b.entry && b.roof-b.last+b.grade*(j+.5)<5.2)) continue;
        if(y<b.last-b.grade*(j+.5)+.55 || hashed(house+3*j)>.48) continue;
        flowers(x,.18,y,bay*.45,house+3*j);
      }
    }
    const centre=width*.5, z=3.25, site=place(centre,z,1.72);
    if(site) {
      const {top,low}=site;
      base=top;
      // A paved sitting area, with a low garden wall and an opening to the street.
      box(centre,z,low-.11,3.5,3.5,top+.04,[.68,.60,.49]);
      for(const sign of [-1,1]) {
        box(centre+sign*1.13,z+1.63,top,1.21,.22,top+.66,plaster);
        box(centre+sign*1.13,z+1.63,top+.66,1.24,.26,top+.74,clay);
      }
      // Run steps down from the opening until the tread meets the slope.
      const steps=[];
      for(let step=1;step<=6;step++) {
        const at=z+1.75+.32*(step-.5), tread=top+.04-.165*step;
        const below=place(centre,at,.51,.16);
        if(!below || below.top>=tread) break;
        box(centre,at,below.low-.07,1.02,.32,tread,[.77,.70,.60]);
        steps.push(cell(east(centre,at),south(centre,at)));
      }
      for(const key of steps) occupied.add(key);
      planter(centre+(house<.5 ? -.94 : .94),z+1.04,top+.04);
      if(house<.56) {
        // Cafe table, shaded by a scalloped canvas parasol.
        box(centre,z,top,.085,.085,top+2.44,wood);
        box(centre,z,top+.73,1,.74,top+.8,plaster);
        for(const sign of [-1,1]){
          const x=centre+sign*.86;
          box(x,z,top+.43,.45,.52,top+.51,paint);
          box(x+sign*.19,z,top+.51,.07,.52,top+.96,paint);
          for(const f of [-1,1]) box(x,z+.19*f,top,.36,.06,top+.43,wood);
        }
        for(let i=0;i<12;i++) {
          const cloth=i%2 ? plaster : paint, k=point(centre,top+2.61,z,cloth);
          for(const a of [i*Math.PI/6,(i+1)*Math.PI/6]) for(const h of [2.2,2.07])
            point(centre+1.38*Math.cos(a),top+h,z+1.38*Math.sin(a),cloth);
          ix.push(k,k+1,k+3,k+1,k+2,k+3,k+3,k+2,k+4);
        }
      } else {
        for(const sign of [-1,1]) for(const end of [-1,1])
          box(centre+sign*1.45,z+end*1.43,top,.13,.13,top+2.45,wood);
        for(const sign of [-1,1]) box(centre,z+sign*1.43,top+2.45,3.28,.16,top+2.62,wood);
        for(let i=-5;i<=5;i++) box(centre+.30*i,z,top+2.62,.14,3.36,top+2.73,wood);
        // Built-in bench and coloured backrest below the pergola.
        box(centre,z-1,top,2,.56,top+.49,plaster);
        box(centre,z-1.24,top+.49,2,.10,top+.89,paint);
      }
      for(let x=-2;x<=2;x++) for(let w=-2;w<=2;w++)
        occupied.add(cell(east(centre,z)+x,south(centre,z)+w));
      dressed.add(house);
    }
    // Put the agave at the end furthest from the door, leaving room for the leaves.
    const door=b.entry>=0 ? (b.entry+.5)*width/b.span : null;
    const x=(door==null ? house<.5 : door>=centre) ? .85 : width-.85;
    if(door!=null && Math.abs(door-x)<.65+.23*width/b.span) continue;
    const pot=place(x,1.1,.4);
    if(pot) {
      base=pot.top;
      planter(x,1.1,base);
      occupied.add(cell(east(x,1.1),south(x,1.1)));
      dressed.add(house);
    }
  }
}

// A mapped venue supplies the frontage and available pavement. Keep the
// entrance clear even when the pavement is wide enough for outdoor seating.
function cafeFront(kind,width,depth,seed,box,point,ix) {
  const cream=[.95,.90,.77],brass=[.72,.51,.24],iron=[.12,.14,.14],oak=[.56,.33,.17];
  const cloth=kind==='ice_cream' ? [.32,.65,.61] : seed<.26 ? [.12,.28,.44] :
    seed<.52 ? [.62,.21,.14] : seed<.81 ? [.13,.33,.27] : [.72,.45,.17];
  // Fourth channel selects shop glass in the village material.
  const glass=seed<.5 ? [.11,.18,.22,1] : [.12,.21,.21,1], reflection=[.29,.39,.42,1];
  const cols=Math.max(3,Math.round(width/1.15)), pitch=(width-.10)/cols;
  const door=width<4.5 ? (seed<.5 ? 0 : cols-1) : Math.floor(cols/2);
  const half=width/2, left=.05-half;
  function quad(a,b,c,d,rgb) {
    const i=point(...a,rgb),j=point(...b,rgb),k=point(...c,rgb),l=point(...d,rgb);
    ix.push(i,j,k,i,k,l);
  }
  // Transom glazing, kick panels and a brass handle on the entrance leaf.
  box(0,.057,0,width,.11,2.43,cloth);
  for(let i=0;i<=cols;i++) {
    const x=left+i*pitch;
    box(x,.126,.02,.068,.078,2.4,cream);
    if(i===cols) break;
    const centre=x+pitch/2;
    box(centre,.12,i===door ? .15 : .53,pitch-.065,.036,2.03,glass);
    box(centre,.12,2.06,pitch-.065,.036,2.35,reflection);
    if(i===door) {
      box(x+pitch-.14,.164,.84,.037,.066,1.22,brass);
    } else {
      box(centre,.153,.47,pitch,.11,.545,cream);
      box(centre,.129,.105,pitch-.19,.036,.39,oak);
    }
  }
  box(0,.145,2.01,width,.055,2.07,cream);
  box(0,.12,2.35,width,.20,2.77,cloth);
  box(0,.13,2.77,width,.23,2.835,cream);
  // A small pictogram in place of an invented business name.
  const mark=(x,y)=>[x,2.56+y,.23];
  if(kind==='bar' || kind==='ice_cream') {
    quad(mark(-.16,.066),mark(.16,.066),mark(.02,-.076),mark(-.02,-.076),cream);
    if(kind==='bar') {
      box(0,.231,2.42,.025,.012,2.5,cream);
      box(0,.231,2.41,.18,.012,2.43,cream);
    } else box(0,.231,2.63,.225,.012,2.704,cream);
  } else if(kind==='restaurant') {
    quad(mark(-.17,0),mark(.01,.10),mark(.19,0),mark(.01,-.10),cream);
    quad(mark(-.23,-.1),mark(-.13,-.01),mark(-.13,.01),mark(-.23,.1),cream);
  } else {
    quad(mark(-.135,.09),mark(.12,.09),mark(.08,-.08),mark(-.095,-.08),cream);
    box(.143,.23,2.53,.083,.01,2.616,cream);
    box(0,.23,2.428,.37,.01,2.455,cream);
  }
  if(depth<1) return;
  // A folded canvas valance with separate panels running out from the wall.
  const reach=Math.min(depth,1.68), panels=2*Math.floor(width*2.6)+1;
  for(let i=0;i<panels;i++) {
    const x=i*width/panels-half, next=(i+1)*width/panels-half;
    const rgb=i%2 && seed<.68 ? cream : cloth;
    quad([x,2.36,.15],[next,2.36,.15],[next,2.14,reach],[x,2.14,reach],rgb);
    quad([x,2.14,reach],[next,2.14,reach],[next,2.015,reach],[x,2.015,reach],rgb);
  }
  if(depth<=2.5) return;
  const z=depth-.78, entrance=left+(door+.5)*pitch;
  for(const end of [-1,1]) {
    const x=end*(half-1.02);
    if(Math.abs(x-entrance)<1.38) continue;
    box(x,z,0,.45,.45,.055,iron);
    box(x,z,.05,.08,.08,.73,iron);
    box(x,z,.72,.70,.69,.77,cream);
    for(const side of [-1,1]) {
      const seat=x+.62*side;
      for(const a of [-.16,.16]) for(const b of [-.16,.16])
        box(seat+a,z+b,0,.043,.043,.45,iron);
      box(seat,z,.43,.43,.43,.48,oak);
      box(seat+.19*side,z,.48,.05,.435,.87,cloth);
    }
  }
}

// A ridge is a shared edge where the two roof planes slope away from
// each other. Compare their cross slopes to skip valleys and triangulation.
function roofFolds(pos,base,triangles) {
  const edges=new Map(), folds=[];
  for(let i=0;i<triangles.length;i+=3) for(let j=0;j<3;j++) {
    let a=base+triangles[i+j], b=base+triangles[i+(j+1)%3];
    if(a>b) [a,b]=[b,a];
    const k=3*(base+triangles[i+(j+2)%3]), key=a+','+b;
    a*=3; b*=3;
    const x=pos[b]-pos[a], z=pos[b+2]-pos[a+2], span=Math.hypot(x,z);
    if(span<.28) continue;
    const u=pos[k]-pos[a],v=pos[k+2]-pos[a+2], side=(x*v-z*u)/span;
    if(Math.abs(side)<.015) continue;
    const slope=(pos[k+1]-pos[a+1]-(pos[b+1]-pos[a+1])*(x*u+z*v)/(span*span))/Math.abs(side);
    const other=edges.get(key);
    if(other && other.side*side<0 && slope+other.slope<-.16) folds.push([a,b,z/span,-x/span,span]);
    edges.set(key,{side,slope});
  }
  return folds;
}

// Houses and roads from OpenStreetMap. A positive size is a building height, a negative one a road width.
function* village(T,spot,coast,light,load,redraw) {
  const {tide,sunDir,directSun,groundDepth,groundVP,sceneTint}=light;
  const key=Object.keys(survey.villages).find(k=>survey.villages[k].offsets[spot.id]);
  if(!key)return;
  const area=survey.villages[key];
  const [ox,oy]=area.offsets[spot.id],a=spot.facing*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const contacts=[],pos=[],uv=[],col=[],ix=[],houses=[],h=coast.geometry.userData.height;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1536;
  const ctx=canvas.getContext('2d');
  ctx.translate(canvas.width/2,canvas.height/2);
  ctx.scale(canvas.width/1600,canvas.height/1600);
  ctx.fillStyle='black';
  ctx.fillRect(-800,-800,1600,1600);
  ctx.lineCap=ctx.lineJoin='round';
  function draw(line,colour,width,closed=true) {
    ctx.strokeStyle=colour;
    ctx.lineWidth=width;
    ctx.beginPath();
    for (const p of line) ctx.lineTo(p.x,p.y);
    if (closed) ctx.closePath();
    ctx.stroke();
  }

  // tint on walls: 0 foot to 1 eave, wall height above ground, its change per window. g=-9: plain masonry.
  const vertex=(x,y,z,tint,u=0,v=0,clearance=2)=>{uv.push(u,v);col.push(...tint,clearance);houses.push(house,0,0);return pos.push(x,y,z)/3-1};
  const local=(e,n)=>new T.Vector2(c*e-s*n,-29-s*e-c*n);
  const walls=new Map(), yards=[], facades=[], fronts=[];
  // Count party walls before extending either roof. Endpoints here are exact OSM decimetres.
  function wallKey(v,j) {
    const from=v.at(2*j-2)+','+v.at(2*j-1), to=v[2*j]+','+v[2*j+1];
    return from<to ? from+'/'+to : to+'/'+from;
  }
  for(const [size,...v] of area.ways) if(size>0) for(let j=0;j<v.length/2;j++) {
    const key=wallKey(v,j);
    walls.set(key,(walls.get(key)??0)+1);
  }
  // Sweep a masonry profile up a closed outline. Shared corners keep the additions in the house batch.
  // Vertical faces use wall shade, horizontal caps use the roof colour channels.
  function masonry(outline,profile,kind) {
    const n=outline.length, start=pos.length/3;
    // Clockwise in x,z gives upward caps and outward walls.
    if(outline.reduce((sum,[x,z],j)=>sum+outline.at(j-1)[0]*z-outline.at(j-1)[1]*x,0)>0) outline.reverse();
    // A balcony meets the existing facade on the fourth side.
    const sides=kind==='balcony' ? n-1 : n;
    let last;
    for(const [offset,y,shade] of profile) {
      const base=pos.length/3;
      for(const [x,z,dx,dz] of outline) vertex(x+offset*dx,y,z+offset*dz,[shade,-9,.94],.90,.82);
      if(last!==undefined) for(let j=0;j<sides;j++) {
        const k=(j+1)%n;
        ix.push(last+j,last+k,base+k,last+j,base+k,base+j);
      }
      last=base;
    }
    if(kind!=='parapet') ix.push(last,last+1,last+2,last,last+2,last+3);
    if(kind==='balcony') ix.push(start,start+2,start+1,start,start+3,start+2);
  }
  let count=0, house=0;
  for (const [size,...v] of area.ways) {
    if (count++%40===0) yield;
    house=hashed(count);
    const ring=[];
    for(let j=0;j<v.length;j+=2) ring.push(local((v[j]-ox)*.1,(v[j+1]-oy)*.1));
    if(!ring.some(p=>p.length()<750))continue;
    if(size>0){
      const heights=ring.map(p=>h(p.x,p.y)),top=Math.max(...heights),foot=Math.min(...heights);
      if(!Number.isFinite(top)||foot<2||top-foot>10)continue;
      const faces=T.ShapeUtils.triangulateShape(ring,[]);
      if(!faces.length)continue;
      const axis=new T.Vector2();
      let start=ring.at(-1);
      for (const p of ring) {
        if (p.distanceToSquared(start)>axis.lengthSq()) axis.subVectors(p,start);
        start=p;
      }
      axis.normalize();
      const roof=top+size,base=pos.length/3;
      const mid=ring.reduce((a,p)=>a.add(p),new T.Vector2()).multiplyScalar(1/ring.length);
      const drawn=area.roofs[v.join(',')], simple=drawn ? null : plainHip(ring,size,house), hip=drawn ?? simple, tile=hip?.[2];
      // Bounds on these two channels are disjoint from shop intervals
      // and glass tangents. Roof coordinates can take any signed value.
      const roofVertex=(p,rise)=>{
        const x=.7*p.x+.3*mid.x,z=.7*p.y+.3*mid.y+29;
        const u=p.x-mid.x,v=p.y-mid.y;
        // tint on roofs: metres along and across the house, red of the tiles. Red 0: colour from the photo.
        const frame=[u*axis.x+v*axis.y,v*axis.x-u*axis.y,tile ? tile[0]/255 : 0];
        const id=tile ? vertex(p.x,roof+rise,p.y,frame,tile[1]/255,tile[2]/255)
          : vertex(p.x,roof+rise,p.y,frame,.5+(c*x-s*z)/1600,.5-(s*x+c*z)/1600);
        houses[3*id+1]=hip ? -2 : -4;
        return id;
      };
      for(const p of ring)roofVertex(p,0);
      if(hip){
        const [ridges,triangles]=hip;
        for(const [e,n,rise] of ridges) roofVertex(simple ? new T.Vector2(e,n) : local(e-.1*ox,n-.1*oy),rise);
        for(const j of triangles) ix.push(base+j);
        if(mid.length()<460) {
          // Raised half-round barrel caps, in the same batch as the roof.
          for(const [a,b,nx,nz,span] of roofFolds(pos,base,triangles)) {
            const start=pos.length/3;
            for(let j=0;j<=5;j++) {
              const angle=Math.PI*j/5, w=.145*Math.cos(angle), lift=.145*Math.sin(angle)-.026;
              for(const k of [a,b]) {
                const id=vertex(pos[k]+nx*w,pos[k+1]+lift,pos[k+2]+nz*w,
                  [k===a ? 0 : Math.hypot(span,pos[b+1]-pos[a+1]),j/5,tile ? tile[0]/255 : .76],
                  tile ? tile[1]/255 : .40,tile ? tile[2]/255 : .25);
                houses[3*id+1]=-3;
              }
              const u=start+2*j;
              if(j) ix.push(u-2,u-1,u,u,u-1,u+1);
            }
          }
        }
        if (size<7 && house<.7) {
          // The mean of a concave footprint can be outside the house. Anchor the flue on a ridge.
          const [e,n,rise]=ridges.reduce((a,b)=>a[2]>b[2] ? a : b);
          const at=simple ? new T.Vector2(e,n).lerp(mid,.25) : local(e-.1*ox,n-.1*oy);
          // Roof vertices precede the caps. Interpolate the offset to the flue.
          for(let i=base;i<base+ring.length+ridges.length;i++) {
            contacts.push(i,pos[3*i]-at.x,pos[3*i+2]-at.y,1);
          }
          const rim=roof+rise+.48+.34*house;
          const shaft=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[at.x,at.y,a*axis.x-b*axis.y,a*axis.y+b*axis.x]);
          masonry(shaft,[[.26,roof,1],[.26,rim,1],[.19,rim,-.5],[.19,rim+.18,-.5],
            [.32,rim+.18,1],[.32,rim+.27,1],[.18,rim+.27,1],[.18,rim+.37+.18*house,1]],'chimney');
        }
      } else for(const face of faces)ix.push(...face.map(j=>j+base));
      const side=T.ShapeUtils.isClockWise(ring) ? -1 : 1;
      // Carry the roof surface past the wall, then turn down the fascia and back under the soffit.
      // Short edges limit the whole offset so inside corners cannot fold back through one another.
      const open=ring.map((p,j)=>walls.get(wallKey(v,j))===1);
      const reach=Math.min((hip ? .45 : .30)+.16*house,...ring.map((p,j)=>.26*p.distanceTo(ring.at(j-1))));
      if(reach>.045) {
        const normals=ring.map((p,j)=>{
          const a=ring.at(j-1);
          return new T.Vector2(p.y-a.y,a.x-p.x).normalize().multiplyScalar(side);
        });
        const drop=hip ? reach*.34 : 0, thickness=hip ? .145 : .22;
        const edge=ring.map((p,j)=>{
          const k=(j+1)%ring.length;
          if(!open[j] && !open[k]) return;
          const a=normals[j], b=normals[k], dot=a.dot(b);
          // Slide the corner along a party wall. Two exposed faces share a mitred corner.
          const shift=open[j] && open[k] ? a.clone().add(b).multiplyScalar(reach/Math.max(.65,1+dot))
            : (open[j] ? a : b).clone().addScaledVector(open[j] ? b : a,-dot).multiplyScalar(reach/Math.max(.55,1-dot*dot));
          const taper=shift.lengthSq()<.0001;
          const q=taper ? p : p.clone().add(shift), fall=taper ? 0 : drop;
          const i=roofVertex(q,-fall);
          vertex(q.x,roof-fall,q.y,[.94,-9,.94],.90,.82);
          vertex(q.x,roof-drop-thickness,q.y,[.68,-9,.94],.90,.82);
          vertex(p.x,roof-drop-thickness,p.y,[.33,-9,.94],.90,.82);
          // A terrace and its overhang meet at the wall but only the
          // terrace receives the parapet contact shade.
          const inner=!hip && ring.length===4 && mid.length()<460 ? roofVertex(p,0) : base+j;
          return {i,taper,inner};
        });
        for(let j=0;j<ring.length;j++) if(open[j]) {
          const k=(j+ring.length-1)%ring.length;
          const a=side<0 ? k : j, b=side<0 ? j : k, u=edge[a].i, w=edge[b].i;
          if(edge[a].taper && edge[b].taper) continue;
          if(!edge[a].taper) ix.push(edge[a].inner,u,w,u+2,u+3,w+3);
          if(!edge[b].taper) ix.push(edge[a].inner,w,edge[b].inner,u+2,w+3,w+2);
          ix.push(u+1,u+2,w+2,u+1,w+2,w+1);
        }
      }
      // Low parapets around flat roof terraces. Limit mitres at sharp corners and skip tiny setbacks.
      if(!hip && mid.length()<460 && ring.every((p,j)=>p.distanceTo(ring.at(j-1))>1)) {
        const rim=ring.map((p,j)=>{
          const a=p.clone().sub(ring.at(j-1)).normalize(), b=ring[(j+1)%ring.length].clone().sub(p).normalize();
          const scale=side/Math.max(.6,1+a.dot(b));
          return [p.x,p.y,(a.y+b.y)*scale,-(a.x+b.x)*scale];
        });
        const lip=roof+.28+.36*house;
        // A projecting coping casts a thin shadow above the parapet.
        const profile=[[-.04,roof,1],[-.04,lip,.72]];
        if(mid.length()<300) profile.push([.012,lip,.52],[.012,lip+.074,1],[-.25,lip+.074,1],[-.25,lip,.62]);
        profile.push([-.22,lip,.82],[-.22,roof,.4]);
        masonry(rim,profile,'parapet');
        // Linear distances remain exact across either diagonal of a convex
        // quadrilateral, including skew terraces. Keep the overhang clear.
        if(ring.length===4 && ring.every((p,j)=>{
          const a=ring.at(j-1),b=ring[(j+1)%4];
          return side*(p.x-a.x)*(b.y-p.y)>side*(p.y-a.y)*(b.x-p.x);
        })) ring.forEach((p,j)=>{
          const d=ring.map((q,k)=>{
            const a=ring.at(k-1);
            return side*((q.x-a.x)*(p.y-a.y)-(q.y-a.y)*(p.x-a.x))/q.distanceTo(a);
          });
          contacts.push(base+j,d[0],d[1],d[2]);
          houses[3*(base+j)+1]=-5;
          houses[3*(base+j)+2]=d[3];
        });
      }
      // Prefer one broad exposed approach, with a level doorstep, to a door on every elevation.
      let front=-1,score=-Infinity;
      const spans=ring.map((p,j)=>{
        const q=ring.at(j-1), length=p.distanceTo(q);
        if(!open[j] || length<1.9) return 0;
        const facing=side*(p.x-q.x)/length;
        const value=2*facing+Math.min(length,10)*.23-3*Math.abs(heights[j]-heights.at(j-1))/length;
        if(value>score && roof-Math.max(heights[j],heights.at(j-1))>=2.6) { score=value; front=j; }
        return Math.max(length>4.4 ? 2 : 1,Math.round(length/(2.94+1.04*hashed(house+7.2)+.38*hashed(house+j))));
      });
      let prev=ring.at(-1),last=heights.at(-1);
      for(const [j,p] of ring.entries()){
        const span=spans[j],levels=(roof-foot+1)/3;
        const grade=(last-heights[j])/Math.max(1,span);
        const entry=j===front ? Math.floor(hashed(house+1.9)*span) : -1;
        // Keep the foot-to-eave gradient in the low bit of paint.x and carry the entry bay above it.
        const code=2*(entry+1);
        const bottom=[code,roof-last,grade], eave=[code+1,roof-last,grade];
        // Separate bays on balcony fronts so the wall can carry the exact projecting span.
        const frontWall=span && mid.length()<490 && side*(p.x-prev.x)>.35*p.distanceTo(prev);
        const first=pos.length/3, pieces=frontWall ? span : 1;
        for(let k=0;k<pieces;k++) {
          const u=k/pieces,v=(k+1)/pieces;
          const x=prev.x+(p.x-prev.x)*u,z=prev.y+(p.y-prev.y)*u;
          const X=prev.x+(p.x-prev.x)*v,Z=prev.y+(p.y-prev.y)*v;
          const low=last+(heights[j]-last)*u, high=last+(heights[j]-last)*v;
          const i=vertex(x,foot-1,z,bottom,span*u,levels,foot-1-low);
          vertex(X,foot-1,Z,bottom,span*v,levels,foot-1-high);
          vertex(X,roof,Z,eave,span*v,0,roof-high);
          vertex(x,roof,z,eave,span*u,0,roof-low);
          ix.push(i,i+1,i+2,i,i+2,i+3);
        }
        if(span) {
          const wall={prev,p,side,roof,house,foot,span,grade,last,entry,first,pieces};
          fronts.push(wall);
          if(frontWall) facades.push(wall);
        }
        prev=p;last=heights[j];
      }
      yards.push(ring);
    }else{
      draw(ring,'#ff0000',-size,false);
    }
  }
  const places=matchFronts(survey.amenities?.[spot.id]??[],fronts,h);
  places.lamps=survey.access?.[spot.id]?.lamps;
  // Project sea-facing balconies and trim in batches.
  for(const [j,b] of facades.entries()) {
    if(j%32===0) yield;
    const {prev,p,side,roof}=b;
    house=b.house;
    const along=p.clone().sub(prev).normalize(), out=new T.Vector2(side*along.y,-side*along.x);
    const width=prev.distanceTo(p), bay=width/b.span;
    // Match the window grid on the plaster. The awning has a sloping sheet and a hanging valance.
    function ledge(left,right,y,reach,awning,thickness=.12) {
      const k=pos.length/3;
      const drop=awning ? reach*.32 : 0;
      for(const [t,h] of [[0,0],[reach,drop],[reach,drop+(awning ? .22 : thickness)],[0,thickness]]) {
        for(const x of [left,right]) {
          const u=prev.x+x*along.x+t*out.x, v=prev.y+x*along.y+t*out.y;
          if(awning) vertex(u,y-h,v,[1,-10,-1],(x-left)/.36,h);
          else vertex(u,y-h,v,[1,-9,.94],.90,.82);
        }
        if(awning && t===reach && h>drop) break;
      }
      for(let q=k;q<k+(awning ? 4 : 6);q+=2) ix.push(q,q+1,q+2,q+2,q+1,q+3);
      if(!awning) for(const q of [k,k+1]) ix.push(q,q+2,q+4,q,q+4,q+6);
    }
    // Three concentric U profiles form the outer bevel and the deep inner return to the glass.
    // The jambs terminate on the sill or extend just below the sloping entrance threshold.
    function casing(x,bottom,top,half,depth) {
      const thick=Math.min(.12,bay*.04);
      let last;
      for(const [margin,t,tone] of [[thick,0,.6],[thick*.75,depth,1],[0,depth,1],[0,0,.45]]) {
        const base=pos.length/3;
        for(const [s,y] of [[-1,bottom],[-1,top+margin],[1,top+margin],[1,bottom]]) {
          const d=x+s*(half+margin);
          vertex(prev.x+along.x*d+out.x*t,y,prev.y+along.y*d+out.y*t,[tone,-9,.94],.90,.82);
        }
        if(last!==undefined) for(let j=0;j<3;j++) {
          const a=last+j,c=base+j;
          if(side>0) ix.push(a,a+1,c,c,a+1,c+1);
          else ix.push(a,c,a+1,c,c+1,a+1);
        }
        last=base;
      }
    }
    function balconies() {
      if(width<2.8 || house>.82 || roof<=b.foot+5.2) return;
      // Luz has both continuous stucco loggias and individual iron balconies.
      // Stack matching bays vertically, keeping the end returns clear of party walls.
      const distance=Math.min(prev.length(),p.length()), style=hashed(house+19);
      // At distant towers use continuous masonry instead of thousands of subpixel bars.
      const iron=style>=.28 && (distance<300 || roof-b.foot<15);
      const group=!iron ? b.span : style<.57 || bay<2.6 ? 2 : 1;
      const metal=style>.8 ? [.14,.24,.24] : [.12,.114,.105];
      for(let w=0;w<b.span;w+=group) {
        const variation=hashed(house+17*w+5);
        const margin=Math.min(.21*bay,.28+.34*variation);
        const left=w*bay+margin,right=Math.min(b.span,w+group)*bay-margin;
        const depth=1.25+.8*hashed(house+12)+.30*variation;
        const a=prev.clone().addScaledVector(along,left), z=prev.clone().addScaledVector(along,right);
        const outline=[[a,1,0],[a,1,depth],[z,-1,depth],[z,-1,0]].map(([q,d,t])=>
          [q.x+t*out.x,q.y+t*out.y,d*along.x-(t ? out.x : 0),d*along.y-(t ? out.y : 0)]);
        const ground=Math.max(b.foot,...outline.map(([x,z])=>h(x,z)),h((a.x+z.x)/2+depth*out.x,(a.y+z.y)/2+depth*out.y));
        if(!Number.isFinite(ground)) continue;
        const curb=!iron ? .98 : style<.57 ? .58 : .12;
        for(let floor=3;roof-floor>ground+(b.shop ? 3.2 : 2.2);floor+=3) {
          const y=roof-floor;
          // Each storey extends the stack down to the lowest slab.
          b.decks??=[];
          const slab={left,right,levels:floor/3,depth,railHeight:iron ? 1.08 : curb};
          for(let k=w;k<Math.min(b.span,w+group);k++) b.decks[k]=slab;
          masonry(outline,[[0,y-.23,.44],[0,y-.05,.88],[.045,y,.74],[.045,y+curb,1],[.19,y+curb,1],[.19,y,.55]],'balcony');
          if(!iron) continue;
          // A folded handrail and vertical pickets on the front and both returns.
          // Both sides draw in the house batch, so the fine bars need only one face.
          function rail(x,t,dx,dt,length) {
            function point(u,v,offset=0) {
              const d=x+u*dx-offset*dt,r=t+u*dt+offset*dx;
              return vertex(prev.x+d*along.x+r*out.x,y+v,prev.y+d*along.y+r*out.y,
                            [metal[0],-11,-1],metal[1],metal[2],v);
            }
            function panel(l,r,bottom,top,offset=0,back=offset) {
              const k=point(l,bottom,offset);
              point(r,bottom,offset);point(r,top,back);point(l,top,back);
              ix.push(k,k+1,k+2,k,k+2,k+3);
            }
            panel(0,length,1.015,1.08,.038);
            panel(0,length,1.08,1.08,.038,-.038);
            panel(0,length,curb+.055,curb+.095);
            const bars=Math.ceil(length/(distance<260 ? .17 : .27));
            for(let i=0;i<=bars;i++) {
              const u=length*i/bars, half=i%6===0 || i===bars ? .031 : .017;
              panel(u-half,u+half,curb,1.055);
            }
          }
          rail(left+.12,0,0,1,depth-.12);
          rail(left+.12,depth-.12,1,0,right-left-.24);
          rail(right-.12,depth-.12,0,-1,depth-.12);
        }
      }
    }
    balconies();
    if(prev.length()<360) {
      for(let w=0;w<b.span;w++) {
        const centre=(w+.5)*bay, clearance=roof-b.last+b.grade*(w+.5)-.20*Math.abs(b.grade);
        const shop=b.shop && Math.abs(centre-b.shop.u)<b.shop.width/2+.4*bay;
        if(!shop && w===b.entry) {
          const threshold=b.last-b.grade*(w+.5)+.17*Math.abs(b.grade);
          casing(centre,threshold-.16,threshold+2.22,.17*bay,.14);
          ledge(centre-.23*bay,centre+.23*bay,threshold+.075,.34,false,.28+.4*Math.abs(b.grade));
        }
        for(let row=0;row+2.57<=clearance;row+=3) {
          if(clearance-row<=(shop ? 5.18 : w===b.entry ? 4.59 : 0)) continue;
          const half=bay*.26;
          const deck=b.decks?.[w]?.levels>row/3;
          if(!deck) ledge(centre-half,centre+half,roof-row-2.24,.20,false);
          if(prev.length()<220 && house<.66)
            casing(centre,roof-row-(deck ? 3 : 2.24),roof-row-.78,bay*(.15+.055*(Math.floor(house*4096)%16)/16),.092);
          if(house>.62 && hashed(w+house)>.52 && row===0)
            ledge(centre-half,centre+half,roof-row-.46,1.1,true);
        }
      }
    }
  }
  yield* courtyards(facades,coast.geometry.userData.streets,h,pos,ix,(owner,x,y,z,rgb,clearance,dx,dz)=>{
    house=owner;
    const index=vertex(x,y,z,[rgb[0],rgb[3] ? -12 : -11,-1],rgb[1],rgb[2],clearance);
    // Glass has no window bays. Use those two channels for its stable tangent.
    if(rgb[3]) { houses[3*index+1]=dx; houses[3*index+2]=dz; }
    return index;
  },places);
  ctx.globalCompositeOperation='lighter';
  for (const [width,blue] of [[16,48],[11,56],[6,64],[2,72]]) for (const ring of yards) draw(ring,`rgb(0,0,${blue})`,width);
  for(const pad of places.pads) draw(pad.line,'#0000ce',pad.width,false);
  // The green channel maps a tighter square for contact at wall feet.
  ctx.scale(2.5,2.5);
  for(const pad of places.pads) draw(pad.line,'#005600',.65,false);
  for(const ring of yards) if(ring.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y))<340)) {
    draw(ring,'#003300',2.1);
    draw(ring,'#005500',.94);
    draw(ring,'#00aa00',.42);
  }
  ctx.globalCompositeOperation='source-over';
  const mask=new T.CanvasTexture(canvas);
  mask.flipY=false;
  // roadMask: r roads, b yards over 1600 m. Green covers wall feet over 640 m.
  coast.material.defines={LOCAL_ROADS:1};
  coast.material.uniforms.roadMask={value:mask};
  coast.material.addEventListener('dispose',()=>mask.dispose());
  const g=new T.BufferGeometry();
  g.setIndex(ix);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('pigment',new T.Float32BufferAttribute(col,4));
  const decks=new Float32Array(pos.length/3*4);
  // Roof and wall vertices are separate, so they can share the attribute.
  for(let i=0;i<contacts.length;i+=4) {
    const j=4*contacts[i];
    decks[j]=contacts[i+1]; decks[j+1]=contacts[i+2]; decks[j+2]=contacts[i+3];
  }
  // Interpolate distance to both slab ends in metres across each bay.
  for(const b of facades) if(b.decks) {
    const bay=b.prev.distanceTo(b.p)/b.span;
    b.decks.forEach(({left,right,levels,depth},w)=>{
      for(let i=0;i<4;i++) {
        const d=(w+(i===1 || i===2 ? 1 : 0))*bay;
        decks.set([d-left,right-d,levels,depth],4*(b.first+4*w+i));
      }
    });
  }
  g.setAttribute('deck',new T.BufferAttribute(decks,4));
  // Pass the shop interval in window bays even on walls without balcony geometry.
  for(const {b,width,u} of places.shops) {
    const bay=b.prev.distanceTo(b.p)/b.span;
    for(let i=b.first;i<b.first+4*b.pieces;i++) {
      houses[3*i+1]=u/bay;
      houses[3*i+2]=.5*width/bay;
    }
  }
  g.setAttribute('house',new T.Float32BufferAttribute(houses,3));
  const {ortho,mapped,photoSun}=coast.material.uniforms;
  const centre=area.crop;
  const [east,north]=centre??[0,0];
  const frame=new T.Vector3(east-.1*ox,north-.1*oy,0);
  const town={value:null}, townFrame={value:frame};
  Object.assign(coast.material.uniforms,{town,townFrame});
  if (centre) coast.userData.approach=eye=>{
    const z=eye.z-coast.position.z+29;
    if (eye.y>520 || Math.abs(c*eye.x-s*z-frame.x)>320 || Math.abs(-s*eye.x-c*z-frame.y)>320) return;
    coast.userData.approach=null;
    let disposed=false, tile;
    load('land/towns/'+key+'.webp',texture=>{
      if(disposed) return texture.dispose();
      redraw(()=>{
        tile=texture;
        texture.anisotropy=landFilter;
        town.value=texture;
        frame.z=1;
      },texture);
    });
    coast.material.addEventListener('dispose',()=>{disposed=true;tile?.dispose()});
  };
  const material=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{tide,sunDir,directSun,groundDepth,groundVP,sceneTint,ortho,mapped,town,townFrame,photoSun},
    vertexShader:`
      uniform float tide;
      attribute vec4 pigment,deck;
      varying vec3 point; varying vec4 paint,balcony;
      varying vec2 wall,shopRange;
      attribute vec3 house;
      varying float whose;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz-vec3(0.,tide,0.);
        paint=pigment;balcony=deck;wall=uv;whose=floor(house.x*4096.);shopRange=house.yz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:atmosphere+landLight+photoShader+villageMap+`
      uniform vec3 sunDir;
      uniform float directSun, mapped;
      uniform sampler2D ortho;
      varying vec3 point; varying vec4 paint,balcony;
      varying vec2 wall,shopRange;
      varying float whose;
      vec3 woodwork(float x){ return x<.3 ? vec3(.20,.36,.55) : x<.6 ? vec3(.40,.24,.15) : x<.8 ? vec3(.18,.36,.28) : vec3(.62,.63,.62); }
      // Share of a pixel, 2 aa wide, that a strip 2 half_ wide covers, d from its middle.
      vec2 strip(vec2 half_,vec2 d,vec2 aa){ return smoothstep(-aa,aa,d+half_)-smoothstep(-aa,aa,d-half_); }
      float pick(float x){ return fract(sin(x*78.233+floor(whose+.5)*.0761)*43758.5453); }
      float plaster(vec2 p){
        vec2 f=fract(p);
        f=f*f*(3.-2.*f);
        vec4 v=dot(floor(p),vec2(.1031,.1137))+vec4(0.,.1031,.1137,.2168);
        v=fract(v);
        v=fract(v*(v+33.33)*(v+7.13));
        return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
      }
      void main(){
        vec3 n=normalize(cross(dFdx(point),dFdy(point)));
        float visible=visibilityAt(point,n);
        bool surface=shopRange.x< -1.5, cap=surface && abs(shopRange.x+3.)<.5;
        bool roof=surface || abs(n.y)>.5;
        float entry=floor((paint.x+.5)*.5);
        vec3 base=roof ? vec3(.71,.60,.50) : mix(vec3(.54,.51,.47),vec3(.96,.93,.86),paint.x-2.*entry);
        if(!roof) {
          float hue=pick(1.);
          vec3 wash=hue<.48 ? vec3(1.) : hue<.63 ? vec3(1.,.93,.76) : hue<.76 ? vec3(.99,.85,.76) : hue<.87 ? vec3(.77,.90,.98) : vec3(.88,.87,.79);
          base*=wash;
          float band=pick(2.);
          vec3 trimmed=band<.45 ? vec3(.12,.37,.68) : band<.56 ? vec3(.86,.66,.25) : band<.72 ? vec3(.55,.54,.52) : base;
          base=mix(base,trimmed,(1.-smoothstep(.50,.54,paint.a))*step(-.3,paint.a)*step(-8.,paint.g));
          if(paint.g>0.) {
            vec2 at=vec2(dot(point.xz,vec2(-n.z,n.x)),point.y);
            float rain=plaster(at*vec2(3.7,.65)), fleck=plaster(at*16.);
            float stain=(1.-smoothstep(.15,1.5,paint.a+.48*rain))+.65*(1.-smoothstep(.02,.21,wall.y));
            float age=pick(22.);
            base*=1.+(.07+.16*age)*(plaster(at*1.6)-.5)+.10*(fleck-.5)*(1.-smoothstep(.01,.08,fwidth(point.y)))-(.12+.36*age)*rain*stain;
            base*=mix(vec3(1.),vec3(.86,.81,.75),age*age);
          }
        }
        if(surface) {
          if(n.y<0.) n=-n;
          float clay=1.;
          if(paint.z>0.) {
            base=mix(vec3(.75,.395,.245),photoTone(vec3(paint.z,wall)),.72);
          } else if(mapped>0.) {
            vec3 rgb=texture2D(ortho,wall).rgb;
            clay=smoothstep(.04,.16,rgb.r-rgb.g);
            base=mix(vec3(.82,.80,.76),vec3(.75,.395,.245),clay)*clamp(rgb.r+.10,.60,1.);
            vec4 tile=street((wall-.5)*1600.);
            base=mix(base,tile.rgb,tile.a*.72);
            base/=mix(vec3(1.),photoLight(n),.8);
          } else clay=0.;
          if(cap) {
            float run=paint.x/.37, aa=fwidth(run);
            float seam=1.-smoothstep(.035,.08+aa,min(fract(run),1.-fract(run)));
            base*=1.04-.30*seam*(1.-smoothstep(.12,.45,aa))-.28*smoothstep(.29,.5,abs(paint.y-.5));
          } else if(shopRange.x> -2.5) {
            // The cross product in house coordinates gives downhill in
            // plan. Match its sign to the outward normal on either winding.
            vec3 frame=vec3(paint.xy,point.y);
            vec3 dx=dFdx(frame),dy=dFdy(frame);
            vec3 plane=cross(dx,dy);
            if(n.y>.05 && n.y<.9999 && dot(plane.xy,plane.xy)>0.) {
              vec2 fall=sign(plane.z)*normalize(plane.xy);
              mat2 axes=mat2(vec2(fall.y,-fall.x)/.22,fall/(.34*n.y));
              vec2 courses=paint.xy*axes;
              vec2 footprint=abs(dx.xy*axes)+abs(dy.xy*axes);
              vec2 detail=1.-smoothstep(vec2(.15),vec2(.48),footprint);
              float roll=6.283185*courses.x, groove=.5-.5*cos(roll);
              float row=fract(courses.y+.035*cos(roll)*detail.x);
              float lap=1.-smoothstep(.01,.13+footprint.y*.43,row);
              float fired=plaster(floor(courses+vec2(.5,0.))+.5)-.5;
              // Curved clay and a turned-down lip. Only perturb lighting,
              // leaving the shadow projection on the original roof plane.
              vec3 across=normalize(vec3(n.z,0.,-n.x));
              vec3 down=cross(across,n);
              n=normalize(n+clay*(across*.64*sin(roll)*detail.x+
                down*(.38*smoothstep(.83,1.,row)-.07)*detail.y));
              float occlusion=.27*groove*groove*detail.x+.36*lap*detail.y;
              base*=1.+clay*(.10*detail.x-occlusion+.25*fired*detail.x*detail.y);
            }
            if(balcony.z>.5) {
              float dist=length(max(abs(balcony.xy)-.26,vec2(0.)));
              base*=1.-.55*(1.-smoothstep(0.,.43,dist));
            }
          } else {
            // A flat terrace has grout, not barrel tiles, even when its
            // photographed surface is terracotta.
            vec2 p=paint.xy/.46, aa=fwidth(p);
            vec2 joint=strip(vec2(.012),abs(fract(p)-.5),max(aa*.5,vec2(.001)));
            base*=1.-.22*max(joint.x,joint.y)*(1.-smoothstep(.18,.65,max(aa.x,aa.y)));
            if(shopRange.x< -4.5) {
              float edge=min(min(balcony.x,balcony.y),min(balcony.z,shopRange.y));
              base*=1.-.48*(1.-smoothstep(.20,.79,edge));
            }
          }
        } else if(roof && paint.g< -8.5 && paint.g> -9.5) base=vec3(.94,.90,.82);
        vec3 lit=base*daylight((vec3(.49,.53,.59)+.24*abs(n.y))*sceneTint[6],vec3(.76,.65,.52),directSun*(visible*max(0.,dot(n,sunDir))+(roof ? 0. : .17)),n.y,.20,1.);
        if(!surface && roof && paint.g< -8.5 && paint.g> -9.5) lit*=mix(.38,1.,paint.x);
        lit*=mix(.69,1.,smoothstep(-.15,1.35,paint.a));
        if(!roof && paint.g>-8.) {
          vec2 cell=fract(wall), d=abs(cell-.5), width=fwidth(wall);
          vec2 aa=clamp(.5*width,vec2(.005),vec2(.27));
          float far=max(width.x,width.y);
          float detail=1.-smoothstep(.14,.50,far);
          float clearance=paint.g+paint.b*(floor(wall.x)+.5)-.20*abs(paint.b);
          float sill=clearance-3.*(floor(wall.y)+.75);
          float shop=step(.001,shopRange.y)*step(abs(floor(wall.x)+.5-shopRange.x),shopRange.y+.4);
          float row=(1.-shop*step(sill,2.93))*step(.32,sill)*(1.-smoothstep(.42,.88,far));
          float id=floor(wall.x)+17.*floor(wall.y);
          float wide=.14+.055*fract(floor(whose+.5)*.0625);
          // A balcony has glazed doors down to the deck. Compare whole
          // storeys at half steps to tolerate interpolation roundoff.
          float above=step(1.,floor(wall.y))*step(floor(wall.y)-.5,balcony.z);
          float below=step(floor(wall.y)+.5,balcony.z);
          vec2 opening=vec2(d.x,abs(cell.y-.5-.12*below));
          vec2 trim=strip(vec2(wide+.042,.258+.12*below),opening,aa);
          vec2 glazing=strip(vec2(wide,.216+.12*below),opening,aa);
          float pane=glazing.x*glazing.y;
          vec2 bars=strip(vec2(.012,.009),vec2(d.x,abs(cell.y-.40)),aa);
          float mullion=max(bars.x,bars.y*step(.54,pick(8.)));
          float lintel=smoothstep(.23-aa.y,.23+aa.y,d.y);
          vec3 view=normalize(cameraPosition-point);
          float edge=1.-abs(dot(view,n));
          vec3 ray=reflect(-view,n);
          float sky=smoothstep(-.07,.12,ray.y+.025*sin(ray.x*32.));
          vec3 reflection=mix(vec3(.12,.16,.14),vec3(.63,.76,.86),sky)*sceneTint[6];
          vec3 glass=mix(vec3(.035,.052,.066),reflection,.17+.61*edge*edge+.24*pick(id+.6));
          // Drawn curtains leave a different opening in each room. Keep the
          // glass reflection over the linen and soften folds beyond a pixel.
          float drape=pick(id+.8), gap=.02+.11*pick(id+.4);
          float curtain=smoothstep(gap-aa.x,gap+aa.x,abs(cell.x-.5+.14*(drape-.5)))*step(.29,drape);
          float folds=sin(129.*cell.x+3.*drape)*(1.-smoothstep(.012,.05,width.x));
          glass=mix(glass,lit*vec3(.84,.78,.66)*(.86+.14*folds),curtain*.76);
          float shade=1.-smoothstep(.29,.44,cell.y);
          float sillLight=smoothstep(.7-aa.y,.7+aa.y,cell.y-.24*below);
          float reveal=smoothstep(wide-.065,wide,d.x);
          glass*=.83+.31*cell.y-detail*(.34*shade+.30*reveal);
          vec3 joinery=woodwork(pick(3.));
          vec3 surround=lit*mix(vec3(1.),joinery,step(.55,pick(5.)))*(.85+detail*(.52*sillLight-.38*lintel*(1.-sillLight)));
          vec3 window=mix(surround,glass,pane*(1.-.8*detail*mullion));
          // Partially lowered roller blinds and hinged shutters have different frames.
          float blind=pick(id+.3), hinged=step(.41,pick(7.));
          float fully=step(blind,.17);
          float hem=.32+.51*pick(id+.7);
          float roller=(1.-hinged)*step(blind,.59)*(1.-fully);
          float shut=fully+roller*(1.-smoothstep(hem-aa.y,hem+aa.y,cell.y));
          float louvres=cos(183.*cell.y)*(1.-smoothstep(.008,.034,width.y));
          vec3 slats=lit*mix(vec3(.79,.76,.67),joinery,hinged)*(.87+.21*louvres);
          slats*=1.-detail*.37*roller*(1.-smoothstep(.005,.017+aa.y,abs(cell.y-hem)));
          window=mix(window,slats,shut*pane);
          float dusk=1.-smoothstep(.03,.13,sunDir.y);
          window+=vec3(1.15,.74,.36)*(1.-shut)*pane*dusk*step(pick(id+.7),.42)/max(.3,sceneTint[0].x);
          float entrance=(1.-shop)*(1.-step(.5,abs(floor(wall.x)+1.-entry)));
          float door=entrance*step(sill,2.34);
          vec2 shutter=strip(vec2(.074,.228+.12*below),vec2(abs(d.x-wide-.13),opening.y),aa);
          lit=mix(lit,slats,shutter.x*shutter.y*row*(1.-door)*(1.-fully)*hinged);
          lit=mix(lit,window,row*trim.x*trim.y*(1.-door));
          vec3 wood=woodwork(pick(12.));
          // The panel stays level with its stone step even on a hillside.
          float doorY=paint.a+paint.b*(.5-cell.x)-.17*abs(paint.b);
          float leaf=(1.-smoothstep(.145-aa.x,.145+aa.x,d.x))*(1.-smoothstep(2.08,2.14,doorY))*step(.02,doorY);
          float frame=(1.-smoothstep(.185-aa.x,.185+aa.x,d.x))*(1.-smoothstep(2.24,2.30,doorY))*step(.0,doorY);
          vec2 panel=abs(vec2(d.x-.071,fract(doorY*1.5)-.5));
          vec2 inset=strip(vec2(.053,.39),panel,aa*vec2(1.,4.5));
          vec3 oak=lit*wood*(1.-.27*detail*inset.x*inset.y-.35*smoothstep(.11,.15,d.x));
          float light=step(.48,pick(9.))*smoothstep(1.33,1.38,doorY)*(1.-smoothstep(1.93,1.98,doorY))*(1.-smoothstep(.10,.12,d.x));
          oak=mix(oak,glass,light*(1.-bars.x));
          float knob=length(vec2(3.*(cell.x-.60),doorY-1.02));
          oak=mix(oak,vec3(.71,.52,.25),detail*(1.-smoothstep(.03,.065,knob)));
          lit=mix(lit,mix(lit*mix(vec3(.89),joinery,step(.73,pick(5.))),oak,leaf),entrance*frame*(1.-smoothstep(.42,.88,far)));
          float ledge=1.-smoothstep(.01,.048+aa.y,abs(wall.y-.063));
          // Ambient contact persists in overcast light. A deck shades the
          // storey beneath it and a narrow strip just above the floor.
          float edgeOfDeck=min(balcony.x,balcony.y);
          float cover=smoothstep(-.25,.26,edgeOfDeck);
          float soffit=1.-smoothstep(.06,.12+.19*balcony.w,cell.y);
          float floorLine=smoothstep(.86,1.,cell.y);
          lit*=1.-cover*(.51*above*soffit+.32*below*floorLine);
          lit*=1.-.32*(1.-smoothstep(.0,.39,paint.a));
          lit*=1.+detail*(.16*(1.-smoothstep(.015,.054,wall.y))-.53*ledge);
        }
        // Garden objects carry their own RGB in the otherwise unused wall coordinates.
        if(paint.g< -10.5 && paint.z<0.) {
          lit=vec3(paint.x,wall)*daylight((vec3(.49,.53,.59)+.22*n.y)*sceneTint[6],vec3(.76,.65,.52),
              directSun*visible*max(0.,dot(n,sunDir)),n.y,.18,dot(n,sunDir));
          lit*=mix(.58,1.,smoothstep(0.,.7,paint.a));
          if(paint.g< -11.5) {
            // Parallax into a shallow room, with highlights from the street
            // on the outer pane. Keep the warm pendant lights behind the glass.
            vec3 eye=normalize(cameraPosition-point);
            vec2 tangent=normalize(shopRange);
            vec3 pane=vec3(tangent.y,0.,-tangent.x);
            vec3 ray=reflect(-eye,pane);
            float cosine=clamp(abs(dot(pane,eye)),.36,1.);
            vec3 room=point-eye*(2.1/cosine);
            float across=dot(room.xz,tangent);
            float y=paint.a+room.y-point.y;
            float lamp=length(vec2(fract(across*.51)-.5,.58*(y-1.87)));
            float glint=1.-smoothstep(.015,.072,lamp);
            float wood=plaster(vec2(across*1.7,y*.7));
            vec3 inside=lit*(.63+.36*wood)+vec3(.11,.072,.042)*(.6+.45*wood);
            // Wood counter, shelves and pendant lights behind the partition.
            float bay=abs(fract(across*.56)-.5);
            float beam=smoothstep(.46,.49,bay);
            inside*=1.-.64*beam;
            float shelf=1.-smoothstep(.015,.045,min(abs(y-1.37),abs(y-1.69)));
            inside+=vec3(.16,.092,.043)*shelf*(1.-beam);
            float counter=1.-smoothstep(.96,1.,y);
            inside=mix(inside,vec3(.19,.115,.075)*(.52+.48*wood),counter);
            inside+=vec3(.34,.26,.15)*(1.-smoothstep(.02,.055,abs(y-.98)));
            inside+=vec3(1.,.73,.40)*(.73*glint+.18*(1.-smoothstep(.03,.21,lamp)));
            float sky=smoothstep(-.13,.16,ray.y+.055*sin(ray.x*18.));
            vec3 reflected=mix(vec3(.32,.30,.23),vec3(.76,.87,.96),sky)*sceneTint[6];
            lit=mix(inside,reflected,.25+.65*pow(1.-cosine,3.));
          }
        } else if(paint.g< -9.5 && paint.z<0.) {
          float stripe=.5+.5*cos(6.283185*wall.x)*(1.-smoothstep(.17,.50,fwidth(wall.x)));
          lit=daylight(vec3(.54,.56,.60)*sceneTint[6],vec3(.76,.65,.52),directSun*visible*max(0.,dot(n,sunDir)),n.y,.20,1.)
             *mix(woodwork(pick(3.)),vec3(.94,.90,.78),smoothstep(.24,.72,stripe));
        }
        gl_FragColor=vec4(air(lit,point,1.),1.);
      }`
  });
  const rooftop=yield* indexHeights(g,survey.cell_m/4);
  coast.geometry.userData.rooftop=rooftop;
  // From here on height() includes the roofs. ground() below has the roads but no roofs.
  coast.geometry.userData.height=(x,z)=>Math.max(h(x,z),rooftop(x,z));
  const buildings=new T.Mesh(g,material);
  coast.userData.roofs=g;
  buildings.name='buildings';
  coast.add(buildings);
  const streets=yield* pavedRoads(T,coast.geometry.userData.streets,h,light);
  if (!streets) return;
  streets.name='streets';
  coast.add(streets);
  const paving=yield* indexHeights(streets.geometry,8), {ground}=coast.geometry.userData;
  coast.geometry.userData.ground=(x,z)=>Math.max(ground(x,z),paving(x,z));
  const asphalt=yield* indexHeights({attributes:streets.geometry.attributes,index:{array:streets.geometry.userData.asphalt}},8);
  coast.geometry.userData.paved=(x,z)=>asphalt(x,z)>-Infinity;
}
function plainHip(ring,size,house) {
  if (ring.length!==4 || size>7 || house>.72) return null;
  const long=ring[0].distanceTo(ring[1])>=ring[1].distanceTo(ring[2]) ? 0 : 1, at=i=>ring[(i+long)%4];
  const width=.5*(at(1).distanceTo(at(2))+at(3).distanceTo(at(0))), length=.5*(at(0).distanceTo(at(1))+at(2).distanceTo(at(3)));
  if (width<4 || width>15 || length>40) return null;
  for (let i=0;i<4;i++) {
    const a=at(i), b=at(i+1), c=at(i+2), u=b.clone().sub(a).normalize(), v=c.clone().sub(b).normalize();
    if (Math.abs(u.dot(v))>.25) return null;
  }
  const inset=Math.min(.49,.5*width/length), rise=Math.min(1.8,.17*width);
  const from=at(3).clone().lerp(at(0),.5), to=at(1).clone().lerp(at(2),.5);
  const a=from.clone().lerp(to,inset), b=to.clone().lerp(from,inset), id=i=>(i+long)%4;
  return [[[a.x,a.y,rise],[b.x,b.y,rise]],[id(0),id(1),5,id(0),5,4,id(1),id(2),5,id(2),id(3),4,id(2),4,5,id(3),id(0),4],
    [172+26*hashed(house),134+20*hashed(house+1),113+18*hashed(house+2)]];
}

// Draws the rocks as a height map, a byte for -3.1 to 2 m. The water shader decodes it as r*5.1-3.1.
function* rockContact(texture, geometry, bearing, start, cx=0, cz=-29, span=survey.cell_m*survey.n) {
  const {width:n,data}=texture.image, scale=n/span;
  const c=scale*Math.cos(bearing),s=scale*Math.sin(bearing),mid=(n-1)/2;
  const {position}=geometry.attributes, indices=geometry.index.array;
  const u=i=>mid+c*(position.getX(i)-cx)-s*(position.getZ(i)-cz);
  const v=i=>mid-s*(position.getX(i)-cx)-c*(position.getZ(i)-cz);
  data.fill(0);
  let xMin=n,xMax=0,yMin=n,yMax=0;
  for(let i=start;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],d=indices[i+2];
    const x=u(a),y=v(a),bx=u(b)-x,by=v(b)-y,dx=u(d)-x,dy=v(d)-y;
    const det=bx*dy-by*dx;
    if(Math.abs(det)<1e-6) continue;
    const h=position.getY(a),hb=position.getY(b)-h,hd=position.getY(d)-h;
    const x0=Math.max(1,Math.ceil(x+Math.min(0,bx,dx))),x1=Math.min(n-2,x+Math.max(0,bx,dx));
    const y0=Math.max(1,Math.ceil(y+Math.min(0,by,dy))),y1=Math.min(n-2,y+Math.max(0,by,dy));
    for(let j=y0;j<=y1;j++) for(let l=x0;l<=x1;l++){
      const t=((l-x)*dy-(j-y)*dx)/det,r=((j-y)*bx-(l-x)*by)/det;
      if(t>=0 && r>=0 && t+r<=1){
        const q=j*n+l;
        xMin=Math.min(xMin,l); xMax=Math.max(xMax,l);
        yMin=Math.min(yMin,j); yMax=Math.max(yMax,j);
        data[q]=Math.min(255,Math.max(data[q],155+Math.round(50*(h+t*hb+r*hd))));
      }
    }
  }
  const left=Math.max(1,xMin-7),right=Math.min(n-2,xMax+7);
  const first=Math.max(1,yMin-7),last=Math.min(n-2,yMax+7);
  for(const step of [1,-1]) {
    yield;
    for(let y=first;y<=last;y++) {
      const row=(step>0 ? y : first+last-y)*n;
      for(let x=left;x<=right;x++) {
        const i=row+(step>0 ? x : left+right-x),j=i-n*step;
        data[i]=Math.max(data[i],Math.max(data[i-step],data[j])-39,Math.max(data[j-1],data[j+1])-55);
      }
    }
  }
  texture.needsUpdate=true;
}

function surveyedStack(vertices,indices,grid,add){
  const {x,y,dx,dy,n,dm}=grid, first=vertices.length/3;
  for(let i=0;i<dm.length;i++){
    const k=first+i;
    add(x+dx*(i%n),.1*(dm[i]??-24),y+dy*Math.floor(i/n));
    if(i<n || i%n===0 || dm[i]===null || dm[i-1]===null || dm[i-n]===null || dm[i-n-1]===null) continue;
    indices.push(k-n-1,k-n,k-1,k-1,k-n,k);
  }
}

function raisedStack(vertices,indices,{outline,east,north,height,foot,needle},add) {
  const upper=needle ? outline.map((p,i)=>p.map((x,k)=>
    .68*x+.16*(outline[(i+1)%outline.length][k]+outline[(i+outline.length-1)%outline.length][k]))) : outline;
  const rim=[],crown=[];
  for(let i=0;i<outline.length;i++){
    const a=outline[i], b=outline[(i+1)%outline.length];
    const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1]));
    for(let j=0;j<n;j++){
      for (const [line,row] of [[outline,rim],[upper,crown]]) {
        const u=line[i],v=line[(i+1)%line.length];
        row.push([u[0]+(v[0]-u[0])*j/n-east,u[1]+(v[1]-u[1])*j/n-north]);
      }
    }
  }
  const radii=needle ? [1.15,1,.78,.60,.57,.55,.53,.49,.43,.32,.19,.09]:[1.08,1,.97,.99,.94,.91,.80,.65,.51,.36,.21,.1];
  const levels=needle ? [0,0,.13,.21,.28,.41,.58,.72,.86,.95,.98,1]:[0,0,.17,.29,.54,.74,.93,1,1,1,1,1];
  const m=rim.length;
  for(let j=0;j<radii.length;j++){
    const start=vertices.length/3;
    for(let i=0;i<m;i++){
      const [ex,ny]=(j<2 ? rim : crown)[i], a=2*Math.PI*i/m;
      const cut=Math.max(0,Math.cos(13*a+1.2*Math.sin(5*a)))**6;
      const seam=.53*Math.sin(7*a)+.28*Math.cos(22*a)+.2*Math.sin(31*a)-1.13*cut;
      const r=j<2 ? radii[j] : Math.min(1,radii[j]*(1.+(.042+.055*levels[j])*seam+.021*Math.sin(i*2.57+j*1.8)));
      const dx=ex*r, dy=ny*r, x=east+dx,y=north+dy;
      const fissure=Math.max(0,Math.sin(dx*1.94-.52*dy+.36*Math.sin(dy)))**8;
      const cap=needle ? 1 : .61+.39*Math.exp(-((dx+9)**2+(dy-1.4)**2)/33);
      const wall=needle ? 1 : Math.max(0,Math.min(1,(r-.57)*4));
      const rough=.24*Math.sin(dx*.8+dy*.35)-.45*fissure+wall*(.48*seam+.19*Math.sin(i*1.8+j*2.41));
      const h=j===0 ? foot : j===1 ? 0 : Math.max(.1,Math.min(height,height*cap*levels[j]+rough*Math.min(1,r*3)));
      add(x,h,y);
      if(j){
        const u=start+i,v=start+(i+1)%m;
        indices.push(u-m,u,v-m,v-m,u,v);
      }
    }
  }
  const tip=vertices.length/3;
  add(east,(needle ? 1 : .61)*height,north);
  for(let i=0;i<m;i++)indices.push(tip-m+i,tip,tip-m+(i+1)%m);
}

const grain3=`
      vec3 grain3(vec3 p,vec3 weight){
        p/=256.;
        vec3 c=vec3(0.), w=max(vec3(0.),weight-.02);
        w/=w.x+w.y+w.z;
        if(w.x>0.) c+=texture2D(grain,p.zy).rgb*w.x;
        if(w.y>0.) c+=texture2D(grain,p.xz).rgb*w.y;
        if(w.z>0.) c+=texture2D(grain,p.xy).rgb*w.z;
        return c;
      }
`;

// Rock textures, shared with the coast view. Needs bed, slope, point, schist, grain and grain3().
const rockLayers=`
        vec3 base=gl_FrontFacing ? slope : -slope;
        vec3 w=base*base;
        w*=w;
        w=(w+.0001)/(dot(w,vec3(1.))+.0003);
        vec3 macro=texture2D(grain,bed.xz/(256.*12.)).rgb;
        vec3 ledge=grain3(vec3(bed.x-.52*schist*bed.y,bed.y,bed.z)*vec3(.34,.12,.34),w);
        vec3 chips=grain3(bed*vec3(.92,.56,.92),w);
        vec3 grit=grain3(bed*7.3,w);
        float seam=bed.y+dot(bed.xz,vec2(.09,.035))+
                   schist*(bed.x*.75-bed.z*.52)+1.08*macro.g+1.24*ledge.g+.31*chips.g+.106*grit.r;
        vec2 run=.73*bed.xz+1.46*ledge.br+.64*chips.br;
        float rise=2.1*seam+.51*chips.b;
        float strata=mix(texture2D(grain,vec2(run.x,rise)/256.).r,
                         texture2D(grain,vec2(run.y,rise)/256.).r,w.x+.5*w.y);
        float cleft=1.-smoothstep(.25,.50,ledge.r+.42*(chips.r-.5));
        float fissure=1.-smoothstep(.20,.46,.65*chips.r+.35*strata);
        float dryEdge=point.y+.18*(chips.g-.5);
        float wet=1.-smoothstep(.05,1.3,dryEdge);
        float up=abs(base.y);
`;

const rockWear=`
        float relief=.36*macro.b+.53*chips.g+.18*strata+.21*grit.g+.66*ledge.g-.51*fissure-.34*cleft;
        rock*=max(.17,1.+(.88+.24*schist-.32*stone)*(relief-.97));
        vec2 seamXY=bed.xz+bed.y*vec2(.19,-.32);
        float joint=abs(sin(.84*seamXY.x+.54*seamXY.y+2.4*macro.r+1.06*chips.b+.42*grit.g));
        float gouge=1.-smoothstep(.06,.36,joint);
        float band=smoothstep(.14,.47,strata+.28*(grit.g-.5));
        rock*=mix(.83,1.04,band)*(1.-.075*gouge-.44*wet);
        rock*=1.-stone*(.18+.22*gouge+.21*fissure+.26*(1.-smoothstep(0.,3.,point.y)))*(1.-.55*outcrop);
        rock*=1.+stone*(.29*(grit.b-.5)+.32*(chips.r-.5)+.28*(strata-.5));
`;

function tonelStack(spot) {
  const lion=spot.rocks.find(r=>r.way===1225213842);
  if (!lion) return;
  const outline=lion.points.slice(0,-1);
  const [east,north]=[0,1].map(i=>outline.reduce((sum,p)=>sum+p[i],0)/outline.length);
  const rock=survey.rocks[spot.id].find(r=>Math.hypot(r.xy[0]-east,r.xy[1]-north)<survey.cell_m);
  if (rock) return {outline,east,north,rock,height:rock.top,foot:rock.foot??-3};
}

const sandSetbacks=[0,12,4,0,8,16,0,4,12,0,8,4,16,0];
const partySize=5, beachCapacity=sandSetbacks.length*partySize;
// Use the first aerial pass so a sharper image arriving later cannot move
// the trees. Several neighbouring green samples favour stands over isolated
// dark pixels. Walk the grid in a coprime stride to spread a limited budget.
function woodlandSites({soil,rooftop,paved},pixels,{x:c,y:s},exposed,sites) {
  const random=seeded(713), used=new Uint8Array(320*320);
  // Two rings catch both nearby walls and the outer sprays of wide crowns.
  const rings=Array.from({length:24},(_,j)=>{
    const a=j*Math.PI/6,r=j<12 ? 4 : 8;
    return [r*Math.cos(a),r*Math.sin(a)];
  });
  const green=i=>{
    const j=i*4, g=pixels[j+1];
    return g>21 && g<112 && g-pixels[j+2]>(exposed ? 4 : 2) && g-pixels[j]>-4 && pixels[j+3]>235;
  };
  let n=0;
  for(let i=0,k=0;i<used.length && n<sites.length/4;i++,k=(k+39119)%used.length) {
    const u=k%320,v=Math.floor(k/320);
    if(u<3 || u>316 || v<3 || v>316 || !green(k) || used[k]) continue;
    let cover=0;
    for(const d of [-321,-320,-319,-1,1,319,320,321]) if(green(k+d)) cover++;
    if(cover<(exposed ? 5 : 2)) continue;
    const east=5*(u-160+random()), south=5*(v-160+random());
    const x=c*east+s*south,z=c*south-s*east-29;
    if(Math.max(Math.abs(x),Math.abs(z+29))>735) continue;
    const y=soil(x,z);
    if(!(y>4.5)) continue;
    const size=(.58+.057*cover+.46*random())*(exposed ? .68 : 1);
    // Keep the whole crown out of walls, even on a diagonal. A canopy
    // may overhang paving, but the trunk needs clear, gently sloping soil.
    let clear=true;
    for(const [dx,dz] of [[0,0],[3,0],[-3,0],[0,3],[0,-3]]) {
      const a=x+dx,b=z+dz;
      if(!(Math.abs(soil(a,b)-y)<1.25) || paved?.(a,b) || rooftop?.(a,b)>-Infinity) { clear=false; break; }
    }
    if(clear && rooftop) for(const [dx,dz] of rings) {
      if(rooftop(x+size*dx,z+size*dz)>-Infinity) { clear=false; break; }
    }
    if(!clear) continue;
    sites.set([x,y,z,size],4*n++);
    for(const d of [-320,-1,1,320]) used[k+d]=1;
  }
  return n;
}

// Forked trunks under overlapping sprays. Each tree has its own lean, crown
// proportions and orientation, including when viewed from above.
function woodland(T,land,fine,exposed) {
  const geometry=new T.InstancedBufferGeometry(), xyz=[], uv=[], indices=[];
  const random=seeded(387), V=T.Vector3;
  function quad(origin,right,up,wood) {
    const base=xyz.length/3;
    for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      xyz.push(...origin.clone().addScaledVector(right,a).addScaledVector(up,b).toArray());
      uv.push(wood ? -1 : .5+.5*a,.5+.5*b);
    }
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  function branch(from,to,radius) {
    const mid=from.clone().lerp(to,.5), up=to.clone().sub(mid);
    const side=new V(1,0,0).cross(up).normalize();
    quad(mid,side.clone().multiplyScalar(radius),up,true);
    quad(mid,side.cross(up).setLength(radius),up,true);
  }
  const fork=new V(.14,2.6,0);
  branch(new V(0,-.34,0),fork,.17);
  for(let j=0;j<9;j++) {
    const turn=j*2.4, r=2.55*Math.sqrt(j/9), top=new V(.46+r*Math.cos(turn),6.3-.17*r*r+.53*random(),r*Math.sin(turn));
    branch(fork,top,.076);
    for(let k=0;k<3;k++) {
      const a=turn+k*2.09, side=new V(Math.cos(a),0,Math.sin(a)), rise=new V(-Math.sin(a),.78,Math.cos(a));
      const centre=top.clone().addScaledVector(side,.42);
      quad(centre,side.multiplyScalar(2.05),rise.multiplyScalar(1.54),false);
    }
  }
  const sites=new T.InstancedBufferAttribute(new Float32Array(4*(fine ? 2300 : 1250)),4);
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('tree',sites);
  geometry.setIndex(indices);
  geometry.instanceCount=0;
  const local=land.material.uniforms;
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{...local,needles:{value:scrub.twig}},side:T.DoubleSide,alphaToCoverage:true,
    vertexShader:`
      attribute vec4 tree;
      uniform float tide;
      varying vec3 point,normalTree,tint;
      varying vec2 mark;
      void main(){
        float seed=fract(tree.w*57.), a=seed*6.283;
        vec3 p=position;
        float broad=.72+.55*fract(tree.w*113.);
        p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz*broad;
        p.x+=p.y*(seed-.5)*.26;
        // Low spreading juveniles among taller, open umbrella crowns.
        float lift=fract(tree.w*83.);
        p.y+=smoothstep(0.,3.,p.y)*(2.65*lift-2.1);
        p.y+=smoothstep(3.,5.,p.y)*.36*sin(dot(p.xz,vec2(.9,.65))+a);
        p.y*=.92+.17*fract(tree.w*91.);
        point=(modelMatrix*vec4(tree.xyz+tree.w*p,1.)).xyz-vec3(0.,tide,0.);
        normalTree=vec3(p.x*.37,position.y-5.3,p.z*.37);
        mark=uv;
        tint=mix(vec3(.11,.18,.092),vec3(.27,.31,.14),fract(tree.w*31.));
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,fragmentShader:uplandAir+light+landLight+`
      uniform sampler2D needles;
      varying vec3 point,normalTree,tint;
      varying vec2 mark;
      void main(){
        bool wood=mark.x<0.;
        vec4 spray=texture2D(needles,.5*mark);
        float core=1.-smoothstep(.065,.145,dot(mark-.5,mark-.5));
        float alpha=wood ? 1. : max(core,smoothstep(.19,.56,spray.a));
        if(alpha<.08) discard;
        vec3 n=wood ? vec3(0.,.2,.98) : normalize(normalTree+vec3(.1,.22,.07));
        float facing=dot(n,sunDir);
        float sun=directSun*visibilityAt(point,n)*max(0.,facing);
        vec3 colour=wood ? vec3(.24,.18,.12) : tint*(.64+.85*spray.r)*(.89+.28*n.y);
        colour*=daylight(vec3(.59,.64,.71)*sceneTint[6],vec3(.81,.76,.58),sun,n.y,.12,facing);
        gl_FragColor=vec4(hillAir(colour,point,1.),alpha);
      }`
  }));
  mesh.name='woodland';
  mesh.layers.set(1);
  mesh.frustumCulled=false;
  land.add(mesh);
  land.userData.surveyCover=photo=>{
    const pixels=coverPixels(photo);
    if(!pixels) return;
    const beach=local.sandMap.value;
    beachMask(land.geometry.userData,pixels,local.bedFrame.value,beach.image.data);
    beach.needsUpdate=true;
    const n=geometry.instanceCount=woodlandSites(land.geometry.userData,pixels,local.bedFrame.value,exposed,sites.array);
    sites.needsUpdate=true;
    // Stamp contact shade into the same ground map as the nearby scrub.
    const roots=local.roots.value, {width,data}=roots.image, scale=width/1152;
    for(let i=0;i<n;i++) {
      const u=width*.5+sites.getX(i)*scale,v=width*.5+(sites.getZ(i)+29)*scale, r=4.5*sites.getW(i)*scale;
      for(let y=Math.max(0,Math.floor(v-r));y<Math.min(width,v+r);y++)
        for(let x=Math.max(0,Math.floor(u-r));x<Math.min(width,u+r);x++) {
          const j=y*width+x;
          data[j]=Math.max(data[j],255*(1-((x-u)**2+(y-v)**2)/(r*r)));
        }
    }
    roots.needsUpdate=true;
    delete land.userData.surveyCover;
  };
}

// Trace dry sand inland from the tidal strip on the 5 m photo grid.
// An isolated dark cell surrounded by sand is often a parasol or towel.
// Neither those holes nor a sharpening pass should change the material.
function beachMask({soil,paved,rooftop},pixels,{x:c,y:s},mask) {
  const n=320, stride=mask.length/(n*n), warm=new Uint8Array(n*n), queue=new Uint32Array(n*n);
  let end=0;
  for(let i=0;i<warm.length;i++) {
    const j=i*4;
    if(pixels[j]>143 && pixels[j+1]>115 && pixels[j]-pixels[j+2]>15 && pixels[j+3]>235) warm[i]=1;
  }
  const open=new Uint8Array(n*n);
  for(let v=1;v<n-1;v++) for(let u=1;u<n-1;u++) {
    const i=v*n+u;
    if(!warm[i]) {
      if(pixels[4*i+3]<236) continue;
      const near=warm[i-1]+warm[i+1]+warm[i-n]+warm[i+n]+warm[i-n-1]+warm[i-n+1]+warm[i+n-1]+warm[i+n+1];
      if(near<5) continue;
    }
    const east=(u-159.5)*5,south=(v-159.5)*5,x=c*east+s*south,z=c*south-s*east-29;
    const y=soil(x,z);
    if(!(y>-.6 && y<6.8) || paved?.(x,z) || rooftop?.(x,z)>-Infinity) continue;
    if(y<=2.35) {
      queue[end++]=i;
      mask[i*stride]=255;
    } else open[i]=1;
  }
  for(let j=0;j<end;j++) {
    const i=queue[j];
    for(const k of [i-1,i+1,i-n,i+n]) if(open[k]) {
      open[k]=0;
      mask[k*stride]=255;
      queue[end++]=k;
    }
  }
}

// A common 5 m grid for the beach and tree surveys.
function coverPixels(photo) {
  let pixels=photo.userData.cover;
  if (!pixels) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=320;
    const ctx=canvas.getContext('2d');
    if(!ctx) return null;
    if(!photo.flipY) { ctx.translate(0,320); ctx.scale(1,-1); }
    ctx.drawImage(photo.image,0,0,320,320);
    pixels=photo.userData.cover=ctx.getImageData(0,0,320,320).data;
  }
  return pixels;
}
// Finds places for the groups: dry, level, and sand coloured in the aerial photo (5 m per pixel).
function sandPaths(coast,photo,{edgeProfile,tide,bedFrame}) {
  const pixels=coverPixels(photo);
  if(!pixels) return [];
  const {x:c,y:s}=bedFrame.value, h=coast.geometry.userData.height;
  function dry(x,z,y) {
    if(!(y>Math.max(.65,tide.value+.60) && y<4.25)) return false;
    const u=160+Math.floor((c*x-s*(z+29))/5), v=160+Math.floor((s*x+c*(z+29))/5);
    const i=4*(v*320+u);
    return pixels[i]>153 && pixels[i+1]>130 && pixels[i]-pixels[i+2]>20 && pixels[i+3]>235;
  }
  const edge=edgeProfile.value.image.data;
  // Waterline z as packed by traceProfiles(): two bytes, steps of 1/32 m, shifted by 800 m.
  const shore=i=>(edge[i]*256+edge[i+1])/32-800;
  const paths=[];
  for(let j=0;j<110 && paths.length<sandSetbacks.length;j++) {
    const col=Math.ceil(j/2)*(j%2 ? -1 : 1), i=4*((profileSize-1)/2+col);
    if(!edge[i+2] || edge[i+2]>200 || !edge[i-2] || !edge[i+6]) continue;
    const x=col*lateralStep-coast.position.x, slope=(shore(i+4)-shore(i-4))/(2*lateralStep);
    const spacing=11+Math.min(3,paths.length);
    if(Math.abs(slope)>1 || paths.some(p=>Math.abs(p.x-x)<spacing)) continue;
    let limit=159, slot=null;
    for(let d=23;d<=limit;d+=4) {
      const z=shore(i)+d-coast.position.z;
      const level=h(x,z);
      if(!(level>tide.value-.15 && level<4.25)) break;
      if(!dry(x,z,level)) continue;
      let ok=true;
      for(let a=-5;a<=5 && ok;a++) for(const b of [-1,0,1]) {
        const u=x+a,v=z+slope*a+b,y=h(u,v);
        if(!dry(u,v,y) || Math.hypot(h(u+.4,v)-y,h(u,v+.4)-y)>.064) ok=false;
      }
      if(ok){
        if(!slot) limit=Math.min(limit,d+sandSetbacks[paths.length]);
        slot={x,z,slope};
      }
    }
    if(slot) paths.push(slot);
  }
  return paths;
}

// People on the sand, built from ellipsoids. Also fills the uniform figures for shadows and reflections.
function beachgoers(T,group,{tide,sunDir,directSun,groundDepth,groundVP,sceneTint,clock,edgeProfile,bedFrame}) {
  const material=new T.ShaderMaterial({
    uniforms:{sunDir,directSun,groundDepth,groundVP,sceneTint},
    vertexShader:`
      varying vec3 point,shade,axis;
      void main(){
        point=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        mat3 m=mat3(instanceMatrix);
        axis=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
        shade=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:atmosphere+landLight+`
      uniform vec3 sunDir;
      uniform float directSun;
      varying vec3 point,shade,axis;
      void main(){
        vec3 n=normalize(axis);
        float sun=visibilityAt(point,n)*directSun*max(0.,dot(n,sunDir));
        gl_FragColor=vec4(air(shade*daylight((vec3(.58,.61,.66)+.14*n.y)*sceneTint[6],vec3(.72,.63,.50),sun,n.y,.40,dot(n,sunDir)),point,1.),1.);
      }`
  });
  const mesh=new T.InstancedMesh(new T.SphereGeometry(1,8,6),material,beachCapacity*21);
  mesh.setColorAt(0,new T.Color());
  mesh.frustumCulled=false;
  mesh.visible=false;
  mesh.name='beach';
  group.add(mesh);
  const bone=new T.Object3D(), up=new T.Vector3(0,1,0);
  const coat=[0x8f5a43,0x47606f,0xb9a98a,0x55685e,0x6b4549,0x4a4e52,0x72878c,0xc6c0b4,0x927549,0x3f3d47];
  const pants=[0x273643,0x574838,0x394860], complexions=[0xa27d67,0x8d6951,0x7f5d48,0x9c795f,0x674b3d];
  const tint=new T.Color();
  function part(p,a,b,c,colour) {
    bone.position.copy(p);
    bone.scale.set(a,b,c);
    bone.updateMatrix();
    mesh.setMatrixAt(mesh.count,bone.matrix);
    mesh.setColorAt(mesh.count++,tint.setHex(colour,T.LinearSRGBColorSpace));
  }
  function link(a,b,r,colour) {
    bone.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
    part(a.clone().lerp(b,.5),r,.5*a.distanceTo(b)+r*.77,r,colour);
  }
  let paths=[], version=-1;
  const plan=(coast,photo)=>{
    if(!photo || version===edgeProfile.value.version) return;
    paths=sandPaths(coast,photo,{edgeProfile,tide,bedFrame});
    version=edgeProfile.value.version;
  };
  const frustum=new T.Frustum(), clip=new T.Matrix4(), body=new T.Sphere(new T.Vector3(),1.8);
  const place=(coast,photo,camera,seed,covered=null)=>{
    const eye=camera.position;
    mesh.visible=false;
    const contacts=coast.material.uniforms.figures.value;
    for(const p of contacts) p.w=0;
    if(!photo || sunDir.value.y<=0 || eye.y>320) return;
    plan(coast,photo);
    mesh.position.copy(coast.position);
    mesh.position.y-=tide.value;
    mesh.count=0;
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const ground=coast.geometry.userData.height, time=clock.value;
    for(const [group,path] of paths.entries()) {
      if(Math.hypot(path.x+mesh.position.x-eye.x,path.z+mesh.position.z-eye.z)>350) continue;
      const seated=group%5===1 || group%5===4, standing=group%5===2;
      const u=.21*time+(seed%13)*.47+group*1.39;
      const range=4.6/Math.hypot(1,path.slope);
      const resting=seated || standing;
      if(covered && [-1,0,1].some(way=>{
        const x=path.x+way*(resting ? 1.4 : range), z=path.z+way*(resting ? 0 : path.slope*range);
        return covered(x+mesh.position.x,ground(x,z)+mesh.position.y,z+mesh.position.z);
      })) continue;
      const count=resting ? 3+(seed+group)%3 : 2+(seed+group)%2;
      for(let i=0;i<count;i++){
        const across=i-(count-1)*.5, angle=i*2*Math.PI/count+.37*group;
        const run=standing ? .89*Math.sin(angle) : seated ? 1.13*across : range*Math.sin(u);
        const inset=standing ? .89*Math.cos(angle) : seated ? .32*Math.cos(angle) : across*.91;
        const x=path.x+run, z=path.z+path.slope*run+inset;
        const y=ground(x,z), speed=Math.cos(u);
        const yaw=resting ? Math.PI+(standing ? angle : .23*across+.28*path.slope) : Math.atan2(speed,.085+path.slope*speed);
        const c=Math.cos(yaw),s=Math.sin(yaw);
        const p=(a,b,d)=>new T.Vector3(x+c*a+s*d,y+b,z+c*d-s*a);
        const duration=1.23-.08*i, cycle=time/duration+.2*i;
        const step=2*Math.PI*cycle, stride=resting ? 0 : Math.abs(speed);
        const hip=seated ? .135 : .87-.03*(i%3)+.018*Math.cos(2*step)*stride;
        contacts[group*partySize+i].set(x,y,z,hip+.84);
        body.center.set(x,y+.9,z).add(mesh.position);
        if(!frustum.intersectsSphere(body)) continue;
        const id=seed+group*partySize+i, chest=hip+.35, skin=complexions[id%complexions.length];
        const shirt=coat[id%coat.length], trousers=pants[id%pants.length], hair=id%3===1 ? 0x795335 : 0x352620;
        bone.rotation.set(0,yaw,0);
        part(p(0,hip,0),.175,.14,.137,trousers);
        part(p(0,hip+.285,.025),.20,.354,.144,shirt);
        part(p(0,hip+.58,.055),.067,.115,.065,skin);
        part(p(0,hip+.72,.073),.105,.134,.112,skin);
        part(p(0,hip+.79,.05),.11,.083,.119,hair);
        if(i) part(p(0,hip+.737,-.055),.073,.087,.065,hair);
        part(p(0,hip+.707,.182),.019,.028,.024,skin);
        for(const side of [-1,1]){
          bone.rotation.set(0,yaw,0);
          part(p(.039*side,hip+.737,.173),.014,.009,.012,hair);
          const swing=side*Math.cos(step)*stride, stretch=seated && i && side>0;
          const ankle=p(.098*side,0,seated ? (stretch ? .8 : .61) : 0);
          let lift=0;
          if(!resting) {
            const phase=T.MathUtils.euclideanModulo(cycle+(side<0 ? .5 : 0),1);
            const at=u+(.25-phase)*duration*.21;
            const advance=T.MathUtils.smoothstep(phase,.5,1);
            const dx=range*T.MathUtils.lerp(Math.sin(at),Math.sin(at+duration*.21),advance)-run;
            ankle.x+=dx;
            ankle.z+=path.slope*dx;
            lift=.105*stride*Math.sin(advance*Math.PI);
          }
          ankle.y=ground(ankle.x,ankle.z)+.048+lift;
          const knee=p(.13*side,seated ? (stretch ? .21 : .41) : hip*.55,seated ? (stretch ? .41 : .33) : .063+.16*swing+lift);
          link(p(.10*side,hip,0),knee,.087,trousers);
          link(knee,ankle,.062,trousers);
          bone.rotation.set(0,yaw,0);
          part(ankle,.058,.05,.13,0x28282b);
          const arm=p(.222*side,chest-.09,seated ? (stretch ? -.14 : .28) : -.10*swing);
          const hand=p(.196*side,seated ? (stretch ? .06 : .445) : hip-.115,seated ? (stretch ? -.23 : .49) : .125-.24*swing);
          if(standing && i===group%count && side===1){
            const gesture=.5+.5*Math.sin(7*u+3*i);
            hand.y+=.29+.19*gesture;
            hand.x+=s*(.18+.07*gesture);
            hand.z+=c*(.18+.07*gesture);
          }
          if(stretch) hand.y=ground(hand.x,hand.z)+.045;
          link(p(.162*side,chest+.092,.04),arm,.073,shirt);
          link(arm,hand,.057,shirt);
          part(hand,.045,.068,.043,skin);
        }
      }
    }
    if(!mesh.count) return;
    mesh.visible=true;
    mesh.instanceMatrix.needsUpdate=true;
    mesh.instanceColor.needsUpdate=true;
  };
  return Object.assign(place,{plan});
}

// Sun in each aerial photo: azimuth, elevation in degrees, share of sky light. Used to remove its shading.
const photoSun={"arrifana":[220,35,1.3],"arrifana-point":[210,35,2.0],"vale-figueira":[230,35,1.3],"carrapateira-left":[150,35,2.0],"amado":[120,50,1.3],"cordoama":[100,70,1.3],"ponta-ruiva":[100,55,2.0],"telheiro":[170,60,0.6],"beliche":[230,40,0.6],"tonel":[220,55,0.15],"mareta":[220,55,0.15],"martinhal":[190,40,0.15],"barranco":[200,35,2.0],"ingrina":[200,35,0.9],"zavial-point":[190,35,0.9],"zavial-beach":[190,35,0.9],"salema":[210,45,0.25],"cabanas-velhas":[210,35,0.25],"burgau":[210,35,0.9],"luz-beach":[200,40,0.15],"porto-de-mos":[200,35,0.25],"vau":[230,35,0.25],"praia-da-rocha":[240,50,0.15]};
// The land of a beach. Seen from the sand x runs right and -z out to sea. The map pin lies at z=-29.
function* headlands(T, spot, grain, reef, {rockBed,tide,sunDir,directSun,groundDepth,groundVP,bedFrame,sceneTint,clock,omega,k,face,incidence,rockTile,rockSlope,cliffScan,cliffNormal,scanReady,soilScan,soilNormal,soilReady,foamTile,
                                          slopeTile,skySun,windVelocity,cloudBias,shoreMatrix,shoreWeight,shoreMirror},fine=false) {
  reef.set(0,0,0);
  const vertices = [], indices = [];
  const bearing = spot.facing*Math.PI/180, c = Math.cos(bearing), s = Math.sin(bearing);
  const {n,cell_m:step} = survey, ground = survey.beaches[spot.id], mid = (n-1)/2;
  for (let row=0;row<n;row++) {
    for (let col=0;col<n;col++) {
      const i = row*n+col, east = (col-mid)*step, north = (row-mid)*step;
      vertices.push(c*east-s*north,ground[i]*.1,-29-s*east-c*north);
      if (row<n-1 && col<n-1) indices.push(i,i+1,i+n,i+1,i+n+1,i+n);
    }
  }
  const stacks=[];
  const lion=tonelStack(spot);
  for (const rock of survey.rocks[spot.id]) {
    const isLion=lion?.rock===rock;
    const {outline} = isLion ? lion : rock;
    const [east,north] = isLion ? [lion.east,lion.north] : rock.xy;
    const width = Math.max(...outline.map(([x,y]) => Math.hypot(x-east,y-north)));
    if (!reef.z && width>=5) reef.set(c*east-s*north,-29-s*east-c*north,width);
    const height = rock.top, foot = rock.foot ?? -3;
    const narrow = rock.mapped && rock.foot<0 && width<1.5*step && rock.clearance>width+step;
    const grid=rock.grid;
    if (isLion || narrow || grid) {
      const xs = grid ? [grid.x,grid.x+(grid.n-1)*grid.dx] : rock.outline.map(p=>p[0]);
      const ys = grid ? [grid.y,grid.y+(grid.dm.length/grid.n-1)*grid.dy] : rock.outline.map(p=>p[1]);
      const pad=narrow ? step*.5 : 0;
      for (let j=Math.ceil((Math.min(...xs)-pad)/step);j<=Math.floor((Math.max(...xs)+pad)/step);j++)
        for (let k=Math.ceil((Math.min(...ys)-pad)/step);k<=Math.floor((Math.max(...ys)+pad)/step);k++) {
          if (Math.max(Math.abs(j),Math.abs(k))>mid) continue;
          const y = 3*((mid+k)*n+mid+j)+1;
          vertices[y] = Math.min(vertices[y],foot);
        }
    }
    const needle = rock.way===1330508158;
    stacks.push({outline,east,north,height,foot,isLion,needle,grid,clearance:rock.clearance});
  }
  yield* refineCliffs(vertices,indices,step,n,survey.cliffs[spot.id],fine,spot.id.startsWith('arrifana') ? 1 : 0);
  yield;
  const mapped=townRoads(spot);
  let streets=null;
  if (mapped) {
    const bare=yield* indexHeights({attributes:{position:{array:vertices}},index:{array:indices}},step);
    const roads=yield* roadRows(mapped.ways,bare,mapped.town);
    streets={roads,town:mapped.town,open:mapped.open,size:fine ? 1.7 : 2.6,
             descent:mapped.parkOnDescent ? roads : undefined};
    yield* gradeRoads(vertices,indices,streets.roads,streets.size);
  }
  const slate={arrifana:1,'arrifana-point':1,'vale-figueira':1,cordoama:1,castelejo:1,'ponta-ruiva':.7}[spot.id] ?? 0;
  const cliffStart=vertices.length/3;
  const reserved=yield* fracturedRock(vertices,indices,streets,fine,slate,spot.id==='amado',s,c);
  const arrifana=spot.id.startsWith('arrifana');
  const strength=(x,y,z)=>cliffStrength(spot,c*x-s*(z+29),-s*x-c*(z+29),y);
  yield* scree(vertices,indices,fine,slate,reserved,strength,arrifana);
  const reefRandom=seeded(8713);
  const stackStart=vertices.length/3, firstRockIndex=indices.length;
  for (const {outline,east,north,height,foot,isLion,needle,grid} of stacks) {
    if (grid) {
      surveyedStack(vertices,indices,grid,(x,h,y)=>vertices.push(c*x-s*y,h,-29-s*x-c*y));
      continue;
    }
    if (!isLion && !needle) {
      const path=[];
      for(let i=0;i<outline.length;i++) {
        const [x,y]=outline[i];
        for (const j of [i-1,i+1]) {
          const [u,v]=outline[(j+outline.length)%outline.length], t=Math.min(.24,4/Math.hypot(x-u,y-v));
          path.push(new T.Vector2(x+(u-x)*t,y+(v-y)*t));
        }
      }
      const faces=T.ShapeUtils.triangulateShape(path,[]), n=path.length, start=vertices.length/3;
      for(const {x,y} of path) vertices.push(c*x-s*y,foot,-29-s*x-c*y);
      const edge=(x,y)=>.5+.23*Math.cos(.09*x+.08*y)+.15*Math.sin(.23*x-.1*y)+.12*Math.sin(.7*x+.29*y);
      const amp=Math.min(.54*(height-foot),1.4+Math.max(height,0)*.45);
      let peak=-Infinity;
      function push(x,y,h) {
        const y0=Math.max(foot,groundAt(spot,x,y))+.5*amp*h;
        peak=Math.max(peak,y0);
        vertices.push(c*x-s*y,y0,-29-s*x-c*y);
        return vertices.length/3-1;
      }
      for(const {x,y} of path) push(x,y,edge(x,y)*.68);
      for(let i=0;i<n;i++) {
        const a=start+i,b=start+(i+1)%n;
        indices.push(a,a+n,b,b,a+n,b+n);
      }
      const roofStart=indices.length, mids=new Map();
      function mid(a,b) {
        const id=Math.min(a,b)*n+Math.max(a,b);
        if (!mids.has(id)) {
          const x=(path[a].x+path[b].x)*.5,y=(path[a].y+path[b].y)*.5;
          const side=Math.abs(a-b)===1||Math.abs(a-b)===n-1;
          const wa=vertices[3*(start+n+a)+1],wb=vertices[3*(start+n+b)+1];
          if(side){mids.set(id,vertices.length/3);vertices.push(c*x-s*y,(wa+wb)/2,-29-s*x-c*y);}
          else mids.set(id,push(x,y,.31+.69*edge(x,y)));
        }
        return mids.get(id);
      }
      for(const [a,b,d] of faces) {
        const i=mid(a,b),j=mid(b,d),k=mid(d,a);
        indices.push(start+n+a,i,k,start+n+b,j,i,start+n+d,k,j,i,j,k);
      }
      for(let i=start+n;i<vertices.length/3;i++) vertices[3*i+1]=foot+(height-foot)*(vertices[3*i+1]-foot)/Math.max(1e-5,peak-foot);
      if(foot<0) reefBlocks(vertices,indices,roofStart,height,slate,fine,reefRandom);
      continue;
    }
    raisedStack(vertices,indices,{outline,east,north,height,foot,needle},
                (x,h,y)=>vertices.push(c*x-s*y,h,-29-s*x-c*y));
  }
  const quayStart=vertices.length/3, apron=[];
  for (const {ring,crest} of survey.harbour[spot.id]??[]) {
    const path=ring.map(([x,y])=>new T.Vector2(x,y));
    const first=vertices.length/3;
    const add=(p,h)=>vertices.push(c*p.x-s*p.y,h,-29-s*p.x-c*p.y);
    for(const p of path) add(p,crest);
    for(const f of T.ShapeUtils.triangulateShape(path,[])) indices.push(...f.map(i=>first+i));
    if(T.ShapeUtils.isClockWise(path)) path.reverse();
    let a=path.at(-1);
    for(const b of path){
      const i=vertices.length/3;
      add(a,crest);add(a,-6);add(b,-6);add(b,crest);
      indices.push(i,i+1,i+2,i,i+2,i+3);
      const count=Math.ceil(a.distanceTo(b)/(step*.4));
      for(let j=0;j<count;j++){
        const x=Math.round((a.x+(b.x-a.x)*j/count)/step)+mid;
        const y=Math.round((a.y+(b.y-a.y)*j/count)/step)+mid;
        if(x>=0 && x<n && y>=0 && y<n) apron.push(y*n+x);
      }
      a=b;
    }
  }
  yield;
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  yield;
  // Attribute stack: 0 land, 1 rock without sand or plants, 2 harbour wall.
  const stack = new Float32Array(vertices.length/3);
  for (const {east,north,outline,height,clearance} of stacks) {
    if (height<1.6 || !clearance) continue;
    const span=Math.max(...outline.map(([x,y])=>Math.hypot(x-east,y-north)));
    const reach=Math.min(clearance-step,span+step*.5);
    if (reach<=0) continue;
    const x=c*east-s*north, z=-29-s*east-c*north;
    for (let i=0;i<stackStart;i++) {
      const dx=vertices[3*i]-x,dz=vertices[3*i+2]-z;
      if (Math.abs(dx)>reach+step||Math.abs(dz)>reach+step) continue;
      const d=Math.hypot(dx,dz);
      stack[i]=Math.max(stack[i],1-T.MathUtils.smoothstep(d,reach,reach+step));
    }
  }
  // Keep the new ledges rocky even where a horizontal tread faces the sky.
  for(let i=cliffStart;i<stackStart;i++) stack[i]=Math.max(stack[i],.76);
  stack.fill(1,stackStart);
  stack.fill(2,quayStart);
  for(const i of apron) stack[i]=1;
  geometry.setAttribute('stack',new T.BufferAttribute(stack,1));
  yield;
  geometry.setIndex(indices);
  yield* vertexNormals(T,geometry);
  yield;
  yield* rockContact(rockBed.value,geometry,bearing,firstRockIndex);
  yield;
  yield* meshInCells(T,geometry,10,10);
  yield;
  geometry.userData.streets=streets;
  // Keep the bare soil for planting. Later height queries also include roofs and paving.
  const soil=yield* indexHeights(geometry,step/(fine ? 6 : 3));
  Object.assign(geometry.userData,{soil,ground:soil,height:soil});
  const mask=new Uint8Array(320*320*(arrifana ? 2 : 1));
  if(arrifana) shingleMap(spot,reserved,mask);
  const sandMap=smoothMap(T,mask,320,320,arrifana ? T.RGFormat : T.RedFormat);
  geometry.addEventListener('dispose',()=>sandMap.dispose());
  const scrubSteps=fine ? 12 : 7;
  const [flownAzimuth,flownAltitude,flownSky]=photoSun[spot.id] ?? [0,90,0], turn=flownAzimuth*Math.PI/180-bearing, rise=flownAltitude*Math.PI/180;
  const flown=new T.Vector4(Math.sin(turn)*Math.cos(rise),Math.sin(rise),-Math.cos(turn)*Math.cos(rise),flownSky);
  return new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{sandMap:{value:sandMap},grain:{value:grain},rockTile,rockSlope,cliffScan,cliffNormal,scanReady,soilScan,soilNormal,soilReady,foamTile,tide,sunDir,directSun,groundDepth,groundVP,bedFrame,clock,omega,k,face,incidence,slopeTile,skySun,windVelocity,cloudBias,shoreMatrix,shoreWeight,shoreMirror,ortho:{value:null},mapped:{value:0},finely:{value:0},sceneTint,
      foreshore:{value:survey.foreshore[spot.id]},recentHigh:{value:0},photoSun:{value:flown},
      figures:{value:Array.from({length:beachCapacity},()=>new T.Vector4(0,0,0,0))},
      slate:{value:slate},arrifana:{value:arrifana ? 1 : 0},
      amado:{value:spot.id==='amado' ? 1 : 0},
      beliche:{value:spot.id==='beliche' ? 1 : 0},
      zavial:{value:spot.id.startsWith('zavial') ? 1 : 0}},
    vertexShader:`
      attribute float stack;
      uniform float tide;
      varying vec3 point, slope, bed;
      varying float feature;
      void main(){
        // bed.y is the height above mean sea level, point.y the height above the water at this tide.
        bed=position;
        feature=stack;
        slope=normal;
        point=(modelMatrix*vec4(position,1.)).xyz-vec3(0.,tide,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:uplandAir+light+landLight+foamShader+photoShader+`
      uniform float slate, arrifana, amado, beliche, zavial, mapped, finely, foreshore, recentHigh;
      uniform vec4 figures[${beachCapacity}];
      uniform vec4 bedFrame;
      uniform sampler2D ortho, rockTile, rockSlope, slopeTile, shoreMirror;
      uniform sampler2D cliffScan, cliffNormal, roots, soilScan, soilNormal, sandMap;
      uniform float scanReady, soilReady;
      uniform mat4 shoreMatrix;
      uniform float omega,k,face,shoreWeight;
      vec3 beds(vec2 wall,float dip,float fineness){
        float c=cos(dip), s=sin(dip);
        vec2 q=vec2(c*wall.x+s*wall.y,c*wall.y-s*wall.x);
        q.y+=.6*sin(.11*q.x+.07*q.y)+2.6*(texture2D(rockTile,q*.006).b-.5);
        vec3 a=texture2D(rockTile,q*vec2(.011,.026)).rgb, b=texture2D(rockTile,q*vec2(.04,.12)+.37).rgb;
        vec3 ledge=texture2D(rockTile,q*vec2(.0045,.085)+.13).rgb, d=texture2D(rockTile,q*vec2(.17,.55)+.71).rgb;
        float crop=smoothstep(.36,.62,a.b);
        return vec3(1.8*a.r+.6*b.r+mix(.35,1.5,crop)*ledge.r+.22*fineness*d.r,
                    mix(.42*a.r+.08,.5*ledge.r,crop)+.3*b.r+.2*mix(.5,d.r,fineness),.55*a.b+.25*ledge.b+.2*b.b);
      }
      // Gullies and ledges. x: relief in metres, y: open to the sky, z: tone, w: joints. tilt: slope along q.
      vec4 crags(vec2 q,float dip,float slaty,float fine,float soft,inout vec2 tilt,float share){
        float bend=smoothstep(0.,1.,slaty+.4), a=.11*q.x+1.3*sin(.07*q.y), b=.047*q.x-.06*q.y;
        vec2 aside=vec2(1.+bend*(.187*cos(a)+.080*cos(b)),bend*(.155*cos(a)*cos(.07*q.y)-.102*cos(b))+.18*slaty);
        q.x+=1.7*bend*(sin(a)+sin(b))+.18*slaty*q.y;
        float c=cos(dip), s=sin(dip);
        vec2 bedding=vec2(q.x*c+q.y*s,q.y*c-q.x*s), wide=vec2(.0125,.0036), narrow=vec2(.047,.0135), layer=vec2(.013,.082), sheet=vec2(.052,.41);
        vec3 gully=texture2D(rockTile,q*wide+.21,soft).rgb, rib=texture2D(rockTile,q*narrow+.57,soft).rgb;
        vec3 thick=texture2D(rockTile,bedding*layer+.33,soft).rgb, thin=texture2D(rockTile,bedding*sheet+.77,soft).rgb;
        vec3 chip=texture2D(rockTile,q*vec2(.30,.22)+.11,soft).rgb;
        vec4 gullies=texture2D(rockSlope,q*wide+.21,soft), ribs=texture2D(rockSlope,q*narrow+.57,soft);
        vec2 down=7.5*wide*(.38*gullies.xy+.62*gullies.zw)+2.4*narrow*(.55*ribs.xy+.45*ribs.zw)+fine*.10*vec2(.30,.22)*texture2D(rockSlope,q*vec2(.30,.22)+.11,soft).xy;
        vec2 along=.95*layer*texture2D(rockSlope,bedding*layer+.33,soft).xy+fine*.24*sheet*texture2D(rockSlope,bedding*sheet+.77,soft).xy;
        // Softer beds recede under a hard lip. Bend the bedding over tens of
        // metres and break it at gullies so the seams end within the face.
        float fold=.14*bedding.x+.32*sin(.27*bedding.y);
        float horizon=bedding.y+.64*sin(fold)+.8*(gully.r-.5)+.28*(rib.b-.5)+.09*fine*(chip.g-.5);
        float rate=1.04+.46*slaty, phase=rate*horizon+.69*sin(.64*horizon);
        float seam=sin(phase), strength=(.15+.85*smoothstep(.28,.65,thick.b))*(1.-.68*soft/1.5);
        float recess=exp(-10.*seam*seam)*strength;
        float rim=sin(phase-.49), lip=exp(-6.*rim*rim)*strength;
        // Derivative of the recessed profile along the dip, with a smaller
        // component across the slope from the broad fold.
        float edge=(3.8*seam*recess*cos(phase)-.84*rim*lip*cos(phase-.49))*(rate+.44*cos(.64*horizon));
        along+=edge*vec2(.0896*cos(fold),1.);
        down+=vec2(along.x*c-along.y*s,along.x*s+along.y*c);
        tilt+=share*vec2(down.x*aside.x,down.y+down.x*aside.y);
        float cut=.62*gully.b+.38*gully.r, face=.55*rib.r+.45*rib.b;
        return share*vec4(7.5*cut+2.4*face+.95*thick.r+fine*(.24*thin.r+.10*chip.r),
                    smoothstep(.24,.56,cut)*.55+smoothstep(.22,.58,face)*.45,
                    .5*thick.b+.3*thin.b+.2*thick.r-.38*recess+.17*lip,
                    mix(mix(.72,1.,smoothstep(.1,.7,.5*thick.g+.3*thin.g+.2*gully.g)),min(1.,.42*thick.g+.34*thin.g+.34*chip.g),.3+.7*slaty));
      }
      ${swashLayer}
      float crowns(vec2 q,float level){
        if(finely>.5){
          vec2 at=mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(q+vec2(0.,29.));
          return 1.-smoothstep(.27,.47,dot(textureLod(ortho,.5+at/1600.,max(0.,level-1.)).rgb,vec3(.3,.59,.11)));
        }
        float tuft=textureLod(foamTile,q*.052,level).b, stand=textureLod(foamTile,q.yx*.017+.3,max(0.,level-1.6)).b;
        return smoothstep(.41,.70,tuft+.75*(stand-.5));
      }
      vec3 mirrored(vec3 at,vec3 ray,float blur){
        ray.y=abs(ray.y)+.01;
        vec3 seen=sky(normalize(ray),0.);
        if(shoreWeight>0.){
          vec4 q=shoreMatrix*vec4(at+140.*ray,1.);
          vec2 ndc=q.xy/max(.05,q.w);
          vec4 shore=vec4(0.);
          for(int i=0;i<4;i++){
            vec2 at=ndc*.5+.5+vec2(i<2 ? -.5 : .5,mod(float(i),2.)-.5)*exp2(blur)*.0032;
            shore+=.25*textureLod(shoreMirror,at,blur);
          }
          float gain=shoreWeight*smoothstep(1.,30.,q.w)*(1.-smoothstep(.86,.995,max(abs(ndc.x),abs(ndc.y))));
          seen=seen*(1.-gain*shore.a)+gain*shore.rgb;
        }
        return seen;
      }
      // Interpolate in float before differentiating the height. Filtered
      // 8-bit noise otherwise leaves visible steps at grazing light.
      vec2 sandNoise(vec2 p){
        vec2 cell=(floor(p)+.5)/256., f=fract(p);
        f=f*f*(3.-2.*f);
        vec2 a=textureLod(grain,cell,0.).rg, b=textureLod(grain,cell+vec2(1.,0.)/256.,0.).rg;
        vec2 c=textureLod(grain,cell+vec2(0.,1.)/256.,0.).rg, d=textureLod(grain,cell+1./256.,0.).rg;
        return mix(mix(a,b,f.x),mix(c,d,f.x),f.y)-.5;
      }
      // One layer of rounded stones. The shaded rim merges into the
      // average bed tone when the cobbles occupy less than a few pixels.
      vec3 pebbleLayer(vec3 under,vec2 q,vec2 lightDir,float pixel){
        // Each of the four surrounding sites can spill across a cell edge.
        // Keep jitter + radius below one cell so none pop at the boundary.
        float nearest=2., tone=0.;
        vec2 local=vec2(0.);
        for(int i=0;i<4;i++){
          vec2 corner=vec2(float(i%2),float(i/2));
          vec3 seed=textureLod(grain,(floor(q)+corner+.5)/256.,0.).rgb;
          vec2 f=fract(q)-corner-.96*(seed.xy-.5);
          float radius=.15+.34*seed.z;
          vec2 axis=vec2(cos(6.28*seed.x),sin(6.28*seed.x));
          float across=dot(f,axis);
          float d=sqrt(dot(f,f)+across*across*(.18+1.85*seed.y))/radius;
          if(d<nearest){
            nearest=d;
            tone=fract(13.7*seed.y+seed.z);
            local=f/radius;
          }
        }
        float rim=1.-smoothstep(.68,1.04,nearest);
        float relief=sqrt(max(0.,1.-nearest*nearest));
        float value=.62+.47*relief+.4*dot(local,lightDir)*directSun;
        vec3 stone=mix(vec3(.235,.226,.223),vec3(.61,.56,.51),tone)*value;
        vec3 surface=mix(under*(1.-.42*rim),stone,1.-smoothstep(.73,.98,nearest));
        return mix(under,surface,1.-smoothstep(.12,.48,pixel));
      }
      float hollow(vec2 q){
        vec2 i=floor(q), h=fract(sin(vec2(dot(i,vec2(127.1,311.7)),dot(i,vec2(269.5,183.3))))*43758.5453);
        vec2 f=fract(q)-.5-.16*(h-.5);
        float turn=6.2832*h.x, d=length(vec2(cos(turn)*f.x+sin(turn)*f.y,.68*(cos(turn)*f.y-sin(turn)*f.x)));
        return (1.-smoothstep(.01,.18+.05*h.y,d))*(.45+.55*h.y)-.28*smoothstep(.14,.21,d)*(1.-smoothstep(.21,.28,d));
      }
      // Alternating heels and forefeet follow interrupted, curving paths.
      // Distances are in metres, with a narrow raised rim of displaced sand.
      float footTrail(vec2 p){
        float lane=floor(p.y/6.);
        float phase=lane*43.71;
        float along=p.x+.14*sin(.71*p.x+phase);
        float stride=along/.64+phase;
        float side=mod(floor(stride),2.)*2.-1.;
        float across=p.y-6.*lane-3.+1.35*sin(.17*p.x+phase)+.39*sin(.51*p.x-phase);
        vec2 f=vec2(.64*(fract(stride)-.5),across-.095*side);
        if(abs(f.y)>.15) return 0.;
        f.y+=side*.16*f.x;
        float heel=length((f+vec2(.077,0.))*vec2(19.,22.));
        float toe=length((f-vec2(.052,0.))*vec2(12.,17.));
        float arch=length((f+vec2(.018,.016*side))*vec2(15.,30.));
        float d=min(min(heel,toe),arch);
        float fade=smoothstep(-.54,.54,sin(.23*along+phase)+.48*cos(.67*along-phase));
        return fade*((1.-smoothstep(.35,1.13,d))-.19*smoothstep(.96,1.23,d)*(1.-smoothstep(1.23,1.56,d)));
      }
      vec2 rippled(vec2 q){ return (texture2D(slopeTile,q).rg*255.-128.)/127.; }
      vec4 untiled(vec2 uv,vec2 dx,vec2 dy){
        float index=8.*textureGrad(grain,uv*.0045,dx*.0045,dy*.0045).r, f=fract(index), i=floor(index);
        vec4 a=textureGrad(foamTile,uv+sin(vec2(3.,7.)*i),dx,dy), b=textureGrad(foamTile,uv+sin(vec2(3.,7.)*(i+1.)),dx,dy);
        return mix(a,b,smoothstep(.2,.8,f-.1*dot(a-b,vec4(1.))));
      }
      // The thin sheet of water that runs up the beach, with its foam, and the wet sand it leaves.
      vec3 shallows(vec3 sand,vec3 at,vec3 v,float tilt,float strength,float open){
        vec2 px=dFdx(at.xz), py=dFdy(at.xz);
        float wide=max(length(px),length(py)), pixel=max(min(length(px),length(py)),.34*wide);
        Wash w=washAt(at.xz,strength,at.y,tilt);
        if(w.weight<.01) return sand;
        float lit=directSun*open;
        vec3 fill=sceneTint[6], sunlight=sceneTint[5]*lit;
        vec2 q=w.flow, roam=4.2*(texture2D(grain,q*.0016).rg-.5)+1.7*(texture2D(grain,q*.0057).gb-.5);
        vec2 slope=.42*rippled(mat2(.97,.24,-.24,.97)*(q+roam)*vec2(.13,.29)+.06*clock)+.36*rippled(mat2(.8,-.6,.6,.8)*(q-1.3*roam.yx)*.43-vec2(0.,.11*clock))
          +.28*rippled(mat2(.55,.83,-.83,.55)*(q+.7*roam.yx)*1.31+vec2(.09*clock,0.));
        slope*=.55+.9*texture2D(grain,q*.0031+.4).b;
        float blurred=smoothstep(.05,.45,wide);
        slope*=mix(.10,.30,smoothstep(.0,.25,w.thick))*(1.-.85*blurred);
        vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
        float grazing=1.-max(0.,dot(n,v));
        float fresnel=.02+.98*grazing*grazing*grazing*grazing*grazing;
        vec3 through=exp(-w.thick*vec3(1.55,.92,.95));
        vec3 body=sand*mix(vec3(1.),vec3(.88,.94,.97),w.film)*through*(1.+.22*slope.y+.14*slope.x)
          +vec3(.215,.285,.275)*(.80*fill+.42*sunlight)*(1.-exp(-1.7*w.thick));
        vec3 image=mirrored(at,reflect(-v,n),1.6+2.*blurred);
        vec3 water=sqrt(mix(body*body,image*image,fresnel));
        float glint=pow(max(0.,dot(reflect(-v,n),sunDir)),220.);
        water+=sunlight*1.5*glint*smoothstep(.15,.6,directSun);
        float g=1.-max(0.,v.y), shine=.62*g*g*g*g*g*w.damp;
        vec3 still=mirrored(at,reflect(-v,vec3(0.,1.,0.)),2.6);
        vec3 seep=sqrt(mix(sand*sand,still*still,shine));
        vec3 c=mix(seep,water,w.film);
        vec2 lay=q*vec2(1.7,2.5);
        float span=2.1*pixel;
        vec2 layX=dFdx(lay), layY=dFdy(lay);
        vec3 sizes=1.-smoothstep(vec3(.50,.13,.035),vec3(1.8,.45,.12),vec3(span));
        float rim=.035+.13*smoothstep(.01,.5,span), resolves=1.-smoothstep(.45,1.6,span), apart=max(.035,span);
        float sheet=patchOf(lay*.061,0.);
        Froth f=frothAt(lay,sheet,layX,layY,w.amount,.12,sizes,rim);
        float cover=mix(w.amount-foamHides(w.amount)/3.,foamHides(rim*log(1.+exp(f.over/rim))),resolves);
        vec2 rise=vec2(0.);
        if(f.over>-.25 && span<.6) rise=vec2(frothAt(lay+vec2(apart,0.),sheet,layX,layY,w.amount,.12,sizes,rim).height,
          frothAt(lay+vec2(0.,apart),sheet,layX,layY,w.amount,.12,sizes,rim).height)-f.height;
        rise*=(1.-smoothstep(.10,.60,span))/apart;
        rise/=1.+1.3*length(rise);
        vec3 foamN=normalize(vec3(-rise.x,1.,-rise.y));
        float open=mix(1.,smoothstep(.10,.62,f.lump),.6*(1.-smoothstep(.10,.60,span)));
        vec3 froth=foamLight(foamN,sunDir,directSun,lit,open)*(.90+.10*f.grain);
        c*=1.-.24*clamp(dot(rise,sunDir.xz)*1.6,0.,1.)*directSun*(1.-cover);
        c=mix(c,froth,cover);
        return mix(sand,c,w.weight);
      }
      #ifdef LOCAL_ROADS
        uniform sampler2D roadMask;
        ${villageMap}
      #endif
      varying vec3 point, slope, bed;
      varying float feature;
      ${grain3}
      void main(){
        if(inMirror() && point.y<0.) discard;
        // Through 1.5 m of water the sea never shows the bed, not even in a trough. Four pixels stop together, by the
        // highest of them: the others would take their slopes from one that stopped.
        vec2 lean=vec2(dFdx(point.y),dFdy(point.y));
        if(point.y+dot(lean,.5-mod(floor(gl_FragCoord.xy),2.))+.5*(abs(lean.x)+abs(lean.y))<-1.5){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
        vec2 en=mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(bed.xz+vec2(0.,29.));
        float schist=max(slate,amado*(1.-smoothstep(-300.,-160.,en.y))), redbed=amado*smoothstep(60.,260.,en.y);
        vec3 dx=dFdx(bed), dy=dFdy(bed);
        vec3 flatN=normalize(cross(dx,dy));
        ${rockLayers}
        float stone=min(1.,feature);
        vec4 aerial=texture2D(ortho,.5+en/1600.);
        // The alpha of the photo marks rocks between the tides: 0 on rock.
        float outcrop=(1.-aerial.a)*mapped*(1.-smoothstep(.6,1.6,bed.y));
        outcrop=clamp(outcrop*(1.16+.45*(chips.r-.5)+.35*(grit.g-.5)),0.,1.);
        stone=max(stone,outcrop);
        vec3 cover=aerial.rgb;
        if(finely>0.) cover+=.55*finely*(cover-texture2D(ortho,.5+en/1600.,3.5).rgb);
        vec3 flown=mix(vec3(1.),photoLight(base),smoothstep(4.,9.,bed.y)*smoothstep(.25,.5,abs(base.y)));
        cover=photoTone(cover/flown);
        float extentEN=max(abs(en.x),abs(en.y));
        float landPhoto=mapped*(1.-stone)*(1.-smoothstep(710.,785.,extentEN));
        vec2 strandMask=texture2D(sandMap,.5+en*vec2(1.,-1.)/1600.).rg;
        float pale=landPhoto*smoothstep(.14,.64,strandMask.r+.16*(macro.r-.5)+.07*(chips.g-.5));
        float flatLand=landPhoto*smoothstep(.91,.98,up)*smoothstep(.6,1.1,bed.y)*(1.-smoothstep(6.,9.,bed.y));
        float sand=(1.-stone)*smoothstep(.946,.989,up+.082*pale+.017*(chips.g-.5))*
                   (1.-smoothstep(2.4,3.35,bed.y+.65*macro.r+.42*(chips.r-.5)-.26*pale));
        // Keep the survey rock mask and steep banks intact at the dry edge.
        sand=max(sand,pale*smoothstep(.91,.974,up)*(1.-smoothstep(5.8,7.,bed.y)));
        float west=zavial*smoothstep(-120.,100.,bed.x);
        float pictured=finely*landPhoto*(1.-sand)*smoothstep(1.4,3.2,bed.y)*smoothstep(.34,.62,up);
        vec3 around=texture2D(ortho,.5+en/1600.,4.6).rgb/flown;
        pictured*=mix(smoothstep(.20,.46,dot(around,vec3(.30,.59,.11))),1.,smoothstep(.74,.92,up));
        cover=mix(cover,max(cover,.72*photoTone(around)),(1.-smoothstep(.74,.92,up))*landPhoto);
        // Use the aerial image for ground cover. On walls its shadows stretch across the strata.
        float steepFace=landPhoto*(1.-smoothstep(.73,.90,up));
        cover=mix(cover,photoTone(around),steepFace);
        pictured*=1.-steepFace;
        float canopy=.44*macro.r+.35*ledge.b+.21*chips.b;
        float plants=(1.-sand)*(1.-stone)*smoothstep(3.,8.,bed.y)*
                     smoothstep(.72,.94,up+.23*(macro.g-.5)+.09*west)*
                     smoothstep(.04,.49,canopy+.14*west);
        float cliff=(1.-stone)*(1.-smoothstep(.66,.96,up));
        float crack=1.-smoothstep(.23,.48,.74*strata+.26*chips.g+.18*(grit.g-.5));
        float limestone=beliche*cliff;
        float pocket=1.-smoothstep(.18,.46,.54*chips.r+.46*chips.g);
        crack=mix(crack,.63*pocket+.37*cleft,limestone);
        cleft*=mix(1.,.35+.58*crack,cliff);
        fissure*=mix(1.,.26+.64*crack,cliff);
        float rough=.19*chips.r+.086*strata+.026*grit.r-.092*fissure+.27*ledge.r-.11*cleft;
        float eyeRange=length(cameraPosition-point), sharp=1.-smoothstep(40.,220.,eyeRange);
        vec2 sides=vec2(abs(base.x),abs(base.z))+.001;
        sides=pow(sides,vec2(3.));
        sides/=sides.x+sides.y;
        sides=smoothstep(vec2(.05),vec2(.95),sides);
        float dip=mix(.07,1.12,schist);
        vec3 span=fwidth(bed);
        float covers=max(span.x,max(span.y,span.z));
        vec3 bed3=vec3(1.6,.45,.5);
        if(up<.955 || stone>.01){
          bed3=vec3(0.);
          if(sides.x>0.) bed3+=beds(vec2(bed.z+.35*bed.x,bed.y),dip,sharp)*sides.x;
          if(sides.y>0.) bed3+=beds(vec2(bed.x-.35*bed.z,bed.y),-dip*.8,sharp)*sides.y;
        }
        float barren=max((1.-stone)*(1.-smoothstep(.66,.90,up)),stone);
        float lightness=dot(cover,vec3(.30,.59,.11)), leafy=1.-smoothstep(.26,.44,lightness);
        float covered=leafy*landPhoto*(1.-stone)*smoothstep(.72,.87,up);
        float walled=max(cliff,.55*stone)*(1.-sand)*smoothstep(1.2,5.,bed.y)*(1.-.92*covered);
        vec4 crag=vec4(0.,.6,.5,.7);
        vec3 cragGrad=vec3(0.);
        if(walled>.005){
          float fine=1.-smoothstep(.04,.30,covers), soft=1.5*smoothstep(.25,1.,covers);
          crag=vec4(0.);
          vec2 tilt=vec2(0.);
          if(sides.x>0.) crag+=crags(vec2(bed.z+.35*bed.x,bed.y),dip,schist,fine,soft,tilt,sides.x);
          cragGrad=vec3(.35*tilt.x,tilt.y,tilt.x);
          tilt=vec2(0.);
          if(sides.y>0.) crag+=crags(vec2(bed.x-.35*bed.z,bed.y),-dip*.8,schist,fine,soft,tilt,sides.y);
          cragGrad+=vec3(tilt.x,tilt.y,-.35*tilt.x);
          cragGrad=walled*smoothstep(.01,.07,walled)*(cragGrad-dot(cragGrad,flatN)*flatN);
        }
        float rust=bed3.z+.22*(macro.r-.5);
        vec3 rockAlbedo=mix(mix(vec3(.80,.715,.56),vec3(.68,.51,.33),smoothstep(.50,.74,rust)),
                            mix(vec3(.385,.375,.36),mix(vec3(.43,.365,.29),vec3(.455,.348,.315),slate),smoothstep(.46,.70,rust)),schist);
        rockAlbedo=mix(rockAlbedo,vec3(.76,.725,.65),(1.-schist)*(1.-smoothstep(.34,.52,rust)));
        rockAlbedo=mix(rockAlbedo,vec3(.50,.42,.35),west);
        rockAlbedo=mix(rockAlbedo,mix(vec3(.50,.355,.275),vec3(.63,.50,.385),smoothstep(.36,.64,rust)),redbed);
        // Arrifana alternates weathered iron-rich beds and grey slate.
        // Keep the same bedding colour through the near scan and far rock.
        float iron=smoothstep(.41,.82,.67*rust+.33*ledge.g)*(1.-.55*wet);
        vec3 localSlate=mix(vec3(.485,.463,.451),vec3(.626,.462,.373),iron);
        rockAlbedo=mix(rockAlbedo,localSlate,arrifana);
        float dry=smoothstep(.1,.9,bed.y-recentHigh);
        vec3 pocks=vec3(.5), dimples=vec3(.5), steps=vec3(.5);
        if(max(sand,flatLand)>.005){
          dimples=untiled(bed.zx*.063+.2,dx.zx*.063,dy.zx*.063).rgb;
          ${fine ? 'pocks=untiled(bed.xz*.21,dx.xz*.21,dy.xz*.21).rgb;' : 'pocks=textureGrad(foamTile,bed.xz*.21,dx.xz*.21,dy.xz*.21).rgb;'}
          ${fine ? 'steps=untiled(bed.xz*.47,dx.xz*.47,dy.xz*.47).rgb;' : 'steps=textureGrad(foamTile,bed.xz*.47,dx.xz*.47,dy.xz*.47).rgb;'}
        }
        float looseSand=smoothstep(.18,1.35,point.y)*mix(.62,1.,dry);
        float trodden=looseSand*mix(.16,.92,smoothstep(.40,.62,texture2D(grain,bed.xz*.00021+.3).g));
        float pressed=0.,prints=0.;
        if(eyeRange<43. && sand>.08 && point.y>.5){
          vec2 path=bed.xz+.035*(pocks.rg-.5);
          prints=max(footTrail(mat2(.96,.28,-.28,.96)*path),footTrail(mat2(.28,-.96,.96,.28)*path+3.14));
          prints*=smoothstep(.5,1.2,point.y)*(1.-smoothstep(.018,.064,covers))*(1.-smoothstep(23.,43.,eyeRange));
        }
        if(eyeRange<70. && trodden*sand>.02){
          vec2 q=bed.xz+.065*(dimples.rg-.5);
          pressed=max(hollow(q*1.45),max(hollow(mat2(.8,.6,-.6,.8)*q*1.8+7.3),max(hollow(mat2(.35,-.94,.94,.35)*q*1.6+5.7),.7*hollow(mat2(.6,-.8,.8,.6)*q*2.6+3.1))))*(1.-smoothstep(28.,70.,eyeRange))*(1.-smoothstep(.033,.095,covers));
        }
        // Low, broken swales survive at beach scale. Fade each smaller
        // relief band independently as its crests become subpixel.
        float swellHeight=0., ripple=0., fragments=0., shellTone=0.;
        if(eyeRange<160. && sand>.005){
          vec2 q=mat2(.84,.54,-.54,.84)*bed.xz;
          vec2 bend=sandNoise(q*.86);
          vec2 folds=sandNoise(mat2(.8,.6,-.6,.8)*q*2.3+.85*bend);
          swellHeight=(1.58*bend.x+.66*folds.y+.27*folds.x)
                      *looseSand*(1.-smoothstep(.09,.26,covers))*(1.-smoothstep(65.,160.,eyeRange));
          if(eyeRange<65. && looseSand>.01){
            vec2 wind=windVelocity+vec2(.3,.1);
            wind*=inversesqrt(max(1.e-6,dot(wind,wind)));
            float phase=dot(bed.xz,wind)/.054+4.1*bend.y+1.5*folds.y+.9*folds.x;
            float crest=fract(phase/6.2832);
            float shape=crest<.68 ? crest/.68 : (1.-crest)/.32;
            ripple=(shape*shape*(3.-2.*shape)-.5)*looseSand*(1.-.68*trodden)
                  *smoothstep(.22,.67,dimples.g+.18*bend.y)
                  *(1.-smoothstep(.032,.085,covers))*(1.-smoothstep(35.,65.,eyeRange));
          }
          // Shell chips with a raised crown and a narrow buried edge.
          if(eyeRange<22. && covers<.028){
            vec2 cell=q*7.;
            vec3 seed=textureLod(grain,(floor(cell)+.5)/256.,0.).rgb;
            vec2 f=fract(cell)-.5-.59*(seed.xy-.5);
            f.y+=f.x*(seed.x-.5);
            float d=length(f*vec2(1.,1.+seed.y))/(.065+.105*seed.z);
            float shellPatch=smoothstep(.53,.86,seed.z+.68*(pocks.g-.5))*(1.-smoothstep(.007,.028,covers))
                       *(1.-smoothstep(12.,22.,eyeRange))*smoothstep(-.1,.45,point.y);
            fragments=(1.-smoothstep(.05,1.,d))*shellPatch;
            shellTone=shellPatch*(mix(-.44,.48,smoothstep(.35,.67,seed.x))*(1.-smoothstep(.63,1.,d))
                       -.32*smoothstep(.66,.98,d)*(1.-smoothstep(.98,1.3,d)));
          }
        }
        float sandRelief=.052*swellHeight+.012*ripple-.021*trodden*pressed-.018*prints+.007*fragments;
        vec3 bush=vec3(.5), twig=vec3(.5);
        float scrub=(1.-stone)*(1.-sand)*smoothstep(2.5,6.,bed.y)*smoothstep(.60,.86,up);
        if(scrub>.004){ bush=texture2D(foamTile,bed.xz*.034+.1).rgb; twig=texture2D(foamTile,bed.zx*.16).rgb; }
        float canopyRelief=1.5*smoothstep(.35,.75,bush.b)+.45*twig.b;
        float growing=mix(1.,.10+.90*leafy,landPhoto*smoothstep(.86,.96,up)), earth=(1.-growing)*(1.-sand)*(1.-stone);
        float speckle=1., pebbles=0.;
        if(eyeRange<50. && max(sand,earth)>.01){
          mat2 turn=mat2(.8,.6,-.6,.8);
          float clump=textureGrad(grain,bed.xz/3.84,dx.xz/3.84,dy.xz/3.84).r, speck=textureGrad(grain,turn*bed.zx/1.024+.37,turn*dx.zx/1.024,turn*dy.zx/1.024).g;
          float nearby=1.-smoothstep(20.,50.,eyeRange);
          speckle=1.+nearby*(mix(.16,.31,sand)*(clump-.5)+mix(.30,.48,sand)*(speck-.5)+.35*smoothstep(.86,.98,speck)*(1.-smoothstep(.006,.02,covers)));
          pebbles=nearby*earth*(.004*clump+.001*speck);
        }
        vec3 n=normalize(mix(base,flatN,.08+.19*stone));
        rough=mix(rough,.68*canopy+.33*chips.b,plants);
        rough=mix(rough*(1.-.6*scrub),.8*bed3.x,barren)+.55*canopyRelief*scrub*(1.-.7*barren);
        vec3 grad=dFdx(rough)*cross(dy,flatN)+dFdy(rough)*cross(flatN,dx);
        grad*=1.+barren*(.7-1.56*smoothstep(.04,.20,covers));
        grad*=1.-.65*(1.-barren)*smoothstep(.30,1.20,covers);
        grad*=growing;
        grad*=1.-.80*pictured*smoothstep(20.,70.,eyeRange);
        vec3 sandGrad=dFdx(sandRelief)*cross(dy,flatN)+dFdy(sandRelief)*cross(flatN,dx);
        vec3 gravelGrad=dFdx(pebbles)*cross(dy,flatN)+dFdy(pebbles)*cross(flatN,dx);
        #ifdef LOCAL_ROADS
          vec4 lot=street(en);
          grad*=1.-.83*lot.a*smoothstep(.78,.96,up)*smoothstep(3.,10.,bed.y);
        #endif
        vec3 tipped=cragGrad+(mix(1.,.015,max(sand,flatLand*flatLand))*grad+max(sand,.8*flatLand)*sandGrad+gravelGrad)/max(1.e-7,length(cross(dx,dy)));
        // Differencing the height texture stripes wet reflections and
        // steep rock faces. Blend filtered slopes into the cliff normals.
        float exposedRock=max(stone,walled);
        if(exposedRock>.001){
          vec2 lean=vec2(.53,-.71);
          vec2 uv=bed.xz+lean*bed.y, ux=dx.xz+lean*dx.y, uy=dy.xz+lean*dy.y;
          vec2 slopeA=textureGrad(rockSlope,uv*.061,ux*.061,uy*.061).xy;
          vec2 slopeB=textureGrad(rockSlope,uv*.29,ux*.29,uy*.29).zw;
          vec2 relief=.026*slopeA+.012*slopeB;
          vec3 ledgeNormal=vec3(relief.x,dot(lean,relief),relief.y);
          tipped=mix(tipped,cragGrad+ledgeNormal-flatN*dot(ledgeNormal,flatN),exposedRock);
        }
        float steepest=length(tipped);
        float knee=mix(.55,1.05,max(schist,redbed));
        tipped*=min(1.,(knee+.22*(steepest-knee))/max(steepest,1.e-4));
        n=normalize(n-tipped);
        // Project a scanned rock face along the two horizontal axes. The vertical
        // coordinate follows the same dipping seams across adjoining fragments.
        float exposure=scanReady*(1.-sand)*(1.-step(1.5,feature))*smoothstep(.2,2.6,bed.y)
                       *max(stone,1.-smoothstep(.65,.91,up));
        #ifdef LOCAL_ROADS
          // A town orthophoto has no information on a vertical road cut.
          exposure*=1.-lot.a*smoothstep(.32,.79,abs(flatN.y));
        #endif
        vec3 mineral=vec3(1.);
        if(exposure>.001){
          // Vary the scan coordinates independently of the bedding to
          // interrupt repeated vertical cracks on long stretches of wall.
          vec2 axis=bed.zx+vec2(.27,-.27)*bed.xz+4.2*(macro.rb-.5)+.65*(ledge.br-.5);
          float layer=bed.y+dot(bed.xz,vec2(.09,.035)+schist*vec2(.75,-.52));
          layer+=1.6*(macro.g-.5)+.48*(ledge.g-.5)+.13*(chips.g-.5);
          vec2 a=vec2(axis.x,layer)/vec2(13.,9.), b=vec2(axis.y,layer)/vec2(13.,9.);
          float wx=sides.x;
          vec3 face=mix(texture2D(cliffScan,b).rgb,texture2D(cliffScan,a).rgb,wx);
          vec3 small=mix(texture2D(cliffScan,b*2.71+.31).rgb,texture2D(cliffScan,a*2.71+.31).rgb,wx);
          vec3 scan=mix(face,small,.23+.44*smoothstep(.34,.69,ledge.b));
          float value=dot(scan,vec3(.30,.59,.11));
          // Retain fissures and stains but take the stone colour from the local geology.
          mineral=mix(vec3(.87,.755,.565),vec3(.36,.355,.345),schist);
          mineral=mix(mineral,vec3(.64,.345,.22),redbed);
          mineral=mix(mineral,localSlate,arrifana);
          // Centre the Arrifana scan on its measured mean. The fissures
          // and ledges below already shade the darkest parts of the image.
          float scanLight=mix(clamp(.98+2.65*(value-.405),.17,1.48),clamp(1.+1.85*(value-.358),.42,1.46),arrifana);
          mineral*=scanLight*(.79+.36*ledge.g+.17*(grit.r-.5));
          // Carry the modelled beds through the scan blend. Iron stains
          // show in the limestone, whereas slate stays cool in the shade.
          float worn=smoothstep(.23,.70,crag.z);
          vec3 oxide=mix(vec3(1.03,.865,.74),vec3(.96,.99,1.05),schist);
          oxide=mix(oxide,vec3(1.035,.985,.95),arrifana);
          mineral*=mix(vec3(1.),oxide,smoothstep(.42,.79,.6*macro.b+.4*crag.w));
          mineral*=mix(mix(.68,1.14,crag.y)*mix(.68,1.15,worn),mix(.89,1.09,worn),arrifana)*(1.-.26*cleft-.19*fissure)*(1.-.35*wet);
          vec2 na=texture2D(cliffNormal,a).xy*2.-1., nb=texture2D(cliffNormal,b).xy*2.-1.;
          vec3 bump=mix(vec3(nb,0.),vec3(0.,na.y,na.x),wx);
          n=normalize(n+exposure*1.35*(bump-dot(n,bump)*n));
        }
        // Preserve survey colours at distance. Two rotated footprints break
        // up the repeated stones, with matching normals in world space.
        float nearby=1.-smoothstep(48.,146.,eyeRange);
        float loose=soilReady*nearby*(1.-stone)*smoothstep(.62,.88,up)*smoothstep(1.45,3.5,bed.y);
        vec3 gritColour=vec3(.67,.60,.51);
        if(loose>.001){
          mat2 rotate=mat2(.8,.6,-.6,.8);
          vec2 u=bed.xz/3.7, v=rotate*bed.xz/6.1+.31;
          float grainMix=smoothstep(.30,.68,.71*ledge.g+.29*chips.b);
          vec3 coarse=textureGrad(soilScan,v,rotate*dx.xz/6.1,rotate*dy.xz/6.1).rgb;
          vec3 fineDust=textureGrad(soilScan,u,dx.xz/3.7,dy.xz/3.7).rgb;
          gritColour=clamp(vec3(.68,.605,.495)+2.65*(mix(fineDust,coarse,grainMix)-vec3(.715,.66,.60)),.16,.94);
          vec2 a=textureGrad(soilNormal,u,dx.xz/3.7,dy.xz/3.7).xy;
          vec2 b=textureGrad(soilNormal,v,rotate*dx.xz/6.1,rotate*dy.xz/6.1).xy;
          vec2 bump=mix(2.*a-1.,(2.*b-1.)*rotate,grainMix);
          n=normalize(n+loose*(1.-.94*sand)*vec3(bump.x,0.,bump.y));
        }
        float square=dot(n,sunDir), open=visibilityAt(point,flatN);
        float direct=directSun*open*mix(max(0.,square),.5*(square+sqrt(square*square+.0256)),earth);
        vec3 rock=mix(vec3(.83,.62,.396),vec3(.355,.319,.286),schist);
        rock=mix(rock,vec3(.53,.45,.38),west);
        rock=mix(rock,vec3(.54,.41,.325),redbed);
        rock=mix(rock,localSlate,arrifana);
        float exposed=landPhoto*(1.-sand)*smoothstep(1.8,4.,bed.y)*(1.-smoothstep(.68,.93,up));
        vec3 tint=clamp(cover/max(lightness,.12),vec3(.97,.90,.72),vec3(1.24,1.05,1.03));
        float dryStone=mix(.68,.418,schist)+.44*clamp(lightness-.53,-.28,.31);
        rock=mix(rock,tint*dryStone,.44*exposed*smoothstep(.08,.30,lightness));
        float stain=mix(.5,smoothstep(.07,.29,cover.r-cover.b),exposed*smoothstep(.12,.32,lightness));
        float ochre=smoothstep(.31,.72,.37*ledge.b+.28*macro.r+.35*stain);
        vec3 weather=mix(vec3(.76,.92,1.06),vec3(.74,.75,.64),ochre);
        rock*=mix(vec3(1.),weather*(1.-.28*cleft-.14*pocket+.32*(grit.b-.5)+.25*(chips.b-.5)),limestone);
        rock=mix(rock,vec3(.52,.48,.445),stone*.72*(1.-schist));
        vec3 surveyed=rock*mix(rockAlbedo/vec3(.74,.63,.48),vec3(1.),.35);
        rockAlbedo=mix(surveyed,rockAlbedo,max(arrifana,max(.92*beliche,.80*schist)));
        ${rockWear}
        rock*=1.+cliff*(.32*(chips.b-.5)+.16*(grit.g-.5)-.17*crack);
        float bare=max(cliff,.8*stone);
        rock=mix(rock,rockAlbedo*(mix(mix(.66,.34,schist),1.,max(.29*arrifana,smoothstep(.20,.62,bed3.y))))*(.86+.30*grit.g)*(1.-.42*wet),bare);
        float tilt=sqrt(max(0.,1.-up*up))/max(.2,up), firm=smoothstep(.012,.06,tilt);
        float mark=point.y-foreshore*swashReach(foreshore)+.28*(macro.r-.5)+mix(.04,.13,firm)*(ledge.b-.5)+.046*firm*(chips.g-.5);
        float damp=mix(wet,1.-smoothstep(-.11,.11,mark),.46);
        float residual=.56*(1.-smoothstep(-.37,.16,bed.y-recentHigh+mix(.05,.18,firm)*(ledge.g-.5)));
        // Pale wind-sorted crests and darker consolidated hollows. Use
        // broad sediment changes at distance, with finer grains up close.
        float sorting=.49*macro.g+.19*dimples.r+.32*ledge.b;
        vec3 dryTone=mix(vec3(.865,.738,.567),vec3(.947,.837,.673),smoothstep(.27,.73,sorting));
        vec3 beach=mix(dryTone,vec3(.482,.423,.355),max(damp,residual));
        beach*=1.+.095*swellHeight+.135*ripple+shellTone-.32*prints+.14*looseSand*(steps.r-.5)+.09*(dimples.b-.5);
        beach*=1.-trodden*(.23*pressed+.065*(1.-smoothstep(.25,.6,pocks.b)));
        float drift_=bed.y-recentHigh+.16*(macro.r-.5)+.10*(ledge.b-.5), line=1.-smoothstep(.0,.055,abs(drift_-.03)), older=1.-smoothstep(.0,.05,abs(drift_-.34));
        beach*=1.-(.42*line+.20*older)*smoothstep(.46,.66,.55*steps.b+.45*grit.r)*mix(.4,1.,firm);
        beach*=.953+.094*texture2D(grain,bed.xz*.00043+.7).b;
        float trace=1.-smoothstep(.014,.072,abs(mark+.029*(grit.r-.5)));
        beach*=.905+.055*macro.b+.057*grit.r+.035*chips.r+.038*ledge.g+.019*pale;
        beach*=mix(1.,speckle,.75);
        // Broken bands of shell grit and wrack left by the receding tide.
        float strand=(1.-smoothstep(.03,.27,abs(drift_-.06)))*sand;
        if(strand>.001 && eyeRange<62.){
          vec2 uv=bed.xz*.82;
          vec3 grains=textureGrad(grain,uv,dx.xz*.82,dy.xz*.82).rgb;
          float scatter=smoothstep(.34,.68,steps.b*.56+grit.r*.44);
          float pieces=smoothstep(.61,.82,grains.g+.23*(chips.r-.5));
          float flake=smoothstep(.68,.91,grains.r);
          vec3 washed=mix(vec3(.29,.21,.13),vec3(.97,.91,.77),flake);
          beach=mix(beach,washed,strand*scatter*pieces*(1.-smoothstep(.012,.06,covers)));
        }
        beach*=1.-.25*firm*trace*smoothstep(.25,.7,grit.b+.28*(chips.b-.5));
        vec3 shrub=mix(vec3(.39,.35,.23),vec3(.20,.23,.11),smoothstep(.29,.63,canopy));
        shrub*=.57+.43*ledge.g+.26*chips.b+.20*grit.r;
        vec3 colour=mix(mix(rock,beach,sand),shrub,plants);
        float bluff=landPhoto*smoothstep(4.,9.,bed.y)*smoothstep(.74,.97,up);
        float blend=(1.-sand)*max(bluff,flatLand);
        float fineCover=mix(.40+.30*ledge.g+.46*chips.b+.29*grit.g,.86+.08*grit.r+.07*chips.r,flatLand);
        colour=mix(colour,cover*fineCover,.85*blend);
        colour*=mix(1.,.58+.62*smoothstep(.30,.72,.65*bush.b+.35*twig.b),scrub*growing*(1.-.7*barren));
        vec3 shown=pow(cover,vec3(1.22))*.90;
        shown*=mix(1.,min(1.,.63/max(.01,dot(shown,vec3(.30,.59,.11)))),1.-schist);
        float close=1.-smoothstep(180.,620.,eyeRange);
        float litter=textureGrad(grain,bed.xz/15.+.3,dx.xz/15.,dy.xz/15.).g-.5, tufts=textureGrad(grain,bed.zx/51.+.7,dx.zx/51.,dy.zx/51.).r-.5;
        shown*=1.+smoothstep(.55,.85,up)*(.34*litter+(.20+.30*leafy)*tufts);
        shown*=1.+close*(.20*(grit.g-.5)+.30*(chips.b-.5)+1.1*leafy*(texture2D(foamTile,bed.xz*.31).g-.5)+(1.-leafy)*(1.-smoothstep(.66,.95,up))*(.85*(bed3.y-.45)+.22*(bed3.x-1.6)));
        colour=mix(colour,shown,.96*pictured)*mix(1.,speckle,earth);
        float growth=landPhoto*(1.-sand)*smoothstep(1.7,2.9,bed.y)*smoothstep(.74,.87,up)*(1.-smoothstep(.52,.74,dot(cover,vec3(.3,.59,.11))))
          *(1.-smoothstep(500.,780.,eyeRange))*step(0.,cameraPosition.y);
        #ifdef LOCAL_ROADS
          growth*=1.-lot.a;
        #endif
        if(growth>.02){
          vec3 look=(point-cameraPosition)/eyeRange;
          float into=max(.09,-dot(look,base)), level=max(0.,log2(min(length(dx),length(dy))*.052*float(textureSize(foamTile,0).x)));
          vec2 along=(look-dot(look,base)*base).xz/into, found=bed.xz+along;
          float sunk=1., before=crowns(bed.xz,level)-1.;
          for(int i=1;i<=${scrubSteps};i++){
            float t=float(i)/${scrubSteps}., gap=crowns(bed.xz+along*t,level)-(1.-t);
            if(gap>0.){
              sunk=t-gap/(gap-before)/${scrubSteps}.;
              found=bed.xz+along*sunk;
              break;
            }
            before=gap;
          }
          vec2 toSun=sunDir.xz/max(.2,length(sunDir.xz))*.35;
          float side=crowns(found+toSun,level)-crowns(found-toSun,level), crown=1.-sunk;
          mat2 north=mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x);
          vec2 there=north*(found+vec2(0.,29.));
          vec3 seen=photoTone(textureGrad(ortho,.5+there/1600.,north*dx.xz/1600.,north*dy.xz/1600.).rgb/flown);
          float leaf=textureLod(foamTile,found*.41,level+2.98).g-.5, dryness=textureLod(foamTile,found*.023,0.).b;
          vec3 green=mix(vec3(.18,.205,.125),vec3(.355,.335,.235),smoothstep(.42,.62,dryness+.25*leaf));
          vec3 plant=mix(green,seen*vec3(.95,1.,.82),mix(.42,.80,finely))*(mix(.70,.86,finely)+.42*crown)*(1.+.45*leaf)*(1.-.42*side*directSun);
          vec3 soil=mix(seen,vec3(.60,.52,.40),.35*(1.-finely))*(mix(.80,1.,finely)+.25*leaf*(1.-.6*finely));
          colour=mix(colour,mix(soil,plant,smoothstep(.0,.34,crown)),.85*growth);
        }
        float hueFromPhoto=landPhoto*(1.-sand)*(1.-stone)*max(smoothstep(.55,.75,up),slate*cliff)*smoothstep(120.,500.,eyeRange)*mix(1.-cliff,1.,schist);
        if(hueFromPhoto>0.){
          vec3 chroma=clamp((around-.12)*vec3(1.13,1.12,1.06),.02,1.);
          chroma*=mix(vec3(1.),vec3(1.10,.965,1.),smoothstep(-.03,.01,chroma.g-chroma.r));
          // Shade is blue in the photo: show it grey. Green plants stay green.
          chroma.b=min(chroma.b,chroma.g);
          chroma.r=max(chroma.r,chroma.b);
          chroma/=dot(chroma,vec3(.30,.59,.11));
          colour=mix(colour,dot(colour,vec3(.30,.59,.11))*clamp(chroma,vec3(.7),vec3(1.4)),.75*hueFromPhoto);
        }
        #ifdef LOCAL_ROADS
          vec3 textureColour=lot.rgb*(1.+.21*(chips.g-.5)+.14*(grit.r-.5));
          colour=mix(colour,textureColour,lot.a*blend);
        #endif
        if(feature>1.5) {
          float photo=mapped*up*(1.-smoothstep(746.,800.,extentEN));
          colour=mix(vec3(.42,.40,.38),cover,.78*photo)*(.74+.27*chips.g+.23*grit.r)*(1.-.46*wet);
        }
        colour*=mix(1.,mix(mix(.62,.50,schist),1.14,crag.y)*mix(mix(.84,.74,schist),mix(1.13,1.24,schist),smoothstep(.30,.66,crag.z))*mix(mix(.88,.52,schist),1.05,smoothstep(.10,.60,crag.w)),walled*(1.-.35*plants)*(1.-.44*arrifana));
        // Use the image to classify soil and ground cover even inside a
        // town crop. Actual pavement and wall footprints are drawn below.
        float drySoil=landPhoto*close*(1.-sand)*smoothstep(2.,3.7,bed.y)*smoothstep(.68,.87,up);
        float gravel=.56*chips.g+.28*grit.r+.16*twig.b;
        vec3 path=mix(vec3(.34,.29,.21),vec3(.74,.665,.54),smoothstep(.22,.72,gravel));
        vec3 moss=mix(vec3(.185,.205,.118),vec3(.40,.38,.235),smoothstep(.22,.76,gravel));
        float herbs=leafy*smoothstep(.23,.72,.54*canopy+.46*chips.b);
        vec3 dust=mix(path,gritColour*(.63+.64*gravel),loose);
        colour=mix(colour,mix(dust,moss*(.58+.79*gritColour),herbs),drySoil*mix(.48,.94,loose));
        colour*=1.+sand*loose*.13*(gritColour-vec3(.68,.605,.495));
        colour=mix(colour,mineral,.89*exposure);
        // Arrifana's band of shingle remains darker than the sand at
        // offshore distances. Only its individual stones need to fade.
        if(arrifana>.5 && strandMask.g>.001 && stone<.5){
          float extent=strandMask.g+.29*(ledge.g-.5)+.16*(chips.b-.5)+.14*(macro.r-.5);
          float coverStones=smoothstep(.07,.57,extent)*smoothstep(1.35,2.15,bed.y)
                           *(1.-smoothstep(4.8,6.4,bed.y))*smoothstep(.82,.965,up)*(1.-stone);
          #ifdef LOCAL_ROADS
            coverStones*=1.-lot.a;
          #endif
          vec3 gravelBed=mix(vec3(.29,.269,.246),vec3(.555,.505,.445),smoothstep(.22,.77,.52*chips.r+.48*ledge.b));
          gravelBed*=.74+.52*grit.g;
          if(covers<.16){
            mat2 turn=mat2(.8,.6,-.6,.8);
            vec2 q=bed.xz+.32*(chips.rg-.5)+.048*(grit.rg-.5);
            if(covers<.064) gravelBed=pebbleLayer(gravelBed,q*7.5,sunDir.xz,covers*7.5);
            gravelBed=pebbleLayer(gravelBed,turn*q*3.65,turn*sunDir.xz,covers*3.65);
          }
          colour=mix(colour,gravelBed,coverStones);
        }
        float levelness=smoothstep(.45,.9,up);
        colour*=1.-.16*schist*(1.-sand)*levelness*(1.-arrifana*stone);
        colour*=mix(mix(mix(.86,1.,slate),.80,levelness),.92,sand);
        colour*=daylight((vec3(.49,.53,.59)+.24*up)*sceneTint[6]*mix(1.,.70+.14*up,sceneTint[8].x),vec3(.76,.65,.52),direct,n.y,mix(mix(.40,.25,cliff),.12,plants),dot(n,sunDir));
        float glossy=wet*max(cliff,stone)*(1.-sand);
        if(glossy>.02 && !inMirror()){
          vec3 gaze=normalize(cameraPosition-point), ray=reflect(-gaze,n);
          float facing=max(.02,dot(n,gaze)), rim=clamp(1.-facing,0.,1.), fresnel=.02+.98*rim*rim*rim*rim*rim, h=max(0.,ray.y);
          vec3 glance=mix(mix(horizonLight(ray),sceneTint[3],1.-exp(-8.5*h)),sceneTint[4],1.-exp(-16.*h*h));
          glance=mix(glance,mix(horizonLight(ray),vec3(.74,.785,.825),1.-exp(-7.*h)),smoothstep(.05,.25,cloudBias));
          colour=sqrt(mix(colour*colour,glance*glance,min(.7,fresnel*glossy)));
          vec3 halfway=sunDir+gaze; halfway*=inversesqrt(max(1.e-8,dot(halfway,halfway)));
          float a2=.05, nh=max(0.,dot(n,halfway)), nl=max(0.,dot(n,sunDir)), d=nh*nh*(a2-1.)+1.;
          colour+=min(4.,a2/(3.1416*d*d)*.5/max(1.e-4,nl*sqrt(facing*facing*(1.-a2)+a2)+facing*sqrt(nl*nl*(1.-a2)+a2))*.04*nl)
                  *3.14*sceneTint[5]*vec3(.76,.65,.52)*directSun*open*glossy;
        }
        float soaked=sand*max(damp,residual/.56)*(1.-smoothstep(0.,.03,-point.y));
        if(soaked>.01 && !inMirror()){
          vec3 gaze=(cameraPosition-point)/eyeRange;
          vec2 slow=vec2(.0011,.0046), patchy=vec2(.013,.031);
          float glaze=1.-smoothstep(-.05,.32,mark+.22*(textureGrad(grain,bed.xz*slow+.15,dx.xz*slow,dy.xz*slow).r-.5));
          glaze*=.75+.25*smoothstep(.3,.7,textureGrad(grain,bed.xz*patchy+.6,dx.xz*patchy,dy.xz*patchy).g);
          vec3 wetN=mix(n,base,.75*glaze); wetN*=inversesqrt(max(1.e-8,dot(wetN,wetN)));
          float facing=max(.02,dot(wetN,gaze)), rim=clamp(1.-facing,0.,1.), fresnel=.02+.98*rim*rim*rim*rim*rim;
          vec3 image=mirrored(point,reflect(-gaze,wetN),mix(4.,1.4,glaze));
          image=mix(image,vec3(luma(image)),.25);
          float sheen=min(.9,fresnel*soaked*mix(.15,1.,glaze));
          if(${fine} && glaze>.15 && eyeRange<90. && cameraPosition.y<60.){
            vec3 ray=reflect(-gaze,wetN);
            float run=max(1.e-3,length(ray.xz)), rise=ray.y/run, blur=.003*eyeRange+.06*(1.-glaze), body=0.;
            vec2 way=ray.xz/run;
            for(int first=0;first<${beachCapacity};first+=${partySize}){
              vec2 q=figures[first].xz-bed.xz;
              float ahead=dot(q,way);
              if(figures[first].w<=0. || ahead<-4. || ahead>40. || abs(q.x*way.y-q.y*way.x)>7.) continue;
              for(int i=0;i<${partySize};i++){
                vec4 f=figures[first+i];
                vec2 to=f.xz-bed.xz;
                float along=dot(to,way);
                if(f.w<=0. || along<.05) continue;
                float h=(bed.y+along*rise-f.y)/f.w, aside=abs(to.x*way.y-to.y*way.x);
                float width=mix(mix(mix(.13,.20,smoothstep(.46,.54,h)),.06,smoothstep(.80,.84,h)),.095,smoothstep(.85,.89,h));
                body=max(body,(1.-smoothstep(width-blur,width+blur,aside))*smoothstep(-.02,.01,h)*(1.-smoothstep(.98,1.02,h)));
              }
            }
            vec3 side=-vec3(way.x,0.,way.y);
            vec3 figure=vec3(.24,.22,.20)*daylight((vec3(.49,.53,.59)+.1)*sceneTint[6],vec3(.76,.65,.52),directSun*max(0.,dot(side,sunDir)),0.,.40,dot(side,sunDir));
            image=mix(image,figure,body);
          }
          // Colours here are display values. Their squares are close to linear light.
          colour=sqrt(mix(colour*colour,image*image,sheen));
          float alpha=mix(.24,.07,glaze), a2=alpha*alpha;
          vec3 h=sunDir+gaze; h*=inversesqrt(max(1.e-8,dot(h,h)));
          float nh=max(0.,dot(wetN,h)), nl=max(0.,dot(wetN,sunDir));
          float lobe=a2/(3.1416*(nh*nh*(a2-1.)+1.)*(nh*nh*(a2-1.)+1.));
          float seen=.5/max(1.e-4,nl*sqrt(facing*facing*(1.-a2)+a2)+facing*sqrt(nl*nl*(1.-a2)+a2));
          float edge=clamp(1.-dot(gaze,h),0.,1.), turned=.02+.98*edge*edge*edge*edge*edge;
          float streak=min(6.,lobe*seen*turned*nl)*3.14*directSun*open*soaked*mix(.2,1.,glaze);
          colour=sqrt(colour*colour+.55*(1.-exp(-streak/.55))*sceneTint[5]*sceneTint[5]*vec3(1.,.90,.76));
        }
        if(!inMirror() && cameraPosition.y<320. && point.y>.2 && bed.y<4.6 && up>.93){
          for(int first=0;first<${beachCapacity};first+=${partySize}){
            // Each figure: foot position in xyz, height in w, 0 when unused. The first one stands for its group.
            vec4 start=figures[first];
            vec2 gap=bed.xz-start.xz;
            if(start.w<=0. || dot(gap,gap)>196.) continue;
            for(int i=0;i<${partySize};i++){
              vec4 f=figures[first+i];
              vec2 q=bed.xz-f.xz;
              float d=dot(q,q);
              if(f.w<=0. || d>64.) continue;
              float t=clamp(-dot(q,sunDir.xz)/max(.001,1.-sunDir.y*sunDir.y),0.,
                            max(0.,f.w+f.y-bed.y)/max(.14,sunDir.y));
              float shade=1.-smoothstep(.06,.21+.055*t,length(q+t*sunDir.xz));
              colour*=1.-.23*(1.-smoothstep(.006,.30,d))-.66*direct*shade;
            }
          }
        }
        vec3 hot=max(colour-.79,vec3(0.));
        colour-=exposed*(hot-hot/(1.+4.76*hot));
        #ifdef LOCAL_ROADS
          vec3 mask=texture2D(roadMask,clamp(.5+bed.xz/1600.,.0,1.)).rgb;
          float extent=max(abs(bed.x),abs(bed.z));
          float groundPlane=smoothstep(.46,.86,abs(flatN.y));
          float yard=groundPlane*mask.b*(1.-stone)*(1.-sand)*smoothstep(2.,4.,bed.y);
          vec3 cleared=mix(vec3(.55,.50,.43),vec3(.66,.64,.60),smoothstep(.45,.75,chips.g))*(.86+.28*grit.r);
          cleared=mix(cleared,vec3(.24,.27,.16)*(.8+.4*grit.g),smoothstep(.62,.80,chips.r)*(1.-smoothstep(.55,.8,mask.b)));
          // Small limestone blocks near the walls. Vary course offsets,
          // weathering and joint width. Fade individual joints below a pixel.
          vec2 paving=mat2(.96,.28,-.28,.96)*bed.xz*vec2(5.2,6.8);
          float pixel=max(length(dx.xz),length(dy.xz))*6.8;
          float stones=nearby*smoothstep(.37,.67,yard)*smoothstep(.87,.99,up);
          if(stones>.002){
            // Worn courses wander together. Vary block lengths by row and chip the arrises.
            paving+=.23*(gritColour.rg-.5)+.085*sin(paving.yx*.53);
            float course=fract(sin(floor(paving.y)*17.4)*438.2);
            paving.x=paving.x*(.88+.24*course)+course;
            vec2 block=floor(paving), q=fract(paving)-.5;
            float tone=fract(sin(dot(block,vec2(17.83,71.21)))*2314.19);
            vec2 edge=abs(q)+.078*(gritColour.rg-.5);
            float inset=.49-max(edge.x,edge.y)-(.10+.18*tone)*min(edge.x,edge.y);
            float aa=max(.009,.52*pixel);
            float lip=smoothstep(.015-aa,.015+aa,inset);
            vec3 tile=mix(vec3(.61,.565,.49),vec3(.85,.81,.72),tone);
            tile*=.62+.58*gritColour;
            vec3 pavingColour=mix(vec3(.265,.24,.19),tile,lip);
            cleared=mix(cleared,mix(pavingColour,vec3(.65,.61,.53),smoothstep(.28,1.,pixel)),stones);
          }
          cleared*=mix(vec3(1.),.43+.93*gritColour,loose*(1.-stones));
          cleared*=daylight((vec3(.52,.56,.62)+.20*up)*sceneTint[6],vec3(.76,.65,.52),direct,n.y,.22,dot(n,sunDir));
          colour=mix(colour,cleared,.80*smoothstep(.08,.40,yard));
          colour*=1.-.22*smoothstep(.50,.95,yard);
          colour=mix(colour,vec3(.43,.41,.39)*(.74+.37*direct+.13*grit.g),
                     groundPlane*mask.r*(1.-.62*blend)*(1.-stone)*smoothstep(1.,3.,bed.y)*(1.-smoothstep(725.,790.,extent)));
          float contact=texture2D(roadMask,clamp(.5+bed.xz/640.,0.,1.)).g;
          colour*=1.-.66*contact*(1.-smoothstep(298.,320.,extent));
        #endif
        vec3 eye=normalize(cameraPosition-point);
        vec2 seedUV=.5+(bed.xz+vec2(0.,29.))/1152.;
        float canopyShade=texture2D(roots,seedUV).r*(1.-smoothstep(.39,.57,dot(aerial.rgb,vec3(.3,.59,.11))));
        colour*=1.-.53*(1.-sand)*mapped*canopyShade*smoothstep(.50,.78,up)*(1.-smoothstep(340.,620.,eyeRange));
        if (!inMirror() && sand>.01 && point.y<1.6) colour=shallows(colour,point,eye,tilt,sand*(1.-smoothstep(.75,1.6,point.y)),open);
        gl_FragColor=vec4(point.y<-1.4 ? vec3(0.) : hillAir(colour,point,1.),1.);
      }`
  }));
}

// Keep the bend small on short paddles so the surfer never has to double back.
function paddleTrack(a,b,side=0) {
  const length=Math.hypot(b.x-a.x,b.z-a.z), bend=Math.min(1,length/18);
  const mid={x:(a.x+b.x)/2+side*bend,z:(a.z+b.z)/2-(side ? 0 : 1.2*bend)};
  return trackWay([a,mid,b],side ? 5 : 4);
}
// Choose the turn once at the start. Recomputing the shortest arc while the path
// bends can switch sides midway through a half turn.
function paddleHeading(from,first,now,u) {
  return from+(turnTo(from,first)+turnTo(first,now))*u;
}
// Leave the wave at the roll and height of the last riding frame. As the
// rail releases, the loose board settles, then sinks under the rider again.
function rideBalance(bank,face,high,e,spill,draught) {
  face*=1-softly(e,0,.8);
  if (spill && e>0) {
    bank*=1-softly(e,0,.6);
    high=high*(1-softly(e,0,spill.cause==='sit' ? 1.2 : .5))-draught*softly(e,...spill.climb);
  }
  return {bank,roll:bank+face,lean:bank+.25*face,high};
}
const maxWaiting=48, maxCrew=16, maxPeople=maxWaiting+maxCrew;
function lessonsAt(spot,face,lateral) {
  const {stand,max}=D.maps?.[spot.id] ?? {}, today=day();
  const may=stand && today.ways?.[spot.id]?.[S.hour]?.[5] && face>=.45 && face<=max[0] && !(today.current?.[spot.id]?.[S.hour]?.[2]>=2);
  return may ? stand[0]-lateral : null;
}
function faceWidthScale(k) { return Math.min(1,Math.max(.35,.6/k/4.8)); }
// Seats for all in the water, the other peaks and the lanes to the sand. The wave breaks at z=-29.
function placeLineup(spot,offset,width,arc,tide,face,period,crowd,k,excursion,dark=false,lessons=null) {
  const bases=[], lanes=[];
  const diveRoom=5+Math.min(.72/k,1.4*excursion);
  const angle=spot.facing*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
  const rocks=survey.rocks[spot.id].map(({xy:[e,n],outline})=>
    [e-(spot.shiftE??0),n-(spot.shiftN??0),4+Math.max(...outline.map(([x,y])=>Math.hypot(x-e,y-n)))]);
  function add(x,d,depthNeeded=Math.max(.65,face/.78)) {
    const q=offset+d-29+bendAt(arc,width,x), e=c*x+s*q, n=-s*x+c*q;
    if (rocks.some(([u,v,r])=>Math.hypot(e-u,n-v)<r)) return;
    if (lanes.some(l=>Math.abs(l.x-x)<4.5)) return;
    for (const delta of [-3,0,3]) {
      const depth=tide-groundAt(spot,e+s*delta,n+c*delta);
      if (depth<(delta===0 ? depthNeeded : .65)) return;
    }
    if (bases.some(b=>Math.hypot(b.x-x,b.z+d)<3.8 ||
        (Math.abs(b.x-x)<3 && Math.abs(b.z+d)<diveRoom))) return;
    const place={x,z:-d};
    bases.push(place);
    return place;
  }
  function runs(columns) {
    let room=24;
    for (let d=2;d<=24;d++) {
      if (columns.some(x=>{
        const q=offset-d+bendAt(arc,width,x);
        return tide-groundAt(spot,c*x+s*q,-s*x+c*q)<.15;
      })) {
        room=d-1;
        break;
      }
    }
    return (room-4.5-excursion)*k*period/(2*Math.PI);
  }
  const limit=runs([-12,-6,0]);
  const riding=!dark && face>=.45 && period>=4 && limit>=1.7;
  const visible=crowd ? Math.max(1,crowd[0]) : 1;
  const pupils=lessons===null || !riding ? [] : shallows(lessons,Math.min(4,Math.floor(.25*Math.min(maxWaiting,visible))));
  const everyone=Math.min(maxWaiting,visible)-pupils.length;
  const peaks=peaksOf(spot,face,everyone), home=peaks[0], count=everyone ? Math.max(1,home.count) : 0;
  if (!dark && crowd?.[0]) lanes.push(...shoreLanes().filter(l=>pupils.every(p=>Math.abs(p.x-l.x)>6)));
  if (!riding && count===1) add(-2,35);
  const near=[[-4,39],[4,37],[2,46],[-6,47]];
  const breaks=tide-Math.max(.65,face/.78), rims=new Map();
  // How far outside the fitted line the wave really breaks at x. Bars away from the middle differ.
  function rim(x) {
    const key=Math.round(x);
    if (!rims.has(key)) {
      const line=offset+bendAt(arc,width,x), bed=q=>groundAt(spot,c*x+s*q,-s*x+c*q);
      let found=0, deep=bed(line+90);
      for (let q=line+86;deep<breaks && q>=line-130;q-=4) {
        const h=bed(q);
        if (h>=breaks) { found=q+4*(h-breaks)/(h-deep)-line; break; }
        deep=h;
      }
      rims.set(key,found);
    }
    return rims.get(key);
  }
  const nearer=d=>34+.5*(d-35);
  const drawn=(x,middle)=>{
    let best=x, most=-Infinity;
    for (let to=x-16;to<=x+16;to+=4) { const worth=rim(to)+3*Math.cos(2*Math.PI*(to-middle)/35)-.12*Math.abs(to-x); if (worth>most) { most=worth; best=to; } }
    return x+.72*(best-x);
  };
  for (const [x,d] of near) if (bases.length<count) add(x,nearer(d)+rim(x));
  function gather(peak,want,first=0,fits=()=>true) {
    const seats=[];
    for (let j=first;j<150 && seats.length<want;j++) {
      const u=(.5+.618034*j)%1, v=(.5+.7548777*j)%1, wide=Math.min(1,.4+.6*(j+1)/Math.max(3,want));
      const x=drawn(peak.x+(2*u-1)*1.75*peak.spread*wide,peak.x);
      for (let out=0;out<=16;out+=8) {
        const seat=add(x,34.5+10*v*v+rim(x)+out,Math.max(1,face/.78));
        if (seat && !fits(seat)) bases.pop();
        else if (seat) { seats.push(seat); break; }
        if (!peak.x) break;
      }
    }
    return seats;
  }
  if (home.spread>25) gather(home,count-bases.length,2);
  for (const [x,d] of [[-9,42],[8,42],[12,37],[-13,38],[-1,50],[11,47],[-16,43],[15,42],[-12,48],[6,51],[-19,38],[18,37],[-9,53],
      [-19,48],[-26,39],[27,44],[-33,42],[34,47],[-5,54],[4,53],[15,54],[-17,55],[-39,37],[-13,45],[23,51],[-30,52],[30,34],[-42,44],[40,41],[12,62]]) {
    if (bases.length>=count) break;
    add(x,nearer(d)+rim(x));
  }
  if (bases.length) gather(home,count-bases.length,bases.length);
  for (let d=36;count && !bases.length && d<=150;d+=6) add(4,d+rim(4));
  const others=peaks.slice(1).map(peak=>({...peak,seats:gather(peak,peak.count),limit:runs([peak.x-6,peak.x,peak.x+6])})).filter(p=>p.seats.length);
  for (const {seats} of others) for (const seat of seats) seat.away=true;
  if (lanes.length) {
    const own=survey.access?.[spot.id]?.own ?? 0, pairs=Math.min(maxCrew/2,own,Math.max(2,Math.ceil(everyone/3)));
    const open=b=>lanes.every(l=>{
      const far=Math.max(laneDepth-4,7-b.z), steps=Math.ceil(Math.abs(l.x-b.x)/8);
      for (let i=0;i<=steps;i++) {
        const x=l.x+(b.x-l.x)*i/Math.max(1,steps), q=offset+far-29+bendAt(arc,width,x), e=c*x+s*q, n=-s*x+c*q;
        if (!(tide-groundAt(spot,e,n)>.9) || rocks.some(([u,v,r])=>Math.hypot(e-u,n-v)<r+1)) return false;
      }
      return Math.abs(l.x-b.x)<260;
    });
    const regular=bases.filter(open);
    if (!riding && regular.length===bases.length) regular.shift();
    for (let n=0;n<Math.min(pairs,regular.length);n++) {
      const seat=regular[Math.floor((n+.5)*regular.length/Math.min(pairs,regular.length))], peak=others.find(p=>p.seats.includes(seat));
      const [extra]=gather(peak ?? home,1,bases.length,open);
      if (!extra) continue;
      Object.assign(extra,{visitor:true,extra:true,away:!!peak});
      peak?.seats.push(extra);
      seat.visitor=true;
    }
  }
  function clear(x,d) {
    if (lanes.some(l=>Math.abs(l.x-x)<4)) return false;
    const q=offset+d-29+bendAt(arc,width,x);
    const reach=1.4+Math.min(.72/k,1.4*excursion);
    const e=c*x+s*q, n=-s*x+c*q;
    if (rocks.some(([u,v,r])=>Math.hypot(e-u,n-v)<r+reach)) return false;
    for (const lateral of [-1.4,0,1.4]) for(let i=-2;i<=2;i++){
      const depth=tide-groundAt(spot,e+c*lateral+s*i*reach/2,n-s*lateral+c*i*reach/2);
      if (!(depth>.42)) return false;
    }
    return true;
  }
  if (riding || bases.length>1) for(const b of bases) {
    let room=2.2;
    for(const other of bases) {
      if (other.z>b.z && Math.abs(other.x-b.x)<3) {
        room=Math.min(room,Math.max(.35,other.z-b.z-diveRoom));
      }
    }
    b.chase=room;
  }
  function shorePath(x) {
    const start=offset+laneDepth-29+bendAt(arc,width,x);
    function depth(at,side=0) {
      const q=start-at;
      return tide-groundAt(spot,c*(x+side)+s*q,-s*(x+side)+c*q);
    }
    let distance=0, waterline=0, shoal=Infinity;
    const levels=[];
    for(let at=0;at<=300;at++){
      const h=depth(at);
      if (!Number.isFinite(h)) return;
      const q=start-at, e=c*x+s*q, n=-s*x+c*q;
      if (rocks.some(([u,v,r])=>Math.hypot(e-u,n-v)<r+3)) return;
      levels.push(-h);
      if(h>=.62) {
        if(distance && shoal<.3) return;
        distance=at;
        shoal=Infinity;
      } else if(distance) shoal=Math.min(shoal,h);
      if (h>.45 && (depth(at,-2)<.1 || depth(at,2)<.1)) return;
      if (!waterline && h<=0) {
        if (distance<24 || at-distance>110) return;
        waterline=at;
      }
      if (h<.62 && distance) {
        if (Math.abs(levels[at]-levels[at-1])>.2 ||
            [-1,1].some(side=>!(Math.abs(depth(at,side)-h)<=.2))) return;
      }
      if (!waterline) continue;
      if (h>0 || at-waterline>45 || -h>1.1) return;
      if (at-waterline>=6 && -h>=.3) return {x,distance,landing:at,levels};
    }
  }
  function shoreLanes() {
    const {enter=0,leave=0}=survey.lineups?.[spot.id] ?? {}, lateral=spot.lateral??0, found=[];
    for (const goal of [enter-lateral,leave-lateral]) {
      const at=Math.max(-150,Math.min(150,goal));
      let best;
      for (let j=0;j<=60 && !best;j++) for (const x of j ? [at+5*j,at-5*j] : [at]) {
        if (Math.abs(x)>210 || peaks.some(p=>Math.abs(p.x-x)<Math.max(24,p===home ? 30 : 0)) || found.some(l=>Math.abs(l.x-x)<12)) continue;
        if ((best=shorePath(x))) break;
      }
      if (best) found.push(best);
    }
    return found;
  }
  function shallows(middle,most) {
    const places=[], deep=Math.min(1.05,Math.max(.6,.75*face/.78));
    for (let j=0;j<24 && places.length<most;j++) {
      const x=middle+5.4*(j%2 ? 1 : -1)*Math.ceil(j/2)+1.6*Math.sin(2.4*j), at=d=>{ const q=offset+d-29+bendAt(arc,width,x); return [c*x+s*q,-s*x+c*q]; };
      const depth=d=>tide-groundAt(spot,...at(d)), dry=d=>{ const [e,n]=at(d); return rocks.some(([u,v,r])=>Math.hypot(e-u,n-v)<r+5); };
      let from=60;
      while (from>-160 && !(depth(from)<deep)) from-=.5;
      from-=2.5*((.618*j)%1);
      let to=from;
      while (from-to<46 && depth(to)>.36 && !dry(to)) to-=.5;
      if (from-to<9 || !(depth(from-(from-to)/2)<depth(from)+.1) || dry(from+3) || !Number.isFinite(depth(from))) continue;
      places.push({x,z:-from,run:Math.min(28,from-to),pupil:true,school:Math.abs(Math.round(middle))%4});
    }
    return places;
  }
  const crowdOf=[...spot.id].reduce((n,c)=>(31*n+c.charCodeAt(0))%997,7), steep=faceWidthScale(k);
  bases.push(...pupils);
  bases.forEach((b,i)=>{ b.i=i; b.who=surferOf(crowdOf+i,face,b.pupil,steep); });
  const route={bases,all:bases,limit:riding ? limit : 0,clear,way:home.way,centre:0,spread:home.spread,lanes};
  route.others=riding ? others.map(({x,way,seats,limit,spread})=>({bases:seats,all:bases,limit,clear,way,centre:x,spread,lanes})).filter(p=>p.limit>=1.7) : [];
  return route;
}
const laneDepth=66;

// Camera per beach, set by hand. turn in degrees [phone, computer]: 0 looks out to sea, + looks left.
const looks={
  arrifana:{turn:[-72,-66]},
  'arrifana-point':{turn:[-80,-85]},
  'vale-figueira':{turn:[-68,-80]},
  bordeira:{turn:[64,78]},
  'carrapateira-left':{turn:[-66,-68],near:44},
  amado:{turn:[-72,-62]},
  cordoama:{turn:[-78,72]},
  castelejo:{turn:[74,68]},
  'ponta-ruiva':{turn:[-66,-68]},
  telheiro:{turn:[64,62]},
  beliche:{turn:[-30,-50]},
  tonel:{turn:[-67,-72]},
  mareta:{turn:[-60,-62]},
  martinhal:{turn:[21,28]},
  barranco:{turn:[-62,-62]},
  ingrina:{turn:[-70,-62]},
  'zavial-point':{turn:[-70,-80]},
  'zavial-beach':{turn:[74,70]},
  salema:{turn:[-86,-80]},
  'cabanas-velhas':{turn:[-82,-85]},
  burgau:{turn:[-86,-75]},
  'luz-beach':{turn:[76,74]},
  'porto-de-mos':{turn:[-88,-80]},
  'meia-praia':{turn:[-58,-65]},
  vau:{turn:[-66,-75]},
  'praia-da-rocha':{turn:[60,75]},
};
const lookAt=(id,wide)=>{
  const {turn,near=18}=looks[id];
  return {rise:wide ? .8 : .55,side:.5,near,turn:turn[+wide]*Math.PI/180};
};
const rideShares=[1,.8,.6,.45,.3,.2], besidePeak=[26,26,22,17,12,9];
// All points the camera must show on this day, at every light hour. z runs towards the sand.
function dayCloud(spot) {
  const date=day(), section=breakFrame(spot), people=rideShares.map(()=>[]), paths=rideShares.map(()=>[]), grounds=[];
  const a=spot.facing*Math.PI/180, c=Math.cos(a), s=Math.sin(a), arc=new Float32Array(baySize);
  let high=0;
  const thin=points=>[...new Map(points.map(p=>[p.map((v,i)=>Math.round(v/(i===1 ? 1 : 2))).join(),p])).values()];
  for (const hour of date.light) {
    const i=D.hours.indexOf(hour), row=date.h[spot.id][i], face=row[0], tide=date.sea[i], period=row[5] || 8;
    if (face==null) continue;
    const fit=breakContour(section,tide,face,arc), width=fit?.width ?? 0;
    const offset=fit?.offset ?? offshoreDistance(section,tide,face), k=waveNumber(period,face);
    const excursion=.5*face/Math.tanh(k*Math.max(.2,face/.78));
    const {bases,limit}=placeLineup(section,offset,width,arc,tide,face,period,date.crowd?.[spot.id]?.[i],k,excursion);
    const at=(x,y,z,list)=>list.push([x,y,z-bendAt(arc,width,x)]);
    const drift=Math.min(.72/k,excursion);
    for (const {x,z} of bases) people.forEach((list,i)=>{ if (Math.abs(x)<besidePeak[i]) for (const move of [-drift,drift]) { at(x,0,z+move,list); at(x,1.1,z+move,list); } });
    rideShares.forEach((ride,i)=>{
      const list=paths[i], reach=limit ? ride*Math.min(28,18*face) : 0, end=-29+ride*(29+Math.min(22,14*face-14));
      if (reach) { at(-reach,0,end,list); at(-reach/2,1.8,end-8,list); at((bases.length>1 ? .75 : .55)*reach,0,bases.length>1 ? end : end-6,list); }
      const beside=ride<.45 ? 7+12*ride : 12+6*ride, close=Math.min(8,beside-2);
      for (const x of [-beside,-close,0,close,beside]) at(x,face,-29,list);
      at(-close,0,-26+10*ride,list); at(close,0,-26+10*ride,list);
    });
    high=Math.max(high,face);
    grounds.push((x,z)=>{ const q=offset-29-z; return groundAt(section,c*x+s*q,c*q-s*x)-tide; });
  }
  return {shares:paths.map((p,i)=>thin([...people[i],...p])),high,ground:(x,z)=>grounds.reduce((top,f)=>Math.max(top,f(x,z)),-Infinity)};
}
// Camera height needed to see over the land. land(t): t is 0 at the focus, 1 below the camera.
function clearView(span,land) {
  let top=0;
  for (let i=4;i<32;i++) {
    const t=i/32, y=land(t), u=Math.min(1,Math.max(0,y/12)), v=Math.min(1,Math.max(0,(t-.125)/.125));
    if (y>0) top=Math.max(top,(y+(4+.07*span*t*(1-t))*u*u*(3-2*u))*v*v*(3-2*v)/t);
  }
  return top;
}
function covers(points,{left,top}) {
  const under=points.filter(p=>p[1]>top), beside=points.filter(p=>p[0]>left);
  return under.some(([x,y])=>x>left || beside.some(([u,v])=>v>top || y+(v-y)*(left-x)/(u-x)>top));
}
// The nearest camera that fits all points into the free box. look.rise: 0 low over the water, 1 high.
function frameShot(cloud,look,box,focal,reach=.4) {
  const s=Math.sin(look.turn), c=Math.cos(look.turn), {w,h,corner}=box;
  const all=cloud.points.map(([x,y,z])=>[c*x-s*z,y,-s*x-c*z]);
  let first=Infinity, last=-Infinity;
  for (const p of all) { first=Math.min(first,p[2]); last=Math.max(last,p[2]); }
  const low=Math.max(2.4,1.2+1.4*cloud.high);
  let best=null;
  for (let near=look.near;near<420;near*=1.03) {
    const start=near-first, axis=reach*(last-first)+near;
    function shoot(height) {
      const pitch=Math.atan2(height,axis), cos=Math.cos(pitch), sin=Math.sin(pitch), middle=box.sky==null ? h/2 : box.sky+focal*Math.tan(pitch);
      if (box.sky==null && middle-focal*sin/cos<box.roof) return null;
      let from=-Infinity, to=Infinity;
      for (const p of all) {
        p[3]=((p[2]+start)*cos+(height-p[1])*sin)/focal;
        p[4]=middle+((height-p[1])*cos-(p[2]+start)*sin)/p[3];
        if (p[4]>box.bottom) return null;
        from=Math.max(from,p[0]-(box.right-w/2)*p[3]); to=Math.min(to,p[0]-(box.left-w/2)*p[3]);
      }
      if (from>to) return null;
      for (const side of [look.side,.5,.25,0,.75,1]) {
        const across=to+(from-to)*side;
        if (corner && covers(all.map(p=>[w/2+(p[0]-across)/p[3],p[4]]),corner)) continue;
        const x=c*across+s*start, z=-s*across+c*start;
        if (height<cloud.ground(x,z)+3.5) return null;
        const over=clearView(axis,t=>cloud.ground(x-s*axis*(1-t),z-c*axis*(1-t)));
        if (height<over) return null;
        return {x:x-s*axis,z:z-c*axis,axis,height,shift:middle/h,near,head:focal/Math.hypot(axis,height)};
      }
      return null;
    }
    let top=null;
    for (let height=Math.max(low,.4*axis);height>=low && !top;height=height>low && height*.93<low ? low : height*.93) top=shoot(height);
    if (!top) continue;
    best=top;
    for (const rise of [look.rise,(1+look.rise)/2]) { const shot=rise<1 && shoot(low+(top.height-low)*rise); if (shot) { best=shot; break; } }
    break;
  }
  return best && reach>0 && cloud.ground(best.x,best.z)>0 ? frameShot(cloud,look,box,focal,Math.max(0,reach-.13)) ?? best : best;
}

// Turns the camera in steps of 10 degrees until the view is clear. head: pixels per metre at the focus.
function findShot(spot,look,box,focal) {
  const {shares,...cloud}=dayCloud(spot), wide=box.w>box.h;
  for (const step of [0,1,-1,2,-2,3,-3,4,-4,5,6,7,8]) {
    const turned={...look,turn:look.turn+step*Math.sign(look.turn||1)*Math.PI/18};
    let shot=null;
    for (const points of wide ? shares.slice(0,2) : shares) {
      shot=frameShot({...cloud,points},turned,box,focal) ?? shot;
      if (shot?.head>=(wide ? 24 : 15)) break;
    }
    if (shot) return {look:turned,shot};
  }
  return {look,shot:{x:0,z:-22,axis:60,height:9,shift:box.sky==null ? .5 : (box.sky+focal*.15)/box.h,head:0}};
}

// Meshes a distance field in millimetres, output in metres. paint() gets open: 1 exposed, 0 in a fold.
function carve(T,field,axes,paint,spread=null) {
  const [X,Y,Z]=axes, S=spread ?? Z.map(()=>1), n=axes.map(a=>a.length), row=n[0], page=n[0]*n[1];
  const values=new Float32Array(page*n[2]), ids=new Int32Array(values.length).fill(-1);
  const block=4, spans=axes.map(a=>Array.from({length:Math.ceil(a.length/block)},(_,i)=>{
    const from=a[Math.max(0,i*block-1)], to=a[Math.min(a.length-1,i*block+block)];
    return [.5*(from+to),.6*(to-from)];
  }));
  for (let k=0;k<n[2];k+=block) for (let j=0;j<n[1];j+=block) for (let h=0;h<n[0];h+=block) {
    const [u,wide]=spans[0][h/block], [v,tall]=spans[1][j/block], [w,deep]=spans[2][k/block];
    const s0=S[Math.max(0,k-1)], s1=S[Math.min(n[2]-1,k+block)], s=.5*(s0+s1), tilt=.5*Math.abs(s0-s1);
    const middle=field(u*s,v*s,w), clear=Math.abs(middle)>Math.hypot(wide*s+tilt*Math.abs(u),tall*s+tilt*Math.abs(v),deep);
    for (let c=k;c<Math.min(k+block,n[2]);c++) for (let b=j;b<Math.min(j+block,n[1]);b++) for (let a=h;a<Math.min(h+block,n[0]);a++)
      values[a+b*row+c*page]=clear ? middle : field(X[a]*S[c],Y[b]*S[c],Z[c]);
  }
  const corners=[0,1,row,row+1,page,page+1,page+row,page+row+1];
  const xyz=[], normals=[], rgb=[], faces=[];
  for (let k=0;k<n[2]-1;k++) for (let j=0;j<n[1]-1;j++) for (let h=0;h<n[0]-1;h++) {
    const at=h+j*row+k*page;
    let inside=0;
    for (const c of corners) if (values[at+c]<0) inside++;
    if (!inside || inside===8) continue;
    const q=[0,0,0];
    let crossed=0;
    for (let c=0;c<8;c++) for (let a=0;a<3;a++) {
      if (c>>a&1) continue;
      const u=values[at+corners[c]], v=values[at+corners[c|1<<a]];
      if (u<0===v<0) continue;
      for (let b=0;b<3;b++) q[b]+=(c>>b&1)+(a===b ? u/(u-v) : 0);
      crossed++;
    }
    const wide=X[h+1]-X[h], tall=Y[j+1]-Y[j], deep=Z[k+1]-Z[k], fan=S[k]+(S[k+1]-S[k])*q[2]/crossed, cell=Math.max(wide*fan,tall*fan,deep);
    let x=(X[h]+wide*q[0]/crossed)*fan, y=(Y[j]+tall*q[1]/crossed)*fan, z=Z[k]+deep*q[2]/crossed;
    let nx,ny,nz,steep;
    for (let pass=0;pass<2;pass++) {
      const d=field(x,y,z), e=1.2;
      nx=field(x+e,y,z)-field(x-e,y,z); ny=field(x,y+e,z)-field(x,y-e,z); nz=field(x,y,z+e)-field(x,y,z-e);
      const length=Math.hypot(nx,ny,nz) || 1;
      nx/=length; ny/=length; nz/=length;
      steep=Math.max(.3,length/(2*e));
      if (!pass) { const step=Math.max(-cell,Math.min(cell,d/steep)); x-=step*nx; y-=step*ny; z-=step*nz; }
    }
    ids[at]=xyz.length/3;
    const open=Math.max(0,Math.min(1,(.5*field(x+7*nx,y+7*ny,z+7*nz)/7+.5*field(x+18*nx,y+18*ny,z+18*nz)/18)/steep));
    xyz.push(.001*x,.001*y,.001*z);
    normals.push(nx,ny,nz);
    rgb.push(...paint(x,y,z,open));
  }
  const steps=[1,row,page];
  for (let k=1;k<n[2]-1;k++) for (let j=1;j<n[1]-1;j++) for (let h=1;h<n[0]-1;h++) {
    const at=h+j*row+k*page;
    for (let a=0;a<3;a++) {
      const from=values[at]<0;
      if (from===values[at+steps[a]]<0) continue;
      const u=steps[(a+1)%3], v=steps[(a+2)%3];
      const [p,q,r,s]=[ids[at-u-v],ids[at-v],ids[at],ids[at-u]];
      const same=(i,j)=>normals[3*i]*normals[3*j]+normals[3*i+1]*normals[3*j+1]+normals[3*i+2]*normals[3*j+2];
      const [f,g,m,o]=same(p,r)>=same(q,s) ? [p,q,r,s] : [q,r,s,p];
      if (from) faces.push(f,g,m,f,m,o);
      else faces.push(f,m,g,f,o,m);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(faces);
  return g;
}
const gridLines=(from,to,fine,coarse=fine,a=from,b=to)=>{
  const up=(x,end)=>{ const list=[]; for (let step=fine;x<end;) { step=Math.min(coarse,step*1.33); list.push(x+=step); } return list; };
  const inner=Math.max(1,Math.round((b-a)/fine));
  return [...up(-a,-from).reverse().map(v=>-v),...Array.from({length:inner+1},(_,i)=>a+(b-a)*i/inner),...up(b,to)];
};
const softMin=(a,b,k)=>{ const h=Math.max(0,k-Math.abs(a-b)); return Math.min(a,b)-.25*h*h/k; };
const ellipsoid=(x,y,z,a,b,c)=>{
  const u=Math.hypot(x/a,y/b,z/c), v=Math.hypot(x/(a*a),y/(b*b),z/(c*c));
  return v>0 ? u*(u-1)/v : -Math.min(a,b,c);
};
const digit=(x,y,z,ax,ay,az,bx,by,bz,ra,rb)=>{
  const ux=bx-ax,uy=by-ay,uz=bz-az, px=x-ax,py=y-ay,pz=z-az;
  const t=Math.max(0,Math.min(1,(px*ux+py*uy+pz*uz)/(ux*ux+uy*uy+uz*uz)));
  return Math.hypot(px-t*ux,py-t*uy,pz-t*uz)-ra-t*(rb-ra);
};
const folded=(open,depth,red,r=1,g=1,b=1)=>{
  const shut=depth*(1-open);
  return [r*(1-.8*shut),g*(1-shut)*(1-.10*red),b*(1-1.04*shut)*(1-.10*red)];
};
const hairline=[[0,68],[.22,71],[.45,77],[.68,72],[.84,52],[.98,38],[1.10,16],[1.18,-6],[1.30,-10],[1.42,20],[1.62,24],[1.80,0],[2.0,-30],[2.4,-50],[3.2,-58]];
function aboveHairline(ax,y,z) {
  const turn=Math.atan2(ax,z+8);
  let i=1;
  while (i<hairline.length-1 && hairline[i][0]<turn) i++;
  const [a,low]=hairline[i-1], [b,high]=hairline[i], t=Math.min(1,(turn-a)/(b-a)), rise=(high-low)/(b-a)/80;
  return (y-low-(high-low)*t*t*(3-2*t))/Math.hypot(1,rise);
}
// Head in millimetres, origin between the ears, +z ahead. rough: cell of a coarse mesh, drops fine parts.
function headField(x,y,z,rough=0) {
  const ax=Math.abs(x);
  let d=ellipsoid(x,y-42,z+14,73,78,97);
  d=softMin(d,ellipsoid(x,y-34,z-25,59,52,59),24);
  d=softMin(d,ellipsoid(x,y-10,z+46,56,48,52),24);
  if (y<32) d=softMin(d,digit(x,y,z,0,-46,-24,0,-122,-50,50,47),22);
  if (y>-75 && d<30 && z<100) {
    const above=aboveHairline(ax,y,z);
    if (above>-4) {
      const turn=Math.atan2(x,z+20), lift=y*.02;
      const locks=Math.sin(turn*11+2.1*Math.sin(lift*2.6+turn*2))+.7*Math.sin(turn*19-lift*4)+.8*Math.sin(.07*y+.05*z+turn*4);
      const grown=Math.min(1,(above+4)/30), top=Math.max(0,Math.min(1,(y-10)/70));
      d-=grown*(2-grown)*(5.5+5*top+(1.4+1.0*top)*locks*Math.min(1,.02*Math.hypot(x,z+20)));
    }
  }
  if (z>-72 && y<72) {
    d=softMin(d,ellipsoid(x,y+20,z-20,61,58,57),26);
    d=softMin(d,ellipsoid(x,y+58,z-42,38,42,41),26);
    d=softMin(d,digit(ax,y,z,54,-18,-2,42,-64,6,12,11),24);
    d=softMin(d,digit(ax,y,z,42,-64,6,12,-97,63,11,13),22);
    d=softMin(d,ellipsoid(ax-32,y+42,z-38,24,30,28),24);
    d=softMin(d,digit(ax,y,z,42,-19,57,62,-9,18,12,8),22);
  }
  if (y<0) d=softMin(d,digit(ax,y,z,48,-34,-22,12,-120,-14,10,7),16);
  if (z>16) {
    d=softMin(d,ellipsoid(x,y+98,z-68,19,13,16),14);
    d=softMin(d,digit(ax,y,z,7,17,76,46,18,56,8,8),18);
    d=-softMin(-d,ellipsoid(ax-31,y-2,z-90,17,10,15),15);
    d=softMin(d,ellipsoid(ax-32,y-2,z-63,16,13,13.5),4);
    d=softMin(d,digit(x,y,z,0,13,77,0,-28,95,6,6.5),13);
    d=softMin(d,ellipsoid(x,y+33,z-96,8.5,7.5,9),8);
    d=softMin(d,ellipsoid(ax-10.5,y+35,z-84,6,6.5,9.5),8);
    if (rough<6) d=-softMin(-d,ellipsoid(ax-6,y+43.5,z-89,3.2,2.8,5),4);
    d=softMin(d,digit(ax,y,z,0,-59.5,79,21,-63.5,66,6,3.4),10);
    d=softMin(d,digit(ax,y,z,0,-70.5,77.5,19,-67,66,7,4),10);
    if (rough<6) d=-softMin(-d,digit(ax,y,z,0,-65,88.5,21,-65.4,75,1.6,.8),5);
    d=-softMin(-d,ellipsoid(x,y+82,z-90,17,5,8),12);
  }
  if (ax>50 && z<30) {
    const ex=ax-73-.30*(-z-6), ey=y+4, ez=z+12+.22*(y+4), slim=1+.009*Math.max(0,-ey);
    let ear=ellipsoid(ex,ey,ez*slim,6.5+.35*rough,30.5,18);
    if (!rough) ear=-softMin(-ear,ellipsoid(ex-7.5,ey-3,ez-1,6.5,19,10.5),4);
    d=softMin(d,ear,8+rough);
  }
  return Math.max(d,-152-y);
}
// Vertex colour is data for the shader: open to light, blood under the skin, distance from the hairline.
function headShape(T,cell) {
  const coarse=Math.min(2.4*cell,20), z=gridLines(-142,122,cell,coarse,58,102);
  const spread=z.map(v=>{ const t=Math.max(0,Math.min(1,(62-v)/150)); return 1+1.25*t*t*(3-2*t); });
  const rough=cell>4 ? Math.min(cell,16) : 0;
  return carve(T,(x,y,z)=>headField(x,y,z,rough),[gridLines(-88,88,cell,coarse,-42,42),gridLines(-148,150,cell,coarse,-86,26),z],(x,y,z,open)=>{
    const ax=Math.abs(x), near=(a,b,c,r)=>Math.max(0,1-Math.hypot(ax-a,y-b,z-c)/r);
    const lip=z>56 ? Math.max(0,1-Math.hypot(x/25,(y+65)/8.5)) : 0;
    const blood=1.1*Math.min(.75,1.6*lip)+.55*near(44,-26,62,36)+.55*near(0,-30,98,26)+(ax>74 && y<35 && z<14 ? .5 : 0);
    return [open,Math.min(1,blood),Math.max(-1,Math.min(1,aboveHairline(ax,y,z)/20))];
  },spread);
}
// Hand in millimetres: fingers along +y, palm towards +z, thumb on +x.
const fingerBones=(()=>{
  const chains=[];
  for (const [x,y,splay,radius,curl,...bones] of [[27,49,.10,9.3,.16,41,25,21],[9,54,.02,9.6,.20,46,29,21],
                                                  [-9,50,-.05,9.2,.26,42,27,21],[-26,40,-.16,8,.32,32,20,19]]) {
    let at=[x,y,-2], bend=curl;
    bones.forEach((length,i)=>{
      const to=[at[0]+length*Math.sin(splay)*Math.cos(bend),at[1]+length*Math.cos(bend),at[2]+length*Math.sin(bend)];
      chains.push([...at,...to,radius-1.1*i,radius-1.1*(i+1)]);
      at=to;
      bend+=curl+.12;
    });
  }
  return chains;
})();
function handField(x,y,z) {
  let d=ellipsoid(x,y+34,z-1,30,30,15);
  for (const [a,b,h] of [[13,27,49],[5,9,54],[-5,-9,50],[-13,-26,40]])
    d=softMin(d,digit(x,y,z,a,-42,0,b,h,-2,14,10.5),11);
  d=softMin(d,ellipsoid(x-22,y+18,z-9,16,27,13),12);
  d=softMin(d,digit(x,y,z,0,-40,-1,0,-85,-2,23,25),16);
  let fingers=1e3;
  for (const f of fingerBones) fingers=Math.min(fingers,digit(x,y,z,...f));
  d=softMin(d,fingers,5);
  const thumb=Math.min(digit(x,y,z,28,-22,8,50,14,16,13,10.5),digit(x,y,z,50,14,16,57,44,21,10.5,8.5));
  return softMin(d,thumb,9);
}
function handShape(T,cell) {
  return carve(T,handField,[gridLines(-52,82,cell),gridLines(-84,170,cell),gridLines(-34,92,cell)],(x,y,z,open)=>{
    const palm=Math.max(0,Math.min(1,(z-2-.14*Math.max(0,y-50))/9)), red=.5*Math.max(0,1-Math.abs(y-52)/14)+(y>112 ? .5 : 0);
    return folded(open,.40,.9*red,1+.10*palm,1+.17*palm,1+.20*palm);
  });
}
// Foot in millimetres: ankle over the origin, toes along +z, big toe on +x, sole at y=-41.
function footField(x,y,z) {
  let d=digit(x,y,z,0,48,-3,0,4,-6,31,33);
  d=softMin(d,ellipsoid(x,y+14,z+34,29,27,30),18);
  d=softMin(d,digit(x,y,z,1,-4,8,8,-24,98,30,17),18);
  d=softMin(d,digit(x,y,z,-10,-18,0,-20,-29,92,22,14),14);
  d=softMin(d,ellipsoid(x-22,y+27,z-112,20,14,24),12);
  d=softMin(d,ellipsoid(x+14,y+29,z-103,24,12,24),12);
  d=softMin(d,ellipsoid(Math.abs(x)-31,y-6,z+6,8,12,11),9);
  d=softMin(d,digit(x,y,z,0,44,-28,0,-8,-49,10,14),14);
  let toes=digit(x,y,z,29,-28,122,27,-31,160,12.5,11);
  for (const [a,b,h,r] of [[11,9,161,8.6],[-4,-7,153,8.1],[-18,-22,142,7.6],[-31,-35,128,7.2]])
    toes=Math.min(toes,digit(x,y,z,a,-28,112,b,-32,h,r+.8,r));
  d=softMin(d,toes,4);
  d=-softMin(-d,ellipsoid(x-30,y+44,z-42,20,13,36),10);
  return -softMin(-d,y+41,3);
}
function footShape(T,cell) {
  return carve(T,footField,[gridLines(-56,56,cell),gridLines(-48,62,cell),gridLines(-74,184,cell)],(x,y,z,open)=>{
    const red=(z>126 ? .5 : 0)+(z<-44 ? .4 : 0);
    const nail=z>146-.42*Math.abs(x-27) && y>-24 && open>.7 ? 1.12 : 1;
    return folded(open,.42,red,nail,nail,nail);
  });
}

// All surfers and boards, instanced. Yaw 0 points to the beach (+z), and -z is metres out to sea.
function makeRider(T,scene,sea,camera,volume) {
  // Map of waiting boards for the water shader, 1 m per cell round the camera: offset x, z, heading, strength.
  const cells=new Uint8Array(64*64*4), saved=new Uint8Array(cells.length);
  const current=new Uint32Array(cells.buffer), previous=new Uint32Array(saved.buffer);
  sea.waiting={value:new T.DataTexture(saved,64,64)};
  sea.hasWaiting={value:false};
  function markBoard(x,z,yaw,amount){
    const ox=Math.floor(camera.position.x)-32, oz=Math.floor(camera.position.z)-32;
    const a=Math.floor(x)-ox,b=Math.floor(z)-oz;
    if(a<2 || a>61 || b<2 || b>61) return;
    if(!sea.hasWaiting.value) cells.fill(0);
    sea.hasWaiting.value=true;
    const dx=.75*Math.sin(yaw),dz=.75*Math.cos(yaw);
    const axis=Math.atan2(2*dx,riderZ(sea,x+dx,dz)-riderZ(sea,x-dx,-dz));
    const heading=Math.round((axis+tau)%tau*255/tau);
    for(let j=b-2;j<=b+2;j++) for(let i=a-2;i<=a+2;i++){
      const k=4*(i+64*j);
      // 51 steps per metre, +-2.5 m from the cell centre. Must match the decoding under BOARD_CONTACT.
      cells[k]=Math.round((x-ox-i+2)*51);
      cells[k+1]=Math.round((z-oz-j+2)*51);
      cells[k+2]=heading;
      cells[k+3]=Math.round(255*amount);
    }
  }
  // State of the board being drawn. angles: yaw, roll. dive: depth 0 to 1, pitch. part() packs them per instance.
  const anchor = new T.Vector3(), angles = new T.Vector2(), dive = new T.Vector2();
  const material = new T.ShaderMaterial({
    vertexColors:true,
    uniforms:sea,
    vertexShader: `
      uniform highp sampler2D footing;
      // x: footing column, its fraction is .45 * calm. y: roll of the board.
      attribute vec2 foot;
      // x dive depth, y pitch, z gloss (also the kind of surface), w grounded: 1 stands on land, not on the water.
      attribute vec4 duck;
#ifdef JACKET
      // x arch of the back in metres, y twist of hips against shoulders in radians, z 1 for a woman.
      attribute vec4 flex;
#endif
      varying vec4 materialNormal;
      varying vec3 toEye, onBody, local;
      varying vec3 tint, baked;
      varying float level, height, ground;
      void main(){
        int column=int(foot.x+.01);
        vec3 set=texelFetch(footing,ivec2(column,3),0).xyz, origin=vec3(set.x,0.,set.y);
        vec2 pose=vec2(set.z,foot.y);
        vec3 dir = vec3(sin(pose.x),0.,cos(pose.x));
        vec3 bow=texelFetch(footing,ivec2(column,0),0).xyz, tail=texelFetch(footing,ivec2(column,1),0).xyz;
        vec4 middle=texelFetch(footing,ivec2(column,2),0);
        vec3 surface=middle.xyz;
        vec3 centre = surface;
        centre.y = mix(centre.y,-.55,duck.x);
        vec3 lie=normalize(bow-tail);
        // Steepest pitch taken from the wave: a ridden board follows the face, a calm one lies flatter.
        float most=mix(.85,.27,fract(foot.x+.01)/.46);
        lie.y=clamp(lie.y,-most,most);
        vec3 forward = normalize(mix(normalize(lie),dir,min(1.,duck.x))+vec3(0.,duck.y,0.));
        if(duck.w>0.){
          centre=mix(centre,origin-vec3(0.,0.,middle.w),duck.w);
          forward=normalize(mix(forward,dir,duck.w));
        }
        vec3 right = normalize(cross(vec3(0.,1.,0.),forward));
        vec3 up = cross(forward,right);
        centre+=up*max(0.,dot(.5*(bow+tail)-surface,up))*(1.-min(1.,duck.x))*(1.-duck.w);
        mat3 basis = mat3(right*cos(pose.y)+up*sin(pose.y),up*cos(pose.y)-right*sin(pose.y),forward);
        vec3 form=position, facing=normal;
#ifdef JACKET
        float y=position.y, up1=clamp(y,0.,1.);
        vec4 off=vec4((y+.02)/.20,(y-.40)/.17,(y-.665)/.105,(abs(position.x)-.070)/.062), near=exp(-off*off);
        float hips=near.x, waist=near.y;
        form.x*=1.+flex.z*(.105*hips-.115*waist);
        form.z*=1.+flex.z*(.06*hips-.10*waist);
        float swell=flex.z*near.z*near.w*step(0.,position.z);
        form.z+=.036*swell;
        facing.y+=3.*swell*(y-.665);
        float turned=-flex.y*(1.-smoothstep(-.05,.80,y)), ct=cos(turned), st=sin(turned);
        form.xz=vec2(ct*form.x+st*form.z,ct*form.z-st*form.x);
        facing.xz=vec2(ct*facing.x+st*facing.z,ct*facing.z-st*facing.x);
        form.z+=flex.x*(y<0. ? 3.*y : y>1. ? 3.*(1.-y) : 4.*y*(1.-y));
        facing.y-=facing.z*flex.x*4.*(1.-2.*up1);
#endif
        vec3 p = centre + basis*(instanceMatrix*vec4(form,1.)).xyz;
        mat3 m = mat3(instanceMatrix);
        vec3 n = normalize(basis*m*(facing/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
        level=dot(p-surface,cross(bow-tail,right));
        height=p.y-surface.y;
        ground=mix(.06,.40,clamp(duck.w,0.,1.));
        onBody=(instanceMatrix*vec4(position,1.)).xyz;
        local=1000.*position;
#ifdef FACE
        // Head vertex colours are data: x light that gets in, y blood under the skin, z distance from the hairline.
        tint=instanceColor; baked=color;
#else
        // baked: the most that tint can be.
        tint=instanceColor*color; baked=instanceColor;
#endif
        materialNormal=vec4(n,duck.z);
        toEye=cameraPosition-p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader:atmosphere+staticShadow+swellLight+`varying vec3 tint, baked, toEye, onBody, local;
      uniform sampler2D foamTile;
      varying float height, ground;
      varying vec4 materialNormal;
      uniform vec3 sunDir;
      uniform float directSun;
      varying float level;
      uniform float sinking;
      uniform highp sampler2D shoreDepth;
      void main(){
        if (inMirror()) {
          if(level<0.) discard;
          // The figure target has twice the resolution of the cliff depth.
          float cliff=texelFetch(shoreDepth,ivec2(gl_FragCoord.xy*.5),0).r;
          if(gl_FragCoord.z>cliff) discard;
        }
        vec3 n=normalize(materialNormal.xyz), v=normalize(toEye);
        float gloss=materialNormal.w, range=length(toEye);
#ifdef FACE
        vec3 paint=tint;
#else
        // A drop of spray is smaller than a pixel, whose middle then lies beside it. What the corners give runs on below 0 there: black dots.
        vec3 paint=clamp(tint,vec3(0.),max(baked,0.));
#endif
        float moist=0., relief=0.;
#ifdef JACKET
        vec3 cut=.001*local;
        float turnTo=abs(cut.z)/max(.001,length(cut.xz)), side=turnTo-.62-.22*(cut.y-.5)*(cut.y-.5);
        float ends=min(cut.y-.24,.83-.10*turnTo-cut.y), inPanel=min(side*.16,ends*.55);
        float blur=max(.0008,fwidth(inPanel));
        paint=mix(vec3(.13,.14,.15)*(paint.r+paint.g+paint.b)/max(.001,tint.r+tint.g+tint.b),paint*.80,smoothstep(-blur,blur,inPanel));
        paint=mix(paint,vec3(.22,.24,.26),.55*(1.-smoothstep(.0015,.0015+2.*blur,abs(inPanel))));
        paint=mix(tint,paint,step(.5,gloss));
#endif
#ifdef FACE
        float grain=.5*(length(dFdx(local))+length(dFdy(local)));
        // local is in millimetres from the middle of the head. Fine features fade once a pixel spans several of them.
        float across=abs(local.x), drawn=1.-smoothstep(2.2,7.5,grain);
        vec2 comb=vec2(atan(across,abs(local.z+20.)<.01 ? .01 : local.z+20.)*1.9,local.y*.0035+local.z*.0016);
        float lock=texture2D(foamTile,comb).b, strand=texture2D(foamTile,comb*vec2(3.1,1.3)+.37).g;
        // Decodes sex and hair colour from the gloss of skin, packed in part().
        float woman=1.-step(.13,materialNormal.w), fair=clamp((materialNormal.w-mix(.14,.08,woman))*25.,0.,1.);
        vec3 mane=fair<.5 ? mix(vec3(.135,.108,.090),vec3(.225,.165,.120),2.*fair) : mix(vec3(.225,.165,.120),vec3(.365,.280,.195),2.*fair-1.);
        mane*=(.72+.42*smoothstep(.25,.75,lock))*(.84+.32*strand)*(.45+.55*baked.x);
        float hair=smoothstep(-.12,.26,baked.z+drawn*(.7*lock+.35*strand-.52));
        float shut=1.-baked.x;
        paint*=vec3(1.-.40*shut,1.-.52*shut,1.-.54*shut);
        paint*=1.+.10*(texture2D(foamTile,local.xy*.0061+local.z*.0043).b-.5);
        paint*=mix(vec3(1.),vec3(1.,.86,.86),baked.y);
        paint*=1.+.05*(1.-smoothstep(-118.,-92.,local.y));
        vec3 plain=paint;
        if(local.z>20.){
          vec2 eye=vec2(across-32.,local.y-2.);
          float open=2.7*(1.-eye.x*eye.x/182.), rim=eye.y-.4-.04*eye.x, inside=step(abs(eye.x),13.4);
          float ball=(1.-smoothstep(-.7,.7,abs(rim)-open))*inside;
          float iris=length(vec2(across-31.4,local.y-2.8));
          vec3 white=vec3(.56,.52,.49)*(1.-.5*smoothstep(-1.,3.,rim));
          vec3 pupil=mix(vec3(.015),mix(vec3(.13,.085,.055),vec3(.20,.21,.19),fair*fair),smoothstep(2.1,2.9,iris));
          paint=mix(paint,mix(pupil,white,smoothstep(5.0,6.3,iris)),ball);
          moist=.8*ball;
          paint*=1.-(.56+.25*woman)*(1.-smoothstep(.1,1.5+.7*woman,abs(rim-open)))*inside*step(0.,rim+1.);
          paint*=1.-.20*(1.-smoothstep(.3,2.0,abs(rim-open-3.6)))*inside;
          paint*=1.-.09*(1.-smoothstep(0.,5.,abs(eye.y+8.5)))*(1.-smoothstep(6.,15.,abs(eye.x)));
          float arch=17.5+3.2*sin(clamp((across-13.)/37.,0.,1.)*2.6), hairs=texture2D(foamTile,vec2(local.x*.05,local.y*.02)).b;
          float thick=(3.-1.2*woman)*smoothstep(10.,20.,across)*(1.-.75*smoothstep(28.,52.,across));
          float brow=(1.-smoothstep(-1.6,2.4,abs(local.y-arch)-thick))*(.45+.7*hairs)*(1.-smoothstep(44.,54.,across))*smoothstep(9.,17.,across);
          paint=mix(paint,mane+.10*paint,clamp(.85*brow,0.,1.));
          float beard=(1.-smoothstep(-58.,-34.,local.y))*smoothstep(-126.,-104.,local.y)
            +.8*(1.-smoothstep(-44.,-36.,local.y))*(1.-smoothstep(14.,28.,across));
          beard*=(1.-woman)*smoothstep(.95,1.5,length(vec2(across/25.,(local.y+65.)/9.)))*smoothstep(20.,44.,local.z);
          paint*=1.-min(1.,beard)*vec3(.11,.09,.07)*(.55+.9*texture2D(foamTile,local.xy*.05+local.z*.02).g);
          paint*=1.-.50*(1.-smoothstep(.2,1.7,abs(local.y+64.9+.0016*across*across)))*(1.-smoothstep(18.,26.,across));
          vec4 from=vec4(across-32.,local.y-vec3(18.,3.,-65.))/vec4(11.,6.,6.5,5.);
          vec4 spot=exp(-.5*from*from);
          float hint=spot.x*(.24*spot.y+.20*spot.z)+.10*spot.w*exp(-.5*across*across/289.);
          paint=mix(plain*(1.-hint),paint,drawn);
          moist*=drawn;
        }
        paint=mix(paint,mane,hair);
        moist=mix(moist,.42*smoothstep(.45,.75,strand),hair);
        relief=.0021*clamp(1.4*baked.z,0.,1.)*drawn*(lock+.4*strand);
#endif
        // Gloss below .2 is skin (spray has 0), .3 dry cloth and cord, .62 neoprene, 1 a hull. part() sets these values.
        float board=step(.95,gloss), skin=1.-step(.2,gloss), near=1.-smoothstep(14.,42.,range);
        float drop=step(.91,gloss)-board;
        n=normalize(n+drop*(1.5*sunDir+vec3(0.,1.5,0.)));
        vec3 folds=texture2D(foamTile,onBody.xy*vec2(.9,1.5)+onBody.zz*vec2(1.2,.5)).rgb;
        float cloth=(1.-board)*(1.-skin)*(1.-drop);
        vec3 px=dFdx(toEye), py=dFdy(toEye), g=cross(px,py);
        float area=max(1.e-9,length(g));
        g/=area;
        float crease=(.0055*cloth+.002*skin)*near*folds.b+relief;
        vec3 slope=(dFdx(crease)*cross(py,g)+dFdy(crease)*cross(g,px))/area;
        n=normalize(n+clamp(slope,-.9,.9)*sign(dot(g,n)));
        paint*=mix(1.,.84+.30*folds.b,cloth);
        if(board>.5){
          float top=smoothstep(.25,.7,n.y);
          float fat=max(.0035,.9*fwidth(onBody.x));
          paint=mix(paint,paint*vec3(.55,.42,.30),top*min(1.,.0045/fat)*(1.-smoothstep(.4*fat,fat,abs(onBody.x))));
          paint*=1.-.06*top*smoothstep(.45,.8,texture2D(foamTile,onBody.xz*1.7).g)*step(-.35,onBody.z)*step(onBody.z,.35);
        }
        float sky=.5+.5*n.y;
        float cosine=dot(n,sunDir);
        float wrap=.25*skin;
        float lit=max(0.,(cosine+wrap)/(1.+wrap))*directSun;
        if(directSun>0.) lit*=(1.-landShadow(cameraPosition-toEye,vec3(0.,1.,0.)))*(1.-swellShade(cameraPosition-toEye+vec3(0.,.3,0.)));
        float hollow=mix(.62,1.,smoothstep(-.05,.45,height+.35*n.y));
        vec3 c=paint*daylight((vec3(.58,.61,.66)+.14*n.y)*hollow*sceneTint[6],vec3(.72,.63,.50),lit,n.y,ground,cosine);
        c+=skin*paint*vec3(.10,.025,.01)*directSun*smoothstep(-.35,.1,cosine)*(1.-smoothstep(.1,.5,cosine));
        float edge=pow(1.-clamp(dot(n,v),0.,1.),4.);
        float glint=pow(max(0.,dot(reflect(-v,n),sunDir)),mix(10.,86.,gloss*gloss));
        c+=sceneTint[6]*vec3(.65,.83,1.)*gloss*(.055*sky*sky+.30*edge)*hollow;
        c+=sceneTint[6]*vec3(.62,.78,.94)*cloth*(.17*edge+.035*sky*sky*(.4+1.2*folds.b))*hollow;
        float wetness=max(.22*cloth*near*smoothstep(.40,.90,folds.b),max(.9*moist,skin*near*(.05+.07*folds.g)));
        c+=sceneTint[5]*vec3(1.,.94,.81)*lit*((.08+.64*gloss*mix(1.,.34,cloth))*glint+.55*wetness*pow(max(0.,dot(reflect(-v,n),sunDir)),12.));
        if(inMirror()) {
          // Mirror: red, green and blue merged, and depth d/(d+32 m) in blue. The water shader unpacks it.
          gl_FragColor=vec4(c.r,mix(c.g,c.b,.17),1./(1.+32.*gl_FragCoord.w),1.);
        } else if(sinking>0.) {
          // View under water: alpha is 1/distance, negative for what is above the surface.
          gl_FragColor=vec4(c,level<.1 ? gl_FragCoord.w : -gl_FragCoord.w);
        } else gl_FragColor=vec4(c*sceneTint[0],1.);
      }`
  });
  const model = new T.Group();
  model.matrixAutoUpdate=false;
  scene.add(model);
  // Footings: the GPU finds the water under each board once, one column per place and heading.
  // Rows: bow, tail, middle (w: bend of the bay), then x, z and yaw. w elsewhere: how far the face overturns.
  const mostFootings=512, footingRows=6, footings=new T.BufferGeometry(), under=new Float32Array(3*footingRows*mostFootings);
  let footed=0, footedAt=[];
  footings.setAttribute('position',new T.BufferAttribute(under,3));
  footings.setAttribute('slot',new T.BufferAttribute(Float32Array.from({length:2*footingRows*mostFootings},(_,i)=>{ const n=i>>1; return i%2 ? n%footingRows : Math.floor(n/footingRows); }),2));
  const footingView=new T.WebGLRenderTarget(mostFootings,footingRows,{type:T.FloatType,depthBuffer:false}), overhead=new T.Camera();
  const footingPoints=new T.Points(footings,new T.ShaderMaterial({uniforms:sea,depthTest:false,depthWrite:false,
    vertexShader:waves+bedShader+`
      attribute vec2 slot;
      varying vec4 found;
      vec4 lipThere(float x,float z){
        Swept w=sweptColumn(x);
        vec4 r=vec4(0.,99.,99.,99.);
        if(w.on<=0.) return r;
        int R=textureSize(sweptPlaces,0).y/2, c=int(w.column+.5);
        float n=0.;
        vec2 a=texelFetch(sweptPlaces,ivec2(c,0),0).xy;
        for(int i=1;i<R;i++){
          vec2 b=texelFetch(sweptPlaces,ivec2(c,i),0).xy;
          if((a.y<=z)!=(b.y<=z)){
            float y=mix(a.x,b.x,(z-a.y)/(b.y-a.y)); n+=1.;
            if(y<r.w) r=vec4(0.,r.w,r.y,y); else if(y<r.y) r=vec4(0.,y,r.y,r.w); else if(y<r.z) r.z=y;
          }
          a=b;
        }
        r.x=step(2.5,n);
        return r;
      }
      vec4 lipAbout(float x,float z){ Swept w=sweptColumn(x); return vec4(w.age,(z-w.C.z)/max(.01,w.D*w.lean),w.D,w.on); }
      void main(){
        vec4 unused;
        vec3 dir=vec3(sin(position.z),0.,cos(position.z));
        vec3 rest=vec3(position.x,0.,position.y), aside=(slot.y<.5 ? .75 : slot.y<1.5 ? -.75 : 0.)*dir, middle=surfaceAt(rest,unused);
        float mine=passed;
        found.xyz=surfaceAt(rest+aside,unused);
        // A board passes a lip as one body: an end that would lie on the lip's other side stays level with the middle.
        if(slot.y<1.5) found.xyz=mix(found.xyz,middle+aside,abs(passed-mine));
        found.y=overBed(found.xyz);
        found.w=slot.y>1.5 && slot.y<2.5 ? (halfWidth>0. ? contour(position.x) : 0.) : turned;
        if(slot.y>2.5 && slot.y<3.5) found.xyz=position;
        if(slot.y>3.5 && slot.y<4.5) found=lipThere(position.x,found.z);
        if(slot.y>4.5) found=lipAbout(position.x,found.z);
        gl_PointSize=1.;
        gl_Position=vec4(2.*(slot+.5)/vec2(${mostFootings.toFixed(1)},${footingRows.toFixed(1)})-1.,0.,1.);
      }`,
    fragmentShader:'varying vec4 found;void main(){gl_FragColor=found;}'}));
  footingPoints.frustumCulled=false;
  function footingOf(x,z,yaw) {
    if (footed && footedAt[0]===x && footedAt[1]===z && footedAt[2]===yaw) return footed-1;
    if (footed<mostFootings) footed++;
    footedAt=[x,z,yaw];
    for (let i=0;i<footingRows;i++) under.set(footedAt,3*(footingRows*(footed-1)+i));
    return footed-1;
  }
  // Renders the footings. Call after paddle() and before any pass that shows surfers.
  function stand(renderer) {
    if (!footed) return;
    footings.setDrawRange(0,footingRows*footed);
    footings.attributes.position.needsUpdate=true;
    renderer.setRenderTarget(footingView);
    renderer.render(footingPoints,overhead);
    renderer.setRenderTarget(null);
    const asked=probes.length, when=sea.clock.value;
    if (asked) renderer.read(footingView,asked,(data,row)=>{
      if (!probes.length) return;
      const at=(k,i)=>[0,1,2].map(j=>data[row*k+4*i+j]);
      felt=Array.from({length:asked},(_,i)=>({bow:at(0,i),tail:at(1,i),middle:at(2,i),asked:at(3,i),when}));
    });
  }
  // Places the cinema camera asks about take the first columns. Their water is read back later, into felt.
  let labels=[], now={};
  let probes=[], felt=[];
  const probe=list=>{ if (!list.length) felt=[]; probes=list; };
  const face=material.clone();
  face.uniforms=sea;
  face.side=material.side=T.DoubleSide;
  face.defines={FACE:1};
  const jacket=material.clone();
  jacket.uniforms=sea;
  jacket.defines={JACKET:1};
  const misty=material.clone();
  misty.uniforms=sea;
  // Only after the material copies: three.js cannot copy a render target texture.
  sea.footing={value:footingView.texture};
  function batch(geometry,capacity,surface=material) {
    if (!geometry.attributes.color) geometry.setAttribute('color',new T.Float32BufferAttribute(new Array(3*geometry.attributes.position.count).fill(1),3));
    if (surface===jacket) geometry.setAttribute('flex',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
    geometry.setAttribute('duck',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
    geometry.setAttribute('foot',new T.InstancedBufferAttribute(new Float32Array(capacity*2),2));
    const mesh = new T.InstancedMesh(geometry,surface,capacity);
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate=false;
    model.add(mesh);
    return mesh;
  }
  const cordBits=12;
  const rounded = batch(new T.SphereGeometry(1,16,11),(4+20+cordBits+12)*maxPeople+26*8);
  Object.assign(misty,{transparent:true,depthWrite:false,forceSinglePass:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcColorFactor});
  function flecks(spots,sides,capacity) {
    const g=new T.BufferGeometry(), xyz=[], faces=[], n=sides+1;
    spots.forEach(([x,y,r,tall],k)=>{
      xyz.push(x,y,0);
      for (let i=0;i<sides;i++) { const a=2*Math.PI*i/sides; xyz.push(x+r*Math.sin(a),y+r*tall*Math.cos(a),0); faces.push(n*k,n*k+1+i,n*k+1+(i+1)%sides); }
    });
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(spots.flatMap(()=>Array(n).fill([0,0,1]).flat()),3));
    g.setAttribute('color',new T.Float32BufferAttribute(spots.flatMap(()=>[1,1,1,...Array(3*sides).fill(0)]),3));
    g.setIndex(faces);
    const mesh=batch(g,capacity,misty);
    mesh.renderOrder=1;
    return mesh;
  }
  const mist=flecks([[0,0,1,1]],6,1500), drops=flecks(Array.from({length:24},(_,i)=>{
    const a=2.4*i, r=((i+.5)/24)**.7;
    return [r*Math.sin(a),r*Math.cos(a),.03+.12*hashed(i+.3)**4,1.2+.8*hashed(i+.7)];
  }),5,2100);
  // Limb length, then stations from the upper joint down: share of the length, radius, lean to the front. Metres.
  const anatomy={
    thigh:[.431,[0,.090,-.004],[.14,.093,.002],[.32,.089,.010],[.52,.079,.010],[.72,.067,.005],[.88,.060,.002],[1,.058,0]],
    calf:[.379,[0,.058,0],[.10,.056,-.002],[.24,.060,-.010],[.38,.059,-.013],[.56,.050,-.009],[.76,.041,-.003],[1,.037,0]],
    upper:[.33,[0,.050,-.002],[.16,.056,0],[.34,.052,.003],[.55,.050,.006],[.78,.044,.003],[1,.041,0]],
    fore:[.33,[0,.041,0],[.13,.045,.002],[.28,.044,.003],[.52,.037,.001],[.78,.030,0],[1,.0285,0]]};
  // A mesh from points and triangles, white without rgb.
  function solid(xyz,faces,rgb=new Array(xyz.length).fill(1)) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(faces);
    g.computeVertexNormals();
    return g;
  }
  // Catmull-Rom from b to c.
  const spline=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  function limbShape(name,low=false) {
    const [length,...rings]=anatomy[name], [first,last]=[rings[0],rings.at(-1)];
    const path=low ? rings.filter((_,i)=>i%2===0 || i===rings.length-1) : rings.flatMap((q,i)=>{
      const next=rings[i+1];
      return next ? [q,q.map((v,k)=>{
        const a=(rings[i-1]??q)[k], d=(rings[i+2]??next)[k];
        return k ? (9*(v+next[k])-a-d)/16 : .5*(v+next[k]);
      })] : [q];
    });
    const round=()=>low ? [.6] : [.25,.55,.85];
    const top=round().map(a=>[first[0]-first[1]*Math.sin(a*Math.PI/2)/length,first[1]*Math.cos(a*Math.PI/2),first[2]]).reverse();
    const foot=round().map(a=>[last[0]+last[1]*Math.sin(a*Math.PI/2)/length,last[1]*Math.cos(a*Math.PI/2),last[2]]);
    const all=[[first[0]-first[1]/length,.0005,first[2]],...top,...path,...foot,[last[0]+last[1]/length,.0005,last[2]]];
    const n=low ? 6 : 18, xyz=[], faces=[];
    all.forEach(([t,w,lean],i)=>{
      for (let j=0;j<n;j++) {
        const a=2*Math.PI*j/n, k=i*n+j, next=i*n+(j+1)%n;
        xyz.push(w*Math.sin(a),1-2*t,lean+w*Math.cos(a));
        if (i) faces.push(k-n,k,next-n,k,next,next-n);
      }
    });
    return solid(xyz,faces);
  }
  const bones=Object.fromEntries(Object.keys(anatomy).map(name=>[name,batch(limbShape(name),2*(maxPeople+1))]));
  const closeUp=volume ? 8 : 5;
  function flesh(shape,each,near,far,least) {
    const mesh=batch(shape(T,far),each*(maxPeople+1),shape===headShape ? face : material);
    mesh.least=shape(T,least);
    mesh.near=batch(mesh.least.clone(),each*closeUp,shape===headShape ? face : material);
    mesh.near.least=mesh.least.clone();
    mesh.sculpt=()=>shape(T,near);
    return mesh;
  }
  const heads=flesh(headShape,1,volume ? 3 : 4.3,volume ? 6.5 : 8,28);
  const hands=flesh(handShape,2,volume ? 4 : 5.5,10,17);
  const feet=flesh(footShape,2,volume ? 5 : 6.5,11,18);
  function torsoShape(low=false) {
    // Height (0 hip, 1 collar), half-width, half-depth and forward offset of the middle, the last three in metres.
    const knots=[[-.25,.001,.001,-.012],[-.21,.094,.074,-.014],[-.12,.148,.112,-.016],[-.01,.162,.118,-.014],
      [.12,.154,.106,-.006],[.27,.141,.097,.002],[.42,.142,.099,.006],[.57,.157,.108,.008],[.70,.174,.113,.006],
      [.79,.194,.108,0],[.87,.200,.093,-.006],[.925,.172,.079,-.011],[.975,.108,.067,-.010],[1.005,.066,.054,-.004],[1.03,.001,.001,0]];
    const rings=low ? knots.filter((_,i)=>i%2===0 || i===knots.length-1) : knots.flatMap((q,i)=>i===knots.length-1 ? [q] :
      [0,1/3,2/3].map(t=>q.map((v,k)=>Math.max(k%3===0 ? -1 : .001,spline((knots[i-1]??q)[k],v,knots[i+1][k],(knots[i+2]??knots[i+1])[k],t)))));
    const n=low ? 6 : 24, xyz=[], rgb=[], faces=[];
    for (let i=0;i<rings.length;i++) {
      const [y,w,d,ahead]=rings[i], row=xyz.length/3;
      for (let j=0;j<n;j++) {
        const a=2*Math.PI*j/n, c=Math.cos(a);
        const groove=c<0 ? .010*Math.exp(-(((a-Math.PI)/.16)**2))*Math.min(1,w/.1) : 0;
        xyz.push(w*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.86,y,ahead+d*Math.sign(c)*Math.abs(c)**.92+groove);
        const shade=.80+.20*Math.abs(c);
        rgb.push(shade,shade,shade);
        if(row){
          const k=row+j, next=row+(j+1)%n;
          faces.push(k-n,next-n,k,k,next-n,next);
        }
      }
    }
    return solid(xyz,faces,rgb);
  }
  const torsos=batch(torsoShape(),maxPeople+1,jacket);
  function collarShape(low=false) {
    const rings=low ? [[.97,-1],[.93,.62],[.76,.1]] : [[.97,-1],[1,-.35],[.97,.2],[.92,.60],[.885,.68],[.85,.62],[.76,-.1]];
    const n=low ? 8 : 28, xyz=[], faces=[];
    rings.forEach(([r,y],i)=>{
      for (let j=0;j<n;j++) {
        const a=2*Math.PI*j/n, k=i*n+j, next=i*n+(j+1)%n;
        xyz.push(r*Math.sin(a),y,r*Math.cos(a));
        if (i) faces.push(k-n,next-n,k,k,next-n,next);
      }
    });
    return solid(xyz,faces);
  }
  const collars=batch(collarShape(),maxPeople+1);
  // Flo's photo wraps around a smooth head. Each row spans the face from temple to temple, in RGB.
  function bodyboardHead(step) {
    const photo=atob([
      'LiIULiIULiIULiIULiIVLiIVLiIVLyMVLyMVLyMVLyMWLyMWLyMWLyMWLyMWLyMWLyMXLyMXLyMXMCQXMCQXMCQXMCQYMCQYMCQYMCQYMCQYMCQYMCQYMSQYMSQZMSQZMSUZMSUZMSUZMiUZMiUZMiUZMiUaMiUaMiUaMyUaMyUaMyUaMyYaMyYaMyYbNCYbNCYbNCYbNCYb',
      'IBgLHhYJHRQHGxEFGhAEGRAEGRADGBADGA8DFw4CFw4BFw0BFg0BFg0AFQ0AFQ0AFQwAFQsAFQsAFQwAFQwAFQ0AFg0BFw4CGQ8DGhAEGxEFHBEFHRIGHxIGIBIHIhMIJBMJJBIIIxEHIhEHIhAGIhAGIhAGIhAGIhAGIxEHJBIIJBIIJBIIJRMHJRMHJRMHJRMHJhQIJhQI',
      'FxEFFQ4DEwsBEAkADQYACwQACwQADwgBEwsBFAwBFA0CFA4CFQ8DFw8EGBAFGRIGGhMHGxQIHBUKHhcLHxgNIBkOIRsPIhwQJBwRJR0SJh0SJh0TKB0TLB8VMSEXMyEYMiAWMh4VMh4VMh4VMh4VMh4VMh4VMh4VMBwTLxsSLRkQKxcNKRUKKBQJKBQJKBQJKRUKKhYLKxcM',
      'EAgAFAwCFw8EGxMIHhYLIBgNIRkOIRkOHxcMHhYLHxcMIRkOIRkOIRkOIRkOIRkOIRkOIhoPJBwRJR0SJh4TKCAVKSEWKiIXKyMYLCQZLSMZLyIZMSIaNCMbNiMbNiIaNiIZOSMbOyQcPCYePSgfPSggPigfPScfPCYeOiYdPCcdPigdPykeQCsgOycbMx4RLhgLMR0PNCET',
      'GQoDGwwFHQ4HIhMMJxgRKxwVLyAZMiMcMyQdMyQdMiMcMSIbMSIbNCUeNCUeMSIbLyAZLR4XKxwVKhsUKxwVLR4XLh8YMCEaMSIbMiMcNCQcNSQcNiMcNyMcOCIcOSIcPCMePiUgQSkkRC0mRy4nSDApSjIqTDUsUDkvVD0zWEI3Vj81UjowUTowUjwxTTYqRi8jOiMWLRcK',
      'IxAKKRYQMB0XOCUfQC0nRzQuSzgyTjs1TTo0TDkzSTYwRzQuRTIsRjMtSzgySjcxRjMtQi8pPislPSokPSokPywmQi8pRDErRzQuSTYwSjYxTDYxTjcyUDcyTzYxUDYyUzczVDo1Vj04WT85W0A5XEI7X0U9ZElAaE5FbFRKcVdOdFlQbVRKZ05EY0k+XkQ5WEA0TzYqRSof',
      'KBcNOSQdRi4qTDMvUzo2W0I+YklFZ05KaVBMalFNalFNaE9LZk1JZUxIYklFX0ZCW0I+Vz46Uzo2Ujk1UTg0VTw4WD87XURAYEdDYklFY0pGZEpGZktHZkpGZUlFZkpGZ0tHaUxIaU1Iak1HaU5Hak9IblFLcVVOdFlSeV1Vel1VdFlQclZOclVNc1dPcVVMZktAVTovQSYb',
      'LiEYNCUcQzApW0Q/YUdDZUlFaExJbVBNclRRdVdVd1pXeVxYeVxYeVxYeltYeVpXd1hVc1RRb1BNbE1KbU5LcFFOdVZTeltYfV5bf2Bdf2Bcf19af15Zf11Xf1xXgV5ZgmBag2JbhGFbg2FagWBZgmFahWRdiGdgimlijGtkjm1mjm1mjWxlimlihWRcfVxTblBGXT40SSgf',
      'KiEcODAqRTw2UkQ+X0pGaE9JbVFLcVVQd1lUfF1YgWBdhWRgiWhjjWpmkW1pk21pj2hjjmdijmdij2hjkGlkkWtlkm1llXBol3JqmXRsm3VtnHRtnHFqoHRronVuo3ZwoHRun3NsnnFrnnNsnnNsnnNtnHFrmW9plm1nlWxmlGxnk2xnlW5plW5pkWtmiWNdd1BLYz45Ti0o',
      'IxkXLyYjOzMwRz88UUdDXkxHaVBKcFNNdlhSe1tWgF5ag2Bch2Ndi2Vgj2hjk2plk2ljk2hilGljlWpklmtkl2xlmm9om3FqnHRsnnZuoHZtpHdtqXlvrXxyr350rn50rHxyqnpyqnlyq3pzqnt1qXp0pXdxoHNun3JtnXFtnHBtnHBtm3Ftl25qkWhkgllXcUtIWTk0Nx4Z',
      'HxQOLCEeOS4sRTs5TkRDV0pHYU5Ka1JMc1ZOelxUf19XgWBZgl9ZhmFZimNckGZglGljlWpkl2tlmWxmmm5onHFqnnNsoHVtonduo3hvpXlwqHpwrHtxsH51sYB3r391rX10rHt0rXx1rH11q3x0qXpypnlzpXhypHhyondxn3Run3NvnnJvm29skWhkhWFdblBLTjcxLRkQ',
      'IBIMLB8ZPC4rSDo5T0NCVUhHXExIZk5HcFNKeVlRgF5Xg2FYhWBYhmBZi2JckWZglmljl2pkmGtlm21nn3FqoXRso3dupHlwpXpxp3typ3twqHpvq3txsH51sYF3sIB2rn51rXx1rXx1rH11qntzqHpzp3p0p3p0pnlzo3dxoHRvn3NwoHRxnXFul25qjWpjel5XSzUtKhUP',
      'IhAMLB0YOSomRDUyTD07UkJCWEZDYkpDbE9FdVVKfVtSg19Wh2FYimNajmVdlGdhmWpjmWpimmtjnW5moXBpo3Rrpndtp3lvqHtwqntxq3xyrX50sYF3tYV7uIh+toZ8tIN7s4J7s4N8sYJ6r4B4qnt1qHp0qHt1p3p0pHdxonVwonVwoHVvnXJslW9pjGxmc1lSSzQrJg4E',
      'JxUQLx0ZOyklRDIvSTY1Tzs6VkA/XkVBaUpCcE5FeVVLgVtSh2FYjWRckmdel2lgmmpim2pjnWxknm5konBnpHRqp3dtqXluqnxvrH5xrX9ysIB1tIR6uIh+u4uBuYl/uId/t4Z/toZ+s4R8sIF5rH12rH13q313qHt1pXhypHdxpHdxoXRumm9pkm1mj3FpeFxUVToxNhwS',
      'IxENMR4cPiopRTEvSDQxSzYzUTw5XEM/aUpCcE5DdlFGfVdMhl5Uj2RblWlgmGpimWlgmmpgoG5loW9kpHFmpnNoqHZrq3purX1vsIBysoJ1sYF3tIR6uIh+u4uBuoqAuIeAt4Z/toV+s4J7sIB5rn93rX52qntzp3hwpndvpndvpndwoXJsl21mlHBpjm9ne15WWz42NxwR',
      'GwkHKhcVOiYlRjIxSjUyTDQyUTk3W0E+Z0hDcU5FdU5EelJIhVpRj2Nal2lhmmphmGhemWZdpHBlpXFmpnJnp3NoqXZqq3pssH9xs4J0tYV4tIR6t4d9vIyCvo6EvY2Du4qDu4qDuYiBtoV+sYF6rX52qntzpndvonNrpHVtpXZupHRtnm9nlGtikm1li2xkc1VMUTUqPCEV',
      'GwkHKBYUOCQjQi4tRjEvSDIvTjYzVz05YURAaUg/cUxBeVJHglhOiV5VkGNalmdfm2thn21koGxhoW1ipXFmqnZrsHxwtIF0toV3uId5uIZ7uIh9uYmBvIuEvYyFvo2GvYyFu4qDuYl/uYl/toZ8s4N5sIB2rHxyqXlvpnZso3NpoG5lmmxjlWxkkWxli2phfFtSVjguLhMI',
      'GwsKJxUVNCIiPywsRTAuRy8tSjAtUzc0XD45Z0Y+cEtBeFFGgFdNiF1UkGNal2dgnWxloG9mo29npXFnqHRprHhtsX1ytIF1tYR2toV3tYV5t4d9uYmBu4qDvIuEvYyFvYyFu4qDuoqAuYl/t4d9tIR6sIB2rHxyqHhupnRqonBmnmxjmWpgkmhgjGhfhmRbcFBHSy4kMxcM',
      'GQsKIxUVMCEgPSsrQy8uRCwqRi0pTTEtVTcyYUA5bEg/dU5FflVNh1xVj2Fbl2hgnWxlonBppnJsqXRtrHdvr3pysX11soB3tIJ3tYN4tIR4uYl+uouCu4yEvI2FvY2Fvo2GvYyEu4uBuoqAuYd8toR5sX90rHpvqXZrpnJmom5inWpfmGldk2hfjGZdhmNab05ESishNhoQ',
      'EwkIHRMSKBwcNSYmPisqQSspRCsnSS8pUTUtXDw0Z0Q7b0pBeVJLglpSi2Fak2ZgnGxmoXBppXNsqnZwrnlzsHx1soB3s4J4tIR6tYV7toZ8uouDu4yEvI2FvY6Gvo6Gv46Hv46Gvo6EvIuBuoh9tYN4sH5zqnlsqHRnpHBjoGxfnGldl2ddkmdei2RbhGBXcE5ESCkfMRYL',
      'Fg0NGA8QIBYWLB8eNyYlPSkmQSsmSC4pUDQtWDoyYkE5akU9dU5JflVPh11XkGNemGllnm1ponBspnNvq3h0r3x4soB5tIJ7tYR9uIeAuouDvY6GvI2HvI2GvY6Gv4+IwZCJwpCIwI6FvoyCu4d8toJ3sHxvqnZpp3JlpG9hoGtdm2lblGRYjWBWhl1UelZNZEM5QyUcKhAH',
      'EgwMFAwMGA8QJBgZMCEgOSYjQCokRy4nUDQrWDoyYD84ZkM9cEtFelRPg1tXjGFclGdimmxnn25qo3JuqXZyr3x4sYB7s4J9tIV9uYqCvI2Fvo+IvI2HuouDuouDvo6GwZCJwpCIwI6FvouBuYV6tIB1rnptqXVnpnFjo25goGtdnWlck2NYjWBXhFtSd1FIYD82QSQcLxUN',
      'DAcHDwsMEgsNHBITKBwbMyQhOygiQy0lTjMqVjgwXz43ZkQ/b0pHeVJQglpYi2BekmZjmGpnnW1ponFtqXh0r356soF8soF8s4R+uImDuo2Hu4yGuImDtod/tod/u4uDv46Hv46GvYuCu4h+uIR5s35zrXdrqHJmp29ipW1fomtcnWlckmJWkGRbgldQcUxDXT42QCQbMhoS',
      'DAgFEQ0MDwsKFxIPIxoYLyEfNychPywlSTIpUTcuWz42ZEU9bUtFeFNNglpVil9ckWVil2pnm25pn3Jtpnl0rH96r4J9roF7soN9toeBu4yGuYqEtYaAsoN9tIV9uYmCvYyFvYyFu4mBuIZ9tYJ4sHxxq3ZqqHBlpm5ipGxfomtem2hajV9TiF5Vd1BGZkI5VTctOh8ULxkO',
      'Eg8KBwYBEhEMFBEMGxQPJRwVMCQcOSoiQC4lSDMpVTwxX0M4aUlAdE9HfVROhVpUjWJclWpkm3Fqn3hwpoB3roh/sYuCsoeAsYR+s4J9tYJ+s4B9soF9tIN/t4aBu4yGvI2GuYqCtYZ9tIR6soF2rntwq3Zrq3Roq3Fmpmxhn2ZblmNXjGJXg11SdFFFZUY5VTktQigbPCYY',
      'ExAJCgoCEBAIExAJGRUMJBwVLyUcNysiQzMrTjwyWUM3Y0g8bU5DeFRKgFhQhltUjGFakWdgk2xklXBnnHpwqIV7sIuCs4uDs4aAs4B8sH15rnt4r356soF9toaCuYqFu4yGuYqDtod/toZ9tIR6r350rXpvrXdsrXNoqG5joWhdlmNYh19TfFpObk1BXkEzTzQlOyQUOiMT',
      'CgcACgcAEA0GEg8IGRUMJBwULCIaNyohRjcuVkU6YEw/aFBDclVJe1lPgVpShVxUil9YjWRckGphlXFnmnhuoX91qYZ8sIiAtIeBtYR/tYJ+rnt4sH57tIN/t4eDuYqEt4mDtYmBtYmAtIZ8sYJ4rn1zrXpvrHdtqnNppWxinmZbk2JXh19TfFpObUw/Wj0vSzAiOSISOiMT',
      'EQwGFhMMEA0GExAJGxUNIxoTKB4WMiUcRDQsV0Y7ZlJFcFhLeVxQf11Tg11UhV1ViGBYjGVckWtilnJpk3Nok3Nol3Rrn3hwqXx2soF8toWArXx4sH97tISAtIeBsoV/sYR+soV9s4d+sIR6roB2rX5zrXxxrXpvqnZrpm9kn2hdlGRYh2BUgF5ScFBDXD8xTTEjPiQVPicX',
      'DQgCEA0GEQ4HFRILHRYOIRkRJBoRKh4VOysiTTwxYUxAa1VHcVZKdlZLeVVMe1RLflZOgltShGBXhmVbhGRZg2NYhGNYi2ZdmGxlpHVvrHt2pHNupXZwqHlzpnhyo3ZwondvpXpxqH10qH1zqHxxqn1yrX1zrn1yrHluqHRpoW9jlmhch2BUgmFUc1RHX0I0TzMlQScYQSoa',
      'CQQABQIAExAJGBMNHRYPIBgRIhYOJBYOMCAYPy4jSzgrUz4wW0E0YEE2Yj81YzwzYjsyYjwzZUE4bkxCcVFGdVdMfFtRhF9WjmVdnG1npXRvlmdhlGVfkWNdjmFbi19Xi2BXjmNakWZdkGZbkWdblmtgnG5kn3Bln25jnWtgmGddj2NYgVxRgmBUd1ZKY0M2UTQmQycZQSoa',
      'FRAKEQwGFxIMGRQOHhcQIRkSIhYOIhQMKRkQNCIXOigbQSweSzIlUzUqVTMpUSwjSyUcRiAXRyMaUTEmWDovY0Q5bEtBdVBHhFxUmWpkpnZwlWVejV5WgVVMeExDckc+cEU8b0Y8b0c9bkY8ckk/elBFgldLiFtQi1xSilpQh1dNglZMfllOg2FVe1lNZ0c6VTgqRiocQyka',
      'DwgCDgkDFxIMGhUPHxcQIxkSIxcPIxMLJxUNLhwSNyQXQi0fTzYpWTsvWjguVC4lSSMaPxkQORYMOhoPQSMYSy0iVDQpYTszdU1FlGVfqXhzm2xkj2BYf1BIbkI5YzgvXjMqWTAmVi4kWTEnYDguakE2dEo+e1BFf1JHgFFHf1BGfFFGfldMhmJWgFxQbEo+WzsuSi0fRSkb',
      'FA0HDwoEDQgCFxIMIBgRHxQOHhAJIxMLKhgRMBwSNSAUPSYZSC0hUjIoWjYtXDUtUywjQx0UOBQKOhkPPBwRPB4TQyMYVjEocUlBjl9Zm2tln25njV1Udkc9ZDgtWjAkViwgVi4jWjIoYTkvaEA2c0pAfVJJgldOg1dOglVMgFJJfFFHeVJHf1lOh2JWelZKXzsvUjEkXT0w',
      'Fg8JEAsFEg0HHBUPIxoTIhgSIxUOJxUOKhYPLBcNLxkNMxsOOR0RPh4TRSEXSyQbSyMbQxwUPBcOOhkONxcMNhYLQSAVXjgvg1hRonNtsH95rHpymmlfg1NJb0A2XzInUykdTSMZSyIZTCQaUCgeWjEnYjcuZTkwaDwzcEM7fU9Hg1dOglhPgVlPgVlPdU1DYDovXzkudVFF',
      'GBELEwwGFQ4IHBUPIhkSJRgSJRYPJxUOKBQNJxIILBQJNhwQRScbVTIoYz00b0Y+ckdAbEM7YjszVzMpSykfQyEXSSYcZz42jF9ZqXhztYN9tYB4pnRplGJXhlZKeUpAbD81YjcsXjQoXzUqZToxa0A3aj82ZDgwXjErZDYwdEU/gVNMiF1UhVpRiF1UgldObUI5aD00dEtB',
      'HBMOFg8JGRIMHhYQJBkTKh0XLh8YMiAZMx8YNR0UNBkPPSAVTS0iXzoxcEc/fVFLg1ZQf1NNe1JKeFJJakU8XDcuWzUscEU+jl9ZpnNvsXt2snt0qXRqn2tgmGVakWBWiFhOflFGeE1Bd01CfFFIgldOhFlQflJKdklDdEZAfE1HhVZQlWZejl9XkGFZjV5WfU5GdEU9eU1E',
      'HRUQGxQOIhsVJR4YLSIcNykjQC8oRzQtTTkyUzwyWj80X0A1YT00YjsyZzw1cUM9ektFfk9JflNNflZOdE5FaUM6Zz83d0pEkWBbqnVxtn15sHduqG9loWpgnmlemmdckmFViFlOgVRJe09FeU1EgFRMiFtVjV9akWFdlGNfl2ZimmlkpHNslGNcjlxVi1lSgU9IgE5Hjl1W',
      'HRUQHRYQJB0XKSAbMygiQDIsTDs0VEA5YUpEalJJfGFWgmNYhWBWhFtThlhSilpUjVxXjV1XhllSfFJLdExEbEQ8a0I6ekxHk2BcqnNwtHt3sXZuq3Fmp25kp3Bmp3Joo3Fmnm1jm2thl2hfk2VdkmVdlGdhmmxmoXFtpXVxpnVxpnNvom9rlWFbkVxWkVxWilRPhlBKj1pU',
      'HhYQHRYQIRkUKiAbOSwnRzgyUD84WEQ9ZU5HcVlPe15UhmVbk2xkm29poHBrom9rn2xomWdijl9ZgFVOdExEa0I6bUI7f1BKmWRgq3FvsXZys3dvrnRpq3FmrnVqsnxxs4B1s4J4s4R6tod+uYqCtYZ+soN9sIF7sH97rHt3pnNwoW5qoGtnlmBblF1YmGFckVhUhUxIg0xH',
      'HhUQHxYRJRsVMiUgRDQvUj85WEM+XkdBaVBIeFtTiGNakGlfmGxlm21nn25po3BspHJuonJtlGdhgFZOcUlBaD83bkI7hVVQn2xosHl2tHp2s3hxrXNpqG9mqnForndtsHtxsX50soF3tYV8uYiBuomCu4qDvIuGuomEs4F9qXZyo29rqXNun2hil15ZlFtVjFNNgEZCgUhE',
      'LB8cKRsWKRgUMB0YPigiTzYvXUI6aEtCclJIflhPlGJbm2ZeoGtkpnFrrHlysH94rX11o3Zui2FZbkY+YDgxYDcxdEhCi1tXmmllo3BtrHd0sXt0sHlwq3RspW5nom1lp3Jqs352wIyExJKJvYuCx5WMypiQxJKLuoiBtH95rXhypXBpoWtjn2dfm2FZk1hRjlNMkVdRmWBZ',
      'IhQRKBYTLBkUNh8bQiokTzQtWjw1Zkc9dVJJh1xTmmJdoGVfpGtkpnBpqXdwq3tzpHdvmXBmgFlPZD41VS0mViwmbEE7iFtWnW1pqXh0sH56rnlzqXRto25mnWhgmWRcmmVdoGtjp3JqsXx0wYyEx5KKypWNxpGJwo2FvYiAtoF5rXhwpXBnoWlgm2JZlFtSkFdOlltTn2Zd',
      'IBIPJxYSLRoVNSAbPicgRywmUTMrYEA3dFFIiF5Ul2FbnmReoGlioW9mo3JqoXRrl25ljGZbfFZMZ0E4VzAoWC4obkM9jF9apHRwsH97toN/sXx3qnVtoWxkmmVdl2Jal2Jal2Jal2JanWhgtoF5uoV9vYiAvYiAvId/uYR8s352q3ZupW9mn2lfmGJYkFpQj1hPmF9Yomtk',
      'KBkVKhgULRoUMh0YOiEaQSYfSy8nXz83dVFIhVlRkFxVl2BZmmZemmpgl2tikmdehV9UeVVJeVRKcEtCZT83Zz85eVBKkmdhpXhzsIB8tYWAt4V+sXx1pnFpoGtjn2pioGtjoGtjnGdfmGNbn2pipXBorHdvsXx0s352sXx0rHdvpXBoom1kn2tgl2NYjlpPi1dMlF9Xn2xj',
      'LBwXLRsWLBkTMBkUNx4XQSYeTjEpY0I5dlFIhVdPjltTk2BXlGNaj2JYh11TfVVLbUk9XjwwaEY7aEY8ZkI5bEY+elJLjmJdnXBrqnp2sH96tIJ8rnpypG9nnWhgnmlho25mpXBoom1lm2ZejFdPkFtTnGdfp3JqrXhwrXhwqnVtqHNrp3Jqn21il2VajlxTi1lQkF9Wm2xi',
      'MR8bLhsWLRkTMRwUOiEZRSkhUzUtZEU7d1FIh1lRj15VkmJZj2FXhFpQd09FZkE2UzElRCQXSioeSysgTy0kWDUsZ0A5eE5IiV5Ylmlkn3Bqn25nmmZekl1VjllRkl1VmmVdn2pinGdfl2JahE9HfklBh1JKlF9XoWxkp3Jqp3JqpnFppnNqoXBlmWpdkWJWi1xSjF5TlWle',
      'KxoTLRkTLxsUNB0VOh8YQiYeUTQrY0Q6dVBHhFhPjV5Uj2JXiV9TfFVJa0c7VzYqRCUYNhkLNhgNNxcMOBcNPxwTTSYfXzUvcEU/fE9KglNNgE9IfEpCekg/fEpBhVNKkV9WmGZdl2VclGJZh1VMe0lAeUc+fUtCi1lQl2VcnGphnGphm2phmWpglmhej2RYiF1ShlxQi2NY',
      'JRQNKxkSMBsUMxwUNBsTOyEYTjIoZEQ5dE5Ef1RKh1tQimBUhFtPd1JGZkQ3UjQmQSQWNRgLNhgNMRMILQ0DMQ4GPRcPTSUfXjMtZzo1ajs1aDcxaDYuazkwc0E4gE5FkF5VmmhfnWtim2lglWNailhPfUtCdkQ7gE5FjlxTl2VcmGZdlGJZj19VkGRZi2JWhV1RgVpNgVtP',
      'KBcQMh8YPicgQSkhPiQcPSIYSi4jYkI3cUtBgFdMh15SglpOdlBEbUs+YD8zTjAiQCMVNxsOMhYKNRcMOBgOOxcPPRcQQxoUTCEbVyolYDIscUE6g1JKk2FYnGphoG5lpHJpoW9mnGphm2lgm2lgkmBXhlRLgE5FglBHiFZNi1lQilhPjFpRkGBWjmJYiWBWglxRflhNfFhM',
      'Lx0WNiIbQCskRC0lQSogSjAmWjwzbEo/eVNIg1tPgFhMc05AaEU3YD8zVTgqSCsdPyMVOh4RNxsPNRcMNhQLOhUNQhsUTyUfXTEsbDw4dUQ/i1pTnGpjpHJppXNqpXNqpnRro3FonGphlWNalmRbl2Vcj11UiFZNh1VMjFpRkV9WkV9WkF5VkWBXkmRajmZciGFWgFxQe1hM',
      'LRoTOCQdQywlSDAnTTQqVjsyZEc9e1dNiGFWiWFVflZKakY4XzwwVjYpTjEjSCsdRiocRSgcQiQZPh8UPRsSRB4XUykjZTk0eEtGiVlVkmFcn25nqHdvqXlvpnZspHRqpXVrpHRqnm5kl2ddl2ddk2NZjFxSh1dNh1dNj19VlmZcmWlfl2ddlWVblWZck2ddjmddhmBVfllN',
      'LxwVOiUeRS4mSTIqUzsxYEQ6dlVLkmtgnHNnk2peflhLZUE0UjAkRyYZQSIVQSQWRikbRykdRiccRSQaRyIaSyUeVy0nZTgzdEM/gE9LhlVQiFdRillRjV1TilpQiFhOiFhOiVlPg1NJgFBGg1NJhFRKe0tBekpAf09FiVlPlWVbn29ln29lnW1jmWlflmddkGZciGJXgFxQ',
      'Mx8YPicfQywkTDUsWUA2a01DiWVanXVppHpumnJme1RHXTgrQiATLg4BKwsAMBAEOBgLPx8UQyEXSCQbTSYfUSgiViolXC4pYzIuajc0bjs3cT85dEQ8eUk/d0c9c0M5bT0zaDguXi4kWSkfWyshZjYsbDwycEA2dkY8gVFHkGBWnW1jpHRqpHRqnm5kmWlfkmRahl1Tf1lQ',
      'OCQbPCceRCwkTzctXkM4d1ZLk2tgqX9zrIJ2nXVpgFpNXzsvRCEVMA8EJwcALQ0BNhYKQCAVSScdVjAoYTkya0A6c0RAeUhEf0xJhlBOilVSj1xXlGNblmZckmJYilpQgVFHdEQ6ZjYsXCwiWiogZzctc0M5fExCf09FhlZMj19VmWlfoHBmonJooHBmmGhekWJYhlpRfFRM',
      'NyEZOiMbQSkfSzEmXT4zelJIlm1hqoB0s4l9o3xwjmlddlNHXTsvTSwfRCQXQyMWSigdUS4kWTQrZTw2cUZBflBMilpVk2Fem2dkoWtppG9rpnNuqHdwpnZtoHFnmWpgk2RajF1Tg1RKektBe0xChldNk2RammthmmthmmthmGlfmGlfmGlfmWpglWZcj2BWh1hOflFGeU5F',
      'Mh4VNR8XPCMbRSggXDowd1JGk21gp4F0rId5p4N1mnZpiGVZdFJGZUM3XjwwWzgtWzYtXDcuXzgvZDo0bT86dkZCf05KhlRRi1dVjlhYjlhXj1pWkF5XjFxTiFhOg1NJg1NJhVVLiFhOhlZMi1tRlGVbpXZssIF3tYd9roJ5pnpxnnJplWphj2Rbil9WhFlQe1JIckpAa0M5',
      'KhUQLBYQMBcQQicdVzsucFNDiWxcnoBwqIl6oYFzlXRng2FVdFBGZ0I5XzkwXjcvYTgyZTs1az86cUNBeEdGf0xLhVJRjVpZlWBhnmdqpG5tp3Fup3Jsom9nnGphlGJZjFpRhVNLglBJh1VOjlxVmWhho3NrrH11tId+s4d/rYN8o3pyl3BoimVcfltRdFNJbExBZUY7X0E2',
      'KBUPLRkSNB4TQCkaVj0scFZGiG5fl3ttm39xl3psiWpce1pNb0tBaEI5Yzw0YTkyYzgyZzo1azw4bz88c0FAeEZFf0tKh1JSkFpamGJinmhmpG5rqnVvqXRtp3Jqom1lnWhgmGNblmFal2Jcm2Zgom9oqXhxsH94sYJ7sIN9q394o3lymHBpi2Zefl1TclNJaUxBYkY7XkM4',
      'LhsUKhUKLBYIOiMUTzcoaE5BfWJVjXBkkXRpjG1igmJXeFVLcEpBa0Y9Z0A4YzszZTozZzkzaDo0azo1bTo3cj07d0E/fUVEg0tKiVFQjlZUk1xZm2RdnWZenWddnWZenWZfnGVenGVenWZfoWtjpXBoqXdwrn12s4J7sYF5rX52pnpxnHJpkWlhhF5Vd1NKa0o/YkQ4Wz8z',
      'JRQJJRIGKhUINyATRy8jXkU4dFlMgWZaiGtfhWdcfl9UdlRKc09Fb0lAaUI5Zz02aTw2aTw2ajs1bDs0bjs0cTs1czw3dj86ekI9fkRAgEZCg0pFiFBKi1RMjVZNkFlRk1xVll9YmWJbnGVen2hhpG1mqXNsrXhysH12soB5sYB5rH11pHdumG5mjGRcgFlRc09GaUc9YUI3',
      'KBcMJRMHKRYKLxsQQi0hVT8yalFFel9UgGRZgWRZfV5TelhOdlFIcUpBa0M5bUI5bkI5cUI6dEM7dkQ8eUY9fUc/f0hBgklCg0lDhUpEhEtEhUxFjFVMklxSk11TlmBWmWNZnGZcoGpgo21jpnBmqnRqrnhusXxzs393tIJ5s4J5sH93qHhxn3Bok2ZdhlxTfFNJcUxBaEU7',
      'IRMIIhIHJBIIMB0TPiofUTwxY01CcllOfWFWf2JXf2BWfFxSeVZMdE9EdExCd01De05Ff1BGg1JIh1VKjFhOkVxRlV1UmF9WmF9WmV5WmF5VmF9Wn2hfpnBmp3FnqHJoqnRqq3VrrXdtr3lvsHpwsXxxsn1zsn50s351s392soB3rXtzpXRsm2tjkWFahVhQek9Gckk/akQ5',
      'Hg8IIxMMKRgQNyUcRjQqV0M5aVNIdVxRf2RZgmVag2RZgmFWgV5SgVxQgltRhVtRiVxSjV5UkWFWlWVZm2hdoGtgo21ip25jqG9kqW9kqW9kqG9krHVqsXtxsn1ysn5zs390tYF2toJ3t4N4t4N4t4N4toJ3tIB1sn5zsHtyrXlwqndupnRrnGtjkmFah1hQe09Gckc+aT41',
      'HxIKKhwUNCYdRTUsWEc9aFVLdV9VgWhehGpfh2tgiWpgimlfjGhejGhdjWdcj2ZbkGZalGhbl2pdm2xgn25jo3BlpnNnqXVoq3RprXRprHRpq3VprXhssHxxsn90s4B1s4F2tYN4t4V6uYd8uoh9uoh9uoh9uIZ7tYN6s4F4r310q3lwp3ZspHNpnGxjkWJZhlhPfE9GckY9',
      'JRgSLh8ZNyYgQjApUD01XkpBalVLd2BWf2Zcg2ddh2lfh2ddh2ZciGVaimRZjGRYkGZalGlcmWxfnnFko3VopndqqXpsrHttrXptrnptrHpsq3lrqnlrqXlsqXltq3xxrn90sIF3sYJ4s4R6sYJ4sIF3rn91rX50rHxyqnpxp3hwpHVtn3BommtjlGZejmFZhVlRek5Gb0I8',
      'KRwWMyQePC0lRjUtTzw0V0Q7YEtCalJJc1lQeFxTe15UfmBWgmJYhWVbiWddjWpfkWxilW5jl29kmnFlnHFlnXJlnnJln3JloHNmoXNmoXNmoXNmoXNmoXRooHVpoHdroXhtonpvo3txpHxypX1zpn1zpnxzp3xzpntypXpxpHlwoXZunXJrmG1mkmdgi2BZhFpTfVNMdU1F',
      'MiMcNyYgPSwlRTMsTjozVkI7W0Y/YElCZU1Ga1FKcVZPd1tTfF9XgGFZg2Rbh2ZdiGZdiWVcimVcimVbimVbimRaimRZi2RajGVajWVbjmZcj2ddkWlfkWpfkWtgkWxhkW1hkW1ikG5jkG5kkG5kkG5kkG5kkG5kkW5kkm1kkm1kkWxjkWxjkGtijGdfiWRbhWBYf1pSeFNL',
      'NSQdOScgPSskQS4nRTEqSjUuUDkyVT43WkI7XkU+YkhAZUtCaE5Fak9Ga09HbFBHbVBIblBIb1BIcFBHcFBHcVBHclFIdFJJdVNJdlRKd1VLeFdMeVhOelpPeVpPeFpPd1lOdVlOdVlOdVlOdFhNdFhNdFhNc1dMclZLcVVKcVVKcFRJcFNIb1JIb1FHbU9GbE5FakxEaUtD',
      'UzgxUzgxUzgxUzgxUzgxVDkyVDkyVDkyVDkyVDkyVDkyVDkyVDkyVTozVTozVTozVTozVTozVTozVTozVTozVjs0Vjs0Vjs0Vjs0Vjs0Vjs0Vjs0Vjs0Vjs0Vjs0Vjs0Vzw1Vzw1Vzw1Vzw1Vzw1Vzw1Vzw1Vzw1Vzw1Vzw1Vzw1Vzw1WD02WD02WD02WD02WD02WD02WD02'
    ].join(''));
    const widths=[[0,1],[1,7],[4,13],[10,19],[16,22],[23,24],[33,24],[42,23],[48,21],[55,17],[61,13],[65,9],[67,6],[68,1]];
    const xyz=[], rgb=[], faces=[], front=50/step, count=front+14/step, tone=[152,116,98];
    for (let y=0;y<=68;y+=step) {
      const i=widths.findIndex(([row])=>row>=y), [a,m]=widths[Math.max(0,i-1)], [b,n]=widths[i];
      const radius=m+(n-m)*(y-a)/(b-a || 1), row=xyz.length/3;
      for (let j=0;j<count;j++) {
        const angle=Math.PI*(j-front)/(count-front), x=j<=front ? 2*j/front-1 : Math.cos(angle);
        const z=j<=front ? Math.sqrt(1-x*x) : -Math.sin(angle);
        xyz.push(.0033*radius*x,.0033*(34-y),.004*radius*z+.001*Math.max(0,y-40));
        const pixel=3*(51*y+Math.round(25+25*x)), blend=T.MathUtils.smoothstep(z,0,.32);
        const buzz=T.MathUtils.lerp(.32,.85,T.MathUtils.smoothstep(y+12*z,31,39));
        for (let c=0;c<3;c++) rgb.push(T.MathUtils.lerp(buzz,photo.charCodeAt(pixel+c)/tone[c],blend));
        if (row) {
          const k=row+j, next=row+(j+1)%count;
          faces.push(k-count,k,next-count,k,next,next-count);
        }
      }
    }
    return solid(xyz,faces,rgb);
  }
  const portraits=batch(bodyboardHead(1),maxPeople+1);
  const skinned=[heads,hands,feet].flatMap(mesh=>[mesh,mesh.near]);
  const limbs=[rounded,...Object.values(bones),torsos,collars,portraits,...skinned], full=limbs.map(mesh=>mesh.geometry);
  const coarse=[new T.SphereGeometry(1,6,4),
    ...Object.keys(bones).map(name=>limbShape(name,true)),torsoShape(true),collarShape(true),bodyboardHead(2),...skinned.map(mesh=>mesh.least)];
  const posed=['duck','foot','flex'];
  for (let i=0;i<limbs.length;i++) for (const name of posed) if (full[i].attributes[name])
    coarse[i].setAttribute(name,full[i].attributes[name]);
  for (const [i,mesh] of limbs.entries()) if (!skinned.includes(mesh) || mesh.near)
    mesh.far=batch(coarse[i].clone(),mesh.instanceMatrix.count,mesh.material);
  let sculpted=false;
  const idle=window.requestIdleCallback ?? (run=>setTimeout(run,60));
  const waitingFor=[heads,hands,feet];
  // Builds the fine meshes one by one while the page is idle. Until then nobody counts as close.
  idle(function next() {
    const mesh=waitingFor.shift();
    if (!mesh) { sculpted=true; return; }
    const g=mesh.sculpt(), at=limbs.indexOf(mesh.near), old=full[at];
    for (const name of posed) if (old.attributes[name]) g.setAttribute(name,old.attributes[name]);
    if (mesh.near.geometry===old) mesh.near.geometry=g;
    full[at]=g;
    idle(next);
  });
  // Switches all bodies to coarse meshes for mirror and shadows. dry also hides the spray.
  function simplified(low,dry=low) {
    for (const mesh of [mist,drops]) mesh.visible=!dry && mesh.count>0;
    for (let i=0;i<limbs.length;i++) limbs[i].geometry=(low ? coarse : full)[i];
  }
  // Cross-sections from tail to nose in metres: z, half-width, half-thickness, lift (rocker).
  const outlines={short:[[-.96,.003,.002,.04],[-.93,.13,.012,.036],[-.81,.172,.021,.022],
    [-.58,.209,.027,.009],[-.22,.249,.032,0],[.06,.254,.032,0],[.38,.231,.029,.007],
    [.62,.177,.024,.023],[.82,.096,.017,.052],[.94,.028,.009,.087],[.97,.001,.002,.103]],
    round:[[-1.22,.003,.004,.050],[-1.20,.125,.022,.045],[-1.08,.195,.034,.028],[-.74,.258,.040,.008],[-.20,.286,.043,0],[.26,.283,.043,0],
    [.66,.254,.040,.014],[.94,.196,.034,.052],[1.10,.128,.027,.096],[1.18,.066,.018,.128],[1.22,.003,.004,.146]],
    body:[[-.535,.196,.001,.004],[-.533,.200,.020,.004],[-.50,.211,.0275,.002],[-.30,.243,.0275,0],[-.05,.270,.0275,0],[.18,.280,.0275,0],
    [.34,.262,.0275,.006],[.45,.215,.027,.016],[.51,.170,.025,.024],[.533,.150,.018,.028],[.535,.146,.001,.028]],
    fin:[[-.045,.002,.002,-.018],[-.035,.038,.024,-.018],[.04,.050,.034,-.008],[.12,.056,.027,-.017],[.19,.075,.014,-.024],[.30,.098,.009,-.026],[.375,.104,.006,-.028],[.38,.095,.001,-.028]]};
  const foil=[[-9,-55,56],[0,-55,56],[22,-49,51],[46,-53,38],[70,-68,14],
              [94,-81,-12],[108,-89,-37],[115,-81,-72]];
  const stationsOf=outline=>[...outline.slice(0,-1).flatMap((q,i)=>[0,1,2,3].map(j=>j ? q.map((v,a)=>spline(outline[Math.max(0,i-1)][a],v,outline[i+1][a],outline[Math.min(outline.length-1,i+2)][a],j/4)) : q)),outline.at(-1)];
  // The words on the slick, a line each, as strokes: letters 1 high, lines through their middle. Shapes cost no texture and no draw call.
  const slickWords=['LAST','DARKNESS'], arc=(x,y,rx,ry,from,to,n=8)=>Array.from({length:n+1},(_,i)=>{ const a=(from+(to-from)*i/n)*Math.PI/180; return [x+rx*Math.cos(a),y+ry*Math.sin(a)]; });
  const stem=[[.08,0],[.08,1]], letters={A:[.62,[[.08,0],[.29,.98]],[[.33,.98],[.54,0]],[[.14,.28],[.48,.28]]],
    D:[.60,stem,[[.08,.92],...arc(.25,.5,.27,.42,90,-90),[.08,.08]]],E:[.52,stem,[[.08,.92],[.52,.92]],[[.08,.5],[.47,.5]],[[.08,.08],[.52,.08]]],
    K:[.58,stem,[[.52,1],[.10,.42]],[[.22,.56],[.52,0]]],L:[.50,stem,[[.08,.08],[.50,.08]]],N:[.62,stem,[[.08,.97],[.54,.03]],[[.54,0],[.54,1]]],
    R:[.58,stem,[[.08,.92],...arc(.29,.71,.21,.21,90,-90),[.08,.50]],[[.28,.50],[.50,0]]],
    S:[.58,[...arc(.29,.71,.21,.21,20,270),...arc(.29,.29,.21,.21,90,-160).slice(1)]],T:[.58,[[0,.92],[.58,.92]],[[.29,0],[.29,1]]]};
  // Everybody's bodyboard. Deck and slick are two halves that meet at the rail. Both are yellow with a black rim.
  function bodyShape(deck) {
    const xyz=[], rgb=[], faces=[], stations=stationsOf(outlines.body), black=[.05,.06,.35], up=deck ? 1 : -1, {lerp}=T.MathUtils;
    const section=z=>{ const i=Math.max(1,stations.findIndex(s=>s[0]>=z)), [a,b]=[stations[i-1],stations[i]]; return b.map((v,k)=>lerp(a[k],v,(z-a[0])/(b[0]-a[0]))); };
    // u runs from -1 to 1 across the board. The tail is a crescent.
    const add=([z,w,h,lift],u,colour,proud=0)=>{
      xyz.push(w*u,lift+up*(h*(1-u*u)**.25+proud),z+.05*Math.max(0,1-(w*u/.2)**2)*(1-softly(z,-.53,-.25)));
      rgb.push(...colour);
    };
    const across=[1,.985,.925,.905,.7,.38,0,-.38,-.7,-.905,-.925,-.985,-1], n=across.length, ends=[-.497,-.490,.488,.495];
    [...stations,...ends.map(section)].sort((a,b)=>a[0]-b[0]).forEach((s,i)=>{
      for (const [j,u] of across.entries()) {
        add(s,u,Math.abs(u)>.92 || s[0]<-.495 || s[0]>.49 ? black : [1,1,1]);
        const k=i*n+j;
        if (i && j) faces.push(...(deck ? [k-n-1,k-n,k-1,k-1,k-n,k] : [k-n-1,k-1,k-n,k-1,k,k-n]));
      }
    });
    if (deck) return solid(xyz,faces,rgb);
    // They run from the tail to the nose and stand upright when the board is lifted overhead. Each line: its foot across the board, height and length.
    for (const [n,foot,tall,long] of [[0,.005,.195,.60],[1,-.195,.165,.76]]) {
      const word=[...slickWords[n]].map(c=>letters[c]), gap=.17, scale=long/word.reduce((sum,[w])=>sum+w+gap,-gap);
      let from=.02-long/2;
      for (const [width,...strokes] of word) {
        for (const stroke of strokes) {
          const line=stroke.length>2 ? stroke : [0,1,2,3].map(i=>stroke[0].map((v,k)=>lerp(v,stroke[1][k],i/3))), root=xyz.length/3;
          line.forEach((p,i)=>{
            const a=line[i-1] ?? p, b=line[i+1] ?? p, far=Math.hypot(b[0]-a[0],b[1]-a[1]), side=[(a[1]-b[1])/far,(b[0]-a[0])/far];
            for (const s of [-.08,.08]) { const at=section(from+scale*(p[0]+s*side[0])); add(at,-(foot+tall*(p[1]+s*side[1]))/at[1],black,.002); }
            const k=root+2*i;
            if (i) faces.push(k-2,k,k-1,k,k+1,k-1);
          });
        }
        from+=scale*(width+gap);
      }
    }
    return solid(xyz,faces,rgb);
  }
  function boardShape(outline,skin=false) {
    const vertices=[], indices=[], stations=stationsOf(outline), round=16, plain=skin || outline===outlines.fin;
    for (const [z,w,h,lift] of stations) {
      const start=vertices.length/3;
      if (skin) for (let j=0;j<9;j++) {
        const a=Math.PI*(-.02+1.04*j/8), y=Math.sin(a);
        vertices.push((w+.002)*Math.cos(a),lift+(h+.003)*Math.sign(y)*Math.sqrt(Math.abs(y)),z);
        if (start && j) indices.push(start+j-10,start+j-9,start+j-1,start+j-1,start+j-9,start+j);
      } else for (let j=0;j<round;j++) {
        const a=j*Math.PI/8, y=Math.sin(a);
        vertices.push(w*Math.cos(a),lift+h*Math.sign(y)*Math.sqrt(Math.abs(y)),z);
        if (start) {
          const i=start+j, k=start+(j+1)%round;
          indices.push(i-round,k-round,i,i,k-round,k);
        }
      }
    }
    const colours=new Array(vertices.length).fill(1), tail=outline===outlines.short ? 0 : -.24;
    const trim=(x,y,z)=>{ vertices.push(x,y,z); colours.push(.045,.065,.085); };
    if (!plain) for (const side of [-1,0,1]) {
      const root=vertices.length/3;
      for (const [d,a,b] of foil) {
        const i=vertices.length/3, x=side*(.127+.0001*d), y=(side ? -.014 : 0)-d*.001;
        const z=(side ? -.645 : -.8)+tail, w=(b-a)*.000055;
        trim(x,y,z+b*.001);
        trim(x+w,y,z+(a+b)*.0005);
        trim(x,y,z+a*.001);
        trim(x-w,y,z+(a+b)*.0005);
        if (i>root) for (let j=0;j<4;j++) {
          const u=i+j, v=i+(j+1)%4;
          indices.push(u-4,u,v-4,u,v,v-4);
        }
      }
      const tip=vertices.length/3-4;
      indices.push(tip,tip+2,tip+1,tip,tip+3,tip+2);
    }
    const root=vertices.length/3;
    if (!plain && !tail) for (const [z,w,y] of [[-.87,.12,.043],[-.85,.127,.071],[-.81,.141,.049],
                            [-.58,.175,.042],[-.41,.162,.040],[-.39,.135,.034]]) {
      const i=vertices.length/3;
      for (const s of [-1,-.86,0,.86,1]) trim(w*s,Math.abs(s)===1 ? Math.min(.032,y-.010) : y-.004*s*s,z);
      if(i>root) for(let k=i;k<i+4;k++) indices.push(k-5,k,k-4,k,k+1,k-4);
    }
    return solid(vertices,indices,colours);
  }
  const board=batch(boardShape(outlines.short),maxPeople), roundBoard=batch(boardShape(outlines.round),maxPeople), softDeck=batch(boardShape(outlines.round,true),maxPeople);
  const bodyBoard=batch(bodyShape(false),maxPeople), bodyDeck=batch(bodyShape(true),maxPeople), fins=batch(boardShape(outlines.fin),2*maxPeople);
  const hulls={short:board,round:roundBoard,body:bodyBoard}, decks={round:softDeck,body:bodyDeck}, boardParts=new Set([...Object.values(hulls),...Object.values(decks)]);
  const bone = new T.Object3D(), vertical = new T.Vector3(0,1,0);
  const suit=new T.Color(.13,.14,.15), colours=list=>list.map(c=>new T.Color(...c));
  // Colours are square roots of reflectance, because the scene adds light in roots. hair: 0 dark, 1 brown, 2 fair.
  const skins=colours([[.594,.450,.358],[.554,.410,.319],[.636,.491,.405],[.498,.363,.281],[.611,.473,.373],[.402,.295,.238]]);
  [[1,1,1,1],[0,1.03,.985,1],[2,.975,1.01,.99],[0,1.01,1.015,1.02],[1,.985,.99,1.015],[0,1.02,1.01,.985]]
    .forEach(([hair,...build],i)=>Object.assign(skins[i],{hair,build}));
  let skin=skins[0], close=false, distant=false, pixel=0;
  let nearest=1, reaches=[];
  function figure(x,z,within,ashore=false) {
    people.push({x,z,ashore});
    const lens=sea.pixelHeight.value*camera.projectionMatrix.elements[5]/2100;
    const metres=Math.hypot(camera.position.x-x,camera.position.y,camera.position.z-riderZ(sea,x,z));
    const reach=metres/(within*Math.max(1,lens));
    const near=reach<1 && camera.position.y<40 && (ashore || !unseen(x,z));
    close=sculpted && near && heads.near.count<closeUp && reach<=nearest;
    if (near) reaches.push(reach);
    distant=metres>.025*sea.pixelHeight.value*camera.projectionMatrix.elements[5];
    pixel=2*metres/(sea.pixelHeight.value*camera.projectionMatrix.elements[5]);
  }
  const bare=color=>skins.includes(color);
  const shirts=colours([[.75,.77,.78],[.20,.31,.42],[.62,.22,.17],[.23,.34,.27],[.78,.62,.34],[.16,.17,.20],[.42,.52,.58]]);
  const trousers=colours([[.15,.21,.31],[.30,.27,.22],[.11,.12,.14]]), leather=new T.Color(.20,.17,.15);
  const woven=new Set([...shirts,...trousers,leather]);
  const point = (x,y,z) => new T.Vector3(x,y,z), at3=p=>point(p.x,p.y,p.z);
  const loose = new T.Matrix4(), pivot = new T.Matrix4(), foam = new T.Color(1.03,1.04,1.05);
  const panels=colours([[.045,.065,.085],[.10,.16,.30],[.045,.065,.085],[.30,.31,.33],[.09,.27,.27],[.045,.065,.085],[.34,.09,.13],[.20,.17,.32]]);
  const rented=colours([[.10,.42,.66],[.86,.50,.10],[.70,.86,.16],[.78,.12,.20]]);
  const foamies=colours([[.12,.50,.74],[.20,.62,.60],[.93,.78,.24],[.88,.36,.20],[.55,.74,.84],[.16,.34,.62],[.90,.55,.62],[.50,.72,.36]]), slick=new T.Color(.90,.91,.91);
  const sunny=new T.Color(.97,.81,.13);
  let person=null, goofy=false, adrift=false, grounded=0, calm=0, people=[], size=1;
  // Adds one instance: p in metres on the board (x left, y up, z to the nose), then the scale along x, y, z. It is turned
  // like bone, or like the axes of the matrix `frame`.
  function part(p,r,h,w,color=suit,mesh=rounded,shine,frame=null) {
    const hull=mesh===board || mesh===roundBoard || mesh===bodyBoard, fit=boardParts.has(mesh) ? 1 : size;
    if (close && mesh.near) mesh=mesh.near; else if (distant && mesh.far) mesh=mesh.far;
    bone.position.copy(p).multiplyScalar(fit);
    bone.scale.set(r*fit,h*fit,w*fit);
    if (frame) bone.matrix.copy(frame).scale(bone.scale).setPosition(bone.position);
    else bone.updateMatrix();
    if (adrift) bone.matrix.premultiply(loose);
    // Mirrored left to right, both the place and the part itself.
    if (goofy) for (const i of [1,2,4,8,12]) bone.matrix.elements[i]*=-1;
    const {foot,duck}=mesh.geometry.attributes;
    foot.setXY(mesh.count,footingOf(anchor.x,anchor.z,angles.x)+.45*calm,angles.y);
    if (hull) Object.assign(now,{col:footed-1,calm,duck:dive.x,x:anchor.x,z:anchor.z});
    duck.setXYZW(mesh.count,dive.x,dive.y,shine ?? (hull ? 1 : bare(color) ? (person?.female ? .08 : .14)+.02*color.hair : woven.has(color) ? .3 : .62),grounded);
    bone.matrix.elements[13]+=anchor.y;
    mesh.setMatrixAt(mesh.count,bone.matrix);
    mesh.setColorAt(mesh.count++,color);
    bone.quaternion.identity();
  }
  function drawBoard(p,turned=null) {
    const {hull,long,wide}=boardKinds[person.kind], [top,paint]=person.kind==='soft' ? [foamies[person.paint],slick] : person.kind==='body' ? [sunny,sunny] : [null,boards[person.paint]];
    const set=()=>{ if (turned) bone.quaternion.copy(turned); };
    set();
    part(p,wide,1,long,paint,hulls[hull]);
    if (top) { set(); part(p,wide,1,long,top,decks[hull],.3); }
  }
  const axis=new T.Vector3(), forwards=new T.Vector3(), sideways=new T.Vector3();
  function limb(a,b,r,mesh,front,color=suit) {
    const length=axis.subVectors(a,b).length();
    axis.normalize();
    forwards.copy(front).addScaledVector(axis,-axis.dot(front)).normalize();
    sideways.crossVectors(axis,forwards);
    part(mix3(a,b,.5),r,length*.5,r,color,mesh,undefined,pivot.makeBasis(sideways,axis,forwards));
  }
  const fingers=new T.Vector3(), palmward=new T.Vector3(), thumbward=new T.Vector3();
  function palm(hand,elbow,[flat,pull],side,color) {
    fingers.subVectors(hand,elbow).normalize();
    fingers.multiplyScalar(1-flat);
    fingers.z+=flat;
    fingers.normalize();
    const hang=smooth(Math.abs(fingers.y),.55,.95);
    palmward.set(-side*hang,-1+hang,.15*(1-flat));
    if (pull>0) palmward.lerp(thumbward.set(-.2*side,-.25,-1),pull);
    palmward.addScaledVector(fingers,-palmward.dot(fingers)).normalize();
    thumbward.crossVectors(fingers,palmward);
    const small=person.female ? .92 : 1;
    part(plus(hand,fingers,.042*(1-flat)),(goofy ? side : -side)*small,small,small,color,hands,undefined,pivot.makeBasis(thumbward,fingers,palmward));
  }
  const cordColour=new T.Color(.06,.07,.08);
  function drawCord(points,thick=1) {
    if (distant || thick<.02 || rounded.count+cordBits>rounded.instanceMatrix.count) return;
    const r=thick*Math.max(.0036,.3*pixel)/size;
    for (let i=1;i<points.length;i++) {
      const a=points[i-1], to=plus(points[i],a,-1), far=size3(to);
      if (far<1e-4) continue;
      bone.quaternion.setFromUnitVectors(vertical,at3(to).divideScalar(far));
      part(at3(mix3(a,points[i],.5)).divideScalar(size),r,.62*far/size,r,cordColour,rounded,.3);
    }
  }
  const manes=colours([[.135,.108,.090],[.225,.165,.120],[.365,.280,.195]]).map(c=>c.multiplyScalar(.92));
  function drawHair(joints,swing,sets) {
    const {look,spine,front}=joints, crown=at3(joints.head), back=at3(look).multiplyScalar(-1), colour=manes[skin.hair], up=point(0,1,0);
    const lying=1-smooth(spine.y,.35,.8), down=point(0,-1,0).addScaledVector(back,.28);
    if (lying) down.lerp(at3(spine).multiplyScalar(-1).addScaledVector(at3(front),.60),.9*lying);
    down.x+=swing;
    down.normalize();
    const root=crown.clone().addScaledVector(back,.088).addScaledVector(up,.030+.02*lying);
    const strand=(from,way,length,wide,flat,beads)=>{
      const way2=way.clone(), p=from.clone(), bit=length/beads;
      for (let i=0;i<beads;i++) {
        const u=(i+.5)/beads, r=wide*(1-.62*u**1.6)*(sets==='plait' ? 1+.16*(i%2) : 1);
        p.addScaledVector(way2,.5*bit);
        bone.quaternion.setFromUnitVectors(vertical,way2);
        part(p,r,.72*bit,r*flat,colour,rounded,.4);
        p.addScaledVector(way2,.5*bit);
        way2.lerp(down,.45).normalize();
      }
    };
    if (sets==='knot') {
      part(root.clone().addScaledVector(back,.012).addScaledVector(up,.028),.043,.040,.040,colour,rounded,.4);
    } else if (sets==='loose') {
      const beside=point(look.z,0,-look.x);
      for (const s of [-1,-.45,.1,.6,1]) strand(crown.clone().addScaledVector(back,.066-.045*Math.abs(s)).addScaledVector(beside,.066*s).addScaledVector(up,-.015),down.clone().addScaledVector(beside,.10*s).normalize(),.19-.02*Math.abs(s),.030,.62,4);
    } else strand(root,back.clone().addScaledVector(up,-.55).addScaledVector(down,.3).normalize(),sets==='plait' ? .30 : .27,sets==='plait' ? .019 : .026,1,sets==='plait' ? 7 : 5);
  }
  const inSuit=place=>place==='chest' ? panels[person.suit] : suit;
  function drawBody(p,{wear=inSuit,swing=0,bareFeet=skin}={}) {
    const finned=person.kind==='body' ? 1-smooth(grounded,0,.5) : 0;
    const {female,build}=person, joints=bodyOf(female ? {...p,shoulder:.149,socket:.092} : p), slim=(female ? .90 : 1)*(1+.05*build);
    const {hip,collar,spine,across,front,arch,twist,head}=joints;
    const trunk=distant ? torsos.far : torsos;
    trunk.geometry.attributes.flex.setXYZW(trunk.count,arch,twist,female ? 1 : 0,0);
    part(hip,(female ? .915 : 1)*(1+.06*build),body.spine,(female ? .94 : 1)*(1+.05*build),wear('chest'),torsos,undefined,pivot.makeBasis(across,spine,front));
    bone.quaternion.setFromUnitVectors(vertical,axis.subVectors(head,collar).normalize());
    if (person!==eyes) {
      part(mix3(collar,head,.02),.066*(female ? .87 : 1),.046,.066*(female ? .87 : 1),wear('neck'),collars);
      const [turned,tilt,roll=0]=joints.gaze, small=female ? .955 : 1;
      bone.rotation.set(tilt,turned,roll,'YXZ');
      if (lies()) part(head,1.5,1.5,1.5,skin,portraits);
      else {
        part(head,...skin.build.map(v=>v*small),skin,heads);
        if (person.hair && !distant) drawHair(joints,swing,person.hair);
      }
    }
    for (const i of [0,1]) {
      const side=2*i-1, socket=joints.sockets[i], knee=joints.knees[i], foot=joints.feet[i];
      let shin=plus(knee,mix3(socket,foot,.5),-1);
      const calf=wear('calf',side), thigh=wear('thigh',side), sleeve=wear('sleeve',side);
      if (inner3(shin,shin)<1e-5) shin=p.knees[i];
      limb(socket,knee,slim*(female ? 1.03 : 1),bones.thigh,shin,thigh);
      limb(knee,mix3(foot,knee,.12),slim,bones.calf,shin,calf);
      part(knee,.0565*slim,.0565*slim,.0565*slim,calf);
      bone.rotation.set(joints.toes[i][1],joints.toes[i][0],0,'YXZ');
      const tread=female ? .92 : 1;
      part(foot,(goofy ? side : -side)*tread,tread,tread,bareFeet,feet);
      if (finned>0) {
        bone.rotation.set(joints.toes[i][1],joints.toes[i][0],0,'YXZ');
        part(foot,tread,tread,tread*finned,suit,fins);
      }
      const shoulder=joints.shoulders[i], elbow=joints.elbows[i], hand=joints.hands[i];
      let inner=plus(mix3(shoulder,hand,.5),elbow,-1);
      if (inner3(inner,inner)<1e-5) inner=scaled(p.elbows[i],-1);
      limb(shoulder,elbow,slim*(female ? .92 : 1),bones.upper,inner,sleeve);
      limb(elbow,hand,slim*(female ? .92 : 1),bones.fore,inner,sleeve);
      part(elbow,.0405*slim,.0405*slim,.0405*slim,sleeve);
      palm(hand,elbow,joints.palms[i],side,skin);
    }
    return joints;
  }
  const {smoothstep:smooth,lerp,clamp} = T.MathUtils;
  const tau = 2*Math.PI;
  const direction = sea.incidence.value;
  const offset = (x,d,plan=crestPlanAt(sea,x)) => -sea.k.value*direction.y*plan*(1-smooth(d,29,29+planFade));
  // Twin of the set and lull terms in unfolded(). Keep the constants equal.
  function waveHeight(x,elapsed,phase) {
    const lull = sea.between.value*(1+.14*Math.cos(.39*phase+x*.021));
    const beat = .94+.06*Math.cos(.72*phase+x*.037);
    return sea.face.value*groupHeight(elapsed,sea.omega.value,sea.interval.value,
                                      sea.setPlan.value,sea.setHeights.value,lull,beat);
  }
  // waveHeight() of one wave at many places
  function heightAlong(m) {
    const along=groupAlong(m/sea.omega.value,sea.omega.value,sea.interval.value,sea.setPlan.value,sea.setHeights.value);
    return x=>sea.face.value*along(sea.between.value*(1+.14*Math.cos(.39*m+x*.021)),.94+.06*Math.cos(.72*m+x*.037));
  }
  // Counts changes of the sea. Plans, sections and lessons cached under an older number are made again.
  let seaState=0;
  const lastSea=[];
  function noteSea() {
    const {face,k,omega,closing,uneven,pitching,halfWidth,between,interval,excursion,peelGain,groupSpeed,rising,shelf,profileHeight,profileRoller,setPlan,setHeights}=sea;
    const now=[face.value,k.value,omega.value,closing.value,uneven.value,pitching.value,halfWidth.value,between.value,interval.value,excursion.value,
      peelGain.value,groupSpeed.value,rising.value,shelf.value[0].z,direction.x,direction.y,direction.z,profileHeight.value.version,profileRoller.value.version,sea.plunges.value.version,...setPlan.value,...setHeights.value,
      sea.bankLine.value.version,sea.crestBend.value.version];
    if (now.length!==lastSea.length || now.some((v,i)=>!Object.is(v,lastSea[i]))) { seaState++; lastSea.length=0; lastSea.push(...now); }
  }
  const boards=colours([[.90,.90,.87],[.88,.86,.78],[.91,.91,.90],[.58,.70,.74],[.89,.87,.80],[.86,.86,.85],[.86,.66,.48],[.90,.89,.84]]);
  // CPU twin of unfolded(): height, foam and lip of the crest with phase peak, at x and d metres out.
  function sectionAt(x,d,time,peak) {
    const incoming=waveHeight(x,time-2+(direction.x*x+direction.y*(d-29))/sea.groupSpeed.value,peak);
    const group=sea.face.value ? incoming/sea.face.value : 0, bank=bankOf(x,group);
    const db=(d-bank)/Math.max(1,.21*sea.excursion.value);
    const rise=crestDrawnShape(x,peak,sea), grown=riseAt(sea,x,d,bank)*crestLag(rise,sea.uneven.value,d-bank);
    const active=rollerAt(sea,x,bank-d,group);
    const breaking=active*smooth(db,-12,0)*(1-smooth(db,0,7));
    const k=sea.k.value,slope=Math.sin(peak);
    const run=Math.max(0,bank-d+slope/(k*Math.max(.38,direction.y)));
    const spread=.375+.25*Math.max(0,sea.face.value-1.5)*sea.pitching.value;
    const seam=peelDrive(sea,x,peak-slope)+sea.peelGain.value*(run-ownLine(sea,x,group)), peel=smooth(seam,.375-spread,.375+spread), lip=breaking*peel;
    const gain=1.5*waveProfile(sea.profileHeight.value.image.data,x,bank-d,group);
    const shaped=crestDrawn(x,peak,sea.crestSeed.value.w,sea,rise)*grown, toward=smooth(db,0,6);
    const height=incoming*lerp(lerp(Math.max(gain,1),gain,peel),1,toward)*shaped;
    return {height,grown,breaking,lip,bank,roller:active,group,run,peel,seam,x,wave:Math.round(peak/tau)};
  }
  function bankOf(x,group) {
    const ordinary=sea.halfWidth.value ? 29 : 29+(1-sea.closing.value)*(6*Math.sin(.093*x)+3*Math.sin(.21*x));
    return ordinary+offshoreShift(sea.profileRoller.value.image.data,x,group);
  }
  // Share of the face and bank of the wave with crest phase m at x.
  function standing(x,m) {
    const group=waveHeight(x,m/sea.omega.value,m)/sea.face.value;
    return [group,bankOf(x,group)];
  }
  function throwAlone(x,m,height=heightAlong(m)) {
    return (.375-peelDrive(sea,x,m))/sea.peelGain.value+ownLine(sea,x,height(x)/sea.face.value);
  }
  // CPU twin of the throw map: where cell c of wave n throws, how much of a lip, how high, how strong. Kept, as it stays the same while the wave lives.
  // throwEach() decides for each column alone, throwWaits() holds back who is far ahead of a neighbour, throwCell() is for whole stretches.
  // All three count the metres from the line 29 m out, throwOf() from the bank.
  let thrown=new Map(), waiting=new Map(), stretched=new Map(), latest=new Map(), thrownFor='';
  const cellAt=c=>throwHalf*(2*c/(throwCells-1)-1);
  function throwEach(n,c) {
    const key=n*throwCells+c;
    if (thrown.has(key)) return thrown.get(key);
    const x=cellAt(c), m=tau*n, [group,bank]=standing(x,m);
    // From the middle outwards, and only while a place farther out could still be the first: none throws before -7 m.
    const height=heightAlong(m);
    let run=1e4, own=1e4, side=0;
    for (let j=0;j<=peelAsides && peelSlope*peelAside(j)-7.001<run;j++) for (let i=-j;i<=j;i+=2*j || 1) {
      const there=x+peelAside(i), late=peelSlope*Math.abs(there-x), alone=throwAlone(there,m,height);
      if (alone+late>run) continue;
      const from=Math.max(throwFirst(sea,there,m),alone), r=from+late;
      if (r<run || r===run && i<side) { run=r; own=from; side=i; }
    }
    own=Math.min(own,run);
    const formed=Math.max(2,clamp(own,-7,lipRun)), gain=1.5*waveProfile(sea.profileHeight.value.image.data,x,formed,group);
    const tall=group*Math.max(1,gain)*crestDrawn(x,m,sea.crestSeed.value.w,sea);
    const H=Math.max(.2,sea.face.value*tall*Math.min(1,gain)), push=wavePush(sea,n)+bedAt(sea,x,run-bank+bankOf(x,0));
    const lip=rollerAt(sea,x,Math.max(2,own+3*H),group)<lipBreaks ? -1 : throwsWith(H,push) && own<=lipRun && Math.abs(x)<=lipHalf-5 ? 1 : 0;
    const cell=[29-bank+clamp(run,-7,lipCarry),lip,tall,strengthOf(landsAt(H,push))];
    thrown.set(key,cell);
    return cell;
  }
  // How much later the crest gets to each cell than to the middle, by its bend and the swell's angle, in metres of its way, and for wave n the
  // latest each cell can throw, that included. Most of them hold nobody back.
  const crestLater=c=>{ const x=cellAt(c); return crestPlanAt(sea,x)-direction.x/direction.y*x; };
  function throwLatest(n) {
    if (!latest.has(n)) {
      const m=tau*n, height=heightAlong(m);
      latest.set(n,Array.from({length:throwCells},(_,c)=>{
        const x=cellAt(c), run=Math.max(throwFirst(sea,x,m),throwAlone(x,m,height));
        return 29-bankOf(x,height(x)/sea.face.value)+clamp(run,-7,lipCarry)+crestLater(c);
      }));
    }
    return latest.get(n);
  }
  function throwWaits(n,c) {
    const key=n*throwCells+c;
    if (waiting.has(key)) return waiting.get(key);
    const most=throwLatest(n), here=crestLater(c), cell=waitedThrow(i=>throwEach(n,c+i),i=>crestLater(c+i)-here,i=>(most[c+i] ?? -Infinity)-here);
    waiting.set(key,cell);
    return cell;
  }
  function throwCell(n,c) {
    const key=n*throwCells+c;
    if (stretched.has(key)) return stretched.get(key);
    const cell=wholeThrow(i=>throwWaits(n,clamp(c+i,0,throwCells-1)),throwLeast(sea.face.value));
    stretched.set(key,cell);
    return cell;
  }
  // Column of the throw map at x, between two cells. Forgets the cells of another sea.
  function throwColumn(x) {
    const now=[sea.face,sea.k,sea.omega,sea.peelGain].map(u=>u.value).join()+[sea.bankLine,sea.plunges,sea.profileRoller].map(u=>u.value.version);
    if (now!==thrownFor || thrown.size>2e4) { thrown=new Map(); waiting=new Map(); stretched=new Map(); latest=new Map(); thrownFor=now; }
    return clamp((x/throwHalf+1)/2*(throwCells-1),0,throwCells-1);
  }
  function throwOf(x,n) {
    const at=throwColumn(x), c=Math.min(throwCells-2,Math.floor(at)), f=at-c;
    const evened=c=>{
      const width=clamp(throwEven*sea.face.value*throwCell(n,c)[2],.4,2)*(throwCells-1)/(2*throwHalf), sum=[0,0,0,0];
      let all=0;
      for (let i=-12;i<=12;i++) { const g=Math.exp(-.5*i*i/(width*width)); all+=g; throwCell(n,clamp(c+i,0,throwCells-1)).forEach((v,j)=>sum[j]+=g*v); }
      const [past,lip,tall,P]=sum.map(v=>v/all);
      return [past+standing(cellAt(c),tau*n)[1]-29,lip,tall,strengthAt(P,lip)];
    };
    const a=evened(c), b=evened(c+1);
    return a.map((v,j)=>lerp(v,b[j],f));
  }
  // What of a throw does not hang on the clock, kept for every place and wave that was asked for.
  const falls={state:-1,waves:new Map(),size:0};
  function throwKept(x,n) {
    if (falls.state!==seaState || falls.size>20000) { falls.state=seaState; falls.waves.clear(); falls.size=0; }
    let wave=falls.waves.get(n);
    if (!wave) falls.waves.set(n,wave=new Map());
    let found=wave.get(x);
    if (!found) { wave.set(x,found=throwStill(x,n)); falls.size++; }
    return found;
  }
  function throwStill(x,n) {
    const m=tau*n, bank=standing(x,m)[1], way=d=>[sea.k.value*(direction.x*x+direction.y*(d-29)),offset(x,d)], [run,lip,tall,P]=throwOf(x,n);
    const ordinary=bankOf(x,0)+Math.max(...[1,2,3,4].map(j=>offshoreShift(sea.profileRoller.value.image.data,x,1+j/16)));
    return {P,H:sea.face.value*tall,run,m,tip:way(bank-run),edge:way(ordinary),over:way(bank),weight:lip*(1-smooth(Math.abs(x),lipHalf-5,lipHalf))};
  }
  // CPU twin of jetAnchor() for wave n: strength P, height H, weight w, age t (.26 tip leaves, 1 it lands).
  function throwAt(x,n,clock) {
    if (!(sea.lipAny.value>0) || sea.face.value<=1 || direction.y<.3 || Math.abs(x)>=lipHalf) return null;
    const {P,H,run,m,tip,edge:rim,over:top,weight}=throwKept(x,n), omega=sea.omega.value, phase=([way,plan])=>way+omega*(clock-2)+plan-m;
    const edge=phase(rim), over=phase(top)/omega;
    return {P,H,run,w:weight*smooth(edge,-2,-1.5)*(1-smooth(edge,3.7,4.28))*smooth(over,-3,-2.4),t:lipAge(P,phase(tip)/omega,H)};
  }
  // The plan is kept in steps of .67 m. Evened out over 8 m, so that nobody who follows the crest is jolted.
  function crestLine(x,time,wave) {
    const plan=.2*[-4,-2,0,2,4].reduce((sum,s)=>sum+crestPlanAt(sea,x+s),0);
    let d=29;
    for (let i=0;i<3;i++) d=29+((tau*wave-sea.omega.value*(time-2)-offset(x,d,plan))/sea.k.value-direction.x*x)/direction.y;
    return d;
  }
  function crestAt(x,time,wave) {
    const {excursion,profileRoller}=sea, d=crestLine(x,time,wave), peak=tau*wave;
    const {height,roller,bank,run,peel,group,seam}=sectionAt(x,d,time,peak), data=profileRoller.value.image.data;
    const inside=roller*(1-smooth((d-bank)/Math.max(1,.21*excursion.value),-10,0));
    const fill=clamp(4*group-1,0,1)*profileAt(data,x,bank-d-offshoreShift(data,x,group),Math.min(1,group)-.25);
    const white=smooth(inside*lerp(peel,1,fill*smooth(Math.min(run,(seam-.375)/sea.peelGain.value),0,16)),.1,.45);
    // What unfolded() draws of the height as a face: inside the bank the open shoulder flattens into swell, less so under
    // foam. Fitted to the heights the GPU finds.
    const steep=height*(1-.6*smooth(bank-d,10,35)*(1-.5*white));
    return {d,height,steep,white};
  }
  function shoulderOf({x,right,wave}) {
    const {face,clock}=sea, way=right ? 1 : -1;
    const greenAt=x=>{ const {height,white}=crestAt(x,clock.value,wave); return (1-white)*Math.min(1,height/(.8*face.value)); };
    return {ahead:[1.5,4,7,11,16,23].reduce((sum,q)=>sum+greenAt(x+way*q),0)/6,behind:1-greenAt(x-3.5*way),gone:1-greenAt(x)};
  }
  function breaksOn({height},x,time,wave) {
    return height>=.7 && crestAt(x,time+.3+.6*smooth(height,.9,1.5),wave).white>=.4;
  }
  // Whether a lip comes down on somebody over whom the crest passes at a time: it flies by then, or has landed and its tube is
  // still open. It lands ahead of the crest, so it is there before the crest turns white.
  function lipOver(x,time,wave) {
    const lip=throwAt(x,wave,time);
    return !!lip && lip.w>.4 && lip.t>.26 && lip.t<3;
  }
  // When the lip of a wave reaches an age, along the crest, worked out every 2.5 m where somebody asks. Infinity: none comes down there.
  function lipAlong(wave,age) {
    const at=crestTime(wave), kept=new Map(), timeAt=i=>{
      if (!kept.has(i)) {
        const x=2.5*i, lip=throwAt(x,wave,at), unit=lip ? lipTime(lip.P)*Math.sqrt(Math.max(.1,lip.H)/9.81) : 0;
        kept.set(i,lip && throwAt(x,wave,at+(.5-lip.t)*unit)?.w>.4 ? at+(age-lip.t)*unit : Infinity);
      }
      return kept.get(i);
    };
    return x=>{ const i=Math.floor(x/2.5), u=x/2.5-i, a=timeAt(i), b=timeAt(i+1); return Number.isFinite(a+b) ? lerp(a,b,u) : u<.5 ? a : b; };
  }
  // Duck dive, dt seconds from the crest. Also sets dive and pushes anchor and angles when the lip hits.
  function divePose(dt,section,skill,length) {
    let hit=0, stop=0;
    if (Math.abs(dt)<1.82 && sea.face.value>1 && direction.y>=.3) {
      const {height,lip,x,wave}=section, cell=lip>0 && sea.lipAny.value>0 ? throwCell(wave,Math.round(throwColumn(x))) : null;
      const sheet=cell ? cell[1]*lip : 0, plunge=cell?.[3];
      if (sheet>0) {
        const span=Math.min(1,tau/sea.omega.value/6);
        const reach=lipSpan(plunge)*height*sheet;
        const lead=Math.min(1.82,(.97*length+reach)*sea.k.value/(sea.omega.value*span));
        const lag=1.34*(1-skill)*smooth(sheet,0,.25);
        const depth=smooth(-lead-lag,-1.22,-.48);
        const cover=lerp(.055,.55+.5*height*1.23/1.05,depth);
        const overlap=.51+lipDrop(plunge)*height*sheet-cover;
        stop=smooth(overlap,0,.24)*smooth(dt,-lead,.28);
        hit=stop*(1-smooth(dt,.36,1.28));
        dt-=lag*(1-smooth(dt,0,1.28));
      }
    }
    const grip=smooth(dt,-1.82,-1.42)*(1-smooth(dt,.78,1.28));
    const press=(1-stop)*grip*smooth(dt,-1.54,-1.08)*(1-smooth(dt,-.9,-.33));
    const kick=(1-stop)*grip*smooth(dt,-1.28,-.84)*(1-smooth(dt,-.55,.03));
    const duck=grip*smooth(dt,-1.22,-.48)*(1-smooth(dt,.06,.97));
    const pitch=-.61*press+.48*(1-stop)*grip*smooth(dt,-.25,.3)*(1-smooth(dt,.48,.99));
    dive.set(duck*(1-stop)*(1+.35*smooth(section?.height ?? 0,1.2,2.6)),pitch+.42*hit);
    anchor.z+=.55*hit;
    angles.y+=.48*hit;
    return {grip,press,kick,duck:duck*(1-stop)};
  }
  function boardPhase(x,z,time=sea.clock.value) {
    return sea.k.value*(direction.x*x-direction.y*(z+29))+sea.omega.value*(time-2)+offset(x,-z);
  }
  function orbitalTravel(height,breaking) {
    return Math.min(.72/sea.k.value,sea.excursion.value*height/sea.face.value*(1+.39*breaking));
  }
  function correctDrift(track,height,breaking) {
    if (track>0) {
      const travel=orbitalTravel(height,breaking);
      const phase=boardPhase(anchor.x,anchor.z);
      let drift=0;
      for (let j=0;j<5;j++) drift=travel*direction.y*Math.sin(phase+sea.k.value*direction.y*drift);
      anchor.z-=track*drift;
    }
  }
  function scull(yaw,sit) {
    if (sit>0 && camera.position.y<32)
      markBoard(anchor.x,riderZ(sea,anchor.x,anchor.z),yaw,sit);
  }
  // Somebody in his seat: dives, paddles for or lets pass each crest. Depends on the clock only, not on frames.
  function waitingMotion(base,i,clock) {
    const omega=sea.omega.value, seed=i*2.4;
    const seaYaw=-Math.atan2(direction.x,direction.y);
    const x=base.x-1.3*Math.sin(seaYaw), d=-base.z+1.3*Math.cos(seaYaw);
    const along=direction.x*x+direction.y*(d-29);
    const shelf=d>65 ? (base.shelf??=shelfAt(sea,x,d)) : null;
    const phase=sea.k.value*along+omega*(clock-2)+offset(x,d)+(shelf?.phase??0);
    const peak=tau*Math.round(phase/tau);
    const elapsed=(phase-peak)/omega;
    const span=Math.min(6,.49*tau/omega), ahead=Math.min(base.chase,.40*span);
    const kept=base.sectionKept;
    const meet=()=>{
      const time=clock-elapsed, wave=Math.round(peak/tau), section=sectionAt(x,d,time+(shelf?.delay??0),peak);
      const dives=!shelf && (breaksOn(section,x,time,wave) || lipOver(x,time,wave));
      // Who paddles for a wave gets ahead, goes along with it for a moment and meets its crest later. He lets one pass that
      // throws by then.
      return {peak,state:seaState,x,d,section,dives,shut:!shelf && base.chase>0 && lipOver(x,time+ahead*sea.k.value/omega+.3,wave)};
    };
    const {section,dives,shut}=kept && kept.peak===peak && kept.state===seaState && kept.x===x && kept.d===d ? kept : base.sectionKept=meet();
    const {height,grown,breaking,lip}=section;
    const unit=Math.min(1,tau/omega/6), dt=elapsed/unit;
    const H=height/grown;
    const effort=.5+.5*Math.sin(seed);
    const chance=.10+.18*effort+.16*smooth(H,.62*sea.face.value,.9*sea.face.value);
    const chase=base.chase && !dives && !shut && H>=.45 && Math.cos(.618034*peak+seed)>Math.cos(Math.PI*chance)
      && (base.who.kind!=='long' || longboardWave(Math.max(H,height),faceWidthScale(sea.k.value),section.throws));
    const face=sea.face.value, set=dives || chase ? 0 : smooth(H,.8*face,1.02*face)*smooth(face,.8,1.5);
    const active=dives ? 1 : Math.max(set,.65*smooth(H,.6,1.4)*smooth(Math.cos(.67*peak+seed),.12,.85));
    const u=elapsed/span;
    const stance=chase ? smooth(u,-.85,-.51)*(1-smooth(u,.78,1))
                       : active*smooth(dt,Math.max(-span/unit,-2.9-1.5*set),Math.max(-span/unit+.8,-1.85-1.3*set))*(1-smooth(dt,1.55,2.9));
    const track=dives ? smooth(elapsed,-span,-.95)*(1-smooth(elapsed,.95,span)) : 0;
    const advance=dives ? track*2.6*smooth(dt,-1.65,1.65)
      : active*(.9+1.5*set)*smooth(dt,Math.max(-span/unit,-2.4-1.5*set),2.3)*(1-smooth(dt,2.3,Math.max(2.94,span)));
    let yaw=Math.PI+lerp(.44*Math.cos(seed)+.15*Math.sin(.58*clock+seed),seaYaw,stance);
    let travelYaw=seaYaw, distance=advance, drive=1;
    if (chase) {
      drive=smooth(u,-.55,-.38)*(1-smooth(u,-.03,.12))+smooth(u,.55,.69);
      const turnIn=smooth(u,-1,-.48)*(1-smooth(u,.12,.58));
      travelYaw=clamp(seaYaw,-.35,.35);
      yaw+=turnIn*(travelYaw-yaw);
      distance=-ahead*(.78+.22*effort)*
              smooth(u,-.49,.16)*(1-smooth(u,.55,1));
    }
    const show=base.who.kind==='body' && !dives && !chase && span>=2.8 && (Math.round(peak/tau)+i)%5===0;
    return {yaw,travelYaw,distance,track,height,breaking,lip,stance,drive,diveTime:dives ? dt : Infinity,
      spin:show ? elapsed/Math.min(3.6,span) : Infinity};
  }
  function meeting(at,clock,wave) {
    let time=clock, p=at(time);
    for (let j=0;j<6 && p?.water;j++) { time-=(boardPhase(p.x,p.z,time)-tau*wave)/sea.omega.value; p=at(time); }
    if (!p?.water) return null;
    const {x,z}=p, wall=sectionAt(x,-z,time,tau*wave), breaks=breaksOn(wall,x,time,wave), foam=breaks || wall.height>.25 && wall.height<.9 && crestAt(x,time,wave).white>.3;
    const ready=foam && [-.5,0,1.2].every(s=>{ const q=at(time+s); return q?.water && (q.free ?? 0)>.5 && Math.cos(q.yaw)<-.8; });
    return {time,x,z,wall,act:!ready ? null : breaks && -ground(x,z-bendAt(sea.bay.value,sea.halfWidth.value,x))>.9 ? 'under' : 'over'};
  }
  function metBy(base,source,at,clock,wave) {
    const kept=base.met;
    if (kept?.source!==source || kept.wave!==wave || kept.state!==seaState) base.met={source,wave,state:seaState,...meeting(at,clock,wave)};
    return base.met;
  }
  function visitMotion(base,i,clock,{person,car},source,at) {
    const bend=bendAt(sea.bay.value,sea.halfWidth.value,person.x);
    const calm={height:0,breaking:0,lip:0,distance:0,travelYaw:0,track:0,stance:0,diveTime:Infinity};
    if (!person.water) return {...calm,...person,z:person.z+bend,car,stand:1,floor:ground(person.x,person.z),step:person.walked/1.36};
    const {x,z,yaw,effort=0,drive=1,stand=0,sit=0,sprint=0,sprinting=0,look,lost}=person;
    const phase=boardPhase(x,z), wave=Math.round(phase/tau), dt=(phase-tau*wave)/sea.omega.value/Math.min(1,tau/sea.omega.value/6);
    const {wall,act}=metBy(base,source,at,clock,wave), does=lost?.wave===wave ? null : act, dip=does==='under' ? 1 : 0;
    const rise=does==='over' ? smooth(wall.height,.2,.35)*smooth(dt,-.9,-.35)*(1-smooth(dt,.35,1)) : 0;
    const brace=dip*smooth(dt,-2.8,-1.85)*(1-smooth(dt,1.35,2.7));
    const own={...calm,...wall,x,z,yaw,stand,floor:stand ? ground(x,z-bend) : 0,stance:Math.max(brace,effort),drive,rise,dip,sprint,sprinting,look,lost,diveTime:dip ? dt : Infinity};
    if (!sit) return own;
    const seat=waitingMotion(base,i,clock);
    // The waiting surfer rocks about pi. Keep the same side of the board
    // throughout the sit/lie transition, even when the two face opposite ways.
    const path=source.back!=null && (clock<source.back ? source.out : source.home);
    const anchor=path ? path.at(clock<source.back ? 0 : path.length).yaw : yaw;
    const seated=path ? anchor+turnTo(anchor,Math.PI)+seat.yaw-Math.PI : yaw+turnTo(yaw,seat.yaw);
    const moving=anchor+turnTo(anchor,yaw);
    return {...seat,dip:sit,distance:0,travelYaw:0,x:lerp(x,base.x-seat.distance*Math.sin(seat.travelYaw),sit),z:lerp(z,base.z-seat.distance*Math.cos(seat.travelYaw),sit),
      yaw:mixed(moving,seated,sit),track:sit*seat.track,stance:lerp(own.stance,seat.stance,sit),drive:lerp(drive,seat.drive,sit)};
  }
  function lossOn({who},at,from,to,hurry) {
    const period=tau/sea.omega.value, start=at(from), first=Math.ceil(boardPhase(start.x,start.z,from)/tau);
    for (let wave=first,clock=from;clock<to;wave++) {
      const met=meeting(at,clock,wave), luck=j=>hashed(9.1*wave+3.7*who.n+j);
      if (!met || met.time>to) return null;
      clock=met.time+period;
      if (met.act!=='under' || luck(.3)>=losesBoard(who,met.wall.height)) continue;
      const big=softly(met.wall.height,.7,2.4), plan=apartOf(who,{cause:luck(.1)<.6 ? 'bail' : 'held',side:luck(.2)<.5 ? 1 : -1,flips:luck(.5)<.45,up:1.2+(1.1+.7*luck(.7))*big,room:period-2.8});
      const waits=plan.end-plan.from+.55, rest=to-met.time-plan.end-1;
      if (plan.pace<.75 || hurry && waits/(rest-2)>.35) continue;
      return {...plan,wave,time:met.time,waits,rest:hurry ? rest : 0,drag:.8+2.2*big};
    }
    return null;
  }
  function delayed({time,from,end,waits,rest},clock) {
    const t=clock-time;
    return clock-eased(from-.5,from+.2,t)+eased(end-.2,end+1,t)+(rest ? metresAfter(t-end-1,waits,waits/(rest-2),2) : 0);
  }
  function swept(lost,p,clock) {
    const {time,from,end,up,drag}=lost, t=clock-time;
    return {...p,lost,z:p.z+drag*softly(t,-.1,up)*(1-softly(t,end,end+3+1.6*drag)),drive:(p.drive ?? 1)*(1-softly(t,from-.5,from)*(1-softly(t,end-.1,end+.7)))};
  }
  function roundAt(base,clock) {
    const {trip}=base, now=tripAt(trip,clock);
    if (now.name!=='out') return now;
    const start=clock-now.person.u, key=`${seaState} ${Math.round(start)}`;
    if (base.lost?.key!==key) base.lost={key,loss:lossOn(base,c=>tripAt(trip,c).person,start,start+trip.spans.out,true)};
    const {loss}=base.lost, then=loss ? tripAt(trip,delayed(loss,clock)) : now;
    return loss ? {...then,person:swept(loss,then.person,clock)} : now;
  }
  const rack=new T.Quaternion(), carried=new T.Quaternion(), tilt=new T.Euler();
  function racked(car,hand,x,z,yaw,floor) {
    const {y,pitch}=carStands(car,ground), c=Math.cos(yaw), s=Math.sin(yaw), turn=car.yaw-yaw;
    const dx=car.x+.29*hand*Math.cos(car.yaw)-x, dz=car.z-.29*hand*Math.sin(car.yaw)-z;
    rack.setFromEuler(tilt.set(-pitch,turn,Math.PI,'YXZ'));
    return point(c*dx-s*dz,y+carKinds[car.kind].rack-floor,s*dx+c*dz);
  }
  const seen=new T.Vector3();
  const unseen=(x,z)=>{
    seen.set(x,.4,riderZ(sea,x,z)).project(camera);
    return !(Math.abs(seen.z)<=1) || Math.max(Math.abs(seen.x),Math.abs(seen.y))>1.6;
  };
  // Rides are planned in blocks of waves, all seated in between, so any jump in time finds the same scene.
  const blockWaves=48, blockLead=26, swim=1.32;
  const crestTime=wave=>wave*tau/sea.omega.value+2;
  function plansOf(route,block) {
    if (route.plans?.state!==seaState) route.plans={state:seaState,blocks:new Map()};
    const {blocks}=route.plans;
    if (!blocks.has(block)) {
      if (blocks.size>4) blocks.delete(blocks.keys().next().value);
      blocks.set(block,{next:block*blockWaves,turns:new Map(),all:[],job:null});
    }
    return blocks.get(block);
  }
  const free=(route,own,x,d,gap)=>route.all.every(b=>b===own || (b.pupil ? Math.abs(b.x-x)>3.5 || d>4-b.z : Math.hypot(b.x-x,-b.z-d)>gap));
  function* planWave(route,plan,wave,begin,end) {
    const zero=crestTime(wave), {way:ways,centre}=route, speed=sea.omega.value/sea.k.value, middle=crestAt(centre,zero,wave), luck=j=>hashed(13.7*wave+.61*centre+j);
    if (middle.height<.70 || !route.bases.length) return;
    if (middle.height<.75*sea.face.value && luck(.1)<.3) return;
    const front=foamFront((x,t)=>crestAt(centre+x,zero+t,wave).white), sides=[ways.plus && 1,ways.minus && -1].filter(Boolean);
    const spots=takeoffs(front,{reach:Math.min(45,16+route.spread),ways:sides,fast:lineSpeed(middle.height,.8)}), given=[];
    if (!spots.length && middle.height<1.7 && luck(.7)<.4) spots.push(...[closeout(front,{ways:sides})].filter(Boolean));
    const steep=faceWidthScale(sea.k.value), throws=throwsAt(sea,wave);
    for (const spot of spots.slice(0,14)) {
      yield;
      if (given.length>1 || given.some(g=>g.way===spot.way || g.peak!==spot.peak ? Math.abs(g.x-spot.x)<40 : (spot.x-g.x)*spot.way<3.5)) continue;
      const x0=centre+spot.x, {d,height}=crestAt(x0,zero+spot.time,wave);
      // Screen the whole group before choosing five, including those who only paddle for it.
      const long=longboardWave(height,steep,throws);
      const hopeful=route.bases.filter(b=>!b.pupil && !!b.away===(centre!==0)).map((base,i)=>{
        const before=plan.turns.get(base)?.at(-1), way=Math.hypot(base.x-x0,-base.z-d-9);
        const {skill}=base.who, nerve=middle.height-(.95+2.6*skill);
        const taste=base.who.kind==='body' ? 6-16*sea.pitching.value : 0;
        return {base,before,way,cost:taste+way+11*hashed(5.3*wave+2.9*i)+9*Math.max(0,.55-skill)+(nerve>0 ? 40*nerve : 0)+(before?.line ? 30*softly(120-zero+before.to,0,120) : 0)};
      }).filter(c=>c.way<40 && c.cost<66 && (long || c.base.who.kind!=='long')).sort((a,b)=>a.cost-b.cost).slice(0,5);
      for (const {base,before} of hopeful) {
        yield;
        const turn=turnOn(route,wave,zero,front,spot,base,speed,steep);
        if (!turn || before && before.to>turn.from || turn.from<begin || turn.to>end || !stays(base,turn.from,turn.to) || plan.all.some(other=>meet(turn,other))) continue;
        if (!plan.turns.has(base)) plan.turns.set(base,[]);
        Object.assign(turn,{spot,front,begin});
        plan.turns.get(base).push(turn);
        plan.all.push(turn);
        let k=0;
        for (const rival of hopeful) {
          if (rival.base===base || k>1 || rival.base.who.kind==='long' && !longboardWave(turn.line.height,steep)) continue;
          const try2=tryOn(route,turn,rival.base,k), last=plan.turns.get(rival.base)?.at(-1);
          if (!try2 || last && last.to>try2.from || try2.from<begin || try2.to>end || !stays(rival.base,try2.from,try2.to) || plan.all.some(other=>meet(try2,other))) continue;
          if (!plan.turns.has(rival.base)) plan.turns.set(rival.base,[]);
          Object.assign(try2,{base:rival.base,begin,beside:{turn,k}});
          plan.turns.get(rival.base).push(try2);
          plan.all.push(try2);
          k++;
        }
        given.push(spot);
        break;
      }
    }
  }
  const whereAt=(turn,clock)=>turn.line && clock>=turn.pops && clock<turn.back ? afterRide(turn,clock-turn.pops) : paddling(turn,clock);
  const onIt=(turn,t)=>turn.line && t>turn.pops && t<turn.pops+turn.line.time+1;
  function meet(a,b) {
    for (let t=Math.max(a.from,b.from);t<Math.min(a.to,b.to);t+=.4) {
      const p=whereAt(a,t), q=whereAt(b,t);
      if (Math.hypot(p.x-q.x,p.z-q.z)<(onIt(a,t) || onIt(b,t) ? 3.2 : 1.8)) return true;
    }
    return false;
  }
  const sprintTime=3.6, sprintPace=1.9;
  const eased=(a,b,t)=>{ const u=clamp((t-a)/(b-a),0,1); return (b-a)*u*u*u*(1-.5*u)+Math.max(0,t-b); };
  // One whole turn: seat, paddle out, sprint, ride, fall or exit, way home. Null if any part is not possible.
  function turnOn(route,wave,zero,front,spot,base,speed,steep) {
    const {who}=base, {centre}=route;
    let here={};
    const crest=(x,t)=>{
      if (here.x!==x || here.t!==t) { const c=crestAt(centre+x,zero+t,wave); here={x,t,d:c.d,height:c.steep,faces:c.steep>.55*c.height}; }
      return here;
    };
    const line=rideLine(front,crest,spot,who,{speed,steep,room:(x,t)=>{ const {d,faces}=crest(x,t); return faces && route.clear(centre+x,d-1) && free(route,base,centre+x,d-2,2.4); }});
    if (!line || line.height<leastWave(who,sea.face.value) || line.time<(line.end==='fall' ? .55*line.pop : line.pop+(spot.shut && who.skill<.7 ? .25 : spot.shut ? .6 : 1.1))) return null;
    const pops=zero+line.start, x0=centre+line.points[0].x, d0=crestLine(x0,pops,wave)-line.points[0].lead;
    if (!route.clear(x0,d0)) return null;
    const run=sprintPace*eased(-sprintTime,-sprintTime+1.2,0)+(speed-sprintPace)*eased(-.75,.05,0), slant=.05+.10*who.skill;
    const ready={x:x0-line.way*slant*run,z:-d0-run}, seat={x:base.x,z:base.z};
    if (!route.clear(ready.x,-ready.z) || !free(route,base,ready.x,-ready.z,2.2)) return null;
    const out=paddleTrack(seat,ready), swift=1.15+.35*who.skill, outTime=strideTime(out.length,swift,1.6);
    const turn={wave,base,line,pops,x0,d0,run,slant,ready,out,swift,from:pops-sprintTime-1.5-outTime};
    if (outTime>24) return null;
    const period=tau/sea.omega.value;
    if (line.end==='fall' || line.exit) turn.spill=spillOf(who,{wave,way:line.way,early:line.time<line.pop+.3,exit:line.exit,height:line.height,room:period-1.2});
    turn.rest=turn.spill ? turn.spill.end+.2 : {kick:3.3,straight:4.4}[line.end];
    if (line.end==='straight') for (const e of [.8,1.6,2.4,turn.rest]) {
      const p=afterRide(turn,line.time+e);
      if (!route.clear(p.x,-p.z-1) || !free(route,base,p.x,-p.z,2.2)) return null;
    }
    const last=afterRide(turn,line.time+turn.rest);
    turn.home=paddleTrack(last,seat,3*line.way);
    turn.homeYaw=last.yaw;
    turn.back=pops+line.time+turn.rest;
    turn.to=turn.back+strideTime(turn.home.length,swim,2.2);
    turn.loss=lossOn(base,c=>paddling(turn,c),turn.back,turn.to,false);
    if (turn.loss) turn.to+=turn.loss.waits;
    return turn;
  }
  const triedFor=1.7;
  function tryOn(route,{wave,pops,x0,d0,run,line},base,k) {
    const {skill}=base.who, x=x0+line.way*(6+4.5*k), ready={x,z:-d0-run-1.5-1.2*k}, seat={x:base.x,z:base.z};
    if (skill<.4 || !route.clear(x,-ready.z) || !free(route,base,x,-ready.z,2.2)) return null;
    const out=paddleTrack(seat,ready), swift=1.15+.35*skill, outTime=strideTime(out.length,swift,1.6);
    if (outTime>24 || out.length<4) return null;
    const go=pops-sprintTime+.3, stop=go+triedFor, end={x,z:ready.z+2.3}, back=stop+5.5;
    const home=paddleTrack(end,seat,2*line.way);
    return {wave,line:null,go,stop,ready,end,out,swift,from:go-1.5-outTime,home,homeYaw:line.way*.35,back,to:back+strideTime(home.length,swim,2.2),way:line.way,pops:Infinity};
  }
  function onWave({line,pops,wave,x0},t) {
    const {x,lead}=lineAt(line,t), over=x0-line.points[0].x;
    return {x:x+over,z:lead-crestLine(x+over,pops+t,wave)};
  }
  function afterRide(turn,t) {
    const {line}=turn, e=Math.max(0,t-line.time), last=line.time-.04;
    const a=onWave(turn,Math.min(t,line.time));
    if (!e) return a;
    const b=onWave(turn,last), c=onWave(turn,last+.04);
    const carried=line.end==='straight' ? 2.3 : turn.spill ? spills[turn.spill.cause].runs : 0, slow=line.end==='kick' ? .55 : turn.spill ? spills[turn.spill.cause].slow : .9;
    const vx=(c.x-b.x)/.04, vz=(c.z-b.z)/.04, glide=Math.min(e,carried)+slow*(1-Math.exp(-Math.max(0,e-carried)/slow));
    const yaw=headingAt(turn,line.time);
    return {x:a.x+vx*(line.end==='straight' ? .5*(1-Math.exp(-e/.5)) : glide),z:a.z+vz*glide*(line.end==='straight' ? .9 : 1),
      yaw:line.end==='kick' ? yaw+turnTo(yaw,line.way*2.75)*softly(e,0,1.35) : line.end==='straight' ? yaw*(1-softly(e,0,1))+line.way*2.4*softly(e,2.9,4.4) : yaw+line.way*1.1*softly(e,0,2.5)};
  }
  function headingAt(turn,t) {
    const {line,slant,pops,wave,x0}=turn, u=clamp(t,0,line.time), {x,yaw}=lineAt(line,u), at=x+x0-line.points[0].x, h=2;
    const slope=(crestLine(at+h,pops+u,wave)-crestLine(at-h,pops+u,wave))/(2*h);
    return mixed(Math.atan2(line.way*slant,1),yaw+clamp(Math.atan(slope),-.6,.6),softly(t,0,.6));
  }
  const leanAt=(rate,pace=5)=>-1.1*Math.tanh(Math.atan(1.05*pace*rate/9.81)/1.1);
  function ridesOf(route,from,to) {
    noteSea();
    const found=[];
    if (route.limit>0) for (let c=from;c<to;c+=4) for (const base of route.bases) {
      if (base.pupil || base.who.kind==='body') continue;
      const turn=turnAt(base.route ?? route,base,c), line=turn?.line;
      if (!line || line.time<line.pop+2 || turn.pops<from || found.some(r=>r.turn.base===base && Math.abs(r.pops-turn.pops)<1)) continue;
      const trip=base.trip && roundAt(base,turn.pops);
      if (trip && trip.person?.sit!==1) continue;
      const room=found.length, points=[0,.25,.5,.75,1].map(u=>onWave(turn,u*line.time)), halfway=points[2];
      const green=points.reduce((sum,p,i)=>{ const {white}=crestAt(p.x+line.way*5,turn.pops+.25*i*line.time,turn.wave); return sum+(1-white)/5; },0);
      found.push({turn,who:base.who,way:line.way,pops:turn.pops,time:line.time,end:line.end,order:room,passing:{x:halfway.x+1.5*line.way,z:riderZ(sea,halfway.x,points[4].z)+5.5},
        score:1.3*Math.min(11,line.time)+3.2*Math.min(2,line.height)+5*green+1.5*base.who.skill-(line.end==='fall' ? 1 : 0)});
    }
    return found.sort((a,b)=>b.score-a.score);
  }
  function aboard({turn,pops},t) {
    const {line}=turn, {pop}=line, whereIs=t=>t<0 ? paddling(turn,pops+t) : afterRide(turn,t), p=whereIs(t);
    const yaw=p.yaw ?? headingAt(turn,t), e=t-line.time;
    const near=[-.9,-.45,0,.45,.9].map(s=>whereIs(t+s)), mean=k=>near.reduce((sum,q)=>sum+q[k],0)/5, x=mean('x');
    person=turn.base.who;
    const {pose,lean,pitch,high,bank}=riding(turn,pops+t), head=at3(bodyOf(pose).head).multiplyScalar(person.size);
    if (person.goofy) head.x*=-1;
    head.y+=high;
    return {head:head.applyAxisAngle(point(0,0,1),lean),lean,pitch,way:line.way,x:p.x,z:p.z,yaw,calm:{x,z:riderZ(sea,x,mean('z'))},stands:smooth(t,.25*pop,1.1*pop)*(1-smooth(e,0,.8)),bank};
  }
  // The plan of the block around this moment, made for all waves that matter by then. With a limit in milliseconds the
  // work stops there and goes on with the next call.
  function planAt(route,clock,limit=Infinity) {
    const period=tau/sea.omega.value, block=Math.floor(((clock+blockLead)/period)/blockWaves), plan=plansOf(route,block), end=(block+1)*blockWaves*period-blockLead;
    const last=Math.min((block+1)*blockWaves-1,Math.floor((clock+34+sooner)/period)), stop=performance.now()+limit;
    while (plan.job || plan.next<=last) {
      plan.job??=planWave(route,plan,plan.next++,end-blockWaves*period,end);
      if (plan.job.next().done) plan.job=null;
      if (performance.now()>stop) break;
    }
    return plan;
  }
  // Works at the plans for a moment for so many milliseconds. True when paddle() can show it without more of them.
  function planned(route,clock,limit) {
    noteSea();
    const wave=Math.floor((clock+34+sooner)*sea.omega.value/tau);
    return !(route.limit>0) || [route,...route.others].every(peak=>{
      const plan=planAt(peak,clock,limit), block=Math.floor((clock+blockLead)*sea.omega.value/tau/blockWaves);
      return !plan.job && plan.next>Math.min((block+1)*blockWaves-1,wave);
    });
  }
  // A turn as it is shown. Rides are planned by the white of the crest, but a lip comes down before its crest is white: for a rider a place is broken
  // from this age of its lip on, when the crest begins to hang over. A ride the lip would hit starts where it still has room, up to `sooner` seconds
  // before its plan, or it is left out. The throw of a wave takes milliseconds to work out, so a ride asks for it only when it is near. The answer
  // depends on the plan alone: any jump in time finds the same scene.
  const broken=.2, sooner=6;
  let asPlanned=false;
  function shown(route,plan,turn) {
    if (turn.shown!==undefined) return turn.shown;
    const {wave,base,line,beside,begin,spot}=turn, {centre}=route, zero=crestTime(wave), turns=plan.turns.get(base), before=turns[turns.indexOf(turn)-1];
    const fits=t=>t && t.from>=Math.max(begin,turn.from-sooner,before?.to ?? begin) && t.to<=turn.to && stays(base,t.from,t.to) && !plan.all.some(o=>o!==turn && o.wave<=wave && o.beside?.turn!==turn && meet(t,o));
    const keep=t=>{ if (t) t.shown=t; return turn.shown=t; };
    if (beside) {
      const led=shown(route,plan,beside.turn), t=led===beside.turn ? turn : led && tryOn(route,led,base,beside.k);
      return keep(t===turn || fits(t) ? t : null);
    }
    const falls=lipAlong(wave,broken), last=line.points.length-1;
    if (!line.points.some((p,i)=>i%2===0 && falls(centre+p.x)<turn.pops+line.time*i/last)) return keep(turn);
    const front={time:x=>Math.min(turn.front.time(x),falls(centre+x)-zero)};
    for (const further of [0,5,10]) {
      const x=spot.x+further*spot.way, time=front.time(x), t=Number.isFinite(time) ? turnOn(route,wave,zero,front,{...spot,x,time},base,sea.omega.value/sea.k.value,faceWidthScale(sea.k.value)) : null;
      if (fits(t)) return keep(t);
    }
    return keep(null);
  }
  function turnAt(route,base,clock) {
    const plan=planAt(route,clock);
    for (const planned of plan.turns.get(base) ?? []) {
      if (clock<planned.from-sooner || clock>=planned.to) continue;
      const turn=asPlanned ? planned : shown(route,plan,planned);
      if (turn && clock>=turn.from && clock<turn.to) return S.mode==='still' && turn.line?.height<.75 ? null : turn;
    }
    return null;
  }
  const strokes=clock=>(.60+.06*Math.sin(person.seed)+.05*person.skill)*clock+person.seed;
  const sprinted=t=>eased(-sprintTime,-sprintTime+1.2,Math.min(0,t))/(sprintTime-.6);
  const lies=()=>person.kind==='body', lyingPose=how=>(lies() ? kickPose : paddlePose)(how);
  const draught=()=>lies() ? .075 : .055*boardKinds[person.kind].low, sternDown=.07;
  function wetPose(m,clock) {
    const {skill,seed}=person, {stance,drive=1,sprint=0}=m;
    const phase=strokes(clock)+(m.sprinting ? sprinted(m.sprinting) : 0), prone=clamp((stance-.02)/.6,0,1), effort=drive*smooth(stance,.4,.9);
    const scan=.62*Math.sin(.33*clock+seed)+.34*Math.cos(.19*clock-2*seed);
    const lying=lyingPose({phase,effort,sprint,skill,seed,look:m.look ?? .10*Math.sin(.4*clock+seed)});
    if (prone>=1) return lying;
    const waiting={clock,seed,skill,scan:scan*(1-prone)};
    return lies() ? between2(hangPose(waiting),lying,softly(prone,0,1)) : lieDown(sitPose(waiting),lying,prone);
  }
  function wavePose(turn,t,clock) {
    const {line}=turn, {skill,seed,goofy:right}=person, kind=boardKinds[person.kind], toes=right ? 1 : -1;
    const yaw=headingAt(turn,t), rateAt=t=>(headingAt(turn,t+.24)-headingAt(turn,t-.24))/.48, rate=rateAt(t);
    const steady=softly(t,line.pop*.7,line.pop+.5);
    const {dlift}=lineAt(line,Math.min(t,line.time));
    if (lies()) {
      const paceAt=t=>line.way*lineAt(line,clamp(t,0,line.time)).dx, trim=steady*clamp(.45*(paceAt(t+.45)-paceAt(t-.15))-.35*dlift,-1,1);
      return {yaw,rate,trim,pose:pronePose({way:line.way,lean:Math.tanh(.55*rate)*steady,trim,look:clamp(line.way*1.0-yaw,-.9,.9)*steady+.10*Math.sin(.9*t+seed),skill,seed,clock})};
    }
    const land=softly(t,.4*line.pop,.75*line.pop)*(1-softly(t,line.pop+.10,line.pop+1.1)), w=weightAt(line,t,person), limit=(v,most)=>most*Math.tanh(v/most);
    const ahead=s=>toes*[-.08,0,.08].reduce((sum,d)=>sum+Math.sin(.5*(headingAt(turn,t+s+d)-yaw)),0)*2/3*steady, face=toes*line.way, sure=.35+.65*smooth(skill,.3,.85);
    const open=s=>{ const v=-1.35*sure*ahead(s)+.75*face*w.back; return v>0 ? limit(v,1.6) : limit(v,1.05); };
    const toe=toes*Math.tanh(.8*rateAt(t+.05))*steady, beyond=-toes*2*Math.sin(.5*(line.way*1.3-yaw));
    const look=limit(-1.1*sure*ahead(.55)+(1.1-.65*sure)*beyond*(1-w.back),1.5);
    const fore=clamp(w.fore+.45*steady*clamp(-.8*dlift,-.5,1)*sure-.45*(1-smooth(skill,.2,.6)),-1,1);
    const crouch=.42+.06*skill+(w.press<0 ? .55 : .36)*w.press+.04*Math.abs(toe)+.26*land;
    return {yaw,rate,fore:fore*steady,pose:ridePose({...kind,crouch,toe,fore:fore*steady,drive:w.drive,coil:open(.30),hips:open(.17),trail:toes*Math.tanh(.4*rateAt(t-.18)),swing:face>0 ? w.thrown-.7*w.wound : .4*w.wound-w.thrown,
      look,tilt:.14*w.thrown-.20*w.low,aim:look,dip:w.low,level:.6*toes*leanAt(rate)*steady,backside:face<0 ? steady : 0,skill,seed,clock,wobble:1-skill+.4*land})};
  }
  // Body and board of `person` on a wave: the pose, roll and pitch of the board, the lean of the body and how high it floats.
  function riding(turn,clock) {
    const t=clock-turn.pops, {line}=turn, {pop}=line, e=t-line.time, {skill,seed}=person, right=person.goofy, at=afterRide(turn,t);
    const lying=()=>lyingPose({phase:strokes(clock)+sprinted(t)+.5*right,effort:1-smooth(t,0,.2),sprint:1-smooth(e,0,1),skill,seed});
    const ridden=wavePose(turn,Math.min(t,line.time),clock), lean=leanAt(ridden.rate,lineAt(line,Math.min(t,line.time)).pace);
    const kind=boardKinds[person.kind], getUp=(to,u)=>lies() ? slideUp(lying(),to,u) : popUp(lying(),to,u,{skill,...kind});
    const yaw=at.yaw ?? ridden.yaw;
    let stood=getUp(ridden.pose,mixed(-.3,1.05,Math.min(t,line.time)/pop)), bank=lean*softly(t,.5*pop,pop+.3), pose;
    const planing=smooth(t,0,pop)*(1-smooth(e,1,line.end==='straight' ? 3.4 : 3))*(turn.spill?.cause==='sit' ? 1-smooth(e,-.9,0) : 1);
    let pitch=lies() ? mixed(sternDown,.03-.07*ridden.trim,planing) : (ridden.fore<0 ? -.13 : -.01)*ridden.fore*(1-smooth(e,0,.5));
    if (turn.spill) {
      const gone=smooth(e,-.5,0);
      stood=losing(stood,turn.spill,gone);
      pitch-=spills[turn.spill.cause].nose*gone*(1-smooth(e,.25,.9));
    }
    const falls=e>0 && line.end!=='kick' && line.end!=='straight';
    if (e<=0 || falls) pose=stood;
    else {
      if (line.end==='kick') {
        bank=mixed(bank,-.5*line.way*Math.sin(Math.PI*smooth(e,0,1.3)),smooth(e,0,.3));
        const over=smooth(e,0,.55)*(1-smooth(e,1.0,2.0));
        pitch+=.44*over;
        let back;
        if (lies()) back=pronePose({way:line.way,lean:.8*line.way*over,trim:-over,skill,seed,clock});
        else {
          back=ridePose({...kind,crouch:.62,fore:-.95*over,coil:-.3*line.way*(right ? 1 : -1),look:0,skill,seed,clock,wobble:.3});
          back.hands=back.hands.map(h=>plus(h,vec(0,.16,0),over));
        }
        pose=getUp(between2(stood,back,smooth(e,0,.45)),1.4-1.7*smooth(e,1.0,3.0));
      } else {
        bank*=1-smooth(e,0,.5);
        const low=lies() ? pronePose({way:line.way,trim:-.5+.2*Math.sin(5*e),lean:.15*Math.sin(4*e),skill,seed,clock,rough:1})
          : ridePose({...kind,crouch:.85+.06*Math.sin(5*e),fore:-.4,toe:.06*Math.sin(3*e),look:0,skill:.6*skill,seed,clock,wobble:1.2});
        pose=getUp(between2(stood,low,smooth(e,0,.6)),1.4-1.7*smooth(e,1.9,3.5));
      }
    }
    const face=.34*Math.min(1,line.height/1.3)*Math.sin(Math.PI*clamp(lineAt(line,Math.min(t,line.time)).lift,.08,.92))*Math.sin(yaw)*smooth(t,.6*pop,pop+.6);
    if (falls && lies()) pitch=mixed(pitch*(1-smooth(e,0,.5)),sternDown,smooth(e,...turn.spill.climb));
    const low=draught();
    return {at,t,e,yaw,rate:ridden.rate,pose,falls,pitch,...rideBalance(bank,face,mixed(-low,.09,planing),e,turn.spill,low)};
  }
  function drawTurn(turn,clock) {
    const {at,t,e,yaw,rate,pose,falls,roll,lean,pitch,high}=riding(turn,clock), {line}=turn, {pop}=line, kind=boardKinds[person.kind];
    anchor.set(at.x,high,at.z);
    figure(at.x,at.z,48);
    spray(turn,t);
    if (t>.4*pop && e<2) wakesOf.push([at.x,at.z,at.yaw ?? headingAt(turn,t),.30*smooth(t,.4*pop,pop)*(1-smooth(e,0,line.end==='straight' ? 2.4 : .5))]);
    goofy=person.goofy;
    dive.set(0,pitch);
    const bend=clamp(-.25*rate,-.4,.4)+.06*Math.sin(3*t+person.seed);
    angles.set(yaw,roll);
    if (falls) return fallOff(turn,e,clock,pose,lean,bend);
    calm=smooth(e,1.5,turn.rest);
    drawBoard(point(0,.031,0));
    angles.y=lean;
    const {feet}=drawBody(pose,{swing:clamp(-.10*rate,-.5,.5)}), tail=tailOf(kind);
    if (pixel<.02 && !lies()) drawCord(trailOf(scaled(feet[0],size),vec(0,.075,-.92*tail),leashOf[person.kind],cordBits,bend,mixed(1.6,.2,smooth(t,.8*pop,pop+1.2))),smooth(t,.3*pop,pop)*(1-smooth(e,turn.rest-.6,turn.rest)));
    goofy=false;
  }
  function fallOff(turn,e,clock,from,lean,bend) {
    const {spill}=turn;
    const lying=lyingPose({phase:strokes(clock),effort:0,skill:person.skill,seed:person.seed});
    drawApart(spill,e,clock,from,goofy ? flipped(lying) : lying,.031,bend,lean);
    const {x,z,flip,big}=spills[spill.cause];
    splash(e-.55,turn.wave,spill.side*(flip ? 1.1 : x),z*.8,big);
    if (spill.cause==='dig') splash(e+.18,turn.wave+1.7,0,.85*tailOf(boardKinds[person.kind]));
    goofy=false;
  }
  const turned=new T.Euler(), hub=new T.Matrix4();
  // Body and board apart with the leash between. from: last pose on the board, back: first one on it again.
  function drawApart(plan,e,clock,from,back,deck,bend=0,lean=angles.y) {
    const {seed}=person, {side,length,tail,cause}=plan, q=apartAt(e,plan), {on}=q;
    let p=q.caught ? between2(cause==='held' ? diving(from,{grip:smooth(e,-.35,-.05),press:0,kick:0,duck:.6*smooth(e,-.35,-.05),knee:0},boardKinds[person.kind]) : from,swimPose(e,seed),q.swim) : between2(from,lies() ? slidePose(e,seed) : spills[cause].flip ? tumblePose(e,seed) : leapPose(cause,e,seed),smooth(e,0,.30));
    p=between2(p,fetchPose(e,clock,seed,q,side,q.caught ? 0 : 1.3*side),q.afloat);
    if (on>0) {
      const [a,b]=plan.climb, part=(u,v)=>smooth(e,mixed(a,b,u),mixed(a,b,v)), heave=Math.sin(Math.PI*on);
      p=between2(p,back,on,{hands:[part(0,.5),part(.06,.56)],feet:[part(.33,1),part(.22,.89)]});
      p.hip=plus(p.hip,vec(0,.22,0),heave); p.collar=plus(p.collar,vec(0,.20,0),heave);
    }
    const place=at3(p.hip).multiplyScalar(size);
    loose.makeRotationFromEuler(turned.set(...q.spin,'YXZ')).multiply(pivot.makeTranslation(-place.x,-place.y,-place.z)).premultiply(hub.makeTranslation(place.x+q.body.x,place.y+q.body.y,place.z+q.body.z));
    // Carry the difference between body lean and board roll into the leash frame too.
    if (lean!==angles.y) loose.premultiply(hub.makeRotationZ((goofy ? -1 : 1)*(lean-angles.y)));
    adrift=true;
    const joints=drawBody(p), inWorld=v=>at3(v).multiplyScalar(size).applyMatrix4(loose), ankle=lies() ? inWorld(mix3(joints.shoulders[1],joints.elbows[1],.6)) : inWorld(joints.feet[!goofy && person.goofy ? 1 : 0]);
    adrift=false;
    const tip=new T.Quaternion().setFromEuler(turned.set(...q.tip,'YXZ')), plug=plus(q.board,point(0,.045,-.92*tail).applyQuaternion(tip)), held=mix3(tethered(ankle,plug,length),plug,q.near), board=plus(q.board,plus(held,plug,-1));
    const sunk=.5*(held.y-plug.y);
    board.y-=sunk;
    tip.multiply(new T.Quaternion().setFromAxisAngle(point(1,0,0),sunk/(.92*tail)));
    drawBoard(point(board.x,board.y+deck,board.z),tip);
    let cord=cordOf(ankle,held,length,cordBits,vec(.5*side,-.45,-.75));
    if (!q.caught && e<.35) cord=trailOf(ankle,held,length,cordBits,bend).map((v,j)=>mix3(v,cord[j],smooth(e,0,.35)));
    if (q.haul>0) {
      const reach=inWorld(vec(0,.0,.5)), chest=inWorld(vec(0,-.04,.16)), won=cordOf(ankle,chest,Math.max(.5,length-size3(plus(held,chest,-1))),cordBits-4,vec(.6*side,-.5,.5));
      cord=cord.map((v,j)=>mix3(v,j<=cordBits-4 ? won[j] : j===cordBits-3 ? reach : mix3(reach,held,(j-cordBits+3)/3),q.haul));
    }
    drawCord(cord,(q.caught ? smooth(e,plan.from,plan.from+.4) : 1)*(1-smooth(e,plan.end-.5,plan.end)));
  }
  function waterAt(x,z,time,out) {
    const phase=boardPhase(x,z,time), {height,breaking}=sectionAt(x,-z,time,tau*Math.round(phase/tau)), c=Math.cos(phase), c2=2*c*c-1;
    out.x=x;
    out.y=.5*height*(c+.18*c2+.05*c*(2*c2-1))/1.05;
    out.z=riderZ(sea,x,z)+orbitalTravel(height,breaking)*Math.sin(phase)*direction.y+.5*height*breaking*(.26*c+.19*Math.max(0,c)**4);
    return out;
  }
  const here={x:0,y:0,z:0}, fore={x:0,y:0,z:0}, air={column:0,eye:[0,0,0],light:[0,1,0],glow:1,thin:0,blow:[0,0]};
  function inAir() {
    const {position:eye}=camera, sun=sea.sunDir.value, direct=sea.directSun.value, tint=sea.sceneTint.value, {x:wx,y:wz}=sea.windVelocity.value;
    waterAt(anchor.x,anchor.z,sea.clock.value,here);
    // Spray flies in an upright frame: the fraction .664 makes the pitch limit in the vertex shader zero.
    air.column=footingOf(anchor.x,anchor.z,0)+.664;
    const [x,y,z]=air.eye=[eye.x-here.x,eye.y-here.y,eye.z-here.z], far=Math.hypot(x,y,z) || 1, behind=(x*sun.x+y*sun.y+z*sun.z)/far, turn=.8*Math.max(0,behind);
    const n=[sun.x-turn*x/far,sun.y-turn*y/far+.35,sun.z-turn*z/far], l=Math.hypot(...n) || 1;
    air.light=n.map(v=>v/l);
    const lit=clamp(Math.sqrt(tint[11].x*(.66*tint[6].y)**2+tint[11].y*direct*(.66*tint[5].y)**2),.08,.95);
    air.glow=-Math.log(1-.95*lit)/(3*lit)*(1+.4*direct*Math.max(0,-behind)**3);
    air.thin=.75*pixel;
    air.blow=[.6*wx,.6*wz];
  }
  function fleck(x,y,z,vx,vy,vz,r,much,mesh=mist,drawn=.011/r,laid=0) {
    const i=mesh.count;
    if (much<.004 || i>=mesh.instanceMatrix.count) return;
    const [ex,ey,ez]=air.eye, dx=ex-x, dy=ey-y, dz=ez-z, far=Math.sqrt(dx*dx+dy*dy+dz*dz) || 1;
    const along=(vx*dx+vy*dy+vz*dz)/(far*far);
    let ax=vx-along*dx, ay=vy-along*dy, az=vz-along*dz, fast=Math.sqrt(ax*ax+ay*ay+az*az);
    if (fast<1e-3) { ax=-dx*dy; ay=dx*dx+dz*dz; az=-dz*dy; fast=Math.sqrt(ax*ax+ay*ay+az*az) || 1; ax/=fast; ay/=fast; az/=fast; fast=0; }
    else { ax/=fast; ay/=fast; az/=fast; }
    const wide=Math.max(r,air.thin), long=wide+r*drawn*fast, shade=much*Math.min(1,r/wide)*r*(1+drawn*fast)/long*air.glow;
    const sx=(ay*dz-az*dy)/far*wide, sy=(az*dx-ax*dz)/far*wide, sz=(ax*dy-ay*dx)/far*wide, m=mesh.instanceMatrix.array, o=16*i, [nx,ny,nz]=air.light, c=Math.cos(laid), s=Math.sin(laid);
    m[o]=c*sx+s*ax*long; m[o+1]=c*sy+s*ay*long; m[o+2]=c*sz+s*az*long; m[o+3]=0;
    m[o+4]=c*ax*long-s*sx; m[o+5]=c*ay*long-s*sy; m[o+6]=c*az*long-s*sz; m[o+7]=0;
    m[o+8]=nx; m[o+9]=ny; m[o+10]=nz; m[o+11]=0;
    m[o+12]=x; m[o+13]=y; m[o+14]=z; m[o+15]=1;
    const rgb=mesh.instanceColor.array, {foot,duck}=mesh.geometry.attributes;
    rgb[3*i]=foam.r*shade; rgb[3*i+1]=foam.g*shade; rgb[3*i+2]=foam.b*shade;
    foot.array[2*i]=air.column; foot.array[2*i+1]=0;
    duck.array.fill(0,4*i,4*i+4);
    mesh.count=i+1;
  }
  const throws={top:[1,1,.62],cutback:[1,.95,.72],bottom:[.85,.42,.68],pump:[.45,.40,.60],trim:[.3,.3,.5]};
  const beat=.05;
  function passed(turn,k) {
    if (turn.passed?.state!==seaState) turn.passed={state:seaState,places:new Map(),moments:new Map()};
    const {line,pops}=turn, {places,moments}=turn.passed;
    const place=k=>{
      let p=places.get(k);
      if (!p) {
        const t=Math.max(0,beat*k), q=afterRide(turn,t), yaw=q.yaw ?? headingAt(turn,t), s=Math.sin(yaw), c=Math.cos(yaw);
        p=waterAt(q.x,q.z,pops+t,{});
        waterAt(q.x-.75*s,q.z-.75*c,pops+t,fore);
        const l=Math.hypot(fore.x-p.x,fore.y-p.y,fore.z-p.z) || 1;
        Object.assign(p,{yaw,rest:[q.x-.8*s,q.z-.8*c],aft:[(fore.x-p.x)/l,clamp((fore.y-p.y)/l,-.65,.65),(fore.z-p.z)/l]});
        places.set(k,p);
      }
      return p;
    };
    let m=moments.get(k);
    if (m) return m;
    const p=place(k), a=place(k-1), b=place(k+1), t=beat*k, e=t-line.time, rate=(place(k+2).yaw-place(k-2).yaw)/(4*beat);
    const v=[b.x-a.x,b.y-a.y,b.z-a.z].map(d=>d/(2*beat)), speed=Math.hypot(...v), kind=moveAt(line,clamp(t,0,line.time-.01))?.kind, [hard,up,out]=throws[kind] ?? throws.trim;
    const push=smooth(speed*Math.abs(rate)/9.81,.12,1.9), high=kind==='bottom' ? 1 : mixed(.5,1,smooth(lineAt(line,clamp(t,0,line.time)).lift,.4,.85));
    m={...p,v,side:-Math.tanh(4*rate),much:hard*push*mixed(.68,1,smooth(line.height,.6,2))*smooth(turn.base.who.skill,.25,.45)*smooth(t,.6*line.pop,line.pop+.2)*(1-smooth(e,0,.4))*smooth(speed,1,3.5),
      up:up*high,out:out*(1.5-.5*high),rail:kind==='bottom' ? 1 : 0};
    moments.set(k,m);
    return m;
  }
  const lots=Float32Array.from({length:4096},(_,i)=>hashed(i+.5)), lot=n=>lots[n&4095];
  const uneven=(x,y)=>{
    const i=Math.floor(x), j=Math.floor(y), k=i+571*j, p=x-i, q=y-j, u=p*p*(3-2*p), v=q*q*(3-2*q), a=lot(k), b=lot(k+571);
    return (a+(lot(k+1)-a)*u)*(1-v)+(b+(lot(k+572)-b)*u)*v;
  };
  const each=[50,57.5,5.5], lasts=[.45,1.15,1.7], looses=[.05,.20,.42], trackFor=2.6, tween=(a,b,t)=>a+(b-a)*t;
  function spray(turn,t) {
    const {line}=turn;
    if (pixel>.14 || t<.3*line.pop || t>line.time+.5+trackFor || lies() && pixel>.05) return;
    inAir();
    const reach=tailOf(boardKinds[person.kind]), fewer=clamp(.016/pixel,.12,1), bigger=1/Math.sqrt(fewer), seed=turn.wave*.37+person.seed, [wx,wz]=air.blow;
    const fling=(n,kind,k,a,b)=>{
      const w=Math.min(1,(n+lot(n))/each[kind]-k), left=beat*(k+w), age=t-left;
      if (age<=0) return;
      const much=a.much+(b.much-a.much)*w, luck=(n*.7548777+seed)%1;
      const there=clamp(6*((.05+1.1*Math.sqrt(much))*fewer-luck),0,1)*smooth(much,.02,.12);
      if (there<=0) return;
      const life=lasts[kind]*(.35+.65*Math.sqrt(much))*(.6+.4*((n*.8191725+.1)%1));
      if (age>life) return;
      const from=(n*.61803399+.5*lot(3*n+1)+seed)%1, j1=(n*.5698403+.3)%1-.5, j2=(n*.6710436+.7)%1-.5, j3=(n*.5497005+.4)%1, loose=looses[kind];
      const broad=uneven(8*left+seed,1.7*from), fine=uneven(13*left,11*from+9+seed), u=age/life;
      const yaw=tween(a.yaw,b.yaw,w), s=Math.sin(yaw), c=Math.cos(yaw), rail=tween(a.rail,b.rail,w);
      const way=tween(a.side,b.side,w)*(1-2*rail), back=reach*mixed(.25+.72*from,-.1+1.05*from,rail), off=.22*(1-.45*from)*way;
      const fast=(1.1+5.7*much)*(.45+.55*from)*(.50+.55*broad+.42*fine)*(1+loose*j1)*(kind===2 ? .85 : 1);
      const up=fast*tween(a.up,b.up,w)*(1+loose*j2), out=fast*tween(a.out,b.out,w)*way*(1.15-.3*from-loose*j2), keep=.45;
      const vx=keep*tween(a.v[0],b.v[0],w)+out*c+loose*j2*fast*s, vy=Math.max(-.3,keep*tween(a.v[1],b.v[1],w))+up, vz=keep*tween(a.v[2],b.v[2],w)-out*s+loose*j2*fast*c;
      const slow=kind===0 ? 1.4 : kind===1 ? .45+1.1*j3*j3 : .28, gone=Math.exp(-age/slow), run=slow*(1-gone), fall=kind===2 ? 2.2 : 9.81;
      const x=tween(a.x,b.x,w)+tween(a.aft[0],b.aft[0],w)*back+off*c+wx*age+(vx-wx)*run-here.x, z=tween(a.z,b.z,w)+tween(a.aft[2],b.aft[2],w)*back-off*s+wz*age+(vz-wz)*run-here.z, y=tween(a.y,b.y,w)+tween(a.aft[1],b.aft[1],w)*back+.02+(vy+fall*slow)*run-fall*slow*age-here.y;
      const fx=wx+(vx-wx)*gone, fy=(vy+fall*slow)*gone-fall*slow, fz=wz+(vz-wz)*gone, fade=there*(1-u)*Math.min(1,2*(1-u));
      if (kind===0) fleck(x,y,z,fx,fy,fz,(.022+.11*age+.02*j3)*bigger,(.5+.6*fine)*fade*smooth(fine+.38-1.1*u,0,.3),mist,.6);
      else if (kind===1) fleck(x,y,z,fx,fy,fz,(.06+.26*age)*(.6+.8*j3)*bigger,1.3*fade*smooth(age,0,.05)*mixed(1,fine,.5),drops,.20,6.3*luck);
      else fleck(x,y,z,.5*fx,.5*fy,.5*fz,(.08+.38*much*Math.sqrt(u)+.1*j3)*bigger,.13*fade*smooth(age,0,.15),mist,.1);
    };
    for (let k=Math.floor(t/beat);k>=0 && t-beat*(k+1)<lasts[2];k--) {
      const a=passed(turn,k), b=passed(turn,k+1);
      if (Math.max(a.much,b.much)>.02) for (const kind of [0,1,2]) if (t-beat*(k+1)<lasts[kind]) for (let n=Math.ceil(k*each[kind]);n<(k+1)*each[kind];n++) fling(n,kind,k,a,b);
    }
    if (pixel<.05) for (let k=Math.floor(t/beat);k>0 && t-beat*k<trackFor;k--) {
      const {much,v,rest:[x,z]}=passed(turn,k), old=t-beat*k, white=Math.sqrt(much)*(1-old/trackFor)*smooth(old,0,.15);
      if (white<.04) continue;
      waterAt(x,z,sea.clock.value,fore);
      for (let j=0;j<6;j++) { const a=hashed(k+.17*j)-.5, b=hashed(k+.13*j+.5)-.5; fleck(fore.x-here.x+(.35+.3*old)*a,fore.y-here.y+.03,fore.z-here.z+(.35+.3*old)*b,v[0],0,v[2],.07+.05*(a+b),(j%2 ? 1.2 : .4)*white,j%2 ? drops : mist,.35,j%2*6.3*a); }
    }
  }
  function besides(x,z) {
    const s=Math.sin(angles.x), c=Math.cos(angles.x), side=goofy ? -x : x, wx=c*side+s*z, wz=c*z-s*side;
    waterAt(anchor.x+wx,anchor.z+wz,sea.clock.value,fore);
    return [wx,fore.y-here.y,wz,s,c];
  }
  function splash(after,turned,x,z,big=1) {
    if (after<=0 || after>=1.1 || pixel>.08) return;
    inAir();
    const [px,py,pz]=besides(x,z);
    for (let j=0;j<150;j++) {
      const u=(.5+.75487766*j)%1, v=(.25+.56984029*j)%1, finger=j%17, a=2.4*finger+turned+.22*(u-.5), tall=big*(.55+.45*((finger*.618)%1));
      const puff=j%10===0, fast=(1.0+3.1*v)*tall, age=after-.22*u, out=(.25+1.1*(1-v)+.35*u)*tall, y=age*(fast-4.905*age);
      if (age<=0 || y<-.05) continue;
      const fade=smooth(age,0,.04)*smooth(y,-.05,.10)*(1-smooth(after,.6,1.1)), r=.16+out*age;
      fleck(px+r*Math.sin(a),py+y,pz+r*Math.cos(a),out*Math.sin(a),fast-9.81*age,out*Math.cos(a),puff ? .07+.20*age : .004+.009*u*u*u,(puff ? .22 : .8)*fade);
    }
  }
  function dabble({shoulders,feet},phase,hard) {
    if (pixel>.02 || hard<.2) return;
    inAir();
    const jump=(place,age,j,most)=>{
      const v=(.5+.75487766*j)%1, w=(.2+.56984029*j)%1, a=2.4*j, fast=(.4+.9*v)*most, y=age*(fast-4.905*age), out=.10+.45*w, s=place[3], c=place[4];
      if (age<=0 || y<=0) return;
      const sx=out*Math.sin(a)-.9*s, sz=out*Math.cos(a)-.9*c;
      fleck(place[0]+sx*age,place[1]+y,place[2]+sz*age,sx,fast-9.81*age,sz,.003+.005*w*w*w,.75*smooth(y,0,.05));
    };
    for (const i of [0,1]) {
      const beat=phase+.5*i, n=Math.floor(beat), age=(beat-n)/(.65+.33*hard);
      if (age<.6) { const at=besides(shoulders[i].x+.18*(2*i-1),shoulders[i].z+.42); for (let j=0;j<22;j++) jump(at,age-.007*j,j+5*n,.7+.9*hard); }
      if (lies()) { const at=besides(feet[i].x,feet[i].z); for (let j=0;j<18;j++) { const k=1.7*sea.clock.value+j/18+.5*i, n=Math.floor(k); jump(at,(k-n)/1.7,j+7*n,1.2+.8*hard); } }
    }
  }
  // A learner in the white water: waits beside the board, mounts as the bore comes, rides it and wades back.
  function lesson(base,i,clock) {
    const {x,z,run}=base, {skill,seed}=person, kind=boardKinds[person.kind], omega=sea.omega.value, k=sea.k.value, period=tau/omega, pace=omega/(k*direction.y), ahead=1.25, creep=1.5;
    const d0=-z, met=d0-creep+ahead, first=2-(offset(x,met)+k*(direction.x*x+direction.y*(met-29)))/omega, ready=mountTime+2.2;
    const every=Math.max(2,Math.ceil(lessonTime(run,pace)/period)), phase=Math.floor(every*hashed(3.3*i+.2));
    const wave=phase+every*Math.floor(((clock+ready-first)/period-phase)/every), t=clock-first-wave*period, hit=first+wave*period;
    const key=`${seaState} ${wave}`;
    if (base.lesson?.key!==key) {
      const {height,white}=crestAt(x,hit+.5,wave), push=height*white;
      base.lesson={key,...lessonOf(i,wave,{run:run-creep,pace,skill}),goes:push>.3 && push<1.15};
    }
    const {goes,up,pop,end,time,off,side,crouch}=base.lesson, e=t-time;
    const waveZ=s=>ahead-crestLine(x,hit+s,wave), glide=pace*.55;
    const free=s=>{
      const crept=z+creep*softly(s,-mountTime+.3,.1);
      if (s<=time) return mixed(crept,waveZ(s),softly(s,-.3,.5));
      return waveZ(time)+glide*(1-Math.exp(-(s-time)/.55));
    };
    const last=goes ? waveZ(time)+glide : z, backTime=strideTime(Math.max(.1,last-z),wadePace,1), turnedAt=time+off+2.6, there=turnedAt+backTime;
    let along=z, yaw=0, step=0, stride=0, watch=1;
    if (goes) {
      const gone=metresAfter(t-turnedAt,Math.max(.1,last-z),wadePace,1);
      along=t<turnedAt ? free(t) : last-gone;
      yaw=Math.PI*side*(softly(t,time+off,turnedAt)+softly(t,there,there+3));
      step=gone/.62;
      stride=softly(t,turnedAt,turnedAt+.8)*(1-softly(t,there-.8,there));
      watch=1-softly(t,-ready+.6,-mountTime)*(1-softly(t,there+1.4,there+3.2));
    }
    const heading=.5*-Math.atan2(direction.x,direction.y)*(goes ? softly(t,-1,.3)*(1-softly(e,0,1)) : 0);
    anchor.set(x+.35*Math.sin(seed)*softly(t,0,3)*(1-softly(t,turnedAt,there)),0,along);
    figure(anchor.x,anchor.z,24);
    if (unseen(anchor.x,anchor.z)) return;
    const depth=clamp(-ground(anchor.x,riderZ(sea,anchor.x,anchor.z)),.2,1.1), wobbling=softly(t,up,up+.5)*(1-softly(e,0,.6));
    angles.set(yaw+heading+.05*wobbling*Math.sin(2.1*t+seed),wobbling*.10*Math.sin(3.3*t+seed));
    const passing=boardPhase(anchor.x,anchor.z), near=Math.cos(passing)>0 ? Math.exp(-((Math.sin(passing)/.45)**2)) : 0;
    const wade=(more={})=>offsetPose(wadePose({depth,side:-side,step,stride,turned:-side*watch*Math.abs(Math.cos(yaw/2)),clock,seed,hop,...more}),vec(side*.47,-depth-.02,-.12));
    const hop=.8*near, foot=person.goofy ? flipped : p=>p;
    let p, on=0;
    if (!goes || t<-mountTime || t>=time+off) p=wade();
    else {
      const paddle=paddlePose({phase:strokes(clock),effort:softly(t,-.9,-.5)*(1-softly(t,-.05,.3)),skill,seed});
      const lying=diving(paddle,{grip:softly(t,0,.45),press:.42*softly(t,.1,.7),kick:0,duck:0,knee:0},kind);
      lying.collar=plus(lying.collar,vec(.02*Math.sin(3.1*t+seed),.03*Math.sin(6.7*t+seed),0),softly(t,.2,.8));
      const half=pose(vec(side*.33,.06,-.34),plus(vec(side*.33,.06,-.34),unit3(vec(-side*.42,.26,.80)),body.spine),{arch:-.01,chest:.12*side,pelvis:.25*side,gaze:[0,0],
        hands:[vec(-.24,.07,.42),vec(.24,.07,.42)],elbows:pair(.7,.2,-.6),palms:[[1,0],[1,0]],feet:[vec(side*.42-.10,-.62,-.72),vec(side*.42+.10,-.52,-.82)],knees:pair(.1,-.3,1),toes:[[0,1.6],[0,1.8]]});
      const mounted=(a,u)=>{
        if (u<.5) { const v=softly(u,0,.5); return between2(a,half,v,{hands:[softly(u,0,.36),softly(u,0,.42)],feet:[softly(u,.1,.5),softly(u,.2,.5)],gaze:v}); }
        const v=softly(u,.5,1), q=between2(half,lying,v,{hands:[v,v],feet:[softly(u,.5,.92),softly(u,.56,1)],gaze:v});
        q.feet=q.feet.map((f,j)=>plus(f,vec(side*.10,.10,-.28),Math.sin(Math.PI*(j ? softly(u,.56,1) : softly(u,.5,.92)))));
        return q;
      };
      const riding=s=>foot(popUp(foot(lying),ridePose({...kind,crouch:crouch+.10*Math.sin(1.7*s+seed),toe:.25*Math.sin(2.3*s+seed),look:.15*Math.sin(s),skill,seed,clock,wobble:1.5}),mixed(-.3,1.05,(s-up)/pop),{skill,...kind}));
      if (t<=time) {
        const u=clamp((t+mountTime)/(mountTime-.7),0,1);
        on=softly(u,0,.8);
        if (u<1) p=mounted(wade({turned:0}),u);
        else p=end==='prone' ? lying : riding(t);
      } else if (end==='prone') {
        const u=1-clamp((e-.4)/(off-.5),0,1);
        on=softly(u,0,.8);
        p=mounted(wade({turned:0}),u);
      } else if (end==='step') {
        const u=softly(e,.1,.85);
        on=1-u;
        p=between2(riding(time),wade({hop:mixed(.5,hop,softly(e,.6,off)),turned:0}),u,{hands:[u,u],feet:[softly(e,.05,.7),softly(e,.2,.85)],gaze:u});
        p.hip=plus(p.hip,vec(0,.16,0),Math.sin(Math.PI*u)); p.collar=plus(p.collar,vec(0,.12,0),Math.sin(Math.PI*u));
      } else {
        const fall=softly(e,0,.42), rise=softly(e,1.2,2.5), fetch=softly(e,2.5,off), back=1.8;
        on=1-fall;
        const sits=offsetPose(seatPose(e,seed),vec(side*.25*fall,mixed(.55,Math.max(.10-depth,-.34-.50*softly(e,.25,.55)*(1-softly(e,.95,1.5))),fall),-.35-back*fall));
        const stands=wade({step:1.5*fetch,stride:.8*softly(e,2.5,3)*(1-softly(e,off-.5,off)),turned:0});
        p=between2(between2(riding(time),sits,fall),offsetPose(stands,vec(0,0,-back*(1-fetch)-.25*(1-fetch))),rise);
      }
    }
    dive.set(0,0);
    anchor.y=-.03*on;
    grounded=.25*(1-on);
    const held=(goes && t>time ? softly(t,time+off-.4,time+off+.6) : 1-on)*Math.max(0,.72-depth);
    bone.rotation.set(-.35*held,0,0);
    drawBoard(point(0,.031+.9*held,0),bone.quaternion.clone());
    grounded=.55*(1-on);
    drawBody(p,{wear:place=>place==='chest' ? rented[base.school] : suit});
    if (goes && end==='fall') splash(e-.38,wave,side*.3,-1.5);
    grounded=0;
  }
  function paddling(turn,clock) {
    const {out,home,pops,run,slant,line,swift,ready}=turn, ease=(v,a,b)=>softly(v,a,b);
    if (!line && clock<turn.back) {
      const {go,stop,end,way}=turn, turnBy=go-1.5;
      if (clock<turnBy) {
        const u=clock-turn.from, p=out.at(metresAfter(u,out.length,swift,1.6));
        return {...p,water:true,effort:1,drive:ease(u,.6,2.2),sit:1-ease(u,0,2.2),free:ease(u,2.2,3.2)*(1-ease(clock,turnBy-1.8,turnBy-.6))};
      }
      const last=out.at(out.length).yaw, aim=way*.35, u=ease(clock,turnBy,go+.5), w=ease(clock,go,stop+.9);
      return {x:mixed(ready.x,end.x,w),z:mixed(ready.z,end.z,w),yaw:last+turnTo(last,aim)*u,
        water:true,sprinting:clock-go-sprintTime,sprint:ease(clock,go,go+.8)*(1-ease(clock,stop-.1,stop+.4)),effort:1-ease(clock,stop+.6,stop+2.3)*(1-ease(clock,turn.back-1.6,turn.back-.1)),drive:1-ease(clock,stop-.2,stop+.3),sit:0,free:0,look:-way*1.3*(ease(clock,turnBy,go)*(1-ease(clock,go+.5,go+1))+ease(clock,stop-.2,stop+.3)*(1-ease(clock,stop+2.2,stop+3)))};
    }
    const aim=line ? Math.atan2(line.way*slant,1) : 0;
    if (line && clock<pops) {
      const t=clock-pops, turnBy=pops-sprintTime-1.5;
      if (clock<turnBy) {
        const u=clock-turn.from, s=metresAfter(u,out.length,swift,1.6), p=out.at(s);
        return {...p,water:true,effort:Math.min(ease(u,.6,2.2),1),sit:1-ease(u,0,2.2),free:ease(u,2.2,3.2)*(1-ease(clock,turnBy-1.8,turnBy-.6))};
      }
      const s=run-(sprintPace*eased(-sprintTime,-sprintTime+1.2,t)+(sea.omega.value/sea.k.value-sprintPace)*eased(-.75,.05,t)), last=out.at(out.length).yaw, u=ease(clock,turnBy,pops-sprintTime+.5);
      return {x:turn.x0-line.way*slant*s,z:-turn.d0-s,yaw:last+turnTo(last,aim)*u,water:true,effort:1,sit:0,free:0,sprinting:t,sprint:ease(t,-sprintTime,-sprintTime+1),
        look:(1-ease(t,-1.6,-.6))*ease(t,-sprintTime-1,-sprintTime)*-line.way*.9};
    }
    const {loss}=turn, u=(loss ? delayed(loss,clock) : clock)-turn.back, s=metresAfter(u,home.length,swim,2.2), p=home.at(s), left=strideTime(home.length,swim,2.2)-u;
    const way={...p,yaw:paddleHeading(turn.homeYaw,home.at(0).yaw,p.yaw,ease(u,0,3.4)),water:true,effort:1,drive:ease(u,.2,1.4),sit:1-ease(left,.2,3.2),free:ease(u,2.4,3.6)*ease(left,3.4,4.6)};
    return loss ? swept(loss,way,clock) : way;
  }
  function landPose(m,held) {
    const {stand,stride=0,step=0,dress=1,carry=1,kneel=0,stoop=0}=m;
    const during=(a,b,c,d)=>m.changing ? smooth(dress,a,b)*(1-smooth(dress,c,d)) : 0;
    const strip=during(.01,.05,.10,.15), legs=during(.16,.23,.52,.58), sleeves=during(.58,.62,.79,.83), zip=during(.84,.88,.96,1);
    const hem=smooth(dress,.24,.54), stooped=Math.max(.5*stoop,legs*(1.2-.75*hem),.75*kneel,.12*sleeves);
    const swing=stride*Math.sin(2*Math.PI*step), clock=sea.clock.value, idle=(1-stride)*.02*Math.sin(.6*clock+person.seed);
    const hip=vec(.018*stride*Math.cos(2*Math.PI*step)+idle,.885-.03*swing*swing-.12*stooped-.36*kneel,-.20*stooped);
    const collar=plus(hip,unit3(vec(-.4*idle,Math.cos(1.2*stooped),.07+.03*stride+Math.sin(1.2*stooped))),body.spine);
    const p=pose(hip,collar,{arch:-.010-.05*stooped,pelvis:.13*swing,chest:-.10*swing,gaze:[m.look ?? .35*(1-stride)*(1-stooped)*Math.sin(.4*clock+person.seed),.05+.75*stooped]});
    p.hands=[];p.elbows=[];p.palms=[[0,0],[0,0]];p.feet=[];p.knees=[];p.toes=[];
    for (const j of [0,1]) {
      const side=2*j-1, phase=T.MathUtils.euclideanModulo(step+(side>0 ? .75 : .25),1), advance=smooth(phase,.5,1);
      const foot=vec(.095*side,.045+.095*stride*Math.sin(Math.PI*advance)+.05*kneel*(side<0),1.30*stride*(.25-phase+advance)+kneel*(side>0 ? .24 : -.30));
      foot.y+=.24*legs*(side<0 ? smooth(dress,.23,.26)*(1-smooth(dress,.30,.34)) : smooth(dress,.33,.36)*(1-smooth(dress,.40,.44)));
      if (stand===1) {
        const c=Math.cos(angles.x), s=Math.sin(angles.x), {x}=anchor, z=anchor.z-bendAt(sea.bay.value,sea.halfWidth.value,x);
        foot.y+=clamp(ground(x+c*foot.x+s*foot.z,z-s*foot.x+c*foot.z)-(m.floor ?? 0),-.3,.3) || 0;
      }
      p.feet.push(foot);
      p.knees.push(vec(.12*side,.1,1));
      p.toes.push([.10*side,.32*stride*Math.sin(tau*advance)]);
      let hand=vec(.235*side,.80,.06-.21*swing*side);
      if (side>0) hand=mix3(hand,lies() ? vec(.39,.88,.03) : vec(.33,.84,.03),smooth(carry,.7,1));
      if (carry>0 && carry<1) hand=mix3(hand,plus(held,vec(.1*side,-.04,.22*side)),smooth(carry,0,.2)*(1-smooth(carry,.8,1)));
      hand=mix3(hand,vec(.13*side,1.66,.08),strip);
      hand=mix3(hand,vec((.17-.05*hem)*side,.16+.76*hem,.24-.12*hem),legs);
      hand=mix3(hand,vec(side*lerp(side>0 ? .40 : -.24,side>0 ? -.24 : .40,smooth(dress,.66,.74)),1.10,.34),sleeves);
      if (side>0) hand=mix3(hand,vec(.05,lerp(1.08,1.50,smooth(dress,.88,.95)),-.19),zip);
      p.hands.push(mix3(hand,vec(.10+.05*side,.20,.27),kneel));
      p.elbows.push(mix3(lies() && side>0 ? vec(1,.1,-.5) : vec(.30*side,-.3,-1),vec(.9*side,.1,-.3),Math.max(strip,sleeves,zip)));
    }
    return p;
  }
  // Lift the board broadside, turn once about the chest and linger facing the beach.
  function showBoard(p,at,t,lift) {
    const yaw=angles.x, first=smooth(t,-.74,-.18), last=smooth(t,.18,.74);
    angles.x+=first*(tau-yaw)+last*yaw;
    anchor.x+=.415*size*(Math.sin(angles.x)-Math.sin(yaw));
    anchor.z+=.415*size*(Math.cos(angles.x)-Math.cos(yaw));
    bone.rotation.set(-Math.PI/2*lift,Math.PI/2*smooth(lift,0,.72),0,'XYZ');
    at.set(0,.02+1.04*lift,-.31*smooth(lift,.55,1));
    p.collar.y+=.10*lift;
    p.hip.y+=.10*lift;
    p.gaze[0]*=1-lift;
    p.gaze[1]=lerp(p.gaze[1],-.18,lift);
    p.chest*=1-lift;
    for (const [i,s] of [-1,1].entries()) {
      const hand=point(.245,.005,.275*s).applyQuaternion(bone.quaternion).add(at).divideScalar(size);
      p.hands[i]=mix3(p.hands[i],hand,smooth(lift,.1,.76));
      p.elbows[i]=mix3(p.elbows[i],vec(s,-.4,-.25),lift);
      p.palms[i]=[1-lift,.8*lift];
    }
  }
  function surfer(route,base,i) {
    const clock=sea.clock.value;
    person=base.who;
    size=person.size;
    skin=skins[lies() ? 0 : person.tone];
    goofy=false;
    calm=0;
    if (base.pupil) return lesson(base,i,clock);
    const trip=base.trip && roundAt(base,clock), kind=boardKinds[person.kind];
    if (trip && !trip.person) {
      if (!trip.car) return;
      const {x,z,yaw}=trip.car, floor=ground(x,z);
      grounded=1;
      dive.set(0,0);
      angles.set(yaw,0);
      anchor.set(x,floor,z+bendAt(sea.bay.value,sea.halfWidth.value,x));
      drawBoard(racked(trip.car,base.trip.hand,x,z,yaw,floor),rack);
      grounded=0;
      return;
    }
    const turn=(!trip || trip.person.sit===1) && route.limit>0 ? turnAt(base.route ?? route,base,clock) : null;
    if (turn) {
      const t=clock-turn.pops;
      if (turn.line && t>-2.5 && t<turn.line.time) (base.route ?? route).riders.push({x:0,z:0,t,ride:turn.line.time,wipe:turn.line.end==='fall' && turn.line.time<3,height:turn.line.height,right:turn.line.way>0,wave:turn.wave,...(t>0 ? onWave(turn,t) : {x:turn.x0,z:-turn.d0})});
      if (t>=0 && clock<turn.back) { now.kind=t>turn.line.time ? 'after a ride' : 'rides'; now.t=t; now.wave=turn.wave; now.end=turn.line.end; now.left=turn.line.time-t; now.way=turn.line.way; now.line=turn.line; now.pops=turn.pops; now.sea=riderZ(sea,onWave(turn,Math.min(t,turn.line.time)).x,onWave(turn,Math.min(t,turn.line.time)).z); now.x=onWave(turn,Math.min(t,turn.line.time)).x; now.yaw=headingAt(turn,Math.min(t,turn.line.time)); now.tall=person.kind==='body' ? .4 : 1.15*size; return drawTurn(turn,clock); }
    }
    const m=turn ? visitMotion(base,i,clock,{person:paddling(turn,clock)},turn,c=>paddling(turn,c)) : trip && trip.person.sit!==1 ? visitMotion(base,i,clock,trip,base.trip,c=>roundAt(base,c).person) : waitingMotion(base,i,clock);
    let lift=0;
    if (!turn && Math.abs(m.spin)<1) {
      const half=Math.min(3.6,.49*tau/sea.omega.value), middle=clock-m.spin*half;
      const turns=route.limit>0 && planAt(base.route ?? route,clock).turns.get(base);
      if (stays(base,middle-half,middle+half) && !turns?.some(t=>t.from-sooner<middle+half && t.to>middle-half)) {
        lift=1-smooth(Math.abs(m.spin),.64,1);
        m.stance*=1-lift;
        m.distance*=1-lift;
      }
    }
    const {yaw,travelYaw,distance,track,height,breaking,diveTime,stand=0,floor=0,carry=1,dress=1,rise=0,dip=1}=m;
    anchor.set((m.x??base.x)-distance*Math.sin(travelYaw),0,(m.z??base.z)-distance*Math.cos(travelYaw));
    correctDrift(track,height,breaking);
    figure(anchor.x,anchor.z,m.sprint ? 48 : 20,!!stand);
    now.x=anchor.x; now.z=anchor.z; now.sea=riderZ(sea,anchor.x,anchor.z); now.dt=diveTime; now.sprint=m.sprint ?? 0; now.yaw=yaw; now.lost=!!m.lost; now.stance=m.stance;
    now.kind=stand ? 'walks' : turn ? 'paddles for a ride' : 'waits';
    if (!stand && !turn && unseen(anchor.x,anchor.z)) return;
    angles.set(yaw,0);
    const heavy=kind.hull==='round', flat=lies(), held=divePose(flat ? 1.25*diveTime : diveTime,m,heavy ? 1 : person.skill,flat ? .55 : kind.long);
    const [press,kick,duck]=['press','kick','duck'].map(k=>heavy ? 0 : dip*held[k]), grip=Math.max(dip*(heavy ? smooth(diveTime,-2.6,-2.15)*(1-smooth(diveTime,1.7,2.3)) : held.grip),rise), over=heavy ? dip*smooth(diveTime,-2.1,-1.0)*(1-smooth(diveTime,.45,1.6)) : 0;
    dive.multiplyScalar(heavy ? 0 : dip);
    const sit=1-smooth(m.stance,0,.5), perch=sit*(1-grip)*(1-rise);
    if (!stand) scull(yaw,sit*(1-lift));
    calm=1-(m.sprint ?? 0)*smooth(m.sprinting ?? 0,-1.5,-.3);
    let p=(flat ? kneeDive : diving)(wetPose(m,clock),{grip,press:Math.max(press,.6*rise),kick,duck,knee:heavy ? 0 : dip*held.grip},kind);
    anchor.y=-(flat ? draught() : (.055+.012*sit+.20*perch)*kind.low)*(1-duck)-.10*over;
    if (flat) dive.y+=(sternDown+.08*perch)*(1-grip)*(1-stand)*(1-lift);
    angles.y=.07*m.stance*(1-grip)*Math.sin(2*Math.PI*(strokes(clock)+(m.sprinting ? sprinted(m.sprinting) : 0))+.5)+Math.PI*over;
    const {lost}=m, since=lost ? clock-lost.time : 0;
    if (lost && since>lost.from && since<lost.end) {
      angles.y*=1-smooth(since,lost.from,lost.from+.5)*(1-smooth(since,...lost.climb));
      return drawApart(lost,since,clock,p,p,.02);
    }
    grounded=stand;
    let at=point(0,.02,0);
    if (stand) {
      anchor.y=lerp(anchor.y,floor,stand);
      angles.y*=1-stand;
      const tucked=flat ? 1 : 0;
      at=point((.30-.055*tucked)*smooth(stand,0,.7),.02+(1.01-.03*tucked)*stand-.3*(m.kneel ?? 0),.06*stand);
      bone.rotation.set(0,0,smooth(stand,.38,1)*(Math.PI/2+.2*tucked));
    }
    if (carry<1) {
      const up=racked(m.car,base.trip.hand,anchor.x,anchor.z-bendAt(sea.bay.value,sea.halfWidth.value,anchor.x),yaw,floor);
      carried.copy(bone.quaternion);
      at.lerp(up,1-carry);
      at.y+=.55*Math.sin(Math.PI*carry);
      bone.quaternion.copy(rack).slerp(carried,smooth(carry,.35,1));
    }
    const nose=flat ? 0 : .27*perch*(1-stand);
    if (nose>0) {
      bone.rotation.x-=nose;
      at.y+=.2*Math.sin(nose);
      at.z-=.2*(1-Math.cos(nose));
    }
    now.lift=lift; now.spin=m.spin;
    if (lift) showBoard(p,at,m.spin,lift);
    drawBoard(at,bone.quaternion.clone());
    if (stand) p=between2(p,landPose(m,at),stand);
    const shirt=shirts[i%shirts.length], jeans=trousers[i%trousers.length], worn=(...list)=>{ for (const [until,colour] of list) if (dress<until) return colour; return suit; };
    const joints=drawBody(p,{bareFeet:dress<.15 ? leather : skin,wear:dress>=1 ? inSuit : (place,side)=>
      place==='chest' ? worn([.08,shirt],[.70,skin],[2,panels[person.suit]]) : place==='neck' ? worn([.08,shirt],[.78,skin]) : place==='sleeve' ? worn([.08,shirt],[side>0 ? .66 : .76,skin]) :
      place==='thigh' ? worn([.16,jeans],[.46,shirts[(i+3)%shirts.length]]) : worn([.16,jeans],[side<0 ? .28 : .38,skin])});
    if (!stand) dabble(joints,strokes(clock)+(m.sprinting ? sprinted(m.sprinting) : 0),(m.drive ?? 1)*smooth(m.stance,.4,.9)*(1-grip)*(.55+.45*(m.sprint ?? 0)));
    grounded=0;
  }
  let wakesOf=[], ground=()=>0, eyes=null;
  // Poses everybody for the current clock and refills the instances. Also fills route.people and route.riders.
  // `planned`: with the rides as planned, to look through many waves at once. They may still change or drop out.
  function paddle(route,planned=false) {
    asPlanned=planned;
    noteSea();
    ground=route.level ?? ground;
    route.riders=[];
    for (const peak of route.others) { peak.riders=[]; for (const base of peak.bases) base.route=peak; }
    route.people=people=[];
    nearest=Math.min(1,reaches.sort((a,b)=>a-b)[closeUp-1]*1.0001 || 1);
    reaches=[];
    wakesOf=[];
    sea.hasWaiting.value=false;
    footed=0;
    for (const place of probes) footingOf(...place);
    for (const mesh of model.children) mesh.count=0;
    labels=[];
    for (const [i,base] of route.bases.entries()) { now={i,kind:'other'}; labels.push(now); surfer(route,base,i); }
    asPlanned=false;
    // The next wave, a little in every picture, so that no picture has to wait for it.
    if (route.limit>0) for (const peak of [route,...route.others]) planAt(peak,sea.clock.value+tau/sea.omega.value,.3);
    const far=([x,z])=>Math.hypot(camera.position.x-x,camera.position.z-riderZ(sea,x,z));
    wakesOf.sort((a,b)=>far(a)-far(b));
    sea.wakes.value.forEach((w,i)=>wakesOf[i] ? w.set(...wakesOf[i]) : w.set(0,0,0,0));
    if(sea.hasWaiting.value){
      for(let i=0;i<current.length;i++) if(current[i]!==previous[i]){
        saved.set(cells);
        sea.waiting.value.needsUpdate=true;
        break;
      }
    }
    for (const mesh of model.children) {
      mesh.visible=mesh.count>0;
      if (!mesh.visible) continue;
      for (const name of posed) if (mesh.geometry.attributes[name]) mesh.geometry.attributes[name].needsUpdate=true;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
    }
  }
  return {labelled:()=>labels,footingView,paddle,planned,stand,simplified,shoulderOf,crestAt,ridesOf,aboard,probe,felt:()=>felt,through(who) { eyes=who; },throwAt,parts:[[footingPoints,footingView]]};
}

// WMO weather codes with a closed sky: overcast (3), fog and all kinds of rain (45 and up).
function diffuseSky(code) {
  return code===3 || code>=45;
}
// The light of the hour: sceneTint[0..12] of the shaders, in display colours. Altitude in degrees.
// 0 level, 1-4 sky from horizon up, 5 sun, 6 sky light, 7-9 sun place and cover, 10 disc, 11-12 balance.
function hourLight(T,altitude,morning,clear,blue=0) {
  const {smoothstep,lerp}=T.MathUtils;
  const hazy=[[1,1,1],[.508,.543,.578],[.589,.608,.615],[.543,.579,.612],[.507,.575,.638],[1,1,1],[1,1,1]];
  const sunny=[[1,1,1],[.547,.622,.687],[.632,.695,.736],[.653,.708,.782],[.439,.531,.649],[1,1,1],[1,1,1]];
  const day=hazy.map((c,i)=>c.map((x,k)=>lerp(x,sunny[i][k],blue)));
  const low=morning
    ? [[1,1,1],[.78,.76,.84],[.90,.84,.76],[.63,.70,.84],[.513,.572,.664],[1.18,.90,.70],[.88,.92,1.02]]
    : [[1,1,1],[.68,.57,.69],[.86,.76,.66],[.57,.45,.62],[.400,.447,.548],[1.24,.83,.56],[.80,.76,.91]];
  const w=(1-smoothstep(altitude,6,20))*clear;
  const lit=(1-smoothstep(altitude,4,16))*clear;
  const dusk=morning ? [,[.809,.763,.723],,[.685,.690,.798]] : [,[.639,.595,.557],,[.476,.482,.583]];
  const warm=(1-smoothstep(altitude,2,12))*clear, pink=(1-smoothstep(altitude,-4,1))*clear;
  const twilight=(x,i,k)=>lerp(lerp(x,dusk[i][k],warm),low[i][k],pink);
  const daylight=smoothstep(altitude,-14,2);
  const all=day.map((c,i)=>new T.Vector3(...c.map((x,k)=>i===1 || i===3 ? twilight(x,i,k) : lerp(x,low[i][k],i>=5 ? lit : w))));
  const glow=[0,1,2].map(k=>lerp(day[5][k],low[5][k],k ? w : lit)), Y=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
  const shown=new T.Vector3(...glow).multiplyScalar(Y(all[5].toArray())/Y(glow));
  all[5].set(...sunBeam(altitude).map(x=>lerp(1,x,clear)));
  all[0].set(.22+.78*daylight,.29+.71*daylight,.43+.57*daylight);
  if (clear<1) for (const c of [all[1],all[2]]) c.lerp(new T.Vector3(.835,.85,.865),.75*(1-w));
  const land=landBalance(T,altitude,clear);
  const facingSun=Math.cos(Math.max(0,altitude)*Math.PI/180)*Y(all[5].toArray().map(x=>x*x));
  const held=Math.min(1,Math.cos(25*Math.PI/180)/Math.max(facingSun,1e-3));
  all.push(new T.Vector3(0,lit,-1),new T.Vector3(),new T.Vector3(w,land.sky,land.turned),shown,land.balance,
    new T.Vector3(land.balance.x,land.balance.y*held,land.balance.z*held));
  return all;
}
// How open shade and sun share the light on land, for daylit() in the shaders, which adds squares.
function landBalance(T,altitude,clear) {
  const SHADE=.62, SUN=4, BOUNCE=1, LEVEL=.593, TURNED=.6;
  const sunny=T.MathUtils.smoothstep(altitude,0,5)*(clear<1 ? .12 : 1), sky=1+(SHADE*SHADE-1)*sunny*sunShare(altitude);
  return {balance:new T.Vector3(sky,1+(SUN-1)*sunny,BOUNCE*SUN*sunny*Math.max(0,Math.sin(altitude*Math.PI/180))),sky:BOUNCE*LEVEL*sky*sunny,turned:TURNED};
}
// Sun colour after its way through the air (612, 549, 464 nm) with camera exposure, 1 at 25 degrees.
function sunBeam(altitude) {
  const depth=[.219,.255,.354], rad=Math.PI/180;
  const ground=a=>{ const t=Math.exp(-depth[1]*airMass(a)); return Math.sin(a*rad)*(t+.6*(1-t)); };
  const a=Math.min(25,Math.max(.5,altitude)), open=ground(25)/ground(a);
  return depth.map(t=>Math.sqrt(Math.exp(-t*(airMass(a)-airMass(25)))*open));
}
function airMass(a) { return 1/(Math.sin(a*Math.PI/180)+.50572*(a+6.07995)**-1.6364); }
function sunShare(altitude) {
  const part=a=>{ const t=Math.exp(-.255*airMass(a)); return t/(t+.6*(1-t)); };
  return part(Math.min(25,Math.max(.5,altitude)))/part(25);
}
function directLight(T,altitude,diffuse) {
  return T.MathUtils.smoothstep(altitude,0,5)*(diffuse ? .12 : 1);
}

// Stitch vertical strips to the actual regional mesh edges. Only the
// dense central part of the map can resolve individual stands of trees.
function ridgeStrips(T,map,reach) {
  const {widthSegments:nx,heightSegments:nz}=map.parameters, ground=map.attributes.position;
  const positions=[],indices=[],stride=2*(2*reach+1);
  for(let j=-reach;j<=reach;j++) for(let i=-reach;i<=reach;i++) {
    const k=(j+nz/2)*(nx+1)+i+nx/2, a=positions.length/3;
    for(const h of [0,1]) positions.push(ground.getX(k),h,ground.getZ(k));
    if(i<reach) indices.push(a,a+2,a+3,a,a+3,a+1);
    if(j<reach) indices.push(a,a+stride,a+stride+1,a,a+stride+1,a+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(indices);
  return g;
}

// The regional map with its sea stacks. Meshes in km, views and markers in metres, x east, z south.
function coastView(T, scene, camera, redraw, grain, sceneTint, load, pour) {
  const point = new T.Vector3();
  // Km per degree. The origin is 37.15 N, 8.76 W. The base map (D.base, spot.x, spot.y) has 14 units per km.
  const kx = 111.32*Math.cos(37.1*Math.PI/180), ky = 110.96;
  const width = .84*kx, height = .67*ky;
  const map = new T.PlaneGeometry(width,height,256,256);
  map.rotateX(-Math.PI/2);
  const land = new Path2D(D.base.land);
  function coastRaster(w,h,source) {
    const buffer = document.createElement('canvas');
    buffer.width=w;
    buffer.height=h;
    // Heights are read back at once. From the graphics card that waits for all the programs in the making.
    const ctx=buffer.getContext('2d',{willReadFrequently:!!source});
    ctx.fillStyle=source ? '#000' : '#063548';
    ctx.fillRect(0,0,w,h);
    ctx.scale(w/(14*width),h/(14*height));
    ctx.translate(-.173*kx*14,.248*ky*14);
    ctx.clip(land,'evenodd');
    ctx.resetTransform();
    if (source) ctx.drawImage(source,0,0,w,h);
    else {
      ctx.fillStyle='#566649';
      ctx.fillRect(0,0,w,h);
    }
    return ctx;
  }
  const imagery = {value:new T.CanvasTexture(coastRaster(1024,1024).canvas)};
  let sought=false;
  function seek(seen) {
    if (sought) return;
    sought=true;
    load('algarve.jpg',texture=>{
      const use=()=>redraw(()=>{
        imagery.value.dispose();
        imagery.value=texture;
      },texture);
      if (seen) pour(texture,()=>false,use); else use();
    });
  }
  let elevations;
  const heights = new T.Texture(), ground = new Image();
  const relief={};
  awaiting.add(relief);
  ground.onload=()=>{
    awaiting.delete(relief);
    const ctx=coastRaster(ground.width,ground.height,ground);
    redraw(()=>{
      heights.image=ctx.canvas;
      heights.needsUpdate=true;
      elevations=ctx.getImageData(0,0,ground.width,ground.height);
    });
  };
  ground.onerror=()=>awaiting.delete(relief);
  ground.src='terrain.png';
  complete(meshInCells(T,map,12,12));
  const region = new T.Group(), centre = new T.Vector2();
  // Survey window. R, G: decimetres + 2048 in 16 bits, B: weight, A: a detailed rock mesh stands here.
  const tileSize=257, step=survey.cell_m, channels=4;
  const tile=smoothMap(T,new Uint8Array(tileSize*tileSize*channels),tileSize,tileSize);
  const middle=new T.Vector2(), tileMid=new T.Vector2(1e6,1e6), morph={value:0};
  // Twin of the warp in the vertex shader below and in bracket(). Culling fails if they differ.
  map.shifted=({min,max})=>{
    const moved=(v,half,mid)=>{ const a=v/half; return v+(mid+a*(2.8+Math.max(0,half-Math.sign(a)*mid-2.8)*a*a)-v)*morph.value; };
    min.set(moved(min.x,width/2,middle.x)-.01,-.1,moved(min.z,height/2,middle.y)-.01);
    max.set(moved(max.x,width/2,middle.x)+.01,3.2,moved(max.z,height/2,middle.y)+.01);
  };
  const origin=new T.Vector2(((-9.002-8.162)/2+8.76)*kx,(37.15-(36.94+37.61)/2)*ky);
  const stackFrame={value:new T.Vector4()}, stackWind={value:new T.Vector4()}, stackWave={value:new T.Vector2()};
  const stackSun={value:new T.Vector3()}, stackBed={value:null}, stackSpan={value:128}, stackWash={value:0};
  const coastPhoto={value:null}, photoFrame={value:new T.Vector3()};
  const inland={value:null}, inlandFrame={value:new T.Vector3()};
  const prior={value:null}, priorFrame={value:new T.Vector3()};
  let requested, failed, loadedAt;
  // Streams the 5.12 km aerial tile of the nearest beach. The one before stays under it as it fades in.
  function uplands(view,ahead) {
    if (view.r>6500) {
      failed=null;
      if (!ahead) return;
    }
    const distance=m=>Math.hypot(view.x-m.x,view.z-m.z);
    if (ahead ? requested===ahead : requested && distance(requested)<1200) return;
    let nearest=ahead, range=1900;
    if (!ahead) for (const m of markers) {
      const d=distance(m);
      if (d<range) { nearest=m; range=d; }
    }
    if (!nearest || requested===nearest || failed===nearest) return;
    failed=null;
    requested=nearest;
    const lay=texture=>{
      if (requested!==nearest) { texture.dispose(); return; }
      prior.value?.dispose();
      prior.value=inland.value;
      priorFrame.value.copy(inlandFrame.value);
      loadedAt=performance.now();
      texture.anisotropy=landFilter;
      inland.value=texture;
      const x=nearest.x/1000-origin.x, z=nearest.z/1000-origin.y;
      if (Math.max(Math.abs(x-priorFrame.value.x),Math.abs(z-priorFrame.value.y))>=5.12) {
        prior.value?.dispose();
        prior.value=null;
        priorFrame.value.z=0;
      }
      inlandFrame.value.set(x,z,0);
      redraw();
    };
    const miss=()=>{ if (requested===nearest) { failed=nearest; requested=null; } };
    const stock=fetched;
    fetched=null;
    if (stock?.m===nearest) {
      if (stock.texture) lay(stock.texture);
      else { stock.done=lay; stock.fail=miss; }
      return;
    }
    if (stock) { stock.done=texture=>texture.dispose(); stock.texture?.dispose(); }
    load('land/uplands/'+nearest.spot.id+'.webp',lay,miss);
  }
  let fetched=null;
  function fetchLand(m) {
    if (requested===m || fetched?.m===m) return;
    if (fetched) { fetched.done=texture=>texture.dispose(); fetched.texture?.dispose(); }
    const stock=fetched={m,done:texture=>{ stock.texture=texture; },fail(){ if (fetched===stock) fetched=null; }};
    load('land/uplands/'+m.spot.id+'.webp',texture=>stock.done(texture),()=>stock.fail());
  }
  const train={value:new T.Vector4()}, trainStart={value:new T.Vector4()};
  const trainAxis={value:new T.Vector4()}, trainArc={value:new Float32Array(17*2)};
  const motion=waveUniforms(T), sidePass={value:0};
  const profile=new Float32Array(baySize);
  let forecast;
  function preview(view,clock,heightPx){
    train.value.w=0;
    if (view.r>=3500) return false;
    let m, d=920, next=920;
    for(const a of markers){
      const r=Math.hypot(view.x-a.x,view.z-a.z);
      if(r<d){next=d;d=r;m=a}
      else if(r<next)next=r;
    }
    if(!m)return false;
    const id=m.spot.id,h=at(id),period=h[5],face=h[0];
    const angle=day().incidence[id][S.hour]?.[0];
    if(!(face>0) || !(period>0) || angle==null || Math.abs(angle)>=90) return false;
    if (forecast!==h) {
      const theta=m.spot.facing*Math.PI/180, a=angle*Math.PI/180, tide=day().sea[S.hour];
      const frame=breakFrame(m.spot);
      const fit=breakContour(frame,tide,face,profile);
      const q=fit?.offset??offshoreDistance(frame,tide,face);
      const width=fit?.width??0, arc=trainArc.value;
      setTrains(motion,frame,q,width,profile,h,period,tide);
      const k=motion.k.value;
      for(let i=0;i<17;i++) {
        arc[2*i]=bendAt(profile,width,50*(i-8));
        arc[2*i+1]=bendAt(profile,width,50*(i-8)+25);
      }
      trainAxis.value.set(Math.sin(theta),-Math.cos(theta),straightenSpan(profile,width),bankTangent(profile,width));
      train.value.set(k*Math.sin(a),k*Math.cos(a),2*Math.PI/period,0);
      trainStart.value.set(m.x+(frame.shiftE??0)+q*Math.sin(theta),m.z-(frame.shiftN??0)-q*Math.cos(theta),face/.78,0);
      forecast=h;
    }
    trainStart.value.w=clock-2;
    const {smoothstep}=T.MathUtils;
    train.value.w=smoothstep(next-d,0,180)*(1-smoothstep(view.r,2200,3500))*smoothstep(face,.16,1.4);
    // Wave phase per pixel in radians, .728 = 2 tan(20 degrees) of the map lens. Fade before it aliases.
    const footprint=.728*view.r*Math.hypot(train.value.x,train.value.y)/heightPx;
    const secondary=.728*view.r*motion.shelf.value[0].w/(36*heightPx);
    sidePass.value=1-smoothstep(secondary,.7,1.8);
    train.value.w*=1-smoothstep(footprint,.7,1.8);
    return train.value.w>.04;
  }
  function update(view,photo,texture,ahead) {
    uplands(view,ahead);
    coastPhoto.value=texture;
    if (photo) photoFrame.value.set(photo.x/1000-origin.x,photo.z/1000-origin.y,
      1-T.MathUtils.smoothstep(view.r,2200,3100));
    stackWash.value=0;
    seaLevel.value=day().sea[S.hour] ?? 0;
    middle.set(view.x/1000-origin.x,view.z/1000-origin.y);
    morph.value=1-T.MathUtils.smoothstep(view.r,6000,14000);
    if (!morph.value && !ahead && landmarks) return;
    if (!landmarks) {
      for (const m of markers) m.lion=tonelStack(m.spot);
      landmarks=regionalStacks();
    }
    let closest=Infinity;
    for(const p of landmarks.summits){
      const distance=Math.hypot(view.x-p.x,view.z-p.z);
      if (distance<closest) {
        closest=distance;
        const [azimuth,altitude]=day().solar[p.id][S.hour];
        const az=azimuth*Math.PI/180, alt=altitude*Math.PI/180;
        stackSun.value.set(Math.sin(az)*Math.cos(alt),Math.sin(alt),-Math.cos(az)*Math.cos(alt))
          .multiplyScalar(directLight(T,altitude,diffuseSky(day().sky?.[p.id]?.[S.hour])));
      }
      const wash=1-T.MathUtils.smoothstep(Math.max(.4*view.r,distance),640,960);
      if (wash<=stackWash.value) continue;
      stackWash.value=wash;
      const strength=1-T.MathUtils.smoothstep(Math.max(view.r,distance),230,830);
      const h=at(p.id),angle=(h[3]??0)*Math.PI/180;
      const [height,,bearing]=day().swell[S.hour]??[];
      const from=(bearing??0)*Math.PI/180;
      stackFrame.value.set(p.x,p.z,strength,height??0);
      stackWave.value.set(Math.sin(from),Math.cos(from)).multiplyScalar(bearing==null ? 0 : 1);
      stackWind.value.set(-Math.sin(angle),Math.cos(angle),Math.min(1,(h[1]??0)/35),region.rotation.y);
      const size=p.span??128;
      stackSpan.value=size;
      if(!p.contact) {
        p.contact=smoothMap(T,new Uint8Array(size*size),size,size,T.RedFormat);
        complete(rockContact(p.contact,landmarks.mesh.geometry,0,0,p.x,p.z,size));
      }
      stackBed.value=p.contact;
    }
    const {x,z}=ahead ?? view, X=Math.round(x/1000)*1000,Z=Math.round(z/1000)*1000;
    if (tileMid.x===X && tileMid.y===Z) return;
    tileMid.set(X,Z);
    const bytes=tile.image.data, mid=(tileSize-1)/2, margin=(survey.n-3)/2;
    bytes.fill(0);
    for (const m of markers) {
      const cx=mid+(m.x-X)/step, cz=mid+(m.z-Z)/step;
      const rocks=[];
      const profile=survey.rocks[m.spot.id].find(r=>r.grid)?.grid;
      const {lion}=m;
      const radius=lion && Math.max(...lion.rock.outline.map(([x,y])=>Math.hypot(x-lion.east,y-lion.north)));
      for (const rock of survey.rocks[m.spot.id]) {
        if (!rock.mapped || rock.top<=0) continue;
        const [x,y]=rock.xy,r=Math.max(...rock.outline.map(([u,v])=>Math.hypot(u-x,v-y)));
        const extent=Math.max(Math.abs(x),Math.abs(y))+r;
        if (r>=2*step && extent>435 && extent+2*step<775 && rock.clearance>r+step && groundAt(m.spot,x,y)>0) rocks.push({x,y,r});
      }
      for (let j=Math.max(0,Math.ceil(cz-margin));j<tileSize && j<=cz+margin;j++) {
        for (let i=Math.max(0,Math.ceil(cx-margin));i<tileSize && i<=cx+margin;i++) {
          const dx=(i-cx)*step, dz=(j-cz)*step, k=channels*(i+tileSize*j);
          let weight=Math.round(255*(1-T.MathUtils.smoothstep(Math.max(Math.abs(dx),Math.abs(dz)),435,775)));
          for (const {x,y,r} of rocks) {
            if (Math.abs(dx-x)>r+2*step || Math.abs(dz+y)>r+2*step) continue;
            const d=Math.hypot(dx-x,dz+y);
            weight=Math.max(weight,Math.round(255*(1-T.MathUtils.smoothstep(d,r,r+2*step))));
          }
          if (weight<=bytes[k+2]) continue;
          const h=Math.round(10*groundAt(m.spot,dx,-dz))+2048;
          bytes[k]=h>>8;
          bytes[k+1]=h&255;
          bytes[k+2]=weight;
          const shoal=profile && dx>=profile.x && dx<=profile.x+(profile.n-1)*profile.dx &&
            -dz>=profile.y && -dz<=profile.y+(profile.dm.length/profile.n-1)*profile.dy;
          bytes[k+3]=shoal || (lion && Math.hypot(dx-lion.east,dz+lion.north)<radius) ? 255:0;
        }
      }
    }
    tile.needsUpdate=true;
  }
  // sampleBed() returns metres above the tide, blend weight and rock flag. JS twin: ordinate().
  const patch=`
    uniform vec2 middle,tileMid,halfSpan,origin;
    uniform float morph,seaLevel;
    uniform sampler2D tile;
    vec3 sampleBed(vec2 p,float detail) {
      vec2 q=((p+origin)*1000.-tileMid)/${(tileSize*step).toFixed(1)};
      vec4 b=texture2D(tile,.5+q);
      vec2 edge=abs(p-middle);
      float w=b.b*(1.-smoothstep(1.4,2.,max(edge.x,edge.y)));
      float h=(dot(b.rg,vec2(256.,1.))*255.-2048.)*.1;
      h=mix(h,min(h,-2.4),b.a*(1.-detail));
      return vec3(h-seaLevel,w*morph,b.a);
    }
  `;
  const detail = {value:0}, opacityScale={value:1}, seaLevel={value:0};
  // Both meshes must agree at every vertex through pan and zoom.
  const regionalVertex=patch+`
    uniform sampler2D heights;
    uniform vec2 centre;
    uniform float detail;
    vec2 regionalPoint(vec2 flatPoint) {
      vec2 a=flatPoint/halfSpan;
      return mix(flatPoint,middle+a*(2.8+max(vec2(0.),halfSpan-sign(a)*middle-2.8)*a*a),morph);
    }
    float regionalHeight(vec2 p,vec2 st) {
      vec3 bath=sampleBed(p,detail);
      return mix(texture2D(heights,st).r*1.02,max(0.,bath.x*.001),bath.y)*mix(3.,1.,max(morph,detail));
    }
  `;
  const terrain = new T.Mesh(map,new T.ShaderMaterial({
    uniforms:{ ...motion,sidePass,train,trainStart,trainAxis,trainArc,stackFrame,stackWind,stackWave,stackBed,stackSpan,stackWash,stackSun,schistBounds:{value:new T.Vector4()},zavialFrames:{value:[new T.Vector4(),new T.Vector4()]},sceneTint, imagery,inland,inlandFrame,prior,priorFrame,coastPhoto,photoFrame, heights:{value:heights}, centre:{value:centre}, detail,
      opacityScale,seaLevel,grain:{value:grain},middle:{value:middle},tileMid:{value:tileMid},morph,tile:{value:tile},
      origin:{value:origin},halfSpan:{value:new T.Vector2(width*.5,height*.5)} },
    vertexShader:regionalVertex+`
      uniform vec4 trainAxis,trainStart,train;
      uniform vec2 trainArc[17];
      uniform vec4 shelf[17],crossing;
      uniform float k,groupSpeed,interval,between;
      ${bankShader}
      ${setShader}
      varying vec4 waveCoord;
      varying vec2 section;
      varying vec3 world;
      varying vec2 st;
      void main(){
        vec3 p=position;
        p.xz=regionalPoint(p.xz);
        st=.5+vec2(1.,-1.)*p.xz/(2.*halfSpan);
        waveCoord=vec4(0.);
        section=vec2(0.);
        if(train.w>0.){
          vec2 p0=(p.xz+origin)*1000.-trainStart.xy;
          float x=dot(p0,vec2(-trainAxis.y,trainAxis.x));
          float u=clamp(8.+x/50.,0.,16.);
          int j=int(min(15.,u));
          float t=2.*(u-float(j));
          vec2 pair=trainArc[j].xy;
          float bow=t<1. ? mix(pair.x,pair.y,t) : mix(pair.y,trainArc[j+1].x,t-1.);
          float d=dot(p0,trainAxis.xy)-bow, tilt=x*trainAxis.w;
          section=vec2(x,d);
          float r=d-36., amplitude=0.;
          vec3 path=vec3(d+tilt);
          if(r>0.) {
            float s=clamp((r+bow*smoothstep(0.,trainAxis.z,r))/50.,0.,16.);
            int i=int(min(15.,s));
            vec3 p=mix(shelf[i].xyw,shelf[i+1].xyw,s-float(i));
            vec3 legs=(p-shelf[0].xyw)*vec3(1./k,groupSpeed,36./shelf[0].w);
            legs+=36.+tilt*(1.-smoothstep(vec3(0.),vec3(length(vec2(48.,3.*tilt))),legs));
            path=legs;
            amplitude=sqrt(crossing.z)*smoothstep(0.,1.5,s);
          }
          float side=crossing.x*x+crossing.w*(path.z-tilt)*shelf[0].w/36.+crossing.y*trainStart.w;
          float phase=dot(train.xy,vec2(x,path.x))+train.z*trainStart.w;
          float time=trainStart.w+dot(train.xy,vec2(x,path.y))/(k*groupSpeed);
          float lull=between*(1.+.14*cos(.39*phase+x*.021));
          float group=groupHeight(time,train.z,interval,lull,.94+.06*cos(.72*phase+x*.037))*crestRise(x,phase,0.);
          waveCoord=vec4(phase,side,amplitude,group);
        }
        p.y=regionalHeight(p.xz,st);
        float aerial=detail*smoothstep(120.,450.,cameraPosition.y);
        p.y-=(1.-aerial)*detail*.008*(1.-smoothstep(.0,.012,p.y));
        world=(modelMatrix*vec4(p,1.)).xyz;
        vec2 inset=abs(p.xz-centre);
        float skirt=detail*(1.-smoothstep(40.,160.,cameraPosition.y))*(1.-smoothstep(.79,.80,max(inset.x,inset.y)));
        p.y-=skirt*max(0.,p.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        // Shifts depth only, so that no local wave or hill cuts through the fading map.
        gl_Position.z+=projectionMatrix[3][2]*aerial*.20;
      }`,
    fragmentShader:patch+uplandAir+`uniform sampler2D imagery, heights, grain, coastPhoto, inland;
      uniform sampler2D prior;
      uniform vec3 inlandFrame, priorFrame;
      vec4 upland(sampler2D photo,vec3 frame,vec2 xy) {
        vec2 d=xy-frame.xy;
        float w=frame.z*(1.-smoothstep(1.75,2.54,max(abs(d.x),abs(d.y))));
        if(w<=0.)return vec4(0.);
        vec4 p=texture2D(photo,.5+d*vec2(1.,-1.)/5.12);
        return vec4(p.rgb,1.)*(p.a*w);
      }
      uniform vec3 photoFrame;
      uniform float detail,opacityScale;
      uniform vec2 centre;
      uniform vec4 train,trainStart,stackFrame;
      uniform float sidePass, k;
      ${sectionShader}
      varying vec4 waveCoord;
      varying vec2 section;
      uniform vec4 stackWind;
      uniform vec2 stackWave;
      uniform sampler2D stackBed;
      uniform float stackSpan,stackWash;
      uniform vec3 stackSun;
      uniform vec4 schistBounds, zavialFrames[2];
      varying vec3 world;
      varying vec2 st;
      void main(){
        vec3 c=texture2D(imagery,st).rgb;
        vec2 s=vec2(.002,0.);
        float slope=texture2D(heights,st+s.xy).r-texture2D(heights,st-s.xy).r;
        c *= 1.+clamp(slope*3.,-.26,.22);
        vec3 water=vec3(.025,.16,.218);
        c=mix(c,c*.52+water,smoothstep(.04,.2,c.b-c.r+.09));
        float west=st.x+.045*smoothstep(0.,8.,world.y);
        float remaining=min(1.-st.x,min(st.y,1.-st.y));
        float edge=min(west,remaining);
        c=mix(water,c,smoothstep(0.,mix(.2,.042,smoothstep(0.,8.,world.y)),edge));
        float relief=0.;
        if (morph>0.) {
          vec2 xy=(st-.5)*vec2(2.,-2.)*halfSpan;
          vec3 b=sampleBed(xy,detail);
          edge=min(west+.045*b.y*smoothstep(-10.,-3.,b.x),remaining);
          relief=b.z*smoothstep(-3.,0.,b.x);
          vec3 grit=texture2D(grain,xy*1.75).rgb-.5;
          vec3 cover=texture2D(grain,xy*.43+.005*grit.xy).rgb-.5;
          vec2 rough=texture2D(grain,xy*.091+.003*cover.xy).rg-.5;
          vec3 wall=vec3(0.);
          if (b.y>0.) {
            float fleck=grit.x*.45+grit.y*.3+.25*cover.b;
            float y=b.x+fleck*.42;
            float east=sampleBed(xy+vec2(.02,0.),detail).x-b.x;
            float south=sampleBed(xy+vec2(0.,.02),detail).x-b.x;
            float grade=length(vec2(east,south))*.05;
            wall=vec3(-east,20.,-south);
            vec3 sea=mix(vec3(.035,.19,.255),vec3(.14,.54,.54),exp(min(0.,y)*.33));
            sea=mix(sea,vec3(.82,.92,.88),(.57+fleck)*(1.-smoothstep(.03,.68,abs(y+.31))));
            sea+=fleck*.087;
            if (detail==0. && train.w>0. && y<0.) {
              vec2 p=(xy+origin)*1000.-trainStart.xy;
              float phase=waveCoord.x+.9*rough.y+.38*cover.r;
              float d=-y/trainStart.z;
              float weight=train.w*(1.-smoothstep(290.,640.,length(p)));
              float peak=cos(phase);
              if(waveCoord.z>0.) {
                float a=waveCoord.z;
                peak=peak*sqrt(max(0.,1.-a*a))+a*sidePass*cos(waveCoord.y);
              }
              weight*=waveCoord.w;
              float crest=smoothstep(.15,.98,peak)*(.68+.58*rough.x+.38*cover.g);
              sea+=vec3(.015,.066,.052)*crest*weight;
              float foam=(1.-smoothstep(.71,1.17,d))*smoothstep(.12,.97,peak+1.35*fleck+.65*cover.b);
              float slope=sin(waveCoord.x);
              float bank=bankAt(section.x), inside=bank-29.-section.y;
              float run=max(0.,inside+slope/max(.38*k,train.y));
              float lip=peeling(section.x,waveCoord.x-slope,run);
              foam*=mix(lip,1.,smoothstep(0.,16.,min(run,(seam-.375)/peelGain)));
              sea=mix(sea,vec3(.76,.88,.88),weight*foam*.56);
            }
            vec3 rock=mix(vec3(.52,.42,.31),c,.46);
            vec3 sand=vec3(.89,.79,.61)*(.85+smoothstep(0.,2.,y)*.19);
            vec3 land=mix(sand,mix(c,rock,smoothstep(.08,.28,grade)),max(smoothstep(.10,.28,grade),smoothstep(2.2,8.,y)));
            land*=1.+.24*fleck+.39*clamp(east*.05,-.9,.9);
            c=mix(c,mix(sea,land,smoothstep(-.08,.08,y)),b.y);
          }
          vec2 p=(xy+origin)*1000.-stackFrame.xy;
          if(stackWash>0. && world.y<.2 && detail==0. &&
            (stackFrame.z>0. || max(abs(p.x),abs(p.y))<.5*stackSpan)) {
            vec2 wind=stackWind.xy;
            vec2 drift=mat2(wind.y,wind.x,-wind.x,wind.y)*p;
            vec2 rip=texture2D(grain,drift*vec2(.00145,.00285),-.8).rg-.5;
            vec3 fine=texture2D(grain,p*.022).rgb-.5;
            vec2 n=rip*(.055+.16*stackWind.z)+grit.yz*.08+cover.gb*.046+fine.xy*(.09+.14*stackWind.z);
            vec3 eye=normalize(cameraPosition-world);
            float s=sin(stackWind.w), co=cos(stackWind.w);
            eye.xz=mat2(co,s,-s,co)*eye.xz;
            float r=length(cameraPosition-world);
            float angle=clamp(eye.y+dot(eye.xz,n),0.,1.);
            float horizon=1.-smoothstep(.02,.42,angle);
            vec3 sea=mix(vec3(.034,.23,.29),vec3(.35,.50,.55),.7*horizon);
            sea+=vec3(.75,.87,.97)*(.53*n.y+.19*n.x);
            sea+=vec3(.4,.43,.41)*pow(horizon,4.)*smoothstep(.05,.27,n.x+n.y);
            vec2 uv=.5+vec2(p.x,-p.y)/stackSpan;
            float cap=texture2D(stackBed,uv).r*5.1-3.1;
            float froth=.52*grit.x+.53*cover.b+.43*rough.x+.75*fine.b;
            float upwave=texture2D(stackBed,uv+stackWave*(3./stackSpan)).r*5.1-3.1;
            float exposure=smoothstep(-.75,.85,cap-upwave);
            float contact=smoothstep(-3.1,-2.75,cap)*smoothstep(-.91,-.05,cap-seaLevel+froth+.22*stackFrame.w);
            sea*=1.-.27*contact;
            contact*=mix(.19,1.,exposure)*smoothstep(.1,1.1,stackFrame.w);
            sea=mix(sea,vec3(.76,.89,.88),contact*smoothstep(-.26,.33,froth+.13));
            float closeSea=stackFrame.z*(1.-smoothstep(240.,950.,r));
            float wash=stackWash*(1.-smoothstep(1600.,2400.,r));
            c=mix(c,sea,mix(closeSea,wash,contact)*(1.-smoothstep(.0,.2,world.y)));
          }
          float close=morph*(1.-smoothstep(3600.,8200.,length(world-cameraPosition)));
          float landMask=smoothstep(1.,8.,world.y);
          float scrub=smoothstep(.02,.33,c.g-c.r+.17+.27*rough.x+.23*cover.r+.21*grit.g);
          vec3 soil=mix(c,vec3(.19,.225,.115),.52*scrub);
          soil*=1.+.46*cover.g+.42*grit.r+.24*rough.y;
          c=mix(c,soil,close*landMask);
          float usePhoto=smoothstep(4.,12.,world.y)*close;
          if(usePhoto>0.) {
            vec4 rgb=upland(inland,inlandFrame,xy);
            if(rgb.a<1.) rgb+=(1.-rgb.a)*upland(prior,priorFrame,xy);
            vec3 colour=max(vec3(0.),(rgb.rgb-.12*rgb.a)*vec3(1.13,1.12,1.06));
            c+=.94*usePhoto*(colour*(1.+.15*grit.g)-c*rgb.a);
          }
          if(photoFrame.z>0. && detail<1.) {
            vec2 d=xy-photoFrame.xy;
            float radius=length(d*d);
            float photo=photoFrame.z*close*(1.-smoothstep(.75,1.,detail))*(1.-smoothstep(.06,.61,radius));
            if(photo>0.) {
              vec3 rgb=texture2D(coastPhoto,.5+d*vec2(.625,-.625)).rgb;
              vec3 coverRGB=max(vec3(0.),(rgb-.12)*vec3(1.13,1.12,1.06));
              c=mix(c,coverRGB*(1.+.15*grit.g),.88*photo*smoothstep(4.,9.,world.y));
            }
          }
          if (b.y>0. && world.y>2. && close>0.) {
            vec4 d=abs(xy.xyxy-schistBounds);
            float extent=min(max(d.x,d.y),max(d.z,d.w));
            float schist=1.-smoothstep(.54,.78,extent);
            float weight=b.y*close;
            vec3 n=normalize(wall);
            weight*=smoothstep(2.,9.,world.y)*(1.-smoothstep(.78,.96,n.y));
            vec3 light=daylight(vec3(.49,.53,.59)+.24*n.y,vec3(.76,.65,.52),max(0.,dot(n,stackSun)),n.y,.12,dot(n,stackSun));
            vec3 stone=mix(vec3(.83,.62,.396),vec3(.47,.397,.351),schist);
            float grey=0.;
            for(int i=0;i<2;i++){
              vec2 delta=xy-zavialFrames[i].xy;
              float across=dot(delta,zavialFrames[i].zw);
              grey=max(grey,smoothstep(-.12,.10,across)*(1.-smoothstep(.54,.78,length(delta))));
            }
            stone=mix(stone,vec3(.53,.45,.38),grey);
            stone=mix(stone,c,mix(.45,.12,schist));
            c=mix(c,stone*light*(1.+.87*grit.r+.40*cover.g+.43*rough.x),weight);
          }
          c+=vec3(.012,.024,.033)*(cover.b+.45*grit.b)*close*(1.-landMask);
          if(detail>0. && landMask>0.) {
            vec2 e=vec2(.0016,0.);
            vec2 rise=1020.*vec2(texture2D(heights,st+e.xy).r-texture2D(heights,st-e.xy).r,
                                 texture2D(heights,st-e.yx).r-texture2D(heights,st+e.yx).r)/(4000.*e.x*halfSpan);
            if(b.y>0.) rise=mix(rise,-wall.xz/20.,b.y);
            vec2 hill=xy+.012*(texture2D(grain,xy*.31).rg-.5);
            float fold=.6*texture2D(grain,hill*.085+.3).r+.4*texture2D(grain,hill*.19).b-.5;
            vec3 clump=texture2D(grain,hill*.36).rgb-.5, bush=texture2D(grain,hill*1.15).rgb-.5;
            float steep=length(rise);
            float thick=smoothstep(-.16,.12,.62*clump.r+.45*bush.g-.75*fold+.35*(texture2D(grain,hill*.09).g-.5)+.15-.30*smoothstep(.35,.8,steep));
            vec3 broad=max(vec3(.10),mix(c,vec3(dot(c,vec3(.33))),.25));
            float tone=clamp(dot(broad,vec3(.3,.59,.11)),.20,.42);
            vec3 ground=mix(vec3(.472,.408,.313),vec3(.37,.355,.326),smoothstep(.30,.75,steep))*(.72+.75*tone);
            vec3 scrubby=mix(vec3(.152,.176,.116),vec3(.287,.278,.186),smoothstep(-.10,.22,bush.b));
            vec3 land=mix(ground,scrubby,thick)*(1.+.55*bush.r+.34*clump.g);
            vec2 sun=stackSun.xz/max(.05,length(stackSun.xz));
            float relief=texture2D(grain,(hill+.0045*sun)*1.15).g-texture2D(grain,(hill-.0045*sun)*1.15).g;
            float folds=texture2D(grain,(hill+.013*sun)*.19).b-texture2D(grain,(hill-.013*sun)*.19).b;
            vec3 hillN=normalize(vec3(-rise.x,1.,-rise.y));
            float lit=max(0.,dot(hillN,stackSun)-(.62*relief+.28*folds)*length(stackSun));
            land*=daylight((vec3(.60,.65,.72)+.22*hillN.y)*sceneTint[6],vec3(1.05,.93,.76),lit,hillN.y,.12,dot(hillN,stackSun));
            c=mix(c,land,.90*detail*landMask);
          }
        }
        vec2 extent=abs((st-.5)*vec2(2.,-2.)*halfSpan-centre);
        float edgeKm=max(extent.x,extent.y);
        float dry=smoothstep(2.,9.,world.y);
        float localMask=1.-mix(smoothstep(.52,.77,edgeKm),smoothstep(.71,.785,edgeKm),dry);
        localMask=max(localMask,relief*(1.-smoothstep(.74,.80,edgeKm)));
        float opacity=(1.-detail*localMask)*smoothstep(0.,.045,edge);
        if(opacity<.001) discard;
        gl_FragColor=vec4(hillAir(c,world,regionalAir()),opacity*opacityScale);
      }`
  }));
  terrain.position.set(origin.x,0,origin.y);
  const ridges=new T.Mesh(ridgeStrips(T,map,65),new T.ShaderMaterial({
    uniforms:terrain.material.uniforms,side:T.DoubleSide,alphaToCoverage:true,
    vertexShader:regionalVertex+`
      varying vec3 world,site;
      void main(){
        vec2 p=regionalPoint(position.xz);
        float bed=regionalHeight(p,.5+vec2(1.,-1.)*p/(2.*halfSpan));
        float h=mix(-.001,.012,position.y);
        site=vec3(p,h*1000.);
        world=(modelMatrix*vec4(p.x,bed+h,p.y,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,fragmentShader:uplandAir+`
      uniform float detail,opacityScale;
      uniform vec2 centre;
      uniform vec3 stackSun;
      uniform sampler2D grain;
      varying vec3 world,site;
      void main(){
        vec2 d=abs(site.xy-centre);
        float range=length(world-cameraPosition);
        float fade=detail*opacityScale*smoothstep(.80,.97,max(d.x,d.y))*smoothstep(130.,410.,range)
                  *smoothstep(10.,24.,world.y-site.z)*(1.-smoothstep(3100.,4900.,range))
                  *(1.-smoothstep(70.,240.,abs(cameraPosition.y)));
        // Patterns stay in map coordinates as the grid refocuses. Broad
        // clearings break up stands, with smaller crowns along their edges.
        vec3 field=texture2D(grain,site.xy*.037).rgb;
        vec3 crown=texture2D(grain,site.xy*.56).rgb;
        vec3 tips=texture2D(grain,site.xy*1.92).rgb;
        float stand=smoothstep(.25,.77,.73*field.r+.27*field.g);
        float top=.85+stand*(1.7+5.1*crown.r)+1.7*(tips.g-.5);
        float edge=top-site.z;
        // Grazing strips span many metres in one pixel. Bound the filter
        // width so an edge-on stand never paints the full strip height.
        float alpha=fade*smoothstep(.08,.32,stand)*clamp(.5+edge/clamp(fwidth(edge),.35,2.4),0.,1.);
        if(alpha<.08) discard;
        float high=clamp(site.z/max(.1,top),0.,1.);
        vec3 leaf=mix(vec3(.14,.18,.098),vec3(.29,.285,.162),field.b);
        leaf*=.47+.36*high+.32*crown.g+.22*(tips.r-.5);
        leaf*=daylight(vec3(.69,.74,.80)*sceneTint[6],vec3(.92,.82,.62),max(0.,stackSun.y),.7,.12,stackSun.y);
        gl_FragColor=vec4(hillAir(leaf,world,1.),alpha);
      }`
  }));
  ridges.frustumCulled=false;
  ridges.layers.set(1);
  terrain.add(ridges);
  region.add(terrain);
  terrain.renderOrder = 2;
  terrain.material.transparent = true;
  scene.add(region);
  const markers = D.spots.map(spot => {
    return {spot,x:1000*(spot.x/14-.415*kx),z:1000*(spot.y/14-.212*ky)};
  });
  const schist=terrain.material.uniforms.schistBounds.value;
  for(const m of markers) {
    if (m.spot.id.startsWith('zavial-')) {
      const frame=terrain.material.uniforms.zavialFrames.value[m.spot.id==='zavial-point' ? 0 : 1];
      const a=m.spot.facing*Math.PI/180;
      frame.set(m.x/1000-origin.x,m.z/1000-origin.y,Math.cos(a),Math.sin(a));
    }
    if (m.spot.id==='arrifana') schist.setX(m.x/1000-origin.x).setY(m.z/1000-origin.y);
    if (m.spot.id==='arrifana-point') schist.setZ(m.x/1000-origin.x).setW(m.z/1000-origin.y);
  }
  let landmarks;
  function regionalStacks(){
    const vertices=[],indices=[],frames=[],schist=[],seen=new Set(),summits=[];
    for(const m of markers) for(const rock of survey.rocks[m.spot.id]){
      const {lion}=m;
      const isLion=lion?.rock===rock;
      if(!isLion && !rock.grid && (!rock.way || seen.has(rock.way)))continue;
      const a=m.spot.facing*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
      function add(x,h,y){
        vertices.push(m.x+x,h,m.z-y);
        frames.push(c*x-s*y,-29-s*x-c*y,c,s);
        schist.push(m.spot.id.startsWith('arrifana') ? 1 : 0);
      }
      if (isLion) {
        summits.push({id:m.spot.id,x:m.x+lion.east,z:m.z-lion.north,height:lion.height});
        raisedStack(vertices,indices,lion,add);
        continue;
      }
      if(rock.grid){
        const g=rock.grid, i=g.dm.indexOf(Math.max(...g.dm));
        const col=i%g.n,row=Math.floor(i/g.n);
        const radius=Math.max(g.dx*Math.max(col,g.n-1-col),g.dy*Math.max(row,g.dm.length/g.n-1-row));
        const span=16*Math.ceil((radius+8)/8);
        summits.push({id:m.spot.id,x:m.x+g.x+g.dx*col,z:m.z-g.y-g.dy*row,height:rock.top,span});
        surveyedStack(vertices,indices,g,add);
        continue;
      }
      seen.add(rock.way);
      const [east,north]=rock.xy, {outline}=rock;
      summits.push({id:m.spot.id,x:m.x+east,z:m.z-north,height:rock.top});
      raisedStack(vertices,indices,{outline,east,north,height:rock.top,foot:rock.foot??-3,needle:true},add);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('rockFrame',new T.Float32BufferAttribute(frames,4));
    geo.setAttribute('slate',new T.Float32BufferAttribute(schist,1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,uniforms:{seaLevel,sceneTint,opacityScale,detail,stackSun,grain:{value:grain}},
      vertexShader:`
        uniform float seaLevel;
        attribute vec4 rockFrame;
        attribute float slate;
        varying float schist;
        uniform vec3 stackSun;
        varying vec3 world,slope,bed;
        varying float incidence;
        void main(){
          schist=slate;
          bed=vec3(rockFrame.x,position.y,rockFrame.y);
          float c=rockFrame.z,s=rockFrame.w;
          slope=vec3(c*normal.x+s*normal.z,normal.y,-s*normal.x+c*normal.z);
          incidence=dot(normal,stackSun);
          world=(modelMatrix*vec4(position,1.)).xyz-vec3(0.,seaLevel,0.);
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader:atmosphere+`
        uniform float detail,opacityScale;
        uniform sampler2D grain;
        varying vec3 world,slope,bed;
        varying float incidence,schist;
        ${grain3}
        void main(){
          if(detail>0. || world.y<0.) discard;
          const float stone=1., outcrop=0.;
          vec3 point=world;
          ${rockLayers}
          vec3 rock=mix(vec3(.607,.519,.431),mix(vec3(.485,.463,.451),vec3(.626,.462,.373),smoothstep(.41,.82,ledge.g)*(1.-.55*wet)),schist);
          ${rockWear}
          float direct=max(0.,(gl_FrontFacing ? incidence : -incidence)/max(.001,length(base)));
          vec3 c=rock*(vec3(.49,.53,.59)+.24*up+vec3(.76,.65,.52)*direct);
          gl_FragColor=vec4(air(c,world,1.),opacityScale);
        }`
    }));
    mesh.scale.setScalar(.001);
    mesh.renderOrder=3;
    region.add(mesh);
    return {mesh,summits,height:complete(indexHeights(geo,20))};
  }
  region.scale.setScalar(1000);
  const focus = new T.Vector3();
  function position(v,x,z) {
    return v.set(x,0,z).applyQuaternion(region.quaternion).add(region.position);
  }
  const {lerp,clamp,smoothstep}=T.MathUtils;
  function bilinear(image,x,z,channel=0) {
    const {width:w,height:h,data:p}=image;
    x=clamp(x,0,w-1);z=clamp(z,0,h-1);
    const i=Math.min(w-2,Math.floor(x)), j=Math.min(h-2,Math.floor(z));
    const row=k=>lerp(p[k],p[k+4],x-i);
    const k=4*(i+j*w)+channel;
    return lerp(row(k),row(k+4*w),z-j);
  }
  // Height in metres as the terrain vertex shader works it out. Keep the two in step.
  function ordinate(x,z) {
    const u=x/1000-origin.x,v=z/1000-origin.y;
    let h=elevations ? 4*bilinear(elevations,(.5+u/width)*elevations.width-.5,(.5+v/height)*elevations.height-.5) : 0;
    const extent=Math.max(Math.abs(u-middle.x),Math.abs(v-middle.y));
    if (morph.value&&extent<2) {
      const a=(x-tileMid.x)/step+(tileSize-1)/2,b=(z-tileMid.y)/step+(tileSize-1)/2;
      const get=i=>bilinear(tile.image,a,b,i);
      const weight=get(2)/255*(1-smoothstep(extent,1.4,2))*morph.value;
      const raw=(256*get(0)+get(1)-2048)*.1;
      const local=Math.max(0,lerp(raw,Math.min(raw,-2.4),get(3)/255*(1-detail.value))-seaLevel.value);
      h=lerp(h,local,weight);
    }
    return h*(3-2*morph.value);
  }
  function bracket(r,mid,half,offset,count) {
    function pos(i) {
      const a=2*i/count-1;
      const p=mid+a*(2.8+Math.max(0,half-Math.sign(a)*mid-2.8)*a*a);
      return 1000*(offset+lerp(a*half,p,morph.value));
    }
    let i=0,j=count;
    while(j-i>1){const k=(i+j)>>1;if(pos(k)<r)i=k;else j=k;}
    const a=pos(i),b=pos(j);
    return [a,b,clamp((r-a)/(b-a),0,1)];
  }
  function altitude(x,z) {
    const [x0,x1,u]=bracket(x,middle.x,width/2,origin.x,map.parameters.widthSegments);
    const [z0,z1,v]=bracket(z,middle.y,height/2,origin.y,map.parameters.heightSegments);
    return u+v<=1 ? (1-u-v)*ordinate(x0,z0)+u*ordinate(x1,z0)+v*ordinate(x0,z1)
      : (u+v-1)*ordinate(x1,z1)+(1-u)*ordinate(x0,z1)+(1-v)*ordinate(x1,z0);
  }

  return {
    detail,update,region,ridges,opacityScale,altitude,fetchLand,
    blendUplands(ms,instant) {
      if (!inland.value || inlandFrame.value.z===1) return false;
      inlandFrame.value.z=instant ? 1 : T.MathUtils.smoothstep(ms-loadedAt,0,220);
      return inlandFrame.value.z<1;
    },
    landmarkAt(x,z) {
      return landmarks ? landmarks.height(x,z)-seaLevel.value : -Infinity;
    },
    landmarkFocus(x,z) {
      let target=0;
      if (landmarks) for(const p of landmarks.summits) {
        const weight=1-smoothstep(Math.hypot(x-p.x,z-p.z),0,2*p.height);
        target=Math.max(target,.5*(p.height-seaLevel.value)*weight);
      }
      return target;
    },
    seek,
    minRange(view) {
      const inland=Math.min(...markers.map(m=>Math.hypot(view.x-m.x,view.z-m.z)))-1800;
      let range=700+clamp(3*inland,0,11300);
      if (landmarks) for(const p of landmarks.summits)
        range=Math.min(range,Math.max(2*p.height,Math.hypot(view.x-p.x,view.z-p.z)));
      return range;
    },
    showLandmarks(visible) {
      if (landmarks) landmarks.mesh.visible=visible;
    },
    locations:markers,preview,
    // Turns and moves the map into the frame of a beach, with its break at z = -29.
    anchor(spot, offshore, lateral) {
      const m = markers.find(entry=>entry.spot===spot);
      region.rotation.y = spot.facing*Math.PI/180;
      centre.set(m.x/1000-terrain.position.x,m.z/1000-terrain.position.z);
      region.position.set(-m.x,0,-m.z).applyQuaternion(region.quaternion);
      region.position.x -= lateral;
      region.position.z += offshore-29;
    },
    project(view) {
      return position(focus,view.x,view.z);
    },
    swell(w,h,view,shown,moving) {
      const [o,x,z]=[[0,0],[1000,0],[0,1000]].map(([x,z])=>{
        position(point,x,z);
        const v=new T.Vector4(point.x,point.y,point.z,1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
        return [(v.w+v.x)*w/2,(v.w-v.y)*h/2,v.w];
      });
      const m=[0,1,2].flatMap(i=>[x[i]-o[i],z[i]-o[i],o[i]]);
      swellMap.show({w,h,m,x:view.x/1000,z:view.z/1000,r:view.r,yaw:view.yaw,pitch:view.pitch,shown,moving});
    },
    draw(w,h,range) {
      const points=markers.map(m=>{
        position(point,m.x,m.z).project(camera);
        return {id:m.spot.id,x:(1+point.x)*w/2,y:(1-point.y)*h/2,out:point.z < -1 || point.z > 1};
      });
      const towns=TOWNS.map(([name,lat,lon,side])=>{
        position(point,1000*kx*(lon+8.76),1000*ky*(37.15-lat)).project(camera);
        return {name,side,x:(1+point.x)*w/2,y:(1-point.y)*h/2,out:point.z < -1 || point.z > 1};
      });
      drawMarks({points,towns,w,h,bottom:onScene('readout',{top:h}).top-4,close:range<24000,
        blocks:['sceneNav','sceneTop'].map(id=>onScene(id)).filter(Boolean)});
    }
  };
}

// A value kept from visit to visit, where the browser allows it.
function stored(key,value) {
  try { return value===undefined ? localStorage.getItem(key) : localStorage.setItem(key,value); } catch {}
}
const landFilter=typeof matchMedia==='function' && matchMedia('(pointer:coarse)').matches ? 6 : 16;
// Metres out to sea of each grid row, negative on land. Even through the break, wider to both sides.
function seaRows(shore,surf,sea) {
  // A breaking wave is about 4 m from crest to foot. With rows over 1 m apart it loses its face.
  const {near,wide}=surfRows, pitch=wide/surf;
  const growth=(n,span)=>{
    let low=1e-4, high=.4;
    for (let i=0;i<50;i++) { const r=(low+high)/2; if (span*Math.expm1(r)/Math.expm1(r*n)>pitch) low=r; else high=r; }
    return low;
  };
  const back=growth(shore,504), out=growth(sea,1139.68), rows=[];
  for (let j=0;j<=shore+surf+sea;j++) {
    const u=Math.min(1,j/(.31*shore));
    rows.push(j<shore ? near-504*Math.expm1((shore-j)*back)/Math.expm1(shore*back)-900*(1-u*u*(3-2*u))
      : j<=shore+surf ? near+(j-shore)*pitch : near+wide+1139.68*Math.expm1((j-shore-surf)*out)/Math.expm1(sea*out));
  }
  return Object.assign(rows,{pitch,growth:[back,out].map(Math.expm1)});
}
// Where the columns of the sea stand for a camera. A column is as wide as `edge` pixels where the wave nearest to the eye shows it,
// whatever the distance, and grows by at most a seventh of the way to the next: the place of each of the `knots` in order, with the slope.
// eye, right, up, ahead: of the camera. tanX, tanY: half its view. focal: pixels per radian. lines: [z at the eye, z 30 m to the left].
function seaLanes({eye,right,up,ahead,tanX,tanY,focal},lines,columns,edge=12,knots=laneKnots,wide=600) {
  const n=384, at=new Float64Array(n+1), step=new Float64Array(n+1), sum=new Float64Array(n+1);
  for (let i=0;i<=n;i++) {
    const s=2*i/n-1, far=2*Math.sinh(6.4*Math.abs(s))/Math.sinh(6.4)*.5;
    at[i]=eye.x+Math.sign(s)*wide*far;
    step[i]=3+.14*Math.abs(at[i]-eye.x);
    for (const [z,slope,high] of lines) {
      const x=at[i]-eye.x, y=.5*high-eye.y, q=z+slope*x-eye.z, deep=ahead.x*x+ahead.y*y+ahead.z*q;
      if (deep<.5) continue;
      const a=right.x*x+right.y*y+right.z*q, b=up.x*x+up.y*y+up.z*q, off=Math.max(Math.abs(a)/(deep*tanX),.7*Math.abs(b)/(deep*tanY));
      if (off>=1.28) continue;
      const along=ahead.x+ahead.z*slope, u=((right.x+right.z*slope)*deep-a*along), v=((up.x+up.z*slope)*deep-b*along);
      step[i]=Math.min(step[i],edge*deep*deep/(focal*Math.max(1e-6,Math.hypot(u,v)))/(1-softly(off,1.04,1.28)));
    }
    step[i]=Math.max(step[i],.02);
  }
  for (let i=1;i<=n;i++) step[i]=Math.min(step[i],step[i-1]+.14*(at[i]-at[i-1]));
  for (let i=n-1;i>=0;i--) step[i]=Math.min(step[i],step[i+1]+.14*(at[i+1]-at[i]));
  for (let i=1;i<=n;i++) sum[i]=sum[i-1]+(at[i]-at[i-1])*.5*(1/step[i]+1/step[i-1]);
  const total=sum[n], place=new Float32Array(2*knots+4), each=total/knots;
  for (let k=0,i=1;k<=knots;k++) {
    while (i<n && sum[i]<k*each) i++;
    const f=Math.min(1,Math.max(0,(k*each-sum[i-1])/(sum[i]-sum[i-1])));
    place[2*k]=at[i-1]+f*(at[i]-at[i-1]);
    place[2*k+1]=each*(step[i-1]+f*(step[i]-step[i-1]));
  }
  // No slope over three times the step beside it: the cubic between the knots never turns back.
  for (let k=0;k<=knots;k++) place[2*k+1]=Math.min(place[2*k+1],3*Math.min(k ? place[2*k]-place[2*k-2] : Infinity,k<knots ? place[2*k+2]-place[2*k] : Infinity));
  return {place,edge:edge*total/columns};
}
// How large the scene is drawn, in pixels, and the least ms from one picture to the next (beat): 10.5 for full motion,
// 32 for every other picture. It gets smaller only when pictures come late and the card is what takes so long, at once
// by as much as it needs. A few late ones are enough when the card needs nearly the whole 16.7 ms. A phone starts small
// (start). It grows when the card has time to spare, or for a try after a long calm, and waits for a
// quiet moment to do so. After a try that fails the next one is a long time off. What holds is kept for the next visit.
// A smaller size that wins no time is taken back: the browser may show 30 pictures a second to save the battery.
function pacer({most,least,start,phone},kept,keep) {
  const enough=12, first=30000, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  let pixels=kept>0 ? clamp(kept,least,most) : start, beat=10.5, cost=enough, costs=[], seen=0, late=0, span=0, mean=0, slow=0, skip=0, calm=0, patience=first, before=null, larger=null, helps=true;
  function set(to,every) {
    pixels=Math.max(least,to);
    beat=every;
    skip=12;
    seen=late=span=slow=calm=0;
    costs=[];
  }
  return {
    get pixels() { return pixels; },
    get beat() { return beat; },
    get cost() { return cost; },
    took(ms) { if (!skip) costs.push(ms); },
    pause() { seen=late=span=0; },
    // dt: ms since the last picture. whole: pixels of the full size. quiet: whether a change would go unseen now.
    step(dt,whole,quiet) {
      if (skip) { skip--; return; }
      seen++;
      calm+=dt;
      span+=dt;
      if (dt>(beat<20 ? 21.5 : 42)) late++;
      if (seen>=45 || late>=12) {
        const share=late/seen;
        cost=costs.sort((a,b)=>a-b)[costs.length>>1] ?? cost;
        mean=span/seen;
        seen=late=span=0;
        costs=[];
        if (share>.02) calm=0;
        if (share<=.12 && beat<20) { helps=true; larger=null; }
        slow=share>.4 || share>.12 && cost>18 ? 3 : share>.12 || share>.04 && cost>15 ? slow+1 : 0;
      }
      const size=Math.min(pixels,whole);
      if (slow>=3) {
        slow=0;
        if (before && (cost>enough || before[1]>beat)) { patience*=4; set(...before); before=null; }
        else if (larger && mean>.9*larger.mean) { helps=false; set(larger.pixels,beat); larger=null; }
        else if (helps && cost>enough && size>least) { larger={pixels,mean}; set(size*clamp(.92*enough/cost,.35,.8),beat); }
        else if (beat<20 && (phone || cost>enough)) set(pixels,32);
        return;
      }
      if (calm>6000) {
        before=null;
        if (pixels!==kept) keep(kept=pixels);
      }
      const spare=beat<20 && cost<.75*enough && patience===first;
      if (before || beat<20 && (size>=whole || cost>1.06*enough) || calm<(spare ? 4000 : patience) || calm<patience+20000 && !quiet()) return;
      before=[pixels,beat];
      const next=beat>20 ? pixels : size*clamp(.92*enough/cost,1.25,2);
      set(next>.9*whole ? most : next,10.5);
    }
  };
}
// Columns and [shore, surf, sea] rows. Close-up grid first.
const seaGrids={fine:[[760,[52,192,108]],[480,[44,96,84]]],phone:[[360,[52,96,108]],[232,[44,72,66]]],slow:[170,[40,60,46]]};
// The 3D scene in metres: x along the beach, y up from the tide level, z to land, break at z = -29.
function oceanScene(T, canvas, opened, createRenderer, page) {
  ({$, D, S, at, day, TOWNS, drawMarks, selectBeach, showRegion, swellMap, survey} = page);
  const renderer=createRenderer(T,canvas);
  // What never moves does without updates of its matrix, which every pass would make again.
  const scene = new T.Scene(), waterGroup = new T.Group(), camera = new T.PerspectiveCamera(38, 1, .2, 500000);
  const random=seeded(14), texels=new Uint8Array(256*256*4).map(()=>256*random());
  const grain=patterned(T,texels,256,4), load=pictures(T), rockMap=()=>smoothMap(T,new Uint8Array(512*512),512,512,T.RedFormat);
  // Seabed. R: decimetres above mean sea level + 180. G: 255 where the depth is sure and free of rock.
  const bottom=smoothMap(T,new Uint8Array(survey.n*survey.n*2),survey.n,survey.n,T.RGFormat);
  const profileTexture=rows=>smoothMap(T,new Uint8Array(profileSize*rows*4),profileSize,rows);
  const volume=!matchMedia('(pointer:coarse)').matches;
  const {tiles,baked,hurry}=bakeSeaTiles(T,volume);
  const profileHeight=profileTexture(profileRows), profileRoller=profileTexture(profileRows);
  const localTint=hourLight(T,40,true,1);
  const mapTint=hourLight(T,40,true,1);
  const edgeProfile=profileTexture(1);
  const uniforms = {...waveUniforms(T),cliffScan:{value:null},cliffNormal:{value:null},scanReady:{value:0},soilScan:{value:null},soilNormal:{value:null},soilReady:{value:0},slopeTile:{value:tiles.slopes},foamTile:{value:tiles.foam},heapTile:{value:tiles.heap},rockTile:{value:tiles.rock},rockSlope:{value:tiles.rockSlope},edgeProfile:{value:edgeProfile},sceneTint:{value:hourLight(T,40,true,1)},wakes:{value:[new T.Vector4(),new T.Vector4()]},profileHeight:{value:profileHeight},profileRoller:{value:profileRoller},sunDir:{value:new T.Vector3(0,1,0)},directSun:{value:0},incidence:{value:new T.Vector3()},rockBed:{value:rockMap()},bathymetry:{value:bottom},bedFrame:{value:new T.Vector4()},
                    straighten:{value:220},bankSlope:{value:0},bay:{value:new Float32Array(baySize)},pixelHeight:{value:0},reef:{value:new T.Vector3()},grain:{value:grain},clock:{value:0},wind:{value:0},
                    excursion:{value:0},alongshore:{value:0}};
  uniforms.lateral={value:0};
  uniforms.lanes={value:Array.from({length:laneKnots/2+1},()=>new T.Vector4())};
  uniforms.gather={value:10};
  uniforms.rowPitch={value:.4};
  uniforms.rowGrowth={value:new T.Vector2()};
  uniforms.cloudSteps={value:5};
  uniforms.cloudBias={value:0};
  uniforms.windVelocity={value:new T.Vector2()};
  uniforms.skySun={value:0};
  // Share of sunlight the clouds let through. JS twin of the clouds in sky(), always with 5 steps.
  function cloudTransmission() {
    const {sunDir:{value:s},cloudBias:{value:b},windVelocity:{value:w},clock:{value:time}}=uniforms;
    if(s.y<=.05 || b<-.5 || b>.25) return 1;
    const sample=(x,y,k=0)=>{
      const i=Math.floor(x-.5),j=Math.floor(y-.5);
      const a=x-.5-i,c=y-.5-j;
      const a0=(i&255)*4+k,a1=((i+1)&255)*4+k,b0=(j&255)*1024,b1=((j+1)&255)*1024;
      return lerp(lerp(texels[a0+b0],texels[a1+b0],a),lerp(texels[a0+b1],texels[a1+b1],a),c)/255;
    };
    const scale=2.35/Math.max(.055,s.y),x=s.x*scale,y=s.z*scale, dx=w.x*time*2.35/1200,dy=w.y*time*2.35/1200;
    const u=x*1.075-dx,v=y*1.075-dy;
    let trans;
    if (!volume) {
      const cloud=.63*sample(u,v)+.25*sample(3.5*u,3.5*v)+.12*sample(11*u,11*v);
      trans=1-smoothstep(cloud+b,.46,.76);
    } else {
      const erosion=.095*sample(9*u,9*v)+.046*sample(23*u,23*v)+.019*sample(45*u,45*v);
      const steps=5;
      let sum=0;
      for(let i=0;i<steps;i++){
        const h=(i+.5)/steps,p=x*(1+.15*h)-dx,q=y*(1+.15*h)-dy;
        const macro=lerp(sample(p,q),sample(p,q,1),h*.66);
        const a=lerp(u,p,.55)*3.5,c=lerp(v,q,.55)*3.5;
        const shape=.625*macro+.215*lerp(sample(a,c,1),sample(a,c,2),h)+erosion;
        sum+=Math.max(0,shape+b-.5-.59*(h-.44)**2);
      }
      trans=Math.exp(-sum*15.75/steps/Math.max(.24,s.y));
    }
    return lerp(1,trans,smoothstep(s.y,.05,.23));
  }
  // Drawn at the far depth after land and sea, so that only visible sky is shaded.
  const sky = new T.Mesh(new T.SphereGeometry(10000,32,16),new T.ShaderMaterial({
    uniforms, defines:volume ? {VOLUME_SKY:1} : {}, side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){ dir=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w; }`,
    fragmentShader:atmosphere+light+`
      uniform float pixelHeight;
      uniform mat4 projectionMatrix;
      varying vec3 dir;
      void main(){
        vec3 ray=normalize(dir);
        vec3 c=sky(ray,2./(pixelHeight*projectionMatrix[1][1]))*sceneTint[0];
        if(ray.y<0.){
          float distanceToSea=cameraPosition.y/max(.00001,-ray.y);
          vec3 sea=air(vec3(.025,.16,.218),cameraPosition+ray*distanceToSea,regionalAir());
          float horizon=clamp(cameraPosition.y/80000.,.001,.08);
          c=mix(sea,c,smoothstep(-horizon,0.,ray.y));
        }
        gl_FragColor=vec4(c,1.);
      }`
  }));
  sky.name='sky';
  sky.renderOrder = 1;
  scene.background = new T.Color();
  scene.matrixAutoUpdate=waterGroup.matrixAutoUpdate=false;
  scene.add(waterGroup);
  sky.frustumCulled=false;
  scene.add(sky);

  // On phones the forecast hides a fifth of the picture. There this stands before everything else, so that nothing is
  // shaded in vain.
  const cover=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{place:{value:new T.Vector4()},tone:{value:new T.Vector3()}},
    vertexShader:'uniform vec4 place;void main(){gl_Position=vec4(mix(place.xy,place.zw,.5*position.xy+.5),-.9999,1.);}',
    fragmentShader:'uniform vec3 tone;void main(){gl_FragColor=vec4(tone,1.);}'}));
  cover.name='cover';
  cover.renderOrder=-2;
  cover.frustumCulled=false;
  scene.add(cover);
  const covered=new T.Vector4();
  // Only while the forecast lies still, and not at its round corners.
  function conceal(w,h,wanted) {
    const {left,right,top,bottom}=wanted && onScene('board') || {left:0,right:0,top:0,bottom:0}, {place,tone}=cover.material.uniforms;
    place.value.set(2*(left+8)/w-1,1-2*(bottom-8)/h,2*(right-8)/w-1,1-2*(top+8)/h);
    cover.visible=right>left && place.value.equals(covered);
    covered.copy(place.value);
    tone.value.set(.25,.40,.40).multiply(uniforms.sceneTint.value[0]);
  }

  // Haze hides the sea beyond seaHorizon, so the edge of the grid does not show.
  let lanes=new Float32Array(2*laneKnots+4);
  const laneOf=u=>{
    const s=Math.min(1,Math.max(0,.5+.5*u))*laneKnots, i=Math.min(laneKnots-1,Math.floor(s)), f=s-i, g=1-f;
    return g*g*(1+2*f)*lanes[2*i]+f*f*(1+2*g)*lanes[2*i+2]+f*g*(g*lanes[2*i+1]-f*lanes[2*i+3])+Math.sign(u)*seaHorizon*Math.max(0,1-(1-Math.abs(u))/laneSkirt)**3;
  };
  // Attributes for the shader: see `surface`.
  const outline=renderer.outline?.(T);
  function seaMesh(columns,shares) {
  const lines=seaRows(...shares), rows=lines.length-1;
  const grid = new T.PlaneGeometry(2,2,columns,rows);
  const pos = grid.attributes.position;
  for (let i=0; i<pos.count; i++) {
    const j=Math.round((pos.getY(i)+1)/2*rows), d=lines[j], skirt=seaHorizon*Math.max(0,1-Math.min(j,rows-j)/8)**3;
    pos.setXYZ(i,pos.getX(i),0,-d+(j<rows/2 ? skirt : -skirt));
  }
  const spacing=new Float32Array(pos.count*2);
  for (let i=0;i<pos.count;i++) {
    const row=Math.floor(i/(columns+1)), above=row ? i-columns-1 : i, below=row<rows ? i+columns+1 : i;
    spacing[i*2]=2/columns;
    spacing[i*2+1]=Math.max(pos.getZ(i)-pos.getZ(above),pos.getZ(below)-pos.getZ(i));
  }
  grid.setAttribute('spacing',new T.BufferAttribute(spacing,2));
  complete(meshInCells(T,grid,40,26,-1));
  grid.nearFirst=true;
  for (const cell of grid.cells) cell.rest=cell.box.clone();
  Object.assign(grid,{columns,pitch:lines.pitch,growth:lines.growth,breaker:breaker(T,columns,outline,volume)});
  return grid;
  }
  // Moves a box of the grid at rest to hold all that the shader makes of it: columns, rows, bay, orbit, height and the mirror in onCrest().
  // Cells that follow each other share their columns, and so where these lie and how far the bay bends them: strip.
  let rowShift=rowReach;
  const strip={};
  function aroundWaves({min,max}) {
    const {bay,halfWidth,excursion,face,incidence}=uniforms, rows=max.z>-235-rowReach && min.z<rowReach+face.value ? rowShift : 0, wide=excursion.value+.8*face.value+1.5+rows;
    if (min.x!==strip.from || max.x!==strip.to) {
      const way=incidence.value.x>0 ? -1 : 1, a=laneOf(way*min.x), b=laneOf(way*max.x), bends=[0,1,2,3,4].map(i=>bendAt(bay.value,halfWidth.value,a+(b-a)*i/4));
      Object.assign(strip,{from:min.x,to:max.x,left:Math.min(a,b)-.1,right:Math.max(a,b)+.1,near:Math.min(...bends),far:Math.max(...bends)});
    }
    min.set(strip.left,-.7*face.value-1.5,min.z-strip.far-wide);
    max.set(strip.right,1.2*face.value+1.5,max.z-strip.near+wide);
  }
  const grids=(volume ? seaGrids.fine : seaGrids.phone).map(size=>seaMesh(...size));
  const sea = new T.Mesh(grids[1],new T.ShaderMaterial({
    defines:{BOARD_CONTACT:1},
    uniforms, vertexShader:surface, fragmentShader:water, side:T.DoubleSide
  }));
  sea.frustumCulled = false;
  const seaGrid={dense:true,
    take(grid) { deepSea.geometry=sea.geometry=grid; lipCaster.geometry=grid.breaker; lipMesh.geometry=grid.breaker.body; lipRim.geometry=grid.breaker.rim; },
    suit(r) { seaGrid.take(grids[seaGrid.dense && r<(sea.geometry===grids[0] ? 46 : 38) ? 0 : 1]); },
    lighten() {
      seaGrid.dense=false;
      for (const g of grids) { for (const part of [g.breaker.body,g.breaker.rim,g.breaker,g]) part.dispose(); }
      grids[0]=null;
      seaGrid.take(grids[1]=seaMesh(...seaGrids.slow));
    }};
  Object.assign(sea.material,seeThrough(T),{blendDstAlpha:T.OneMinusSrcAlphaFactor});
  sea.renderOrder=.5;
  // Same mesh as sea. Cells over deep water come first and hide the ground, which is costly to shade.
  const deepSea=new T.Mesh(sea.geometry,sea.material);
  deepSea.frustumCulled=false;
  deepSea.renderOrder=-1;
  deepSea.deep=true;
  sea.deep=false;
  const plumbed=[];
  // Sets cell.box for these waves and columns, and cell.deep where the water hides the bed. Runs again only when one of them changes.
  // Highest bed in squares of 2, 4, 8 ... cells of the survey: whether anything stands out of deep water is asked in four looks.
  let heights=null, heightsOf=-1;
  function highest(u0,v0,u1,v1) {
    if (heightsOf!==bottom.version) {
      heightsOf=bottom.version; heights=[]; let size=survey.n, from=Uint8Array.from({length:size*size},(_,i)=>bottom.image.data[2*i]);
      for (heights.push({size,from});size>1;) { const half=Math.ceil(size/2), to=new Uint8Array(half*half);
        for (let j=0;j<size;j++) for (let i=0;i<size;i++) { const q=(j>>1)*half+(i>>1); if (from[j*size+i]>to[q]) to[q]=from[j*size+i]; }
        heights.push({size:size=half,from:from=to}); }
    }
    const n=survey.n, i0=Math.max(0,Math.floor(u0*n-.5)), j0=Math.max(0,Math.floor(v0*n-.5)), i1=Math.min(n-1,Math.ceil(u1*n-.5)), j1=Math.min(n-1,Math.ceil(v1*n-.5));
    const level=Math.min(heights.length-1,Math.ceil(Math.log2(Math.max(1,i1-i0,j1-j0)))), {size,from}=heights[level];
    let top=0;
    for (let j=j0>>level;j<=j1>>level;j++) for (let i=i0>>level;i<=i1>>level;i++) top=Math.max(top,from[j*size+i]);
    return top;
  }
  function plumb() {
    const {bedFrame:{value:{x:c,y:s,z:out,w:scale}},lateral,tide,face,excursion,incidence,halfWidth,bay}=uniforms, {cells}=sea.geometry;
    const now=[sea.geometry.id,bottom.version,c,s,out,scale,lateral.value,tide.value,face.value,excursion.value,Math.sign(incidence.value.x),halfWidth.value,laidOut];
    if (now.every((v,i)=>v===plumbed[i]) && bay.value.every((v,i)=>v===plumbed[now.length+i])) return;
    plumbed.length=0;
    plumbed.push(...now,...bay.value);
    const post=level=>Math.floor(10*level)+180, shallow=post(tide.value-1.5), outer=post(tide.value-Math.max(1.5,face.value+1.05));
    strip.from=NaN;
    for (const cell of cells) {
      const {min,max}=cell.box.copy(cell.rest);
      aroundWaves(cell.box);
      const x=.5*(min.x+max.x)+lateral.value, z=.5*(min.z+max.z)+out, a=.5*(max.x-min.x), b=.5*(max.z-min.z);
      const u=(c*x-s*z)*scale, v=(-s*x-c*z)*scale, p=(Math.abs(c)*a+Math.abs(s)*b)*scale, q=(Math.abs(s)*a+Math.abs(c)*b)*scale;
      const u0=Math.max(-.49,u-p), u1=Math.min(.49,u+p), v0=Math.max(-.49,v-q), v1=Math.min(.49,v+q);
      cell.deep=u0>=u1 || v0>=v1 || highest(u0+.5,v0+.5,u1+.5,v1+.5)<=(Math.max(-u0,u1,-v0,v1)<.43 ? shallow : outer);
    }
  }
  // Lays the columns and gathers the rows for this camera: as wide as some pixels on the waves it sees. They stay until the eye or the
  // nearest crest has moved by a thirtieth of the way between them, or the view has turned by a degree or zoomed.
  let laidOut=0, laidFor=null;
  const axes=[0,1,2].map(()=>new T.Vector3());
  function layOut() {
    const {k,omega,clock,incidence,face,pixelHeight,gather,bay,halfWidth}=uniforms, e=camera.projectionMatrix.elements, eye=camera.position, lines=[];
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(...axes);
    axes[2].negate();
    const focal=.5*pixelHeight.value*e[5], rate=k.value*incidence.value.y, bend=x=>bendAt(bay.value,halfWidth.value,x);
    let near=Infinity, nearest=0;
    if (incidence.value.y>=.3) {
      const phase=-omega.value*(clock.value-2), tau=2*Math.PI;
      const first=Math.ceil((-phase-(34+Math.max(0,eye.z))*rate)/tau)-2;
      for (let n=first;n<first+60;n++) {
        // Crest n at the eye and 30 m beside it, by the plain wave: good to some metres.
        const d=x=>29+((phase+tau*n)/k.value-incidence.value.x*x)/incidence.value.y, here=d(eye.x);
        if (here>260) break;
        // Until it has passed the eye: from the beach one still sees it, and without columns of its own its crest is a straight line.
        if (here<-Math.max(4,eye.z)) continue;
        const z=-here-bend(eye.x), z1=-d(eye.x+30)-bend(eye.x+30), high=Math.max(.5,face.value);
        for (const ahead of [0,1.5*high]) lines.push([z+ahead,(z1-z)/30,high]);
        const away=Math.hypot(eye.y-.5*high,Math.max(0,Math.abs(eye.z-z)-high));
        if (here>-4 && away<near) { near=away; nearest=z; }
      }
    }
    const was=laidFor, {geometry}=sea;
    if (was && was.geometry===geometry && was.count===lines.length && was.slant===incidence.value.y && Math.hypot(eye.x-was.eye.x,eye.y-was.eye.y,eye.z-was.eye.z)+Math.abs(nearest-was.nearest)<Math.min(near,was.near)/30
      && axes[2].dot(was.ahead)>.99985 && axes[1].dot(was.up)>.999 && Math.abs(focal/was.focal-1)<.02 && e[0]===was.wide) return;
    laidFor={geometry,count:lines.length,slant:incidence.value.y,eye:eye.clone(),nearest,near,ahead:axes[2].clone(),up:axes[1].clone(),focal,wide:e[0]};
    const {place}=seaLanes({eye,right:axes[0],up:axes[1],ahead:axes[2],tanX:1/e[0],tanY:1/e[5],focal},lines,sea.geometry.columns);
    laidOut++;
    lanes=place;
    uniforms.lanes.value.forEach((v,i)=>v.fromArray(place,4*i));
    // Rows 10 pixels apart in the middle of the nearest wave: pitch w asinh(reach/w)/reach = step.
    const step=10*near/focal/sea.geometry.pitch, reach=Math.min(rowReach,2.6/Math.max(.02,rate));
    let w=1;
    for (let i=0;i<12;i++) w=Math.min(.5*reach,Math.max(.25,step*reach/Math.asinh(reach/w)));
    gather.value=Number.isFinite(near) ? w : .5*reach;
    // The farthest onCrest() moves a row, where q-w sinh(aq) is largest.
    const a=Math.asinh(reach/gather.value)/reach, c=1/(gather.value*a);
    rowShift=Math.acosh(c)/a-gather.value*Math.sqrt(c*c-1);
    uniforms.rowPitch.value=sea.geometry.pitch;
    uniforms.rowGrowth.value.set(...sea.geometry.growth);
  }
  const maps=waveMaps(T,renderer,uniforms,volume), {frame:field}=maps;
  Object.assign(uniforms,{crestColumns:{value:null},sweptPlaces:{value:null},sweptLight:{value:null},thrownColumns:{value:null},drawnPlaces:{value:null},tracedPlaces:{value:null},metPlaces:{value:null},outlineNet:{value:outline?.net}});
  uniforms.throws={value:null};
  const lipMesh=new T.Mesh(sea.geometry.breaker.body,sea.material), lipRim=new T.Mesh(sea.geometry.breaker.rim,sea.material);
  lipMesh.frustumCulled=false;
  lipMesh.renderOrder=.45;
  waterGroup.add(lipMesh);
  const film=finish(T,renderer,volume);
  const puffs=whitewater(T,uniforms,{rows:volume ? 40 : 24,clumps:volume ? 6000 : 3200});
  lipMesh.name='lip';
  // The edge runs out clear. It is drawn once everything is there that can lie behind it: sea, sky and land.
  lipRim.frustumCulled=false;
  lipRim.renderOrder=3.2;
  lipMesh.add(lipRim);
  puffs.name='whitewater';
  sea.name='sea';
  deepSea.name='deep sea';
  waterGroup.add(sea,deepSea,puffs);
  uniforms.foamField={value:null};
  Object.assign(uniforms,{seaSlope:{value:null},seaHeight:{value:null},seaCells:{value:volume ? 256 : 128}});
  const windSea=renderer.windSea(T,renderer,{uniforms,fine:volume});
  uniforms.foamFrame={value:new T.Vector4(0,0,-1,-1)};
  const reflected = new T.Group();
  waterGroup.add(reflected);
  let lineup={bases:[],limit:0};
  const riders=new T.Group();
  riders.name='surfers';
  reflected.add(riders);
  const {labelled,footingView,paddle,planned,stand,simplified,shoulderOf,crestAt,ridesOf,aboard,probe,felt,through,throwAt,parts:riderParts} = makeRider(T,riders,uniforms,camera,volume);
  const begins=+(new URLSearchParams(location.hash.split('?')[1]).get('from') ?? 600), W={from:begins,at:begins,step:.1,spans:[],busy:false,T:{},lines:new Map(),all:new Set(),cuts:[],leaps:[],done:false};
  const judge=(at,l)=>{
    const [bow,tail,mid,,lip,about]=[0,1,2,3,4,5].map(at), e=[0,1,2].map(j=>bow[j]-tail[j]), len=Math.hypot(...e)||1, f=e.map(v=>v/len), up=[-f[0]*f[1],1-f[1]*f[1],-f[2]*f[1]], ul=Math.hypot(...up)||1, lift=Math.max(0,[0,1,2].reduce((a,j)=>a+(.5*(bow[j]+tail[j])-mid[j])*up[j]/ul,0));
    const y=mid[1]+lift*up[1]/ul, ends=Math.max(y+.9*f[1],y-.9*f[1]), [age,,,on]=about, [there,low,high]=lip;
    if (!(there>.5)) return null;
    return {y,mid,low,high,age,on,when:age<1 ? 'flying' : 'landed',what:!(there>.5) ? null : y>=low && y<=high ? 'inside' : y<low && ends>high ? 'through' : y<low && low<y+l.tall && high>y+.2 ? 'body' : y<low ? 'under' : 'above'};
  };
  // Metres back along the crest to where it is broken: white, or its lip has left.
  const gapOf=l=>{ for (let d=0;d<30;d++) { const x=l.x-l.way*d, o=throwAt(x,l.wave,uniforms.clock.value); if (o && o.w>.4 && o.t>.26 || crestAt(x,uniforms.clock.value,l.wave).white>=.5) return d; } return 30; };
  function census() {
    const length=+(new URLSearchParams(location.hash.split('?')[1]).get('census') ?? 0), Q=W.census??={at:600,n:{},rides:{},moments:{},most:0,batches:0};
    if (!length || Q.done) return;
    const was=uniforms.clock.value, r=v=>+v.toFixed(2), last=Math.min(600+length,Q.at+400);
    for (;Q.at<last;Q.at+=.5) {
      uniforms.clock.value=Q.at; paddle(lineup); Q.most=Math.max(Q.most,labelled().filter(l=>l.kind!=='other').length);
      for (const l of labelled()) {
        const base=lineup.bases[l.i], board=base.pupil ? 'pupil' : base.who.kind==='body' ? 'body' : 'board', kind=base.pupil ? 'pupil' : l.kind, key=kind+' '+board;
        Q.n[key]=(Q.n[key]??0)+1;
        if (kind==='rides') { const ride=l.i+'/'+l.wave; if (!Q.rides[ride]) Q.rides[ride]=[board,r(l.line.time),r(l.line.height),l.line.end,l.way,r(l.pops),r(l.line.pop),r(base.who.skill)]; }
        if (board!=='body') continue;
        const pose=l.lift>.97 && Math.abs(l.spin)<.15 ? 'lifts' : kind==='rides' ? (l.t<.7 ? 'catches' : 'rides') : kind==='waits' ? (Math.abs(l.dt)<.9 ? 'dives' : 'waits') : kind==='paddles for a ride' ? (l.sprint>.5 ? 'sprints' : Math.abs(l.dt)<.9 ? 'dives on the way' : 'paddles') : kind, list=Q.moments[pose]??=[];
        if (list.length<14 && Math.hypot(l.x-camera.position.x,l.sea-camera.position.z)<90 && (!list.length || Q.at-list.at(-1)[0]>25)) list.push([Q.at,l.i,...[l.x,l.sea,l.yaw,l.dt ?? 0].map(v=>Number.isFinite(v) ? r(v) : null),l.t===undefined ? null : r(l.t)]);
      }
    }
    Q.done=Q.at>=600+length;
    uniforms.clock.value=was; paddle(lineup);
    if (Q.done) console.warn('LIPAT '+JSON.stringify({film:(()=>{ const all=ridesOf(lineup,20,900); return [all.length,...all.slice(0,2).map(x=>[r(x.time),r(x.score),x.end])]; })(),people:lineup.bases.length,pupils:lineup.bases.filter(b=>b.pupil).length,lying:lineup.bases.filter(b=>b.who.kind==='body').length,face:r(uniforms.face.value),pitching:r(uniforms.pitching.value),n:Q.n,most:Q.most,rides:Object.values(Q.rides),moments:Q.moments,who:lineup.bases.map(b=>[b.who.kind,b.who.paint,b.who.suit,b.who.tone,+b.who.female])}));
  }
  function sweepSome() {
    census();
    W.length??=+(new URLSearchParams(location.hash.split('?')[1]).get('sweep') ?? 0);
    if (!W.length || W.busy || W.done) return;
    const was=uniforms.clock.value, clock=uniforms.clock, end=W.from+W.length, r=v=>+v.toFixed(3), id=beach.spot.id, rows=6, columns=128, size=16*columns*rows, batch=200;
    try {
      if (W.at<end) { // when does anybody ride?
        for (let k=0;k<1500 && W.at<end;k++,W.at+=W.step) { clock.value=W.at; paddle(lineup); if (labelled().some(l=>l.kind==='rides')) { const s=W.spans.at(-1); if (s && W.at-s[1]<6) s[1]=W.at; else W.spans.push([W.at,W.at]); } }
        W.total=W.spans.reduce((a,s)=>a+s[1]-s[0],0);
      } else {
        const device=renderer.device, lists=[];
        W.buffer??=device.createBuffer({size:size*batch,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
        while (lists.length<batch) {
          const s=W.spans[0]; if (!s) break;
          W.c??=s[0]-3.5;
          if (W.c>s[1]+.05) { W.spans.shift(); W.c=undefined; continue; }
          clock.value=W.c-.5*W.step; surf.update(id);
          clock.value=W.c; paddle(lineup); surf.update(id);
          const spot=new Map(labelled().filter(l=>l.x!==undefined).map(l=>[l.i,l])); if (W.was && W.c-W.wasAt<W.step*1.5) for (const [i,l] of spot) { const o=W.was.get(i), go=o && Math.hypot(l.x-o.x,l.z-o.z); if (go>1.5) W.leaps.push([i,r(W.c),r(go),o.kind,l.kind]); } W.was=spot; W.wasAt=W.c;
          const who=labelled().filter(l=>l.kind==='rides' && l.col!==undefined && l.col<columns);
          for (const l of who) { const key=l.i+'/'+l.wave; let q=W.lines.get(key); if (!q) W.lines.set(key,q=[key,l.way,...[l.pops,l.line.time,l.line.pop,l.line.height].map(r),l.line.end,l.line.exit ?? '',l.tall<.5 ? 'body' : 'board',[]]); if (Math.round(W.c/W.step)%5===0) q.at(-1).push(gapOf(l)); }
          if (who.length) { stand(renderer); renderer.grab(footingView,columns,W.buffer,lists.length*size); lists.push([W.c,who]); }
          renderer.flush();
          W.c+=W.step;
        }
        if (!lists.length) W.done=true;
        else {
          W.busy=true;
          W.buffer.mapAsync(GPUMapMode.READ).then(()=>{
            const all=new Float32Array(W.buffer.getMappedRange().slice(0)); W.buffer.unmap();
            lists.forEach(([c,who],n)=>{ const at=(k,l)=>{ const o=n*size/4+4*columns*k+4*l.col; return [all[o],all[o+1],all[o+2],all[o+3]]; };
              for (const l of who) {
                const q=W.T, key=l.i+'/'+l.wave, add=k=>{ q[k]=(q[k]??0)+1; }; add('rides'); W.all.add(key);
                const g=judge(k=>at(k,l),l); if (!g) continue; add('near'); if (!g.what) continue; add('lip there');
                const {what,when,y,mid,low,high,age,on}=g; add(what+', '+when);
                if (what==='under' || what==='above') continue;
                W.cuts.push([key,what,when,c,l.x,y,mid[2],l.way,low,high,age,l.t,l.left,on].map(v=>typeof v==='number' ? r(v) : v));
              } });
            W.busy=false;
            say();
          });
        }
      }
    } catch (e) { W.done=true; console.warn('LIPAT '+JSON.stringify({failed:String(e.stack).slice(0,500)})); }
    clock.value=was; paddle(lineup); surf.update(id); stand(renderer);
    function say() { console.warn('LIPAT '+JSON.stringify({left:W.spans.length,total:r(W.total),face:r(uniforms.face.value),omega:r(uniforms.omega.value),tide:r(uniforms.tide.value),people:lineup.bases.length,T:W.T,rides:W.all.size,fixed:S.rideFix,leaps:W.leaps,lines:W.spans.length ? undefined : [...W.lines.values()],cuts:W.spans.length ? undefined : W.cuts})); }
    if (W.done) say();
  }
  const mirror = new T.PerspectiveCamera(), vp = new T.Matrix4();
  camera.layers.enable(1);
  const targetView = new T.WebGLRenderTarget(1,1,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  const riderView=targetView.clone();
  targetView.depthTexture=new T.DepthTexture(1,1);
  uniforms.shoreDepth={value:targetView.depthTexture};
  uniforms.shoreRange={value:new T.Vector2()};
  uniforms.riderView={value:riderView.texture};
  uniforms.shoreView={value:targetView.texture};
  // The land reads the mirror picture too. Null while it is drawn, as no pass may read its own target.
  uniforms.shoreMirror={value:null};
  uniforms.shoreMatrix={value:new T.Matrix4()};
  uniforms.shoreWeight={value:0};
  uniforms.riderWeight={value:0};
  const sunkView=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType}), sunkSize=new T.Vector2();
  Object.assign(uniforms,{sunkView:{value:sunkView.texture},sunkIn:{value:new T.Vector4()},mirroredIn:{value:new T.Vector4()},sinking:{value:0}});
  // Box of the surfers up to so many metres away in the picture of a camera, with room for a wave and what sways. False without any.
  const body=new T.Vector3();
  function surround(box,view,metres) {
    const {elements:P}=view.projectionMatrix, radius=3+.7*uniforms.face.value;
    box.set(1,1,-1,-1);
    for (const p of lineup.people ?? []) {
      body.set(p.x,0,riderZ(uniforms,p.x,p.z));
      if (p.ashore || body.distanceTo(view.position)>metres+radius) continue;
      const away=-body.applyMatrix4(view.matrixWorldInverse).z;
      if (away<-radius) continue;
      if (away<2*radius) { box.set(-1,-1,1,1); break; }
      const x=(P[0]*body.x-P[8]*away)/away, y=(P[5]*body.y-P[9]*away)/away, wide=Math.abs(P[0])*radius/(away-radius), high=Math.abs(P[5])*radius/(away-radius);
      box.set(Math.min(box.x,x-wide),Math.min(box.y,y-high),Math.max(box.z,x+wide),Math.max(box.w,y+high));
    }
    return box.x<box.z;
  }
  function lookUnder(share) {
    if (!surround(uniforms.sunkIn.value,camera,62)) return;
    // Never more than 900 rows: seen through moving water.
    renderer.getDrawingBufferSize(sunkSize).multiplyScalar(volume ? share : .5*share);
    sunkSize.multiplyScalar(Math.min(1,900/sunkSize.y));
    sunkView.setSize(Math.max(1,Math.round(sunkSize.x)),Math.max(1,Math.round(sunkSize.y)));
    uniforms.sinking.value=1;
    renderer.setRenderTarget(sunkView);
    renderer.render(riders,camera);
    renderer.setRenderTarget(null);
    uniforms.sinking.value=0;
  }
  renderer.setClearColor(0,0);
  mirror.up.set(0,-1,0);
  let mirroredTime=-Infinity, mirroredSun=0;
  // Picture of land and riders mirrored at the water. The land is redrawn only for a new view or light.
  function reflectCoast(focus,floor,near) {
    const close=1-smoothstep(view.r,120,240);
    const grazing=(1-smoothstep(camera.position.y,16,45))*(1-smoothstep(view.r,460,800));
    const facing=near*(1-smoothstep(view.pitch,.62,1.18));
    const strength=facing*Math.max(close,grazing);
    uniforms.shoreWeight.value=strength;
    uniforms.riderWeight.value=facing*close;
    uniforms.shoreMirror.value=targetView.texture;
    if (!strength) return;
    mirror.position.copy(camera.position);
    mirror.position.y*=-1;
    mirror.lookAt(focus.x,-floor,focus.z);
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    uniforms.shoreRange.value.set(camera.near,camera.far);
    mirror.projectionMatrix.elements[0]*=.69;
    mirror.projectionMatrix.elements[5]*=.69;
    mirror.projectionMatrix.elements[9]*=.69;
    mirror.updateMatrixWorld();
    vp.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const time=uniforms.clock.value;
    const same=vp.equals(uniforms.shoreMatrix.value) && Number.isFinite(mirroredTime)
      && Math.abs(uniforms.directSun.value-mirroredSun)<.05;
    if (same && (!close || time===mirroredTime || !volume && time>mirroredTime && time<mirroredTime+.028)) return;
    mirroredTime=time;
    uniforms.shoreMatrix.value.copy(vp);
    const height=(volume ? 1080 : 560)/Math.max(1,camera.aspect);
    targetView.setSize(...[height*camera.aspect,height].map(n=>16*Math.max(1,Math.round(n/16))));
    if (!same) {
      mirroredSun=uniforms.directSun.value;
      renderer.setRenderTarget(targetView);
      uniforms.shoreMirror.value=null;
      renderer.render(coast,mirror);
      uniforms.shoreMirror.value=targetView.texture;
    }
    if (!close) {
      renderer.setRenderTarget(null);
      return;
    }
    if (!surround(uniforms.mirroredIn.value,mirror,Infinity)) return renderer.setRenderTarget(null);
    riderView.setSize(targetView.width*2,targetView.height*2);
    renderer.setRenderTarget(riderView);
    renderer.render(riders,mirror);
    renderer.setRenderTarget(null);
  }

  let groundDirty=true;
  const caster=new T.Mesh(undefined,new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2}));
  const roofCaster=new T.Mesh(undefined,caster.material);
  caster.add(roofCaster);
  const casters=new T.Group();
  casters.add(caster);
  // Shadow map from the sun, half its width in metres. Returns a function that draws one part of it.
  function shadowPass(name,half,size,parts=1) {
    const cam=new T.OrthographicCamera(-half,half,half,-half,1,2601);
    const depth=new T.DepthTexture(size,size);
    depth.compareFunction=T.LessEqualCompare;
    depth.magFilter=depth.minFilter=T.LinearFilter;
    const target=new T.WebGLRenderTarget(parts*size,size,{depthTexture:depth,format:T.RedFormat});
    renderer.setRenderTarget(target);
    renderer.setRenderTarget(null);
    const matrices=Array.from({length:parts},()=>new T.Matrix4());
    uniforms[name+'Depth']={value:depth};
    uniforms[name+'VP']={value:parts>1 ? matrices : matrices[0]};
    return Object.assign((object,x=0,z=-29,span=half,part=0)=>{
      cam.position.copy(uniforms.sunDir.value).multiplyScalar(1300);
      cam.position.x+=x;
      cam.position.z+=z;
      cam.lookAt(x,0,z);
      cam.updateMatrixWorld();
      if(cam.right!==span){
        cam.left=cam.bottom=-span;
        cam.right=cam.top=span;
        cam.updateProjectionMatrix();
      }
      if (name==='rider' || part) {
        // Move by whole texels, or the shadow edges crawl when the camera pans.
        const e=cam.matrixWorldInverse.elements, step=2*span/size;
        const u=e[12]-29*e[8], v=e[13]-29*e[9];
        cam.translateX(u-Math.round(u/step)*step);
        cam.translateY(v-Math.round(v/step)*step);
        cam.updateMatrixWorld();
      }
      matrices[part].multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
      renderer.setRenderTarget(target);
      if (parts>1) renderer.region=[part*size,0,size,size];
      renderer.autoClear=!part;
      renderer.render(object,cam);
      renderer.autoClear=true;
      renderer.region=null;
    },{target});
  }
  const groundShadow=shadowPass('ground',530,volume ? 2048 : 1024,2), riderShadow=shadowPass('rider',42,512);
  const swellHalf=190, swellShadow=shadowPass('swell',swellHalf,volume ? 2048 : 1280);
  uniforms.swellCast={value:0};
  const swellCaster=new T.Mesh(new T.PlaneGeometry(2*swellHalf-8,92,volume ? 520 : 290,volume ? 132 : 84),new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,colorWrite:false,polygonOffset:true,polygonOffsetFactor:1.5,polygonOffsetUnits:3,
    vertexShader:waves+`
      void main(){
        vec4 crest;
        vec3 p=surfaceAt(vec3(position.x,0.,-position.y-34.),crest);
        p.y+=.16*min(face,3.)*crest.z;
        p.y-=3.*smoothstep(.90,1.,max(abs(position.x)/${(swellHalf-4).toFixed(1)},abs(position.y)/46.));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}'}));
  swellCaster.frustumCulled=false;
  // The lip's own shadow: of the breaking wave only what does not lie on the sea.
  const lipCaster=new T.Mesh(sea.geometry.breaker,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,colorWrite:false,polygonOffset:true,polygonOffsetFactor:1.5,polygonOffsetUnits:3,
    vertexShader:sweptShader+laneShader+`
      uniform highp sampler2D sweptLight;`+acrossShader+`
      void main(){
        float x=laneAt(position.x).x;
        gl_Position=vec4(0.,0.,2.,1.);
        if(acrossAt(x)<0.) return;
        vec4 place=placeAcross(int(position.y)-1,weightAcross);
        gl_Position=projectionMatrix*viewMatrix*vec4(x,place.x+crestAcross(2,weightAcross).y,place.y,1.);
        // The rest casts none: it lies beyond what the shadow map holds.
        if(crestAcross(0,weightAcross).w*sweptShare(position.z)<.99) gl_Position.z=2.*gl_Position.w;
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}'}));
  lipCaster.frustumCulled=false;
  swellCaster.add(lipCaster);
  const surf=renderer.simulate(T,renderer,{uniforms,maps,fine:volume,shade:{vp:()=>uniforms.swellVP.value,depth:()=>uniforms.swellDepth.value}});
  uniforms.foamFrame.value.set(field.x,field.z,field.width,field.depth);
  uniforms.throws.value=maps.throws;
  uniforms.thrownColumns.value=maps.columnsThrown;
  uniforms.crestColumns.value=maps.crestColumns;
  uniforms.sweptPlaces.value=maps.sweptPlaces;
  uniforms.drawnPlaces.value=maps.drawnPlaces;
  uniforms.tracedPlaces.value=maps.tracedPlaces;
  uniforms.metPlaces.value=maps.metPlaces;
  uniforms.sweptLight.value=maps.sweptLight;
  surf.spray.name='spray';
  waterGroup.add(surf.spray);
  const riderAt=new T.Vector3(), extent=new T.Box3();
  const ashore=beachgoers(T,waterGroup,uniforms), life=streetLife(T,waterGroup,uniforms), ahead=new T.Vector3(), feet=new T.Vector3();
  casters.add(life.still);
  // Part 0 is the whole beach, part 1 the ground near the camera. Kept until groundDirty is set.
  function castGround() {
    if (!uniforms.directSun.value || !groundDirty) return;
      caster.geometry=coast.geometry;
      roofCaster.visible=!!coast.userData.roofs;
      if (roofCaster.visible) roofCaster.geometry=coast.userData.roofs;
      caster.position.copy(coast.position);
      caster.position.y-=uniforms.tide.value;
      const center=new T.Vector3(0,0,-29);
      if(roofCaster.visible){
        if(!roofCaster.geometry.boundingBox) roofCaster.geometry.computeBoundingBox();
        const box=roofCaster.geometry.boundingBox;
        if(!box.isEmpty()){
          box.getCenter(center).add(caster.position);
          center.set(center.x*.5,0,(center.z-29)*.5).clampLength(0,245);
        }
      }
      life.still.visible=false;
      groundShadow(casters,center.x,center.z);
      life.still.visible=true;
      groundShadow(casters,before.x,before.z,before.span,1);
      groundDirty=false;
      renderer.setRenderTarget(null);
  }
  const before={x:0,z:0,span:36};
  function followGround(focus,floor) {
    const eye=camera.position, dx=focus.x-eye.x, dz=focus.z-eye.z, level=Math.max(.01,Math.hypot(dx,dz));
    const span=clamp(1.2*Math.hypot(level,eye.y-floor),36,265), reach=Math.max(level,.7*span)/level;
    const x=eye.x+dx*reach, z=eye.z+dz*reach;
    if (Math.hypot(x-before.x,z-before.z)<.16*before.span && span<1.25*before.span && span>.7*before.span) return;
    Object.assign(before,{x,z,span});
    groundDirty=true;
  }
  let castAt=-1, casts=0;
  function castShadows() {
    const now=uniforms.clock.value, turn=!volume && now>castAt && now<castAt+.05 ? 1+casts++%2 : 0;
    if (turn!==2) uniforms.swellCast.value=0;
    if (!uniforms.directSun.value) { castAt=-1; uniforms.swellCast.value=0; return; }
    castAt=now;
    castGround();
    const cast=smoothstep(uniforms.directSun.value,.15,.6)*smoothstep(uniforms.face.value,.35,.9);
    if (turn!==2 && cast>0 && camera.position.lengthSq()<300*300) {
      swellShadow(swellCaster,0,-34);
      uniforms.swellCast.value=cast;
    }
    if (turn===1) return renderer.setRenderTarget(null);
    extent.makeEmpty();
    let onScreen=false;
    for (const {x,z:line,ashore} of lineup.people ?? []) {
      if (ashore) continue;
      const z=riderZ(uniforms,x,line);
      riderAt.set(x,.4,z).project(camera);
      const edge=Math.max(Math.abs(riderAt.x),Math.abs(riderAt.y));
      if(Math.abs(riderAt.z)>1 || edge>(onScreen?1:1.35)) continue;
      if(!onScreen && edge<=1){
        extent.makeEmpty();
        onScreen=true;
      }
      riderAt.set(x,0,z);
      extent.expandByPoint(riderAt);
    }
    if(!extent.isEmpty()){
      extent.getCenter(riderAt);
      const radius=riderAt.distanceTo(extent.max)+5;
      const span=Math.max(42,14*Math.ceil(radius/(.86*14)));
      riderShadow(riders,riderAt.x,riderAt.z,span);
    }else riderShadow(riders);
    renderer.setRenderTarget(null);
  }

  const overview = coastView(T,scene,camera,arrive,grain,uniforms.sceneTint,load,renderer.pour);
  const {clamp,lerp,smoothstep} = T.MathUtils;
  const wide = () => Math.max(74000,71000*canvas.clientHeight/Math.max(1,canvas.clientWidth));
  const regionalFov=40;
  // The view that fits all beaches into the part of the canvas free of title and controls.
  const aerial = () => {
    const h=Math.max(1,canvas.clientHeight),w=canvas.clientWidth;
    const pitch=h>w*1.5 ? 1.53 : 1.30;
    const title=onScene('sceneTop',{right:-10,bottom:0}), full=S.mode==='full';
    const controls=onScene('readout',{left:16,right:w-16,top:h});
    if (full) Object.assign(controls,w<800 ? {left:14,right:w-16} : {left:Math.max(controls.left,214),right:Math.min(controls.right,w-110)});
    const xs=overview.locations.map(m=>m.x),zs=overview.locations.map(m=>m.z);
    const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
    const f=h/(2*Math.tan(T.MathUtils.degToRad(regionalFov)*.5));
    const ray=y=>(y-h/2)/(f*Math.sin(pitch)+(y-h/2)*Math.cos(pitch));
    const bottom=ray(controls.top-(!full ? 17 : h>w ? Math.min(130,controls.top*.18) : 48));
    function fit(left,top) {
      const upper=ray(top), near=(1-bottom*Math.cos(pitch))/f,far=(1-upper*Math.cos(pitch))/f;
      const l=(left-w/2)*(left>w/2?far:near),r=(controls.right-w/2)*near;
      if (l>=r || upper>=bottom) return null;
      const range=Math.max(full ? 30000 : 74000,(east-west)/(r-l),(south-north)/(bottom-upper));
      if(range>camera.far*.9) return null;
      const z=h>w ? (north+south-range*(upper+bottom))/2:0;
      return {x:clamp(0,east-range*r,west-range*l),z:clamp(z,south-range*bottom,north-range*upper),
              r:range,yaw:0,pitch};
    }
    const below=fit(controls.left,full ? h>w ? 88 : Math.min(56,h*.12) : title.bottom+17);
    const beside=full ? null : fit(title.right+26,17);
    return [below,beside].filter(Boolean).sort((a,b)=>a.r-b.r || Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0]
      ?? {x:0,z:0,r:wide(),yaw:0,pitch};
  };
  // view: x, z looked at, r distance (metres), yaw, pitch (radians), shift of the lens, .5 is none.
  let view = aerial(), target = view.r, maxRange=target*1.18, flight, coast, beach, bearing = 0;
  let regional = true, fitted = true, manual = false;
  let waiting=null;
  const still={r:0,x:0,z:0,yaw:0,pitch:0,shift:0};
  let rate=still;
  let goal=view;
  const heading=()=>flight || slides.length ? goal : view;
  function fly(to,length,at) {
    target=to.r;
    goal=to;
    slides.length=0;
    letGo();
    if (reduce.matches) { view={...to}; flight=null; }
    else flight={at,length,time:0,rate:flight ? rate : still,extra:{...still}};
    invalidate();
  }
  const turning=to=>Math.atan2(Math.sin(to.yaw-view.yaw),Math.cos(to.yaw-view.yaw));
  function travel(to) {
    const from=view, turn=turning(to), zoom=Math.log(to.r/from.r);
    fly(to,Math.max(1350,240*Math.abs(zoom)),u=>{
      const t=cruise(u), r=from.r*Math.exp(zoom*t);
      const f=Math.abs(to.r-from.r)>1 ? (r-from.r)/(to.r-from.r) : t;
      return {r,x:lerp(from.x,to.x,f),z:lerp(from.z,to.z,f),yaw:from.yaw+turn*t,pitch:lerp(from.pitch,to.pitch,t),shift:lerp(from.shift??.5,to.shift??.5,t)};
    });
  }
  // Flies to another beach over the map. The beach is built on the way and swapped in far below.
  function depart(h,spot) {
    if (waiting?.spot===spot) {
      waiting.h=h;
      if (goal.key!==shotKey(overview.locations.find(m=>m.spot===spot))) aim(arrival(h,spot));
      return;
    }
    const from=view, to=arrival(h,spot), map=aerial();
    waiting={h,spot};
    prepare(spot);
    regional=true;
    fitted=false;
    const top=clamp(2*Math.hypot(to.x-view.x,to.z-view.z),14000,Math.min(map.r,60000));
    const path=flightPath(view,to,top,Math.min(1.25,map.pitch),turning(to));
    fly(to,380*path.work,u=>({...path.at(u),shift:lerp(from.shift??.5,to.shift??.5,cruise(u))}));
  }
  const slides=[];
  // A new resting place. During a flight the difference is spread over the rest of the way.
  function aim(to,length=flight ? Math.max(300,flight.length-flight.time) : 1000) {
    const old=heading();
    if (reduce.matches && !flight) { goal=to; view={...to}; target=to.r; return; }
    const by={r:Math.log(to.r/old.r),x:to.x-old.x,z:to.z-old.z,yaw:Math.atan2(Math.sin(to.yaw-old.yaw),Math.cos(to.yaw-old.yaw)),
              pitch:to.pitch-old.pitch,shift:(to.shift??.5)-(old.shift??.5)};
    goal=to;
    slides.push({by,length,time:0,share:0});
  }
  // What a hand has asked for and the camera has not done yet. settle() works it off.
  const pull={x:0,z:0,yaw:0,pitch:0};
  let loose=false, haste=15;
  const pulled=()=>Math.abs(pull.yaw)+Math.abs(pull.pitch)>1e-4 || Math.abs(pull.x)+Math.abs(pull.z)>1e-4*view.r;
  function letGo() { pull.x=pull.z=pull.yaw=pull.pitch=0; }
  function settle(dt) {
    if (!pulled()) return letGo();
    const share=reduce.matches ? 1 : 1-Math.exp(-(loose ? 5.5 : 24)*dt);
    for (const k in pull) { view[k]+=pull[k]*share; pull[k]-=pull[k]*share; }
    if (regional) follow();
  }
  const lowest=()=>Math.asin(Math.min(.9,(1.7+uniforms.face.value*.65)/Math.max(8,view.r)));
  function rest(pose) {
    letGo();
    view=goal=pose;
    target=pose.r;
    flight=null;
    rate=still;
    slides.length=0;
  }
  const outdated=()=>heading().key!==shotKey();
  function nudge({x,z}) {
    const both=slides.length>0;
    view={...view,x:view.x+x,z:view.z+z};
    goal=both ? {...goal,x:goal.x+x,z:goal.z+z} : view;
  }
  function add(pose,by,share=1) {
    pose.r*=Math.exp(by.r*share);
    for (const k of ['x','z','yaw','pitch']) pose[k]+=by[k]*share;
    pose.shift=(pose.shift??.5)+by.shift*share;
    return pose;
  }
  function animate(dt) {
    const tick=Math.min(50,1000*dt);
    for (const s of slides) {
      const share=cruise((s.time+=tick)/s.length), step=share-s.share;
      s.share=share;
      if (flight) for (const k in flight.extra) flight.extra[k]+=s.by[k]*step;
      else view=add({...view},s.by,step);
    }
    if (slides.length && !flight) target=view.r;
    if (slides.length && slides.every(s=>s.share>=1)) {
      slides.length=0;
      if (!flight) { view={...goal}; target=view.r; }
    }
    if (easing) {
      const u=cruise((easing.time+=tick)/easing.length);
      easing.list.forEach((x,i)=>assign(x,between(easing.from[i],easing.to[i],u)));
      relight(u>=1);
      if (u>=1) easing=null;
    }
    veil.left=Math.max(0,veil.left-tick);
    if (!veil.left && veil.mesh.material.uniforms.picture.value) {
      veil.mesh.material.uniforms.picture.value.dispose();
      veil.mesh.material.uniforms.picture.value=null;
    }
    if (!flight) {
      settle(dt);
      view.r += (target-view.r)*(reduce.matches ? 1 : 1-Math.exp(-haste*dt));
      if (Math.abs(target-view.r)<.02) view.r=target;
      return;
    }
    const way=flight, old=view;
    way.time+=tick;
    const u=Math.min(1,way.time/way.length);
    const run=way.time*Math.max(0,1-way.time/500)**3;
    view=add(add({...way.at(u)},way.extra),way.rate,run);
    if (tick>0) {
      rate={r:Math.log(view.r/old.r)/tick};
      for (const k of ['x','z','yaw','pitch','shift']) rate[k]=(view[k]-(old[k]??.5))/tick;
    }
    if (way.landing!=null) uniforms.clock.value=way.landing-(way.length-Math.min(way.length,way.time))/1000;
    if (waiting && view.r>1900 && overview.detail.value===0 && (coming?.land || view.r<old.r && view.r<9000)) {
      const {h,spot}=waiting;
      waiting=null;
      show(h,spot,true);
    }
    if (u>=1) {
      flight=null;
      rate=still;
      if (!slides.length) view={...goal};
      target=view.r;
    }
  }
  function arrival(h,spot) {
    const section=breakFrame(spot), tide=day().sea[S.hour];
    const offset=(breakContour(section,tide,h[0],new Float32Array(baySize)) ?? {offset:offshoreDistance(section,tide,h[0])}).offset;
    return homePose(overview.locations.find(m=>m.spot===spot),section.lateral??0,offset);
  }
  let coming=null;
  function* build(spot) {
    const reef=new T.Vector3(), rockBed=rockMap();
    const land=yield* headlands(T,spot,grain,reef,{...uniforms,rockBed:{value:rockBed}},volume);
    yield* village(T,spot,land,uniforms,load,arrive);
    land.name='land';
    land.add(Object.assign(yield* scrub(T,land,volume,uniforms.pixelHeight),{name:'scrub'}));
    woodland(T,land,volume,spot.region!=='south');
    return {land,reef,rockBed};
  }
  function prepare(spot) {
    if (coming?.spot===spot) return;
    coming?.photo?.dispose();
    coming=beach?.spot===spot ? null : {spot,job:build(spot)};
    if (!coming) return;
    const next=coming;
    overview.fetchLand(overview.locations.find(m=>m.spot===spot));
    load('land/'+spot.id+'.webp',map=>{
      if (coming===next) next.photo=map;
      else if (beach?.spot===spot && photo!==beach) arrive(()=>develop(beach,map),map);
      else map.dispose();
    },()=>{ if (beach?.spot===spot && photo!==beach) wanted=null; });
  }
  const chores=[];
  let search=null;
  function work(limit) {
    const end=performance.now()+limit;
    while (chores.length) {
      if (chores[0].next().done) chores.shift();
      if (performance.now()>=end) return;
    }
    while (search) {
      if (search.next().done) search=null;
      if (performance.now()>=end) return;
    }
    while (coming && !coming.land) {
      const {done,value}=coming.job.next();
      if (done) { Object.assign(coming,value); link(coming.land); }
      if (performance.now()>=end) return;
    }
  }
  const kept=new Map();
  let linking=0;
  // Keeps one material of each kind, or every new beach would compile its programs again in flight.
  function link(land) {
    const fresh=[];
    land.traverse(({geometry,material:m})=>{
      const kinds=m===land.material ? [undefined,{LOCAL_ROADS:1}] : [m.defines];
      for (const defines of kinds) {
        const key=m.fragmentShader+JSON.stringify(defines ?? {});
        if (kept.has(key)) continue;
        kept.set(key,new T.Mesh(geometry,new T.ShaderMaterial({defines:defines ?? {},uniforms:{},vertexShader:m.vertexShader,fragmentShader:m.fragmentShader,side:m.side})));
        fresh.push(kept.get(key));
      }
    });
    const copies=fresh.slice();
    if (kept.size && !waterGroup.userData.linked) { waterGroup.userData.linked=true; fresh.push(waterGroup,casters,swellCaster); }
    if (!fresh.length) return;
    fresh.push(...copies.map(o=>[o,targetView]));
    if (land.geometry && !caster.userData.linked) { caster.userData.linked=true; fresh.push([new T.Mesh(land.geometry,caster.material),groundShadow.target]); }
    linking++;
    linked(fresh,()=>{ linking--; for (const o of kept.values()) o.geometry=undefined; });
  }
  function linked(objects,then) {
    const open=new Set();
    for (const o of objects) for (const m of Array.isArray(o) ? renderer.compile(...o) : renderer.compile(o)) open.add(m);
    (function look() {
      for (const m of open) if (renderer.isReady(m)) open.delete(m);
      if (open.size) return setTimeout(look,16);
      then();
      invalidate();
    })();
  }
  function arrive(change=()=>{},map) {
    if (map && open) renderer.initTexture(map);
    if (open && !flight) hold(500);
    change();
    mirroredTime=-Infinity;
    invalidate();
  }
  // The last picture fades out on top, for changes that cannot glide, as a new tide or swell.
  const veil={left:0,length:1,eye:new T.Camera(),mesh:new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{picture:{value:null},strength:{value:0}},transparent:true,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform sampler2D picture;uniform float strength;varying vec2 at;void main(){gl_FragColor=vec4(texture2D(picture,at).rgb,strength);}'
  }))};
  veil.mesh.frustumCulled=false;
  let paint=null;
  function hold(length) {
    // Behind the film's closed curtain nobody sees the change, and the old beach would shine through when it opens.
    if (!paint || !visible || document.hidden || canvas.style.visibility==='hidden' || $('cinema').classList.contains('shut')) return;
    const {picture}=veil.mesh.material.uniforms, old=picture.value;
    paint();
    if (old?.image.width!==canvas.width || old.image.height!==canvas.height) {
      old?.dispose();
      picture.value=new T.FramebufferTexture(canvas.width,canvas.height);
      picture.value.minFilter=picture.value.magFilter=T.LinearFilter;
    }
    renderer.copyFramebufferToTexture(picture.value);
    veil.left=veil.length=length;
  }
  // All light that show() sets belongs in this list, or it jumps while the rest glides.
  const lights=[uniforms.sunDir,uniforms.skySun,uniforms.cloudBias,{value:localTint}];
  let easing=null, lastShow=-Infinity, afterwards=0, shownHour='';
  function glideLight(from,length) {
    const to=lights.map(x=>copied(x.value));
    lights.forEach((x,i)=>assign(x,from[i]));
    easing={list:lights,from,to,length,time:0};
  }
  function relight(last) {
    groundDirty=true;
    if (last || uniforms.clock.value-mirroredTime>.12) mirroredTime=-Infinity;
  }
  function steer() {
    slides.length=0;
    if (loose) letGo();
    loose=false;
    if (waiting) {
      const {h,spot}=waiting;
      waiting=null;
      manual=true;
      show(h,spot);
      manual=false;
    }
    view.home=false;
    if (flight) { target=view.r; flight=null; rate=still; follow(); }
    fitted=false;
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0, previous = 0, dirty = true, blending = false, preview=false, handover = 0;
  const most=volume ? 8300000 : 2600000;
  const tempo=renderer.tempo ?? pacer({most,least:560000,start:volume ? most : 1000000,phone:!volume},+stored('surf-size'),pixels=>stored('surf-size',Math.round(pixels)));
  let crisp=1;
  const shot={time:0,eye:new T.Vector3(),turn:new T.Quaternion()};
  const fullScale=()=>Math.min(devicePixelRatio,2.1);
  let calm=0, filmed=null;
  function tuneResolution(dt,shot) {
    const cut=shot!==filmed;
    filmed=shot;
    if (!moving || flight || overview.detail.value<1 || !previous || dt>500 || previous<calm) return tempo.pause();
    renderer.time(tempo.took);
    tempo.step(dt,canvas.clientWidth*canvas.clientHeight*fullScale()**2,()=>shot ? cut : veil.left===veil.length || !ridden());
    if (seaGrid.dense && tempo.pixels<(volume ? 1600000 : 950000)) seaGrid.lighten();
  }
  function floorAt(x,z) {
    if (beach && overview.detail.value>0) {
      const east=x-beach.x, north=beach.z-z;
      const extent=Math.max(Math.abs(east),Math.abs(north));
      if (extent<750) {
        const level=Math.max(0,groundAt(beach.spot,east,north)-uniforms.tide.value);
        const weight=overview.detail.value*(1-smoothstep(extent,670,750));
        return weight===1 ? level : lerp(overview.altitude(x,z),level,weight);
      }
    }
    return overview.altitude(x,z);
  }
  const closeFov=aspect=>38+26*Math.max(0,1-aspect);
  function lens(r) {
    if (r>=1200) return regionalFov;
    const {metres}=closest();
    const close=1-smoothstep(Math.log(r),Math.log(220),Math.log(1200));
    return lerp(regionalFov,closeFov(camera.aspect),close*(1-smoothstep(metres,420,740)));
  }
  let photo, texture=null, wanted, pending, retry;
  let fine=null, ordered=null;
  const finest=!navigator.connection?.saveData && renderer.capabilities.maxTextureSize>=4096;
  function sharpen() {
    if (!finest || !open || regional || flight || photo!==beach || fine===beach || ordered===beach) return;
    const marker=ordered=beach;
    load('land/sharp/'+(volume ? '' : 'small/')+marker.spot.id+'.webp',map=>{
      const late=()=>photo!==marker || wanted!==marker || ordered!==marker;
      const drop=()=>{ map.dispose(); if (ordered===marker) ordered=null; };
      if (late()) return drop();
      renderer.pour(map,late,()=>late() ? drop() : arrive(()=>{ develop(marker,map); fine=marker; },map));
    });
  }
  function develop(marker,map) {
    if (texture!==map) texture?.dispose();
    texture=map;
    texture.anisotropy=landFilter;
    photo=wanted=marker;
    pending=fine=ordered=null;
  }
  function updateImagery() {
    let focus=beach;
    if (regional) {
      const hit=!flight && view.r<3100 && closest();
      focus=hit && hit.metres<800 ? hit.nearest : null;
      if (focus && wanted && Math.hypot(view.x-wanted.x,view.z-wanted.z)<400) focus=wanted;
      if (focus && open && S.overview) prepare(focus.spot);
    }
    if (wanted!==focus || (!regional && retry)) {
      wanted=focus;
      retry=false;
      pending=null;
      if (focus && focus!==photo) {
        const approach=regional;
        const request=pending=load('land/'+focus.spot.id+'.webp',map=>{
          if (pending!==request) { map.dispose(); return; }
          arrive(()=>develop(focus,map),map);
        },()=>{
          if (pending===request) { pending=null; retry=approach; invalidate(); }
        });
      }
    }
    if (coast) {
      const local=coast.material.uniforms;
      local.ortho.value=photo===beach ? texture : null;
      local.mapped.value=photo===beach ? 1 : 0;
      if(photo===beach && texture) coast.userData.surveyCover?.(texture);
      local.finely.value=photo===beach && fine===beach ? 1 : 0;
      sharpen();
    }
    const ahead=flight && flight.time>.4*flight.length && goal.home ? waiting ? overview.locations.find(m=>m.spot===waiting.spot) : beach : null;
    overview.update(view,photo,texture,ahead);
    if (open || S.overview) overview.seek(open);
  }
  const born=performance.now();
  let open=false, compiled=null, opens=0;
  // Switch each surface independently when both its maps arrive.
  for(const [name,file] of [['cliffScan','cliff-side'],['cliffNormal','cliff-normal'],['soilScan','gravel-diff'],['soilNormal','gravel-nor_gl']]) {
    load('land/'+file+'.jpg',map=>{
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.anisotropy=volume ? 8 : 2;
      arrive(()=>{
        uniforms[name].value=map;
        if(uniforms.cliffScan.value && uniforms.cliffNormal.value) uniforms.scanReady.value=1;
        if(uniforms.soilScan.value && uniforms.soilNormal.value) uniforms.soilReady.value=1;
      },map);
    });
  }
  function ready(ms) {
    if (S.overview ? regional===false : !coast) return false;
    if (!compiled) {
      compiled={done:false};
      updateImagery();
      const all=[coast ? scene : overview.region,sky,...offscreen,...coast ? [[coast,targetView]] : []];
      linked(all,()=>{ compiled.done=true; });
    }
    const rest=compiled.done && !linking && (!awaiting.size || ms-born>6000);
    if (rest && !baked()) hurry();
    return rest && baked();
  }
  function reveal() {
    compiled.done=false;
    renderer.done().then(()=>{
      open=compiled.done=true;
      previous=0;
      opened();
      invalidate();
    });
  }
  // One frame. The order counts: camera, people, water, shadows, mirror, then the picture.
  function render(ms) {
    frame = 0;
    if (canvas.style.visibility === 'hidden' || !visible || document.hidden || !canvas.clientWidth) return;
    if (!open && !ready(ms)) { if (compiled && !compiled.done) return; frame=requestAnimationFrame(render); return; }
    const idle=preview && !dirty && !flight && !blending && view.r===target;
    if (!renderer.behind && (dirty || ms-previous >= (idle ? 64 : flight ? 10.5 : tempo.beat))) {
      if (moving && previous && (waterGroup.visible || preview)) uniforms.clock.value += cinema.pace*Math.min(.12,(ms-previous)/1000);
      // The first wave breaks when the picture has faded in.
      if (!open) uniforms.clock.value=opens-(moving ? .5 : 0);
      renderer.scope('camera');
      const dt = previous ? Math.min(.1,(ms-previous)/1000) : .033;
      animate(dt);
      const take=cinema.on ? cinema.step(dt) : S.shoot ? {eye:S.shoot.slice(1,4),look:S.shoot.slice(4,7),lens:S.shoot[7],roll:0,pan:0,tilt:0,close:true,blind:null,shot:null} : null;
      if (S.shoot) uniforms.clock.value=S.shoot[0];
      const when=+(new URLSearchParams(location.hash.split('?')[1]).get('when') ?? 0);
      if (when) uniforms.clock.value=when;
      if (take) view=seenBy(take);
      tuneResolution(ms-previous,take?.shot);
      previous = ms;
      dirty = false;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      camera.aspect = w/h;
      updateImagery();
      const focus=overview.project(view);
      const local=beach && (!regional || (overview.detail.value>0 && (waiting || view.r<target)));
      const distance=beach ? Math.hypot(view.x-beach.x,view.z-beach.z) : Infinity;
      const wantsDetail=local && !linking && view.r<=1450 && distance<=740;
      const step=reduce.matches ? 1 : dt/.3;
      handover=clamp(handover+(wantsDetail ? step : -step),0,1);
      const near=Math.min(smoothstep(handover,0,1),1-Math.max(smoothstep(view.r,1450,1900),smoothstep(distance,740,1020)));
      if (!near) handover=0;
      else while (chores.length) complete(chores.shift());
      blending=overview.blendUplands(ms,reduce.matches) || near!==(wantsDetail ? 1 : 0);
      const budget=moving && (near>0 || flight) ? tempo.pixels : most;
      // Computers enlarge the drawn picture to the canvas in finish(). On phones the canvas is the size drawn.
      const native=fullScale(), sharpness=Math.min(native,Math.sqrt(budget/(w*h)));
      const scale=volume ? Math.min(native,2*sharpness,Math.sqrt(most/(w*h))) : sharpness;
      const share=sharpness>.97*scale ? 1 : sharpness/scale;
      if (canvas.width !== Math.floor(w*scale) || canvas.height !== Math.floor(h*scale))
        renderer.setSize(w*scale,h*scale);
      const overhead=smoothstep(view.pitch,.75,1.2)*smoothstep(view.r,6000,14000);
      uniforms.sceneTint.value.forEach((c,i)=>c.copy(mapTint[i]).lerp(localTint[i],1-overhead));
      const tint=uniforms.sceneTint.value[0];
      scene.background.setRGB(.025*tint.x,.16*tint.y,.218*tint.z);
      overview.detail.value=near;
      waterGroup.visible=near>0;
      conceal(w,h,!volume && near===1 && !take && S.mode==='full');
      const rows=Math.round(canvas.height*share);
      const settled=near===1 && moving && shot.eye.distanceTo(camera.position)<1.e-3 && shot.turn.angleTo(camera.quaternion)<1.e-4;
      crisp+=((settled ? 1 : .4)-crisp)*Math.min(1,6*dt);
      const finer=volume ? [share**-crisp,share**(-.5*crisp)] : [1,1];
      const active=near<1 && overview.preview(view,uniforms.clock.value,rows);
      if (preview!==active) $('scene').classList.toggle('waves',active);
      preview=active;
      sky.visible=view.pitch<.75;
      const az = view.yaw+bearing, lift=view.pitch, reach=view.r*Math.cos(lift);
      camera.near = Math.max(.16,view.r*.001);
      camera.fov=lens(view.r);
      camera.setViewOffset(w,h,0,(.5-(view.shift??.5))*h,w,h);
      camera.updateProjectionMatrix();
      overview.showLandmarks(near<1 && view.r<14000);
      const floor=Math.max(floorAt(view.x,view.z),overview.landmarkFocus(view.x,view.z));
      const eyeX=focus.x+reach*Math.sin(az), eyeZ=focus.z+reach*Math.cos(az);
      const rock=near>0 ? coast.geometry.userData.height(eyeX-coast.position.x,eyeZ-coast.position.z) : -Infinity;
      const under=Number.isFinite(rock) ? Math.max(0,rock-uniforms.tide.value)
        : floorAt(view.x+reach*Math.sin(view.yaw),view.z+reach*Math.cos(view.yaw));
      const peak=overview.landmarkAt(view.x+reach*Math.sin(view.yaw),view.z+reach*Math.cos(view.yaw));
      let height=Math.max(floor+view.r*Math.sin(lift),under+2,peak+2,1.6+uniforms.face.value*.65);
      if (near>0 && reach>20) {
        const dx=reach*Math.sin(view.yaw), dz=reach*Math.cos(view.yaw);
        const top=floor+clearView(reach,t=>{ const y=floorAt(view.x+t*dx,view.z+t*dz); return y>0 ? y-floor : 0; });
        height=lerp(height,Math.max(height,top),near*smoothstep(reach,20,70));
      }
      if (near>0 && near<1) {
        const terrain=overview.altitude(view.x+reach*Math.sin(view.yaw),view.z+reach*Math.cos(view.yaw));
        height=Math.max(height,terrain+2);
      }
      if(near<1 && lift<.45){
        const margin=Math.max(4,1.5*camera.near);
        let clearance=height;
        for(let i=4;i<=20;i++){
          const t=i/20;
          const y=overview.altitude(view.x+t*reach*Math.sin(view.yaw),view.z+t*reach*Math.cos(view.yaw));
          if (y>0) clearance=Math.max(clearance,floor+(y-floor+margin)/t);
        }
        height=lerp(clearance,height,near);
      }
      camera.position.set(eyeX,height,eyeZ);
      if(near>0) coast.userData.approach?.(camera.position);
      camera.lookAt(focus.x,floor,focus.z);
      if (take) aimAt(take);
      overview.ridges.visible=near>0 && camera.position.y<240;
      camera.updateMatrixWorld();
      if (S.overview && !idle) { $('toCoast').hidden=fitted; overview.draw(w,h,view.r); }
      if (S.overview ? !idle : swellMap.on) overview.swell(w,h,view,S.overview,moving);
      lipCaster.visible=lipMesh.visible=uniforms.face.value>1 && uniforms.lipAny.value>0 && uniforms.incidence.value.y>=.3;
      puffs.visible=uniforms.face.value>.35 && camera.position.lengthSq()<260*260;
      surf.spray.visible=uniforms.face.value>.25;
      uniforms.cloudSteps.value=budget<800000 ? 3 : 5;
      uniforms.pixelHeight.value=rows*finer[1];
      if (near>0) {
        const shadow=(1-smoothstep(camera.position.y,600,1200))*(1-cloudTransmission());
        uniforms.directSun.value=uniforms.skySun.value*(1-.88*shadow);
        uniforms.sceneTint.value[8].z*=1-.88*shadow;
        renderer.scope('people');
        ashore(coast,photo===beach ? texture : null,camera,Math.abs(Math.round(beach.x)),S.mode==='still' && S.stage ? behindCard : null);
        life.move(lineup,uniforms.clock.value,camera.position,camera.getWorldDirection(ahead));
        paddle(lineup);
        simplified(true);
        renderer.scope('waves');
        surf.update(beach.spot.id);
        windSea.update();
        stand(renderer);
        if (lineup.bases.length && uniforms.face.value>0) sweepSome();
        renderer.scope('shadows');
        followGround(focus,floor);
        castShadows();
      }
      if (near>0) { seaGrid.suit(camera.position.distanceTo(riderAt.set(focus.x,floor,focus.z))); layOut(); plumb(); }
      renderer.scope('mirror');
      reflectCoast(focus,floor,near);
      if (near>0) {
        const small=camera.position.y>10+.04*rows*camera.projectionMatrix.elements[5];
        simplified(small,true);
        lookUnder(share);
        simplified(small);
      }
      paint=()=>{
      renderer.scope('picture');
      const swung=shot.eye.distanceTo(camera.position), turned=shot.turn.angleTo(camera.quaternion);
      shot.turn.copy(camera.quaternion);
      film.begin(swung<1.e-3 && turned<1.e-4 && near===1 && moving,camera,share,finer);
      if (near>0 && near<1) {
        overview.detail.value=1;
        renderer.continues=true;
        renderer.render(scene,camera);
        renderer.continues=false;
        overview.detail.value=0;
        overview.opacityScale.value=1-near;
        renderer.autoClear=false;
        renderer.clearDepth();
        renderer.render(overview.region,camera);
        renderer.autoClear=true;
        overview.detail.value=near;
        overview.opacityScale.value=1;
      } else renderer.render(scene,camera);
      renderer.scope('finish');
      const ticked=uniforms.clock.value-shot.time;
      const keep=moving && !flight && ticked>0 && ticked<.06 ? .45*Math.exp(-ticked/.036)*Math.exp(-swung*9) : 0;
      shot.time=uniforms.clock.value;
      shot.eye.copy(camera.position);
      film.end(near*(1-overhead),uniforms.sceneTint.value[7].y,keep,uniforms.sceneTint.value[8].x,near===1 ? camera : null,uniforms.sceneTint.value,uniforms.directSun.value,2+1.6*uniforms.face.value,moving && (waterGroup.visible || preview) ? 1.5 : 0,take,.6*Math.min(3,uniforms.face.value),cover.visible ? .5+.5*covered.w : 0);
      camera.updateProjectionMatrix();
      if (veil.left>0) {
        veil.mesh.material.uniforms.strength.value=smoothstep(veil.left/veil.length,0,1);
        renderer.autoClear=false;
        renderer.render(veil.mesh,veil.eye);
        renderer.autoClear=true;
      }
      };
      paint();
      renderer.scope();
      if (!S.overview && (ms-told>400 || Math.abs(uniforms.clock.value-toldAt)>2)) { told=ms; toldAt=uniforms.clock.value; tellSet(); }
      if (!open && (!awaiting.size || ms-born>6000)) { reveal(); return; }
      if (coming || chores.length || search) work(search ? 7 : 4);
    }
    if (!frame && (dirty || search || (moving && (waterGroup.visible || preview)) || blending || flight || pulled() || easing || veil.left>0 || slides.length || view.r!==target || !open)) frame=requestAnimationFrame(render);
  }
  function invalidate() {
    dirty = true;
    if (!frame) frame = requestAnimationFrame(render);
  }
  const resize=new ResizeObserver(()=>{
    const fit=regional ? aerial() : null;
    maxRange=(fit?.r??wide())*1.18;
    if (fitted && fit) {
      if(flight) travel(fit);
      else view=fit;
      target=fit.r;
    }
    invalidate();
    if (open && Math.abs(canvas.width/Math.max(1,canvas.height)-canvas.clientWidth/Math.max(1,canvas.clientHeight))>.01) {
      cancelAnimationFrame(frame);
      render(performance.now());
    }
  });
  for(const el of [canvas,$('sceneTop').firstElementChild,$('readout')]) resize.observe(el);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    previous = 0;
    invalidate();
  }).observe(canvas);
  document.addEventListener('visibilitychange',()=>{ previous = 0; invalidate(); });
  function orbit(dx,dy) {
    steer();
    pull.yaw+=dx;
    if (dy) pull.pitch=clamp(view.pitch+pull.pitch+dy,Math.min(view.pitch,lowest()),Math.PI/2-.001)-view.pitch;
    invalidate();
  }
  function closest() {
    let nearest, metres=Infinity;
    for (const m of overview.locations) {
      const d=Math.hypot(view.x-m.x,view.z-m.z);
      if (d<metres) { nearest=m; metres=d; }
    }
    return {nearest,metres};
  }
  function follow() {
    if (regional!==S.overview) return;
    const {nearest,metres}=closest();
    manual=true;
    if (!S.overview && (target>1450 || Math.hypot(view.x-beach.x,view.z-beach.z)>740)) showRegion();
    if (S.overview && target<1250 && metres<420) {
      const h=at(nearest.spot.id);
      if (h[0]!=null && h[1]!=null) selectBeach(nearest.spot.id);
    }
    manual=false;
    if (S.overview) target=Math.max(target,Math.min(overview.minRange(view),Math.max(8,metres-740)));
  }
  function zoom(factor,clientX,clientY) {
    steer();
    haste=15;
    const before=target;
    target=clamp(target*factor,S.overview ? Math.min(target,overview.minRange(view)) : 8,maxRange);
    if (clientX!=null && !regional) {
      const rect=canvas.getBoundingClientRect(), eye=camera.position, ground=overview.project(view);
      const ray=new T.Vector3(2*(clientX-rect.left)/rect.width-1,1-2*(clientY-rect.top)/rect.height,.5).unproject(camera).sub(eye).normalize();
      const reach=Math.min(ray.y<-.004 ? eye.y/-ray.y : Infinity,2.5*view.r), c=Math.cos(bearing), s=Math.sin(bearing);
      const east=eye.x+reach*ray.x-ground.x, south=eye.z+reach*ray.z-ground.z, share=1-target/before;
      haul(share*(c*east-s*south),share*(s*east+c*south));
    } else if (clientX!=null && view.pitch>.35) {
      const rect=canvas.getBoundingClientRect();
      const u=(2*(clientX-rect.left)/rect.width-1)*camera.aspect;
      const v=1-2*(clientY-rect.top)/rect.height;
      const sin=Math.sin(view.pitch), cos=Math.cos(view.pitch);
      const span=r=>{
        const f=Math.tan(lens(r)*Math.PI/360);
        return r*f/Math.max(.25,sin-v*f*cos);
      };
      const distance=span(before)-span(target);
      const c=Math.cos(view.yaw), s=Math.sin(view.yaw);
      view.x=clamp(view.x+distance*(u*sin*c-v*s),-23000,26000);
      view.z=clamp(view.z-distance*(u*sin*s+v*c),-21000,18000);
    }
    follow();
    invalidate();
  }
  function pan(dx,dy) {
    steer();
    const scale=2*Math.tan(camera.fov*Math.PI/360)*view.r/canvas.clientHeight;
    const c=Math.cos(view.yaw), s=Math.sin(view.yaw);
    dy/=Math.max(.3,Math.sin(view.pitch));
    haul(-scale*(c*dx+s*dy),-scale*(c*dy-s*dx));
    follow();
    invalidate();
  }
  function haul(x,z) {
    let east=view.x+pull.x+x, south=view.z+pull.z+z;
    if (!regional) {
      const dx=east-beach.x, dz=south-beach.z, far=Math.hypot(dx,dz), most=Math.max(600,Math.hypot(view.x-beach.x,view.z-beach.z));
      if (far>most) { east=beach.x+dx*most/far; south=beach.z+dz*most/far; }
    }
    pull.x=clamp(east,-23000,26000)-view.x;
    pull.z=clamp(south,-21000,18000)-view.z;
  }
  const pointers = new Map();
  let tap, touchStart, dragOverview, spun=0;
  const pace={dx:0,dy:0,at:0,pan:false};
  const perPixel=()=>2.4/clamp(canvas.clientWidth,440,900);
  const gap = (a,b) => Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  const twist=.2;
  let wrung=0, twisting=false, resting=null;
  function press(e) {
    if (e.isPrimary) pointers.clear();
    if (!pointers.size) dragOverview=S.overview;
    pointers.set(e.pointerId,e);
    if (pointers.size>1) for (const id of pointers.keys()) canvas.setPointerCapture(id);
    else if (e.target===canvas) canvas.setPointerCapture(e.pointerId);
    letGo();
    wrung=0;
    twisting=false;
    resting=null;
    pace.dx=pace.dy=0;
    touchStart = e.pointerType==='touch' && e.isPrimary && pointers.size===1 && e.target===canvas ? e : null;
    if (!touchStart) tap=null;
  }
  function drag(e) {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    if (e.pointerType==='mouse' && !e.buttons) return lift(e);
    if (!canvas.hasPointerCapture(e.pointerId)) {
      if (pointers.size===1 && gap(e,last)<9) return;
      canvas.setPointerCapture(e.pointerId);
    }
    if (touchStart && gap(e,touchStart)>9) touchStart=tap=null;
    const dx = e.clientX-last.clientX, dy = e.clientY-last.clientY;
    pointers.set(e.pointerId,e);
    if (pointers.size>1) {
      const [one,two] = pointers.values();
      if (e!==one && e!==two) return;
      const other = e===one ? two : one;
      zoom(Math.max(5,gap(last,other))/Math.max(5,gap(e,other)),(last.clientX+other.clientX)/2,(last.clientY+other.clientY)/2);
      if (gap(e,other)>28) {
        const angle = p=>Math.atan2(p.clientY-other.clientY,p.clientX-other.clientX), by = angle(e)-angle(last), turn = Math.atan2(Math.sin(by),Math.cos(by));
        if (twisting) orbit(turn,0);
        else twisting=Math.abs(wrung+=turn)>twist;
      }
      pan(dx/2,dy/2);
      spun=e.timeStamp;
    } else {
      if (resting && gap(e,resting)<16) return;
      resting=null;
      const panning=dragOverview !== (e.shiftKey || e.buttons===2), span=Math.max(1,e.timeStamp-last.timeStamp), share=1-Math.exp(-span/30);
      pace.pan=panning;
      pace.at=e.timeStamp;
      pace.dx+=(dx/span-pace.dx)*share;
      pace.dy+=(dy/span-pace.dy)*share;
      if (panning) pan(dx,dy);
      else orbit(-dx*perPixel(),dy*.7*perPixel());
    }
  }
  function lift(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) {
      wrung=0;
      twisting=false;
      resting=pointers.size===1 ? [...pointers.values()][0] : null;
      return;
    }
    if (e.type!=='pointercancel' && !reduce.matches && e.timeStamp-pace.at<60 && e.timeStamp-spun>250 && Math.hypot(pace.dx,pace.dy)>.08) {
      const carry=1000/5.5;
      if (pace.pan) pan(pace.dx*carry,pace.dy*carry);
      else orbit(-pace.dx*carry*perPixel(),pace.dy*carry*.7*perPixel());
      loose=true;
    }
    pace.dx=pace.dy=0;
  }
  for (const el of [canvas,$('markers')]) {
    el.addEventListener('pointerdown',press);
    el.addEventListener('pointermove',drag);
    el.addEventListener('pointerup',lift);
    el.addEventListener('pointercancel',lift);
  }
  canvas.addEventListener('lostpointercapture',lift);
  canvas.oncontextmenu = e => e.preventDefault();
  function wheel(e) {
    e.preventDefault();
    const delta = e.deltaY*(e.deltaMode === 1 ? 16 : 1);
    zoom(Math.exp(clamp(delta*(e.ctrlKey ? .012 : .0022),-.5,.5)),e.clientX,e.clientY);
    if (!e.ctrlKey && e.deltaX) orbit(-e.deltaX*.003,0);
  }
  for (const el of [canvas,$('markers')]) el.addEventListener('wheel',wheel,{passive:false});
  function playLabel() {
    $('play').classList.toggle('paused',!moving);
    $('play').setAttribute('aria-label',moving ? 'Pause waves' : 'Play waves');
  }
  playLabel();
  let told=-Infinity, toldAt=0;
  function nextSet() {
    const {clock,omega,interval,setPlan}=uniforms;
    return nextSetTime(clock.value,2*Math.PI/omega.value,interval.value,setPlan.value);
  }
  function tellSet() {
    const wait=nextSet()+setApproach-uniforms.clock.value;
    const text=!Number.isFinite(wait) ? '' : wait<95 ? `${Math.max(10,10*Math.round(wait/10))} s` : `${Math.round(wait/60)} min`;
    for (const b of document.querySelectorAll('.onward')) if (b.dataset.wait!==text) b.dataset.wait=text;
  }
  $('nextSet').onclick = () => {
    clearTimeout(afterwards);
    if (!regional) hold(400);
    uniforms.clock.value=nextSet();
    moving=true;
    previous=0;
    playLabel();
    invalidate();
  };
  $('play').onclick = () => {
    moving=!moving;
    previous=0;
    playLabel();
    invalidate();
  };
  canvas.onkeydown = e => {
    if (e.key==='Home') { e.preventDefault(); resetCamera(); }
    if (e.key===' ' && (!S.overview || preview || swellMap.on)) {
      e.preventDefault();
      if (!e.repeat) $('play').click();
    }
    if (e.key === '+' || e.key === '=') zoom(1/1.3);
    if (e.key === '-') zoom(1.3);
    const move = {w:[0,36],s:[0,-36],a:[36,0],d:[-36,0]}[e.key.toLowerCase()];
    if (move) pan(...move);
    const delta = {ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key];
    if (delta) { e.preventDefault(); orbit(...delta); }
  };
  function home() { travel(homePose()); }
  const shots=new Map();
  const shotKey=(place=beach)=>[place.spot.id,S.day,S.mode,...Object.values(S.stage ?? {}).flatMap(v=>v && typeof v==='object' ? Object.values(v) : v)].join();
  // One camera per beach, day and layout (shotKey), so that another hour moves only the water.
  function homePose(place=beach,lateral=-coast.position.x,offset=coast.position.z) {
    const key=shotKey(place), bearing=place.spot.facing*Math.PI/180;
    let shot=shots.get(key);
    if (!shot) {
      const box=stageBox(), look=lookAt(place.spot.id,box.w>box.h), focal=box.h/2/Math.tan(closeFov(box.w/box.h)*Math.PI/360);
      const found=findShot(place.spot,look,box,focal);
      if (shots.size>30) shots.clear();
      shots.set(key,shot={look:found.look,...found.shot});
    }
    const x=shot.x+lateral, z=shot.z+29-offset, c=Math.cos(bearing), s=Math.sin(bearing);
    return {x:place.x+c*x-s*z,z:place.z+s*x+c*z,r:Math.hypot(shot.axis,shot.height),yaw:shot.look.turn-bearing,
            pitch:Math.atan2(shot.height,shot.axis),shift:S.mode==='still' ? shot.shift : .5,key,home:true};
  }
  $('toCoast').onclick = () => { if (S.overview) resetCamera(); else showRegion(); };
  function resetCamera() {
    if (regional) { fitted=true; travel(aerial()); }
    else home();
  }
  function approach(e) {
    if (target<=(regional ? 0 : 26)) return resetCamera();
    zoom(.45,e.clientX,e.clientY);
    loose=true;
    haste=5.5;
  }
  let touched=-Infinity;
  canvas.ondblclick = e => { if (e.timeStamp-touched>700) approach(e); };
  canvas.addEventListener('pointercancel',() => { touchStart=tap=null; });
  canvas.addEventListener('pointerup',e => {
    if (!touchStart || touchStart.pointerId!==e.pointerId || gap(e,touchStart)>9 || e.timeStamp-touchStart.timeStamp>300) {
      touchStart=tap=null;
      return;
    }
    touchStart=null;
    touched=e.timeStamp;
    if (tap && e.timeStamp-tap.timeStamp<320 && gap(e,tap)<22) {
      approach(e);
      tap = null;
    } else tap=e;
  });
  const radian=Math.PI/180, axis=new T.Vector3(), turnBy=new T.Quaternion();
  let asks=[], boards=[], onStage={since:0,pictures:0}, intermission=null, cast=null;
  function seenBy({eye,look}) {
    probe(asks);
    asks=[];
    const d=look.map((v,i)=>v-eye[i]), flat=Math.hypot(d[0],d[2]), far=Math.hypot(flat,d[1]), reach=clamp(d[1]<0 ? far*eye[1]/-d[1] : Infinity,8,90)/far;
    const c=Math.cos(bearing), s=Math.sin(bearing), x=eye[0]+d[0]*reach-coast.position.x, z=eye[2]+d[2]*reach+29-coast.position.z;
    const at={x:beach.x+c*x-s*z,z:beach.z+s*x+c*z}, run=Math.max(.5,flat*reach), up=eye[1]-Math.max(0,floorAt(at.x,at.z));
    return {...at,r:Math.max(2,Math.hypot(run,up)),yaw:Math.atan2(-d[0],-d[2])-bearing,pitch:clamp(Math.atan2(up,run),0,Math.PI/2-.001),shift:.5};
  }
  function aimAt({eye,look,lens,roll,pan,tilt,close,blind}) {
    through(blind);
    camera.position.set(...eye);
    camera.lookAt(...look);
    for (const [x,y,z,angle] of [[0,1,0,pan],[1,0,0,tilt],[0,0,1,roll]]) camera.quaternion.multiply(turnBy.setFromAxisAngle(axis.set(x,y,z),angle));
    camera.fov=Math.min(98,2/radian*Math.atan(Math.tan(.5*radian*lens)*clamp(1.6/camera.aspect,1,1.75)));
    if (close) camera.near=.09;
    sky.visible=true;
    camera.updateProjectionMatrix();
  }
  function answer([x,z,yaw]) {
    asks.push([x,z,yaw]);
    const off=f=>(f.asked[2]===0)===(yaw===0) ? Math.hypot(f.asked[0]-x,f.asked[1]-z) : Infinity;
    return felt().reduce((best,f)=>off(f)<(best ? off(best) : 4) ? f : best,null);
  }
  // Answers come a picture or more late: the board goes on as it moved between the last two.
  function boardAt(x,z,yaw) {
    const f=answer([x,z,yaw]);
    if (!f) return null;
    if (f!==boards[0]) boards=[f,boards[0]];
    const [a,b]=boards, past=b ? a.when-b.when : 0, on=past>0 && past<.2 ? Math.min(2,Math.max(0,uniforms.clock.value-a.when)/past) : 0;
    const from=(g,k)=>[g[k][0]-g.asked[0],g[k][1],g[k][2]-g.asked[1]];
    const [bow,tail,middle]=['bow','tail','middle'].map(k=>from(a,k).map((v,i)=>v+(on && on*(v-from(b,k)[i]))));
    return {bow,tail,middle};
  }
  // The drawn water stands up to 3 m beside the place asked about: take a row of answers and read the height between them.
  function waterOver(x,z) {
    const from=z+bendAt(uniforms.bay.value,uniforms.halfWidth.value,x), row=[-1.25,1,3.25].map(d=>answer([x,from+d,0]));
    if (!row.every(Boolean)) return null;
    const line=row.flatMap(f=>[f.tail,f.middle,f.bow]), heights=[];
    line.slice(1).forEach((b,i)=>{ const a=line[i], t=(z-a[2])/(b[2]-a[2]); if (t>=0 && t<=1) heights.push(lerp(a[1],b[1],t)); });
    return heights.length ? Math.min(...heights) : row[1].middle[1];
  }
  const landAt=(x,z)=>{ const y=coast.geometry.userData.height(x-coast.position.x,z-coast.position.z)-uniforms.tide.value; return Number.isFinite(y) ? y : -9; };
  function places() {
    const sit=lineup.bases.filter(b=>!b.pupil).map(b=>[b.x,riderZ(uniforms,b.x,b.z)]), near=([x,z])=>sit.filter(([u,v])=>Math.hypot(u-x,v-z)<11);
    const pack=sit.map(near).sort((a,b)=>b.length-a.length)[0] ?? [[0,-38]], mean=k=>pack.reduce((sum,p)=>sum+p[k],0)/pack.length;
    const middle={x:clamp(mean(0),-60,60),z:-29};
    return {middle,pack:{x:mean(0),z:mean(1)},seats:sit,
      lookout(side) {
        let best=null;
        for (let x=-260;x<=260;x+=10) for (let z=-120;z<=260;z+=10) {
          const y=landAt(x,z), far=Math.hypot(x-middle.x,z-middle.z);
          if (y<9 || far<70 || far>330) continue;
          let free=true;
          for (let u=.05;free && u<.9;u+=.05) free=landAt(x+u*(middle.x-x),z+u*(middle.z-z))<(1-u)*(y+2)+u*1.5-.6;
          const score=Math.min(38,y)/38-Math.abs(far-170)/170+.9*Math.abs(x-middle.x)/far+.25*Math.sign(x-middle.x)*side;
          if (free && (!best || score>best.score)) best={x,y,z,score};
        }
        return best;
      },
      sand(aside) {
        const x=middle.x+aside;
        for (let z=-20;z<220;z+=2) if (landAt(x,z)>.35 && landAt(x,z+5)>.35) return landAt(x,z+4)<4 ? {x,y:landAt(x,z+4),z:z+4} : null;
        return null;
      }};
  }
  // When the lip of a wave is halfway down, every 3 m along its crest, where it throws: {x, time, height}.
  function throwsAlong(wave) {
    const front=[], crest=wave*2*Math.PI/uniforms.omega.value+2;
    for (let x=-90;x<=90;x+=3) {
      let time=front.at(-1)?.time ?? crest, lip=null;
      for (let i=0;i<4;i++) {
        lip=throwAt(x,wave,time);
        if (!lip || Math.abs(lip.t-.63)<.02) break;
        time+=(.63-lip.t)*lipTime(lip.P)*Math.sqrt(Math.max(.1,lip.H)/9.81);
      }
      if (lip && lip.w>.5 && Math.abs(lip.t-.63)<.1) front.push({x,time,height:lip.H});
    }
    return front;
  }
  const cinema=direct({
    uniforms,hold,ground:landAt,
    prepare:id=>prepare(overview.locations.find(m=>m.spot.id===id).spot),
    curtain:shut=>$('cinema').classList.toggle('shut',shut),
    announce(name) { const title=$('filmed'); title.textContent=name; title.getAnimations().forEach(a=>{ a.cancel(); a.play(); }); },
    nextWave:()=>nextSet()+setApproach,
    water:waterOver,
    // paddle() tells the rides the ground and the peaks of the beach the film has just come to.
    rides() {
      paddle(lineup);
      return ridesOf(lineup,20,900);
    },
    // Of the waves of a quarter of an hour those that throw: the ones asked for and the six tallest others.
    throwing(asked) {
      const period=2*Math.PI/uniforms.omega.value, waves=[], tall=wave=>throwAt(0,wave,wave*period+2)?.H ?? 0;
      for (let wave=Math.ceil(20/period);wave*period<900;wave++) if (throwsAt(uniforms,wave)) waves.push(wave);
      const others=waves.filter(w=>!asked.includes(w)).map(w=>[tall(w),w]).sort((a,b)=>b[0]-a[0]).slice(0,6).map(o=>o[1]);
      return [...waves.filter(w=>asked.includes(w)),...others].map(wave=>({wave,front:throwsAlong(wave)})).filter(w=>w.front.length);
    },
    // The crest of a wave at a place along the beach: where it stands, the height of its face and how white it is.
    crest(x,time,wave) {
      const {d,steep,white}=crestAt(x,time,wave);
      return {z:riderZ(uniforms,x,-d),height:steep,white};
    },
    // Where everybody in the water is at a moment. Null for who is on land.
    people(time) {
      const kept=uniforms.clock.value;
      uniforms.clock.value=time;
      paddle(lineup);
      uniforms.clock.value=kept;
      return lineup.people.map(p=>p.ashore ? null : [p.x,riderZ(uniforms,p.x,p.z)]);
    },
    // `ahead`: for a plan, without asking for the water under him.
    surfer(ride,t,ahead) {
      const s=aboard(ride,t), f=ahead ? null : boardAt(s.x,s.z,s.yaw), lie=f ? f.bow.map((v,i)=>v-f.tail[i]) : [Math.sin(s.yaw),0,Math.cos(s.yaw)];
      const fore=new T.Vector3(...lie).normalize(), side=new T.Vector3(0,1,0).cross(fore).normalize(), up=fore.clone().cross(side);
      const at=new T.Vector3(s.x,0,riderZ(uniforms,s.x,s.z));
      if (f) at.set(s.x+f.middle[0],f.middle[1],s.z+f.middle[2]);
      // The head as the riders' vertex shader places it.
      const nose=fore.clone().setY(fore.y+s.pitch).normalize(), over=nose.clone().cross(side), sag=f ? Math.max(0,f.middle.reduce((sum,v,i)=>sum+(.5*(f.bow[i]+f.tail[i])-v)*over.getComponent(i),0)) : 0;
      const head=at.clone().addScaledVector(side,s.head.x).addScaledVector(over,s.head.y+sag).addScaledVector(nose,s.head.z).toArray();
      return {...s,head,x:at.x,y:f ? at.y : null,z:at.z,fore:fore.toArray(),on:(a,b,c)=>at.clone().addScaledVector(side,a).addScaledVector(up,b).addScaledVector(fore,c).toArray()};
    },
    go(id,height,period,light) {
      const {spot}=overview.locations.find(m=>m.spot.id===id), pick=reelHour(D.days,D.hours,spot,light), {day,hour}=S;
      Object.assign(S,{day:pick.day,hour:pick.hour});
      const h=[...at(id)];
      h[0]=height; h[1]=9; h[3]=(spot.facing+180)%360; h[5]=period; h[9]=.08;
      cast=[26];
      show(h,spot);
      cast=null;
      Object.assign(S,{day,hour});
      rest({...view});
      handover=1;
      onStage={since:performance.now(),pictures:0};
      return {name:spot.name,...places()};
    },
    settled:()=>onStage.pictures++>8 && !linking && photo===beach || performance.now()-onStage.since>4000
  });
  function screening(on) {
    if (on===cinema.on || on && !open) return;
    if (on) {
      intermission={overview:S.overview,moving};
      S.overview=false;
      moving=true;
      steer();
      cinema.start(latest.spot.id,reduce.matches);
    } else {
      cinema.stop();
      probe([]);
      through(null);
      S.overview=intermission.overview;
      moving=intermission.moving;
      asked=null;
      show(latest.h,latest.spot);
      if (!S.overview) rest(homePose());
    }
    playLabel();
    invalidate();
  }
  function ridden() {
    paddle(lineup);
    return lineup.riders.some(r=>!r.wipe && r.t>0 && r.ride-r.t>3 && shoulderOf(r).ahead>.5);
  }
  const riding=({wave,right})=>lineup.riders.find(o=>o.wave===wave && o.right===right);
  // The clock time to open on: the best ride, or a throwing lip, in the free part of the picture. In slices: the scene
  // goes on between them, so its clock is put back for each.
  function* bestWave() {
    const {clock,omega,interval,setPlan,setHeights,face}=uniforms, period=2*Math.PI/omega.value, plan=setPlan.value;
    let running=clock.value;
    const pause=function*() { clock.value=running; yield; running=clock.value; };
    const at=function*(time,asPlanned) { do yield* pause(); while(!planned(lineup,time,2)); clock.value=time; paddle(lineup,asPlanned); };
    const shot=shots.get(heading().key), box=stageBox();
    const rises=clamp(1.2-.5*face.value,-1.2,1);
    const offers=[];
    const offer=(score,time,wave,rider)=>{ offers.push({score,time,wave,rider}); };
    const far=!!shot?.near && 2*shot.head/box.h<.06;
    for (let set=0;set<(plan[20] ? 10 : 1);set++) for (let i=0;i<(plan[20] ? plan[2*set+1]-plan[2*set]+1 : 3) && i<4;i++) {
      const wave=(plan[20] ? plan[2*set] : 0)+i, time=wave*period+2;
      const height=groupHeight(wave*period,omega.value,interval.value,plan,setHeights.value,1,1);
      yield* at(time+1,true);
      const riders=lineup.riders.filter(r=>r.t>-1 && r.t<r.ride).map(r=>({...r,zero:clock.value-r.t}));
      offer(3*height-(far ? 0 : .6*i)-20-(riders.length ? 5 : 0)+(throwsAt(uniforms,wave) ? 6*height+(far ? 0 : .6*i) : 0),time+(moving ? rises : peelTime),wave);
      for (const r of riders) {
        if (r.wipe) continue;
        let score=3*height-(far ? 0 : .8*i)-(riders.some(o=>o.wipe) ? 1.5 : 0), from=0, last=0, green=0;
        for (const t of rideTimes) if (t<r.ride-.2) {
          yield* at(r.zero+t,true);
          const now=riding(r);
          if (!now) break;
          const {ahead,behind,gone}=shoulderOf(now);
          score+=3.2*ahead+.5*behind-1.2*gone;
          if (t<3) green+=ahead/3;
          for (const other of lineup.riders) if (other!==now && other.t>0 && other.t<other.ride) score-=shoulderOf(other).ahead<.3 ? .4 : .2;
          if (!shot?.near || !box) continue;
          const [x,y,nearer]=inShot(shot,box,now.x,.9,riderZ(uniforms,now.x,now.z));
          score+=.8*Math.min(1,nearer-1);
          const metre=shot.head*nearer, gap=Math.min(4,...lineup.people.filter(p=>Math.hypot(p.x-now.x,p.z-now.z)>.7).map(p=>{
            const [u,v]=inShot(shot,box,p.x,.9,riderZ(uniforms,p.x,p.z));
            return Math.hypot(u-x,v-y)/metre;
          }));
          score-=2*(1-gap/4);
          if (x<box.left || x>box.right || y>box.bottom || box.corner && x>box.corner.left && y>box.corner.top) score-=2;
          from||=nearer;
          last=nearer;
        }
        if (last>from) score+=2.5;
        if (r.height<.9 && green<.7) continue;
        offer(score,r.zero+(moving ? .3 : Math.min(1.4,.45*r.ride)),wave,r);
      }
    }
    const stillRides=function*(r) { yield* at(r.zero+.5*r.ride); return !!riding(r); };
    let best={score:-Infinity,time:0};
    offers.sort((a,b)=>b.score-a.score);
    let ridden=0, alone=0;
    const free=new Map();
    for (const o of offers) {
      let {score,time}=o;
      if (throwsAt(uniforms,o.wave) && (o.rider ? ridden++<3 : alone++<3)) {
        if (!free.has(o.wave)) { const t=yield* throwMoment({wave:o.wave},pause,at); free.set(o.wave,t==null ? null : {time:t,seen:throwSeen(o.wave,t)}); }
        let seen=0;
        const own=o.rider ? yield* throwMoment(o,pause,at) : undefined, loose=free.get(o.wave);
        if (own!=null) { time=own; seen=throwSeen(o.wave,own); }
        if (loose && loose.seen>seen) ({time,seen}=loose);
        score+=40*seen;
      }
      if (score>best.score+1e-6 && (!o.rider || (yield* stillRides(o.rider)))) best={...o,score,time};
    }
    if (best.wave!=null) best.time=yield* breakingMoment(best,at);
    clock.value=running;
    return best.time;
  }
  function* breakingMoment({wave,time,rider},at) {
    const {clock}=uniforms, early=moving ? .5 : 0, throws=throwsAt(uniforms,wave), shot=shots.get(heading().key), box=stageBox();
    const seen=(x,z)=>{
      if (!shot?.near) return true;
      const [u,v]=inShot(shot,box,x,.9,riderZ(uniforms,x,z));
      return u>=box.left && u<=box.right && v>=0 && v<=box.bottom;
    };
    const small=!rider && uniforms.face.value<1.2, most=small ? .85 : .3, over=small ? .95 : .7;
    let pick=null;
    for (let after=0;after<=3.5;after+=.25) {
      const d=time-early+after;
      yield* at(d);
      const white=whiteSeen(wave,d);
      let score=2*smooth01((white-.04)/(most-.04))-2*smooth01((white-over)/.25)-.1*after+(throws ? 1.5*throwSeen(wave,d) : 0);
      if (rider) {
        const now=riding(rider);
        score+=now && !now.wipe && now.t<now.ride && shoulderOf(now).ahead>.5 && seen(now.x,now.z) ? 1 : -1;
      } else score+=lineup.people.some(p=>!p.ashore && seen(p.x,p.z)) ? .5 : 0;
      if (!pick || score>pick.score+1e-6) pick={score,time:d+early};
    }
    return pick.time;
  }
  function whiteSeen(wave,time) {
    let white=0, all=0;
    for (let x=-96;x<=96;x+=4) {
      const crest=crestAt(x,time,wave);
      if (crest.height<.3*uniforms.face.value) continue;
      const {size,inside}=lipInShot(x,time,wave,crest.height);
      if (inside) { white+=size*crest.white; all+=size; }
    }
    return all ? white/all : 0;
  }
  function stageBox() {
    return S.stage ?? {w:canvas.clientWidth,h:canvas.clientHeight,left:16,right:canvas.clientWidth-16,roof:0,bottom:.8*canvas.clientHeight};
  }
  function lipInShot(x,time,wave,H) {
    const shot=shots.get(heading().key), box=stageBox();
    if (!shot?.near) return {size:H/uniforms.face.value,inside:true,middle:true,off:Math.abs(x)/24};
    const [u,v,nearer]=inShot(shot,box,x,.9,riderZ(uniforms,x,-crestAt(x,time,wave).d)), inside=u>=box.left && u<=box.right && v>=0 && v<=box.bottom;
    return {size:H/uniforms.face.value*nearer,inside,middle:inside && Math.abs(u-box.w/2)<=box.w/3,off:Math.abs(u-box.w/2)/(box.w/2)+(inside ? 0 : 1)};
  }
  function peels(x,wave,time,lip) {
    let apart=0;
    for (const q of [-6,6]) {
      const o=throwAt(x+q,wave,time);
      apart=Math.max(apart,!o || o.w<.5 ? 1 : Math.abs(o.t-lip.t));
    }
    return smoothstep(apart,.25,.6);
  }
  function throwSeen(wave,time) {
    let seen=0;
    for (let x=-96;x<=96;x+=6) {
      const lip=throwAt(x,wave,time);
      if (!lip || lip.w<.5 || lip.t<.3 || lip.t>1.1) continue;
      const {size,inside,middle}=lipInShot(x,time,wave,lip.H);
      if (inside) seen=Math.max(seen,lip.w*smoothstep(size,.3,1.6)*(middle ? 1 : 1/3)*peels(x,wave,time,lip));
    }
    return seen;
  }
  function* throwMoment({wave,rider},pause,at) {
    const {clock}=uniforms, half=.63;
    if (rider) {
      let pick=null;
      for (let t=.15;t<Math.min(rider.ride-.3,4.5);t+=.1) {
        yield* at(rider.zero+t);
        const now=riding(rider);
        if (!now || now.wipe) continue;
        const way=now.right ? 1 : -1, here=throwAt(now.x,wave,clock.value);
        if (shoulderOf(now).ahead<.5 || here && here.w>.2 && here.t>.15) continue;
        for (const gap of [1.5,3,4.5]) {
          const lip=throwAt(now.x-way*gap,wave,clock.value);
          if (!lip || lip.w<.5) continue;
          const miss=Math.abs(lip.t-half)+.03*gap;
          if (!pick || miss<pick.miss) pick={miss,time:clock.value};
        }
      }
      return pick && pick.miss<.3 ? pick.time : undefined;
    }
    const crest=wave*2*Math.PI/uniforms.omega.value+2;
    let pick=null;
    for (let x=-96;x<=96;x+=6) {
      yield* pause();
      let b=null;
      for (let dt=-16;dt<=8;dt++) { const l=throwAt(x,wave,crest+dt); if (!l) break; if (l.t>=half) { b=dt; break; } }
      if (b==null || b===-16) continue;
      let a=b-1;
      for (let k=0;k<5;k++) { const m=(a+b)/2, l=throwAt(x,wave,crest+m); if (l && l.t>=half) b=m; else a=m; }
      const time=crest+b, lip=throwAt(x,wave,time);
      if (!lip || lip.w<.5) continue;
      const {size,off}=lipInShot(x,time,wave,lip.H);
      let beside=0;
      for (const q of [-6,-3,3,6]) { const o=throwAt(x+q,wave,time); if (o && o.w>.5 && o.t>.26) beside++; }
      let ahead=0;
      for (let q=-30;q<=30;q+=3) if (q) { const o=throwAt(x+q,wave,time); if (o && o.w>.5 && o.t<.26 && o.t>-8) ahead+=3; }
      const miss=.5*off-.05*beside-.6*smoothstep(size,.3,1.6)-.4*peels(x,wave,time,lip)-.3*smoothstep(ahead,0,18);
      if (!pick || miss<pick.miss) pick={miss,time};
    }
    return pick?.time;
  }
  function behindCard(x,y,z) {
    feet.set(x,y,z).project(camera);
    return feet.z<1 && (1-feet.y)/2*S.stage.h>S.stage.bottom;
  }
  function inShot(shot,{w,h},x,y,z) {
    const {axis,height,look}=shot, s=Math.sin(look.turn), c=Math.cos(look.turn), focal=h/2/Math.tan(closeFov(w/h)*Math.PI/360);
    const far=axis+s*(shot.x-x)+c*(shot.z-z), pitch=Math.atan2(height,axis), depth=far*Math.cos(pitch)+(height-y)*Math.sin(pitch);
    return [w/2+focal*(c*(x-shot.x)-s*(z-shot.z))/depth,shot.shift*h+focal*((height-y)*Math.cos(pitch)-far*Math.sin(pitch))/depth,axis/far];
  }
  // Applies beach and hour. h[0] face in m, h[1] wind in km/h, h[3] wind from in degrees, h[5] period in s.
  function show(h, spot, flying) {
    const reel=new URLSearchParams(location.hash.split('?')[1]).get('reel')?.split(',').map(Number);
    if (reel) { h=[...h]; h[0]=reel[0]; h[1]=9; h[3]=(spot.facing+180)%360; h[5]=reel[1]; h[9]=.08; cast=[26]; }
    const changed=regional!==S.overview, other=!S.overview && beach?.spot!==spot;
    const seen=open && !flying && !regional && !S.overview && !!coast && staged===S.mode;
    const length=seen ? other || reduce.matches ? 250 : performance.now()-lastShow<400 ? 220 : 800 : 0;
    if (seen && !flight) hold(length);
    lastShow=performance.now();
    clearTimeout(afterwards);
    const hour=S.day+','+S.hour, anew=hour!==shownHour;
    shownHour=hour;
    const before=length && !other ? lights.map(x=>copied(x.value)) : null;
    easing=null;
    regional=S.overview;
    const sceneBearing=regional ? bearing : spot.facing*Math.PI/180;
    const [azimuth,altitude]=day().solar[spot.id][S.hour];
    const sun=azimuth*Math.PI/180-sceneBearing, elevation=altitude*Math.PI/180;
    uniforms.sunDir.value.set(Math.sin(sun)*Math.cos(elevation),Math.sin(elevation),-Math.cos(sun)*Math.cos(elevation));
    const code=day().sky?.[spot.id]?.[S.hour];
    const diffuse=diffuseSky(code);
    // -1 draws no clouds. WMO 0 to 3 are classes, not cloud fractions. No code means scattered clouds.
    uniforms.cloudBias.value=diffuse ? .29 : code===0 ? -1 : code===1 ? -.1 : 0;
    uniforms.skySun.value=uniforms.directSun.value=directLight(T,altitude,diffuse);
    assign({value:localTint},hourLight(T,altitude,D.hours[S.hour]<13,code>=45 ? .3 : diffuse ? .85 : 1,code===0 || code===1 ? 1 : 0));
    if (diffuse) localTint[6].multiplyScalar(1.03);
    localTint[8].set(diffuse ? 1 : 0,Math.sin(elevation),diffuse ? 0 : uniforms.skySun.value*.063/(Math.max(0,Math.sin(elevation))+.176)*(.025+.975*T.MathUtils.smoothstep(altitude,12,30)));
    localTint[7].set(Math.sin(sun),localTint[7].y,-Math.cos(sun));
    const from=(h[3]??0)*Math.PI/180-sceneBearing;
    const metres=h[3]==null ? 0 : (h[1]??0)/3.6;
    uniforms.windVelocity.value.set(-Math.sin(from)*metres,Math.cos(from)*metres);
    shot.time=-Infinity;
    if (before && !regional) glideLight(before,length);
    if (regional) {
      if (changed && !manual) resetCamera();
      invalidate();
      return;
    }
    fitted=false;
    mirroredTime=-Infinity;
    const fresh=beach?.spot!==spot, first=!coast;
    if (fresh) {
      const next=coming?.spot===spot ? coming : {spot,job:build(spot)};
      coming=null;
      if (!next.land) { Object.assign(next,complete(next.job)); link(next.land); }
      calm=performance.now()+1800;
      if (coast) {
        reflected.remove(coast);
        coast.traverse(o=>{o.geometry.dispose();o.material.dispose()});
        uniforms.rockBed.value.dispose();
      }
      beach=overview.locations.find(m=>m.spot===spot);
      bearing=spot.facing*Math.PI/180;
      coast=next.land;
      uniforms.rockBed.value=next.rockBed;
      uniforms.reef.value.copy(next.reef);
      if (next.photo) develop(beach,next.photo);
      else if (next.photo===undefined && flying) wanted=beach;
      const bed=coast.geometry.attributes.position;
      for (let i=0;i<survey.n*survey.n;i++) {
        bottom.image.data[2*i]=clamp(Math.round(10*bed.getY(i))+180,0,255);
        bottom.image.data[2*i+1]=0;
      }
      for (const i of survey.unrocked[spot.id]) bottom.image.data[2*i+1]=255;
      bottom.needsUpdate=true;
      reflected.add(coast);
    }
    const last=first || fresh ? null : {period:2*Math.PI/uniforms.omega.value,interval:uniforms.interval.value,plan:uniforms.setPlan.value};
    const period = h[5] || 8;
    uniforms.tide.value = day().sea[S.hour];
    coast.material.uniforms.recentHigh.value=day().recentHigh[S.hour];
    groundDirty=true;
    const section=breakFrame(spot), lateral=section.lateral??0;
    const crossing = breakContour(section,uniforms.tide.value,h[0],uniforms.bay.value);
    const width = crossing?.width ?? 0;
    const [degrees,spread] = day().incidence[spot.id][S.hour] ?? [0,0];
    const theta = degrees*Math.PI/180, normal = Math.cos(theta), arc = uniforms.bay.value;
    uniforms.straighten.value=straightenSpan(arc,width);
    const tangent = bankTangent(arc,width);
    uniforms.bankSlope.value=tangent;
    uniforms.incidence.value.set(Math.sin(theta)+normal*tangent,normal,.2+.8*clamp(spread/15,0,1));
    uniforms.sectionBands.value=sectionBandsFor(spot,Math.sin(theta)+normal*tangent,normal);
    const offset = crossing?.offset ?? offshoreDistance(section,uniforms.tide.value,h[0]);
    if (!fresh && !changed) {
      const delta=offset-coast.position.z;
      if (!flight) nudge({x:Math.sin(bearing)*delta,z:-Math.cos(bearing)*delta});
    }
    uniforms.lateral.value=lateral;
    uniforms.reef.value.x-=lateral+coast.position.x;
    coast.position.x=-lateral;
    uniforms.reef.value.y += offset-coast.position.z;
    coast.position.z = offset;
    // Scene to survey texture, for plumb() and the shaders: cos, sin, z offset, 1 / width in metres.
    uniforms.bedFrame.value.set(Math.cos(bearing),Math.sin(bearing),29-offset,1/(survey.n*survey.cell_m));
    const crowd=cast ?? (day().light.includes(D.hours[S.hour]) ? day().crowd?.[spot.id]?.[S.hour] : null);
    overview.anchor(spot,offset,lateral);
    if ((fresh || changed) && !manual) {
      uniforms.clock.value=0;
      if (flying && fresh && flight) {
        aim(homePose());
      } else home();
    }
    if (!fresh && !changed && heading().home) {
      if (flight) aim(homePose());
      else if (outdated() && length) rest(homePose());
      else if (outdated()) aim(homePose());
    }
    setTrains(uniforms,section,offset,width,arc,h,period,uniforms.tide.value);
    if (last && !changed) uniforms.clock.value=sameWave(uniforms.clock.value,last,{period,interval:uniforms.interval.value,plan:uniforms.setPlan.value});
    if ((S.mode==='still' || !open) && (fresh || changed) && !flying && !manual) { rest(homePose()); handover=1; overview.detail.value=1; }
    const k=uniforms.k.value, kh=k*Math.max(.2,h[0]/.78);
    uniforms.excursion.value = .5*h[0]/Math.tanh(kh);
    lineup=placeLineup(section,offset,width,arc,uniforms.tide.value,h[0],period,crowd,k,uniforms.excursion.value,altitude<-.83,lessonsAt(spot,h[0],lateral));
    const {ground}=coast.geometry.userData, water=uniforms.tide.value;
    lineup.level=(x,z)=>ground(x+lateral,z-offset)-water;
    if (altitude<-.83) {
      lineup.limit=0;
      lineup.others=[];
      lineup.bases.length=Math.min(1,lineup.bases.length);
      if (lineup.bases.length) lineup.bases[0].chase=0;
    } else planTrips(lineup,{access:survey.access?.[spot.id],offset,lateral,level:lineup.level,bend:x=>bendAt(arc,width,x),laneDepth});
    life.settle(survey.access?.[spot.id],{offset,lateral,level:lineup.level,crowd:crowd?.[0],crew:lineup.crew,
      descent:coast.geometry.userData.streets?.descent,paved:(x,z)=>!!coast.geometry.userData.paved?.(x+lateral,z-offset)});
    uniforms.wind.value = Math.min(1,h[1]/35);
    uniforms.alongshore.value = day().current?.[spot.id]?.[S.hour]?.[0] ?? day().breaker?.[spot.id]?.[S.hour]?.[1] ?? 0;
    const profiles=traceProfiles(section,offset,width,arc,uniforms.tide.value,h[0],uniforms.closing.value,profileHeight.image.data,profileRoller.image.data,edgeProfile.image.data,k);
    // The slow rest of show(): in slices during a flight (work()), otherwise at once.
    function* finishing() {
      yield* profiles;
      edgeProfile.needsUpdate=true;
      profileHeight.needsUpdate=profileRoller.needsUpdate=true;
      const still=S.mode==='still', wide=S.mode==='full' && !cinema.on && !S.overview && !flying && !flight && anew && !fresh && !changed;
      if ((still || wide) && !manual) {
        // With the scene in view the picture goes on until the wave is found, and fades over to it. A flight lands on it.
        const later=function*() {
          const start=yield* bestWave();
          if (flight) flight.landing=start; else if (open) hold(400);
          opens=uniforms.clock.value=start;
        };
        if (length===220 && !fresh && !changed && !flight) afterwards=setTimeout(()=>{
          if (S.overview || flight || beach?.spot!==spot || still && ridden()) return;
          search=later();
          invalidate();
        },450);
        else if (wide || fresh || changed || flight || !ridden()) {
          if (open) search=later(); else complete(later());
        } else if (flight) flight.landing=uniforms.clock.value;
      }
      opens=uniforms.clock.value;
      if (!flying) return;
      for (const map of [bottom,uniforms.rockBed.value,edgeProfile,profileHeight,profileRoller,...texture ? [texture] : []]) { yield; renderer.initTexture(map); }
      yield;
      castGround();
      yield;
      ashore.plan(coast,photo===beach ? texture : null);
      yield;
      paddle(lineup);
      yield;
      const culled=[];
      coast.traverse(o=>{ culled.push([o,o.frustumCulled]); o.frustumCulled=false; });
      if (!linking) {
        film.begin();
        renderer.render(coast,camera);
        renderer.setRenderTarget(null);
        mirroredTime=-Infinity;
      }
      for (const [o,was] of culled) o.frustumCulled=was;
    }
    chores.length=0;
    search=null;
    if (flying) chores.push(finishing());
    else complete(finishing());
    invalidate();
  }
  let asked, row, staged, latest;
  const scenery=(h, spot) => {
    latest={h,spot};
    if (cinema.on) return;
    const flying=open && visible && !S.overview && !manual && !reduce.matches && (S.mode==='still' ? !!beach : regional);
    if (flying && beach?.spot!==spot) return depart(h,spot);
    const back=flying && !!waiting;
    waiting=null;
    const key=[spot.id,S.day,S.hour,S.mode,S.overview,regional].join();
    if (key===asked && h===row && !back) {
      if (!regional && !S.overview && heading().home && outdated()) aim(homePose());
      return invalidate();
    }
    show(h,spot,back);
    asked=[spot.id,S.day,S.hour,S.mode,S.overview,regional].join();
    staged=S.mode;
    row=h;
  };
  scenery.cinema=screening;
  scenery.flying=()=>!!flight && visible && !document.hidden;
  // Passes with the target each draws into. Linked early, or the first picture has to wait for them.
  const offscreen=[[veil.mesh,null],...film.passes,...maps.parts,...riderParts,[casters,groundShadow.target],[swellCaster,swellShadow.target],[riders,riderShadow.target],[riders,riderView]];
  linked([scene,sky,...offscreen],()=>{});
  return scenery;
}
export {atmosphere, landLight, maxCrew, oceanScene};
