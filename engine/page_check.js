#!/usr/bin/env node
// Opens the finished page (web/index.html) in a real headless Chrome, once per level, the way a phone would,
// and says whether the start page works: no uncaught script error, a beach, a score and the day on screen.
// The page workflow runs it before it publishes, so a broken page never replaces the last good one.
//
//   node engine/page_check.js                    web/index.html, all four levels
//   node engine/page_check.js other/index.html   another build of the page
//   CHROME=/path/to/chrome node engine/page_check.js
//
// No packages: a small web server from node serves web/ on 127.0.0.1 (so the page loads its pictures as on
// GitHub Pages) and adds one short script at the top of the page. That script picks the level, catches every
// uncaught error, and sends what it sees back to the server. Nothing is written into web/.
//
// One screen, one answer (Florian at 12:44 on 30 Dec 2026: Zavial on the picture, its 5.7 on the day, Arrifana in the note, Amado first in the list).
// The clarity cases set the clock to 08:00 and 12:45 of the forecast's day, alone for every level and with a friend, and add a note that is stale by noon:
// the picture, the tile of the day and the first row name the same beach with the same score and hours; a beach tapped in the list says "Your pick",
// names the best one, and leaves the tile and the first row alone; no note sentence sends a level elsewhere than its first row or names hours that are over.
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), os = require("os"), {spawn, execFileSync} = require("child_process");

const LEVELS = ["beginner", "intermediate", "advanced", "expert"];
const page = path.resolve(process.argv[2] || path.join(__dirname, "../web/index.html")), dir = path.dirname(page);
const WAIT_MS = +(process.env.PAGE_CHECK_WAIT_MS || 6000);   // after load: the call is drawn at once, the 3D scene follows
const LIMIT_MS = +(process.env.PAGE_CHECK_LIMIT_MS || 60000); // one case, from the start of Chrome: how long we watch at most
const inCI = !!process.env.GITHUB_ACTIONS;
const FAIR = +((fs.readFileSync(path.join(__dirname, "../web/app.js"), "utf8").match(/const FAIR = ([\d.]+)/) || [])[1] || 3.5);      // the page calls no beach under this the best, nor plan B

function chrome() {
  const named = [process.env.CHROME, "google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"].filter(Boolean);
  for (const c of named) {
    if (c.includes("/")) { if (fs.existsSync(c)) return c; continue; }
    try { return execFileSync("sh", ["-c", `command -v ${c}`], {encoding: "utf8"}).trim(); } catch {}
  }
  return null;
}

