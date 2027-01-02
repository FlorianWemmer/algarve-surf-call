import {softly} from './surfer.js';
import {atmosphere, landLight, maxCrew} from './ocean.js';
// Behind the beach: the way of a surfer from the car into the water and back, and the cars, streets, lamps and trees he passes,
// all by the clock of the scene. Positions come from engine/access.py.

// A way with rounded corners, looked up by the metres covered. yaw 0 looks towards +z.
function trackWay(points,radius) {
  const path=[points[0]], step=.5;
  for (let i=1;i<points.length-1;i++) {
    const [a,b,c]=[points[i-1],points[i],points[i+1]], before=Math.hypot(a.x-b.x,a.z-b.z), after=Math.hypot(c.x-b.x,c.z-b.z);
    if (before<.05 || after<.05) continue;
    const u=Math.min(radius,.48*before)/before, v=Math.min(radius,.48*after)/after;
    for (let j=0;j<=6;j++) {
      const t=j/6, s=1-t;
      path.push({x:b.x+s*s*u*(a.x-b.x)+t*t*v*(c.x-b.x),z:b.z+s*s*u*(a.z-b.z)+t*t*v*(c.z-b.z)});
    }
  }
  path.push(points.at(-1));
  const places=[path[0]];
  let rest=0;
  for (let i=1;i<path.length;i++) {
    const a=path[i-1], b=path[i], length=Math.hypot(b.x-a.x,b.z-a.z);
    let at=step-rest;
    for (;at<=length;at+=step) places.push({x:a.x+(b.x-a.x)*at/length,z:a.z+(b.z-a.z)*at/length});
    rest=length-at+step;
  }
  const length=step*(places.length-1)+rest;
  if (rest>1e-6 || places.length<2) places.push(path.at(-1));
  const point=s=>{
    const t=Math.min(length,Math.max(0,s))/step, i=Math.min(places.length-2,Math.floor(t)), a=places[i], b=places[i+1];
    const span=i===places.length-2 && rest>1e-6 ? rest/step : 1, u=Math.min(1,(t-i)/span);
    return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u};
  };
  return {length,point,at(s,side=0) {
    const p=point(s), a=point(s-.9), b=point(s+.9), dx=b.x-a.x, dz=b.z-a.z, d=Math.hypot(dx,dz)||1;
    // Two who meet pass on the right, and use the middle at both ends.
    const shift=side*Math.min(1,s/9,(length-s)/9);
    return {x:p.x-shift*dz/d,z:p.z+shift*dx/d,yaw:Math.atan2(dx,dz)};
  }};
}
// From rest to rest over a distance: the seconds it takes and the metres after t seconds.
const strideTime=(metres,speed,ramp)=>metres<speed*ramp ? 2*Math.sqrt(metres*ramp/speed) : metres/speed+ramp;
function metresAfter(t,metres,speed,ramp) {
  const end=strideTime(metres,speed,ramp);
  if (t<=0) return 0;
  if (t>=end) return metres;
  const most=Math.min(ramp,end/2), rate=speed/ramp;
  if (t<most) return .5*rate*t*t;
  if (t>end-most) return metres-.5*rate*(end-t)**2;
  return .5*rate*most*most+speed*(t-most);
}

// How a car that keeps `speed` on the straight takes a way: no more than 2 m/s² across in a bend, braking at `down` m/s²
// and speeding up at `up` m/s². Measured in metres at full speed (speed times the seconds), so that cars in a row keep
// their gaps in time and slow down where the car ahead did.
function paceWay(way,speed,{back=false,rest=false,up=1.2,down=2}={}) {
  const n=Math.max(1,Math.ceil(way.length/2)), step=way.length/n, v=new Float32Array(n+1), u=new Float32Array(n+1), reach=Math.max(1,Math.round(4/step));
  const points=Array.from({length:n+1},(_,i)=>{ const {x,z}=way.point(back ? way.length-i*step : i*step); return {x:Math.fround(x),z:Math.fround(z)}; });
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  // The bend from the circle through the points 4 m before and after.
  points.forEach((b,i)=>{
    const a=points[Math.max(0,i-reach)], c=points[Math.min(n,i+reach)];
    const area=Math.abs((b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z))/2, radius=area>1e-6 ? gap(a,b)*gap(c,b)*gap(a,c)/(4*area) : Infinity;
    v[i]=Math.min(speed,Math.sqrt(2*radius));
  });
  if (rest) v[0]=v[n]=0;
  for (let i=1;i<=n;i++) v[i]=Math.min(v[i],Math.sqrt(v[i-1]**2+2*up*step));
  for (let i=n;i--;) v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*down*step));
  // From rest to rest within one step: half of it speeding up, half braking.
  for (let i=1;i<=n;i++) u[i]=u[i-1]+speed*(v[i-1]+v[i]>1e-4 ? 2*step/(v[i-1]+v[i]) : Math.sqrt(2*step/up)+Math.sqrt(2*step/down));
  return {total:u[n],
    braking:s=>{ const i=Math.min(n-1,Math.max(0,Math.floor(s/step))); return v[i+1]<v[i]-.02*step; },
    cruise:s=>{ const t=Math.min(n,Math.max(0,s/step)), i=Math.min(n-1,Math.floor(t)); return u[i]+(u[i+1]-u[i])*(t-i); },
    metres:m=>{
      if (m<=0) return 0;
      if (m>=u[n]) return way.length;
      let lo=0, hi=n;
      while (hi-lo>1) { const mid=(lo+hi)>>1; if (u[mid]<=m) lo=mid; else hi=mid; }
      const t=(m-u[lo])/speed, a=v[lo], rate=(v[lo+1]**2-a*a)/(2*step);
      if (a+v[lo+1]<=1e-4) return (lo+Math.min(1,(m-u[lo])/(u[lo+1]-u[lo])))*step;
      return (lo+Math.min(1,Math.max(0,a*t+.5*rate*t*t)/step))*step;
    }};
}

// The stages of one round, in order. The long ones are walked or paddled, the others have a fixed length.
const visitStages=['drive','alight','change','unload','walk','look','leash','wade','mount','out','sit','in','dismount','leave','load','undress','rest','board','away','gone'];
const fixedStages={alight:6,change:36,unload:4,look:26,leash:7,mount:2.4,dismount:2.4,load:4,undress:30,rest:40,board:6,gone:12};
const openings=[['look',.3],['in',.72],['change',.12],['sit',.3],['leave',.35],['out',.5],['rest',.25],['sit',.7]];

