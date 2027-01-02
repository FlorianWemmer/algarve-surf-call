// The swell on the coast map for the chosen hour: crests where the forecast has it at sea (D.cells), on its way in (D.between) and at every beach,
// turned and weighted by distance in between. A drawing between known points, not a wave model, so it fades out before the map comes close.
// Crests stand SPACE km apart for 13 s, about ten times too wide, and one more comes in between two whenever the map is twice as close.
// A canvas of its own over the 3D picture: running crests never redraw the scene, and they rest RUN seconds after the last change.
const swellMap = (() => {
  const KX = 111.32 * Math.cos(37.1 * Math.PI / 180), KY = 110.96, RAD = Math.PI / 180;
  const X0 = -46, Z0 = -40, CELL = .5, NX = 177, NZ = 157, N = NX * NZ, FAR = [4, 15];
  const SPACE = 2.6, WIDE = 44, RUN = 9;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const kilometres = (lat, lon) => [KX * (lon + 8.76), KY * (37.15 - lat)];
  let shore = null, fields = new Map(), field = null, drawn = null, asked = '', told = '', hour = '';
  let view = null, words = null, seen = 0, aim = 0, phase = 0, left = 0, last = 0, frame = 0, boxes = [], running = true;

  // How far every point of the grid is from the coast in km: more than 0 at sea, less on land, not counted beyond 4
  function coast() {
    const d = new Float32Array(N).fill(4), rings = D.base.land.split('M').filter(Boolean).map(r => r.replace('Z', '').split('L').map(p => { const [x, y] = p.split(' ').map(Number); return [x / 14 - .415 * KX, y / 14 - .212 * KY]; }));
    const cross = Array.from({length: NZ}, () => []);
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], ux = bx - ax, uz = bz - az, uu = ux * ux + uz * uz || 1e-9;
      const at = (v, o) => (v - o) / CELL, i0 = Math.max(0, Math.ceil(at(Math.min(ax, bx) - 4, X0))), i1 = Math.min(NX - 1, at(Math.max(ax, bx) + 4, X0)), j0 = Math.max(0, Math.ceil(at(Math.min(az, bz) - 4, Z0))), j1 = Math.min(NZ - 1, at(Math.max(az, bz) + 4, Z0));
      if (i1 - i0 < 60 && j1 - j0 < 60) for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
        const px = X0 + k * CELL - ax, pz = Z0 + j * CELL - az, t = clamp((px * ux + pz * uz) / uu, 0, 1), q = Math.hypot(px - t * ux, pz - t * uz), n = k + NX * j;
        if (q < d[n]) d[n] = q;
      }
      if (az !== bz) for (let j = Math.max(0, Math.ceil(at(Math.min(az, bz), Z0))); j < Math.min(NZ, at(Math.max(az, bz), Z0)); j++) cross[j].push(ax + (Z0 + j * CELL - az) / uz * ux);
    }
    for (let j = 0; j < NZ; j++) {
      const xs = cross[j].sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - X0) / CELL)); i < NX && X0 + i * CELL < xs[k + 1]; i++) d[i + NX * j] *= -1;
    }
    return d;
  }

  // The surface that follows the slopes U and W best (least squares, coarse to fine), over the points that are wet
  function surface(U, W, wet) {
    const F = new Float32Array(N), known = new Uint8Array(N);
    for (const [s, rounds] of [[8, 90], [4, 30], [2, 16], [1, 6]]) {
      if (s < 8) for (let j = 0; j < NZ; j += s) for (let i = 0; i < NX; i += s) {
        const n = i + NX * j; if (!wet[n] || known[n]) continue;
        let sum = 0, c = 0;
        for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const x = i + a * s, z = j + b * s, m = x + NX * z; if (x >= 0 && z >= 0 && x < NX && z < NZ && known[m] === 2) { sum += F[m] + .5 * CELL * s * ((U[m] + U[n]) * -a + (W[m] + W[n]) * -b); c++; } }
        if (c) { F[n] = sum / c; known[n] = 1; }
      }
      const step = CELL * s, on = [];
      for (let j = 0; j < NZ; j += s) for (let i = 0; i < NX; i += s) if (wet[i + NX * j]) on.push(i + NX * j);
      for (let r = 0; r < rounds; r++) for (const n of on) {
        const i = n % NX; let sum = 0, c = 0, m;
        if (i >= s && wet[m = n - s]) { sum += F[m] + .5 * step * (U[m] + U[n]); c++; }
        if (i + s < NX && wet[m = n + s]) { sum += F[m] - .5 * step * (U[m] + U[n]); c++; }
        if (n >= s * NX && wet[m = n - s * NX]) { sum += F[m] + .5 * step * (W[m] + W[n]); c++; }
        if (n + s * NX < N && wet[m = n + s * NX]) { sum += F[m] - .5 * step * (W[m] + W[n]); c++; }
        if (c) F[n] += 1.7 * (sum / c - F[n]);
      }
      for (const n of on) known[n] = 2;
    }
    return F;
  }

  // Direction of travel and height everywhere, then the crests that fit them best
  function build([[, period], at, beach, between], short) {
    shore ??= coast();
    const points = (places, values) => places.map(([lat, lon], i) => { const [x, z] = kilometres(lat, lon), v = values?.[i]; return v && {x, z, h: v[0] / 10, u: -Math.sin(v[1] * RAD), w: Math.cos(v[1] * RAD)}; }).filter(Boolean);
    const sea = points(D.cells.map(c => c.slice(1)), at);
    if (!sea.length) return null;
    const mid = points(D.between || [], between), all = sea.concat(mid);
    const land = D.spots.map((s, i) => {
      const v = beach[i]; if (!v) return null;
      const x = s.x / 14 - .415 * KX, z = s.y / 14 - .212 * KY, u = -Math.sin(v[1] * RAD), w = Math.cos(v[1] * RAD), near = (mid.length ? mid : sea).reduce((a, b) => Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b);
      return {x, z, h: v[0] / 10, u, w, meets: Math.max(.1, u * near.u + w * near.w)};
    }).filter(Boolean);
    // Two beaches side by side can look into different corners of one bay: the one the swell meets more squarely counts more
    for (const b of land) b.say = (b.meets / Math.max(...land.filter(o => Math.hypot(o.x - b.x, o.z - b.z) < 2.5).map(o => o.meets))) ** 2;
    const chain = sea.length > 1 ? sea.slice(1).map((b, i) => [sea[i], b]) : [[sea[0], sea[0]]];
    const U = new Float32Array(N), W = new Float32Array(N), H = new Float32Array(N), wet = new Uint8Array(N), k = 1 / (SPACE * period / 13);
    // Every second point both ways, halfway between them the mean
    for (let j = 0; j < NZ; j += 2) for (let i = 0; i < NX; i += 2) {
      const n = i + NX * j; if (shore[n] < -2) continue;
      const x = X0 + i * CELL, z = Z0 + j * CELL;
      let far = 1e9, su = 0, sw = 0, sh = 0, ss = 0, bu = 0, bw = 0, bh = 0, bs = 0, bt = 0, close = 1e9;
      for (const [a, b] of chain) { const ux = b.x - a.x, uz = b.z - a.z, t = clamp(((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz || 1), 0, 1); far = Math.min(far, (x - a.x - t * ux) ** 2 + (z - a.z - t * uz) ** 2); }
      for (const p of mid) far = Math.min(far, (x - p.x) ** 2 + (z - p.z) ** 2);
      for (const b of land) close = Math.min(close, (x - b.x) ** 2 + (z - b.z) ** 2);
      const there = 1 - smooth(Math.sqrt(Math.min(far, close)), ...FAR);
      if (!there) continue;
      for (const p of all) { const q = 1 / ((x - p.x) ** 2 + (z - p.z) ** 2 + 4) ** 2; su += q * p.u; sw += q * p.w; sh += q * p.h; ss += q; }
      for (const b of land) { const q = 1 / ((x - b.x) ** 2 + (z - b.z) ** 2 + 1); bu += q * b.say * b.u; bw += q * b.say * b.w; bt += q * b.say; bh += q * b.h; bs += q; }
      far = Math.sqrt(far); close = Math.sqrt(close);
      const m = land.length ? far / (far + 2 * close + .01) : 0;
      let u = (1 - m) * su / ss + (bt && m * bu / bt), w = (1 - m) * sw / ss + (bt && m * bw / bt); const l = Math.hypot(u, w) || 1;
      U[n] = u / l; W[n] = w / l;
      // Where the sea and the beaches say opposite things nobody knows how it runs: no line
      H[n] = there * smooth(l, .12, .45) * ((1 - m) * sh / ss + (bs && m * bh / bs));
    }
    for (const [a, i0, di, dj] of [[1, 1, 2, 2], [NX, 0, 1, 2]]) for (let j = a === 1 ? 0 : 1; j < NZ; j += dj) for (let i = i0; i < NX; i += di) { const n = i + NX * j; for (const A of [U, W, H]) A[n] = (A[n - a] + A[n + a]) / 2; }
    for (let n = 0; n < N; n++) { const l = Math.hypot(U[n], W[n]); if (l) { U[n] *= k / l; W[n] *= k / l; wet[n] = +(shore[n] > 0); } }
    // F counts the crests along the way, G along the crests, where a second swell has its gaps
    const F = surface(U, W, wet), G = short ? surface(W, U.map(v => -v), wet) : null, known = Uint8Array.from(wet, v => 2 * v);
    // A little way onto the land, so that a line ends at the shore and not at the edge of a cell
    for (let pass = 2; pass < 4; pass++) for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) {
      const n = i + NX * j; if (known[n] || shore[n] < -1.2) continue;
      let sum = 0, along = 0, c = 0, u = 0, w = 0, h = 0;
      for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const m = n + a + NX * b; if (known[m] && known[m] <= pass) { sum += F[m] - CELL * (U[m] * a + W[m] * b); if (G) along += G[m] - CELL * (W[m] * a - U[m] * b); u += U[m]; w += W[m]; h += H[m]; c++; } }
      if (c) { F[n] = sum / c; if (G) G[n] = along / c; U[n] = u / c; W[n] = w / c; H[n] = h / c; known[n] = pass + 1; }
    }
    // One crest always passes the first point, so the lines turn there from hour to hour and do not jump
    const base = F[Math.round((sea[0].x - X0) / CELL) + NX * Math.round((sea[0].z - Z0) / CELL)] || 0, data = new Float32Array(4 * N);
    for (let n = 0; n < N; n++) { data[4 * n] = F[n] - base; data[4 * n + 1] = G ? G[n] : 0; data[4 * n + 2] = H[n]; data[4 * n + 3] = shore[n]; }
    return {data, short: !!G};
  }

  const VERTEX = `#version 300 es
    in float node; in vec4 data; uniform mat3 plane; uniform vec2 size; out highp vec4 at;
    void main() {
      float row = floor(node / ${NX}.);
      vec3 p = plane * vec3(float(${X0}) + float(${CELL}) * (node - ${NX}. * row), float(${Z0}) + float(${CELL}) * row, 1.);
      at = data; gl_Position = vec4(2. * p.x / size.x - p.z, p.z - 2. * p.y / size.y, 0., p.z);
    }`;
  const LINES = `#version 300 es
    precision highp float; in highp vec4 at; out vec4 colour;
    uniform float zoom, phase, between, seen, scale; uniform vec2 fade; uniform bool brief;
    void main() {
      float f = at.x * zoom - phase, crest = floor(f + .5), slope = max(1e-5, length(vec2(dFdx(at.x), dFdy(at.x))) * zoom);
      float force = pow(clamp(at.z / 4., 0., 1.), .6) * smoothstep(fade.x, fade.y, at.w) * (mod(crest, 2.) < .5 ? 1. : between);
      if (brief) force *= .75 * smoothstep(.14, .3, abs(fract(at.y * zoom / 3. + crest * .382) - .5));
      float wide = (.45 + .85 * force) * scale, line = 1. - smoothstep(wide - .5, wide + .5, abs(f - crest) / slope);
      float a = line * seen * (.05 + .7 * force) * smoothstep(.02, .08, force);
      colour = vec4(vec3(.886, .957, .98) * a, a);
    }`;
  const SPARE = [`#version 300 es
    in vec4 box; in vec2 corner; uniform vec2 size; out vec2 p; flat out vec2 inner;
    void main() { inner = .5 * (box.zw - box.xy); p = corner * (inner + 10.); vec2 q = .5 * (box.xy + box.zw) + p; gl_Position = vec4(2. * q.x / size.x - 1., 1. - 2. * q.y / size.y, 0., 1.); }`, `#version 300 es
    precision highp float; in vec2 p; flat in vec2 inner; out vec4 colour;
    void main() { colour = vec4(0., 0., 0., .88 * (1. - smoothstep(1., 10., length(max(vec2(0.), abs(p) - inner))))); }`];
  let gl = null;
  function card(canvas) {
    const g = canvas.getContext('webgl2', {antialias: false, depth: false, powerPreference: 'low-power'});
    if (!g) return {};
    const program = (v, f) => {
      const p = g.createProgram();
      for (const [type, text] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const x = g.createShader(type); g.shaderSource(x, text); g.compileShader(x); g.attachShader(p, x); }
      g.linkProgram(p);
      return g.getProgramParameter(p, g.LINK_STATUS) ? {p, u: name => g.getUniformLocation(p, name), a: name => g.getAttribLocation(p, name)} : null;
    };
    const lines = program(VERTEX, LINES), spare = program(...SPARE);
    if (!lines || !spare) return {};
    const fill = (values, type = g.ARRAY_BUFFER) => { const b = g.createBuffer(); g.bindBuffer(type, b); g.bufferData(type, values, g.STATIC_DRAW); return b; };
    const mesh = [];
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const n = i + NX * j; if (Math.max(shore[n], shore[n + 1], shore[n + NX], shore[n + NX + 1]) > 0) mesh.push(n, n + 1, n + NX, n + 1, n + NX + 1, n + NX); }
    const nodes = fill(Float32Array.from({length: N}, (_, i) => i)), corners = fill(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), rects = g.createBuffer(), cells = fill(Uint16Array.from(mesh), g.ELEMENT_ARRAY_BUFFER);
    const feed = (b, at, n, each = 0) => { g.bindBuffer(g.ARRAY_BUFFER, b); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, n, g.FLOAT, false, 0, 0); g.vertexAttribDivisor(at, each); };
    const swells = [0, 1].map(() => {
      const vao = g.createVertexArray(), data = g.createBuffer(); g.bindVertexArray(vao); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, cells);
      feed(nodes, lines.a('node'), 1); feed(data, lines.a('data'), 4);
      return {vao, data, of: null};
    });
    const room = g.createVertexArray(); g.bindVertexArray(room); feed(corners, spare.a('corner'), 2); feed(rects, spare.a('box'), 4, 1);
    const u = Object.fromEntries(['plane', 'size', 'zoom', 'phase', 'between', 'seen', 'scale', 'fade', 'brief'].map(n => [n, lines.u(n)]));
    g.enable(g.BLEND); g.clearColor(0, 0, 0, 0);
    return {g, lines, spare, u, area: spare.u('size'), count: mesh.length, swells, room, rects, boxes: null, words: null};
  }

  function draw(now) {
    const canvas = $('swell'), {w, h, m, r, pitch} = view, scale = Math.min(devicePixelRatio, 2), dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    last = now;
    aim = view.shown && field?.length ? smooth(r, 8000, 13000) * smooth(pitch, .3, .65) : 0;
    seen = calm.matches ? aim : seen + clamp(aim - seen, -dt / .25, dt / .4);
    canvas.hidden = !(seen > .004);
    if (canvas.hidden || !field) return;
    if (!gl) { gl = card(canvas); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = {}; }, {once: true}); canvas.addEventListener('webglcontextrestored', () => { gl = null; }, {once: true}); }
    const {g, u, swells} = gl; if (!g) return;
    const W = Math.round(w * scale), T = Math.round(h * scale);
    if (canvas.width !== W || canvas.height !== T) { canvas.width = W; canvas.height = T; g.viewport(0, 0, W, T); }
    const px = (x, z) => { const q = m[6] * x + m[7] * z + m[8]; return [(m[0] * x + m[1] * z + m[2]) / q, (m[3] * x + m[4] * z + m[5]) / q]; };
    const a = px(view.x, view.z), b = px(view.x + 1, view.z), dpk = Math.hypot(b[0] - a[0], b[1] - a[1]), lod = Math.log2(SPACE * dpk / WIDE), fine = Math.ceil(lod), K = 2 ** fine;
    if (running && left > 0) { phase += dt * smooth(left, 0, 2.5) * WIDE * 5 / 13 / (SPACE * dpk); left = Math.max(0, left - dt); }
    g.clear(g.COLOR_BUFFER_BIT); g.useProgram(gl.lines.p); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    g.uniformMatrix3fv(u.plane, true, m); g.uniform2f(u.size, w, h); g.uniform1f(u.zoom, K); g.uniform1f(u.phase, phase * K); g.uniform1f(u.between, smooth(lod - fine + 1, .25, .75)); g.uniform1f(u.seen, seen); g.uniform1f(u.scale, scale);
    g.uniform2f(u.fade, Math.max(.06, 3 / dpk), Math.max(.35, 16 / dpk));
    field.forEach((s, i) => {
      const t = swells[i]; g.bindVertexArray(t.vao);
      if (t.of !== s) { t.of = s; g.bindBuffer(g.ARRAY_BUFFER, t.data); g.bufferData(g.ARRAY_BUFFER, s.data, g.DYNAMIC_DRAW); }
      g.uniform1i(u.brief, s.short); g.drawElements(g.TRIANGLES, gl.count, g.UNSIGNED_SHORT, 0);
    });
    if (gl.boxes !== boxes || gl.words !== words) { gl.boxes = boxes; gl.words = words; gl.many = boxes.length + !!words; g.bindBuffer(g.ARRAY_BUFFER, gl.rects); g.bufferData(g.ARRAY_BUFFER, new Float32Array([...boxes, ...(words ? [words] : [])].flatMap(o => [o.l, o.t, o.r, o.b])), g.DYNAMIC_DRAW); }
    g.useProgram(gl.spare.p); g.uniform2f(gl.area, w, h); g.blendFunc(g.ZERO, g.ONE_MINUS_SRC_ALPHA); g.bindVertexArray(gl.room); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, gl.many);
  }

  function tick(now) {
    frame = 0;
    // A new hour takes some milliseconds for each swell: one a frame, so that the slider never waits for it
    const next = fields.get(hour);
    if (next && next.made.length < next.all.length) next.made.push(build(next.all[next.made.length], next.made.length > 0));
    const ready = next && next.made.length === next.all.length;
    if (ready) field = next.made.filter(Boolean);
    if (now - last > 30 || ready && drawn !== next) { draw(now); if (ready) drawn = next; }
    if (!ready || running && left > 0 && seen > 0 || seen !== aim) frame = requestAnimationFrame(tick);
  }

  function tell() {
    const h = S.hour, all = day().swells?.[h] || [], sum = day().swell[h], el = $('swellNow');
    // One swell alone has the numbers of "Swell at sea" on the pages of the beaches
    const list = all.map(s => s[0]), one = list.length === 1 && sum?.[0] != null && Math.abs(sum[1] / list[0][1] - 1) < .1 && Math.abs((sum[2] - list[0][2] + 540) % 360 - 180) < 25 ? [sum] : list;
    el.hidden = !one.length;
    el.innerHTML = `<span class="sr">Swell at sea</span>${S.mapHour == null ? `<span class="at">${p2(D.hours[h])}:00</span>` : ''}<span class="all">` + one.map(([m, s, from]) => `<span class="one"><i class="way" data-to="${from + 180}">${icon('arrow-up', 18)}</i><b>${units(metres(m))}</b><span>${units(Math.round(s) + ' s')}</span><span class="from">${comp(from)}</span></span>`).join('') + '</span>';
  }

  return {
    // From the 3D view, with every picture of the map it draws: the way from kilometres to pixels, and where the camera is.
    show(next) {
      const key = [D.days[S.day].d, S.hour, S.mapHour == null].join('|');
      if (next.shown && key !== asked) {
        asked = key; hour = S.day + '|' + S.hour; tell();
        if (!fields.has(hour)) { if (fields.size > 11) fields.clear(); fields.set(hour, {all: day().swells?.[S.hour] || [], made: []}); }
      }
      if (next.shown && (key !== told || next.w !== view.w || next.h !== view.h)) { told = key; const f = $('scene').getBoundingClientRect(), b = $('swellNow').getBoundingClientRect(); words = b.width ? {l: b.left - f.left, r: b.right - f.left, t: b.top - f.top, b: b.bottom - f.top} : null; }
      view = next; running = next.moving; left = RUN;
      if (next.shown) for (const el of $('swellNow').querySelectorAll('.way')) el.style.rotate = `${(+el.dataset.to + next.yaw / RAD).toFixed(0)}deg`;
      draw(performance.now());
      if (!frame) frame = requestAnimationFrame(tick);
    },
    clear(list) { boxes = list; if (seen > 0 && !frame) frame = requestAnimationFrame(tick); },
    get on() { return seen > 0; }
  };
})();