// The look cases, in the page (Arrifana on 30 Dec 2026: "Closing out ... No plan B within reach" at low tide 12:53 under a session at mid tide 16:00-17:35).
// Three loads in one tab: 1. the start page at the case's clock, 2. at ten past the start of the first row's session, without a look, 3. the same with a closing
// webcam look at that beach: at its session's own tide (look=same: it must give up the first row to plan B), or at a tide a third of the range away or more (look=other: no warning).
// look=all: a closing look at every good beach of the level, each at the tide of its own session: no best is left, the picture must say "No good beach for <level> right now".
function lookInject(q) {      // before the page's scripts: the look of load 3
  const st = q.get('look') && JSON.parse(sessionStorage.getItem('page-check-look') || 'null');
  if (!st || st.phase !== 3) return;
  const parse = JSON.parse; let done = false;
  JSON.parse = (t, r) => { const x = parse(t, r); if (!done && x && x.days && x.diary) { done = true; const d = x.built.slice(0, 10); for (const k of st.looks || [st]) {
    x.diary = x.diary.filter(o => !(o.date === d && o.spot === k.spot && (o.from || "") > k.L));      // a real look later that day would be the newest and hide the case's look (Meia Praia, 1 Jan 2027: 12:56 over 09:16)
    x.diary.push({date: d, from: k.L, to: k.L, spot: k.spot, shape: "closing", source: "cam", live: true, face_m: 1.5, said: 1.5, waves_seen: 8, waves_closed: 8}); } } return x; };
}
function lookCase(q, out, screen, send) {
  const key = "page-check-look", st = JSON.parse(sessionStorage.getItem(key) || "null") || {phase: 1, at0: q.get("at"), shift: 0}, mode = q.get("look");
  const D0 = JSON.parse(document.getElementById("data").textContent), day = D0.days.find(d => d.d === D0.built.slice(0, 10)), H = D0.hours;
  const sea = x => { const n = H.indexOf(Math.floor(x)); if (!day || n < 0 || day.sea[n] == null) return null; const b = day.sea[n + 1] == null ? day.sea[n] : day.sea[n + 1]; return day.sea[n] + (b - day.sea[n]) * (x - Math.floor(x)); };
  const third = day && day.tide_range ? day.tide_range[0] / .95 / 3 : null, two = x => String(x).padStart(2, "0"), hm = x => two(Math.floor(x + 1e-6)) + ":" + two(Math.round((x - Math.floor(x + 1e-6)) * 60));
  const clock = +q.get("hm").slice(0, 2) + q.get("hm").slice(3) / 60 + st.shift, s = screen(), r = s && s.rows.find(x => !x.own && x.from != null);
  const finish = x => { sessionStorage.removeItem(key); out.lookcase = {mode, ...x}; send("final"); };
  const go = next => { sessionStorage.setItem(key, JSON.stringify(next)); const u = new URL(location.href); u.searchParams.set("at", new Date(Date.parse(st.at0) + next.shift * 36e5).toISOString()); u.searchParams.set("phase", next.phase); location.replace(u.href); };      // a new address, or the same one with #/ would not load again
  if (st.phase === 3) return finish({spot: st.spot, name: st.name, L: st.L, looks: st.looks, clock: hm(clock), base: st.base, now: s});
  if (!r || !third) return finish({skip: !r ? "no beach with hours" : "no tide range"});
  if (st.phase === 1) return go({...st, phase: 2, shift: Math.max(0, +r.from + 1 / 6 - clock)});
  if (mode === "all") {      // each beach at the tide of the middle of its own hours, as the page judges it (sameTide in web/app.js)
    const looks = [];
    for (const x of s.rows.filter(x => !x.own && x.from != null)) {
      const m = sea((+x.from + +x.to) / 2); let L = null;
      for (let t = clock - 1 / 12; t >= clock - 4 + .1; t -= 1 / 12) if (m != null && sea(t) != null && Math.abs(sea(t) - m) < .9 * third) { L = t; break; }
      if (L == null) return finish({skip: `no look time at the tide of ${x.name}'s session before ${hm(clock)}`});
      looks.push({spot: x.spot, name: x.name, L: hm(L)});
    }
    return go({...st, phase: 3, looks, spot: looks[0].spot, name: looks.map(x => x.name).join(", "), L: looks.map(x => x.L).join(", "), base: s});
  }
  const mid = (Math.max(+r.from, Math.floor(clock)) + +r.to) / 2, m = sea(mid);
  let L = null;
  if (mode === "same") { const x = clock - 1 / 12; if (sea(x) != null && Math.abs(sea(x) - m) < .9 * third) L = x; }
  else for (let x = clock - 4 + .1; x <= clock - 1 / 12; x += 1 / 12) if (sea(x) != null && Math.abs(sea(x) - m) > 1.1 * third && (L == null || Math.abs(sea(x) - m) > Math.abs(sea(L) - m))) L = x;
  if (L == null) return finish({skip: `no look time at ${mode === "same" ? "the same" : "another"} tide before ${hm(clock)} for ${r.name}`});
  go({...st, phase: 3, spot: r.spot, name: r.name, L: hm(L), base: s});
}
// Runs inside the page, before any of its own scripts.
const HARNESS = `<script>(() => {
  const q = new URLSearchParams(location.search), level = q.get('level'), out = {level: q.get('pagecheck'), errors: [], console: []}; let loaded = null;
  (${lookInject.toString()})(q);
  if (q.get('at')) { const Real = Date, off = Date.parse(q.get('at')) - Real.now(); window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } }; }
  try { localStorage.clear(); if (level) localStorage.setItem('surf-level', level); if (q.get('friend')) localStorage.setItem('surf-group', JSON.stringify([{level}, {level: q.get('friend'), name: 'Lena'}])); } catch (e) { out.errors.push('localStorage: ' + e.message); }
  const fail = text => { out.errors.push(text); send('error'); };      // at once: the 3D scene may keep the page busy for a long time afterwards
  addEventListener('error', e => { if (e instanceof ErrorEvent) fail((e.error && e.error.stack || e.message) + ' (line ' + e.lineno + ':' + e.colno + ')'); }, true);
  addEventListener('unhandledrejection', e => fail('unhandled rejection: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
  for (const kind of ['error', 'warn']) { const said = console[kind]; console[kind] = (...a) => { out.console.push(a.map(String).join(' ').slice(0, 300)); said.apply(console, a); }; }
  const txt = el => (el && el.textContent || '').replace(/\\s+/g, ' ').trim();
  const seen = el => { if (!el) return false; const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && +s.opacity !== 0; };
  let card = false; navigator.gpu && navigator.gpu.requestAdapter().then(a => { card = !!a; }, () => {});
  const look = () => {
    const $ = id => document.getElementById(id), names = [];
    try { for (const s of JSON.parse($('data').textContent).spots || []) names.push(s.name); } catch {}
    const where = ['answer', 'hour', 'ranking'].map($).filter(Boolean), words = where.map(txt).join(' | ');
    const scores = where.flatMap(el => [...el.querySelectorAll('.score')]).filter(x => /\\d\\.\\d/.test(txt(x)) && seen(x));
    const h1 = $('answer') && $('answer').querySelector('h1'), current = $('days') && $('days').querySelector('[aria-current]');
    return {hash: location.hash, start: !!$('hero') && !$('hero').hidden && !!$('home') && !$('home').hidden,
      title: txt(h1), titleSeen: seen(h1), lede: txt($('answer') && $('answer').querySelector('.lede')),
      beach: names.find(n => txt(h1).includes(n)) || names.find(n => words.includes(n)) || '', score: scores.length ? txt(scores[0]).replace(/ out of 10/, '') : '', scores: scores.length,
      days: $('days') ? $('days').children.length : 0, day: txt(current), daySeen: seen(current), spots: names.length,
      scene: card && $('status') && !$('status').hidden && /load right now/.test(txt($('status'))) ? 'failed' : '',      // a graphics card, and still no 3D view: its shaders or its script are broken
      screen: screen()};
  };
  const num = el => (txt(el).match(/\\d+\\.\\d/) || [''])[0];
  const screen = () => {      // what the start page says about where and when: picture, tile of the day, rows, note
    const $ = id => document.getElementById(id), A = $('answer'), tile = $('days') && $('days').querySelector('[aria-current]');
    if (!A || !$('ranking')) return null;
    const rows = [...$('ranking').querySelectorAll('a.row')].map(a => ({spot: a.dataset.spot, seen: txt(a.querySelector('.crowd')), name: txt(a.querySelector('.nm b')), score: num(a.querySelector('.score')), from: a.dataset.from, to: a.dataset.to, mine: !!a.dataset.mine, risk: a.classList.contains('risk'), own: !!a.closest('ul.own'), href: a.getAttribute('href')}));
    return {lede: txt(A.querySelector('.lede')), title: txt(A.querySelector('h1')), score: num(A.querySelector('.call .score')), when: txt(A.querySelector('.call .when')), lines: [...A.querySelectorAll('.line')].map(txt),
      tile: num(tile && tile.querySelector('.score')), rows, mates: txt($('plan').querySelector('#mates')), note: txt($('daynote')), hash: location.hash};
  };
  function send(tag) { try { fetch('/__page_check', {method: 'POST', body: JSON.stringify({...out, tag, at: Math.round(performance.now()), loaded, state: document.body ? look() : null}), keepalive: true}).catch(() => {}); } catch {} }
  // The page draws the call before DOMContentLoaded and starts the 3D scene on it; this listener comes first, so it reports the start page before the scene.
  addEventListener('DOMContentLoaded', () => send('start'), {once: true});
  addEventListener('load', () => { loaded = Math.round(performance.now()); setTimeout(() => send('early'), 1500); setTimeout(() => send('final'), ${WAIT_MS}); });
  if (q.get('look')) addEventListener('load', () => setTimeout(() => (${lookCase.toString()})(q, out, screen, send), 800));
  if (q.get('at') && !q.get('look')) addEventListener('load', () => setTimeout(() => {      // the clarity cases: the start page, then the last good beach of the list tapped
    out.first = screen(); const rows = out.first ? out.first.rows.filter(r => !r.own) : [];
    if (rows.length > 1 && /^#\\/\\?b=/.test(rows.at(-1).href)) location.hash = rows.at(-1).href;
    setTimeout(() => { out.picked = screen(); send('final'); }, 700);
  }, 800));
})();</script>`;

