// The forecast is the same for everybody, the recommendation is not. Twin of recommend.py: same rules, same numbers, same words.
// const R = recommend(D)                 D: the page data
// R.best(person, day)                    null or {spot, from, to, until, score, reason}
// R.together(people, day)                null or {area, from, to, until, people: [{spot, score, reason}, ...]}
// R.score(person, day, spot, clockHour)  null or {score, forecast, personal, reason}
// R.rank(people, day, now)               every beach for these people, best first: [{spot, ok, score, from, to, until, scores, good, reasons}, ...]
// now (optional, clock hour as a number, only for today): leaves out sessions with less than an hour left. together() takes it too.
// bar (optional, both): (person, spot, clockHour) => true where the page knows a danger the scores don't: this person never goes there at that hour.
// person: {level, stance, board, paddle}, whatever is missing or null changes nothing. day: one of D.days. No page code, no state.
function recommend(D) {
  "use strict";
  const P = D.people, H = D.hours, ROW = {beginner: 6, advanced: 7, expert: 8, intermediate: 10}, LEARNING = ["beginner", "intermediate"];
  const NAME = {fish: "a fish", shortboard: "a shortboard", hybrid: "a hybrid", longboard: "a longboard", foam: "a foam board"};
  const SHUT = "Stay out: official warning or thunder.";
  const name = {}, place = {}, ids = D.spots.map(s => s.id);
  D.spots.forEach((s, k) => { name[s.id] = s.name; place[s.id] = k; });

  const lerp = (x, pts) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
      if (x <= x2) return y1 + (y2 - y1) * (x - x1) / (x2 - x1);
    }
    return pts[pts.length - 1][1];
  };
  const total = v => { let t = 0; for (const x of v) t += x; return t; };
  const one = x => {                                            // halves to the even one, like Python. The first rounding takes the dust off sums
    x = Number(x.toFixed(6));
    return Number((x - Math.floor(x) === .25 ? Math.floor(x) + .2 : x).toFixed(1));
  };
  const hh = h => String(h).padStart(2, "0") + ":00";
  const has = (o, k) => k != null && Object.prototype.hasOwnProperty.call(o, k);

  // Everything filled in. plain: nothing known, or only what is usual for the level, so the call of the day is the answer.
  function person(p) {
    p = p || {};
    const level = has(P.levels, p.level) ? p.level : D.levels.includes("advanced") ? "advanced" : D.levels[D.levels.length - 1];
    const L = P.levels[level], said = has(P.boards, p.board);
    const board = said ? p.board : L.board, paddle = has(P.paddle, p.paddle) ? p.paddle : L.paddle;
    const stance = p.stance === "regular" || p.stance === "goofy" ? p.stance : null;
    const plain = level === "beginner" ? L.learn[board] === 1 : board === L.board && paddle === L.paddle && stance === null;      // arms and stance hardly matter in white water
    return {level, board, paddle, stance, said, plain};
  }

  // model.fit() again, with this person's board, arms and stance. Preference rules, except beach and needs.
  function parts(q, spot, face, period, closing, clean, left, force = 0) {
    const B = P.spots[spot], L = P.levels[q.level], b = P.boards[q.board], u = P.boards[L.board], lv = q.level;
    const top = x => x.big === null ? 1 : Math.min(1, x.big * L.slack / L.size[4][0]);
    const low = Math.max(L.low || 0, b.small / u.small), high = top(b) / top(u);
    const range = L.size.map(([x, y], n) => [n < 4 ? Math.min(x * low, L.size[4][0] * high) : x * high, y]), size = lerp(face, range);
    const beach = Math.min(lerp(face / B.max_face[lv], P.cap), 1 - L.closing * Math.max(0, closing - P.usual) / (1 - P.usual));
    const ok = L.power_ok[q.paddle];
    const load = face * face * period * (1 + L.current * P.paddle[q.paddle].current / P.paddle[L.paddle].current * (B.current - 1));
    const arms = ok === null ? 1 : lerp(load / (ok * b.dive / u.dive), P.power);
    const thrown = B.hollow * (L.hollow * lerp(face, [[1.2, .6], [1.8, 1], [2.5, 2]]) + (b.steep - u.steep) * lerp(face, [[.8, 0], [1.3, 1], [2.5, 2]]));
    const steep = Math.max(0, 1 - Math.max(0, thrown));
    const soft = Math.max(0, 1 - B.hollow) * lerp(face, [[1.3, 1], [2.2, 0]]);
    const weak = (1 + b.soft * soft) / (1 + u.soft * soft);
    const front = q.stance === null ? .5 : .5 + B.sure * ((q.stance === "goofy" ? left : 100 - left) / 100 - .5);
    const side = 1 + L.side * (2 * front - 1) * (1 + .5 * Math.min(1, B.hollow / 2)) * lerp(face, [[.6, .5], [1.4, 1]]);
    const needs = B.min_face ? lerp(face / B.min_face, [[.7, 0], [.95, .8], [1.1, 1]]) : 1;
    let s = 10 * B.quality[lv] * size * beach * arms * steep * weak * side * needs * clean / 1000 * lerp(period, L.period);
    s = Math.max(0, Math.min(10, s + B.bias[lv] * Math.min(1, s / 2.5)));
    if (L.pull) s *= 1 - L.pull[force] * P.paddle[q.paddle].pull;      // model.pulled(): little with weak arms, a quarter of that with normal ones, nothing with strong ones
    return {raw: s, size, small: face < range[3][0], arms, steep, weak, front, side};
  }

  // False in a gap of the forecast and when the sea is closed for this level. No window may contain such an hour, however good the others are.
  function open(q, day, spot, n) {
    const r = day.h[spot][n], shut = day.personal.closed[spot];
    return r[0] !== null && r[1] !== null && !(shut && Number(shut[n]) >= (LEARNING.includes(q.level) ? 1 : 2));
  }

  // The current is too strong for a beginner. The hour keeps its score, but no window may contain it.
  const barred = (q, day, spot, n) => q.level === "beginner" && (day.personal.pull?.[spot] || "")[n] === "1";

  // [score, rating of the level] at place n of D.hours, or null when it is not open.
  function hour(q, day, spot, n) {
    if (!open(q, day, spot, n)) return null;
    const r = day.h[spot][n];
    const base = r[ROW[q.level]];
    if (q.plain) return [base, base];
    if (q.level === "beginner") return [base * P.levels.beginner.learn[q.board], base];
    const clean = day.personal.clean[place[spot]][n];
    if (!clean || !P.spots[spot].quality[q.level]) return [0, base];
    const flow = day.current && day.current[spot], sea = [spot, r[0], r[5], r[9], clean, day.personal.left[place[spot]], flow && flow[n] ? flow[n][2] : 0];
    return [Math.max(0, Math.min(10, base + (parts(q, ...sea).raw - parts(person({level: q.level}), ...sea).raw))), base];
  }

  // Places of the hours that count: daylight, and from now on if it is today.
  function light(day) {
    const now = Number(D.built.slice(11, 13));
    const left = day.d === D.built.slice(0, 10) ? day.light.filter(h => h >= now) : day.light;
    return (left.length >= 2 ? left : day.light).map(h => H.indexOf(h));
  }

  // build.window(): the best two hours, stretched while it stays nearly as good, five at most. fit: per place in at, null for a gap.
  function stretch(fit, at) {
    const joined = i => i >= 0 && i + 1 < at.length && fit[i] !== null && fit[i + 1] !== null && H[at[i + 1]] === H[at[i]] + 1;
    let a = -1;
    for (let i = 0; i + 1 < at.length; i++) if (joined(i) && (a < 0 || fit[i] + fit[i + 1] > fit[a] + fit[a + 1])) a = i;
    if (a < 0) return null;
    let b = a + 2;
    const core = (fit[a] + fit[a + 1]) / 2;
    while (b - a < 5) {
      const before = joined(a - 1) ? fit[a - 1] : -1, after = joined(b - 1) ? fit[b] : -1;
      if (Math.max(before, after) < .86 * core) break;
      if (before > after) a--; else b++;
    }
    return [a, b];
  }

  // Points off the ranking, not off the score, when the crowd leaves few waves.
  function wait(q, day, spot, n) {
    const w = day.personal.waves[place[spot]][n];
    if (w === null || q.level === "beginner") return 0;
    const L = P.levels[q.level];
    const skill = L.skill * P.paddle[q.paddle].skill / P.paddle[L.paddle].skill * P.boards[q.board].catch / P.boards[L.board].catch;
    return lerp(w >= 100 ? 1 / ((103 + 30 * (w % 100)) / 3600 + 10 / (Math.floor(w / 100) * skill)) : 0, P.crowd_cost);
  }

  const until = (day, to) => hh(to) < day.surf_light[1] ? hh(to) : day.surf_light[1];

  // Every beach worth it for this person: [value, spot, first place, last place + 1, score], best first.
  function all(q, day) {
    const at = light(day), out = [], risky = {};
    for (const id of ids) {
      const fit = at.map(n => { const x = barred(q, day, id, n) ? null : hour(q, day, id, n); return x && x[0]; });
      const w = stretch(fit, at);
      if (!w) continue;
      const score = one(total(fit.slice(...w)) / (w[1] - w[0]));
      if (score < P.levels[q.level].least) continue;
      const cost = P.spots[id].unseen + wait(q, day, id, at[w[0] + Math.floor((w[1] - w[0]) / 2)]);
      risky[id] = at.slice(...w).some(n => day.current?.[id]?.[n]?.[2] === 3);
      out.push([score - cost, id, at[w[0]], at[w[1] - 1] + 1, score]);
    }
    return out.sort((x, y) => risky[x[1]] - risky[y[1]] || y[4] - x[4] || y[0] - x[0]);      // a dangerous current last, then the score; a full line-up or an unseen beach only breaks ties. No drive time (Florian, 30 Dec 2026)
  }

  function best(who, day) {
    const q = person(who);
    if (q.plain) {                                              // the call of the day itself
      const spot = day.picks[q.level].spots[0];
      if (!spot) return null;
      const [from, to, score] = day.best[q.level][spot];
      return {spot, from, to, until: until(day, to), score, reason: reason(q, day, spot, H.indexOf(from), H.indexOf(to - 1) + 1)};
    }
    const found = all(q, day)[0];
    if (!found) return null;
    const [, spot, a, b, score] = found, to = H[b - 1] + 1;
    return {spot, from: H[a], to, until: until(day, to), score, reason: reason(q, day, spot, a, b)};
  }

  // One area, one window. The weakest score counts most, then the average; under 4 hurts, under the level's minimum never.
  // least: what everybody must get, 4 in the engine and on the page: two hours that suit all come before three that suit nobody quite.
  function together(people, day, now, bar, least = P.group.least) {
    const G = P.group, at = light(day), Q = people.map(person);
    const alone = people.map(p => best(p, day)), go = Q.map((_, i) => i).filter(i => alone[i]);
    if (!go.length) return null;
    const got = go.map(i => Object.fromEntries(ids.map(id => [id, at.map(n => { const x = hour(Q[i], day, id, n); return x && !barred(Q[i], day, id, n) && !(x[0] > 0 && bar?.(people[i], id, H[n])) ? x[0] : 0; })])));
    const areas = new Map();
    for (const id of ids) {
      const area = P.spots[id].area || id;
      if (!areas.has(area)) areas.set(area, []);
      areas.get(area).push(id);
    }
    let top = null;
    for (const size of G.hours) {
      for (const [area, S] of areas) for (let a = 0; a + size <= at.length; a++) {
        if (H[at[a + size - 1]] !== H[at[a]] + size - 1) continue;
        const mean = (k, id) => {                               // 0 as soon as one hour is closed, missing or unsafe for this person: the others must not make up for it
          const v = got[k][id].slice(a, a + size);
          return Math.min(...v) > 0 ? total(v) / size : 0;
        };
        const each = go.map((_, k) => S.reduce((x, id) => mean(k, id) > mean(k, x) ? id : x));
        for (const who of [...S.map(id => go.map(() => id)), each]) {
          const v = who.map((id, k) => mean(k, id));
          if (v.some((x, k) => x < Math.max(least, P.levels[Q[go[k]].level].least))) continue;
          if (now != null && who.some(id => H[at[a]] + size - arrival(id, now) < 1)) continue;
          const low = Math.min(...v), cost = Math.max(...who.map(id => P.spots[id].unseen));
          const value = low + G.mean * total(v) / v.length - G.short * Math.max(0, G.want - low) - cost + (new Set(who).size === 1 ? G.same_beach : 0);
          if (!top || value > top.value + 1e-9) top = {value, area, a, size, who, v};
        }
      }
      if (top) break;
    }
    if (!top) return null;
    const {area, a, size, who, v} = top, to = H[at[a + size - 1]] + 1;
    const out = Q.map(q => ({spot: null, score: null, reason: why(q, day)}));
    go.forEach((i, k) => { out[i] = {spot: who[k], score: one(v[k]), reason: reason(Q[i], day, who[k], at[a], at[a + size - 1] + 1)}; });
    return {area: name[area] || area, from: H[at[a]], to, until: until(day, to), people: out};
  }

  function score(who, day, spot, clockHour) {
    const q = person(who), n = H.indexOf(clockHour);
    if (n < 0 || day.h[spot][n][0] === null || day.h[spot][n][1] === null) return null;
    const x = hour(q, day, spot, n);
    return !x ? {score: 0, forecast: 0, personal: 0, reason: SHUT} : {score: one(x[0]), forecast: x[1], personal: one(x[0] - x[1]), reason: reason(q, day, spot, n, n + 1)};
  }

  const arrival = (id, now) => now;     // how long you need to get there is yours to judge: with the drive in it, the page sent surfers on the cliff away in the best hour (29 Dec 2026)

  // Every beach for these people, also the ones not worth it (ok: false). No Python twin: only the page uses it.
  // One person: the first is best(), as long as it can still be reached; the others follow by score.
  // A group: one window per beach, the best for those it suits, most surfers first; score = average of those it suits.
  function rank(people, day, now, bar) {
    const Q = people.map(person), out = [], least = Q.map(q => P.levels[q.level].least), solo = Q.length === 1;
    const lead = solo && Q[0].plain ? day.picks[Q[0].level].spots : [];
    const beach = ({id, levels}, pull) => {                     // pull: false asks what there would be without the rule on strong currents
      const reach = now == null ? -1 : arrival(id, now), at = light(day).filter(n => H[n] + 1 > reach);
      const none = {spot: id, ok: false, score: null, from: null, to: null, until: null, scores: Q.map(() => null), good: Q.map(() => false), reasons: Q.map(() => ""), value: -99};
      const shut = Q.map((q, k) => at.map(n => pull && barred(q, day, id, n) || !!bar?.(people[k], id, H[n])));
      const fits = Q.map((q, k) => at.map((n, i) => { const x = levels.includes(q.level) && !shut[k][i] ? hour(q, day, id, n) : [0, 0]; return x && x[0]; }));
      const alone = fits.map(f => { const w = stretch(f, at); return w ? total(f.slice(...w)) / (w[1] - w[0]) : 0; });
      let suits = Q.map((_, i) => i).filter(i => alone[i] >= least[i]);
      if (!suits.length) suits = [alone.indexOf(Math.max(...alone))];
      const call = solo && Q[0].plain && day.best[Q[0].level][id], own = pull && call && call[1] - reach >= 1;       // the call of the day, unless it is too late for it
      let a, b, scores;
      if (own) { a = H.indexOf(Math.max(call[0], Math.floor(reach))); b = H.indexOf(call[1] - 1) + 1; scores = [levels.includes(Q[0].level) ? call[2] : 0]; }
      else {
        const place = stretch(at.map((_, i) => suits.some(k => fits[k][i] === null) ? null : total(suits.map(k => fits[k][i])) / suits.length), at);
        if (!place) return none;
        a = at[place[0]]; b = at[place[1] - 1] + 1;
        scores = fits.map((f, k) => { const v = f.slice(...place); return v.includes(null) || shut[k].slice(...place).includes(true) ? 0 : one(total(v) / v.length); });
      }
      const good = scores.map((x, i) => x >= least[i]), liked = scores.filter((_, i) => good[i]);
      const score = solo ? scores[0] : liked.length ? one(total(liked) / liked.length) : Math.max(...scores);
      const cost = P.spots[id].unseen + Math.max(...suits.map(i => wait(Q[i], day, id, a + Math.floor((b - a) / 2))));
      const first = own && id === lead[0] ? 50 : 0;              // our call stays on top as long as it can be reached. Then every beach starts equal
      return {spot: id, ok: liked.length > 0, score, from: H[a], to: H[b - 1] + 1, until: until(day, H[b - 1] + 1), scores, good, reasons: Q.map(q => reason(q, day, id, a, b)), value: score - cost + first};
    };
    for (const s of D.spots) {
      const x = beach(s, true), y = !x.ok && Q[0].level === "beginner" && solo && beach(s, false);
      out.push(y && y.ok ? {...y, ok: false, pull: true} : x);   // only the current speaks against this beach: say so
    }
    const suited = x => x.good.filter(Boolean).length;
    out.sort((x, y) => y.ok - x.ok || y.value - x.value);
    const [top, ...rest] = out;                                 // the pick stays on top, what it costs to get there decides only that
    if (!solo) return out.sort((x, y) => y.ok - x.ok || suited(y) - suited(x) || y.score - x.score);
    return [top, ...rest.sort((x, y) => y.ok - x.ok || y.score - x.score || y.value - x.value)];
  }

  // ---------- words ----------
  const why = (q, day) => day.picks[q.level].why || `Nothing worth it for ${NAME[q.board]} at your level today.`;

  // One short sentence about this person here: the size, then what matters most.
  function reason(q, day, spot, a, b) {
    const rows = day.h[spot].slice(a, b), mean = k => total(rows.map(r => r[k])) / rows.length;
    const face = mean(0), per = mean(5), closing = mean(9), size = `ets of ${one(face).toFixed(1)} m`, B = P.spots[spot], lv = q.level;
    let sets = "S" + size;
    if (lv === "beginner") {
      if (!rows.some(r => r[6])) return `${sets}: not a beach for beginners now.`;
      return `${sets}, ` + (P.levels[lv].learn[q.board] >= .9 ? "white water where you can stand." : `but ${NAME[q.board]} makes learning hard: take foam.`);
    }
    if (!B.quality[lv]) return "Not a beach for your level.";
    if ((day.personal.closed[spot] || "").slice(a, b).includes("1")) sets = "Official orange warning, look first: s" + size;      // closed for beginners, open for the others: not without a word
    const clean = total(day.personal.clean[place[spot]].slice(a, b)) / (b - a), left = day.personal.left[place[spot]];
    if (!clean) return `${sets}: blown out.`;
    const x = parts(q, spot, face, per, closing, clean, left), y = parts(person({level: lv}), spot, face, per, closing, clean, left);
    const ours = q.said && Math.abs(x.size - y.size) >= .1;     // the board is what makes the size right or wrong
    const board = NAME[q.board], it = ours ? "it" : board, found = [];                    // [how much it matters, words]
    if (q.stance && Math.abs(2 * x.front - 1) >= .15) {
      const share = left >= 50 ? left : 100 - left;
      found.push([Math.abs(x.side - 1), `${share >= 95 ? "only" : share >= 65 ? "mostly" : "more"} ${left >= 50 ? "lefts" : "rights"}, ${x.front > .5 ? "front" : "back"} side for you`]);
    }
    if (q.said) {
      const gain = x.weak / y.weak - 1, risk = y.steep ? 1 - x.steep / y.steep : 0;
      if (Math.abs(gain) >= .03) found.push([Math.abs(gain), `${gain > 0 ? "soft enough for" : "too soft for"} ${it}`]);
      if (Math.abs(risk) >= .08) found.push([Math.abs(risk), `steep, ${risk > 0 ? "hard on" : "good for"} ${it}`]);
    }
    if (x.arms < .9) found.push([1 - x.arms, "a lot of power and paddling for you"]);
    else if (y.arms < .9) found.push([1 - y.arms, "powerful, and you have the arms for it"]);
    const word = x.size >= .8 ? (ours && x.size > y.size ? `a good size for ${board}` : "your size")
      : `${x.small ? "small" : "big"} for ${ours ? board : "you"}`;
    found.sort((f, g) => g[0] - f[0]);
    return `${sets}, ${word}${found.length ? "; " + found[0][1] : ""}.`;
  }

  return {best, together, score, rank};
}
if (typeof module !== "undefined") module.exports = recommend;
