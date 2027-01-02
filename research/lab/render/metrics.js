#!/usr/bin/env node
// Numbers for every picture of a finished run, so that most of them can be judged without opening a picture.
//
//   node research/lab/render/metrics.js OUT [--against OUT2] [--boxes boxes.json] [--jobs N] [--quiet]
//
// Reads OUT/results.json, OUT/jobs.json and the pictures, writes OUT/metrics.json and prints a table. Node alone, no
// packages: the python of this kit has no numpy. It measures <out>.raw.png (the canvas alone); without one the picture of
// the page, overlays included, and then says "from":"page". A <out>.raw.webp (lossless.js) is read through dwebp.
//
// WHAT IS MEASURED. Every number is of the 8-bit sRGB picture as a person sees it, after exposure, tone mapping and grade:
// never of light in the scene. A pixel's L*, a*, b* are CIE 1976 from sRGB (IEC 61966-2-1 curve, D65 white 0.95047 1 1.08883,
// no adaptation); C* = sqrt(a*^2+b*^2). "Neighbours" are two pixels side by side or one above the other. Percentiles are
// nearest-rank on bins of 0.01, so good to 0.01. Per picture and per box:
//   L50 L95 L5   median, 95th and 5th percentile of L*
//   lab, C       mean L*, a*, b* over the pixels, and mean C*. (The Lab of an averaged colour is a little different.)
//   Y            mean relative luminance, 0 to 1 (linear sRGB); what "ratios" divide
//   white80      share of pixels with L* > 80
//   white70      share of pixels with L* > 70 and C* < 14: white water also in shade, without blue sky or sand
//   step         mean |difference of L*| over all neighbours: how busy the picture is
//   edge         mean edge step: the mean of those differences that are 5 L* or more; null if there is none. How hard the
//                edges are. Jagged or oversharpened edges raise it, blur lowers it
//   edge_share   share of neighbours that differ by 5 L* or more: how many edges there are
//   stripe       mean |L*(x-1) - 2 L*(x) + L*(x+1)| along rows. Upright stripes (a comb) raise it, and so does any fine grain
//   stripe_v     the same along columns. stripe/stripe_v ("aniso") is about 1 for grain, above 1 for upright stripes, below 1
//                for level ones
//   sd5          local contrast: the mean, over all 5x5 windows, of the standard deviation of L* in the window
//   hp3          finest detail: root mean square of L* minus its 3x3 binomial blur (1 2 1, 2 4 2, 1 2 1)/16
// sd5 and hp3 are definitions of this file. The page agent's critic has numbers it calls "tex5" and "hp", whose code is not
// known here: do not compare these with those. white70 and white80 use its thresholds, stripe its description.
// Everything that looks at neighbours depends on the size of the picture: compare only pictures of the same w x h. In a box
// only pixels inside the box are used, also by the windows.
//
// BOXES, in pixels of the raw picture, x1 and y1 not included: a job (or "defaults") may have
//   "boxes": {"lip": [x0,y0,x1,y1], ...}          or, for pictures whose out contains a text:  {"close/": {"lip": [...]}, ...}
//   "ratios": {"tube": ["shade box","lit box"]}   Y of the first over Y of the second: how dark the shade looks on screen
// --boxes adds a file of the form {"boxes": {...}, "ratios": {...}}. A box that is not wholly inside the picture is an error
// in the result, never cut to fit; "at" says where a measured one was.
//
// DIFFERENCES ("diff"): against the first picture in the job file with the same view: same beach, h, size, clock, at, zoom,
// frames and step. Another build, hide or anything else in the route makes a variant of the view. "against": "<out>" in a job
// names its base itself. --against OUT2 compares with the same views of another run instead.
//   changed      share of pixels that are not exactly the same; 0 only if all are, px is their number
//   seen         share of pixels that differ by more than 2.3, about what an eye can just tell in flat patches side by side
//   dE, dE95     mean and 95th percentile of the colour difference over ALL pixels; Delta E*ab of 1976 (plain distance in Lab,
//                which overrates differences between strong colours)
//   box          the smallest box [x0,y0,x1,y1] with everything that changed
//   boxes        the same per box
// "pixels" is a hash of size and RGB: two pictures with the same one are the same; same_as names the first picture of the run
// with the same pixels. A difference says nothing about better or worse. And one build twice is not always the same picture: on
// the Mac's card, kept busy, 16 of 72 repeats (1 Jan 2027, kit with the steady clock) differed from the first in 1 to 624 of
// 1.1 million pixels, at most 22 of them seen. So changed below .001 with seen below .0001 says nothing.
//
// FILM (a job with "film", frames in <out>.film/000.png ...): for every pixel the mean |L*(t) - L*(t-1)| over the film; then
//   flicker      the 95th percentile of that over the wave pixels; mean is their mean
//   jitter       the same of |L*(t-1) - 2 L*(t) + L*(t+1)| / 2: even movement through a smooth shade nearly cancels here, a
//                pixel that goes back and forth keeps its full size. jitter near flicker: shimmer. Well below: movement
//   by_frame     mean |L*(t) - L*(t-1)| over the whole picture, per frame; a single high one is a pop
//   Wave pixels: "water" are those that change by more than 5 Delta E when the sea, lip, white water and spray are taken out of
//   the last frame (<out>.film/no-water.png): all of the sea, out to the horizon, without people and rocks in front of it.
//   "surf" is the same without the sea's surface (<out>.film/no-surf.png): lip, white water and spray, but only where they look
//   different from the sea below, which has foam of its own, so about half of them; and not the face, which is sea. For one part
//   of the wave use a box. Where the film moves on, the set stays that of the last frame.
//   Without those two files "moving" is used: pixels whose L* spans more than 2 over the film. That leaves out a wave that stands
//   still and takes in clouds and people. Boxes are measured too, on all their pixels.
//   Limits: a wave that moves changes its pixels without any fault, so these numbers compare builds at the same view, at, step
//   and frames; they have no absolute threshold. 8-bit pictures change in steps of about 0.4 L* (more in the dark).
const fs=require('fs'), path=require('path'), os=require('os'), crypto=require('crypto'), {execFileSync}=require('child_process');
const W=require('worker_threads'), PNG=require('./png.js');
const WORKERS=Math.max(1,+process.env.WORKERS||Math.min(8,os.cpus().length));      // more only cost time to start; run.js gives fewer, for it is not alone
const EDGE=5, SEEN=2.3, MASK=5, MOVES=2, BINS=100;     // BINS per unit of L* or Delta E