const TYPES = {".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".bin": "application/octet-stream", ".gz": "application/gzip"};

// A note for the forecast's day as an agent might have written it at 08:00: stale by noon, and against the list wherever Amado is first.
const NOTE = "Advanced: Arrifana 10-12, not Amado. Amado closed out at 2.2 m on live video at 08:00.";
const builtDay = html => (html.match(/"built":"(\d{4}-\d\d-\d\d)/) || [])[1];
const withNote = html => { const day = builtDay(html), entry = JSON.stringify(day) + ":" + JSON.stringify(NOTE); return !day ? html : html.includes('"notes":{}') ? html.replace('"notes":{}', '"notes":{' + entry + '}') : html.replace('"notes":{', '"notes":{' + entry + ','); };
// Lisbon wall-clock time on that day as an ISO instant (summer time included).
function lisbon(day, hm) {
  const guess = Date.parse(`${day}T${hm}:00Z`), [h, m] = new Intl.DateTimeFormat("en-GB", {timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(guess).split(":").map(Number), [H, M] = hm.split(":").map(Number);
  return new Date(guess - ((h * 60 + m) - (H * 60 + M)) * 60000).toISOString();
}

function serve(reports) {
  const html = withNote(fs.readFileSync(page, "utf8")).replace(/<head>/i, m => m + HARNESS);
  return http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (req.method === "POST" && url.pathname === "/__page_check") {
      let body = ""; req.on("data", c => body += c); req.on("end", () => { try { reports.push(JSON.parse(body)); } catch {} res.end("ok"); });
      return;
    }
    if (url.pathname === "/" || url.pathname === "/index.html") { res.writeHead(200, {"content-type": "text/html; charset=utf-8"}); return res.end(html); }
    const file = path.join(dir, decodeURIComponent(url.pathname));
    if (!file.startsWith(dir + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, {"content-type": TYPES[path.extname(file)] || "application/octet-stream"});
    fs.createReadStream(file).pipe(res);
  });
}

function run(bin, port, c, reports) {
  return new Promise(resolve => {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "page-check-")), mine = () => reports.filter(r => r.level === c.name);
    const args = ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
      "--disable-background-networking", "--disable-component-update", "--disable-sync", "--mute-audio", "--hide-scrollbars",
      "--window-size=390,844", `--user-data-dir=${profile}`, ...c.flags, ...(process.env.PAGE_CHECK_FLAGS || "").split(" ").filter(Boolean),
      `http://127.0.0.1:${port}/index.html?pagecheck=${encodeURIComponent(c.name)}&level=${c.level}${c.at ? "&at=" + c.at : ""}${c.friend ? "&friend=" + c.friend : ""}${c.look ? "&look=" + c.look + "&hm=" + c.hm : ""}#/`];
    const started = Date.now(), child = spawn(bin, args, {stdio: ["ignore", "ignore", "pipe"], detached: process.platform !== "win32"});
    let log = "", over = false; child.stderr.on("data", x => { log = (log + x).slice(-4000); });
    const done = why => {
      if (over) return; over = true; clearInterval(poll);
      try { process.kill(-child.pid, "SIGKILL"); } catch { try { child.kill("SIGKILL"); } catch {} }
      setTimeout(() => { try { fs.rmSync(profile, {recursive: true, force: true}); } catch {} }, 300);
      const got = mine(), last = got.filter(r => r.state && r.tag === "final").at(-1) || got.filter(r => r.state).sort((x, y) => x.at - y.at).at(-1);      // the look cases load three times: the clock of each load starts at 0
      resolve({...c, why, ms: Date.now() - started, report: last, errors: got.reduce((m, r) => r.errors.length > m.length ? r.errors : m, []), log});
    };
    // Done when the page has been loaded for a while; a 3D scene still building in software after LIMIT_MS is watched no longer, errors until then count.
    const poll = setInterval(() => {
      if (mine().some(r => r.tag === "final")) done("final");
      else if (Date.now() - started > LIMIT_MS) done(mine().length ? "watched" : "timeout");
    }, 100);
    child.on("exit", code => setTimeout(() => done(`Chrome stopped (${code})`), 300));
  });
}

function judge(r) {
  const s = r.report && r.report.state, bad = [];
  for (const e of r.errors) bad.push("uncaught error: " + e.replace(/https?:\/\/127\.0\.0\.1:\d+\/index\.html[^:\s)]*/g, "index.html").split("\n").slice(0, 3).map(x => x.trim()).join(" ← "));
  if (!s) bad.push(`no report from the page (${r.why}); Chrome said: ${r.log.trim().split("\n").slice(-2).join(" / ").slice(0, 300) || "nothing"}`);
  else {
    if (!s.start) bad.push(`the start page is not shown (address ${s.hash || "none"})`);
    if (!s.title || !s.titleSeen) bad.push("no headline on the start page");
    if (!s.beach) bad.push(`no beach named on the start page (of ${s.spots})`);
    // In the evening the page shows tomorrow, and tomorrow may have no beach for a level (intermediate, 1 Jan 2027: 2 Jan "No good beach"). It says so, and no row may say otherwise.
    const none = /^(No good beach|No sessions left)/.test(s.title) && s.screen && !s.screen.rows.some(r => !r.own);
    if (!s.score && !none) bad.push("no score on the start page");
    if (!s.days || !s.day || !s.daySeen) bad.push("no day on the start page");
    if (s.scene) bad.push("the 3D view does not start" + (r.report.console.length ? ": " + r.report.console[0] : ""));
  }
  if (r.look) bad.push(...seen(r, r.report && r.report.lookcase));
  else if (r.at) bad.push(...clear(r, r.report && r.report.first, r.report && r.report.picked));
  return bad;
}

