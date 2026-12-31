// Init script for scene.js (DRAWS=1): graphics-card time of every draw inside the biggest render passes, from
// timestamps written inside passes (chromium-experimental-timestamp-query-inside-passes). Prints DRAWS lines.
function DRAWS() {
  if (!window.GPUAdapter) return;
  const F='chromium-experimental-timestamp-query-inside-passes';
  const rd=GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice=function(d={}){ if (this.features.has(F)) d={...d,requiredFeatures:[...(d.requiredFeatures||[]),F]}; return rd.call(this,d); };
  const names=code=>{ const m=[...code.matchAll(/^\s*(\w+)\s*:\s*(?:vec|mat|f32|i32|u32|array)/gm)].map(x=>x[1]); return m.slice(0,6).join(',')+' #'+code.length; };
  const D=GPUDevice.prototype;
  const csm=D.createShaderModule; D.createShaderModule=function(d){ const m=csm.call(this,d); m.__n=names(d.code); return m; };
  for (const k of ['createRenderPipeline','createRenderPipelineAsync']) { const f=D[k]; D[k]=function(d){ const n=(d.fragment?.module?.__n||'-')+' | vs '+(d.vertex?.module?.__n||'-')+' | x'+(d.multisample?.count||1)+(d.multisample?.alphaToCoverageEnabled?' a2c':'')+(d.fragment?.targets?.[0]?.blend?' blend':''); const r=f.call(this,d); if (r.then) return r.then(p=>{p.__n=n;return p}); r.__n=n; return r; }; }
  const E=GPUCommandEncoder.prototype, P=GPURenderPassEncoder.prototype;
  const brp=E.beginRenderPass; E.beginRenderPass=function(desc){ const pass=brp.call(this,desc); const d=this.__d||window.__dev; const t=desc.colorAttachments?.[0]?.view?.__t;
    if (d && d.features.has(F) && t && t.width*t.height>=100000 && t.sampleCount>1) { pass.__q=d.createQuerySet({type:'timestamp',count:4096}); pass.__i=0; pass.__l=[]; pass.__enc=this; pass.__d=d; } return pass; };
  const sp=P.setPipeline; P.setPipeline=function(p){ this.__p=p; return sp.call(this,p); };
  for (const k of ['draw','drawIndexed','drawIndirect','drawIndexedIndirect']) { const f=P[k]; P[k]=function(...a){ if (!this.__q || this.__i>=4094) return f.apply(this,a);
    this.writeTimestamp(this.__q,this.__i); const r=f.apply(this,a); this.writeTimestamp(this.__q,this.__i+1); this.__i+=2; this.__l.push((this.__p?.__n||'?')+' n'+(typeof a[0]==='number'?a[0]:'ind')+'x'+(typeof a[1]==='number'?a[1]:1)); return r; }; }
  const end=P.end; P.end=function(){ const r=end.call(this); if (this.__q && this.__i) { const n=this.__i, d=this.__d, rb=d.createBuffer({size:8*n,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}), m=d.createBuffer({size:8*n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
      this.__enc.resolveQuerySet(this.__q,0,n,rb,0); this.__enc.copyBufferToBuffer(rb,0,m,0,8*n); const l=this.__l;
      (this.__enc.__after||(this.__enc.__after=[])).push(()=>m.mapAsync(GPUMapMode.READ).then(()=>{ const t=new BigInt64Array(m.getMappedRange()); const rows=l.map((x,i)=>[Number(t[2*i+1]-t[2*i])/1e6,x]); m.unmap();
        const by=new Map(); for (const [ms,x] of rows) { const v=by.get(x)||[0,0]; v[0]+=ms; v[1]++; by.set(x,v); }
        console.log('TRACE DRAWS total '+(rows.reduce((a,b)=>a+b[0],0)/1000).toFixed(1)+'s in '+rows.length+' draws');
        [...by].sort((a,b)=>b[1][0]-a[1][0]).slice(0,25).forEach(([k,v])=>console.log('TRACE DRAW '+(v[0]/1000).toFixed(2)+'s /'+v[1]+' '+k)); })); }
    return r; };
  const fin=E.finish; E.finish=function(d){ const b=fin.call(this,d); b.__after=this.__after; return b; };
  const sb=GPUQueue.prototype.submit; GPUQueue.prototype.submit=function(bufs){ const r=sb.call(this,bufs); for (const b of bufs) (b.__after||[]).forEach(f=>f()); return r; };
}
module.exports=DRAWS;