// ---------- colour ----------
// f(t) of CIE Lab from a table with 65536 steps and a straight line in between: off by less than 2e-8, 3e-6 in L*.
const N=65536, F=new Float64Array(N+2);
for (let i=0;i<N+2;i++) { const t=i/N; F[i]=t>216/24389 ? Math.cbrt(t) : (t*24389/27+16)/116; }
const LIN=Float64Array.from({length:256},(_,i)=>{ const c=i/255; return c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4; });
const M=[[.4124564,.3575761,.1804375],[.2126729,.7151522,.0721750],[.0193339,.1191920,.9503041]];
// Each row over its own sum (the white), times N: an index into F.
const [XR,XG,XB,YR,YG,YB,ZR,ZG,ZB]=M.flatMap(r=>{ const s=r[0]+r[1]+r[2]; return r.map(c=>LIN.map(v=>v*c/s*N)); });
// L*, a*, b* of every pixel, into arrays that are used again for the next picture.
let held={n:0};
function lab({w,h,ch,data}) {
  const n=w*h; if (held.n<n) held={n,L:new Float32Array(n),A:new Float32Array(n),B:new Float32Array(n)};
  const {L,A,B}=held;
  for (let i=0,o=0;i<n;i++,o+=ch) {
    const r=data[o], g=data[o+1], b=data[o+2];
    const x=XR[r]+XG[g]+XB[b], y=YR[r]+YG[g]+YB[b], z=ZR[r]+ZG[g]+ZB[b], xi=x|0, yi=y|0, zi=z|0;
    const fx=F[xi]+(F[xi+1]-F[xi])*(x-xi), fy=F[yi]+(F[yi+1]-F[yi])*(y-yi), fz=F[zi]+(F[zi+1]-F[zi])*(z-zi);
    L[i]=116*fy-16; A[i]=500*(fx-fy); B[i]=200*(fy-fz);
  }
  return {L,A,B};
}
function lightness({w,h,ch,data}) {
  const n=w*h, L=new Float32Array(n);
  for (let i=0,o=0;i<n;i++,o+=ch) { const y=YR[data[o]]+YG[data[o+1]]+YB[data[o+2]], j=y|0; L[i]=116*(F[j]+(F[j+1]-F[j])*(y-j))-16; }
  return L;
}
const round=(x,d)=>Number.isFinite(x) ? +x.toFixed(d) : null;
function percentile(hist,n,p) {            // the value of rank ceil(p n), from bins
  const rank=Math.max(1,Math.ceil(p*n-1e-9)); let c=0;
  for (let i=0;i<hist.length;i++) { c+=hist[i]; if (c>=rank) return round(i ? (i+.5)/BINS : 0,2); }
  return null;
}