// A look at another tide leaves the first row and the picture alone and says it plainly; a closing look at the session's own tide hands the first row to plan B.
function seen(c, x) {
  if (!x) return ["no report of the look case"];
  if (x.skip) return [];
  const bad = [], now = x.now, base = x.base, first = now && now.rows.find(r => !r.own), mine = now && now.rows.find(r => r.spot === x.spot), at = `(${x.name}, look at ${x.L}, clock ${x.clock})`;
  if (!now) return ["no start page after the look " + at];
  if (x.mode === "all") {
    // A row with a dangerous current or wind names the danger and no look (expert, 1 Jan 2027: Arrifana point, Carrapateira left).
    for (const k of x.looks) if (!now.rows.some(r => r.spot === k.spot && (r.risk || /Closing out/.test(r.seen)))) bad.push(`the row of ${k.name} does not say Closing out ${at}`);
    bad.push(...shut(c, now, at));
  } else if (x.mode === "other") {
    if (now.title !== x.name || (first && first.spot) !== x.spot) bad.push(`a look at another tide moved the best: ${now.title}, first row ${first && first.name} ${at}`);
    if (now.lines.some(l => /^Closing out|No plan B/.test(l))) bad.push(`a look at another tide warns on the picture: ${now.lines.join(" / ")} ${at}`);
    if (!now.lines.some(l => /^Closed out at/.test(l))) bad.push(`the picture does not say plainly what was seen: ${now.lines.join(" / ") || "no line"} ${at}`);
    if (mine && /Closing out/.test(mine.seen)) bad.push(`the row says Closing out for a look at another tide ${at}`);
  } else if (base.rows.filter(r => !r.own && +r.score >= FAIR && !/Closing out/.test(r.seen)).length > 1) {      // a beach seen closing, or one under FAIR, cannot take over (intermediate, 31 Dec 2026: Praia da Rocha, then Porto de Mós; advanced, 1 Jan 2027: Barranco 3.0)
    if (!first || first.spot === x.spot) bad.push(`a closing look at the session's tide kept ${x.name} first ${at}`);
    else {
      if (now.title !== first.name) bad.push(`the picture says ${now.title}, the first row ${first.name} ${at}`);
      if (now.lede !== "Plan B") bad.push(`the new first beach is not called plan B: "${now.lede}" ${at}`);
      if (!now.lines.some(l => l.startsWith(x.name + ": closing out"))) bad.push(`the picture does not say why: ${now.lines.join(" / ")} ${at}`);
    }
    if (!mine || !/Closing out/.test(mine.seen)) bad.push(`the row of ${x.name} does not say Closing out ${at}`);
  } else {      // no beach left to take over: the case of 31 Dec 2026, intermediate at 16:10
    if (!mine || !/Closing out/.test(mine.seen)) bad.push(`the row of ${x.name} does not say Closing out ${at}`);
    bad.push(...shut(c, now, at));
  }
  return bad;
}
// Every good beach of the level failed its check from the sand (intermediate on 31 Dec 2026: Praia da Rocha closing out at 12:59, Porto de Mós at 16:05, and the
// picture still said "Best today: Praia da Rocha"): no best over a beach seen closing out. The picture says "No good beach for intermediate right now", a line
// for each beach that closed out, no score on the picture or the tile of the day, and no line that names a best or a plan B.
function shut(c, now, at) {
  const bad = [], closed = now.rows.filter(r => !r.own && /Closing out/.test(r.seen));
  if (now.title !== `No good beach for ${c.level} right now`) bad.push(`every good beach failed its check, the picture says "${now.lede}: ${now.title}" ${at}`);
  if (now.score) bad.push(`a score on the picture over beaches that all failed: ${now.score} ${at}`);
  if (now.tile) bad.push(`the tile of the day still has a score, ${now.tile}, over beaches that all failed ${at}`);
  if (now.lines.some(l => /^Best |Plan B|No plan B/.test(l))) bad.push(`a best or a plan B over beaches that all failed: ${now.lines.join(" / ")} ${at}`);
  for (const r of closed) if (!now.lines.some(l => l.startsWith(r.name + ": closing out, "))) bad.push(`no line for ${r.name} closing out: ${now.lines.join(" / ") || "no line"} ${at}`);
  return bad;
}

