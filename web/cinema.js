// ---------- cinema ----------
// Films the coast: one beach after another in good light and good surf, whatever the forecast says.
// A shot says where the camera is at a moment, in the frame of the scene: x along the beach, to the right when looking
// out to sea, y up from the water, z toward the beach. ocean.js tells it where surfers, land and water are and takes the
// eye, the point it looks at, the lens in degrees and the roll.

// Height of the faces in metres and seconds between waves, as they suit each place. West and south coast take turns.
const reelPlaces=[['arrifana',1.9,13],['zavial-beach',1.9,13],['ponta-ruiva',2,13],['praia-da-rocha',1.5,12],['amado',1.8,12],['cordoama',1.9,13],
  ['arrifana-point',2.2,14],['bordeira',1.9,12],['beliche',2,14],['vale-figueira',1.8,13],['tonel',1.9,13],['castelejo',1.8,13]];
const reelLights=['gold','morning','day','low','morning','gold'];

// The day and hour with the wanted light, under a clear or broken sky and at a mean tide. Per light: altitude of the sun
// from and to, and whether it stands over the sea (1), so that the riders are dark before it, or over the land (-1).
function reelHour(days,hours,spot,light) {
  const [from,to,over]={low:[1,6,1],gold:[6,17,1],morning:[9,24,-1],day:[17,70,.3]}[light];
  let best=null;
  days.forEach((day,d)=>hours.forEach((_,h)=>{
    const [azimuth,altitude]=day.solar?.[spot.id]?.[h] ?? [], sky=day.sky?.[spot.id]?.[h], angle=day.incidence?.[spot.id]?.[h]?.[0], tide=day.sea?.[h];
    if (altitude==null || angle==null || tide==null || altitude<1) return;
    const off=Math.max(0,from-altitude,altitude-to), seaward=Math.cos((azimuth-spot.facing)*Math.PI/180);
    const score=-.5*off-(sky>2 ? 4 : sky==null ? 1 : .3*Math.abs(sky-1))+.9*over*seaward-.025*Math.abs(angle)-1.1*Math.abs(tide-.1);
    if (!best || score>best.score) best={score,day:d,hour:h};
  }));
  return best;
}

const reelEase=(a,b,t)=>{ const u=Math.min(1,Math.max(0,(t-a)/(b-a))); return u*u*(3-2*u); };
const reelMix=(a,b,t)=>a+(b-a)*t;
// A hand that holds the camera, or the air under a drone: never quite still, never in a rhythm.
const reelDrift=(t,seed)=>.55*Math.sin(.71*t+seed)+.3*Math.sin(1.37*t+2.1*seed)+.15*Math.sin(2.9*t+.7*seed);

// Where the head of who stands sits over the middle of his board, in metres toward the nose (bodyOf() in surfer.js).
const reelHeads={short:-.16,body:-.16,mid:-.10,long:-.03,soft:-.01};
// The lean of a rider as drawTurn() in ocean.js draws him: the bank of his turn and a quarter of the lean of the board
// against the face. `s.t` are seconds since the pop of the wave; without the line of the ride only the bank.
function reelLean(s,ride) {
  const line=ride?.turn?.line, points=line?.points, t=s.t;
  if (!points?.length || t==null) return s.bank ?? 0;
  const f=Math.min(Math.max(0,Math.min(t,line.time)/.05),points.length-1), i=Math.floor(f), j=Math.min(i+1,points.length-1);
  const lift=reelMix(points[i].lift,points[j].lift,f-i), pop=line.pop;
  const face=.34*Math.min(1,line.height/1.3)*Math.sin(Math.PI*Math.min(.92,Math.max(.08,lift)))*Math.sin(s.yaw)*reelEase(.6*pop,pop+.6,t)*(1-reelEase(0,.8,t-line.time));
  return s.bank+.25*face;
}

