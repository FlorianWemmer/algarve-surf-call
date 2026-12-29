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
if (JSON.stringify(F.data) !== before) { off++; console.log("FAIL the data were changed"); }
console.log(off ? `${off} of ${F.cases.length} cases differ` : `ok   all ${F.cases.length} cases`);
process.exit(off ? 1 : 0);
