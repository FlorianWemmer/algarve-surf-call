// The page: who is surfing, the forecast for them, one beach in full. The 3D scene (ocean.js) reads S, day(), at(), fit() and picked().
const D = JSON.parse(document.getElementById('data').textContent);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// Running text: a number keeps its unit, a range and a word with a hyphen stay whole, apostrophes are round.
const tidy = s => String(s ?? '').replace(/(\p{L})'(?=\p{L})/gu, '$1\u2019').replace(/(\d) (?=(?:k?m|mm|min|minutes|s|seconds|h|hours?|times|people|surfers|waves|°C)\b)/g, '$1\u00a0').replace(/(\d) to (?=\d)/g, '$1\u00a0to\u00a0');
const say = s => esc(tidy(s)).replace(/[\p{L}\d:.]+(?:[-\u2013/][\p{L}\d:]+)+/gu, '<span class="nb">$&</span>');
const LEVELS = ['beginner', 'intermediate', 'advanced', 'expert'], NAME = {beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', expert: 'Expert'};
const spots = Object.assign(Object.create(null), Object.fromEntries(D.spots.map(s => [s.id, s])));
const p2 = n => String(n).padStart(2, '0');
// The number is strong, its unit small and grey behind it.
const units = html => html.replace(/(\d)[ \u00a0](km\/h|min|mm|°C|m|s)(?![\w/])/g, '$1\u00a0<i class="u">$2</i>');
const metres = x => x == null ? 'No data' : x.toFixed(1) + ' m';
// Three short facts side by side.
const stats = list => list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
const tier = s => s >= 7.5 ? 4 : s >= 5.5 ? 3 : s >= 3.5 ? 2 : s >= 1.5 ? 1 : 0;
const WORD = ['Very poor', 'Poor', 'Fair', 'Good', 'Excellent'];
const COMP = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], comp = d => COMP[Math.round(d / 45) % 8];
const dayName = (iso, o) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', o);
// Wall-clock time in Portugal, also for a visitor abroad.
const lisbon = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'medium'});
const localNow = () => lisbon.format(new Date()).replace(' ', 'T');
const opened = Date.now();

const S = {view: '', overview: true, next: null, level: 'advanced', day: 0, hour: 3, spot: D.spots[0].id, cam: null, rest: false, open: new Set(), mode: null, mark: null};
const day = () => D.days[S.day];
const at = (id, h = S.hour) => day().h[id][h];
const covered = row => row[0] != null && row[1] != null;
const wideScreen = matchMedia('(min-width:1024px)');

// ---------- who is surfing. Stays in this browser ----------
const OPTIONS = {level: LEVELS, stance: ['regular', 'goofy'], board: ['foam', 'longboard', 'hybrid', 'fish', 'shortboard'], paddle: ['building', 'normal', 'strong']};
function readProfile() {
  try {
    // The first entry in the previous format was the device owner's profile.
    const saved = JSON.parse(localStorage.getItem('surf-profile')) ?? JSON.parse(localStorage.getItem('surf-group'))?.[0];
    if (LEVELS.includes(saved?.level)) return Object.fromEntries(Object.entries(OPTIONS)
      .filter(([key, choices]) => choices.includes(saved[key])).map(([key]) => [key, saved[key]]));
    const level = localStorage.getItem('surf-level');
    if (LEVELS.includes(level)) return {level};
  } catch {}
  return {};
}
const profile = readProfile();
const memo = new Map();
const once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
function profileChanged() {
  memo.clear();
  if (!profile.level) return;
  S.level = profile.level;
  try { localStorage.setItem('surf-profile', JSON.stringify(profile)); } catch {}
}

const R = recommend(D), F = surfFacts(D);
// Today counts from now plus the drive, not from when the page was built.
const clockNow = i => { const t = localNow(); return D.days[i].d === t.slice(0, 10) ? +t.slice(11, 13) + t.slice(14, 16) / 60 : undefined; };
// Somebody who can't ride every peak yet needs one that suits: the peaks on the map say so.
const peakless = id => { const p = D.maps?.[id]?.peaks; return profile.level === 'intermediate' && !!p?.length && p.every(x => x.lv > 1); };
const risky = (d, r) => { const f = F.row(d, r.spot, profile, r); return f?.current?.tone === 'danger' || f?.wind?.tone === 'danger'; };      // wind only for beginners: it carries them out to sea
// The highest score comes first, but never above a dangerous current or wind. With the same score the beach that is nearer or better known.
const ranking = (i = S.day) => once('rank' + i, () => R.rank([profile], D.days[i], clockNow(i)).map(r => ({...r, ok: r.ok && !peakless(r.spot), risk: r.ok && risky(D.days[i], r)}))
  .sort((a, b) => b.ok - a.ok || a.risk - b.risk || (b.score ?? -1) - (a.score ?? -1) || b.value - a.value));
const over = (d, until) => until != null && d.d + 'T' + until <= localNow();
const good = (i = S.day) => ranking(i).filter(r => r.ok && !over(D.days[i], r.until));
const dayScore = i => good(i)[0]?.score ?? null;
function fit(id, h) {
  // On the coast map a beach has one number, the same as in the list.
  if (h == null && S.overview) { const r = ranking().find(x => x.spot === id); return r?.score ?? null; }
  h ??= S.hour;
  return once(S.day + '|' + h + '|' + id, () => {
    return spots[id].levels.includes(profile.level) ? R.score(profile, day(), id, D.hours[h])?.score ?? null : 0;
  });
}
// The beach to highlight on the map, and the second best.
function picked() {
  if (!profile.level) return [null, null];

  const g = good();
  return [g[0]?.spot ?? null, g[1]?.spot ?? null];
}
// The second line of a label on the coast map: size and best time.
function markNote(id) {
  const r = ranking().find(x => x.spot === id);
  return r?.ok ? ' ' + (F.row(day(), id, profile, r)?.size.text ?? '') + ', ' + span(r.from, r.until) : '';
}
const todayIso = () => localNow().slice(0, 10);
function relDay(iso, long = true) {
  const diff = Math.round((new Date(iso + 'T12:00') - new Date(todayIso() + 'T12:00')) / 864e5);
  return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : dayName(iso, long ? {weekday: 'long', day: 'numeric', month: 'long'} : {weekday: 'short', day: 'numeric'});
}
const span = (from, until) => p2(from) + ':00\u2013' + until;
const middle = (from, to) => D.hours.indexOf(Math.floor((from + to) / 2));
// "Today, 09:00–11:00", or once it has begun "Today until 11:00".
function whenLine(d, from, until) {
  const now = clockNow(S.day);
  return `<p class="when"><span>${now != null && now > from ? (S.view === 'home' ? 'Until ' : relDay(d.d, false) + ' until ') + until : `<span class="dy">${relDay(d.d, false)}, </span><span class="nb">${span(from, until)}</span>`}</span></p>`;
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
  const end = best && p2(best[1]) + ':00', dark = day().surf_light[1];
  return best ? `Also good ${span(best[0], end < dark ? end : dark)}` : '';
}
const score = (x, cls = '') => x == null ? `<span class="score ${cls}">–</span>` : `<span class="score t${tier(x)} ${cls}">${x.toFixed(1)}<span class="sr"> out of 10</span></span>`;
// look: a dangerous current or an official warning. Then the word is not "Excellent", however good the waves are.
const bigScore = (x, early = false, look = false) => x == null ? ''
  : `<span class="score big ${look ? 'look' : 't' + tier(x) + (early ? ' early' : '')}">${x.toFixed(1)}<span class="sr"> out of 10</span> <small>${look ? 'Look first' : early ? 'Unsure' : WORD[tier(x)]}</small></span>`;

// ---------- address: #/ , #/who , #/log , #/arrifana?d=2026-12-30&h=10 ----------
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
// Every step of the history knows how far down it was: back lands where you left, a new page starts at the top.
let places = {}, step = 0, shown = '', swift = false;
try { history.scrollRestoration = 'manual'; places = JSON.parse(sessionStorage.getItem('surf-places')) || {}; } catch {}
addEventListener('scroll', () => { places[step] = scrollY; }, {passive: true});
addEventListener('pagehide', () => { try { sessionStorage.setItem('surf-places', JSON.stringify(places)); } catch {} });
// Redraw, and what the person looks at stays where it is: `find` gives the part that must not move, or it is the one in the middle of the screen.
function hold(change, find) {
  if (!find && scrollY > 40) {
    const y = innerHeight / 2, id = [...document.querySelectorAll('#ranking,#beach section[id]')].filter(x => { const r = x.getBoundingClientRect(); return r.top <= y && r.bottom > y; }).pop()?.id;
    find = () => id && $(id);
  }
  const top = () => find?.()?.getBoundingClientRect().top, was = top();
  change();
  const by = top() - was;
  if (Math.abs(by) >= 1) scrollBy(0, by);
}
function route() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?'), q = new URLSearchParams(query);
  // Old links keep the beach and time. Only the local profile sets the score.
  const legacy = ['for', 'as', 'plan', 'leave'];
  if (legacy.some(key => q.has(key))) {
    for (const key of legacy) q.delete(key);
    history.replaceState(history.state, '', '#/' + path + (q.size ? '?' + q : ''));
  }
  const d = D.days.findIndex(x => x.d === q.get('d'));
  const from = S.view, left = S.spot, been = history.state?.n, back = been != null && been !== step;
  if (been == null) history.replaceState({n: Math.random(), from: from ? shown : null}, '');
  step = history.state.n;
  memo.clear();                                             // the clock has moved on
  if (d < 0 && back && S.view === 'beach' && !path && S.day !== homeDay()) history.replaceState(history.state, '', address(''));
  else S.day = d >= 0 ? d : homeDay();
  if (S.mode === 'full') closeScene(false);

  if (path === 'log') S.view = 'log';
  else if (path === 'who' || !profile.level) { S.view = 'who'; S.next = path && path !== 'who' && spots[path] ? location.hash : S.next; }
  else if (spots[path]) {
    S.view = 'beach';
    if (from !== 'beach' || S.spot !== path) S.mark = null, S.side = 0;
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
  const row = back && from === 'beach' && S.view === 'home' && [...$(S.door || 'ranking').querySelectorAll('a,button')].find(x => (x.hash?.slice(2).split('?')[0]) === left);
  if (from && moved) (row || $('main')).focus({preventScroll: true});
}
const beachRow = () => ranking().find(x => x.spot === S.spot);
// `swap`: the same page, shown differently (another day). Back then leads to the page before, not through every day looked at.
const go = (hash, swap) => {
  if (swap && location.hash !== hash) history.replaceState(history.state, '', hash);
  if (location.hash === hash) route(); else location.hash = hash;
};
const atHour = () => address(S.spot, {h: D.hours[S.hour]});
let noting = 0;
function setHour(h) {
  S.hour = h;
  if (S.mode === 'full' || S.view !== 'beach') return drawScene();
  drawHour();
  // The address follows when the hour stands still: Safari stops a page that changes it more than 100 times in 30 seconds.
  const here = step;
  clearTimeout(noting);
  noting = setTimeout(() => { if (here === step && S.mode !== 'full') { history.replaceState(history.state, '', atHour()); shown = location.hash; } }, 250);
}
// The one move of this page: the score that was tapped grows into the score of its beach. The rest is simply there, and a tap never waits for it.
const calm = matchMedia('(prefers-reduced-motion:reduce)');
let door = null, move = null;
$('main').addEventListener('click', e => { door = e.target.closest('a[href^="#/"]'); if (door) S.door = door.closest('#answer,#ranking')?.id; }, true);
function travel() {
  const from = door?.closest('.row') || door && $('answer'), tile = from?.querySelector('.score');
  door = null; move?.skipTransition(); move = null;
  if (!tile || S.view !== 'home' || !spots[location.hash.slice(2).split('?')[0]] || calm.matches || !document.startViewTransition || tile.getBoundingClientRect().bottom < 0) return route();
  const name = (el, on) => { if (el) el.style.viewTransitionName = on ? 'tile' : ''; };
  let to;
  name(tile, true);
  move = document.startViewTransition(() => { name(tile, false); route(); name(to = $('answer').querySelector('.score'), true); });
  move.finished.finally(() => name(to, false));
}