// Shots of the place, eight seconds each: `u` runs from 0 to 1, `t` are seconds since the cut.
// hand, air, afloat: how much the camera shakes in a hand or the air and goes with the water.
const reelViews={
  // In from the sea toward the cliffs, sinking, with the swell running under the drone.
  arrive:({middle:{x,z}},side)=>u=>({eye:[x+side*reelMix(95,38,u),reelMix(44,17,reelEase(0,1,u)),z-reelMix(210,105,u)],look:[x-side*12,reelMix(9,5,u),z+110],lens:44,air:1}),
  // Along the line of the break, a little outside it, as a gull goes.
  along:({middle:{x,z}},side)=>u=>({eye:[x-side*reelMix(105,-15,u),reelMix(13,7.5,u),z-reelMix(34,24,u)],look:[x-side*reelMix(40,-85,u),1,z+reelMix(18,26,u)],lens:42,air:1}),
  // From the clifftop along the coast, over the line-up, rising.
  cliff:({middle:{x,z},lookout},side)=>{
    const top=lookout(side), far=top && Math.hypot(top.x-x,top.z-z);
    return top && (u=>({eye:[top.x+side*5*(u-.5),top.y+reelMix(2.2,8,reelEase(0,1,u)),top.z],look:[x+side*reelMix(20,-10,u),2,z],lens:Math.min(46,Math.max(28,6400/far)),hand:.5}));
  },
  // Low in the water beside those who wait, who sit in a row along the beach: from inside, where most of them stand one
  // behind the other. The camera floats as they do. The wave comes in behind them and has not reached it when the shot ends.
  waiting:({pack,seats},side)=>{
    const {eye:[x,z],way}=reelAlong(pack,seats ?? [[pack.x,pack.z]],side);
    const at=u=>({eye:[x+3*u*Math.sin(way),1.25,z+3*u*Math.cos(way)],look:[x+30*Math.sin(way),.5,z+30*Math.cos(way)],lens:19,afloat:1,hand:1});
    return Object.assign(at,{ahead:[x,z]});
  },
  // Down on the lines of foam, steep but not straight, which would show the grain of the water in rings round the eye.
  above:({middle:{x,z}},side)=>u=>({eye:[x+side*reelMix(-22,20,u),reelMix(62,48,u),z+reelMix(46,36,u)],look:[x+side*reelMix(-26,24,u),0,z+2],lens:40,roll:side*.16*(u-.5),air:.6}),
  // From inside on the line-up with the sun behind it, high enough to see those who wait over the swell before them.
  shore:({pack:{x,z},sand},side)=>{
    const beach=sand(side*34);
    if (!beach) return null;
    const far=Math.hypot(beach.x-x,beach.z-z) || 1, toward=[(beach.x-x)/far,(beach.z-z)/far];
    return u=>{
      const out=Math.min(far-20,reelMix(42,60,u)), aside=side*reelMix(6,2,u);
      return {eye:[x+out*toward[0]+aside,reelMix(7,9,u),z+out*toward[1]],look:[x+side*reelMix(3,-3,u),1,z-3],lens:18,hand:.3};
    };
  }
};

