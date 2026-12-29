// Wave interval from a running live video, measured while watching it. Paste into the browser console of the provider's own page
// (Beachcam: press play, wait for the advert). Nothing is saved or copied: only brightness along lines, twice a second.
// start({out: [[x,y],[x,y]], mid: ...}) with lines across the waves, from outside to the beach, in pixels of a 1920 x 1080 picture, whatever the stream sends.
// Free viewing stops after four to five minutes; result() then gives, per line: seconds between waves (gap, auto) and [second, strength] of each wave.
const ARRIFANA = {out: [[1890, 560], [1150, 960]], mid: [[1300, 660], [420, 900]], south: [[900, 560], [180, 700]]};
function start(lines) {
  const v = [...document.querySelectorAll('video')].find(v => v.currentSrc.startsWith('blob:')), c = document.createElement('canvas'), N = 120;
  c.width = 960; c.height = 540;
  const g = c.getContext('2d', {willReadFrequently: true}), W = window.__w = {vt: []}, P = {};
  for (const k in lines) { const [a, b] = lines[k]; W[k] = []; P[k] = Array.from({length: N}, (_, i) => [0, 1].map(d => Math.round((a[d] + (b[d] - a[d]) * i / (N - 1)) / 2))); }
  window.__wi = setInterval(() => {
    if (v.paused || W.vt.at(-1) === +v.currentTime.toFixed(2)) return;
    g.drawImage(v, 0, 0, 960, 540);
    const d = g.getImageData(0, 0, 960, 540).data;
    const lum = ([x, y]) => { let s = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const o = ((y + j) * 960 + x + i) * 4; s += d[o] * .3 + d[o + 1] * .59 + d[o + 2] * .11; } return s / 9; };
    W.vt.push(+v.currentTime.toFixed(2));
    for (const k in P) W[k].push(P[k].map(lum));
  }, 500);
}
function result() {
  clearInterval(window.__wi);
  const W = window.__w, n = W.vt.length, out = {seconds: Math.round(W.vt[n - 1] - W.vt[0])}, med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
  const smooth = (S, r) => S.map((_, t) => { let a = 0, c = 0; for (let u = Math.max(0, t - r); u <= Math.min(S.length - 1, t + r); u++) { a += S[u]; c++; } return a / c; });
  for (const k in W) if (k !== 'vt') {
    const X = W[k], m = X[0].length, H = Array.from({length: m}, (_, i) => { const s = X.map(r => r[i]), b = smooth(s, 30); return s.map((x, t) => x - b[t]); });
    let best = null;                                             // stack along the speed at which the dark faces travel
    for (let sp = 1; sp <= 30; sp += .5) {
      const last = Math.ceil((m - 15) / sp), S = [];
      for (let t = 0; t < n - last; t++) { let a = 0, c = 0; for (let i = 5; i < m - 10; i += 2) { a += H[i][t + Math.round((i - 5) / sp)]; c++; } S.push(a / c); }
      const v = S.reduce((a, b) => a + b * b, 0) / S.length;
      if (!best || v > best.v) best = {v, S};
    }
    const S = smooth(best.S, 2), sd = Math.sqrt(S.reduce((a, b) => a + b * b, 0) / S.length), peaks = [];
    for (let t = 2; t < S.length - 2; t++) if (S[t] < -.5 * sd && S[t] <= Math.min(S[t - 1], S[t - 2], S[t + 1], S[t + 2])) {
      if (peaks.length && t - peaks.at(-1)[0] < 10) { if (S[t] < peaks.at(-1)[1]) peaks[peaks.length - 1] = [t, S[t]]; } else peaks.push([t, S[t]]);
    }
    let auto = [0, -1];
    for (let l = 10; l < 44; l++) { let a = 0; for (let t = 0; t + l < S.length; t++) a += S[t] * S[t + l]; a /= (S.length - l) * sd * sd; if (a > auto[1]) auto = [l / 2, a]; }
    out[k] = {gap: med(peaks.slice(1).map((p, i) => (p[0] - peaks[i][0]) / 2)), auto: auto[0], sure: +auto[1].toFixed(2), waves: peaks.map(p => [Math.round(p[0] / 2), +(-p[1] / sd).toFixed(1)])};
  }
  return out;
}
