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

const waves = `
uniform float clock, face, omega, k, wind, closing;
vec3 surfaceAt(vec3 base, out vec3 crest) {
  float x = base.x, d = -base.z;
  float bank = 29. + (1. - closing) * (6.*sin(.093*x) + 3.*sin(.21*x));
  float inside = 1. - smoothstep(bank-12., bank+4., d);
  float breaking = smoothstep(bank-12.,bank,d) * (1.-smoothstep(bank,bank+7.,d));
  float phase = k*(d-29.) + omega*(clock-2.) + .28*sin(x*.087+d*.04) + .12*sin(x*.28);
  float group = .84 + .16*cos(phase*.26 + x*.024);
  float a = .5*face*group*(1.-.73*inside);
  float peak = cos(phase), slope = sin(phase);
  float steep = min(.73, k*a + .37 + .19*breaking);
  float y = a*(peak + .18*cos(2.*phase) + .05*cos(3.*phase))/1.05;
  float z = -d + steep*slope/k + .26*breaking*a*peak;
  // Cross seas and short wind ripples ride on the shoaling set.
  float chop = (.012 + .085*wind)*min(1.,face*2.)*(1.-smoothstep(18.,68.,abs(x)+abs(d-29.)));
  y += chop*(sin(x*.89 + d*1.4 + clock*4.) + .55*sin(d*2.71-x*1.6+clock*5.6));
  y += a*.12*sin(x*.37+d*.43+clock*1.8);
  float section = smoothstep(-.5,.75,sin(.22*x+.071*d)+.45*sin(.65*x+clock*.45));
  float lip = mix(section,1.,closing);
  crest = vec3(peak, lip*breaking, inside);
  return vec3(x,y,z);
}`;

const surface = waves + `
varying vec3 world;
varying vec3 crest, swellNormal;
void main() {
  world = surfaceAt(position,crest);
  vec3 unused;
  vec3 dx = surfaceAt(position+vec3(.05,0.,0.),unused)-world;
  vec3 dz = surfaceAt(position+vec3(0.,0.,.05),unused)-world;
  swellNormal = normalize(cross(dz,dx));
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
varying vec3 world, crest, swellNormal;
uniform vec3 reef;
void main(){
  vec3 v = normalize(cameraPosition-world);
  float r = length(cameraPosition-world);
  vec2 p = world.xz;
  vec2 ripple = p - vec2(.11,drift*.34)*clock;
  vec2 fine = texture2D(grain,ripple*.026).rg + texture2D(grain,(ripple*2.6-vec2(clock*.53,0.))*.026).gb - 1.;
  vec3 n = normalize(mix(swellNormal,vec3(0.,1.,0.),.86*smoothstep(56.,220.,r)));
  if(n.y<0.) n=-n;
  n = normalize(n+vec3(fine.x,0.,fine.y)*(.085+.24*wind)*exp(-.005*r));
  vec3 ray = reflect(-v,n);
  float fresnel = .021+.979*pow(1.-clamp(dot(n,v),0.,1.),5.);
  float glow = smoothstep(-.25,.7,crest.x)*smoothstep(.05,.5,face);
  vec3 body = mix(vec3(.015,.14,.19),vec3(.085,.45,.45),.2+.54*glow+.20*crest.z);
  body *= .74 + .3*n.y + .35*n.z;
  vec3 c = mix(body,sky(ray),fresnel);
  float sun = max(dot(ray,normalize(vec3(.42,.23,-1.))),0.);
  c += vec3(1.,.89,.7)*pow(sun,500.)*2.;
  // Broken white water stretches shoreward and fragments into smaller patches.
  vec2 driftFoam = p-vec2(.12,1.12)*clock;
  float eddy = noiseAt(driftFoam*.23)+.4*noiseAt(driftFoam*.59);
  vec2 q = driftFoam*1.6 + 3.*vec2(eddy,noiseAt(driftFoam*.36));
  float foam = .5*noiseAt(q)+.28*noiseAt(q*3.1)+.14*noiseAt(q*9.)+.08*noiseAt(q*20.);
  float froth = crest.y*smoothstep(.42,.99,crest.x)+crest.z*(.1+.20*crest.x);
  // White water persists on the inside after the crest passes.
  float wash = smoothstep(.26,.76,crest.z)*(.09+.33*eddy+.16*sin(.48*p.y-clock*1.45+eddy*4.));
  float shoal = reef.z > 0. ? 1.-smoothstep(.82,1.47,length((p-reef.xy)/vec2(reef.z*.87,reef.z))) : 0.;
  float cover = smoothstep(.3,.67,froth+foam-.5+wash+.76*shoal)*smoothstep(.1,.65,face);
  c *= 1.-.36*shoal;
  c = mix(c,vec3(.87,.96,.97)*(.77+.32*foam),cover);
  gl_FragColor=vec4(mix(c,vec3(.85,.87,.83),1.-exp(-.0016*r)),1.);
}`;

