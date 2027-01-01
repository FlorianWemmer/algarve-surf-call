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
  // Low in the water beside those who wait, the lens long, the swell lifting them one after the other.
  waiting:(set,side)=>{
    const {x,z}=set.pack;
    return {length:8,at:(u,t)=>{
      const turn=side*reelMix(.55,.95,u), far=15;
      return {eye:[x+far*Math.sin(turn),1.05,z+far*Math.cos(turn)],look:[x,1.05,z],lens:30,afloat:.55,hand:1};
    }};
  },
  // Down on the lines of foam, steep but not straight, which would show the grain of the water in rings round the eye.
  above:(set,side)=>{
    const {x,z}=set.middle;
    return {length:8,at:u=>({eye:[x+side*reelMix(-22,20,u),reelMix(62,48,u),z+reelMix(46,36,u)],look:[x+side*reelMix(-26,24,u),0,z+2],lens:40,roll:side*.16*(u-.5),air:.6})};
  },
  // Feet in the wash, the long lens on the line-up with the sun behind it.
  shore:(set,side)=>{
    const beach=set.sand(side*34);
    if (!beach) return null;
    const {x,z}=set.pack, lens=Math.min(18,Math.max(8,1500/Math.hypot(beach.x-x,beach.z-z)));
    return {length:8,at:u=>({eye:[beach.x+side*reelMix(0,-5,u),beach.y+1.25,beach.z],look:[x+side*reelMix(4,-4,u),1.6,z-6],lens,hand:.35})};
  }
};

// Shots of one ride. `s` is the surfer at the moment: x, y, z of the board, `way` along the beach (1 or -1), `yaw`,
// `up`, `fore` and how far he stands (0 to 1). The same wave is cut together from several of them.
const reelRides={
  // A photographer in the water on the shoulder, pulled along before the surfer.
  water:(s,u)=>({eye:[s.calm.x+s.way*reelMix(8.2,6.2,u),1.0,s.calm.z+reelMix(5.4,4.4,u)],look:[s.calm.x-s.way*.4,s.calm.y+.75,s.calm.z],lens:40,afloat:.7,hand:1}),
  // A drone behind him, over the foam, sees the face he is riding toward.
  chase:(s,u)=>({eye:[s.calm.x-s.way*reelMix(7.6,6.4,u),s.calm.y+reelMix(3.6,2.9,u),s.calm.z+reelMix(4.4,3.2,u)],look:[s.calm.x+s.way*4.5,s.calm.y+.5,s.calm.z-.4],lens:48,air:.6}),
  // A drone before him, over the flat water, flying backward.
  lead:(s,u)=>({eye:[s.calm.x+s.way*reelMix(13,10,u),s.calm.y+reelMix(2.8,2.2,u),s.calm.z+7.5],look:[s.calm.x-s.way*1.2,s.calm.y+.7,s.calm.z-.3],lens:30,air:.5}),
  // High above: the board draws its line on the face.
  over:(s,u)=>({eye:[s.calm.x+s.way*reelMix(5,1,u),s.calm.y+reelMix(19,14,u),s.calm.z+reelMix(13,10,u)],look:[s.calm.x+s.way*1.5,0,s.calm.z-.5],lens:40,roll:s.way*.10,air:.4}),
  // A camera on the nose of the board looks back at the surfer, the wave behind him.
  nose:(s,u)=>({eye:s.on(0,.30,1.12),look:s.on(0,reelMix(.42,.84,s.stands),-.25),lens:80,mount:1,roll:.55*s.bank,close:true}),
  // What he sees himself: his board, the line ahead and the lip beside him.
  eyes:(s,u)=>{
    const ahead=s.yaw+.42*(s.way*1.25-s.yaw)*s.stands, down=reelMix(.16,.40,s.stands), eye=s.on(0,reelMix(.52,1.34,s.stands),reelMix(.50,-.06,s.stands));
    return {eye,look:[eye[0]+4*Math.sin(ahead),eye[1]-4*down+1.1*s.fore[1],eye[2]+4*Math.cos(ahead)],lens:90,mount:1,roll:.5*s.bank,close:true,blind:true};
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
    const list=reelCuts[2*turn%reelCuts.length], cuts=ride.time<5.5 && list.length>2 ? [[list[0][0],.45],list[1+turn%2]].map(([name,until],i)=>[name,i ? 1 : until]) : list;
    // Nobody films a fall from the head of who falls, nor how he lies down again.
    const close=cuts.at(-1)[0]==='eyes' || cuts.at(-1)[0]==='nose', falls=ride.end==='fall' || ride.end==='off', from=-2.2, to=ride.time+(falls ? 1.4 : close ? .15 : .9);
    let last=0;
    for (const [name,until] of cuts) {
      const seen=falls && until===1 && close ? 'lead' : name, start=reelMix(from,to,last), end=reelMix(from,to,until);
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
      const surfer=stage.surfer(shot.ride,now-shot.ride.pops);
      if (surfer.y!=null) calmed=follow(calmed,surfer.y,dt,.45);
      view=shot.shot({...surfer,calm:{...surfer.calm,y:calmed ?? 0}},u,shot.ride);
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
