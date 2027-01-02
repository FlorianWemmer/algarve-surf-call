#!/usr/bin/env node
// All pictures of a run on one sheet, and the boxes of its jobs side by side at full size.
//
//   node research/lab/render/sheet.js OUT [--wait]      --wait: opens its browser, then waits for a line on stdin (run.js)
//
// Writes OUT/sheet.webp: every view small, one row per view, one column per build (or whatever else the job file varies: a
// parameter in the route, hide), with the numbers of metrics.json if it is there. When all variants do not fit beside each
// other a row goes on below; every picture carries its own label. A run with one picture per view has one row per beach and hour.
// Made for an overview: reduced and at quality 90, so judge colour, edges and texture from the originals. A sheet higher than
// 12000 pixels goes on in sheet-2.webp.
// Writes OUT/sheet-boxes.webp (or .png without cwebp) with the boxes in metrics.json: the crops, one pixel for one pixel and
// lossless, so these may be judged like the originals.
// Writes OUT/sheet-refs.webp when the job file names reference photos ("refs", refs.js): the photos with their credit, then the
// renders, all equally high. The photos are other people's, freely licensed and only made smaller.
// Needs the kit's Chrome (chrome.js, env CHROME); it lays out and encodes the sheets, no graphics card is used.
const fs=require('fs'), path=require('path'), {pathToFileURL}=require('url'), {spawnSync}=require('child_process');
const {isMainThread}=require('worker_threads'), os=require('os'), C=require('./chrome.js'), M=require('./metrics.js'), R=require('./refs.js'), PNG=require('./png.js');
const WIDTH=2400, HIGHEST=12000, esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const by=(list,f)=>{ const m=new Map(); for (const x of list) { const k=f(x); if (!m.has(k)) m.set(k,[]); m.get(k).push(x); } return m; };

