// How fast does the breaking point run along the beach? Fixed camera, running video (research/close_outs_live.md). Nothing is stored but numbers.
// Paste into the console of the provider's page while the video runs: closing.start(closing.ARRIFANA, height above the water in m), after four minutes closing.result().
// height = 50.4 minus the tide in m of our tide table (48 m above mean sea level). Every pixel is put on the water; s = metres along the beach (90 near the camera, 430 below the headland), n = metres out to sea.
// HELPER ONLY, 29 Dec 2026: finds the waves and their open shoulders, but saw only 1 of 4 close-outs on unseen video. Judge closing by eye (report.md).
var closing = {
  // y0 row of eye level, roll of the horizon, f focal length, x0 middle (all for 1920 x 1080), turn = degrees between view and beach
  ARRIFANA: {y0: 285, roll: .0118, f: 2107, x0: 960, turn: 27.5, s: [90, 430], n: [20, 260]},
  D: 10, N: 2.5, FAST: 12, SHARP: 350,                                           // m per place along the beach, m per step out to sea, m/s nobody can ride, metres along the beach up to which we judge
  start(cam, h) {
    const film = () => [...document.querySelectorAll('video')].find(v => v.currentSrc.startsWith('blob:')), c = document.createElement('canvas'), W = c.width = 960, H = c.height = 540, {D, N} = this;
    const g = c.getContext('2d', {willReadFrequently: true}), p = Math.atan((540 - cam.y0) / cam.f), a = cam.turn * Math.PI / 180, ns = (cam.s[1] - cam.s[0]) / D, nn = (cam.n[1] - cam.n[0]) / N, P = [], cnt = new Float32Array(ns * nn);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const X = 2 * x - cam.x0, Y = 2 * y - 540, v = (Y - cam.roll * X) / cam.f, u = (X + cam.roll * Y) / cam.f, down = v * Math.cos(p) + Math.sin(p); if (down < .02) continue;
      const d = h * (Math.cos(p) - v * Math.sin(p)) / down, l = h * u / down, i = Math.floor((d * Math.cos(a) - l * Math.sin(a) - cam.s[0]) / D), j = Math.floor((d * Math.sin(a) + l * Math.cos(a) - cam.n[0]) / N);
      if (i >= 0 && i < ns && j >= 0 && j < nn) { P.push((y * W + x) * 4, i * nn + j); cnt[i * nn + j]++; }
    }
    const far = Array.from({length: ns}, (_, i) => { let j = nn - 1; while (j > 0 && !cnt[i * nn + j]) j--; return cam.n[0] + j * N; });
    this.stop();
    const S = this.S = {from: new Date().toTimeString().slice(0, 8), h, n0: cam.n[0], s0: cam.s[0], far, t: [], clock: [], R: []}, old = [];
    const tick = () => {
      const v = film(); if (!v || v.paused || S.t.at(-1) === +v.currentTime.toFixed(2)) return;
      g.drawImage(v, 0, 0, W, H);
      const px = g.getImageData(0, 0, W, H).data, m = new Float32Array(ns * nn), was = old.findLast(o => v.currentTime - o.at > .9 && v.currentTime - o.at < 1.6);     // one second ago
      for (let i = 0; i < P.length; i += 2) { const q = P[i]; m[P[i + 1]] += px[q] * .3 + px[q + 1] * .59 + px[q + 2] * .11; }
      for (let i = 0; i < m.length; i++) m[i] = cnt[i] ? m[i] / cnt[i] : NaN;
      if (was) {                                                       // per place: stretches that got brighter within a second, in % of the dark water there
        S.R.push(Array.from({length: ns}, (_, i) => {
          const r = m.subarray(i * nn, i * nn + nn), w = was.subarray(i * nn, i * nn + nn), ok = [...r].filter(x => x === x).sort((x, y) => x - y), dark = ok[Math.floor(ok.length * .2)], runs = [];
          for (let j = 0; j < nn; j++) if (r[j] - w[j] > .1 * dark) { const from = j; let up = 0, top = 0, bef = 0; for (; j < nn && r[j] - w[j] > .1 * dark; j++) { up += r[j] - w[j]; bef += w[j]; top = Math.max(top, r[j]); }
            if (j - from > 1 && up / (j - from) > .12 * dark) runs.push([from, j - 1, up / (j - from), top, bef / (j - from)].map((x, k) => k < 2 ? x : Math.round(100 * x / dark))); }
          return runs; }));
        S.t.push(+v.currentTime.toFixed(2)); S.clock.push(+(Date.now() / 1000 % 86400).toFixed(1));
      }
      m.at = v.currentTime; old.push(m); if (old.length > 6) old.shift();
    };
    // four times a second, from a worker: a page in the background slows its own clock to once a second
    try { this.w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 250)']))); this.w.onmessage = tick; } catch (e) { this.i = setInterval(tick, 250); }
    return P.length / 2 + ' points on the water';
  },
  stop() { clearInterval(this.i); this.w?.terminate(); },
  go: (n, dt) => (n + 140) * Math.exp(-.025 * dt) - 140,                // white water slows down on its way in: 7 m/s at 150 m, 5 m/s at 50 m
  // White water followed on its way to the beach, place by place, then joined to waves with the neighbours it lies in line with.
  waves() {
    const {S, N, go} = this, {t, R} = S, T = [], cut = i => t[i] - t[i - 1] > 1.5 || t[i] < t[i - 1] || S.clock && Math.abs(S.clock[i] - S.clock[i - 1] - t[i] + t[i - 1]) > 1.5, jump = t.map((_, i) => i > 0 && cut(i)); S.jump = t.filter((_, i) => !i || jump[i]);
    for (let k = 0; k < R[0].length; k++) {
      const all = R.flatMap(r => r[k].filter(q => q[2] > 25).map(q => q[3])).sort((a, b) => a - b), thr = 100 + .3 * (all[Math.floor(all.length * .95)] - 100); let live = [];
      if (all.length > 20) R.forEach((r, i) => {
        if (jump[i]) live = [];
        const used = new Set();
        for (const q of r[k]) {
          if (q[2] < 28 || q[3] < thr) continue;
          const n = S.n0 + q[0] * N; let best = null;
          for (const x of live) { const dt = t[i] - x.t.at(-1), e = Math.abs(go(x.n.at(-1), dt) - n); if (!used.has(x) && dt < 2.2 && e < 4.5 + 2.5 * dt && (!best || e < best.e)) best = {x, e}; }
          const x = best ? best.x : {k, t: [], n: []}; x.t.push(t[i]); x.n.push(n); used.add(x); if (!best) { live.push(x); T.push(x); }
        }
      });
    }
    const good = T.filter(x => x.t.at(-1) - x.t[0] >= 1.2 && x.t.length > 3 && x.n[0] - x.n.at(-1) > 3 * (x.t.at(-1) - x.t[0])); for (const x of good) { x.a = x.t[0]; x.z = x.t.at(-1); }
    const at = (x, u) => u <= x.a ? go(x.n[0], u - x.a) : u >= x.z ? go(x.n.at(-1), u - x.z) : x.n[x.t.findIndex(w => w >= u)], L = [], of = good.map((_, i) => i), G = good.map((_, i) => [i]);
    const both = (x, y) => [Math.max(x.a, y.a), Math.min(x.z, y.z)];
    good.forEach((x, i) => { for (let j = i + 1; j < good.length; j++) {
      const y = good[j], dk = Math.abs(x.k - y.k), [lo, hi] = both(x, y), gap = Math.max(0, lo - hi); if (dk > 6 || gap > 5 || S.jump.some(c => c > Math.min(x.z, y.z) && c <= Math.max(x.a, y.a))) continue;
      const e = (lo < hi ? [lo, (lo + hi) / 2, hi] : [(lo + hi) / 2]).map(u => Math.abs(at(x, u) - at(y, u))).sort((p, q) => p - q), mid = e[e.length >> 1], cost = mid + 2 * gap + 1.5 * Math.max(0, dk - 1);
      if (cost < 16 && mid < 14) L.push([cost, i, j]);
    } });
    const clash = (a, b) => G[a].some(i => G[b].some(j => { const x = good[i], y = good[j], [lo, hi] = both(x, y); return Math.abs(x.k - y.k) < 2 && hi - lo > .5 && Math.abs(at(x, (lo + hi) / 2) - at(y, (lo + hi) / 2)) > 30; }));   // lip and foot of one wave lie up to 25 m apart in the picture
    for (const [, i, j] of L.sort((p, q) => p[0] - q[0])) { const a = of[i], b = of[j]; if (a !== b && !clash(a, b)) { for (const m of G[b]) of[m] = a; G[a].push(...G[b]); G[b] = []; } }
    const edge = good.reduce((o, x) => ((o[x.k] ||= []).push(x.n[0]), o), {}), outer = k => { const v = [-2, -1, 0, 1, 2].flatMap(d => edge[k + d] || []).sort((p, q) => p - q); return v[Math.floor(v.length * .9)]; };
    const W = G.filter(g => g.length).map(g => this.judge(g.map(i => good[i]), outer)).filter(w => w.m >= 40).sort((p, q) => p.t - q.t);
    const top = W.map(w => w.out).sort((p, q) => q - p)[Math.floor(W.length * .15)];                    // bigger waves break further out
    for (const w of W) w.size = w.out > .9 * top ? 'main' : w.out > .65 * top ? 'between' : 'inner';       // inner: white water that rears up again near the beach, not counted
    return W;
  },
  // When did each place of this wave turn white, and in which order?
  judge(g, outer) {
    const {S, D, FAST} = this, on = {};
    for (const x of g) if (x.n[0] > .4 * outer(x.k) && (!on[x.k] || x.a < on[x.k].t)) on[x.k] = {t: x.a, n: x.n[0], late: S.jump.some(c => x.a >= c && x.a - c < 1.5) || x.n[0] > S.far[x.k] - 8};   // late: was already white when we could first see it
    const raw = Object.fromEntries(Object.entries(on).map(([k, o]) => [k, o.t]));                 // single places are off by a second: middle one of three neighbours
    for (const k in on) { const v = [-1, 0, 1].map(d => raw[+k + d]).filter(x => x !== undefined).sort((p, q) => p - q); if (v.length === 3) on[k].t = v[1]; }
    const at = k => S.s0 + D * k + D / 2, ks = Object.keys(on).map(Number).filter(k => at(+k) < this.SHARP).sort((a, b) => a - b); if (!ks.length) return {m: 0}; let best = {s: 0}, fall = 0;
    for (const dir of [1, -1]) for (const a of ks) {                   // open shoulder: one place after the other, never 30 m at once, slower than FAST on the whole
      for (let k = a, chain = [a]; ;) {
        const m = [k + dir, k + 2 * dir].find(m => on[m]); if (m === undefined || on[m].t < on[k].t - .8 || on[m].t - on[k].t > 3.3 * Math.abs(m - k)) break;
        chain.push(k = m); const T = on[k].t - on[a].t, l = Math.abs(k - a) * D;
        if (chain.some((i, x) => chain.some((j, y) => y > x && Math.abs(j - i) > 2 && on[j].t - on[i].t < Math.abs(j - i) * D / 22))) break;
        if (l > 10 && T >= l / FAST && !on[a].late && T > best.s) best = {s: T, l, from: at(a), to: at(k)};
      }
    }
    for (const a of ks) for (const b of ks) if (b > a) { const q = ks.filter(k => k >= a && k <= b).map(k => on[k]), T = q.map(x => x.t), l = (b - a + 1) * D; if (q.length >= .7 * l / D && Math.max(...T) - Math.min(...T) <= l / FAST && !q.every(x => x.late)) fall = Math.max(fall, l); }
    const t0 = Math.min(...ks.map(k => on[k].t)), n = ks.map(k => on[k].n).sort((a, b) => b - a), late = ks.filter(k => on[k].late).length;
    return {at: S.clock ? new Date((S.clock[S.t.findIndex(u => u >= t0)] || 0) * 1000).toISOString().slice(11, 19) : null, t: +t0.toFixed(1), m: ks.length * D, out: n[Math.floor(n.length * .2)], open_s: +best.s.toFixed(1), speed: best.s ? +(best.l / best.s).toFixed(1) : null, from: best.from, to: best.to, fall_m: fall, seen: late > ks.length / 3 ? 'late' : 'whole',
      is: best.s >= 3 ? 'open' : late > ks.length / 3 ? 'unclear' : fall >= 50 ? 'closing' : 'unclear', on};
  },
  // For judging by eye: lines every 50 m along the beach and the seconds of the player, drawn over the running video. Only on this screen.
  grid(cam, h) {
    document.getElementById('grid50')?.remove(); clearInterval(this.c);
    const v = [...document.querySelectorAll('video')].find(v => v.currentSrc.startsWith('blob:')), b = v.getBoundingClientRect(), k = b.width / 1920, p = Math.atan((540 - cam.y0) / cam.f), a = cam.turn * Math.PI / 180, e = document.createElement('div');
    const px = (s, n) => { const d = s * Math.cos(a) + n * Math.sin(a), l = n * Math.cos(a) - s * Math.sin(a), z = d * Math.cos(p) + h * Math.sin(p), X = cam.f * l / z, Y = cam.f * (h * Math.cos(p) - d * Math.sin(p)) / z; return [k * (cam.x0 + X - cam.roll * Y), k * (540 + Y + cam.roll * X)]; };
    e.id = 'grid50'; e.style.cssText = `position:fixed;pointer-events:none;z-index:2147483646;overflow:hidden;left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`;
    e.innerHTML = '<b style="position:absolute;left:35%;top:28%;background:#000;color:#fff;font:bold 28px monospace"></b><svg width="100%" height="100%">' + [100, 150, 200, 250, 300, 350, 400].map(s => { const [x1, y1] = px(s, 45), [x2, y2] = px(s, 240), [x, y] = px(s, 205); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="yellow"/><text x="${x}" y="${y - 2}" fill="yellow" font-size="17">${s}</text>`; }).join('') + '</svg>';
    document.body.appendChild(e); this.c = setInterval(() => { e.firstChild.textContent = v.currentTime.toFixed(1); }, 100);
  },
  result() {
    this.stop();
    const w = this.waves(), n = z => Object.fromEntries(['open', 'closing', 'unclear'].map(k => [k, w.filter(x => x.is === k && x.size === z).length]));
    return {from: this.S.from, seconds: Math.round(this.S.t.at(-1) - this.S.t[0]), breaks: this.S.jump.length - 1, main: n('main'), between: n('between'), inner: n('inner'), waves: w.map(({on, ...x}) => x)};
  }
};
if (typeof window !== 'undefined') window.closing = closing; if (typeof module !== 'undefined') module.exports = closing;
