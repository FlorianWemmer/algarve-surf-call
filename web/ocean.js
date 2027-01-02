// Local surf-zone illustration. Metres, seconds, +z toward shore.
// Solve the linear dispersion relation at an illustrative breaking depth.
// See research/sea_preview.md for the assumptions behind the scene.
function waveNumber(period, height) {
  const omega = 2 * Math.PI / period, depth = Math.max(.2, height / .78);
  let k = omega / Math.sqrt(9.81 * depth);
  for (let i = 0; i < 6; i++) {
    const t = Math.tanh(k * depth);
    k -= (k * t - omega * omega / 9.81) / (t + k * depth * (1 - t * t));
  }
  return k;
}

// Ten illustrative sets, with starts rounded to actual crests. Stratify
// the middle 80% of waits on a shifted exponential between the model's
// 10th and 90th percentiles. Close the cycle at the predicted mean.
function setPlan(period,rhythm) {
  const plan=new Float32Array(22);
  if (!(rhythm?.[1]>0 && rhythm[2]>rhythm[1] && rhythm[3]>=2)) return plan;
  const [mean,lo,hi,waves]=rhythm;
  const cycle=Math.round(600*mean/period);
  if (cycle<70) return plan;
  const extra=Math.round(10*(waves-2));
  // The model chains large neighbours geometrically. Fold the upper
  // tail into four crests and distribute the rest to retain the mean.
  const four=Math.round(10*(1-1/(waves-1))**2);
  const ranks=[4,0,7,3,9,2,6,8,1,5];
  let elapsed=0;
  for(let i=0;i<10;i++){
    const rank=(2+7*i)%10;
    const count=rank<four ? 4 : rank<extra-four ? 3 : 2;
    const p=(ranks[i]+.5)/10;
    elapsed+=60*(lo+(hi-lo)*Math.log(.9/(1-p))/Math.log(9))/period;
    // Leave at least three intervening crests as in sets.py.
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
// Return the enclosing crest boundaries and the ordinal of the next set.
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
// Sample sets.py's Forristall tail conditional on a set crest (>=85%).
// Stratify over the whole cycle. A fixed shuffle keeps the same waves
// after a seek, a change of camera or a switch to the shorter payload.
function setHeights(plan) {
  const heights=new Float32Array(40);
  if (!plan[20]) return heights;
  const order=[];
  let seed=14;
  for (let i=0;i<40;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const start=2*Math.floor(i/4);
    if(i%4<=plan[start+1]-plan[start]) order.push({i,seed});
  }
  order.sort((a,b)=>a.seed-b.seed);
  const tail=Math.exp(-2.263*(1.27*.85**1.25)**2.126);
  order.forEach(({i},rank)=>{
    const share=tail*(rank+.5)/order.length;
    heights[i]=((-Math.log(share)/2.263)**(1/2.126)/1.27)**.8;
  });
  // A set builds and fades: of two the bigger comes first, of three or four the second is the biggest. So when the
  // biggest breaks, the next one already stands up behind it, nearly as high, a wavelength out. Only the order within
  // each set changes, never its waves, its start or its count.
  for (let i=0;i<10;i++) {
    const count=plan[2*i+1]-plan[2*i]+1, set=Array.from(heights.subarray(4*i,4*i+count)).sort((a,b)=>b-a);
    (count===2 ? [0,1] : count===3 ? [1,0,2] : [2,0,1,3]).forEach((r,j)=>heights[4*i+j]=set[r]);
  }
  return heights;
}
// The waves between the sets, one by one, as sets.py counts them: Forristall's heights below the set line (.85 of the
// face), so about half stay under half the face and a sixth under .3. They were all .52 to .84 of the face, as if the
// lull were one long set (wavecheck, 31 Dec 2026). Those above half the face are stretched from .5 so that their mean,
// .649 in Forristall's draw, becomes the forecast's smaller waves (lull), but none goes past .78: next to a set it
// would count as one more set wave and join two sets. Wave j of the cycle of sets and the one after it, from a hash of
// whole numbers, in 255ths of .85 as the shaders read them from row 1 of the plunges texture (lullTable()).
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
// Interpolate the envelope at group speed. Keep the beat between sets
// without applying a second height distribution to the set crests.
function groupHeight(time,omega,interval,plan,heights,lull,beat,smooth) {
  const cycle=plan[20];
  if (!cycle) {
    const edge=Math.abs(time-interval*Math.round(time/interval))*omega;
    return beat*(1+(lull-1)*smooth(edge,4.7,11));
  }
  const waves=time*omega/(2*Math.PI);
  // Each wave of the lull has its own height at its crest, and the mean of two in the trough between them; next to
  // a set, the one beside it.
  const t=waves-cycle*Math.floor((waves+1)/cycle), j=Math.floor(t), [here,next]=lullWaves(j,cycle).map(q=>lullFace(q,lull,beat));
  for (let i=0;i<10;i++) {
    const start=plan[2*i], end=plan[2*i+1];
    const edge=Math.max(start-t,t-end);
    if (edge>=1) continue;
    const u=Math.max(0,Math.min(end,t)-start), j=Math.min(2,Math.floor(u));
    const a=4*i+j;
    const set=heights[a]+(heights[a+1]-heights[a])*smooth(u-j,0,1);
    return set+((t>end ? next : here)-set)*smooth(edge,0,1);
  }
  return here+(next-here)*smooth(t-j,0,1);
}
// A crest is not equally high all along. It stands up where it is about to
// break, with the same bands that place the sections in peelDrive(), and drops
// off toward the shoulders. In the middle of the line-up, where the forecast
// holds, every wave keeps exactly the forecast height, and so does the mean of
// the whole crest. `uneven` comes from the spread of the swell and the close-outs.
// Even a narrow swell is short-crested: along a crest the heights vary by a fifth
// or more, with shoulders where the face is barely there. crestCap bends the
// highest peaks down, to about a third above the forecast, and crestLift gives
// back what that takes from the mean outside the middle, so the mean stays.
const crestBands=[[.40,.071,-.19,0],[.46,.19,0,.071*29-Math.PI/2],[.20,.038,0,.13*29-Math.PI/2]], crestCentre=20, crestCap=.3, crestLift=.03;
const crestBend=(r,fade)=>r*(1-crestCap*Math.max(0,r))+crestLift*(1-fade);
// Over the mapped bars of a beach (barField()) the bars set the pattern, the peaks higher and the shoulders lower:
// `sea` multiplies that in.
function crestRise(x,phase,uneven,sea) {
  const focus=sea ? barFocus(sea,x) : 1;
  return uneven ? (1+uneven*crestBend(crestShape(x,phase),Math.exp(-((x/crestCentre)**2))))*focus : focus;
}
// Where the crest at x stands among its bands, from about -1.1 (the lowest shoulder) to 1, 0 in the middle.
function crestShape(x,phase) {
  // Called for every surfer in every picture: the same sums as crestLead() in the shader, without a closure.
  const [[a0,l0,w0,s0],[a1,l1,w1,s1],[a2,l2,w2,s2]]=crestBands, fade=Math.exp(-((x/crestCentre)**2));
  const bands=(x,phase)=>a0*Math.cos(l0*x+w0*phase+s0)+a1*Math.cos(l1*x+w1*phase+s1)+a2*Math.cos(l2*x+w2*phase+s2);
  const rise=n=>bands(x,2*Math.PI*n)-bands(0,2*Math.PI*n)*fade;
  // One height for a wave from its foot to its back. It changes over in the
  // trough. Changing on the way, its back would sag.
  const waves=phase/(2*Math.PI), n=Math.floor(waves), t=Math.max(0,Math.min(1,(waves-n-.25)/.5));
  const here=rise(n);
  return here+(t ? rise(n+1)-here : 0)*t*t*(3-2*t);
}
// The crest as it is drawn (crestRise() in the shader). The bands above stood every 33 to 36 m, at the same places on
// every wave of every beach (Lead, 1 Jan 2027, trial b): the riders and the plans of their rides still go by them, so
// that no ride and no opening moves (the openings of 007az7), and so does where the white leads along a breaking crest
// (crestLead() in the shader). Four bands make the drawn heights (crestWave()). The two slow ones are those that place
// the sections in peelDrive() on a beach without mapped bars, so its peaks stand where it breaks first: one moves on a
// little with every wave, one stays. The two short ones, 45 to 80 m and 25 to 40 m long, take their lengths and
// places from the beach (crestSeed) and from the wave, a step of the golden ratios from one wave to the next, so the
// highs stand 25 to 65 m apart and not in the same places twice. Over a mapped peak a low turns into a high
// (crestDrawnShape()): peaks form over the bars. The highest peaks bend down to about a third above the forecast
// (cap), and a low section sinks further than a high one rises, to about half of it, never to nothing (deep, floor):
// high peaks over long low shoulders. lift gives back what that takes from the mean outside the middle, so the mean
// stays. The numbers are halves, quarters and so on, which print short in the shader.
// No crease along the crest where it passes its mean (trial c2, Zavial 15:00: a dark line across the open swell): the
// lows sink further only from `knee` below it on, so the height turns smoothly there, and over a mapped peak a low
// turns into a high from `flip` below it on, rounding off through 0 in between.
const crestSlow=[[.40625,.0703125,0,-.19],[.203125,.0390625,.13*29-Math.PI/2,0]], crestShort=[[.40625,.078125,.0625],[.21875,.15625,.078125]],
  crestSteps=[.618034,.7548777], crestDrawnTop={cap:.1875,deep:.546875,floor:1.375,lift:.08203125,knee:.25,flip:.125};
// Where a crest breaks first along its length: where it stands highest. A higher part reaches the height at which water
// of its depth breaks (H/h about .8) further out, a lower one further in (Battjes 1974; Derakhti et al. 2020: the break
// starts at the crest's highest point). So the sections of a beach without mapped bars follow the drawn crest's two
// slow bands (crestSlow), pinned to 0 in the middle of the line-up as its height is, at the crest's phase as it runs
// in: there the forecast face breaks at its own bank, where it is highest. Before, peelDrive() had sines of its own,
// the biggest not among the heights and the slow one on the shifted bank, with the middle at a random place among
// them: on days the bars count little the middle went white 13 to 22 m after its height peak (wavecheck of ship-r7d
// and trial c2, Arrifana and Amado 1 Jan). peelLift keeps their spread along the crest; 1.25 starts in 120 m (1.2).
const peelLift=2.375;
function peelBands(x,phase) {
  const [[a0,l0,s0,w0],[a1,l1,s1,w1]]=crestSlow, slow=x=>a0*Math.cos(l0*x+s0+w0*phase)+a1*Math.cos(l1*x+s1+w1*phase);
  return peelLift*(slow(x)-slow(0)*Math.exp(-((x/crestCentre)**2)));
}
function crestDrawnBend(r,fade) {
  const {cap,deep,floor,lift,knee}=crestDrawnTop, low=Math.max(0,-r);
  return (r>0 ? r*(1-cap*r) : -floor*Math.tanh(low*(1+deep*smooth01(low/knee))/floor))+lift*(1-fade);
}
// A beach's own two numbers for the short bands, 0 to 1, from its name.
function crestSeedOf(id) {
  let h=2166136261;
  for (const c of id ?? '') h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
  return [(h&1023)/1024,(h>>>10&1023)/1024];
}
// The drawn crest, as crestRise() in the shader, with sea.crestSeed.
function crestDrawn(x,phase,uneven,sea) {
  const focus=sea?.bankLine ? barFocus(sea,x) : 1;
  return uneven ? (1+uneven*crestDrawnBend(crestDrawnShape(x,phase,sea),Math.exp(-((x/crestCentre)**2))))*focus : focus;
}
// The four bands of wave n at x, for the beach's seed sx, sy. As crestWaves() in the shader.
function crestWave(x,n,sx,sy) {
  const [[a0,l0,s0,w0],[a1,l1,s1,w1]]=crestSlow, [[b0,m0,r0],[b1,m1,r1]]=crestShort, turn=2*Math.PI;
  const u=frac(crestSteps[0]*n+sx), v=frac(crestSteps[1]*n+sy);
  return a0*Math.cos(l0*x+s0+turn*w0*n)+a1*Math.cos(l1*x+s1+turn*w1*n)+b0*Math.cos((m0+r0*u)*x+turn*v)+b1*Math.cos((m1+r1*v)*x+turn*u+2);
}
const crestNone={x:0,y:0,z:0};
// Where the drawn crest at x stands among its bands, from about -1.4 (the lowest shoulder) to 1.2, 0 in the middle.
function crestDrawnShape(x,phase,sea) {
  const seed=sea?.crestSeed?.value ?? crestNone, fade=Math.exp(-((x/crestCentre)**2));
  const rise=n=>crestWave(x,n,seed.x,seed.y)-crestWave(0,n,seed.x,seed.y)*fade;
  // As in crestShape(): it changes over in the trough.
  const waves=phase/(2*Math.PI), n=Math.floor(waves), t=Math.max(0,Math.min(1,(waves-n-.25)/.5));
  const here=rise(n), r=here+(t ? rise(n+1)-here : 0)*t*t*(3-2*t);
  // Over a mapped peak no low: 1/seed.z is how far the bars lower the crest between their peaks (g of bankLine), so
  // this is how much of a peak stands at x, times how much the bars count (a).
  const {flip}=crestDrawnTop, a=r<flip && sea?.bankLine ? barsAt(sea,x,3) : 0;
  return a ? r-2*a*Math.max(0,Math.min(1,1-(1-barsAt(sea,x,1))*seed.z))*r*(1-smooth01((r+flip)/(2*flip))) : r;
}
// The earliest a column may throw, in metres past the bank, where a whole stretch could go at once: on a day of
// close-outs (the throw table in waveMaps(), which then takes the later of this and where the peel has it). The stretch
// lets go first where the crest stands highest among its bands (Derakhti et al. 2020: the break starts at the crest's
// highest point), new for each wave, and peels from there, at most peelSlope times 5 faces behind, so no stretch throws
// as one pane (the barrel critic, 1 Jan 2027: 2.5 H at Amado). Before, the peaks stood every 5 faces wherever the crest
// was: every 11.85 m at Arrifana on 1 Jan, 5 to 7 starts in 120 m (the Mac's wave check of trial c2). Now 2 to 3. In the
// middle of the line-up, where the drawn crest and the peel are pinned to the forecast face, the peel alone decides:
// there the crest stands at its mean among the bands, which would hold it 1.7 m past its bank on a 3.4 m face (Amado).
function throwFirst(sea,x,phase) {
  const apart=Math.min(20,Math.max(8,5*sea.face.value));
  return -7+peelSlope*apart*(1-smooth01((crestDrawnShape(x,phase,{crestSeed:sea.crestSeed})+1.4)/2.6))*(1-Math.exp(-((x/crestCentre)**2)));
}
// The open shoulder ahead of the peel (unfolded()). Well ahead it is a swell still, 30 to 35 degrees at half height,
// and it stands up to the steepness it breaks with as the peel comes near: over the last `far` to `near` metres the
// column runs on before it begins to break, about 30 to 10 m along the crest at the scene's peel (tan .7:
// peelSlope, barField()) (photos of open shoulders: steep only near the peak; Lead, 1 Jan 2027). Where it has begun,
// nothing changes: the throwing face and its tube stay as they were. A section between the peaks that breaks on its
// own, 12 m past the bank (bars.minor), stands up for its own break. lean: how much of the forward lean and push of
// the breaking crest it has while the break is far, gather: how much of the gathering of its front.
const shoulderEase={near:0,far:14,lean:.7,gather:.7};
// The bars under a beach break, where it has them (engine/beachmap.py, BANKS: the satellite pictures of 24 and 26 Dec
// 2026). Over a bar the rays of the swell bend together, so the crest stands higher over the peak than on its
// shoulders: rays over our own depth grid give 10 to 25% within 25 to 50 m, less in a real spread sea, and the crest
// line stays straight within a metre or two (research by the lip team, 31 Dec 2026). Refraction moves the energy along
// the crest and makes none: the forecast face is the one at the home peak, the one people surf, and nothing else
// stands higher. Another peak reaches that height only when seen, less when guides name it, less again when only its
// kind is known. Over a gap the wave stays as high as on the shoulders and breaks late or not at all: next to the
// white water it is the taller green wall (Haller, Dalrymple and Svendsen 2002).
// The peak breaks first, at the bank. From there the break runs along the crest at a peel angle a (Hutt, Black and
// Mead 2001: 30 to 70 degrees; rays over our depth grid: medians of 37 to 52 at Arrifana, Amado and Beliche): as the
// crest runs on r metres, the break moves r/tan(a) along it, so a place s metres from the peak breaks r = s tan(a) past
// the bank, and the shoulder ahead stays green until then. A steady peel is as fast as the crest over tan(a); a is set
// so that this is 1.1 sqrt(g H), as on our own films. It does not sweep evenly: now and then a section one to three
// faces long throws at once (barRun()), where the bar says, so on average it peels about half as fast again. Further along it ends where
// the scene's own limit makes every wave break, 35 m or less past the bank (setTrains()), or it backs off in a gap,
// where the wave breaks later still or not at all. Far from a peak the shoulders go in smaller sections 12 m past the
// bank, all at once, so they break 5 to 25 m further in than the peak, as the rays give, and no new start rises
// between the peaks. A beach that peels as one long wall (lineup.wall) has no A-frames: it peels one way from its
// one start. Beaches with one even line are not mapped: the slow sines of peelDrive() place a few peaks on them.
// Baked for the shader into one row of a picture, a texel a metre from -512 to 512 m (bankLine), 8 bits a number,
// read with linear filtering: r how soon the crest breaks there, with its sections, the gaps and the smaller sections,
// and with what the hour's close-outs add on every beach (barOrigin() decodes it, as peelDrive() adds it up); g the
// crest against the forecast face (crestRise()); b is left to the bend of the crest in plan (128 is none); a how much
// the bars count today. A table, not sums: the wave's own
// shader is near the most a phone compiles.
const barTexels=1024;
// r as the shader reads it, 0 to 1, to metres of drive: steps of .02 from -2.56, byte 128 is 0.
const barOrigin=r=>5.1*r-2.56, barByte=origin=>Math.round(50*(Math.max(-2.56,Math.min(2.54,origin))+2.56));
const bars={
  pace:1.1,        // a steady peel runs along the crest at 1.1 sqrt(g H) (our own films of long walls and sections)
  cell:6.4,        // faces from the start of one section that throws at once to the start of the next
  section:[1,3],   // faces such a section is long. The rest of the cell peels steadily, so on average a peel runs
                   // about 1.45 times its steady pace, as filmed
  angle:[30,60],   // degrees: the mean peel angle that gives with the scene's crest speed stays within these
  lead:6,          // a seen peak, and the home peak, are half white this many metres before the bank: where the
                   // scene's face is highest (setTrains(): it stands up 7 m outside its bank)
  late:12,         // and a peak nobody saw breaks up to this much later
  gap:30,          // metres a seen gap adds to the run before the break
  minor:12,        // metres past the bank where the smaller sections between the peaks break: all at once, no
                   // new start of their own (the Mac's wave check, 31 Dec 2026: 2 to 6 starts per 120 m)
  width:30,        // half width of the rise of the crest over a peak, metres
  excess:.15,      // how much lower the crest is on the shoulders than at a seen peak
  wall:.06,        // and on a beach that peels as one long wall, away from the people
  seen:150};       // metres to either side of the middle over which the crest's heights are weighed (barUneven())
const barSure={
  seen:1, said:.6, inferred:.6, guess:.3, guessed:.3};
function barField(sea,spot,face,counts) {
  const map=sea.bankLine.value, data=map.image.data;
  barsMade.delete(sea);
  map.needsUpdate=true;
  // What every beach's break takes from the hour's close-outs, bars or not: the sections go sooner as the wall opens
  // less, and a wall of close-outs breaks all at once a little further in.
  const closing=sea.closing.value, openWall=1-smooth01((closing-.15)/.45), wallIn=.68*closing*(1-openWall);
  const lineup=survey.lineups?.[spot.id];
  // Where the crest leads in plan (crestPlan(), b) it reaches the bank sooner. It still goes white no sooner than the
  // table says: peelDrive() holds its break back as many metres as it leads, so the break starts where the table
  // starts it and peels along the bent crest. A lagging part breaks later of itself. The table holds the break
  // without that wait, so the bore's white inshore follows the crest's own arrival (crestSeam in the shader).
  const gain=Math.max(sea.peelGain.value,1e-3);
  if (!lineup?.banks) {
    for (let i=0;i<barTexels;i++) { data[4*i]=barByte(wallIn+.375*openWall); data[4*i+1]=255; data[4*i+3]=0; }
    return false;
  }
  const lateral=spot.lateral??0, ease=(a,b)=>smooth01((face-a)/(b-a)), rad=Math.PI/180;
  // The mean peel angle at which the scene's crest, omega/k, peels at the pace of real ones, sections included.
  const thrown=(bars.section[0]+bars.section[1])/2, pace=bars.pace*bars.cell/(bars.cell-thrown)*Math.sqrt(9.81*Math.max(.3,face));
  const crest=sea.omega.value/Math.max(sea.k.value,1e-3);
  const slope=Math.min(Math.tan(bars.angle[1]*rad),Math.max(Math.tan(bars.angle[0]*rad),crest/pace));
  const wall=lineup.wall==="L" ? 1 : lineup.wall==="R" ? -1 : 0;
  // The peaks near the middle are one: peaksOf() seats their people there too. The forecast holds there, so it is a
  // peak, as sure as the surest of them and never less than a guess.
  const home={x:0,sure:.3,focus:1,plus:false,minus:false,short:2.5,first:true}, peaks=[home], gaps=[];
  for (const {x:at,dir:named,lv,sure} of lineup.peaks) {
    const dir=lineup.wall ?? named, x=at-lateral, w=(barSure[sure]??.3)*(lv===3 && lineup.peaks.length>1 ? .04+.96*ease(1.1,1.9) : 1);
    const plus=/^[LB]/.test(dir), minus=/^[RB]/.test(dir);
    if (Math.abs(x)<48) Object.assign(home,{sure:Math.max(home.sure,w),plus:home.plus || plus,minus:home.minus || minus});
    else if (Math.abs(x)<500) peaks.push({x,sure:w,focus:w,plus,minus,short:dir.length>1 ? 1.5 : 2.5});
  }
  if (!home.plus && !home.minus) home.plus=home.minus=true;
  // A wall peels one way from its one start, where its people sit: at a point a wave breaks from one start and peels.
  // No peak of it breaks the other way.
  if (wall) for (const p of peaks) p.short=1e3;
  for (const {x:at,w,sure,big} of lineup.rips ?? []) {
    const x=at-lateral;
    if (Math.abs(x)<560) gaps.push({x,half:w/2,sure:(barSure[sure]??.3)*(big ? ease(big-.6,big) : 1)});
  }
  // At x: the run past the bank to the break from the nearest peak, how much a peak raises the crest there (0 to 1),
  // and what a gap adds to the run.
  const at=x=>{
    let run=1e4, top=0, gap=0;
    for (const p of peaks) {
      const s=x-p.x, side=(s>0 ? p.plus : p.minus) ? 1 : p.short;
      run=Math.min(run,(p.first ? 0 : (1-p.sure)*bars.late)-bars.lead+Math.abs(s)*slope*side);
      top=Math.max(top,p.focus*Math.exp(-((s/bars.width)**2)));
    }
    for (const g of gaps) gap+=g.sure*Math.exp(-(((x-g.x)/g.half)**2));
    return {run,top,gap:bars.gap*Math.min(1,gap)};
  };
  const excess=wall ? bars.wall : bars.excess;
  const made={peaks,wall:lineup.wall,at,slope,cell:bars.cell*Math.max(.5,face),on:counts,excess,gain};
  for (let i=0;i<barTexels;i++) {
    const x=i-511.5, {top,gap}=at(x), drive=Math.max(-2,Math.min(2.875,gain*Math.min(barRun(made,x),barMinor(made,gap))));
    data[4*i]=barByte(counts*(.375-drive)+(1-counts)*.375*openWall+wallIn);
    data[4*i+1]=Math.round(255*(1-counts*excess*(1-top)));
    data[4*i+3]=Math.round(255*counts);
  }
  barsMade.set(sea,made);
  return made;
}
// How uneven the random bands of crestRise() are over mapped bars. The bars set the pattern, where the peaks, shoulders
// and gaps are, and it counts toward how uneven the crest is; the bands give the rest (Lead, 31 Dec 2026: the
// amplitude along the crest is the wave shape's). So they are turned down only by as much as the bars already add,
// over what is seen: the spread of the heights, as a share of their mean, stays what the bands alone would give. Where
// the bars' lower shoulders take some of it, the bands are turned up a little instead, by half at most.
function barUneven(sea,uneven) {
  const share=v=>{ const mean=v.reduce((a,b)=>a+b,0)/v.length; return Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/v.length)/mean; };
  const xs=[]; for (let x=-bars.seen;x<=bars.seen;x+=5) xs.push(x);
  // Over four waves: the bands' own share for an uneven of 1, and the bars' heights.
  const bands=[0,1,2,3].flatMap(n=>xs.map(x=>crestRise(x,2*Math.PI*n,1)-1)), focus=xs.map(x=>barFocus(sea,x));
  const crest=u=>share(bands.map((b,i)=>focus[i%xs.length]*(1+u*b))), wanted=share(bands.map(b=>1+uneven*b));
  let low=0, high=1.5*uneven;
  if (crest(high)<=wanted) return high;
  for (let n=0;n<20;n++) { const u=(low+high)/2; if (crest(u)<wanted) low=u; else high=u; }
  return high;
}
// The same for the crest as it is drawn (crestDrawn()), over eight waves: the bands' own share alone and with the
// highs over the bars' peaks.
function barUnevenDrawn(sea,uneven) {
  const share=v=>{ const mean=v.reduce((a,b)=>a+b,0)/v.length; return Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/v.length)/mean; };
  const xs=[]; for (let x=-bars.seen;x<=bars.seen;x+=5) xs.push(x);
  const seed=sea.crestSeed?.value ?? crestNone, alone={crestSeed:{value:{x:seed.x,y:seed.y,z:0}}}, focus=xs.map(x=>barFocus(sea,x));
  const bands=on=>[0,1,2,3,4,5,6,7].flatMap(n=>xs.map(x=>crestDrawnBend(crestDrawnShape(x,2*Math.PI*n,on),Math.exp(-((x/crestCentre)**2))))), own=bands(alone), barred=bands(sea);
  const crest=u=>share(barred.map((b,i)=>focus[i%xs.length]*(1+u*b))), wanted=share(own.map(b=>1+uneven*b));
  let low=0, high=1.5*uneven;
  if (crest(high)<=wanted) return high;
  for (let n=0;n<20;n++) { const u=(low+high)/2; if (crest(u)<wanted) low=u; else high=u; }
  return high;
}
// Where the smaller sections between the peaks break, metres past the bank: the same all along, so that the white
// water only ever spreads away from a peak; later over a gap, never on a wall.
const barMinor=(made,gap)=>(made.wall ? 1e3 : bars.minor)+gap;
const barsMade=new WeakMap();
// Where the waves of this sea peak, for whoever seats the riders (makeRider(), web/surfer.js): the peaks barField()
// laid out, in metres across the scene, the home peak first. Each with the ways it peels (plus: towards +x, a surfer's
// left), how sure the map is of it, its crest against the forecast face (1 at most), how many metres further out
// than its shoulders 25 m to either side it breaks on average, and how much the bars count today (`weight`: on a day of
// close-outs nothing, one wall). On a beach that peels as one wall they are where its sections start, all one way, and
// `wall` says which. Without mapped bars none: then peaksOf() alone.
function barPeaks(sea) {
  const made=barsMade.get(sea), on=made?.on;
  if (!made || !on) return [];
  const breaks=x=>{ const {run,gap}=made.at(x); return Math.min(run+gap,barMinor(made,gap),2.875/made.gain); };
  return made.peaks.filter(p=>Math.abs(p.x)<=400).map(p=>({x:p.x,plus:p.plus,minus:p.minus,sure:p.sure,height:barFocus(sea,p.x),
    ahead:on*Math.max(0,(breaks(p.x-25)+breaks(p.x+25))/2-breaks(p.x)),weight:on,wall:made.wall ?? null}));
}
const barHash=p=>{ p*=.1031; p-=Math.floor(p); p*=p+33.33; p*=p+p; return p-Math.floor(p); };
// The run to the break from the peaks at x, with the gaps. A peel does not sweep evenly: along the beach, in cells of
// 6.4 faces laid out from the end the peel comes from, the first 1 to 3 faces it reaches throw at once, and it peels
// the rest faster, so that it is at the end of the cell when the run says. A peak itself starts as one point: the
// sections fade in as the crest falls off it. fade: 1 for the sections at full strength.
function barRun(made,x,fade) {
  const {run,top,gap}=made.at(x), y=Math.max(-made.slope,Math.min(made.slope,(made.at(x+1).run-made.at(x-1).run)/2));
  const cell=made.cell, v=Math.sign(y)*x/cell, from=frac(v)*cell, L=cell*(.15625+.3125*barHash(Math.floor(v)));
  return run+gap+Math.abs(y)*(cell*Math.max(0,Math.min(1,(from-L)/(cell-L)))-from)*(fade ?? 1-top);
}
const frac=v=>v-Math.floor(v);
// One of the four numbers of bankLine at x, 0 to 1, as the shader reads it.
function barsAt(sea,x,c) {
  const data=sea.bankLine.value.image.data, u=Math.max(0,Math.min(barTexels-1,x+511.5)), i=Math.min(barTexels-2,Math.floor(u));
  return (data[4*i+c]+(data[4*i+4+c]-data[4*i+c])*(u-i))/255;
}
// The crest's plan at x in metres seaward of the crest the scene would draw without it, into b of bankLine, 1.5 a metre
// from -85 to 85 m (128 none): phaseAt() and offset() read it, full from the bank in, none from planFade m out.
// The scene's crest already follows the bank in plan (contour()). On top, a crest slows where the water is shallow,
// so the part that crosses wide shallows lags behind the part that comes over deep water (refraction): each part
// runs in on the surveyed bed from 300 m outside its bank; where is it when the crest breaks at the home peak?
// Where it meets land first it stays there, so along a cliff it wraps out to the cliff's foot. The heading at the
// home peak stays the forecast's: the plan is measured from the line that touches the crest there. A crest bends
// no more steeply than one in one: behind a rock it spreads sideways. On top, the slow wiggle a spread sea gives it.
const planRange=128/1.5, planStep=4, planReach=300, planFade=250;
function refractionLag(spot,offset,width,arc,tide,face,period,reach=planReach) {
  const a=spot.facing*Math.PI/180, sin=Math.sin(a), cos=Math.cos(a), k0=(2*Math.PI/period)**2/9.81, omega=2*Math.PI/period;
  const breaking=Math.max(.65,face/.78), step=2, cols=Math.round(1024/planStep)+1, home=Math.round(512/planStep);
  const depth=(x,q)=>{ const h=tide-groundAt(spot,cos*x+sin*q,-sin*x+cos*q); return Number.isFinite(h) ? h : 60; };
  // Time per metre on depth h, white water as on the depth where it breaks (Eckart's dispersion).
  const slow=h=>k0/omega/Math.sqrt(Math.tanh(k0*Math.min(60,Math.max(breaking,h))));
  const bank=x=>offset+(width ? bendAt(arc,width,x) : 0);
  let due=0;
  for (let q=bank(0)+reach;q>bank(0);q-=step) due+=step*slow(depth(0,q-.5*step));
  const plan=new Float64Array(cols);
  for (let j=0;j<cols;j++) {
    const x=planStep*j-512, edge=bank(x);
    let t=0, q=edge+reach;
    while (q>edge-200) {
      const h=depth(x,q-.5*step), dt=step*slow(h);
      if (h<=0) break;
      if (t+dt>=due) { q-=step*(due-t)/dt; break; }
      t+=dt; q-=step;
    }
    plan[j]=q-edge;
  }
  // Smooth over the 20 m grid's corners, measure from the line that touches the crest at the home peak, and bend
  // no more steeply than one in one.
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
function crestPlan(sea,spot,offset,width,arc,tide,face,period) {
  // The regional preview draws no crests of its own (no incidence): its b stays at none.
  if (!sea.incidence) return;
  const data=sea.bankLine.value.image.data, {y,z}=sea.incidence.value, rate=sea.k.value*Math.max(.3,y);
  const lag=spot && survey.beaches?.[spot.id] ? refractionLag(spot,offset,width,arc,tide,face,period) : null;
  for (let i=0;i<barTexels;i++) {
    const x=i-511.5, wiggle=z*smooth01(x*x/400)*(.28*Math.sin(.087*x+1.16)+.12*Math.sin(.28*x));
    const u=Math.min(lag ? lag.length-1.001 : 0,Math.max(0,(x+512)/planStep)), j=Math.floor(u);
    const bend=lag ? lag[j]+(lag[j+1]-lag[j])*(u-j) : 0;
    data[4*i+2]=Math.round(Math.max(0,Math.min(255,128+1.5*(bend-wiggle/rate))));
  }
  sea.bankLine.value.needsUpdate=true;
}
const crestPlanAt=(sea,x)=>barsAt(sea,x,2)*170-planRange;
function barFocus(sea,x) {
  return barsAt(sea,x,1);
}
// How soon the crest at x breaks once it is past the bank, as peelDrive() in the shader: from .375 on half of
// a section is white, and every metre past the bank adds peelGain. Without mapped bars the crest's slow height bands
// decide it (peelBands()), and the close-outs make it one wall.
function peelDrive(sea,x,bank,crossed,crestPhase) {
  const bands=peelBands(x,crestPhase), bars=barsAt(sea,x,3);
  return (1-bars)*(1-(1-(sea.sectionBands?.value ?? 1))*(1-bars))*bands+.046875*Math.sin(.65*x+crossed*.45)+peelWait(sea,x)[0];
}
// How much the section bands count at a point or reef, from where the crest meets the bank (incidence: along and
// across the bank): in full up to 25 degrees, none from 35. There the crest comes round at 45 to 50 degrees, and the
// bands, made for the peaks and gaps of a beach, cut its line into sections of a breaking run 15 m apart: the middle of
// Zavial point never threw on the highest wave of a set (1 Jan 2027, 15:00). A beach keeps them at any angle: its
// sections come from its bars even when the swell runs in oblique (Bordeira, Meia Praia; lead, 1 Jan 2027).
const pointBreaks=new Set(['arrifana-point','carrapateira-left','ponta-ruiva','ingrina','zavial-point']);   // point or reef in data/geo/sandbanks.json
function sectionBandsFor(spot,along,across) {
  return pointBreaks.has(spot.id) ? 1-smooth01((Math.abs(along)/Math.max(.3,across)-.47)/(.70-.47)) : 1;
}
// The table's start of the break at x, held back where the crest leads in plan: [start, how much it waited (0 or
// less)]. At most down to the table's end, -2.56, as the 8 bits held it before (barByte()). As the shader's.
// Only as much as the bars count (a of bankLine): the wait keeps the break starting where their table starts it.
// Without mapped bars there is no such start, and a leading crest breaks as it arrives: held back, the part of
// Zavial point's crest that leads by 19 to 74 m round the point broke 17 m late, and a 2.7 m set left half the
// white of a straight crest (farm 007ay, 1 Jan 2027: 10.6% of the sea on the desktop, 14.1% without the wait,
// main 21.7%).
function peelWait(sea,x) {
  const origin=barOrigin(barsAt(sea,x,0)), late=Math.max(-2.56,origin+barsAt(sea,x,3)*sea.peelGain.value*Math.min(0,crestPlanAt(sea,x)));
  return [late,late-origin];
}
// A crest does not stand up everywhere at once. Its high parts rise first and widen to both sides,
// the low ones follow, and at the bank they have all caught up. out: metres outside the bank.
function crestLag(x,phase,uneven,out) {
  if (!uneven || out<=8) return 1;
  const low=1-smooth01((crestShape(x,phase)+1.1)/1.1);
  return 1-.6*smooth01((out-8)/62)*smooth01(uneven/.1)*low;
}
const smooth01=t=>{ t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };
// Whether the lip of a wave throws, and how hard: 0 spills, 1 barrels. Whether it throws is the forecast's own
// chance (engine/character.py, throws(), fitted on 91 beach-days judged from photos), applied to each wave of the
// set with its own face, so the bigger waves of a set throw more often. How hard follows research/lip.md: an
// intensity I of .4 to .8 from 1.2 to 2.8 m, give or take .15 for every wave. From I = .7 a wave barrels: then
// from 1.2 to 2 m few do, over 2 m about two thirds of those that throw (photos: a third, and a half). Offshore wind holds the face up
// and hollows it, onshore wind flattens it (Feddersen 2023): it changes the shape, never whether a wave throws.
// A wave that does not throw still breaks, as a spilling crest (I near 0) or a crumbling one that folds a little
// (I up to .24), more often the bigger it is: the range runs on without a step from spill to crumble to plunge
// to barrel. P = I/.8. engine/ocean_check.js holds the chance to character.py's numbers.
const lipChance={start:-1.60,steep:2.82};
function throwChance(face) {
  return 1/(1+Math.exp(-lipChance.start-lipChance.steep*Math.log(Math.max(.2,face))));
}
// The bed decides as well (Battjes 1974): by the surf similarity xi0 = tan(beta)/sqrt(H0/L0) a wave spills under
// about .5 and plunges from .5 to 3.3. H0 is the face's deep-water height (Komar and Gaughan 1972, as the wave check
// of 31 Dec 2026 did), so of two waves on one bed the bigger has the lower xi0. The size side stays the
// forecast's chance: in the scene only, odds of the size times (xi0/.5)^1.5 above .5, and never fewer than the
// chance below it. Not more: on 91 judged beach-days slope did not improve the chance (engine/character.py), the
// survey has no sandbars, and the west beaches have xi0 .23 to .45 from it but throw in our photos and films from
// 2 m (11 of 12): their bars are in the chance already. A 1.17 m wave on Zavial's 1:15 (.9) throws two in five
// times instead of one in four; at Amado's 2.2 m most set waves throw, as the chance says (lead, 1 Jan 2027).
function surfSimilarity(face,period,slope) {
  if (!(slope>0) || !(period>0) || !(face>0)) return .5;
  const H0=(face/(.39*9.81**.2*period**.4))**1.25;
  return slope/Math.sqrt(H0/(9.81*period*period/(2*Math.PI)));
}
function throwOdds(face,xi=.5) {
  return 1/(1+Math.exp(-lipChance.start-lipChance.steep*Math.log(Math.max(.2,face))-1.5*Math.log(Math.min(3.3,Math.max(.5,xi))/.5)));
}
// onshore: wind toward the beach in m/s, negative offshore. xi: the surf similarity of this wave, surfSimilarity().
function plungeOf(face,draw,twist,onshore=0,xi=.5) {
  if (face<1 || draw>=throwOdds(face,xi)) return 0;
  const I=.4+.4*smooth01((face-1.2)/1.6)+.3*(twist-.5)-.12*Math.min(.7,Math.max(-1.2,onshore/(1.52*Math.sqrt(9.81*face))));
  return Math.min(.8,Math.max(.15,I))/.8;
}
// How hard a wave breaks that does not throw. Judged photos under 1.2 m: the white mostly rolls down the face,
// a small curl that folds .15 to .2 H shows on one wave in ten or so.
function softOf(face,twist,onshore=0) {
  const I=.22*smooth01((face-.6)/1.1)+.12*(twist-.5)-.06*Math.min(.7,Math.max(-1.2,onshore/(1.52*Math.sqrt(9.81*Math.max(.1,face)))));
  return Math.min(.24,Math.max(0,I))/.8;
}
// Two numbers in [0,1) for wave n, the same on every machine (MurmurHash3's finaliser).
function waveDraws(n) {
  const mix=h=>{ h=Math.imul(h^h>>>16,0x85ebca6b); h=Math.imul(h^h>>>13,0xc2b2ae35); return (h^h>>>16)>>>0; };
  return [mix(Math.imul(n,2)+0x2545f491|0)/4294967296,mix(Math.imul(n,2)+0x2545f492|0)/4294967296];
}
// The numbers of a wave's own that the shaders draw its white with, as bytes: salts 1 to 4 in row 2 of plunges,
// salt 8 in the blue of row 1 (the lulls take its red and green). Worked out here once for each wave, not hashed
// again for every vertex: that took 1.5 K of the heap's loop (spray builder, 31 Dec 2026).
function waveSeed(n,salt) {
  const permute=x=>((34*x+1)*x)%289;
  return permute(permute(((n%289)+289)%289)+17*salt)/289;
}
// How each wave breaks by its number n, -256 to 1791, in a row of bytes that the shaders read at n modulo 2048:
// how hard (P, also for those that spill), its face, its chance to throw, and whether it throws. Its face is the
// forecast face times the set's height of that wave in the middle of the line-up, as groupHeight() draws it there.
// Returns whether any wave throws.
const plungeWaves=2048;
function plungeTable(data,face,period,interval,plan,heights,between,onshore,slope) {
  const omega=2*Math.PI/period, step=(x,a,b)=>smooth01((x-a)/(b-a)), cycle=plan[20];
  // The highest wave of each set (of its first four, as bestWave() and the render kit weigh them) throws whenever
  // it more likely does than not: the lip throws hard when the height and energy are there (Florian). Left to its
  // draw, the set's top wave at Amado on 31 Dec 2026 (2.2 m, 77 in 100) and at Zavial on 2 Jan (2.15 m) did not.
  const tops=new Set();
  if (cycle) for (let s=0;s<10;s++) {
    let top=-1, at=0;
    for (let j=0;j<=plan[2*s+1]-plan[2*s] && j<4;j++) if (heights[4*s+j]>top) { top=heights[4*s+j]; at=plan[2*s]+j; }
    tops.add(Math.round(at));
  }
  let any=0;
  for (let i=0;i<plungeWaves;i++) {
    const n=i<plungeWaves-256 ? i : i-plungeWaves, m=2*Math.PI*n;
    const own=face*groupHeight(n*period,omega,interval,plan,heights,between*(1+.14*Math.cos(.39*m)),.94+.06*Math.cos(.72*m),step);
    const [luck,twist]=waveDraws(n), draw=cycle && tops.has(Math.round(n-cycle*Math.floor((n+1)/cycle))) ? Math.min(luck,.5) : luck;
    const xi=surfSimilarity(own,period,slope), P=plungeOf(own,draw,twist,onshore,xi);
    data[4*i]=Math.round(255*(P || softOf(own,twist,onshore)));
    data[4*i+1]=Math.round(255*Math.min(1,own/4));
    data[4*i+2]=Math.round(255*throwOdds(own,xi));
    data[4*i+3]=P ? 255 : 0;
    for (let k=0;k<4;k++) data[4*(2*plungeWaves+i)+k]=Math.round(255*waveSeed(n,k+1));
    data[4*(plungeWaves+i)+2]=Math.round(255*waveSeed(n,8));
    any||=P;
  }
  return !!any;
}
function plungeAt(sea,n) {
  return sea.plunges.value.image.data[4*(((Math.round(n)%plungeWaves)+plungeWaves)%plungeWaves)]/255;
}
function throwsAt(sea,n) {
  return sea.plunges.value.image.data[4*(((Math.round(n)%plungeWaves)+plungeWaves)%plungeWaves)+3]>127;
}
// Where the white of a crest that spills or crumbles lies on its face, as depths below the crest in H: from top
// to toe. I = .8 P from 0 to .8; since is the time from the crest standing vertical in sqrt(H/g), along the way
// along the crest from where its section broke, in H. Even a spill begins with a small lip (Duncan 2001): it lands
// .05 H below the crest at I = 0, .4 H at .24, steeper than a throw (75 degrees at I = 0). A spilling or crumbling
// top is white as it tumbles: after the face stood vertical the white begins at the crest as a seam and runs down
// with the fold, at .5 H per sqrt(H/g), to where it lands, never as a patch on a smooth face. A crest that throws harder
// (I .24 to .4 and over) keeps its fold clear until it lands, then fills back up to the crest within 1 to 1.5
// sqrt(H/g). The toe runs on down the face towards .9 H in about 2.5 - 1.5 I sqrt(H/g) (research/sea_preview.md).
// Along the crest it reaches .55 H one wave height from where the section broke and .9 H about two behind, as in
// our judged photos. spillWhite() in the shaders is the same.
function spillLanding(I) {
  const D=I<.15 ? 1.15*I*Math.tan((62+13*(1-I/.15))*Math.PI/180) : .2+.85*I-.2*I*I;
  return [Math.max(D,.05),(.08+Math.sqrt(.0064+1.2*D))/.6];
}
function spillWhite(I,since,along) {
  const [D,landing]=spillLanding(I), t=since-landing, step=(x,a,b)=>smooth01((x-a)/(b-a)), clear=step(I,.24,.4);
  const byPlace=.08+.47*step(along,0,1)+.35*step(along,1,2.2);
  if (t<0) {
    if (since<landing-2*D || clear>=1) return [1,0,t];
    const fold=D*(since-landing+2*D)/(2*D);
    return [clear*fold,Math.min(fold,byPlace),t];
  }
  const byTime=D+(.9-D)*(1-Math.exp(-t/(2.5-1.5*I)));
  return [clear*D*Math.max(0,1-t/(1+.5*step(I,.35,.6))),Math.min(byTime,byPlace),t];
}
// How white the bore of a crest may be, from the time since its face stood vertical (sqrt(H/g)): none before its
// small lip lands (spillLanding()), all .3 later. A thrown sheet holds it back until it lands besides
// (receiverAt()). boreOnset() in the shaders is the same.
function boreOnset(I,since) {
  return smooth01((since-spillLanding(I)[1]+.1)/.4);
}
// How hard a wave breaks again on the sand: Battjes (1974), with the surf similarity tan(beta)/sqrt(H/L0) of
// the beach face at high tide, only where it is steep (from about .06). As in unfolded().
function shoreBreak(grade,H,period) {
  const xi=grade/Math.sqrt(Math.max(.05,H)*2*Math.PI/(9.81*period*period));
  return smooth01((grade-.05)/.015)*Math.min(.8,Math.max(0,.15+.75*(xi-.4)));
}
// The throw of a wave that plunges with P, as shares of its height H, from research/lip.md (section 7.2, in I = .8 P):
// how far ahead of the crest the tip lands, how far below it, and the time from the crest turning vertical to the
// landing in sqrt(H/g), for a jet that falls at .8 g. A fully nonlinear overturn on a 1:20 slope (potential flow, run
// for the scene, 31 Dec 2026; as Grilli et al. 1997) lands the tip .6 to .9 H ahead of the crest (Erinin et al. 2023:
// .70) and .83 to .95 H below it, near the foot of the face, 1.55 to 1.7 sqrt(H/g) after the face stands vertical
// (Erinin: 1.62), with the tip falling at .80 to .86 g. Here .52 to .78 H ahead, .78 to .91 H down, 1.53 to 1.64
// sqrt(H/g). The judged photos of these beaches agree: the tube opens .79 H high (.60 to .92), .8 to 1 as wide as high.
// jetAnchor() and lip.js use the same.
// The tube stays open for .45 of that time after the lip lands (shut): the landed sheet holds as its front wall,
// and only then does the white fill it (receiverAt(), onRoller(), lip.js).
// lead: where the tip leaves the nose of the overturned face, in H ahead of and below the crest (the BEM run: .21 to
// .26 ahead and .07 to .08 below from .31 to .46 sqrt(H/g) after vertical). The sea's face and gpu/lip.js both read it.
const lipThrow={span:[.52,.26],drop:[.78,.13],up:.1,fall:.8,shut:.45,grow:[.40,.03],lead:[.21,.08]};
const lipSpan=P=>lipThrow.span[0]+lipThrow.span[1]*P, lipDrop=P=>lipThrow.drop[0]+lipThrow.drop[1]*P;
const lipTime=P=>(lipThrow.up+Math.sqrt(lipThrow.up**2+2*lipThrow.fall*lipDrop(P)))/lipThrow.fall;
// From the face standing vertical its top leans on for about .4 sqrt(H/g) before the tip leaves (the same run: the
// lip is out .3 to .46 sqrt(H/g) after vertical), then it flies its .74 of lipTime(). The longer 2.1 to 2.6 sqrt(H/g)
// that a field study (Weishar and Byrne 1978) and our physicist read count from a face at 30 to 45 degrees: from 45
// degrees the same run takes 2.7 to 2.9. The age of a throw keeps its units, 0 when the face stands vertical, .26
// when the tip leaves and 1 when it lands: lipAge() from the seconds since the crest passed the point where it
// throws (as jetSection()), lipSince() back to sqrt(H/g) since vertical.
const lipGrow=P=>lipThrow.grow[0]+lipThrow.grow[1]*P;
// The face of a crest that throws, in H from the crest. The wall below its own top (.25 H under the crest) stands
// upright to r of the face's height above the trough, then runs into the trough on a quarter circle of that radius,
// level where it meets it: concave all the way down, no corner at either end. With r .55: 35 degrees at a tenth of
// the height, 57 at a quarter, 85 at half (the tank's plunger on 1:20, lip/targets.md §1a: 82, 43 and 23 between
// .25, .5, .75 and .9 H down; our judged photos' barrels, upright past half height: 88, 74 and 31). Each section of
// the crest its own: soft more of the face for a section that throws less (its share w, from the peaks and the
// peel as the lip's), and vary more or less from section to section, anew for every wave, never past the wall's top.
// taper: the throw share over which the overturn comes in, none below the first (a crest that barely throws keeps the
// sea's own face: at Tonel 16:30 shares of .2 to .44 over 33 m of the crest stood upright in r7f), all from the
// second. run: the rows of the wall follow the curve at that share of their spacing at rest. The nose, the top .1 H,
// stands .17 H ahead at vertical; where the tip leaves it is lipThrow.lead ahead and below.
// Only the section about to throw stands upright (the lead's iPhone frames of r7f, 1 Jan 2027: one upright band the
// whole length of the unbroken crest, a curb, where photos show a sloped shoulder). In time: the face stands vertical
// at the throw's age 0, so it turns from the sea's own face over the last rise of it before. rise 1: from 45 degrees to vertical
// takes 1.2 sqrt(H/g), .67 of the throw's time (lipThrow above: 2.7 to 2.9 from 45 degrees to the landing), and along a
// peeling crest the shoulder steepens over 1.3 to 1.5 H: 45 degrees 1.3 H ahead of the breaking point, 60 at .6, 75 at
// .25, vertical at 0 (barrel-reference R2, the tank with the peel). With rise .4 the face went from the sea's own 25 to
// 90 degrees within .6 H along the crest, and the turned section's trough (.2 H under the sea at rest) stood in front
// of an unturned shoulder: a crater at every breaking point with a hard rim where they met (Florian and the cinema
// critic, 1 Jan 2027: Zavial, 000-2206 frames 280-300; the shoulder task force's part-ID films). Along the crest: from
// the peel on to near[0] H ahead of it, gone by near[1] H; beyond, the shoulder keeps the sea's own steepening face.
// Ahead of the peel is the age still to come over the rate at which it runs along the crest (the age .05 m on);
// quick is the least of that rate, in throw times per H. At Amado 16:30 the throw's age is within .3 of 0 over 60 m
// (a close-out): there the wall stands up over the last .1 to .25 of it, section by section as their ages differ.
// Once the lip's rows have left the crest, the wall goes back under it and the foot tightens by tight, both as the
// rows leave (late): a wall left standing where the lip leaves, .13 H ahead, filled a third of the tube at the
// landing (the lip builder's lab, 1 Jan 2027: .23 against r9's .28 H² at Amado). The foot tightens only as far as
// a plunging face stays concave all the way down, at a tenth, a quarter and half its height 30 to 45, 50 to 65 and
// 75 to 90 degrees (the lead): with the wall back under the crest its trough lies .4 to .55 H ahead, short of the
// landing (.71 to .77).
const overturnFoot={r:.55,soft:.12,vary:.06,taper:[.25,.75],run:.9,rise:1,near:[.8,1.8],quick:.15,tight:.1};
const faceNose=[.17,.10];
function lipAge(P,sec,H) {
  const T=lipTime(P), grow=lipGrow(P), s=sec/Math.sqrt(Math.max(.1,H)/9.81)+.5*T;
  return s<0 ? s/T : s<grow ? .26*s/grow : .26+(s-grow)/T;
}
function lipSince(P,t) {
  const T=lipTime(P), grow=lipGrow(P);
  return t<0 ? t*T : t<.26 ? t/.26*grow : grow+(t-.26)*T;
}
// The bars of the beach, as barField() and barsAt() above: a texel a metre from -512 to 512 m.
const bankShader=`
uniform sampler2D bankLine;
`;
const setShader=`
uniform vec2 setPlan[11];
uniform vec4 setHeights[10];
uniform float uneven;
// The drawn crest (crestDrawn() in JS): x, y the beach's own numbers for its short bands, z how far its bars lower the
// crest, w how uneven it is.
uniform vec4 crestSeed;
// Where the white of a breaking crest leads along it, above 0, and where it lags (unfolded(): ahead), 0 in the middle:
// crestShape() in JS, the bands the riders go by, so that no break moves.
float crestLead(float x,float phase){
  vec2 X=vec2(x,0.), b=${crestBands.map(([a,along,wave,start])=>`${a.toFixed(2)}*cos(${along.toFixed(3)}*X${wave ? `+(${wave.toFixed(2)})*phase` : ''}${start ? `+(${start.toFixed(5)})` : ''})`).join('+')};
  return b.x-b.y*exp(-x*x/${(crestCentre**2).toFixed(1)});
}
// The four bands of waves n and n+1 at x (x, y) and in the middle of the line-up (z, w). As crestWave() above.
vec4 crestWaves(float x,float n){
  vec4 w=vec4(n,n+1.,n,n+1.), u=fract(${crestSteps[0]}*w+crestSeed.x), v=fract(${crestSteps[1]}*w+crestSeed.y), X=vec4(x,x,0.,0.);
  return ${crestSlow.map(([a,along,start,turns])=>`${a}*cos(${along}*X${turns ? `+(${(2*Math.PI*turns).toFixed(7)})*w` : ''}${start ? `+(${start.toFixed(7)})` : ''})`).join('+')}
    +${crestShort.map(([a,along,range],i)=>`${a}*cos((${along}+${range}*${i ? 'v' : 'u'})*X+6.2831853*${i ? 'u+2.' : 'v'})`).join('+')};
}
// How far the last crest lagged behind its height at the bank. As crestLag() above.
float lag=1.;
float crestRise(float x,float phase,float out_){
  float waves=phase/6.2831853, n=floor(waves), fade=exp(-x*x/${(crestCentre**2).toFixed(1)});
  vec4 b=crestWaves(x,n), bar=texture2D(bankLine,vec2(x*.0009765625+.5,.5));
  float rise=mix(b.x-b.z*fade,b.y-b.w*fade,smoothstep(.25,.75,waves-n));
  // Over a mapped peak no low (crestDrawnShape() above).
  rise-=2.*bar.w*clamp(1.-(1.-bar.y)*crestSeed.z,0.,1.)*rise*(1.-smoothstep(-${crestDrawnTop.flip},${crestDrawnTop.flip},rise));
  lag=1.-.6*smoothstep(8.,70.,out_)*smoothstep(0.,.1,uneven)*(1.-smoothstep(-1.1,0.,rise));
  // max(rise,0.) and max(-rise,0.) to the bit, without a call to max() (the heap's loop inlines this twice).
  float high=.5*(rise+abs(rise)), low=high-rise;
  return (1.+crestSeed.w*(high*(1.-${crestDrawnTop.cap}*high)-${crestDrawnTop.floor}*tanh(low*(1.+${crestDrawnTop.deep}*smoothstep(0.,${crestDrawnTop.knee},low))/${crestDrawnTop.floor})+${crestDrawnTop.lift}*(1.-fade)))*bar.y;
}
// Where the crest at x stands among its bands, without the bars (crestDrawnShape() in JS): the throw table lets a
// close-out go first where it is highest (throwFirst()).
float crestShapeAt(float x,float phase){
  float waves=phase/6.2831853, n=floor(waves), fade=exp(-x*x/${(crestCentre**2).toFixed(1)});
  vec4 b=crestWaves(x,n);
  return mix(b.x-b.z*fade,b.y-b.w*fade,smoothstep(.25,.75,waves-n));
}
// Per wave, worked out once in plungeTable() and lullTable(): row 0 how hard wave m breaks, row 1 the waves
// between the sets (lullWaves()) and in its blue a number of the wave's own, row 2 four more (waveSeed()).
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

// Make one attempt at each set start. Spread the other attempts
// as evenly as possible, about every third crest, without drifting past
// a set when its interval is not a multiple of three wave periods.
// Leave four seconds to see the approaching set before even the longest
// paddle starts. The centre crest follows the pickup mark by two seconds.
const sprintLead=3, setApproach=4+sprintLead;
function nextSetTime(clock,period,interval,plan) {
  const [,next]=setWindow(Math.floor((clock+setApproach)/period),interval/period,plan);
  return next*period-setApproach+1e-6;
}

// The first main wave stands up as its crest passes the centre and peels
// across the picture this much later. A still view opens in between.
const peelTime=3.2;
// When a ride is judged for the opening, seconds after the takeoff.
const rideTimes=[.5,1.4,2.3,3.2,4.1];
function breakTime(clock,period,interval,plan) {
  return nextSetTime(clock,period,interval,plan)+setApproach+2+peelTime;
}
// Ease in, cruise and settle. Speed and acceleration are zero at both ends.
const easeIn=.3, easeOut=.45;
function cruise(u) {
  const ramp=x=>x*x*x*(1-.5*x), area=1-.5*(easeIn+easeOut);
  u=Math.min(1,Math.max(0,u));
  return (u<easeIn ? easeIn*ramp(u/easeIn) : u>1-easeOut ? area-easeOut*ramp((1-u)/easeOut) : u-.5*easeIn)/area;
}
// One continuous way from a view over the coast to another. The range is the
// optimal zoom and pan of van Wijk and Nuij (2003). Zooming, tilting and panning
// share one pace, so that the picture itself moves evenly: `work` is its length.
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
    // Shares of the picture height per unit of the path, through the lens of the map.
    cost.push(Math.hypot(.45,(b.pitch-a.pitch)/.014,distance/(.73*top*span*Math.cosh(p-c))));
    if(i) done.push(done[i-1]+.5*(cost[i-1]+cost[i])*step);
  }
  return {work:done[steps],at(u) {
    const share=cruise(u), goal=share*done[steps];
    let i=1;
    while(i<steps && done[i]<goal) i++;
    // The pace changes linearly within a step. Solve for the place, so that no step shows.
    const a=cost[i-1], slope=(cost[i]-a)/step, rest=Math.max(0,goal-done[i-1]);
    const view=place((i-1)*step+2*rest/(a+Math.sqrt(Math.max(0,a*a+2*slope*rest))));
    view.yaw=from.yaw+turn*share;
    return view;
  }};
}
// Work that takes longer than a frame is written as a generator: it pauses at each
// yield. Finish it at once here, or in slices while the camera is on its way.
function complete(job) {
  let step;
  do step=job.next(); while(!step.done);
  return step.value;
}
// Between two values of one kind: numbers, vectors, or lists of either. Two directions
// stay on the unit sphere.
function between(a,b,t) {
  if(typeof b==='number') return a+(b-a)*t;
  if(b.isColor) return b.clone().lerpColors(a,b,t);
  if(b.lerpVectors) {
    const v=b.clone().lerpVectors(a,b,t), unit=x=>Math.abs(x.length()-1)<1e-5;
    return b.isVector3 && unit(a) && unit(b) && v.length()>1e-3 ? v.normalize() : v;
  }
  return Array.from(b,(x,i)=>between(a[i],x,t));
}
const copied=v=>typeof v==='number' ? v : v.clone ? v.clone() : Array.from(v,copied);
// Keep every object and array that a shader already refers to.
function assign(uniform,value) {
  const old=uniform.value;
  if(typeof value==='number') uniform.value=value;
  else if(old.copy) old.copy(value);
  else value.forEach((x,i)=>{ if(typeof x==='number') old[i]=x; else old[i].copy(x); });
}
// The same moment of the same wave after a change of period or of the set plan: the crest
// keeps its place in the picture, its place in the set and its distance to the next one.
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
// March offshore from the edge of the lineup. Keep the last known
// depth outside the survey and use the median across five transects.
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
// Height of an unbroken wave in depth h as a share of its height at the bank, depth hb.
// Linear energy flux, times the extra growth of cnoidal waves: Shuto's (1974) law
// H h^2.5 (sqrt(gHT^2)/h - 2 sqrt 3) = const gives its rate at the bank. Tank and field data
// (Komar and Gaughan 1972) level off at 15% beyond linear theory, the law itself near twice that.
// Between the two, so that the build-up is seen from the beach.
const cnoidalGain=.28;
function buildUp(period,face,hb) {
  const speed=h=>{ const k=waveNumber(period,.78*h), x=2*k*h; return (1+x/Math.sinh(x))/k; };
  const u=Math.sqrt(9.81*face)*period/hb, s=u>3.4642 ? u/(u-3.4641) : 9;
  const power=Math.max(0,(2.5-s)/(1+.5*s)-.25)/cnoidalGain, atBank=speed(hb);
  return h=>h<=hb ? 1 : Math.sqrt(atBank/speed(h))*Math.exp(cnoidalGain*((hb/h)**power-1));
}
function barTexture(T) {
  const map=new T.DataTexture(new Uint8Array(4*barTexels).map((_,i)=>[128,255,128,0][i%4]),barTexels,1,T.RGBAFormat);
  map.minFilter=map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
function waveUniforms(T) {
  return {face:{value:0},tide:{value:0},k:{value:0},omega:{value:0},
          // How much sand powerful waves over shallow sand stir into their curl, lip landing and first white (&sd=, 0 to 1),
          // and how much of it the whole curl under a thrown lip and the water a bore crossed take (&sw=, 0 to 1).
          sandK:{value:new T.Vector4(+(/[?&]sd=([0-9.]+)/.exec(globalThis.location?.hash ?? '')?.[1] ?? 1),+(/[?&]sw=([0-9.]+)/.exec(globalThis.location?.hash ?? '')?.[1] ?? .5),0,0)},
          closing:{value:0},pitching:{value:0},halfWidth:{value:0},uneven:{value:0},crestSeed:{value:new T.Vector4()},peelGain:{value:.065},sectionBands:{value:1},
          shoulderEase:{value:new T.Vector4(shoulderEase.near,shoulderEase.far,shoulderEase.lean,shoulderEase.gather)},
          setPlan:{value:new Float32Array(22)},setHeights:{value:new Float32Array(40)},
          bankLine:{value:barTexture(T)},
          plunges:{value:new T.DataTexture(new Uint8Array(12*plungeWaves),plungeWaves,3,T.RGBAFormat)},lipAny:{value:0},shoreGrade:{value:.05},
          groupSpeed:{value:0},interval:{value:0},between:{value:0},
          crossing:{value:new T.Vector4()},shelf:{value:Array.from({length:17},()=>new T.Vector4())},rising:{value:0}};
}
// Metres from the line of the break to the sand, the middle one of seven places round the peak.
function surfZone(spot,offset,width,arc,tide) {
  const a=spot.facing*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
  return [-36,-24,-12,0,12,24,36].map(x=>{
    let d=0;
    for (const start=offset+bendAt(arc,width,x);d<200 && groundAt(spot,c*x+s*(start-d),-s*x+c*(start-d))<tide;) d+=2;
    return d;
  }).sort((a,b)=>a-b)[3];
}
function setTrains(sea,spot,offset,width,arc,h,period,tide,smooth) {
  const face=h[0];
  const chance=day().feel?.[spot.id]?.[S.hour]?.[0] ?? day().breaker?.[spot.id]?.[S.hour]?.[0];
  sea.halfWidth.value=width;
  sea.closing.value=h[9];
  // The last section goes white 35 m past the bank, but no later than after 30 % of the way to the sand.
  // There the wave is as high as 1.1 times the depth, about as far as any wave gets without breaking.
  const zone=surfZone(spot,offset,width,arc,tide);
  sea.peelGain.value=.065*Math.min(5,Math.max(1,35/(.3*zone)));
  // The bed from the break to the sand, as the wave check measured it: the depth where the wave breaks (face/.78,
  // as below) over the way to the sand. It decides with the size which waves throw (throwOdds()).
  const slope=face/.78/Math.max(8,zone);
  // Waves from several directions make short, peaky crests. A wall that closes
  // out stands up nearly even.
  const spread=day().incidence?.[spot.id]?.[S.hour]?.[1] ?? 0;
  sea.uneven.value=(.5+.12*Math.min(1,spread/15))*(1-.4*h[9]);
  // Between the waves the face takes the hour's chance, on this bed (throwOdds()).
  const bed=1.5*Math.log(Math.min(3.3,Math.max(.5,surfSimilarity(face,period,slope)))/.5);
  sea.pitching.value=chance==null ? 0 : smooth(1/(1+(1/Math.min(.999,Math.max(.001,chance))-1)*Math.exp(-bed)),.25,.59);
  const rhythm=day().rhythm?.[spot.id]?.[S.hour] ?? day().setTiming?.[spot.id]?.[S.hour];
  const minutes=rhythm?.[0], small=rhythm?.[4];
  const k=waveNumber(period,face),kh=k*Math.max(.2,face/.78);
  sea.face.value=face;
  sea.tide.value=tide;
  sea.k.value=k;
  sea.omega.value=2*Math.PI/period;
  // Over mapped bars the crest takes their shape, and the bands are only a texture. On a day of close-outs the
  // bars hardly count: the waves break as one wall over them.
  crestPlan(sea,spot,offset,width,arc,tide,face,period);
  const counts=1-smooth(h[9],.15,.6), barred=barField(sea,spot,face,counts);
  // The drawn crest: the beach's own short bands, how far its bars lower the crest between their peaks, how uneven.
  const dip=barred ? barred.on*barred.excess : 0;
  sea.crestSeed.value.set(...crestSeedOf(spot.id),dip>1e-3 ? 1/dip : 0,sea.uneven.value);
  if (barred) { sea.crestSeed.value.w=barUnevenDrawn(sea,sea.uneven.value); sea.uneven.value=barUneven(sea,sea.uneven.value); }
  sea.groupSpeed.value=.5*sea.omega.value/k*(1+2*kh/Math.sinh(2*kh));
  sea.setPlan.value=setPlan(period,rhythm);
  sea.setHeights.value=setHeights(sea.setPlan.value);
  sea.interval.value=Math.max(4*period,(minutes ?? 0)*60);
  // Keep rounded small-face values below sets.py's 85% threshold.
  const cap=sea.setPlan.value[20] ? .84 : 1;
  sea.between.value=small!=null && face>0 ? Math.min(cap,small/face) : .78;
  // Which waves throw. Only the lip's shape and timing follow from it, never a wave's height, place or peel.
  const plunges=sea.plunges.value;
  // The forecast wind toward the beach, m/s, as windVelocity in show().
  const onshore=h[3]==null || !(spot.facing>=0) ? 0 : (h[1]??0)/3.6*Math.cos((h[3]-spot.facing)*Math.PI/180);
  sea.lipAny.value=plungeTable(plunges.image.data,face,period,sea.interval.value,sea.setPlan.value,sea.setHeights.value,sea.between.value,onshore,slope) ? 1 : 0;
  lullTable(plunges.image.data,sea.setPlan.value[20]);
  plunges.needsUpdate=true;
  // The slope of the sand at high tide (engine/terrain.py), where waves break again on the shore.
  sea.shoreGrade.value=survey.foreshore?.[spot.id] ?? .05;
  shelfProfile(spot,offset,width,arc,sea,period,day().incidence[spot.id][S.hour]?.[2]);
}
function shelfProfile(spot,offset,width,arc,sea,period,second) {
  const h0=Math.max(.2,sea.face.value/.78);
  const [p2,angle,share]=second || [period,0,0];
  const k2=waveNumber(p2,h0*.78);
  const theta=angle*Math.PI/180, cos=Math.cos(theta);
  const tangent=bankTangent(arc,width);
  sea.crossing.value.set(k2*(Math.sin(theta)+cos*tangent),2*Math.PI/p2,share,cos);
  const shelf=sea.shelf.value;
  // Behind an outer bar the height stays, so a swell only ever grows on its way in.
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
  // One slope for both sides of d = 65, never so steep that the height would swing back.
  const near=(shelf[0].z-1)/29, far=(shelf[1].z-shelf[0].z)/50;
  sea.rising.value=near*far>0 ? 2*near*far/(near+far) : 0;
}

// The offshore wave travels on the shelf profile in unfolded(). Cache
// the same cubic at each fixed encounter point for the life of this lineup.
function shelfAt(sea,x,d) {
  function fade(value,span) {
    const u=Math.min(1,value/span);
    return u*u*(3-2*u);
  }
  const r=d-65, f=fade(r,sea.straighten.value);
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
    return sea.incidence.value.y*(value-rate*(r+tilt*fade(value,rate*span)));
  };
  return {phase:shift('x',sea.k.value), delay:shift('y',1/sea.groupSpeed.value),
          shoal:path('z',50*sea.rising.value)};
}
// Share of its height at the bank that a wave has d metres out. Exactly 1 up to 7 m outside
// the bank, where the first sections throw. As `shoal` in unfolded().
function riseAt(sea,x,d,bank) {
  if(d>65) return shelfAt(sea,x,d).shoal;
  const room=65-bank, lead=Math.min(7,.2*room), u=Math.min(1,Math.max(0,(d-bank-lead)/(room-lead)));
  return 1+(sea.shelf.value[0].z-1)*u*u*(3-2*u)+u*u*(u-1)*(room-lead)*sea.rising.value;
}

// Dally, Dean & Dalrymple (1985), shallow-water energy flux H² sqrt(h).
// Each column starts at the fitted bank, then marches shoreward in metres.
// The four channels represent quarter, half, three-quarter and full sets.
const profileSize=161, lateralStep=5, shoreStep=2;
// Two pages of RGBA height bands and one row of offshore offsets.
// Limit the local shift to one survey cell and less than a third
// of the carrier wavelength so that consecutive crests stay distinct.
const profileRows=2*profileSize+1, profileBytes=4*profileSize**2, outerLimit=20;
// The central 17 crossings fit the connected bank. Each end can follow
// another 360 m of surveyed margin, independently, at the grid spacing.
const centreIndex=26, baySize=2*centreIndex+1, flankStep=20;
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
    // Relax only the excess flux. Integrating this term exactly at the
    // local depth avoids negative energy at the waterline. Dally, Dean and Dalrymple (1985) fit .15 to waves
    // of one height in a flume; with it a bore halved within .33 to .70 wavelengths, against one to two in
    // the field (wavecheck, 31 Dec 2026). With .08 it holds about half as long again on a gentle bed; on a
    // steep one the depth stops it (.78 h) as before.
    if (j && breaking) flux+=Math.max(0,flux-stable)*Math.expm1(-.08*shoreStep/h);
    // A broken wave is never taller than a crest can stand in that depth (.78 h, as where it breaks): what it carries
    // beyond that it loses at once. With the decay of .08 alone it stood 1.0 to 1.3 h at Amado, up to 2.5 h on a 1:15
    // bed (the foam builder, 1 Jan 2027).
    if (j && breaking) flux=Math.min(flux,(.78*h)**2*root);
    const height=Math.sqrt(flux/root);
    if (flux<=stable) breaking=false;
    else if (height>=.78*(h-.01)) breaking=true;
    heights[index]=Math.min(255,Math.round(170*height/incident));
    rollers[index]=breaking ? Math.round(255*Math.min(1,(1-stable/flux)/.73)) : 0;
    // The offshore lip reads row zero. Approximate the breaking fraction
    // of a cell centred there, using the shoaling slope before dissipation.
    if (j===1 && breaking && depths[0]>h) {
      const atBank=incident-.78*(depths[0]-.01);
      const next=incident*(depths[0]/h)**.25-.78*(h-.01);
      const fraction=Math.min(1,Math.max(0,.5+atBank/(next-atBank)));
      rollers[start]=Math.round((rollers[start] || rollers[index])*fraction);
    }
  }
}
// Each column of the survey decides on its own whether the wave reforms behind
// the bank. White water spreads sideways, so let neighbours within some 30 m
// share it, or foam and bore end on a straight line down the beach. In deeper
// water it takes some metres to die down, and to grow again on the next bar.
// Ending within one cell it would crease the surface.
function blendRollers(heights,rollers) {
  const reach=3, line=new Float32Array(profileSize), next=new Float32Array(profileSize);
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
  for (let row=0;row<2*profileSize;row++) for (let band=0;band<4;band++) {
    const at=4*row*profileSize+band;
    for (let i=0;i<profileSize;i++) line[i]=rollers[at+4*i];
    for (let pass=0;pass<2;pass++) {
      for (let i=0;i<profileSize;i++) {
        let sum=0, wet=0;
        for (let j=Math.max(0,i-reach);j<=Math.min(profileSize-1,i+reach);j++)
          if (heights[at+4*j]) { sum+=line[j]; wet++; }
        next[i]=heights[at+4*i] ? sum/wet : 0;
      }
      line.set(next);
    }
    for (let i=0;i<profileSize;i++) rollers[at+4*i]=Math.round(line[i]);
  }
}
// Where each of the four sizes of the first page first breaks, its roller past half, in metres inside the full set's
// break (or where the water ends), kept in half metres in the last row of the heights, which nothing else reads.
// rollerAt() reads each of the two sizes a wave lies between where it stands against its own break.
function breakLeads(heights,rollers) {
  const leads=new Float32Array(4*profileSize);
  for (let i=0;i<profileSize;i++) {
    const at=[0,1,2,3].map(band=>{
      for (let j=0;j<profileSize;j++) {
        const k=4*(j*profileSize+i)+band, share=rollers[k];
        if (!heights[k]) return shoreStep*j;
        if (share>=127.5) return j ? shoreStep*(j-1+(127.5-rollers[k-4*profileSize])/(share-rollers[k-4*profileSize])) : 0;
      }
      return shoreStep*(profileSize-1);
    });
    for (let band=0;band<4;band++) leads[4*i+band]=Math.max(0,at[band]-at[3]);
  }
  // Along the beach as the rollers themselves (blendRollers()): where the first crossing jumps from one transect to the
  // next (up to 50 m at Zavial), a break line would step along the crest.
  const line=new Float32Array(profileSize), next=new Float32Array(profileSize);
  for (let band=0;band<4;band++) {
    for (let i=0;i<profileSize;i++) line[i]=leads[4*i+band];
    for (let pass=0;pass<2;pass++) {
      for (let i=0;i<profileSize;i++) {
        let sum=0, wet=0;
        for (let j=Math.max(0,i-3);j<=Math.min(profileSize-1,i+3);j++) if (heights[4*j+band]) { sum+=line[j]; wet++; }
        next[i]=wet ? sum/wet : line[i];
      }
      line.set(next);
    }
    for (let i=0;i<profileSize;i++) heights[2*profileBytes+4*i+band]=Math.min(255,Math.round(2*line[i]));
  }
}
const fillProfiles=(...sea)=>complete(traceProfiles(...sea));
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
    // First wet-to-dry crossing, never an isolated inland pool.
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
    // Follow this same wet transect seaward for waves above the main
    // set face. Stop at a dry cell instead of jumping across a reef.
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
      rollers[2*profileBytes+col]=encoded;
      const steps=encoded*outerLimit/(255*shoreStep);
      // Interpolate the original bed under the shifted breaking line.
      // This keeps the waterline fixed even for a larger set.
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
  // Skip discontinuous transects rather than drawing a line across a headland.
  let previous=null;
  for (let i=0;i<edge.length;i+=4) {
    const z=edge[i+2] ? (edge[i]*256+edge[i+1])/32 : null;
    if (z!==null && previous!==null && Math.abs(previous-z)>12) edge[i+2]=edge[i-2]=0;
    previous=z;
  }
  // A terminal sample carries no film. Ease out over the last 5 m
  // without blending its surveyed position against a missing one.
  for (let i=0;i<edge.length;i+=4) {
    if (!edge[i+2]) edge.fill(0,i,i+4);
    else if (!edge[i-2] || !edge[i+6]) edge[i+2]=255;
  }
}
// Match the filtered texture read when a surfer meets the same crest.
function profileAt(data,x,distance,group,page=0) {
  const u=Math.min(profileSize-1,Math.max(0,(profileSize-1)/2+x/lateralStep)), v=Math.min(profileSize-1,Math.max(0,distance/shoreStep));
  const i=Math.min(profileSize-2,Math.floor(u)), j=Math.min(profileSize-2,Math.floor(v));
  const band=Math.max(0,Math.min(3,4*group-1)), b=Math.min(2,Math.floor(band)), f=band-b;
  // The four texels round the point, each between two bands. Written out: every surfer reads this every picture.
  const k=page*profileBytes+(j*profileSize+i)*4+b, m=k+profileSize*4;
  const a00=data[k]+f*(data[k+1]-data[k]), a10=data[k+4]+f*(data[k+5]-data[k+4]);
  const a01=data[m]+f*(data[m+1]-data[m]), a11=data[m+4]+f*(data[m+5]-data[m+4]);
  return ((1-v+j)*((1-u+i)*a00+(u-i)*a10)+(v-j)*((1-u+i)*a01+(u-i)*a11))/255;
}

function offshoreShift(data,x,group) {
  if (group<=1) return 0;
  const u=Math.max(0,Math.min(profileSize-1,(profileSize-1)/2+x/lateralStep));
  const i=Math.min(profileSize-2,Math.floor(u)), k=2*profileBytes+4*i;
  const at=Math.min(4,16*(group-1)), b=Math.min(3,Math.floor(at));
  const sample=j=>j<0 ? 0 : data[k+j]+(u-i)*(data[k+4+j]-data[k+j]);
  return (sample(b-1)*(1-at+b)+sample(b)*(at-b))*outerLimit/255;
}
function waveProfile(data,x,distance,group) {
  if (group<=1) return profileAt(data,x,distance,group);
  const high=profileAt(data,x,distance,4*(group-1),1);
  if(group>=1.0625) return high;
  const base=profileAt(data,x,distance,1);
  return base+(high-base)*16*(group-1);
}

// Time for a roller two face heights long to pass at crest speed.
const rollerDuration = 'clamp(2.*face*k/omega,.18,.19*cycle)';

// Follow the lip this far along the beach, across it and past the bank, metres.
const lipHalf=110, lipReach=44, lipRun=15, lipWarp=.5;
// The throw runs along the crest as a peel: a metre further along, the crest throws once it has run peelSlope m
// further in, so the break runs along at c/peelSlope, at a peel angle of atan(peelSlope) between the crest and the
// trail of the break: 49 degrees, 4.5 m/s at 2.2 m. Surfable waves peel at 30 to 70 degrees (Walker 1974; Hutt,
// Black and Mead 2001), beach breaks at 40 to 55, points at 45 to 60 (lead, 1 Jan 2027). At .7 (35 degrees, 7 to 9
// m/s) a tube was in the picture for about a second. With 1.6 the front of a section was a cut from crest to trough
// at phone distance, while the fade of the lip went by the run of the column itself (lipCarry).
const peelSlope=1.15;
// A column that throws because the one beside it did breaks where the crest has run as far in as the peel holds it
// back, up to 12 m along the crest times peelSlope further in than where that one broke. The bar under it holds the
// same depth (it follows the contour), so it throws as hard as that one: its fade and the profile it throws from go
// by the run of the column the peel comes from. Before, the carried run itself faded the lip past 6 m, and every peel
// ended some 25 m from its peak (Amado, Tonel and Arrifana 31 Dec: tubes of 1 to 3 s).
const lipCarry=lipRun+12*peelSlope;
// The coarse memory of foam on the whole bay (waveMaps()): cells along and across, and from x, to x, from and to the distance
// offshore of the bent bank line, in metres. Wide enough for the beach and its flanks, deep enough for every profile.
const memoryCells=[256,128], memoryRange=[-464,464,-291,65];
// The line along the crest where it throws: this far to each side, in this many cells.
const throwHalf=128, throwCells=512;
const chopAmplitude = '(.012+.085*wind)*min(1.,face*2.)';
const sectionShader=`
uniform float face, closing, pitching, halfWidth;
// How much the section bands count where no bars are mapped: less at a point, where the crest meets the bank at more
// than 30 degrees and the break runs along it as its contour says (sectionBandsFor()).
uniform float sectionBands;
${bankShader}
float bankAt(float x) { return halfWidth>0. ? 29. : 29. + (1. - closing) * (6.*sin(.093*x) + 3.*sin(.21*x)); }
// How soon a section breaks as it runs on past the bank, per metre: see setTrains().
uniform float peelGain;
float waited=0.;
// The drawn crest's two slow bands, pinned in the middle of the line-up: peelBands() in JS.
float peelBands(float x,float phase){
  return ${peelLift.toFixed(3)}*(${crestSlow.map(([a,along,start,wave])=>`${a}*cos(${along}*x+(${start.toFixed(6)})+(${wave})*phase)`).join('+')}
    -(${crestSlow.map(([a,along,start,wave])=>`${a}*cos((${start.toFixed(6)})+(${wave})*phase)`).join('+')})*exp(-x*x/${(crestCentre**2).toFixed(1)}));
}
float peelDrive(float x,float bank,float crossed,float crestPhase){
  // Over mapped bars the peaks break first and peel along the crest in sections, smaller sections between them, the
  // gaps break late or not at all; on every beach the close-outs add theirs (barField()). Without bars the crest's
  // slow height bands place the sections (peelBands()): its high parts break first, the middle at its own bank.
  // Where the crest leads in plan (b, crestPlan()) the break of mapped bars waits as many metres as it leads
  // (peelWait() in JS).
  vec4 bar=texture2D(bankLine,vec2(x*.0009765625+.5,.5));
  float origin=5.1*bar.x-2.56, late=max(origin+bar.w*peelGain*min(0.,170.*bar.z-${planRange.toFixed(4)}),-2.56);
  waited=late-origin;
  return (1.-bar.w)*(1.-(1.-sectionBands)*(1.-bar.w))*peelBands(x,crestPhase)+.046875*sin(.65*x+crossed*.45)+late;
}
// How far inside a breaking section the last point lay, about .3 per metre of beach.
float seam=0.;
// The same without the wait of a leading crest over mapped bars: the bore's white inshore follows the crest's own
// arrival, as on a straight crest.
float crestSeam=0.;
// White water that would lie here if this part of the crest had broken, and the
// share of it that lies here in any case.
vec2 spill=vec2(0.);
float peeling(float x,float bank,float crossed,float crestPhase,float run){
  // Widen active peaks instead of forcing uniform breaking along
  // every crest. A shoulder grows at ~half the dominant lateral slope.
  // The .65 rad/m term and the slower bands can change
  // the drive by about .35 per metre. Keep a pitching transition
  // at least one face height wide, centred on the same threshold.
  float spread=.375+.25*max(0.,face-1.5)*pitching;
  seam=peelDrive(x,bank,crossed,crestPhase)+peelGain*run;
  crestSeam=seam-waited;
  return smoothstep(.375-spread,.375+spread,seam);
}
`;
const waves = `
uniform float clock, omega, k, wind;
uniform sampler2DArray seaHeight;
uniform float seaCells;
const vec4 seaPatch=vec4(187.,43.,9.7,2.3);          // PATCHES in gpu/sea.js
// How much of the last height was wind sea. The fragments have its slope already.
float lifted=0.;
${sectionShader}
uniform vec2 windVelocity;
uniform float excursion, groupSpeed, interval, between;
${setShader}
// How hard wave m breaks, 0 spills, 1 barrels, and whether its lip leaves as a sheet: worked out once for
// each wave in plungeTable(), row 0 of plunges (in setShader).
uniform float lipAny, shoreGrade;
// The open shoulder ahead of the peel: shoulderEase in JS.
uniform vec4 shoulderEase;
vec4 waveRow(float m,int row){
  return texelFetch(plunges,ivec2(int(mod(floor(m/6.2831853+.5),${plungeWaves.toFixed(1)})),row),0);
}
vec4 breakerOf(float m){ return waveRow(m,0); }
float plungeOf(float m){ return breakerOf(m).r; }
float throwsOf(float m){ return lipAny>0. ? step(.5,breakerOf(m).a) : 0.; }
// White water that the shape of a spilling or crumbling crest makes at the last point, 0 to 1.
float rollerFoam=0.;
// From where to where the white lies on the face, as spillWhite() above: top and toe below the crest in H, from
// the time t since the small lip landed (spillLands(), in √(H/g)).
// These three run in the loop of the heap's shell: without branches, which SwiftShader compiles there over and over.
// With them the shell took 100 s and 930 MB to compile on lip-tube3, without them 9 s and 240 MB (ship-r6: 20 s).
float spillDepth(float I){ return mix(.2+.85*I-.2*I*I,1.15*I*tan(radians(62.+13.*(1.-I/.15))),1.-step(.15,I)); }
float spillLands(float I){ return (.08+sqrt(.0064+1.2*spillDepth(I)))/.6; }
vec3 spillWhite(float I,float t,float along){
  float D=max(spillDepth(I),.05), clear=smoothstep(.24,.4,I);
  float byPlace=.08+.47*smoothstep(0.,1.,along)+.35*smoothstep(1.,2.2,along);
  // Before it lands: nothing yet, or the fold running down. After: the toe running on toward .9 H.
  float fold=.5*t+D, early=max(1.-step(-2.*D,t),step(1.,clear));
  vec3 before=mix(vec3(clear*fold,min(fold,byPlace),t),vec3(1.,0.,t),early);
  float byTime=D+(.9-D)*(1.-exp(-max(t,0.)/(2.5-1.5*I)));
  return mix(vec3(clear*D*max(0.,1.-t/(1.+.5*smoothstep(.35,.6,I))),min(byTime,byPlace),t),before,1.-step(0.,t));
}
// The roller on the face, from the crest to its toe: white from top to toe, and a low bulge thickest in its
// upper third that grows to .12 to .2 H over 2 sqrt(H/g) after the lip lands (research/sea_preview.md).
vec2 rollerOn(float depth,vec3 white,float I){
  if(white.y<=0.) return vec2(0.);
  float s=clamp(depth/white.y,0.,1.);
  float lift=(.12+.1*I)*smoothstep(0.,2.,white.z)*6.25*pow(max(s,1.e-5),.9)*pow(max(1.-s,1.e-5),2.1);
  return vec2(smoothstep(white.x-.04,white.x,depth)*(1.-smoothstep(white.y-.04,white.y+.02,depth)),lift);
}
// The throw as shares of the height, as lipSpan(), lipDrop() and lipTime() in JS.
float lipSpanOf(float P){ return ${lipThrow.span[0].toFixed(3)}+${lipThrow.span[1].toFixed(3)}*P; }
float lipDropOf(float P){ return ${lipThrow.drop[0].toFixed(3)}+${lipThrow.drop[1].toFixed(3)}*P; }
float lipTimeOf(float P){ return (${lipThrow.up.toFixed(3)}+sqrt(${(lipThrow.up**2).toFixed(4)}+${(2*lipThrow.fall).toFixed(2)}*lipDropOf(P)))/${lipThrow.fall.toFixed(2)}; }
// The age of a throw from the seconds since its crest passed the point where it throws, as lipAge() in JS.
float lipAgeOf(float P,float sec,float H){
  float T=lipTimeOf(P), grow=${lipThrow.grow[0].toFixed(3)}+${lipThrow.grow[1].toFixed(3)}*P, s=sec/sqrt(max(.1,H)/9.81)+.5*T;
  // Without branches: SwiftShader compiles every branch of the heap's loop over again (below).
  return mix(mix(.26+(s-grow)/T,.26*s/grow,step(s,grow)),s/T,step(s,0.));
}
// The receiving face under the lip, 0 at the crest to 1 where the tip lands, at the throw's age t. A soft throw curls
// over a face that steepens toward the middle. A hard one falls from a wall that drops at once below the lip and
// flattens out toward the landing, concave, as the backs of tubes look in photographs. While the lip flies (t .2 to
// .6) that wall stands up: a quarter of a squared ellipse, upright under the lip for half the drop and level where
// the tip lands, the back of a tube (Feddersen et al. 2023: a blunt back, the tube .26 to .5 as wide as long). Under
// the arched sheet of gpu/lip.js the air at impact is .30 H^2 for the hardest throw in a section drawn for it, .22
// at P .56 (the field: .2 to .42, the lab .23 to .37); the face at half height 76 to 79 degrees. Before the lip
// flies, and under throws weaker than P .3, the same quarter is rounder (exponent 1.6).
float cavity(float s,float P,float t){
  float u=clamp(s/.85,0.,1.), m=1.6+(.4+1.2*P)*smoothstep(.2,.6,t)*smoothstep(.3,.6,P);
  float wall=pow(max(1.-pow(max(1.-clamp(s/.9,0.,1.),0.),m),0.),1./m);
  return mix(u*(.5+u*(2.-1.5*u)),wall,min(1.,2.*P));
}
// The hardness of a throw from the shares of its span and drop (jetAnchor()), so they need not travel apart.
float plungeFrom(vec4 j){
  float r=j.y/max(.01,j.x);
  return clamp((${lipThrow.span[0].toFixed(3)}*r-${lipThrow.drop[0].toFixed(3)})/(${lipThrow.drop[1].toFixed(3)}-${lipThrow.span[1].toFixed(3)}*r),0.,1.);
}
uniform vec3 incidence;
uniform vec4 shelf[17], crossing;
uniform float rising;
uniform float bay[${baySize}];
uniform sampler2D profileHeight,profileRoller;
uniform float straighten, bankSlope;
float contour(float x) {
  float margin=max(0.,abs(x)-halfWidth);
  float j=${centreIndex}.+sign(x)*(min(8.,8.*abs(x)/halfWidth)+min(${centreIndex-8}.,margin/${flankStep}.));
  int i=int(min(${baySize-2}.,j));
  float t=j-float(i), a=bay[i], b=bay[i+1];
  float m=.5*(b-bay[i==0 ? 0 : i-1]), n=.5*(bay[i==${baySize-2} ? ${baySize-1} : i+2]-a);
  // Convert the shared derivative at each join into this segment's units.
  float factor=2.*(margin>0. ? ${8*flankStep}. : halfWidth)/(halfWidth+${8*flankStep}.);
  if(i==${centreIndex-8} || i==${centreIndex+8}) m*=factor;
  if(i==${centreIndex-9} || i==${centreIndex+7}) n*=factor;
  return mix(a,b,t*t*(3.-2.*t))+t*(1.-t)*((1.-t)*m-t*n);
}
vec4 bandWeights(float band) {
  return max(vec4(0.),1.-abs(vec4(1.,2.,3.,4.)-band));
}
float outerShift(float x,float group){
  if(group<=1.) return 0.;
  vec2 uv=vec2(.5+x/${(profileSize*lateralStep).toFixed(1)},1.-.5/${profileRows.toFixed(1)});
  return ${outerLimit.toFixed(1)}*dot(texture2D(profileRoller,uv),bandWeights(min(4.,16.*(group-1.))));
}
// The bank a column's lip follows its wave from: as far out as the biggest set waves throw there (outerShift() at
// its largest). A set wave that throws 20 m outside the ordinary bank was still the wave behind when it left the lip
// (lead, 1 Jan 2027: Amado's set waves threw a weak lip, the sheet fading in over its first second in the air).
float lipBank(float x){
  vec4 s=texture2D(profileRoller,vec2(.5+x/${(profileSize*lateralStep).toFixed(1)},1.-.5/${profileRows.toFixed(1)}));
  return bankAt(x)+${outerLimit.toFixed(1)}*max(max(s.r,s.g),max(s.b,s.a));
}
float crestGroup(float x,float m){
  float lull=between*(1.+.14*cos(.39*m+x*.021));
  return groupHeight(m/omega,omega,interval,lull,.94+.06*cos(.72*m+x*.037));
}
float crestBank(float x,float m){
  return bankAt(x)+outerShift(x,crestGroup(x,m));
}
float alongWave(float x, float d) {
  return dot(incidence.xy,vec2(x,d-29.));
}
float phaseAt(float x, float d, float time) {
  // Preserve the model heading at the takeoff point. A sinusoid alone
  // adds a systematic sideways slope there, even for head-on waves.
  // The crest's plan at x (crestPlan(), b of bankLine): metres seaward of the straight crest of the forecast heading.
  return k*alongWave(x,d+(${planRange.toFixed(4)}-170.*texture2D(bankLine,vec2(x*.0009765625+.5,.5)).z)*(1.-smoothstep(29.,${29+planFade}.,d))) + omega*(time-2.);
}
// The crest to follow in this column. Hold on to it well past the bank, so
// that late shoulders still throw, and take up the next one 2 radians out.
// How far past the bank wave m throws at x, metres. A section that lets go takes the crest beside
// it along, at 4 to 5 m/s at the least, so the break runs on and never ends in a cut.
// Worked out once for each wave, as the crest passes: see waveMaps().
uniform sampler2D throws;
// From the bank of its crest there and the time that crest crossed it (jetSection() has both at hand).
float throwFrom(float x,float m,float bank,float crossed){ return (.375-peelDrive(x,bank,crossed,m))/peelGain; }
float throwAlone(float x,float m){
  float bank=crestBank(x,m);
  return throwFrom(x,m,bank,clock-(phaseAt(x,bank,clock)-m)/omega);
}
// With it, the run of the column the peel comes from (lipCarry).
vec2 throwRun(float x,float m,float bank,float crossed){
  if(abs(x)>${(throwHalf-1).toFixed(1)}) return vec2(max(-7.,throwFrom(x,m,bank,crossed)));
  return textureLod(throws,vec2(.5+x*${(.5*(throwCells-1)/throwCells/throwHalf).toFixed(8)},.25+.5*mod(floor(m/6.2831853+.5),2.)),0.).rg;
}
float carrier(float phase){ return 6.2831853*floor((phase+2.)/6.2831853); }
// A number from 0 to 1 of its own for each wave, from the phase m of its crest (carrier()), and another for each
// salt. Patterns in the white water and the crest take their phase from it, so no two waves break alike; the
// phase itself repeated them every wave or every ten. Exact in single precision: the permutation of simplex noise,
// mod 289, so the same 289 waves come round about every hour.
float permute289(float x){ return mod((34.*x+1.)*x,289.); }
float waveSeed(float m,float salt){ return permute289(permute289(mod(floor(m/6.2831853+.5),289.))+17.*salt)/289.; }
// The wave of the last throw solved (jetSection()), for its patterns in receiverAt().
float jetWave=0.;
float compression(float dz) { return 1.-smoothstep(.32,.80,dz/.05); }
// The share of a wave breaking, band 1 to 4 of the first page's sizes (a quarter to the full set): each of the two
// sizes it lies between read where it stands against its own break (breakLeads() in JS), so that it breaks once,
// between their places, and then runs in as a bore (Dally, Dean & Dalrymple 1985). Both read at the same row were two
// breaks: partly white where the larger size breaks, the face standing up again, and a second break where the smaller
// does (Florian, 1 Jan 2027; 26 to 38 of 75 sizes at Arrifana, Amado and Tonel). Seaward of its own break a size
// is not breaking yet; there the first row holds only the share of the first cell, as for the full set.
float rollerAt(float x,float distance,float band,vec4 here){
  float u=.5+x/${(profileSize*lateralStep).toFixed(1)}, lo=floor(band);
  vec4 w=bandWeights(band), lead=127.5*texture2D(profileHeight,vec2(u,1.-.5/${profileRows.toFixed(1)}));
  vec4 a=vec4(equal(vec4(1.,2.,3.,4.),vec4(lo))), b=vec4(equal(vec4(1.,2.,3.,4.),vec4(lo+1.)));
  float own=dot(lead,w), fromA=distance-own+dot(lead,a), fromB=distance-own+dot(lead,b);
  // A size read further in than it stands keeps at least its share here: near the sand the row it reads is dry.
  return dot(max(texture2D(profileRoller,vec2(u,(.5+clamp(fromA/${shoreStep.toFixed(1)},0.,${(profileSize-1).toFixed(1)}))/${profileRows.toFixed(1)})),here*step(distance+.01,fromA)),w*a)
           *mix(1.,step(0.,fromA),smoothstep(0.,2.,distance-fromA))
        +dot(max(texture2D(profileRoller,vec2(u,(.5+clamp(fromB/${shoreStep.toFixed(1)},0.,${(profileSize-1).toFixed(1)}))/${profileRows.toFixed(1)})),here*step(distance+.01,fromB)),w*b)
           *mix(1.,step(0.,fromB),smoothstep(0.,2.,distance-fromB));
}
// The share breaking at a distance inside the bank, as sampleProfile() gives it for the bore and for breaking again.
float rollerBefore(float x,float distance,float group){
  float high=clamp(16.*(group-1.),0.,4.);
  vec2 uv=vec2(.5+x/${(profileSize*lateralStep).toFixed(1)},(.5+clamp(distance/${shoreStep.toFixed(1)},0.,${(profileSize-1).toFixed(1)}))/${profileRows.toFixed(1)});
  return max(0.,1.-high)*rollerAt(x,distance,clamp(4.*group,1.,4.),texture2D(profileRoller,uv))
    +dot(texture2D(profileRoller,uv+vec2(0.,${profileSize.toFixed(1)}/${profileRows.toFixed(1)})),bandWeights(high));
}
vec4 sampleProfile(float x,float distance,float group,float offshore){
  // Clamp within each texture page so offshore samples never read
  // the final, dry row of the preceding page.
  float row=clamp(distance/${shoreStep.toFixed(1)},0.,${(profileSize-1).toFixed(1)});
  vec2 uvBed=vec2(.5+x/${(profileSize*lateralStep).toFixed(1)},(.5+row)/${profileRows.toFixed(1)});
  vec4 weights=bandWeights(clamp(4.*group,1.,4.));
  vec4 heightBands=texture2D(profileHeight,uvBed);
  float attenuation=1.5*dot(heightBands,weights);
  vec4 rollers=texture2D(profileRoller,uvBed);
  float activeRoller=rollerAt(x,distance,clamp(4.*group,1.,4.),rollers);
  if(group>1.){
    vec2 uv=uvBed+vec2(0.,${profileSize.toFixed(1)}/${profileRows.toFixed(1)});
    float high=min(4.,16.*(group-1.));
    vec4 upper=bandWeights(high);
    float baseWeight=max(0.,1.-high);
    attenuation=baseWeight*attenuation+1.5*dot(texture2D(profileHeight,uv),upper);
    activeRoller=baseWeight*activeRoller+dot(texture2D(profileRoller,uv),upper);
    // Compare with the smaller waves at the same physical depth.
    float lowerRow=clamp((distance-offshore)/${shoreStep.toFixed(1)},0.,${(profileSize-1).toFixed(1)});
    vec2 lower=vec2(uvBed.x,(.5+lowerRow)/${profileRows.toFixed(1)});
    heightBands=texture2D(profileHeight,lower);
    rollers=texture2D(profileRoller,lower);
  }
  return vec4(attenuation,activeRoller,1.5*heightBands.w,dot(rollers,vec4(weights.yzw,0.)));
}
// One of the two shares of sampleProfile() alone, .y from profileRoller, .x/1.5 from profileHeight: half its
// look-ups, and a third of its code in the heap's loop on a phone (72 K).
float profileBand(sampler2D map,float x,float distance,float group){
  vec2 uv=vec2(.5+x/${(profileSize*lateralStep).toFixed(1)},(.5+clamp(distance/${shoreStep.toFixed(1)},0.,${(profileSize-1).toFixed(1)}))/${profileRows.toFixed(1)});
  float high=clamp(16.*(group-1.),0.,4.);
  return max(0.,1.-high)*dot(texture2D(map,uv),bandWeights(clamp(4.*group,1.,4.)))
        +dot(texture2D(map,uv+vec2(0.,${profileSize.toFixed(1)}/${profileRows.toFixed(1)})),bandWeights(high));
}
vec3 unfolded(vec3 base, float time, vec2 cell, out vec4 crest,out float H,out float frontAge) {
  frontAge=0.; rollerFoam=0.;
  float stepAngle=k*dot(abs(incidence.xy),cell);
  float x = base.x, d = -base.z;
  float bank = bankAt(x);
  float bow=halfWidth>0. ? contour(x) : 0.;
  // Outside the fitted section keep breaking at the last sampled offset.
  float beach = halfWidth>0. ? 1.-smoothstep(400.,465.,abs(x)) : 1.;
  float phase = phaseAt(x,d,time);
  float delay=0., shoal=1., sidePhase=0., sideAmp=0., sidePass=0.;
  if(d>65.){
    // Keep the surveyed bend in the break. Offshore, measure progress
    // along the shelf in the original beach frame rather than translating
    // the whole swell by the bend of the shore.
    float r=d-65., f=min(1.,r/straighten);
    float rateOff=1.+bow*6.*f*(1.-f)/straighten;
    float u=(r+bow*f*f*(3.-2.*f))/50.;
    int j=int(min(15.,u));
    vec4 a0=shelf[j], b0=shelf[j+1];
    vec4 delta=b0-a0;
    // A continuous phase gradient keeps the normals from forming seams.
    vec4 m=j==0 ? vec4(50.*k,50./groupSpeed,50.*rising,delta.w) : .5*(b0-shelf[j-1]);
    vec4 n=j==15 ? delta : .5*(shelf[j+2]-a0);
    float t=min(1.,u-float(j));
    vec4 path=mix(a0,b0,t*t*(3.-2.*t))+t*(1.-t)*((1.-t)*m-t*n);
    path+=max(0.,u-16.)*vec4(delta.x,delta.y,0.,delta.w);
    vec4 rate=6.*t*(1.-t)*delta+(1.-t)*(1.-3.*t)*m+t*(3.*t-2.)*n;
    // The tangent used to cancel the bend at takeoff must also disappear.
    // Fade it over at least three times the phase offset, keeping the
    // offshore derivative positive even at the ends of steeply tilted bays.
    float tilt=bankSlope*x, span=length(vec2(48.,3.*tilt));
    vec3 initial=vec3(k,1./groupSpeed,shelf[0].w/36.);
    vec3 q=clamp((path.xyw-shelf[0].xyw)/(initial*span),0.,1.);
    vec3 ease=q*q*(3.-2.*q), slope=6.*q*(1.-q);
    path.xyw-=initial*tilt*ease;
    vec3 gradient=vec3(1.)-tilt*slope/span;
    vec3 lateral=bankSlope*(ease-slope*q*(9.*tilt*tilt/(span*span)));
    // One more look-up of the bend, not two: each costs 1.4 K of the 72 K a phone compiles in the heap's loop.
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
  // Group velocity carries the illustrative envelope from the shelf.
  float localTime = time-2.+alongWave(x,d)/groupSpeed+delay;
  float lull = between*(1.+.14*cos(.39*phase+x*.021));
  float group = groupHeight(localTime,omega,interval,lull,.94+.06*cos(.72*phase+x*.037));
  float offshore=outerShift(x,group);
  bank+=offshore;
  // The wave grows until just outside its own bank, and there has exactly the forecast height.
  if(d<=65.){
    float room=65.-bank, lead=min(7.,.2*room), u=clamp((d-bank-lead)/(room-lead),0.,1.);
    shoal=1.+(shelf[0].z-1.)*u*u*(3.-2.*u)+u*u*(u-1.)*(room-lead)*rising;
  }
  // Spread the overturning crest across a wider zone for long orbital excursions.
  float db = (d-bank)/max(1.,.21*excursion);
  vec4 profile=sampleProfile(x,bank-d,group,offshore);
  float attenuation=profile.x, activeRoller=beach*profile.y;
  // This wave's own plunge on its front and crest. Toward the trough before the next crest it eases to the
  // hour's, where one wave hands over to the next, or the sea would step there.
  float plunge=pitching, jetted=0.;
  if(activeRoller>0.){
    float m=carrier(phase), held=phase-m, own=smoothstep(-2.,-1.4,held)*(1.-smoothstep(3.6,4.2,held));
    plunge=mix(pitching,plungeOf(m),own);
    // Where its lip leaves as a sheet, lip.js draws the throw. Elsewhere the face itself folds.
    jetted=own*throwsOf(m);
  }
  float inside=activeRoller*(1.-smoothstep(-10.,0.,db));
  // Where the white water has died down and the wave breaks again further in, on an inner bar or on the
  // sand, it breaks as the slope there makes it, whatever it did on the bank (below).
  float fresh=0.;
  // Only where it had died down: 3 or 8 m before, under .1 to .3. A bore still breaking keeps running in as one,
  // also where its share steps up again, as at Zavial's point, where the transects mixed along the beach (blendRollers())
  // break 30 to 60 m apart and drop out where they run dry (Florian, 1 Jan 2027).
  if(inside>0. && db<-8.){
    float near=rollerBefore(x,bank-d-3.,group);
    fresh=smoothstep(.05,.35,activeRoller-beach*near)*(1.-smoothstep(.1,.3,beach*min(near,rollerBefore(x,bank-d-8.,group))));
  }
  float breaking=activeRoller*smoothstep(-12.,0.,db)*(1.-smoothstep(0.,7.,db));
  float peak = cos(phase), slope = sin(phase);
  float toBank=bank-d+slope/(k*max(.38,incidence.y)), run=max(0.,toBank);
  float lip=peeling(x,bank,time-(bank-d)*k*incidence.y/omega,phase-slope,run);
  // How near the peel is, 0 to 1, from the metres this column still runs on before it begins to break (where the
  // lip of peeling() leaves 0, peelGain a metre): the open shoulder well ahead of it is a swell still, and stands up
  // as the peel comes near (shoulderEase). From there on, all of it as before. .125*(f+abs(f)) is .25*max(0.,f) of the
  // spread in peeling() to the bit, and peelGain is .065 or more (setTrains()). The run turns in over a metre at the
  // bank instead of at a corner, or the shoulder creases along it (trial c2); it is never less, so where the lip has
  // begun nearPeel stays 1.
  float nearPeel=1.-smoothstep(shoulderEase.x,shoulderEase.y,run-.5*(toBank+sqrt(toBank*toBank+1.))-(seam+.125*(face-1.5+abs(face-1.5))*pitching)/peelGain);
  // A shoulder keeps its height inside the bank until the peel reaches it; only then does the bore lose it
  // as the profile says. It shrank from the bank on, before it broke (wavecheck, 31 Dec 2026).
  float loss=group*mix(1.,mix(max(attenuation,1.),attenuation,lip),beach*(1.-smoothstep(0.,6.,db)));
  // Only the height follows the peaks. The forecast and the bed alone decide where it breaks.
  float a = .5*face*loss*shoal*crestRise(x,phase,d-bank);
  a*=lag;
  float leans=breaking*mix(shoulderEase.z,1.,nearPeel);
  float travel = min(.72/k,excursion*loss*shoal*lag*(1.+.39*leans));
  float p2 = peak*peak;
  // Remove harmonics before their phase spans half a cycle per grid cell.
  vec3 pass = 1.-smoothstep(vec3(1.2),vec3(3.14),stepAngle*vec3(1.,2.,3.));
  float form = (pass.x*peak + pass.y*.18*(2.*p2-1.) + pass.z*.05*peak*(4.*p2-3.))/1.05;
  // Swell that feels the bottom gathers into narrow crests with long flat troughs between them
  // (cnoidal waves), and leans toward the beach. From the shore those are the dark lines on the sea.
  // They stay narrow up to the bank and ease back 15 to 40 m inside, where the bores take over. Near the
  // bank as narrow as a solitary wave in depth H/.78, 3.5 far out; a cell must hold the narrower crest.
  float narrowness=mix(clamp(.27/max(.01,k*k*face*face),3.5,8.),3.5,smoothstep(28.,200.,d-bank));
  float gathered=smoothstep(-40.,-15.,d-bank)*(1.-smoothstep(200.,420.,d-bank))*(1.-smoothstep(.3,1.2,stepAngle*sqrt(narrowness/3.5)));
  // Shoaling swell pitches forward: its back grows long against its front as the Ursell number Ur = 3/8 H k/(kh)^3
  // grows (Elgar & Guza 1985; Doering & Bowen 1995). Ruessink et al. (2012) give the asymmetry, and with it the wave
  // form of Abreu et al. (2010) a back from crest to half height 1.75 times the front's at Ur 2, 2 at Ur 3, 2.3 at
  // Ur 6. Here Ur of this wave, in the depth H/.78 at the bank rising 1:40 outside it (Green's law): As about -.1 two
  // wavelengths out, -.45 one out, -.7 seconds before the bank. It was 0, the back as steep as the front (Lorenz,
  // 1 Jan 2027). Behind the crest only, its width grows by that ratio; the front, the crest's height and place and
  // the trough stay. The ratio squared divides the exponent, and eases off toward the trough where the sides meet.
  float ursell=pow(max(0.,2.24*group/(omega*omega*max(.1,face))),1.82)*pow(1.+.0195*max(0.,d-bank)/max(.1,face),-4.17);
  float pitched=1.+1.45*ursell/(ursell+3.26), backWidth=1.+(pitched*pitched-1.)*smoothstep(-.15,.15,slope)*smoothstep(-1.,0.,peak);
  float narrow=exp(narrowness*(cos(phase+.55*slope)-1.)/backWidth);
  form=mix(form,2.*narrow-.5,gathered);
  float y=a*form;
  if(sideAmp>0.) y=y*sqrt(1.-sideAmp*sideAmp)+a*sideAmp*sidePass*cos(sidePhase);
  float cap = max(0.,peak);
  float z = -d + pass.x*travel*slope*incidence.y + leans*a*(.26*peak+.19*cap*cap*cap*cap);
  // Orient gravity waves in the local downwind frame, including the
  // cross-shore offset of a curved bank. Positive z points shoreward.
  float breeze=length(windVelocity);
  vec2 axis=breeze>.1 ? windVelocity/breeze : vec2(0.,1.);
  vec2 fetch=mat2(axis.y,axis.x,-axis.x,axis.y)*vec2(x,-d-bow);
  // Limit the energy where neighbouring vertices would see more than half a cycle.
  float stepLength=max(max(cell.x,cell.y),.05);
  // The moving lip spans about .70 H. Prevent short ripples under
  // that footprint from accelerating the entire sheet up and down.
  // Approximate a low-pass filter over the diameter of the roll.
  float radius=.70*a;
  float sheet=plunge*smoothstep(.9,1.5,2.*a)*(1.-smoothstep(5.,14.,abs(db)));
  // Continue the same footprint through the aerated bore after landing.
  // Even an unbroken steep face compresses short wind waves.
  // Filter geometry over the local crest footprint as it shoals,
  // keeping the trough ripples intact.
  float ridge=beach*smoothstep(.35,.95,a)*(1.-smoothstep(12.,28.,abs(db)));
  sheet=max(max(sheet,inside),ridge)*smoothstep(.1,.82,peak);
  vec2 lies=vec2(x,-d-bow);
  lifted=textureLod(seaHeight,vec3(lies/seaPatch.x,0.),max(0.,log2(stepLength*seaCells/seaPatch.x*1.6))).x/(1.+sheet*radius*radius*1.6)
        +textureLod(seaHeight,vec3(lies/seaPatch.y,1.),max(0.,log2(stepLength*seaCells/seaPatch.y*1.6))).x/(1.+sheet*radius*radius*7.);
  y+=lifted;
  // Cross two smaller wave trains at different angles and periods. On the slopes of the swell only: on its
  // crest and in its trough they made small waves 12 to 28% higher than the forecast (wavecheck, 31 Dec 2026).
  float crossSea = 1.-smoothstep(22.,95.,abs(x)+abs(d-29.));
  y += a*crossSea*(1.-p2)*(.08*sin(x*.37+d*.43+time*1.8)+.055*sin(d*.62-x*.24+time*2.48));
  // Turn the front of a steep crest over before it collapses. Limit
  // the fold to well sampled parts of the mesh and the larger set waves.
  H=2.*a;
  float outer=incidence.y<.3 ? 1. : smoothstep(${(lipHalf-5).toFixed(1)},${lipHalf.toFixed(1)},abs(x));
  // Breaking again inside, or for the first time where a smaller wave gets to its own bar: as hard as that
  // wave breaks, and within a few metres of the waterline as the sand makes it. Battjes (1974): spilling under
  // an Iribarren number tan(beta)/sqrt(H/L0) of about .4, plunging above, dumping on steep sand under a long
  // swell even when small (shoreBreak(), where the profile is dry six metres further in).
  float again=0.;
  if(fresh>0.){
    float surfSimilarity=shoreGrade/sqrt(max(.05,H)*omega*omega/61.62);
    again=smoothstep(.05,.065,shoreGrade)*clamp(.15+.75*(surfSimilarity-.4),0.,.8)
         *(1.-smoothstep(.05,.2,1.5*profileBand(profileHeight,x,bank-d+6.,group)));
    again=max(again,.8*plunge*(1.-jetted));
  }
  // A crest that does not throw a sheet folds its own front over: a crumbling top .1 to .2 H, an
  // outer section that throws the whole fold.
  float curl=max(outer,1.-jetted)*breaking*plunge*smoothstep(.5,1.6,face*group)*(.23+.77*lip)
             *smoothstep(.3,.83,peak)*(1.-smoothstep(.12,.32,stepAngle));
  curl=max(curl,fresh*again/.8*smoothstep(.2,.6,H)*smoothstep(.3,.83,peak)*(1.-smoothstep(.12,.32,stepAngle)));
  float nose=smoothstep(-.22,.04,slope)*(1.-smoothstep(.04,.43,slope));
  float drop=smoothstep(-.13,.04,slope)*(1.-smoothstep(.04,.23,slope));
  float wall=smoothstep(.05,.28,-slope)*(1.-smoothstep(.29,.85,-slope));
  z+=a*curl*(1.02*nose-.21*wall);
  y+=a*curl*(.23*nose-.34*drop-.55*wall);
  // Distinguish the aerated leading edge from the bubbles it leaves behind.
  // After breaking compare this roller with a full set at the same depth.
  // The two heights tend towards the same stable height in shallow water.
  float localGroup=min(1.,loss/max(1./170.,profile.z));
  // An open shoulder can keep peeling until even the smaller crests
  // overturn here. Sample the next lower height band at this depth.
  // The 29 m grid origin is not a distance to the beach.
  float fill=profile.w;
  // Measured from where the peel reaches this part of the crest, not from the bank: an open shoulder runs on unbroken
  // until the peel comes (nearPeel), and only 16 m after that is it all white. From the bank it went white as one
  // wall 10 to 16 m in, wherever the peel still was (Amado 1 Jan 10:00: 31 m/s along the crest, 11 degrees).
  float settled=fill*smoothstep(0.,16.,min(run,(seam-.375)/peelGain));
  float bore=inside*mix(lip,1.,settled);
  spill=vec2(max(inside,breaking),settled);
  // The bore is white only once its crest has broken: from where a small lip lands after the face stands
  // vertical (spillLands()), or where a thrown sheet lands (receiverAt() holds it back there). Not as soon
  // as the crest crosses the bank, which laid slabs of white on faces that had not broken yet.
  float onset=1.;
  // Steepen the incoming face gradually, then retain the developed bore.
  if(activeRoller>0. && incidence.y>.38 && H>.1){
    float angle=mod(-phase,6.2831853);
    float rate=k*incidence.y;
    float age=(slope+(bank-d)*rate)*sqrt(9.81/face)/omega;
    // The front of the bore turns into the open face over some ten metres of
    // crest. As quick as the lip, the step would run down to the flat water.
    // It develops as the age passes 1.5 to 2.55, over at least 4 m of water: near the crest the age moves by up to
    // (1+|cos phase|) rate sqrt(g/face)/omega a metre, .57 at Arrifana, and its 1.05 then fell within 1.8 m, a row of
    // the far sea. The approach dropped from .99 to .3 and the profile jumped with it from one row to the next, a dark
    // crease along the shoulder where the surfers sit (the realism critic's #8, phone Arrifana, -5.9 L*; farm debugs
    // 007co-cr: the energy term alone, at db 5).
    float ageWindow=max(1.05,4.*(1.+abs(peak))*rate*sqrt(9.81/face)/omega);
    float developed=mix(smoothstep(-1.2,2.1,seam),1.,settled)*smoothstep(2.025-.5*ageWindow,2.025+.5*ageWindow,age);
    // sin(phase) also vanishes at the trough. Keep its depth unchanged.
    float approach=smoothstep(-10.,-.75,age)*(1.-developed)*smoothstep(-.85,-.12,peak)
       *smoothstep(.04,.55,activeRoller)*(1.-smoothstep(12.,34.,abs(db)));
    // Retain the shoaling profile on the open shoulder until the
    // peeling section reaches it. Foam can spread ahead of the lip.
    float shape=approach+inside*developed;
    if(shape>0.){
      // Shorten the front and lengthen the back in displaced space.
      float orbital=1.-travel*rate*incidence.y;
      // Across 2H a harmonic phase of 2pi/3.7 drops about .73H
      // (20 degrees). Let turbulent sections reach the toe unevenly.
      float boil=sin(1.53*x-2.4*time)*cos(.76*x+1.7*time);
      // The front gathers from about six face heights offshore to two when
      // it throws, three when it spills. Its foot drops to the trough right
      // there, so the whole forecast face stands in front of the surfer.
      // Along the crest the peaks lead and the shoulders lag behind.
      float ahead=uneven*(3.2*crestLead(x,phase-slope)+1.6*sin(.113*x+.31*(phase-slope)+1.7));
      ahead/=1.+.6*abs(ahead);
      // Toward the edges of this block (incidence .38, H .1) the onset fades to the "at once" outside it, or the
      // white steps on and off along the crest where refraction carries a crest across them (critics, round 2).
      float gated=smoothstep(.38,.48,incidence.y)*smoothstep(.1,.18,H);
      // How white the bore may be, from the time since the crest stood vertical (√(H/g)): none before the small lip
      // lands, all a .3 later (boreOnset() in JS). Its landing once, for the roller below as well.
      float since=(age+ahead+.35)*sqrt(face/max(.1,H)), lands=spillLands(.8*plunge);
      onset=mix(1.,max(developed,smoothstep(-.1,.3,since-lands)),gated);
      float gather=smoothstep(-3.4,-.35,age+ahead)*mix(shoulderEase.w,1.,nearPeel);
      // A barrel stands up steepest of all.
      float width=mix(mix(5.6,mix(3.3,2.05-.3*smoothstep(.6,1.,plunge),smoothstep(0.,.3,plunge)),gather)*(1.-.42*ahead),2.7+.4*crossSea*boil,developed);
      // Use the sinusoidal displacement already applied to z. The
      // tangent at the crest overestimates compression down the face.
      angle+=travel*rate*incidence.y*slope;
      float front=clamp(width*H*rate,.24,3.14159265);
      // Martins et al. (2018), Fig. 4e. A developed roller spans
      // about 2.9 local wave heights. Use crest speed to estimate the
      // duration in the foam shader, capped at half a cycle.
      // Approximate gradual growth over two roller lengths.
      float toe=min(.5*run,2.91*H);
      frontAge=developed*min(3.14159265,toe*rate/orbital)/omega*smoothstep(.2,.3,H);
      // The face, t from the crest (0) to its foot (1), as a share P of the height: (1-t)^n (1+nt). It is level at
      // both ends, so the crest is round and the foot runs into the trough without a crease, and it is steepest
      // a 1/n of the way down. A plunging face is hollow, steepest high up: n from 2.5 to 4. Spilling fronts stay
      // straighter. Behind the crest the narrow back of a crest in shallow water over a flat trough, as long
      // against the face as the shoaling has made it (narrow and backWidth, above). A developed bore keeps the
      // long saw-tooth back. Crest .82 H above still water, trough .18 H below.
      // Over the top, from .1 of the face behind the crest to .4 in front, the back bends into the face mirrored
      // about the crest, with a weight whose own bend ends at zero: the face bends 4 to 10 times as tightly as the
      // back, and the change drew a line along the crest; blending into the unmirrored face left a groove behind
      // it (VFX critic, 31 Dec 2026). The crest stays at the angle 0 and 3 to 7 degrees steeper below it.
      float s=angle>3.14159265 ? angle-6.2831853 : angle, t=s/front, n=2.5+3.*gather*mix(.15,.42+.08*plunge,smoothstep(0.,.3,plunge))*(1.-.6*developed);
      float back=cos(3.14159265*(t<1. ? abs(s) : 6.2831853-s)/(6.2831853-front)), span=2.-front/3.14159265, q=clamp(2.*t+.2,0.,1.);
      float P=mix(mix(exp(2.4*narrowness*span*span*(back-1.)/backWidth),.5+.5*back,developed),pow(max(1.-abs(t),0.),n)*(1.+n*abs(t)),q*q*q*(q*(q*6.-15.)+10.)*step(t,1.));
      float energy=pass.z*shape*smoothstep(.25,.8,H);
      y+=a*energy*(2.*P-.83+.33*gathered-form);
      // A crest that spills or crumbles turns white where its small lip lands, from the moment the crest
      // stands vertical (the face has gathered), and the white runs down the face and along the crest
      // (spillWhite()). It rides on the face as a low bulge that ends in a toe, until the bore takes over.
      // Where a lip throws, its landing makes the white instead (receiverAt()).
      float spilling=max(outer,1.-jetted)*breaking*smoothstep(.3,.45,seam);
      if(max(spilling,fresh)>0. && abs(t-.5)<.5){
        // Its clock runs from the crest standing vertical, and no faster than its share of breaking grows
        // where a smaller wave breaks inside the bank.
        float depth=1.-P, I=.8*plunge;
        float along=max(0.,seam-.3)/(.3*max(.4,H));
        // Where it breaks again further in, it begins as the crest gets there: the time since its lip landed.
        float inner=smoothstep(.3,.7,fresh/(fresh+spilling+1.e-4));
        float late=mix(min(since-lands,6.*activeRoller),3.*fresh,inner); along=mix(along,9.,inner); I=mix(I,again,inner);
        vec2 roll=max(spilling,fresh)*rollerOn(depth,spillWhite(I,late,along),I);
        roll.y*=1.-developed*(1.-inner);
        y+=pass.z*H*roll.y;
        rollerFoam=roll.x*gated;
      }
    }
  }
  // In shallow water a crest stands high over a long flat trough. Near the
  // bank about 73% of the height lies above the still level, so a trough
  // cannot dig into the bed. The height itself does not change. The narrow crests stand that high already.
  y+=(.46-.33*gathered)*a*beach*(1.-smoothstep(8.,45.,db))*smoothstep(.2,.9,H);
  crest=vec4(phase,lip*breaking*(1.-.69*curl*(1.-.72*drop)),bore*onset,mix(group*shoal*lag,localGroup,inside));
  // The grid, board and spray all use the same shore-relative coordinates.
  // Keep the denser grid rows centred on the surveyed depth contour.
  z-=bow;
  return vec3(x,y,z);
}
vec3 unfolded(vec3 base,float time,vec2 cell,out vec4 crest,out float H){
  float ignored;
  return unfolded(base,time,cell,crest,H,ignored);
}
// At a fixed cross-shore section solve phase = m, then sample the
// original Dally-attenuated surface at that crest. The jet and its
// receiving face share one clock and the same displaced point C.
// How far and deep it throws follows the wave's own plunge (lipSpanOf() and lipDropOf()), from
// the moderate tank plunger of Erinin et al. (2023), table 2, to the barrels of our judged photos.
// Similarity sketch using local H as the formation height, not a measured barrel forecast.
// jetSection() solves the section and the throw; d is where the crest stands, below -1000 with no sheet to place.
vec4 jetSection(float x,float m,float time,out float d){
  d=-1.e4; jetWave=m;
  float P=plungeOf(m);
  if(throwsOf(m)<=0. || incidence.y<.3 || face<=1.) return vec4(0.);
  float group=crestGroup(x,m);
  float shift=outerShift(x,group), bank=bankAt(x)+shift;
  float over=(phaseAt(x,bank,time)-m)/omega;
  if(over<-3. || over>14.) return vec4(0.);
  // A section throws once peeling() passes its midpoint. Solve that for the
  // distance run past the bank, then time the lip from the crest's passage
  // there. Neighbouring columns let go one after the other at full size.
  vec2 line=throwRun(x,m,bank,time-over);
  float run=line.x, own=min(line.y,line.x), past=clamp(run,-7.,${lipCarry.toFixed(1)});
  float a=(phaseAt(x,bank-past,time)-m)/omega;
  if(a>5.) return vec4(0.);
  // Once launched, the sheet follows the crest but retains its
  // formation dimensions. Resampling every bed cell during flight
  // would reopen and collapse the same cavity several times.
  // Two metres in, where the profile has the wave breaking in full. At the bank itself it holds only the
  // share of a cell that breaks, which took most of the throw from the peaks that go first.
  vec4 formed=sampleProfile(x,max(2.,clamp(own,-7.,${lipRun.toFixed(1)})),group,shift);
  // As high as the face it leaves: a shoulder holds its height until it breaks (unfolded()). Whether it throws
  // follows its own face, never the height it holds (w below).
  float H=face*group*max(formed.x,1.)*crestRise(x,m,0.);
  // Late shoulders spill: further in, the bore has reached them before they
  // could throw. The roller vanishes where the wave reforms.
  float strength=smoothstep(0.,.35,formed.y)*(1.-smoothstep(6.,${lipRun.toFixed(1)},own));
  float w=smoothstep(.8,1.5,H*min(formed.x,1.))*strength*(1.-smoothstep(${(lipHalf-5).toFixed(1)},${lipHalf.toFixed(1)},abs(x)));
  // A short crest can reach its shifted bank just after selection.
  // Fade at the carrier handoff and as the crest comes into range.
  float edge=phaseAt(x,lipBank(x),time)-m;
  w*=smoothstep(-2.,-1.5,edge)*(1.-smoothstep(3.7,4.28,edge))*smoothstep(-3.,-2.4,over);
  d=29.+(m-omega*(time-2.)-k*incidence.x*x)/(k*incidence.y);
  for(int j=0;j<4;j++) d-=(phaseAt(x,d,time)-m)/(k*incidence.y);
  float t=lipAgeOf(P,a,H);
  // Outside the throw there is no sheet. A negative weight carries only its
  // white water: held back before, alive after until the bore takes over.
  if(t<-1.5 || t>2.75) return vec4(lipSpanOf(P)*H,0.,t<0. ? -9. : 9.,-w*(1.-smoothstep(3.2,5.,a)));
  return vec4(lipSpanOf(P)*H,lipDropOf(P)*H,t,w);
}
// The same with the crest C the sheet leaves from, sampled on the surface itself.
vec4 jetAnchor(float x,float m,float time,out vec3 C){
  float d;
  vec4 j=jetSection(x,m,time,d);
  C=vec3(x,0.,-29.);
  if(d>-1.e3){ vec4 c; float passing; C=unfolded(vec3(x,0.,-d),time,vec2(0.),c,passing); }
  return j;
}
// The throw over a point of the sea, and where its crest stands (jetSection()).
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
// Height of the aerated receiver under the collapsing sheet.
float jetSplash(float s,float age,float crash){
  float dx=s-1.-.8*max(0.,age-1.);
  return crash*(1.-smoothstep(.12,.81,abs(dx)));
}
vec3 receiverAt(vec3 p,vec3 C,vec4 j,inout vec4 crest,out float impact){
  impact=0.;
  // This wave's own numbers, from plungeTable(), and how unevenly its sheet lands along the crest.
  vec4 seeds=6.2831853*waveRow(jetWave,2);
  float tongue=.24*sin(2.3*p.x+seeds.x)+.17*sin(5.3*p.x+seeds.y)+.10*sin(11.7*p.x+seeds.z);
  if(j.x>0.){
    float weight=abs(j.w), off=(p.z-C.z)/max(.01,j.x), s=off/max(weight,.35);
    // White water is born where the sheet lands, at s = 1 and j.z = 1. From
    // there it climbs back up the face and runs out ahead in uneven tongues.
    // Until it arrives the wall stays green, however long ago it began to
    // break elsewhere.
    float born=j.z-1.-.10-.20*tongue;
    // In a tube the white stays at the landing until the tube closes, .45 of the throw's time later (lipThrow.shut).
    // Till then its back wall stays green and open (judged photos: the mouth .8 H high); from then on the white is
    // where it would be had it climbed from the landing on, so no older section is darker for the wait.
    float shutting=smoothstep(${(lipThrow.shut-.25).toFixed(2)},${(lipThrow.shut-.1).toFixed(2)},born);
    float above=1.05-1.9*born*shutting+tongue*(.5+born), ahead=1.10+2.2*max(0.,born)+1.4*tongue;
    float reached=smoothstep(-.03,.12,born)*smoothstep(above-.32,above+.22,s)*(1.-smoothstep(ahead-.35,ahead+.45,s));
    // Only its own wave waits. The bore of the one before runs on.
    float held=smoothstep(.12,.55,weight)*(1.-smoothstep(1.15,1.75,born))*smoothstep(-5.,-3.,off)*(1.-smoothstep(2.8,4.4,off));
    // A sheet that lands outside the bank makes its own white water. The bore
    // takes over once the crest has crossed.
    float made=.95*smoothstep(.05,.4,weight)*smoothstep(-.03,.12,born)*smoothstep(-2.,-.9,off)*(1.-smoothstep(2.3,3.5,off));
    crest.z=max(crest.z,made)*mix(1.,reached,held);
  }
  if(j.w>0.){
    float w=smoothstep(.0,.25,j.w)*smoothstep(-1.05,.55,j.z)*(1.-smoothstep(1.05,2.6,j.z));
    // The cavity itself is carved as the lip flies over it, from where its tip leaves (about .25 of the throw's time)
    // till it lands, and only under a throw the face turns over for (overturnFoot.taper). Carved from before the face
    // stood upright, it stood at the breaking point as a dark crater in the unbroken face with only a fleck of lip in it
    // (cinema critic 2, 1a; real barrels: there the lip is vanishingly small, with no cavity and nothing dark).
    float carved=smoothstep(${overturnFoot.taper[0].toFixed(2)},${overturnFoot.taper[1].toFixed(2)},j.w)*smoothstep(.2,1.,j.z)*(1.-smoothstep(1.05,2.6,j.z));
    float s=(p.z-C.z)/max(.01,j.x*j.w);
    // As the sheet settles, round the join to the incoming swell.
    // Quadratic blend of max(s,0) with matching slopes at both ends. Only as the sea's face lets go of its overturn
    // (overturned(), 1.3 to 2.2): till then the face joins the sheet itself, and the rounding would sink the crest
    // .5 H behind its own top.
    float settle=smoothstep(1.3,2.2,j.z);
    float edge=max(0.,.425-abs(s));
    float arc=max(s,0.)+settle*edge*edge/1.7;
    float top=s>0. ? mix(C.y,p.y,settle*(1.-smoothstep(0.,.85,s))) : p.y;
    float wall=top-j.y*j.w*cavity(arc,plungeFrom(j),j.z);
    // Beyond the impact point the cavity has reached its full depth.
    // Where the face drops lower still, follow it down to the trough.
    wall-=max(0.,C.y-p.y-j.y*j.w)*smoothstep(.45,1.9,s);
    // Let go before the flat water, or each end of a throwing section draws a
    // ridge from the crest far toward the beach.
    p.y=mix(p.y,wall,carved*(1.-smoothstep(1.2,3.4,s)));
    // Roll the near-impact jet into a spreading band of aerated water.
    float crash=w*smoothstep(.95,1.5,j.z+.05*sin(1.1*p.x+seeds.w))*(1.-smoothstep(1.45,1.95,j.z));
    float splash=jetSplash(s,j.z,crash);
    // The surface itself only swells a little where the sheet lands, unevenly. A higher bump of the height
    // field read as a smooth, shiny dome (critics, 31 Dec 2026): what splashes up is foam, the heap of
    // whitewater(), which rises from here, highest where the white runs out furthest.
    p.y+=j.y*j.w*(.08+.10*plungeFrom(j))*(1.+tongue)*splash*smoothstep(1.,1.13,j.z);
    // Keep aeration on the face as the upper sheet disappears: where it landed while the tube is open, then all of it.
    float closed=smoothstep(${(lipThrow.shut-.15).toFixed(2)},${lipThrow.shut.toFixed(2)},j.z-1.);
    float spent=crash*smoothstep(1.,1.21,j.z)*smoothstep(mix(.6,-.08,closed),mix(.9,.85,closed),s)*(1.-smoothstep(1.,1.45,s));
    impact=max(splash,spent);
    crest.y*=1.-.92*w*(1.-smoothstep(1.25,3.5,abs(s)))*(1.-smoothstep(.96,1.64,j.z));
  }
  return p;
}
vec2 hermite(vec2 a,vec2 ta,vec2 b,vec2 tb,float v){
  float v2=v*v, v3=v2*v;
  return (2.*v3-3.*v2+1.)*a+(v3-2.*v2+v)*ta+(3.*v2-2.*v3)*b+(v3-v2)*tb;
}
// The face of a crest that throws turns over with it (overturnFoot above). The sea's own face never stands past 80
// degrees: it is a height over the rows. Here the rows from the crest to .5 H ahead of it (at rest) draw the round
// top, the nose and its underside, those to 1.9 H the wall and the trough, and from 1.9 to 2.7 H it eases back into
// the sea. The nose grows from vertical (the throw's age 0) until the tip leaves (lip.js), then goes back to the
// crest just as the lip's rows leave it, so the lip always goes on from the face's own edge. Then the wall holds till
// the tube shuts and eases back into the bore. u: metres ahead of the crest at rest, along the wave. a: the jet .05 m
// along the crest, for how fast the throw runs along it (overturnFoot.near). turned: how far the rows from ahead of the
// crest were moved onto the wall, for what the sea's loop took from where they lay (white, bore, age), and for the
// riders (surfaceAt() below), who keep off the upright part.
float turned=0.;
vec3 overturned(vec3 p,vec3 C,vec4 j,vec4 a,float u){
  float t=j.z, w=min(j.w,1.), on=smoothstep(${overturnFoot.taper[0].toFixed(2)},${overturnFoot.taper[1].toFixed(2)},w)*smoothstep(-${overturnFoot.rise.toFixed(2)},0.,t)*(1.-smoothstep(1.3,2.2,t));
  turned=0.;
  if(on<=0. || j.x<=0. || u<0.) return p;
  float P=plungeFrom(j), H=j.x/lipSpanOf(P);
  u/=H;
  if(u>2.7) return p;
  on*=1.-smoothstep(${overturnFoot.near[0].toFixed(2)},${overturnFoot.near[1].toFixed(2)},max(-t,0.)/max(20.*abs(a.z-t)*H,${overturnFoot.quick.toFixed(2)}));
  float leave=1.-.74*sqrt(w), e=smoothstep(0.,leave,t), late=clamp((t-leave)/(.75*sqrt(w)),0.,1.);
  // The nose: at vertical the round top of a standing face; where the tip leaves, the root of the lip, its top along
  // the way the lip leaves (lipThrow.lead) and its underside .10 H below (the lip's own thickness there, lip.js).
  vec2 along=normalize(vec2(${lipThrow.lead[0].toFixed(2)},-${lipThrow.lead[1].toFixed(2)})), rise=vec2(-along.y,along.x);
  vec2 N=w*mix(vec2(${faceNose[0].toFixed(2)},-${faceNose[1].toFixed(2)}),${(Math.hypot(...lipThrow.lead)).toFixed(4)}*along*(1.-late),e);
  vec2 under=N-mix(vec2(0.,.06),.10*w*rise,e)*(1.-late), down=vec2(0.,-1.);
  // The wall's top stands under the nose at vertical. Where the tip leaves, the face from .25 H down to the nose
  // leans out 20 to 25 degrees (the critic's photos, 6 of 6; Erinin: the tip .10 to .16 H under the crest): every
  // crest that throws, wherever its tip leaves (w), a little more the harder it plunges. Below it the wall stands
  // upright. Once the lip's rows have left, the top runs round from the crest to the wall, which stands under it again.
  float top=mix(mix(${faceNose[0].toFixed(2)}*w+.01,max(.01,w*${lipThrow.lead[0].toFixed(2)}-(.25-w*${lipThrow.lead[1].toFixed(2)})*mix(.36,.47,P)),e),.01,late);
  vec2 W=vec2(top,-.25);
  vec2 T1=normalize(mix(down,along,e)), T2=normalize(mix(T1,-rise,e)), T3=normalize(mix(down,-rise,e)), T4=normalize(mix(mix(down,normalize(W-under+1.e-4),e),vec2(1.,0.),late));
  // The rows go to the three pieces by their length and by how far each turns (the nose turns most on least length).
  float L1=length(N)+.02*(1.-late), L2=length(under-N)+.01*(1.-late), L3=length(W-under)+.02;
  float K1=L1+.1*(1.-T1.x), K2=L2+.1*(1.-dot(T2,T3)), K3=L3+.1*(1.+T4.y), u1=.5*K1/(K1+K2+K3), u2=.5*(K1+K2)/(K1+K2+K3);
  vec2 s;
  if(u<u1) s=hermite(vec2(0.),vec2(L1,0.),N,T1*L1,u/u1);
  else if(u<u2) s=hermite(N,T2*L2,under,T3*L2,(u-u1)/(u2-u1));
  else if(u<.5) s=hermite(under,T4*L3,W,down*L3,(u-u2)/(.5-u2));
  else{
    // Down the wall to the trough, which lies about .2 H under the sea at rest (the lab's sections at Amado and
    // Arrifana: .18 and .22; the table's H is crest to trough): upright, then the quarter circle (overturnFoot), then
    // level on to where it eases back into the sea. Its radius by the section's throw and, at 4 and 10 m along the
    // crest, by the wave.
    float n=floor(jetWave/6.2831853+.5), F=clamp(C.y/H+.2,.7,1.1);
    float r=min(F-.25,F*(${overturnFoot.r.toFixed(2)}+${overturnFoot.soft.toFixed(2)}*(1.-w)+${overturnFoot.vary.toFixed(2)}*(.6*sin(.6*p.x+2.4*n)+.4*sin(1.4*p.x+4.1*n))))*(1.-${overturnFoot.tight.toFixed(2)}*late);
    float hv=F-.25-r, l=(u-.5)*${overturnFoot.run.toFixed(2)}-hv, f=clamp(l/r,0.,1.5708);
    s=vec2(top+r*(1.-cos(f))+max(l-1.5708*r,0.),-.25-hv-r*sin(f)-min(l,0.));
  }
  s*=H;
  on*=1.-smoothstep(1.9,2.7,u);
  turned=on*smoothstep(.35,.6,u);
  return mix(p,vec3(p.x,C.y+s.y,C.z+s.x/max(.38,incidence.y)),on);
}
vec3 surfaceAt(vec3 base, out vec4 crest) {
  float impact, d, H;
  vec4 j=localSection(base,d);
  // The crest the lip leaves from, then the point itself. As a loop the wave is in the shader once, as in
  // onRoller(): the riders sample three points in a loop of their own.
  vec3 C=vec3(base.x,0.,-29.), p=base;
  for(int i=0;i<2;i++){
    if(i==0 && d<-1.e3) continue;
    vec4 seen;
    vec3 q=unfolded(i==0 ? vec3(base.x,0.,-d) : base,clock,vec2(0.),seen,H);
    if(i==0) C=q; else { p=q; crest=seen; }
  }
  p=receiverAt(p,C,j,crest,impact);
  // The face as it is drawn, turned over where its section is about to throw (overturned(), as the sea's loop): the
  // boards, the drops of their wakes and the shadow of the swell lie on it, and turned is left for the footings. The
  // jet beside it, for how fast the throw runs along the crest, only where that counts: in the last moments before
  // the section throws.
  vec4 a=j;
  if(j.x>0. && j.z<0. && j.z>-${overturnFoot.rise.toFixed(2)} && j.w>${overturnFoot.taper[0].toFixed(2)}){ float e; a=localSection(base+vec3(.05,0.,0.),e); }
  p=overturned(p,C,j,a,(jetWave-crest.x)/k);
  crest.yz*=1.-turned;
  return p;
}`;

// What the simulation of the white water in gpu/surf.js has to know of the wave, drawn into
// two small pictures. `waves` looks down on the surf: height, how much it breaks, speed of the
// water toward the beach and upward. `lip` runs along the crest: where it is and how much it
// throws, its speed and how far the throw is, its height and the number of the wave.
function waveMaps(T,renderer,uniforms,fine) {
  const lipColumns=fine ? 800 : 384, lipRows=fine ? 40 : 24, frame={x:0,z:-16,width:384,depth:192}, cells=fine ? [1024,512] : [512,256];
  const waves_=new T.WebGLRenderTarget(cells[0],cells[1],{type:T.HalfFloatType}), lip=new T.WebGLRenderTarget(lipColumns,4,{type:T.FloatType,depthBuffer:false});
  const columns=fine ? 420 : 210, rows=fine ? 300 : 150, wide=frame.width+24, deep=frame.depth+130;
  // Row 0 of the picture is the seaward edge, as z grows toward the beach. Looking down with
  // the beach on top would mirror x, so left and right are swapped.
  const top=new T.OrthographicCamera(frame.width/2,-frame.width/2,frame.depth/2,-frame.depth/2,1,81);
  top.position.set(frame.x,40,frame.z);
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
        // The receiving face moves with the crest. Take the speed of the water itself.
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
      // The same rolling front as in the water shader, for the bore. Before the bore white water is born only
      // where the wave makes it: on the roller of a crest that spills or crumbles, from where its lip lands
      // down to its toe (rollerFoam in unfolded()), and where a thrown lip lands. Not on the whole band at once
      // as the crest reaches the bank, except where the waves come in so far along the beach that unfolded()
      // draws no roller.
      float elapsed=mod(crest.x,6.2831853)/omega, cycle=6.2831853/omega, duration=${rollerDuration};
      float reach=.5*.704023*duration*(1.+smoothstep(.55,1.,crest.z)), ahead=max(reach,front);
      float roller=1.-min(smoothstep(.12*duration,duration,elapsed),smoothstep(.12*reach+.53*(ahead-reach),ahead,cycle-elapsed));
      float breaks=smoothstep(.17,.80,crest.w*roller*max((1.-step(.38,incidence.y))*crest.y,.84*crest.z));
      gl_FragColor=vec4(motion.x,max(max(breaks,smoothstep(.06,.62,impact)),smoothstep(.05,.6,rolled))*smoothstep(.1,.65,face),clamp(motion.y,-9.,9.),clamp(motion.z,-9.,9.));
    }`}));
  surface.frustumCulled=false;
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:waves+ragShader+`
    void main(){
      // Twice as many columns in the middle as on average, where the picture looks, half as many at the ends
      // (lipX() in lip.js).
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
      float P=plungeOf(m), high=j.x/lipSpanOf(P);
      // The sheet leaves from the crest as it is drawn, with its uneven height.
      vec3 drawn=C+vec3(0.,.04*high*smoothstep(.6,1.4,high)*(1.-smoothstep(55.,80.,abs(x)))*crestRag(x,m).x,0.);
      gl_FragColor=row==0 ? vec4(drawn,j.w)
        : row==1 ? vec4((C-before)/dt,j.z)
        : row==2 ? vec4(high,m/6.2831853,P,0.)
        : vec4(crest+vec3(0.,.05,0.),smoothstep(.1,.6,c.y)*smoothstep(.6,1.5,H));
    }`}));
  quad.frustumCulled=false;
  const flat=new T.Camera();
  // One row for each of the two waves that crestLine() follows.
  const line=new T.WebGLRenderTarget(throwCells,2,{type:T.HalfFloatType,depthBuffer:false});
  const spread=new T.Mesh(quad.geometry,new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:quad.material.vertexShader,
    fragmentShader:waves+`
    void main(){
      float x=${throwHalf.toFixed(1)}*(2.*floor(gl_FragCoord.x)/${(throwCells-1).toFixed(1)}-1.), order=floor(gl_FragCoord.y);
      float phase=phaseAt(x,lipBank(x),clock), m=phase+2.-mod(phase+2.-6.2831853*order,12.5663706);
      float run=1.e4, own=1.e4;
      for(int i=-30;i<=30;i++){
        float there=x+.4*float(i);
        // Where a whole stretch could go at once, it lets go first where the crest stands highest among its bands, new
        // for each wave, and peels from there, at most 5 faces behind: no stretch throws as one pane (throwFirst()).
        float apart=clamp(5.*face,8.,20.);
        float first=-7.+${peelSlope.toFixed(2)}*apart*(1.-smoothstep(-1.4,1.2,crestShapeAt(there,m)))*(1.-exp(-there*there/${(crestCentre**2).toFixed(1)}));
        float from=max(first,throwAlone(there,m)), r=from+${peelSlope.toFixed(2)}*abs(there-x);
        // The run where the peel comes from: the fade of the lip and its profile go by it (lipCarry).
        if(r<run){ run=r; own=from; }
      }
      gl_FragColor=vec4(run,own,0.,1.);
    }`}));
  spread.frustumCulled=false;
  // The foam that earlier waves left on the whole bay, coarse: fresh, lace that lasts as long as it
  // does where boils clear it and where it lies in threads, and how long ago the water last broke.
  // A crest that passes a cell leaves what it left in the field of gpu/surf.js, then the same life
  // and drift work on it. That field starts from it, and beyond the field the water shows it.
  const remembered=[0,1].map(()=>new T.WebGLRenderTarget(memoryCells[0],memoryCells[1],{type:T.HalfFloatType,depthBuffer:false}));
  remembered.forEach(t=>t.texture.magFilter=t.texture.minFilter=T.LinearFilter);
  Object.assign(uniforms,{foamMemory:{value:null},memoryBefore:{value:null},memoryStep:{value:new T.Vector4()},memoryRule:{value:new T.Vector4()}});
  const recall=new T.Mesh(quad.geometry,new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:quad.material.vertexShader,
    fragmentShader:waves+`
    uniform sampler2D memoryBefore;
    uniform vec4 memoryStep, memoryRule;
    uniform float alongshore;
    // Lace from one part of fresh foam after some seconds, while the fresh foam turns into it and it fades.
    float ripened(float life,float age){
      return memoryRule.w*life/max(.1,life-memoryRule.z)*(exp(-age/life)-exp(-age/memoryRule.z));
    }
    void main(){
      vec2 uv=gl_FragCoord.xy/vec2(${memoryCells[0].toFixed(1)},${memoryCells[1].toFixed(1)});
      float x=${memoryRange[0].toFixed(1)}+uv.x*${(memoryRange[1]-memoryRange[0]).toFixed(1)}, d=${memoryRange[3].toFixed(1)}-uv.y*${(memoryRange[3]-memoryRange[2]).toFixed(1)};
      float dt=memoryStep.x;
      // What lies here lay upstream a moment ago, as in the field.
      vec4 was=texture2D(memoryBefore,uv-vec2(alongshore/${(memoryRange[1]-memoryRange[0]).toFixed(1)},memoryStep.z/${(memoryRange[3]-memoryRange[2]).toFixed(1)})*dt);
      float lo=memoryStep.y*memoryRule.x*mix(1.,2.5,smoothstep(.05,.5,was.g)), hi=memoryStep.y*memoryRule.y*mix(1.,2.5,smoothstep(.05,.5,was.b));
      vec4 now=vec4(was.r*exp(-dt/memoryRule.z),min(1.,was.g*exp(-dt/lo)+was.r*ripened(lo,dt)),min(1.,was.b*exp(-dt/hi)+was.r*ripened(hi,dt)),min(60.,was.a+dt));
      // A crest that passed here during the step leaves its white water, as much as the field gets.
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
  let held=0, kept=null;
  const memory={cells:memoryCells,range:memoryRange,texture:()=>remembered[held].texture,
    bend:x=>bendAt(uniforms.bay.value,uniforms.halfWidth.value,x),
    // One step to the clock. rule: life of the lace in s, the shares of it where boils clear it and in
    // threads, the time in which fresh foam turns to lace, and how much of it does.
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
    // What the waves of the last minutes left, a crest at a time: one period per step.
    start(span,how) {
      const now=uniforms.clock.value, period=2*Math.PI/uniforms.omega.value, steps=Math.min(40,Math.ceil(span/period));
      kept=null;
      for (let i=steps-1;i>=0;i--) { uniforms.clock.value=now-i*period; memory.step(period,how); }
      uniforms.clock.value=now;
    },
    since:()=>kept===null ? null : uniforms.clock.value-kept};
  return {throws:line.texture,frame,cells,columns:lipColumns,rows:lipRows,lipHalf,lipWarp,lipThrow,waves:waves_,lip,memory,parts:[[spread,line],[surface,waves_],[quad,lip],[recall,remembered[0]]],draw(throwing) {
    renderer.setRenderTarget(line);
    renderer.render(spread,flat);
    renderer.setRenderTarget(waves_);
    renderer.setClearColor(0,0);
    renderer.render(surface,top);
    if (throwing) {
      renderer.setRenderTarget(lip);
      renderer.render(quad,flat);
    }
    renderer.setRenderTarget(null);
  }};
}

// The simulated sheet of gpu/lip.js as a mesh: its upper side, and its lower side one thickness
// further in. A corner knows its column, its row and its side.
function lipSheet(T,{columns,rows}) {
  const corners=new Float32Array(6*columns*rows), index=[], lower=columns*rows;
  for (let side=0;side<2;side++) for (let r=0;r<rows;r++) for (let c=0;c<columns;c++) corners.set([c,r,side],3*(side*lower+r*columns+c));
  const quad=(a,b,c,d)=>index.push(a,b,c,b,d,c);
  for (let c=0;c<columns-1;c++) {
    for (let r=0;r<rows-1;r++) for (const side of [0,lower]) { const a=side+r*columns+c; quad(a,a+1,a+columns,a+columns+1); }
    const tip=(rows-1)*columns+c;
    quad(tip,tip+1,lower+tip,lower+tip+1);
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.BufferAttribute(corners,3));
  shape.setIndex(new T.BufferAttribute(new Uint32Array(index),1));
  return shape;
}
// The mean square slope of the whole wind sea, from the last level of its mips. It is the same
// everywhere in the picture, so the corners read it, not every pixel.
const roughShader=`
uniform sampler2DArray seaSlope;
varying float rough;
void findRough(){
  rough=1.e-6;
  for(int i=0;i<4;i++) rough+=textureLod(seaSlope,vec3(.5,.5,float(i)),12.).z;
}`;
const lipVertex=`
uniform highp sampler2D lipPlaces, lipNormals, lipWaters, lipAbove;
vec3 lipPoint(out vec3 normal,out vec4 water,out float whole){
  ivec2 cell=ivec2(position.xy);
  vec4 place=texelFetch(lipPlaces,cell,0), faces=texelFetch(lipNormals,cell,0);
  water=texelFetch(lipWaters,cell,0);
  whole=faces.w;
  normal=position.z>.5 ? -faces.xyz : faces.xyz;
  // It begins at the nose of the overturned face (gpu/lip.js), so no root is tucked under the crest.
  return place.xyz-position.z*place.w*faces.xyz;
}`;

// The even rows of the sea's grid: from how many metres out to sea, and over how many. See seaRows().
const surfRows={near:6,wide:40.32};
// On an hour whose crests throw, the rows crowd ahead of each crest where the face turns over (overturned()): most,
// gain, at the nose, at faces ahead of the crest at rest (the nose and its underside take the rows from .2 to .3 H
// ahead), over spread faces, 1/(1-gain) times as many there. The rows stay in order and the one on the crest stays
// on it; a band behind the crest and the upright wall get a quarter fewer. Before (r7f), twice as many at the crest
// itself and fewer at the nose: the tube builder's close crops at Zavial and Amado showed its facets.
const overturnRows={at:.25,spread:.5,gain:.75};
// Uneven crest, drawn only. Boards keep following the smooth surface.
const ragShader=`
vec2 crestRag(float x,float m){
  float a=1.7*x+6.2831853*waveSeed(m,5.), b=3.9*x+6.2831853*waveSeed(m,6.)+.8*clock, c=.83*x+6.2831853*waveSeed(m,7.);
  return vec2(.55*sin(a)+.30*sin(b)+.25*sin(c),.935*cos(a)+1.17*cos(b)+.21*cos(c));
}`;
// Water cannot fall below its own bed. Over ledges beside the surveyed break
// the full swell would bare them in every trough and leave holes in the sea.
const bedShader=`
uniform sampler2D bathymetry;
uniform vec4 bedFrame;
uniform float lateral, tide;
// Follow x up to half the limit, then ease toward it.
float eased(float x,float limit){
  float h=max(.01,.5*limit);
  return x<h ? x : h+h*(1.-exp((h-x)/h));
}
float overBed(vec3 p){
  vec2 cell=.5+mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(p.xz+vec2(lateral,bedFrame.z))*bedFrame.w;
  float surveyed=1.-smoothstep(.44,.49,max(abs(cell.x-.5),abs(cell.y-.5)));
  if(surveyed<=0.) return p.y;
  float still=max(0.,tide+18.-25.5*texture2D(bathymetry,cell).r);
  return mix(p.y,p.y<0. ? -eased(-p.y,.70*still) : eased(p.y,1.1*still+.3),surveyed);
}`;
const surface = waves + ragShader + roughShader + bedShader + `
attribute vec2 spacing, evenRows;
varying vec3 rest;
varying vec3 world;
varying vec3 swellNormal;
varying vec4 crest;
varying float sourceFoam,impactFoam,frontAge,section;
varying vec3 spilled;
// The face under a flying lip, see main(): the hood itself, the share of the sky and of the sun the lip
// holds off, and how much of what the face mirrors is the inside of the lip.
varying vec4 tube, lipCurve;
uniform vec3 sunDir;
// The light of the directions from angle lo to hi across the crest, by the cosine, on a face whose normal
// lies at angle f (0 toward the beach, pi/2 up).
float seenOf(float lo,float hi,float f){ return max(0.,sin(hi-f)-sin(lo-f)); }
// A crest runs through the rows of the grid at a slant. Between two rows it would be cut off, and
// the notches would run along the wave as it comes in. So all rows around a crest move by up to half
// a row, until one of the rows of seaRows() lies on it. Where the crest goes over to the next
// row, the quads are split from corner to corner. That has to be the way it runs, hence the mirror.
// What the shelf adds to the phase beyond 65 m. The same path as in unfolded().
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
vec3 onCrest(){
  vec3 p=vec3(incidence.x>0. ? -position.x : position.x,position.yz);
  float rate=k*incidence.y, d=-p.z, c=d;
  if(incidence.y<.3 || d<-20. || d>240.) return p;
  float bow=halfWidth>0. ? contour(p.x) : 0.;
  float m=6.2831853*floor((phaseAt(p.x,d,clock)+shelfPhase(p.x,d,bow))/6.2831853+.5);
  for(int i=0;i<4;i++) c-=(phaseAt(p.x,c,clock)+shelfPhase(p.x,c,bow)-m)/rate;
  float off=c-d, reach=min(20.,3.14159265/rate);
  // Even rows through the break, then each one wider than the last by the same factor.
  float pitch=evenRows.x, growth=evenRows.y, past=c-${(surfRows.near+surfRows.wide).toFixed(2)};
  float row=past<0. ? floor(past/pitch+.5)*pitch
    : pitch*(exp(growth*floor(log(1.+past*(exp(growth)-1.)/pitch)/growth+.5))-1.)/(exp(growth)-1.);
  float held=(1.-smoothstep(.4*reach,.85*reach,abs(off)))*smoothstep(${surfRows.near.toFixed(1)},${(surfRows.near+2).toFixed(1)},c)*(1.-smoothstep(170.,210.,c));
  p.z-=held*(past-row);
  // More rows at the nose on an hour whose crests throw (overturnRows).
  float f=max(1.,face), o0=${overturnRows.at.toFixed(2)}*f, s=${overturnRows.spread.toFixed(2)}*f, q=c+p.z-o0;
  if(lipAny>0.) p.z-=${overturnRows.gain.toFixed(2)}*held*smoothstep(.25,.45,pitching)*(q*exp(-q*q/(s*s))+o0*exp(-o0*o0/(s*s)));
  return p;
}
void main() {
  findRough();
  vec3 base=onCrest();
  // xy follows the riding line. xz includes the measured shoreline bend.
  rest=vec3(base.xz,base.z-(halfWidth>0. ? contour(base.x) : 0.));
  // The point itself, the points a column away on either side along the crest and one behind it. As a loop the wave
  // is compiled once instead of six times, which is most of the wait on a first visit. Both cross-shore samples use
  // the same crest anchor. Along the crest the normal is the slope over the columns beside the point, centred: the
  // slope the grid can draw. The face holds detail finer than its columns (the tongues of the landing sheet, the
  // lean of the wall, the lip's own unevenness), and a normal taken 5 cm apart sampled it column by column, every
  // few columns alike and the next ones different: fans of light and dark stripes on the wall under a throwing lip
  // that run with the columns, not with the water. The ripples of the fragment bring back the fine detail.
  vec3 C, left, right, dx, dz, open;
  vec4 j, before, after;
  float height, stride=clamp(spacing.x,.05,4.);
  for(int i=0;i<3;i++){
    vec3 at;
    vec4 jet=localJet(base+vec3(i==0 ? -stride : i==1 ? stride : 0.,0.,0.),at);
    // The wind sea comes on top at the end. Left in here, it would put a step into the crest.
    at.y-=lifted;
    if(i==0){ before=jet; left=at; } else if(i==1){ after=jet; right=at; } else { j=jet; C=at; }
  }
  // How fast the throw runs along the crest, over the same columns, handed to overturned() as the jet 5 cm on.
  vec4 pace=(after-before)*(.025/stride);
  float rolled=0.;
  for(int i=0;i<4;i++){
    vec4 bent;
    float tall, age, landed;
    vec3 p=unfolded(base+vec3(i==1 ? -stride : i==2 ? stride : 0.,0.,i==3 ? .05 : 0.),clock,spacing,bent,tall,age);
    p.y-=lifted;
    if(i==0){ section=crestSeam; open=vec3(spill,lifted); rolled=rollerFoam; }
    vec3 anchor=i==1 ? left : i==2 ? right : C;
    vec4 jet=i==1 ? before : i==2 ? after : j;
    p=receiverAt(p,anchor,jet,bent,landed);
    p=overturned(p,anchor,jet,jet+pace,(jetWave-bent.x)/k);
    // The rows turned onto the wall leave behind the white, the bore and the age of where they lay ahead of the crest.
    if(i==0){ world=p; crest=vec4(bent.x,bent.yzw*vec3(1.-turned,1.-turned,1.)); height=tall; frontAge=age*(1.-turned); impactFoam=landed; rolled*=1.-turned; }
    else if(i==1) dx=-p;
    else if(i==2) dx+=p;
    else dz=p-world;
  }
  swellNormal = normalize(cross(dz,dx));
  // The face under a flying lip, from the crest to where its tip has got to: the lip hides the
  // sky above it and keeps the wind off.
  float lipHood=0.;
  tube=vec4(0.);
  lipCurve=vec4(0.,1.,0.,0.);
  if(j.x>0. && j.w>0.){
    float under=(world.z-C.z)/max(.01,j.x*j.w);
    lipHood=smoothstep(0.,.25,j.w)*smoothstep(.12,.40,j.z)*(1.-smoothstep(1.,1.35,j.z))
      *smoothstep(-.10,.15,under)*(1.-smoothstep(j.z-.10,j.z+.20,under))*smoothstep(.04,.30,(C.y-world.y)/max(.3,j.x));
    // The lip's light on the face under it, from the lip's own throw, so that it stays on the lip at any
    // size of picture: no shadow map holds a sheet 10 cm thick that moves 6 m/s. As in lip.js the tip of a throw
    // of hardness P leaves at 1 - .74 sqrt(w) and flies .74 of lipTimeOf(P), launched so that it lands span and
    // drop ahead of the crest and below it at 1: across the crest y = rise z - bend z^2, rise .21 for a soft
    // throw to .11 for a hard one. The landed sheet holds the tube open for shut of that time.
    float P=plungeFrom(j), flight=.74*lipTimeOf(P), rise=(.5*flight*flight-lipDropOf(P))/lipSpanOf(P);
    float w=min(j.w,1.), L=max(.3,j.x*w), bend=(j.y*w+rise*L)/(L*L), reach=L*clamp((j.z-1.)/(.74*sqrt(w))+1.,0.,1.);
    vec2 q=vec2(world.z-C.z,world.y-C.y);
    float fade=smoothstep(0.,.25,j.w)*(1.-smoothstep(${(1+.75*lipThrow.shut).toFixed(3)},${(1+1.1*lipThrow.shut).toFixed(3)},j.z))*smoothstep(.02,.08,reach/L);
    // The shadow's edge is found per pixel (water): the curve there in units of its reach.
    float unit=max(reach,.02*L);
    lipCurve=vec4(q/unit,rise,bend*unit);
    if(fade>0. && q.y<0. && q.x>-L && q.x<2.5*L){
      // Faded, never cut: behind the crest (on the back of the wave first), at the crest's own height, far out in the trough.
      fade*=smoothstep(-L,-.4*L,q.x)*mix(smoothstep(-.3,0.,swellNormal.z),1.,smoothstep(-.4*L,0.,q.x))
        *smoothstep(0.,.1*L,-q.y)*(1.-smoothstep(1.5*L,2.5*L,q.x));
      // The sky between the crest and the tip, as far as the face looks that way (Lambert across the crest).
      float f=atan(swellNormal.y,swellNormal.z), lo=max(0.,f-1.5707963), hi=max(lo,min(3.1415927,f+1.5707963));
      float root=atan(-q.y,-q.x), tip=atan(rise*reach-bend*reach*reach-q.y,reach-q.x);
      float first=clamp(min(root,tip),lo,hi), last=clamp(max(root,tip),lo,hi);
      tube.y=fade*seenOf(first,last,f)/max(.05,seenOf(lo,hi,f));
      // How much of the lip's shadow there may be here. Where the sun's ray meets the lip: per pixel (water).
      tube.z=fade;
      // The lip's underside in the mirror: the mirrored ray between the directions to the crest and to the tip,
      // soft over 26 degrees each way, gone a tube (.7 H) away from the lip and past its tip. A hit test drew
      // a thin line here on the lower face that swept with the wave.
      vec3 mirrored=reflect(normalize(world-cameraPosition),swellNormal);
      float seenAngle=atan(mirrored.y,mirrored.z), xc=clamp(q.x,0.,reach), gap=length(q-vec2(xc,rise*xc-bend*xc*xc));
      seenAngle+=seenAngle<-1.5707963 ? 6.2831853 : 0.;
      float nearLip=(1.-smoothstep(.1*L,L,gap))*(1.-smoothstep(reach,reach+.5*L,q.x));
      float lipFrom=min(root,tip), lipTo=max(root,tip);
      tube.w=.8*fade*nearLip*smoothstep(lipFrom-.45,lipFrom+.45,seenAngle)*(1.-smoothstep(lipTo-.45,lipTo+.45,seenAngle));
    }
  }
  tube.x=lipHood;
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
  // Horizontal compression drives whitecaps. X stays fixed, so the
  // determinant of the horizontal displacement map is just dz/dz0.
  // Old bubbles can spread into a gap between breaking sections.
  float beach=halfWidth>0. ? 1.-smoothstep(400.,465.,abs(base.x)) : 1.;
  float db=(-base.z-bankAt(base.x))/max(1.,.21*excursion);
  spilled=vec3(open.xy,.4*smoothstep(1.4,3.2,face)*beach*(1.-smoothstep(-16.,0.,db)));
  // Outside the simulated part the white of a breaking crest comes from the same roller as inside, from
  // where its lip lands down to its toe (unfolded()), not the whole band at once as the crest reaches the
  // bank. Where the waves come in so far along the beach that there is no roller, the band stays. Handed on
  // as a negative crest.y; the jet's sheets hand on a positive one.
  crest.y=incidence.y>.38 ? -rolled : crest.y*(.18+.82*compression(dz.z));
  sourceFoam=max(smoothstep(.04,.55,max(abs(crest.y),crest.z)),spilled.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
}`;

// The broken front is a tumbling heap, not a painted slope. A strip of mesh
// follows each crest with 12 cm rows down its face, far finer than the sea
// grid, and lifts into lumps that roll from the crest to the toe. Loose
// clumps break up its outline. Both are functions of the clock alone, like
// the spray, so paused waves stay whole.
// Billows a metre or two wide with creases between them, and smaller ones riding on them, carried
// over the crest. They outrun the wave down the front. Baked in seaTiles(), heapRepeat metres a tile.
const heapRepeat=22, heapSteep=2;
// How far its billows stand out of the heap, as a share of its height for each spread of the bake (.066): in the
// mesh (lobeLift) and in the light of its fragments (heapRelief, for one unit of the bake). Real white water seen
// from 100 to 200 m shows billows half a metre to a metre and a half across, standing up to a third of their width,
// with shaded undersides; at .12 and .6 they stood under a pixel from the beach (lead, 1 Jan 2027, trial d2b). Of the
// sweep on trial e1 (job 007aax), a 22 m tile (billows .8 to 2.4 m) lit as standing 3 of the heap's height a unit read
// as lobes with shaded hollows and a torn top from the phone; .45 and 5 stood as crumpled peaks, a 14 m tile as grain.
const lobeLift=.30, heapRelief=3;
const lumpShader=`
uniform sampler2D heapTile;
// The froth of the heap at q, in metres: r the billows, g the small round lobes on them, ba the slope
// of both along x and y, per metre, from -heapSteep to heapSteep. heapMean: what the phases scatter round.
vec4 heapFroth(vec2 q){ return texture2D(heapTile,q*${(1/heapRepeat).toFixed(6)}); }
// The same where the mesh reads it at its vertices, blurred to the mip level lod.
vec4 heapFrothAt(vec2 q,float lod){ return textureLod(heapTile,q*${(1/heapRepeat).toFixed(6)},lod); }
const vec4 heapMean=vec4(.702,.856,.5,.5);
// The two phases of the froth (heapFlows()) blended, w the first one's share, without losing the
// contrast of one: two patterns half and half are flatter than either. mean: what both scatter round,
// for the foam tile tileMean.
const vec4 tileMean=vec4(.500,.484,.549,.856);
vec4 twoPhase(vec4 a,vec4 b,float w,vec4 mean){ return mean+(w*a+(1.-w)*b-mean)*inversesqrt(w*w+(1.-w)*(1.-w)); }
// The froth runs down the front with the water. Scrolled on for ever it moved like a belt, whatever
// the heap did. Here it is laid anew every heapCycle seconds, in two phases half a cycle apart, each
// where the other is at its full (Neyret 2003): it rides with the water, never stretches, and the
// billows come and go. shift: this stretch's own moment in the cycle (heapShift()). run: how far the
// water carries it in a cycle. w: the share of the first.
const float heapCycle=1.3;
vec4 heapFlows(vec2 at,float t,float shift,float run,out float w){
  vec2 cycle=t/heapCycle+shift+vec2(0.,.5), u=fract(cycle), n=mod(floor(cycle),89.);
  w=1.-abs(2.*u.x-1.);
  return vec4(at.x,at.y-run*u.x,at.x,at.y-run*u.y)+fract(n.xxyy*vec4(.6180,.7549,.6180,.7549)+vec4(0.,0.,.5,.5))*vec4(37.,29.,37.,29.);
}
`;
const rollerShader=`
uniform sampler2D foamTile;
// Follow every other crest from 2 radians outside the bank until it is
// nearly two wavelengths in. The other strip takes the crests in between, so
// nothing changes over in the middle of the break.
// Returns the phase, the depth coordinate and how far it is past the bank.
vec3 crestLine(float x,float order){
  float rate=k*incidence.y, bank=bankAt(x), phase=phaseAt(x,bank,clock);
  float ahead=mod(phase+2.-6.2831853*order,12.5663706)-2.;
  float peak=phase-ahead, d=bank-ahead/rate;
  d-=(phaseAt(x,d,clock)-peak)/rate;
  return vec3(peak,d,ahead);
}
// White water parts round a rider. Distances in undisplaced water.
uniform vec4 wakes[2];
float pocket(vec2 p){
  float open=1.;
  for(int i=0;i<2;i++) open*=1.-max(0.,wakes[i].w)*(1.-smoothstep(.75,2.1,length((p-wakes[i].xy)*vec2(.8,1.))));
  return open;
}
// How far the heap has risen at the last point, from the first bubbles to full height, and sqrt(H/g) since the lip
// landed there (-1 where none throws): whitewater() stands a young heap just behind the landing.
uniform float fray;
float risen=1., landedAgo=-1.;
// The sheet over the last column, kept for a second point in the same one.
bool sameColumn=false;
vec3 columnC=vec3(0.);
vec4 columnJet=vec4(0.);
// A point down metres in front of that crest, with the strength of the
// white water there and the local wave height.
vec3 onRoller(float x,vec3 line,float down,out float strength,out float H){
  vec4 c;
  float impact=0., landed=1., d=-1.e4, rolled=0.;
  landedAgo=-1.;
  bool lip=line.z<4.28 && abs(x)<${lipHalf.toFixed(1)} && lipAny>0. && face>1.;
  if(lip && !sameColumn){ columnJet=jetSection(x,line.x,clock,d); columnC=vec3(x,0.,-29.); }
  // The point on the roller, then the crest its lip leaves from (jetAnchor()). As a loop the wave is in the
  // shader once: SwiftShader inlines every call, and with two copies in the loop of the heap a cold start
  // took 112 s and 1.7 GB to compile it, and a little more code took it past 11 GB.
  vec3 p;
  for(int i=0;i<2;i++){
    if(i==1 && d<-1.e3) break;
    vec4 seen; float tall;
    vec3 q=unfolded(vec3(x,0.,i==0 ? -line.y+down : -d),clock,vec2(0.),seen,tall);
    if(i==0){ p=q; c=seen; H=tall; rolled=rollerFoam; } else columnC=q;
  }
  if(lip){
    vec4 j=columnJet;
    p=receiverAt(p,columnC,j,c,impact);
    // Under a lip it rises once the sheet has come down, or it would stick out through it. Inside the tube, behind
    // where the lip lands, not before the tube closes (receiverAt()); then as high as if it had risen all along.
    float tube=1.-smoothstep(.7,.95,(p.z-columnC.z)/max(.01,j.x*max(abs(j.w),.35)));
    float seed=6.2831853*waveRow(line.x,1).b;
    float since=j.z-1.+.09*sin(1.9*x+2.1*down+seed)+.05*sin(4.3*x-1.7*down+2.*seed);
    // Full 1.7 sqrt(H/g) after the impact, when the splash-up stands highest (Erinin et al. 2023), about 1.05 of the
    // throw's time.
    // Inside the tube it grows from the landing once the tube has closed, over the same 1 sqrt(H/g) (.3 to .5 s): over
    // the .15 of the close alone it stood up whole in a frame or two (one body of water, Florian, 1 Jan 2027).
    // Wherever the section is timed it waits for its landing, however weakly it throws: where the throw had not yet
    // grown (its first columns, the peel front) the heap stood whole on the bare face ahead of the lip, 223 px from
    // water to white in one eighth of a second at Amado (seam auditor, T1, 1 Jan 2027). Untimed, it spills as before.
    landed=mix(1.,smoothstep(.15,1.05,since)*mix(1.,smoothstep(${(lipThrow.shut-.15).toFixed(2)},${(lipThrow.shut+.85).toFixed(2)},since),tube),max(smoothstep(.02,.07,abs(j.w)),step(.001,abs(j.z))));
    // In sqrt(H/g): the throw's time is 1.59 to 1.64 of it (lipTime()). No branch here: in the heap's loop one cost
    // SwiftShader minutes to compile (the cliff of 1 Jan 2027).
    landedAgo=mix(-1.,1.6*since,step(.02,abs(j.w)));
  }
  risen=mix(1.,smoothstep(.20,1.25,c.z),fray)*landed;
  // The roller of a spilling crest shows from its first white on, as far down the face as its toe.
  strength=max(max(smoothstep(.10,.55,c.z),.9*impact),.8*rolled)*pocket(vec2(x,-line.y+down));
  return p;
}
float rollerLength(){ return 1.7*clamp(face,.6,3.4); }
${lumpShader}
// The froth of the heap in metres along the beach and down the front. Each crest carries its own
// pattern, and each stretch of the beach shifts it its own way, or its 13 m repeat lines up along the
// crest. The shift turns the pattern by 12 degrees at most.
vec2 heapAt(float x,float peak,float down){
  return vec2(x+31.*peak,down+3.*sin(.030*x)+3.*sin(.041*x+2.1));
}
// Each stretch of the heap is laid anew at its own moment: all at once, the whole heap swelled and
// faded in step 1.5 times a second (VFX critique, 31 Dec). From one 14 m stretch to the next the
// moment moves by a fifth to a third of the cycle, smoothly, by at most .035 of it a metre, so the
// froth, which runs 6 to 8 m in a cycle, is sheared by a quarter at most.
float heapShift(float x,float order){
  float c=x/14.+3.7*order, i=floor(c), f=c-i;
  vec2 h=fract(vec2(i,i+1.)*.6180340+.31);
  return .5*mix(h.x,h.y,f*f*(3.-2.*f));
}
float heapRun(){ return .55*omega/k*heapCycle; }
// How high the heap swells there, as a share of the wave. No two stretches of it stand equally high.
float swollen(vec4 flows,float w,float x,float order,float lod){
  float bulk=.62+.80*smoothstep(.25,.80,texture2D(foamTile,vec2(x*.037+order+.4,.06*clock)).b);
  return bulk*(.02+.46*smoothstep(.22,.78,twoPhase(heapFrothAt(flows.xy,lod),heapFrothAt(flows.zw,lod),w,heapMean).r));
}`;
// Froth takes the sun and the sky as the land does (daylight()), as a white surface beside the
// cliffs. In photos of these beaches foam in the sun is the brightest thing in the frame, L* 83 to
// 92, and a little warm even against the light (b* +5 on the Arrifana cam at 16:00); blue-grey only
// on the shaded side of each billow, its crevices down to L* 30. Lit as froth on its own, sky and sun
// added as display colours, it stood at L* 61 to 64 and blue (b* -7 to -13) below a warm sunlit
// cliff (b* +15). foamTone is how it answers the sun, as the tone of land: .64 is about that of
// sunlit sand, for no texture darkens it. Light runs on through a mass of bubbles, so a lump turned
// partly from the sun still takes some of it (foamWrap). After the sea builder's handover, 31 Dec.
// Measured on four sunny photos of a throwing lip (the judge, 31 Dec): the brightest quarter of the
// white L* 72 to 90 (median 84), b* -4 to +4, 36 over the sunlit cliff; the darkest quarter L* 53
// to 62, b* -5 to -9. At .56 and with the sky as neutral as the sun, Amado at 16:30 had 81, +2.7,
// +31, and 53, -4.2: the sky lights the shade of froth blue (foamSky), as it does a white card.
// Blue alone, red and green cut alike, it read lilac (a* +1, b* -12 in the creases): green stays.
const foamTone='.64', foamWrap='.45', foamSky='vec3(.965,.99,1.015)';
// A mass of froth (the heap, a landed curtain, froth just landed on the face) keeps this share of the sun in the
// shadow of the wave or of the lip: light that went into it where the sun reaches runs on through its bubbles. One
// number for all three, or they drift apart (lead, 1 Jan 2027: the heap kept .25, the curtain 0). .8: the face's young
// froth in the wave's shade came to .84 to .93 of the lit white beside it (phone and close Zavial, foam only; kept .25:
// .51 to .57, .6: .79 to .89, 1: .89 to .95; photos .85 to .95), L* 84 to 88, b* -1 (007aav on trial c2).
const frothKept='.8';
const frothDay=`
// sky: what the froth sends back of the sky, as a colour in open shade. open: 0 deep in a crease,
// where the sun reaches a third. lit: the share of the sun that gets there, shadows included.
vec3 frothLit(vec3 sky,float open,float lit,float up,float facing){
  return daylit(sceneTint[11],sky*${foamSky},vec3(${foamTone})*mix(.35,1.,open),lit*max(0.,(facing+${foamWrap})/(1.+${foamWrap})),up,.06,facing);
}
// How a mass of froth is lit where the wave or the lip shades it, for frothLit(). sun: the share of the sun at the
// place in the open, land shadows included; shadow: the wave's or the lip's own, 0 to 1; massed: 0 for thin froth,
// which takes the shadow in full, 1 for a mass. Returns the share of the sun that gets there. sky, the fill, turns
// grey in the shadow: what fills it is light the mass has scattered, of all of the sky and the sun, not the blue of
// the open sky as on a white card (lead, 1 Jan 2027: shade .85 to .92 of the lit side, no sky hue).
float massedLight(inout vec3 sky,float sun,float shadow,float massed){
  sky=mix(sky,vec3(dot(sky,vec3(.2126,.7152,.0722))),shadow*massed);
  return sun*(1.-shadow*(1.-${frothKept}*massed));
}
// Value noise, 0 to 1, lumps a unit wide, with no texture: for the edges of white on every part.
float frothHash(vec2 p){ vec3 h=fract(vec3(p.xyx)*.1031); h+=dot(h,h.yzx+33.33); return fract((h.x+h.y)*h.z); }
float frothNoise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(frothHash(i),frothHash(i+vec2(1.,0.)),f.x),mix(frothHash(i+vec2(0.,1.)),frothHash(i+vec2(1.,1.)),f.x),f.y);
}
// The edge of a mass of white where it thins into the water round it, one for every white in the scene (the heap's,
// the landed tongue's, the sea's): the share of a pixel that is white, the aeration read as cover. d: metres inside
// the mass's outline (0 on it, negative outside); w: the width of the band in which it breaks up, in metres; q: the
// place on the water in metres, drawn out the way streaks run if they should; px: a pixel's width in metres there.
// Within the band the white breaks into lace, streaks and clear water as the air in it thins toward the outline: a
// pixel is white where its depth in the band beats the foam's noise there, lumps of .6 w with lace of a fifth of that
// on them. 0 on the outline, whole from w inside; from afar (px toward w) the same share, averaged, never a hard cut.
// Live's white edges: gradient .72 to 1.17 of the water's own, ragged 3.7 to 10.8 px; e2's heap and tongue: 1.5 to 3.5,
// under a pixel (seam auditor, 1 Jan 2027). White spreads from white: the band is what is left as the air thins.
float frothEdge(float d,float w,vec2 q,float px){
  float band=max(w,1.e-3), depth=clamp(d/band,0.,1.), s=max(px/band,.03);
  float n=.62*frothNoise(q/max(.6*band,.05))+.38*frothNoise(q/max(.12*band,.02)+vec2(19.7,7.3));
  float beats=clamp((n-.5)*1.7+.5,0.,1.)*.84+.08;
  float near=smoothstep(beats-s,beats+s,depth);
  return mix(near,depth,smoothstep(.25,1.,px/band))*smoothstep(0.,.05,depth);
}`;
const frothLight=frothDay+`
uniform vec3 sunDir;
uniform float directSun;
// The sunlight that reached the last point frothColour() lit.
float frothSun=0.;
// Shadows fill from the sky. relief: what the lobes round it leave of the sun, 1 for none.
// shadeAt: where the shadow of the swell is looked up, for froth lifted off the water it lies on.
vec3 frothColourAt(vec3 n,vec3 place,vec3 shadeAt,float open,float relief){
  float lit=directSun, dark=0.;
  if(directSun>0.) dark=swellShade(shadeAt+vec3(0.,.35,0.));
  if(directSun>0.) lit*=1.-landShadow(place,vec3(0.,1.,0.));
  // Deep between the lumps light has passed through more water than air. In photos of these
  // beaches foam stays close to neutral (a* -1.5 to +2.9): greener, it read cyan.
  vec3 c=mix(1.14,1.,directSun)*mix(vec3(.465,.49,.53),vec3(.725,.735,.765),smoothstep(-.35,1.,dot(n,normalize(sunDir+vec3(0.,1.3,0.)))))*mix(vec3(.45,.48,.525),vec3(1.),open)*sceneTint[6];
  // In the swell's shadow: a mass, as the landed froth on the face and under a lip (massedLight()).
  lit=massedLight(c,lit,dark,1.);
  frothSun=lit;
  return frothLit(c,open,lit*relief,n.y,dot(n,sunDir));
}
vec3 frothColour(vec3 n,vec3 place,float open,float relief){ return frothColourAt(n,place,place,open,relief); }
// Thin foam seen against the sun lets light through, scattered forward: torn margins and drops
// shine while the thick of the heap stays in its own shade. Henyey-Greenstein, g = .5,
// 1 straight at the sun. Call after frothColour().
vec3 frothThrough(vec3 place,float thin){
  vec3 eye=cameraPosition-place;
  float toward=-dot(eye,sunDir)*inversesqrt(max(dot(eye,eye),1.e-6));
  float lobe=.125/pow(max(.25,1.25-toward),1.5);
  return frothSun*thin*lobe*sceneTint[5]*vec3(.40,.39,.36);
}`;
// Water off a board as short streaks along its projected flight.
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
  // A small sprite is one drop drawn out by its flight. Only a large one has
  // room for a cluster of them.
  float one=1.-smoothstep(0.,1.,length(q)), many=smoothstep(.34,.70,.55*f.b+.5*f.r);
  float streak=one*one*mix(1.7,2.2*many,grown);
  vec3 c=vec3(.70,.77,.82)*sceneTint[6]+directSun*sceneTint[5]*vec3(.33,.29,.24);
  gl_FragColor=vec4(air(c,place,1.),min(1.,opacity*streak));
}`;
function whitewater(T,uniforms,{columns,rows,clumps}) {
  // How far the heap follows the sections along the crest (0: not at all, 1: down to .35 of it where thinnest).
  const heapSections='1.';
  const group=new T.Group();
  // The heap is a strip of columns, 15 cm apart before the eye and 80 cm at the ends. What each column
  // reads of a tile on its own, down to its finest grain, it keeps all the way down the front: noise finer
  // than two columns stood as a fence of thin strokes down the fall line, the fur of the close frames
  // (31 Dec: 3 px wide at Amado 16 close, one column). Read blurred to twice their spacing.
  // apart: the spacing of the columns there, in metres, handed to each vertex (as an attribute, so that the
  // shaders of 620 and of 320 columns are one).
  const liftLod=`
attribute float apart;
// The froth that lifts the heap: half a metre at least.
float liftLod(){
  return log2(max(.5,2.*apart)*float(textureSize(heapTile,0).x)/${heapRepeat.toFixed(1)});
}
// The foam tile at a column, read at rate tiles a metre along the crest.
vec4 alongCrest(vec2 at,float rate){
  return textureLod(foamTile,at,log2(max(1.,2.*apart*rate*float(textureSize(foamTile,0).x))));
}`;
  // The strip lies at x=u*(46+66u^2) for u from -1 to 1; its columns at x are this far apart.
  const apartAt=x=>{
    const a=Math.min(Math.abs(x),112);
    let u=a/112;
    for (let k=0;k<6;k++) u-=(u*(46+66*u*u)-a)/(46+198*u*u);
    return (46+198*u*u)*2/columns;
  };
  const strips=[], aparts=[], indices=[];
  for (let order=0;order<2;order++) for (let j=0;j<=rows;j++) for (let i=0;i<=columns;i++) {
    const at=strips.length/3, u=2*i/columns-1;
    strips.push(u*(46+66*u*u),j/rows,order);
    aparts.push((46+198*u*u)*2/columns);
    if (i<columns && j<rows) indices.push(at,at+columns+1,at+1,at+1,at+columns+1,at+columns+2);
  }
  const shell=new T.BufferGeometry();
  shell.setAttribute('position',new T.Float32BufferAttribute(strips,3));
  shell.setAttribute('apart',new T.Float32BufferAttribute(aparts,1));
  shell.setIndex(indices);
  group.add(new T.Mesh(shell,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,extensions:{derivatives:true},alphaToCoverage:true,
    vertexShader:waves+rollerShader+liftLod+`
      varying vec3 place, normalAt, heapPlace, heapBase;
      varying float body, tall, fore, heapRunning, foot;
      void main(){
        gl_Position=vec4(2.,2.,2.,1.);
        body=0.;
        foot=0.;
        if(incidence.y<.38 || face<=.35) return;
        float x=position.x, reach=rollerLength(), down=mix(-.55,1.08,position.y)*reach;
        vec3 line, p, q, left=vec3(-1.,0.,0.), right=vec3(1.,0.,0.);
        float strength=0., H=0., heap=1., taper=0., ends=1.;
        // Here, a little further down, and to either side. A section does not end
        // in a straight cut. Its ends taper toward the toe, by a different length
        // at every height. As a loop the wave is compiled only once. Nothing more goes into it:
        // a fifth pass for the crest, reusing the lip of its column, took SwiftShader from 21 s and
        // 334 MB to 118 s and 924 MB to compile the heap, and 36 s and 531 MB without the reuse.
        for(int i=0;i<4;i++){
          // Where nothing breaks there is no end to look for: that is most of the strip.
          if(i>1 && heap*strength<=0.) break;
          float aside=i==2 ? -taper : i==3 ? taper : 0., here, tallness;
          sameColumn=i==1;
          vec3 mark=crestLine(x+aside,position.z);
          vec3 found=onRoller(x+aside,mark,down+(i==1 ? .12 : 0.),here,tallness);
          if(i==0){
            line=mark; p=found; strength=here; H=tallness; heap=risen;
            taper=(.7+5.2*position.y)*mix(.30,1.7,texture2D(foamTile,vec2(down*.16+line.x,x*.013+.05*clock)).b);
          } else if(i==1) q=found;
          else { ends*=smoothstep(.0,.6,here); if(i==2) left=found; else right=found; }
        }
        strength*=ends;
        // Sections along the crest: the white of a breaking wave is thicker in some stretches and thinner in others, ten
        // to forty metres long, moving slowly along it. Even all along, the broken wave seen from above stood as one
        // straight white strip (cinema critic, 1 Jan 2027). One rhythm s(x,t) for the heap, the lip's landing and the
        // field's birth, in plain sines so that GLSL and WGSL agree (the same s() as the lip's landing in web/gpu/lip.js):
        // thinner sections have a lower, thinner heap, down to .35 of it.
        float sections=.5+.26*sin(6.2832*x/22.+.37*clock)+.16*sin(6.2832*x/9.3-.61*clock+1.7)+.08*sin(6.2832*x/37.+.23*clock+4.1);
        strength*=mix(1.,.35+.65*smoothstep(.30,.70,sections),${heapSections});
        vec3 along=normalize(vec3(0.,q.y-p.y,max(.02,q.z-p.z)));
        normalAt=vec3(0.,along.z,-along.y);
        // Where on the froth, with its own moment in the cycle. The fragments lay it anew themselves:
        // across a triangle where one corner has started a new cycle the coordinates would smear.
        // Down the front in metres as it stands, from the crest: down is in the water at rest, and
        // the steep face stands three to five of those metres up in one, which drew every lobe out
        // into a streak down the fall line (lead, 31 Dec: lilac fur). The straight line from the
        // crest is within a tenth or two of the way along the face. The crest of the wave itself, after
        // the loop: there it compiles in a few seconds (19 s and 341 MB for the whole heap). Where
        // nothing breaks it is not looked up: there the slope here stands for the whole way.
        float metres=down*length(q-p)/.12;
        vec3 crest=p;
        if(heap*strength>0.){
          vec4 crested;
          float crestH;
          crest=unfolded(vec3(x,0.,-line.y),clock,vec2(0.),crested,crestH);
          metres=sign(down)*length(p-crest);
        }
        heapPlace=vec3(heapAt(x,line.x,metres),heapShift(x,line.x));
        heapRunning=heapRun();
        float phase;
        vec4 flows=heapFlows(heapPlace.xy,clock,heapPlace.z,heapRunning,phase);
        // Swell up behind the crest and end in a blunt toe that wanders.
        // Long surges run ahead of the rest and short tongues break their edge.
        float wander=.55*alongCrest(vec2(x*.021+line.x,.045*clock),.021).b+.30*alongCrest(vec2(x*.063+line.x,.13*clock),.063).b
          +.15*alongCrest(vec2(x*.23+line.x,.31*clock),.23).b;
        float toe=clamp(.68+1.9*(wander-.5),.34,.87);
        float front=(down/reach+.55)/1.63;
        // A dying bore breaks up into pieces, a new one does not begin with them.
        float surge=alongCrest(vec2(x*.11+line.x,.21*clock),.11).b;
        strength*=mix(1.,mix(smoothstep(.40,.62,surge),1.,smoothstep(.25,.80,strength)),max(1.-fray,smoothstep(1.2,2.6,line.z)));
        // Where the strip lets go of one crest and takes up another, two columns
        // side by side lie two wavelengths apart. Nothing may show between them.
        strength*=smoothstep(-2.,-1.7,line.z)*(1.-smoothstep(10.,10.4,line.z));
        // The heap sinks into the flat foam before the strip ends. It starts as
        // torn lace and closes as it rises, so no white blob pops up on a green face.
        // A bore across: a roller riding the front face. Its back tapers into the foam behind it; it stands highest
        // some .3 to .6 H behind its toe, round on top, and is steepest at the toe (t(2-t) over the last .18 of the
        // way, about a metre). Full from just behind the crest to the toe and cut off by the ceiling below, it stood
        // as a flat white table (VFX critic, Tonel and Amado at the break, 31 Dec); falling over .14 of it, as a wall
        // (barrel critic, 1 Jan 2027).
        float fall=clamp((toe+.10-front)/.18,0.,1.);
        float profile=smoothstep(0.,toe,front)*fall*(2.-fall), beyond=heap*strength*(1.-smoothstep(84.,109.,abs(x)));
        // Behind a landing it grows out of the white already there: whole at once but flat on the landed froth, and
        // thickening as it rises (heap), where faded in with its height it appeared as a ghost of itself (one body of
        // water, Florian, 1 Jan 2027: nothing spawned whole, no foam out of nowhere).
        float seen=smoothstep(0.,.30,heap)*strength*(1.-smoothstep(84.,109.,abs(x)));
        body=seen*profile;
        tall=min(1.7,H)*smoothstep(.18,.5,H);
        fore=front;
        // Low mounds and uneven surges at the crest. Ribs down the fall line combed the heap; they
        // are gone, their mean height kept.
        // A spilling crest wears a low roller, barely above its top (judged photos: .06 H). The ball of
        // a lip that has landed stands up to the height of the crest.
        float bulk=tall*beyond*(swollen(flows,phase,x,line.x,liftLod())+.03
          +.14*smoothstep(.30,.85,surge)*(1.-smoothstep(.20,.75,front)))*mix(.45,1.,smoothstep(.1,.5,plungeOf(line.x)));
        heapBase=p;
        // Its top is no ruler: round lumps a metre or few across stand higher and lower along the crest, each
        // wave's own, and rare clumps higher still. All of them change as they roll: a lump fixed to the crest
        // rode along with it as a block of ice (critics, round 2).
        // Read blurred to the columns, as the toe (alongCrest()): a blurred tile is flatter, so the clumps start
        // lower to stay as many (.0045 of the tile on average, as before, blurred as at the middle of the strip).
        float clump=smoothstep(.725,.915,alongCrest(vec2(x*.17+line.x,down*.21+.4+.05*clock),.21).b);
        float lumpy=.6*alongCrest(vec2(x*.061+line.x,.025*clock+.71),.061).b+.4*alongCrest(vec2(x*.19+.37*line.x,.06*clock+.29),.19).b;
        // A roller riding the front face, in metres across: from the water at its toe it rises steepest there (about
        // 65 degrees), rounds over and stands highest (at its top, below) .30 to .60 H behind the toe, and sinks
        // .20 H behind that into the foam on the back. What lifts it fills it up to there at most. Filled up to the
        // top all the way back and falling to the toe over a few tenths of a metre, it stood as a slab at the height
        // of the crest with a wall in front; risen from a level far under the water and pushed forward by the lift
        // as it rose, its lower half still stood at 75 to 90 degrees (wave lab side cuts, Tonel 16:30, 1 Jan 2027).
        // Where its end lies the water is looked for down the face's own slope here.
        float ceilY=(.72+.24*lumpy+.20*clump)*H, run=max(.02,q.z-p.z)/.12, width=mix(.35,.60,lumpy)*H;
        float behind=max(0.,(toe+.10-front)*1.63*reach*run)/width, ahead=1.-min(behind,1.);
        float floorY=clamp(p.y-(p.y-q.y)/(.12*run)*behind*width,crest.y-1.1*H,p.y);
        float rounded=floorY+(ceilY-floorY)*sin(1.5708*(1.-ahead))-.20*H*smoothstep(1.,2.2,behind);
        // Thick from its toe up, torn only at the toe itself: thin over the last .18 of the way, the lower half of
        // its front let the dark face through in spots (barrel critic, 1 Jan: a dalmatian rock). Our photos of Tonel
        // have the front white almost to the water.
        body=seen*smoothstep(0.,toe,front)*smoothstep(0.,.20,behind);
        // Lifted up: along the face's own normal the points of a steep front were pushed off the face, and stood as
        // a wall a metre ahead of the water under them (same side cuts); a little of it keeps it off a steep face.
        vec3 rising=normalize(.20*normalAt+vec3(0.,1.,0.));
        float lift=min(bulk*smoothstep(0.,toe,front),max(0.,rounded-p.y)/rising.y);
        vec3 heaped=p+lift*rising;
        // Under its top the heap bends over softly, never cut flat (knee: e/(1+e/k) reaches the top only far above it).
        float topAt=(.72+.24*lumpy+.20*clump)*H-p.y, raised=heaped.y-p.y, rounding=max(.01,.12*H);
        float overKnee=max(0.,raised-topAt+rounding);
        heaped.y=p.y+max(0.,min(raised,topAt-rounding)+overKnee/(1.+overKnee/rounding));
        // Where a section ends, or where the heap has yet to rise behind a landing, it sinks before it thins: capped
        // by the roller's top, it stood as tall as it could until the fragments cut it off, and ended in a square
        // wall (harsh critic on trial c2: desk Amado 89 to 34 L* in 5 px, desk Zavial 63 to 40 in 1; the square of
        // what breaks there taken before the cap still stood at the cap, trial d2b). Under the cap, as what breaks.
        heaped=p+(heaped-p)*smoothstep(0.,1.,beyond);
        p=heaped;
        // Its lowest fifth, at the front, in its own shade: in our photos of Tonel only the bottom 15 to 20 % of
        // the front is grey, softly, above the water it runs onto.
        foot=(1.-smoothstep(.12,.30,(p.y-floorY)/max(.05*H,ceilY-floorY)))*step(behind,1.)*smoothstep(.10,.60,bulk/max(.1,H));
        // The froth is laid on the heap as it now stands. Its places were set on the water below it, and
        // the lift spreads rows that lie close together there over the height of the heap: every lobe was
        // drawn out along the lift into fur (VFX critic, round 3). The way down the heap counts what it
        // climbs and what it falls as well: the straight line from the crest (as before) barely grew down
        // its steep front, and there each lobe ran down the whole front in a comb (barrel critic, 1 Jan).
        // Down its front by what it has fallen from its top, where it stands that tall.
        heapPlace.y+=smoothstep(.10,.60,bulk/max(.1,H))*max(0.,ceilY-max(rounded,heapBase.y));
        // Lit along the crest too: the way the row runs between the two ends looked up above. Lit by
        // its slope down the front alone, each column took its own and the heap was banded down the fall
        // line (lip builder, 31 Dec). Where two columns lie on different crests the slope is held to 45
        // degrees.
        vec3 span=right-left, row=vec3(1.,clamp(span.y/max(.1,span.x),-1.,1.),clamp(span.z/max(.1,span.x),-1.,1.));
        // Down the front by its own slope where the roller shapes it, not the face's under it: what its top falls
        // over the same step (.12 of down), level at its top.
        float shaping=smoothstep(-.03,.03,(bulk*smoothstep(0.,toe,front)*rising.y-(rounded-heapBase.y))/max(.1,H))
          *smoothstep(0.,.05*H,rounded-heapBase.y);
        float dropping=-(ceilY-floorY)*1.5708*cos(1.5708*(1.-ahead))*step(behind,1.)/width*max(.02,q.z-heapBase.z);
        along=normalize(vec3(0.,mix(q.y-heapBase.y,dropping,shaping),max(.02,q.z-heapBase.z)));
        normalAt=normalize(cross(along,row));
        // Its lobes stand out of it: the billows of the bake, half a metre to a metre and a half across, lift its surface
        // by up to a third of its height, each with its own outline against the sea and its own underside. The roller's
        // top caps what lifts it (swollen()), and with the fragments' relief alone the heap stood as one smooth dome from
        // a phone (lead, 1 Jan 2027, trial b). Read where the fragments read the froth, in the billows' own spread.
        float turnOf;
        vec4 laid=heapFlows(heapPlace.xy,clock,heapPlace.z,heapRunning,turnOf);
        float lobe=(twoPhase(heapFrothAt(laid.xy,liftLod()),heapFrothAt(laid.zw,liftLod()),turnOf,heapMean).r-heapMean.r)/.055;
        // A finer billow on each, 1.7 times as many, breaks the outline of the tallest into two or three: alone, where
        // the roller's lump and a billow stood in one place, it rose as one smooth cone, a snow peak (lead, trial e3).
        float finer=(twoPhase(heapFrothAt(laid.xy*1.7+vec2(5.3,2.9),liftLod()+.77),heapFrothAt(laid.zw*1.7+vec2(5.3,2.9),liftLod()+.77),turnOf,heapMean).r-heapMean.r)/.055;
        lobe=clamp(lobe,-2.,2.);
        lobe=lobe*(1.-.15*abs(lobe))+.45*clamp(finer,-2.,2.);
        p+=normalAt*lobe*${lobeLift.toFixed(2)}*tall*smoothstep(.10,.60,bulk/max(.1,H))*smoothstep(.05,.30,body);
        // The mesh of the sea is coarser and rises above the true surface between
        // its columns. Move toward the eye, or it cuts the heap into teeth.
        vec3 toward=cameraPosition-p;
        p+=toward*min(.02,.30/max(1.,length(toward)));
        place=p;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:atmosphere+staticShadow+swellLight+frothLight+`
      uniform sampler2D foamTile;
      uniform float clock;
      ${lumpShader}
      varying vec3 place, normalAt, heapPlace, heapBase;
      varying float body, tall, fore, heapRunning, foot;
      void main(){
        // Too thin to pass the test below, whatever the tile says.
        if(body<.06) discard;
        float r=length(cameraPosition-place);
        float phase;
        vec4 flows=heapFlows(heapPlace.xy,clock,heapPlace.z,heapRunning,phase);
        const mat2 turn=mat2(.94,.34,-.34,.94);
        vec4 b=twoPhase(texture2D(foamTile,flows.yx*.23+.3),texture2D(foamTile,flows.wz*.23+.3),phase,tileMean),
             d=twoPhase(texture2D(foamTile,flows.xy*.83+.6),texture2D(foamTile,flows.zw*.83+.6),phase,tileMean),
             g=twoPhase(texture2D(foamTile,flows.yx*2.9),texture2D(foamTile,flows.wz*2.9),phase,tileMean),
             jet=twoPhase(texture2D(foamTile,turn*flows.xy*.40+.2),texture2D(foamTile,turn*flows.zw*.40+.2),phase,tileMean);
        // Let the thin margins tear into the lace beneath. Only the margins: torn through the thick of the
        // heap it showed the dark face and the black cavity behind it in spots, a dalmatian rock (barrel
        // critic, 1 Jan: 28 % of a landing blob below L* 35).
        float near=1.-smoothstep(14.,80.,r), tattered=mix(1.25,.70,smoothstep(.12,.45,fore));
        float torn=body+min(1.,3.*body)*(1.-smoothstep(.25,.55,body))*(tattered*(.35*b.r+.35*jet.r+.30*d.r-.5)+.25*near*(d.a-.5));
        // Every edge over a pixel and a half at least, as far as what draws it changes from one pixel to the next:
        // where the heap thins fast across a pixel, at the foam ball and its toe from a phone or the desk, it ended
        // in steps of 50 to 65 L* between one pixel and the next (lip builder, 1 Jan 2027); over .75 of its change
        // they stood where they were (r9n). Seen edge on it thins out over its last pixels. By its smooth normal as
        // well, the top of the heap seen from the cliff let the water through in stripes (r9p).
        vec3 drawnUp=normalize(cross(dFdx(place),dFdy(place))+vec3(0.,1.e-6,0.));
        // At its ends and its toe over two and a half (seam auditor on trial e2, 1 Jan 2027: cut in 1.9 to 2.5 px).
        float spread=max(.14,2.5*fwidth(torn));
        float alpha=smoothstep(.22-spread,.22+spread,torn)*smoothstep(0.,.04,abs(dot(drawnUp,normalize(cameraPosition-place))));
        // How much of the froth's own relief a pixel can hold: its width in metres. Foam is light scattered
        // many times; from the sand or a phone it reads smooth, its billows soft and its creases at .85 to .95
        // of the lit side (barrel critic, 1 Jan: tex5 0.5 to 1.4 L* in photos, 6.5 to 14 in ours).
        // Its billows and lobes, a cauliflower of .2 to 2 m, stand out as far as a pixel can hold them (the mip levels
        // average them away beyond): from a phone on the sand
        // (about .1 m a pixel) the heap read as one smooth dome of white plastic, with no lobes and no shaded pockets,
        // where in photos the pockets stand at L* 55 to 70 between lobes at 85 to 95 (lead, 1 Jan 2027, trial b).
        float px=length(fwidth(place)), detail=1.-smoothstep(.03,.12,px), lobes=1.-smoothstep(.25,1.,px);
        // The sun in the strip's own frame: along the crest, down the front, and out of it.
        vec3 across=normalize(normalAt), sideways=normalize(vec3(1.,0.,0.)-across.x*across), along=cross(sideways,across);
        vec2 toSun=vec2(dot(sunDir,sideways),dot(sunDir,along));
        float level=length(toSun), rise=max(0.,dot(sunDir,across))/max(.05,level);
        vec2 u=level>1.e-4 ? toSun/max(level,1.e-4) : vec2(1.,0.), w=vec2(-u.y,u.x);
        // The froth as it stands, one read of the baked heap a phase (seaTiles()): the billows the
        // mesh is lifted by, and on them the small round lobes, 60 cm down to a few, a cauliflower;
        // its slope from the bake, which the mip levels smooth as the pixel grows (screen derivatives
        // are constant over 2 x 2 pixels and showed as a mosaic); and the billows 40 cm toward the sun.
        float height=${heapRelief.toFixed(2)}*tall*smoothstep(.05,.5,body);
        vec4 here=twoPhase(heapFroth(flows.xy),heapFroth(flows.zw),phase,heapMean);
        float ahead=twoPhase(heapFroth(flows.xy+.40*u),heapFroth(flows.zw+.40*u),phase,heapMean).r;
        vec2 grad=${heapSteep.toFixed(1)}*(2.*here.ba-1.), slope=height*grad;
        slope*=mix(.35,1.15,max(detail,lobes))/(1.+.60*length(slope));
        // Its front is a cascade sliding down, smoother than the boils on its top: with the relief of the top it
        // stood in streaks down its fall line, lit from the side (Tonel close, 16:30, 1 Jan 2027; gone without it).
        // How steep it stands as drawn: the normal it is lit by leans with the face under it, and there the front
        // read as no steeper than the face, so the relief stayed (same view).
        slope*=mix(1.,.65,smoothstep(.25,.75,1.-abs(drawnUp.y)));
        vec3 n=normalize(across-slope.x*sideways-slope.y*along);
        // Under a low sun each lobe throws its shadow on the next behind it (horizon mapping, Max
        // 1988): what rises toward the sun above the sun's own height there. From afar what the
        // sunlit tops scatter fills the shade. Soft, a billow wide: cut hard it left pixel-sharp dark
        // gaps and combed streaks between the lobes (photographer and spray builder, 31 Dec).
        float block=height*max(.5*dot(grad,u),(ahead-here.r)/.40)-rise;
        float relit=1.-smoothstep(0.,.80,block)*mix(.15,.55,max(detail,lobes));
        // Less light reaches the folds between the billows, and a little less the gaps between the small
        // lobes on them. From afar what they scatter fills them. Never darker than froth in open shade:
        // in photos the darkest of a sunny heap is L* 53 to 62, not the black of a gap.
        float open=.90+.10*mix(.5,smoothstep(.25,.60,here.r),detail);
        // The heap leans over its own foot.
        open*=1.-.10*smoothstep(.45,.85,fore);
        open*=1.-.16*foot;
        // Drops and bubbles, packed and never smooth, close by only. Further off they lie far below a
        // pixel, and their grain read as gravel.
        // The shadow of the swell on the water the heap lies on: looked up where each column was lifted to,
        // the coarse copy of the wave cast it on some columns and not the next, in stripes down the fall line.
        // A mass of bubbles scatters light many times over: the side of the heap turned from the sun is lit by what its
        // sunlit side takes in and stays near-white and near-neutral, .85 to .95 of the lit side (harsh critic on trial b,
        // 1 Jan 2027: lit as an opaque surface, its shaded front stood at L* 50, blue-violet, under a top of 84). So it
        // is lit as if the heap as a whole turned .65 of the way to the light; its lobes keep their own slope and shadows.
        vec3 lightN=normalize(n+.65*(normalize(sunDir+vec3(0.,1.3,0.))-across)+vec3(0.,1.e-4,0.));
        vec3 c=frothColourAt(lightN,place,heapBase,open,relit)*(.84+.30*mix(.5,.4*d.g+.6*g.g,1.-smoothstep(12.,30.,r)));
        // With the sun behind it the heap hides the bright sky round the sun from its own front, which
        // sees only the deep blue half away from it: at Zavial, 28 Dec 15:00, the ball in its own shadow
        // stood at L* 43, b* -17, as dark as the face (lead, our own film). Lit from the side (Amado,
        // 16:30, N.L -.47 on the front) it keeps L* 53, b* -7, as in the sunny photos.
        // By the heap's own way, not each lobe's: by the lobes it fell in dark specks.
        // Under a low sun the light of the sky is rose and lavender already (sceneTint[6]), and times the blue of the
        // half away from the sun the backlit front came out violet: at Beliche, 31 Dec, L* 44, a* +6, b* -23 below a
        // horizon of b* +5 (lip builder and lead, 1 Jan 2027). Foam is a near-white scatterer and takes the colour of
        // the light on it, and the sun behind it comes through: its front keeps .92 of the light and none of the sky's
        // hue. At .70, .82, .96 (the film at Zavial, 28 Dec 15:00) it stood blue-violet at L* 50 under a top of 84
        // (harsh critic on trial b).
        vec3 skyHue=sceneTint[6]/max(.001,dot(sceneTint[6],vec3(.2126,.7152,.0722)));
        c*=mix(vec3(1.),vec3(.93,.92,.91)/skyHue,directSun*(1.-smoothstep(-.90,-.45,dot(across,sunDir))));
        // Froth is bubbles in clumps of every size, a hand to half a metre across, that tumble down the front as the heap
        // rolls, each lit on its top and shaded in its crease. From the bake alone, laid along the heap's rows, the heap
        // stood as a smooth snowdrift with brushed smears: L* 85 and streaks .34 to .65 of its texture, where photos show
        // L* 68 to 81 and .05 to .28 (realism critic on the live build, 1 Jan 2027). Round in metres where the heap
        // stands: along the crest and up its front (down its top), falling down the front at .6 m/s. Up to a pixel of
        // half their size: faded from a fifth of it, a phone's view from the sand (.15 to .3 m a pixel) lost them.
        vec2 fronts=vec2(heapPlace.x,place.y+.6*clock), tops=heapPlace.xy;
        float topness=smoothstep(.45,.85,abs(normalAt.y)), w1=1.-smoothstep(.20,.45,px), w2=1.-smoothstep(.07,.16,px);
        float clumps=.6*w1*(mix(frothNoise(fronts/.45),frothNoise(tops/.45+7.3),topness)-.5)
          +.4*w2*(mix(frothNoise(fronts/.16+3.1),frothNoise(tops/.16+5.9),topness)-.5);
        // Each clump lit on its top and dark in its crease: blobs, .66 to 1.14, where a gentle swing of the noise itself
        // (about a tenth) left the heap seen close by as flat paint (close Amado -1.5: L* 87, its box 62 % heap, 007fd),
        // and at .80 to 1.06 it moved its pixels by 1 to 3 L* (007ff).
        float lumped=smoothstep(-.12,.12,clumps);
        c*=.66+.48*lumped;
        // Little of the sun or the sky reaches down between its billows and lobes, of .2 to .5 of its height (3 to 10
        // pixels from a phone): grey pockets, L* 50 to 65, beside bright lobes on any foam, backlit or not (lead, 1 Jan
        // 2027: from the phone the roller read as one smooth slab). As occlusion after its light as a whole, so that it
        // does not fade near full light as the lobes' own slope does. From the billows of the bake, no read of its own:
        // they lie within .62 to .79 (p10 to p90), half a metre across, and keep most of that spread to 44 cm a texel,
        // so the pockets are their lowest tenth or so, measured in their own spread (.066), not on 0 to 1: narrow and
        // darkest at their cores, between lobes at full light. Over their lower third the pockets stood as broad grey
        // stains, L* 42 at the heap's p10 (Tonel and Amado from the phone, r9w).
        float deep=1.-smoothstep(-1.9,-.3,(here.r-heapMean.r)/.066);
        // What reaches into them is light the froth round them has scattered, of the colour of all of it: grey, not the
        // sky's blue (the critic on trial c2: pockets b* -3 to -10, hue 246 to 267).
        c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),.8*deep);
        c*=1.-.50*deep*(1.-smoothstep(.60,2.,px));
        // Where the heap is thin it is wet froth, water with air in it, and the water behind it shows through: a share
        // of the pixel's samples (alpha to coverage), the sea behind it drawn in the rest, the more the thinner and where
        // it is torn. Not through its thick body: there it made dark holes in the white. Painted a flat grey for that
        // water, the thin front stood as a pistachio band with blotches over the face (Beliche critic on trial d2a, 1 Jan
        // 2027) and as brushed grey smears (realism critic on the live build).
        float gap=(1.-smoothstep(.15,.65,.38*jet.r+.22*b.r+.40*here.r))*(1.-smoothstep(60.,200.,r));
        alpha*=1.-(1.-smoothstep(.12,.50,body))*(.40+.35*gap);
        // And where it is thin, between its clumps: lace with the sea in its holes, not a film (cinema critic, 1 Jan 2027:
        // "a bubbly, lumpy mass that thins into see-through lace").
        alpha*=mix(1.,.5+.5*lumped,1.-smoothstep(.15,.60,body));
        // Against the sun the torn margins of the billows glow, their thick crowns stay in shade.
        c+=frothThrough(place,(1.-smoothstep(.22,.70,body))*(1.-.6*gap));
        // Its outline is no clean cut: its top and ends stood 1.3 to 3.5 times as sharp as the water's own edges and
        // ragged by about a pixel, where real white water is 3.7 to 10.8 (seam auditor on trial e2, 1 Jan 2027). Within
        // a fifth of its height of where it tears (torn) or of its outline against what lies behind it, it breaks up as
        // every white does (frothEdge(): Weta's aeration roughening, where water changes state), laid on the froth so it
        // rolls with it. Its outline found by the normal it is lit by, lobes and all: by the roller's smooth one the lobes'
        // own outlines against the sea stayed cut (007abe: S3 unchanged at 2.0 to 2.7).
        // Inside, a roller is opaque aerated water: it tears only where it is thin, under about a tenth of a metre, as
        // the lip and the landed sheet do, never for being seen edge on (lead, 1 Jan 2027; torn so, its inside showed
        // lace at Amado and the sea through Beliche's top, 007abi).
        // Only where the roller itself turns away from the eye, at its top, its ends and its back: by the lit normal alone
        // each lobe's flank tore lace into the middle of the heap seen face on (Amado from the phone, 007abp).
        vec3 toEye=normalize(cameraPosition-place);
        float edgeOn=dot(n,toEye), rim=abs(dot(across,toEye));
        float inside=px*min((torn-.22)/max(fwidth(torn),1.e-4),abs(edgeOn)/max(fwidth(edgeOn),1.e-4)-1.+40.*smoothstep(.12,.30,rim));
        float band=max(.10,.20*tall);
        vec2 aerated=heapPlace.xy*vec2(1.,1.6);
        float thick=place.y-heapBase.y;
        alpha=min(alpha,frothEdge(inside,band,aerated,px)*frothEdge(thick,.10,aerated+vec2(7.1,3.3),px));
        gl_FragColor=vec4(air(c,place,1.),alpha);
      }`
  })));
  let state=5;
  const random=()=>(state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  // Heavier drops that hide what is behind them.
  const drops=clumps>4000 ? clumps : clumps>>1, seeds=new Float32Array(3*drops);
  for (let i=0;i<drops;i++) {
    const x=2*(i+.5)/drops-1;
    seeds.set([x*(34+42*x*x),random(),random()],3*i);
  }
  const loose=new T.BufferGeometry();
  loose.setAttribute('position',new T.BufferAttribute(seeds,3));
  loose.setAttribute('apart',new T.BufferAttribute(Float32Array.from({length:drops},(_,i)=>apartAt(seeds[3*i])),1));
  group.add(new T.Points(loose,new T.ShaderMaterial({
    uniforms,alphaToCoverage:true,
    vertexShader:waves+rollerShader+liftLod+`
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
        // Most are thrown off the top of the heap, the rest ahead of the toe.
        bool ahead=h.y>.72;
        float from=ahead ? .62 : -.20+.42*h.y, down=(from+(ahead ? .34 : .30)*u)*reach;
        float strength,H;
        vec3 p=onRoller(x,line,down,strength,H);
        if(strength<.1) return;
        // Clots of water, a few centimetres, not puffs.
        float size=min(.09,min(1.5,H)*(.022+.085*h.z*h.z*h.z))*strength*smoothstep(0.,.1,u);
        float rise=ahead ? .16 : .10+.66*h.x*h.x*h.x*h.x;
        // They leave from the top of the billow that throws them.
        float was;
        vec4 left=heapFlows(heapAt(x,line.x,from*reach),clock-u*span,heapShift(x,line.x),heapRun(),was);
        float lift=ahead ? .10 : swollen(left,was,x,line.x,liftLod())*smoothstep(0.,.42,(from+.55)/1.63);
        p.y+=min(1.6,H)*strength*(rise*(4.*u*(1.-u))+lift);
        p.x+=.5*(h.x-.5)*u;
        vec4 eye=viewMatrix*vec4(p,1.);
        float across=pixelHeight*projectionMatrix[1][1]*size/max(.2,-eye.z);
        if(eye.z>-1.2 || across<1.) return;
        open=mix(.80,1.,h.x);
        // The drops drift apart a little as they fall.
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
        // A handful of drops of mixed size, none of them round clouds.
        vec3 a=texture2D(foamTile,patchUV+p*.06).rgb, b=texture2D(foamTile,patchUV*1.7+p*.17).rgb;
        vec3 fleck=texture2D(foamTile,patchUV*2.3+p*.11).rgb;
        float limit=.56+.32*r+.20*tear;
        // Dense water with a defined edge.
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
    group.add(new T.Points(g,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
      vertexShader:waves+rollerShader+airborneVertex+main,fragmentShader:atmosphere+airborneFragment})));
  };
  // A planing board throws a fan off each rail. Reads the wakes only.
  const fan=[];
  for (let i=0;i<Math.min(4200,clumps);i++) fan.push(i%2,random(),random());
  airborne(fan,`
    void main(){
      gl_Position=vec4(2.,2.,2.,1.);
      gl_PointSize=1.; opacity=0.;
      vec4 w=position.x<.5 ? wakes[0] : wakes[1], unused;
      if(abs(w.w)<.02) return;
      vec3 g=fract(sin(vec3(91.7,173.3,311.9)*(position.z+position.y*7.))*24634.6345);
      cut=g.xy*7.;
      if(w.w<0.){
        // Crown of drops round the point where a surfer went in.
        float age=max(0.,-w.w-.12*g.x), turn=6.2831853*position.y, up=1.4+2.6*g.y;
        vec2 ring=vec2(sin(turn),cos(turn))*(.5+1.5*g.z);
        vec3 p=surfaceAt(vec3(w.x,0.,w.y),unused);
        p.xz=w.xy+ring*(.25+age);
        p.y+=age*(up-4.905*age);
        emit(p,vec3(ring.x,up-9.81*age,ring.y),.05+.13*g.x*g.x,.9*smoothstep(0.,.05,age)*(1.-smoothstep(.35,.88,age)));
        return;
      }
      vec2 dir=vec2(sin(w.z),cos(w.z)), beam=vec2(dir.y,-dir.x);
      float span=.42+.40*g.x, age=fract(clock/span+position.y)*span;
      float side=position.z<.5 ? -1. : 1., speed=min(6.5,.85*omega/k);
      // Left by the tail this long ago, on the water that is there now.
      vec2 from=w.xy-dir*(.55+speed*age)+beam*side*.16;
      vec3 p=surfaceAt(vec3(from.x,0.,from.y),unused);
      float up=(1.1+2.9*g.y*g.y)*w.w, wide=(.5+2.1*g.z)*w.w;
      vec3 v=vec3(beam.x*side*wide+dir.x*speed*.25,up,beam.y*side*wide+dir.y*speed*.25);
      p+=age*vec3(v.x,up-4.905*age,v.z);
      v.y=up-9.81*age;
      emit(p,v,.014+.065*g.x*g.x*g.x,.80*w.w*smoothstep(0.,.04,age)*(1.-smoothstep(.55,1.,age/span)));
    }`);
  // Drops that write no depth come after the clear lip (renderOrder 3.5), so that it never covers those in front of it.
  for (const part of group.children) {
    part.renderOrder=part.material.transparent ? 4 : .6;
    part.frustumCulled=false;
  }
  return group;
}

// Draw into a multisampled half float buffer. The scene shaders write display RGB, so
// roll off what exceeds white and add a faint glare there.
function finish(T,renderer,fine) {
  const type=T.HalfFloatType, frame=new T.WebGLRenderTarget(1,1,{type,samples:4});
  frame.depthTexture=new T.DepthTexture(1,1);
  renderer.main=frame;
  // How much of the sky each point sees past its surroundings, at half size.
  const hollow=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false}));
  const glare=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2)), eye=new T.Camera();
  quad.frustumCulled=false;
  const pass=fragmentShader=>new T.ShaderMaterial({uniforms:{frame:{value:frame.texture},glare:{value:glare.texture},texel:{value:new T.Vector2()},grade:{value:0},vivid:{value:1.2},lift:{value:0},past:{value:null},keep:{value:0},light:{value:null},depths:{value:frame.depthTexture},shut:{value:null},unproject:{value:new T.Matrix4()},project:{value:new T.Matrix4()},occlusion:{value:0},step:{value:new T.Vector2()},nudge:{value:new T.Vector2()},share:{value:1},upward:{value:new T.Vector4()},aim:{value:new T.Vector4(.40,1,1.8,1)},down:{value:1},seed:{value:0},balance:{value:new T.Vector3(1,1,1)},facing:{value:0},flare:{value:0},sunView:{value:new T.Vector3()}},
    depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform sampler2D frame,glare,past,shut,light;uniform highp sampler2D depths;uniform mat4 unproject,project;uniform float occlusion;uniform vec2 texel,step,nudge;uniform vec3 balance,sunView;uniform vec4 upward,aim;uniform float share,grade,vivid,lift,keep,seed,facing,flare,down;varying vec2 at;'+fragmentShader});
  // In its alpha the glare carries the logarithm of the brightness, for the meter below.
  const bright=pass(`
    vec4 tap(vec2 p){vec3 c=clamp(texture2D(frame,p).rgb,0.,3.);return vec4(max(c-.94,0.)/(1.+max(c.r,max(c.g,c.b))),log(max(dot(c,vec3(.2126,.7152,.0722)),.001)));}
    void main(){gl_FragColor=.25*(tap(at+texel)+tap(at-texel)+tap(at+texel*vec2(1.,-1.))+tap(at+texel*vec2(-1.,1.)));}`);
  // Scalable ambient obscurance (McGuire et al. 2012): eight taps on a spiral,
  // each asking how far that point rises above the plane of this one. A 4 x 4
  // turn of the spiral is averaged out by the next pass.
  // The depth has one value for every second pixel of every second row (resolveDepth() in the
  // renderer), as many as this pass has points, so each point meets one pixel in its middle. On the border between two
  // an iPhone took now one and now the other, and flat water shut itself in, in level bands. Name the
  // pixel and take the place where its depth was read.
  const sounding=`
    ivec2 pixelAt(vec2 p){ivec2 size=textureSize(depths,0);return clamp(ivec2(floor(p*vec2(size))),ivec2(0),size-1);}`;
  const occlude=pass(sounding+`
    vec3 place(vec2 p){ivec2 i=pixelAt(p);vec4 q=unproject*vec4(2.*vec3((2.*vec2(i)+.5)*texel,texelFetch(depths,i,0).r)-1.,1.);return q.xyz/q.w;}
    void main(){
      vec3 c=place(at);
      if(-c.z>900.){gl_FragColor=vec4(1.);return;}
      // Take the smaller step on either side, so that edges keep their normal.
      vec2 next=2.*texel;
      vec3 l=c-place(at-vec2(next.x,0.)), o=place(at+vec2(next.x,0.))-c, d=c-place(at-vec2(0.,next.y)), u=place(at+vec2(0.,next.y))-c;
      vec3 n=cross(abs(l.z)<abs(o.z)?l:o,abs(d.z)<abs(u.z)?d:u);
      n*=inversesqrt(max(dot(n,n),1e-20));
      float reach=max(.75,-.016*c.z), radius=min(.12,.5*reach*project[1][1]/-c.z), sum=0.;
      vec2 cell=mod(floor(gl_FragCoord.xy),4.);
      float turn=6.2831853*fract((cell.x+4.*cell.y)*.4375+.13*cell.y), aspect=texel.x/texel.y;
      for(int i=0;i<8;i++){
        float k=(float(i)+.5)/8., a=turn+float(i)*2.3999632;
        vec3 v=place(at+radius*k*vec2(cos(a)*aspect,sin(a)))-c;
        float far=dot(v,v), up=dot(v,n)-.008*reach-.0007*-c.z;
        sum+=max(0.,1.-far/(reach*reach))*max(0.,up)/sqrt(far+.0004);
      }
      // What rises round a point shuts out sky, not the sun: the part of its light that comes straight
      // from the sun keeps (land: sky .6, sun .74 of the cosine, as in its shaders). sunView is the sun
      // in the camera's frame, as long as the share of it that gets through.
      float direct=.74*max(0.,dot(n,sunView));
      gl_FragColor=vec4(vec3(mix(max(0.,1.-.62*sum),1.,direct/(.6+direct))),1.);
    }`);
  const smoothen=pass(sounding+`
    float deep(vec2 p){vec4 q=unproject*vec4(0.,0.,2.*texelFetch(depths,pixelAt(p),0).r-1.,1.);return -q.z/q.w;}
    void main(){
      float z=deep(at), sum=0., all=0.;
      for(int i=-2;i<2;i++) for(int j=-2;j<2;j++){
        vec2 p=at+(vec2(float(i),float(j))+.5)*step;
        float w=max(.001,1.-abs(deep(p)-z)/(.4+.03*z));
        sum+=w*texture2D(shut,p).r; all+=w;
      }
      gl_FragColor=vec4(vec3(sum/all),1.);
    }`);
  // The light a camera meters: the mean of that logarithm over the water, the subject of these pictures,
  // from the level of the glare about sixteen texels across. A photographer exposes for the sea; a
  // meter over the whole picture was led by sky, cliffs and foam and left the water dark where it
  // fills the picture from above (Tonel on a phone at 16:00: sea L* 34, near sea 30). The water is what the
  // depth puts less than 1.5 m above the still sea, fading out by 4 m: sky and cliffs drop out, crests
  // and a low beach count in part. With little of it in view (the map, a view over land) the whole
  // picture is metered, as before; occlusion here says whether the depth and the camera are known.
  // While the sea runs, a camera's automatic exposure eases towards it over about a second and a half,
  // at any frame rate, also after a new beach or hour. A still picture (paused, or with reduced motion)
  // is drawn only when something changes, too seldom to ease: it is metered at once, as a photo.
  const meter=pass(sounding+`
    void main(){
      vec2 size=vec2(textureSize(glare,0));
      float level=max(0.,log2(max(size.x,size.y)/16.)), all=0., wet=0., weight=0.;
      for(int i=0;i<16;i++) for(int j=0;j<16;j++){
        vec2 p=(vec2(float(i),float(j))+.5)/16.;
        float l=textureLod(glare,p,level).a, w=0.;
        float d=texelFetch(depths,pixelAt(p),0).r;
        if(occlusion>0. && d<1.){
          vec4 q=unproject*vec4(2.*vec3(p,d)-1.,1.);
          w=1.-smoothstep(1.5,4.,dot(upward.xyz,q.xyz/q.w)+upward.w);
        }
        all+=l; wet+=w*l; weight+=w;
      }
      float whole=all/256., water=weight>0. ? wet/weight : whole;
      gl_FragColor=vec4(mix(mix(whole,water,smoothstep(.03,.12,weight/256.)),texture2D(past,vec2(.5)).r,keep),weight/256.,0.,1.);
    }`), meters=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false}));
  let metered=0;      // when the last picture was metered, 0 before the first
  let shown=null, graded=null;      // the film's shot in the last picture, and the ride being graded (end())
  const develop=pass(`
    // Interleaved gradient noise (Jimenez 2014), a new pattern every frame.
    float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    // A scene drawn with fewer pixels than the screen (share) is enlarged here: Catmull-Rom in five lookups,
    // held within the four pixels round the point, so that it neither blurs like the browser's enlargement
    // nor rings round foam and riders.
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
      // What is shut in loses skylight first and keeps a little of its colour.
      if(occlusion>0.) c*=mix(vec3(1.),mix(vec3(.12,.19,.25),vec3(1.),texture2D(shut,at).r),occlusion);
      c+=.55*textureLod(glare,at,1.5).rgb+.5*textureLod(glare,at,3.2).rgb+.4*textureLod(glare,at,4.8).rgb;
      // The white balance of a camera, set in end().
      c*=balance;
      // A photographer exposes for the subject, here the water: the meter reads the sea (meter above)
      // and opens up where it is darker than in photos of these beaches from the sand in sun: their sea
      // stands at L* 37 to 51 (median 44), its darkest half percent of the whole picture at 8 to 22.
      // Aimed at 63 to 48 (pale, hazy and telephoto photos), all ten default views came out milky on 1 Jan
      // 2027: sea L* 51 to 58, black point 23 to 35, C* of the far sea 4 to 9 up. At .40 the five on a
      // phone stand at 42 to 50 and the meter opens only where the sea was darker than that.
      // aim: the sea's brightness to reach, how much of the way, the most it opens, and how far the lift
      // eases off towards the highlights. It never stops down (but in a ride of the film, below). With the
      // lift eased off, what is already bright (sky, foam, lit sand; from a quarter of white) gains less,
      // none from 1.5: a soft shoulder instead of a linear lift, so a brighter sea does not push sky and
      // white water to white. In a ride of the film (down, end()) it also stops down, to down at most,
      // and then on everything alike, as a camera does.
      float opened=mix(1.,clamp(pow(aim.x/exp(texture2D(light,vec2(.5)).r),aim.y),down,aim.z),grade);
      c*=pow(opened,opened<1. ? 1. : 1.-aim.w*smoothstep(-1.4,.4,log(max(dot(c,vec3(.2126,.7152,.0722)),1e-4))));
      // A shoulder above .7 and a slight toe, close to a camera curve. The shoulder works on the
      // brightest channel and keeps the hue; what it compresses fades towards white, as in
      // Khronos PBR Neutral (2024), which like these colours leaves everything below it as it
      // is. A shoulder on each channel apart turned a pale blue sky cyan, hue 263 to 242, where
      // 105 clear-sky photos of these beaches show 266.
      float peak=max(c.r,max(c.g,c.b));
      if(peak>.70){
        float rolled=.70+.30*(1.-exp((.70-peak)/.45)), excess=peak-rolled;
        c=mix(c*(rolled/peak),vec3(rolled),1.-exp(-excess*sqrt(max(excess,0.))));
      }
      c=mix(c,c*c*(3.-2.*c),.22);
      // Colour and brightness after photos of these beaches, paler under cloud.
      // The coast map keeps its own.
      vec3 rich=max(mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,vivid),0.);
      // Exposed for the shadows, like a photograph of a beach.
      rich=mix(rich,1.-(1.-min(rich,1.))*(1.-min(rich,1.)),lift);
      rich=clamp(mix(rich,rich*rich*(3.-2.*rich),.12)*1.03,0.,1.);
      // A camera sets its black point under the darkest part of the picture: in photos of these
      // beaches L* 15 to 18 at the darkest half percent, where wetsuits and troughs here stood at 22
      // to 25. A toe on the brightness alone takes L* 25 to 18, 31 to 27 and 36 to 34, keeps the
      // hue, and leaves L* 50 and up as they are.
      // Facing a low sun a camera stops down for the glare round it, which the picture does not
      // hold: in photos towards a sun 10 to 20 degrees high the darkest half percent is L* 11, where
      // ours stood at 24. There the toe reaches further and goes deeper: 27 to 10, 38 to 26.
      float y=dot(rich,vec3(.2126,.7152,.0722));
      rich*=1.-(.55+.27*facing)*exp(-pow(max(y,0.)/(.25+.11*facing),2.83));
      // And its white point under the brightest: photos of these beaches put the brightest half
      // percent at L* 82 to 96 (median 90) and sunlit foam at L* 71 to 83, L95 82 to 92, where
      // ours stood at 97 and 93 to 95. Lit white water in photos stands at L* 68 to 81 (median 77),
      // where a knee at .80 left our heaps at 80 to 87: with the sea back at the photos' depth, their
      // edges stood out as cut (seam gate, outlines). So the knee lies at .62 (L* 65) and the curve
      // bends to .55 of its slope: L* 83 to 78, 87.5 to 82, the brightest 92 to 88, a pale sky of 76 to
      // 74 (photos from the sand 63 to 77). It keeps the hue, and crest spray stays above the heap.
      float top=max(rich.r,max(rich.g,rich.b));
      if(top>.62) rich*=(.62+.55*(top-.62)+.036*(1.-exp((.62-top)/.08)))/top;
      // Facing the sun, light scattered inside the lens lays a faint veil over the whole picture. It
      // lifts only what lies deepest: in a surf-guide photo against a sun 10 degrees high a backlit
      // surfer's wetsuit stands at L* 6.6 and his head at 9 to 17, where the toe above left ours at 1
      // and 7. Added as linear light: the sea gains half an L*, the sky less.
      if(flare>0.){
        // (step is the name of a uniform here, so the sRGB curve picks its piece with clamp.)
        vec3 l=mix(rich/12.92,pow((rich+.055)/1.055,vec3(2.4)),clamp((rich-.04045)*1e6,0.,1.))+flare;
        rich=mix(12.92*l,1.055*pow(l,vec3(1./2.4))-.055,clamp((l-.0031308)*1e6,0.,1.));
      }
      c=mix(c,rich,grade);
      // A shutter that stays open a little longer than one frame. Crisp foam
      // that jumps several pixels between frames otherwise reads as judder.
      // The last picture counts only where it lies within what surrounds this point now. Without it a
      // face, whose streaks run with the wave at 7 m/s, trailed behind itself on a phone at 60 frames a
      // second, a long exposure beside crisp foam that drifts at 1.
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
      // A triangular dither of up to one step either way, moving with every frame: no bands in
      // the pale sky and no pattern that stays. Its spread, .41 of a step, is the fine noise in
      // the skies of the surf-guide photos (.14 to .39 of 255 at their size).
      vec2 p=gl_FragCoord.xy+5.588238*seed;
      gl_FragColor=vec4(c+(hash(p)+hash(p.yx+vec2(47.,13.))-1.)/255.,1.);
    }`);
  // Temporal anti-aliasing while the camera rests, on computers. Each picture is taken a part of
  // a pixel aside (Halton 2, 3) and folded into the ones before, which are first drawn into the
  // spread of the new picture round each pixel (variance clipping, Salvi 2016), so that breaking
  // water and riders leave no trail. It steadies the glitter on the ripples and the thin edges
  // of foam, which at rest flicker from pixel to pixel: the plainest sign of a computer picture.
  // The same pass brings a scene drawn with fewer pixels to the size of the screen. Each pixel of the
  // screen weighs the nine pixels of the scene round it twice: narrowly, by what falls close to its own
  // middle, which adds up from picture to picture to the detail of the screen (Yang, Liu and Salvi 2020),
  // and broadly, as a smooth enlargement of this picture alone. Both change without a step from pixel to
  // pixel, or foam and riders come out in squares. Water drifts by less than a pixel between two pictures,
  // so it adds up too, but follows faster than what stands higher than any wave and its rider.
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
          // wn is 2.4 share^2 on average, less where no pixel of the scene fell close this time.
          h=mix(mean+h/cut,narrow/max(wn,1.e-5),min(1.,keep*mix(1.3,1.,still)*wn/(2.4*share*share)));
          h=mix(h,broad,.8*smoothstep(1.5,4.,cut)*(1.-still));
        }
      }
      gl_FragColor=vec4(h.x+h.y-h.z,h.x+h.z,h.x-h.y-h.z,1.);
    }`);
  const history=fine ? [0,1].map(()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})) : [];
  let rested=0;
  // The last picture and the one being made, swapped every frame.
  let films=[0,1].map(()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false})), exposed=false, age=0, hollowed=false;
  const size=new T.Vector2(), drawn=new T.Vector2(), ahead=new T.Vector3();
  return {
    // Each pass with the picture it draws into, for linking its program before the first picture.
    passes:[[bright,glare],[meter,meters[0]],[occlude,hollow[0]],[smoothen,hollow[1]],[develop,films[0]],...fine ? [[resolve,history[0]]] : []].map(([m,t])=>[new T.Mesh(quad.geometry,m),t]),
    // still: the camera has not moved, so the corners of the last pictures are where they were.
    // camera: the camera of this picture, moved aside by a part of a pixel while it rests.
    // share: how many of the rows and columns of the screen the scene is drawn with.
    // finer: how much of what is missing its textures make up for (renderer.finer).
    begin(still,camera,share=1,finer) {
      renderer.finer=finer ?? [1,1];
      renderer.getDrawingBufferSize(size);
      drawn.set(Math.max(1,Math.round(size.x*share)),Math.max(1,Math.round(size.y*share)));
      rested=fine && still && camera ? rested+1 : 0;
      resolve.uniforms.nudge.value.set(0,0);
      if (rested) {
        // Halton points in (-.5,.5) of a pixel, eight for each pixel of the screen before they repeat.
        const k=rested%Math.ceil(8/(share*share))+1, halton=b=>{ let f=1, r=0; for (let i=k;i>0;i=Math.floor(i/b)) { f/=b; r+=f*(i%b); } return r-.5; };
        const P=camera.projectionMatrix.elements;
        resolve.uniforms.nudge.value.set(halton(2),halton(3)).divide(drawn);
        P[8]+=2*resolve.uniforms.nudge.value.x;
        P[9]+=2*resolve.uniforms.nudge.value.y;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      if (frame.width!==drawn.x || frame.height!==drawn.y || films[0].width!==size.x || films[0].height!==size.y) {
        frame.setSize(drawn.x,drawn.y);
        glare.setSize(Math.max(1,size.x>>2),Math.max(1,size.y>>2));
        for (const f of films) f.setSize(size.x,size.y);
        for (const f of history) f.setSize(size.x,size.y);
        resolve.uniforms.texel.value.set(1/drawn.x,1/drawn.y);
        resolve.uniforms.share.value=drawn.y/size.y;
        rested=Math.min(rested,1);
        for (const f of hollow) f.setSize(Math.ceil(drawn.x/2),Math.ceil(drawn.y/2));
        occlude.uniforms.texel.value.set(1/drawn.x,1/drawn.y);
        smoothen.uniforms.step.value.set(1/hollow[0].width,1/hollow[0].height);
        exposed=false;
        bright.uniforms.texel.value.set(1/size.x,1/size.y);
      }
      age=fine || !still || !exposed || !hollowed || age>=2 ? 0 : age+1;
      renderer.keepsDepth=!age;
      renderer.setRenderTarget(frame);
    },
    // keep is the share of the last picture, 0 for a sharp single one.
    // view is the camera for the occlusion, or null without it.
    // tint and direct: the light of the hour (hourLight()) and the share of the sun that gets through.
    // calm: the height above which nothing moves.
    // adapt: the time the exposure takes to follow the light, in seconds; 0 meters each picture alone.
    // take: the film's camera (web/cinema.js), with its shot and ride, or null.
    end(grade,low,keep,cloud,view,tint,direct=0,calm=0,adapt=0,take=null) {
      renderer.finer=[1,1];
      develop.uniforms.grade.value=grade;
      // A camera balances the light it sees, sun and sky as they fall on something white, but only
      // in part: surf-guide photos keep white water nearly neutral from red to green at a low sun
      // (a* 0, b* +6 under 8 degrees), while a cliff in that light stays warm (b* +50). So half the
      // red cast goes and all the yellow stays. Without it white water at sunset came out pink.
      const balance=develop.uniforms.balance.value.set(1,1,1);
      if (tint) {
        const light=[0,1,2].map(i=>.45*tint[6].getComponent(i)+.6*direct*tint[5].getComponent(i));
        const white=.2126*light[0]+.7152*light[1]+.0722*light[2], gain=light.map((x,i)=>1+(white/x-1)*[.45,0,0][i]);
        balance.set(...gain.map(x=>1+(x/gain[1]-1)*grade));
      }
      // How squarely the camera faces a low sun in a clear sky (the toe in develop): full with the sun
      // in the frame, up to its corner (28 degrees from the middle on a phone, 36 on a computer),
      // none from 15 degrees beyond, with the sun 6 to 40 degrees high: under 6 the light round it
      // is weak and red, and there is no photo to say more. The photos it was set on have the sun in
      // the frame or at its edge. From 70 degrees off it stopped down for a sun 20 to 35 degrees
      // outside the picture: Zavial at 15:00 (49 degrees off) lost 3 to 6 L* on its sea and turned grey.
      // The glare in the lens (flare in develop) needs only a sun that is up, down to the last hour.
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
      // A colourist holds one grade across a ride: in the film its later shots keep the toe and colour
      // of its first one (facing). The glare in the lens (flare) stays with each camera. And each shot
      // is exposed for its water, the rider's, which the meter then reaches also where it is brighter
      // than aim (down), at once with every cut. Through one ride on 1 Jan 2027 (18:52 build) the
      // water went from L* 43.5 to 56.3 as the camera turned towards a sun 9 to 24 degrees high
      // (Zavial, chase to lead: facing 0 to about 1, vivid .82 to .53, C* of the picture 17.4 to 4.6),
      // and from 53 to 38 from a camera on the water to one above (Praia da Rocha); an exposure held
      // over the ride would have narrowed neither. Every other shot and picture meters as before.
      const ride=take?.ride ?? null, cut=!!take && take.shot!==shown;
      shown=take?.shot ?? null;
      if (!ride) graded=null;
      else if (graded?.ride!==ride) graded={ride,first:take.shot,facing};
      if (ride) { if (take.shot===graded.first) graded.facing=facing; else facing=graded.facing; }
      // A camera on the board (close: nose, eyes) meters board and rider as water: it does not stop down.
      develop.uniforms.down.value=ride && !take.close ? .6 : 1;
      develop.uniforms.facing.value=facing*grade;
      develop.uniforms.flare.value=.006*flare*grade;
      develop.uniforms.seed.value=(develop.uniforms.seed.value+1)%64;
      // Glare from a sun in front also greys the colours: photos towards it hold C* 3.7 over the
      // whole frame. All of it .85 times: at .97 the clear sky stood at C* 22 to 30 and at 30 to 34
      // along the top of a phone, where 147 surf-guide photos with the sun 10 to 35 degrees high hold
      // 12.7 (nine in ten under 20.6); the far sea at Amado and Tonel at 19 to 23 (photos from the sand
      // 8 to 19, one 36) and the whole picture at 16 to 19 (photos 14). (Lead, from Florian, 1 Jan 2027:
      // "REALISTIC, not oversaturated".) With the clear sky brought to the photos at its source
      // (hourLight(): C* 15 at the top), .85 left the whole picture at C* 7 to 10.5 and the water at
      // 8 to 10, Zavial under the lowest photo (9.4): .95.
      develop.uniforms.vivid.value=.95*(.97-.04*low-.10*cloud-.35*facing);
      develop.uniforms.lift.value=.05;
      const draw=(material,target)=>{ quad.material=material; renderer.setRenderTarget(target); renderer.render(quad,eye); };
      // The glare too comes from the steadied picture, else glints that come and go would pulse.
      bright.uniforms.frame.value=develop.uniforms.frame.value=frame.texture;
      if (rested || fine && frame.height<size.y) {
        // The first picture at rest starts the series alone, the next ones count in full.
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
      meter.uniforms.past.value=meters[0].texture;
      meter.uniforms.occlusion.value=view ? 1 : 0;
      if (view) {
        const m=view.matrixWorld.elements;
        meter.uniforms.unproject.value.copy(view.projectionMatrixInverse);
        meter.uniforms.upward.value.set(m[1],m[5],m[9],m[13]);
      }
      // In a ride each shot keeps the exposure of its first picture: a meter still easing within the shot stopped
      // down for the white water that filled Zavial's lead shot, L* 54 to 41 and its sky 63 to 47 in 2 s.
      meter.uniforms.keep.value=ride ? (cut ? 0 : 1) : metered && adapt && !cut ? Math.exp(-Math.min(.1,(now-metered)/1000)/adapt) : 0;
      metered=now;
      draw(meter,meters[1]);
      develop.uniforms.light.value=meters[1].texture;
      meters.reverse();
      develop.uniforms.occlusion.value=view ? .70 : 0;
      hollowed=!!view;
      if (view && !age) {
        for (const m of [occlude,smoothen]) m.uniforms.unproject.value.copy(view.projectionMatrixInverse);
        occlude.uniforms.project.value.copy(view.projectionMatrix);
        const sun=occlude.uniforms.sunView.value.set(0,0,0);
        if (tint) {
          const e=tint[8].y, flat=Math.sqrt(Math.max(0,1-e*e));
          sun.set(tint[7].x*flat,e,tint[7].z*flat).transformDirection(view.matrixWorldInverse).multiplyScalar(direct);
        }
        draw(occlude,hollow[0]);
        smoothen.uniforms.shut.value=hollow[0].texture;
        draw(smoothen,hollow[1]);
        develop.uniforms.shut.value=hollow[1].texture;
      }
      // Where no pass before it brought the scene to the size of the screen (phones), develop does.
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

// Two small tiles, baked once from a fixed seed so that a seek or a replay
// always shows the same surface.
// slopes: a patch of wind sea from periodic sinusoids travelling within a
// cone round +y. RG hold the slope and B its squared length, so the mips
// return the variance that a distant pixel can no longer resolve.
// foam: R is a lace of bubble walls, ranked so that thresholding it at c
// covers exactly the fraction c. G has fine bubbles, B soft billows, A the height of
// froth heaped up in round lumps of three sizes with sharp creases between them.
// rock: R is the relief of split blocks, G the joints between them, B stains.
const slopeRange=4;
function seaTiles(T,fine) {
  let seed=77;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  // Foam and ripples lie at grazing angles, a pixel 10 to 15 times longer than wide at 4 to 7
  // degrees: a phone filters them over 4 texels, rock 2.
  function tile(size,data,grazing) {
    const map=new T.DataTexture(data,size,size,T.RGBAFormat,data instanceof Uint16Array ? T.HalfFloatType : T.UnsignedByteType);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.magFilter=T.LinearFilter;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.generateMipmaps=true;
    map.anisotropy=fine ? 8 : grazing ? 4 : 2;
    map.needsUpdate=true;
    return map;
  }
  const byte=v=>Math.max(0,Math.min(255,Math.round(v)));
  // Wind ripples from a random sea with equal slope energy per octave, from two
  // waves across the tile to one in twelve texels. Moving the water toward the
  // crests sharpens them and widens the troughs (Tessendorf 2001). A plain sum
  // of waves has neither and looks like fur.
  const n=fine ? 512 : 256, wide=2*Math.PI/n;
  const bell=()=>Math.sqrt(-2*Math.log(1-random()))*Math.cos(2*Math.PI*random());
  // Heights, and a potential whose gradient carries the water sideways.
  const height=[new Float32Array(n*n),new Float32Array(n*n)], pull=[new Float32Array(n*n),new Float32Array(n*n)];
  let steep=0;
  for (let v=-(n>>1);v<n>>1;v++) for (let u=-(n>>1);u<n>>1;u++) {
    const q=Math.hypot(u,v);
    if (q<1.9 || q>n/12) continue;
    // Long waves run with the wind, short ones spread to all sides.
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
  // Inverse Fourier transform in place, rows and then columns. Keep the real part.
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
  // Any further and the crests would fold over.
  const reach=.28/Math.sqrt(steep)/wide/2;
  for (let y=0,j=0;y<n;y++) for (let x=0;x<n;x++,j++) {
    // Find the water that has moved to this texel.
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
  // Unit variance over both axes together.
  const gain=1/Math.sqrt(power), slopes=new Uint8Array(4*n*n);
  for (let j=0;j<n*n;j++) {
    const x=sx[j]*gain, y=sy[j]*gain;
    slopes.set([byte(128+127*x/slopeRange),byte(128+127*y/slopeRange),byte(255*(x*x+y*y)/slopeRange**2),255],4*j);
  }
  // The foam and rock below keep their own fixed seed.
  seed=222060429;
  const m=fine ? 512 : 256;
  function billow(cells) {
    const knots=Float32Array.from({length:cells*cells},random), out=new Float32Array(m*m);
    const at=(p,q)=>knots[q%cells*cells+p%cells];
    for (let y=0,j=0;y<m;y++) for (let x=0;x<m;x++,j++) {
      const a=x*cells/m, b=y*cells/m, i=Math.floor(a), k=Math.floor(b);
      let u=a-i, v=b-k;
      u*=u*(3-2*u); v*=v*(3-2*v);
      out[j]=(at(i,k)*(1-u)+at(i+1,k)*u)*(1-v)+(at(i,k+1)*(1-u)+at(i+1,k+1)*u)*v;
    }
    return out;
  }
  // Distance to the nearest seed and to the wall shared with the next one.
  function bubbles(cells,warp,reach) {
    const px=Float32Array.from({length:cells*cells},random), py=Float32Array.from({length:cells*cells},random);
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
    // Taken half a tile aside, or every lump would sit in a hole of the lace.
    const o=(j+m*(m>>1)+(m>>1))%(m*m), dome=(b,size)=>Math.sqrt(Math.max(0,1-(b.near[o]/size)**2));
    foam[4*j+3]=byte(255*(.50*dome(large,.95)+.31*dome(small,.95)+.19*dome(fizz,.95)));
  }
  // A histogram is enough to rank the lace to one part in 256.
  const bins=new Uint32Array(65536), bin=v=>Math.max(0,Math.min(65535,Math.floor((v+2)*13000)));
  for (const v of lace) bins[bin(v)]++;
  for (let i=1;i<bins.length;i++) bins[i]+=bins[i-1];
  for (let j=0;j<m*m;j++) foam[4*j]=byte(255*bins[bin(lace[j])]/(m*m));
  // The froth of the white-water heap (whitewater()), 14 m a tile, baked from the foam above so that
  // the heap reads one texel a phase where it read 22 (VFX critique, 31 Dec: 2 to 4 ms on a phone).
  // r: the billows the heap is lifted by; g: the small round lobes on them, 2 m and 4.7 m a tile; b and
  // a: the slope of both together along and down the tile, per metre, heapSteep at the ends of a byte.
  // Only whole multiples of the tile and quarter turns, so that it repeats. Each one is boxed as wide as
  // its step, or the lobes, taken every seventh texel, would alias.
  const wrap=m-1, look=(f,x,y)=>f[(y&wrap)*m+(x&wrap)];
  // A running sum along the rows, then down the columns.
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
  // Each block has its own height and tilt, so its faces break sharply.
  const slab=bubbles(7,warp,1.1), block=bubbles(19,warp,.9), chip=bubbles(53,warp,.8), rock=new Uint16Array(4*m*m);
  const facet=(b,j,cells)=>{
    const c=b.cell[j], turn=6.2832*b.px[c]*7, x=(j%m)*cells/m, y=Math.floor(j/m)*cells/m;
    // Offset from the block's own seed, across the edge of the tile if nearer.
    let dx=x-c%cells-b.px[c], dy=y-Math.floor(c/cells)-b.py[c];
    dx-=Math.round(dx/cells)*cells;
    dy-=Math.round(dy/cells)*cells;
    return b.py[c]*.75+.42*(dx*Math.cos(turn)+dy*Math.sin(turn));
  };
  // In half floats. The folds of a cliff are this times seven metres: in 256 steps each was two centimetres
  // high, and between two pixels either flat or a stair. Rock came out as a chequerboard of light and shade.
  const half=v=>T.DataUtils.toHalfFloat(Math.min(1,Math.max(0,v)));
  for (let j=0;j<m*m;j++) {
    const ridge=1-Math.abs(2*mid[j]-1), joint=Math.min(1,3.4*slab.wall[j])*Math.min(1,.45+3*block.wall[j])*Math.min(1,.7+2*chip.wall[j]);
    rock[4*j]=half(.08+.34*facet(slab,j,7)+.25*facet(block,j,19)+.12*facet(chip,j,53)+.16*ridge+.12*low[j]+.05*grit[j]);
    rock[4*j+1]=half(joint);
    rock[4*j+2]=half(.45*low[j]+.35*mid[j]+.2*high[j]);
    rock[4*j+3]=half(1);
  }
  // How steeply its first and third channel rise, across and up the tile.
  const rises=new Uint16Array(4*m*m), heights=[0,2].map(c=>Float32Array.from({length:m*m},(_,j)=>T.DataUtils.fromHalfFloat(rock[4*j+c])));
  for (let y=0;y<m;y++) for (let x=0;x<m;x++) heights.forEach((h,c)=>{
    const j=y*m+x;
    rises[4*j+2*c]=T.DataUtils.toHalfFloat(.5*m*(h[y*m+(x+1)%m]-h[y*m+(x+m-1)%m]));
    rises[4*j+2*c+1]=T.DataUtils.toHalfFloat(.5*m*(h[(y+1)%m*m+x]-h[(y+m-1)%m*m+x]));
  });
  return {slopes:tile(n,slopes,true),foam:tile(m,foam,true),rock:tile(m,rock,false),rockSlope:tile(m,rises,false),heap:tile(m,heap,true)};
}

// Baking the tiles above held the page for a noticeable part of a second before its first picture (in a
// slow container .3 to .5 s for a phone's, 1 s for a computer's). They depend on nothing but fine, so on a
// phone a worker bakes them from seaTiles' own source while the page builds the beach and links its programs:
// whatever seaTiles becomes goes along. Until they come the textures are 1 x 1 stand-ins, and the first
// picture waits for them (baked() in ready()). One message each way, nothing per frame. Without
// workers, or when the worker fails, they are baked here as before; and here too (hurry()) the moment
// they are all the first picture still waits for: a busy computer can starve a worker for seconds.
// A name as the page's scripts see it. They share one block, so only an eval here sees their constants.
function seaTilesOutside(__name) {
  return eval(`typeof ${__name}==='undefined' ? undefined : ${__name}`);
}
function bakeSeaTiles(T,fine) {
  const made={}, tiles=new Proxy(made,{get:(o,k)=>typeof k==='string' ? o[k]??=new T.DataTexture(new Uint8Array(4),1,1) : o[k]});
  let done=false, worker=null;
  const fill=baked=>{
    if (done) return;
    done=true;
    worker?.terminate();
    for (const [k,t] of Object.entries(baked)) {
      const into=tiles[k];
      Object.assign(into,t.fields);
      into.image={data:t.data,width:t.width,height:t.height};
      into.needsUpdate=true;
    }
  };
  // What a texture from seaTiles() carries besides its pixels: the fields it was given.
  const fields=t=>Object.fromEntries(Object.entries(t).filter(([k,v])=>!['image','needsUpdate','id','uuid','name','version'].includes(k) && ['number','string','boolean'].includes(typeof v)));
  const here=()=>{ if (!done) fill(Object.fromEntries(Object.entries(seaTiles(T,fine)).map(([k,t])=>[k,{data:t.image.data,width:t.image.width,height:t.image.height,fields:fields(t)}]))); };
  // A computer's tiles are baked here, as before: on the Mac the worker answered 1.9 to 4.6 s after the call
  // for tiles the main thread bakes in a quarter of a second, and its first picture came no sooner (boot7).
  if (fine) { here(); return {tiles,baked:()=>done,hurry:here}; }
  try {
    const source=String(seaTiles);
    // The names seaTiles takes from the page's own scripts (slopeRange, heapRepeat...) go along as they are:
    // plain values and functions written here. Anything else makes the worker fail, and the tiles are baked here.
    const outside=[...new Set(source.replace(/\/\/[^\n]*/g,'').match(/(?<![.\w$])[A-Za-z_$][\w$]*/g))].flatMap(name=>{
      let v;
      try { new Function(`let ${name};`); v=seaTilesOutside(name); } catch { return []; }
      if (typeof v==='number') return name in globalThis ? [] : [`const ${name}=${Object.is(v,-0) ? '-0' : String(v)};`];
      if (typeof v==='string' || typeof v==='boolean') return name in globalThis ? [] : [`const ${name}=${JSON.stringify(v)};`];
      if (typeof v==='function' && name!=='seaTiles' && !/\{\s*\[native code\]\s*\}$/.test(String(v))) return [name in globalThis ? String(v) : `const ${name}=${String(v)};`];
      return [];
    });
    // Only the constants it names: a stand-in for three.js with all of its several hundred was a slow object in the hot loops.
    const named=new Set([...source.matchAll(/\bT\.(\w+)/g)].map(m=>m[1]));
    const numbers=Object.fromEntries(Object.entries(T).filter(([k,v])=>typeof v==='number' && named.has(k)));
    const code=`${outside.join('\n')}
      ${source}
      // three.js's half floats (r160, MIT): the same tables, so the same bits.
      const half=(()=>{
        const b=new ArrayBuffer(4), f=new Float32Array(b), u=new Uint32Array(b), base=new Uint32Array(512), shift=new Uint32Array(512);
        for (let i=0;i<256;++i) {
          const e=i-127;
          if (e<-27) { base[i]=0; base[i|256]=32768; shift[i]=24; shift[i|256]=24; }
          else if (e<-14) { base[i]=1024>>(-e-14); base[i|256]=(1024>>(-e-14))|32768; shift[i]=-e-1; shift[i|256]=-e-1; }
          else if (e<=15) { base[i]=(e+15)<<10; base[i|256]=((e+15)<<10)|32768; shift[i]=13; shift[i|256]=13; }
          else if (e<128) { base[i]=31744; base[i|256]=64512; shift[i]=24; shift[i|256]=24; }
          else { base[i]=31744; base[i|256]=64512; shift[i]=13; shift[i|256]=13; }
        }
        const mantissa=new Uint32Array(2048), exponent=new Uint32Array(64), offset=new Uint32Array(64);
        for (let i=1;i<1024;++i) { let m=i<<13, e=0; while ((m&8388608)===0) { m<<=1; e-=8388608; } m&=~8388608; e+=947912704; mantissa[i]=m|e; }
        for (let i=1024;i<2048;++i) mantissa[i]=939524096+((i-1024)<<13);
        for (let i=1;i<31;++i) exponent[i]=i<<23;
        exponent[31]=1199570944; exponent[32]=2147483648;
        for (let i=33;i<63;++i) exponent[i]=2147483648+((i-32)<<23);
        exponent[63]=3347054592;
        for (let i=1;i<64;++i) if (i!==32) offset[i]=1024;
        return {
          toHalfFloat(v) { f[0]=Math.max(-65504,Math.min(65504,v)); const x=u[0], e=(x>>23)&511; return base[e]+((x&8388607)>>shift[e]); },
          fromHalfFloat(h) { const e=h>>10; u[0]=mantissa[offset[e]+(h&1023)]+exponent[e]; return f[0]; },
        };
      })();
      onmessage=({data:{fine,numbers}})=>{
        class DataTexture { constructor(data,width,height,format,type) { this.image={data,width,height}; if (format!==undefined) this.format=format; if (type!==undefined) this.type=type; } }
        try {
          const baked=seaTiles({...numbers,DataTexture,DataUtils:half},fine), out={};
          for (const [k,t] of Object.entries(baked)) out[k]={data:t.image.data,width:t.image.width,height:t.image.height,
            fields:Object.fromEntries(Object.entries(t).filter(([k,v])=>k!=='image' && k!=='needsUpdate' && ['number','string','boolean'].includes(typeof v)))};
          postMessage({out},Object.values(out).map(t=>t.data.buffer));
        } catch (e) { postMessage({error:String(e)}); }
      };`;
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    worker=new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage=({data})=>{ if (data.error) { console.warn('Sea tiles baked here, the worker failed:',data.error); here(); } else fill(data.out); };
    worker.onerror=e=>{ e.preventDefault?.(); console.warn('Sea tiles baked here, the worker failed:',e.message); here(); };
    worker.postMessage({fine,numbers});
  } catch (e) { here(); }
  return {tiles,baked:()=>done,hurry:here};
}

// Use one atmospheric falloff for local water, rock and regional relief.
// A shorter path through the near-surface layer when looking down.
// The light of the hour, the same for sky, water, land and people (hourLight() below):
// 0 brightness of the whole scene at dusk, 1 and 2 the horizon away from and towards the sun,
// 3 the sky a hand above the horizon, 4 the sky high up, 5 sunlight on land, water and people
// (sunBeam()), 6 light from the sky, 7 the way to the sun over the ground, and how low it stands
// for the light, 8 a closed cover, 0 to 1, the sine of the sun's height, and how bright the haze
// round the sun is (aureole() below), 9 how low the sun stands for the colours of the sky, which
// turn earlier, 10 the sun as the sky shows it: its disc, glow and aureole, 11 how land takes the
// light (daylight() below).
const atmosphere = `
uniform vec3 sceneTint[13];
// The light on land, coast, rocks, sand, houses, roads and people on them, in display colour. sky
// is the light of the sky on a surface in open shade, tone how the surface answers the sun (the
// constants that once multiplied it), lit the share of the sun that the surface gets (its cosine,
// shadow and directLight()), up the y of its normal. Sky and sun add as light, in squares, so the
// cosine works on the light and not on the display value. Added in squares the tones would turn twice
// as warm as they were added to the sky: a quarter of their colour in light keeps the hue of sunlit
// land as it was at noon, and the colour of the hour comes from the sun (sceneTint[5]).
// A face sees (1-up)/2 of ground, and the ground before it throws that share of its own light back,
// times its albedo (ground: dry sand .40, street .20, scrub .12): the sun at the sine of its height
// and the sky. Level ground keeps x of the sky's light, in the sun and in a cast shadow alike. A face
// turned from the sun (facing, its N.L, at or below 0) has nothing between it and its half of the sky
// and takes back z of the rest, a cast shadow on a face that is not level half as much: whatever
// throws it hides some sky too. Faces within 8 degrees of level stay as level ground.
// p, sceneTint[11] (landBalance()): x the share of the sky's light that open shade keeps, y the sun's
// gain, z the sun on level ground; sceneTint[9].y the sky's light on level ground, z what a face turned
// from the sun takes back of the sky. The land and all on it take sceneTint[12], the same with the
// sun held as at 25 degrees (hourLight()); white water keeps sceneTint[11].
vec3 daylit(vec3 p,vec3 sky,vec3 tone,float lit,float up,float ground,float facing){
  vec3 t=tone*tone, sun=sceneTint[5]*sceneTint[5]*mix(vec3(dot(t,vec3(.2126,.7152,.0722))),t,.24);
  float back=ground*(.5-.5*clamp(up,-1.,1.));
  float open=(1.-smoothstep(.94,.99,up))*sceneTint[9].z*max(1.-smoothstep(-.10,.05,facing),.5-.5*smoothstep(0.,.15,lit));
  return sqrt(max((p.x+(1.-p.x)*open)*sky*sky+(p.y*max(lit,0.)+back*p.z)*sun+back*sceneTint[9].y*sceneTint[6]*sceneTint[6],0.));
}
vec3 daylight(vec3 sky,vec3 tone,float lit,float up,float ground,float facing){ return daylit(sceneTint[12],sky,tone,lit,up,ground,facing); }
// How much a way looks towards the sun's side of the sky, 0 away from it, 1 under it.
float sunSide(vec3 way){
  float side=.5+.5*dot(way.xz,sceneTint[7].xz)*inversesqrt(max(dot(way.xz,way.xz),1e-12));
  return side*side*mix(1.,side*side,sceneTint[9].x);
}
vec3 horizonLight(vec3 way){ return mix(sceneTint[1],sceneTint[2],sunSide(way)); }
// The salt haze scatters sunlight forward: a bright aureole round the sun, in the sky and in
// the air in front of anything that lies towards the sun. Cornette-Shanks phase with g=.75 for
// maritime aerosol (Hillaire 2020). In a reference sky with optical depth .20 the excess over the
// sky opposite the sun follows it within 2% for angles under 40 degrees: .10 of a white surface
// times the phase at a sun 27 degrees high, .20 at 8. Linear light, added to squared display colours.
// Webcams of Arrifana and Praia da Rocha show the sky 17 to 28 L* brighter towards the sun than
// away from it, its chroma down to 2 to 5; through the develop pass this gives 18 to 25 and 4 to 5.
vec3 aureole(vec3 way){
  float e=sceneTint[8].y, across=sqrt(max(0.,1.-e*e)), c=dot(way,vec3(sceneTint[7].x*across,e,sceneTint[7].z*across))*inversesqrt(max(dot(way,way),1e-12));
  float q=max(1.5625-1.5*c,.0625);
  // Nearly white even round a low sun: the sky towards it is L* 80, C* 1 to 7 on the Arrifana
  // webcam at 15:57; its colour is in the horizon under it.
  vec3 sun=mix(vec3(dot(sceneTint[10],vec3(.2126,.7152,.0722))),sceneTint[10],.35);
  float glow=sceneTint[8].z*max(0.,(1.+c*c)/(q*sqrt(q))-1.);
  // A camera stops down for it, and film answers to ratios. Unbounded, a sun over 20 degrees made
  // everything within 40 degrees of it one white sheet, sky and sea.
  float held=mix(.60,.13,smoothstep(.22,.36,e));
  glow=held*log(1.+glow/held);
  return sun*vec3(1.,.94,.84)*glow;
}
// In the air before land and sea only a quarter of it: backlit, a cliff at 1 km stays a near-black
// silhouette, contrast .92, and the far sea a glare sheet of L* 62 (photos), where the whole
// aureole veiled them to L* 85 and 92.
// Forward scattering by the haze also whitens the sky in a wide ring round the sun, most at the
// horizon, where the path through it is longest. arrifana_1557 (code 0, sun 15 degrees high): 15
// to 30 degrees off the sun the sky is L* 79 to 82, C* 1 to 3 and warm up to 7 degrees, C* about 7
// at 9. Views 55 degrees and more off the sun (all of 11:00) keep their blue. At .68 and a quarter
// of the sun's colour Beliche at 16:30 stood at L* 84, C* 6 to 8 low down.
vec3 sunHaze(vec3 way,vec3 c){
  float e=sceneTint[8].y, r=inversesqrt(max(dot(way,way),1e-12)), h=max(0.,way.y*r);
  float across=sqrt(max(0.,1.-e*e)), near=smoothstep(.55,.95,dot(way,vec3(sceneTint[7].x*across,e,sceneTint[7].z*across))*r);
  vec3 sun=sceneTint[10]/max(dot(sceneTint[10],vec3(.2126,.7152,.0722)),.001);
  return mix(c,.64*mix(vec3(1.),sun,.12),near*exp(-26.*h*h)*smoothstep(-.02,.09,e)*(1.-sceneTint[8].x));
}
vec3 farLight(vec3 way){ vec3 c=sunHaze(way,horizonLight(way)); return sqrt(c*c+.25*aureole(way)); }
// Away from the sun the air before something near is darker than the horizon sky. The salt and
// aerosol in it scatter forward (the phase in aureole()): once, 155 degrees off the sun, they send
// .38 of what they send at 90. The horizon sky, at the end of a path a hundred times longer, also
// holds what the air itself and many scatterings add; those grow with the haze, so the veil takes
// the horizon's brightness as the path closes. At 11:00 the phone views look 156 to 161 degrees
// off the sun: Tonel's land at 0.7 to 1.3 km and Amado's cliff at 0.6 to 1 km took .21 to .24 of
// a veil as bright as the sky, contrast .36 and .47 where photos of sunlit cliffs at 1 km show
// .56 to .8. Grey, so the hue of what lies behind stays.
float veil(vec3 way,float haze){
  float e=sceneTint[8].y, across=sqrt(max(0.,1.-e*e)), c=dot(way,vec3(sceneTint[7].x*across,e,sceneTint[7].z*across))*inversesqrt(max(dot(way,way),1e-12));
  float once=min(1.,pow(1.5625/max(1.5625-1.5*c,.0625),1.5));
  return mix(1.,mix(once,1.,.4),(1.-haze)*(1.-sceneTint[8].x)*smoothstep(-.02,.09,e));
}
// Fade the air column out equally over the survey and distant sea
// as the camera climbs into the overhead map.
float regionalAir() { return 1.-smoothstep(1450.,6000.,cameraPosition.y); }
vec3 air(vec3 colour, vec3 point, float weight) {
  vec3 path = cameraPosition-point;
  float range = length(path);
  // Illustrative coastal air, not a visibility observation. Integrate
  // aerosol and molecular extinction through exponential layers.
  // ACE-2 Sagres measured optical depth .15 in one 1200 m aerosol layer. Photos
  // of these beaches show a little more, .20 in clear air and .34 under cloud,
  // plus molecular extinction at 550 nm. The third layer is the salt the
  // surf throws up: 14 m deep, it softens where the sea ends and the foot of
  // far headlands, and leaves their tops and all that is near alone. At half
  // this the cape 6 km from Tonel stood at contrast .40 to .54; photos .28 to .35.
  vec3 scale=vec3(1200.,8000.,14.);
  float eye=abs(cameraPosition.y), ground=max(0.,point.y);
  vec3 dz=max(vec3(.001),abs(eye-ground)/scale);
  vec3 density=exp(-min(eye,ground)/scale)*(1.-exp(-dz))/dz;
  float haze=1.-exp(-range*dot(density,vec3(mix(.20,.34,sceneTint[8].x)/1200.,.00001356,1./2800.)));
  // A mirrored shore is exposed once, when the water is shaded.
  vec3 tint=cameraPosition.y<0. ? vec3(1.) : sceneTint[0];
  return mix(colour,farLight(-path)*veil(-path,haze),weight*haze)*tint;
}`;

// The same sky illuminates both the horizon and the Fresnel reflection.
const light = `
uniform vec3 sunDir;
uniform float directSun, skySun;
uniform sampler2D grain;
uniform float clock;
float noiseAt(vec2 p){return texture2D(grain,p/256.).r;}
// The same noise filtered by the pixel's footprint dx, dy (texels) the way an anisotropic filter does: the mip of its
// narrow side, at most three to one, three taps along its long one. Seen along the crest a pixel spans metres of the
// sheet one way and centimetres the other: the plain mip blurred its clumps and tears down the stream as well, and
// the sheet's froth stood as a smooth grey shell there (007az).
float noiseAcross(vec2 p,vec2 dx,vec2 dy){
  vec2 major=dot(dx,dx)>dot(dy,dy) ? dx : dy;
  float big=length(major), small=abs(dx.x*dy.y-dx.y*dy.x)/max(big,1.e-6);
  float lod=log2(max(max(small,big/3.),1.e-3));
  vec2 q=p/256., d=major/768.;
  return (textureLod(grain,q-d,lod).r+textureLod(grain,q,lod).r+textureLod(grain,q+d,lod).r)/3.;
}
// Reflected rays scatter from pixel to pixel. Choosing a mip from their
// spread would leave 2 x 2 blocks on the water, so mirrored clouds use one.
vec3 cloudGrain(vec2 at,float pixel){
  vec3 direct=texture2D(grain,at).rgb;
  return pixel>0. ? direct : textureLod(grain,at,1.5).rgb;
}
uniform vec2 windVelocity;
uniform float cloudBias;
#ifdef VOLUME_SKY
uniform int cloudSteps;
#endif
vec3 sky(vec3 v,float pixel){
  float h=max(0.,v.y), sun=max(dot(v,sunDir),0.);
  // How low the sun is for the sky's colours, and for the light on the clouds (atmosphere above).
  float low=sceneTint[9].x, shine=sceneTint[7].y;
  // Horizon, the band above it, the deep sky: the same horizon that the haze takes.
  // With a low sun the rose and lavender of the band lie on the far side; towards the sun the
  // band is a pale grey of the same light (photos: hue 305 to 315 away, C* 1 to 7 towards).
  vec3 band=mix(sceneTint[3],vec3(dot(sceneTint[3],vec3(.2126,.7152,.0722)))*vec3(1.02,1.,.96),low*sunSide(v));
  vec3 c=mix(mix(horizonLight(v),band,1.-exp(-mix(8.5,13.,low)*h)),sceneTint[4],1.-exp(-mix(16.,24.,low)*h*h));
  // The same whitening and aureole as in the haze, so that a far headland melts into the sky
  // behind it.
  c=sunHaze(v,c);
  c=sqrt(c*c+aureole(v));
  vec2 drift=windVelocity*clock/1200.;
  vec2 ray=v.xz/max(.055,h);
  float haze=smoothstep(.05,.23,h);
  float transmission=1.;
  float overcast=smoothstep(.05,.25,cloudBias);
  // A closed cover: grey by day. A low sun shines in under its edge.
  // Bright low over the sea and darker overhead, where we see its shaded underside.
  // The rolls below only shape this grey, their mean leaves it as it is.
  float under=overcast*smoothstep(.03,.26,h)*(1.-low);
  // Its own soft light. A low sun reaches the far clouds only, not those overhead.
  float deck=.85*overcast*(1.-low*smoothstep(.10,.32,h));
  vec3 cover=mix(mix(horizonLight(v),vec3(.772,.785,.798),1.-exp(-7.*h)),mix(sceneTint[3],mix(sceneTint[3],sceneTint[4],.62),1.-exp(-6.*h)),.85*low);
  c=mix(c,cover,overcast*mix(1.,smoothstep(.0,.17,h),low));
#ifdef VOLUME_SKY
  if(h>.05 && cloudBias>-.5){
    // A low maritime cloud layer with 1200 m base and 180 m depth.
    // Trace from below. Height interpolates independent noise channels.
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
  // A closed cover is not a blank wall. Rolls and thin places show from below,
  // drawn together toward the horizon.
  if(overcast>0.){
    vec2 q=v.xz/(h+.13)-.6*drift;
    float roll=.52*cloudGrain((q*2.1+3.)/256.,pixel).r+.30*cloudGrain((q*vec2(5.7,7.9))/256.,pixel).r+.18*cloudGrain((q*19.)/256.,pixel).r;
    c*=mix(1.,.90+.19*smoothstep(.20,.80,roll),overcast*smoothstep(.0,.14,h));
  }
  // Retain a narrow twilight band toward the azimuth of the hidden sun.
  float wide=sun*sun; wide*=wide; wide*=wide;
  c+=sceneTint[10]*vec3(.24,.17,.10)*low*(1.-overcast)*wide*exp(-6.*h);
  float light=skySun*mix(1.,transmission,haze);
  // The aureole above holds the wide glow, this is its core of a few degrees.
  c+=light*sceneTint[10]*vec3(1.,.92,.80)*.34*pow(sun,1800.);
  if(pixel>0.) {
    // 1919 arcseconds across at 1 AU. The water shades its own direct glint.
    float radius=.004652;
    float disc=1.-smoothstep(radius-.5*pixel,radius+.5*pixel,length(v-sunDir));
    c+=disc*light*(1.-overcast)*vec3(1.,.89,.72);
  }
  return c;
}`;

const staticShadow = `
float shadowAt(highp sampler2DShadow depthMap, mat4 vp, vec3 p, float bias) {
  vec3 q=(vp*vec4(p,1.)).xyz*.5+.5;
  q.z-=bias;
  float edge=max(abs(q.x-.5),abs(q.y-.5));
  return edge>=.5 ? 0. : (1.-texture(depthMap,q))*(1.-smoothstep(.43,.5,edge));
}
// The land casts into two maps side by side in one picture: the whole beach, half a metre to a metre
// a texel, and the ground before the camera, a few centimetres. One texture, because the water
// already reads as many as a phone allows.
uniform highp sampler2DShadow groundDepth;
uniform mat4 groundVP[2];
// How dark, and how far inside the map (0 at its rim).
vec2 landMap(int part, vec3 p, vec3 n) {
  mat4 vp=groundVP[part];
  vec3 across=vec3(vp[0].x,vp[1].x,vp[2].x), up=vec3(vp[0].y,vp[1].y,vp[2].y), away=vec3(vp[0].z,vp[1].z,vp[2].z);
  float size=float(textureSize(groundDepth,0).y), flat2=dot(across,across), deep=dot(away,away), facing=dot(n,away);
  // A leaf seen against the sun: the same plane, from its lit side.
  if (facing>0.) { n=-n; facing=-facing; }
  // Step off the surface by most of a texel where the sun grazes it, or it shades itself.
  float cosine=clamp(-facing*inversesqrt(deep),0.,1.);
  vec3 q=(vp*vec4(p+n*(1.45*inversesqrt(flat2)/size*sqrt(1.-cosine*cosine)+.02),1.)).xyz*.5+.5;
  float inside=1.-smoothstep(.43,.49,max(abs(q.x-.5),abs(q.y-.5)));
  if (inside<=0.) return vec2(0.);
  // Four bilinear comparisons weigh 3 x 3 texels as a tent, so an edge is no staircase. Each is made
  // on the plane of the surface: at a low sun it lies metres nearer or further one texel on.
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
float landShadow(vec3 p, vec3 n) {
  vec2 near=landMap(1,p,n);
  if (near.y>=1.) return near.x;
  vec2 all=landMap(0,p,n);
  return mix(all.x*all.y,near.x,near.y);
}
`;
// Shadows of the waves themselves, from a coarse copy of the breaking zone.
const swellLight=`
uniform highp sampler2DShadow swellDepth;
uniform mat4 swellVP;
uniform float swellCast;
float swellShade(vec3 p){
  if(swellCast<=0.) return 0.;
  // A ragged crest and its spray leave no sharp edge.
  float dark=0.;
  for(int i=0;i<4;i++){
    vec2 at=vec2(float(i)-1.5,mod(float(i)*2.,4.)-1.5+step(2.,float(i)));
    dark+=shadowAt(swellDepth,swellVP,p+.42*vec3(at.x,0.,at.y),.06/2600.);
  }
  // One of the four can dip under a sloping surface. That is no shadow.
  return swellCast*smoothstep(.25,1.,.25*dark);
}
`;
const landLight = staticShadow + `
float visibilityAt(vec3 point,vec3 plane) {
  // The plane of the triangle, never the procedural rock bumps.
  return 1.-landShadow(point,plane);
}`;
// Shared veneer on either side of the surveyed waterline.
const swashLayer=`
uniform vec3 incidence;
// Swash scale only, using the height proxy from research/lab/terrain/backwash.py.
float swashReach(float grade){
  float scale=sqrt((face/1.5)*1.56*(.563*grade*grade+.004))*6.2831853/omega;
  return min(17.,.35*scale/grade);
}
// The wash at the edge of the water, on the sand and over the shallows alike.
// height is that of the ground above the still water, grade its slope. Taken
// from the ground at every point it follows each bar and channel of a flat
// beach, where a single waterline per transect would jump or end.
// Seconds since the last bore reached the water's edge here, on the clock of the wash below.
float swashAge(vec2 p){
  float phase=omega*(clock-2.)+k*p.x*incidence.x;
  return fract(phase/6.2831853+.35*(texture2D(grain,vec2(p.x*.00018,.37)).g-.5))*6.2831853/omega;
}
struct Wash { float weight, film, amount, thick, damp; vec2 flow; };
Wash washAt(vec2 p,float strength,float height,float grade) {
  Wash w=Wash(0.,0.,0.,0.,0.,p);
  float weight=strength*(1.-smoothstep(.15,.26,grade))*smoothstep(.08,.47,face)
    *(1.-smoothstep(640.,740.,max(abs(p.x),abs(p.y))));
  float slope0=clamp(grade,.022,.12);
  // Small undulations round off the corners of the 20 m survey.
  float along=height/slope0+5.*(texture2D(grain,p*.00033).b-.5)+2.6*(texture2D(grain,p*.0011).g-.5);
  if (weight<.01 || along>21. || along<-16.) return w;
  w.weight=weight*smoothstep(-16.,-10.,along);
  vec3 detail=texture2D(grain,p*.0042).rgb-.5;
  vec3 bands=texture2D(grain,p*.00038).rgb-.5;
  // The timing shifts along the shore only. If it changed up the beach, water
  // would appear on level sand ahead of the sheet.
  float phase=omega*(clock-2.)+k*p.x*incidence.x;
  float cycle=fract(phase/6.2831853+.35*(texture2D(grain,vec2(p.x*.00018,.37)).g-.5));
  float t=min(cycle/.36,(1.-cycle)/.64);
  float reach=swashReach(slope0)*(.78+.34*bands.b);
  float excursion=reach*t*(2.-t);
  // Advect the bubbles with the film. Both limbs meet at zero excursion.
  w.flow=vec2(p.x,p.y-.84*excursion);
  // The edge runs up in lobes, with fingers of a hand's width on them.
  float front=excursion+.64*detail.r+1.32*bands.r+.40*(texture2D(foamTile,p*vec2(.19,.11)).b-.5)+.16*(texture2D(foamTile,p*.83).b-.5);
  float depth=front-along, inside=max(0.,depth);
  float rush=1.-smoothstep(.28,.44,cycle), recede=smoothstep(.28,.55,cycle)*(1.-smoothstep(.94,1.,cycle));
  w.film=smoothstep(-.04,.07,depth);
  w.thick=max(0.,-height)+slope0*min(6.,inside)*.35;
  // Wetted by this run or the one before it.
  w.damp=1.-smoothstep(-.6,1.1,along-reach-1.32*bands.r-.64*detail.r);
  // A roll of bubbles at the edge, patches carried behind it, lines further out.
  float patches=.25+1.5*smoothstep(.34,.70,texture2D(grain,w.flow*vec2(.0019,.0034)).g);
  float lip=(.74+.30*rush)*exp(-inside/(.16+.42*rush));
  w.amount=clamp(max(lip,patches*(.40*exp(-inside/2.6)+.26*exp(-inside/9.))),0.,.97)*w.film;
  // The retreating water leaves a thin trace on the sand.
  w.amount=max(w.amount,.24*recede*patches*exp(min(0.,depth)/1.1)*(1.-w.film));
  return w;
}`;

// Bubble cover from the ranked lace. The sum of two independent uniform
// fields has a trapezoidal density. Undo it so the drawn fraction stays c.
const foamShader=frothDay+`
uniform sampler2D foamTile;
// What froth sends back of the sky. Also under cloud the sky is brightest overhead and on the
// side of the sun, so lumps keep a light and a dark side. open: 0 deep in a crease. In photos of
// these beaches foam is close to neutral (a* -1.5 to +2.9, C* under 5.5); greener, it stood at
// a* -4 and C* 6, and the creases read cyan.
vec3 frothFill(vec3 n,vec3 sun,float open){
  float up=dot(n,normalize(sun+vec3(0.,1.1,0.)));
  return mix(vec3(.36,.375,.405),vec3(.685,.69,.705),smoothstep(-.25,1.,up))*mix(vec3(.51,.53,.58),vec3(1.),open);
}
// One tile, laid down at another place about once per repeat and blended in
// between. Seen from above, even three repeats in a row show as a grid. at is the
// place in the tile. Each layer changes over along lines of its own.
float patchOf(vec2 at,float layer){return 7.*noiseAt(at*.61+31.*layer+17.);}
vec4 laid(vec2 at,vec2 dx,vec2 dy,float k,float layer){
  float i=floor(k), t=smoothstep(.2,.8,k-i);
  i+=11.*layer;
  vec2 first=fract(vec2(i*.6180,i*.7549)), second=fract(vec2((i+1.)*.6180,(i+1.)*.7549));
  // Every other place shows the tile mirrored across its diagonal.
  bool odd=mod(i,2.)>.5;
  vec4 a=vec4(0.), b=vec4(0.);
  if(t<1.) a=odd ? textureGrad(foamTile,at.yx+first,dx.yx,dy.yx) : textureGrad(foamTile,at+first,dx,dy);
  if(t>0.) b=odd ? textureGrad(foamTile,at+second,dx,dy) : textureGrad(foamTile,at.yx+second,dx.yx,dy.yx);
  return mix(a,b,t);
}
vec4 scattered(vec2 at,vec2 dx,vec2 dy,float layer){return laid(at,dx,dy,patchOf(at,layer),layer);}
// px and py are what p changes by from pixel to pixel. Taken outside, foam can be left out where
// there is none.
vec4 foamAt(vec2 p,vec2 px,vec2 py,float c,float pixel){
  const mat2 turn=mat2(.82,.57,-.57,.82);
  vec4 a=scattered(p*.137,px*.137,py*.137,0.), b=scattered(turn*p*.413,turn*px*.413,turn*py*.413,1.);
  float z=.80*a.r+.20*b.r;
  z=z<.20 ? z*z/.32 : z>.80 ? 1.-(1.-z)*(1.-z)/.32 : (z-.10)/.80;
  // Crumble the edges with a finer field. It has no mean, so the cover stays.
  const mat2 other=mat2(.47,-.88,.88,.47);
  float crumb=textureGrad(foamTile,other*p*1.31+.71,other*px*1.31,other*py*1.31).r-.5;
  z+=.30*crumb*min(1.,5.*c*(1.-c))*(1.-smoothstep(.03,.22,pixel));
  // Once a pixel spans several bubbles draw their mean cover instead.
  float width=.085+.175*smoothstep(.004,.25,pixel);
  float lace=smoothstep(-width,width,c*(1.+2.*width)-width-(1.-z));
  return vec4(mix(lace,c,smoothstep(.18,.9,pixel)),max(0.,c-1.+z),
              mix(a.g,b.g,.55),.6*a.b+.4*b.b);
}
// Froth on the sea has no single size of cell. Sheets metres wide tear open into holes, their
// rims into lace, the lace into bubbles. p in metres, seen how much of each size a pixel can hold.
// over: how far the froth reaches past its own edge, below 0 in the holes. thick: 0 at the
// edge, 1 where it hides the water. height in metres, lump: 0 in the creases, 1 on top.
// sheets: over for the sheets metres wide alone, without the holes and lace of the finer sizes.
// sheet=patchOf(p*.061,0.), the same for all points round one pixel.
struct Froth{float over,thick,height,lump,grain,sheets;};
Froth frothAt(vec2 p,float sheet,vec2 px,vec2 py,float c,float fresh,vec3 seen,float edge){
  const mat2 turn=mat2(.82,.57,-.57,.82), other=mat2(.47,-.88,.88,.47);
  vec4 a=laid(p*.061,px*.061,py*.061,sheet,0.), b=textureGrad(foamTile,turn*p*.227+.37,turn*px*.227,turn*py*.227),
       d=textureGrad(foamTile,other*p*.93+.71,other*px*.93,other*py*.93);
  // Three independent ranks. The sum is close to the parabola whose integral is smoothstep,
  // which makes it a rank again, so that the share c of the water is covered.
  vec3 share=seen*vec3(.56,.31,.13);
  float z=smoothstep(.085,.915,.5+.653*dot(vec3(a.r,b.r,d.r)-.5,share)/max(.06,length(share)));
  Froth f;
  f.over=c*(1.+2.*edge)-edge-1.+z;
  f.thick=1.-exp(-7.*max(0.,f.over));
  f.lump=(.50*a.a+.33*b.a+.17*d.a);
  f.height=f.thick*(.04+(.06+.34*fresh)*a.a+(.06+.12*fresh)*b.a+.030*d.a);
  f.grain=mix(a.g,d.g,.7);
  f.sheets=c*(1.+2.*edge)-edge-1.+smoothstep(.085,.915,.5+.653*(a.r-.5));
  return f;
}`;

const water = atmosphere + light + staticShadow + swellLight + foamShader + `
uniform sampler2D slopeTile, foamField, foamMemory;
uniform sampler2DArray seaSlope;
varying float rough;
uniform vec4 foamFrame;
const vec4 seaPatch=vec4(187.,43.,9.7,2.3);          // PATCHES in gpu/sea.js
uniform float fray;
vec3 windLayer(vec2 p,vec2 dx,vec2 dy,float energy);
vec3 slopeFrom(vec3 s,float energy);
vec2 corner(vec2 cell){
  // Integers stay small near a beach. Hash without a sine, which phones round.
  vec3 q=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.xx+q.yz)*q.zy);
}
// The same layer without its repeat. Every corner of a triangle grid, about
// as wide as the tile, starts at its own random place in it. A point blends
// the three corners round it, so no two patches match and no grid can form.
vec3 turnedPatch(vec2 p,vec2 cell,vec2 dx,vec2 dy,float energy){
  // Up to 20 degrees either way, or the crests of all patches line up.
  vec2 h=corner(cell);
  float turn=.7*(fract(h.x*7.31+h.y*3.17)-.5), c=cos(turn), s=sin(turn);
  mat2 way=mat2(c,s,-s,c);
  vec3 a=slopeFrom(textureGrad(slopeTile,way*p+h,way*dx,way*dy).rgb,energy);
  return vec3(a.xy*way,a.z);
}
vec3 openWater(vec2 p,vec2 dx,vec2 dy,float energy){
  vec2 s=mat2(1.,0.,-.57735027,1.15470054)*p*1.3, cell=floor(s), f=s-cell;
  float upper=step(1.,f.x+f.y);
  vec2 c0=cell+upper, c1=cell+vec2(1.,0.), c2=cell+vec2(0.,1.);
  vec3 w=upper>.5 ? vec3(f.x+f.y-1.,1.-f.y,1.-f.x) : vec3(1.-f.x-f.y,f.x,f.y);
  // Sharper than linear, so that most of the sea shows one patch only.
  w*=w*w;
  w/=w.x+w.y+w.z;
  vec3 a=turnedPatch(p,c0,dx,dy,energy), b=turnedPatch(p,c1,dx,dy,energy), c=turnedPatch(p,c2,dx,dy,energy);
  // Mixing independent fields loses variance. Restore it.
  return vec3((a.xy*w.x+b.xy*w.y+c.xy*w.z)*inversesqrt(dot(w,w)),dot(vec3(a.z,b.z,c.z),w));
}
// Mean slope of one layer and the variance lost to its mips.
vec3 windLayer(vec2 p,vec2 dx,vec2 dy,float energy){
  return slopeFrom(textureGrad(slopeTile,p,dx,dy).rgb,energy);
}
vec3 slopeFrom(vec3 s,float energy){
  vec2 m=(s.rg*255.-128.)*(${slopeRange.toFixed(1)}/127.);
  return vec3(m*sqrt(energy),energy*max(0.,s.b*${(slopeRange**2).toFixed(1)}-dot(m,m)));
}
#ifdef JET
varying vec4 jetWater;     // along the crest and from the tip along the stream in metres, thickness, how whole
varying float jetU;        // 0 at the crest, 1 at the tip
varying float jetHere;     // metres along the crest to where the sheet ends (gpu/lip.js), two at most
varying vec2 jetAbove;     // height over the face it lands on, in heights of its wave (9 near the crest), and seconds
                           // since it turned white or landed, below 0 before (gpu/lip.js)
#endif
uniform float face, wind, alongshore, k, omega, pixelHeight;
${swashLayer}
uniform mat4 projectionMatrix;
#ifndef JET
varying vec3 rest, swellNormal;
varying vec4 tube, lipCurve;
#else
varying vec3 jetNormal;
const vec4 tube=vec4(0.);
#endif
#ifndef JET
// The lip across the crest, in units of how far its tip has got: y = rise z - bend z^2 from the crest (surface).
// Where a ray from q along d meets it, 0 at the crest and 1 at the tip, -1000 where it does not. Under the lip
// c < 0, and one root is positive.
float lipMet(vec2 q,vec2 d,float rise,float bend){
  float a=bend*d.x*d.x, b=d.y-rise*d.x+2.*bend*q.x*d.x, c=q.y-rise*q.x+bend*q.x*q.x;
  if(c>=0.) return -1.e3;
  float t=a>1.e-5 ? (-b+sqrt(max(0.,b*b-4.*a*c)))/(2.*a) : b>0. ? -c/b : -1.e3;
  return t>0. ? q.x+t*d.x : -1.e3;
}
#endif
varying vec3 world;
varying vec4 crest;
varying float sourceFoam,impactFoam,frontAge,section;
varying vec3 spilled;
uniform vec3 reef;
uniform sampler2D rockBed, bathymetry, shoreView, riderView;
uniform highp sampler2DShadow riderDepth;
uniform mat4 riderVP;
uniform highp sampler2D shoreDepth;
uniform vec2 shoreRange;
uniform mat4 shoreMatrix;
uniform float shoreWeight, riderWeight;
#ifndef JET
uniform vec4 sandK;
uniform sampler2D sunkView;
uniform float sunkWeight;
// What lies at most a few metres under the surface at this place of the picture: in rgb the share of its light that
// comes through, in a the share of what is there but not under water. Each of the four texels is judged by itself,
// or the distances at an outline mix into a place where nothing is. Only up to the crest the ray heads for: what lies
// past it is behind the wave, not under this water.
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
    // The water's own loss, as for the sand: down from the sky and back to the eye.
    vec3 through=weight*exp(-vec3(.55,.44,.40)*.5*way*(1.+lower));
    // Seen through the middle of a face, the boards and legs of the riders waiting behind the wave stood in it as pale
    // ghosts (cinema critic, 1 Jan 2027, desk-01; Mac 007cl at Arrifana). A wave is opaque: only its thin top lets light through.
    through*=1.-smoothstep(.8,1.2,way/max(.01,toCrest));
    sum.rgb+=through;
    light+=through*found.rgb*found.rgb;
  }
  return sum;
}
#endif
uniform vec4 wakes[2];
#ifdef BOARD_CONTACT
uniform sampler2D waiting;
uniform bool hasWaiting;
#endif
#ifndef JET
// Small-slope sunlight concentration from a shallow field of short
// gravity waves. The four directions and amplitudes are illustrative.
float focusing(vec2 src,vec3 sun,float height){
  const float eta=.75;
  const vec4 kx=vec4(9.4,-6.8,19.3,-19.7);
  const vec4 kz=vec4(5.1,13.6,-7.8,-18.7);
  vec4 phase=kx*src.x+kz*src.y-clock*sqrt(9.81*sqrt(kx*kx+kz*kz));
  // Long-wave modulation breaks the alignment of successive wavelets.
  vec4 offset=textureLod(grain,src*.006+clock*vec2(.0003,.001),0.);
  vec4 bands=cos(phase+offset*6.8)*vec4(.0029,.0014,.0008,.00046);
  float crossTerm=dot(bands,kx*kz);
  mat2 slopes=mat2(dot(bands,kx*kx),crossTerm,crossTerm,dot(bands,kz*kz));
  // Differentiate the refracted horizontal displacement at a level
  // normal. Stronger Jacobian compression concentrates incident flux.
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
// The share of the sky behind the next crest, for water this far below and in front of it.
float wallHides(float below,float away){
  away+=.5;
  return .45*below*below/(below*below+away*away)*smoothstep(.15,.8,below);
}
// Smith's Lambda for Gaussian slopes of variance s2 on each axis, seen at cos theta
// (Walter et al. 2007, eq. 27, as Bruneton et al. 2010 use it).
float smithLambda(float cosine,float s2){
  float a=cosine*inversesqrt(max(1.e-6,2.*s2*(1.-cosine*cosine)));
  return a<1.6 ? (1.-1.259*a+.396*a*a)/(3.535*a+2.181*a*a) : 0.;
}
// ---- The ONE water (Florian, 1 Jan 2027: "as if it were all the same water"; one-body.md). Every part of a wave that
// is water, the sea, its face, the lip sheet, the curtain and the landed sheet, is lit by these and by no law of its
// own: one mirror, one colour through thickness, one way light scatters in it, one sky, one glitter of the sun. A part
// only says what it has: its normal, how thick it is to the eye and to the sun, how rough below a pixel.
// What a metre of the surf zone's water takes from light, red, green, blue: clear coastal water (pure water alone
// .35, .06, .01; the rest is algae and what is dissolved in it).
const vec3 waterAbsorb=vec3(.45,.09,.12);
// What fine sand and bubbles in it scatter out of a beam, per metre and grey. Torn water holds more air: the lip's
// sheet where it turns white some 8.
const float waterScatter=.5;
// Light left after a straight path of so many metres through it. Light that was scattered on its way zigzags: its path is
// some 1/.6 of the straight one, .6 the mean cosine of one scattering (waterPhase).
vec3 waterPassed(float metres,float scatter){ return exp(-(waterAbsorb+scatter)*max(metres,0.)); }
#ifndef JET
// The colour that froth and the bubbles under it take from the water, as a tint of unit light (linear): what a
// path of so many metres of it leaves (Kokhanovsky's R = R0 exp(-sqrt(a h)), Dierssen 2019; h about a centimetre
// in dry fresh foam, tenths of a metre in wet old lace and in bubbles some way down). White at 0, turquoise by 1 m.
vec3 bubbleTint(float metres){ vec3 t=exp(-sqrt(waterAbsorb*max(metres,0.))); return t/dot(t,vec3(.2126,.7152,.0722)); }
#endif
// The share of what it scatters that goes on at a cosine to its old way, per steradian: Henyey-Greenstein, g .6.
float waterPhase(float cosine){ return .0509/pow(max(.16,1.36-1.2*cosine),1.5); }
// Its mirror at a cosine to the eye: Schlick, lowered and flattened by slopes of rms sigma that a pixel cannot
// resolve (the mean over the visible facets; Bruneton et al. 2010, eq. 26). Level and smooth at sigma 0.
float waterFresnel(float cosine,float sigma){
  return .021+.979*pow(1.-clamp(cosine,0.,1.),5.*exp(-2.69*sigma))/(1.+22.7*sigma*sqrt(sigma));
}
// The sky it mirrors along a way: the horizon's light low down, the sky's colour higher up, the zenith's overhead.
vec3 waterSky(vec3 way){
  float up=max(0.,way.y);
  return mix(mix(horizonLight(way),sceneTint[3],1.-exp(-8.5*up)),sceneTint[4],1.-exp(-16.*up*up));
}
// The light deep water sends back up under a fill of 1, warmer where the sun is out: the level sea's own shade.
vec3 waterDeep(float sun){ return vec3(.144,.216,.255)*mix(vec3(1.14,.95,.99),vec3(1.21,1.14,1.16),sun)*mix(1.,.76,sceneTint[7].y); }
// Level water seen at a cosine to its normal, mirroring the sky along skyward with the haze round the sun: linear.
// Smooth (sigma 0) in the surf zone, where the water between the faces lies smooth and aslant; past it a wind sea,
// with the roughness of its slopes (waterCalm).
vec3 waterLevel(vec3 skyward,float cosine,float sun,vec3 fill,float sigma){
  vec3 deep=waterDeep(sun)*fill, sky=waterSky(skyward);
  return mix(deep*deep,sky*sky+.5*aureole(skyward),waterFresnel(cosine,sigma));
}
// How much of the surf zone's smooth water lies here, 1 to 0. Past the last breaking wave it is a wind sea, rough at a
// grazing view, and mirrors what the mean over its slopes does: seaward of the break line (none breaks beyond 65 m
// out, where the shelf begins), and in any direction where the water is too deep for the day's waves to break (across
// the beach alone missed the views along the coast). Both in the logarithm of distance and depth, 65 to 1500 m and 1.5
// to 4 times the depth where the face breaks: seen from the beach the far sea lies in a few rows under the horizon,
// and a ramp even in metres, 65 to 200 m, shrank into them and drew a dark band there (007be-far2). The two multiply:
// no crease where one takes over, and the survey's rim (18 m) lies past the end of the depth ramp for faces up to
// 3.5 m. With the surf zone's smooth water everywhere the far sea stood at .41 to .53 of the horizon sky's light at
// Amado, Arrifana, Tonel and Zavial, where photos of these beaches in sun show .12 to .37 (007be-far1).
float waterCalm(float seaward,float depth){
  float breaking=1.5*max(.65,face/.78);
  return (1.-smoothstep(0.,1.,log(max(seaward,65.)/65.)/log(1500./65.)))
    *(1.-smoothstep(0.,1.,log(max(depth,breaking)/breaking)/log(4./1.5)));
}
// What the eye gets of it: the light from inside and the light it mirrors, added in linear by the mirror's share.
vec3 waterSeen(vec3 inside,vec3 mirrored,float fresnel){ return sqrt(mix(inside*inside,mirrored*mirrored,fresnel)); }
// The sun's glitter: the facets, of slope variance s2, that mirror the sun to the eye, as a microfacet BRDF with
// Smith masking and shadowing (Bruneton, Neyret and Holzschuch 2010, eq. 14 to 17), as a share of what white sand
// in full sun sends back.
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
// That glitter on colour c, in the sun's colour, easing into white as a camera does.
vec3 waterGlint(vec3 c,float glitter){
  vec3 glint=vec3(1.,.95,.86)*sceneTint[5];
  return sqrt(c*c+1.2*(1.-exp(-glitter/1.2))*glint*glint);
}
void main(){
  vec3 v = normalize(cameraPosition-world);
  float r = length(cameraPosition-world);
  vec2 p = world.xz;
  float lipHood=tube.x;
  // Undo the beach rotation and tide-dependent origin shift. Sample the
  // survey south to north, on the same grid as the local ground mesh.
  vec2 local = p+vec2(lateral,bedFrame.z);
  vec2 uv = .5 + mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*local*bedFrame.w;
  float edge = max(abs(uv.x-.5),abs(uv.y-.5));
  float bed = texture2D(bathymetry,uv).r*25.5-18.;
  float depth = mix(tide-bed,18.,smoothstep(.45,.49,edge));
  float column = max(0.,depth+world.y);
  // Local wind points downwind. The 256 texel grain field stretches
  // across it. Advect at the gravity-wave speed for a 2.7 m ripple.
  float breeze=length(windVelocity);
  vec2 along=breeze>.1 ? windVelocity/breeze : vec2(0.,1.);
  vec2 downwind=mat2(along.y,along.x,-along.x,along.y)*p;
  // Wander off the grid of the tile, or its repeat shows toward the horizon.
  downwind+=vec2(3.7*sin(.021*p.y+1.3*sin(.013*p.x))+1.6*sin(.047*p.y-.031*p.x),
                 3.3*sin(.019*p.x+1.1*sin(.017*p.y+2.))+1.5*sin(.053*p.x+.029*p.y));
  float unresolved=smoothstep(60.,420.,r);
  // Beyond the break, look down through the crests. Reduce the
  // height tint and resolve the sun-facing slopes of the wind sea.
  float offshore=0.;
#ifndef JET
  offshore=directSun*smoothstep(65.,130.,-rest.y)*smoothstep(.19,.57,v.y);
#endif
  // What one pixel covers on the water, from the camera and the smooth normal.
  // Screen derivatives jump from triangle to triangle where the mesh is as
  // fine as the picture, and leave a mosaic of 2 x 2 blocks.
#ifdef JET
  vec3 pixelX=dFdx(world), pixelY=dFdy(world);
#else
  vec3 plane=dot(v,swellNormal)<0. ? -swellNormal : swellNormal;
  vec3 level=dot(v.xz,v.xz)>1.e-6 ? normalize(vec3(v.z,0.,-v.x)) : vec3(1.,0.,0.), steep=cross(v,level);
  float pixelAngle=2.*r/(pixelHeight*projectionMatrix[1][1]), slant=max(.045,dot(v,plane));
  vec3 pixelX=pixelAngle*(level-v*(dot(level,plane)/slant)), pixelY=pixelAngle*(steep-v*(dot(steep,plane)/slant));
#endif
  mat2 toWind=mat2(along.y,along.x,-along.x,along.y);
  vec2 wx=toWind*pixelX.xz, wy=toWind*pixelY.xz;
  // The wind sea of gpu/sea.js: the slopes of four patches, 187 to 2.3 m across. They are
  // fixed to the water, so they ride up and down with the swell. What a distant pixel can no
  // longer resolve comes back as roughness.
#ifdef JET
  // The sheet carries the sea's chop on with it, in its own metres along the crest and down the throw, drawn out half
  // as long again the way it was thrown (lead, 31 Dec 2026: the face's ripples carried over). By the world's x and z
  // it hung down the curtain as one streak per ripple.
  vec2 lies=jetWater.xy*vec2(1.,.65), liesX=dFdx(jetWater.xy)*vec2(1.,.65), liesY=dFdy(jetWater.xy)*vec2(1.,.65);
#else
  // On a steep face metres of height lie over centimetres of rest.z, which drew every ripple out
  // down the wall in streaks like a combed curtain. Unfold the water by its height, as the foam
  // does, so the chop runs along the wave as on the faces in photos of these beaches. By one
  // factor over the whole profile of a wave: one that followed the slope moved the chop by up to
  // a metre where the slope changed, at the crest and at the foot, and its mip was wrong on those
  // lines. Only on waves that stand up, or the chop on the open sea slid with every swell.
  float unfold=.8*smoothstep(.3,1.2,face*crest.w);
  vec2 lies=rest.xz-vec2(0.,unfold*world.y);
  vec2 liesX=pixelX.xz-vec2(0.,unfold*pixelX.y), liesY=pixelY.xz-vec2(0.,unfold*pixelY.y);
  vec2 unfoldedRest=lies, unfoldedX=liesX, unfoldedY=liesY;
#endif
  lies+=vec2(3.7*sin(.021*p.y+1.3*sin(.013*p.x))+1.6*sin(.047*p.y-.031*p.x),
                         3.3*sin(.019*p.x+1.1*sin(.017*p.y+2.))+1.5*sin(.053*p.x+.029*p.y));
  // Gusts leave smoother and rougher patches.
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
  // Measure the unwrapped phase across a pixel. Both wavelength over
  // the shelf and viewing angle change how many pixels span a wave.
#ifdef JET
  float footprint=length(vec2(dFdx(crest.x),dFdy(crest.x)));
#else
  // The swell shortens over the shelf by about half.
  vec2 train=1.5*k*incidence.xy;
  float footprint=length(vec2(dot(train,pixelX.xz),dot(train,pixelY.xz)));
#endif
  float resolved=(1.-smoothstep(.75,2.5,footprint))*exp(-footprint*footprint/24.);
#ifdef JET
  // Round the rim, where the upper side turns into the lower one.
  vec3 sheetNormal=normalize(jetNormal+vec3(0.,.002,.01)), n=sheetNormal;
  // Both sides of the sheet are drawn. The one the eye looks into carries all of its light below; the
  // other lies behind it, where the ray leaves the water, and adds nothing.
  float sheetFacing=dot(sheetNormal,v);
  // Where it has torn into froth it is froth on both sides: where the sheet turns edge-on along a fold near its tip,
  // its far side left a crack, a thin dark seam along the fold (007az: at facing 0, a line parallel to the tip). The
  // far side of clear water adds nothing: below it shows nothing but its froth.
  bool backSide=sheetFacing<-.02;
  // Whole, over a metre from the tip and not landing it cannot be froth (below): no need to light it.
  if(backSide && jetWater.w>.99 && jetWater.y>1. && impactFoam<.01) discard;
  if(backSide){ sheetNormal=-sheetNormal; n=sheetNormal; sheetFacing=-sheetFacing; }
#else
  vec3 n = normalize(mix(vec3(0.,1.,0.),swellNormal,resolved));
  // A face that turns over leans past upright (overturned()), and its normal there points a little down. Turned round
  // whole, it faced the crest and mirrored the sky behind it: a pale grey block on the lower face wherever the wall
  // leaned out, with the edges of that lean (farm 007az4: Amado 31 Dec 16:30, with no foam and no chop as well). Seen
  // from in front it stays as the upright wall's, level.
  if(n.y<0.) n=dot(n,v)>0. ? normalize(vec3(n.x,1.e-3,n.z)) : -n;
#endif
  float wallSlope=smoothstep(.08,.72,abs(n.z));
  float sunFacing=smoothstep(0.,max(.12,sunDir.y),dot(n,sunDir));
  // Keep metre-scale facets offshore as the finer capillaries filter away.
  // Cox & Munk (1954), section 6.3. Wind at 10 m approximates W.
  vec2 perturb=tilt_;
  float drawnFace=0.;
#ifndef JET
  // Water climbing the wall stretches its ripples into ribs. rest is fixed
  // to the water column, so the wave passes through a standing pattern.
  float drawn=smoothstep(.20,.55,abs(swellNormal.z))*(1.-smoothstep(12.,45.,r))
    *smoothstep(.3,1.2,face*crest.w);
  // They lean this way and that and fade in and out, or the wall looks combed.
  // In the unfolded water, so that they run up the face and not down it in a comb.
  vec2 u=unfoldedRest, ux=unfoldedX, uy=unfoldedY;
  // Where the unfolding falls short, on a steep face of a wave too small for it to work in full, the
  // water's coordinates still stretch up the face and ribs drawn in them comb it (hp 2 to 5 L*, against
  // .5 to 1.5 on real faces): faded out as the surface grows from 1.6 to 2.4 times their area.
  vec3 spanned=cross(pixelX,pixelY);
  drawn*=1.-smoothstep(1.6,2.4,sqrt(dot(spanned,spanned))/max(1.e-8,abs(ux.x*uy.y-ux.y*uy.x)));
  float sway=2.6*(noiseAt(vec2(u.x*.13,u.y*.10))-.5), patchy=.35+1.1*noiseAt(vec2(u.x*.21+7.,u.y*.16));
  vec3 ribs=windLayer(vec2(u.y*.11,u.x*.31+.04*u.y+.8*sway),
    vec2(ux.y*.11,ux.x*.31+.04*ux.y),vec2(uy.y*.11,uy.x*.31+.04*uy.y),1.);
  // A second, finer set of them, or the wall looks like one smooth tube.
  vec3 fineRibs=windLayer(vec2(.55*u.x-.05*u.y-sway,.27*u.y),
    vec2(.55*ux.x-.05*ux.y,.27*ux.y),vec2(.55*uy.x-.05*uy.y,.27*uy.y),1.);
  // The face is the same water as the sea before it, stood up by the wave, with fine lines up the face.
  // Its chop is not smoothed: a face a quarter glassier than the sea was glass in the pictures (live critic,
  // 1 Jan 2027: face texture .29 to .33 of the sea's in front at Tonel and Zavial, photos .71 to 1.30).
  perturb+=.7*drawn*patchy*vec2(.06*ribs.y+.05*fineRibs.x,.045*ribs.x+.06*fineRibs.y);
  drawnFace=clamp(.6*ribs.y+.5*fineRibs.x+.3*fineRibs.y,-1.,1.)*drawn*patchy;
#endif
  float contactShade=0.;
#ifdef BOARD_CONTACT
  // The same undisturbed water coordinates as a waiting board.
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
      // Short illustrative sculling ripples, omega = sqrt(g k).
      float ring=cos(18.*d-13.29*clock+.43*fine.r+.8*aft);
      perturb+=.062*strength*(1.-smoothstep(.24,1.24,d))*ring*arm/max(.1,d);
    }
  }
#endif
  // Under the lip the wind cannot reach the face: it is drawn smooth.
  perturb*=1.-.6*lipHood;
#ifndef JET
  // The chop that rides up a face is steepened: the water converges on the front of a steep wave and
  // squeezes the short waves riding on it, which grow steeper by many times the long wave's own slope
  // (Longuet-Higgins and Stewart 1960; Keller and Wright 1975 measured 5 to 15 times ka, and a steep face has ka
  // some .3 to .5). Four times the sea's slopes on an upright wall: face texture .65, .69 and .61 of the sea's in
  // front at Tonel, Zavial and Amado (Mac 007cm N4, from .29, .33 and .33; photos .71 to 1.30). Three times left
  // Zavial and Amado at .57 and .55 (007cg); five drew the chop up into stripes on Beliche's curls (007cp);
  // raising the roughness below a pixel with it smoothed the face (007cj).
  perturb*=1.+3.*wallSlope;
#endif
  // The far side of a ripple hides behind its crest. Press slopes that lean
  // away from the eye together below the angle at which they would vanish or
  // mirror the water in front, so that each keeps its own shade.
  vec3 rippleBase=n;
  vec2 toEye=v.xz/max(.001,length(v.xz));
  float lean=max(0.,-dot(perturb,toEye)), room=.34*max(.04,dot(n,v))/max(.05,length(v.xz));
  float folded=lean-room*log(1.+lean/room);
  perturb+=toEye*folded;
#ifdef JET
  // On the sheet the chop tilts it along its own crest and throw.
  vec3 crestWay=normalize(cross(vec3(0.,1.,0.),n)+vec3(1.e-4,0.,0.)), alongThrow=cross(n,crestWay);
  // Fine lines down the throw: the face's water drawn on over the top, some 5 to 50 cm apart and unbroken from the
  // crest to where the sheet tears, as in photos of thrown lips. They are the surface's, seen by what it mirrors, not
  // strips of thickness: those stood as a comb of clear and dark bars (Florian at Zavial, 1 Jan 2027: "weird things
  // going on with lines in the lip"). Wavering, patchy and faint (critic, 1 Jan 2027: real faces hold .5 to 1.5 L* of
  // fine texture), and gone where a pixel spans them (the tile's mips), as the chop is.
  vec2 sw=jetWater.xy, swX=dFdx(sw), swY=dFdy(sw);
  float waver=2.4*(noiseAt(vec2(sw.x*.19,sw.y*.31)+5.)-.5), patches=.3+1.2*noiseAt(vec2(sw.x*.27+7.,sw.y*.21));
  vec3 lines=windLayer(vec2(sw.y*.3,sw.x*.85+.5*waver),vec2(swX.y*.3,swX.x*.85),vec2(swY.y*.3,swY.x*.85),1.);
  vec3 fineLines=windLayer(vec2(sw.y*.7,2.1*sw.x-.9*waver)+11.,vec2(swX.y*.7,2.1*swX.x),vec2(swY.y*.7,2.1*swY.x),1.);
  perturb+=patches*smoothstep(.05,.3,jetU)*vec2(.03*lines.y+.02*fineLines.y,.01*lines.x+.007*fineLines.x);
  // And a few soft streaks along the throw, where it drew out a ripple of the face: broad bands some 60 cm across
  // and metres long, on about a fourth of the sheet, slopes of .04 at most. Not the ripples themselves drawn out
  // tenfold: at .8 of the slope tile those combed the whole curtain with hair a few pixels apart, stripes 8 px apart
  // up close (lead, 1 Jan 2027, trial c2 at Zavial -0.5 s: Florian's "weird lines in the lip"). A thrown lip in
  // photos is a smooth, glassy sheet.
  float drawnU=smoothstep(.05,.3,jetU);
  float band=noiseAt(vec2(sw.x*1.6,sw.y*.12)+23.), few=smoothstep(.55,.8,noiseAt(vec2(sw.x*.3,sw.y*.15)+31.));
  perturb.x+=.16*drawnU*few*(band-.5);
  // Its roughness stays as the streaks gave it on average, for the masking at its outline (below).
  float sheetRough=.004+.03*drawnU;
  // At half the sea's: drawn out by the throw its slopes are gentler (critic, 1 Jan 2027: real faces hold .5 to 1.5 L*
  // of fine texture, the sheet held 2.7 to 2.9).
  // All of the face's slopes where it leaves the crest, half of them out on the sheet, drawn out by the throw: one
  // strength at the root (sea builder's audit, trial e2).
  n=normalize(n+mix(1.,.5,smoothstep(0.,.18,jetU))*(perturb.x*crestWay+perturb.y*alongThrow));
#else
  // The slopes lie in the plane of the water. Added in world xz on a steep face, those up the face
  // went into the normal's own length and the ripples changed only along the crest: streaks again.
  vec3 acrossFace=vec3(1.,0.,0.)-n.x*n;
  acrossFace*=inversesqrt(max(dot(acrossFace,acrossFace),1.e-4));
  n = normalize(n+perturb.x*acrossFace+perturb.y*cross(acrossFace,n));
#endif
  // Ripples hide their far sides. Ease a facet that turns away back toward
  // the eye, without a kink, or whole patches end up at one flat Fresnel value.
  float seenRipple=dot(n,v);
  float seen=dot(n,v), kept=.5*(seen+.09+sqrt((seen-.09)*(seen-.09)+.02));
  n=normalize(n+v*(kept-seen));
  vec3 ray = reflect(-v,n);
  // A ray that dips meets another facet and leaves upward, a little weaker.
  float dip=ray.y;
  // Its new direction stays low, so it brings back light from near the horizon.
  if(dip<0.) ray.y=.11*(1.-exp(5.*dip));
  // Cox and Munk's mean square slope (clean sea, both axes). The share of it that this pixel
  // cannot resolve becomes roughness. Fade in as unresolved facets replace short waves.
  float slopeVariance=.003+.00512*max(breeze,2.7);
  float lost=clamp(sea.z,0.,1.);
  float variance=slopeVariance*max(unresolved,lost);
  // Mean Fresnel over visible facets for the sky and reflected coast
  // (Bruneton et al. 2010, eq. 26). Smith masking belongs on direct
  // glints only; applying it again would black out the grazing sky.
  float sigma=sqrt(.5*variance);
  // A facet turned to the eye shows deeper, darker water, one turned away
  // lets more scattered light out.
  float tiltAway=dot(perturb,v.xz/max(1.e-3,length(v.xz)))*(1.-unresolved);
#ifndef JET
  // By how far the ripple turns the angle the eye meets the water at, on a face as on the sea. The lean in
  // the horizontal alone is that angle only where the water lies flat; on the sea the two agree to first order.
  float seenLevel=dot(rippleBase,v);
  tiltAway=(seenRipple-seenLevel)/max(.2,sqrt(max(0.,1.-seenLevel*seenLevel)))*(1.-unresolved);
#endif
  float fresnel=waterFresnel(dot(n,v),sigma);
  // The surf zone's smooth water and, past it, the wind sea's roughness for the level water a part mirrors or stands on.
  // A lip knows no break line, only the depth under it: it breaks where the water is as shallow as its face.
#ifndef JET
  float calm=waterCalm(-rest.y,depth);
#else
  // Where a lip throws, the water is always the surf zone's: a face breaks at a depth of some face/.78, and waterCalm()
  // begins to roughen it only from 1.5 times that, so waterCalm(0.,depth) is 1 under every lip. Worked out, it cost the
  // lip's fragment 379 B over its 80 KiB.
  float calm=1.;
#endif
  float levelSigma=(1.-calm)*sqrt(.5*slopeVariance);
#ifndef JET
  // The level water's floor below and its Fresnel further down are the surf zone's (waterCalm).
  fresnel=mix(fresnel,max(fresnel,mix(.26,.42,sceneTint[7].y)),calm*smoothstep(35.,260.,r)*(1.-smoothstep(.04,.24,v.y)));
#else
  // Not the far sea's floor of .26 to .42, which is level water seen aslant: the curtain stands up to the eye and
  // mirrors what its own slope does. Edge on, where a smooth sheet would mirror all of the low sky in a bright
  // line round its outline, its streaks hide from the eye the facets that would (Smith's masking): no contour
  // where the lip meets the air (lead, 1 Jan 2027).
  float grazeCos=max(dot(n,v),1.e-3), grazeTan2=(1.-grazeCos*grazeCos)/(grazeCos*grazeCos);
  // From the root, where it is still the face and mirrors as the face does.
  fresnel/=1.+.5*(sqrt(1.+sheetRough*grazeTan2)-1.)*smoothstep(0.,.18,jetU);
#endif
#ifndef JET
  // The flat water between the waves lies at a grazing angle and mirrors the bright sky low over
  // the sea. A face that stands up turns toward the eye and shows the dark water behind it. That
  // contrast is what makes a wave stand out.
  float levelFresnel=.85*(.021+.979*pow(1.-clamp(dot(normalize(mix(plane,n,.7)),v),0.,1.),3.6));
  // That curve is for open water, seen 80 to 88 degrees off its normal. A face is seen 45 to 80 degrees
  // off, and there the curve mirrors 1.5 to 1.7 times what rough water does. Where the start of a peel
  // (peeling(), 3.7 m along the crest at Amado at 16:30) twists the face 17 degrees away from the eye,
  // its light rose threefold and drew a band down the face, L* 3.4 over its sides. On a face, then,
  // the mean over the ripples it shows with the wind's whole slope variance, as above (Bruneton et
  // al. 2010, eq. 26): there a twist of the face matters less the rougher the water.
  float faceShare=smoothstep(.12,.55,face*crest.w)*max(wallSlope*(1.-unresolved),smoothstep(.02,.25,abs(swellNormal.z)));
  float faceSigma=sqrt(.5*slopeVariance);
  fresnel=max(fresnel,mix(mix(fresnel,levelFresnel,calm),.021+.979*pow(1.-clamp(dot(plane,v),0.,1.),5.*exp(-2.69*faceSigma))
    /(1.+22.7*faceSigma*sqrt(faceSigma)),faceShare));
#endif
  // Deep water sends up the same light under a crest as under a trough: it is metres deep under both. Made lighter
  // by the height of the swell, the backs of unbroken swells stood as mint ribbons on the sea, also seen straight
  // down (cinema critic, 1 Jan 2027: phone-00, 04, 08, 09, desk-00, 04; from above at Zavial 17.5 L* over the sea
  // round it). Light that crosses a thin crest is counted where it gets through: the thin top and the face's
  // daylight below. The level the far sea always had.
  float glow=.24;
  // Blue-grey Atlantic water, brighter where the light crosses a thin crest or a cloud of
  // bubbles. In photos from the sand and the cliffs of these beaches its hue is 237 to 276
  // degrees in CIELAB. Greener than that it turns teal under this sky.
  vec3 body = mix(vec3(.123,.190,.232),vec3(.239,.334,.353),.10+.32*glow+.21*crest.z);
  float shade=0.;
  if (directSun>0.) {
    shade=max(landShadow(world,vec3(0.,1.,0.)),shadowAt(riderDepth,riderVP,world,.025/2600.));
  }
  // Split the original vertical optical depth equally between incoming
  // light and the return from the bed. Use Snell's law for both legs.
  // Diffuse sky mean secant under water is 2/(1+sqrt(1-eta^2)).
  float skyLeg=mix(1.204,inversesqrt(.4375+.5625*sunDir.y*sunDir.y),directSun);
  float viewLeg=inversesqrt(.4375+.5625*v.y*v.y);
  float path=.5*column*(viewLeg+skyLeg);
  // Wet sand. The water over it takes its colour away below.
  vec3 bottomLight=vec3(.55,.53,.44);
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
  // Beer and Lambert colour by colour, down to the sand and back up (Maritorena, Morel and
  // Gentili 1994): red is lost first, so sand turns green with depth and then sinks into the
  // water's own colour. Turbid coastal water with sand stirred up by the surf. Less loss of green
  // than this made the whole surf zone teal.
  vec3 transmission=exp(-vec3(.55,.44,.40)*path);
#ifndef JET
  // Not through the face of a wave: the eye looks into its body, thick with the sand the break stirs
  // up, not down to the bed. Over the shallow bank at Arrifana the sand stood in the face as under flat
  // water and gave it half its light (Amado, deeper: a seventh); half of it kept low on the face drew
  // brown patches there, blue less red falling from 80 to 30.
  transmission*=1.-smoothstep(-.1,.5,swellNormal.z)*smoothstep(.12,.55,face*crest.w);
#endif
  body=mix(body,bottomLight,transmission*.76);
  // A gentle response without limits. Clipped, the ripples fall into two tones.
  float leaning=mix(1.5,1.3,wallSlope)*tiltAway;
  // Looking steeply down, ripples show mostly by the light they let out.
  float below=smoothstep(.22,.62,v.y);
  leaning*=1.+1.3*below;
  // Even light from a closed cover leaves the ripples less contrast.
  body *= 1.-mix(.38,.21,sceneTint[8].x)*leaning/sqrt(1.+leaning*leaning);
  // Under cloud the water is lit evenly from above and looks greyer.
  // That holds for the water itself, not for sand seen through it.
  body *= mix(mix(vec3(1.10,.92,.96),vec3(1.16,1.10,1.12),directSun),vec3(1.),transmission);
  // The water's own light does not change with the way a swell leans: under a back, a crest and a trough the eye's
  // ray, bent into the water, goes down into metres of the same deep water. Lit from the shore side whatever the view
  // and the sun, the back of every swell seen from above was a dark band 7 to 10 L* under the sea round it, and the
  // foot and the hidden sky below took it further (Florian, 1 Jan 2027: "harsh black lines"; Mac 007cy, gpu/aerial-diag).
  // What photos from the sand show, a face lighter by its lean toward the eye and darker by the wave's body it looks
  // into (below), holds where that ray runs across the wave and meets the light its water scatters sideways, or the
  // dark of its body: from the sand, the cliff or a drone low over the water, not from above, where it runs down.
  // So the swell's lean counts on the face and as far as the ray runs across rather than down. The chop keeps its own.
#ifndef JET
  vec3 eyeInto=refract(-v,plane,.75);
  float frontSide=smoothstep(-.03,.03,swellNormal.z), across=smoothstep(.6,1.4,length(eyeInto.xz)/max(.05,-eyeInto.y));
  vec3 leant=normalize(n+vec3(0.,1.,0.)-normalize(mix(vec3(0.,1.,0.),swellNormal,resolved)));
  leant=normalize(mix(leant,n,frontSide*across));
  body *= mix(.74 + .3*leant.y + .35*leant.z,
              1.04+.19*n.z+(1.-shade)*dot(n.xz,sunDir.xz),offshore);
#else
  body *= mix(.74 + .3*n.y + .35*n.z,
              1.04+.19*n.z+(1.-shade)*dot(n.xz,sunDir.xz),offshore);
#endif
  // Approximate the face as a wedge below the unbroken crest. At
  // phase zero the height harmonics peak at (1+.18+.05)/2.1.
  // Tint the transmitted lobe before Fresnel, leaving reflections intact.
  float H=face*crest.w;
  float wall=wallSlope*(1.-unresolved)*smoothstep(.12,.55,H);
  // The lip stands in front of the sun for the face under it. About a third of the light gets through its
  // water, the rest is its shadow; more through the thin tip. Found per pixel, its edge is as sharp as the
  // pixel allows and does not follow the triangles of the sea.
#ifndef JET
  float sunAt=lipMet(lipCurve.xy,sunDir.zy,lipCurve.z,lipCurve.w), sunEdge=clamp(fwidth(sunAt),.03,.25);
  shade=max(shade,.65*tube.z*smoothstep(-sunEdge,sunEdge,sunAt)*(1.-smoothstep(1.-sunEdge,1.+sunEdge,sunAt))
    *(1.-.45*smoothstep(.6,1.,sunAt)));
#endif
  float lipSun=directSun*(1.-shade), backlight=lipSun*smoothstep(.03,.9,-dot(v,sunDir));
  // Light passes through a crest, so only what lies on the surface or
  // mirrors the sun takes the shadow of a wave.
  if (directSun>0. && r<260.) shade=max(shade,swellShade(world+vec3(0.,.34,0.)+.22*n));
  // Only the thin top lets it through, here more and there less. Without the sun behind it, it
  // stays blue-grey: greener, it drew a teal band along every crest.
  float through=exp(-4.6*max(0.,.586*H-world.y)/max(.6,H));
  through*=.55+.45*through;
#ifdef JET
  float alongCrest=.35+1.25*noiseAt(vec2(world.x*.11,crest.x));
  vec3 rimLight=vec3(.050,.096,.109)+mix(vec3(1.),sceneTint[5],.5)*vec3(.062,.150,.110)*backlight*(1.+.46*fine.g);
#else
  // Here more and there less, but by .35 to 1.6 over some 9 m it painted bright and dark blocks along
  // the crest. The sun's light through the crest is the glow below. Grey-green as the wave's water
  // (below): cyan, it made a teal pane of the thin water beside a barrel at Zavial.
  float alongCrest=.7+.6*noiseAt(vec2(world.x*.11,crest.x));
  vec3 rimLight=vec3(.056,.096,.088);
#endif
  rimLight*=mix(vec3(.62,.46,.52),vec3(.92),directSun)*alongCrest;
  // Foam streaks and the water drawn up the wall break its colour.
  float height0=smoothstep(-.1,.75,world.y/max(.4,H)), streaks=.5+.5*drawnFace;
#ifdef JET
  body=mix(body,body*mix(vec3(.60,.70,.72),vec3(.80,.90,.88),height0)*mix(.82,1.17,streaks)+rimLight*through*mix(.86,1.13,streaks),wall);
#else
  // Its colour only, a little less red low down: how much sky the foot misses is counted once,
  // below, and the ripples break its colour no more than they do the sea's (by .82 to 1.17 that
  // was a grain of its own on every face). The water of a wave is grey-green in afternoon photos of
  // these beaches, backlit and overcast: hue 145 to 204 in CIELAB, mostly 155 to 170, at a chroma of
  // 5 to 16, where the flat sea beside it mirrors the sky. Here it was blue, hue 240. As light as
  // the blue it replaces: less blue only made it lighter. With a fourth of the blue taken, Amado's
  // face under the low sun of 16:30 went a muddy olive.
  // On the side of the wave that faces the shore. The back of a swell is as steep as a low face (wallSlope reads
  // the slope either way), but it is no face: in its colour and its light through the crest it drew a green band
  // along every swell seen from behind or above (desk-00, phone-04).
  body=mix(body,body*mix(vec3(1.07,.965,.80),vec3(1.11,.955,.75),height0)*mix(.96,1.04,streaks)+rimLight*through*mix(.96,1.04,streaks),wall*frontSide);
  // The thin top of every wave lets the sky through, also where it is not steep yet: without it
  // the crest of a face lit from the front stood as a dark knife against the bright sea behind.
  // Only where the eye's ray, bent into the water, runs flat enough to leave through the far side before it sinks
  // under the trough: flatter than that side falls, at most some 1.5 k H over the shelf (a peaked crest, twice a
  // sine's slope). Seen from above the ray goes down into deep water and nothing comes through it: there the top
  // drew a pale line along every swell.
  vec3 seenInto=refract(-v,plane,.75);
  vec2 acrossCrest=incidence.xy*inversesqrt(max(dot(incidence.xy,incidence.xy),1.e-6));
  float run=abs(dot(seenInto.xz,acrossCrest)), drop=max(0.,-seenInto.y);
  float viewThrough=1.-smoothstep(.5,1.,drop/max(1.e-4,run*clamp(1.5*k*H,.02,.58)));
  body+=rimLight*through*(1.-wall)*smoothstep(.6,.95,height0)*smoothstep(.3,.9,H)*viewThrough*frontSide;
#endif
#ifndef JET
  // Against a low sun the upper part of every swell glows: light enters its back and leaves
  // through the thin crest toward the eye (Mihelich and Tcheblokov 2019, Atlas: height above
  // the mean, the sun behind the water, a face turned away from it). A steep face has its own,
  // brighter light below, counted once: this one stays off it.
  float behind=max(0.,-dot(v,sunDir)), behind2=behind*behind, turned=.5-.5*dot(sunDir,plane);
  float glowing=directSun*(1.-shade)*(1.-wall)*resolved*through*smoothstep(.1,.6,H)*behind2*behind2*turned*turned*turned;
  body+=mix(vec3(1.),sceneTint[5],.5)*vec3(.080,.150,.125)*1.6*glowing;
#endif
  // Downward reflections meet water again, not the bright sky.
  // The two fine normal bands have texels about 6 and 15 cm wide.
  // Approximate isotropic slopes. Each axis has half the variance,
  // and reflection through a tilted facet doubles the angle.
  // At most half the slope energy is assigned to these two bands.
  float missing=max(lost,.5*smoothstep(.03,.30,pixelSpan));
  float spreadY=min(.19,sqrt(2.*slopeVariance*missing));
  float above=smoothstep(-.24-.07*unresolved-spreadY,.17+.07*unresolved+spreadY,dip);
  // Only the first bounce can carry the sun.
  float visibility=above;
  // Light that needed a second bounce arrives weaker close by. Far away the
  // pixel averages many facets and nothing changes.
  fresnel*=mix(mix(.80,1.,smoothstep(22.,95.,r)),1.,above);
  above=mix(mix(.70,.90,smoothstep(15.,140.,r)),1.,above);
  // Rough water shows its nearer slopes, which mirror a higher sky. Seen aslant, the facets turned to the eye are the
  // ones it sees: their mean tilt toward it is about 1.25 sigma (the mean of a Gaussian slope weighted by its own
  // height), and a mirror turns the ray by twice its tilt. So the way up stays as far off: it was cut to a third
  // past 40 to 200 m (29 Dec 2026, to mirror the low sky in the sea), below even a flat mirror's, and the far sea
  // mirrored the bright band at the horizon from the horizon down to the break. In photos of these beaches in sun
  // the sea falls 15 to 30 L* within 2 to 3 % of the frame under the horizon (arr_cam_1232 49.7 to 34.9, bel_4047
  // 60 to 27), and from a height it is at most twice as bright far out as close in (near/far in Y .4 to .7 from
  // the cliff and the webcams); Zavial's was four times (.26), and its meter, opening to the near water, lifted the
  // far sea to .70 of the horizon sky's light. Under a grey sky the sky is even, and less lift changes little.
  vec3 lifted=normalize(ray+vec3(0.,mix(1.25,.45,sceneTint[7].y)*sqrt(variance)*(1.-abs(v.y)),0.));
  lifted.y*=mix(1.,.5,sceneTint[7].y);
  lifted=normalize(lifted);
  vec3 bounce=mix(body,sky(lifted,0.),above);
  float shored=0.;
  if (shoreWeight>0.) {
    // Start from a far shore, probing a mapped stack first when
    // it overlaps this ray. The mirror depth gives the range to refine.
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
    // Rough water spreads the mirror image. Its exact place no longer matters.
    trust*=1.-smoothstep(.10,.45,lost);
    ndc=mix(ndc,corrected,trust);
    // The mirror is a plane at sea level: it cannot serve water a metre up a face, where a ray meets the shore's image
    // at the wrong place. High on Zavial's face the dark headland lay in lace-shaped stains, 5 to 10 L* under the
    // water (close -0.5 s; off from .15 to .45 of the wave's height: the stains go, the wash's mirror at Amado stays;
    // 007aaz on trial e2).
    float gain=(1.-smoothstep(.15,.45,world.y/max(.5,H)))*shoreWeight*smoothstep(1.,30.,projected.w)*(1.-smoothstep(.86,.995,max(abs(ndc.x),abs(ndc.y))));
    // Filter the colour and coverage together, including the sky boundary.
    vec4 shore=textureLod(shoreView,ndc*.5+.5,2.2+wind+2.6*lost);
    // A ray that would dip shows water, not the far shore.
    gain*=.72*smoothstep(-.12,.10,dip);
    shored=gain*shore.a;
    float clear=1.-shored;
    visibility*=clear;
    bounce=sqrt(bounce*bounce*clear+gain*shore.rgb*shore.rgb);
    if (riderWeight>0.) {
      // A reflected torso is close to the surface. Intersect the ray with
      // its height plane instead of sampling at the distant cliff position.
      vec4 rider=shoreMatrix*vec4(world+ray*(.46/max(.04,ray.y)),1.);
      vec2 uvR=rider.xy/max(.05,rider.w)+vec2(.10,.03)*fine;
      float riderLod=-1.;
#ifndef JET
      // Rough water mirrors a rider as one soft smear that wobbles, not as specks: every ripple a pixel wide sent its
      // own ray to another part of the figure, and the image broke into hard dark dust (cinema critic, 1 Jan 2027,
      // phone-01, desk-01). The smear's place follows the longer ripples, at less than their full tilt; its width is
      // what all the slopes spread a mirrored ray by, about 1.4 rms slopes either way, where it meets the figure.
      vec3 riderRay=reflect(-v,normalize(mix(plane,n,.4)));
      rider=shoreMatrix*vec4(world+riderRay*(.46/max(.04,riderRay.y)),1.);
      uvR=rider.xy/max(.05,rider.w);
      vec3 spreadRay=normalize(riderRay+vec3(0.,1.41*sqrt(slopeVariance),0.));
      vec4 riderUp=shoreMatrix*vec4(world+spreadRay*(.46/max(.04,spreadRay.y)),1.);
      riderLod=log2(max(1.,length(riderUp.xy/max(.05,riderUp.w)-uvR)*float(textureSize(riderView,0).y)));
#endif
      float presence=riderWeight*smoothstep(.01,.09,ray.y)*(1.-smoothstep(.87,1.,max(abs(uvR.x),abs(uvR.y))))*(.85-.5*smoothstep(0.,.10,folded))*(1.-.6*smoothstep(12.,70.,r));
      vec4 figure=riderLod>=0. ? textureLod(riderView,uvR*.5+.5,riderLod) : texture2D(riderView,uvR*.5+.5,-1.);
      // A wave behind the surfer cannot reflect their silhouette.
      // Undo coverage and depth encoding together before the comparison.
      float depth=32.*figure.b/max(.001,figure.a-figure.b);
      presence*=smoothstep(-.3,.5,depth-start.w);
      // Nor one behind the next crest, unless the ray clears it. Without this the
      // line-up lies as dark patches on the flat water in front of a green face.
      float climb=k*dot(incidence.xy,vec2(ray.x,-ray.z)), turn=mod(crest.x,6.2831853);
      float toCrest=(climb>0. ? 6.2831853-turn : turn)/max(1.e-4,abs(climb));
      float beyond=smoothstep(.6,.85,(depth-start.w)/max(.05,dir.w)/max(.1,toCrest));
      presence*=1.-beyond*(1.-smoothstep(.8,2.,world.y+ray.y*toCrest-.7*face*crest.w));
      visibility*=1.-presence*figure.a;
      bounce=bounce*(1.-presence*figure.a)+presence*figure.rgg;
    }
  }
  // A ray from under the lip meets the inside of the sheet, not the sky or the shore: the sky through its
  // water, the red lost on the way, and against the sun what it scatters forward, green as on the sheet.
  float lipBack=directSun*smoothstep(-.1,.8,-sunDir.z);
  bounce=mix(bounce,sceneTint[6]*vec3(.30,.47,.46)+lipBack*sceneTint[5]*vec3(.10,.30,.25),tube.w);
  // Grazing sunlight contributes little diffuse irradiance on water.
  // Keep specular glints occluded independently of this contrast.
  float diffuseShade=directSun*shade*clamp(sunDir.y/.20,0.,1.);
  // Backlit faces already mask transmitted sunlight. Preserve the diffuse fill.
  vec3 fillLight=sceneTint[6], sunLight=sceneTint[5];
  // A low sun hardly enters the water. What is left comes from the sky.
  body*=mix(1.,.76,sceneTint[7].y);
  // A wave hides part of the sky from the water in front of it and from its own
  // foot. Under cloud that is the only shade there is, and gives it its depth.
  float ahead=mod(-crest.x,6.2831853)/k, hidden=wallHides(max(0.,.62*H-world.y),ahead);
  // Under the lip the sky it hides comes through its water: about .45 passes, the red lost on the way.
#ifdef JET
  body*=(1.-hidden)*mix(vec3(1.),vec3(.34,.50,.49),tube.y);
#else
  // One count of the sky that is hidden: the next crest's, the lip's, the wave's own over its foot, and
  // the body of the wave a face looks into (photos: a face some 15 L* under the sea in front; as bright
  // as that sea, it read as a lit panel). By the smooth normal: by the rippled one each ripple flipped it
  // and the crest drew a hard edge. Multiplied with each other, the face at Amado against the sun went
  // black (L* 9 on a frozen frame, face to sky .13 where photos give about .28).
  // The foot a wall hides the sky from is a face's: wallSlope reads the slope either way, and the back's lower half
  // was shaded as if a wall stood over it. The body a face looks into, as far as the eye's ray runs across (above).
  body*=min(min(1.-hidden*across,1.-.5*tube.y),min(1.-.28*wall*frontSide*across*(1.-height0),1.-.35*smoothstep(.05,.6,swellNormal.z)*smoothstep(.12,.55,H)*across))
    *mix(vec3(1.),vec3(.68,1.,.98),tube.y);
#endif
  // Reflected and scattered light add up as energy. Mixing the display
  // colours instead leaves the sky far too weak and the sea a flat paint.
  // Averaged over the sky that a rough facet mirrors, blue is less deep.
  bounce=mix(bounce,vec3(dot(bounce,vec3(.2126,.7152,.0722))),.14);
  // The sky still lights water in the shade of a wave. Darker than this it turns black.
  vec3 inner=body*fillLight*(1.-.20*diffuseShade*sunFacing);
#ifndef JET
  // Boards and legs under the surface, from lookUnder(). Ripples shake the picture, the more the deeper it lies.
  // The bend of the smooth surface is left out, so the outline goes on where it enters the water.
  if (sunkWeight>0. && r<60.) {
    vec4 at=projectionMatrix*viewMatrix*vec4(world,1.);
    vec2 here=.5+.5*at.xy/at.w;
    float stretch=length(cameraPosition-world)/at.w, lower=skyLeg*max(0.,-refract(-v,n,.75).y);
    float straight=textureLod(sunkView,here,0.).a;
    // A third of it: the whole slope of each pixel tears a board in choppy water into lace (Martinhal).
    vec3 shaken=world+.3*(refract(-v,n,.75)-refract(-v,plane,.75))*(straight>0. ? clamp(stretch*(1./straight-at.w),0.,.7) : .15);
    vec4 bent=projectionMatrix*viewMatrix*vec4(shaken,1.);
    vec3 under=vec3(0.);
    // How far along the eye's ray to the next crest, as for the mirror below.
    float eyeRise=k*dot(incidence.xy,vec2(-v.x,v.z)), eyeTurn=mod(crest.x,6.2831853);
    float eyeToCrest=(eyeRise>0. ? 6.2831853-eyeTurn : eyeTurn)/max(1.e-4,abs(eyeRise));
    vec4 first=sunkAt(.5+.5*bent.xy/bent.w,at.w,stretch,lower,eyeToCrest,under);
    // Where the shaken ray meets a part that is out of the water, the straight one counts.
    vec3 under0=vec3(0.);
    if (first.a>0.) { vec4 second=sunkAt(here,at.w,stretch,lower,eyeToCrest,under0); first.rgb+=first.a*second.rgb; under+=first.a*under0; }
    float gain=.8*sunkWeight*(1.-smoothstep(45.,60.,r));
    inner=sqrt(inner*inner*(1.-gain*first.rgb)+gain*under);
  }
#endif
#ifndef JET
  // With the sun behind a wave its light enters the back and leaves through the thin upper face
  // toward an eye that looks into the sun: backlit faces in photos of these beaches are bright and
  // green to olive, L* 40 to 52, a* -10 to -18, b* +4 to +8 (at Beliche, blue and L* 28 without it).
  // Water takes the red first. The path under the crest grows with the depth and with a lower sun
  // over the gentle back (slope about .3), and it is never shorter than the crest is thick (below),
  // about a tenth of the face as at the root of a lip: from the edge itself it came out gold. It leaves forward, as
  // in the lip (Henyey-Greenstein, g .6, .7 of toSun^2 at 40 degrees from the sun), so a face lit
  // from the front has none: at the full toSun^2 the top of Beliche's face came out a* -22, b* +12,
  // and Zavial's at 15:00, 49 degrees off the sun, teal. Sunlight, so after the sky's light; the glow
  // of lower swells above covers what is not steep, and the two are counted once.
  // Through the real thickness of the wave: where it is thin, near the crest, the light comes through
  // bright and little coloured; lower down, behind metres of water whose sand and bubbles send it
  // aside (some 1 per metre, the same for every colour), little is left, and that little has lost its
  // red. So the glow sits in the upper face and falls toward the trough, and along the crest it
  // follows the wave's height (a taller section holds more water under its top) and the crest's own
  // thickness, a tenth of the face, a third more or less over some 4 and 9 m. A crest .05 to .18 of
  // the face by noise, in water that took only red and blue, ran as one lime band along Beliche's
  // crest (a* -17, b* +9.5) where photos show the thin top of a backlit wave at hue 170, C* 16 at most.
  vec2 onward=plane.xz*inversesqrt(max(dot(plane.xz,plane.xz),1.e-4));
  float fromBehind=max(0.,-dot(sunDir.xz,onward)), toSun=max(0.,-dot(v,sunDir));
  float crestThick=.1*H*(.7+.36*noiseAt(vec2(world.x*.11+53.,crest.x+.61))+.24*noiseAt(vec2(world.x*.27+31.,crest.x+.37)));
  float sunPath=(max(0.,.586*H-world.y)+crestThick)*(1.+.3*plane.y/max(.15,length(plane.xz)))/max(.06,sunDir.y+.3*fromBehind);
  // The narrow core of that forward peak, within some 40 degrees of the sun, is light the water scattered once: it
  // survives a path of about one scattering length in the sand and bubbles of the surf, some .3 m, and keeps the
  // sun's own colour. Over longer paths it is scattered again and spreads into the broad part of the lobe. So with
  // the sun right behind the wave only the thin crest glows, gold, and the face under it stays dark, lit by the sky
  // in front of it: the core over the whole face drew Beliche at 12:00 (the sun 11 degrees off the view) as a mint
  // strip, L* 51 at hue 178 (0003 d2a; critic and live: a dark backlit ribbon, L* 23, with a lit rim). Zavial at
  // 15:00, 49 degrees off the sun, is outside the core and keeps its glow. By the one water's phase and loss.
  float forwardAll=2.36*waterPhase(toSun), forwardSpread=min(forwardAll,.385);
  float sunCore=(forwardAll-forwardSpread)*exp(-sunPath/.3);
  vec3 sunThrough=sunLight*waterPassed(sunPath/.6,waterScatter)*lipSun*wall*smoothstep(.05,.4,fromBehind)*smoothstep(0.,.3,toSun);
  inner+=sunThrough*(vec3(.32,.32,.32)*forwardSpread+vec3(.34,.32,.22)*sunCore);
  // Where that core carries the light, its colour may be warm (below).
  float sunRim=min(1.,2.*sunCore*lipSun*wall*smoothstep(.05,.4,fromBehind));
  // Right into the sun the eye is held by the glare on the water: a face turned to it is seen against that glare.
  // The glare holds the whole picture, not the pixels near the sun alone: so also where the camera itself looks
  // into the sun, and a backlit wave is dark from end to end. Keyed on the pixel alone, the shoulder of Beliche's
  // wave on the desk view, some 35 degrees off the sun, kept a cyan strip (L* 50 at hue 228 where live shows 39 at
  // 271; trial e2, critic 1 Jan 2027). Zavial at 15:00 looks 49 degrees off the sun (.66).
  vec3 looking=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
  float intoSun=lipSun*smoothstep(.8,.95,max(toSun,dot(looking,sunDir)));
#endif
  // Against the sun the lip lights the face under it, green, with what it scatters on (Henyey-Greenstein
  // at some 70 degrees: a fifth of what it sends straight on).
  inner+=.10*tube.y*lipBack*sunLight*vec3(.55,.75,.70);
#ifndef JET
  // Daylight through the thin top of a face, in every light. The sky behind a wave shines into its
  // back, the light runs forward and down, and the water sends some of it on to the eye: from a steep
  // face through some 30 degrees, from flat water through 75, ten times less (the water's own phase, less
  // what it sends on at 64 degrees and more: the flat sea's share, in its colour already). On the way it
  // crosses the wave, some 2.3 times the depth under the crest and a fifth of the face at the crest, by
  // the one water's loss (waterPassed), zigzagging. So the upper face is
  // lighter and greener and the foot stays deep water that mirrors the sky: photos give L* about 43
  // under the crest and 22 at the foot, C* 15 to 17 at hue 180 to 185, where the face changed 2 to 9
  // L* from crest to foot at C* 5 to 6 (Amado and Tonel at 16:30). Not where the eye sees a face from
  // behind, over its crest: there it drew bright dashes. Not under the lip either, whose tube.y runs
  // past 1 (unclamped, the sum went negative and its root drew black pixels in Zavial's barrel). The
  // sky is the one some 11 degrees up behind the wave, without the haze round the sun: that comes in
  // with the sun's own light, above.
  vec3 thinInto=refract(-v,plane,.75);
  vec2 shoreward=v.xz*inversesqrt(max(dot(v.xz,v.xz),1.e-6));
  float forward=dot(vec3(.91*shoreward.x,-.41,.91*shoreward.y),-thinInto);
  vec3 skyBehind=normalize(vec3(-.98*shoreward.x,.2,-.98*shoreward.y));
  vec3 behindLight=waterSky(skyBehind);
  float waterCrossed=2.3*max(0.,.586*H-world.y)+.18*H;
  // Right into the sun that sky is the sun's own glare, which a face turned to the eye does not pass on (the
  // sun's light through the crest is above): none of it there.
  inner=sqrt(inner*inner+behindLight*behindLight*vec3(.88,.88,.88)*waterPassed(waterCrossed/.6,waterScatter)
    *max(0.,8.7*waterPhase(forward)-.59)*faceShare*frontSide*max(0.,1.-tube.y)*smoothstep(.05,.3,dot(v,swellNormal))*(1.-intoSun));
  // Water before a face mirrors the face, not the low sky behind it: a reflected ray that passes under
  // the crest it heads for meets the wall. Rough water spreads the rays by about spreadY. The same
  // distance to the crest as the riders' reflections; kept off the crest itself, where one pixel went
  // from L* 39 to 14. At Beliche against a 4 degree sun the trough under the foot mirrored the sky
  // beside the sun at full strength, a step of 50 L* against the dark foot (photos: 9 to 23).
  float climbs=k*dot(incidence.xy,vec2(ray.x,-ray.z)), crestTurn=mod(crest.x,6.2831853);
  float toWall=(climbs>0. ? 6.2831853-crestTurn : crestTurn)/max(1.e-4,abs(climbs)), belowCrest=max(0.,.62*H-world.y);
  float walled=(1.-smoothstep(-.02-spreadY,.02+spreadY,(ray.y*toWall-belowCrest)/max(.5,toWall)))
    *smoothstep(.12,.55,H)*smoothstep(.15,.8,belowCrest);
  bounce=mix(bounce,inner,walled);
#endif
  vec3 c=waterSeen(inner,bounce,fresnel);
#ifndef JET
  // However much sky it misses, a face is not darker than about half the water in front of it: in
  // photos of these beaches it is 8 to 15 L* under that water, and at a low sun the terms above (the
  // light of its foot, the hidden sky, the low sun's loss, a face turned to the eye that mirrors
  // little) took it to L* 8 at Tonel, Amado and Beliche. That water is seen from here at the foot of
  // the wave, a face's height nearer, not where this pixel would lie if it were flat: seen that close
  // to the horizon the water is as bright as the sea behind the wave, and against the sun at Beliche
  // it lifted the face over the water in front (L* 53 there, 70 behind). Its light: the sea's own
  // colour by the sky's light, and the sky it mirrors at the Fresnel of a level surface, as the
  // ripples turn it up with the wind's whole slope variance (lifted, above). A level mirror of the low
  // sky missed that: at Amado at 16:30, bright low down and deep blue higher up, it was 1.3 times the
  // sea's own reflection beside the face, and the floor lifted Amado's face 3 L* over the water in
  // front. The clear sky and half the sun's aureole: towards the sun the water glitters, bright points
  // on a darker sea, and photos give the face against that sea. With all the sky's light round the sun
  // Beliche's face at 11:00 stood on this floor 1 L* under the water in front, pale and cyan; with none
  // of it Zavial's at 15:00, 49 degrees off the sun, sank to 16 under.
  // Of it .50 here: the camera's toe and contrast darken a dark face more than bright water. At .4 of
  // the level mirror the set wave at Zavial at 15:00 (the sun 21 degrees up behind it, 49 off the view)
  // held its face right on this floor, a near-black band 22 to 27 L* under the water in front. Soft,
  // the cube root of the sum of cubes: a face well over it keeps its light, one under it is raised to
  // it and keeps some of its own shading, where a hard floor laid one even colour over Amado's face.
  // The light it lacks has the colour of the water's own body: in the sky's, the face took the flat
  // sea's blue. To the foot, where wall falls to 0: gated by it, the darkest line lay right against
  // the trough. The same weight as the face's Fresnel above: max(wall, the face's height by its slope).
  float floorWeight=faceShare;
  if (floorWeight>0.) {
    vec2 ashore=(cameraPosition-world).xz;
    vec3 fromFront=normalize(vec3(ashore,0.).xzy*max(.2,1.-H/max(length(ashore),1.e-3))+vec3(0.,max(.01,cameraPosition.y+.2*H),0.));
    vec3 skyward=normalize(vec3(-fromFront.x,max(.001,fromFront.y+mix(1.25,.45,max(sceneTint[7].y,smoothstep(40.,160.,r)))*sqrt(slopeVariance)*(1.-abs(fromFront.y))),-fromFront.z));
    skyward.y*=mix(1.,.5,max(sceneTint[7].y,smoothstep(40.,200.,r)));
    skyward=normalize(skyward);
    vec3 flatSea=waterLevel(skyward,fromFront.y,directSun,fillLight,levelSigma);
    vec3 toned=body*body, lumW=vec3(.2126,.7152,.0722);
    // Not right into the sun. There the water in front glitters with the sun and the bright sky round it, which a
    // face turned to the eye never sees: it faces the darker sky behind the camera, and its light comes through its
    // thin top alone. Live shows a dark backlit ribbon (Beliche at 12:00, the sun 11 degrees off the view: L* 23
    // under water at 62 to 70). Held up to half that glitter it came out a flat mint strip, L* 41 to 51 with no
    // texture (tex5 .8 to 1.4; trials c2 and d2a, critic 1 Jan 2027). Zavial at 15:00 (toSun .53 to .75 on its
    // wall) and the walls at Amado and Tonel at 16:30 (under .6, the sun beside or behind the eye) keep all of it.
    float seenLum=dot(c*c,lumW), floorLum=.50*(1.-intoSun)*dot(flatSea,lumW);
    float raised=pow(seenLum*seenLum*seenLum+floorLum*floorLum*floorLum,1./3.);
    c=sqrt(c*c+toned*(max(0.,raised-seenLum)*floorWeight/max(dot(toned,lumW),1.e-6)));
    // The colour of a wave's water in photos of these beaches, afternoon and backlit: hue 145 to 204,
    // mostly 155 to 170, C* 5 to 16, and the thin top of a backlit wave no more than 16 at hue 170.
    // Its lights and the fill above, added up, came to C* 19 at hue 150 along Beliche's crest, lime,
    // and lime at the end of Zavial's face. So in CIELAB from the light as the eye gets it: C* at most
    // 14.5 (the camera's curve adds about 1: at 15 the top of Zavial's face against the sun came out
    // 16.4), no yellower than hue 160, never warm, and in the dark foot at most .55 of L*+16, no deep
    // saturated blue. Lightness stays. Walls in photos reach C* 15 to 17 under the crest, at hue 180 to
    // 185; .21 of L*+16 (.29 in the upper face against the sun) clipped the foot a little (C* 7 for 8),
    // while the crest, grey-blue without the light through its top, stayed at 5 under any cap.
    vec3 fxyz=pow(max(mat3(.4124,.2126,.0193,.3576,.7152,.1192,.1805,.0722,.9505)*(c*c)/vec3(.9505,1.,1.089),vec3(1.e-7)),vec3(1./3.));
    // Only the sun's own light through a thin crest (sunRim, above) may be warm: the gold rim of a wave right
    // against a low sun.
    float litL=116.*fxyz.y, aStar=500.*(fxyz.x-fxyz.y), bStar=min(200.*(fxyz.y-fxyz.z),max(.364*max(0.,-aStar),30.*sunRim));
    float capC=min(14.5+4.*sunRim,.55*litL);
    vec2 abC=vec2(aStar,bStar)*min(1.,capC/max(length(vec2(aStar,bStar)),1.e-4));
    vec3 fBack=vec3(fxyz.y+abC.x/500.,fxyz.y,fxyz.y-abC.y/200.);
    vec3 linBack=mat3(3.2406,-.9689,.0557,-1.5372,1.8758,-.2040,-.4986,.0415,1.0570)*(fBack*fBack*fBack*vec3(.9505,1.,1.089));
    c=mix(c,sqrt(max(linBack,vec3(0.))),floorWeight);
  }
  // The slopes pressed together above are seen edge on, where water is a full
  // mirror. They draw thin bright lines of low sky along the ripples.
  float line=1.-exp(-folded/.055);
  c+=mix(.30,.17,sceneTint[8].x)*line*line*line*(1.-smoothstep(45.,170.,r))*(1.-wallSlope)*(1.-.55*shored)*max(vec3(0.),mix(horizonLight(ray),sceneTint[3],.35)*fillLight-c);
#endif
#ifndef JET
  c=mix(c,vec3(.035,.110,.140)*fillLight,.15*(1.-smoothstep(-.1,.45,swellNormal.y)));
#else
  // Thrown water is clear until it lands (Kiger and Duncan 2012), no paint. The eye looks through the
  // sheet along its thickness over the cosine, and what lies behind shows through by what is left of each
  // colour (Beer and Lambert; turbid surf water: the sea's own .45, .09, .12 per metre absorbed, about 4
  // scattered by sand and fine bubbles): about half through a tip of .05 H, little through the root seen
  // aslant. It shows in its place: a sheet with parallel sides shifts it by under half its thickness,
  // 4 cm for 10 cm seen at 60 degrees, a pixel or two at the closest views. sheetOpacity is how much of
  // what lies behind it hides, as the display mixes; c from here on is the sheet's own light.
  // Its thickness varies along the crest over metres: lip.js's streaks, no finer than its columns carry, and these.
  // Finer ones, under a metre and up to four to one, drew clear and dark bars down the curtain; its fine lines are
  // the surface's (above).
  float through_=jetWater.z*(1.+.4*(noiseAt(jetWater.xy*vec2(.4,.06)+3.)-.5));
  float viewPath=through_/max(.22,abs(sheetFacing));
  // Edge on, the sheet thins to nothing over a pixel and a half at least: no rim line, no step (critic, 1 Jan 2027:
  // a 1 px rim 25 to 30 L* over the pane, and 30 to 45 L* steps to what lies behind).
  float entry=clamp((sheetFacing+.02)/max(.04,3.*fwidth(sheetFacing)),0.,1.);
  // Sharp, the way glass shows it, only what no grain has touched: surf water over a sandy bank carries some 8 per
  // metre of sand and fine bubbles (a Secchi depth of about a metre), not the 4 of clearer water. With 4 the face
  // behind a thin curtain stood in it sharp and whole, edges and all: a tinted pane (lead, 1 Jan 2027).
  vec3 passed=waterPassed(viewPath,8.);
  float hiding=1.-dot(passed,vec3(.2126,.7152,.0722)), passing=(1.-hiding)*(1.-fresnel);
  float sheetOpacity=1.-sqrt(passing);
  // The water of the face, lit as the face, with the sheet's own arched normal: where the root runs on from the crest
  // it is the face, and no seam shows (lead, 31 Dec 2026).
  vec3 faceC=c;
  // Its own light, in energy, from the real thickness and from what lights it on each side, with no colour of its
  // own (critic, 1 Jan 2027: a fixed glow stood 27 L* over the sea under an overcast sky). Some 4 per metre are
  // scattered by sand and bubbles, the same for every colour; the water itself takes the sea's .45, .09, .12.
  // - From the eye's side it sends back what the face does, as much more as it is thicker (Kubelka and Munk).
  // - From behind, the light that reaches its far side comes through, spread by the scattering and short of red by
  //   the way it went: what lies behind along the ray (the face in the tube below, the sky above), and where the
  //   sun stands behind the wave the sun itself, sent on mostly forward (Henyey and Greenstein, g .6). It comes
  //   through the sheet and through the wave behind it: at the root the crest's top, some .1 H, lower down the
  //   body of the wave behind the tube, thicker the lower, about H at the landing. So the curtain is lightest and
  //   greenest at the top and dark over the tube (critic, 1 Jan 2027: photos 43 L* at the lip to 22 at the base).
  //   Thin it is bright and hardly coloured, thick it is dark and green; under a cover it is never lighter than
  //   what lies behind it.
  float scattered=4.*through_, held=scattered/(1.+scattered);
  // What lies behind along the ray: the face in the tube below, the sky above. What the sand and bubbles scatter
  // goes on mostly forward (g about .85): it is not lost, only no longer sharp, so all that comes through is
  // exp(-(absorbed + 1.2) path) with 8 per metre scattered, some .75 of it through 20 cm, and the tube behind a thin curtain is hardly darker
  // than the face (critic, 1 Jan 2027: a real tube is lit through its curtain, never black).
  // The face behind as the sea draws it: never darker than .4 of the flat water in front of it (the same floor as
  // the face's). Without it, once the curtain hid more of it, the lower curtain at Amado stood 17 L* under the
  // face it hangs before (007ax).
  float flatSeen=dot(waterLevel(vec3(-v.x,v.y,-v.z),max(0.,v.y),directSun,fillLight,levelSigma),vec3(.2126,.7152,.0722));
  vec3 faceBehind=inner*sqrt(max(1.,.4*flatSeen/max(dot(inner*inner,vec3(.2126,.7152,.0722)),1.e-6)));
  vec3 backdrop=mix(faceBehind,fillLight,smoothstep(-.1,.3,-v.y));
  // By the sheet's own slope, not its ripples': those are the surface's, seen by what it mirrors.
  float sunward=-dot(v,sunDir), behindSun=lipSun*smoothstep(-.05,.25,-dot(sheetNormal,sunDir));
  float phase=12.566371*waterPhase(sunward);
  float bodyWay=max(.5,H)*(.1+.9*smoothstep(0.,1.,jetU)), sunPath=through_/max(.25,abs(dot(sheetNormal,sunDir)))+bodyWay;
  // In the body of the wave sand and bubbles scatter some 1.2 per metre, nearly all forward (g about .9): the light
  // goes on, spread, and only the water's own absorption takes it. As a loss, exp(-1.2 bodyWay), the lower
  // curtain against the sun had .04 of it over 2.7 m, some twenty times darker than its top, where photos against
  // the sun show the lip's top 2.3 times the face below it (6014): diffusion leaves 1/(1+.75(1-g) 1.2 bodyWay).
  vec3 spread=waterPassed(1.5*(viewPath+sunPath),0.)/((1.+.5*scattered)*(1.+.09*bodyWay));
  // The sun's light through it keeps half of the sun's own colour, torn water nine tenths: what the water takes out
  // of it is spread by the bubbles and sand over the whole path, not one clean filter, and froth is more air than
  // water. Taken out in full, the ends of the tube at Beliche stood as yellow-green shards, hue 141, C* 19 (d2a); taken
  // towards grey, a low sun short of blue through water short of red still made them chartreuse (critic, trial e2).
  vec3 sunThrough=sunLight*sunLight*mix(spread,vec3(dot(spread,vec3(.2126,.7152,.0722))),.5+.4*(1.-jetWater.w));
  vec3 fromBehind=backdrop*backdrop*max(vec3(0.),waterPassed(viewPath,1.2)-passed)
    +behindSun*.25*phase*(1.-exp(-scattered))*sunThrough;
  // What it sends back from the eye's side went only some 2.5 thicknesses into the water, not the metres the face's
  // light went: as bright as the face's scattering, but of the colour of the light that falls on it, short of only
  // that much of each colour. Of the face's colour, the thin curtain stood a saturated teal over a grey face.
  vec3 thinTint=waterPassed(2.5*through_,0.), fill2=fillLight*fillLight;
  vec3 own=fill2*thinTint*(dot(inner*inner,vec3(.2126,.7152,.0722))/max(1.e-6,dot(fill2*thinTint,vec3(.2126,.7152,.0722))))*held+fromBehind;
  // The eye gets its own light and what shows through, each colour as much as passes, added as energy; the display
  // adds what lies behind by 1 - sheetOpacity, so c is the rest (added as display values, a sheet half as opaque
  // as the face stood 25 per cent lighter than both).
  vec3 eyeGets=mix(own,bounce*bounce,fresnel)+passed*(1.-fresnel)*backdrop*backdrop;
  c=max(vec3(0.),sqrt(eyeGets)-(1.-sheetOpacity)*backdrop);
  // Where it leaves the crest it is the face.
  float joined=1.-smoothstep(0.,.18,jetU);
  c=mix(c,faceC,joined); sheetOpacity=mix(sheetOpacity,1.,joined);
  c*=entry;
  sheetOpacity*=entry;
  // Torn water hangs in clumps of froth drawn out along the stream, some .2 to 1 m, with tears between them. Softly:
  // in photos at the same scale froth has 6 to 8 thin lines per 1000 pixels, its lumps are broad shading.
  vec2 clumpAt=jetWater.xy*vec2(1.,.45), clumpX=dFdx(clumpAt), clumpY=dFdy(clumpAt);
  float jetClumps=.65*noiseAcross(clumpAt*2.2+41.5,clumpX*2.2,clumpY*2.2)+.35*noiseAcross(clumpAt*5.5+43.5,clumpX*5.5,clumpY*5.5);
  vec2 tearAt=jetWater.xy*vec2(1.3,.45);
  float jetTears=.6*noiseAcross(tearAt+51.5,dFdx(tearAt),dFdy(tearAt))+.4*jetClumps;
  // Once landed and white, the curtain is a mass of bubbles that breaks up with age into billows, about a metre across,
  // from .15 s after it turned white to a second (gpu/lip.js: its age).
  float billows=.6*noiseAcross(clumpAt*1.2+61.5,clumpX*1.2,clumpY*1.2)+.4*jetClumps;
  float massed=smoothstep(.3,.8,impactFoam), aged=massed*smoothstep(.15,1.,jetAbove.y);
  // Come down on the face, dense froth is the landing's white water: a mass of bubbles, opaque, no longer a sheet over
  // the face. Faded into the face as the clear sheet is, it stood as a grey-violet see-through sheet, L* 38 to 41, hue
  // 250 to 266, a fifth of the lit white's light, where the landed white of photos is L* 65 to 94, neutral, its shade
  // at .85 to .95 of its lit side (critic, trial c2: Zavial phone, desk and close -1.5 s).
  // All of it that has come down or whitened, dense or not: the clear sheet lying on the face stood as grey
  // translucent panes at Zavial close -0.5 s (critic: L* 43, hard edges).
  float landedMass=max(massed,smoothstep(0.,.25,jetAbove.y))*(1.-smoothstep(.08,.35,jetAbove.x));
#endif
  // Sun glitter (waterGlitter). Its width is the slope variance this pixel cannot resolve: Cox and Munk
  // times the share the mips have lost (LEAN mapping), plus the capillaries below the finest patch and the
  // sun's own disc. A narrow lobe close by is a bright sparkle; far off the wide lobe fills a broad path, as
  // bright toward a low sun as a camera can show. The froth's sheen below uses the same half-way vector.
  vec3 bisector=sunDir+v;
  bisector*=inversesqrt(max(1.e-6,dot(bisector,bisector)));
  float s2=.0005+.5*slopeVariance*(missing+.5*unresolved);
#ifdef JET
  // A lip turns faster than a pixel can hold: its glint spreads over what the normal sweeps there (Toksvig),
  // and so stays a string of sparkles along the curl instead of jumping from row to row of the sheet.
  vec3 turnX=dFdx(sheetNormal), turnY=dFdy(sheetNormal);
  s2+=.125*(dot(turnX,turnX)+dot(turnY,turnY));
#endif
  float glitter=waterGlitter(n,v,s2);
  // A camera exposed for the land holds the path back. Dark water stays visible between the sparkles.
  glitter*=.03*visibility*directSun*smoothstep(.15,.6,directSun)*(1.-shade);
  glitter*=1.-.75*wallSlope;
#ifdef JET
  // As the face's under it: at full strength the lip's root glittered up to four times the face (sea builder's audit).
  glitter*=entry;
#endif
  c=waterGlint(c,glitter);
  float elapsed=mod(crest.x,6.2831853)/omega;
  float cycle=6.2831853/omega;
  float duration=${rollerDuration};
  // The shoreward toe grows independently of the trailing film.
  float reach=.5*.704023*duration*(1.+smoothstep(.55,1.,crest.z));
  float front=max(reach,frontAge);
  float roller=1.-min(smoothstep(.12*duration,duration,elapsed),
      smoothstep(.12*reach+.53*(front-reach),front,cycle-elapsed));
  // Positive current goes to the right when facing the open sea.
#ifdef JET
  // Its bubbles and streaks move with the water it is made of.
  vec2 driftFoam = jetWater.xy+vec2(alongshore,1.12)*clock;
  float inshore=0.;
#else
  // Residual bubbles follow the orbital excursion of the surface grid.
  vec2 driftFoam = rest.xz;
  float inshore=smoothstep(1.,8.,rest.y+29.);
#endif
  driftFoam-=vec2(alongshore,1.12)*clock;
  // A bore leaves its foam in threads along the way it ran. The thrown sheet has no such way: its
  // froth lies in metres from the tip, and drawn out 2.4 to 1 down the curtain it read as brushed.
#ifdef JET
  vec2 pulled=driftFoam;
  const float threadsLong=1.;
#else
  vec2 pulled=driftFoam*vec2(1.,.42);
  const float threadsLong=1.55;
#endif
  // What a pixel spans of the foam in metres, from the same smooth footprint as the ripples.
  vec2 filmX=pixelX.xz*vec2(1.,.62)-vec2(0.,.78*pixelX.y), filmY=pixelY.xz*vec2(1.,.62)-vec2(0.,.78*pixelY.y);
#ifdef JET
  filmX=dFdx(jetWater.xy); filmY=dFdy(jetWater.xy);
#endif
  // Its narrow side counts as well: at a grazing angle the longest side alone blurred foam
  // the picture still resolves across. Not more than eight to one, as the filter goes.
  float pixel=max(sqrt(length(filmX)*length(filmY)),.125*max(length(filmX),length(filmY)));
  float cap=texture2D(rockBed,uv).r*5.1-3.1;
  float gate=smoothstep(.1,.65,face), size=smoothstep(.35,2.4,H), shoal=0.;
  // Inside the simulated part of the sea the foam lies where breaking waves, falling drops
  // and eddies have carried it. Further out the same foam is estimated from the phase.
  vec2 place=(world.xz-foamFrame.xy)/foamFrame.zw+.5;
  // Over the outer 15 % of its frame the field gives way to the memory by degrees: over 5 % its lace swapped for the
  // memory's within a few metres, a seam a camera could follow along the wave.
  float simulated=smoothstep(0.,.15,min(min(place.x,place.y),min(1.-place.x,1.-place.y)));
#ifdef JET
  simulated=0.;
#endif
  vec4 left_=simulated>0. ? textureLod(foamField,place,0.) : vec4(0.);
#ifndef JET
  // The field's fresh white ends over a metre or two, as whitewater thins into the water round it: read at one point it
  // ended on the field's cells in a clean cut, ratio 1.69 and rag 0.61 px under Beliche's cream band (seam audit of
  // e3a). Over half a metre on either side, against main's own frames (007abx): the heap's underside at Arrifana RP2
  // 3.49 -> 2.88, no seam worse; not softened it was 3.92. Over a metre the Tonel tongue's foot came out a cleaner cut
  // (TP1 2.89 -> 3.18, 007abo), over 1.5 and 2 m the Tonel heap's top too (TP3 rag under 1 px). Its lace stays as it was.
  if(simulated>0.){
    vec2 r=.5/foamFrame.zw;
    left_.r=(2.*left_.r+textureLod(foamField,place+vec2(r.x,0.),0.).r+textureLod(foamField,place-vec2(r.x,0.),0.).r
      +textureLod(foamField,place+vec2(0.,r.y),0.).r+textureLod(foamField,place-vec2(0.,r.y),0.).r)/6.;
  }
#endif
  float eddy=.7, curls=.5, foam=.5, cover=0., white=.9;
  vec3 bubblesRGB=frothLit(vec3(.66,.67,.715)*fillLight*max(0.,1.-1.2*hidden),1.,directSun*(1.-shade),n.y,dot(n,sunDir));
  // Most of the sea is bare. Nothing of what follows is worked out there.
  // A wave that stands up inside the bank draws what is left of old foam up its wall.
  float drawnUp=0.;
#ifndef JET
  drawnUp=wall*(1.-smoothstep(30.,48.,-rest.y))*smoothstep(.8,1.8,H);
#endif
  bool bare=simulated>=1. && drawnUp<.02 && left_.r+left_.g<.004 && impactFoam<.01 && column>1.65 && (cap<-3.09 || edge>.499);
#ifndef JET
  for(int i=0;i<2;i++) if(wakes[i].w!=0.) {
    vec2 delta=(wakes[i].w<0. ? world.xz : rest.xy)-wakes[i].xy;
    if(dot(delta,delta)<12.3) bare=false;
  }
#endif
  // Earlier waves leave lace that lasts for minutes (gpu/surf.js). Beyond the simulated field it comes from the
  // coarse memory of the same waves (waveMaps()), with the life of a middling patch. Where the field or the memory
  // changes much from one pixel to the next, it is resolved coarsely there (coarse, below). Worked out before the bare
  // water is left out, so that every pixel of a block has it.
  float older=0.;
  vec4 kept_=vec4(0.);
#ifndef JET
  if(simulated<1.){
    vec2 memoryAt=vec2((rest.x-(${memoryRange[0].toFixed(1)}))/${(memoryRange[1]-memoryRange[0]).toFixed(1)},(${memoryRange[3].toFixed(1)}+rest.y)/${(memoryRange[3]-memoryRange[2]).toFixed(1)});
    kept_=textureLod(foamMemory,memoryAt,0.);
    older=pow(max(kept_.g,1.e-5),.2)*pow(max(kept_.b,1.e-5),.8)*smoothstep(0.,.03,min(min(memoryAt.x,memoryAt.y),min(1.-memoryAt.x,1.-memoryAt.y)));
  }
#endif
  float coarse=fwidth(older)+2.*fwidth(left_.r)+fwidth(left_.g);
#ifdef JET
#else
  // Sand in the wave (wave-pictures section 5): a powerful wave breaking over shallow sand stirs it up, and the water of
  // its curl, of the lip's landing and of its first white turns tan, darkest in the curl, lighter in the shallows. Power as
  // the profile's (face squared times period: from waist high at 12 s to overhead), shallow where the still water is under
  // one to 2.4 faces deep. Only where it breaks: the curl (the lip's white share on the face), the landing, and the fresh
  // white of a bore; the water behind the wave and a wave spilling over deep water stay clear. Against the clear face
  // beside it (L* 45, a* -13, b* -2): a* -1, b* +12 at full sand, where the photos' sandy water is a* -1.7, b* 14 and the
  // thin green face a* -11.7 (the green goes, not only yellow added). The colour is the bed's sand (vec3(1.,.88,.57), the
  // same as the bed seen through the water) at the water's own brightness. The water only, before its foam: the photos'
  // white stays nearly white (below). None over rock (the same test as bare).
  float sand=sandK.x*smoothstep(8.,40.,face*face*6.2831853/max(omega,.05))*(1.-smoothstep(1.,2.4,depth/max(.3,face)))
    *(1.-smoothstep(-3.09,-2.8,cap))
    *clamp(max(max(1.3*impactFoam,1.6*crest.y*wall),max(left_.r*smoothstep(.3,.9,crest.z),
    // The whole curl under a thrown lip (the throw share), and the water a bore crossed until its sand settles (the
    // field's age 4 to 12 s), at half (sw .5): at sw 1 the curl was a dark olive patch with an edge, a stain more than
    // sandy water (phone Amado and Tonel, dL -4 to -5), and Amado's inside b* +18 (close, 1 Jan 2027). At .5 the
    // inside is b* +3 to +5 over clear water b* -5 to -10, the Porto Covo shallows' +5 (a* -5), the white b* under +8.
    sandK.y*max(wall*lipHood,smoothstep(.02,.25,left_.r+left_.g)*(1.-smoothstep(4.,12.,left_.b))))),0.,1.);
  c=mix(c,dot(c,vec3(.2126,.7152,.0722))*vec3(1.133,.997,.646)*mix(1.08,.82,wall),sand);
#endif
  if(!bare){
    // Patches of three sizes, drawn out along the way of the waves, each turned a little,
    // or old foam gathers on the square lattice of the noise.
    curls=noiseAt(mat2(.88,.47,-.47,.88)*pulled*.59);
    // The threads lean and join, or from above they stand like the teeth of a comb.
    vec2 threads_=(pulled+vec2(3.4*(noiseAt(driftFoam*.071)-.5)+1.5*(curls-.5),0.))*vec2(1.,threadsLong);
    eddy = .85*noiseAt(mat2(.96,.28,-.28,.96)*threads_*.23)+.53*noiseAt(mat2(.94,-.34,.34,.94)*threads_*.087)
      +.3*curls-.14
      +.42*(noiseAt(mat2(.61,.79,-.79,.61)*driftFoam*.031+9.)-.5);
    // Eddies shear the sheets. A horizontal projection smears foam down a steep face, so
    // measure height along the front too, including the overturning sheet.
#ifdef JET
    vec2 film=jetWater.xy;
#else
    vec2 film=driftFoam*vec2(1.,.62)-vec2(0.,world.y*.78)
      +vec2(1.1,1.5)*(vec2(curls,noiseAt(mat2(.94,.34,-.34,.94)*driftFoam*.33+40.))-.5);
#endif
    // White over a rock by the still water's depth over it at this tide: by the surface's, it lit up with every trough
    // that passed and went with every crest.
    shoal=(1.-smoothstep(.486,.499,edge))*smoothstep(-3.1,-2.45,cap)*smoothstep(-.44-.55*min(2.,face),.34,cap-tide+.5*(eddy-.65));
    c *= 1.-.36*shoal;
    float wash=0., froth=0., washYoung=0.;
    if(simulated<1.){
      // Seed the next pass with the remaining bubbles from the previous one.
      // How much a wave leaves behind follows its height: hardly a trace at half a
      // metre, torn lines at one, a carpet from about two. Larger patches also last
      // longer (Callaghan et al. 2012: whitecaps decay in 0.2 to 10 s).
      float life=mix(3.5,13.,smoothstep(.3,2.3,face));
      float residual=exp(-elapsed/life)*mix(exp(-cycle/life),1.,smoothstep(0.,.5*duration,elapsed));
      // Fresh white water follows the passing roller. In the gaps leave
      // only the cycle mean of the same exponential decay, so a passing
      // unbroken crest cannot light up a line of old foam all at once.
      float meanFoam=life*(1.-exp(-cycle/life))/cycle;
      residual=mix(meanFoam,residual,smoothstep(.04,.7,max(abs(crest.y),crest.z)));
      froth = max(crest.w*roller*max(crest.y,.84*crest.z),-crest.y);
      // White water persists on the inside after the crest passes.
      // Old bubbles collect where the water runs together: lines along the shore.
      float strand=1.-abs(2.*noiseAt(driftFoam*vec2(.02,.16)+.09*eddy)-1.);
      float gathered=mix(1.,.34+1.15*smoothstep(.45,.98,strand),(1.-smoothstep(.35,.95,residual))*(1.-smoothstep(.035,.13,pixel)));
      // A section breaks up to one place along the beach. The current carries what it
      // leaves to and fro, so older foam and its haze must not end on that straight line.
      float wander=8.*(noiseAt(mat2(.91,.41,-.41,.91)*driftFoam*.034+5.)-.5)+2.2*(curls-.5)+2.4*(noiseAt(mat2(.74,.67,-.67,.74)*driftFoam*.24+2.)-.5)+4.*(noiseAt(mat2(.80,-.60,.60,.80)*driftFoam*.105)-.5);
      // A carpet does not end in a straight cut across the beach, which shows when
      // looking along it. Its ends fray into lace, more so with age. Inshore it has spread.
      float ends=section+wander+.12-.30*clamp(eddy-.3,0.,1.)-.55*curls-min(.5,.10*elapsed)+1.5*inshore;
      float left=max(smoothstep(.0,.95,spilled.x*mix(smoothstep(-1.4,2.2,section+wander),1.,spilled.y)+.05*wander),spilled.z);
      float source=mix(sourceFoam,left,smoothstep(.03,.14,elapsed/cycle)*(1.-smoothstep(.82,.98,elapsed/cycle)));
      wash = mix(.10,1.,sqrt(size*(2.-size)))*source*smoothstep(-1.1,1.7,ends)*residual*(.42+1.12*eddy)*gathered;
      // Seconds after the bore it is still the bore's own white; then it turns to lace.
      washYoung=wash*smoothstep(.45,.9,residual);
    }
    float swash = 1.-smoothstep(.04,.28+.19*face,column+.18*(eddy-.6));
    // Swash foam comes up the beach with each bore and thins as the water runs back: at its brightest as the bore
    // arrives, then fading as the papers' foam does, tau about 4 s (one aeration, Florian, 1 Jan 2027). White by the
    // depth alone, the shallows stood white whether a bore had come or not.
    float bore=1.;
#ifdef JET
#else
    bore=.1+.9*exp(-swashAge(p)/4.);
#endif
    float runup = max(mix(.5,.71,size)*swash*bore,.55*shoal)*(.26+.73*eddy);
    // The front of a bore is under a pixel wide far off: its white is spread over as many pixels as froth changes in
    // one, two of them, as a camera blurs it.
    float fronted=froth+runup, spread=2.*fwidth(fronted);
    float amount=.93*smoothstep(.17-spread,.80+spread,fronted)*gate;
    amount=max(amount,min(.96,wash)*gate);
    // As the field draws its lace, on the age the memory gives. Lace lies on the flat water before and behind a wave:
    // on a steep face it is stretched thin and mostly gone, and the memory, read where the water rests, holds there the
    // lace of the water behind the crest. Off from a slope of 9 degrees to 27 (the shoulder's pale streaks at Zavial,
    // +1 s: tex5 3.61 to 3.39; the field off entirely 2.76; 007aay). Kept on steep faces, the beads behind Zavial's
    // crest came back (dots 0.9 -> 3.6 %), and Amado's rising wall cleared hardly less (T3, 5342 -> 5171 px; 007abk).
    float steepOff=0.;
#ifndef JET
    steepOff=smoothstep(.15,.45,length(swellNormal.xz))*smoothstep(.12,.55,H);
    amount=max(amount,min(.86,(1.-steepOff)*older*max(0.,mix(.36+.66*eddy,1.30*eddy-.06,smoothstep(.8,4.,kept_.a)))*mix(1.,.66,smoothstep(1.5,11.,kept_.a))));
#endif
    if(simulated>0.){
      // Eddies gather foam into streaks and cells over tens of seconds, not in the first one or two: lace under two
      // seconds old is drawn at .3 of what the field holds, everywhere alike (spread thin, not yet gathered), and the
      // eddies' share comes in by ten. Its cover stays under .4 until two seconds and reaches the .86 of old lace by ten.
      // Gathered at once, young lace stood as a white slab behind the bore (Amado from the desk at -3 s: 35 % of the sea
      // white, 22 % so; foam builder, 1 Jan 2027, 007aan); at .8 it lay as a carpet of broad white bands over half the
      // close foreground (Amado hp 8.3 to 8.9, live 5.7 to 5.8; .3: 5.2 to 6.1, desk 6.0, live 6.6; 007aaw).
      float gathering=smoothstep(2.,10.,left_.b);
      float fresh=smoothstep(.02,.85,left_.r*(.72+.42*eddy)), lace=left_.g*max(0.,mix(.3,mix(.36+.66*eddy,1.30*eddy-.06,smoothstep(.8,4.,left_.b)),gathering))*mix(1.,.66,smoothstep(1.5,11.,left_.b));
      // Lace that has lain a while is drawn together where the water converges: lines along the
      // shore, thinner water between them. Close by only. It gathers, it does not erase: lace lasts
      // minutes, and its thick patches already stand at the .86 that min() below allows, so a factor
      // under 1 thins them while one over 1 adds nothing there. Between the lines .9, along them up
      // to 1.4, 1.14 on average (it was .34 to 1.49, which took the far patches below the threshold).
      float laceAged=smoothstep(2.5,14.,left_.b)*(1.-smoothstep(.035,.13,pixel));
      if(laceAged>0.){
        float laceStrand=1.-abs(2.*noiseAt(driftFoam*vec2(.02,.16)+.09*eddy)-1.);
        lace*=mix(1.,.9+.5*smoothstep(.45,.98,laceStrand),laceAged);
      }
      lace*=1.-steepOff;
      amount=mix(amount,max(.93*smoothstep(.17,.80,runup)*gate,1.-(1.-.97*fresh)*(1.-min(mix(.4,.86,gathering),lace))),simulated);
    }
    // Only what the water before the wall carries is drawn up it: white is born by breaking and carried, never lit on a
    // bare wall (one aeration, Florian, 1 Jan 2027).
    amount=max(amount,.34*drawnUp*smoothstep(.55,1.05,eddy)*gate*smoothstep(.02,.25,max(left_.r+left_.g,older)));
    // What the lip throws up lands as one dense, aerated white with round edges, torn into clots only at its fringe.
    // Torn into clots all through, the water between them stood in black holes under a landing lip: a dalmatian
    // rock (barrel critic, 1 Jan 2027: 28 % of a landing blob below L* 35). It opens into lace as the field takes
    // it over, once the landing is a second or so old (impactFoam falls off from j.z 1.45 to 1.95).
    float landing=smoothstep(.25,.70,impactFoam);
    amount=max(amount,.97*smoothstep(.10,.80,impactFoam*mix(.40+.62*eddy+.55*(curls-.35),1.15,landing)));
    if(column<1.6){
      // Slope of the bed over one cell of the survey, in metres per metre.
      float cell=20.*bedFrame.w;
      vec2 fall=vec2(texture2D(bathymetry,uv+vec2(cell,0.)).r-texture2D(bathymetry,uv-vec2(cell,0.)).r,
                     texture2D(bathymetry,uv+vec2(0.,cell)).r-texture2D(bathymetry,uv-vec2(0.,cell)).r)*25.5/40.;
      Wash edgeWash=washAt(p,(1.-shoal)*(1.-smoothstep(.7,1.6,column)),-depth,length(fall));
      amount=max(amount,edgeWash.amount*edgeWash.weight);
    }
    amount=clamp(amount,0.,1.);
    // A face that rises draws what is left of old foam up it into thin streaks, sparse, and lit as froth. Drawn as if
    // it lay flat it stood on the face in grey blotches of one to three metres. Not the white water of the roller.
    float drawn=wall*(1.-smoothstep(.1,.8,max(froth,impactFoam)));
    // Where the lip has landed on the face, and wherever the froth is young and thick: a mass of bubbles standing proud
    // of the water (below). The lip's own landed froth is lit in its own way (massed, JET).
    float proud=0., heaps=0.;
#ifndef JET
    proud=landing; heaps=1.;
    amount*=1.-.45*drawn;
    film.y+=.55*drawn*world.y; filmX.y+=.55*drawn*pixelX.y; filmY.y+=.55*drawn*pixelY.y;
    // The footprint above is the smooth swell's. A broken crest stands far steeper than that: sampled as finely as the
    // swell allowed, its froth came out in diagonal strokes a pixel wide down the face (Zavial point, 1 Jan 2027 15:00,
    // the spray builder's hatching). At least the true change from one pixel to the next, then, also for the sizes below.
    vec2 trueX=dFdx(film), trueY=dFdy(film);
    if(length(trueX)>length(filmX)) filmX=trueX;
    if(length(trueY)>length(filmY)) filmY=trueY;
    pixel=max(pixel,max(sqrt(length(filmX)*length(filmY)),.125*max(length(filmX),length(filmY))));
#endif
    // How much the foam changes from one pixel to the next: the field or the memory resolved coarsely, or, far out
    // across the beach, a pixel spanning metres of eddies. The threshold that draws the froth spreads over a pixel and
    // a half of it, or far patches end in edges like cut paper. Beyond the simulated field no pixel of a block is left
    // out as bare, so the derivative holds there; inside it only the field's own counts.
    float steep=max(coarse,fwidth(amount)*(1.-smoothstep(.8,.99,simulated)));
    // A block of 2 x 2 pixels draws the froth all together where any of them has some, so that the derivative of its
    // edge below holds.
    float someOf=fwidth(step(.003,amount));
    // Fine bubbles hang in the water for many seconds and make it milky, over a wider and
    // softer area than the foam that floats on it. Blue-grey like the water: greener, it laid a
    // teal sheet over the sea behind the break.
    float milk=.42*smoothstep(.02,.75,mix(max(amount,min(1.,1.5*older)),max(amount,max(left_.r,min(1.,1.5*left_.g))),simulated))*gate*(1.-.6*drawn);
    // They scatter back what enters the water; what its surface mirrors stays. Mixed over all of it, in a face's shade
    // against a bright sky the milk stood under the water it lies in: the field's lace drew dark oily stains on Zavial's
    // face (trial c2, close -0.5 s: lace 4.6 L* under the water beside it, where main's is 26 over; foam builder,
    // 1 Jan 2027, 007aar: no term of the froth's own moved them).
    vec3 milkC=vec3(.345,.40,.44)*(.72*fillLight+.38*sunLight*directSun*(1.-shade));
#ifdef JET
    c=mix(c,max(c,milkC),milk);
#else
    // Added to the light from inside the water, in linear, under what its surface mirrors: mixed over all of it, or
    // raised to milkC, the milk laid one flat paint over the ripples (Florian, 1 Jan 2027: "transparency"; in photos the
    // ripples and their mirror of the sky go on through the milky water of the inside). Tinted by the water over the
    // bubbles. .45 of it keeps the inside as light as before on average.
    c=sqrt(c*c+.45*milk*(1.-fresnel)*milkC*milkC*bubbleTint(.08));
#endif
#ifdef JET
    // Bubbles in it and froth on it hide what lies behind the sheet.
    sheetOpacity=mix(sheetOpacity,1.,milk);
#endif
    if(amount>.003 || someOf>0.){
    // How much of this is young: heaped up, boiling and closed.
    float young=simulated>0. ? mix(froth,smoothstep(.10,.75,left_.r),simulated) : smoothstep(.1,.8,froth);
    young=max(young,smoothstep(.2,.8,impactFoam));
    // A fresh bore's white is as much a mass as the lip's landing, whatever fed it. Trial c2's grey-violet sheet on
    // Zavial's face was young froth (over .5) fed by the landing's drops, where the landing itself stayed under .5. In
    // the wave's shade only: in the sun young froth keeps its creases (shut, they took a tenth off its fine texture).
    proud=max(proud,heaps*smoothstep(.35,.75,young)*smoothstep(.10,.50,shade));
    // Fresh foam is whiter than the lace it turns into, as on the webcams: the bubbles of old lace are fewer and
    // larger, and the water shows between them. Lace is .8 as bright (Amado and Arrifana through a set: the inside foam's
    // median L* 69 to 76 against 72 to 78 live, where 1 gave 78 to 82).
    float fresher=max(max(young,smoothstep(.1,.6,washYoung)),smoothstep(.17,.8,runup));
    vec3 sizes=1.-smoothstep(vec3(.50,.13,.035),vec3(1.8,.45,.12),vec3(pixel));
    float rim=.035+.13*smoothstep(.01,.5,pixel), resolves=1.-smoothstep(.45,1.6,pixel);
    float sheet=patchOf(film*.061,0.);
    Froth f=frothAt(film,sheet,filmX,filmY,amount,young,sizes,rim);
    // Its edge spreads over two pixels, as far as it changes from one pixel to the next: enough not to alias, and the
    // cells stay crisp patches, thick in their centres and thin at their edges, with dark water between. Over seven
    // pixels, lace at .5 stood as a uniform grey veil over the inside, its brightest twentieth at L* 63 to 66 against
    // 77 to 79 on main (foam builder, Amado phone at 0 and -2 s, 1 Jan 2027). On a wall still over seven: froth drawn
    // up a face is streaks, and crisp there it doubled the hatching on Zavial's broken crest. Where a pixel of the block
    // was left out above the derivative is nothing to go by: there the field's own.
    float across=fwidth(f.over);
    across=across<3. ? across : 0.;
    float feather=clamp(max(mix(1.,3.5,wall)*across,.75*(1.+2.*rim)*steep),rim,1.5);
    // The same share of the water stays covered: none where there is no foam, all of it where it is whole.
    // Young froth, heaped and boiling, is thick all through: no water through its thin patches.
    cover=smoothstep(-feather,feather,f.over+(2.*amount-1.)*(feather-rim))*mix(.78,1.,max(f.thick,young));
    // Lace cells under about two pixels across cannot be drawn: thresholded per pixel they alias into single-pixel specks
    // and steps. Seen from that far, lace is the grey of the share it covers. Where the pattern changes by more than about
    // half its range from one pixel to the next, blend to that share, except where a pixel of the block was left out and
    // the derivative means nothing (foam builder, 1 Jan 2027).
    float tiny=smoothstep(.5,1.5,fwidth(f.over))*(1.-step(.001,someOf));
    cover=mix(cover,amount*mix(.78,1.,max(f.thick,young)),tiny);
    // Where a lip has just landed the froth is whole: no lace between, its edge that of the amount, round.
    cover=mix(cover,max(cover,smoothstep(.45-steep,.85+steep,amount)),landing);
    // Young froth with little of it on the face, where the roller over it is weak or gone, is thinner white, not
    // lace on the dark water: holes down to the face under it stood in sharp dark specks beside the roller (Tonel
    // close, 16:30, 1 Jan 2027: young .8 to .9, amount .42 to .55, cover .07 in the holes and .83 between). On the
    // face only: on the flat behind the bore the same young froth at .3 to .6 is the carpet the photos do not show
    // (foam builder, Amado from the desk: 49 to 62 % white against 20 to 34 %). At .60 of it, the lace still stood
    // on grey beside the roller (same view, r9j).
    cover=max(cover,.80*young*smoothstep(.20,.50,amount)*smoothstep(.10,.45,wall));
    foam=.25+.5*f.lump;
    vec2 rise=vec2(0.);
    // No lumps lit on a wall: froth drawn up a face is stretched across it, and its lumps' light and shade stood as the
    // hatching on Zavial's broken crest (the edge steps in its box at 1.5 s 182, 40 without them; 217 and 158 at 1 s,
    // 166 and 123 at 2 s; foam builder, 1 Jan 2027, 007aao). Elsewhere it changes nothing seen.
    float near_=(1.-smoothstep(.10,.42,pixel))*(1.-wall);
    if(near_>0. && f.over>-.25){
      // Difference the tile, as screen derivatives leave 2 x 2 pixel blocks.
      float apart=max(.035,pixel);
      rise=vec2(frothAt(film+vec2(apart,0.),sheet,filmX,filmY,amount,young,sizes,rim).height,
                frothAt(film+vec2(0.,apart),sheet,filmX,filmY,amount,young,sizes,rim).height)-f.height;
      rise*=near_/apart;
    }
    // Froth heaps up, it has no walls.
    rise/=1.+1.3*length(rise);
    vec3 foamN=normalize(n-rise.x*vec3(1.,0.,0.)-rise.y*vec3(0.,-n.z,n.y));
    float litFoam=directSun*(1.-shade);
    // The face's landed and young mass is lit as the heap it is, not as a film on the face: in shade turned .65 of the
    // way to the light as the lip's landed froth, its creases shut, all its sky (it stands proud of the wall that hides
    // the sky from the face's foot), and in the face's own shade as every mass of froth (massedLight() below). Lit as
    // the face, in the wave's shade on a backlit face, it stood at L* 38, b* -9, h 266, .19 of the lit white (trial c2:
    // close Zavial -1.5 s, phone and desk; barrel critic, 1 Jan 2027; real: L* 65 to 94, neutral, .85 to .95 of the lit
    // side). In the sun nothing moves (lit froth within .1 L*: the normal turns in shade only).
    vec3 toLight=foamN+.65*proud*shade*(normalize(sunDir+vec3(0.,1.3,0.))-n);
    foamN=dot(toLight,toLight)>1.e-8 ? normalize(toLight) : foamN;
#ifdef JET
    foamN.y=abs(foamN.y);
    // Landed and white, it is lit as the heap beside it: a mass of bubbles lit by what its sunlit side takes in, as if
    // turned .65 of the way to the light, its lumps keeping their own slope (white water r9u). Lit as an opaque shell it
    // stood as a smooth grey dome, L* 55 beside the heap's 85 (lead, 1 Jan 2027: Zavial close, -1.5 s).
    foamN=normalize(foamN+.65*massed*(normalize(sunDir+vec3(0.,1.3,0.))-n));
#endif
    // The creases between the lumps see little of the sky, the more the higher they are heaped.
    float open=mix(1.,smoothstep(.10,.62,f.lump),(.55+.40*young)*near_);
    // Fresh white water is turbulent and lumpy, billows and shaded hollows of .5 to 2 m, not an even slab: its relief,
    // billows 1.4 m wide, tilts the light it is lit by and its hollows get less of it, on the face and the flat alike,
    // as long as a billow spans a pixel or two. As lumpy as the white water of the reference photos and no more: their
    // sunlit white water L* sd 2.7 to 6.0 in 150 by 60 px (median 5.0), tex5 .4 to 2.1. Close Amado's cream sheet at
    // -1.5 s: sd 2.6 -> 5.1, tex5 1.0 -> 2.4 (twice as high, sd 7.1, tex5 3.3: lumpier than the photos; 007abj).
#ifdef JET
#else
    float billowed=.9*fresher*(1.-smoothstep(.32,.63,pixel));
    if(billowed>0.){
      vec2 q=film/1.4;
      float h0=.65*noiseAt(q)+.35*noiseAt(2.1*q+vec2(37.,11.));
      float hx=.65*noiseAt(q+vec2(.2,0.))+.35*noiseAt(2.1*(q+vec2(.2,0.))+vec2(37.,11.));
      float hy=.65*noiseAt(q+vec2(0.,.2))+.35*noiseAt(2.1*(q+vec2(0.,.2))+vec2(37.,11.));
      vec2 tilt=billowed*vec2(hx-h0,hy-h0)/.28;
      tilt/=1.+.8*length(tilt);
      vec3 billow=foamN-tilt.x*vec3(1.,0.,0.)-tilt.y*vec3(0.,-n.z,n.y);
      foamN=dot(billow,billow)>1.e-8 ? normalize(billow) : foamN;
      open*=1.-.4*(1.-smoothstep(.30,.70,h0))*smoothstep(0.,.2,billowed);
    }
#endif
    // Where a lip has landed, and where the thrown sheet has whitened, it is the heap's froth: its folds no
    // darker than the heap's (.80 and up), or it stood in dark specks beside it.
    open=mix(open,.80+.20*open,smoothstep(.30,.80,impactFoam));
    // Just landed it is light scattered many times: its creases at .9 of the lit side and more.
    open=mix(open,.90+.10*open,landing);
    open=mix(open,1.,proud);
    vec3 fill=mix(1.17,.97,directSun)*frothFill(foamN,sunDir,open)*fillLight*max(0.,1.-1.2*hidden*(1.-proud));
#ifdef JET
    // In the shadow of the wave or of the lip, a mass of froth keeps some of the sun, as the heap and the landed froth
    // on the face do (massedLight(), white water, 1 Jan 2027): at 0, only the fill lit the landed curtain, its shade
    // side .53 of its lit side against the heap's .64. Glassy water is lit through and from both sides; where the sheet
    // has torn into froth it is froth, lit as the heap beside it: held at half the sun it stood greyer than the roller.
    // Torn froth in flight is froth as well, a mass by as much air as it holds (one aeration, one light): taking the
    // shadow in full, the fraying curtain in the wave's shade stood as grey panes beside the bright heap (close Zavial
    // -0.5 s: half the box grey, gone with the flying froth taken out, 007aan2).
    float aerated=1.-smoothstep(.35,.98,jetWater.w);
    litFoam=massedLight(fill,directSun,shade,max(max(massed,proud),aerated))*mix(.55,1.,1.-smoothstep(.35,.70,jetWater.w));
#else
    litFoam=mix(litFoam,massedLight(fill,directSun,shade,proud),proud);
#endif
    bubblesRGB=frothLit(fill,open,litFoam,foamN.y,dot(foamN,sunDir));
#ifdef JET
    // Torn water a few centimetres thick is a thin slab of froth, and the sun behind it comes through: some
    // 1/(1+d/2l*) of what falls on its far side, with l* about a centimetre (diffusion through a slab), spread to
    // all sides. Lit from the eye's side alone, the lip's froth against the sun stood grey, L* 50 over the sea's
    // foam at 58 (Zavial 15:00, 1 Jan 2027), where in photos against the sun it glows (6014, 10339). Its lumps are
    // thicker than the strands between them and let less through: against the sun froth shows its build, where the
    // same light everywhere made a smooth white shell of it (007ar).
    // Froth is matte and lumpy: its clumps shade the hollows between them, and against the sun the thick ones let
    // less through than the thin strands. Lit by the smooth sheet's normal alone, it stood as a glossy white shell
    // (lead, 1 Jan 2027); lumps face every way, so the sun behind reaches about half of their far sides.
    // Landed, its lumps are the billows it breaks into, not speckle.
    bubblesRGB*=.7+.4*smoothstep(.2,.8,mix(jetClumps,billows,massed));
    float frothThrough=1./(1.+jetWater.z*(.3+1.4*f.lump)*(.6+.8*jetClumps)/.02);
    float backLit=smoothstep(-.15,.25,-dot(n,sunDir))*mix(.5,max(0.,-dot(n,sunDir)),.4);
    bubblesRGB=sqrt(bubblesRGB*bubblesRGB+sceneTint[11].y*lipSun*backLit*frothThrough*sunLight*sunLight);
#endif
    // In shade the blue of the sky is left, scattered on by the foam around.
#ifdef JET
    // Not where it is a mass of bubbles: its shade keeps the light's own hue, as the heap's (white water r9u).
    bubblesRGB*=mix(vec3(1.),vec3(1.02,1.05,1.11),diffuseShade*(1.-massed));
#else
    bubblesRGB*=mix(vec3(1.),vec3(1.02,1.05,1.11),diffuseShade*(1.-proud));
#endif
    white=mix(.90+.12*f.grain,.97+.03*f.grain,max(landing,young));
#ifdef JET
    // Thin froth passes on the colour of the water under it. Just landed, or young, it is thick all through: the
    // white of a fresh bore from the sand is even, L* 65 to 94 and tex5 0.5 to 1.4 (barrel critic, 1 Jan 2027).
    bubblesRGB*=mix(vec3(.79,.825,.87),vec3(1.),max(mix(.65,f.thick,resolves),max(landing,young)));
#else
    // Foam is water with air in it (one-body.md). dense: 1 where it is fresh and thick and hides the water, toward 0
    // in old lace and at the thin margins of its cells, where the water shows through it (Lorenz and Florian, 1 Jan
    // 2027: "foam lets some water show through: thin and old most, fresh thick least"). Seen from afar a pixel holds
    // thick and thin alike.
    float fresh=max(max(landing,proud),smoothstep(.2,.8,max(young,fresher))), dense=mix(mix(.75,f.thick,resolves),1.,fresh);
    // The colour of wet froth is the water's own, lifted by the air in it: white for dry fresh froth, turquoise-grey
    // for wet old lace, whose light has gone further through water between its bubbles (bubbleTint). The fixed
    // blue-grey it had took the same hue in every light, cream and lime under a low sun (Beliche lace b* +9.5).
    bubblesRGB*=sqrt(bubbleTint(mix(.15,.01,dense)))*mix(.90,1.,dense);
#endif
    // Bubbles are wet, but froth is no mirror: seen flat a little of the sky, never more than .08.
    // Up to .42 of it, with a broad lobe of the sun on top, made a satin of the foam.
    bubblesRGB=mix(bubblesRGB,bounce,min(.08,fresnel*mix(.42,.16,young)));
    // The sun glints only off single bubbles: a few points, where they are resolved. Each is a
    // little sphere with a point toward the sun whichever way the froth faces, so the lobe is wide.
    float glint=max(0.,dot(foamN,bisector));
    glint*=glint;
    bubblesRGB+=litFoam*sunLight*vec3(.34,.32,.29)*smoothstep(.80,.95,f.grain)*near_*glint*glint;
    // Round every sheet hang bubbles that have not come up, a grey veil without an edge. Close by it
    // follows the sheets alone: along the walls of the finer lace it drew thin grey outlines round each
    // patch on a steep face. Where those walls are under a pixel it follows the over of every size,
    // as a glow through aged lace.
    float veiled=mix(f.sheets,f.over,smoothstep(.035,.13,pixel));
    float veil=.55*smoothstep(-.42,.02,veiled)*smoothstep(0.,.3,amount)*resolves*(1.-drawn);
#ifdef JET
    c=mix(c,bubblesRGB*vec3(.645,.69,.73),veil);
#else
    // Light those bubbles send back up, added under the surface's own mirror as the milk above: mixed over it, the veil
    // stood round every patch as a flat grey halo with no ripples in it. .65 of it keeps its light as before on average.
    vec3 veilC=bubblesRGB*.69;
    c=sqrt(c*c+.65*veil*(1.-fresnel)*veilC*veilC*bubbleTint(.1));
#endif
    // The sheet stands in the way of the sky and the sun for the water beside it.
    c*=1.-.24*clamp(dot(rise,sunDir.xz)*1.6,0.,1.)*litFoam*(1.-cover);
    cover=mix(amount*mix(.82,.98,amount),cover,resolves);
    // Landed on the face it is a dense mass of bubbles, whole, near or far: at the amount of about .5 that most of a
    // landing has, it was drawn as lace at half cover, the water through its holes (trial c2, close Zavial -1.5 s: a
    // third of the landing at L* 20 to 30, a see-through grey-violet sheet; barrel critic and foam builder, 1 Jan 2027).
    cover=mix(cover,1.,proud);
    // On a face, never darker than the water it lies on. Old lace is .8 as bright as fresh foam only at its thin
    // edges, where the water shows between its bubbles: in its cells' thick centres it is as white as the heap's froth.
    // At .8 all through, with the thin froth's tint, the lace of the phone's foreground stood as a grey veil, its
    // brightest twentieth at L* 50 to 66 against 77 to 79 on main (foam builder, 1 Jan 2027, Amado 16:30).
    vec3 lit=bubblesRGB*white*mix(.8,1.,max(fresher,f.thick));
    // Seen against the sun, foam takes the colour of the light that comes through it and goes round in it, not the
    // sky's: at Zavial close, 15:00 on 1 Jan 2027, the backlit foam on the face stood blue-violet, L* 50, b* -7 to -10,
    // hue 266, where in photos foam is near-neutral, b* -6 to +5 (harsh critic on trial b; lead, 1 Jan 2027). So too
    // where it lies in the wave's shade or turned from the sun, lit by the sunlit foam round it as much as by the sky:
    // seen against the sun alone it moved b* -7.0 to -5.5 there (r9x). .70 of its hue goes; the rest, for the water
    // under thin froth and the sky, stays. The light through it is the sun's after many scatterings, near white: with
    // .35 of the sun's hue, Beliche's backlit band at noon stood cream, b* +8.7 (seam audit of e3a, target -3 to +4);
    // .15: +6.8, the plate +5.1 -> +2.9 (007abl).
    float against=directSun*max(smoothstep(.05,.55,-dot(v,sunDir)),max(shade,1.-smoothstep(-.30,.10,dot(foamN,sunDir))));
    vec3 sunHue=sceneTint[5]/max(.001,dot(sceneTint[5],vec3(.2126,.7152,.0722)));
    lit=mix(lit,dot(lit,vec3(.2126,.7152,.0722))*mix(vec3(1.),sunHue,.15),.70*against);
#ifndef JET
    // How much of the water a patch hides: all of it where the froth is fresh and thick; old lace some .88 in the cores
    // of its cells and .35 at their thin margins, and between its bubbles less still, so that the water's ripples and
    // colour go on under it (Lorenz, 1 Jan 2027). Reflectance falls from about .5 in fresh foam to .2 in thin (Dierssen
    // 2019; Koepke 1984: it fades faster than the area). Close by, where a pixel holds a cell's rim, under .04 m, to
    // none from .12 m: further off a pixel sees the lace's cores, and hiding less there took the lace's contrast from
    // the sea round the heap (seam gate: the heap's underside at Arrifana, RD2 1.3 to 4.0 against the water's own, at
    // .8 up to .25 m on 007fa and at .06 to .25 m on 007fb).
    float hides=mix(mix(.35,.88,f.thick)*mix(1.,.55+.9*f.grain,(1.-f.thick)*near_),1.,fresh);
    cover*=mix(1.,hides,1.-smoothstep(.04,.12,pixel));
#endif
    c=mix(c,mix(lit,max(lit,c),drawn),cover);
#ifdef JET
    sheetOpacity=1.-(1.-sheetOpacity)*(1.-veil)*(1.-cover);
#endif
    }
  }
#ifdef JET
#else
  // Its foam only greys a little toward the sand: in the photos white water over L* 80 is b* +4 where the water under
  // L* 45 is +11 (the brown backwash, the sand-filled lip on the beach). Tinted over its foam, the whole inside was tan
  // (sd 1, close Amado, 1 Jan 2027: b* +23), no longer white.
  c=mix(c,dot(c,vec3(.2126,.7152,.0722))*vec3(1.133,.997,.646),.2*sand*cover);
#endif
#ifndef JET
  // Work in the board's undisplaced coordinates so both rails follow
  // the moving face, even where it folds over in world space.
  vec2 restX=dFdx(rest.xy), restY=dFdy(rest.xy);
  if (r<150.) for(int i=0;i<2;i++) {
    vec4 w=wakes[i];
    vec2 delta=(w.w<0. ? world.xz : rest.xy)-w.xy;
    if(w.w<0. && dot(delta,delta)<2.25) {
      // The board trail has ended. Spread a short-lived aerated patch
      // under the falling surfer, using the same bubble field as the lip.
      float t=-w.w;
      float radius=.19+.79*t+.46*(foam-.5)+.23*(eddy-.7);
      float impact=1.-smoothstep(radius-.11,radius+.2,length(delta));
      float fizz=smoothstep(.21,.65,foam+.28*eddy-.14);
      float wet=smoothstep(0.,.11,t)*(1.-smoothstep(.22,.89,t))*(1.-smoothstep(65.,150.,r));
      c=mix(c,bubblesRGB*white,wet*impact*fizz);
    }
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
      // The track is torn bubbles, drawn out along the way the board went.
      vec2 track=vec2(dot(delta,vec2(axis.y,-axis.x)),aft-.8*clock);
      vec4 torn=foamAt(track*vec2(3.1,1.2),vec2(3.1*dot(restX,vec2(axis.y,-axis.x)),-1.2*dot(restX,axis)),vec2(3.1*dot(restY,vec2(axis.y,-axis.x)),-1.2*dot(restY,axis)),clamp(.80*wet*trail*max(rail,1.2*churn),0.,.86),5.4*pixel);
      c=mix(c,bubblesRGB*(.80+.2*torn.z),torn.x);
    }
  }
#endif
  // Froth in the shade has the light of the sky alone already (frothLit()).
  c*=1.-.03*diffuseShade;
  c*=1.-contactShade*(1.-.55*cover);
  // The land draws the last film itself, as water over sand.
  float alpha=mix(smoothstep(.03,.34,column),1.,shoal);
#ifndef JET
  // What the thin water lets through is the light it does not mirror: its mirror stays. Faded whole over shallow
  // water, a swell's top seen aslant let the cliff's foot far behind it show through (cinema critic, 1 Jan 2027,
  // phone-03), where at that angle water mirrors most of the sky.
  alpha=1.-(1.-clamp(fresnel,0.,1.))*(1.-alpha);
#endif
#ifdef JET
  // Torn water hangs together in strands along the stream until they part as well. As finely along
  // the stream as when they were laid out by rows, about 12 cm apart.
  vec2 rim=jetWater.xy*vec2(1.,2.5);
  // Each octave of the strands gives way to its mean as it nears a pixel: thresholded below, a strand finer than a
  // pixel was drawn as 1 px white specks along the lip's lower edge, steps of 20 to 50 L* (lip builder, Amado phone
  // at DPR 3, 1 Jan 2027: 69 px on the face, 163 at the foam ball).
  vec2 rimX=dFdx(rim), rimY=dFdy(rim);
  // Two octaves: a third, 27 by 11 per metre, was finer than a pixel everywhere but in the closest views, and left out
  // it moved no box of the seam gate (007aan8, 30 views).
  vec2 strandPx=vec2(max(length(rimX*vec2(3.1,.9)),length(rimY*vec2(3.1,.9))),max(length(rimX*vec2(9.,2.6)),length(rimY*vec2(9.,2.6))));
  vec2 strandKept=1.-smoothstep(vec2(.25),vec2(.6),strandPx);
  float strands=.09+.50*mix(.5,noiseAt(rim*vec2(3.1,.9)),strandKept.x)+.32*mix(.5,noiseAt(rim*vec2(9.,2.6)+4.),strandKept.y);
  // The leading rim frays into fingers some .4 m apart (Longuet-Higgins 1995), each of its own length, with clear
  // sheet between them; at the sheet's ends along the crest, where it has only just left the crest, it is clean
  // still. A white rim the same all along drew a contour round the sheet (lead, 1 Jan 2027: at Amado 27% of the
  // columns at the rim 5 to 16 L* over both sides).
  float crestPx=fwidth(jetWater.x), streamPx=max(fwidth(jetWater.y),1.e-4);
  float fingerLine=.7*noiseAt(vec2(jetWater.x*2.5,17.5))+.3*mix(.5,noiseAt(vec2(jetWater.x*6.1,23.5)),1.-smoothstep(.25,.6,6.1*crestPx));
  // Every edge between white and the dark behind spreads over three pixels at least: at a contrast of 40 L*, no step
  // over 20 L* a pixel (lip builder, 1 Jan 2027; smoothstep rises 1.5 times its mean slope).
  float fingerEdge=max(.08,1.5*fwidth(fingerLine));
  float fingers=smoothstep(.54-fingerEdge,.54+fingerEdge,fingerLine);
  float young=smoothstep(.4,1.9,jetHere), rimWhite=mix(1.,fingers,smoothstep(.78,.9,jetU))*young;
  float hold=jetWater.w*(1.-.55*fingers*smoothstep(.84,1.,jetU));
  // Where it is tearing, it tears clump by clump: the froth's edge is ragged, no smooth dome.
  hold=clamp(hold+.35*(jetClumps-.5)*(1.-abs(2.*jetWater.w-1.)),0.,1.);
  float holding=hold-.95*strands, holdingPx=fwidth(holding);
  float strung=smoothstep(-max(.10,1.5*holdingPx),max(.10,1.5*holdingPx),holding);
  // Torn water is aerated, white, never a window onto the dark behind (photographer, round 2: black cracks across
  // the lip). Where the sheet has come apart, at its rim and round each tear, what still hangs together is froth,
  // and in the gaps its drops hang as a white mist that thins out only deep inside a wide one.
  float frayWidth=max(.25,1.5*fwidth(hold));
  float frayed=1.-smoothstep(.7-frayWidth,.7+frayWidth,hold);
  // Each strand has a white rim some .1 m wide. Where the white has climbed the curtain from the landing line, or
  // the sheet has landed or splashes up (impactFoam), the torn water is a dense froth (critics, 31 Dec 2026:
  // black holes torn into the landing lip).
  float rimmed=.92*(1.-smoothstep(0.,.35,.95*strands-hold)), dense=smoothstep(.3,.8,impactFoam);
  // Its white rim is a pixel and a half wide at least, where the strands change faster than that.
  rimmed=.92*(1.-smoothstep(0.,max(.35,3.*holdingPx),-holding));
  float tornWhite=frayed*max(strung,mix(rimmed,.86+.14*strands,dense));
  // At the rim only the fingers are white, between them the sheet thins out clear; the froth of a landing stays.
  tornWhite=max(tornWhite*rimWhite,frayed*dense*(.86+.14*strands));
  // Landed, the dense froth is white all through, whole or torn. As it ages it thins between its billows, where the
  // face shows through it (foam lets the water show through, old and thin most: Lorenz, 1 Jan 2027).
  tornWhite=max(tornWhite,landedMass*(.9+.1*strands)*(1.-.4*aged*(1.-smoothstep(.2,.7,billows))));
  // The flying tip tears into a white fringe (lead and the critic at Tonel, 31 Dec 2026): in photos its last .05 H
  // (.02 to .08) down the throw is white, L* 70 to 75 (critic, 1 Jan 2027), ragged along the crest, froth over
  // strands of drops that end in nothing.
  float fringe=max(.05,max(.5,H)*(.025+.05*noiseAt(vec2(jetWater.x*1.7,5.))+.015*(strands-.5)));
  // Where its clumps thin out the tip has torn back by up to half a metre, and the white fringe runs along the torn
  // edge: seen along the crest, fingers a few centimetres long made no rough edge at all (007az).
  float tornBack=.45*(1.-smoothstep(.35,.6,jetClumps))*young;
  // Narrower than three pixels down the stream, the fringe is spread over three at the white it has: a soft, fainter
  // line, not a row of specks (lip builder, 1 Jan 2027: no step over 20 L* a pixel from the lip at DPR 3).
  float tipWidth=max(.05,fringe*(.5+1.5*fingers)), tipSpread=max(tipWidth,3.*streamPx);
  float tipFrom=jetWater.y-tornBack;
  tipSpread=max(tipWidth,3.*fwidth(tipFrom));
  float tipTorn=(1.-smoothstep(0.,tipSpread,tipFrom))*(tipWidth/tipSpread)*max(fingers,1.-smoothstep(.3,.6,jetClumps))*young;
  tornWhite=max(tornWhite,tipTorn*(.55+.45*strands));
  // Over it the clear sheet where it holds. c is the light of the sheet itself: blended by alpha, what lies
  // behind keeps 1 - sheetOpacity of its own.
  // Torn, it is clumps of froth with tears between them, where the clear water of the sheet shows, darker, never the
  // dark behind: no smooth white shell with seams along it (lead, 1 Jan 2027). Landed froth is whole.
  float rimBand=smoothstep(.78,.9,jetU);
  // Thrown froth that has begun to land tears as well, if seldom: where it lands it is a dense froth (critics, 31 Dec
  // 2026: black holes torn into the landing lip; 007bd: dark specks along the landing line, steps of 30 to 50 L*).
  float tearUnder=.45-.2*dense;
  // Seen edge on, froth thins to half over three pixels: the outline of a white sheet against the dark sea was a raster
  // edge of 40 to 58 L* (007aal2). Not to nothing: where the sheet folds toward the eye that left a seam (007az).
  tornWhite*=mix(.5,1.,clamp(sheetFacing/max(.04,3.*fwidth(sheetFacing)),0.,1.));
  float tearEdge=max(.1,3.*fwidth(jetTears));
  float holes=frayed*(1.-rimBand)*(1.-smoothstep(tearUnder-tearEdge,tearUnder,jetTears))*(1.-landedMass);
  tornWhite*=1.-holes;
  // And where its clumps thin out it lets the darker sheet through.
  tornWhite*=mix(.75+.25*smoothstep(.2,.6,jetClumps),1.,max(aged,landedMass));
  // Between the fingers of the rim the sheet is gone: what lies behind shows, not a band of clear dark water (the
  // seam along the froth's tip in 007ax).
  float glassy=sheetOpacity*max(strung*(1.-frayed),.85*holes)*(1.-rimBand*(1.-fingers)*young);
  // Its far side shows its froth alone: the torn white, and the foam that lies on it (cover, above; where the white of
  // a landing lip was that foam, a faint seam stayed along the fold, 007ba).
  if(backSide) glassy=min(glassy,cover);
  alpha=tornWhite+glassy*(1.-tornWhite);
  if(alpha<.03 || jetHere<.02) discard;
  // Landed, it is lit as the heap: froth facing up, light scattered many times through the whole mass, its creases at
  // .92 of its lit side, its billows shading it (below). Worked out here: where the foam above had not run
  // it kept the sheet's own light and stood in dark grey shards (007aam1).
  vec3 massFill=mix(1.17,.97,directSun)*frothFill(vec3(0.,1.,0.),sunDir,.92)*fillLight;
  float massSun=massedLight(massFill,directSun,shade,1.);
  vec3 massRGB=frothLit(massFill,.92,massSun,1.,sunDir.y);
  // Its billows, a metre across, each lit on top and shaded in its crease, .76 to 1.1: at .92 to 1.02 the landed white
  // of a phone's lip stood as one smooth drift (foam look, 1 Jan 2027; photos of bores L5 71 under a mean of 79).
  bubblesRGB=mix(bubblesRGB,massRGB*(.76+.34*smoothstep(.1,.9,billows)),landedMass);
  c=(bubblesRGB*white*tornWhite+c/max(.01,sheetOpacity)*glassy*(1.-tornWhite))/alpha;
  // Its last half metre along the crest fades out: no section ends in a cut.
  alpha*=smoothstep(.02,.5,jetHere);
  // Nor along the crest: its end frays back by up to a metre, clump by clump.
  // Over .7 m at least, as the white of a heap's end thins out into the sea: over a quarter metre it stood as a cut
  // against the face, the curtain 14 to 34 per cent of the inside of the Tonel ends (seam auditor, e3a: TP2 3.44, TD2 3.55).
  float ends=.15+.9*jetClumps, endsEdge=max(.35,3.*fwidth(jetHere-ends));
  alpha*=smoothstep(ends-endsEdge,ends+endsEdge,jetHere);
  // And its torn tip in strands of drops, over three pixels at least (a white rim over the dark face in 1.5 stood in
  // steps of 20 to 50 L*).
  // In the gaps between its fingers the sheet has already ended: a ragged tip, not a line (lead, 1 Jan 2027).
  float ragged=(1.-fingers)*fringe*(.6+1.6*jetClumps)+tornBack;
  // Over three pixels of the cut itself, not of the stream alone: where the clumps tear it back the cut runs across the
  // stream and was as sharp as a pixel (Arrifana at DPR 3, 007aal2: its froth's outline in steps of 40 to 58 L*).
  float tipCut=jetWater.y-.08*(strands-.5)-ragged;
  alpha*=smoothstep(0.,max(.35*fringe,3.*fwidth(tipCut)),tipCut);
  // Where it comes down it fades out over .04 H above the face, and the landing's own white covers the join, as in
  // photos where a landing lip goes into its splash. Cut by the face's depth it ended in a straight raster edge, most of
  // the lip's steps over 20 L* a pixel at DPR 3 (Arrifana, Amado; the lead, 1 Jan 2027: per node from the lip, not by depth).
  // Dense froth does not: it lies on the face as the landing's white until it sinks (-1).
  // Over a third of the way down at least: over three pixels its edge on the face stood at 20 L* a pixel (Tonel, d2a).
  float downTo=-.9*massed;
  alpha*=smoothstep(downTo,downTo+max(mix(.04,.3,massed),4.5*fwidth(jetAbove.x)),jetAbove.x);
  // And once white it breaks up with age, as a landing lip goes into its splash: its billows part from the thinnest
  // places out, over a second, their edges soft as spray. About half holds as the tube's wall till it sinks.
  float parts=mix(-.1,.47,aged), partEdge=max(.05+.08*aged,3.*fwidth(billows));
  // Landed, the mass stays whole, and parts billow by billow as it sinks into the water and after a few seconds:
  // a ragged soft edge, not the rows of the mesh.
  parts=mix(parts,-.1+1.2*max(clamp(-jetAbove.x,0.,1.),.5*smoothstep(1.5,4.,jetAbove.y)),landedMass);
  alpha*=smoothstep(parts-partEdge,parts+partEdge,billows);
#endif
  gl_FragColor=vec4(air(c,world,1.),alpha);
}`;

// Where a control lies on the canvas, which can be docked anywhere on the page. A control that is not shown is no obstacle.
// Pictures for the 3D view. Decoded before they are handed over, off the main thread where
// the browser can, so that none of them stops a movement. `awaiting` counts the open ones.
const awaiting=new Set();
function pictures(T) {
  const loader=new T.TextureLoader(), agent=navigator.userAgent;
  // Safari and Firefox ignored or changed the options of createImageBitmap for years.
  const bitmaps=typeof createImageBitmap==='function' && location.protocol!=='file:' && /Chrom(e|ium)\//.test(agent);
  return (url,done,fail=()=>{})=>{
    const request={dropped:false};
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
        map.flipY=false;                    // the picture is turned already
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
// 20 m coastal survey, south to north, decimetres above mean sea level.
const survey = /*GRID*/null;
// Sample the same two triangles used by the ground mesh.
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
// Same cubic as contour() in the vertex shader, in metres.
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
// The same still-water position as unfolded(), before orbital motion.
function riderZ(sea,x,z) {
  return z-bendAt(sea.bay.value,sea.halfWidth.value,x);
}
// The map pin of a beach often lies between its peaks. The scene opens on
// the one most people surf (engine/beachmap.py, lineups). Translate only
// the local survey queries, never the forecast or map.
function breakFrame(spot) {
  const lateral=survey.lineups?.[spot.id]?.home;
  if (!lateral) return spot;
  const a=spot.facing*Math.PI/180;
  return {...spot,lateral,shiftE:lateral*Math.cos(a),shiftN:-lateral*Math.sin(a)};
}
// Which way a wave can be ridden there. A surfer looks at the sand: his left
// is towards +x in this scene, seen from the beach to the right.
const ways=dir=>({plus:/[LB]/i.test(dir),minus:/[RB]/i.test(dir)});
// How the people in the water spread over the peaks of a beach. The mapped
// share counts, a peak for learners empties as the waves grow and one that
// needs size fills up. The first entry is the peak in the middle of the scene.
function peaksOf(spot,face,count) {
  const {peaks=[],max=[]}=survey.lineups?.[spot.id] ?? {}, lateral=spot.lateral??0;
  const ease=(a,b)=>{ const u=Math.min(1,Math.max(0,(face-a)/(b-a))); return u*u*(3-2*u); };
  const home={x:0,spread:14,share:0,way:{plus:false,minus:false}}, all=[home];
  for (const {x:at,dir,lv,share,spread} of peaks) {
    const x=at-lateral, weight=share*(lv===3 && peaks.length>1 ? .04+.96*ease(1.1,1.9) : lv ? 1 : 1-.75*ease(max[1]??1.3,max[2]??2.4));
    if (Math.abs(x)>380) continue;                       // the waves are drawn to 400 m on either side
    if (Math.abs(x)>=48) { all.push({x,spread,share:weight,way:ways(dir)}); continue; }
    const {plus,minus}=ways(dir);
    home.share+=weight;
    home.spread=Math.max(home.spread,spread);
    home.way={plus:home.way.plus || plus,minus:home.way.minus || minus};
  }
  if (!home.share) { home.share=.5; home.way={plus:true,minus:true}; }
  // Whole people, largest remainders first. The peak in the picture is never empty.
  const total=all.reduce((sum,p)=>sum+p.share,0);
  for (const p of all) p.count=Math.floor(p.part=count*p.share/total);
  let left=count-all.reduce((sum,p)=>sum+p.count,0);
  for (const p of [...all].sort((a,b)=>b.part%1-a.part%1)) if (left-->0) p.count++;
  if (!home.count) { const most=all.reduce((a,b)=>b.count>a.count ? b : a); if (most.count) { most.count--; home.count++; } }
  return all.filter(p=>p===home || p.count);
}
// Trace a connected band of breaking water, narrowing at headlands or bars.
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
        // Reject a detached shoal with a deep channel on the shoreward side.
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
    // Anchor the middle to its actual crossing without translating the rest
    // of the bank. Keep the connected span and check the takeoff area too.
    const centre=smooth(8), original=fit(centre);
    if (!original) continue widths;
    let best=original;
    if (centre!==offset && face/.78>=.65) {
      const pinned=fit(offset);
      if (!pinned || pinned.error>=original.error || pinned.core>original.core) setArc(centre);
      else best=pinned;
    }
    // Keep smoothing within one survey cell when the nodes are far apart.
    // Refit on the same span, retaining the original if the new curve
    // loses connectivity or fits either part of the contour less well.
    if (width/8>survey.cell_m && face/.78>=.65) {
      const before=arc.slice();
      const q=samples.map((d,i)=>{
        const x=width*(i-8)/8;
        return ((crossing(x-survey.cell_m) ?? d)+2*d+(crossing(x+survey.cell_m) ?? d))/4;
      });
      const updated=fit(offset,i=>q[i]);
      if(!updated || updated.error>=best.error || updated.core>best.core) arc.set(before);
    }
    // A cliff on one side must not freeze the opposite end of the bay.
    // Stop at a detached shoal, steep jump or the limit of the profiles.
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
// Without a connected contour use the closest crossing on the centre
// transect. A deep marker can put the breaking point shoreward of it.
function offshoreDistance(spot, tide, face) {
  const angle=spot.facing*Math.PI/180, depth=Math.max(.65,face/.78);
  const east=Math.sin(angle), north=Math.cos(angle);
  const gap=d=>tide-groundAt(spot,d*east,d*north)-depth;
  let previous=gap(0);
  const step=previous<0 ? 2 : -2;
  for (let d=step;Math.abs(d)<(survey.n-1)*survey.cell_m/2;d+=step) {
    const current=gap(d);
    if (previous===0) return d-step;
    if (current*previous<=0) return d-step*current/(current-previous);
    previous=current;
  }
  return 0;
}
// Refine exposed cliff faces between survey samples. Each shared edge has
// one midpoint, so adjacent triangles agree even at a change of resolution.
function* refineCliffs(vertices,indices,step,n,samples,fine,schist) {
  // Sparse LiDAR midpoints on dry edges. Summing the endpoint indices
  // in each axis gives the midpoint on the half-step grid.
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
  const edges=new Map(), surveyed=new Set();
  function midpoint(a,b) {
    if (Math.max(y(a),y(b))<2 || slope[a]+slope[b]<.68) return 0;
    const key=Math.min(a,b)*1000000+Math.max(a,b);
    let m=edges.get(key);
    if (m===undefined) {
      m=slope.length;
      edges.set(key,m);
      const x=.5*(vertices[3*a]+vertices[3*b]), z=.5*(vertices[3*a+2]+vertices[3*b+2]);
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
      // Vary relief across joints and beds. Original elevations and the
      // shore remain fixed. This detail is illustrative below survey scale.
      const seam=Math.sin(x*.61+z*.41+h*.09)*Math.cos(x*.15-z*.31)+.5*Math.sin(h*1.6-x*.32);
      const scale=Math.min(.95,grade*.84)*Math.min(1,Math.max(0,(h-1.5)/3));
      const span=Math.hypot(vertices[3*a]-vertices[3*b],vertices[3*a+2]-vertices[3*b+2]);
      // A steep neighbour can border a level rim. The seam is bounded
      // by 1.5, so cap the relief at one third of this edge's rise.
      // Keep the original shape within reach of the 2.5 m dry limit.
      let relief=.18*span;
      if (Math.min(y(a),y(b))>=2.5+1.5*relief) relief=Math.min(relief,Math.abs(y(a)-y(b))/3);
      vertices.push(x,h+seam*scale*relief,z);
    }
    return m;
  }
  for (let pass=0;pass<(fine ? 3 : 2);pass++) {
    const triangles=pass ? indices.splice(0) : source;
    for (let i=0;i<triangles.length;i+=3) {
      if (i%2400===0) yield;
      let a=triangles[i], b=triangles[i+1], c=triangles[i+2];
      let u=midpoint(a,b), v=midpoint(b,c), w=midpoint(c,a);
      if (u && v && w) indices.push(a,u,w,u,b,v,w,v,c,u,v,w);
      else if (!u && !v && !w) indices.push(a,b,c);
      else {
        // Rotate the split edge to AB and the unsplit one to CA.
        if (u && w) [a,b,c,u,v,w]=[c,a,b,w,u,v];
        else if (!u && v) [a,b,c,u,v,w]=[b,c,a,v,w,u];
        else if (!u) [a,b,c,u,v,w]=[c,a,b,w,u,v];
        if (v) indices.push(a,u,c,u,v,c,u,b,v);
        else indices.push(a,u,c,u,b,c);
      }
    }
  }
  if (!fine) return;
  // A height grid leaves steep walls smooth. Cut gullies and ledges into
  // them sideways, up to about 1.5 m, on the added points only. Every
  // surveyed height stays where it is. The pattern is illustrative.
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

// computeVertexNormals() of three.js, in slices.
function* shadeNormals(T,geometry) {
  const p=geometry.attributes.position.array, t=geometry.index.array, n=new Float32Array(p.length);
  for (let i=0;i<t.length;i+=3) {
    if (i%15000===0) yield;
    const a=3*t[i],b=3*t[i+1],c=3*t[i+2];
    const ux=p[c]-p[b],uy=p[c+1]-p[b+1],uz=p[c+2]-p[b+2], wx=p[a]-p[b],wy=p[a+1]-p[b+1],wz=p[a+2]-p[b+2];
    const x=uy*wz-uz*wy,y=uz*wx-ux*wz,z=ux*wy-uy*wx;
    n[a]+=x;n[a+1]+=y;n[a+2]+=z; n[b]+=x;n[b+1]+=y;n[b+2]+=z; n[c]+=x;n[c+1]+=y;n[c+2]+=z;
  }
  yield;
  for (let i=0;i<n.length;i+=3) {
    const l=Math.sqrt(n[i]*n[i]+n[i+1]*n[i+1]+n[i+2]*n[i+2]) || 1;
    n[i]/=l;n[i+1]/=l;n[i+2]/=l;
  }
  geometry.setAttribute('normal',new T.BufferAttribute(n,3));
}

// Camera collision uses the finished mesh, including overhangs and stacks.
// Index projected triangles once per beach, then test only the eye's cell.
const coastHeight=(geometry,step)=>complete(indexHeights(geometry,step));
function* indexHeights(geometry,step) {
  const p=geometry.attributes.position.array, t=geometry.index.array;
  // One whole number for each cell. Text for a key took longer than the search itself.
  const cell=v=>Math.floor(v/step), named=(x,z)=>(x+4096)*8192+z+4096, bins=new Map();
  for (let i=0;i<t.length;i+=3) {
    if (i%7500===0) yield;
    const a=3*t[i], b=3*t[i+1], c=3*t[i+2];
    const right=cell(Math.max(p[a],p[b],p[c])), high=cell(Math.max(p[a+2],p[b+2],p[c+2]));
    for (let x=cell(Math.min(p[a],p[b],p[c]));x<=right;x++) {
      for (let z=cell(Math.min(p[a+2],p[b+2],p[c+2]));z<=high;z++) {
        const key=named(x,z), bin=bins.get(key);
        if (bin) bin.push(i); else bins.set(key,[i]);
      }
    }
  }
  return (x,z)=>{
    let y=-Infinity;
    const bin=bins.get(named(cell(x),cell(z)));
    if (bin) for (const i of bin) {
      const a=3*t[i], b=3*t[i+1], c=3*t[i+2];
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

// Sorts what is drawn into nx by nz cells that hold about equally much, so that the renderer can
// leave out what lies beside the picture (`cells` in gpu/renderer.js). at gives the place of a part.
function inCells(T,geometry,parts,nx,nz,at,boxed) {
  const x=new Float32Array(parts), z=new Float32Array(parts), order=Uint32Array.from({length:parts},(_,i)=>i);
  for (let i=0;i<parts;i++) [x[i],z[i]]=at(i);
  order.sort((a,b)=>x[a]-x[b]);
  geometry.cells=[];
  for (let i=0;i<nx;i++) {
    const from=Math.round(parts*i/nx), strip=order.subarray(from,Math.round(parts*(i+1)/nx)).sort((a,b)=>z[a]-z[b]);
    for (let j=0;j<nz;j++) {
      const start=Math.round(strip.length*j/nz), end=Math.round(strip.length*(j+1)/nz), box=new T.Box3();
      for (let k=start;k<end;k++) boxed(strip[k],box);
      if (end>start) geometry.cells.push({start:from+start,count:end-start,box});
    }
  }
  return order;
}
function meshInCells(T,geometry,nx,nz) {
  const index=geometry.index.array, p=geometry.attributes.position, v=new T.Vector3(), sorted=new index.constructor(index.length);
  const order=inCells(T,geometry,index.length/3,nx,nz,i=>[p.getX(index[3*i])+p.getX(index[3*i+1])+p.getX(index[3*i+2]),p.getZ(index[3*i])+p.getZ(index[3*i+1])+p.getZ(index[3*i+2])],
    (i,box)=>{ for (let k=0;k<3;k++) box.expandByPoint(v.fromBufferAttribute(p,index[3*i+k])); });
  order.forEach((from,to)=>{ for (let k=0;k<3;k++) sorted[3*to+k]=index[3*from+k]; });
  for (const cell of geometry.cells) { cell.start*=3; cell.count*=3; }
  geometry.setIndex(new T.BufferAttribute(sorted,1));
}

// A twig full of small leaves, seen from the front: how light each leaf is, how far out it sits, and where it covers.
function twig(T) {
  const n=256, data=new Uint8Array(4*n*n);
  let seed=7;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for (let j=0;j<4*n*n;j+=4) { data[j]=150; data[j+1]=110; }
  for (let k=0;k<420;k++) {
    // From the middle outwards, so that the outer leaves lie on top.
    const out=.44*Math.sqrt((k+1)/420), turn=2.39996*k+.5*random(), lean=turn+1.5*(random()-.5), x=.5+out*Math.cos(turn), y=.5+out*Math.sin(turn);
    const long=(.020+.022*random())*n, wide=long*(.34+.2*random()), light=255*(.45+.55*random()), c=Math.cos(lean), s=Math.sin(lean), r=Math.ceil(long+1);
    for (let b=-r;b<=r;b++) for (let a=-r;a<=r;a++) {
      const e=(1-Math.hypot((a*c+b*s)/long,(b*c-a*s)/wide))*wide+.5, px=Math.round(x*n)+a, py=Math.round(y*n)+b;
      if (e<=0 || px<0 || py<0 || px>=n || py>=n) continue;
      // A pale rib along the middle.
      const at=4*(py*n+px), over=Math.min(1,e), rib=Math.abs(b*c-a*s)<.6 ? 22 : 0;
      data[at]+=(Math.min(255,light+rib)-data[at])*over;
      data[at+1]+=(255*Math.min(1,out/.44)-data[at+1])*over;
      data[at+3]=Math.max(data[at+3],255*over);
    }
  }
  const map=new T.DataTexture(data,n,n,T.RGBAFormat);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=2;
  map.needsUpdate=true;
  return map;
}

// The scrub of the slopes, one crown for each bush. Places are tried at random. In the shader the
// aerial photo decides what grows there: it shows a bush as a dark spot, and gives its colour.
function* scrub(T,coast,fine) {
  const height=coast.geometry.userData.height, most=fine ? 64000 : 13000, reach=fine ? 560 : 380, at=new Float32Array(4*most);
  let seed=41, n=0;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for (let tries=0;n<most && tries<4*most;tries++) {
    if (tries%900===0) yield;
    // Denser toward the beach, where the camera is.
    const r=reach*random()**.62, turn=2*Math.PI*random(), x=r*Math.cos(turn), z=r*Math.sin(turn)-29, own=random(), y=height(x,z);
    if (!(y>3.4)) continue;
    const dx=height(x+1.6,z)-y, dz=height(x,z+1.6)-y;
    if (!(dx*dx+dz*dz<1.9)) continue;
    at.set([x,y,z,own],4*n++);
  }
  // A round crown of twigs: cards set all over a ball, most of them on its upper side, each turned its own way.
  const cards=fine ? 14 : 8, corners=[], marks=[], faces=[], c=new T.Vector3(), u=new T.Vector3(), w=new T.Vector3();
  for (let k=0;k<cards;k++) {
    const y=1-1.25*(k+.5)/cards, a=2.39996*k, r=Math.sqrt(Math.max(0,1-y*y));
    c.set(r*Math.cos(a),y,r*Math.sin(a));
    u.set(random()-.5,random()-.5,random()-.5).cross(c).normalize();
    w.crossVectors(c,u).addScaledVector(c,.9*(random()-.5)).normalize();
    for (const [p,q] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      corners.push(...[0,1,2].map(d=>.56*c.getComponent(d)+.60*(p*u.getComponent(d)+q*w.getComponent(d))));
      marks.push(.5+.5*p,.5+.5*q);
    }
    faces.push(4*k,4*k+1,4*k+2,4*k,4*k+2,4*k+3);
  }
  const geometry=new T.InstancedBufferGeometry(), v=new T.Vector3(), laid=new Float32Array(4*n);
  inCells(T,geometry,n,8,8,i=>[at[4*i],at[4*i+2]],(i,box)=>{ for (const s of [-6,6]) box.expandByPoint(v.set(at[4*i]+s,at[4*i+1]+s,at[4*i+2]+s)); })
    .forEach((from,to)=>laid.set(at.subarray(4*from,4*from+4),4*to));
  geometry.setAttribute('position',new T.Float32BufferAttribute(corners,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(marks,2));
  geometry.setIndex(faces);
  geometry.setAttribute('bush',new T.InstancedBufferAttribute(laid,4));
  geometry.instanceCount=n;
  const bushes=new T.Mesh(geometry,new T.ShaderMaterial({uniforms:{...coast.material.uniforms,sprig:{value:scrub.twig??=twig(T)}},side:T.DoubleSide,alphaToCoverage:true,vertexShader:`
      attribute vec4 bush;
      uniform sampler2D ortho;
      uniform vec4 bedFrame;
      uniform float mapped, tide;
      varying vec3 point, axis, tint, within;
      varying vec2 mark;
      varying float high;
      void main(){
        vec2 place=.5+mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(bush.xz+vec2(0.,29.))/1600.;
        vec3 seen=textureLod(ortho,place,1.).rgb, around=textureLod(ortho,place,5.).rgb;
        float light=dot(seen,vec3(.3,.59,.11)), wide=dot(around,vec3(.3,.59,.11));
        // Dark and no greyer than its surroundings: a plant. The shadow of a wall is blue.
        float grows=mapped*(1.-smoothstep(.33,.47,light))*smoothstep(-.035,.015,seen.g-seen.b)*(1.-smoothstep(.02,.09,light-wide));
        vec4 eye=viewMatrix*modelMatrix*vec4(bush.xyz,1.);
        // The darker the photo, the closer they stand, until their crowns meet.
        float size=(.36+.84*bush.w*bush.w*bush.w)*(1.+.75*(1.-smoothstep(.12,.34,light)))*smoothstep(.15,.55,grows)*(1.-smoothstep(560.,720.,-eye.z));
        gl_Position=vec4(2.,2.,2.,1.);
        point=vec3(0.); axis=vec3(0.,1.,0.); tint=vec3(0.); mark=vec2(0.); within=vec3(0.); high=0.;
        if(size<.08) return;
        float turn=bush.w*47., c=cos(turn), s=sin(turn);
        // No two alike: each leans and bulges its own way.
        vec3 lump=position*(1.+.20*sin(position.yzx*2.7+bush.w*31.)+.14*sin(position.zxy*3.9-bush.w*57.));
        lump.xz=mat2(c,s,-s,c)*lump.xz;
        vec3 wide_=vec3(1.25+.5*fract(bush.w*13.7),.62+.5*fract(bush.w*7.3),1.15);
        point=(modelMatrix*vec4(bush.xyz+size*(lump*wide_+vec3(0.,.22,0.)),1.)).xyz-vec3(0.,tide,0.);
        axis=normalize(lump/wide_);
        high=clamp(.5+.5*lump.y,0.,1.);
        within=position;
        mark=uv;
        // Grey-green rockrose, dark lentisk, yellowish broom, and here and there a dry one.
        float kind=fract(bush.w*23.1);
        vec3 photo=clamp((seen-.12)*vec3(1.13,1.12,1.06),0.,1.);
        vec3 green=mix(mix(vec3(.175,.200,.120),vec3(.235,.245,.175),smoothstep(.2,.5,kind)),vec3(.275,.265,.165),smoothstep(.66,.86,kind));
        green=mix(green,vec3(.31,.26,.19),smoothstep(.94,.97,kind));
        tint=mix(photo,green,.66)*(.82+.42*fract(bush.w*71.3));
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,fragmentShader:atmosphere+light+landLight+`
      uniform sampler2D sprig;
      varying vec3 point, axis, tint, within;
      varying vec2 mark;
      varying float high;
      void main(){
        vec4 twigs=texture2D(sprig,mark);
        // Smaller levels of the picture mix leaves and gaps. Cut them where half is leaf, so a bush keeps its
        // body far off, over about a pixel.
        float alpha=clamp((twigs.a-.38)/max(.02,fwidth(twigs.a))+.5,0.,1.);
        if(alpha<.1) discard;
        // Lit as the round crown it is part of, each leaf a little its own way.
        vec3 n=normalize(normalize(axis)+.55*vec3(twigs.r-.72,.35,.72-twigs.r));
        // Leaves pass on a tenth of the sun to their shaded side.
        float open=visibilityAt(point,normalize(axis)), direct=directSun*max(0.,.10+.90*dot(n,sunDir))*open;
        // The inside of the crown lies in the shade of the rest.
        vec3 colour=tint*mix(.34,1.10,high)*mix(1.15,1.95,smoothstep(.50,.95,length(within)))*(.62+.60*twigs.r)*mix(.72,1.,twigs.g);
        colour*=daylight((vec3(.49,.53,.59)+.24*n.y)*sceneTint[6]*mix(1.,.70+.14*n.y,sceneTint[8].x),vec3(.80,.72,.50),direct,n.y,.12,dot(n,sunDir));
        gl_FragColor=vec4(air(colour,point,1.),alpha);
      }`}));
  bushes.frustumCulled=false;
  bushes.layers.set(1);
  return bushes;
}

// North-up village imagery uses the shared OSM origin in local metres.
const villageMap=`
  uniform sampler2D town;
  uniform vec3 townFrame;
  vec3 townColour(vec3 rgb) {
    return clamp((rgb-.12)*vec3(1.13,1.12,1.06),0.,1.);
  }
  vec4 street(vec2 en) {
    vec2 d=abs(en-townFrame.xy);
    float weight=townFrame.z*(1.-smoothstep(222.,255.,max(d.x,d.y)));
    if (weight<=0.) return vec4(0.);
    vec3 col=texture2D(town,.5+(en-townFrame.xy)/512.).rgb;
    return vec4(townColour(col),weight);
  }`;

// The mapped roads of a beach in the frame of its land, as the houses in village().
function townRoads(spot) {
  const area=Object.values(survey.villages).find(v=>v.offsets[spot.id]);
  if (!area) return null;
  const [ox,oy]=area.offsets[spot.id], a=spot.facing*Math.PI/180, c=Math.cos(a), s=Math.sin(a), ways=[];
  for (const [size,...v] of area.ways) {
    if (size>-4.5) continue;
    const points=[];
    for (let j=0;j<v.length;j+=2) { const e=(v[j]-ox)*.1, n=(v[j+1]-oy)*.1; points.push({x:c*e-s*n,z:-29-s*e-c*n}); }
    if (points.some(p=>Math.hypot(p.x,p.z)<750)) ways.push({points,width:-size});
  }
  // The lane to the car park where the map of the town leaves it out.
  for (const lane of survey.access?.[spot.id]?.lanes ?? []) ways.push({points:lane.map(([x,q])=>({x,z:-29-q})),width:4.4});
  // Everywhere surfers walk or park there is no rail beside the road.
  const {walk=[],drive=[],stalls=[],lot=0}=survey.access?.[spot.id] ?? {}, open=stalls.slice(0,lot).map(([x,q])=>({x,z:-29-q,room:9}));
  for (const way of [walk,drive].filter(w=>w.length>1).map(w=>trackWay(w.map(([x,q])=>({x,z:-29-q})),3))) for (let m=0;m<=way.length;m+=1.5) open.push({...way.point(m),room:2.4});
  return {ways,open,town:area.ways.filter(w=>w[0]>0).length>80};
}
function* village(T,spot,coast,light,load,redraw) {
  const {tide,sunDir,directSun,groundDepth,groundVP,sceneTint}=light;
  // OSM x/y decimetres relative to each site's shared origin. Positive size
  // is approximate building height in m, negative size is nominal road width.
  const key=Object.keys(survey.villages).find(k=>survey.villages[k].offsets[spot.id]);
  if(!key)return;
  const area=survey.villages[key];
  const [ox,oy]=area.offsets[spot.id],a=spot.facing*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const pos=[],uv=[],col=[],ix=[],houses=[],h=coast.geometry.userData.height;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');
  ctx.translate(512,512);
  ctx.scale(1024/1600,1024/1600);
  ctx.fillStyle='black';
  ctx.fillRect(-800,-800,1600,1600);
  ctx.lineCap=ctx.lineJoin='round';

  const vertex=(x,y,z,tint,u=0,v=0,clearance=2)=>{uv.push(u,v);col.push(...tint,clearance);houses.push(house);return pos.push(x,y,z)/3-1};
  const local=(e,n)=>new T.Vector2(c*e-s*n,-29-s*e-c*n);
  const walls=new Map(), yards=[];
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
      // Align illustrated tile courses with the longest mapped wall.
      const axis=new T.Vector2();
      let start=ring.at(-1);
      for (const p of ring) {
        if (p.distanceToSquared(start)>axis.lengthSq()) axis.subVectors(p,start);
        start=p;
      }
      axis.normalize();
      const roof=top+size,base=pos.length/3;
      // Sample inside each footprint to limit road and shadow spill.
      const mid=ring.reduce((a,p)=>a.add(p),new T.Vector2()).multiplyScalar(1/ring.length);
      const drawn=area.roofs[v.join(',')], simple=drawn ? null : plainHip(ring,size,house), hip=drawn ?? simple, tile=hip?.[2];
      const roofVertex=(p,rise)=>{
        const x=.7*p.x+.3*mid.x,z=.7*p.y+.3*mid.y+29;
        // Roof vertices carry metres along and across the building.
        const u=p.x-mid.x,v=p.y-mid.y;
        const frame=[u*axis.x+v*axis.y,v*axis.x-u*axis.y,tile ? tile[0]/255 : 0];
        // A concave wing can project onto a courtyard when UVs shrink
        // towards the centroid. Use the interior tile sample where fitted.
        if(tile) return vertex(p.x,roof+rise,p.y,frame,tile[1]/255,tile[2]/255);
        return vertex(p.x,roof+rise,p.y,frame,.5+(c*x-s*z)/1600,.5-(s*x+c*z)/1600);
      };
      for(const p of ring)roofVertex(p,0);
      if(hip){
        // Baked indices start with the original wall corners, then ridge nodes.
        const [ridges,triangles]=hip;
        for(const [e,n,rise] of ridges) roofVertex(simple ? new T.Vector2(e,n) : local(e-.1*ox,n-.1*oy),rise);
        for(const j of triangles) ix.push(base+j);
        // The white chimneys of the Algarve stand a little off the ridge.
        if (size<7 && house<.7) {
          const [e,n,rise]=ridges[0], from=simple ? new T.Vector2(e,n) : local(e-.1*ox,n-.1*oy);
          const at=from.lerp(mid,.35).addScaledVector(axis,.6*(house-.3)), top=roof+rise+.75, foot=roof+.4*rise;
          const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[at.x+.26*(a*axis.x-b*axis.y),at.y+.26*(a*axis.y+b*axis.x)]);
          for (let j=0;j<4;j++) {
            const [a,b]=[corners[j],corners[(j+1)%4]], k=vertex(a[0],foot,a[1],[1,-9,0],0,5,6);
            vertex(b[0],foot,b[1],[1,-9,0],0,5,6);
            vertex(b[0],top,b[1],[1,-9,0],0,5,6);
            vertex(a[0],top,a[1],[1,-9,0],0,5,6);
            ix.push(k,k+1,k+2,k,k+2,k+3);
          }
        }
      } else for(const face of faces)ix.push(...face.map(j=>j+base));
      let prev=ring.at(-1),last=heights.at(-1);
      for(const [j,p] of ring.entries()){
        const span=p.distanceTo(prev)<1.9 ? 0 : Math.round(p.distanceTo(prev)/3.4),levels=(roof-foot+1)/3;
        // A shared grade per window lets the whole frame clear the slope.
        const grade=(last-heights[j])/Math.max(1,span);
        const bottom=[0,roof-last,grade], eave=[1,roof-last,grade];
        const i=vertex(prev.x,foot-1,prev.y,bottom,0,levels,foot-1-last);
        vertex(p.x,foot-1,p.y,bottom,span,levels,foot-1-heights[j]);
        vertex(p.x,roof,p.y,eave,span,0,roof-heights[j]);
        vertex(prev.x,roof,prev.y,eave,0,0,roof-last);
        ix.push(i,i+1,i+2,i,i+2,i+3);
        // A shared boundary is a party wall. Keep the exposed strip
        // above a lower neighbour solid even on sloping streets.
        if(span) {
          const from=v.at(2*j-2)+','+v.at(2*j-1), to=v[2*j]+','+v[2*j+1];
          const key=from<to ? from+'/'+to : to+'/'+from;
          const first=walls.get(key);
          if(first===undefined) walls.set(key,i);
          else for(const wall of [first,i]) uv[2*wall+2]=uv[2*wall+4]=0;
        }
        prev=p;last=heights[j];
      }
      ctx.beginPath();
      for(const p of ring)ctx.lineTo(p.x,p.y);
      ctx.closePath();
      ctx.strokeStyle='#00ff00';
      ctx.lineWidth=3;
      ctx.stroke();
      yards.push(ring);
    }else{
      ctx.strokeStyle='#ff0000';
      ctx.lineWidth=-size;
      ctx.beginPath();
      for(const p of ring)ctx.lineTo(p.x,p.y);
      ctx.stroke();
    }
  }
  // Round each house the ground is cleared: a yard, a terrace, a path. Blue rises from 8 m out to the wall,
  // in four strokes added up, as a blur filter is missing on older phones.
  ctx.globalCompositeOperation='lighter';
  for (const [width,blue] of [[16,48],[11,56],[6,64],[2,72]]) {
    ctx.strokeStyle=`rgb(0,0,${blue})`;
    ctx.lineWidth=width;
    for (const ring of yards) {
      ctx.beginPath();
      for(const p of ring)ctx.lineTo(p.x,p.y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation='source-over';
  const mask=new T.CanvasTexture(canvas);
  mask.flipY=false;
  coast.material.defines={LOCAL_ROADS:1};
  coast.material.uniforms.roadMask={value:mask};
  coast.material.addEventListener('dispose',()=>mask.dispose());
  const g=new T.BufferGeometry();
  g.setIndex(ix);
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('pigment',new T.Float32BufferAttribute(col,4));
  g.setAttribute('house',new T.Float32BufferAttribute(houses,1));
  const {ortho,mapped,photoSun}=coast.material.uniforms;
  const centre=area.crop;
  const [east,north]=centre??[0,0];
  const frame=new T.Vector3(east-.1*ox,north-.1*oy,0);
  const town={value:null}, townFrame={value:frame};
  Object.assign(coast.material.uniforms,{town,townFrame});
  // Load only when the eye comes close. A stale response can never
  // replace another beach's map or keep a disposed material alive.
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
  const material=new T.ShaderMaterial({extensions:{derivatives:true},side:T.DoubleSide,uniforms:{tide,sunDir,directSun,groundDepth,groundVP,sceneTint,ortho,mapped,town,townFrame,photoSun},
    vertexShader:`
      uniform float tide;
      attribute vec4 pigment;
      varying vec3 point; varying vec4 paint;
      varying vec2 wall;
      attribute float house;
      varying float whose;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz-vec3(0.,tide,0.);
        // A whole number, or its last digits differ from pixel to pixel and with them the colour drawn by lot.
        paint=pigment;wall=uv;whose=floor(house*4096.);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:atmosphere+landLight+villageMap+`
      uniform vec3 sunDir;
      uniform float directSun, mapped;
      uniform sampler2D ortho;
      uniform vec4 photoSun;
      varying vec3 point; varying vec4 paint;
      varying vec2 wall;
      varying float whose;
      vec3 woodwork(float x){ return x<.3 ? vec3(.20,.36,.55) : x<.6 ? vec3(.40,.24,.15) : x<.8 ? vec3(.18,.36,.28) : vec3(.62,.63,.62); }
      float pick(float x){ return fract(sin(x*78.233+floor(whose+.5)*.0761)*43758.5453); }
      void main(){
        vec3 n=normalize(cross(dFdx(point),dFdy(point)));
        float visible=visibilityAt(point,n);
        bool roof=abs(n.y)>.5;
        vec3 base=roof ? vec3(.71,.60,.50) : mix(vec3(.50,.48,.44),vec3(.96,.93,.86),paint.x);
        if(!roof) {
          // Whitewash, now and then a warm colour, and a painted band along the ground.
          float hue=pick(1.);
          vec3 wash=hue<.70 ? vec3(1.) : hue<.80 ? vec3(1.,.90,.70) : hue<.88 ? vec3(.99,.84,.74) : hue<.94 ? vec3(.86,.93,.98) : vec3(.93,.92,.86);
          base*=wash;
          float band=pick(2.);
          vec3 trimmed=band<.34 ? vec3(.23,.42,.66) : band<.56 ? vec3(.86,.66,.25) : band<.72 ? vec3(.55,.54,.52) : base;
          base=mix(base,trimmed,(1.-smoothstep(.50,.54,paint.a))*step(-.3,paint.a)*step(-8.,paint.g));
        }
        if(roof && (paint.z>0. || mapped>0.)) {
          float clay=1.;
          if(paint.z>0.) {
            base=mix(vec3(.75,.395,.245),townColour(vec3(paint.z,wall)),.72);
          } else {
            vec3 rgb=texture2D(ortho,wall).rgb;
            clay=smoothstep(.04,.16,rgb.r-rgb.g);
            base=mix(vec3(.82,.80,.76),vec3(.75,.395,.245),clay)*clamp(rgb.r+.10,.60,1.);
            vec4 tile=street((wall-.5)*1600.);
            base=mix(base,tile.rgb,tile.a*.72);
            // Read pixel by pixel, the photo holds the sun of its own hour on each face of the roof (photoSun,
            // as on the land). The town roofs above take one colour per house and so none of it.
            vec3 skyLit=photoSun.w*vec3(.754,1.048,1.414);
            vec3 flown=photoSun.w>0. ? clamp((skyLit+max(0.,dot(n*sign(n.y),photoSun.xyz)))/(skyLit+photoSun.y),.62,1.6) : vec3(1.);
            base/=mix(vec3(1.),flown,.8);
          }
          // Fade the ridges before they alias into broad bands.
          // Follow each hip's fall line. Keep the wall axis on flat estimates.
          vec3 frame=vec3(paint.xy,point.y);
          vec3 dx=dFdx(frame),dy=dFdy(frame);
          vec2 fall=abs(n.y)>.9999 ? vec2(0.,1.) : normalize(cross(dx,dy).xy);
          mat2 tileAxes=mat2(vec2(fall.y,-fall.x)/.22,fall/.34);
          vec2 courses=paint.xy*tileAxes;
          vec2 footprint=abs(dx.xy*tileAxes)+abs(dy.xy*tileAxes);
          vec2 detail=1.-smoothstep(vec2(.15),vec2(.48),footprint);
          vec2 tileShade=cos(6.283185*courses)*detail;
          base*=1.+clay*dot(tileShade,vec2(.105,.021));
        }
        // A wall in the shade takes back light from the street before it and a sixth of the sun from the
        // whitewash around it: in photos of these villages a white wall in shade stands at L* 55 to 65.
        // That is all of its open shade: the town takes no more of the sky (facing 1).
        vec3 lit=base*daylight((vec3(.49,.53,.59)+.24*abs(n.y))*sceneTint[6],vec3(.76,.65,.52),directSun*(visible*max(0.,dot(n,sunDir))+(roof ? 0. : .17)),n.y,.20,1.);
        // Fade the wall into contact with the sloping bed, not a flat floor.
        lit*=mix(.54,1.,smoothstep(-.15,1.8,paint.a));
        if(!roof) {
          // Keep the last storey clear of the slope. Empty foundation
          // walls on the downhill side do not need another row of windows.
          vec2 cell=fract(wall), d=abs(cell-.5), width=fwidth(wall);
          vec2 aa=clamp(.5*width,vec2(.005),vec2(.27));
          float far=max(width.x,width.y);
          float detail=1.-smoothstep(.14,.50,far);
          // Test both ends of the sill. Per-fragment clearance fades out
          // half a sash where the ground climbs across the wall.
          float clearance=paint.g+paint.b*(floor(wall.x)+.5)-.20*abs(paint.b);
          float sill=clearance-3.*(floor(wall.y)+.75);
          float row=step(.32,sill)*(1.-smoothstep(.42,.88,far));
          vec2 trim=1.-smoothstep(vec2(.201,.258)-aa,vec2(.201,.258)+aa,d);
          vec2 glazing=1.-smoothstep(vec2(.16,.216)-aa,vec2(.16,.216)+aa,d);
          float pane=glazing.x*glazing.y;
          float mullion=1.-smoothstep(.012-aa.x,.012+aa.x,d.x);
          float lintel=smoothstep(.23-aa.y,.23+aa.y,d.y);
          // Glass catches more sky as the camera approaches a grazing angle.
          vec3 view=normalize(cameraPosition-point);
          float edge=1.-abs(dot(view,n));
          vec3 glass=mix(vec3(.089,.14,.17),vec3(.48,.63,.72),.15+.72*edge*edge);
          // Recess beneath the lintel, then a narrow sill and centre rail.
          float shade=1.-smoothstep(.29,.44,cell.y);
          float sillLight=smoothstep(.7-aa.y,.7+aa.y,cell.y);
          glass*=.83+.31*cell.y-.34*detail*shade;
          vec3 surround=lit*(.77+detail*(.52*sillLight-.23*lintel*(1.-sillLight)));
          vec3 window=mix(surround,glass,pane*(1.-.8*detail*mullion));
          // Some have shutters, and in the evening somebody is at home.
          float id=floor(wall.x)+17.*floor(wall.y), shut=step(pick(id+.3),.22);
          vec3 slats=lit*mix(vec3(.30,.42,.36),vec3(.42,.30,.22),step(.5,pick(3.)))*(.8+.25*cos(75.*cell.y)*detail);
          window=mix(window,slats,shut*pane);
          float dusk=1.-smoothstep(.03,.13,sunDir.y);
          window+=vec3(1.15,.74,.36)*(1.-shut)*pane*dusk*step(pick(id+.7),.42)/max(.3,sceneTint[0].x);
          // A front door instead of one window of the lowest row.
          float door=step(clearance,3.4)*step(.32,clearance)*step(pick(id+.1),.24)*step(-8.,paint.g);
          lit=mix(lit,window,row*trim.x*trim.y*(1.-door));
          vec3 wood=woodwork(pick(id+.5));
          float leaf=(1.-smoothstep(.145-aa.x,.145+aa.x,d.x))*(1.-smoothstep(2.08,2.14,paint.a))*step(.02,paint.a);
          float frame=(1.-smoothstep(.185-aa.x,.185+aa.x,d.x))*(1.-smoothstep(2.24,2.30,paint.a))*step(.0,paint.a);
          lit=mix(lit,mix(lit*.82,lit*wood,leaf),door*frame*(1.-smoothstep(.42,.88,far)));
          // Shade beneath the eave, keeping the white rim just above it.
          float ledge=1.-smoothstep(.01,.048+aa.y,abs(wall.y-.063));
          lit*=1.+detail*(.16*(1.-smoothstep(.015,.054,wall.y))-.53*ledge);
        }
        gl_FragColor=vec4(air(lit,point,1.),1.);
      }`
  });
  const rooftop=yield* indexHeights(g,survey.cell_m);
  coast.geometry.userData.height=(x,z)=>Math.max(h(x,z),rooftop(x,z));
  const buildings=new T.Mesh(g,material);
  coast.userData.roofs=g;
  coast.add(buildings);
  const streets=yield* pavedRoads(T,coast.geometry.userData.streets,h,light);
  if (!streets) return;
  coast.add(streets);
  const paving=yield* indexHeights(streets.geometry,8), {ground}=coast.geometry.userData;
  coast.geometry.userData.ground=(x,z)=>Math.max(ground(x,z),paving(x,z));
  const asphalt=yield* indexHeights({attributes:streets.geometry.attributes,index:{array:streets.geometry.userData.asphalt}},8);
  coast.geometry.userData.paved=(x,z)=>asphalt(x,z)>-Infinity;
}
// A hipped roof for a plain house of four corners. In the towns with an aerial photo they come from the picture.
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

// Rasterize the rendered cap triangles onto the survey, once per beach.
// Encode -3.1 to 2 m in 2 cm steps, tapering contact outside each rim.
function rockContact(texture, geometry, bearing, start, cx=0, cz=-29, span=survey.cell_m*survey.n) {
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
  // Two chamfer passes spread wave contact by ~4 m per metre of relief.
  const left=Math.max(1,xMin-7),right=Math.min(n-2,xMax+7);
  const first=Math.max(1,yMin-7),last=Math.min(n-2,yMax+7);
  for(const step of [1,-1]) {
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

// The coastal LiDAR covers the summit and surrounding shoal down
// to a submerged perimeter. Values are decimetres above mean sea level.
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
  // At Agulha two inward notches fold over if pulled to the summit.
  // Fair only upper rings, retaining the original measured waterline.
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
  // Preserve the mapped waterline and summit elevations. Intermediate
  // rings approximate the profiles of the spire and the lower island.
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
      // Keep radial fissures on the walls. Carrying them across the flat
      // crown would pinch all the rim joints into a single point.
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
      // Three projections, but only those that the ground faces. Level sand takes one instead of three.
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

const rockLayers=`
        vec3 base=gl_FrontFacing ? slope : -slope;
        vec3 w=base*base;
        w*=w;
        w=(w+.0001)/(dot(w,vec3(1.))+.0003);
        vec3 macro=texture2D(grain,bed.xz/(256.*12.)).rgb;
        // Tilt the coarser joints through the darker Arrifana faces.
        vec3 ledge=grain3(vec3(bed.x-.52*schist*bed.y,bed.y,bed.z)*vec3(.34,.12,.34),w);
        vec3 chips=grain3(bed*vec3(.92,.56,.92),w);
        vec3 grit=grain3(bed*7.3,w);
        float seam=bed.y+dot(bed.xz,vec2(.09,.035))+
                   schist*(bed.x*.75-bed.z*.52)+1.08*macro.g+1.24*ledge.g+.31*chips.g+.106*grit.r;
        // Steep faces turn inside a cove. Project each bed along both
        // walls so a diagonal face cannot stretch one column of grain.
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
        // Fracture shadows run across exposed beds and break up in the talus.
        float band=smoothstep(.14,.47,strata+.28*(grit.g-.5));
        rock*=mix(.83,1.04,band)*(1.-.075*gouge-.44*wet);
        rock*=1.-stone*(.18+.22*gouge+.21*fissure+.26*(1.-smoothstep(0.,3.,point.y)))*(1.-.55*outcrop);
        rock*=1.+stone*(.29*(grit.b-.5)+.32*(chips.r-.5)+.28*(strata-.5));
`;

// The Tonel survey gives the elevation and the coarse bed to remove.
// Use the same finer shoreline for both local and regional geometry.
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
// Illustrative figures only. Start on the same surveyed shore as swash,
// and check the whole path against the rendered bed and local orthophoto.
function sandPaths(coast,photo,{edgeProfile,tide,bedFrame}) {
  // Scrubbing changes the waterline but reuses the same aerial tile.
  let pixels=photo.userData.sand;
  if (!pixels) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=320;
    const ctx=canvas.getContext('2d');
    if(!ctx) return [];
    if(!photo.flipY) { ctx.translate(0,320); ctx.scale(1,-1); }
    ctx.drawImage(photo.image,0,0,320,320);
    pixels=photo.userData.sand=ctx.getImageData(0,0,320,320).data;
  }
  const {x:c,y:s}=bedFrame.value, h=coast.geometry.userData.height;
  function dry(x,z,y) {
    if(!(y>Math.max(.65,tide.value+.60) && y<4.25)) return false;
    const u=160+Math.floor((c*x-s*(z+29))/5), v=160+Math.floor((s*x+c*(z+29))/5);
    const i=4*(v*320+u);
    // Five-metre DGT pixels. Reject vegetation, shadow and rock masks.
    return pixels[i]>153 && pixels[i+1]>130 && pixels[i]-pixels[i+2]>20 && pixels[i+3]>235;
  }
  const edge=edgeProfile.value.image.data;
  const shore=i=>(edge[i]*256+edge[i+1])/32-800;
  const paths=[];
  for(let j=0;j<110 && paths.length<sandSetbacks.length;j++) {
    const col=Math.ceil(j/2)*(j%2 ? -1 : 1), i=4*((profileSize-1)/2+col);
    if(!edge[i+2] || edge[i+2]>200 || !edge[i-2] || !edge[i+6]) continue;
    const x=col*lateralStep-coast.position.x, slope=(shore(i+4)-shore(i-4))/(2*lateralStep);
    const spacing=11+Math.min(3,paths.length);
    if(Math.abs(slope)>1 || paths.some(p=>Math.abs(p.x-x)<spacing)) continue;
    // Offset groups inland when the dry strip is wide enough.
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
  // `covered` says whether a place lies behind the card of the page. Nobody stands or walks there.
  // Whoever stands beside the picture is not drawn either, but his shadow can reach into it.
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
      // Walkers share a narrow track. On wider patches friends sit
      // facing the water or gather in a loose circle to talk.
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
            // Hold the planted foot at this stride's midpoint. Swing
            // it to the next support point over the second half-cycle.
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

// The sun in each aerial photo: azimuth and elevation in degrees, and the share of sky light beside it.
// The west coast was flown in the morning, the south in the afternoon. With these the slope explains
// 11 to 49 % less of the photo's brightness, where it is left out less than 8 % (research/lab/photo_sun.py).
const photoSun={"arrifana":[220,35,1.3],"arrifana-point":[210,35,2.0],"vale-figueira":[230,35,1.3],"carrapateira-left":[150,35,2.0],"amado":[120,50,1.3],"cordoama":[100,70,1.3],"ponta-ruiva":[100,55,2.0],"telheiro":[170,60,0.6],"beliche":[230,40,0.6],"tonel":[220,55,0.15],"mareta":[220,55,0.15],"martinhal":[190,40,0.15],"barranco":[200,35,2.0],"ingrina":[200,35,0.9],"zavial-point":[190,35,0.9],"zavial-beach":[190,35,0.9],"salema":[210,45,0.25],"cabanas-velhas":[210,35,0.25],"burgau":[210,35,0.9],"luz-beach":[200,40,0.15],"porto-de-mos":[200,35,0.25],"vau":[230,35,0.25],"praia-da-rocha":[240,50,0.15]};
function* headlands(T, spot, grain, reef, {rockBed,tide,sunDir,directSun,groundDepth,groundVP,bedFrame,sceneTint,clock,omega,k,face,incidence,rockTile,rockSlope,foamTile,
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
  // The 20 m grid smooths narrow summits. Use the rock outlines and peak
  // measurements separately, keeping the finer mapped outline at Tonel.
  const stacks=[];
  const lion=tonelStack(spot);
  for (const rock of survey.rocks[spot.id]) {
    const isLion=lion?.rock===rock;
    const outline = (isLion ? lion.outline : rock.outline).slice();
    if (outline[0].every((v,i) => v === outline.at(-1)[i])) outline.pop();
    const [east,north] = isLion ? [lion.east,lion.north] : rock.xy;
    const width = Math.max(...outline.map(([x,y]) => Math.hypot(x-east,y-north)));
    if (!reef.z && width>=5) reef.set(c*east-s*north,-29-s*east-c*north,width);
    const height = rock.top, foot = rock.foot ?? -3;
    // Remove the coarse summit underneath the detailed contour.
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
    streets={roads:yield* roadRows(mapped.ways,bare,mapped.town),town:mapped.town,open:mapped.open,size:fine ? 1.7 : 2.6};
    yield* gradeRoads(vertices,indices,streets.roads,streets.size);
  }
  const stackStart=vertices.length/3, firstRockIndex=indices.length;
  for (const {outline,east,north,height,foot,isLion,needle,grid} of stacks) {
    if (grid) {
      surveyedStack(vertices,indices,grid,(x,h,y)=>vertices.push(c*x-s*y,h,-29-s*x-c*y));
      continue;
    }
    // Trace concave rims before raising the cap. A fan to a single
    // centre can fill the sea between arms of a mapped outcrop.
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
      const clockwise=T.ShapeUtils.isClockWise(path);
      for(let i=0;i<n;i++) {
        const a=start+i,b=start+(i+1)%n;
        if (clockwise) indices.push(a,a+n,b,b,a+n,b+n);
        else indices.push(a,b,a+n,b,b+n,a+n);
      }
      const mids=new Map();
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
      continue;
    }
    raisedStack(vertices,indices,{outline,east,north,height,foot,needle},
                (x,h,y)=>vertices.push(c*x-s*y,h,-29-s*x-c*y));
  }
  // Keep the full harbour outlines where they extend beyond the 20 m grid.
  // LiDAR gives a representative crest, not the side profile.
  const quayStart=vertices.length/3, apron=[];
  for (const {ring,crest} of survey.harbour[spot.id]??[]) {
    const path=ring.map(([x,y])=>new T.Vector2(x,y));
    const first=vertices.length/3;
    const add=(p,h)=>vertices.push(c*p.x-s*p.y,h,-29-s*p.x-c*p.y);
    for(const p of path) add(p,crest);
    for(const f of T.ShapeUtils.triangulateShape(path,[])) indices.push(...f.map(i=>first+i));
    // Duplicate the rim for sharp edges and level deck normals.
    if(T.ShapeUtils.isClockWise(path)) path.reverse();
    let a=path.at(-1);
    for(const b of path){
      const i=vertices.length/3;
      add(a,crest);add(a,-6);add(b,-6);add(b,crest);
      indices.push(i,i+1,i+2,i,i+2,i+3);
      // Mark coarse cells under the perimeter as rubble armour.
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
  const stack = new Float32Array(vertices.length/3);
  // Detached outcrops also occupy the coarser ground beneath their caps.
  // Suppress the beach and dune material on the supporting cells.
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
  stack.fill(1,stackStart);
  stack.fill(2,quayStart);
  for(const i of apron) stack[i]=1;
  geometry.setAttribute('stack',new T.BufferAttribute(stack,1));
  yield;
  geometry.setIndex(indices);
  yield* shadeNormals(T,geometry);
  yield;
  rockContact(rockBed.value,geometry,bearing,firstRockIndex);
  meshInCells(T,geometry,10,10);
  yield;
  geometry.userData.streets=streets;
  // Cars, bushes and people ask for heights by the thousand. In cells a third as wide each looks
  // through a few triangles only.
  geometry.userData.ground=geometry.userData.height=yield* indexHeights(geometry,step/3);
  const scrubSteps=fine ? 12 : 7;
  // The sun of the hour when the aircraft took the photo, in the frame of this land, and the sky's share.
  const [flownAzimuth,flownAltitude,flownSky]=photoSun[spot.id] ?? [0,90,0], turn=flownAzimuth*Math.PI/180-bearing, rise=flownAltitude*Math.PI/180;
  const flown=new T.Vector4(Math.sin(turn)*Math.cos(rise),Math.sin(rise),-Math.cos(turn)*Math.cos(rise),flownSky);
  return new T.Mesh(geometry,new T.ShaderMaterial({
    extensions:{derivatives:true},side:T.DoubleSide, uniforms:{grain:{value:grain},rockTile,rockSlope,foamTile,tide,sunDir,directSun,groundDepth,groundVP,bedFrame,clock,omega,k,face,incidence,slopeTile,skySun,windVelocity,cloudBias,shoreMatrix,shoreWeight,shoreMirror,ortho:{value:null},mapped:{value:0},finely:{value:0},sceneTint,
      foreshore:{value:survey.foreshore[spot.id]},recentHigh:{value:0},photoSun:{value:flown},
      figures:{value:Array.from({length:beachCapacity},()=>new T.Vector4(0,0,0,0))},
      // Carboniferous slate and greywacke line the west coast down to Ponta Ruiva,
      // where red sandstone begins to cover them.
      slate:{value:{arrifana:1,'arrifana-point':1,'vale-figueira':1,cordoama:1,castelejo:1,'ponta-ruiva':.7}[spot.id] ?? 0},
      amado:{value:spot.id==='amado' ? 1 : 0},
      beliche:{value:spot.id==='beliche' ? 1 : 0},
      zavial:{value:spot.id.startsWith('zavial') ? 1 : 0}},
    vertexShader:`
      attribute float stack;
      uniform float tide;
      varying vec3 point, slope, bed;
      varying float feature;
      void main(){
        bed=position;
        feature=stack;
        slope=normal;
        point=(modelMatrix*vec4(position,1.)).xyz-vec3(0.,tide,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:atmosphere+light+landLight+foamShader+`
      uniform float slate, amado, beliche, zavial, mapped, finely, foreshore, recentHigh;
      uniform vec4 photoSun;
      uniform vec4 figures[${beachCapacity}];
      uniform vec4 bedFrame;
      uniform sampler2D ortho, rockTile, rockSlope, slopeTile, shoreMirror;
      uniform mat4 shoreMatrix;
      uniform float omega,k,face,shoreWeight;
      // Relief in metres, joints and stain of a bedded wall, seen square on.
      // Beds stretch the blocks along their dip: steep in the slate of the
      // west coast, nearly level in the limestone round Sagres.
      vec3 beds(vec2 wall,float dip,float fineness){
        float c=cos(dip), s=sin(dip);
        vec2 q=vec2(c*wall.x+s*wall.y,c*wall.y-s*wall.x);
        q.y+=.6*sin(.11*q.x+.07*q.y)+2.6*(texture2D(rockTile,q*.006).b-.5);
        vec3 a=texture2D(rockTile,q*vec2(.011,.026)).rgb, b=texture2D(rockTile,q*vec2(.04,.12)+.37).rgb;
        // Blocks drawn out along the bed leave thin ledges with sharp edges.
        vec3 ledge=texture2D(rockTile,q*vec2(.0045,.085)+.13).rgb, d=texture2D(rockTile,q*vec2(.17,.55)+.71).rgb;
        // Beds crop out in places and vanish under scree in others.
        float crop=smoothstep(.36,.62,a.b);
        return vec3(1.8*a.r+.6*b.r+mix(.35,1.5,crop)*ledge.r+.22*fineness*d.r,
                    mix(.42*a.r+.08,.5*ledge.r,crop)+.3*b.r+.2*mix(.5,d.r,fineness),.55*a.b+.25*ledge.b+.2*b.b);
      }
      // What rain and rockfall leave on a wall, by the distance along it and the
      // height, in metres. Water cuts gullies and ribs straight down, the beds
      // cross them at their dip and break along joints. The survey has one height
      // in 20 m and the photo sees a wall edge on, so neither can show this.
      // Relief in metres, how open the spot is to the sky, tone of the bed, joints.
      // The relief tilts the light by its slope, worked out once for every 2 x 2 pixels. What its reads keep
      // near the pixel's own size then shows as square blocks, worst in a low sun. From afar they are read
      // one or two mipmaps softer, 'soft', which costs no read more.
      // The relief of a wall, as height and as slope along q. The slopes are baked (rockSlope): taken between
      // neighbouring pixels they came out in squares of two, and as a chequerboard where a wall is seen
      // along its face and one pixel is metres deep.
      vec4 crags(vec2 q,float dip,float slaty,float fine,float soft,inout vec2 tilt,float share){
        // Pushed aside by sines: a texture stretched this far moves in jumps, each an edge in the rock.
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
        down+=vec2(along.x*c-along.y*s,along.x*s+along.y*c);
        tilt+=share*vec2(down.x*aside.x,down.y+down.x*aside.y);
        float cut=.62*gully.b+.38*gully.r, face=.55*rib.r+.45*rib.b;
        return share*vec4(7.5*cut+2.4*face+.95*thick.r+fine*(.24*thin.r+.10*chip.r),
                    smoothstep(.24,.56,cut)*.55+smoothstep(.22,.58,face)*.45,
                    .5*thick.b+.3*thin.b+.2*thick.r,
                    mix(mix(.72,1.,smoothstep(.1,.7,.5*thick.g+.3*thin.g+.2*gully.g)),min(1.,.42*thick.g+.34*thin.g+.34*chip.g),.3+.7*slaty));
      }
      ${swashLayer}
      // Bushes and tufts one metre high, as the height of their crowns, 0 to 1.
      // The sharp photo shows each of them as a dark spot.
      float crowns(vec2 q,float level){
        if(finely>.5){
          vec2 at=mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(q+vec2(0.,29.));
          return 1.-smoothstep(.27,.47,dot(textureLod(ortho,.5+at/1600.,max(0.,level-1.)).rgb,vec3(.3,.59,.11)));
        }
        float tuft=textureLod(foamTile,q*.052,level).b, stand=textureLod(foamTile,q.yx*.017+.3,max(0.,level-1.6)).b;
        return smoothstep(.41,.70,tuft+.75*(stand-.5));
      }
      // What lies in the mirror of thin water or wet sand: sky, sun and cliffs.
      vec3 mirrored(vec3 at,vec3 ray,float blur){
        ray.y=abs(ray.y)+.01;
        vec3 seen=sky(normalize(ray),0.);
        if(shoreWeight>0.){
          vec4 q=shoreMatrix*vec4(at+140.*ray,1.);
          vec2 ndc=q.xy/max(.05,q.w);
          // Rays scatter from pixel to pixel, so fix the level. Four samples
          // round off the texels of the small picture.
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
      // How deep feet have pressed the sand here, 0 to 1. One hollow in every cell, never two alike,
      // each with a raised rim.
      float hollow(vec2 q){
        vec2 i=floor(q), h=fract(sin(vec2(dot(i,vec2(127.1,311.7)),dot(i,vec2(269.5,183.3))))*43758.5453);
        vec2 f=fract(q)-.5-.16*(h-.5);
        float turn=6.2832*h.x, d=length(vec2(cos(turn)*f.x+sin(turn)*f.y,.68*(cos(turn)*f.y-sin(turn)*f.x)));
        return (1.-smoothstep(.01,.18+.05*h.y,d))*(.45+.55*h.y)-.28*smoothstep(.14,.21,d)*(1.-smoothstep(.21,.28,d));
      }
      vec2 rippled(vec2 q){ return (texture2D(slopeTile,q).rg*255.-128.)/127.; }
      // The foam tile laid without its repeat (Quilez, "Texture Repetition", technique 3): a slow index from
      // the grain picks one of eight offsets and fades to the next, both read with the same footprint.
      // The footprint comes from outside, as it is read where there is sand only.
      vec4 untiled(vec2 uv,vec2 dx,vec2 dy){
        float index=8.*textureGrad(grain,uv*.0045,dx*.0045,dy*.0045).r, f=fract(index), i=floor(index);
        vec4 a=textureGrad(foamTile,uv+sin(vec2(3.,7.)*i),dx,dy), b=textureGrad(foamTile,uv+sin(vec2(3.,7.)*(i+1.)),dx,dy);
        return mix(a,b,smoothstep(.2,.8,f-.1*dot(a-b,vec4(1.))));
      }
      // The last film of water over the sand, and the sand it has just left.
      vec3 shallows(vec3 sand,vec3 at,vec3 v,float tilt,float strength,float open){
        // Along the line of sight a pixel spans many bubbles. Judge the lace by
        // its narrow side as well, or the whole beach blurs from eye level.
        vec2 px=dFdx(at.xz), py=dFdy(at.xz);
        float wide=max(length(px),length(py)), pixel=max(min(length(px),length(py)),.34*wide);
        Wash w=washAt(at.xz,strength,at.y,tilt);
        if(w.weight<.01) return sand;
        float lit=directSun*open;
        vec3 fill=sceneTint[6], sunlight=sceneTint[5]*lit;
        // Wind ripples, and ridges that the returning water draws along the shore.
        // Each layer wanders off its own grid, or their repeat shows as a weave.
        vec2 q=w.flow, roam=4.2*(texture2D(grain,q*.0016).rg-.5)+1.7*(texture2D(grain,q*.0057).gb-.5);
        vec2 slope=.42*rippled(mat2(.97,.24,-.24,.97)*(q+roam)*vec2(.13,.29)+.06*clock)+.36*rippled(mat2(.8,-.6,.6,.8)*(q-1.3*roam.yx)*.43-vec2(0.,.11*clock))
          +.28*rippled(mat2(.55,.83,-.83,.55)*(q+.7*roam.yx)*1.31+vec2(.09*clock,0.));
        slope*=.55+.9*texture2D(grain,q*.0031+.4).b;
        // Ripples finer than a pixel average out. Each alone would flash the beach.
        float blurred=smoothstep(.05,.45,wide);
        slope*=mix(.10,.30,smoothstep(.0,.25,w.thick))*(1.-.85*blurred);
        vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
        float grazing=1.-max(0.,dot(n,v));
        float fresnel=.02+.98*grazing*grazing*grazing*grazing*grazing;
        // Deeper water takes the red first and carries fine sand and bubbles.
        vec3 through=exp(-w.thick*vec3(1.55,.92,.95));
        vec3 body=sand*mix(vec3(1.),vec3(.88,.94,.97),w.film)*through*(1.+.22*slope.y+.14*slope.x)
          +vec3(.215,.285,.275)*(.80*fill+.42*sunlight)*(1.-exp(-1.7*w.thick));
        vec3 image=mirrored(at,reflect(-v,n),1.6+2.*blurred);
        vec3 water=sqrt(mix(body*body,image*image,fresnel));
        float glint=pow(max(0.,dot(reflect(-v,n),sunDir)),220.);
        // Under a closed cover the sun lights the water but does not glitter.
        water+=sunlight*1.5*glint*smoothstep(.15,.6,directSun);
        // Sand that is still full of water shines too, only duller.
        float g=1.-max(0.,v.y), shine=.62*g*g*g*g*g*w.damp;
        vec3 still=mirrored(at,reflect(-v,vec3(0.,1.,0.)),2.6);
        vec3 seep=sqrt(mix(sand*sand,still*still,shine));
        vec3 c=mix(seep,water,w.film);
        // The same lace as on the sea, in smaller bubbles.
        vec2 lay=q*vec2(1.7,2.5);
        float span=2.1*pixel;
        vec2 layX=dFdx(lay), layY=dFdy(lay);
        vec3 sizes=1.-smoothstep(vec3(.50,.13,.035),vec3(1.8,.45,.12),vec3(span));
        float rim=.035+.13*smoothstep(.01,.5,span), resolves=1.-smoothstep(.45,1.6,span), apart=max(.035,span);
        float sheet=patchOf(lay*.061,0.);
        Froth f=frothAt(lay,sheet,layX,layY,w.amount,.12,sizes,rim);
        float cover=mix(w.amount*mix(.72,.96,w.amount),smoothstep(-rim,rim,f.over)*mix(.62,1.,f.thick),resolves);
        vec2 rise=vec2(0.);
        if(f.over>-.25 && span<.6) rise=vec2(frothAt(lay+vec2(apart,0.),sheet,layX,layY,w.amount,.12,sizes,rim).height,
          frothAt(lay+vec2(0.,apart),sheet,layX,layY,w.amount,.12,sizes,rim).height)-f.height;
        rise*=(1.-smoothstep(.10,.60,span))/apart;
        rise/=1.+1.3*length(rise);
        vec3 foamN=normalize(vec3(-rise.x,1.,-rise.y));
        float open=mix(1.,smoothstep(.10,.62,f.lump),.6*(1.-smoothstep(.10,.60,span)));
        vec3 froth=frothLit(mix(1.17,.97,directSun)*frothFill(foamN,sunDir,open)*fill,open,lit,foamN.y,dot(foamN,sunDir));
        froth*=(.90+.12*f.grain)*mix(vec3(.79,.825,.87),vec3(1.),mix(.65,f.thick,resolves));
        // The rim of the sheet keeps the sun off the wet sand beside it.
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
        // The orthophoto is north-up in the marker's projected frame.
        vec2 en=mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x)*(bed.xz+vec2(0.,29.));
        // At Amado dark slate forms the southern headland and red sandstone
        // the cliffs north of the beach, as the aerial and ground photos show.
        float schist=max(slate,amado*(1.-smoothstep(-300.,-160.,en.y))), redbed=amado*smoothstep(60.,260.,en.y);
        vec3 dx=dFdx(bed), dy=dFdy(bed);
        vec3 flatN=normalize(cross(dx,dy));
        ${rockLayers}
        float stone=min(1.,feature);
        vec4 aerial=texture2D(ortho,.5+en/1600.);
        // Photo-traced intertidal outcrops share this tile's alpha.
        // Keep the surveyed bed and let the tide cover it naturally.
        float outcrop=(1.-aerial.a)*mapped*(1.-smoothstep(.6,1.6,bed.y));
        outcrop=clamp(outcrop*(1.16+.45*(chips.r-.5)+.35*(grit.g-.5)),0.,1.);
        stone=max(stone,outcrop);
        vec3 cover=aerial.rgb;
        // The sharp photo shows single bushes and ledges. Bring out what is finer
        // than a few metres, which the haze under the aircraft has washed out.
        if(finely>0.) cover+=.55*finely*(cover-texture2D(ortho,.5+en/1600.,3.5).rgb);
        // The photo keeps the light of the hour it was flown: a slope that faced that sun is brighter than the
        // same scrub turned away, and bluer where only the sky lit it. Divide it out over the survey's slope,
        // so that only this hour's sun lights it. The sky's colour beside the sun's is the mildest of the fits.
        vec3 skyLit=photoSun.w*vec3(.754,1.048,1.414);
        vec3 flown=photoSun.w>0. ? clamp((skyLit+max(0.,dot(base,photoSun.xyz)))/(skyLit+photoSun.y),.62,1.6) : vec3(1.);
        // The beach keeps the photo as it was: its sand is told by the photo's own brightness. Its back
        // turned to rock and scrub at Arrifana when the slope of the sand changed that brightness.
        // So do walls: seen from above the photo holds the ground at their top and foot, not their face.
        flown=mix(vec3(1.),flown,smoothstep(4.,9.,bed.y)*smoothstep(.25,.5,abs(base.y)));
        cover=clamp((cover/flown-.12)*vec3(1.13,1.12,1.06),.0,1.);
        float extentEN=max(abs(en.x),abs(en.y));
        // Retain bright dry sand where adjacent cliffs tilt the vertex normals.
        // Do not bake the tide in the aerial photo into water movement.
        float landPhoto=mapped*(1.-stone)*(1.-smoothstep(710.,785.,extentEN));
        float pale=landPhoto*smoothstep(.73,.87,cover.r)*smoothstep(.065,.13,cover.r-cover.b);
        // Low dunes and car parks behind the beach also lie near sea level.
        float flatLand=landPhoto*smoothstep(.91,.98,up)*smoothstep(.6,1.1,bed.y)*(1.-smoothstep(6.,9.,bed.y));
        float sand=(1.-stone)*smoothstep(.946,.989,up+.082*pale+.017*(chips.g-.5))*
                   (1.-smoothstep(2.4,3.35,bed.y+.65*macro.r+.42*(chips.r-.5)-.26*pale));
        float west=zavial*smoothstep(-120.,100.,bed.x);
        // How far the sharp photo is good for the ground itself: everything above
        // the beach but the steepest walls, which it sees edge on.
        float pictured=finely*landPhoto*(1.-sand)*smoothstep(1.4,3.2,bed.y)*smoothstep(.34,.62,up);
        // On a steep wall dark means the shadow of that summer noon, or the sea
        // beneath it. Fall back to drawn rock there. Judge that over some ten
        // metres: pixel by pixel every dark spot would get an outline.
        vec3 around=texture2D(ortho,.5+en/1600.,4.6).rgb/flown;
        pictured*=mix(smoothstep(.20,.46,dot(around,vec3(.30,.59,.11))),1.,smoothstep(.74,.92,up));
        // What is left of those shadows is lifted toward its surroundings.
        cover=mix(cover,max(cover,.72*clamp((around-.12)*vec3(1.13,1.12,1.06),0.,1.)),(1.-smoothstep(.74,.92,up))*landPhoto);
        // Steeper than 50 to 60 degrees a pixel of the photo, taken from above, covers metres of wall and shows
        // as blocks and streaks down the face. There the photo gives only its broad colour, from the blurred
        // read above (no read more), and the face shows its own rock: the beds and joints that crags() and
        // beds() project onto the wall, striations steeply dipping in the slate, level beds round Sagres.
        float steepFace=landPhoto*(1.-smoothstep(.50,.64,up));
        cover=mix(cover,clamp((around-.12)*vec3(1.13,1.12,1.06),0.,1.),steepFace);
        pictured*=1.-steepFace;
        float canopy=.44*macro.r+.35*ledge.b+.21*chips.b;
        float plants=(1.-stone)*smoothstep(3.,8.,bed.y)*
                     smoothstep(.72,.94,up+.23*(macro.g-.5)+.09*west)*
                     smoothstep(.04,.49,canopy+.14*west);
        // On steep walls the broad joint field marks zones of erosion.
        // Concentrate the deepest occlusion along narrow broken beds.
        float cliff=(1.-stone)*(1.-smoothstep(.66,.96,up));
        float crack=1.-smoothstep(.23,.48,.74*strata+.26*chips.g+.18*(grit.g-.5));
        // Beliche's limestone has clustered hollows across bedding.
        // Avoid using the same narrow strata to cut and darken each pit.
        float limestone=beliche*cliff;
        float pocket=1.-smoothstep(.18,.46,.54*chips.r+.46*chips.g);
        crack=mix(crack,.63*pocket+.37*cleft,limestone);
        cleft*=mix(1.,.35+.58*crack,cliff);
        fissure*=mix(1.,.26+.64*crack,cliff);
        float rough=.19*chips.r+.086*strata+.026*grit.r-.092*fissure+.27*ledge.r-.11*cleft;
        // Bedded walls: blend the two upright projections, never the plan view.
        float eyeRange=length(cameraPosition-point), sharp=1.-smoothstep(40.,220.,eyeRange);
        vec2 sides=vec2(abs(base.x),abs(base.z))+.001;
        sides=pow(sides,vec2(3.));
        sides/=sides.x+sides.y;
        sides=smoothstep(vec2(.05),vec2(.95),sides);
        float dip=mix(.07,1.12,schist);
        // What a pixel covers of the wall. Relief finer than that must not tilt it.
        vec3 span=fwidth(bed);
        float covers=max(span.x,max(span.y,span.z));
        // Level ground shows no strata. Working them out there would cost more than all the rest.
        vec3 bed3=vec3(1.6,.45,.5);
        if(up<.955 || stone>.01){
          bed3=vec3(0.);
          if(sides.x>0.) bed3+=beds(vec2(bed.z+.35*bed.x,bed.y),dip,sharp)*sides.x;
          if(sides.y>0.) bed3+=beds(vec2(bed.x-.35*bed.z,bed.y),-dip*.8,sharp)*sides.y;
        }
        float barren=max((1.-stone)*(1.-smoothstep(.66,.90,up)),stone);
        // Where the photo is dark and the slope not too steep to hold soil, scrub covers it. Folds and beds of bare
        // rock drew streaks down such a hillside.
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
          // Only what runs along the face tips it. Eased in, as there is no relief at all just below the limit above.
          cragGrad=walled*smoothstep(.01,.07,walled)*(cragGrad-dot(cragGrad,flatN)*flatN);
        }
        // Slate weathers from blue grey to rust, limestone from cream to ochre.
        float rust=bed3.z+.22*(macro.r-.5);
        vec3 rockAlbedo=mix(mix(vec3(.80,.715,.56),vec3(.68,.51,.33),smoothstep(.50,.74,rust)),
                            mix(vec3(.385,.375,.36),mix(vec3(.43,.365,.29),vec3(.455,.348,.315),slate),smoothstep(.46,.70,rust)),schist);
        rockAlbedo=mix(rockAlbedo,vec3(.76,.725,.65),(1.-schist)*(1.-smoothstep(.34,.52,rust)));
        rockAlbedo=mix(rockAlbedo,vec3(.50,.42,.35),west);
        rockAlbedo=mix(rockAlbedo,mix(vec3(.50,.355,.275),vec3(.63,.50,.385),smoothstep(.36,.64,rust)),redbed);
        // The slate towards the colour of the photo's own walls at Arrifana and its point (93 cells of 20 m,
        // de-lit, with the winter red the scrub gets): its rust is iron brown (hue 42), its grey stays as it
        // was. Tinting the grey as well turned the steepest faces lilac. Mean hue 56 where the old gave 79.
        // Wind and feet pock the dry sand. The last tide leaves it smooth.
        float dry=smoothstep(.1,.9,bed.y-recentHigh);
        // Only sand and flat ground need these. Laid without their repeat: a tile of 5 m shows as a weave
        // across a beach. A phone does so for the widest only, whose repeat shows from furthest.
        vec3 pocks=vec3(.5), dimples=vec3(.5), steps=vec3(.5);
        if(max(sand,flatLand)>.005){
          dimples=untiled(bed.zx*.063+.2,dx.zx*.063,dy.zx*.063).rgb;
          ${fine ? 'pocks=untiled(bed.xz*.21,dx.xz*.21,dy.xz*.21).rgb;' : 'pocks=textureGrad(foamTile,bed.xz*.21,dx.xz*.21,dy.xz*.21).rgb;'}
          // Feet have churned the dry sand and left single tracks on the damp one.
          ${fine ? 'steps=untiled(bed.xz*.47,dx.xz*.47,dy.xz*.47).rgb;' : 'steps=textureGrad(foamTile,bed.xz*.47,dx.xz*.47,dy.xz*.47).rgb;'}
        }
        float trodden=dry*mix(.45,1.,smoothstep(.40,.62,texture2D(grain,bed.xz*.00021+.3).g));
        // Hollow beside hollow. Beyond some thirty metres only their tone is left.
        float pressed=0.;
        if(eyeRange<70. && trodden*sand>.02){
          vec2 q=bed.xz+.35*(dimples.rg-.5);
          pressed=max(hollow(q*1.45),max(hollow(mat2(.8,.6,-.6,.8)*q*1.8+7.3),max(hollow(mat2(.35,-.94,.94,.35)*q*1.6+5.7),.7*hollow(mat2(.6,-.8,.8,.6)*q*2.6+3.1))))*(1.-smoothstep(28.,70.,eyeRange));
        }
        // Where few walk, the wind lays ripples a hand apart across its way, their crests wandering and
        // forking. A few millimetres high, they show only up close and in a low sun; not on a phone.
        float drifted=0.;
        if(${fine} && eyeRange<36. && dry*sand>.02){
          // Never normalize() what can be zero long: WGSL leaves it undefined, and an iPhone draws NaN.
          vec2 wind=windVelocity+vec2(.3,.1); wind*=inversesqrt(max(1.e-6,dot(wind,wind)));
          vec2 warp=textureGrad(grain,bed.xz*.0105,dx.xz*.0105,dy.xz*.0105).rg-.5;
          float phase=dot(bed.xz,wind)/.085+9.*warp.x+3.*(textureGrad(grain,bed.xz*.041+.5,dx.xz*.041,dy.xz*.041).b-.5);
          float crest=fract(phase/6.2832);
          // A gentle windward face and a steep lee.
          float shape=crest<.72 ? crest/.72 : (1.-crest)/.28;
          drifted=.0045*shape*shape*(3.-2.*shape)*(1.-.75*trodden)*smoothstep(.2,.45,.5+warp.y)
                  *(1.-smoothstep(.012,.032,covers))*(1.-smoothstep(22.,36.,eyeRange));
        }
        float sandRelief=(1.-smoothstep(45.,190.,eyeRange))*(trodden*(.075*pocks.b+.09*dimples.b)+.006*pocks.g)-.055*trodden*pressed+drifted;
        // Shrubs stand up from the slopes in clumps a few metres across.
        vec3 bush=vec3(.5), twig=vec3(.5);
        float scrub=(1.-stone)*(1.-sand)*smoothstep(2.5,6.,bed.y)*smoothstep(.60,.86,up);
        if(scrub>.004){ bush=texture2D(foamTile,bed.xz*.034+.1).rgb; twig=texture2D(foamTile,bed.zx*.16).rgb; }
        float canopyRelief=1.5*smoothstep(.35,.75,bush.b)+.45*twig.b;
        // On level ground the photo tells where they stand. Bare earth, a car park or a path, has no bushes to
        // throw shade: with them a low sun broke it up into blots of light and dark.
        float growing=mix(1.,.10+.90*leafy,landPhoto*smoothstep(.86,.96,up)), earth=(1.-growing)*(1.-sand)*(1.-stone);
        // Up close sand is a speckle of grains: pale shell, dark minerals, clumps of each. Two scales of the white
        // grain, 1.5 cm and 4 mm. Their mipmaps fade them to the mean further out, so they never shimmer. On bare
        // earth the same two are gravel, and stand up a little.
        float speckle=1., pebbles=0.;
        if(eyeRange<50. && max(sand,earth)>.01){
          mat2 turn=mat2(.8,.6,-.6,.8);
          float clump=textureGrad(grain,bed.xz/3.84,dx.xz/3.84,dy.xz/3.84).r, speck=textureGrad(grain,turn*bed.zx/1.024+.37,turn*dx.zx/1.024,turn*dy.zx/1.024).g;
          float nearby=1.-smoothstep(20.,50.,eyeRange);
          speckle=1.+nearby*(.16*(clump-.5)+.30*(speck-.5)+.35*smoothstep(.86,.98,speck)*(1.-smoothstep(.006,.02,covers)));
          pebbles=nearby*earth*(.004*clump+.001*speck);
        }
        vec3 n=normalize(mix(base,flatN,.08+.19*stone));
        rough=mix(rough,.68*canopy+.33*chips.b,plants);
        rough=mix(rough*(1.-.6*scrub),.8*bed3.x,barren)+.55*canopyRelief*scrub*(1.-.7*barren);
        vec3 grad=dFdx(rough)*cross(dy,flatN)+dFdy(rough)*cross(flatN,dx);
        // Relief finer than a pixel would break up into 2 x 2 blocks. So would the shrubs on a slope from afar,
        // where steps across those squares were 1.46 times those within them: their gaps keep it in colour.
        grad*=1.+barren*(.7-1.56*smoothstep(.04,.20,covers));
        grad*=1.-.65*(1.-barren)*smoothstep(.30,1.20,covers);
        grad*=growing;
        // The photo brings its own ledges and bushes. Invented ones would blur them. Within some tens of
        // metres one of its pixels is a hand wide and flat: there the stones and clods come back.
        grad*=1.-.80*pictured*smoothstep(20.,70.,eyeRange);
        vec3 sandGrad=dFdx(sandRelief)*cross(dy,flatN)+dFdy(sandRelief)*cross(flatN,dx);
        vec3 gravelGrad=dFdx(pebbles)*cross(dy,flatN)+dFdy(pebbles)*cross(flatN,dx);
        #ifdef LOCAL_ROADS
          // In these dry patches the survey resolves pavements and lawns.
          // Avoid relighting them with large procedural shrub normals.
          vec4 lot=street(en);
          grad*=1.-.83*lot.a*smoothstep(.78,.96,up)*smoothstep(3.,10.,bed.y);
        #endif
        vec3 tipped=cragGrad+(mix(1.,.015,max(sand,flatLand*flatLand))*grad+max(sand,.8*flatLand)*sandGrad+gravelGrad)/max(1.e-7,length(cross(dx,dy)));
        // Neighbouring pixels can lie on either side of a joint. Rock breaks no steeper than
        // this, and without the limit every joint is a row of black dots.
        float steepest=length(tipped);
        float knee=mix(.55,1.05,max(schist,redbed));
        tipped*=min(1.,(knee+.22*(steepest-knee))/max(steepest,1.e-4));
        n=normalize(n-tipped);
        // Clods and stones too small to draw still turn some of their sides to a low sun: the mean over
        // slopes of about .2 keeps bare earth warm when level ground alone would hardly be lit.
        float square=dot(n,sunDir), open=visibilityAt(point,flatN);
        float direct=directSun*open*mix(max(0.,square),.5*(square+sqrt(square*square+.0256)),earth);
        vec3 rock=mix(vec3(.83,.62,.396),vec3(.355,.319,.286),schist);
        rock=mix(rock,vec3(.53,.45,.38),west);
        rock=mix(rock,vec3(.54,.41,.325),redbed);
        // The ortho resolves the broad colour of exposed rock, not the
        // vertical face. Borrow its tint without re-lighting cast shadows.
        float exposed=landPhoto*(1.-sand)*smoothstep(1.8,4.,bed.y)*(1.-smoothstep(.68,.93,up));
        vec3 tint=clamp(cover/max(lightness,.12),vec3(.97,.90,.72),vec3(1.24,1.05,1.03));
        float dryStone=mix(.68,.418,schist)+.44*clamp(lightness-.53,-.28,.31);
        rock=mix(rock,tint*dryStone,.44*exposed*smoothstep(.08,.30,lightness));
        // Use the survey's warm patches as a broad stain. Vertical
        // ledges still vary where the photo projects onto a single column.
        float stain=mix(.5,smoothstep(.07,.29,cover.r-cover.b),exposed*smoothstep(.12,.32,lightness));
        float ochre=smoothstep(.31,.72,.37*ledge.b+.28*macro.r+.35*stain);
        vec3 weather=mix(vec3(.76,.92,1.06),vec3(.74,.75,.64),ochre);
        rock*=mix(vec3(1.),weather*(1.-.28*cleft-.14*pocket+.32*(grit.b-.5)+.25*(chips.b-.5)),limestone);
        rock=mix(rock,vec3(.52,.48,.445),stone*.72*(1.-schist));
        // The aerial survey sets the colour of the stone except on the two
        // coves whose walls it sees edge on. Keep the weathering relative.
        vec3 surveyed=rock*mix(rockAlbedo/vec3(.74,.63,.48),vec3(1.),.35);
        rockAlbedo=mix(surveyed,rockAlbedo,max(.92*beliche,.80*schist));
        ${rockWear}
        rock*=1.+cliff*(.32*(chips.b-.5)+.16*(grit.g-.5)-.17*crack);
        // Fresh faces, joints and stains on whatever is steep or bare stone.
        float bare=max(cliff,.8*stone);
        rock=mix(rock,rockAlbedo*(mix(.66,.34,schist)+mix(.34,.66,schist)*smoothstep(.20,.62,bed3.y))*(.86+.30*grit.g)*(1.-.42*wet),bare);
        // A narrow damp edge follows the same swash envelope as the moving film.
        // On a nearly level beach a centimetre of height is a metre of sand.
        // Fine grain in the height would scatter the edge into specks.
        float tilt=sqrt(max(0.,1.-up*up))/max(.2,up), firm=smoothstep(.012,.06,tilt);
        float mark=point.y-foreshore*swashReach(foreshore)+.28*(macro.r-.5)+mix(.04,.13,firm)*(ledge.b-.5)+.046*firm*(chips.g-.5);
        float damp=mix(wet,1.-smoothstep(-.11,.11,mark),.46);
        // Exposed sands stay darker through the ebb. This affects only the diffuse colour.
        float residual=.56*(1.-smoothstep(-.37,.16,bed.y-recentHigh+mix(.05,.18,firm)*(ledge.g-.5)));
        // Dry sand a touch redder than before (photos: hue 64 to 72, ours read 86). Water darkens it to 0.6 and
        // halves its colour: wet sand from above is C* 4 to 8 against 11 to 15 dry.
        vec3 beach=mix(vec3(.884,.726,.574),vec3(.473,.431,.397),max(damp,residual));
        beach*=1.-trodden*(.34*pressed+.10*(1.-smoothstep(.25,.6,pocks.b)));
        // The last high tide leaves a ragged line of weed, shells and cork, older ones fainter above it.
        float drift_=bed.y-recentHigh+.16*(macro.r-.5)+.10*(ledge.b-.5), line=1.-smoothstep(.0,.055,abs(drift_-.03)), older=1.-smoothstep(.0,.05,abs(drift_-.34));
        beach*=1.-(.42*line+.20*older)*smoothstep(.46,.66,.55*steps.b+.45*grit.r)*mix(.4,1.,firm);
        // Broad drier and wetter patches.
        beach*=.93+.14*texture2D(grain,bed.xz*.00043+.7).b;
        float trace=1.-smoothstep(.014,.072,abs(mark+.029*(grit.r-.5)));
        beach*=.82+.10*macro.b+.105*grit.r+.052*chips.r+.056*ledge.g+.041*pale;
        beach*=speckle;
        beach*=1.-.25*firm*trace*smoothstep(.25,.7,grit.b+.28*(chips.b-.5));
        vec3 shrub=mix(vec3(.39,.35,.23),vec3(.20,.23,.11),smoothstep(.29,.63,canopy));
        shrub*=.57+.43*ledge.g+.26*chips.b+.20*grit.r;
        vec3 colour=mix(mix(rock,beach,sand),shrub,plants);
        float bluff=landPhoto*smoothstep(4.,9.,bed.y)*smoothstep(.74,.97,up);
        float blend=max(bluff,flatLand*(1.-sand*max(damp,.7*pale)));
        float fineCover=mix(.40+.30*ledge.g+.46*chips.b+.29*grit.g,.86+.08*grit.r+.07*chips.r,flatLand);
        colour=mix(colour,cover*fineCover,.85*blend);
        // Dark gaps between the shrubs, dry grass on their crowns.
        colour*=mix(1.,.58+.62*smoothstep(.30,.72,.65*bush.b+.35*twig.b),scrub*growing*(1.-.7*barren));
        // Grain finer than the photo, for a close look only: stones, joints and twigs, what one of its pixels
        // cannot hold. The photo is shown at a power of 1.22 and .90, as matched to the light of the rest. Shown
        // at .96 of it (31 Dec), the land at Arrifana stood 10 to 14 L* lighter (median 50 to 54, p5 34 to 37, where
        // photos from the sand put land at 32 to 47), its cliff shadows grey and the picture's black point at
        // L* 28 on a computer (photos 8 to 22); undone, all of it went back (1 Jan 2027, job 007cq).
        vec3 shown=pow(cover,vec3(1.22))*.90;
        // On limestone no ground is paler than its rock: bare limestone and the soil weathered from it reflect 35 to
        // 40 %, as its walls (.86 of the pale rock, .63). The de-lit photo puts bare ground round Tonel at 1.04 of its
        // sand, 17 to 24 % of the plateau: at .96 of that, sunlit it stood at L* 85 to 89, white as foam.
        shown*=mix(1.,min(1.,.63/max(.01,dot(shown,vec3(.30,.59,.11)))),1.-schist);
        float close=1.-smoothstep(180.,620.,eyeRange);
        // Between the pixels of the photo, a hand wide, lie litter, stones and tufts: the white grain at six
        // and at twenty centimetres. Its mipmaps fade it where a pixel holds more.
        float litter=textureGrad(grain,bed.xz/15.+.3,dx.xz/15.,dy.xz/15.).g-.5, tufts=textureGrad(grain,bed.zx/51.+.7,dx.zx/51.,dy.zx/51.).r-.5;
        shown*=1.+smoothstep(.55,.85,up)*(.34*litter+(.20+.30*leafy)*tufts);
        shown*=1.+close*(.20*(grit.g-.5)+.30*(chips.b-.5)+1.1*leafy*(texture2D(foamTile,bed.xz*.31).g-.5)+(1.-leafy)*(1.-smoothstep(.66,.95,up))*(.85*(bed3.y-.45)+.22*(bed3.x-1.6)));
        colour=mix(colour,shown,.96*pictured)*mix(1.,speckle,earth);
        // The photo has one pixel in 1.5 m and lies almost edge on from the
        // water. Give what is dark in it, so not sand, standing scrub: follow the
        // line of sight down through the crowns until it meets one.
        float growth=landPhoto*smoothstep(1.7,2.9,bed.y)*smoothstep(.62,.80,up)*(1.-smoothstep(.52,.74,dot(cover,vec3(.3,.59,.11))))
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
              // Between the last two steps, where the line crossed the crown.
              sunk=t-gap/(gap-before)/${scrubSteps}.;
              found=bed.xz+along*sunk;
              break;
            }
            before=gap;
          }
          vec2 toSun=sunDir.xz/max(.2,length(sunDir.xz))*.35;
          float side=crowns(found+toSun,level)-crowns(found-toSun,level), crown=1.-sunk;
          // Neighbouring pixels can meet different bushes. Take the footprint of
          // the ground, not the jump between them.
          mat2 north=mat2(bedFrame.x,-bedFrame.y,-bedFrame.y,-bedFrame.x);
          vec2 there=north*(found+vec2(0.,29.));
          vec3 seen=clamp((textureGrad(ortho,.5+there/1600.,north*dx.xz/1600.,north*dy.xz/1600.).rgb/flown-.12)*vec3(1.13,1.12,1.06),0.,1.);
          float leaf=textureLod(foamTile,found*.41,level+2.98).g-.5, dryness=textureLod(foamTile,found*.023,0.).b;
          vec3 green=mix(vec3(.18,.205,.125),vec3(.355,.335,.235),smoothstep(.42,.62,dryness+.25*leaf));
          vec3 plant=mix(green,seen*vec3(.95,1.,.82),mix(.42,.80,finely))*(mix(.70,.86,finely)+.42*crown)*(1.+.45*leaf)*(1.-.42*side*directSun);
          vec3 soil=mix(seen,vec3(.60,.52,.40),.35*(1.-finely))*(mix(.80,1.,finely)+.25*leaf*(1.-.6*finely));
          colour=mix(colour,mix(soil,plant,smoothstep(.0,.34,crown)),.85*growth);
        }
        // From some hundred metres on the photo sets the hue of the scrub and soil, and the invented greens
        // keep little more than their light and dark. Seen from the side the scrub of a slope is grey brown,
        // not the green of its single bushes up close: Arrifana's cam has hue 49 to 56 at C* 1 to 5, where
        // the photo, flown in spring, is grey with a trace of green. Its winter brown is the red added where
        // the photo is green. Walls and bare stone keep their own colour: the photo sees them edge on, and
        // Sagres' limestone turned pink grey under it.
        // Round Sagres the photo shows the limestone plateau, a pale pink grey; its sunlit walls are ochre
        // (b* 8 to 17) and keep their own colour. On the slate of the west coast the scrub covers the slopes.
        // On slate the walls take it too, so that photographed and drawn walls are one colour.
        float hueFromPhoto=landPhoto*(1.-sand)*(1.-stone)*max(smoothstep(.55,.75,up),slate*cliff)*smoothstep(120.,500.,eyeRange)*mix(1.-cliff,1.,schist);
        if(hueFromPhoto>0.){
          vec3 chroma=clamp((around-.12)*vec3(1.13,1.12,1.06),.02,1.);
          // A wall the aircraft saw in shade is blue with the sky: that is light, not rock.
          chroma.b=mix(chroma.b,min(chroma.b,chroma.g),slate*cliff);
          chroma*=mix(vec3(1.),vec3(1.10,.965,1.),smoothstep(-.03,.01,chroma.g-chroma.r));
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
        // Hollows see less sky, beds differ in tone and joints stay dark.
        colour*=mix(1.,mix(mix(.62,.50,schist),1.14,crag.y)*mix(mix(.84,.74,schist),mix(1.13,1.24,schist),smoothstep(.30,.66,crag.z))*mix(mix(.88,.52,schist),1.05,smoothstep(.10,.60,crag.w)),walled*(1.-.35*plants));
        // Walls are rock at its own reflectance. Their de-lit photo stands at .58 of its sand at Arrifana, real
        // greywacke 10 to 15 %: so slate walls keep the light of the photo (.376 before the light, about 11 %),
        // where .70 and .84 made 4 % and a cliff in sun read as shade. Limestone, 30 to 40 %, and the beds of
        // Amado keep .86 (limestone .66, about 35 %). Scrub and level ground stay darker than the photo, on slate
        // country more so (.80, and .67 on slate): kept at the photo's own colour they went pale with the rest (above).
        float levelness=smoothstep(.45,.9,up);
        colour*=1.-.16*schist*(1.-sand)*levelness;
        colour*=mix(mix(mix(.86,1.,slate),.80,levelness),.92,sand);
        // Rocks on the beach stand in its sand, cliffs over sand, ledges and sea, scrub on scrub.
        colour*=daylight((vec3(.49,.53,.59)+.24*up)*sceneTint[6]*mix(1.,.70+.14*up,sceneTint[8].x),vec3(.76,.65,.52),direct,n.y,mix(mix(.40,.25,cliff),.12,plants),dot(n,sunDir));
        // Wet stone at the foot of the walls and on the reefs shines: the sky in its facets, the sun on their edges.
        float glossy=wet*max(cliff,stone)*(1.-sand);
        if(glossy>.02 && cameraPosition.y>0.){
          vec3 gaze=normalize(cameraPosition-point), ray=reflect(-gaze,n);
          // Schlick multiplied out: pow() of a base below zero is undefined in WGSL, and dot() can pass 1.
          float facing=max(.02,dot(n,gaze)), rim=clamp(1.-facing,0.,1.), fresnel=.02+.98*rim*rim*rim*rim*rim, h=max(0.,ray.y);
          vec3 glance=mix(mix(horizonLight(ray),sceneTint[3],1.-exp(-8.5*h)),sceneTint[4],1.-exp(-16.*h*h));
          glance=mix(glance,mix(horizonLight(ray),vec3(.74,.785,.825),1.-exp(-7.*h)),smoothstep(.05,.25,cloudBias));
          colour=sqrt(mix(colour*colour,glance*glance,min(.7,fresnel*glossy)));
          // Sun and eye opposite (backlit): the half vector is zero long.
          vec3 halfway=sunDir+gaze; halfway*=inversesqrt(max(1.e-8,dot(halfway,halfway)));
          float a2=.05, nh=max(0.,dot(n,halfway)), nl=max(0.,dot(n,sunDir)), d=nh*nh*(a2-1.)+1.;
          colour+=min(4.,a2/(3.1416*d*d)*.5/max(1.e-4,nl*sqrt(facing*facing*(1.-a2)+a2)+facing*sqrt(nl*nl*(1.-a2)+a2))*.04*nl)
                  *3.14*sceneTint[5]*vec3(.76,.65,.52)*directSun*open*glossy;
        }
        // Sand that the tide has left holds water. Just above the last wash a film stands in it: a mirror for
        // the sky, the cliffs and the sun (Zhang and Voss 2006 measured a strong specular peak on wet sand, most
        // at a low sun). Higher up the grains break through and it is only darker and dull. The film that
        // still runs over it is drawn by shallows() below. The film stands in sand that is out of the water: it
        // ends at the still water's edge, where the sea's own surface takes over. Drawn on down to half a metre
        // under the water, its mirror and sun streak shone up through the thin shallows as a second water under
        // the sea's: the green lamp under the sun's path at Beliche (desk, noon: L* 62 at hue 137 against 48 at
        // 258 round it; Mac 007bt W1: 47 at 243). The film of the wash is left to the blend, which already gives
        // it 1 less the sea's alpha: weighted again here it went twice, and the water's edge darkened (007bs).
        float soaked=sand*max(damp,residual/.56)*(1.-smoothstep(0.,.03,-point.y));
        if(soaked>.01 && cameraPosition.y>0.){
          vec3 gaze=(cameraPosition-point)/eyeRange;
          vec2 slow=vec2(.0011,.0046), patchy=vec2(.013,.031);
          // Measured from the top of the wash: a big swell wets the sand higher up.
          float glaze=1.-smoothstep(-.05,.32,mark+.22*(textureGrad(grain,bed.xz*slow+.15,dx.xz*slow,dy.xz*slow).r-.5));
          glaze*=.75+.25*smoothstep(.3,.7,textureGrad(grain,bed.xz*patchy+.6,dx.xz*patchy,dy.xz*patchy).g);
          // The film fills the hollows of the tracks. Where it has drained they still tilt the mirror.
          vec3 wetN=mix(n,base,.75*glaze); wetN*=inversesqrt(max(1.e-8,dot(wetN,wetN)));
          float facing=max(.02,dot(wetN,gaze)), rim=clamp(1.-facing,0.,1.), fresnel=.02+.98*rim*rim*rim*rim*rim;
          vec3 image=mirrored(point,reflect(-gaze,wetN),mix(4.,1.4,glaze));
          image=mix(image,vec3(dot(image,vec3(.2126,.7152,.0722))),.25);
          float sheen=min(.9,fresnel*soaked*mix(.15,1.,glaze));
          // People who walk along the water stand upside down in the film (the contact shadows below use
          // the same places). The mirror shows the side of them the camera sees, darker than the sky. Not on a phone.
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
                // Legs, trunk, neck and head at the height where the ray passes the figure.
                float h=(bed.y+along*rise-f.y)/f.w, aside=abs(to.x*way.y-to.y*way.x);
                float width=mix(mix(mix(.13,.20,smoothstep(.46,.54,h)),.06,smoothstep(.80,.84,h)),.095,smoothstep(.85,.89,h));
                body=max(body,(1.-smoothstep(width-blur,width+blur,aside))*smoothstep(-.02,.01,h)*(1.-smoothstep(.98,1.02,h)));
              }
            }
            vec3 side=-vec3(way.x,0.,way.y);
            vec3 figure=vec3(.24,.22,.20)*daylight((vec3(.49,.53,.59)+.1)*sceneTint[6],vec3(.76,.65,.52),directSun*max(0.,dot(side,sunDir)),0.,.40,dot(side,sunDir));
            image=mix(image,figure,body);
          }
          // Light adds up linearly: mix the squares of these display colours.
          colour=sqrt(mix(colour*colour,image*image,sheen));
          // The sun in it, as a streak that widens where the film breaks up (GGX, Smith visibility).
          float alpha=mix(.24,.07,glaze), a2=alpha*alpha;
          vec3 h=sunDir+gaze; h*=inversesqrt(max(1.e-8,dot(h,h)));
          float nh=max(0.,dot(wetN,h)), nl=max(0.,dot(wetN,sunDir));
          float lobe=a2/(3.1416*(nh*nh*(a2-1.)+1.)*(nh*nh*(a2-1.)+1.));
          float seen=.5/max(1.e-4,nl*sqrt(facing*facing*(1.-a2)+a2)+facing*sqrt(nl*nl*(1.-a2)+a2));
          float edge=clamp(1.-dot(gaze,h),0.,1.), turned=.02+.98*edge*edge*edge*edge*edge;
          // Added as light and held back as in the glitter of the sea, or it burns a hole into the beach.
          float streak=min(6.,lobe*seen*turned*nl)*3.14*directSun*open*soaked*mix(.2,1.,glaze);
          colour=sqrt(colour*colour+.55*(1.-exp(-streak/.55))*sceneTint[5]*sceneTint[5]*vec3(1.,.90,.76));
        }
        // Soft contact under nearby walkers and seated figures.
        if(cameraPosition.y>0. && cameraPosition.y<320. && point.y>.2 && bed.y<4.6 && up>.93){
          // Discard distant groups before evaluating individual shadows.
          for(int first=0;first<${beachCapacity};first+=${partySize}){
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
        // Keep detail in the brightest rock while retaining diffuse colour.
        vec3 hot=max(colour-.79,vec3(0.));
        colour-=exposed*(hot-hot/(1.+4.76*hot));
        #ifdef LOCAL_ROADS
          vec3 mask=texture2D(roadMask,clamp(.5+bed.xz/1600.,.0,1.)).rgb;
          float extent=max(abs(bed.x),abs(bed.z));
          // Cleared ground round the houses: trodden earth, gravel and paving, a few planted beds, darker
          // in the last metres where walls and eaves keep the sky off.
          float yard=mask.b*(1.-stone)*(1.-sand)*smoothstep(2.,4.,bed.y);
          vec3 cleared=mix(vec3(.55,.50,.43),vec3(.66,.64,.60),smoothstep(.45,.75,chips.g))*(.86+.28*grit.r);
          cleared=mix(cleared,vec3(.24,.27,.16)*(.8+.4*grit.g),smoothstep(.62,.80,chips.r)*(1.-smoothstep(.55,.8,mask.b)));
          colour=mix(colour,cleared,.80*smoothstep(.08,.40,yard));
          colour*=1.-.30*smoothstep(.50,.95,yard);
          colour=mix(colour,vec3(.43,.41,.39)*(.74+.37*direct+.13*grit.g),
                     mask.r*(1.-.62*blend)*(1.-stone)*smoothstep(1.,3.,bed.y)*(1.-smoothstep(725.,790.,extent)));
          colour*=1.-.44*mask.g;
        #endif
        vec3 eye=normalize(cameraPosition-point);
        if (cameraPosition.y>0. && sand>.01 && point.y<1.6) colour=shallows(colour,point,eye,tilt,sand*(1.-smoothstep(.75,1.6,point.y)),open);
        if (cameraPosition.y<0. && point.y<0.) discard;
        gl_FragColor=vec4(air(colour,point,1.),1.);
      }`
  }));
}

const maxWaiting=48, maxCrew=16, maxPeaks=5, maxPeople=maxWaiting+maxCrew;
// The estimate covers the whole beach. Everybody waits at one of its peaks,
// most of them where most people surf.
// `dark`: nobody rides.
// Where beginners may stand at this hour, by the rule of the green area on the beach map, or null.
function lessonsAt(spot,face,lateral) {
  const {stand,max}=D.maps?.[spot.id] ?? {}, today=day();
  // The sixth number of a way out is the place to stand, for the hours that have one (engine/build.py).
  const may=stand && today.ways?.[spot.id]?.[S.hour]?.[5] && face>=.45 && face<=max[0] && !(today.current?.[spot.id]?.[S.hour]?.[2]>=2);
  return may ? stand[0]-lateral : null;
}
// `lessons`: where along the beach somebody who learns may stand, metres right of the middle, or null.
function placeLineup(spot,offset,width,arc,tide,face,period,crowd,k,excursion,dark=false,lessons=null) {
  const bases=[], lanes=[];
  // A duck dive advances 2.6 m plus the orbital drift cancelled by
  // correctDrift. Reserve that travel and a board length in either order.
  const diveRoom=5+Math.min(.72/k,1.4*excursion);
  const angle=spot.facing*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
  const rocks=survey.rocks[spot.id].map(({xy:[e,n],outline})=>
    [e-(spot.shiftE??0),n-(spot.shiftN??0),4+Math.max(...outline.map(([x,y])=>Math.hypot(x-e,y-n)))]);
  function add(x,d,depthNeeded=Math.max(.65,face/.78)) {
    const q=offset+d-29+bendAt(arc,width,x), e=c*x+s*q, n=-s*x+c*q;
    if (rocks.some(([u,v,r])=>Math.hypot(e-u,n-v)<r)) return;
    if (lanes.some(l=>Math.abs(l.x-x)<4.5)) return;      // the way in and out stays open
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
  // Reserve the initial lead and the wave's horizontal excursion before
  // allocating a ride. A short exposed bank can run out of water first.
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
  // As many in the water as estimated for the whole beach. Everybody has a seat to come back to after a
  // wave. Where nobody is expected, or nobody knows, one surfer stays for scale.
  const visible=crowd ? Math.max(1,crowd[0]) : 1;
  const pupils=lessons===null || !riding ? [] : shallows(lessons,Math.min(4,Math.floor(.25*Math.min(maxWaiting,visible))));
  const everyone=Math.min(maxWaiting,visible)-pupils.length;
  const peaks=peaksOf(spot,face,everyone), home=peaks[0], count=everyone ? Math.max(1,home.count) : 0;
  if (!dark && crowd?.[0]) lanes.push(...shoreLanes().filter(l=>pupils.every(p=>Math.abs(p.x-l.x)>6)));
  if (!riding && count===1) add(-2,35);
  const near=[[-4,39],[4,37],[2,46],[-6,47]];
  // The line of the break is fitted around the middle of the scene. Away from it a bar can
  // lie much closer in or further out, so ask the bed in front of each seat where the same
  // wave breaks there: metres outside the fitted line. At Tonel the side peaks sat 56 m too
  // far out without it.
  const breaks=tide-Math.max(.65,face/.78), rims=new Map();
  function rim(x) {
    const key=Math.round(x);
    if (!rims.has(key)) {
      const line=offset+bendAt(arc,width,x), bed=q=>groundAt(spot,c*x+s*q,-s*x+c*q);
      let found=0, deep=bed(line+90);
      // From the sea inward, to the first bed that is shallow enough. None there: keep the line.
      for (let q=line+86;deep<breaks && q>=line-130;q-=4) {
        const h=bed(q);
        if (h>=breaks) { found=q+4*(h-breaks)/(h-deep)-line; break; }
        deep=h;
      }
      rims.set(key,found);
    }
    return rims.get(key);
  }
  // On webcam stills of 21 days people waited 116 m from the waterline at Arrifana and at
  // Amado (research/lineup.md). With seats up to 24 m outside the break ours were 121 and 124.
  // None sits right on the lip, where the next crest would throw him.
  const nearer=d=>34+.5*(d-35);
  // They sit in packs where the wave breaks first, further out than beside it, and leave gaps in between. Along an
  // even bank the peaks shift, and the packs stand some 35 m apart.
  const drawn=(x,middle)=>{
    let best=x, most=-Infinity;
    for (let to=x-16;to<=x+16;to+=4) { const worth=rim(to)+3*Math.cos(2*Math.PI*(to-middle)/35)-.12*Math.abs(to-x); if (worth>most) { most=worth; best=to; } }
    return x+.72*(best-x);
  };
  for (const [x,d] of near) if (bases.length<count) add(x,nearer(d)+rim(x));
  // Golden steps fill a band evenly, from its middle outwards. Where webcams
  // counted a peak its band is as long as they saw it.
  function gather(peak,want,first=0,fits=()=>true) {
    const seats=[];
    for (let j=first;j<150 && seats.length<want;j++) {
      const u=(.5+.618034*j)%1, v=(.5+.7548777*j)%1, wide=Math.min(1,.4+.6*(j+1)/Math.max(3,want));
      const x=drawn(peak.x+(2*u-1)*1.75*peak.spread*wide,peak.x);
      // A bump in the bed can still make it too shallow. Then sit a little further out.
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
  // Very flat profiles can leave the entire near group on a shallow bank.
  for (let d=36;count && !bases.length && d<=150;d+=6) add(4,d+rim(4));
  const others=peaks.slice(1).map(peak=>({...peak,seats:gather(peak,peak.count),limit:runs([peak.x-6,peak.x,peak.x+6])})).filter(p=>p.seats.length);
  for (const {seats} of others) for (const seat of seats) seat.away=true;
  // Some of them come and go. Who is on the sand or at the car is not part of the estimate, which counts
  // the people in the water. More than half of the crew is ashore, so every second one has a seat on top.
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
    // Somebody is always out there: whoever rides, or else one who does not come and go.
    if (!riding && regular.length===bases.length) regular.shift();
    for (let n=0;n<Math.min(pairs,regular.length);n++) {
      const seat=regular[Math.floor((n+.5)*regular.length/Math.min(pairs,regular.length))], peak=others.find(p=>p.seats.includes(seat));
      const [extra]=gather(peak ?? home,1,bases.length,open);
      // Without room for a second one nobody leaves, or the water would be emptier than estimated.
      if (!extra) continue;
      Object.assign(extra,{visitor:true,extra:true,away:!!peak});
      peak?.seats.push(extra);
      seat.visitor=true;
    }
  }
  // Check the swept board on the way down and the return to the peak,
  // allowing for the same wave excursion as the offshore seats.
  function clear(x,d) {
    if (lanes.some(l=>Math.abs(l.x-x)<4)) return false;      // somebody may be on the way in or out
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
  // Leave a board length between a paddler chasing shoreward and a
  // neighbour ducking 2.6 m towards them in the same channel.
  if (riding || bases.length>1) for(const b of bases) {
    let room=2.2;
    for(const other of bases) {
      if (other.z>b.z && Math.abs(other.x-b.x)<3) {
        room=Math.min(room,Math.max(.35,other.z-b.z-diveRoom));
      }
    }
    b.chase=room;
  }
  // Trace a continuous wet strip to a gently shelving edge. Reject rocks, an
  // intervening shoal, or an unsurveyed end instead of crossing them.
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
        // The board still floats over a bar of knee depth.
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
        // Keep the board and both feet clear of steep banks and ledges.
        if (Math.abs(levels[at]-levels[at-1])>.2 ||
            [-1,1].some(side=>!(Math.abs(depth(at,side)-h)<=.2))) return;
      }
      if (!waterline) continue;
      if (h>0 || at-waterline>45 || -h>1.1) return;
      if (at-waterline>=6 && -h>=.3) return {x,distance,landing:at,levels};
    }
  }
  // One way out and one way in, beside every peak and as near as possible to
  // the places the beach map names. The first can serve both.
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
  // Learners stand waist deep where the broken waves arrive, a board length apart, with an even run to the sand.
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
  const crowdOf=[...spot.id].reduce((n,c)=>(31*n+c.charCodeAt(0))%997,7);
  bases.push(...pupils);
  bases.forEach((b,i)=>{ b.i=i; b.who=surferOf(crowdOf+i,face,b.pupil); });
  const route={bases,all:bases,limit:riding ? limit : 0,clear,way:home.way,centre:0,spread:home.spread,lanes};
  route.others=riding ? others.map(({x,way,seats,limit,spread})=>({bases:seats,all:bases,limit,clear,way,centre:x,spread,lanes})).filter(p=>p.limit>=1.7) : [];
  return route;
}
// Where the ways in and out start behind the breaking wave, metres in the frame of the grid.
const laneDepth=66;

// ---------- the view of a beach ----------
// Where the camera stands, by hand after looking at every beach. `turn` in degrees: 0 looks straight out
// to sea, + stands to the right and looks left along the wave, - the other way round. Two numbers: phone, computer.
const looks={
  arrifana:{turn:[-72,-66]},                // the village above the cliff. The lefts are the long rides here: they come towards the camera
  'arrifana-point':{turn:[-80,-85]},        // down the point, the cliff on the right
  'vale-figueira':{turn:[-68,-80]},         // the hills to the north
  bordeira:{turn:[64,78]},                  // the headland of Carrapateira
  'carrapateira-left':{turn:[-66,-68],near:44}, // the long beach of Bordeira behind. Nearer, a heavy wave hides who rides it
  amado:{turn:[-72,-62]},                   // the red headland in the north. The lefts are the long rides here too
  cordoama:{turn:[-78,72]},                 // phone: the cliffs in the north, the lefts come towards the camera; computer: towards Castelejo
  castelejo:{turn:[74,68]},                 // the big hill in the south
  'ponta-ruiva':{turn:[-66,-68]},           // the red cliff
  telheiro:{turn:[64,62]},                  // the cliffs towards Cape St. Vincent
  beliche:{turn:[-30,-50]},                 // the cape. On a phone the beach stands in the way of a flatter angle
  tonel:{turn:[-67,-72]},                   // the rock in the bay: on the other side it stands in front of the line-up
  mareta:{turn:[-60,-62]},                  // the point of Sagres, the sun sets behind it
  martinhal:{turn:[21,28]},                 // the islets offshore
  barranco:{turn:[-62,-62]},
  ingrina:{turn:[-70,-62]},
  'zavial-point':{turn:[-70,-80]},          // the point itself
  'zavial-beach':{turn:[74,70]},            // the cliff in the east
  salema:{turn:[-86,-80]},                  // the village on its hill
  'cabanas-velhas':{turn:[-82,-85]},
  burgau:{turn:[-86,-75]},
  'luz-beach':{turn:[76,74]},               // the Black Rock
  'porto-de-mos':{turn:[-88,-80]},
  'meia-praia':{turn:[-58,-65]},
  vau:{turn:[-66,-75]},
  'praia-da-rocha':{turn:[60,75]},          // the harbour wall in the east, the rights come towards the camera
};
const lookAt=(id,wide)=>{
  const {turn=-35,...rest}=looks[id] ?? {};
  return {rise:wide ? .8 : .55,side:.5,near:18,...rest,turn:(Array.isArray(turn) ? turn[+wide] : turn)*Math.PI/180};
};
// Everything of a day that has to be in the picture: every surfer at every light hour and the breaking
// crest with its shoulder, and per share of a ride how far it goes. Metres around the break, z towards the sand.
// The shorter the share, the fewer of those who wait beside the peak have to be in the picture.
const rideShares=[1,.8,.6,.45,.3,.2], besidePeak=[26,26,22,17,12,9];
function dayCloud(spot,date=day()) {
  const section=breakFrame(spot), people=rideShares.map(()=>[]), paths=rideShares.map(()=>[]), grounds=[];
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
    // Every swell carries those who wait towards the sand and back out.
    const drift=Math.min(.72/k,excursion);
    for (const {x,z} of bases) people.forEach((list,i)=>{ if (Math.abs(x)<besidePeak[i]) for (const move of [-drift,drift]) { at(x,0,z+move,list); at(x,1.1,z+move,list); } });
    // Rides run up to 30 m along the beach, and closer to the sand the bigger the wave (measured over whole sets).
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
// How far the camera has to stand above the water to see over the land between it and what it looks at.
// `span` is the level distance, `land(t)` the height of the ground on the way, 0 at the focus, 1 below the camera.
function clearView(span,land) {
  let top=0;
  for (let i=4;i<32;i++) {
    const t=i/32, y=land(t), u=Math.min(1,Math.max(0,y/12)), v=Math.min(1,Math.max(0,(t-.125)/.125));
    if (y>0) top=Math.max(top,(y+(4+.07*span*t*(1-t))*u*u*(3-2*u))*v*v*(3-2*v)/t);
  }
  return top;
}
// Whether anything between these points lies under the buttons at the lower right.
function covers(points,{left,top}) {
  const under=points.filter(p=>p[1]>top), beside=points.filter(p=>p[0]>left);
  return under.some(([x,y])=>x>left || beside.some(([u,v])=>v>top || y+(v-y)*(left-x)/(u-x)>top));
}
// Solve the camera: as near as it can stand while the whole cloud lies in the free box, and as high as the
// box allows (`rise` 1) or low over the water (0). `box`: w, h of the canvas; left, right, bottom of the free
// part; `sky` the row of the horizon, or `roof` the highest one allowed; `corner` {left,top} the buttons.
function frameShot(cloud,look,box,focal,reach=.4) {
  const s=Math.sin(look.turn), c=Math.cos(look.turn), {w,h,corner}=box;
  const all=cloud.points.map(([x,y,z])=>[c*x-s*z,y,-s*x-c*z]);
  let first=Infinity, last=-Infinity;
  for (const p of all) { first=Math.min(first,p[2]); last=Math.max(last,p[2]); }
  const low=Math.max(2.4,1.2+1.4*cloud.high);      // over the crest to those who wait behind it
  let best=null;
  for (let near=look.near;near<420;near*=1.03) {
    const start=near-first, axis=reach*(last-first)+near;
    // The place of the camera across the view, then where everything lands from there.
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
        const x=c*across+s*start, z=-s*across+c*start;                         // the camera over the ground
        if (height<cloud.ground(x,z)+3.5) return null;      // the drawn cliffs stand a little above the survey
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
  // The point the camera turns about lies on the water. Land under it would lift the camera out of this picture.
  return best && reach>0 && cloud.ground(best.x,best.z)>0 ? frameShot(cloud,look,box,focal,Math.max(0,reach-.13)) ?? best : best;
}

// The view of a beach on one day. Where a cliff or a dune stands in the way at some tide, turn towards the water step by step.
// The whole ride is in the picture as long as a metre at the peak stays 24 px tall on a computer and 15 px on a phone.
// Otherwise its last fifth may leave the free part. A phone comes closer still, or a head high wave would be a
// line ten pixels tall: there it shows the peak, and the ends of the line-up and of long rides lie outside.
function findShot(spot,look,box,focal,date) {
  const {shares,...cloud}=dayCloud(spot,date), wide=box.w>box.h;
  for (const step of [0,1,-1,2,-2,3,-3,4,-4,5,6,7,8]) {
    const turned={...look,turn:look.turn+step*Math.sign(look.turn||1)*Math.PI/18};
    let shot=null;
    for (const points of wide ? shares.slice(0,2) : shares) {
      shot=frameShot({...cloud,points},turned,box,focal) ?? shot;
      if (shot?.head>=(wide ? 24 : 15)) break;
    }
    if (shot) return {look:turned,shot,step};
  }
  return {look,shot:{x:0,z:-22,axis:60,height:9,shift:box.sky==null ? .5 : (box.sky+focal*.15)/box.h,head:0},step:99};
}

// Mesh a distance field given in millimetres. One vertex per crossed cell,
// moved onto the surface, with its normal from the field itself. The three
// numbers of paint(x,y,z,open) become the vertex colour. open is 1 on exposed
// skin and falls to 0 in a fold. `axes` holds the grid lines along x, y and z,
// so cells can be small where the shape needs them. With `spread` the lines of
// x and y fan out along z, each plane that many times as wide.
function carve(T,field,axes,paint,spread=null) {
  const [X,Y,Z]=axes, S=spread ?? Z.map(()=>1), n=axes.map(a=>a.length), row=n[0], page=n[0]*n[1];
  const values=new Float32Array(page*n[2]), ids=new Int32Array(values.length).fill(-1);
  // Test blocks of 4 x 4 x 4 samples first. Most lie wholly in or out.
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
    // Mean of the crossings on the twelve edges of the cell.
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
    // Blended shapes stretch the distance, so measure it against the slope at the surface.
    // Without that a gentle hollow of the cheek came out as dark as a fold.
    const open=Math.max(0,Math.min(1,(.5*field(x+7*nx,y+7*ny,z+7*nz)/7+.5*field(x+18*nx,y+18*ny,z+18*nz)/18)/steep));
    xyz.push(.001*x,.001*y,.001*z);
    normals.push(nx,ny,nz);
    rgb.push(...paint(x,y,z,open));
  }
  // Join the four cells round every crossed grid edge.
  const steps=[1,row,page];
  for (let k=1;k<n[2]-1;k++) for (let j=1;j<n[1]-1;j++) for (let h=1;h<n[0]-1;h++) {
    const at=h+j*row+k*page;
    for (let a=0;a<3;a++) {
      const from=values[at]<0;
      if (from===values[at+steps[a]]<0) continue;
      const u=steps[(a+1)%3], v=steps[(a+2)%3];
      const [p,q,r,s]=[ids[at-u-v],ids[at-v],ids[at],ids[at-u]];
      // Fold the quad where its corners agree most, or ridges turn into saw teeth.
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
// Grid lines from one end to the other: `fine` apart between a and b, and from there each step a third
// wider than the last up to `coarse`.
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
// A rounded cone from a to b.
const digit=(x,y,z,ax,ay,az,bx,by,bz,ra,rb)=>{
  const ux=bx-ax,uy=by-ay,uz=bz-az, px=x-ax,py=y-ay,pz=z-az;
  const t=Math.max(0,Math.min(1,(px*ux+py*uy+pz*uz)/(ux*ux+uy*uy+uz*uz)));
  return Math.hypot(px-t*ux,py-t*uy,pz-t*uz)-ra-t*(rb-ra);
};
// Skin in a fold is lit by the skin beside it, so it turns redder, not grey. `red` is the blood under it.
const folded=(open,depth,red,r=1,g=1,b=1)=>{
  const shut=depth*(1-open);
  return [r*(1-.8*shut),g*(1-shut)*(1-.10*red),b*(1-1.04*shut)*(1-.10*red)];
};
// Adult proportions after the NIOSH head and face survey: 238 mm from chin
// to crown, pupils 64 mm apart, 140 mm across the cheekbones, 108 mm across the
// corners of the jaw, 70 mm from chin to nose. The origin sits between the ears.
// +z looks ahead.
// How far a place lies above the hairline, in millimetres: across the forehead, back at the
// temples, down before the ear, round it and to the nape. Pairs of angle from the front and height.
const hairline=[[0,68],[.22,71],[.45,77],[.68,72],[.84,52],[.98,38],[1.10,16],[1.18,-6],[1.30,-10],[1.42,20],[1.62,24],[1.80,0],[2.0,-30],[2.4,-50],[3.2,-58]];
function aboveHairline(ax,y,z) {
  const turn=Math.atan2(ax,z+8);
  let i=1;
  while (i<hairline.length-1 && hairline[i][0]<turn) i++;
  const [a,low]=hairline[i-1], [b,high]=hairline[i], t=Math.min(1,(turn-a)/(b-a)), rise=(high-low)/(b-a)/80;
  return (y-low-(high-low)*t*t*(3-2*t))/Math.hypot(1,rise);
}
// `rough` is the cell of a coarse mesh in millimetres. It leaves out what would fall between its lines.
function headField(x,y,z,rough=0) {
  const ax=Math.abs(x);
  // Every condition below lies where the shape behind it no longer reaches, or it would leave a step.
  // Skull and forehead, with the hair lying wet on them in uneven locks.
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
  // Middle of the face, the jaw from the ear to the chin, and the cheek that fills it.
  if (z>-72 && y<72) {
    d=softMin(d,ellipsoid(x,y+20,z-20,61,58,57),26);
    d=softMin(d,ellipsoid(x,y+58,z-42,38,42,41),26);
    d=softMin(d,digit(ax,y,z,54,-18,-2,42,-64,6,12,11),24);
    d=softMin(d,digit(ax,y,z,42,-64,6,12,-97,63,11,13),22);
    d=softMin(d,ellipsoid(ax-32,y+42,z-38,24,30,28),24);
    // Cheekbone back to the ear.
    d=softMin(d,digit(ax,y,z,42,-19,57,62,-9,18,12,8),22);
  }
  // Cords of the neck from behind the ear to the collarbones. It ends round, inside the collar at any turn.
  if (y<0) d=softMin(d,digit(ax,y,z,48,-34,-22,12,-120,-14,10,7),16);
  if (z>16) {
    d=softMin(d,ellipsoid(x,y+98,z-68,19,13,16),14);
    d=softMin(d,digit(ax,y,z,7,17,76,46,18,56,8,8),18);
    // Eye sockets, then the lidded eyes.
    d=-softMin(-d,ellipsoid(ax-31,y-2,z-90,17,10,15),15);
    d=softMin(d,ellipsoid(ax-32,y-2,z-63,16,13,13.5),4);
    // Nose: bridge, tip, wings, nostrils.
    d=softMin(d,digit(x,y,z,0,13,77,0,-28,95,6,6.5),13);
    d=softMin(d,ellipsoid(x,y+33,z-96,8.5,7.5,9),8);
    d=softMin(d,ellipsoid(ax-10.5,y+35,z-84,6,6.5,9.5),8);
    if (rough<6) d=-softMin(-d,ellipsoid(ax-6,y+43.5,z-89,3.2,2.8,5),4);
    // Lips either side of a crease, and the hollow above the chin.
    d=softMin(d,digit(ax,y,z,0,-59.5,79,21,-63.5,66,6,3.4),10);
    d=softMin(d,digit(ax,y,z,0,-70.5,77.5,19,-67,66,7,4),10);
    if (rough<6) d=-softMin(-d,digit(ax,y,z,0,-65,88.5,21,-65.4,75,1.6,.8),5);
    d=-softMin(-d,ellipsoid(x,y+82,z-90,17,5,8),12);
  }
  // Ears lean back and away from the skull. The rim stands round the bowl.
  if (ax>50 && z<30) {
    const ex=ax-73-.30*(-z-6), ey=y+4, ez=z+12+.22*(y+4), slim=1+.009*Math.max(0,-ey);
    let ear=ellipsoid(ex,ey,ez*slim,6.5+.35*rough,30.5,18);
    if (!rough) ear=-softMin(-ear,ellipsoid(ex-7.5,ey-3,ez-1,6.5,19,10.5),4);
    d=softMin(d,ear,8+rough);
  }
  return Math.max(d,-152-y);
}
// Its vertices carry the light that reaches a place, the blood under the skin and the distance from the
// hairline (20 mm to 1), because hair, lids and brows end between them. The shader draws the colours.
// Half of the triangles lie between the brows and the chin: the grid fans out behind the face.
function headShape(T,cell) {
  const coarse=Math.min(2.4*cell,20), z=gridLines(-142,122,cell,coarse,58,102);
  const spread=z.map(v=>{ const t=Math.max(0,Math.min(1,(62-v)/150)); return 1+1.25*t*t*(3-2*t); });
  const rough=cell>4 ? Math.min(cell,16) : 0;
  return carve(T,(x,y,z)=>headField(x,y,z,rough),[gridLines(-88,88,cell,coarse,-42,42),gridLines(-148,150,cell,coarse,-86,26),z],(x,y,z,open)=>{
    const ax=Math.abs(x), near=(a,b,c,r)=>Math.max(0,1-Math.hypot(ax-a,y-b,z-c)/r);
    // Blood shows in the lips, ears, nose and cheeks.
    const lip=z>56 ? Math.max(0,1-Math.hypot(x/25,(y+65)/8.5)) : 0;
    const blood=1.1*Math.min(.75,1.6*lip)+.55*near(44,-26,62,36)+.55*near(0,-30,98,26)+(ax>74 && y<35 && z<14 ? .5 : 0);
    return [open,Math.min(1,blood),Math.max(-1,Math.min(1,aboveHairline(ax,y,z)/20))];
  },spread);
}
// A relaxed open hand. Fingers along +y, palm toward +z, thumb on +x.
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
  // The four long bones of the palm, the heel and the ball of the thumb.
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
    // Redder knuckles and fingertips. The sun does not tan a palm.
    const palm=Math.max(0,Math.min(1,(z-2-.14*Math.max(0,y-50))/9)), red=.5*Math.max(0,1-Math.abs(y-52)/14)+(y>112 ? .5 : 0);
    return folded(open,.40,.9*red,1+.10*palm,1+.17*palm,1+.20*palm);
  });
}
// A bare left or right foot flat on the deck: ankle over the origin, toes
// along +z, big toe on +x, sole at y = -41.
function footField(x,y,z) {
  let d=digit(x,y,z,0,48,-3,0,4,-6,31,33);
  d=softMin(d,ellipsoid(x,y+14,z+34,29,27,30),18);
  d=softMin(d,digit(x,y,z,1,-4,8,8,-24,98,30,17),18);
  d=softMin(d,digit(x,y,z,-10,-18,0,-20,-29,92,22,14),14);
  d=softMin(d,ellipsoid(x-22,y+27,z-112,20,14,24),12);
  d=softMin(d,ellipsoid(x+14,y+29,z-103,24,12,24),12);
  // Ankle bones and the tendon to the heel.
  d=softMin(d,ellipsoid(Math.abs(x)-31,y-6,z+6,8,12,11),9);
  d=softMin(d,digit(x,y,z,0,44,-28,0,-8,-49,10,14),14);
  let toes=digit(x,y,z,29,-28,122,27,-31,160,12.5,11);
  for (const [a,b,h,r] of [[11,9,161,8.6],[-4,-7,153,8.1],[-18,-22,142,7.6],[-31,-35,128,7.2]])
    toes=Math.min(toes,digit(x,y,z,a,-28,112,b,-32,h,r+.8,r));
  d=softMin(d,toes,4);
  // Hollow under the arch, flat where it bears weight.
  d=-softMin(-d,ellipsoid(x-30,y+44,z-42,20,13,36),10);
  return -softMin(-d,y+41,3);
}
function footShape(T,cell) {
  return carve(T,footField,[gridLines(-56,56,cell),gridLines(-48,62,cell),gridLines(-74,184,cell)],(x,y,z,open)=>{
    const red=(z>126 ? .5 : 0)+(z<-44 ? .4 : 0);
    // Nails catch the light on top of each toe.
    const nail=z>146-.42*Math.abs(x-27) && y>-24 && open>.7 ? 1.12 : 1;
    return folded(open,.42,red,nail,nail,nail);
  });
}

// Illustrative surfers for scale. The board samples the same surface
// as the water mesh, including the shoreward displacement of steep crests.
function makeRider(T,scene,sea,camera,volume) {
  // One metre per cell, centred on the camera. The board offset in a
  // cell keeps shader cost independent of the number of waiting surfers.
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
    // Project the board axis from the same bow and tail as the rider mesh.
    const dx=.75*Math.sin(yaw),dz=.75*Math.cos(yaw);
    const axis=Math.atan2(2*dx,riderZ(sea,x+dx,dz)-riderZ(sea,x-dx,-dz));
    const heading=Math.round((axis+tau)%tau*255/tau);
    // Signed ±2.5 m relative to the cell centre, 51 steps per metre.
    for(let j=b-2;j<=b+2;j++) for(let i=a-2;i<=a+2;i++){
      const k=4*(i+64*j);
      cells[k]=Math.round((x-ox-i+2)*51);
      cells[k+1]=Math.round((z-oz-j+2)*51);
      cells[k+2]=heading;
      cells[k+3]=Math.round(255*amount);
    }
  }
  const anchor = new T.Vector3(), angles = new T.Vector2(), dive = new T.Vector2();
  const material = new T.ShaderMaterial({
    vertexColors:true,
    uniforms:sea,extensions:{derivatives:true},
    vertexShader: `
      uniform highp sampler2D footing;
      attribute vec2 foot;                 // column of the footing and how calm, 0 to .45, then lean
      attribute vec4 duck;
#ifdef JACKET
      attribute vec4 flex;                 // bend of the back, twist, female
#endif
      varying vec4 materialNormal;
      varying vec3 toEye, onBody, local;
      varying vec3 tint, baked;
      varying float level, height, ground;
      void main(){
        // The water under the bow, the tail and the middle, found once for each board: see footings.
        int column=int(foot.x+.01);
        vec3 set=texelFetch(footing,ivec2(column,3),0).xyz, origin=vec3(set.x,0.,set.y);
        vec2 pose=vec2(set.z,foot.y);
        vec3 dir = vec3(sin(pose.x),0.,cos(pose.x));
        vec3 bow=texelFetch(footing,ivec2(column,0),0).xyz, tail=texelFetch(footing,ivec2(column,1),0).xyz;
        vec4 middle=texelFetch(footing,ivec2(column,2),0);
        vec3 surface=middle.xyz;
        vec3 centre = surface;
        centre.y = mix(centre.y,-.55,duck.x);
        // Only whoever rides points straight down a steep face. A board at rest lies flatter and lets the crest run under it.
        vec3 lie=normalize(bow-tail);
        float most=mix(.85,.27,fract(foot.x+.01)/.46);
        lie.y=clamp(lie.y,-most,most);
        vec3 forward = normalize(mix(normalize(lie),dir,min(1.,duck.x))+vec3(0.,duck.y,0.));
        // A planted foot follows the fixed, curved coastline. Remove
        // both orbital displacement and board pitch during the transfer.
        if(duck.w>0.){
          centre=mix(centre,origin-vec3(0.,0.,middle.w),duck.w);
          forward=normalize(mix(forward,dir,duck.w));
        }
        vec3 right = normalize(cross(vec3(0.,1.,0.),forward));
        vec3 up = cross(forward,right);
        // A straight board bridges the hollow of a steep face. Set on the water
        // at its middle alone, both ends would cut into the wave.
        centre+=up*max(0.,dot(.5*(bow+tail)-surface,up))*(1.-min(1.,duck.x))*(1.-duck.w);
        mat3 basis = mat3(right*cos(pose.y)+up*sin(pose.y),up*cos(pose.y)-right*sin(pose.y),forward);
        vec3 form=position, facing=normal;
#ifdef JACKET
        // y runs from the hip, 0, to the collar, 1. A woman has a narrower waist, wider hips and a bust.
        float y=position.y, up1=clamp(y,0.,1.);
        vec4 off=vec4((y+.02)/.20,(y-.40)/.17,(y-.665)/.105,(abs(position.x)-.070)/.062), near=exp(-off*off);
        float hips=near.x, waist=near.y;
        form.x*=1.+flex.z*(.105*hips-.115*waist);
        form.z*=1.+flex.z*(.06*hips-.10*waist);
        float swell=flex.z*near.z*near.w*step(0.,position.z);
        form.z+=.036*swell;
        facing.y+=3.*swell*(y-.665);
        // The hips face another way than the shoulders, most of the turn is in the lower back.
        float turned=-flex.y*(1.-smoothstep(-.05,.80,y)), ct=cos(turned), st=sin(turned);
        form.xz=vec2(ct*form.x+st*form.z,ct*form.z-st*form.x);
        facing.xz=vec2(ct*facing.x+st*facing.z,ct*facing.z-st*facing.x);
        // The spine is an arc: its middle lies in front of the straight line, or behind it.
        form.z+=flex.x*(y<0. ? 3.*y : y>1. ? 3.*(1.-y) : 4.*y*(1.-y));
        facing.y-=facing.z*flex.x*4.*(1.-2.*up1);
#endif
        vec3 p = centre + basis*(instanceMatrix*vec4(form,1.)).xyz;
        mat3 m = mat3(instanceMatrix);
        vec3 n = normalize(basis*m*(facing/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
        // Clip the mirror at this board's local waterline, before the
        // dive and board trim. The crest and trough move through sea level.
        level=dot(p-surface,cross(bow-tail,right));
        height=p.y-surface.y;
        // What lies under the figure throws light back: water .06 of it, the dry sand of a walker ashore .40.
        ground=mix(.06,.40,clamp(duck.w,0.,1.));
        // Metres on the board's own axes, for folds, seams and stringer.
        onBody=(instanceMatrix*vec4(position,1.)).xyz;
        local=1000.*position;
#ifdef FACE
        // A head carries other things than a colour in its vertices (headShape).
        tint=instanceColor; baked=color;
#else
        tint=instanceColor*color; baked=vec3(1.);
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
        if (cameraPosition.y<0.) {
          if(level<0.) discard;
          // Both mirrors use the same projection. The figure target has
          // twice the resolution in each dimension of the cliff depth.
          float cliff=texelFetch(shoreDepth,ivec2(gl_FragCoord.xy*.5),0).r;
          if(gl_FragCoord.z>cliff) discard;
        }
        vec3 n=normalize(materialNormal.xyz), v=normalize(toEye);
        float gloss=materialNormal.w, range=length(toEye);
        vec3 paint=tint;
        float moist=0., relief=0.;
#ifdef JACKET
        // A coloured panel on the chest and back, black neoprene round it,
        // glued and stitched seams between. y runs from the seat to the neck.
        vec3 cut=.001*local;
        float turnTo=abs(cut.z)/max(.001,length(cut.xz)), side=turnTo-.62-.22*(cut.y-.5)*(cut.y-.5);
        float ends=min(cut.y-.24,.83-.10*turnTo-cut.y), inPanel=min(side*.16,ends*.55);
        float blur=max(.0008,fwidth(inPanel));
        paint=mix(vec3(.13,.14,.15)*(paint.r+paint.g+paint.b)/max(.001,tint.r+tint.g+tint.b),paint*.80,smoothstep(-blur,blur,inPanel));
        paint=mix(paint,vec3(.22,.24,.26),.55*(1.-smoothstep(.0015,.0015+2.*blur,abs(inPanel))));
        // Skin or a shirt until the suit is on.
        paint=mix(tint,paint,step(.5,gloss));
#endif
#ifdef FACE
        // Millimetres from the middle of the head, eyes 64 mm apart. Drawn
        // here because hairs, lids and lashes are finer than the mesh.
        // They fade once a pixel spans several millimetres. Sampled thinner
        // than that they turn into smudges.
        float grain=.5*(length(dFdx(local))+length(dFdy(local)));
        float across=abs(local.x), drawn=1.-smoothstep(2.2,7.5,grain);
        // Hair runs from the crown forward and down.
        vec2 comb=vec2(atan(across,abs(local.z+20.)<.01 ? .01 : local.z+20.)*1.9,local.y*.0035+local.z*.0016);
        float lock=texture2D(foamTile,comb).b, strand=texture2D(foamTile,comb*vec2(3.1,1.3)+.37).g;
        // Some dark, some brown, some bleached by sun and salt. Always damp.
        float woman=1.-step(.13,materialNormal.w), fair=clamp((materialNormal.w-mix(.14,.08,woman))*25.,0.,1.);
        vec3 mane=fair<.5 ? mix(vec3(.135,.108,.090),vec3(.225,.165,.120),2.*fair) : mix(vec3(.225,.165,.120),vec3(.365,.280,.195),2.*fair-1.);
        mane*=(.72+.42*smoothstep(.25,.75,lock))*(.84+.32*strand)*(.45+.55*baked.x);
        float hair=smoothstep(-.12,.26,baked.z+drawn*(.7*lock+.35*strand-.52));
        // Skin: blotches a few centimetres wide, paler under the chin where the sun does not reach.
        float shut=1.-baked.x;
        paint*=vec3(1.-.40*shut,1.-.52*shut,1.-.54*shut);
        paint*=1.+.10*(texture2D(foamTile,local.xy*.0061+local.z*.0043).b-.5);
        paint*=mix(vec3(1.),vec3(1.,.86,.86),baked.y);
        paint*=1.+.05*(1.-smoothstep(-118.,-92.,local.y));
        vec3 plain=paint;
        if(local.z>20.){
          vec2 eye=vec2(across-32.,local.y-2.);
          // Half closed against the glare, the outer corner a little higher.
          float open=2.7*(1.-eye.x*eye.x/182.), rim=eye.y-.4-.04*eye.x, inside=step(abs(eye.x),13.4);
          float ball=(1.-smoothstep(-.7,.7,abs(rim)-open))*inside;
          float iris=length(vec2(across-31.4,local.y-2.8));
          vec3 white=vec3(.56,.52,.49)*(1.-.5*smoothstep(-1.,3.,rim));
          vec3 pupil=mix(vec3(.015),mix(vec3(.13,.085,.055),vec3(.20,.21,.19),fair*fair),smoothstep(2.1,2.9,iris));
          paint=mix(paint,mix(pupil,white,smoothstep(5.0,6.3,iris)),ball);
          moist=.8*ball;
          // Upper lashes, the fold of the lid and the shadow under the eye.
          paint*=1.-(.56+.25*woman)*(1.-smoothstep(.1,1.5+.7*woman,abs(rim-open)))*inside*step(0.,rim+1.);
          paint*=1.-.20*(1.-smoothstep(.3,2.0,abs(rim-open-3.6)))*inside;
          paint*=1.-.09*(1.-smoothstep(0.,5.,abs(eye.y+8.5)))*(1.-smoothstep(6.,15.,abs(eye.x)));
          float arch=17.5+3.2*sin(clamp((across-13.)/37.,0.,1.)*2.6), hairs=texture2D(foamTile,vec2(local.x*.05,local.y*.02)).b;
          float thick=(3.-1.2*woman)*smoothstep(10.,20.,across)*(1.-.75*smoothstep(28.,52.,across));
          float brow=(1.-smoothstep(-1.6,2.4,abs(local.y-arch)-thick))*(.45+.7*hairs)*(1.-smoothstep(44.,54.,across))*smoothstep(9.,17.,across);
          paint=mix(paint,mane+.10*paint,clamp(.85*brow,0.,1.));
          // A day or two of beard, and the line where the lips meet.
          float beard=(1.-smoothstep(-58.,-34.,local.y))*smoothstep(-126.,-104.,local.y)
            +.8*(1.-smoothstep(-44.,-36.,local.y))*(1.-smoothstep(14.,28.,across));
          beard*=(1.-woman)*smoothstep(.95,1.5,length(vec2(across/25.,(local.y+65.)/9.)))*smoothstep(20.,44.,local.z);
          paint*=1.-min(1.,beard)*vec3(.11,.09,.07)*(.55+.9*texture2D(foamTile,local.xy*.05+local.z*.02).g);
          paint*=1.-.50*(1.-smoothstep(.2,1.7,abs(local.y+64.9+.0016*across*across)))*(1.-smoothstep(18.,26.,across));
          // From further off only the brows and the shade of the eyes remain.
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
        float board=step(.95,gloss), skin=1.-step(.2,gloss), near=1.-smoothstep(14.,42.,range);
        // Drops of white water let the light through and have no dark side.
        float drop=step(.91,gloss)-board;
        n=normalize(n+drop*(1.5*sunDir+vec3(0.,1.5,0.)));
        // Neoprene creases across each limb and beads with water. The hull
        // stays smooth apart from its stringer and a worn coat of wax.
        vec3 folds=texture2D(foamTile,onBody.xy*vec2(.9,1.5)+onBody.zz*vec2(1.2,.5)).rgb;
        float cloth=(1.-board)*(1.-skin)*(1.-drop);
        vec3 px=dFdx(toEye), py=dFdy(toEye), g=cross(px,py);
        float area=max(1.e-9,length(g));
        g/=area;
        float crease=(.0055*cloth+.002*skin)*near*folds.b+relief;
        vec3 slope=(dFdx(crease)*cross(py,g)+dFdy(crease)*cross(g,px))/area;
        // toEye runs against the surface position, which turns the sign.
        n=normalize(n+clamp(slope,-.9,.9)*sign(dot(g,n)));
        paint*=mix(1.,.84+.30*folds.b,cloth);
        if(board>.5){
          float top=smoothstep(.25,.7,n.y);
          // The stringer, never thinner than a pixel but then fainter, or it breaks into dashes.
          float fat=max(.0035,.9*fwidth(onBody.x));
          paint=mix(paint,paint*vec3(.55,.42,.30),top*min(1.,.0045/fat)*(1.-smoothstep(.4*fat,fat,abs(onBody.x))));
          paint*=1.-.06*top*smoothstep(.45,.8,texture2D(foamTile,onBody.xz*1.7).g)*step(-.35,onBody.z)*step(onBody.z,.35);
        }
        float sky=.5+.5*n.y;
        float cosine=dot(n,sunDir);
        // Light passes round the terminator in skin, hardly in neoprene or the hull.
        float wrap=.25*skin;
        float lit=max(0.,(cosine+wrap)/(1.+wrap))*directSun;
        // The cliff can shade the lineup. Keep the skylight and wet rim.
        if(directSun>0.) lit*=(1.-landShadow(cameraPosition-toEye,vec3(0.,1.,0.)))*(1.-swellShade(cameraPosition-toEye+vec3(0.,.3,0.)));
        // The light of a walker on the sand (beachgoers()), less of the sky in the hollow between the body
        // and the water, and from below what the water or the sand throws back.
        float hollow=mix(.62,1.,smoothstep(-.05,.45,height+.35*n.y));
        vec3 c=paint*daylight((vec3(.58,.61,.66)+.14*n.y)*hollow*sceneTint[6],vec3(.72,.63,.50),lit,n.y,ground,cosine);
        // Light enters skin and reddens where it turns away from the sun.
        c+=skin*paint*vec3(.10,.025,.01)*directSun*smoothstep(-.35,.1,cosine)*(1.-smoothstep(.1,.5,cosine));
        float edge=pow(1.-clamp(dot(n,v),0.,1.),4.);
        float glint=pow(max(0.,dot(reflect(-v,n),sunDir)),mix(10.,86.,gloss*gloss));
        c+=sceneTint[6]*vec3(.65,.83,1.)*gloss*(.055*sky*sky+.30*edge)*hollow;
        // Wet neoprene mirrors the sky along its edges and on the crests of its folds.
        c+=sceneTint[6]*vec3(.62,.78,.94)*cloth*(.17*edge+.035*sky*sky*(.4+1.2*folds.b))*hollow;
        float wetness=max(.22*cloth*near*smoothstep(.40,.90,folds.b),max(.9*moist,skin*near*(.05+.07*folds.g)));
        c+=sceneTint[5]*vec3(1.,.94,.81)*lit*((.08+.64*gloss*mix(1.,.34,cloth))*glint+.55*wetness*pow(max(0.,dot(reflect(-v,n),sunDir)),12.));
        if(cameraPosition.y<0.) {
          // Keep red and the luminance-weighted green/blue average. Store
          // mirror depth d/(d+32 m) in blue so it filters with coverage.
          gl_FragColor=vec4(c.r,mix(c.g,c.b,.17),1./(1.+32.*gl_FragCoord.w),1.);
        } else if(sinking>0.) {
          // For the water: one over the distance, negative for what is out of the water, or a
          // surfer in the air would show through the crest before him.
          gl_FragColor=vec4(c,level<.1 ? gl_FragCoord.w : -gl_FragCoord.w);
        } else gl_FragColor=vec4(c*sceneTint[0],1.);
      }`
  });
  const model = new T.Group();
  scene.add(model);
  // Every corner of a surfer needs the wave under the board, at three points. They are the same for
  // all of his parts, so work them out once for each place and heading, into a small picture. .w of
  // the middle is the bend of the bay there. The fourth row keeps the place and heading themselves.
  // .w of the bow, the tail and the fourth row (at the middle) is how far the face there is turned onto
  // its upright wall (turned, overturned()): a board belongs where it is at most .5.
  const mostFootings=512, footingRows=4, footings=new T.BufferGeometry(), under=new Float32Array(3*footingRows*mostFootings);
  let footed=0, footedAt=[];
  footings.setAttribute('position',new T.BufferAttribute(under,3));
  footings.setAttribute('slot',new T.BufferAttribute(Float32Array.from({length:2*footingRows*mostFootings},(_,i)=>{ const n=i>>1; return i%2 ? n%footingRows : Math.floor(n/footingRows); }),2));
  const footingView=new T.WebGLRenderTarget(mostFootings,footingRows,{type:T.FloatType,depthBuffer:false}), overhead=new T.Camera();
  const footingPoints=new T.Points(footings,new T.ShaderMaterial({uniforms:sea,depthTest:false,depthWrite:false,
    vertexShader:waves+bedShader+`
      attribute vec2 slot;
      varying vec4 found;
      void main(){
        vec4 unused;
        vec3 dir=vec3(sin(position.z),0.,cos(position.z));
        found.xyz=surfaceAt(vec3(position.x,0.,position.y)+(slot.y<.5 ? .75 : slot.y<1.5 ? -.75 : 0.)*dir,unused);
        found.y=overBed(found.xyz);
        found.w=slot.y>1.5 && slot.y<2.5 ? (halfWidth>0. ? contour(position.x) : 0.) : turned;
        if(slot.y>2.5) found.xyz=position;
        gl_PointSize=1.;
        gl_Position=vec4(2.*(slot+.5)/vec2(${mostFootings.toFixed(1)},${footingRows.toFixed(1)})-1.,0.,1.);
      }`,
    fragmentShader:'varying vec4 found;void main(){gl_FragColor=found;}'}));
  footingPoints.frustumCulled=false;
  // The column of this place, a new one unless the last part was put there too.
  function footingOf(x,z,yaw) {
    if (footed && footedAt[0]===x && footedAt[1]===z && footedAt[2]===yaw) return footed-1;
    if (footed<mostFootings) footed++;
    footedAt=[x,z,yaw];
    for (let i=0;i<footingRows;i++) under.set(footedAt,3*(footingRows*(footed-1)+i));
    return footed-1;
  }
  // Once the sea of this picture is set, before the first pass that shows a surfer.
  function stand(renderer) {
    if (!footed) return;
    footings.setDrawRange(0,footingRows*footed);
    footings.attributes.position.needsUpdate=true;
    renderer.setRenderTarget(footingView);
    renderer.render(footingPoints,overhead);
    renderer.setRenderTarget(null);
    const asked=probes.length;
    if (asked) renderer.read(footingView,asked,(data,row)=>{
      if (!probes.length) return;
      const at=(k,i)=>[0,1,2].map(j=>data[row*k+4*i+j]);
      felt=Array.from({length:asked},(_,i)=>({bow:at(0,i),tail:at(1,i),middle:at(2,i),asked:at(3,i)}));
    });
  }
  // What the camera of web/cinema.js wants to know of the water: places that stand before all surfers in the same picture, and
  // what came back from the graphics card for them.
  let probes=[], felt=[];
  const probe=list=>{ if (!list.length) felt=[]; probes=list; };
  // Eyes, brows and beard are drawn on the skin of the near meshes.
  const face=material.clone();
  face.uniforms=sea;
  face.side=material.side=T.DoubleSide;
  face.defines={FACE:1};
  const jacket=material.clone();
  jacket.uniforms=sea;
  jacket.defines={JACKET:1};
  const misty=material.clone();
  misty.uniforms=sea;
  sea.footing={value:footingView.texture};      // after the copies: three.js cannot copy it
  function batch(geometry,capacity,surface=material) {
    // Without colours of its own a mesh would be black.
    if (!geometry.attributes.color) geometry.setAttribute('color',new T.Float32BufferAttribute(new Array(3*geometry.attributes.position.count).fill(1),3));
    if (surface===jacket) geometry.setAttribute('flex',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
    geometry.setAttribute('duck',new T.InstancedBufferAttribute(new Float32Array(capacity*4),4));
    geometry.setAttribute('foot',new T.InstancedBufferAttribute(new Float32Array(capacity*2),2));
    const mesh = new T.InstancedMesh(geometry,surface,capacity);
    // Compile with the instanceColor attribute before the first pose.
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3);
    mesh.count = 0;
    mesh.frustumCulled = false;
    model.add(mesh);
    return mesh;
  }
  const cordBits=12;
  const rounded = batch(new T.SphereGeometry(1,16,11),(4+20+cordBits+12)*maxPeople+26*8);
  // Spray, in two shapes: a soft patch of six triangles with a bright middle and a dark rim, for a sheet of water and for the
  // mist, and a handful of drops of mixed size that are laid and stretched together. Each adds its own light and covers as
  // much of what is behind it (a screen blend), so none of them has an edge, they need no order, and one that fades is
  // simply dark. They have no place in the mirror, the depth and the picture of what is under water, see simplified().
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
  // Limbs as stations from the upper joint to the lower one: position,
  // radius and how far the muscle leans to the front, in metres for a limb
  // of the given length. Neighbours share the radius of their joint, so a
  // bent knee closes without a step.
  const anatomy={
    thigh:[.431,[0,.090,-.004],[.14,.093,.002],[.32,.089,.010],[.52,.079,.010],[.72,.067,.005],[.88,.060,.002],[1,.058,0]],
    calf:[.379,[0,.058,0],[.10,.056,-.002],[.24,.060,-.010],[.38,.059,-.013],[.56,.050,-.009],[.76,.041,-.003],[1,.037,0]],
    upper:[.33,[0,.050,-.002],[.16,.056,0],[.34,.052,.003],[.55,.050,.006],[.78,.044,.003],[1,.041,0]],
    fore:[.33,[0,.041,0],[.13,.045,.002],[.28,.044,.003],[.52,.037,.001],[.78,.030,0],[1,.0285,0]]};
  function limbShape(name,low=false) {
    const [length,...rings]=anatomy[name], [first,last]=[rings[0],rings.at(-1)];
    // Round caps lie inside the neighbouring limb.
    const path=low ? rings.filter((_,i)=>i%2===0 || i===rings.length-1) : rings.flatMap((q,i)=>{
      const next=rings[i+1];
      return next ? [q,q.map((v,k)=>{
        // Fair the stations through their halfway points.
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
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(new Array(xyz.length).fill(1),3));
    g.setIndex(faces);
    g.computeVertexNormals();
    return g;
  }
  const bones=Object.fromEntries(Object.keys(anatomy).map(name=>[name,batch(limbShape(name),2*(maxPeople+1))]));
  // Close to the camera a few surfers get finely meshed skin. Everybody
  // else shares a light version of the same shapes, so nothing changes
  // outline when somebody drifts across the limit.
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
  // One suit from seat to collar. Height follows the spine, half-width
  // and depth are in metres. The dark hem closes around the leg sockets.
  function torsoShape(low=false) {
    // Height, half-width, half-depth and how far the middle lies in front.
    const knots=[[-.25,.001,.001,-.012],[-.21,.094,.074,-.014],[-.12,.148,.112,-.016],[-.01,.162,.118,-.014],
      [.12,.154,.106,-.006],[.27,.141,.097,.002],[.42,.142,.099,.006],[.57,.157,.108,.008],[.70,.174,.113,.006],
      [.79,.194,.108,0],[.87,.200,.093,-.006],[.925,.172,.079,-.011],[.975,.108,.067,-.010],[1.005,.066,.054,-.004],[1.03,.001,.001,0]];
    const curve=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
    const rings=low ? knots.filter((_,i)=>i%2===0 || i===knots.length-1) : knots.flatMap((q,i)=>i===knots.length-1 ? [q] :
      [0,1/3,2/3].map(t=>q.map((v,k)=>Math.max(k%3===0 ? -1 : .001,curve((knots[i-1]??q)[k],v,knots[i+1][k],(knots[i+2]??knots[i+1])[k],t)))));
    const n=low ? 6 : 24, xyz=[], rgb=[], faces=[];
    for (let i=0;i<rings.length;i++) {
      const [y,w,d,ahead]=rings[i], row=xyz.length/3;
      for (let j=0;j<n;j++) {
        const a=2*Math.PI*j/n, c=Math.cos(a);
        // Flat across the chest and shoulder blades, with a groove for the spine.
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
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(faces);
    g.computeVertexNormals();
    return g;
  }
  const torsos=batch(torsoShape(),maxPeople+1,jacket);
  // The collar of the suit: a sleeve that stands round the neck and folds in at the top. A ball cut the neck
  // in a ragged line. In units of its radius and height.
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
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new T.Float32BufferAttribute(new Array(xyz.length).fill(1),3));
    g.setIndex(faces);
    g.computeVertexNormals();
    return g;
  }
  const collars=batch(collarShape(),maxPeople+1);
  const skinned=[heads,hands,feet].flatMap(mesh=>[mesh,mesh.near]);
  // Reflections and shadows resolve only a few pixels across each limb.
  // Share the animated pose, switching only the tessellation.
  const limbs=[rounded,...Object.values(bones),torsos,collars,...skinned], full=limbs.map(mesh=>mesh.geometry);
  const coarse=[new T.SphereGeometry(1,6,4),
    ...Object.keys(bones).map(name=>limbShape(name,true)),torsoShape(true),collarShape(true),...skinned.map(mesh=>mesh.least)];
  const posed=['duck','foot','flex'];
  for (let i=0;i<limbs.length;i++) for (const name of posed) if (full[i].attributes[name])
    coarse[i].setAttribute(name,full[i].attributes[name]);
  // Far off the same light shapes will do: see figure().
  for (const [i,mesh] of limbs.entries()) if (!skinned.includes(mesh) || mesh.near)
    mesh.far=batch(coarse[i].clone(),mesh.instanceMatrix.count,mesh.material);
  // The fine meshes take longest. Make them one by one while the page is
  // idle. Until then nobody counts as close.
  let sculpted=false;
  const idle=window.requestIdleCallback ?? (run=>setTimeout(run,60));
  const waitingFor=[heads,hands,feet];
  idle(function next() {
    const mesh=waitingFor.shift();
    if (!mesh) { sculpted=true; return; }
    const g=mesh.sculpt(), at=limbs.indexOf(mesh.near), old=full[at];
    for (const name of posed) if (old.attributes[name]) g.setAttribute(name,old.attributes[name]);
    if (mesh.near.geometry===old) mesh.near.geometry=g;
    full[at]=g;
    idle(next);
  });
  function simplified(low,dry=low) {
    for (const mesh of [mist,drops]) mesh.visible=!dry && mesh.count>0;
    for (let i=0;i<limbs.length;i++) limbs[i].geometry=(low ? coarse : full)[i];
  }
  // Cross-sections from tail to nose, metres: place, half-width, half-thickness and lift. A shortboard with a squash tail and
  // a point, and the round, thick board that learners and longboarders ride.
  const outlines={short:[[-.96,.003,.002,.04],[-.93,.13,.012,.036],[-.81,.172,.021,.022],
    [-.58,.209,.027,.009],[-.22,.249,.032,0],[.06,.254,.032,0],[.38,.231,.029,.007],
    [.62,.177,.024,.023],[.82,.096,.017,.052],[.94,.028,.009,.087],[.97,.001,.002,.103]],
    round:[[-1.22,.003,.004,.050],[-1.20,.125,.022,.045],[-1.08,.195,.034,.028],[-.74,.258,.040,.008],[-.20,.286,.043,0],[.26,.283,.043,0],
    [.66,.254,.040,.014],[.94,.196,.034,.052],[1.10,.128,.027,.096],[1.18,.066,.018,.128],[1.22,.003,.004,.146]],
    // A bodyboard: 1.07 m, widest a third behind the blunt nose, the rails nearly square. And the fin for a foot, from the heel to the tip.
    body:[[-.535,.196,.001,.004],[-.533,.200,.020,.004],[-.50,.211,.0275,.002],[-.30,.243,.0275,0],[-.05,.270,.0275,0],[.18,.280,.0275,0],
    [.34,.262,.0275,.006],[.45,.215,.027,.016],[.51,.170,.025,.024],[.533,.150,.018,.028],[.535,.146,.001,.028]],
    fin:[[-.045,.002,.002,-.018],[-.035,.038,.024,-.018],[.04,.050,.034,-.008],[.12,.056,.027,-.017],[.19,.075,.014,-.024],[.30,.098,.009,-.026],[.375,.104,.006,-.028],[.38,.095,.001,-.028]]};
  // Swept thruster fins: depth and chord endpoints in millimetres,
  // approximating the 111 x 115 mm FCS Performer medium.
  const foil=[[-9,-55,56],[0,-55,56],[22,-49,51],[46,-53,38],[70,-68,14],
              [94,-81,-12],[108,-89,-37],[115,-81,-72]];
  // Fair the outline through the measured stations.
  const spline=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  // `skin` makes only the soft top: a coloured sheet over the deck, down to the rail.
  function boardShape(outline,skin=false) {
    const vertices=[], indices=[], stations=[], round=16, crescent=outline===outlines.body, plain=skin || crescent || outline===outlines.fin;
    for (let i=0;i<outline.length-1;i++) for (let j=0;j<4;j++)
      stations.push(outline[i].map((_,a)=>j ? spline(outline[Math.max(0,i-1)][a],outline[i][a],outline[i+1][a],outline[Math.min(outline.length-1,i+2)][a],j/4) : outline[i][a]));
    stations.push(outline.at(-1));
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
    // The tail of a bodyboard is cut out in a crescent.
    if (crescent) for (let i=0;i<vertices.length;i+=3) vertices[i+2]+=.05*Math.max(0,1-(vertices[i]/.2)**2)*(1-softly(vertices[i+2],-.53,-.25));
    // Mount hardware on the shared hull so waiting riders keep their fins
    // and pad. Darken these vertices relative to each board's paint.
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
    // Traction pad with a raised tail stop, draped over the rocker.
    const root=vertices.length/3;
    if (!plain && !tail) for (const [z,w,y] of [[-.87,.12,.043],[-.85,.127,.071],[-.81,.141,.049],
                            [-.58,.175,.042],[-.41,.162,.040],[-.39,.135,.034]]) {
      const i=vertices.length/3;
      for (const s of [-1,-.86,0,.86,1]) trim(w*s,Math.abs(s)===1 ? Math.min(.032,y-.010) : y-.004*s*s,z);
      if(i>root) for(let k=i;k<i+4;k++) indices.push(k-5,k,k-4,k,k+1,k-4);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('color',new T.Float32BufferAttribute(colours,3));
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const board=batch(boardShape(outlines.short),maxPeople), roundBoard=batch(boardShape(outlines.round),maxPeople), softDeck=batch(boardShape(outlines.round,true),maxPeople);
  const bodyBoard=batch(boardShape(outlines.body),maxPeople), bodyDeck=batch(boardShape(outlines.body,true),maxPeople), fins=batch(boardShape(outlines.fin),2*maxPeople);
  const hulls={short:board,round:roundBoard,body:bodyBoard}, decks={round:softDeck,body:bodyDeck}, boardParts=new Set([...Object.values(hulls),...Object.values(decks)]);
  const bone = new T.Object3D(), vertical = new T.Vector3(0,1,0);
  // Black neoprene, wet: about 2 % of the light comes back, as from a black wetsuit in a photo (L* 10 to 20 in the sun).
  const suit = new T.Color(.13,.14,.15);
  // Skin that sees the sun all year, from a light tan to deep brown. As CIELAB under D65: L* 55, 51, 59, 46, 57 and 38
  // with a chroma of 17 to 22, individual typology angles from 28 degrees (where tan begins) down to -41. In 14,532
  // measured spectra the eight groups average L* 40 to 64 with a chroma of 18 to 22 (doi:10.1111/srt.70343, table 2).
  // Before, L* 51 to 75 and a chroma of 25 to 33 made pale, orange people. The squares of these numbers are the
  // reflectance, because the scene adds light in roots. `hair`: 0 dark, 1 brown, 2 bleached by the sun.
  const skins=[[.594,.450,.358],[.554,.410,.319],[.636,.491,.405],[.498,.363,.281],[.611,.473,.373],[.402,.295,.238]].map(c=>new T.Color(...c));
  // Each tone has its own hair, and a head a little wider, taller or deeper than the others.
  [[1,1,1,1],[0,1.03,.985,1],[2,.975,1.01,.99],[0,1.01,1.015,1.02],[1,.985,.99,1.015],[0,1.02,1.01,.985]]
    .forEach(([hair,...build],i)=>Object.assign(skins[i],{hair,build}));
  let skin=skins[0], close=false, distant=false, pixel=0;
  // The fine meshes go to the nearest, as the picture before found them. Those who wait are posed first and
  // used to take them all, which left a rider in front of the camera with the coarse head.
  let nearest=1, reaches=[];
  // Riders are the subject of the long lens and count as close further out.
  function figure(x,z,within,ashore=false) {
    people.push({x,z,ashore});
    // A long lens or a dense screen brings a surfer closer.
    const lens=sea.pixelHeight.value*camera.projectionMatrix.elements[5]/2100;
    const metres=Math.hypot(camera.position.x-x,camera.position.y,camera.position.z-riderZ(sea,x,z));
    const reach=metres/(within*Math.max(1,lens));
    const near=reach<1 && camera.position.y<40 && (ashore || !unseen(x,z));
    close=sculpted && near && heads.near.count<closeUp && reach<=nearest;
    if (near) reaches.push(reach);
    // Where a limb of 20 cm spans less than four pixels nobody can tell the light shapes.
    distant=metres>.025*sea.pixelHeight.value*camera.projectionMatrix.elements[5];
    pixel=2*metres/(sea.pixelHeight.value*camera.projectionMatrix.elements[5]);
  }
  const bare=color=>skins.includes(color);
  // What people wear on the way from the car. Dry cloth hardly shines.
  const cloth=list=>list.map(c=>new T.Color(...c));
  const shirts=cloth([[.75,.77,.78],[.20,.31,.42],[.62,.22,.17],[.23,.34,.27],[.78,.62,.34],[.16,.17,.20],[.42,.52,.58]]);
  const trousers=cloth([[.15,.21,.31],[.30,.27,.22],[.11,.12,.14]]), leather=new T.Color(.20,.17,.15);
  const woven=new Set([...shirts,...trousers,leather]);
  const rail = new T.Color(.94,.85,.55);
  const point = (x,y,z) => new T.Vector3(x,y,z), at3=p=>point(p.x,p.y,p.z);
  const loose = new T.Matrix4(), pivot = new T.Matrix4(), foam = new T.Color(1.03,1.04,1.05);
  const mirrorPose=new T.Matrix4().makeScale(-1,1,1);
  // Suits are black, or have a panel in one of these. Learners rent a bright shirt over it.
  const panels=[[.045,.065,.085],[.10,.16,.30],[.045,.065,.085],[.30,.31,.33],[.09,.27,.27],[.045,.065,.085],[.34,.09,.13],[.20,.17,.32]].map(c=>new T.Color(...c));
  const rented=[[.10,.42,.66],[.86,.50,.10],[.70,.86,.16],[.78,.12,.20]].map(c=>new T.Color(...c));
  // The top of a foam board is soft and coloured, its hull white and slick.
  const foamies=[[.12,.50,.74],[.20,.62,.60],[.93,.78,.24],[.88,.36,.20],[.55,.74,.84],[.16,.34,.62],[.90,.55,.62],[.50,.72,.36]].map(c=>new T.Color(...c)), slick=new T.Color(.90,.91,.91);
  // A bodyboard: the foam of the deck, and the slick hull in a colour that stands out from it.
  const bodies=[[[.16,.17,.19],[.92,.72,.16]],[[.13,.30,.52],[.90,.91,.91]],[[.80,.24,.18],[.20,.21,.23]],[[.90,.90,.87],[.16,.46,.66]],[[.16,.17,.19],[.42,.70,.30]],[[.18,.52,.52],[.90,.88,.80]],[[.93,.76,.22],[.16,.17,.19]],[[.17,.20,.33],[.86,.36,.20]]].map(pair=>pair.map(c=>new T.Color(...c)));
  // `person`: who is drawn, `goofy` mirrors the whole pose, `adrift` a body that has left its board, `calm` a board that
  // waits or is paddled, 1, and not on a wave.
  let person=null, goofy=false, adrift=false, grounded=0, calm=0, people=[], size=1;
  function part(p,r,h,w,color=suit,mesh=rounded,shine) {
    const hull=mesh===board || mesh===roundBoard || mesh===bodyBoard, fit=boardParts.has(mesh) ? 1 : size;
    if (close && mesh.near) mesh=mesh.near; else if (distant && mesh.far) mesh=mesh.far;
    bone.position.copy(p).multiplyScalar(fit);
    bone.scale.set(r*fit,h*fit,w*fit);
    bone.updateMatrix();
    if (adrift) bone.matrix.premultiply(loose);
    // Mirror weight, gaze and stance while preserving triangle winding.
    if (goofy) bone.matrix.premultiply(mirrorPose).multiply(mirrorPose);
    const {foot,duck}=mesh.geometry.attributes;
    foot.setXY(mesh.count,footingOf(anchor.x,anchor.z,angles.x)+.45*calm,angles.y);
    // Pack the surface gloss with dive depth and pitch in the same instance buffer. Skin carries the hair and the sex.
    duck.setXYZW(mesh.count,dive.x,dive.y,shine ?? (hull ? 1 : bare(color) ? (person?.female ? .08 : .14)+.02*color.hair : woven.has(color) ? .3 : .62),grounded);
    bone.matrix.elements[13]+=anchor.y;
    mesh.setMatrixAt(mesh.count,bone.matrix);
    mesh.setColorAt(mesh.count++,color);
    bone.quaternion.identity();
  }
  // The board of this surfer with its middle at `p`, turned by `turned`.
  function drawBoard(p,turned=null) {
    const {hull,long,wide}=boardKinds[person.kind], [top,paint]=person.kind==='soft' ? [foamies[person.paint],slick] : person.kind==='body' ? bodies[person.paint] : [null,boards[person.paint]];
    const set=()=>{ if (turned) bone.quaternion.copy(turned); };
    set();
    part(p,wide,1,long,paint,hulls[hull]);
    if (top) { set(); part(p,wide,1,long,top,decks[hull],.3); }
  }
  const forwards=new T.Vector3(), sideways=new T.Vector3();
  // front points the way the knee or the biceps bulges.
  function limb(a,b,r,mesh,front,color=suit) {
    const axis = a.clone().sub(b), length = axis.length();
    axis.normalize();
    forwards.copy(front).addScaledVector(axis,-front.dot(axis)).normalize();
    sideways.crossVectors(axis,forwards);
    bone.quaternion.setFromRotationMatrix(pivot.makeBasis(sideways,axis,forwards));
    part(a.clone().lerp(b,.5),r,length*.5,r,color,mesh);
  }
  const fingers=new T.Vector3(), palmward=new T.Vector3(), thumbward=new T.Vector3();
  function palm(hand,elbow,[flat,pull],side,color) {
    fingers.subVectors(hand,elbow).normalize();
    fingers.multiplyScalar(1-flat);
    fingers.z+=flat;
    fingers.normalize();
    // Palms face down, or in toward the body when the arm hangs.
    const hang=smooth(Math.abs(fingers.y),.55,.95);
    palmward.set(-side*hang,-1+hang,.15*(1-flat));
    // Against the water it faces aft.
    if (pull>0) palmward.lerp(thumbward.set(-.2*side,-.25,-1),pull);
    palmward.addScaledVector(fingers,-palmward.dot(fingers)).normalize();
    thumbward.crossVectors(fingers,palmward);
    bone.quaternion.setFromRotationMatrix(pivot.makeBasis(thumbward,fingers,palmward));
    hand=hand.clone().addScaledVector(fingers,.042*(1-flat));
    // Thumb and big toe lie on the inside. goofy mirrors the whole pose
    // once more, so turn the shape over to keep left hands on the left arm.
    const small=person.female ? .92 : 1;
    part(hand,(goofy ? side : -side)*small,small,small,color,hands);
  }
  // The leash as a chain of long beads, never much thinner than a pixel. `size` is the surfer's, not the cord's.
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
  // Hair that is longer than the head: a tail, a plait, a knot, or wet and loose on the shoulders. It hangs, lies on the back of
  // whoever lies down and swings late in a turn.
  const manes=[[.135,.108,.090],[.225,.165,.120],[.365,.280,.195]].map(c=>new T.Color(...c).multiplyScalar(.92));
  function drawHair(joints,swing,sets) {
    const {look,spine,front}=joints, crown=at3(joints.head), back=at3(look).multiplyScalar(-1), colour=manes[skin.hair], up=point(0,1,0);
    const lying=1-smooth(spine.y,.35,.8), down=point(0,-1,0).addScaledVector(back,.28);
    // On the back, not through it.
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
  // Draw a pose. `wear` names the colour of a part of the body while somebody changes, `swing` moves the hair.
  const inSuit=place=>place==='chest' ? panels[person.suit] : suit;
  function drawBody(p,{wear=inSuit,swing=0,bareFeet=skin}={}) {
    // The fins of a bodyboarder come off on the way to the sand, while the feet are still under water.
    const finned=person.kind==='body' ? 1-smooth(grounded,0,.5) : 0;
    const {female,build}=person, joints=bodyOf(female ? {...p,shoulder:.149,socket:.092} : p), slim=(female ? .90 : 1)*(1+.05*build);
    const {hip,collar,spine,across,front,arch,twist,head}=joints, neck=at3(collar);
    bone.quaternion.setFromRotationMatrix(pivot.makeBasis(at3(across),at3(spine),at3(front)));
    const trunk=distant ? torsos.far : torsos;
    trunk.geometry.attributes.flex.setXYZW(trunk.count,arch,twist,female ? 1 : 0,0);
    part(hip,(female ? .915 : 1)*(1+.06*build),body.spine,(female ? .94 : 1)*(1+.05*build),wear('chest'),torsos);
    bone.quaternion.setFromUnitVectors(vertical,at3(head).sub(neck).normalize());
    // Who looks through the camera does not see his own head.
    if (person!==eyes) {
      part(neck.clone().lerp(at3(head),.02),.066*(female ? .87 : 1),.046,.066*(female ? .87 : 1),wear('neck'),collars);
      const [turned,tilt,roll=0]=joints.gaze, small=female ? .955 : 1;
      bone.rotation.set(tilt,turned,roll,'YXZ');
      part(head,...skin.build.map(v=>v*small),skin,heads);
      if (person.hair && !distant) drawHair(joints,swing,person.hair);
    }
    for (const i of [0,1]) {
      const side=2*i-1, socket=at3(joints.sockets[i]), knee=at3(joints.knees[i]), foot=at3(joints.feet[i]), shin=knee.clone().sub(socket.clone().lerp(foot,.5));
      const calf=wear('calf',side), thigh=wear('thigh',side), sleeve=wear('sleeve',side);
      if (shin.lengthSq()<1e-5) shin.copy(at3(p.knees[i]));
      limb(socket,knee,slim*(female ? 1.03 : 1),bones.thigh,shin,thigh);
      limb(knee,foot.clone().lerp(knee,.12),slim,bones.calf,shin,calf);
      part(knee,.0565*slim,.0565*slim,.0565*slim,calf);
      bone.rotation.set(joints.toes[i][1],joints.toes[i][0],0,'YXZ');
      const tread=female ? .92 : 1;
      part(foot,(goofy ? side : -side)*tread,tread,tread,bareFeet,feet);
      if (finned>0) {
        bone.rotation.set(joints.toes[i][1],joints.toes[i][0],0,'YXZ');
        part(foot,tread,tread,tread*finned,suit,fins);
      }
      const shoulder=at3(joints.shoulders[i]), elbow=at3(joints.elbows[i]), hand=at3(joints.hands[i]), inner=shoulder.clone().lerp(hand,.5).sub(elbow);
      if (inner.lengthSq()<1e-5) inner.copy(at3(p.elbows[i])).multiplyScalar(-1);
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
  const offset = (x,d) => -sea.k.value*direction.y*crestPlanAt(sea,x)*(1-smooth(d,29,29+planFade));
  // Match the wave shader at the approaching peak, including the set lull.
  function waveHeight(x,elapsed,phase) {
    const lull = sea.between.value*(1+.14*Math.cos(.39*phase+x*.021));
    const beat = .94+.06*Math.cos(.72*phase+x*.037);
    return sea.face.value*groupHeight(elapsed,sea.omega.value,sea.interval.value,
                                      sea.setPlan.value,sea.setHeights.value,lull,beat,smooth);
  }
  // Sections that do not move with the clock are kept while the sea stays the same: the crest a waiting surfer
  // meets next, the shoulders of a set wave at takeoff. Another hour, beach or profile starts afresh.
  let seaState=0;
  const lastSea=[];
  function noteSea() {
    const {face,k,omega,closing,uneven,pitching,halfWidth,between,interval,excursion,peelGain,groupSpeed,rising,shelf,profileHeight,profileRoller,setPlan,setHeights}=sea;
    const now=[face.value,k.value,omega.value,closing.value,uneven.value,pitching.value,halfWidth.value,between.value,interval.value,excursion.value,
      peelGain.value,groupSpeed.value,rising.value,shelf.value[0].z,direction.x,direction.y,direction.z,profileHeight.value.version,profileRoller.value.version,sea.plunges.value.version,...setPlan.value,...setHeights.value,
      sea.bankLine.value.version];
    if (now.length!==lastSea.length || now.some((v,i)=>!Object.is(v,lastSea[i]))) { seaState++; lastSea.length=0; lastSea.push(...now); }
  }
  // Foam and resin leave the workshop white and yellow in the sun. Few are tinted.
  const boards=[[.90,.90,.87],[.88,.86,.78],[.91,.91,.90],[.58,.70,.74],[.89,.87,.80],[.86,.86,.85],[.86,.66,.48],[.90,.89,.84]].map(c=>new T.Color(...c));
  function sectionAt(x,d,time,peak) {
    // Without a board location, sample the section at formation.
    const elapsed=d==null ? peak/sea.omega.value :
      time-2+(direction.x*x+direction.y*(d-29))/sea.groupSpeed.value;
    const incoming=waveHeight(x,elapsed,peak);
    const group=sea.face.value ? incoming/sea.face.value : 0;
    const ordinary=sea.halfWidth.value ? 29 : 29+(1-sea.closing.value)*(6*Math.sin(.093*x)+3*Math.sin(.21*x));
    const bank=ordinary+offshoreShift(sea.profileRoller.value.image.data,x,group);
    if (d==null) {
      // Match jetAnchor at launch, before the surfer crosses the lip.
      d=bank;
      time=2+(peak-sea.k.value*(direction.x*x+direction.y*(bank-29))-offset(x,bank))/sea.omega.value;
    }
    const db=(d-bank)/Math.max(1,.21*sea.excursion.value);
    const grown=riseAt(sea,x,d,bank)*crestLag(x,peak,sea.uneven.value,d-bank);
    const active=waveProfile(sea.profileRoller.value.image.data,x,bank-d,group);
    // Evaluate the section once at crest arrival. A surfer outside the
    // breaking zone rides over the swell instead of diving through it.
    const breaking=active*smooth(db,-12,0)*(1-smooth(db,0,7));
    // Match unfolded at the same point on this moving crest.
    const k=sea.k.value,slope=Math.sin(peak);
    const crossed=time-(bank-d)*k*direction.y/sea.omega.value;
    const run=Math.max(0,bank-d+slope/(k*Math.max(.38,direction.y)));
    const spread=.375+.25*Math.max(0,sea.face.value-1.5)*sea.pitching.value;
    const seam=peelDrive(sea,x,bank,crossed,peak-slope)+sea.peelGain.value*run, peel=smooth(seam,.375-spread,.375+spread), lip=breaking*peel;
    // A shoulder holds its height until the peel reaches it, as in unfolded().
    const gain=1.5*waveProfile(sea.profileHeight.value.image.data,x,bank-d,group);
    const shaped=crestRise(x,peak,sea.uneven.value,sea)*grown, toward=smooth(db,0,6);
    const height=incoming*lerp(lerp(Math.max(gain,1),gain,peel),1,toward)*shaped;
    // Whether it dives follows the wave's own face, never the height a shoulder holds.
    const own=incoming*lerp(gain,1,toward)*shaped;
    // How hard this wave breaks and whether its lip leaves as a sheet, the same for all of it (plungeTable()).
    const plunge=plungeAt(sea,peak/tau), throws=throwsAt(sea,peak/tau);
    return {height,grown,breaking,lip,bank,roller:active,dives:own>=1.05 && lip>.22,group,run,peel,plunge,throws,seam};
  }
  // The throw of wave n at x, as jetAnchor() and the spread pass of waveMaps() work it out: how hard (P), how
  // high (H), how present (w), and its age at the clock in units of its time: the tip leaves at .26 and lands at 1.
  function bankOf(x,group) {
    const ordinary=sea.halfWidth.value ? 29 : 29+(1-sea.closing.value)*(6*Math.sin(.093*x)+3*Math.sin(.21*x));
    return ordinary+offshoreShift(sea.profileRoller.value.image.data,x,group);
  }
  function throwAlone(x,m) {
    const omega=sea.omega.value, group=waveHeight(x,m/omega,m)/sea.face.value, bank=bankOf(x,group);
    const crossed=2+(m-sea.k.value*(direction.x*x+direction.y*(bank-29))-offset(x,bank))/omega;
    return (.375-peelDrive(sea,x,bank,crossed,m))/sea.peelGain.value;
  }
  function throwAt(x,n,clock) {
    const P=plungeAt(sea,n);
    if (!throwsAt(sea,n) || sea.face.value<=1 || direction.y<.3 || Math.abs(x)>=lipHalf) return null;
    const m=tau*n, omega=sea.omega.value, group=waveHeight(x,m/omega,m)/sea.face.value, bank=bankOf(x,group);
    let run=1e4, own=1e4;
    // Where it peels from, as the throw line in the shaders (throwFirst()), and the run where its peel comes from
    // (lipCarry).
    for (let i=-30;i<=30;i++) {
      const there=x+.4*i, first=throwFirst(sea,there,m);
      const from=Math.max(first,throwAlone(there,m)), r=from+peelSlope*Math.abs(there-x);
      if (r<run) { run=r; own=from; }
    }
    const past=clamp(run,-7,lipCarry), d=bank-past, formed=Math.max(2,clamp(own,-7,lipRun));
    const a=(sea.k.value*(direction.x*x+direction.y*(d-29))+omega*(clock-2)+offset(x,d)-m)/omega;
    // As high as the face it leaves (a shoulder holds its height), but whether it throws follows its own face.
    const gain=1.5*waveProfile(sea.profileHeight.value.image.data,x,formed,group), H=sea.face.value*group*Math.max(1,gain)*crestRise(x,m,sea.uneven.value,sea);
    const strength=smooth(waveProfile(sea.profileRoller.value.image.data,x,formed,group),0,.35)*(1-smooth(own,6,lipRun));
    // The fades at the hand-over to the next crest, as in jetAnchor().
    const ordinary=bankOf(x,0)+Math.max(...[1,2,3,4].map(j=>offshoreShift(sea.profileRoller.value.image.data,x,1+j/16)));
    const phase=d=>sea.k.value*(direction.x*x+direction.y*(d-29))+omega*(clock-2)+offset(x,d)-m;
    const edge=phase(ordinary), over=phase(bank)/omega;
    const w=smooth(H*Math.min(1,gain),.8,1.5)*strength*(1-smooth(Math.abs(x),lipHalf-5,lipHalf))*smooth(edge,-2,-1.5)*(1-smooth(edge,3.7,4.28))*smooth(over,-3,-2.4);
    return {P,H,w,run,t:lipAge(P,a,H)};
  }
  // How much of the next 23 m on the way of a rider is still a green face, 0 to 1, whether the water behind is
  // white already, and how much of the face under the rider is gone, to foam or because the wave runs out. The same white water as in the shaders (`bore`).
  // The crest of a wave at one place along the beach: how far out it is, how high, and how white.
  function crestLine(x,time,wave) {
    let d=29;
    for (let i=0;i<3;i++) d=29+((tau*wave-sea.omega.value*(time-2)-offset(x,d))/sea.k.value-direction.x*x)/direction.y;
    return d;
  }
  function crestAt(x,time,wave) {
    const {excursion,profileRoller}=sea, d=crestLine(x,time,wave), peak=tau*wave;
    const {height,roller,bank,run,peel,group,seam}=sectionAt(x,d,time,peak), data=profileRoller.value.image.data;
    const inside=roller*(1-smooth((d-bank)/Math.max(1,.21*excursion.value),-10,0));
    const fill=profileAt(data,x,bank-d-offshoreShift(data,x,group),Math.min(1,group)-.25);
    return {d,height,white:smooth(inside*lerp(peel,1,fill*smooth(Math.min(run,(seam-.375)/sea.peelGain.value),0,16)),.1,.45)};
  }
  function shoulderOf({x,right,wave}) {
    const {face,clock}=sea, way=right ? 1 : -1;
    const greenAt=x=>{ const {height,white}=crestAt(x,clock.value,wave); return (1-white)*Math.min(1,height/(.8*face.value)); };
    return {ahead:[1.5,4,7,11,16,23].reduce((sum,q)=>sum+greenAt(x+way*q),0)/6,behind:1-greenAt(x-3.5*way),gone:1-greenAt(x)};
  }
  // Whether the wave comes down on somebody or is white water already, .7 m or higher, when its crest gets to `x` at `time`.
  // A tall one that throws its lip up to a second later counts too. Every other wave is paddled over.
  function breaksOn({height},x,time,wave) {
    return height>=.7 && crestAt(x,time+.3+.6*smooth(height,.9,1.5),wave).white>=.4;
  }
  function divePose(dt,section,skill,length) {
    let hit=0, stop=0;
    if (Math.abs(dt)<1.82 && sea.face.value>1 && direction.y>=.3) {
      // Estimate clearance as the nose meets the breaking front. Use
      // the local breaking section, including rollers away from the jet.
      const {height,lip,plunge,throws}=section;
      // As the jet weight in jetAnchor(): a wave that throws, from about a metre.
      const sheet=(throws ? 1 : 0)*smooth(height,.8,1.5)*lip;
      if (sheet>0) {
        const span=Math.min(1,tau/sea.omega.value/6);
        const reach=lipSpan(plunge)*height*sheet;
        const lead=Math.min(1.82,(.97*length+reach)*sea.k.value/(sea.omega.value*span));
        // A late press loses part of the 1.34 s between grip and tuck.
        // Keep the original recovery boundary even on a short period.
        const lag=1.34*(1-skill)*smooth(sheet,0,.25);
        const depth=smooth(-lead-lag,-1.22,-.48);
        const cover=lerp(.055,.55+.5*height*1.23/1.05,depth);
        // The tucked crown is ~.51 m above the board. A glancing
        // contact catches less than a whole head (roughly .24 m).
        const overlap=.51+lipDrop(plunge)*height*sheet-cover;
        stop=smooth(overlap,0,.24)*smooth(dt,-lead,.28);
        hit=stop*(1-smooth(dt,.36,1.28));
        dt-=lag*(1-smooth(dt,0,1.28));
      }
    }
    // The board tips before the roller reaches the surfer. Submerge the
    // head and rails before the crest passes, then drive the nose up.
    const grip=smooth(dt,-1.82,-1.42)*(1-smooth(dt,.78,1.28));
    // The shove fades on the back of the wave. A failed press stays
    // arrested for this stroke so the surfer cannot dive a second time.
    const press=(1-stop)*grip*smooth(dt,-1.54,-1.08)*(1-smooth(dt,-.9,-.33));
    const kick=(1-stop)*grip*smooth(dt,-1.28,-.84)*(1-smooth(dt,-.55,.03));
    const duck=grip*smooth(dt,-1.22,-.48)*(1-smooth(dt,.06,.97));
    const pitch=-.61*press+.48*(1-stop)*grip*smooth(dt,-.25,.3)*(1-smooth(dt,.48,.99));
    // The roller arrests the dive, lifts the nose and pushes the
    // paddler back. Keep hands on the rails through the rebound.
    // Under a big wave the board goes half as deep again.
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
  // Approximate the horizontal displacement in unfolded() for the splash.
  function surfaceZ(x,z) {
    const phase=boardPhase(x,z), crest=Math.cos(phase);
    const {height,breaking}=sectionAt(x,-z,sea.clock.value,phase);
    return riderZ(sea,x,z)+orbitalTravel(height,breaking)*Math.sin(phase)*direction.y+
      .5*height*breaking*(.26*crest+.19*Math.max(0,crest)**4);
  }
  function correctDrift(track,height,breaking) {
    if (track>0) {
      // Invert the horizontal wave displacement so the board keeps
      // moving seaward under the crest instead of drifting back with it.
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
  function waitingMotion(base,i,clock) {
    const omega=sea.omega.value, seed=i*2.4;
    const seaYaw=-Math.atan2(direction.x,direction.y);
    // Time the dive where the board will meet the crest after paddling.
    const x=base.x-1.3*Math.sin(seaYaw), d=-base.z+1.3*Math.cos(seaYaw);
    const along=direction.x*x+direction.y*(d-29);
    const shelf=d>65 ? (base.shelf??=shelfAt(sea,x,d)) : null;
    const phase=sea.k.value*along+omega*(clock-2)+offset(x,d)+(shelf?.phase??0);
    const peak=tau*Math.round(phase/tau);
    const elapsed=(phase-peak)/omega;
    // The same crest at the same seat: the section does not change while it comes.
    const kept=base.sectionKept;
    const meet=()=>{ const section=sectionAt(x,d,clock-elapsed+(shelf?.delay??0),peak); return {peak,state:seaState,x,d,section,dives:!shelf && breaksOn(section,x,clock-elapsed,Math.round(peak/tau))}; };
    const {section,dives}=kept && kept.peak===peak && kept.state===seaState && kept.x===x && kept.d===d ? kept : base.sectionKept=meet();
    const {height,grown,breaking,lip}=section;
    const unit=Math.min(1,tau/omega/6), dt=elapsed/unit;
    // Give each paddler a different cadence and preference for larger
    // waves. Base the choice on the arriving crest, never frame time.
    // He reads the wave by the size it will have when it breaks.
    const H=height/grown;
    const effort=.5+.5*Math.sin(seed);
    const chance=.10+.18*effort+.16*smooth(H,.62*sea.face.value,.9*sea.face.value);
    const chase=base.chase && !dives && H>=.45 && Math.cos(.618034*peak+seed)>Math.cos(Math.PI*chance);
    // A set shows on the horizon and everybody paddles for it at once, to be outside when it breaks.
    const face=sea.face.value, set=dives || chase ? 0 : smooth(H,.8*face,1.02*face)*smooth(face,.8,1.5);
    const active=dives ? 1 : Math.max(set,.65*smooth(H,.6,1.4)*smooth(Math.cos(.67*peak+seed),.12,.85));
    const span=Math.min(6,.49*tau/omega);
    const u=elapsed/span;
    const stance=chase ? smooth(u,-.85,-.51)*(1-smooth(u,.78,1))
                       : active*smooth(dt,Math.max(-span/unit,-2.9-1.5*set),Math.max(-span/unit+.8,-1.85-1.3*set))*(1-smooth(dt,1.55,2.9));
    const track=dives ? smooth(elapsed,-span,-.95)*(1-smooth(elapsed,.95,span)) : 0;
    // Continue through the pull. Drift back only after the arms ease
    // off, with room to settle before the next crest is sampled.
    const advance=dives ? track*2.6*smooth(dt,-1.65,1.65)
      : active*(.9+1.5*set)*smooth(dt,Math.max(-span/unit,-2.4-1.5*set),2.3)*(1-smooth(dt,2.3,Math.max(2.94,span)));
    let yaw=Math.PI+lerp(.44*Math.cos(seed)+.15*Math.sin(.58*clock+seed),seaYaw,stance);
    let travelYaw=seaYaw, distance=advance, drive=1;
    if (chase) {
      // Turn, sprint down the swell, then turn out before paddling back.
      // Let the last pull run out with the glide. The return stroke
      // starts once the board points offshore and moves back.
      drive=smooth(u,-.55,-.38)*(1-smooth(u,-.03,.12))+smooth(u,.55,.69);
      const turnIn=smooth(u,-1,-.48)*(1-smooth(u,.12,.58));
      travelYaw=clamp(seaYaw,-.35,.35);
      yaw+=turnIn*(travelYaw-yaw);
      distance=-Math.min(base.chase,.40*span)*(.78+.22*effort)*
              smooth(u,-.49,.16)*(1-smooth(u,.55,1));
    }
    return {yaw,travelYaw,distance,track,height,breaking,lip,stance,drive,diveTime:dives ? dt : Infinity};
  }
  // The wave that passes somebody under way: where he meets it, and what he does about it. `at` is his way by the clock.
  // He dives `under` what breaks on him, and `over` small foam a push-up is enough: it runs through between board and
  // chest. Only who heads out does so. On the way in the white water is welcome.
  function meeting(at,clock,wave) {
    let time=clock, p=at(time);
    for (let j=0;j<6 && p?.water;j++) { time-=(boardPhase(p.x,p.z,time)-tau*wave)/sea.omega.value; p=at(time); }
    if (!p?.water) return null;
    const {x,z}=p, wall=sectionAt(x,-z,time,tau*wave), breaks=breaksOn(wall,x,time,wave), foam=breaks || wall.height>.25 && wall.height<.9 && crestAt(x,time,wave).white>.3;
    const ready=foam && [-.5,0,1.2].every(s=>{ const q=at(time+s); return q?.water && (q.free ?? 0)>.5 && Math.cos(q.yaw)<-.8; });
    return {time,x,z,wall,act:!ready ? null : breaks && -ground(x,z-bendAt(sea.bay.value,sea.halfWidth.value,x))>.9 ? 'under' : 'over'};
  }
  // The same wave for as long as it passes.
  function metBy(base,source,at,clock,wave) {
    const kept=base.met;
    if (kept?.source!==source || kept.wave!==wave || kept.state!==seaState) base.met={source,wave,state:seaState,...meeting(at,clock,wave)};
    return base.met;
  }
  // Somebody on the way in or out. On land the feet stand on the drawn ground, in the water the
  // board follows the same surface as everybody else's, with a dive under every wave that needs one.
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
    return {...seat,dip:sit,distance:0,travelYaw:0,x:lerp(x,base.x-seat.distance*Math.sin(seat.travelYaw),sit),z:lerp(z,base.z-seat.distance*Math.cos(seat.travelYaw),sit),
      yaw:yaw+sit*turnTo(yaw,seat.yaw),track:sit*seat.track,stance:lerp(own.stance,seat.stance,sit),drive:lerp(drive,seat.drive,sit)};
  }
  // ---------- who loses the board ----------
  // The first wave between two times that takes the board of somebody on his way, or null. His way stands still until
  // he lies on it again. With `hurry` he has to make up for that before the end.
  function lossOn({who},at,from,to,hurry) {
    const period=tau/sea.omega.value, start=at(from), first=Math.ceil(boardPhase(start.x,start.z,from)/tau);
    for (let wave=first,clock=from;clock<to;wave++) {
      const met=meeting(at,clock,wave), luck=j=>hashed(9.1*wave+3.7*who.n+j);
      if (!met || met.time>to) return null;
      clock=met.time+period;
      if (met.act!=='under' || luck(.3)>=losesBoard(who,met.wall.height)) continue;
      const big=softly(met.wall.height,.7,2.4), plan=apartOf(who,{cause:luck(.1)<.6 ? 'bail' : 'held',side:luck(.2)<.5 ? 1 : -1,flips:luck(.5)<.45,up:1.2+(1.1+.7*luck(.7))*big,room:period-2.8});
      const waits=plan.end-plan.from+.55, rest=to-met.time-plan.end-1;
      // No time to get back on before the next wave, or to be where he is expected.
      if (plan.pace<.75 || hurry && waits/(rest-2)>.35) continue;
      return {...plan,wave,time:met.time,waits,rest:hurry ? rest : 0,drag:.8+2.2*big};
    }
    return null;
  }
  // The moment on his way that belongs to a time on the clock, and how he lies on the board there.
  function delayed({time,from,end,waits,rest},clock) {
    const t=clock-time;
    return clock-eased(from-.5,from+.2,t)+eased(end-.2,end+1,t)+(rest ? metresAfter(t-end-1,waits,waits/(rest-2),2) : 0);
  }
  function swept(lost,p,clock) {
    const {time,from,end,up,drag}=lost, t=clock-time;
    return {...p,lost,z:p.z+drag*softly(t,-.1,up)*(1-softly(t,end,end+3+1.6*drag)),drive:(p.drive ?? 1)*(1-softly(t,from-.5,from)*(1-softly(t,end-.1,end+.7)))};
  }
  // A round of the visitors, with a board lost on the way out.
  function roundAt(base,clock) {
    const {trip}=base, now=tripAt(trip,clock);
    if (now.name!=='out') return now;
    const start=clock-now.person.u, key=`${seaState} ${Math.round(start)}`;
    if (base.lost?.key!==key) base.lost={key,loss:lossOn(base,c=>tripAt(trip,c).person,start,start+trip.spans.out,true)};
    const {loss}=base.lost, then=loss ? tripAt(trip,delayed(loss,clock)) : now;
    return loss ? {...then,person:swept(loss,then.person,clock)} : now;
  }
  // A board on the rack lies on its deck, the fins up.
  const rack=new T.Quaternion(), carried=new T.Quaternion(), tilt=new T.Euler();
  function racked(car,hand,x,z,yaw,floor) {
    // Two boards lie next to each other.
    const {y,pitch}=carStands(car,ground), c=Math.cos(yaw), s=Math.sin(yaw), turn=car.yaw-yaw;
    const dx=car.x+.29*hand*Math.cos(car.yaw)-x, dz=car.z-.29*hand*Math.sin(car.yaw)-z;
    rack.setFromEuler(tilt.set(-pitch,turn,Math.PI,'YXZ'));
    return point(c*dx-s*dz,y+carKinds[car.kind].rack-floor,s*dx+c*dz);
  }
  // Whether a place lies well outside the picture: past the mirror's wider view (1.45) and the reach of a
  // shadow, or behind the eye. Who waits there is counted, but not posed.
  const seen=new T.Vector3();
  const unseen=(x,z)=>{
    seen.set(x,.4,riderZ(sea,x,z)).project(camera);
    return !(Math.abs(seen.z)<=1) || Math.max(Math.abs(seen.x),Math.abs(seen.y))>1.6;
  };
  // ---------- whose wave it is ----------
  // Everybody waits in his seat until a wave suits him, paddles to where it will break, rides it and comes back. The
  // plan is made wave by wave in blocks, so that a jump to any time finds the same people in the same places.
  // At the start of a block everybody sits.
  const blockWaves=48, blockLead=26, swim=1.32;
  const crestTime=wave=>wave*tau/sea.omega.value+2;
  function plansOf(route,block) {
    if (route.plans?.state!==seaState) route.plans={state:seaState,blocks:new Map()};
    const {blocks}=route.plans;
    if (!blocks.has(block)) {
      if (blocks.size>4) blocks.clear();
      blocks.set(block,{next:block*blockWaves,turns:new Map(),all:[]});
    }
    return blocks.get(block);
  }
  // Nobody paddles through a place where somebody else sits or lies, or among those who learn.
  const free=(route,own,x,d,gap)=>route.all.every(b=>b===own || (b.pupil ? Math.abs(b.x-x)>3.5 || d>4-b.z : Math.hypot(b.x-x,-b.z-d)>gap));
  function planWave(route,plan,wave,begin,end) {
    const zero=crestTime(wave), {way:ways,centre}=route, speed=sea.omega.value/sea.k.value, middle=crestAt(centre,zero,wave), luck=j=>hashed(13.7*wave+.61*centre+j);
    if (middle.height<.70 || !route.bases.length) return;
    // Between the sets not every wave finds somebody who wants it.
    if (middle.height<.75*sea.face.value && luck(.1)<.3) return;
    const front=foamFront((x,t)=>crestAt(centre+x,zero+t,wave).white), sides=[ways.plus && 1,ways.minus && -1].filter(Boolean);
    const spots=takeoffs(front,{reach:Math.min(45,16+route.spread),ways:sides,fast:lineSpeed(middle.height,.85)}), given=[];
    if (!spots.length && middle.height<1.7 && luck(.7)<.4) spots.push(...[closeout(front,{ways:sides})].filter(Boolean));
    for (const spot of spots.slice(0,14)) {
      // Two on one wave at most: one each way from the same peak, or on two peaks well apart.
      if (given.length>1 || given.some(g=>g.way===spot.way || g.peak!==spot.peak ? Math.abs(g.x-spot.x)<40 : (spot.x-g.x)*spot.way<3.5)) continue;
      const x0=centre+spot.x, hopeful=route.bases.filter(b=>!b.pupil && !!b.away===(centre!==0)).map((base,i)=>{
        const before=plan.turns.get(base)?.at(-1), d=crestAt(x0,zero+spot.time,wave).d, way=Math.hypot(base.x-x0,-base.z-d-9);
        // The bigger the wave the fewer want it, and whoever has just had one lets the others go.
        const {skill}=base.who, nerve=middle.height-(.95+2.6*skill);
        // Bodyboarders look for the waves that throw, and leave the soft ones to the others.
        const taste=base.who.kind==='body' ? 6-16*sea.pitching.value : 0;
        return {base,before,way,cost:taste+way+11*hashed(5.3*wave+2.9*i)+9*Math.max(0,.55-skill)+(nerve>0 ? 40*nerve : 0)+(before?.line ? 30*softly(120-zero+before.to,0,120) : 0)};
      }).filter(c=>c.way<40 && c.cost<66).sort((a,b)=>a.cost-b.cost).slice(0,5);
      for (const {base,before} of hopeful) {
        const turn=turnOn(route,wave,zero,front,spot,base,speed);
        if (!turn || before && before.to>turn.from || turn.from<begin || turn.to>end || !stays(base,turn.from,turn.to) || plan.all.some(other=>meet(turn,other))) continue;
        if (!plan.turns.has(base)) plan.turns.set(base,[]);
        plan.turns.get(base).push(turn);
        plan.all.push(turn);
        // The others near the peak saw it coming too. They paddle for it, and pull back when they see who has it.
        let k=0;
        for (const rival of hopeful) {
          if (rival.base===base || k>1) continue;
          const try2=tryOn(route,turn,rival.base,k), last=plan.turns.get(rival.base)?.at(-1);
          if (!try2 || last && last.to>try2.from || try2.from<begin || try2.to>end || !stays(rival.base,try2.from,try2.to) || plan.all.some(other=>meet(try2,other))) continue;
          if (!plan.turns.has(rival.base)) plan.turns.set(rival.base,[]);
          plan.turns.get(rival.base).push(try2);
          plan.all.push(try2);
          k++;
        }
        given.push(spot);
        break;
      }
    }
  }
  // Whether two who are under way at the same time come within a board's width of each other.
  const whereAt=(turn,clock)=>turn.line && clock>=turn.pops && clock<turn.back ? afterRide(turn,clock-turn.pops) : paddling(turn,clock);
  const onIt=(turn,t)=>turn.line && t>turn.pops && t<turn.pops+turn.line.time+1;
  // Nobody paddles where somebody comes down the line: a board and a leash is the least to keep away.
  function meet(a,b) {
    for (let t=Math.max(a.from,b.from);t<Math.min(a.to,b.to);t+=.4) {
      const p=whereAt(a,t), q=whereAt(b,t);
      if (Math.hypot(p.x-q.x,p.z-q.z)<(onIt(a,t) || onIt(b,t) ? 3.2 : 1.8)) return true;
    }
    return false;
  }
  // The whole turn of one surfer: out of the seat, to the takeoff, the ride, and the way home. Null if it can not be.
  const sprintTime=3.6, sprintPace=1.9;
  const eased=(a,b,t)=>{ const u=clamp((t-a)/(b-a),0,1); return (b-a)*u*u*u*(1-.5*u)+Math.max(0,t-b); };
  function turnOn(route,wave,zero,front,spot,base,speed) {
    const {who}=base, {centre}=route, crest=(x,t)=>crestAt(centre+x,zero+t,wave);
    const steep=clamp(.6/sea.k.value/4.8,.35,1);
    const line=rideLine(front,crest,spot,who,{speed,steep,room:(x,t)=>{ const d=crest(x,t).d; return route.clear(centre+x,d-1) && free(route,base,centre+x,d-2,2.4); }});
    // Nobody goes for a wave that shuts down before he stands, and who knows what he is doing sees that it will.
    if (line.height<leastWave(who,sea.face.value) || line.time<(line.end==='fall' ? .55*line.pop : line.pop+(spot.shut && who.skill<.7 ? .25 : spot.shut ? .6 : 1.1))) return null;
    const pops=zero+line.start, x0=centre+line.points[0].x, d0=crestLine(x0,pops,wave)-line.points[0].lead;
    if (!route.clear(x0,d0)) return null;
    // The last strokes point a little down the line already.
    const run=sprintPace*eased(-sprintTime,-sprintTime+1.2,0)+(speed-sprintPace)*eased(-.75,.05,0), slant=.05+.10*who.skill;
    const ready={x:x0-line.way*slant*run,z:-d0-run}, seat={x:base.x,z:base.z};
    if (!route.clear(ready.x,-ready.z) || !free(route,base,ready.x,-ready.z,2.2)) return null;
    const out=trackWay([seat,{x:mixed(seat.x,ready.x,.55),z:Math.min(seat.z,ready.z)-1.2},ready],4), swift=1.15+.35*who.skill, outTime=strideTime(out.length,swift,1.6);
    const turn={wave,base,line,pops,x0,d0,run,slant,ready,out,swift,from:pops-sprintTime-1.5-outTime};
    if (outTime>24) return null;
    // Where he is once he lies on the board again.
    const period=tau/sea.omega.value;
    if (line.end==='fall' || line.exit) turn.spill=spillOf(who,{wave,way:line.way,early:line.time<line.pop+.3,exit:line.exit,height:line.height,room:period-1.2});
    turn.rest=turn.spill ? turn.spill.end+.2 : {kick:3.3,straight:4.4}[line.end];
    // The foam carries whoever straightens out a good way in. That has to be free as well.
    if (line.end==='straight') for (const e of [.8,1.6,2.4,turn.rest]) {
      const p=afterRide(turn,line.time+e);
      if (!route.clear(p.x,-p.z-1) || !free(route,base,p.x,-p.z,2.2)) return null;
    }
    const last=afterRide(turn,line.time+turn.rest), home=[{x:last.x,z:last.z},{x:mixed(last.x,seat.x,.35)+3*line.way,z:mixed(last.z,seat.z,.5)},seat];
    turn.home=trackWay(home,5);
    turn.homeYaw=last.yaw;
    turn.back=pops+line.time+turn.rest;
    turn.to=turn.back+strideTime(turn.home.length,swim,2.2);
    turn.loss=lossOn(base,c=>paddling(turn,c),turn.back,turn.to,false);
    if (turn.loss) turn.to+=turn.loss.waits;
    return turn;
  }
  // Somebody who paddles for the same wave from further out on the shoulder, stops when the other one goes, sits up and
  // lets it roll through.
  const triedFor=1.7;
  function tryOn(route,{wave,pops,x0,d0,run,line},base,k) {
    const {skill}=base.who, x=x0+line.way*(6+4.5*k), ready={x,z:-d0-run-1.5-1.2*k}, seat={x:base.x,z:base.z};
    if (skill<.4 || !route.clear(x,-ready.z) || !free(route,base,x,-ready.z,2.2)) return null;
    const out=trackWay([seat,{x:mixed(seat.x,x,.55),z:Math.min(seat.z,ready.z)-1},ready],4), swift=1.15+.35*skill, outTime=strideTime(out.length,swift,1.6);
    if (outTime>24 || out.length<4) return null;
    // He starts with the rider, and has given up before the crest is there.
    const go=pops-sprintTime+.3, stop=go+triedFor, end={x,z:ready.z+2.3}, back=stop+5.5;
    const home=trackWay([end,{x:mixed(x,seat.x,.35)+2*line.way,z:mixed(end.z,seat.z,.5)-1},seat],5);
    return {wave,line:null,go,stop,ready,end,out,swift,from:go-1.5-outTime,home,homeYaw:line.way*.35,back,to:back+strideTime(home.length,swim,2.2),way:line.way,pops:Infinity};
  }
  // Where the board is on the wave and after it, in the frame of the water grid, and which way it moves.
  function onWave({line,pops,wave,x0},t) {
    const {x,lead}=lineAt(line,t), over=x0-line.points[0].x;
    return {x:x+over,z:lead-crestLine(x+over,pops+t,wave)};
  }
  function afterRide(turn,t) {
    const {line}=turn, e=Math.max(0,t-line.time), last=line.time-.04;
    const a=onWave(turn,Math.min(t,line.time)), b=onWave(turn,last), c=onWave(turn,last+.04);
    if (!e) return a;
    // Who straightens out is carried by the foam. Everybody else loses speed at once.
    const carried=line.end==='straight' ? 2.3 : turn.spill ? spills[turn.spill.cause].runs : 0, slow=line.end==='kick' ? .55 : turn.spill ? spills[turn.spill.cause].slow : .9;
    const vx=(c.x-b.x)/.04, vz=(c.z-b.z)/.04, glide=Math.min(e,carried)+slow*(1-Math.exp(-Math.max(0,e-carried)/slow));
    const yaw=headingAt(turn,line.time);
    return {x:a.x+vx*(line.end==='straight' ? .5*(1-Math.exp(-e/.5)) : glide),z:a.z+vz*glide*(line.end==='straight' ? .9 : 1),
      yaw:line.end==='kick' ? mixed(yaw,line.way*2.75,softly(e,0,1.35)) : line.end==='straight' ? yaw*(1-softly(e,0,1))+line.way*2.4*softly(e,2.9,4.4) : yaw+line.way*1.1*softly(e,0,2.5)};
  }
  // The board points the way it moves over the water of the face, see rideLine, and a crest that comes in at an angle turns
  // the face with it. Out of the sprint it swings round with the first turn.
  function headingAt(turn,t) {
    const {line,slant,pops,wave,x0}=turn, u=clamp(t,0,line.time), {x,yaw}=lineAt(line,u), at=x+x0-line.points[0].x, h=2;
    const slope=(crestLine(at+h,pops+u,wave)-crestLine(at-h,pops+u,wave))/(2*h);
    return mixed(Math.atan2(line.way*slant,1),yaw+clamp(Math.atan(slope),-.6,.6),softly(t,0,.6));
  }
  // How far the board leans into its turn, before the slope of the face is added: more the faster he goes, `pace` in metres
  // per second over the water, and never further than a rail can hold.
  const leanAt=(rate,pace=5)=>-1.1*Math.tanh(Math.atan(1.05*pace*rate/9.81)/1.1);
  // For the cinema: everybody who stands up on a wave between two times and stays on it for a while, best first.
  function ridesOf(route,from,to) {
    noteSea();
    const found=[];
    if (route.limit>0) for (let c=from;c<to;c+=4) for (const base of route.bases) {
      if (base.pupil || base.who.kind==='body') continue;
      const turn=turnAt(base.route ?? route,base,c), line=turn?.line;
      if (!line || line.time<line.pop+2.6 || turn.pops<from || found.some(r=>r.turn.base===base && Math.abs(r.pops-turn.pops)<1)) continue;
      const trip=base.trip && roundAt(base,turn.pops);
      if (trip && trip.person?.sit!==1) continue;
      const room=found.length, points=[0,.25,.5,.75,1].map(u=>onWave(turn,u*line.time)), halfway=points[2];
      const green=points.reduce((sum,p,i)=>{ const {white}=crestAt(p.x+line.way*5,turn.pops+.25*i*line.time,turn.wave); return sum+(1-white)/5; },0);
      found.push({turn,who:base.who,way:line.way,pops:turn.pops,time:line.time,end:line.end,order:room,passing:{x:halfway.x+1.5*line.way,z:riderZ(sea,halfway.x,points[4].z)+5.5},
        score:1.3*Math.min(11,line.time)+3.2*Math.min(2,line.height)+5*green+1.5*base.who.skill-(line.end==='fall' ? 1 : 0)});
    }
    return found.sort((a,b)=>b.score-a.score);
  }
  // Where the board of a ride is `t` seconds after the surfer went down, how it points, and the same place without its quick moves.
  function aboard({turn,pops},t) {
    const {line}=turn, {pop}=line, whereIs=t=>t<0 ? paddling(turn,pops+t) : afterRide(turn,t), p=whereIs(t), inside=clamp(t,0,line.time);
    const yaw=p.yaw ?? headingAt(turn,t), rate=(headingAt(turn,inside+.24)-headingAt(turn,inside-.24))/.48, e=t-line.time;
    const near=[-.9,-.45,0,.45,.9].map(s=>whereIs(t+s)), mean=k=>near.reduce((sum,q)=>sum+q[k],0)/5, x=mean('x');
    return {way:line.way,x:p.x,z:p.z,yaw,calm:{x,z:riderZ(sea,x,mean('z'))},stands:smooth(t,.25*pop,1.1*pop)*(1-smooth(e,0,.8)),bank:leanAt(rate,lineAt(line,inside).pace)*softly(t,.5*pop,pop+.3)*(1-smooth(e,0,.8))};
  }
  function turnAt(route,base,clock) {
    const period=tau/sea.omega.value, block=Math.floor(((clock+blockLead)/period)/blockWaves), plan=plansOf(route,block), end=(block+1)*blockWaves*period-blockLead;
    // Whoever takes a wave leaves his seat half a minute before it.
    const last=Math.min((block+1)*blockWaves-1,Math.floor((clock+34)/period));
    while (plan.next<=last) planWave(route,plan,plan.next++,end-blockWaves*period,end);
    const turn=plan.turns.get(base)?.find(t=>clock>=t.from && clock<t.to);
    // From as far as the page shows a beach, so small a wave has no visible face, and whoever rides it seems
    // to stand on flat water. There they let it pass and wait.
    return S.mode==='still' && turn?.line?.height<.75 ? null : turn;
  }
  // ---------- one surfer ----------
  // Strokes of one arm until now: one in 1.5 s on the way, and one in .85 s over the last metres before a wave.
  const strokes=clock=>(.60+.06*Math.sin(person.seed)+.05*person.skill)*clock+person.seed;
  // One more stroke than usual by the end, so the arms fall back into their rhythm.
  const sprinted=t=>eased(-sprintTime,-sprintTime+1.2,Math.min(0,t))/(sprintTime-.6);
  // How a bodyboarder lies: his weight on so little foam pushes the tail down.
  const lies=()=>person.kind==='body', lyingPose=how=>(lies() ? kickPose : paddlePose)(how);
  const draught=()=>lies() ? .075 : .055*boardKinds[person.kind].low, sternDown=.07;
  function wetPose(m,i,clock) {
    const {skill,seed}=person, {stance,drive=1,sit=0,free=0,sprint=0}=m;
    const phase=strokes(clock)+(m.sprinting ? sprinted(m.sprinting) : 0), prone=clamp((stance-.02)/.6,0,1), effort=drive*smooth(stance,.4,.9);
    const scan=.62*Math.sin(.33*clock+seed)+.34*Math.cos(.19*clock-2*seed);
    const lying=lyingPose({phase,effort,sprint,skill,seed,look:m.look ?? .10*Math.sin(.4*clock+seed)});
    if (prone>=1) return lying;
    const waiting={clock,seed,skill,scan:scan*(1-prone)};
    return lies() ? between2(hangPose(waiting),lying,softly(prone,0,1)) : lieDown(sitPose(waiting),lying,prone);
  }
  // The pose on the wave, `t` seconds after the hands went down.
  function wavePose(turn,t,clock) {
    const {line}=turn, {skill,seed,goofy:right}=person, kind=boardKinds[person.kind], toes=right ? 1 : -1;
    const yaw=headingAt(turn,t), rateAt=t=>(headingAt(turn,t+.24)-headingAt(turn,t-.24))/.48, rate=rateAt(t);
    const steady=softly(t,line.pop*.7,line.pop+.5);
    const {dlift}=lineAt(line,Math.min(t,line.time));
    if (lies()) {
      // The weight goes ahead before he gets faster, and back to wait for the wave.
      const paceAt=t=>line.way*lineAt(line,clamp(t,0,line.time)).dx, trim=steady*clamp(.45*(paceAt(t+.45)-paceAt(t-.15))-.35*dlift,-1,1);
      return {yaw,rate,trim,pose:pronePose({way:line.way,lean:Math.tanh(.55*rate)*steady,trim,look:clamp(line.way*1.0-yaw,-.9,.9)*steady+.10*Math.sin(.9*t+seed),skill,seed,clock})};
    }
    const land=softly(t,.4*line.pop,.75*line.pop)*(1-softly(t,line.pop+.10,line.pop+1.1)), w=weightAt(line,t,person), limit=(v,most)=>most*Math.tanh(v/most);
    // Where the board will point a moment from now, + over the toes. The eyes are there first, then the front arm and the
    // shoulders, then the hips, and the board comes last.
    const ahead=s=>toes*[-.08,0,.08].reduce((sum,d)=>sum+Math.sin(.5*(headingAt(turn,t+s+d)-yaw)),0)*2/3*steady, face=toes*line.way, sure=.35+.65*smooth(skill,.3,.85);
    const open=s=>{ const v=-1.35*sure*ahead(s)+.75*face*w.back; return v>0 ? limit(v,1.6) : limit(v,1.05); };
    const toe=toes*Math.tanh(.8*rateAt(t+.05))*steady, beyond=-toes*2*Math.sin(.5*(line.way*1.3-yaw));
    // Down the line, and up to the lip or down to the foot as soon as the turn is on its way.
    const look=limit(-1.1*sure*ahead(.55)+(1.1-.65*sure)*beyond*(1-w.back),1.5);
    // The drop takes the weight to the front foot. Learners never quite leave the back one.
    const fore=clamp(w.fore+.45*steady*clamp(-.8*dlift,-.5,1)*sure-.45*(1-smooth(skill,.2,.6)),-1,1);
    const crouch=.42+.06*skill+(w.press<0 ? .55 : .36)*w.press+.04*Math.abs(toe)+.26*land;
    return {yaw,rate,fore:fore*steady,pose:ridePose({...kind,crouch,toe,fore:fore*steady,drive:w.drive,coil:open(.30),hips:open(.17),trail:toes*Math.tanh(.4*rateAt(t-.18)),swing:face>0 ? w.thrown-.7*w.wound : .4*w.wound-w.thrown,
      look,tilt:.14*w.thrown-.20*w.low,aim:look,dip:w.low,level:.6*toes*leanAt(rate)*steady,backside:face<0 ? steady : 0,skill,seed,clock,wobble:1-skill+.4*land})};
  }
  function drawTurn(turn,i,clock) {
    const t=clock-turn.pops, {line}=turn, {pop}=line, e=t-line.time, {skill,seed}=person, right=person.goofy;
    const at=afterRide(turn,t);
    anchor.set(at.x,0,at.z);
    figure(at.x,at.z,48);
    // The sea draws the foam right behind the board. Everything that flies is in spray().
    spray(turn,t);
    if (t>.4*pop && e<2) wakesOf.push([at.x,at.z,at.yaw ?? headingAt(turn,t),.30*smooth(t,.4*pop,pop)*(1-smooth(e,0,line.end==='straight' ? 2.4 : .5))]);
    goofy=right;
    // Mirrored for a goofy foot, which makes the left arm the right one: half a stroke on.
    const lying=()=>lyingPose({phase:strokes(clock)+sprinted(t)+.5*right,effort:1-smooth(t,0,.2),sprint:1-smooth(e,0,1),skill,seed});
    const ridden=wavePose(turn,Math.min(t,line.time),clock), lean=leanAt(ridden.rate,lineAt(line,Math.min(t,line.time)).pace);
    const kind=boardKinds[person.kind], getUp=(to,u)=>lies() ? slideUp(lying(),to,u) : popUp(lying(),to,u,{skill,...kind});
    let yaw=ridden.yaw, stood=getUp(ridden.pose,mixed(-.3,1.05,Math.min(t,line.time)/pop)), bank=lean*softly(t,.5*pop,pop+.3), pose;
    const bend=clamp(-.25*ridden.rate,-.4,.4)+.06*Math.sin(3*t+seed);
    // Before the feet are down the board carries only a body, and rides deeper.
    const planing=smooth(t,0,pop)*(1-smooth(e,1,line.end==='straight' ? 3.4 : 3))*(turn.spill?.cause==='sit' ? 1-smooth(e,-.9,0) : 1);
    // At speed it skims on top, which also keeps it out of the facets of the sea: those lie a little above a hollow face.
    anchor.y=mixed(-draught(),.09,planing);
    // The nose comes up a little under weight on the tail, and goes down with it on the front foot.
    dive.set(0,lies() ? mixed(sternDown,.03-.07*ridden.trim,planing) : (ridden.fore<0 ? -.13 : -.01)*ridden.fore*(1-smooth(e,0,.5)));
    if (turn.spill) {
      const gone=smooth(e,-.5,0);
      stood=losing(stood,turn.spill,gone);
      dive.y-=spills[turn.spill.cause].nose*gone*(1-smooth(e,.25,.9));
    }
    if (e<=0) pose=stood;
    else {
      yaw=at.yaw;
      if (line.end==='kick') {
        bank=mixed(bank,-.5*line.way*Math.sin(Math.PI*smooth(e,0,1.3)),smooth(e,0,.3));
        // The weight goes to the back foot and the nose climbs over the crest. Then down onto the belly.
        const over=smooth(e,0,.55)*(1-smooth(e,1.0,2.0));
        dive.y+=.44*over;
        let back;
        if (lies()) back=pronePose({way:line.way,lean:.8*line.way*over,trim:-over,skill,seed,clock});
        else {
          back=ridePose({...kind,crouch:.62,fore:-.95*over,coil:-.3*line.way*(right ? 1 : -1),look:0,skill,seed,clock,wobble:.3});
          back.hands=back.hands.map(h=>plus(h,vec(0,.16,0),over));
        }
        pose=getUp(between2(stood,back,smooth(e,0,.45)),1.4-1.7*smooth(e,1.0,3.0));
      } else if (line.end==='straight') {
        bank*=1-smooth(e,0,.5);
        const low=lies() ? pronePose({way:line.way,trim:-.5+.2*Math.sin(5*e),lean:.15*Math.sin(4*e),skill,seed,clock,rough:1})
          : ridePose({...kind,crouch:.85+.06*Math.sin(5*e),fore:-.4,toe:.06*Math.sin(3*e),look:0,skill:.6*skill,seed,clock,wobble:1.2});
        pose=getUp(between2(stood,low,smooth(e,0,.6)),1.4-1.7*smooth(e,1.9,3.5));
      } else {
        fallOff(turn,e,clock,stood,bank,bend);
        return;
      }
    }
    // Across the face the board lies against the slope, and the ankles give way.
    const face=.34*Math.min(1,line.height/1.3)*Math.sin(Math.PI*clamp(lineAt(line,Math.min(t,line.time)).lift,.08,.92))*Math.sin(yaw)*smooth(t,.6*pop,pop+.6)*(1-smooth(e,0,.8));
    calm=smooth(e,1.5,turn.rest);
    angles.set(yaw,bank+face);
    drawBoard(point(0,.031,0));
    angles.y=bank+.25*face;
    const {feet}=drawBody(pose,{swing:clamp(-.10*ridden.rate,-.5,.5)}), tail=tailOf(kind);
    // The leash trails behind the tail and snakes with the turns.
    if (pixel<.02 && !lies()) drawCord(trailOf(scaled(feet[0],size),vec(0,.075,-.92*tail),leashOf[person.kind],cordBits,bend,mixed(1.6,.2,smooth(t,.8*pop,pop+1.2))),smooth(t,.3*pop,pop)*(1-smooth(e,turn.rest-.6,turn.rest)));
    goofy=false;
  }
  // Off the board: through the air, under water, up again, the leash hand over hand, and back on.
  function fallOff(turn,e,clock,from,bank,bend) {
    const {line,spill}=turn, yaw=afterRide(turn,line.time+e).yaw, on=smooth(e,...spill.climb);
    angles.set(yaw,bank*(1-smooth(e,0,.6)));
    if (lies()) dive.y=mixed(dive.y*(1-smooth(e,0,.5)),sternDown,on);
    anchor.y=-draught()*Math.max(on,spill.cause==='sit' ? 1-smooth(e,.3,1.2) : (1-smooth(line.time,0,line.pop))*(1-smooth(e,0,.5)));
    const lying=lyingPose({phase:strokes(clock),effort:0,skill:person.skill,seed:person.seed});
    drawApart(spill,e,clock,from,goofy ? flipped(lying) : lying,.031,bend);
    const {x,z,flip,big}=spills[spill.cause];
    splash(e-.55,turn.wave,spill.side*(flip ? 1.1 : x),z*.8,big);
    // The nose throws up water where it goes under.
    if (spill.cause==='dig') splash(e+.18,turn.wave+1.7,0,.85*tailOf(boardKinds[person.kind]));
    goofy=false;
  }
  // Body and board apart, with the leash between them. `from` is the last pose on the board and `back` the first one again.
  const turned=new T.Euler(), hub=new T.Matrix4();
  function drawApart(plan,e,clock,from,back,deck,bend=0) {
    const {seed}=person, {side,length,tail,cause}=plan, q=apartAt(e,plan), {on}=q;
    let p=q.caught ? between2(cause==='held' ? diving(from,{grip:smooth(e,-.35,-.05),press:0,kick:0,duck:.6*smooth(e,-.35,-.05),knee:0},boardKinds[person.kind]) : from,swimPose(e,seed),q.swim) : between2(from,lies() ? slidePose(e,seed) : spills[cause].flip ? tumblePose(e,seed) : leapPose(cause,e,seed),smooth(e,0,.30));
    p=between2(p,fetchPose(e,clock,seed,q,side,q.caught ? 0 : 1.3*side),q.afloat);
    if (on>0) {
      const [a,b]=plan.climb, part=(u,v)=>smooth(e,mixed(a,b,u),mixed(a,b,v)), heave=Math.sin(Math.PI*on);
      p=between2(p,back,on,{hands:[part(0,.5),part(.06,.56)],feet:[part(.33,1),part(.22,.89)]});
      p.hip=plus(p.hip,vec(0,.22,0),heave); p.collar=plus(p.collar,vec(0,.20,0),heave);
    }
    // Turned about the hip.
    const place=at3(p.hip).multiplyScalar(size);
    loose.makeRotationFromEuler(turned.set(...q.spin,'YXZ')).multiply(pivot.makeTranslation(-place.x,-place.y,-place.z)).premultiply(hub.makeTranslation(place.x+q.body.x,place.y+q.body.y,place.z+q.body.z));
    adrift=true;
    const joints=drawBody(p), inWorld=v=>at3(v).multiplyScalar(size).applyMatrix4(loose), ankle=lies() ? inWorld(mix3(joints.shoulders[1],joints.elbows[1],.6)) : inWorld(joints.feet[!goofy && person.goofy ? 1 : 0]);
    adrift=false;
    const tip=new T.Quaternion().setFromEuler(turned.set(...q.tip,'YXZ')), plug=plus(q.board,point(0,.045,-.92*tail).applyQuaternion(tip)), held=mix3(tethered(ankle,plug,length),plug,q.near), board=plus(q.board,plus(held,plug,-1));
    // Pulled down at the tail the board rears up.
    const sunk=.5*(held.y-plug.y);
    board.y-=sunk;
    tip.multiply(new T.Quaternion().setFromAxisAngle(point(1,0,0),sunk/(.92*tail)));
    drawBoard(point(board.x,board.y+deck,board.z),tip);
    // While he pulls, the cord runs through his hands and what he has won hangs from them.
    let cord=cordOf(ankle,held,length,cordBits,vec(.5*side,-.45,-.75));
    if (!q.caught && e<.35) cord=trailOf(ankle,held,length,cordBits,bend).map((v,j)=>mix3(v,cord[j],smooth(e,0,.35)));
    if (q.haul>0) {
      const reach=inWorld(vec(0,.0,.5)), chest=inWorld(vec(0,-.04,.16)), won=cordOf(ankle,chest,Math.max(.5,length-size3(plus(held,chest,-1))),cordBits-4,vec(.6*side,-.5,.5));
      cord=cord.map((v,j)=>mix3(v,j<=cordBits-4 ? won[j] : j===cordBits-3 ? reach : mix3(reach,held,(j-cordBits+3)/3),q.haul));
    }
    drawCord(cord,(q.caught ? smooth(e,plan.from,plan.from+.4) : 1)*(1-smooth(e,plan.end-.5,plan.end)));
  }
  // ---------- spray ----------
  // The water under a place at a time, as the shaders have it (unfolded()) but without lip, ripples and chop: how high it
  // is, and where the displaced point lies.
  function waterAt(x,z,time,out) {
    const phase=boardPhase(x,z,time), {height,breaking}=sectionAt(x,-z,time,tau*Math.round(phase/tau)), c=Math.cos(phase), c2=2*c*c-1;
    out.x=x;
    out.y=.5*height*(c+.18*c2+.05*c*(2*c2-1))/1.05;
    out.z=riderZ(sea,x,z)+orbitalTravel(height,breaking)*Math.sin(phase)*direction.y+.5*height*breaking*(.26*c+.19*Math.max(0,c)**4);
    return out;
  }
  // Drops fly in a frame that stands upright and looks at the beach, whichever way the board points: its heading is 0, and
  // a calm of .664 takes the last slope out of it (`most` in the shader). Its middle lies on the water under the anchor.
  const here={x:0,y:0,z:0}, fore={x:0,y:0,z:0}, air={column:0,eye:[0,0,0],light:[0,1,0],glow:1,thin:0,blow:[0,0]};
  function inAir() {
    const {position:eye}=camera, sun=sea.sunDir.value, direct=sea.directSun.value, tint=sea.sceneTint.value, {x:wx,y:wz}=sea.windVelocity.value;
    waterAt(anchor.x,anchor.z,sea.clock.value,here);
    air.column=footingOf(anchor.x,anchor.z,0)+.664;
    const [x,y,z]=air.eye=[eye.x-here.x,eye.y-here.y,eye.z-here.z], far=Math.hypot(x,y,z) || 1, behind=(x*sun.x+y*sun.y+z*sun.z)/far, turn=.8*Math.max(0,behind);
    // Light goes round and through so fine a spray: it is lit as if it faced the sun, and shines when that stands behind
    // it. With the sun in the back of the camera it is turned a little, or every drop would be a mirror.
    const n=[sun.x-turn*x/far,sun.y-turn*y/far+.35,sun.z-turn*z/far], l=Math.hypot(...n) || 1;
    air.light=n.map(v=>v/l);
    // Many layers over each other would end at white in any light. So in the dusk, `lit` being how bright one of them is
    // (daylight() in the shader), each counts less.
    const lit=clamp(Math.sqrt(tint[11].x*(.66*tint[6].y)**2+tint[11].y*direct*(.66*tint[5].y)**2),.08,.95);
    air.glow=-Math.log(1-.95*lit)/(3*lit)*(1+.4*direct*Math.max(0,-behind)**3);
    air.thin=.75*pixel;
    air.blow=[.6*wx,.6*wz];
  }
  // One patch of water in the air, or a handful of drops: place and speed in that frame, radius, how much of the light
  // behind it it takes, 0 to 1, how far its flight draws it out, and how it is laid. Thinner than a pixel it is drawn as
  // wide as one, but fainter.
  function fleck(x,y,z,vx,vy,vz,r,much,mesh=mist,drawn=.011/r,laid=0) {
    const i=mesh.count;
    if (much<.004 || i>=mesh.instanceMatrix.count) return;
    const [ex,ey,ez]=air.eye, dx=ex-x, dy=ey-y, dz=ez-z, far=Math.sqrt(dx*dx+dy*dy+dz*dz) || 1;
    // The part of the way across the view, and the side of the streak square to both.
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
    // Without gloss its brightness is its colour and nothing else.
    duck.array.fill(0,4*i,4*i+4);
    mesh.count=i+1;
  }
  // What each move throws: how much, and as shares of its speed how far up and away from the middle of the turn.
  const throws={top:[1,1,.62],cutback:[1,.95,.72],bottom:[.85,.42,.68],pump:[.45,.40,.60],trim:[.3,.3,.5]};
  // The board of a ride at the k-th twentieth of a second: where it was, its speed, and what it tears off the water. Each
  // moment is worked out once and kept with the ride, as long as the sea stays the same.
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
        // From the middle to the tail, a metre along the water.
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
    // The harder the board is pressed round, the more water has to leave: speed times yaw rate is that push. Under the lip
    // it goes up, lower on the face it stays low and wide. Who learns only slides.
    const push=smooth(speed*Math.abs(rate)/9.81,.12,1.9), high=kind==='bottom' ? 1 : mixed(.5,1,smooth(lineAt(line,clamp(t,0,line.time)).lift,.4,.85));
    m={...p,v,side:-Math.tanh(4*rate),much:hard*push*mixed(.68,1,smooth(line.height,.6,2))*smooth(turn.base.who.skill,.25,.45)*smooth(t,.6*line.pop,line.pop+.2)*(1-smooth(e,0,.4))*smooth(speed,1,3.5),
      up:up*high,out:out*(1.5-.5*high),rail:kind==='bottom' ? 1 : 0};
    moments.set(k,m);
    return m;
  }
  // Smooth noise over the sheet, 0 to 1. Drawn by lot once, as this runs for every drop.
  const lots=Float32Array.from({length:4096},(_,i)=>hashed(i+.5)), lot=n=>lots[n&4095];
  const uneven=(x,y)=>{
    const i=Math.floor(x), j=Math.floor(y), k=i+571*j, p=x-i, q=y-j, u=p*p*(3-2*p), v=q*q*(3-2*q), a=lot(k), b=lot(k+571);
    return (a+(lot(k+1)-a)*u)*(1-v)+(b+(lot(k+572)-b)*u)*v;
  };
  // The spray of a ride, `t` seconds after its start. The rail and the tail shed a sheet of water, and every part of it flies
  // on from where and how fast the board was when it left, slowed by the air and pulled down. Neighbours fly alike, which is
  // what makes it a fan. Where it is thrown unevenly it grows fingers and tears: first a film (0), then drops (1), and what
  // is finest hangs in the wind as mist (2). `each` is how many of them leave in a beat.
  const each=[50,57.5,5.5], lasts=[.45,1.15,1.7], trackFor=2.6;
  function spray(turn,t) {
    const {line}=turn;
    if (pixel>.14 || t<.3*line.pop || t>line.time+.5+trackFor || lies() && pixel>.05) return;
    inAir();
    const reach=tailOf(boardKinds[person.kind]), fewer=clamp(.016/pixel,.12,1), bigger=1/Math.sqrt(fewer), seed=turn.wave*.37+person.seed, [wx,wz]=air.blow;
    const fling=(n,kind,k,a,b)=>{
      // Not quite evenly one after the other, or the sheet would show a weave.
      const w=Math.min(1,(n+lot(n))/each[kind]-k), left=beat*(k+w), age=t-left;
      if (age<=0) return;
      const much=a.much+(b.much-a.much)*w, luck=(n*.7548777+seed)%1;
      // Far off fewer and larger ones do. Whoever is left out fades, so that nothing jumps when the camera comes closer.
      const there=clamp(6*((.05+1.1*Math.sqrt(much))*fewer-luck),0,1)*smooth(much,.02,.12);
      if (there<=0) return;
      const life=lasts[kind]*(.35+.65*Math.sqrt(much))*(.6+.4*((n*.8191725+.1)%1));
      if (age>life) return;
      // Where on the edge it left, 0 near the front foot and 1 at the tail, and how evenly.
      const from=(n*.61803399+.5*lot(3*n+1)+seed)%1, j1=(n*.5698403+.3)%1-.5, j2=(n*.6710436+.7)%1-.5, j3=(n*.5497005+.4)%1, loose=[.05,.20,.42][kind];
      const broad=uneven(8*left+seed,1.7*from), fine=uneven(13*left,11*from+9+seed), u=age/life;
      const at=k=>a[k]+(b[k]-a[k])*w, yaw=at('yaw'), s=Math.sin(yaw), c=Math.cos(yaw), rail=at('rail'), blend=i=>a.v[i]+(b.v[i]-a.v[i])*w, aft=i=>a.aft[i]+(b.aft[i]-a.aft[i])*w;
      // A bottom turn peels it off the buried rail on the inside, all else throws it off the tail on the outside.
      const way=at('side')*(1-2*rail), back=reach*mixed(.25+.72*from,-.1+1.05*from,rail), off=.22*(1-.45*from)*way;
      const fast=(1.1+5.7*much)*(.45+.55*from)*(.50+.55*broad+.42*fine)*(1+loose*j1)*(kind===2 ? .85 : 1);
      const up=fast*at('up')*(1+loose*j2), out=fast*at('out')*way*(1.15-.3*from-loose*j2), keep=.45;
      const vx=keep*blend(0)+out*c+loose*j2*fast*s, vy=Math.max(-.3,keep*blend(1))+up, vz=keep*blend(2)-out*s+loose*j2*fast*c;
      // The air stops what is fine within a metre or two, the heavy water hardly.
      const slow=[1.4,.45+1.1*j3*j3,.28][kind], gone=Math.exp(-age/slow), run=slow*(1-gone), fall=kind===2 ? 2.2 : 9.81;
      const x=at('x')+aft(0)*back+off*c+wx*age+(vx-wx)*run-here.x, z=at('z')+aft(2)*back-off*s+wz*age+(vz-wz)*run-here.z, y=at('y')+aft(1)*back+.02+(vy+fall*slow)*run-fall*slow*age-here.y;
      const fx=wx+(vx-wx)*gone, fy=(vy+fall*slow)*gone-fall*slow, fz=wz+(vz-wz)*gone, fade=there*(1-u)*Math.min(1,2*(1-u));
      if (kind===0) fleck(x,y,z,fx,fy,fz,(.022+.11*age+.02*j3)*bigger,(.5+.6*fine)*fade*smooth(fine+.38-1.1*u,0,.3),mist,.6);
      else if (kind===1) fleck(x,y,z,fx,fy,fz,(.06+.26*age)*(.6+.8*j3)*bigger,1.3*fade*smooth(age,0,.05)*mixed(1,fine,.5),drops,.20,6.3*luck);
      else fleck(x,y,z,.5*fx,.5*fy,.5*fz,(.08+.38*much*Math.sqrt(u)+.1*j3)*bigger,.13*fade*smooth(age,0,.15),mist,.1);
    };
    for (let k=Math.floor(t/beat);k>=0 && t-beat*(k+1)<lasts[2];k--) {
      const a=passed(turn,k), b=passed(turn,k+1);
      if (Math.max(a.much,b.much)>.02) for (const kind of [0,1,2]) if (t-beat*(k+1)<lasts[kind]) for (let n=Math.ceil(k*each[kind]);n<(k+1)*each[kind];n++) fling(n,kind,k,a,b);
    }
    // What a turn has churned stays on the water where the tail went, a white track that the wave carries up and away.
    if (pixel<.05) for (let k=Math.floor(t/beat);k>0 && t-beat*k<trackFor;k--) {
      const {much,v,rest:[x,z]}=passed(turn,k), old=t-beat*k, white=Math.sqrt(much)*(1-old/trackFor)*smooth(old,0,.15);
      if (white<.04) continue;
      waterAt(x,z,sea.clock.value,fore);
      for (let j=0;j<6;j++) { const a=hashed(k+.17*j)-.5, b=hashed(k+.13*j+.5)-.5; fleck(fore.x-here.x+(.35+.3*old)*a,fore.y-here.y+.03,fore.z-here.z+(.35+.3*old)*b,v[0],0,v[2],.07+.05*(a+b),(j%2 ? 1.2 : .4)*white,j%2 ? drops : mist,.35,j%2*6.3*a); }
    }
  }
  // From the frame of the board into that of the spray, for what the water does around a body.
  function besides(x,z) {
    const s=Math.sin(angles.x), c=Math.cos(angles.x), side=goofy ? -x : x, wx=c*side+s*z, wz=c*z-s*side;
    waterAt(anchor.x+wx,anchor.z+wz,sea.clock.value,fore);
    return [wx,fore.y-here.y,wz,s,c];
  }
  // Water thrown up where the body goes in: a crown that tears into drops and falls back in an arc.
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
  // What a hand throws up when it goes in, and the fins of a bodyboarder all the time. `phase` counts strokes, `hard` how
  // much is put into them.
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
  // Somebody who learns, in the white water. The board is the frame, whoever stands beside it is drawn around it.
  function lesson(base,i,clock,cull) {
    const {x,z,run}=base, {skill,seed}=person, kind=boardKinds[person.kind], omega=sea.omega.value, k=sea.k.value, period=tau/omega, pace=omega/(k*direction.y), ahead=1.25, creep=1.5;
    // The bore reaches the place of this surfer at the same moment of every wave.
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
    let along=z, yaw=0, step=0, stride=0, afoot=1, watch=1;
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
    if (cull && unseen(anchor.x,anchor.z)) return;
    const depth=clamp(-ground(anchor.x,riderZ(sea,anchor.x,anchor.z)),.2,1.1), wobbling=softly(t,up,up+.5)*(1-softly(e,0,.6));
    angles.set(yaw+heading+.05*wobbling*Math.sin(2.1*t+seed),wobbling*.10*Math.sin(3.3*t+seed));
    // Whoever stands braces against each bore that comes by: a hop, a shoulder turned.
    const passing=boardPhase(anchor.x,anchor.z), near=Math.cos(passing)>0 ? Math.exp(-((Math.sin(passing)/.45)**2)) : 0;
    const wade=(more={})=>offsetPose(wadePose({depth,side:-side,step,stride,turned:-side*watch*Math.abs(Math.cos(yaw/2)),clock,seed,hop,...more}),vec(side*.47,-depth-.02,-.12));
    const hop=.8*near, foot=person.goofy ? flipped : p=>p;
    let p, on=0;
    if (!goes || t<-mountTime || t>=time+off) p=wade();
    else {
      const paddle=paddlePose({phase:strokes(clock),effort:softly(t,-.9,-.5)*(1-softly(t,-.05,.3)),skill,seed});
      const lying=diving(paddle,{grip:softly(t,0,.45),press:.42*softly(t,.1,.7),kick:0,duck:0,knee:0},kind);
      lying.collar=plus(lying.collar,vec(.02*Math.sin(3.1*t+seed),.03*Math.sin(6.7*t+seed),0),softly(t,.2,.8));
      // Between standing and lying: the chest over the middle, the hips still outside the rail, the legs in the water.
      // From there they come round the tail, not through the board.
      const half=pose(vec(side*.33,.06,-.34),plus(vec(side*.33,.06,-.34),unit3(vec(-side*.42,.26,.80)),body.spine),{arch:-.01,chest:.12*side,pelvis:.25*side,gaze:[0,0],
        hands:[vec(-.24,.07,.42),vec(.24,.07,.42)],elbows:pair(.7,.2,-.6),palms:[[1,0],[1,0]],feet:[vec(side*.42-.10,-.62,-.72),vec(side*.42+.10,-.52,-.82)],knees:pair(.1,-.3,1),toes:[[0,1.6],[0,1.8]]});
      const mounted=(a,u)=>{
        if (u<.5) { const v=softly(u,0,.5); return between2(a,half,v,{hands:[softly(u,0,.36),softly(u,0,.42)],feet:[softly(u,.1,.5),softly(u,.2,.5)],gaze:v}); }
        const v=softly(u,.5,1), q=between2(half,lying,v,{hands:[v,v],feet:[softly(u,.5,.92),softly(u,.56,1)],gaze:v});
        q.feet=q.feet.map((f,j)=>plus(f,vec(side*.10,.10,-.28),Math.sin(Math.PI*(j ? softly(u,.56,1) : softly(u,.5,.92)))));
        return q;
      };
      // Somebody with the right foot in front gets up the other way round.
      const riding=s=>foot(popUp(foot(lying),ridePose({...kind,crouch:crouch+.10*Math.sin(1.7*s+seed),toe:.25*Math.sin(2.3*s+seed),look:.15*Math.sin(s),skill,seed,clock,wobble:1.5}),mixed(-.3,1.05,(s-up)/pop),{skill,...kind}));
      if (t<=time) {
        // Hands first, then the chest thrown over the middle, a wriggle, and the legs come up last.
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
        // Seat first off the tail. The board shoots on, and is fetched.
        const fall=softly(e,0,.42), rise=softly(e,1.2,2.5), fetch=softly(e,2.5,off), back=1.8;
        on=1-fall;
        const sits=offsetPose(seatPose(e,seed),vec(side*.25*fall,mixed(.55,Math.max(.10-depth,-.34-.50*softly(e,.25,.55)*(1-softly(e,.95,1.5))),fall),-.35-back*fall));
        const stands=wade({step:1.5*fetch,stride:.8*softly(e,2.5,3)*(1-softly(e,off-.5,off)),turned:0});
        p=between2(between2(riding(time),sits,fall),offsetPose(stands,vec(0,0,-back*(1-fetch)-.25*(1-fetch))),rise);
      }
    }
    // Deep enough the water carries a part of whoever stands, so a bore lifts him.
    dive.set(0,0);
    anchor.y=-.03*on;
    grounded=.25*(1-on);
    // Where it is too shallow for a hand to rest on the floating board, he holds it up by the rail.
    const held=(goes && t>time ? softly(t,time+off-.4,time+off+.6) : 1-on)*Math.max(0,.72-depth);
    bone.rotation.set(-.35*held,0,0);
    drawBoard(point(0,.031+.9*held,0),bone.quaternion.clone());
    grounded=.55*(1-on);
    drawBody(p,{wear:place=>place==='chest' ? rented[base.school] : suit});
    if (goes && end==='fall') splash(e-.38,wave,side*.3,-1.5);
    grounded=0;
  }
  // Out to the takeoff and home again: the same paddling as on the way in from the beach.
  function paddling(turn,clock) {
    const {out,home,pops,run,slant,line,swift,ready}=turn, ease=(v,a,b)=>softly(v,a,b);
    if (!line && clock<turn.back) {
      const {go,stop,end,way}=turn, turnBy=go-1.5;
      if (clock<turnBy) {
        const u=clock-turn.from, p=out.at(metresAfter(u,out.length,swift,1.6));
        return {...p,water:true,effort:1,drive:ease(u,.6,2.2),sit:1-ease(u,0,2.2),free:ease(u,2.2,3.2)*(1-ease(clock,turnBy-1.8,turnBy-.6))};
      }
      // Round to the beach, a look back at the wave, a few hard strokes, and up on the seat again.
      const last=out.at(out.length).yaw, aim=way*.35, u=ease(clock,turnBy,go+.5), w=ease(clock,go,stop+.9);
      return {x:mixed(ready.x,end.x,w),z:mixed(ready.z,end.z,w),yaw:last+way*Math.abs(turnTo(last,aim))*(turnTo(last,aim)*way<0 ? -1 : 1)*u,
        water:true,sprinting:clock-go-sprintTime,sprint:ease(clock,go,go+.8)*(1-ease(clock,stop-.1,stop+.4)),effort:1-ease(clock,stop+.6,stop+2.3)*(1-ease(clock,turn.back-1.6,turn.back-.1)),drive:1-ease(clock,stop-.2,stop+.3),sit:0,free:0,look:-way*1.3*(ease(clock,turnBy,go)*(1-ease(clock,go+.5,go+1))+ease(clock,stop-.2,stop+.3)*(1-ease(clock,stop+2.2,stop+3)))};
    }
    const aim=line ? Math.atan2(line.way*slant,1) : 0;
    if (line && clock<pops) {
      const t=clock-pops, turnBy=pops-sprintTime-1.5;
      if (clock<turnBy) {
        const u=clock-turn.from, s=metresAfter(u,out.length,swift,1.6), p=out.at(s);
        return {...p,water:true,effort:Math.min(ease(u,.6,2.2),1),sit:1-ease(u,0,2.2),free:ease(u,2.2,3.2)*(1-ease(clock,turnBy-1.8,turnBy-.6))};
      }
      // Turn round on the spot, then sprint.
      const s=run-(sprintPace*eased(-sprintTime,-sprintTime+1.2,t)+(sea.omega.value/sea.k.value-sprintPace)*eased(-.75,.05,t)), last=out.at(out.length).yaw, u=ease(clock,turnBy,pops-sprintTime+.5);
      return {x:turn.x0-line.way*slant*s,z:-turn.d0-s,yaw:last+line.way*Math.abs(turnTo(last,aim))*(turnTo(last,aim)*line.way<0 ? -1 : 1)*u,water:true,effort:1,sit:0,free:0,sprinting:t,sprint:ease(t,-sprintTime,-sprintTime+1),
        look:(1-ease(t,-1.6,-.6))*ease(t,-sprintTime-1,-sprintTime)*-line.way*.9};
    }
    const {loss}=turn, u=(loss ? delayed(loss,clock) : clock)-turn.back, s=metresAfter(u,home.length,swim,2.2), p=home.at(s), left=strideTime(home.length,swim,2.2)-u;
    const way={...p,yaw:p.yaw+turnTo(p.yaw,turn.homeYaw)*(1-ease(u,0,3.4)),water:true,effort:1,drive:ease(u,.2,1.4),sit:1-ease(left,.2,3.2),free:ease(u,2.4,3.6)*ease(left,3.4,4.6)};
    return loss ? swept(loss,way,clock) : way;
  }
  // On foot with the board under the arm, and out of one set of clothes into another.
  function landPose(m,i,held) {
    const {stand,stride=0,step=0,dress=1,carry=1,kneel=0,stoop=0}=m;
    const during=(a,b,c,d)=>m.changing ? smooth(dress,a,b)*(1-smooth(dress,c,d)) : 0;
    const strip=during(.01,.05,.10,.15), legs=during(.16,.23,.52,.58), sleeves=during(.58,.62,.79,.83), zip=during(.84,.88,.96,1);
    const hem=smooth(dress,.24,.54), stooped=Math.max(.5*stoop,legs*(1.2-.75*hem),.75*kneel,.12*sleeves);
    const swing=stride*Math.sin(2*Math.PI*step), clock=sea.clock.value, idle=(1-stride)*.02*Math.sin(.6*clock+person.seed);
    // The weight goes from foot to foot, the hips turn with the legs and the shoulders against them.
    const hip=vec(.018*stride*Math.cos(2*Math.PI*step)+idle,.885-.03*swing*swing-.12*stooped-.36*kneel,-.20*stooped);
    const collar=plus(hip,unit3(vec(-.4*idle,Math.cos(1.2*stooped),.07+.03*stride+Math.sin(1.2*stooped))),body.spine);
    const p=pose(hip,collar,{arch:-.010-.05*stooped,pelvis:.13*swing,chest:-.10*swing,gaze:[m.look ?? .35*(1-stride)*(1-stooped)*Math.sin(.4*clock+person.seed),.05+.75*stooped]});
    p.hands=[];p.elbows=[];p.palms=[[0,0],[0,0]];p.feet=[];p.knees=[];p.toes=[];
    for (const j of [0,1]) {
      const side=2*j-1, phase=T.MathUtils.euclideanModulo(step+(side>0 ? .75 : .25),1), advance=smooth(phase,.5,1);
      // Hold the foot fixed during the support half of each stride.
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
      // The arm reaches round a bodyboard, which is too wide to hold from above.
      if (side>0) hand=mix3(hand,lies() ? vec(.39,.88,.03) : vec(.33,.84,.03),smooth(carry,.7,1));
      // Both hands on the board while it comes down.
      if (carry>0 && carry<1) hand=mix3(hand,plus(held,vec(.1*side,-.04,.22*side)),smooth(carry,0,.2)*(1-smooth(carry,.8,1)));
      hand=mix3(hand,vec(.13*side,1.66,.08),strip);
      hand=mix3(hand,vec((.17-.05*hem)*side,.16+.76*hem,.24-.12*hem),legs);
      // First the right sleeve, then the left one.
      hand=mix3(hand,vec(side*lerp(side>0 ? .40 : -.24,side>0 ? -.24 : .40,smooth(dress,.66,.74)),1.10,.34),sleeves);
      if (side>0) hand=mix3(hand,vec(.05,lerp(1.08,1.50,smooth(dress,.88,.95)),-.19),zip);
      p.hands.push(mix3(hand,vec(.10+.05*side,.20,.27),kneel));
      p.elbows.push(mix3(lies() && side>0 ? vec(1,.1,-.5) : vec(.30*side,-.3,-1),vec(.9*side,.1,-.3),Math.max(strip,sleeves,zip)));
    }
    return p;
  }
  function surfer(route,base,i,cull) {
    const clock=sea.clock.value;
    person=base.who;
    size=person.size;
    skin=skins[person.tone];
    goofy=false;
    calm=0;
    if (base.pupil) return lesson(base,i,clock,cull);
    const trip=base.trip && roundAt(base,clock), kind=boardKinds[person.kind];
    if (trip && !trip.person) {
      if (!trip.car) return;
      // Nobody to be seen, but the board drives along on the roof.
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
      if (t>=0 && clock<turn.back) return drawTurn(turn,i,clock);
    }
    const m=turn ? visitMotion(base,i,clock,{person:paddling(turn,clock)},turn,c=>paddling(turn,c)) : trip && trip.person.sit!==1 ? visitMotion(base,i,clock,trip,base.trip,c=>roundAt(base,c).person) : waitingMotion(base,i,clock);
    const {yaw,travelYaw,distance,track,height,breaking,diveTime,stand=0,floor=0,carry=1,dress=1,rise=0,dip=1}=m;
    anchor.set((m.x??base.x)-distance*Math.sin(travelYaw),0,(m.z??base.z)-distance*Math.cos(travelYaw));
    correctDrift(track,height,breaking);
    figure(anchor.x,anchor.z,m.sprint ? 48 : 20,!!stand);
    // Whoever walks ashore may stand far above the water.
    if (cull && !stand && !turn && unseen(anchor.x,anchor.z)) return;
    angles.set(yaw,0);
    // Half back in his seat a surfer dives half as deep. A board with this much foam can not be pushed under: its
    // rider rolls over with it, hangs below and lets the wave run over the hull.
    const heavy=kind.hull==='round', flat=lies(), held=divePose(flat ? 1.25*diveTime : diveTime,m,heavy ? 1 : person.skill,flat ? .55 : kind.long);
    const [press,kick,duck]=['press','kick','duck'].map(k=>heavy ? 0 : dip*held[k]), grip=Math.max(dip*(heavy ? smooth(diveTime,-2.6,-2.15)*(1-smooth(diveTime,1.7,2.3)) : held.grip),rise), over=heavy ? dip*smooth(diveTime,-2.1,-1.0)*(1-smooth(diveTime,.45,1.6)) : 0;
    dive.multiplyScalar(heavy ? 0 : dip);
    const sit=1-smooth(m.stance,0,.5), perch=sit*(1-grip)*(1-rise);
    if (!stand) scull(yaw,sit);
    calm=1-(m.sprint ?? 0)*smooth(m.sprinting ?? 0,-1.5,-.3);
    let p=(flat ? kneeDive : diving)(wetPose(m,i,clock),{grip,press:Math.max(press,.6*rise),kick,duck,knee:heavy ? 0 : dip*held.grip},kind);
    // Lower body and board together. A shortboard under a surfer who lies on it is awash, the foam boards float high.
    // Seated, hips and legs take the rest of the weight: in photos of the line-up the water is at the belly.
    // Whoever hangs on a bodyboard only leans on it: the tail goes under, the nose comes up.
    anchor.y=-(flat ? draught() : (.055+.012*sit+.20*perch)*kind.low)*(1-duck)-.10*over;
    if (flat) dive.y+=(sternDown+.08*perch)*(1-grip)*(1-stand);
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
      // The upper rail of a bodyboard goes right under the armpit.
      const tucked=flat ? 1 : 0;
      at=point((.30-.055*tucked)*smooth(stand,0,.7),.02+(1.01-.03*tucked)*stand-.3*(m.kneel ?? 0),.06*stand);
      bone.rotation.set(0,0,smooth(stand,.38,1)*(Math.PI/2+.2*tucked));
    }
    if (carry<1) {
      // Over the head from the roof to under the arm, and back up.
      const up=racked(m.car,base.trip.hand,anchor.x,anchor.z-bendAt(sea.bay.value,sea.halfWidth.value,anchor.x),yaw,floor);
      carried.copy(bone.quaternion);
      at.lerp(up,1-carry);
      at.y+=.55*Math.sin(Math.PI*carry);
      bone.quaternion.copy(rack).slerp(carried,smooth(carry,.35,1));
    }
    // The weight on the tail lifts the nose out of the water, turned about the seat 20 cm behind the middle.
    const nose=flat ? 0 : .27*perch*(1-stand);
    if (nose>0) {
      bone.rotation.x-=nose;
      at.y+=.2*Math.sin(nose);
      at.z-=.2*(1-Math.cos(nose));
    }
    drawBoard(at,bone.quaternion.clone());
    if (stand) p=between2(p,landPose(m,i,at),stand);
    const shirt=shirts[i%shirts.length], jeans=trousers[i%trousers.length], worn=(...list)=>{ for (const [until,colour] of list) if (dress<until) return colour; return suit; };
    const joints=drawBody(p,{bareFeet:dress<.15 ? leather : skin,wear:dress>=1 ? inSuit : (place,side)=>
      place==='chest' ? worn([.08,shirt],[.70,skin],[2,panels[person.suit]]) : place==='neck' ? worn([.08,shirt],[.78,skin]) : place==='sleeve' ? worn([.08,shirt],[side>0 ? .66 : .76,skin]) :
      place==='thigh' ? worn([.16,jeans],[.46,shirts[(i+3)%shirts.length]]) : worn([.16,jeans],[side<0 ? .28 : .38,skin])});
    if (!stand) dabble(joints,strokes(clock)+(m.sprinting ? sprinted(m.sprinting) : 0),(m.drive ?? 1)*smooth(m.stance,.4,.9)*(1-grip)*(.55+.45*(m.sprint ?? 0)));
    grounded=0;
  }
  let wakesOf=[], ground=()=>0, eyes=null;
  function paddle(route) {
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
    for (const [i,base] of route.bases.entries()) surfer(route,base,i,true);
    // The sea shows the trail of two boards: the nearest.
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
  return {paddle,stand,simplified,shoulderOf,crestAt,ridesOf,aboard,probe,felt:()=>felt,through(who) { eyes=who; },throwAt,parts:[[footingPoints,footingView]]};
}

function diffuseSky(code) {
  return code===3 || code>=45;
}
// The light of the hour as eight colours, in the order the shaders read them (atmosphere above).
// By day a pale grey blue in salt haze, in the morning fresh blue and peach, in the evening
// blue grey and rose away from the sun, pale towards it. All values are display colours.
// By day the sky follows photos and webcams of these beaches (photo/judge.md), and its colour
// goes with the cloud of the hour (blue, 0 to 1), not with the clock. Clear and mainly clear
// (WMO 0, 1), away from the sun, photos by height (photo/judge.md, sky split by cloud class):
// L*/C* 63 to 77/8 to 24 at 0 to 3 degrees, 68 to 76/18 to 28 at 3 to 7, about 66/37 at 7 to 12
// and 55/43 at 12 to 20 (one photo each), and a cirrus-veiled cam at C* 7 to 12. Aimed at the
// middle: through the develop pass in finish() this sky gives L*/C* 70/13 at 1 degree, 69/20 at
// 5, 64/27 at 10, 60/32 at 15 and 55/37 at 25, hue 255. Towards the sun sunHaze() whitens it.
// Those single photos were the deep end: at the top of a phone the clear sky came out at C* 25 to
// 28.5, hue 252 to 260, L* 55 to 59 (1 Jan 2027), where 61 photos of these beaches whose top is a
// cloudless blue (the sun 6 to 40 degrees high) hold C* 15 (p75 18.5, at every height of the sun),
// hue 266 and L* 64, and a film of the coast at 33 to 38. So band and zenith keep .55 of their
// chroma in CIELAB and gain 4 L*, and the zenith turns from hue 255 to 267: at the top of a phone
// L* 63 to 64, C* 14.7 to 15.4, hue 265 to 267, of a computer C* 13.5 to 13.7 (toward the sun at
// Zavial 8.4). The water, which mirrors it, went from C* 12 to 15 to 8 to 10 (photos: median 10).
// Thin cloud and haze (WMO 2, or no code): the paler one, L* 62 to 64, C* 6 to 12. A closed
// cover: grey.
// Before they were a dome: the horizon L* 79 to 87, the top C* 52 to 57, 17 to 42 L* darker.
// The horizon of the day also tints the haze, so far land takes its colour.
function hourLight(T,altitude,morning,clear,blue=0) {
  const {smoothstep,lerp}=T.MathUtils;
  const hazy=[[1,1,1],[.508,.543,.578],[.589,.608,.615],[.543,.579,.612],[.507,.575,.638],[1,1,1],[1,1,1]];
  const sunny=[[1,1,1],[.547,.622,.687],[.632,.695,.736],[.653,.708,.782],[.439,.531,.649],[1,1,1],[1,1,1]];
  const day=hazy.map((c,i)=>c.map((x,k)=>lerp(x,sunny[i][k],blue)));
  const low=morning
    ? [[1,1,1],[.78,.76,.84],[.90,.84,.76],[.63,.70,.84],[.513,.572,.664],[1.18,.90,.70],[.88,.92,1.02]]
    : [[1,1,1],[.68,.57,.69],[.86,.76,.66],[.57,.45,.62],[.400,.447,.548],[1.24,.83,.56],[.80,.76,.91]];
  // The sky warms from 20 degrees, full at 6: at 16:30 in winter (7 to 11 degrees) the sky away
  // from the sun turns towards violet at the top (hue 270 to 276), at the chroma of the day. The rose and lavender of the horizon
  // and the band only come with the sun down (below). A little less under high cloud, only
  // a trace of it in rain and fog.
  // The light on land, water and clouds (5, 6 and the share in 7) turns low later, from 16
  // degrees, full at 4: a camera keeps it as bright as at noon for longer. On the sky's ramp, at
  // 16:30 sunlight lost 4% and skylight 8%, the water body 8% and cloud tops 11%: the near sea at
  // Tonel stood at L* 21 (photos 26 to 52, now 27) and the brightest cloud at 74 (now 77).
  const w=(1-smoothstep(altitude,6,20))*clear;
  const lit=(1-smoothstep(altitude,4,16))*clear;
  // The rose and lavender of horizon and band belong to the sun below the horizon, the belt of
  // Venus (reports/5348.jpg, a morning, hue 305 to 315, at -3.2 degrees). While the sun is up, the
  // sky away from it keeps a warm grey horizon under a neutral band: Castelejo on a morning with
  // the sun 2.5 degrees high (reports/5638.jpg, looking away) stands at C* 3 to 5, b* +4 to +5, hue
  // 64 to 79 just above the horizon, C* 3 a few degrees up and hue 272 to 278 from there to the top.
  // With the rose from 12 degrees our 17:00 (Amado 3.9 degrees) stood lavender-pink there, hue
  // 308 to 311, C* 15 to 17, the sky half-way up at 291 to 299 and the sea beneath it at 290.
  // So with a low sun, morning and evening, the horizon goes warm grey and the band a pale
  // blue-violet (same luminance as the rose ones), from 12 degrees, full at 2, and the rose of the
  // morning or the evening comes once the sun is down. A grey band (hue 272, C* 6) took the sky
  // half-way up to hue 255 to 264, C* 7 to 18. The morning's at the luminance of its own rose: photos
  // of mornings with the sun 0 to 4 degrees up stand at L* 66 to 82 just above the horizon, warm (hue
  // 52 to 117, C* 3 to 10), and at 56 to 79 half-way up (5638, 5622, 5637, 5498).
  const dusk=morning ? [,[.809,.763,.723],,[.685,.690,.798]] : [,[.639,.595,.557],,[.476,.482,.583]];
  const warm=(1-smoothstep(altitude,2,12))*clear, pink=(1-smoothstep(altitude,-4,1))*clear;
  const twilight=(x,i,k)=>lerp(lerp(x,dusk[i][k],warm),low[i][k],pink);
  // Solar elevation in local time. Keep a readable blue floor by the end of nautical twilight.
  // A camera opens up as the light goes: 405 surf-guide photos keep their median L* at 55 to 60
  // with the sun 0 to 5 degrees high as at noon. So the picture darkens only once the sun is
  // down (it took a fifth off at sunset, about 10 L*).
  const daylight=smoothstep(altitude,-14,2);
  const all=day.map((c,i)=>new T.Vector3(...c.map((x,k)=>i===1 || i===3 ? twilight(x,i,k) : lerp(x,low[i][k],i>=5 ? lit : w))));
  // The sun as the sky shows it, its disc, glow and aureole: strength on that ramp, colour with
  // blue and green on the sky's ramp and red on the light's.
  const glow=[0,1,2].map(k=>lerp(day[5][k],low[5][k],k ? w : lit)), Y=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
  const shown=new T.Vector3(...glow).multiplyScalar(Y(all[5].toArray())/Y(glow));
  all[5].set(...sunBeam(altitude).map(x=>lerp(1,x,clear)));
  all[0].set(.22+.78*daylight,.29+.71*daylight,.43+.57*daylight);
  // Under a closed cover the horizon turns pale grey, for the sky and the haze alike: C* under
  // 1.5 in overcast photos.
  if (clear<1) for (const c of [all[1],all[2]]) c.lerp(new T.Vector3(.835,.85,.865),.75*(1-w));
  const land=landBalance(T,altitude,clear);
  // A camera opens up as the light on level ground goes (sunBeam()), and a wall facing a low sun
  // then rose above its noon brightness: 1.35 times at 13 degrees, where the Amado cliff at 16:00
  // stood at L* 57 to 58, over sunlit cliffs in photos (40 to 56). The camera on the Sagres
  // headland shows the same sunlit cliff at 17:00 (5 degrees) as at 14:00 (24): its brightest
  // tenth at L* 71 and 68, its sky at 68 and 64. So on land the sun is held: a wall facing it stands
  // at most as bright as one facing the sun of 25 degrees. The sea and its white water keep the
  // light they were matched to in photos of a low sun.
  const facingSun=Math.cos(Math.max(0,altitude)*Math.PI/180)*Y(all[5].toArray().map(x=>x*x));
  const held=Math.min(1,Math.cos(25*Math.PI/180)/Math.max(facingSun,1e-3));
  all.push(new T.Vector3(0,lit,-1),new T.Vector3(),new T.Vector3(w,land.sky,land.turned),shown,land.balance,
    new T.Vector3(land.balance.x,land.balance.y*held,land.balance.z*held));
  return all;
}
// How land takes the light of the hour (daylight() in atmosphere). In photos of these beaches the
// sunlit part of a surface stands 10 to 12 times the open shade beside it close by, 4 to 9 on cliffs
// 300 m to 1.5 km off through the haze (photo/light/ratios.txt). Here sky and sun were added as
// display values, the sun's cosine with them: sand in the sun at 25 degrees stood 1.4 times its
// shade in display values, 2 in light, and a wall in open shade kept a fifth of the light of one
// facing the sun. Added as light, open shade keeps SHADE of the sky (.38 of its light) and the sun
// gains SUN, which keeps the sunlit land as bright as before: near, the ratio comes to 8 on flat
// ground at 25 degrees and 6 at 13. A wall sees half the sky of level ground and half ground,
// which throws back its albedo times the light on it: the sun at the sine of its height and the
// sky (BOUNCE, the share of that light, is 1; daylight()). In open shade
// beside dry sand a wall facing the sun then stands 6 times its shaded side in light at 25 degrees
// and 10 at 13, where .28 of the sun from any ground and no sky made 9 and 14. A face turned from
// the sun takes back TURNED of the sky that open shade loses, a cast shadow on a slope or wall half
// of that: the half of a clear sky away from the sun is its darker half. On Arrifana's slopes near
// the beach the shade then stands at L* 6, where it fell to 3 or 4 (9 before the light was added in
// squares), 8 to 12 times below the sunlit slope. More would lift the shaded gullies of the cliffs
// across the bay in the default view of 16:00 by more than 1 L*.
// As the sun sinks its part of the light on the ground falls and the sky's grows: open shade keeps
// SHADE of the sky only as far as the sun still has its part of 25 degrees (sunShare()), .80 of the
// sky's light at 7 degrees and .59 at 13. Under cloud and once the sun is down the light goes back
// to the sky alone.
function landBalance(T,altitude,clear) {
  const SHADE=.62, SUN=4, BOUNCE=1, LEVEL=.593, TURNED=.6;      // LEVEL: the sky's light on level ground in daylight(), .77 squared
  const sunny=T.MathUtils.smoothstep(altitude,0,5)*(clear<1 ? .12 : 1), sky=1+(SHADE*SHADE-1)*sunny*sunShare(altitude);
  return {balance:new T.Vector3(sky,1+(SUN-1)*sunny,BOUNCE*SUN*sunny*Math.max(0,Math.sin(altitude*Math.PI/180))),sky:BOUNCE*LEVEL*sky*sunny,turned:TURNED};
}
// The direct sun on land, water and people, in display colour against the sun of 11:00 in winter
// (25 degrees), on which the day was set. Its beam through the air per channel, at the sRGB
// primaries (612, 549 and 464 nm): Rayleigh, aerosol .13 at 550 nm with Angstrom exponent 1 (a
// clear winter day; ACE-2 measured .15 at Sagres) and 300 DU of ozone, along the air mass of
// Kasten and Young (1989). A camera opens up as the light on the ground goes (the exposure rule in
// hourLight()): the beam on level ground and the sky's light, about .6 of what the air scatters out
// of the beam. So a wall facing a low sun stands brighter than at 11:00 while the beam weakens:
// 1.16 : 1.12 : 1.02 at 13 degrees, .95 : .80 : .49 at 4, where the old ramp gave 1.09 : .97 : .83
// and 1.24 : .83 : .56; it reddens from 10 degrees down. Metered on the sky's light alone the camera
// opens less (.91 : .87 : .79 and .57 : .48 : .29) and the gold path at Beliche at 17:00 went out.
// The light from the sky (6) keeps its ramp. From 25 degrees up the sun stays as the day was set.
function sunBeam(altitude) {
  const depth=[.219,.255,.354], rad=Math.PI/180;
  const ground=a=>{ const t=Math.exp(-depth[1]*airMass(a)); return Math.sin(a*rad)*(t+.6*(1-t)); };
  const a=Math.min(25,Math.max(.5,altitude)), open=ground(25)/ground(a);
  return depth.map(t=>Math.sqrt(Math.exp(-t*(airMass(a)-airMass(25)))*open));
}
// The air the sun's light crosses at this height, in atmospheres (Kasten and Young, 1989).
function airMass(a) { return 1/(Math.sin(a*Math.PI/180)+.50572*(a+6.07995)**-1.6364); }
// The sun's part of the light on level ground, its beam against the beam and the sky's light (.6 of
// what the air scatters out of it, as in sunBeam()), at 549 nm, relative to 25 degrees: .32 at 7
// degrees, .67 at 13, 1 from 25 up.
function sunShare(altitude) {
  const part=a=>{ const t=Math.exp(-.255*airMass(a)); return t/(t+.6*(1-t)); };
  return part(Math.min(25,Math.max(.5,altitude)))/part(25);
}
function directLight(T,altitude,diffuse) {
  return T.MathUtils.smoothstep(altitude,0,5)*(diffuse ? .12 : 1);
}

// Regional scale uses kilometres. The centre is 37.15 N, 8.76 W.
// The underlying coordinates match engine/basemap.py and the raster bounds.
function coastView(T, scene, camera, redraw, grain, sceneTint, rockFormat, load, pour) {
  const point = new T.Vector3();
  const kx = 111.32*Math.cos(37.1*Math.PI/180), ky = 110.96;
  const width = .84*kx, height = .67*ky;
  const map = new T.PlaneGeometry(width,height,256,256);
  map.rotateX(-Math.PI/2);
  // Project the coastline into the regional raster once. The same path
  // supplies the first frame and masks offshore noise in the elevation tiles.
  const land = new Path2D(D.base.land);
  function coastRaster(w,h,source) {
    const buffer = document.createElement('canvas');
    buffer.width=w;
    buffer.height=h;
    const ctx=buffer.getContext('2d');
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
  // The coast from above, 1.1 MB. No picture of a beach shows it, so it comes
  // with the first map or once the first beach is open.
  let sought=false;
  function seek(seen) {
    if (sought) return;
    sought=true;
    load('algarve.jpg',texture=>{
      const use=()=>redraw(()=>{
        imagery.value.dispose();
        imagery.value=texture;
      },texture);
      // Behind a moving sea it takes its time.
      if (seen) pour(texture,()=>false,use); else use();
    });
  }
  let elevations;
  const heights = new T.Texture(), ground = new Image();
  const relief={};
  awaiting.add(relief);
  // Read as numbers: this one always comes as an image and through a canvas.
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
  meshInCells(T,map,12,12);
  const region = new T.Group(), centre = new T.Vector2();
  // Resample nearby 20 m surveys into a moving 5.12 km terrain window.
  // The survey fade is tied to the view, independent of the kilometre snap.
  const tileSize=257, step=survey.cell_m, channels=4;
  const tile=new T.DataTexture(new Uint8Array(tileSize*tileSize*channels),tileSize,tileSize,T.RGBAFormat);
  tile.magFilter=tile.minFilter=T.LinearFilter;
  tile.needsUpdate=true;
  const middle=new T.Vector2(), tileMid=new T.Vector2(1e6,1e6), morph={value:0};
  // Where the vertex shader draws the grid together round the focus, for each axis on its own.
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
  // Stream one regional tile around the focus, even before a beach is
  // selected. Adjacent breaks can share the same 5.12 km square.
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
      // Keep the overlapping footprint so roads across the seam stay in view.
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
    // Keep the regional mosaic after a failure and retry on a later visit, never every frame.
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
  // Load the land around the next beach at take-off. It is laid out later, at the top.
  let fetched=null;
  function fetchLand(m) {
    if (requested===m || fetched?.m===m) return;
    if (fetched) { fetched.done=texture=>texture.dispose(); fetched.texture?.dispose(); }
    const stock=fetched={m,done:texture=>{ stock.texture=texture; },fail(){ if (fetched===stock) fetched=null; }};
    load('land/uplands/'+m.spot.id+'.webp',texture=>stock.done(texture),()=>stock.fail());
  }
  // Continue the nearest break on the regional survey without drawing
  // its full water grid. Fade at a tie between forecast markers.
  const train={value:new T.Vector4()}, trainStart={value:new T.Vector4()};
  const trainAxis={value:new T.Vector4()}, trainArc={value:new Float32Array(17*2)};
  const motion=waveUniforms(T), sidePass={value:0};
  const profile=new Float32Array(baySize);
  let forecast;
  function preview(view,clock,heightPx){
    train.value.w=0;
    if (view.r>=3500 || !survey.beaches) return false;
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
      setTrains(motion,frame,q,width,profile,h,period,tide,T.MathUtils.smoothstep);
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
    const footprint=.728*view.r*Math.hypot(train.value.x,train.value.y)/heightPx;
    const secondary=.728*view.r*motion.shelf.value[0].w/(36*heightPx);
    sidePass.value=1-smoothstep(secondary,.7,1.8);
    train.value.w*=1-smoothstep(footprint,.7,1.8);
    return train.value.w>.04;
  }
  // `ahead` is where a flight will land: its land is laid out while the map is far below.
  function update(view,photo,texture,ahead) {
    uplands(view,ahead);
    // The photo follows the focus before any beach is selected. Its
    // footprint is independent of the last local mesh's origin.
    coastPhoto.value=texture;
    if (photo) photoFrame.value.set(photo.x/1000-origin.x,photo.z/1000-origin.y,
      1-T.MathUtils.smoothstep(view.r,2200,3100));
    stackWash.value=0;
    seaLevel.value=day().sea[S.hour] ?? 0;
    middle.set(view.x/1000-origin.x,view.z/1000-origin.y);
    morph.value=1-T.MathUtils.smoothstep(view.r,6000,14000);
    if (!survey.beaches || !morph.value && !ahead && landmarks) return;
    if (!landmarks) {
      // Markers may already be visible while the survey is streaming.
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
      // Keep rim foam across the 1.25–1.45 km beach transition. Fade
      // before the midpoint between the two Arrifana stacks.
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
        p.contact=new T.DataTexture(new Uint8Array(size*size),size,size,rockFormat);
        p.contact.magFilter=p.contact.minFilter=T.LinearFilter;
        rockContact(p.contact,landmarks.mesh.geometry,0,0,p.x,p.z,size);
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
      // Keep isolated mapped stacks when blending the edges of a survey
      // into a regional pixel that can be offshore.
      const rocks=[];
      const profile=survey.rocks[m.spot.id].find(r=>r.grid)?.grid;
      const {lion}=m;
      const radius=lion && Math.max(...lion.rock.outline.map(([x,y])=>Math.hypot(x-lion.east,y-lion.north)));
      for (const rock of survey.rocks[m.spot.id]) {
        if (!rock.mapped || rock.top<=0) continue;
        const [x,y]=rock.xy,r=Math.max(...rock.outline.map(([u,v])=>Math.hypot(u-x,v-y)));
        const extent=Math.max(Math.abs(x),Math.abs(y))+r;
        // Narrow rocks can fall between 20 m posts. Only prefer a
        // resolved summit with at least two cells of surrounding survey.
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
          // Suppress the smoothed summit beneath either detailed mesh.
          const shoal=profile && dx>=profile.x && dx<=profile.x+(profile.n-1)*profile.dx &&
            -dz>=profile.y && -dz<=profile.y+(profile.dm.length/profile.n-1)*profile.dy;
          bytes[k+3]=shoal || (lion && Math.hypot(dx-lion.east,dz+lion.north)<radius) ? 255:0;
        }
      }
    }
    tile.needsUpdate=true;
  }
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
      // Replace the underlying summit only when the detailed rock is visible.
      h=mix(h,min(h,-2.4),b.a*(1.-detail));
      return vec3(h-seaLevel,w*morph,b.a);
    }
  `;
  const detail = {value:0}, opacityScale={value:1}, seaLevel={value:0};
  const terrain = new T.Mesh(map,new T.ShaderMaterial({
    uniforms:{ ...motion,sidePass,train,trainStart,trainAxis,trainArc,stackFrame,stackWind,stackWave,stackBed,stackSpan,stackWash,stackSun,schistBounds:{value:new T.Vector4()},zavialFrames:{value:[new T.Vector4(),new T.Vector4()]},sceneTint, imagery,inland,inlandFrame,prior,priorFrame,coastPhoto,photoFrame, heights:{value:heights}, centre:{value:centre}, detail,
      opacityScale,seaLevel,grain:{value:grain},middle:{value:middle},tileMid:{value:tileMid},morph,tile:{value:tile},
      origin:{value:origin},halfSpan:{value:new T.Vector2(width*.5,height*.5)} },
    vertexShader:patch+`uniform sampler2D heights; uniform vec2 centre;
      uniform vec4 trainAxis,trainStart,train;
      uniform vec2 trainArc[17];
      uniform vec4 shelf[17],crossing;
      uniform float k,groupSpeed,interval,between;
      ${bankShader}
      ${setShader}
      varying vec4 waveCoord;
      varying vec2 section;
      uniform float detail;
      varying vec3 world;
      varying vec2 st;
      void main(){
        vec3 p=position;
        // Move vertices toward the focus while preserving geographic UVs.
        vec2 a=p.xz/halfSpan;
        p.xz=mix(p.xz,middle+a*(2.8+max(vec2(0.),halfSpan-sign(a)*middle-2.8)*a*a),morph);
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
            // The same accumulated phase and group delay as unfolded().
            vec3 p=mix(shelf[i].xyw,shelf[i+1].xyw,s-float(i));
            vec3 legs=(p-shelf[0].xyw)*vec3(1./k,groupSpeed,36./shelf[0].w);
            legs+=36.+tilt*(1.-smoothstep(vec3(0.),vec3(length(vec2(48.,3.*tilt))),legs));
            path=legs;
            amplitude=sqrt(crossing.z)*smoothstep(0.,1.5,s);
          }
          // crossing.x already includes the bank tangent. Keep its offshore
          // correction but do not add the takeoff slope a second time.
          float side=crossing.x*x+crossing.w*(path.z-tilt)*shelf[0].w/36.+crossing.y*trainStart.w;
          float phase=dot(train.xy,vec2(x,path.x))+train.z*trainStart.w;
          float time=trainStart.w+dot(train.xy,vec2(x,path.y))/(k*groupSpeed);
          float lull=between*(1.+.14*cos(.39*phase+x*.021));
          float group=groupHeight(time,train.z,interval,lull,.94+.06*cos(.72*phase+x*.037))*crestRise(x,phase,0.);
          waveCoord=vec4(phase,side,amplitude,group);
        }
        vec3 bath=sampleBed(p.xz,detail);
        p.y=mix(texture2D(heights,st).r*1.02,max(0.,bath.x*.001),bath.y)*mix(3.,1.,max(morph,detail));
        // Keep uplands at their measured height. Only recess the flat sea
        // beneath animated troughs when looking out from the beach.
        float aerial=detail*smoothstep(120.,450.,cameraPosition.y);
        p.y-=(1.-aerial)*detail*.008*(1.-smoothstep(.0,.012,p.y));
        world=(modelMatrix*vec4(p,1.)).xyz;
        // Tuck the fading regional edge under the outer half-cell of
        // the 20 m local survey. Keep world at the source height for shading.
        vec2 inset=abs(p.xz-centre);
        float skirt=detail*(1.-smoothstep(40.,160.,cameraPosition.y))*(1.-smoothstep(.79,.80,max(inset.x,inset.y)));
        p.y-=skirt*max(0.,p.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        // Bias the high-altitude overlay toward the camera in depth only,
        // so an outer wave or hillside cannot cut through the feather.
        gl_Position.z+=projectionMatrix[3][2]*aerial*.20;
      }`,
    fragmentShader:patch+atmosphere+`uniform sampler2D imagery, heights, grain, coastPhoto, inland;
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
        // The west border is only 434 m off Cabo de São Vicente. Fade
        // the open sea into the background without fading the headland.
        float west=st.x+.045*smoothstep(0.,8.,world.y);
        float remaining=min(1.-st.x,min(st.y,1.-st.y));
        float edge=min(west,remaining);
        // Open water takes a long fade, so that the end of the picture never shows as a line. Land keeps the short one.
        c=mix(water,c,smoothstep(0.,mix(.2,.042,smoothstep(0.,8.,world.y)),edge));
        float relief=0.;
        if (morph>0.) {
          vec2 xy=(st-.5)*vec2(2.,-2.)*halfSpan;
          vec3 b=sampleBed(xy,detail);
          // Keep the surveyed shallows as opaque as the adjoining headland.
          edge=min(west+.045*b.y*smoothstep(-10.,-3.,b.x),remaining);
          // Let the normal water blend resume in the submerged fringe.
          // Otherwise the rectangular crop is visible from high overhead.
          relief=b.z*smoothstep(-3.,0.,b.x);
          // The 2048 px regional mosaic resolves about 36 m. Use the
          // same metre-scale grain across the edges of the local surveys.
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
              // As in unfolded(), pin the breaking pattern to the
              // moving crest. Let spent whitewater fill in toward shore.
              float slope=sin(waveCoord.x);
              float bank=bankAt(section.x), inside=bank-29.-section.y;
              float run=max(0.,inside+slope/max(.38*k,train.y));
              float crossed=trainStart.w+2.-inside*train.y/train.z;
              float lip=peeling(section.x,bank,crossed,waveCoord.x-slope,run);
              // All white 16 m after the peel reaches it, as settled in unfolded().
              foam*=mix(lip,1.,smoothstep(0.,16.,min(run,(seam-.375)/peelGain)));
              sea=mix(sea,vec3(.76,.88,.88),weight*foam*.56);
            }
            vec3 rock=mix(vec3(.52,.42,.31),c,.46);
            vec3 sand=vec3(.89,.79,.61)*(.85+smoothstep(0.,2.,y)*.19);
            vec3 land=mix(sand,mix(c,rock,smoothstep(.08,.28,grade)),max(smoothstep(.10,.28,grade),smoothstep(2.2,8.,y)));
            land*=1.+.24*fleck+.39*clamp(east*.05,-.9,.9);
            c=mix(c,mix(sea,land,smoothstep(-.08,.08,y)),b.y);
          }
          // In the overview only shade water within the rock texture.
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
            // Test toward the incoming offshore swell. Occluded facets
            // receive only a little wash, even at the same elevation.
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
          // DGT tile is north up in the marker's frame. Limit to dry
          // uplands so the photographed waterline never replaces today's tide.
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
          // Keep the local cliff palette and sun direction on slopes where
          // the overhead photo is stretched across a steep face.
          if (b.y>0. && world.y>2. && close>0.) {
            vec4 d=abs(xy.xyxy-schistBounds);
            float extent=min(max(d.x,d.y),max(d.z,d.w));
            float schist=1.-smoothstep(.54,.78,extent);
            float weight=b.y*close;
            vec3 n=normalize(wall);
            weight*=smoothstep(2.,9.,world.y)*(1.-smoothstep(.78,.96,n.y));
            vec3 light=daylight(vec3(.49,.53,.59)+.24*n.y,vec3(.76,.65,.52),max(0.,dot(n,stackSun)),n.y,.12,dot(n,stackSun));
            vec3 stone=mix(vec3(.83,.62,.396),vec3(.355,.319,.286),schist);
            // Match the darker western rock in both local Zavial views.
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
          // Behind a beach the far coast fills more of the long lens than the
          // mosaic resolves, and the photo stretches into streaks down every
          // slope. Take only its broad colour. Slope and light come from the
          // measured heights, scrub, bare ground and folds from noise.
          if(detail>0. && landMask>0.) {
            vec2 e=vec2(.0016,0.);
            vec2 rise=1020.*vec2(texture2D(heights,st+e.xy).r-texture2D(heights,st-e.xy).r,
                                 texture2D(heights,st-e.yx).r-texture2D(heights,st+e.yx).r)/(4000.*e.x*halfSpan);
            if(b.y>0.) rise=mix(rise,-wall.xz/20.,b.y);
            vec2 hill=xy+.012*(texture2D(grain,xy*.31).rg-.5);
            float fold=.6*texture2D(grain,hill*.085+.3).r+.4*texture2D(grain,hill*.19).b-.5;
            vec3 clump=texture2D(grain,hill*.36).rgb-.5, bush=texture2D(grain,hill*1.15).rgb-.5;
            // Dense scrub in the folds and on gentle ground, thin on spurs.
            float steep=length(rise);
            float thick=smoothstep(-.16,.12,.62*clump.r+.45*bush.g-.75*fold+.35*(texture2D(grain,hill*.09).g-.5)+.15-.30*smoothstep(.35,.8,steep));
            vec3 broad=max(vec3(.10),mix(c,vec3(dot(c,vec3(.33))),.25));
            float tone=clamp(dot(broad,vec3(.3,.59,.11)),.20,.42);
            // Scrub and bare ground in the colour of the aerial photos of the 26 beaches (their darkest third, an
            // almost neutral grey of C* 1 at hue 73, and their brightest third, C* 11 at hue 73), at the light of
            // the invented ones: their olive (C* 14 to 16, hue 102 to 117) turned Cabo de Sao Vicente green from
            // Beliche, hue 148 under the haze where photos show 260 to 300.
            vec3 ground=mix(vec3(.452,.405,.357),vec3(.37,.355,.345),smoothstep(.30,.75,steep))*(.72+.75*tone);
            vec3 scrubby=mix(vec3(.173,.170,.166),vec3(.242,.237,.232),smoothstep(-.10,.22,bush.b));
            vec3 land=mix(ground,scrubby,thick)*(1.+.55*bush.r+.34*clump.g);
            // Bushes catch the light on one side and shade the other.
            vec2 sun=stackSun.xz/max(.05,length(stackSun.xz));
            float relief=texture2D(grain,(hill+.0045*sun)*1.15).g-texture2D(grain,(hill-.0045*sun)*1.15).g;
            float folds=texture2D(grain,(hill+.013*sun)*.19).b-texture2D(grain,(hill-.013*sun)*.19).b;
            vec3 hillN=normalize(vec3(-rise.x,1.,-rise.y));
            float lit=max(0.,dot(hillN,stackSun)-(.62*relief+.28*folds)*length(stackSun));
            land*=daylight((vec3(.60,.65,.72)+.22*hillN.y)*sceneTint[6],vec3(1.05,.93,.76),lit,hillN.y,.12,dot(hillN,stackSun));
            c=mix(c,land,.90*detail*landMask);
          }
        }
        // Fade along the north-up survey bounds, independent of beach rotation.
        vec2 extent=abs((st-.5)*vec2(2.,-2.)*halfSpan-centre);
        // Keep mapped villages and roads clear until the local aerial
        // fades at 710–785 m. Waves still need a broader transition.
        float edgeKm=max(extent.x,extent.y);
        float dry=smoothstep(2.,9.,world.y);
        float localMask=1.-mix(smoothstep(.52,.77,edgeKm),smoothstep(.71,.785,edgeKm),dry);
        localMask=max(localMask,relief*(1.-smoothstep(.74,.80,edgeKm)));
        float opacity=(1.-detail*localMask)*smoothstep(0.,.045,edge);
        if(opacity<.001) discard;
        gl_FragColor=vec4(air(c,world,regionalAir()),opacity*opacityScale);
      }`
  }));
  terrain.position.set(origin.x,0,origin.y);
  region.add(terrain);
  // Blend the satellite surface into the detailed mesh during descent.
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
  // The coastal grid cannot resolve isolated spires outside the beach
  // survey. Reuse the local outline and profile in regional metres.
  let landmarks;
  function regionalStacks(){
    const vertices=[],indices=[],frames=[],schist=[],seen=new Set(),summits=[];
    for(const m of markers) for(const rock of survey.rocks[m.spot.id]){
      const {lion}=m;
      const isLion=lion?.rock===rock;
      if(!isLion && !rock.grid && (!rock.way || seen.has(rock.way)))continue;
      // Anchor the grain to the same beach coordinates at both scales.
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
      const [east,north]=rock.xy, outline=rock.outline.slice();
      if(outline[0].every((v,i)=>v===outline.at(-1)[i])) outline.pop();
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
          // Rotate the projection weights with the grain, keeping sunlight in world space.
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
          vec3 rock=mix(vec3(.607,.519,.431),vec3(.355,.319,.286),schist);
          ${rockWear}
          float direct=max(0.,(gl_FrontFacing ? incidence : -incidence)/max(.001,length(base)));
          vec3 c=rock*(vec3(.49,.53,.59)+.24*up+vec3(.76,.65,.52)*direct);
          gl_FragColor=vec4(air(c,world,1.),opacityScale);
        }`
    }));
    mesh.scale.setScalar(.001);
    mesh.renderOrder=3;
    region.add(mesh);
    return {mesh,summits,height:coastHeight(geo,20)};
  }
  // Store the camera in regional metres. Transform its focus and every pin
  // together when the local origin moves to a beach.
  region.scale.setScalar(1000);
  const focus = new T.Vector3();
  function position(v,x,z) {
    return v.set(x,0,z).applyQuaternion(region.quaternion).add(region.position);
  }
  // Sample the same warped triangles as the regional terrain pass.
  const {lerp,clamp,smoothstep}=T.MathUtils;
  function bilinear(image,x,z,channel=0) {
    const {width:w,height:h,data:p}=image;
    x=clamp(x,0,w-1);z=clamp(z,0,h-1);
    const i=Math.min(w-2,Math.floor(x)), j=Math.min(h-2,Math.floor(z));
    const row=k=>lerp(p[k],p[k+4],x-i);
    const k=4*(i+j*w)+channel;
    return lerp(row(k),row(k+4*w),z-j);
  }
  function ordinate(x,z) {
    const u=x/1000-origin.x,v=z/1000-origin.y;
    let h=elevations ? 4*bilinear(elevations,(.5+u/width)*elevations.width-.5,(.5+v/height)*elevations.height-.5) : 0;
    const extent=Math.max(Math.abs(u-middle.x),Math.abs(v-middle.y));
    if (morph.value&&extent<2&&survey.beaches) {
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
    detail,update,region,opacityScale,altitude,fetchLand,
    blendUplands(ms,instant) {
      if (!inland.value || inlandFrame.value.z===1) return false;
      inlandFrame.value.z=instant ? 1 : T.MathUtils.smoothstep(ms-loadedAt,0,220);
      return inlandFrame.value.z<1;
    },
    landmarkAt(x,z) {
      return landmarks ? landmarks.height(x,z)-seaLevel.value : -Infinity;
    },
    landmarkFocus(x,z) {
      // Aim halfway up the spire without snapping to individual ledges.
      let target=0;
      if (landmarks) for(const p of landmarks.summits) {
        const weight=1-smoothstep(Math.hypot(x-p.x,z-p.z),0,2*p.height);
        target=Math.max(target,.5*(p.height-seaLevel.value)*weight);
      }
      return target;
    },
    seek,
    minRange(view) {
      // Allow close inspection only where there is surveyed geometry. Inland there is
      // nothing but the satellite picture, which dissolves into blotches from close up.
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
    // The plane of the sea in kilometres to pixels, for the crests over the map (swell.js).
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
      // Where every beach is on the screen. What stands there and where the names go: drawMarks in app.js.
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

// Seen from the water the aerial photo lies almost edge on. With less than this
// the filter smears it into streaks.
const landFilter=typeof matchMedia==='function' && matchMedia('(pointer:coarse)').matches ? 6 : 16;
// Metres from the marker out to sea of each row of the sea's grid: `shore` rows toward the beach and across
// the land behind it, `surf` even ones through the break, `sea` ever wider ones to the horizon.
// A breaking wave is about four metres from its crest to its foot. With rows further apart than a
// quarter of that it loses its face, and with ten metres, as on slow phones on 30 December 2026, it
// is gone and people ride on flat water. So a cheaper grid saves columns and outer rows, never these.
function seaRows(shore,surf,sea) {
  const {near,wide}=surfRows, pitch=wide/surf;
  // The growth with which n rows span this far and start as wide as those in the break.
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
  return Object.assign(rows,{pitch,growth:out});
}
// Columns, rows as above, and how many metres to each side the columns stand close.
const seaGrids={fine:[[760,[52,192,108],74],[420,[44,96,84],74]],phone:[[360,[52,96,108],66],[232,[44,72,66],66]],slow:[170,[40,60,46],66]};
function oceanScene(T, canvas, opened, createRenderer) {
  const renderer=createRenderer(T,canvas);
  const scene = new T.Scene(), waterGroup = new T.Group(), camera = new T.PerspectiveCamera(38, 1, .2, 500000);
  const texels = new Uint8Array(256*256*4);
  // Keep the same cloud and foam field as the satellite replay in research/lab/foam.py.
  let seed=14;
  for (let i=0; i<texels.length; i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    texels[i]=seed>>>24;
  }
  const grain = new T.DataTexture(texels,256,256);
  grain.generateMipmaps = true;
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.magFilter = T.LinearFilter;
  grain.anisotropy = 4;
  grain.needsUpdate = true;
  const load=pictures(T);
  const rockMap=()=>{
    const map=new T.DataTexture(new Uint8Array(512*512),512,512,T.RedFormat);
    map.minFilter=map.magFilter=T.LinearFilter;
    return map;
  };
  const rocks=rockMap();
  // Store the useful depth range in decimetres in one filtered channel.
  const bottom = new T.DataTexture(new Uint8Array(survey.n*survey.n*2),survey.n,survey.n,T.RGFormat);
  bottom.magFilter = bottom.minFilter = T.LinearFilter;
  function profileTexture(rows=profileSize) {
    const map=new T.DataTexture(new Uint8Array(profileSize*rows*4),profileSize,rows,T.RGBAFormat);
    map.minFilter=map.magFilter=T.LinearFilter;
    return map;
  }
  const volume=!matchMedia('(pointer:coarse)').matches;
  const {tiles,baked,hurry}=bakeSeaTiles(T,volume);
  const profileHeight=profileTexture(profileRows), profileRoller=profileTexture(profileRows);
  const localTint=hourLight(T,40,true,1);
  const mapTint=hourLight(T,40,true,1);
  const edgeProfile=profileTexture(1);
  const uniforms = {...waveUniforms(T),slopeTile:{value:tiles.slopes},foamTile:{value:tiles.foam},heapTile:{value:tiles.heap},rockTile:{value:tiles.rock},rockSlope:{value:tiles.rockSlope},edgeProfile:{value:edgeProfile},sceneTint:{value:hourLight(T,40,true,1)},wakes:{value:[new T.Vector4(),new T.Vector4()]},profileHeight:{value:profileHeight},profileRoller:{value:profileRoller},sunDir:{value:new T.Vector3(0,1,0)},directSun:{value:0},incidence:{value:new T.Vector3()},rockBed:{value:rocks},bathymetry:{value:bottom},bedFrame:{value:new T.Vector4()},
                    straighten:{value:220},bankSlope:{value:0},bay:{value:new Float32Array(baySize)},pixelHeight:{value:0},reef:{value:new T.Vector3()},grain:{value:grain},clock:{value:0},wind:{value:0},
                    excursion:{value:0},alongshore:{value:0}};
  uniforms.lateral={value:0};
  // A narrow picture looks along the breaking wave, where every straight end of
  // its white water shows. 1 frays them. The wide picture looks across and keeps them.
  uniforms.fray={value:volume ? 0 : 1};
  uniforms.cloudSteps={value:5};
  uniforms.cloudBias={value:0};
  uniforms.windVelocity={value:new T.Vector2()};
  // Keep the cheap layer for reflections and touch devices.
  // No new program compilation as the existing frame budget changes.
  uniforms.skySun={value:0};
  // Use one moving cloud field for the local beach. Retain the forecast
  // lighting for diffuse skies and the sky shader's own solar disc.
  // Evaluate the sky shader's central ray once, on the CPU. Grain is a
  // repeating 256 x 256 texture. Sample bilinearly at texel centres.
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
      // Keep the lighting stable when the adaptive sky drops to three steps.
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
  // Render against the far depth after opaque land and waves to skip hidden pixels.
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
        // Continue the sea plane beyond the survey with the same
        // atmospheric distance. Blend to sky only past the map.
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
  sky.renderOrder = 1;
  // The shader writes display RGB directly. A CSS hex value here would
  // be converted to linear and leave a dark rectangle around the map.
  scene.background = new T.Color();
  scene.add(waterGroup);
  sky.frustumCulled=false;
  scene.add(sky);

  // Concentrate vertices in the break and use wider spacing offshore.
  // At 34 km less than 1% of the near-surface sea colour survives
  // the haze in air(). Hide the edge before the sky plane.
  const horizon=34000;
  function seaMesh(columns,shares,middle) {
  const lines=seaRows(...shares), rows=lines.length-1;
  const grid = new T.PlaneGeometry(2,2,columns,rows);
  const pos = grid.attributes.position;
  for (let i=0; i<pos.count; i++) {
    const u = pos.getX(i), j=Math.round((pos.getY(i)+1)/2*rows), d=lines[j];
    // Extend the outer water rows until the local and regional views
    // converge in the atmospheric haze, even on a grazing sightline.
    const skirt=horizon*Math.max(0,1-Math.min(j,rows-j)/8)**3;
    const reach=horizon*Math.max(0,1-(1-Math.abs(u))/.08)**3;
    pos.setXYZ(i,u*(middle+(580+Math.abs(d)*4)*u*u+320*T.MathUtils.smoothstep(Math.abs(u),.86,1)+reach),0,
               -d+(j<rows/2 ? skirt : -skirt));
  }
  const spacing=new Float32Array(pos.count*2), even=new Float32Array(pos.count*2);
  for (let i=0;i<pos.count;i++) {
    const col=i%(columns+1), row=Math.floor(i/(columns+1));
    const left=col ? i-1 : i, right=col<columns ? i+1 : i;
    const above=row ? i-columns-1 : i, below=row<rows ? i+columns+1 : i;
    spacing[i*2]=Math.max(pos.getX(i)-pos.getX(left),pos.getX(right)-pos.getX(i))+
      Math.max(Math.abs(pos.getX(above)-pos.getX(i)),Math.abs(pos.getX(below)-pos.getX(i)));
    spacing[i*2+1]=Math.max(pos.getZ(i)-pos.getZ(above),pos.getZ(below)-pos.getZ(i));
    even.set([lines.pitch,lines.growth],i*2);
  }
  grid.setAttribute('spacing',new T.BufferAttribute(spacing,2));
  grid.setAttribute('evenRows',new T.BufferAttribute(even,2));
  meshInCells(T,grid,14,9);
  grid.nearFirst=true;
  // The bay bends the rows, waves move the water to and fro, up and down. For the mirror see onCrest().
  grid.shifted=box=>{
    const {bay,halfWidth,excursion,face,incidence}=uniforms, {min,max}=box, high=1.6*face.value+2, wide=excursion.value+8;
    if (incidence.value.x>0) [min.x,max.x]=[-max.x,-min.x];
    let near=Infinity, far=-Infinity;
    for (let i=0;i<=4;i++) { const bend=bendAt(bay.value,halfWidth.value,min.x+(max.x-min.x)*i/4); near=Math.min(near,bend); far=Math.max(far,bend); }
    min.set(min.x-1,-high,min.z-far-wide);
    max.set(max.x+1,high,max.z-near+wide);
  };
  return grid;
  }
  // A fine grid for close up and a coarser one from where its rows would be hardly a pixel tall.
  // Triangles that small cost several times their pixels and show nothing more.
  const grids=(volume ? seaGrids.fine : seaGrids.phone).map(size=>seaMesh(...size));
  const sea = new T.Mesh(grids[1],new T.ShaderMaterial({
    defines:{BOARD_CONTACT:1},
    uniforms, extensions:{derivatives:true},vertexShader:surface, fragmentShader:water, side:T.DoubleSide
  }));
  sea.frustumCulled = false;
  const seaGrid={dense:true,
    // Back and forth at different distances, or it could change with every wave of the hand.
    suit(r) { deepSea.geometry=sea.geometry=grids[seaGrid.dense && r<(sea.geometry===grids[0] ? 46 : 38) ? 0 : 1]; },
    lighten() {
      seaGrid.dense=false;
      for (const g of grids) g.dispose();
      grids[0]=null;
      grids[1]=deepSea.geometry=sea.geometry=seaMesh(...seaGrids.slow);
    }};
  // Blend thin water over the existing wet sand. Keep depth writes and
  // draw before the expensive sky, after opaque land and riders.
  sea.material.blending=T.CustomBlending;
  sea.material.blendSrc=T.SrcAlphaFactor;
  sea.material.blendDst=T.OneMinusSrcAlphaFactor;
  sea.renderOrder=.5;
  // Where the bed lies too deep to be seen the water hides it anyway. Those cells are drawn first,
  // or the ground below, the dearest thing in the picture for each pixel, is shaded in vain.
  const deepSea=new T.Mesh(sea.geometry,sea.material);
  deepSea.frustumCulled=false;
  deepSea.renderOrder=-1;
  deepSea.deep=true;
  sea.deep=false;
  const plumbed=[], sounding=new T.Box3();
  function plumb() {
    const {bedFrame:{value:{x:c,y:s,z:out,w:scale}},lateral,tide,face,excursion,incidence,halfWidth,bay}=uniforms, {cells,shifted}=sea.geometry;
    const now=[sea.geometry.id,bottom.version,c,s,out,scale,lateral.value,tide.value,face.value,excursion.value,Math.sign(incidence.value.x),halfWidth.value];
    if (now.every((v,i)=>v===plumbed[i]) && bay.value.every((v,i)=>v===plumbed[now.length+i])) return;
    plumbed.length=0;
    plumbed.push(...now,...bay.value);
    // The water shader is opaque over .34 m, and the surface never sinks by more than .7 of the depth
    // (surface, above): 1.5 m are enough. That limit ends at the rim of the survey, where
    // the wave itself is the measure.
    const n=survey.n, {data}=bottom.image, half=.49/scale*1.5, post=level=>Math.floor(10*level)+180;
    const highest=post(tide.value-1.5), outer=post(tide.value-Math.max(1.5,face.value+1.05)), at=(i,j)=>data[2*(Math.min(n-1,Math.max(0,i))+n*Math.min(n-1,Math.max(0,j)))];
    for (const cell of cells) {
      sounding.copy(cell.box);
      shifted(sounding);
      const x0=Math.max(-half,sounding.min.x+lateral.value), x1=Math.min(half,sounding.max.x+lateral.value), z0=Math.max(-half,sounding.min.z+out), z1=Math.min(half,sounding.max.z+out);
      const across=Math.max(5,(x1-x0)/32), along=Math.max(5,(z1-z0)/32);
      cell.deep=true;
      for (let z=z0;cell.deep && z<z1+along;z+=along) for (let x=x0;x<x1+across;x+=across) {
        const X=Math.min(x,x1), Z=Math.min(z,z1), u=(c*X-s*Z)*scale, v=(-s*X-c*Z)*scale;
        const edge=Math.max(Math.abs(u),Math.abs(v));
        if (edge>.49) continue;
        // The four posts round this place: at least as high as the bed between them.
        const i=Math.floor((u+.5)*n-.5), j=Math.floor((v+.5)*n-.5);
        if (Math.max(at(i,j),at(i+1,j),at(i,j+1),at(i+1,j+1))>(edge<.43 ? highest : outer)) { cell.deep=false; break; }
      }
    }
  }
  const maps=waveMaps(T,renderer,uniforms,volume), {frame:field}=maps;
  Object.assign(uniforms,{lipPlaces:{value:null},lipNormals:{value:null},lipWaters:{value:null},lipAbove:{value:null},throws:{value:null}});
  const lipShape=lipSheet(T,maps);
  const lipMain=lipVertex+roughShader+`
    uniform float pixelHeight;
    varying vec4 jetWater, crest;
    varying float jetU, jetHere, sourceFoam, impactFoam, frontAge, section;
    varying vec2 jetAbove;
    varying vec3 world, jetNormal, spilled;
    void main(){
      vec4 water;
      float whole;
      findRough();
      world=lipPoint(jetNormal,water,whole);
      // Over the stream it left in, not over the sheet it was drawn out to.
      jetU=position.y/${(maps.rows-1).toFixed(1)};
      float thick=texelFetch(lipPlaces,ivec2(position.xy),0).w;
      // The tip stays at least 1.5 pixels thick, or further off it thins to a dark line that comes and goes.
      vec4 eye=viewMatrix*vec4(world,1.);
      float pixel=2.*max(.1,-eye.z)/(max(1.,pixelHeight)*projectionMatrix[1][1]);
      world+=position.z*max(0.,1.5*pixel-thick)*smoothstep(.8,1.,jetU)*smoothstep(0.,.02,thick)*jetNormal;
      // Metres along the crest and from the tip (gpu/lip.js), the same both ways: froth keeps its size.
      jetWater=vec4(water.x,water.y,thick,whole);
      // Air is drawn in where the sheet tears: its leading tenth, where it frays (lip.js), and water under a few
      // millimetres. Sheets centimetres thick stay clear in flight (critics, 31 Dec 2026).
      crest=vec4(0.,.08+.50*smoothstep(.90,1.,jetU)+.55*(1.-smoothstep(.35,.98,whole))+.22*(1.-smoothstep(.003,.008,thick))*smoothstep(.2,.8,jetU),0.,1.);
      sourceFoam=0.; frontAge=0.; section=0.; spilled=vec3(0.);
      jetHere=water.z;
      // Its height over the face it lands on, in heights of its wave, for the fade into it, its age as froth (gpu/lip.js),
      // and whether it has landed. Once its tip has struck the water, the sheet just above it is struck as well, the lower
      // the sooner: the landing's splash aerates it, white within .3 to .4 s of the impact, as the landing's white (one
      // aeration). Clear until its own node landed, the curtain over the landed white stood as a clear pane inside the
      // tongue (Tonel, trial e2: L* 73 inside 89; 007aan4: .04 to .25 H over the face, the white not yet climbed to it).
      // All three over the columns two either side along the crest: column by column the nodes land hundredths of a
      // second apart, or the one beside not yet, and the landed white climbed the curtain in teeth a column wide, cut
      // straight along the mesh (close Zavial, -0.5 s: the critic's saw-tooth, in the false colour of 007aao8). The
      // splash of a landing whitens the curtain beside it as well: as if landed .25 H lower, .6 more and a third of a
      // second older for every metre away. So the white only spreads: as a mean, the white of a landing beside sections
      // still in flight stood back, and the curtain's edge against it turned sharp (RP4, 007aao9).
      float own=texelFetch(lipAbove,ivec2(position.xy),0).x, aboveNear=9., ageNear=-9., landNear=0.;
      for(int k=-2;k<=2;k++){
        ivec2 c=ivec2(clamp(int(position.x)+k,0,${maps.columns-1}),int(position.y));
        vec2 a=texelFetch(lipAbove,c,0).xy;
        vec2 w=texelFetch(lipWaters,c,0).xw;
        float d=abs(w.x-water.x);
        a.y=max(a.y,texelFetch(lipAbove,ivec2(c.x,${maps.rows-1}),0).y-.6*max(a.x,0.));
        // What sinks beside it is no deeper than landed here: the sheet still in flight does not sink with it.
        aboveNear=min(aboveNear,clamp(a.x,min(own,0.),1.5)+.25*d);
        ageNear=max(ageNear,a.y-d/3.);
        landNear=max(landNear,.8*smoothstep(1.5,2.,w.y)-.6*d);
      }
      jetAbove=vec2(aboveNear,ageNear); impactFoam=landNear;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`;
  const lipMesh=new T.Mesh(lipShape,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,extensions:{derivatives:true},
    transparent:true,depthWrite:false,forceSinglePass:true,defines:{JET:1},fragmentShader:water,vertexShader:lipMain}));
  lipMesh.frustumCulled=false;
  // Clear water hides nothing behind it: drawn without depth after the far coast (renderOrder 2 and 3), so
  // what lies behind keeps 1 - sheetOpacity of its light and is never cut out in the sheet's shape. Drops and
  // spray, which write no depth either, come after it (4): drawn before, the sheet would cover those in front.
  lipMesh.renderOrder=3.5;
  waterGroup.add(lipMesh);
  // The body of the sheet, where it is thick and whole, is water seen from its near side: its depth is laid down first,
  // without colour, so the clear sheet after it draws only its nearest layer there, lit through by its own thickness.
  // Blended layer over layer in the order the columns are drawn, a curl seen end on stood in stripes a column apart at
  // the tube's ends (Beliche, trial e2: stripe 4.4 to 5.7, gone with the sun through taken out, 007aan2; no change with
  // its light smoothed over three columns, 007aan3). Its thin, torn, landing and edge-on parts stay blended, every layer.
  // Pushed back by a step of depth, so that the nearest layer itself, drawn again, is never cut.
  const lipBody=new T.Mesh(lipShape,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,colorWrite:false,depthWrite:true,forceSinglePass:true,vertexShader:lipMain,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2,
    fragmentShader:`
    varying vec4 jetWater;
    varying float jetU, jetHere, impactFoam;
    varying vec2 jetAbove;
    varying vec3 world, jetNormal;
    void main(){
      float facing=abs(dot(normalize(jetNormal+vec3(0.,1.e-6,0.)),normalize(cameraPosition-world+vec3(0.,1.e-6,0.))));
      if(jetWater.w<.97 || jetU<.15 || jetU>.8 || jetHere<.8 || jetAbove.x<.35 || impactFoam>.05 || jetWater.z<.04 || facing<.2) discard;
      gl_FragColor=vec4(0.);
    }`}));
  lipBody.frustumCulled=false;
  lipBody.renderOrder=3.45;
  waterGroup.add(lipBody);
  const film=finish(T,renderer,volume);
  const puffs=whitewater(T,uniforms,{columns:volume ? 620 : 320,rows:volume ? 40 : 24,clumps:volume ? 6000 : 3200});
  waterGroup.add(sea,deepSea,puffs);
  // White water and spray as a simulation on the graphics card.
  uniforms.foamField={value:null};
  Object.assign(uniforms,{seaSlope:{value:null},seaHeight:{value:null},seaCells:{value:volume ? 256 : 128}});
  const windSea=renderer.windSea(T,renderer,{uniforms,fine:volume});
  uniforms.foamFrame={value:new T.Vector4(0,0,-1,-1)};
  // Reflect only the cliffs and riders. The water already shades the sky.
  const reflected = new T.Group();
  waterGroup.add(reflected);
  let lineup={bases:[],limit:0};
  const riders=new T.Group();
  reflected.add(riders);
  const {paddle,stand,simplified,shoulderOf,crestAt,ridesOf,aboard,probe,felt,through,throwAt,parts:riderParts} = makeRider(T,riders,uniforms,camera,volume);
  const mirror = new T.PerspectiveCamera(), vp = new T.Matrix4();
  // Bushes are too small to be made out in the water's mirror.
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
  // The land mirrors itself in the wash. It must not read the picture while
  // it is being drawn into it.
  uniforms.shoreMirror={value:null};
  uniforms.shoreMatrix={value:new T.Matrix4()};
  uniforms.shoreWeight={value:0};
  uniforms.riderWeight={value:0};
  // The surfers close by from the camera itself, for what the water lets through of them.
  const sunkView=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType}), sunkSize=new T.Vector2();
  Object.assign(uniforms,{sunkView:{value:sunkView.texture},sunkWeight:{value:0},sinking:{value:0}});
  function lookUnder(share) {
    const eye=camera.position, close=lineup.people?.some(p=>!p.ashore && Math.hypot(p.x-eye.x,riderZ(uniforms,p.x,p.z)-eye.z)<62);
    uniforms.sunkWeight.value=close ? 1 : 0;
    if (!close) return;
    renderer.getDrawingBufferSize(sunkSize).multiplyScalar(volume ? share : .5*share);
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
  function reflectCoast(focus,floor,near) {
    // A low eye still sees the headland mirrored across the bay when
    // the orbit target is hundreds of metres away.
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
    // Include scenery just outside the camera for sloping water facets.
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    uniforms.shoreRange.value.set(camera.near,camera.far);
    mirror.projectionMatrix.elements[0]*=.69;
    mirror.projectionMatrix.elements[5]*=.69;
    mirror.projectionMatrix.elements[9]*=.69;
    mirror.updateMatrixWorld();
    vp.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
    const time=uniforms.clock.value;
    // Static frames reuse both passes.
    // Refresh the static coast only after a visible change in cloud cover.
    const same=vp.equals(uniforms.shoreMatrix.value) && Number.isFinite(mirroredTime)
      && Math.abs(uniforms.directSun.value-mirroredSun)<.05;
    // A phone redraws the mirrored riders, soft shadows and shut in corners every other picture or less.
    if (same && (!close || time===mirroredTime || !volume && time>mirroredTime && time<mirroredTime+.028)) return;
    mirroredTime=time;
    uniforms.shoreMatrix.value.copy(vp);
    // Dynamic resolution rounds each canvas dimension independently.
    // Use the projection aspect so a budget change cannot evict a cached coast.
    const height=(volume ? 1080 : 560)/Math.max(1,camera.aspect);
    targetView.setSize(Math.max(1,Math.round(height*camera.aspect)),Math.max(1,Math.round(height)));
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
    riderView.setSize(targetView.width*2,targetView.height*2);
    renderer.setRenderTarget(riderView);
    renderer.render(riders,mirror);
    renderer.setRenderTarget(null);
  }

  // Static terrain and moving riders need different shadow resolutions.
  // Keep the terrain pass cached through camera motions and animation.
  let groundDirty=true;
  const caster=new T.Mesh(undefined,new T.MeshDepthMaterial({side:T.DoubleSide,colorWrite:false,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2}));
  const roofCaster=new T.Mesh(undefined,caster.material);
  caster.add(roofCaster);
  const casters=new T.Group();
  casters.add(caster);
  function shadowPass(name,half,size,parts=1) {
    const cam=new T.OrthographicCamera(-half,half,half,-half,1,2601);
    const depth=new T.DepthTexture(size,size);
    depth.compareFunction=T.LessEqualCompare;
    depth.magFilter=depth.minFilter=T.LinearFilter;
    const target=new T.WebGLRenderTarget(parts*size,size,{depthTexture:depth,format:T.RedFormat});
    // A comparison sampler needs its attachment even if the first
    // selected hour is dark and no shadow pass will run.
    renderer.setRenderTarget(target);
    renderer.setRenderTarget(null);
    const matrices=Array.from({length:parts},()=>new T.Matrix4());
    uniforms[name+'Depth']={value:depth};
    uniforms[name+'VP']={value:parts>1 ? matrices : matrices[0]};
    // Several maps lie side by side in one picture. The first clears it for all.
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
        // Follow the focus in whole shadow texels to keep shadows
        // steady as the camera pans. Keep the original break as the fixed reference.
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
  // The breaking zone as the sun sees it: the swell, its lip and the bulk of
  // the white water, at about 70 cm. An upright picture looks far along the
  // beach, so it reaches as far as shadows can be made out there.
  const swellHalf=190, swellShadow=shadowPass('swell',swellHalf,volume ? 2048 : 1280);
  uniforms.swellCast={value:0};
  const swellCaster=new T.Mesh(new T.PlaneGeometry(2*swellHalf-8,92,volume ? 520 : 290,volume ? 132 : 84),new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,colorWrite:false,polygonOffset:true,polygonOffsetFactor:1.5,polygonOffsetUnits:3,
    vertexShader:waves+`
      void main(){
        vec4 crest;
        vec3 p=surfaceAt(vec3(position.x,0.,-position.y-34.),crest);
        p.y+=.16*min(face,3.)*crest.z;
        // Sink the rim, or the edge of this patch casts a line of its own.
        p.y-=3.*smoothstep(.90,1.,max(abs(position.x)/${(swellHalf-4).toFixed(1)},abs(position.y)/46.));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}'}));
  swellCaster.frustumCulled=false;
  const lipCaster=new T.Mesh(lipShape,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,colorWrite:false,polygonOffset:true,polygonOffsetFactor:1.5,polygonOffsetUnits:3,
    vertexShader:lipVertex+`
      varying float whole, here;
      void main(){
        vec3 normal;
        vec4 water;
        vec3 p=lipPoint(normal,water,whole);
        here=water.z;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float whole, here;
      void main(){ if(whole<.45 || here<.999) discard; gl_FragColor=vec4(1.); }`}));
  lipCaster.frustumCulled=false;
  swellCaster.add(lipCaster);
  const surf=renderer.simulate(T,renderer,{uniforms,maps,fine:volume,shade:{vp:()=>uniforms.swellVP.value,depth:()=>uniforms.swellDepth.value}});
  uniforms.foamFrame.value.set(field.x,field.z,field.width,field.depth);
  uniforms.throws.value=maps.throws;
  ['lipPlaces','lipNormals','lipWaters','lipAbove'].forEach((name,i)=>uniforms[name].value=surf.sheet[i]);
  waterGroup.add(surf.spray);
  const riderAt=new T.Vector3(), extent=new T.Box3();
  const ashore=beachgoers(T,waterGroup,uniforms), life=streetLife(T,waterGroup,uniforms), ahead=new T.Vector3(), feet=new T.Vector3();
  casters.add(life.still);
  function castGround() {
    if (!uniforms.directSun.value || !groundDirty) return;
      caster.geometry=coast.geometry;
      roofCaster.visible=!!coast.userData.roofs;
      if (roofCaster.visible) roofCaster.geometry=coast.userData.roofs;
      caster.position.copy(coast.position);
      caster.position.y-=uniforms.tide.value;
      // Keep the water in frame while covering roofs beyond the cove.
      const center=new T.Vector3(0,0,-29);
      if(roofCaster.visible){
        if(!roofCaster.geometry.boundingBox) roofCaster.geometry.computeBoundingBox();
        const box=roofCaster.geometry.boundingBox;
        if(!box.isEmpty()){
          box.getCenter(center).add(caster.position);
          center.set(center.x*.5,0,(center.z-29)*.5).clampLength(0,245);
        }
      }
      // Cars, lamps and trees are finer than a texel of the whole beach.
      life.still.visible=false;
      groundShadow(casters,center.x,center.z);
      life.still.visible=true;
      groundShadow(casters,before.x,before.z,before.span,1);
      groundDirty=false;
      renderer.setRenderTarget(null);
  }
  // The ground before the camera, drawn again only when the camera has gone some way.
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
    // Waves and riders take turns.
    const now=uniforms.clock.value, turn=!volume && now>castAt && now<castAt+.05 ? 1+casts++%2 : 0;
    if (turn!==2) uniforms.swellCast.value=0;
    // The first picture with sun again draws both.
    if (!uniforms.directSun.value) { castAt=-1; uniforms.swellCast.value=0; return; }
    castAt=now;
    castGround();
    // Under cloud there is no shadow to see, and none on a flat sea.
    const cast=smoothstep(uniforms.directSun.value,.15,.6)*smoothstep(uniforms.face.value,.35,.9);
    if (turn!==2 && cast>0 && camera.position.lengthSq()<300*300) {
      swellShadow(swellCaster,0,-34);
      uniforms.swellCast.value=cast;
    }
    if (turn===1) return renderer.setRenderTarget(null);
    // A low camera can look past the entire lineup.
    extent.makeEmpty();
    let onScreen=false;
    for (const {x,z:line,ashore} of lineup.people ?? []) {
      if (ashore) continue;                                // on land they have shadows of their own
      const z=riderZ(uniforms,x,line);
      riderAt.set(x,.4,z).project(camera);
      const edge=Math.max(Math.abs(riderAt.x),Math.abs(riderAt.y));
      if(Math.abs(riderAt.z)>1 || edge>(onScreen?1:1.35)) continue;
      // An offscreen board can cast into an empty frame, but should
      // never pull the whole shadow map away from the visible lineup.
      if(!onScreen && edge<=1){
        extent.makeEmpty();
        onScreen=true;
      }
      riderAt.set(x,0,z);
      extent.expandByPoint(riderAt);
    }
    if(!extent.isEmpty()){
      extent.getCenter(riderAt);
      // Keep boards plus orbital motion inside the unfaded 86%. Step
      // outward in 14 m bands so paddling does not resize every texel.
      const radius=riderAt.distanceTo(extent.max)+5;
      const span=Math.max(42,14*Math.ceil(radius/(.86*14)));
      riderShadow(riders,riderAt.x,riderAt.z,span);
    }else riderShadow(riders);
    renderer.setRenderTarget(null);
  }

  const overview = coastView(T,scene,camera,arrive,grain,uniforms.sceneTint,rocks.format,load,renderer.pour);
  const {clamp,lerp,smoothstep} = T.MathUtils;
  const wide = () => Math.max(74000,71000*canvas.clientHeight/Math.max(1,canvas.clientWidth));
  const regionalFov=40;
  const aerial = () => {
    const h=Math.max(1,canvas.clientHeight),w=canvas.clientWidth;
    const pitch=h>w*1.5 ? 1.53 : 1.30;
    const title=onScene('sceneTop',{right:-10,bottom:0}), full=S.mode==='full';
    const controls=onScene('readout',{left:16,right:w-16,top:h}), credit={bottom:0};
    // In full screen the whole coast fills the free part, with room for the names beside it.
    if (full) Object.assign(controls,w<800 ? {left:14,right:w-16} : {left:Math.max(controls.left,214),right:Math.min(controls.right,w-110)});
    const xs=overview.locations.map(m=>m.x),zs=overview.locations.map(m=>m.z);
    const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
    // Project the clear rectangle back onto the ground at unit camera range.
    const f=h/(2*Math.tan(T.MathUtils.degToRad(regionalFov)*.5));
    const ray=y=>(y-h/2)/(f*Math.sin(pitch)+(y-h/2)*Math.cos(pitch));
    // Match the marker collision margins with 2px slack for rounded coordinates.
    const bottom=ray(controls.top-(!full ? 17 : h>w ? Math.min(130,controls.top*.18) : 48));      // the labels of the south coast hang below it
    function fit(left,top) {
      const upper=ray(top), near=(1-bottom*Math.cos(pitch))/f,far=(1-upper*Math.cos(pitch))/f;
      const l=(left-w/2)*(left>w/2?far:near),r=(controls.right-w/2)*near;
      if (l>=r || upper>=bottom) return null;
      const range=Math.max(full ? 30000 : 74000,(east-west)/(r-l),(south-north)/(bottom-upper));
      if(range>camera.far*.9) return null;
      // In portrait, centre the shore between the title and time bar.
      const z=h>w ? (north+south-range*(upper+bottom))/2:0;
      return {x:clamp(0,east-range*r,west-range*l),z:clamp(z,south-range*bottom,north-range*upper),
              r:range,yaw:0,pitch};
    }
    const below=fit(controls.left,full ? h>w ? 88 : Math.min(56,h*.12) : Math.max(credit.bottom,title.bottom)+17);
    const beside=full ? null : fit(title.right+26,credit.bottom+17);
    return [below,beside].filter(Boolean).sort((a,b)=>a.r-b.r || Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0]
      ?? {x:0,z:0,r:wide(),yaw:0,pitch};
  };
  let view = aerial(), target = view.r, maxRange=target*1.18, flight, coast, beach, bearing = 0;
  let regional = true, fitted = true, manual = false;
  let waiting=null;
  // How fast the camera moves, per millisecond. A new way starts at the speed of the old one.
  const still={r:0,x:0,z:0,yaw:0,pitch:0,shift:0};
  let rate=still;
  // Where the camera will rest when everything that moves it is over.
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
      // Keep the destination in frame while descending across several decades.
      const f=Math.abs(to.r-from.r)>1 ? (r-from.r)/(to.r-from.r) : t;
      return {r,x:lerp(from.x,to.x,f),z:lerp(from.z,to.z,f),yaw:from.yaw+turn*t,pitch:lerp(from.pitch,to.pitch,t),shift:lerp(from.shift??.5,to.shift??.5,t)};
    });
  }
  // Another beach is reached over the coast map, in one movement: up until both fit
  // into the picture, across, and down until the camera settles in front of the set.
  // The compass direction turns once, evenly, so the map never spins.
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
  // Another resting place for the camera. On the way there the difference is spread over
  // what is left of the flight, so that it lands right the first time.
  const slides=[];
  function aim(to,length=flight ? Math.max(300,flight.length-flight.time) : 1000) {
    const old=heading();
    if (reduce.matches && !flight) { goal=to; view={...to}; target=to.r; return; }
    const by={r:Math.log(to.r/old.r),x:to.x-old.x,z:to.z-old.z,yaw:Math.atan2(Math.sin(to.yaw-old.yaw),Math.cos(to.yaw-old.yaw)),
              pitch:to.pitch-old.pitch,shift:(to.shift??.5)-(old.shift??.5)};
    goal=to;
    slides.push({by,length,time:0,share:0});
  }
  // What a hand has asked for and the camera has not done yet. It follows within
  // a few hundredths of a second, and runs out softly once the hand lets go.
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
  // The lowest angle at which the eye is still above the waves. Lower than that
  // a hand would pull and nothing would move.
  const lowest=()=>Math.asin(Math.min(.9,(1.7+uniforms.face.value*.65)/Math.max(8,view.r)));
  function rest(pose) {
    letGo();
    view=goal=pose;
    target=pose.r;
    flight=null;
    rate=still;
    slides.length=0;
  }
  // The words on the page, the window or the day are others than when this view was solved.
  const outdated=()=>heading().key!==shotKey();
  // Move the camera and its resting place by the same step.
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
    // A slow frame delays a movement but never skips a part of it.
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
    if (!flight) {
      settle(dt);
      view.r += (target-view.r)*(reduce.matches ? 1 : 1-Math.exp(-haste*dt));
      if (Math.abs(target-view.r)<.02) view.r=target;
      return;
    }
    const way=flight, old=view;
    way.time+=tick;
    const u=Math.min(1,way.time/way.length);
    // Let the speed before a change of plan run out over half a second.
    const run=way.time*Math.max(0,1-way.time/500)**3;
    view=add(add({...way.at(u)},way.extra),way.rate,run);
    if (tick>0) {
      rate={r:Math.log(view.r/old.r)/tick};
      for (const k of ['x','z','yaw','pitch','shift']) rate[k]=(view[k]-(old[k]??.5))/tick;
    }
    // The set runs with the approach, also while the map hides the water.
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
  // Where the camera will stand at a beach, before that beach is built.
  function arrival(h,spot) {
    const section=breakFrame(spot), tide=day().sea[S.hour];
    const offset=(breakContour(section,tide,h[0],new Float32Array(baySize)) ?? {offset:offshoreDistance(section,tide,h[0])}).offset;
    return homePose(overview.locations.find(m=>m.spot===spot),section.lateral??0,offset);
  }
  // The next beach is built in slices while the camera climbs, and sent to the graphics
  // card at the top, where only the map is in the picture.
  let coming=null;
  function* build(spot) {
    const reef=new T.Vector3(), rockBed=rockMap();
    const land=yield* headlands(T,spot,grain,reef,{...uniforms,rockBed:{value:rockBed}},volume);
    yield* village(T,spot,land,uniforms,load,arrive);
    land.add(yield* scrub(T,land,volume));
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
  // One frame's share of the open work: the swapped beach first, then the coming one.
  const chores=[];
  function work(limit) {
    const end=performance.now()+limit;
    while (chores.length) {
      if (chores[0].next().done) chores.shift();
      if (performance.now()>=end) return;
    }
    while (coming && !coming.land) {
      const {done,value}=coming.job.next();
      if (done) { Object.assign(coming,value); link(coming.land); }
      if (performance.now()>=end) return;
    }
  }
  // Programs are linked in the background, and one material of each kind is kept: a new
  // beach would otherwise compile the same land once more, in the middle of a flight.
  const kept=new Map();
  let linking=0;
  function link(land) {
    const fresh=[];
    land.traverse(({geometry,material:m})=>{
      const kinds=m===land.material ? [undefined,{LOCAL_ROADS:1}] : [m.defines];
      for (const defines of kinds) {
        const key=m.fragmentShader+JSON.stringify(defines ?? {});
        if (kept.has(key)) continue;
        kept.set(key,new T.Mesh(geometry,new T.ShaderMaterial({defines:defines ?? {},uniforms:{},vertexShader:m.vertexShader,fragmentShader:m.fragmentShader,side:m.side,extensions:m.extensions})));
        fresh.push(kept.get(key));
      }
    });
    const copies=fresh.slice();
    if (kept.size && !waterGroup.userData.linked) { waterGroup.userData.linked=true; fresh.push(waterGroup,casters,swellCaster); }
    if (!fresh.length) return;
    // The same land mirrored in the water, and as the sun sees it.
    fresh.push(...copies.map(o=>[o,targetView]));
    if (land.geometry && !caster.userData.linked) { caster.userData.linked=true; fresh.push([new T.Mesh(land.geometry,caster.material),groundShadow.target]); }
    linking++;
    linked(fresh,()=>{ linking--; for (const o of kept.values()) o.geometry=undefined; });
  }
  // Compile without waiting for the graphics driver. A material that is gone meanwhile counts as done.
  function linked(objects,then) {
    const open=new Set();
    for (const o of objects) for (const m of Array.isArray(o) ? renderer.compile(o[0],camera,scene,o[1]) : renderer.compile(o,camera,scene)) open.add(m);
    (function look() {
      for (const m of open) if (renderer.isReady(m)) open.delete(m);
      if (open.size) return setTimeout(look,16);
      then();
      invalidate();
    })();
  }
  // Something that was still missing has come. In a picture that is already seen it fades in.
  function arrive(change=()=>{},map) {
    if (map && open) renderer.initTexture(map);
    if (open && !flight) hold(500);
    change();
    mirroredTime=-Infinity;
    invalidate();
  }
  // The last picture stays on top and fades out. For everything that can not move by itself:
  // another tide, another swell, a cut to another beach.
  const veil={left:0,length:1,eye:new T.Camera(),mesh:new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{picture:{value:null},strength:{value:0}},transparent:true,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform sampler2D picture;uniform float strength;varying vec2 at;void main(){gl_FragColor=vec4(texture2D(picture,at).rgb,strength);}'
  }))};
  veil.mesh.frustumCulled=false;
  let paint=null;
  function hold(length) {
    if (!paint || !visible || document.hidden || canvas.style.visibility==='hidden') return;
    const {picture}=veil.mesh.material.uniforms, old=picture.value;
    paint();
    if (old?.image.width!==canvas.width || old.image.height!==canvas.height) {
      old?.dispose();
      picture.value=new T.FramebufferTexture(canvas.width,canvas.height);
      picture.value.minFilter=picture.value.magFilter=T.LinearFilter;
    }
    renderer.copyFramebufferToTexture(new T.Vector2(),picture.value);
    veil.left=veil.length=length;
  }
  // The light of the hour glides to the next one. Whatever show() sets for the light belongs in this list.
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
    // A new hand on the camera ends the glide of the last one.
    if (loose) letGo();
    loose=false;
    if (waiting) {
      // A hand on the camera ends the flight. Enter the beach that was chosen, from where the camera is.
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
  // Begin at 50 to 90 frames a second, whatever whole number of screen
  // refreshes that takes, and grow toward native resolution. Even motion
  // comes first: a machine that misses refreshes gives up pixels, then mesh
  // density, and only then every other frame.
  // A computer goes up to every pixel of a 4K screen.
  const most=volume ? 8300000 : 2600000, least=560000, fair=950000;
  let pixelBudget=volume ? 2800000 : 1250000, ceiling=most, beat=10.5;
  let crisp=1;
  const shot={time:0,eye:new T.Vector3(),turn:new T.Quaternion()};
  // How long the graphics card needs for a picture, looked at now and then.
  let work_=0, looked=0, timed=0;
  function clockCard() {
    if (++looked%12) return;
    const from=performance.now();
    renderer.done().then(()=>{ const ms=performance.now()-from; work_=work_ ? work_+(ms-work_)*.35 : ms; timed++; });
  }
  let judged=0, settling=0, held=0, stalled=0, seen=0, late=0, calm=0, steady=0, retries=2, patience=8, probing=false;
  function tuneResolution(dt) {
    // Exclude the short two-pass handoff from the single-scene budget, and
    // the moments after a beach has loaded while its shaders compile.
    // Camera gestures also draw continuously. Visibility changes reset previous.
    if (!moving || flight || overview.detail.value<1 || !previous || dt>500 || previous<calm) { seen=late=0; return; }
    // A new size takes some frames to set up, and those come late. Counted, they led to the next
    // smaller size at once, and so on down to the smallest.
    if (pixelBudget!==judged) { judged=pixelBudget; settling=30; held=0; }
    if (settling>0) { settling--; seen=late=0; return; }
    // Count missed refreshes. Alternating long and short frames judder just
    // as much as a run of long ones.
    seen++;
    if (dt>(beat<20 ? 21.5 : 42)) late++;
    if (late<8 && seen<60) return;
    const share=late/seen;
    seen=late=0;
    if (share<=.05) stalled=0;
    if (share>.05) {
      steady=0;
      // Saving power, a phone shows only every other picture, however quickly it is done. Then
      // fewer pixels would only blur it. Not a computer: there one short stall of the graphics card
      // left the next quarter of a minute at half the pictures.
      if (!volume && beat<20 && dt>30 && timed>2 && work_<10) { beat=32; return; }
      // Where the graphics card is done early, a computer was late for another reason, and fewer
      // pixels would blur the picture for nothing. So it is while the beach still loads: a laptop that
      // can show every pixel of its screen gave up half of them there and took half a minute to return.
      if (volume && timed>2 && work_<(performance.now()<calm+6000 ? 20 : 8)) return;
      // A size that has run well for five seconds is not too large all at once. Apple laptops stall for two
      // or three seconds now and then, and each time cost pixels that never came back.
      if (volume && held>=5) {
        stalled||=performance.now();
        if (performance.now()-stalled<3200) return;
      }
      // The finer mesh of the sea costs a weak card up to a fifth of a picture, and shows less than the pixels.
      if (volume && seaGrid.dense && pixelBudget<3200000) { seaGrid.lighten(); settling=30; return; }
      // A larger size failed. Wait twice as long before the next attempt.
      if (probing) { patience*=2; probing=false; }
      if (pixelBudget>fair) {
        // Remember what was too much, so the size does not swing back.
        ceiling=Math.max(fair,pixelBudget*.86);
        // A computer has pictures to put together from fewer pixels, and one step is often enough.
        pixelBudget=volume ? ceiling : Math.max(fair,pixelBudget*.74);
      } else if (seaGrid.dense) seaGrid.lighten();
      else if (beat<20) beat=32;
      else if (pixelBudget>least) pixelBudget=ceiling=Math.max(least,pixelBudget*.75);
    } else if (share<.02) {
      steady++;
      held++;
      // With time to spare it may go fast, until a size has failed once: after that each attempt waits longer.
      const spare=volume && beat<20 && timed>2 && work_<9 && patience===8;
      if (steady%(spare ? 2 : patience)===0 && ceiling<most) { ceiling=Math.min(most,ceiling*(volume && patience>8 ? 1.1 : 1.35)); probing=true; }
      if (beat>20 && retries) {
        // The machine may only have been busy. Try full motion again.
        if (steady>=8) { retries--; steady=0; beat=10.5; }
      } else pixelBudget=Math.min(ceiling,pixelBudget*1.2);
    }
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
    // Change the field of view slowly enough that zoom remains monotonic.
    const close=1-smoothstep(Math.log(r),Math.log(220),Math.log(1200));
    return lerp(regionalFov,closeFov(camera.aspect),close*(1-smoothstep(metres,420,740)));
  }
  // Use one beach tile for both the regional approach and the full survey.
  let photo, texture=null, wanted, pending, retry;
  // The sharp version follows once the beach is open, so that nobody waits for it.
  // It is 0.8 MB, a quarter of that on phones.
  let fine=null, ordered=null;
  const finest=!navigator.connection?.saveData && renderer.capabilities.maxTextureSize>=4096;
  function sharpen() {
    if (!finest || !open || regional || flight || photo!==beach || fine===beach || ordered===beach) return;
    const marker=ordered=beach;
    load('land/sharp/'+(volume ? '' : 'small/')+marker.spot.id+'.webp',map=>{
      // Another beach may have been chosen while it came.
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
      // Avoid cycling between nearby markers inside one clear footprint.
      if (focus && wanted && Math.hypot(view.x-wanted.x,view.z-wanted.z)<400) focus=wanted;
      // Zooming in by hand: build the beach before the camera enters it.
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
          // One retry on entering the beach if its approach failed.
          if (pending===request) { pending=null; retry=approach; invalidate(); }
        });
      }
    }
    if (coast) {
      const local=coast.material.uniforms;
      local.ortho.value=photo===beach ? texture : null;
      local.mapped.value=photo===beach ? 1 : 0;
      local.finely.value=photo===beach && fine===beach ? 1 : 0;
      sharpen();
    }
    // From the middle of a flight on, the map prepares the place where it will land.
    const ahead=flight && flight.time>.4*flight.length && goal.home ? waiting ? overview.locations.find(m=>m.spot===waiting.spot) : beach : null;
    overview.update(view,photo,texture,ahead);
    if (open || S.overview) overview.seek(open);
  }
  // The first picture is seen when it is complete: land, photo, water and riders in place,
  // every program linked and drawn once. After six seconds it opens with what is there.
  const born=performance.now();
  let open=false, compiled=null, opens=0;
  function ready(ms) {
    if (S.overview ? regional===false : !coast) return false;
    if (!compiled) {
      compiled={done:false};
      updateImagery();
      // A visit that only looks at the map does not wait for the water.
      const all=[coast ? scene : overview.region,sky,...offscreen,...coast ? [[coast,targetView]] : []];
      linked(all,()=>{ compiled.done=true; });
    }
    const rest=compiled.done && !linking && (!awaiting.size || ms-born>6000);
    if (rest && !baked()) hurry();
    return rest && baked();
  }
  function reveal() {
    // Wait until the graphics card has finished this picture.
    compiled.done=false;
    renderer.done().then(()=>{
      open=compiled.done=true;
      previous=0;
      // The first wave breaks when the picture has faded in.
      uniforms.clock.value=opens-(moving ? .5 : 0);
      opened();
      invalidate();
    });
  }
  function render(ms) {
    frame = 0;
    if (canvas.style.visibility === 'hidden' || !visible || document.hidden || !canvas.clientWidth) return;
    // Only the survey water changes at rest. Keep gestures responsive
    // without laying out the same 26 DOM markers for each ripple.
    if (!open && !ready(ms)) { if (compiled && !compiled.done) return; frame=requestAnimationFrame(render); return; }
    const idle=preview && !dirty && !flight && !blending && view.r===target;
    // Over the map every picture the screen can show, also on a slow machine.
    if (dirty || ms-previous >= (idle ? 64 : flight ? 10.5 : beat)) {
      if (moving && previous && (waterGroup.visible || preview)) uniforms.clock.value += cinema.pace*Math.min(.12,(ms-previous)/1000);
      const dt = previous ? Math.min(.1,(ms-previous)/1000) : .033;
      tuneResolution(ms-previous);
      animate(dt);
      const take=cinema.on ? cinema.step(dt) : null;
      if (take) view=seenBy(take);
      previous = ms;
      dirty = false;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      camera.aspect = w/h;
      updateImagery();
      const focus=overview.project(view);
      // Blend for a short time, never indefinitely at a fixed zoom.
      const local=beach && (!regional || (overview.detail.value>0 && (waiting || view.r<target)));
      const distance=beach ? Math.hypot(view.x-beach.x,view.z-beach.z) : Infinity;
      const wantsDetail=local && !linking && view.r<=1450 && distance<=740;
      const step=reduce.matches ? 1 : dt/.3;
      handover=clamp(handover+(wantsDetail ? step : -step),0,1);
      const near=Math.min(smoothstep(handover,0,1),1-Math.max(smoothstep(view.r,1450,1900),smoothstep(distance,740,1020)));
      if (!near) handover=0;
      else while (chores.length) complete(chores.shift());
      blending=overview.blendUplands(ms,reduce.matches) || near!==(wantsDetail ? 1 : 0);
      const budget=moving && (near>0 || flight) ? pixelBudget : most;
      // Computers draw the scene with what they manage and put the picture together at the size of
      // the screen, up to twice as large each way (finish()). A phone draws it with what it manages too
      // and enlarges it to every pixel of its screen in the develop pass, sharply: left to the browser
      // the enlargement was soft, and at 2 of an iPhone's 3 pixels a side (less when it falls behind)
      // ripples, shoulder and the far sea came out smeared.
      // A phone draws up to all 3 of its pixels a side; only its budget holds it back. At 2.1 an iPhone
      // drew 70% of its pixels a side even at the full budget. On the Mac's card all of a 390 x 644 view
      // costs a phone a fifth to a quarter more per picture (Zavial, Amado and Arrifana: 8.9 to 10.7 ms,
      // 9.5 to 12.3, 10.6 to 12.6 in the render kit, whose times run about 6 times a real window's), and
      // the fine ripples come back: 1.6 to 1.75 times the detail (Laplacian) over the frame.
      // Phones draw at most 2.1 pixels a side, and the canvas is the size drawn, as on the live page: a canvas at all 3
      // pixels would run develop and the films at 2.26 M pixels outside the budget (not yet timed on a real phone).
      const native=Math.min(devicePixelRatio,2.1), sharpness=Math.min(native,Math.sqrt(budget/(w*h)));
      const scale=volume ? Math.min(native,2*sharpness,Math.sqrt(most/(w*h))) : sharpness;
      // So close to the screen's own size drawing all of it beats enlarging.
      const share=sharpness>.97*scale ? 1 : sharpness/scale;
      if (canvas.width !== Math.floor(w*scale) || canvas.height !== Math.floor(h*scale))
        renderer.setSize(w*scale,h*scale,false);
      // Keep the sky and water exposed together across the detail handoff.
      // Lift the map into daylight only when reading it from above.
      const overhead=smoothstep(view.pitch,.75,1.2)*smoothstep(view.r,6000,14000);
      uniforms.sceneTint.value.forEach((c,i)=>c.copy(mapTint[i]).lerp(localTint[i],1-overhead));
      const tint=uniforms.sceneTint.value[0];
      scene.background.setRGB(.025*tint.x,.16*tint.y,.218*tint.z);
      overview.detail.value=near;
      waterGroup.visible=near>0;
      const rows=Math.round(canvas.height*share);
      // Only pictures of a beach at rest add up. Else the full detail would flicker.
      const settled=near===1 && moving && shot.eye.distanceTo(camera.position)<1.e-3 && shot.turn.angleTo(camera.quaternion)<1.e-4;
      crisp+=((settled ? 1 : .4)-crisp)*Math.min(1,6*dt);
      // Finer textures only where the pictures add up (computers at rest). A phone takes each as it is.
      const finer=volume ? [share**-crisp,share**(-.5*crisp)] : [1,1];
      const active=near<1 && overview.preview(view,uniforms.clock.value,rows);
      if (preview!==active) $('scene').classList.toggle('waves',active);
      preview=active;
      sky.visible=view.pitch<.75;
      const az = view.yaw+bearing, lift=view.pitch, reach=view.r*Math.cos(lift);
      camera.near = Math.max(.16,view.r*.001);
      camera.fov=lens(view.r);
      // On the page words cover the top and the glass card the bottom. A lens shift
      // puts the horizon right below the words without tilting the picture (frameShot).
      camera.setViewOffset(w,h,0,(.5-(view.shift??.5))*h,w,h);
      camera.updateProjectionMatrix();
      // Frame an isolated spire at half-height, with full eye clearance.
      overview.showLandmarks(near<1 && view.r<14000);
      const floor=Math.max(floorAt(view.x,view.z),overview.landmarkFocus(view.x,view.z));
      const eyeX=focus.x+reach*Math.sin(az), eyeZ=focus.z+reach*Math.cos(az);
      const rock=near>0 ? coast.geometry.userData.height(eyeX-coast.position.x,eyeZ-coast.position.z) : -Infinity;
      const under=Number.isFinite(rock) ? Math.max(0,rock-uniforms.tide.value)
        : floorAt(view.x+reach*Math.sin(view.yaw),view.z+reach*Math.cos(view.yaw));
      const peak=overview.landmarkAt(view.x+reach*Math.sin(view.yaw),view.z+reach*Math.cos(view.yaw));
      let height=Math.max(floor+view.r*Math.sin(lift),under+2,peak+2,1.6+uniforms.face.value*.65);
      // The target can sit behind a ridge even when the eye clears its
      // own cell. Use the survey here so a single spire cannot jerk the orbit.
      if (near>0 && reach>20) {
        const dx=reach*Math.sin(view.yaw), dz=reach*Math.cos(view.yaw);
        const top=floor+clearView(reach,t=>{ const y=floorAt(view.x+t*dx,view.z+t*dz); return y>0 ? y-floor : 0; });
        height=lerp(height,Math.max(height,top),near*smoothstep(reach,20,70));
      }
      // During the blend the regional terrain can sit above the survey.
      if (near>0 && near<1) {
        const terrain=overview.altitude(view.x+reach*Math.sin(view.yaw),view.z+reach*Math.cos(view.yaw));
        height=Math.max(height,terrain+2);
      }
      if(near<1 && lift<.45){
        // Fade the regional ridgeline clearance with the map.
        // A long flight moves the near plane several metres ahead.
        // Include the eye position and leave room for its lower corners.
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
      camera.updateMatrixWorld();
      if (S.overview && !idle) { $('toCoast').hidden=fitted; overview.draw(w,h,view.r); }
      if (S.overview ? !idle : swellMap.on) overview.swell(w,h,view,S.overview,moving);
      lipCaster.visible=lipMesh.visible=uniforms.face.value>1 && uniforms.lipAny.value>0 && uniforms.incidence.value.y>=.3;
      puffs.visible=uniforms.face.value>.35 && camera.position.lengthSq()<260*260;
      surf.spray.visible=uniforms.face.value>.25;
      uniforms.cloudSteps.value=budget<800000 ? 3 : 5;
      uniforms.pixelHeight.value=rows*finer[1];
      if (near>0) {
        // Fade into regional lighting before the camera reaches cloud base.
        const shadow=(1-smoothstep(camera.position.y,600,1200))*(1-cloudTransmission());
        uniforms.directSun.value=uniforms.skySun.value*(1-.88*shadow);
        // A cloud before the sun leaves the haze round it in shade too.
        uniforms.sceneTint.value[8].z*=1-.88*shadow;
        ashore(coast,photo===beach ? texture : null,camera,Math.abs(Math.round(beach.x)),S.mode==='still' && S.stage ? behindCard : null);
        life.move(lineup,uniforms.clock.value,camera.position,camera.getWorldDirection(ahead));
        paddle(lineup);
        simplified(true);
        windSea.update();
        surf.update(beach.spot.id);
        stand(renderer);
        followGround(focus,floor);
        castShadows();
      }
      if (near>0) { seaGrid.suit(camera.position.distanceTo(riderAt.set(focus.x,floor,focus.z))); plumb(); }
      reflectCoast(focus,floor,near);
      // From above, a 20 cm limb at this distance spans at most 2.5 px.
      if (near>0) {
        const small=camera.position.y>10+.04*rows*camera.projectionMatrix.elements[5];
        simplified(small,true);
        lookUnder(share);
        simplified(small);
      }
      paint=()=>{
      // Crossfade the two scales without interleaving their depth buffers.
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
      // Blend only while the sea runs and the camera keeps still.
      const ticked=uniforms.clock.value-shot.time;
      const keep=moving && !flight && ticked>0 && ticked<.06 ? .45*Math.exp(-ticked/.036)*Math.exp(-swung*9) : 0;
      shot.time=uniforms.clock.value;
      shot.eye.copy(camera.position);
      film.end(near*(1-overhead),uniforms.sceneTint.value[7].y,keep,uniforms.sceneTint.value[8].x,near===1 ? camera : null,uniforms.sceneTint.value,uniforms.directSun.value,2+1.6*uniforms.face.value,moving && (waterGroup.visible || preview) ? 1.5 : 0,take);
      // Take back the part of a pixel that begin() moved the camera, for all that is not drawn.
      camera.updateProjectionMatrix();
      if (veil.left>0) {
        veil.mesh.material.uniforms.strength.value=smoothstep(veil.left/veil.length,0,1);
        renderer.autoClear=false;
        renderer.render(veil.mesh,veil.eye);
        renderer.autoClear=true;
      }
      };
      paint();
      if (moving && open) clockCard();
      if (!S.overview && (ms-told>400 || Math.abs(uniforms.clock.value-toldAt)>2)) { told=ms; toldAt=uniforms.clock.value; tellSet(); }
      if (!open && (!awaiting.size || ms-born>6000)) { reveal(); return; }
      if (coming || chores.length) work(4);
    }
    if (!frame && ((moving && (waterGroup.visible || preview)) || blending || flight || pulled() || easing || veil.left>0 || slides.length || view.r!==target || !open)) frame=requestAnimationFrame(render);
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
    // Before this frame reaches the screen: a stretched picture is never seen.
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
    // A selection can precede its streamed terrain. Keep the requested
    // beach while the camera still uses the regional coordinate frame.
    if (regional!==S.overview) return;
    const {nearest,metres}=closest();
    manual=true;
    if (!S.overview && (target>1450 || Math.hypot(view.x-beach.x,view.z-beach.z)>740)) showRegion();
    if (S.overview && target<1250 && metres<420) {
      const h=at(nearest.spot.id);
      if (h[0]!=null && h[1]!=null) selectBeach(nearest.spot.id);
    }
    manual=false;
    // Preserve a close pan across the edge of the local mesh.
    // Recover the regional minimum with distance beyond the survey.
    if (S.overview) target=Math.max(target,Math.min(overview.minRange(view),Math.max(8,metres-740)));
  }
  function zoom(factor,clientX,clientY) {
    steer();
    haste=15;
    const before=target;
    target=clamp(target*factor,S.overview ? Math.min(target,overview.minRange(view)) : 8,maxRange);
    if (clientX!=null && !regional) {
      // Close in on what the pointer shows, also when looking flat over the water.
      const rect=canvas.getBoundingClientRect(), eye=camera.position, ground=overview.project(view);
      const ray=new T.Vector3(2*(clientX-rect.left)/rect.width-1,1-2*(clientY-rect.top)/rect.height,.5).unproject(camera).sub(eye).normalize();
      const reach=Math.min(ray.y<-.004 ? eye.y/-ray.y : Infinity,2.5*view.r), c=Math.cos(bearing), s=Math.sin(bearing);
      const east=eye.x+reach*ray.x-ground.x, south=eye.z+reach*ray.z-ground.z, share=1-target/before;
      haul(share*(c*east-s*south),share*(s*east+c*south));
    } else if (clientX!=null && view.pitch>.35) {
      // Intersect the pointer ray with the plane through the focus. Move
      // the target in proportion to the zoom, keeping that point under it.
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
    // Looking flat, a finger's breadth up the screen is a long way over the water.
    dy/=Math.max(.3,Math.sin(view.pitch));
    haul(-scale*(c*dx+s*dy),-scale*(c*dy-s*dx));
    follow();
    invalidate();
  }
  // Move what the camera looks at. At a beach it stays within reach of the
  // survey. Only zooming out leads to the map.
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
  // How fast the finger moves, pixels per millisecond.
  const pace={dx:0,dy:0,at:0,pan:false};
  // A swipe across a phone turns the view by a third, across a wide screen by half.
  const perPixel=()=>2.4/clamp(canvas.clientWidth,440,900);
  const gap = (a,b) => Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  // Two fingers turn the view only when they mean it: a pinch always twists a little.
  const twist=.2;
  let wrung=0, twisting=false, resting=null;
  // The labels of the map lie over the canvas. A hand that starts on one moves the map as well.
  function press(e) {
    // The first finger of a new touch. Whatever is still noted got lost: the phone took it for a
    // gesture of its own and never said that it had left.
    if (e.isPrimary) pointers.clear();
    // Crossing the detail boundary must not change the active gesture.
    if (!pointers.size) dragOverview=S.overview;
    pointers.set(e.pointerId,e);
    // With a second finger it is no tap any more, not on the label under the first one either.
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
    // The button was let go where nobody told us, over a menu or another control.
    if (e.pointerType==='mouse' && !e.buttons) return lift(e);
    if (!canvas.hasPointerCapture(e.pointerId)) {
      // Still a tap on the label until it moves or a second finger comes.
      if (pointers.size===1 && gap(e,last)<9) return;
      canvas.setPointerCapture(e.pointerId);
    }
    if (touchStart && gap(e,touchStart)>9) touchStart=tap=null;
    const dx = e.clientX-last.clientX, dy = e.clientY-last.clientY;
    pointers.set(e.pointerId,e);
    if (pointers.size>1) {
      // The first two fingers count, a third one or the palm does nothing.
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
      // The fingers of a pinch never leave at the same moment. The last one must not tug.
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
    // Run on at the speed of the hand and slow down. Not after a pinch, whose
    // fingers never leave at the same moment, nor after a hand that had stopped.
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
  // How long until the next main set, on the buttons that skip to it.
  let told=-Infinity, toldAt=0;
  function tellSet() {
    const {clock,omega,interval,setPlan}=uniforms, wait=nextSetTime(clock.value,2*Math.PI/omega.value,interval.value,setPlan.value)+setApproach-clock.value;
    const text=!Number.isFinite(wait) ? '' : wait<95 ? `${Math.max(10,10*Math.round(wait/10))} s` : `${Math.round(wait/60)} min`;
    for (const b of document.querySelectorAll('.onward')) if (b.dataset.wait!==text) b.dataset.wait=text;
  }
  $('nextSet').onclick = () => {
    clearTimeout(afterwards);
    const {clock,omega,interval}=uniforms;
    // The water of the next set fades in over this one.
    if (!regional) hold(400);
    clock.value=nextSetTime(clock.value,2*Math.PI/omega.value,interval.value,uniforms.setPlan.value);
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
  // One camera for a beach and a day: the same at every hour, so that the slider moves the water and never the view.
  // A flight asks for it before the beach is there: `lateral` and `offset` say where its break will be.
  const shots=new Map();
  const shotKey=(place=beach)=>[place.spot.id,S.day,S.mode,...Object.values(S.stage ?? {}).flatMap(v=>v && typeof v==='object' ? Object.values(v) : v)].join();
  function homePose(place=beach,lateral=-coast.position.x,offset=coast.position.z) {
    const key=shotKey(place), bearing=place.spot.facing*Math.PI/180;
    let shot=shots.get(key);
    if (!shot) {
      const box=S.stage ?? {w:canvas.clientWidth,h:canvas.clientHeight,left:16,right:canvas.clientWidth-16,roof:0,bottom:.8*canvas.clientHeight};
      const look=lookAt(place.spot.id,box.w>box.h), focal=box.h/2/Math.tan(closeFov(box.w/box.h)*Math.PI/360);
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
  // Twice on a place goes there. From close up the way leads back to the start.
  function approach(e) {
    if (target<=(regional ? 0 : 26)) return resetCamera();
    zoom(.45,e.clientX,e.clientY);
    // One tap is a journey, not a tug.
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
  // ---------- cinema ----------
  // web/cinema.js directs, this is its camera. Whatever the page asks for meanwhile it gets afterwards.
  const radian=Math.PI/180, axis=new T.Vector3(), turnBy=new T.Quaternion();
  let asks=[], onStage={since:0,pictures:0}, intermission=null, cast=null;
  // The view whose ground, shadows and mirror suit a shot: where it looks at, no nearer than 8 and no further than 90 m.
  function seenBy({eye,look}) {
    probe(asks);
    asks=[];
    const d=look.map((v,i)=>v-eye[i]), flat=Math.hypot(d[0],d[2]), far=Math.hypot(flat,d[1]), reach=clamp(d[1]<0 ? far*eye[1]/-d[1] : Infinity,8,90)/far;
    const c=Math.cos(bearing), s=Math.sin(bearing), x=eye[0]+d[0]*reach-coast.position.x, z=eye[2]+d[2]*reach+29-coast.position.z;
    const at={x:beach.x+c*x-s*z,z:beach.z+s*x+c*z}, run=Math.max(.5,flat*reach), up=eye[1]-Math.max(0,floorAt(at.x,at.z));
    return {...at,r:Math.max(2,Math.hypot(run,up)),yaw:Math.atan2(-d[0],-d[2])-bearing,pitch:clamp(Math.atan2(up,run),0,Math.PI/2-.001),shift:.5};
  }
  function aimAt({eye,look,up,lens,roll,pan,tilt,close,blind}) {
    through(blind);
    camera.position.set(...eye);
    camera.up.set(...up);
    camera.lookAt(...look);
    camera.up.set(0,1,0);
    for (const [x,y,z,angle] of [[0,1,0,pan],[1,0,0,tilt],[0,0,1,roll]]) camera.quaternion.multiply(turnBy.setFromAxisAngle(axis.set(x,y,z),angle));
    // Lenses are given for a wide picture. An upright one sees more above and below, to keep enough to the sides.
    camera.fov=Math.min(98,2/radian*Math.atan(Math.tan(.5*radian*lens)*clamp(1.6/camera.aspect,1,1.75)));
    if (close) camera.near=.09;
    sky.visible=true;
    camera.updateProjectionMatrix();
  }
  // What the graphics card found at the place asked for a picture or two ago.
  function answer([x,z,yaw]) {
    asks.push([x,z,yaw]);
    return felt().find(f=>(f.asked[2]===0)===(yaw===0) && Math.hypot(f.asked[0]-x,f.asked[1]-z)<4);
  }
  const landAt=(x,z)=>{ const y=coast.geometry.userData.height(x-coast.position.x,z-coast.position.z)-uniforms.tide.value; return Number.isFinite(y) ? y : -9; };
  // Where the camera can stand: the middle of the break, the densest pack of those who wait, a clifftop and the sand.
  function places() {
    const sit=lineup.bases.filter(b=>!b.pupil).map(b=>[b.x,riderZ(uniforms,b.x,b.z)]), near=([x,z])=>sit.filter(([u,v])=>Math.hypot(u-x,v-z)<11);
    const pack=sit.map(near).sort((a,b)=>b.length-a.length)[0] ?? [[0,-38]], mean=k=>pack.reduce((sum,p)=>sum+p[k],0)/pack.length;
    const middle={x:clamp(mean(0),-60,60),z:-29};
    return {middle,pack:{x:mean(0),z:mean(1)},
      // High up, not too far, and nothing in the way to the water.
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
  const cinema=direct({
    uniforms,hold,ground:landAt,
    prepare:id=>prepare(overview.locations.find(m=>m.spot.id===id).spot),
    curtain:shut=>$('cinema').classList.toggle('shut',shut),
    announce(name) { const title=$('filmed'); title.textContent=name; title.getAnimations().forEach(a=>{ a.cancel(); a.play(); }); },
    nextWave() { const {clock,omega,interval,setPlan}=uniforms; return nextSetTime(clock.value,2*Math.PI/omega.value,interval.value,setPlan.value)+setApproach; },
    water:(x,z)=>answer([x,z+bendAt(uniforms.bay.value,uniforms.halfWidth.value,x),0])?.middle[1] ?? null,
    // The best ride of some minutes, and another one by somebody else.
    rides() {
      const [first,...rest]=ridesOf(lineup,20,900), second=rest.find(r=>r.who!==first.who && Math.abs(r.pops-first.pops)>20);
      return [first,second].filter(Boolean);
    },
    surfer(ride,t) {
      const s=aboard(ride,t), f=answer([s.x,s.z,s.yaw]), lie=f ? f.bow.map((v,i)=>v-f.tail[i]) : [Math.sin(s.yaw),0,Math.cos(s.yaw)];
      const fore=new T.Vector3(...lie).normalize(), side=new T.Vector3(0,1,0).cross(fore).normalize(), up=fore.clone().cross(side);
      const at=new T.Vector3(s.x,0,riderZ(uniforms,s.x,s.z));
      if (f) at.set(s.x+f.middle[0]-f.asked[0],f.middle[1],s.z+f.middle[2]-f.asked[1]);
      return {...s,x:at.x,y:f ? at.y : null,z:at.z,fore:fore.toArray(),on:(a,b,c)=>at.clone().addScaledVector(side,a).addScaledVector(up,b).addScaledVector(fore,c).toArray()};
    },
    // Its own day and hour, and a swell that suits the beach. The page keeps the hour it shows.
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
    // The curtain opens on complete pictures: land, photo and programs are there. After four seconds on what there is.
    settled:()=>onStage.pictures++>8 && !linking && photo===beach || performance.now()-onStage.since>4000
  });
  // Starts and ends it. `intermission` is what the page had on.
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
  // Whether somebody is on an open face now and stays on the wave for three more seconds.
  function ridden() {
    paddle(lineup);
    return lineup.riders.some(r=>!r.wipe && r.t>0 && r.ride-r.t>3 && shoulderOf(r).ahead>.5);
  }
  // The time to open on. Of all waves in the plan of the sets: a surfer who stands on an open face for the
  // next seconds, green ahead and white only behind, on the way towards the camera, inside the free part of
  // the picture, early in the set, when the water in front is still clean. Without a ride the highest wave.
  function bestWave() {
    const {clock,omega,interval,setPlan,setHeights,face}=uniforms, period=2*Math.PI/omega.value, plan=setPlan.value, kept=clock.value;
    // On a desk there is no stage (homePose() solves none): the picture less its margins and the card.
    const shot=shots.get(heading().key), box=stageBox();
    // A small wave shows once it breaks, a big one already as it stands up.
    const rises=clamp(1.2-.5*face.value,-1.2,1);
    const offers=[];
    const offer=(score,time,wave,rider)=>{ offers.push({score,time,wave,rider}); };
    // A far camera (a 2 m face under 6 % of the picture high at its middle distance) does not prefer the first wave
    // of a set: the clean water in front of it leaves the picture empty, and a later one has the white of the waves
    // before it breaking in front (Zavial on a desk, 1 Jan 15:00; lead, r7g trial 007bb1).
    const far=!!shot?.near && 2*shot.head/stageBox().h<.06;
    for (let set=0;set<(plan[20] ? 10 : 1);set++) for (let i=0;i<(plan[20] ? plan[2*set+1]-plan[2*set]+1 : 3) && i<4;i++) {
      const wave=(plan[20] ? plan[2*set] : 0)+i, time=wave*period+2;
      const height=groupHeight(wave*period,omega.value,interval.value,plan,setHeights.value,1,1,smoothstep);
      clock.value=time+1;
      paddle(lineup);
      const riders=lineup.riders.filter(r=>r.t>-1 && r.t<r.ride).map(r=>({...r,zero:clock.value-r.t}));
      // Without a ride worth showing, a wave that everybody lets pass. One that throws: the highest of them, late in
      // its set as well, when the white of the ones before lies in front (Arrifana 31 Dec 11:00: the first and smaller
      // wave of a set opened on clean water, its lip a speck far out; lead, r7f trial 007ba).
      offer(3*height-(far ? 0 : .6*i)-20-(riders.length ? 5 : 0)+(throwsAt(uniforms,wave) ? 6*height+(far ? 0 : .6*i) : 0),time+(moving ? rises : peelTime),wave);
      for (const r of riders) {
        if (r.wipe) continue;
        let score=3*height-(far ? 0 : .8*i)-(riders.some(o=>o.wipe) ? 1.5 : 0), from=0, last=0, green=0;
        for (const at of rideTimes) if (at<r.ride-.2) {
          clock.value=r.zero+at;
          paddle(lineup);
          const now=lineup.riders.find(o=>o.wave===r.wave && o.right===r.right);
          if (!now) break;
          const {ahead,behind,gone}=shoulderOf(now);
          score+=3.2*ahead+.5*behind-1.2*gone;
          if (at<3) green+=ahead/3;
          // One rider alone on the wave reads best, and a second one is worst in the white water beside this ride.
          for (const other of lineup.riders) if (other!==now && other.t>0 && other.t<other.ride) score-=shoulderOf(other).ahead<.3 ? .4 : .2;
          if (!shot?.near || !box) continue;
          const [x,y,nearer]=inShot(shot,box,now.x,.9,riderZ(uniforms,now.x,now.z));
          score+=.8*Math.min(1,nearer-1);
          // Nobody else closer than two boards to this surfer in the picture.
          const metre=shot.head*nearer, gap=Math.min(4,...lineup.people.filter(p=>Math.hypot(p.x-now.x,p.z-now.z)>.7).map(p=>{
            const [u,v]=inShot(shot,box,p.x,.9,riderZ(uniforms,p.x,p.z));
            return Math.hypot(u-x,v-y)/metre;
          }));
          score-=2*(1-gap/4);
          if (x<box.left || x>box.right || y>box.bottom || box.corner && x>box.corner.left && y>box.corner.top) score-=2;
          from||=nearer;
          last=nearer;
        }
        // Who comes towards the camera shows the face ahead and hides the white water.
        if (last>from) score+=2.5;
        // A small wave that closes at once shows nothing but foam on flat water.
        if (r.height<.9 && green<.7) continue;
        offer(score,r.zero+(moving ? .3 : Math.min(1.4,.45*r.ride)),wave,r);
      }
    }
    // A wave that throws comes first: on a day whose set waves throw, the page opens on one of them, with its lip in
    // the air (throwMoment()), as much as its lip shows in the picture (throwSeen()). A lip that throws only far off,
    // a speck at the point, counts little (Zavial 1 Jan 15:00: a rider's take-off 150 m out won over a wave that
    // broke in front of the camera; lead, r7g trial 007bb1). The best few of each kind are looked at.
    // Each is timed twice: with its lip just behind the rider, and where its lip shows biggest in the picture.
    let best={score:-Infinity,time:0};
    offers.sort((a,b)=>b.score-a.score);
    let ridden=0, alone=0;
    const free=new Map();
    for (const o of offers) {
      let {score,time}=o;
      if (throwsAt(uniforms,o.wave) && (o.rider ? ridden++<3 : alone++<3)) {
        if (!free.has(o.wave)) { const t=throwMoment({wave:o.wave}); free.set(o.wave,t==null ? null : {time:t,seen:throwSeen(o.wave,t)}); }
        let seen=0;
        const own=o.rider ? throwMoment(o) : undefined, loose=free.get(o.wave);
        if (own!=null) { time=own; seen=throwSeen(o.wave,own); }
        if (loose && loose.seen>seen) ({time,seen}=loose);
        score+=40*seen;
      }
      if (score>best.score+1e-6) best={...o,score,time};
    }
    if (best.wave!=null) best.time=breakingMoment(best);
    clock.value=kept;
    return best.time;
  }
  // The moment the first picture shows, once the wave is chosen: its break under way. Of the next 3.5 s from the
  // moment found in bestWave(), the one with the most of the crest in the picture white, up to a third of it (the lip
  // has come down, or the crest spills), not all of it, with the lip still in the air where the wave throws, and a
  // surfer in the picture: the rider still on the face ahead of the white where there is one. Opened on the lip
  // leaving alone, the first picture of Tonel (31 Dec 16:30, 2 m faces) was a smooth green hump with no white at all,
  // Arrifana's (11:00, 1.3 m) a speck of splash, and Beliche's (1.1 m) a green strip, though all of them broke in the
  // second that followed (critic, trial c2). A moving scene opens half a second before the time it is given.
  function breakingMoment({wave,time,rider}) {
    const {clock}=uniforms, early=moving ? .5 : 0, throws=throwsAt(uniforms,wave), shot=shots.get(heading().key), box=stageBox();
    const seen=(x,z)=>{
      if (!shot?.near) return true;
      const [u,v]=inShot(shot,box,x,.9,riderZ(uniforms,x,z));
      return u>=box.left && u<=box.right && v>=0 && v<=box.bottom;
    };
    // A small wave (a face under 1.2 m, whose lip is soft: engine/character.py) breaks as a white seam along its crest
    // that thickens as it runs down the face, so without a rider to read it by it shows once most of the crest in the
    // picture is white, not a third. Beliche on a phone (31 Dec 17:00, 1.1 m) opened with 44 % of its crest white by
    // crestAt(), and the picture showed a green strip with a seam: 1.8 to 7.3 % white in the wave (trial d2a).
    const small=!rider && uniforms.face.value<1.2, most=small ? .85 : .3, over=small ? .95 : .7;
    let pick=null;
    for (let at=0;at<=3.5;at+=.25) {
      const d=time-early+at, white=whiteSeen(wave,d);
      let score=2*smooth01((white-.04)/(most-.04))-2*smooth01((white-over)/.25)-.1*at+(throws ? 1.5*throwSeen(wave,d) : 0);
      clock.value=d;
      paddle(lineup);
      if (rider) {
        const now=lineup.riders.find(o=>o.wave===rider.wave && o.right===rider.right);
        score+=now && !now.wipe && now.t<now.ride && shoulderOf(now).ahead>.5 && seen(now.x,now.z) ? 1 : -1;
      } else score+=lineup.people.some(p=>!p.ashore && seen(p.x,p.z)) ? .5 : 0;
      if (!pick || score>pick.score+1e-6) pick={score,time:d+early};
    }
    return pick.time;
  }
  // How much of the crest of wave n in the picture is white at `time`, 0 to 1: each column of it by how big it shows.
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
  // The free part of the picture, as the camera was solved for it (homePose()).
  function stageBox() {
    return S.stage ?? {w:canvas.clientWidth,h:canvas.clientHeight,left:16,right:canvas.clientWidth-16,roof:0,bottom:.8*canvas.clientHeight};
  }
  // How big a lip at x shows, against a lip a face high where the picture is focused (1 there, .4 at 2.5 times the
  // distance), and where it stands in the picture: in its free part, in the middle two thirds of it, and how far off
  // its middle.
  function lipInShot(x,time,wave,H) {
    const shot=shots.get(heading().key), box=stageBox();
    if (!shot?.near) return {size:H/uniforms.face.value,inside:true,middle:true,off:Math.abs(x)/24};
    const [u,v,nearer]=inShot(shot,box,x,.9,riderZ(uniforms,x,-crestAt(x,time,wave).d)), inside=u>=box.left && u<=box.right && v>=0 && v<=box.bottom;
    return {size:H/uniforms.face.value*nearer,inside,middle:inside && Math.abs(u-box.w/2)<=box.w/3,off:Math.abs(u-box.w/2)/(box.w/2)+(inside ? 0 : 1)};
  }
  // Whether the lip at x peels: 1 where a column 6 m to one side threw a good while before it or has yet to throw,
  // 0 where both sides threw with it, a wall that closes out (Amado 31 Dec 16:30, with the forecast's .36 of close-outs:
  // the page opened on one, 24 m letting go in half a second).
  function peels(x,wave,time,lip) {
    let apart=0;
    for (const q of [-6,6]) {
      const o=throwAt(x+q,wave,time);
      apart=Math.max(apart,!o || o.w<.5 ? 1 : Math.abs(o.t-lip.t));
    }
    return smoothstep(apart,.25,.6);
  }
  // How well the lip of wave n shows at `time`: 1 where a column in the air (its tip out, not yet landed) peels in the
  // free part of the picture, 1.6 times as big as a face-high lip where the picture is focused (nearer the camera),
  // half of it at that size, a third of that at the edge, outside the middle two thirds, and little for a speck at the
  // point (Zavial 1 Jan 15:00 on a desk: the lip of a take-off at the far point, 4 % of the picture high, won over a
  // wave that threw in front of the camera).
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
  // The moment a throwing wave shows best: its lip halfway down from the crest (the tip leaves at .26 and lands
  // at 1), just behind the rider, who is still on the open face ahead of it. Without a rider, at the column nearest
  // the middle of the picture. Undefined when there is no such moment: then the wave opens as any other.
  function throwMoment({wave,rider}) {
    const {clock}=uniforms, half=.63;
    if (rider) {
      let pick=null;
      for (let at=.15;at<Math.min(rider.ride-.3,4.5);at+=.1) {
        clock.value=rider.zero+at;
        paddle(lineup);
        const now=lineup.riders.find(o=>o.wave===rider.wave && o.right===rider.right);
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
    // Without a rider: the moment a column's lip is half down while that column throws in full (w), as near the
    // middle of the picture as may be, with as much of the crest beside it in the air or landed. Timed from the lip's
    // age at the crest's own moment alone, the first column from the middle that threw opened 2.1 s early at Arrifana
    // (31 Dec 11:00), before the wave had reached its bank there: a thin dark line with a speck of white.
    // Along all of the crest: on a far camera the middle of the line-up can lie at the edge of the picture (Zavial on a
    // desk, 1 Jan 15:00), and the biggest lip in it counts most. The moment each column is half down, found by halving.
    const crest=wave*2*Math.PI/uniforms.omega.value+2;
    let pick=null;
    for (let x=-96;x<=96;x+=6) {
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
      // And with the peel still to come: metres of crest within 30 m that will throw but have not yet, so the page
      // opens as the tube sets off along the crest, not as it ends (Arrifana 31 Dec 11:00, with the peel that follows
      // the bar: its tube ran 3 to 4 s each way, and the page opened on its last half second).
      let ahead=0;
      for (let q=-30;q<=30;q+=3) if (q) { const o=throwAt(x+q,wave,time); if (o && o.w>.5 && o.t<.26 && o.t>-8) ahead+=3; }
      const miss=.5*off-.05*beside-.6*smoothstep(size,.3,1.6)-.4*peels(x,wave,time,lip)-.3*smoothstep(ahead,0,18);
      if (!pick || miss<pick.miss) pick={miss,time};
    }
    return pick?.time;
  }
  // Whether the feet of somebody at this place of the scene stand behind the card or below it.
  function behindCard(x,y,z) {
    feet.set(x,y,z).project(camera);
    return feet.z<1 && (1-feet.y)/2*S.stage.h>S.stage.bottom;
  }
  // Where a point of the break lands in a solved picture, and how much nearer it is than its middle.
  function inShot(shot,{w,h},x,y,z) {
    const {axis,height,look}=shot, s=Math.sin(look.turn), c=Math.cos(look.turn), focal=h/2/Math.tan(closeFov(w/h)*Math.PI/360);
    const far=axis+s*(shot.x-x)+c*(shot.z-z), pitch=Math.atan2(height,axis), depth=far*Math.cos(pitch)+(height-y)*Math.sin(pitch);
    return [w/2+focal*(c*(x-shot.x)-s*(z-shot.z))/depth,shot.shift*h+focal*((height-y)*Math.cos(pitch)-far*Math.sin(pitch))/depth,axis/far];
  }
  function show(h, spot, flying) {
    const changed=regional!==S.overview, other=!S.overview && beach?.spot!==spot;
    // Another hour of the same place: the light glides, the water dissolves into the new one.
    // While a finger runs along the day every step follows at once.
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
    // The region keeps the last beach's coordinate frame even when
    // the selected forecast changes. Refresh the sky in that frame.
    const sceneBearing=regional ? bearing : spot.facing*Math.PI/180;
    const [azimuth,altitude]=day().solar[spot.id][S.hour];
    const sun=azimuth*Math.PI/180-sceneBearing, elevation=altitude*Math.PI/180;
    uniforms.sunDir.value.set(Math.sin(sun)*Math.cos(elevation),Math.sin(elevation),-Math.cos(sun)*Math.cos(elevation));
    // WMO 0–3 are sky categories, not measured cloud fractions.
    // Use a diffuse sky for fog and precipitation. Missing codes retain
    // the default scattered clouds and never change the forecast.
    const code=day().sky?.[spot.id]?.[S.hour];
    const diffuse=diffuseSky(code);
    uniforms.cloudBias.value=diffuse ? .29 : code===0 ? -1 : code===1 ? -.1 : 0;
    uniforms.skySun.value=uniforms.directSun.value=directLight(T,altitude,diffuse);
    assign({value:localTint},hourLight(T,altitude,D.hours[S.hour]<13,code>=45 ? .3 : diffuse ? .85 : 1,code===0 || code===1 ? 1 : 0));
    // A closed cover takes more light away than a camera makes up for.
    if (diffuse) localTint[6].multiplyScalar(1.03);
    // The aureole of the reference sky (atmosphere above): .10 at 27 degrees, .20 at 8. A closed
    // cover has none, its grey replaces the sky.
    // Under 30 degrees it fades to a fortieth at 12 and below: a camera facing a low sun stops down.
    // The Arrifana webcam at 15:57 (sun 15 degrees) has the sky towards it at L* 80, 18 above the
    // sky away from it, and backlit photos keep it warm at the horizon and blue higher up, where a
    // tenth of it still left every phone frame towards the sun at 16:30 and 17:00 white.
    localTint[8].set(diffuse ? 1 : 0,Math.sin(elevation),diffuse ? 0 : uniforms.skySun.value*.063/(Math.max(0,Math.sin(elevation))+.176)*(.025+.975*T.MathUtils.smoothstep(altitude,12,30)));
    localTint[7].set(Math.sin(sun),localTint[7].y,-Math.cos(sun));
    // The model gives meteorological direction from and wind speed in km/h.
    const from=(h[3]??0)*Math.PI/180-sceneBearing;
    const metres=h[3]==null ? 0 : (h[1]??0)/3.6;
    uniforms.windVelocity.value.set(-Math.sin(from)*metres,Math.cos(from)*metres);
    shot.time=-Infinity; // Never blend two different scenes.
    if (before && !regional) glideLight(before,length);
    if (regional) {
      if (changed && !manual) resetCamera();
      invalidate();
      return;
    }
    fitted=false;
    mirroredTime=-Infinity; // A paused hour or level change also moves the riders.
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
      // Use the final seabed after removing the coarse summit under Tonel.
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
    // Positive bearings arrive from the right. Remove the contour slope at
    // the centre so the bay bend does not rotate the model heading twice.
    const theta = degrees*Math.PI/180, normal = Math.cos(theta), arc = uniforms.bay.value;
    // Limit the change of offshore distance to half a metre per metre.
    uniforms.straighten.value=straightenSpan(arc,width);
    const tangent = bankTangent(arc,width);
    uniforms.bankSlope.value=tangent;
    uniforms.incidence.value.set(Math.sin(theta)+normal*tangent,normal,.2+.8*clamp(spread/15,0,1));
    uniforms.sectionBands.value=sectionBandsFor(spot,Math.sin(theta)+normal*tangent,normal);
    const offset = crossing?.offset ?? offshoreDistance(section,uniforms.tide.value,h[0]);
    if (!fresh && !changed) {
      // The camera keeps its place in front of the break, which moves with the tide.
      const delta=offset-coast.position.z;
      // At rest the wave stays where it is in the picture, and the land dissolves into its new distance.
      if (!flight) nudge({x:Math.sin(bearing)*delta,z:-Math.cos(bearing)*delta});
    }
    uniforms.lateral.value=lateral;
    uniforms.reef.value.x-=lateral+coast.position.x;
    coast.position.x=-lateral;
    uniforms.reef.value.y += offset-coast.position.z;
    coast.position.z = offset;
    uniforms.bedFrame.value.set(Math.cos(bearing),Math.sin(bearing),29-offset,1/(survey.n*survey.cell_m));
    const crowd=cast ?? (day().light.includes(D.hours[S.hour]) ? day().crowd?.[spot.id]?.[S.hour] : null);
    overview.anchor(spot,offset,lateral);
    if ((fresh || changed) && !manual) {
      // Start a chosen break on its example set. Keep free flight continuous.
      uniforms.clock.value=0;
      if (flying && fresh && flight) {
        // The hour may have changed on the way. Move the landing place, not the camera.
        aim(homePose());
      } else home();
    }
    // Another day is framed anew. Under the dissolve the new view is simply there.
    if (!fresh && !changed && heading().home) {
      if (flight) aim(homePose());
      else if (outdated() && length) rest(homePose());
      else if (outdated()) aim(homePose());
    }
    setTrains(uniforms,section,offset,width,arc,h,period,uniforms.tide.value,smoothstep);
    // The wave in front of the camera stays the same wave.
    if (last && !changed) uniforms.clock.value=sameWave(uniforms.clock.value,last,{period,interval:uniforms.interval.value,plan:uniforms.setPlan.value});
    // Open on the wave when there is nothing to fly from.
    if ((S.mode==='still' || !open) && (fresh || changed) && !flying && !manual) { rest(homePose()); handover=1; overview.detail.value=1; }
    const k=uniforms.k.value, kh=k*Math.max(.2,h[0]/.78);
    uniforms.excursion.value = .5*h[0]/Math.tanh(kh);
    lineup=placeLineup(section,offset,width,arc,uniforms.tide.value,h[0],period,crowd,k,uniforms.excursion.value,altitude<-.83,lessonsAt(spot,h[0],lateral));
    // The feet and the wheels stand on the drawn ground, above roofs or below them.
    const {ground}=coast.geometry.userData, water=uniforms.tide.value;
    lineup.level=(x,z)=>ground(x+lateral,z-offset)-water;
    // Keep one stationary scale reference outside daylight, without
    // suggesting anyone is attempting a ride.
    if (altitude<-.83) {
      lineup.limit=0;
      lineup.others=[];
      lineup.bases.length=Math.min(1,lineup.bases.length);
      if (lineup.bases.length) lineup.bases[0].chase=0;
    } else planTrips(lineup,{access:survey.access?.[spot.id],offset,lateral,level:lineup.level,bend:x=>bendAt(arc,width,x),laneDepth});
    life.settle(survey.access?.[spot.id],{offset,lateral,level:lineup.level,crowd:crowd?.[0],crew:lineup.crew,paved:(x,z)=>!!coast.geometry.userData.paved?.(x+lateral,z-offset)});
    uniforms.wind.value = Math.min(1,h[1]/35);
    uniforms.alongshore.value = day().current?.[spot.id]?.[S.hour]?.[0] ?? day().breaker?.[spot.id]?.[S.hour]?.[1] ?? 0;
    const profiles=traceProfiles(section,offset,width,arc,uniforms.tide.value,h[0],uniforms.closing.value,profileHeight.image.data,profileRoller.image.data,edgeProfile.image.data,k);
    function* finishing() {
      yield* profiles;
      edgeProfile.needsUpdate=true;
      profileHeight.needsUpdate=profileRoller.needsUpdate=true;
      // In full screen the camera may be anywhere, but another hour starts on its set there too. Between the sets
      // stand the smaller waves, and whoever has just picked 1.3 m would look for it for minutes.
      const still=S.mode==='still', wide=S.mode==='full' && !S.overview && !flying && !flight && anew && !fresh && !changed;
      if ((still || wide) && !manual) {
        // A chosen beach, day or hour opens on its best ride. Who is on a wave already rides on in the new hour.
        // While a finger runs along the hours the water only changes. The ride follows when it rests.
        if (length===220 && !fresh && !changed && !flight) afterwards=setTimeout(()=>{
          if (S.overview || flight || beach?.spot!==spot || still && ridden()) return;
          hold(400);
          opens=uniforms.clock.value=bestWave();
          invalidate();
        },450);
        else {
          const start=wide || fresh || changed || flight || !ridden() ? bestWave() : uniforms.clock.value;
          uniforms.clock.value=start;
          if (flight) flight.landing=start;
        }
      }
      opens=uniforms.clock.value;
      if (!flying) return;
      // Above the map: hand everything to the graphics card before it is needed.
      for (const map of [bottom,uniforms.rockBed.value,edgeProfile,profileHeight,profileRoller,...texture ? [texture] : []]) { yield; renderer.initTexture(map); }
      yield;
      castGround();
      yield;
      ashore.plan(coast,photo===beach ? texture : null);
      yield;
      paddle(lineup);
      // Draw the land once where nobody sees it: the next picture starts by clearing this one.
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
    if (flying) chores.push(finishing());
    else complete(finishing());
    invalidate();
  }
  let asked, row, staged, latest;
  const scenery=(h, spot) => {
    latest={h,spot};
    if (cinema.on) return;
    // Fly to another beach when the camera sees one or the map. Another hour of the same beach stays there.
    const flying=open && visible && !S.overview && !manual && !reduce.matches && (S.mode==='still' ? !!beach : regional);
    if (flying && beach?.spot!==spot) return depart(h,spot);
    const back=flying && !!waiting;                    // on the way to another beach, and back again
    waiting=null;
    // The page asks more often than something changes.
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
  // The page puts off its own slow work while the camera is on its way.
  scenery.cinema=screening;
  scenery.flying=()=>!!flight && visible && !document.hidden;
  // Everything but the land is known already. Let the graphics driver compile it
  // while the land is built, which takes about as long.
  // Passes into pictures of their own go with their picture: the first picture would make them while the page waits.
  const offscreen=[[veil.mesh,null],...film.passes,...maps.parts,...riderParts,[casters,groundShadow.target],[swellCaster,swellShadow.target],[riders,riderShadow.target],[riders,riderView]];
  linked([scene,sky,...offscreen],()=>{});
  return scenery;
}
