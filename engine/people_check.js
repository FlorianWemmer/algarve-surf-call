// The JavaScript twin against the shared cases:  node engine/people_check.js
const fs = require("fs"), path = require("path"), recommend = require("./recommend.js");
const F = JSON.parse(fs.readFileSync(path.join(__dirname, "people_cases.json"), "utf8"));
const same = (a, b) => typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= .0501
  : a && b && typeof a === "object" && typeof b === "object" ? Object.keys(a).sort().join() === Object.keys(b).sort().join() && Object.keys(a).every(k => same(a[k], b[k])) : a === b;
const before = JSON.stringify(F.data), R = recommend(F.data), day = Object.fromEntries(F.data.days.map(d => [d.d, d]));
let off = 0;
for (const c of F.cases) {
  const got = c.call === "score" ? R.score(c.args[0], day[c.day], c.args[1], c.args[2]) : R[c.call](c.args[0], day[c.day]);
  if (!same(c.expect, got)) { off++; if (off < 4) console.log("FAIL", JSON.stringify(c), "\n  got", JSON.stringify(got)); }
}
// The list of all beaches has no Python twin: a beginner's window there never holds a strong current, and a beach that only fails for it says so.
const levels = s => [...(F.data.days.some(d => d.h[s.id].some(r => r[6] > 0)) ? ["beginner"] : []), ...Object.entries(F.data.people.spots[s.id].quality).filter(x => x[1]).map(x => x[0])];
const swept = JSON.parse(before), good = {};                    // the stored days, and once more with a strong current all day at the best beach of each day
for (const d of swept.days) { good[d.d] = d.picks.beginner.spots[0]; if (good[d.d]) { d.personal.pull[good[d.d]] = "1".repeat(swept.hours.length); delete d.best.beginner[good[d.d]]; } }
let told = 0;
for (const data of [F.data, swept]) {
  const L = recommend({...data, spots: data.spots.map(s => ({...s, levels: levels(s)}))});
  for (const d of data.days) for (const who of [{level: "beginner"}, {level: "beginner", board: "shortboard"}, {level: "beginner", board: "longboard"}]) for (const x of L.rank([who], d)) {
    if (data === swept && !who.board && x.spot === good[d.d]) { told++; if (!x.pull || x.ok) { off++; console.log("FAIL a beach that only fails for its current says so", d.d, JSON.stringify(x)); } continue; }
    const strong = x.from !== null && (d.personal.pull[x.spot] || "").slice(data.hours.indexOf(x.from), data.hours.indexOf(x.to - 1) + 1).includes("1");
    if (x.ok && (strong || x.pull) || x.pull && !strong) { off++; console.log("FAIL rank and the current", d.d, JSON.stringify(x)); }
  }
  if (data.days.some(d => L.rank([{level: "advanced"}], d).some(x => x.pull))) { off++; console.log("FAIL the current closes a beach for advanced surfers"); }
}
if (!told) { off++; console.log("FAIL no beach fails for its current: the test tests nothing"); }
if (JSON.stringify(F.data) !== before) { off++; console.log("FAIL the data were changed"); }
console.log(off ? `${off} of ${F.cases.length} cases differ` : `ok   all ${F.cases.length} cases, the list of beaches keeps beginners out of strong currents`);
process.exit(off ? 1 : 0);
