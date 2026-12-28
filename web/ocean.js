// Local surf-zone illustration. Metres, seconds, +z toward shore.
// Solve the linear dispersion relation at an illustrative breaking depth.
// See research/sea_preview.md for the assumptions behind the scene.
function waveNumber(period, height) {
  const omega = 2 * Math.PI / period, depth = Math.max(.2, height / .78);
  let k = omega / Math.sqrt(9.81 * depth);
  for (let i = 0; i < 6; i++) {
    const t = Math.tanh(k * depth);
    k -= (k * t - omega * omega / 9.81) / (t + k * depth * (1 - t * t));
  }
  return k;
}

const surface = `
uniform float clock, face, omega, k, wind, closing;
varying vec3 world;
varying vec3 crest;

void main() {
  float x = position.x, d = -position.z;
  float bank = 29. + (1. - closing) * (6.*sin(.093*x) + 3.*sin(.21*x));
  float inside = 1. - smoothstep(bank-12., bank+4., d);
  float breaking = smoothstep(bank-12.,bank,d) * (1.-smoothstep(bank,bank+7.,d));
  float phase = k*(d-29.) + omega*clock + .28*sin(x*.087+d*.04) + .12*sin(x*.28);
  float group = .84 + .16*cos(phase*.26 + x*.024);
  float a = .5*face*group*(1.-.73*inside);
  float peak = cos(phase), slope = sin(phase);
  float steep = min(.73, k*a + .37 + .19*breaking);
  float y = a*(peak + .18*cos(2.*phase) + .05*cos(3.*phase))/1.05;
  float z = -d + steep*slope/k + .26*breaking*a*peak;
  // Cross seas and short wind ripples ride on the shoaling set.
  float chop = (.012 + .085*wind)*min(1.,face*2.);
  y += chop*(sin(x*.89 + d*1.4 + clock*4.) + .55*sin(d*2.71-x*1.6+clock*5.6));
  y += a*.12*sin(x*.37+d*.43+clock*1.8);
  float section = smoothstep(-.5,.75,sin(.22*x+.071*d)+.45*sin(.65*x+clock*.45));
  float lip = mix(section,1.,closing);
  crest = vec3(peak, lip*breaking, inside);
  world = vec3(x,y,z);
  gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
}`;

// The same sky illuminates both the horizon and the Fresnel reflection.
const light = `
uniform sampler2D grain;
uniform float clock;
float noiseAt(vec2 p){return texture2D(grain,p/256.).r;}
vec3 sky(vec3 v){
  float h = max(0.,v.y);
  vec3 c = mix(vec3(.92,.90,.81),vec3(.19,.53,.78),1.-exp(-5.5*h));
  vec2 p = v.xz/(h+.02)*4. + vec2(.017*clock,0.);
  float cloud = .58*noiseAt(p)+.27*noiseAt(2.4*p)+.15*noiseAt(6.5*p);
  c = mix(c,vec3(1.,.98,.94),smoothstep(.49,.82,cloud)*smoothstep(.0,.28,h));
  float sun = max(dot(v,normalize(vec3(.42,.23,-1.))),0.);
  return c + vec3(1.,.84,.63)*(.42*pow(sun,32.)+1.3*pow(sun,2500.));
}`;

