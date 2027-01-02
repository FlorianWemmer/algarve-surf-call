// ---------- cinema ----------
// Films the coast for its own sake: one beach after another in good light and good surf, whatever the forecast says.
// A shot says where the camera is at a moment, in the frame of the scene: x along the beach, to the right when looking
// out to sea, y up from the water, z toward the beach. It knows nothing of the graphics card. ocean.js gives it the
// places of surfers, land and water (`set`) and takes the eye, the point it looks at, the lens and the roll.

// Height of the faces in metres and seconds between waves, as they suit each place. West and south coast take turns.
const reelPlaces=[['arrifana',1.9,13],['zavial-beach',1.9,13],['ponta-ruiva',2,13],['praia-da-rocha',1.5,12],['amado',1.8,12],['cordoama',1.9,13],
  ['arrifana-point',2.2,14],['bordeira',1.9,12],['beliche',2,14],['vale-figueira',1.8,13],['tonel',1.9,13],['castelejo',1.8,13]];
const reelLights=['gold','morning','day','low','morning','gold'];

// The day and hour with the wanted light: gold a hand above the horizon and over the sea, so that the riders stand dark
// before it, low just before it is gone, morning from behind the beach onto the faces. Clear or broken sky and a mean tide.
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

// Where the head of who stands sits over the middle of his board, in metres toward the nose (bodyOf in surfer.js,
// 1 Jan 2027: 1.27 m over the deck and .11 m to the side of his toes).
const reelHeads={short:-.16,body:-.16,mid:-.10,long:-.03,soft:-.01};
// The lean of a rider as drawTurn() in ocean.js draws him: the bank of his turn, and a quarter of the lean of the board
// against the face, which his ankles take up. `s.t` are seconds since the pop of the wave; without the line of the
// ride only the bank.
function reelLean(s,ride) {
  const line=ride?.turn?.line, points=line?.points, t=s.t;
  if (!points?.length || t==null) return s.bank ?? 0;
  const f=Math.min(Math.max(0,Math.min(t,line.time)/.05),points.length-1), i=Math.floor(f), j=Math.min(i+1,points.length-1);
  const lift=reelMix(points[i].lift,points[j].lift,f-i), pop=line.pop;
  const face=.34*Math.min(1,line.height/1.3)*Math.sin(Math.PI*Math.min(.92,Math.max(.08,lift)))*Math.sin(s.yaw)*reelEase(.6*pop,pop+.6,t)*(1-reelEase(0,.8,t-line.time));
  return s.bank+.25*face;
}
// How long the ride is worth filming. Where no section is left ahead, a rider stops getting along the wave and goes
// straight in on water that reads as flat (Ponta Ruiva: 12 of 15 seconds). The film leaves him a moment after he
// last got along it at a metre a second, not before he has ridden a second and a half.
function reelRidden(ride) {
  const line=ride.turn?.line, points=line?.points, step=.05, span=Math.round(.5/step);
  if (!points?.length) return ride.time;
  let last=0;
  for (let i=span;i<points.length;i++) if (Math.abs(points[i].x-points[i-span].x)>=.5) last=i*step;
  return Math.min(ride.time,Math.max(last+.6,(line.pop ?? 1)+1.5));
}

