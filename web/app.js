// The page: who is surfing, the forecast for them, one beach in full. The 3D scene (ocean.js) reads S, day(), at(), fit() and picked().
const D = JSON.parse(document.getElementById('data').textContent);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// Running text: a number keeps its unit, a range and a word with a hyphen stay whole, apostrophes are round.
const tidy = s => String(s ?? '').replace(/(\p{L})'(?=\p{L})/gu, '$1\u2019').replace(/(\d) (?=(?:k?m|mm|min|minutes|s|seconds|h|hours?|times|people|surfers|waves|°C)\b)/g, '$1\u00a0').replace(/(\d) to (?=\d)/g, '$1\u00a0to\u00a0');
const say = s => esc(tidy(s)).replace(/[\p{L}\d:.]+(?:[-\u2013/][\p{L}\d:]+)+/gu, '<span class="nb">$&</span>');
const LEVELS = ['beginner', 'advanced', 'expert'], NAME = {beginner: 'Beginner', advanced: 'Advanced', expert: 'Expert'};
const spots = Object.assign(Object.create(null), Object.fromEntries(D.spots.map(s => [s.id, s])));
const p2 = n => String(n).padStart(2, '0');
const metres = x => x == null ? 'No data' : x.toFixed(1) + ' m';
const tier = s => s >= 7.5 ? 4 : s >= 5.5 ? 3 : s >= 3.5 ? 2 : s >= 1.5 ? 1 : 0;
const WORD = ['Very poor', 'Poor', 'Fair', 'Good', 'Excellent'];
const COMP = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], comp = d => COMP[Math.round(d / 45) % 8];
const dayName = (iso, o) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', o);
// Wall-clock time in Portugal, also for a visitor abroad.
const lisbon = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'medium'});
const localNow = () => lisbon.format(new Date()).replace(' ', 'T');
const opened = Date.now();

const S = {view: '', overview: true, who: 'all', asked: 'all', guests: null, plan: null, next: null, level: 'advanced', day: 0, hour: 3, spot: D.spots[0].id, cam: null, map: false, rest: false, all: false, open: new Set(), edit: 0, mode: null, mark: null};
const day = () => D.days[S.day];
const at = (id, h = S.hour) => day().h[id][h];
const covered = row => row[0] != null && row[1] != null;
const wideScreen = matchMedia('(min-width:1024px)');

// ---------- who is surfing. Stays in this browser ----------
const OPTIONS = {level: LEVELS, stance: ['regular', 'goofy'], board: ['foam', 'longboard', 'hybrid', 'fish', 'shortboard'], paddle: ['building', 'normal', 'strong']};
function readCrew() {
  const clean = p => {
    const q = {};
    for (const [k, all] of Object.entries(OPTIONS)) if (all.includes(p?.[k])) q[k] = p[k];
    if (typeof p?.name === 'string' && p.name.trim()) q.name = p.name.trim().slice(0, 16);
    return q;
  };
  try {
    const saved = JSON.parse(localStorage.getItem('surf-group'));
    if (Array.isArray(saved) && saved.length && saved.every(p => LEVELS.includes(p?.level))) return saved.slice(0, 8).map(clean);
    const level = localStorage.getItem('surf-level');            // from the page before the crew existed
    if (LEVELS.includes(level)) return [{level}];
  } catch {}
  return [];
}
const crew = readCrew();
const known = () => crew.length > 0 && crew.every(p => p.level);
// A link from a friend carries for whom it was made (level, stance, board, paddling, never a name). Until the reader wants their own view, these are the people.
const people = () => S.guests || crew;
const pack = list => list.map(p => Object.keys(OPTIONS).map(k => p[k]).filter(Boolean).join('.')).join(',');
const unpack = text => (text || '').split(',').slice(0, 8).map(t => {
  const p = {};
  for (const v of t.split('.')) for (const [k, all] of Object.entries(OPTIONS)) if (all.includes(v)) p[k] = v;
  return p;
}).filter(p => p.level);
const called = i => S.guests ? (S.guests.length > 1 ? 'Surfer ' + (i + 1) : 'Your friend') : crew[i].name || (i ? 'Friend ' + (i + 1) : 'You');
const viewers = () => S.who === 'all' ? people() : [people()[S.who]];
const group = () => viewers().length > 1;
let memo = new Map();
const once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
function crewChanged() {
  memo = new Map();
  if (S.who !== 'all' && !people()[S.who]) S.who = S.asked = 'all';
  if (S.guests || known()) S.level = LEVELS[Math.max(...viewers().map(p => LEVELS.indexOf(p.level)))];
  // Somebody still without a level does not keep the others from being remembered.
  const ready = crew.filter(p => p.level);
  if (ready.length) try { localStorage.setItem('surf-group', JSON.stringify(ready)); } catch {}
}
// Whom a beach suits, and whom its facts speak to: one person, or of a group the least experienced surfer it suits.
const suited = id => { const r = ranking().find(x => x.spot === id), v = viewers().filter((_, i) => r?.good[i]); return v.length ? v : viewers(); };
const speakTo = id => { const v = suited(id); return v.length > 1 ? {level: LEVELS[Math.min(...v.map(p => LEVELS.indexOf(p.level)))]} : v[0]; };

// ---------- the numbers for these people ----------
const R = recommend(D), F = surfFacts(D);
// Today counts from now plus the drive, not from when the page was built.
const clockNow = i => { const t = localNow(); return D.days[i].d === t.slice(0, 10) ? +t.slice(11, 13) + t.slice(14, 16) / 60 : undefined; };
const ranking = (i = S.day) => once('rank' + i, () => R.rank(viewers(), D.days[i], clockNow(i)));
const over = (d, until) => until != null && d.d + 'T' + until <= localNow();
const good = (i = S.day) => ranking(i).filter(r => r.ok && !over(D.days[i], r.until));
const common = (i = S.day) => once('all' + i, () => {
  const t = group() ? R.together(viewers(), D.days[i], clockNow(i)) : null;
  return t && !over(D.days[i], t.until) ? t : null;
});
// The score of a day: the best beach for one, the average of the common plan for a group.
const dayScore = i => once('day' + i, () => {
  if (!group()) return good(i)[0]?.score ?? null;
  const t = common(i);
  if (!t) return null;
  const all = t.people.map(p => p.score ?? 0);
  return all.reduce((a, b) => a + b, 0) / all.length;
});
function fit(id, h) {
  // On the coast map a beach has one number, the same as in the list.
  if (h == null && S.overview) { const r = ranking().find(x => x.spot === id); return r?.score ?? null; }
  h ??= S.hour;
  return once(S.day + '|' + h + '|' + id, () => {
    const all = suited(id).map(p => spots[id].levels.includes(p.level) ? R.score(p, day(), id, D.hours[h])?.score ?? null : 0);
    if (all.includes(null)) return null;
    return all.reduce((a, x) => a + x, 0) / all.length;
  });
}
// The beach to highlight on the map, and the second best.
function picked() {
  if (!known()) return [null, null];
  const t = common();
  if (t) { const ids = [...new Set(t.people.map(p => p.spot).filter(Boolean))]; return [ids[0] ?? null, ids[1] ?? null]; }
  const g = good();
  return [g[0]?.spot ?? null, g[1]?.spot ?? null];
}
// The second line of a label on the coast map: size and best time.
function markNote(id) {
  const r = ranking().find(x => x.spot === id);
  return r?.ok ? (F.row(day(), id, viewers()[0], r)?.size.text ?? '') + ', ' + span(r.from, r.until) : '';
}
const todayIso = () => localNow().slice(0, 10);
function relDay(iso, long = true) {
  const diff = Math.round((new Date(iso + 'T12:00') - new Date(todayIso() + 'T12:00')) / 864e5);
  return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : dayName(iso, long ? {weekday: 'long', day: 'numeric', month: 'long'} : {weekday: 'short', day: 'numeric'});
}
const span = (from, until) => p2(from) + ':00\u2013' + until;
const middle = (from, to) => D.hours.indexOf(Math.floor((from + to) / 2));
function leaveAt(id, from) {
  const t = Math.floor((from * 60 - spots[id].drive - 10) / 5) * 5, time = p2(Math.floor(t / 60)) + ':' + p2(t % 60);
  return spots[id].drive >= 5 && t > 0 && day().d + 'T' + time > localNow() ? time : null;
}
// "Today, 09:00–11:00, leave Sagres at 07:50", or once it has begun "Today until 11:00, go now, arrive about 09:55".
function whenLine(d, id, from, until, plan = null) {
  const now = clockNow(S.day), way = spots[id].drive, there = now + (way + 10) / 60, leave = plan?.leave || leaveAt(id, from);
  const clock = x => p2(Math.floor(x)) + ':' + p2(Math.floor(x % 1 * 12) * 5);
  const late = now != null && there > from;
  return `<p class="when"><span>${plan ? 'Group plan: ' + relDay(d.d).replace(/^To/, 'to') : relDay(d.d)}${late ? ' until ' + until : `, <span class="nb">${span(from, until)}</span>`}</span><span class="soft">${icon('car')}${late ? (way < 5 ? `Go now, ${Math.max(1, way)} min from ${esc(D.home)}` : 'Go now, arrive about ' + clock(there)) : leave && d.conf !== 'low' ? `Leave ${esc(D.home)} at ${leave}` : way + ' min drive'}</span></p>`;
}
// The day with the way out for this hour where facts.js and beachmap.js look for it.
function dayAt(spot, h) {
  const d = day(), w = d.ways?.[spot]?.[h], t = w && D.phrases[w[0]];
  const way = w && {h: D.hours[h], ...t, sure: w[1], current: D.phrases[w[6]], stay: w[5], ...(t.ok ? {line: w[2], exit: w[3], metres: w[4]} : {})};
  return {...d, paddle: d.ways && Object.fromEntries(LEVELS.map(l => [l, way ? {[spot]: way} : {}]))};
}
// Another good stretch of the same day, two hours or more.
function alsoGood(id, r) {
  const need = Math.max(5.5, r.score - 1), reach = (clockNow(S.day) ?? -9) + (spots[id].drive + 10) / 60, runs = [];
  for (const h of day().light) if ((h < r.from || h >= r.to) && h + 1 > reach && (fit(id, D.hours.indexOf(h)) ?? 0) >= need) { const last = runs.at(-1); last?.[1] === h ? last[1]++ : runs.push([h, h + 1]); }
  const best = runs.filter(([a, b]) => b - a >= 2 && b !== r.from && a !== r.to).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0];
  return best ? `Also good ${span(best[0], p2(best[1]) + ':00')}` : '';
}
const directions = s => `https://www.google.com/maps/dir/?api=1&destination=${s.park[0]},${s.park[1]}`;
const score = (x, cls = '') => x == null ? `<span class="score ${cls}">–</span>` : `<span class="score t${tier(x)} ${cls}">${x.toFixed(1)}<span class="sr"> out of 10</span></span>`;
// look: a dangerous current or an official warning. Then the word is not "Excellent", however good the waves are.
const bigScore = (x, early = false, look = false) => x == null ? '<span class="score big"><span>–</span></span>'
  : `<span class="score big ${look ? 'look' : 't' + tier(x)}${early ? ' early' : ''}"><span>${x.toFixed(1)}<span class="sr"> out of 10</span></span><small>${look ? 'Look first' : early ? 'Unsure' : WORD[tier(x)]}</small></span>`;