const water = light + `
uniform float face, wind, drift;
varying vec3 world, crest;
void main(){
  vec3 v = normalize(cameraPosition-world);
  float r = length(cameraPosition-world);
  vec2 p = world.xz;
  vec2 ripple = p - vec2(.11,drift*.34)*clock;
  vec2 fine = texture2D(grain,ripple*.026).rg + texture2D(grain,(ripple*2.6-vec2(clock*.53,0.))*.026).gb - 1.;
  vec3 n = normalize(cross(dFdx(world),dFdy(world)));
  if(n.y<0.) n=-n;
  n = normalize(n+vec3(fine.x,0.,fine.y)*(.085+.24*wind)*exp(-.012*r));
  vec3 ray = reflect(-v,n);
  float fresnel = .021+.979*pow(1.-clamp(dot(n,v),0.,1.),5.);
  float glow = smoothstep(-.25,.7,crest.x)*smoothstep(.05,.5,face);
  vec3 body = mix(vec3(.015,.14,.19),vec3(.01,.53,.53),.2+.54*glow+.20*crest.z);
  body *= .74 + .3*n.y + .35*n.z;
  vec3 c = mix(body,sky(ray),fresnel);
  float sun = max(dot(ray,normalize(vec3(.42,.23,-1.))),0.);
  c += vec3(1.,.89,.7)*pow(sun,500.)*2.;
  // Broken white water stretches shoreward and fragments into smaller patches.
  vec2 q = (p-vec2(.12,1.12)*clock)*1.6;
  float foam = .5*noiseAt(q)+.28*noiseAt(q*3.1)+.14*noiseAt(q*9.)+.08*noiseAt(q*20.);
  float froth = crest.y*smoothstep(.42,.99,crest.x)+crest.z*(.28+.38*crest.x);
  float cover = smoothstep(.35,.68,froth+foam-.5)*smoothstep(.1,.65,face);
  c = mix(c,vec3(.87,.96,.97)*(.77+.32*foam),cover);
  gl_FragColor=vec4(mix(c,vec3(.85,.87,.83),1.-exp(-.003*r)),1.);
}`;

// Place the headlands at the measured OSM ray distances. Relief is illustrative.
function headlands(T, spot, grain) {
  const vertices = [];
  for (let i=0; i<180; i++) {
    const a = spot.land[i], b = spot.land[(i+1)%180];
    if (!a || !b || Math.max(a,b) > Math.min(a,b)*1.45) continue;
    const angle = j => (2*j-spot.facing)*Math.PI/180;
    const edge = (j,d,y) => [d*1000*Math.sin(angle(j)),y,-29-d*1000*Math.cos(angle(j))];
    const relief = j => 21+7*Math.sin(5*angle(j))+4*Math.sin(17*angle(j))+1.5*Math.sin(53*angle(j));
    const l = edge(i,a,-7), r = edge(i+1,b,-7);
    const topL = edge(i,a,relief(i)), topR = edge(i+1,b,relief(i+1));
    vertices.push(...l,...r,...topL,...topL,...r,...topR);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  return new T.Mesh(geometry,new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{grain:{value:grain}},
    vertexShader:`varying vec3 point;
      void main(){point=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 point; uniform sampler2D grain;
      void main(){
        vec2 p = vec2(point.x+point.z*.83,point.y);
        float ridge = texture2D(grain,p*vec2(.001,.0003)).r;
        float band = texture2D(grain,p*vec2(.005,.009)).r;
        float n = texture2D(grain,p*.023).r;
        float fog = 1.-exp(-.0012*distance(cameraPosition,point));
        vec3 rock = mix(vec3(.15,.17,.18),vec3(.81,.61,.39),.6*ridge+.27*band+.13*n);
        rock *= .68+.32*smoothstep(.0,7.,point.y);
        gl_FragColor = vec4(mix(rock,vec3(.88,.87,.79),fog),1.);
      }`
  }));
}

