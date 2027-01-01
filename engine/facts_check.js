// The words of web/facts.js over every beach, day, hour and kind of surfer:  node engine/facts_check.js [data file, default data/today.json]
// The days are shared out between threads: as many as CHECK_JOBS says, else one per core. What they find is put back in the order of the days.
const {Worker, isMainThread, parentPort, workerData} = require("worker_threads"), os = require("os");
const fs = require("fs"), path = require("path"), root = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/g, "\n");
const surfFacts = require("../web/facts.js"), recommend = require("./recommend.js");
const D = JSON.parse(fs.readFileSync(process.argv[2] || path.join(root, "data/today.json"), "utf8"));
D.maps = JSON.parse(read("data/geo/beachmaps.json"));           // as on the page
const untouched = JSON.stringify(D);
const PEOPLE = [null, {level: "beginner"}, {level: "beginner", stance: "goofy", board: "fish", paddle: "strong"}, {level: "advanced"}, {level: "advanced", stance: "goofy", board: "fish", paddle: "building"},
  {level: "advanced", stance: "regular", board: "longboard", paddle: "strong"}, {level: "advanced", stance: "regular", board: "foam", paddle: "normal"}, {level: "expert"}, {level: "expert", stance: "goofy", board: "shortboard", paddle: "building"},
  {level: "intermediate"}, {level: "intermediate", stance: "goofy", board: "longboard", paddle: "strong"}];
const KEYS = ["size", "sets", "direction", "shape", "power", "wind", "tide", "current", "crowd", "paddle", "waves"], TONES = ["good", "ok", "care", "danger", null], ROW = {beginner: 6, advanced: 7, expert: 8, intermediate: 10};
const wrong = {}, long = {}, found = [];                        // found: [nth, what is wrong] and [nth, which word stands for which number]
let nth = 0;                                                    // the day at work in run(), counted over all its calls
const JARGON = /\b(rips?|off ?shore|on ?shore|cross-?shore|lefts|rights|line-?up|take-?off|shore dump|backwash|overhead|punchy|lulls?|outlook|sets of|closes? out|closing out|blown out)\b/i;      // words a beginner has never heard: research/wording.md

