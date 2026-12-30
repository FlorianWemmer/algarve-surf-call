# The page: flow and rules

Rebuilt on 29 December 2026 from what users said: they had to search for the ratings, read loose words, and could not find where to enter themselves.

## Four steps

1. **How do you surf?** Four levels as large as the screen: pictures from our own 3D view, one camera and one surfer, only the wave grows. The first tap brings the answer, the second opens it. A shared link says which beach the question is for. Later the waves are small, with stance, fitness and board open below them. Everything stays in this browser: `surf-profile` (you), `surf-group` (all, you first).
2. **Where and when: one screen** (29 Dec 2026, see "The board"). The live wave of the best beach, the days, the hours, and every beach on the same line of time. A tap on a beach brings its waves into the picture, a finger on the lines moves the time.
3. **The beach.** On a phone one more tap on the chosen beach or its name: the same picture, its days, a line to drag through the day, below it four cards, see "The beach below the picture". On a computer the same: one tap on a name brings that beach onto the picture, a second tap or the name in the title opens its page.
4. **Before you surf.** What can hurt here today, then wetsuit and car park. Three doors hold the rest: all numbers, beach guide, surf reports.

## The board (29 Dec 2026)

A friend of Florian who designs for a living said there is a change that makes the page ten times easier and more beautiful. Three experts looked for it on their own; two answers were built together.

- **Picture, beaches and hours live on one screen.** Before, comparing three beaches at three hours took nine page changes. Now it is one finger on one board. Numbers change at once, the picture follows.
- **One line of time.** The hours stand once, over the list. Each beach has its day as a line below them: colour by hour, the thick piece is the best time. One mark runs through all lines at the chosen hour (`--k`), and size, wind and crowd in every row are those of that hour (`drawNow()`).
- **A row:** score · beach · crowd, wind with its arrow (up is out to sea), size. No heads: a word, an arrow and "1.6 m" say what they are. Where it is narrow the crowd goes first, never the name.
- **What a tap does:** on a beach, its waves; on its line, its waves at that hour; on the chosen beach once more, everything about it (phone). An hour somebody chose stays when they change the beach; until then each beach opens on its best one (`S.timed`). Sideways on the picture is the next beach.
- **The beach on the picture always has its row,** also when it is not worth it, with the reason instead of numbers.
- **Phone:** when the list scrolls, a strip of the waves stays with days and hours (`keep()`). **Computer:** one column, the board under the picture as on a phone (Florian, 30 Dec 2026: the board beside the picture of 29 Dec was worse in every way). Seven columns run through card and board: each day over one column, the facts of the hour under the first three, the hours under the last four, and the hours of every row exactly below them. Card and board share their edges and their inside. A long name gives way before the hours do: below 1400 px the units go, below 1280 px the wind of quiet beaches, never the name. `besideBoard` in `app.js` still holds the code for the board beside the picture; it is switched off.
- **A beach has one score for a group** (`common()`), on the board, over the picture and in the row of days.
- **One clock, moved only by a finger** (UX expert and phone critic, fifth round). Until somebody touches the time, every row speaks of its own best hours: score, size, wind and crowd belong together, and no mark runs through the lines (`free`). Once a finger chose an hour, all rows follow it, and it stays when the beach or the day changes. Tapping a beach's name never moves the hour. A scroll that starts on the hours is a scroll, not a choice: only a tap or a sideways drag picks an hour.
- **A row is honest about the chosen hour.** Outside its best time its score fades: the score is that of other hours. A dangerous hour names itself in the row ("⚠ Current", "⚠ Wind") instead of wind and crowd, and under the name over the picture ("15:00: Strong current"). A best time that is dangerous is a red-brown frame, not a red bar, so it never reads as the worst hours.
- **The beach on the picture stands first,** separated by a hairline, when it is not one of the good ones. Chosen in the open list of the others on a computer, it is marked there and nothing moves.
- **Wind in the row:** the chosen row says km/h; a gusty wind shows its gusts ("11–20") and is never green there. No times as numbers in the rows: the thick piece of the line under the hours says it (Florian: "I can see it myself").
- **Phone:** once the name scrolls away, a chip with score and name stands beside "Map" and leads back up. **Computer:** the page scrolls as one; the other beaches open four to a line.
- **A tap is a step Back can return to;** arrow keys only leaf through and work from anywhere on the board. A swipe across the picture does nothing: it changed the beach by accident (Lorenz, 30 Dec 2026).
- **Light:** dusk lies on the picture and on what floats on it (name, buttons, glass), the board and the details keep the light of the day: comparing beaches at 17:00 must not flip the board to black. Day and dusk change when the finger rests.
- **The details of a beach are one sheet** in the colour of the board, sections parted by a hairline, not six white cards (art director, fifth round). On a computer the picture ends straight at the sheet, without a milky fade. "Chosen" is ink everywhere.

