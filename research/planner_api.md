# engine/recommend.js

The forecast is the same for everybody. This file only answers: which beach, for these people.

```js
const R = recommend(D);                       // D = the page data. No page code, no state, D is never changed
R.best(person, day)                           // null or {spot, from, to, until, score, reason}
R.together(people, day)                       // null or {area, from, to, until, people: [{spot, score, reason}, ...]}
R.score(person, day, spot, clockHour)         // null or {score, forecast, personal, reason}
```

`day` is one of `D.days`, `spot` a spot id. **Clock hours** (9 = 09:00) are used everywhere outside: `from`, `to`, `clockHour`. Array places (`D.hours.indexOf(9)`) are used only inside. `to` is exclusive. `until` is Lisbon `HH:MM`, cut off at `day.surf_light[1]`.

`build.py` puts the file where `web/template.html` has `/*RECOMMEND*/`. Without that mark nothing happens. Eight people for one day take about 20 ms in node.

## Person

| Field | Values | Missing, null or unknown value |
|---|---|---|
| `level` | `beginner` `intermediate` `advanced` `expert` | the main level of the trip (`advanced` if there is one) |
| `stance` | `regular` `goofy` | no effect |
| `board` | `fish` `shortboard` `hybrid` `longboard` `foam` | no effect |
| `paddle` | `building` `normal` `strong` | no effect |

"No effect" means what the rating already assumes: beginner = foam; intermediate = hybrid and building; advanced = hybrid and building (our group); expert = shortboard and strong. Naming exactly these changes nothing either.

- Nothing set: `best()` returns today's call for that level, same beach, hours and score.
- Beginners: stance and paddle never matter. Foam and longboard are neutral, the other boards score lower.
- Intermediates: a strong or dangerous current of the hour takes 6 or 16% off with `building`, a quarter of that with `normal`, nothing with `strong`.

## Answers

**best**: `null` = no session. Then show `day.picks[level].lines`.

**together**: people in the order you gave. One area, one window. Each person may be at another beach of the area.
- Somebody without any session that day: `{spot: null, score: null, reason: "why"}`. The others still get a plan.
- `null`: nothing works together. Call `best()` for each person and show the split.
- Order of rules: nobody under the minimum (4 for a group since 29 Dec 2026, before 3; alone 3, beginners and intermediates 3.5); then lowest score + 0.4 x average - drive; the same beach for all is worth 0.3.
- `area` is a name to show ("Sagres"), or the beach name where a beach has no area.

**score**: `null` = no forecast for this hour. `score` = `forecast` + `personal`.

**reason**: one sentence, at most two parts, ready to show. If the window has an official orange warning it starts with "Official orange warning, look first". Please never cut that off.

## Evidence or preference

| Part | What it is |
|---|---|
| `forecast` in `score()`, sizes, hours, closures, daylight | the forecast. Never changes with people |
| `personal`, and so the difference between two people | **preference rules**, our judgement (`engine/people.json`). Call it "for you", never "forecast" |
| lefts and rights (`D.people.spots[id].left`, `.sure`) | read from guides and dated reports, not counted |

## Closed hours

`day.personal.closed` = `{spotId: "000110020000"}`, one digit per place in `D.hours`, only for beaches that have such an hour: `1` closed for beginners and intermediates (orange), `2` closed for everybody (red, thunder). A gap in the data is `null` in `day.h`. No window contains such an hour, alone or together.

## New in the page data (57 KB)

- `D.people`: rules, and per beach `area`, `left` (0 to 1 at the usual NW swell), `sure` (0 to 1), `sources` (count), `parts` (`[["south end","left"], ...]`, ready to show)
- `day.personal`: `clean`, `left` (% that day), `waves`: arrays in the order of `D.spots`; `closed` as above
- `day.personal.pull` = `{spotId: "001111"}`, `1` where the current is too strong for beginners (strong or dangerous) in an hour they would get a score for, zeros at the end left out. No window for a beginner contains such an hour, alone, in a group or in the daily call; `R.score()` of the hour stays. `R.rank()` gives a beach that fails only for this `ok: false, pull: true` with the window it would have had (29 Dec 2026)
- Good wording: `sure` 0.8 or more "only lefts"; 0.5 to 0.8 "mostly" or "more"; below that "both", without a number

## Examples

From `engine/people_cases.json`, 29 December.

```js
R.best({level: "advanced", stance: "goofy", board: "longboard", paddle: "normal"}, day)
// {spot: "barranco", from: 8, to: 11, until: "11:00", score: 7.9, reason: "Sets of 1.0 m, a good size for a longboard; soft enough for it."}

R.together([{level: "beginner"}, {level: "advanced", stance: "goofy", board: "longboard", paddle: "normal"},
            {level: "advanced", stance: "regular", board: "shortboard", paddle: "strong"}, {level: "expert", stance: "goofy"}], day)
// {area: "Sagres", from: 14, to: 17, until: "17:00", people: [
//   {spot: "mareta",  score: 6.5, reason: "Sets of 0.6 m, white water where you can stand."},
//   {spot: "beliche", score: 6,   reason: "Sets of 0.9 m, a good size for a longboard."},
//   {spot: "tonel",   score: 5.3, reason: "Sets of 2.2 m, big for you; powerful, and you have the arms for it."},
//   {spot: "tonel",   score: 7.7, reason: "Sets of 2.2 m, your size."}]}
```

Who gives up what: compare with `best()` of the same person (here 8.0, 7.9, 7.5, 8.5).

## Tests

`engine/people_cases.json`: `{data, cases: [{call, day, args, expect}]}`. `data` is a page with four days, cut down to what `recommend()` reads, from the tracked run `data/runs/2026-12-28T2216.json.gz`. 31 December has made-up closures, 1 January a made-up orange warning, marked in `about`. The diary is left out, so numbers differ from the live page.

```
node engine/people_check.js          python3 engine/people_check.py
```
