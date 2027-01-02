// The forecast fitted to one person or a group. Twin of recommend.py: same rules, numbers and words (people_check.js compares them).
// person: {level, stance, board, paddle}, anything missing is what is usual for the level. day: one of D.days.
// now: clock hour, only for today: sessions with less than an hour left are out. bar(person, spot, hour): true where this person must not go.

// What the level, board and arms of a person mean. Shared with web/facts.js.
function surferRules(D) {
  const P = D.people;
  const lerp = (x, pts) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
      if (x <= x2) return y1 + (y2 - y1) * (x - x1) / (x2 - x1);
    }
    return pts[pts.length - 1][1];
  };
  const main = D.levels.includes("advanced") ? "advanced" : D.levels[D.levels.length - 1];
  // plain: nothing that differs from the usual surfer of the level, so the call of the day is the answer
  function person(p) {
    p ||= {};
    const level = Object.hasOwn(P.levels, p.level) ? p.level : main, L = P.levels[level], said = Object.hasOwn(P.boards, p.board);
    const board = said ? p.board : L.board, paddle = Object.hasOwn(P.paddle, p.paddle) ? p.paddle : L.paddle;
    const stance = p.stance === "regular" || p.stance === "goofy" ? p.stance : null;
    return {level, board, paddle, stance, said, plain: level === "beginner" ? L.learn[board] === 1 : board === L.board && paddle === L.paddle && stance === null};
  }
  // The size curve of the level, [[face, how well it suits]], moved by the board
  function sizeCurve(q, own = q.board) {
    const L = P.levels[q.level], b = P.boards[own], u = P.boards[L.board], top = x => x.big === null ? 1 : Math.min(1, x.big * L.slack / L.size[4][0]);
    const low = Math.max(L.low || 0, b.small / u.small), high = top(b) / top(u);
    return L.size.map(([x, y], n) => [n < 4 ? Math.min(x * low, L.size[4][0] * high) : x * high, y]);
  }
  // Share of the power this person has the arms for, 1 = no problem
  function arms(q, spot, face, period) {
    const L = P.levels[q.level], ok = q.level === "beginner" ? null : L.power_ok[q.paddle];
    if (ok === null) return 1;
    const load = face * face * period * (1 + L.current * P.paddle[q.paddle].current / P.paddle[L.paddle].current * (P.spots[spot].current - 1));
    return lerp(load / (ok * P.boards[q.board].dive / P.boards[L.board].dive), P.power);
  }
  const thrown = (q, spot, face) => {
    const L = P.levels[q.level];
    return P.spots[spot].hollow * (L.hollow * lerp(face, [[1.2, .6], [1.8, 1], [2.5, 2]]) + (P.boards[q.board].steep - P.boards[L.board].steep) * lerp(face, [[.8, 0], [1.3, 1], [2.5, 2]]));
  };
  const needs = (spot, face) => P.spots[spot].min_face ? lerp(face / P.spots[spot].min_face, [[.7, 0], [.95, .8], [1.1, 1]]) : 1;
  const skill = q => { const L = P.levels[q.level]; return L.skill * P.paddle[q.paddle].skill / P.paddle[L.paddle].skill * P.boards[q.board].catch / P.boards[L.board].catch; };
  const waveRate = (w, skill) => w >= 100 ? 1 / ((103 + 30 * (w % 100)) / 3600 + 10 / (Math.floor(w / 100) * skill)) : 0;      // waves an hour
  return {ROW: {beginner: 6, advanced: 7, expert: 8, intermediate: 10}, main, lerp, person, sizeCurve, arms, thrown, needs, skill, waveRate};
}