// ---------- address: #/ , #/who , #/log , #/arrifana?d=2026-12-30&h=10&with=0 ----------
function address(view, extra = {}) {
  const q = new URLSearchParams();
  if (S.day !== homeDay()) q.set('d', day().d);
  if (S.guests) q.set('for', pack(S.guests));
  for (const [k, v] of Object.entries(extra)) if (v != null) q.set(k, v);
  return '#/' + view + (String(q) ? '?' + q : '');
}
function homeDay() {
  // After the last light the question is about tomorrow.
  const now = localNow(), i = D.days.findIndex(d => d.d === now.slice(0, 10));
  if (i < 0) return now.slice(0, 10) < D.days[0].d ? 0 : D.days.length - 1;
  return now.slice(11, 16) >= D.days[i].surf_light[1].replace(/^(\d\d)/, h => p2(+h - 1)) && D.days[i + 1] ? i + 1 : i;
}
// Every step of the history knows how far down it was: back lands where you left, a new page starts at the top.
let places = {}, step = 0, shown = '', swift = false;
try { history.scrollRestoration = 'manual'; places = JSON.parse(sessionStorage.getItem('surf-places')) || {}; } catch {}
addEventListener('scroll', () => { places[step] = scrollY; }, {passive: true});
addEventListener('pagehide', () => { try { sessionStorage.setItem('surf-places', JSON.stringify(places)); } catch {} });
// Redraw, and what the person looks at stays where it is: `find` gives the part that must not move, or it is the one in the middle of the screen.
function hold(change, find) {
  if (!find && scrollY > 40) {
    const y = innerHeight / 2, id = [...document.querySelectorAll('#ranking,#beach .panel[id]')].filter(x => { const r = x.getBoundingClientRect(); return r.top <= y && r.bottom > y; }).pop()?.id;
    find = () => id && $(id);
  }
  const top = () => find?.()?.getBoundingClientRect().top, was = top();
  change();
  const by = top() - was;
  if (Math.abs(by) >= 1) scrollBy(0, by);
}
function route() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?'), q = new URLSearchParams(query);
  const d = D.days.findIndex(x => x.d === q.get('d'));
  const from = S.view, left = S.spot, been = history.state?.n, back = been != null && been !== step;
  if (been == null) history.replaceState({n: Math.random(), from: from ? shown : null}, '');
  step = history.state.n;
  memo = new Map();                                             // the clock has moved on
  S.day = d >= 0 ? d : homeDay();
  // Somebody added a friend and changed their mind.
  if (path !== 'who' && crew.some(p => p.level) && !known()) {
    for (let i = crew.length; i--;) if (!crew[i].level) S.draft = crew.splice(i, 1)[0];      // waits for the next "Add a friend"
    S.edit = 0; S.who = S.asked = 'all'; crewChanged();
  }
  if (S.mode === 'full') closeScene(false);
  // A shared plan opens at once, also for somebody who has not said who they are. The same people as here: nothing special.
  const sent = path === 'who' ? [] : unpack(q.get('for'));
  S.guests = sent.length && !(known() && pack(crew) === pack(sent)) ? sent : null;
  const as = +(q.get('as') ?? -1), plan = (q.get('plan') || '').match(/^(\d\d?)-(\d\d?)$/);
  S.who = people()[as] ? as : people()[S.asked] ? S.asked : 'all';
  S.plan = plan && spots[path] && +plan[1] < +plan[2] && D.hours.includes(+plan[1]) && D.hours.includes(+plan[2] - 1) ? {from: +plan[1], to: +plan[2], leave: /^\d\d:\d\d$/.test(q.get('leave')) ? q.get('leave') : null} : null;
  if (S.guests || known()) S.level = LEVELS[Math.max(...viewers().map(p => LEVELS.indexOf(p.level)))];
  if (path === 'log') S.view = 'log';
  else if (path === 'who' || !known() && !S.guests) { S.view = 'who'; S.next = path && path !== 'who' && spots[path] ? location.hash : S.next; if (!crew.length) crew.push({}); }
  else if (spots[path]) {
    S.view = 'beach';
    if (S.spot !== path) S.cam = S.mark = null, S.side = 0;
    S.spot = path;
    const h = day().light.includes(+q.get('h')) ? D.hours.indexOf(+q.get('h')) : -1;
    const r = beachRow();
    S.hour = h >= 0 && q.get('h') ? h : r?.from != null ? middle(r.from, r.to) : middle(12, 12);
  } else S.view = 'home';
  const moved = from !== S.view || (from === 'beach' && left !== S.spot);
  swift = moved && from && !back;
  if (moved) draw(); else hold(draw);
  swift = false;
  shown = location.hash || '#/';
  if (back || !from) scrollTo(0, places[step] || 0); else if (moved) scrollTo(0, 0);
  // Back on the list the beach you came from has the focus, everywhere else the page.
  const row = back && from === 'beach' && S.view === 'home' && [...$(S.door || 'ranking').querySelectorAll('a,button')].find(x => (x.dataset.beach || x.hash?.slice(2).split('?')[0]) === left);
  if (from && moved) (row || $('main')).focus({preventScroll: true});
}
// The row of the open beach. Coming from a plan for the group it keeps the hours of the plan.
function beachRow() {
  const r = ranking().find(x => x.spot === S.spot);
  if (!S.plan || group()) return r;
  const {from, to} = S.plan, hours = D.hours.slice(D.hours.indexOf(from), D.hours.indexOf(to - 1) + 1), all = hours.map(h => fit(S.spot, D.hours.indexOf(h)));
  if (all.includes(null)) return r;
  const x = Math.round(all.reduce((a, b) => a + b, 0) / all.length * 10) / 10, end = p2(to) + ':00';
  return {...r, ok: true, plan: true, from, to, until: end < day().surf_light[1] ? end : day().surf_light[1], score: x, scores: [x], good: [true]};
}
// `swap`: the same page, shown differently (another day). Back then leads to the page before, not through every day looked at.
const go = (hash, swap) => {
  if (swap && location.hash !== hash) history.replaceState(history.state, '', hash);
  if (location.hash === hash) route(); else location.hash = hash;
};
const atHour = () => address(S.spot, {h: D.hours[S.hour], ...(S.plan ? {as: S.who, plan: S.plan.from + '-' + S.plan.to, leave: S.plan.leave} : {})});
let noting = 0;
function setHour(h) {
  S.hour = h;
  if (S.view !== 'beach') return drawScene();
  drawHour();
  // The address follows when the hour stands still: Safari stops a page that changes it more than 100 times in 30 seconds.
  const here = step;
  clearTimeout(noting);
  noting = setTimeout(() => { if (here === step && S.mode !== 'full') { history.replaceState(history.state, '', atHour()); shown = location.hash; } }, 250);
}
// The one move of this page: the score that was tapped grows into the score of its beach. The rest is simply there, and a tap never waits for it.
const calm = matchMedia('(prefers-reduced-motion:reduce)');
let door = null, move = null;
$('home').addEventListener('click', e => { door = e.target.closest('a[href^="#/"],[data-beach]'); if (door) S.door = door.closest('#answer,#ranking')?.id; }, true);
function travel() {
  const from = door?.closest('.row,.mates button') || door && $('answer').querySelector('.pick'), tile = from?.querySelector('.score');
  door = null; move?.skipTransition(); move = null;
  if (!tile || S.view !== 'home' || !spots[location.hash.slice(2).split('?')[0]] || calm.matches || !document.startViewTransition || tile.getBoundingClientRect().bottom < 0) return route();
  const name = (el, on) => { if (el) el.style.viewTransitionName = on ? 'tile' : ''; };
  let to;
  name(tile, true);
  move = document.startViewTransition(() => { name(tile, false); route(); name(to = $('beach').querySelector('.pick .score'), true); });
  move.finished.finally(() => name(to, false));
}

