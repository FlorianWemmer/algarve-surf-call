# The page: flow and rules

Rebuilt on 29 December 2026 from what users said: they had to search for the ratings, read loose words, and could not find where to enter themselves.

## Four steps

1. **This is me, this is us.** Level, stance, board, paddle fitness, as pictures. Only the level is needed. Every level card already shows its best beach of the day. Friends are added here. All of it stays in the browser (`surf-group`).
2. **Go here.** One answer: beach, hours, when to leave, why, six facts. Below it every beach worth it with the same facts, the others folded away with the reason. Beside it the coast with the same numbers.
3. **What it is like.** One beach: hour table, camera or 3D view, facts of the chosen hour, a map of the beach.
4. **Before you get in.** Dangers first, then the time to be out, wetsuit, parking, emergency. Everything else is folded: all numbers by hour, guide, swell and weather, what people saw.

## Rules

- **One number per beach.** List, day strip, coast map and beach page show the same score for the same people and hours (`ranking()` in `web/app.js`, `rank()` in `engine/recommend.js`). Only the hour table shows single hours.
- **Today counts from now plus the drive.** A session that can no longer be reached for an hour is not offered.
- **The pick comes first, also with a slightly lower score**, when the drive decides; then the page says so.
- **Groups:** `together()` gives the plan. The list counts whom a beach suits, never an average that hides a zero.
- **Every value has a label.** An icon never stands alone, except where the column says what it is.
- **Red-orange is danger.** Amber means think twice. A low score is grey: it is not an error.
- **Left and right:** currents and places are seen from the sand, with the sea at the top of the map. Waves are named as the surfer rides.
- **Beginners** see where to stand, never a line to paddle out.
- One font (Instrument Sans), steps of 4 px, no text under 13 px, light and dark.
- The words and the list come first; three.js loads after them, on a phone only when somebody opens the map or the 3D view.

## Addresses

`#/` forecast, `#/who` people, `#/arrifana?d=2026-12-30&h=10` a beach on a day at an hour (to send to friends), `#/log` what was seen and how good the forecast was.