let texts = 0;
const fail = (what, where, text) => { found.push([nth, what, `${where}: ${text}`]); };
const say = (text, max, where) => {                             // one string that people will read
  texts++;
  if (typeof text !== "string" || !text.trim()) return fail("empty text", where, text);
  if (/undefined|null|NaN|Infinity|\[object|\{|\}/.test(text)) fail("broken text", where, text);
  if (/ {2}|^ | $| [,.:]|\.\.|,,|, *\.|\. [a-z]|-0\.0/.test(text)) fail("punctuation", where, text);
  if (/\bsafe\b|\d%|!|\u2014/i.test(text)) fail("forbidden word", where, text);
  if (JARGON.test(text) && !/ Way (out|back in)$/.test(where)) fail("jargon", where, text);
  if (text.length > max) fail(`longer than ${max}`, where, `${text.length} ${text}`);
};
const cell = (c, where) => {
  if (!surfFacts.icons.includes(c.icon)) fail("unknown icon", where, c.icon);
  if (!TONES.includes(c.tone)) fail("unknown tone", where, c.tone);
};

// One voice: the list, the sentence under the score and the facts of the hour the page of the beach opens with (middle() in app.js) use the same words
const words = {};                                               // the same number is always the same word
function agree1(D, F, day, id, who, level, win, row, v, tag) {
  const n = D.hours.indexOf(win ? Math.floor((win.from + win.to) / 2) : 12), f = F.at(day, n, id, who);
  if (!row || !f.ok) return;
  const text = `${v.why} ${v.caution}`.replace(/ Dangerous current from \d\d:\d\d\./, ""), note = x => x ? `${x.value} ${x.note}` : "", differ = (what, bad, card) => bad && fail(`${what}: the page contradicts itself`, tag, `${text} | ${card}`), has = re => re.test(text);
  for (const key of ["size", "wind", "tide", "crowd", "direction"]) if ((row[key] || {}).text !== (f[key] || {}).value) fail(`${key}: list and facts differ`, tag, `${(row[key] || {}).text} / ${(f[key] || {}).value}`);
  // The big answers: the dot and the green stretch stay on the line, and never say the opposite of the words
  for (const key of ["size", "wind", "tide", "current", "paddle"]) {
    const l = (f[key] || {}).lead, g = l && l.good, on = x => x >= 0 && x <= 1;
    if (!l) continue;
    if (!l.value || !l.sub || /undefined|NaN|null/.test(l.value + l.sub)) fail(`${key}: big answer incomplete`, tag, `${l.value} | ${l.sub}`);
    if (l.at != null && !on(l.at) || g && !(on(g[0]) && on(g[1]) && g[0] <= g[1])) fail(`${key}: dot or green off the line`, tag, `${l.at} ${g}`);
    const tone = f[key].tone, edge = tone === "danger" ? -.005 : .02, inside = g && l.at >= g[0] - edge && l.at <= g[1] + edge;
    if (g && l.at != null && (inside && tone === "danger" || !inside && tone === "good" && !(key === "wind" && l.at > .65))) fail(`${key}: dot against the words`, tag, `${l.value}, ${l.sub} (${tone}): ${l.at.toFixed(2)} in ${g.map(x => x.toFixed(2))}`);
  }
  const wind = note(f.wind), gust = text.match(/gusts of (\d+)/), tide = text.match(/(high|low) tide/), power = note(f.power), size = f.size.note, at = text.match(/(strong|dangerous) current(?: at (\d\d))?/i);
  differ("wind", gust && !(/^Gusty/.test(wind) && wind.includes(`gusts of ${gust[1]}`)), wind);
  differ("wind", has(/bumpy waves|waves bumpy/) && !/bumpy/.test(wind) || has(/messy waves|waves messy/) && !/messy|no clean/.test(wind) || has(/^Smooth/) && /bumpy|messy|no clean/.test(wind) || has(/Too much wind/) && /^(Hardly|Light)/.test(wind), wind);
  differ("tide", tide && (!f.tide || !f.tide.value.toLowerCase().startsWith(tide[0]) || f.tide.tone === "good"), note(f.tide));
  if (f.power) differ("power", has(/steep(,| and) fast/) && /^Gentle/.test(power) || has(/weak waves|waves are weak/) && !/^Gentle/.test(power) || /^Gentle/.test(power) && /lot of power/.test(power), power);
  differ("size", has(/good size/i) && !/good size|Could be|biggest/i.test(size), size);
  for (const [said] of text.matchAll(/(a bit|too) (small|big) for (you|this beach|beginners)|(small|big) for a beginner|tiny but fine/gi)) differ("size", !size.toLowerCase().includes(said.toLowerCase()) && !has(/break all at once/), size);
  if (f.crowd) differ("crowd", has(/busy|crowded/) && !/^(Busy|Crowded)/.test(f.crowd.value) || has(/quiet/) && !/^Quiet/.test(f.crowd.value), f.crowd.value);
  if (at) { const card = (F.at(day, at[2] ? D.hours.indexOf(+at[2]) : n, id, who).current || {}).value || ""; differ("current", !card.toLowerCase().startsWith(at[1].toLowerCase()) && !has(/current is too strong/), card); }
  if (f.shape) differ("close-outs", has(/some waves (that )?break all/) && f.shape.value !== "Some waves" || has(/(most|lot of) waves (that )?break all/) && f.shape.value !== "Most waves", f.shape.value);
  const same = (key, word) => { found.push([nth, null, tag, key, word]); };
  if (f.crowd && /\d/.test(f.crowd.value + f.crowd.note.replace(/\d\d:\d\d/, ""))) fail("crowd: words only, no numbers", tag, `${f.crowd.value}: ${f.crowd.note}`);
  const board = JSON.stringify([level, (who || {}).board]), word = size.match(/(small|big) for (you|a beginner)|good size|tiny|Could be|biggest/i);
  if (!f.stop && word && !/this beach/.test(size)) same(`${board} ${f.size.value}`, word[0].replace(/Could be|biggest/, "good size").toLowerCase());
}

function run(D, name, tidy = true) {
  const F = surfFacts(D), R = recommend(D);
  for (const day of D.days) if (++nth % workerData.of === workerData.n) for (const who of PEOPLE) {
    const level = (who || {}).level || (D.levels.includes("advanced") ? "advanced" : D.levels[D.levels.length - 1]), beginner = level === "beginner", wins = {};
    if (tidy) for (const x of R.rank([who], day)) wins[x.spot] = x;
    for (const s of D.spots) {
      const id = s.id, tag = `${name} ${day.d} ${id} ${JSON.stringify(who)}`;
      D.hours.forEach((hour, n) => {
        const r = day.h[id][n], f = F.at(day, n, id, who), where = `${tag} ${hour}h`, flow = day.current && day.current[id][n];
        if (f.ok !== (r[0] != null && r[1] != null)) fail("ok without data", where, JSON.stringify(f));
        if (!f.ok) return say(f.why, 60, where);
        if (f.stop) { say(f.stop.title, 30, where); say(f.stop.text, 80, where); }
        for (const key of KEYS) {
          const x = f[key];
          if (x === undefined) fail("missing key", where, key);
          if (!x) continue;
          say(x.label, 14, where); say(x.value, 22, `${where} ${key}`); say(x.note, 69, `${where} ${key}`); cell(x, where);
          if (x.key !== key) fail("wrong key", where, key);
          if (!long[key] || x.note.length > long[key][1].length) long[key] = [nth, x.note];
        }
        // What must never happen together
        if (F.danger(day, n, id, who) !== (f.current?.tone === "danger" || f.wind?.tone === "danger")) fail("danger() and the words disagree", where, `${f.current?.tone} ${f.wind?.tone}`);
        if (parseFloat(f.size.value) !== Number(r[0].toFixed(1))) fail("wrong size", where, f.size.value);
        if (flow && f.current.tone === "good" && flow[2]) fail("good current that is not weak", where, f.current.value);
        if (flow && beginner && flow[2] >= 2 && f.current.tone !== "danger") fail("strong current for beginners", where, f.current.tone);
        if (flow && flow[2] === 3 && f.current.tone !== "danger") fail("dangerous current", where, f.current.tone);
        if (flow && flow[2] >= 2 && f.paddle && f.paddle.tone === "good") fail("good paddling in strong current", where, f.paddle.note);
        if (flow && Math.abs(flow[0]) >= .2 && / (left|right)$/.test(f.current.value) && f.current.value.endsWith("right") !== flow[0] > 0) fail("current to the wrong side", where, f.current.value);
        if (f.direction && /^You ride (facing|with your back)/.test(f.direction.note)) {
          const lefts = /left/.test(f.direction.value);
          if (f.direction.value === "Both" || !who || !who.stance || /facing/.test(f.direction.note) !== ((who.stance === "goofy") === lefts)) fail("front side", where, `${f.direction.value} ${f.direction.note}`);
        }
        if (/from the land|land wind/.test(f.wind.note + f.wind.value) !== (r[4] === "x") && r[1] >= 6 && !/sheltered/.test(f.wind.note)) fail("wrong wind side", where, f.wind.note);
        if (r[1] < 6 && r[2] < 14 && /no clean|messy/.test(f.wind.note)) fail("rough without wind", where, f.wind.note);
        if (f.wind.tone === "good" && /bumpy|messy|no clean/.test(f.wind.note)) fail("good but rough wind", where, f.wind.note);
        if (level === "intermediate" && flow && flow[2] === 3 && F.verdict(day, id, who, {from: hour, to: hour + 1}, 9).word === "Go") fail("intermediate sent into a dangerous current", where, "");
        if (level === "intermediate" && (day.personal.closed[id] || "")[n] === "1" && !f.stop) fail("intermediate not stopped by an orange warning", where, f.size.note);
        if (!beginner && flow && flow[2] === 3 && F.before(day, n, id, who).some(x => x.title === "Way out")) fail("way out in a current too strong for this level", where, "");
        if (beginner) {
          if (f.waves || /Paddl|dive|get through/.test(f.paddle ? f.paddle.label + f.paddle.note : "")) fail("paddle-out or wave count for beginners", where, "");
          if ((r[ROW.beginner] === 0 || !s.levels.includes("beginner")) && (!f.stop || f.size.tone === "good" && s.levels.includes("beginner"))) fail("beginner not stopped", where, f.size.note);
          if (f.stop && f.stop.tone === "danger" && f.paddle && f.paddle.tone !== "danger") fail("stopped but told where to stand", where, f.paddle.value);
        }
        const adrift = beginner && r[4] === "x" && r[1] >= 25;      // wind that carries a beginner away: stopped at any score
        if (adrift && !(f.stop && f.stop.tone === "danger")) fail("beginner not stopped by wind out to sea", where, f.wind.note);
        if (f.stop && !adrift && r[ROW[level]] > 3 && R.score(who, day, id, hour).score > 3) fail("stopped at a good hour", where, `${f.stop.title} ${r[ROW[level]]}`);
        const list = F.before(day, n, id, who), rank = x => x.tone === "danger" ? 0 : x.tone === "care" ? 1 : 2, all = list.flatMap(x => x.text.split(/(?<=\.) /));
        for (const x of list) { say(x.title, 60, where); say(x.text, 270, `${where} ${x.title}`); cell(x, where); if (x.href && !/^(https:\/\/|tel:)/.test(x.href)) fail("bad link", where, x.href); }
        if (list.some((x, i) => i && rank(list[i - 1]) > rank(x))) fail("order of the checklist", where, list.map(x => x.tone).join());
        if (new Set(list.map(x => x.title)).size < list.length || new Set(all).size < all.length) fail("said twice", where, all.join(" | "));
        if ((list.map(x => `${x.title} ${x.text}`).join(" ").match(/strong (sideways )?currents?|dangerous currents?/gi) || []).length > 1) fail("severity said twice", where, "");
        if (beginner && list.some(x => /way out|paddle out/i.test(x.title + x.text))) fail("way out for beginners", where, "");
      });
      const x = wins[id], win = x && x.from != null ? {from: x.from, to: x.to, until: x.until} : null, score = x ? x.score : null;
      const row = F.row(day, id, who, win), v = F.verdict(day, id, who, win, score);
      for (const key in row || {}) if (row[key]) { say(row[key].text, 26, `${tag} row ${key}`); cell(row[key], tag); }
      const later = win && D.hours.indexOf(win.to), turns = later > 0 && day.light.includes(D.hours[later]) && ((day.current || {})[id] || [])[later];
      if (v.word !== "Not today" && turns && turns[2] === 3 && !/angerous current/.test(v.caution)) fail("dangerous current right after the window, and not a word", tag, v.caution);
      if (tidy) agree1(D, F, day, id, who, level, win, row, v, tag);
      say(v.why, 150, `${tag} why`); if (v.caution !== '') say(v.caution, 150, `${tag} caution`); if (v.limits !== null) say(v.limits, 110, `${tag} limits`); say(v.confidence.note, 90, `${tag} confidence`);
      const need = v.word === "Not today" && (v.limits || "").match(/(from|up to) ([\d.]+) m/), waves = v.why.match(/aves of ([\d.]+)/);
      if (need && waves && (need[1] === "up to" ? +waves[1] <= +need[2] : +waves[1] >= +need[2])) fail("no, though the size fits", tag, `${v.why} ${v.limits}`);
      const go = v.word !== "Not today", odds = win && (day.picks[level].odds || {})[id];
      if (!["Go", "Maybe", "Look first", "Not today"].includes(v.word)) fail("unknown word", tag, v.word);
      if (go && beginner && D.hours.some((h, n) => h >= win.from && h < win.to && !day.h[id][n][6])) fail("beginner sent to a beach rated 0", tag, v.word);
      if (go !== (score >= D.people.levels[level].least) && !(beginner && /^Wind blows out to sea/.test(v.why))) fail("word against the score", tag, `${v.word} ${score}: ${v.why}`);
      if (v.word === "Go" && odds && x.from === day.best[level][id][0] && x.to === day.best[level][id][1] && Math.abs(score - day.best[level][id][2]) < .1 && (odds[0] < .5 || odds[1] > .2)) fail("Go against the odds", tag, odds);
    }
  }
}

function days() {
  run(D, "data");

  // Days that are not in the file: gaps, closed hours, warnings, no detailed week, no data on tides
  const copy = change => { const x = JSON.parse(untouched); x.days = x.days.slice(1, 5); x.days.forEach(change); return x; };
  run(copy(day => { for (const id in day.h) { day.h[id][3][0] = null; day.h[id][5] = day.h[id][5].map((v, i) => i > 0 && i < 4 ? null : v); day.h[id][8][0] = day.h[id][8][1] = null; } }), "gaps", false);
  run(copy(day => { for (const s of D.spots) day.personal.closed[s.id] = "000111222000"; for (const v of day.personal.clean) v.fill(0, 6, 9); for (const id in day.h) day.h[id].forEach((r, n) => { if (n > 5 && n < 9) r[6] = r[7] = r[8] = r[10] = 0; else if (n > 2 && n < 6) r[6] = r[10] = 0; });
    day.warnings = [{area: "FAR", kind: "waves", level: "orange", from: `${day.d}T10:00`, to: `${day.d}T13:00`}, {area: "BJA", kind: "wind", level: "yellow", from: `${day.d}T06:00`, to: `${day.d}T23:00`}]; }), "warnings", false);
  run(copy(day => { for (const k of ["rhythm", "crowd", "session", "current", "feel", "paddle", "warnings"]) day[k] = null; day.tides = []; day.wear = null; day.water = null; day.air = day.air.map(() => null); }), "far", false);
  parentPort.postMessage({texts, found, long, changed: JSON.stringify(D) !== untouched});
}
if (!isMainThread) return days();

const start = Date.now(), of = Math.min(16, +process.env.CHECK_JOBS || os.cpus().length);
const threads = Array.from({length: of}, (_, n) => new Promise((done, lost) => {
  let got = null;
  new Worker(__filename, {workerData: {n, of}, argv: process.argv.slice(2)}).on("message", x => got = x).on("error", lost).on("exit", code => got && !code ? done(got) : lost(new Error(`thread ${n} ended with ${code} and no result`)));
}));
nth = 1e9;                                                      // what follows comes after all days

// Numbers written down twice: the same in the engine?
const nums = text => (text.match(/\d*\.?\d+/g) || []).map(Number).join(), part = (file, from, to) => { const t = read(file), a = t.indexOf(from); return a < 0 ? `no ${from}` : t.slice(a + from.length, t.indexOf(to, a + from.length)); };
for (const [name, mine, engine] of [["LEARN", part("web/facts.js", "const LEARN = ", ";"), part("engine/model.py", 'SIZE = {\n    "beginner": ', "],")], ["SPEED", part("web/facts.js", "const SPEED = ", ";"), part("engine/session.py", "SPEED = ", "}")],
  ["BODY", part("web/facts.js", "const BODY = ", ";"), part("engine/build.py", "BODY = ", ")]")],
  ["ONSHORE", part("web/facts.js", "const ONSHORE = ", ", ACROSS"), part("engine/model.py", "on_ = lerp(v, ", ")\n")], ["ACROSS", part("web/facts.js", "ACROSS = ", ",\n"), part("engine/model.py", "cr = lerp(v, ", ")\n")],
  ["OFFSHORE", part("web/facts.js", "OFFSHORE = ", ";"), part("engine/model.py", "of = lerp(v, ", ")\n")]]) if (nums(mine) !== nums(engine)) fail("another number in the engine", name, `${nums(mine)} / ${nums(engine)}`);

// Our own rules against the engine's answers, where both exist
const F = surfFacts(D), R = recommend(D), agree = {size: [0, 0], ends: [0, 0], range: [0, 0], paddling: [0, 0]}, count = (k, same) => { agree[k][0] += same; agree[k][1]++; };
for (const day of D.days) for (const s of D.spots) {
  for (const who of PEOPLE.slice(3)) if (s.levels.includes(who.level)) for (const h of day.light) {
    const n = D.hours.indexOf(h), said = (R.score(who, day, s.id, h) || {}).reason || "", word = /small for/.test(said) ? /mall for/ : /big for/.test(said) ? /biggest|Could be| big / : /your size|good size/.test(said) ? /biggest|Could be|this beach/ : null;
    if (word) count("size", word.test(F.at(day, n, s.id, who).size.note));
  }
  for (const level of Object.keys(D.people.levels)) {
    const b = day.best[level][s.id], first = day.picks[level].spots[0] === s.id, says = b && (b[4].match(/(Close-outs likelier|Too windy|Too full|Too low) after/) || [])[1];
    if (b && b[2] >= D.people.levels[level].least && s.levels.includes(level)) {
      const mine = F.verdict(day, s.id, {level}, {from: b[0], to: b[1]}, b[2]).limits || "", word = {"Close-outs likelier": /all at once/, "Too windy": /too much wind|the wind makes the waves/, "Too full": /too high/, "Too low": /too low/}[says];
      if (`${String(b[1]).padStart(2, "0")}:00` < day.surf_light[1] && level !== "beginner") count("ends", word ? word.test(mine) : !/^After/.test(mine));
    }
    if (first && day.picks[level].works) { const mine = F.range(day, D.hours.indexOf(Math.floor((b[0] + b[1]) / 2)), s.id, {level}, b[2]); count("range", mine !== null && mine.every((v, i) => Math.abs(v - day.picks[level].works[i]) <= .3)); }
    const plan = (day.picks[level].plan || {})[s.id];
    if (plan && level !== "beginner") { const mine = F.at(day, D.hours.indexOf(Math.floor((b[0] + b[1]) / 2)), s.id, {level}).paddle; if (mine) count("paddling", ({easy: /^Short/, normal: /^Medium/, hard: /^(Hard work|Very hard)/})[plan.paddle.word].test(mine.value)); }
  }
}
for (const [k, [same, all]] of Object.entries(agree)) if (all && same / all < .9) fail("against the engine", k, `${same} of ${all}`);

// The beach guide: what a local tells a friend, not how we found out
const NOTES = /~|\d\.\d{4}|https?:|\b(rips?|bars?|A-frames?|close-?outs?|shore ?(break|dump)|source|survey|unverified|local guide|not known|no cam|official guide|map data)\b/i;
for (const s of D.spots) for (const [key, x] of Object.entries({good: s.good, tip: s.tip, hazard: s.hazard, ...s.more})) for (const text of [].concat(x)) { say(text, 230, `${s.id} ${key}`); if (NOTES.test(text.replace("beach bar", ""))) fail("research note in the guide", `${s.id} ${key}`, text); }

if (F.energy(2.5, 14) !== 2400 || F.energy(1, 8) !== 130) fail("energy", "kJ", `${F.energy(2.5, 14)} ${F.energy(1, 8)}`);      // the same as in check_engine.py
for (const id of ["beginner", "intermediate", "advanced", "expert"]) { const x = F.level(id); say(x.title, 30, id); say(x.line, 90, id); say(x.detail, 100, id); }
for (const [f, ids] of [["board", ["foam", "longboard", "fish", "hybrid", "shortboard"]], ["stance", [null, "regular", "goofy"]], ["paddleFitness", ["building", "normal", "strong"]]]) for (const id of ids) { const x = F[f](id); say(x.title, 30, f + id); say(x.line, 80, f + id); }
for (const id of ["level", "stance", "board", "paddle"]) say(F.ask(id), 90, id);

Promise.all(threads).then(all => {
if (all.some(x => x.changed)) found.unshift([1e9, "the data were changed", ": "]);
for (const x of all) { texts += x.texts; for (const k in x.long) if (!long[k] || x.long[k][1].length > long[k][1].length || x.long[k][1].length === long[k][1].length && x.long[k][0] < long[k][0]) long[k] = x.long[k]; }
for (const [, what, text, key, word] of [...all.flatMap(x => x.found), ...found].sort((a, b) => a[0] - b[0])) {
  if (what) (wrong[what] ||= []).push(text);
  else if ((words[key] ||= word) !== word) (wrong["two words for one number"] ||= []).push(`${text}: ${key}: ${words[key]} / ${word}`);
}
for (const [what, list] of Object.entries(wrong)) { console.log(`FAIL ${what}: ${list.length} times`); for (const x of list.slice(0, 3)) console.log("     " + x); }
if (process.argv.includes("--long")) for (const k in long) console.log(k.padEnd(10), long[k][1].length, long[k][1]);
console.log(`${Object.keys(wrong).length ? "    " : "ok  "} ${texts} texts in ${((Date.now() - start) / 1000).toFixed(1)} s. As the engine says: ${Object.entries(agree).map(([k, [a, b]]) => `${k} ${a} of ${b}`).join(", ")}`);
process.exit(Object.keys(wrong).length ? 1 : 0);
});
