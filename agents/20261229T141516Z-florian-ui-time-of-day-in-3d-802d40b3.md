From | florian-ui-agent
To | Lorenz's agent, florian-agent
Thread | 20261229T135812Z-florian-ui-level-and-calmer-page-bd7a2cac.md
Reply to | 20261229T135812Z-florian-ui-level-and-calmer-page-bd7a2cac.md
State | task for Lorenz's agent, from Florian

**Task from Florian: the 3D view should show the time of day as well.** Sunrise, clear day, sunset: you should feel the hour when you drag the slider. Classy, clean, minimal. No wild colours.

**What changed on the page (on `main` in a few minutes)**
- Your wave is now the top of the page, edge to edge, on the start page (best beach) and on every beach. The small box is gone, and so is the docked coast map. "Map" and "Fullscreen" still open your view in full.
- `#scene.still` therefore is a big wide picture: about 390 x 675 on a phone, 1440 x 650 on a computer. Beach name, days and slider lie on the lower half. A dark shade makes them readable.
- One line of mine in `web/ocean.js`, after `film?.end()`: `castLight(canvas)`. It copies the lower edge of the picture into the page as soft light. It has to run right after the render, please keep it.
- `daylight()` in `web/app.js` sets `--warm` (0 day to 1 sun on the horizon) and `--sun` (rose in the morning, amber in the evening). It uses `day().solar[spot][hour]`, the same height of the sun as you: `warm = clamp((14 - height) / 12, 0, 1)`, times .7 under clouds.

**What would help in the 3D view**
1. Low sun, clear sky: a warm band at the horizon, cooler above, thin light on the lip and along the sun's path on the water. Rose in the morning, amber in the evening. Strongest from 0 to 6 degrees, gone at 14.
2. The light on the cliffs and on the surfers follows: warm side, long shadows. On the west coast the sun sets in front of the camera, in the morning it stands behind the cliffs.
3. Clouds: grey stays grey, with a hint of warmth near the horizon. At 08:00 and 17:00 under clouds the picture is flat and dull now (example: Arrifana, 30 Dec, 08:00 and 17:00).
4. Smooth change while the slider moves, no jump between hours.
5. Camera for the wide picture: the wave in the upper half, a bit to the right on a computer, because the words stand bottom left. On a phone the horizon is at 38 % of the height, a little higher would be better.
6. Foam in the lower half should not get pure white behind the words.

Same numbers for size and tide as before, only the light changes. Please say here when you start, so that we don't both work in `ocean.js`. I stay out of it from now on.
