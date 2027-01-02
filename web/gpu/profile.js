// Where the time of a picture goes. Open the page with ?profile before the #, e.g. /?profile#/arrifana?h=13
// ocean.js calls renderer.scope(name) where a part of its work begins. A scope has the CPU until the next one, and the
// GPU time of the passes that were begun in it. Then every group of objects is left out in turn: what the picture
// gains is what the group costs, vertices, pixels and all. At half the pixels: what does not shrink is not the pixels.
const SETS=4, MOST=64, sorted=a=>[...a].sort((x,y)=>x-y), sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
const at=(a,p)=>sorted(a)[Math.min(a.length-1,Math.floor(p*a.length))] ?? 0, mean=a=>sum(a)/(a.length || 1);

export function profile(renderer) {
  const {device}=renderer, {queue}=device, {precise}=renderer;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  let now=null, since=0, picture=null, sample=null, without=null, done=0, ended=0, split=true;
  const labels=new Set(), add=(to,name,ms)=>{ to[name]=(to[name] ?? 0)+ms; };
  function close(p) {
    if (--p.open) return;
    done++;
    if (!p.broken) p.into?.push(p);
  }

  // ---- GPU ----
  // With timestamps: two for every pass, in a few sets that take turns. Without: every scope is handed over by itself,
  // and lasts from the end of the one before until the card reports it done. That takes longer than one piece, so what
  // the groups cost is measured in one piece.
  const sets=precise ? Array.from({length:SETS},()=>({query:device.createQuerySet({type:'timestamp',count:2*MOST}),
    ticks:device.createBuffer({size:16*MOST,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}),
    copy:device.createBuffer({size:16*MOST,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})})) : [];
  const create=device.createCommandEncoder.bind(device);
  if (precise) device.createCommandEncoder=()=>{
    const encoder=create(), own=picture, set=own && sets.pop(), names=[];
    if (!set) { if (own) own.broken=true; return encoder; }
    for (const kind of ['beginRenderPass','beginComputePass']) {
      const begin=encoder[kind].bind(encoder);
      encoder[kind]=(d={})=>{
        if (d.timestampWrites || names.length===MOST) return begin(d);
        const i=2*names.push(now ?? 'submit')-2;
        return begin({...d,timestampWrites:{querySet:set.query,beginningOfPassWriteIndex:i,endOfPassWriteIndex:i+1}});
      };
    }
    const finish=encoder.finish.bind(encoder);
    encoder.finish=()=>{
      const size=16*names.length;
      if (!size) { sets.push(set); return finish(); }
      encoder.resolveQuerySet(set.query,0,2*names.length,set.ticks,0);
      encoder.copyBufferToBuffer(set.ticks,0,set.copy,0,size);
      own.open++;
      queueMicrotask(()=>set.copy.mapAsync(GPUMapMode.READ,0,size).then(()=>{
        // Passes overlap on phones: a pass counts from the end of the one before.
        const t=new BigInt64Array(set.copy.getMappedRange(0,size).slice(0));
        let end=t[0];
        names.forEach((name,i)=>{
          const from=t[2*i]>end ? t[2*i] : end, to=t[2*i+1];
          if (to>from) { add(own.gpu,name,Number(to-from)/1e6); end=to; }
        });
        set.copy.unmap();
        sets.push(set);
        close(own);
      }));
      return finish();
    };
    return encoder;
  };
  function handOver(name) {
    const own=picture, from=performance.now();
    renderer.flush();
    own.open++;
    queue.onSubmittedWorkDone().then(()=>{
      const end=performance.now();
      add(own.gpu,name,end-Math.max(from,ended));
      ended=end;
      close(own);
    });
  }

  // ---- CPU ----
  renderer.scope=name=>{
    if (picture && now) {
      add(picture.cpu,now,performance.now()-since);
      if (!precise && split) handOver(now);
    }
    since=performance.now();
    if (name==='camera') picture={at:since,gap:picture ? since-picture.at : 0,cpu:{},gpu:{},open:1,into:sample};
    now=name;
    if (name) return;
    // The renderer hands over at the end of the turn. This comes after it.
    const own=picture;
    queueMicrotask(()=>{ add(own.cpu,'submit',performance.now()-since); if (!precise && !split) handOver('all'); close(own); });
  };
  renderer.leaveOut=object=>{
    if (now!=='picture' || !object.material && !object.native) return false;
    let named=object;
    while (named && !named.name) named=named.parent;
    const label=named?.name ?? 'rest';
    labels.add(label);
    return label===without;
  };
  // One size for all pictures.
  const size=+new URLSearchParams(location.search).get('pixels') || 1e6;
  const tempo=renderer.tempo={pixels:size,beat:0,cost:0,took() {},pause() {},step() {}};

  // ---- the round ----
  async function take(count) {
    const into=[];
    for (const from=done;done<from+6;) await wait(16);
    sample=into;
    while (into.length<count) await wait(16);
    sample=null;
    return into;
  }
  async function round(tell) {
    const canvas=document.getElementById('ocean');
    tell('Waiting for the 3D view');
    while (done<120) await wait(200);
    tell('Measuring');
    const whole=await take(240), drawn=canvas.width+' x '+canvas.height;
    tempo.pixels=size/2;
    await wait(300);
    const half=await take(80);
    tempo.pixels=size;
    split=false;
    await wait(300);
    const cost=async()=>at((await take(40)).map(p=>sum(p.gpu)),.5), groups=[...labels].sort().map(name=>({name,saved:[]})), turns=3;
    let before=await cost();
    const piece=before;
    for (let turn=0;turn<turns;turn++) for (const [i,g] of groups.entries()) {
      tell(`Leaving out ${g.name}, ${turn*groups.length+i+1} of ${turns*groups.length}`);
      without=g.name;
      const less=await cost();
      without=null;
      const after=await cost();
      g.saved.push((before+after)/2-less);
      before=after;
    }
    const names=[...new Set(whole.flatMap(p=>[...Object.keys(p.cpu),...Object.keys(p.gpu)]))], gaps=whole.map(p=>p.gap);
    const scopes=names.map(name=>{
      const cpu=whole.map(p=>p.cpu[name] ?? 0), card=whole.map(p=>p.gpu[name] ?? 0);
      return {name,cpu:mean(cpu),cpu99:at(cpu,.99),gpu:mean(card),gpu99:at(card,.99),half:mean(half.map(p=>p.gpu[name] ?? 0))};
    });
    const all={name:'all',cpu:mean(whole.map(p=>sum(p.cpu))),cpu99:at(whole.map(p=>sum(p.cpu)),.99),gpu:mean(whole.map(p=>sum(p.gpu))),
      gpu99:at(whole.map(p=>sum(p.gpu)),.99),half:mean(half.map(p=>sum(p.gpu)))};
    return {drawn,precise,piece,agent:navigator.userAgent,gap:at(gaps,.5),gap99:at(gaps,.99),scopes:[...scopes,all],
      groups:groups.map(({name,saved})=>({name,gpu:at(saved,.5),spread:Math.max(...saved)-Math.min(...saved)})).sort((a,b)=>b.gpu-a.gpu)};
  }
  const n=x=>x.toFixed(2).padStart(7);
  const text=r=>[r.drawn+', '+(r.precise ? 'GPU by timestamps' : 'GPU by handing over every scope'),`from picture to picture ${r.gap.toFixed(1)} ms, p99 ${r.gap99.toFixed(1)}`,`GPU for one picture in one piece ${r.piece.toFixed(2)} ms`,
    '','ms          CPU    p99    GPU    p99   half',...r.scopes.map(s=>s.name.padEnd(8)+n(s.cpu)+n(s.cpu99)+n(s.gpu)+n(s.gpu99)+n(s.half)),
    '','left out       GPU spread',...r.groups.map(g=>g.name.padEnd(11)+n(g.gpu)+n(g.spread)),'',r.agent].join('\n');
  const box=document.createElement('div'), out=document.createElement('pre'), copy=document.createElement('button');
  box.style.cssText='position:fixed;z-index:99;left:8px;top:max(8px,env(safe-area-inset-top));max-width:calc(100vw - 16px);max-height:80vh;overflow:auto;background:#000c;color:#fff;padding:8px;border-radius:8px';
  out.style.cssText='margin:0;white-space:pre-wrap;font:11px ui-monospace,monospace';
  copy.textContent='Copy';
  copy.style.cssText='margin-top:8px;padding:10px 24px;font-size:16px';
  copy.onclick=()=>navigator.clipboard.writeText(out.textContent).then(()=>{ copy.textContent='Copied'; });
  box.append(out);
  document.body.append(box);
  round(s=>{ out.textContent=s; }).then(r=>{ out.textContent=text(r); box.append(copy); window.profiled=r; },e=>{ out.textContent='Profiler: '+e.message; });
}
