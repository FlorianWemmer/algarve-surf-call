// The few facts a surfer needs, in words anybody understands. Only words and judgement: no forecast is made or changed here.
// const F = surfFacts(D)                      D: the page data. No page code, no state, D is never changed
// F.at(day, h, spot, person)                  one beach, one hour. h: place in D.hours. {ok, stop, size, sets, direction, ...} or {ok: false, why}
// F.row(day, spot, person, win)               the short set for one line of the list, or null. win: {from, to, until} in clock hours, to is exclusive
// F.verdict(day, spot, person, win, score)    {word, why, caution, limits, confidence: {word, note}}
// F.before(day, h, spot, person, win)         [{icon, title, text, tone, href?}], the most dangerous first
// F.level(id) F.stance(id) F.board(id) F.paddleFitness(id) F.ask(id)      words for the setup
// F.danger(day, h, spot, person)              true where the current or, for beginners, the wind is a danger to this person: the same rule as the tones of F.at, without its words
// F.sizeWord(spot, person, m)                 {side: small / right / big, text: "a bit big for you"}
// F.size(m) F.compass(degrees) F.windWord(kmh) F.range(day, h, spot, person, score)      the last one: smallest and biggest sets in m that are worth it
// person: {level, stance, board, paddle} or null, as in engine/recommend.js
//
// tone    good: suits this person   ok: fine   care: think twice   danger: a real hazard for this person   null: plain information, no judgement
// left and right of the CURRENT and of PLACES: seen from the sand, looking out to sea.
// left and right of WAVES: as the surfer rides, looking at the beach. A left runs to the right for somebody on the sand.
//
// One hour: the list, the sentence under the score and the facts all speak about the hour the page of the beach opens with, opening(). What is worse at another hour of the session names that hour.
// One word per thing, the same on the whole page and in the beach guide (spots.json): wave size (the bigger waves), set, close-outs (explained every time: break all at once), current (never "rip"),
// land wind / sea wind / side wind, smooth / bumpy / messy, weak or light / medium / strong, low / mid / high tide, "Could be 3 to 15" for every range, "unsure" for an early forecast.
//
// What the words stand on (research/wording.md, sets.md, close_outs.md, currents.md, crowds.md):
//   size       the bigger waves of a set. On 8 days in 10 the real size lies within D.at_beach times ours
//   sets       average wait. Single waits run from a fifth to twice of it, so the calm can fool people: before() says so
//   shape      the chance that the whole beach closes out, our weakest forecast: words only, never numbers
//   current    never measured here, good to a factor of 1.5: words only
//   crowd      a word, never a number (Florian, 29 Dec 2026)
//   tide, wind D.spots[].tide (spots.json) says which tide a beach likes and makes the wind exact. Without it: no tide judgement, wind estimated
//   sets, current, crowd, paddle, waves: only for the first 7 days. After that null, because we don't know
// Checked by  node engine/facts_check.js
function surfFacts(D) {
  "use strict";
  const P = D.people, H = D.hours, ROW = {beginner: 6, advanced: 7, expert: 8, intermediate: 10};      // build.cell()
  const spots = {}, place = {};
  D.spots.forEach((s, k) => { spots[s.id] = s; place[s.id] = k; });
  const main = D.levels.includes("advanced") ? "advanced" : D.levels[D.levels.length - 1];      // trip.main_level(): day.session is worked out for this one

  // Same numbers as in engine/: facts_check.js compares them with the source
  const LEARN = [[.22, 0], [.4, .75], [.5, 1], [.8, 1], [1, .6], [1.25, .15], [1.4, 0]];          // model.SIZE["beginner"]
  const SPEED = {beginner: .6, intermediate: .75, advanced: .85, expert: 1.1};                                      // session.SPEED, m/s

  const BODY = [[.25, "flat"], [.5, "ankle to knee high"], [.75, "knee to waist high"], [1, "waist to chest high"], [1.3, "chest high"], [1.6, "shoulder to head high"],
    [2, "just above head high"], [2.5, "above head high"], [3.2, "well above head high"], [99, "twice head high or more"]];      // the limits of build.BODY
  const WAY = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

  // ---------- small tools ----------
  const lerp = (x, pts) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (x <= b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    }
    return pts[pts.length - 1][1];
  };
  const mean = v => v.reduce((a, b) => a + b, 0) / v.length;
  const has = (o, k) => k != null && Object.prototype.hasOwnProperty.call(o, k);
  const cap = s => s && s[0].toUpperCase() + s.slice(1);
  const m1 = x => x.toFixed(1);
  const five = n => n < 10 ? Math.round(n) : 5 * Math.round(n / 5);
  const p2 = n => String(n).padStart(2, "0");
  const clock = min => p2(Math.floor(min / 60) % 24) + ":" + p2(min % 60);
  const minutes = t => 60 * Number(t.slice(0, 2)) + Number(t.slice(3, 5));
  const size = m => BODY.find(b => m < b[0])[1];
  const compass = d => WAY[Math.round(d / 45) % 8];
  const windWord = v => v < 6 ? "hardly any" : v < 14 ? "light" : v < 24 ? "medium" : "strong";
  const covered = r => r[0] != null && r[1] != null;
  const fact = (key, icon, label, value, note, tone) => ({key, icon, label, value, note, tone});

  function person(p) {                                          // as in recommend.js: what is missing is what is usual for the level
    p = p || {};
    const level = has(P.levels, p.level) ? p.level : main, L = P.levels[level];
    return {level, board: has(P.boards, p.board) ? p.board : L.board, paddle: has(P.paddle, p.paddle) ? p.paddle : L.paddle,
      stance: p.stance === "regular" || p.stance === "goofy" ? p.stance : null};
  }

  // ---------- what one number means for one person ----------
  // [[face, how well it suits]]: the size curve of the level, moved by the board as in recommend.js
  function curve(q, own = q.board) {
    if (q.level === "beginner") return LEARN;
    const L = P.levels[q.level], b = P.boards[own], u = P.boards[L.board];
    const top = x => x.big === null ? 1 : Math.min(1, x.big * L.slack / L.size[4][0]);
    const low = Math.max(L.low || 0, b.small / u.small), high = top(b) / top(u);
    return L.size.map(([x, y], n) => [n < 4 ? Math.min(x * low, L.size[4][0] * high) : x * high, y]);
  }
  // {fit 0-1, side: small / right / big, over: more than the beach holds at this level}. For the size as it is shown: 0.93 m is "0.9 m" and gets the word of 0.9
  function sizeFor(q, id, m) {
    const face = Number(m1(m)), c = curve(q), fit = lerp(face, c), best = c.filter(p => p[1] === 1), max = (P.spots[id].max_face || {})[q.level];
    return {fit, side: fit >= .799 ? "right" : face < best[0][0] ? "small" : "big", over: max && face / max >= 1.1};
  }
  // The one word for a size, everywhere on the page: the level decides, and only then what this beach needs or holds. {side, text}
  function sizeWord(q, id, m) {
    const s = sizeFor(q, id, m), B = P.spots[id], needs = B.min_face ? lerp(m / B.min_face, [[.7, 0], [.95, .8], [1.1, 1]]) : 1;
    if (q.level === "beginner") return {side: s.side, text: {small: s.fit >= .35 ? "tiny but fine for learning" : "too small to learn", right: "a good size to learn", big: "big for a beginner"}[s.side]};
    const some = s.fit >= .35 ? "a bit" : "too";
    if (s.side === "big") return {side: "big", text: `${some} big for you`};
    if (needs < .9) return {side: "small", text: `${needs < .8 ? "too" : "a bit"} small for this beach`};
    return s.side === "small" ? {side: "small", text: `${some} small for you`} : s.over ? {side: "big", text: "a bit big for this beach"} : {side: "right", text: "a good size for you"};
  }
  // "1.1 to 2.4 m": where the sets lie on 8 days in 10. day.range comes with the second size model
  const likely = (day, id, N) => [0, 1].map(k => m1(mean(N.map(n => day.range && day.range[id][n] ? day.range[id][n][k] : day.h[id][n][0] * D.at_beach[k])))).join(" to ") + " m";
  // share of the power this person has the arms for, 1 = no problem
  function armsFor(q, id, face, period) {
    const L = P.levels[q.level];
    if (q.level === "beginner" || L.power_ok[q.paddle] === null) return 1;
    const load = face * face * period * (1 + L.current * P.paddle[q.paddle].current / P.paddle[L.paddle].current * (P.spots[id].current - 1));
    return lerp(load / (L.power_ok[q.paddle] * P.boards[q.board].dive / P.boards[L.board].dive), P.power);
  }
  // [smallest, biggest] sets with which these hours stay worth it, everything else as forecast: model.works() for every beach and person.
  // Without a session (no score) with good wind and tide instead. null when no size does
  function range(q, id, period, face, score) {
    const c = curve(q), S = P.spots[id], least = P.levels[q.level].least, beginner = q.level === "beginner", ok = [];
    const worth = m => lerp(m, c) * (beginner ? 1 : lerp(m / S.max_face[q.level], P.cap) * armsFor(q, id, m, period)) * (S.min_face ? lerp(m / S.min_face, [[.7, 0], [.95, .8], [1.1, 1]]) : 1);
    const best = score >= least && worth(face) ? score / worth(face) : 8;
    for (let m = .2; m < 7; m += .05) if (best * worth(m) >= least) ok.push(m);
    return ok.length > 4 ? [ok[0], ok[ok.length - 1]] : null;
  }

  // ---------- wind and tide ----------
  const ONSHORE = [[0, .97], [6, .92], [11, .74], [16, .5], [22, .28], [30, .1], [40, .03]], ACROSS = [[0, .97], [8, .94], [14, .8], [20, .62], [28, .4], [38, .2], [50, .08]],
    OFFSHORE = [[0, .97], [5, 1], [22, 1], [32, .82], [42, .55], [55, .25]];                      // model.wind_score()
  const force = r => .7 * r[1] + .3 * Math.max(r[1], .75 * r[2]);
  // How clean the wind leaves the waves, 0-1. personal.clean is wind x tide: with the tide taken out it is exactly the wind score of the model.
  // Without "tide" in D.spots, and when the sea is closed (clean = 0), an estimate from speed and side, too low where cliffs shelter the beach
  function surface(day, id, n) {
    const r = day.h[id][n], both = day.personal.clean[place[id]][n] / 1000, t = spots[id].tide && tideAt(day, n);
    return t && both ? Math.min(1, both / tideFit(id, t.part)) : Math.max(lerp(force(r), {n: ONSHORE, c: ACROSS, x: OFFSHORE}[r[4]]), both);
  }
  const WIND = {n: ["onshore", "sea wind", "from the sea"], c: ["crossshore", "side wind", "along the beach"], x: ["offshore", "land wind", "from the land"]};      // icon, name, where it blows
  const gusty = r => r[2] >= 18 && r[2] >= 1.5 * r[1], carries = r => r[4] === "x" && r[1] >= 25, tugs = r => r[4] === "x" && !carries(r) && (r[1] >= 20 || r[2] >= 35);      // carries: takes a beginner out to sea. tugs: not yet, but the gusts do
  const texture = s => s > .85 ? "smooth" : s > .7 ? "mostly smooth" : s > .45 ? "bumpy" : s > .2 ? "messy" : "ruined";

  // every high and low around this day: [minutes from midnight, metres above mean sea level, kind]
  function turns(day) {
    const k = D.days.findIndex(d => d.d === day.d), out = [];
    for (const step of [-1, 0, 1]) for (const [t, z, kind] of (D.days[k + step] || {}).tides || []) out.push([1440 * step + minutes(t), (z - 2.38) / .95, kind]);      // tide.table() backwards
    return out;
  }
  // {part 0 low to 1 high, up, at: turn within half an hour of this hour or null, next}
  function tideAt(day, n) {
    const now = 60 * H[n], T = turns(day), near = kind => T.filter(t => t[2] === kind).sort((a, b) => Math.abs(a[0] - now) - Math.abs(b[0] - now))[0];
    const lo = near("low"), hi = near("high"), next = T.find(t => t[0] > now) || null;
    if (!lo || !hi) return null;
    const part = Math.max(0, Math.min(1, (day.sea[n] - lo[1]) / (hi[1] - lo[1])));
    const last = T.filter(t => t[0] <= now).pop();
    return {part, up: next ? next[2] === "high" : last[2] === "low", at: T.find(t => Math.abs(t[0] - now) <= 30) || null, next};
  }
  const stage = part => part < .25 ? "low" : part > .75 ? "high" : "mid", tideWord = t => t.at ? t.at[2] : stage(t.part);
  // How well this stage of the tide suits the beach, 0-1, as in model.fit(). Needs "tide" of spots.json in D.spots, else null
  const tideFit = (id, part) => spots[id].tide ? lerp(part, [[.1, spots[id].tide[0]], [.5, spots[id].tide[1]], [.9, spots[id].tide[2]]]) : null;
  function likes(id) {
    if (!spots[id].tide) return null;
    const good = ["low", "mid", "high"].filter((_, k) => spots[id].tide[k] >= .85);
    return good.length === 3 ? "any tide" : good.length === 2 ? `${good[0]} to ${good[1]} tide` : `${good[0]} tide`;
  }

  // ---------- current ----------
  const OUT = {"left end": "at the left end", "right end": "at the right end", "both ends": "at both ends", "middle channels": "through gaps in the middle"};
  const FORCE = ["weak", "medium", "strong", "dangerous"];      // for somebody on a board: under .5, .5 to .9, .9 to 1.3, from 1.3 m/s (currents.HOLD, 30 Dec 2026)
  const LEARNER = 1;                                            // from here too strong for somebody learning (currents.LEARN): they read it one word louder
  const felt = (q, force) => q.level === "beginner" && force >= LEARNER ? Math.min(3, force + 1) : force;
  function flow(day, id, n) {                                   // {force 0-3, side: left / right / null, out: where it leaves the beach or null}
    const c = day.current && day.current[id][n];
    return c ? {force: c[2], side: Math.abs(c[0]) < .2 ? null : c[0] > 0 ? "right" : "left", out: c[1] < .1 ? null : OUT[c[3]] || null, along: Math.abs(c[0])} : null;
  }
  // Does it push towards rocks the map shows on that side?
  function onRocks(id, along) {
    const {no: zones = [], box = [0, 0]} = (D.maps || {})[id] || {};
    return Math.abs(along) >= .3 && zones.some(z => /rock|reef|boulder|cliff/i.test(z.n) && Math.abs(z.p[0]) > 60 && z.p[0] > box[0] && z.p[0] < box[1] && z.p[0] > 0 === along > 0);
  }
  const strength = (day, id, n) => (flow(day, id, n) || {force: -1}).force;
  // The hour of N with the strongest current: n itself unless another one is really stronger
  const hardest = (day, id, N, n) => N.reduce((a, k) => strength(day, id, k) > strength(day, id, a) ? k : a, n);

  // ---------- left and right ----------
  // {way: left / right / both, value, front: true / false / null for this person} or null when nobody has described the beach
  function sides(day, q, id) {
    const S = P.spots[id], left = day.personal.left[place[id]], most = left >= 50 ? "left" : "right", share = Math.max(left, 100 - left);
    if (!S.sources) return null;
    const clear = S.sure >= .8 && share >= 95 ? "Only" : S.sure >= .5 && share >= 65 ? "Mostly" : null;
    // Somebody who can't ride every peak here: the sides of the peaks on the map that suit this level
    const peaks = q.level === "intermediate" && ((D.maps || {})[id] || {}).peaks || [], mine = peaks.filter(p => p.lv <= 1), to = [...new Set(mine.map(p => p.d[0]))];
    if (mine.length && mine.length < peaks.length && to.length === 1 && to[0] !== "B") { const way = to[0] === "L" ? "left" : "right"; return {way, value: `Mostly ${way}`, front: q.stance ? (q.stance === "goofy") === (way === "left") : null}; }
    const front = q.stance && clear ? (q.stance === "goofy") === (most === "left") : null;
    return clear ? {way: most, value: `${clear} ${most}`, front} : {way: "both", value: "Both", front: null};
  }
  // where on the beach this side breaks, without the parts a guide would not send you to: "the middle or the south end"
  function where(id, side) {
    const parts = P.spots[id].parts, good = parts.filter(([a, what]) => (what.startsWith("both") || new RegExp(`^(mostly |longer )?${side}`).test(what)) && !/rock|wedge|heavy|rare|easterly/.test(what) && !a.startsWith("on "));
    return (good.length > 1 ? good.filter(([a]) => a !== "rest") : good).slice(0, 2).map(([a]) => a === "whole beach" ? "anywhere" : /^(rest|sand)$/.test(a) ? `away from the ${parts[0][0]}` : a.startsWith("at ") ? a : `the ${a}`).join(" or ");
  }

  // ---------- who has to stay out ----------
  // {title, text, tone} when this person has nothing to look for here at this hour, or null
  function stop(q, day, id, n) {
    const r = day.h[id][n], shut = Number((day.personal.closed[id] || "")[n] || 0), waves = `Waves of ${m1(r[0])} m`;
    if (shut >= 2) return {title: "Stay out of the water", text: "Official red warning or thunderstorm at this hour.", tone: "danger"};
    if (q.level === "beginner") {
      if (shut) return {title: "Stay out of the water", text: "Official warning for dangerous waves: not a day to learn.", tone: "danger"};
      if (!spots[id].levels.includes("beginner")) return {title: "Not a beach for beginners", text: "Rocks, currents or a difficult way in, even when the waves are small.", tone: "danger"};
      if (r[6] === 0 && r[0] >= .3) return {title: "Too big for beginners", text: `${waves}: stay on the sand.`, tone: "danger"};
      if (carries(r)) return {title: "Wind blows out to sea", text: `${r[1]} km/h from the land push you away from the beach.`, tone: "danger"};      // also when it is flat: a board drifts out all the same (Mareta, 4 Jan 2027)
      if (r[6] === 0) return {title: "Too flat to learn", text: "The waves are too weak to push a board.", tone: null};
      return null;
    }
    if (shut && q.level === "intermediate") return {title: "Stay out of the water", text: "Official warning for dangerous waves: not a day for your level.", tone: "danger"};
    if (q.level === "intermediate" && spots[id].levels.includes("advanced") && !spots[id].levels.includes(q.level)) return {title: "Not for intermediates", text: "Rocks, steep waves or a difficult way in. For advanced surfers.", tone: "danger"};
    if (!spots[id].levels.includes(q.level)) return spots[id].levels.includes("expert") ? {title: "Experts only", text: "The waves break right next to rocks.", tone: "danger"}
      : {title: "Too easy for you", text: "Nearly always small, soft waves.", tone: null};
    const usual = curve(q, P.levels[q.level].board), much = r[0] > usual[4][0] && lerp(r[0], usual) < .1, s = sizeFor(q, id, r[0]);
    if (much || r[0] / P.spots[id].max_face[q.level] >= 1.2) return {title: "Too big for you here", text: `${waves} are ${much ? "too much for your level" : "too much for this beach"}.`, tone: "danger"};
    return s.side === "big" && s.fit < .1 ? {title: "Too big for your board", text: `${waves} need a different board.`, tone: "care"} : null;
  }

  // One word per number at every beach. When a beach "feels full" is only our guess (research/crowds.md), so it can't decide the word
  const CROWD = ["Quiet", "Medium", "Busy", "Crowded"], packed = c => { const n = five(c[0]); return n <= 5 ? 0 : n <= 15 ? 1 : n < 40 ? 2 : 3; };

  // ---------- the facts ----------
  const FACTS = {
    size(q, day, id, n) {
      const r = day.h[id][n], face = r[0], w = sizeWord(q, id, face), body = cap(size(face)), rh = day.rhythm && day.rhythm[id][n], beginner = q.level === "beginner";
      const out = stop(q, day, id, n), value = m1(face) + " m", make = (note, tone) => fact("size", "wave", "Wave size", value, note, tone);
      if (face < .25) return make("Flat: nothing to ride", null);
      if (out && (/^Too big/.test(out.title) || beginner && w.side === "big")) return make(`${body}. ${beginner ? "Too big for beginners" : out.title}`, /^(beginner|intermediate)$/.test(q.level) ? out.tone : "care");      // red is a hazard: for advanced surfers a wave that is too big is a wrong choice, not one
      if (out && out.tone === "danger") return make(body, null);
      if (beginner) return make(`${body}. ${cap(w.text)}${w.side === "big" ? ": only with an instructor" : ""}`, {small: /^too/.test(w.text) ? null : "ok", right: "good", big: "care"}[w.side]);
      const most = rh && rh[6] > face + .1 ? `The biggest each hour: about ${m1(rh[6])} m` : `Could be ${likely(day, id, [n])}`;
      return w.side === "right" ? make(`${body}. ${most}`, "good") : make(`${body}. ${cap(w.text)}`, w.side === "big" ? "care" : /^a bit/.test(w.text) ? "ok" : null);
    },
    sets(q, day, id, n) {
      const rh = day.rhythm && day.rhythm[id][n], face = day.h[id][n][0];
      if (!rh || face < .25) return null;
      return fact("sets", "sets", "Sets", `Every ${Math.round(rh[0])} min`, q.level === "beginner" || face < .6 ? "A set is 2 to 4 bigger waves in a row. Then it is calmer"
        : `A set is 2 to 4 waves of ${m1(face)} m in a row. ${rh[4] ? `Between sets: ${m1(rh[4])} m` : "Little in between"}`, null);
    },
    direction(q, day, id, n) {
      const s = sides(day, q, id), S = P.spots[id];
      if (!s || day.h[id][n][0] < .25) return null;
      const make = (note, tone) => fact("direction", s.way, "Left or right", s.value, note, tone);
      if (q.level === "beginner" && !stop(q, day, id, n)) return make("Not important yet: in white water you ride straight to the beach", null);
      if (s.front !== null) return make(s.front ? "You ride facing the wave, which is easier" : "You ride with your back to the wave, which is harder", s.front ? "good" : "ok");
      if (s.way !== "both") return make(`Surfers ride to their ${s.way}. Seen from the sand: to the ${s.way === "left" ? "right" : "left"}`, null);
      const side = q.stance === "goofy" ? "left" : "right", spot = q.stance && where(id, side);
      if (q.stance) return make(`When you ride to your ${side}, you face the wave`, null);
      return make(S.parts.slice(0, 2).some(p => !p[1].startsWith("both")) ? S.parts.slice(0, 2).map(([a, b]) => `${cap(a)}: ${b.split(",")[0].replace("left wedge", "steep left").replace("rare right", "right, but rarely")}`).join(". ") : "You can ride to both sides", null);
    },
    shape(q, day, id, n) {
      const r = day.h[id][n], feel = day.feel && day.feel[id][n], beginner = q.level === "beginner" && !stop(q, day, id, n);
      if (r[0] < .25) return null;
      const make = (icon, value, note, tone) => fact("shape", icon, "Close-outs", value, note, tone);
      if (spots[id].closes === null) return make("peel", "Rare", "Waves rarely break all at once here, because the rock shapes them", "ok");
      if (r[9] >= .6) return make("closeout", "Most waves", beginner ? "Most break all at once: stay in the white water near the sand" : "Most break all at once along the beach: hardly anything to ride", "care");
      if (r[9] >= .35) return make("closeout", "Some waves", beginner ? "These break all at once: stay in the white water near the sand" : "These break all at once: choose waves that break from one side", "care");
      if (feel && feel[3]) return make("closeout", "Possible at low tide", "A wave can then break all at once, with nothing to ride", beginner ? "ok" : "care");
      if (beginner) return make("peel", "Few", "Few waves should break all at once", "ok");
      return r[9] >= .15 ? make("peel", "Only the biggest", "These can break all at once. The others should give you a ride", "ok") : make("peel", "Few", "Few waves should break all at once, with nothing to ride", "ok");
    },
    power(q, day, id, n) {
      const feel = day.feel && day.feel[id][n], r = day.h[id][n];
      if (!feel || r[0] < .25) return null;
      const k = feel[1], arms = armsFor(q, id, r[0], r[5]), value = ["Gentle", "Medium", "Strong", q.level === "beginner" ? "Very strong" : "Heavy"][k], make = (note, tone) => ({...fact("power", "power", "Wave power", value, note, tone), kj: day.energy?.[id]?.[n]});
      if (q.level === "beginner") return !k && stop(q, day, id, n) ? make("A soft push", null) : make(["A soft push, right for learning", "Pushes hard for a beginner", "Breaks hard: not for beginners", "Breaks very hard: not for beginners"][k], ["good", "care", "danger", "danger"][k]);
      if (arms < .2) return make(k ? "Far too much for your paddling fitness" : "A soft push, but far too much paddling for you", k ? "danger" : "care");
      if (arms < .9) return make(`${k ? "A lot of power, and" : "A soft push, but"} a lot of paddling for you`, "care");
      return make(["A soft push, easy to handle", "Enough push to ride well", "Breaks hard: fast rides and rough falls", r[0] >= 2 ? "Breaks very hard: you stand up on a fast, steep wave" : "Breaks very hard: a fall can keep you under water for long"][k],
        ["ok", "good", ...(q.level === "intermediate" ? ["care", "danger"] : ["ok", q.level === "expert" ? "ok" : "care"])][k]);
    },
    wind(q, day, id, n) {
      const r = day.h[id][n], s = surface(day, id, n), word = windWord(r[1]), rough = lerp(force(r), r[4] === "n" ? ONSHORE : ACROSS);
      const [icon, kind] = WIND[r[4]], gusts = gusty(r), value = `${gusts ? "Gusty" : cap(word)} ${kind}`, tone = s > .7 ? "good" : s > .45 ? "ok" : "care", state = texture(s), waves = state === "ruined" ? "no clean waves" : `${state} waves`;
      const make = (i, value, note, t) => fact("wind", i, "Wind", value, note, t);
      if (r[1] < 6) return make("wind", gusts ? "Gusty wind" : "Hardly any wind", `${r[1]} km/h${r[2] >= 14 ? `, gusts of ${r[2]}` : ""}: ${waves}`, tone);
      if (q.level === "beginner" && carries(r)) return make(icon, value, `${r[1]} km/h: it pushes you out to sea`, "danger");
      if (q.level === "beginner" && tugs(r)) return make(icon, value, `${r[1]} km/h, gusts of ${r[2]} out to sea: stay where you can stand`, "care");
      const lee = r[4] !== "x" && s > .7 && s - rough > .15;
      return make(icon, value, `${r[1]} km/h${gusts ? `, gusts of ${r[2]}` : ""}${gusts && lee ? "" : `${gusts ? "," : ""} from the ${compass(r[3])}`}${lee ? ", but sheltered here" : ""}: ${waves}`, tone);
    },
    tide(q, day, id, n) {
      const t = tideAt(day, n), like = likes(id), fits = t && tideFit(id, t.part);
      if (!t) return null;
      const icon = t.at ? `tide-${t.at[2]}` : t.up ? "tide-up" : "tide-down", when = x => clock((x[0] + 1440) % 1440);
      const value = `${cap(tideWord(t))} tide${t.at ? "" : t.up ? ", rising" : ", falling"}`;
      const turn = t.at ? `${t.at[2] === "low" ? "Lowest" : "Highest"} at ${when(t.at)}` : t.next ? `${cap(t.next[2])} tide at ${when(t.next)}` : "";
      return fact("tide", icon, "Tide", value, [turn, like && (like === "any tide" ? "Good here at any tide" : `Best here at ${like}`)].filter(Boolean).join(". "), fits === null ? null : fits >= .85 ? "good" : fits >= .65 ? "ok" : "care");
    },
    current(q, day, id, n) {
      const c = flow(day, id, n), beginner = q.level === "beginner", out = stop(q, day, id, n);
      if (!c) return null;
      const value = cap(FORCE[felt(q, c.force)]) + (c.side && c.force && felt(q, c.force) < 3 ? `, to the ${c.side}` : ""), end = /(left|right) end/.test(c.out);
      const tone = beginner ? ["ok", "danger", "danger", "danger"][c.force] : ["good", "ok", arms(q) ? "ok" : "care", "danger"][c.force];
      const note = !c.force ? "Not much now, but every beach can have a current out to sea" : beginner ? `${c.out ? `Runs out to sea ${c.out}` : "It can pull you out to sea"}: stay ${out && out.tone === "danger" ? "on the sand" : "where you can stand"}`
        : c.force === 3 ? `Faster than anybody can paddle. ${c.out ? `Runs out ${c.out}` : "It can pull you out to sea"}` : c.force === 2 && onRocks(id, day.current[id][n][0]) ? `Towards the rocks${c.out ? `, and out to sea ${c.out}` : ". It can also pull you out to sea"}` : c.out ? `Out to sea ${c.out}${c.side || end ? ", as seen from the sand" : ""}` : c.side ? `${cap(c.side)} as seen from the sand. It can also pull you out to sea`
        : "It can pull you out to sea, in no fixed place";
      return fact("current", "current", "Current", value, note, tone);
    },
    crowd(q, day, id, n) {
      const c = day.crowd && day.crowd[id][n], seen = spots[id].watched, f = flow(day, id, n);
      if (!c) return null;
      const known = spots[id].counted, k = packed(c), most = packed([c[2]]), icon = "crowd-" + Math.min(3, k + 1);
      const today = seen && seen.people != null && seen.date === day.d && Math.abs(minutes(seen.time) - 60 * H[n]) <= 60;
      const alone = c[0] < 1.5 && f && f.force >= 2;
      const note = today ? `${CROWD[packed([seen.people])]} when we looked at ${seen.time} today` : alone ? "Perhaps nobody to help you: don't go in alone" : !known ? "Our guess: we have not counted here yet"
        : most > k ? ["", "A few more people may come", "It can get busy", "It can get crowded"][most] : "Rarely fuller than that";
      return fact("crowd", icon, "Crowd", CROWD[k], note, alone ? "care" : ["good", "ok", "care", "care"][k]);
    },
    paddle(q, day, id, n) {
      const r = day.h[id][n], x = day.session && day.session[id][n], f = flow(day, id, n), out = stop(q, day, id, n);
      if (q.level === "beginner") return out && out.tone === "danger" ? fact("paddle", "paddle", "Where to stand", "On the sand", "Not a beach or an hour for beginners", "danger")
        : r[0] < .25 ? null : fact("paddle", "paddle", "Where to stand", "Waist deep at most", "Ride the white water, the foam of a broken wave, to the beach", f && f.force >= LEARNER ? "care" : "ok");
      if (f && f.force === 1 && !x && day.session && spots[id].levels.includes(q.level) && !(out && out.tone === "danger")) return fact("paddle", "paddle", "Paddling out", "Not known", "We don’t know the way out here. Ask somebody who surfs here", null);
      if (!x || !f || main === "beginner" || !spots[id].levels.includes(q.level)) return null;
      // Effort as in session.effort(): the way out plus holding your place against the current, at this person's speed (paddle fitness: our judgement)
      const speed = SPEED[q.level] * P.paddle[q.paddle].skill / P.paddle[P.levels[q.level].paddle].skill, k = SPEED[main] / speed, t = x[1] * k, dives = Math.round(x[2] * k), hold = f.along / speed;
      const hard = t > 9 || hold >= .45 || dives > 25, easy = t < 4 && hold < .3 && f.force < 2, min = Math.max(1, Math.round(t));
      const way = !x[1] ? "Breaks where you can still stand" : `${min} min out, ${dives < 2 ? "few waves on the way" : `${dives} waves to get through`}`;
      if (f.force === 3) return fact("paddle", "paddle", "Paddling out", "Very hard", "The current is faster than you can paddle", "danger");
      if (out && out.tone === "danger") return null;
      return fact("paddle", "paddle", "Paddling out", hard ? "Hard work" : easy ? "Short" : "Medium", hold >= .45 ? `${way}. Keep paddling to stay in place` : hold >= .3 ? `${way}. Paddle a little to stay in place` : f.force >= 2 ? `${way}. Watch the current` : way,
        hard ? "care" : easy ? "good" : "ok");
    },
    waves(q, day, id, n) {
      const w = day.personal.waves[place[id]][n], x = day.session && day.session[id][n], L = P.levels[q.level];
      const out = stop(q, day, id, n), f = flow(day, id, n);
      if (w === null || out && out.tone === "danger" || f && f.force === 3 || q.level === "beginner" || day.h[id][n][0] < .3 || !spots[id].levels.includes(q.level)) return null;      // beginners set their own pace: never a number
      const rate = skill => w >= 100 ? 1 / ((103 + 30 * (w % 100)) / 3600 + 10 / (Math.floor(w / 100) * skill)) : 0;            // as in recommend.js
      const mine = rate(L.skill * P.paddle[q.paddle].skill / P.paddle[L.paddle].skill * P.boards[q.board].catch / P.boards[L.board].catch), usual = rate(P.levels[main].skill || 1);
      const each = Math.max(1, Math.round(mine)), k = usual ? mine / usual : 1, lo = x && Math.max(1, Math.round(x[4] * k)), hi = x && Math.max(each + 1, Math.round(x[5] * k));
      return fact("waves", "waves-each", "Waves for you", mine < .5 ? "Hardly any" : `About ${each} an hour`, mine < .5 ? "Few waves worth taking" : x ? `Could be ${Math.min(lo, each)} to ${hi}` : "Your share in this crowd", mine >= 6 ? "good" : mine >= 3 ? "ok" : "care");
    },
  };
  // ---------- the four big answers of an hour ----------
  // {value, unit, sub, at, good: [from, to]}: at and good are places on a line from 0 to 1. Good is what the model itself counts as good for this person at this beach, never a guess
  const REACH = {beginner: 1.5, intermediate: 2.5, advanced: 3, expert: 4.5};      // the end of the line for sizes, m
  const stretch = (n, ok) => { const list = Array.from({length: n + 1}, (_, k) => k / n).filter(ok); return list.length ? [list[0], list[list.length - 1]] : null; };
  const tides = {}, goodTide = id => id in tides ? tides[id] : tides[id] = spots[id].tide ? stretch(200, x => tideFit(id, x) >= .85) : null;      // the same for every hour and person
  const arms = q => q.level === "expert" || q.level !== "beginner" && q.paddle === "strong";      // a strong current is work for them, not a problem
  const LEAD = {
    size(q, day, id, n, all) {
      const face = day.h[id][n][0], end = REACH[q.level], w = sizeWord(q, id, face), no = all.stop && /^Too big/.test(all.stop.title);
      return {value: m1(face), unit: "m", sub: face < .25 ? "Flat" : no ? "Too big for you here" : w.side === "right" && q.level !== "beginner" ? cap(size(face)) : cap(w.text), at: Math.min(1, face / end), good: stretch(20 * end, x => x > 0 && sizeWord(q, id, x * end).side === "right" || Math.abs(x * end - face) < .025 && w.side === "right")};
    },
    wind(q, day, id, n) {
      const r = day.h[id][n], s = surface(day, id, n), end = 40, now = Math.min(end, force(r)), line = {n: ONSHORE, c: ACROSS, x: OFFSHORE}[r[4]], gusts = gusty(r), kind = WIND[r[4]][1];
      let calm = Math.min(28, stretch(end, x => lerp(x * end, line) > .7)[1] * end);      // above that also a smooth sea is no fun      // up to here the water stays smooth, a little further where cliffs give shelter
      calm = s > .7 && now <= 28 ? Math.max(calm, now + 2) : Math.min(calm, now - 2);
      const out = q.level === "beginner" && carries(r);
      if (out) calm = Math.min(calm, now - 2);      // smooth, but it carries a beginner away
      const words = r[1] < 6 ? (gusts ? "Gusts" : "Hardly any wind") : gusts ? cap(kind) : `${cap(windWord(r[1]))} ${kind}`;
      return {value: String(r[1]), unit: "km/h", sub: out ? "Blows out to sea" : q.level === "beginner" && r[4] === "x" && r[2] >= 30 ? `Out to sea, gusts of ${r[2]}` : words + (gusts ? `, gusts of ${r[2]}` : s > .7 ? "" : `, ${texture(s)} waves`), at: now / end, good: calm > 0 ? [0, Math.min(1, calm / end)] : null, turn: (r[3] + 180 - spots[id].facing + 720) % 360};      // turn: where it blows to, with the sea at the top as on the map
    },
    tide(q, day, id, n) {
      const t = tideAt(day, n), when = x => clock((x[0] + 1440) % 1440), good = goodTide(id);      // fine enough that the green ends where the tone stops being good (in steps of 1/40 the dot fell outside at Barranco, 7 Jan 2027)
      const off = good && t.part < good[0] - .02 ? "low" : good && t.part > good[1] + .02 ? "high" : "", still = !t.at && off === (t.up ? "low" : "high"), next = t.next && `${t.up ? "high" : "low"} at ${when(t.next)}`;
      if (t.at) return {value: t.at[2] === "low" ? "Low" : "High", sub: `${off ? `Too ${off} here, turns` : "Turns"} at ${when(t.at)}`, at: t.part, good};
      return {value: t.up ? "Rising" : "Falling", sub: off && !still && t.next ? `Too ${off} until after ${when(t.next)}` : cap([off && `${still ? "still " : ""}too ${off}`, next].filter(Boolean).join(", ")) || "Nearly at the turn", at: t.part, good};
    },
    current(q, day, id, n) {
      const c = flow(day, id, n);
      return {value: cap(FORCE[felt(q, c.force)]), sub: !c.force ? "Not much now" : c.out ? `Out to sea ${c.out}` : q.level === "beginner" ? "Stay where you can stand" : c.side ? `To the ${c.side}` : "Can pull you out to sea", at: [.1, .37, .63, .9][felt(q, c.force)], good: [0, q.level === "beginner" ? .25 : arms(q) ? .75 : .5]};
    },
    paddle: q => q.level === "beginner" ? {value: "Waist deep", sub: "Ride the white water in", at: null, good: null} : null,
  };
  const gap = r => r[0] == null && r[1] == null ? "No forecast for this hour" : r[0] == null ? "No wave forecast for this hour" : "No wind forecast for this hour";

  function at(day, h, spot, who) {
    const r = day.h[spot] && day.h[spot][h];
    if (!r || !covered(r)) return {ok: false, why: r ? gap(r) : "No forecast for this hour"};
    const q = person(who), out = {ok: true, stop: stop(q, day, spot, h)};
    for (const key in FACTS) { out[key] = FACTS[key](q, day, spot, h); if (out[key] && LEAD[key]) out[key].lead = LEAD[key](q, day, spot, h, out); }
    return out;
  }

  // ---------- one line of the list ----------
  // Places of the hours of a window that have data. Without a window: the best one of the level, else all daylight.
  function hoursOf(q, day, id, win) {
    const b = day.best[q.level] && day.best[q.level][id];
    const [from, to] = win && win.from != null ? [win.from, win.to] : b ? b : [day.light[0], day.light[day.light.length - 1] + 1];
    return H.map((h, n) => n).filter(n => H[n] >= from && H[n] < to && covered(day.h[id][n]));
  }
  const middle = N => N[Math.floor(N.length / 2)];              // the same middle hour as session.plan()
  const worst = (N, f) => N.reduce((a, n) => f(n) > f(a) ? n : a, N[0]);

  // The hour the page of the beach opens with, as in app.js: its best hour (win.open), the middle of the session, else noon
  const opening = (N, win) => { if (win && N.includes(win.open)) return win.open; const n = H.indexOf(win && win.from != null ? Math.floor((win.from + win.to) / 2) : 12); return N.includes(n) ? n : middle(N); };

  // The words of F.at() for that hour. Only a current that gets stronger during the session names its own hour
  function row(day, spot, who, win) {
    const q = person(who), N = hoursOf(q, day, spot, win);
    if (!N.length) return null;
    const n = opening(N, win), get = key => FACTS[key](q, day, spot, n), cell = (x, more) => x && Object.assign({icon: x.icon, label: x.label, text: x.value, tone: x.tone}, more);
    const hard = hardest(day, spot, N, n), pull = day.current ? FACTS.current(q, day, spot, hard) : null;
    return {
      size: cell(get("size"), {range: likely(day, spot, [n]).replace(" to ", "–")}), wind: cell(get("wind"), q.level === "beginner" && N.some(k => carries(day.h[spot][k])) ? {tone: "danger"} : {}), crowd: cell(get("crowd")), direction: cell(get("direction")), tide: cell(get("tide")),
      current: cell(pull, pull && {text: `${pull.value.split(",")[0]} current${hard === n ? "" : ` at ${clock(60 * H[hard])}`}`}),
    };
  }

  // ---------- go or not ----------
  const official = (day, id, from, to, kind) => (day.warnings || []).filter(w => (!kind || w.kind === kind) && (w.area === "FAR" || spots[id].region === "west") && w.from < `${day.d}T${clock(to)}` && w.to > `${day.d}T${clock(from)}`);
  const GO = 6.8;                                               // without worked out odds: the score that gives the same word as the odds for 122 of 135 picks

  // the hour after the window: what makes it worse. The rules of build.words()
  function after(q, day, id, N) {
    const k = N[N.length - 1], at = n => day.h[id][n][ROW[q.level]], here = mean(N.map(at)), late = day.light.map(h => H.indexOf(h)).filter(n => n > k && covered(day.h[id][n]));
    if (!late.length) return null;
    const next = late[Math.min(1, late.length - 1)], closing = day.h[id][next][9], tide = tideAt(day, k), then = tideAt(day, next);
    if (closing - mean(N.map(n => day.h[id][n][9])) > .1 && closing > .3) return "more waves break all at once";
    if (at(late[0]) >= here - 1.2) return null;
    if (surface(day, id, next) < surface(day, id, k) - .12) return surface(day, id, next) <= .45 ? "there is too much wind" : "the wind makes the waves bumpy";
    return tide && then && Math.abs(then.part - tide.part) > .12 ? `the tide is too ${then.part > tide.part ? "high" : "low"}` : null;
  }

  const things = list => list.slice(0, 2).map(x => x[2]).join(" and ");
  // What pulls the score of these hours down, the heaviest first: [share of the score that is left, as a sentence, as a thing]. The factors of model.fit()
  function drags(q, day, id, n) {
    const L = P.levels[q.level], S = P.spots[id], r = day.h[id][n], face = r[0], period = r[5], closing = r[9], beginner = q.level === "beginner";
    const clean = surface(day, id, n), t = tideAt(day, n), end = t && tideWord(t), fits = t && tideFit(id, t.part), gentle = day.feel && day.feel[id][n] && !day.feel[id][n][1], soft = !beginner && gentle;
    const thrown = beginner ? 0 : S.hollow * (L.hollow * lerp(face, [[1.2, .6], [1.8, 1], [2.5, 2]]) + (P.boards[q.board].steep - P.boards[L.board].steep) * lerp(face, [[.8, 0], [1.3, 1], [2.5, 2]]));      // recommend.parts()
    const all = [
      clean > .7 ? [gusty(r) ? clean : 1, `there are gusts of ${r[2]} km/h`, `gusts of ${r[2]} km/h`] : [clean, `the wind makes the waves ${clean > .45 ? "bumpy" : "messy"}`, `${clean > .45 ? "bumpy" : "messy"} waves`],
      [lerp(period, (L.period || P.levels.intermediate.period)), soft ? "the waves are weak" : "the waves come close together", soft ? "weak waves" : "waves that come close together"],
      [end && end !== "mid" && fits !== null && fits < .85 ? fits : 1, `it is ${end} tide`, `${end} tide`],      // a mid tide is no news
      [closing < .35 ? 1 : 1 - (closing - .3) / .7, `${closing >= .6 ? "most" : "some"} waves break all at once`, `${closing >= .6 ? "a lot of" : "some"} waves that break all at once`],
      [armsFor(q, id, face, period), "it is hard work for your arms", "hard work for your arms"], [gentle ? 1 : 1 - thrown, "the waves are steep and fast", "steep, fast waves"]];
    return all.filter(x => x[0] < .9).sort((a, b) => a[0] - b[0]);
  }

  function verdict(day, spot, who, win, score) {
    const q = person(who), L = P.levels[q.level], N = hoursOf(q, day, spot, win), beginner = q.level === "beginner";
    const sure = confidence(q, day, spot, N);
    if (!N.length) return {word: "Not today", caution: "No forecast for these hours.", why: "There is no forecast for these hours.", limits: null, confidence: {word: "Low", note: "The forecast for waves or wind is missing."}};
    const n = opening(N, win), r = day.h[spot][n], face = r[0], period = r[5], s = sizeWord(q, spot, face), fits = range(q, spot, period, face, score);
    const from = H[N[0]], to = H[N[N.length - 1]] + 1, waves = `waves of ${m1(face)} m`;
    const F = {wind: FACTS.wind(q, day, spot, n), crowd: FACTS.crowd(q, day, spot, n), direction: FACTS.direction(q, day, spot, n)};
    const hard = hardest(day, spot, N, n), force = strength(day, spot, hard), at = hard === n || (flow(day, spot, n) || {}).force === force ? "" : ` at ${clock(60 * H[hard])}`, closing = r[9], clean = surface(day, spot, n);
    const away = beginner && [n, ...N].find(k => carries(day.h[spot][k])), out = away == null || away === false ? "" : away === n ? "wind that pushes you out to sea" : `wind that pushes you out to sea at ${clock(60 * H[away])}`;
    const red = official(day, spot, 60 * from, 60 * to, "waves").some(w => w.level === "orange" || w.level === "red");
    const no = stop(q, day, spot, n);

    if (no || score == null || score < L.least) {
      const side = !fits ? s.side : face < fits[0] ? "small" : face > fits[1] ? "big" : "right", off = side === s.side && !/fine/.test(s.text) ? side : "right";      // never "too small" with a size that is good elsewhere
      const arms = armsFor(q, spot, face, period), bad = drags(q, day, spot, n);      // the tide changes: alone it is no reason for a whole day
      const why = no ? `${no.title}. ${no.text}`
        : face < .25 ? "Flat: nothing to ride." : off === "small" ? `${cap(s.text)}: ${waves}.` : out ? `No good hour: ${out}.` : felt(q, force) === 3 ? `Dangerous current${at || " at this hour"}.` : clean <= .45 ? `Too much wind: ${gusty(r) ? `gusts of ${r[2]}` : r[1]} km/h ${WIND[r[4]][2]}.`
        : off === "big" ? `${cap(s.text)}: ${waves}.` : closing >= .6 ? "Too big for this beach: most waves break all at once." : arms < .9 && felt(q, force) >= 2 ? `The current is too strong for you with ${waves}.` : arms < .7 ? `Too much power for you: ${waves}.` : `No good hour: ${things(bad.filter(x => !/tide$/.test(x[2]))) || (bad.length ? "waves, wind and tide never fit together" : `other beaches are better for ${beginner ? "beginners" : "your level"}`)}.`;
      return {word: "Not today", why, caution: why, limits: (!no || /^Too (big|flat)/.test(no.title)) && fits && off !== "right" ? `Good for you ${off === "small" ? `from ${m1(Math.max(fits[0], Number(m1(face)) + .1))} m` : `up to ${m1(Math.min(fits[1], Number(m1(face)) - .1))} m`}.` : null, confidence: sure};
    }

    const picks = day.picks[q.level], b = day.best[q.level][spot], same = b && b[0] === from && b[1] === to && Math.abs(b[2] - score) <= .6, odds = same && picks.odds && picks.odds[spot], plan = picks.plan && picks.plan[spot];
    const good = odds ? odds[0] >= .5 && odds[1] <= .2 : score >= GO;
    const word = red || force === 3 || out || beginner && force >= LEARNER ? "Look first" : good && !(plan && same && plan.thunder) ? "Go" : "Maybe";

    // Why, as a friend would say it: the size first, then the best thing beside it, then what speaks against it
    const board = q.board !== L.board && s.side === "right" && lerp(face, curve(q, L.board)) < .8, rides = {fish: "fish", shortboard: "shortboard", hybrid: "hybrid", longboard: "longboard", foam: "foam board"}[q.board];
    const fit = board ? `a good size for your ${rides}` : s.text;
    const way = F.direction && sides(day, q, spot), heavy = beginner && L.learn && L.learn[q.board] < .9 ? ` A foam board is easier than a ${rides}.` : "";
    const plus = [way && way.front && "you ride facing them", F.wind.note.includes("sheltered") && clean > .85 && "the beach is sheltered from the wind"].filter(Boolean);
    // [as a sentence, as a thing, does it belong on top of the page? The rest stands beside it as a fact]. Danger first
    const danger = [red && ["there is an official warning for waves", "an official warning for waves", 1], out && [`there is ${out}`, out, 1], !out && beginner && N.some(k => tugs(day.h[spot][k])) && ["strong gusts blow out to sea", "strong gusts out to sea", 1], force === 3 && [`the current is dangerous${at}`, `a dangerous current${at}`, 1], force < 3 && felt(q, force) >= 2 && [`the current is strong${at}`, `a strong current${at}`, beginner]].filter(Boolean);
    const poor = score < 5.5, top = poor ? drags(q, day, spot, n).filter(x => !(out && /gusts|the wind/.test(x[1]))).slice(0, 2).map(x => [x[1], x[2], 1]) : [];
    const minus = poor ? [...danger.filter(x => x[2]), ...top, ...danger.filter(x => !x[2]).map(x => [x[0], x[1], top.length < 2])]
      : [...danger, armsFor(q, spot, face, period) < .7 && ["it is hard work for your arms", "hard work for your arms", 1], closing >= .35 && ["some waves break all at once", "some waves that break all at once", 1], !beginner && way && way.front === false && ["you ride with your back to the wave"],
        clean <= .7 && [`the wind makes the waves ${clean > .45 ? "bumpy" : "messy"}`, `${clean > .45 ? "bumpy" : "messy"} waves`, 1], F.crowd && F.crowd.icon === "crowd-3" && ["it gets busy"]].filter(Boolean);
    // Nothing of the hour is wrong: it is the beach
    if (poor && s.side === "right" && !minus.length && !heavy) { const better = `there are better beaches for ${beginner ? "beginners" : "your level"}`; minus.push([better, better]); }      // no news on top of the best beach of the day
    if (!minus.length) plus.push(...[!force && "the current is weak", F.crowd && F.crowd.tone === "good" && "it’s quiet"].filter(Boolean));      // beside a strong current an empty beach is no advantage
    const against = minus.slice(0, 2).map(x => x[0]).join(" and ").replace(/(the waves .*and) the waves /, "$1 they "), first = `${clean > .85 && !/gusts/.test(against) ? "Smooth " : ""}${m1(face)} m waves, ${fit}`, extra = poor || against.length > 60 ? "" : plus.slice(0, against ? 1 : 2).join(" and ");
    const tail = extra && against ? `. ${cap(extra)}, but ${against}` : extra ? `. ${cap(extra)}` : !against ? "" : s.side === "right" ? `, but ${against}` : `. ${cap(against)}`;
    const serious = things(minus.filter(x => x[2]).map(x => [0, ...x])), short = cap(fit);

    const until = win && win.until || (clock(60 * to) < day.surf_light[1] ? clock(60 * to) : day.surf_light[1]), then = beginner || until === day.surf_light[1] && 60 * to >= minutes(until) ? null : after(q, day, spot, N);      // a learner needs one rule for the tide: the hours
    // The hours are fine, the one after them is not
    const next = N[N.length - 1] + 1, turns = force < 3 && day.light.includes(H[next]) && (flow(day, spot, next) || {}).force === 3 ? ` Dangerous current from ${clock(60 * to)}.` : "";
    return {word, why: (w => w.length + heavy.length > 150 ? w : w + heavy)(`${first}${tail}.`), caution:      // the board advice stays in the caution when the sentence would get too long
      ((s.side === "right" ? serious && `${cap(serious.replace(/^an? /, ""))}.` : `${short}${serious ? `, with ${serious}` : ""}.`) + turns + heavy).trim(),
      limits: turns ? turns.trim() : then ? `After ${until} ${then}.` : null, confidence: sure};
  }

  // Why hour n is worse than the best hour: the one thing that falls off most, or null
  function lower(day, n, best, spot, who) {
    const q = person(who), A = day.h[spot][n], B = day.h[spot][best], c = curve(q);
    if (!covered(A) || !covered(B)) return null;
    const t = tideAt(day, n), u = tideAt(day, best), ratio = (a, b) => b ? a / b : 1;
    const drops = [[ratio(surface(day, spot, n), surface(day, spot, best)), "more wind on the waves"], [t && u ? ratio(tideFit(spot, t.part) ?? 1, tideFit(spot, u.part) ?? 1) : 1, t && u && t.part > u.part ? "the tide is higher than this beach likes" : "the tide is lower than this beach likes"],
      [ratio(lerp(A[0], c), lerp(B[0], c)), A[0] > B[0] ? "the waves get too big for you" : "the waves are smaller"], [ratio(1 - Math.max(0, A[9] - .15), 1 - Math.max(0, B[9] - .15)), "more waves break all at once"]].sort((a, b) => a[0] - b[0]);
    return drops[0][0] < .95 ? drops[0][1] : null;
  }

  // The day's word, one step lower at a sheltered beach nobody in the group has looked at
  function confidence(q, day, id, N) {
    const step = Math.max(0, {high: 2, medium: 1, low: 0}[day.conf] - (P.spots[id].unseen ? 1 : 0)), word = ["Low", "Medium", "High"][step];
    const face = N.length ? mean(N.map(n => day.h[id][n][0])) : 0, waves = face >= .25 ? ` Waves could be ${likely(day, id, N)}.` : "";
    return {word, note: ((day.conf === "low" ? "Still unsure: look again the day before." : P.spots[id].unseen ? "We have not checked this beach yet." : "") + waves).trim() || "Hardly any waves in every forecast."};
  }

  // ---------- before you get in ----------
  // The hazard line of the beach guide (spots.json), without what the facts of the hour (current, close-outs, crowd) or the map (rocks, boats) show already
  // The same line, each thing under its own name
  const KIND = [[/on the sand|bounce back/, "Shore break"], [/fall from the cliffs/, "Falling stones"], [/current/i, "Current"], [/rock|reef|stone|urchin/i, "Rocks"], [/boat/i, "Boats"], [/bigger waves/, "Much bigger waves"], [/alone|help/i, "A lonely beach"]];
  const sorted = text => { const m = new Map(); for (const x of text ? text.split(/(?<=\.) /) : []) { const k = (KIND.find(([re]) => re.test(x)) || [0, "Good to know here"])[1]; m.set(k, (m.has(k) ? m.get(k) + " " : "") + (k === "Falling stones" ? "Keep away from the cliffs." : x)); } return m; };
  function hazard(id, current, alone, face) {
    const zones = ((D.maps || {})[id] || {}).no || [], drawn = re => zones.some(z => re.test(`${z.n} ${z.t}`));
    return (spots[id].hazard || "").split(/(?<=\.) /).filter(x => !(face < 1 && /when the waves are big|much bigger waves/.test(x) || face < .7 && /^Waves break hard on the sand/.test(x)      // only in bigger waves
      || current && /current/i.test(x) || /all at once|^Many people/.test(x) || alone && /^(Nobody around, n|N)ever alone/.test(x)
      || /rock|reef|urchin/i.test(x) && !/start|get in|reach the sand/.test(x) && drawn(/rock|reef|ledge|boulder/i) || /^Boats at/.test(x) && drawn(/boat|harbour/i))).join(" ");
  }
  // The car park, and what the road or the path can do to you: the first sentence of the beach guide and the rough ones
  const road = id => ((spots[id].more || {}).access || "").split(/(?<=\.) /).filter((x, n) => !n || /4x4|normal car|after rain|when wet/.test(x)).join(" ");

  // win: the session, if known: then the current is the worst of it
  function before(day, h, spot, who, win) {
    const q = person(who), s = spots[spot], r = day.h[spot][h], beginner = q.level === "beginner", hour = H[h], list = [];
    const N = win && win.from != null ? hoursOf(q, day, spot, win) : [h], start = win && win.from != null ? win.from : hour, end = win && win.from != null ? win.to : hour + 1;
    const add = (icon, title, text, tone, href) => list.push(Object.assign({icon, title, text, tone: tone || null}, href ? {href} : {}));
    const hard = hardest(day, spot, N, h), ok = covered(r), c = ok && flow(day, spot, hard), no = ok && stop(q, day, spot, h), rh = day.rhythm && day.rhythm[spot][h], people = day.crowd && day.crowd[spot][h];
    const b = day.best[q.level] && day.best[q.level][spot], plan = b && start < b[1] && end > b[0] && ((day.picks[q.level].plan || {})[spot]) || {}, watch = plan.watch || [];
    const told = re => watch.some(x => re.test(x)), stay = no && no.tone === "danger";

    if (told(/^Thunder/)) add("warning", "Thunderstorms possible", "Get out at the first thunder. Wait 30 minutes after the last one.", "danger");
    if (beginner && !stay && c && c.force) add("current", "If the current pulls you out", "Hold on to your board and paddle sideways, never against it.");
    if (told(/^New long/)) add("sets", "Rare, much bigger waves", "The first of a new swell. Watch the sea for longer before you go in.");
    const top = N.length ? worst(N, n => day.h[spot][n][0]) : h, much = ok && !stay && told(/^Swell builds/) && sizeFor(q, spot, day.h[spot][top][0]);
    if (much && much.side === "big" && much.fit < .5) add("sets", "Waves are getting bigger", `${m1(day.h[spot][top][0])} m by ${clock(60 * H[top])}: too big for you.`);
    if (told(/^Fog/)) add("warning", "Fog likely", "If you can't see the waves from the beach, stay out.", "care");
    const alone = people && people[0] < 1.5 && P.spots[spot].current >= 2;
    if (alone && !stay) add("crowd-1", "Don't go in alone", "There is probably nobody else to help you.");
    const danger = hazard(spot, c, alone, ok ? r[0] : 9);
    for (const [title, text] of sorted(danger)) add(/^(Rocks|Falling)/.test(title) ? "rocks" : title === "Shore break" ? "closeout" : title === "Current" ? "current" : "warning", title, text);
    if (told(/^Rain in/)) add("rain", "Water may be dirty", watch.find(x => /^Rain in/.test(x)));

    if (!beginner && s.closes == null && N.some(n => day.sea[n] < -.8)) add("tide-low", "Shallow water over rock", "Most of all near low tide. Never fall head first.");
    if (day.wear) {
      const [, thick, rest] = day.wear.match(/^(\d\/\d)?(.*)$/);
      add("wetsuit", thick ? beginner ? `Thick wetsuit (${thick})${rest}` : `${thick} wetsuit${rest}` : cap(rest), `Water ${day.water} °C`);
    }
    if (s.park) { add("parking", "Car park", road(spot), null, `https://www.google.com/maps/dir/?api=1&destination=${s.park[0]},${s.park[1]}`); }
    const rank = {danger: 0, care: 1};
    return list.map((x, i) => [rank[x.tone] ?? 2, i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  }
  // ---------- setup ----------
  // The sizes are the curves the scores use, so they are true for the beaches we name
  function level(id) {
    if (!has(P.levels, id)) return null;
    const c = curve(person({level: id})), top = c.filter(p => p[1] === 1);
    const detail = `${m1(top[0][0])}–${m1(top[top.length - 1][0])} m`;
    return {
      beginner: {title: "Beginner", line: "I’m learning in white water and small waves.", detail},
      intermediate: {title: "Intermediate", line: "I catch unbroken waves myself and ride along them.", detail},
      advanced: {title: "Advanced", line: "I paddle out on my own and ride head-high waves.", detail},
      expert: {title: "Expert", line: "I ride waves well above my head in strong currents.", detail},
    }[id];
  }
  const pick = (o, id) => has(o, id) ? o[id] : null;
  const board = id => pick({
    foam: {title: "Foam board", line: "Soft and stable for learning."},
    longboard: {title: "Longboard", line: "9 ft or longer, for gentle waves."},
    fish: {title: "Fish", line: "Short and wide with a split tail."},
    hybrid: {title: "Hybrid", line: "6–8 ft, for a range of waves."},
    shortboard: {title: "Shortboard", line: "Thin and pointed for steep waves."},
  }, id);
  const stance = id => id == null ? {title: "Not sure", line: "Think of sliding on ice: the foot you put first is your front foot."} : pick({
    regular: {title: "Regular", line: "Left foot forward."},
    goofy: {title: "Goofy", line: "Right foot forward."},
  }, id);
  const paddleFitness = id => pick({
    building: {title: "Not much yet", line: "My arms are tired after half an hour."},
    normal: {title: "Normal", line: "I can paddle for an hour or more, with breaks."},
    strong: {title: "Strong", line: "I surf or swim every week and can paddle against a current."},
  }, id);
  const ask = id => pick({
    level: "Decides which beaches and wave sizes we suggest. Not sure? Take the lower one.",
    stance: "Waves are easier when you face them. We show where you can.",
    board: "Big boards are good in small, soft waves. Short boards need more power.",
    paddle: "Strong currents and big waves need strong arms. We leave out what is too much.",
  }, id);

  function danger(day, h, spot, who) {
    const beginner = person(who).level === "beginner";
    return strength(day, spot, h) >= (beginner ? LEARNER : 3) || beginner && carries(day.h[spot][h]);
  }

  // kJ of one wave per metre of crest, two digits: the same sum as build.incoming_energy, for one swell.
  const energy = (metres, seconds) => +(1.025 * 9.81 ** 2 / (16 * Math.PI) * (metres * seconds) ** 2).toPrecision(2);
  return {at, energy, packed, row, verdict, danger, sizeWord: (spot, who, m) => sizeWord(person(who), spot, m), before, lower, level, board, stance, paddleFitness, ask, size, windWord, compass, range: (day, h, spot, who, score) => range(person(who), spot, day.h[spot][h][5], day.h[spot][h][0], score)};
}
// The whole vocabulary of web/icons.js. Only these names are used
surfFacts.icons = ["wave", "sets", "left", "right", "both", "peel", "closeout", "power", "wind", "offshore", "onshore", "crossshore", "tide-up", "tide-down", "tide-high", "tide-low", "current", "crowd-1", "crowd-2", "crowd-3",
  "paddle", "duckdive", "waves-each", "clock", "car", "parking", "wetsuit", "sunset", "sunrise", "warning", "info", "check", "rocks", "camera", "map", "cube", "thermometer", "rain"];
if (typeof module !== "undefined") module.exports = surfFacts;
