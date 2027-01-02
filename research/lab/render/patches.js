// Harness-only rewrites of the served page (never of tracked files), applied by scene.js to index.html in flight.
// Each one looks for exact lines of web/ocean.js and stops with an error if they are not there exactly once, so a
// changed ocean.js fails loudly instead of rendering something else.

// AT: open the scene AT seconds after the highest crest of the set plan passes the centre of the line-up
// (x=0, d=29 m), with no -0.5 s at reveal, and freeze the scene clock there, so that a camera journey (ZOOM, several
// FRAMES) does not move the wave on. The picture is at wave*P+2+AT exactly. Prints a LIPAT line with the wave it chose.
// (Was lip/probe/lipat-patch.js + lipat-freeze.js of the critique rounds.)
function lipAt(body) {
  // The search for the opening moment: a plain function, or since 2 Jan 2027 a generator. What is put in returns at once in both.
  const hooks=['function bestWave() {','function* bestWave() {'], hook=hooks.find(k=>body.includes(k)) ?? hooks[1];
  const reveal='uniforms.clock.value=opens-(moving ? .5 : 0);';
  // The clock's tick, with or without the film's pace (main since 1 Jan 2027 multiplies by cinema.pace).
  const ticks=['if (moving && previous && (waterGroup.visible || preview)) uniforms.clock.value += Math.min(.12,(ms-previous)/1000);',
    'if (moving && previous && (waterGroup.visible || preview)) uniforms.clock.value += cinema.pace*Math.min(.12,(ms-previous)/1000);'];
  const tick=ticks.find(k=>body.split(k).length===2) ?? ticks[0];
  for (const k of [hook,reveal,tick]) if (body.split(k).length!==2) throw new Error('AT: hook not unique or missing, ocean.js changed: '+k.slice(0,50));
  return body.replace(hook,hook+`
    if (window.__lipAt!=null) {
      const u=uniforms, P=2*Math.PI/u.omega.value, plan=u.setPlan.value, H=u.setHeights.value;
      let n=0, top=1;
      if (plan[20]) { top=-1; for (let i=0;i<10;i++) for (let j=0;j<=plan[2*i+1]-plan[2*i] && j<4;j++) if (H[4*i+j]>top) { top=H[4*i+j]; n=plan[2*i]+j; } }
      const shift=offshoreShift(u.profileRoller.value.image.data,0,top), c=u.omega.value/u.k.value, T=1.616889*Math.sqrt(Math.max(.1,u.face.value*top)/9.81);
      console.warn('LIPAT '+JSON.stringify({wave:n,group:+top.toFixed(3),shift:+shift.toFixed(2),c:+c.toFixed(2),T:+T.toFixed(3),face:u.face.value,pitching:u.pitching.value,half:+(-(shift+5)/c+.13*T).toFixed(2)}));
      return n*P+2+window.__lipAt;
    }`).replace(reveal,'uniforms.clock.value=opens-(moving && window.__lipAt==null ? .5 : 0);')
     .replace(tick,tick.replace('if (moving &&','if (window.__lipAt==null && moving &&'));
}

// HIDE: handles on the scene's own objects, and a hook every frame after the page has set what is visible and where
// the camera is, just before it draws (the same two places the wave lab uses). The parts are hidden in IN_PAGE below.
function hide(body) {
  const rep=(a,b)=>{ if (body.split(a).length!==2) throw new Error('HIDE: anchor not unique or missing, ocean.js changed: '+a.trim().slice(0,50)); body=body.replace(a,b); };
  const names=['scene','sky','sea','deepSea','puffs','lipMesh','lipBody','surf','waterGroup','reflected','riders','coast','veil'];
  // Getters: a name that an older ocean.js does not have reads as undefined instead of breaking the frame.
  rep('  function render(ms) {','  window.__kit={'+names.map(n=>`get ${n}(){try{return ${n}}catch(_){return undefined}}`).join(',')+'};\n  function render(ms) {');
  rep('      paint=()=>{','      window.__kitBefore?.();\n      paint=()=>{');
  return body;
}

// In the page (an init script): HIDE=part,part... with the parts
//   sky, land (everything outside the water but the sky, and the coast in the mirror group), sea (the swell surface and
//   the deep sea under it), lip, heap (the white water), spray, riders, people (whatever else is in the water group).
function HIDE_IN_PAGE(list) {
  const want=new Set(list.split(',').map(s=>s.trim()).filter(Boolean));
  window.__kitBefore=()=>{
    const K=window.__kit; if (!K || !K.scene) return;
    const off=o=>{ if (o) o.visible=false; };
    const water=new Set([K.sea,K.deepSea,K.puffs,K.lipMesh,K.lipBody,K.surf&&K.surf.spray,K.reflected].filter(Boolean));
    if (want.has('sky')) off(K.sky);
    if (want.has('land')) { for (const c of K.scene.children) if (c!==K.waterGroup && c!==K.sky) off(c); if (K.coast && K.coast.parent===K.reflected) off(K.coast); }
    if (want.has('sea')) { off(K.sea); off(K.deepSea); }
    if (want.has('lip')) { off(K.lipMesh); off(K.lipBody); }      // lipBody: the sheet's depth-only body (tube s2e, 1 Jan)
    if (want.has('heap')) off(K.puffs);
    if (want.has('spray')) off(K.surf&&K.surf.spray);
    if (want.has('riders')) off(K.riders);
    if (want.has('people') && K.waterGroup) for (const c of K.waterGroup.children) if (!water.has(c)) off(c);
  };
}
const PARTS=['sky','land','sea','lip','heap','spray','riders','people'];

module.exports={lipAt,hide,HIDE_IN_PAGE,PARTS};