function oceanScene(T, canvas) {
  const renderer = new T.WebGLRenderer({canvas, powerPreference:'low-power', alpha:false});
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(38, 1, .2, 12000);
  const texels = new Uint8Array(256*256*4);
  for (let i=0; i<texels.length; i++) texels[i] = Math.random()*256;
  const grain = new T.DataTexture(texels,256,256);
  grain.generateMipmaps = true;
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.magFilter = T.LinearFilter;
  grain.needsUpdate = true;
  const uniforms = {grain:{value:grain},clock:{value:0},face:{value:0},wind:{value:0},
                    omega:{value:0},closing:{value:0},drift:{value:0},k:{value:0}};
  const sky = new T.Mesh(new T.SphereGeometry(10000,32,16),new T.ShaderMaterial({
    uniforms, side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){ dir=position-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader:light+'varying vec3 dir; void main(){ gl_FragColor=vec4(sky(normalize(dir)),1.); }'
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  // Concentrate vertices in the break and use wider spacing offshore.
  const grid = new T.PlaneGeometry(2,2,288,256);
  const pos = grid.attributes.position;
  for (let i=0; i<pos.count; i++) {
    const u = pos.getX(i), v = (pos.getY(i)+1)/2;
    const d = 104*v + 1100*v**16 - 18;
    pos.setXYZ(i,u*(72+Math.max(d,0)*4*u*u),0,-d);
  }
  const sea = new T.Mesh(grid,new T.ShaderMaterial({
    uniforms, vertexShader:surface, fragmentShader:water, side:T.DoubleSide
  }));
  sea.frustumCulled = false;
  scene.add(sea);

  let az = -.31, elevation = .18, radius = 29;
  let visible = false, moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0, previous = 0, dirty = true;
  function render(ms) {
    frame = 0;
    if (!visible || document.hidden || $('details').open || !canvas.clientWidth) return;
    if (dirty || ms-previous >= 32) {
      if (moving && previous && ms > previous) uniforms.clock.value += (ms-previous)/1000;
      previous = ms;
      dirty = false;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const scale = Math.min(devicePixelRatio,1.6,Math.sqrt(560000/(w*h)));
      if (canvas.width !== Math.floor(w*scale) || canvas.height !== Math.floor(h*scale))
        renderer.setSize(w*scale,h*scale,false);
      camera.aspect = w/h;
      camera.updateProjectionMatrix();
      camera.position.set(radius*Math.sin(az),Math.max(radius*Math.tan(elevation),1.6+uniforms.face.value*.65),radius*Math.cos(az)-29);
      camera.lookAt(0,0,-29);
      renderer.render(scene,camera);
    }
    if (moving) frame = requestAnimationFrame(render);
  }
  function invalidate() {
    dirty = true;
    if (!frame) frame = requestAnimationFrame(render);
  }
  new ResizeObserver(invalidate).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    previous = 0;
    invalidate();
  }).observe(canvas);
  $('details').addEventListener('close',()=>{ previous = 0; invalidate(); });
  document.addEventListener('visibilitychange',()=>{ previous = 0; invalidate(); });
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  function orbit(dx,dy) {
    az = clamp(az+dx,-1.16,1.16);
    elevation = clamp(elevation+dy,.055,1.15);
    invalidate();
  }
  let x, y;
  canvas.onpointerdown = e => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    x = e.clientX;
    y = e.clientY;
  };
  canvas.onpointermove = e => {
    if (!e.isPrimary || !canvas.hasPointerCapture(e.pointerId)) return;
    orbit((x-e.clientX)*.005,(e.clientY-y)*.005);
    x = e.clientX;
    y = e.clientY;
  };
  canvas.onkeydown = e => {
    const delta = {ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key];
    if (delta) { e.preventDefault(); orbit(...delta); }
  };
  $('zoom').oninput = e => { radius = +e.target.value; invalidate(); };
  $('view').onclick = () => {
    [az,elevation,radius] = elevation > .45 ? [-.31,.18,29] : [.48,.82,40];
    $('zoom').value = radius;
    invalidate();
  };
  const label = () => { $('play').textContent = moving ? 'Pause' : 'Play'; };
  label();
  $('play').onclick = () => { moving = !moving; previous = 0; label(); invalidate(); };
  let coast, beach;
  return (h, spot) => {
    if (beach !== spot.id) {
      if (coast) {
        scene.remove(coast);
        coast.geometry.dispose();
        coast.material.dispose();
      }
      beach = spot.id;
      coast = headlands(T,spot,grain);
      scene.add(coast);
    }
    const period = h[5] || 8;
    uniforms.face.value = h[0];
    uniforms.omega.value = 2*Math.PI/period;
    uniforms.k.value = waveNumber(period,h[0]);
    uniforms.wind.value = Math.min(1,h[1]/35);
    uniforms.drift.value = h[4] === 'x' ? -1 : h[4] === 'n' ? 1 : 0;
    uniforms.closing.value = h[9];
    invalidate();
  };
}
