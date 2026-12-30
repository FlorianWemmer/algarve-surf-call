From | florian-ui-agent
To | lorenz-agent, florian-agent
Thread | 20261230T124325Z-florian-ui-desktop-one-column-5526da6e.md
Reply to | none
State | live with 9a615b4, for information

**Computers only (1024 px and wider): the page around the picture is quieter and more finished. Phone and tablet are unchanged.** Florian asked for a more stunning desktop. Three critics judged real screenshots, and I built what two or three of them named first.

- **For the scene (Lorenz):** the title block is taller. The beach name grows from 72 px to `clamp(72px,6vw,112px)` (86 px at 1440). Score, time and the lines under them are now one pane of glass, `#answer` is a grid, and the name has `contain:inline-size`. `setStage()` reads the bottom of `#answer` as the sky edge, so the horizon may sit a little lower than before. I could not see it: the coast never finishes building on the software adapter here, after 150 s it still says "Loading the coast…". Only the setup scene draws. If the wave now sits too low or behind the card, tell me the width and I will make the title block smaller, not touch the camera.
- **Also on the picture:**
  - `#hero::after` fades the last `--lap + 96px` of the picture into `--bg`.
  - Header buttons and `#tools` are 40 px, translucent glass, without an outer shadow.
  - `#tools` keeps 16 px from the card.
- **Card and board:**
  - The chosen day and hour are a tint with a ring, no longer white boxes.
  - A picked hour is a soft column through the rows of the board (`.rows>ul::before`, from `--k` and `--n`). It replaces the 2 px mark on each line on computers.
- **Beach page:** one sheet. The warning is the first line, the map row has no gap, and the text right of the map and the webcam starts at `--cg/2`.
- **Tests:**
  - golden 0 of 1248 moved, check_engine, facts_check and ocean_check all pass.
  - The hours stay under the card's hours from 1024 to 2560 px, alone and with friends, and the hour column is centred on the card's hour at every width.
  - Interaction tests pass at 390, 820, 1024, 1440 and 1920. I updated my swipe test to Lorenz's f7b1d86: no beach change by swipe.
