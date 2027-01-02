// The page: who is surfing, the forecast for them, one beach in full. The 3D scene (ocean.js) is a module of its own: loadSea() hands it what it needs.
const D = JSON.parse(document.getElementById('data').textContent);
// Behind the first unsure day no day is surer again
D.days.reduce((low, d) => { if (low) d.conf = 'low'; return d.conf === 'low'; }, false);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// Running text: a number keeps its unit, a range and a word with a hyphen stay whole, apostrophes are round
const tidy = s => String(s ?? '').replace(/(\p{L})'(?=\p{L})/gu, '$1\u2019').replace(/(\d) (?=(?:k?m|mm|min|minutes|s|seconds|h|hours?|times|people|surfers|waves|°C)\b)/g, '$1\u00a0').replace(/(\d) to (?=\d)/g, '$1\u00a0to\u00a0');
const say = s => esc(tidy(s)).replace(/[\p{L}\d:.]+(?:[-\u2013/][\p{L}\d:]+)+/gu, '<span class="nb">$&</span>');
const LEVELS = ['beginner', 'intermediate', 'advanced', 'expert'], NAME = {beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced', expert: 'Expert'};
const spots = Object.assign(Object.create(null), Object.fromEntries(D.spots.map(s => [s.id, s])));
const p2 = n => String(n).padStart(2, '0'), clockOf = t => +t.slice(0, 2) + t.slice(3, 5) / 60, capital = s => s && s[0].toUpperCase() + s.slice(1);
const units = html => html.replace(/(\d)[ \u00a0](km\/h|min|mm|kJ|°C|m|s)(?![\w/])/g, '$1\u00a0<i class="u">$2</i>');
const metres = x => x == null ? 'No data' : x.toFixed(1) + ' m';
const stats = list => list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
const tier = s => s >= 7.5 ? 4 : s >= 5.5 ? 3 : s >= 3.5 ? 2 : s >= 1.5 ? 1 : 0;
const COMP = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], comp = d => COMP[Math.round(d / 45) % 8];
const dayName = (iso, o) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', o);
// Wall-clock time in Portugal, also for a visitor abroad
const lisbon = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'medium'});
// Formatting a time zone is slow and a page asks hundreds of times: the same second gets the same text
let second = 0, nowText = '';
const localNow = () => {
  const s = Math.floor(Date.now() / 1000);
  if (s !== second) { second = s; nowText = lisbon.format(new Date()).replace(' ', 'T'); }
  return nowText;
};
const opened = Date.now();

const S = {view: '', overview: true, next: null, level: 'advanced', day: 0, hour: 3, spot: D.spots[0].id, cam: null, rest: false, open: new Set(), why: new Set(), mode: null, mark: null, mapHour: null, pin: null, pick: null, timed: false};
const day = () => D.days[S.day], hourNo = h => D.hours.indexOf(h), lightHours = () => day().light.map(hourNo);
const focusOn = el => el?.focus({preventScroll: true}), newTab = e => e.ctrlKey || e.metaKey || e.shiftKey, lowDay = text => text.replace(/^(To|Yes)/, x => x.toLowerCase());
const at = (id, h = S.hour) => day().h[id][h];
const covered = row => row[0] != null && row[1] != null;
const wideScreen = matchMedia('(min-width:1024px)');

const OPTIONS = {level: LEVELS, stance: ['regular', 'goofy'], board: ['foam', 'longboard', 'hybrid', 'fish', 'shortboard'], paddle: ['building', 'normal', 'strong']};
const MOST = 8;
// Everybody who surfs, me first. The page speaks to one of them (profile); only the plan of the start page is for all
function readCrew() {
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const clean = p => {
    const q = Object.fromEntries(Object.entries(OPTIONS).filter(([key, choices]) => choices.includes(p?.[key])).map(([key]) => [key, p[key]]));
    if (typeof p?.name === 'string' && p.name.trim()) q.name = p.name.trim().slice(0, 16);
    return q;
  };
  const me = clean(read('surf-profile')), saved = read('surf-group'), all = (Array.isArray(saved) ? saved : []).slice(0, MOST).map(clean).filter(p => p.level);
  if (me.level) all[0] = {...me, ...(me.name || all[0]?.name ? {name: me.name || all[0].name} : {})};
  if (!all.length) try { const level = localStorage.getItem('surf-level'); if (LEVELS.includes(level)) all.push({level}); } catch {}
  return all.length ? all : [{}];
}
const crew = readCrew();
let profile = crew[0];
const crowd = () => crew.filter(p => p.level);
const group = () => crowd().length > 1;
const called = p => p.name || (p === crew[0] ? 'You' : 'Friend ' + crew.indexOf(p));
const faceIn = (p, x) => face(p).replace('class="face"', `class="face t${tier(x)}"`);
const face = p => { const n = p.name, same = n && crowd().some(x => x !== p && x.name?.[0].toUpperCase() === n[0].toUpperCase()); return `<i class="face" title="${esc(called(p))}">${n ? esc(n[0].toUpperCase() + (same ? n.slice(1, 2) : '')) : p === crew[0] ? icon('user', 16) : crew.indexOf(p)}</i>`; };
const memo = new Map();
const once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
function profileChanged() {
  memo.clear();
  if (profile.level) S.level = profile.level;
  try {
    if (crew[0].level) localStorage.setItem('surf-profile', JSON.stringify(crew[0]));
    if (crew[0].level && group()) localStorage.setItem('surf-group', JSON.stringify(crowd())); else localStorage.removeItem('surf-group');
  } catch {}
}
function speakTo(p) { if (p === profile || !p?.level) return; profile = p; profileChanged(); }

const R = recommend(D), F = surfFacts(D);
const wallClock = i => { const t = localNow(); return D.days[i].d === t.slice(0, 10) ? clockOf(t.slice(11)) : undefined; };
// Today counts from now. A finished day has no clock: it is shown whole, to compare
const finished = i => i < homeDay(), clockNow = i => finished(i) ? undefined : wallClock(i), nowHour = () => clockNow(S.day) ?? -1;
// Somebody who can't ride every peak yet needs one that suits: the peaks on the map say so
const peakless = (id, who = profile) => { const p = D.maps?.[id]?.peaks; return who.level === 'intermediate' && !!p?.length && p.every(x => x.lv > 1); };
const risky = (d, r, who = profile) => { const f = facts(d, r.spot, who, r); return f?.current?.tone === 'danger' || f?.wind?.tone === 'danger'; };
// A page opens on the hour it is now inside a session, else on its best one
const openOf = (i, r, who) => { const now = Math.floor(clockNow(i) ?? -1); return now >= r.from && now < r.to ? hourNo(now) : bestHour(D.days[i], r, who); };
// The highest score first, but never above a dangerous current or wind
const rankFor = (who, i = S.day) => once('rank' + i + '|' + crew.indexOf(who), () => R.rank([who], D.days[i], clockNow(i)).map(r => r.from == null ? r : sheltered(i, r, who)).map(r => r.from == null ? r : {...r, open: openOf(i, r, who)})
  .map(r => ({...r, ok: r.ok && !peakless(r.spot, who), risk: r.ok && risky(D.days[i], r, who)}))
  .sort((a, b) => b.ok - a.ok || a.risk - b.risk || (b.score ?? -1) - (a.score ?? -1) || b.value - a.value));
