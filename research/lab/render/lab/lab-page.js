function LAB() {
  const o=window.__opt, t0=performance.now(), now=()=>+((performance.now()-t0)/1000).toFixed(2);
  const say=(...a)=>console.log('LAB '+a.join(' '));
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const HALF=new Float32Array(65536);
  for (let i=0;i<65536;i++) { const e=(i>>10)&31, m=i&1023, v=e===0 ? m*2**-24 : e===31 ? (m ? NaN : Infinity) : (1+m/1024)*2**(e-15); HALF[i]=i>>15 ? -v : v; }
  // Every frame of the page: only the sea, the lip, the heap and the spray, unless kept.
  const keep=new Set(o.keep);
  function hideRest() {
    const L=window.__lab; if (!L) return;
    const water=new Set([L.sea,L.deepSea,L.puffs,L.lipMesh,L.surf.spray]);
    for (const c of L.scene.children) if (c!==L.waterGroup) { if (c===L.sky ? !keep.has('sky') : !keep.has('land')) c.visible=false; }
    for (const c of L.waterGroup.children) if (!water.has(c)) { if (c===L.reflected ? !keep.has('riders') : !keep.has('people')) c.visible=false; }
  }
  window.__labSkip={reflect:!keep.has('land') && !keep.has('riders'),paint:o.nob,shadows:o.nob};
  window.__labLink=({scene,waterGroup,sky,veil,film})=>[keep.has('land') ? scene : waterGroup,...(keep.has('sky') ? [sky] : []),...(o.nob ? [] : [veil.mesh,...film.passes])];
  let side=null, cut=null;
  // The page's picture, as little of it as is wanted: a strip of 16 rows until the cut is known (and always with NOB),
  // then CROP rows round the cut, or all of it. The same camera and pixel scale (camera.setViewOffset), the page's grade.
  window.__labBefore=()=>{
    hideRest();
    const L=window.__lab;
    if (!L || (!o.nob && cut && !o.crop)) return;
    const {camera,renderer,uniforms:U}=L, cv=document.getElementById('ocean'), w=cv.clientWidth, h=cv.clientHeight;
    const band=o.nob || !cut ? 16 : Math.min(h,o.crop), shift=camera.view ? camera.view.offsetY : 0;
    let top=Math.round((h-band)/2);
    if (cut && !o.nob) {
      camera.setViewOffset(w,h,0,shift,w,h); camera.updateProjectionMatrix();
      const p=new L.T.Vector3(...cut).project(camera), y=(1-p.y)/2*h;
      top=Math.round(Math.min(h-band,Math.max(0,y-.55*band)));
    }
    camera.setViewOffset(w,h,0,shift+top,w,band); camera.updateProjectionMatrix();
    renderer.setSize(w,band); U.pixelHeight.value=band;
    window.__labCrop={top,band,full:[w,h]};
    if (cut) { const p=new L.T.Vector3(...cut).project(camera); window.__labCutPx=[(p.x+1)/2*w,(1-p.y)/2*band]; }
  };

  async function read(dev,tex,w,h,bpp) {
    const bpr=Math.ceil(w*bpp/256)*256;
    const buf=dev.createBuffer({size:bpr*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const e=dev.createCommandEncoder(); e.copyTextureToBuffer({texture:tex},{buffer:buf,bytesPerRow:bpr},[w,h]); dev.queue.submit([e.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const src=new Uint8Array(buf.getMappedRange()), outb=new Uint8Array(w*bpp*h);
    for (let y=0;y<h;y++) outb.set(src.subarray(y*bpr,y*bpr+w*bpp),y*w*bpp);
    buf.unmap(); buf.destroy();
    return outb.buffer;
  }
  // The crest as the lip quad of waveMaps() draws it: row 0 the crest the sheet leaves from and how much it throws,
  // 1 its speed and the throw time t, 2 H, wave number and plunge P. Outside a throw (jetSection(): more than 5 s
  // after the crest passed, before this wave is the carrier) all of it is 0 and the crest is (x,0,-29): not valid.
  async function crestState(L) {
    const g=L.renderer.picture(L.maps.lip.texture).gpu, f=new Float32Array(await read(L.renderer.device,g,g.width,4,16)), n=g.width;
    const col=c=>{ const r=k=>f.subarray(4*(k*n+c),4*(k*n+c)+4);
      const k={crest:[...r(0).slice(0,3)],throws:r(0)[3],speed:[...r(1).slice(0,3)],t:r(1)[3],H:r(2)[0],wave:r(2)[1],P:r(2)[2]};
      k.valid=k.H>0 && !(k.crest[1]===0 && Math.abs(k.crest[2]+29)<1e-4);
      return k; };
    return {n,col};
  }
  async function sheetState(L,c) {
    const dev=L.renderer.device, [pl,nm,wt]=L.surf.sheet.map(t=>L.renderer.picture(t).gpu), w=pl.width, h=pl.height;
    const P=new Float32Array(await read(dev,pl,w,h,16)), N=new Float32Array(await read(dev,nm,w,h,16)), W=new Float32Array(await read(dev,wt,w,h,16));
    const rows=[];
    for (let r=0;r<h;r++) { const i=4*(r*w+c); rows.push({at:[P[i],P[i+1],P[i+2]],thick:P[i+3],whole:N[i+3],state:W[i+3]}); }
    return rows;
  }
  // As lipTime() of the build's ocean.js: with `flight` since the wave of 2 January 2027, from rise and fall before it.
  const lipTime=(P,th)=>th.flight ? (th.flight[0]+th.flight[1]*P)/.74 : (th.up+Math.sqrt(th.up**2+2*th.fall*(th.drop[0]+th.drop[1]*P)))/th.fall;
  // Column c along the crest: lip.js lipX() (denser in the middle where maps.lipWarp is set, even spacing before it).
  const xOf=(L,c,n)=>{ const v=2*c/(n-1)-1, w=L.maps.lipWarp ?? 1; return L.maps.lipHalf*v*(w+(1-w)*v*v); };

  // Bring every simulation to the clock: steps of at most SUB forward, or a fresh start from the bay's memory
  // (surf.update(), as after a jump on the page) when going back or more than 1.5 s ahead.
  async function seek(L,clock,sub=o.sub) {
    const U=L.uniforms, dev=L.renderer.device, key=L.beach.spot.id;
    let c=U.clock.value, steps=0;
    if (clock<c-1e-6 || clock-c>1.5) { U.clock.value=clock; L.surf.update(key); steps=-1; }
    else { const n=Math.ceil((clock-c)/sub-1e-6), d=(clock-c)/Math.max(1,n); for (let i=1;i<=n;i++) { U.clock.value=c+d*i; L.surf.update(key); steps++; } }
    U.clock.value=clock;
    await dev.queue.onSubmittedWorkDone();
    return steps;
  }
  // The side view: a long lens along +x (2.5 degrees at 240 m: parallel to 1% across the frame), clipped to a slab
  // SLAB m thick round the cut. Shoreward (+z) is to the right.
  function sideCamera(L,x0,z0,H) {
    const [zmin,zmax,ymin]=o.frame, [w,h]=o.side, zs=(zmax-zmin)*H, ys=zs*h/w, D=240;
    const zc=z0+(zmin+zmax)/2*H, yc=ymin*H+ys/2;
    const cam=new L.T.PerspectiveCamera(2*Math.atan(ys/2/D)*180/Math.PI,w/h,D-o.slab/2,D+o.slab/2);
    cam.position.set(x0-D,yc,zc); cam.up.set(0,1,0); cam.lookAt(x0,yc,zc); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    return {cam,zmin:zc-zs/2,ztop:yc+ys/2,zs,ys,w,h};
  }
  // One part of the scene alone against a key colour: which pixels it covers. The renderer draws into a target of the
  // main picture's kind (rgba16float, 4 samples, depth32float), so every pipeline is one the page has already built.
  const KEY={r:1,g:0,b:1};
  async function sideShot(L,view,part) {
    const {T,renderer,scene,uniforms:U}=L, [w,h]=o.side;
    side??=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:4});
    const parts={sea:[L.sea,L.deepSea],lip:[L.lipMesh],heap:[L.puffs],spray:[L.surf.spray]};
    const was=new Map(); for (const c of [...scene.children,...L.waterGroup.children]) was.set(c,c.visible);
    for (const c of scene.children) if (c!==L.waterGroup) c.visible=false;
    for (const c of L.waterGroup.children) c.visible=parts[part].includes(c) && was.get(c);
    const bg=scene.background.clone(), px=U.pixelHeight.value;
    scene.background.setRGB(KEY.r,KEY.g,KEY.b); U.pixelHeight.value=h;
    renderer.setRenderTarget(side); renderer.render(scene,view.cam); renderer.setRenderTarget(null);
    scene.background.copy(bg); U.pixelHeight.value=px;
    for (const [c,v] of was) c.visible=v;
    const g=renderer.picture(side.texture).gpu, raw=new Uint16Array(await read(renderer.device,g,w,h,8));
    // Bottom row first, as WebGL draws: turned over here.
    const fg=new Uint8Array(w*h);
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      const s=4*((h-1-y)*w+x);
      fg[y*w+x]=Math.abs(HALF[raw[s]]-KEY.r)>2e-3 || Math.abs(HALF[raw[s+1]]-KEY.g)>2e-3 || Math.abs(HALF[raw[s+2]]-KEY.b)>2e-3 ? 1 : 0;
    }
    return fg;
  }
  async function phoneShot(L) {
    const {tex,format}=window.__labCanvas(), w=tex.width, h=tex.height, src=new Uint8Array(await read(L.renderer.device,tex,w,h,4)), bgra=format.startsWith('bgra');
    const px=new Uint8ClampedArray(w*h*4);
    for (let i=0;i<w*h;i++) { px[4*i]=src[4*i+(bgra?2:0)]; px[4*i+1]=src[4*i+1]; px[4*i+2]=src[4*i+(bgra?0:2)]; px[4*i+3]=255; }
    return new ImageData(px,w,h);
  }

  // ---- a section measured. Pixels (x, y from the top); metres z (shoreward) and y (up); the results in H from the crest
  // root (z) and still water (y). The sea is a surface seen edge on, so the water is what lies below its top in a column.
  function measure(view,m,root,H,tip,flies) {
    const {w,h}=view, zOf=px=>view.zmin+(px+.5)/w*view.zs, yOf=py=>view.ztop-(py+.5)/h*view.ys;
    const pz=z=>(z-view.zmin)/view.zs*w-.5;
    const {sea,lip,heap,spray}=m, any=new Uint8Array(w*h), water=new Uint8Array(w*h), top=new Int32Array(w).fill(-1);
    for (let x=0;x<w;x++) for (let y=0;y<h;y++) if (sea[y*w+x]) { if (top[x]<0) top[x]=y; }
    // Seen edge on, the surface is a line one pixel thick: a column it slips through takes the top of its neighbours
    // (gaps up to 12 pixels).
    for (let x=0;x<w;x++) if (top[x]<0) { let a=x-1, b=x; while (b<w && top[b]<0) b++;
      if (a>=0 && b<w && b-a<=13) for (let k=a+1;k<b;k++) top[k]=Math.round(top[a]+(top[b]-top[a])*(k-a)/(b-a)); x=b; }
    for (let x=0;x<w;x++) if (top[x]>=0) for (let y=top[x];y<h;y++) water[y*w+x]=1;
    for (let i=0;i<w*h;i++) any[i]=water[i]|lip[i]|heap[i];
    const at=(a,x,y)=>a[y*w+x], clampX=x=>Math.max(0,Math.min(w-1,Math.round(x)));
    const out={}, px={};
    // Crest: the highest water within 1.2 H of the root (the most shoreward of equals). Trough: the lowest top of the water ahead of it, within 4 H.
    let crest=null;
    for (let x=clampX(pz(root[2]-1.2*H));x<=clampX(pz(root[2]+1.2*H));x++) if (top[x]>=0 && (!crest || top[x]<=crest[1])) crest=[x,top[x]];
    let trough=null;
    if (crest) for (let x=crest[0];x<=clampX(pz(root[2]+4*H));x++) if (top[x]>=0 && (!trough || top[x]>trough[1])) trough=[x,top[x]];
    if (crest) { out.crest=[+((zOf(crest[0])-root[2])/H).toFixed(3),+(yOf(crest[1])/H).toFixed(3)]; px.crest=crest; }
    if (trough) { out.trough=[+((zOf(trough[0])-root[2])/H).toFixed(3),+(yOf(trough[1])/H).toFixed(3)]; px.trough=trough; }
    if (crest && trough) out.face_height=+((yOf(crest[1])-yOf(trough[1]))/H).toFixed(3);
    // Face slope at mid-height: in rows round the middle, the edge of the water met first coming from the trough; a
    // straight line z(y) through those edges. 90 degrees is a vertical face, more leans over (its top ahead of its middle).
    if (crest && trough && trough[1]-crest[1]>8) {
      const mid=Math.round((crest[1]+trough[1])/2), band=Math.max(2,Math.round(.1*(trough[1]-crest[1]))), back=clampX(crest[0]-1.5*H/view.zs*w), pts=[];
      for (let y=mid-band;y<=mid+band;y++) { let x=trough[0]; while (x>back && !at(water,x,y)) x--; if (x>back) pts.push([zOf(x+.5),yOf(y)]); }
      if (pts.length>=3) {
        const n=pts.length, my=pts.reduce((a,p)=>a+p[1],0)/n, mz=pts.reduce((a,p)=>a+p[0],0)/n;
        let syy=0, syz=0; for (const [z,y] of pts) { syy+=(y-my)**2; syz+=(y-my)*(z-mz); }
        const dzdy=syz/syy;
        out.face_deg=+(90+Math.atan(dzdy)*180/Math.PI).toFixed(1);
        out.face_mid=[+((mz-root[2])/H).toFixed(3),+(my/H).toFixed(3)];
        px.face=[mz,my,dzdy];
      }
    }
    // Tube: air under the lip with water or white below it in the same column, from 0.3 H behind the root to past the
    // tip, and no lower than the tip while the tip flies (state 1: the mouth's chord, level at the tip). A landed or
    // splashing tip (state 2, 3) cuts nothing, or the air of the splash-up is lost from the tube. Its largest piece.
    // Bounding box, area, and the ellipse of the same second moments (axes, degrees). closed: the share of it that the
    // border cannot reach without crossing water, lip or white. tip_gap: from the tip down to the water below it.
    const pocket=new Uint8Array(w*h), x1=clampX(pz((tip ? Math.max(tip[2],root[2]) : root[2]+H)+.2*H));
    const floorY=tip && flies ? Math.min(h,Math.round((view.ztop-tip[1])/view.ys*h)) : h;
    for (let x=clampX(pz(root[2]-.3*H));x<=x1;x++) {
      let y=0; while (y<h && !at(lip,x,y)) y++;
      if (y>=h) continue;
      while (y<h && at(any,x,y)) y++;
      const s=y; while (y<h && !at(any,x,y)) y++;
      if (y<h) for (let k=s;k<Math.min(y,floorY);k++) pocket[k*w+x]=1;
    }
    if (tip) { const x=clampX(pz(tip[2])); if (top[x]>=0) out.tip_gap=+((tip[1]-yOf(top[x]))/H).toFixed(3); }
    const comp=new Int32Array(w*h).fill(-1), sizes=[];
    const flood=(seed,ok,mark,id)=>{ const st=[seed]; mark[seed]=id; let n=0;
      while (st.length) { const j=st.pop(), x=j%w, y=(j-x)/w; n++;
        for (const k of [x+1<w?j+1:-1,x>0?j-1:-1,y+1<h?j+w:-1,y>0?j-w:-1]) if (k>=0 && ok(k) && mark[k]!==id) { mark[k]=id; st.push(k); } }
      return n; };
    for (let i=0;i<w*h;i++) if (pocket[i] && comp[i]<0) sizes.push(flood(i,k=>pocket[k]&&comp[k]<0,comp,sizes.length));
    const dz0=view.zs/w, dy0=view.ys/h;
    if (sizes.length && Math.max(...sizes)*dz0*dy0>=.005*H*H) {
      const id=sizes.indexOf(Math.max(...sizes)), free=new Int8Array(w*h);
      for (let x=0;x<w;x++) for (const y of [0,h-1]) { const k=y*w+x; if (!any[k] && !free[k]) flood(k,j=>!any[j],free,1); }
      for (let y=0;y<h;y++) for (const x of [0,w-1]) { const k=y*w+x; if (!any[k] && !free[k]) flood(k,j=>!any[j],free,1); }
      let n=0, sz=0, sy=0, zmin=1e9, zmax=-1e9, ymin=1e9, ymax=-1e9, shut=0;
      for (let i=0;i<w*h;i++) if (comp[i]===id) { const x=i%w, z=zOf(x), Y=yOf((i-x)/w); n++; sz+=z; sy+=Y; zmin=Math.min(zmin,z); zmax=Math.max(zmax,z); ymin=Math.min(ymin,Y); ymax=Math.max(ymax,Y); if (!free[i]) shut++; }
      const mz=sz/n, my=sy/n; let a=0,b=0,c=0;
      for (let i=0;i<w*h;i++) if (comp[i]===id) { const x=i%w, z=zOf(x)-mz, Y=yOf((i-x)/w)-my; a+=z*z; b+=z*Y; c+=Y*Y; }
      a/=n; b/=n; c/=n;
      const tr=(a+c)/2, d=Math.sqrt(Math.max(0,((a-c)/2)**2+b*b)), l1=tr+d, l2=Math.max(0,tr-d), ang=.5*Math.atan2(2*b,a-c), dz=view.zs/w, dy=view.ys/h;
      out.tube={width:+((zmax-zmin+dz)/H).toFixed(3),height:+((ymax-ymin+dy)/H).toFixed(3),area:+(n*dz*dy/H/H).toFixed(4),
        centre:[+((mz-root[2])/H).toFixed(3),+(my/H).toFixed(3)],ellipse:[+(4*Math.sqrt(l1)/H).toFixed(3),+(4*Math.sqrt(l2)/H).toFixed(3),+(ang*180/Math.PI).toFixed(0)],closed:+(shut/n).toFixed(2)};
      px.tube=[zmin-dz/2,zmax+dz/2,ymin-dy/2,ymax+dy/2,mz,my,ang,l1,l2];
    }
    // White: the top of the heap from 1.5 H behind the root to 3 H ahead, over the crest; the spray's 98th percentile.
    // The top of the heap leaves out its highest 1% of pixels (single stray fragments of the soft roller).
    let ht=null; const rowsOf=[];
    for (let y=0;y<h;y++) for (let x=clampX(pz(root[2]-1.5*H));x<=clampX(pz(root[2]+3*H));x++) if (at(heap,x,y)) rowsOf.push(y);
    if (rowsOf.length) ht=rowsOf[Math.floor(.01*rowsOf.length)];
    if (ht!==null) { out.heap_top=+(yOf(ht)/H).toFixed(3); px.heap=ht; }
    if (ht!==null && crest) out.white_over_crest=+((yOf(ht)-yOf(crest[1]))/H).toFixed(3);
    const ys=[]; for (let i=0;i<w*h;i++) if (spray[i]) ys.push(yOf((i-i%w)/w));
    if (ys.length>20) { ys.sort((p,q)=>q-p); out.spray_top=+(ys[Math.floor(.02*ys.length)]/H).toFixed(3); }
    return {out,px,water};
  }

  // A tile of the side view: the section drawn from the masks (water below the surface, lip, white heap, spray) on grey,
  // a grid of H from the crest root and still water, and what was measured: crest (black), tip (red, from the sheet's
  // own nodes), tube box and ellipse (orange), face line at mid-height (blue), heap top (green).
  function sideTile(view,masks,meas,root,H,label,tip,sheet) {
    const {w,h}=view, head=18, cv=document.createElement('canvas'); cv.width=w; cv.height=h+head;
    const g=cv.getContext('2d'), img=g.createImageData(w,h), d=img.data, {water}=meas;
    const paint=(i,c)=>{ d[4*i]=c[0]; d[4*i+1]=c[1]; d[4*i+2]=c[2]; d[4*i+3]=255; };
    for (let i=0;i<w*h;i++) {
      paint(i,[204,210,216]);
      if (water[i]) paint(i,masks.sea[i] ? [38,78,98] : [86,128,150]);
      if (masks.lip[i]) paint(i,[40,170,200]);
      if (masks.heap[i]) paint(i,[250,250,250]);
      else if (masks.spray[i]) paint(i,[120,128,136]);
    }
    g.fillStyle='#fff'; g.fillRect(0,0,w,head); g.putImageData(img,0,head);
    const X=z=>(z-view.zmin)/view.zs*w, Y=y=>head+(view.ztop-y)/view.ys*h;
    g.lineWidth=1;
    for (let k=-6;k<=10;k++) { const x=Math.round(X(root[2]+k*.5*H))+.5; g.strokeStyle=k===0 ? 'rgba(0,0,0,.5)' : k%2 ? 'rgba(0,0,0,.08)' : 'rgba(0,0,0,.22)'; g.beginPath(); g.moveTo(x,head); g.lineTo(x,head+h); g.stroke(); }
    for (let k=-4;k<=8;k++) { const y=Math.round(Y(k*.5*H))+.5; if (y<head) continue; g.strokeStyle=k===0 ? 'rgba(0,0,0,.5)' : k%2 ? 'rgba(0,0,0,.08)' : 'rgba(0,0,0,.22)'; g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke(); }
    g.font='10px sans-serif'; g.fillStyle='rgba(0,0,0,.55)';
    for (let k=-2;k<=4;k++) g.fillText(k+'H',X(root[2]+k*H)+2,head+h-3);
    for (let k=-1;k<=2;k++) if (Y(k*H)>head+10) g.fillText(k+'H',2,Y(k*H)-2);
    const {px}=meas;
    if (sheet) { g.strokeStyle='rgba(10,60,80,.9)'; g.lineWidth=1; g.beginPath(); sheet.forEach((r,i)=>i ? g.lineTo(X(r.at[2]),Y(r.at[1])) : g.moveTo(X(r.at[2]),Y(r.at[1]))); g.stroke(); }
    if (px.tube) { const [z0,z1,y0,y1,mz,my,ang,l1,l2]=px.tube; g.strokeStyle='#e07b00'; g.lineWidth=1.5; g.strokeRect(X(z0),Y(y1),X(z1)-X(z0),Y(y0)-Y(y1));
      g.setLineDash([3,2]); g.beginPath(); g.ellipse(X(mz),Y(my),2*Math.sqrt(l1)/view.zs*w,2*Math.sqrt(l2)/view.ys*h,-ang,0,2*Math.PI); g.stroke(); g.setLineDash([]); }
    if (px.face) { const [mz,my,dzdy]=px.face, dy=.3*H; g.strokeStyle='#1a5bd6'; g.lineWidth=2; g.beginPath(); g.moveTo(X(mz+dzdy*dy),Y(my+dy)); g.lineTo(X(mz-dzdy*dy),Y(my-dy)); g.stroke(); }
    if (px.heap!=null) { g.strokeStyle='#18a34a'; g.lineWidth=2; const y=head+px.heap+.5; g.beginPath(); g.moveTo(X(root[2]-.6*H),y); g.lineTo(X(root[2]+2.2*H),y); g.stroke(); }
    if (px.crest) { const [x,y]=px.crest; g.fillStyle='#000'; g.fillRect(x-4,head+y-1,9,2); }
    if (tip) { g.fillStyle='#d10f2f'; g.beginPath(); g.arc(X(tip[2]),Y(tip[1]),3.5,0,2*Math.PI); g.fill(); }
    g.fillStyle='#000'; g.font='11px sans-serif'; g.fillText(label,4,13);
    return cv;
  }
  function strip(tiles,gap=4) {
    const cv=document.createElement('canvas'); cv.width=tiles.reduce((a,t)=>a+t.width+gap,-gap); cv.height=Math.max(...tiles.map(t=>t.height));
    const g=cv.getContext('2d'); g.fillStyle='#888'; g.fillRect(0,0,cv.width,cv.height);
    let x=0; for (const t of tiles) { g.drawImage(t,x,0); x+=t.width+gap; }
    return cv.toDataURL('image/png');
  }
  // The page's picture; a red mark over the column of the side view.
  function phoneTile(img,label,at) {
    const head=18, cv=document.createElement('canvas'); cv.width=img.width; cv.height=img.height+head;
    const g=cv.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,cv.width,head); g.putImageData(img,0,head);
    if (at) { const [x,y]=at; g.fillStyle='#d10f2f'; g.beginPath(); g.moveTo(x-5,head+y-26); g.lineTo(x+5,head+y-26); g.lineTo(x,head+y-16); g.fill(); }
    g.fillStyle='#000'; g.font='11px sans-serif'; g.fillText(label,4,13); return cv;
  }

  async function main() {
    while (!(window.__lab && window.__labOpen)) await sleep(250);
    const L=window.__lab, U=L.uniforms, timing={open_s:now()};
    await window.__labHold();
    const lipat=window.__lipAtUsed||{}, base=U.clock.value-(lipat.at??o.at0??0);
    say('open',timing.open_s,'s','AT0',(lipat.at??0).toFixed(2),'half',(lipat.half??0).toFixed(2));
    const g=9.81, th=L.maps.lipThrow;
    // The column of the cut: within XR m of XCUT, the one that throws hardest once one throws at least .3, the clock
    // going on in steps of SUB until then (at most 7 s). Failing that, the hardest throw seen anywhere near.
    let cs, col=-1, info=null, steps=0, seen=[], best=null; const start=U.clock.value;
    const want=c=>{ const k=cs.col(c); return Math.abs((k.valid ? k.crest[0] : xOf(L,c,cs.n))-o.xcut)<=o.xr; };
    for (;;) {
      cs=await crestState(L);
      let b=-1; for (let c=0;c<cs.n;c++) { const k=cs.col(c); if (want(c) && k.valid && Math.abs(k.t)<3 && k.throws>.05 && (b<0 || k.throws>cs.col(b).throws)) b=c; }
      if (b>=0) { const k=cs.col(b); seen.push([+(U.clock.value-base).toFixed(2),+xOf(L,b,cs.n).toFixed(1),+k.throws.toFixed(2),+k.t.toFixed(2)]); if (!best || k.throws>best.k.throws) best={c:b,k,clock:U.clock.value}; }
      if (b>=0 && cs.col(b).throws>=.3) { col=b; break; }
      if (U.clock.value-start>7) break;
      // Three steps at once while no crest near the cut throws yet (each step costs the same, whatever its length).
      { const d=b>=0 ? o.sub : Math.max(o.sub,.36); await seek(L,U.clock.value+d,d); } steps++;
    }
    if (col<0 && best) col=best.c;
    if (col<0) return {error:`no throwing column within ${o.xr} m of x=${o.xcut} in 7 s from AT ${(lipat.at??0).toFixed(2)} (OPEN, AT0, XCUT, XR)`,seen};
    info=cs.col(col);
    if (!info.valid) { await seek(L,best.clock); cs=await crestState(L); info=cs.col(col); }
    // The time scale of t: lipTime(P) of maps.lipThrow, or before it (main until 31 Dec 2026) jetSection()'s fixed 1.616889.
    const T=(th ? lipTime(info.P,th) : 1.616889)*Math.sqrt(Math.max(.1,info.H)/g), H=info.H, x0=info.crest[0];
    if (!Number.isFinite(T)) return {error:'no time scale: maps.lipThrow of this build has other names than lipTime() in lab-page.js knows: '+Object.keys(th||{})};
    // t of this column runs with the clock: t=0 at zero, in units of T.
    const zero=U.clock.value-info.t*T, ref={clock:U.clock.value,z:info.crest[2],y:info.crest[1],speed:info.speed[2]};
    const moments=(o.ats ? o.ats.map(a=>base+a) : o.tn.map(t=>zero+t*T)).sort((a,b)=>a-b);
    cut=[x0,info.crest[1],info.crest[2]];
    say('column',col,'x',x0.toFixed(2),'H',H.toFixed(3),'P',info.P.toFixed(3),'throws',info.throws.toFixed(2),'T',T.toFixed(3),'t',info.t.toFixed(3),'wave',info.wave.toFixed(2),'search steps',steps);
    timing.find_s=now();
    const tiles=[], rows=[], tOf=c=>(c-zero)/T;
    // The moments that get a phone picture: the one nearest each of PHONES.
    const phoned=new Set(o.nob ? [] : o.phones==='all' ? moments.map((_,i)=>i) : o.phones.map(p=>moments.reduce((b,c,i)=>Math.abs(tOf(c)-p)<Math.abs(tOf(moments[b])-p) ? i : b,0)));
    let seekS=0, phoneS=0, sideS=0;
    for (let i=0;i<moments.length;i++) {
      const clock=moments[i]; let a=performance.now();
      const st=await seek(L,clock);
      cs=await crestState(L); const k=cs.col(col);
      seekS+=(performance.now()-a)/1000;
      // Before this wave carries the throw (and after) the crest state is empty: the frame follows the crest at its speed.
      const root=k.valid ? k.crest : [x0,ref.y,ref.z+ref.speed*(clock-ref.clock)];
      // (b) the page's own picture at this clock.
      let phone=null; cut=[x0,root[1],root[2]];
      if (phoned.has(i)) { a=performance.now(); await window.__labStep(); phone=await phoneShot(L); phoneS+=(performance.now()-a)/1000; }
      a=performance.now();
      // Without a phone picture the page's frame did not run: the wind sea is brought to the clock here.
      if (!phone) { L.windSea.update(); await L.renderer.device.queue.onSubmittedWorkDone(); }
      const view=sideCamera(L,x0,root[2],H), masks={};
      for (const part of ['sea','lip','heap','spray']) masks[part]=await sideShot(L,view,part);
      const sheet=await sheetState(L,col), last=sheet[sheet.length-1], flying=last.state>.5;
      const tip=flying ? last.at : null;
      const meas=measure(view,masks,root,H,tip,Math.abs(last.state-1)<.5);
      sideS+=(performance.now()-a)/1000;
      const tn=(clock-zero)/T;
      const row={i,t:+tn.toFixed(3),s:+(clock-zero).toFixed(3),at:+(clock-base).toFixed(3),steps:st,valid:k.valid,t_read:+k.t.toFixed(3),throws:+k.throws.toFixed(3),
        root:[+((root[2]-ref.z)/H).toFixed(3),+(root[1]/H).toFixed(3)],
        tip:tip ? {z:+((tip[2]-root[2])/H).toFixed(3),y:+(tip[1]/H).toFixed(3),state:last.state,thick:+(last.thick/H).toFixed(4),whole:+last.whole.toFixed(2)} : null,
        ...meas.out,
        sheet:sheet.some(r=>r.state>.5) ? sheet.map(r=>[+((r.at[2]-root[2])/H).toFixed(3),+(r.at[1]/H).toFixed(3),r.state]) : null};
      rows.push(row);
      const label=`${i}  t=${tn.toFixed(2)}  ${(clock-zero)>=0?'+':''}${(clock-zero).toFixed(2)} s  AT ${(clock-base).toFixed(2)}${k.valid?'':'  (crest extrapolated)'}`;
      tiles.push({side:sideTile(view,masks,meas,root,H,label,tip,sheet.some(r=>r.state>.5)?sheet:null),phone:phone && phoneTile(phone,label,window.__labCutPx)});
      say('moment',i,'t',tn.toFixed(2),'tip',JSON.stringify(row.tip&&[row.tip.z,row.tip.y,row.tip.state]),'tube',JSON.stringify(row.tube&&[row.tube.width,row.tube.height,row.tube.closed]),'face',row.face_deg,'white',row.white_over_crest,'at',now());
    }
    timing.seek_s=+seekS.toFixed(1); timing.phone_s=+phoneS.toFixed(1); timing.side_s=+sideS.toFixed(1); timing.lab_s=now();
    return {timing,lipat,search:seen.slice(-12),
      cut:{column:col,x:+x0.toFixed(2),H:+H.toFixed(3),P:+info.P.toFixed(3),throws:+info.throws.toFixed(3),T:+T.toFixed(3),wave:info.wave,base_clock:+base.toFixed(3),zero_clock:+zero.toFixed(3),
        zero_at:+(zero-base).toFixed(3),crest_speed:+info.speed[2].toFixed(2),columns:cs.n,rows:L.maps.rows,slab:o.slab,frame:o.frame,side:o.side,crop:window.__labCrop??null},
      moments:rows,
      strips:{side:strip(tiles.map(t=>t.side)),phone:phoned.size ? strip(tiles.filter(t=>t.phone).map(t=>t.phone)) : null},
      tiles:o.tiles ? tiles.map(t=>({side:t.side.toDataURL('image/png'),phone:t.phone?.toDataURL('image/png')})) : []};
  }
  addEventListener('DOMContentLoaded',()=>{ main().then(r=>{ window.__labResult=r; },e=>{ window.__labResult={error:e.message+' '+(e.stack||'').split('\n').slice(1,4).join(' | ')}; }); });
}
module.exports={LAB};
