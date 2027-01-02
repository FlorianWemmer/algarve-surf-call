// Run with node engine/ocean_check.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// A scene script without its import and export lines
const script = name=>fs.readFileSync(path.join(__dirname,`../web/${name}.js`),'utf8').replace(/^(?:import|export) \{[^}]*\}.*/gm,'');
// Scripts with names of their own inside: only what is listed comes out.
const sealed = (name,...out)=>`const {${out}}=(()=>{${fs.readFileSync(path.join(__dirname,`../web/${name}.js`),'utf8').replace(/^export (?=function)/gm,'')}\nreturn {${out}};})();`;
// In a function, not at the top of a context: there every name is looked up on the global object, four times slower.
const inside=vm.runInNewContext('(Math=>{'+[script('shore'),script('surfer'),sealed('gpu/outline','outline','bakeHeight'),script('ocean')].join('\n')+'\n;return name=>eval(name)})(Math)');
// Everything the three scripts declare, by name.
const page=new Proxy({},{get:(_,name)=>inside(name)});
const {planTrips,tripAt,boxesTouch,ownKind,gradeRoads,roadRows,indexHeights,turnTo,stays,trackWay,strideTime,metresAfter,visitStages,
  groundAt,laneDepth,surferOf,foamFront,takeoffs,closeout,rideLine,lineAt,weightAt,leastWave,turnSpeed,spills,leapPose,losing,body,bodyOf,
  strokeAt,lessonOf,wadePose,seatPose,paddlePose,sitPose,ridePose,rideBalance,popTime,popUp,kickPose,hangPose,pronePose,slideUp,kneeDive,slidePose,slideTime,
  boardKinds,setPlan,setWindow,setHeights,groupHeight,nextSetTime,setApproach,cruise,flightPath,complete,
  between,copied,assign,sameWave,propagate,profileAt,profileSize,profileRows,offshoreShift,waveProfile,rollerAt,offshoreDistance,traceProfiles,
  placeLineup,frameShot,clearView,looks,shelfProfile,shelfAt,bankTangent,straightenSpan,waveNumber,baySize,centreIndex,breakFrame,
  breakContour,bendAt,riderZ,survey,seaRows,seaGrids,leashOf,cordOf,tethered,losesBoard,apartOf,spillOf,apartAt,fetchPose,swimPose,
  tumblePose,flipped,vec,crestDrawn,crestDrawnShape,crestFade,crestSeedOf,setShader,barField,breakPlan,barsAt,barFocus,peelDrive,peelWait,peelRow,ownLine,crestHigh,
  bars,barSure,barTexels,barWaves,barUnevenDrawn,barOrigin,throwOdds,throwLaw,heightPush,bedPush,hourPush,luckPush,landsAt,lipEdge,strengthOf,strengthAt,throwLong,throwLeast,throwCompany,companyCells,wholeThrow,waitedThrow,waitSlope,waitCells,throwOuter,lipCarry,throwEven,throwsWith,bedSlope,bedTable,bedAt,wavePush,plungeTable,plungeRows,
  plungeAt,throwsAt,waveDraw,lipSpan,lipDrop,lipTime,plungeWaves,lipAge,crestPlan,
  crestPlanAt,planRange,refractionLag,planStep,lipThrow,sweptRows,sweptTip,sweptClose,sweptAt,seaLanes,laneKnots,rowReach,rowMiddle,surfRows,throwFirst,peelSlope,peelAside,peelAsides}=page;

// The outline of the breaking wave as the page reads it (web/gpu/outline.js): [heights ahead of the crest, heights below it] at s
const {outline:waveOutline,createOutline}=new Function(fs.readFileSync(path.join(__dirname,'../web/gpu/outline.js'),'utf8').replace(/^export /gm,'')+'\nreturn {outline,createOutline};')();
const waveNet=createOutline({DataUtils:{toHalfFloat:v=>v},DataTexture:class { constructor(data,width,height) { Object.assign(this,{data,width,height}); } }});
// Places on it: the crest, and the back wall of the tube.
const outlineAtS={crest:.172,under:.585};

// A sloping headland with a paved strip, a roof and a steep inland face.
{
  const ground={soil:(x,z)=>x<0 ? 0 : 12+.12*x+Math.max(0,z-550),
    rooftop:(x,z)=>z>0 && x<220 ? 60 : -Infinity,paved:(x,z)=>Math.abs(z)<15};
  for(const fine of [false,true]) {
    const {at,grade,n}=complete(page.groveSites(ground,fine));
    let ridge=0;
    for(let i=0;i<n;i++) {
      const [x,y,z]=at.subarray(4*i,4*i+3);
      assert.ok(x>0 && z<553 && !ground.paved(x,z) && ground.rooftop(x,z)===-Infinity);
      assert.ok(Math.abs(y-ground.soil(x,z))<.001 && Math.abs(grade[2*i]-.12)<.001);
      if(x>720) ridge++;
    }
    assert.ok(ridge>0,'scrub continues beyond the near bushes');
  }
}

// A north-facing photo patch rotated into local beach coordinates. A
// single green pixel and dark grey shadows must not generate a stand.
{
  const pixels=new Uint8Array(320*320*4);
  for(let i=0;i<pixels.length;i+=4) pixels.set([55,55,55,255],i);
  const green=(u,v)=>pixels.set([58,64,42,255],4*(v*320+u));
  green(90,90);
  const ground={soil:()=>18,rooftop:(x,z)=>z<-95 ? 27 : -Infinity,paved:x=>x<30};
  const sample=(exposed,cap=64)=>{
    const sites=new Float32Array(cap*4);
    const n=page.woodlandSites(ground,pixels,{x:0,y:1},exposed,sites);
    return sites.slice(0,n*4);
  };
  assert.equal(sample(false).length,0);
  for(let u=166;u<180;u++) for(let v=163;v<176;v++) green(u,v);
  const group=sample(false);
  assert.ok(group.length>12);
  assert.deepEqual(sample(false,3),group.slice(0,12));
  for(let i=0;i<group.length;i+=4) {
    assert.ok(group[i]>=33 && group[i]<80);
    assert.ok(group[i+2]>=-95+8*group[i+3]-.001 && group[i+2]<=-59);
    assert.equal(group[i+1],18);
  }
  assert.ok(sample(true).every((v,i)=>i%4!==3 || v<1.1));
}

// The canopy follows the grid edges, including at the corners of the
// cropped area. No diagonal may span a hollow between adjacent hills.
{
  const map={parameters:{widthSegments:8,heightSegments:6},
    attributes:{position:{getX:k=>k%9-4,getZ:k=>Math.floor(k/9)-3}}};
  const T={BufferGeometry:class {
    setAttribute(name,value){this[name]=value;}
    setIndex(indices){this.indices=indices;}
  },Float32BufferAttribute:Float32Array};
  const {position,indices}=page.ridgeStrips(T,map,2);
  assert.equal(position.length,5*5*6);
  assert.equal(indices.length,2*5*4*6);
  for(let i=0;i<indices.length;i+=3) {
    const tri=indices.slice(i,i+3).map(k=>position.slice(3*k,3*k+3));
    const spans=[0,1,2].map(j=>Math.max(...tri.map(p=>p[j]))-Math.min(...tri.map(p=>p[j])));
    assert.equal(spans[1],1);
    assert.equal(spans[0]+spans[2],1);
    assert.ok(tri.every(([x,y,z])=>Math.abs(x)<=2 && Math.abs(z)<=2));
  }
}

// The diagonal of a triangulated roof plane is not a ridge. A valley
// remains open, and changing the face winding must not change the caps.
{
  const triangles=[0,1,2,0,2,3,0,3,4,0,4,1];
  const hip=h=>[0,h,0,-3,0,-3,3,0,-3,3,0,3,-3,0,3];
  assert.equal(page.roofFolds(hip(1),0,triangles).length,4);
  assert.equal(page.roofFolds(hip(1),0,triangles.slice().reverse()).length,4);
  for(const h of [0,-1]) assert.equal(page.roofFolds(hip(h),0,triangles).length,0);
  const pitched=[-4,0,-3,4,0,-3,4,0,3,-4,0,3,-1,1,0,1,1,0];
  const caps=page.roofFolds(pitched,0,[0,1,5,0,5,4,1,2,5,2,3,4,2,4,5,3,0,4]);
  assert.equal(caps.length,5);
  assert.ok(caps.some(([a,b])=>a===12 && b===15));
}

// Follow warm sand inland across an isolated dark umbrella. Stop at
// the rock mask, rooftops and paving, and leave detached pale lots alone.
{
  const pixels=new Uint8Array(320*320*4), mask=new Uint8Array(320*320);
  const at=(u,v)=>320*(160+v)+160+u;
  for(let u=-2;u<=2;u++) for(let v=0;v<=9;v++) pixels.set([210,184,166,255],4*at(u,v));
  pixels.set([40,50,57,255],4*at(0,2));
  pixels[4*at(1,3)+3]=0;
  const ground={soil:(x,z)=>z< -24 ? 1.4 : 4,paved:(x,z)=>z===3.5,rooftop:x=>x===-7.5 ? 8 : -Infinity};
  page.beachMask(ground,pixels,{x:1,y:0},mask);
  assert.equal(mask[at(0,2)],255);
  assert.equal(mask[at(0,5)],255);
  for(const [u,v] of [[1,3],[-2,2],[0,6],[0,8]]) assert.equal(mask[at(u,v)],0);
  const packed=new Uint8Array(mask.length*2);
  for(let i=0;i<mask.length;i++) packed[2*i+1]=i%256;
  page.beachMask(ground,pixels,{x:1,y:0},packed);
  for(let i=0;i<mask.length;i++) {
    assert.equal(packed[2*i],mask[i]);
    assert.equal(packed[2*i+1],i%256);
  }
}