// ---------- frame ----------
function draw() {
  const had = document.activeElement, days = $('days').contains(had);
  for (const v of ['who', 'home', 'beach', 'log']) $(v).hidden = v !== S.view;
  document.body.dataset.view = S.view;
  const wave = S.view === 'home' || S.view === 'beach';
  $('hero').hidden = $('glow').hidden = !wave;
  document.querySelector('.brand').hidden = S.view === 'beach'; $('back').hidden = $('share').hidden = $('tools').hidden = S.view !== 'beach';
  $('back').href = address('');
  $('profile').hidden = S.view === 'who' || !profile.level;
  $('profile').innerHTML = esc(NAME[profile.level]) + icon('edit', 16) + '<span class="sr">Edit profile</span>';
  drawDays();
  if (wave) $('hero').dataset.spot = '';
  if (S.view === 'who') { placeScene(null); drawWho(); }
  else if (S.view === 'home') drawHome();
  else if (S.view === 'beach') drawBeach();
  else { placeScene(null); drawLog(); }
  daylight();
  document.title = (S.view === 'beach' ? spots[S.spot].name + ' · ' : '') + D.title;
  if (had && !had.isConnected) (days && $('days').querySelector('[aria-current]') || $('main')).focus({preventScroll: true});      // never leave the keyboard nowhere
}
// The second tap of a double tap must not hit what has just appeared under the finger.
document.addEventListener('click', e => { if (e.detail > 1 && !e.target.closest('#scene,#hourbar')) { e.preventDefault(); e.stopPropagation(); } }, true);