const ranking = (i = S.day) => rankFor(profile, i);
// Hours that are out for a beginner: a dangerous current (pull), wind out to sea (blown), on an unsure day waves that could get too big (swell)
const tooMuch = (d, id, n) => { const m = D.maps?.[id]?.max?.[0]; return d.conf === 'low' && m != null && (d.range?.[id]?.[n]?.[1] ?? d.h[id][n][0] * D.at_beach[1]) > m; };
const outFor = (d, id, h, who) => { const n = hourNo(h); return who.level !== 'beginner' ? '' : F.at(d, n, id, who).wind?.tone === 'danger' ? 'blown' : tooMuch(d, id, n) ? 'swell' : ''; };
// Two of the same person are a group: then the ranking looks for the best run without the hours that are out
const cleaner = (who, i) => once('clean' + i + '|' + crew.indexOf(who), () => new Map(R.rank([who, who], D.days[i], clockNow(i), barred(i)).map(r => [r.spot, r])));
function sheltered(i, r, who) {
  if (!r.ok || who.level !== 'beginner') return r;
  const d = D.days[i], why = {};
  for (let h = r.from; h < r.to; h++) { const x = outFor(d, r.spot, h, who) || F.danger(d, hourNo(h), r.spot, who) && 'pull'; if (x) why[x] = true; }
  if (!Object.keys(why).length) return r;
  const c = cleaner(who, i).get(r.spot);
  return c?.ok ? {...r, score: c.scores[0], from: c.from, to: c.to, until: c.until} : {...r, ok: false, ...why};
}
const facts = (d, id, who, r) => F.row(d, id, who, r?.from != null && r.open == null ? {...r, open: bestHour(d, {...r, spot: id}, who)} : r);
function bestHour(d, r, who = profile) {
  const start = Math.min(r.to - 1, Math.max(r.from, Math.floor(clockNow(D.days.indexOf(d)) ?? 0))), value = i => R.score(who, d, r.spot, D.hours[i])?.score ?? -1;
  let best = Math.max(middle(r.from, r.to), hourNo(start));
  for (let h = start; h < r.to; h++) { const i = hourNo(h); if (i >= 0 && value(i) > value(best)) best = i; }
  return best;
}
// Hours that are out for this person whatever the score says. Asked thousands of times, so kept per level
const barred = i => (who, id, hour) => once(`bar${i}|${hour}|${id}|${who.level}`, () => !spots[id].levels.includes(who.level) || peakless(id, who) || F.danger(D.days[i], hourNo(hour), id, who) || !!outFor(D.days[i], id, hour, who));
// Every beach for all of them, those that suit most people first. scores and good stand in the order of crowd()
const shared = (i = S.day) => once('all' + i, () => R.rank(crowd(), D.days[i], clockNow(i), poor(i)).map(r => { const good = r.good.map((g, k) => g && r.scores[k] >= enough()); return {...r, good, ok: r.ok && good.some(Boolean) && !over(D.days[i], r.until), score: good.some(Boolean) ? mean(r.scores.filter((_, k) => good[k])) : r.score}; }).sort((a, b) => b.ok - a.ok));
// Below this the page calls no beach the best of the day (also read by engine/page_check.js)
const FAIR = 3.5;
const enough = () => group() ? D.people.group.want : FAIR;
const poor = i => (who, id, hour) => barred(i)(who, id, hour) || once(`poor${i}|${hour}|${id}|${crew.indexOf(who)}`, () => (R.score(who, D.days[i], id, hour)?.score ?? 0) < enough());
const worth = v => Math.min(...v) + D.people.group.mean * mean(v);
// The plan for everybody: {kind: one (beach), area (a beach each, same hours), apart or none, area, score, from, to, until, people}. One beach for all wins as long as nobody has to give up much for it, and nobody comes along for less than `want`. same: one beach only
function meet(all, i, same) {
  const d = D.days[i];
  const each = (win, list) => ({from: win.from, to: win.to, until: win.until, score: mean(list.map(x => x[1])), people: list.map(([spot, score], k) => ({who: all[k], spot, score, from: win.from, to: win.to, until: win.until, risk: false}))});
  const fair = v => Math.min(...v) >= D.people.group.want, one = R.rank(all, d, clockNow(i), poor(i)).filter(r => r.ok && !over(d, r.until) && r.good.every(Boolean) && fair(r.scores)).sort((a, b) => worth(b.scores) - worth(a.scores))[0];
  let t = same ? null : R.together(all, d, clockNow(i), poor(i), D.people.group.want);
  if (t && (over(d, t.until) || !t.people.every(p => p.spot))) t = null;
  if (t && !fair(t.people.map(p => p.score))) t = null;
  if (one && (!t || worth(one.scores) + 1 >= worth(t.people.map(p => p.score)))) return {kind: 'one', area: spots[one.spot].name, ...each(one, one.scores.map(x => [one.spot, x]))};
  const split = t && new Set(t.people.map(p => p.spot)).size > 1;
  return t && {kind: split ? 'area' : 'one', area: spots[heart(t.people).spot].name, ...each(t, t.people.map(p => [p.spot, p.score]))};
}
const plan = (i = S.day) => once('plan' + i, () => {
  const all = crowd(), d = D.days[i], t = i === S.split ? null : once('meet' + i, () => meet(all, i));
  if (t) return t;
  return {kind: ownBest(i).some(p => p.spot) ? 'apart' : 'none', score: null, get people() { return apart(i); }};
});
const ownBest = i => once('own' + i, () => crowd().map(who => { const r = rankFor(who, i).find(r => r.ok && !over(D.days[i], r.until)); return {who, spot: r?.spot ?? null, score: r?.score ?? null, from: r?.from, to: r?.to, until: r?.until, risk: !!r?.risk}; }));
const apart = i => once('pairs' + i, () => pairs(ownBest(i), i));
// What going together costs: the start page offers the other way where it is a point or more. S.split is the day somebody took it for
function otherWay(i = S.day) {
  if (!group()) return null;
  const t = once('meet' + i, () => meet(crowd(), i)), own = t && apart(i).map(x => x.risk ? null : x.score);
  if (!t || !own.every(Boolean) || mean(own) < t.score + 1) return null;
  return i === S.split ? {text: 'Together', score: t.score, more: ''} : {text: 'Separately', score: mean(own), more: ' on average'};
}
// No beach for all: whoever can share one does, if it costs nobody more than 1.5 points of their own best session
function pairs(own, i) {
  const out = [...own], offer = ks => { const t = meet(ks.map(k => own[k].who), i, true); return t?.people.every((x, j) => x.score >= own[ks[j]].score - 1.5) ? {ks, t, value: worth(t.people.map(x => x.score))} : null; };
  let free = own.map((x, k) => k).filter(k => own[k].spot);
  while (free.length > 1 && own.length > 2) {
    let top = null;
    for (const a of free) for (const b of free) if (a < b) { const x = offer([a, b]); if (x && (!top || x.value > top.value)) top = x; }
    if (!top) break;
    for (const k of free) if (!top.ks.includes(k)) top = offer([...top.ks, k].sort((a, b) => a - b)) ?? top;
    top.ks.forEach((k, j) => { out[k] = top.t.people[j]; });
    free = free.filter(k => !top.ks.includes(k));
  }
  return out;
}
const heart = people => people.reduce((a, p) => { const n = x => people.filter(y => y.spot === x.spot).length; return n(p) > n(a) ? p : a; });
const together = p => p.kind === 'one' || p.kind === 'area';
// This beach on that day for one of them, with the hours and score of the plan: a beach page never says another number than the start page
const rowFor = (who, i, id) => {
  const r = rankFor(who, i).find(x => x.spot === id);
  if (!r || !group()) return r;
  const p = plan(i), all = p.people.some(x => x.spot === id) ? null : shared(i).find(x => x.spot === id), k = crowd().indexOf(who);
  const x = all ? all.ok && all.good[k] && {...all, score: all.scores[k]} : p.people.find(x => x.who === who && x.spot === id);
  if (!x || x.from === r.from && x.until === r.until) return r;
  const w = {...r, ok: true, score: x.score, from: x.from, to: x.to, until: x.until};
  return {...w, risk: risky(D.days[i], w, who), open: openOf(i, w, who), alone: r.ok && !r.risk && r.score >= x.score + .5 ? r : null};
};
// With friends a beach has one score and one time everywhere, that of the hours they share
const common = (id, i = S.day) => {
  if (!group()) return null;
  const p = plan(i), here = p.kind === 'area' || p.kind === 'apart' ? p.people.filter(x => x.spot === id) : [], lead = here.find(x => x.who === profile) ?? here[0], same = here.filter(x => x.from === lead.from && x.to === lead.to);
  const r = p.kind === 'one' && p.people[0].spot === id ? {...p, spot: id, ok: true, good: p.people.map(() => true), scores: p.people.map(x => x.score)}
    : lead ? {spot: id, ok: true, from: lead.from, to: lead.to, until: lead.until, score: mean(same.map(x => x.score)), good: crowd().map(c => same.some(x => x.who === c)), scores: crowd().map(c => same.find(x => x.who === c)?.score ?? null)}
    : shared(i).find(x => x.spot === id);
  if (!r?.ok) return null;
  const all = crowd().filter((_, k) => r.good[k]);
  return {...r, who: all, look: all.some(x => lookFirst(i, r, x)), open: openOf(i, r, all[0])};
};
// The current is dangerous for this person at half of the light hours or more
const wild = (i, id, who) => once(`wild${i}|${id}|${crew.indexOf(who)}`, () => { const L = D.days[i].light; return spots[id].levels.includes(who.level) && 2 * L.filter(h => F.at(D.days[i], hourNo(h), id, who).current?.tone === 'danger').length >= L.length; });
// The hour a beach opens on: its best one, or a dangerous one if that is the headline
const openHour = id => {
  const r = common(id) ?? rowFor(profile, S.day, id), h = r?.open ?? middle(12, 12);
  if (r?.ok || !wild(S.day, id, profile)) return h;
  return day().light.map(hourNo).filter(x => F.at(day(), x, id, profile).current?.tone === 'danger').sort((a, b) => Math.abs(a - h) - Math.abs(b - h))[0] ?? h;
};
const tileOf = (i, r, who) => { const ok = r?.ok && !over(D.days[i], r.until), red = r && !r.ok && (r.blown || r.pull || r.from != null && wild(i, r.spot, who)), v = !r || red || r.swell && !r.ok ? null : r.score; return red ? `<span class="score tiny look">${icon('warning', 16, 'Dangerous')}</span>` : score(v, 'tiny' + ((ok ? lookFirst(i, r, who) : red) ? ' look' : D.days[i].conf === 'low' ? ' early' : '')); };
const past = (d, until) => until != null && d.d + 'T' + until <= localNow(), over = (d, until) => past(d, until) && !finished(D.days.indexOf(d));
// A beach whose check from the sand failed at the tide of its session goes to the end of the good ones, and the gate's plan B leads
const failed = (i, r) => { const x = !group() && looked(r.spot, i); return !!x && !x.on && !x.other && (x.word === 'Closing out' || x.check); };
const good = (i = S.day) => once('good' + i + '|' + crew.indexOf(profile), () => {
  const all = ranking(i).filter(r => r.ok && !over(D.days[i], r.until)), out = all.filter(r => failed(i, r));
  if (!out.length) return all;
  const rest = all.filter(r => !out.includes(r)), b = out.map(r => looked(r.spot, i)?.b?.spot).find(Boolean), k = rest.findIndex(r => r.spot === b && !r.risk);
  if (k > 0) rest.unshift(...rest.splice(k, 1));
  return [...rest, ...out];
});
// Every good beach of the day failed its check: no best of the day anywhere
const shut = (i = S.day) => { const g = good(i), b = g[0]; return !!b && (failed(i, b) || b.score < FAIR && g.some(r => failed(i, r))); };
// The beach that led before its check failed, and why: {spot, x} or null
const dropped = (i = S.day) => {
  const all = ranking(i).filter(r => r.ok && !over(D.days[i], r.until)), lead = all.findIndex(r => r.spot === good(i)[0]?.spot);
  if (lead < 1 || !failed(i, all[0])) return null;
  return all.slice(0, lead).filter(r => failed(i, r)).map(r => ({spot: r.spot, x: looked(r.spot, i)})).reduce((a, b) => b.x.o.from > a.x.o.from ? b : a);
};
const dayScore = i => shut(i) ? null : good(i)[0]?.score ?? null;
const fit = (id, h) => once(S.day + '|' + h + '|' + id, () => spots[id].levels.includes(profile.level) ? R.score(profile, day(), id, D.hours[h])?.score ?? null : 0);
const perilous = (id, h) => once('peril' + S.day + '|' + h + '|' + id, () => { const f = F.at(day(), h, id, profile); return f.current?.tone === 'danger' || f.wind?.tone === 'danger'; });
const adrift = (id, h) => F.at(day(), h, id, profile).wind?.tone === 'danger';
const rated = (id, h) => adrift(id, h) ? null : fit(id, h);      // never a good number beside wind out to sea
// A dangerous hour is never green
const shade = (id, h) => { const x = fit(id, h) ?? 0; return x >= 3.5 && perilous(id, h) ? 0 : tier(x); };
const mean = v => v.reduce((a, b) => a + b, 0) / v.length;
const friendsAt = h => once('friends' + S.day + '|' + h, () => Object.fromEntries(D.spots.map(s => [s.id, crowd().map(p => barred(S.day)(p, s.id, D.hours[h]) ? 0 : R.score(p, day(), s.id, D.hours[h])?.score ?? 0)])));
// Friends in one hour, by the rules of meet()
const planAt = h => once('plan' + S.day + '|' + h, () => {
  const all = friendsAt(h), fair = v => Math.min(...v) >= D.people.group.want, areas = {};
  for (const id in all) (areas[D.people.spots[id].area || id] ??= []).push(id);
  const top = list => list.filter(x => fair(x.map(y => y[1]))).sort((a, b) => worth(b.map(y => y[1])) - worth(a.map(y => y[1])))[0], pair = (id, k) => [id, all[id][k]];
  const one = top(Object.keys(all).map(id => crowd().map((_, k) => pair(id, k)))), each = top(Object.values(areas).map(ids => crowd().map((_, k) => ids.map(id => pair(id, k)).reduce((a, b) => b[1] > a[1] ? b : a))));
  const p = plan(), own = together(p) && D.hours[h] >= p.from && D.hours[h] < p.to && p.people.map((x, k) => pair(x.spot, k));
  const best = one && (!each || worth(one.map(y => y[1])) + 1 >= worth(each.map(y => y[1]))) ? one : each || (own && own.every(y => y[1] > 0) ? own : null);
  return best ? {score: mean(best.map(y => y[1])), people: best.map(([spot, score], k) => ({who: crowd()[k], spot, score}))} : {score: null, people: []};
});
function friendsMark(id, h) {
  const d = day(), all = crowd(), p = h == null ? plan() : planAt(h), r = h == null ? shared().find(x => x.spot === id) : null, v = r ? r.scores : friendsAt(h)[id], there = p.people.filter(x => x.spot === id);
  const plain = there.length && there.every(x => x.from === there[0].from && x.until === there[0].until) && (h != null || together(p) || !over(d, there[0].until));
  const suits = plain ? there : all.map((who, k) => ({who, score: v[k], ...(r && {from: r.from, to: r.to, until: r.until})})).filter((x, k) => r ? r.ok && r.good[k] : x.score >= Math.max(enough(), D.people.levels[x.who.level].least));
  if (!suits.length) return {why: r && r.good.some(Boolean) && over(d, r.until) ? 'The good hours are over' : 'Good for nobody'};
  const main = p.score != null && there.length > 0 || suits.length === all.length && Math.min(...suits.map(x => x.score)) >= D.people.group.want, x = suits[0];
  return {who: suits.map(x => x.who), scores: suits.map(x => x.score), main, score: mean(suits.map(x => x.score)), look: suits.some(x => x.risk) ? 'look' : d.conf === 'low' ? 'early' : '', rank: 100 * main + 20 * (plain && there.length > 0) + suits.reduce((a, x) => a + Math.max(0, x.score - 3), 0) / 10, best: x};
}
// What each beach shows on the coast map: score, name and two values where it is worth going, else a quiet point that says why
const coastMarks = () => once('coast' + S.day + '|' + S.mapHour, () => {
  const d = day(), h = S.mapHour, early = d.conf === 'low', row = h == null ? null : id => { const x = at(id, h); return covered(x) ? [metres(x[0]), x[1] + ' km/h'] : null; };
  const size = (id, who, r) => { const f = facts(d, id, who, r)?.size; return (early && f?.range || f?.text || '').split(',')[0]; };
  return Object.fromEntries(ranking().map(r => {
    const id = r.spot, name = spots[id].name;
    if (group()) { const m = friendsMark(id, h); return [id, {name, ...m, values: row ? row(id) : m.best && [size(id, m.best.who, {...m.best, spot: id}), span(m.best.from, m.best.until)]}]; }
    const no = () => h == null ? whyNot(r).replace(/ at this hour$/, '') : F.at(d, h, id, profile).stop?.title || (perilous(id, h) ? 'Dangerous current' : r.ok ? 'Not at this hour' : whyNot(r).replace(/ at \d\d:\d\d$/, ''));
    if (!r.ok || over(d, r.until)) return [id, {name, why: no(), values: row?.(id)}];
    if (h == null) return [id, {name, score: r.score, look: r.risk ? 'look' : early ? 'early' : '', rank: r.score < FAIR ? null : r.score - 9 * r.risk, values: [size(id, profile, r), span(r.from, r.until)]}];
    const x = fit(id, h);
    return [id, x >= FAIR && !perilous(id, h) ? {name, score: x, look: early ? 'early' : '', rank: x, values: row(id)} : {name, why: no(), values: row(id)}];
  }));
});
const TOWNS = [['Aljezur', 37.319, -8.803, 1], ['Sagres', 37.0095, -8.941, 0], ['Lagos', 37.108, -8.679, -1], ['Portim\u00e3o', 37.143, -8.538, 0]];
const SEA_LEFT = ['vau', 'praia-da-rocha'], marks = new Map();
let shore = null, hot = null;
const many = () => wideMap() ? 4 : 3, facesOf = m => !m.who ? [] : m.who.length === crowd().length ? ['<i class="face all">All</i>'] : m.who.length > many() ? [...m.who.slice(0, many() - 1).map(tinted(m)), `<i class="face">+${m.who.length - many() + 1}</i>`] : m.who.map(tinted(m));
const tinted = m => (p, k) => m.scores ? faceIn(p, m.scores[k]) : face(p);
const tagged = (m, open) => {
  const faces = m.who && `<span class="faces">${facesOf(m).join('')}</span>`;
  return `${m.score != null && (m.rank != null || open) ? score(m.score, m.look) : ''}<span class="lab"><b>${esc(m.name)}${faces || ''}</b>${m.why ? `<small>${esc(m.why)}</small>` : ''}${m.values && (m.rank != null || open) ? `<span class="vals"><span>${units(esc(m.values[0]))}</span><span>${units(esc(m.values[1]))}</span></span>` : ''}</span>${open ? icon('chevron-right', 20) : ''}`;
};
const aside = (id, m) => {
  const h = S.mapHour, who = m.best?.who || profile, r = m.values && (m.best ? {...m.best, spot: id} : ranking().find(r => r.spot === id)), f = !r ? null : h == null ? facts(day(), id, who, r) : F.at(day(), h, id, who);
  const wind = h == null ? f?.wind?.text : f?.wind?.sub, crowd = h == null ? f?.crowd?.text : f?.crowd?.value;
  return wind && crowd ? {...m, values: [wind, crowd === 'Medium' ? 'Medium crowd' : crowd]} : m;
};
const widths = new Map(), wordsWide = (text, big) => {
  const key = text + (big ? '|b' : '');
  if (!widths.has(key)) { const x = document.createElement('span'); x.className = big ? 'try big' : 'try'; x.innerHTML = units(esc(text)); $('markers').append(x); widths.set(key, x.getBoundingClientRect().width + .5); x.remove(); }
  return widths.get(key);
};
const wideMap = () => shore?.w >= 700;
// The best labels first, as long as there is room. One that would touch another moves along the coast and keeps a line to its point
function drawMarks(view) {
  if (view) shore = {...view, key: shore?.key, brief: shore?.brief};
  if (!shore || !S.overview || S.mode !== 'full') return;
  const {w, h, bottom, close} = shore, what = coastMarks(), wide = wideMap(), key = [S.day, S.mapHour, S.pin, hot, profile.level, w].join();
  const meets = (a, b, g = 0) => a.l < b.r + g && b.l < a.r + g && a.t < b.b + g && b.t < a.b + g, spot = p => ({l: p.x - 5, r: p.x + 5, t: p.y - 5, b: p.y + 5});
  const taken = shore.blocks.filter(b => b.right > b.left).map(b => ({l: b.left - 8, r: b.right + 8, t: b.top - 8, b: b.bottom + 8}));
  const seen = shore.points.filter(p => !p.out && p.x > 6 && p.x < w - 6 && p.y > 6 && p.y < bottom && !taken.some(b => meets(spot(p), b))).map(p => ({...p, m: what[p.id], open: wide && (p.id === S.pin || p.id === hot), on: p.id === S.pin}));
  seen.sort((a, b) => b.on - a.on || b.open - a.open || (b.m.rank ?? -99) - (a.m.rank ?? -99));
  const points = seen.filter((p, i) => p.m.rank != null || p.open || p.on || !seen.some((q, k) => k < i && Math.hypot(p.x - q.x, p.y - q.y) < 9)), good = points.filter(p => p.m.rank != null);
  const col = [0, 1].map(k => Math.max(0, ...points.filter(p => p.m.values && (p.m.rank != null || p.open || p.on)).map(p => wordsWide(p.m.values[k])))), both = col[0] + 12 + col[1];
  $('markers').style.setProperty('--c0', col[0] + 'px'); $('markers').style.setProperty('--c1', col[1] + 'px');
  const box = (l, t, W, H, more) => ({l, t, r: l + W, b: t + H, W, H, ...more}), chosen = !wide && what[S.pin], tall = chosen && chosen.why && chosen.values ? 76 : 56, dock = chosen ? box(16, bottom - tall - 4, w - 32, tall) : null, sea = dock ? [...taken, dock] : [...taken];
  let used = [];
  const fits = b => b.l >= 8 && b.r <= w - 8 && b.t >= 8 && b.b <= bottom && !used.some(o => meets(b, o, 3)), free = (p, b) => fits(b) && !points.some(q => q !== p && meets(b, spot(q), 1)) && !lines(p, b).some(l => used.some(o => meets(l, o, 2)) || points.some(q => q !== p && meets(l, spot(q), b.slant ? 1 : -3)));
  const lines = (p, b) => b.pole ? [b.pole] : !b.slant ? [] : [...Array(12)].map((_, i) => { const k = (i + 1) / 13, x = p.x + k * ((b.left ? b.r - 18 : b.l + 18) - p.x), y = p.y + k * (b.t + 6 - p.y); return {l: x - 2, r: x + 2, t: y - 2, b: y + 2}; }).filter(l => l.t > p.y + 6);
  const west = p => spots[p.id].facing > 225 && spots[p.id].facing < 330 && (wide || p.id !== 'tonel') || wide && p.id === 'beliche';
  const places = (p, W, H, far) => {
    const down = [...Array(Math.floor(far / 4) + 1)].map((_, i) => 4 * i), steps = [0, ...down.slice(1, 14).flatMap(d => [-d, d])], top = p.open ? -4 : (H - 28) / 2, gap = p.open ? 15 : 9, line = b => ({...b, pole: {l: p.x - 1, r: p.x + 1, t: p.y + 6, b: b.t + top}});
    const on = l => Math.min(w - 8 - W, Math.max(8, l)), under = d => { const l = on(p.x - 9), b = box(l, p.y + 10 - top + d, W, H); return p.x - l < 32 ? line(b) : d > 24 ? {...b, slant: 1} : null; }, back = d => { const l = on(p.x + 9 - W), b = box(l, p.y + 10 - top + d, W, H, {left: 1}); return l + W - p.x < 32 && l + W > p.x ? line(b) : d > 24 ? {...b, slant: 1} : null; };
    const above = d => { const l = on(p.x - 9), b = box(l, p.y - 10 - H + top - d, W, H); return p.x - l < 32 ? {...b, pole: {l: p.x - 1, r: p.x + 1, t: b.b - top, b: p.y - 6, up: 1}} : null; };
    const left = d => box(p.x - gap - W, p.y - H / 2 + d, W, H, {left: 1}), right = d => box(p.x + gap, p.y - H / 2 + d, W, H);
    return (west(p) ? [...steps.map(wide ? left : right), ...steps.map(wide ? right : left), ...down.map(under)] : SEA_LEFT.includes(p.id) ? [...down.map(back), ...down.map(under), ...steps.map(left)] : [...down.map(under), ...down.map(back), ...steps.map(right)]).filter(Boolean).sort((a, b) => !!a.slant - !!b.slant).concat(p.open || west(p) ? [] : down.slice(2).map(above).filter(Boolean));
  };
  const turn = (p, way) => p.open ? -1e6 : SEA_LEFT.includes(p.id) ? p.x - 1e5 : west(p) ? 1e5 + p.y : -p.x * way;
  for (const p of points) { p.sign = p.m.score != null && (p.m.rank != null || p.open) ? 36 : 0; p.tail = !p.m.who ? 0 : p.m.who.length === crowd().length ? 26 + wordsWide('All') : 12 + 24 * facesOf(p.m).length; p.words = Math.max(wordsWide(p.m.name, true) + p.tail, p.m.why ? wordsWide(p.m.why) : 0, p.m.values && (p.sign || p.open) ? both : 0); }
  const lay = brief => put(brief, 1) || put(brief, -1) || put(brief, 1);
  const put = (brief, way) => {
    points.sort((a, b) => turn(a, way) - turn(b, way)); used = [...sea];
    let full = true;
    for (const p of points) {
      const {m} = p, last = marks.get(p.id);
      p.at = null; p.kind = 'dot';
      if (p.open) {
        const W = 12 + (p.sign ? p.sign + 8 : 0) + p.words + 8 + 20 + 8, H = m.why && m.values ? 76 : 56, list = places(p, W, H, 40).map(b => ({...b, left: 0, pole: null}));
        p.at = list.find(b => free(p, b)) || list.map(b => box(Math.min(w - 8 - W, Math.max(8, b.l)), Math.min(bottom - H, Math.max(8, b.t)), W, H)).find(b => fits(b) && !meets(b, spot(p), 3)) || box(Math.min(w - 8 - W, Math.max(8, p.x - W / 2)), Math.max(8, p.y - H - 10), W, H);
        p.kind = 'card';
      } else if (m.rank != null) {
        if (brief.has(p.id)) continue;
        const W = p.sign + 8 + p.words, H = 40, was = last?.key === key && last.at, same = was && was.W === W ? {...box(p.x + was.dx, p.y + was.dy, W, H, {left: was.left, slant: was.slant}), pole: !was.pole ? null : was.pole < 0 ? {l: p.x - 1, r: p.x + 1, t: p.y + was.dy + (H + 28) / 2, b: p.y - 6, up: 1} : {l: p.x - 1, r: p.x + 1, t: p.y + 6, b: p.y + was.dy + (H - 28) / 2}} : null;
        const list = same && free(p, same) ? [same] : places(p, W, H, wide ? 160 : 200);
        p.at = list.find(b => free(p, b));
        if (p.at) p.kind = 'full'; else full = false;
      } else if (close) { p.at = places(p, wordsWide(m.name), 24, 0).find(b => free(p, b)); p.kind = p.at ? 'name' : 'dot'; }
      if (p.at) { used.push(p.at); if (m.rank != null && !p.open) used.push(...lines(p, p.at)); }
    }
    return full;
  };
  const list = good.filter(p => !p.open).sort((a, b) => b.m.rank - a.m.rank), first = good.filter(p => p.m.rank >= 20).length, most = group() ? Math.max(first, wide ? 5 : 4) : list.length;
  let kept = shore.key === key ? shore.brief : null;
  if (!kept || !lay(kept)) {
    kept = new Set(list.map(p => p.id));
    for (const {id} of list) { if (list.length - kept.size >= most) break; kept.delete(id); if (!lay(kept)) kept.add(id); }
    lay(kept);
  }
  shore.key = key; shore.brief = kept;
  $('towns').innerHTML = shore.towns.map(c => {
    if (c.out) return '';
    const W = wordsWide(c.name), at = [0, -12, -24, -36].flatMap(y => [0, ...(c.side ? [20, 40, 60] : [])].map(x => box(c.x + c.side * x - W / 2, c.y + y - 10, W, 20))).find(b => fits(b) && !points.some(q => meets(b, spot(q), 4)));
    if (at) used.push(at);
    return at ? `<i style="left:${at.l.toFixed(1)}px;top:${at.t.toFixed(1)}px">${c.name}</i>` : '';
  }).join('');
  swellMap.clear([...used, ...points.map(spot)]);
  $('pick').hidden = !dock;
  if (dock) { $('pick').style.cssText = `top:${dock.t}px;height:${dock.H}px`; $('pick').dataset.spot = S.pin; $('pick').innerHTML = `<span class="tag">${tagged(aside(S.pin, what[S.pin]), true)}</span>`; $('pick').setAttribute('aria-label', 'Open ' + what[S.pin].name); }
  for (const [id, x] of marks) if (!points.some(p => p.id === id)) x.el.hidden = true;
  for (const p of points) {
    const {m} = p, b = p.at || box(p.x - 5, p.y - 5, 10, 10), x = marks.get(p.id) || {el: document.createElement('button')}, el = x.el, words = [m.score, m.look, m.why, m.values, m.who?.map(called)].join('|') + p.kind;
    if (!marks.has(p.id)) { marks.set(p.id, x); el.type = 'button'; el.dataset.spot = p.id; $('markers').append(el); }
    if (x.words !== words) {
      el.innerHTML = `<i class="line"></i><i class="pt${m.rank == null || p.at ? '' : ' ' + (m.look === 'look' ? 'look' : 't' + tier(m.score))}"></i><span class="tag">${tagged(m, p.open)}</span>`;
      el.setAttribute('aria-label', [m.name, m.who?.map(called).join(' and '), m.score != null && m.score.toFixed(1) + ' out of 10', m.why, ...(m.values || [])].filter(Boolean).join(', ') + (p.on && wide ? '. Open this beach' : ''));
      if (x.words && !calm.matches) el.querySelector('.tag').animate([{opacity: .2}, {opacity: 1}], {duration: 220, easing: 'ease-out'});
      x.words = words;
    }
    el.hidden = false; el.className = `${p.kind}${b.left && p.kind !== 'card' ? ' left' : ''}${m.rank != null ? ' good' : ''}${m.who && !m.main ? ' some' : ''}${p.on ? ' on' : ''}`;
    el.style.cssText = `left:${b.l.toFixed(1)}px;top:${b.t.toFixed(1)}px;width:${b.W}px;height:${b.H}px;--x:${(p.x - b.l).toFixed(1)}px;--y:${(p.y - b.t).toFixed(1)}px`;
    const sx = b.slant ? b.left ? b.r - 18 : b.l + 18 : b.left ? b.r : b.l, sy = (b.t + b.b) / 2 - (b.slant ? 6 : 0), side = !b.pole && p.sign && p.at && p.kind !== 'card' && Math.abs(sy - p.y) > 12, line = el.firstChild, [ex, ey] = b.pole ? [p.x, b.pole.up ? b.pole.t : b.pole.b] : [sx, sy + Math.sign(p.y - sy) * 8];
    line.hidden = !(side || b.pole && p.sign && p.kind !== 'card');
    if (!line.hidden) line.style.cssText = `width:${Math.hypot(ex - p.x, ey - p.y).toFixed(1)}px;transform:rotate(${Math.atan2(ey - p.y, ex - p.x).toFixed(3)}rad)`;
    x.key = key; x.at = p.at && {dx: b.l - p.x, dy: b.t - p.y, W: b.W, H: b.H, left: b.left, slant: b.slant, pole: b.pole ? b.pole.up ? -1 : 1 : 0, kind: p.kind};
  }
}
document.fonts?.ready.then(() => { widths.clear(); drawMarks(); });
$('markers').addEventListener('click', e => {
  const el = e.target.closest('button');
  if (!el) return;
  let id = el.dataset.spot;
  if (e.target.matches('.pt') && e.detail) { const f = $('markers').getBoundingClientRect(), far = p => Math.hypot(p.x + f.left - e.clientX, p.y + f.top - e.clientY); id = shore.points.filter(p => !p.out && !marks.get(p.id)?.el.hidden).sort((a, b) => far(a) - far(b))[0]?.id ?? id; }
  if (S.pin === id && (wideMap() || el.id === 'pick')) return selectBeach(id);
  S.pin = S.pin === id ? null : id; hot = null; drawMarks();
});
for (const [type, on] of [['pointerover', 1], ['pointerout', 0], ['focusin', 1], ['focusout', 0]]) $('markers').addEventListener(type, e => {
  const el = e.target.closest('button'), id = on && el && !el.classList.contains('full') && (type === 'focusin' ? el.matches(':focus-visible') : e.pointerType === 'mouse') ? el.dataset.spot : null;
  if (type === 'pointerout' && el?.contains(e.relatedTarget) || id === hot || id && id === S.pin) return;
  hot = id; drawMarks();
});
let press = null;
$('ocean').addEventListener('pointerdown', e => { press = [e.clientX, e.clientY]; });
$('ocean').addEventListener('click', e => { if (S.overview && S.mode === 'full' && S.pin && press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 6) { S.pin = null; drawMarks(); } });
const coastStrip = () => { const now = nowHour(), ids = group() ? [] : good().filter(r => !r.risk).map(r => r.spot); return `<span class="strip" aria-hidden="true">${day().light.map(h => { const i = hourNo(h), t = group() ? tier(h + 1 <= now ? 0 : planAt(i).score ?? 0) : Math.max(0, ...ids.map(id => shade(id, i))); return `<i class="t${h + 1 <= now || t < 2 ? 0 : t}"></i>`; }).join('')}</span>`; };
const isNow = h => Math.floor(nowHour()) === h;
const todayIso = () => localNow().slice(0, 10);
function relDay(iso, long = true) {
  const diff = Math.round((new Date(iso + 'T12:00') - new Date(todayIso() + 'T12:00')) / 864e5);
  return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : dayName(iso, long ? {weekday: 'long', day: 'numeric', month: 'long'} : {weekday: 'short', day: 'numeric'});
}
const span = (from, until) => p2(from) + ':00\u2013' + until;
const middle = (from, to) => hourNo(Math.floor((from + to) / 2));
const whenLine = (from, until, named) => `<p class="when"><span class="nb">${named && (day().d !== todayIso() || finished(S.day)) ? (day().d === todayIso() || wideScreen.matches && /^(Tom|Yes)/.test(relDay(day().d)) ? relDay(day().d) : dayName(day().d, {weekday: 'short'})) + ', ' : ''}${nowHour() > from ? 'Until ' + until : span(from, until)}</span></p>`;
// The day with the way out of this hour where facts.js and beachmap.js look for it
function dayAt(spot, h) {
  const d = day(), w = d.ways?.[spot]?.[h], t = w && D.phrases[w[0]];
  const way = w && {h: D.hours[h], ...t, sure: w[1], current: D.phrases[w[6]], stay: w[5], ...(t.ok ? {line: w[2], exit: w[3], metres: w[4]} : {})};
  return {...d, paddle: d.ways && Object.fromEntries(LEVELS.map(l => [l, way ? {[spot]: way} : {}]))};
}
function alsoGood(id, r) {
  const need = Math.max(5.5, r.score - 1), reach = clockNow(S.day) ?? -9, runs = [];
  for (const h of day().light) if ((h < r.from || h >= r.to) && h + 1 > reach && !perilous(id, hourNo(h)) && (fit(id, hourNo(h)) ?? 0) >= need) { const last = runs.at(-1); last?.[1] === h ? last[1]++ : runs.push([h, h + 1]); }
  const best = runs.filter(([a, b]) => b - a >= 2 && b !== r.from && a !== r.to).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0];
  const end = best && p2(best[1]) + ':00', dark = day().surf_light[1];
  return best ? `Also good ${span(best[0], end < dark ? end : dark)}` : '';
}
const score = (x, cls = '') => x == null ? `<span class="score ${cls.replace('early', '')}">–</span>` : `<span class="score t${tier(x)} ${cls}">${x.toFixed(1)}<span class="sr"> out of 10</span></span>`;
const bigScore = (x, early = false, look = false, over = '') => x == null ? '' : finished(S.day) ? `<span class="score big done">${x.toFixed(1)}<span class="sr"> out of 10</span>${over && ` <small>${over}</small>`}</span>`
  : `<span class="score big ${look ? 'look' : 't' + tier(x) + (early ? ' early' : '')}">${x.toFixed(1)}<span class="sr"> out of 10</span>${look || early ? ` <small>${look ? 'Look first' : 'Unsure'}</small>` : ''}</span>`;

