// How fast does the breaking point run along the beach? Fixed camera, running video (research/close_outs_live.md). Nothing is stored but numbers.
// closing.start(CAMERA, height above the water in m) while the video runs, closing.result() after four minutes.
// Every pixel is put on the water: camera height h, horizon row y0 and focal length f of the 1920 x 1080 picture. d = metres along the view, l = metres to the right.
// Arrifana looks south along the beach: d runs along the waves, l out to sea.
window.closing = {
  ARRIFANA: {y0: 306, f: 2107, x0: 960, d: [110, 430], l: [-140, 120]},
  start(cam, h) {
    const v = [...document.querySelectorAll('video')].find(v => v.currentSrc.startsWith('blob:')), c = document.createElement('canvas'), W = 960, H = 540;
    c.width = W; c.height = H;
    const g = c.getContext('2d', {willReadFrequently: true}), P = [], BIN = 10, nb = Math.ceil((cam.d[1] - cam.d[0]) / BIN);
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      const t = Math.atan((2 * y - cam.y0) / cam.f); if (t <= .02) continue;
      const d = h / Math.tan(t), l = (2 * x - cam.x0) / cam.f * d / Math.cos(t);
      if (d > cam.d[0] && d < cam.d[1] && l > cam.l[0] && l < cam.l[1]) P.push([(y * W + x) * 4, Math.floor((d - cam.d[0]) / BIN), l]);
    }
    const S = this.S = {cam, nb, BIN, t: [], front: [], from: new Date().toTimeString().slice(0, 8), n: P.length}; let old = null;
    clearInterval(this.i);
    this.i = setInterval(() => {
      if (v.paused || S.t.at(-1) === +v.currentTime.toFixed(2)) return;
      g.drawImage(v, 0, 0, W, H);
      const px = g.getImageData(0, 0, W, H).data, lum = new Float32Array(P.length);
      let sum = 0; for (let i = 0; i < P.length; i++) { const o = P[i][0]; lum[i] = px[o] * .3 + px[o + 1] * .59 + px[o + 2] * .11; sum += lum[i]; }
      const mean = sum / P.length;
      if (old) {                                                 // freshly white: clearly brighter than half a second ago and than the water around
        const hit = Array.from({length: nb}, () => []);
        for (let i = 0; i < P.length; i++) if (lum[i] - old[i] > .22 * mean && lum[i] > 1.18 * mean) hit[P[i][1]].push(P[i][2]);
        S.front.push(hit.map(a => a.length < 4 ? null : Math.round(a.sort((x, y) => y - x)[Math.floor(a.length * .15)])));      // how far out the new white water lies
        S.t.push(+v.currentTime.toFixed(2));
      }
      old = lum;
    }, 500);
    return S.n + ' points on the water';
  },
  // Moments at which a stretch of 10 m starts to break: new white water at least 12 m further out than in the seconds before.
  onsets() {
    const {front, nb} = this.S, out = [];
    for (let b = 0; b < nb; b++) { let last = -999, at = -99; front.forEach((f, k) => { const l = f[b]; if (l == null) return; const was = last - (k - at) * 2.5; if (l > was + 12 && k - at > 3 || at < 0) out.push([k, b, l]); last = l; at = k; }); }
    return out.sort((a, b) => a[0] - b[0]);
  },
  result() {
    clearInterval(this.i);
    const {t, BIN, cam} = this.S, O = this.onsets(), used = new Set(), waves = [];
    O.forEach((o, i) => { if (used.has(i)) return; const g = [o]; used.add(i); let grew = true;      // neighbours that start within 1.5 s belong to the same wave
      while (grew) { grew = false; O.forEach((p, j) => { if (!used.has(j) && g.some(q => Math.abs(q[1] - p[1]) <= 2 && Math.abs(q[0] - p[0]) <= 3 && Math.abs(q[2] - p[2]) < 30)) { g.push(p); used.add(j); grew = true; } }); }
      if (g.length >= 3) waves.push(g); });
    return {from: this.S.from, seconds: Math.round(t.at(-1) - t[0]), waves: waves.map(g => {
      const k = g.map(q => q[0]), b = g.map(q => q[1]), len = (Math.max(...b) - Math.min(...b) + 1) * BIN, dur = (Math.max(...k) - Math.min(...k)) / 2;
      let burst = 0; for (const s of k) { const w = g.filter(q => q[0] >= s && q[0] <= s + 2).map(q => q[1]); burst = Math.max(burst, new Set(w).size * BIN); }
      const mb = b.reduce((x, y) => x + y) / b.length, mk = k.reduce((x, y) => x + y) / k.length, sxy = g.reduce((s, q) => s + (q[0] - mk) * (q[1] - mb), 0), sxx = g.reduce((s, q) => s + (q[0] - mk) ** 2, 0);
      return {at: Math.round(Math.min(...k) / 2), m: len, s: dur, speed: dur ? +(len / dur).toFixed(0) : null, in1s: burst, towards: sxx ? (sxy / sxx < 0 ? 'camera' : 'away') : '-', out: Math.round(g.reduce((s, q) => s + q[2], 0) / g.length), d: cam.d[0] + Math.round(mb * BIN)};
    })};
  }
};
