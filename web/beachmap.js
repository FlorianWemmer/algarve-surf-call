/* The map of one beach, as you see it from the sand: sea at the top, sand at the bottom.

   const m = beachMap(host, {D, survey, map: D.maps[id], spot, day, hour, level})
   m.update({hour: 4})      any of the options again; also after survey.beaches has arrived
   m.legend                 [{key, n, kind, title, text, tone, mark, fit, quiet}] for the list beside the map: exactly what is drawn, mark is the same
                            sign as on the map. kind: out, stand (where beginners stay), stop (not for this level now), peak, in, avoid,
                            current, park. fit, only for peaks: in two or three words why not, empty when it is yours; yours come first.
                            named: its name stands on the map.
   m.highlight(key)         brings one item forward; without a key everything is equal again
   m.source                 where it comes from, in one line
   m.note                   what the signs on this map mean, at most 140 characters
   m.destroy()
   host fires "bm-select" with {key} when somebody taps an item, "bm-legend" when the list has changed.

   tall, if given: the least height in px, so that the map can be as tall as the words beside it.
   score, if given: this level's score at the hour; at 0 no peak is yours. good: false when the beach does not suit today: then neither.
   stop: F.at().stop of web/facts.js, who has to stay out. The map uses its words and never has a limit of its own.
   spot: an entry of D.spots or its id. day: an entry of D.days or its number. hour: number in D.hours.
   Land and dry sand are the aerial picture land/<id>.webp, water is drawn from the survey of the sea floor for the tide of the
   hour, with white water where its sets break (in water 1.28 times as deep as their face). Places: data/geo/beachmaps.json. */
