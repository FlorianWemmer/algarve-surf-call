// Run with node engine/ocean_check.js. No browser or forecast download.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = ['shore','surfer','ocean'].map(name=>fs.readFileSync(path.join(__dirname,`../web/${name}.js`),'utf8')).join('\n');
const {planTrips,tripAt,boxesTouch,ownKind,gradeRoads,roadRows,indexHeights,turnTo,stays,trackWay,strideTime,metresAfter,visitStages,groundAt,laneDepth,surferOf,foamFront,takeoffs,closeout,rideLine,lineAt,weightAt,leastWave,turnSpeed,spills,leapPose,losing,body,bodyOf,strokeAt,lessonOf,wadePose,seatPose,paddlePose,sitPose,ridePose,popUp,kickPose,hangPose,pronePose,slideUp,kneeDive,slidePose,slideTime,boardKinds,setPlan,setWindow,setHeights,groupHeight,crestRise,nextSetTime,setApproach,breakTime,peelTime,cruise,flightPath,complete,between,copied,assign,sameWave,propagate,profileAt,profileSize,profileRows,offshoreShift,waveProfile,offshoreDistance,fillProfiles,placeLineup,frameShot,clearView,looks,shelfProfile,shelfAt,bankTangent,straightenSpan,waveNumber,baySize,centreIndex,breakFrame,breakContour,bendAt,riderZ,survey,seaRows,seaGrids,leashOf,cordOf,tethered,losesBoard,apartOf,spillOf,apartAt,fetchPose,swimPose,tumblePose,flipped,vec,crestDrawn,crestDrawnShape,crestSeedOf,setShader,barField,barsAt,barFocus,peelDrive,peelWait,barRun,barPeaks,barsMade,bars,barSure,barTexels,barUneven,barUnevenDrawn,barOrigin,throwChance,throwOdds,surfSimilarity,plungeOf,softOf,plungeTable,plungeAt,throwsAt,waveDraws,lipSpan,lipDrop,lipTime,plungeWaves,spillLanding,spillWhite,shoreBreak,boreOnset,lipAge,lipSince,crestPlan,crestPlanAt,planRange,refractionLag,planStep,overturnFoot,overturnRows,throwFirst,peelSlope} =
  vm.runInNewContext(source.replace('/*GRID*/null','{}')+
  '\n;({planTrips,tripAt,boxesTouch,ownKind,gradeRoads,roadRows,indexHeights,turnTo,stays,trackWay,strideTime,metresAfter,visitStages,groundAt,laneDepth,surferOf,foamFront,takeoffs,closeout,rideLine,lineAt,weightAt,leastWave,turnSpeed,spills,leapPose,losing,body,bodyOf,strokeAt,lessonOf,wadePose,seatPose,paddlePose,sitPose,ridePose,popUp,kickPose,hangPose,pronePose,slideUp,kneeDive,slidePose,slideTime,boardKinds,setPlan,setWindow,setHeights,groupHeight,crestRise,nextSetTime,setApproach,breakTime,peelTime,cruise,flightPath,complete,between,copied,assign,sameWave,propagate,profileAt,profileSize,profileRows,offshoreShift,waveProfile,offshoreDistance,fillProfiles,placeLineup,frameShot,clearView,looks,shelfProfile,shelfAt,bankTangent,straightenSpan,waveNumber,baySize,centreIndex,breakFrame,breakContour,bendAt,riderZ,survey,seaRows,seaGrids,leashOf,cordOf,tethered,losesBoard,apartOf,spillOf,apartAt,fetchPose,swimPose,tumblePose,flipped,vec,crestDrawn,crestDrawnShape,crestSeedOf,setShader,barField,barsAt,barFocus,peelDrive,peelWait,barRun,barPeaks,barsMade,bars,barSure,barTexels,barUneven,barUnevenDrawn,barOrigin,throwChance,throwOdds,surfSimilarity,plungeOf,softOf,plungeTable,plungeAt,throwsAt,waveDraws,lipSpan,lipDrop,lipTime,plungeWaves,spillLanding,spillWhite,shoreBreak,boreOnset,lipAge,lipSince,crestPlan,crestPlanAt,planRange,refractionLag,planStep,overturnFoot,overturnRows,throwFirst,peelSlope})');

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
  // Who falls is seen from his own head until .3 s before it, never in it; a film never cuts to a shot under 1.5 s.
  for (let turn=0;turn<40;turn++) for (let time=2;time<=15;time+=.25) for (const end of ['fall','off','kick']) {
    const shots=reelAt({...set,rides:[ride(time,end)]},turn), falls=end!=='kick';
    for (const s of shots) {
      assert.ok(s.length>=1.5,`turn ${turn}, a ride of ${time} s (${end}): ${s.name} lasts ${s.length.toFixed(2)} s`);
      if (falls && (s.name==='eyes' || s.name==='nose')) assert.ok(s.start+s.length*s.pace<=time-.29,`turn ${turn}, a fall after ${time} s: ${s.name} until ${(s.start+s.length*s.pace).toFixed(2)} s`);
    }
  }
  // A round without a single shot (here: no view works anywhere, and only Tonel has a wave) goes on to the next beach
  // instead of cutting to no shot, which stopped the drawing loop (1 Jan 2027); with no shot anywhere the curtain stays
  // closed, after one look round the coast.
  {
    const film=vm.runInNewContext(read('web/cinema.js')+'\n;({direct,reelViews})',{});
    for (const name of Object.keys(film.reelViews)) film.reelViews[name]=()=>null;
    for (const [waves,seen] of [[id=>id==='tonel','tonel'],[()=>false,null]]) {
      let at=null, gone=0, takes=0;
      const stage={uniforms:{clock:{value:0}},go:id=>{ at=id; gone++; return {...set,name:id,rides:[]}; },rides:()=>waves(at) ? [ride(9,'kick')] : [],
        curtain(){},announce(){},hold(){},prepare(){},nextWave:()=>0,surfer:()=>surfer,water:()=>0,ground:()=>0,settled:()=>true};
      const director=film.direct(stage);
      director.start('arrifana',false);
      for (let i=0;i<600;i++) { const take=director.step(.05); if (take) { takes++; assert.ok([...take.eye,...take.look].every(Number.isFinite)); } }
      assert.ok(seen ? takes>500 && gone>1 : !takes && gone===reelPlaces.length,`the film with waves at ${seen}: ${takes} pictures, ${gone} beaches set up, last ${at}`);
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
  // One in five of the good ones falls without meaning to, and about half of those who still learn. Nobody rides a ripple, a short board least of all.
  const slips=(from,to)=>{ const all=Array.from({length:600},(_,n)=>surferOf(n,1.2)).filter(w=>w.skill>=from && w.skill<to && w.kind!=='body'); return all.filter(who=>{ const l=rideLine(front,()=>({d:29,height:1.4}),spots[0],who,{speed:5}); return l.end==='fall'; }).length/all.length; };
  assert.ok(slips(.85,1)>.06 && slips(.85,1)<.25 && slips(0,.5)>.25 && slips(0,.5)<.65,`${slips(.85,1)} ${slips(0,.5)}`);
  assert.ok(leastWave({kind:'long'},1)<leastWave({kind:'short'},1) && leastWave({kind:'long'},2)===1.3 && leastWave({kind:'short'},1)>1);
  // Nearly every ride ends in the water, most of them on purpose, and hardly anybody turns out on his feet. Nobody goes round
  // at the lip who is too slow for it: an average surfer does it less than somebody good, and a learner never.
  {
    const ends={}, tops=[0,0,0], count=[0,0,0];
    for (let n=0;n<600;n++) {
      const who=surferOf(n,1.5), line=rideLine(front,()=>({d:29,height:1.5}),spots[0],who,{speed:5}), level=who.skill<.4 ? 0 : who.skill<.7 ? 1 : 2;
      if (who.kind==='body') { assert.ok(!line.exit); continue; }
      assert.equal(line.end==='off',!!line.exit);
      ends[line.exit ?? line.end]=(ends[line.exit ?? line.end] ?? 0)+1;
      count[level]++; tops[level]+=line.moves.filter(m=>m.kind==='top' && m.swing<-1).length/Math.max(1,line.time/10);
    }
    const all=count[0]+count[1]+count[2], own=(ends.sit ?? 0)+(ends.hop ?? 0)+(ends.dive ?? 0), each=tops.map((v,i)=>v/count[i]);
    assert.ok(own/all>.45 && ends.fall/all>.15 && ends.fall<own && ends.kick>0 && ends.kick/all<.05 && ends.sit && ends.hop && ends.dive,JSON.stringify(ends));
    assert.ok(each[0]<.05 && each[1]<each[2] && each[2]>.5 && each[2]<2.5,`turns at the lip in ten seconds ${each}`);
    assert.ok(turnSpeed(2,1)>turnSpeed(1,1) && turnSpeed(1.5,1)>turnSpeed(1.5,0));
  }

  // The better somebody surfs, the further the board comes round at the lip. The weight is on the back foot there and on the
  // front one between the turns, and neither the body nor the heading jumps, however short a turn is.
  {
    const who=crowd(1.4).find(w=>w.kind==='short'), turning=[.2,.55,.9].map(skill=>{
      let widest=0;
      for (let n=0;n<40;n++) {
        const line=rideLine(front,()=>({d:29,height:1.4}),spots[0],{...who,skill,n},{speed:5}), {moves}=line, tops=moves.filter(m=>m.kind==='top' && m.to<line.time);
        assert.ok(moves.every((m,i)=>m.from<m.peak && m.peak<m.to && m.power>=0 && m.power<=1 && (!i || m.from>=moves[i-1].to-1e-6)),'moves out of order');
        assert.ok(line.points.every((q,i)=>Number.isFinite(q.yaw) && q.pace>0 && (!i || Math.abs(q.yaw-line.points[i-1].yaw)<.4)),'heading jumps');
        for (const m of tops) widest=Math.max(widest,-m.swing);
        let last=null, [fore,aft]=[-1,1];
        for (let t=line.pop;t<line.time;t+=1/60) {
          const w=weightAt(line,t,{skill});
          if (last) for (const k in w) assert.ok(Math.abs(w[k]-last[k])<.25,`${k} jumps at ${t} of ${skill} ${n}: ${JSON.stringify(moves.filter(m=>m.to>t-1 && m.from<t+1))}`);
          last=w; fore=Math.max(fore,w.fore); aft=Math.min(aft,w.fore);
        }
        if (skill>.8 && tops.some(m=>m.power>.5)) assert.ok(fore>.25 && aft<-.45,`weight ${aft} to ${fore}`);
      }
      return widest;
    });
    assert.ok(turning[0]<.7 && turning[0]<turning[1] && turning[1]<turning[2] && turning[2]>1.4,`turns at the lip ${turning}`);
  }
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
  const own=['sit','hop','dive'].flatMap(exit=>crowd(1).slice(0,24).map((who,wave)=>spillOf(who,{wave,way:wave%2 ? 1 : -1,exit,height:1.6,room:13.6})));
  for (const exit of ['sit','hop','dive']) check(exit,t=>leapPose(exit,t,1),1.5,{loose:.06});
  const caught=['bail','held'].flatMap(cause=>[1,-1].flatMap(side=>[true,false].flatMap(flips=>Object.keys(boardKinds).map(kind=>apartOf({kind},{cause,side,flips,up:2,room:12})))));
  for (const plan of [...falls,...own,...caught]) {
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
    near(height(i),Math.sqrt(stable+(incident**2-stable)*Math.exp(-.08*2*i/depth)),incident/339);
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
// A broken wave stands no taller than .78 of the depth, on a steep bed too (1:15 to 1:50), and the gentle bed still
// keeps its long bore: it is not cut to the cap there.
for (const slope of [1/15,1/30,1/50]) {
  const depths=Array.from({length:160},(_,i)=>Math.max(.05,3-slope*2*i)), {height,rollers}=shelf(depths,.78*3);
  for (let i=1;i<160 && depths[i]>.1;i++) if (rollers[i]) assert.ok(height(i)<=.78*depths[i]+.78*3/339+1e-9,`H/h ${(height(i)/depths[i]).toFixed(2)} at ${depths[i].toFixed(2)} m on 1:${(1/slope).toFixed(0)}`);
}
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
// The crest varies along its length but keeps the forecast in the middle and on average: the one the riders go by
// and the drawn one, on every beach.
for (const [crest,low] of [[(x,phase,uneven)=>crestRise(x,phase,uneven),.5],...['','amado','tonel','arrifana'].map(id=>{
  const [x,y]=crestSeedOf(id), sea={crestSeed:{value:{x,y,z:0}}};
  return [(at,phase,uneven)=>crestDrawn(at,phase,uneven,sea),.35];
})]) for (const uneven of [.1,.4]) {
  let sum=0, count=0;
  for (let wave=0;wave<200;wave++) {
    near(crest(0,2*Math.PI*wave,uneven),1);
    for (const side of [-1.5,1.5]) near(crest(80,2*Math.PI*wave+side,uneven),crest(80,2*Math.PI*wave,uneven));
    for (let x=-400;x<=400;x+=4) { const rise=crest(x,2*Math.PI*wave,uneven); assert(rise>low && rise<1.6); sum+=rise; count++; }
  }
  assert(Math.abs(sum/count-1)<.01,`mean ${sum/count}`);
}
// No two beaches and no two waves have their drawn highs in the same places, and no grid of them: the highs of a
// beach break stand 20 to 70 m apart, as the short bands make them (Lead, 1 Jan 2027: every 33 to 36 m on trial b).
{
  const seeds=['amado','tonel','zavial-point','arrifana','beliche'].map(id=>crestSeedOf(id));
  for (const [i,s] of seeds.entries()) for (const t of seeds.slice(i+1)) assert(Math.hypot(s[0]-t[0],s[1]-t[1])>.05);
  const gaps=[], lows=[];
  for (const [sx,sy] of seeds) {
    const sea={crestSeed:{value:{x:sx,y:sy,z:0}}};
    for (let wave=0;wave<40;wave++) {
      const row=[]; for (let x=-150;x<=150;x++) row.push(crestDrawn(x,2*Math.PI*wave,.5,sea));
      let last=null, low=row[0];
      for (let i=1;i<row.length-1;i++) { low=Math.min(low,row[i]); if (row[i]>=row[i-1] && row[i]>row[i+1] && row[i]-low>.04) { if (last!=null) gaps.push(i-last); last=i; low=row[i]; } }
      lows.push(...row.filter((_,i)=>Math.abs(i-150)>40));
    }
  }
  const sorted=gaps.sort((a,b)=>a-b), q=p=>sorted[Math.floor(p*(sorted.length-1))];
  assert(q(.1)>=18 && q(.5)>=28 && q(.5)<=50 && q(.9)>=55 && q(.9)<=80,`highs apart ${q(.1)}/${q(.5)}/${q(.9)} m`);
  // The low sections sit lower than the high ones stand up: a twentieth of the crest at .62 of the forecast or less.
  lows.sort((a,b)=>a-b);
  assert(lows[Math.floor(.05*lows.length)]<=.62 && lows[0]>=.35 && lows[lows.length-1]<=1.6);
}
// The shader's crest is the drawn one: crestWaves() and crestRise() of setShader, read as JS lane by lane.
{
  const glsl=setShader.replace(/\/\/[^\n]*/g,''), body=name=>{ const at=glsl.indexOf(name+'('); return glsl.slice(glsl.indexOf('{',at)+1,glsl.indexOf('\n}',at)); };
  const waves=body('float crestRise'), own=body('vec4 crestWaves');
  const [,A,B]=own.match(/u=fract\(([\d.]+)\*w\+crestSeed\.x\), v=fract\(([\d.]+)\*w\+crestSeed\.y\)/), sum=own.slice(own.indexOf('return ')+7,own.lastIndexOf(';'));
  const lane=new Function('X','w','u','v','cos','return '+sum);
  const fract=v=>v-Math.floor(v);
  for (const [sx,sy,sz] of [[0,0,0],[.31,.77,0],[.9,.05,.15]]) {
    const data=new Uint8Array(4*barTexels);
    for (let i=0;i<barTexels;i++) { const x=i-511.5, top=Math.exp(-(((x-40)/30)**2)); data.set([128,Math.round(255*(1-sz*(1-top))),128,sz ? 255 : 0],4*i); }
    const sea={bankLine:{value:{image:{data}}},crestSeed:{value:{x:sx,y:sy,z:sz ? 1/sz : 0,w:.45}}};
    const W=(x,n)=>[n,n+1,n,n+1].map((w,i)=>lane(i<2 ? x : 0,w,fract(A*w+sx),fract(B*w+sy),Math.cos));
    const js=waves.replace(/vec4 b=crestWaves\(x,n\), bar=texture2D\(bankLine,[^;]*;/,'let b=W(x,n), bar={x:barsAt(sea,x,0),y:barsAt(sea,x,1),w:barsAt(sea,x,3)};')
      .replace(/\bfloat /g,'let ').replace(/\bb\.([xyzw])/g,(_,c)=>`b[${'xyzw'.indexOf(c)}]`);
    assert(!/vec|texture/.test(js),js);
    const rise=new Function('x','phase','out_','W','sea','barsAt','uneven','crestSeed','mix','smoothstep','clamp','abs','max','tanh','exp','floor',
      'let lag;'+js.replace(/return ([^;]*);\s*$/,'return [$1,lag];'));
    const sm=(a,b,x)=>smooth(x,a,b), mix=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
    for (let i=0;i<400;i++) {
      const x=-200+i, phase=.37*i, [g]=rise(x,phase,30,W,sea,barsAt,.3,sea.crestSeed.value,mix,sm,clamp,Math.abs,Math.max,Math.tanh,Math.exp,Math.floor);
      near(g,crestDrawn(x,phase,.45,sea),1e-6);
    }
  }
}
// The drawn crest turns smoothly along its length, with no corner where it passes its mean or turns over a mapped
// peak (trial c2: a dark crease across the open swell at Zavial). A corner shows as a second difference that grows as
// the step shrinks; between the texels of the bars' texture (linear from one to the next) it stays bounded.
{
  let worst=0;
  for (const [sx,sy,sz] of [[0,0,0],[.31,.77,0],[.9,.05,.15]]) {
    const data=new Uint8Array(4*barTexels);
    for (let i=0;i<barTexels;i++) { const x=i-511.5, top=Math.exp(-(((x-40)/30)**2)); data.set([128,Math.round(255*(1-sz*(1-top))),128,sz ? 255 : 0],4*i); }
    const sea={bankLine:{value:{image:{data}}},crestSeed:{value:{x:sx,y:sy,z:sz ? 1/sz : 0}}}, h=.002;
    for (let wave=0;wave<12;wave++) for (let x=-150.13;x<=150;x+=.173) if (Math.abs(x-Math.round(x-.5)-.5)>=.05) {
      const at=v=>crestDrawn(v,2*Math.PI*wave,.5,sea);
      worst=Math.max(worst,Math.abs(at(x+h)-2*at(x)+at(x-h))/(h*h));
    }
  }
  assert(worst<1,`a corner in the drawn crest: ${worst.toFixed(2)} per square metre`);
}
// Over the mapped bars (engine/beachmap.py, BANKS) the crest takes their shape: the home peak keeps the forecast face,
// nothing stands more than 10% above it, another peak at most as high and less when less sure, and refraction makes no
// energy. The break peels at the filmed pace and throws whole sections now and then. A beach that peels as one long
// wall goes one way only. A day of close-outs stays one wall, and a beach without bars breaks as before.
{
  const {execFileSync}=require('node:child_process');
  const lineups=JSON.parse(execFileSync('python3',['-c','import sys; sys.path.insert(0,"engine"); import beachmap, json; print(json.dumps(beachmap.lineups()))'],{cwd:path.join(__dirname,'..')}));
  const kept=survey.lineups;
  survey.lineups=lineups;
  const sea={bankLine:{value:{image:{data:new Uint8Array(4*barTexels).map((_,i)=>i%4===2 ? 128 : 0)}}},closing:{value:.2},peelGain:{value:.1},
    face:{value:1},omega:{value:2*Math.PI/12},k:{value:.1}};
  // Without bars: the drawn crest's two slow bands (crestSlow of web/ocean.js), pinned in the middle as its height is,
  // times 2.375; the middle at its own bank on an open day (.375), and what the close-outs add.
  const slowBands=(x,phase)=>.40625*Math.cos(.0703125*x-.19*phase)+.203125*Math.cos(.0390625*x+.13*29-Math.PI/2);
  const before=(x,bank,crossed,phase,closing)=>{
    const openWall=1-smooth(closing,.15,.6);
    return .375*openWall+2.375*(slowBands(x,phase)-slowBands(0,phase)*Math.exp(-((x/20)**2)))+.046875*Math.sin(.65*x+crossed*.45)+.68*closing*(1-openWall);
  };
  // Where white water starts on its own along 120 m of crest: the run past the bank at which each place breaks, and the
  // places that break half a second or more before what lies between them and the next earlier start (as the Mac's
  // wave check counts them, research/lab/wavecheck/analyse.py).
  const startsOf=(onset,speed)=>{
    const xs=[], r=[];
    for (let x=-60;x<=60;x+=.25) { xs.push(x); r.push(onset(x)); }
    const found=[];
    for (let i=0;i<r.length;i++) {
      if ((i && r[i-1]<=r[i]) || (i<r.length-1 && r[i+1]<r[i])) continue;
      let left=r[i], right=r[i];
      for (let j=i-1;j>=0 && r[j]>=r[i];j--) left=Math.max(left,r[j]);
      for (let j=i+1;j<r.length && r[j]>=r[i];j++) right=Math.max(right,r[j]);
      if (Math.min(left,right)-r[i]>=.5*speed || (i===0 || i===r.length-1 ? false : found.length===0 && r[i]===Math.min(...r))) found.push(xs[i]);
    }
    return found;
  };
  const spreadOf=values=>{ const mean=values.reduce((a,b)=>a+b,0)/values.length; return Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/values.length); };
  const rad=Math.PI/180, mapped=new Set(), jumps=new Set(), ahead=[];
  for (const [id,lineup] of Object.entries(lineups)) for (const face of [.8,1.6,2.6]) {
    sea.face.value=face;
    sea.k.value=waveNumber(12,face);
    let made;
    for (const closing of [0,.3,.5,.75,.9]) {
      sea.closing.value=closing;
      made=barField(sea,{id,lateral:lineup.home},face,1-smooth(closing,.15,.6));
      // The beach's own bands, and the bars' dip of the crest between their peaks, as setTrains() sets them.
      const [sx,sy]=crestSeedOf(id), own={crestSeed:{value:{x:sx,y:sy,z:0}}};
      const dip=made ? made.on*made.excess : 0;
      sea.crestSeed={value:{x:sx,y:sy,z:dip>1e-3 ? 1/dip : 0}};
      const on=made ? made.on : 0, full=on===1, uneven=made ? barUneven(sea,.4) : .4, peaks=barPeaks(sea);
      // The peaks handed to the riders: the home peak first at the forecast face, none higher, each breaking further
      // out than its shoulders; on a beach with peaks 5 to 25 m (Lead, 31 Dec 2026). None on a day of close-outs.
      if (!made || closing>=.6) assert.equal(peaks.length,0);
      else {
        assert(peaks[0].x===0 && Math.abs(peaks[0].height-1)<1e-9 && peaks.every(p=>p.height<=1+1e-9 && p.ahead>=0 && p.weight===on));
        if (!lineup.wall && !closing) assert(peaks[0].ahead>=5 && peaks[0].ahead<=25,`${id}: the peak breaks ${peaks[0].ahead.toFixed(0)} m further out at ${face} m`);
        ahead.push(peaks[0].ahead);
      }
      // The bars alone: nothing more than 10% above the forecast, and no energy made. With the bands of crestRise() the
      // crest is as uneven where it is seen as the bands alone would make it, no less (Lead, 31 Dec 2026).
      let sum2=0, count=0;
      for (let x=-400;x<=400;x+=5) {
        const rise=crestRise(x,0,0,sea);
        if (full) assert(rise<=1.1,`${id}: the crest stands ${(100*rise-100).toFixed(0)}% above the forecast at ${x} m`);
        sum2+=rise*rise; count++;
      }
      if (made) {
        const heights=[], alone=[], drawn=[], bands=[], lifted=barUnevenDrawn(sea,.4);
        for (let wave=0;wave<8;wave++) for (let x=-bars.seen;x<=bars.seen;x+=5) {
          heights.push(crestRise(x,2*Math.PI*wave,uneven,sea)); alone.push(crestRise(x,2*Math.PI*wave,.4));
          drawn.push(crestDrawn(x,2*Math.PI*wave,lifted,sea)); bands.push(crestDrawn(x,2*Math.PI*wave,.4,own));
        }
        // Peaks form over the bars: where a seen one counts in full, no wave has a low section over it.
        if (full) for (const p of made.peaks) if (p.sure===1 && Math.abs(p.x)<=bars.seen) for (let wave=0;wave<8;wave++)
          assert(crestDrawnShape(p.x,2*Math.PI*wave,sea)>-.02 && crestDrawnShape(p.x,2*Math.PI*wave,own)<1.5,`${id}: a low over the peak at ${p.x} m`);
        const share=v=>spreadOf(v)/(v.reduce((a,b)=>a+b,0)/v.length);
        if (process.env.SHOW_UNEVEN) console.log(id,face,closing,uneven.toFixed(3),share(heights).toFixed(3),share(alone).toFixed(3),lifted.toFixed(3),share(drawn).toFixed(3),share(bands).toFixed(3));
        assert(share(heights)>=.97*share(alone),`${id}: the crest ${share(heights).toFixed(3)} as uneven as the bands alone, ${share(alone).toFixed(3)}`);
        assert(share(drawn)>=.97*share(bands),`${id}: the drawn crest ${share(drawn).toFixed(3)} as uneven as its bands alone, ${share(bands).toFixed(3)}`);
      }
      for (let wave=0;wave<60;wave++) {
        const phase=2*Math.PI*wave;
        near(crestRise(0,phase,uneven,sea),1);
        const drives=[], old=[];
        for (let x=-300;x<=300;x+=3) { drives.push(peelDrive(sea,x,29,wave,phase)); old.push(before(x,29,wave,phase,closing)); }
        if (!made) drives.forEach((d,i)=>near(d,old[i],.0101));
        // Without bars the middle of the line-up, where the forecast face stands, breaks at its own bank on every wave of
        // an open day (within the ripple and the table's 8 bits), and the sections stand where the drawn crest's slow
        // bands are highest (Derakhti et al. 2020: the break starts at the crest's highest point).
        if (!made && closing<=.15) {
          assert(Math.abs(peelDrive(sea,0,29,wave,phase)-.375)<=.0571,`${id}: the middle breaks ${((.375-peelDrive(sea,0,29,wave,phase))/.065).toFixed(0)} m past its bank`);
          for (const x of [-90,-45,30,75]) near(peelDrive(sea,x,29,0,phase)-peelDrive(sea,0,29,0,phase),2.375*(slowBands(x,phase)-slowBands(0,phase)*Math.exp(-((x/20)**2)))+.046875*(Math.sin(.65*x)),.0202);
        }
        if (closing>.7) assert(spreadOf(drives)<=spreadOf(old)+1e-9,`${id}: a day of close-outs is no wall`);
      }
      if (full) assert(sum2/count<=1,`${id}: the bars make energy`);
    }
    if (!made) continue;
    mapped.add(id);
    made=barField(sea,{id,lateral:lineup.home},face,1);
    for (const {x:at,sure} of lineup.peaks) {
      const x=at-lineup.home;
      if (Math.abs(x)>=48 && Math.abs(x)<=400) assert(barFocus(sea,x)<=1-made.excess*(1-barSure[sure])+.01,`${id}: the peak at ${x} m stands too high`);
    }
    // The table the shader reads holds what barField() worked out, to its 8 bits, at every texel.
    for (let i=0;i<barTexels;i++) {
      const x=i-511.5, {gap}=made.at(x), run=barRun(made,x), minor=(made.wall ? 1e3 : bars.minor)+gap;
      const closing=sea.closing.value, openWall=1-smooth(closing,.15,.6);
      const exact=.375-Math.min(2.875,made.gain*Math.min(run,minor))+.68*closing*(1-openWall);
      if (exact>-2.5) near(barOrigin(barsAt(sea,x,0)),exact,.0101);
    }
    // A crest bent in plan (crestPlan(), b) by as much as the beds bend it, 10 m in 60: where it leads it waits in the
    // table as many metres as it leads, where it lags it breaks later of itself, and the break starts where it started
    // on the straight crest.
    {
      const data=sea.bankLine.value.image.data, plan=x=>-10*Math.sin(x/37)**2+6*Math.sin(x/23);
      const gain=sea.peelGain.value, onset=x=>(.375-peelDrive(sea,x,29,0,0))/gain;
      const first=f=>{ let best=Infinity, at=0; for (let x=-60;x<=60;x+=.5) if (f(x)<best) { best=f(x); at=x; } return at; };
      const straight=Array.from({length:241},(_,i)=>onset(i/2-60)), was=first(x=>straight[2*x+120]);
      for (let i=0;i<barTexels;i++) data[4*i+2]=Math.round(128+1.5*plan(i-511.5));
      barField(sea,{id,lateral:lineup.home},face,1);
      const closing=sea.closing.value, openWall=1-smooth(closing,.15,.6);
      // The table holds the break without the wait (the bore's white inshore follows the crest), peelWait() adds it.
      const table=x=>{ const {gap}=made.at(x), run=barRun(made,x), minor=(made.wall ? 1e3 : bars.minor)+gap;
        return .375-Math.min(2.875,made.gain*Math.min(run,minor))+.68*closing*(1-openWall); };
      const exact=x=>table(x)+gain*Math.min(0,crestPlanAt(sea,x));
      for (let i=0;i<barTexels;i+=3) if (table(i-511.5)>-2.5 && table(i-511.5)<2.5) near(barOrigin(barsAt(sea,i-511.5,0)),table(i-511.5),.0101);
      for (let i=0;i<barTexels;i+=3) if (exact(i-511.5)>-2.5 && table(i-511.5)<2.5) {
        const [late,waited]=peelWait(sea,i-511.5);
        near(late,exact(i-511.5),.0101); assert(waited<=0 && Math.abs(waited-gain*Math.min(0,crestPlanAt(sea,i-511.5)))<1e-9);
      }
      // Without mapped bars (a of bankLine 0) nothing waits: a leading crest breaks as it arrives (Zavial point).
      { const keep=Array.from({length:barTexels},(_,i)=>data[4*i+3]);
        for (let i=0;i<barTexels;i++) data[4*i+3]=0;
        for (let x=-60;x<=60;x+=7.5) near(peelWait(sea,x)[1],0,1e-12);
        keep.forEach((v,i)=>{ data[4*i+3]=v; }); }
      // Unless the table is at its end (barByte()). Both tables are rounded to 8 bits.
      for (let x=-60;x<=60;x+=.5) if (exact(x)>-2.5) assert(onset(x)+crestPlanAt(sea,x)>=straight[2*x+120]-.0201/gain,`${id}: a leading part breaks sooner at ${x}`);
      const now=first(x=>onset(x)+crestPlanAt(sea,x));
      assert(source.includes('late=max(origin+bar.w*peelGain*min(0.,170.*bar.z-${planRange.toFixed(4)}),-2.56);') && source.includes('crestSeam=seam-waited;')
        && source.includes('section=crestSeam;') && !/\+wait\(/.test(source),'the wait of a leading crest is the break\'s, not the bore\'s');
      // A face that leans past upright keeps its normal level as seen from in front, not turned round to face the crest.
      assert(source.includes('if(n.y<0.) n=dot(n,v)>0. ? normalize(vec3(n.x,1.e-3,n.z)) : -n;'),'an overhanging face is not lit as its back');
      assert(Math.abs(now-was)<=3,`${id} at ${face} m: the break starts at ${now} m on the bent crest, at ${was} m on the straight one`);
      for (let i=0;i<barTexels;i++) data[4*i+2]=128;
      made=barField(sea,{id,lateral:lineup.home},face,1);
    }
    const R=x=>made.at(x).run;
    // The home peak goes white where the scene's face is highest, 6 m outside the bank, and a wave breaks from few
    // starts: one on a wall, at most two in 120 m elsewhere (the Mac's wave check, 31 Dec 2026, found 2 to 6).
    near(barRun(made,0),made.at(0).gap-bars.lead);
    for (let wave=0;wave<12;wave++) {
      const starts=startsOf(x=>(.375-peelDrive(sea,x,29,wave,2*Math.PI*wave))/sea.peelGain.value,sea.omega.value/sea.k.value);
      assert(starts.length<=(lineup.wall ? 1 : 2),`${id}: ${starts.length} starts in 120 m at ${starts.map(x=>x.toFixed(0))}`);
    }
    if (lineup.wall) {
      // One way only: towards the way it peels the run grows, and drops only where a new section starts. The far side
      // of an A-frame would fall gently for many metres.
      const way=lineup.wall==="L" ? 1 : -1, steps=[];
      for (let x=-508;x<508;x+=4) steps.push(R(x+4*way)-R(x));
      const rise=steps.filter(d=>d>0).sort((a,b)=>a-b)[steps.filter(d=>d>0).length>>1], gentle=d=>d<-1e-6 && d>-1.5*rise;
      assert(rise>0 && steps.every((d,i)=>!(gentle(d) && gentle(steps[i+1] ?? 0))),`${id}: an A-frame`);
      continue;
    }
    // The break runs from the home peak along its crest at the peel angle, the run past the bank growing tan(a) per
    // metre, so that with its sections it goes at 1.45 times 1.1 sqrt(g H) along the crest.
    const slope=Math.min(R(8)-R(0),R(-8)-R(0))/8, crest=sea.omega.value/sea.k.value, root=Math.sqrt(9.81*face);
    const thrown=bars.cell/(bars.cell-(bars.section[0]+bars.section[1])/2), free=a=>Math.abs(slope-Math.tan(a*rad))>1e-3;
    assert(slope>=Math.tan(bars.angle[0]*rad)-1e-3 && slope<=Math.tan(bars.angle[1]*rad)+1e-3,`${id}: peel angle ${Math.atan(slope)/rad}`);
    if (free(bars.angle[0]) && free(bars.angle[1])) near(crest/slope,thrown*bars.pace*root,.01);
    // In jumps: the peak itself starts as one point, and along a long side about 2 in 6.5 of it throws at once, in
    // sections 1 to 3 faces long, and the rest peels at the steady pace. Measured on a straight side of 2 km.
    near(barRun(made,0),R(0)+made.at(0).gap);
    const side={...made,at:x=>({run:made.slope*x,top:0,gap:0})}, flats=[];
    let flat=0, rise=0, length=0, here=0, last=barRun(side,0,1);
    for (let x=.25;x<=2000;x+=.25) {
      const run=barRun(side,x,1);
      if (Math.abs(run-last)<1e-6) { here+=.25; flat+=.25; }
      else if (here) { flats.push(here); here=0; }
      rise+=Math.abs(run-last); length+=.25; last=run;
    }
    jumps.add(id);
    assert(flat/length>.2 && flat/length<.42,`${id}: ${(100*flat/length).toFixed(0)}% thrown at once`);
    const middle=flats.sort((a,b)=>a-b)[flats.length>>1]/face, steady=crest*(length-flat)/rise/root;
    assert(middle>=1 && middle<=3,`${id}: sections ${middle.toFixed(1)} faces long`);
    if (free(bars.angle[0]) && free(bars.angle[1])) assert(Math.abs(steady/bars.pace-1)<.12,`${id}: a steady peel at ${steady.toFixed(2)} sqrt(g H)`);
  }
  // Beaches without bars: a few peaks, not a start every 30 m.
  {
    const bare={...sea,bankLine:{value:{image:{data:new Uint8Array(4*barTexels)}}},closing:{value:0},peelGain:{value:.065}};
    let total=0;
    for (let wave=0;wave<40;wave++) total+=startsOf(x=>(.375-peelDrive(bare,x+97*wave,29,wave,2*Math.PI*wave))/.065,4.4).length;
    assert(total/40<=2,`${(total/40).toFixed(1)} starts in 120 m without bars`);
  }
  // A day of close-outs: the lip lets go first where the crest stands highest among its bands, and from few places, as
  // the throw table in waveMaps() has it (throwFirst()). A start every 5 faces wherever the crest was gave 5 to 7 in
  // 120 m (the Mac's wave check of trial c2, Arrifana, Amado and Praia da Rocha on 1 to 3 Jan).
  {
    const keep={closing:sea.closing.value,face:sea.face.value,k:sea.k.value,omega:sea.omega.value,seed:sea.crestSeed};
    Object.assign(sea.closing,{value:.6}); sea.face.value=2.4; sea.omega.value=2*Math.PI/14; sea.k.value=waveNumber(14,2.4);
    const speed=sea.omega.value/sea.k.value;
    for (const id of ['arrifana','amado','zavial-point']) {
      const made=barField(sea,{id,lateral:lineups[id].home},2.4,1-smooth(.6,.15,.6)), [sx,sy]=crestSeedOf(id), dip=made ? made.on*made.excess : 0;
      sea.crestSeed={value:{x:sx,y:sy,z:dip>1e-3 ? 1/dip : 0,w:.5}};
      let total=0, onHigh=0, count=0;
      for (let wave=90;wave<102;wave++) {
        const m=2*Math.PI*wave, from=new Map();
        const at=t=>{ const key=t.toFixed(2); if (!from.has(key)) from.set(key,Math.max(throwFirst(sea,t,m),(.375-peelDrive(sea,t,29,0,m))/sea.peelGain.value)); return from.get(key); };
        const run=x=>{ let r=1e4; for (let i=-30;i<=30;i++) r=Math.min(r,at(x+.4*i)+peelSlope*Math.abs(.4*i)); return r; };
        const starts=startsOf(run,speed);
        total+=starts.length;
        // Where the crest alone starts it (the peel would have it at least .25 m sooner), it stands at a high of its bands.
        const shape=x=>crestDrawnShape(x,m,{crestSeed:sea.crestSeed});
        for (const x of starts) if (Math.abs(x)<55 && throwFirst(sea,x,m)>=(.375-peelDrive(sea,x,29,0,m))/sea.peelGain.value+.25) {
          let top=x; for (let t=x-4;t<=x+4;t+=.25) if (shape(t)>shape(top)) top=t;
          count++; if (Math.abs(top-x)<3.9) onHigh++;
        }
      }
      assert(total/12<=3,`${id}: a close-out starts ${(total/12).toFixed(1)} times in 120 m`);
      for (let wave=90;wave<102;wave++) near(throwFirst(sea,0,2*Math.PI*wave),-7,1e-9);
      assert(count>=3 && onHigh>=.8*count,`${id}: ${count-onHigh} of ${count} close-out starts not on a high of the crest`);
      if (process.env.SHOW_THROWS) console.log(id,'starts',total/12,'judged',count,'on a high',onHigh);
    }
    Object.assign(sea.closing,{value:keep.closing}); sea.face.value=keep.face; sea.k.value=keep.k; sea.omega.value=keep.omega; sea.crestSeed=keep.seed;
  }
  assert.equal(mapped.size,11);
  if (process.env.SHOW_AHEAD) console.log('ahead',Math.min(...ahead).toFixed(1),Math.max(...ahead).toFixed(1));
  assert(jumps.size>=8,`sections tested at ${jumps.size} beaches`);
  survey.lineups=kept;
}
// The crest's plan, b of bankLine: none before it is baked, and what phaseAt() and offset() read is the plan to half
// a step (1/3 m) plus what linear filtering between metres adds, at every texel.
{
  const data=new Uint8Array(4*barTexels).map((_,i)=>i%4===2 ? 128 : 0);
  const sea={bankLine:{value:{image:{data}}},k:{value:.1},incidence:{value:{x:.3,y:.95,z:1}}};
  for (const x of [-511.5,-40,0,17.3,511.5]) near(crestPlanAt(sea,x),0,1e-9);
  crestPlan(sea);
  const wiggle=x=>-smooth(x*x,0,400)*(.28*Math.sin(.087*x+1.16)+.12*Math.sin(.28*x))/(.1*.95);
  for (let x=-511.5;x<=511.5;x+=.25) near(crestPlanAt(sea,x),wiggle(x),.34+.02);
  for (let i=0;i<barTexels;i++) near(crestPlanAt(sea,i-511.5),wiggle(i-511.5),1/3+1e-3);
  // Nothing else in the table moves.
  assert([...data].every((v,i)=>i%4===2 || v===0));
  // Refraction on the synthetic beach, 10 cm deeper per metre, the 1 m isobath at q=-10 m. Even sand bends no crest.
  const kept=survey.beaches.test, beach={id:'test',facing:0}, arc=new Float32Array(baySize);
  survey.beaches.test=Array.from({length:81*81},(_,i)=>-20*(Math.floor(i/81)-39));
  const xs=[...refractionLag(beach,-10,0,arc,0,.78,12)].map((p,j)=>[planStep*j-512,p]);
  for (const [x,p] of xs) if (Math.abs(x)<=400) near(p,0,.05);
  // 1 m shallower water west of x=-110 m, from 10 m outside the bank out: the crest lags there by the time it loses,
  // about 5 m, and not where the water is as before. It bends no more steeply than one in one, and keeps its heading
  // at the home peak.
  survey.beaches.test=Array.from({length:81*81},(_,i)=>-20*(Math.floor(i/81)-39)+((i%81-40)*20<-100 && Math.floor(i/81)>40 ? 10 : 0));
  const shoal=refractionLag(beach,-10,0,arc,0,.78,12), at=x=>shoal[Math.round((x+512)/planStep)];
  assert(at(-300)>4 && at(-300)<6 && Math.abs(at(-150)-at(-300))<.1 && Math.abs(at(-60))<.3 && Math.abs(at(60))<.3,`${[-300,-150,-60,60].map(at)}`);
  for (let j=1;j<shoal.length;j++) assert(Math.abs(shoal[j]-shoal[j-1])<=planStep+1e-9);
  near(at(0),0,.05);
  near((at(8)-at(-8))/16,0,.01);
  // Land on the west from x=-180 m: the crest stops at the land and wraps out to it, one in one at most.
  survey.beaches.test=Array.from({length:81*81},(_,i)=>(i%81-40)*20<=-180 ? 100 : -20*(Math.floor(i/81)-39));
  const cliff=refractionLag(beach,-10,0,arc,0,.78,12), by=x=>cliff[Math.round((x+512)/planStep)];
  assert(by(-260)>40 && by(-260)<=by(-180)+80+1e-9 && Math.abs(by(100))<.3,`${[-260,-180,100].map(by)}`);
  // Baked with the beach: the table holds the plan and the wiggle to half a step, within the range.
  const bay={...sea,incidence:{value:{x:0,y:1,z:0}}};
  crestPlan(bay,beach,-10,0,arc,0,.78,12);
  for (let i=0;i<barTexels;i+=7) { const x=i-511.5, u=(x+512)/planStep, j=Math.floor(u), exact=cliff[j]+(cliff[j+1]-cliff[j])*(u-j);
    near(crestPlanAt(bay,x),Math.max(-planRange,Math.min(170-planRange,exact)),1/3+1e-3); }
  survey.beaches.test=kept;
}
near(groupHeight(0,Math.PI/5,40,fixed,setHeights(fixed),.6,.9,smooth),.9);
near(groupHeight(20,Math.PI/5,40,fixed,setHeights(fixed),.6,.9,smooth),.54);
for (const [period,rhythm] of [[13.2,[7.9,1.6,17,2.8,.9]],[8.2,[5.1,1,11,2.4,.8]]]){
  const plan=setPlan(period,rhythm),interval=rhythm[0]*60;
  const heights=setHeights(plan), peaks=[], calm=[];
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
      else calm.push(height);
      for (const delta of [-plan[20],plan[20]]) near(group(n+delta),height);
      near(group(n+.5),.5*(height+group(n+1)));
    }
  }
  // Invert the conditional Forristall tail at every actual set crest.
  const share=f=>Math.exp(-2.263*(1.27*f**1.25)**2.126);
  peaks.sort((a,b)=>b-a);
  peaks.forEach((h,i)=>near(share(h)/share(.85),(i+.5)/total,1e-6));
  // The waves between the sets are each their own (lullWaves()), here with beat .9: about half under half the face,
  // the ones above it as big as the forecast's smaller waves (lull .7), none up to .78 and none near the sets.
  const under=calm.filter(h=>h<.5*.9).length/calm.length, worth=calm.filter(h=>h>=.5*.9);
  assert.ok(under>.4 && under<.6, `lull under half ${under}`);
  near(worth.reduce((a,b)=>a+b,0)/worth.length,.7*.9,.05);
  assert.ok(Math.max(...calm)<=.78*.9+1e-9 && Math.max(...calm)<Math.min(...peaks));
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
// White water is aerated water in the light of the land, not a glossy grey texture (critique of
// 31 Dec 2026). Froth goes through daylight() as cliffs and sand do (frothLit()). In the light of
// 16:00 at Amado (sun 13 degrees) and 11:00 at Arrifana (25): level froth in the sun lands between
// .78 and 1.5 in display values, L* 83 to 92 through the grade of finish(), a little warm in the
// afternoon (b* +5 on the Arrifana cam at 16:00) and white at 11:00; its
// side turned from the sun is darker and blue-grey; a crease in the sun stays above L* 30.
{
  const text=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8'), lip=fs.readFileSync(path.join(__dirname,'../web/gpu/lip.js'),'utf8');
  const ctx={}; vm.runInNewContext(text.slice(text.indexOf('function hourLight'),text.indexOf('function directLight'))+';this.hourLight=hourLight;',ctx);
  const smooth=(x,a,b)=>{ const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); };
  class Vector3 { constructor(...v) { this.set(...v); } set(x=0,y=0,z=0) { Object.assign(this,{x,y,z}); return this; } toArray() { return [this.x,this.y,this.z]; }
    multiplyScalar(s) { return this.set(this.x*s,this.y*s,this.z*s); } lerp(v,t) { return this.set(this.x+(v.x-this.x)*t,this.y+(v.y-this.y)*t,this.z+(v.z-this.z)*t); } }
  const tone=+text.match(/const foamTone='([.\d]+)'/)[1], wrap=+text.match(/foamWrap='([.\d]+)'/)[1], sky=text.match(/foamSky='vec3\(([.\d,]+)\)'/)[1].split(',').map(Number);
  for (const altitude of [13.3,25.3]) {
    const tint=ctx.hourLight({Vector3,MathUtils:{smoothstep:smooth,lerp:(a,b,t)=>a+(b-a)*t}},altitude,altitude>20,1,1).map(v=>v.toArray());
    // daylight() and frothLit() in ocean.js, one colour at a time.
    const daylight=(sky,lit,up,facing,open)=>sky.map((s,i)=>{
      const p=tint[11], t=(tone*(.35+.65*open))**2, sun=tint[5][i]**2*t, back=.06*(.5-.5*up);
      const shade=(1-smooth(up,.94,.99))*tint[9][2]*Math.max(1-smooth(facing,-.10,.05),.5-.5*smooth(lit,0,.15));
      return Math.sqrt((p[0]+(1-p[0])*shade)*s*s+(p[1]*lit+back*p[2])*sun+back*tint[9][1]*tint[6][i]**2);
    });
    const froth=(white,up,facing,open=1)=>daylight(white.map((s,i)=>s*tint[6][i]*sky[i]),Math.max(0,(facing+wrap)/(1+wrap)),up,facing,open);
    const Y=c=>.2126*c[0]+.7152*c[1]+.0722*c[2], height=Math.sin(altitude*Math.PI/180);
    const sunlit=froth([.71,.72,.75],1,height), away=froth([.61,.63,.66],.7,-.3), crease=froth([.32,.35,.39],1,height,0);
    assert.ok(Y(sunlit)>.78 && Y(sunlit)<1.5,`froth in the sun at ${altitude} degrees: ${Y(sunlit).toFixed(2)}`);
    assert.ok(sunlit[0]/sunlit[2]>(altitude<20 ? 1.04 : .97),'froth in the sun is a little warm in the afternoon and never blue');
    assert.ok(Y(away)<.85*Y(sunlit) && away[2]>away[0],'its side away from the sun is darker and blue-grey');
    assert.ok(Y(crease)>.30,'a crease in the sun is not black');
  }
  const foam=text.slice(text.indexOf('if(amount>.003'),text.indexOf('#ifndef JET',text.indexOf('if(amount>.003')));
  // No satin: no broad lobe of the sun on froth, and its mirror of the sky stays under .08.
  assert.ok(!/gloss\*gloss/.test(foam) && /mix\(bubblesRGB,bounce,min\(\.08,/.test(foam));
  // All froth takes its light through frothLit(): the heap, its clumps, the sea and the swash.
  // A mass of froth in the shadow of the wave or the lip is lit by one rule, with one share of the sun kept
  // (massedLight(), frothKept): the heap, the landed curtain and the landed froth on the face.
  assert.ok(/const frothKept='[.\d]+';/.test(text) && /float massedLight\(inout vec3 sky,float sun,float shadow,float massed\)\{/.test(text) && /lit=massedLight\(c,lit,dark,1\.\);/.test(text) && !/c\*=mix\(vec3\(1\.\),vec3\(1\.02,1\.05,1\.11\),dark\)/.test(text));
  assert.ok(/return frothLit\(/.test(text) && /bubblesRGB=frothLit\(/.test(foam) && /froth=frothLit\(/.test(text));
  // Froth on the thrown sheet lies in metres from its tip, the same both ways, not by row; torn
  // into froth it takes the whole sun.
  assert.ok(/fromTip\+=distance\(at\(cell\.x,k\)\.at,at\(cell\.x,k-1\)\.at\)/.test(lip) && !/f32\(cell\.y\),select/.test(lip));
  assert.ok(/jetWater=vec4\(water\.x,water\.y,/.test(text) && /vec2 film=jetWater\.xy;/.test(text) && /#ifdef JET\n  vec2 pulled=driftFoam;/.test(text) && !/litFoam\*=\.55;/.test(foam));
  // The heap: no ribs down the fall line, its froth in metres the same both ways, laid anew in two phases
  // and each stretch at its own moment, or the whole heap swells and fades in step (VFX critique, 31 Dec).
  assert.ok(!/flow\*vec2\(\.36,\.19\)/.test(text) && !/flow\*vec2\(\.52,\.31\)/.test(text) && /heapPlace=vec3\(heapAt\(x,line\.x,metres\),heapShift\(x,line\.x\)\)/.test(text));
  // Down the front in metres as the face stands, not in the water at rest: that drew the froth out three to
  // five times down the steep face, into fur (lead, 31 Dec).
  // Lit along the crest as well as down it, and darker and bluer in its own shadow with the sun behind it.
  assert.ok(/normalAt=normalize\(cross\(along,row\)\);/.test(text) && /toSun=vec2\(dot\(sunDir,sideways\),dot\(sunDir,along\)\)/.test(text));
  assert.ok(/c\*=mix\(vec3\(1\.\),vec3\(\.93,\.92,\.91\)\/skyHue,directSun\*\(1\.-smoothstep\(-\.90,-\.45,dot\(across,sunDir\)\)\)\);/.test(text));
  // The heap's loop keeps its four passes, and only the second reuses the lip of its column: a fifth pass
  // that reused it too took SwiftShader from 21 s and 334 MB to 118 s and 924 MB to compile (31 Dec).
  assert.ok(/for\(int i=0;i<4;i\+\+\)\{\n *\/\/ Where nothing breaks there is no end to look for/.test(text) && /\n *sameColumn=i==1;\n/.test(text));
  // The froth laid on the lifted heap, not on the water below it (fur, VFX critic round 3), and its self-shadow
  // soft, never darker than froth in open shade (dark specks, 31 Dec).
  // Down the heap by what it climbs and falls, so its steep front is not one texel high (barrel critic, 1 Jan: a comb).
  assert.ok(/p=heaped;\n[^]*?heapPlace\.y\+=smoothstep\(\.10,\.60,bulk\/max\(\.1,H\)\)\*max\(0\.,ceilY-max\(rounded,heapBase\.y\)\);/.test(text) && /float lift=min\(bulk\*smoothstep\(0\.,toe,front\),max\(0\.,rounded-p\.y\)\/rising\.y\);/.test(text));
  // Smooth from afar: the relief a pixel holds by its width, creases at .85 to .95 of the lit side, holes only at
  // the margins (barrel critic, 1 Jan: tex5 6.5 to 14 L* against 0.5 to 1.4 in photos, dalmatian speckle).
  assert.ok(/relit=1\.-smoothstep\(0\.,\.80,block\)\*mix\(\.15,\.55,max\(detail,lobes\)\)/.test(text) && /float open=\.90\+\.10\*mix\(/.test(text) && /float deep=1\.-smoothstep\(-1\.9,-\.3,\(here\.r-heapMean\.r\)\/\.066\);\n(\s*\/\/.*\n)*\s*c=mix\(c,vec3\(dot\(c,vec3\(\.2126,\.7152,\.0722\)\)\),\.8\*deep\);\n\s*c\*=1\.-\.50\*deep\*\(1\.-smoothstep\(\.60,2\.,px\)\);/.test(text) && /vec3 lightN=normalize\(n\+\.65\*\(normalize\(sunDir\+vec3\(0\.,1\.3,0\.\)\)-across\)/.test(text) && /lobes=1\.-smoothstep\(\.25,1\.,px\)/.test(text));
  assert.ok(/detail=1\.-smoothstep\(\.03,\.12,px\)/.test(text) && /\(1\.-smoothstep\(\.25,\.55,body\)\)\*\(tattered/.test(text) && /float alpha=smoothstep\(\.22-spread,\.22\+spread,torn\)\*smoothstep\(0\.,\.04,abs\(dot\(drawnUp,/.test(text));
  assert.ok(/open=mix\(open,\.80\+\.20\*open,smoothstep\(\.30,\.80,impactFoam\)\);/.test(text));
  // Where a lip has just landed the froth is one dense white with round edges: clots and lace only at its fringe
  // (barrel critic, 1 Jan 2027: holes under the landing read as a dalmatian rock).
  // Young froth thick and even, as the landing: no water through its thin patches, its grain at .97 to 1.
  assert.ok(/mix\(\.78,1\.,max\(f\.thick,young\)\)/.test(text) && /white=mix\(\.90\+\.12\*f\.grain,\.97\+\.03\*f\.grain,max\(landing,young\)\);/.test(text));
  assert.ok(/float landing=smoothstep\(\.25,\.70,impactFoam\);/.test(text) && /cover=mix\(cover,max\(cover,smoothstep\(\.45-steep,\.85\+steep,amount\)\),landing\);/.test(text));
  // The heap across is a bore: a back that tapers, highest just behind its toe, steep to the toe; no flat table.
  assert.ok(/float profile=smoothstep\(0\.,toe,front\)\*fall\*\(2\.-fall\)/.test(text) && /heaped=p\+lift\*rising;/.test(text) && /float ceilY=\(\.72\+\.24\*lumpy\+\.20\*clump\)\*H, run=/.test(text) && /sin\(1\.5708\*\(1\.-ahead\)\)/.test(text) && /body=seen\*smoothstep\(0\.,toe,front\)\*smoothstep\(0\.,\.20,behind\);/.test(text) && /open\*=1\.-\.16\*foot;/.test(text) && /slope\*=mix\(1\.,\.65,smoothstep\(\.25,\.75,1\.-abs\(drawnUp\.y\)\)\);/.test(text) && /cover=max\(cover,\.80\*young\*smoothstep\(\.20,\.50,amount\)\*smoothstep\(\.10,\.45,wall\)\);/.test(text));
  // The spacing of the heap's columns handed to each vertex: one shader for 620 and for 320 columns.
  assert.ok(/shell\.setAttribute\('apart',/.test(text) && /loose\.setAttribute\('apart',/.test(text) && !/\$\{\(2\/columns\)/.test(text));
  // The toe and the surges read blurred to twice the spacing of the heap's columns, or each column kept its own
  // all the way down the front: the fur of the close frames, one column wide.
  assert.ok(/float clump=smoothstep\(\.725,\.915,alongCrest\(vec2\(x\*\.17\+line\.x,down\*\.21\+\.4\+\.05\*clock\),\.21\)\.b\);/.test(text) && /\+\.4\*alongCrest\(vec2\(x\*\.19\+\.37\*line\.x,\.06\*clock\+\.29\),\.19\)\.b;/.test(text));
  assert.ok(/float surge=alongCrest\(vec2\(x\*\.11\+line\.x,\.21\*clock\),\.11\)\.b;/.test(text) && /\+\.15\*alongCrest\(vec2\(x\*\.23\+line\.x,\.31\*clock\),\.23\)\.b;/.test(text));
  // The lift read blurred to twice the spacing of the heap's columns, or each column stood at its own height (fur).
  assert.ok(/swollen\(flows,phase,x,line\.x,liftLod\(\)\)/.test(text) && /heapFrothAt\(flows\.xy,lod\)/.test(text) && /vertexShader:waves\+rollerShader\+liftLod\+`\n      varying vec3 place, normalAt, heapPlace(, heapBase)?;/.test(text));
  // Its lobes stand out of it as geometry, from the billows the fragments read, after its normal is set; where a section
  // ends it sinks as the square of what breaks there, not cut off at full height (trial c2: 89 to 34 L* in 5 px).
  assert.ok(/normalAt=normalize\(cross\(along,row\)\);\n(\s*\/\/.*\n)*\s*float turnOf;\n\s*vec4 laid=heapFlows\(heapPlace\.xy,clock,heapPlace\.z,heapRunning,turnOf\);\n\s*float lobe=\(twoPhase\(heapFrothAt\(laid\.xy[^;]*\.r-heapMean\.r\)\/\.055;\n[^]*?\n\s*p\+=normalAt\*(clamp\(lobe,-2\.,2\.\)|lobe)\*\$\{lobeLift\.toFixed\(2\)\}\*tall\*/.test(text));
  assert.ok(/heaped=p\+\(heaped-p\)\*smoothstep\([.\d]+,[.\d]+,beyond\);\n\s*p=heaped;/.test(text));
  // Its outline breaks up as every white's does (frothEdge()), where it tears and at its outline by the normal it is lit
  // by, lobes and all: cut, its top and ends stood 1.3 to 3.5 times as sharp as the water's edges (seam auditor, e2).
  // Inside it tears only where it is thinner than a tenth of a metre, never for being seen edge on.
  assert.ok(/float edgeOn=dot\(n,toEye\), rim=abs\(dot\(across,toEye\)\);\n\s*float inside=px\*min\(\(torn-\.22\)\/max\(fwidth\(torn\),1\.e-4\),abs\(edgeOn\)\/max\(fwidth\(edgeOn\),1\.e-4\)-1\.\+40\.\*smoothstep\([.\d]+,[.\d]+,rim\)\);/.test(text)
    && /alpha=min\(alpha,frothEdge\(inside,band,aerated,px\)\*frothEdge\(thick,\.10,aerated/.test(text) && /float thick=place\.y-heapBase\.y;/.test(text));
  // The swell's shadow on the heap looked up on the water it lies on, not at each column's own height.
  assert.ok(/heapBase=p;\n[^]*?heaped=p\+lift\*rising;/.test(text) && /frothColourAt\(lightN,place,heapBase,open,relit\)/.test(text));
  assert.ok(/crest=unfolded\(vec3\(x,0\.,-line\.y\),clock/.test(text) && /metres=sign\(down\)\*length\(p-crest\);/.test(text));
  // A phone can afford it: the froth comes baked (seaTiles()), one read a phase for the froth itself and one
  // for the billows toward the sun, and two a phase of the foam tile for its edge and grain. 12 reads a
  // pixel, where main had 15 and the first round of this 44.
  const shell=text.slice(text.indexOf('fragmentShader:atmosphere+staticShadow+swellLight+frothLight+`'),text.indexOf('let state=5;'));
  const reads=(shell.match(/heapFroth\(/g)||[]).length+(shell.match(/texture2D\(/g)||[]).length;
  assert.ok(reads<=12 && !/lumps\(|billow\(/.test(shell),`${reads} reads a pixel of the heap`);
}

// Whether a lip throws is the forecast's chance (engine/character.py), here for each wave with its own face.
{
  const faces=[.3,.6,.9,1,1.2,1.5,1.8,2,2.2,2.5,3,4];
  const py=require('node:child_process').execFileSync('python3',['-c',
    `import json,sys; sys.path.insert(0,${JSON.stringify(__dirname)}); import character; print(json.dumps([character.throws(f) for f in ${JSON.stringify(faces)}]))`]);
  JSON.parse(py).forEach((p,i)=>near(throwChance(faces[i]),p,1e-12));
  // Each wave decides once and the same everywhere: the shaders read the table, the riders plungeAt().
  const table=n=>{ const data=new Uint8Array(12*plungeWaves), plan=setPlan(14.7,[7,4,12,3]);
    return [data,plungeTable(data,n,14.7,7*60,plan,setHeights(plan),.78,0)]; };
  const [a,anyA]=table(2.2), [b]=table(2.2);
  assert.ok(anyA && a.every((v,i)=>v===b[i]));
  near(plungeAt({plunges:{value:{image:{data:a}}}},-3),a[4*(plungeWaves-3)]/255,1e-12);
  assert.equal(table(.8)[1],false,'no wave of a .8 m day throws');
  // The highest wave of each set, as the render kit's AT and bestWave() weigh it, throws when its odds pass a half:
  // at 2.2 m all ten, also in the other cycles; at 1.2 m (odds .27 on the top wave) left to its draw.
  {
    const plan=setPlan(14.7,[7,4,12,3]), H=setHeights(plan), cycle=plan[20], tops=[];
    for (let s=0;s<10;s++) { let top=-1, n=0; for (let j=0;j<=plan[2*s+1]-plan[2*s] && j<4;j++) if (H[4*s+j]>top) { top=H[4*s+j]; n=plan[2*s]+j; } tops.push(n); }
    const sea={plunges:{value:{image:{data:a}}}}, small={plunges:{value:{image:{data:table(1.2)[0]}}}};
    for (const n of tops) for (const k of [0,1,-1]) assert.ok(n+k*cycle<1792 && n+k*cycle>=-256 ? throwsAt(sea,n+k*cycle) : true,`top wave ${n+k*cycle}`);
    const left=tops.filter(n=>throwsAt(small,n)).length;
    assert.ok(left<10,`${left} of 10 top waves throw at 1.2 m`);
  }
  // Those that do not throw still break, softly: the table holds how hard for every wave, and the throw apart.
  {
    const sea={plunges:{value:{image:{data:a}}}};
    let soft=0, thrown=0;
    for (let n=0;n<1792;n++) {
      const P=plungeAt(sea,n);
      if (throwsAt(sea,n)) { thrown++; assert.ok(P>=.18,`a throw at ${P}`); }
      else { soft++; assert.ok(P<=.302,`a soft break at ${P}`); }
    }
    assert.ok(soft>100 && thrown>100,`${soft} soft, ${thrown} thrown`);
  }
  // Spill, crumble, plunge, barrel: one range. Small waves spill, a metre and more often crumbles.
  const soft=face=>{ let sum=0, crumble=0; for (let i=0;i<4000;i++) { const P=softOf(face,waveDraws(i)[1]); sum+=P; if (P>=.125) crumble++; } return [sum/4000,crumble/4000]; };
  assert.ok(soft(.5)[0]<.04 && soft(.5)[1]===0 && soft(.6)[0]<soft(1.1)[0] && soft(1.1)[1]>.3 && soft(1.1)[1]<.8,JSON.stringify([soft(.5),soft(1.1)]));
  assert.ok(Math.max(...[.4,.8,1.2,2,3].map(f=>soft(f)[0]))<=.3 && softOf(3,.99)<=.3);
  // Over many waves: the share that throws is the chance at that face, the ones that throw do so harder when
  // they are bigger, nothing under a metre throws, and over 2 m most of the throwers barrel (I >= .7, P >= .875).
  const share=(face,onshore=0)=>{ let thrown=0, hard=0, sum=0, n=20000;
    for (let i=0;i<n;i++) { const [d,t]=waveDraws(i), P=plungeOf(face,d,t,onshore); if (P) { thrown++; sum+=P; if (P>=.874) hard++; } }
    return {thrown:thrown/n,mean:sum/Math.max(1,thrown),barrel:hard/Math.max(1,thrown)}; };
  for (const face of [1.2,1.6,2,2.4,3]) near(share(face).thrown,throwChance(face),.015);
  assert.equal(share(.95).thrown,0);
  // The bed decides with the size (Battjes 1974): xi0 as the wave check had it, neutral at .5, more throws on a
  // steep bed and never fewer than the chance on a gentle one (the west beaches' bars are in it), never on a wave
  // under a metre, and within a set the bigger waves have the lower xi0. Without a slope the chance is the forecast's.
  near(surfSimilarity(1.17,9.8,.062),.90,.01); near(surfSimilarity(1.7,9.9,.02),.23,.01); near(throwOdds(2,.5),throwChance(2),1e-12);
  const slopeShare=(face,period,slope)=>{ const xi=surfSimilarity(face,period,slope); let thrown=0;
    for (let i=0;i<20000;i++) { const [d,t]=waveDraws(i); if (plungeOf(face,d,t,0,xi)) thrown++; } return thrown/20000; };
  assert.ok(slopeShare(1.17,9.8,.062)>.38 && slopeShare(1.7,9.9,.02)===share(1.7).thrown && slopeShare(2.2,14.7,.015)===share(2.2).thrown
    && slopeShare(2.6,12,.059)>share(2.6).thrown && slopeShare(.95,12,.1)===0);
  assert.ok(surfSimilarity(2.2,12,.03)<surfSimilarity(1.6,12,.03) && surfSimilarity(2,12)===.5);
  {
    const plan=setPlan(9.8,[7,4,12,3]), steep=new Uint8Array(12*plungeWaves), flat=new Uint8Array(12*plungeWaves), level=new Uint8Array(12*plungeWaves);
    plungeTable(steep,1.6,9.8,7*60,plan,setHeights(plan),.78,0,.062); plungeTable(flat,1.6,9.8,7*60,plan,setHeights(plan),.78,0,.02);
    plungeTable(level,1.6,9.8,7*60,plan,setHeights(plan),.78,0);
    const count=d=>d.filter((v,i)=>i<4*plungeWaves && i%4===3 && v>127).length;
    assert.ok(count(steep)>1.3*count(level) && count(flat)===count(level),`${count(steep)} ${count(level)} ${count(flat)}`);
  }
  assert.ok(share(1.6).mean<share(2.2).mean && share(2.2).mean<share(2.8).mean);
  assert.ok(share(1.6).barrel<.05 && share(2.2).barrel>.25 && share(2.2).barrel<.6 && share(2.6).barrel<.95,JSON.stringify([share(2.2),share(2.6)]));
  // Offshore wind hollows a wave, onshore flattens it. It never decides whether it throws.
  assert.ok(share(2.2,-6).mean>share(2.2).mean && share(2.2,6).mean<share(2.2).mean);
  assert.equal(share(2.2,-6).thrown,share(2.2).thrown);
  // The throw of a moderate plunger lands as far ahead as the tank's (Erinin et al. 2023), .70 H, and as far down as
  // in our judged photos: the tube opens .79 H (.60 to .92) from the water to the underside of a root .1 H thick,
  // .64 to 1.11 as wide as high, at every size that throws.
  near(lipSpan(.75),.715,.015);
  for (const P of [.4,.6,.75,.9,1]) {
    const mouth=lipDrop(P)-.1;
    assert.ok(mouth>=.66 && mouth<=.82 && lipSpan(P)/mouth>=.64 && lipSpan(P)/mouth<=1.11,P+' '+mouth);
  }
  near(lipTime(.75),1.611,.01);
  // The back of the tube: while the lip flies a hard throw's face stands upright under it for half the drop and
  // lies level where the tip lands; before the tip leaves it is the face that was. The sheet over it is a roof
  // (the wave check, 31 Dec 2026: a plank over a 70 degree face left .19 H^2 of air at 58 degrees).
  {
    const ocean=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8'), lip=fs.readFileSync(path.join(__dirname,'../web/gpu/lip.js'),'utf8');
    const glsl=ocean.slice(ocean.indexOf('float cavity(float s,float P,float t){'),ocean.indexOf('\n}',ocean.indexOf('float cavity(float s,float P,float t){'))+2);
    const smooth=(a,b,x)=>{ const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); };
    const cavity=new Function('clamp','mix','smoothstep','pow','max','min',glsl.replace('float cavity(float s,float P,float t){','return (s,P,t)=>{').replace(/\bfloat /g,'let ').replace(/(\d)\.(?!\d)/g,'$1'))(
      (x,a,b)=>Math.min(b,Math.max(a,x)),(a,b,t)=>a+(b-a)*t,smooth,Math.pow,Math.max,Math.min);
    const half=(P,t)=>{ let s=0; while (cavity(s,P,t)<.5) s+=.001; return s; };
    for (const P of [.56,.8,1]) {
      assert.ok(cavity(0,P,1)===0 && Math.abs(cavity(.9,P,1)-1)<1e-9 && half(P,1)<.07 && half(P,1)<.5*half(P,0),`${P}: ${half(P,0)} ${half(P,1)}`);
      for (let s=0;s<1;s+=.01) assert.ok(cavity(s+.01,P,1)>=cavity(s,P,1) && !Number.isNaN(cavity(s,P,1)));
    }
    assert.ok(Math.abs(cavity(.3,.2,1)-cavity(.3,.2,0))<1e-9,'a soft throw keeps its face');
    assert.ok(lip.includes('fn cavity(s:f32,P:f32,t:f32)->f32{') && lip.includes('let wall=pow(max(1.-pow(max(1.-clamp(s/.9,0.,1.),0.),m),0.),1./m);')
      && glsl.includes('float wall=pow(max(1.-pow(max(1.-clamp(s/.9,0.,1.),0.),m),0.),1./m);') && lip.includes('cavity(below,P,t)'));
    // Every row leaves the nose of the overturned face along the face's top, C1 with it, and the flight along that
    // direction reaches the landing of lipSpan() and lipDrop(): 1.2 to 1.35 sqrt(H/g) in the air, about 21 degrees down
    // (the barrel critic, 1 Jan 2027: one surface per column).
    assert.ok(lip.includes('let up=-lean*ahead+') && lip.includes('let flight=sqrt(max(.25,(dropOf(P)-LEAD.y-lean*reach)/(.5*FALL-.5*lean*PUSH)));')
      && lip.includes('let forth=(reach-.5*PUSH*flight*flight)/flight; let launch=vec2f(forth,-lean*forth);')
      && lip.includes('let nose=root+Hw*vec3f(0.,-LEAD.y,LEAD.x)*(1.-lateNow);') && lip.includes('nodes[i]=Node(nose,0.,pace,1.,0.,form.y,0.,depthOf(0,Hw),0.);')
      && lip.includes('n.at=root+Hw*vec3f(0.,-LEAD.y,LEAD.x)*(1.-late)-pace*ago+n.speed*ago+.5*jet*ago*ago;') && !lip.includes('launch.x*(1.-.20*late)'));
    { const thr=new Function(ocean.match(/const lipThrow=\{[^\n]*\};/)[0]+'return lipThrow;')(), [lx,ly]=thr.lead, lean=ly/lx, PUSH=.12, FALL=thr.fall;
      for (const P of [0,.3,.56,1]) {
        const reach=lipSpan(P)-lx, t=Math.sqrt(Math.max(.25,(lipDrop(P)-ly-lean*reach)/(.5*FALL-.5*lean*PUSH))), forth=(reach-.5*PUSH*t*t)/t;
        const x=lx+forth*t+.5*PUSH*t*t, y=-ly-lean*forth*t-.5*FALL*t*t;
        assert.ok(Math.abs(x-lipSpan(P))<1e-9 && Math.abs(y+lipDrop(P))<1e-9 && t>1.2 && t<1.35 && forth>.15,P+': '+[x,y,t,forth]);
        // Along the crest the launch varies by sigma rough (wander() has unit sigma): the landing wanders by .023 to
        // .036 H on a plunger, as real crest lines do (three photos, the barrel critic), in calm air and in wind.
        const land=e=>{ const f=forth*(1+e); let lo=0, hi=3; for (let k=0;k<80;k++) { const m=(lo+hi)/2; (ly+lean*f*m+.5*FALL*m*m<lipDrop(P) ? lo=m : hi=m); } return lx+f*lo+.5*PUSH*lo*lo; };
        const per=(land(.01)-land(-.01))/.02;
        if (P>=.56) for (const rough of [.075,.092]) assert.ok(per*rough>=.0225 && per*rough<=.0365,P+' '+rough+' '+per*rough);
      }
    }
    // No regular ribs along the crest: one field of three octaves at periods 1.2, .52 and .23 H, each faded out where it
    // would be finer than three columns (nothing between columns, no bands of three columns either), drives the launch,
    // its spread and the thickness (the tube builder on barrel-r9: bands every .8 to 1.1 m).
    assert.ok(lip.includes('fn wander(x:f32,s:f32,H:f32,dx:f32)->f32{') && lip.includes('let on=vec3f(1.,.6,.35)*smoothstep(vec3f(3.),vec3f(4.5),p/max(dx,.001));')
      && lip.includes('return dot(on,n)/(.22*1.2176);') && lip.includes('let ahead=launch.x*(1.+rough*ribs*(1.-.55*late))')
      && lip.includes('let rough=mix(.075,.092,') && lip.includes('let aside=.12*rough*wander(') && lip.includes('let up=-lean*ahead+.08*rough*wander(')
      && lip.includes('let finger=(lattice(vec2f(x/.45+13.,wave*1.3))-.5)*fine(.45,dx);') && !/lattice\(vec2f\(x\/max\(/.test(lip) && !lip.includes('ribs=1.25*(a-.5)'));
    assert.ok(Math.abs(Math.hypot(1,.6,.35)-1.2176)<1e-4);
    { const sm=(a,b,x)=>{ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };
      for (const H of [.6,1,2,3.3]) for (const dx of [.07,.14,.29,.6,1.15]) { const p=[1.2*H+.3,.52*H+.15,.23*H+.08];
        for (const q of p) assert.ok(q>=3*dx || sm(3,4.5,q/dx)===0); } }
    // The sheet stays thick: .10 H at the root, as the face's cap, .056 H at the tip and never under .9 of that, times
    // the streaks (.88 to 1.12, from wander()) and the bead (.95): at least .042 H at the tip as drawn (the barrel
    // critic's pass test: .04 H; a thin-slab lab had .0385 H with .85 and .9).
    assert.ok(lip.includes('return H*mix(mix(.056,.09,small),.10,smoothstep(0.,.8,leaves(row)/.75));') && lip.includes('let least=max(.0015,n.least);') && lip.includes('n.thick=depthOf(row,Hw)*streaks(x,wave,Hw,f32(column)); n.least=.9*n.thick;') && lip.includes('size:64*columns*rows,') && lip.includes(',thick:f32,least:f32};')
      && lip.includes('return 1.+.12*clamp(wander(x,w*.37+41.,.5*H,lipDX(column)),-1.,1.);') && .9*.95*.056*.88>=.042
      && lip.includes('let thick=n.thick*(1.-.05*smoothstep(.9,1.,reach));') && !lip.includes('root*vec3(0.,.05,.07)') && !ocean.includes('root*vec3(0.,.05,.07)'));
  }
  // Harder throws land further out and lower, and the judged photos' range holds: .51 to .91 H ahead.
  assert.ok(lipSpan(.2)<lipSpan(1) && lipDrop(.2)<lipDrop(1) && lipSpan(.19)>.43 && lipSpan(1)<.91);
  // A plunger takes 1.55 to 1.7 sqrt(H/g) from the face standing vertical to the landing (the overturn run, 31 Dec
  // 2026; Erinin et al. 2023: 1.62), its tip out .3 to .46 of that. The age runs on from where the tip leaves as
  // before, and lipSince() undoes lipAge(), without a jump.
  for (const P of [.4,.6,.8,1]) {
    assert.ok(lipSince(P,1)>=1.5 && lipSince(P,1)<=1.7 && lipSince(P,.26)>=.35 && lipSince(P,.26)<=.5,P+' '+lipSince(P,1));
    near(lipSince(P,1)-lipSince(P,.26),.74*lipTime(P),1e-9);
    for (const H of [1.2,2.5]) for (let sec=-3;sec<4;sec+=.05) {
      const t=lipAge(P,sec,H), back=lipSince(P,t)*Math.sqrt(H/9.81)-.5*lipTime(P)*Math.sqrt(H/9.81);
      near(back,sec,1e-9);
      assert.ok(lipAge(P,sec+.05,H)>t && lipAge(P,sec+.05,H)-t<.05/Math.sqrt(H/9.81)/lipTime(P)+1e-9);
    }
  }
}
// A breaking crest turns white from where its lip lands and the white grows from there, never all at once
// (research/sea_preview.md; the no-pop rules of the spill research of 31 Dec 2026).
{
  const {readFileSync}=require('node:fs'), web=require('node:path').join(__dirname,'../web/');
  const frame=1/60;
  for (const I of [0,.05,.1,.15,.2,.24,.4,.8]) for (const H of [.3,.5,1,1.7,2.5]) {
    const tau=Math.sqrt(H/9.81), [D,lands]=spillLanding(I);
    let first=null, was=0;
    for (let s=0;s<6;s+=frame) {
      const t=s/tau, [top,toe]=spillWhite(I,t,9), cover=Math.max(0,toe-top), at=`I ${I}, ${H} m, ${s.toFixed(2)} s`;
      // No white before the crest has stood vertical and begun to tumble, .17 to .56 sqrt(H/g) later; a crest that
      // throws harder (I from .4) stays clear until its lip has landed.
      const tumbles=I<.4 ? lands-2*D : lands;
      if (I<.4) assert.ok(tumbles>=.15 && tumbles<=.6,I+' tumbles at '+tumbles);
      if (t<tumbles) assert.equal(cover,0,at);
      if (cover>0 && first===null) {
        first=t;
        // The first white is small, a seam of a few centimetres. A spill or crumble begins at the crest, never as
        // a patch on a smooth face; a harder throw where its lip lands.
        assert.ok(cover<=.15 && cover*H<=.05 && t-tumbles<=frame/tau+1e-9,at);
        assert.ok(I<=.24 ? top<=.01 : top>=D-.15,at+' top '+top);
      }
      // It grows at a finite rate, never by a jump: its edges move slower than sqrt(gH), slower than the crest itself.
      if (first!==null) assert.ok(cover<=.1+.6*(t-first)+1e-9 && Math.abs(cover-was)<=frame/tau,`${at}: ${cover} after ${was}`);
      was=cover;
    }
    // The toe has run down to .8 H within 6 sqrt(H/g) of the landing.
    assert.ok(first!==null && spillWhite(I,lands+6,9)[1]>=.8,`I ${I}, ${H} m`);
  }
  // A crumbling top is white from the crest down to where its fold lands by the time it lands (.4 H at I .24).
  for (const I of [0,.1,.2,.24]) { const [D,lands]=spillLanding(I), [top,toe]=spillWhite(I,lands-1e-6,9); assert.ok(top<1e-3 && Math.abs(toe-D)<1e-3,I); }
  // At knee height the front is white to .8 H within about 1.3 s.
  assert.ok(spillWhite(0,1.35/Math.sqrt(.5/9.81),9)[1]>=.8);
  // Along the crest it begins as a thin seam where the section broke and deepens over one to two wave heights.
  for (let along=0;along<3;along+=.05) assert.ok(Math.abs(spillWhite(.1,20,along+.05)[1]-spillWhite(.1,20,along)[1])<=.04);
  assert.ok(spillWhite(.1,20,0)[1]<=.1 && Math.abs(spillWhite(.1,20,1)[1]-.55)<.01 && spillWhite(.1,20,2.2)[1]>=.88);
  // The shaders hold the same law.
  const ocean=readFileSync(web+'ocean.js','utf8');
  for (const part of ['.2+.85*I-.2*I*I','(.08+sqrt(.0064+1.2*spillDepth(I)))/.6','clamp(.15+.75*(surfSimilarity-.4),0.,.8)'])
    assert.ok(ocean.includes(part),part);
  // And to the number, without a branch: SwiftShader compiled every branch of these in the heap's loop over again
  // (100 s and 930 MB for its shell on lip-tube3, 9 s and 240 MB without; ship-r6 20 s).
  {
    const fn=(name,ret)=>{ const at=ocean.indexOf(`${ret} ${name}(`); return ocean.slice(at,ocean.indexOf('\n}',at)+2); };
    const glsl=[ocean.match(/float spillDepth\(float I\)\{[^\n]*\}/)[0],fn('spillWhite','vec3'),fn('lipAgeOf','float')].join('\n');
    assert.ok(!/\?|\bif\(|return [^;]*;\n(?!\})/.test(glsl.replace(/\/\/[^\n]*/g,'')),'branches in the heap loop helpers');
    const thr=new Function(ocean.match(/const lipThrow=\{[^\n]*\};/)[0]+'return lipThrow;')();
    const js=glsl.replace(/\$\{lipThrow\.grow\[(\d)\]\.toFixed\(3\)\}/g,(_,i)=>String(thr.grow[i]))
      .replace(/float (\w+)\(([^)]*)\)\{/g,(_,n,a)=>`function ${n}(${a.replace(/float /g,'')}){`).replace(/vec3 (\w+)\(([^)]*)\)\{/g,(_,n,a)=>`function ${n}(${a.replace(/float /g,'')}){`)
      .replace(/\b(float|vec3) /g,'let ').replace(/vec3\(/g,'V(').replace(/(\d)\.(?!\d)/g,'$1');
    const sm=(a,b,x)=>{ const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); };
    const mix=(a,b,t)=>Array.isArray(a) ? a.map((v,i)=>v+(b[i]-v)*t) : a+(b-a)*t;
    const g=new Function('V','mix','step','smoothstep','max','min','sqrt','exp','tan','radians','lipTimeOf',js+';return {spillWhite,lipAgeOf};')(
      (...v)=>v,mix,(e,x)=>x<e?0:1,sm,Math.max,Math.min,Math.sqrt,Math.exp,Math.tan,d=>d*Math.PI/180,lipTime);
    for (const I of [0,.05,.1,.149,.15,.2,.24,.3,.5,.64]) for (let since=-4;since<10;since+=.07) for (const along of [0,.6,1.5,3]) {
      const a=spillWhite(I,since,along), b=g.spillWhite(I,since-spillLanding(I)[1],along);
      for (let k=0;k<3;k++) near(b[k],a[k],1e-9);
    }
    for (const P of [0,.5,1]) for (let sec=-3;sec<4;sec+=.05) near(g.lipAgeOf(P,sec,2),lipAge(P,sec,2),1e-9);
  }
  // The foam on the water is fed at a rate where the wave makes white water, never set at once.
  const surf=readFileSync(web+'gpu/surf.js','utf8');
  assert.ok(!/fresh\s*=\s*max\(\s*fresh/.test(surf) && surf.includes('-fresh)*(1.-exp(-dt/.15))'));
  // No foam is born and no spray flies before water has landed, ahead of the lip's landing line: the wave map
  // takes no white from the crest band (only the bore's, and the band where the waves come in so obliquely that
  // there is no roller). A lip in flight sheds drops only at its tip: in any wind its rim tears into fingers and
  // drops in the last .6 H of its fall, where lip.js lets its fingers run ahead, and more where offshore wind tears
  // it. What splashes up again comes apart into drops in any wind. Off the crest only wind of 3 m/s and more tears
  // spray (blow), and an onshore one presses it down onto the face. The veil is the one spray before any water
  // lands, and only the wind makes it (below).
  assert.ok(ocean.includes('max((1.-step(.38,incidence.y))*crest.y,.84*crest.z)') && !/max\(crest\.y,\.84\*crest\.z\)\)\*smoothstep/.test(ocean));
  assert.ok(surf.includes('let tears=select(smoothstep(1.5,9.,-sea.wind.y),1.,n.state==3.);') && surf.includes('let fingers=90.*landing*(.15+.85*smoothstep(.45,.75,finger));') && surf.includes('if(rnd()>share*dt*(fingers+rest)){return d;}')
    && surf.includes('let rest=tears*(7.*tip+30.*torn')
    && surf.includes('if(n.state==1. && (i/COLUMNS!=ROWS-1 || n.speed.y>0.)){return d;}') && surf.includes('if(blow<=0. || crest.w<.05') && surf.includes('n.state!=2. || n.since>.26'));
  // No white on a face that has not broken: at face vertical and before it, the bore is dark, whatever the
  // wave does; it turns white only once its small lip has landed (critics, 31 Dec 2026: slabs of white on the
  // face at face vertical). The heap stays below the crest plus .1 H but for rare clumps, and a flying sheet
  // centimetres thick stays clear water but for its rim and offshore feathering.
  for (const I of [0,.05,.1,.2,.24,.4,.6,.8]) {
    for (const since of [-3,-1,-.35,0]) assert.equal(boreOnset(I,since),0,`white at ${since} for ${I}`);
    const lands=spillLanding(I)[1];
    assert.ok(boreOnset(I,lands-.11)===0 && boreOnset(I,lands+.31)===1);
    for (let t=-1;t<8;t+=1/60) assert.ok(boreOnset(I,t+1/60)>=boreOnset(I,t));
  }
  assert.ok(ocean.includes('float since=(age+ahead+.35)*sqrt(face/max(.1,H)), lands=spillLands(.8*plunge);')
    && ocean.includes('bore*onset,mix(group*shoal*lag') && ocean.includes('onset=mix(1.,max(developed,smoothstep(-.1,.3,since-lands)),gated);')
    && ocean.includes('float late=mix(min(since-lands,6.*activeRoller),3.*fresh,inner);'));
  // The heap's top stands .72 to .96 H high along the crest, rare clumps .20 H more, all changing in time, and the
  // heap bends over softly under it: never above it, at most half the knee below, rising with what lifts it.
  assert.ok(ocean.includes('float topAt=(.72+.24*lumpy+.20*clump)*H-p.y, raised=heaped.y-p.y, rounding=max(.01,.12*H);')
    && ocean.includes('heaped.y=p.y+max(0.,min(raised,topAt-rounding)+overKnee/(1.+overKnee/rounding));')
    && ocean.includes('down*.21+.4+.05*clock'));
  { const top=(raised,at,r)=>{ const e=Math.max(0,raised-at+r); return Math.max(0,Math.min(raised,at-r)+e/(1+e/r)); };
    for (let raised=0;raised<3;raised+=.01) { const y=top(raised,1,.3);
      assert.ok(y<=Math.min(raised,1)+1e-12 && y>=Math.min(raised,1)-.15-1e-12);
      assert.ok(top(raised+.01,1,.3)>y); } }
  // No hard gates on the bore's white: it fades to "at once" toward the edges of the block that holds it back.
  assert.ok(ocean.includes('float gated=smoothstep(.38,.48,incidence.y)*smoothstep(.1,.18,H);') && ocean.includes('rollerFoam=roll.x*gated;')
    && ocean.includes('/omega*smoothstep(.2,.3,H);') && !ocean.includes('/omega*step(.25,H);'));
  // The tip stays 1.5 pixels thick, its rim leaves in fingers, and torn water is white, never a hole onto the dark.
  assert.ok(ocean.includes('world+=position.z*max(0.,1.5*pixel-thick)*smoothstep(.8,1.,jetU)*smoothstep(0.,.02,thick)*jetNormal;')
    && ocean.includes('float pixel=2.*max(.1,-eye.z)/(max(1.,pixelHeight)*projectionMatrix[1][1]);'));
  assert.ok(readFileSync(require('node:path').join(__dirname,'../web/gpu/lip.js'),'utf8').includes('*(1.+.16*finger*(1.-smoothstep(0.,.12,late)));'));
  assert.ok(ocean.includes('float rimmed=.92*(1.-smoothstep(0.,.35,.95*strands-hold)), dense=smoothstep(.3,.8,impactFoam);')
    && ocean.includes('c=(bubblesRGB*white*tornWhite+c/max(.01,sheetOpacity)*glassy*(1.-tornWhite))/alpha;'));
  const lip=readFileSync(require('node:path').join(__dirname,'../web/gpu/lip.js'),'utf8');
  assert.ok(lip.includes('let thin=1.-smoothstep(.002,.005,n.thick);') && lip.includes('feather=smoothstep(1.,6.,-sea.wind.y)'));
  // No pane with vertical ends: the throw runs along the crest as a peel at a peel angle of 40 to 55 degrees
  // (atan(peelSlope): c/peelSlope, 3 to 6 m/s, the crest pass and the riders alike; lead, 1 Jan 2027, after the
  // critics' 5 to 15 m/s of 31 Dec left a tube in the picture for a second), a carried peel throws as hard as the
  // column it comes from (lipCarry), a section's throw dies away over 2 H toward its ends (once a picture for each
  // column), the last half metre of a sheet fades out, and its curtain turns white from the landing line up over
  // .75 s, with white rims round its tears, never black holes.
  { const slope=+ocean.match(/const peelSlope=([.\d]+);/)[1];
    assert.ok(Math.atan(slope)*180/Math.PI>=40 && Math.atan(slope)*180/Math.PI<=55,'peel angle '+slope);
    for (const H of [1.2,1.6,2.2,3]) { const c=3.55*Math.sqrt(H), v=c/slope; assert.ok(v>=3 && v<=6,H+' m: '+v); }
    // It peels from the crest's highs, a new place for each wave, never as a block (throwFirst(), tested above).
    assert.ok(ocean.includes('float first=-7.+${peelSlope.toFixed(2)}*apart*(1.-smoothstep(-1.4,1.2,crestShapeAt(there,m)))*(1.-exp(-there*there/${(crestCentre**2).toFixed(1)}));')
      && ocean.includes('const there=x+.4*i, first=throwFirst(sea,there,m);')
      && ocean.includes('return -7+peelSlope*apart*(1-smooth01((crestDrawnShape(x,phase,{crestSeed:sea.crestSeed})+1.4)/2.6))*(1-Math.exp(-((x/crestCentre)**2)));'));
    assert.ok(ocean.includes('float from=max(first,throwAlone(there,m)), r=from+${peelSlope.toFixed(2)}*abs(there-x);')
      && ocean.includes('const from=Math.max(first,throwAlone(there,m)), r=from+peelSlope*Math.abs(there-x);') && !/\+1\.6\*(Math\.)?abs\(there-x\)/.test(ocean));
    assert.ok(ocean.includes('float strength=smoothstep(0.,.35,formed.y)*(1.-smoothstep(6.,${lipRun.toFixed(1)},own));')
      && ocean.includes('(1-smooth(own,6,lipRun));') && ocean.includes('const lipCarry=lipRun+12*peelSlope;'));
    // The page opens on the break under way, once the wave is chosen: white on the crest in the picture (whiteSeen()).
    assert.ok(ocean.includes('if (best.wave!=null) best.time=breakingMoment(best);') && /function whiteSeen\(wave,time\) \{[^]*?crestAt\(x,time,wave\)/.test(ocean));
    // The section bands turn down with an oblique crest only at points and reefs, each of them one in sandbanks.json.
    { const ids=JSON.parse(ocean.match(/const pointBreaks=new Set\((\[[^\]]*\])\)/)[1].replace(/'/g,'"'));
      const banks=JSON.parse(readFileSync(require('node:path').join(__dirname,'../data/geo/sandbanks.json'),'utf8')).beaches;
      assert.deepEqual(ids,['arrifana-point','carrapateira-left','ponta-ruiva','ingrina','zavial-point']);
      for (const id of ids) assert.ok(/point|reef/i.test(banks.find(b=>b.id===id)?.beach_type ?? ''),id); }
    // A column's lip follows its wave from the bank its biggest set waves throw at (lipBank()), in the crest, the
    // throw line, the sea and the riders' mirror alike, so a set wave throwing 20 m outside the bank is the carrier
    // well before its lip leaves (Amado, 1 Jan 2027: the sheet faded in over its first second in the air).
    assert.ok(ocean.includes('float m=carrier(phaseAt(base.x,lipBank(base.x),clock));') && ocean.includes('float m=carrier(phaseAt(x,lipBank(x),clock));')
      && ocean.includes('float edge=phaseAt(x,lipBank(x),time)-m;') && ocean.includes('float phase=phaseAt(x,lipBank(x),clock), m=phase+2.')
      && !ocean.includes('phaseAt(x,bankAt(x),') && ocean.includes('const ordinary=bankOf(x,0)+Math.max(...[1,2,3,4].map(j=>offshoreShift(sea.profileRoller.value.image.data,x,1+j/16)));'));
    { const src=ocean.match(/function offshoreShift\(data,x,group\) \{[\s\S]*?\n\}/)[0];
      const f=new Function('profileSize','lateralStep','profileBytes','outerLimit',src+'; return offshoreShift;')(8,1,64,20);
      const data=new Uint8Array(3*64).fill(0); for (let i=0;i<8;i++) data.set([10,200,90,40],128+4*i);
      assert.deepStrictEqual([1,2,3,4].map(j=>+(f(data,0,1+j/16)*255/20).toFixed(6)),[10,200,90,40]); }
    // A short section throws less as a whole: a crumble at 1 H wide, full from 3 H (Tonel, 1 Jan 2027).
    assert.ok(lip.includes('tapered[column]=throws*smoothstep(1.,3.,sum/max(strongest,.05)/H);') && lip.includes('if(away>3.*H || !open){break;}'));
    assert.ok(lip.includes('throws=min(throws,beside+away/reach);') && lip.includes('let reach=2.*max(.6,form.x);')
      && lip.includes('let throws=select(0.,tapered[column],edge.w>=.05);') && !lip.includes('for(var k=-8;k<=8;k++)')
      && lip.includes('let rise=select(-1.,down.since/.75,down.state>=2.);') && lip.includes('let climb=min(rise,.4)+1.5*max(0.,rise-.8)+jitter;') && lip.includes('textureStore(waters,cell,vec4f(lipX(f32(cell.x)),fromTip,end,max(n.state,2.*aerated)));')
      && ocean.includes('if(alpha<.03 || jetHere<.02) discard;') && ocean.includes('alpha*=smoothstep(.02,.5,jetHere);') && !ocean.includes('jetHere<.999')
      && ocean.includes('float tornWhite=frayed*max(strung,mix(rimmed,.86+.14*strands,dense));')); }
  // Inside the tube the back wall stays green and open until the tube closes, .45 of the throw's time after the
  // landing: the white waits at the landing line, the heap behind it and the aeration of the landing wait, and the
  // landed sheet holds as the tube's front wall. From then on all of it is as white as if it had never waited; the heap
  // grows from there over 1 sqrt(H/g), as behind any landing (one body of water: nothing stands up whole).
  assert.ok(ocean.includes('const lipThrow={span:[.52,.26],drop:[.78,.13],up:.1,fall:.8,shut:.45,grow:[.40,.03],lead:[.21,.08]};'));
  assert.ok(ocean.includes('float shutting=smoothstep(${(lipThrow.shut-.25).toFixed(2)},${(lipThrow.shut-.1).toFixed(2)},born);')
    && ocean.includes('float above=1.05-1.9*born*shutting+tongue*(.5+born)')
    && ocean.includes('landed=mix(1.,smoothstep(.15,1.05,since)*mix(1.,smoothstep(${(lipThrow.shut-.15).toFixed(2)},${(lipThrow.shut+.85).toFixed(2)},since),tube)')
    && ocean.includes('landedAgo=mix(-1.,1.6*since,step(.02,abs(j.w)));')
    && ocean.includes('smoothstep(mix(.6,-.08,closed),mix(.9,.85,closed),s)'));
  // The landed curtain itself holds 1.45 of the throw's time, 2.4 sqrt(H/g) (the papers session, 31 Dec 2026).
  assert.ok(lip.includes('let sinking=n.since>HOLD*T;') && lip.includes('const HOLD=1.45;') && lip.includes('const SHUT=${f(shut)};') && !lip.includes('sunk'));
  // Then it sinks over .6 s, its height over the face from 0 to -1, and nothing ends it before it is down but another
  // wave (one body of water: cut in one step, Amado's landed white went from L* 74 to 46 in .12 s).
  assert.ok(lip.includes('aboves[i]=select(0.,-under,sinking);') && lip.includes('const HOLD=1.45; const SINK=.6;')
    && lip.includes('&& (!down || n.since>HOLD*T+n.least);') && lip.includes('n.least=select(SINK,.2,n.state==3.);')
    // The jet's landing seeds white water on nine cells, 2.5 times its mass alone (the foam field had gaps under it).
    && lip.includes('*select(1.,2.5,n.state==1.);') && lip.includes('for(var k=0;k<9;k++){'));
  // Its end at the crest is not torn on its own: white reaches it from the landing line (T4, one step at Amado).
  assert.ok(lip.includes('let whole=n.whole*(1.-aerated);') && !/let gone=/.test(lip));
  { // After the tube has closed the heap and the white on the back wall are where they were without the wait.
    const S=.45, sm=(a,b,x)=>{ const t=Math.max(0,Math.min(1,(x-a)/(b-a))); return t*t*(3-2*t); };
    for (let z=S;z<2;z+=.01) near(sm(.15,1.05,z)*sm(S-.15,S,z),sm(.15,1.05,z),1e-12);
    for (let born=S-.1;born<2;born+=.01) near(1.05-1.9*born*sm(S-.25,S-.1,born),1.05-1.9*born,1e-12);
    for (let z=0;z<S-.15;z+=.01) assert.equal(sm(S-.15,S,z),0); }
  // Where the jet lands hard, its front splashes up again, nearly upright, as torn water, to about .6 H over the
  // landing at still water (the papers session, 31 Dec 2026: the lab had .78 to .83), highest 1.0 to 1.25
  // sqrt(H/g) after the landing (Erinin et al. 2023: 1.7; judged footage: 1.0), its front ahead at 1.25 to 1.37
  // times the crest's speed (Erinin et al. 2023), and comes apart into spray on the way.
  assert.ok(lip.includes('let rise=(dropOf(P)-.2)*H*mix(.8,1.05,grain)*smoothstep(.3,.6,P)*smoothstep(.3,.7,reach)*smoothstep(.8,1.4,H);')
    && lip.includes('n.speed=vec3f(.3*n.speed.x,sqrt(2.*G*rise),pace.z*(1.25+.12*grain));') && lip.includes('n.whole=min(n.whole,.3);'));
  for (const P of [.5,.6,.8,1]) for (const f of [.8,1.05]) {
    const rise=f*(lipDrop(P)-.2), apex=Math.sqrt(2*rise);
    assert.ok(apex>=1 && apex<=1.25,P+' '+apex); assert.ok(rise>=.5 && rise<=.76,P+' '+rise); }
  // The jet falls at FALL of g and gains .12 g forward on its way (Erinin et al. 2023, table 2), from the nose, .08 H
  // under the crest and .21 H ahead of it, and lands where lipSpan() and lipDrop() say (the test of the launch above).
  assert.ok(lip.includes('const PUSH=.12;') && lip.includes('let fall=select(vec3f(0.,G,0.),-jet,n.state==1.);'));
  for (const P of [0,.5,1]) {
    const fall=.8, f=.74*lipTime(P), lx=lipSpan(P)-.17-.06*f*f, ly=.5*fall*f*f-(lipDrop(P)-.1);
    const u=lx/f, w=ly/f;
    near(.17+u*f+.06*f*f,lipSpan(P),1e-9); near(-.1+w*f-.5*fall*f*f,-lipDrop(P),1e-9);
    // It leaves level or a little downward, never up over the crest (the overturn run: -.01 to -.18 of c_b).
    assert.ok(w<=0 && w>-.3,'launch '+w); }
  // The columns of the sheet lie twice as close in the middle as on average, half as close at the ends, in order,
  // and the crest pass places them as lip.js does. The tip is never under 1.5 pixels thick, and its rim leaves in fingers.
  { const W=.5, X=v=>v*(W+(1-W)*v*v), D=v=>W+3*(1-W)*v*v;
    near(X(1),1,1e-12); near(D(0),.5,1e-12); near(D(1),2,1e-12);
    for (let v=-1;v<1;v+=.01) { assert.ok(X(v+.01)>X(v)); near((X(v+1e-6)-X(v))/1e-6,D(v),1e-4); } }
  assert.ok(ocean.includes('const lipHalf=110, lipReach=44, lipRun=15, lipWarp=.5;')
    && ocean.includes('float x=${lipHalf.toFixed(1)}*v*(${lipWarp.toFixed(2)}+${(1-lipWarp).toFixed(2)}*v*v);')
    && lip.includes('return HALF*v*(WARP+(1.-WARP)*v*v);') && lip.includes('return DX*(WARP+3.*(1.-WARP)*v*v);'));
  // No two waves break alike: the tongues and the burst of the white water, the rag of the crest and the rise of the
  // heap take their phase from a number of each wave's own (waveSeed()), not from the phase, which repeated them.
  { const mod=(x,y)=>x-y*Math.floor(x/y), permute=x=>mod((34*x+1)*x,289);
    const seed=(m,salt)=>permute(permute(mod(Math.floor(m/(2*Math.PI)+.5),289))+17*salt)/289;
    for (const salt of [1,2,3,4,5,6,7,8]) {
      const seen=[];
      for (let n=-256;n<1792;n++) {
        const m=2*Math.PI*n, s=seed(m,salt);
        assert.ok(s>=0 && s<1 && seed(m+1.5,salt)===s && (34*(289+17*salt)+1)*(289+17*salt)<2**24);
        if (n>=0 && n<289) seen.push(s);
      }
      // Spread over the range: no tenth of it holds more than twice its share of 289 waves.
      for (let b=0;b<10;b++) assert.ok(seen.filter(s=>s>=b/10 && s<(b+1)/10).length<=58,salt+' '+b);
    }
    // Next waves alike within .02 about as often as by chance (11 of 289).
    let alike=0; for (let n=0;n<289;n++) alike+=Math.abs(seed(2*Math.PI*n,1)-seed(2*Math.PI*(n+1),1))<.02;
    assert.ok(alike<=20,alike);
    // The white of the landing and the heap read theirs from the wave table, baked once (plungeTable()), the
    // same numbers to a 510th: hashing them for every vertex took 1.5 K of the heap's loop.
    const plan=setPlan(14.7,[7,4,12,3]), data=new Uint8Array(12*plungeWaves);
    plungeTable(data,2.2,14.7,7*60,plan,setHeights(plan),.78,0);
    for (let i=0;i<plungeWaves;i++) { const n=i<plungeWaves-256 ? i : i-plungeWaves;
      for (let k=0;k<4;k++) near(data[4*(2*plungeWaves+i)+k]/255,seed(2*Math.PI*n,k+1),.5/255+1e-9);
      near(data[4*(plungeWaves+i)+2]/255,seed(2*Math.PI*n,8),.5/255+1e-9); }
    assert.ok(ocean.includes('vec4 seeds=6.2831853*waveRow(jetWave,2);') && ocean.includes('float seed=6.2831853*waveRow(line.x,1).b;')
      && !/waveSeed\((jetWave|line\.x),/.test(ocean) && ocean.includes('new Uint8Array(12*plungeWaves),plungeWaves,3,')); }
  assert.ok(ocean.includes('float waveSeed(float m,float salt){ return permute289(permute289(mod(floor(m/6.2831853+.5),289.))+17.*salt)/289.; }')
    && ocean.includes('d=-1.e4; jetWave=m;') && !ocean.includes('.7*C.z') && ocean.includes('float a=1.7*x+6.2831853*waveSeed(m,5.)'));
  // The flying sheet is white only at its leading tenth, where it tears and under a few millimetres.
  assert.ok(ocean.includes('.08+.50*smoothstep(.90,1.,jetU)+.55*(1.-smoothstep(.35,.98,whole))+.22*(1.-smoothstep(.003,.008,thick))'));
  // Small waves dump on steep sand under a long swell and spill on a gentle beach (Battjes 1974; our webcams).
  assert.ok(shoreBreak(.1,.4,14.6)>=.5 && shoreBreak(.075,.6,14.7)>=.5 && shoreBreak(.05,1,14.7)===0 && shoreBreak(.1,.4,6)>shoreBreak(.1,1.5,6));
}
// Spray goes with the wind (web/gpu/surf.js). In a calm no mist is torn off or splashed up, and
// what there is reaches as far as the wind carries it in the seconds it stays dense.
{
  const text=fs.readFileSync(path.join(__dirname,'../web/gpu/surf.js'),'utf8');
  const {sprayFor,mistReach}=vm.runInNewContext(text.slice(text.indexOf('// SPRAY'),text.indexOf('// /SPRAY'))+';({sprayFor,mistReach})');
  for (const [wx,wz] of [[0,0],[1.5,-2],[0,2.9],[-2.9,0]]) assert.equal(sprayFor(wx,wz).blow,0,`mist in a calm of ${Math.hypot(wx,wz)} m/s`);
  // Every birth of mist in the shader is weighed by blow, the wind's share: mist comes off the
  // crest only when the wind does not blow onto the beach, and a little from where the lip lands.
  const births=text.match(/[^\n]*d\.size=-\([^\n]*/g);
  assert.ok(births.length>=2 && births.some(line=>/\boutward\b/.test(line)));
  for (const line of births) assert.ok(/sea\.sunlight\.w|\bblow\b/.test(line),'mist without wind: '+line.trim());
  // Offshore, onshore and across: the further, the harder it blows.
  for (const [ax,az] of [[0,-1],[0,1],[1,0],[-.6,-.8]]) {
    let last=0;
    for (const speed of [3.5,5,7,9,12,16]) {
      const reach=mistReach(ax*speed,az*speed), {life}=sprayFor(ax*speed,az*speed);
      assert.ok(reach>last,`mist at ${speed} m/s reaches ${reach.toFixed(1)} m, no further than at less wind`);
      // About the wind near the water times the time it lasts, give or take what it left with.
      const carried=.8*speed*life;
      assert.ok(Math.abs(reach-carried)<1+.2*carried,`mist at ${speed} m/s reaches ${reach.toFixed(1)} m, the wind carries it ${carried.toFixed(1)} m`);
      last=reach;
    }
    // From a light breeze to a strong one the reach grows several times.
    assert.ok(mistReach(ax*12,az*12)>4*mistReach(ax*4,az*4));
  }
  // Without wind it would stay within about a metre of the splash.
  assert.ok(mistReach(0,0)<1.5);
  // Drops draw out only when fast, and never longer than six widths: no needles of spray (cinema critic, phone-05).
  assert.ok(text.includes('let fast=smoothstep(5.,11.,length(d.speed));') && text.includes('select(max(sea.size.w,.04)*mix(.35,1.,fast),.15,mist)')
    && text.includes('let streak=select(min(long,6.*radius),long,mist);') && text.includes('vec2f(radius,radius+.5*streak)'));
  // The veil the wind blows off the crest (critic, 1 Jan 2027: in 50 of 62 barrel photos of these beaches, .2 to
  // .5 of the face above the crest, up to about the whole face in a strong offshore wind). None in a calm, nor
  // onshore: no air blows against the face then.
  const {veilFor}=vm.runInNewContext(text.slice(text.indexOf('// SPRAY'),text.indexOf('// /SPRAY'))+';({veilFor})');
  for (const [wx,wz] of [[0,0],[1,-.9],[0,-1.4],[2.9,0],[0,4]]) assert.ok(veilFor(wx,wz).gain===0 && veilFor(wx,wz).rise===0,`a veil in a calm of ${Math.hypot(wx,wz)} m/s`);
  // Offshore it stands .2 to .5 of the face high in a moderate wind, up to the face in a strong one, and
  // leans back out to sea. It grows with the wind.
  let before={rise:0,gain:0};
  for (const speed of [4,6,7.2,9,12,16]) {
    const veil=veilFor(0,-speed);
    assert.ok(veil.rise>=before.rise && veil.gain>=before.gain && (speed>12 || veil.rise>before.rise && veil.gain>before.gain) && veil.trail>0 && Math.abs(veil.side)<1e-9,`offshore veil at ${speed} m/s`);
    before=veil;
  }
  assert.ok(veilFor(0,-4.5).rise>=.2 && veilFor(0,-7.5).rise<=.6 && veilFor(0,-16).rise<=1 && veilFor(0,-16).rise>=.6);
  // Onshore wind presses it down onto the face and leans it toward the beach; across the beach it is lower and
  // drifts along the crest with the wind.
  for (const speed of [5,8,12]) {
    const off=veilFor(0,-speed), on=veilFor(0,speed), along=veilFor(speed,0), back=veilFor(-speed,0);
    assert.ok(on.rise<.25*off.rise && on.trail<0 && on.gain<.3*off.gain);
    assert.ok(along.rise<off.rise && along.rise>=on.rise && along.gain<off.gain && along.side>0 && back.side<0 && Math.abs(along.trail)<1e-9);
    if (speed>=8) assert.ok(along.rise>0 && along.gain>0);
  }
  // The shader takes it from the wind: drawn only where veilFor() gives it, as dense as its gain. And only off water
  // that has come apart: the lip's torn share, or a crest a strong wind strips in tufts. An intact lip throws none
  // (seam audit, trial e3a: a bright line along an untorn crest).
  assert.ok(text.includes('return vec3f(sea.veil.w*max(torn,stripped)') && text.includes('if (veil.gain>0) {'));
  assert.ok(/let torn=throws\*min\(1\.,1\.6\*tornShare\(c\)\)/.test(text) && /let stripped=smoothstep\(\.55,1\.,sea\.veil\.w\)\*standing\*tuft;/.test(text));
}
// The bore goes all white 16 m after the peel reaches a part of the crest, not 16 m after the bank, in the shader,
// the far sea and the JS twin alike: from the bank every section went white as one wall 10 to 16 m in, wherever the
// peel was (Amado 1 Jan 10:00: 31 m/s along the crest, 11 degrees).
{
  const ocean=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8');
  for (const part of ['float settled=fill*smoothstep(0.,16.,min(run,(seam-.375)/peelGain));','foam*=mix(lip,1.,smoothstep(0.,16.,min(run,(seam-.375)/peelGain)));',
    'fill*smooth(Math.min(run,(seam-.375)/sea.peelGain.value),0,16)']) assert(ocean.includes(part),part);
}
// The open shoulder ahead of the peel eases off (shoulderEase, unfolded()): well ahead of the peel a swell, steep only
// within its last metres. Where the section has begun to break (the lip above 0) nothing changes, so the throwing
// face and its tube stay as they were.
{
  const ocean=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8'), e=new Function(ocean.match(/const shoulderEase=\{[^\n]*\};/)[0]+'return shoulderEase;')();
  assert(e.near>=0 && e.far<=30 && e.far-e.near>=8 && e.lean>=0 && e.lean<1 && e.gather>=0 && e.gather<1);
  // From where the lip of peeling() leaves 0: its spread, the same numbers.
  assert(ocean.includes('float spread=.375+.25*max(0.,face-1.5)*pitching;'));
  for (const part of ['float toBank=bank-d+slope/(k*max(.38,incidence.y)), run=max(0.,toBank);',
    'float nearPeel=1.-smoothstep(shoulderEase.x,shoulderEase.y,run-.5*(toBank+sqrt(toBank*toBank+1.))-(seam+.125*(face-1.5+abs(face-1.5))*pitching)/peelGain);','float leans=breaking*mix(shoulderEase.z,1.,nearPeel);',
    '(1.+.39*leans)','+ leans*a*(.26*peak','float gather=smoothstep(-3.4,-.35,age+ahead)*mix(shoulderEase.w,1.,nearPeel);'])
    assert(ocean.includes(part),part);
  assert(ocean.includes('shoulderEase:{value:new T.Vector4(shoulderEase.near,shoulderEase.far,shoulderEase.lean,shoulderEase.gather)}'));
}
// The face of a throwing crest turns over (overturned() in web/ocean.js). Its wall below .25 H under the crest, as
// the shader draws it row by row, for any face from .7 to 1.1 H: concave all the way down, no corner (the way it
// points turns less than 3 degrees from row to row, and never back), no radius at the foot under .3 H, level as it
// meets the trough; for a section that throws at least half, whatever it varies along the crest, at a tenth of its
// height 30 to 45 degrees, at a quarter 50 to 65, at half 75 to 90. All of it also once the lip's rows have left
// and the foot has tightened (late, overturnFoot.tight).
{
  const {r,soft,vary,run,tight}=overturnFoot;
  for (let F=.7;F<=1.1001;F+=.1) for (const w of [0,.25,.5,.75,1]) for (const v of [-1,0,1]) for (const late of [0,.5,1]) {
    const R=Math.min(F-.25,F*(r+soft*(1-w)+vary*v))*(1-tight*late), hv=F-.25-R, pts=[];
    for (let u=.5;u<=2.1;u+=.002) { const l=(u-.5)*run-hv, f=Math.min(Math.max(l/R,0),Math.PI/2);
      pts.push([R*(1-Math.cos(f))+Math.max(l-Math.PI/2*R,0),F-.25-hv-R*Math.sin(f)-Math.min(l,0)]); }
    let was=-Math.PI/2;
    const dir=[];
    for (let i=1;i<pts.length;i++) { const a=Math.atan2(pts[i][1]-pts[i-1][1],pts[i][0]-pts[i-1][0]);
      assert.ok(a>=was-1e-9 && a-was<3*Math.PI/180,`the wall has a corner at F ${F.toFixed(1)}, row ${i}`); was=a; dir.push([pts[i][1],-a*180/Math.PI]); }
    assert.ok(Math.abs(was)<1e-6 && Math.abs(pts.at(-1)[1])<1e-9,'the wall meets the trough level');
    const deg=h=>dir.find(([y])=>y<=h*F)[1];
    if (w>=.5) assert.ok(deg(.1)>=30 && deg(.1)<=45 && deg(.25)>=50 && deg(.25)<=65 && deg(.5)>=75 && deg(.5)<=90,`the wall's angles at F ${F.toFixed(1)}, w ${w}, late ${late}: ${[.1,.25,.5].map(deg).map(Math.round)}`);
    assert.ok(R>=.3);
  }
}
// The face develops as its age passes 1.5 to 2.55 (unfolded()), over at least 4 m of water wherever the age moves fast:
// with the window fixed in age it fell within 1.8 m at Arrifana, a row of the far sea, and drew a crease along the
// shoulder (critic #8). Along a crest passing a bank, for swells of 8 to 16 s and faces of .8 to 4 m, the share
// developed never rises by more than .38 over a metre (it rose by all of it before), and where the age moves slowly
// the window is the old one.
{
  const ocean=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8');
  assert.ok(ocean.includes('float ageWindow=max(1.05,4.*(1.+abs(peak))*rate*sqrt(9.81/face)/omega);')
    && ocean.includes('smoothstep(2.025-.5*ageWindow,2.025+.5*ageWindow,age);'),'the age window of developed');
  const ss=(a,b,x)=>{ const v=Math.min(Math.max((x-a)/(b-a),0),1); return v*v*(3-2*v); };
  for (const T of [8,12,16]) for (const face of [.8,1.5,2.5,4]) for (const depth of [3,6,10]) {
    const omega=2*Math.PI/T; let k=omega*omega/9.81; for (let i=0;i<40;i++) k=omega*omega/(9.81*Math.tanh(k*depth));
    for (const inc of [.4,.7,1]) for (const phase0 of [-1.5,-.5,0,.5,1.5]) {
      const rate=k*inc, C=Math.sqrt(9.81/face)/omega;
      const dev=d=>{ const phase=phase0-rate*d, peak=Math.cos(phase), age=(Math.sin(phase)-d*rate)*C,
        w=Math.max(1.05,4*(1+Math.abs(peak))*rate*C); return ss(2.025-.5*w,2.025+.5*w,age); };
      for (let d=-30;d<30;d+=.05) assert.ok(Math.abs(dev(d+1)-dev(d))<=.38,`developed jumps at T ${T}, face ${face}, d ${d}`);
    }
  }
  const w=(rate,face,omega)=>Math.max(1.05,4*2*rate*Math.sqrt(9.81/face)/omega);
  assert.ok(w(.005,3,2*Math.PI/12)===1.05);
}
// The back of a shoaling crest (backWidth in unfolded()) grows long against its front with the Ursell number, as
// Ruessink et al. (2012) with the wave form of Abreu et al. (2010) give it: from crest to half height 1.6 to 2.8
// times the front's from Ur 2 on with the crest as narrow as the scene makes it (3 at most with any narrowness),
// under 1.1 times where Ur is small. The front does not move, the crest stays
// the highest point at the angle 0, each side falls all the way to the trough, and the two meet there.
{
  const ocean=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8');
  for (const s of ['float ursell=pow(max(0.,2.24*group/(omega*omega*max(.1,face))),1.82)*pow(1.+.0195*max(0.,d-bank)/max(.1,face),-4.17);',
    'float pitched=1.+1.45*ursell/(ursell+3.26), backWidth=1.+(pitched*pitched-1.)*smoothstep(-.15,.15,slope)*smoothstep(-1.,0.,peak);',
    'float narrow=exp(narrowness*(cos(phase+.55*slope)-1.)/backWidth);','exp(2.4*narrowness*span*span*(back-1.)/backWidth)'])
    assert.ok(ocean.includes(s),`the long back: ${s.slice(0,40)}`);
  const ss=(a,b,x)=>{ const v=Math.min(Math.max((x-a)/(b-a),0),1); return v*v*(3-2*v); };
  const narrow=(phi,N,U,width=true)=>{ const slope=Math.sin(phi), peak=Math.cos(phi), p=1+1.45*U/(U+3.26),
    w=width ? 1+(p*p-1)*ss(-.15,.15,slope)*ss(-1,0,peak) : 1; return Math.exp(N*(Math.cos(phi+.55*slope)-1)/w); };
  const half=(f,dir)=>{ let x=0; while (f(x)>.5) x+=dir*1e-3; return Math.abs(x); };
  for (const T of [8,12,16]) for (const face of [.8,1.5,2.5,4]) for (const group of [.6,1,1.3]) for (const out of [-20,0,35,75,150,300]) {
    const omega=2*Math.PI/T, Ur=2.24*group/(omega*omega*face)*Math.pow(1+.0195*Math.max(0,out)/face,-2.29), U=Math.pow(Ur,1.82);
    let k=omega/Math.sqrt(9.81*face/.78); for (let i=0;i<40;i++) k=omega*omega/(9.81*Math.tanh(k*face/.78));
    const own=Math.min(8,Math.max(3.5,.27/(k*k*face*face))), far=ss(28,200,out);
    for (const N of [own*(1-far)+3.5*far,3.5,8]) {
      const f=phi=>narrow(phi,N,U), tag=`T ${T}, face ${face}, group ${group}, ${out} m out, narrowness ${N}`;
      for (let phi=-Math.PI;phi<-.15;phi+=.01) assert.ok(Math.abs(f(phi)-narrow(phi,N,U,false))<(phi>-Math.PI+.16 ? 1e-12 : 1e-4),`the front moved, ${tag}`);
      let last=f(0);
      for (let phi=.002;phi<=Math.PI;phi+=.002) { const v=f(phi); assert.ok(v<=last+1e-12,`the back rises at ${phi.toFixed(3)}, ${tag}`); last=v; }
      assert.ok(Math.abs(f(Math.PI-1e-9)-f(-Math.PI+1e-9))<1e-6,`the sides do not meet at the trough, ${tag}`);
      const ratio=half(f,1)/half(f,-1);
      if (Ur>=2) assert.ok(ratio>=1.6 && ratio<=(N===own*(1-far)+3.5*far ? 2.8 : 3),`back ${ratio.toFixed(2)} times the front at Ur ${Ur.toFixed(2)}, ${tag}`);
      if (Ur<=.3) assert.ok(ratio<1.1,`back ${ratio.toFixed(2)} times the front at Ur ${Ur.toFixed(2)}, ${tag}`);
      assert.ok(ratio>=1,`back shorter than the front, ${tag}`);
    }
  }
}
// The rows ahead of a throwing crest (onCrest(), overturnRows): in order everywhere, the one on the crest stays on it,
// at least three times as many where the nose turns (.17 to .33 faces ahead at rest), never under .7 as many.
{
  const {at,spread,gain}=overturnRows;
  for (const face of [1,1.6,2.5,3.5]) {
    const f=Math.max(1,face), o0=at*f, s=spread*f, moved=o=>o-gain*((o-o0)*Math.exp(-(((o-o0)/s)**2))+o0*Math.exp(-((o0/s)**2)));
    assert.ok(Math.abs(moved(0))<1e-12,'the row on the crest stays on it');
    let last=-Infinity;
    for (let o=-4*f;o<=6*f;o+=.001*f) { const y=moved(o), rate=(moved(o+1e-4)-moved(o-1e-4))/2e-4;
      assert.ok(y>last && 1/rate>=.7,`rows out of order or thinned at ${o.toFixed(2)} m, face ${face}`); last=y;
      if (o>=.17*f && o<=.33*f) assert.ok(1/rate>=3,`only ${(1/rate).toFixed(2)} times the rows at the nose, face ${face}`); }
  }
}
// Along the crest the sea's normal is the slope over the columns on either side of the point, centred (the slope the
// grid can draw), not 5 cm on: finer detail sampled column by column drew fans of stripes on the wall under a lip.
// The jet handed to overturned() as the one 5 cm on runs at the same pace, so a throw that runs evenly along the crest
// reads the same as before.
{
  const ocean=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8');
  assert.ok(ocean.includes('float height, stride=clamp(spacing.x,.05,4.);')
    && ocean.includes('vec4 jet=localJet(base+vec3(i==0 ? -stride : i==1 ? stride : 0.,0.,0.),at);')
    && ocean.includes('vec3 p=unfolded(base+vec3(i==1 ? -stride : i==2 ? stride : 0.,0.,i==3 ? .05 : 0.),clock,spacing,bent,tall,age);')
    && ocean.includes('else if(i==1) dx=-p;\n    else if(i==2) dx+=p;\n    else dz=p-world;'),'the normal along the crest spans the columns beside the point');
  assert.ok(ocean.includes('vec4 pace=(after-before)*(.025/stride);'),'overturned() reads the pace of the throw over the same columns');
  // A throw whose time runs on evenly along the crest: the jet 5 cm on, as overturned() reads it, is the same.
  for (const stride of [.05,.19,.37,1.2,4]) for (const slope of [0,.3,-2,7]) {
    const t=x=>.4+slope*x, pace=(t(stride)-t(-stride))*(.025/stride);
    assert.ok(Math.abs(pace-(t(.05)-t(0)))<1e-12,`pace at stride ${stride}`);
  }
}
// Riders stand on the face as it is drawn (surfaceAt() in web/ocean.js, the footings of makeRider): where it is turned
// over (turned > 0) it is the sea's own loop, receiverAt() and then overturned() on the same crest and jet, with the
// white of the rows it turned faded the same way. The jet beside it is looked up wherever overturned() would read it:
// wherever the section's overturn is on and the throw still to come (t < 0). The bow, the tail and the fourth row hand
// out turned, the middle keeps the bend of the bay.
{
  const ocean=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8');
  const body=name=>{ const a=ocean.indexOf(name), b=ocean.indexOf('\n}',a); assert.ok(a>0 && b>a,`no ${name}`); return ocean.slice(a,b); };
  const at=body('vec3 surfaceAt(vec3 base, out vec4 crest) {'), sea=body('  float rolled=0.;\n  for(int i=0;i<4;i++){');
  assert.ok(ocean.indexOf('vec3 overturned(vec3 p,vec3 C,vec4 j,vec4 a,float u){')<ocean.indexOf('vec3 surfaceAt('),'overturned() comes before surfaceAt()');
  assert.ok(sea.includes('vec3 anchor=i==1 ? left : i==2 ? right : C;\n    vec4 jet=i==1 ? before : i==2 ? after : j;\n    p=receiverAt(p,anchor,jet,bent,landed);\n    p=overturned(p,anchor,jet,jet+pace,(jetWave-bent.x)/k);')
    && sea.includes('crest=vec4(bent.x,bent.yzw*vec3(1.-turned,1.-turned,1.))'),'the sea turns its face over after the receiver');
  assert.ok(/p=receiverAt\(p,C,j,crest,impact\);\n(?:\s*\/\/[^\n]*\n)*\s*vec4 a=j;\n\s*if\(j\.x>0\. && j\.z<0\. && j\.z>-\$\{overturnFoot\.rise\.toFixed\(2\)\} && j\.w>\$\{overturnFoot\.taper\[0\]\.toFixed\(2\)\}\)\{ float e; a=localSection\(base\+vec3\(\.05,0\.,0\.\),e\); \}\n\s*p=overturned\(p,C,j,a,\(jetWave-crest\.x\)\/k\);\n\s*crest\.yz\*=1\.-turned;\n\s*return p;/.test(at),
    'the riders stand on the face as the sea draws it');
  assert.ok(ocean.includes('found.w=slot.y>1.5 && slot.y<2.5 ? (halfWidth>0. ? contour(position.x) : 0.) : turned;'),'the footings hand out turned');
  // Outside that test the jet beside it changes nothing: the overturn is off, or its along-crest term is nought.
  const {taper,rise,near,quick}=overturnFoot, ss=(a,b,x)=>{ const v=Math.min(Math.max((x-a)/(b-a),0),1); return v*v*(3-2*v); };
  for (let t=-3;t<=3;t+=.01) for (let w=0;w<=1.2;w+=.01) {
    if (t<0 && t>-rise && w>taper[0]) continue;
    const on=ss(taper[0],taper[1],Math.min(w,1))*ss(-rise,0,t)*(1-ss(1.3,2.2,t));
    for (const [H,rate] of [[1,0],[2,.3],[3.5,5]]) {
      const term=1-ss(near[0],near[1],Math.max(-t,0)/Math.max(20*rate*H,quick));
      assert.ok(on===0 || term===1,`the jet beside matters at t ${t.toFixed(2)}, w ${w.toFixed(2)}`);
    }
  }
}
// The scene is drawn from web/gpu/shaders.json, translated from this GLSL. A shader that was
// changed here and not translated again would leave the page without its 3D view. The fingerprint
// (digest() in research/lab/gpu/wgsl.py, the same two patterns) takes the GLSL and every top-level
// const whole: its first line and the lines that go on from it (indented, or closing a bracket), so a
// table over several lines whose numbers go into a shader counts as the shader.
{
  const {readFileSync}=require('node:fs'), {createHash}=require('node:crypto'), web=require('node:path').join(__dirname,'../web/');
  const text=['ocean.js','shore.js'].map(f=>readFileSync(web+f,'utf8').replaceAll('\r\n','\n')).join('');
  const parts=[...text.match(/`(?:[^`\\]|\\.)*`/gs).filter(t=>/\b(?:uniform|varying|vec[234]|float)\b/.test(t)),...text.match(/^const [^\n]*(?:\n[ \t}\])][^\n]*)*/gm)];
  assert.equal(JSON.parse(readFileSync(web+'gpu/shaders.json','utf8')).source,createHash('sha256').update(parts.join('\n')).digest('hex').slice(0,16),
    'A shader changed: run research/lab/gpu/wgsl.py');
}
// The lip's pictures (gpu/lip.js) are full floats read cell by cell: WebGPU cannot filter them, so the translation binds
// them unfilterable (DEPTHS in research/lab/gpu/wgsl.py). One missing there got a filtering sampler, no pipeline of
// the sheet was valid, and the whole picture stayed black (lipAbove, 007aal5).
{
  const {readFileSync}=require('node:fs'), path=require('node:path');
  const wgsl=readFileSync(path.join(__dirname,'../research/lab/gpu/wgsl.py'),'utf8'), ocean=readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8');
  const depths=new Set(/DEPTHS = \{([^}]*)\}/.exec(wgsl)[1].match(/"\w+"/g).map(s=>s.slice(1,-1)));
  for (const name of new Set([...ocean.matchAll(/texelFetch\((lip\w+),/g)].map(m=>m[1])))
    assert.ok(depths.has(name),name+' is read cell by cell: add it to DEPTHS in research/lab/gpu/wgsl.py');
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