// Shots of the place: `u` runs from 0 to 1, `t` are seconds since the cut.
const reelViews={
  // In from the sea toward the cliffs, sinking, with the swell running under the drone.
  arrive:(set,side)=>{
    const {x,z}=set.middle;
    return {length:8,at:u=>({eye:[x+side*reelMix(95,38,u),reelMix(44,17,reelEase(0,1,u)),z-reelMix(210,105,u)],look:[x-side*12,reelMix(9,5,u),z+110],lens:44,air:1})};
  },
  // Along the line of the break, a little outside it, as a gull goes.
  along:(set,side)=>{
    const {x,z}=set.middle;
    return {length:8,at:u=>({eye:[x-side*reelMix(105,-15,u),reelMix(13,7.5,u),z-reelMix(34,24,u)],look:[x-side*reelMix(40,-85,u),1,z+reelMix(18,26,u)],lens:42,air:1})};
  },
  // From the clifftop along the coast, over the line-up, rising.
  cliff:(set,side)=>{
    const top=set.lookout(side);
    if (!top) return null;
    const {x,z}=set.middle, far=Math.hypot(top.x-x,top.z-z);
    return {length:8,at:u=>({eye:[top.x+side*5*(u-.5),top.y+reelMix(2.2,8,reelEase(0,1,u)),top.z],look:[x+side*reelMix(20,-10,u),2,z],lens:Math.min(46,Math.max(28,6400/far)),hand:.5})};
  },
  // Low in the water beside those who wait, the lens long, the swell lifting them one after the other. They sit in a
  // row along the beach: seen from inside and along that row, several stand one behind the other in a narrow picture,
  // the set coming in behind them. A little above the water, so that the swell between hides them only now and then.
  waiting:(set,side)=>{
    const {x,z}=set.pack;
    return {length:8,at:(u,t)=>{
      const turn=side*reelMix(1.30,1.20,u), far=reelMix(30,27,u);
      return {eye:[x+far*Math.sin(turn),1.55,z+far*Math.cos(turn)],look:[x-side*5,.5,z-2.5],lens:16,afloat:.55,hand:1};
    }};
  },
  // Down on the lines of foam, steep but not straight, which would show the grain of the water in rings round the eye.
  above:(set,side)=>{
    const {x,z}=set.middle;
    return {length:8,at:u=>({eye:[x+side*reelMix(-22,20,u),reelMix(62,48,u),z+reelMix(46,36,u)],look:[x+side*reelMix(-26,24,u),0,z+2],lens:40,roll:side*.16*(u-.5),air:.6})};
  },
  // From the inside, on the way to the beach, the long lens on the line-up with the sun behind it. From the sand, a
  // hundred metres and more away, a wave is a strip under the sky (phone: 4 % of the picture under half of it sky);
  // forty metres in front of the pack it fills a third of the picture. At a swimmer's height there the white water rolls
  // over the camera within three or four seconds, also when it backs off at 5 m/s, since beach breaks break all the way
  // in (the Mac's films of Zavial, 1 Jan 2027). So it hovers at 2.8 m, as from a drone or off a jet-ski, above the
  // foam, backs off toward the sand as fast as white water runs and looks at the breaking face: horizon in the upper third.
  shore:(set,side)=>{
    const beach=set.sand(side*34);
    if (!beach) return null;
    const {x,z}=set.pack, far=Math.hypot(beach.x-x,beach.z-z) || 1, toward=[(beach.x-x)/far,(beach.z-z)/far];
    return {length:8,at:u=>{
      const out=Math.min(far-20,reelMix(34,74,u)), aside=side*reelMix(6,2,u);
      return {eye:[x+out*toward[0]+aside,2.8,z+out*toward[1]],look:[x+side*reelMix(3,-3,u),1,z-3],lens:5.2,hand:.3};
    }};
  }
};