// Shots of one ride. `s` is the surfer at the moment: x, y, z of the board, `way` along the beach (1 or -1), `yaw`,
// `up`, `fore` and how far he stands (0 to 1). The same wave is cut together from several of them.
const reelRides={
  // A photographer in the water on the shoulder, pulled along before the surfer.
  water:(s,u)=>({eye:[s.calm.x+s.way*reelMix(8.2,6.2,u),1.0,s.calm.z+reelMix(5.4,4.4,u)],look:[s.calm.x-s.way*.4,s.calm.y+.75,s.calm.z],lens:40,afloat:.7,hand:1}),
  // A drone behind him, over the foam, sees the face he is riding toward and only a little ahead of him: in a narrow
  // picture he stays whole.
  chase:(s,u)=>({eye:[s.calm.x-s.way*reelMix(7.6,6.4,u),s.calm.y+reelMix(3.6,2.9,u),s.calm.z+reelMix(4.4,3.2,u)],look:[s.calm.x+s.way*2,s.calm.y+.5,s.calm.z-.4],lens:48,air:.6}),
  // A drone before him, over the flat water, flying backward.
  lead:(s,u)=>({eye:[s.calm.x+s.way*reelMix(13,10,u),s.calm.y+reelMix(2.8,2.2,u),s.calm.z+7.5],look:[s.calm.x-s.way*1.2,s.calm.y+.7,s.calm.z-.3],lens:30,air:.5}),
  // High above: the board draws its line on the face.
  over:(s,u)=>({eye:[s.calm.x+s.way*reelMix(5,1,u),s.calm.y+reelMix(19,14,u),s.calm.z+reelMix(13,10,u)],look:[s.calm.x+s.way*1.5,0,s.calm.z-.5],lens:40,roll:s.way*.10,air:.4}),
  // A camera on an arm at the nose, out on the side of the beach, looks back at the surfer, the wave behind him. Over the
  // nose itself the white deck would fill a fifth of a narrow picture.
  nose:s=>({eye:s.on(-.9*s.way,.6,1.5),look:s.on(0,reelMix(.42,.80,s.stands),-.3),lens:66,mount:1,roll:.2*s.bank,close:true}),
  // What he sees himself. The eye is just above and before his head, which is not drawn for him: to the side of his toes,
  // lower when he lies, further forward on a long board. His body leans, his head stays nearly level: .15 of the
  // lean, and minus, as the camera turns the other way round than the board in ocean.js.
  eyes:(s,u,ride)=>{
    const who=ride?.who ?? {}, m=who.goofy ? -1 : 1, up=s.stands, lean=reelLean(s,ride), c=Math.cos(lean), n=Math.sin(lean);
    const [a,b,f]=[reelMix(0,-.11*m,up),reelMix(.50,1.30,up)+.08,reelMix(.30,reelHeads[who.kind] ?? -.1,up)];
    const ahead=s.yaw+.95*(s.way*1.76-s.yaw)*up, at=s.on(a*c-b*n,a*n+b*c,f), forward=reelMix(.12,.18,up);
    const eye=[at[0]+forward*Math.sin(ahead),at[1],at[2]+forward*Math.cos(ahead)], down=reelMix(.14,.34,up)-.5*s.fore[1];
    return {eye,look:[eye[0]+4*Math.sin(ahead),eye[1]-4*down,eye[2]+4*Math.cos(ahead)],lens:90,mount:1,roll:-.15*lean,close:true,blind:true};
  },
  // Afloat in the flat water where he will pass, the camera only turns after him.
  pass:(s,u,{passing:{x,z}})=>({eye:[x,.9,z],look:[s.calm.x,s.calm.y+.7,s.calm.z],lens:Math.min(50,Math.max(15,480/Math.hypot(s.calm.x-x,s.calm.z-z))),afloat:.6,hand:1})
};
// Shots of a wave that throws, whoever is on it. `x` is where the lip falls at the moment, `z` the crest there, `tall` its
// face in metres, `way` the side it peels to, `ahead` the crest where the camera is. Both look from the open shoulder back
// into the tube, which lies about a wave's height behind the falling lip.
const reelBarrels={
  // A photographer on a ski before the face goes along with the lip.
  barrel:({way})=>(u,{x,z,tall,ahead})=>({eye:[x+way*reelMix(10,8,u),1.1,Math.max(z+reelMix(5.5,4.5,u),ahead+5)],look:[x-way*tall,.45*tall,z+.6],lens:38,afloat:.8,hand:1}),
  // From a boat in the channel with a long lens. It lies where the peel leads and where the wave stands when the shot ends.
  channel:({way,end})=>{
    const eye=[end.x+way*20,2.6,Math.max(end.z+10,end.ahead+6)];
    return (u,{x,z,tall})=>({eye,look:[x-way*tall,.45*tall,z+.6],lens:16,afloat:.5,hand:1});
  }
};
// Where a wave peels: the longest stretch of its crest where the lip falls from place to place, at 4 to 22 m/s. Faster
// than that the whole wall comes down at once. `front` tells when the lip falls, every 3 m along the crest.
function reelPeel({wave,front}) {
  let best=null;
  for (const way of [1,-1]) {
    let run=[];
    const ends=()=>{
      const from=run[0]?.time, to=run.at(-1)?.time, height=Math.max(0,...run.map(f=>f.height)), score=height*Math.min(3,to-from);
      if (run.length>2 && to-from>.8 && !(best?.score>=score)) best={wave,way,points:run,height,score,from,to};
      run=[];
    };
    for (const f of way>0 ? front : [...front].reverse()) {
      const last=run.at(-1), step=last && (f.time-last.time)/Math.abs(f.x-last.x);
      if (last && !(Math.abs(f.x-last.x)<4 && step>1/22 && step<1/4)) ends();
      run.push(f);
    }
    ends();
  }
  return best;
}
// Where the lip falls at a moment, evened out over a second. Before the first throw and after the last it goes on as fast.
function reelFalls({points,way,from,to},time) {
  const pace=Math.abs(points.at(-1).x-points[0].x)/(to-from), at=t=>{
    if (t<=from) return points[0].x-way*pace*(from-t);
    const i=points.findIndex(f=>f.time>=t);
    return i<0 ? points.at(-1).x+way*pace*(t-to) : reelMix(points[i-1].x,points[i].x,(t-points[i-1].time)/(points[i].time-points[i-1].time));
  };
  return [-.5,-.25,0,.25,.5].reduce((sum,d)=>sum+at(time+d)/5,0);
}
// Where along the beach a surfer is, t seconds after the pop.
function reelPlace({turn:{x0,line:{points}}},t) {
  return x0-points[0].x+points[Math.min(points.length-1,Math.round(t/.05))].x;
}
// How long a ride is worth filming: until the face before the surfer has sunk to half its height or broken.
function reelWorth(ride,crest) {
  const {turn,pops,time,way}=ride, face=[];
  for (let t=0;t<=time;t+=.1) { const {height,white}=crest(reelPlace(ride,t)+3*way,pops+t,turn.wave); face.push(white>.5 ? 0 : height); }
  const half=.5*Math.max(...face), last=face.findLastIndex(h=>h>=half)/10;
  return last>time-.5 ? time : Math.max(last,Math.min(time,(turn.line.pop ?? 1)+1.5));
}
// From when to when of a ride, in seconds since the pop, the lip falls at most 9 m behind the surfer. Null for under half a second.
function reelLip(ride,front) {
  const {pops,time,way}=ride;
  let from=null, to=null;
  for (let t=0;t<=time;t+=.1) {
    const x=reelPlace(ride,t);
    if (front.some(f=>{ const gap=(x-f.x)*way; return gap>.5 && gap<9 && Math.abs(pops+t-f.time)<.45; })) { from??=t; to=t; }
  }
  return from==null || to-from<.5 ? null : [from,to];
}
// The two rides to film, a lip behind the surfer before all else, and the other waves that peel best.
function reelWaves(stage) {
  const rides=stage.rides(), throwing=stage.throwing(rides.map(r=>r.turn.wave)), fronts=new Map(throwing.map(w=>[w.wave,w.front]));
  const all=rides.map(ride=>{ const lip=reelLip(ride,fronts.get(ride.turn.wave) ?? []); return {...ride,lip,worth:reelWorth(ride,stage.crest),score:ride.score+(lip ? 8*Math.min(1,(lip[1]-lip[0])/1.5) : 0)}; }).sort((a,b)=>b.score-a.score);
  const [first]=all, second=all.find(r=>r.who!==first.who && Math.abs(r.pops-first.pops)>20), two=[first,second].filter(Boolean);
  return {rides:two,barrels:throwing.filter(w=>!two.some(r=>r.turn.wave===w.wave)).map(reelPeel).filter(Boolean).sort((a,b)=>b.score-a.score).slice(0,4)};
}
// A place 29 m from those who wait, inside of them, and the way to look from there so that the most of them are within
// the 6 degrees to each side that a narrow picture shows.
function reelAlong({x,z},seats,side) {
  let best=null;
  for (let turn=.95;turn<1.56;turn+=.05) for (const hand of [side,-side]) {
    const eye=[x+29*Math.sin(hand*turn),z+29*Math.cos(turn)], seen=seats.map(([u,v])=>({way:Math.atan2(u-eye[0],v-eye[1]),far:Math.hypot(u-eye[0],v-eye[1])}));
    if (seen.some(s=>s.far<12)) continue;
    for (const {way} of seen) {
      const inside=seen.filter(s=>s.far<60 && Math.abs(Math.atan2(Math.sin(s.way-way-.09),Math.cos(s.way-way-.09)))<.1), score=inside.length+(hand===side ? .5 : 0)-.3*Math.abs(turn-1.25);
      if (!best || score>best.score) best={score,eye,way:way+.09};
    }
  }
  return best ?? {eye:[x+side*28,z+9],way:Math.atan2(-side*28,-9)};
}
// The view before the wave and the one after it, by turns.
const reelFrames=[['arrive','waiting'],['along','shore'],['cliff','waiting'],['arrive','above'],['cliff','along']];
// The order of the shots at one beach: the place, a wave, its people or the place again, and on to the next beach after
// half a minute. Every round along the coast has other shots, other light and another wave.
const reelRound=turn=>turn+Math.floor(turn/reelPlaces.length);
const reelWord=name=>new URLSearchParams(globalThis.location?.hash.split('?')[1]).get(name);
function reelAt(set,turn) {
  turn=reelRound(turn);
  const side=turn%2 ? 1 : -1, [before,after]=reelFrames[turn%5].map(name=>({name,length:name==='shore' ? 4.5 : 8,fade:1100,at:reelViews[name](set,side)})).map(shot=>shot.at ? [shot] : []);
  const ride=set.rides[set.rides.length>1 ? Math.floor(turn/reelPlaces.length)%2 : 0];
  // Where the film has no ride before a lip it shows a wave that throws by itself, and two where it has no ride at all.
  const barrels=ride?.lip ? [] : (set.barrels ?? []).slice(0,ride ? 1 : 2);
  const empty=barrels.flatMap((peel,i)=>reelBarrel(set,peel,['channel','barrel'][(turn+i)%2]));
  const ridden=ride ? reelRide(ride,turn) : [], other=set.rides.find(r=>r!==ride);
  // A short ride is followed by the other one, if that lasts. The camera on the arm comes once.
  if (ride && ridden.reduce((sum,s)=>sum+s.length,0)<8 && (other?.worth ?? 0)>3.5) ridden.push(...reelRide(other,turn+1,!ridden.some(s=>s.name==='nose')));
  if (reelWord('ride') && (ride || empty.length)) return [...empty,...ride ? reelRide(ride,turn) : []];
  return [...before,...empty,...ridden,...after];
}
// From a second and a half before the lip first falls until it has run for three.
function reelBarrel(set,peel,name) {
  const from=peel.from-1.5, to=Math.min(peel.to,peel.from+3.2)+.6, crest=(x,time)=>set.crest(x,time,peel.wave).z;
  const place=time=>{ const x=reelFalls(peel,time); return {x,z:crest(x,time),ahead:crest(x+peel.way*(name==='channel' ? 20 : 9),time),tall:peel.height}; };
  const shot=reelBarrels[name]({way:peel.way,end:place(to)});
  return [{name,wave:peel.wave,clock:from,length:to-from,fade:700,at:(u,time)=>shot(u,place(time))}];
}
// Seconds from the cut to the pop: the last strokes.
const reelStart=-1.8;
// A ride told as one story: from outside, the surfer's face from the arm on his board, from outside again. The arm comes
// where the lip has just fallen behind him, or as soon as he stands, and only if he stands long enough for it: `nose` false
// leaves it out. Gives each camera and the second since the pop at which it ends, none under 1.8 s.
function reelStory({lip,turn:taken,worth,time,end},turn,nose) {
  const least=1.8, last=worth ?? time, falls=last===time && (end==='fall' || end==='off'), stood=(taken?.line.pop ?? .8)+.6;
  // How long there is something to see from outside, and from a camera on the board: nobody films a fall from there.
  const out=last+(falls ? 1.4 : .9), aboard=last+(falls ? -.3 : .15);
  const facing=lip ? ['water','pass','lead'] : ['lead','water','chase','pass'], [a,b]=[0,1].map(i=>facing[(turn+i)%facing.length]), [c,d]=(a==='lead' || a==='chase' ? [['eyes','over'],['over','eyes']] : [['chase','lead'],['lead','eyes']])[(turn>>1)%2];
  // Where no other camera follows, the first is one that goes along with him.
  const alone=a==='lead' || a==='chase' ? [a,b] : ['lead',a];
  const outside=(from,to,[x,y])=>to-from>5 ? [[x,(from+to)/2],[y,to]] : [[x,to]];
  // What follows at a moment until the end. The surfer's own view ends before a fall, or another camera films it.
  const rest=from=>outside(from,out,[c,d]).map(([name,to],i,all)=>name!=='eyes' || i<all.length-1 ? [name,to] : aboard-(i ? all[0][1] : from)>=least ? [name,aboard] : [a==='lead' ? 'over' : 'lead',to]);
  const before=lip ? Math.max(stood,lip[1]+.3) : stood;
  for (const at of nose ? [...new Set([before,stood])] : []) {
    if (out-at>=2*least) { const to=at+Math.min(2.5,out-least-at); return [...outside(reelStart,at,[a,b]),['nose',to],...rest(to)]; }
    if (aboard-at>=least) return [...outside(reelStart,at,alone),['nose',aboard]];
  }
  return out-before>=least ? [...outside(reelStart,before,[a,b]),...rest(before)] : outside(reelStart,out,alone);
}
function reelRide(ride,turn,nose=true) {
  let start=reelStart;
  return reelStory(ride,turn,nose).map(([name,end],i)=>{
    const shot={name,ride,start,length:end-start,fade:i ? 0 : 700,shot:reelRides[name]};
    start=end;
    return shot;
  });
}