function address(view, extra = {}) {
  const q = new URLSearchParams();
  if (S.day !== homeDay()) q.set('d', day().d);
  if (S.view === 'beach' && spots[view] && profile !== crew[0]) q.set('p', crew.indexOf(profile));
  for (const [k, v] of Object.entries(extra)) v == null ? q.delete(k) : q.set(k, v);
  return '#/' + view + (String(q) ? '?' + q : '');
}
// After the last light, or as soon as its sessions are over, the question is about tomorrow
function homeDay() {
  const now = localNow(), i = D.days.findIndex(d => d.d === now.slice(0, 10));
  if (i < 0) return now.slice(0, 10) < D.days[0].d ? 0 : D.days.length - 1;
  const t = now.slice(11, 16), dark = D.days[i].surf_light[1], sessions = at => once(`left${i}|${at ?? ''}|${crew.indexOf(profile)}`, () => R.rank([profile], D.days[i], at, barred(i)).filter(r => r.ok).map(r => r.until));
  const none = !profile.level || !sessions(wallClock(i)).some(x => x > t), late = t >= dark || none && (t >= dark.replace(/^(\d\d)/, h => p2(+h - 1)) || profile.level && sessions().length > 0);
  return late && D.days[i + 1] ? i + 1 : i;
}
// Every step of the history knows how far down it was
let places = {}, step = 0, shown = '', swift = false;
try { history.scrollRestoration = 'manual'; places = JSON.parse(sessionStorage.getItem('surf-places')) || {}; } catch {}
addEventListener('scroll', () => { places[step] = scrollY; }, {passive: true});
addEventListener('pagehide', () => { try { sessionStorage.setItem('surf-places', JSON.stringify(places)); } catch {} });
// Redraw, and what the person looks at stays where it is: `find` gives the part that must not move, else it is the one in the middle of the screen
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
  const d = D.days.findIndex(x => x.d === q.get('d'));
  const from = S.view, left = S.spot, been = history.state?.n, back = been != null && been !== step;
  if (been == null) history.replaceState({n: Math.random(), from: from ? shown : null}, '');
  step = history.state.n;
  memo.clear();
  if (crew[0].level && (path !== 'who' || S.view !== 'who')) speakTo(group() && spots[path] && crew[+q.get('p')]?.level ? crew[+q.get('p')] : crew[0]);
  if (d < 0 && back && S.view === 'beach' && !path && S.day !== homeDay()) history.replaceState(history.state, '', address(''));
  else S.day = d >= 0 && d < homeDay() + 7 ? d : homeDay();
  if (S.mode === 'full') closeScene(false);

  const chosen = day().light.includes(+q.get('h')) && q.get('h') ? hourNo(+q.get('h')) : -1;
  S.pick = null; S.timed = chosen >= 0;
  if (path === 'log') S.view = 'log';
  else if (path === 'who' || !profile.level) { S.view = 'who'; S.next = path && path !== 'who' && spots[path] ? location.hash : S.next; }
  else if (spots[path]) {
    S.view = 'beach';
    if (from !== 'beach' || S.spot !== path) S.mark = null, S.side = 0;
    S.spot = path;
    S.hour = S.timed ? chosen : openHour(path);
  } else { S.view = 'home'; S.pick = spots[q.get('b')] ? q.get('b') : null; if (S.pick) S.spot = S.pick; if (S.timed) S.hour = chosen; }
  if (S.view !== 'who') leaveWho(); else if (from !== 'who') { fresh = crew.length < 2 && !crew[0].level; if (q.has('add') && !fresh && crew.length < MOST && unasked() < 0) crew.push({}); edit = Math.max(0, unasked() < 0 ? crew.indexOf(profile) : unasked()); }
  const moved = from !== S.view || from === 'beach' && left !== S.spot;
  swift = moved && !back;
  if (moved) draw(); else hold(draw);
  swift = false;
  shown = location.hash || '#/';
  if (back || !from) scrollTo(0, places[step] || 0); else if (moved) scrollTo(0, 0);
  places[step] = scrollY;
  const row = from === 'beach' && S.view === 'home' && $('ranking').querySelector(`[data-spot="${left}"]`);
  if (from && moved) focusOn(row || $('main'));
}
const beachRow = () => rowFor(profile, S.day, S.spot);
// swap: the same page shown differently, so back leads to the page before
const go = (hash, swap) => {
  if (swap && location.hash !== hash) history.replaceState(history.state, '', hash);
  if (location.hash === hash) route(); else location.hash = hash;
};
const atHour = () => S.view === 'home' ? address('', {b: S.pick, h: D.hours[S.hour]}) : address(S.spot, {h: D.hours[S.hour]});
let noting = 0;
function setHour(h) {
  S.hour = h; S.timed = true;
  if (S.mode === 'full') return drawScene();
  drawNow();
  if (S.view === 'beach') { warnHour(); drawHour(); } else drawScene();
  // Safari stops a page that changes its address more than 100 times in 30 seconds
  const here = step;
  clearTimeout(noting);
  noting = setTimeout(() => { if (here === step && S.mode !== 'full') { history.replaceState(history.state, '', atHour()); shown = location.hash; } }, 250);
}
const calm = matchMedia('(prefers-reduced-motion:reduce)');

function draw() {
  const had = document.activeElement, days = $('days').contains(had);
  const wave = S.view === 'home' || S.view === 'beach';
  for (const v of ['who', 'log', 'home', 'beach']) $(v).hidden = v !== S.view;
  document.body.dataset.view = S.view;
  const inner = S.view === 'log' || S.view === 'beach' || !!S.pick;
  document.querySelector('.brand').hidden = inner; $('back').hidden = !inner; $('share').hidden = S.view !== 'beach';
  for (const id of ['hero', 'tools', 'foot']) $(id).hidden = !wave;
  const last = S.view === 'log' && history.state?.from, came = last && spots[last.slice(2).split('?')[0]];
  const word = came ? came.name : S.view === 'home' ? 'Best beach' : 'All beaches';
  $('back').href = came ? last : S.view === 'beach' ? address('', {b: S.spot, h: S.timed ? D.hours[S.hour] : null, p: null}) : address(''); $('back').lastChild.textContent = word; $('back').setAttribute('aria-label', word);
  $('profile').hidden = S.view === 'who' || S.view === 'log' || !profile.level;
  const all = crowd();
  $('profile').classList.toggle('many', group());
  $('profile').innerHTML = group() ? `<span class="faces" aria-hidden="true">${all.length > 4 ? all.slice(0, 2).map(face).join('') + `<i class="face plus">+${all.length - 2}</i>` : all.map(face).join('')}</span><span class="word">${all.length} surfers</span><span class="sr">Who is surfing</span>` : icon('user', 20) + esc(NAME[crew[0].level]) + '<span class="sr">, change how you surf</span>';
  $('mate').hidden = S.view !== 'home' || group(); $('find').hidden = !wave;
  drawDays();
  if (wave) $('hero').dataset.spot = '';
  if (!wave) placeScene(null);
  ({who: drawWho, home: drawHome, beach: drawBeach, log: drawLog})[S.view]();
  daylight();
  document.title = (S.view === 'beach' ? spots[S.spot].name + ' · ' : '') + D.title;
  if (had && !had.isConnected) focusOn(days && $('days').querySelector('[aria-current]') || had.dataset?.spot && $('ranking').querySelector(`[data-spot="${had.dataset.spot}"]`) || $('main'));
  keep();
}
// The second tap of a double tap must not hit what has just appeared under the finger
document.addEventListener('click', e => { if (e.detail > 1 && !e.target.closest('#scene,#hourbar')) { e.preventDefault(); e.stopPropagation(); } }, true);

const lookFirst = (i, r, who = profile) => r.risk || F.verdict(D.days[i], r.spot, who, r, r.score).word === 'Look first';
// At most seven days, from yesterday on
const week = () => { const now = D.days.findIndex(d => d.d >= todayIso()), first = Math.max(0, S.day - 6, Math.min(S.day, (now < 0 ? homeDay() : now) - 1)); return D.days.map((_, i) => i).slice(first, first + 7); };
function drawDays() {
  const nav = $('days'), full = S.mode === 'full', coast = full ? S.overview : S.view === 'home';
  if ($('hero').hidden) return;
  const all = coast && group();
  nav.innerHTML = '<ol>' + week().map(i => {
    const d = D.days[i], g = coast ? null : common(S.spot, i), r = coast ? null : group() ? {spot: S.spot} : rowFor(profile, i, S.spot);
    const top = all ? null : r || !shut(i) && good(i)[0], shared = all && (i === S.split && once('meet' + i, () => meet(crowd(), i)) || plan(i)), v = all ? shared.score : top?.score ?? null, early = d.conf === 'low', look = !r?.spot && top?.ok && lookFirst(i, top);
    const where = all ? together(shared) && (shared.kind === 'one' ? shared.area : 'Around ' + shared.area) : !r && top && spots[top.spot].name;
    const label = [finished(i) && 'Over', all && !where ? 'No beach for all' : where, early && 'Uncertain'].filter(Boolean).join(' · ');
    return `<li${finished(i) ? ' class="gone"' : ''}><button data-day="${i}" ${i === S.day ? 'aria-current="date"' : ''} title="${esc(label)}"><span class="long">${relDay(d.d, false)}</span><span class="short">${d.d === todayIso() ? 'Today' : dayName(d.d, {weekday: 'short'})}</span>${r ? group() ? g || !crowd().some(p => wild(i, S.spot, p)) ? score(g?.score ?? null, 'tiny' + (g?.look ? ' look' : early ? ' early' : '')) : tileOf(i, {spot: S.spot, pull: true}, profile) : tileOf(i, r, profile) : score(v, 'tiny' + (look ? ' look' : early ? ' early' : ''))}${!full && !r && (where || all) ? `<small aria-hidden="true">${esc(where ? where.replace(/^Around /, '') : shared?.kind === 'apart' ? 'Separate' : 'No beach')}</small>` : ''}${label ? `<span class="sr">${esc(label)}</span>` : ''}</button></li>`;
  }).join('') + '</ol>';
}
$('days').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  toDay(+b.dataset.day);
};
function toDay(i) {
  S.day = i;
  if (S.mode === 'full') {
    const h = S.mapHour, left = h != null && day().light.includes(D.hours[h]) && !(D.hours[h] + 1 <= clockNow(i));
    S.mapHour = S.overview && left ? h : null;
    S.hour = S.mapHour ?? ranking().find(r => r.spot === (S.overview ? S.pin || good()[0]?.spot : S.spot))?.open ?? middle(12, 12);
    drawScene();
    focusOn($('days').querySelector('[aria-current]'));
    return;
  }
  const h = S.timed && day().light.includes(D.hours[S.hour]) && !(D.hours[S.hour] + 1 <= (clockNow(i) ?? -1)) ? D.hours[S.hour] : null;
  go(S.view === 'beach' ? address(S.spot, {h}) : address('', {b: S.pick, h}), true);
  focusOn($('days').querySelector('[aria-current]'));
}

let edit = 0, gone = null, fresh = false;
const unasked = () => crew.findIndex(p => !p.level);
const asked = () => S.next && spots[S.next.slice(2).split('?')[0]];
const waveCard = v => {
  const t = F.level(v), pic = kind => `land/level/${v}-${kind}.webp`;
  return `<label class="wave"><input type="radio" name="level" value="${v}" ${v === crew[edit].level ? 'checked' : ''}>
    <picture><source media="(max-width:1023px)" srcset="${pic(fresh && v === 'beginner' ? 'sky' : 'wide')}"><img src="${pic('tall')}" alt=""></picture>
    <span class="words"><b>${t.title}</b><small>${say(t.line)}</small><span class="size">${units(say(t.detail))}</span></span><span class="tick">${icon('check', 16)}</span></label>`;
};
const drawCrew = () => { const box = $('who').querySelector('.crew'); if (box) box.innerHTML = crew.map((p, i) => `<li><button data-edit="${i}" class="${p.level ? '' : 'open'}" ${i === edit ? 'aria-current="true"' : ''}>${face(p)}<b>${esc(called(p))}</b><small>${p.level ? NAME[p.level] : 'Level?'}</small></button></li>`).join('')
  + (crew.length < MOST && unasked() < 0 ? `<li><button data-add><i class="face">${icon('plus', 20)}</i><b>Add a friend</b></button></li>` : ''); };