// Shots of one ride. `s` is the surfer at the moment: x, y, z of the board, `way` along the beach (1 or -1), `yaw`,
// `up`, `fore` and how far he stands (0 to 1). The same wave is cut together from several of them.
const reelRides={
  // A photographer in the water on the shoulder, pulled along before the surfer.
  water:(s,u)=>({eye:[s.calm.x+s.way*reelMix(8.2,6.2,u),1.0,s.calm.z+reelMix(5.4,4.4,u)],look:[s.calm.x-s.way*.4,s.calm.y+.75,s.calm.z],lens:40,afloat:.7,hand:1}),
  // A drone behind him, over the foam, sees the face he is riding toward. It looks only a little ahead of him: in a
  // narrow picture he stays whole, with more room before him than behind.
  chase:(s,u)=>({eye:[s.calm.x-s.way*reelMix(7.6,6.4,u),s.calm.y+reelMix(3.6,2.9,u),s.calm.z+reelMix(4.4,3.2,u)],look:[s.calm.x+s.way*2,s.calm.y+.5,s.calm.z-.4],lens:48,air:.6}),
  // A drone before him, over the flat water, flying backward.
  lead:(s,u)=>({eye:[s.calm.x+s.way*reelMix(13,10,u),s.calm.y+reelMix(2.8,2.2,u),s.calm.z+7.5],look:[s.calm.x-s.way*1.2,s.calm.y+.7,s.calm.z-.3],lens:30,air:.5}),
  // High above: the board draws its line on the face.
  over:(s,u)=>({eye:[s.calm.x+s.way*reelMix(5,1,u),s.calm.y+reelMix(19,14,u),s.calm.z+reelMix(13,10,u)],look:[s.calm.x+s.way*1.5,0,s.calm.z-.5],lens:40,roll:s.way*.10,air:.4}),
  // A camera on the nose of the board looks back at the surfer, the wave behind him.
  nose:(s,u)=>({eye:s.on(0,.30,1.12),look:s.on(0,reelMix(.42,.84,s.stands),-.25),lens:80,mount:1,roll:.55*s.bank,close:true}),
  // What he sees himself: the line ahead, the face and the lip on its side, his board below. The eye is just above and
  // before his head, which is not drawn for him, where it sits as drawn: to the side of his toes, lower when he lies,
  // further forward on a long board. It leans with his body, and the picture with it: the camera turns the other way
  // round than the board in ocean.js, so the roll is minus the lean.
  eyes:(s,u,ride)=>{
    const who=ride?.who ?? {}, m=who.goofy ? -1 : 1, up=s.stands, lean=reelLean(s,ride), c=Math.cos(lean), n=Math.sin(lean);
    const [a,b,f]=[reelMix(0,-.11*m,up),reelMix(.50,1.30,up)+.08,reelMix(.30,reelHeads[who.kind] ?? -.1,up)];
    const ahead=s.yaw+.95*(s.way*1.76-s.yaw)*up, at=s.on(a*c-b*n,a*n+b*c,f), forward=reelMix(.12,.18,up);
    const eye=[at[0]+forward*Math.sin(ahead),at[1],at[2]+forward*Math.cos(ahead)], down=reelMix(.14,.34,up)-.5*s.fore[1];
    return {eye,look:[eye[0]+4*Math.sin(ahead),eye[1]-4*down,eye[2]+4*Math.cos(ahead)],lens:90,mount:1,roll:-lean,close:true,blind:true};
  },
  // Afloat in the flat water where he will pass, the camera only turns after him.
  pass:(s,u,ride)=>{
    const {x,z}=ride.passing, far=Math.hypot(s.calm.x-x,s.calm.z-z);
    return {eye:[x,.9,z],look:[s.calm.x,s.calm.y+.7,s.calm.z],lens:Math.min(50,Math.max(15,480/far)),afloat:.6,hand:1};
  }
};
// Cuts within one ride: the shot and until which share of it. Every ride takes the next list, a short one without its middle.
const reelCuts=[[['lead',.36],['eyes',.68],['chase',1]],[['water',.42],['nose',.72],['over',1]],[['chase',.34],['nose',.60],['lead',1]],[['pass',.55],['eyes',1]],[['over',.34],['water',.70],['eyes',1]]];

// Waves run slower than they do, as in every surf film.
const reelPace=.58;

