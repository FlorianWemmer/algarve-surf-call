// PNG in and out with node's own zlib: 8 bits, RGB or RGBA, not interlaced, which is what Chrome writes. Used by
// metrics.js, sheet.js and lossless.js. Pixels are never converted: bytes in, the same bytes out.
const zlib=require('zlib');
const SIG=Buffer.from([137,80,78,71,13,10,26,10]);

function decode(buf) {
  if (!buf.subarray(0,8).equals(SIG)) throw new Error('not a PNG');
  let p=8, w=0, h=0, ch=0; const parts=[];
  while (p+8<=buf.length) {
    const n=buf.readUInt32BE(p), type=buf.latin1Slice(p+4,p+8), d=buf.subarray(p+8,p+8+n); p+=12+n;
    if (type==='IHDR') {
      w=d.readUInt32BE(0); h=d.readUInt32BE(4); ch={2:3,6:4}[d[9]];
      if (d[8]!==8 || !ch || d[12]) throw new Error(`PNG with ${d[8]} bits, colour type ${d[9]}, interlace ${d[12]}: only 8-bit RGB or RGBA, not interlaced`);
    } else if (type==='IDAT') parts.push(d);
    else if (type==='IEND') break;
  }
  const row=w*ch, size=(row+1)*h, raw=zlib.inflateSync(parts.length===1 ? parts[0] : Buffer.concat(parts),{maxOutputLength:size,chunkSize:size+64});
  if (raw.length!==size) throw new Error('PNG is cut off');
  const out=new Uint8Array(row*h);
  // Rows that only add the row above (all of Chrome's canvas PNGs) go four bytes at a time.
  const words=row%4 ? 0 : row/4, line=new Uint8Array(row), line4=words && new Uint32Array(line.buffer), out4=words && new Uint32Array(out.buffer);
  for (let y=0;y<h;y++) {
    const s=y*(row+1)+1, o=y*row, u=o-row, f=raw[s-1];
    if (f===0 || (f===2 && !y)) out.set(raw.subarray(s,s+row),o);
    else if (f===2 && words) {
      line.set(raw.subarray(s,s+row));
      for (let i=0,q=y*words,v=q-words;i<words;i++,q++,v++) { const a=line4[i], b=out4[v]; out4[q]=((a&0x7f7f7f7f)+(b&0x7f7f7f7f))^((a^b)&0x80808080); }
    }
    else if (f===1) { for (let i=0;i<ch;i++) out[o+i]=raw[s+i]; for (let i=ch;i<row;i++) out[o+i]=raw[s+i]+out[o+i-ch]; }
    else if (f===2) for (let i=0;i<row;i++) out[o+i]=raw[s+i]+out[u+i];
    else if (f===3) for (let i=0;i<row;i++) out[o+i]=raw[s+i]+(((i>=ch ? out[o+i-ch] : 0)+(y ? out[u+i] : 0))>>1);
    else if (f===4) for (let i=0;i<row;i++) {
      const a=i>=ch ? out[o+i-ch] : 0, b=y ? out[u+i] : 0, c=i>=ch && y ? out[u+i-ch] : 0;
      const pa=Math.abs(b-c), pb=Math.abs(a-c), pc=Math.abs(a+b-2*c);
      out[o+i]=raw[s+i]+(pa<=pb && pa<=pc ? a : pb<=pc ? b : c);
    } else throw new Error('PNG filter '+f);
  }
  return {w,h,ch,data:out};
}

// Per row the prediction (1 left, 2 above, 4 Paeth) with the smallest sum of absolute differences, then zlib.
function encode({w,h,ch,data},level=6,filters=[1,2,4]) {
  const row=w*ch, raw=Buffer.allocUnsafe((row+1)*h), none=new Uint8Array(row), tries=filters.map(f=>({f,t:new Uint8Array(row)}));
  for (let y=0;y<h;y++) {
    const cur=data.subarray(y*row,(y+1)*row), up=y ? data.subarray((y-1)*row,y*row) : none;
    let best=null, low=Infinity;
    for (const T of tries) {
      const {f,t}=T;
      for (let i=0;i<row;i++) {
        const a=i>=ch ? cur[i-ch] : 0, b=up[i], c=i>=ch ? up[i-ch] : 0;
        if (f===1) t[i]=cur[i]-a; else if (f===2) t[i]=cur[i]-b;
        else { const pa=Math.abs(b-c), pb=Math.abs(a-c), pc=Math.abs(a+b-2*c); t[i]=cur[i]-(pa<=pb && pa<=pc ? a : pb<=pc ? b : c); }
      }
      let n=0; for (let i=0;i<row;i++) n+=t[i]<128 ? t[i] : 256-t[i];
      if (n<low) { low=n; best=T; }
    }
    raw[y*(row+1)]=best.f; raw.set(best.t,y*(row+1)+1);
  }
  const chunk=(type,d)=>{ const t=Buffer.from(type,'latin1'), n=Buffer.alloc(4), c=Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(zlib.crc32(d,zlib.crc32(t))); return Buffer.concat([n,t,d,c]); };
  const head=Buffer.alloc(13); head.writeUInt32BE(w,0); head.writeUInt32BE(h,4); head[8]=8; head[9]=ch===3 ? 2 : 6;
  return Buffer.concat([SIG,chunk('IHDR',head),chunk('IDAT',zlib.deflateSync(raw,{level})),chunk('IEND',Buffer.alloc(0))]);
}
module.exports={decode,encode};