// The film of the coast (web/cinema.js)
{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'), ids=Object.keys(JSON.parse(read('data/geo/bays.json')));
  const {reelPlaces,reelAt,reelHour,reelLights}=vm.runInNewContext(script('cinema')+'\n;({reelPlaces,reelAt,reelHour,reelLights})',{});
  for (const [id] of reelPlaces) assert.ok(ids.includes(id),`the film goes to ${id}, which is no beach of the page`);
  const line=time=>({time,pop:.75,height:1.5,points:Array.from({length:Math.round(time/.05)+1},(_,i)=>({x:.35*i,lift:.5}))});
  const ride=(time,end)=>({time,end,pops:60,way:1,who:{},turn:{wave:4,x0:0,line:line(time)},passing:{x:4,z:-12}}), surfer={x:3,y:.5,z:-20,way:1,yaw:.4,bank:.1,stands:1,fore:[.4,-.1,.9],calm:{x:3,y:.5,z:-20},head:[3,1.9,-20],lean:.1,on:(a,b,c)=>[3+a,.5+b,-20+c]};
  const place=()=>({x:90,y:30,z:40}), set={middle:{x:0,z:-29},pack:{x:4,z:-40},lookout:place,sand:place,rides:[ride(4,'kick'),ride(9,'fall')]};
  for (let turn=0;turn<20;turn++) for (const alone of [false,true]) {
    const shots=reelAt(alone ? {...set,lookout:()=>null,sand:()=>null,rides:[]} : set,turn);
    assert.ok(shots.length>(alone ? 0 : 3) && shots.every(s=>s.length>1.79 && s.length<15),`turn ${turn}: ${shots.map(s=>s.name+' '+s.length.toFixed(1))}`);
    for (const shot of shots) for (const u of [0,.5,1]) {
      const {eye,look,lens}=shot.ride ? shot.shot(surfer,u,shot.ride) : shot.at(u,u*shot.length);
      assert.ok([...eye,...look,lens].every(Number.isFinite) && lens>5 && lens<100 && Math.hypot(...eye.map((v,i)=>v-look[i]))>.5,`${shot.name} at ${u}: ${eye} to ${look}`);
    }
  }
  // Who falls is seen from his own head until .3 s before it, never in it; a film never cuts to a shot under 1.5 s
  for (let turn=0;turn<40;turn++) for (let time=2;time<=15;time+=.25) for (const end of ['fall','off','kick']) {
    const shots=reelAt({...set,rides:[ride(time,end)]},turn), falls=end!=='kick';
    for (const s of shots) {
      assert.ok(s.length>=1.5,`turn ${turn}, a ride of ${time} s (${end}): ${s.name} lasts ${s.length.toFixed(2)} s`);
      if (falls && (s.name==='eyes' || s.name==='nose')) assert.ok(s.start+s.length<=time-.29,`turn ${turn}, a fall after ${time} s: ${s.name} until ${(s.start+s.length*s.pace).toFixed(2)} s`);
    }
  }
  // Waves that throw: a peel has a side and a pace a camera can follow, a wall that falls at once has none. A ride with the
  // lip behind the surfer starts with a camera that faces it, and no kind of shot takes over 40 % of a round.
  {
    const {reelPeel,reelFalls,reelWaves,reelAt:at}=vm.runInNewContext(script('cinema')+'\n;({reelPeel,reelFalls,reelWaves,reelAt})',{});
    const front=(pace,way=1)=>Array.from({length:12},(_,i)=>({x:3*i,time:100+(way>0 ? 3*i : 33-3*i)/pace,height:2}));
    assert.equal(reelPeel({wave:7,front:front(60)}),null,'a wall that closes out is no peel');
    for (const way of [1,-1]) {
      const peel=reelPeel({wave:7,front:front(9,way)});
      assert.ok(peel.way===way && Math.abs(peel.to-peel.from-33/9)<1e-6,`a peel to ${way}: ${JSON.stringify(peel)}`);
      for (let t=peel.from-1;t<peel.to+1;t+=.1) assert.ok(Math.abs((reelFalls(peel,t+.1)-reelFalls(peel,t))*way-.9)<.01,'the lip runs on evenly');
    }
    const rider=(wave,who)=>({...ride(8,'kick'),turn:{wave,x0:4,line:line(8)},who:{n:who},pops:100+40*(wave-7),score:15});
    const crest=(x,t,wave)=>({z:-20+6*(t-100),height:wave===8 && t>145 ? .5 : 2,white:0});
    const found=reelWaves({rides:()=>[{...rider(8,1),score:20},rider(7,2)],throwing:()=>[{wave:7,front:front(7)},{wave:9,front:front(8)},{wave:12,front:front(6,-1)}],crest});
    assert.ok(found.rides[0].turn.wave===7 && found.rides[0].lip[1]-found.rides[0].lip[0]>1.5 && !found.rides[1].lip,'the ride before a lip comes first');
    assert.deepStrictEqual([...found.barrels].map(b=>b.wave).sort(),[12,9],'the wave of a ride is no empty wave');
    assert.ok(found.rides[0].worth===8 && Math.abs(found.rides[1].worth-5)<.11,'a ride is over when its face has sunk to half');
    for (let turn=0;turn<40;turn++) for (const rides of [found.rides,[found.rides[1]],[]]) {
      // The surfer's face once in every film of a ride that lasts, while he stands, with another camera before it.
      const all=at({...set,...found,rides,crest},turn), faces=all.filter(s=>s.name==='nose');
      assert.ok(faces.length===(rides.length ? 1 : 0) && faces.every(s=>s.start>=1.3 && s.length<3.6 && all[all.indexOf(s)-1].ride===s.ride),`turn ${turn}: ${all.map(s=>s.name+' '+s.length.toFixed(1))}`);
      assert.ok(!rides.length || all.some(s=>s.name==='chase' || s.name==='lead'),`turn ${turn}: no chase and no lead`);
      const shots=at({...set,...found,rides,crest},turn), whole=shots.reduce((sum,s)=>sum+s.length,0), lips=shots.filter(s=>s.clock!=null);
      for (const s of shots) { const {length}=s; assert.ok(length>=1.5 && shots.filter(o=>o.name===s.name).reduce((sum,o)=>sum+o.length,0)<.4*whole+.01,`turn ${turn}: ${s.name} fills ${length.toFixed(1)} of ${whole.toFixed(1)} s`); }
      const first=shots.find(s=>s.ride);
      if (first?.ride.lip) assert.ok(['water','pass','lead'].includes(first.name) && !lips.length,`turn ${turn}: a ride with a lip starts with ${first.name}`);
      else assert.equal(lips.length,first ? 1 : 2,`turn ${turn}: empty waves`);
      for (const s of lips) for (const u of [0,.5,1]) { const v=s.at(u,s.clock+u*s.length); assert.ok([...v.eye,...v.look].every(Number.isFinite)); }
    }
  }
  // No low camera comes within 2.5 m of anybody in the water, except one on the board itself
  {
    const {direct}=vm.runInNewContext(script('cinema')+'\n;({direct})',{}), swimmers=t=>[[12,-20],[-9,-16+.5*(t%7)],[20,-9],null];
    let seen=0, near=99, at=0;
    const stage={uniforms:{clock:{value:0},omega:{value:.5}},go:id=>({...set,name:id,seats:[[4,-40],[6,-41]]}),rides:()=>[ride(4,'kick')],throwing:()=>[],crest:(x,t)=>({z:-30+5*(t-50),height:1.5,white:0}),people:swimmers,
      curtain(){},announce(){},hold(){},prepare(){},nextWave:()=>60,surfer:()=>surfer,water:()=>0,ground:()=>-5,settled:()=>true};
    const director=direct(stage);
    director.start('amado',false);
    for (let i=0;i<1500;i++) { const take=director.step(.05); stage.uniforms.clock.value+=.05; if (!take?.shot || take.close || take.eye[1]>4) continue; seen++; for (const p of swimmers(stage.uniforms.clock.value)) if (p) { const d=Math.hypot(p[0]-take.eye[0],p[1]-take.eye[2]); if (d<near) { near=d; at=i; } } }
    assert.ok(seen>100 && near>2.5,`a low camera ${near.toFixed(2)} m from a swimmer in picture ${at} of ${seen}`);
  }
  // A round without a single shot
  {
    const film=vm.runInNewContext(script('cinema')+'\n;({direct,reelViews})',{});
    for (const name of Object.keys(film.reelViews)) film.reelViews[name]=()=>null;
    for (const [waves,seen] of [[id=>id==='tonel','tonel'],[()=>false,null]]) {
      let at=null, gone=0, takes=0;
      const stage={uniforms:{clock:{value:0},omega:{value:.5}},throwing:()=>[],crest:()=>({z:0,height:1,white:0}),people:()=>[[3,-20],[30,0],null],go:id=>{ at=id; gone++; return {...set,name:id,rides:[]}; },rides:()=>waves(at) ? [ride(9,'kick')] : [],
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
// The crests over the coast map (web/swell.js) stand across the swell at the points the forecast has at sea, in every direction it can
// come from
{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const D={base:{land:JSON.parse(read('data/geo/basemap.json')).land},cells:[['W1',37.333,-9],['W2',37.25,-9],['W3',37.167,-9.083],['W4',37.083,-9.083],['SW',36.917,-9.083]],
    spots:[{x:380,y:110,facing:252},{x:240,y:600,facing:200}]};
  const {build,grid}=vm.runInNewContext(read('web/swell.js').replace(/return \{\s+(?:\/\/[^\n]*\s+)*show\(/,'return {build,grid:{X0,Z0,CELL,NX},show(')+'\n;swellMap',{D});
  for (const from of [225,270,320,350]) {
    const {data}=build([[2,13,from],D.cells.map(()=>[20,from]),[[15,(from+252)/2],[5,200]]],true), {X0,Z0,CELL,NX}=grid;
    assert.ok(data.every(Number.isFinite));
    for (const [name,lat,lon] of D.cells) {
      const n=Math.floor((111.32*Math.cos(37.1*Math.PI/180)*(lon+8.76)-X0)/CELL)+NX*Math.floor((110.96*(37.15-lat)-Z0)/CELL), f=i=>data[4*i];
      const drawn=Math.atan2(f(n)-f(n+1),f(n+NX)-f(n))*180/Math.PI, off=Math.abs((drawn-from+900)%360-180);
      // One surface follows all points at once
      assert.ok(off<15,`${name}: a swell from ${from} is drawn ${off.toFixed(0)} degrees off`);
    }
  }
}

// Whether the wave of this moment is the first of a set
const opens=(clock,period,interval,plan)=>{ const wave=Math.floor(clock/period); return setWindow(wave,interval/period,plan)[0]===wave; };
// Repeated seeks include the approach and advance by a whole set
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

// A still view opens as the first crest of a main set passes the centre
for (const period of [6.1,12,15.7]) for (const interval of [97,468]) {
  const crest=nextSetTime(0,period,interval)+setApproach+2;
  near(Math.round((crest-2)/period)*period+2,crest,1e-5);
  assert.equal(opens(crest-2,period,interval),true);
}
// Every movement starts and ends at rest, also in its acceleration, and never turns back
near(cruise(0),0,1e-12);
near(cruise(1),1,1e-12);
for (const u of [0,1]) {
  const s=u ? -1 : 1, d=1e-4;
  assert.ok(Math.abs(cruise(u+s*d)-cruise(u))/d<1e-4);
  assert.ok(Math.abs(cruise(u+2*s*d)-2*cruise(u+s*d)+cruise(u))/d/d<.05);
}
for (let u=.005;u<=1;u+=.005) assert.ok(cruise(u)>=cruise(u-.005));

// A flight over the map is one movement
for (const [distance,top] of [[1400,14000],[8000,16000],[19500,39000],[34000,60000]]) for (const turn of [-2.9,.1,1.7]) {
  const from={r:18,x:0,z:0,yaw:.4,pitch:.13}, to={r:17,x:distance*.6,z:distance*.8,yaw:.4+turn,pitch:.135};
  const path=flightPath(from,to,top,1.25,turn), length=380*path.work, frames=Math.round(length/16.7);
  assert.ok(length>2000 && length<4200,`${length} ms for ${distance} m`);
  for (const [u,end] of [[0,from],[1,to]]) for (const k of Object.keys(end)) near(path.at(u)[k],end[k],1e-6*Math.max(1,Math.abs(end[k])));
  const views=Array.from({length:frames+1},(_,i)=>path.at(i/frames));
  const highest=views.reduce((best,v,i)=>v.r>views[best].r ? i : best,0);
  near(views[highest].r/top,1,.01);
  views.forEach((v,i)=>{ if (i) assert.ok(i<=highest ? v.r>=views[i-1].r : v.r<=views[i-1].r); });
  // Movement of the picture between two frames, in picture heights
  const moves=views.slice(1).map((v,i)=>{
    const o=views[i];
    return [.45*Math.log(v.r/o.r),(v.pitch-o.pitch)/.7,(v.yaw-o.yaw)/.7,(v.x-o.x)/(.73*v.r),(v.z-o.z)/(.73*v.r)];
  });
  assert.ok(Math.max(...moves.map(m=>Math.hypot(...m)))<.13);
  moves.forEach((m,i)=>{ if (i) assert.ok(Math.hypot(...m.map((x,j)=>x-moves[i-1][j]))<.02,`jolt at frame ${i} of ${frames}`); });
  assert.ok(Math.hypot(...moves[0])<1e-3 && Math.hypot(...moves.at(-1))<1e-3);
}

// Work in slices gives the same result as work at once
assert.equal(complete((function*(){ let n=0; for (let i=0;i<5;i++) { yield; n+=i; } return n; })()),10);

// Light of any shape glides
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

// Another hour keeps the wave
for (const [p,q] of [[13,13],[12.6,13.3],[9,12.2]]) for (const interval of [97,468]) {
  const before={period:p,interval}, after={period:q,interval};
  for (let clock=20;clock<3*interval;clock+=7.3) {
    const next=sameWave(clock,before,after);
    near((next/q)%1,(clock/p)%1,1e-6);
    if (p===q) near(next,clock,1e-6);
  }
  assert.equal(opens(sameWave(nextSetTime(0,p,interval)+setApproach,before,after),q,interval),true);
}

// Surfers: who they are, where they ride and how they move
{
  const crowd=face=>Array.from({length:400},(_,n)=>surferOf(n,face)), share=(list,f)=>list.filter(f).length/list.length;
  near(share(crowd(1),w=>w.female),.42,.06);
  assert.ok(share(crowd(.6),w=>w.kind==='soft')>.05 && share(crowd(2.5),w=>w.kind==='soft')===0);
  assert.ok(crowd(1).every(w=>w.skill>=0 && w.skill<=1 && boardKinds[w.kind]));
  // Four in ten lie on a bodyboard, spread evenly, men and women, in all colours, but nobody who learns
  const flat=w=>w.kind==='body';
  for (let n=0;n<400;n+=50) {
    const lying=Array.from({length:50},(_,i)=>surferOf(n+i,1.2)).filter(flat);
    near(lying.length,20,1.01);
    near(share(lying,w=>w.female),.42,.17);
    assert.equal(new Set(lying.map(w=>w.paint)).size,8);
  }
  assert.ok(crowd(1).filter(flat).every(w=>!w.goofy) && !Array.from({length:400},(_,n)=>surferOf(n,1,true)).some(flat));
  // The wave breaks first at 0 and peels to both sides, to the left three times as fast
  const front=foamFront((x,t)=>t>=(x>0 ? x/4 : -x/12) ? 1 : 0), spots=takeoffs(front,{reach:45,ways:[1,-1],fast:6});
  assert.ok(spots[0].way===1 && spots[0].x>0 && spots[0].open>5);
  // A small day can still send a tall set or a steep peak through the lineup.
  {
    const rider=crowd(1).find(w=>w.kind==='long');
    assert.ok(rider && !crowd(2.5).some(w=>w.kind==='long'));
    const ride=(height,steep,kind='long')=>rideLine(front,(x,t)=>({d:29-5*t,height}),spots[0],{...rider,kind},{speed:5,steep});
    assert.ok(ride(1.4,.85));
    for (const [height,steep] of [[1.8,1],[1.4,.5]]) {
      assert.equal(ride(height,steep),null);
      assert.ok(ride(height,steep,'short'));
    }
    assert.equal(page.longboardWave(1.2,1,true),false);
  }
  // Where the foam runs faster than anybody can ride, it is over at once
  assert.ok(takeoffs(front,{reach:45,ways:[-1],fast:6}).every(s=>s.open<1.5));
  // A wave that shuts down at 16 m/s offers no shoulder, only a drop near the usual place, away from the foam
  const shuts=foamFront((x,t)=>t>=3-x/16 ? 1 : 0), drop=closeout(shuts,{});
  assert.equal(takeoffs(shuts,{ways:[1,-1],fast:6}).length,0);
  assert.ok(drop.way===-1 && Math.abs(drop.x)<=17 && drop.shut && closeout(foamFront(()=>0),{})===null);
  let long=0;
  for (const who of crowd(1.4).slice(0,60)) {
    const line=rideLine(front,(x,t)=>({d:29-5*t,height:1.4}),spots[0],who,{speed:5}), xs=line.points.map(p=>p.x);
    if (line.end!=='fall') long=Math.max(long,line.time);
    assert.ok(xs.every((x,i)=>!i || Math.abs(x-xs[i-1])<.5));
    assert.ok(line.points.every(p=>p.lift>-.1 && p.lift<=1 && p.lead>0));
    for (let t=line.pop+1;t<line.time-1;t+=.5) assert.ok(front.time(lineAt(line,t).x)>line.start+t-1.2,'behind the foam');
  }
  assert.ok(long>6);
  // One in five of the good ones falls without meaning to, and about half of those who still learn
  const slips=(from,to)=>{ const all=Array.from({length:600},(_,n)=>surferOf(n,1.2)).filter(w=>w.skill>=from && w.skill<to && w.kind!=='body'); return all.filter(who=>{ const l=rideLine(front,(x,t)=>({d:29-5*t,height:1.4}),spots[0],who,{speed:5}); return l.end==='fall'; }).length/all.length; };
  const good=slips(.85,1), learner=slips(0,.5);
  assert.ok(good>.06 && good<.25 && learner>.25 && learner<.65,`${good} ${learner}`);
  assert.ok(leastWave({kind:'long'},1)<leastWave({kind:'short'},1) && leastWave({kind:'long'},2)===1.3 && leastWave({kind:'short'},1)>1);
  // Nearly every ride ends in the water, most of them on purpose, and hardly anybody turns out on his feet
  {
    const ends={}, tops=[0,0,0], count=[0,0,0];
    for (let n=0;n<3000;n++) {
      const who=surferOf(n,1.5), line=rideLine(front,(x,t)=>({d:29-5*t,height:1.5}),spots[0],who,{speed:5}), level=who.skill<.4 ? 0 : who.skill<.7 ? 1 : 2;
      if (who.kind==='body') { assert.ok(!line.exit); continue; }
      assert.equal(line.end==='off',!!line.exit);
      ends[line.exit ?? line.end]=(ends[line.exit ?? line.end] ?? 0)+1;
      count[level]++; tops[level]+=line.moves.filter(m=>m.kind==='top' && m.swing<-.4).length/Math.max(1,line.time/10);
    }
    const all=count[0]+count[1]+count[2], own=(ends.sit ?? 0)+(ends.hop ?? 0)+(ends.dive ?? 0), each=tops.map((v,i)=>v/count[i]);
    assert.ok(own/all>.45 && ends.fall/all>.15 && ends.fall<own && ends.kick>0 && ends.kick/all<.05 && ends.sit && ends.hop && ends.dive,JSON.stringify(ends));
    assert.ok(each[0]<.05 && each[1]<each[2] && each[2]>.5 && each[2]<2.5,`turns at the lip in ten seconds ${each}`);
    assert.ok(turnSpeed(2,1)>turnSpeed(1,1) && turnSpeed(1.5,1)>turnSpeed(1.5,0));
  }

  // The better somebody surfs, the further the board comes round at the lip
  {
    const who=crowd(1.4).find(w=>w.kind==='short'), turning=[.2,.55,.9].map(skill=>{
      let widest=0;
      for (let n=0;n<40;n++) {
        const line=rideLine(front,(x,t)=>({d:29-5*t,height:1.4}),spots[0],{...who,skill,n},{speed:5}), {moves}=line, tops=moves.filter(m=>m.kind==='top' && m.to<line.time);
        assert.ok(moves.every((m,i)=>m.from<m.peak && m.peak<m.to && m.power>=0 && m.power<=1 && (!i || m.from>=moves[i-1].to-1e-6)),'moves out of order');
        assert.ok(line.points.every((q,i)=>Number.isFinite(q.yaw) && q.pace>0 && (!i || Math.abs(q.yaw-line.points[i-1].yaw)<.4)),'heading jumps');
        for (const m of tops) widest=Math.max(widest,-m.swing);
        let last=null, [fore,aft]=[-1,1], yaw=lineAt(line,line.pop).yaw, rate=0;
        for (let t=line.pop;t<line.time;t+=1/60) {
          const w=weightAt(line,t,{skill}), next=lineAt(line,t).yaw, speed=60*(next-yaw);
          assert.ok(Math.abs(speed)<3.2 && Math.abs(speed-rate)<.6,'abrupt change of direction');
          yaw=next; rate=speed;
          if (last) for (const k in w) assert.ok(Math.abs(w[k]-last[k])<.25,`${k} jumps at ${t} of ${skill} ${n}: ${JSON.stringify(moves.filter(m=>m.to>t-1 && m.from<t+1))}`);
          last=w; fore=Math.max(fore,w.fore); aft=Math.min(aft,w.fore);
        }
        if (skill>.8 && tops.some(m=>m.power>.5)) assert.ok(fore>.25 && aft<-.45,`weight ${aft} to ${fore}`);
      }
      return widest;
    });
    assert.ok(turning[0]<.7 && turning[0]<turning[1] && turning[1]<turning[2] && turning[2]>.9,`turns at the lip ${turning}`);
  }
  // On a bodyboard the same surfer goes later, from higher up, and is soon in place
  {
    const who={...crowd(1.4).find(w=>w.skill>.8),n:3}, [up,lying]=['short','body'].map(kind=>rideLine(front,(x,t)=>({d:29-5*t,height:1.4}),spots[0],{...who,kind},{speed:5}));
    const pace=line=>Math.max(...line.points.map((p,i)=>i ? Math.abs(p.x-line.points[i-1].x) : 0));
    assert.ok(lying.start>up.start+.1 && lying.points[0].lift>up.points[0].lift && lying.pop===slideTime);
    assert.ok(pace(lying)<pace(up) && pace(lying)>.8*pace(up));
  }
  // Bones keep their length, hands and feet reach what they are meant to, and nobody jumps from one moment to the next
  const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const check=(name,poseAt,to,{loose=.03,step=.02,fast=9,deck}={})=>{
    let last=null;
    for (let t=0;t<=to;t+=step) {
      const p=poseAt(t), joints=bodyOf(p);
      for (const i of [0,1]) {
        near(span(joints.sockets[i],joints.knees[i]),body.thigh,1e-6);
        near(span(joints.knees[i],joints.feet[i]),body.shin,1e-6);
        near(span(joints.shoulders[i],joints.elbows[i]),body.upper,1e-6);
        near(span(joints.elbows[i],joints.hands[i]),body.fore,1e-6);
        assert.ok(span(joints.feet[i],p.feet[i])<loose,`${name}: foot out of reach at ${t}`);
        if (deck!==undefined) {
          assert.ok(joints.knees[i].y>deck,`${name}: knee through the deck at ${t}`);
          assert.ok(span(joints.hands[i],p.hands[i])<loose,`${name}: hand out of reach at ${t}`);
        }
        if (last) for (const k of ['hands','feet','knees','elbows']) assert.ok(span(joints[k][i],last[k][i])<fast*step+.02,`${name}: ${k} jump at ${t}`);
      }
      last=joints;
    }
  };
  // The shoulders follow the next section while the feet stay planted.
  {
    const reach=t=>ridePose({aim:-.8*Math.cos(Math.PI*t),dip:0}), [a,b]=[0,1].map(t=>bodyOf(reach(t)));
    assert.ok(b.twist-a.twist>.2 && span(a.hands[1],b.hands[1])>.25);
    for (const i of [0,1]) near(span(a.feet[i],b.feet[i]),0,1e-6);
    check('reach',reach,1,{fast:3});
    // In trim the back hand trails below the leading hand. Loading the tail
    // still leaves room for the front knee to absorb the next turn.
    const trim=bodyOf(ridePose({})), tail=bodyOf(ridePose({fore:-1,crouch:.1}));
    assert.ok(trim.hands[0].y<trim.hands[1].y-.06 && trim.hands[0].z<trim.shoulders[0].z-.15);
    assert.ok(span(tail.sockets[1],tail.feet[1])<.95*(body.thigh+body.shin));
    // Leaning over either rail drops the inside hand and lifts the other for balance.
    for (const toe of [-.8,.8]) {
      const {hands,shoulders}=bodyOf(ridePose({toe})), inner=toe>0 ? 0 : 1, outer=1-inner;
      assert.ok(hands[inner].y<shoulders[inner].y-.3 && hands[outer].y>shoulders[outer].y-.14);
    }
  }
  for (const skill of [.1,.5,1]) {
    check('paddle',t=>paddlePose({phase:.65*t,skill}),6,{loose:.12});
    check('sit',t=>sitPose({clock:t,seed:1,skill}),20);
    for (const kind of Object.values(boardKinds).filter(k=>k.hull!=='body')) {
      check('ride',t=>ridePose({...kind,crouch:.5+.4*Math.sin(t),toe:Math.sin(.7*t),coil:.6*Math.sin(t+1),skill,clock:t}),8);
      // Sample the whole pop-up at playback speed, including the rise after the feet land.
      const pop=popTime(skill), prone=paddlePose({effort:0,skill}), standing=ridePose({...kind,skill});
      check('pop-up',t=>popUp(prone,standing,-.3+1.35*t/pop,{skill,...kind}),1.3*pop,{deck:kind.deck,loose:.01,step:1/60,fast:10});
    }
  }
  // Beginners in the white water
  const lessons=Array.from({length:300},(_,n)=>lessonOf(n%7,n,{run:20,pace:4,skill:.1}));
  for (const end of ['prone','fall','step']) assert.ok(lessons.some(l=>l.end===end),end);
  assert.ok(lessons.every(l=>l.time>1 && l.time<=5 && l.pop>1.5));
  check('wade',t=>wadePose({depth:.8,side:1,step:.8*t,stride:1,turned:Math.sin(t),clock:t}),8);
  check('seat',t=>seatPose(t,1),3);
  // On a bodyboard: every phase alone, and the ways from one to the next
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
      // The left hand holds the nose on a left, the right one the rail
      assert.ok(wave.hands[1].z>.40 && wave.hands[1].x>0 && wave.hands[0].x<-.27 && Math.abs(wave.hands[0].z)<.3);
      assert.ok(wave.hip.z>-.5 && wave.hip.z<-.25 && wave.hip.y<.2 && wave.head.y>.38);
      // No elbow goes through the deck, and waiting both rest on it
      for (const {elbows} of [wave,wait]) assert.ok(elbows.every(q=>q.y>boardKinds.body.deck+.02));
      assert.ok(wait.elbows.every(q=>q.y<.14) && wait.feet.every(q=>q.y<-.7) && wait.head.y>.35);
      assert.ok(way.hip.z<-.54 && way.feet.every(q=>q.z<-1.3 && Math.abs(q.y)<.3));
    }
  }
  // The hands work beside the board
  for (let phase=0;phase<1;phase+=.02) {
    const [hand]=bodyOf(paddlePose({phase})).hands;
    assert.ok(hand.x<-.2 && hand.x>-.5,`hand at ${hand.x}`);
    if (phase>.1 && phase<.45) assert.ok(hand.x<-.24 && hand.y<0);
  }
  // Who learns loses the board often, more so in a big wave and on a round board
  assert.ok(losesBoard({skill:.3,kind:'soft'},2)>.5 && losesBoard({skill:.95,kind:'short'},2.5)<.03);
  assert.ok(losesBoard({skill:.3,kind:'mid'},.8)<.6*losesBoard({skill:.3,kind:'mid'},2) && losesBoard({skill:.5,kind:'short'},1.5)<losesBoard({skill:.5,kind:'long'},1.5));
  // The leash is as long as it is, tight or loose, and the board never gets further away than that
  for (const far of [0,.4,1,1.7,2.4]) {
    const from=vec(.1,-1,0), to=vec(.1,-1,far), cord=cordOf(from,to,2.4,40,vec(.3,-1,-.2));
    near(span(cord[0],from)+span(cord.at(-1),to),0,1e-9);
    near(cord.reduce((sum,p,i)=>i ? sum+span(p,cord[i-1]) : 0,0),2.4,.1);
  }
  near(span(tethered(vec(0,-1,0),vec(3,0,1),1.8),vec(0,-1,0)),1.8,1e-9);
  // Off the board and on again
  const falls=crowd(1).slice(0,40).map((who,wave)=>spillOf(who,{wave,way:wave%2 ? 1 : -1,early:wave%3===0,height:1.6,room:13.6}));
  assert.equal(new Set(falls.map(f=>f.cause)).size,3);
  const own=['sit','hop','dive'].flatMap(exit=>crowd(1).slice(0,24).map((who,wave)=>spillOf(who,{wave,way:wave%2 ? 1 : -1,exit,height:1.6,room:13.6})));
  for (const exit of ['sit','hop','dive']) check(exit,t=>leapPose(exit,t,1),1.5,{loose:.06});
  // A rider still on the board can keep planing and turning after leaving the face.
  const riding=rideBalance(.45,.24,.09,1,null,.055);
  near(riding.roll,.45); near(riding.lean,.45); near(riding.high,.09);
  // On leaving a banked board, the first frame off it still has the same height and tilt.
  for (const plan of [...falls,...own]) {
    const draught=.055, high=plan.cause==='sit' ? -draught : .09;
    const at=e=>rideBalance(.45,.24,high,e,plan,draught), last=at(0), first=at(1/60);
    near(last.roll,.69); near(last.lean,.51); near(last.high,high);
    for (const k of ['roll','lean','high']) near(first[k],last[k]);
    const loose=at(1.2);
    near(loose.roll,0); near(loose.lean,0); near(loose.high,0);
    near(at(plan.end).high,-draught);
  }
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
  // In a hurry it goes quicker
  assert.ok(apartOf({kind:'soft'},{cause:'bail',side:1,flips:true,up:1.5,room:7}).end<=7.001);
  // The foot of the neck, .122 m below and .050 m behind the middle of the head, never leaves the collar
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
// The analytical constant-depth solution, rounded to the nearest texture unit
for (const depth of [.65,1,3]) {
  const incident=.78*depth;
  const {height,rollers}=shelf(Array(61).fill(depth),incident);
  assert.equal(rollers[0],255);
  for(let i=0;i<=60;i++){
    const stable=(.4*depth)**2;
    near(height(i),Math.sqrt(stable+(incident**2-stable)*Math.exp(-.08*2*i/depth)),incident/339);
  }
}
// Interpolate where the breaking threshold is crossed within the first 2 m
const start=shelf([2.04,1.95,1.9],1.56);
const atNext=1.56*(2.04/1.95)**.25;
const excess=atNext-.78*(1.95-.01);
near(start.rollers[0]/255,.5-(.78*(2.04-.01)-1.56)/(excess+.78*(2.04-.01)-1.56));
near(start.height(1),atNext,1.56/339);
assert.equal(start.rollers[1],255);
assert.equal(shelf([2.12,2.10,1.90],1.56).rollers[0],0);
// A broken wave stands no taller than .78 of the depth, on a steep bed too (1:15 to 1:50), and the gentle bed still keeps its long bore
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
// Bilinear sampling across transects and linear interpolation across set sizes
const tex=new Uint8Array(4*profileSize*profileRows);
for(let j=0;j<profileSize;j++) for(let i=0;i<profileSize;i++)
  for(let b=0;b<4;b++) tex[4*(j*profileSize+i)+b]=i+Math.min(80,j)+5*b;
near(profileAt(tex,2.5,1,.625)*255,88.5);
near(profileAt(tex,-500,-10,0),0);
near(profileAt(tex,500,400,1),1);
// A marker can sit on either side of the breaking depth
survey.n=81;
survey.cell_m=20;
survey.beaches={test:Array.from({length:81*81},(_,i)=>-20*(Math.floor(i/81)-39))};
// A low beach ends at a 30 m rise between 20 and 40 m north.
// Looking east, the reservation at z < -29 excludes the eastern half.
{
  survey.beaches.arrifana=Array.from({length:81*81},(_,i)=>Math.floor(i/81)>=42 ? 330 : 30);
  const data=new Uint8Array(320*320*2);
  for(let i=0;i<data.length;i+=2) data[i]=i%256;
  page.shingleMap({id:'arrifana',facing:90},(x,z)=>z< -29,data);
  const shingle=(u,v)=>data[2*(v*320+u)+1];
  assert.ok(shingle(155,156)>shingle(155,157) && shingle(155,157)>0);
  assert.ok(shingle(63,156)>0); // 482.5 m west, beyond the individual stones
  assert.equal(shingle(164,156),0); // reserved
  assert.equal(shingle(155,160),0); // open sand
  assert.equal(shingle(155,150),0); // cliff top
  for(let i=0;i<data.length;i+=2) assert.equal(data[i],i%256);
  delete survey.beaches.arrifana;
}
// Recentring the riding section preserves the regional marker
const pin={id:'beliche',facing:210};
survey.lineups={beliche:{home:-120}};
const mainBay=breakFrame(pin);
near(mainBay.shiftE,60*Math.sqrt(3));
near(mainBay.shiftN,-60);
assert.equal(pin.lateral,undefined);
const spot={id:'test',facing:0}, fillProfiles=(...sea)=>complete(traceProfiles(...sea));
for (const tide of [-1.5,0,.5]) {
  const bank=offshoreDistance(spot,tide,.78);
  near(bank,-10*(1+tide));
  const active=tex.slice();
  const edge=new Uint8Array(profileSize*4);
  fillProfiles(spot,bank,0,[],tide,.78,1,tex,active,edge);
  const middle=4*((profileSize-1)/2);
  assert.ok(edge[middle+2]>0);
  near((256*edge[middle]+edge[middle+1])/32-800,-19,.032);
  // On a fallback bank the sine moves the break, not the shoreline
  fillProfiles(spot,bank,0,[],tide,.78,0,tex,active,edge);
  near((256*edge[middle+4]+edge[middle+5])/32-800,-19,.032);
  fillProfiles(spot,bank,0,[],tide,.78,1,tex,active,edge);
  // The full set first breaks just offshore of the marker
  const fraction=.5+.0078/(.78*((1/.8)**.25-1+.2));
  near(profileAt(active,0,0,1),fraction);
  near(profileAt(active,0,2,1),1);
  near(profileAt(active,0,0,.5),0);
  near(profileAt(tex,0,12,1),0);
  // On this 1:10 slope an extra .195 m of face breaks 2.5 m farther out
  near(offshoreShift(active,0,.9),0);
  near(offshoreShift(active,0,1),0);
  near(offshoreShift(active,0,1.03125),.3125,.02);
  near(offshoreShift(active,0,1.25),2.5,.04);
  assert.ok(waveProfile(active,0,2,1.25)>.95);
  near(waveProfile(tex,0,14,1.25),0);
}
// A wave between two sizes breaks once, between their break lines, and is read at its own size where it is one of them
{
  const sea=Object.fromEntries(['profileHeight','profileRoller'].map(k=>[k,{value:{image:{data:new Uint8Array(4*profileSize*profileRows)}}}])), edge=new Uint8Array(profileSize*4);
  const [heights,rollers]=[sea.profileHeight,sea.profileRoller].map(u=>u.value.image.data), spot={id:'test',facing:0}, half=g=>{ for (let d=0;d<300;d+=.1) if (rollerAt(sea,0,d,g)>=.5) return d; };
  fillProfiles(spot,offshoreDistance(spot,0,1.56),0,[],0,1.56,1,heights,rollers,edge);
  const at=[.25,.5,.75,1].map(half);
  for (const g of [.25,.5,.75,1,1.1]) for (let d=0;d<40;d+=1.7) near(rollerAt(sea,0,d,g),waveProfile(rollers,0,d,g),1e-9);
  for (let n=0;n<3;n++) for (const f of [.25,.5,.75]) {
    const g=.25*(n+1+f);
    near(half(g),at[n]+(at[n+1]-at[n])*f,1.2);
    let risen=0, last=0;
    for (let d=0;d<at[n]+4;d+=.25) { const v=rollerAt(sea,0,d,g); if (v>last+.02) assert.ok(risen===0 || d-risen<6,`breaks again at ${d} m`); if (v>last+.02) risen=d; last=v; }
  }
}
// A gentler 1:40 bed can move the breaking lip beyond the inside takeoff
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
// A narrow strip of water leaves room to wait, but not to run down the face
survey.rocks={test:[]};
const lineup=offset=>placeLineup(spot,offset,0,[],0,.78,10,null,.2,1);
assert.equal(lineup(-10).limit,0);
assert.equal(lineup(-10).bases.length,1);
assert.ok(lineup(2).limit>1.7);
// Extending a ride needs clearance for the whole board and displacement
const ridePath=lineup(2);
assert.ok(ridePath.clear(0,29));
assert.equal(ridePath.clear(0,13),false); // centre afloat, shoreward edge too shallow
survey.rocks.test=[{xy:[6,2],outline:[[7,2]]}];
assert.equal(lineup(2).clear(0,29),false);
survey.rocks.test=[];
// People wait at every peak of the map, in the shares written there, and ride the way it breaks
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
// This bed falls by a tenth, so a face of 1 m breaks 7.2 m inside the marker, wherever the fitted line lies
const outside=b=>10-29-b.z-10*(1/.78-2);
for (const p of day.others) assert.ok(p.bases.every(b=>Math.abs(b.x-p.centre)<60 && outside(b)>2.5 && outside(b)<34));
// The estimate counts the people in the water
assert.equal(crew.length,16);
assert.equal(day.bases.length,wanted+crew.length/2);
assert.ok(crew.every(b=>!b.attempt && !b.follow));
assert.ok(day.bases.every((b,i)=>day.bases.every((o,j)=>i===j || Math.hypot(b.x-o.x,b.z-o.z)>=3.8)));
// As many as estimated, whoever rides included, and always one for scale
const inWater=(crowd,dark)=>{ const l=placeLineup(spot,2,0,[],0,face,10,crowd,.2,1,dark); return l.bases.filter(b=>!b.extra).length; };
for (const n of [1,2,3,8,20]) assert.equal(inWater([n,0,40]),n);
for (const none of [null,[0,0,0]]) { assert.equal(inWater(none),1); assert.equal(inWater(none,true),1); }
// Without an estimate there is one figure for scale, and nobody drives to the beach
assert.equal(lineup(2).bases.some(b=>b.visitor),false);
assert.equal(lineup(2).lanes.length,0);
// Learners stand where the map lets them, waist deep, and are part of the estimate
{
  // On this steep bed the white water has no way to carry them
  assert.ok(placeLineup(spot,10,0,[],0,face,10,full,.2,1,false,60).bases.every(b=>!b.pupil));
  const steep=survey.beaches.test;
  survey.beaches.test=steep.map(h=>h/3);
  const school=placeLineup(spot,10,0,[],0,face,10,full,.2,1,false,60), pupils=school.bases.filter(b=>b.pupil);
  assert.ok(pupils.length>0 && pupils.length<=4 && pupils.every(b=>Math.abs(b.x-60)<30 && b.run>=9 && b.who.skill<.25));
  survey.beaches.test=steep;
  assert.ok(day.bases.every(b=>!b.pupil));
}
// The ways in and out cross the waterline beside the peaks, wade no deeper than the hips, and stay free
assert.equal(day.lanes.length,2);
for (const {x,distance,landing,levels} of day.lanes) {
  assert.ok(levels[distance]<=-.62 && levels[landing]>=.3 && landing>distance && levels.length===landing+1);
  assert.equal(day.clear(x,29),false);
  assert.ok(day.bases.every(b=>Math.abs(b.x-x)>=4.5));
}
survey.rocks.test=[{xy:[day.lanes[0].x,0],outline:[[day.lanes[0].x+2,0]]}];
assert.ok(busy().lanes.every(l=>Math.abs(l.x-day.lanes[0].x)>4));
survey.rocks.test=[];
// From the car into the water and back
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
    // Nobody starts a dive of his own while he mounts the board or slides into his seat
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
  // Waves are only for those who are out there from the first stroke to the way back
  const sit=trip.starts.sit-trip.lead;
  assert.equal(stays(base,sit+10,sit+40),true);
  assert.equal(stays(base,sit-30,sit+10),false);
  assert.equal(stays(base,sit+trip.spans.sit-10,sit+trip.spans.sit+10),false);
}
// No two cars are ever in the same place, moving or parked
for (let t=0;t<cycle;t+=.7) {
  const cars=day.crew.filter(b=>!b.trip.mate).map(b=>{ const {car}=tripAt(b.trip,t); return car && {...car,kind:ownKind(b.trip.n)}; });
  cars.forEach((a,i)=>cars.slice(0,i).forEach(b=>assert.ok(!a || !b || !boxesTouch(a,b,0),`cars meet at ${t}`)));
}
assert.equal(boxesTouch({x:0,z:0,yaw:0,kind:0},{x:1.9,z:0,yaw:0,kind:0},0),false);
assert.equal(boxesTouch({x:0,z:0,yaw:0,kind:0},{x:1.9,z:0,yaw:.6,kind:0},0),true);
// Broken beds must leave the measured surface, the waterline and road cuttings alone.
{
  const road={roads:[{half:3,rows:[{ok:true,x:0,z:0,edge:1}]}]};
  function face(fine,streets=null,y=18,slope=2) {
    const posts=[-12,y-6*slope,6,12,y-6*slope,6,0,y+12*slope,-12];
    const xyz=posts.slice(), tri=[0,1,2];
    complete(page.fracturedRock(xyz,tri,streets,fine,1,false,0,1));
    assert.deepEqual(xyz.slice(0,9),posts);
    for(let k=0;k<3;k++) assert.ok(tri.includes(k));
    for(let i=0;i<tri.length;i+=3) {
      const [a,b,c]=tri.slice(i,i+3).map(k=>3*k);
      const u=xyz[b]-xyz[a], v=xyz[b+1]-xyz[a+1], w=xyz[b+2]-xyz[a+2];
      const x=xyz[c]-xyz[a], y=xyz[c+1]-xyz[a+1], z=xyz[c+2]-xyz[a+2];
      assert.ok(Math.hypot(v*z-w*y,w*x-u*z,u*y-v*x)>1e-6);
    }
    return xyz.slice(9);
  }
  for(const fine of [false,true]) {
    const beds=face(fine);
    assert.ok(beds.length>0 && beds.every(Number.isFinite));
    assert.deepEqual(beds,face(fine));
    assert.equal(face(fine,road).length,0);
    assert.equal(face(fine,null,1).length,0);
    assert.equal(face(fine,null,18,0).length,0);
  }
}
// A flat ledge and a wall share a seam, including after the fine second pass.
for(const fine of [false,true]) {
  const xyz=[-6,10,0, 6,10,0, 0,22,-4, 0,10,6], tri=[0,1,2,1,0,3];
  complete(page.fracturedRock(xyz,tri,null,fine,0,false,0,1));
  const edges=new Map();
  for(let i=0;i<tri.length;i+=3) for(let j=0;j<3;j++) {
    const a=tri[i+j],b=tri[i+(j+1)%3],k=Math.min(a,b)+','+Math.max(a,b);
    const direction=a<b ? 1 : -1;
    if(edges.has(k)) assert.equal(edges.get(k),-direction,'overlap '+k);
    edges.set(k,(edges.get(k)??0)+direction);
  }
  // The two triangles form one disk. Neither a boundary split nor a second
  // subdivision may introduce a hole or leave the middle edge unpaired.
  assert.ok(tri.length>6);
  assert.equal(xyz.length/3-edges.size+tri.length/3,1);
  const perimeter=new Set();
  for(const [key,balance] of edges) if(balance)
    for(const i of key.split(',').map(Number)) perimeter.add(i);
  const seam=Array.from({length:xyz.length/3-4},(_,i)=>i+4).filter(i=>xyz[3*i+1]===10 && Math.abs(xyz[3*i+2])<1.5);
  assert.ok(seam.length>0 && seam.every(i=>!perimeter.has(i)));
}
// Each cobble straddles the sloping surface with a closed, outward-wound shell.
{
  const xyz=[],tri=[],edges=new Set();
  page.roundedStone(xyz,tri,page.seeded(81),4,3,2,.6,.32,-.17);
  assert.equal(xyz.length,24);
  assert.equal(tri.length,36);
  for(let i=0;i<xyz.length;i+=3) {
    const h=xyz[i+1]-3-.32*(xyz[i]-4)+.17*(xyz[i+2]-2);
    assert.ok(i<15 ? h<0 : h>0);
  }
  for(let i=0;i<tri.length;i+=3) for(let j=0;j<3;j++) {
    const a=tri[i+j],b=tri[i+(j+1)%3];
    assert.ok(a!==b && a>=0 && a<xyz.length/3);
    if(!edges.delete(b+','+a)) edges.add(a+','+b);
  }
  assert.equal(edges.size,0);
}
// Talus is made of closed stones, never scattered onto a road or the wet shelf.
for(const fine of [false,true]) {
  const blocks=(floor,road)=>{
    const xyz=[-5,floor,4, 5,floor,4, 0,floor+8,-4], tri=[0,1,2];
    complete(page.scree(xyz,tri,fine,1,()=>road));
    const sides=new Set();
    for(let i=3;i<tri.length;i+=3) for(let j=0;j<3;j++) {
      const a=tri[i+j],b=tri[i+(j+1)%3];
      assert.ok(a>=3 && a<xyz.length/3 && a!==b);
      if(!sides.delete(b+','+a)) sides.add(a+','+b);
    }
    assert.equal(sides.size,0);
    return xyz.length-9;
  };
  assert.ok(blocks(4,false)>0);
  assert.equal(blocks(4,true),0);
  assert.equal(blocks(1,false),0);
  const toe=(cliff,road,y,x=0,shingle=false)=>{
    const xyz=[x,y,0, x,y,6, x+6,y,0], tri=[0,1,2];
    complete(page.scree(xyz,tri,fine,1,()=>road,()=>cliff,shingle));
    return (tri.length-3)/3;
  };
  // A broad, flat toe catches small stones beyond the single parent
  // boulder (32 faces) and its one or three 12-face companions.
  assert.ok(toe(1,false,2.5)>32+(fine ? 3 : 1)*12);
  assert.ok(toe(1,false,2.5)>toe(.2,false,2.5));
  assert.ok(!toe(0,false,2.5) && !toe(1,true,2.5) && !toe(1,false,1));

  // Only the extended cliff-foot strip gets distant meshes.
  assert.ok(toe(1,false,2.5,410,true)>0);
  assert.equal(toe(1,false,2.5,410),0);
  assert.equal(toe(0,false,2.5,410,true),0);
  assert.equal(toe(1,true,2.5,410,true),0);
  assert.equal(toe(1,false,2.5,650,true),0);

  // A measured reef may gain texture, never a new footprint or summit.
  const reef=(peak,y)=>{
    const xyz=[0,y,0, 0,y,6, 6,y,0], tri=[0,1,2];
    page.reefBlocks(xyz,tri,0,peak,1,fine,()=>.2);
    for(let i=9;i<xyz.length;i+=3) {
      const [x,h,z]=xyz.slice(i,i+3);
      assert.ok(x>=0 && z>=0 && x+z<=6 && h<=peak);
    }
    return tri.length>3;
  };
  assert.ok(reef(1,0));
  assert.ok(!reef(0,0) && !reef(4,3));
}
// Hillside properties still get wall fixtures, but a road rules out the terrace.
{
  function dress(road,house,entry=-1) {
    const prev={x:0,y:0,length:()=>0,lengthSq:()=>0,distanceTo:()=>8};
    const facade={prev,p:{x:8,y:0},last:6,roof:9,grade:0,span:2,side:1,house,entry};
    const streets={roads:road ? [{half:3,rows:[{ok:true,x:4,z:-3,edge:1}]}] : []};
    const xyz=[],tri=[];
    complete(page.courtyards([facade],streets,()=>6,xyz,tri,(_,x,y,z)=>xyz.push(x,y,z)/3-1));
    assert.ok(xyz.length && xyz.every(Number.isFinite));
    assert.ok(tri.every(i=>i>=0 && i<xyz.length/3));
    // No planted box across a ground-floor doorway.
    if(road && entry>=0) for(let i=0;i<xyz.length;i+=3)
      assert.ok(Math.abs(xyz[i]-(2+4*entry))>1);
    return Math.min(...xyz.filter((_,i)=>i%3===2));
  }
  for(const house of [.2,.7]) {
    assert.ok(dress(false,house)<-4);
    assert.ok(dress(true,house)>-.5);
    for(const entry of [0,1]) dress(true,house,entry);
  }
}
// A business gets a single nearby frontage. A second point cannot claim
// the same wall, and a freestanding bench needs clear, level ground.
{
  const wall={prev:{x:0,y:0,distanceTo:()=>8},p:{x:8,y:0},span:2,entry:0,house:.3,side:1,grade:0,roof:10};
  const places=page.matchFronts([['cafe',4,1],['restaurant',4,1],['bar',40,21],['bench',11,3]],[wall],()=>6);
  assert.equal(places.shops.length,1);
  assert.equal(places.shops[0].kind,'cafe');
  const draw=(items,ground,lamps=[])=>{
    const xyz=[],tri=[];
    const add=(_,x,y,z)=>xyz.push(x,y,z)/3-1;
    complete(page.courtyards([],null,ground,xyz,tri,add,{...items,pads:[],lamps}));
    assert.ok(xyz.every(Number.isFinite));
    assert.ok(tri.every(i=>i>=0 && i<xyz.length/3));
    return xyz;
  };
  const shop={shops:places.shops,furniture:[]};
  const reach=xyz=>Math.max(...xyz.filter((_,i)=>i%3===2).map(z=>-z));
  assert.ok(reach(draw(shop,()=>6))>3);
  assert.ok(reach(draw(shop,()=>6,[[4,-28]]))<1);
  const bench={shops:[],furniture:places.furniture};
  assert.ok(draw(bench,()=>6).length);
  assert.equal(draw(bench,x=>x).length,0);
  assert.equal(draw(bench,()=>6,[[11,-32]]).length,0);
}
// Every view uses the surveyed street generator. Local parking habits
// follow a shared road survey even when the beach markers face different ways.
{
  const read=file=>JSON.parse(fs.readFileSync(path.join(__dirname,'..',file),'utf8'));
  const villages=read('data/geo/coast-osm.json'), access=read('data/geo/access.json');
  const descent=[];
  for(const spot of read('engine/spots.json')) {
    const area=page.townRoads(spot,{villages,access});
    assert.ok(area?.ways.length,spot.id);
    if(area.parkOnDescent) descent.push(spot.id);
  }
  assert.deepEqual(descent.sort(),['arrifana','arrifana-point']);
}
// Parallel parking on the Arrifana descent leaves a passing lane and
// avoids junctions, switchbacks and gaps in the road mesh.
{
  const rows=Array.from({length:121},(_,i)=>({x:0,z:2.5*i,y:60-.4*i,c:1,t:0,yaw:i===90 ? 1 : 0,
    free:2.5*Math.abs(i-30),ok:i!==60}));
  const bays=page.descentParking([{half:2.25,rows}],.8);
  assert.ok(bays.length>15);
  for(const [x,q] of bays){
    const z=-29-q;
    assert.ok(2.25+x-.95>=2.8);
    for(const i of [30,60,90]) assert.ok(Math.abs(z-2.5*i)>5);
  }
  assert.equal(page.descentParking([{half:1.9,rows}],.8).length,0);
  // Rotating the descent must rotate its parked cars to the same shoulder.
  const angled=rows.map(r=>({...r,x:.6*r.z,z:.8*r.z,c:.8,t:.6,yaw:r.yaw+Math.atan2(.6,.8)}));
  const rotated=page.descentParking([{half:2.25,rows:angled}],.8);
  assert.equal(rotated.length,bays.length);
  for(const [x,q] of rotated) assert.ok(Math.abs(.8*x+.6*(q+29)-1.67)<1e-8);
}
// A road on a slope is cut in
{
  const xyz=[], tri=[], n=9, slope=.7;
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) { xyz.push(20*(i-4),60+slope*20*(i-4),-29+20*(j-4)); if (i<n-1 && j<n-1) { const k=j*n+i; tri.push(k,k+1,k+n,k+1,k+n+1,k+n); } }
  const drawn=()=>complete(indexHeights({attributes:{position:{array:xyz}},index:{array:tri}},20));
  const [road]=complete(roadRows([{points:[{x:3,z:-90},{x:3,z:30}],width:5.5}],drawn(),true)), area=()=>{ let sum=0; for (let i=0;i<tri.length;i+=3) { const [a,b,c]=[0,1,2].map(k=>3*tri[i+k]); sum+=(xyz[b]-xyz[a])*(xyz[c+2]-xyz[a+2])-(xyz[c]-xyz[a])*(xyz[b+2]-xyz[a+2]); } return sum; };
  // The lookup finds the highest of all triangles over a place, in every cell.
  const top=drawn();
  for (let n=0;n<400;n++) {
    const x=-20+40*((n*.618)%1), z=-80+90*((n*.387)%1);
    let y=-Infinity;
    for (let i=0;i<tri.length;i+=3) {
      const [a,b,c]=[0,1,2].map(k=>xyz.slice(3*tri[i+k],3*tri[i+k]+3)), d=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
      const B=((x-a[0])*(c[2]-a[2])-(z-a[2])*(c[0]-a[0]))/d, C=((z-a[2])*(b[0]-a[0])-(x-a[0])*(b[2]-a[2]))/d;
      if (B>=0 && C>=0 && B+C<=1) y=Math.max(y,a[1]+B*(b[1]-a[1])+C*(c[1]-a[1]));
    }
    near(top(x,z),y,1e-6);
  }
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
// A walk that ends at a cliff or behind the water is not walked at all
const cut=busy();
planTrips(cut,{access:parking,offset:10,lateral:0,level:(x,z)=>Math.abs(x)>65 ? -1 : level(x,z),bend:()=>0,laneDepth});
assert.equal(cut.crew.length,0);
assert.equal(cut.bases.length,wanted);
assert.ok(cut.bases.every((b,i)=>b.i===i && !b.extra));
// Rounded corners keep to the way, and the time over a distance is the one that was asked for
// Even a paddle straight offshore finishes without doubling back just before the sprint.
for (const side of [0,-3,3]) for (const end of [{x:0,z:-10},{x:2,z:0},{x:-4,z:9}]) {
  const path=page.paddleTrack({x:0,z:0},end,side);
  for (let s=0;s<=path.length;s+=.1) {
    const {yaw}=path.at(s);
    assert.ok(Math.sin(yaw)*end.x+Math.cos(yaw)*end.z>0);
  }
}
// A curving return path crosses the angle opposite the board during the turn.
{
  let last=0;
  for (let i=0;i<=120;i++) {
    const u=i/120, yaw=page.paddleHeading(0,Math.PI-.1,Math.PI-.1+.2*u,u);
    assert.ok(Math.abs(yaw-last)<.04);
    last=yaw;
  }
}
const lane=trackWay([{x:0,z:0},{x:0,z:40},{x:30,z:40}],5);
near(lane.length,70-10+5*1.62,.5);
near(lane.at(lane.length).x,30,1e-6);
for (const metres of [.5,4,300]) {
  const end=strideTime(metres,1.3,1.6);
  near(metresAfter(end,metres,1.3,1.6),metres,1e-9);
  let before=0;
  for (let t=0;t<=end;t+=end/200) { const now=metresAfter(t,metres,1.3,1.6); assert.ok(now>=before && now-before<=1.31*end/200+1e-9); before=now; }
}

// Over a deepening shelf phase still increases, but distant crests spread out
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
// At a bank tilted 1 in 5, head-on crests and their group must recover the same timing at the same world depth offshore, on either
// shoulder
const arc=Array.from({length:baySize},(_,i)=>(i-centreIndex)*4);
// Distant knots must not change the direction at the takeoff point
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
// A headland interrupts the west transects at 180 m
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
// The shadow tracker receives the undisplaced board, even on a flank
const riderSea={bay:{value:curve},halfWidth:{value:fit.width}};
near(riderZ(riderSea,240,-29),-69);
near(riderZ(riderSea,-240,-29),-29);
riderSea.halfWidth.value=0;
near(riderZ(riderSea,240,-29),-29);
// Tangents agree in metres across the change in knot spacing
for(const w of [40,80,120,200,300]) for(const x of [-w,w]) {
  const y=bendAt(arc,w,x), eps=.0001;
  near((y-bendAt(arc,w,x-eps))/eps,(bendAt(arc,w,x+eps)-y)/eps,.0001);
}
// A narrow bar at the takeoff point moves the 1 m contour by 8 m
survey.beaches.test=Array.from({length:81*81},(_,i)=>
  -10*(Math.floor(i/81)-40)+Math.max(0,4-2*Math.abs(i%81-40)));
const bar=breakContour(spot,0,.78,curve);
near(bar.offset,28);
near(bar.offset+bendAt(curve,bar.width,150),20);
// Two raised sections 200 m apart on a continuous bank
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
// Every set gets the nearest crest even when the interval drifts past the old three-wave cycle
for(const period of [4,5.5,6,7,10,13.5,16]) for(const gap of [4,4.5,5,7.5,17,101/7,35.5])
  for(let wave=0;wave<300;wave++) assert.equal(opens((wave+.1)*period,period,period*gap),wave===Math.round(Math.round(wave/gap)*gap));
// Set starts and the shader envelope share the same ten-set cycle
for (const rhythm of [undefined,[7.9,0,0,0,.8]]) assert.equal(setPlan(13.2,rhythm)[20],0);
const smooth=(x,a,b)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)};
const fixed=setPlan(10,null);
// The crest varies along its length but keeps the forecast in the middle and on average
for (const id of ['','amado','tonel','arrifana']) for (const uneven of [.1,.4]) {
  const [x,y]=crestSeedOf(id), sea={crestSeed:{value:{x,y,z:0}}}, crest=(x,phase,uneven)=>crestDrawn(x,phase,uneven,sea);
  let sum=0, count=0;
  for (let wave=0;wave<200;wave++) {
    near(crest(0,2*Math.PI*wave,uneven),1);
    for (const side of [-1.5,1.5]) near(crest(80,2*Math.PI*wave+side,uneven),crest(80,2*Math.PI*wave,uneven));
    for (let x=-400;x<=400;x+=4) { const rise=crest(x,2*Math.PI*wave,uneven); assert(rise>.35 && rise<1.6); sum+=rise; count++; }
  }
  assert(Math.abs(sum/count-1)<.01,`mean ${sum/count}`);
}
// No two beaches and no two waves have their drawn highs in the same places, and no grid of them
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
  // The low sections sit lower than the high ones stand up
  lows.sort((a,b)=>a-b);
  assert(lows[Math.floor(.05*lows.length)]<=.62 && lows[0]>=.35 && lows[lows.length-1]<=1.6);
}
// The shader's crest is the drawn one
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
    const plain=s=>s.replace(/\bfloat /g,'let ').replace(/\bb\.([xyzw])/g,(_,c)=>`b[${'xyzw'.indexOf(c)}]`), sm=(a,b,x)=>smooth(x,a,b), mix=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
    const shape=new Function('x','phase','fade','W','mix','smoothstep','floor',plain(body('float crestShapeAt').replace('vec4 b=crestWaves(x,n);','let b=W(x,n);')));
    const js=plain(waves.replace(/vec4 bar=texture2D\(bankLine,[^;]*;/,'let bar={x:barsAt(sea,x,0),y:barsAt(sea,x,1),w:barsAt(sea,x,3)};'));
    assert(!/vec|texture/.test(js),js);
    const rise=new Function('x','phase','out_','crestShapeAt','crestFade','sea','barsAt','uneven','crestSeed','smoothstep','clamp','abs','max','tanh',
      'let lag;'+js.replace(/return ([^;]*);\s*$/,'return [$1,lag];'));
    for (let i=0;i<400;i++) {
      const x=-200+i, phase=.37*i, [g]=rise(x,phase,30,(x,phase,fade)=>shape(x,phase,fade,W,mix,sm,Math.floor),crestFade,sea,barsAt,.3,sea.crestSeed.value,sm,clamp,Math.abs,Math.max,Math.tanh);
      near(g,crestDrawn(x,phase,.45,sea),1e-6);
    }
  }
}
// The drawn crest turns smoothly along its length, with no corner where it passes its mean or turns over a mapped peak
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
// The table of the crest's plan (crestBend), with the half floats as the GPU reads them
const halfFloat=v=>{ const s=v<0 ? 0x8000 : 0; v=Math.abs(v); if (v<2**-14) return s|Math.round(v*2**24); const e=Math.floor(Math.log2(v)); return s+((e+15)<<10)+Math.round((v/2**e-1)*1024); };
const fromHalf=h=>(h&0x8000 ? -1 : 1)*(h>>10&31 ? 2**((h>>10&31)-15)*(1+(h&1023)/1024) : 2**-24*(h&1023));
const bendTable=()=>({value:{image:{data:new Uint16Array(4*barTexels)},metres:new Float32Array(barTexels),half:halfFloat}});
// Over the mapped bars (engine/beachmap.py, BANKS) the crest takes their shape
{
  const {execFileSync}=require('node:child_process');
  const lineups=JSON.parse(execFileSync('python3',['-c','import sys; sys.path.insert(0,"engine"); import beachmap, json; print(json.dumps(beachmap.lineups()))'],{cwd:path.join(__dirname,'..')}));
  const kept=survey.lineups;
  survey.lineups=lineups;
  const sea={bankLine:{value:{image:{data:new Uint8Array(4*barTexels*barWaves)}}},crestBend:bendTable(),closing:{value:.2},peelGain:{value:.1},
    face:{value:1},omega:{value:2*Math.PI/12},k:{value:.1}};
  // Where white water starts on its own along 120 m of crest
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
  const rad=Math.PI/180, mapped=new Set(), steady=new Set(), begun=[];
  for (const [id,lineup] of Object.entries(lineups)) for (const face of [.8,1.6,2.6]) {
    sea.face.value=face;
    sea.k.value=waveNumber(12,face);
    let made;
    for (const closing of [0,.3,.5,.75]) {
      sea.closing.value=closing;
      made=barField(sea,{id,lateral:lineup.home},face,1-smooth(closing,.15,.6));
      // The beach's own bands, and the bars' dip of the crest between their peaks, as setTrains() sets them
      const [sx,sy]=crestSeedOf(id), own={crestSeed:{value:{x:sx,y:sy,z:0}}};
      const dip=made ? made.on*made.excess : 0;
      sea.crestSeed={value:{x:sx,y:sy,z:dip>1e-3 ? 1/dip : 0}};
      const on=made ? made.on : 0, full=on===1;
      // The bars alone: nothing more than 10% above the forecast, and no energy made
      let sum2=0, count=0;
      for (let x=-400;x<=400;x+=5) {
        const rise=barFocus(sea,x);
        if (full) assert(rise<=1.1,`${id}: the crest stands ${(100*rise-100).toFixed(0)}% above the forecast at ${x} m`);
        sum2+=rise*rise; count++;
      }
      if (made) {
        const drawn=[], bands=[], lifted=barUnevenDrawn(sea,.4);
        for (let wave=0;wave<8;wave++) for (let x=-bars.seen;x<=bars.seen;x+=5) {
          drawn.push(crestDrawn(x,2*Math.PI*wave,lifted,sea)); bands.push(crestDrawn(x,2*Math.PI*wave,.4,own));
        }
        // Peaks form over the bars: where a seen one counts in full, no wave has a low section over it
        if (full) for (const p of made.peaks) if (p.sure===1 && Math.abs(p.x)<=bars.seen) for (let wave=0;wave<8;wave++)
          assert(crestDrawnShape(p.x,2*Math.PI*wave,sea)>-.02 && crestDrawnShape(p.x,2*Math.PI*wave,own)<1.5,`${id}: a low over the peak at ${p.x} m`);
        const share=v=>spreadOf(v)/(v.reduce((a,b)=>a+b,0)/v.length);
        assert(share(drawn)>=.97*share(bands),`${id}: the drawn crest ${share(drawn).toFixed(3)} as uneven as its bands alone, ${share(bands).toFixed(3)}`);
      }
      for (let wave=0;wave<60;wave+=7) {
        const phase=2*Math.PI*wave;
        near(crestDrawn(0,phase,.4,sea),1);
      }
      // As many waves shut as the forecast has close-outs, and the others peel. Without bars a wave starts where the crest's slow bands
      // are highest
      const plan=breakPlan(sea,{id,lateral:lineup.home},face), speed=sea.omega.value/sea.k.value;
      let shut=0;
      for (let n=0;n<barWaves;n++) {
        const s=plan.starts(n);
        // The middle of the line-up, where the forecast face stands, breaks where that face is highest, 6 m outside the bank, on every
        // wave, with mapped bars or without
        near(plan.run(0,n),-bars.lead,1e-9);
        // Seconds a shoulder runs slower than 12 m/s within 75 m of the middle: on a wave that shuts never the three that make it open
        let longest=0;
        for (const way of [1,-1]) for (let x=-75, kept=0;x<75;x+=5) { const dt=(plan.run(way*(x+5),n)-plan.run(way*x,n))/speed; kept=dt>5/12 ? kept+dt : 0; longest=Math.max(longest,kept); }
        if (plan.shuts(n)) { shut++; assert(longest<3,`${id}: a shoulder of ${longest.toFixed(1)} s on wave ${n}, which shuts`); }
        if (!plan.banks) for (let x=-300;x<=300;x+=4) if (Math.abs(x)>.6*plan.pitch && crestHigh(x,n)>crestHigh(x-4,n) && crestHigh(x,n)>crestHigh(x+4,n))
          assert(s.some(p=>Math.abs(p.x-x)<=4),`${id}: wave ${n} does not start at its high at ${x} m`);
      }
      assert(Math.abs(shut/barWaves-closing)<=.5/barWaves+1e-9,`${id}: ${shut} of ${barWaves} waves shut, the forecast has ${100*closing}%`);
      if (full) assert(sum2/count<=1,`${id}: the bars make energy`);
    }
    // The table the shader reads holds what the plan worked out, to its 8 bits, at every texel of every wave
    {
      const plan=breakPlan(sea,{id,lateral:lineup.home},face);
      for (let n=0;n<barWaves;n+=4) { const row=plan.row(n); for (let i=n%3;i<barTexels;i+=3) near(barOrigin(barsAt(sea,i-511.5,0,n)),.375-Math.max(-2,Math.min(2.875,sea.peelGain.value*row[i])),.0101); }
    }
    // No lip falls where the wave has yet to break: the throw map lets a column wait peelSlope m per metre longer than its neighbours, and
    // the break nowhere asks for .3 s more, on crests square to the bank and oblique ones
    for (const lean of [0,.2,-.2,1]) {
      const plan=breakPlan({...sea,incidence:{value:{x:lean,y:1}}},{id,lateral:lineup.home},face), speed=sea.omega.value/sea.k.value;
      for (let n=0;n<barWaves;n++) {
        const row=plan.row(n);
        for (let i=401;i<=622;i++) for (let q=-24;q<=24;q++) assert(row[i]-row[i+q]-peelSlope*Math.abs(q)<=.3*speed,
          `${id} at ${face} m, wave ${n}: the lip falls ${((row[i]-row[i+q]-peelSlope*Math.abs(q))/speed).toFixed(1)} s before the break at ${i-511.5}`);
      }
    }
    if (!made) continue;
    mapped.add(id);
    sea.closing.value=0;                                          // an open day from here on
    made=barField(sea,{id,lateral:lineup.home},face,1);
    for (const {x:at,sure} of lineup.peaks) {
      const x=at-lineup.home;
      if (Math.abs(x)>=48 && Math.abs(x)<=400) assert(barFocus(sea,x)<=1-made.excess*(1-barSure[sure])+.01,`${id}: the peak at ${x} m stands too high`);
    }
    // A crest bent in plan (crestPlan()) by as much as the beds bend it, 10 m in 60
    {
      const data=sea.bankLine.value.image.data, plan=x=>-10*Math.sin(x/37)**2+6*Math.sin(x/23);
      const gain=sea.peelGain.value, onset=x=>(.375-peelDrive(sea,x,0))/gain;
      const first=f=>{ let best=Infinity, at=0; for (let x=-60;x<=60;x+=.5) if (f(x)<best) { best=f(x); at=x; } return at; };
      const straight=Array.from({length:241},(_,i)=>onset(i/2-60)), was=first(x=>straight[2*x+120]);
      for (let i=0;i<barTexels;i++) sea.crestBend.value.metres[i]=plan(i-511.5);
      barField(sea,{id,lateral:lineup.home},face,1);
      // The table holds the break without the wait (the bore's white inshore follows the crest), peelWait() adds it
      const row=made.row(0), held=i=>.375-Math.max(-2,Math.min(2.875,gain*row[i])), table=x=>{ const i=Math.floor(x+511.5), t=x+511.5-i; return t ? held(i)*(1-t)+held(i+1)*t : held(i); };
      const exact=x=>table(x)+gain*Math.min(0,crestPlanAt(sea,x));
      for (let i=0;i<barTexels;i+=3) if (table(i-511.5)>-2.5 && table(i-511.5)<2.5) near(barOrigin(barsAt(sea,i-511.5,0)),table(i-511.5),.0101);
      for (let i=0;i<barTexels;i+=3) if (exact(i-511.5)>-2.5 && table(i-511.5)<2.5) {
        const [late,waited]=peelWait(sea,i-511.5);
        near(late,exact(i-511.5),.0101); assert(waited<=0 && Math.abs(waited-gain*Math.min(0,crestPlanAt(sea,i-511.5)))<1e-9);
      }
      // Without mapped bars (a of bankLine 0) nothing waits
      { const keep=Array.from({length:barTexels},(_,i)=>data[4*i+3]);
        for (let i=0;i<barTexels;i++) data[4*i+3]=0;
        for (let x=-60;x<=60;x+=7.5) near(peelWait(sea,x)[1],0,1e-12);
        keep.forEach((v,i)=>{ data[4*i+3]=v; }); }
      // Unless the table is at its end (barByte())
      for (let x=-60;x<=60;x+=.5) if (exact(x)>-2.5) assert(onset(x)+crestPlanAt(sea,x)>=straight[2*x+120]-.0201/gain,`${id}: a leading part breaks sooner at ${x}`);
      const now=first(x=>onset(x)+crestPlanAt(sea,x));
      assert(Math.abs(now-was)<=3,`${id} at ${face} m: the break starts at ${now} m on the bent crest, at ${was} m on the straight one`);
      sea.crestBend.value.metres.fill(0);
      made=barField(sea,{id,lateral:lineup.home},face,1);
    }
    const R=x=>made.run(x,0);
    // The home peak goes white where the scene's face is highest, 6 m outside the bank, and a wave breaks from few starts
    for (let n=0;n<barWaves;n++) near(made.run(0,n),-bars.lead,1e-9);
    for (let wave=0;wave<12;wave++) {
      const starts=startsOf(x=>(.375-peelDrive(sea,x,2*Math.PI*wave))/sea.peelGain.value,sea.omega.value/sea.k.value);
      // A wall starts again only where the section before has peeled as far as the bed allows
      if (lineup.wall) for (let i=1;i<starts.length;i++) assert(starts[i]-starts[i-1]>=.8*(made.far+bars.lead)/(1.25*made.slope),`${id}: starts at ${starts.map(x=>x.toFixed(0))}, the steepest section peels ${((made.far+bars.lead)/(1.25*made.slope)).toFixed(0)} m`);
      else {
        // Only at peaks of the plan, not from the sway of the pace or the rounding. Three, not two: at this peel angle a break does not
        // reach the next peak, 48 m away, before the wave breaks there by itself
        assert(starts.length<=3 && starts.every(x=>made.starts(wave).some(p=>Math.abs(p.x-x)<=6)),`${id}: ${starts.length} starts in 120 m at ${starts.map(x=>x.toFixed(0))}`);
        begun.push(starts.length);
      }
    }
    if (lineup.wall) {
      // One way only: towards the way it peels the run grows, and drops only where a new section starts. The far side of an A-frame would
      // fall gently for many metres
      const way=lineup.wall==="L" ? 1 : -1, steps=[];
      for (let x=-508;x<508;x+=4) steps.push(R(x+4*way)-R(x));
      const rise=steps.filter(d=>d>0).sort((a,b)=>a-b)[steps.filter(d=>d>0).length>>1], gentle=d=>d<-1e-6 && d>-1.5*rise;
      assert(rise>0 && steps.every((d,i)=>!(gentle(d) && gentle(steps[i+1] ?? 0))),`${id}: an A-frame`);
      continue;
    }
    // The break runs from the home peak along its crest at the peel angle, the run past the bank growing tan(a) per metre: 1.1 sqrt(g H)
    // along the crest
    const slope=made.slope, crest=sea.omega.value/sea.k.value, root=Math.sqrt(9.81*face), free=a=>Math.abs(slope-Math.tan(a*rad))>1e-3;
    assert(slope>=Math.tan(bars.angle[0]*rad)-1e-3 && slope<=Math.tan(bars.angle[1]*rad)+1e-3,`${id}: peel angle ${Math.atan(slope)/rad}`);
    if (free(bars.angle[0]) && free(bars.angle[1]) && slope<2*(made.far-bars.between)/bars.apart-1e-3) near(crest/slope,bars.pace*root,.01);
    // It never jumps and never stands still, but no part runs quite like the next: a half slower to a half faster, over 3 to 8 faces
    const paces=Array.from({length:4000},(_,i)=>(made.side(slope,.25*i+.25,7)-made.side(slope,.25*i,7))/.25/slope), turns=paces.filter((v,i)=>i>1 && (v-1)*(paces[i-1]-1)<0).length;
    assert(Math.min(...paces)>.5 && Math.max(...paces)<1.5 && spreadOf(paces)>.15,`${id}: a side peels ${Math.min(...paces).toFixed(2)} to ${Math.max(...paces).toFixed(2)} times its pace`);
    assert(2*1000/turns>3*Math.max(.5,face) && 2*1000/turns<8*Math.max(.5,face),`${id}: the pace sways every ${(2000/turns).toFixed(0)} m`);
    near(made.side(slope,1000,7)/1000/slope,1,.02);
    // Waves differ: the flattest peels at most three quarters as steep as the steepest
    const own=Array.from({length:barWaves},(_,n)=>made.starts(n).find(p=>p.x===0)).map(p=>Math.min(p.up,p.down)).sort((a,b)=>a-b);
    assert(own[0]<.75*own[barWaves-1],`${id}: all waves peel alike`);
    // No crease at a peak: rounded, the break bends there by a third less over one face. Under 1.2 m the table's texels are too wide for it
    if (face>1.2) for (let n=0;n<barWaves;n+=5) {
      const row=made.row(n), q=Math.round(.5*face), bend=f=>f(511-q)-2*f(511)+f(511+q);
      assert(bend(i=>row[i])<.67*bend(i=>made.run(i-511.5,n)),`${id}: a crease at the peak of wave ${n}`);
    }
    steady.add(id);
  }
  // Beaches without bars: a few peaks, not a start every 30 m
  {
    const bare={...sea,closing:{value:0},peelGain:{value:.065}};
    let total=0;
    barField(bare,{id:'meia-praia',lateral:lineups['meia-praia'].home},1.6,1);
    for (let wave=0;wave<40;wave++) for (const at of [-60,60]) total+=startsOf(x=>(.375-peelDrive(bare,x+at,2*Math.PI*wave))/.065,4.4).length;
    assert(total/80<=3,`${(total/80).toFixed(1)} starts in 120 m without bars`);
  }
  // Each wave keeps its own row of the table round its crest and passes over to the next one's in the trough
  for (let n=-3;n<40;n++) for (const t of [-.24,0,.24]) near(peelRow(2*Math.PI*(n+t)),n,1e-9);
  // A wave smaller than the face peels from where the bed lets it break, the full one from the bank
  {
    const heights=new Uint8Array(4*profileRows*profileSize), low={profileHeight:{value:{image:{data:heights}}}}, last=heights.length-4*profileSize;
    for (let i=0;i<profileSize;i++) heights.set([60,40,20,0],last+4*i);
    for (const [group,metres] of [[.1,30],[.25,30],[.5,20],[.625,15],[.75,10],[1,0],[1.2,0]]) near(ownLine(low,3,group),metres,1e-9);
  }
  // A day of close-outs: the lip lets go first where the crest stands highest among its bands, and from few places, as the throw table in
  // waveMaps() has it (throwFirst()). A start every 5 faces wherever the crest was gave 5 to 7 in 120 m
  {
    const keep={closing:sea.closing.value,face:sea.face.value,k:sea.k.value,omega:sea.omega.value,seed:sea.crestSeed};
    Object.assign(sea.closing,{value:.6}); sea.face.value=2.4; sea.omega.value=2*Math.PI/14; sea.k.value=waveNumber(14,2.4);
    const speed=sea.omega.value/sea.k.value;
    let placed=0, count=0;
    for (const id of ['arrifana','amado','zavial-point','castelejo','cordoama','tonel','beliche']) {
      const made=barField(sea,{id,lateral:lineups[id].home},2.4,1-smooth(.6,.15,.6)), plan=breakPlan(sea,{id,lateral:lineups[id].home},2.4), [sx,sy]=crestSeedOf(id), dip=made ? made.on*made.excess : 0;
      sea.crestSeed={value:{x:sx,y:sy,z:dip>1e-3 ? 1/dip : 0,w:.5}};
      let total=0;
      for (let wave=90;wave<90+2*barWaves;wave++) {
        const m=2*Math.PI*wave, from=new Map();
        const at=t=>{ const key=t.toFixed(2); if (!from.has(key)) from.set(key,Math.max(throwFirst(sea,t,m),(.375-peelDrive(sea,t,m))/sea.peelGain.value)); return from.get(key); };
        const run=x=>{ let r=1e4; for (let i=-peelAsides;i<=peelAsides;i++) r=Math.min(r,at(x+peelAside(i))+peelSlope*Math.abs(peelAside(i))); return r; };
        // Never faster than the limit, or the lip ends in an upright edge.
        for (let x=-54;x<54;x+=2) assert.ok(Math.abs(run(x+2)-run(x))<2*peelSlope+.35,`${id}, wave ${wave}: the throw runs off by ${((run(x+2)-run(x))/2).toFixed(2)} m per metre at ${x}`);
        const starts=startsOf(run,speed);
        total+=starts.length;
        // A start is one of the wave's own peaks or a high of its crest; a few lie between the two, where the peel meets the rising crest
        const shape=x=>crestDrawnShape(x,m,{crestSeed:sea.crestSeed}), peaks=plan.starts(wave%barWaves);
        for (const x of starts) if (Math.abs(x)<55) {
          let top=x; for (let t=x-4;t<=x+4;t+=.25) if (shape(t)>shape(top)) top=t;
          count++; if (Math.abs(top-x)<3.9 || peaks.some(p=>Math.abs(p.x-x)<3.9)) placed++;
        }
      }
      assert(total/(2*barWaves)<=3,`${id}: a close-out starts ${(total/(2*barWaves)).toFixed(1)} times in 120 m`);
      for (let wave=90;wave<102;wave++) near(throwFirst(sea,0,2*Math.PI*wave),-7,1e-9);
    }
    assert(count>=200 && placed>=.9*count,`${count-placed} of ${count} close-out starts neither at a peak nor on a high of the crest`);
    Object.assign(sea.closing,{value:keep.closing}); sea.face.value=keep.face; sea.k.value=keep.k; sea.omega.value=keep.omega; sea.crestSeed=keep.seed;
  }
  assert.equal(mapped.size,11);
  assert(steady.size>=8,`a steady peel tested at ${steady.size} beaches`);
  assert(begun.reduce((a,b)=>a+b,0)<=2*begun.length,'more than two starts in 120 m on average');
  survey.lineups=kept;
}
// The crest's plan (crestPlan())
{
  const sea={crestBend:bendTable(),k:{value:.1},incidence:{value:{x:.3,y:.95,z:1}}}, exactly=new Set();
  for (const x of [-511.5,-40,0,17.3,511.5]) near(crestPlanAt(sea,x),0,1e-9);
  crestPlan(sea);
  const wiggle=x=>-smooth(x*x,0,400)*(.28*Math.sin(.087*x+1.16)+.12*Math.sin(.28*x))/(.1*.95);
  for (let x=-511.5;x<=511.5;x+=.25) near(crestPlanAt(sea,x),wiggle(x),.02);
  // No stairs in what the GPU reads: under 2 cm off where the crest bends up to 32 m, and no two places far apart on one value
  const {image:{data},metres}=sea.crestBend.value;
  for (let i=0;i<barTexels;i++) { near(fromHalf(data[4*i]),metres[i],.016*Math.max(.1,Math.abs(metres[i])/32)+1e-6); exactly.add(data[4*i]); }
  assert(exactly.size>.5*barTexels,`only ${exactly.size} different places along ${barTexels} m of crest`);
  // Refraction on the synthetic beach, 10 cm deeper per metre, the 1 m isobath at q=-10 m
  const kept=survey.beaches.test, beach={id:'test',facing:0}, arc=new Float32Array(baySize);
  survey.beaches.test=Array.from({length:81*81},(_,i)=>-20*(Math.floor(i/81)-39));
  const xs=[...refractionLag(beach,-10,0,arc,0,.78,12)].map((p,j)=>[planStep*j-512,p]);
  for (const [x,p] of xs) if (Math.abs(x)<=400) near(p,0,.05);
  // 1 m shallower water west of x=-110 m, from 10 m outside the bank out
  survey.beaches.test=Array.from({length:81*81},(_,i)=>-20*(Math.floor(i/81)-39)+((i%81-40)*20<-100 && Math.floor(i/81)>40 ? 10 : 0));
  const shoal=refractionLag(beach,-10,0,arc,0,.78,12), at=x=>shoal[Math.round((x+512)/planStep)];
  assert(at(-300)>4 && at(-300)<6 && Math.abs(at(-150)-at(-300))<.1 && Math.abs(at(-60))<.3 && Math.abs(at(60))<.3,`${[-300,-150,-60,60].map(at)}`);
  for (let j=1;j<shoal.length;j++) assert(Math.abs(shoal[j]-shoal[j-1])<=planStep+1e-9);
  near(at(0),0,.05);
  near((at(8)-at(-8))/16,0,.01);
  // Land on the west from x=-180 m
  survey.beaches.test=Array.from({length:81*81},(_,i)=>(i%81-40)*20<=-180 ? 100 : -20*(Math.floor(i/81)-39));
  const cliff=refractionLag(beach,-10,0,arc,0,.78,12), by=x=>cliff[Math.round((x+512)/planStep)];
  assert(by(-260)>40 && by(-260)<=by(-180)+80+1e-9 && Math.abs(by(100))<.3,`${[-260,-180,100].map(by)}`);
  // Baked with the beach: the table follows the knots of the plan, within the range, and turns no corner at them
  const bay={...sea,crestBend:bendTable(),incidence:{value:{x:0,y:1,z:0}}};
  crestPlan(bay,beach,-10,0,arc,0,.78,12);
  const turns=[...cliff].map((p,j,a)=>j && j<a.length-1 ? Math.abs(a[j-1]-2*p+a[j+1]) : 0), most=Math.max(...turns), table=bay.crestBend.value.metres;
  for (let i=0;i<barTexels;i+=7) { const x=i-511.5, u=(x+512)/planStep, j=Math.floor(u), exact=cliff[j]+(cliff[j+1]-cliff[j])*(u-j);
    near(crestPlanAt(bay,x),Math.max(-planRange,Math.min(planRange,exact)),Math.max(turns[j],turns[j+1])/6+.01); }
  for (let i=1;i<barTexels-1;i++) if (Math.abs(table[i])<planRange-planStep) assert(Math.abs(table[i-1]-2*table[i]+table[i+1])<=most/planStep**2+1e-3,`a corner in the crest's plan at ${i-511.5} m`);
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
    // The paddler rotation must be independent of skipping or replaying a set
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
  // Invert the conditional Forristall tail at every actual set crest
  const share=f=>Math.exp(-2.263*(1.27*f**1.25)**2.126);
  peaks.sort((a,b)=>b-a);
  peaks.forEach((h,i)=>near(share(h)/share(.85),(i+.5)/total,1e-6));
  // The waves between the sets are each their own (lullWaves()), here with beat .9
  const under=calm.filter(h=>h<.5*.9).length/calm.length, worth=calm.filter(h=>h>=.5*.9);
  assert.ok(under>.4 && under<.6, `lull under half ${under}`);
  near(worth.reduce((a,b)=>a+b,0)/worth.length,.7*.9,.05);
  assert.ok(Math.max(...calm)<=.78*.9+1e-9 && Math.max(...calm)<Math.min(...peaks));
  assert.equal(total,10*rhythm[3]);
  assert.ok(waits.size>=8 && inRange===8);
  assert.ok(Math.abs(clock+setApproach-10*interval)<=period*.5+1e-5);
  assert.equal(setWindow(-1,interval/period,plan)[1],0);
}
// The view of a beach: everybody inside what the words, the glass and the buttons leave free, the horizon on its row, the camera above the
// ground and nothing in the way. Checked with a camera of our own
{
  const boxes=[
    {w:390,h:692,left:20,right:370,bottom:447,sky:228,corner:{left:212,top:393}},
    {w:1280,h:608,left:20,right:1260,bottom:410,sky:256,corner:{left:1086,top:357}},
    {w:390,h:844,left:20,right:370,bottom:600,roof:186,corner:{left:150,top:590}},
    {w:1280,h:800,left:20,right:1260,bottom:640,roof:176,corner:null},
  ];
  // Flat water, a sloping beach, and a cliff on the left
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
    // Between any two of them nothing lies under the buttons either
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
  for (const [id,{turn}] of Object.entries(looks)) assert.ok(turn.length===2 && turn.every(a=>Math.abs(a)<=180),id);
}