function drawWho() {
  if (!crew[edit]) edit = 0;
  const p = crew[edit], usual = D.people.levels[p.level], next = asked();
  const options = (key, title, cls, text) => `<fieldset class="${cls}"><legend>${title}</legend><div class="opts">${OPTIONS[key].map(v => `<label><input type="radio" name="${key}" value="${v}" ${(p[key] || usual[key]) === v ? 'checked' : ''}>${text(v)}</label>`).join('')}</div></fieldset>`;
  const two = t => `<span><b>${t.title}</b><small>${say(t.line)}</small></span>`;
  $('who').className = fresh ? 'first' : p.level ? 'set' : 'ask';
  $('who').innerHTML = `${fresh ? '' : '<ul class="crew" aria-label="Who is surfing"></ul>'}
    <header>${next ? `<p>${esc(next.name)}, ${dayName(day().d, {weekday: 'short', day: 'numeric', month: 'short'})}</p>` : ''}<h1 id="whoTitle" tabindex="-1">${edit ? `How does <span class="nm" data-v="${esc(called(p))}"><input id="name" aria-label="Name" maxlength="16" value="${esc(p.name)}" placeholder="${esc(called(p))}" size="1" spellcheck="false" autocomplete="off" enterkeyhint="done"></span> surf?` : 'How do you surf?'}</h1>
    ${edit ? `<label class="pen" for="name" title="Change the name">${icon('edit', 20)}</label>` : ''}</header>
    <div class="waves" role="radiogroup" aria-label="Level">${LEVELS.map(waveCard).join('')}</div>
    ${fresh || !p.level ? '' : `<div class="kit">${options('stance', edit ? 'Stance' : 'How you stand', 'stance', v => icon.art('stance-' + v) + two(F.stance(v)))}
      ${options('paddle', 'Paddling fitness', 'arms', v => two(F.paddleFitness(v)))}
      ${options('board', 'Board', 'boards', v => `${icon.art('board-' + v)}<b>${F.board(v).title.replace(/ ?board$/, '<span class="long">$&</span>')}</b>`)}</div>`}
    ${edit ? `<button class="drop" data-drop>${icon('minus', 20)}Remove ${esc(called(p))}</button>` : ''}
    <div id="done"></div>${fresh ? `<button class="btn" data-add>${icon('user-plus', 20)}Add a friend</button>` : ''}`;
  if (wideScreen.matches && !fresh) $('who').querySelector('header').after($('done'));
  drawCrew(); drawDone();
}
wideScreen.addEventListener('change', () => { if (S.view === 'who') drawWho(); });
function drawDone() {
  const me = crew[0].level, next = asked(), when = relDay(day().d);
  const at = (from, until) => { const s = nowHour() > from ? 'until ' + until : span(from, until); return day().d === todayIso() ? `<span class="nb">${capital(s)}</span>` : `${when}<span class="hrs">, <span class="nb">${s}</span></span>`; };
  const line = (x, name, text, risk) => `<div class="now">${x == null ? '' : score(x, risk ? 'look' : day().conf === 'low' ? 'early' : '')}<p><b>${esc(name)}</b><small>${text}</small></p></div>`;
  const answer = () => {
    if (next) { const r = ranking().find(r => r.spot === next.id), fits = r.ok && !over(day(), r.until); return line(fits ? r.score : null, next.name, fits ? at(r.from, r.until) : esc(whyNot(r)), r.risk); }
    if (group()) {
      const t = plan(), all = t.people;
      return together(t) ? line(mean(all.map(x => x.score)), t.kind === 'one' ? spots[all[0].spot].name : t.area, at(all[0].from, all[0].until), all.some(x => rankFor(x.who).find(r => r.spot === x.spot)?.risk)) : line(null, t.kind === 'none' ? 'No good beach' : 'No beach for all', when);
    }
    const r = !shut() && good()[0];
    return r ? line(r.score, spots[r.spot].name, at(r.from, r.until), r.risk) : line(null, 'No good beach', when);
  };
  $('done').innerHTML = `${gone ? `<p class="undo"><span>${esc(gone.name)} removed</span><button data-undo>Undo</button></p>` : ''}
    ${me ? `${answer()}<button class="btn main" data-done>${next ? 'Show ' + esc(next.name) : `Show ${group() ? 'our' : 'my'} forecast`}</button>` : ''}`;
}
function openCard(i) { edit = i; drawWho(); scrollTo(0, 0); focusOn($('whoTitle')); }
function leaveWho() { for (let i = crew.length; --i > 0;) if (!crew[i].level) { crew.splice(i, 1); memo.clear(); } gone = S.next = null; fresh = false; }
$('who').onchange = e => {
  const {name, value, type} = e.target, p = crew[edit], first = !p.level;
  if (type !== 'radio') return;
  p[name] = value; gone = null;
  const usual = D.people.levels[p.level];
  if (name !== 'level' && usual[name] === value) delete p[name];
  profileChanged();
  if (!S.next) S.day = homeDay();
  if (first && !fresh) return openCard(unasked() < 0 ? edit : unasked());
  if (name === 'level' && !fresh) for (const k of ['board', 'paddle']) $('who').querySelector(`[name=${k}][value=${p[k] || usual[k]}]`).checked = true;
  drawDone(); drawCrew();
};
$('who').oninput = e => {
  if (e.target.id !== 'name') return;
  const p = crew[edit], v = e.target.value.trim();
  if (v) p.name = v; else delete p.name;
  e.target.parentNode.dataset.v = e.target.value || called(p); $('who').querySelector('.drop').lastChild.data = 'Remove ' + called(p);
  drawCrew(); profileChanged();
};
$('who').onkeydown = e => { if (e.target.id === 'name' && e.key === 'Enter') e.target.blur(); };
$('who').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.edit) openCard(+b.dataset.edit);
  else if ('add' in b.dataset) { fresh = false; gone = null; crew.push({}); openCard(unasked()); }
  else if ('drop' in b.dataset) {
    const p = crew[edit], name = called(p);
    crew.splice(edit, 1);
    gone = p.level ? {p, name, i: edit} : null;
    if (profile === p) profile = crew[0];
    profileChanged(); openCard(unasked() < 0 ? edit - 1 : unasked());
    $('said').textContent = name + ' removed';
  } else if ('undo' in b.dataset) { const {p, i} = gone; crew.splice(i, 0, p); gone = null; profileChanged(); openCard(i); }
  else if ('done' in b.dataset) {
    const next = S.next; S.next = null;
    if (!next && /^#\/(?!log)/.test(history.state?.from)) history.back(); else go(next || '#/', true);
  }
};
function old() {
  const age = (new Date(localNow()) - new Date(D.fetched || D.built)) / 36e5, ended = todayIso() > D.days.at(-1).d;
  return ended || age > 20 ? [ended ? 'This forecast ended on ' + dayName(D.days.at(-1).d, {day: 'numeric', month: 'long'}) : `This forecast is ${age > 44 ? Math.round(age / 24) + ' days' : age > 24 ? 'more than a day' : 'almost a day'} old`, '<button class="link" data-reload>Get a new one</button> before you trust it.'] : null;
}
const aged = () => { const x = old(); return x ? `<p class="note care">${icon('warning')}<span><b>${x[0]}.</b> ${x[1]}</span></p>` : ''; };
document.addEventListener('click', e => { if (e.target.closest('[data-reload]')) location.reload(); });
// Official warnings of a day, one that counts for both coasts once
function warnings(d, spot) {
  const list = (d.warnings || []).filter(w => w.area === 'FAR' || (w.area === 'BJA' && (!spot || S.view === 'home' || spot.region === 'west')));
  const same = (a, b) => ['level', 'kind', 'from', 'to'].every(k => a[k] === b[k]);
  return list.filter(w => w.area === 'FAR' || !list.some(x => x.area === 'FAR' && same(x, w))).map(w => ({look: w.level === 'yellow' ? 'care' : 'warn', level: w.level, kind: w.kind,
    when: [w.from, w.to].map(t => (t.slice(0, 10) === d.d ? '' : dayName(t.slice(0, 10), {weekday: 'short'}) + ' ') + t.slice(11, 16)).join(' to '), coast: w.area === 'BJA' ? 'west coast' : ''}));
}
const notices = (d, spot) => warnings(d, spot).map(w => `<p class="note ${w.look}">${icon('warning')}<span><b>Official ${esc(w.level)} warning:</b> ${esc(w.kind)}, ${w.when}${w.coast ? ', ' + w.coast : ''}</span></p>`).join('');
// What we noted for the day. "Beginners: ..." is only for those who surf with one
function noted(d, spot) {
  const text = D.notes[d.d] || '', levels = new Set((spot ? [profile] : crowd()).map(p => p.level)), coast = text.match(/\b(west|south) coast\b/i)?.[1].toLowerCase();
  if (/^Live /.test(text) || spot && !(coast ? spot.region === coast : text.includes(spot.name))) return '';
  return text.split(/(?<=[.!]) +/).filter(x => { const l = x.match(/^(beginner|intermediate|advanced|expert)s?\b.*?:/i)?.[1]?.toLowerCase(); return (!l || levels.has(l)) && !stale(x, d, (spot ? [profile] : crowd()).filter(p => !l || p.level === l), !!l); }).join(' ');
}
const NAMES = D.spots.map(s => s.name).sort((a, b) => b.length - a.length);
const HOURS_IN = /(?<![\d.:])([01]?\d|2[0-3])(?::[0-5]\d)?\s*(?:-|\u2013|to)\s*([01]?\d|2[0-3])(?::([0-5]\d))?(?![\d.:]|\s*(?:m\b|cm|km|ft|kn|min|minutes|s\b|seconds|%|°|people|surfers|waves))/gi;
const AGAINST = /\b(?:clos(?:ed|es|ing) out|blown out|too (?:big|small)|flat|messy|skip|avoid)\b/i;
// A note never stands against the board: out goes a sentence whose hours are over, that sends somebody to another beach than the first row, or speaks against it. Danger is never left out
function stale(x, d, people, sends) {
  const i = D.days.indexOf(d), now = d.d < todayIso() || finished(i) ? 99 : d.d > todayIso() ? -1 : clockNow(i) ?? -1;
  for (const m of x.matchAll(HOURS_IN)) { const end = +m[2] + (m[3] ? m[3] / 60 : 0); if (+m[1] >= 5 && end > +m[1] && now >= end) return true; }
  if (/current|\brips?\b|danger|warning|rocks?\b/i.test(x)) return false;
  const named = [], taken = [];
  for (const n of NAMES) for (const m of x.matchAll(new RegExp('\\b' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'))) {
    if (taken.some(([a, b]) => m.index < b && m.index + n.length > a)) continue;
    taken.push([m.index, m.index + n.length]);
    const a = Math.max(-1, ...[',', ';', ':'].map(c => x.lastIndexOf(c, m.index))) + 1, b = x.slice(m.index).search(/[,;]/), part = x.slice(a, b < 0 ? x.length : m.index + b);
    named.push({id: D.spots.find(s => s.name === n).id, not: /\b(?:not|skip|avoid|no)\s+(?:at\s+)?$/i.test(x.slice(a, m.index)) || AGAINST.test(part)});
  }
  if (!named.length) return false;
  const first = new Set(people.map(p => firstFor(p, i)));
  const go = named.filter(n => !n.not);
  if (named.some(n => n.not && first.has(n.id)) || !go.length) return true;
  return sends && go.length > 0 && !go.some(n => first.has(n.id));
}
// Where the start page sends this person on that day
const firstFor = (who, i) => group() ? plan(i).people.find(x => x.who === who)?.spot ?? null : who === profile ? answerSpot(i) : null;
function drawNotes(d) {
  const note = noted(d);
  $('daynote').innerHTML = note ? `<p class="say">${icon('info', 20)}<span>${say(note)}</span></p>` : '';
}

const onDay = d => { const r = relDay(d.d, false); return /^(To|Yes)/.test(r) ? lowDay(r) : 'on ' + dayName(d.d, {weekday: 'long'}); };
const was = () => finished(S.day) ? ' was' : '';
const aDay = d => { const r = relDay(d.d, false); return /^(To|Yes)/.test(r) ? r : dayName(d.d, {weekday: 'long'}); };
const pen = document.createElement('canvas').getContext('2d');
// The width of a name in the size of its type, so that every name that fits on a phone stands at full size
const wide = name => { pen.font = '600 100px "Instrument Sans",Arial,sans-serif'; return (pen.measureText(name).width / 100 - .035 * name.length + .06).toFixed(2); };
const head = name => ` style="--em:${wide(name)}" data-name="${esc(name)}"`;
document.fonts?.ready.then(() => document.querySelectorAll('#answer h1[data-name]').forEach(x => x.style.setProperty('--em', wide(x.dataset.name))));
const nextDay = (i, title, text, x, cls = '') => `<button class="next" data-day="${i}">${score(x, 'tiny ' + cls)}<span><small>${title}</small><b>${esc(text)}</b></span>${icon('chevron-right', 16)}</button>`;
const either = () => { const x = otherWay(); return x ? `<p class="line"><button data-split>${x.text}: ${x.score.toFixed(1)}${x.more}${icon('chevron-right', 18)}</button></p>` : ''; };
// The newest look of today at a beach, at most FRESH hours old. For the first pick of a level the check from the sand decides (engine/gate.py), elsewhere the hit rule of engine/backtest.py: within 30 %. A look at another tide than the session's says nothing about the session (other)
const FRESH = 4;
const seaAt = (d, x) => { const n = hourNo(Math.floor(x)); if (n < 0 || d.sea?.[n] == null) return null; const b = d.sea[n + 1] ?? d.sea[n]; return d.sea[n] + (b - d.sea[n]) * (x - Math.floor(x)); };
const sameTide = (d, t, r) => { const range = d.tide_range?.[0], a = seaAt(d, clockOf(t)), b = r?.from != null && seaAt(d, (r.from + r.to) / 2); return !range || a == null || b == null || b === false || Math.abs(a - b) < range / .95 / 3; };
const tideWord = (d, t) => { const z = (d.tides || []).map(x => (x[1] - 2.38) / .95), lo = Math.min(...z), hi = Math.max(...z), a = seaAt(d, clockOf(t)); if (a == null || !(hi > lo)) return ''; const part = (a - lo) / (hi - lo); return part < .25 ? 'low' : part > .75 ? 'high' : 'mid'; };
function looked(id, i = S.day) {
  const d = D.days[i], now = localNow(), t = now.slice(11, 16);
  if (!d || d.d !== now.slice(0, 10) || finished(i) || !spots[id]) return null;
  return once(`looked${i}|${id}|${crew.indexOf(profile)}|${group()}|${t.slice(0, 2)}`, () => {
    const sized = o => o.face_m != null && o.said != null;
    const o = D.diary.filter(o => o.date === d.d && o.spot === id && o.from <= t && clockOf(t) - clockOf(o.from) <= FRESH && (sized(o) || o.shape === 'closing')).sort((a, b) => a.from < b.from ? -1 : 1).at(-1);
    if (!o) return null;
    const pick = !group() && d.picks?.[profile.level], gate = pick?.spots?.[0] === id && pick.gate || null;
    let word = o.shape === 'closing' || gate?.closing != null && o.waves_seen >= 5 && o.waves_closed / o.waves_seen >= gate.closing ? 'Closing out' : null, check = !!word && !!gate;
    if (!word && sized(o)) {
      const ratio = Math.max(.15, o.face_m) / Math.max(.15, o.said), r = rowFor(profile, i, id);
      const faces = gate && r?.from != null ? d.light.filter(h => h >= r.from && h < r.to).map(h => d.h[id][hourNo(h)]?.[0]).filter(x => x != null) : [];
      if (faces.length && (gate.small != null || gate.big != null)) { const face = mean(faces) * ratio; check = true; word = gate.small != null && face < gate.small ? 'Smaller' : gate.big != null && face > gate.big ? 'Bigger' : 'Still on'; }
      else word = Math.abs(Math.log(ratio)) < .3 ? 'Still on' : ratio < 1 ? 'Smaller' : 'Bigger';
    }
    if (!word) return null;
    const on = word === 'Still on';
    if (!on && !sameTide(d, o.from, rowFor(profile, i, id))) return {o, word, on, other: true, check: false, b: null};
    return {o, word, on, check, b: !on && check ? pick.plan_b : null};
  });
}
function lookLine(id) {
  const x = looked(id);
  if (!x) return '';
  const tide = x.other && tideWord(day(), x.o.from);
  if (x.other) return `<p class="line glance">${icon('eye', 20)}<span>${x.word === 'Closing out' ? 'Closed out' : 'Seen ' + (x.o.face_m == null ? '' : units(metres(x.o.face_m)))} at ${tide ? tide + ' tide, ' : ''}${esc(x.o.from)}.</span></p>`;
  const alt = !group() && (x.word === 'Closing out' || x.check) && !x.on ? answerSpot() : null, b = alt && alt !== id ? {spot: alt, from: rowFor(profile, S.day, alt)?.from} : null;
  const go = S.view === 'home' ? address('', {b: b?.spot}) : address(b?.spot ?? id), next = b ? ` Plan B: <a href="${go}">${esc(spots[b.spot].name)}</a>${b.from != null && b.from > nowHour() ? ` from ${p2(b.from)}:00` : ''}.` : x.check && !x.on ? ' No plan B within reach.' : '';
  return `<p class="line glance${x.on ? '' : ' changed'}">${icon('eye', 20)}<span><b>${x.word}</b>: ${lookSaw(x)}.${next}</span></p>`;
}
function lookSaw(x) {
  const {o} = x, by = o.source === 'cam' ? (o.live ? 'on the live webcam' : 'on the webcam') : o.source === 'video' ? 'on video' : o.by ? 'seen by ' + esc(o.by) : 'seen';
  const size = o.face_m == null ? '' : (o.face_m < .25 ? 'flat' : units(metres(o.face_m))) + ' ', said = x.on ? ', as we said' : o.said != null && x.word !== 'Closing out' ? `, we said ${units(metres(o.said))}` : '';
  return `${size}${by} at ${esc(o.from)}${said}`;
}
const shutLines = () => good().filter(r => failed(S.day, r)).map(r => { const x = looked(r.spot); return `<p class="line glance changed failed">${icon('eye', 20)}<span><a href="${address('', {b: r.spot})}">${esc(spots[r.spot].name)}</a>: ${esc(x.word.toLowerCase())}, ${lookSaw(x)}.</span></p>`; }).join('');
const listed = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
function beachWords(id, lede, pick = null) {
  const s = spots[id], d = day(), p = profile, r = rowFor(p, S.day, id), seen = lookLine(id), g = common(id), x = g ?? r, own = !g && r, open = S.view === 'home';
  const v = x.ok ? F.verdict(d, id, g ? g.who[0] : p, x, x.score) : null, gone = over(d, x.until), look = g ? g.look : v?.word === 'Look first', better = !x.ok && !finished(S.day) && !group() && !shut() && good()[0];
  const why = v ? v.caution : r.from == null || /^(Flat|(Too|A bit) (big|small|flat))/.test(whyNot(r)) ? '' : capital(F.verdict(d, id, p, r, r.score).why.replace(/^.*?[:.]( |$)/, ''));
  const reason = group() && !g ? 'Not for all of you' : whyNot(r).replace(/, [\d.]+ m$| at \d\d:\d\d$/, ''), only = g && g.who.length < crowd().length && !gone ? 'Only for ' + listed(g.who.map(x => called(x) === 'You' ? 'you' : called(x))) : '';
  return `${lede ? `<p class="lede">${lede}</p>` : ''}<h1${head(s.name)}>${open ? `<a class="forecast" href="${address(id, {h: S.timed ? D.hours[S.hour] : null})}">${esc(s.name)}${icon('chevron-right', 28)}</a>` : esc(s.name)}</h1>
    <div class="call">${x.ok ? bigScore(x.score, d.conf === 'low', look, lede && pick == null ? '' : 'Over') : ''}${x.ok && !gone ? whenLine(x.from, x.until, !lede || pick != null) : `<p class="when${/^Dangerous/.test(reason) ? ' danger' : ''}">${/^Dangerous/.test(reason) ? icon('warning', 20) : ''}<span>${esc(reason)}</span></p>`}</div>${group() && !open ? eyes() : ''}
    ${seen}${pick ? pick : only ? `<p class="line">${esc(only)}</p>` : seen ? '' : better ? `<p class="line"><a href="${open ? address('', {b: better.spot}) : address(better.spot)}">Better: ${esc(spots[better.spot].name)}${icon('chevron-right', 18)}</a></p>` : why && !(look && /^Official/.test(why)) ? `<p class="line">${say(why)}</p>` : ''}`;
}
// One screen, one answer: the picture, the tile of the day and the first row name this beach. null: no good beach, or an area
const answerSpot = (i = S.day) => { if (group()) { const p = plan(i); return p.kind === 'one' ? heart(p.people).spot : null; } const b = good(i)[0]; return b?.score >= FAIR && !failed(i, b) ? b.spot : null; };
const ownPick = () => S.pick && S.pick !== answerSpot() ? S.pick : null;
function bestLine() {
  const d = day(), many = group(), p = many && plan(), r = !many && !shut() && good()[0];
  const b = many ? together(p) && {name: p.kind === 'one' ? spots[heart(p.people).spot].name : 'Around ' + p.area, score: p.score, from: p.from, until: p.until} : r?.score >= FAIR && {name: spots[r.spot].name, score: r.score, from: r.from, until: r.until};
  if (!b) return '';
  const today = d.d === todayIso() && !finished(S.day), when = nowHour() > b.from ? 'until ' + b.until : span(b.from, b.until);
  return `<p class="line best"><a href="${address('')}">${many ? 'Best together' : 'Best'} ${today ? 'now' : onDay(d)}: ${esc(b.name)} ${b.score.toFixed(1)}, <span class="nb">${when}</span>${icon('chevron-right', 18)}</a></p>`;
}
function drawHome() {
  const d = day(), many = group(), p = many && plan(), best = !many && good()[0], none = !many && shut(), top = best?.score >= FAIR && !none && best, one = many && p.kind === 'one' && heart(p.people), mine = ownPick();
  const lead = mine ?? (top || one || (many ? together(p) ? heart(p.people) : p.people.find(x => x.spot) : best))?.spot, beach = mine || top || one;
  if (lead) { S.spot = lead; if (!S.timed) S.hour = openHour(lead); }
  let words;
  const out = !mine && !many && top && dropped();
  if (beach) words = beachWords(lead, mine ? 'Your pick' : out ? 'Plan B' : many ? `${was() ? 'Best together' : 'Together'} ${onDay(d)}${was()}` : `Best ${onDay(d)}${was()}`, mine ? bestLine() : null) + (mine ? '' : either())
    + (out ? `<p class="line glance changed">${icon('eye', 20)}<span><a href="${address('', {b: out.spot})}">${esc(spots[out.spot].name)}</a>: ${esc(out.x.word.toLowerCase())} at ${esc(out.x.o.from)}.</span></p>` : '');
  else if (many && together(p)) { const name = 'Around ' + p.area; words = `<p class="lede">${was() ? 'Best together' : 'Together'} ${onDay(d)}${was()}</p><h1${head(name)}>${esc(name)}</h1><div class="call">${bigScore(p.score, d.conf === 'low', p.people.some(x => lookFirst(S.day, x, x.who)))}${whenLine(p.from, p.until)}</div>${either()}`; }
  else if (none) { const title = `No good beach for ${NAME[profile.level].toLowerCase()} right now`; words = `<p class="lede">${aDay(d)}</p><h1 class="says">${title}</h1>${shutLines()}`; }
  else { const title = many && S.split === S.day ? 'Separate beaches' : many && p.kind === 'apart' ? 'No beach for all' : ended() && !best ? 'No sessions left' : 'No good beach'; words = `<p class="lede">${aDay(d)}</p><h1${head(title)}>${title}</h1>${many ? either() : ''}`; }
  $('answer').innerHTML = words;
  drawTools(); drawPlan(); drawList(); drawNotes(d);
  $('hour').innerHTML = (wideScreen.matches ? '<dl class="stats" id="sceneNow"></dl>' : '') + '<div class="slide axis"></div>';
  placeScene('still');
}
const ended = () => !group() && clockNow(S.day) != null && R.rank([profile], day()).some(r => r.ok);
function drawPlan() {
  const d = day(), many = group(), p = many && plan(), best = !many && good()[0], none = !many && shut(), beach = many ? p.kind === 'one' : best?.score >= FAIR && !none, early = d.conf === 'low' ? 'early' : '';
  let card = many && !beach && p.kind !== 'none' ? mates(p) : '';
  if (many ? p.kind === 'none' || p.kind === 'apart' : !beach) {
    const fine = week().filter(i => i !== S.day && !finished(i) && (many ? together(plan(i)) : (dayScore(i) ?? 0) >= FAIR)), i = fine.find(i => i > S.day) ?? fine.at(-1) ?? -1, n = i >= 0 && (many ? plan(i) : good(i)[0]), low = i >= 0 && D.days[i].conf === 'low' ? 'early' : '';
    if (!many && !best && !ended()) card += `<p class="say">${say(d.picks[profile.level].why || 'No match for your level and board.')}</p>`;
    card += !n ? none ? '' : `<p class="say">${many ? 'No other day this week suits all of you.' : 'No better day this week.'}</p>`
      : nextDay(i, i < S.day ? (many ? 'Day together' : n.score >= 5.5 ? 'Good day' : 'Better day') : many ? 'Next day together' : n.score >= 5.5 ? 'Next good day' : 'Next better day', `${relDay(D.days[i].d, false)}, ${many && n.kind === 'area' ? 'around ' + n.area : spots[many ? n.people[0].spot : n.spot].name}${none ? ' ' + span(n.from, n.until) : ''}`, n.score, !many && lookFirst(i, n) ? 'look' : low);
  }
  $('plan').innerHTML = aged() + notices(d) + card;
}
const noBeach = d => ended() ? 'No sessions left today' : 'No good beach ' + (S.day === homeDay() || /^(To|Yes)/.test(relDay(d.d)) ? lowDay(relDay(d.d)) : 'on ' + relDay(d.d));
$('answer').addEventListener('click', e => {
  if (!e.target.closest('[data-split]')) return;
  S.split = S.split === S.day ? null : S.day; memo.clear();
  drawDays(); drawHome(); keep(); focusOn($('answer').querySelector('[data-split]'));
});
$('plan').onclick = e => { const b = e.target.closest('[data-day]'); if (b) { S.pick = null; toDay(+b.dataset.day); } };
// Who goes where: a line for each of up to four people, from five on a line for each beach with their circles
function mates(p) {
  const early = day().conf === 'low' ? 'early' : '', few = p.people.length < 5, first = x => p.people.findIndex(y => y.spot === x.spot), long = few && p.people.some(x => called(x.who).length > 8);
  const lines = few ? [...p.people].sort((a, b) => first(a) - first(b)).map(x => [x]) : [...new Set(p.people.map(x => x.spot))].map(id => p.people.filter(x => x.spot === id)).sort((a, b) => !a[0].spot - !b[0].spot || b.length - a.length);
  const circles = list => `<span class="faces" aria-hidden="true">${list.map(x => face(x.who)).join('')}</span><span class="sr">${list.map(x => esc(called(x.who))).join(', ')}</span>`;
  const line = list => {
    const x = list[0], name = `<span class="nm">${few ? esc(called(x.who)) : circles(list)}</span>`;
    if (!x.spot) return `<li><p>${score(null, 'tiny')}${name}<b class="nil">No good beach</b></p></li>`;
    return `<li><a href="${address(x.spot, {p: crew.indexOf(x.who) || null})}">${score(mean(list.map(y => y.score)), 'tiny ' + (list.some(y => lookFirst(S.day, y, y.who)) ? 'look' : early))}${name}<b>${esc(spots[x.spot].name)}</b>${p.kind === 'apart' ? `<small>${clocks(x.from, x.until)}</small>` : ''}${icon('chevron-right', 16)}${track(x, list.map(y => [y.who, x.spot]))}</a></li>`;
  };
  return `<ul class="mates${few ? '' : ' by'}${long ? ' long' : ''}" id="mates" style="--n:${day().light.length}">${lines.map(line).join('')}</ul>`;
}
// Why a beach is not worth it, in a few words
function whyNot(r) {
  const p = profile;
  if (r.from == null) return day().personal.closed[r.spot]?.includes('2') ? 'Official red warning' : clockNow(S.day) != null && day().h[r.spot].some(covered) ? 'Too late for today' : 'No forecast';
  if (over(day(), r.until)) return 'The good hours are over';
  if (peakless(r.spot)) return 'No wave for your level';
  if (r.blown) return 'Wind blows out to sea';
  if (wild(S.day, r.spot, p)) return p.level === 'beginner' ? 'Current too strong' : 'Dangerous current';
  if (r.swell) return 'Could get too big';
  if (r.pull) return 'Current too strong';
  const why = F.verdict(day(), r.spot, p, r, r.score).why, size = why.match(/^(Too|A bit) (big|small|flat)\b.*?([\d.]+ m)/i);
  if (size || /^Flat/.test(why)) {
    const all = day().light.map(h => at(r.spot, hourNo(h))[0]).filter(m => m != null), big = /big/i.test(size?.[2]), edge = big ? Math.min(...all) : Math.max(...all), word = F.sizeWord(r.spot, p, edge), bit = r.score >= 1;
    if (edge < .25) return 'Flat all day';
    if (word.side !== (big ? 'big' : 'small')) return size ? `${bit ? size[1] : 'Too'} ${size[2]}, ${size[3]}` : 'Flat at the best time';
    return `${bit && /^a bit/.test(word.text) && !/^too/i.test(size?.[1] ?? '') ? 'A bit' : 'Too'} ${word.side}, ${metres(edge)}`;
  }
  if (/^No good hour: /.test(why)) return capital(why.slice(14).replace(/\.$/, ''));
  return /^The current is (dangerous|too strong)/.test(why) ? (why.includes('dangerous') ? 'Dangerous current' : 'Current too strong') : why.split(/[:.]( |$)/)[0].replace(' for you', '').replace('Not a beach for', 'Not for');
}
const alive = id => spots[id].levels.includes(profile.level);
const hue = (id, h) => perilous(id, h) && alive(id) ? 'look' : 't' + shade(id, h);
const strip = id => { const now = nowHour(), r = common(id) ?? rowFor(profile, S.day, id), look = r?.ok && (r.look ?? lookFirst(S.day, r)); return `<span class="strip" aria-hidden="true">${day().light.map(h => `<i class="${h + 1 <= now ? 't0' : look && h >= r.from && h < r.to ? 'look' : hue(id, hourNo(h))}"></i>`).join('')}</span>`; };
const clocks = (from, until) => nowHour() > from ? 'Until ' + until : `${p2(from)}<span class="mm">:00</span>\u2013${until.replace(/:00$/, '<span class="mm">:00</span>')}`;
const tone = (pairs, h) => once(`tone${S.day}|${h}|` + pairs.map(([who, id]) => crew.indexOf(who) + id), () => {
  const i = hourNo(h), v = pairs.map(([who, id]) => spots[id].levels.includes(who.level) ? R.score(who, day(), id, h)?.score ?? 0 : 0), x = mean(v);
  return {x, cls: x >= .05 && pairs.some(([who, id]) => F.danger(day(), i, id, who)) ? 'look' : 't' + tier(x)};
});
function track(r, pairs, danger) {
  const now = nowHour(), L = day().light, [who, id] = pairs[0], mine = pairs.length === 1 && who === profile;
  const block = r.from == null ? '' : `<b class="${danger ? 'look' : 't' + tier(r.score)}" style="grid-column:${Math.max(1, L.indexOf(r.from) + 1)}/span ${L.filter(h => h >= r.from && h < r.to).length || 1}"></b>`;
  return `<span class="track${day().conf === 'low' ? ' unsure' : ''}">${L.map((h, k) => block && !danger && h >= r.from && h < r.to ? '' : `<i class="${h + 1 <= now ? 't0' : mine ? hue(id, hourNo(h)) : tone(pairs, h).cls}" style="grid-column:${k + 1}"></i>`).join('')}${block}</span>`;
}
const SHORT = [[/^No good hour|never fit together/, ''], [/^Waves that come close/, 'Waves close together'], [/^Some waves that break/, 'Waves break at once'], [/^Wind blows out/, 'Wind out to sea'], [/^The good hours are over/, 'Already over']];
const brief = w => SHORT.find(([re]) => re.test(w))?.[1] ?? w.split(' and ')[0].replace(/ at this hour$| at \d.*$/, '');
// The columns of the beaches not worth it: [title, what whyNot() says, what of it is still news under this title]
const REASONS = [['Too small', /small|flat/i, w => /m$/.test(w) ? w.replace(/^.*?, /, '') : /^Flat/.test(w) ? 'Flat' : ''], ['Too big', /big/i, w => /m$/.test(w) ? w.replace(/^.*?, /, '') : ''],
  ['Dangerous current', /^(Dangerous current|Current too strong)/, () => ''],
  ['No good hour', /^(?!.*(level|beginner|expert|too easy))/i, brief], ['Not your level', /./, w => /^(Experts only|Too easy)$/.test(w) ? w : '']];
const ownTime = (who, id) => { const r = rankFor(who).find(x => x.spot === id); return r?.ok && !r.risk && !over(day(), r.until) && r.score >= FAIR ? r : null; };
const suiting = (r, all) => `<span class="faces">${all.map((x, k) => { const own = !r?.good[k] && r && ownTime(x, r.spot); return r?.good[k] ? faceIn(x, r.scores[k]) : own ? face(x).replace('class="face" title="', `class="face off" title="${span(own.from, own.until)}, `) : ''; }).join('')}</span>`;
const elsewhen = (who, id) => { const r = ownTime(who, id); return r ? `<span class="score other" title="${span(r.from, r.until)}">${r.score.toFixed(1)}<span class="sr"> out of 10, ${span(r.from, r.until)}</span></span>` : score(null); };
const RISKY = /^(Dangerous current|Current too strong|Wind blows out|Official)/;
// Why a beach suits nobody in the group: what most of them would read there alone. A danger for one of them is always named
function causeFor(r, all) {
  const was = profile, w = all.map(who => { profile = who; try { return whyNot(rankFor(who).find(x => x.spot === r.spot) ?? r); } finally { profile = was; } });
  const k = w.map(x => REASONS.findIndex(q => q[1].test(x))), most = [...k].sort((a, b) => k.filter(x => x === b).length - k.filter(x => x === a).length)[0], first = w[k.indexOf(most)], risky = w.find(x => RISKY.test(x));
  return [most, risky && !RISKY.test(first) ? brief(risky) : REASONS[most][2](first)];
}
const board = () => once('board' + S.day, () => {
  const many = group(), p = many && plan(), every = many ? shared() : ranking(), picks = many ? every.filter(r => r.ok) : good(), away = new Set(many && p.kind !== 'one' ? p.people.map(x => x.spot) : []);
  const list = picks.filter(r => !away.has(r.spot)), first = p.kind === 'one' ? list.findIndex(r => r.spot === p.people[0].spot) : -1;
  if (first > 0) list.unshift(...list.splice(first, 1));
  return {list: [...list.filter(r => !r.risk), ...list.filter(r => r.risk)], rest: every.filter(r => !picks.includes(r) && !away.has(r.spot)), away};
});
// Which beach the picture shows
const onPicture = () => S.view === 'beach' || S.pick || !group() && good()[0]?.score >= FAIR && !shut() || group() && plan().kind === 'one' ? S.spot : null;
function drawList() {
  const d = day(), many = group(), all = many ? crowd() : [profile], early = d.conf === 'low' ? 'early' : '', tiles = many && all.length < 4, {list, rest, away} = board(), bare = !list.length;
  const now = onPicture(), open = rest.length && (S.rest || bare), extra = now && !list.some(r => r.spot === now) && !away.has(now) && rest.find(r => r.spot === now);
  const row = r => {
    const fine = r.ok && r !== extra, who = many && fine ? all.filter((_, k) => r.good[k]) : all, look = many ? fine && who.some(x => lookFirst(S.day, r, x)) : fine && lookFirst(S.day, r);
    const scores = !fine ? score(null) : tiles ? all.map((x, i) => `<span class="sr">${esc(called(x))} </span>` + (r.good[i] ? score(r.scores[i], look ? 'look' : early) : elsewhen(x, r.spot))).join('') : score(r.score, look ? 'look' : early);
    const on = r.spot === now;
    return `<li><a class="row${r.risk ? ' risk' : ''}" data-spot="${r.spot}"${fine && many ? ` data-who="${who.map(x => crew.indexOf(x)).join()}"` : ''}${fine ? ` data-from="${r.from}" data-to="${r.to}" data-open="${r.open ?? bestHour(d, r, who[0])}"` : ''} href="${on ? address(r.spot, {p: null}) : address('', {b: r.spot})}"${on ? ' aria-current="true"' : ''}${on && ownPick() === r.spot ? ' data-mine="1"' : ''}>${scores}<span class="nm"><b>${esc(spots[r.spot].name)}</b>${on ? icon('chevron-right', 18) : ''}</span>${fine ? `<span class="crowd">${many && !tiles ? suiting(r, all) : ''}</span><span class="wind"></span><span class="size"></span>` : `<span class="no">${esc(many ? 'Not for all of you' : whyNot(r))}</span>`}${track(fine ? r : {}, who.map(x => [x, r.spot]), look)}</a></li>`;
  };
  const safe = list.filter(r => !r.risk), risk = list.filter(r => r.risk), kinds = new Set(risk.map(r => facts(d, r.spot, profile, r).current?.tone === 'danger' ? 'current' : 'wind'));
  const danger = kinds.size > 1 ? 'Dangerous current or wind' : kinds.has('wind') ? 'Wind out to sea' : 'Dangerous current';
  const name = (r, news) => `<li><a href="${address(r.spot, {p: null})}"${r.spot === now ? ' aria-current="true"' : ''}><span>${esc(spots[r.spot].name)}</span>${news ? `<small${/^(Dangerous current|Current too strong|Wind out|Official)/.test(news) ? ' class="flag"' : ''}>${units(say(news))}</small>` : ''}</a></li>`;
  const groups = () => {
    const sorted = REASONS.map(() => []);
    for (const r of rest) { const w = many ? null : whyNot(r), k = many ? 0 : REASONS.findIndex(x => x[1].test(w)), [n, news] = many ? causeFor(r, all) : [k, REASONS[k][2](w)]; sorted[n].push(name(r, news)); }
    return `<div class="why">${sorted.map((x, k) => !x.length ? '' : bare ? `<details data-why="${k}"${S.why.has(k) ? ' open' : ''}><summary><h3${k === 2 ? ' class="flag"' : ''}>${REASONS[k][0]}</h3><span>${x.length}</span>${icon('chevron-down', 20)}</summary><ul>${x.join('')}</ul></details>` : `<section><h3${k === 2 ? ' class="flag"' : ''}>${REASONS[k][0]}</h3><ul>${x.join('')}</ul></section>`).join('')}</div>`;
  };
  const more = `${rest.length} ${many ? (rest.length === 1 ? 'beach suits' : 'beaches suit') + ' none of you' : rest.length === 1 ? 'more beach' : 'more beaches'}`;
  $('ranking').innerHTML = `<div class="rows${tiles ? ' tiles' : many ? ' suits' : ''}${early ? ' far' : ''}${finished(S.day) ? ' ended' : ''}" style="--n:${d.light.length};--p:${tiles ? all.length : 1}">${tiles && list.length ? `<div class="heads" aria-hidden="true">${all.map(face).join('')}</div>` : ''}${safe.length ? `<ul>${safe.map(row).join('')}</ul>` : ''}${risk.length ? `<h3 class="danger">${icon('warning', 20)}${danger}</h3><ul>${risk.map(row).join('')}</ul>` : ''}${extra ? `<ul class="own">${row(extra)}</ul>` : ''}</div>
    ${rest.length && !bare ? `<button class="more" data-rest aria-expanded="${S.rest}">${more}${icon('chevron-down', 20)}</button>` : ''}${open ? groups() : ''}`;
  drawNow();
}
const arrowFor = (id, x) => x[1] == null ? '' : `<span class="way" style="rotate:${Math.round((x[3] ?? 0) + 540 - spots[id].facing) % 360}deg">${icon('arrow-up', 16)}</span>`;
const gusty = x => x[2] >= 18 && x[2] >= 1.5 * x[1];
const peril = (id, h, people = [profile]) => { for (const x of people) { if (!spots[id].levels.includes(x.level)) continue; const f = F.at(day(), h, id, x); if (f.current?.tone === 'danger') return f.current.value.split(',')[0].replace(/ current$/i, '') + ' current'; if (f.wind?.tone === 'danger') return 'Wind out to sea'; } return ''; };
// What the board says about the chosen hour: called for every step of the line, so it only changes words
function drawNow() {
  const d = day(), free = !S.timed, k = d.light.indexOf(D.hours[S.hour]);
  $('home').style.setProperty('--k', k); $('home').classList.toggle('free', free);
  for (const row of $('ranking').querySelectorAll('.row')) {
    const id = row.dataset.spot, h = free && row.dataset.open != null ? +row.dataset.open : S.hour, x = at(id, h), put = (name, html, tone) => { const el = row.querySelector('.' + name); if (el && !(name === 'crowd' && el.firstChild?.className === 'faces')) { el.innerHTML = html; if (name === 'wind') el.dataset.tone = tone || ''; } };
    row.classList.toggle('off', !free && row.dataset.from != null && !(D.hours[h] >= +row.dataset.from && D.hours[h] < +row.dataset.to));
    if (!covered(x)) { put('size', '–'); put('wind', ''); put('crowd', ''); continue; }
    const f = F.at(d, h, id, profile), range = d.conf === 'low' && F.row(d, id, profile, {spot: id, from: D.hours[h], to: D.hours[h] + 1})?.size?.range, bad = row.dataset.from != null && peril(id, h, row.dataset.who ? row.dataset.who.split(',').map(k => crew[+k]) : undefined);
    row.classList.toggle('peril', !!bad);
    put('size', units(range || metres(x[0])));
    put('wind', bad ? `${icon('warning', 16)}<span>${bad.startsWith('Wind') ? 'Wind' : 'Current'}</span>` : `<span class="sr">${say(f.wind?.value ?? '')} </span>${x[1]}${gusty(x) ? `<span class="gust">–${x[2]}</span>` : ''}${row.hasAttribute('aria-current') ? '<span class="unit">km/h</span>' : ''}${arrowFor(id, x)}`, bad ? 'danger' : gusty(x) && f.wind?.tone === 'good' ? 'ok' : f.wind?.tone);
    const seen = looked(id)?.other ? null : looked(id);
    put('crowd', row.dataset.mine ? '<span class="mine">Your pick</span>' : bad ? '' : seen ? `<span class="seen${seen.on ? ' on' : ''}">${icon('eye', 16)}${seen.word}</span>` : f.crowd ? say(f.crowd.value ?? f.crowd.text) : '');
  }
  warnHour();
}
// Under the name on the picture: this hour is dangerous, although the beach is good at others
function warnHour() {
  const box = $('answer'), id = S.spot, r = common(id) ?? rowFor(profile, S.day, id), bad = r?.ok && !finished(S.day) && peril(id, S.hour, r.who);
  box.querySelector('.at')?.remove();
  if (bad) box.querySelector('.call')?.insertAdjacentHTML('afterend', `<p class="line danger at">${icon('warning', 20)}<span>${p2(D.hours[S.hour])}:00: ${esc(capital(bad.toLowerCase()))}</span></p>`);
}
$('ranking').addEventListener('toggle', e => { const k = +e.target.dataset.why; e.target.open ? S.why.add(k) : S.why.delete(k); }, true);
const hourAt = x => { const line = $('hour').querySelector('.slide').getBoundingClientRect(), L = day().light; return hourNo(L[Math.min(L.length - 1, Math.max(0, Math.floor((x - line.left) / line.width * L.length)))]); };
$('ranking').onclick = e => {
  if (drag?.on) { drag = null; return e.preventDefault(); }
  const b = e.target.closest('[data-rest]'), row = e.target.closest('.row');
  if (b) { S.rest = !S.rest; drawList(); return focusOn($('ranking').querySelector('[data-rest]')); }
  if (!row || newTab(e)) return;
  e.preventDefault();
  choose(row.dataset.spot, e.detail && e.target.closest('.track') ? hourAt(e.clientX) : null);
};
function choose(id, h, leaf) {
  const here = id === onPicture();
  if (here && h != null) return setHour(h);
  if (h != null) S.timed = true;
  const clock = h != null ? D.hours[h] : S.timed ? D.hours[S.hour] : null;
  if (here) go(address(id, {h: clock, p: null})); else go(address('', {b: id, h: clock}), leaf && !!S.pick);
}
$('ranking').addEventListener('dragstart', e => e.preventDefault());
$('hour').addEventListener('click', e => { if (e.target.closest('.axis') && !drag?.on && e.detail) setHour(hourAt(e.clientX)); });
$('ranking').addEventListener('keydown', e => {
 const by = {ArrowUp: -1, ArrowDown: 1}[e.key], all = [...$('ranking').querySelectorAll('.row')], row = e.target.closest('.row') || all.find(x => x.hasAttribute('aria-current'));
  if (!by || !all.length || e.target.closest('.why')) return;
  const next = row ? all[all.indexOf(row) + by] : all[by > 0 ? 0 : all.length - 1];
  e.preventDefault();
  if (next) { const id = next.dataset.spot; next.focus(); choose(id, null, true); focusOn($('ranking').querySelector(`[data-spot="${id}"]`)); }
});

let chart, camTimer = 0;
// Live pictures only play where the page may load other sites: GitHub Pages or our own server
const CAN_STREAM = /^(localhost|127\.0\.0\.1|192\.168\..+|10\..+|172\.(1[6-9]|2\d|3[01])\..+|.+\.local|.+\.github\.io)$/.test(location.hostname);
const eyes = () => `<div class="glass" id="eyes" role="group" aria-label="Show this beach for">${crowd().map(p => { return `<button data-eyes="${crew.indexOf(p)}" aria-pressed="${p === profile}"><span>${esc(called(p))}</span>${tileOf(S.day, rowFor(p, S.day, S.spot), p)}</button>`; }).join('')}</div>`;
$('answer').onclick = e => {
  const b = e.target.closest('[data-eyes]');
  if (!b || crew[+b.dataset.eyes] === profile) return;
  const h = new URLSearchParams(location.hash.split('?')[1]).get('h'), left = $('eyes').scrollLeft;
  go(address(S.spot, {p: +b.dataset.eyes || null, h}), true);
  $('eyes').scrollLeft = left; const on = $('eyes').querySelector('[aria-pressed=true]');
  focusOn(on); on.scrollIntoView({block: 'nearest', inline: 'nearest'});
};
function showMine() {
  const mine = $('eyes')?.querySelector('[aria-pressed=true]'); if (!mine) return;
  const x = mine.getBoundingClientRect(), all = $('eyes').getBoundingClientRect();
  $('eyes').scrollLeft += (x.left + x.right - all.left - all.right) / 2;
}
document.fonts?.addEventListener('loadingdone', showMine);
const pin = () => { const id = onPicture(); if (!id || wideScreen.matches || S.view !== 'home') return ''; const r = common(id) ?? rowFor(profile, S.day, id); return `<button id="pin" data-top aria-label="Up to ${esc(spots[id].name)}">${r?.ok ? score(r.score) : ''}<span>${esc(spots[id].name)}</span>${icon('chevron-up', 18)}</button>`; };
const drawTools = () => { $('tools').innerHTML = pin() + `${S.view === 'home' ? `<button data-coast>${icon('map', 20)}Map</button>` : '<button data-set class="onward">Skip to next set</button>'}<button data-film aria-label="Film of the coast" title="Film of the coast">${icon('film', 20)}</button><button data-full aria-label="3D view in fullscreen" title="Fullscreen">${icon('expand', 20)}</button>`; };
function drawBeach() {
  $('answer').innerHTML = beachWords(S.spot, '');
  warnHour(); showMine();
  const s = spots[S.spot], d = day(), r = beachRow(), p = profile;
  const v = r.ok ? F.verdict(d, s.id, p, r, r.score) : null;
  chart?.destroy(); chart = null; clearInterval(camTimer);
  const beside = wideScreen.matches && (p.level === 'beginner' || (D.maps?.[s.id]?.peaks.length ?? 0) < 3);
  const checks = (tag, look) => `<${tag} class="${look}" id="checksPanel"><h2>Before you surf</h2><ul class="checks" id="checks"></ul></${tag}>`;
  const part = {
    bar: `<div id="hourbar"><h2 id="factsTitle" aria-live="polite"></h2><button id="explain" aria-controls="facts" aria-expanded="${!!S.explain}">${S.explain ? 'Hide notes' : 'Explain'}</button></div>`,
    facts: `<section class="panel" id="factsPanel" aria-labelledby="factsTitle"><div class="facts" id="facts"></div></section>`,
    hours: `<section class="panel" id="hoursPanel"><h2>Hour by hour</h2><div id="hours"></div>${v ? `<p class="limits">${say([v.limits, r.alone ? `Best for ${called(p) === 'You' ? 'you' : called(p)} alone: ${p2(r.alone.from)}:00 to ${r.alone.until}.` : alsoGood(s.id, r) && alsoGood(s.id, r) + '.'].filter(Boolean).join(' '))}</p>` : ''}</section>`,
    cam: s.cams.length ? '<section class="panel" id="camPanel" aria-label="Webcam"></section>' : '',
    map: `<section class="panel" id="mapPanel"><div id="beachmap"></div><div class="side"><h2 id="mapTitle"></h2><ul class="keys" id="keys"></ul><p id="rest"></p>${beside ? checks('div', '') : ''}</div></section>`,
    checks: beside ? '' : checks('section', 'panel'), more: '<section class="panel" id="more" aria-label="More about this beach"></section>'};
  const order = wideScreen.matches || p.level !== 'beginner' && d.d === todayIso() ? ['hours', 'cam', 'map', 'checks'] : p.level === 'beginner' ? ['map', 'checks', 'hours', 'cam'] : ['hours', 'map', 'cam', 'checks'], all = ['bar', 'facts', ...order].map(k => part[k]).join('');
  drawTools();
  $('hour').innerHTML = '<div class="slide"></div><dl class="stats" id="sceneNow"></dl>';
  $('beach').innerHTML = `<div id="notes">${aged()}${notices(d, s)}${noted(d, s) ? `<p class="note">${icon('info')}<span>${say(noted(d, s))}</span></p>` : ''}<div id="first"></div></div>
    <div class="lower${s.cams.length ? '' : ' nocam'}">${wideScreen.matches ? all : `<div class="byhour">${all}</div>`}${part.more}</div>`;
  $('explain').onclick = () => {
    S.explain = !S.explain;
    $('explain').setAttribute('aria-expanded', S.explain);
    $('explain').textContent = S.explain ? 'Hide notes' : 'Explain';
    $('facts').classList.toggle('notes', S.explain);
  };
  drawCam(); placeScene('still'); drawHours(); drawHour(); drawMore();
}
// Where a beginner may stand: the same rule as the green area on the map
const standing = (id, h, d) => { const m = D.maps?.[id], w = d.paddle?.beginner?.[id]; return !!w?.stay && !!m?.stand && at(id, h)[0] <= m.max[0] && !F.at(d, h, id, profile).stop && !(d.current?.[id]?.[h]?.[2] >= 2); };
function drawHour() {
  const s = spots[S.spot], h = S.hour, d = dayAt(s.id, h), person = profile, f = F.at(d, h, s.id, person), r = beachRow(), win = r?.ok && D.hours[h] >= r.from && D.hours[h] < r.to ? r : undefined, hour = p2(D.hours[h]) + ':00';
  markHour();
  $('factsTitle').innerHTML = `<span class="sr">At </span>${hour}`;
  $('explain').hidden = !f.ok;
  const learner = person.level === 'beginner';
  if (learner && !standing(s.id, h, d)) f.paddle = null;
  const sw = d.swell[h];
  const swell = sw?.[0] != null && {icon: 'swell', label: 'Swell at sea', value: `${metres(sw[0])}, ${Math.round(sw[1])} s, ${comp(sw[2])}`, note: 'More seconds, more power', lead: {value: sw[0].toFixed(1), unit: 'm', sub: `Every ${Math.round(sw[1])} s, from the ${F.compass(sw[2])}`}};
  const wide = d.conf === 'low' && F.row(d, s.id, person, {spot: s.id, from: D.hours[h], to: D.hours[h] + 1})?.size?.range;
  if (wide && f.size?.lead) f.size.lead = {...f.size.lead, value: wide.replace(/ m$/, ''), sub: `Most likely ${f.size.lead.value} m`};
  if (f.size && (R.score(person, d, s.id, D.hours[h])?.score ?? 0) < 1) {
    const plain = x => x?.replace(/\ba bit (big|small)\b/i, 'Too $1');
    f.size = {...f.size, note: plain(f.size.note), lead: f.size.lead && {...f.size.lead, sub: plain(f.size.lead.sub)}};
  }
  const stand = learner && !f.stop && f.paddle;
  if (f.power?.tone === 'danger') f.power = {...f.power, tone: 'care'};
  if (f.power && !stand) {
    const k = ['Gentle', 'Medium', 'Strong', 'Heavy'].indexOf(f.power.value.replace('Very strong', 'Heavy')), kj = f.power.kj, [lo, hi] = [[5, 100], [100, 280], [280, 600], [600, 3000]][k];
    const ok = {beginner: .25, intermediate: .5, advanced: .75, expert: 1}[person.level], bad = /care|danger/.test(f.power.tone);
    f.power.lead = {value: f.power.value, unit: kj && !learner && d.conf !== 'low' ? kj + ' kJ' : '', at: k / 4 + .25 * Math.min(.9, Math.max(.1, kj ? Math.log(kj / lo) / Math.log(hi / lo) : .5)), good: [ok > .5 ? .25 : 0, bad ? Math.min(ok, k / 4) : ok],
      sub: learner ? ['A soft push', 'Pushes hard', 'Breaks hard', 'Breaks very hard'][k] : swell ? `Swell ${swell.value}` : f.power.note.split(':')[0]};
  }
  const columns = (learner ? stand ? [[f.size, f.power], [f.paddle, f.shape], [f.wind, f.tide], [f.current, f.crowd]] : [[f.size, f.shape], [f.power, f.sets], [f.wind, f.tide], [f.current, f.crowd]]
    : [[f.size, f.shape, f.direction && {...f.direction, value: f.direction.value === 'Both' ? 'Left and right' : f.direction.value}], [f.power || swell, f.sets, r?.ok && f.waves], [f.wind, f.tide], [f.current, f.paddle, f.crowd]]).map(c => c.filter(Boolean));
  const lead = columns.flatMap((c, k) => c.filter((x, i) => x.lead && (!i || k === 2 && !learner)));
  const names = {size: 'Waves', direction: 'Direction', power: 'Power', waves: 'Your waves'};
  const news = x => {
    let n = x.note || '';
    if (lead.includes(x)) {
      const l = x.lead, time = l.sub?.match(/\d\d:\d\d/)?.[0];
      if (l.sub && n.startsWith(l.sub)) n = n.slice(l.sub.length); else if (time) n = n.split(/(?<=\.) /).filter(s => !s.includes(time)).join(' ');
      if (l.sub) n = n.split(/(?<=[.:]) /).filter(s => s.replace(/[.:]$/, '').toLowerCase() !== l.sub.toLowerCase()).join(' ').replace(/[.:]$/, '');
      if (l.unit && n.startsWith(`${l.value} ${l.unit}: `)) n = n.slice(`${l.value} ${l.unit}: `.length);
    }
    return capital(n.replace(/^[\s.,:;]+/, ''));
  };
  if (!learner && f.power?.kj) {
    const far = d.conf === 'low', here = `${far ? 'About ' : ''}${far ? +f.power.kj.toPrecision(1) : f.power.kj}\u00a0kJ`, sea = sw?.[0] != null && F.energy(sw[0], sw[1]);
    f.power.note += `. ${here} arrive here${sea ? `, ${sea} at sea` : ''}`;
  }
  const tone = x => x.tone === 'danger' ? 'danger' : x.tone === 'care' && x.key !== 'crowd' && !(x.key === 'paddle' && /care|danger/.test(f.current?.tone)) ? 'care' : '';
  const flag = x => tone(x) === 'danger' ? icon('warning', 20, /^Dangerous/.test(x.lead?.value ?? x.value) ? '' : 'Dangerous') : tone(x) ? '<i class="mark"><span class="sr">Watch out</span></i>' : '';
  const name = x => `<dt>${icon(x.icon, 20)}${names[x.key] || x.label}</dt>`, hint = x => { const n = news(x); return n ? `<dd class="hint">${say(n)}</dd>` : ''; };
  const pct = x => (100 * x).toFixed(1) + '%';
  const big = x => { const l = x.lead; return `<div class="lead ${x.key || ''} ${tone(x)}">${name(x)}<dd class="v">${l.value}${l.unit ? `<span class="u">${l.unit}</span>` : ''}${l.turn != null && +l.value ? `<span class="turn" style="rotate:${Math.round(l.turn)}deg">${icon('arrow-up', 24)}</span>` : ''}${tone(x) === 'danger' ? flag(x) : ''}</dd>
      <dd class="rail" aria-hidden="true">${l.at == null ? '' : `${l.good ? `<i style="left:${pct(l.good[0])};right:${pct(1 - l.good[1])}"></i>` : ''}<b style="left:${pct(l.at)}"></b>`}</dd><dd class="say">${say(l.sub)}${tone(x) === 'care' ? '<span class="sr">. Watch out</span>' : ''}</dd>${hint(x)}</div>`; };
  const small = x => `<div class="fact ${tone(x)}"><dt>${names[x.key] || x.label}</dt><dd><span>${units(say(x.value))}</span>${flag(x)}</dd>${hint(x)}</div>`;
  $('facts').innerHTML = f.ok ? (f.stop && r?.ok ? `<div class="stop ${f.stop.tone || ''}">${icon(f.stop.tone ? 'warning' : 'info', 24)}<p><b>${say(f.stop.title)}.</b> ${say(f.stop.text)}</p></div>` : '') +
    `<div class="columns" style="--r:${Math.max(...columns.map(c => c.length + (c[1]?.lead && lead.includes(c[1]) ? 1 : 0)))}">${[columns.slice(0, 2), columns.slice(2)].map(two => `<div class="half">${two.map(c => `<dl>${c.map(x => lead.includes(x) ? big(x) : small(x)).join('')}</dl>`).join('')}</div>`).join('')}</div>` : `<p class="skel">${esc(f.why)}</p>`;
  $('facts').classList.toggle('notes', !!S.explain);
  const storm = F.before(d, h, s.id, person, win).find(x => /^Thunder/.test(x.title));
  $('first').innerHTML = storm ? `<p class="note warn">${icon('warning')}<span><b>${say(storm.title)}.</b> ${say(storm.text)}</span></p>` : '';
  const link = (x, words) => `<a href="${esc(x.href)}" target="_blank" rel="noopener"${words === 'Map' ? ' aria-label="Car park on the map"' : ''}>${words}</a>`;
  const things = F.before(d, h, s.id, person, win).filter(x => !/^(Way |Where to stand)/.test(x.title) && !(f.stop?.tone === 'danger' && x.title === f.stop.title && (r?.ok || /^Too big/.test(x.title) && f.size?.tone === 'danger')));
  const thing = x => `<div class="${x.tone || ''}"><h3>${icon(x.tone === 'danger' ? 'warning' : x.icon, 20)}${x.href && x.icon !== 'parking' ? link(x, esc(x.title)) : esc(x.title)}${x.icon === 'parking' ? link(x, 'Map') : ''}</h3>${x.text ? `<p>${units(say(x.text))}</p>` : ''}</div>`;
  const bring = things.filter(x => /^(wetsuit|parking)$/.test(x.icon)), know = things.filter(x => !bring.includes(x));
  $('checks').innerHTML = know.map(x => `<li>${thing(x)}</li>`).join('') + (know.length > 2 ? `<li class="two">${bring.map(thing).join('')}</li>` : bring.map(x => `<li>${thing(x)}</li>`).join(''));
  const rest = () => { if (S.view === 'beach') { drawMap(); drawTable(); drawScene(); } };
  clearTimeout(resting);
  if (sliding) { drawScene(); resting = setTimeout(rest, 120); }
  else if (drag?.on) resting = setTimeout(rest, 90); else if (swift) {
    // The hours belong to the first picture of an opened page, or its card grows right after
    if (!shown) drawScene();
    requestAnimationFrame(() => { resting = setTimeout(rest); });
  } else rest();
}
let resting = 0;
function markHour() {
  const box = $('hours'), light = lightHours(), k = light.indexOf(S.hour);
  for (const b of box.querySelectorAll('button.h')) { const on = +b.dataset.h === S.hour; b.setAttribute('aria-pressed', on); b.tabIndex = on || k < 0 ? 0 : -1; }
  box.querySelectorAll('.c.sel').forEach(c => c.classList.remove('sel'));
  box.querySelectorAll(`.c[data-k="${k}"]`).forEach(c => c.classList.add('sel'));
  const dot = box.querySelector('.at');
  if (dot) { dot.hidden = k < 0; dot.style.cssText = `left:${hourScale(day()).x(D.hours[S.hour])}%;top:${tideLine(day())(D.hours[S.hour])}%`; }
}
// x: where a time of the day stands in % of the width, -1 and 101 outside. gone: hours that are over
function hourScale(d) {
  const light = d.light, n = light.length, now = clockNow(D.days.indexOf(d)) ?? -1;
  return {gone: light.filter(h => h + 1 <= now).length, x: t => { const u = t - light[0] + .5; return u < 0 ? -1 : u > n ? 101 : +(u / n * 100).toFixed(2); }};
}
// One at the edge or outside the light hours stands at the edge, and gives way when one inside needs the room
function tideMarks(d, light) {
  const all = d.tides.map(([t, m, k]) => ({t, m, k, x: hourScale(d).x(clockOf(t))})), inside = all.filter(m => m.x >= 0 && m.x <= 100);
  const before = all.filter(m => m.x < 0).at(-1), after = all.find(m => m.x > 100), free = m => inside.every(o => m === before ? o.x > 38 : o.x < 62);
  return [before, ...inside, after].filter(m => m && (inside.includes(m) || free(m))).map(m => `<span class="${m.x < 12 ? 'l' : m.x > 88 ? 'r' : ''}" style="--x:${Math.max(0, Math.min(100, m.x)).toFixed(1)}%">${m.k === 'high' ? 'High' : 'Low'} ${m.t}</span>`).join('');
}
// The tide at any time of the day, as % from the top: through every high and low, smooth in between. Always 0 to 4 m, so a day with little tide looks flat
const tideLine = d => once('tide' + d.d, () => {
  const turns = d.tides.map(([t, m]) => [clockOf(t), m]);
  const P = [...D.hours.map((h, i) => [h, .95 * d.sea[i] + 2.38]).filter(([h]) => turns.every(t => Math.abs(t[0] - h) >= 1)), ...turns].sort((a, b) => a[0] - b[0]);
  const rise = P.slice(1).map((p, k) => (p[1] - P[k][1]) / (p[0] - P[k][0])), slope = P.map((_, k) => { const a = rise[k - 1], b = rise[k]; return a == null ? b : b == null ? a : a * b <= 0 ? 0 : 2 * a * b / (a + b); });
  return h => {
    const k = Math.max(0, Math.min(P.length - 2, P.findIndex(p => p[0] > h) < 0 ? P.length : P.findIndex(p => p[0] > h) - 1)), w = P[k + 1][0] - P[k][0], u = Math.max(0, Math.min(1, (h - P[k][0]) / w)), v = 1 - u;
    const m = v * v * (1 + 2 * u) * P[k][1] + u * v * v * w * slope[k] + u * u * (3 - 2 * u) * P[k + 1][1] - u * u * v * w * slope[k + 1];
    return +Math.max(2, Math.min(98, 96 - 92 * m / 4)).toFixed(1);
  };
});
const SURFACE = {good: 'Smooth water', ok: 'Bumpy water', care: 'Messy water', danger: 'Blows out to sea'};
function drawHours() {
  const d = day(), s = spots[S.spot], r = beachRow(), light = d.light, n = light.length, idx = light.map(hourNo);
  const now = nowHour(), {gone, x: place} = hourScale(d), early = d.conf === 'low' ? ' early' : '';
  const face = idx.map(i => at(s.id, i)[0]), top = Math.max(0, ...face), metre = Math.min(40, 128 / top), high = tideLine(d);
  const wind = idx.map(i => covered(at(s.id, i)) ? F.at(d, i, s.id, profile).wind : null);
  const row = (at, name, make) => `<span class="lab" style="--row:${at}">${name}</span>` + idx.map((i, k) => `<span class="c${k < gone ? ' past' : ''}" data-k="${k}" style="--row:${at};--c:${k + 1}">${make(i, k)}</span>`).join('');
  const runs = [];
  wind.forEach((w, k) => { const last = runs.at(-1), tone = k < gone ? '' : w?.tone; if (last?.tone === tone) last.to++; else runs.push({tone, from: k, to: k + 1}); });
  const long = q => q.to - q.from;
  const steps = Array.from({length: 4 * n + 1}, (_, k) => k / 4), curve = 'M' + steps.map(x => `${place(light[0] - .5 + x)} ${high(light[0] - .5 + x)}`).join('L');
  const edge = now < light[0] ? 0 : Math.max(0, Math.min(100, place(now))), stops = `<stop offset="${edge}%" class="was"/><stop offset="${edge}%" class="will"/>`;
  const left = idx.slice(gone < n ? gone : 0).map(i => fit(s.id, i)), nil = left.every(x => x != null && x < .05), all0 = nil && idx.every(i => fit(s.id, i) < .05);
  $('hours').innerHTML = `<div class="hours${n > 11 ? ' long' : ''}${gone < n ? ' ahead' : ''}" style="--n:${n};--crest:${Math.round(top * metre)}px">
    ${idx.map((i, k) => `<span class="c hh${k < gone ? ' past' : ''}" data-k="${k}" style="--row:4;--c:${k + 1}">${isNow(light[k]) ? 'Now' : p2(light[k])}</span>`).join('')}
    ${nil ? `<span class="lab" style="--row:6">Score</span><span class="nil" style="--from:${all0 || gone === n ? 1 : gone + 1};--to:${n + 1}">${all0 ? '0 all day' : '0 until dark'}</span>` : row(6, 'Score', i => { const x = rated(s.id, i); return x == null ? adrift(s.id, i) ? score(null, 'tiny look') : '–' : `<span class="score tiny ${x > 0 && perilous(s.id, i) ? 'look' : 't' + tier(x) + early}"><span>${x.toFixed(1).replace(/\..*/, '<span class="dec">$&</span>')}</span></span>`; })}
    ${row(8, day().conf === 'low' ? 'Likely, m' : 'Waves, m', (i, k) => face[k] == null ? '–' : `<span class="bar" style="--v:${Math.round(face[k] * metre)}px">${face[k].toFixed(1)}</span>`)}
    ${row(10, 'Wind, km/h', i => { const w = at(s.id, i); return w[1] == null ? '–' : `<span class="wd"><span style="rotate:${Math.round((w[3] ?? 0) + 540 - s.facing) % 360}deg">${icon('arrow-up', 18)}</span>${w[1]}</span>`; })}
    ${runs.filter(q => /ok|care|danger/.test(q.tone)).map((q, k) => `<span class="run ${q.tone}${long(q) > 1 ? '' : !q.from ? ' l' : q.to === n ? ' r' : ''}" style="--from:${q.from + 1};--to:${q.to + 1}">${long(q) > (q.tone === 'danger' ? 3 : 2) ? SURFACE[q.tone] : long(q) > 1 && q.tone !== 'danger' ? SURFACE[q.tone].split(' ')[0] : ''}</span>`).join('')}
    <span class="lab" style="--row:13">Tide</span><div class="tide"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><linearGradient id="tideInk" gradientUnits="userSpaceOnUse" x2="100">${stops}</linearGradient><path d="${curve}V100H0Z"/><path class="ln" d="${curve}"/></svg>
      ${d.tides.map(([t]) => clockOf(t)).filter(t => t > light[0] - .5 && t < light[0] + n - .5).map(t => `<i class="turn${t < now ? ' past' : ''}" style="left:${place(t)}%;top:${high(t)}%"></i>`).join('')}<i class="at"></i></div>
    ${idx.map((i, k) => `<button class="h" style="--c:${k + 1}" data-h="${i}" aria-label="${p2(light[k])}:00, ${[adrift(s.id, i) ? 'wind out to sea' : fit(s.id, i) == null ? 'no data' : fit(s.id, i).toFixed(1) + ' out of 10', face[k] != null && 'waves ' + metres(face[k]), wind[k]?.value.toLowerCase()].filter(Boolean).join(', ')}"></button>`).join('')}
    <p class="tides">${tideMarks(d, light)}</p></div>`;
}
// The surveyed ground, for the beach map and the 3D scene. The map is there without it and gets its depths when it comes
let survey = {}, surveying;
const loadSurvey = () => surveying ??= fetch('survey.json?v=BUILD_ID').then(r => r.json())
  .then(x => { survey = x; if (S.view === 'beach') drawMap(); }, e => { surveying = null; throw e; });
function drawMap() {
  loadSurvey().catch(() => {});
  const s = spots[S.spot], opts = {D, survey, map: D.maps?.[s.id], spot: s, day: dayAt(s.id, S.hour), hour: S.hour, level: profile.level, score: fit(s.id, S.hour), stop: F.at(day(), S.hour, s.id, profile).stop, good: !!beachRow()?.ok, tall: chart?.tall?.key === S.day + s.id && wideScreen.matches ? Math.round(chart.tall.h) : 0};
  if (chart) chart.update(opts); else chart = beachMap($('beachmap'), opts);
  drawKeys();
  const words = $('mapPanel').querySelector('.side'), key = S.day + s.id;
  if (!wideScreen.matches) return void delete chart.tall;
  chart.tall = {key, h: Math.max(chart.tall?.key === key ? chart.tall.h : 0, Math.max(...[...words.children].map(x => x.getBoundingClientRect().bottom)) - words.getBoundingClientRect().top + 24)};
  if (chart.tall.h > $('beachmap').offsetHeight) { chart.update({tall: Math.round(chart.tall.h)}); drawKeys(); }
}
function drawKeys() {
  if (!chart) return;
  const {legend} = chart;
  $('mapTitle').textContent = (legend.some(k => k.kind === 'stand') ? 'Where to stand' : legend.some(k => k.title === 'Paddle out') ? 'Where to paddle out' : 'The beach') + ` at ${p2(D.hours[S.hour])}:00`;
  if (!legend.some(k => k.key === S.mark)) S.mark = null;
  chart.highlight(S.mark);
  const texts = k => k.kind === 'avoid' ? [...new Set(legend.filter(x => x.kind === k.kind && x.title === k.title).map(x => x.text))].filter(Boolean).join(' ') : k.text;
  const all = legend.filter(k => !['park', ...(wideScreen.matches ? [] : ['stop']), ...(profile.level === 'beginner' ? [] : ['later'])].includes(k.kind) && !(k.kind === 'avoid' && legend.find(x => x.title === k.title) !== k));
  const rank = k => k.kind === 'peak' ? 1 : ({stand: 0, stop: 0, out: 2, in: 3, current: 4, avoid: 5}[k.kind] ?? 2), order = (a, b) => rank(a) - rank(b) || (+a.n || 0) - (+b.n || 0);
  const brief = k => k.kind === 'peak' && k.quiet && !/rock|reef|rip|current|shallow|cliff/i.test(k.text), line = k => texts(k) || k.kind === 'peak';
  const lines = all.filter(line).sort(order), rest = all.filter(k => !line(k) && (k.fit || !k.named || !lines.length)).sort(order);
  const name = k => k.place && k.title === 'Paddle out' ? k.title : k.place || k.title, lead = k => k.place && k.title === 'Paddle out' ? k.place + '. ' : '';
  const look = k => [k.key === S.mark && 'on', k.quiet && 'dim'].filter(Boolean).join(' '), why = k => k.fit ? ', ' + k.fit.toLowerCase() : '';
  $('keys').innerHTML = lines.map(k => `<li class="${look(k)}"><button data-key="${esc(k.key)}" aria-pressed="${k.key === S.mark}"><b>${k.mark}<span>${esc(name(k))}${k.fit ? `<em>${esc(why(k))}</em>` : ''}</span></b>${brief(k) || !texts(k) ? '' : `<small>${say(lead(k) + texts(k))}</small>`}</button></li>`).join('');
  $('rest').innerHTML = rest.map(k => `<button class="${look(k)}" data-key="${esc(k.key)}" aria-pressed="${k.key === S.mark}">${k.mark}<span>${esc(k.title + why(k))}</span></button>`).join('');
  $('beachmap').querySelector('.bm-say')?.remove();
  const k = !wideScreen.matches && all.find(k => k.key === S.mark), words = k && [k.fit && k.fit + '.', lead(k) + texts(k)].filter(Boolean).join(' ');
  if (k) $('beachmap').insertAdjacentHTML('beforeend', `<div class="bm-say${chart.low(k.key) ? ' top' : ''}"><b>${esc(name(k))}</b>${words ? `<p>${say(words)}</p>` : ''}</div>`);
}
// A mark on the map and its line belong together: a tap on one lights up both
function pinMark(key, seek) {
  const was = document.activeElement?.dataset?.key, side = $('mapPanel').querySelector('.side');
  S.mark = S.mark === key ? null : key;
  drawKeys();
  if (was) focusOn(side.querySelector(`[data-key="${CSS.escape(was)}"]`));
  const seen = seek === 'map' ? $('beachmap') : wideScreen.matches && side.querySelector('.on');
  if (S.mark && seen) seen.scrollIntoView({block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth'});
}
const THRIFTY = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '');
function camera(c, own) {
  const s = spots[S.spot], w = s.watched, today = own && w?.date === todayIso() && day().d === w.date, then = today && day().h[S.spot][hourNo(+w.time.slice(0, 2))]?.[0];
  const seen = today ? [w.face_m != null && metres(w.face_m), w.people != null && ['quiet', 'medium crowd', 'busy', 'crowded'][F.packed([w.people])]].filter(Boolean).join(', ') : '';
  const player = CAN_STREAM && (c.embed || !c.live);
  clearInterval(camTimer);
  if (c.refresh && player && !c.embed) camTimer = setInterval(() => { const f = $('camframe'); if (f && !document.hidden) f.src = c.url; }, c.refresh * 6e4);
  return {view: (player ? `<iframe id="camframe" loading="lazy" src="${esc(c.url)}" title="${esc(c.place)}: ${esc(c.shows)}" allow="autoplay; fullscreen"></iframe>` : ''),
    link: (c.video && !(c.embed && CAN_STREAM) ? `<a class="play" href="${esc(c.video)}" target="_blank" rel="noopener">${icon('play', 20)}Watch live</a>` : !player ? `<a class="play" href="${esc(c.page)}" target="_blank" rel="noopener">${icon('external', 20)}Open the webcam</a>` : ''),
    words: seen ? `<p>${units(say(seen))} <span class="soft">at ${w.time}${then && w.face_m != null ? `, forecast ${metres(then)}` : ''}</span></p>` : ''};
}
function drawCam() {
  const s = spots[S.spot], own = s.cams.filter(c => !c.nearby), near = s.cams.filter(c => c.nearby), all = [...own, ...near];
  if (!all.length) return;
  const place = c => c.nearby ? own.length ? 'Nearby' : near.length > 1 ? c.label : 'Nearby: ' + c.label : own.length > 1 ? c.label : s.name;
  const k = Math.min(S.side || 0, all.length - 1), c = camera(all[k], !all[k].nearby);
  $('camPanel').innerHTML = `<div class="view${c.view ? '' : ' none'}">${c.view}</div><div class="under">${all.length > 1 ? `<div class="tabs" role="group" aria-label="Webcam">${all.map((x, i) => `<button data-side="${i}" aria-pressed="${i === k}">${esc(place(x))}</button>`).join('')}</div>` : `<b>${esc(place(all[k]))}</b>`}${c.words}${c.link}</div>`;
}
function drawTable() {
  const box = $('table');
  if (!box) return;
  const d = day(), s = spots[S.spot], idx = d.light.map(hourNo), h = d.h[s.id];
  const now = nowHour(), kind = i => [i === S.hour && 'sel', D.hours[i] + 1 <= now && 'past'].filter(Boolean).join(' ');
  const groups = [[['Your score', i => rated(s.id, i)?.toFixed(1)]],
    [['Wave size, m', i => h[i][0]?.toFixed(1)], ['Period, s', i => h[i][5] ? Math.round(h[i][5]) : null], ['Energy, kJ', i => d.energy?.[s.id][i]], ['Sets every, min', i => { const x = d.rhythm?.[s.id][i]; return x && Math.round(x[0]); }]],
    [['Wind, km/h', i => h[i][1]], ['Gusts, km/h', i => h[i][2]], ['Wind from', i => h[i][3] == null ? null : comp(h[i][3])]],
    [['Tide, m', i => (.95 * d.sea[i] + 2.38).toFixed(1)], ['Swell at sea, m', i => d.swell[i]?.[0]?.toFixed(1)], ['Swell period, s', i => d.swell[i]?.[1] && Math.round(d.swell[i][1])], ['Swell energy, kJ', i => d.swell[i]?.[0] != null && F.energy(d.swell[i][0], d.swell[i][1])], ['Swell from', i => d.swell[i]?.[2] == null ? null : comp(d.swell[i][2])]],
    [['Current', i => d.current && ['weak', 'medium', 'strong', 'danger'][d.current[s.id][i]?.[2]]], ['Crowd', i => { const c = d.crowd?.[s.id][i]; return c && ['quiet', 'medium', 'busy', 'crowded'][F.packed(c)]; }], ['Air, °C', i => d.air[i]]]];
  box.innerHTML = `<table style="--n:${idx.length}"><thead><tr><th>Hour</th>${idx.map(i => `<th scope="col" class="${kind(i)}">${p2(D.hours[i])}</th>`).join('')}</tr></thead>${groups.map(rows => `<tbody>${rows.map(([t, get]) => `<tr><th scope="row">${t}</th>${idx.map(i => `<td class="${kind(i)}">${get(i) ?? '–'}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')}</table>`;
  showHour();
}
function showHour() {
  const box = $('table'), cell = box?.querySelector('th.sel');
  if (cell) box.scrollLeft = cell.offsetLeft - box.querySelector('th').offsetWidth - cell.offsetWidth;
}
const doors = list => list.map(([id, sign, title, hint, body]) => `<button data-door="${id}" aria-expanded="${S.door === id}" aria-controls="d-${id}">${icon(sign, 20)}<span><b>${title}</b><small>${hint}</small></span>${icon('chevron-down', 20)}</button><div class="behind" id="d-${id}"${S.door === id ? '' : ' hidden'}>${body}</div>`).join('');
function drawMore() {
  const s = spots[S.spot], d = day(), m = s.more || {}, noon = middle(12, 12), seen = [...D.diary].filter(o => o.spot === s.id).reverse(), last = seen[0];
  const kv = list => `<dl class="kv">${list.filter(x => x[1] != null && x[1] !== '').map(([k, v]) => `<div><dt>${k}</dt><dd>${units(say(v))}</dd></div>`).join('')}</dl>`;
  const guide = [['Good to know', `${s.good} ${s.tip}`], ['How to tell if it is good', profile.level !== 'beginner' && m.plan_b], ['Where to look from', m.check?.replace(/ ?No cam[^.]*\./, '').replace(/ ?\(?-?\d+\.\d{3,}, ?-?\d+\.\d{3,}\)?/g, '')], ['Sand', m.sand], ['Getting there', m.access], ['Crowd', m.crowd]].filter(x => x[1]);
  $('more').innerHTML = doors([
    ['hours', 'list', 'All numbers', 'Every value for every hour', kv([['Tides', d.tides.map(([t, z, k]) => `${k === 'high' ? 'High' : 'Low'} ${t}`).join(', ')], ['Water and air', d.water == null ? null : `${d.water} °C${d.air[noon] == null ? '' : `, ${d.air[noon]} °C`}`], ['Rain', d.rain + ' mm']]) + '<div class="wide" id="table" tabindex="0" role="region" aria-label="All numbers by hour"></div>'],
    ['guide', 'map', 'Beach guide', 'Sand, access, crowd', `<div class="guide">${guide.map(([t, x]) => `<section><h3>${t}</h3><p>${say(x)}</p></section>`).join('')}</div>`],
    ['seen', 'users', 'Surf reports', last ? `${seen.length}, the last ${relDay(last.date, false).replace(/^[TY]/, x => x.toLowerCase())}` : 'None yet', last ? `<ul class="plain">${seen.slice(0, 3).map(sighting).join('')}</ul><p><a href="#/log">All reports, and how good the forecast was</a></p>` : '<p>Nobody has reported from this beach yet, so its wave sizes are less certain.</p>']]);
  drawTable();
}
$('beach').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.h != null) pickHour(+b.dataset.h);
  else if (b.dataset.door) {
    S.door = S.door === b.dataset.door ? null : b.dataset.door;
    for (const x of $('more').querySelectorAll('[data-door]')) { const on = x.dataset.door === S.door; x.setAttribute('aria-expanded', on); $('d-' + x.dataset.door).hidden = !on; }
    showHour();
  }
  else if (b.dataset.key) pinMark(b.dataset.key, 'map');
  else if (b.dataset.side != null) { S.side = +b.dataset.side; drawCam(); focusOn($('camPanel').querySelector(`[data-side="${S.side}"]`)); }
};
$('hero').onclick = e => {
  const b = e.target.closest('button');
  if (b && 'top' in b.dataset) scrollTo({top: 0, behavior: calm.matches ? 'auto' : 'smooth'});
  else if (b && 'set' in b.dataset) $('nextSet').click();
  else if (b && 'coast' in b.dataset) openScene(true);
  else if (b && 'film' in b.dataset) { openScene(false); film(true); }
  else if (b ? 'full' in b.dataset : S.view === 'beach' && e.target.matches('.over,#answer')) openScene(false);
};
$('share').onclick = () => share($('share'));

const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const TOWN = {Arrifana: 'Aljezur'}, areaOf = s => D.people.spots[s.id].area || '';
// Is the word the start of the name, but for one letter?
function nearly(q, name) {
  let row = [...Array(name.length + 1).keys()];
  for (let i = 1; i <= q.length; i++) row = row.reduce((out, up, j) => (out.push(j ? Math.min(up + 1, out[j - 1] + 1, row[j - 1] + (q[i - 1] !== name[j - 1])) : i), out), []);
  return Math.min(...row) <= 1;
}
function matches(text) {
  const all = [...D.spots].sort((a, b) => a.name.localeCompare(b.name)), q = fold(text), short = q.replace(/^praia( d[aoe]s?)? (?=.)/, '').replace(/(?<=.) (beach|strand|playa|plage)$/, '');
  if (!q) return all;
  const starts = (words, x) => (' ' + fold(words)).includes(' ' + x);
  const rank = s => { const n = fold(s.name); return n.startsWith(short) ? 0 : starts(n, short) ? 1 : short.length > 1 && n.includes(short) ? 2 : starts(`${areaOf(s)} ${TOWN[areaOf(s)] || ''}`, short) ? 3 : short.length > 3 && nearly(short, n) ? 4 : 9; };
  const found = all.map(s => [rank(s), s]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]), sure = found.filter(x => x[0] < 4);
  return (sure.length ? sure : found).map(x => x[1]);
}
let on = -1;
function drawFound() {
  const text = $('findText').value, list = matches(text), many = group(), rows = many ? shared() : ranking(), all = crowd();
  on = text.trim() && list.length ? 0 : -1;
  $('found').innerHTML = list.map((s, k) => {
    const r = rows.find(x => x.spot === s.id), who = many ? all.filter((_, i) => r?.good[i]) : [], lead = who.length && !who.includes(profile) ? who[0] : profile, area = areaOf(s);
    return `<li role="option" id="found${k}" aria-selected="${k === on}"><a tabindex="-1" data-spot="${s.id}" href="${address(s.id, {p: crew.indexOf(lead) || null, h: null})}">${many ? '' : tileOf(S.day, r, profile)}<b>${esc(s.name)}</b>${many ? suiting(r, all) : area && area !== s.name ? `<small>${esc(area)}</small>` : ''}</a></li>`;
  }).join('') || `<li class="none">No beach called “${esc(text.trim())}”</li>`;
  $('found').scrollTop = 0; mark(on);
}
function mark(k) {
  const rows = $('found').querySelectorAll('[role=option]');
  rows[on]?.setAttribute('aria-selected', 'false'); on = k; rows[on]?.setAttribute('aria-selected', 'true'); rows[on]?.scrollIntoView({block: 'nearest'});
  if (rows[on]) $('findText').setAttribute('aria-activedescendant', rows[on].id); else $('findText').removeAttribute('aria-activedescendant');
}
function openFind() {
  if ($('finder').open) return;
  $('findText').value = ''; drawFound(); $('finder').showModal(); $('findText').focus(); $('found').scrollTop = 0;
}
$('find').onclick = $('findMap').onclick = openFind;
$('findText').oninput = drawFound;
$('finder').addEventListener('keydown', e => {
  e.stopPropagation();
  const n = $('found').querySelectorAll('[role=option]').length, by = {ArrowDown: 1, ArrowUp: -1}[e.key];
  if (by && n) { e.preventDefault(); mark(on < 0 ? (by > 0 ? 0 : n - 1) : (on + by + n) % n); }
  else if (e.key === 'Enter' && e.target.id === 'findText') { e.preventDefault(); $('found').querySelector('[aria-selected=true] a')?.click(); }
});
$('finder').addEventListener('click', e => {
  const a = e.target.closest('a[data-spot]');
  if (a && !newTab(e)) {
    $('finder').close();
    if (S.mode === 'full') { e.preventDefault(); selectBeach(a.dataset.spot); }
  } else if (e.target === $('finder') || e.target.closest('#findClose')) $('finder').close();
});
addEventListener('popstate', () => $('finder').close());
document.addEventListener('keydown', e => { if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input:not([type=range]),textarea') && !$('find').hidden) { e.preventDefault(); openFind(); } });
visualViewport?.addEventListener('resize', () => $('finder').style.setProperty('--seen', visualViewport.height + 'px'));
const pickHour = h => hold(() => setHour(h), () => $('hoursPanel'));
document.addEventListener('keydown', e => {
  const by = {ArrowLeft: -1, ArrowRight: 1}[e.key], cell = e.target.closest?.('button.h');
  if (!by || (S.mode === 'full' ? S.overview || $('finder').open || e.target.type === 'range' : S.view !== 'beach' && S.view !== 'home' || !(cell || e.target === $('main') || e.target === document.body || $('days').contains(e.target) || e.target.closest('.row'))) || e.altKey || e.metaKey || e.ctrlKey) return;
  if (S.mode === 'full') { const idx = lightHours(), h = idx[idx.indexOf(S.hour) + by]; e.preventDefault(); if (h != null) setHour(h); return; }
  e.preventDefault();
  if (!day().light.includes(D.hours[S.hour + by])) return;
  if (S.view === 'beach') pickHour(S.hour + by); else setHour(S.hour + by);
  if (cell) focusOn($('hours').querySelector(`[data-h="${S.hour}"]`));
});
// A finger or the mouse can be drawn across the hours. Up and down still scrolls the page (touch-action in app.css)
let drag = null;
const columnAt = x => { const all = [...$('hours').querySelectorAll('button.h')]; return +(all.find(b => x < b.getBoundingClientRect().right) || all.at(-1)).dataset.h; };
for (const [id, zone, find, set] of [['ranking', '.rows', hourAt, setHour], ['hour', '.axis', hourAt, setHour], ['beach', '.hours', columnAt, pickHour]]) {
  $(id).addEventListener('pointerdown', e => { drag = e.isPrimary && !e.button && e.target.closest(zone) ? {x: e.clientX, y: e.clientY} : null; });
  $(id).addEventListener('pointermove', e => {
    if (!e.buttons || !drag || !e.isPrimary) return;
    if (!drag.on) {
      if (Math.abs(e.clientX - drag.x) < 8 || Math.abs(e.clientX - drag.x) < Math.abs(e.clientY - drag.y)) return;
      drag.on = true; (id === 'beach' ? $('hours') : $(id)).setPointerCapture(e.pointerId);
    }
    const h = find(e.clientX);
    if (h !== S.hour) set(h);
  });
  $(id).addEventListener('pointercancel', () => { drag = null; });
}
$('beach').addEventListener('pointerup', () => { drag = null; });
$('beach').addEventListener('bm-legend', () => drawKeys());
$('beach').addEventListener('bm-select', e => pinMark(e.detail.key, 'keys'));
for (const [type, on] of [['mouseover', true], ['mouseout', false]]) $('beach').addEventListener(type, e => { const k = e.target.closest?.('[data-key]'); if (k) chart?.highlight(on ? k.dataset.key : S.mark); });
$('back').addEventListener('click', e => {
  if (newTab(e) || history.state?.from !== $('back').getAttribute('href')) return;
  e.preventDefault(); history.back();
});
async function share(b) {
  const s = spots[S.spot], q = new URLSearchParams({d: day().d, h: D.hours[S.hour]});
  const url = location.href.split('#')[0] + '#/' + s.id + '?' + q;
  const text = `${s.name}, ${dayName(day().d, {weekday: 'short', day: 'numeric', month: 'short'})}, ${p2(D.hours[S.hour])}:00`;
  const say = (what, brief) => {
    b.was ??= b.innerHTML; b.style.minWidth = b.offsetWidth + 'px'; $('said').textContent = what;
    b.textContent = matchMedia('(min-width:600px)').matches ? what : brief;
    clearTimeout(saying); saying = setTimeout(() => { b.innerHTML = b.was; $('said').textContent = ''; }, 3000);
  };
  try { if (navigator.share) return await navigator.share({text, url}); await navigator.clipboard.writeText(text + '\n' + url); say('Link copied', 'Copied'); }
  catch (err) { if (err.name !== 'AbortError') say('Copy the page address', 'Not copied'); }
}
let saying = 0;

// The notes are written for the model too. A surfer gets the waves, the ride and the people, not how it was measured
const METHOD = /\b(model|forecast|reader|camera|horizon|plus or minus|measured|corrected|noted|pictures?|video|scale|unclear|by eye|time not given|placed|table|one look|counted|narrow view|against the sun|the people count)\b|^(closed|open) \d/i;
const COUNTS = /,? ?(about )?(half the waves open, half closing|\d+ of \d+ (clear )?waves (open|closed)( out)?|\d+ closed( out)?|\d+ in(?= *$)|(waves )?mostly closing( about \d+ m out)?|(about )?\d+ people out|two people out|almost nobody out|nobody in|\d+ in the water)(?=[,.]| *$)/gi;
function seenAs(o) {
  const all = o.notes || '', plain = s => s.replace(/ ?\([^)]*\)/g, '').split(/(?<=\.) +/).filter(x => x && !METHOD.test(x)), cut = s => capital(s.replace(/^[,: ]+|[,: ]+$/g, ''));
  const people = o.crowd == null ? '' : o.crowd ? `${['Quiet', 'Medium crowd', 'Busy', 'Crowded'][F.packed([o.crowd])]}.` : 'Nobody in the water.';
  if (o.source !== 'cam') { const said = plain(all).join(' '); return [said, /\bcrowd/i.test(said) ? '' : people].filter(Boolean).join(' '); }
  const main = all.match(/main sets (\d+) closed, (\d+) open/i), [closed, open] = main ? main.slice(1).map(Number) : [o.waves_closed, o.waves_open], n = closed + open;
  const side = all.match(/(\d+) lefts?, (\d+) rights?/), L = side && +side[1], share = side && Math.max(L, side[2]) / (L + +side[2]), ride = all.match(/\bride[^.]*?(\d+) to (\d+) s\b/);
  const way = side && share >= .65 ? `${share === 1 ? 'All' : share >= .85 ? 'Almost all' : 'Mostly'} ${L > side[2] ? 'lefts' : 'rights'}` : '', rides = ride ? `rides of ${ride[1]} to ${ride[2]} seconds` : '';
  let short = (o.short || '').replace(/^seen live \d\d:\d\d to \d\d:\d\d/i, '').replace(/ (at|near) (\d\d:\d\d|low tide)/g, '').replace(/\d+ of \d+ waves closed, both main sets/, 'both main sets closed').replace(/\.$/, '');
  if (n || people) short = short.replace(COUNTS, '');
  const few = {two: 2, three: 3, four: 4, five: 5, six: 6};
  short = short.replace(/(?:about )?(\d+|two|three|four|five|six) people out/i, (_, x) => ['quiet', 'medium crowd', 'busy', 'crowded'][F.packed([few[x.toLowerCase()] ?? +x])]);
  if (way) short = short.replace(/,? ?mostly (lefts|rights)/, '');
  return [cut(short), n >= 3 ? `${open} of ${n} ${main ? 'main sets' : 'waves'} stayed open` : '', cut([way, rides].filter(Boolean).join(', ')), !short && !n ? plain(all).join(' ').replace(/\.$/, '') : '', people.slice(0, -1)].filter(Boolean).join('. ').replace(/([^.])$/, '$1.');
}
const howSeen = o => o.surfed ? 'surfed' : {cam: 'webcam', video: 'video'}[o.source] ?? 'seen', starsOf = o => Object.entries(o.ratings || {}).map(([l, n]) => `${n} of 5 stars for ${l === 'advanced' ? 'advanced surfers' : l + 's'}`);
const seenOn = o => `<b>${dayName(o.date, {weekday: 'short', day: 'numeric', month: 'short'})}, ${esc(o.from)}</b>`;
function sighting(o) {
  const top = 4, text = seenAs(o);
  return `<li class="obs"><span>${seenOn(o)} <span class="soft">${howSeen(o)}${o.by && o.source !== 'cam' ? ' by&nbsp;' + esc(o.by) : ''}${starsOf(o).map(x => ', ' + x).join('')}</span></span>
    ${text ? `<p>${say(text)}</p>` : ''}${o.face_m == null ? '' : `<div class="cmp"><span>Seen</span><i style="width:${Math.min(100, o.face_m / top * 100)}%"></i><span>${o.face_m < .25 ? 'flat' : metres(o.face_m)}</span>${o.said == null ? '' : `<span>Forecast</span><i class="f" style="width:${Math.min(100, o.said / top * 100)}%"></i><span>${metres(o.said)}</span>`}</div>`}</li>`;
}
const bigger = x => Math.abs(x) < .05 ? 'as forecast' : `<b>${Math.abs(x).toFixed(1)}</b> m ${x < 0 ? 'smaller' : 'bigger'}`;
const reach = 1;
// One mark for each report on a line from smaller to bigger than forecast, in up to three rows
function gaps(list) {
  const last = [-9, -9, -9];
  return list.map(o => ({o, x: Math.max(-1, Math.min(1, (o.face_m - o.said) / reach)), cam: o.source === 'cam'})).sort((a, b) => a.x - b.x).map(({o, x, cam}) => {
    const row = Math.max(0, last.findIndex(was => x - was >= .09)); last[row] = x;
    return `<i class="${cam ? 'cam' : ''}" style="left:${(50 + 50 * x).toFixed(1)}%;translate:0 ${[0, -10, 10][row]}px" title="${dayName(o.date, {day: 'numeric', month: 'short'})}, ${cam ? 'webcam' : 'at the beach'}: ${metres(o.face_m)}, forecast ${metres(o.said)}"></i>`;
  }).join('');
}
function report(o) {
  return `<li><p>${seenOn(o)} ${howSeen(o)}${o.by && o.source !== 'cam' ? ' by ' + esc(o.by) : ''}</p><p>${say(seenAs(o) + starsOf(o).map(x => ` ${x}.`).join(''))}</p>
    <p class="sizes">${o.face_m == null ? '' : `<b>${o.face_m < .25 ? 'Flat' : units(say(metres(o.face_m)))}</b>${o.said == null ? '' : `, forecast ${units(say(metres(o.said)))}`}`}</p></li>`;
}
function drawLog() {
  const open = new Set([...$('log').querySelectorAll('details[open]')].map(x => x.id)), fold = (id, cls = '') => `<details id="${id}" class="${cls}"${open.has(id) ? ' open' : ''}>`;
  const q = D.score, sized = o => o.face_m != null && o.said != null, L = [...D.diary].reverse();
  const [miss, n, from] = q.blind ? [q.blind_miss, q.blind, 'at the beach'] : q.checks ? [q.miss, q.checks, 'from the beach'] : [q.cam_miss, q.cam_sized, 'from webcams'];
  const beaches = D.spots.map(s => ({s, all: L.filter(o => o.spot === s.id)})).filter(x => x.all.length).map(x => ({...x, seen: x.all.filter(sized)}))
    .map(x => { const own = x.seen.filter(o => o.source !== 'cam'), by = own.length ? own : x.seen; return {...x, off: by.length && mean(by.map(o => o.face_m - o.said))}; })
   .sort((a, b) => b.seen.length - a.seen.length || Math.abs(a.off) - Math.abs(b.off));
  const key = (cls, name, x, many) => many ? `<li><i class="${cls}"></i>${name}, ${x.toFixed(1)} m off</li>` : '';
  const missing = [D.stale && `Not updated this time: ${esc(Object.keys(D.stale).join(', '))}.`, day()?.warnings == null && 'Official sea warnings are not loaded: <a href="https://www.ipma.pt" target="_blank" rel="noopener">ipma.pt</a>'].filter(Boolean);
  $('log').innerHTML = `<header><h1>${n ? `About ${miss.toFixed(1)} m off` : 'No reports yet'}</h1>
      <p>${n ? `The average gap between our wave size and the real one, in ${n} report${n === 1 ? '' : 's'} ${from}.` : 'As soon as somebody reports a wave size, it stands here beside our forecast.'}</p><p class="soft">Forecast from ${made()}</p></header>
    ${aged()}${missing.map(x => `<p class="note care">${icon('info')}<span>${x}</span></p>`).join('')}
    ${beaches.length ? `<section class="gaps"><header><h2>Beach by beach</h2><ul class="key">${key('', 'At the beach', q.miss, q.checks)}${key('cam', 'Webcam', q.cam_miss, q.cam_sized)}</ul></header>
      <div class="axis" aria-hidden="true"><p><span>${reach} m smaller</span><span>As forecast</span><span>${reach} m bigger</span></p></div>
      <ul>${beaches.map(({s, all, seen, off}) => `<li>${fold('l-' + s.id)}<summary><span class="nm"><b>${esc(s.name)}</b> <small>${all.length} report${all.length === 1 ? '' : 's'}${seen.length && seen.length < all.length ? `<span class="mm">, ${seen.length} with a size</span>` : ''}</small></span><span class="line" aria-hidden="true">${gaps(seen)}</span><span class="off">${seen.length ? bigger(off) : 'no size'}</span>${icon('chevron-down', 20)}</summary><ul>${all.map(report).join('')}</ul></details></li>`).join('')}</ul>
      <p class="after">${q.blind ? '' : 'Compared afterwards, with the weather as it was: a forecast for tomorrow can be further off. '}Every report corrects the next forecast for its beach.</p></section>` : ''}
    ${fold('l-sources', 'from')}${sources()}</details>`;
}
const made = () => new Date(D.fetched || D.built).toLocaleString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
function drawFoot() { $('foot').innerHTML = `<a href="#/log">Forecast from ${made()}</a>`; }
const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`, CC = link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0');
const sources = () => `<summary>Sources${icon('chevron-down', 20)}</summary><div>
  <section><h3>Waves and wind</h3><p>Météo-France, DWD, ECMWF and NOAA via ${link('https://open-meteo.com/', 'Open-Meteo')} (${CC}), recalculated for each beach.</p></section>
  <section><h3>Pictures from above</h3><p>Local land imagery cropped, resampled, masked, compressed and shaded from ${link('https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d', 'Ortofotos 2025')}. Fonte: Direção-Geral do Território (DGT), ${CC}. Satellite view contains modified Copernicus Sentinel data 2025, and paddle-out lines and sandbanks modified Copernicus Sentinel data 2022–2026.</p></section>
  <section><h3>Sea floor and land</h3><p>Beach terrain adapted from 2011 DGT and APA coastal LiDAR via IHPT and EMODnet (590_HR_Lidar_Sul and Algarve) and EMODnet DTM 2024, ${CC}. Gaps include Copernicus DEM GLO-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the EU and ESA. Not for navigation.</p></section>
  <section><h3>Map</h3><p>Map data © ${link('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')}. Regional terrain via ${link('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Mapzen')}, produced using Copernicus data and information funded by the European Union (EU-DEM).</p></section></div>`;

let updateOcean, sea, sceneOpen = false, sceneGone = '', unloading = false;
addEventListener('pagehide', () => unloading = true); addEventListener('pageshow', () => unloading = false);
const graphics = async () => {
  const [{prepare, createRenderer}, {createSurf}, {createSea}, {createOutline}] = await Promise.all([import('./gpu/renderer.js'), import('./gpu/surf.js'), import('./gpu/sea.js'), import('./gpu/outline.js'), import('./gpu/lip.js')]), kit = await prepare('gpu/', 'BUILD_ID');
  if (!kit) throw new Error('This browser has no WebGPU');
  // A phone may take the graphics card away in the background: open the page again. A crash or a second loss within two minutes would only come back
  kit.device.lost.then(e => {
    if (unloading) return;
    let last = 0; try { last = +sessionStorage.getItem('gpu-lost') || 0; sessionStorage.setItem('gpu-lost', Date.now()); } catch {}
    if (e.reason !== 'destroyed' && Date.now() - last > 120000) return void (document.hidden ? addEventListener('visibilitychange', () => location.reload(), {once: true}) : location.reload());
    console.warn('3D view lost:', e.reason, e.message);
    updateOcean = null; sceneOpen = false; sceneGone = 'The 3D view stopped. Everything else works.';
    $('ocean').hidden = true; $('scene').classList.remove('wait'); $('status').hidden = false; $('status').textContent = sceneGone;
  });
  const {profile} = new URLSearchParams(location.search).has('profile') ? await import('./gpu/profile.js') : {};
  return (T, canvas) => {
    const renderer = Object.assign(createRenderer(T, canvas, kit), {simulate: createSurf, windSea: createSea, outline: createOutline});
    profile?.(renderer);
    return renderer;
  };
};
// A page kept from before an update meets files from after it: look for a new page, once in ten minutes
async function outdated() {
  try {
    if (!navigator.gpu || Date.now() - sessionStorage.getItem('gpu-outdated') < 600000) return false;
    sessionStorage.setItem('gpu-outdated', Date.now());
  } catch { return false; }
  const page = await fetch(location.pathname, {cache: 'reload'}).then(r => r.ok && r.text(), () => '');
  if (!page || page.includes("'gpu/', 'BUILD_ID'")) return false;
  location.reload();
  return true;
}
function loadSea() {
  return sea ??= (navigator.gpu ? Promise.all([import('./ocean.js'), loadSurvey(), import('https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.core.min.js'), graphics()]) : Promise.reject(Error('no WebGPU')))
    .then(([{oceanScene}, , three, draw]) => {
      updateOcean = oceanScene(three, $('ocean'), () => { sceneOpen = true; $('scene').classList.remove('wait'); drawScene(); if (S.film) film(true); }, draw,
        {$, D, S, at, day, TOWNS, drawMarks, selectBeach, showRegion, swellMap, survey});
      $('ocean').hidden = false; drawScene();
    })
    .catch(async e => { console.warn('3D view:', e); if (await outdated()) return; sea = null; S.film = false; $('ocean').hidden = true; $('status').hidden = false; $('status').textContent = navigator.gpu ? `The 3D view can’t load right now. Everything else works. (${String(e?.message ?? e).split(': http')[0].slice(0, 160)})` : 'The 3D view needs a newer browser, on an iPhone iOS 26. Everything else works.'; });
}
const whenCalm = run => updateOcean?.flying?.() ? setTimeout(whenCalm, 150, run) : run();
function film(on) {
  S.film = on && S.mode === 'full';
  if (S.film && !sceneOpen) return;
  $('scene').toggleAttribute('data-film', S.film); $('cinema').hidden = !S.film;
  updateOcean?.cinema(S.film);
  if (S.film) focusOn($('cinema')); else if (S.mode === 'full') { drawScene(); focusOn($('film')); }
}
$('film').onclick = () => film(true);
$('cinema').onclick = () => film(false);
function placeScene(mode) {
  const box = $('scene');
  if (S.film) film(false);
  S.mode = mode;
  for (const id of ['top', 'main', 'foot']) $(id).inert = mode === 'full';
  const card = $(mode === 'full' ? 'board' : 'card');
  if ($('days').parentNode !== card) card.prepend($('days'));
  box.hidden = !mode;
  $('ocean').tabIndex = mode === 'still' ? -1 : 0;
  if (mode === 'still' && THRIFTY && !updateOcean) mode = S.mode = null, box.hidden = true;
  if (!mode) { if (box.parentNode !== document.body) document.body.append(box); return; }
  box.className = mode + (sceneOpen || sceneGone ? '' : ' wait');
  if (!sceneOpen) $('status').textContent = sceneGone || (S.overview ? 'Loading the coast…' : 'Loading the beach…');
  const home = mode === 'still' ? $('wave') : document.body;
  if (box.parentNode !== home) home.prepend(box);
  if (mode === 'still') S.overview = false;
  loadSea();
  if (!swift) drawScene(); else if (S.view !== 'beach') requestAnimationFrame(() => setTimeout(drawScene));
}
function openScene(overview) {
  S.shown = S.spot;
  S.opener = document.activeElement;
  S.overview = overview; S.mapHour = null; S.pin = hot = null; S.dayWas = S.day;
  placeScene('full');
  history.pushState({n: Math.random(), from: shown}, '');
  $('closeScene').focus();
}
function closeScene(restore = true) {
  const moved = !S.overview && S.shown !== S.spot;
  placeScene(null);
  if (!restore) return;
  if (S.view === 'home') { const seen = moved && !group() ? S.spot : S.pick; if (S.day === S.dayWas && seen === S.pick) hold(() => { drawDays(); drawHome(); keep(); }); else go(address('', {b: seen}), true); }
  else if (S.view === 'beach') {
    const destination = S.spot;
    S.spot = S.shown;
    S.overview = false;
    go(moved ? address(destination, {h: D.hours[S.hour]}) : atHour(), !moved);
  }
}
$('closeScene').onclick = () => history.back();
addEventListener('popstate', () => { if (S.mode === 'full') { closeScene(); focusOn(S.opener?.isConnected ? S.opener : $('main')); } });
document.addEventListener('keydown', e => { if (e.key !== 'Escape' || e.defaultPrevented) return; if (S.film) film(false); else if (S.mode === 'full') history.back(); else if (S.view === 'beach' || S.view === 'log') go($('back').getAttribute('href')); });
document.addEventListener('keydown', e => {
  const by = {ArrowLeft: -1, ArrowRight: 1}[e.key];
  if (!by || S.mode !== 'full' || !S.overview || $('finder').open || e.altKey || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); e.stopPropagation();
  const now = nowHour(), idx = day().light.filter(h => h + 1 > now).map(hourNo), k = idx.indexOf(S.mapHour) + by;
  if (S.mapHour == null && by < 0) return;
  S.mapHour = idx[Math.min(idx.length - 1, k)] ?? null;
  if (S.mapHour == null) drawScene(); else setHour(S.mapHour);
}, true);
function selectBeach(id) {
  const who = group() && coastMarks()[id].who;
  if (who?.length && !who.includes(profile)) speakTo(who[0]);
  S.overview = false; S.spot = id;
  S.hour = S.mapHour ?? ranking().find(r => r.spot === id)?.open ?? S.hour;
  drawScene();
}
function showRegion() { S.overview = true; S.pin = S.spot; drawScene(); }
// Going back takes a moment: a second tap must not go back once more
let leaving = -Infinity;
function openForecast() {
  if (performance.now() - leaving < 700) return;
  leaving = performance.now();
  if (S.view === 'beach') history.back();
  else go(address(S.spot, {h: D.hours[S.hour]}), true);
}
// A tap on the panel under the 3D view or a pull upward opens the forecast. Days, hours and buttons keep their own taps
let lift = null, moved = -Infinity;
$('board').addEventListener('pointerdown', e => {
  if (lift && !e.isPrimary || e.button) return;
  lift = S.mode === 'full' && !S.overview && !e.target.closest('.slide') ? {id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, far: 0} : null;
});
$('board').addEventListener('pointermove', e => {
  if (lift?.id !== e.pointerId) return;
  const up = lift.y - e.clientY, aside = Math.abs(e.clientX - lift.x);
  lift.far = Math.max(lift.far, aside, Math.abs(up));
  if (!lift.on) {
    if (up < 8 || aside > up) return;
    lift.on = true; $('board').setPointerCapture(e.pointerId); $('board').classList.add('held');
  }
  $('board').style.translate = `0 ${-Math.max(0, up) / (1 + Math.max(0, up) / 160)}px`;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('board').addEventListener(type, e => {
  if (lift?.id !== e.pointerId || type === 'lostpointercapture' && e.target !== $('board')) return;
  const {on, y, at, far} = lift, up = y - e.clientY, quick = up / Math.max(1, e.timeStamp - at) > .4;
  lift = null; $('board').classList.remove('held'); $('board').style.translate = '';
  if (far > 10) moved = e.timeStamp;
  if (on && type === 'pointerup' && (up > 56 || quick && up > 20)) openForecast();
});
$('board').addEventListener('click', e => {
  if (e.timeStamp - moved < 350 && !e.target.closest('.slide')) { e.preventDefault(); e.stopPropagation(); return; }
  if (S.mode === 'full' && !S.overview && (e.target.closest('#pullUp') || !e.target.closest('button,a,input,.slide'))) openForecast();
}, true);
let sliding = 0;
document.addEventListener('input', e => {
  if (!e.target.closest('.slide')) return;
  clearTimeout(sliding); sliding = setTimeout(() => { sliding = 0; }, 250);
  if (S.mode === 'full' && S.overview) S.mapHour = +e.target.value;
  setHour(+e.target.value);
});
$('timeline').addEventListener('click', e => { if (S.overview && S.mapHour == null && e.target.type === 'range') { S.mapHour = +e.target.value; setHour(S.mapHour); } });
$('allDay').onclick = () => { S.mapHour = null; drawScene(); };
function drawSlide(box) {
  const coast = box.id === 'timeline' && S.overview;
  const idx = lightHours(), key = [S.day, coast ? 'coast' : S.spot, profile.level, idx].join();
  if (box.dataset.key !== key || !box.firstChild) {
    box.dataset.key = key; box.style.setProperty('--n', idx.length);
    box.innerHTML = `${box.classList.contains('axis') ? '' : coast ? coastStrip() : strip(S.spot)}<span class="hrs" aria-hidden="true">${idx.map(i => `<i${isNow(D.hours[i]) ? ' class="now"' : ''}>${isNow(D.hours[i]) ? `<b>Now</b><u>${p2(D.hours[i])}</u>` : p2(D.hours[i])}</i>`).join('')}</span><input type="range" min="${idx[0]}" max="${idx.at(-1)}" step="1" aria-label="Time">`;
  }
  const input = box.querySelector('input');
  const hour = coast ? S.mapHour : S.hour;
  box.classList.toggle('all', hour == null);
  input.className = hour == null || coast && !box.querySelector('.strip') ? '' : box.querySelectorAll('.strip i')[idx.indexOf(hour)]?.className ?? '';
  input.value = hour ?? S.hour; input.setAttribute('aria-valuetext', hour == null ? 'All day' : p2(D.hours[hour]) + ':00');
  box.querySelectorAll('.hrs i').forEach((x, k) => x.classList.toggle('on', idx[k] === hour));
}
let lighting = 0;
// The light of the hour, from the height of the sun the 3D view uses too: warm below 14 degrees, less under clouds
function daylight() {
  const wave = !$('hero').hidden, d = wave ? day() : D.days[homeDay()], h = wave ? S.hour : Math.max(0, hourNo(+localNow().slice(11, 13))), id = spots[S.spot] ? S.spot : D.spots[0].id;
  const [, high] = d.solar?.[id]?.[h] ?? [], early = D.hours[h] < 13, grey = (d.sky?.[id]?.[h] ?? 0) > 2, warm = high == null ? 0 : Math.min(1, Math.max(0, (14 - high) / 12)) * (grey ? .8 : 1);
  const root = document.documentElement.style, seen = document.documentElement.dataset;
  const lit = () => { seen.light = wave && warm >= .4 ? 'dusk' : 'day'; seen.sky = high != null && high < -1 ? 'deep' : 'pale'; };
  clearTimeout(lighting); if (drag?.on || sliding) lighting = setTimeout(lit, 400); else lit();
  root.setProperty('--warm', warm.toFixed(2));
  root.setProperty('--dusk', early ? '#f0a7a0' : '#d1547c');
  root.setProperty('--night', early ? '#2f62b5' : '#26348a');
  root.setProperty('--water', early ? '#2b86ab' : '#3a559f');
}
// What words, buttons and glass leave free of the 3D view: the camera frames the line-up in there (ocean.js)
function setStage() {
  if (!S.mode || S.overview) return;
  const still = S.mode === 'still', frame = (still ? $('hero') : $('scene')).getBoundingClientRect(), at = el => { const r = el?.getBoundingClientRect(); return r?.height ? {left: r.left - frame.left, top: r.top - frame.top, bottom: r.bottom - frame.top} : null; };
  if (!frame.height) return;
  const glass = at(still ? $('card') : $('board')), tools = at(still ? $('tools').querySelector('button:not([hidden])') || $('tools') : $('controls').querySelector('button:not([hidden])'));
  const w = Math.round(frame.width), h = Math.round(frame.height), px = Math.round;
  const side = Math.max(20, w * .04);
  S.stage = {w, h, left: px(side), right: px(w - side), bottom: px((glass?.top ?? h * .85) - (still ? 36 : 12)), corner: tools && {left: px(tools.left - 12), top: px(tools.top - 10)}, ...(still ? {sky: px(at($('answer')).bottom + 16)} : {roof: px(h * .22)})};
  if (still) {
    const words = Math.max(...[...$('answer').querySelectorAll('h1,.when,.line,.why')].map(x => { const r = document.createRange(); r.selectNodeContents(x); return r.getBoundingClientRect().right - frame.left; }), 0);
    if (words) { $('hero').style.setProperty('--wx', at($('answer')).left + 'px'); $('hero').style.setProperty('--ww', words - at($('answer')).left + 'px'); $('hero').style.setProperty('--wh', at($('answer')).bottom + 'px'); }
  }
}
addEventListener('resize', () => { if (S.mode === 'still') updateOcean && drawScene(); });
// A phone keeps the waves, the days and the hours in sight: the picture sticks to the top with this much of its lower edge
let kept = '';
function keep() {
  const hero = $('hero'); if (hero.hidden) return;
  const all = hero.getBoundingClientRect(), from = S.view === 'home' ? $('card').getBoundingClientRect().top - Math.min(120, innerHeight * .16) : $('hour').getBoundingClientRect().top;
  const stay = wideScreen.matches || innerHeight < 480 ? 0 : Math.round(all.bottom - from), values = [Math.round(all.height) + 'px', stay + 'px'];
  if (values.join() === kept) return;
  kept = values.join();
  for (const {style} of [document.documentElement, hero]) { style.setProperty('--hh', values[0]); style.setProperty('--stay', values[1]); }
}
function drawScene() {
  daylight();
  if (!S.mode && S.view === 'beach') document.querySelectorAll('.slide').forEach(drawSlide);
  if (!S.mode) return;
  const s = spots[S.spot], h = at(s.id), d = day();
  const power = covered(h) && F.at(d, S.hour, s.id, profile).power;
  const now = [['Time', p2(D.hours[S.hour]) + ':00'], ...(covered(h) ? [['Waves', units(d.conf === 'low' && F.row(d, s.id, profile, {spot: s.id, from: D.hours[S.hour], to: D.hours[S.hour] + 1})?.size?.range || metres(h[0]))], ...(power?.value ? [['Power', units(power.kj && profile.level !== 'beginner' && d.conf !== 'low' ? `${power.value}<span class="kj">, ${power.kj} kJ</span>` : power.value)]] : [])] : [])];
  if ($('sceneNow')) $('sceneNow').innerHTML = stats(now);
  document.querySelectorAll('.slide').forEach(drawSlide);
  $('markers').hidden = !S.overview || S.mode === 'still';
  const full = S.mode === 'full', coast = full && S.overview, none = coast && (group() ? plan().kind === 'none' : !good().length);
  if (full) drawDays();
  $('placeLabel').innerHTML = coast ? none && S.mapHour == null ? noBeach(d) : S.mapHour != null && !Object.values(coastMarks()).some(m => m.rank != null) ? `No good beach at ${p2(D.hours[S.mapHour])}:00` : finished(S.day) ? `How ${lowDay(relDay(d.d))} was` : '' : esc(s.name);
  $('scene').toggleAttribute('data-map', S.overview);
  $('allDay').hidden = !coast; $('allDay').setAttribute('aria-pressed', S.mapHour == null); $('line').hidden = false;
  $('toCoast').innerHTML = icon('map', 20) + `<span>${coast ? 'Whole coast' : 'Map'}</span>`; if (!coast) $('toCoast').hidden = false;
  $('pullUp').hidden = S.overview;
  $('conditions').innerHTML = stats(now); $('conditions').hidden = coast || !covered(h);
  if (coast) drawMarks();
  if (!updateOcean) return;
  const missing = !S.overview && !covered(h);
  $('status').hidden = !missing && sceneOpen;
  if (missing) $('status').textContent = 'No data for this hour';
  $('play').hidden = S.overview || missing;
  $('nextSet').hidden = $('play').hidden || !h[0];
  $('tools').querySelector('[data-set]')?.toggleAttribute('hidden', $('nextSet').hidden);
  $('ocean').style.visibility = missing ? 'hidden' : '';
  setStage();
  if (!missing) updateOcean(h, s);
}

function start() {
  document.head.append(Object.assign(document.createElement('style'), {textContent: beachMap.css}));
  document.querySelector('.brand').innerHTML = icon('wave', 24) + esc(D.title);
  for (const [id, name, size, text] of [['back', 'chevron-left', 22, 'All beaches'], ['mate', 'user-plus', 20, 'Add a friend'], ['share', 'share', 20, 'Share'], ['find', 'search', 20, 'Find a beach'], ['findMap', 'search', 20], ['findIcon', 'search', 20], ['findClose', 'close', 20], ['film', 'film', 22], ['closeScene', 'close', 22]])
    $(id).innerHTML = icon(name, size) + (text ? `<span>${text}</span>` : '');
  // Measurement only, never for main: pose=pitch,range (radians, share of the usual distance) looks down from the air,
  // film=1 opens the film of the coast and holds its resolution, which the page would lower for frames as far apart as a harness takes them.
  const words = new URLSearchParams(location.hash.split('?')[1]);
  if (words.get('life')) S.life = {eye: words.get('eye'), crumbles: words.get('life')==='2', fixed: words.get('fix')?.split(',').map(Number), hold: words.get('hold')?.split(',').map(Number)};
  S.cam = words.get('cam')?.split(',').map(Number);
  if (words.get('pose')) S.pose = words.get('pose').split(',').map(Number);
  S.shoot=new URLSearchParams(location.hash.split('?')[1]).get('shoot')?.split(',').map(Number);
  profileChanged(); drawFoot(); route();
  if (S.shoot?.length>1) openScene(false);
  if (S.held = !!(words.get('film') || words.get('eye') || words.get('full'))) { openScene(false); if (words.get('film')) film(true); }
  addEventListener('hashchange', route);
  document.addEventListener('touchstart', () => {}, {passive: true});      // Safari shows :active only on pages that listen for touches
  wideScreen.addEventListener('change', () => { if (S.mode !== 'full') route(); });
  addEventListener('resize', keep); document.fonts?.ready.then(keep);
  new IntersectionObserver(([e]) => $('hero').classList.toggle('lifted', !e.isIntersecting && e.boundingClientRect.top < 0)).observe($('answer'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - opened > 36e5 && S.mode !== 'full' && S.view !== 'who') location.reload(); });
}
