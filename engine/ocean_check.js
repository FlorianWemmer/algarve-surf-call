// Run with node engine/ocean_check.js. No browser or forecast download.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = ['shore','surfer','ocean'].map(name=>fs.readFileSync(path.join(__dirname,`../web/${name}.js`),'utf8')).join('\n');
const {planTrips,tripAt,boxesTouch,ownKind,gradeRoads,roadRows,indexHeights,turnTo,stays,trackWay,strideTime,metresAfter,visitStages,groundAt,laneDepth,surferOf,foamFront,takeoffs,closeout,rideLine,lineAt,leastWave,body,bodyOf,strokeAt,lessonOf,wadePose,seatPose,paddlePose,sitPose,ridePose,popUp,kickPose,hangPose,pronePose,slideUp,kneeDive,slidePose,slideTime,boardKinds,setPlan,setWindow,setHeights,groupHeight,crestRise,nextSetTime,setApproach,breakTime,peelTime,cruise,flightPath,complete,between,copied,assign,sameWave,propagate,profileAt,profileSize,profileRows,offshoreShift,waveProfile,offshoreDistance,fillProfiles,placeLineup,frameShot,clearView,looks,shelfProfile,shelfAt,bankTangent,straightenSpan,waveNumber,baySize,centreIndex,breakFrame,breakContour,bendAt,riderZ,survey,seaRows,seaGrids,leashOf,cordOf,tethered,losesBoard,apartOf,spillOf,apartAt,fetchPose,swimPose,tumblePose,flipped,vec} =
  vm.runInNewContext(source.replace('/*GRID*/null','{}')+
  '\n;({planTrips,tripAt,boxesTouch,ownKind,gradeRoads,roadRows,indexHeights,turnTo,stays,trackWay,strideTime,metresAfter,visitStages,groundAt,laneDepth,surferOf,foamFront,takeoffs,closeout,rideLine,lineAt,leastWave,body,bodyOf,strokeAt,lessonOf,wadePose,seatPose,paddlePose,sitPose,ridePose,popUp,kickPose,hangPose,pronePose,slideUp,kneeDive,slidePose,slideTime,boardKinds,setPlan,setWindow,setHeights,groupHeight,crestRise,nextSetTime,setApproach,breakTime,peelTime,cruise,flightPath,complete,between,copied,assign,sameWave,propagate,profileAt,profileSize,profileRows,offshoreShift,waveProfile,offshoreDistance,fillProfiles,placeLineup,frameShot,clearView,looks,shelfProfile,shelfAt,bankTangent,straightenSpan,waveNumber,baySize,centreIndex,breakFrame,breakContour,bendAt,riderZ,survey,seaRows,seaGrids,leashOf,cordOf,tethered,losesBoard,apartOf,spillOf,apartAt,fetchPose,swimPose,tumblePose,flipped,vec})');