// The order of the shots at one beach: the place, a wave, its people or the place again, and on to the next beach after
// half a minute. Every round along the coast has other shots, other light and another wave.
const reelRound=turn=>turn+Math.floor(turn/reelPlaces.length);
function reelAt(set,turn) {
  turn=reelRound(turn);
  const side=turn%2 ? 1 : -1, views=[['arrive','waiting'],['along','shore'],['cliff','waiting'],['arrive','above'],['cliff','along']][turn%5];
  const shots=[], view=name=>{ const shot=reelViews[name](set,side); if (shot) shots.push({name,...shot,fade:1100}); };
  const wave=()=>{
    const k=set.rides.length>1 ? Math.floor(turn/reelPlaces.length)%2 : 0, ride=set.rides[k];
    if (!ride) return;
    // The film follows the ride only as long as there is a wave to ride: see reelRidden().
    const ridden=reelRidden(ride), falls=(ride.end==='fall' || ride.end==='off') && ridden>=ride.time;
    const list=reelCuts[2*turn%reelCuts.length], cuts=ridden<5.5 && list.length>2 ? [[list[0][0],.45],list[1+turn%2]].map(([name,until],i)=>[name,i ? 1 : until]) : list;
    // Nobody films a fall from the head of who falls, nor how he lies down again: the surfer's own view ends .3 s before
    // it. Only where that would leave it under a second and a half does the camera that leads him film the fall instead.
    const close=cuts.at(-1)[0]==='eyes' || cuts.at(-1)[0]==='nose', from=-2.2, before=ride.time-.3;
    const keep=falls && close && (1-(cuts.at(-2)?.[1] ?? 0))*(before-from)/reelPace>=1.5, to=keep ? before : ridden+(falls ? 1.4 : close ? .15 : .9);
    let last=0;
    for (const [name,until] of cuts) {
      const seen=falls && until===1 && close && !keep ? 'lead' : name, start=reelMix(from,to,last), end=reelMix(from,to,until);
      shots.push({name:seen,ride,start,length:(end-start)/reelPace,pace:reelPace,fade:last ? 0 : 700,shot:reelRides[seen]});
      last=until;
    }
  };
  view(views[0]); wave(); view(views[1]);
  return shots;
}

// The director. `stage` is what ocean.js lets it do: go to a beach, hold the last picture, draw the curtain, tell where
// a surfer and the water are. step() says for every picture where the camera is.
function direct(stage) {
  const {uniforms}=stage, clock=uniforms.clock, seeds=[1.3,4.1,7.7];
  let on=false, turn=0, set=null, shots=[], next=0, shot=null, age=0, dark=0, still=false, calmed=null, level=null;
  // Behind the curtain: the next beach is set up there, and it stays closed until its first pictures are complete.
  const curtain=.75;
  // A round without a single shot (no wave taken, no view that works there) goes on to the next beach, once round the
  // coast at most. If none has a shot the curtain stays closed: leaving the film opens it.
  function open() {
    for (let tried=1;;tried++) {
      const [id,height,period]=reelPlaces[turn%reelPlaces.length];
      set=stage.go(id,height,period,reelLights[reelRound(turn)%reelLights.length]);
      set.rides=still ? [] : stage.rides();
      shots=reelAt(set,turn);
      if (shots.length || tried>=reelPlaces.length) break;
      turn++;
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
  function cut() {
    const last=shot;
    shot=shots[next++];
    age=0;
    if (shot.fade && last) stage.hold(shot.fade);
    if (!shot.ride) wave();
    else if (shot.ride!==last?.ride) { clock.value=shot.ride.pops+shot.start; calmed=null; }
    level=null;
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
    } else view=shot.at(u,age);
    let {eye:[x,y,z],look,roll=0}=view;
    const water=stage.water(x,z);
    if (view.afloat) {
      // Head and arms of a swimmer give way a little later than the water, and never go under.
      if (water!=null) level=follow(level,water,dt,.22);
      y=Math.max(y+view.afloat*(level ?? 0),(water ?? 0)+.28);
    } else if (!view.mount && water!=null) y=Math.max(y,water+.9);
    y=Math.max(y,stage.ground(x,z)+.9);
    const shake=(view.hand ?? 0)*.0035*view.lens/40+(view.air ?? 0)*.0022+(view.mount ?? 0)*.006, rate=view.mount ? 2.2 : 1;
    const [pan,tilt,lean]=still ? [0,0,0] : seeds.map(s=>shake*reelDrift(rate*age,s+next));
    return {eye:[x,y,z],look,up:view.up ?? [0,1,0],lens:view.lens,roll:roll+lean,pan,tilt,close:!!view.close,blind:view.blind ? shot.ride.who : null,shot,ride:shot.ride ?? null};
  }
  return {
    get on() { return on; },
    // Behind the closed curtain the water waits for the first shot.
    get pace() { return dark<0 ? 0 : shot?.pace ?? 1; },
    start(id,quiet) {
      const known=reelPlaces.findIndex(p=>p[0]===id);
      on=true; still=quiet; turn=Math.max(0,known); dark=curtain; shot=null;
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
