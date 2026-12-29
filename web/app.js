// The page: who is surfing, the forecast for them, one beach in full. The 3D scene (ocean.js) reads S, day(), at(), fit() and picked().
const D = JSON.parse(document.getElementById('data').textContent);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const LEVELS = ['beginner', 'advanced', 'expert'], NAME = {beginner: 'Beginner', advanced: 'Advanced', expert: 'Expert'};
const spots = Object.fromEntries(D.spots.map(s => [s.id, s]));
const p2 = n => String(n).padStart(2, '0');
const metres = x => x == null ? 'No data' : x.toFixed(1) + ' m';
const tier = s => s >= 7.5 ? 4 : s >= 5.5 ? 3 : s >= 3.5 ? 2 : s >= 1.5 ? 1 : 0;
const WORD = ['No', 'Poor', 'Fair', 'Good', 'Excellent'];
const COMP = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], comp = d => COMP[Math.round(d / 45) % 8];
const dayName = (iso, o) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', o);
// Wall-clock time in Portugal, also for a visitor abroad.
const lisbon = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'medium'});
const localNow = () => lisbon.format(new Date()).replace(' ', 'T');
const opened = Date.now();

const S = {view: '', overview: true, who: 'all', level: 'advanced', day: 0, hour: 3, spot: D.spots[0].id, cam: null, map: false, rest: false, all: false, open: new Set(), edit: 0, mode: null};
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
const called = i => crew[i].name || (i ? 'Friend ' + (i + 1) : 'You');
const viewers = () => S.who === 'all' ? crew : [crew[S.who]];
const group = () => viewers().length > 1;
let memo = new Map();
const once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
function crewChanged() {
  memo = new Map();
  if (S.who !== 'all' && !crew[S.who]) S.who = 'all';
  if (known()) {
    S.level = LEVELS[Math.max(...viewers().map(p => LEVELS.indexOf(p.level)))];
    try { localStorage.setItem('surf-group', JSON.stringify(crew)); } catch {}
  }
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
  return r?.ok ? metres(at(id, middle(r.from, r.to))[0]) + ', ' + r.from + '\u2013' + r.until.replace(':00', '') + 'h' : '';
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
// "09:00–11:00, leave 07:50", or once it has begun "Until 11:00, leave now, there about 09:55".
function whenLine(d, id, from, until) {
  const now = clockNow(S.day), way = spots[id].drive, there = now + (way + 10) / 60, leave = leaveAt(id, from);
  const clock = x => p2(Math.floor(x)) + ':' + p2(Math.floor(x % 1 * 12) * 5);
  const late = now != null && there > from;
  return `<p class="when"><span>${late ? 'Until ' + until : relDay(d.d) + ', ' + span(from, until)}</span><span class="soft">${icon('car')}${late ? (way < 5 ? 'Next door, go now' : 'Leave now, arrive ' + clock(there)) : leave ? `Leave ${esc(D.home)} ${leave}` : way + ' min drive'}</span></p>`;
}
// The day with the way out for this hour where facts.js and beachmap.js look for it.
function dayAt(spot, h) {
  const d = day(), w = d.ways?.[spot]?.[h], t = w && D.phrases[w[0]];
  const way = w && {h: D.hours[h], ...t, sure: w[1], current: D.phrases[w[6]], stay: w[5], ...(t.ok ? {line: w[2], exit: w[3], metres: w[4]} : {})};
  return {...d, paddle: d.ways && Object.fromEntries(LEVELS.map(l => [l, way ? {[spot]: way} : {}]))};
}
const directions = s => `https://www.google.com/maps/dir/?api=1&destination=${s.park[0]},${s.park[1]}`;
const score = (x, cls = '') => x == null ? `<span class="score ${cls}">–</span>` : `<span class="score t${tier(x)} ${cls}">${x.toFixed(1)}<span class="sr"> out of 10</span></span>`;
const bigScore = x => `<span class="score big t${tier(x)}"><span>${x.toFixed(1)}<span class="sr"> out of 10</span></span><small>${WORD[tier(x)]}</small></span>`;

// ---------- address: #/ , #/who , #/log , #/arrifana?d=2026-12-30&h=10&with=0 ----------
function address(view, extra = {}) {
  const q = new URLSearchParams();
  if (S.day !== homeDay()) q.set('d', day().d);
  for (const [k, v] of Object.entries(extra)) if (v != null) q.set(k, v);
  return '#/' + view + (String(q) ? '?' + q : '');
}
function homeDay() {
  // After the last light the question is about tomorrow.
  const now = localNow(), i = D.days.findIndex(d => d.d === now.slice(0, 10));
  if (i < 0) return now.slice(0, 10) < D.days[0].d ? 0 : D.days.length - 1;
  return now.slice(11, 16) >= D.days[i].surf_light[1].replace(/^(\d\d)/, h => p2(+h - 1)) && D.days[i + 1] ? i + 1 : i;
}
function route() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?'), q = new URLSearchParams(query);
  const d = D.days.findIndex(x => x.d === q.get('d'));
  const before = S.view + S.spot;
  memo = new Map();                                             // the clock has moved on
  S.day = d >= 0 ? d : homeDay();
  if (S.mode === 'full') closeScene(false);
  if (path === 'log') S.view = 'log';
  else if (path === 'who' || !known()) { S.view = 'who'; S.next = path && path !== 'who' && spots[path] ? location.hash : null; if (!crew.length) crew.push({}); }
  else if (spots[path]) {
    S.view = 'beach';
    if (S.spot !== path) S.cam = null;
    S.spot = path;
    const h = D.hours.indexOf(+q.get('h'));
    const r = ranking().find(x => x.spot === path);
    S.hour = h >= 0 && q.get('h') ? h : r?.from != null ? middle(r.from, r.to) : middle(12, 12);
  } else S.view = 'home';
  draw();
  if (before !== S.view + S.spot || S.view !== 'beach') scrollTo(0, 0);
  if (before && before !== S.view + S.spot) $('main').focus({preventScroll: true});
}
const go = hash => { if (location.hash === hash) route(); else location.hash = hash; };
function setHour(h) {
  S.hour = h;
  if (S.view === 'beach') { history.replaceState(null, '', address(S.spot, {h: D.hours[h]})); drawHour(); }
  drawScene();
}