// The page's head starts loading the 3D view's files early: the same three.js and the same gpu/ modules app.js then imports.
{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'), head=read('web/template.html'), app=read('web/app.js');
  const early=[...head.matchAll(/\['modulepreload','([^']+)'\]/g)].map(m=>m[1]).sort();
  const imported=[...app.matchAll(/import\('(https:[^']+|\.\/gpu\/[^']+)'\)/g)].map(m=>m[1].replace(/^\.\//,'')).sort();
  assert.deepStrictEqual(early,imported,'the early loads in web/template.html differ from what web/app.js imports');
  assert.ok(head.includes("['preload','gpu/shaders.json','fetch']") && read('web/gpu/renderer.js').includes("fetch(folder+'shaders.json?v='+version)"));
  // Every file of gpu/ is asked for by the version of this build, through the import map also where one of them imports another.
  const map=JSON.parse(head.match(/<script type="importmap">(.*?)<\/script>/)[1]).imports;
  assert.deepStrictEqual(Object.entries(map).sort(),fs.readdirSync(path.join(__dirname,'../web/gpu')).filter(f=>f.endsWith('.js')).sort().map(f=>['./gpu/'+f,'./gpu/'+f+'?v=GPU_VERSION']));
  assert.ok(head.indexOf('importmap')<head.indexOf('modulepreload') && app.includes("prepare('gpu/', 'GPU_VERSION')"));
}

// The film of the coast (web/cinema.js): every beach of the reel is on the page, and every shot of every beach has a place for the camera at every moment.
{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'), ids=Object.keys(JSON.parse(read('data/geo/bays.json')));
  const {reelPlaces,reelAt,reelHour,reelLights}=vm.runInNewContext(read('web/cinema.js')+'\n;({reelPlaces,reelAt,reelHour,reelLights})',{});
  for (const [id] of reelPlaces) assert.ok(ids.includes(id),`the film goes to ${id}, which is no beach of the page`);
  const ride=(time,end)=>({time,end,pops:60,way:1,who:{},passing:{x:4,z:-12}}), surfer={x:3,y:.5,z:-20,way:1,yaw:.4,bank:.1,stands:1,fore:[.4,-.1,.9],calm:{x:3,y:.5,z:-20},on:(a,b,c)=>[3+a,.5+b,-20+c]};
  const place=()=>({x:90,y:30,z:40}), set={middle:{x:0,z:-29},pack:{x:4,z:-40},lookout:place,sand:place,rides:[ride(4,'kick'),ride(9,'fall')]};
  for (let turn=0;turn<20;turn++) for (const alone of [false,true]) {
    const shots=reelAt(alone ? {...set,lookout:()=>null,sand:()=>null,rides:[]} : set,turn);
    assert.ok(shots.length>(alone ? 0 : 3) && shots.every(s=>s.length>2 && s.length<15),`turn ${turn}: ${shots.map(s=>s.name+' '+s.length.toFixed(1))}`);
    for (const shot of shots) for (const u of [0,.5,1]) {
      const {eye,look,lens}=shot.ride ? shot.shot(surfer,u,shot.ride) : shot.at(u,u*shot.length);
      assert.ok([...eye,...look,lens].every(Number.isFinite) && lens>5 && lens<100 && Math.hypot(...eye.map((v,i)=>v-look[i]))>.5,`${shot.name} at ${u}: ${eye} to ${look}`);
    }
  }
  const sun=[[120,12],[180,30],[240,12],[250,3]], day={solar:{a:sun},sky:{a:[1,1,1,1]},incidence:{a:sun.map(()=>[5])},sea:[0,0,0,0]};
  assert.deepStrictEqual(['morning','day','gold','low'].map(light=>reelHour([day],[9,13,16,17],{id:'a',facing:250},light).hour),[0,1,2,3]);
  assert.ok(reelLights.every(light=>reelHour([day],[9,13,16,17],{id:'a',facing:170},light)));
}
// The crests over the coast map (web/swell.js) stand across the swell at the points the forecast has at sea, in every direction it can come from.
{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const D={base:{land:JSON.parse(read('data/geo/basemap.json')).land},cells:[['W1',37.333,-9],['W2',37.25,-9],['W3',37.167,-9.083],['W4',37.083,-9.083],['SW',36.917,-9.083]],
    spots:[{x:380,y:110,facing:252},{x:240,y:600,facing:200}]};
  const {build,grid}=vm.runInNewContext(read('web/swell.js').replace(/return \{\s+\/\/ From the 3D view/,'return {build,grid:{X0,Z0,CELL,NX},//')+'\n;swellMap',{D});
  for (const from of [225,270,320,350]) {
    const {data}=build([[2,13,from],D.cells.map(()=>[20,from]),[[15,(from+252)/2],[5,200]]],true), {X0,Z0,CELL,NX}=grid;
    assert.ok(data.every(Number.isFinite));
    for (const [name,lat,lon] of D.cells) {
      const n=Math.floor((111.32*Math.cos(37.1*Math.PI/180)*(lon+8.76)-X0)/CELL)+NX*Math.floor((110.96*(37.15-lat)-Z0)/CELL), f=i=>data[4*i];
      const drawn=Math.atan2(f(n)-f(n+1),f(n+NX)-f(n))*180/Math.PI, off=Math.abs((drawn-from+900)%360-180);
      // One surface follows all points at once: over the 16 days of 31 December 2026 it stayed within 12 degrees at every point.
      assert.ok(off<15,`${name}: a swell from ${from} is drawn ${off.toFixed(0)} degrees off`);
    }
  }
}

// Whether the wave of this moment is the first of a set.
const opens=(clock,period,interval,plan)=>{ const wave=Math.floor(clock/period); return setWindow(wave,interval/period,plan)[0]===wave; };
// Repeated seeks include the approach and advance by a whole set.
for (const period of [6.1,12,15.7]) {
  for (const interval of [4*period,6.5*period,97,468]) {
    let clock=0;
    for (let i=1;i<=50;i++) {
      const next=nextSetTime(clock,period,interval);
      assert.ok(next>clock);
      near(Math.round((next+setApproach)/period)*period+2-next,9,1e-5);
      assert.equal(opens(next+setApproach,period,interval),true);
      assert.ok(Math.abs(next+setApproach-i*interval)<=period/2+1e-5);
      clock=next;
    }
  }
}

// A still view opens as the first crest of a main set passes the centre.
for (const period of [6.1,12,15.7]) for (const interval of [97,468]) {
  const crest=breakTime(0,period,interval)-peelTime;
  near(Math.round((crest-2)/period)*period+2,crest,1e-5);
  assert.equal(opens(crest-2,period,interval),true);
}
// Every movement starts and ends at rest, also in its acceleration, and never turns back.
near(cruise(0),0,1e-12);
near(cruise(1),1,1e-12);
for (const u of [0,1]) {
  const s=u ? -1 : 1, d=1e-4;
  assert.ok(Math.abs(cruise(u+s*d)-cruise(u))/d<1e-4);
  assert.ok(Math.abs(cruise(u+2*s*d)-2*cruise(u+s*d)+cruise(u))/d/d<.05);
}
for (let u=.005;u<=1;u+=.005) assert.ok(cruise(u)>=cruise(u-.005));

// A flight over the map is one movement: it ends where it should, climbs once, comes down
// once, and neither the picture's speed nor its change ever jumps from one frame to the next.
for (const [distance,top] of [[1400,14000],[8000,16000],[19500,39000],[34000,60000]]) for (const turn of [-2.9,.1,1.7]) {
  const from={r:18,x:0,z:0,yaw:.4,pitch:.13}, to={r:17,x:distance*.6,z:distance*.8,yaw:.4+turn,pitch:.135};
  const path=flightPath(from,to,top,1.25,turn), length=380*path.work, frames=Math.round(length/16.7);
  assert.ok(length>2000 && length<4200,`${length} ms for ${distance} m`);
  for (const [u,end] of [[0,from],[1,to]]) for (const k of Object.keys(end)) near(path.at(u)[k],end[k],1e-6*Math.max(1,Math.abs(end[k])));
  const views=Array.from({length:frames+1},(_,i)=>path.at(i/frames));
  const highest=views.reduce((best,v,i)=>v.r>views[best].r ? i : best,0);
  near(views[highest].r/top,1,.01);
  views.forEach((v,i)=>{ if (i) assert.ok(i<=highest ? v.r>=views[i-1].r : v.r<=views[i-1].r); });
  // Movement of the picture between two frames, in picture heights: zoom, tilt, turn and way.
  const moves=views.slice(1).map((v,i)=>{
    const o=views[i];
    return [.45*Math.log(v.r/o.r),(v.pitch-o.pitch)/.7,(v.yaw-o.yaw)/.7,(v.x-o.x)/(.73*v.r),(v.z-o.z)/(.73*v.r)];
  });
  assert.ok(Math.max(...moves.map(m=>Math.hypot(...m)))<.13);
  moves.forEach((m,i)=>{ if (i) assert.ok(Math.hypot(...m.map((x,j)=>x-moves[i-1][j]))<.02,`jolt at frame ${i} of ${frames}`); });
  assert.ok(Math.hypot(...moves[0])<1e-3 && Math.hypot(...moves.at(-1))<1e-3);
}

// Work in slices gives the same result as work at once.
assert.equal(complete((function*(){ let n=0; for (let i=0;i<5;i++) { yield; n+=i; } return n; })()),10);

// Light of any shape glides: a number, a list, a list of vectors. Shaders keep their objects.
{
  class V { constructor(...v){this.v=v} clone(){return new V(...this.v)} copy(o){this.v=[...o.v];return this}
    lerpVectors(a,b,t){this.v=a.v.map((x,i)=>x+(b.v[i]-x)*t);return this} length(){return Math.hypot(...this.v)}
    normalize(){const l=this.length();this.v=this.v.map(x=>x/l);return this} get isVector3(){return true} }
  const uniform={value:[new V(1,1,1),new V(0,0,1)]}, first=uniform.value[0], from=copied(uniform.value), to=[new V(.5,2,3),new V(1,0,0)];
  assert.notEqual(from[0],first);
  assign(uniform,between(from,to,.5));
  assert.equal(uniform.value[0],first);
  assert.deepEqual([...first.v],[.75,1.5,2]);
  near(uniform.value[1].length(),1,1e-12);
  assign(uniform,between(from,to,1));
  assert.deepEqual([...uniform.value[1].v],[1,0,0]);
  const plain={value:2};
  assign(plain,between(2,4,.25));
  assert.equal(plain.value,2.5);
  const list={value:new Float32Array([1,2])}, kept=list.value;
  assign(list,between(copied(list.value),[3,6],.5));
  assert.equal(list.value,kept);
  assert.deepEqual([...kept],[2,4]);
}

// Another hour keeps the wave: same part of the period, and a main set stays a main set.
for (const [p,q] of [[13,13],[12.6,13.3],[9,12.2]]) for (const interval of [97,468]) {
  const before={period:p,interval}, after={period:q,interval};
  for (let clock=20;clock<3*interval;clock+=7.3) {
    const next=sameWave(clock,before,after);
    near((next/q)%1,(clock/p)%1,1e-6);
    if (p===q) near(next,clock,1e-6);
  }
  const crest=breakTime(0,p,interval);
  assert.equal(opens(sameWave(crest-peelTime-2,before,after),q,interval),true);
}

// Surfers: who they are, where they ride and how they move.
{
  const crowd=face=>Array.from({length:400},(_,n)=>surferOf(n,face)), share=(list,f)=>list.filter(f).length/list.length;
  near(share(crowd(1),w=>w.female),.42,.06);
  assert.ok(share(crowd(.6),w=>w.kind==='soft')>.05 && share(crowd(2.5),w=>w.kind==='soft')===0);
  assert.ok(crowd(1).every(w=>w.skill>=0 && w.skill<=1 && boardKinds[w.kind]));
  // One in sixteen lies on a bodyboard, spread evenly, but nobody who learns.
  const flat=w=>w.kind==='body';
  for (let n=0;n<400;n+=50) near(Array.from({length:50},(_,i)=>surferOf(n+i,1.2)).filter(flat).length,3,1.01);
  assert.ok(crowd(1).filter(flat).every(w=>!w.goofy) && !Array.from({length:400},(_,n)=>surferOf(n,1,true)).some(flat));
  // The wave breaks first at 0 and peels to both sides, to the left three times as fast. The ride goes away from the
  // foam, stays ahead of it and never jumps.
  const front=foamFront((x,t)=>t>=(x>0 ? x/4 : -x/12) ? 1 : 0), spots=takeoffs(front,{reach:45,ways:[1,-1],fast:6});
  assert.ok(spots[0].way===1 && spots[0].x>0 && spots[0].open>5);
  // Where the foam runs faster than anybody can ride, it is over at once.
  assert.ok(takeoffs(front,{reach:45,ways:[-1],fast:6}).every(s=>s.open<1.5));
  // A wave that shuts down at 16 m/s offers no shoulder, only a drop near the usual place, away from the foam. A flat
  // sea offers nothing.
  const shuts=foamFront((x,t)=>t>=3-x/16 ? 1 : 0), drop=closeout(shuts,{});
  assert.equal(takeoffs(shuts,{ways:[1,-1],fast:6}).length,0);
  assert.ok(drop.way===-1 && Math.abs(drop.x)<=17 && drop.shut && closeout(foamFront(()=>0),{})===null);
  let long=0;
  for (const who of crowd(1.4).slice(0,60)) {
    const line=rideLine(front,()=>({d:29,height:1.4}),spots[0],who,{speed:5}), xs=line.points.map(p=>p.x);
    if (line.end!=='fall') long=Math.max(long,line.time);
    assert.ok(xs.every((x,i)=>!i || Math.abs(x-xs[i-1])<.5));
    assert.ok(line.points.every(p=>p.lift>-.1 && p.lift<=1 && p.lead>0));
    for (let t=line.pop+1;t<line.time-1;t+=.5) assert.ok(front.time(lineAt(line,t).x)>line.start+t-1.2,'behind the foam');
  }
  assert.ok(long>6);
  // One in ten of the good ones slips, and about every third of those who still learn. Nobody rides a ripple, a short board least of all.
  const slips=(from,to)=>{ const all=Array.from({length:600},(_,n)=>surferOf(n,1.2)).filter(w=>w.skill>=from && w.skill<to && w.kind!=='body'); return all.filter(who=>{ const l=rideLine(front,()=>({d:29,height:1.4}),spots[0],who,{speed:5}); return l.end==='fall'; }).length/all.length; };
  assert.ok(slips(.85,1)>.06 && slips(.85,1)<.25 && slips(0,.5)>.25 && slips(0,.5)<.65,`${slips(.85,1)} ${slips(0,.5)}`);
  assert.ok(leastWave({kind:'long'},1)<leastWave({kind:'short'},1) && leastWave({kind:'long'},2)===1);
  // On a bodyboard the same surfer goes later, from higher up, and is soon in place. Down the line he is a little slower.
  {
    const who={...crowd(1.4).find(w=>w.skill>.8),n:3}, [up,lying]=['short','body'].map(kind=>rideLine(front,()=>({d:29,height:1.4}),spots[0],{...who,kind},{speed:5}));
    const pace=line=>Math.max(...line.points.map((p,i)=>i ? Math.abs(p.x-line.points[i-1].x) : 0));
    assert.ok(lying.start>up.start+.1 && lying.points[0].lift>up.points[0].lift && lying.pop===slideTime);
    assert.ok(pace(lying)<pace(up) && pace(lying)>.8*pace(up));
  }
  // Bones keep their length, hands and feet reach what they are meant to, and nobody jumps from one moment to the next.
  const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const check=(name,poseAt,to,{loose=.03,step=.02,fast=9}={})=>{
    let last=null;
    for (let t=0;t<=to;t+=step) {
      const p=poseAt(t), joints=bodyOf(p);
      for (const i of [0,1]) {
        near(span(joints.sockets[i],joints.knees[i]),body.thigh,1e-6);
        near(span(joints.knees[i],joints.feet[i]),body.shin,1e-6);
        near(span(joints.shoulders[i],joints.elbows[i]),body.upper,1e-6);
        near(span(joints.elbows[i],joints.hands[i]),body.fore,1e-6);
        assert.ok(span(joints.feet[i],p.feet[i])<loose,`${name}: foot out of reach at ${t}`);
        if (last) for (const k of ['hands','feet','knees','elbows']) assert.ok(span(joints[k][i],last[k][i])<fast*step+.02,`${name}: ${k} jump at ${t}`);
      }
      last=joints;
    }
  };
  for (const skill of [.1,.5,1]) {
    check('paddle',t=>paddlePose({phase:.65*t,skill}),6,{loose:.12});
    check('sit',t=>sitPose({clock:t,seed:1,skill}),20);
    for (const kind of Object.values(boardKinds).filter(k=>k.hull!=='body')) {
      check('ride',t=>ridePose({...kind,crouch:.5+.4*Math.sin(t),toe:Math.sin(.7*t),coil:.6*Math.sin(t+1),skill,clock:t}),8);
      check('pop-up',t=>popUp(paddlePose({effort:0,skill}),ridePose({...kind,skill}),t-.3,{skill,...kind}),1.4,{loose:.12,step:.01,fast:16});
    }
  }
  // Beginners in the white water: every kind of ending is there, in the time the bore needs, and they get up slowly.
  const lessons=Array.from({length:300},(_,n)=>lessonOf(n%7,n,{run:20,pace:4,skill:.1}));
  for (const end of ['prone','fall','step']) assert.ok(lessons.some(l=>l.end===end),end);
  assert.ok(lessons.every(l=>l.time>1 && l.time<=5 && l.pop>1.5));
  check('wade',t=>wadePose({depth:.8,side:1,step:.8*t,stride:1,turned:Math.sin(t),clock:t}),8);
  check('seat',t=>seatPose(t,1),3);
  // On a bodyboard: every phase alone, and the ways from one to the next.
  for (const [skill,seed] of [[.3,1],[.6,3],[1,5]]) {
    const kick=t=>kickPose({phase:.65*t,skill,seed}), ride=(t,way=1)=>pronePose({way,lean:Math.sin(t),trim:Math.sin(1.3*t),rough:.5+.5*Math.sin(.4*t),skill,seed,clock:t});
    check('kick',kick,9,{loose:.05});
    check('hang',t=>hangPose({clock:t,seed,skill}),20,{loose:.05});
    check('prone',ride,20,{loose:.06});
    check('slide up',t=>slideUp(kick(t),ride(t,-1),(t-.4)/slideTime),1.6,{loose:.10,step:.01,fast:12});
    check('knee dive',t=>kneeDive(kick(t),{grip:Math.min(1,3*t),press:Math.sin(Math.min(Math.PI,2.5*t)),kick:Math.sin(Math.max(0,Math.min(Math.PI,2.5*(t-.4)))),duck:Math.min(1,t),knee:Math.min(1,3*t)}),1.7,{loose:.10,fast:12});
    check('slide off',t=>slidePose(t,seed),2,{loose:.06});
    for (let t=0;t<20;t+=.37) {
      const wave=bodyOf(ride(t,1)), wait=bodyOf(hangPose({clock:t,seed,skill})), way=bodyOf(kick(t));
      // The left hand holds the nose on a left, the right one the rail. The hips lie on the tail, the head is up.
      assert.ok(wave.hands[1].z>.40 && wave.hands[1].x>0 && wave.hands[0].x<-.27 && Math.abs(wave.hands[0].z)<.3);
      assert.ok(wave.hip.z>-.5 && wave.hip.z<-.25 && wave.hip.y<.2 && wave.head.y>.38);
      // No elbow goes through the deck, and waiting both rest on it. The legs hang down, or beat behind the tail.
      for (const {elbows} of [wave,wait]) assert.ok(elbows.every(q=>q.y>boardKinds.body.deck+.02));
      assert.ok(wait.elbows.every(q=>q.y<.14) && wait.feet.every(q=>q.y<-.7) && wait.head.y>.35);
      assert.ok(way.hip.z<-.54 && way.feet.every(q=>q.z<-1.3 && Math.abs(q.y)<.3));
    }
  }
  // The hands work beside the board: outside the rail in the water, never further than half a metre from the middle.
  for (let phase=0;phase<1;phase+=.02) {
    const [hand]=bodyOf(paddlePose({phase})).hands;
    assert.ok(hand.x<-.2 && hand.x>-.5,`hand at ${hand.x}`);
    if (phase>.1 && phase<.45) assert.ok(hand.x<-.24 && hand.y<0);
  }
  // Who learns loses the board often, more so in a big wave and on a round board. Somebody very good hardly ever.
  assert.ok(losesBoard({skill:.3,kind:'soft'},2)>.5 && losesBoard({skill:.95,kind:'short'},2.5)<.03);
  assert.ok(losesBoard({skill:.3,kind:'mid'},.8)<.6*losesBoard({skill:.3,kind:'mid'},2) && losesBoard({skill:.5,kind:'short'},1.5)<losesBoard({skill:.5,kind:'long'},1.5));
  // The leash is as long as it is, tight or loose, and the board never gets further away than that.
  for (const far of [0,.4,1,1.7,2.4]) {
    const from=vec(.1,-1,0), to=vec(.1,-1,far), cord=cordOf(from,to,2.4,40,vec(.3,-1,-.2));
    near(span(cord[0],from)+span(cord.at(-1),to),0,1e-9);
    near(cord.reduce((sum,p,i)=>i ? sum+span(p,cord[i-1]) : 0,0),2.4,.1);
  }
  near(span(tethered(vec(0,-1,0),vec(3,0,1),1.8),vec(0,-1,0)),1.8,1e-9);
  // Off the board and on again: it starts and ends on the board, nothing jumps, and it is over before the next wave.
  const falls=crowd(1).slice(0,40).map((who,wave)=>spillOf(who,{wave,way:wave%2 ? 1 : -1,early:wave%3===0,height:1.6,room:13.6}));
  assert.equal(new Set(falls.map(f=>f.cause)).size,3);
  const caught=['bail','held'].flatMap(cause=>[1,-1].flatMap(side=>[true,false].flatMap(flips=>Object.keys(boardKinds).map(kind=>apartOf({kind},{cause,side,flips,up:2,room:12})))));
  for (const plan of [...falls,...caught]) {
    let last=null;
    assert.ok(plan.end<13.6 && plan.up>=1 && plan.up<=3);
    for (let e=plan.from;e<=plan.end+.001;e+=.02) {
      const at=apartAt(e,plan);
      if (last) for (const k of ['body','board']) assert.ok(span(at[k],last[k])<.02*16,`${plan.cause}: ${k} jumps at ${e}`);
      last=at;
    }
    for (const e of [plan.from,plan.end]) {
      const {body:left,board,tip,spin}=apartAt(e,plan), turns=v=>Math.abs(Math.sin(v/2));
      near(span(left,vec(0,0,0))+span(board,vec(0,0,0)),0,1e-6);
      near([...tip,...spin].reduce((sum,v)=>sum+turns(v),0),0,1e-6);
    }
  }
  // In a hurry it goes quicker.
  assert.ok(apartOf({kind:'soft'},{cause:'bail',side:1,flips:true,up:1.5,room:7}).end<=7.001);
  // The foot of the neck, .122 m below and .050 m behind the middle of the head, never leaves the collar.
  for (const at of [ridePose({crouch:1,skill:.2,look:-1.3}),ridePose({crouch:0,look:.8}),ridePose({crouch:1.1,toe:1}),paddlePose({}),sitPose({clock:3,seed:1})]) {
    const {head,collar,gaze:[turn,tilt]}=bodyOf(at), up=-.122*Math.cos(tilt)+.050*Math.sin(tilt), back=-.122*Math.sin(tilt)-.050*Math.cos(tilt);
    near(span(vec(head.x+back*Math.sin(turn),head.y+up,head.z+back*Math.cos(turn)),collar),0,.03);
  }
  const mirrored=bodyOf(flipped(ridePose({skill:.8}))), stance=bodyOf(ridePose({skill:.8}));
  near(mirrored.feet[1].x,-stance.feet[0].x,1e-6);
  near(mirrored.head.x,-stance.head.x,1e-6);
}

function shelf(depths,incident) {
  const heights=new Uint8Array(depths.length), rollers=heights.slice();
  propagate(depths,incident,heights,rollers,0,1);
  return {height:i=>incident*heights[i]/170, rollers};
}
function near(actual,expected,tolerance=.002) {
  assert.ok(Math.abs(actual-expected)<tolerance,actual+' differs from '+expected);
}
// The analytical constant-depth solution, rounded to the nearest texture unit.
for (const depth of [.65,1,3]) {
  const incident=.78*depth;
  const {height,rollers}=shelf(Array(61).fill(depth),incident);
  assert.equal(rollers[0],255);
  for(let i=0;i<=60;i++){
    const stable=(.4*depth)**2;
    near(height(i),Math.sqrt(stable+(incident**2-stable)*Math.exp(-.15*2*i/depth)),incident/339);
  }
}
// Interpolate where the breaking threshold is crossed within the first
// 2 m. The visual lead must leave the original flux integration intact.
const start=shelf([2.04,1.95,1.9],1.56);
const atNext=1.56*(2.04/1.95)**.25;
const excess=atNext-.78*(1.95-.01);
near(start.rollers[0]/255,.5-(.78*(2.04-.01)-1.56)/(excess+.78*(2.04-.01)-1.56));
near(start.height(1),atNext,1.56/339);
assert.equal(start.rollers[1],255);
assert.equal(shelf([2.12,2.10,1.90],1.56).rollers[0],0);
const crossing=d=>shelf([d,d-.1],1.56).rollers[0];
assert.ok(crossing(2.009)>crossing(2.011));
assert.ok(crossing(2.009)-crossing(2.011)<8);
const small=shelf([.65,.65,.65],.4);
near(small.height(2),.4);
assert.deepEqual([...small.rollers],[0,0,0]);
const channel=shelf([.65,.65,2,2,.35,0,1],.51);
assert.ok(channel.rollers[1]>0 && channel.rollers[2]===0 && channel.rollers[4]>0);
near(channel.height(2),channel.height(1)*(.65/2)**.25,.004);
near(channel.height(6),0);
near(shelf([1,Infinity,1],.4).height(2),0);
// Bilinear sampling across transects and linear interpolation across set sizes.
const tex=new Uint8Array(4*profileSize*profileRows);
for(let j=0;j<profileSize;j++) for(let i=0;i<profileSize;i++)
  for(let b=0;b<4;b++) tex[4*(j*profileSize+i)+b]=i+Math.min(80,j)+5*b;
near(profileAt(tex,2.5,1,.625)*255,88.5);
near(profileAt(tex,-500,-10,0),0);
near(profileAt(tex,500,400,1),1);
// A marker can sit on either side of the breaking depth. This synthetic
// north-facing beach deepens by 10 cm per metre, with 2 m at the marker.
survey.n=81;
survey.cell_m=20;
survey.beaches={test:Array.from({length:81*81},(_,i)=>-20*(Math.floor(i/81)-39))};
// Recentring the riding section preserves the regional marker.
const pin={id:'beliche',facing:210};
survey.lineups={beliche:{home:-120}};
const mainBay=breakFrame(pin);
near(mainBay.shiftE,60*Math.sqrt(3));
near(mainBay.shiftN,-60);
assert.equal(pin.lateral,undefined);
const spot={id:'test',facing:0};
for (const tide of [-1.5,0,.5]) {
  const bank=offshoreDistance(spot,tide,.78);
  near(bank,-10*(1+tide));
  const active=tex.slice();
  const edge=new Uint8Array(profileSize*4);
  fillProfiles(spot,bank,0,[],tide,.78,1,tex,active,edge);
  const middle=4*((profileSize-1)/2);
  assert.ok(edge[middle+2]>0);
  near((256*edge[middle]+edge[middle+1])/32-800,-19,.032);
  // On a fallback bank the sine moves the break, not the shoreline.
  fillProfiles(spot,bank,0,[],tide,.78,0,tex,active,edge);
  near((256*edge[middle+4]+edge[middle+5])/32-800,-19,.032);
  fillProfiles(spot,bank,0,[],tide,.78,1,tex,active,edge);
  // The full set first breaks just offshore of the marker. Estimate the
  // fraction across the centred 2 m sample and check the next row is active.
  const fraction=.5+.0078/(.78*((1/.8)**.25-1+.2));
  near(profileAt(active,0,0,1),fraction);
  near(profileAt(active,0,2,1),1);
  near(profileAt(active,0,0,.5),0);
  near(profileAt(tex,0,12,1),0);
  // On this 1:10 slope an extra .195 m of face breaks 2.5 m farther out.
  near(offshoreShift(active,0,.9),0);
  near(offshoreShift(active,0,1),0);
  near(offshoreShift(active,0,1.03125),.3125,.02);
  near(offshoreShift(active,0,1.25),2.5,.04);
  assert.ok(waveProfile(active,0,2,1.25)>.95);
  near(waveProfile(tex,0,14,1.25),0);
}
// A gentler 1:40 bed can move the breaking lip beyond the inside
// takeoff. The short-wave limit keeps the next crest separate.
{
  const original=survey.beaches.test;
  survey.beaches.test=original.map(h=>h/4);
  const active=tex.slice(), edge=new Uint8Array(profileSize*4);
  const bank=offshoreDistance(spot,0,1.56);
  fillProfiles(spot,bank,0,[],0,1.56,1,tex,active,edge);
  near(offshoreShift(active,0,1.2),16,.04);
  assert.ok(waveProfile(active,0,2,1.2)>.95);
  fillProfiles(spot,bank,0,[],0,1.56,1,tex,active,edge,.19);
  near(offshoreShift(active,0,1.25),10,.04);
  survey.beaches.test=original;
}
// A narrow strip of water leaves room to wait, but not to run down the face.
survey.rocks={test:[]};
const lineup=offset=>placeLineup(spot,offset,0,[],0,.78,10,null,.2,1);
assert.equal(lineup(-10).limit,0);
assert.equal(lineup(-10).bases.length,1);
assert.ok(lineup(2).limit>1.7);
// Extending a ride needs clearance for the whole board and displacement.
const ridePath=lineup(2);
assert.ok(ridePath.clear(0,29));
assert.equal(ridePath.clear(0,13),false); // centre afloat, shoreward edge too shallow
survey.rocks.test=[{xy:[6,2],outline:[[7,2]]}];
assert.equal(lineup(2).clear(0,29),false);
survey.rocks.test=[];
// People wait at every peak of the map, in the shares written there, and ride the way it breaks.
const face=1, full=[24,20,30];
survey.access={test:{own:8}};
survey.lineups={...survey.lineups,test:{home:0,max:[1.1,1.3,2.5,3],enter:70,leave:-70,peaks:[
  {x:0,dir:'LR',lv:1,share:.6,spread:20},{x:170,dir:'L',lv:1,share:.3,spread:14},{x:-200,dir:'R',lv:1,share:.1,spread:14}]}};
const busy=()=>placeLineup(spot,10,0,[],0,face,10,full,.2,1);
const day=busy(), crew=day.bases.filter(b=>b.visitor), wanted=24;
assert.deepEqual([...day.others.map(p=>p.centre)],[170,-200]);
assert.deepEqual([...day.others].map(p=>({...p.way})),[{plus:true,minus:false},{plus:false,minus:true}]);
const regular=p=>p.bases.filter(b=>!b.extra).length;
near(regular(day.others[0])/wanted,.3,.04);
near(regular(day.others[1])/wanted,.1,.04);
assert.equal(day.bases.filter(b=>b.away).length,day.others.reduce((n,p)=>n+p.bases.length,0));
// This bed falls by a tenth, so a face of 1 m breaks 7.2 m inside the marker, wherever the fitted line lies.
// Everybody waits a little outside of that, at the side peaks too. At Tonel they once sat 56 m too far out.
const outside=b=>10-29-b.z-10*(1/.78-2);
for (const p of day.others) assert.ok(p.bases.every(b=>Math.abs(b.x-p.centre)<60 && outside(b)>2.5 && outside(b)<34));
// The estimate counts the people in the water. At least half of those who come and go are ashore and have a seat on top.
assert.equal(crew.length,16);
assert.equal(day.bases.length,wanted+crew.length/2);
assert.ok(crew.every(b=>!b.attempt && !b.follow));
assert.ok(day.bases.every((b,i)=>day.bases.every((o,j)=>i===j || Math.hypot(b.x-o.x,b.z-o.z)>=3.8)));
// As many as estimated, whoever rides included, and always one for scale: alone on a wave, or waiting where nobody can ride.
const inWater=(crowd,dark)=>{ const l=placeLineup(spot,2,0,[],0,face,10,crowd,.2,1,dark); return l.bases.filter(b=>!b.extra).length; };
for (const n of [1,2,3,8,20]) assert.equal(inWater([n,0,40]),n);
for (const none of [null,[0,0,0]]) { assert.equal(inWater(none),1); assert.equal(inWater(none,true),1); }
// Without an estimate there is one figure for scale, and nobody drives to the beach.
assert.equal(lineup(2).bases.some(b=>b.visitor),false);
assert.equal(lineup(2).lanes.length,0);
// Learners stand where the map lets them, waist deep, and are part of the estimate. Without that permission nobody does.
{
  // On this steep bed the white water has no way to carry them. On a gentler one it has.
  assert.ok(placeLineup(spot,10,0,[],0,face,10,full,.2,1,false,60).bases.every(b=>!b.pupil));
  const steep=survey.beaches.test;
  survey.beaches.test=steep.map(h=>h/3);
  const school=placeLineup(spot,10,0,[],0,face,10,full,.2,1,false,60), pupils=school.bases.filter(b=>b.pupil);
  assert.ok(pupils.length>0 && pupils.length<=4 && pupils.every(b=>Math.abs(b.x-60)<30 && b.run>=9 && b.who.skill<.25));
  survey.beaches.test=steep;
  assert.ok(day.bases.every(b=>!b.pupil));
}
// The ways in and out cross the waterline beside the peaks, wade no deeper than the hips, and stay free.
assert.equal(day.lanes.length,2);
for (const {x,distance,landing,levels} of day.lanes) {
  assert.ok(levels[distance]<=-.62 && levels[landing]>=.3 && landing>distance && levels.length===landing+1);
  assert.equal(day.clear(x,29),false);
  assert.ok(day.bases.every(b=>Math.abs(b.x-x)>=4.5));
}
survey.rocks.test=[{xy:[day.lanes[0].x,0],outline:[[day.lanes[0].x+2,0]]}];
assert.ok(busy().lanes.every(l=>Math.abs(l.x-day.lanes[0].x)>4));
survey.rocks.test=[];
// From the car into the water and back: every stage in its order, nobody jumps, feet on dry land or
// afloat, and the round starts again where it ended.
const level=(x,z)=>groundAt(spot,x,-29-(z-10));
const parking={walk:[[40,-190],[60,-150],[60,-60]],drive:[[320,-240],[180,-230],[60,-200]],own:8,lot:20,through:[],lamps:[],trees:[],
  stalls:Array.from({length:20},(_,i)=>[40-2.6*i,-192,0])};
planTrips(day,{access:parking,offset:10,lateral:0,level,bend:()=>0,laneDepth});
assert.equal(day.crew.length,16);
for (const {trip} of day.crew.filter(b=>b.trip.mate)) for (const name of ['drive','walk','look','leave','rest','away']) near(trip.starts[name],day.crew.find(b=>b.trip.n===trip.n).trip.starts[name],1e-6);
const cycle=day.crew[0].trip.cycle;
for (const base of day.crew) {
  const {trip}=base, met=[];
  let last=null;
  near(Object.values(trip.spans).reduce((a,b)=>a+b,0),cycle,1e-6);
  assert.ok(trip.spans.sit>60);
  for (let t=0;t<=cycle;t+=.1) {
    const {name,person,car}=tripAt(trip,t);
    // Nobody starts a dive of his own while he mounts the board or slides into his seat.
    if (person?.sit || person?.stand) assert.equal(person.free ?? 0,0,`${name} dives while settling`);
    if (met.at(-1)!==name) met.push(name);
    if (name==='gone') assert.ok(!person && !car);
    if (person && !person.water) assert.ok(name==='wade' || name==='leave' || level(person.x,person.z)>.2,name);
    if (person?.water && !person.sit) assert.ok(level(person.x,person.z)<-.55,name);
    if (last?.person && person) assert.ok(Math.hypot(person.x-last.person.x,person.z-last.person.z)<.3,`${name} at ${t}`);
    if (last?.car && car) assert.ok(Math.hypot(car.x-last.car.x,car.z-last.car.z)<1,`car, ${name} at ${t}`);
    if (last?.car && car) assert.ok(Math.abs(turnTo(last.car.yaw,car.yaw))<.3,`car turns, ${name} at ${t}`);
    if (last?.person && person && !person.sit && !last.person.sit) assert.ok(Math.abs(turnTo(last.person.yaw,person.yaw))<.6,`turns, ${name} at ${t}`);
    last={person,car};
  }
  const first=visitStages.indexOf(met[0]);
  assert.deepEqual([...met],[...visitStages.slice(first),...visitStages.slice(0,first+1)].slice(0,met.length));
  assert.ok(met.length>=visitStages.length);
  near(tripAt(trip,0).person?.x??0,tripAt(trip,cycle).person?.x??0,1e-3);
  // Waves are only for those who are out there from the first stroke to the way back.
  const sit=trip.starts.sit-trip.lead;
  assert.equal(stays(base,sit+10,sit+40),true);
  assert.equal(stays(base,sit-30,sit+10),false);
  assert.equal(stays(base,sit+trip.spans.sit-10,sit+trip.spans.sit+10),false);
}
// No two cars are ever in the same place, moving or parked.
for (let t=0;t<cycle;t+=.7) {
  const cars=day.crew.filter(b=>!b.trip.mate).map(b=>{ const {car}=tripAt(b.trip,t); return car && {...car,kind:ownKind(b.trip.n)}; });
  cars.forEach((a,i)=>cars.slice(0,i).forEach(b=>assert.ok(!a || !b || !boxesTouch(a,b,0),`cars meet at ${t}`)));
}
assert.equal(boxesTouch({x:0,z:0,yaw:0,kind:0},{x:1.9,z:0,yaw:0,kind:0},0),false);
assert.equal(boxesTouch({x:0,z:0,yaw:0,kind:0},{x:1.9,z:0,yaw:.6,kind:0},0),true);
// A road on a slope is cut in: no ground above the road, no gap in the mesh, no wall beside it.
{
  const xyz=[], tri=[], n=9, slope=.7;
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) { xyz.push(20*(i-4),60+slope*20*(i-4),-29+20*(j-4)); if (i<n-1 && j<n-1) { const k=j*n+i; tri.push(k,k+1,k+n,k+1,k+n+1,k+n); } }
  const drawn=()=>complete(indexHeights({attributes:{position:{array:xyz}},index:{array:tri}},20));
  const [road]=complete(roadRows([{points:[{x:3,z:-90},{x:3,z:30}],width:5.5}],drawn(),true)), area=()=>{ let sum=0; for (let i=0;i<tri.length;i+=3) { const [a,b,c]=[0,1,2].map(k=>3*tri[i+k]); sum+=(xyz[b]-xyz[a])*(xyz[c+2]-xyz[a+2])-(xyz[c]-xyz[a])*(xyz[b+2]-xyz[a+2]); } return sum; };
  const before=area();
  complete(gradeRoads(xyz,tri,[road],1.7));
  near(area(),before,1e-3);
  const after=drawn();
  for (const {x,z,y,edge} of road.rows.slice(4,-4)) {
    for (let u=-1;u<=1;u+=.25) assert.ok(after(x+u*(road.half+edge),z)<y && after(x+u*(road.half+edge),z)>y-.6);
    for (const u of [-16,16]) near(after(x+u,z),60+slope*(x+u),1.2);
  }
}
let afloat=0;
for (let i=0;i<400;i++) afloat+=day.crew.filter(b=>tripAt(b.trip,cycle*i/400).person?.water).length/400;
near((day.bases.length-day.crew.length+afloat)/wanted,1,.1);
// A walk that ends at a cliff or behind the water is not walked at all.
const cut=busy();
planTrips(cut,{access:parking,offset:10,lateral:0,level:(x,z)=>Math.abs(x)>65 ? -1 : level(x,z),bend:()=>0,laneDepth});
assert.equal(cut.crew.length,0);
assert.equal(cut.bases.length,wanted);
assert.ok(cut.bases.every((b,i)=>b.i===i && !b.extra));
// Rounded corners keep to the way, and the time over a distance is the one that was asked for.
const lane=trackWay([{x:0,z:0},{x:0,z:40},{x:30,z:40}],5);
near(lane.length,70-10+5*1.62,.5);
near(lane.at(lane.length).x,30,1e-6);
for (const metres of [.5,4,300]) {
  const end=strideTime(metres,1.3,1.6);
  near(metresAfter(end,metres,1.3,1.6),metres,1e-9);
  let before=0;
  for (let t=0;t<=end;t+=end/200) { const now=metresAfter(t,metres,1.3,1.6); assert.ok(now>=before && now-before<=1.31*end/200+1e-9); before=now; }
}

// Over a deepening shelf phase still increases, but distant crests
// spread out. Beyond the survey continue with the last measured depth.
function vector() {
  return {set(x,y,z,w){Object.assign(this,{x,y,z,w});}};
}
const period=12, omega=2*Math.PI/period, k=waveNumber(period,1.56);
const shelfGrid=Array.from({length:17},vector);
const sea={rising:{value:0},tide:{value:0},face:{value:1.56},omega:{value:omega},crossing:{value:vector()},
           shelf:{value:shelfGrid},groupSpeed:{value:.5*omega/k*(1+4*k/Math.sinh(4*k))}};
shelfProfile(spot,0,0,[],sea,period,[17,0,.25]);
near(sea.crossing.value.z,.25);
for(let i=1;i<shelfGrid.length;i++){
  const a=shelfGrid[i-1], b=shelfGrid[i];
  assert.ok(b.x>a.x && b.x-a.x<50*k && b.y>a.y && b.z>0 && b.w>a.w);
}
near(shelfGrid[16].x-shelfGrid[15].x,shelfGrid[15].x-shelfGrid[14].x);
// At a bank tilted 1 in 5, head-on crests and their group must recover
// the same timing at the same world depth offshore, on either shoulder.
const arc=Array.from({length:baySize},(_,i)=>(i-centreIndex)*4);
// Distant knots must not change the direction at the takeoff point.
near(bankTangent(arc,160),.2);
const curved=arc.slice();
curved[centreIndex+2]=-12;
near(bankTangent(curved,160),.2);
near(bankTangent(curved,0),0);
near(straightenSpan(curved,160),Math.max(220,3.75*arc.at(-1)));
Object.assign(sea,{k:{value:k},straighten:{value:220},bankSlope:{value:.2},
                   halfWidth:{value:160},bay:{value:arc},incidence:{value:{y:1}}});
for(const x of [-100,0,100]){
  const atBank=shelfAt(sea,x,65);
  near(atBank.phase,0);
  near(atBank.delay,0);
  let prev=0;
  for(let d=66;d<900;d++){
    const phase=(d-65)*k+shelfAt(sea,x,d).phase;
    assert.ok(phase>prev);
    prev=phase;
  }
  const distant=shelfAt(sea,x,865-.2*x);
  near(distant.phase+800*k,shelfGrid[16].x);
  near(distant.delay+800/sea.groupSpeed.value,shelfGrid[16].y);
}
// A headland interrupts the west transects at 180 m. The opposite
// beach continues curving offshore, with the 1 m isobath at q=30 m.
survey.beaches.test=Array.from({length:81*81},(_,i)=>{
  const x=(i%81-40)*20;
  return x<=-180 ? 100 : -20*(Math.floor(i/81)-39)+Math.max(0,x-160)*.5;
});
const curve=new Float32Array(baySize);
const fit=breakContour(spot,0,.78,curve);
near(fit.width,160);
near(fit.offset,-10);
near(bendAt(curve,fit.width,0),0);
near(bendAt(curve,fit.width,-240),0);
near(fit.offset+bendAt(curve,fit.width,240),30);
// The shadow tracker receives the undisplaced board, even on a flank.
const riderSea={bay:{value:curve},halfWidth:{value:fit.width}};
near(riderZ(riderSea,240,-29),-69);
near(riderZ(riderSea,-240,-29),-29);
riderSea.halfWidth.value=0;
near(riderZ(riderSea,240,-29),-29);
// Tangents agree in metres across the change in knot spacing.
for(const w of [40,80,120,200,300]) for(const x of [-w,w]) {
  const y=bendAt(arc,w,x), eps=.0001;
  near((y-bendAt(arc,w,x-eps))/eps,(bendAt(arc,w,x+eps)-y)/eps,.0001);
}
// A narrow bar at the takeoff point moves the 1 m contour by 8 m.
// Smoothing it must not shift a flat section 150 m away.
survey.beaches.test=Array.from({length:81*81},(_,i)=>
  -10*(Math.floor(i/81)-40)+Math.max(0,4-2*Math.abs(i%81-40)));
const bar=breakContour(spot,0,.78,curve);
near(bar.offset,28);
near(bar.offset+bendAt(curve,bar.width,150),20);
// Two raised sections 200 m apart on a continuous bank. Filtering
// over the 50 m knot spacing used to erase half their 8 m relief.
survey.beaches.test=Array.from({length:81*81},(_,i)=>
  -10*(Math.floor(i/81)-40)+2*Math.cos(Math.PI*(i%81-40)/5));
const peaks=breakContour(spot,0,.78,curve);
near(peaks.width,400);
near(peaks.offset,24);
for(const side of [-1,1]) {
  const outer=bendAt(curve,peaks.width,side*200);
  const channel=bendAt(curve,peaks.width,side*100);
  assert.ok(outer-channel>7 && outer-channel<=8);
}
// Every set gets the nearest crest even when the interval drifts past
// the old three-wave cycle. Exact half waves round forward.
for(const period of [4,5.5,6,7,10,13.5,16]) for(const gap of [4,4.5,5,7.5,17,101/7,35.5])
  for(let wave=0;wave<300;wave++) assert.equal(opens((wave+.1)*period,period,period*gap),wave===Math.round(Math.round(wave/gap)*gap));
// Set starts and the shader envelope share the same
// ten-set cycle. A missing forecast or lab replay keeps its fixed cadence.
for (const rhythm of [undefined,[7.9,0,0,0,.8]]) assert.equal(setPlan(13.2,rhythm)[20],0);
const smooth=(x,a,b)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)};
const fixed=setPlan(10,null);
// The crest varies along its length but keeps the forecast in the middle and on average.
for (const uneven of [.1,.4]) {
  let sum=0, count=0;
  for (let wave=0;wave<200;wave++) {
    near(crestRise(0,2*Math.PI*wave,uneven),1);
    for (const side of [-1.5,1.5]) near(crestRise(80,2*Math.PI*wave+side,uneven),crestRise(80,2*Math.PI*wave,uneven));
    for (let x=-400;x<=400;x+=4) { const rise=crestRise(x,2*Math.PI*wave,uneven); assert(rise>.5 && rise<1.6); sum+=rise; count++; }
  }
  assert(Math.abs(sum/count-1)<.01);
}
near(groupHeight(0,Math.PI/5,40,fixed,setHeights(fixed),.6,.9,smooth),.9);
near(groupHeight(20,Math.PI/5,40,fixed,setHeights(fixed),.6,.9,smooth),.54);
for (const [period,rhythm] of [[13.2,[7.9,1.6,17,2.8,.9]],[8.2,[5.1,1,11,2.4,.8]]]){
  const plan=setPlan(period,rhythm),interval=rhythm[0]*60;
  const heights=setHeights(plan), peaks=[];
  const group=n=>groupHeight(n*period,2*Math.PI/period,interval,plan,heights,.7,.9,smooth);
  const waits=new Set();
  let total=0,inRange=0,clock=0;
  for (let i=0;i<10;i++){
    const [start,end,next]=plan.subarray(2*i,2*i+3);
    // The paddler rotation must be independent of skipping or replaying a set.
    for (const cycle of [-1,0,1]) {
      const [,target,ordinal]=setWindow(start+cycle*plan[20],interval/period,plan);
      assert.equal(target,next+cycle*plan[20]);
      assert.equal(ordinal,i+1+10*cycle);
    }
    const size=end-start+1;
    assert.ok(size>=2 && size<=4 && next-end>=4);
    total+=size;
    const wait=(next-start)*period/60;
    waits.add(wait);
    if(wait>=rhythm[1] && wait<=rhythm[2])inRange++;
    clock=nextSetTime(clock,period,interval,plan);
    const paddle=clock+setApproach;
    near(next*period+2-clock,9);
    assert.ok(opens(paddle,period,interval,plan));
    for(let n=start;n<next;n++){
      const height=group(n);
      if(n<=end) peaks.push(height);
      else near(height,.63);
      for (const delta of [-plan[20],plan[20]]) near(group(n+delta),height);
      near(group(n+.5),.5*(height+group(n+1)));
    }
  }
  // Invert the conditional Forristall tail at every actual set crest.
  const share=f=>Math.exp(-2.263*(1.27*f**1.25)**2.126);
  peaks.sort((a,b)=>b-a);
  peaks.forEach((h,i)=>near(share(h)/share(.85),(i+.5)/total,1e-6));
  assert.equal(total,10*rhythm[3]);
  assert.ok(waits.size>=8 && inRange===8);
  assert.ok(Math.abs(clock+setApproach-10*interval)<=period*.5+1e-5);
  assert.equal(setWindow(-1,interval/period,plan)[1],0);
}
// The view of a beach: everybody inside what the words, the glass and the buttons leave free, the
// horizon on its row, the camera above the ground and nothing in the way. Checked with a camera of our own.
{
  const boxes=[
    {w:390,h:692,left:20,right:370,bottom:447,sky:228,corner:{left:212,top:393}},
    {w:1280,h:608,left:20,right:1260,bottom:410,sky:256,corner:{left:1086,top:357}},
    {w:390,h:844,left:20,right:370,bottom:600,roof:186,corner:{left:150,top:590}},
    {w:1280,h:800,left:20,right:1260,bottom:640,roof:176,corner:null},
  ];
  // Flat water, a sloping beach, and a cliff on the left.
  const lands=[()=>-3,(x,z)=>(z-20)*.06,(x,z)=>Math.max((z-20)*.06,x<-60 ? 30 : -3)];
  const groups=[[[0,0,-35],[0,1.1,-35]],[-20,-12,-4,4,12,20].flatMap(x=>[-52,-44,-36].flatMap(z=>[[x,0,z],[x,1.1,z]]))];
  let shots=0;
  for (const box of boxes) for (const land of lands) for (const people of groups) for (const face of [.3,1.5,3.5]) for (const degrees of [-85,-60,-30,0,40,75,100]) {
    const points=[...people,[-18,face,-29],[18,face,-29],[-8,0,-16],[8,0,-16]];
    const focal=box.h/2/Math.tan((38+26*Math.max(0,1-box.w/box.h))*Math.PI/360), turn=degrees*Math.PI/180;
    const shot=frameShot({points,high:face,ground:land},{turn,rise:.8,side:.5,near:18},box,focal);
    if (!shot) continue;
    shots++;
    const s=Math.sin(turn), c=Math.cos(turn), eye=[shot.x+s*shot.axis,shot.height,shot.z+c*shot.axis];
    const long=Math.hypot(shot.axis,shot.height), f=[-s*shot.axis/long,-shot.height/long,-c*shot.axis/long];
    const up=[f[0]*-f[1]*long/shot.axis,shot.axis/long,f[2]*-f[1]*long/shot.axis];
    const middle=(box.sky==null ? .5 : shot.shift)*box.h;
    const place=([x,y,z],far=false)=>{
      const d=far ? [x,y,z] : [x-eye[0],y-eye[1],z-eye[2]], dot=v=>v[0]*d[0]+v[1]*d[1]+v[2]*d[2];
      return [box.w/2+focal*dot([c,0,-s])/dot(f),middle-focal*dot(up)/dot(f)];
    };
    for (const p of points) {
      const [px,py]=place(p);
      assert.ok(px>box.left-.5 && px<box.right+.5 && py<box.bottom+.5,`${degrees}: ${p} lands on ${px},${py}`);
    }
    // Between any two of them nothing lies under the buttons either.
    if (box.corner) for (const p of points) for (const q of points) for (const t of [0,.25,.5,.75]) {
      const [px,py]=place(p.map((v,i)=>v+t*(q[i]-v)));
      assert.ok(px<box.corner.left+1.5 || py<box.corner.top+1.5,`${degrees}: under the buttons at ${px},${py}`);
    }
    const [,horizon]=place([-s,0,-c],true);
    if (box.sky!=null) near(horizon,box.sky,.5); else assert.ok(horizon>=box.roof-.5);
    assert.ok(eye[1]>=land(eye[0],eye[2])+2.5 && eye[1]>=1.6+.65*face);
    assert.ok(eye[1]>=clearView(shot.axis,t=>land(shot.x+t*(eye[0]-shot.x),shot.z+t*(eye[2]-shot.z)))-1e-6);
  }
  assert.ok(shots>400,shots+' solved views');
  for (const [id,look] of Object.entries(looks)) for (const turn of [look.turn].flat()) assert.ok(Math.abs(turn)<=180,id);
}

// Every grid of the sea, that of a slow phone too, has rows close enough to hold a breaking wave: at most
// .7 m apart through the break. They run on evenly to both sides and never turn back.
for (const [columns,shares] of [...seaGrids.fine,...seaGrids.phone,seaGrids.slow]) {
  const rows=seaRows(...shares), step=rows.slice(1).map((d,i)=>d-rows[i]);
  assert.ok(columns>=150 && step.every(s=>s>0));
  // Beside the break they may widen by a seventh of the way.
  rows.slice(1).forEach((d,i)=>{ if (d>-30 && d<80) assert.ok(step[i]<.7+Math.max(0,5.9-rows[i],d-46.4)/7,`${step[i]} m between rows at ${d} m`); });
  assert.ok(rows[0]<-1300 && rows[rows.length-1]>1180);
  // onCrest() in ocean.js works out from two numbers where the rows lie.
  rows.forEach((d,i)=>{
    const j=i-shares[0]-shares[1], at=j<0 ? j*rows.pitch : rows.pitch*Math.expm1(rows.growth*j)/Math.expm1(rows.growth);
    if (i>=shares[0]) assert.ok(Math.abs(d-46.32-at)<.01,`row ${i} at ${d} m`);
  });
}
// The scene is drawn from web/gpu/shaders.json, translated from this GLSL. A shader that was
// changed here and not translated again would leave the page without its 3D view.
{
  const {readFileSync}=require('node:fs'), {createHash}=require('node:crypto'), web=require('node:path').join(__dirname,'../web/');
  const text=['ocean.js','shore.js'].map(f=>readFileSync(web+f,'utf8').replaceAll('\r\n','\n')).join('');
  const parts=[...text.match(/`(?:[^`\\]|\\.)*`/gs).filter(t=>/\b(?:uniform|varying|vec[234]|float)\b/.test(t)),...text.match(/^const [^\n]*;$/gm)];
  assert.equal(JSON.parse(readFileSync(web+'gpu/shaders.json','utf8')).source,createHash('sha256').update(parts.join('\n')).digest('hex').slice(0,16),
    'A shader changed: run research/lab/gpu/wgsl.py');
}
// What a graphics card without a shader cache has to compile. SwiftShader, and so the page gate and our renders,
// inlines every call; a loop whose body holds the wave twice took the heap of white water past 11 GB, and the
// GPU process was killed (31 Dec 2026, measured by drawing each program once in Chrome on SwiftShader).
// Each loop body holds unfolded() at most once and stays within its budget, in characters of WGSL with every
// call written out. On 31 Dec the largest loop was 77 K on main, where the heap took 112 s and 1.7 GB, and 103 K
// when it was killed. Without a loop even 170 K compiled in two seconds.
{
  const {readFileSync}=require('node:fs'), programs=JSON.parse(readFileSync(require('node:path').join(__dirname,'../web/gpu/shaders.json'),'utf8'));
  const inlined=code=>{
    const body={}, block=(t,i)=>{ let depth=1, j=i; while (depth && j<t.length) { const c=t[j++]; if (c==='{') depth++; else if (c==='}') depth--; } return t.slice(i,j-1); };
    for (const m of code.matchAll(/\nfn (\w+)\([^{]*\{/g)) body[m[1]]=block(code,m.index+m[0].length);
    const names=Object.keys(body), calls=t=>names.map(g=>[g,(t.match(new RegExp('(?<![\\w.])'+g+'\\(','g'))||[]).length]).filter(x=>x[1]);
    const size={}, copies={};
    const visit=f=>{ if (f in size) return; size[f]=body[f].length; copies[f]=/^unfolded_\d+$/.test(f) && !calls(body[f]).some(([g])=>/^unfolded_/.test(g)) ? 1 : 0;
      for (const [g,n] of calls(body[f])) if (g!==f) { visit(g); size[f]+=n*size[g]; copies[f]+=n*copies[g]; } };
    names.forEach(visit);
    let loop=0, twice=0;
    for (const f of names) for (const m of body[f].matchAll(/\bloop\s*\{/g)) {
      const t=block(body[f],m.index+m[0].length); let s=t.length, u=0;
      for (const [g,n] of calls(t)) { s+=n*size[g]; u+=n*copies[g]; }
      loop=Math.max(loop,s); twice=Math.max(twice,u);
    }
    return {total:size.main||0,loop,twice};
  };
  for (const [key,program] of Object.entries(programs)) for (const stage of ['vertex','fragment']) {
    if (!program?.[stage]?.code) continue;
    const {loop,twice}=inlined(program[stage].code);
    assert.ok(twice<=1,`${key} ${stage}: the wave ${twice} times in one loop`);
    assert.ok(loop<=72000,`${key} ${stage}: ${Math.round(loop/1000)} K in one loop`);
  }
}
console.log('Ocean checks passed');