// ---------- one box of one picture ----------
function measure(img,{L,A,B},[x0,y0,x1,y1]) {
  const {w,ch,data}=img, bw=x1-x0, bh=y1-y0, n=bw*bh, hist=new Uint32Array(101*BINS);
  let sl=0, sa=0, sb=0, sc=0, sy=0, w80=0, w70=0;
  for (let y=y0;y<y1;y++) for (let i=y*w+x0,e=y*w+x1,o=i*ch;i<e;i++,o+=ch) {
    const l=L[i], a=A[i], b=B[i], c=Math.sqrt(a*a+b*b);
    sl+=l; sa+=a; sb+=b; sc+=c; sy+=YR[data[o]]+YG[data[o+1]]+YB[data[o+2]];
    hist[l>0 ? l*BINS|0 : 0]++;
    if (l>70) { if (l>80) w80++; if (c<14) w70++; }
  }
  // Steps to the right and down, second differences along rows and columns.
  let st=0, se=0, ne=0, s2=0, v2=0;
  for (let y=y0;y<y1;y++) for (let i=y*w+x0,e=y*w+x1,r=e-1,down=y<y1-1,mid=y>y0 && down,f=i;i<e;i++) {
    const l=L[i];
    if (i<r) { const d=Math.abs(L[i+1]-l); st+=d; if (d>=EDGE) { se+=d; ne++; } if (i>f) s2+=Math.abs(L[i-1]-2*l+L[i+1]); }
    if (down) { const d=Math.abs(L[i+w]-l); st+=d; if (d>=EDGE) { se+=d; ne++; } if (mid) v2+=Math.abs(L[i-w]-2*l+L[i+w]); }
  }
  // 5x5 windows from running sums; 3x3 blur as it stands.
  let sd=0, hp=0;
  if (bw>4 && bh>4) {
    const S=new Float64Array(bw), Q=new Float64Array(bw);
    for (let y=y0;y<y1;y++) {
      const o=y*w+x0, old=o-5*w, full=y>=y0+4;
      for (let x=0;x<bw;x++) { const l=L[o+x]; let s=S[x]+l, q=Q[x]+l*l; if (y>=y0+5) { const k=L[old+x]; s-=k; q-=k*k; } S[x]=s; Q[x]=q; }
      if (!full) continue;
      let s=S[0]+S[1]+S[2]+S[3], q=Q[0]+Q[1]+Q[2]+Q[3];
      for (let x=4;x<bw;x++) { s+=S[x]; q+=Q[x]; const v=(q-s*s/25)/25; if (v>1e-9) sd+=Math.sqrt(v); s-=S[x-4]; q-=Q[x-4]; }
    }
  }
  if (bw>2 && bh>2) for (let y=y0+1;y<y1-1;y++) for (let i=y*w+x0+1,e=y*w+x1-1;i<e;i++) {
    const d=.75*L[i]-.125*(L[i-1]+L[i+1]+L[i-w]+L[i+w])-.0625*(L[i-w-1]+L[i-w+1]+L[i+w-1]+L[i+w+1]); hp+=d*d;
  }
  const pairs=(bw-1)*bh+bw*(bh-1), stripe=s2/((bw-2)*bh), stripe_v=v2/(bw*(bh-2));
  return {L50:percentile(hist,n,.5),L95:percentile(hist,n,.95),L5:percentile(hist,n,.05),lab:[round(sl/n,2),round(sa/n,2),round(sb/n,2)],C:round(sc/n,2),
    Y:round(sy/n/N,5),white80:round(w80/n,5),white70:round(w70/n,5),step:round(st/pairs,4),edge:ne ? round(se/ne,3) : null,edge_share:round(ne/pairs,5),
    stripe:round(stripe,4),stripe_v:round(stripe_v,4),aniso:stripe_v>0 ? round(stripe/stripe_v,3) : null,
    sd5:round(sd/((bw-4)*(bh-4)),4),hp3:round(Math.sqrt(hp/((bw-2)*(bh-2))),4)};
}
function compare(img,base,rects) {
  if (img.w!==base.w || img.h!==base.h) return {error:`sizes differ: ${img.w}x${img.h}, base ${base.w}x${base.h}`};
  const {w,h}=img, a=img.data, b=base.data, ca=img.ch, cb=base.ch, d=new Float32Array(w*h);     // -1: the same pixel
  for (let i=0,o=0,q=0;i<d.length;i++,o+=ca,q+=cb) {
    const r=a[o], g=a[o+1], k=a[o+2], R=b[q], G=b[q+1], K=b[q+2];
    if (r===R && g===G && k===K) { d[i]=-1; continue; }
    const f=x=>{ const j=x|0; return F[j]+(F[j+1]-F[j])*(x-j); };
    const dx=f(XR[r]+XG[g]+XB[k])-f(XR[R]+XG[G]+XB[K]), dy=f(YR[r]+YG[g]+YB[k])-f(YR[R]+YG[G]+YB[K]), dz=f(ZR[r]+ZG[g]+ZB[k])-f(ZR[R]+ZG[G]+ZB[K]);
    d[i]=Math.hypot(116*dy,500*(dx-dy),200*(dy-dz));
  }
  const of=([x0,y0,x1,y1])=>{
    const n=(x1-x0)*(y1-y0), hist=new Uint32Array(300*BINS); let px=0, seen=0, sum=0, bx=[x1,y1,x0,y0];
    for (let y=y0;y<y1;y++) for (let x=x0,i=y*w+x0;x<x1;x++,i++) { const e=d[i]; if (e<0) { hist[0]++; continue; }
      px++; sum+=e; if (e>SEEN) seen++; hist[Math.max(1,e*BINS|0)]++; if (x<bx[0]) bx[0]=x; if (x>=bx[2]) bx[2]=x+1; if (y<bx[1]) bx[1]=y; if (y>=bx[3]) bx[3]=y+1; }
    return {changed:round(px/n,6),px,seen:round(seen/n,6),dE:round(sum/n,4),dE95:percentile(hist,n,.95),box:px ? bx : null};
  };
  const r=of([0,0,w,h]); if (Object.keys(rects).length) r.boxes=Object.fromEntries(Object.entries(rects).map(([k,v])=>[k,of(v)]));
  return r;
}