// ---------- frame ----------
function draw() {
  const had = document.activeElement, days = $('days').contains(had);
  for (const v of ['who', 'home', 'beach', 'log']) $(v).hidden = v !== S.view;
  document.body.dataset.view = S.view;
  drawCrew(); drawDays();
  if (S.view === 'who') { placeScene(null); drawWho(); }
  else if (S.view === 'home') drawHome();
  else if (S.view === 'beach') drawBeach();
  else { placeScene(null); drawLog(); }
  document.title = (S.view === 'beach' ? spots[S.spot].name + ' · ' : '') + D.title;
  if (had && !had.isConnected) (days && $('days').querySelector('[aria-current]') || $('main')).focus({preventScroll: true});      // never leave the keyboard nowhere
}
function drawCrew() {
  // The same bar everywhere: on the forecast it says for whom, in the setup whose card is open.
  const box = $('crew'), setup = S.view === 'who';
  box.hidden = !setup && !known() && !S.guests;
  if (box.hidden) return;
  if (setup) {
    box.innerHTML = (crew.length > 1 ? crew.map((p, i) => `<button class="who" data-edit="${i}" aria-pressed="${i === S.edit}">${esc(called(i))}</button>`).join('') : '') +
      (crew.length < 8 ? `<button class="who add" data-add>${icon('plus', 18)}<span>${crew.length > 1 ? 'Add' : 'Add a friend'}</span></button>` : '');
    return;
  }
  if (S.guests) {
    box.innerHTML = `<span class="who me">${icon('share', 18)}<b>${S.guests.length > 1 ? 'Plan for ' + S.guests.length + ' surfers' : {beginner: 'For a beginner', advanced: 'For an advanced surfer', expert: 'For an expert'}[S.guests[0].level]}</b><span class="opt">, sent by a friend</span></span><button class="who add" data-mine>${known() ? (crew.length > 1 ? 'Show it for us' : 'And for me?') : 'And for me?'}${icon('chevron-right', 18)}</button>`;
    return;
  }
  if (crew.length === 1) {
    const p = crew[0], more = ['stance', 'board', 'paddle'].filter(k => p[k]).map(k => ({stance: F.stance, board: F.board, paddle: x => ({title: {building: 'little', normal: 'normal', strong: 'strong'}[x] + ' paddling'})})[k](p[k]).title.split(/[:,]/)[0].toLowerCase());
    box.innerHTML = `<button class="who me" data-edit="0">${icon('user')}<b>${esc(called(0))}</b><span>${NAME[p.level]}<span class="opt">${more.map(x => ', ' + x).join('')}</span></span>${icon('edit', 16)}<span class="sr">Change</span></button><button class="who add" data-add>${icon('plus', 18)}<span>Add<span class="wordy"> a friend</span></span></button>`;
  } else {
    box.innerHTML = `<button class="who" data-who="all" aria-pressed="${S.who === 'all'}">${icon('users')}Everyone</button>` +
      crew.map((p, i) => `<button class="who" data-who="${i}" aria-pressed="${S.who === i}">${esc(called(i))}</button>`).join('') +
      `<button class="who add" data-edit="${S.who === 'all' ? 0 : S.who}">${icon('edit', 18)}Edit<span class="sr"> the group</span></button>`;
  }
}
// The second tap of a double tap must not hit what has just appeared under the finger.
document.addEventListener('click', e => { if (e.detail > 1 && !e.target.closest('#scene,#hourbar')) { e.preventDefault(); e.stopPropagation(); } }, true);
$('crew').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('mine' in b.dataset) { const here = S.view === 'beach' ? S.spot : ''; S.guests = null; const own = address(here); if (known()) go(own); else { go('#/who'); S.next = own; } return; }
  if (b.dataset.who != null) return watch(b.dataset.who === 'all' ? 'all' : +b.dataset.who);
  if ('add' in b.dataset) return addFriend();
  S.edit = +b.dataset.edit; S.gone = null;
  if (S.view !== 'who') return go('#/who');
  drawWho(); inCrew();
};
// The chosen person stays in sight and keeps the focus.
function inCrew() { const b = $('crew').querySelector('[aria-pressed=true]'); b?.scrollIntoView({block: 'nearest', inline: 'nearest'}); b?.focus({preventScroll: true}); }
function watch(who) { S.who = S.asked = who; crewChanged(); if (S.plan) go(address(S.spot), true); else hold(draw); inCrew(); }
function addFriend() {
  if (crew.length > 7) return;
  S.edit = crew.push(S.draft || {}) - 1; S.draft = S.gone = null; S.who = S.asked = 'all';
  if (S.view !== 'who') return go('#/who');
  drawWho(); scrollTo(0, 0); $('nm').focus({preventScroll: true});
}
function drawDays() {
  const nav = $('days');
  nav.hidden = $('daysFor').hidden = !(S.view === 'home' || S.view === 'beach');
  $('daysFor').innerHTML = `<span>${S.view === 'beach' ? esc(spots[S.spot].name) + ' each day' : group() ? 'Best plan each day' : 'Your best beach each day<span class="opt">, with the drive counted</span>'}</span><span class="key"><i></i>Still unsure</span>`;
  if (nav.hidden) return;
  const old = nav.querySelector('ol')?.scrollLeft, now = D.days.findIndex(d => d.d >= todayIso()), first = now < 0 ? D.days.length - 1 : now;
  nav.innerHTML = '<ol>' + D.days.slice(first).map((d, k) => {
    const i = first + k, r = S.view === 'beach' ? ranking(i).find(x => x.spot === S.spot) : null;
    const v = r ? (S.plan && i === S.day ? beachRow().score : r.score) : dayScore(i), early = d.conf === 'low', where = !r && (group() ? common(i)?.area : good(i)[0]?.spot);
    return `<li><button data-day="${i}" ${i === S.day ? 'aria-current="date"' : ''} title="${early ? 'Still unsure, can change' : ''}">${relDay(d.d, false)}${score(v, 'tiny' + (early ? ' early' : ''))}${where ? `<span class="where">${esc(spots[where]?.name || where)}</span>` : ''}</button></li>`;
  }).join('') + '</ol>';
  const ol = nav.firstChild, cur = ol.querySelector('[aria-current]');
  document.documentElement.style.setProperty('--under', nav.offsetHeight + 'px');      // the bar with the hour stops below the days
  if (old != null) ol.scrollLeft = old;
  if (cur) { const l = cur.parentNode.offsetLeft - ol.offsetLeft; if (l < ol.scrollLeft || l + cur.offsetWidth > ol.scrollLeft + ol.clientWidth) ol.scrollLeft = l - 16; }
}
$('days').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  toDay(+b.dataset.day);
};
function toDay(i) {
  S.day = i;
  go(address(S.view === 'beach' ? S.spot : ''), true);
  $('days').querySelector('[aria-current]')?.focus({preventScroll: true});
}