function beachMap(host, opts) {
  const KX = 111320 * Math.cos(37.1 * Math.PI / 180), KY = 110960, RAD = Math.PI / 180;
  const RANK = ["beginner", "intermediate", "advanced", "expert"];      // m.max and the lv of a peak follow this order
  const S = {...opts}, doc = host.ownerDocument;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, f) => a + (b - a) * f;
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const root = doc.createElement("div"), canvas = doc.createElement("canvas"), over = doc.createElement("div");
  root.className = "bm bm-new"; canvas.className = "bm-c"; over.className = "bm-o";
  root.append(canvas, over); host.append(root);
  const cx = canvas.getContext("2d");
  const pen = doc.createElement("canvas").getContext("2d");       // measures text
  let W = 0, H = 0, k = 1, cu = 0, cv = 0, dpr = 1, items = [], signs = [], source = "", note = "", lit = null, dead = false;
  let photo = null, photoFor = null, ground = null, shape = null, land = null;

  const id = () => typeof S.spot === "string" ? S.spot : S.spot.id;
  const day = () => typeof S.day === "number" ? S.D.days[S.day] : S.day;
  const M = () => S.map || (S.D.maps || {})[id()];
  const surveyed = () => !!(S.survey && S.survey.beaches && S.survey.beaches[id()]);
  const hourNow = () => S.D.hours[S.hour];
  // Who a peak suits, from the words of data/geo/beachmaps.json: -1 above this level, 0 easier or not worth it, 1 right.
  const reach = q => /bodyboard|rarely/i.test(q.who) && !/better/i.test(q.who) ? -1 : /better|everyone|confident|advanced|expert/i.test(q.who) ? 3 : /intermediate/i.test(q.who) ? 1 : 0;
  // The peak where the way out of this day ends: for every level that may use the way it stands first in the list.
  const lead = rank => {
    const lv = RANK[rank], w = ((day().ways || {})[id()] || []).find(w => w && w[2] && (S.D.phrases[w[0]].levels || []).includes(lv)), end = w && local(w[2][w[2].length - 1]);
    return end ? M().peaks.map((q, i) => [Math.hypot(q.p[0] - end[0], q.p[1] - end[1]), i, q]).filter(x => x[0] < 200 && x[2].lv <= rank && reach(x[2]) >= 0).sort((a, b) => a[0] - b[0]).map(x => x[1])[0] : undefined;
  };
  function suits(rank) {
    const all = M().peaks, open = all.filter(q => q.lv <= rank && reach(q) >= 0), top = Math.max(-1, ...open.map(reach));
    const first = lead(rank);
    return all.map((q, i) => i === first ? 2 : q.lv > rank ? -1 : reach(q) >= 0 && reach(q) >= Math.min(rank, top) ? 1 : 0);
  }
  // What "who" says beyond the level, for the list. Left and right are the arrows on the map.
  const MORE = [[/bodyboard/i, "For bodyboarders."], [/rarely/i, "Rarely worth it."], [/^longboards when/i, "Longboards when small, shortboards with size."], [/longboards$/, "Good on a longboard."], [/better, when small|only when small/, "Only when small."],
    [/big(ger)? days|with size/, "Only on big days."], [/know the rocks/, "Only if you know the rocks."], [/five people/, "Room for five."], [/crowded/, "Most crowded."]];
  const about = q => {
    const more = (MORE.find(([r]) => r.test(q.who)) || [])[1];
    return [more, q.t].filter(Boolean).join(" ");
  };
  // The words of data/geo/channels.json and beachmaps.json as this hour needs them: short, every warning kept, and no "when it is big" while the hour is known.
  // A text, [name, text] or a function of the hour. Only for exactly these sentences: a changed one stands as it is.
  const hourly = () => {
    const c = ((day().current || {})[id()] || [])[S.hour], z = Math.max(tide(), S.hour + 1 < S.D.hours.length ? tide(S.hour + 1) : -9);
    return {face: face(), big: face() >= 1.5, strong: c ? c[2] >= 2 : face() >= 1.7, low: tide() < -.8, high: z > 0, rain: day().rain72 >= 10};
  };
  const all = (...x) => x.filter(Boolean).join(" ");
  const SAY = {
    // ways out
    "Paddle out in the north corner (right), beside the harbour rocks. Fishing boats use the same water: stay clear of the harbour mouth. Rocks on your right: keep 40 m off them.": ["North corner", "Keep 40 m off the harbour rocks, and clear of the boats at the harbour mouth."],
    "Paddle out through the deep water in front of the harbour (right end of the beach). Experts only: take-off in front of a rock, boulders under the wave. Boats use this channel.": ["Harbour channel", "Experts only: rock at the take-off, boulders under the wave. Boats use this channel."],
    "Paddle out at the north end (right), about 120 m left of the rocks. Rocks on your right, some never show: stay on the sandy side. Above head high the outer bank breaks 300 m out: sit wide and watch the sets.": n => ["North end", all("120 m left of the rocks. Some never show: stay over the sand.", n.big && "Sets can break 300 m out: sit wide.")],
    "Paddle out in the middle, where the rip runs out. Strong rip above head high. You still cross about 150 m of white water before the deep part.": n => ["Middle, with the current", all(n.strong && "The current is strong.", "About 150 m of white water before the deep part.")],
    "Paddle out near the left end, just right of the rocky point. Rock shelf on your left: stay on the sandy side. Strong current along the point when it is big, and no phone signal.": n => ["Left end", all("Rock shelf on your left: stay over the sand.", n.strong || n.big ? "Strong current along the point, no phone signal." : "No phone signal.")],
    "Paddle out in the west corner (right), about 60 m off the cliff. When it is big the current here pulls towards the caves in the west cliff: turn left early. At high tide the sand in this corner can disappear: do not wait there.": n => ["West corner", all("Keep 60 m off the cliff.", (n.strong || n.big) && "The current pulls towards the caves: turn left early.", n.high && "High tide takes the sand here: do not wait in the corner.")],
    "Paddle out in the west corner (right), then round the shoulder of the point. Experts only: it breaks towards the rocks, and a tight local crew surfs it. Go round the shoulder, never straight at the peak.": ["West corner", "Experts only: it breaks towards the rocks, with a tight local crew. Go round the shoulder, never straight at the peak."],
    "Paddle out in the west corner (right), under the headland. The point breaks towards this corner: look before each set. Rocks on your right. The locals sit there: paddle left to the beach peaks.": ["West corner", "Rocks on your right, and the point breaks this way: look before each set. Leave it to the locals and paddle left."],
    "Paddle out through the gap left of the big rock. Small rocks around the big one show only at low tide. Closed when it is big: a local guide found no way out on a 3.5 m day in March 2026.": n => ["Gap left of the big rock", all(n.low ? "Small rocks around the big one." : "Small rocks around the big one, under water now.", n.face >= 2.5 && "On days this big there may be no way out.")],
    "Paddle out in the north corner (right). Rocks in the shore break on this side.": ["North corner", "Rocks in the shore break."],
    "Paddle out at the east end (left). Hidden rocks at this end.": ["East end", "Hidden rocks at this end."],
    "Paddle out in front of the beach access. Hidden rocks towards both ends.": ["In front of the access", "Hidden rocks towards both ends."],
    "Paddle out in the north corner (right), about 60 m off the cliff. Rock ledge further right, just under the surface: do not drift that way. Steep path, strong currents: never alone.": ["North corner", "Keep 60 m off the cliff: a rock ledge lies just under the surface. Steep path, strong currents: never alone."],
    "Paddle out in the south corner (left), 60 m off the rocks. Rocks on your left. After rain the river adds current here.": n => ["South corner", all("Keep 60 m off the rocks on your left.", n.rain && "The river adds current after the rain.")],
    "Paddle out in the south corner of Bordeira (left), then round the shoulder. Experts only: rock at the take-off, cliff close by.": ["South corner of Bordeira", "Then round the shoulder. Experts only: rock at the take-off, cliff close by."],
    "Paddle out just left of the big rock at the north end (right). The current pulls along the rock: keep 60 m off it. Advanced surfers only.": ["Left of the big rock", "Advanced surfers only. The current pulls along the rock: keep 60 m off it."],
    "Paddle out through the gap two thirds of the way south. Rock in the middle of the beach, nearly covered at high tide.": n => ["Gap towards the south end", `Rock in the middle of the beach${n.high ? ", nearly covered now" : ""}.`],
    "Paddle out in front of the access road. Strong rips and nobody around: never alone.": ["In front of the access road", "Strong rips and nobody around: never alone."],
    "Paddle out at the stream mouth. Pebbles and rock along this part.": ["Stream mouth", "Pebbles and rock along this part."],
    "Paddle out at the south-west end (right). Rock patches on the bottom.": ["South-west end", "Rock patches on the bottom."],
    "Paddle out on the right side, 40 m off the cliff. Boulders in the shore break: go in slowly. Reef on both sides.": ["Right side", "Keep 40 m off the cliff, reef on both sides. Boulders in the shore break: go in slowly."],
    "Paddle out on the right side of the cove. Experts only: the current pulls towards the rocks on the left. If it takes you there, ride it in and walk back. Rock 140 m out on the right, visible only below mid tide.": ["Right side of the cove", "Experts only: the current pulls to the rocks on the left. If it takes you there, ride it in and walk back. Rock 140 m out on the right."],
    "Paddle out beside the harbour wall (right), on the beach side of it. Boats on the other side of the wall: never paddle round its end. Above about 1.8 m it gets too rippy to get out, says the local guide.": n => ["Beside the harbour wall", all("Stay on the beach side: boats behind the wall, never paddle round its end.", n.face >= 1.6 && "The current may be too strong to get out.")],
    "Paddle out where the rock shelf ends. Rock shelf and urchins on your right.": ["Where the rock shelf ends", "Rock shelf and urchins on your right."],
    "The waves come in rare sets with long lulls: wait on the sand for the lull and go in the middle.": "Rare sets, long lulls: wait on the sand for a lull, then go in the middle.",
    "The gaps here move every few days. Look from the Miradouro de Cordoama.": "The gaps move every few days: look from the Miradouro de Cordoama.",
    // places to keep away from, and the way back
    "After storms a strong current runs out here, beside rocks under the water.": n => ["Hidden rocks", n.strong ? "After storms a strong current runs out here." : ""],
    "Runs out through a gap between the banks, seen on 26 Dec. It moves.": "Seen here on 26 Dec. It moves.",
    "Runs out 100 to 200 m south of the access, seen on 24 Dec.": "Seen here on 24 Dec.",
    "Rocks along the headland. After rain the river adds current here.": n => n.rain ? "The river adds current here after the rain." : "",
    "Scattered rocks under the cliff, all along the inside.": "All along the inside.",
    "The main current of the beach, out to sea. Strong from head high up.": "",
    "Hidden rocks, some never show.": "Some never show.",
    "Nearly covered at high tide.": n => n.high ? "Nearly covered now." : "",
    "On big days the current pulls towards the caves in this cliff.": n => n.strong || n.big ? "The current pulls towards them." : "",
    "Small rocks around it show only at low tide.": n => n.low ? "Small rocks around it." : "Small rocks around it, under water now.",
    "Shows at low tide.": n => n.low ? "" : "Under water now.",
    "Rock that shows only below mid tide. The local guide says never go right here.": "Rock on that side, says the local guide.",
    "Rocks and urchins at the west end. The same at the far east end.": "Rocks and urchins. The same at the far east end.",
    "Loose boulders at the left end. The current runs out here.": "Loose boulders, and the current runs out here.",
    "Rock and urchins, bare at low tide.": n => n.low ? "Rock and urchins, bare now." : "Rock and urchins.",
    "Ride the white water in to the sand in the middle, not into the corner.": "Ride the white water to the middle, not into the corner.",
    "Come in over the sand in the north third, not over the rocks.": "In the north third, not over the rocks.",
    "Come in over the sand below the car park, north of the middle.": "Below the car park, north of the middle.",
    "Come in over the middle of the sand; it dumps on the shore at high tide.": n => n.high ? "It dumps on the shore at this tide." : ""};
  // Where something lies shows the map: of a place to avoid or to come in only the rest is said.
  const news = t => t.split(/(?<=\.) /).filter(x => !/^((Scattered )?(Rocks?|Reef|Rocks under the water) (instead|along|at|under|slabs)\b[^,]*|(Water r|R)uns out .*|The main current of the beach.*|It moves|Harbour mouth|Come in over (the )?(middle of the )?sand( (in|on|below|south|in front) [^,:]*)?)\.$/.test(x)).join(" ");
  const tell = (t, title) => { let x = SAY[t]; if (typeof x === "function") x = x(hourly()); return x == null ? [title, news(t)] : Array.isArray(x) ? x : [title, x]; };
  const tide = i => { const z = day().sea; return z ? z[i == null ? S.hour : i] : -.4; };
  const fits = lv => { const s = (S.D.spots || []).find(x => x.id === id()); return !s || !s.levels || s.levels.includes(lv); };
  const halt = () => S.stop && S.stop.tone && S.stop;
  const face = i => { const r = (day().h || {})[id()], c = r && r[i == null ? S.hour : i]; return c && c[0] || 0; };
  const local = p => {                                            // latitude, longitude -> metres right and out
    const m = M(), e = (p[1] - m.at[1]) * KX, n = (p[0] - m.at[0]) * KY, c = Math.cos(m.view * RAD), s = Math.sin(m.view * RAD);
    return [e * c - n * s, e * s + n * c];
  };
  const X = p => (p[0] - cu) * k + W / 2, Y = p => H / 2 - (p[1] - cv) * k;
  const step = (p, a, m) => [p[0] + Math.sin(a * RAD) * m, p[1] + Math.cos(a * RAD) * m];      // a: degrees clockwise from straight out

  // ---- the sea floor -----------------------------------------------------------------------------------------------
  const FINE = 4;                                                 // survey cells of 20 m, drawn from points 5 m apart
  function readGround() {
    if (ground && ground.id === id()) return ground;
    if (!surveyed()) return null;
    const {n, cell_m: cell} = S.survey, m = M(), raw = Float32Array.from(S.survey.beaches[id()], x => x / 10);
    for (let i = 0; m.raise && i < m.raise.length; i += 2) raw[m.raise[i]] = m.raise[i + 1] / 10;
    const N = (n - 1) * FINE + 1, wide = new Float32Array(N * n), h = new Float32Array(N * N);
    const w = [...Array(FINE)].map((_, i) => { const t = i / FINE; return [(1 - t) ** 3 / 6 * .5 + .5 * (-t * (1 - t) ** 2 / 2), (3 * t ** 3 - 6 * t * t + 4) / 6 * .5 + .5 * (1 - 2.5 * t * t + 1.5 * t ** 3), (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6 * .5 + .5 * (.5 * t + 2 * t * t - 1.5 * t ** 3), t ** 3 / 6 * .5 + .5 * (.5 * t * t * (t - 1))]; });
    const at = (i, lim) => i < 0 ? 0 : i > lim ? lim : i;
    for (let y = 0; y < n; y++) for (let x = 0; x < N; x++) {
      const i = Math.min(n - 2, x / FINE | 0), q = w[x - i * FINE] || [0, 0, 1, 0];
      wide[y * N + x] = q[0] * raw[y * n + at(i - 1, n - 1)] + q[1] * raw[y * n + i] + q[2] * raw[y * n + i + 1] + q[3] * raw[y * n + at(i + 2, n - 1)];
    }
    for (let y = 0; y < N; y++) {
      const i = Math.min(n - 2, y / FINE | 0), q = w[y - i * FINE] || [0, 0, 1, 0];
      const a = at(i - 1, n - 1) * N, b = i * N, c = (i + 1) * N, d = at(i + 2, n - 1) * N;
      for (let x = 0; x < N; x++) h[y * N + x] = q[0] * wide[a + x] + q[1] * wide[b + x] + q[2] * wide[c + x] + q[3] * wide[d + x];
    }
    const cover = new Float32Array(n * n);                       // where the picture holds plain filling colour instead of water
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
      let top = -99;
      for (let j = Math.max(0, y - 1); j <= Math.min(n - 1, y + 2); j++) for (let i = Math.max(0, x - 1); i <= Math.min(n - 1, x + 2); i++) top = Math.max(top, S.survey.beaches[id()][(n - 1 - j) * n + i]);
      cover[y * n + x] = top < 0 ? 1 : 0;
    }
    ground = {id: id(), n, cell, N, h, raw, cover, half: (n - 1) * cell / 2, open: {}};
    return ground;
  }
  const height = (g, e, n) => {
    const s = g.cell / FINE, x = clamp((e + g.half) / s, 0, g.N - 1.001), y = clamp((n + g.half) / s, 0, g.N - 1.001), a = x | 0, b = y | 0, i = b * g.N + a, f = x - a, t = y - b;
    return (g.h[i] * (1 - f) + g.h[i + 1] * f) * (1 - t) + (g.h[i + g.N] * (1 - f) + g.h[i + g.N + 1] * f) * t;
  };
  const depth = p => {                                            // water over the ground at a place on the map, at this hour
    const g = readGround();
    if (!g) return 1;
    const c = Math.cos(M().view * RAD), s = Math.sin(M().view * RAD);
    return tide() - height(g, p[0] * c + p[1] * s, -p[0] * s + p[1] * c);
  };
  // How open each cell is to the swell, 0 to 1: rays towards where the waves come from, stopped by land.
  function openTo(g, from) {
    const key = Math.round(from / 8) * 8;
    if (g.open[key]) return g.open[key];
    const {n} = g, out = new Float32Array(n * n), rays = [-40, -26, -13, 0, 13, 26, 40].map(d => [Math.sin((key + d) * RAD), Math.cos((key + d) * RAD)]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (g.raw[i] > 1) continue;
      let free = 0;
      for (const [dx, dy] of rays) {
        let r = 1;
        for (; r < 34; r++) { const a = Math.round(x + dx * r), b = Math.round(y + dy * r); if (a < 0 || b < 0 || a >= n || b >= n) { r = 34; break; } if (g.raw[b * n + a] > 1) break; }
        free += Math.min(1, r / 34);
      }
      out[i] = free / rays.length;
    }
    const soft = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let t = 0, c = 0;
      for (let b = Math.max(0, y - 2); b <= Math.min(n - 1, y + 2); b++) for (let a = Math.max(0, x - 2); a <= Math.min(n - 1, x + 2); a++) if (g.raw[b * n + a] <= 1) { t += out[b * n + a]; c++; }
      soft[y * n + x] = c ? t / c : 0;
    }
    return g.open[key] = soft;
  }

  // ---- the picture -------------------------------------------------------------------------------------------------
  const hex = c => [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16));
  const DEEP = [[0, 214, 236, 229, 120], [.35, 192, 228, 222, 200], [1, 163, 216, 214, 238], [2, 133, 201, 206, 255], [3.5, 103, 183, 196, 255], [6, 72, 158, 180, 255], [10, 47, 131, 162, 255], [16, 32, 107, 142, 255], [30, 24, 88, 124, 255]];
  const SEA = beachMap.sea || (beachMap.sea = (() => {            // colour of the water by depth, in steps of 5 cm
    const t = new Uint8Array(600 * 4);
    for (let i = 0; i < 600; i++) {
      const d = i / 20, j = Math.max(1, DEEP.findIndex(r => r[0] >= d)), a = DEEP[j - 1], b = DEEP[j], f = clamp((d - a[0]) / (b[0] - a[0]), 0, 1);
      for (let c = 0; c < 4; c++) t[i * 4 + c] = mix(a[c + 1], b[c + 1], f);
    }
    return t;
  })());
  const STEPS = [2, 5, 10], FLAT = [1.5, 3.2, 7, 13].map(d => SEA.slice(d * 20 << 2, (d * 20 << 2) + 3));
  const GRAIN = beachMap.grain || (beachMap.grain = (() => {      // soft noise, 256 x 256, repeats
    let seed = 7;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, t = new Float32Array(65536);
    for (const [size, part] of [[8, .3], [16, .3], [32, .25], [64, .15]]) {
      const g = Float32Array.from({length: size * size}, rnd), s = 256 / size;
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const a = x / s | 0, b = y / s | 0, f = smooth(0, 1, x / s - a), u = smooth(0, 1, y / s - b), c = (a + 1) % size, d = (b + 1) % size;
        t[y * 256 + x] += part * mix(mix(g[b * size + a], g[b * size + c], f), mix(g[d * size + a], g[d * size + c], f), u);
      }
    }
    return t;
  })());

  // The points that are drawn, a little coarser than the screen because water is soft anyway: height of the ground, slope, texture.
  function readFrame(g) {
    const key = [id(), W, H, k, cu, cv].join();
    if (shape && shape.key === key) return shape;
    const q = Math.min(1.15, Math.sqrt(2.3e5 / (W * H))), w = Math.round(W * q), h = Math.round(H * q), N = w * h, m1 = 1 / (k * q), F = M().view * RAD, e = Math.cos(F), n = Math.sin(F);
    const z = new Float32Array(N), slope = new Float32Array(N), grain = new Float32Array(N), gx = new Float32Array(N), gy = new Float32Array(N), size = g.cell / FINE, {h: H4, N: G} = g, top = G - 1.001;
    for (let j = 0, i = 0; j < h; j++) for (let l = 0; l < w; l++, i++) {
      const u = (l + .5 - w / 2) * m1 + cu, v = (h / 2 - j - .5) * m1 + cv;
      let x = (u * e + v * n + g.half) / size, y = (-u * n + v * e + g.half) / size;
      x = x < 0 ? 0 : x > top ? top : x; y = y < 0 ? 0 : y > top ? top : y;
      const a = x | 0, b = y | 0, c = b * G + a, f = x - a, t = y - b;
      z[i] = (H4[c] * (1 - f) + H4[c + 1] * f) * (1 - t) + (H4[c + G] * (1 - f) + H4[c + G + 1] * f) * t;
      gx[i] = x; gy[i] = y;
      grain[i] = GRAIN[((v / 34 * 32 & 255) << 8) + (u / 110 * 32 & 255)] * .55 + GRAIN[((v / 9 * 32 + 90 & 255) << 8) + (u / 22 * 32 + 40 & 255)] * .45;
    }
    for (let j = 0, i = 0; j < h; j++) for (let l = 0; l < w; l++, i++) {
      const dx = z[l < w - 1 ? i + 1 : i] - z[l ? i - 1 : i], dy = z[j < h - 1 ? i + w : i] - z[j ? i - w : i];
      slope[i] = Math.sqrt(dx * dx + dy * dy) / (2 * m1);
    }
    const small = doc.createElement("canvas"); small.width = w; small.height = h;
    return shape = {key, w, h, z, slope, grain, gx, gy, away: new Float32Array(N), run: new Float32Array(w), before: new Float32Array(w), small, img: new ImageData(w, h), edge: k * q};
  }
  function drawLand() {                                           // everything that does not move with the tide; once per size
    const m = M(), g = readGround(), key = [id(), W, H, dpr, k, cu, cv, !!photo, !!g].join();
    if (land && land.key === key) return land;
    const c = doc.createElement("canvas"), x = c.getContext("2d"), K = k * dpr, F = m.view * RAD, s = .64;
    c.width = canvas.width; c.height = canvas.height;
    x.fillStyle = "#c9bda9"; x.fillRect(0, 0, c.width, c.height);
    if (photo) {
      x.imageSmoothingQuality = "high";
      const e = Math.cos(F), n = Math.sin(F), left = -800 * e - 800 * n - cu, up = -800 * n + 800 * e - cv;
      x.setTransform(K * e / s, -K * n / s, K * n / s, K * e / s, K * left + c.width / 2, c.height / 2 - K * up);
      x.drawImage(photo, 0, 0);
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.globalCompositeOperation = "saturation"; x.globalAlpha = .34; x.fillStyle = "#808080"; x.fillRect(0, 0, c.width, c.height);
            x.globalCompositeOperation = "source-over"; x.globalAlpha = .1; x.fillStyle = "#f6efe3"; x.fillRect(0, 0, c.width, c.height);
      x.globalAlpha = 1;
    }
    if (g) {
      const {w, h, z, slope, grain, gx, gy, small, img} = readFrame(g), px = img.data, sand = hex(m.sand), {n, cover} = g;
      for (let i = 0, o = 0, N = w * h; i < N; i++, o += 4) {
        px[o + 3] = 0;
        if (z[i] < 3) {                                           // bare ground where the picture has none: sand, or dark rock where it is steep
          let no = photo ? smooth(m.photo + .45, m.photo - .15, z[i]) : 1;
          if (no < 1 && z[i] < 1) {
            const x = clamp(gx[i] / FINE - .5, 0, n - 2.01), y = clamp((n - 1) - gy[i] / FINE - .5, 0, n - 2.01), a = x | 0, b = y | 0, f = x - a, t = y - b, r = b * n + a;
            no = Math.max(no, smooth(.02, .5, (cover[r] * (1 - f) + cover[r + 1] * f) * (1 - t) + (cover[r + n] * (1 - f) + cover[r + n + 1] * f) * t));
          }
          if (no > 0) {
            const rock = smooth(.1, .2, slope[i]), t = (grain[i] - .5) * 26;
            px[o] = mix(sand[0] + 14, 118, rock) + t; px[o + 1] = mix(sand[1] + 13, 110, rock) + t; px[o + 2] = mix(sand[2] + 12, 102, rock) + t; px[o + 3] = 255 * no;
          }
        } else if (photo) {
          px[o] = 226; px[o + 1] = 219; px[o + 2] = 203; px[o + 3] = 0;
        } else {                                      // no picture: plain land with a little relief
          const l = i % w && i >= w ? clamp((z[i] - z[i - 1] + z[i] - z[i - w]) * 9, -34, 34) : 0;
          px[o] = 190 + l; px[o + 1] = 188 + l; px[o + 2] = 160 + l; px[o + 3] = 255;
        }
      }
      small.getContext("2d").putImageData(img, 0, 0);
      x.imageSmoothingQuality = "high"; x.drawImage(small, 0, 0, c.width, c.height);
    }
    return land = {key, c};
  }

  function paint() {
    const base = drawLand(), g = readGround();
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.drawImage(base.c, 0, 0);
    if (!g) return plainWater();
    const {w, h, z, slope, grain, gx, gy, img, small, edge: scale} = readFrame(g), px = img.data, sea = tide(), high = face(), breaks = Math.max(.45, high / .78), calm = high < .15;
    const turn = ((day().incidence || {})[id()] || [])[S.hour], open = openTo(g, M().view + (turn ? turn[0] : 0)), {away} = shape;
    // The outer edge of the white water, as engine/paddle.py has it: satellite pictures (metres per metre of face) or the depth
    // of the survey, whichever is further, at most 80 m apart. Where people were seen waiting, the survey is not needed.
    const [far, sits] = M().brk, seen = Math.max(35, far * high), trust = sits ? smooth(sits + .6, sits, high) : 0;
    // Metres back to the sand, looking towards it: one sweep from the bottom of the picture up. Cliffs at the side count less,
    // and a rock standing in the water does not count as a beach.
    const one = 1 / scale, aslant = one * 1.7, run = shape.run.fill(0), before = shape.before.fill(0);
    for (let y = h - 1; y >= 0; y--) {
      const row = y * w;
      for (let x = 0, i = row; x < w; x++, i++) {
        if (z[i] >= sea) { if (!run[x]) before[x] = y === h - 1 ? 0 : away[i + w]; run[x] += one; away[i] = run[x] < 75 && before[x] > 12 ? before[x] + run[x] : 0; continue; }
        run[x] = 0;
        away[i] = y === h - 1 ? 500 : Math.min(away[i + w] + one, x ? away[i + w - 1] + aslant : 9e3, x < w - 1 ? away[i + w + 1] + aslant : 9e3);
      }
      for (let x = 1, i = row + 1; x < w; x++, i++) if (away[i]) away[i] += (away[i - 1] - away[i]) * .66;      // softened along the shore
      for (let x = w - 2, i = row + x; x >= 0; x--, i--) if (away[i]) away[i] += (away[i + 1] - away[i]) * .66;
    }
    for (let i = 0, o = 0, N = w * h; i < N; i++, o += 4) {
      const d = sea - z[i], on = d / (slope[i] + .006) * scale;           // on: distance from the waterline in points
      if (on <= -.6) {                                            // sand the last waves have just left is darker
        const wet = d > -.6 && slope[i] < .16 ? 1 + d / .6 : 0;
        px[o] = 112; px[o + 1] = 90; px[o + 2] = 70; px[o + 3] = 70 * wet;
        continue;
      }
      const j = clamp(d * 20 | 0, 0, 599) << 2;
      let r = SEA[j], b1 = SEA[j + 1], b2 = SEA[j + 2], a = SEA[j + 3], f = 0;
      if (!calm && d < breaks * 3) {
        const m = away[i];
        const X4 = gx[i] / FINE, Y4 = gy[i] / FINE, xa = X4 | 0, ya = Y4 | 0, fx = X4 - xa, fy = Y4 - ya, q = ya * g.n + xa;
        const lee = .22 + .78 * smooth(.1, .55, (open[q] * (1 - fx) + open[q + 1] * fx) * (1 - fy) + (open[q + g.n] * (1 - fx) + open[q + g.n + 1] * fx) * fy), deep = d / (breaks * lee), near = m / (seen * lee);
        let t = Math.max(near, deep * .52);
        if (trust < 1) t = mix(Math.min(t, Math.max(deep, m / ((seen + 80) * lee))), t, trust);
        t += (grain[i] - .5) * .1;
        if (t < 1.12) {
          const crest = Math.max(0, 1 - Math.abs(t - .92) / .16), body = .5 - .2 * (1 - t);
          f = clamp((body + crest * .7 + .5 - grain[i] * 1.12) * smooth(1.1, 1, t) * 1.12, 0, .95);
        }
      }
      if (on < 3.2) f = Math.max(f, .85 * (1 - on / 3.2));         // the last bit of foam running up the sand
      const wide = (slope[i] + .012) / scale * 1.4, step = d < 3.5 ? 0 : d < 7.5 ? 1 : 2, lim = STEPS[step], over = clamp((d - lim) / wide + .5, 0, 1);      // steps of colour at 2, 5 and 10 m, as on a sea chart
      const s0 = FLAT[step], s1 = FLAT[step + 1], part = .6 * smooth(1.2, 2, d);
      r += (mix(s0[0], s1[0], over) - r) * part; b1 += (mix(s0[1], s1[1], over) - b1) * part; b2 += (mix(s0[2], s1[2], over) - b2) * part;
      px[o] = r + (252 - r) * f; px[o + 1] = b1 + (254 - b1) * f; px[o + 2] = b2 + (253 - b2) * f; px[o + 3] = Math.max(a, f * 255) * clamp(on + .6, 0, 1);
    }
    small.getContext("2d").putImageData(img, 0, 0);
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = "high";
    cx.drawImage(small, 0, 0, canvas.width, canvas.height);
  }
  function plainWater() {                                         // before the survey is there: one colour beyond the usual waterline
    const m = M(), s = m.shore.map(p => [X(p) * dpr, Y(p) * dpr]);
    cx.beginPath(); cx.moveTo(-9, s[0][1]); for (const p of s) cx.lineTo(...p); cx.lineTo(canvas.width + 9, s[s.length - 1][1]); cx.lineTo(canvas.width + 9, -9); cx.lineTo(-9, -9);
    cx.fillStyle = "#8ccbd2"; cx.fill();
  }

  // ---- what is where at this hour ----------------------------------------------------------------------------------
  const between = (w, i) => { const t = tide(i); return t < -.4 ? w[0] * clamp((-.4 - t), 0, 1.2) : w[1] * clamp(t + .4, 0, 1.4); };
  const edge = (p, a, from = 90, to = -140) => {                  // the waterline on a line through p, coming from the sea
    if (!readGround()) return p;
    for (let m = from; m > to; m -= 3) if (depth(step(p, a, m)) < .06) return step(p, a, m);
    return p;
  };
  const outer = (q, i) => step(q.p, q.a, clamp(q.k * ((face(i) || 1) - 1.5), -1.1 * q.k, 130) + between(q.w, i));      // bigger waves and lower water break further out
  const peakAt = q => { let p = outer(q); for (let i = 0; i < 40 && readGround() && depth(p) < .7; i++) p = step(p, q.a, 5); return p; };
  function stand() {                                              // water between .5 and 1.2 m deep, along 90 m of beach: [near edge, far edge]
    const [u, v, a] = M().stand, near = [], far = [];
    for (let s = -45; s <= 45; s += 5) {
      const c = step([u, v], a + 90, s);
      if (!readGround()) { near.push(step(c, a, 14)); far.push(step(c, a, 30)); continue; }
      let i = -80;
      while (i < 130 && depth(step(c, a, i)) < .5) i++;
      let j = i;
      while (j < i + 40) { const d = depth(step(c, a, j + 1)); if (d > 1.2 || d < .5) break; j++; }
      if (i < 130) { near.push([s, i]); far.push([s, Math.max(j, i + 2)]); }
    }
    if (!readGround()) return [near, far];
    const mid = near.map(p => p[1]).sort((x, y) => x - y)[near.length >> 1], keep = near.map((p, i) => Math.abs(p[1] - mid) < 22 && i);
    return [near, far].map(l => l.filter((_, i) => keep[i] !== false)).map(l => l.map(([s, i], n) => step(step([u, v], a + 90, s), a, ((l[n - 1] || l[n])[1] + 2 * i + (l[n + 1] || l[n])[1]) / 4)));
  }
  function way() {                                                // what we know about the way out: a line, or the reason for none
    const m = M(), lv = S.level, all = day().paddle, w = all && all[lv] && all[lv][id()], rank = RANK.indexOf(lv);
    const c = (day().current || {})[id()], now = c && c[S.hour], plain = t => t.replace(/Watch for ten minutes[^.]*\. ?|No marked channel\. ?/g, "").replace(rank === 1 ? / ?Often easier: [^.]*\./ : /$^/, "").trim().replace(/^.*$/, x => SAY[x] || x);
    const stop = (title, none) => ({stop: 1, title, none}), open = (none, hint) => ({title: hint ? "Often easier here" : "No fixed way out", none: hint ? hint[3][0].toUpperCase() + hint[3].slice(1) + "." : none, hint});
    const past = day().d < (S.D.built || "").slice(0, 10);
    if (lv === "beginner") {
      const no = t => stop("Not for beginners", t);
      if (!all && past) return {later: 1, title: "This day is over", none: ""};
      if (now && now[2] >= 2) return no("Dangerous current at this hour. Stay on the sand.");      // from .9 m/s, one word louder for learners (facts.js felt)
      if (halt() && (!all || /^Wind/.test(halt().title))) return stop(halt().title, halt().text);
      if (!all) return {later: 1, title: "Too far ahead to say where to stand", none: ""};
      if (!w || !w.stay || !m.stand) return no(w && w.beginner && w.beginner.split(/(?<=\.) /).filter(t => !t.startsWith("Use ")).join(" ") || "Not at this hour. Stay on the sand.");
      return face() > m.max[0] ? no("Too big for beginners at this hour. Stay on the sand.") : {stand: 1, title: "Waist deep at most", none: m.stand[3]};
    }
    if (now && now[2] === 3 && !past) return stop("Dangerous current", "Faster than anybody can paddle. No way out shown.");      // danger speaks first, also on the days that are too far off for a way out
    if (halt() && !past) return {...stop(halt().title, halt().text), calm: !/^Stay out/.test(halt().title)};
    if (!all) return {later: 1, ...open(past ? "This day is over." : "Too far ahead to say. The way out shows from three days before.")};
    if (!w) return {...stop("No surf at this hour", "No light, a storm or no forecast."), calm: 1};
    if (/^Too big/.test(w.text)) return open("We know no way out at this size.");
    if (!w.ok) return open(plain(w.text) || (/Watch for ten minutes[^.]*\./.exec(w.text) || ["No marked channel here."])[0], m.hint.find(h => rank > 1 && w.text.includes("easier: " + h[3]) && (rank === 3 || !h[4])));      // the place the text names, never as a line
    if (!w.levels.includes(lv)) return open("We know no way out for your level at this size.");
    if (!m.low && tide() < -.8) return open("At low tide the usual way out rarely helps.");
    const line = w.line.map(local), at = S.D.hours.indexOf(w.h), g = readGround();
    if (m.way && at >= 0) {                                       // drawn for one hour of the day: move the outer end to this hour's break
      const [far, low, high, a] = m.way, sea = t => t < -.4 ? low * clamp(-.4 - t, 0, 1.2) : high * clamp(t + .4, 0, 1.4);
      const by = clamp(far * (face() - face(at)) + sea(tide()) - sea(tide(at)), -90, 90);
      for (let i = line.length - 2; i < line.length; i++) line[i] = step(line[i], a, by);
    }
    if (g) {                                                      // start where the water starts at this tide
      const [p, q] = line, l = Math.hypot(p[0] - q[0], p[1] - q[1]), dir = [(p[0] - q[0]) / l, (p[1] - q[1]) / l];
      for (let s = -l * .8; s < 140; s += 3) { const c = [p[0] + dir[0] * s, p[1] + dir[1] * s]; if (depth(c) < .06 || s > 136) { line[0] = [c[0] + dir[0] * 8, c[1] + dir[1] * 8]; break; } }
    }
    return {line, w, other: at >= 0 && (Math.abs(tide(at) - tide()) > .8 || Math.abs(face(at) - face()) > .5)};
  }

  // ---- drawing -----------------------------------------------------------------------------------------------------
  const esc = t => String(t).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const f1 = x => Math.round(x * 10) / 10;
  const path = pts => pts.map((p, i) => (i ? "L" : "M") + f1(p[0]) + " " + f1(p[1])).join("");
  const rounded = (p, r) => {                                     // a line with soft corners, as points
    const out = [p[0]], go = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let i = 1; i <= n; i++) out.push([mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)]); };
    for (let i = 1; i < p.length - 1; i++) {
      const [a, b, c] = [p[i - 1], p[i], p[i + 1]], la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, lc = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, t = Math.min(r, la * .48) / la, s = Math.min(r, lc * .48) / lc;
      const from = [mix(b[0], a[0], t), mix(b[1], a[1], t)], to = [mix(b[0], c[0], s), mix(b[1], c[1], s)];
      go(out[out.length - 1], from);
      for (let j = 1; j <= 9; j++) { const f = j / 9; out.push([0, 1].map(k => (1 - f) ** 2 * from[k] + 2 * f * (1 - f) * b[k] + f * f * to[k])); }
    }
    go(out[out.length - 1], p[p.length - 1]);
    return out;
  };
  const head = (x, y, a, s, cls) => `<path class="${cls}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})" d="M${f1(-s * .72)} ${f1(s * .72)}L0 0L${f1(s * .72)} ${f1(s * .72)}"/>`;
  // The signs. The list beside the map shows the very same ones.
  const SIGN = {out: "M0 5.5V-5.5M-4.7-.9L0-5.6 4.7-.9", in: "M0-5.5V5.5M-4.7 .9L0 5.6 4.7 .9", stand: "M-5 .5L-1.6 3.9 5.2-3.6", avoid: "M-4.4 .2L0-4.2 4.4 .2M-4.4 5L0 .6 4.4 5", strong: "M-4.4 .2L0-4.2 4.4 .2M-4.4 5L0 .6 4.4 5", water: "M-4.4 .2L0-4.2 4.4 .2M-4.4 5L0 .6 4.4 5", stop: "M0-5.4V.8M0 4.9V5", rock: "M-6 4.4L-2.2-4.2 .8 .4 2.4-1.8 6 4.4Z", mind: "M0-5.4V.8M0 4.9V5", current: "M-4.6 5L0 .8 4.6 5M-4.6-.6L0-4.8 4.6-.6",
    later: "M0-5V.4L3.6 2.6", hint: "M0 5.5V-5.5M-4.7-.9L0-5.6 4.7-.9", look: "M-7 0C-3.6-5.6 3.6-5.6 7 0 3.6 5.6-3.6 5.6-7 0ZM0-.1V.1"};
  const SHAPE = {out: "bm-start", in: "bm-end", stand: "bm-ok", avoid: "bm-bang", strong: "bm-amber", water: "bm-rock", stop: "bm-bang", rock: "bm-rock", mind: "bm-rock", current: "bm-calm",      // red only where the sea can carry you away or nobody of this level should go in
    hint: "bm-maybe", peak: "bm-dot", later: "bm-calm", look: "bm-calm", park: "bm-calm"};
  const sign = (kind, x, y, r, n = "") => `<circle class="${SHAPE[kind]}" cx="${f1(x)}" cy="${f1(y)}" r="${r}"/>` + (SIGN[kind] ? `<path class="bm-s bm-s-${SHAPE[kind].slice(3)}" transform="translate(${f1(x)} ${f1(y)}) scale(${f1(r / 1.3) / 10})" d="${SIGN[kind]}"/>` : `<text class="bm-n bm-n-${SHAPE[kind].slice(3)}" x="${f1(x)}" y="${f1(y)}" dy=".355em" font-size="${r > 14 ? 15 : r > 11 ? 13 : 11}">${n}</text>`);
  const badge = (kind, n, quiet, turn) => `<svg class="bm-mark${quiet ? " bm-quiet" : ""}" width="32" height="32" viewBox="-16 -16 32 32" aria-hidden="true"><g${turn ? ` transform="rotate(${turn})"` : ""}>${sign(kind, 0, 0, quiet ? 12 : kind === "in" || kind === "hint" ? 13 : 14, n)}</g></svg>`;
  const group = (key, inner, more = "", also = "") => `<g class="bm-i${lit && (lit === key || lit === also) ? " on" : ""}${more}" data-k="${key}"${also ? ` data-also="${also}"` : ""}>${inner}</g>`;

  function overlay() {
    const m = M(), small = W < 520, R = small ? 13 : 15, boxes = [], soft = [], names = [], list = [];
    const back = [], mid = [], pills = [], top = [];
    let last = "", flow = () => "", band = 0;      // band: a rip is drawn, with its own sign
    signs = [];
    const shown = new Set();                                       // what is really drawn inside the frame: the list beside the map names just that
    const box = (x, y, w, h, key) => ({x: x - w / 2, y: y - h / 2, w, h, key});
    const thing = (x, y, w, h, key) => soft.push(box(x, y, w, h, key));      // a line or a zone: labels stay off it, unless it is their own
    const hit = (a, b, g = 0) => a.x < b.x + b.w + g && b.x < a.x + a.w + g && a.y < b.y + b.h + g && b.y < a.y + a.h + g;
    const inFrame = (x, y, g = 0) => x > g && y > g && x < W - g && y < H - g;
    const beginner = S.level === "beginner", rank = RANK.indexOf(S.level);
    const c = ((day().current || {})[id()] || [])[S.hour], route = way();

    // corners: scale and north
    const bar = 100 * k, inset = parseFloat(getComputedStyle(host).getPropertyValue("--in")) || 16;      // on the inside edge of the card, like its words
    const at = [m.park, ...m.steps].map(q => [X(q), Y(q)]), low = x => at.some(q => Math.abs(q[0] - x) < bar / 2 + 24 && q[1] > H - 60);
    const busy = ([x, y]) => m.no.reduce((t, q) => { const a = X(q.p), b = Y(q.p) - (q.len || 0) * k / 2, r = q.r ? Math.max(...q.r) * k : q.len * k / 2; return t + (Math.abs(a - x) < r + 24 && Math.abs(b - y) < r + 24); }, 0)
      + 3 * m.peaks.filter(q => !beginner).filter(q => { const p = peakAt(q); return Math.hypot(X(p) - x, Y(p) - y) < 62; }).length + 3 * at.filter(q => Math.hypot(q[0] - x, q[1] - y) < 44).length;
    const [nx, ny] = (small ? [[W - inset - 16, H - inset - 16], [W - inset - 16, inset + 16], [inset + 16, inset + 16]] : [[W - inset - 16, inset + 16], [inset + 16, inset + 16], [W - inset - 16, H - inset - 16]]).map((c, i) => [busy(c) + i * .1, c]).sort((a, b) => a[0] - b[0])[0][1], left = !low(inset + bar / 2) ? inset - 9 : W - inset - 9 - bar - (ny > 60 ? 54 : 0), sx = left + 6;
    boxes.push({x: left, y: H - inset - 34, w: bar + 20, h: 40}, {x: nx - 24, y: ny - 24, w: 48, h: 48});

    // The current has the colours of the checklist: red when it is dangerous, amber when it is strong, else the ink of every other sign.
    const word = c ? c[2] : 0, pull = word === 3 ? "avoid" : word === 2 ? "strong" : "water", tint = {avoid: "#d2380f", strong: "#e2920f", water: "#0b2433"}[pull];
    // what to keep away from
    m.no.forEach((q, i) => {
      const key = "avoid" + (i + 1), [title, text] = tell(q.t, q.n);
      list.push({key, n: null, kind: "avoid", sign: q.k === "rip" ? pull : q.k === "boat" ? "mind" : "rock", title, text, tone: "warn"});
      if (q.k === "rip") {
        const a = readGround() ? step(edge(q.p, q.a), q.a, 8) : q.p, l = q.len * clamp(.55 + face() * .3, .7, 1.25), w0 = Math.max(9, 15 * k), b = step(a, q.a, l);
        const A = [X(a), Y(a)], B = [X(b), Y(b)], n = [Math.cos(q.a * RAD), Math.sin(q.a * RAD)], w1 = w0 * 1.9, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
        const side = (p, w) => [`${f1(p[0] + n[0] * w)} ${f1(p[1] + n[1] * w)}`, `${f1(p[0] - n[0] * w)} ${f1(p[1] - n[1] * w)}`], [a1, a2] = side(A, w1), [m1, m2] = side([mx, my], w0 * .82), [b1, b2] = side(B, w1 * .95);
        const tip = [mix(A[0], B[0], .86), mix(A[1], B[1], .86)], from = [mix(A[0], B[0], .2), mix(A[1], B[1], .2)];
        back.push(group(key, `<linearGradient id="bm-${key}" gradientUnits="userSpaceOnUse" x1="${f1(A[0])}" y1="${f1(A[1])}" x2="${f1(B[0])}" y2="${f1(B[1])}"><stop stop-color="${tint}" stop-opacity="${word > 1 ? .5 : .34}"/><stop offset="1" stop-color="${tint}" stop-opacity="${word > 1 ? .26 : .16}"/></linearGradient><path class="bm-no" style="fill:url(#bm-${key})" d="M${a1}Q${m1} ${b1}Q${f1(B[0] + Math.sin(q.a * RAD) * w1 * .9)} ${f1(B[1] - Math.cos(q.a * RAD) * w1 * .9)} ${b2}Q${m2} ${a2}Z"/><path class="bm-ripline" d="${path([from, tip])}"/>${head(tip[0], tip[1], q.a, small ? 9 : 11, "bm-riphead")}`, "", c && c[3] === "middle channels" ? "current" : ""));
        if (inFrame(mx, my, 4) || inFrame(A[0], A[1], 4)) { shown.add(key); band = 1; if (c && c[3] === "middle channels") shown.add("current"); }
        for (const t of [.12, .3, .5, .7, .88]) thing(mix(A[0], B[0], t), mix(A[1], B[1], t), w0 * (t < .2 ? 3.6 : 2.2), l * k / 5, key);
        names.push({text: title, kind: "avoid", sign: pull, key, rank: .5, spots: [.5, .6, .4, .7, .3, .8, .2, .95, .05].map(t => [mix(A[0], B[0], t), mix(A[1], B[1], t)])});
      } else {
        const x = X(q.p), y = Y(q.p), rx = Math.max(13, q.r[0] * k), ry = Math.max(13, q.r[1] * k), blob = [], [ex, ey] = extent(q).map(r => Math.max(13, r * k));
        if (x + ex < 12 || x - ex > W - 12 || y + ey < 12 || y - ey > H - 12) return;
        shown.add(key);
        for (let j = 0; j < 12; j++) { const t = j * 30 * RAD, s = 1 + .09 * Math.sin(j * 2.4 + i * 1.7 + 1); blob.push([rx * Math.cos(t) * s, ry * Math.sin(t) * s]); }
        const loop = blob.map((p, j) => { const n = blob[(j + 1) % 12]; return `${j ? "" : `M${f1((blob[11][0] + p[0]) / 2)} ${f1((blob[11][1] + p[1]) / 2)}`}Q${f1(p[0])} ${f1(p[1])} ${f1((p[0] + n[0]) / 2)} ${f1((p[1] + n[1]) / 2)}`; }).join("") + "Z";
        back.push(group(key, `<path class="bm-no bm-hard" transform="translate(${f1(x)} ${f1(y)}) rotate(${q.a})" d="${loop}"/>`));
        thing(x, y, ex * 1.9, ey * 1.9, key);
        const c0 = Math.cos(q.a * RAD), s0 = Math.sin(q.a * RAD);
        names.push({text: title, short: small && q.k !== "boat" ? (/reef|ledge|caves|boulders/i.exec(title) || ["Rocks"])[0].replace(/^./, c => c.toUpperCase()) : "", kind: "avoid", sign: q.k === "boat" ? "mind" : "rock", key, rank: 1, spots: [[.85, 0], [-.85, 0], [0, -.8], [0, .8], [.65, .45], [-.65, .45], [.65, -.45], [-.65, -.45], [0, 1.2], [0, -1.2], [.5, 1.1], [-.5, 1.1], [.5, -1.1], [-.5, -1.1], [0, 1.5], [0, -1.5], [.65, 0], [-.65, 0], [.35, 0], [-.35, 0], [0, .4], [0, -.4], [0, 0]].map(([a, b]) => [clamp(x + a * rx * c0 - b * ry * s0, 23, W - 23), clamp(y + a * rx * s0 + b * ry * c0, 23, H - 23)])});      // of a zone cut by the edge the sign stands in what is left
      }
    });

    // the current, from medium up
    if (c && c[2]) {
      const [along, , , where] = c, len = [18, 22, 30, 38][word] * (small ? .84 : 1), arrows = [];
      const sea = q => q[3] ? q : step(edge(q, q[2]), q[2], 34);
      if (Math.abs(along) >= .2) for (const q of m.flow.m) { const p = sea(q); arrows.push([X(p), Y(p), q[2] + (along > 0 ? 90 : -90), 1]); }
      for (const side of ["l", "r"]) if (where === "both ends" || where === (side === "l" ? "left end" : "right end")) { const q = m.flow[side], p = step(sea(q), q[2], q[3] ? 0 : 14); arrows.push([X(p), Y(p), q[2], 0]); }
      if (!arrows.length && !shown.has("current")) for (const q of m.flow.m) { const p = sea(q); arrows.push([X(p), Y(p), q[2], 1]); }      // no push and no fixed place: out, all along
      flow = () => {                                              // where nothing else is, two along the beach at most
        const free = (list, tight) => {
          let sideways = 0;
          return list.filter(([x, y, a, alongside]) => {
            if (alongside && sideways > 1 || !inFrame(x, y, len / 2 + 4)) return false;
            const flat = Math.abs(Math.sin(a * RAD)), b = box(x, y, 14 + (len - 8) * flat, 14 + (len - 8) * (1 - flat));
            if (boxes.some(o => hit(b, o, tight ? 0 : 3)) || !tight && soft.some(o => hit(b, o))) return false;
            boxes.push(b); sideways += alongside;
            return true;
          });
        };
        const nudged = [0, 14, 28, 44, -14].flatMap(n => arrows.map(([x, y, a, s]) => [x, y - n, a, s]));
        let draw = free(arrows);
        if (!draw.length && shown.has("current")) return "";      // a rip on the map shows it already
        if (!draw.length) draw = free(nudged);
        if (!draw.length) draw = free(nudged, true).slice(0, 1);      // crowded: one arrow at least
        if (!draw.length) return "";
        if (Math.abs(along) >= .2 && !draw.some(q => q[3])) { const side = nudged.filter(q => q[3]), more = free(side); draw = draw.concat((more.length ? more : free(side, true)).slice(0, 1)); }      // "to the right" beside the map needs its arrow
        if (arrows.some(q => !q[3]) && !draw.some(q => !q[3])) { const ways = arrows.filter(q => !q[3]), out = [0, 30, -30, 46, -46, 62, -62].flatMap(dx => [0, 16, 32, -14].flatMap(n => ways.map(([x, y, a, s]) => [x + dx, y - n, a, s]))), more = free(out); draw = draw.concat((more.length ? more : free(out, true)).slice(0, 1)); }      // and so does "goes out at the right end"
        shown.add("current");
        const wing = small ? 5 : 6, count = [2, 2, 3, 4][word], one = i => { const y = i * (len - wing) / (count - 1) - len / 2; return `M${-wing} ${f1(y + wing * .8)}L0 ${f1(y)}L${wing} ${f1(y + wing * .8)}`; }, d = [...Array(count)].map((_, i) => one(i)).join("");
        const shaft = `M0 ${f1(len / 2 + wing)}V${f1(-len / 2 - wing * 1.6)}`;
        return group("current", draw.map(([x, y, a]) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(a)})" class="bm-flow${word === 3 ? " bm-bad" : word === 2 ? " bm-care" : ""}"><path class="bm-flowshaft" d="${shaft}"/><path class="bm-flowback" d="${d}"/><path class="bm-flowline" d="${d}"/></g>`).join(""));
      };
      const w = ["Weak", "Medium", "Strong", "Dangerous"][word];
      const push = Math.abs(along) < .2 ? "Little push along the beach" : `Pushes ${along > 0 ? "right" : "left"} along the beach`;
      const goes = {"left end": "goes out at the left end", "right end": "goes out at the right end", "both ends": "goes out at both ends", "middle channels": "goes out through the gaps", spread: "seeps out all along"}[where] || "";
      list.push({key: "current", n: null, kind: "current", sign: pull, turn: !band && Math.abs(along) >= .2 ? (along > 0 ? 90 : -90) : 0, title: w + " current", text: `${push}${goes ? ", " + goes : ""}.` + (word === 3 ? " Faster than anybody can paddle." : word === 2 ? " Go with it and paddle across." : ""), tone: word === 3 ? "warn" : null});
    }

    // the peaks: not for beginners, they get the place to stand
    const tail = route.line && [X(route.line[route.line.length - 1]), Y(route.line[route.line.length - 1])];
    const wild = c && c[2] === 3, turned = ((day().incidence || {})[id()] || [])[S.hour], fair = !route.stop && !wild && fits(S.level) && S.good !== false && !(S.score != null && S.score <= 0), fit = suits(rank);
    const from = t => t && t[0] > -10, asleep = q => /swell from the east/.test(q.t), turns = ((day().incidence || {})[id()] || []).filter(Boolean), sleeps = turns.filter(from).length * 2 > turns.length;      // a peak that needs east swell, on a day mostly without
    const reef = q => rank <= 1 && (/reef|ledge|urchin/i.test(q.n + " " + q.t) || /rock/i.test(q.t) && !/sand/i.test(q.t)) ? 1 : 0;
    const order2 = m.peaks.map((q, i) => ({i, f: fit[i] >= 1 && sleeps && asleep(q) ? .5 : fit[i], r: reef(q)})).sort((a, b) => b.f - a.f || a.r - b.r || a.i - b.i).map(x => x.i);      // the order of the list: the one the way out leads to, yours, sand before reef for those who still learn, easier ones, those above your level. The same all day
    const number = i => 1 + m.peaks.filter((o, k) => o.p[0] < m.peaks[i].p[0] || o.p[0] === m.peaks[i].p[0] && k < i).length;      // from the left as you stand on the sand: the same number for everybody and every hour, friends meet by it
    const yours = m.peaks.map((q, i) => fit[i] === 2 && !!route.line || fair && fit[i] >= 1 && !(from(turned) && asleep(q)));      // where the way out ends is never a grey peak
    const reason = (q, i) => yours[i] || S.good === false || route.stop ? "" : q.lv > rank ? "Above your level" : /bodyboard/i.test(q.who) && reach(q) < 0 ? "For bodyboarders" : reach(q) < 0 ? "Rarely worth it" : from(turned) && asleep(q) ? "Needs east swell" : fair && route.line && fit[i] === 0 ? "Easier" : "";      // a grey peak says why, unless the whole beach or hour is not worth it: that stands on the map
    const tips = [], blades = [], pk = (beginner || route.stop ? [] : order2).map(i => { const q = m.peaks[i], p = peakAt(q); return {q, i, n: number(i), mine: yours[i], r: yours[i] ? R : small ? 9 : 10, x: X(p), y: Y(p), tx: X(p), ty: Y(p)}; });
    for (let n = 0; n < 30; n++) for (const a of pk) for (const b of pk) if (a !== b) { const dx = b.x - a.x || .1, dy = b.y - a.y, d = Math.hypot(dx, dy), need = 2 * R + 6; if (d < need) { const s = (need - d) / 2 / d; a.x -= dx * s; a.y -= dy * s; b.x += dx * s; b.y += dy * s; } }
    for (const {q, i, n, mine, r: R, x, y, tx, ty} of [...pk].sort((a, b) => b.mine - a.mine)) {
      const key = "peak" + (i + 1), sure = q.sure === "seen", ring = Math.max(R + 7, Math.min(q.r * k, small ? 34 : 56));
      list.push({key, n, kind: "peak", title: q.n, text: about(q), sure: q.sure, tone: mine ? null : "muted", quiet: !mine, fit: reason(q, i)});
      if (!inFrame(x, y, 2)) continue;
      shown.add(key);
      
      let runs = "";
      q.go.forEach((a, j) => {
        const s = Math.sin(a * RAD), t = -Math.cos(a * RAD);
        let l = (small ? 31 : 46) * (mine ? 1 : .72) * (j && q.d !== "B" ? .7 : 1);
        while (l > 17 && (tips.some(o => Math.hypot(x + s * (R + l) - o[0], y + t * (R + l) - o[1]) < 17) || tail && Math.hypot(x + s * (R + l) - tail[0], y + t * (R + l) - tail[1]) < 20 || pk.some(o => o.i !== i && Math.hypot(x + s * (R + l) - o.x, y + t * (R + l) - o.y) < R + (small ? 9 : 13)))) l -= 3;
        if (j && q.d !== "B" && small && route.line && route.line.some((p, n) => n && [0, .25, .5, .75, 1].some(f => Math.hypot(mix(X(route.line[n - 1]), X(p), f) - x - s * (R + l), mix(Y(route.line[n - 1]), Y(p), f) - y - t * (R + l)) < 20))) return;      // the way out matters more than the shorter side
        tips.push([x + s * (R + l), y + t * (R + l)]); blades.push([x + s * R, y + t * R, x + s * (R + l), y + t * (R + l)]);
        const bend = (s > 0 ? 1 : -1) * l * .16;
        const x0 = x + s * (R + 3), y0 = y + t * (R + 3), x1 = x + s * (R + l), y1 = y + t * (R + l), mx = (x0 + x1) / 2 + t * bend, my = (y0 + y1) / 2 - s * bend;
        const turn = Math.atan2(y1 - my, x1 - mx) / RAD + 90;
        const d = `M${f1(x0)} ${f1(y0)}Q${f1(mx)} ${f1(my)} ${f1(x1)} ${f1(y1)}`;
        runs += `<path class="bm-runback" d="${d}"/>${head(x1, y1, turn, small ? 6.5 : 7.5, "bm-runback")}<path class="bm-run" d="${d}"/>${head(x1, y1, turn, small ? 6.5 : 7.5, "bm-run")}`;
        for (const f of [.2, .5, .8, 1]) thing(mix(x0, x1, f) + (f < 1 ? t * bend / 2 : 0), mix(y0, y1, f) - (f < 1 ? s * bend / 2 : 0), 11, 11);
      });
      mid.push(group(key, runs, mine ? "" : " bm-quiet"));
      top.push(group(key, sign("peak", x, y, R, n), mine ? "" : " bm-quiet")); signs.push({key, x, y});
      boxes.push(box(x, y, 2 * R + 2, 2 * R + 2, key));
      if (!small && mine) names.push({text: q.n, x, y, r: R, key, rank: 2, tone: "plain", up: 1});
    }

    // the way out, or where beginners stand
    const first = [];
    if (route.line) {
      const p = route.line.map(q => [X(q), Y(q)]), size = small ? 11 : 13, line = rounded(p, Math.max(18, 45 * k));
      const beside = ([x, y], [a, b, c, d]) => { const f = clamp(((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1); return Math.hypot(x - mix(a, c, f), y - mix(b, d, f)); };
      { const full = line.length, hits = line.findIndex((e, i) => i > full * .55 && pk.some(q => Math.hypot(e[0] - q.x, e[1] - q.y) < R + size + 5)); if (hits > 0) line.length = hits + 1; }      // the first peak it reaches ends it: it never runs through a number
      for (const full = line.length; line.length > full * .55;) {      // stop in front of a peak and beside its wave, not on them
        const end = line[line.length - 1];
        if (pk.some(q => Math.hypot(end[0] - q.x, end[1] - q.y) < R + size + 5) || line.length > full * .8 && blades.some(q => beside(end, q) < size + 4)) line.pop(); else break;
      }
      const e = line[line.length - 1], b = line[Math.max(0, line.length - 4)], a = Math.atan2(e[1] - b[1], e[0] - b[0]) / RAD + 90, s = p[0], d = path(line);
      top.unshift(group("out", `<path class="bm-wayback" d="${d}"/>${head(e[0], e[1], a, size, "bm-wayback")}<path class="bm-way" pathLength="1" d="${d}"/>${head(e[0], e[1], a, size, "bm-way bm-tip")}${sign("out", s[0], s[1], R)}`));
      line.forEach((q, i) => { if (i % 3 === 0) thing(q[0], q[1], 14, 14, Math.hypot(q[0] - s[0], q[1] - s[1]) < R + 10 ? "out" : ""); });
      thing(e[0], e[1], size * 2, size * 2);
      boxes.push(box(s[0], s[1], 2 * R + 2, 2 * R + 2, "out"));
      signs.push({key: "out", x: s[0], y: s[1]});
      names.push({text: "Paddle out", x: s[0], y: s[1], r: R, key: "out", tone: "way", rank: 0});
      const w = route.w;
      shown.add("out");
      first.push({key: "out", n: null, kind: "out", title: "Paddle out", text: [w.text.replace(/^Paddle out (.)/, (_, c) => c.toUpperCase()).replace(/ \((right|left)[^)]*\)/, ""), ...(w.warn || [])].join(" "), tone: "way", note: route.other ? `Worked out for ${String(w.h).padStart(2, "0")}:00. Tide or waves differ now, so look again.` : null});
      const brief = [w.text, ...(w.warn || [])].join(" ");
      if (SAY[brief]) [first[0].place, first[0].text] = tell(brief);
      if (first[0].note) first[0].text += " " + first[0].note;
    } else if (route.stand) {
      const [near, far] = stand().map(l => l.map(q => [X(q), Y(q)])), n = near.length >> 1, x = (near[n][0] + far[n][0]) / 2, y = (near[n][1] + far[n][1]) / 2, d = path(near.concat([...far].reverse())) + "Z";
      last = group("stand", `<path class="bm-standback" d="${d}"/><path class="bm-stand" d="${d}"/>`);
      near.forEach((q, i) => boxes.push(box((q[0] + far[i][0]) / 2, (q[1] + far[i][1]) / 2, 12, Math.abs(q[1] - far[i][1]) + 10, "stand")));
      names.push({text: "Stay here", kind: "stand", key: "stand", tone: "good", rank: 0, must: 1, spots: [0, 1, 2, 3].flatMap(i => [n, n - 3, n + 3].map(j => near[Math.max(0, Math.min(near.length - 1, j))]).map(q => [q[0], q[1] + R + 2 + i * 3]))});
      shown.add("stand");
      first.push({key: "stand", n: null, kind: "stand", title: route.title, text: route.none, tone: "good"});
    } else {
      const home = X(edge(m.in, m.in[2])), beside = m.flow.m.filter(q => !q[3] && X(q) > 80 && X(q) < W - 80).sort((a, b) => Math.abs(X(b) - home) - Math.abs(X(a) - home))[0];
      const spot = route.hint || !route.stop && beside || m.stand || m.in, p = step(edge(spot, spot[2]), spot[2], route.hint ? -6 : -22 / k), x = X(p), y = Y(p), key = route.stop ? "stop" : route.later ? "later" : "out";
      if (route.hint && inFrame(x, y, 12)) {
        top.unshift(group("out", sign("hint", x, y, R, "?")));
        boxes.push(box(x, y, 2 * R + 2, 2 * R + 2, "out"));
        signs.push({key, x, y});
        names.push({text: "Often easier here", x, y, r: R, key, tone: "maybe", rank: 0});
      } else if (route.stop) names.push({text: route.title, kind: "stop", sign: route.calm ? "mind" : "stop", key, tone: route.calm ? "calm" : "stop", rank: 0, must: 1, plate: 1, spots: [0, 10, 20, 32, 46, 62, 80, 104, 130].flatMap(r => (r ? [180, 150, 210, 120, 240, 90, 270, 60, 300, 0] : [0]).map(a => [clamp(x, 90, W - 90) + Math.sin(a * RAD) * r * 1.5, y - Math.cos(a * RAD) * r]))});      // said on the sand, not a place
      shown.add(key);
      first.push({key, n: route.hint ? "?" : null, kind: key, sign: route.calm ? "mind" : route.stop ? "stop" : route.later ? "later" : route.hint ? "hint" : "look", title: route.title, text: route.none, tone: route.stop && !route.calm ? "danger" : null});
    }

    // back to the sand
    if (!beginner && !route.stop && news(m.in_t) && tell(m.in_t)[1]) {
      const p = edge(m.in, m.in[2]), a = m.in[2], far = step(p, a, clamp((face() || .6) * m.brk[0] * .55, 30 / k, 48 / k + 10)), x = X(p), y = Y(p), x2 = X(far), y2 = Y(far);
      if (inFrame(x, y, 8)) {
        const free = !soft.concat(boxes).some(o => hit(box((x + x2) / 2, (y + y2) / 2, 8 + Math.abs(x - x2), Math.abs(y - y2) - R), o));
        
        top.push(group("in", sign("in", x, y, R - 1)));
        boxes.push(box(x, y, 2 * R, 2 * R, "in")); shown.add("in"); signs.push({key: "in", x, y});
        if (free) for (const t of [.35, .55, .75, 1]) thing(mix(x, x2, t), mix(y, y2, t), 10, 10);
        
      }
      list.push({key: "in", n: null, kind: "in", title: "Back to the sand", text: tell(m.in_t)[1], tone: null});
    }

    // car park and steps
    const P = [X(m.park), Y(m.park)];
    let parked = "";
    if (inFrame(P[0], P[1], 14)) {
      back.push(group("park", `<rect class="bm-p" x="${f1(P[0] - 10)}" y="${f1(P[1] - 10)}" width="20" height="20" rx="5"/><text class="bm-pt" x="${f1(P[0])}" y="${f1(P[1])}" dy=".355em">P</text>`));
      boxes.push(box(P[0], P[1], 22, 22, "park")); shown.add("park"); parked = "Car park";
    }
    const stairs = () => {
      for (const q of m.steps) {
        const x = X(q), y = Y(q);
        if (!inFrame(x, y, 14) || boxes.some(b => hit(box(x, y, 20, 20), b, 2))) continue;
        back.push(group("park", `<rect class="bm-p" x="${f1(x - 9)}" y="${f1(y - 9)}" width="18" height="18" rx="5"/><path class="bm-steps" d="M${f1(x - 5)} ${f1(y - 4.5)}h3.4v3.2h3.4v3.2h3.4v3"/>`));
        boxes.push(box(x, y, 20, 20, "park")); shown.add("park"); parked = parked ? "Car park and steps" : "Steps down to the beach";
      }
    };
    if (!small) stairs();
    for (const [t, u, v] of m.marks) if (!small) names.push({text: t, key: "mark", tone: "mark", rank: 5, spots: [[X([u, v]), Y([u, v])]]});

    // Labels grow out of their sign: to its right or left, or right above or below it. One that finds no room is left out, the list has its name.
    const font = getComputedStyle(root).fontFamily, tags = [], h = 28, r0 = 11;
    names.sort((a, b) => a.rank - b.rank);
    pen.font = `600 14px ${font}`;
    while (names.length) {
      const q = names.shift(), mark = q.tone === "mark", tw = Math.ceil(pen.measureText(q.text).width), own = o => o.key === q.key && q.key, full = tw + h + 9, tries = [];
      const free = (b, g = 3) => b.x >= 7 && b.y >= 7 && b.x + b.w <= W - 7 && b.y + b.h <= H - 7 && !boxes.some(o => !own(o) && hit(b, o, g));
      // a zone's name lies beside it, so what it names stays in sight: the share of the words over their own zone costs
      const cover = b => q.kind !== "avoid" ? 0 : Math.max(0, ...soft.filter(own).map(o => Math.max(0, Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x)) * Math.max(0, Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y)) / (b.w * b.h)));
      const add = (b, cost, more) => { if (free(b)) tries.push({b, cost: cost + 40 * soft.filter(o => !own(o) && hit(b, o, 1)).length + 36 * cover(b), ...more}); };
      if (mark) add(box(...q.spots[0], tw + 4, 18, "mark"), 0);
      else if (q.spots) q.spots.forEach(([x, y], i) => {          // the sign may stand anywhere in its zone, and is part of the label
        if (!q.plate) for (const s of [1, -1]) add({x: s > 0 ? x - h / 2 : x + h / 2 - full, y: y - h / 2, w: full, h, key: q.key}, i * 2 + (s < 0), {x, y, s});
        if (q.plate || q.kind === "stand") add(box(x, y, full, h, q.key), i * 2 + 1, {x: x - full / 2 + h / 2, y, s: 1});
      });
      else {
        for (const s of [1, -1]) add({x: s > 0 ? q.x : q.x - q.r - tw - 14, y: q.y - h / 2, w: q.r + tw + 14, h, key: q.key}, (q.up ? 6 : q.down ? 4 : 0) + (s < 0), {s});
        for (const s of [1, -1]) for (const f of [0, .2, -.2, .36, -.36]) add(box(clamp(q.x + f * tw, tw / 2 + 17, W - tw / 2 - 17), q.y + s * (q.r + h / 2 + 1), tw + 20, h, q.key), (q.up ? s > 0 : s < 0) * 10 + 2 + Math.abs(f) * 8, {s: 0});
      }
      const best = tries.sort((a, b) => a.cost - b.cost)[0], clear = best && (q.must || best.cost < (q.kind === "avoid" ? 130 : 40));      // what to keep away from has its name if it fits at all, over a faint line rather than not
      if (q.kind === "avoid" && !clear && (!q.short || q.short === q.text)) {                         // no room for the name: the sign alone
        const at = q.spots.find(([x, y]) => { const b = box(x, y, h, h, q.key); return free(b, 1) && !soft.some(o => !own(o) && hit(b, o)); });
        if (at) signs.push({key: q.key, x: at[0], y: at[1]}), tags.push(group(q.key, sign(q.sign || "avoid", ...at, r0))), boxes.push(box(...at, h, h, q.key));
      }
      if (!clear && q.short && q.short !== q.text) names.unshift({...q, text: q.short, short: ""});
      if (!clear) continue;
      const {b, s} = best, tone = q.tone || "plain";
      list.concat(first).filter(o => o.key === q.key).forEach(o => o.named = true);      // its name stands on the map
      boxes.push({...b, key: ""});
      const tx = mark || s === 0 ? b.x + b.w / 2 : q.spots ? (s > 0 ? b.x + h : b.x + 10) + tw / 2 : s > 0 ? b.x + b.w - 10 - tw / 2 : b.x + 10 + tw / 2;
      const text = `<text class="bm-t bm-t-${tone}" x="${f1(tx)}" y="${f1(b.y + b.h / 2)}" dy=".345em" font-size="14">${esc(q.text)}</text>`, pill = `<rect class="bm-tag bm-tag-${tone}" x="${f1(b.x)}" y="${f1(b.y)}" width="${f1(b.w)}" height="${b.h}" rx="${b.h / 2}"/>`;
      if (mark) tags.push(group(q.key, text));
      else if (q.spots) signs.push({key: q.key, x: best.x, y: best.y}), tags.push(group(q.key, pill + text + sign(q.sign || q.kind, best.x, best.y, r0)));
      else pills.push(group(q.key, pill + text));                // under its sign
    }
    if (small) stairs();
    if (parked) list.push({key: "park", n: null, kind: "park", title: parked, text: (parked[0] === "S" ? "The car park is off this map. " : "") + m.walk, tone: null});
    const flowing = flow();
    const north = -m.view;
    const frame = `<g class="bm-scale"><path d="M${f1(sx + 3)} ${H - inset - 7}v6h${f1(bar)}v-6"/><text x="${f1(sx + 3)}" y="${H - inset - 14}" font-size="14">100 m</text></g>`
      + `<g class="bm-north" transform="translate(${nx} ${ny})"><path transform="rotate(${north})" d="M0 15V-3M-4.5 1.5L0-3 4.5 1.5"/><text x="${f1(Math.sin(north * RAD) * 13)}" y="${f1(-Math.cos(north * RAD) * 13)}" dy=".355em" font-size="14">N</text></g>`;
    const label = `Map of the beach seen from the sand, sea at the top. ${first[0].title}. ${list.filter(x => x.kind === "peak").map(x => `Peak ${x.n}: ${x.title}`).join(", ")}.`;
    over.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">${back.join("")}${mid.join("")}${flowing}${pills.join("")}${top.join("")}${last}${tags.join("")}${frame}</svg>`;
    const order = {stop: 0, stand: 0, out: 0, peak: 1, in: 2, avoid: 3, current: 4, park: 5};
    items = first.concat(list).filter(x => shown.has(x.key)).sort((a, b) => order[a.kind] - order[b.kind] || (a.n || 0) - (b.n || 0)).map(({sign: s, ...x}) => ({...x, mark: badge(s || x.kind, x.n, x.quiet, x.turn)}));
    source = [route.line ? `Way out from satellite pictures${route.w.seen_on ? `, last seen ${date(route.w.seen_on)}` : ""}.` : "", beginner ? "" : m.peaks.length ? m.peaks.some(q => q.sure === "seen") ? "Peaks from webcam pictures and local knowledge, approximate." : "Peaks are approximate." : "No fixed peaks known.",
      surveyed() && face() ? `White water: where sets of ${face().toFixed(1)} m break at this tide.` : "", "Aerial picture 2025, sea floor survey 2011: sandbanks move."].filter(Boolean).join(" ");
  }
  const date = t => { const [, m, d] = t.split("-"); return `${+d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`; };

  // ---- size and life -----------------------------------------------------------------------------------------------
  const extent = q => { const c = Math.cos(q.a * RAD), s = Math.sin(q.a * RAD); return [Math.hypot(q.r[0] * c, q.r[1] * s), Math.hypot(q.r[0] * s, q.r[1] * c)]; };      // half width and height of a turned zone
  function fit() {
    const w = Math.round(host.clientWidth || root.clientWidth), m = M();
    if (!w || !m) return false;
    let [l, r, near] = m.box;
    const light = S.D.hours.map((_, i) => i).filter(i => face(i)), arms = w < 520 ? 48 : 70;
    const far = Math.max(m.box[3], ...m.peaks.flatMap(q => light.map(i => outer(q, i)[1] + 70))), tall = far - near;      // the same frame all day
    const u = m.peaks.map(q => q.p[0]);
    if (w < 520) {                                                // small screens: closer in, what lies further off is cut by the edge
      const back = Math.min(...[m.in[1], m.stand?.[1], ...m.peaks.map(q => q.p?.[1]), ...m.no.map(q => q.p?.[1] - (q.r || 0))].filter(Number.isFinite)) - 70; if (Number.isFinite(back)) near = Math.max(near, back);      // the land from just behind the way back
      const v = S.level === "beginner" && m.stand ? [m.stand[0] - 60, m.stand[0] + 60, ...m.no.filter(q => q.k === "rip").map(q => q.p[0])] : [...u, m.in[0], ...(m.way ? [m.hint[0][0]] : []), ...m.no.filter(q => q.k === "rip").map(q => q.p[0])], a = Math.min(...v), b = Math.max(...v), pad = Math.max(60, arms * (b - a) / (w - 2 * arms));
      [l, r] = [a - pad, b + pad];
      for (const q of [...m.no, ...m.no]) if (q.r) {                            // but the edge of every rock zone stays in sight where that is possible
        const see = 28 * (r - l) / w, wide = extent(q)[0], L = Math.min(l, q.p[0] + wide - see), R = Math.max(r, q.p[0] - wide + see);
        if (R - L < 800) [l, r] = [L, R];
      }
    }
    const pulls = light.map(i => ((day().current || {})[id()] || [])[i]).filter(c => c && c[2] > 1).map(c => c[3]);      // the end where a strong current goes out
    for (const [side, q] of [["left end", m.flow.l], ["right end", m.flow.r]]) if (pulls.includes(side) || pulls.includes("both ends")) {
      const pad = 34 * (r - l) / w, L = Math.min(l, q[0] - pad), R = Math.max(r, q[0] + pad);
      if (R - L < 860) [l, r] = [L, R];
    }
    for (const x of S.level === "beginner" ? m.stand ? [m.stand[0]] : [] : u) { const pad = arms * (r - l) / w; l = Math.min(l, x - pad); r = Math.max(r, x + pad); }
    const wide = r - l;
    const ratio = S.ratio || clamp(tall / wide * 1.12, w < 520 ? .82 : .58, w < 520 ? 1.08 : .7);
    let h = Math.max(Math.round(w * ratio), S.tall || 0);
    if (w < 520 && !S.ratio && !S.tall) h = Math.max(Math.round(w * .8), Math.min(h, Math.round(tall * (w - 16) / wide + 64)));      // a phone: the water and a strip of sand, not the cliffs behind
    const d = Math.min(3, (doc.defaultView || window).devicePixelRatio || 1);
    k = Math.min((w - 16) / wide, (h - 16) / tall);
    cu = (l + r) / 2;
    const spare = h / k - tall;                                    // room left over: down to the car park when that is near, otherwise shared
    let low = near - spare * .45;
    if (m.park[1] < near + 20 && Math.abs(m.park[0] - cu) < w / k / 2 - 14 / k) low = clamp(m.park[1] - 26 / k, near - spare * .85, near - spare * .3);
    cv = low + h / k / 2;
    if (w !== W || h !== H || d !== dpr) { W = w; H = h; dpr = d; root.style.height = h + "px"; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    return true;
  }
  function wantPhoto() {
    if (photoFor === id()) return;
    const mine = photoFor = id(), img = new Image();
    photo = null; img.decoding = "async";
    const show = () => { if (!dead && photoFor === mine) { photo = img; draw(); } };
    img.onload = () => typeof whenCalm === 'function' ? whenCalm(show) : show();
    img.src = (S.base || "") + `land/${mine}.webp`;
  }
  function draw() {
    if (dead || !fit()) return;
    paint(); overlay();
    host.dispatchEvent(new CustomEvent("bm-legend", {bubbles: true}));
  }
  const pick = e => {
    const r = over.getBoundingClientRect(), far = q => Math.hypot(q.x - e.clientX + r.left, q.y - e.clientY + r.top), near = signs.filter(q => far(q) < 24).sort((a, b) => far(a) - far(b))[0], g = e.target.closest && e.target.closest(".bm-i"), key = near ? near.key : g && g.dataset.k;
    if (key && key !== "mark") host.dispatchEvent(new CustomEvent("bm-select", {bubbles: true, detail: {key}}));
  };
  over.addEventListener("click", pick);
  const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { if (Math.abs(host.clientWidth - W) > 1) draw(); });
  if (watch) watch.observe(host);
  wantPhoto(); draw();
  const calm = setTimeout(() => root.classList.remove("bm-new"), 1600);

  return {
    update(more) { Object.assign(S, more || {}); if (more && more.spot && !more.map) S.map = null; wantPhoto(); draw(); return this; },
    highlight(key) {
      lit = key || null;
      root.toggleAttribute("data-lit", !!lit);
      for (const g of over.querySelectorAll(".bm-i")) g.classList.toggle("on", !!lit && (g.dataset.k === lit || g.dataset.also === lit));
    },
    destroy() { dead = true; clearTimeout(calm); if (watch) watch.disconnect(); over.removeEventListener("click", pick); root.remove(); },
    get legend() { return items; },
    low(key) { const q = signs.find(q => q.key === key); return !!q && q.y > H * .55; },      // where a note would cover it
    get source() { return source; },
    get note() { return note; },
    el: root,
  };
}
/* The map keeps its own colours in light and dark: they have to work on a photograph. The signs in the list are the same ones. */
beachMap.css = `
.bm,.bm-mark{--bm-ink:#0b2433;--bm-way:#0a4a86;--bm-paper:#fff;--bm-warn:#c9340f;--bm-good:#0f7a4d;--bm-care:#ffb52e}
.bm{position:relative;overflow:hidden;width:100%;background:#a9d3d8;font-weight:600;user-select:none;-webkit-user-select:none}
.bm-c,.bm-o,.bm-o svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.bm text,.bm-mark text{font-family:inherit;font-weight:600;text-anchor:middle;font-variant-numeric:tabular-nums}
.bm-i{transition:opacity .16s;cursor:pointer}
.bm-o{background:none}
.bm[data-lit] .bm-i{opacity:.3}.bm[data-lit] .bm-i.on{opacity:1}
.bm path,.bm-mark path{stroke-linecap:round;stroke-linejoin:round}
.bm-s,.bm-way,.bm-wayback,.bm-run,.bm-runback,.bm-ripline,.bm-riphead,.bm-flow path,.bm-steps,.bm-scale path,.bm-north path{fill:none}
.bm-start,.bm-ok,.bm-bang,.bm-rock,.bm-dot,.bm-calm{stroke:#fff;stroke-width:2}
.bm-start{fill:var(--bm-way)}.bm-ok{fill:var(--bm-good)}.bm-bang{fill:var(--bm-warn)}.bm-dot,.bm-rock{fill:var(--bm-ink)}.bm-calm{fill:#56707b}
.bm-amber{fill:var(--bm-care);stroke:#fff;stroke-width:2}.bm-s-amber{stroke:var(--bm-ink)!important}
.bm-end{fill:#fff;stroke:var(--bm-ink);stroke-width:2}.bm-maybe{fill:#fff;stroke:var(--bm-way);stroke-width:2}
.bm-s{stroke:#fff;stroke-width:2.4}.bm-s-end{stroke:var(--bm-ink)}.bm-s-calm{stroke-width:2.2}.bm-s-rock[d$=Z]{fill:#fff;stroke-width:1}
.bm-n{fill:#fff;font-weight:700}.bm-n-maybe{fill:var(--bm-way)}.bm-s-maybe{stroke:var(--bm-way)}
.bm-run{stroke:var(--bm-ink);stroke-width:2.25}.bm-runback{stroke:#fff;stroke-opacity:.55;stroke-width:5.5}
/* What is not yours stays in the water, quiet: small, see-through, its arrows thin and white. Yours are the darkest and strongest marks. */
.bm-quiet .bm-dot{fill:#0b2433;fill-opacity:.38;stroke:#fff;stroke-opacity:.75;stroke-width:1.5}.bm-quiet .bm-n{fill:#fff}.bm-quiet .bm-run{stroke:#fff;stroke-opacity:.6;stroke-width:1.5}.bm-quiet .bm-runback{display:none}
.bm-mark.bm-quiet .bm-dot{fill:light-dark(#dfe8eb,#2a4652);fill-opacity:1;stroke:none}.bm-mark.bm-quiet .bm-n{fill:light-dark(#35515d,#c4d3d8)}.bm-mark circle:not(.bm-end){stroke:none}.bm-mark :is(.bm-dot,.bm-rock,.bm-calm){fill:light-dark(var(--bm-ink),#46707f)}.bm-mark .bm-start{fill:light-dark(var(--bm-way),#2f6fb0)}
.bm-wayback{stroke:#fff;stroke-width:9}.bm-way{stroke:var(--bm-way);stroke-width:5}
.bm-no{stroke:#fff;stroke-opacity:.6;stroke-width:1.25}.bm-hard{fill:var(--bm-ink);fill-opacity:.34;stroke:#fff;stroke-width:2;stroke-dasharray:.1 6;stroke-opacity:.9}
.bm-ripline,.bm-riphead{stroke:#fff;stroke-width:2.75}
.bm-flow .bm-flowshaft{stroke:#fff;stroke-width:1.25;stroke-dasharray:3 4;opacity:.8}.bm-flow .bm-flowback{stroke:#fff;stroke-width:5;opacity:.55}.bm-flow .bm-flowline{stroke:var(--bm-ink);stroke-width:2.25}.bm-bad .bm-flowline{stroke:var(--bm-warn);stroke-width:3}.bm-care .bm-flowback{stroke:var(--bm-ink);opacity:.8}.bm-care .bm-flowline{stroke:var(--bm-care)}
.bm-stand,.bm-standback{stroke-linejoin:round}.bm-standback{fill:none;stroke:#fff;stroke-width:6}.bm-stand{fill:#bfe9d2;fill-opacity:.7;stroke:var(--bm-good);stroke-width:2.6}
/* One kind of label: a pill on a soft shadow, no white rim. */
.bm-tag{fill:#fff;filter:drop-shadow(0 1px 1px #06181f33) drop-shadow(0 3px 8px #06181f2e)}.bm-tag-dim{fill-opacity:0;filter:none}.bm-tag-way{fill:var(--bm-way)}.bm-tag-good{fill:var(--bm-good)}
.bm-tag-stop{fill:var(--bm-warn)}.bm-tag-calm{fill:var(--bm-ink)}.bm-tag-stop~.bm-bang,.bm-tag-calm~.bm-rock,.bm-tag-good~.bm-ok{stroke:none}.bm-tag-maybe{stroke:var(--bm-way);stroke-width:2}
.bm-t{fill:var(--bm-ink)}.bm-t-dim{fill:#fff;font-size:13px;font-weight:500;filter:drop-shadow(0 1px 2px #06181fcc)}.bm-t-maybe{fill:var(--bm-way)}.bm-t-way,.bm-t-good,.bm-t-stop,.bm-t-calm{fill:#fff}
.bm-t-mark{fill:#fff;filter:drop-shadow(0 0 3px #06181f)}
.bm-p{fill:#fff}.bm-pt{fill:var(--bm-ink);font-size:14px}.bm-steps{stroke:var(--bm-ink);stroke-width:2}
.bm-scale,.bm-north{filter:drop-shadow(0 0 3px #06181f99)}.bm-scale path,.bm-north path{stroke:#fff;stroke-width:2}.bm .bm-scale text{fill:#fff;text-anchor:start}.bm-north text{fill:#fff}
.bm-mark{display:block;flex:none}
@media (prefers-reduced-motion:no-preference){.bm-new .bm-way{stroke-dasharray:1;animation:bm-draw 1.1s .15s cubic-bezier(.3,.6,.2,1) backwards}}
@keyframes bm-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@media (prefers-color-scheme:dark){.bm-c{filter:brightness(.82) saturate(.88)}}
@media print{.bm{break-inside:avoid}}
`;
if (typeof module !== "undefined") module.exports = {beachMap};
