// Lossless WebP (VP8L), quick and plain: green taken off red and blue, one predictor per block of 32x32 out of five, one set of Huffman
// codes, no search for repeats. Needs nothing from outside, so film.js and scene.js run its text in the page.
//
//   webp(pixels, w, h)   pixels: Uint32Array, as an opaque ImageData holds them (bytes R G B 255). Returns the file as Uint8Array.
//
// A frame of 780x1288 on the M3 Pro (2 Jan 2027): 0.03 to 0.05 s and 0.86 MB. Chrome's encoder: 0.3 s for the same size; cwebp -z 0: 0.06 s, but the
// pixels have to get there, and Playwright hands every byte that leaves a page through its own line (0.25 s and more).
// PAGE is the text for a page: __packed(pixels, w, h) gives the file only if Chrome decodes it to the same pixels, else null; __b64(bytes).
function webp(P,w,h) {
  const n=w*h, B=5, bw=(w+31)>>B, bh=(h+31)>>B, mode=new Uint8Array(bw*bh), res=new Uint32Array(n), G=new Uint32Array(280), R=new Uint32Array(256), L=new Uint32Array(256), M=[1,2,7,11,12];
  // Bytes: 0 blue-green, 1 green, 2 red-green. Alpha is 255 everywhere and costs nothing.
  const X=new Uint32Array(n); for (let i=0;i<n;i++) { const v=P[i], g=(v>>>8)&255; X[i]=(((v&255)-g&255)<<16)|(g<<8)|((v>>>16)-g&255); }
  const abs=Math.abs, near=v=>v<128 ? v : 256-v, clamp=v=>v<0 ? 0 : v>255 ? 255 : v;
  const avg=(a,b)=>(((a^b)&0xfefefe)>>>1)+(a&b);
  const select=(l,t,c)=>{ let a=0, b=0; for (let s=0;s<24;s+=8) { const x=(l>>>s)&255, y=(t>>>s)&255, z=(c>>>s)&255; a+=abs(y-z); b+=abs(x-z); } return a<b ? l : t; };
  const plane=(l,t,c)=>clamp((l&255)+(t&255)-(c&255))|clamp(((l>>>8)&255)+((t>>>8)&255)-((c>>>8)&255))<<8|clamp((l>>>16)+(t>>>16)-(c>>>16))<<16;
  const guess=(m,i)=>{ const l=X[i-1], t=X[i-w]; return m===1 ? l : m===2 ? t : m===7 ? avg(l,t) : m===11 ? select(l,t,X[i-w-1]) : plane(l,t,X[i-w-1]); };
  const off=(v,p)=>((v|0x1000000)-(p&0xff0000)&0xff0000)|((v&0xff00|0x10000)-(p&0xff00)&0xff00)|((v&255|256)-(p&255)&255);
  // The mode of a block: the smallest differences over every fourth row and third pixel of it.
  for (let by=0;by<bh;by++) for (let bx=0;bx<bw;bx++) { let best=Infinity, pick=7; const x0=Math.max(1,bx<<B), x1=Math.min(w,(bx+1)<<B), y1=Math.min(h,(by+1)<<B);
    for (const m of M) { let s=0; for (let y=Math.max(1,by<<B);y<y1;y+=4) for (let x=x0+(y>>2)%3;x<x1;x+=3) { const i=y*w+x, d=off(X[i],guess(m,i)); s+=near(d&255)+near((d>>>8)&255)+near(d>>>16); } if (s<best) { best=s; pick=m; } }
    mode[by*bw+bx]=pick; }
  for (let y=0,i=0;y<h;y++) for (let bx=0;bx<bw;bx++) { const m=mode[(y>>B)*bw+bx], end=Math.min(w,(bx+1)<<B); for (let x=bx<<B;x<end;x++,i++) {
    const p=y===0 ? x ? X[i-1] : 0 : x===0 ? X[i-w] : m===1 ? X[i-1] : m===2 ? X[i-w] : m===7 ? avg(X[i-1],X[i-w]) : m===11 ? select(X[i-1],X[i-w],X[i-w-1]) : plane(X[i-1],X[i-w],X[i-w-1]);
    const d=off(X[i],p); res[i]=d; G[(d>>>8)&255]++; R[d>>>16]++; L[d&255]++; } }
  // ---- bits, lowest first ----
  let out=new Uint16Array(n+65536), at=0, acc=0, have=0;
  const put=(v,bits)=>{ acc|=v<<have; have+=bits; if (have>=16) { out[at++]=acc; acc>>>=16; have-=16; } };      // at most 16 bits
  // Huffman code lengths, none over `most`; a tree that is too deep is made again with the rare ones counted more often.
  const lengths=(count,most)=>{ const used=[]; count.forEach((c,s)=>{ if (c) used.push(s); }); const len=new Uint8Array(count.length); if (used.length<2) { for (const s of used) len[s]=1; return len; }
    for (let least=1;;least*=2) { const q=used.map(s=>({c:Math.max(count[s],least),s})).sort((a,b)=>a.c-b.c || a.s-b.s), made=[]; let i=0, j=0, deep=0;
      const next=()=>j>=made.length || i<q.length && q[i].c<=made[j].c ? q[i++] : made[j++]; for (let k=1;k<used.length;k++) { const a=next(), b=next(); made.push({c:a.c+b.c,a,b}); }
      const open=[[made[made.length-1],0]]; while (open.length) { const [x,d]=open.pop(); if (x.a) open.push([x.a,d+1],[x.b,d+1]); else { len[x.s]=d; deep=Math.max(deep,d); } } if (deep<=most) return len; } };
  const codes=len=>{ const code=new Uint32Array(len.length); let c=0; for (let b=1;b<=15;b++) { for (let s=0;s<len.length;s++) if (len[s]===b) { let r=0; for (let k=0;k<b;k++) r|=((c>>k)&1)<<(b-1-k); code[s]=r; c++; } c<<=1; } return code; };
  // Writes a code and returns it as [lengths, codes]. One or two symbols have a short form, and a single one then costs no bits.
  const ORDER=[17,18,0,1,2,3,4,5,16,6,7,8,9,10,11,12,13,14,15];
  const table=count=>{ const used=[]; count.forEach((c,s)=>{ if (c) used.push(s); });
    if (used.length<2) { const s=used[0]||0; put(1,1); put(0,1); put(1,1); put(s,8); return [new Uint8Array(count.length),new Uint32Array(count.length)]; }
    const len=lengths(count,15), kinds=new Uint32Array(19); for (const l of len) kinds[l]++; let klen=lengths(kinds,7); const kcode=codes(klen), one=klen.filter(x=>x).length===1;
    let m=19; while (m>4 && !klen[ORDER[m-1]]) m--; put(0,1); put(m-4,4); for (let i=0;i<m;i++) put(klen[ORDER[i]],3); put(0,1); if (!one) for (const l of len) put(kcode[l],klen[l]); return [len,codes(len)]; };
  const none=new Uint32Array(40);
  out[at++]=0; put(w-1,14); put(h-1,14); put(0,1); put(0,3);                    // the first word is the signature's place, see below
  put(1,1); put(2,2);                                                           // green is taken off
  put(1,1); put(0,2); put(B-2,3); put(0,1);                                     // predictors, a small picture of its own
  { const c=new Uint32Array(280); for (const m of mode) c[m]++; const [l,k]=table(c); table(new Uint32Array(256)); table(new Uint32Array(256)); const a=new Uint32Array(256); a[255]=1; table(a); table(none); for (const m of mode) put(k[m],l[m]); }
  put(0,1); put(0,1); put(0,1);                                                 // no more transforms, no colour cache, one set of codes
  const [gl,gc]=table(G), [rl,rc]=table(R), [ll,lc]=table(L); table(new Uint32Array(256)); table(none);
  const need=at+((n*3*15)>>4)+8, big=new Uint16Array(Math.min(need,at+n*3+8)); big.set(out.subarray(0,at)); out=big;
  for (let i=0;i<n;i++) { const d=res[i], g=(d>>>8)&255, r=d>>>16, b=d&255;
    acc|=gc[g]<<have; have+=gl[g]; if (have>=16) { out[at++]=acc; acc>>>=16; have-=16; }
    acc|=rc[r]<<have; have+=rl[r]; if (have>=16) { out[at++]=acc; acc>>>=16; have-=16; }
    acc|=lc[b]<<have; have+=ll[b]; if (have>=16) { out[at++]=acc; acc>>>=16; have-=16; } }
  while (have>0) { out[at++]=acc; acc>>>=16; have-=16; }
  const body=new Uint8Array(out.buffer,2,(at-1)*2), size=body.length+1, file=new Uint8Array(20+size+(size&1)), v=new DataView(file.buffer), word=(s,o)=>{ for (let i=0;i<4;i++) file[o+i]=s.charCodeAt(i); };
  word('RIFF',0); v.setUint32(4,file.length-8,true); word('WEBPVP8L',8); word('VP8L',12); v.setUint32(16,size,true); file[20]=0x2f; file.set(body,21); return file;
}
async function packed(px,w,h) {
  const f=webp(new Uint32Array(px.buffer,px.byteOffset,w*h),w,h), i=await createImageBitmap(new Blob([f],{type:'image/webp'}),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
  const t=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true}); if (i.width!==w || i.height!==h) return null; t.drawImage(i,0,0); i.close();
  const A=new Uint32Array(px.buffer,px.byteOffset,w*h), B=new Uint32Array(t.getImageData(0,0,w,h).data.buffer); for (let k=0;k<A.length;k++) if (A[k]!==B[k]) return null;
  return f;
}
const b64=u=>{ if (u.toBase64) return u.toBase64(); let s=''; for (let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s); };
module.exports={webp,PAGE:`(()=>{ ${webp}\n${packed}\nwindow.__packed=(...a)=>packed(...a).catch(()=>null); window.__b64=${b64}; })();`};
