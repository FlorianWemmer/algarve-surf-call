# Surf call for the west Algarve: guide for agents

A daily surf recommendation for the coast from Arrifana to Portimão, for beginner, advanced and expert surfers. Plain Python 3.9 or newer, no packages, no keys. You run the commands, talk with the people, and judge the result; the model does the numbers.

Read first: `trip.json` (dates, title, base, levels in the group), `profile.json` (who "advanced" is: the group itself), `journal/README.md` (what happened so far). If they don't exist yet, set the trip up.

## First time here

Ask for: first and last day, where they stay, who is in the group (beginner, advanced, expert), and what the surfers like: size, power, current, barrels, crowds, paddle fitness. Then:

1. `python3 surf.py start <first> <last> "<title>"`. If there was an earlier trip, its files move to `trips/`. Nothing is deleted.
2. `trip.json`: set `base` and `levels`.
3. `profile.json`: `sweet_spot_m` (favourite wave face, from and to), `power_ok` (face squared x period that is still fun; waist to chest high is about 15 to 20, head high about 40, overhead 60 and more), `current_weight`, `hollow_weight`. Write the reason in `because`.
4. Drive times in `engine/spots.json` (`drive`, minutes) are from Sagres. Change them if they stay elsewhere.
   In a group without "advanced", leave the level out of `trip.json`; `profile.json` is then not used, and beginner and expert keep their fixed limits.
5. `python3 surf.py update`, then `python3 surf.py serve` and give them the address it prints.

Do this before the first update, because a day's call is kept as it was made. Outside the trip dates the page shows a rolling view of about two weeks.

## Daily routine (the user says "update", or tells you what they surfed)

1. **Diary first.** Turn what they tell you into entries, one per spot and session:
   `python3 surf.py log '[{"date":"2026-12-28","from":"10:00","to":"12:00","spot":"amado","face_m":1.6,"ratings":{"advanced":4},"surfed":true,"notes":"..."}]'`
   - `face_m` is the wave face of the main sets. For body words pass `"size":"head high"` instead (`SIZES` in `surf.py`). If the size is only implied ("a bit smaller than yesterday"), estimate it, add `"approx":true`, and tell them which numbers are yours.
   - Log what they saw and did not surf too (flat, blown out, too big): keep the size, leave out `ratings`.
   - `ratings` are 1-5 stars per level. The group's own stars are "advanced".
   - Logging the same date, spot and start time again corrects an entry.
2. **Forecast.** `python3 surf.py update` pulls fresh data, relearns, rebuilds the page and the journal, prints the call.
3. **Webcams**, one input among several, never the main one. Look at the spots that are recommended, and at yesterday's picks. Open the 24-hour player in a browser: `https://webcams.windy.com/webcams/public/embed/player/<id>/day` (the number in each `url` in `engine/cams.json`). Wait about 7 seconds, then click along the bar at the bottom to step through the daylight; the time shows at the bottom right.
   - Note: closing out or shoulders, how many people, how it changes with the tide, size against a surfer. One picture is one moment: look at several before you call something a pattern, and include the ones that don't fit.
   - Log it: `{"date":"...","from":"15:00","to":"15:15","spot":"arrifana","face_m":1.9,"approx":true,"source":"cam","short":"clean lines and busy at 15:00, whole bay closing out at 09:00.","notes":"..."}`. `short` appears in the recommendation for two days. Leave the size out when you can not judge it. No ratings from a cam. Skip spots the group saw themselves that day.
   - A cam sighting with a size moves its own spot about a sixth of the way, others hardly at all. The page and the journal judge cams separately from what people saw.
   - Without a browser, skip this step and say so.
4. **Second opinions.** `python3 engine/check.py` prints two outside forecasts and saves a few stills. For your judgement only; never put them on the page. Check sea warnings: https://api.ipma.pt/open-data/forecast/warnings/warnings_www.json (area `FAR`).
5. **Judge.** Read the call against all of it, `research/local_knowledge.md` and yesterday's result. If something matters that the numbers can't show, write one short sentence (under 90 characters) to `diary/note.json` as `{"date":"YYYY-MM-DD","text":"..."}`. If the diary taught something, add a sentence or two for that day to `journal/notes.json`. Then `python3 surf.py rebuild`.
6. **Share**, only if they have a published copy: `web/artifact.json` holds its link and slug. Publish `web/index.html` to that same one, so everyone keeps the link.
7. **Answer** in chat, short: where, when, what to expect per level, what the cams showed, what changed since yesterday, how far off we were.

**Just before a session** ("shall we go?"): update, look at the newest cam picture of that spot and its neighbours, compare it with the model for this hour, log it, and say go, wait or plan B in two sentences. Fresh sightings count a little extra for the same day.

## Where things are

| Path | What |
|---|---|
| `surf.py` | all commands; `python3 surf.py help` lists them |
| `trip.json` | title, first and last day, base, levels in the group (yours, not uploaded) |
| `profile.json` | the group's taste (yours, not uploaded); the default is `engine/profile.json` |
| `engine/spots.json` | facts per spot: position, facing, tide, wind by direction, limits per level, hazards, access |
| `engine/cams.json` | webcams per spot |
| `engine/model.py` | the seven steps from swell to score, explained at the top |
| `engine/learn.py` | how the diary corrects the model |
| `engine/geometry.py` | shelter and swell shares from the real coastline; run it after moving a spot or changing `facing` |
| `engine/backtest.py` | replays about 100 past days with known conditions; run it after changing the model |
| `diary/observations.json` | everything people and cams saw |
| `journal/` | one file per day: conditions, call, what we saw, what the cams showed, what we learned |
| `research/` | sources; start with `calibration.md` and `backtest.md` |
| `data/runs/` | every raw forecast pull, only on this computer |

## Rules

- **Safety first.** Never recommend beginners a spot the model rates 0 for them. Never present the call as certain. Winter beaches here have no lifeguards; emergency number 112.
- A day's call freezes once its light is gone. Never rewrite `journal/calls.json` with hindsight, and never delete diary entries or `data/runs/`.
- Sizes are set waves: the face of the bigger waves, as a surfer would call it. Ask for the same when people report.
- Change `spots.json` or model constants only with evidence (several entries or a source), note why in `journal/notes.json`, and run the backtest. The diary already handles ordinary misses.
- Beyond about five days the outlook is weak. Say so.
- If a feed fails, the update uses the last good copy, says so, and the page shows it. Open-Meteo limits requests per hour; try again after the hour.
- Live cams play only on the local page (`python3 surf.py serve`, which takes the next free port if 8765 is busy). Hosted copies usually can not load other sites and link out instead. Don't copy cam pictures into anything public: they belong to their providers.
- `trip.json`, `profile.json`, `diary/`, `journal/` and `trips/` say where people are and when. They are in `.gitignore`: never commit them.
- Several people push to this repository: `git pull` before you start, look at what changed in `engine/`, and run the backtest before you push a change to the model or the spots.
- Learned something that holds for everyone, such as a wrong tide preference? Change `engine/spots.json`, say why in the commit message, and offer it to the owner.
