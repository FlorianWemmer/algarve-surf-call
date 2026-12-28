# Peeling or closing out

**Partly adopt.** Safe for the ranking, useful as a warning, not reliable about shape.

## Rule
A wave that breaks on a bank but not in the channel beside it leaves a shoulder. Big enough to break in the channel too, it closes out. `shape()` in `engine/model.py` estimates the share of set waves that close, from:
- **Size** against the beach's closing size, with Rayleigh wave heights.
- **Tide:** closing size x0.75 at the end of the tide where guides report dumping (my estimate: 1 m of water in 4 m breaking depth).
- **Crest length:** period, assumed directional spread, crossing swells and beach angle, against 400 m bank spacing.

Below 1/3 is peaks, up to 2/3 mixed, above closing out. Score factor for advanced and expert: 1 - 0.6 x shape² (beginner 0.2). `max_face` stays underneath; removing it was not better.

Points and reefs are exempt. Angle alone cannot help: 14 s swell arriving 40° off meets a plain beach at about 10°; about 30° is needed. Wind and Iribarren number are left out: no usable numbers found, and wind is already scored.

## Parameters
`closes` in `spots.json`, 21 beaches, each with its origin: guides' closing face x1.22 (the project's scale), averaged with their offshore limit run through our size steps. The two differ by up to 40%, at Rocha by half. Telheiro, Martinhal, Salema and Vau are guesses.

## Agreement with 66 texts
Labelled beforehand; first run, untuned.

| Written | peaks | mixed | closing out |
|---|---|---|---|
| peaks (51) | 46 | 3 | 2 |
| mixed (6) | 5 | 0 | 1 |
| closing out (9) | 4 | 1 | 4 |

50 right; always saying "peaks" gets 51. Closing days outrank peeling days in 87% of pairs, plain size in 85%: crest length and tide are not proven here. The page therefore prints only "mixed shape" and "closing out".

## 28 December
Arrifana: 09h 0.55 mixed (seen: closing); 12-15h 0.41-0.47 mixed (clean lines); 16h 0.75 closing (right); 19h 0.77 closing (wrong); 21h 0.23 peaks (right).
Tonel: 0.27 peaks (seen: many close-outs); day before 0.18 (right).

## Bench, 2012 to June 2025

| | rank | top5 | missed |
|---|---|---|---|
| before | 0.273 | 0.436 | 0.288 |
| after | 0.265 | 0.455 | 0.288 |

The 0.6 was tuned here: full strength ranked better (0.258) but missed 3 more sessions. Chosen on 2012-2019; on 2020-2025 rank went 0.227 to 0.223, within noise.

## Limits
- Nine closing texts, five only implied. People post good days.
- Crossing swells are untested before October 2021 (one combined sea).
- Eight label days were downloaded from Open-Meteo.
- Barranco's and Zavial's offshore limits rest partly on sessions after June 2025, which may overlap your hidden test.

## Sources
Read: [Scarfe 2003](https://escholarship.org/content/qt6h72j1fz/qt6h72j1fz.pdf) (peel angle; cites Walker, Hutt, Mead & Black), [Loureiro 2012](https://storre.stir.ac.uk/retrieve/5dabbe25-fa94-4aa0-aa9f-89142648129d/Loureiro_etal_2012a_PostPrintAuthorVersion.pdf) (Arrifana). Search summary only: [30° limit](https://www.swellnet.com/news/coastal-creationism/2015/10/19/coastal-creationism-part-1-basic-reef-shapes), [bank spacing](https://pmc.ncbi.nlm.nih.gov/articles/PMC7679394). From memory: Longuet-Higgins 1952.
