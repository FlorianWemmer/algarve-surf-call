# The recommendation for people

29 Dec 2026. The forecast stays the same, preference rules move the score per person. Interface: `out/api.md`.

## Verdict

- **Board matters most.** Size on that board, then how steep the beach is.
- **Stance is a tie-breaker:** goofy and regular differ by 0.6 points or less in 9 of 10 hours, by 1 at most.
- **Paddle power** opens up powerful days (Amado, Tonel). It never lowers the score of a beach.
- All weights are judgement. Sources give the direction, never a number.

## Lefts and rights (`engine/sides.json`)

| Sure | Beaches (share of lefts at the usual NW swell) |
|---|---|
| Clear | Arrifana point 0%, Zavial point 0%, Carrapateira left 100%, Ingrina 97% |
| Fairly | Ponta Ruiva 75%, Cabanas Velhas 28%, Porto de Mós 33%, Castelejo 62%, Burgau 38%, Cordoama 40% |
| Half and half, weak | Amado 45, Bordeira 55, Barranco 50, Zavial beach 52, Meia Praia 43, Arrifana 47, Rocha 55, Beliche 50, Vale Figueira 55 |
| Hardly known | Tonel 52 (sources contradict each other), Mareta 42, Telheiro 60, Luz 48, Vau 58; Martinhal and Salema: nothing found |

- **Nobody has counted waves.** The shares are my reading of guides and about 50 dated reports. The score pulls them towards half by what is missing.
- **Swell direction:** swell from the right, seen from the sand, makes more rights. Soul & Surf says so for Porto de Mós and Burgau (west swell right, easterly left), Red Bull for Oahu's North Shore. The size of the shift is a guess. Only 3 of 35 dated directions have weather on file, so it is untested.

## Boards

| Rule | Evidence |
|---|---|
| Longboard knee to chest high, fish waist to head high, shortboard from chest high | Rapture Camps; Backcountry (extract); evo: weak waves want volume |
| Longboard and fish lose on steep, hollow waves | Rapture Camps; Soul & Surf: Cordoama and Bordeira not for longboards unless tiny; Surf Atlas: Castelejo better for shortboards |
| Soft beaches: longboard a little better, shortboard worse | Soul & Surf on Burgau, Arrifana, Ponta Ruiva |
| Longboard and foam can't duck-dive: less power is fine | Rapture Camps; Inertia (extract) |
| Beginners lose on small boards | Rapture Camps, Surfertoday (extract) |

**Check against dated reports:** 43 mention a longboard, mid-length or foam board. 35 of them say small, waist high or flat, one says "by no means small", the others no size. Only 7 have weather on file: the longboard scores above the shortboard on 6, not on the big one (Arrifana, 5 Dec 2022). Weak support, and nothing similar exists for fish or shortboard.

**Left out, no evidence for a weight:** close-outs and chop per board.

## Stance

394 recreational surfers said they surf better front side and fall more back side. On the 2014 world tour scores hardly differed, though goofy surfers went left more often (48% against 35%; Furley, Dörr, Loffing, read only as extracts). So: beginner 0, advanced up to 12%, expert up to 4%, half as much again on hollow beaches.

## Paddle

Limit for power (face² x period): 45, 63, 90 for advanced; 80, 150, none for expert. Current counts less for stronger arms. They also get more waves in a crowd, which changes the ranking only.

## Tests

- `people_check.py`, `people_check.js`: 224 shared cases, 18 checks, all pass. Python 3.9 and 3.15 give the same answers.
- **Same calls as before:** 45 daily calls, no first pick changed. Second and third place swapped once.
- **Closed hours:** no window, alone or together, contains one, not even when every hour is rated 10.
- **How much my numbers matter** (195 picks, each number halved or raised by half): the small-wave factor moves up to 38 picks, every other one 7 at most. Check that one first with your own sessions.

**30 stored winter days, most frequent picks**

| Person | Picks |
|---|---|
| Group | Cabanas Velhas 6, Barranco 6, Amado 4 |
| Advanced goofy | Barranco 8, Beliche 4, Amado 4, Cabanas Velhas 3 |
| Shortboard, normal arms | Tonel 6, Zavial beach 6, Cabanas Velhas 5 |
| Longboard | Barranco 13, Cabanas Velhas 5, Burgau 5 |
| Expert | Zavial point 11, Tonel 6, Carrapateira left 5 |
| Expert goofy, longboard | Barranco 14, **Beliche 7**, Ponta Ruiva 5 |

My doubt is Beliche for longboards: a bodyboard wave with many steps. Two dated reports have big boards there on small days.

## Changed in build.py

Based on the newest version with `available()`. I read only that file in the repository.
- `personal` per day and `people`: 57 KB
- The levels' "together" now follows the planner's rules. One change in 15 days: 7 January 16 to 18h instead of 15 to 18h, because beginners need 3.5
- `window()` rounds the same on every Python version: scores move by 0.1 at most
- New: `main(raw=, write=False)` for tests, `CAP` in `model.py`, `surf.py people`

## Not reached

Hutt 2001's table of skill against wave (Waikato refused access), The Inertia and Lonely Planet (refused), Wannasurf (no answer).

## Sources

Read: [Soul & Surf](https://www.soulandsurf.com/wp-content/uploads/2021/08/SS-Algarve-Surf-Guide.pdf), Surf Atlas ([Sagres](https://thesurfatlas.com/surfing-portugal/sagres-surf/), [Amado](https://thesurfatlas.com/surfing-portugal/praia-do-amado-surf/), [Beliche](https://thesurfatlas.com/surfing-portugal/praia-do-beliche/), [Cordoama](https://thesurfatlas.com/surfing-portugal/praia-da-cordoama/), [Aljezur](https://thesurfatlas.com/surfing-portugal/aljezur-surf/)), [Rapture Camps](https://www.rapturecamps.com/learn-to-surf/surf-equipment/board-types), [evo](https://www.evo.com/guides/how-to-choose-a-surfboard) (part), [Red Bull](https://www.redbull.com/us-en/north-shore-swell-direction-cheat-sheet), [Scarfe 2003](https://escholarship.org/content/qt6h72j1fz/qt6h72j1fz.pdf). Extracts only: Backcountry, Inertia, Surfertoday, Surfergalaxy.