// Every grid of the sea, that of a slow phone too, has rows close enough to hold a breaking wave
for (const [columns,shares] of [...seaGrids.fine,...seaGrids.phone,seaGrids.slow]) {
  const rows=seaRows(...shares), step=rows.slice(1).map((d,i)=>d-rows[i]);
  assert.ok(columns>=150 && step.every(s=>s>0));
  // Beside the break they may widen by a seventh of the way
  rows.slice(1).forEach((d,i)=>{ if (d>-30 && d<80) assert.ok(step[i]<.7+Math.max(0,5.9-rows[i],d-46.4)/7,`${step[i]} m between rows at ${d} m`); });
  assert.ok(rows[0]<-1300 && rows[rows.length-1]>1180);
}
// White water is aerated water in the light of the land, not a glossy grey texture
{
  const text=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8');
  const ctx={}; vm.runInNewContext(text.slice(text.indexOf('function hourLight'),text.indexOf('function directLight'))+';this.hourLight=hourLight;',ctx);
  const smooth=(x,a,b)=>{ const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); };
  class Vector3 { constructor(...v) { this.set(...v); } set(x=0,y=0,z=0) { Object.assign(this,{x,y,z}); return this; } toArray() { return [this.x,this.y,this.z]; }
    multiplyScalar(s) { return this.set(this.x*s,this.y*s,this.z*s); } lerp(v,t) { return this.set(this.x+(v.x-this.x)*t,this.y+(v.y-this.y)*t,this.z+(v.z-this.z)*t); } }
  const tone=+text.match(/const foamTone='([.\d]+)'/)[1], wrap=+text.match(/foamWrap='([.\d]+)'/)[1], sky=text.match(/foamSky='vec3\(([.\d,]+)\)'/)[1].split(',').map(Number);
  for (const altitude of [13.3,25.3]) {
    const tint=ctx.hourLight({Vector3,MathUtils:{smoothstep:smooth,lerp:(a,b,t)=>a+(b-a)*t}},altitude,altitude>20,1,1).map(v=>v.toArray());
    // daylit() and foamLight() in ocean.js, one colour at a time
    const daylight=(sky,lit,up,facing,open)=>sky.map((s,i)=>{
      const p=tint[11], t=(tone*(.35+.65*open))**2, sun=tint[5][i]**2*t, back=.06*(.5-.5*up);
      const shade=(1-smooth(up,.94,.99))*tint[9][2]*Math.max(1-smooth(facing,-.10,.05),.5-.5*smooth(lit,0,.15));
      return Math.sqrt((p[0]+(1-p[0])*shade)*s*s+(p[1]*lit+back*p[2])*sun+back*tint[9][1]*tint[6][i]**2);
    });
    const Y=c=>.2126*c[0]+.7152*c[1]+.0722*c[2], height=Math.sin(altitude*Math.PI/180);
    const hue=+text.match(/foamHue='([.\d]+)'/)[1], eye=c=>c.map(x=>Y(c)+(x-Y(c))*hue);
    const froth=(white,up,facing,open=1)=>eye(daylight(white.map((s,i)=>s*tint[6][i]*sky[i]),Math.max(0,(facing+wrap)/(1+wrap)),up,facing,open));
    const sunlit=froth([.70,.70,.70],1,height), away=froth([.62,.62,.62],.7,-.3), crease=froth([.36,.36,.36],1,height,0);
    assert.ok(Y(sunlit)>.78 && Y(sunlit)<1.5,`froth in the sun at ${altitude} degrees: ${Y(sunlit).toFixed(2)}`);
    assert.ok(sunlit[0]/sunlit[2]>(altitude<20 ? 1.04 : .97),'froth in the sun is a little warm in the afternoon and never blue');
    assert.ok(Y(away)<.85*Y(sunlit) && away[2]>away[0],'its side away from the sun is darker and blue-grey');
    assert.ok(Y(crease)>.30,'a crease in the sun is not black');
  }
}

