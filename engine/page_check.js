// The finished page in a real Chrome, as on a phone, for every level:  node engine/page_check.js [web/index.html]
// No uncaught error; a beach, a score and a day on the start page; picture, day and list name the same best beach; a tapped beach says it is
// not the best one; a beach seen closing out loses its place to plan B only when the look fits the tide of the session.
// CHROME=/path/to/chrome when it is not found. No packages: Chrome is driven over its debugging pipe.
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), os = require("os"), {spawn, execFileSync} = require("child_process");

const LEVELS = ["beginner", "intermediate", "advanced", "expert"], WORKERS = 4;
const STEP_MS = 30000;      // the longest we wait for the page to show something
const SCENE_MS = 10000;     // the 3D scene compiles in software: when it is not done by then, no error so far is good enough
const FAIR = 3.5;           // the page calls no beach under this the best (web/app.js)
// Stale by noon, and against the list wherever Amado is first: the page has to leave those parts out.
const NOTE = "Advanced: Arrifana 10-12, not Amado. Amado closed out at 2.2 m on live video at 08:00.";
const page = path.resolve(process.argv[2] || path.join(__dirname, "../web/index.html")), dir = path.dirname(page);
const sleep = ms => new Promise(done => setTimeout(done, ms));

function findChrome() {
  for (const name of [process.env.CHROME, "google-chrome", "chromium", "chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].filter(Boolean)) {
    if (fs.existsSync(name)) return name;
    try { return execFileSync("which", [name], {encoding: "utf8", stdio: ["ignore", "pipe", "ignore"]}).trim(); } catch {}
  }
  throw new Error("no Chrome found: set CHROME=/path/to/chrome");
}

class Chrome {
  constructor() {
    this.profile = fs.mkdtempSync(path.join(os.tmpdir(), "page-check-"));
    this.calls = new Map();
    this.tabs = new Map();
    this.id = 0;
    this.process = spawn(findChrome(), ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${this.profile}`, "--no-sandbox", "--disable-dev-shm-usage", "--no-first-run",
      "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--mute-audio", "--hide-scrollbars",
      "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
      "--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-unsafe-swiftshader", "about:blank"], {stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"]});
    this.process.on("exit", code => { for (const call of this.calls.values()) call.reject(new Error(`Chrome stopped (${code})`)); });
    let rest = "";
    this.process.stdio[4].setEncoding("utf8").on("data", text => {
      const messages = (rest + text).split("\0");
      rest = messages.pop();
      for (const message of messages) this.receive(JSON.parse(message));
    });
  }

  receive({id, result, error, method, params, sessionId}) {
    if (id) {
      const call = this.calls.get(id);
      this.calls.delete(id);
      return error ? call.reject(new Error(error.message)) : call.resolve(result);
    }
    const tab = this.tabs.get(sessionId);
    if (method === "Runtime.exceptionThrown") tab?.errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
    if (method === "Log.entryAdded" && / - While /.test(params.entry.text)) tab?.errors.push("WebGPU: " + params.entry.text);      // how Chrome ends every error of a shader or pipeline
    if (method === "Runtime.consoleAPICalled" && /error|warning/.test(params.type)) tab?.console.push(params.args.map(a => a.description ?? a.value).join(" "));
  }

  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.calls.set(id, {resolve, reject});
      this.process.stdio[3].write(JSON.stringify({id, method, params, sessionId}) + "\0");
    });
  }

  async open(url, setup) {
    const {browserContextId} = await this.send("Target.createBrowserContext");
    const {targetId} = await this.send("Target.createTarget", {url: "about:blank", browserContextId, width: 390, height: 844, newWindow: true});
    const {sessionId} = await this.send("Target.attachToTarget", {targetId, flatten: true});
    const tab = {errors: [], console: []}, send = (method, params) => this.send(method, params, sessionId);
    this.tabs.set(sessionId, tab);
    tab.close = () => this.send("Target.disposeBrowserContext", {browserContextId});
    tab.run = async (f, ...args) => {
      const {result, exceptionDetails} = await send("Runtime.evaluate", {expression: `(${f})(...${JSON.stringify(args)})`, returnByValue: true});
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    };
    tab.until = async (what, f, ...args) => {
      let longest = 0;
      for (const start = Date.now(); Date.now() - start < STEP_MS; await sleep(50)) {
        const asked = Date.now();
        if (await tab.run(f, ...args)) return;
        longest = Math.max(longest, Date.now() - asked);
      }
      const at = await tab.run(() => `${location.href}, ${document.readyState}`);
      throw new Error(`${what}: not within ${STEP_MS / 1000} s; now the tab is at ${at}` + (longest > 1000 ? `; it stood still for ${(longest / 1000).toFixed(1)} s, blocked by the page itself or by another tab of this Chrome` : ""));
    };
    await Promise.all([send("Page.enable"), send("Runtime.enable"), send("Log.enable"), send("Network.enable")]);
    await send("Network.setBlockedURLs", {urls: setup.block || (setup.scene ? [] : ["https://*"])});
    await send("Page.addScriptToEvaluateOnNewDocument", {source: `(${prepare})(${JSON.stringify(setup)})`});
    const {errorText} = await send("Page.navigate", {url});
    if (errorText) throw new Error(`Chrome did not open the page: ${errorText}`);
    await tab.until("the start page", () => location.protocol === "http:" && document.readyState !== "loading");
    return tab;
  }

  async close() {
    const gone = new Promise(done => this.process.once("exit", done));
    this.process.kill();
    await gone;
    try { fs.rmSync(this.profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200}); } catch {}      // Windows may still hold a file
  }
}

// In the page, before its own scripts: who is surfing, what time it is, the note and the webcam looks of the case.
function prepare({level, friend, clock, looks = [], note, scene}) {
  if (clock) {
    const Real = Date, off = clock - Real.now();
    window.Date = class extends Real {
      constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); }
      static now() { return Real.now() + off; }
    };
  }
  if (!scene) Object.defineProperty(Navigator.prototype, "gpu", {value: undefined});
  localStorage.setItem("surf-level", level);
  if (friend) localStorage.setItem("surf-group", JSON.stringify([{level}, {level: friend, name: "Lena"}]));
  const parse = JSON.parse;
  JSON.parse = (text, reviver) => {
    const data = parse(text, reviver);
    if (!data?.days || !data.diary) return data;
    JSON.parse = parse;
    const day = data.built.slice(0, 10);
    data.notes = {...data.notes, [day]: note};
    for (const {spot, time} of looks) {      // a later real look would hide the one of the case
      data.diary = data.diary.filter(o => !(o.date === day && o.spot === spot && (o.from || "") > time));
      data.diary.push({date: day, from: time, to: time, spot, shape: "closing", source: "cam", live: true, face_m: 1.5, said: 1.5, waves_seen: 8, waves_closed: 8});
    }
    return data;
  };
}

// In the page: what the start page says about where and when.
function readScreen() {
  const $ = id => document.getElementById(id), text = el => (el?.textContent || "").replace(/\s+/g, " ").trim(), score = el => (text(el).match(/\d+\.\d/) || [""])[0];
  const visible = el => !!el && el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== "hidden";
  const answer = $("answer"), day = $("days").querySelector("[aria-current]"), title = answer.querySelector("h1");
  const rows = [...$("ranking").querySelectorAll("a.row")].filter(a => !a.closest("ul.own")).map(a => ({
    spot: a.dataset.spot, name: text(a.querySelector(".nm b")), score: score(a.querySelector(".score")), from: a.dataset.from, to: a.dataset.to,
    seen: text(a.querySelector(".crowd")), mine: !!a.dataset.mine, risk: a.classList.contains("risk"), href: a.getAttribute("href")}));
  return {start: !$("hero").hidden && !$("home").hidden, title: visible(title) ? text(title) : "", lede: text(answer.querySelector(".lede")), score: score(answer.querySelector(".call .score")),
    when: text(answer.querySelector(".call .when")), lines: [...answer.querySelectorAll(".line")].map(text), day: visible(day) ? text(day) : "", tile: score(day?.querySelector(".score")),
    rows, mates: text($("plan").querySelector("#mates")), note: text($("daynote"))};
}

// ---------- what must hold: each returns a list of what is wrong ----------
function startPage(s) {
  const bad = [], none = /^(No good beach|No sessions left)/.test(s.title) && !s.rows.some(r => +r.score >= FAIR && !r.risk && !closing(r));
  if (!s.start) bad.push("the start page is not shown");
  if (!s.title) bad.push("no headline");
  const apart = s.title === "No beach for all" && /out of 10/.test(s.mates);      // friends with a beach each: the plan has the scores
  if (!s.score && !none && !apart) bad.push("no score");
  if (!s.day) bad.push("no day");
  return bad;
}

function oneAnswer(s, hour, level, friend) {
  const bad = [], top = s.rows[0], same = (what, a, b) => { if (String(a) !== String(b)) bad.push(`${what}: ${a} against ${b}`); };
  if (s.score) same("score of picture and day", s.score, s.tile);
  if (friend) {
    const name = s.title.replace(/^Around /, "");
    if (s.score && !s.mates.includes(name) && top?.name !== name) bad.push(`with a friend the picture says ${s.title}, neither the plan nor the first row does`);
    return bad;
  }
  if (s.score && top) {
    same("beach of picture and first row", s.title, top.name);
    same("score of picture and first row", s.score, top.score);
    const from = s.when.match(/^(\d\d):00/), to = s.when.match(/(\d\d):(\d\d)$/);
    if (from) same("start of picture and first row", +from[1], top.from);
    if (to) same("end of picture and first row", Math.ceil(+to[1] + to[2] / 60), top.to);
  }
  if (hour >= 12 && s.note.includes("10-12")) bad.push(`the note keeps hours that are over: ${s.note}`);
  if (top && s.note.includes(`not ${top.name}`)) bad.push(`the note says not ${top.name}, the first row says ${top.name}`);
  if (level === "advanced" && s.note.includes("Arrifana 10-12") && top?.name !== "Arrifana") bad.push(`the note sends advanced to Arrifana, the first row is ${top?.name}`);
  return bad;
}

function tapped(before, after, name, friend) {
  const bad = [], top = before.rows[0], best = friend ? before.title : top.name;
  if (name === best) return bad;
  if (!/^(Your pick|Plan B)$/.test(after.lede)) bad.push(`the tapped ${name} is called "${after.lede}"`);
  if (after.tile !== before.tile || after.rows[0]?.name !== top.name) bad.push(`tapping ${name} changed the best of the day`);
  if (!after.rows.some(r => r.mine && r.name === name)) bad.push(`the row of the tapped ${name} is not marked`);
  const named = after.lede === "Plan B" ? after.lines.some(l => l.startsWith(top.name + ":"))
    : !before.score || after.lines.some(l => /^Best (together )?now: /.test(l) && l.includes(`${best} ${before.score}`));
  if (!named) bad.push(`the tapped ${name} does not name the best, ${best}: ${after.lines.join(" / ")}`);
  return bad;
}

const closing = row => /Closing out/.test(row?.seen || "");

function otherTide(base, s) {
  const bad = [], best = base.rows[0];
  if (s.title !== best.name || s.rows[0]?.spot !== best.spot) bad.push(`it moved the best from ${best.name} to ${s.title}`);
  if (s.lines.some(l => /^Closing out|No plan B/.test(l)) || closing(s.rows.find(r => r.spot === best.spot))) bad.push("it warns of a close-out");
  if (!s.lines.some(l => /^Closed out at/.test(l))) bad.push(`the picture does not say what was seen: ${s.lines.join(" / ")}`);
  return bad;
}

function sameTide(base, s, level) {
  const best = base.rows[0], first = s.rows[0], bad = [];
  if (!closing(s.rows.find(r => r.spot === best.spot))) bad.push(`the row of ${best.name} does not say Closing out`);
  if (base.rows.filter(r => +r.score >= FAIR && !closing(r)).length < 2) return [...bad, ...allShut(s, level)];
  if (!first || first.spot === best.spot) return [...bad, `${best.name} stays first`];
  if (s.title !== first.name || s.lede !== "Plan B") bad.push(`the picture says "${s.lede}" ${s.title}, the first row ${first.name}`);
  if (!s.lines.some(l => l.startsWith(best.name + ": closing out"))) bad.push(`the picture does not say why: ${s.lines.join(" / ")}`);
  return bad;
}

function allShut(s, level, looks = []) {
  const bad = [];
  for (const {spot} of looks) if (!s.rows.some(r => r.spot === spot && (r.risk || closing(r)))) bad.push(`the row of ${spot} does not say Closing out`);      // a dangerous row names its danger instead
  if (s.title !== `No good beach for ${level} right now`) bad.push(`every good beach closes out, the picture says "${s.lede}" ${s.title}`);
  if (s.score || s.tile) bad.push(`every good beach closes out, still a score: ${s.score || s.tile}`);
  if (s.lines.some(l => /^Best |Plan B|No plan B/.test(l))) bad.push(`every good beach closes out, still a best or a plan B: ${s.lines.join(" / ")}`);
  for (const r of s.rows.filter(closing)) if (!s.lines.some(l => l.startsWith(r.name + ": closing out, "))) bad.push(`no line for ${r.name} closing out`);
  return bad;
}

// ---------- hours ----------
const two = n => String(n).padStart(2, "0");
const clockText = hours => `${two(Math.floor(Math.round(hours * 60) / 60))}:${two(Math.round(hours * 60) % 60)}`;

// Clock hours in Lisbon on that day as a time stamp
function lisbon(day, hours) {
  const guess = Date.parse(`${day}T00:00Z`) + Math.round(hours * 60) * 60000;
  const shown = Date.parse(new Date(guess).toLocaleString("sv-SE", {timeZone: "Europe/Lisbon"}).replace(" ", "T") + "Z");
  return 2 * guess - shown;
}

// Times in the four hours before the clock at which the sea stands as in the session of a row (near), or quite differently (far)
function tides(data) {
  const day = data.days.find(d => d.d === data.built.slice(0, 10)), third = day?.tide_range ? day.tide_range[0] / .95 / 3 : NaN;
  const sea = hour => {
    const n = data.hours.indexOf(Math.floor(hour)), a = day?.sea[n];
    return a == null ? NaN : a + ((day.sea[n + 1] ?? a) - a) * (hour % 1);
  };
  const byTime = (row, clock) => {
    const session = sea((Math.max(+row.from, Math.floor(clock)) + +row.to) / 2);
    return Array.from({length: 47}, (_, i) => clock - (i + 1) / 12).map(time => ({time, off: Math.abs(sea(time) - session) / third}));
  };
  return {near: (row, clock) => byTime(row, clock).find(x => x.off < .9)?.time,
    far: (row, clock) => byTime(row, clock).filter(x => x.off > 1.1).sort((a, b) => b.off - a.off)[0]?.time};
}

async function main() {
  if (!fs.existsSync(page)) throw new Error(`no page at ${page}: python3 surf.py rebuild`);
  const started = Date.now(), data = JSON.parse(fs.readFileSync(page, "utf8").match(/<script id="data" type="application\/json">(.*?)<\/script>/s)[1]);
  const today = data.built.slice(0, 10), tide = tides(data), failed = [];
  let cases = 0;
  const types = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp"};
  const server = http.createServer((request, response) => {
    const file = path.join(dir, decodeURIComponent(new URL(request.url, "http://x").pathname));
    fs.readFile(file, (error, body) => response.writeHead(error ? 404 : 200, {"content-type": types[path.extname(file)] || "application/octet-stream"}).end(body));
  });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${server.address().port}/${path.basename(page)}#/`;
  // The 3D scene in a Chrome of its own. In software it keeps the one graphics process of its Chrome busy for half a minute and more, and every tab
  // beside it stands still meanwhile: any case could run out of time.
  const chrome = new Chrome(), drawing = new Chrome();

  // Opens the page, judges it and gives back what the start page said, or null when something is wrong.
  async function visit(name, setup, judge) {
    const start = Date.now();
    let tab, screen, bad;
    try {
      tab = await (setup.scene && !setup.block ? drawing : chrome).open(url, {note: NOTE, ...setup});
      screen = await tab.run(readScreen);
      bad = [...startPage(screen), ...await judge(screen, tab)];
    } catch (error) { bad = [error.message]; }
    bad.unshift(...[...new Set(tab?.errors)].slice(0, 3).map(e => "uncaught error: " + e.slice(0, 300).replace(/\s+/g, " ")));
    cases++;
    if (bad.length) failed.push(name);
    for (const b of bad) console.log(`FAIL ${name}: ${b}`);
    if (!bad.length) console.log(`ok   ${name}: ${screen.lede}, ${screen.title} ${screen.score} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
    await tab?.close().catch(() => {});
    return bad.length ? null : screen;
  }

  const clarity = (level, hour, friend) => visit(`${level}${friend ? " with a " + friend : ""} at ${clockText(hour)}`, {level, friend, clock: lisbon(today, hour)}, async (s, tab) => {
    const bad = oneAnswer(s, hour, level, friend), last = s.rows.at(-1);
    if (s.rows.length < 2 || !/^#\/\?b=/.test(last.href)) return bad;
    await tab.run(href => { location.hash = href; }, last.href);
    await tab.until(`the tapped ${last.name}`, name => document.querySelector("#answer h1").textContent.includes(name), last.name);
    return [...bad, ...tapped(s, await tab.run(readScreen), last.name, friend)];
  });

  async function looks(level) {
    let clock = 12.75, base = await clarity(level, clock);
    const later = base?.rows.length ? +base.rows[0].from + 1 / 6 : 0;      // ten minutes into the session of the best beach
    if (later > clock) base = await visit(`${level} at ${clockText(later)}`, {level, clock: lisbon(today, clock = later)}, s => oneAnswer(s, clock, level));
    if (!base?.rows.length) return;
    const best = base.rows[0];
    if (base.title !== best.name) return console.log(`     ${level}, no look cases: the page says ${base.title} at ${clockText(clock)}`);      // a look cannot move a best there is none of (advanced, 2 January 2027: Cabanas Velhas listed at 3.2, under FAIR)
    const seen = async (what, list, judge) => {
      if (list.some(x => x.time == null)) return console.log(`     ${level}, ${what} closing out: no such tide before ${clockText(clock)}`);
      await visit(`${level}, ${what} closing out`, {level, clock: lisbon(today, clock), looks: list.map(x => ({...x, time: clockText(x.time)}))}, judge);
    };
    const all = base.rows.map(r => ({spot: r.spot, time: tide.near(r, clock)}));
    await seen(`${best.name} at another tide`, [{spot: best.spot, time: tide.far(best, clock)}], s => otherTide(base, s));
    await seen(`${best.name} at its own tide`, all.slice(0, 1), s => sameTide(base, s, level));
    await seen("every good beach", all, s => allShut(s, level, all));
  }

  // On software WebGPU: the scene's shaders and scripts must not fail.
  const scene = () => visit("3D scene", {level: "advanced", scene: true}, async (s, tab) => {
    const failed = () => !document.getElementById("status").hidden && /can.t load|stopped|needs a newer/.test(document.getElementById("status").textContent);
    const open = () => !document.getElementById("ocean").hidden && !document.getElementById("scene").classList.contains("wait");
    for (const start = Date.now(); Date.now() - start < SCENE_MS && !await tab.run(open); await sleep(200)) {
      if (await tab.run(failed)) return [`the 3D view does not start: ${tab.console[0]}`];
    }
    if (!await tab.run(open)) console.log(`     3D scene: still loading after ${SCENE_MS / 1000} s, no error`);
    return [];
  });

  const blocked = () => visit("3D files missing", {level: "advanced", scene: true, block: ["*/ocean.js*", "*/survey.json*"]}, async (s, tab) => {
    await tab.until("the reason in place of the 3D view", () => !document.getElementById("status").hidden && /can.t load/.test(document.getElementById("status").textContent));
    return [];
  });

  const jobs = [scene, blocked, ...LEVELS.map(level => () => looks(level)), ...LEVELS.flatMap(level => [() => visit(`${level} now`, {level}, () => []), () => clarity(level, 8)]),
    () => clarity("advanced", 8, "beginner"), () => clarity("advanced", 12.75, "beginner")];
  await Promise.all(Array.from({length: WORKERS}, async () => { while (jobs.length) await jobs.shift()(); }));
  await Promise.all([chrome.close(), drawing.close()]);
  server.close();
  console.log(`\n${failed.length ? `the page is broken for ${failed.join(", ")}` : "all good"}: ${cases} cases in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  process.exit(failed.length ? 1 : 0);
}
main().catch(error => { console.log("FAIL", error.message); process.exit(1); });