// Give some of the surfers a car, a way to the water and a turn. `level` is the ground above the water in
// the frame of the scene, `bend` the curve of the coast that the water adds to every z.
function planTrips(route,{access,offset,lateral,level,bend,laneDepth}) {
  const visitors=route.bases.filter(b=>b.visitor), regulars=visitors.filter(b=>!b.extra), lanes=route.lanes;
  const pairs=visitors.filter(b=>b.extra).map((b,n)=>[regulars[n],b]);
  route.crew=[];
  // Nobody sits in the seat of somebody who can not get there.
  const vacate=()=>{
    for (const peak of [route,...route.others]) for (let j=peak.bases.length;j--;) if (peak.bases[j].extra && !peak.bases[j].trip) peak.bases.splice(j,1);
    route.bases.forEach((b,i)=>b.i=i);
  };
  if (!access?.walk || !lanes.length || !pairs.length) return vacate();
  const place=([x,q])=>({x:x-lateral,z:-29-q+offset});
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), wet=(lane,at)=>({x:lane.x,z:-laneDepth+at-bend(lane.x)});
  const dry=(a,b)=>{
    for (let s=3;s<gap(a,b);s+=3) if (!(level(a.x+(b.x-a.x)*s/gap(a,b),a.z+(b.z-a.z)*s/gap(a,b))>.2)) return false;
    return true;
  };
  // Down the path to the sand, or off it some bends earlier, then along dry sand to the way into the water.
  function beachWalk(lane) {
    const path=access.walk.map(place), length=way=>way.reduce((sum,p,i)=>i ? sum+gap(p,way[i-1]) : 0,0);
    let best=null;
    for (let n=path.length;n>Math.max(1,path.length-6);n--) {
      if (!(level(path[n-1].x,path[n-1].z)>.5)) continue;
      const way=along(path.slice(0,n),lane);
      if (way && (!best || length(way)<length(best)-15)) best=way;
    }
    return best;
  }
  function along(way,lane) {
    const from=way.at(-1), to=wet(lane,lane.landing), steps=Math.ceil(gap(from,to)/9);
    const sand=(x,z)=>{ const h=level(x,z); return h>.45 && h<5.5 && Math.abs(level(x,z+2)-h)<1.1 && Math.abs(level(x+2,z)-h)<1.1; };
    let shift=0;
    for (let i=1;i<steps;i++) {
      const x=from.x+(to.x-from.x)*i/steps, z=from.z+(to.z-from.z)*i/steps;
      let found=null;
      for (let j=0;j<=60 && found===null;j++) found=[shift+2*j,shift-2*j].find(d=>sand(x,z+d)) ?? null;
      if (found===null) return null;
      const next={x,z:z+found};
      if (!dry(way.at(-1),next)) return null;
      shift=found;
      way.push(next);
    }
    way.push(to);
    return dry(way.at(-2),to) ? way : null;
  }
  const ways=[lanes[0],lanes.at(-1)].map(lane=>({lane,way:beachWalk(lane)})).filter(w=>w.way);
  if (!ways.length) return vacate();
  const road=access.drive.map(place), taken=[];
  function parking([right,out,given],kind) {
    const stall=place([right,out]), {x,z}=stall, last=road.at(-1);
    const ahead=(last.x-x)*Math.sin(given)+(last.z-z)*Math.cos(given)>0, yaw=given+(ahead ? Math.PI : 0), f={x:Math.sin(yaw),z:Math.cos(yaw)};
    // The last point of the road can lie right behind the stall already.
    const entry={x:x-8*f.x,z:z-8*f.z}, lane=road.length>1 && gap(entry,last)<3 ? road.slice(0,-1) : road, end=lane.at(-1), d=gap(entry,end)||1;
    const back={x:entry.x+7*((entry.x-end.x)/d),z:entry.z+7*((entry.z-end.z)/d)};
    const arrive=trackWay([...lane,entry,stall],5), reverse=trackWay([stall,entry,back],5), depart=trackWay([back,entry,...lane.slice().reverse()],4);
    const slowly=way=>paceWay(way,8.5,{rest:true,up:1.1,down:1.5});
    return {stall:{...stall,yaw,kind},f,arrive,reverse,depart,paced:{arrive:slowly(arrive),depart:slowly(depart)},
      swept:[...sweep(arrive,kind,1.3,arrive.length-60),...sweep(reverse,kind),...sweep(depart,kind,1.3,0,60)]};
  }
  let next=0;
  for (const [n,pair] of pairs.entries()) {
    let spot=null;
    while (!spot && next<(access.lot ?? access.own)) {
      const found=parking(access.stalls[next++],ownKind(n));
      if (taken.every(o=>!found.swept.some(p=>boxesTouch(p,o.stall)) && !o.swept.some(p=>boxesTouch(p,found.stall)))) spot=found;
    }
    if (!spot) break;
    taken.push(spot);
    const {stall:{x,z,yaw},f,arrive,reverse,depart,paced,swept}=spot;
    const enter=ways[0], exit=ways.at(-1), start=Math.min(enter.way.length-1,1), walking=1.32+.1*Math.sin(2.4*n);
    for (const [mate,base] of pair.entries()) {
      const hand=mate ? -1 : 1, beside=(forth,left)=>({x:x+forth*f.x+left*hand*f.z,z:z+forth*f.z-left*hand*f.x}), gear=beside(-3.5,.55);
      const near=lane=>({...lane,x:lane.x+(mate ? 1.6 : 0)}), into=near(enter.lane), from=near(exit.lane);
      const walk=trackWay([gear,...enter.way.slice(start,-1),wet(into,into.landing)],3), wade=trackWay([wet(into,into.landing),wet(into,into.distance)],1);
      const leave=trackWay([wet(from,from.distance),wet(from,from.landing),...exit.way.slice(start,-1).reverse(),gear],3);
      const far=Math.max(laneDepth-4,-base.z+7), swim=({x,distance})=>
        [{x,z:-laneDepth+distance},{x,z:-far},...Math.abs(x-base.x)>6 ? [{x:base.x+4*Math.sign(x-base.x),z:-far}] : [],{x:base.x,z:base.z}];
      const out=trackWay(swim(into),7), home=trackWay(swim(from).reverse(),7), paddling=1.35+.12*Math.sin(5.1*base.i);
      base.trip={n,mate,hand,base,stall:{x,z,yaw},swept,arrive,reverse,depart,paced,walk,wade,leave,out,home,gear,round:trackWay([beside(.35,1.45),beside(-2.3,1.5),gear],1),walking,paddling,
        spans:{...fixedStages,look:fixedStages.look+24*hashed(n+.4),rest:fixedStages.rest+30*hashed(n+.6),
          drive:paced.arrive.total/8.5,walk:strideTime(walk.length,walking,1.6),wade:strideTime(wade.length,.75,1),
          out:strideTime(out.length,paddling,2),in:strideTime(home.length,paddling,2),leave:strideTime(leave.length,walking,1.6),
          away:strideTime(reverse.length,2,1.2)+1.2+paced.depart.total/8.5}};
      route.crew.push(base);
    }
    const [a,b]=pair.map(p=>p.trip.spans);
    for (const name of ['walk','wade','leave']) a[name]=b[name]=Math.max(a[name],b[name]);
  }
  vacate();
  // Everybody needs the same time for a round: who has a short way sits longer.
  const moving=trip=>Object.values(trip.spans).reduce((a,b)=>a+b,0);
  const cycle=Math.ceil(1.5*Math.max(...route.crew.map(b=>moving(b.trip))));
  for (const {trip} of route.crew) {
    trip.spans.sit=cycle-moving(trip);
    trip.cycle=cycle;
    trip.starts={};
    let at=0;
    for (const name of visitStages) { trip.starts[name]=at; at+=trip.spans[name]; }
    const [name,share]=openings[trip.n%openings.length];
    trip.lead=trip.starts[name]+share*trip.spans[name];
  }
  // Two cars that would meet in the car park come a little earlier or later.
  const drivers=route.crew.map(b=>b.trip).filter(t=>!t.mate);
  for (const [n,trip] of drivers.entries()) {
    const others=drivers.slice(0,n), wanted=trip.lead;
    const meets=()=>['drive','away'].some(name=>{
      // At most 3 m between two looks, less than a car is long.
      for (let t=0;t<trip.spans[name];t+=.35) {
        const clock=trip.starts[name]+t-trip.lead, {car}=tripAt(trip,clock);
        if (car && others.some(o=>{ const other=tripAt(o,clock).car; return other?.moving && boxesTouch(car,other,.5); })) return true;
      }
      return false;
    });
    for (let j=1;j<=40 && meets();j++) trip.lead=wanted+6*Math.ceil(j/2)*(j%2 ? 1 : -1);
    for (const {trip:other} of route.crew) if (other.n===trip.n) other.lead=trip.lead;
  }
}
const roundTime=(trip,clock)=>{ const t=clock+trip.lead; return t-trip.cycle*Math.floor(t/trip.cycle); };
function stays(base,from,to) {
  if (!base.trip) return true;
  const {starts,spans}=base.trip, t=roundTime(base.trip,from)-starts.sit;
  return t>4 && t+to-from<spans.sit-4;
}
// Where somebody and the car are at this moment, in metres in the scene on land and in the frame of the water grid from the
// first stroke to the last. `dress` runs from the clothes to the closed suit, `carry` from the roof of the car to under the
// arm, `free` is how far the paddler can dive on his own.
// The last moment is kept: the street and the surfer ask for the same one in every picture.
function tripAt(trip,clock) {
  const t=roundTime(trip,clock);
  if (trip.last?.t!==t) trip.last={t,...momentOf(trip,t)};
  return trip.last;
}
function momentOf(trip,t) {
  const {spans,starts,stall,hand,base}=trip, name=visitStages.findLast(k=>t>=starts[k]), u=t-starts[name], length=spans[name];
  const ease=(a,b)=>softly(u,a,b), car={...stall,kind:ownKind(trip.n),roll:0,gate:0,moving:false,kept:trip.parked??={}};
  const person={u,walked:0,stride:0,dress:1,carry:1,...trip.gear,yaw:stall.yaw};
  const foot=(way,speed,side=1.1+.6*hand)=>{
    const s=metresAfter(u,way.length,speed,1.6), end=strideTime(way.length,speed,1.6);
    Object.assign(person,way.at(s,side),{walked:s,stride:Math.min(ease(0,1.4),1-ease(end-1.4,end))});
  };
  const swim=(way,own)=>Object.assign(person,way.at(metresAfter(u,way.length,trip.paddling,2)),{water:true,effort:Math.min(ease(0,2),1-ease(length-2,length)),...own});
  const float=(at,own)=>Object.assign(person,at,{water:true,...own});
  const atCar=(free,own)=>Object.assign(person,{dress:free,carry:0,...own});
  switch (name) {
    case 'gone': return {name,car:null,person:null};
    case 'drive': {
      const s=trip.paced.arrive.metres(8.5*u);
      Object.assign(car,trip.arrive.at(s,1.3),{kept:undefined,roll:s,moving:u<length-.2,brake:trip.paced.arrive.braking(s)});
      return {name,car,person:null};
    }
    case 'away': {
      const back=strideTime(trip.reverse.length,2,1.2), reverses=u<back+1.2;
      const s=reverses ? metresAfter(u,trip.reverse.length,2,1.2) : trip.paced.depart.metres(8.5*(u-back-1.2));
      if (reverses) { Object.assign(car,trip.reverse.at(s),{kept:undefined,roll:-s,moving:true,backwards:u<back}); car.yaw+=Math.PI; }
      else Object.assign(car,trip.depart.at(s,1.3),{kept:undefined,roll:s,moving:true,brake:trip.paced.depart.braking(s)});
      return {name,car,person:null};
    }
    case 'alight': case 'board': {
      const out=name==='alight', v=out ? u-1 : spans.board-1-u, {round}=trip;
      if (v<=0) return {name,car,person:null};
      const smooth=(a,b)=>softly(v,a,b), {x,z,yaw}=stall, walked=round.length*smooth(1,5);
      const door=round.point(0), seat={x:x+.45*hand*Math.cos(yaw)+.2*Math.sin(yaw),z:z-.45*hand*Math.sin(yaw)+.2*Math.cos(yaw)}, w=smooth(0,1);
      atCar(0,{...v<1 ? {x:seat.x+(door.x-seat.x)*w,z:seat.z+(door.z-seat.z)*w} : round.point(walked),stoop:1-smooth(.1,1.1),stride:smooth(1,1.8)*(1-smooth(4.2,5)),walked,
        yaw:yaw+hand*Math.PI*(out ? .5+.5*smooth(1,1.8)+.25*smooth(3,3.4)+.75*smooth(4.2,5) : .25*smooth(3,3.4)*(1-smooth(4.2,5))+.5*(1-smooth(.3,1)))});
      car.gate=out ? smooth(4.2,5) : smooth(4,5);
      return {name,car,person};
    }
    case 'change': atCar(u/length,{changing:true}); break;
    case 'undress': atCar(1-u/length,{changing:true}); break;
    case 'unload': atCar(1,{carry:ease(.4,3.2)}); break;
    case 'load': atCar(1,{carry:1-ease(.6,3.4)}); break;
    case 'rest': atCar(0); break;
    case 'walk': foot(trip.walk,trip.walking); break;
    case 'look': case 'leash':
      Object.assign(person,trip.walk.at(trip.walk.length),{kneel:name==='leash' ? ease(.5,1.6)*(1-ease(4.6,5.8)) : 0});
      person.yaw+=turnTo(person.yaw,trip.wade.at(.5).yaw)*(name==='look' ? ease(.2,2) : 1);
      break;
    case 'wade': foot(trip.wade,.75,0); break;
    case 'mount': float(trip.out.at(0),{effort:0,stand:1-ease(0,2.2)}); break;
    case 'out': swim(trip.out,{sit:ease(length-3,length),free:ease(0,1.5)*(1-ease(length-5.5,length-3))}); break;
    case 'sit': float({x:base.x,z:base.z},{sit:1}); break;
    case 'in': swim(trip.home,{sit:1-ease(0,3),free:ease(3,5.5)}); break;
    case 'dismount': float(trip.home.at(trip.home.length),{effort:0,stand:ease(.1,2.4)}); break;
    case 'leave': foot(trip.leave,trip.walking); break;
  }
  if (name in {change:1,undress:1,unload:1,load:1,rest:1}) {
    car.gate=1-(name==='unload' ? ease(2,3.6) : name==='load' ? 1-ease(.2,1.6) : 0);
    const way=name==='unload' ? trip.walk.at(.5).yaw : name==='load' ? trip.leave.at(trip.leave.length-.5).yaw : person.yaw;
    person.yaw+=turnTo(person.yaw,way)*(name==='unload' ? ease(2.6,4) : 1-ease(0,1.2));
    if (name==='rest') person.yaw-=hand*1.25*ease(.5,2.2)*(1-ease(length-2.2,length-.5));
  }
  return {name,car,person};
}
const turnTo=(from,to)=>{ const d=(to-from)%(2*Math.PI); return d>Math.PI ? d-2*Math.PI : d<-Math.PI ? d+2*Math.PI : d; };

// ---------- cars ----------
// In metres: the height of the rack, the axles from the middle, where the windscreen begins, the hinge of the boot above the
// ground and ahead of the tail, and how high the shadow reaches.
const carKinds=[
  {length:4.1,width:1.76,rack:1.57,axle:1.28,screen:.72,hinge:1.40,ahead:.36,shade:1.35},
  {length:4.9,width:1.90,rack:2.05,axle:1.52,screen:1.02,hinge:1.86,ahead:.12,shade:1.85},
  {length:4.55,width:1.82,rack:1.73,axle:1.36,screen:.80,hinge:1.48,ahead:.28,shade:1.35}];