// ---------- files ----------
// WebP as a PAM, by dwebp (libwebp: brew or apt install webp), else by a python3 that has Pillow.
const PILLOW="import sys;from PIL import Image;i=Image.open(sys.argv[1]).convert('RGBA');sys.stdout.buffer.write(b'P7\\nWIDTH %d\\nHEIGHT %d\\nDEPTH 4\\nENDHDR\\n'%i.size+i.tobytes())";
function unwebp(file) {
  const o={maxBuffer:1<<28,stdio:['ignore','pipe','pipe']};
  try { return execFileSync('dwebp',['-quiet','-pam',file,'-o','-'],o); } catch(e) { if (e.code!=='ENOENT') throw e; }
  try { return execFileSync('python3',['-c',PILLOW,file],o); } catch(e) { throw new Error('reading WebP needs dwebp or a python3 with Pillow: '+String(e.stderr||e.message).trim().split('\n').pop()); }
}
function read(file) {
  if (!file.endsWith('.webp')) return PNG.decode(fs.readFileSync(file));
  const pam=unwebp(file), end=pam.indexOf('ENDHDR\n')+7, head=pam.latin1Slice(0,end);
  const w=+/WIDTH (\d+)/.exec(head)[1], h=+/HEIGHT (\d+)/.exec(head)[1];
  return {w,h,ch:4,data:new Uint8Array(pam.subarray(end))};
}
const pixelHash=({w,h,ch,data})=>{
  let rgb=data; if (ch===4) { rgb=new Uint8Array(w*h*3); for (let i=0,o=0;o<rgb.length;i+=4,o+=3) { rgb[o]=data[i]; rgb[o+1]=data[i+1]; rgb[o+2]=data[i+2]; } }
  return crypto.createHash('sha256').update(`${w}x${h} `).update(rgb).digest('hex').slice(0,16);
};