// One screen, one answer: the clarity rules for the start page (f) and the same page with another beach tapped (p).
function clear(c, f, p) {
  if (!f) return ["no report of the start page at " + c.hm];
  const bad = [], rows = f.rows.filter(x => !x.own), top = rows[0], hrs = w => { const a = w.match(/^(\d\d):00/), b = w.match(/(\d\d):(\d\d)$/); return {from: a && +a[1], to: b && Math.ceil(+b[1] + b[2] / 60)}; };
  const say = (what, x, y) => { if (String(x) !== String(y)) bad.push(`${what}: ${x} against ${y} (${c.hm})`); };
  if (!c.friend && f.score && top) {
    say("picture and first row name", f.title, top.name); say("picture and first row score", f.score, top.score); say("picture and tile of the day", f.score, f.tile);
    const h = hrs(f.when); if (h.from != null) say("picture and first row hours", h.from, top.from); if (h.to != null) say("picture and first row end", h.to, top.to);
  }
  if (c.friend && f.score) { say("picture and tile of the day", f.score, f.tile); const name = f.title.replace(/^Around /, ""); if (!f.mates.includes(name) && !(top && top.name === name)) bad.push(`with a friend the picture says ${f.title}, neither the plan nor the first row (${c.hm})`); }
  if (/^1[2-9]:/.test(c.hm) && /10-12/.test(f.note)) bad.push(`the note keeps hours that are over: "${f.note}" (${c.hm})`);
  if (!c.friend && top && new RegExp("\\bnot " + top.name + "\\b").test(f.note)) bad.push(`the note says not ${top.name}, the first row says ${top.name} (${c.hm})`);
  const sent = !c.friend && f.note.match(/Advanced: ([A-Z][\w\u00c0-\u024f]*(?: [\w\u00c0-\u024f]+)*?) \d/);
  if (sent && c.level === "advanced" && (!top || sent[1] !== top.name)) bad.push(`the note sends advanced to ${sent[1]}, the first row is ${top && top.name} (${c.hm})`);
  if (p && /[?&]b=/.test(p.hash) && p.title !== (c.friend ? f.title : top && top.name)) {
    if (!/^(Your pick|Plan B)$/.test(p.lede)) bad.push(`a pick does not say so: "${p.lede}" (${c.hm})`); say("the tile of the day stays the best", p.tile, f.tile);
    if (top) say("the first row stays the best", (p.rows.filter(x => !x.own)[0] || {}).name, top.name);
    if (!p.rows.some(x => x.mine && x.name === p.title)) bad.push(`the row of the pick ${p.title} is not marked (${c.hm})`);
    const best = f.score ? (c.friend ? f.title : top && top.name) + " " + f.score : null;      // a picture without a beach ("No good beach") has no best to name
    if (p.lede === "Plan B" ? !p.lines.some(l => top && l.startsWith(top.name + ":")) : best && !p.lines.some(l => /^Best (together )?now: /.test(l) && l.includes(best))) bad.push(`the pick ${p.title} does not name the best, ${best}: ${p.lines.join(" / ") || "no line"} (${c.hm})`);
  }
  return bad;
}