// ---------- frame ----------
function draw() {
  for (const v of ['who', 'home', 'beach', 'log']) $(v).hidden = v !== S.view;
  drawCrew(); drawDays();
  if (S.view === 'who') { placeScene(null); drawWho(); }
  else if (S.view === 'home') drawHome();
  else if (S.view === 'beach') drawBeach();
  else { placeScene(null); drawLog(); }
  document.title = (S.view === 'beach' ? spots[S.spot].name + ' · ' : '') + D.title;
}
function drawCrew() {
  const box = $('crew');
  box.hidden = S.view === 'who' || !known();
  if (box.hidden) return;
  if (crew.length === 1) {
    const p = crew[0], more = ['stance', 'board', 'paddle'].filter(k => p[k]).map(k => ({stance: F.stance, board: F.board, paddle: x => ({title: F.paddleFitness(x).title + ' paddling'})})[k](p[k]).title.split(/[:,]/)[0].toLowerCase());
    box.innerHTML = `<button class="who me" data-edit="0">${icon('user')}<b>${esc(called(0))}</b><span>${NAME[p.level]}<span class="opt">${more.map(x => ', ' + x).join('')}</span></span>${icon('edit', 16)}<span class="sr">Change</span></button><button class="who add" data-add>${icon('plus', 18)}Add a friend</button>`;
  } else {
    box.innerHTML = `<button class="who" data-who="all" aria-pressed="${S.who === 'all'}">${icon('users')}Everyone</button>` +
      crew.map((p, i) => `<button class="who" data-who="${i}" aria-pressed="${S.who === i}">${esc(called(i))}</button>`).join('') +
      `<button class="who add" data-edit="${S.who === 'all' ? 0 : S.who}">${icon('edit', 18)}Edit</button>`;
  }
}
$('crew').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.who != null) {
    S.who = b.dataset.who === 'all' ? 'all' : +b.dataset.who;
    crewChanged(); draw();
    $('crew').querySelector('[aria-pressed=true]')?.focus();
  } else { S.edit = 'add' in b.dataset ? crew.push({}) - 1 : +b.dataset.edit; go('#/who'); }
};
function drawDays() {
  const nav = $('days');
  nav.hidden = !(S.view === 'home' || S.view === 'beach');
  if (nav.hidden) return;
  const old = nav.querySelector('ol')?.scrollLeft, first = Math.max(0, D.days.findIndex(d => d.d === todayIso()));
  nav.innerHTML = '<ol>' + D.days.slice(first).map((d, k) => {
    const i = first + k, r = S.view === 'beach' ? ranking(i).find(x => x.spot === S.spot) : null;
    const v = r ? r.score : dayScore(i), early = d.conf === 'low';
    return `<li><button data-day="${i}" ${i === S.day ? 'aria-current="date"' : ''} title="${early ? 'Early outlook, expect changes' : ''}">${relDay(d.d, false).replace('Tomorrow', 'Tmrw')}${score(v, 'tiny' + (early ? ' early' : ''))}</button></li>`;
  }).join('') + '</ol>';
  const ol = nav.firstChild, cur = ol.querySelector('[aria-current]');
  if (old != null) ol.scrollLeft = old;
  if (cur) { const l = cur.parentNode.offsetLeft - ol.offsetLeft; if (l < ol.scrollLeft || l + cur.offsetWidth > ol.scrollLeft + ol.clientWidth) ol.scrollLeft = l - 16; }
}
$('days').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  S.day = +b.dataset.day;
  go(address(S.view === 'beach' ? S.spot : ''));
  $('days').querySelector('[aria-current]')?.focus({preventScroll: true});
};

// ---------- 1. who is surfing ----------
function choices(key, title, hint, cls, text) {
  const p = crew[S.edit], opts = OPTIONS[key].filter(v => key !== 'level' || D.levels.includes(v));
  return `<fieldset><legend>${title} <span>${hint}</span></legend><div class="opts ${cls}">${opts.map(v => {
    const t = text(v), top = key === 'level' && once('level' + v, () => R.rank([{level: v}], day(), clockNow(S.day))[0]);
    return `<label><input type="radio" name="${key}" value="${v}" ${p[key] === v ? 'checked' : ''}>${icon.art(key + '-' + v)}<b>${esc(t.title)}</b><small>${esc(t.line)}</small>${t.detail ? `<small>${esc(t.detail)}</small>` : ''}${top ? `<small class="ans">${relDay(day().d)}: ${top.ok ? `<b>${esc(spots[top.spot].name)}</b> ${top.score.toFixed(1)}` : 'nothing good'}</small>` : ''}</label>`;
  }).join('')}</div></fieldset>`;
}
function drawWho() {
  S.edit = Math.min(S.edit, crew.length - 1);
  const many = crew.length > 1, me = S.edit === 0;
  $('who').innerHTML = `<header><h1 id="whoTitle">${many ? 'Who’s surfing?' : 'Tell us how you surf'}</h1>
    <p>The same waves are a great day for one surfer and a bad idea for another. Only the level is needed. It all stays on this device.</p></header>
    ${many ? `<div class="tabs" role="group" aria-label="Surfers">${crew.map((_, i) => `<button data-tab="${i}" aria-pressed="${i === S.edit}">${esc(called(i))}</button>`).join('')}<button class="plain" data-more>${icon('plus', 18)}Add</button></div>
    <div class="namebar"><label>Name <span class="name"><input id="nm" maxlength="16" autocomplete="off" placeholder="${me ? 'You' : 'Friend ' + (S.edit + 1)}" value="${esc(crew[S.edit].name)}"></span></label><button class="btn quiet" data-drop>${icon('trash')}Remove</button></div>` : ''}
    <form>
    ${choices('level', many ? 'Level' : 'Your level', 'Between two? Take the lower one.', 'level', F.level)}
    <div class="cols">${choices('stance', 'Stance', 'optional', 'two', F.stance)}${choices('paddle', 'Paddle fitness', 'optional', 'three', F.paddleFitness)}</div>
    ${choices('board', 'Board', 'optional', 'five', F.board)}
    </form>${many ? '' : `<button class="btn inflow" data-more>${icon('plus')}Add a friend</button>`}
    <div id="done"><div><div class="now" aria-live="polite"></div>${many ? '' : `<button class="btn side" data-more>${icon('plus')}Add a friend</button>`}<button class="btn main" data-done></button></div></div>`;
  drawDone();
}
function drawDone() {
  const ready = known(), missing = crew.findIndex(p => !p.level), btn = $('who').querySelector('[data-done]'), now = $('who').querySelector('.now');
  btn.disabled = !ready;
  btn.textContent = crew.length > 1 ? 'Show our forecast' : 'Show my forecast';
  if (!ready) { now.innerHTML = `<p>${crew.length > 1 && missing !== S.edit ? 'Level missing for ' + esc(called(missing)) : 'Pick a level to see the best beach'}</p>`; return; }
  const keep = S.who;
  S.who = 'all'; if (keep !== 'all') memo = new Map();
  const t = common(), top = !group() && good()[0], when = relDay(day().d);
  now.innerHTML = t ? `${score(dayScore(S.day))}<p><b>Around ${esc(t.area)}</b><br><span class="small soft">${when}, ${span(t.from, t.until)}</span></p>`
    : top ? `${score(top.score)}<p><b>${esc(spots[top.spot].name)}</b><br><span class="small soft">${when}, ${span(top.from, top.until)}</span></p>`
    : `<p><b>${group() ? 'Not one area for all of you' : 'Nothing worth it'}</b><br><span class="small soft">${when}. See the other days</span></p>`;
}
$('who').onchange = e => {
  if (e.target.id === 'nm') return;
  crew[S.edit][e.target.name] = e.target.value;
  crewChanged(); drawDone();
};
$('who').oninput = e => {
  if (e.target.id !== 'nm') return;
  const v = e.target.value.trim().slice(0, 16);
  if (v) crew[S.edit].name = v; else delete crew[S.edit].name;
  crewChanged();
  $('who').querySelector(`[data-tab="${S.edit}"]`).textContent = called(S.edit);
};
$('who').onsubmit = e => e.preventDefault();
$('who').onclick = e => {
  // A second tap on an optional choice takes it back.
  const radio = e.target.closest('input[type=radio]');
  if (radio) { if (radio.name !== 'level' && radio.dataset.on) { radio.checked = false; delete radio.dataset.on; delete crew[S.edit][radio.name]; crewChanged(); drawDone(); }
    else { for (const x of $('who').querySelectorAll(`[name=${radio.name}]`)) delete x.dataset.on; radio.dataset.on = 1; } return; }
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab != null) { S.edit = +b.dataset.tab; drawWho(); $('who').querySelector('[aria-pressed=true]').focus(); }
  else if ('more' in b.dataset) { if (crew.length < 8) { S.edit = crew.push({}) - 1; drawWho(); scrollTo(0, 0); $('nm').focus({preventScroll: true}); } }
  else if ('drop' in b.dataset) { crew.splice(S.edit, 1); S.edit = 0; S.who = 'all'; crewChanged(); drawWho(); }
  else if ('done' in b.dataset) { S.who = 'all'; crewChanged(); go(S.next || '#/'); }
};