function drawDays() {
  const nav = $('days');
  if ($('hero').hidden) return;
  const old = nav.querySelector('ol')?.scrollLeft, now = D.days.findIndex(d => d.d >= todayIso()), first = now < 0 ? D.days.length - 1 : now;
  nav.innerHTML = '<ol>' + D.days.slice(first).map((d, k) => {
    const i = first + k, r = S.view === 'beach' ? ranking(i).find(x => x.spot === S.spot) : null;
    const v = r ? r.score : dayScore(i), early = d.conf === 'low', where = !r && good(i)[0]?.spot;
    const label = [where && (spots[where]?.name || where), early && 'Uncertain'].filter(Boolean).join(' · ');
    return `<li><button data-day="${i}" ${i === S.day ? 'aria-current="date"' : ''} title="${esc(label)}">${relDay(d.d, false)}${score(v, 'tiny' + (early ? ' early' : ''))}${label ? `<span class="sr">${esc(label)}</span>` : ''}</button></li>`;
  }).join('') + '</ol>';
  const ol = nav.firstChild, cur = ol.querySelector('[aria-current]');
  if (old != null) ol.scrollLeft = old;
  if (cur) { const l = cur.parentNode.offsetLeft - ol.offsetLeft; if (l < ol.scrollLeft || l + cur.offsetWidth > ol.scrollLeft + ol.clientWidth) ol.scrollLeft = l - 36; }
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
function choices(key, title, cls, text) {
  const p = profile;
  return `<fieldset data-key="${key}"><legend${key === 'level' ? ' class="sr"' : ''}>${title}</legend><div class="opts ${cls}">${OPTIONS[key].map(v => {
    const t = text(v);
    return `<label><input type="radio" name="${key}" value="${v}" ${p[key] === v ? 'checked data-on="1"' : ''}><span class="pic">${icon.art(key + '-' + v, key === 'level' ? {preserveAspectRatio: 'xMaxYMax slice'} : {})}</span><span class="txt"><b>${esc(t.title)}</b><small>${say(t.line)}</small>${t.detail ? `<small class="size">${units(say(t.detail)).replace(/[\d.].*/, '<b>$&</b>')}</small>` : ''}</span></label>`;
  }).join('')}</div></fieldset>`;
}
function drawWho() {
  const open = $('who').querySelector('.preferences')?.open || ['stance', 'board', 'paddle'].some(k => profile[k]);      // a turned tablet draws the page again
  $('who').innerHTML = `<header><h1 id="whoTitle">How do you surf?</h1><p>Not sure? Take the lower level.</p></header>
    <form>
    ${choices('level', 'Your level', 'level', F.level)}
    <details class="preferences"${open ? ' open' : ''}><summary><span><b>Stance, fitness and board</b><small id="assumed"></small></span>${icon('chevron-down', 20)}</summary>
    <div class="cols">${choices('stance', 'How you stand', 'two', F.stance)}${choices('paddle', 'Paddling fitness', 'three', F.paddleFitness)}</div>
    ${choices('board', 'Board', 'five', F.board)}</details>
    </form>
    <div id="done"><div class="now" aria-live="polite"></div><button class="btn main" data-done>My forecast</button></div>`;
  drawDone();
}

// What we take when somebody leaves a question open, in the words of the summary.
const TAKEN = {board: {foam: 'a foam board', longboard: 'a longboard', hybrid: 'a hybrid board', fish: 'a fish', shortboard: 'a shortboard'}, paddle: {building: 'arms that get tired after half an hour', normal: 'arms that last an hour or more', strong: 'strong arms'}};
function drawDone() {
  const p = profile, usual = D.people.levels[p.level], open = usual ? ['board', 'paddle'].filter(k => !p[k]) : [];
  const mine = [p.stance && F.stance(p.stance).title, p.board && F.board(p.board).title, {building: 'Little', normal: 'Normal', strong: 'Good'}[p.paddle]?.concat(' paddling fitness')].filter(Boolean).map((x, i) => i ? x.toLowerCase() : x).join(', ');
  $('assumed').textContent = [mine && mine + '.', open.length ? `We assume ${open.map(k => TAKEN[k][usual[k]]).join(' and ')}.` : !usual && 'Optional. Makes the forecast fit you better.'].filter(Boolean).join(' ');
  // The answer we take stands marked among the choices until you make one.
  for (const input of $('who').querySelectorAll('.preferences input')) input.parentNode.classList.toggle('usual', open.includes(input.name) && usual[input.name] === input.value);
  const now = $('who').querySelector('.now');
  $('done').classList.toggle('off', !p.level);      // comes with the first choice and brings its answer
  if (!p.level) return;
  const top = good()[0], when = relDay(day().d);
  now.innerHTML = top ? `${score(top.score)}<p><b>${esc(spots[top.spot].name)}</b><br><span class="small soft">${when}, <span class="nb">${span(top.from, top.until)}</span></span></p>`
    : `<p><b>No good beach</b><br><span class="small soft">${when}</span></p>`;
}
$('who').onchange = e => {
  profile[e.target.name] = e.target.value;
  profileChanged(); drawDone();
};

$('who').onsubmit = e => e.preventDefault();
$('who').onclick = e => {
  // A second tap on an optional choice takes it back.
  const radio = e.target.closest('input[type=radio]');
  if (radio) { if (radio.name !== 'level' && radio.dataset.on) { radio.checked = false; delete radio.dataset.on; delete profile[radio.name]; profileChanged(); drawDone(); }
    else { for (const x of $('who').querySelectorAll(`[name=${radio.name}]`)) delete x.dataset.on; radio.dataset.on = 1; } return; }
  const b = e.target.closest('button');
  if (!b) return;
  if ('done' in b.dataset) {
    // Opened from the forecast or a beach: back there, to the same place. On the first visit the setup leaves no step behind.
    const next = S.next; S.next = null;
    if (!next && /^#\/(?!log)/.test(history.state?.from)) history.back(); else go(next || '#/', true);
  }
};
// ---------- 2. the forecast ----------
const metric = f => f ? `<div class="${f.tone || ''}"><dt>${esc(f.label)}</dt><dd>${say(f.text.replace(/ current$/, ''))}</dd></div>` : '';
function notices(d, spot) {
  // On a beach page the checklist says it.
  const list = (d.warnings || []).filter(w => w.area === 'FAR' || (w.area === 'BJA' && (!spot || S.view === 'home' || spot.region === 'west')));
  return list.map(w => `<p class="note warn">${icon('warning')}<span><b>Official ${esc(w.level)} warning:</b> ${esc(w.kind)}, ${[w.from, w.to].map(t => (t.slice(0, 10) === d.d ? '' : dayName(t.slice(0, 10), {weekday: 'short'}) + ' ') + t.slice(11, 16)).join(' to ')}${w.area === 'BJA' ? ', west coast' : ''}</span></p>`).join('');
}
function drawHome() {
  const d = day(), list = good(), note = /^Live /.test(D.notes[d.d] || '') ? '' : D.notes[d.d];      // what a webcam showed at one moment stands in the reports of that beach
  const age = (new Date(localNow()) - new Date(D.fetched || D.built)) / 36e5, ended = todayIso() > D.days.at(-1).d;
  $('daynote').innerHTML = (ended || age > 20 ? `<p class="note care">${icon('warning')}<span><b>${ended ? 'This forecast ended on ' + dayName(D.days.at(-1).d, {day: 'numeric', month: 'long'}) : 'This forecast is almost a day old'}.</b> Get a new one before you trust it.</span></p>` : '') + (note ? `<p class="note">${icon('info')}<span>${say(note)}</span></p>` : '');
  if (list[0]) {
    const r = list[0], s = spots[r.spot], p = profile, v = F.verdict(d, r.spot, p, r, r.score);
    const f = F.row(d, r.spot, p, r) || {};
    const size = f.size && d.conf === 'low' && f.size.range ? {...f.size, text: f.size.range} : f.size;      // days ahead the size is a range
    const early = d.conf === 'low';
    $('answer').innerHTML = `<p class="lede">${relDay(d.d, false) === 'Today' ? 'Best today' : relDay(d.d, false) === 'Tomorrow' ? 'Best tomorrow' : 'Best on ' + dayName(d.d, {weekday: 'short', day: 'numeric', month: 'short'})}</p>
      <h1 style="--len:${s.name.length}"><a class="forecast" href="${address(r.spot)}">${esc(s.name)}${icon('chevron-right', 28)}</a></h1>
      <div class="call">${bigScore(r.score, early, v.word === 'Look first')}${whenLine(d, r.from, r.until)}</div>
      ${v.caution ? `<p class="line">${say(v.caution)}</p>` : ''}`;
    $('hour').innerHTML = `<div class="slide" aria-hidden="true">${dayStrip(r)}<span class="hrs">${d.light.map(h => `<a tabindex="-1" href="${address(r.spot, {h})}"${h >= r.from && h < r.to ? ' class="on"' : ''}>${p2(h)}</a>`).join('')}</span></div><dl class="stats">${stats([size && ['Waves', units(size.text)], f.wind && ['Wind', f.wind.text], f.crowd && ['Crowd', f.crowd.text.replace(/^.*, a/, 'A')]].filter(Boolean))}</dl>`;
    $('daynote').insertAdjacentHTML('afterbegin', notices(d, s));
  } else { $('answer').innerHTML = nothing(d); $('hour').innerHTML = ''; $('daynote').insertAdjacentHTML('afterbegin', notices(d)); }
  drawList();
  const [lead] = picked(), r = lead && ranking().find(x => x.spot === lead);
  if (lead) S.spot = lead;
  S.hour = r?.from != null ? middle(r.from, r.to) : S.hour;
  placeScene('still');
}
// Nothing today: say why, and when it gets better.
function nothing(d) {
  const p = profile, ended = R.rank([profile], d).some(r => r.ok), next = D.days.findIndex((x, i) => i > S.day && (dayScore(i) ?? 0) >= 3);
  return `<h1>${ended ? 'No sessions left today' : 'No good beach ' + (S.day === homeDay() || /^To/.test(relDay(d.d)) ? relDay(d.d).replace(/^To/, 'to') : 'on ' + relDay(d.d))}</h1>
    ${ended ? '' : `<p class="why">${say(d.picks[p.level].why || 'No match for your level and board.')}</p>`}
    ${next < 0 ? '<p class="soft">No better day in range.</p>' : `<div class="acts"><button class="btn main" data-day="${next}">Next good day: ${relDay(D.days[next].d)}${icon('chevron-right')}</button></div>`}`;
}
$('answer').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.day) toDay(+b.dataset.day);

};
// Why a beach is not worth it, in a few words.
function whyNot(r) {
  const p = profile;

  if (r.from == null) return day().personal.closed[r.spot]?.includes('2') ? 'Official red warning' : clockNow(S.day) != null && day().h[r.spot].some(covered) ? 'Too late to get there' : 'No forecast';
  if (over(day(), r.until)) return 'The good hours are over';
  if (peakless(r.spot)) return 'No wave for your level';
  const why = F.verdict(day(), r.spot, p, r, r.score).why, size = why.match(/^(Too|A bit) (big|small|flat)\b.*?([\d.]+ m)/i);
  if (size || /^Flat/.test(why)) {      // the largest waves of the day when they are too small, the smallest when they are too big: true for every hour on the page
    const all = day().light.map(h => at(r.spot, D.hours.indexOf(h))[0]).filter(m => m != null), big = /big/i.test(size?.[2]), edge = big ? Math.min(...all) : Math.max(...all), word = F.sizeWord(r.spot, p, edge);
    if (edge < .25) return 'Flat all day';
    if (word.side !== (big ? 'big' : 'small')) return size ? `${size[1]} ${size[2]}, ${size[3]}` : 'Flat at the best time';      // another hour has the right size and another fault
    return `${/^a bit/.test(word.text) ? 'A bit' : 'Too'} ${word.side}, ${metres(Math.min(...all)) === metres(Math.max(...all)) ? '' : big ? 'from ' : 'up to '}${metres(edge)}`;
  }
  return /^The current is (dangerous|too strong)/.test(why) ? (why.includes('dangerous') ? 'Dangerous current' : 'Current too strong') : why.split(/[:.]( |$)/)[0].replace(' for you', '').replace('Not a beach for', 'Not for');
}
const strip = id => { const now = clockNow(S.day) ?? -1; return `<span class="strip" aria-hidden="true">${day().light.map(h => `<i class="t${h + 1 <= now ? 0 : tier(fit(id, D.hours.indexOf(h)) ?? 0)}"></i>`).join('')}</span>`; };
// The day of one beach on the time axis of the table head: colour is the score of the hour, tall is the best time.
const dayStrip = r => { const now = clockNow(S.day) ?? -1; return `<span class="strip" aria-hidden="true">${day().light.map(h => { const x = fit(r.spot, D.hours.indexOf(h)); return `<i class="t${tier(x ?? 0)}${h >= r.from && h < r.to ? ' on' : ''}${h + 1 <= now ? ' past' : ''}" title="${p2(h)}:00${x == null ? '' : ', ' + x.toFixed(1)}"></i>`; }).join('')}</span>`; };
function drawList() {
  const d = day(), picks = good(), rest = ranking().filter(r => !picks.includes(r)), list = picks.slice(1), early = d.conf === 'low';
  const cell = (cls, f) => `<span class="${cls}">${f ? units(say(f.text.split(',')[0])) : '<span aria-hidden="true">–</span>'}</span>`;
  const danger = text => `<span class="flag">${icon('current', 16)}${esc(text)}</span>`;
  // Beaches with a danger stand last, under one heading that names it.
  const kinds = new Set(list.filter(r => r.risk).map(r => F.row(d, r.spot, profile, r).current?.tone === 'danger' ? 'current' : 'wind')), warning = kinds.size > 1 ? 'Dangerous current or wind' : kinds.has('wind') ? 'Wind out to sea' : 'Dangerous current';
  let told = false;
  const row = r => {
    const f = F.row(d, r.spot, profile, r), size = early && f.size.range ? {text: f.size.range} : f.size;      // days ahead the size is a range
    const risk = r.risk, head = risk && !told ? (told = true, `<li class="sub">${danger(warning)}</li>`) : '';
    return `${head}<li><a class="row" href="${address(r.spot)}">${score(r.score, risk ? 'look' : early ? 'early' : '')}
      <span class="line"><span class="nm">${esc(spots[r.spot].name)}</span>${cell('size', size)}</span>
      <span class="line"><span class="win">${span(r.from, r.until)}</span>${dayStrip(r)}${cell('wind', f.wind)}${cell('crowd', f.crowd)}</span></a></li>`;
  };
  const not = r => { const why = whyNot(r); return `<li><a class="row not" href="${address(r.spot)}">${score(r.from == null ? null : r.score ?? 0)}<span class="nm">${esc(spots[r.spot].name)}</span>${/^Dangerous current/.test(why) ? danger('Dangerous current') : `<span class="because">${say(why)}</span>`}</a></li>`; };
  const head = `<div class="row heads" aria-hidden="true"><span></span><span class="nm"></span><span class="size">Waves</span><span class="win">Best time</span><span class="strip">${d.light.map(h => `<i>${p2(h)}</i>`).join('')}</span><span class="wind">Wind</span><span class="crowd">Crowd</span></div>`;
  $('ranking').innerHTML = `<header><h2>${picks.length ? 'Other beaches' : 'All beaches'}</h2><button class="btn map" data-coast>${icon('map', 20)}Map</button></header>
    <div class="rows${early ? ' unsure' : ''}${d.crowd ? '' : ' far'}" style="--n:${d.light.length}">${list.length ? `${head}<ul>${list.map(row).join('')}</ul>` : ''}
    ${rest.length ? `<ul class="rest" ${S.rest || !picks.length ? '' : 'hidden'}>${rest.map(not).join('')}</ul>` : ''}
    ${rest.length && picks.length ? `<button class="more" data-rest aria-expanded="${S.rest}">${S.rest ? 'Show fewer' : `Show ${rest.length} more`} ${rest.length === 1 && !S.rest ? 'beach' : 'beaches'}${icon('chevron-down', 20)}</button>` : ''}</div>`;
}
$('ranking').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('coast' in b.dataset) return openScene(true);
  if ('rest' in b.dataset) { S.rest = !S.rest; drawList(); (S.rest ? $('ranking').querySelector('.rest a') : $('ranking').querySelector('[data-rest]')).focus({preventScroll: true}); }
};