// What tells the pictures of one view apart: the first folder of their out if that is tidy, else build, parameters and hide.
function variants(list) {
  const q=p=>String(p.route).split('?')[1]?.split('&').filter(x=>!x.startsWith('h=')).join('&')||'', folder=p=>p.out.includes('/') ? p.out.split('/')[0] : '';
  const full=p=>[p.build,q(p),p.hide||''].join('|'), count=f=>new Set(list.map(f)).size, unique=f=>new Set(list.map(p=>f(p)+'\n'+p.view)).size===list.length;
  const key=unique(folder) && count(folder)<=count(full) ? folder : full;
  const only=f=>new Set(list.map(f)).size===1, short=b=>/^[0-9a-f]{12,}$/.test(b) ? b.slice(0,8) : b.replace(/^origin\//,'');
  for (const g of by(list,key).values()) { const f=new Set(g.map(folder)), name=f.size===1 && [...f][0].length<30 ? [...f][0] : '';
    for (const p of g) p.label=[name,only(x=>x.build) && name ? '' : short(p.build),q(p),p.hide ? 'without '+p.hide : ''].filter(Boolean).join(' · ')||p.out; }
  return list;
}
const where=p=>`${p.beach} ${p.hour ? p.hour+':00' : ''}`.trim(), when=p=>p.at!=null ? `at ${p.at>0 ? '+' : ''}${p.at}` : '';
const pc=x=>x==null ? '' : x===0 ? '0 %' : x<.001 ? '<0.1 %' : (100*x).toFixed(1)+' %';
function numbers(r) {
  if (!r) return '';
  if (r.error) return esc(r.error);
  const a=`L ${Math.round(r.L50)} / ${Math.round(r.L95)}, white ${pc(r.white80)}, stripe ${r.stripe.toFixed(2)}`, d=r.diff;
  return a+(!d ? '' : d.error ? '<br>'+esc(d.error) : d.px ? `<br>changed ${pc(d.changed)}, seen ${pc(d.seen)}, dE ${d.dE.toFixed(2)}` : '<br><b>same as the base</b>');
}
const size=(file,cache=new Map())=>{ if (!cache.has(file)) { const b=Buffer.alloc(32), f=fs.openSync(file); fs.readSync(f,b,0,32,0); fs.closeSync(f);
  cache.set(file,b.latin1Slice(12,16)==='VP8L' ? [(b.readUInt32LE(21)&0x3fff)+1,((b.readUInt32LE(21)>>>14)&0x3fff)+1] : [b.readUInt32BE(16),b.readUInt32BE(20)]); } return cache.get(file); };

// The small pictures of the overview are made by worker threads, each pixel the mean of the area it covers, as Chrome's own
// reduction is nearly. Chrome took 4 to 8 s to draw 30 full-size ones into a sheet (2 Jan 2027, the farm's Mac at work).
M.serve(__filename,{small({file,w,h,to}) {
  const {w:W0,h:H0,ch,data}=M.read(file);
  const spans=(n,from)=>Array.from({length:n},(_,k)=>{ const a=k*from/n, b=(k+1)*from/n, i0=Math.floor(a), i1=Math.min(from,Math.ceil(b-1e-9)); return [i0,Float32Array.from({length:i1-i0},(_,i)=>(Math.min(b,i0+i+1)-Math.max(a,i0+i))*n/from)]; });
  const X=spans(w,W0), row=new Float32Array(w*3), out=new Uint8Array(w*h*3); let q=0;
  for (const [y0,wy] of spans(h,H0)) { row.fill(0);
    for (let j=0;j<wy.length;j++) { const at=(y0+j)*W0*ch, f=wy[j];
      for (let x=0,o=0;x<w;x++,o+=3) { const [x0,wx]=X[x]; let r=0, g=0, b=0; for (let i=0,p=at+x0*ch;i<wx.length;i++,p+=ch) { const k=wx[i]; r+=k*data[p]; g+=k*data[p+1]; b+=k*data[p+2]; } row[o]+=f*r; row[o+1]+=f*g; row[o+2]+=f*b; } }
    for (let i=0;i<row.length;i++) out[q++]=row[i]+.5; }
  fs.writeFileSync(to,PNG.encode({w,h,ch:3,data:out},1,[1])); return {};
}});
function overview(list,M_,small) {
  const rows=[], one=[...by(list,p=>p.view).values()].every(g=>g.length===1), area=one ? 110000 : 66000;
  const cell=(file,label,text)=>{ const [w,h]=size(file), s=Math.min(1,Math.sqrt(area/(w*h))), cw=Math.round(w*s), ch=Math.round(h*s);
    return {w:cw+12,h:ch+66,html:`<figure style="width:${cw}px"><img src="${pathToFileURL(s<1 ? small(file,cw,ch) : file)}" width=${cw} height=${ch}><figcaption><b>${esc(label)}</b><br>${text}</figcaption></figure>`}; };
  const groups=one ? by(list,p=>where(p)+' · '+p.clock) : by(list,p=>p.view);
  for (const g of groups.values()) { const p=g[0];
    rows.push({title:one ? `${where(p)} · ${p.clock}` : [where(p),p.size,when(p),p.clock,g[0].out.split('/').pop().replace('.png','')].filter(Boolean).join(' · '),
      cells:g.map(x=>cell(x.file,one ? [x.size,when(x),x.out.split('/').slice(-2).join('/').replace('.png','')].filter(Boolean).join(' · ') : x.label,numbers(M_[x.out])))}); }
  for (const p of list) if (p.film && fs.existsSync(p.film)) {
    const f=fs.readdirSync(p.film).filter(x=>/^\d+\.(png|webp)$/.test(x)).sort(), r=M_[p.out]?.film, w=r?.[r.wave];
    const shown=f.filter(x=>parseInt(x)%10===0);
    rows.push({title:`Film of ${p.out.replace('.png','')}${w ? `: flicker ${w.flicker}, jitter ${w.jitter} on ${pc(w.share)} of the picture (${r.wave}), ${r.frames} frames` : r?.error ? ': '+r.error : ''}`,cells:shown.map(x=>cell(path.join(p.film,x),'frame '+parseInt(x),''))}); }
  return rows;
}
function crops(list,M_) {
  const rows=[], first=new Map();
  for (const p of list) for (const [k,r] of Object.entries(M_[p.out]?.boxes||{})) { if (r.error) continue;
    const b=r.at, key=p.view+'\n'+k; let row=first.get(key); if (!row) { row={title:`${k} · ${[where(p),p.size,when(p)].filter(Boolean).join(' · ')} · [${b}]`,cells:[]}; first.set(key,row); rows.push(row); }
    const w=b[2]-b[0], h=b[3]-b[1], wide=Math.max(w,170);
    row.cells.push({w:wide+12,h:h+66,crop:{file:p.file,box:b},html:`<figure style="width:${wide}px"><div class=crop style="width:${w}px;height:${h}px;background:url('${pathToFileURL(p.file)}') -${b[0]}px -${b[1]}px no-repeat"></div><figcaption><b>${esc(p.label)}</b><br>${numbers({...r,diff:M_[p.out].diff?.boxes?.[k]})}</figcaption></figure>`}); }
  return rows;
}
// Photos and renders at the same height, one block for each set of refs. Quotes the folder's points from the README.
const HIGH=560;
function beside(list,dir) {
  const rows=[], must=R.load().must;
  for (const [key,g] of by(list.filter(p=>p.refs),p=>JSON.stringify(p.refs))) {
    const photos=R.put(R.resolve(JSON.parse(key)),dir), folders=[...new Set(photos.map(x=>x.entry.folder))];
    const cell=(file,w,h,text,[x0,y0,x1,y1]=[0,0,w,h])=>{ const s=HIGH/(y1-y0), cw=Math.round((x1-x0)*s); return {w:cw+12,h:HIGH+110,html:`<figure style="width:${cw}px"><div style="position:relative;overflow:hidden;width:${cw}px;height:${HIGH}px"><img src="${pathToFileURL(file)}" style="position:absolute;width:${w*s}px;height:${h*s}px;left:${-x0*s}px;top:${-y0*s}px"></div><figcaption>${text}</figcaption></figure>`}; };
    rows.push({title:'Against '+folders.join(', '),note:folders.map(f=>must[parseInt(f)]).filter(Boolean).map(m=>`<b>${esc(m.title)}, every render must show:</b><ul>${m.points.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`).join(''),notes:folders.reduce((a,f)=>a+30+17*Math.ceil((must[parseInt(f)]?.points.length||0)*1.3),0),
      cells:[...photos.map(x=>cell(x.file,x.w,x.h,`<b>PHOTO</b> ${esc(x.entry.file.split('/').pop())}<br>Copy: ${esc(x.entry.copy_this||x.entry.shows||'')}<br><small>${esc(R.credit(x.entry.credit))}</small>`)),
        ...g.map(p=>{ const [w,h]=size(p.file), c=p.refs_crop, ok=Array.isArray(c) && c.length===4 && c[0]>=0 && c[1]>=0 && c[2]<=w && c[3]<=h && c[2]-c[0]>=40 && c[3]-c[1]>=40; return cell(p.file,w,h,`<b>RENDER</b> ${esc(p.label)}<br>${esc([where(p),p.size,when(p),p.out.split('/').pop().replace('.png','')].filter(Boolean).join(' · '))}${c ? ok ? `<br>cut to [${c}]` : `<br>refs_crop [${esc(c)}] does not lie in ${w}x${h}: whole picture` : ''}`,ok ? c : undefined); })]});
  }
  return rows;
}
const CSS=`body{margin:0;padding:12px;background:#8c8c8c;color:#000;font:12px/15px -apple-system,"Segoe UI","DejaVu Sans",sans-serif}h2{font-size:15px;line-height:20px;margin:10px 0 4px}
section{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:flex-start}figure{margin:0}img,.crop{display:block}figcaption{min-height:45px;padding-top:3px;overflow-wrap:anywhere}`;
// Rows onto pages of at most HIGHEST; each row wraps at WIDTH.
function pages(rows) {
  const out=[[]]; let high=0;
  for (const r of rows) { let x=0, line=0, h=34+(r.notes||0); for (const c of r.cells) { if (x && x+c.w>WIDTH-24) { h+=line+8; x=line=0; } x+=c.w; line=Math.max(line,c.h); } h+=line;
    if (high && high+h>HIGHEST) { out.push([]); high=0; } out[out.length-1].push(r); high+=h; }
  return out;
}
const width=rows=>Math.min(WIDTH,24+Math.max(400,...rows.map(r=>r.cells.reduce((a,c)=>a+c.w,0))));

const browser=()=>C.playwright().chromium.launch({...C.launchOptions(),args:['--disable-gpu','--force-color-profile=srgb','--no-sandbox','--allow-file-access-from-files']});
async function run(out,launch=null) {
  const t0=performance.now(), list=variants(M.pictures(out).filter(p=>p.ok && p.file)); if (!list.length) return [];
  // A wrong name among the refs costs its own sheet, never the others.
  const photos=fs.mkdtempSync(path.join(os.tmpdir(),'refs-')), said=path.join(out,'sheet-refs.txt'); let against=[]; fs.rmSync(said,{force:true});
  if (list.some(p=>p.refs)) try { against=pages(beside(list,photos)); } catch(e) { fs.writeFileSync(said,`No sheet-refs.webp: ${e.message}\n`); console.error('sheet.js: '+e.message); }
  let numbers={}, about=''; try { numbers=JSON.parse(fs.readFileSync(path.join(out,'metrics.json'),'utf8')).pictures; about='. Below each picture: median and 95th percentile of L*, pixels above L* 80, stripe score; then what changed against the first of its view'; } catch(_) {}
  const title=`${path.basename(path.resolve(out))}: ${list.length} pictures${about}`, made=[], tiny=[], small=(file,w,h)=>{ const to=path.join(photos,`s${tiny.length}.png`); tiny.push({file,w,h,to}); return to; };
  const jobs=[...pages(overview(list,numbers,small)).map((rows,i)=>({name:'sheet'+(i ? '-'+(i+1) : ''),rows,lossy:true})),...against.map((rows,i)=>({name:'sheet-refs'+(i ? '-'+(i+1) : ''),rows,lossy:true,refs:true})),...pages(crops(list,numbers)).filter(r=>r.length).map((rows,i)=>({name:'sheet-boxes'+(i ? '-'+(i+1) : ''),rows}))];
  launch=launch||browser(); launch.catch(()=>{});
  const P=M.pool(Math.min(M.WORKERS,tiny.length||1),__filename), bad=(await Promise.all(tiny.map(t=>P.run('small',t)))).find(r=>r.error); P.close();
  const b=await launch; if (bad) { await b.close(); throw new Error(bad.error); }
  try {
    await Promise.all(jobs.map(async({name,rows,lossy,refs})=>{
      const html=path.join(out,name+'.html'), p=await b.newPage({viewport:{width:width(rows),height:900},deviceScaleFactor:1});
      fs.writeFileSync(html,`<!doctype html><meta charset=utf-8><title>${esc(title)}</title><style>${CSS}</style><p>${esc(refs ? title.split(':')[0]+': reference photos beside the renders, all equally high; scale and crop differ. Take shape, light and mechanics from the photos, not the colour of the water. The photos are only made smaller.' : lossy ? title : title.split(':')[0]+': the boxes, one pixel for one pixel, lossless')}</p>`+rows.map(r=>`<h2>${esc(r.title)}</h2>${r.note||''}<section>${r.cells.map(c=>c.html).join('')}</section>`).join(''));
      try {
        await p.goto(pathToFileURL(path.resolve(html)).href,{waitUntil:'load'});
        await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
        const box=await p.evaluate(()=>({x:0,y:0,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,scale:1}));
        await p.setViewportSize({width:box.width,height:box.height});      // drawn once: a picture beyond the window is drawn again for it
        const cdp=await p.context().newCDPSession(p), shot=await cdp.send('Page.captureScreenshot',{format:lossy ? 'webp' : 'png',...lossy ? {quality:90} : {},optimizeForSpeed:true,clip:box,captureBeyondViewport:true});
        const file=path.join(out,name+(lossy ? '.webp' : '.png')); fs.writeFileSync(file,Buffer.from(shot.data,'base64')); let last=file;
        if (!lossy) { const w=file.replace(/png$/,'webp'); if (spawnSync('cwebp',['-quiet','-lossless','-exact','-z','2',file,'-o',w]).status===0) { fs.rmSync(file); last=w; } }
        made.push({file:last,w:box.width,h:box.height,bytes:fs.statSync(last).size,...lossy ? {} : {crops:(await p.$$eval('.crop',l=>l.map(e=>{ const r=e.getBoundingClientRect(); return [r.x,r.y]; }))).map((at,i)=>({at,...rows.flatMap(r=>r.cells)[i].crop}))}});
      } finally { fs.rmSync(html,{force:true}); await p.close(); }
    }));
  } finally { await b.close(); fs.rmSync(photos,{recursive:true,force:true}); }
  made.seconds=(performance.now()-t0)/1000; return made.sort((a,b)=>a.file<b.file ? -1 : 1), made;
}
module.exports={run};
if (require.main===module && isMainThread) {
  const wait=process.argv[3]==='--wait', early=wait ? browser() : null; early?.catch(()=>{});
  if (!process.argv[2]) { console.error('usage: node sheet.js OUT'); process.exit(2); }
  // Nothing to do after all, or run.js is gone: stdin ends without a line.
  const go=!wait ? Promise.resolve(true) : new Promise(r=>{ process.stdin.once('data',()=>r(true)); process.stdin.once('end',()=>r(false)); });
  go.then(async yes=>{ if (!yes) { await (await early).close(); process.exit(0); } return run(process.argv[2],early); }).then(m=>{ for (const s of m) console.log(`${s.file}  ${s.w}x${s.h}  ${(s.bytes/1e6).toFixed(2)} MB`); console.log(`sheets in ${(m.seconds||0).toFixed(1)} s`); return early?.then(b=>b.close()).catch(()=>{}); }).then(()=>process.exit(0)).catch(e=>{ console.error('sheet.js:',e.message); process.exit(1); });
}