// ---------- 2. the forecast ----------
const chip = (f, cls = 'chip') => f ? `<div class="${cls} ${f.tone || ''}">${icon(f.icon, 22)}<b>${esc(f.value)}</b><small>${esc(f.label)}</small></div>` : '';
function notices(d, spot) {
  const list = (d.warnings || []).filter(w => w.area === 'FAR' || (w.area === 'BJA' && (!spot || spot.region === 'west')));
  return list.map(w => `<p class="note warn">${icon('warning')}<span><b>Official ${esc(w.level)} warning:</b> ${esc(w.kind)}, ${w.from.slice(11, 16)} to ${w.to.slice(11, 16)}</span></p>`).join('');
}
function drawHome() {
  const d = day(), list = good(), t = common(), note = D.notes[d.d];
  $('daynote').innerHTML = note ? `<p class="note soft">${icon('info')}<span>${esc(note)}</span></p>` : '';
  const early = d.conf === 'low' ? `<p class="note soft">${icon('info')}<span>Early outlook. Beach and time can still change, look again the day before.</span></p>` : '';
  if (group()) $('answer').innerHTML = groupAnswer(d, t) + notices(d) + early;
  else if (list[0]) {
    const r = list[0], s = spots[r.spot], p = viewers()[0], v = F.verdict(d, r.spot, p, r, r.score), f = F.at(dayAt(r.spot, middle(r.from, r.to)), middle(r.from, r.to), r.spot, p);
    if (f.ok) f.size = {...f.size, value: F.row(d, r.spot, p, r).size.text};       // the average of the session, as in the list
    const higher = list.slice(1).find(x => x.score > r.score && spots[x.spot].drive > s.drive);
    $('answer').innerHTML = `<div class="pick">${bigScore(r.score)}<h1>${esc(s.name)}</h1>
      ${whenLine(d, r.spot, r.from, r.until)}</div>
      <p class="why">${esc(v.why)}${higher ? ` <span class="soft">${esc(spots[higher.spot].name)} scores ${higher.score.toFixed(1)}, but is ${spots[higher.spot].drive} min away instead of ${s.drive}.</span>` : ''}</p>
      ${notices(d, s)}<div class="chips" aria-label="At a glance">${chip(f.size)}${chip(f.wind)}${chip(f.direction)}${chip(f.crowd)}${chip(f.current)}${chip(f.tide)}</div>${early}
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
  const p = viewers()[0], ended = ranking().some(r => r.ok), next = D.days.findIndex((x, i) => i > S.day && (dayScore(i) ?? 0) >= 3);
  return `<h1>${ended ? 'That was it for today' : 'No good session ' + relDay(d.d).replace(/^T/, 't')}</h1>
    <p class="why">${esc(ended ? 'The good hours are over.' : d.picks[p.level].why || 'Nothing suits you and your board on this day.')}</p>
    ${next < 0 ? '<p class="soft">No better day in sight yet.</p>' : `<div class="acts"><button class="btn main" data-day="${next}">Next good day: ${relDay(D.days[next].d)}${icon('chevron-right')}</button></div>`}`;
}
function groupAnswer(d, t) {
  const solo = viewers().map(p => { const r = R.rank([p], d, clockNow(S.day))[0]; return r.ok && !over(d, r.until) ? {...r, reason: r.reasons[0]} : null; });
  const line = (i, m, from, until) => {
    const who = S.who === 'all' ? called(i) : called(S.who), mine = solo[i], better = t && m?.spot && mine?.spot && mine.spot !== m.spot && mine.score - m.score >= .8;
    if (!m?.spot) return `<li><button data-solo="${i}">${score(null)}<b>${esc(who)}</b><small>${esc(m?.reason || d.picks[crew[i].level].why || 'Nothing worth it that day.')}</small></button></li>`;
    return `<li><button data-beach="${m.spot}" data-h="${D.hours[middle(from, +String(until).slice(0, 2) || from + 1)] ?? from}">${score(m.score)}<span><b>${esc(who)}</b> at <b>${esc(spots[m.spot].name)}</b>${t ? '' : ', ' + span(from, until)}</span>
      <small>${esc(m.reason)}${better ? ` Alone: ${esc(spots[mine.spot].name)} ${span(mine.from, mine.until)}, ${mine.score.toFixed(1)}.` : ''}</small><span class="go">${icon('chevron-right')}</span></button></li>`;
  };
  if (t) {
    const leave = t.people.filter(p => p.spot).map(p => leaveAt(p.spot, t.from)).filter(Boolean).sort()[0], same = new Set(t.people.map(p => p.spot).filter(Boolean)).size === 1;
    return `<h1>${same ? 'Together at ' + esc(spots[t.people.find(p => p.spot).spot].name) : 'Together around ' + esc(t.area)}</h1>
      <p class="when"><span>${relDay(d.d)}, ${span(t.from, t.until)}</span>${leave ? `<span class="soft">${icon('car')}Leave ${esc(D.home)} ${leave}</span>` : ''}</p>
      ${same ? '' : '<p class="soft">Each at the beach that suits them, a few minutes apart.</p>'}
      <ul class="mates">${t.people.map((m, i) => line(i, m, t.from, t.until)).join('')}</ul>`;
  }
  if (!solo.some(Boolean)) return nothing(d);
  return `<h1>Better apart ${relDay(d.d).replace(/^T/, 't')}</h1><p class="soft">No area works for all of you at the same time. The best for each:</p>
    <ul class="mates">${solo.map((m, i) => line(i, m, m?.from, m?.until)).join('')}</ul>`;
}
$('answer').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.day) { S.day = +b.dataset.day; go(address('')); }
  else if (b.dataset.beach) go(address(b.dataset.beach, {h: b.dataset.h}));
};
// Why a beach is not worth it, in two or three words.
function whyNot(r) {
  const p = viewers()[0], s = spots[r.spot];
  if (group()) return 'Suits nobody';
  if (!s.levels.includes(p.level)) return s.levels.length === 1 ? NAME[s.levels[0]] + 's only' : p.level === 'beginner' ? 'Not for beginners' : 'Too gentle for you';
  if (r.from == null) return 'No data';
  if (over(day(), r.until)) return 'Over for today';
  const rows = day().h[r.spot].slice(D.hours.indexOf(r.from), D.hours.indexOf(r.to - 1) + 1).filter(covered), mean = k => rows.reduce((a, x) => a + x[k], 0) / rows.length;
  const face = mean(0), clean = day().personal.clean[D.spots.indexOf(s)][middle(r.from, r.to)], L = D.people.levels[p.level], most = D.people.spots[r.spot].max_face[p.level] ?? 9;
  const top = p.level === 'beginner' ? most : Math.min(most, L.size[4][0] * 1.15), low = p.level === 'beginner' ? .25 : L.size[2][0];
  return clean < 350 ? 'Blown out' : face > top ? 'Too big, ' + metres(face) : face < low ? 'Too small, ' + metres(face) : mean(9) > .5 ? 'Closes out' : 'Weak that day';
}
const strip = id => `<span class="strip" aria-hidden="true">${day().light.map(h => `<i class="t${tier(fit(id, D.hours.indexOf(h)) ?? 0)}"></i>`).join('')}</span>`;
function drawList() {
  const list = good(), rest = ranking().filter(r => !list.includes(r)), many = group(), d = day();
  const cell = f => f ? `<span>${icon(f.icon, 18)}${esc(f.text.split(',')[0].replace('Left and right', 'Left & right'))}</span>` : '<span></span>';
  const mates = r => `<span class="crews">${r.scores.map((x, i) => r.good[i] && `${esc(called(i))} ${x.toFixed(1)}`).filter(Boolean).join(', ')}</span>`;
  const row = r => {
    const s = spots[r.spot], f = F.row(d, r.spot, viewers()[Math.max(0, r.scores.indexOf(Math.max(...r.scores.filter((_, i) => r.good[i]))))], r), suits = many && r.good.filter(Boolean).length;
    const flag = f.current && (f.current.tone === 'danger' || /strong|danger/i.test(f.current.text)) ? `<span class="flag">${icon('current', 16)}${esc(f.current.text)}</span>` : '';
    const best = many && Math.max(...r.scores.filter((_, i) => r.good[i]));
    return `<li><a class="row" href="${address(r.spot)}">${many ? `<span class="score t${tier(best)}">${suits}/${r.scores.length}<span class="sr"> surfers</span></span>` : score(r.score)}
      <span class="nm nmw">${esc(s.name)}${many ? mates(r) : ''}</span><span class="win">${span(r.from, r.until)}</span>
      <span class="meta"><span class="plain">${cell(f.size)}</span><span class="opt">${cell(f.wind)}</span><span class="opt">${cell(f.direction)}</span>${cell(f.crowd)}<span class="plain">${icon('car', 18)}${s.drive} min</span>${flag}</span>${many ? '' : strip(r.spot)}</a></li>`;
  };
  $('ranking').innerHTML = `<div class="bar"><h2>${list.length ? (many ? 'Beaches for the group' : 'All beaches for ' + (S.who === 'all' || S.who === 0 ? 'you' : esc(called(S.who)))) : 'The coast'}</h2>
    <div class="seg listmap" role="group" aria-label="Show as"><button data-map="0" aria-pressed="${!S.map}">${icon('list', 18)}List</button><button data-map="1" aria-pressed="${S.map}">${icon('map', 18)}Map</button></div></div>
    <div class="body" ${S.map && !wideScreen.matches ? 'hidden' : ''}>${list.length ? `<div class="rows"><div class="row heads" aria-hidden="true"><span>${many ? 'Suits' : 'Score'}</span><span>Beach</span><span>Best time</span><span>Waves</span><span>Wind</span><span>Breaks</span><span>Crowd</span><span>Drive</span></div><ul>${(many && !S.all ? list.slice(0, 6) : list).map(row).join('')}</ul>${many && list.length > 6 ? `<button class="link more" data-all aria-expanded="${S.all}">${S.all ? 'Show the best six' : `Show all ${list.length} that suit somebody`}${icon('chevron-down', 18)}</button>` : ''}</div><p class="small soft" style="margin-top:10px">${many ? 'Most surfers first, then by score.' : 'First our pick, with the drive counted in. Then by score.'}${many ? '' : `<span class="narrow"> The bar is the day from ${p2(d.light[0])}:00 to ${p2(d.light.at(-1) + 1)}:00.</span>`}</p>` : ''}
    ${rest.length ? `<div class="rows" style="margin-top:16px"><ul ${S.rest || !list.length ? '' : 'hidden'}>${rest.map(r => `<li><a class="row not" href="${address(r.spot)}">${score(r.score ?? 0)}<span class="nm">${esc(spots[r.spot].name)}</span><span class="soft small">${esc(whyNot(r))}</span></a></li>`).join('')}</ul>
      ${list.length ? `<button class="link more" data-rest aria-expanded="${S.rest}">${S.rest ? 'Hide the other beaches' : `${rest.length} more beaches, not for ${many ? 'the group' : 'you'} ${relDay(d.d).replace(/^T/, 't')}`}${icon('chevron-down', 18)}</button>` : ''}</div>` : ''}</div>`;
}
$('ranking').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.map) { S.map = b.dataset.map === '1'; drawList(); placeScene(wideScreen.matches || S.map ? 'dock' : null); $('ranking').scrollIntoView({block: 'start'}); $('ranking').querySelector(`[data-map="${+S.map}"]`).focus({preventScroll: true}); }
  else if ('all' in b.dataset) { S.all = !S.all; drawList(); $('ranking').querySelector('[data-all]').focus(); }
  else if ('rest' in b.dataset) { S.rest = !S.rest; drawList(); $('ranking').querySelector('[data-rest]').focus(); }
};

// ---------- 3. one beach ----------
let chart, camTimer = 0;
// Live pictures only play where the page may load other sites: GitHub Pages or our own server.
const CAN_STREAM = /^(localhost|127\.0\.0\.1|192\.168\..+|10\..+|172\.(1[6-9]|2\d|3[01])\..+|.+\.local|.+\.github\.io)$/.test(location.hostname);
function drawBeach() {
  const s = spots[S.spot], d = day(), r = ranking().find(x => x.spot === s.id), p = viewers()[0], many = group();
  const v = r.ok && !many ? F.verdict(d, s.id, p, r, r.score) : null, gone = over(d, r.until);
  chart?.destroy(); chart = null; clearInterval(camTimer);
  if ($('beach').contains($('scene'))) placeScene(null);
  $('beach').innerHTML = `<header><a class="back" href="${address('')}">${icon('chevron-left', 20)}All beaches</a>
     <div class="pick">${many ? `<span class="score big t${tier(Math.max(0, ...r.scores.filter((_, i) => r.good?.[i])))}"><span>${(r.good || []).filter(Boolean).length}/${viewers().length}</span><small>surfers</small></span>` : bigScore(r.score ?? 0)}<h1>${esc(s.name)}</h1>
      ${r.ok && !gone ? whenLine(d, s.id, r.from, r.until) : `<p class="when"><span>${esc(whyNot(r))}</span><span class="soft">${relDay(d.d)}</span></p>`}</div>
     <div class="acts" style="margin:0"><a class="btn main" href="${directions(s)}" target="_blank" rel="noopener">${icon('car')}Directions</a><button class="btn" data-share>${icon('share')}Send to friends</button></div></header>
    ${many ? `<ul class="mates panel">${r.scores.map((x, i) => `<li><button data-who="${i}">${score(r.good?.[i] ? x : null)}<b>${esc(called(i))}</b><small>${esc(r.good?.[i] ? r.reasons[i] : spots[s.id].levels.includes(crew[i].level) ? r.reasons[i] || 'Not worth it' : 'Not a beach for this level.')}</small><span class="go">${icon('chevron-right')}</span></button></li>`).join('')}</ul>`
      : `<p class="why" style="margin:0 0 4px">${v ? `${esc(v.why)} <span class="soft">${esc(v.limits)}</span>` : esc(r.reasons[0] || '')}</p>`}
    ${notices(d, s)}
    <section class="panel" style="margin-top:16px"><h2>Pick your hour</h2><div id="hours"></div></section>
    <div class="stacks"><div><section class="panel media" id="media"></section>
      <section class="panel" id="mapPanel"><h2>${suited(s.id).every(x => x.level === 'beginner') ? 'Where to stand' : 'Where to paddle out'}</h2><p class="soft small">Seen from the sand: the sea is at the top.</p><div id="beachmap"></div><ul class="keys" id="keys"></ul></section></div>
     <div><section class="panel" id="factsPanel"><h2 id="factsTitle"></h2><div class="facts" id="facts"></div></section>
      <section class="panel" id="checksPanel"><h2>Before you get in</h2><ul class="checks" id="checks"></ul></section></div></div>
    <section class="panel" id="more"></section>`;
  drawMedia(); drawHour(); drawMore();
}
function drawHour() {
  const s = spots[S.spot], h = S.hour, d = dayAt(s.id, h), person = speakTo(s.id), f = F.at(d, h, s.id, person), r = ranking().find(x => x.spot === s.id), win = r?.ok && D.hours[h] >= r.from && D.hours[h] < r.to ? r : undefined, hour = p2(D.hours[h]) + ':00';
  drawHours();
  $('factsTitle').textContent = 'At ' + hour;
  const item = x => x ? `<div class="fact ${x.tone || ''}">${icon(x.icon, 24)}<div class="k"><span>${esc(x.label)}</span><b>${esc(x.value)}</b></div>${x.note ? `<p>${esc(x.note)}</p>` : ''}</div>` : '';
  $('facts').innerHTML = f.ok ? (f.stop ? `<div class="stop">${icon('warning', 24)}<div><b>${esc(f.stop.title)}</b><p>${esc(f.stop.text)}</p></div></div>` : '') +
    [f.size, f.wind, f.current, f.shape, f.direction, f.sets, f.tide, f.paddle, f.crowd].map(item).join('') +
    ([f.power, f.waves].some(Boolean) ? `<details class="fold" id="f-extra"${S.open.has('extra') ? ' open' : ''}><summary><span>Power, and waves for you</span><span class="chev">${icon('chevron-down', 20)}</span></summary>${[f.power, f.waves].map(item).join('')}</details>` : '') : `<p class="skel">${esc(f.why)}</p>`;
  $('checks').innerHTML = F.before(d, h, s.id, person, win).filter(x => !/^(Way |Where to stand|Leave )/.test(x.title)).map(x => `<li class="${x.tone || ''}">${icon(x.icon, 24)}<div><b>${x.href ? `<a href="${esc(x.href)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : esc(x.title)}</b>${x.text ? `<p>${esc(x.text)}</p>` : ''}</div></li>`).join('');
  drawMap(); drawTable(); drawScene();
}
function drawHours() {
  const d = day(), s = spots[S.spot], r = ranking().find(x => x.spot === s.id), light = d.light, n = light.length, idx = light.map(h => D.hours.indexOf(h));
  const z = d.sea, lo = Math.min(...z), hi = Math.max(...z), first = idx[0], last = idx.at(-1), X = i => (i - first + .5) / n * 100, Y = v => 36 - 28 * (v - lo) / (hi - lo || 1);
  let path = `M${X(first - .5)} ${Y((z[Math.max(0, first - 1)] + z[first]) / 2)}`;
  for (let i = first; i <= last; i++) path += `L${X(i)} ${Y(z[i])}`;
  path += `L100 ${Y((z[last] + z[Math.min(z.length - 1, last + 1)]) / 2)}`;
  const past = h => d.d + 'T' + p2(h + 1) + ':00' <= localNow() ? ' past' : '';
  const line = (row, name, ic, make) => `<span class="lab${row === 1 ? ' hh' : ''}" style="--row:${row}">${ic ? icon(ic, 20) : ''}<span>${name}</span></span>` + idx.map((i, k) => `<span class="c${past(light[k])}${row === 1 ? ' hh' : ''}${row === 1 && i === S.hour ? ' sel' : ''}" style="--row:${row};--c:${k + 1}">${make(i, light[k])}</span>`).join('');
  $('hours').innerHTML = `<div class="hours" style="--n:${n}">
    ${r.ok ? `<span class="in${tier(r.score) < 3 ? ' f' : ''}" style="--from:${light.indexOf(r.from) + 1};--to:${light.indexOf(r.to - 1) + 2}"></span>` : ''}
    ${line(1, 'Hour', 'clock', (i, h) => p2(h))}
    ${line(2, 'Score', 'star', i => { const x = fit(s.id, i); return x == null ? '–' : `<span class="score tiny t${tier(x)}">${Math.round(x)}</span>`; })}
    ${line(3, 'Waves, m', 'wave', i => at(s.id, i)[0]?.toFixed(1) ?? '–')}
    ${line(4, 'Wind, km/h', 'wind', i => { const w = at(s.id, i); return w[1] == null ? '–' : `<span class="wd"><span style="transform:rotate(${(w[3] ?? 0) + 180}deg);display:block">${icon('arrow-up', 16)}</span>${w[1]}</span>`; })}
    <span class="lab" style="--row:5">${icon('tide-high', 20)}<span>Tide</span></span><svg class="tide" style="--row:5" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="${path}L100 40L0 40Z"/><path class="ln" d="${path}"/></svg>
    ${idx.map((i, k) => `<button class="h" style="--c:${k + 1}" data-h="${i}" aria-pressed="${i === S.hour}" aria-label="${p2(light[k])}:00, ${fit(s.id, i) == null ? 'no data' : Math.round(fit(s.id, i)) + ' out of 10'}"></button>`).join('')}</div>
    <p class="tides">${d.tides.map(([t, m, k]) => `<span>${icon(k === 'high' ? 'tide-high' : 'tide-low', 18)}<em>${k === 'high' ? 'High' : 'Low'} ${t}<span class="opt">, ${m} m</span></em></span>`).join('')}</p>`;
}
function drawMap() {
  const s = spots[S.spot], opts = {D, survey, map: D.maps?.[s.id], spot: s, day: dayAt(s.id, S.hour), hour: S.hour, level: LEVELS[Math.max(...suited(s.id).map(p => LEVELS.indexOf(p.level)))]};
  if (chart) chart.update(opts); else chart = beachMap($('beachmap'), opts);
  drawKeys();
}
function drawKeys() {
  if (!chart) return;
  const legend = typeof chart.legend === 'function' ? chart.legend() : chart.legend;
  // Whole sentences only, as many as fit.
  const brief = (text, most = 130) => { let out = ''; for (const x of String(text || '').split(/(?<=[.!?]) /)) { if (out && (out + ' ' + x).length > most) break; out += (out ? ' ' : '') + x; } return out; };
  $('keys').innerHTML = legend.map(k => `<li data-key="${esc(k.key)}" class="${k.tone === 'danger' || k.tone === 'care' || k.kind === 'avoid' ? 'warn' : ''}"><span class="tag ${k.kind}">${k.n ?? icon({out: 'arrow-up', in: 'arrow-up', avoid: 'warning', crowd: 'users', park: 'parking', current: 'current'}[k.kind] || 'info', 16)}</span><div><b>${esc(k.title)}</b>${k.text ? `<p>${esc(k.kind === 'current' ? 'The arrows show where it pushes.' : k.kind === 'park' ? brief(k.text, 100) : k.text)}</p>` : ''}</div></li>`).join('');
}
function drawMedia() {
  const s = spots[S.spot], own = s.cams.filter(c => !c.nearby), near = s.cams.filter(c => c.nearby), list = [...own, ...near], box = $('media');
  // No camera of its own: the 3D view on a computer, on a phone just the choice, so the facts and the map come first.
  const tab = S.cam === null ? (own.length ? 0 : wideScreen.matches ? '3d' : null) : S.cam === '3d' ? '3d' : Math.min(S.cam, list.length - 1), c = list[tab];
  const w = s.watched, seen = w?.date === todayIso() ? `Seen live ${w.time}: ${[w.face_m != null && metres(w.face_m), w.people != null && w.people + ' people out'].filter(Boolean).join(', ')}` : '';
  const tabs = [...list.map((x, i) => [i, x.nearby ? (near.length > 1 ? x.label : 'Nearby') : own.length > 1 ? x.label : 'Webcam', 'camera']), ['3d', '3D view', 'cube']];
  let view = '', words;
  if (tab === null) words = 'No camera at this beach.';
  else if (tab === '3d') {
    view = `<button class="openup" data-full><span>${icon('expand', 20)}Open in 3D</span></button>`;
    words = 'Simulated from this hour’s forecast on the real sea floor.';
  } else {
    const ownVideo = c.embed, player = CAN_STREAM && (ownVideo || !c.live), beachcam = c.video && c.video.includes('beachcam.meo.pt');
    view = (player ? `<iframe id="camframe" loading="lazy" src="${esc(c.url)}" title="${esc(c.place)}: ${esc(c.shows)}" allow="autoplay; fullscreen" allowfullscreen></iframe>` : '') +
      (c.video && !(ownVideo && CAN_STREAM) ? `<a class="play" href="${esc(c.video)}" target="_blank" rel="noopener">${icon('play', 20)}Watch live</a>` : !player ? `<a class="play" href="${esc(c.page)}" target="_blank" rel="noopener">${icon('external', 20)}Open the webcam</a>` : '');
    words = [!c.nearby && seen, c.nearby ? 'No camera here. This is ' + c.place + ': ' + c.shows + '.' : !seen && c.shows + '.', beachcam && 'Live video opens at MEO Beachcam, short advert first.'].filter(Boolean).map(x => x.replace(/\.?$/, '.')).join(' ');
    if (c.refresh && player && !ownVideo) camTimer = setInterval(() => { const f = $('camframe'); if (f && !document.hidden) f.src = c.url; }, c.refresh * 6e4);
  }
  if (S.mode === 'still') placeScene(null);
  box.innerHTML = `${view && `<div class="view">${view}</div>`}<div class="mbar"><div class="seg" role="group" aria-label="Picture">${tabs.map(([k, t, ic]) => `<button data-cam="${k}" aria-pressed="${k === tab}">${icon(ic, 18)}${esc(t)}</button>`).join('')}</div><p class="soft">${esc(words)}</p></div>`;
  if (tab === '3d') placeScene('still');
}
function drawTable() {
  const box = $('table');
  if (!box) return;
  const d = day(), s = spots[S.spot], idx = d.light.map(h => D.hours.indexOf(h)), h = d.h[s.id];
  const rows = [['Set waves, m', i => h[i][0]?.toFixed(1)], ['Period, s', i => h[i][5] ? Math.round(h[i][5]) : null], ['Energy, kJ/m²', i => d.energy[s.id][i]?.toFixed(2)],
    ['Wind, km/h', i => h[i][1]], ['Gusts, km/h', i => h[i][2]], ['Wind from', i => h[i][3] == null ? null : comp(h[i][3])], ['Tide, m above mean', i => d.sea[i].toFixed(1)],
    ['Current', i => d.current && ['weak', 'some', 'strong', 'danger'][d.current[s.id][i]?.[2]]], ['Surfers out', i => { const c = d.crowd?.[s.id][i]; return c && `${c[1]}–${c[2]}`; }],
    ['Minutes between sets', i => { const x = d.rhythm?.[s.id][i]; return x && Math.round(x[0]); }], ['Air, °C', i => d.air[i]],
    ...LEVELS.filter(l => s.levels.includes(l)).map(l => ['Score, ' + l, i => h[i][6 + LEVELS.indexOf(l)]?.toFixed(1)])];
  box.innerHTML = `<table><thead><tr><th>Hour</th>${idx.map(i => `<th class="${i === S.hour ? 'sel' : ''}">${p2(D.hours[i])}</th>`).join('')}</tr></thead><tbody>${rows.map(([t, get]) => `<tr><th scope="row">${t}</th>${idx.map(i => `<td class="${i === S.hour ? 'sel' : ''}">${get(i) ?? '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
const fold = (id, ic, title, hint, body) => `<details class="fold" id="f-${id}"${S.open.has(id) ? ' open' : ''}><summary>${icon(ic, 24)}<span>${title} <small>${hint}</small></span><span class="chev">${icon('chevron-down', 20)}</span></summary><div>${body}</div></details>`;
function drawMore() {
  const s = spots[S.spot], d = day(), m = s.more || {}, noon = middle(12, 12), sw = d.swell[noon], change = d.sizeChange?.[s.id] ?? 0;
  const seen = [...D.diary].filter(o => o.spot === s.id).reverse();
  const kv = list => `<dl class="kv">${list.filter(x => x[1] != null && x[1] !== '').map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  $('more').innerHTML = `<h2>All the details</h2>` +
    fold('hours', 'list', 'Every number, hour by hour', '', '<div class="wide" id="table"></div>') +
    fold('guide', 'map', 'Beach guide', 'peaks, sand, parking', `<p>${esc(s.good)} ${esc(s.tip)}</p>${m.peaks?.length ? `<h3>Peaks</h3><ul>${m.peaks.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${[['Is it on?', m.plan_b], ['Where to look from', m.check], ['Sand', m.sand], ['Getting there', m.access], ['Crowd', m.crowd], ['Dangers', s.hazard]].filter(x => x[1]).map(([t, x]) => `<h3>${t}</h3><p>${esc(x)}</p>`).join('')}`) +
    fold('sea', 'wave', 'Swell, tide and weather', relDay(d.d).toLowerCase(), kv([['Swell at sea, noon', sw?.[0] == null ? null : `${sw[0]} m, ${sw[1] == null ? '' : Math.round(sw[1]) + ' s, '}${sw[2] == null ? '' : 'from ' + comp(sw[2])}`],
      ['Tides', d.tides.map(([t, z, k]) => `${k === 'high' ? 'High' : 'Low'} ${t}`).join(', ')], ['Tide range', d.tide_range && `${d.tide_range[0]} m, ${d.tide_range[1]}`], ['Light enough to surf', `${d.surf_light[0]} to ${d.surf_light[1]}`], ['Sun', `${d.sun[0]} to ${d.sun[1]}`],
      ['Water', d.water == null ? null : d.water + ' °C'], ['Air at noon', d.air[noon] == null ? null : d.air[noon] + ' °C'], ['Rain', d.rain + ' mm'], ['Weather models', {high: 'Agree', medium: 'Mostly agree', low: 'Early outlook'}[d.conf]], ['Learned from sightings', Math.abs(change) >= 5 ? `Size ${change > 0 ? '+' : ''}${change}%` : null]])) +
    fold('seen', 'camera', 'What people saw here', seen.length ? seen.length + (seen.length === 1 ? ' look' : ' looks') : 'nothing yet', seen.length ? `<ul class="plain">${seen.slice(0, 8).map(sighting).join('')}</ul><p><a href="#/log">All beaches, and how good the forecast was</a></p>` : '<p>Nobody has logged this beach yet, so its sizes are the least certain ones.</p>');
  drawTable();
}
$('beach').addEventListener('toggle', e => { const id = e.target.id?.slice(2); if (e.target.classList.contains('fold')) S.open[e.target.open ? 'add' : 'delete'](id); }, true);
$('beach').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.h != null) { const h = +b.dataset.h; setHour(h); $('hours').querySelector(`[data-h="${h}"]`).focus({preventScroll: true}); }
  else if (b.dataset.cam != null) { S.cam = b.dataset.cam === '3d' ? '3d' : +b.dataset.cam; clearInterval(camTimer); drawMedia(); $('media').querySelector(`[data-cam="${S.cam}"]`)?.focus({preventScroll: true}); }
  else if ('full' in b.dataset) openScene(false);
  else if (b.dataset.who != null) { S.who = +b.dataset.who; crewChanged(); draw(); scrollTo(0, 0); }
  else if ('share' in b.dataset) share(b);
};
$('beach').addEventListener('keydown', e => {
  const step = {ArrowLeft: -1, ArrowRight: 1}[e.key], b = e.target.closest?.('button.h');
  if (!step || !b) return;
  e.preventDefault();
  const next = $('hours').querySelector(`[data-h="${+b.dataset.h + step}"]`);
  if (next) { setHour(+next.dataset.h); $('hours').querySelector(`[data-h="${S.hour}"]`).focus({preventScroll: true}); }
});
$('beach').addEventListener('bm-legend', () => drawKeys());
$('beach').addEventListener('bm-select', e => { const k = $('keys').querySelector(`[data-key="${CSS.escape(e.detail.key)}"]`); for (const x of $('keys').children) x.classList.toggle('on', x === k); });
for (const [type, on] of [['mouseover', true], ['mouseout', false], ['focusin', true]]) $('beach').addEventListener(type, e => { const k = e.target.closest?.('[data-key]'); if (k) chart?.highlight?.(on ? k.dataset.key : null); });
async function share(b) {
  const s = spots[S.spot], r = ranking().find(x => x.spot === s.id), url = location.href.split('#')[0] + address(s.id, {h: D.hours[S.hour]});
  const text = `${s.name}, ${relDay(day().d)}${r.ok ? ' ' + span(r.from, r.until) : ''}${leaveAt(s.id, r.from) ? `, leave ${D.home} ${leaveAt(s.id, r.from)}` : ''}`;
  try { if (navigator.share) return await navigator.share({text, url}); await navigator.clipboard.writeText(text + '\n' + url); b.lastChild.textContent = 'Link copied'; }
  catch (err) { if (err.name !== 'AbortError') b.lastChild.textContent = 'Copy the address above'; }
}

// ---------- what was seen, and how good we were ----------
function sighting(o) {
  const top = 4, how = o.surfed ? 'surfed' : o.source === 'cam' ? 'webcam' : o.source === 'video' ? 'video' : 'seen';
  return `<li class="obs"><span><b>${S.view === 'log' ? esc(spots[o.spot].name) + ', ' : ''}${dayName(o.date, {weekday: 'short', day: 'numeric', month: 'short'})}, ${esc(o.from)}</b> <span class="soft">${how}${o.by ? ' by ' + esc(o.by) : ''}${Object.entries(o.ratings || {}).map(([l, n]) => `, ${n} of 5 stars (${l})`).join('')}</span></span>
    ${o.notes ? `<p>${esc(o.notes)}</p>` : ''}${o.face_m == null ? '' : `<div class="cmp"><span>Seen</span><i style="width:${Math.min(100, o.face_m / top * 100)}%"></i><span>${o.face_m < .25 ? 'flat' : metres(o.face_m)}</span>${o.said == null ? '' : `<span>Forecast</span><i class="f" style="width:${Math.min(100, o.said / top * 100)}%"></i><span>${metres(o.said)}</span>`}</div>`}</li>`;
}
function drawLog() {
  const L = [...D.diary].reverse(), q = D.score;
  $('log').innerHTML = `<a class="back" href="#/">${icon('chevron-left', 20)}Forecast</a><h1>How good is the forecast?</h1>
    <p class="why">${!L.length ? 'No sightings yet.' : q.blind ? `Over ${q.blind} checks made in advance, the size was off by ${q.blind_miss} m on average.` : q.checks ? `So far ${q.checks} checks by people, off by ${q.miss} m on average, compared after the fact.` : `${L.length} sightings so far.`}
    ${q.cam_sized ? `Webcams, judged separately: off by ${q.cam_miss} m over ${q.cam_sized} looks.` : ''} Every sighting corrects its beach and the ones nearby.</p>
    <section class="panel"><ul>${L.map(sighting).join('')}</ul></section>`;
}
function drawFoot() {
  const b = new Date(D.fetched || D.built), old = (new Date(localNow()) - b) / 36e5;
  $('foot').innerHTML = `<p>Weather from ${b.toLocaleString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}${old > 20 ? '. <b>Older than a day: ask for an update.</b>' : '.'}${D.stale ? ` <b>Not refreshed this time: ${esc(Object.keys(D.stale).join(', '))}.</b>` : ''} <a href="#/log">How good is the forecast?</a></p>
  <p>A hobby forecast, not safety advice. Watch for 15 minutes before you paddle out, never go alone, keep away from the foot of the cliffs. No lifeguards in winter. Emergency <a href="tel:112">112</a>.</p>
  <details><summary>Sources and licences</summary><p>Waves and wind: Météo-France, DWD, ECMWF and NOAA via <a href="https://open-meteo.com/">Open-Meteo</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), recalculated for each beach. Satellite view contains modified Copernicus Sentinel data 2025, and paddle-out lines and sandbanks modified Copernicus Sentinel data 2022–2026. Local land imagery cropped, resampled, masked, compressed and shaded from <a href="https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d">Ortofotos 2025</a>. Fonte: Direção-Geral do Território (DGT), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Beach terrain adapted from 2011 DGT and APA coastal LiDAR via IHPT and EMODnet (590_HR_Lidar_Sul and Algarve) and EMODnet DTM 2024, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Gaps include Copernicus DEM GLO-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the EU and ESA. Not for navigation. Regional terrain via <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen</a>, produced using Copernicus data and information funded by the European Union (EU-DEM). Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.</p></details>`;
}

// ---------- 4. the 3D scene: docked as the coast map, a still preview on a beach, or full screen ----------
let updateOcean, sea;
function loadSea() {
  return sea ??= import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js')
    .then(three => { updateOcean = oceanScene(three, $('ocean')); drawScene(); })
    .catch(() => { sea = 'failed'; $('ocean').hidden = true; $('status').hidden = false; $('status').textContent = '3D is not available here. The list has everything.'; });
}
function placeScene(mode) {
  const box = $('scene');
  S.mode = mode;
  box.hidden = !mode;
  if (!mode) { if (box.parentNode !== document.body) document.body.append(box); return; }
  box.className = mode;
  const home = mode === 'dock' ? $('coast') : mode === 'still' ? $('media').querySelector('.view') : document.body;
  if (box.parentNode !== home) home.prepend(box);
  if (mode === 'dock') S.overview = true;
  if (mode === 'still') S.overview = false;
  loadSea();
  drawScene();
}
function openScene(overview) {
  S.back = S.mode;
  S.overview = overview;
  placeScene('full');
  $('closeScene').focus();
}
function closeScene(restore = true) {
  const mode = S.back, moved = S.view === 'beach' && !S.overview && S.shown !== S.spot;
  placeScene(null);
  if (!restore) return;
  if (S.view === 'home') { drawHome(); }
  else if (S.view === 'beach') { if (moved) go(address(S.spot, {h: D.hours[S.hour]})); else { S.overview = false; draw(); } }
}
$('closeScene').innerHTML = icon('close', 22);
$('closeScene').onclick = () => closeScene();
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.mode === 'full') closeScene(); });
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
  $('scrub').value = S.hour; $('scrub').setAttribute('aria-valuetext', hour); $('clock').textContent = hour;
  $('markers').hidden = !S.overview || S.mode === 'still';
  $('placeLabel').textContent = S.overview ? 'The coast' : s.name;
  $('sceneLabel').textContent = S.overview ? '' : 'Simulation, surfers for scale';
  $('dateLabel').textContent = relDay(d.d, false);
  $('region').hidden = S.overview;
  $('conditions').innerHTML = S.overview || !covered(h) ? '' : `<div><b>${metres(h[0])}</b><small>Sets</small></div><div><b>${Math.round(h[5])} s</b><small>Period</small></div><div><b>${h[1]} km/h</b><small>Wind from ${comp(h[3] ?? 0)}</small></div>`;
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
  addEventListener('hashchange', route);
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
