// A film's frames, measured and packed in the page while it runs. Before 2 Jan 2027 every frame went through PNG three times
// (page, disk, metrics.js) and once more into WebP: 42 films kept all cores busy for minutes afterwards.
//
//   const f=await film.into(page,dir,{frames,keep}); ... page: await __film.take(name,bytes,w,h,row,bgra), await __film.end() ... f.close()
//
// In dir afterwards: every tenth frame and the last ("keep": all), no-surf.png and no-water.png, and sums.json with sums.f32:
// per pixel the summed first and second differences of L*, the lowest and the highest, added up in the same parts and the same
// order as metrics.js does from files, with its tables, so the numbers are the same to the last digit. Env PACK: frames as
// Chrome's lossless WebP (half the PNG), each decoded again and compared with what was drawn; otherwise, or if one differs, PNG.
const fs=require('fs'), path=require('path'), M=require('./metrics.js');

function PAGE({n,size,keep,webp,tables}) {
  const real=(b)=>new Float64Array(Uint8Array.from(atob(b),c=>c.charCodeAt(0)).buffer), [F,YR,YG,YB]=tables.map(real);
  let w=0, h=0, count=0, a=null, b=null, part=null, all=null, error=null, open=[]; const by=[];
  const b64=u=>{ if (u.toBase64) return u.toBase64(); let s=''; for (let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s); };
  function step(t,c) {                       // the differences that end at frame t; c is the frame after it
    const px=w*h; if ((t-1)%size===0) part={first:new Float32Array(px),second:new Float32Array(px),lo:Float32Array.from(a),hi:Float32Array.from(a)};
    const {first,second,lo,hi}=part; let s=0;
    for (let i=0;i<px;i++) { const l=b[i], d=Math.abs(l-a[i]); first[i]+=d; s+=d; if (l<lo[i]) lo[i]=l; else if (l>hi[i]) hi[i]=l; if (c) second[i]+=Math.abs(a[i]-2*l+c[i]); }
    by.push(+(s/px).toFixed(3));
    if (t%size===0 || t===n-1) { if (!all) all=part; else for (let i=0;i<px;i++) { all.first[i]+=first[i]; all.second[i]+=second[i]; if (lo[i]<all.lo[i]) all.lo[i]=lo[i]; if (hi[i]>all.hi[i]) all.hi[i]=hi[i]; } part=null; }
  }
  function measure(d,W,H,i) {
    if (error) return; if (i!==count) { error=`frame ${i} came after frame ${count-1}`; return; }
    if (i && (W!==w || H!==h)) { error=`frame ${i} is ${W}x${H}, the one before ${w}x${h}: the page changed the size of its canvas`; return; }
    w=W; h=H; count++;
    const c=new Float32Array(w*h); for (let k=0,o=0;k<c.length;k++,o+=4) { const y=YR[d[o]]+YG[d[o+1]]+YB[d[o+2]], j=y|0; c[k]=116*(F[j]+(F[j+1]-F[j])*(y-j))-16; }      // lightness() of metrics.js
    if (i>1) step(i-1,c); a=b; b=c; if (i===n-1) step(i,null);
  }
  async function write(name,px,w,h,packed) {
    const c=new OffscreenCanvas(w,h), x=c.getContext('2d'); x.putImageData(new ImageData(px,w,h),0,0);
    if (packed) { const f=await c.convertToBlob({type:'image/webp',quality:1}), i=await createImageBitmap(f,{colorSpaceConversion:'none',premultiplyAlpha:'none'});
      const t=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true}); t.drawImage(i,0,0); i.close();
      const A=new Uint32Array(px.buffer), B=new Uint32Array(t.getImageData(0,0,w,h).data.buffer); let same=f.type==='image/webp' && A.length===B.length; for (let k=0;same && k<A.length;k++) if (A[k]!==B[k]) same=false;
      if (same) return window.__frame(name+'.webp',b64(new Uint8Array(await f.arrayBuffer()))); }
    return window.__frame(name+'.png',b64(new Uint8Array(await (await c.convertToBlob({type:'image/png'})).arrayBuffer())));
  }
  window.__film={
    // src: the picture as it is in memory. Comes back when the next one may be drawn; two may still be on their way to the disk.
    async take(name,src,w,h,row,bgra) {
      const px=new Uint8ClampedArray(w*h*4), to=new Uint32Array(px.buffer), i=/^\d+$/.test(name) ? +name : -1;
      for (let y=0,q=0;y<h;y++) { const from=new Uint32Array(src.buffer,src.byteOffset+y*row,w); if (bgra) for (let x=0;x<w;x++) { const v=from[x]; to[q++]=0xff000000|(v&0xff00)|((v>>>16)&0xff)|((v&0xff)<<16); } else for (let x=0;x<w;x++) to[q++]=from[x]|0xff000000; }
      if (i>=0) measure(px,w,h,i);
      if (i<0 || keep || i%10===0 || i===n-1) { const p=write(name,px,w,h,webp && i>=0).catch(e=>{ error=error||`${name}: ${e.message}`; }).then(()=>{ open=open.filter(x=>x!==p); }); open.push(p); while (open.length>2) await Promise.race(open); }
    },
    async end() {
      await Promise.all(open); if (!error && count!==n) error=`${count} of ${n} frames`;
      if (!error) for (const k of ['first','second','lo','hi']) await window.__frame(k,b64(new Uint8Array(all[k].buffer)));
      await window.__frame('sums',JSON.stringify(error ? {error} : {frames:n,w,h,by}));
    }};
}
async function into(page,dir,{frames,keep}) {
  fs.rmSync(dir,{recursive:true,force:true}); fs.mkdirSync(dir,{recursive:true});
  await page.exposeFunction('__frame',(name,d)=>{
    if (name==='sums') return fs.writeFileSync(path.join(dir,'sums.json'),d);
    if (/^(first|second|lo|hi)$/.test(name)) return fs.appendFileSync(path.join(dir,'sums.f32'),Buffer.from(d,'base64'));
    if (/^[\w-]+\.(png|webp)$/.test(name)) fs.writeFileSync(path.join(dir,name),Buffer.from(d,'base64')); });
  await page.addInitScript(PAGE,{n:frames,size:M.filmPart(frames),keep:!!keep,webp:!!process.env.PACK && process.env.PACK!=='0',tables:M.lightnessTables.map(t=>Buffer.from(t.buffer,t.byteOffset,t.byteLength).toString('base64'))});
}
module.exports={into};
