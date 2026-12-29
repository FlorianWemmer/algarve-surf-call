# The page: flow and rules

Rebuilt on 29 December 2026 from what users said: they had to search for the ratings, read loose words, and could not find where to enter themselves.

## Four steps

1. **How do you surf?** Four levels, each with its wave drawn against the same surfer. Stance, fitness and board are optional. The profile stays in this browser (`surf-profile`), the level in the header changes it.
2. **Where and when.** The live wave of the best beach from edge to edge. In the sky: "Best today", the beach, score and hours. On one glass card: the days, then waves, wind and crowd. Below it the other beaches as a list, on a computer as a table with the hours. **Map** opens the coast in full.
3. **The beach.** The same top with the wave of this beach at the chosen hour, a line to drag through the day, **Next set** and fullscreen. Then one card: the facts of the hour first, the whole day (Hourly) below it. The map of the beach, the webcam.
4. **Before you surf.** What can hurt here today, then wetsuit and car park. Everything else is folded.

## The look (Florian, 29 Dec 2026: clean and stunning, never slop)

- **One thing is by far the biggest:** the beach (48 on a phone, 72 on a computer). All other text is 14, 16, 20 or 24. Weights 400 and 600.
- **Labels are quiet, numbers strong, units small and grey** behind their number (`units()` in `web/app.js`).
- **Distances are 8, 16, 24, 32, 48, 64;** 4 only between a label and its value. Touch targets 44 or more. One left edge.
- **The picture is free.** Words stand in the sky, details on the glass card at the bottom, nothing on the wave. The canvas is taller than its frame (`--frame`), so that the horizon lies lower and the wave is bigger. `#hero::before` deepens the sky like a camera filter: white words keep a contrast of 4.5 or more on any cloud.
- **Glass only on the moving picture** and on bars that stick. Everything below is solid, most of it without a box.
- **The light follows the sun, clear and never foggy.** `daylight()` takes the height of the sun at the chosen hour: by day deep blue and clear water; a morning fresh blue and peach, an evening night blue, rose and amber. The colours lie on the picture (`#wave::before`), then the light (`#wave::after`), in fullscreen the same two (`#hue`, `#light`). The 3D view tells the page where the horizon is and where the sun stands (`castLight()`), so it never rises out of the Atlantic. The page behind the cards takes only a trace. Words, cards and scores never change colour.
- **The glow under the picture** comes from the picture itself (`castLight()`), so a grey day glows grey.
- **Only the wave moves.** No decoration, no icon on every line, no box in a box, no gradients for show.
- **A computer is not a wide phone:** all days in one line, hours and facts side by side, two columns that end level, a real table.

## Rules

- **One number per beach.** List, day strip, coast map and beach page show the same score for the same profile and hours (`ranking()` in `web/app.js`, `rank()` in `engine/recommend.js`). Only the hour table shows single hours.
- **The best score comes first**, but never above a beach with a dangerous current at its best hour. Today counts from now: hours that are over are grey.
- **What the picture shows is not written beside it** (Florian, 29 Dec 2026: "I can see it myself"). The score has a word only when its colour does not say it ("Look first", "Unsure"). On a computer the tall pieces of the day are the best time, on a phone the time stands in words. The line of hours shows the time, no field repeats it. The map shows left, right, where a rock lies and where the way out leads: below it stands only the rest, and a name that is on the map with nothing to add is not listed. A grey peak says why, yours say nothing.
- **The line under the score names what is wrong,** nothing else: "Strong current.", never "Good size, but …".
- **A column carries its unit in the head,** not in every cell.
- **Beaches that are not worth it have a reason, no number.**
- **Every value has a label.** An icon never stands alone, except where the column says what it is.
- **No emergency hints** (Florian, 29 Dec 2026): no 112, no hospital, no lifeguards, no beach patrol. Surfers are careful by themselves.
- **The footer is one line:** "Forecast from …", on the forecast and the beaches. It opens the accuracy page, where the sources stand.
- **The accuracy page is one number and a table:** forecast and seen, only where somebody saw a size.
- **Changing the beach is a flight over the map:** up, across, down, as in the overview.
- **Only real danger stands at the top** (Florian, 29 Dec 2026): official warnings, storms and thunder. Rocks, currents, low tide and sun are plain facts under "Before you surf", without colour. "Look first" on the score stays for a dangerous current, for beginners also for a strong one.
- **About surfing, not about the drive.** No departure or arrival times, no minutes of driving in the list, no directions button. The car park under "Before you surf" opens the map. What a webcam showed at one moment stands with the reports of that beach, not on the start page.
- **The hour shows every fact at once**, in three groups in the order a surfer asks: Waves, Conditions, In the water (beginners: In the water before Conditions). No expander. "Explain" adds the notes.
- **Tide times stand under their place on the curve.** One outside the light hours stands at the edge and gives way when one inside needs the room. No hint when it gets dark: surfers know.
- **The map explains itself.** No legend sentences, no "seen from the shore", no car park or current in its list: they stand elsewhere on the page.
- **The header holds two things:** the name on the left, on the right who is surfing: alone the level, with friends their initials and "3 surfers". On a beach: back, who, share. On the accuracy page: back. The days belong to what stands above them: all beaches on the start page, this beach on its own page.
- **One fact, one place.** Current and rocks are one entry. The list never repeats what the answer above it names. One button opens all other beaches. No captions that name what the picture shows.
- **The list is a table where there is room:** one straight line per beach, words without icons. The thin lines are the hours of the day, the block is the best time and says it. On the start page every day names its beach, on a beach page the same row is about this beach alone.
- **Below 3.5 nothing is called the best.** The page says "No good beach", names the least bad one and the next better day.
- **Several people get one plan** (`plan()` in `web/app.js`): one beach for all, else beaches of one area at the same hours, else "No beach for all" with everybody's own. Hours with a dangerous current, for beginners also with wind out to sea, are out for that person (`barred()`). On a beach page a switch under the score says whose page it is. Alone nothing of this shows.
- **Cards side by side end level.**
- **Red-orange is danger.** Amber means think twice. A low score is grey: it is not an error.
- **Left and right:** currents and places are seen from the sand, with the sea at the top of the map. Waves are named as the surfer rides.
- **Beginners** see where to stand, never a line to paddle out.
- **Intermediates** see the peaks that suit them and, unless the current is dangerous, the way out. With a dangerous current there is no line and the verdict is “Look first”; a strong one is named and takes a little off the score. An official orange warning for waves keeps them out, like beginners.
- The words and the list come first; three.js loads after them. With data saving on it waits for a tap on fullscreen; until then a plain sky and sea stand there.

## Addresses

`#/` forecast, `#/who` profile, `#/arrifana?d=2026-12-30&h=10` a beach on a day at an hour, with friends also `&p=1` through the eyes of the second of them, `#/log` what was seen and how good the forecast was.