// Whether a wave throws: the forecast's chance (engine/character.py) for its height on a usual bed and swell, each wave with its own luck.
// A steeper bed, a longer swell and wind off the land make more of them throw, and further
{
  const faces=[.3,.6,.9,1,1.2,1.5,1.8,2,2.2,2.5,3,4];
  const py=require('node:child_process').execFileSync('python3',['-c',
    `import json,sys; sys.path.insert(0,${JSON.stringify(__dirname)}); import character; print(json.dumps([character.throws(f) for f in ${JSON.stringify(faces)}]))`]);
  JSON.parse(py).forEach((p,i)=>near(throwOdds(faces[i]),p,1e-12));
  const waves=Array.from({length:20000},(_,n)=>luckPush(waveDraw(n))), {limit,slope,usual}=throwLaw, tube=1;
  const day=(H,{bed=slope,period=usual,onshore=0}={})=>{
    const push=bedPush(bed)+hourPush(period===usual ? H : 2,period,onshore), X=waves.map(luck=>landsAt(H,push+luck)), thrown=waves.filter(luck=>throwsWith(H,push+luck)).length;
    return {thrown:thrown/waves.length,tubes:X.filter((x,i)=>x>=tube && throwsWith(H,push+waves[i])).length/waves.length,lands:landsAt(H,push)};
  };
  for (const H of [1.2,1.6,2,2.4,3]) near(day(H).thrown,throwOdds(H),.015);
  // Nothing under a metre throws, on no bed, in no swell
  assert.equal(day(.95,{bed:.3,period:20,onshore:-15}).thrown,0);
  // More height, period and slope never make a wave weaker, and wind onto the land never stronger
  const rising=(values,f,name)=>values.reduce((a,b)=>{ assert.ok(f(b).lands>f(a).lands-1e-9 && f(b).thrown>=f(a).thrown && f(b).tubes>=f(a).tubes,`${name} ${a} to ${b}`); return b; });
  for (const H of [1.3,2,3.5]) {
    rising([1/100,1/60,1/29,1/15,1/8],bed=>day(H,{bed}),`slope at ${H} m`);
    rising([6,9,13,17],period=>day(H,{period}),`period at ${H} m`);
    rising([12,6,2,0,-4,-8],onshore=>day(H,{onshore}),`wind at ${H} m`);
  }
  for (const bed of [1/60,1/29,1/12]) for (const period of [8,13,16]) rising([1,1.1,1.4,2,2.8,4],H=>day(H,{bed,period}),`height on ${bed.toFixed(3)}`);
  // Two metres at 13 s: mostly crumbling on a flat bed, mostly throwing on a steep one, and real tubes are few but there
  const two=[1/60,1/29,1/13].map(bed=>day(2,{bed}));
  assert.ok(two[0].thrown<.4 && two[2].thrown>.75 && two[0].tubes<.03 && two[2].tubes>.08 && two[2].tubes<.3,JSON.stringify(two));
  // No wave stands between: crumbling stays under the strength at which the outline has a lip, throwing above it
  for (let X=-1;X<2;X+=.01) assert.ok(X<limit-1e-9 ? strengthOf(X)<=lipEdge[0] : X<limit+1e-9 || strengthOf(X)>=lipEdge[1],`strength ${strengthOf(X)} at ${X.toFixed(2)}`);
  assert.equal(lipEdge.join(),script('gpu/outline').match(/\bL:\[([^\]]*)\]/)[1].split(',').slice(1,3).map(Number).join(),'lipEdge and the net of gpu/outline.js');
  // The shader decides the same, for the same numbers
  {
    const ocean=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8'), at=ocean.indexOf('      float P=mix(${lipEdge[0]'), line=ocean.slice(at,ocean.indexOf('\n',at)).trim(), gate=ocean.match(/float lip=(step\(10\.\*max\(0\.,[^;]*?,more\))\*/)[1];
    const js=s=>s.replace(/\$\{([^}]*)\}/g,(_,v)=>new Function('throwLaw','lipEdge','return '+v)(throwLaw,lipEdge)).replace(/(\d)\.(?!\d)/g,'$1');
    const run=new Function('more','H','mix','clamp','step','min','max',js(line).replace('float P=','const P=')+'return [P,'+js(gate)+'];');
    for (const H of [.9,1.02,1.08,1.5,3]) for (let more=-1;more<1;more+=.013) {
      const [P,lip]=run(more,H,(a,b,t)=>a+(b-a)*t,(x,a,b)=>Math.min(b,Math.max(a,x)),(e,x)=>x<e ? 0 : 1,Math.min,Math.max), push=more-heightPush(H);
      near(P,strengthOf(landsAt(H,push)),1e-9); assert.equal(!!lip,throwsWith(H,push),`${H} m, ${more}`);
    }
  }
  // Each wave decides once and the same everywhere
  const table=(face,slopeFor)=>{ const data=new Uint8Array(4*plungeRows*plungeWaves), plan=setPlan(14.7,[7,4,12,3]);
    return [data,plungeTable(data,face,14.7,7*60,plan,setHeights(plan),.78,0,slopeFor)]; };
  const seaOf=data=>({plunges:{value:{image:{data}}}}), [a,anyA]=table(2.2), [b]=table(2.2);
  assert.ok(anyA && a.every((v,i)=>v===b[i]));
  near(plungeAt(seaOf(a),-3),a[4*(plungeWaves-3)]/255,1e-12);
  assert.equal(table(.8)[1],false,'no wave of a .8 m day throws');
  // The highest wave of a set, as the render kit's AT and bestWave() weigh it, throws more often than the others, and the sets as a
  // whole as often as their luck alone would have it
  {
    const plan=setPlan(14.7,[7,4,12,3]), H=setHeights(plan), cycle=plan[20], sea=seaOf(a), count=[0,0,0,0];
    for (let c=0;(c+1)*cycle<1792;c++) for (let s=0;s<10;s++) {
      const size=j=>H[4*s+j], n=Math.min(4,plan[2*s+1]-plan[2*s]+1), top=[...Array(n).keys()].reduce((m,j)=>size(j)>size(m) ? j : m,0), lucks=[], dealt=[];
      for (let j=0;j<n;j++) { const wave=c*cycle+plan[2*s]+j, throws=throwsAt(sea,wave); count[j===top ? 0 : 1]+=throws; count[j===top ? 2 : 3]++; lucks.push(luckPush(waveDraw(wave))); dealt.push(wavePush(sea,wave)-hourPush(2.2,14.7,0)); }
      lucks.sort((p,q)=>p-q); const top_=dealt[top]; dealt.sort((p,q)=>p-q); dealt.forEach((v,j)=>near(v,lucks[j],.005)); near(top_,lucks[n-1],.005);
    }
    assert.ok(count[0]/count[2]>.85 && count[1]/count[3]<count[0]/count[2]-.15,count.join());
  }
  // The bed's rows hold the slope a wave comes over where it breaks: a bar at 20 m in, steep outside and flat inside, over half the beach
  {
    const data=new Uint8Array(4*plungeRows*plungeWaves), sea=seaOf(data), depthAt=(x,into)=>x<0 ? 3-.03*into : into<20 ? 3-.08*(into-20) : 3-.008*(into-20);
    bedTable(data,depthAt,1);
    near(bedAt(sea,-200,30),bedPush(.03),.004);
    assert.ok(bedAt(sea,200,-10)>bedPush(.07) && bedAt(sea,200,60)<bedPush(.012) && bedAt(sea,200,-10)-bedAt(sea,200,60)>.25);
    for (let x=-60;x<60;x+=1) assert.ok(Math.abs(bedAt(sea,x+1,0)-bedAt(sea,x,0))<.02,`the bed jumps at ${x} m`);
    near(bedSlope((x,into)=>5-.05*into,0,10,.5),.025,1e-9);
  }
  // Along the crest the nose grows over at least .7 wave heights, and nowhere faster (curve's net goes from no lip to a whole one there)
  {
    const share=u=>{ let sum=0, all=0; for (let v=-5;v<=5;v+=.01) { const g=Math.exp(-.5*v*v); all+=g; if (v<u) sum+=g; } return sum/all; };
    for (const P of [.46,.6,1]) for (const weak of [.05,.3,.4]) {
      let from=null, to=null, last=0;
      for (let h=-2;h<=2;h+=.01) {
        const lip=share(h/throwEven), now=strengthAt(weak+(P-weak)*lip,lip);
        assert.ok(now>=last-1e-4,`the strength falls toward the lip, ${[P,weak,h]}`); last=now;
        if (now<lipEdge[0]+.0005) from=h;
        if (to===null && now>lipEdge[1]-.0005) to=h;
      }
      assert.ok(to-from>=.7,`the nose grows within ${(to-from).toFixed(2)} H`);
      near(last,P,.002);
    }
  }
  // No stretch of lip and no gap in one is shorter than throwLong faces, whatever the columns decide for themselves, and a lip gets weaker toward
  // its ends. Water that does not break starts nothing, and nowhere along the crest does the throw jump in time. The pass in waveMaps() does the same
  {
    const ocean=fs.readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8'), later=.5*peelSlope, numbers={throwLong,throwCompany,companyCells,throwCells:513,throwHalf:128,lipEdge,lipCarry,peelSlope,throwOuter,waitSlope,waitCells};
    const pass=start=>{ const from=ocean.indexOf(start); return ocean.slice(from,ocean.indexOf('`}));',from)).replace(/\$\{((?:[^{}]|\{[^}]*\})*)\}/g,(_,v)=>new Function(...Object.keys(numbers),'return '+v)(...Object.values(numbers))).replace(/(\d)\.(?!\d)/g,'$1')
      .replace(/texelFetch\(throwsEach,ivec2\((.*),cell\.y\),0\)/,'row($1)').replace(/texelFetch\(throwsAlone,(\w+)\+ivec2\(0,3\),0\)/g,'low($1.x)').replace(/texelFetch\(throwsAlone,(\w+),0\)/g,'row($1.x)').replace('void main()','function main(cell)').replace(/ivec2 cell=[^;]*;/,'').replace(/ivec2\((.*),cell\.y\)/,'{x:$1}').replace(/return vec3\(last,first,high\)/,'return {x:last,y:first,z:high}')
      .replace(/gl_FragColor=vec4\((.*)\);/,'return [$1];').replace('here.yzw','here.y,here.z,here.w').replace(/\b(?:float|int)\(([\w.-]+)\)/g,'($1)').replace(/(?:bool|float|vec3|vec4) (\w+)\(([^)]*)\)\{/g,(_,name,args)=>`function ${name}(${args.replace(/\w+ (\w+)/g,'$1')}){`).replace(/\b(?:float|vec3|vec4|ivec2|int) (?=[a-zA-Z]+=)/g,'let '); };
    const library='const {floor,abs,min,max}=Math, mix=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>min(b,max(a,v)), fract=v=>v-floor(v), smoothstep=(a,b,v)=>{ const t=clamp((v-a)/(b-a),0,1); return t*t*(3-2*t); };';
    const stretch=pass('    vec4 each(ivec2 cell'), wait=pass('    void main(){\n      ivec2 cell=ivec2(gl_FragCoord.xy);\n      vec4 here=texelFetch(throwsAlone');
    const run=(row,face)=>new Function('row','face','later','carry',library+stretch+';return main')(row,face,later,lipCarry), waits=(row,low,incidence)=>new Function('row','low','incidence',library+wait+';return main')(row,low,incidence);
    let seed=7, beside=0, alone=0, between=0; const draw=()=>(seed=(16807*seed)%2147483647)/2147483647;
    for (const face of [1.1,2,3.3,5,9]) for (let round=0;round<12;round++) {
      const least=throwLeast(face), row=[], P=.45+.55*draw(); let on=0, when=5, way=1;
      for (let i=0;i<513;i++) {
        if (draw()<[.5,.15,.03][round%3]) on=[1,0,-1][Math.floor(3*draw())];
        if (draw()<.05 || when<-6 || when>24) way=when<-6 ? 1 : when>24 ? -1 : -way;
        when+=way*later*draw(); row.push([when,i<46 || i>465 ? 0 : on,1+.2*Math.sin(.05*i),on>0 ? P : .3]);
      }
      const at=i=>row[Math.min(512,Math.max(0,i))], now=row.map((_,c)=>wholeThrow(i=>at(c+i),least,0)), main=run(i=>({x:at(i)[0],y:at(i)[1],z:at(i)[2],w:2+.9*at(i)[3]}),face), wide=2*face;
      for (let c=1,since=0,first=true;c<513;c++) if (now[c][1]!==now[c-1][1]) { assert.ok(first || c-since>=least,`${now[c-1][1] ? 'a lip' : 'a gap'} of ${c-since} cells at face ${face}`); since=c; first=false; }
      for (let c=0;c<513;c++) {
        const [when,lip,,strong]=now[c], drawn=main({x:c,y:0}), kept=wholeThrow(i=>at(c+i),least,wide);
        near(drawn[0],kept[0],1e-4); near(drawn[1],kept[1],1e-5); near((drawn[3]-2)/.9,kept[3],1e-5);
        // Who throws by itself on a short stretch crumbles, at the moment it would have thrown
        near(kept[0],when,1e-9);
        if (lip) {
          let a=c, b=c; while (now[a-1][1]) a--; while (now[b+1][1]) b++;
          const long=(b-a+1)/wide/Math.max(...row.slice(a,b+1).map(r=>r[2])), share=Math.min(1,Math.max(0,(long-throwCompany[0])/(throwCompany[1]-throwCompany[0])));
          // (the tallest may stand in a short gap, which has no lip of its own)
          if (Math.abs(kept[1]-share*share*(3-2*share))>.06) assert.fail(`a stretch of ${long.toFixed(2)} wave heights throws ${kept[1].toFixed(2)}`);
          if (!kept[1]) { alone++; assert.ok(kept[3]<=lipEdge[0]+1e-9); } else if (kept[1]<1) between++; else near(kept[3],strong,1e-9);
        } else assert.ok(!kept[1] && Math.abs(kept[3]-strong)<1e-9);
        assert.ok(when>=at(c)[0]-1e-9,'no column comes earlier than the peel');
        if (c) assert.ok(Math.abs(when-now[c-1][0])<=later+1e-9,`the throw jumps by ${Math.abs(when-now[c-1][0]).toFixed(2)} m from one cell to the next`);
        if (!lip) assert.ok(strong<=lipEdge[0]);
        else for (const side of [-1,1]) if (!now[c+side][1]) {
          assert.ok(strong<.5,`a lip ends with a strength of ${strong.toFixed(2)}`);
          if (at(c+side)[1]<0 && least>1) { beside++; near(when-Math.min(now[c-1][0],now[c+1][0]),later,1e-9); }
        }
        if (lip && Array.from({length:2*least+1},(_,i)=>now[c+i-least]?.[1]).every(v=>v===1)) { near(strong,Math.max(lipEdge[1],at(c)[3]),1e-9); near(when,at(c)[0],1e-9); }
      }
    }
    assert.ok(beside>50 && alone>500 && between>50,`${beside} ${alone} ${between}`);
    // Nobody throws long before a neighbour, whatever bank, bend and the swell's angle do: the early one waits, and only as long as it must
    let held=0;
    for (const slant of [0,.4,-.5]) for (let round=0;round<9;round++) {
      const row=[], low=[]; let on=1, when=5, bank=0;
      for (let i=0;i<513;i++) {
        if (draw()<[.02,.1][round%2]) on=[1,0,-1][Math.floor(3*draw())];
        if (draw()<.03) bank=10*draw();
        when=Math.min(24,Math.max(-7,when+2.4*later*(draw()-.5)));
        row.push({x:when-bank,y:on,z:1,w:2+.9*draw()}); low.push({x:bank,y:3*Math.sin(.04*i)});
      }
      const all=(i,when)=>when+low[i].y-slant*.5*i, main=waits(i=>row[i],i=>low[i],{x:slant,y:1}), now=row.map((_,c)=>waitedThrow(i=>{ const {x,y,z,w}=row[c+i]; return [x,y,z,w]; },i=>all(c+i,0)-all(c,0),i=>row[c+i] ? all(c+i,row[c+i].x)-all(c,0)+draw() : -Infinity));
      for (let c=0;c<513;c++) {
        main({x:c,y:0}).forEach((v,i)=>near(v,now[c][i],1e-9));
        if (row[c].y<0) { near(now[c][0],row[c].x,1e-9); continue; }
        const own=all(c,now[c][0]), wait=now[c][0]-row[c].x; assert.ok(wait>=0);
        let asked=-Infinity;
        for (let i=0;i<513;i++) if (row[i].y>=0) { asked=Math.max(asked,all(i,row[i].x)-.5*waitSlope*Math.abs(i-c)); assert.ok(Math.abs(all(i,now[i][0])-own)<=.5*waitSlope*Math.abs(i-c)+1e-9,`the throw jumps between ${c} and ${i}`); }
        near(own,asked,1e-9); if (wait>1) held++;
      }
    }
    assert.ok(held>200);
  }
  // The lip lands where the law says
  for (let X=limit;X<1.2;X+=.02) near(lipSpan(strengthOf(X)),X,.005);
  // The sheet of gpu/lip.js, which the drops leave with, flies as the drawn outline does: it leaves level from the top of the crest, and
  // every row flies to one landing point. The roof bends one way, the later a row leaves the higher it lies.
  {
    const {tip}=waveNet;
    const PUSH=.12, pair=([a,b],P)=>a+b*P;
    for (const P of [.45,.6,.8,1]) {
      const lx=pair(lipThrow.lead,P), ly=pair(lipThrow.below,P), flight=pair(lipThrow.flight,P), FALL=2*(lipDrop(P)-ly)/flight**2;
      near(flight,.74*lipTime(P),1e-9);
      const T=lipTime(P), path=(late,age)=>{ const x0=lx*(1-late), y0=ly*(1-late)**2, f=Math.sqrt(2*(lipDrop(P)-y0)/FALL), forth=(lipSpan(P)-x0-.5*PUSH*f*f)/f, a=age*T;
        return [x0+forth*a+.5*PUSH*a*a,-y0-.5*FALL*a*a]; };
      near(path(0,.74)[0],lipSpan(P),1e-9); near(path(0,.74)[1],-lipDrop(P),1e-9);
      for (const age of [.5,.75,1]) { const at=path(0,age-.26); let apart=9;
        for (let s=tip-.03;s<tip+.03;s+=.001) { const q=waveOutline(s,age,P); apart=Math.min(apart,Math.hypot(q[0]-at[0],q[1]-at[1])); }
        assert.ok(apart<.06,`the tip flies ${apart.toFixed(3)} H beside the outline at P ${P}, age ${age}`); }
      const roof=[], lip=[]; for (let k=0;k<=40;k++) roof.push(path(.74*k/40/.75,.74*(1-k/40)));
      for (let s=outlineAtS.crest;s<tip;s+=.002) lip.push(waveOutline(s,1,P));
      for (const [x,y] of roof) if (x>.05 && x<lipSpan(P)-.1) assert.ok(Math.min(...lip.map(q=>Math.hypot(q[0]-x,q[1]-y)))<.06,`the sheet leaves the outline at P ${P}, ${x.toFixed(2)} H ahead`);
      for (let k=2;k<roof.length-1;k++) { const [a,b,c]=[roof[k+1],roof[k],roof[k-1]];
        assert.ok((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])<1e-9,`the roof bends up at P ${P}, row ${k}`); }
    }
    assert.ok(lipSpan(.45)<lipSpan(1) && lipDrop(.45)<lipDrop(1),'a harder throw lands further out and lower');
  }
  // The age of a throw runs evenly from the face standing vertical to the landing
  for (const P of [.4,.6,.8,1]) for (const H of [1.2,2.5]) for (let sec=-3;sec<4;sec+=.05) {
    const t=lipAge(P,sec,H), next=lipAge(P,sec+.05,H);
    assert.ok(next>t && next-t<.05/Math.sqrt(H/9.81)/lipTime(P)+1e-9);
  }
}
// A breaking crest turns white from where its lip lands and the white grows from there, never all at once
{
  const {readFileSync}=require('node:fs'), web=require('node:path').join(__dirname,'../web/');
  const ocean=readFileSync(web+'ocean.js','utf8'), frame=1/60;
  // spillWhite() and lipAgeOf() of the shader, run here
  const fn=(name,ret)=>{ const at=ocean.indexOf(`${ret} ${name}(`); return ocean.slice(at,ocean.indexOf('\n}',at)+2); };
  const glsl=[ocean.match(/float spillDepth\(float I\)\{[^\n]*\}/)[0],ocean.match(/float spillLands\(float I\)\{[^\n]*\}/)[0],ocean.match(/float spillReach\(float along\)\{[^\n]*\}/)[0],fn('spillWhite','vec3'),ocean.match(/float lipAgeOf\(float P[^\n]*\}/)[0]].join('\n');
  const js=glsl.replace(/(?:float|vec3) (\w+)\(([^)]*)\)\{/g,(_,n,a)=>`function ${n}(${a.replace(/float /g,'')}){`)
    .replace(/\b(float|vec3) /g,'let ').replace(/vec3\(/g,'V(').replace(/(\d)\.(?!\d)/g,'$1');
  const mix=(a,b,t)=>Array.isArray(a) ? a.map((v,i)=>v+(b[i]-v)*t) : a+(b-a)*t;
  const shader=new Function('V','mix','step','smoothstep','max','min','sqrt','exp','tan','radians','lipTimeOf',js+';return {spillDepth,spillLands,spillWhite,lipAgeOf};')(
    (...v)=>v,mix,(e,x)=>x<e?0:1,(a,b,x)=>smooth(x,a,b),Math.max,Math.min,Math.sqrt,Math.exp,Math.tan,d=>d*Math.PI/180,lipTime);
  const spillLanding=I=>[Math.max(shader.spillDepth(I),.05),shader.spillLands(I)], spillWhite=(I,since,along)=>shader.spillWhite(I,since-shader.spillLands(I),along);
  for (const P of [0,.5,1]) for (let sec=-3;sec<4;sec+=.05) near(shader.lipAgeOf(P,sec,2),lipAge(P,sec,2),1e-9);
  for (const I of [0,.05,.1,.15,.2,.24,.4,.8]) for (const H of [.3,.5,1,1.7,2.5]) {
    const tau=Math.sqrt(H/9.81), [D,lands]=spillLanding(I);
    let first=null, was=0;
    for (let s=0;s<6;s+=frame) {
      const t=s/tau, [top,toe]=spillWhite(I,t,9), cover=Math.max(0,toe-top), at=`I ${I}, ${H} m, ${s.toFixed(2)} s`;
      // No white before the crest has stood vertical and begun to tumble, .17 to .56 sqrt(H/g) later; a crest that throws harder (I from
      // .4) stays clear until its lip has landed
      const tumbles=I<.4 ? lands-2*D : lands;
      if (I<.4) assert.ok(tumbles>=.15 && tumbles<=.6,I+' tumbles at '+tumbles);
      if (t<tumbles) assert.equal(cover,0,at);
      if (cover>0 && first===null) {
        first=t;
        // The first white is small, a seam of a few centimetres
        assert.ok(cover<=.15 && cover*H<=.05 && t-tumbles<=frame/tau+1e-9,at);
        assert.ok(I<=.24 ? top<=.01 : top>=D-.15,at+' top '+top);
      }
      // It grows at a finite rate, never by a jump
      if (first!==null) assert.ok(cover<=.1+.6*(t-first)+1e-9 && Math.abs(cover-was)<=frame/tau,`${at}: ${cover} after ${was}`);
      was=cover;
    }
    // The toe has run down to .8 H within 6 sqrt(H/g) of the landing
    assert.ok(first!==null && spillWhite(I,lands+6,9)[1]>=.8,`I ${I}, ${H} m`);
  }
  // A crumbling top is white from the crest down to where its fold lands by the time it lands (.4 H at I .24)
  for (const I of [0,.1,.2,.24]) { const [D,lands]=spillLanding(I), [top,toe]=spillWhite(I,lands-1e-6,9); assert.ok(top<1e-3 && Math.abs(toe-D)<1e-3,I); }
  // At knee height the front is white to .8 H within about 1.3 s
  assert.ok(spillWhite(0,1.35/Math.sqrt(.5/9.81),9)[1]>=.8);
  // Along the crest it begins as a thin seam where the section broke and deepens over one to two wave heights
  for (let along=0;along<3;along+=.05) assert.ok(Math.abs(spillWhite(.1,20,along+.05)[1]-spillWhite(.1,20,along)[1])<=.04);
  assert.ok(spillWhite(.1,20,0)[1]<=.1 && Math.abs(spillWhite(.1,20,1)[1]-.55)<.01 && spillWhite(.1,20,2.2)[1]>=.88);
  // Without a lip a wave turns white from the crest down by how long it has been breaking there: never the whole front at once, and
  // nothing ahead of its foot before the bore has formed
  const plain=s=>s.replace(/(\d)\.(?!\d)/g,'$1'), covering=new Function('along','depth','max','mix','smoothstep',`const place=.5,crumbles=1,crestHeight=1-depth,sm=smoothstep,covers=${plain(ocean.match(/float spillReach\(float along\)\{ return ([^;]*);/)[1])};return ${plain(ocean.match(/bore\*=([^;]*);/)[1])};`);
  const white=(along,depth)=>covering(along,depth,Math.max,(a,b,t)=>a+(b-a)*t,(a,b,x)=>smooth(x,a,b));
  for (const depth of [.3,.6,.85]) assert.ok(white(0,depth)<1e-9 && white(2.2,depth)>.5,depth);
  for (let along=0;along<4;along+=.05) { assert.ok(white(along,0)>.99); for (const depth of [.2,.5,.8]) assert.ok(white(along+.05,depth)>=white(along,depth)-1e-9 && white(along+.05,depth)-white(along,depth)<.8,`${along} ${depth}`); }
  for (const along of [.25,1,2.2]) assert.ok(white(along,1.05)<.01,along);
  assert.ok(white(3.5,1.05)===1);
  // No pane with vertical ends
  { const slope=+ocean.match(/const peelSlope=([.\d]+);/)[1];
    assert.ok(Math.atan(slope)*180/Math.PI>=40 && Math.atan(slope)*180/Math.PI<=55,'peel angle '+slope);
    for (const H of [1.2,1.6,2.2,3]) { const c=3.55*Math.sqrt(H), v=c/slope; assert.ok(v>=3 && v<=6,H+' m: '+v); }
    // The section bands turn down with an oblique crest only at points and reefs, each of them one in sandbanks.json
    { const ids=JSON.parse(ocean.match(/const pointBreaks=new Set\((\[[^\]]*\])\)/)[1].replace(/'/g,'"'));
      const banks=JSON.parse(readFileSync(require('node:path').join(__dirname,'../data/geo/sandbanks.json'),'utf8')).beaches;
      assert.deepEqual(ids,['arrifana-point','carrapateira-left','ponta-ruiva','ingrina','zavial-point']);
      for (const id of ids) assert.ok(/point|reef/i.test(banks.find(b=>b.id===id)?.beach_type ?? ''),id); }
    { const data=new Uint8Array(4*profileSize*profileRows);
      for (let i=0;i<profileSize;i++) data.set([10,200,90,40],4*(2*profileSize*profileSize+i));
      assert.deepStrictEqual([1,2,3,4].map(j=>+(offshoreShift(data,0,1+j/16)*255/20).toFixed(6)),[10,200,90,40]); }
     }
  // No two waves break alike: the tongues and the burst of the white water, the rag of the crest and the rise of the heap take their phase
  // from a number of each wave's own (waveSeed()), not from the phase, which repeated them
  { const mod=(x,y)=>x-y*Math.floor(x/y), permute=x=>mod((34*x+1)*x,289);
    const seed=(m,salt)=>permute(permute(mod(Math.floor(m/(2*Math.PI)+.5),289))+17*salt)/289;
    for (const salt of [1,2,3,4,5,6,7,8]) {
      const seen=[];
      for (let n=-256;n<1792;n++) {
        const m=2*Math.PI*n, s=seed(m,salt);
        assert.ok(s>=0 && s<1 && seed(m+1.5,salt)===s && (34*(289+17*salt)+1)*(289+17*salt)<2**24);
        if (n>=0 && n<289) seen.push(s);
      }
      // Spread over the range: no tenth of it holds more than twice its share of 289 waves
      for (let b=0;b<10;b++) assert.ok(seen.filter(s=>s>=b/10 && s<(b+1)/10).length<=58,salt+' '+b);
    }
    // Next waves alike within .02 about as often as by chance (11 of 289)
    let alike=0; for (let n=0;n<289;n++) alike+=Math.abs(seed(2*Math.PI*n,1)-seed(2*Math.PI*(n+1),1))<.02;
    assert.ok(alike<=20,alike);
    // The white of the landing and the heap read theirs from the wave table, baked once (plungeTable()), the same numbers to a 510th
    const plan=setPlan(14.7,[7,4,12,3]), data=new Uint8Array(4*plungeRows*plungeWaves);
    plungeTable(data,2.2,14.7,7*60,plan,setHeights(plan),.78,0);
    for (let i=0;i<plungeWaves;i++) { const n=i<plungeWaves-256 ? i : i-plungeWaves;
      for (let k=0;k<4;k++) near(data[4*(2*plungeWaves+i)+k]/255,seed(2*Math.PI*n,k+1),.5/255+1e-9);
      near(data[4*(plungeWaves+i)+2]/255,seed(2*Math.PI*n,8),.5/255+1e-9); }
     }
}
// Spray goes with the wind (web/gpu/surf.js)
{
  const text=fs.readFileSync(path.join(__dirname,'../web/gpu/surf.js'),'utf8');
  const {sprayFor,mistReach}=vm.runInNewContext(text.slice(text.indexOf('const MIST='),text.indexOf('const DROPS='))+';({sprayFor,mistReach})');
  for (const [wx,wz] of [[0,0],[1.5,-2],[0,2.9],[-2.9,0]]) assert.equal(sprayFor(wx,wz).blow,0,`mist in a calm of ${Math.hypot(wx,wz)} m/s`);
  // Offshore, onshore and across
  for (const [ax,az] of [[0,-1],[0,1],[1,0],[-.6,-.8]]) {
    let last=0;
    for (const speed of [3.5,5,7,9,12,16]) {
      const reach=mistReach(ax*speed,az*speed), {life}=sprayFor(ax*speed,az*speed);
      assert.ok(reach>last,`mist at ${speed} m/s reaches ${reach.toFixed(1)} m, no further than at less wind`);
      // About the wind near the water times the time it lasts, give or take what it left with
      const carried=.8*speed*life;
      assert.ok(Math.abs(reach-carried)<1+.2*carried,`mist at ${speed} m/s reaches ${reach.toFixed(1)} m, the wind carries it ${carried.toFixed(1)} m`);
      last=reach;
    }
    // From a light breeze to a strong one the reach grows several times
    assert.ok(mistReach(ax*12,az*12)>4*mistReach(ax*4,az*4));
  }
  // Without wind it would stay within about a metre of the splash
  assert.ok(mistReach(0,0)<1.5);
  // The veil the wind blows off the crest
  const {veilFor}=vm.runInNewContext(text.slice(text.indexOf('const MIST='),text.indexOf('const DROPS='))+';({veilFor})');
  for (const [wx,wz] of [[0,0],[1,-.9],[0,-1.4],[2.9,0],[0,4]]) assert.ok(veilFor(wx,wz).gain===0 && veilFor(wx,wz).rise===0,`a veil in a calm of ${Math.hypot(wx,wz)} m/s`);
  // Offshore it stands .2 to .5 of the face high in a moderate wind, up to the face in a strong one, and leans back out to sea
  let before={rise:0,gain:0};
  for (const speed of [4,6,7.2,9,12,16]) {
    const veil=veilFor(0,-speed);
    assert.ok(veil.rise>=before.rise && veil.gain>=before.gain && (speed>12 || veil.rise>before.rise && veil.gain>before.gain) && veil.trail>0 && Math.abs(veil.side)<1e-9,`offshore veil at ${speed} m/s`);
    before=veil;
  }
  assert.ok(veilFor(0,-4.5).rise>=.2 && veilFor(0,-7.5).rise<=.6 && veilFor(0,-16).rise<=1 && veilFor(0,-16).rise>=.6);
  // Onshore wind presses it down onto the face and leans it toward the beach; across the beach it is lower and drifts along the crest with
  // the wind
  for (const speed of [5,8,12]) {
    const off=veilFor(0,-speed), on=veilFor(0,speed), along=veilFor(speed,0), back=veilFor(-speed,0);
    assert.ok(on.rise<.25*off.rise && on.trail<0 && on.gain<.3*off.gain);
    assert.ok(along.rise<off.rise && along.rise>=on.rise && along.gain<off.gain && along.side>0 && back.side<0 && Math.abs(along.trail)<1e-9);
    if (speed>=8) assert.ok(along.rise>0 && along.gain>0);
  }
}
// The breaking wave is one curve (outlineNet, overturned() in web/ocean.js)
{
  const turn=(a,b)=>{ const d=b-a; return d-2*Math.PI*Math.round(d/(2*Math.PI)); };
  for (const P of [0,.2,.4,.45,.6,.8,1]) for (let age=-1.4;age<=2.5;age+=.1) {
    const at=`P ${P}, age ${age.toFixed(1)}`, pts=[]; for (let i=0;i<=600;i++) pts.push(waveOutline(i/600,age,P));
    const wall=pts.findIndex((q,i)=>i>.58*600 && pts[i+1]?.[0]>q[0]), ahead=pts.slice(Math.max(wall,.66*600|0));
    // Smooth in front: from the wall the floor only falls and only gets flatter, until it is level
    let low=Infinity;
    // Once the lip has touched, the floor comes up under it, inside the water, and a wave that only crumbles has its fold there from
    // the start. Then what counts is what one sees from above.
    const seen=age<(P<.45 ? .7 : .95) ? ahead : Array.from({length:150},(_,i)=>{ const x=.02*i; let top=-9; for (let k=1;k<pts.length;k++) { const [a,b]=[pts[k-1],pts[k]]; if ((a[0]-x)*(b[0]-x)<=0 && a[0]!==b[0]) top=Math.max(top,a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])); } return [x,top]; }).slice(5);
    for (const q of seen) { assert.ok(q[1]<low+.004,`the water rises ahead of the wall, ${at}, ${q[0].toFixed(2)} H ahead`); low=Math.min(low,q[1]); }
    assert.ok(Math.abs(pts.at(-1)[1]+1)<.02 && pts.every(q=>q[1]<.02 && q[1]>-1.02),'the outline runs out level at the trough, '+at);
    // Behind the crest it falls at once: no plateau
    if (age<1) { const behind=pts.reduce((a,b)=>Math.abs(b[0]+1)<Math.abs(a[0]+1) ? b : a); assert.ok(behind[1]<-.15 && behind[1]>-.35,`${behind[1]} H at one H behind the crest, ${at}`); }
  }
  // The foot runs out into the flat water, or the sun's glitter ends there in a line: no bend at its end, in waves that have not begun to
  // break too, and where no lip falls it takes its time from 15 to 5 deg also after the break.
  for (const P of [0,.2,.4,.45,.7,1]) for (let age=-6;age<=2.5;age+=.25) {
    const pts=Array.from({length:201},(_,i)=>waveOutline(.6+.4*i/200,age,P)), slope=i=>Math.atan2(pts[i-1][1]-pts[i][1],pts[i][0]-pts[i-1][0])*180/Math.PI;
    if (age<=.5) assert.ok(Math.abs(slope(200))<1.5,`the foot arrives at ${slope(200).toFixed(1)} deg, P ${P}, age ${age}`);
    if (P===0 && age>=.5) { const from=deg=>{ let i=200; while (slope(i)<deg) i--; return pts[i][0]; }; assert.ok(from(5)-from(15)>.7,`the foot runs out within ${(from(5)-from(15)).toFixed(2)} H at age ${age}`); }
  }
  for (const P of [.45,.6,.8,1]) {
    // Where the wave throws, the tube stands open when the lip lands: an oval, its back always bending, no straight piece, no radius
    // under .28 of its width. Ahead of s .73 the floor turns into the place where the lip goes in.
    const wide=.295+.227*(P-.45), pts=[]; for (let s=outlineAtS.under;s<=.73;s+=.0005) pts.push(waveOutline(s,1,P));
    let run=0, dir=null;
    for (let i=1;i<pts.length;i++) {
      const [dx,dy]=[pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]], now=Math.atan2(dy,dx), step=Math.hypot(dx,dy);
      if (dir===null) dir=now;
      assert.ok(i<2 || turn(Math.atan2(pts[i-1][1]-pts[i-2][1],pts[i-1][0]-pts[i-2][0]),now)<step/(.28*wide)+1e-3,`a corner in the tube at P ${P}, ${pts[i]}`);
      run+=step; if (Math.abs(turn(dir,now))>3*Math.PI/180) { run=0; dir=now; }
      if (pts[i][1]>-.85) assert.ok(run<.15,`${run.toFixed(2)} H of straight wall at P ${P}, ${pts[i]}`);
    }
    const ring=[]; for (let s=.36;s<=.9;s+=.001) { const q=waveOutline(s,1,P); ring.push(q); if (s>.66 && q[0]>=lipSpan(P)) break; }
    const area=Math.abs(ring.reduce((sum,q,i)=>{ const n=ring[(i+1)%ring.length]; return sum+q[0]*n[1]-n[0]*q[1]; },0))/2;
    assert.ok(area>=1.6*wide*wide && area<=1.95*wide*wide,`the tube holds ${area.toFixed(2)} H2 at P ${P}`);
  }
  // Its rows lie in order and close at both ends, its ends lie where the sea takes over, and the shader reads the same table
  for (const fine of [true,false]) for (const close of sweptClose) {
    const q=Array.from({length:sweptRows(fine)+1},(_,i)=>sweptAt(i/sweptRows(fine),close));
    assert.ok(q.every((v,i)=>!i || v>q[i-1]) && q[0]===0 && Math.abs(q.at(-1)-1)<1e-9,'rows out of order');
  }
  near(waveNet.rest(0),-2,.01); near(waveNet.rest(1),3,.02);
  for (let i=1;i<=200;i++) assert.ok(waveNet.rest(i/200)>waveNet.rest((i-1)/200),'the places at rest are out of order');
}
// The face develops as its age passes 1.5 to 2.55 (unfolded()), over at least 4 m of water wherever the age moves fast
{
  for (const T of [8,12,16]) for (const face of [.8,1.5,2.5,4]) for (const depth of [3,6,10]) {
    const omega=2*Math.PI/T; let k=omega*omega/9.81; for (let i=0;i<40;i++) k=omega*omega/(9.81*Math.tanh(k*depth));
  }
}
// Every wave is drawn from one outline (gpu/outline.js): a round summit, a back longer than the front, and ahead of the face only downhill
{
  const {outline:curve}=page, outline=(...a)=>{ const [x,y]=curve(...a); return {x,y}; }, N=800;
  for (const P of [0,.4,.45,1]) for (const age of [-2.5,-1.8,-1,-.5,-.2]) {
    const line=Array.from({length:N+1},(_,i)=>outline(i/N,age,P)), top=line.reduce((m,q,i)=>q.y>line[m].y ? i : m,0), summit=line[top];
    const down=d=>{ let i=top; while (i>0 && line[i].x>summit.x-d) i--; return summit.y-line[i].y; };
    assert.ok(down(.5)>.03 && down(.5)<.09 && down(1)>.14 && down(1)<.27,`age ${age}, hardness ${P}: ${down(.5).toFixed(3)} and ${down(1).toFixed(3)} H behind the crest`);
    for (let i=top;i<N;i++) assert.ok(line[i+1].y<line[i].y+2e-3,`a hill ahead of the face at ${line[i].x.toFixed(2)} H, age ${age}, hardness ${P}`);
  }
  // The table unfolded() reads: every row reaches from the trough to the crest
  const {data,width,height}=page.bakeHeight(), value=h=>2**((h>>10&31)-15)*(1+(h&1023)/1024), blocks=height/64;
  for (let r=0;r<height;r++) {
    let top=0; for (let c=0;c<width;c++) top=Math.max(top,value(data[4*(r*width+c)]));
    assert.ok(top<1.001 && top>.999,`row ${r%64} of block ${Math.floor(r/64)} of ${blocks} reaches ${top.toFixed(3)}`);
  }
}
// The columns of the sea (seaLanes()): in order, and under 16 pixels of the screen apart on every wave in view, under 20 in the far grid, from close by and
// from the beach, on a phone and on a computer with two pixels to each of the page
{
  const unit=v=>{ const l=Math.hypot(...v); return v.map(x=>x/l); }, cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], named=([x,y,z])=>({x,y,z});
  const seen=(eye,look,lens,w,h)=>{ const ahead=unit(look.map((v,i)=>v-eye[i])), right=unit(cross(ahead,[0,1,0])), tanY=Math.tan(lens*Math.PI/360); return {eye:named(eye),right:named(right),up:named(cross(right,ahead)),ahead:named(ahead),tanY,tanX:tanY*w/h,focal:.5*h/tanY}; };
  for (const [grids,w,h] of [[seaGrids.phone,780,1688],[seaGrids.fine,2880,1800]]) for (const high of [1,2.5]) for (const way of [-1,1]) for (const skew of [0,.3]) {
    const lines=[21,-29,-84,-139].flatMap(z=>[[z,skew,high],[z+1.5*high,skew,high]]);
    for (const [eye,look,lens,grid] of [[[3*way,1.6,-16],[0,.9,-29],34,0],[[9.4*way,1.25,-24],[-way,1,-28.6],46,0],[[6*way,2.2,16],[0,1,-29],18,0],[[6*way,2.2,16],[0,1,-29],18,1],[[20*way,14,40],[0,0,-29],50,1]]) {
      const camera=seen(eye,look,lens,w,h), {place,edge}=seaLanes(camera,lines,grids[grid][0]), name=`${w}x${h}, eye ${eye}, face ${high}`;
      assert.ok(place.length===2*laneKnots+4 && place.every(Number.isFinite) && edge<(grid ? 20 : 16),`columns ${edge.toFixed(1)} pixels wide: ${name}`);
      for (let k=0;k<laneKnots;k++) {
        const a=place[2*k], m=place[2*k+1], b=place[2*k+2], n=place[2*k+3];
        assert.ok(b>a && m>0 && m<=3.01*(b-a) && n<=3.01*(b-a),`columns out of order at ${a.toFixed(1)} m: ${name}`);
      }
    }
  }
}
// The rows that gather on a wave (onCrest()): in order, closest on its face, at their rim five times as far apart as at rest, and at rest where the gathering ends
for (const w of [.25,.65,2,5,10]) for (const reach of [8,rowReach]) {
  const share=Math.min(w,.5*reach), a=Math.asinh(reach/share)/reach, moved=q=>share*Math.sinh(a*q), rate=q=>share*a*Math.cosh(a*q);
  assert.ok(Math.abs(moved(reach)-reach)<1e-9 && Math.abs(moved(-reach)+reach)<1e-9,'the gathered rows do not join the rows at rest');
  for (let q=-reach;q<=reach;q+=.05) assert.ok(rate(q)>0 && rate(q)<5.2 && rate(0)<=rate(q),`rows ${rate(q).toFixed(2)} times as far apart ${q.toFixed(1)} m from the middle, ${w} m`);
}
assert.ok(rowMiddle>.1 && rowMiddle<.6 && surfRows.wide>=40);
// The face stands up before it throws as in photos: 45 degrees .74 of the throw's time before, 60 at .35, 75 at .145, upright at 0,
// and only its top: farther down it never stands upright then
{
  const steep=(age,P,from=0,to=1)=>{ let most=0; for (let s=outlineAtS.crest;s<.8;s+=.002) { const a=waveOutline(s,age,P), b=waveOutline(s+.002,age,P);
    if (-a[1]>=from && -a[1]<=to) most=Math.max(most,Math.atan2(a[1]-b[1],b[0]-a[0])*180/Math.PI); } return most; };
  // A wave without a lip starts the same way and never stands upright. The tank's weakest waves give its slope .2 and .4 H below the top; the
  // bounds for its steepest place are the outline's own, not measured.
  for (const [P,angle] of [[.14,58],[.31,67],[.40,74]]) assert.ok(Math.abs(steep(0,P,.19,.21)-angle)<6,`${steep(0,P,.19,.21).toFixed(0)} degrees .2 H below the top of a wave without a lip, P ${P}, computed ${angle}`);
  for (const [P,angle] of [[.14,38],[.31,45],[.40,49]]) assert.ok(Math.abs(steep(0,P,.39,.41)-angle)<7,`${steep(0,P,.39,.41).toFixed(0)} degrees .4 H below the top of a wave without a lip, P ${P}, computed ${angle}`);
  for (const P of [0,.2,.3,.4]) assert.ok(Math.abs(steep(-.74,P)-45)<14 && steep(0,P)>50 && steep(0,P)<82,`a wave without a lip stands at ${steep(0,P).toFixed(0)} degrees, P ${P}`);
  for (const P of [.45,.6,.8,1]) {
    for (const [age,angle] of [[-.74,45],[-.35,60],[-.145,75],[0,90]]) assert.ok(Math.abs(steep(age,P)-angle)<14,`${steep(age,P).toFixed(0)} degrees at ${age}, in photos ${angle}`);
// Farther down it lies back as in the computed wave that throws farthest: 76 degrees .4 H below the top, 55 at .6, 33 at .8
    if (P===1) for (const [down,angle] of [[.4,76],[.6,55],[.8,33]]) assert.ok(Math.abs(steep(0,P,down,down+.03)-angle)<8,`${steep(0,P,down,down+.03).toFixed(0)} degrees ${down} H below the top of a face about to throw, computed ${angle}`);
  }
}
// The scene is drawn from web/gpu/shaders.json, translated from this GLSL
{
  const {readFileSync}=require('node:fs'), {createHash}=require('node:crypto'), web=require('node:path').join(__dirname,'../web/');
  const uncommented=s=>s.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,'');
  const text=uncommented(['ocean.js','shore.js'].map(f=>readFileSync(web+f,'utf8')).join('')).replace(/\s*\n/g,'\n');
  const parts=[...text.match(/`(?:[^`\\]|\\.)*`/gs).filter(t=>/\b(?:uniform|varying|vec[234]|float)\b/.test(t)),...text.match(/^const [^\n]*(?:\n[ \t}\])][^\n]*)*/gm)];
  assert.equal(JSON.parse(readFileSync(web+'gpu/shaders.json','utf8')).source,createHash('sha256').update(uncommented(parts.join('\n')).replace(/\s/g,'')).digest('hex').slice(0,16),
    'A shader changed: run research/lab/gpu/wgsl.py');
}
// The lip's pictures (gpu/lip.js) are full floats read cell by cell
{
  const {readFileSync}=require('node:fs'), path=require('node:path');
  const wgsl=readFileSync(path.join(__dirname,'../research/lab/gpu/wgsl.py'),'utf8'), ocean=readFileSync(path.join(__dirname,'../web/ocean.js'),'utf8');
  const depths=new Set(/DEPTHS = \{([^}]*)\}/.exec(wgsl)[1].match(/"\w+"/g).map(s=>s.slice(1,-1)));
  for (const name of new Set([...ocean.matchAll(/texelFetch\((lip\w+),/g)].map(m=>m[1])))
    assert.ok(depths.has(name),name+' is read cell by cell: add it to DEPTHS in research/lab/gpu/wgsl.py');
}
// What a graphics card without a shader cache has to compile
{
  const {wgsl}=require('../web/gpu/renderer.js'), {parts,programs}=JSON.parse(fs.readFileSync(path.join(__dirname,'../web/gpu/shaders.json'),'utf8'));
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
    const {loop,twice}=inlined(wgsl(parts,program[stage]));
    assert.ok(twice<=1,`${key} ${stage}: the wave ${twice} times in one loop`);
    assert.ok(loop<=63000,`${key} ${stage}: ${Math.round(loop/1000)} K in one loop`);
  }
}
console.log('Ocean checks passed');