// ---------- 1. who is surfing ----------
function choices(key, title, hint, cls, text) {
  const p = crew[S.edit], opts = OPTIONS[key].filter(v => key !== 'level' || D.levels.includes(v));
  return `<fieldset><legend>${title} <span data-hint="${key}">${hint}</span></legend><div class="opts ${cls}">${opts.map(v => {
    const t = text(v), top = key === 'level' && once('level' + v, () => R.rank([{level: v}], day(), clockNow(S.day))[0]);
    return `<label class="${key === 'level' && p.level && p.level !== v ? 'off' : ''}"><input type="radio" name="${key}" value="${v}" ${p[key] === v ? 'checked data-on="1"' : ''}>${icon.art(key + '-' + v)}<b>${esc(t.title)}</b><small>${say(t.line)}</small>${t.detail ? `<small>${say(t.detail)}</small>` : ''}${top ? `<small class="ans">${relDay(day().d)}: ${top.ok ? `<b>${esc(spots[top.spot].name)}</b>, ${top.score.toFixed(1)} out of 10` : 'no good beach'}</small>` : ''}</label>`;
  }).join('')}</div></fieldset>`;
}
function drawWho() {
  S.edit = Math.min(S.edit, crew.length - 1);
  const many = crew.length > 1, me = S.edit === 0, gone = S.gone;
  drawCrew();
  // With friends the title is the name of the one whose card this is, and can be typed over.
  $('who').innerHTML = `<header><h1 id="whoTitle" class="${many ? 'sr' : ''}">${many ? 'Who’s surfing?' : 'Tell us how you surf'}</h1>
    ${many ? `<div class="namebar"><label class="name"><span class="sr">Name</span><input id="nm" maxlength="16" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="${me ? 'You' : 'Friend ' + (S.edit + 1)}" value="${esc(crew[S.edit].name)}">${icon('edit', 20)}</label><button class="btn quiet" data-drop aria-label="Remove ${esc(called(S.edit))}">${icon('trash')}Remove</button></div>`
      : `<p>We find your best beach between Arrifana and Portimão, hour by hour. The same waves can be great for one surfer and dangerous for another. We only need your level, and it stays on this device.</p>`}</header>
    ${gone ? `<p class="undo"><span role="status">${esc(gone.name)} removed.</span> <button class="link" data-undo>Undo</button></p>` : ''}
    <form>
    ${choices('level', esc(levelOf()), 'Not sure? Take the lower one.', 'level', F.level)}
    <div class="cols">${choices('stance', 'How you stand', 'optional', 'two', F.stance)}${choices('paddle', 'Paddling fitness', 'optional', 'three', F.paddleFitness)}</div>
    ${choices('board', 'Board', 'optional', 'five', F.board)}
    </form><button class="btn inflow" data-more>${icon('plus')}Add a friend</button>
    <div id="done"><div><div class="now" aria-live="polite"></div><button class="btn main" data-done></button></div></div>`;
  drawDone();
}
const levelOf = () => S.edit === 0 && !crew[0].name ? 'Your level' : called(S.edit) + '’s level';
function drawDone() {
  // What we take when somebody leaves a question open.
  const usual = D.people.levels[crew[S.edit].level];
  for (const [k, text] of [['paddle', F.paddleFitness], ['board', F.board]]) $('who').querySelector(`[data-hint=${k}]`).textContent = 'optional' + (usual && crew[S.edit].level !== 'beginner' ? `, otherwise we take “${text(usual[k]).title.toLowerCase()}”` : '');
  const ready = known(), missing = crew.findIndex(p => !p.level), btn = $('who').querySelector('[data-done]'), now = $('who').querySelector('.now');
  btn.setAttribute('aria-disabled', !ready);                     // stays tappable, to show what is missing
  btn.textContent = crew.length > 1 ? 'Show our forecast' : 'Show my forecast';
  if (!ready) { now.innerHTML = `<p>${crew.length > 1 && missing !== S.edit ? 'Choose a level for ' + esc(called(missing)) : 'Choose a level to see the best beach'}</p>`; return; }
  const keep = S.who;
  S.who = 'all'; memo = new Map();
  const t = common(), top = !group() && good()[0], when = relDay(day().d);
  now.innerHTML = t ? `${score(dayScore(S.day))}<p><b>Around ${esc(t.area)}</b><br><span class="small soft">${when}, ${span(t.from, t.until)}</span></p>`
    : top ? `${score(top.score)}<p><b>${esc(spots[top.spot].name)}</b><br><span class="small soft">${when}, ${span(top.from, top.until)}</span></p>`
    : `<p><b>${group() ? 'No area is good for all of you' : 'No good beach'}</b><br><span class="small soft">${when}. Look at the other days.</span></p>`;
  S.who = keep; memo = new Map();
}
$('who').onchange = e => {
  if (e.target.id === 'nm') return;
  const first = e.target.name === 'level' && !crew[S.edit].level, box = e.target.closest('.opts');
  crew[S.edit][e.target.name] = e.target.value;
  crewChanged(); drawDone();
  if (e.target.name !== 'level') return;
  // On a phone the other levels fold to one line and, the first time, the next question comes into view above the bar.
  hold(() => { box.classList.remove('ask'); for (const l of box.children) l.classList.toggle('off', !l.control.checked); }, () => e.target.parentNode);
  if (!first || wideScreen.matches) return;
  const edge = x => x.getBoundingClientRect(), by = Math.min(edge($('who').querySelector('.cols fieldset')).bottom + 8 - edge($('done')).top, edge(e.target.parentNode).top - edge($('top')).bottom - 8);
  if (by > 0) scrollBy({top: by, behavior: calm.matches ? 'auto' : 'smooth'});      // never so far that the chosen card leaves the screen
};
$('who').oninput = e => {
  if (e.target.id !== 'nm') return;
  const v = e.target.value.trim().slice(0, 16);
  if (v) crew[S.edit].name = v; else delete crew[S.edit].name;
  crewChanged();
  $('crew').querySelector('[aria-pressed=true]').textContent = called(S.edit);
  $('who').querySelector('legend').firstChild.textContent = levelOf() + ' ';
};
$('who').onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'nm') ($('who').querySelector('[name=level]:checked') || $('who').querySelector('[name=level]')).focus({preventScroll: true}); };
$('who').onsubmit = e => e.preventDefault();
$('who').onclick = e => {
  // A second tap on an optional choice takes it back.
  const radio = e.target.closest('input[type=radio]');
  if (radio) { if (radio.name !== 'level' && radio.dataset.on) { radio.checked = false; delete radio.dataset.on; delete crew[S.edit][radio.name]; crewChanged(); drawDone(); }
    else { for (const x of $('who').querySelectorAll(`[name=${radio.name}]`)) delete x.dataset.on; radio.dataset.on = 1; } return; }
  const b = e.target.closest('button');
  if (!b) return;
  if ('more' in b.dataset) addFriend();
  else if ('drop' in b.dataset) {
    S.gone = {i: S.edit, name: called(S.edit), p: crew.splice(S.edit, 1)[0]};
    S.edit = 0; S.who = S.asked = 'all'; crewChanged(); drawWho(); scrollTo(0, 0); $('who').querySelector('[data-undo]').focus({preventScroll: true});
  }
  else if ('undo' in b.dataset) { crew.splice(S.gone.i, 0, S.gone.p); S.edit = S.gone.i; S.gone = null; crewChanged(); drawWho(); inCrew(); }
  else if ('done' in b.dataset) {
    if (!known()) return missing();
    S.gone = null; crewChanged();
    // Opened from the forecast or a beach: back there, to the same place. On the first visit the setup leaves no step behind.
    const next = S.next; S.next = null;
    if (!next && /^#\/(?!log)/.test(history.state?.from)) history.back(); else go(next || '#/', true);
  }
};
// The button was tapped too early: open the card without a level and frame its three choices.
function missing() {
  const i = crew.findIndex(p => !p.level);
  if (crew[S.edit].level) { S.edit = i; drawWho(); }
  const box = $('who').querySelector('.opts.level');
  box.classList.add('ask'); box.parentNode.scrollIntoView({block: 'nearest'}); box.querySelector('input').focus({preventScroll: true});
}

// ---------- 2. the forecast ----------
const chip = (f, cls = 'chip') => f ? `<div class="${cls} ${f.tone || ''}">${icon(f.icon, 24)}<small>${esc(f.label)}</small><b>${say(f.value)}</b></div>` : '';
function notices(d, spot) {
  // On a beach page the checklist says it.
  const list = (d.warnings || []).filter(w => w.area === 'FAR' || (w.area === 'BJA' && (!spot || S.view === 'home' || spot.region === 'west')));
  return list.map(w => `<p class="note warn">${icon('warning')}<span><b>Official ${esc(w.level)} warning:</b> ${esc(w.kind)}, ${[w.from, w.to].map(t => (t.slice(0, 10) === d.d ? '' : dayName(t.slice(0, 10), {weekday: 'short'}) + ' ') + t.slice(11, 16)).join(' to ')}${w.area === 'BJA' ? ', west coast' : ''}</span></p>`).join('');
}
function drawHome() {
  const d = day(), list = good(), t = common(), note = (viewers().every(p => p.level === 'beginner') && /^Live /.test(D.notes[d.d] || '') ? '' : D.notes[d.d])?.replace(/^Live (\d\d):(\d\d).*/, (all, h, m) => clockNow(S.day) - h - m / 60 > 2 ? '' : all);
  const age = (new Date(localNow()) - new Date(D.fetched || D.built)) / 36e5, ended = todayIso() > D.days.at(-1).d;
  $('daynote').innerHTML = (ended || age > 20 ? `<p class="note warn">${icon('warning')}<span><b>${ended ? 'This forecast ended on ' + dayName(D.days.at(-1).d, {day: 'numeric', month: 'long'}) : 'This forecast is almost a day old'}.</b> Get a new one before you trust it.</span></p>` : '') + (note ? `<p class="note soft">${icon('info')}<span>${say(note)}</span></p>` : '') +
    (d.warnings == null && d.conf !== 'low' ? `<p class="note soft">${icon('warning')}<span>The official sea warnings for this day are missing here. <a href="https://www.ipma.pt" target="_blank" rel="noopener">Check ipma.pt</a></span></p>` : '');
  const outlook = d.conf === 'low' ? `<p class="note soft">${icon('info')}<span>Still unsure: beach and time can change. Look again the day before.</span></p>` : '';
  if (group()) $('answer').innerHTML = groupAnswer(d, t) + notices(d) + outlook;
  else if (list[0]) {
    const r = list[0], s = spots[r.spot], p = viewers()[0], v = F.verdict(d, r.spot, p, r, r.score), f = F.at(dayAt(r.spot, middle(r.from, r.to)), middle(r.from, r.to), r.spot, p);
    // The average of the session, the same as in the list. Words that repeat the label go.
    const avg = F.row(d, r.spot, p, r);
    for (const k of ['size', 'wind', 'crowd', 'direction', 'current', 'tide']) f[k] = avg?.[k] && {...avg[k], value: avg[k].text.replace(/ current$/, '')};
    const early = d.conf === 'low', higher = list.slice(1).find(x => x.score > r.score && spots[x.spot].drive > s.drive);
    $('answer').innerHTML = `<div class="pick">${bigScore(r.score, early, v.word === 'Look first')}<h1>${esc(s.name)}</h1>
      ${whenLine(d, r.spot, r.from, r.until)}</div>
      <p class="why">${say(v.why)}${higher ? ` <span class="soft">${esc(spots[higher.spot].name)} has ${higher.score.toFixed(1)}, but the drive is ${spots[higher.spot].drive}&nbsp;min instead of&nbsp;${s.drive}.</span>` : ''}${S.day !== homeDay() && d.conf !== 'low' ? ` <span class="soft">${say(v.confidence.note)}</span>` : ''}</p>
      ${notices(d, s)}<div class="chips" aria-label="At a glance">${chip(f.size)}${chip(f.wind)}${chip(f.direction)}${chip(f.crowd)}${chip(f.current)}${chip(f.tide)}</div>${outlook}
      <div class="acts"><a class="btn main" href="${address(r.spot)}">See the beach${icon('chevron-right')}</a><a class="btn" href="${directions(s)}" target="_blank" rel="noopener">${icon('car')}Directions</a></div>`;
  } else $('answer').innerHTML = nothing(d) + notices(d);
  drawList();
  S.overview = true;
  const [lead] = picked(), r = lead && ranking().find(x => x.spot === lead);
  if (lead) S.spot = lead;
  S.hour = t ? middle(t.from, t.to) : r?.from != null ? middle(r.from, r.to) : S.hour;
  placeScene(wideScreen.matches || S.map ? 'dock' : null);
}
// Nothing today: say why, and when it gets better.
function nothing(d) {
  const p = viewers()[0], ended = R.rank(viewers(), d).some(r => r.ok), next = D.days.findIndex((x, i) => i > S.day && (dayScore(i) ?? 0) >= 3);
  return `<h1>${ended ? 'The good hours are over for today' : 'No good beach ' + (S.day === homeDay() || /^To/.test(relDay(d.d)) ? relDay(d.d).replace(/^To/, 'to') : 'on ' + relDay(d.d))}</h1>
    ${ended ? '' : `<p class="why">${say(d.picks[p.level].why || 'No beach suits you and your board on this day.')}</p>`}
    ${next < 0 ? '<p class="soft">No better day in this forecast yet.</p>' : `<div class="acts"><button class="btn main" data-day="${next}">Next good day: ${relDay(D.days[next].d)}${icon('chevron-right')}</button></div>`}`;
}
// Kilometres between two beaches as the crow flies.
const apart = (a, b) => { const [x, y] = [spots[a].park, spots[b].park], k = Math.PI / 180; return 111.2 * Math.hypot(x[0] - y[0], (x[1] - y[1]) * Math.cos(37.1 * k)); };
function groupAnswer(d, t) {
  S.together = null;
  // A strong current belongs on the card, not only on the beach page.
  const pull = (id, from, until, learner) => { const c = Math.max(-1, ...D.hours.map((h, i) => h >= from && h < +until.slice(0, 2) + until.slice(3) / 60 ? d.current?.[id]?.[i]?.[2] ?? -1 : -1));      // the worst hour of the session
    return c >= 2 || c === 1 && learner ? ` <span class="flag${c === 1 ? ' care' : ''}">${['', 'Medium', 'Strong', 'Dangerous'][c]} current.</span>` : ''; };
  const solo = viewers().map(p => { const r = R.rank([p], d, clockNow(S.day))[0]; return r.ok && !over(d, r.until) ? r : null; });
  const reason = (i, m, from, until) => { const p = viewers()[i], to = D.hours.find(h => h + 1 >= +until.slice(0, 2) + until.slice(3) / 60) + 1; return F.verdict(d, m.spot, p, {from, to, until}, m.score).short; };
  const line = (i, m, from, until) => {
    const who = S.who === 'all' ? called(i) : called(S.who), mine = solo[i], better = t && m?.spot && mine?.spot && mine.spot !== m.spot && mine.score - m.score >= .3;
    if (!m?.spot) return `<li><button data-solo="${i}">${score(null)}<b>${esc(who)}</b><small>${say(m?.reason || d.picks[viewers()[i].level].why || 'No good beach on this day.')}</small></button></li>`;
    return `<li><button data-beach="${m.spot}" data-as="${S.who === 'all' ? i : S.who}">${score(m.score)}<span><b>${esc(who)}</b> at <b>${esc(spots[m.spot].name)}</b>${t ? '' : ', ' + span(from, until)}</span>
      <small>${say(reason(i, m, from, until))}${pull(m.spot, from, until, viewers()[i].level === 'beginner')}${t && viewers()[i].level === 'beginner' && t.people.filter(x => x.spot === m.spot).length === 1 ? ` <span class="flag">Nobody of your group would be with ${i ? esc(who) : 'you'} here.</span>` : ''}${better ? ` Better without the group: ${esc(spots[mine.spot].name)}, <span class="nb">${span(mine.from, mine.until)}</span>, score&nbsp;${mine.score.toFixed(1)}.` : ''}</small><span class="go">${icon('chevron-right')}</span></button></li>`;
  };
  if (t) {
    const leave = t.people.filter(p => p.spot).map(p => leaveAt(p.spot, t.from)).filter(Boolean).sort()[0], same = new Set(t.people.map(p => p.spot).filter(Boolean)).size === 1;
    const ids = [...new Set(t.people.map(p => p.spot).filter(Boolean))], names = ids.map(id => spots[id].name), km = Math.max(...ids.flatMap(a => ids.map(b => apart(a, b))));
    const title = same ? 'Together at ' + names[0] : names.join(' + ').length < 34 ? names.join(' + ') : names.length + ' beaches near ' + (spots[t.area]?.name || t.area);
    S.together = {from: t.from, to: t.to, leave};
    return `<h1>${esc(title)}</h1>
      <p class="when"><span>${relDay(d.d)}, <span class="nb">${span(t.from, t.until)}</span></span>${leave ? `<span class="soft">${icon('car')}Leave ${esc(D.home)} at ${leave}</span>` : ''}</p>
      ${same ? '' : `<p class="soft">No single beach suits all of you, so you would split up, ${km < 1 ? 'next to each other' : 'about ' + Math.round(km) + ' km apart'}.</p>`}
      <ul class="mates">${t.people.map((m, i) => line(i, m, t.from, t.until)).join('')}</ul>`;
  }
  if (!solo.some(Boolean)) return nothing(d);
  return `<h1>No area for all of you ${/^To/.test(relDay(d.d)) ? relDay(d.d).replace(/^To/, 'to') : 'on ' + relDay(d.d)}</h1><p class="soft">This is the best beach for each of you:</p>
    <ul class="mates">${solo.map((m, i) => line(i, m, m?.from, m?.until)).join('')}</ul>`;
}
$('answer').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.day) toDay(+b.dataset.day);
  else if (b.dataset.solo) watch(+b.dataset.solo);
  else if (b.dataset.beach) { const t = S.together; go(address(b.dataset.beach, {as: b.dataset.as, ...(t ? {plan: t.from + '-' + t.to, leave: t.leave} : {})})); }
};
// Why a beach is not worth it, in a few words.
function whyNot(r) {
  const p = viewers()[0];
  if (group()) return 'Suits none of you';
  if (r.from == null) return day().personal.closed[r.spot]?.includes('2') ? 'Official red warning' : clockNow(S.day) != null && day().h[r.spot].some(covered) ? 'Too late to get there' : 'No forecast';
  if (over(day(), r.until)) return 'The good hours are over';
  const why = F.verdict(day(), r.spot, p, r, r.score).why, size = why.match(/^Too (big|small|flat)\b.*?([\d.]+ m)/i);
  return size ? `Too ${size[1]}, ${size[2]}` : why.split(/[:.]( |$)/)[0].replace(' for you', '').replace('Not a beach for', 'Not for');
}
const strip = id => `<span class="strip" aria-hidden="true">${day().light.map(h => `<i class="t${tier(fit(id, D.hours.indexOf(h)) ?? 0)}"></i>`).join('')}</span>`;
function drawList() {
  const list = good(), rest = ranking().filter(r => !list.includes(r)), many = group(), d = day();
  const cell = f => f ? `<span>${icon(f.icon, 18)}${esc(f.text.split(',')[0])}</span>` : '<span class="none" aria-hidden="true">–</span>';
  const mates = r => `<span class="crews">${r.good.every(Boolean) ? 'Good for everyone' : 'Only for ' + r.good.map((g, i) => g && esc(called(i))).filter(Boolean).join(' and ')}</span>`;
  const row = r => {
    const s = spots[r.spot], f = F.row(d, r.spot, viewers()[Math.max(0, r.scores.indexOf(Math.max(...r.scores.filter((_, i) => r.good[i]))))], r);
    const flag = f.current && (f.current.tone === 'danger' || /strong|danger/i.test(f.current.text)) ? `<span class="flag">${icon('current', 16)}${esc(f.current.text)}</span>` : '';
    return `<li><a class="row" href="${address(r.spot)}">${score(r.score)}
      <span class="nm nmw">${esc(s.name)}${many ? mates(r) : ''}</span><span class="win">${span(r.from, r.until)}</span>
      <span class="meta"><span class="plain">${cell(f.size)}</span><span class="opt">${cell(f.wind)}</span><span class="opt">${cell(f.direction)}</span>${cell(f.crowd)}<span class="plain">${icon('car', 18)}${s.drive} min</span>${flag}</span>${many ? '' : strip(r.spot)}</a></li>`;
  };
  $('ranking').innerHTML = `<div class="bar"><h2>${list.length ? (many ? 'Beaches for the group' : 'Beaches for ' + (S.who === 'all' || S.who === 0 ? 'you' : esc(called(S.who)))) : 'The coast'}</h2>
    <div class="seg listmap" role="group" aria-label="Show as"><button data-map="0" aria-pressed="${!S.map}">${icon('list', 18)}List</button><button data-map="1" aria-pressed="${S.map}">${icon('map', 18)}Map</button></div></div>
    <div class="body" ${S.map && !wideScreen.matches ? 'hidden' : ''}>${list.length ? `<div class="rows"><div class="row heads" aria-hidden="true"><span>Score</span><span>Beach</span><span>Best time</span><span>Waves</span><span>Wind</span><span>Left or right</span><span>Crowd</span><span>Drive</span></div><ul>${(many && !S.all ? list.slice(0, 6) : list).map(row).join('')}</ul>${many && list.length > 6 ? `<button class="link more" data-all aria-expanded="${S.all}">${S.all ? 'Show only the best six' : `Show all ${list.length} beaches that suit one of you`}${icon('chevron-down', 18)}</button>` : ''}</div><p class="small soft">Scores go from 0 to 10. ${many ? 'Beaches that suit most of you come first.' : 'Our choice comes first, because a short drive counts too.'}${many ? '' : ` The coloured bar shows the score of every hour from ${p2(d.light[0])}:00&nbsp;to&nbsp;${p2(d.light.at(-1) + 1)}:00.`}</p>` : ''}
    ${rest.length ? `<div class="rows">${list.length ? `<button class="link more" data-rest aria-expanded="${S.rest}">${S.rest ? 'Hide these beaches' : `Show ${rest.length} beaches not for ${many ? 'any of you' : 'you'} ${/^To/.test(relDay(d.d)) ? relDay(d.d).replace(/^To/, 'to') : 'on this day'}`}${icon('chevron-down', 18)}</button>` : ''}<ul ${S.rest || !list.length ? '' : 'hidden'}>${rest.map(r => `<li><a class="row not" href="${address(r.spot)}">${score(r.from == null ? null : r.score ?? 0)}<span class="nm">${esc(spots[r.spot].name)}</span><span class="soft small">${esc(whyNot(r))}</span></a></li>`).join('')}</ul></div>` : ''}</div>`;
}
$('ranking').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.map) { S.map = b.dataset.map === '1'; drawList(); placeScene(wideScreen.matches || S.map ? 'dock' : null); $('ranking').scrollIntoView({block: 'start'}); $('ranking').querySelector(`[data-map="${+S.map}"]`).focus({preventScroll: true}); }
  else if ('all' in b.dataset) {
    // Open: the next beaches appear where the button was. Close: the button stays under the finger.
    const find = () => $('ranking').querySelector('[data-all]');
    S.all = !S.all; hold(drawList, S.all ? () => $('ranking') : find); find().focus({preventScroll: true});
  }
  else if ('rest' in b.dataset) { S.rest = !S.rest; drawList(); $('ranking').querySelector('[data-rest]').focus({preventScroll: true}); }
};