// 20 m coastal survey, south to north, decimetres above mean sea level.
const survey = /*SURVEY*/null;
// Keep the illustrative break offshore if the marker dries at low tide.
// Trace the facing on the survey until the selected set has breaking depth.
function offshoreDistance(spot, tide, face) {
  const {n,cell_m:step} = survey, grid = survey.beaches[spot.id], mid = (n-1)/2;
  const angle = spot.facing*Math.PI/180, depth = Math.max(.65,face/.78);
  const east = Math.sin(angle), north = Math.cos(angle);
  for (let d=0;d<mid*step;d+=2) {
    const x = mid+d*east/step, y = mid+d*north/step;
    const i = Math.floor(y)*n+Math.floor(x), u = x%1, v = y%1;
    const bed = u+v <= 1
      ? grid[i]*(1-u-v)+grid[i+1]*u+grid[i+n]*v
      : grid[i+n+1]*(u+v-1)+grid[i+1]*(1-v)+grid[i+n]*(1-u);
    if (tide-.1*bed >= depth) return d;
  }
  return 0;
}
function headlands(T, spot, grain, reef, tide) {
  reef.set(0,0,0);
  const vertices = [], indices = [];
  const bearing = spot.facing*Math.PI/180, c = Math.cos(bearing), s = Math.sin(bearing);
  const {n,cell_m:step} = survey, ground = survey.beaches[spot.id], mid = (n-1)/2;
  for (let row=0;row<n;row++) {
    for (let col=0;col<n;col++) {
      const i = row*n+col, east = (col-mid)*step, north = (row-mid)*step;
      vertices.push(c*east-s*north,ground[i]*.1,-29-s*east-c*north);
      if (row<n-1 && col<n-1) indices.push(i,i+1,i+n,i+1,i+n+1,i+n);
    }
  }
  // The 20 m grid smooths narrow summits. Use the rock outlines and peak
  // measurements separately, keeping the finer mapped outline at Tonel.
  const lion = spot.rocks.find(rock => rock.way===1225213842);
  for (const rock of survey.rocks[spot.id]) {
    const isLion = lion && rock.outline.some(([x,y]) => Math.hypot(x-lion.points[0][0],y-lion.points[0][1])<step);
    const outline = (isLion ? lion.points : rock.outline).slice();
    if (outline[0].every((v,i) => v === outline.at(-1)[i])) outline.pop();
    const [east,north] = isLion ? [0,1].map(i => outline.reduce((sum,p) => sum+p[i],0)/outline.length) : rock.xy;
    const width = Math.max(...outline.map(([x,y]) => Math.hypot(x-east,y-north)));
    if (!reef.z && width>=5) reef.set(c*east-s*north,-29-s*east-c*north,width);
    const height = rock.top, foot = rock.foot ?? -3;
    // Remove the coarse summit underneath the detailed contour.
    if (isLion) {
      const xs = rock.outline.map(p=>p[0]), ys = rock.outline.map(p=>p[1]);
      for (let j=Math.ceil(Math.min(...xs)/step);j<=Math.floor(Math.max(...xs)/step);j++)
        for (let k=Math.ceil(Math.min(...ys)/step);k<=Math.floor(Math.max(...ys)/step);k++) {
          const y = 3*((mid+k)*n+mid+j)+1;
          vertices[y] = Math.min(vertices[y],foot);
        }
    }
    function contour(band) {
      const ring = [];
      for (let i=0;i<outline.length;i++) {
        const a = outline[i], b = outline[(i+1)%outline.length];
        for (let j=0;j<9;j++) {
          const u = i*9+j;
          const r = [1.15,1,.91,.76,.48,0][band]+(band===5 ? 0 : .047*Math.sin(37*u+band));
          const dx = (a[0]+(b[0]-a[0])*j/9-east)*r;
          const dy = (a[1]+(b[1]-a[1])*j/9-north)*r;
          const x = east+dx, y = north+dy;
          const shoulder = isLion ? .7+.3*Math.exp(-((dx+10)**2+dy*dy)/48) : 1;
          const h = foot+(height-foot)*[0,.28,.55,.82,.95,1][band];
          const yTop = band===5 ? height : Math.min(height,h*shoulder+.18*Math.cos(7*u+band));
          ring.push([c*x-s*y,yTop,-29-s*x-c*y]);
        }
      }
      return ring;
    }
    const start = vertices.length/3;
    for (let j=0;j<=5;j++) {
      const row = contour(j);
      for (let i=0;i<row.length;i++) {
        vertices.push(...row[i]);
        if (j===0) continue;
        const base = start+(j-1)*row.length;
        const a = base+i, b = base+(i+1)%row.length;
        indices.push(a,a+row.length,b);
        if (j<5) indices.push(b,a+row.length,b+row.length);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const stack = new Float32Array(vertices.length/3);
  stack.fill(1,n*n);
  geometry.setAttribute('stack',new T.BufferAttribute(stack,1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new T.Mesh(geometry,new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{grain:{value:grain},tide},
    vertexShader:`attribute float stack; varying float stone; varying vec3 point, slope; uniform float tide;
      void main(){
        stone=stack; slope=normal;
        point=(modelMatrix*vec4(position,1.)).xyz-vec3(0.,tide,0.);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`varying float stone; varying vec3 point, slope; uniform sampler2D grain;
      void main(){
        vec2 p = vec2(point.x+point.z*.83,point.y+.26*point.z);
        p += .75*texture2D(grain,point.xz*.003).gb + .18*texture2D(grain,p*.012).rg;
        float ridge = texture2D(grain,p*vec2(.001,.0003)).r;
        float band = texture2D(grain,p*vec2(.005,.009)).r;
        float n = texture2D(grain,p*.023).r;
        float fog = 1.-exp(-.0012*distance(cameraPosition,point));
        vec3 rock = mix(vec3(.15,.17,.18),vec3(.81,.61,.39),.6*ridge+.27*band+.13*n);
        vec3 flatNormal = normalize(cross(dFdx(point),dFdy(point)));
        vec3 normal = normalize(mix(gl_FrontFacing ? slope : -slope,flatNormal,.18+.48*stone));
        float strata = texture2D(grain,vec2(p.x*.002,point.y*.022+.008*ridge)).r;
        rock *= .61+.58*strata+.19*band;
        float lit = max(0.,dot(normal,normalize(vec3(.6,.55,-.4))));
        rock *= (.54+.57*lit)*(.53+.47*smoothstep(.1,2.6,point.y+n));
        rock *= .66+.48*texture2D(grain,p*vec2(.025,.16)).g;
        rock += .15*(texture2D(grain,point.xz*.043).r-.5);
        float sand = (1.-stone)*smoothstep(.93,.996,abs(normal.y))*(1.-smoothstep(2.2,3.,point.y));
        vec3 beach = mix(vec3(.44,.37,.29),vec3(.86,.74,.56),smoothstep(.05,1.1,point.y));
        rock = mix(rock,beach*(.9+.15*n),sand);
        float scrub = (1.-stone)*smoothstep(4.,12.,point.y)*smoothstep(.72,.95,abs(normal.y)+.2*(ridge-.5));
        rock *= mix(vec3(1.),vec3(.59,.78,.51)*(.73+.54*n),scrub);
        gl_FragColor = vec4(mix(rock,vec3(.88,.87,.79),fog),1.);
      }`
  }));
}

// A single illustrative rider for scale. The board samples the same surface
// as the water mesh, including the shoreward displacement of steep crests.
function makeRider(T,scene,sea) {
  const anchor = new T.Vector3(), angles = new T.Vector2();
  const material = new T.ShaderMaterial({
    uniforms:{...sea,anchor:{value:anchor},angles:{value:angles}},
    vertexShader: waves + `
      uniform vec3 anchor;
      uniform vec2 angles;
      varying vec3 tint;
      void main(){
        vec3 unused;
        vec3 dir = vec3(sin(angles.x),0.,cos(angles.x));
        vec3 bow = surfaceAt(anchor+.75*dir,unused);
        vec3 tail = surfaceAt(anchor-.75*dir,unused);
        vec3 centre = surfaceAt(anchor,unused);
        vec3 forward = normalize(bow-tail);
        vec3 right = normalize(cross(vec3(0.,1.,0.),forward));
        vec3 up = cross(forward,right);
        mat3 basis = mat3(right*cos(angles.y)+up*sin(angles.y),up*cos(angles.y)-right*sin(angles.y),forward);
        vec3 p = centre + basis*(instanceMatrix*vec4(position,1.)).xyz;
        mat3 m = mat3(instanceMatrix);
        vec3 n = normalize(basis*m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
        tint = instanceColor*(.56+.44*max(0.,dot(n,normalize(vec3(.5,1.,-.3))))) + .09*pow(1.-abs(dot(normalize(cameraPosition-p),n)),3.);
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader:'varying vec3 tint; void main(){ gl_FragColor=vec4(tint,1.); }'
  });
  const model = new T.InstancedMesh(new T.SphereGeometry(1,12,8),material,52);
  model.frustumCulled = false;
  scene.add(model);
  const bone = new T.Object3D(), vertical = new T.Vector3(0,1,0);
  const suit = new T.Color(.07,.09,.11), skin = new T.Color(.78,.5,.33);
  const board = new T.Color(1,.85,.35), vest = new T.Color(.95,.29,.09);
  const point = (x,y,z) => new T.Vector3(x,y,z);
  const fall = new T.Matrix4(), pivot = new T.Matrix4(), foam = new T.Color(1.56,1.7,1.8);
  let count, falling;
  function part(p,r,h,w,color=suit) {
    bone.position.copy(p);
    bone.scale.set(r,h,w);
    bone.updateMatrix();
    if (falling) bone.matrix.premultiply(fall);
    model.setMatrixAt(count,bone.matrix);
    model.setColorAt(count++,color);
    bone.quaternion.identity();
  }
  function limb(a,b,r,color=suit,width=r) {
    const axis = b.clone().sub(a), length = axis.length();
    bone.quaternion.setFromUnitVectors(vertical,axis.normalize());
    part(a.clone().lerp(b,.5),width,length*.5+r*.45,r,color);
  }
  const smooth = T.MathUtils.smoothstep;
  return () => {
    const period = Math.PI*2/sea.omega.value;
    model.visible = sea.face.value >= .45 && period >= 4;
    if (!model.visible) return;
    const cycle = 3*period, speed = sea.omega.value/sea.k.value;
    const ride = Math.min(4,12/speed,period*.48);
    const t = (sea.clock.value+period-2)%cycle-period;
    // Accelerate onto the wave, turn across the face and paddle back outside.
    const turn = smooth(t,ride-.6,ride+1.1), back = smooth(t,ride,2*period-2);
    const stand = smooth(t,.15,1.05)*(1-smooth(t,ride-.65,ride+.35));
    const drive = smooth(t,-1,.4);
    const travel = Math.min(t,ride)*(.98+(speed-.98)*drive);
    anchor.z = -29 + Math.min(4,.58/sea.k.value) + travel*(1-back)-period*back;
    anchor.x = -1.5+Math.max(0,Math.min(t,ride))*1.5*(1-back);
    const stroke = 2*Math.PI*(Math.round(.69*cycle)*t/cycle+.17*Math.sin(2*Math.PI*t/period));
    angles.set(.5*stand+Math.PI*(turn-smooth(t,2*period-2,2*period))+.045*Math.sin(stroke),.075*Math.sin(stroke)*(1-stand));
    count = 0;
    // Alternate an example wipeout with a clean ride in larger or closing surf.
    // This is animation timing, never a probability of falling.
    const set = Math.floor((sea.clock.value+period-2)/cycle);
    const wipe = (sea.face.value >= 1.5 || sea.closing.value >= .6) && set%2 === 0;
    const age = t-Math.min(.94,ride*.45);
    const flight = wipe ? Math.max(0,age) : 0;
    const impact = smooth(flight,.56,.87), recovery = smooth(flight,1.18,2.55);
    const separation = smooth(flight,0,.68)*(1-recovery);
    bone.rotation.x = separation*.31;
    part(point(0,.035,-.22*separation),.285,.06,1.06,board);
    falling = flight>0 && recovery<1;
    if (falling) {
      const launch = Math.min(3.4,1.85+.55*sea.face.value);
      const rise = Math.max(-1.3,flight*(launch-4.905*flight));
      const lift = (1-recovery)*(rise+(1.04*impact*smooth(flight,1.04,1.38)));
      fall.makeRotationFromEuler(new T.Euler(2.35*smooth(flight,0,.96)*(1-smooth(flight,1,1.36)),0,.7*separation));
      fall.setPosition(-.91*separation,.55+lift,1.33*separation);
      fall.multiply(pivot.makeTranslation(0,-.55,0));
    }
    const hip = point(0,.17+.45*stand,-.22+.14*stand);
    const neck = point(.08*stand,.36+.75*stand,.36-.29*stand);
    limb(hip,neck,.14,vest,.2);
    part(hip,.17,.115,.15);
    part(neck.clone().add(point(0,.12,.08)),.104,.135,.112,skin);
    part(neck.clone().add(point(0,.19,.046)),.11,.092,.116);
    for (const side of [-1,1]) {
      const knee = point(.11*side,.16,-.62).lerp(point(.21,.33,.34*side),stand);
      const foot = point(.11*side,.15,-1.03).lerp(point(0,.117,.36*side-.07),stand);
      limb(hip.clone().add(point(side*.09,0,0)),knee,.094);
      limb(knee,foot,.068);
      part(foot,.065,.05,.116);
      // Opposite arms, submerged pull on 20–70% of each stroke.
      const u = ((stroke/(2*Math.PI)+(side>0?.5:0))%1+1)%1;
      const theta = Math.PI*(u-.2);
      const shoulder = neck.clone().add(point(.165*side,-.055,-.035));
      const hand = shoulder.clone().add(point(.16*side,-.21-.32*Math.sin(2*theta),.55*Math.cos(2*theta)));
      hand.lerp(neck.clone().add(point(.54*side,-.1+.06*side,.4*side)),stand);
      const arm = hand.clone().sub(shoulder), length = Math.min(.667,arm.length());
      arm.normalize();
      hand.copy(shoulder).addScaledVector(arm,length);
      const bend = point(side,.7-1.5*stand,-.15);
      bend.addScaledVector(arm,-arm.dot(bend)).normalize();
      const elbow = shoulder.clone().lerp(hand,.5).addScaledVector(bend,Math.sqrt(.335**2-(length/2)**2));
      limb(shoulder,elbow,.06);
      limb(elbow,hand,.047);
      part(hand,.04,.033,.085,skin);
    }
    falling = false;
    const splash = flight-.65;
    if (splash>0 && splash<.85) {
      for (let i=0;i<32;i++) {
        const angle = i*2.4, r = .17+splash*(1+(i%5)*.31);
        const y = splash*(1.5+(i%8)*.36-4.905*splash);
        if (y>0) part(point(-.9+r*Math.sin(angle),y,1.3+r*Math.cos(angle)),.025,.04,.025,foam);
      }
    }
    model.count=count;
    model.instanceMatrix.needsUpdate=true;
    model.instanceColor.needsUpdate=true;
  };
}

// Regional scale uses kilometres. The centre is 37.15 N, 8.76 W.
// The underlying coordinates match engine/basemap.py and the raster bounds.
function coastView(T, scene, camera, canvas, redraw, choose) {
  const layer = $('markers'), point = new T.Vector3();
  const kx = 111.32*Math.cos(37.1*Math.PI/180), ky = 110.96;
  const width = .84*kx, height = .67*ky;
  const map = new T.PlaneGeometry(width,height,256,256);
  map.rotateX(-Math.PI/2);
  const loader = new T.TextureLoader();
  const imagery = loader.load('algarve.jpg',redraw,undefined,() => {
    // File URLs can block textures. Keep the coast and markers usable offline.
    const fallback = document.createElement('canvas');
    fallback.width = fallback.height = 1024;
    const ctx = fallback.getContext('2d');
    ctx.fillStyle = '#063548';
    ctx.fillRect(0,0,1024,1024);
    ctx.scale(1024/(14*width),1024/(14*height));
    ctx.translate(-.173*kx*14,.248*ky*14);
    ctx.fillStyle = '#566649';
    ctx.fill(new Path2D(D.base.land));
    terrain.material.uniforms.imagery.value = new T.CanvasTexture(fallback);
    redraw();
  });
  const heights = loader.load('terrain.png',redraw);
  const region = new T.Group(), centre = new T.Vector2();
  const detail = {value:0};
  const terrain = new T.Mesh(map,new T.ShaderMaterial({
    uniforms:{ imagery:{value:imagery}, heights:{value:heights}, centre:{value:centre}, detail },
    vertexShader:`uniform sampler2D heights;
      uniform float detail;
      uniform vec2 centre;
      varying vec3 world;
      varying vec2 st;
      void main(){
        st=uv;
        vec3 p=position;
        vec2 d=abs(p.xz-centre);
        float edge=max(d.x,d.y);
        p.y=texture2D(heights,uv).r*mix(3.06,1.02,detail);
        // Place the regional sea below the animated troughs. Keep the
        // measured upland elevations outside the local survey.
        p.y-=detail*(.008*(1.-smoothstep(.0,.012,p.y))+.18*(1.-smoothstep(.52,.81,edge)));
        world=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`uniform sampler2D imagery, heights;
      uniform float detail;
      varying vec3 world;
      varying vec2 st;
      void main(){
        vec3 c=texture2D(imagery,st).rgb;
        vec2 s=vec2(.002,0.);
        float slope=texture2D(heights,st+s.xy).r-texture2D(heights,st-s.xy).r;
        c *= 1.+clamp(slope*3.,-.26,.22);
        vec3 water=vec3(.025,.16,.218);
        c=mix(c,c*.52+water,smoothstep(.04,.2,c.b-c.r+.09));
        float edge=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
        c=mix(water,c,smoothstep(0.,.042,edge));
        float fog=detail*(1.-exp(-.0012*distance(cameraPosition,world)));
        gl_FragColor=vec4(mix(c,vec3(.88,.87,.79),fog),1.);
      }`
  }));
  terrain.position.set(((-9.002-8.162)/2+8.76)*kx,0,(37.15-(36.94+37.61)/2)*ky);
  region.add(terrain);
  scene.add(region);
  const markers = D.spots.map(spot => {
    const button = document.createElement('button');
    button.type = 'button';
    button.hidden = true;
    button.textContent = spot.name;
    button.onclick = () => choose(spot.id);
    layer.append(button);
    return {spot,button,x:spot.x/14-.415*kx,z:spot.y/14-.212*ky};
  });
  const offset = new T.Vector2();
  let scale = 1, distance;
  return {
    anchor(spot, offshore=0) {
      const m = markers.find(entry=>entry.spot===spot);
      detail.value = m ? 1 : 0;
      region.rotation.y = m ? spot.facing*Math.PI/180 : 0;
      region.scale.setScalar(m ? 1000 : 1);
      if (m) {
        centre.set(m.x-terrain.position.x,m.z-terrain.position.z);
        region.position.set(-1000*m.x,0,-1000*m.z).applyQuaternion(region.quaternion);
        region.position.z += offshore-29;
      } else region.position.set(0,0,0);
    },
    pan(dx,dy) {
      const ratio = distance*.73/canvas.clientHeight;
      offset.x = T.MathUtils.clamp(offset.x-dx*ratio,-23,26);
      offset.y = T.MathUtils.clamp(offset.y-dy*ratio,-21,18);
      redraw();
    },
    zoom(factor) {
      scale=T.MathUtils.clamp(scale*factor,.025,1.2);
      redraw();
    },
    reset() { offset.set(0,0); scale=1; },
    draw(w,h) {
      distance=Math.max(72,69*h/w)*scale;
      camera.fov=40;
      camera.near=.06;
      camera.updateProjectionMatrix();
      camera.position.set(offset.x,distance,offset.y+distance*.28);
      camera.lookAt(offset.x,0,offset.y);
      camera.updateMatrixWorld();
      const placed=[];
      const title=$('sceneTop').firstElementChild.getBoundingClientRect();
      const date=$('dateMenu').getBoundingClientRect();
      const bottom=$('readout').getBoundingClientRect().top-15;
      const lead=day().picks[S.level].spots[0];
      const rank = m => m.spot.id===lead ? 100 : fit(m.spot.id);
      for (const m of [...markers].sort((a,b)=>rank(b)-rank(a))) {
        point.set(m.x,0,m.z).project(camera);
        const x=(1+point.x)*w/2, y=(1-point.y)*h/2;
        const el=m.button;
        el.hidden=x<8 || x>w-8 || y<15 || y>bottom || (x<title.right+24 && y<title.bottom+15) || (x>date.left-24 && y<date.bottom+15);
        if (el.hidden) continue;
        const side=x>w*.60 ? -1:1;
        const length=30+7*m.spot.name.length;
        const l=side<0 ? x-length : x-10, r=side<0 ? x+10 : x+length;
        const label=!placed.some(p=>Math.abs(p.y-y)<29 && r>p.l && l<p.r);
        if (!label && placed.some(p=>Math.abs(p.y-y)<18 && x>p.l-9 && x<p.r+9)) {
          el.hidden = true;
          continue;
        }
        placed.push({l:label?l:x-9,r:label?r:x+9,y});
        el.className=(label ? 'named' : 'pin')+(side<0 ? ' west':'')+(m.spot.id===lead ? ' first':'');
        el.style.left=x+'px';
        el.style.top=y+'px';
        el.setAttribute('aria-label',m.spot.name+' '+metres(at(m.spot.id)[0]));
      }
    }
  };
}

function oceanScene(T, canvas) {
  const renderer = new T.WebGLRenderer({canvas, powerPreference:'low-power', alpha:false});
  const scene = new T.Scene(), waterGroup = new T.Group(), camera = new T.PerspectiveCamera(38, 1, .2, 12000);
  const texels = new Uint8Array(256*256*4);
  for (let i=0; i<texels.length; i++) texels[i] = Math.random()*256;
  const grain = new T.DataTexture(texels,256,256);
  grain.generateMipmaps = true;
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.magFilter = T.LinearFilter;
  grain.needsUpdate = true;
  const uniforms = {tide:{value:0},reef:{value:new T.Vector3()},grain:{value:grain},clock:{value:0},face:{value:0},wind:{value:0},
                    omega:{value:0},closing:{value:0},drift:{value:0},k:{value:0}};
  const sky = new T.Mesh(new T.SphereGeometry(10000,32,16),new T.ShaderMaterial({
    uniforms, side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){ dir=position-cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader:light+'varying vec3 dir; void main(){ gl_FragColor=vec4(sky(normalize(dir)),1.); }'
  }));
  sky.renderOrder = -1;
  scene.background = new T.Color(0x062938);
  scene.add(waterGroup);
  waterGroup.add(sky);

  // Concentrate vertices in the break and use wider spacing offshore.
  const grid = new T.PlaneGeometry(2,2,288,256);
  const pos = grid.attributes.position;
  for (let i=0; i<pos.count; i++) {
    const u = pos.getX(i), v = (pos.getY(i)+1)/2;
    const d = 104*v + 1100*v**16 - 18 - 480*(1-v)**24;
    pos.setXYZ(i,u*(72+(580+Math.abs(d)*4)*u*u),0,-d);
  }
  const sea = new T.Mesh(grid,new T.ShaderMaterial({
    uniforms, vertexShader:surface, fragmentShader:water, side:T.DoubleSide
  }));
  sea.frustumCulled = false;
  waterGroup.add(sea);
  const paddle = makeRider(T,waterGroup,uniforms);

  const overview = coastView(T,scene,camera,canvas,invalidate,selectBeach);
  let az = -.31, elevation = .18, radius = 29, target = 29, panX = 0, panZ = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0, previous = 0, dirty = true;
  function render(ms) {
    frame = 0;
    if (canvas.style.visibility === 'hidden' || !visible || document.hidden || !canvas.clientWidth) return;
    if (dirty || ms-previous >= 32) {
      if (moving && previous && ms > previous) uniforms.clock.value += (ms-previous)/1000;
      const dt = previous ? Math.min(.1,(ms-previous)/1000) : .033;
      radius += (target-radius)*(reduce.matches ? 1 : 1-Math.exp(-15*dt));
      if (Math.abs(target-radius)<.02) radius = target;
      previous = ms;
      dirty = false;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const scale = Math.min(devicePixelRatio,1.6,Math.sqrt(560000/(w*h)));
      if (canvas.width !== Math.floor(w*scale) || canvas.height !== Math.floor(h*scale))
        renderer.setSize(w*scale,h*scale,false);
      camera.aspect = w/h;
      waterGroup.visible = !S.overview;
      if (S.overview) {
        overview.draw(w,h);
        renderer.render(scene,camera);
        return;
      }
      camera.near = .2;
      camera.fov = 38 + 26*Math.max(0,1-camera.aspect);
      camera.updateProjectionMatrix();
      const lift = Math.max(elevation,1.24*T.MathUtils.smoothstep(radius,78,175));
      const reach = radius*Math.cos(lift);
      camera.position.set(panX+reach*Math.sin(az),Math.max(radius*Math.sin(lift),1.6+uniforms.face.value*.65),panZ+reach*Math.cos(az)-29);
      camera.lookAt(panX,0,panZ-29);
      paddle();
      renderer.render(scene,camera);
    }
    if (moving || radius !== target) frame = requestAnimationFrame(render);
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
  document.addEventListener('visibilitychange',()=>{ previous = 0; invalidate(); });
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  function orbit(dx,dy) {
    az += dx;
    elevation = clamp(elevation+dy,.02,Math.PI/2-.001);
    invalidate();
  }
  function zoom(next) {
    if (S.overview) { overview.zoom(next/target); return; }
    if (next>192) { showRegion(); return; }
    target = clamp(next,8,175);
    invalidate();
  }
  function pan(dx,dy) {
    if (S.overview) { overview.pan(dx,dy); return; }
    const scale = 2*Math.tan(camera.fov*Math.PI/360)*radius/canvas.clientHeight, c = Math.cos(az), s = Math.sin(az);
    panX = clamp(panX-scale*(c*dx+s*dy),-300,300);
    panZ = clamp(panZ-scale*(c*dy-s*dx),-300,200);
    invalidate();
  }
  const pointers = new Map();
  let tap, touchStart;
  const gap = (a,b) => Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
    touchStart = e.pointerType==='touch' && e.isPrimary && pointers.size===1 ? e : null;
    if (!touchStart) tap=null;
  };
  canvas.onpointermove = e => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    if (touchStart && gap(e,touchStart)>9) touchStart=tap=null;
    const dx = e.clientX-last.clientX, dy = e.clientY-last.clientY;
    pointers.set(e.pointerId,e);
    if (pointers.size === 2) {
      const other = [...pointers.values()].find(p => p !== e);
      zoom(target*Math.max(5,gap(last,other))/Math.max(5,gap(e,other)));
      pan(dx/2,dy/2);
    } else if (S.overview || e.shiftKey || e.buttons === 2) pan(dx,dy);
    else orbit(-dx*.005,dy*.005);
  };
  canvas.onpointerup = canvas.onlostpointercapture = e => pointers.delete(e.pointerId);
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.addEventListener('wheel',e => {
    e.preventDefault();
    const delta = e.deltaY*(e.deltaMode === 1 ? 16 : 1);
    zoom(target*Math.exp(clamp(delta*(e.ctrlKey ? .012 : .003),-.6,.6)));
    if (!e.ctrlKey && e.deltaX) orbit(-e.deltaX*.003,0);
  },{passive:false});
  function playLabel() {
    $('play').classList.toggle('paused',!moving);
    $('play').setAttribute('aria-label',moving ? 'Pause waves' : 'Play waves');
  }
  playLabel();
  $('play').onclick = () => {
    moving=!moving;
    previous=0;
    playLabel();
    invalidate();
  };
  canvas.onkeydown = e => {
    if (e.key==='Home') { e.preventDefault(); resetCamera(); }
    if (e.key===' ' && !S.overview) {
      e.preventDefault();
      if (!e.repeat) $('play').click();
    }
    if (e.key === '+' || e.key === '=') zoom(target/1.3);
    if (e.key === '-') zoom(target*1.3);
    const move = {w:[0,36],s:[0,-36],a:[36,0],d:[-36,0]}[e.key.toLowerCase()];
    if (move) pan(...move);
    const delta = {ArrowLeft:[-.1,0],ArrowRight:[.1,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key];
    if (delta) { e.preventDefault(); if (S.overview) pan(-delta[0]*360,delta[1]*360); else orbit(...delta); }
  };
  function home() {
    const tonel = beach === 'tonel';
    az = tonel ? -1.24 : -.31;
    elevation = tonel ? .29 : .18;
    panX = tonel ? 38 : 0;
    panZ = tonel ? 21+(coast?.position.z || 0) : 0;
    zoom(tonel ? 78 : 29);
  }
  function resetCamera() {
    if (S.overview) { overview.reset(); invalidate(); }
    else home();
  }
  canvas.ondblclick = e => { if (e.pointerType!=='touch') resetCamera(); };
  canvas.onpointercancel = e => {
    pointers.delete(e.pointerId);
    touchStart=tap=null;
  };
  canvas.addEventListener('pointerup',e => {
    if (!touchStart || touchStart.pointerId!==e.pointerId || gap(e,touchStart)>9 || e.timeStamp-touchStart.timeStamp>300) {
      touchStart=tap=null;
      return;
    }
    touchStart=null;
    if (tap && e.timeStamp-tap.timeStamp<320 && gap(e,tap)<22) {
      resetCamera();
      tap = null;
    } else tap=e;
  });
  let coast, beach, wasOverview = false;
  return (h, spot) => {
    if (S.overview) {
      if (!wasOverview) { overview.reset(); overview.anchor(null); }
      wasOverview = true;
      invalidate();
      return;
    }
    if (wasOverview || beach !== spot.id) {
      wasOverview = false;
      if (coast) {
        waterGroup.remove(coast);
        coast.geometry.dispose();
        coast.material.dispose();
      }
      beach = spot.id;

      coast = headlands(T,spot,grain,uniforms.reef.value,uniforms.tide);
      waterGroup.add(coast);
      home();
      radius = target;
    }
    const period = h[5] || 8;
    uniforms.tide.value = day().sea[S.hour];
    const offset = offshoreDistance(spot,uniforms.tide.value,h[0]);
    if (beach==='tonel') panZ += offset-coast.position.z;
    uniforms.reef.value.y += offset-coast.position.z;
    coast.position.z = offset;
    overview.anchor(spot,offset);
    uniforms.face.value = h[0];
    uniforms.omega.value = 2*Math.PI/period;
    uniforms.k.value = waveNumber(period,h[0]);
    uniforms.wind.value = Math.min(1,h[1]/35);
    uniforms.drift.value = h[4] === 'x' ? -1 : h[4] === 'n' ? 1 : 0;
    uniforms.closing.value = h[9];
    invalidate();
  };
}