// ---------- 3. one beach ----------
let chart, camTimer = 0;
// Live pictures only play where the page may load other sites: GitHub Pages or our own server.
const CAN_STREAM = /^(localhost|127\.0\.0\.1|192\.168\..+|10\..+|172\.(1[6-9]|2\d|3[01])\..+|.+\.local|.+\.github\.io)$/.test(location.hostname);
function drawBeach() {
  const s = spots[S.spot], d = day(), r = beachRow(), p = profile;
  const v = r.ok ? F.verdict(d, s.id, p, r, r.score) : null, gone = over(d, r.until), own = s.cams.some(c => !c.nearby), better = !r.ok && good()[0];
  chart?.destroy(); chart = null; clearInterval(camTimer);
  // On a computer two columns: left the hours, what they mean and what to know before getting in, right the map, the webcam and the details to open.
  const part = {
    cam: s.cams.length ? '<section class="panel media" id="camPanel" aria-label="Webcam"></section>' : '',
    hours: '<section class="panel" id="hoursPanel"><h2>Hourly</h2><div id="hours"></div>' + fold('hours', 'Hourly data', '', '<div class="wide" id="table" tabindex="0" role="region" aria-label="All numbers by hour"></div>') + '</section>',
    // The hour stays at the top of the screen, with one step back and forward, above everything it changes.
    bar: `<div id="hourbar"><h2 id="factsTitle"></h2><p id="factsNow" aria-live="polite"></p><button id="explain" aria-controls="facts" aria-expanded="${!!S.explain}">${S.explain ? 'Hide notes' : 'Explain'}</button><button data-step="-1" aria-label="One hour earlier">${icon('chevron-left', 22)}</button><button data-step="1" aria-label="One hour later">${icon('chevron-right', 22)}</button></div>`,
    facts: `<section class="panel" id="factsPanel" aria-labelledby="factsTitle"><div class="facts" id="facts"></div></section>`,
    map: `<section class="panel" id="mapPanel"><h2>${!r.ok ? 'Beach map' : profile.level === 'beginner' ? 'Where to stand' : 'Where to paddle out'}</h2><div id="beachmap"></div><ul class="keys" id="keys"></ul></section>`,
    checks: '<section class="bare" id="checksPanel"><h2>Before you surf</h2><ul class="checks" id="checks"></ul></section>', more: '<section class="bare" id="more" aria-label="More about this beach"></section>'};
  const why = v ? v.caution : r.from == null || /^(Flat|(Too|A bit) (big|small|flat))/.test(whyNot(r)) ? '' : F.verdict(d, s.id, p, r, r.score).why;
  $('answer').innerHTML = `<h1 style="--len:${s.name.length}">${esc(s.name)}</h1>
    <div class="call">${r.ok ? bigScore(r.score, d.conf === 'low', v?.word === 'Look first') : ''}${r.ok && !gone ? whenLine(d, r.from, r.until) : `<p class="when"><span>${esc(whyNot(r))}</span></p>`}</div>
    ${better ? `<p class="line"><a href="${address(better.spot)}">Better for you: ${esc(spots[better.spot].name)}, <span class="nb">${span(better.from, better.until)}</span>${icon('chevron-right', 18)}</a></p>` : why ? `<p class="line">${say(why)}</p>` : ''}`;
  $('tools').innerHTML = `<button data-set>Next set</button><button data-full aria-label="3D view in fullscreen" title="Fullscreen">${icon('expand', 20)}</button>`;
  $('hour').innerHTML = '<div class="slide"></div><dl class="stats" id="sceneNow"></dl>';
  $('beach').innerHTML = `<div id="notes">${notices(d, s)}<div id="first"></div></div>
    ${wideScreen.matches ? `<div class="board"><div><div class="day">${part.bar}${part.facts}${part.hours}</div>${part.checks}</div><div>${part.map}${part.cam}${part.more}</div></div>`
      : `<div class="board day">${part.bar}${part.facts}${profile.level === 'beginner' ? part.map + part.hours : part.hours + part.map}${part.cam}</div>${part.checks}${part.more}`}`;
  $('explain').onclick = () => {
    S.explain = !S.explain;
    $('explain').setAttribute('aria-expanded', S.explain);
    $('explain').textContent = S.explain ? 'Hide notes' : 'Explain';
    $('facts').classList.toggle('notes', S.explain);
  };
  drawCam(); placeScene('still'); drawHours(); drawHour(); drawMore();
  if (v) {
    const alternative = alsoGood(s.id, r);
    $('more').insertAdjacentHTML('afterbegin', fold('session', 'Session fit', '',
      `<p>${say(v.why)} ${say(v.limits)}${alternative ? ' ' + say(alternative) + '.' : ''}</p>`));
  }
}
function drawHour() {
  const s = spots[S.spot], h = S.hour, d = dayAt(s.id, h), person = profile, f = F.at(d, h, s.id, person), r = beachRow(), win = r?.ok && D.hours[h] >= r.from && D.hours[h] < r.to ? r : undefined, hour = p2(D.hours[h]) + ':00';
  markHour();
  $('factsTitle').textContent = 'At ' + hour;
  const mine = fit(s.id, h), reach = clockNow(S.day) == null ? -9 : clockNow(S.day) + (s.drive + 10) / 60, open = d.light.filter(x => x + 1 > reach).map(x => D.hours.indexOf(x)).filter(i => F.at(d, i, s.id, person).current?.tone !== 'danger');
  const top = open.reduce((a, i) => (fit(s.id, i) ?? -1) > (fit(s.id, a) ?? -1) ? i : a, open[0]), low = top != null && mine != null && fit(s.id, top) - mine >= .7 && F.lower(d, h, top, s.id, person);
  const best = !r?.ok || mine == null || !f.ok || top !== h && !low ? '' : top === h ? 'Best hour' : `Best at ${p2(D.hours[top])}:00`;
  $('factsNow').innerHTML = (mine == null ? '' : score(mine, 'tiny' + (d.conf === 'low' ? ' early' : ''))) + (best ? `<span>${best}</span>` : '');
  $('explain').hidden = !f.ok;
  const sw = d.swell[h], swell = sw?.[0] != null && {label: 'Swell far out', value: `${metres(sw[0])}, every ${Math.round(sw[1])} s`, note: `Not the waves at the beach. From the ${F.compass(sw[2])}. More seconds, more power`};
  // What needs a second look carries a mark and a word for the screen reader, not only a colour.
  const flag = tone => tone === 'danger' ? icon('warning', 20, 'Dangerous') : tone === 'care' ? '<i class="mark"><span class="sr">Watch out</span></i>' : '';
  const item = x => x ? `<div class="fact ${x.tone || ''}"><dt>${esc(x.label)}</dt><dd><span>${units(say(x.value))}</span>${flag(x.tone)}</dd>${x.note ? `<dd class="hint${x.tone === 'danger' ? '' : ' explanation'}">${say(x.note)}</dd>` : ''}</div>` : '';
  const learner = person.level === 'beginner', waves = learner ? ['Waves', f.size, f.power, f.shape, f.direction] : ['Waves', f.size, f.shape, f.power, f.direction];      // three groups of about the same length
  const sea = ['Conditions', f.wind, f.tide, f.sets, swell], water = ['In the water', f.current, learner ? null : f.paddle, f.crowd, r?.ok ? f.waves : null];      // where a beginner stands is on the map
  $('facts').innerHTML = f.ok ? (f.stop && r?.ok ? `<div class="stop ${f.stop.tone || ''}">${icon(f.stop.tone ? 'warning' : 'info', 24)}<div><b>${say(f.stop.title)}</b><p>${say(f.stop.text)}</p></div></div>` : '') +
    // The order a surfer asks in (surf coach, 29 Dec 2026). Beginners stand in the white water: what happens around them comes before wind and tide.
    `<div class="cols">${(learner ? [waves, water, sea] : [waves, sea, water]).filter(list => list.slice(1).some(Boolean)).map(([title, ...list]) => `<section><h3>${title}</h3><dl>${list.map(item).join('')}</dl></section>`).join('')}</div>` : `<p class="skel">${esc(f.why)}</p>`;
  $('facts').classList.toggle('notes', !!S.explain);
  // Under the name stands only what is dangerous today: thunder here, official warnings from notices(). Rocks, currents and the rest are facts, further down.
  const storm = F.before(d, h, s.id, person, win).find(x => /^Thunder/.test(x.title));
  $('first').innerHTML = storm ? `<p class="note warn">${icon('warning')}<span><b>${say(storm.title)}.</b> ${say(storm.text)}</span></p>` : '';
  // What the map and the facts show in red is not said a third time. First what can hurt, then the things to know as label and value.
  const things = {wetsuit: x => ['Wetsuit', esc(x.title.replace(/ wetsuit/, '')), x.text], parking: x => ['Car park', 'Map', x.text]};
  const link = (x, words) => x.href ? `<a href="${esc(x.href)}" target="_blank" rel="noopener"${words === 'Map' ? ' aria-label="Car park on the map"' : ''}>${words}</a>` : words;
  $('checks').innerHTML = F.before(d, h, s.id, person, win).filter(x => !/^(Way |Where to stand)/.test(x.title) && !(f.stop?.tone === 'danger' && x.title === f.stop.title && (r?.ok || /^Too big/.test(x.title) && f.size?.tone === 'danger'))).map(x => {
    const t = things[x.icon]?.(x);
    return t ? `<li class="thing"><span>${esc(t[0])}</span><b>${link(x, t[1])}</b><p>${units(say(t[2]))}</p></li>` : `<li class="${x.tone || ''}"><b>${x.tone ? icon('warning', 20) : ''}${link(x, esc(x.title))}</b>${x.text ? `<p>${say(x.text)}</p>` : ''}</li>`;
  }).join('');
  // Map and 3D are the slow part. On a new page the words come first, and while a finger moves across the hours they wait until it rests.
  const rest = () => { if (S.view === 'beach') { drawMap(); drawTable(); drawScene(); } };
  clearTimeout(resting);
  if (sliding) { drawScene(); resting = setTimeout(rest, 120); }      // the waves follow the finger on the time line
  else if (drag?.on) resting = setTimeout(rest, 90); else if (swift) requestAnimationFrame(() => { resting = setTimeout(rest); }); else rest();
}
let resting = 0;
// The chart is drawn once per day, the hour only moves its mark: nothing under the finger is replaced.
function markHour() {
  const box = $('hours'), light = day().light.map(h => D.hours.indexOf(h)), k = light.indexOf(S.hour);
  for (const b of box.querySelectorAll('button.h')) { const on = +b.dataset.h === S.hour; b.setAttribute('aria-pressed', on); b.tabIndex = on || k < 0 ? 0 : -1; }
  box.querySelectorAll('.c.sel').forEach(c => c.classList.remove('sel'));
  box.querySelectorAll(`.c[data-k="${k}"]`).forEach(c => c.classList.add('sel'));
  const dot = box.querySelector('.at');
  if (dot) { dot.hidden = k < 0; dot.style.cssText = `left:${hourScale(day()).x(D.hours[S.hour])}%;top:${tideLine(day())(D.hours[S.hour])}%`; }
  for (const b of $('hourbar').querySelectorAll('[data-step]')) b.disabled = light[k + +b.dataset.step] == null;
}
// Hours that are over get narrow columns, those that count get the room. x: where a time of the day stands, in % of the width, -1 and 101 outside.
function hourScale(d) {
  const light = d.light, n = light.length, now = clockNow(D.days.indexOf(d)) ?? -1, gone = light.filter(h => h + 1 <= now).length, w = light.map(() => 1), sum = w.reduce((a, b) => a + b);
  return {gone, w, x: t => { const u = t - light[0] + .5, k = Math.min(n - 1, Math.floor(u)); return u < 0 ? -1 : u > n ? 101 : +((w.slice(0, k).reduce((a, b) => a + b, 0) + w[k] * (u - k)) / sum * 100).toFixed(2); }};
}
// High and low tide exactly under their place on the curve. One at the edge or outside the light hours stands at the edge, and gives way when one inside needs the room.
function tideMarks(d, light) {
  const all = d.tides.map(([t, m, k]) => ({t, m, k, x: hourScale(d).x(+t.slice(0, 2) + t.slice(3) / 60)})), inside = all.filter(m => m.x >= 0 && m.x <= 100);
  const before = all.filter(m => m.x < 0).at(-1), after = all.find(m => m.x > 100), free = m => inside.every(o => m === before ? o.x > 38 : o.x < 62);
  return [before, ...inside, after].filter(m => m && (inside.includes(m) || free(m))).map(m => `<span class="${m.x < 12 ? 'l' : m.x > 88 ? 'r' : ''}" style="--x:${Math.max(0, Math.min(100, m.x)).toFixed(1)}%"><b>${m.k === 'high' ? 'High' : 'Low'} ${m.t}</b> ${m.m} m</span>`).join('');
}
// The tide at any time of the day, as % from the top of the drawing: through every high and low, smooth in between. Always 0 to 4 m, so a day with little tide looks flat.
const tideLine = d => once('tide' + d.d, () => {
  const turns = d.tides.map(([t, m]) => [+t.slice(0, 2) + t.slice(3) / 60, m]);
  const P = [...D.hours.map((h, i) => [h, .95 * d.sea[i] + 2.38]).filter(([h]) => turns.every(t => Math.abs(t[0] - h) >= 1)), ...turns].sort((a, b) => a[0] - b[0]);
  const rise = P.slice(1).map((p, k) => (p[1] - P[k][1]) / (p[0] - P[k][0])), slope = P.map((_, k) => { const a = rise[k - 1], b = rise[k]; return a == null ? b : b == null ? a : a * b <= 0 ? 0 : 2 * a * b / (a + b); });
  return h => {
    const k = Math.max(0, Math.min(P.length - 2, P.findIndex(p => p[0] > h) < 0 ? P.length : P.findIndex(p => p[0] > h) - 1)), w = P[k + 1][0] - P[k][0], u = Math.max(0, Math.min(1, (h - P[k][0]) / w)), v = 1 - u;
    const m = v * v * (1 + 2 * u) * P[k][1] + u * v * v * w * slope[k] + u * u * (3 - 2 * u) * P[k + 1][1] - u * u * v * w * slope[k + 1];
    return +Math.max(2, Math.min(98, 96 - 92 * m / 4)).toFixed(1);
  };
});
// What the wind does to the waves, in the words of facts.js. The last one: a strong wind from the land carries a beginner away.
const SURFACE = {good: 'Smooth water', ok: 'Bumpy water', care: 'Messy water', danger: 'Blows out to sea'};
function drawHours() {
  const d = day(), s = spots[S.spot], r = beachRow(), risky = r.ok && F.verdict(d, s.id, profile, r, r.score).word === 'Look first', light = d.light, n = light.length, idx = light.map(h => D.hours.indexOf(h));
  const now = clockNow(S.day) ?? -1, {gone, w: cols, x: place} = hourScale(d), early = d.conf === 'low' ? ' early' : '';
  const face = idx.map(i => at(s.id, i)[0]), top = Math.max(0, ...face), metre = Math.min(28, 112 / top), high = tideLine(d);      // a metre is as tall on every day up to 4 m: small days look small
  const wind = idx.map(i => covered(at(s.id, i)) ? F.at(d, i, s.id, profile).wind : null);
  const row = (at, name, make) => `<span class="lab" style="--row:${at}">${name}</span>` + idx.map((i, k) => `<span class="c${k < gone ? ' past' : ''}" data-k="${k}" style="--row:${at};--c:${k + 1}">${make(i, k)}</span>`).join('');
  // Hours with the same surface are one stretch with one word. A single hour has room for it only between longer ones.
  const runs = [];
  wind.forEach((w, k) => { const last = runs.at(-1), old = k < gone, tone = old ? '' : w?.tone; if (last?.tone === tone) last.to++; else runs.push({tone, old, from: k, to: k + 1}); });
  const long = q => q ? q.to - q.from : 9, room = (q, k) => long(q) > (q.tone === 'danger' ? 3 : 1) || [runs[k - 1], runs[k + 1]].every(x => long(x) > (q.from && q.to < n ? 2 : 3)) && q.tone !== 'danger';
  const steps = Array.from({length: 4 * n + 1}, (_, k) => k / 4), curve = 'M' + steps.map(x => `${place(light[0] - .5 + x)} ${high(light[0] - .5 + x)}`).join('L');
  const edge = now < light[0] ? 0 : Math.max(0, Math.min(100, place(now))), stops = `<stop offset="${edge}%" class="was"/><stop offset="${edge}%" class="will"/>`;
  const left = idx.slice(gone < n ? gone : 0).map(i => fit(s.id, i)), nil = left.every(x => x != null && x < .05), all0 = nil && idx.every(i => fit(s.id, i) < .05);      // ten times 0.0 says nothing
  $('hours').innerHTML = `<div class="hours${n > 11 ? ' long' : ''}${gone < n ? ' ahead' : ''}" style="--n:${n};--cols:${cols.map(x => `minmax(0,${x}fr)`).join(' ')};--crest:${Math.round(top * metre)}px">
    ${r.ok && !risky ? `<span class="best t${tier(r.score)}" style="--from:${light.indexOf(r.from) + 1};--to:${light.indexOf(r.to - 1) + 2}">Best</span>` : ''}
    ${idx.map((i, k) => `<span class="c hh${k < gone ? ' past' : ''}" data-k="${k}" style="--row:4;--c:${k + 1}">${p2(light[k])}</span>`).join('')}
    ${nil ? `<span class="lab" style="--row:6">Score</span><span class="nil" style="--from:${all0 || gone === n ? 1 : gone + 1};--to:${n + 1}">${all0 ? '0 all day' : '0 until dark'}</span>` : row(6, 'Score', i => { const x = fit(s.id, i); return x == null ? '–' : `<span class="score tiny t${tier(x)}${early}"><span>${x.toFixed(1).replace(/\..*/, '<span class="dec">$&</span>')}</span></span>`; })}
    ${row(8, 'Waves, m', (i, k) => face[k] == null ? '–' : `<span class="bar" style="--v:${Math.round(face[k] * metre)}px">${face[k].toFixed(1)}</span>`)}
    ${row(10, 'Wind, km/h', i => { const w = at(s.id, i); return w[1] == null ? '–' : `<span class="wd"><span style="rotate:${(w[3] ?? 0) + 180}deg">${icon('arrow-up', 18)}</span>${w[1]}</span>`; })}
    ${runs.map((q, k) => `<span class="run ${q.old ? 'past' : q.tone || ''}${long(q) > 1 ? '' : !q.from ? ' l' : q.to === n ? ' r' : ''}" style="--from:${q.from + 1};--to:${q.to + 1}">${!q.tone || !room(q, k) ? '' : long(q) > 2 ? SURFACE[q.tone] : q.tone === 'good' ? '' : SURFACE[q.tone].split(' ')[0]}</span>`).join('')}
    <span class="lab" style="--row:13">Tide</span><div class="tide"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><linearGradient id="tideInk" gradientUnits="userSpaceOnUse" x2="100">${stops}</linearGradient><path d="${curve}V100H0Z"/><path class="ln" d="${curve}"/></svg>
      ${d.tides.map(([t]) => +t.slice(0, 2) + t.slice(3) / 60).filter(t => t > light[0] - .5 && t < light[0] + n - .5).map(t => `<i class="turn${t < now ? ' past' : ''}" style="left:${place(t)}%;top:${high(t)}%"></i>`).join('')}<i class="at"></i></div>
    ${idx.map((i, k) => `<button class="h" style="--c:${k + 1}" data-h="${i}" aria-label="${p2(light[k])}:00, ${[fit(s.id, i) == null ? 'no data' : fit(s.id, i).toFixed(1) + ' out of 10', face[k] != null && 'waves ' + metres(face[k]), wind[k]?.value.toLowerCase()].filter(Boolean).join(', ')}"></button>`).join('')}
    <p class="tides">${tideMarks(d, light)}</p></div>`;
}
function drawMap() {
  const s = spots[S.spot], opts = {D, survey, map: D.maps?.[s.id], spot: s, day: dayAt(s.id, S.hour), hour: S.hour, level: profile.level, score: fit(s.id, S.hour), stop: F.at(day(), S.hour, s.id, profile).stop, good: !!beachRow()?.ok};
  if (chart) chart.update(opts); else chart = beachMap($('beachmap'), opts);
  drawKeys();
}
function drawKeys() {
  if (!chart) return;
  const legend = typeof chart.legend === 'function' ? chart.legend() : chart.legend;
  if (!legend.some(k => k.key === S.mark)) S.mark = null;
  chart.highlight?.(S.mark);
  // A way out is often where the water runs out: a help on the way out, a trap on the way in.
  const flow = day().current?.[S.spot]?.[S.hour], rip = k => k.side && k.kind === 'out' && flow?.[2] >= 1 && String(flow[3]).includes(k.side) ? ' Never come back in here: the current runs out to sea.' : '';
  // The car park stands under "Before you surf", the current beside the other facts: here only what tells you where to go. Two zones with one name share a line.
  const rows = legend.filter(k => !['park', 'current', ...(profile.level === 'beginner' ? [] : ['later'])].includes(k.kind) && !(k.kind === 'avoid' && legend.find(x => x.title === k.title) !== k));
  const peaks = rows.filter(k => k.kind === 'peak'), allMine = peaks.every(k => k.fit === 'For you');      // says something only when it tells one peak from another
  // A peak that is not for you is only a name until it is tapped, unless its text warns of something.
  $('keys').innerHTML = rows.map(k => {
    const text = k.kind === 'peak' && k.quiet && k.key !== S.mark && !/rock|reef|rip|current|shallow|cliff/i.test(k.text) ? '' : k.kind === 'avoid' ? legend.filter(x => x.title === k.title).map(x => x.text).join(' ') : k.text + rip(k), look = [k.key === S.mark && 'on', k.quiet && 'dim', k.fit === 'For you' && 'you', k.tone === 'danger' && 'warn'].filter(Boolean).join(' ');
    return `<li class="${look}"><button data-key="${esc(k.key)}" aria-pressed="${k.key === S.mark}">${k.mark}<span><b>${esc(k.title)}</b>${k.fit && !(k.fit === 'For you' && allMine) ? `<em>${k.fit}</em>` : ''}${text ? `<small>${say(text)}</small>` : ''}</span></button></li>`;
  }).join('');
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
  const s = spots[S.spot], w = s.watched, today = own && w?.date === todayIso() && day().d === w.date, then = today && day().h[S.spot][D.hours.indexOf(+w.time.slice(0, 2))]?.[0];
  const seen = today ? [w.face_m != null && metres(w.face_m), w.people != null && w.people + (w.people === 1 ? ' person' : ' people')].filter(Boolean).join(', ') : '';
  const player = CAN_STREAM && (c.embed || !c.live), beachcam = c.video?.includes('beachcam.meo.pt');
  clearInterval(camTimer);
  if (c.refresh && player && !c.embed) camTimer = setInterval(() => { const f = $('camframe'); if (f && !document.hidden) f.src = c.url; }, c.refresh * 6e4);
  return {view: (player ? `<iframe id="camframe" loading="lazy" src="${esc(c.url)}" title="${esc(c.place)}: ${esc(c.shows)}" allow="autoplay; fullscreen"></iframe>` : '') +
      (c.video && !(c.embed && CAN_STREAM) ? `<a class="play" href="${esc(c.video)}" target="_blank" rel="noopener">${icon('play', 20)}Watch live${c.nearby ? ': ' + esc(c.label) : ''}</a>` : !player ? `<a class="play" href="${esc(c.page)}" target="_blank" rel="noopener">${icon('external', 20)}Open the webcam</a>` : ''),
    words: (seen ? `<b>${units(say(seen))}</b>` : '') + `<span>${[seen ? `Seen today at ${w.time}${then && w.face_m != null ? `, forecast ${metres(then)}` : ''}` : !own && c.place, beachcam && 'Video: MEO Beachcam'].filter(Boolean).map(say).join('</span><span>')}</span>`};
}
function drawCam() {
  const s = spots[S.spot], own = s.cams.filter(c => !c.nearby), near = s.cams.filter(c => c.nearby), all = [...own, ...near];
  if (!all.length) return;
  const name = c => c.nearby ? (near.length > 1 ? c.label : own.length ? 'Nearby' : 'Webcam nearby') : own.length > 1 ? c.label : 'Webcam';
  const k = Math.min(S.side || 0, all.length - 1), c = camera(all[k], !all[k].nearby);
  $('camPanel').innerHTML = `<div class="view">${c.view}</div><div class="mbar">${all.length > 1 ? `<div class="seg" role="group" aria-label="Webcam">${all.map((x, i) => `<button data-side="${i}" aria-pressed="${i === k}">${icon('camera', 18)}${esc(name(x))}</button>`).join('')}</div>` : ''}<p class="soft">${c.words}</p></div>`;
}
function drawTable() {
  const box = $('table');
  if (!box) return;
  const d = day(), s = spots[S.spot], idx = d.light.map(h => D.hours.indexOf(h)), h = d.h[s.id];
  const now = clockNow(S.day) ?? -1, kind = i => [i === S.hour && 'sel', D.hours[i] + 1 <= now && 'past'].filter(Boolean).join(' ');
  const groups = [[['Your score', i => fit(s.id, i)?.toFixed(1)]],
    [['Wave size, m', i => h[i][0]?.toFixed(1)], ['Seconds between waves', i => h[i][5] ? Math.round(h[i][5]) : null], ['Minutes between sets', i => { const x = d.rhythm?.[s.id][i]; return x && Math.round(x[0]); }], ['Wave energy, kJ/m²', i => d.energy[s.id][i]?.toFixed(2)]],
    [['Wind, km/h', i => h[i][1]], ['Gusts, km/h', i => h[i][2]], ['Wind from', i => h[i][3] == null ? null : comp(h[i][3])]],
    [['Tide, m', i => (.95 * d.sea[i] + 2.38).toFixed(1)], ['Swell far out, m', i => d.swell[i]?.[0]?.toFixed(1)], ['Swell far out, seconds', i => d.swell[i]?.[1] && Math.round(d.swell[i][1])], ['Swell from', i => d.swell[i]?.[2] == null ? null : comp(d.swell[i][2])]],
    [['Current', i => d.current && ['weak', 'medium', 'strong', 'danger'][d.current[s.id][i]?.[2]]], ['Surfers in the water', i => { const c = d.crowd?.[s.id][i]; return c && `${c[1]}–${c[2]}`; }], ['Air, °C', i => d.air[i]]]];
  box.innerHTML = `<table style="--n:${idx.length}"><thead><tr><th>Hour</th>${idx.map(i => `<th scope="col" class="${kind(i)}">${p2(D.hours[i])}</th>`).join('')}</tr></thead>${groups.map(rows => `<tbody>${rows.map(([t, get]) => `<tr><th scope="row">${t}</th>${idx.map(i => `<td class="${kind(i)}">${get(i) ?? '–'}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')}</table>`;
  showHour();
}
// On a phone the table is wider than the screen: it opens at the chosen hour.
function showHour() {
  const box = $('table'), cell = box?.querySelector('th.sel');
  if (cell) box.scrollLeft = cell.offsetLeft - box.querySelector('th').offsetWidth - cell.offsetWidth;
}
const fold = (id, title, hint, body) => `<details class="fold" id="f-${id}"${S.open.has(id) ? ' open' : ''}><summary><span>${title}</span><small>${hint}</small><span class="chev">${icon('chevron-down', 20)}</span></summary><div>${body}</div></details>`;
function drawMore() {
  const s = spots[S.spot], d = day(), m = s.more || {}, noon = middle(12, 12), sw = d.swell[noon], change = d.sizeChange?.[s.id] ?? 0;
  const seen = [...D.diary].filter(o => o.spot === s.id).reverse();
  const kv = list => `<dl class="kv">${list.filter(x => x[1] != null && x[1] !== '').map(([k, v]) => `<div><dt>${k}</dt><dd>${units(say(v))}</dd></div>`).join('')}</dl>`;
  $('more').innerHTML = fold('guide', 'Beach guide', '', `<p>${say(s.good)} ${say(s.tip)}</p><div class="guide">${m.peaks?.length ? `<section><h3>Where waves break</h3><ul>${m.peaks.map(x => `<li>${say(x)}</li>`).join('')}</ul></section>` : ''}
      ${[['How to tell if it is good', profile.level !== 'beginner' && m.plan_b], ['Where to look from', m.check?.replace(/ ?No cam[^.]*\./, '').replace(/ ?\(?-?\d+\.\d{3,}, ?-?\d+\.\d{3,}\)?/g, '')], ['Sand', m.sand], ['Getting there', m.access], ['Crowd', m.crowd]].filter(x => x[1]).map(([t, x]) => `<section><h3>${t}</h3><p>${say(x)}</p></section>`).join('')}</div>`) +
    fold('sea', 'Swell, tide and weather', '', kv([['Swell far out, noon', sw?.[0] == null ? null : `${metres(sw[0])}${sw[1] == null ? '' : `, every ${Math.round(sw[1])} s`}${sw[2] == null ? '' : ', from the ' + F.compass(sw[2])}`],
      ['Tides', d.tides.map(([t, z, k]) => `${k === 'high' ? 'High' : 'Low'} ${t}`).join(', ')], ['Between low and high tide', d.tide_range && `${d.tide_range[0]} m, ${{spring: 'more than usual', neap: 'less than usual', average: 'as usual'}[d.tide_range[1]] || d.tide_range[1]}`], ['Sunrise and sunset', `${d.sun[0]} and ${d.sun[1]}`],
      ['Water', d.water == null ? null : d.water + ' °C'], ['Air at noon', d.air[noon] == null ? null : d.air[noon] + ' °C'], ['Rain', d.rain + ' mm'], ['Different forecasts', {high: 'Agree', medium: 'Mostly agree', low: 'Still unsure'}[d.conf]], [seen.length ? 'After reports' : 'Adjusted from nearby beaches', Math.abs(change) >= 5 ? `We made the waves ${Math.abs(change) >= 20 ? 'much' : 'a little'} ${change > 0 ? 'bigger' : 'smaller'}` : null]])) +
    fold('seen', 'Surf reports', seen.length ? seen.length + (seen.length === 1 ? ' report' : ' reports') : 'no reports yet', seen.length ? `<ul class="plain">${seen.slice(0, 3).map(sighting).join('')}</ul><p><a href="#/log">All reports, and how good the forecast was</a></p>` : '<p>Nobody has reported from this beach yet, so its wave sizes are less certain.</p>');
  drawTable();
}
$('beach').addEventListener('toggle', e => { const id = e.target.id?.slice(2); if (e.target.classList.contains('fold')) S.open[e.target.open ? 'add' : 'delete'](id); if (id === 'hours') showHour(); }, true);
$('beach').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.h != null) pickHour(+b.dataset.h);
  else if (b.dataset.step) { const light = day().light.map(h => D.hours.indexOf(h)); hold(() => setHour(light[light.indexOf(S.hour) + +b.dataset.step])); }
  else if (b.dataset.key) pinMark(b.dataset.key, 'map');
  else if (b.dataset.side != null) { S.side = +b.dataset.side; drawCam(); $('camPanel').querySelector(`[data-side="${S.side}"]`)?.focus({preventScroll: true}); }
  else if ('checks' in b.dataset) { const h = $('checksPanel').firstChild; h.tabIndex = -1; $('checksPanel').scrollIntoView({block: 'start'}); h.focus({preventScroll: true}); }
};
// On the wave: the next set, and the picture itself opens in full.
$('hero').onclick = e => {
  const b = e.target.closest('button');
  if (b && 'set' in b.dataset) $('nextSet').click();
  else if (S.view === 'beach' && (b ? 'full' in b.dataset : e.target.matches('.over,#answer'))) openScene(false);
};
$('share').onclick = () => share($('share'));
// The table of hours must not move while a warning above it comes or goes.
const pickHour = h => hold(() => setHour(h), () => $('hoursPanel'));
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
$('back').addEventListener('click', e => {
  if (e.ctrlKey || e.metaKey || e.shiftKey || history.state?.from !== address('')) return;
  e.preventDefault(); history.back();
});
async function share(b) {
  const s = spots[S.spot], q = new URLSearchParams({d: day().d, h: D.hours[S.hour]});
  const url = location.href.split('#')[0] + '#/' + s.id + '?' + q;
  const text = `${s.name}, ${relDay(day().d)} ${p2(D.hours[S.hour])}:00`;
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
// The notes are written for the model too. A surfer gets the waves, the ride and the people: how it was measured is left out, and what the counts say better.
const METHOD = /\b(model|forecast|reader|camera|horizon|plus or minus|measured|corrected|noted|pictures?|video|scale|unclear|by eye|time not given|placed|table|one look|counted|narrow view|against the sun|the people count)\b|^(closed|open) \d/i;
const COUNTS = /,? ?(about )?(half the waves open, half closing|\d+ of \d+ (clear )?waves (open|closed)( out)?|\d+ closed( out)?|\d+ in(?= *$)|(waves )?mostly closing( about \d+ m out)?|(about )?\d+ people out|two people out|almost nobody out|nobody in)(?=[,.]| *$)/gi;
function seenAs(o) {
  const all = o.notes || '', plain = s => s.replace(/ ?\([^)]*\)/g, '').split(/(?<=\.) +/).filter(x => x && !METHOD.test(x)), cut = s => cap(s.replace(/^[,: ]+|[,: ]+$/g, ''));
  const cap = s => s && s[0].toUpperCase() + s.slice(1), people = o.crowd == null ? '' : o.crowd ? `${o.crowd} ${o.crowd === 1 ? 'person' : 'people'} in the water.` : 'Nobody in the water.';
  if (o.source !== 'cam') { const said = plain(all).join(' '); return [said, /\bcrowd/i.test(said) ? '' : people].filter(Boolean).join(' '); }
  const main = all.match(/main sets (\d+) closed, (\d+) open/i), [closed, open] = main ? main.slice(1).map(Number) : [o.waves_closed, o.waves_open], n = closed + open;
  const side = all.match(/(\d+) lefts?, (\d+) rights?/), L = side && +side[1], share = side && Math.max(L, side[2]) / (L + +side[2]), ride = all.match(/\bride[^.]*?(\d+) to (\d+) s\b/);
  const way = side && share >= .65 ? `${share === 1 ? 'All' : share >= .85 ? 'Almost all' : 'Mostly'} ${L > side[2] ? 'lefts' : 'rights'}` : '', rides = ride ? `rides of ${ride[1]} to ${ride[2]} seconds` : '';
  let short = (o.short || '').replace(/^seen live \d\d:\d\d to \d\d:\d\d/i, '').replace(/ (at|near) (\d\d:\d\d|low tide)/g, '').replace(/\d+ of \d+ waves closed, both main sets/, 'both main sets closed').replace(/\.$/, '');
  if (n || people) short = short.replace(COUNTS, '');
  if (way) short = short.replace(/,? ?mostly (lefts|rights)/, '');
  return [cut(short), n >= 3 ? `${open} of ${n} ${main ? 'main sets' : 'waves'} stayed open` : '', cut([way, rides].filter(Boolean).join(', ')), !short && !n ? plain(all).join(' ').replace(/\.$/, '') : '', people.slice(0, -1)].filter(Boolean).join('. ').replace(/([^.])$/, '$1.');
}
function sighting(o) {
  const top = 4, how = o.surfed ? 'surfed' : o.source === 'cam' ? 'webcam' : o.source === 'video' ? 'video' : 'seen', text = seenAs(o);
  return `<li class="obs"><span><b>${dayName(o.date, {weekday: 'short', day: 'numeric', month: 'short'})}, ${esc(o.from)}</b> <span class="soft">${how}${o.by && o.source !== 'cam' ? ' by&nbsp;' + esc(o.by) : ''}${Object.entries(o.ratings || {}).map(([l, n]) => `, ${n} of 5 stars for ${l === 'advanced' ? 'advanced surfers' : l + 's'}`).join('')}</span></span>
    ${text ? `<p>${say(text)}</p>` : ''}${o.face_m == null ? '' : `<div class="cmp"><span>Seen</span><i style="width:${Math.min(100, o.face_m / top * 100)}%"></i><span>${o.face_m < .25 ? 'flat' : metres(o.face_m)}</span>${o.said == null ? '' : `<span>Forecast</span><i class="f" style="width:${Math.min(100, o.said / top * 100)}%"></i><span>${metres(o.said)}</span>`}</div>`}</li>`;
}
// The accuracy page has one line for a beach and a day: what we said, what came. The single reports open with a tap.
const range = list => { const x = list.filter(v => v != null).sort((a, b) => a - b), lo = x[0]?.toFixed(1), hi = x.at(-1)?.toFixed(1); return !x.length ? '–' : x.at(-1) < .25 ? 'flat' : units(say(lo === hi ? lo + ' m' : `${lo}–${hi} m`)); };
function looked(list) {
  const how = (o, name) => `${esc(o.from)}, ${o.surfed ? 'surfed' : o.source === 'cam' ? 'webcam' : o.source === 'video' ? 'video' : 'seen'}${name && o.by && o.source !== 'cam' ? ' by ' + esc(o.by) : ''}`;
  const stars = o => Object.entries(o.ratings || {}).map(([l, n]) => ` ${n} of 5 stars for ${l === 'advanced' ? 'advanced surfers' : l + 's'}.`).join('');
  return `<li><details class="look"><summary><span class="nm">${esc(spots[list[0].spot].name)}<small>${list.length > 1 ? list.length + ' reports' : how(list[0])}</small></span><span class="said">${range(list.map(o => o.said))}</span><span class="came">${range(list.map(o => o.face_m))}</span>${icon('chevron-down', 20)}</summary>
    <ul>${list.map(o => `<li><b>${how(o, true)}${o.face_m == null ? '' : ', ' + (o.face_m < .25 ? 'flat' : say(metres(o.face_m)))}</b><br>${say(seenAs(o) + stars(o))}</li>`).join('')}</ul></details></li>`;
}
function drawLog() {
  const L = [...D.diary].reverse(), q = D.score, dates = [...new Set(L.map(o => o.date))], show = S.all ? dates : dates.slice(0, 2);
  // What people measured at the beach counts most, webcams stand below it.
  const all = [q.blind ? [q.blind_miss, q.blind, 'check at the beach', 'checks at the beach'] : [q.miss, q.checks, 'report from the beach', 'reports from the beach'], [q.cam_miss, q.cam_sized, 'look at a webcam', 'looks at webcams']].filter(x => x[1]);
  const sized = o => o.face_m != null, over = ([, n, one, many]) => n + ' ' + (n === 1 ? one : many);
  $('log').innerHTML = `<header><a class="back" href="#/">${icon('chevron-left', 20)}Forecast</a></header>
    <div class="cols"><section class="miss"><h1>Forecast accuracy</h1>${all.length ? `<p class="off"><b>${units(say(metres(all[0][0])))}</b> off</p><p>Average miss on the wave size, from ${over(all[0])}.${all[1] ? ` From ${over(all[1])} it was ${say(metres(all[1][0]))}.` : ''}</p>
      ${!q.blind || q.cam_sized ? `<p class="soft">${[!q.blind && 'We compared the reports with the forecast afterwards', q.cam_sized && 'some webcam readers knew our forecast'].filter(Boolean).join(', and ').replace(/^s/, 'S')}, so real forecasts can be less good.</p>` : ''}` : '<p>No reports yet.</p>'}
      <p class="soft">Every report corrects the forecast for its beach and the ones nearby.</p></section>
    ${L.length ? `<div class="looks">${show.map(date => { const by = Object.groupBy(L.filter(o => o.date === date), o => o.spot);
      return `<section><header><h2>${relDay(date)}</h2><span>Forecast</span><span>Seen</span></header><ul>${Object.values(by).sort((a, b) => b.some(sized) - a.some(sized)).map(looked).join('')}</ul></section>`; }).join('')}
      ${show.length < dates.length ? `<button class="more" data-all>Show earlier days${icon('chevron-down', 20)}</button>` : ''}</div>` : ''}</div>${sources()}`;
}
$('log').onclick = e => {
  if (!e.target.closest('[data-all]')) return;
  S.all = true; drawLog();
  const next = $('log').querySelectorAll('.looks h2')[2]; next.tabIndex = -1; next.focus({preventScroll: true});
};
// One quiet line (Florian, 29 Dec 2026). It leads to the accuracy page, where the sources stand.
const made = () => new Date(D.fetched || D.built).toLocaleString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
function drawFoot() { $('foot').innerHTML = `<a href="#/log">Forecast from ${made()}</a>`; }
// What others may ask us to name, and what did not load this time.
const sources = () => `<p class="soft from">${D.stale ? `<b>Not updated this time: ${esc(Object.keys(D.stale).join(', '))}.</b> ` : ''}${day()?.warnings == null ? 'Official sea warnings not loaded: <a href="https://www.ipma.pt" target="_blank" rel="noopener">ipma.pt</a>. ' : ''}Waves and wind: Météo-France, DWD, ECMWF and NOAA via <a href="https://open-meteo.com/">Open-Meteo</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), recalculated for each beach. Satellite view contains modified Copernicus Sentinel data 2025, and paddle-out lines and sandbanks modified Copernicus Sentinel data 2022–2026. Local land imagery cropped, resampled, masked, compressed and shaded from <a href="https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d">Ortofotos 2025</a>. Fonte: Direção-Geral do Território (DGT), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Beach terrain adapted from 2011 DGT and APA coastal LiDAR via IHPT and EMODnet (590_HR_Lidar_Sul and Algarve) and EMODnet DTM 2024, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Gaps include Copernicus DEM GLO-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the EU and ESA. Not for navigation. Regional terrain via <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen</a>, produced using Copernicus data and information funded by the European Union (EU-DEM). Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.</p>`;