function recommend(D) {
  "use strict";
  const P = D.people, H = D.hours, {ROW, lerp, person, sizeCurve, arms, thrown, needs, skill, waveRate} = surferRules(D);
  const NAME = {fish: "a fish", shortboard: "a shortboard", hybrid: "a hybrid", longboard: "a longboard", foam: "a foam board"};
  const ids = D.spots.map(s => s.id), name = Object.fromEntries(D.spots.map(s => [s.id, s.name])), place = Object.fromEntries(ids.map((id, k) => [id, k]));

  const total = v => { let t = 0; for (const x of v) t += x; return t; };
  const one = x => {                                            // one decimal, halves to the even one like Python
    x = Number(x.toFixed(6));
    return Number((x - Math.floor(x) === .25 ? Math.floor(x) + .2 : x).toFixed(1));
  };
  const until = (day, to) => { const end = String(to).padStart(2, "0") + ":00"; return end < day.surf_light[1] ? end : day.surf_light[1]; };

  // model.fit() again, with this person's board, arms and stance
  function parts(q, spot, face, period, closing, clean, left, force = 0) {
    const B = P.spots[spot], L = P.levels[q.level], b = P.boards[q.board], u = P.boards[L.board], lv = q.level;
    const range = sizeCurve(q), size = lerp(face, range);
    const beach = Math.min(lerp(face / B.max_face[lv], P.cap), 1 - L.closing * Math.max(0, closing - P.usual) / (1 - P.usual));
    const able = arms(q, spot, face, period), steep = Math.max(0, 1 - Math.max(0, thrown(q, spot, face)));
    const soft = Math.max(0, 1 - B.hollow) * lerp(face, [[1.3, 1], [2.2, 0]]), weak = (1 + b.soft * soft) / (1 + u.soft * soft);
    const front = q.stance === null ? .5 : .5 + B.sure * ((q.stance === "goofy" ? left : 100 - left) / 100 - .5);
    const side = 1 + L.side * (2 * front - 1) * (1 + .5 * Math.min(1, B.hollow / 2)) * lerp(face, [[.6, .5], [1.4, 1]]);
    let s = 10 * B.quality[lv] * size * beach * able * steep * weak * side * needs(spot, face) * clean / 1000 * lerp(period, L.period);
    s = Math.max(0, Math.min(10, s + B.bias[lv] * Math.min(1, s / 2.5)));
    if (L.pull) s *= 1 - L.pull[force] * P.paddle[q.paddle].pull;
    return {raw: s, size, small: face < range[3][0], arms: able, steep, weak, front, side};
  }

  // [score, rating of the level] at place n of D.hours, null in a gap of the forecast and when the sea is closed for this level
  function hour(q, day, spot, n) {
    const r = day.h[spot][n], shut = day.personal.closed[spot], base = r[ROW[q.level]];
    if (r[0] === null || r[1] === null || shut && Number(shut[n]) >= (q.level === "beginner" || q.level === "intermediate" ? 1 : 2)) return null;
    if (q.plain) return [base, base];
    if (q.level === "beginner") return [base * P.levels.beginner.learn[q.board], base];
    const clean = day.personal.clean[place[spot]][n];
    if (!clean || !P.spots[spot].quality[q.level]) return [0, base];
    const sea = [spot, r[0], r[5], r[9], clean, day.personal.left[place[spot]], day.current?.[spot]?.[n]?.[2] ?? 0];
    return [Math.max(0, Math.min(10, base + (parts(q, ...sea).raw - parts(person({level: q.level}), ...sea).raw))), base];
  }
  // The current is too strong for a beginner: the hour keeps its score, but no window may contain it
  const barred = (q, day, spot, n) => q.level === "beginner" && (day.personal.pull?.[spot] || "")[n] === "1";

  // Places of the hours that count: daylight, and from now on if it is today
  function light(day) {
    const left = day.d === D.built.slice(0, 10) ? day.light.filter(h => h >= Number(D.built.slice(11, 13))) : day.light;
    return (left.length >= 2 ? left : day.light).map(h => H.indexOf(h));
  }

  // build.window(): the best two hours, stretched while it stays nearly as good, five at most. fit: per place in at, null for a gap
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

  // Points off the ranking, not off the score, when the crowd leaves few waves
  function wait(q, day, spot, n) {
    const w = day.personal.waves[place[spot]][n];
    return w === null || q.level === "beginner" ? 0 : lerp(waveRate(w, skill(q)), P.crowd_cost);
  }

  function best(who, day) {
    const q = person(who), found = (spot, a, b, to, score) => ({spot, from: H[a], to, until: until(day, to), score, reason: reason(q, day, spot, a, b)});
    if (q.plain) {
      const spot = day.picks[q.level].spots[0];
      if (!spot) return null;
      const [from, to, score] = day.best[q.level][spot];
      return found(spot, H.indexOf(from), H.indexOf(to - 1) + 1, to, score);
    }
    const at = light(day), out = [];
    for (const id of ids) {
      const w = stretch(at.map(n => { const x = barred(q, day, id, n) ? null : hour(q, day, id, n); return x && x[0]; }), at);
      if (!w) continue;
      const score = one(total(at.slice(...w).map(n => hour(q, day, id, n)[0])) / (w[1] - w[0]));
      if (score < P.levels[q.level].least) continue;
      out.push({id, a: at[w[0]], b: at[w[1] - 1] + 1, score, risky: at.slice(...w).some(n => day.current?.[id]?.[n]?.[2] === 3),
        value: score - (P.spots[id].unseen + wait(q, day, id, at[w[0] + Math.floor((w[1] - w[0]) / 2)]))});
    }
    const top = out.sort((x, y) => x.risky - y.risky || y.score - x.score || y.value - x.value)[0];      // a dangerous current last
    return top ? found(top.id, top.a, top.b, H[top.b - 1] + 1, top.score) : null;
  }

  // One area, one window for everybody: {area, from, to, until, people: [{spot, score, reason}]}. The weakest score counts most, then the average.
  // least: what everybody must get, so that two hours that suit all come before three that suit nobody quite
  function together(people, day, now, bar, least = P.group.least) {
    const G = P.group, at = light(day), Q = people.map(person), go = Q.map((_, i) => i).filter(i => best(people[i], day));
    if (!go.length) return null;
    const got = go.map(i => Object.fromEntries(ids.map(id => [id, at.map(n => { const x = hour(Q[i], day, id, n); return x && !barred(Q[i], day, id, n) && !(x[0] > 0 && bar?.(people[i], id, H[n])) ? x[0] : 0; })])));
    const areas = new Map();
    for (const id of ids) { const area = P.spots[id].area || id; areas.set(area, [...areas.get(area) || [], id]); }
    let top = null;
    for (const size of G.hours) {
      for (const [area, S] of areas) for (let a = 0; a + size <= at.length; a++) {
        if (H[at[a + size - 1]] !== H[at[a]] + size - 1 || now != null && H[at[a]] + size - now < 1) continue;
        const mean = (k, id) => { const v = got[k][id].slice(a, a + size); return Math.min(...v) > 0 ? total(v) / size : 0; };      // one bad hour rules the window out
        const each = go.map((_, k) => S.reduce((x, id) => mean(k, id) > mean(k, x) ? id : x));
        for (const who of [...S.map(id => go.map(() => id)), each]) {
          const v = who.map((id, k) => mean(k, id));
          if (v.some((x, k) => x < Math.max(least, P.levels[Q[go[k]].level].least))) continue;
          const low = Math.min(...v), cost = Math.max(...who.map(id => P.spots[id].unseen));
          const value = low + G.mean * total(v) / v.length - G.short * Math.max(0, G.want - low) - cost + (new Set(who).size === 1 ? G.same_beach : 0);
          if (!top || value > top.value + 1e-9) top = {value, area, a, size, who, v};
        }
      }
      if (top) break;
    }
    if (!top) return null;
    const {area, a, size, who, v} = top, to = H[at[a + size - 1]] + 1;
    const out = Q.map(q => ({spot: null, score: null, reason: day.picks[q.level].why || `Nothing worth it for ${NAME[q.board]} at your level today.`}));
    go.forEach((i, k) => { out[i] = {spot: who[k], score: one(v[k]), reason: reason(Q[i], day, who[k], at[a], at[a + size - 1] + 1)}; });
    return {area: name[area] || area, from: H[at[a]], to, until: until(day, to), people: out};
  }

  function score(who, day, spot, clockHour) {
    const q = person(who), n = H.indexOf(clockHour);
    if (n < 0 || day.h[spot][n][0] === null || day.h[spot][n][1] === null) return null;
    const x = hour(q, day, spot, n);
    return !x ? {score: 0, forecast: 0, personal: 0, reason: "Stay out: official warning or thunder."} : {score: one(x[0]), forecast: x[1], personal: one(x[0] - x[1]), reason: reason(q, day, spot, n, n + 1)};
  }

  // Every beach for these people, best first, also the ones not worth it (ok: false). Only the page uses it.
  // One person: the first is best(), as long as it can still be reached. A group: one window per beach, the best for those it suits; score = their average.
  function rank(people, day, now, bar) {
    const Q = people.map(person), least = Q.map(q => P.levels[q.level].least), solo = Q.length === 1, plain = solo && Q[0].plain, reach = now ?? -1;
    const beach = ({id, levels}, pull) => {                     // pull: false asks what there would be without the rule on strong currents
      const at = light(day).filter(n => H[n] + 1 > reach);
      const shut = Q.map((q, k) => at.map(n => pull && barred(q, day, id, n) || !!bar?.(people[k], id, H[n])));
      const fits = Q.map((q, k) => at.map((n, i) => { const x = levels.includes(q.level) && !shut[k][i] ? hour(q, day, id, n) : [0, 0]; return x && x[0]; }));
      const alone = fits.map(f => { const w = stretch(f, at); return w ? total(f.slice(...w)) / (w[1] - w[0]) : 0; });
      let suits = Q.map((_, i) => i).filter(i => alone[i] >= least[i]);
      if (!suits.length) suits = [alone.indexOf(Math.max(...alone))];
      const call = plain && day.best[Q[0].level][id], own = pull && call && call[1] - reach >= 1;       // the call of the day, unless it is too late for it
      let a, b, scores;
      if (own) { a = H.indexOf(Math.max(call[0], Math.floor(reach))); b = H.indexOf(call[1] - 1) + 1; scores = [levels.includes(Q[0].level) ? call[2] : 0]; }
      else {
        const w = stretch(at.map((_, i) => suits.some(k => fits[k][i] === null) ? null : total(suits.map(k => fits[k][i])) / suits.length), at);
        if (!w) return {spot: id, ok: false, score: null, from: null, to: null, until: null, scores: Q.map(() => null), good: Q.map(() => false), reasons: Q.map(() => ""), value: -99};
        a = at[w[0]]; b = at[w[1] - 1] + 1;
        scores = fits.map((f, k) => { const v = f.slice(...w); return v.includes(null) || shut[k].slice(...w).includes(true) ? 0 : one(total(v) / v.length); });
      }
      const good = scores.map((x, i) => x >= least[i]), liked = scores.filter((_, i) => good[i]), to = H[b - 1] + 1;
      const score = solo ? scores[0] : liked.length ? one(total(liked) / liked.length) : Math.max(...scores);
      const cost = P.spots[id].unseen + Math.max(...suits.map(i => wait(Q[i], day, id, a + Math.floor((b - a) / 2))));
      const first = own && id === day.picks[Q[0].level].spots[0] ? 50 : 0;              // our call stays on top as long as it can be reached
      return {spot: id, ok: liked.length > 0, score, from: H[a], to, until: until(day, to), scores, good, reasons: Q.map(q => reason(q, day, id, a, b)), value: score - cost + first};
    };
    const out = D.spots.map(s => {
      const x = beach(s, true), y = !x.ok && Q[0].level === "beginner" && solo && beach(s, false);
      return y && y.ok ? {...y, ok: false, pull: true} : x;      // only the current speaks against this beach
    }).sort((x, y) => y.ok - x.ok || y.value - x.value);
    const suited = x => x.good.filter(Boolean).length;
    if (!solo) return out.sort((x, y) => y.ok - x.ok || suited(y) - suited(x) || y.score - x.score);
    const [top, ...rest] = out;
    return [top, ...rest.sort((x, y) => y.ok - x.ok || y.score - x.score || y.value - x.value)];
  }

  // One short sentence about this person here: the size, then what matters most
  function reason(q, day, spot, a, b) {
    const rows = day.h[spot].slice(a, b), mean = k => total(rows.map(r => r[k])) / rows.length;
    const face = mean(0), per = mean(5), closing = mean(9), size = `ets of ${one(face).toFixed(1)} m`, B = P.spots[spot], lv = q.level, board = NAME[q.board];
    if (lv === "beginner") return `S${size}` + (!rows.some(r => r[6]) ? ": not a beach for beginners now." : P.levels[lv].learn[q.board] >= .9 ? ", white water where you can stand." : `, but ${board} makes learning hard: take foam.`);
    if (!B.quality[lv]) return "Not a beach for your level.";
    const sets = ((day.personal.closed[spot] || "").slice(a, b).includes("1") ? "Official orange warning, look first: s" : "S") + size;
    const clean = total(day.personal.clean[place[spot]].slice(a, b)) / (b - a), left = day.personal.left[place[spot]];
    if (!clean) return `${sets}: blown out.`;
    const x = parts(q, spot, face, per, closing, clean, left), y = parts(person({level: lv}), spot, face, per, closing, clean, left);
    const ours = q.said && Math.abs(x.size - y.size) >= .1, it = ours ? "it" : board, found = [];      // ours: the board makes the size right or wrong. found: [how much it matters, words]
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
    const word = x.size < .8 ? `${x.small ? "small" : "big"} for ${ours ? board : "you"}` : ours && x.size > y.size ? `a good size for ${board}` : "your size";
    found.sort((f, g) => g[0] - f[0]);
    return `${sets}, ${word}${found.length ? "; " + found[0][1] : ""}.`;
  }

  return {best, together, score, rank};
}
if (typeof module !== "undefined") module.exports = Object.assign(recommend, {surferRules});