// ---------- 3. one beach ----------
let chart, camTimer = 0;
// Live pictures only play where the page may load other sites: GitHub Pages or our own server.
const CAN_STREAM = /^(localhost|127\.0\.0\.1|192\.168\..+|10\..+|172\.(1[6-9]|2\d|3[01])\..+|.+\.local|.+\.github\.io)$/.test(location.hostname);
function drawBeach() {
  const s = spots[S.spot], d = day(), r = beachRow(), p = viewers()[0], many = group();
  const v = r.ok && !many ? F.verdict(d, s.id, p, r, r.score) : null, gone = over(d, r.until), own = s.cams.some(c => !c.nearby), better = !r.ok && !many && good()[0];
  chart?.destroy(); chart = null; clearInterval(camTimer); clearInterval(playing); playing = 0;
  if ($('beach').contains($('scene'))) placeScene(null);
  // On a computer two columns: the picture and the map, beside them the hours and what they mean.
  const part = {
    media: '<section class="panel media" id="media" aria-label="The forecast in 3D"></section>',
    cam: own ? '<section class="panel media" id="camPanel" aria-label="Webcam"></section>' : '',
    hours: '<section class="panel" id="hoursPanel"><h2>Choose an hour</h2><div id="hours"></div></section>',
    // The hour stays at the top of the screen, with one step back and forward, above everything it changes.
    bar: `<div id="hourbar"><h2 id="factsTitle"></h2><p id="factsNow" aria-live="polite"></p><button data-step="-1" aria-label="One hour earlier">${icon('chevron-left', 22)}</button><button data-step="1" aria-label="One hour later">${icon('chevron-right', 22)}</button></div>`,
    facts: '<section class="panel" id="factsPanel" aria-labelledby="factsTitle"><p class="soft" id="hourScore"></p><div class="facts" id="facts"></div></section>',
    map: `<section class="panel" id="mapPanel"><h2>${suited(s.id).some(x => x.level === 'beginner') ? 'Where to stand' : 'Where to paddle out'}</h2><p class="soft small">Seen from the sand: the sea is at the top.</p><div id="beachmap"></div><ul class="keys" id="keys"></ul></section>`};
  $('beach').innerHTML = `<div class="tools"><a class="back" href="${address('')}">${icon('chevron-left', 20)}All beaches</a>
      <button class="btn quiet" data-share>${icon('share')}<span>Send<span class="opt"> to friends</span></span></button><a class="btn" href="${directions(s)}" target="_blank" rel="noopener">${icon('car')}Directions</a></div>
    <header><div class="pick">${bigScore(r.from == null ? null : r.score, d.conf === 'low', v?.word === 'Look first')}<h1>${esc(s.name)}</h1>
      ${r.ok && !gone ? whenLine(d, s.id, r.from, r.until, r.plan && S.plan) : `<p class="when"><span>${esc(whyNot(r))}</span><span class="soft">${relDay(d.d)}</span></p>`}</div>
    ${many ? `<ul class="mates panel">${r.scores.map((x, i) => `<li><button data-who="${i}">${score(r.good?.[i] ? x : null)}<b>${esc(called(i))}</b><small>${say(r.from == null ? whyNot(r) : F.verdict(d, s.id, crew[i], r, r.good?.[i] ? x : 0).short)}</small><span class="go">${icon('chevron-right')}</span></button></li>`).join('')}</ul>`
      : `<p class="why">${v ? `${say(v.why)} <span class="soft">${say(v.limits)}${alsoGood(s.id, r) ? ' ' + say(alsoGood(s.id, r)) + '.' : ''}</span>` : say(r.from == null ? '' : F.verdict(d, s.id, p, r, r.score).why)}</p>`}
    ${better ? `<p class="note"><a class="link" href="${address(better.spot)}">Better for ${many ? 'you' : S.guests || S.who > 0 ? esc(called(S.who === 'all' ? 0 : S.who)) : 'you'}: ${esc(spots[better.spot].name)}, <span class="nb">${span(better.from, better.until)}</span>, <span class="nb">score ${better.score.toFixed(1)}${icon('chevron-right', 18)}</span></a></p>` : ''}
    ${notices(d, s)}<div id="first"></div></header>
    <div class="board">${wideScreen.matches ? `<div>${part.media}${part.map}</div><div>${part.hours}${part.cam}${part.bar}${part.facts}</div>` : part.media + part.hours + part.bar + (speakTo(s.id).level === 'beginner' ? part.map + part.facts : part.facts + part.map)}</div>
    <section class="panel" id="checksPanel"><h2>Before you get in</h2><ul class="checks" id="checks"></ul></section>
    <section class="panel" id="more"></section>`;
  drawMedia(); drawHours(); drawHour(); drawMore();
}
function drawHour() {
  const s = spots[S.spot], h = S.hour, d = dayAt(s.id, h), person = speakTo(s.id), f = F.at(d, h, s.id, person), r = beachRow(), win = r?.ok && D.hours[h] >= r.from && D.hours[h] < r.to ? r : undefined, hour = p2(D.hours[h]) + ':00';
  markHour();
  $('factsTitle').textContent = 'At ' + hour;
  const mine = fit(s.id, h), reach = clockNow(S.day) == null ? -9 : clockNow(S.day) + (s.drive + 10) / 60, open = d.light.filter(x => x + 1 > reach).map(x => D.hours.indexOf(x));
  const top = open.reduce((a, i) => (fit(s.id, i) ?? -1) > (fit(s.id, a) ?? -1) ? i : a, open[0]), low = top != null && mine != null && fit(s.id, top) - mine >= .7 && F.lower(d, h, top, s.id, person);
  $('factsNow').innerHTML = (mine == null ? '' : score(mine, 'tiny')) + (at(s.id, h)[0] == null ? '' : `<span>${metres(at(s.id, h)[0])}</span>`);
  $('hourScore').textContent = mine == null || !f.ok || top !== h && !low ? '' : `Score ${mine.toFixed(1)}` + (top === h ? ', the best hour of the day.' : low ? `, lower than at ${p2(D.hours[top])}:00: ${low}.` : '.');
  const sw = d.swell[h], swell = sw?.[0] != null && {icon: 'wave', label: 'Swell at sea', value: `${metres(sw[0])}, every ${Math.round(sw[1])} s`, note: `Waves far out, from the ${F.compass(sw[2])}. More seconds, more power`};
  const item = x => x ? `<div class="fact ${x.tone || ''}">${icon(x.icon, 24)}<div class="k"><span>${esc(x.label)}</span><b>${say(x.value)}</b></div>${x.note ? `<p>${say(x.note)}</p>` : ''}</div>` : '';
  $('facts').innerHTML = f.ok ? (f.stop ? `<div class="stop">${icon('warning', 24)}<div><b>${say(f.stop.title)}</b><p>${say(f.stop.text)}</p></div></div>` : '') +
    [f.size, f.wind, f.current, f.shape, f.direction, f.sets, f.tide, f.paddle, f.crowd].map(item).join('') +
    ([f.power, f.waves].some(Boolean) ? `<details class="fold" id="f-extra"${S.open.has('extra') ? ' open' : ''}><summary><span>More: power, ${f.waves ? 'waves for you, ' : ''}swell</span><span class="chev">${icon('chevron-down', 20)}</span></summary>${[f.power, f.waves, swell].map(item).join('')}</details>` : '') : `<p class="skel">${esc(f.why)}</p>`;
  const first = F.before(d, h, s.id, person, win).find(x => ['danger', 'care'].includes(x.tone) && !/^(Official|Car park|Out of)/.test(x.title)), told = first && $('beach').querySelector('.why')?.textContent.includes(tidy(first.title));      // not twice below each other
  $('first').innerHTML = first && !told ? `<button class="note ${first.tone}" data-checks>${icon(first.icon, 22)}<span><b>${say(first.title)}.</b> ${say(first.text.split(/(?<=\.) /)[0])} <u>Read more before you get in</u></span></button>` : '';
  $('checks').innerHTML = F.before(d, h, s.id, person, win).filter(x => !/^(Way |Where to stand|Leave )/.test(x.title)).map(x => `<li class="${x.tone || ''}">${icon(x.icon, 24)}<div><b>${x.href ? `<a href="${esc(x.href)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : esc(x.title)}</b>${x.text ? `<p>${say(x.text)}</p>` : ''}</div></li>`).join('');
  // Map and 3D are the slow part. On a new page the words come first, and while a finger moves across the hours they wait until it rests.
  const rest = () => { if (S.view === 'beach') { drawMap(); drawTable(); drawScene(); } };
  clearTimeout(resting);
  if (drag?.on) resting = setTimeout(rest, 90); else if (swift) requestAnimationFrame(() => { resting = setTimeout(rest); }); else rest();
}
let resting = 0;
// The table is drawn once per day, the hour only moves its mark: nothing under the finger is replaced.
function markHour() {
  const box = $('hours'), light = day().light.map(h => D.hours.indexOf(h));
  for (const b of box.querySelectorAll('button.h')) { const on = +b.dataset.h === S.hour; b.setAttribute('aria-pressed', on); b.tabIndex = on || !light.includes(S.hour) ? 0 : -1; }
  box.querySelectorAll('.c.hh').forEach((c, k) => c.classList.toggle('sel', light[k] === S.hour));
  for (const b of $('hourbar').querySelectorAll('button')) b.disabled = light[light.indexOf(S.hour) + +b.dataset.step] == null;
}
function drawHours() {
  const d = day(), s = spots[S.spot], r = beachRow(), light = d.light, n = light.length, idx = light.map(h => D.hours.indexOf(h));
  const z = d.sea, lo = Math.min(...z), hi = Math.max(...z), first = idx[0], last = idx.at(-1), X = i => (i - first + .5) / n * 100, Y = v => 36 - 28 * (v - lo) / (hi - lo || 1);
  let path = `M${X(first - .5)} ${Y((z[Math.max(0, first - 1)] + z[first]) / 2)}`;
  for (let i = first; i <= last; i++) path += `L${X(i)} ${Y(z[i])}`;
  path += `L100 ${Y((z[last] + z[Math.min(z.length - 1, last + 1)]) / 2)}`;
  const reach = clockNow(S.day) == null ? -1 : clockNow(S.day) + (s.drive + 10) / 60, past = h => h + 1 <= reach ? ' past' : '';      // too late to be there
  const line = (row, name, ic, make) => `<span class="lab${row === 1 ? ' hh' : ''}" style="--row:${row}">${ic ? icon(ic, 20) : ''}<span>${name}</span></span>` + idx.map((i, k) => `<span class="c${past(light[k])}${row === 1 ? ' hh' : ''}" style="--row:${row};--c:${k + 1}">${make(i, light[k])}</span>`).join('');
  $('hours').innerHTML = `<div class="hours" style="--n:${n}">
    ${r.ok ? `<span class="in${tier(r.score) < 3 ? ' f' : ''}" style="--from:${light.indexOf(r.from) + 1};--to:${light.indexOf(r.to - 1) + 2}"></span>` : ''}
    ${line(1, 'Hour', 'clock', (i, h) => p2(h))}
    ${line(2, 'Score', 'star', i => { const x = fit(s.id, i); return x == null ? '–' : `<span class="score tiny t${tier(x)}">${Math.round(x)}</span>`; })}
    ${line(3, 'Waves, m', 'wave', i => at(s.id, i)[0]?.toFixed(1) ?? '–')}
    ${line(4, 'Wind, km/h', 'wind', i => { const w = at(s.id, i); return w[1] == null ? '–' : `<span class="wd"><span style="transform:rotate(${(w[3] ?? 0) + 180}deg);display:block">${icon('arrow-up', 16)}</span>${w[1]}</span>`; })}
    <span class="lab" style="--row:5">${icon('tide-high', 20)}<span>Tide</span></span><svg class="tide" style="--row:5" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="${path}L100 40L0 40Z"/><path class="ln" d="${path}"/></svg>
    ${idx.map((i, k) => `<button class="h" style="--c:${k + 1}" data-h="${i}" aria-label="${p2(light[k])}:00, ${fit(s.id, i) == null ? 'no data' : Math.round(fit(s.id, i)) + ' out of 10'}"></button>`).join('')}</div>
    <p class="tides">${d.tides.map(([t, m, k]) => `<span>${icon(k === 'high' ? 'tide-high' : 'tide-low', 18)}<em>${k === 'high' ? 'High' : 'Low'} ${t}<span class="opt">, ${m} m</span></em></span>`).join('')}</p>`;
}
function drawMap() {
  const s = spots[S.spot], opts = {D, survey, map: D.maps?.[s.id], spot: s, day: dayAt(s.id, S.hour), hour: S.hour, level: speakTo(s.id).level};
  if (chart) chart.update(opts); else chart = beachMap($('beachmap'), opts);
  drawKeys();
}
function drawKeys() {
  if (!chart) return;
  const legend = typeof chart.legend === 'function' ? chart.legend() : chart.legend;
  // Whole sentences only, as many as fit.
  const brief = (text, most = 130) => { let out = ''; for (const x of String(text || '').split(/(?<=[.!?]) /)) { if (out && (out + ' ' + x).length > most) break; out += (out ? ' ' : '') + x; } return out; };
  if (!legend.some(k => k.key === S.mark)) S.mark = null;
  chart.highlight?.(S.mark);
  // A way out is often where the water runs out: a help on the way out, a trap on the way in.
  const flow = day().current?.[S.spot]?.[S.hour], out = legend.find(k => k.kind === 'out' && k.title === 'Paddle out here'), side = out?.text.match(/\((right|left)\)/)?.[1];
  const rip = side && flow?.[2] >= 1 && String(flow[3]).includes(side) ? ' The current runs out to sea here too: it helps you out, so never come back this way.' : '';
  $('keys').innerHTML = legend.map(k => k === out && rip ? {...k, text: k.text + rip} : k).map(k => `<li class="${k.key === S.mark ? 'on ' : ''}${k.tone === 'danger' || k.tone === 'care' || k.kind === 'avoid' || k.kind === 'stop' ? 'warn' : ''}"><button data-key="${esc(k.key)}" aria-pressed="${k.key === S.mark}"><span class="tag ${k.kind}">${k.n ?? icon({out: 'arrow-up', in: 'arrow-up', stand: 'check', stop: 'warning', later: 'clock', avoid: 'warning', crowd: 'users', park: 'parking', current: 'current'}[k.kind] || 'info', 16)}</span><span><b>${esc(k.title)}</b>${k.text ? `<small>${say(k.kind === 'current' ? 'The arrows show where it pushes.' : k.kind === 'park' ? brief(k.text, 100) : k.text)}</small>` : ''}</span></button></li>`).join('') + (chart.note ? `<li class="soft small whole">${say(chart.note)}</li>` : '');
}
// A mark on the map and its line below belong together: a tap on one lights up both and brings the other into view. A second tap ends it.
function pinMark(key, seek) {
  const was = document.activeElement?.dataset?.key;
  S.mark = S.mark === key ? null : key;
  drawKeys();
  const line = S.mark && $('keys').querySelector('.on');
  if (was) $('keys').querySelector(`[data-key="${CSS.escape(was)}"]`)?.focus({preventScroll: true});
  if (line) (seek === 'map' ? $('beachmap') : line).scrollIntoView({block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth'});
}
// The 3D view shows the forecast of the chosen hour at every beach. The webcam stands beside it, on a phone behind a switch.
const THRIFTY = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '');
function camera(c, own) {
  const s = spots[S.spot], w = s.watched, seen = own && w?.date === todayIso() ? `Seen live at ${w.time}: ${[w.face_m != null && metres(w.face_m), w.people != null && w.people + ' people in the water'].filter(Boolean).join(', ')}` : '';
  const player = CAN_STREAM && (c.embed || !c.live), beachcam = c.video?.includes('beachcam.meo.pt');
  clearInterval(camTimer);
  if (c.refresh && player && !c.embed) camTimer = setInterval(() => { const f = $('camframe'); if (f && !document.hidden) f.src = c.url; }, c.refresh * 6e4);
  return {view: (player ? `<iframe id="camframe" loading="lazy" src="${esc(c.url)}" title="${esc(c.place)}: ${esc(c.shows)}" allow="autoplay; fullscreen"></iframe>` : '') +
      (c.video && !(c.embed && CAN_STREAM) ? `<a class="play" href="${esc(c.video)}" target="_blank" rel="noopener">${icon('play', 20)}Watch live</a>` : !player ? `<a class="play" href="${esc(c.page)}" target="_blank" rel="noopener">${icon('external', 20)}Open the webcam</a>` : ''),
    words: [seen || (own ? 'Webcam: ' : s.cams.some(x => !x.nearby) ? `Nearby, ${c.place}: ` : `No webcam at this beach. The nearest is ${c.place}: `) + c.shows, beachcam && 'The live video opens on MEO Beachcam, after a short advert'].filter(Boolean).map(x => x.replace(/\.?$/, '.')).join(' ')};
}
function drawMedia() {
  const s = spots[S.spot], own = s.cams.filter(c => !c.nearby), near = s.cams.filter(c => c.nearby), wide = wideScreen.matches;
  const list = wide && own.length ? [] : [...own, ...near], tab = list[S.cam] ? S.cam : null;      // null: the 3D view
  const name = (c, all) => c.nearby ? (near.length > 1 ? c.label : own.length ? 'Nearby' : 'Webcam nearby') : all.length > 1 ? c.label : 'Webcam';
  if (S.mode === 'still') placeScene(null);
  const cam = tab === null ? null : camera(list[tab], !list[tab].nearby);
  $('media').innerHTML = `<div class="view">${cam ? cam.view : `<button class="openup" data-full aria-label="3D view full screen"><b id="sceneNow"></b><span>${icon('expand', 20)}Full screen</span></button><button class="playday" data-play>${icon('play', 18)}<span>Play all hours</span></button>`}</div>
    <div class="mbar">${list.length ? `<div class="seg" role="group" aria-label="Picture"><button data-cam="" aria-pressed="${tab === null}">${icon('cube', 18)}3D</button>${list.map((c, i) => `<button data-cam="${i}" aria-pressed="${i === tab}">${icon('camera', 18)}${esc(name(c, own))}</button>`).join('')}</div>` : ''}
    <p class="soft">${say(cam ? cam.words : 'Computer picture of the waves at this hour.')}</p></div>`;
  if (wide && own.length) {
    const k = Math.min(S.side || 0, s.cams.length - 1), all = [...own, ...near], c = camera(all[k], !all[k].nearby);
    $('camPanel').innerHTML = `<div class="view">${c.view}</div><div class="mbar">${all.length > 1 ? `<div class="seg" role="group" aria-label="Webcam">${all.map((x, i) => `<button data-side="${i}" aria-pressed="${i === k}">${icon('camera', 18)}${esc(name(x, own))}</button>`).join('')}</div>` : ''}<p class="soft">${say(c.words)}</p></div>`;
  }
  if (tab === null) { if (THRIFTY && !updateOcean) $('media').querySelector('.openup span').textContent = 'Load the 3D view'; else placeScene('still'); }
}
// Runs once around the light hours of the day, so everybody sees how the waves change, and ends at the hour it began with.
let playing = 0;
function stopDay() {
  clearInterval(playing); playing = 0;
  const b = $('beach').querySelector('[data-play]');
  if (b) b.innerHTML = `${icon('play', 18)}<span>Play all hours</span>`;
}
function playDay() {
  if (playing) return stopDay();
  const hours = day().light.map(h => D.hours.indexOf(h)), first = Math.max(0, hours.indexOf(S.hour));
  let k = first;
  const next = () => { k = (k + 1) % hours.length; hold(() => setHour(hours[k])); if (k === first) stopDay(); };
  $('beach').querySelector('[data-play]').innerHTML = `${icon('pause', 18)}<span>Stop</span>`;
  next();                                                       // the tap is answered at once
  playing = setInterval(() => document.hidden ? stopDay() : next(), 3000);
}
function drawTable() {
  const box = $('table');
  if (!box) return;
  const d = day(), s = spots[S.spot], idx = d.light.map(h => D.hours.indexOf(h)), h = d.h[s.id];
  const rows = [['Wave size, m', i => h[i][0]?.toFixed(1)], ['Seconds between waves', i => h[i][5] ? Math.round(h[i][5]) : null], ['Wave energy, kJ/m²', i => d.energy[s.id][i]?.toFixed(2)],
    ['Wind, km/h', i => h[i][1]], ['Gusts, km/h', i => h[i][2]], ['Wind from', i => h[i][3] == null ? null : comp(h[i][3])], ['Tide, m', i => (.95 * d.sea[i] + 2.38).toFixed(1)], ['Swell at sea, m', i => d.swell[i]?.[0]?.toFixed(1)], ['Swell at sea, seconds', i => d.swell[i]?.[1] && Math.round(d.swell[i][1])], ['Swell from', i => d.swell[i]?.[2] == null ? null : comp(d.swell[i][2])],
    ['Current', i => d.current && ['weak', 'medium', 'strong', 'dangerous'][d.current[s.id][i]?.[2]]], ['Surfers in the water', i => { const c = d.crowd?.[s.id][i]; return c && `${c[1]}–${c[2]}`; }],
    ['Minutes between sets', i => { const x = d.rhythm?.[s.id][i]; return x && Math.round(x[0]); }], ['Air, °C', i => d.air[i]],
    [group() ? 'Score, for those it suits' : 'Your score', i => fit(s.id, i)?.toFixed(1)]];
  box.innerHTML = `<table><thead><tr><th>Hour</th>${idx.map(i => `<th class="${i === S.hour ? 'sel' : ''}">${p2(D.hours[i])}</th>`).join('')}</tr></thead><tbody>${rows.map(([t, get]) => `<tr><th scope="row">${t}</th>${idx.map(i => `<td class="${i === S.hour ? 'sel' : ''}">${get(i) ?? '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
const fold = (id, ic, title, hint, body) => `<details class="fold" id="f-${id}"${S.open.has(id) ? ' open' : ''}><summary>${icon(ic, 24)}<span>${title} <small>${hint}</small></span><span class="chev">${icon('chevron-down', 20)}</span></summary><div>${body}</div></details>`;
function drawMore() {
  const s = spots[S.spot], d = day(), m = s.more || {}, noon = middle(12, 12), sw = d.swell[noon], change = d.sizeChange?.[s.id] ?? 0;
  const seen = [...D.diary].filter(o => o.spot === s.id).reverse();
  const kv = list => `<dl class="kv">${list.filter(x => x[1] != null && x[1] !== '').map(([k, v]) => `<div><dt>${k}</dt><dd>${say(v)}</dd></div>`).join('')}</dl>`;
  $('more').innerHTML = `<h2>All the details</h2>` +
    fold('hours', 'list', 'Every number, hour by hour', '', '<div class="wide" id="table" tabindex="0" role="region" aria-label="All numbers by hour"></div>') +
    fold('guide', 'map', 'Beach guide', 'where waves break, sand, parking', `<p>${say(s.good)} ${say(s.tip)}</p>${m.peaks?.length ? `<h3>Where waves break</h3><ul>${m.peaks.map(x => `<li>${say(x)}</li>`).join('')}</ul>` : ''}
      ${[['How to tell if it is good', speakTo(s.id).level !== 'beginner' && m.plan_b], ['Where to look from', m.check?.replace(/ ?No cam[^.]*\./, '')], ['Sand', m.sand], ['Getting there', m.access], ['Crowd', m.crowd]].filter(x => x[1]).map(([t, x]) => `<h3>${t}</h3><p>${say(x)}</p>`).join('')}`) +
    fold('sea', 'wave', 'Swell, tide and weather', relDay(d.d).toLowerCase(), kv([['Swell at sea, noon', sw?.[0] == null ? null : `${metres(sw[0])}${sw[1] == null ? '' : `, every ${Math.round(sw[1])} s`}${sw[2] == null ? '' : ', from the ' + F.compass(sw[2])}`],
      ['Tides', d.tides.map(([t, z, k]) => `${k === 'high' ? 'High' : 'Low'} ${t}`).join(', ')], ['Between low and high tide', d.tide_range && `${d.tide_range[0]} m, ${{spring: 'more than usual', neap: 'less than usual', average: 'as usual'}[d.tide_range[1]] || d.tide_range[1]}`], ['Light enough to surf', `${d.surf_light[0]} to ${d.surf_light[1]}`], ['Sunrise and sunset', `${d.sun[0]} and ${d.sun[1]}`],
      ['Water', d.water == null ? null : d.water + ' °C'], ['Air at noon', d.air[noon] == null ? null : d.air[noon] + ' °C'], ['Rain', d.rain + ' mm'], ['Different forecasts', {high: 'Agree', medium: 'Mostly agree', low: 'Still unsure'}[d.conf]], ['After what people saw here', Math.abs(change) >= 5 ? `We made the waves ${Math.abs(change) >= 20 ? 'much' : 'a little'} ${change > 0 ? 'bigger' : 'smaller'}` : null]])) +
    fold('seen', 'camera', 'What people saw here', seen.length ? seen.length + (seen.length === 1 ? ' report' : ' reports') : 'no reports yet', seen.length ? `<ul class="plain">${seen.map(sighting).join('')}</ul><p><a href="#/log">Reports from all beaches, and how good the forecast was</a></p>` : '<p>Nobody has reported from this beach yet, so its wave sizes are less certain.</p>');
  drawTable();
}
$('beach').addEventListener('toggle', e => { const id = e.target.id?.slice(2); if (e.target.classList.contains('fold')) S.open[e.target.open ? 'add' : 'delete'](id); }, true);
$('beach').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.h != null) pickHour(+b.dataset.h);
  else if (b.dataset.step) { const light = day().light.map(h => D.hours.indexOf(h)); stopDay(); hold(() => setHour(light[light.indexOf(S.hour) + +b.dataset.step])); }
  else if (b.dataset.key) pinMark(b.dataset.key, 'map');
  else if (b.dataset.cam != null) { S.cam = b.dataset.cam === '' ? null : +b.dataset.cam; stopDay(); drawMedia(); $('media').querySelector(`[data-cam="${S.cam ?? ''}"]`)?.focus({preventScroll: true}); }
  else if (b.dataset.side != null) { S.side = +b.dataset.side; drawMedia(); $('camPanel').querySelector(`[data-side="${S.side}"]`)?.focus({preventScroll: true}); }
  else if ('play' in b.dataset) playDay();
  else if ('checks' in b.dataset) { const h = $('checksPanel').firstChild; h.tabIndex = -1; $('checksPanel').scrollIntoView({block: 'start'}); h.focus({preventScroll: true}); }
  else if ('full' in b.dataset) openScene(false);
  else if (b.dataset.who != null) { watch(+b.dataset.who); scrollTo(0, 0); }
  else if ('share' in b.dataset) share(b);
};
// The table of hours must not move while a warning above it comes or goes.
const pickHour = h => { stopDay(); hold(() => setHour(h), () => $('hoursPanel')); };
// Arrow keys change the hour as soon as the page is open, not only from the table.
document.addEventListener('keydown', e => {
  const by = {ArrowLeft: -1, ArrowRight: 1}[e.key], cell = e.target.closest?.('button.h');
  if (!by || S.view !== 'beach' || S.mode === 'full' || e.altKey || e.metaKey || e.ctrlKey || !(cell || e.target === $('main') || e.target === document.body)) return;
  const next = $('hours').querySelector(`[data-h="${S.hour + by}"]`);
  e.preventDefault();
  if (next) { pickHour(S.hour + by); if (cell) next.focus({preventScroll: true}); }
});
// A finger or the mouse can be drawn across the hours. Up and down still scrolls the page (touch-action in app.css).
let drag = null;
$('beach').addEventListener('pointerdown', e => { drag = e.isPrimary && !e.button && e.target.closest('.hours') ? {x: e.clientX, y: e.clientY} : null; });
$('beach').addEventListener('pointermove', e => {
  if (!e.buttons) drag = null;                                  // let go somewhere else
  if (!drag || !e.isPrimary) return;
  if (!drag.on) {
    if (Math.abs(e.clientX - drag.x) < 8 || Math.abs(e.clientX - drag.x) < Math.abs(e.clientY - drag.y)) return;
    drag.on = true; $('hours').setPointerCapture(e.pointerId);
  }
  const all = [...$('hours').querySelectorAll('button.h')], h = +(all.find(b => e.clientX < b.getBoundingClientRect().right) || all.at(-1)).dataset.h;
  if (h !== S.hour) pickHour(h);
});
for (const type of ['pointerup', 'pointercancel']) $('beach').addEventListener(type, () => { drag = null; });
$('beach').addEventListener('bm-legend', () => drawKeys());
$('beach').addEventListener('bm-select', e => pinMark(e.detail.key, 'keys'));
for (const [type, on] of [['mouseover', true], ['mouseout', false]]) $('beach').addEventListener(type, e => { const k = e.target.closest?.('[data-key]'); if (k) chart?.highlight?.(on ? k.dataset.key : S.mark); });
// "All beaches" is the way back when you came from there: the list stands where you left it.
$('beach').addEventListener('click', e => {
  if (!e.target.closest('.back') || e.ctrlKey || e.metaKey || e.shiftKey || history.state?.from !== address('')) return;
  e.preventDefault(); history.back();
});
async function share(b) {
  const s = spots[S.spot], r = beachRow(), q = new URLSearchParams({d: day().d, for: pack(S.plan ? people() : viewers())});
  if (S.plan) { q.set('as', S.who); q.set('plan', S.plan.from + '-' + S.plan.to); if (S.plan.leave) q.set('leave', S.plan.leave); }
  const url = location.href.split('#')[0] + '#/' + s.id + '?' + q, leave = S.plan?.leave || leaveAt(s.id, r.from);
  const text = `${s.name}, ${relDay(day().d).replace(/^(T|Y)/, x => /^(To|Ye)/.test(relDay(day().d)) ? x.toLowerCase() : x)}${r.ok ? ' ' + span(r.from, r.until) : ''}${r.ok ? ', score ' + r.score.toFixed(1) : ''}${leave ? `, leave ${D.home} at ${leave}` : ''}`;
  // Says so on the button for a moment, then the button is itself again. On a phone there is only room for a short word.
  const say = (what, brief) => {
    b.was ??= b.innerHTML; b.style.minWidth = b.offsetWidth + 'px'; $('said').textContent = what;
    b.textContent = matchMedia('(min-width:600px)').matches ? what : brief;
    clearTimeout(saying); saying = setTimeout(() => { b.innerHTML = b.was; $('said').textContent = ''; }, 3000);
  };
  try { if (navigator.share) return await navigator.share({text, url}); await navigator.clipboard.writeText(text + '\n' + url); say('Link copied', 'Copied'); }
  catch (err) { if (err.name !== 'AbortError') say('Copy the page address', 'Not copied'); }
}
let saying = 0;

// ---------- what was seen, and how good we were ----------
function sighting(o) {
  const top = 4, how = o.surfed ? 'surfed' : o.source === 'cam' ? 'webcam' : o.source === 'video' ? 'video' : 'seen';
  return `<li class="obs"><span><b>${S.view === 'log' ? esc(spots[o.spot].name) + ', ' : ''}${dayName(o.date, {weekday: 'short', day: 'numeric', month: 'short'})}, ${esc(o.from)}</b> <span class="soft">${how}${o.by ? ' by&nbsp;' + esc(o.by) : ''}${Object.entries(o.ratings || {}).map(([l, n]) => `, ${n} of 5 stars (${l})`).join('')}</span></span>
    ${o.notes ? `<p>${say(o.notes)}</p>` : ''}${o.face_m == null ? '' : `<div class="cmp"><span>Seen</span><i style="width:${Math.min(100, o.face_m / top * 100)}%"></i><span>${o.face_m < .25 ? 'flat' : metres(o.face_m)}</span>${o.said == null ? '' : `<span>Forecast</span><i class="f" style="width:${Math.min(100, o.said / top * 100)}%"></i><span>${metres(o.said)}</span>`}</div>`}</li>`;
}
function drawLog() {
  const L = [...D.diary].reverse(), q = D.score;
  $('log').innerHTML = `<a class="back" href="#/">${icon('chevron-left', 20)}Forecast</a><h1>How good is the forecast?</h1>
    <p class="why">${!L.length ? 'No reports yet.' : q.blind ? `People checked ${q.blind} of our forecasts at the beach. On average the wave size was wrong by ${q.blind_miss} m.` : q.checks ? `People reported the wave size ${q.checks} times. On average our forecast was wrong by ${q.miss} m. We made this comparison afterwards, so real forecasts can be less good.` : `${L.length} reports so far.`}
    ${q.cam_sized ? `On webcams we looked ${q.cam_sized} times: wrong by ${q.cam_miss} m on average. Some readers knew our forecast, so this looks better than it is.` : ''} Every report helps to correct the forecast for its beach and the ones nearby.</p>
    ${L.length ? `<section class="panel"><ul>${L.map(sighting).join('')}</ul></section>` : ''}`;
}
function drawFoot() {
  const b = new Date(D.fetched || D.built), old = (new Date(localNow()) - b) / 36e5;
  $('foot').innerHTML = `<p>Forecast from ${b.toLocaleString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}${old > 20 ? '. <b>Older than a day: ask for an update.</b>' : '.'}${D.stale ? ` <b>Not updated this time: ${esc(Object.keys(D.stale).join(', '))}.</b>` : ''} <a class="nb" href="#/log">How good is the forecast?</a></p>
  <p>A hobby forecast, not safety advice. Watch the sea before you go in, never go alone, and don’t stand or sit under the cliffs. No lifeguards in winter. Emergency <a href="tel:112">112</a>.</p>
  <details><summary>Sources and licences</summary><p>Waves and wind: Météo-France, DWD, ECMWF and NOAA via <a href="https://open-meteo.com/">Open-Meteo</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), recalculated for each beach. Satellite view contains modified Copernicus Sentinel data 2025, and paddle-out lines and sandbanks modified Copernicus Sentinel data 2022–2026. Local land imagery cropped, resampled, masked, compressed and shaded from <a href="https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d">Ortofotos 2025</a>. Fonte: Direção-Geral do Território (DGT), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Beach terrain adapted from 2011 DGT and APA coastal LiDAR via IHPT and EMODnet (590_HR_Lidar_Sul and Algarve) and EMODnet DTM 2024, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Gaps include Copernicus DEM GLO-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the EU and ESA. Not for navigation. Regional terrain via <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen</a>, produced using Copernicus data and information funded by the European Union (EU-DEM). Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.</p></details>`;
}

// ---------- 4. the 3D scene: docked as the coast map, a still preview on a beach, or full screen ----------
let updateOcean, sea;
function loadSea() {
  return sea ??= import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js')
    .then(three => { updateOcean = oceanScene(three, $('ocean')); $('ocean').hidden = false; $('scene').classList.remove('wait'); drawScene(); })
    .catch(() => { sea = null; $('ocean').hidden = true; $('status').hidden = false; $('status').textContent = 'The 3D view can’t load right now. Everything else works.'; });      // the next beach tries again
}
function placeScene(mode) {
  const box = $('scene');
  S.mode = mode;
  for (const id of ['top', 'days', 'main', 'foot']) $(id).inert = mode === 'full';
  box.hidden = !mode;
  $('ocean').tabIndex = mode === 'still' ? -1 : 0;
  if (!mode) { if (box.parentNode !== document.body) document.body.append(box); return; }
  box.className = mode + (updateOcean ? '' : ' wait');
  if (!updateOcean) $('status').textContent = mode === 'dock' ? 'Loading the coast…' : 'Loading the beach…';
  const home = mode === 'dock' ? $('coast') : mode === 'still' ? $('media').querySelector('.view') : document.body;
  if (box.parentNode !== home) home.prepend(box);
  if (mode === 'dock') S.overview = true;
  if (mode === 'still') S.overview = false;
  loadSea();
  if (!swift) drawScene();
}
function openScene(overview) {
  S.back = S.mode; S.shown = S.spot;
  S.overview = overview;
  placeScene('full');
  history.pushState({n: Math.random(), from: shown}, '');       // the back button closes the 3D view
  $('closeScene').focus();
}
function closeScene(restore = true) {
  const moved = !S.overview && S.shown !== S.spot;               // flown to another beach
  placeScene(null);
  if (!restore) return;
  if (S.view === 'home') hold(drawHome);
  else if (S.view === 'beach') { if (!moved) S.spot = S.shown; S.overview = false; go(moved ? address(S.spot, {h: D.hours[S.hour]}) : atHour(), !moved); }
}
$('closeScene').innerHTML = icon('close', 22);
$('closeScene').onclick = () => history.back();
addEventListener('popstate', () => { if (S.mode === 'full') { closeScene(); ($('media')?.querySelector('[data-full]') || $('main')).focus({preventScroll: true}); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.mode === 'full') history.back(); });
// Called by the scene: a marker was tapped, or the camera flew into a beach or back out.
function selectBeach(id) {
  if (S.mode === 'dock' && window.event?.type === 'click') return go(address(id));
  S.overview = false; S.spot = id;
  if (S.mode === 'dock') openScene(false); else drawScene();
}
function showRegion() { S.overview = true; drawScene(); }
$('region').onclick = showRegion;
$('scrub').max = D.hours.length - 1;
$('scrub').oninput = e => setHour(+e.target.value);
function drawScene() {
  if (!S.mode) return;
  const s = spots[S.spot], h = at(s.id), d = day(), hour = p2(D.hours[S.hour]) + ':00';
  if ($('sceneNow')) $('sceneNow').textContent = hour + (h[0] == null ? '' : ', waves ' + metres(h[0]));
  $('scrub').min = D.hours.indexOf(d.light[0]); $('scrub').max = D.hours.indexOf(d.light.at(-1)); $('scrub').value = S.hour; $('scrub').setAttribute('aria-valuetext', hour); $('clock').textContent = hour;
  $('markers').hidden = !S.overview || S.mode === 'still';
  $('placeLabel').textContent = S.overview ? 'The coast' : s.name;
  $('sceneLabel').textContent = S.overview ? '' : 'Computer picture. The surfers show the size.';
  $('dateLabel').textContent = relDay(d.d, false);
  $('region').hidden = $('timeline').hidden = S.overview;
  $('conditions').innerHTML = S.overview || !covered(h) ? '' : `<div><b>${metres(h[0])}</b><small>Waves</small></div><div><b>${Math.round(h[5])} s</b><small>Between waves</small></div><div><b>${h[1]} km/h</b><small>Wind from ${comp(h[3] ?? 0)}</small></div>`;
  if (!updateOcean) return;
  const missing = !S.overview && !covered(h), pending = !S.overview && !survey.beaches;
  $('status').hidden = !(missing || pending);
  if (missing || pending) $('status').textContent = missing ? 'No data for this hour' : 'Loading the beach…';
  $('play').hidden = S.overview || pending || missing;
  $('nextSet').hidden = $('play').hidden || !h[0];
  $('ocean').style.visibility = missing ? 'hidden' : '';
  if (!missing && !pending) updateOcean(h, s);
}

function start() {
  document.head.append(Object.assign(document.createElement('style'), {textContent: beachMap.css || ''}));
  document.querySelector('.brand').innerHTML = icon('wave', 26) + esc(D.title);
  crewChanged(); drawFoot(); route();
  addEventListener('hashchange', travel);
  document.addEventListener('touchstart', () => {}, {passive: true});      // Safari shows :active only on pages that listen for touches
  wideScreen.addEventListener('change', draw);
  // The surveys of the beaches arrive after the call is on screen.
  document.addEventListener('DOMContentLoaded', () => {
    Object.assign(survey, JSON.parse($('survey').textContent));
    if (S.view === 'beach') drawMap();
    drawScene();
  }, {once: true});
  // A page left open over night: fresh numbers when it comes back.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - opened > 36e5 && S.mode !== 'full' && S.view !== 'who') location.reload(); });
}