// ---------- 4. the 3D scene: behind the call on the start page and on every beach, or full screen ----------
let updateOcean, sea, sceneOpen = false;
function loadSea() {
  return sea ??= import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js')
    .then(three => { updateOcean = oceanScene(three, $('ocean'), () => { sceneOpen = true; $('scene').classList.remove('wait'); drawScene(); }); $('ocean').hidden = false; drawScene(); })      // it fades in once its first picture is complete
    .catch(() => { sea = null; $('ocean').hidden = true; $('status').hidden = false; $('status').textContent = 'The 3D view can’t load right now. Everything else works.'; });      // the next beach tries again
}
// Slow work waits while the camera is on its way.
const whenCalm = run => updateOcean?.flying?.() ? setTimeout(whenCalm, 150, run) : run();
function placeScene(mode) {
  const box = $('scene');
  S.mode = mode;
  for (const id of ['top', 'days', 'main', 'foot']) $(id).inert = mode === 'full';
  box.hidden = !mode;
  $('ocean').tabIndex = mode === 'still' ? -1 : 0;
  if (mode === 'still' && THRIFTY && !updateOcean) mode = S.mode = null, box.hidden = true;      // saves data: the 3D view comes with a tap on fullscreen
  if (!mode) { if (box.parentNode !== document.body) document.body.append(box); return; }
  box.className = mode + (sceneOpen ? '' : ' wait');
  if (!sceneOpen) $('status').textContent = S.overview ? 'Loading the coast…' : 'Loading the beach…';
  const home = mode === 'still' ? $('wave') : document.body;
  if (box.parentNode !== home) home.prepend(box);
  if (mode === 'still') S.overview = false;
  loadSea();
  if (!swift) drawScene();
}
function openScene(overview) {
  S.shown = S.spot;
  S.opener = document.activeElement;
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
  else if (S.view === 'beach') {
    const destination = S.spot;
    // The route compares the destination with the page under the scene.
    S.spot = S.shown;
    S.overview = false;
    go(moved ? address(destination, {h: D.hours[S.hour]}) : atHour(), !moved);
  }
}
$('closeScene').innerHTML = icon('close', 22);
$('closeScene').onclick = () => history.back();
addEventListener('popstate', () => { if (S.mode === 'full') { closeScene(); (S.opener?.isConnected ? S.opener : $('main')).focus({preventScroll: true}); } });
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented) return; if (S.mode === 'full') history.back(); else if (S.view === 'beach') $('back').click(); });
// Called by the scene: a marker was tapped, or the camera flew into a beach or back out.
function selectBeach(id) {
  S.overview = false; S.spot = id;
  drawScene();
}
function showRegion() { S.overview = true; drawScene(); }
$('sceneForecast').onclick = () => {
  // On a beach the close handler already follows the selected hour and spot.
  if (S.view === 'beach') history.back();
  else go(address(S.spot, {h: D.hours[S.hour]}), true);
};
// The day as a line to drag along, in the small view and in fullscreen: one piece per light hour, in the colour of its score.
let sliding = 0;
document.addEventListener('input', e => {
  if (!e.target.closest('.slide')) return;
  clearTimeout(sliding); sliding = setTimeout(() => { sliding = 0; }, 250);
  setHour(+e.target.value);
});
function drawSlide(box) {
  const idx = day().light.map(h => D.hours.indexOf(h)), key = [S.day, S.spot, idx].join();
  if (box.dataset.key !== key || !box.firstChild) {
    box.dataset.key = key; box.style.setProperty('--n', idx.length);
    box.innerHTML = `${strip(S.spot)}<span class="hrs" aria-hidden="true">${idx.map(i => `<i>${p2(D.hours[i])}</i>`).join('')}</span><input type="range" min="${idx[0]}" max="${idx.at(-1)}" step="1" aria-label="Time">`;
  }
  const input = box.querySelector('input');
  input.value = S.hour; input.setAttribute('aria-valuetext', p2(D.hours[S.hour]) + ':00');
  box.querySelectorAll('.hrs i').forEach((x, k) => x.classList.toggle('on', idx[k] === S.hour));
}
// Ambient light: the water at the lower edge of the picture shines on into the page. Called by the scene about once a second.
function castLight(canvas, horizon, turn, half) {
  if (!S.mode || S.overview) return;
  // The canvas is taller than its frame on the page: the lower edge that is seen lies higher up.
  const seen = Math.min(1, (S.mode === 'full' ? canvas : $('hero')).offsetHeight / canvas.offsetHeight), root = document.documentElement.style;
  // On the page the light waits until the camera stands: it fades in where it belongs and never travels over the picture.
  const line = Math.max(-.4, Math.min(.9, horizon / seen)), still = Math.abs(line - S.line) < .004 && line > .12;
  S.line = line;
  if (S.mode === 'still') $('wave').toggleAttribute('data-lit', still);
  if (still || S.mode === 'full') root.setProperty('--horizon', (line * 100).toFixed(1) + '%');
  look = day().solar?.[S.spot]?.[S.hour]?.[0] - turn; view = half; sunSide();
  if (S.mode !== 'still' || $('glow').hidden) return;
  const g = $('glow'), c = g.getContext('2d'), h = canvas.height * seen;
  c.setTransform(1, 0, 0, -1, 0, g.height);                     // mirrored, so that it goes on where the picture ends
  c.drawImage(canvas, 0, h * .55, canvas.width, h * .45, 0, 0, g.width, g.height);
  g.classList.add('lit');
}
// The light of the hour, from the height of the sun the 3D view uses too: warm below 14 degrees, warmest on the horizon, half as much under clouds.
// Pages without a wave take the hour it is now.
function daylight() {
  const wave = !$('hero').hidden, d = wave ? day() : D.days[homeDay()], h = wave ? S.hour : Math.max(0, D.hours.indexOf(+localNow().slice(11, 13))), id = spots[S.spot] ? S.spot : D.spots[0].id;
  const [side, high] = d.solar?.[id]?.[h] ?? [], early = D.hours[h] < 13, grey = (d.sky?.[id]?.[h] ?? 0) > 2, warm = high == null ? 0 : Math.min(1, Math.max(0, (14 - high) / 12)) * (grey ? .8 : 1);
  const root = document.documentElement.style;
  root.setProperty('--warm', warm.toFixed(2));
  root.setProperty('--sun', early ? '#ffbe85' : '#ff8636');
  root.setProperty('--dusk', early ? '#f0a7a0' : '#d1547c');
  root.setProperty('--night', early ? '#2f62b5' : '#26348a');      // a morning is fresh and light, an evening deep
  root.setProperty('--water', early ? '#2b86ab' : '#3a559f');
  root.setProperty('--sky', grey ? '#2f6f9e' : '#1b6db3');
  if (S.lit !== id) { S.lit = id; look = null; }      // another beach: until the 3D view has told us, the camera looks a little to the right of straight out
  sunSide();
}
// The side of the picture where the sun stands. Outside the picture it only colours that side, and the sky opposite the sun stays soft.
let look = null, view = 15;
function sunSide() {
  const id = S.lit, side = day().solar?.[id]?.[S.hour]?.[0] ?? 180, off = ((side - (look ?? (spots[id]?.facing ?? 200) + 30)) % 360 + 540) % 360 - 180, root = document.documentElement.style;
  root.setProperty('--sunx', Math.round(Math.max(2, Math.min(98, 50 + 50 * off / view))) + '%');
  root.setProperty('--near', Math.max(.3, Math.min(1, 1.25 - Math.abs(off) / 110)).toFixed(2));
}
function drawScene() {
  daylight();
  if (!S.mode && S.view === 'beach') document.querySelectorAll('.slide').forEach(drawSlide);
  if (!S.mode) return;
  const s = spots[S.spot], h = at(s.id), d = day(), hour = p2(D.hours[S.hour]) + ':00';
  const power = covered(h) && F.at(d, S.hour, s.id, profile).power;
  const now = [['Time', hour], ...(covered(h) ? [['Waves', units(d.conf === 'low' && F.row(d, s.id, profile, {spot: s.id, from: D.hours[S.hour], to: D.hours[S.hour] + 1})?.size?.range || metres(h[0]))], ...(power?.value ? [['Power', power.value]] : [])] : [])];
  if ($('sceneNow')) $('sceneNow').innerHTML = stats(now);
  document.querySelectorAll(S.view === 'home' ? '#scene .slide' : '.slide').forEach(drawSlide);
  $('markers').hidden = !S.overview || S.mode === 'still';
  $('placeLabel').textContent = S.overview ? 'The coast' : s.name;
  $('sceneLabel').textContent = '';
  $('dateLabel').textContent = relDay(d.d, false);
  $('board').hidden = S.overview; $('scene').toggleAttribute('data-map', S.overview);
  $('sceneForecast').hidden = S.overview || S.view === 'beach' && S.spot === S.shown;      // closing does the same
  $('conditions').innerHTML = S.overview ? '' : stats([...now, ...(covered(h) ? [['Wind', units(h[1] + ' km/h')]] : [])]);
  if (!updateOcean) return;
  const missing = !S.overview && !covered(h), pending = !S.overview && !survey.beaches;
  $('status').hidden = !(missing || pending || !sceneOpen);
  if (missing || pending) $('status').textContent = missing ? 'No data for this hour' : 'Loading the beach…';
  $('play').hidden = S.overview || pending || missing;
  $('nextSet').hidden = $('play').hidden || !h[0];
  $('tools').querySelector('[data-set]')?.toggleAttribute('hidden', $('nextSet').hidden);
  $('ocean').style.visibility = missing ? 'hidden' : '';
  if (!missing && !pending) updateOcean(h, s);
}

function start() {
  document.head.append(Object.assign(document.createElement('style'), {textContent: beachMap.css || ''}));
  document.querySelector('.brand').innerHTML = icon('wave', 24) + esc(D.title);
  $('back').innerHTML = icon('chevron-left', 22) + '<span>All beaches</span>'; $('share').innerHTML = icon('share', 20) + '<span>Share</span>';
  profileChanged(); drawFoot(); route();
  addEventListener('hashchange', travel);
  document.addEventListener('touchstart', () => {}, {passive: true});      // Safari shows :active only on pages that listen for touches
  wideScreen.addEventListener('change', () => { if (S.mode !== 'full') draw(); });
  // The surveys of the beaches arrive after the call is on screen.
  document.addEventListener('DOMContentLoaded', () => {
    Object.assign(survey, JSON.parse($('survey').textContent));
    if (S.view === 'beach') drawMap();
    drawScene();
  }, {once: true});
  // A page left open over night: fresh numbers when it comes back.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - opened > 36e5 && S.mode !== 'full' && S.view !== 'who') location.reload(); });
}