// ---------- what a worker does ----------
const TASKS={
  picture({file,boxes,ratios,base,keep,bare}) {
    const img=read(file), {w,h}=img, out={};
    if (!bare) {
      const all=lab(img); Object.assign(out,{w,h,pixels:pixelHash(img),...measure(img,all,[0,0,w,h])});
      const fits={};
      if (boxes) { out.boxes={};
        for (const [k,b] of Object.entries(boxes)) {
          const ok=Array.isArray(b) && b.length===4 && b.every(Number.isInteger) && b[0]>=0 && b[1]>=0 && b[2]<=w && b[3]<=h && b[2]-b[0]>4 && b[3]-b[1]>4;
          if (ok) { fits[k]=b; out.boxes[k]={at:b,...measure(img,all,b)}; } else out.boxes[k]={error:`box ${JSON.stringify(b)} is not at least 5x5 whole pixels inside ${w}x${h}`};
        } }
      if (ratios) out.ratios=Object.fromEntries(Object.entries(ratios).map(([k,[s,l]])=>{ const a=out.boxes?.[s]?.Y, b=out.boxes?.[l]?.Y; return [k,a!=null && b>0 ? round(a/b,4) : null]; }));
      if (base) out.diff=compare(img,base,fits);
    }
    let shared=null;
    if (keep) { shared={w,h,ch:img.ch,data:new Uint8Array(new SharedArrayBuffer(img.data.length))}; shared.data.set(img.data); }
    return {out,shared};
  },
  // Part of a film: differences that end at frames from..to-1. Sums per pixel, to be added up with the other parts'.
  film({files,from,to}) {
    let w=0, h=0; const get=i=>{ const m=read(files[i]); if (w && (m.w!==w || m.h!==h)) throw new Error(`frame ${i} is ${m.w}x${m.h}, the one before ${w}x${h}: the page changed the size of its canvas`); w=m.w; h=m.h; return lightness(m); };
    let a=get(from-1), b=get(from), c=null;
    const n=w*h, first=new Float32Array(n), second=new Float32Array(n), lo=Float32Array.from(a), hi=Float32Array.from(a), by=[];
    for (let t=from;t<to;t++) {
      c=t+1<files.length ? get(t+1) : null; let s=0;
      for (let i=0;i<n;i++) { const l=b[i], d=Math.abs(l-a[i]); first[i]+=d; s+=d; if (l<lo[i]) lo[i]=l; else if (l>hi[i]) hi[i]=l; if (c) second[i]+=Math.abs(a[i]-2*l+c[i]); }
      by.push(round(s/n,3)); a=b; b=c;
    }
    return {w,h,first,second,lo,hi,by,move:[first,second,lo,hi].map(x=>x.buffer)};
  },
};
// Worker threads that run one file's tasks, {name: task => result}. A result may hand over its buffers in "move".
function serve(file,tasks) {
  if (W.isMainThread || W.workerData!==file) return;
  W.parentPort.on('message',({id,kind,task})=>{ let r; try { r=tasks[kind](task); } catch(e) { r={error:String(e.message).slice(0,300)}; } const move=r.move||[]; delete r.move; W.parentPort.postMessage({id,r},move); });
}
function pool(size,file=__filename) {
  const idle=[], wait=[], open=new Map(), all=[]; let id=0;
  const next=()=>{ while (wait.length && (idle.length || all.length<size)) { const w=idle.pop()||start(), [msg,done]=wait.shift(); open.set(msg.id,{w,done}); w.postMessage(msg); } };
  const start=()=>{ const w=new W.Worker(file,{workerData:file}); all.push(w);
    w.on('message',({id,r})=>{ const o=open.get(id); open.delete(id); idle.push(w); o.done(r); next(); });
    w.on('error',e=>{ w.why=e.message; });
    w.on('exit',code=>{ if (all.includes(w)) all.splice(all.indexOf(w),1); if (idle.includes(w)) idle.splice(idle.indexOf(w),1);
      for (const [k,o] of open) if (o.w===w) { open.delete(k); o.done({error:'worker ended: '+(w.why||code)}); } next(); }); return w; };
  return {run:(kind,task)=>new Promise(done=>{ wait.push([{id:id++,kind,task},done]); next(); }),close:()=>Promise.all(all.map(w=>w.terminate()))};
}
serve(__filename,TASKS);