- **Still on? (Florian, 30 Dec 2026, the surfer's idea.)** At first light the question is whether anybody has seen the sea. The newest look of today at a beach, at most four hours old (webcam, video or somebody at the beach, with a size or a total close-out), answers it: "Still on", "Smaller", "Bigger" or "Closing out". It is judged against what we had said for that moment (`said`, saved before the look). For the first pick of this person's level the check from the sand decides (`engine/gate.py`: the size of the session's hours at which its score fails, scaled by seen / said), and where it fails the line names plan B. Elsewhere the project's own hit rule: within 30 % (`engine/backtest.py`). In the row the look takes the place of the crowd word, with an eye; on a narrow board such a row gives up its wind, never the name. Under the name one line: "Smaller: 0.6 m on the live webcam at 08:40, we said 1.6 m. Plan B: Amado from 16:00." (`looked()`, `lookLine()` in `web/app.js`). Nothing about the forecast changes: the scores already take the look in as `learn.py` does.

**The light of the picture is the light of the page.** Before, a dark shade lay on the brightest thing we have, with near-black glass on it and a white page below. Now there is no shade: by day dark ink on milky glass, around sunrise and sunset white ink on smoked glass, from the first card to the last (`data-light`, set by `daylight()` from the height of the sun). Only the name of the beach stands on the open sky, in ink on a pale one, in white on a blue one (`data-sky`, from the clouds of that hour). Score, time and the one sentence lie on glass. A device in dark mode keeps dark cards all day.

## Surfing with friends (Florian, 29 Dec 2026)

- **Added in the setup, up to eight:** circles above the levels, one card at a time. The level is required, the name optional, the rest is what is usual for the level. Whoever has no level is gone when the page is left; whoever is removed comes back with Undo.
- **One plan for all,** worked out by `R.together()` and shown by `plan()` in `web/app.js`: one beach for all, or beaches close to each other in the same hours, or nothing in common. In the last case the page says so and names each one's own beach. **Nobody comes along for less than 4 points** (`want` in the group rules): an average hides whoever has a bad day. The same 4 holds for every single hour of it, for the list and for the map (`enough()`): one limit, not two. When no beach suits all, whoever can share one does (`pairs()`), as long as it costs nobody more than 1.5 points of their own best session.
- **Going together has its price, and the page says it.** Where everybody's own best is a point or more above the plan, one line under the hours offers it: "Separately: 7.8". It turns this day into each one's own beach, and the same place leads back: "Together: 5.2" (`otherWay()`).
- **Own hours without colour.** When the common hours do not suit somebody, the list shows the score of their own hours in grey, the same number as on their beach page (`elsewhen()`). A dash means: nothing for them here today. With four and more a circle without colour says the same (`suiting()`).
- **Four looks of a day:** a filled box is a day to surf, an outline is unsure, a triangle is danger, a plain number without a box is over. On a beach page a finished session says "Over" beside its score, the map says "How today was".
- **One score per beach and day on a screen.** The full screen once showed the score of the hour beside the name and the score of the session in the row of days: 8.9 and 8.6 for the same beach (Florian, 29 Dec 2026). Now only the row of days has a number, the hours are colours on the line. Exact hour scores stand in "Hour by hour" alone.
- **Yesterday and today stay in the row of days, to compare** (Florian, 29 Dec 2026). At most seven days: yesterday, today, five ahead. As soon as the sessions of today are over, the page opens on tomorrow, and today is a finished day: shown whole, with its best session ("Best today was"), as if there were no clock (`finished()`, `clockNow()` in `web/app.js`). "Next good day" never points back.
- **The facts of a session stand for its best hour** (`facts()` in `web/app.js`), alone and with friends: the same beach at the same hours has one size.
- **A number with friends always says whom it is for** (surf coach, fifth round). Where the plan sends some of them to a beach, its page has the plan's score and hours, the same as in the list of who goes where. A score that is not for all says so under it: "Only for Ben". Never a silent average of those it suits.
- **Who goes where has the line of their day** under the same hours as the beaches below, so the plan is part of the one screen. A dangerous hour is dangerous in a row when it is so for anybody who goes there.
- **One number:** on the beach page everybody keeps the hours and the score of the plan, or of the table below it (`rowFor()`). A clearly better time for one of them alone is named under "Hour by hour".
- **A beach page is always seen through one person's eyes.** A switch under the name changes whose. Sizes, words, map and warnings follow.
- **Nobody is sent anywhere that is not for them:** the plan keeps every rule of the single profile, wind out to sea for beginners included. On an unsure day a beginner is not sent to a beach where the waves could get bigger than it allows for them (`outFor()`).

## The beach below the picture

- **One grid.** On a computer four columns; every heading, number and sentence starts on one of these four lines. Cards end level, 16 apart, round 16, without borders. On a phone one column.
- **Seven days at most, on seven equal columns** (Florian, 29 Dec 2026), everywhere: start page, beach, full screen, map (`week()` in `web/app.js`). Waves, wind and crowd (time, waves and power on a beach) stand exactly under the first three days, the hours of the day under the other four, and the hours of the table below on the same line. A tablet: four and three. A phone shows the whole week without scrolling, with short names.
- **Energy in kJ stands behind the word for power, never alone** (Florian asked for it, 29 Dec 2026; two surfers and a designer compared four layouts): "Strong, 210 kJ", one fact in one place, in the card, full screen and the list. The word leads because the same energy breaks harder at one beach than at another. The number is the energy of one wave per metre of crest that **breaks at this beach**, from the same wave as the size beside it: what we saw at a beach corrects both, so two beaches with the same size and period have the same energy. Counted like Surf-Forecast and Surfline (1.96 x height² x period², 2.5 m at 14 s is 2400), two digits. Sites that show the open sea are higher at sheltered beaches: "Explain" says both ("210 kJ arrive here, 900 at sea"), the table has both rows. On unsure days, when size is a range, the card shows the word alone and the list "about 400 kJ". Beginners see the word alone. Not on the start page, not in the list of beaches, not in the hourly chart.
- **Four big answers,** in the order a surfer asks: waves, wind, tide, current (beginners: waves, where to stand, current, wind). Each has one line with a green stretch, good for this person here, and a dot for this hour. The dot never says the opposite of the words (`engine/facts_check.js`).
- **Then the small facts,** label and value, without icons: those belong to the four big answers. Notes only with "Explain", and only what does not stand above them already.
- **Hour by hour, webcam, map, before you surf.** Today the webcam comes before the map: in the morning people want to see it with their own eyes. For beginners the map comes first.
- **A colour has one meaning everywhere:** green good, yellow fair, grey over or not worth it, amber think twice (at most one of the four), red-brown danger. An hour with danger is red-brown in every strip, table and chart, however good its waves are.
- **The hour it is now is called "Now".** While good hours are running the page says "Until 12:00" and opens at the current hour.
- **The headline takes the strictest word** and agrees with the facts below it. What turns dangerous right after the recommended hours is said beside the time.

## The look (Florian, 29 Dec 2026: clean and stunning, never slop)

- **One thing is by far the biggest:** the beach (48 on a phone, 72 to 112 on a computer, with the width of the screen). All other text is 14, 16, 20 or 24, only the four big answers are larger (28 on a phone, 32 and 40 on a computer). Weights 400 and 600.
- **Labels are quiet, numbers strong, units small and grey** behind their number (`units()` in `web/app.js`).
- **Distances are 8, 16, 24, 32, 48, 64;** 4 only between a label and its value. Touch targets 44 or more. One left edge.
- **The picture is free.** Words stand in the sky, the board below or beside it, nothing on the wave. The canvas is taller than its frame (`--frame`), so that the horizon lies lower and the wave is bigger. `#hero::before` is only a breath of haze behind the name, or a deeper blue: words keep a contrast of 4.5 or more, the name (48 px) at least 3.
- **Buttons on the picture are the same glass as the cards:** milk by day, smoke at dusk, always with the ink of the page.
- **Glass only for small things on the moving picture.** The board and everything below it are solid (`--sheet`, `--card`): calm to read, and light work for a phone.
- **The light follows the sun, clear and never foggy.** `daylight()` takes the height of the sun at the chosen hour: by day deep blue and clear water; a morning fresh blue and peach, an evening night blue, rose and amber. The colours lie on the picture (`#wave::before`), then the light (`#wave::after`), in fullscreen the same two (`#hue`, `#light`). The 3D view tells the page where the horizon is and where the sun stands (`castLight()`), so it never rises out of the Atlantic. Cards and words follow in two steps, day and dusk. The colours of the scores never change.
- **The glow under the picture** comes from the picture itself (`castLight()`), so a grey day glows grey.
- **Only the wave moves.** No decoration, no icon on every line, no box in a box, no gradients for show.
- **A computer is not a wide phone:** all days in one line, hours and facts side by side, two columns that end level, a real table.

- **A computer, 30 Dec 2026** (three critics: art director, product designer, detail reviewer; the owner asked for "stunning"):
  - The sea dissolves into the page: no edge where the picture ends beside the board (`#hero::after`).
  - Under the name one pane of glass: score and time, then each line under a hairline, as wide as its longest line. No stack of toasts.
  - What is chosen lies in the glass: the chosen day and hour are a tint with a thin ring, not a white box. The brightest thing on the screen is the name.
  - One quiet glass, 40 px high and without a shadow of its own, for every button on the picture.
  - A picked hour is one soft column through all rows, exactly under the hour in the card. The chosen row is tinted, not lifted.
  - One sheet per page: a warning is its first line, not a box above it. On dark the sheets keep a faint edge.
  - Map and webcam split the beach sheet in the middle; the text to the right begins on the third column of the facts.
- **Second round, 30 Dec 2026** (a new art director and an advanced surfer, who had not seen the first round):
  - Each day reads like each beach below it: the score first, then day and beach. The seven scores start their columns, over Time, Waves and Power. Below 1400 px the beach name runs under score and day.
  - What is over is quiet, not empty: on a beach line one thin line up to now; in the hour chart a short dash at the height the waves had. Wide empty boxes looked like a page still loading.
  - The chosen hour is a soft column everywhere: the card, the list, the hour chart. No black pill, no black bar.
  - A score of other hours is softer (72 %, less colour), not switched off.
  - On a computer the tide stands among the small facts: its word on their line, its rail and time on the next. Every row keeps one baseline.
  - With friends, person and beach are two columns, as name and crowd in the rows below.
  - The webcam line says the crowd in words, like everywhere else.

## Rules

- **One number per beach.** List, day strip, coast map and beach page show the same score for the same profile and hours (`ranking()` in `web/app.js`, `rank()` in `engine/recommend.js`). Only the hour table shows single hours.
- **The best score comes first**, but never above a beach with a dangerous current at its best hour. Today counts from now: hours that are over are grey.
- **What the picture shows is not written beside it** (Florian, 29 Dec 2026: "I can see it myself"). The score has a word only when its colour does not say it ("Look first", "Unsure"). On a computer the tall pieces of the day are the best time, on a phone the time stands in words. The time stands once more beside size and power in the 3D view, because Florian asked for these three together (29 Dec 2026). The heading over the facts names the hour, without a score: single hours have theirs in the hour table. The map shows left, right, where a rock lies and where the way out leads: below it stands only the rest, and a name that is on the map with nothing to add is not listed. A grey peak says why, yours say nothing.
- **The line under the score names what is wrong,** nothing else: "Strong current.", never "Good size, but …".
- **A column carries its unit in the head,** not in every cell.
- **Beaches that are not worth it have a reason, no number.**
- **Every value has a label.** An icon never stands alone, except where the column says what it is.
- **No emergency hints** (Florian, 29 Dec 2026): no 112, no hospital, no lifeguards, no beach patrol. Surfers are careful by themselves.
- **In full screen the panel is the way to the forecast** (Lorenz, 30 Dec 2026): a tap on its numbers or a pull upward opens it, the bar on top says so and takes the keyboard. No button of its own. The waves always run, without a pause button; the space bar stops them, and who asked the system for less motion keeps the button. "Skip to next set" says what it does and how long the wait would be, for the waves between the sets are smaller than the number in the panel. Another day or hour starts on its set.
- **The footer is one line:** "Forecast from …", on the forecast and the beaches. It opens the accuracy page, where the sources stand.
- **The accuracy page is one sentence and one line for each beach:** every report is a mark between smaller and bigger than forecast, filled at the beach, a ring from a webcam. The reports open with a tap, the sources stay closed. Back leads to the beach you came from.
- **Changing the beach is a flight over the map:** up, across, down, as in the overview.
- **Wind of 25 km/h or more from the land closes a beach for beginners,** on the page, in the list and on the map: it carries them out to sea.
- **Only real danger stands at the top** (Florian, 29 Dec 2026): official warnings, storms and thunder. Rocks, currents, low tide and sun are plain facts under "Before you surf", without colour. "Look first" on the score stays for a dangerous current, for beginners also for a strong one.
- **About surfing, not about the drive.** No departure or arrival times, no minutes of driving, no directions button. The recommended hours don't count the drive either: whoever stands on the cliff sees the best hour. The car park under "Before you surf" opens the map. What a webcam showed at one moment stands with the reports of that beach, not on the start page.
- **The hour shows every fact at once.** No expander for the facts of the hour.
- **Tide times stand under their place on the curve.** One outside the light hours stands at the edge and gives way when one inside needs the room. No hint when it gets dark: surfers know.
- **The map explains itself.** No legend sentences, no "seen from the shore", no car park or current in its list: they stand elsewhere on the page.
- **The header holds two things:** the name on the left, on the right who is surfing: alone the level, with friends their initials and "3 surfers". On a beach: back, who, share. On the accuracy page: back. The days belong to what stands above them: all beaches on the start page, this beach on its own page.
- **One fact, one place.** Current and rocks are one entry. The list never repeats what the answer above it names. One button opens all other beaches. No captions that name what the picture shows.
- **The board is the same everywhere,** on a phone, a tablet and a computer: learn it once.
- **A note for a day** ("Good to know") goes only to whom it concerns: sentences for beginners only where one surfs, and on a beach page only what is about its coast (`noted()`).
- **Below 3.5 nothing is called the best.** The page says "No good beach", names the least bad one and the next better day.
- **Several people get one plan** (`plan()` in `web/app.js`): one beach for all, else beaches of one area at the same hours, else "No beach for all" with everybody's own. Hours with a dangerous current, for beginners also with wind out to sea, are out for that person (`barred()`). On a beach page a switch under the score says whose page it is. Alone nothing of this shows.
- **Cards side by side end level.**
- **A beach that is ruled out for somebody never shows them a good number.** Wind out to sea for a beginner is a red dash on the day, in the hours and in the table.
- **"Suits" starts at 3.5** alone and at 4 with friends, in the list, the search and on the map. With four or more friends a beach shows their circles, each in the colour of that person's score.
- **The haze behind the headline** lies only where words stand (`--wx`, `--ww`, `--wh` from `setStage()`). Never a dark corner.
- **Red-orange is danger.** Amber means think twice. Waves that are too big are a hazard for beginners and intermediates, for advanced and experts a wrong choice: amber.
- **Gusts out to sea are named for beginners** from 20 km/h, or gusts of 35, under the score: "Strong gusts out to sea." From 25 km/h the beach is closed for them.
- **A beginner is never recommended an hour that is dangerous for them:** strong current, wind out to sea, on an unsure day waves over their limit. The window is the best run without such hours, with the score of exactly those; if none is left, the beach has a red dash and a reason (`sheltered()` in `web/app.js`).
- **The bigger the day, the louder.** Where the current is dangerous for at least half of the light hours, the headline says so, the hours are red-brown and the day has a red dash, also when the waves alone are too big already (`wild()`). In the list these beaches have one heading of their own, "Dangerous current", not the words behind every name. Beaches of another level stay grey: "Experts only".
- **On a phone the board's card closes the picture,** with round corners, and goes on into the list without a seam. On a computer the sea dissolves into the light of the page (`--lap`, 40 px).
- **Arrow keys change the hour,** on the page, in full screen and on the map, also after a day was tapped.
- **The headline of a beach names the danger first,** then the size. "A bit big" only where the score is 1 or more, below that it is "Too big". A low score is grey: it is not an error.
- **Left and right:** currents and places are seen from the sand, with the sea at the top of the map. Waves are named as the surfer rides.
- **Beginners** see where to stand, never a line to paddle out.
- **Intermediates** see the peaks that suit them and, unless the current is dangerous, the way out. With a dangerous current there is no line and the verdict is “Look first”; a strong one is named and takes a little off the score. An official orange warning for waves keeps them out, like beginners.
- The words and the list come first; three.js loads after them. With data saving on it waits for a tap on fullscreen; until then a plain sky and sea stand there.

## Addresses

`#/` the board, on a phone `#/?b=amado&h=10` with this beach on the picture, `#/who` profile, `#/arrifana?d=2026-12-30&h=10` a beach on a day at an hour, with friends also `&p=1` through the eyes of the second of them, `#/log` what was seen and how good the forecast was.
- **Crowd in words only** (Florian, 29 Dec 2026): Quiet (up to 5 surfers), Medium (up to 15), Busy, Crowded (from 40). No number of people anywhere on the page, not in the notes and not in what was seen. `engine/facts_check.js` fails if one comes back.
- **Find a beach** (Florian, 29 Dec 2026): one button at the top of every page and on the map, or the key `/`. Accents, "Praia da", one wrong letter and the name of the next town do not matter. Behind each beach stands its score of the chosen day, or whom it suits.
- **Rows of the board:** crowd, wind and size stand in columns, numbers end on one line. The unit stands behind the number, not in a head.
- **Facts of an hour: every fact stands under the heading it belongs to** (Florian, 29 Dec 2026). Four columns with one big answer each: Waves (close-outs, direction), Power with energy and swell (sets, your waves), Wind (and the tide), Current (paddling out, crowd). Beginners: Waves (power), Where to stand (close-outs), Wind (tide), Current (crowd). On a phone the first two columns, a line, the other two. All columns share their rows: a big answer is exactly as high as two small ones with their gap. The line under Power has a quarter for each word (gentle, medium, strong, heavy), the dot moves inside it with the energy.
