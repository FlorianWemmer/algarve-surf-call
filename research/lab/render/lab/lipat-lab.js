// Harness-side rewrite of the served page for the lab (as lip/probe/lipat-patch.js + lipat-freeze.js): the scene opens
// at wave*P+2+AT, AT = window.__lipAt, or, with window.__lipAtHalf, at the predicted break of the set's highest crest
// ("half" of the LIPAT line) plus that offset, so every beach opens just before its throw. The clock then stands still
// unless the lab moves it.
// The lab and the wave check call the scene's functions by name. In a page of one script every name is there; a module keeps
// its names, so ocean.js as a file of its own (since 2 Jan 2027) shows them here: its own and those it imports.
function shown(body){
  if (!/^export \{/m.test(body)) return body;
  const names=new Set([...body.matchAll(/^(?:async )?(?:function\*?|const|let|var|class) ([\w$]+)/gm)].map(m=>m[1]));
  for (const [,list] of body.matchAll(/^import \{([^}]*)\} from/gm)) for (const n of list.split(',')) if (n.trim()) names.add(n.trim().split(/\s+as\s+/).pop());
  return body+`\n;for (const [name,get] of Object.entries({${[...names].map(n=>`${n}:()=>${n}`).join(',')}})) if (!(name in globalThis)) Object.defineProperty(globalThis,name,{configurable:true,get});\n`;
}
// Since 2 Jan 2027 the page's renderer collects its passes and sends them only after the running task. The lab and the wave check
// draw and copy a texture out in the same task: the copy came first and held the picture before (the side view's masks were one
// part off, the wave check one step late). So what was drawn is sent before any copy is asked for. Not in the
// renderer's own recording: its read() copies there, and that one is still open.
const FIRST=`
;{ const E=globalThis.GPUCommandEncoder?.prototype, copy=E?.copyTextureToBuffer;
   if (copy && !copy.sends) { E.copyTextureToBuffer=function(...a) { const r=window.__lab?.renderer; if (r?.flush && r.recording?.()!==this) r.flush(); return copy.apply(this,a); }; E.copyTextureToBuffer.sends=true; } }
`;
module.exports=function lipAtLab(body){
  // A plain function, or since 2 Jan 2027 a generator, as patches.js.
  const hooks=['function bestWave() {','function* bestWave() {'], hook=hooks.find(k=>body.includes(k)) ?? hooks[1];
  const reveal='uniforms.clock.value=opens-(moving ? .5 : 0);';
  // The clock's tick, with or without the film's pace (main since 1 Jan 2027 multiplies by cinema.pace), as patches.js.
  const ticks=['if (moving && previous && (waterGroup.visible || preview)) uniforms.clock.value += Math.min(.12,(ms-previous)/1000);',
    'if (moving && previous && (waterGroup.visible || preview)) uniforms.clock.value += cinema.pace*Math.min(.12,(ms-previous)/1000);'];
  const tick=ticks.find(k=>body.split(k).length===2) ?? ticks[0];
  for (const k of [hook,reveal,tick]) if (body.split(k).length!==2) throw new Error('lipAtLab: hook not unique, ocean.js changed: '+k.slice(0,40));
  // In a page of one script the code sits inside <script>: there it goes in front of the hook's function.
  return (/^export \{/m.test(body) ? shown(body)+FIRST : body.replace(hook,FIRST+hook)).replace(hook,hook+`
    if (window.__lipAt!=null) {
      const u=uniforms, P=2*Math.PI/u.omega.value, plan=u.setPlan.value, H=u.setHeights.value;
      let n=0, top=1;
      if (plan[20]) { top=-1; for (let i=0;i<10;i++) for (let j=0;j<=plan[2*i+1]-plan[2*i] && j<4;j++) if (H[4*i+j]>top) { top=H[4*i+j]; n=plan[2*i]+j; } }
      const shift=offshoreShift(u.profileRoller.value.image.data,0,top), c=u.omega.value/u.k.value, T=1.616889*Math.sqrt(Math.max(.1,u.face.value*top)/9.81);
      const half=-(shift+5)/c+.13*T, at=window.__lipAtHalf!=null ? half+window.__lipAtHalf : window.__lipAt;
      window.__lipAtUsed={wave:n,period:P,at,half,group:top,shift,c,face:u.face.value,pitching:u.pitching.value};
      console.warn('LIPAT '+JSON.stringify(window.__lipAtUsed));
      return n*P+2+at;
    }`).replace(reveal,'uniforms.clock.value=opens-(moving && window.__lipAt==null ? .5 : 0);')
     .replace(tick,tick.replace('if (moving &&','if (window.__lipAt==null && moving &&'));
};
