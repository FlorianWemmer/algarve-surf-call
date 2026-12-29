// The few facts a surfer needs, in words anybody understands. Only words and judgement: no forecast is made or changed here.
// const F = surfFacts(D)                      D: the page data. No page code, no state, D is never changed
// F.at(day, h, spot, person)                  one beach, one hour. h: place in D.hours. {ok, stop, size, sets, direction, ...} or {ok: false, why}
// F.row(day, spot, person, win)               the short set for one line of the list, or null. win: {from, to, until} in clock hours, to is exclusive
// F.verdict(day, spot, person, win, score)    {word, why, caution, limits, confidence: {word, note}}
// F.before(day, h, spot, person, win)         [{icon, title, text, tone, href?}], the most dangerous first
// F.level(id) F.stance(id) F.board(id) F.paddleFitness(id) F.ask(id)      words for the setup
// F.size(m) F.compass(degrees) F.windWord(kmh) F.range(day, h, spot, person, score)      the last one: smallest and biggest sets in m that are worth it
// person: {level, stance, board, paddle} or null, as in engine/recommend.js
//
// tone    good: suits this person   ok: fine   care: think twice   danger: a real hazard for this person   null: plain information, no judgement
// left and right of the CURRENT and of PLACES: seen from the sand, looking out to sea.
// left and right of WAVES: as the surfer rides, looking at the beach. A left runs to the right for somebody on the sand.
//
// One word per thing, the same on the whole page: wave size (the bigger waves), set, close-outs (explained every time: break all at once), current (never "rip"),
// land wind / sea wind / side wind, smooth / bumpy / messy, weak or light / medium / strong, low / mid / high tide, "Could be 3 to 15" for every range, "unsure" for an early forecast.
//
// What the words stand on (research/wording.md, sets.md, close_outs.md, currents.md, crowds.md):
//   size       the bigger waves of a set. On 8 days in 10 the real size lies within D.at_beach times ours
//   sets       average wait. Single waits run from a fifth to twice of it, so the calm can fool people: before() says so
//   shape      the chance that the whole beach closes out, our weakest forecast: words only, never numbers
//   current    never measured here, good to a factor of 1.5: words only
//   crowd      numbers only for beaches with real counts, a word for the others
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
  const HOSPITAL = [37.103, -8.674];                                                             // session.HOSPITAL, Lagos
  const BODY = [[.25, "flat"], [.5, "ankle to knee high"], [.75, "knee to waist high"], [1, "waist to chest high"], [1.3, "chest high"], [1.6, "shoulder to head high"],
    [2, "just over head high"], [2.5, "over head high"], [3.2, "well over head high"], [99, "twice head high or more"]];      // the limits of build.BODY
  const WAY = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

  // ---------- small tools ----------
  const lerp = (x, pts) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
      if (x <= x2) return y1 + (y2 - y1) * (x - x1) / (x2 - x1);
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
  // {fit 0-1, side: small / right / big, over: more than the beach holds at this level}
  function sizeFor(q, id, face) {
    const c = curve(q), fit = lerp(face, c), best = c.filter(p => p[1] === 1), max = (P.spots[id].max_face || {})[q.level];
    return {fit, side: fit >= .8 ? "right" : face < best[0][0] ? "small" : "big", over: max && face / max >= 1.1};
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
  const stage = part => part < .25 ? "low" : part > .75 ? "high" : "mid";
  // How well this stage of the tide suits the beach, 0-1, as in model.fit(). Needs "tide" of spots.json in D.spots, else null
  const tideFit = (id, part) => spots[id].tide ? lerp(part, [[.1, spots[id].tide[0]], [.5, spots[id].tide[1]], [.9, spots[id].tide[2]]]) : null;
  function likes(id) {
    if (!spots[id].tide) return null;
    const good = ["low", "mid", "high"].filter((_, k) => spots[id].tide[k] >= .85);
    return good.length === 3 ? "any tide" : good.length === 2 ? `${good[0]} to ${good[1]} tide` : `${good[0]} tide`;
  }

  // ---------- current ----------
  const OUT = {"left end": "at the left end", "right end": "at the right end", "both ends": "at both ends", "middle channels": "through gaps in the middle"};
  const FORCE = ["weak", "medium", "strong", "dangerous"];
  function flow(day, id, n) {                                   // {force 0-3, side: left / right / null, out: where it leaves the beach or null}
    const c = day.current && day.current[id][n];
    return c ? {force: c[2], side: Math.abs(c[0]) < .2 ? null : c[0] > 0 ? "right" : "left", out: c[1] < .1 ? null : OUT[c[3]] || null, along: Math.abs(c[0])} : null;
  }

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
      if (r[6] === 0) return r[0] < .3 ? {title: "Too flat to learn", text: "The waves are too weak to push a board.", tone: null}
        : {title: "Too big for beginners", text: `${waves}: stay on the sand.`, tone: "danger"};
      return null;
    }
    if (shut && q.level === "intermediate") return {title: "Stay out of the water", text: "Official warning for dangerous waves: not a day for your level.", tone: "danger"};
    if (q.level === "intermediate" && spots[id].levels.includes("advanced") && !spots[id].levels.includes(q.level)) return {title: "Not for intermediates", text: "Rocks, steep waves or a difficult way in: for advanced surfers.", tone: "danger"};
    if (!spots[id].levels.includes(q.level)) return spots[id].levels.includes("expert") ? {title: "Experts only", text: "The waves break right next to rocks.", tone: "danger"}
      : {title: "Too easy for you", text: "The waves here are nearly always for beginners.", tone: null};
    const usual = curve(q, P.levels[q.level].board), much = r[0] > usual[4][0] && lerp(r[0], usual) < .1, s = sizeFor(q, id, r[0]);
    if (much || r[0] / P.spots[id].max_face[q.level] >= 1.2) return {title: "Too big for you here", text: `${waves} are ${much ? "too much for your level" : "more than this beach is good for"}.`, tone: "danger"};
    return s.side === "big" && s.fit < .1 ? {title: "Too big for your board", text: `${waves} need a different board.`, tone: "care"} : null;
  }

  // ---------- the facts ----------
  const FACTS = {
    size(q, day, id, n) {
      const r = day.h[id][n], face = r[0], s = sizeFor(q, id, face), body = cap(size(face)), rh = day.rhythm && day.rhythm[id][n], beginner = q.level === "beginner";
      const out = stop(q, day, id, n), value = m1(face) + " m", make = (note, tone) => fact("size", "wave", "Wave size", value, note, tone);
      if (face < .25) return make("Flat: nothing to ride", null);
      if (out && s.side === "big") return make(`${body}. ${beginner ? "Too big for beginners" : out.title}`, out.tone);
      if (out && out.tone === "danger") return make(`${body}. Size is not the problem here`, null);
      if (beginner) return s.side === "small" ? make(`${body}. Tiny but fine for learning`, "ok") : s.side === "right" ? make(`${body}. A good size to learn`, "good")
        : make(`${body}. Only with an instructor`, "care");
      const most = rh && rh[6] > face + .1 ? `The biggest each hour: about ${m1(rh[6])} m` : `Could be ${likely(day, id, [n])}`;
      if (s.side === "small") return make(`${body}. ${s.fit >= .35 ? "A bit small" : "Too small"} for you`, s.fit >= .35 ? "ok" : null);
      return make(`${body}. ${most}`, s.side === "right" && !s.over ? "good" : "care");
    },
    sets(q, day, id, n) {
      const rh = day.rhythm && day.rhythm[id][n], face = day.h[id][n][0];
      if (!rh || face < .25) return null;
      return fact("sets", "sets", "Sets", `About every ${Math.round(rh[0])} min`, q.level === "beginner" || face < .6 ? "A set is 2 to 4 bigger waves in a row. Between sets they are smaller"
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
      return make(S.parts.slice(0, 2).some(p => !p[1].startsWith("both")) ? S.parts.slice(0, 2).map(([a, b]) => `${cap(a)}: ${b.split(",")[0]}`).join(". ") : "You can ride to both sides", null);
    },
    shape(q, day, id, n) {
      const r = day.h[id][n], feel = day.feel && day.feel[id][n], beginner = q.level === "beginner" && !stop(q, day, id, n);
      if (r[0] < .25) return null;
      const make = (icon, value, note, tone) => fact("shape", icon, "Close-outs", value, note, tone);
      if (spots[id].closes === null) return make("peel", "Rare", "Waves rarely break all at once here, because the rock shapes them", "ok");
      if (r[9] >= .6) return make("closeout", "Most waves", beginner ? "Most break all at once: stay in the white water near the sand" : "Most break all at once along the beach: hardly anything to ride", "care");
      if (r[9] >= .35) return make("closeout", "Some waves", beginner ? "These break all at once: stay in the white water near the sand" : "These break all at once: choose waves that break from one side", "care");
      if (feel && feel[3]) return make("closeout", "Possible at low tide", "At low tide a wave can break all at once, with nothing to ride", beginner ? "ok" : "care");
      if (beginner) return make("peel", "Few", "Probably only a few waves break all at once", "ok");
      return r[9] >= .15 ? make("peel", "The biggest waves", "They can break all at once. The others probably give you a ride", "ok") : make("peel", "Few", "Probably only a few waves break all at once, with nothing to ride", "ok");
    },
    power(q, day, id, n) {
      const feel = day.feel && day.feel[id][n], r = day.h[id][n];
      if (!feel || r[0] < .25) return null;
      const k = feel[1], arms = armsFor(q, id, r[0], r[5]), value = ["Gentle", "Medium", "Strong", "Very strong"][k], make = (note, tone) => fact("power", "power", "Wave power", value, note, tone);
      if (q.level === "beginner") return !k && stop(q, day, id, n) ? make("A soft push", null) : make(["A soft push, right for learning", "Pushes hard for a beginner", "Breaks hard: not for beginners", "Breaks very hard: not for beginners"][k], ["good", "care", "danger", "danger"][k]);
      if (arms < .2) return make("Far too much for your paddling fitness", "danger");
      if (arms < .9) return make("A lot of power, and a lot of paddling for you", "care");
      return make(["A soft push, easy to handle", "Enough push to ride well", "Breaks hard: after a fall you can be under water for a moment", r[0] >= 2 ? "Breaks very hard: you stand up on a fast, steep wave" : "Breaks very hard: after a fall you can be under water for long"][k],
        ["ok", "good", ...(q.level === "intermediate" ? ["care", "danger"] : ["ok", q.level === "expert" ? "ok" : "care"])][k]);
    },
    wind(q, day, id, n) {
      const r = day.h[id][n], s = surface(day, id, n), word = windWord(r[1]), rough = lerp(force(r), r[4] === "n" ? ONSHORE : ACROSS);
      const [icon, kind, way] = WIND[r[4]], value = `${cap(word)} ${kind}`, tone = s > .7 ? "good" : s > .45 ? "ok" : "care", state = texture(s), waves = state === "ruined" ? "no clean waves left" : `${state} waves`;
      const make = (i, value, note, t) => fact("wind", i, "Wind", value, note, t);
      if (r[1] < 6) return make("wind", "Hardly any wind", `${r[1]} km/h${r[2] >= 14 ? `, gusts of ${r[2]}` : ""}: ${waves}`, tone);
      if (q.level === "beginner" && r[4] === "x" && r[1] >= 25) return make(icon, value, `${r[1]} km/h from the land: it pushes you out to sea`, "danger");
      const lee = r[4] !== "x" && s > .7 && s - rough > .15;
      return make(icon, value, `${cap(compass(r[3]))} wind${lee ? "" : ` ${way}`}, ${r[1]} km/h${lee ? ", but sheltered here" : ""}: ${waves}`, tone);
    },
    tide(q, day, id, n) {
      const t = tideAt(day, n), like = likes(id), fits = t && tideFit(id, t.part);
      if (!t) return null;
      const icon = t.at ? `tide-${t.at[2]}` : t.up ? "tide-up" : "tide-down", when = x => clock((x[0] + 1440) % 1440);
      const value = t.at ? `${cap(t.at[2])} tide` : `${cap(stage(t.part))} tide, ${t.up ? "rising" : "falling"}`;
      const turn = t.at ? `${t.at[2] === "low" ? "Lowest" : "Highest"} at ${when(t.at)}` : t.next ? `${cap(t.next[2])} tide at ${when(t.next)}` : "";
      return fact("tide", icon, "Tide", value, [turn, like && `This beach is ${like === "any tide" ? "good" : "best"} at ${like}`].filter(Boolean).join(". "), fits === null ? null : fits >= .85 ? "good" : fits >= .65 ? "ok" : "care");
    },
    current(q, day, id, n) {
      const c = flow(day, id, n), beginner = q.level === "beginner", out = stop(q, day, id, n);
      if (!c) return null;
      const value = cap(FORCE[c.force]) + (c.side && c.force && c.force < 3 ? `, to the ${c.side}` : ""), end = /(left|right) end/.test(c.out);
      const tone = beginner ? ["ok", "care", "danger", "danger"][c.force] : ["good", "ok", "care", "danger"][c.force];
      const note = !c.force ? "Not much now, but every beach can have a current out to sea" : beginner ? `${c.out ? `Runs out to sea ${c.out}` : "It can pull you out to sea"}: stay ${out && out.tone === "danger" ? "on the sand" : "where you can stand"}`
        : c.force === 3 ? `Faster than most can paddle. ${c.out ? `Runs out ${c.out}` : "It can pull you out to sea"}` : c.side ? `Seen from the sand. ${c.out ? `Runs out to sea ${c.out}` : "It can also pull you out to sea"}`
        : c.out ? `Runs out to sea ${c.out}${end ? ", seen from the sand" : ""}` : "It can pull you out to sea, in no fixed place";
      return fact("current", "current", "Current", value, note, tone);
    },
    crowd(q, day, id, n) {
      const c = day.crowd && day.crowd[id][n], seen = spots[id].watched, f = flow(day, id, n);
      if (!c) return null;
      const known = spots[id].counted, icon = "crowd-" + (c[3] + 1), some = c[0] >= 3, number = known && some ? `about ${five(c[0])}` : "";
      const word = c[3] === 2 ? "Busy" : c[3] === 1 ? "Some people" : some || !known ? "Quiet" : "Hardly anyone";
      const today = seen && seen.people != null && seen.date === day.d && Math.abs(minutes(seen.time) - 60 * H[n]) <= 60;
      const alone = c[0] < 1.5 && f && f.force >= 2;
      const note = today ? `${seen.people} surfers counted at ${seen.time} today` : alone ? "Perhaps nobody to help you: don't go in alone" : !known ? "Our guess: nobody has counted surfers here yet"
        : some ? `Surfers in the water, whole beach. Could be ${five(c[1])} to ${five(c[2])}` : `Surfers in the water, whole beach. Could be up to ${five(Math.max(c[2], 2))}`;
      return fact("crowd", icon, "Crowd", number ? `${word}, ${number}` : word, note, alone ? "care" : ["good", "ok", "care"][c[3]]);
    },
    paddle(q, day, id, n) {
      const r = day.h[id][n], x = day.session && day.session[id][n], f = flow(day, id, n), out = stop(q, day, id, n);
      if (q.level === "beginner") return out && out.tone === "danger" ? fact("paddle", "paddle", "Where to stand", "On the sand", "Not a beach or an hour for beginners", "danger")
        : r[0] < .25 ? null : fact("paddle", "paddle", "Where to stand", "Waist deep at most", "Ride the white water, the foam of a broken wave, to the beach", f && f.force >= 2 ? "care" : "ok");
      if (!x || !f || main === "beginner" || !spots[id].levels.includes(q.level)) return null;
      // Effort as in session.effort(): the way out plus holding your place against the current, at this person's speed (paddle fitness: our judgement)
      const speed = SPEED[q.level] * P.paddle[q.paddle].skill / P.paddle[P.levels[q.level].paddle].skill, k = SPEED[main] / speed, t = x[1] * k, dives = Math.round(x[2] * k), hold = f.along / speed;
      const hard = t > 9 || hold >= .45 || dives > 25, easy = t < 4 && hold < .3, min = Math.max(1, Math.round(t));
      const way = !x[1] ? "Breaks where you can still stand" : `${min} min out, ${dives < 2 ? "almost no waves" : `${dives} waves`} to get through`, join = x[1] ? ", then" : ", but with";
      if (f.force === 3) return fact("paddle", "paddle", "Paddling out", "No way out", "The current is faster than you can paddle", "danger");
      if (out && out.tone === "danger") return null;
      return fact("paddle", "paddle", "Paddling out", hard ? "Hard work" : easy ? "Easy" : "Medium", hold >= .45 ? `${way}${join} you paddle to stay in place` : hold >= .3 ? `${way}${join} a little paddling to stay in place` : f.force >= 2 ? `${way}. Watch the current` : way,
        hard || f.force === 3 ? "care" : easy && f.force < 2 ? "good" : "ok");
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
  const gap = r => r[0] == null && r[1] == null ? "No forecast for this hour" : r[0] == null ? "No wave forecast for this hour" : "No wind forecast for this hour";

  function at(day, h, spot, who) {
    const r = day.h[spot] && day.h[spot][h];
    if (!r || !covered(r)) return {ok: false, why: r ? gap(r) : "No forecast for this hour"};
    const q = person(who), out = {ok: true, stop: stop(q, day, spot, h)};
    for (const key in FACTS) out[key] = FACTS[key](q, day, spot, h);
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

  // size, wind speed, crowd: mean of the window. wind side: the most frequent. current: the worst hour, as in the four lines. tide: its turn, or where it stands half way
  function row(day, spot, who, win) {
    const q = person(who), N = hoursOf(q, day, spot, win);
    if (!N.length) return null;
    const mid = middle(N), R = N.map(n => day.h[spot][n]), face = day.h[spot][mid][0], speed = Math.round(mean(R.map(r => r[1]))), get = key => FACTS[key](q, day, spot, mid);
    const cell = (icon, label, text, tone) => ({icon, label, text, tone}), now = day.crowd && day.crowd[spot][mid];
    const near = worst(N, n => -Math.abs(day.h[spot][n][0] - face)), kinds = R.map(r => r[4]), kind = kinds.reduce((a, k) => kinds.filter(x => x === k).length > kinds.filter(x => x === a).length ? k : a);
    const score = mean(N.map(n => surface(day, spot, n))), blow = N.map(n => FACTS.wind(q, day, spot, n)).find(w => w.tone === "danger");
    const word = windWord(speed);
    const wind = cell(speed < 6 ? "wind" : WIND[kind][0], "Wind", speed < 6 ? "Hardly any wind" : `${cap(word)} ${WIND[kind][1]}`,
      blow ? "danger" : score > .7 ? "good" : score > .45 ? "ok" : "care");
    const C = N.map(n => day.crowd && day.crowd[spot][n]).filter(Boolean), people = now ? now[0] : 0, full = now ? now[3] : 0;       // the hour the page of the beach opens with
    const crowd = !C.length ? null : cell("crowd-" + (full + 1), "Crowd", ["Quiet", "Some people", "Busy"][full] + (spots[spot].counted && people >= 2.5 ? `, about ${five(people)}` : ""), ["good", "ok", "care"][full]);
    const way = sides(day, q, spot), direction = way && face >= .25 ? cell(way.way, "Left or right", way.value, way.front === null ? null : way.front ? "good" : "ok") : null;
    const pull = day.current ? FACTS.current(q, day, spot, worst(N, n => (flow(day, spot, n) || {force: -1}).force)) : null;
    const turn = N.map(n => tideAt(day, n)).find(t => t && t.at), t = tideAt(day, mid), tide = get("tide");
    return {
      size: Object.assign(cell("wave", "Wave size", m1(face) + " m", FACTS.size(q, day, spot, near).tone), {range: likely(day, spot, N).replace(" to ", "–")}), wind, crowd, direction,
      current: pull && cell("current", "Current", pull.value.split(",")[0] + " current", pull.tone),
      tide: !t ? null : turn ? cell(`tide-${turn.at[2]}`, "Tide", `${cap(turn.at[2])} at ${clock((turn.at[0] + 1440) % 1440)}`, tide.tone) : cell(t.up ? "tide-up" : "tide-down", "Tide", `${cap(stage(t.part))} tide, ${t.up ? "rising" : "falling"}`, tide.tone),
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
    if (surface(day, id, next) < surface(day, id, k) - .12) return "there is too much wind";
    return tide && then && Math.abs(then.part - tide.part) > .12 ? `the tide is too ${then.part > tide.part ? "high" : "low"}` : null;
  }

  function verdict(day, spot, who, win, score) {
    const q = person(who), L = P.levels[q.level], N = hoursOf(q, day, spot, win), beginner = q.level === "beginner";
    const sure = confidence(q, day, spot, N);
    if (!N.length) return {word: "Not today", caution: "No forecast for these hours.", why: "There is no forecast for these hours.", limits: null, confidence: {word: "Low", note: "The forecast for waves or wind is missing."}};
    const n = middle(N), R = N.map(k => day.h[spot][k]), face = mean(R.map(r => r[0])), period = mean(R.map(r => r[5])), s = sizeFor(q, spot, face), fits = range(q, spot, period, face, score);
    const from = H[N[0]], to = H[N[N.length - 1]] + 1, waves = `waves of ${m1(face)} m`;
    const F = {wind: FACTS.wind(q, day, spot, n), crowd: FACTS.crowd(q, day, spot, n), direction: FACTS.direction(q, day, spot, n)};
    const force = Math.max(...N.map(k => (flow(day, spot, k) || {force: -1}).force)), closing = mean(R.map(r => r[9])), clean = mean(N.map(k => surface(day, spot, k)));
    const red = official(day, spot, 60 * from, 60 * to, "waves").some(w => w.level === "orange" || w.level === "red");
    const no = stop(q, day, spot, n);

    if (no || score == null || score < L.least) {
      const off = !fits ? s.side : face < fits[0] ? "small" : face > fits[1] ? "big" : "right", arms = armsFor(q, spot, face, period);
      const why = no ? `${no.title}. ${no.text}`
        : off === "small" ? `Too small for you: ${waves}.` : force === 3 ? "The current is dangerous here at these hours." : clean <= .45 ? `Too much wind: ${Math.round(mean(R.map(r => r[1])))} km/h ${WIND[day.h[spot][n][4]][2]}.`
        : off === "big" ? `Too big for you here: ${waves}.` : closing >= .5 ? "Too big for this beach: most waves break all at once." : arms < .9 && force >= 2 ? `The current is too strong for you with ${waves}.` : arms < .7 ? `Too much power for you: ${waves}.` : "No good hour: waves, wind and tide are never right at the same time.";
      return {word: "Not today", why, caution: why, limits: (!no || /^Too (big|flat)/.test(no.title)) && fits && off !== "right" ? `Good for you ${off === "small" ? `from ${m1(Math.max(fits[0], Number(m1(face)) + .1))} m` : `up to ${m1(Math.min(fits[1], Number(m1(face)) - .1))} m`}.` : null, confidence: sure};
    }

    const picks = day.picks[q.level], b = day.best[q.level][spot], same = b && b[0] === from && b[1] === to && Math.abs(b[2] - score) <= .6, odds = same && picks.odds && picks.odds[spot], plan = picks.plan && picks.plan[spot];
    const good = odds ? odds[0] >= .5 && odds[1] <= .2 : score >= GO;
    const word = red || force === 3 || beginner && force === 2 ? "Look first" : good && !(plan && same && plan.thunder) ? "Go" : "Maybe";

    // Why, as a friend would say it: the size first, then the best thing beside it, then what speaks against it
    const board = q.board !== L.board && s.side === "right" && lerp(face, curve(q, L.board)) < .8, rides = {fish: "fish", shortboard: "shortboard", hybrid: "hybrid", longboard: "longboard", foam: "foam board"}[q.board];
    const fit = board ? `a good size for your ${rides}` : beginner ? {small: "tiny but fine for learning", right: "a good size to learn", big: "big for a beginner"}[s.side] : s.side === "right" ? "a good size for you" : `a bit ${s.side} for you`;
    const first = `${clean > .85 ? "Smooth " : ""}${m1(face)} m waves, ${fit}`, way = F.direction && sides(day, q, spot), heavy = beginner && L.learn && L.learn[q.board] < .9 && `learning is hard on a ${rides}: take a foam board`;
    const plus = [way && way.front && "you ride facing them", F.wind.note.includes("sheltered") && clean > .85 && "the beach is sheltered from the wind"].filter(Boolean);
    const minus = [red && "there is an official warning for waves", force === 3 && "the current is dangerous", force === 2 && "the current is strong", heavy, armsFor(q, spot, face, period) < .7 && "it takes a lot of strength", closing >= .35 && "some waves break all at once", !beginner && way && way.front === false && "you ride with your back to the wave",
      clean <= .7 && `the wind makes the waves ${clean > .45 ? "bumpy" : "messy"}`, F.crowd && F.crowd.icon === "crowd-3" && "it gets busy"].filter(Boolean);
    const borderline = word === "Maybe" && !minus.length && s.side === "right", blow = Math.round(mean(R.map(r => r[2])));
    // A middling score needs its reason, also when nothing is really wrong
    if (score < 5.5 && !minus.length) minus.push(...[clean <= .92 && blow >= 14 && `there are gusts of ${blow} km/h`, period < 9.5 && `the waves are weak, only ${Math.round(period)} seconds apart`].filter(Boolean));
    if (borderline && spots[spot].tide && tideAt(day, n) && tideFit(spot, tideAt(day, n).part) < .8) minus.push("the tide is not ideal");
    if (!borderline && !minus.length) plus.push(...[!force && "the current is weak", F.crowd && F.crowd.tone === "good" && "it’s quiet"].filter(Boolean));      // beside a strong current an empty beach is no advantage
    const facts = /^(the current is strong|it gets busy|you ride with|the tide|there are gusts|the waves are weak)/, serious = minus.filter(x => !facts.test(x) || beginner && /^the current/.test(x)).slice(0, 2).join(" and ");      // the rest stands beside it as a fact
    const against = minus.slice(0, 2).join(" and "), extra = borderline || against.length > 60 ? "" : plus.slice(0, against ? 1 : 2).join(" and ");
    const tail = extra && against ? `. ${cap(extra)}, but ${against}` : extra ? `. ${cap(extra)}` : !against ? "" : s.side === "right" ? `, but ${against}` : `. ${cap(against)}`;

    const until = win && win.until || (clock(60 * to) < day.surf_light[1] ? clock(60 * to) : day.surf_light[1]), then = beginner || until === day.surf_light[1] && 60 * to >= minutes(until) ? null : after(q, day, spot, N);      // a learner needs one rule for the tide: the hours
    return {word, why: `${first}${tail}.`, caution: [s.side !== "right" && cap(fit), serious && cap(serious)].filter(Boolean).map(x => x + ".").join(" "),
      limits: then ? `After ${until} ${then}.` : null, confidence: sure};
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
    return {word, note: ((day.conf === "low" ? "Still unsure: look again the day before." : P.spots[id].unseen ? "None of us has checked the forecast here yet." : "") + waves).trim() || "Hardly any waves in every forecast."};
  }

  // ---------- before you get in ----------
  const DUMP = "waves breaking hard on the sand", OUTSIDE = "currents out to sea";
  const PLAIN = [[/^Backwash and waves onto the stones at high tide, shallow banks/, "At high tide waves bounce back off the beach and run onto the stones. Shallow sandbanks"], [/Leave the wedge to the/, "Leave the steep wave under the east cliff (the wedge) to the"],
    [/Rips pull north and out/, "Currents pull north and out to sea"], [/^Rip runs out/, "A current runs out to sea"], [/rips along the point/, "currents along the rocks"], [/rips when big/, "currents out to sea when the waves are big"], [/^Rips when it is big/, "Currents out to sea when the waves are big"], [/strong rips/gi, "strong currents"], [/\brips\b/gi, OUTSIDE], [/\bthe rip\b/gi, "a current out to sea"],
    [/shore dump/gi, DUMP], [/in the shore break/, "where the waves reach the sand"], [/, clean-up sets/, ". Now and then much bigger waves break further out"], [/closeouts at low\b/gi, "waves breaking all at once at low tide"], [/Long lulls, then large sets/, "Long calm times, then much bigger waves"],
    [/Rockfall:/, "Stones can fall:"], [/^Take-off in front of a rock, shallow boulders/, "You start right in front of a rock, with big stones just under the water"], [/at the take-off/, "where you start"], [/tight take-off/gi, "little room to start"], [/crowded take-off/, "many people where you start"], [/in the line-up/, "where surfers wait"],
    [/strong bodyboard crew/, "many bodyboarders"], [/^Breaks towards rocks/, "Waves run towards rocks"], [/^Remote,/, "Far from any help,"], [/submerged rocks/, "rocks under the water"], [/Hidden rocks, some never show/, "Rocks under the water, some never show"], [/around the stack/, "around the tall rock in the water"],
    [/at the entry/, "where you get in"], [/boulders/gi, "big stones"], [/\burchins/g, "sea urchins"], [/boats on the slipway/, "boats on the ramp"], [/sideways current/gi, "current along the beach"], [/when the swell is up/, "when the waves are big"], [/Scattered rock\b/, "Single rocks"],
    [/in southerly storms/, "when a storm comes from the south"], [/school crowds/, "many surf schools"], [/Shallow ledge/, "Shallow rock"], [/^Breakwater and/, "Harbour wall and"], [/boat channel/, "boats passing"]];      // what guides say, for people who have never heard it
  // The hazard line of the beach. What the current and "not alone" lines say already is left out
  function hazard(id, current, alone, face) {
    let text = spots[id].hazard || "";
    // What only happens in bigger waves is left out on a small day
    if (face < 1) text = text.replace(/Long lulls, then large sets\. ?|,? ?\b(rips when (it is )?big|clean-up sets)|Strong sideways current when the swell is up\. ?/gi, "");
    if (face < .7) text = text.replace(/,? ?\bshore dump( at high tide)?/gi, "");
    text = text.replace(/^[,. ]+/, "");
    if (current) text = text.replace(/\bstrong (sideways |)(rips?|currents?)/gi, "$1$2").replace(/(^|[.,] )(rips?|currents?)(?=[.,])(, |)/gi, (all, a, b, c) => a === ", " ? c : a);
    if (alone) text = text.replace(/:? ?never alone\.?/gi, m => m[0] === ":" ? "." : "").replace(/ and nobody around/, "");
    for (const [a, b] of PLAIN) text = text.replace(a, b);
    return !text.trim() ? "" : text.trim().replace(/\s+/g, " ").replace(/(^|\. )([a-z])/g, (all, a, b) => a + b.toUpperCase()).replace(/([^.])$/, "$1.");
  }
  // The car park and, where it matters, the state of the road, from the beach guide
  function road(id) {
    const all = ((spots[id].more || {}).access || "").replace(/~/g, "about ").replace(/(\d)-(\d)/g, "$1 to $2").replace(/([a-z)]\.) (?=[A-Za-z])/g, "$1\n").split("\n").map(cap);
    const bad = [/4x4|normal (car|rental)/, /one lane|closure|dirt track/], find = re => all.find(x => re.test(x)), rough = bad.map(find).find(Boolean), park = find(/\bpark/i) || find(/walk/) || all[0];
    return {text: rough && /4x4/.test(rough) && rough !== park ? `${park} ${rough}` : park || ""};
  }

  // win: the session, if known. Then the current and warnings are the worst of it, and the drive is for its first hour
  function before(day, h, spot, who, win) {
    const q = person(who), s = spots[spot], r = day.h[spot][h], beginner = q.level === "beginner", hour = H[h], list = [];
    const N = win && win.from != null ? hoursOf(q, day, spot, win) : [h], start = win && win.from != null ? win.from : hour, end = win && win.from != null ? win.to : hour + 1;
    const add = (icon, title, text, tone, href) => list.push(Object.assign({icon, title, text, tone: tone || null}, href ? {href} : {}));
    const hard = N.length ? worst(N, n => (flow(day, spot, n) || {force: -1}).force) : h, ok = covered(r), c = ok && flow(day, spot, hard), no = ok && stop(q, day, spot, h), rh = day.rhythm && day.rhythm[spot][h], people = day.crowd && day.crowd[spot][h];
    const b = day.best[q.level] && day.best[q.level][spot], plan = b && start < b[1] && end > b[0] && ((day.picks[q.level].plan || {})[spot]) || {}, watch = plan.watch || [];
    const told = re => watch.some(x => re.test(x)), stay = no && no.tone === "danger";

    if (stay) add("warning", no.title, no.text, "danger");
    const W = official(day, spot, 60 * start, 60 * end);
    for (const w of W) add("warning", `Official ${w.level} warning: ${w.kind}`, `From the weather service, ${w.from.slice(5, 10).split("-").reverse().join("/")} ${w.from.slice(11)} to ${w.to.slice(5, 10).split("-").reverse().join("/")} ${w.to.slice(11)}.${w.kind === "waves" && w.level !== "yellow" ? " Look from the cliff, not from the rocks." : ""}`,
      w.level === "yellow" ? "care" : "danger", "https://www.ipma.pt");
    if (told(/^Thunder/)) add("warning", "Thunderstorms possible", "Get out at the first thunder. Wait 30 minutes after the last one.", "danger");
    const along = c ? day.current[spot][hard][0] : 0, zones = ((D.maps || {})[spot] || {}).no || [];
    const rocks = c && c.force >= 2 && !beginner && Math.abs(along) >= .3 && zones.some(z => /rock|reef|boulder|cliff/i.test(z.n) && Math.abs(z.p[0]) > 60 && z.p[0] > 0 === along > 0);
    if (c && c.force >= (beginner ? 1 : 2)) add("current", `${cap(FORCE[c.force])} current${rocks ? " towards the rocks" : ""}${(flow(day, spot, h) || c).force < c.force ? ` at ${clock(60 * H[hard])}` : ""}`, `${c.side ? `To the ${c.side}, seen from the sand${c.out ? `, and out to sea ${c.out}` : ""}` : c.out ? `Out to sea ${c.out}` : "It can pull you out to sea"}.${
      stay ? "" : ` If it pulls you out: ${beginner ? "hold on to your board and " : ""}paddle sideways, never against it.`}`, c.force === 3 ? "danger" : beginner ? c.force === 1 ? null : "danger" : null);
    if (ok && beginner && r[4] === "x" && r[1] >= 25) add("offshore", "Wind blows out to sea", "It can push you away from the beach. Go no deeper than your waist.", "danger");
    if (told(/^New long/)) add("sets", "Rare, much bigger waves", "They are the first of a new swell. Watch the sea for longer before you go in.");
    const top = N.length ? worst(N, n => day.h[spot][n][0]) : h, much = ok && !stay && told(/^Swell builds/) && sizeFor(q, spot, day.h[spot][top][0]);
    if (much && much.side === "big" && much.fit < .5) add("sets", "Waves are getting bigger", `${m1(day.h[spot][top][0])} m by ${clock(60 * H[top])}: too big for you.`);
    if (told(/^Fog/)) add("warning", "Fog likely", "If you can't see the waves from the beach, stay out.", "care");
    const alone = people && people[0] < 1.5 && P.spots[spot].current >= 2;
    if (alone) add("crowd-1", "Don't go in alone", "There is probably nobody else to help you.");
    const danger = hazard(spot, c && c.force >= (beginner ? 1 : 2), alone, ok ? r[0] : 9);
    if (danger) add(/rock|reef|boulder|ledge|stone|breakwater/i.test(danger) ? "rocks" : "warning", "Good to know here", danger);
    if (told(/^Rain in/)) add("rain", "Water may be dirty", watch.find(x => /^Rain in/.test(x)));


    if (!beginner && s.closes == null && N.some(n => day.sea[n] < -.8)) add("tide-low", "Shallow water over rock", "Most of all near low tide. Surf where others surf, and never fall head first.");
    if (!stay) {

      const way = wayOut(day, h, spot, q.level);
      add(beginner ? "check" : "paddle", way.title, way.text, way.tone);
      if (way.back) add("map", "Way back in", way.back);
    }
    if (day.wear) {
      const [, thick, rest] = day.wear.match(/^(\d\/\d)?(.*)$/), air = day.air[h];
      add("wetsuit", thick ? `${thick} wetsuit${rest}` : cap(rest), `Water ${day.water} °C${air == null ? "" : `, air ${air} °C`}.`);
    }
    if (s.park) { const x = road(spot); add("parking", "Car park", x.text, null, `https://www.google.com/maps/dir/?api=1&destination=${s.park[0]},${s.park[1]}`); }
    const help = helpAt(spot), month = Number(day.d.slice(5, 7));
    if (help) add("phone", help.name, `${help.number}, ${help.hours}.`, null, "tel:+351" + help.number.replace(/ /g, ""));
    add("hospital", "Emergency: call 112", `${month < 6 || month > 9 ? "No lifeguards in winter." : "There may be no lifeguard."} Hospital in Lagos, about ${hospital(spot)} min by car.`, null, "tel:112");
    const rank = {danger: 0, care: 1};
    return list.map((x, i) => [rank[x.tone] ?? 2, i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  }

  // {title, text, tone, back}: the way out, or for beginners where to stand. The route is worked out for one hour (way.h): other hours only at the same stage of the tide
  function wayOut(day, h, id, level) {
    const way = day.paddle && day.paddle[level] && day.paddle[level][id], water = z => z < -.8 ? 0 : z <= 0 ? 1 : 2;      // paddle.tide_word()
    if (level === "beginner") return {title: "Where to stand", text: way && way.beginner && !/^(Too big|Not a|Never)/.test(way.beginner) ? way.beginner : "Waist deep at most, away from rocks and other surfers."};
    const holds = way && (Math.abs(way.h - H[h]) <= 1 || water(day.sea[h]) === water(day.sea[H.indexOf(way.h)]));
    const pull = flow(day, id, h), force = pull ? pull.force : 0;
    if (force === 3) return {title: "No good way out now", text: "The current is faster than you can paddle at this hour. Choose another hour or beach.", tone: "danger"};
    if (holds && way.ok && way.levels.includes(level)) return {title: "Way out", text: [way.text, ...(way.warn || [])].join(" ").replace(/\bStrong current/, "Current"), back: way.exit_text};
    if (holds && (way.ok || /^Too big/.test(way.text))) return {title: "Don't paddle out now", text: "The waves are too big for you here.", tone: "danger"};
    return {title: "Way out", text: holds && way.text.replace(/^Watch for ten minutes from the cliff first\. ?/, "") || "We know no good way out for this hour. Watch where others paddle out."};
  }
  const helps = {};
  for (const d of D.days) for (const lv of Object.keys(ROW)) for (const [id, p] of Object.entries((d.picks[lv] || {}).plan || {})) if (p.help) helps[id] = p.help;
  function helpAt(id) {                                         // "Lagos beach patrol 09-17h: 927 389 316"
    const m = (helps[id] || "").match(/^(.*?) (\d\d)-(\d\d)h: ([\d ]+)$/);
    return m && {name: m[1], hours: `${m[2]}:00 to ${m[3]}:00`, number: m[4]};
  }
  const hospital = id => five(5 + 1.6 * Math.hypot((spots[id].park[0] - HOSPITAL[0]) * 111.2, (spots[id].park[1] - HOSPITAL[1]) * 88.7));      // session.plan(), from the car park

  // ---------- setup ----------
  // The sizes are the curves the scores use, so they are true for the beaches we name
  function level(id) {
    if (!has(P.levels, id)) return null;
    const c = curve(person({level: id})), top = c.filter(p => p[1] === 1);
    const detail = `Best at ${m1(top[0][0])}–${m1(top[top.length - 1][0])} m`;
    return {
      beginner: {title: "Beginner", line: "I’m learning in white water and small waves.", detail},
      intermediate: {title: "Intermediate", line: "I catch unbroken waves myself and ride along them.", detail},
      advanced: {title: "Advanced", line: "I paddle out unaided and ride head-high waves.", detail},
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

  return {at, row, verdict, before, lower, level, board, stance, paddleFitness, ask, size, windWord, compass, range: (day, h, spot, who, score) => range(person(who), spot, day.h[spot][h][5], day.h[spot][h][0], score)};
}
// The whole vocabulary of web/icons.js. Only these names are used
surfFacts.icons = ["wave", "sets", "left", "right", "both", "peel", "closeout", "power", "wind", "offshore", "onshore", "crossshore", "tide-up", "tide-down", "tide-high", "tide-low", "current", "crowd-1", "crowd-2", "crowd-3",
  "paddle", "duckdive", "waves-each", "clock", "car", "parking", "wetsuit", "sunset", "sunrise", "warning", "info", "check", "rocks", "camera", "map", "cube", "hospital", "thermometer", "rain", "phone"];
if (typeof module !== "undefined") module.exports = surfFacts;