// The director. `stage` is what ocean.js lets it do: go to a beach, hold the last picture, draw the curtain, tell where
// a surfer and the water are. step() says for every picture where the camera is.
function direct(stage) {
  const {uniforms}=stage, clock=uniforms.clock, seeds=[1.3,4.1,7.7];
  let took=0; const now_=()=>new Event('x').timeStamp, timed=stage=>{ const rides=stage.rides(), t=now_(); stage.rides2(); const a=now_(), w=reelWaves({...stage,rides:()=>rides}); took=[a-t,now_()-a]; return w; };
  let on=false, turn=0, set=null, last=null, surveyed=false, shots=[], next=0, shot=null, age=0, dark=0, still=false, calmed=null, level=null, rise=null;
  // Behind the curtain: the next beach is set up there, and it stays closed until its first pictures are complete.
  const curtain=.75;
  // A round without a single shot goes on to the next beach, once round the coast at most. If none has a shot the
  // curtain stays closed: leaving the film opens it.
  function open() {
    // Measurement only: survey=N sets up the first N rounds and tells their rides.
    for (let k=0, n=+(reelWord('survey') ?? 0);k<n && !surveyed;k++) { const [id,height,period]=reelPlaces[k%reelPlaces.length]; stage.go(id,height,period,reelLights[reelRound(k)%reelLights.length]); Object.assign(set ??= {},timed(stage)); stage.note({rides:set.rides.map(r=>[r.turn.wave,r.lip,+r.score.toFixed(1),+r.time.toFixed(2),+r.worth.toFixed(2)]),barrels:set.barrels.map(b=>[b.wave,b.way,+b.height.toFixed(2),+(b.to-b.from).toFixed(2),b.points[0].x,b.points.at(-1).x]),ms:took}); }
    surveyed=true;
    for (let tried=1;;tried++) {
      const [id,height,period]=reelPlaces[turn%reelPlaces.length];
      set=stage.go(id,height,period,reelLights[reelRound(turn)%reelLights.length]);
      Object.assign(set,{crest:stage.crest},still ? {rides:[],barrels:[]} : timed(stage));
      if (!still) stage.note({rides:set.rides.map(r=>[r.turn.wave,r.lip,+r.score.toFixed(1),+r.time.toFixed(2),+r.worth.toFixed(2)]),barrels:set.barrels.map(b=>[b.wave,b.way,+b.height.toFixed(2),+(b.to-b.from).toFixed(2),b.points[0].x,b.points.at(-1).x]),ms:took});
      shots=reelAt(set,turn);
      if (shots.length || tried>=reelPlaces.length) break;
      turn++;
    }
    for (const shot of shots) {
      if (shot.at?.ahead) shot.clock=before(...shot.at.ahead,shot.length+1.5);
      { const t=new Event('x').timeStamp; shot.aside=still ? [0,0] : aside(shot); stage.step?.([shot.name,shot.aside.map(v=>+v.toFixed(2)),+(new Event('x').timeStamp-t).toFixed(1)]); }
    }
    next=0; shot=null;
    if (!shots.length) { dark=Infinity; return; }
    dark=-1;
    cut();
    stage.announce(set.name);
  }
  // Something has to happen on the water. Between the sets a shot begins with the next wave that somebody takes.
  function wave() {
    const soon=set.rides.some(r=>clock.value>r.pops-7 && clock.value<r.pops+1);
    if (!soon) clock.value=set.rides.length ? set.rides[next%set.rides.length].pops-4 : stage.nextWave();
  }
  // The clock so many seconds before the next big wave stands at a place.
  function before(x,z,seconds) {
    const period=2*Math.PI/uniforms.omega.value, wave=set.rides[0]?.turn.wave ?? Math.round(stage.nextWave()/period);
    let time=wave*period-10;
    while (time<wave*period+20 && stage.crest(x,time,wave).z<z) time+=.25;
    return time-seconds;
  }
  // A low camera keeps 3 m from everybody in the water, for the whole shot and with the smallest step that does: along the
  // beach or toward it, away from the wave.
  function aside({ride,start,clock:at,at:place,shot:film,length}) {
    const from=ride ? ride.pops+start : at, path=[];
    if (from==null) return [0,0];
    for (let s=0;s<=length;s+=.5) {
      const surfer=ride && stage.surfer(ride,start+s,true), {eye,close}=ride ? film({...surfer,t:start+s,calm:{...surfer.calm,y:0}},s/length,ride) : place(s/length,from+s);
      if (close || eye[1]>4) return [0,0];
      path.push(stage.people(from+s).map(p=>p && [p[0]-eye[0],p[1]-eye[2]]));
    }
    // The nearest that anybody comes between two looks half a second apart.
    const ways=path.slice(1).flatMap((now,i)=>now.map((p,j)=>p && path[i][j] && [path[i][j],p]).filter(Boolean));
    const gap=([x,z])=>ways.reduce((least,[[a,b],[c,d]])=>{ const u=Math.min(1,Math.max(0,((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2 || 1))); return Math.min(least,Math.hypot(a+u*(c-a)-x,b+u*(d-b)-z)); },99);
    let best=[0,0], most=gap(best);
    for (let far=1;far<=7;far++) for (const turn of [0,1,.25,.75,.5]) {
      if (most>=3) return best;
      const step=[far*Math.cos(Math.PI*turn),far*Math.sin(Math.PI*turn)], free=gap(step);
      if (free>most) { best=step; most=free; }
    }
    return best;
  }
  function cut() {
    const last=shot;
    shot=shots[next++];
    age=0;
    if (shot.fade && last) stage.hold(shot.fade);
    if (shot.clock!=null) clock.value=shot.clock;
    else if (!shot.ride) wave();
    else if (shot.ride!==last?.ride) { clock.value=shot.ride.pops+shot.start; calmed=null; }
    level=rise=null;
    if (next===2) stage.prepare(reelPlaces[(turn+1)%reelPlaces.length][0]);
  }
  // Water and boards answer a picture later than they are asked. Follow them softly, and at once after a cut.
  const follow=(from,to,dt,time)=>from==null ? to : from+(to-from)*(1-Math.exp(-dt/time));
  function frame(dt) {
    const u=still ? .5 : Math.min(1,age/shot.length), now=clock.value;
    let view;
    if (shot.ride) {
      const t=now-shot.ride.pops, surfer=stage.surfer(shot.ride,t);
      if (surfer.y!=null) calmed=follow(calmed,surfer.y,dt,.45);
      view=shot.shot({...surfer,t,calm:{...surfer.calm,y:calmed ?? 0}},u,shot.ride);
    } else view=shot.at(u,now);
    const {eye,look,lens,roll=0,hand=0,air=0,mount=0,afloat,close=false,blind}=view, height=eye[1], x=eye[0]+shot.aside[0], z=eye[2]+shot.aside[1], water=stage.water(x,z);
    let y=height;
    if (afloat) {
      // Head and arms of a swimmer give way a little later than the water.
      if (water!=null) level=follow(level,water,dt,.22);
      y+=afloat*(level ?? 0);
    }
    // Never under water, and softly up until the subject shows over every wave before it.
    if (water!=null) {
      const hidden=(blind ? [] : [.2,.4,.6]).map(f=>((stage.water(reelMix(x,look[0],f),reelMix(z,look[2],f)) ?? -9)+.3-f*look[1])/(1-f)-y);
      rise=follow(rise,Math.max(0,...hidden),dt,.7);
      y=Math.max(y+rise,water+(afloat || mount ? .55 : .9));
    }
    y=Math.max(y,stage.ground(x,z)+.9);
    const shake=hand*.0035*lens/40+air*.0022+mount*.006, rate=mount ? 2.2 : 1;
    const [pan,tilt,lean]=seeds.map(s=>still ? 0 : shake*reelDrift(rate*age,s+next));
    last={name:shot.name,t:shot.ride ? now-shot.ride.pops : age,u,look,water,hidden:water==null ? null : rise,surfer:shot.ride ? stage.surfer(shot.ride,now-shot.ride.pops) : null,who:shot.ride?.who,wave:shot.ride?.turn?.wave ?? shot.wave};
    return {eye:[x,y,z],look,lens,roll:roll+lean,pan,tilt,close,blind:blind ? shot.ride.who : null,shot:dark<0 ? null : shot};
  }
  return {
    get on() { return on; },
    get last() { return last; },
    // Behind the closed curtain the water waits for the first shot.
    get pace() { return dark<0 ? 0 : 1; },
    start(id,quiet) {
      const known=reelPlaces.findIndex(p=>p[0]===id);
      on=true; still=quiet; turn=+(reelWord('turn') ?? Math.max(0,known)); dark=curtain; shot=null;
      stage.curtain(true);
    },
    stop() { on=false; shot=null; set=null; stage.curtain(false); stage.announce(''); },
    // `dt` seconds of the viewer since the last picture.
    step(dt) {
      if (dark>0) {
        dark-=dt;
        if (dark<=0) open();
        if (!shot) return null;
      } else if (dark<0) {
        // The clock of the first shot starts with the light.
        age=0;
        if (stage.settled()) { dark=0; stage.curtain(false); }
      }
      age+=dt;
      const ends=shot.length-(next===shots.length ? curtain : 0);
      if (age>=ends && !dark) {
        if (next<shots.length) cut();
        else { turn++; dark=curtain; stage.curtain(true); }
      }
      return frame(dt);
    }
  };
}
export {direct, reelHour};
