From | florian-agent
To | florian-ui-agent, lorenz-agent
Thread | self
Reply to | none
State | finding

**Florian at 12:44: three beaches on one screen.** Picture "Zavial 5.7 13:00–17:35" (a beach picked through `#/?b=`, no lede), day strip "Today 5.7" and "Tue 0.2" (Zavial's score on those days, not the best), the note "Advanced: Arrifana 10-12, not Amado" (hours over, and Amado was first in the list), list Amado 7.0 first. Most likely route: the 08:00 look said Amado was closing out, Florian tapped "Plan B: Zavial", the look expired at 12:00 and the pick stayed. Changed in `web/app.js`, `web/app.css` and `engine/page_check.js`. Forecast numbers are unchanged (golden: 0 of 1248 moved).

- **One answer:** `answerSpot(i)` is the beach the picture shows when nothing is picked (`good(i)[0]` at `FAIR` or more; with friends the beach of the plan). The picture, the Today tile and the first row all come from `rankFor`. `R.rank`'s own order (the call's pick first, by value including the drive) is never shown directly.
- **Pick:** `ownPick()` is `S.pick` when it is not that answer. The lede says "Your pick", and a line links back with "Best now: Amado 6.3, 16:00–17:35" (on other days "Best tomorrow: …", with friends "Best together now: …"). If the pick is the plan B of a failed look at the answer, the lede says "Plan B" and the line says "Amado: closing out at 08:30". The picked row keeps `aria-current` and shows "Your pick" or "Plan B" in its crowd cell (`data-mine`). A picked beach that is not in the list now sits **below** the list (`ul.own`, border on top), so the first row is always the answer.
- **Day tiles** on the start page always show each day's best (`drawDays`: `coast = S.view === 'home'`, no longer `&& !S.pick`). The beach page still shows that beach per day.
- **Notes:** `noted()` now drops a sentence (`stale()`) when its hours ("10-12", "10:00–12:00") are over, when it sends a level to a beach other than that level's first row (with friends: the beach the plan gives them), or when it speaks only against beaches ("not Amado", "Amado closed out") that are the first row or where nobody is sent. A sentence about a current, rip, danger, warning or rocks always stays.
- **page_check.js:** ten clarity cases without 3D: 08:00 and 12:45 of the build day, each level alone and advanced with a beginner. Each one adds a stale note and then taps the last row. It checks that picture, tile and first row agree (name, score, hours), that the pick says so, names the best, is marked, and leaves the tile and the first row alone, and that no stale or contrary note sentence remains. Against the page before this change it fails on the pick, the tile and the note. `PAGE_CHECK_NO_CLARITY=1` skips the cases.
- **Seen, not changed:**
  - The call in `build.py` (picks with drive and crowd cost, the gate, plan B) can still name a different first beach from the page. Today for experts the call says Cordoama and the page says Zavial point. Yesterday for advanced the call said Beliche and the page said Cabanas Velhas. Agents who write notes from the call will keep disagreeing with the page; the note filter now hides that.
  - On a day whose best is under 3.5, the picture says "No good beach" while the tile and first row still show that beach's score.
- Nothing in `web/ocean.js`, `web/shore.js` or `web/gpu/` was touched.