// Whether two cars, or a car and any other box on the ground, come closer than `room`.
function boxesTouch(a,b,room=.3) {
  const dx=b.x-a.x, dz=b.z-a.z, size=p=>p.kind===undefined ? p : carKinds[p.kind];
  if (dx*dx+dz*dz>49) return false;
  const reach=(p,x,z)=>.5*(size(p).length*Math.abs(Math.sin(p.yaw)*x+Math.cos(p.yaw)*z)+size(p).width*Math.abs(Math.cos(p.yaw)*x-Math.sin(p.yaw)*z));
  return [a.yaw,a.yaw+Math.PI/2,b.yaw,b.yaw+Math.PI/2].every(yaw=>{
    const x=Math.sin(yaw), z=Math.cos(yaw);
    return Math.abs(dx*x+dz*z)<reach(a,x,z)+reach(b,x,z)+room;
  });
}
function sweep(way,kind,side=0,from=0,to=way.length) {
  const out=[];
  for (let s=Math.max(0,from);s<=to;s+=1.5) out.push({...way.at(s,side),kind});
  return out;
}
const ownKind=n=>[1,0,2,0,1,2,0,2][n%8];
// How a car stands on the ground: height of the middle, and up or down the slope along and across.
function carStands({x,z,yaw,kind},level) {
  const s=Math.sin(yaw), c=Math.cos(yaw), a=carKinds[kind].axle, b=.75;
  const front=level(x+a*s,z+a*c), rear=level(x-a*s,z-a*c), left=level(x+b*c,z-b*s), right=level(x-b*c,z+b*s);
  return {y:.25*(front+rear+left+right),pitch:Math.atan2(front-rear,2*a),lean:Math.atan2(left-right,2*b)};
}
// The outline of a car from the nose to the tail: place, sill, belt, roof, width and how far the glass leans in.
const carShells=[
  [[2.05,.32,.56,.58,.80,.95],[1.99,.24,.66,.69,.90,.95],[1.72,.20,.76,.80,.97,.93],[1.22,.19,.86,.91,1,.90],[.84,.19,.91,.97,1,.88],[.10,.19,.93,1.40,1,.77],[-.30,.19,.95,1.48,1,.75],
   [-1.05,.19,.98,1.46,1,.75],[-1.62,.20,1.00,1.36,.985,.74],[-1.93,.23,.99,1.03,.96,.86],[-2.02,.30,.80,.86,.93,.92],[-2.05,.38,.62,.66,.88,.93]],
  [[2.45,.34,.62,.66,.84,.95],[2.39,.25,.80,.85,.92,.95],[2.12,.21,.98,1.03,.98,.92],[1.72,.21,1.06,1.12,1,.90],[1.02,.21,1.10,1.80,1,.83],[.66,.21,1.10,1.95,1,.82],
   [-2.05,.21,1.10,1.95,1,.82],[-2.34,.23,1.09,1.88,.985,.82],[-2.43,.30,1.04,1.60,.965,.86],[-2.45,.40,.80,1.10,.94,.95]],
  [[2.275,.34,.60,.63,.80,.95],[2.21,.26,.74,.78,.90,.95],[1.95,.22,.87,.92,.97,.93],[1.36,.21,.95,1.01,1,.90],[.92,.21,.99,1.06,1,.88],[.22,.21,1.01,1.54,1,.78],[-.15,.21,1.02,1.64,1,.76],
   [-1.55,.21,1.05,1.61,1,.76],[-1.98,.23,1.06,1.42,.985,.76],[-2.20,.27,1.02,1.08,.96,.88],[-2.26,.34,.82,.90,.93,.92],[-2.275,.42,.66,.70,.89,.93]]];
// More rows between the given ones, on a curve that never swings past them.
function smoothRows(rows,axle) {
  const slope=(a,b,j)=>(b[j]-a[j])/(b[0]-a[0]), out=[], end=rows.length-1;
  const lean=(i,j)=>{
    if (!i || i===end) return slope(rows[i ? end-1 : 0],rows[i || 1],j);
    const a=slope(rows[i-1],rows[i],j), b=slope(rows[i],rows[i+1],j);
    return a*b>0 ? 2*a*b/(a+b) : 0;
  };
  // Spend the extra sections at the wheel arches. The ends of the arc turn
  // down into the sill, so keep a pair of close sections at each end.
  const cuts=[];
  for (const z of [-axle,axle]) for (const d of [-.38,-.36,-.31,-.18,0,.18,.31,.36,.38]) cuts.push(z+d);
  for (let i=0;i<end;i++) {
    const z=rows[i][0], span=z-rows[i+1][0];
    if (!cuts.some(at=>Math.abs(z-at)<.005)) cuts.push(z);
    if (span>.65 && !cuts.some(at=>Math.abs(z-span/2-at)<.32)) cuts.push(z-span/2);
  }
  let i=0;
  for (const z of cuts.sort((a,b)=>b-a)) {
    while(z<rows[i+1][0]) i++;
    const a=rows[i], b=rows[i+1], h=b[0]-a[0], u=(z-a[0])/h, v=1-u;
    out.push(a.map((p,j)=>j ? v*v*(1+2*u)*p+u*u*(3-2*u)*b[j]+h*u*v*(v*lean(i,j)-u*lean(i+1,j)) : p+h*u));
  }
  return [...out,rows.at(-1)];
}
function geometryOf(T,attributes,faces) {
  const g=new T.BufferGeometry();
  for (const [name,[list,size]] of Object.entries(attributes)) g.setAttribute(name,new T.Float32BufferAttribute(list,size));
  if (faces) g.setIndex(faces);
  return g;
}
function carShape(T,kind) {
  const {width,axle,rack,screen}=carKinds[kind], xyz=[], zone=[], tall=[], faces=[], half=width/2;
  const put=(x,y,z,v,h)=>{ xyz.push(x,y,z); zone.push(v); tall.push(h); return zone.length-1; };
  const rings=smoothRows(carShells[kind],axle).map(([z,sill,belt,top,wide,lean])=>{
    const w=half*wide, t=w*lean, crown=Math.min(.09,.65*(top-belt)), pane=.5*(belt+top-crown);
    // Recess the underbody behind the inner sidewall. Leave the hubs and
    // tread visible through the arch even when viewed from below the axle.
    const d=Math.abs(Math.abs(z)-axle), lip=d<.37 ? .31+Math.sqrt(Math.max(0,.36**2-d*d)) : sill;
    const side=[[0,sill,-1],[w-.23,sill,-1],[w-.22,lip+.006,-1],[w-.01,lip+.012,-.9],[w+.012,lip+.045,-.8],
      [w,.5*(lip+belt),-.4],[1.004*w,belt-.10,-.12],[.985*w,belt,0],
      [.5*(.985*w+t+.03)+.012,pane,.43],[t+.03,top-crown,.86],[t-.015,top-.44*crown,.93],[t-.09,top-.11*crown,.97],[.5*t,top+.012,1],[0,top+.02,1]];
    return [...side,...side.slice(1,-1).reverse().map(([x,y,v])=>[-x,y,v])].map(([x,y,v])=>put(x,y,z,v,top-belt));
  });
  const n=rings[0].length, tail=rings.at(-1);
  rings.slice(1).forEach((ring,i)=>ring.forEach((_,j)=>{
    const k=(j+1)%n, a=rings[i];
    faces.push(a[j],ring[j],a[k],a[k],ring[j],ring[k]);
  }));
  for (let j=1;j<n-1;j++) faces.push(rings[0][0],rings[0][j],rings[0][j+1]);
  for (let j=1;j<n-1;j++) faces.push(tail[0],tail[j+1],tail[j]);
  for (const z of [axle,-axle]) for (const side of [-1,1]) {
    const from=zone.length, m=14, out=side*(half+.012), inside=side*(half-.2);
    put(out-.02*side,.31,z,5,z);
    for (const [x,r] of [[out-.02*side,.20],[out,.285],[out-.03*side,.31],[inside,.31]]) for (let j=0;j<m;j++) put(x,.31+r*Math.cos(2*Math.PI*j/m),z+r*Math.sin(2*Math.PI*j/m),5,z);
    for (let j=0;j<m;j++) {
      const k=(j+1)%m, tri=(a,b,c)=>faces.push(from+a,...side>0 ? [from+b,from+c] : [from+c,from+b]);
      tri(0,1+j,1+k);
      for (let r=0;r<3;r++) { const a=1+r*m; tri(a+j,a+m+j,a+k); tri(a+k,a+m+j,a+m+k); }
    }
  }
  const [front,,belt,,,lean]=carShells[kind].find(r=>r[3]-r[2]>.3);
  const add=(shape,x,y,z,v)=>{
    const from=zone.length, p=shape.attributes.position;
    for (let i=0;i<p.count;i++) put(p.getX(i)+x,p.getY(i)+y,p.getZ(i)+z,v,0);
    for (const i of shape.index.array) faces.push(from+i);
  };
  for (const side of [-1,1]) {
    add(new T.SphereGeometry(1,8,5).scale(.115,.08,.065),side*(half+.09),belt+.09,front+.33,2);
    add(new T.BoxGeometry(.10,.03,.04),side*(half-.02),belt+.05,front+.33,3);
    for (const z of [screen-.96,screen-1.92]) {
      add(new T.BoxGeometry(.048,.034,.17),side*half,kind===1 ? 1.04 : .84,z,2);
    }
    add(new T.BoxGeometry(.065,.075,2*axle-.78),side*(half-.01),.24,0,3);
    if (kind===2) add(new T.BoxGeometry(.048,.065,1.4).rotateX(-.02),side*.54,1.64,-.84,3);
  }
  // Pressed ribs on the van roof between the rain gutters.
  if (kind===1) for (let i=-3;i<=3;i++) add(new T.BoxGeometry(.055,.045,2.64),i*.17,1.959,-.7,2);
  for (const z of kind===1 ? [.35,-1.45] : [-.35,-1.15]) {
    add(new T.BoxGeometry(1.86*half*lean,.028,.055),0,rack-.055,z,3);
    for (const side of [-1,1]) add(new T.BoxGeometry(.05,.09,.09),side*.86*half*lean,rack-.10,z,3);
  }
  const g=geometryOf(T,{position:[xyz,3],zone:[zone,1],tall:[tall,1]},faces);
  g.computeVertexNormals();
  return g;
}
const paints=[[.86,.87,.87],[.86,.87,.87],[.58,.60,.62],[.33,.35,.37],[.12,.125,.135],[.10,.19,.36],[.55,.075,.06],[.70,.66,.56],[.17,.27,.24],[.36,.55,.62]];

function propShape(T,parts) {
  const xyz=[], normals=[], rgb=[], glow=[];
  for (const [shape,colour,lit=0] of parts) {
    const g=shape.index ? shape.toNonIndexed() : shape, p=g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const v of p.array) xyz.push(v);
    for (const v of g.attributes.normal.array) normals.push(v);
    for (let i=0;i<p.count;i++) {
      rgb.push(...typeof colour==='function' ? colour(p.getX(i),p.getY(i),p.getZ(i)) : colour);
      glow.push(lit);
    }
  }
  return geometryOf(T,{position:[xyz,3],normal:[normals,3],pigment:[rgb,3],glow:[glow,1]});
}
const lumpy=(g,amount,scale)=>{
  const p=g.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i), f=1+amount*(Math.sin(scale*x+1.3*y)+Math.sin(scale*1.31*y-z*2.1)+Math.sin(scale*.83*z+2.7*x))/3;
    p.setXYZ(i,f*x,f*y,f*z);
  }
  g.computeVertexNormals();
  return g;
};
function pineShape(T) {
  const leaf=(x,y)=>{ const v=Math.min(1,Math.max(0,(y-3.4)/2.4)); return [.11+.13*v,.17+.15*v,.07+.06*v]; };
  const crown=[[0,4.7,0,1.9,.85],[1.25,4.4,.3,1.25,.7],[-1.1,4.5,.7,1.3,.72],[-.2,4.35,-1.25,1.35,.7],[.6,5.15,-.4,1.2,.62]];
  return propShape(T,[[new T.CylinderGeometry(.10,.17,4.3,6,3).translate(0,2,0),[.30,.23,.18]],
    ...crown.map(([x,y,z,r,h],i)=>[lumpy(new T.IcosahedronGeometry(1,2),.24,5+i).scale(r,h,r).translate(x,y,z),leaf])]);
}
function palmShape(T) {
  const parts=[[new T.CylinderGeometry(.13,.19,6.4,7,5).translate(0,3,0),(x,y)=>{ const ring=.85+.15*Math.sin(9*y); return [.34*ring,.28*ring,.22*ring]; }]];
  for (let i=0;i<15;i++) {
    const lift=.75-.085*i, xyz=[], n=6;
    const at=u=>[2.7*u*Math.cos(.6*lift*(1-u)),6.2+2.2*u*lift-2.1*u*u,.34*Math.sin(Math.PI*Math.min(1,.12+.88*u))];
    for (let j=0;j<n;j++) {
      const [x0,y0,w0]=at(j/n), [x1,y1,w1]=at((j+1)/n);
      for (const s of [-1,1]) {
        const v=[[x0,y0,0],[x1,y1,0],[x0,y0-.5*w0,s*w0],[x1,y1,0],[x1,y1-.5*w1,s*w1],[x0,y0-.5*w0,s*w0]];
        xyz.push(...(s>0 ? v : v.reverse()).flat());
      }
    }
    parts.push([geometryOf(T,{position:[xyz,3]}).rotateY(2.39996*i),i>10 ? [.34,.29,.16] : [.17+.01*(i%4),.26+.012*(i%3),.10]]);
  }
  return propShape(T,parts);
}
const lampShape=T=>propShape(T,[[new T.CylinderGeometry(.045,.08,6.6,6).translate(0,3.3,0),[.46,.48,.49]],
  [new T.CylinderGeometry(.03,.04,1.3,5).rotateZ(Math.PI/2).translate(.6,6.6,0),[.46,.48,.49]],
  [new T.BoxGeometry(.52,.09,.2).translate(1.2,6.58,0),[.36,.38,.40]],[new T.BoxGeometry(.44,.03,.15).translate(1.2,6.52,0),[.85,.85,.80],1]]);