// ---------- a run ----------
// Boxes of a job: plain ones, and under a text those for pictures whose out contains it.
function pick(list,out) {
  const r={}; for (const o of list) for (const [k,v] of Object.entries(o||{})) if (v && !Array.isArray(v) && typeof v==='object') { if (out.includes(k)) Object.assign(r,v); } else r[k]=v;
  return Object.keys(r).length ? r : null;
}
// The pictures of a run with their file, view and boxes, in the order of the job file.
function pictures(out,extra={}) {
  const res=JSON.parse(fs.readFileSync(path.join(out,'results.json'),'utf8'));
  let raw={}; try { raw=JSON.parse(fs.readFileSync(path.join(out,'jobs.json'),'utf8')); } catch(_) {}
  const d=raw.defaults||{}, given=(Array.isArray(raw) ? raw : raw.jobs||[]).flatMap(j=>{ const b=j.build??d.build; return Array.isArray(b) ? b.map(()=>j) : [j]; });      // one per build, as run.js counts them, also when the builds stand in the defaults
  return res.jobs.filter(j=>j.type==='render').sort((a,b)=>a.i-b.i).map(j=>{
    const o={...d,...given[j.i]}, stem=path.join(out,j.out).replace(/\.png$/,''), has=f=>fs.existsSync(f);
    let file=[stem+'.raw.png',stem+'.raw.webp',stem+'.png'].find(has); if (!/raw/.test(file?.slice(stem.length)) && has(stem+'.raw.delta.webp')) file=null;     // lossless.js unpack first
    const [beach,q='']=String(j.route).split('?'), hour=new URLSearchParams(q).get('h');
    return {out:j.out,name:j.name,build:String(j.build||j.dir||''),sha:j.sha,route:j.route,beach,hour,size:j.size,clock:j.clock,at:j.at ?? null,hide:j.hide||null,ok:j.ok,file,from:file===stem+'.png' ? 'page' : 'raw',
      view:JSON.stringify([beach,hour,j.size,j.clock,j.at ?? null,j.zoom||null,j.frames||0,j.step||null]),against:o.against||null,
      boxes:pick([d.boxes,o.boxes,extra.boxes],j.out),ratios:pick([d.ratios,o.ratios,extra.ratios],j.out),film:o.film ? stem+'.film' : null,frames:o.film?.frames,refs:o.refs?.length ? [].concat(o.refs) : null,refs_crop:o.refs_crop||null};
  });
}
// The base of every picture, by the rule at the top.
function bases(list,other) {
  const first=new Map(); for (const p of other||list) if (p.ok && p.file && !first.has(p.view)) first.set(p.view,p);
  const of=p=>{ const b=!other && p.against ? list.find(x=>x.out===p.against) : first.get(p.view); return b && b!==p && b.ok && b.file ? b : null; };
  return list.map(p=>{ const b=of(p), been=new Set([p]); for (let x=b;x;x=other ? null : of(x)) { if (been.has(x)) return null; been.add(x); } return b; });   // no going round in circles
}
// Frames per part of a film of n frames. film.js, which sums while the film runs, uses the same parts.
const filmPart=n=>Math.max(4,Math.ceil((n-1)/12));
function summed(dir) {
  let s; try { s=JSON.parse(fs.readFileSync(path.join(dir,'sums.json'),'utf8')); } catch(_) { return null; } if (s.error) return s;
  const b=fs.readFileSync(path.join(dir,'sums.f32')), n=s.w*s.h; if (b.length!==16*n) return {error:'sums.f32 is cut off'};
  const all=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)); ['first','second','lo','hi'].forEach((k,i)=>{ s[k]=all.subarray(i*n,(i+1)*n); }); return s;
}
async function film(P,dir,boxes,frames,before) {
  const files=fs.existsSync(dir) ? fs.readdirSync(dir).filter(f=>/^\d+\.(png|webp)$/.test(f)).sort().map(f=>path.join(dir,f)) : [], sums=summed(dir), n=sums?.frames||files.length;
  if (sums?.error) return {error:sums.error};
  // run.js keeps every tenth frame only, after the film was measured: those numbers stay.
  if (frames && n!==frames) return before?.frames===frames ? before : {error:`${n} of ${frames} frames in ${path.basename(dir)}`};
  if (n<3) return {error:`${n} frames in ${path.basename(dir)}: a film needs 3`};
  const size=filmPart(n), cuts=[]; if (!sums) for (let f=1;f<n;f+=size) cuts.push([f,Math.min(n,f+size)]);
  const has=k=>fs.existsSync(path.join(dir,k+'.png')), masks=['no-water','no-surf'].filter(has);
  const [hidden,last,...parts]=await Promise.all([Promise.all(masks.map(k=>P.run('picture',{file:path.join(dir,k+'.png'),bare:true,keep:true}))),
    P.run('picture',{file:files[files.length-1],bare:true,keep:true}),...cuts.map(([from,to])=>P.run('film',{files,from,to}))]);
  const bad=[...hidden,last,...parts].find(p=>p.error); if (bad) return {error:bad.error};
  if (sums) parts.push(sums);
  const {w,h,first,second,lo,hi}=parts[0], px=w*h;
  for (const p of parts.slice(1)) { if (p.w!==w || p.h!==h) return {error:'the page changed the size of its canvas during the film'};
    for (let i=0;i<px;i++) { first[i]+=p.first[i]; second[i]+=p.second[i]; if (p.lo[i]<lo[i]) lo[i]=p.lo[i]; if (p.hi[i]>hi[i]) hi[i]=p.hi[i]; } }
  const end=lightness({w,h,ch:last.shared.ch,data:last.shared.data});
  for (let i=0;i<px;i++) { first[i]/=n-1; second[i]/=2*(n-2); lo[i]=Math.min(lo[i],end[i]); hi[i]=Math.max(hi[i],end[i]); }
  const over=test=>{ const a=new Uint32Array(101*BINS), b=new Uint32Array(201*BINS); let k=0, sa=0, sb=0;
    for (let i=0;i<px;i++) if (test(i)) { k++; sa+=first[i]; sb+=second[i]; a[first[i]*BINS|0]++; b[second[i]*BINS|0]++; }
    return {share:round(k/px,5),flicker:k ? percentile(a,k,.95) : null,mean:round(sa/k,3),jitter:k ? percentile(b,k,.95) : null,jitter_mean:round(sb/k,3)}; };
  const out={frames:n,w,h};
  masks.forEach((name,m)=>{ const a=lab(hidden[m].shared), L=a.L.slice(), A=a.A.slice(), B=a.B.slice(), c=lab(last.shared);
    out[name.slice(3)]=hidden[m].shared.w!==w ? {error:'mask of another size'} : over(i=>Math.hypot(L[i]-c.L[i],A[i]-c.A[i],B[i]-c.B[i])>MASK); });
  if (!masks.length) out.moving=over(i=>hi[i]-lo[i]>MOVES);
  out.wave=masks.includes('no-water') ? 'water' : masks.length ? 'surf' : 'moving';
  if (boxes) out.boxes=Object.fromEntries(Object.entries(boxes).filter(([,b])=>b[0]>=0 && b[1]>=0 && b[2]<=w && b[3]<=h).map(([k,[x0,y0,x1,y1]])=>[k,over(i=>{ const x=i%w, y=(i-x)/w; return x>=x0 && x<x1 && y>=y0 && y<y1; })]));
  out.by_frame=parts.flatMap(p=>p.by);
  return out;
}
// Measures a run and writes its metrics.json. opts: against (folder), extra {boxes,ratios}, jobs (workers).
async function run(out,{against=null,extra={},jobs=WORKERS}={}) {
  let old={}; try { old=JSON.parse(fs.readFileSync(path.join(out,'metrics.json'),'utf8')).pictures; } catch(_) {}
  const t0=performance.now(), list=pictures(out,extra), other=against ? pictures(against) : null, base=bases(list,other);
  const P=pool(Math.max(1,jobs)), need=new Set(base.filter(Boolean)), memo=new Map(), once=(p,f)=>memo.get(p)||(memo.set(p,f()),memo.get(p));
  // A picture waits for its base, which stays in memory that all workers share.
  const one=p=>once(p,async()=>{
    if (!p.ok || !p.file) return {error:p.ok ? 'no picture (packed as a difference? lossless.js unpack)' : 'the job failed'};
    const b=base[list.indexOf(p)], from=b && await (other ? once(b,()=>P.run('picture',{file:b.file,bare:true,keep:true})) : one(b));
    const r=await P.run('picture',{file:p.file,boxes:p.boxes,ratios:p.ratios,base:from?.shared,keep:!other && need.has(p)});
    if (b && r.out) r.out.diff={base:other ? path.join(path.relative(out,against),b.out) : b.out,...from.shared ? r.out.diff : {error:'the base could not be read'}};
    return r;
  });
  if (!other) need.forEach(one);
  const results=await Promise.all(list.map(one));
  const seen=new Map(); list.forEach((p,i)=>{ const o=results[i].out; if (!o) return; if (seen.has(o.pixels)) o.same_as=seen.get(o.pixels); else seen.set(o.pixels,p.out); });
  const films=new Map(); for (const p of list) if (p.film && p.ok) films.set(p,await film(P,p.film,p.boxes,p.frames,old[p.out]?.film));
  P.close();
  const about={what:'numbers per picture, defined at the top of research/lab/render/metrics.js',version:1,edge:EDGE,seen:SEEN,against:against ? path.resolve(against) : null,pictures:list.length,seconds:round((performance.now()-t0)/1000,2)};
  const rows=list.map((p,i)=>[p.out,{from:p.from,build:p.build,route:p.route,size:p.size,clock:p.clock,at:p.at,hide:p.hide,...results[i].out||{error:results[i].error},...films.has(p) ? {film:films.get(p)} : {}}]);
  fs.writeFileSync(path.join(out,'metrics.json'),`{"about":${JSON.stringify(about)},\n"pictures":{\n${rows.map(([k,v])=>JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')}\n}}\n`);
  return {about,pictures:Object.fromEntries(rows)};
}
function table({pictures}) {
  const cols=[['L50','L50'],['L95','L95'],['b*',r=>r.lab?.[2]],['>80 %',r=>pc(r.white80)],['>70 %',r=>pc(r.white70)],['step','step'],['edge','edge'],['stripe','stripe'],['aniso','aniso'],['sd5','sd5'],['hp3','hp3'],
    ['changed %',r=>r.diff ? r.diff.error || (r.diff.px ? pc(r.diff.changed) : 'same') : ''],['seen %',r=>pc(r.diff?.seen)],['dE','dE'],['dE95','dE95'],['flicker','flicker'],['jitter','jitter']];
  const pc=x=>x==null ? '' : (100*x).toFixed(2), rows=[['picture',...cols.map(c=>c[0])]];
  const add=(name,r)=>{ const f=r.film ? r.film[r.film.wave]||r.film : r; rows.push([name,...r.error ? [r.error] : cols.map(([t,k])=>typeof k==='function' ? k(r) : t==='dE' || t==='dE95' ? r.diff?.[k] : t==='flicker' || t==='jitter' ? f[k] : r[k])].map(x=>x==null ? '' : typeof x==='number' ? x.toFixed(2) : String(x))); };
  for (const [out,r] of Object.entries(pictures)) { add(out.replace(/\.png$/,''),r); for (const [k,b] of Object.entries(r.boxes||{})) add('  '+k,{...b,diff:r.diff?.boxes?.[k],...r.film?.boxes?.[k]}); for (const [k,v] of Object.entries(r.ratios||{})) rows.push([`  ${k}: shade/lit ${v}`]); }
  const wide=rows[0].map((_,i)=>Math.max(...rows.filter(r=>r.length>2).map(r=>(r[i]||'').length)));
  return rows.map(r=>r.map((x,i)=>r.length<3 ? x : i ? x.padStart(wide[i]) : x.padEnd(wide[0])).join('  ').trimEnd()).join('\n');
}
module.exports={run,serve,WORKERS,pictures,bases,table,read,pixelHash,lab,lightness,measure,compare,film,filmPart,lightnessTables:[F,Float64Array.from(YR),Float64Array.from(YG),Float64Array.from(YB)],pool};

if (require.main===module && W.isMainThread) {
  const a=process.argv.slice(2), opt=k=>{ const i=a.indexOf(k); return i<0 ? null : a.splice(i,2)[1]; }, flag=k=>{ const i=a.indexOf(k); return i>=0 && !!a.splice(i,1); };
  const against=opt('--against'), boxes=opt('--boxes'), jobs=opt('--jobs'), quiet=flag('--quiet');
  if (a.length!==1 || a[0].startsWith('-')) { console.error('usage: node metrics.js OUT [--against OUT2] [--boxes boxes.json] [--jobs N] [--quiet]'); process.exit(2); }
  run(a[0],{against,extra:boxes ? JSON.parse(fs.readFileSync(boxes,'utf8')) : {},...jobs ? {jobs:+jobs} : {}})
    .then(r=>{ if (!quiet) console.log(table(r)); console.log(`${r.about.pictures} pictures in ${r.about.seconds} s: ${path.join(a[0],'metrics.json')}`); })
    .catch(e=>{ console.error('metrics.js:',e.message); process.exit(1); });
}
