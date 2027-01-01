// Harness-side rewrite of the served page for the lab (as lip/probe/lipat-patch.js + lipat-freeze.js): the scene opens
// at wave*P+2+AT, AT = window.__lipAt, or, with window.__lipAtHalf, at the predicted break of the set's highest crest
// ("half" of the LIPAT line) plus that offset, so every beach opens just before its throw. The clock then stands still
// unless the lab moves it.
module.exports=function lipAtLab(body){
  const hook='function bestWave() {', reveal='uniforms.clock.value=opens-(moving ? .5 : 0);';
  // The clock's tick, with or without the film's pace (main since 1 Jan 2027 multiplies by cinema.pace), as patches.js.
  const ticks=['if (moving && previous && (waterGroup.visible || preview)) uniforms.clock.value += Math.min(.12,(ms-previous)/1000);',
    'if (moving && previous && (waterGroup.visible || preview)) uniforms.clock.value += cinema.pace*Math.min(.12,(ms-previous)/1000);'];
  const tick=ticks.find(k=>body.split(k).length===2) ?? ticks[0];
  for (const k of [hook,reveal,tick]) if (body.split(k).length!==2) throw new Error('lipAtLab: hook not unique, ocean.js changed: '+k.slice(0,40));
  return body.replace(hook,hook+`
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