async function main() {
  if (!fs.existsSync(page)) { console.log(`FAIL no page at ${page}: build it first (python3 surf.py update)`); process.exit(1); }
  const bin = chrome();
  if (!bin) { console.log("FAIL no Chrome found; set CHROME=/path/to/chrome"); process.exit(1); }
  const reports = [], server = serve(reports);
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const port = server.address().port, t0 = Date.now(), failed = [], notes = [];
  const levels = (process.env.PAGE_CHECK_LEVELS || LEVELS.join(",")).split(",");
  // Every level with the 3D scene (software WebGPU, as a phone without a graphics chip), and the first one once more without a graphics card at all.
  const GL = ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-unsafe-swiftshader"];
  const cases = [...levels.map(level => ({name: level, level, flags: GL})), ...(process.env.PAGE_CHECK_NO_FLAT ? [] : [{name: levels[0] + " without 3D", level: levels[0], flags: ["--disable-3d-apis"]}])];
  const day = builtDay(fs.readFileSync(page, "utf8"));      // the clarity cases, without 3D: at 08:00 and 12:45 of the forecast's day, every level alone and one with a friend
  if (day && !process.env.PAGE_CHECK_NO_CLARITY) for (const hm of ["08:00", "12:45"]) {
    for (const level of levels) cases.push({name: `${level} at ${hm}`, level, hm, at: lisbon(day, hm), flags: ["--disable-3d-apis"]});
    cases.push({name: `advanced with a beginner at ${hm}`, level: "advanced", friend: "beginner", hm, at: lisbon(day, hm), flags: ["--disable-3d-apis"]});
  }
  if (day && !process.env.PAGE_CHECK_NO_CLARITY) for (const look of ["other", "same", "all"]) for (const level of levels) cases.push({name: look === "all" ? `${level}, every good beach closing out` : `${level}, closing look at ${look === "same" ? "the session's" : "another"} tide`, level, look, hm: "12:45", at: lisbon(day, "12:45"), flags: ["--disable-3d-apis"]});
  const many = Math.max(1, +(process.env.PAGE_CHECK_PARALLEL || 1)), results = [], queue = [...cases];
  await Promise.all(Array.from({length: Math.min(many, cases.length)}, async () => {      // several Chromes at once on a runner with cores to spare
    while (queue.length) { const c = queue.shift(); results.push(await run(bin, port, c, reports)); }
  }));
  for (const c of cases) {
    const r = results.find(x => x.name === c.name), bad = judge(r), s = r.report && r.report.state, t = (r.ms / 1000).toFixed(1);
    if (bad.length) { failed.push([c.name, bad]); for (const b of bad) console.log(`FAIL ${c.name}: ${b}`); }
    else console.log(`ok   ${c.name}: "${s.lede}" ${s.title}, ${s.beach} ${s.score}, day ${s.day.slice(0, 12)}, ${s.scores} scores, ${t} s${r.why === "watched" ? ", 3D scene still building, watched for errors until then" : ""}${r.report && r.report.lookcase ? r.report.lookcase.skip ? ", not tested: " + r.report.lookcase.skip : `, ${r.report.lookcase.name} with a look at ${r.report.lookcase.L} at ${r.report.lookcase.clock}` : ""}`);
    if (r.why === "watched") notes.push(`${c.name}: the 3D scene was still building after ${LIMIT_MS / 1000} s in software rendering; no error until then`);
    if (process.env.PAGE_CHECK_VERBOSE) console.log(JSON.stringify(r.report, null, 1).slice(0, 3000));
    if (r.report && r.report.console.length && c.flags === GL) console.log(`     ${c.name}, console errors (not counted): ${r.report.console.slice(0, 2).join(" | ").slice(0, 300)}`);
  }
  server.close();
  const took = ((Date.now() - t0) / 1000).toFixed(1);
  if (inCI) {
    for (const [level, bad] of failed) console.log(`::error title=Page check, ${level}::${bad.join(" ; ").replace(/\n/g, " ").slice(0, 900)}`);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, failed.length
      ? `### Page not published: the start page is broken\n\n${failed.map(([l, b]) => `- **${l}**: ${b.join("; ")}`).join("\n")}\n\nThe last good page stays online.\n`
      : `### Page check passed: ${cases.length} cases in ${took} s\n${notes.map(n => `- ${n}`).join("\n")}\n`);
  }
  console.log(failed.length ? `\nthe page is broken for ${failed.map(f => f[0]).join(", ")} (${took} s, ${path.basename(bin)})` : `\nall good: ${cases.length} cases in ${took} s (${path.basename(bin)})`);
  process.exit(failed.length ? 1 : 0);
}
main();
