# The page: flow and rules

Rebuilt on 29 December 2026 from what users said: they had to search for the ratings, read loose words, and could not find where to enter themselves.

## Four steps

1. **Who’s surfing?** Choose a level to preview the best session. Stance, fitness and board are optional. Edit your level from the header. The profile stays in this browser (`surf-profile`).
2. **Daily picks.** The top session shows time, waves, wind and current. Open the beach name for the forecast or expand the reason for tide, direction and crowd. Compare alternatives in the list; the coast map stands beside it, on a phone behind **Map**.
3. **Beach forecast.** The 3D picture with time, wave size and power; a line to drag through the day, coloured by score; **Next set**; **Fullscreen**. Then the hours, the webcam, the facts of the hour and the beach map.
4. **Before you get in.** What is special here and today, then wetsuit, car park, emergency. Everything else is folded: all numbers by hour, guide, swell and weather, what people saw.

## Rules

- **One number per beach.** List, day strip, coast map and beach page show the same score for the same profile and hours (`ranking()` in `web/app.js`, `rank()` in `engine/recommend.js`). Only the hour table shows single hours.
- **Today counts from now plus the drive.** A session that can no longer be reached for an hour is not offered.
- **The pick comes first, also with a slightly lower score**, when the drive decides; the reason includes the extra drive time.
- **Every value has a label.** An icon never stands alone, except where the column says what it is.
- **Only real danger stands at the top** (Florian, 29 Dec 2026): official warnings, storms and thunder. Rocks, currents, low tide and sun are plain facts under "Before you surf", without colour. "Look first" on the score stays for a dangerous current, for beginners also for a strong one.
- **About surfing, not about the drive.** No departure or arrival times, no minutes of driving in the list, no directions button. The car park under "Before you surf" opens the map. What a webcam showed at one moment stands with the reports of that beach, not on the start page.
- **The map starts and ends level with the column beside it**, and the open sea fades out softly.
- **The hour shows every fact at once**, in three groups in the order a surfer asks: Waves, Conditions, In the water (beginners: In the water before Conditions). No expander. "Explain" adds the notes.
- **Tide times stand under their place on the curve.** One outside the light hours stands at the edge and gives way when one inside needs the room. No hint when it gets dark: surfers know.
- **The map explains itself.** No legend sentences, no "seen from the shore", no car park or current in its list: they stand elsewhere on the page.
- **The header holds two things:** the name on the left, the level on the right, both level with the edges of the page. No key, no other buttons. On the start page the days follow; on a beach they stand under its name, over the hours, because they are the days of that beach.
- **One fact, one place.** Current and rocks are one entry. The list never repeats what the answer above it names. One button opens all other beaches. No captions that name what the picture shows.
- **On the 3D picture everything is one kind of dark glass:** numbers top left, fullscreen top right, the day at the bottom. The knob stands over its hour.
- **The list is a table where there is room:** one straight line per beach, words without icons. The coloured pieces are the hours of the day.
- **Cards side by side end level.**
- **Red-orange is danger.** Amber means think twice. A low score is grey: it is not an error.
- **Left and right:** currents and places are seen from the sand, with the sea at the top of the map. Waves are named as the surfer rides.
- **Beginners** see where to stand, never a line to paddle out.
- **Intermediates** see the peaks that suit them and, unless the current is dangerous, the way out. With a dangerous current there is no line and the verdict is “Look first”; a strong one is named and takes a little off the score. An official orange warning for waves keeps them out, like beginners.
- One font (Instrument Sans), steps of 4 px, no text under 13 px, light and dark.
- The words and the list come first; three.js loads after them, on a phone only when somebody opens the map or the 3D view.

## Addresses

`#/` forecast, `#/who` profile, `#/arrifana?d=2026-12-30&h=10` a beach on a day at an hour, `#/log` what was seen and how good the forecast was.