const hashed=n=>{ const x=Math.sin(127.1*n+11.7)*43758.5453; return x-Math.floor(x); };
const mostParked=64, mostMoving=16;

// The head of every fragment shader here: air, sun and the shadow of the land.
const landShader=main=>atmosphere+landLight+`
  uniform vec3 sunDir;
  uniform float directSun;
  varying vec3 point;
`+main;
// The surveyed stalls at Arrifana cover the plateau. The long switchback
// down to the beach has parallel parking on one side and a single clear lane.
function isDescent({half,rows}) {
  return half>=2.2 && half<=2.5 && Math.abs(rows[0].y-rows.at(-1).y)>35;
}
function descentParking(roads,full) {
  const bays=[];
  for(const road of roads) {
    if(!isDescent(road)) continue;
    const {half,rows}=road;
    const downhill=rows[0].y>rows.at(-1).y ? 1 : -1;
    for(let i=4;i<rows.length-4;i+=3) {
      const r=rows[i],near=rows.slice(i-2,i+3);
      if(near.some(q=>!q.ok || q.free<5 || Math.abs(turnTo(r.yaw,q.yaw))>.15)) continue;
      const progress=downhill>0 ? i/rows.length : 1-i/rows.length;
      if(hashed(i+.4)>.20+.35*full+.60*progress) continue;
      // Leave at least 2.8 m clear. The outer wheels sit on the paved shoulder.
      const d=downhill*(half-.58);
      bays.push([r.x+d*r.c,-29-r.z+d*r.t,r.yaw,-i]);
    }
  }
  return bays;
}
// Cars, lamps, trees and the shadows under them and under everybody on land. `settle` puts the standing things of a beach
// in place, `move` drives the rest by the clock.
function streetLife(T,group,{sunDir,directSun,groundDepth,groundVP,sceneTint}) {
  const uniforms={sunDir,directSun,groundDepth,groundVP,sceneTint}, dusk='float dusk=1.-smoothstep(.03,.13,sunDir.y);';
  const mostCars=mostParked+mostMoving+maxCrew;
  const body=shell=>new T.ShaderMaterial({extensions:{derivatives:true},uniforms:{...uniforms,shell:{value:shell}},
    vertexShader:`
      attribute float zone,tall;
      attribute vec4 state;
      varying vec3 point,at,normalAt,axis,tint;
      varying float part,glass;
      varying vec4 mode;
      void main(){
        vec3 p=position, n=normal;
        if (zone>4.) {
          float a=state.x/.31, c=cos(a), s=sin(a);
          vec2 q=p.yz-vec2(.31,tall);
          p.yz=vec2(.31,tall)+vec2(c*q.x-s*q.y,s*q.x+c*q.y);
          n.yz=vec2(c*n.y-s*n.z,s*n.y+c*n.z);
        }
        at=position;normalAt=normal;part=zone;glass=tall;mode=state;tint=instanceColor;
        axis=mat3(instanceMatrix)*n;
        point=(modelMatrix*instanceMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:landShader(`
      uniform vec4 shell;                 // half length, half width, axle, screen base
      varying vec3 at,normalAt,axis,tint;
      varying float part,glass;
      varying vec4 mode;
      float line(float x,float w){ return 1.-smoothstep(w,w+max(.004,fwidth(x)),abs(x)); }
      void main(){
        ${dusk}
        vec3 n=normalize(axis), m=normalize(normalAt), eye=normalize(cameraPosition-point), paint=tint, shine=vec3(0.);
        float gloss=.55, far=length(cameraPosition-point), fine=1.-smoothstep(60.,140.,far);
        if (part>4.) {
          float r=length(vec2(at.y-.31,at.z-glass));
          float angle=atan(at.y-.31,at.z-glass+1.e-4);
          float spoke=.5+.5*cos(5.*angle+r*3.);
          float opening=smoothstep(.30,.70,spoke)*smoothstep(.044,.065,r)*(1.-smoothstep(.17,.185,r));
          float bolts=smoothstep(.8,.98,cos(5.*angle+3.14))*line(r-.036,.005);
          float metal=1.-smoothstep(.198,.207,r);
          vec3 alloy=mix(vec3(.64,.65,.66),vec3(.095,.09,.09),opening);
          alloy*=1.+fine*(.25*line(r-.19,.004)-.75*bolts-.32*line(r-.023,.003));
          float tread=smoothstep(.28,.304,r)*line(fract((abs(at.x)-shell.y)*24.)-.5,.08);
          float bead=line(r-.22,.004)+line(r-.264,.003);
          vec3 rubber=vec3(.074,.072,.070)*(1.+fine*(.22*bead-.36*tread));
          paint=mix(rubber,alloy,metal);
          gloss=mix(.11,.84-.67*opening,metal);
        } else if (part>1.5) {
          if (part>2.5) { paint=vec3(.035); gloss=.25; }
        } else {
          float side=smoothstep(.55,.80,abs(m.x)), nose=shell.x-at.z, tail=shell.x+at.z, wide=abs(at.x)/shell.y;
          paint=mix(paint,vec3(.055,.06,.065),1.-smoothstep(.29,.31,at.y-.09*step(min(nose,tail),.42)));
          float dirt=.5+.5*sin(at.z*3.1+tint.r*40.)*sin(at.z*7.7+at.y*9.);
          float dust=(.20+.25*dirt)*(1.-smoothstep(.25,.75,at.y));
          paint=mix(paint,vec3(.40,.34,.26),dust);
          gloss*=1.-dust;
          float wheel=length(vec2(abs(at.z)-shell.z,at.y-.31));
          paint=mix(paint,vec3(.018),side*(1.-smoothstep(.365,.38,wheel)));
          float low=side*(1.-step(.02,part))*step(.32,at.y);
          float seams=low*max(max(line(at.z-shell.w,.004),line(at.z-shell.w+1.08,.004)),line(at.z-shell.w+2.05,.004)*step(-shell.z+.2,at.z));
          seams=max(seams,side*line(part+.02,.012)*step(.2,glass)*.7);
          paint*=1.-.72*fine*seams;
          float grip=low*fine*step(abs(at.y-.84-.2*step(.93,shell.y)),.018)*step(abs(abs(at.z-shell.w+1.44)-.48),.09);
          paint=mix(paint,paint*.45,grip);
          float pillars=max(line(at.z-shell.w+1.08,.045),max(line(at.z-shell.w+2.08,.05),step(at.z,-shell.x+.42)));
          float pane=side*step(.2,glass)*smoothstep(.06,.10,part)*(1.-smoothstep(.84,.88,part))*(1.-pillars);
          float screen=smoothstep(.24,.30,abs(m.z))*(1.-side)*step(shell.w>.8 ? .98 : .94,at.y)*step(.1,m.y+.4)*(1.-smoothstep(.80,.84,wide))*step(.35,part);
          float window=max(pane,screen*step(.085,glass));
          float rubber=side*step(.2,glass)*smoothstep(.02,.05,part)*(1.-smoothstep(.90,.93,part));
          paint=mix(paint,vec3(.03),max(rubber*(1.-line(at.z-shell.w+1.08,.03)*.3),0.)*fine);
          float seat=length(vec2(1.9*(fract((at.z-shell.w+.62)/.98)-.5),(part-.22)*.8))-.26;
          // A shaded headliner, headrests and a lighter band of transmitted sky behind the seats.
          float headrest=length(vec2(abs(at.x)-.37,at.y-shell.y-.23))-.14;
          float cabin=max(pane*(1.-smoothstep(0.,.05,seat)),screen*(1.-smoothstep(0.,.04,headrest)));
          float skylight=smoothstep(.04,.5,part)*(1.-smoothstep(.68,.91,part));
          vec3 inside=mix(vec3(.044,.06,.07),vec3(.15,.215,.235),skylight*(1.-.48*step(at.z,shell.w-1.08)));
          paint=mix(paint,mix(inside,vec3(.028,.032,.036),cabin),window);
          gloss=mix(gloss,1.,window);
          float front=step(.35,m.z), rear=step(m.z,-.35);
          float head=step(nose,.42)*step(.60,wide)*smoothstep(.56,.58,at.y)*(1.-smoothstep(.72,.74,at.y))*step(.12,m.z+.3*side);
          float stop=step(tail,.34)*step(.70,wide)*smoothstep(.72,.74,at.y)*(1.-smoothstep(1.0,1.02,at.y))*step(.1,-m.z+.35*side);
          float bulb=length(vec2(wide-.76,(at.y-.65)/shell.y));
          paint=mix(paint,mix(mix(vec3(.16,.17,.18),vec3(.66,.34,.10),smoothstep(.27,.30,nose)),vec3(.86,.89,.92),1.-smoothstep(.055,.085,bulb)),head);
          paint=mix(paint,mix(vec3(.42,.02,.02),vec3(.60,.58,.55),step(abs(at.y-.80),.022)),stop);
          gloss=mix(gloss,.95,max(head,stop));
          shine+=head*vec3(1.3,1.2,1.)*mode.y*(.25+1.6*dusk)+stop*vec3(1.1,.05,.03)*(mode.y*.7*dusk+1.1*step(.5,mode.z));
          float grille=front*step(nose,.3)*(1.-step(.55,wide))*step(.36,at.y)*step(at.y,.56);
          paint=mix(paint,vec3(.05)+.10*fine*step(.72,fract(at.y*28.)),grille);
          vec2 plate=vec2(at.x*sign(m.z),at.y-(m.z>0. ? .42 : .52));
          float tag=(front+rear)*step(abs(plate.x),.26)*step(abs(plate.y),.055)*fine;
          float letter=step(abs(plate.y),.034)*step(abs(plate.x),.19)*step(.3,fract(plate.x*15.8+.5))*step(.35,fract(sin(floor(plate.x*31.6)*12.9+floor(plate.y*60.)*78.2+tint.b*9.)*437.5));
          paint=mix(paint,mix(mix(vec3(.82),vec3(.06),letter),vec3(.05,.12,.45),step(.22,plate.x)),tag);
          gloss=mix(gloss,.1,step(at.y,.3));
          float boot=rear*step(.60,at.y)*step(wide,.86)*step(tail,.75)*step(.5,mode.w);
          paint=mix(paint,vec3(.03,.032,.035),boot);
          gloss*=1.-boot;
        }
        float sun=visibilityAt(point,n)*directSun, up=.5+.5*n.y;
        vec3 c=paint*daylight(mix(vec3(.30,.29,.27),vec3(.62,.68,.76),up)*sceneTint[6],vec3(.76,.67,.54),sun*max(0.,dot(n,sunDir)),n.y,.20,dot(n,sunDir));
        vec3 bounce=reflect(-eye,n);
        // Clear coat and glass reflect the same horizon as the water. Mix in
        // linear light, with a broader, dimmer reflection on dusty paint.
        float edge=1.-clamp(dot(n,eye),0.,1.);
        float fresnel=.04+.96*edge*edge*edge*edge*edge;
        float blur=mix(.22,.025,gloss);
        vec3 sky=mix(horizonLight(bounce),vec3(.38,.57,.77)*sceneTint[6],smoothstep(.02,.9,bounce.y)*(1.-sceneTint[8].x));
        vec3 ground=mix(vec3(.31,.27,.22),vec3(.15,.17,.115),smoothstep(-.45,.0,bounce.y))*sceneTint[6];
        vec3 environment=mix(ground,sky,smoothstep(-blur,blur,bounce.y));
        float coat=gloss*fresnel;
        c=sqrt(mix(c*c,environment*environment,coat));
        float gleam=clamp(dot(bounce,sunDir),0.,1.);
        c+=sceneTint[5]*sun*gloss*(.34*pow(gleam,34.)+1.85*pow(gleam,80.+440.*gloss));
        c*=mix(.28,1.,smoothstep(.025,.55,at.y));
        gl_FragColor=vec4(air(c,point,1.)+shine,1.);
      }`)});
  const shells=carKinds.map(({length,width,axle,screen},kind)=>{
    const g=carShape(T,kind), mesh=new T.InstancedMesh(g,body(new T.Vector4(length/2,width/2,axle,screen)),mostCars);
    g.setAttribute('state',new T.InstancedBufferAttribute(new Float32Array(4*mostCars),4));
    return mesh;
  });
  const prop=new T.ShaderMaterial({side:T.DoubleSide,uniforms,
    vertexShader:`
      attribute vec3 pigment;
      attribute float glow;
      varying vec3 point,axis,tint,local;
      varying float lamp;
      void main(){
        mat3 m=mat3(instanceMatrix);
        axis=m*normal;tint=pigment*instanceColor;lamp=glow;local=position;
        point=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:landShader(`
      varying vec3 axis,tint,local;
      varying float lamp;
      void main(){
        ${dusk}
        vec3 n=normalize(axis)*(gl_FrontFacing ? 1. : -1.);
        float shaded=visibilityAt(point,n)*directSun, inside=1., glow=0.;
        if(lamp<.5 && tint.g>1.08*tint.r){
          float near=1.-smoothstep(50.,420.,length(cameraPosition-point));
          inside=.80;
          if(near>0.){
            vec3 q=local*2.3;
            float tuft=sin(q.x*1.7+2.*sin(q.y*1.3))*sin(q.y*2.1+2.*sin(q.z*1.6))*sin(q.z*1.9+2.*sin(q.x*1.1));
            // The tufts can tip the normal over to nothing: never normalize() a zero length (NaN on an iPhone).
            n+=.6*near*vec3(sin(q.y*3.1+q.z*1.7),sin(q.z*2.7+q.x*2.3),sin(q.x*2.9+q.y*1.9));
            n*=inversesqrt(max(1.e-6,dot(n,n)));
            inside=mix(.80,.42+.80*smoothstep(-.55,.55,tuft),near);
          }
          float behind=max(0.,dot(normalize(point-cameraPosition),sunDir));
          glow=.30*behind*behind*behind;
        }
        float sun=shaded*(.10+.90*max(0.,dot(n,sunDir)));
        vec3 c=tint*daylight(mix(vec3(.36,.37,.38),vec3(.62,.67,.74),.5+.5*n.y)*sceneTint[6]*inside,vec3(.76,.66,.52),sun*inside+shaded*glow,n.y,.20*inside,dot(n,sunDir));
        gl_FragColor=vec4(air(c,point,1.)+lamp*dusk*vec3(1.2,.85,.5),1.);
      }`)});
  const pines=new T.InstancedMesh(pineShape(T),prop,140), palms=new T.InstancedMesh(palmShape(T),prop,90), lamps=new T.InstancedMesh(lampShape(T),prop,80);
  const gates=new T.InstancedMesh(propShape(T,[[new T.BoxGeometry(1.3,.05,.98).translate(0,0,-.49),[1,1,1]],[new T.BoxGeometry(1.05,.054,.40).translate(0,.001,-.32),[.07,.09,.10]]]),prop,maxCrew);
  // A shadow is a patch on the ground: a box swept along the sun, and the dark right under it. It follows the ground with
  // five by five heights above its middle, which is always 0 and left out.
  const patch=new T.PlaneGeometry(2,2,4,4).rotateX(-Math.PI/2), mostShades=mostCars+2*maxCrew+310, corners=patch.attributes.position;
  const rises=[0,1,2,3,4,5].map(i=>`rise${i}`), folds=[], numbers=[];
  for (let i=0;i<corners.count;i++) {
    const x=corners.getX(i), z=corners.getZ(i);
    numbers.push(x || z ? folds.push([x,z])-1 : -1);
  }
  patch.setAttribute('corner',new T.Float32BufferAttribute(numbers,1));
  for (const name of ['box',...rises]) patch.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(4*mostShades),4));
  const shades=new T.InstancedMesh(patch,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-6,
    vertexShader:`
      attribute vec4 box,${rises};
      attribute float corner;
      float riseOf(vec4 four,float first){ return dot(four,vec4(equal(vec4(corner),first+vec4(0.,1.,2.,3.)))); }
      varying vec3 point;
      varying vec2 at,sunward;
      varying vec4 size;
      uniform vec3 sunDir;
      void main(){
        mat3 m=mat3(instanceMatrix);
        at=position.xz*vec2(length(m[0]),length(m[2]));
        sunward=vec2(dot(normalize(m[0]),vec3(sunDir.x,0.,sunDir.z)),dot(normalize(m[2]),vec3(sunDir.x,0.,sunDir.z)))/max(.16,sunDir.y);
        size=box;
        point=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
        point.y+=${rises.map((name,i)=>`riseOf(${name},${4*i}.)`).join('+')};
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:landShader(`
      varying vec2 at,sunward;
      varying vec4 size;  // half width, half length, bottom and top
      float outside(vec2 q){ vec2 d=abs(q)-size.xy; return length(max(d,0.))+min(max(d.x,d.y),0.); }
      float over(float a,float b){ return a/(abs(b)<1.e-4 ? 1.e-4 : b); }
      void main(){
        float under=1.-smoothstep(-.12,.38,outside(at)), nearest=1.e3, high=size.z;
        // The outline moves with its height. It comes nearest at an end, where a middle line passes or one side takes over.
        float w=size.x-size.y, passing[8];
        passing[0]=size.z; passing[1]=size.w;
        passing[2]=over(-at.x,sunward.x); passing[3]=over(-at.y,sunward.y);
        passing[4]=over(w-at.x+at.y,sunward.x-sunward.y); passing[5]=over(w+at.x-at.y,sunward.y-sunward.x);
        passing[6]=over(w-at.x-at.y,sunward.x+sunward.y); passing[7]=over(w+at.x+at.y,-sunward.x-sunward.y);
        for (int i=0;i<8;i++) {
          float h=clamp(passing[i],size.z,size.w), d=outside(at+h*sunward);
          if (d<nearest) { nearest=d; high=h; }
        }
        float blur=.04+.05*high, dark=1.-smoothstep(-blur,blur,nearest);
        // What stands still is in the shadow map already, so there this adds nothing.
        float sun=directSun*visibilityAt(point+vec3(0.,.06,0.),vec3(0.,1.,0.));
        // Car footprints have two axles, each about 63% of the half length
        // from the centre. Keep contact dark even under an overcast sky.
        float contact=.52*under*(1.-step(1.,size.z));
        if(size.y>1.9 && size.z<1.){
          vec2 tyre=(abs(at)-vec2(size.x-.065,.63*size.y))/vec2(.19,.24);
          contact=max(contact,.84*(1.-smoothstep(.3,1.45,dot(tyre,tyre))));
        }
        float veil=1.-(1.-contact)*(1.-.60*dark*sun);
        float haze=exp(-length(cameraPosition-point)/2600.);
        gl_FragColor=vec4(vec3(.05,.06,.075)*sceneTint[0],veil*haze);
      }`)}),mostShades);
  shades.renderOrder=1;
  const all=[...shells,pines,palms,lamps,gates,shades];
  for (const mesh of all) {
    if (mesh!==shades) mesh.setColorAt(0,new T.Color(1,1,1));
    mesh.frustumCulled=mesh.matrixAutoUpdate=false;
    mesh.count=0;
    mesh.name='traffic';
    group.add(mesh);
  }
  // Everything that stands still, once more for the shadow map.
  const still=new T.Group(), caster=new T.ShaderMaterial({side:T.DoubleSide,colorWrite:false,
    vertexShader:'void main(){gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}',
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}'});
  const casting=[...shells,pines,palms,lamps].map((mesh,i)=>{
    const cast=new T.InstancedMesh(mesh.geometry,caster,i<shells.length ? mostParked : 1);
    if (i>=shells.length) cast.instanceMatrix=mesh.instanceMatrix;
    cast.frustumCulled=false;
    cast.count=0;
    still.add(cast);
    return cast;
  });
  const bone=new T.Object3D(), tint=new T.Color();
  function put(mesh,x,y,z,pitch,yaw,lean,scale=1) {
    bone.position.set(x,y,z);
    bone.rotation.set(pitch,yaw,lean,'YXZ');
    bone.scale.setScalar(scale);
    bone.updateMatrix();
    mesh.setMatrixAt(mesh.count,bone.matrix);
  }
  const standCar=(mesh,{x,z,yaw},{y,pitch,lean})=>put(mesh,x,y,z,-pitch,yaw,lean);
  let parked=[], roads=[], trees=[], trips=[], level=()=>0;
  const rounds=new Map();
  // What stands still keeps its patch in `kept` until the sun moves on.
  function shade(x,z,yaw,[wide,long,bottom,top],kept={}) {
    if (shades.count>=mostShades) return;
    const {x:east,y:up,z:south}=sunDir.value, y=kept.y??=level(x,z), span=Math.min(14,top/Math.max(.16,up)*Math.hypot(east,south))+.6;
    if (!Number.isFinite(y)) return;
    if (kept.span!==span) {
      const s=Math.sin(yaw), c=Math.cos(yaw);
      kept.span=span;
      kept.rises=folds.map(([a,b])=>{
        const p=a*(wide+span), q=b*(long+span), rise=level(x+c*p+s*q,z-s*p+c*q)-y;
        return Number.isFinite(rise) ? rise : 0;
      });
      bone.rotation.set(0,yaw,0);
      bone.position.set(x,y+.06,z);
      bone.scale.set(wide+span,1,long+span);
      bone.updateMatrix();
      kept.matrix=bone.matrix.clone();
    }
    const i=shades.count++;
    kept.rises.forEach((rise,k)=>{ heights[k>>2][4*i+k%4]=rise; });
    shades.setMatrixAt(i,kept.matrix);
    patch.attributes.box.setXYZW(i,wide,long,bottom,top);
  }
  const heights=rises.map(name=>patch.attributes[name].array);
  function car({x,z,yaw,kind,roll=0,lights=0,brake=0,gate=0,paint,kept={}}) {
    const mesh=shells[kind];
    if (mesh.count>=mostCars) return;
    const stands=kept.stands??=carStands({x,z,yaw,kind},level), {y,pitch,lean}=stands, {length,width,hinge,ahead,shade:top}=carKinds[kind];
    if (!Number.isFinite(y+pitch+lean) || Math.abs(pitch)>.5) return;
    standCar(mesh,{x,z,yaw},stands);
    mesh.setColorAt(mesh.count,tint.setRGB(...paint));
    mesh.geometry.attributes.state.setXYZW(mesh.count++,roll,lights,brake,gate);
    if (gate>.02 && gates.count<maxCrew) {
      const back=length/2-ahead;
      put(gates,x-back*Math.sin(yaw),y+hinge-back*Math.sin(pitch),z-back*Math.cos(yaw),-pitch+(.18*gate-1.35*(1-gate)),yaw,lean);
      gates.setColorAt(gates.count++,tint);
    }
    shade(x,z,yaw,[width/2-.03,length/2-.06,.22,top],kept);
  }
  const flush=mesh=>{
    mesh.visible=mesh.count>0;
    if (!mesh.visible) return;
    mesh.instanceMatrix.needsUpdate=true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    for (const name of ['state','box',...rises]) if (mesh.geometry.attributes[name]) mesh.geometry.attributes[name].needsUpdate=true;
  };
  function settle(access,{offset,lateral,level:height,crowd,paved,crew,descent=[]}) {
    level=height;
    parked=[];roads=[];trees=[];rounds.clear();trips=(crew ?? []).map(b=>b.trip);
    for (const mesh of [...all,...casting]) { mesh.count=0; mesh.visible=false; }
    if (!access) return;
    const place=([x,q])=>({x:x-lateral,z:-29-q+offset});
    const full=Math.min(.86,.26+.016*(crowd ?? 0));
    roads=access.through.map((way,n)=>({way:trackWay(way.map(place),9),n})).filter(r=>r.way.length>200);
    for (const road of roads) road.pace=[0,1].map(back=>paceWay(road.way,roadSpeed(road.n,back),{back:!!back}));
    const lanes=new Map();
    const keep=p=>{
      const key=Math.floor(p.x/8)+','+Math.floor(p.z/8), all=lanes.get(key) ?? [];
      if (!lanes.has(key)) lanes.set(key,all);
      if (!all.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.7 && Math.abs(turnTo(q.yaw,p.yaw))<.12 && q.kind===p.kind)) all.push(p);
    };
    for (const {way} of roads) for (const side of [-1.55,1.55]) sweep(way,1,side).forEach(keep);
    for (const trip of trips) {
      [...trip.swept,...sweep(trip.arrive,1,1.3),...sweep(trip.depart,1,1.3),{...trip.stall,kind:ownKind(trip.n)}].forEach(keep);
      for (const way of [trip.walk,trip.leave]) for (let s=0;s<way.length;s+=1.5) keep({...way.at(s,1.1),length:1,width:2.4});
    }
    const blocked=spot=>{
      const i=Math.floor(spot.x/8), j=Math.floor(spot.z/8);
      for (let a=i-1;a<=i+1;a++) for (let b=j-1;b<=j+1;b++) if (lanes.get(a+','+b)?.some(p=>boxesTouch(p,spot,.15))) return true;
      return false;
    };
    const bays=descentParking(descent,full);
    for (let i=-bays.length;i<access.stalls.length;i++) {
      if (parked.length>=mostParked) break;
      const roadside=i<0, stall=roadside ? bays[i+bays.length] : access.stalls[i];
      if (!roadside && hashed(i)>(bays.length ? .28*full : i<60 ? full : .5*full+.1)) continue;
      // Keep the same car in each bay as the crowd rises and falls.
      const n=roadside ? stall[3] : i;
      const pick=hashed(n+.5), kind=pick<.44 ? 0 : pick<.68 ? 1 : 2;
      const spot={...place(stall),yaw:stall[2]+(hashed(n+.2)<.3 ? Math.PI : 0)+.05*(hashed(n+.7)-.5),kind,paint:paints[Math.floor(hashed(n+.9)*paints.length)]};
      const stands=carStands(spot,level), {pitch,lean}=stands, {length,width}=carKinds[kind], s=Math.sin(spot.yaw), c=Math.cos(spot.yaw);
      const unsafe=[-.5,0,.5].some(a=>[-.5,.5].some(b=>{
        const x=spot.x+a*length*s+b*width*c, z=spot.z+a*length*c-b*width*s;
        if(!roadside) return paved(x,z);
        // Reject a dropped shoulder or a bank sticking through the body.
        const y=stands.y+a*length*Math.tan(pitch)+b*width*Math.tan(lean);
        return !(Math.abs(level(x,z)-y)<.23);
      }));
      if (Math.max(Math.abs(pitch),Math.abs(lean))>.2 || unsafe || blocked(spot) || parked.some(p=>boxesTouch(p,spot))) continue;
      parked.push({...spot,kept:{stands}});
      if (Number.isFinite(stands.y)) { standCar(casting[kind],spot,stands); casting[kind].count++; }
    }
    const stand=(mesh,{x,z},yaw,scale,box)=>{
      if (mesh.count>=mesh.instanceMatrix.count) return;
      const y=level(x,z);
      if (!(y>1.5)) return;
      put(mesh,x,y-.12,z,0,yaw,0,scale);
      mesh.setColorAt(mesh.count++,tint.setRGB(...[0,1,2].map(i=>.88+.2*hashed(x+i))));
      trees.push({x,z,yaw,box:box.map(v=>v*scale),kept:{}});
    };
    for (const [n,p] of access.trees.entries()) {
      const palm=hashed(n+.31)<.34, scale=.75+.5*hashed(n+.6);
      stand(palm ? palms : pines,place(p),6.283*hashed(n),scale,palm ? [1.1,1.1,5,6.4] : [1.35,1.35,3.8,5.2]);
    }
    for (const [n,p] of access.lamps.entries()) {
      // The arm reaches over the road next to it.
      const at=place(p);
      let yaw=6.283*hashed(n+.4), best=14;
      for (const {way} of roads) for (let s=0;s<way.length;s+=6) {
        const q=way.point(s), d=Math.hypot(q.x-at.x,q.z-at.z);
        if (d<best) { best=d; yaw=Math.atan2(-(q.z-at.z),q.x-at.x); }
      }
      stand(lamps,at,yaw,1,[.05,.05,.2,6.4]);
    }
    for (const [i,mesh] of [pines,palms,lamps].entries()) { flush(mesh); casting[shells.length+i].count=mesh.count; }
    for (const mesh of casting) { mesh.visible=mesh.count>0; mesh.instanceMatrix.needsUpdate=true; }
  }
  const roadSpeed=(id,back)=>9.5+2.5*hashed(2*id+back+.1);
  function passing(n,j,clock) {
    const {way,n:id,pace:{[j%2]:pace}}=roads[n], back=j%2, k=8*id+j, speed=roadSpeed(id,back), loop=pace.total+1300;
    const t=clock*speed+loop*(j/8+.09*hashed(k+.3)), round=Math.floor(t/loop), run=t-loop*round;
    if (run>=pace.total || hashed(k+17*round+.8)<.35) return null;
    const pick=hashed(k+5*round), kind=pick<.5 ? 0 : pick<.7 ? 1 : 2;
    const at=s=>{ const p=way.at(back ? way.length-s : s,back ? -1.55 : 1.55); if (back) p.yaw+=Math.PI; return {...p,kind}; };
    // Who would run into a surfer's car or into the traffic of another road stays at home.
    const key=k+','+round;
    if (!rounds.has(key)) {
      let clear=true;
      if (rounds.size>200) rounds.clear();
      for (let q=0;q<way.length && clear;q+=5) {
        const p=at(q), when=(pace.cruise(q)+loop*(round-j/8-.09*hashed(k+.3)))/speed, meets=other=>other && boxesTouch(p,other,.6);
        clear=!trips.some(trip=>!trip.mate && meets(tripAt(trip,when).car));
        for (let m=0;m<n && clear;m++) for (let i=0;i<8 && clear;i++) clear=!meets(passing(m,i,when));
      }
      rounds.set(key,clear);
    }
    if (!rounds.get(key)) return null;
    const s=pace.metres(run);
    return {...at(s),roll:s,lights:1,brake:pace.braking(s) ? 1 : 0,paint:paints[Math.floor(hashed(k+3*round+.2)*paints.length)]};
  }
  function move(route,clock,eye,ahead) {
    // Nothing of this is seen from high above or far behind the camera.
    const seen=({x,z},reach=520)=>{
      const dx=x-eye.x, dz=z-eye.z, d=Math.hypot(dx,dz);
      return d<reach && (d<25 || dx*ahead.x+dz*ahead.z>-.1*d);
    };
    for (const mesh of [...shells,gates,shades]) mesh.count=0;
    if (eye.y-Math.max(0,level(eye.x,eye.z)||0)<650) {
      for (const p of parked) if (seen(p)) car(p);
      for (let n=0;n<roads.length;n++) for (let j=0;j<8 && shells.reduce((a,m)=>a+m.count,0)<mostParked+mostMoving;j++) {
        const p=passing(n,j,clock);
        if (p && seen(p,700)) car(p);
      }
      for (const {trip} of route.crew ?? []) {
        const {car:own,person}=tripAt(trip,clock);
        if (own && !trip.mate && seen(own,700)) car({...own,lights:own.moving ? 1 : 0,brake:own.backwards || own.brake ? 1 : 0,paint:paints[(3*trip.n+1)%paints.length]});
        if (person && !person.water && seen(person,160)) {
          const {x,z,yaw,kneel=0,carry}=person;
          shade(x,z,yaw,[.17,.11,.05,1.62*(1-.3*kneel)]);
          if (carry===1) shade(x+.3*Math.cos(yaw),z-.3*Math.sin(yaw),yaw,[.05,.95,.75,1.25]);
        }
      }
      for (const {x,z,yaw,box,kept} of trees) if (seen({x,z},380)) shade(x,z,yaw,box,kept);
    }
    for (const mesh of [...shells,gates,shades]) flush(mesh);
  }
  return {settle,move,still};
}

// Rows of points along the paved roads, 2.5 m apart, with the height of the road: on top of nearly level ground, cut into a
// slope for the larger part and built up for the rest. Roads that meet share the height of the crossing.
function* roadRows(ways,height,town) {
  const met=new Map(), key=p=>Math.round(p.x*2)+','+Math.round(p.z*2), ease=v=>v*v*(3-2*v), around=[-1,-.5,0,.5,1];
  for (const {points} of ways) for (const p of points) met.set(key(p),(met.get(key(p)) ?? 0)+1);
  const flat=town ? 1 : .25;
  const bed=heights=>{
    const top=Math.max(...heights), foot=Math.min(...heights), span=top-foot;
    return {top,steep:Math.min(1,Math.max(0,span-flat)/1.5),y:span<flat ? top : foot+flat+.35*(span-flat)};
  };
  const roads=[];
  for (const [n,{points:mapped,width}] of ways.entries()) {
    if (n%5===0) yield;
    const ring=mapped.length>3 && key(mapped[0])===key(mapped.at(-1)), points=ring ? [...mapped,mapped[1]] : mapped;
    const way=trackWay(points,4), half=width/2, side=town ? 1.2 : .5;
    const crossings=points.filter(p=>met.get(key(p))>1).map(p=>({...p,y:bed(around.flatMap(a=>around.map(b=>height(p.x+4*a,p.z+4*b)))).y}));
    const steps=Math.max(1,Math.round(way.length/2.5)), rows=[];
    for (let i=0;i<=steps;i++) {
      const s=way.length*i/steps, at=way.at(s), c=Math.cos(at.yaw), t=Math.sin(at.yaw);
      rows.push({...at,s,c,t,...bed(around.map(u=>height(at.x+u*(half+.4)*c,at.z-u*(half+.4)*t)))});
    }
    roads.push({half,rows:rows.map((row,i)=>{
      const near=rows.slice(Math.max(0,i-4),i+5).filter(r=>Number.isFinite(r.y)), mean=near.reduce((sum,r)=>sum+r.y,0)/near.length;
      const steep=Math.max(...near.map(r=>r.steep)), above=Math.max(mean,row.top,rows[i-1]?.top ?? row.top,rows[i+1]?.top ?? row.top);
      let y=above+(mean-above)*(town ? steep : 1), free=99;
      for (const p of crossings) {
        const d=Math.hypot(p.x-row.x,p.z-row.z);
        free=Math.min(free,d);
        if (d<14 && Number.isFinite(p.y)) y=p.y+(y-p.y)*ease(d/14);
      }
      return {...row,y,free,steep,edge:side+(.45-side)*steep,dug:steep>0 || row.top>y+.02,ok:row.top>1.6 && Number.isFinite(y) && Math.abs(row.x)<=775 && Math.abs(row.z+29)<=775};
    })});
  }
  return roads;
}
// Cut the ground for the roads and fill it up below them. Triangles near a road on a slope are halved until they are `size`
// metres long, always with their neighbour, so no gap opens. Then every corner moves into the profile of the road.
function* gradeRoads(vertices,indices,roads,size) {
  const cell=8, all=new Map(), dug=new Map(), bank=2.4, reach=7, block=32, cuttings=new Set(), named=(a,b)=>(a+4096)*8192+b+4096;
  for (const {half,rows} of roads) for (const [i,row] of rows.entries()) {
    if (!row.ok) continue;
    const before=rows[i-1]?.ok ? rows[i-1] : row, after=rows[i+1]?.ok ? rows[i+1] : row, climb=(after.y-before.y)/Math.max(1,after.s-before.s);
    const key=named(Math.floor(row.x/cell),Math.floor(row.z/cell)), kept={...row,climb,wide:half+row.edge+.55*size};
    for (const bins of row.dug ? [all,dug] : [all]) {
      if (!bins.has(key)) bins.set(key,[]);
      bins.get(key).push(kept);
    }
    if (row.dug) for (let a=-1;a<=1;a++) for (let b=-1;b<=1;b++) cuttings.add((Math.floor(row.x/block)+a)*4096+Math.floor(row.z/block)+b);
  }
  if (!cuttings.size) return;
  // Most of the ground lies far from any cutting. Rule that out before searching.
  const mayCut=(x,z,far)=>far>block || cuttings.has(Math.floor(x/block)*4096+Math.floor(z/block));
  const close=(bins,x,z,far)=>{
    const found=[], i=Math.floor(x/cell), j=Math.floor(z/cell), n=Math.ceil(far/cell);
    for (let a=i-n;a<=i+n;a++) for (let b=j-n;b<=j+n;b++) {
      const bin=bins.get(named(a,b));
      if (bin) for (const row of bin) if ((row.x-x)**2+(row.z-z)**2<far*far) found.push(row);
    }
    return found;
  };
  const at=i=>[vertices[3*i],vertices[3*i+1],vertices[3*i+2]];
  let open=[];
  for (let i=0;i<indices.length;i+=3) open.push(i);
  for (let round=0;open.length && round<7;round++) {
    const mids=new Map(), again=[], wanted=new Map();
    const edge=(a,b)=>a<b ? a*2**24+b : b*2**24+a;
    const split=(a,b)=>{
      const x=vertices[3*a], z=vertices[3*a+2], u=vertices[3*b], v=vertices[3*b+2], d=Math.sqrt((x-u)**2+(z-v)**2), far=reach+3+.5*d;
      if (d<=size || !mayCut(.5*(x+u),.5*(z+v),far)) return false;
      const k=edge(a,b);
      if (!wanted.has(k)) wanted.set(k,close(dug,.5*(x+u),.5*(z+v),far).length>0);
      return wanted.get(k);
    };
    const mid=(a,b)=>{
      const k=edge(a,b);
      if (!mids.has(k)) { const q=at(b); mids.set(k,vertices.length/3); vertices.push(...at(a).map((v,i)=>.5*(v+q[i]))); }
      return mids.get(k);
    };
    let count=0;
    for (const i of open) {
      if (count++%3000===0) yield;
      let t=[indices[i],indices[i+1],indices[i+2]], cuts=t.map((a,j)=>split(a,t[(j+1)%3])), n=cuts.filter(Boolean).length;
      if (!n) continue;
      while (n<3 && (n===1 ? !cuts[0] : cuts[2])) { t=[t[1],t[2],t[0]]; cuts=[cuts[1],cuts[2],cuts[0]]; }
      const [a,b,c]=t, ab=mid(a,b), ca=n>2 && mid(c,a), bc=n>1 && mid(b,c);
      const parts=n===1 ? [[a,ab,c],[ab,b,c]] : n===2 ? [[a,ab,bc],[ab,b,bc],[a,bc,c]] : [[a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]];
      parts.forEach((part,j)=>{
        const to=j ? indices.length : i;
        for (let k=0;k<3;k++) indices[to+k]=part[k];
        again.push(to);
      });
    }
    open=again;
  }
  yield;
  for (let i=0;i<vertices.length/3;i++) {
    if (i%4000===0) yield;
    const [x,y,z]=at(i);
    let under=null, low=-Infinity, high=Infinity, rim=null, rims=0;
    if (!mayCut(x,z,reach+6)) continue;
    if (!close(dug,x,z,reach+6).length) continue;
    const near=close(all,x,z,reach+6);
    for (const row of near) {
      const dx=x-row.x, dz=z-row.z, across=dx*row.c-dz*row.t;
      // Beyond the end of a row the next one is responsible. On the outside of a bend they lie further apart.
      const u=Math.abs(across), on=dx*row.t+dz*row.c;
      if (Math.abs(on)>1.5+.3*u) continue;
      const out=u-row.wide, deck=row.y+Math.min(1.5,Math.max(-1.5,on))*row.climb-.14;
      if (out<=0) { if (!under || u<under.u) under={u,deck,dug:row.dug}; }
      else if (out<reach) { high=Math.min(high,deck+bank*out); if (row.dug) low=Math.max(low,deck-bank*out); }
      // Corners next to the rim move onto it, which makes its line clean.
      if (row.dug && Math.abs(out)<.5*size) { rims++; if (!rim || Math.abs(out)<Math.abs(rim.out)) rim={out,x:-out*Math.sign(across)*row.c,z:out*Math.sign(across)*row.t}; }
    }
    if (rim && rims<3) { vertices[3*i]+=rim.x; vertices[3*i+2]+=rim.z; }
    vertices[3*i+1]=under ? under.dug ? under.deck : Math.min(y,under.deck) : Math.min(Math.max(y,low),high);
  }
}
function* pavedRoads(T,{roads,town,size,open=[],descent},height,{tide,sunDir,directSun,groundDepth,groundVP,sceneTint,foamTile}) {
  const light={tide,sunDir,directSun,groundDepth,groundVP,sceneTint}, xyz=[], road=[], verge=[], faces=[], asphalt=[];
  for (const [n,{half,rows}] of roads.entries()) {
    if (n%5===0) yield;
    const gravel=descent && isDescent(roads[n]) ? 1 : 0;
    let last=-1;
    for (const {x,z,s,c,t,y,free,edge,steep,ok} of rows) {
      if (!ok) { last=-1; continue; }
      // Turn the inner shoulder into a raised kerb only where there is room
      // for a pavement. Drop it at junctions, driveways and the beach access.
      const lift=town && half>=2.25 ? Math.max(0,Math.min(1,(edge-.75)/.35,(free-4.5)/3)) : 0;
      const from=xyz.length/3, foot=side=>{
        const u=side*(half+edge+steep*(.55*size+.3)), drop=Math.min(3,Math.max(0,y-height(x+u*c,z-u*t))), out=u+side*(.05+(1-steep)*(.2+.8*drop));
        const rise=lift && !open.some(p=>(p.x-x-u*c)**2+(p.z-z+u*t)**2<(p.room+1.25)**2) ? .11*lift : 0;
        const inner=town ? .035 : edge;
        return [[out,Math.max(y-4,Math.min(y,height(x+out*c,z-out*t)))-.25],[u,y+.05-.04*steep+rise],
          [side*(half+inner),y+.05+rise],[side*half,y+.05]];
      };
      for (const [u,h] of [...foot(-1),[0,y+.07],...foot(1).reverse()]) { xyz.push(x+u*c,h,z-u*t); road.push(u,s,half,free); verge.push(edge,gravel); }
      if (last>=0) for (let j=0;j<8;j++) {
        const two=[last+j,from+j,last+j+1,last+j+1,from+j,from+j+1];
        faces.push(...two);
        if (j===3 || j===4) asphalt.push(...two);
      }
      last=from;
    }
  }
  if (!faces.length) return null;
  const g=geometryOf(T,{position:[xyz,3],road:[road,4],verge:[verge,2]},faces);
  g.computeVertexNormals();
  g.userData.asphalt=asphalt;
  const paved=new T.Mesh(g,new T.ShaderMaterial({extensions:{derivatives:true},side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4,
    uniforms:{...light,foamTile},
    vertexShader:`
      uniform float tide;
      attribute vec4 road;
      attribute vec2 verge;
      varying vec3 point,axis;
      varying vec4 lane;
      varying float rim,altitude,gravel;
      void main(){
        axis=normal;lane=road;rim=verge.x;gravel=verge.y;altitude=position.y;
        point=(modelMatrix*vec4(position,1.)).xyz-vec3(0.,tide,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:landShader(`
      uniform sampler2D foamTile;
      varying vec3 axis;
      varying vec4 lane;
      varying float rim,altitude,gravel;
      float speck(vec2 p){
        vec2 i=floor(p), f=fract(p); f*=f*(3.-2.*f);
        vec4 h=fract(sin(vec4(0.,1.,57.,58.)+mod(i.x,509.)+57.*mod(i.y,509.))*43758.5453);
        return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
      }
      // Signed distance to a hand-cut stone. Worn corners and chipped sides
      // remain inside the cell so that adjacent blocks share a recessed joint.
      float stoneEdge(vec2 centre,float seed,float fleck){
        float radius=.06+.13*fract(seed*37.);
        vec2 corner=max(abs(centre)-(.5-radius),0.);
        float cut=.031+.032*fract(seed*13.)+.056*(fleck-.5);
        return length(corner)-radius+min(max(abs(centre.x),abs(centre.y))-.5+radius,0.)+cut;
      }
      void main(){
        vec3 n=normalize(axis);
        if (n.y<0.) n=-n;
        // grain: metres in a pixel for the noise. On the steep foot of the road lane.x hardly changes.
        float soft=max(.002,fwidth(lane.x)), grain=max(soft,min(length(dFdx(point)),length(dFdy(point)))), close=1.-smoothstep(.012,.05,grain), mid=1.-smoothstep(.05,.22,grain);
        float ragged=(speck(point.xz*1.7)-.5)*.34*(1.-smoothstep(.15,.5,grain))+(speck(point.xz*6.3)-.5)*.14*mid, kerb=${town ? 'smoothstep(.75,1.1,rim)*smoothstep(4.5,7.5,lane.w)*step(2.25,lane.z)' : '0.'};
        float off=abs(lane.x)-lane.z+ragged*(1.-kerb)*step(.01,rim);
        vec3 face=normalize(cross(dFdx(point),dFdy(point)));
        n=mix(n,face.y<0. ? -face : face,kerb*(1.-smoothstep(.04,.16,abs(off))));
        vec3 worn=texture2D(foamTile,point.xz*.017).rgb;
        vec3 grit=mix(vec3(.5),vec3(speck(point.xz*9.),speck(point.xz*47.),speck(point.zx*21.)),vec3(mid,close,mid));
        vec3 paint=mix(vec3(.25,.247,.245),vec3(.36,.35,.335),worn.b)*(.80+.24*grit.g+.14*grit.r);
        // Pale broken aggregate in the binder. Fade before individual chips become subpixel.
        float chip=smoothstep(.61,.85,grit.g)*close;
        paint+=vec3(.13,.12,.10)*chip;
        vec2 cell=vec2(floor(lane.y/11.),step(0.,lane.x)), inside=vec2(fract(lane.y/11.)*11.-5.5,abs(lane.x)-.5*lane.z);
        float chance=fract(sin(cell.x*91.7+cell.y*37.3+floor(lane.z*9.))*4375.5);
        vec2 border=abs(inside)-vec2(1.+3.4*fract(chance*7.),.35+.7*fract(chance*13.)*.5*lane.z);
        float mend=max(border.x,border.y), mended=step(.62,chance)*step(6.,lane.w);
        paint=mix(paint,paint*.84,mended*(1.-smoothstep(0.,soft,mend)));
        paint*=1.-.28*mended*mid*(1.-smoothstep(.02,.02+soft,abs(mend)));
        float crack=abs(speck(point.xz*.38+.35*vec2(speck(point.xz*2.3),speck(point.zx*2.3+7.)))-.5);
        paint*=1.-.30*mid*(1.-smoothstep(.003,.008+.35*soft,crack))*smoothstep(.45,.7,worn.g);
        // Wheels polish two tracks on each side.
        float track=(1.-smoothstep(.13,.46,abs(abs(abs(lane.x)-.5*lane.z)-.72+.12*(worn.r-.5))))*smoothstep(4.,9.,lane.w);
        paint*=1.-(.06+.10*worn.g)*track;
        float plain=smoothstep(5.,8.,lane.w), fade=1.-smoothstep(.10,.45,soft);
        float dash=smoothstep(0.,.1,fract(lane.y/7.5))*(1.-smoothstep(.42,.46,fract(lane.y/7.5)));
        float lines=(1.-smoothstep(.055,.055+soft,abs(lane.x)))*dash*step(2.7,lane.z)+(1.-smoothstep(.05,.05+soft,abs(abs(lane.x)-lane.z+.22)))*step(2.95,lane.z);
        float flake=1.-smoothstep(.56,.77,.5*grit.b+.25*grit.g+.25*worn.r);
        paint=mix(paint,vec3(.80,.79,.75),clamp(lines,0.,1.)*plain*fade*(.55+.45*grit.b)*flake);
        // Surface tags are absent. Approximate the diagonal granite paving of
        // the old beachfront lanes by road width and distance from the beach.
        float setts=${town ? 'step(2.25,lane.z)*step(lane.z,2.51)*(1.-smoothstep(240.,390.,length(point.xz)))' : '0.'};
        vec2 laneDx=dFdx(lane.xy), laneDy=dFdy(lane.xy);
        vec3 worldDx=dFdx(point), worldDy=dFdy(point);
        // Use the longer pixel dimension along the road, including foreshortening.
        float footprint=max(length(laneDx),length(laneDy));
        if(setts>0.){
          vec2 grid=vec2(lane.x+lane.y,lane.x-lane.y)*4.6;
          // Bow several courses together, then offset individual joints.
          grid+=.45*(vec2(speck(point.xz*1.8),speck(point.zx*2.3))-.5)+.26*(grit.rb-.5);
          float row=floor(grid.y), lengthScale=.86+.22*fract(sin(row*13.7)*419.);
          grid.x=grid.x*lengthScale+.5*mod(row,2.);
          vec2 bevel=fract(grid)-.5;
          float tone=fract(sin(dot(floor(grid),vec2(48.3,17.9)))*4375.5);
          float edge=stoneEdge(bevel,tone,grit.g);
          float aa=max(.018,2.35*footprint), detail=1.-smoothstep(.04,.14,footprint);
          float gap=smoothstep(-aa,aa,edge);
          vec3 cobble=vec3(.63,.615,.565)*(.85+.25*worn.g+.12*grit.g);
          float recess=smoothstep(-.095-aa,aa,edge);
          cobble*=mix(.87,1.+.32*(tone-.5)-.43*gap-.15*recess+.20*(grit.g-.5),detail);
          // Tilt the worn rim into the joint, fading to a flat dirt bed at its centre.
          vec2 slope=bevel*smoothstep(vec2(.26),vec2(.45),abs(bevel))*vec2(lengthScale,1.);
          vec2 tilt=vec2(slope.x+slope.y,slope.x-slope.y);
          // Invert the projected lane basis so grazing views keep the same bevel direction.
          float det=laneDx.x*laneDy.y-laneDx.y*laneDy.x;
          vec3 lip=sign(det)*((tilt.x*laneDy.y-tilt.y*laneDy.x)*worldDx
                             +(tilt.y*laneDx.x-tilt.x*laneDx.y)*worldDy)/max(1e-9,abs(det));
          float paved=setts*(1.-smoothstep(-soft,soft,off));
          n=normalize(n+.69*detail*paved*(1.-gap)*lip);
          paint=mix(paint,cobble,paved);
          track*=1.-setts;
        }
        vec3 dust=mix(vec3(.42,.38,.31),vec3(.52,.47,.38),worn.g)*(.85+.25*grit.g);
        dust=mix(dust,vec3(.27,.29,.15)*(.7+.6*grit.r),mix(.13,smoothstep(.56,.74,speck(point.xz*.9)*.7+.3*grit.b),1.-smoothstep(.12,.45,grain))*smoothstep(.12,.5,off));
        // The road mesh covers the terrain at the shoulder. Continue
        // the loose aggregate here, stopping at the kerb and travel lane.
        if(gravel>.5 && off>0. && altitude<22.){
          float loose=smoothstep(.0,.16,off)*(1.-smoothstep(17.,22.,altitude));
          float chips=.58*grit.r+.42*grit.b;
          vec3 shoulder=mix(vec3(.41,.39,.355),vec3(.74,.705,.645),smoothstep(.24,.78,chips));
          dust=mix(dust,shoulder*(.8+.4*grit.g),loose);
        }
        // Calçada: staggered limestone setts with uneven joints and a dark basalt border.
        vec2 paver=vec2(off,lane.y)*10.+.23*(grit.rb-.5);
        paver.y+=.5*mod(floor(paver.x),2.);
        float stone=fract(sin(dot(floor(paver),vec2(37.9,79.3)))*4375.5);
        float width=max(.018,5.*footprint);
        float seam=smoothstep(-width,width,stoneEdge(fract(paver)-.5,stone,grit.g));
        vec3 lime=vec3(.66,.625,.55)*(.88+.24*worn.g);
        lime*=mix(.91,1.+.28*(stone-.5)-.39*seam+.14*(grit.g-.5),1.-smoothstep(.026,.092,footprint));
        lime*=1.-.63*(1.-smoothstep(.046,.046+soft,abs(off-.35)))*min(1.,.10/soft);
        vec3 side=mix(dust,lime,kerb);
        paint=mix(paint,dust,.55*(1.-kerb)*smoothstep(-.75,.05,off+.5*(grit.r-.5)));
        paint=mix(paint,side,smoothstep(-soft,soft,off)*step(${town ? '4.5' : '0.'},lane.w));
        paint=mix(paint,dust*.9,smoothstep(-soft,soft,off-rim));
        float block=1.-smoothstep(.005,.005+max(.003,fwidth(lane.y)),abs(fract(lane.y)-.5));
        vec3 granite=vec3(.68,.665,.63)*(.89+.22*grit.b-.36*block*mid);
        paint=mix(paint,granite,(1.-smoothstep(.083,.083+soft,abs(off-.083)))*min(1.,.166/soft)*kerb);
        paint*=1.-.35*kerb*mid*(1.-smoothstep(.015,.095,abs(off+.012)));
        vec3 ripple=vec3(grit.g-.5,0.,grit.b-.5);
        n=normalize(n+.27*close*ripple);
        // The outside skirt can drop metres in a few centimetres. Project
        // the retaining stones along the verge and elevation, never across it.
        vec2 wall=vec2(lane.y,altitude);
        float pixel=max(length(dFdx(wall)),length(dFdy(wall)));
        float bank=step(lane.z+.29,abs(lane.x))*(1.-smoothstep(.38,.72,abs(face.y)));
        if(bank>.001){
          float stain=speck(wall*vec2(.65,.37)), chip=speck(wall*14.);
          vec2 course=wall*vec2(1.95,3.95)+.18*(chip-.5);
          float row=fract(sin(floor(course.y)*39.53)*4375.);
          course.x=course.x*(.76+.45*row)+row;
          float blockTone=fract(sin(dot(floor(course),vec2(27.2,19.6)))*4175.);
          vec2 q=fract(course)-.5;
          float crack=stoneEdge(q,blockTone,chip);
          float aa=max(.02,1.7*pixel);
          float mortar=smoothstep(-aa,aa,crack);
          float detail=1.-smoothstep(.06,.28,pixel);
          vec3 stone=mix(vec3(.43,.37,.30),vec3(.72,.665,.57),stain);
          stone*=.92+detail*(.08+.29*(blockTone-.5)+.23*(chip-.5)-.43*mortar);
          paint=mix(paint,stone,bank);
          n=normalize(mix(n,face,bank));
        }
        float sun=directSun*max(0.,dot(n,sunDir))*visibilityAt(point,n);
        paint*=daylight((vec3(.49,.53,.59)+.24*n.y)*sceneTint[6],vec3(.76,.65,.52),sun,n.y,.20,dot(n,sunDir));
        vec3 eye=normalize(cameraPosition-point);
        float polish=track*pow(max(0.,dot(reflect(-eye,n),sunDir)),24.);
        paint+=sceneTint[5]*.095*sun*polish;
        if (cameraPosition.y<0.) discard;
        gl_FragColor=vec4(air(paint,point,1.),1.);
      }`)}));
  const rail=guardRails(T,{roads,size,open},height,light);
  if (rail) paved.add(rail);
  return paved;
}
// A steel rail where the ground falls away beside the road, with gaps for everybody who walks or parks there.
function guardRails(T,{roads,size,open},height,uniforms) {
  const xyz=[], faces=[], post=new T.BoxGeometry(.09,1.2,.12), free=(x,z)=>open.every(o=>Math.hypot(o.x-x,o.z-z)>o.room);
  // The beam, seen from the road: how far out and how high.
  const beam=[[0,.44],[-.07,.50],[-.07,.55],[0,.60],[-.07,.65],[-.07,.70],[0,.76]], p=post.attributes.position, each=beam.length+p.count;
  for (const {half,rows} of roads) for (const side of [-1,1]) {
    let run=[];
    const finish=()=>{
      if (run.length>5) run.forEach(({x,z,y,s:{c,t}},i)=>{
        const from=xyz.length/3, low=i && i<run.length-1 ? 0 : -.38;
        for (const [u,h] of beam) xyz.push(x+side*u*c,y+h+low,z-side*u*t);
        if (i) for (let j=0;j<beam.length-1;j++) { const a=from-each+j; faces.push(a,from+j,a+1,a+1,from+j,from+j+1); }
        for (let k=0;k<p.count;k++) { const u=side*(.07+p.getX(k)), v=p.getZ(k); xyz.push(x+u*c+v*t,y+low+.13+p.getY(k),z-u*t+v*c); }
        for (const k of post.index.array) faces.push(from+beam.length+k);
      });
      run=[];
    };
    for (const s of rows) {
      const u=side*(half+s.edge+.12), x=s.x+u*s.c, z=s.z-u*s.t, out=side*(half+s.edge+s.steep*(.55*size+.3)+2.6);
      if (s.ok && s.free>9 && height(s.x+out*s.c,s.z-out*s.t)<s.y-1.5 && free(x,z)) run.push({x,z,y:s.y,s}); else finish();
    }
    finish();
  }
  if (!faces.length) return null;
  return new T.Mesh(geometryOf(T,{position:[xyz,3]},faces),new T.ShaderMaterial({extensions:{derivatives:true},side:T.DoubleSide,alphaToCoverage:true,uniforms,
    vertexShader:`
      uniform float tide;
      varying vec3 point;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz-vec3(0.,tide,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:landShader(`
      void main(){
        vec3 dx=dFdx(point), dy=dFdy(point), n=normalize(cross(dx,dy));
        // A rail thinner than two pixels breaks into dashes that flicker.
        float whole=1.-smoothstep(.11,.20,min(length(dx),length(dy)));
        if (whole<.1) discard;
        if (dot(n,cameraPosition-point)<0.) n=-n;
        float sun=directSun*max(0.,dot(n,sunDir))*visibilityAt(point,n);
        vec3 steel=vec3(.60,.61,.61)*daylight((vec3(.49,.53,.59)+.26*n.y)*sceneTint[6],vec3(.76,.65,.52),sun,n.y,.20,dot(n,sunDir));
        gl_FragColor=vec4(air(steel,point,1.),whole);
      }`)}));
}
export {carKinds, carStands, isDescent, gradeRoads, hashed, metresAfter, pavedRoads, planTrips, roadRows, stays, streetLife, strideTime, trackWay, tripAt, turnTo};
