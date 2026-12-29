# Where the sand lies now: 26 beaches, state of 26 December 2026

**Verdict.** Rock and reef: keep the 2011 laser survey. Sand: colour beats the survey on the Sagres and south coast (typical error 0.3 m against 0.5) and, by less, on the west coast (0.4-0.8 against 0.7-1.0). After the storm it works in the south, at Sagres and at Bordeira; elsewhere in the west the water was cloudy, so the map is mostly the sand of 4-14 December with a wider error.

## How
- 11 Sentinel-2 scenes: 29 May 2023 and 17 July to 26 December 2026. Fewer than planned: slow download.
- Brightness against depth, fitted per scene and beach on the survey's sandy floor, minus haze and cliff shadow.
- Sand of 4-14 December, updated with colour of the 26th, foam edges and waterlines of the 24th and 26th. Rock stays as surveyed.

## Survey zero
Calm waterlines on 8 scenes and the Lagos tide table both put the survey's zero **2.4 m** (+-0.15) below the zero of `engine/tide.py`, not 2.1. So heights in `terrain.json` are about 0.3 m too high, which matters for backwash.

## Errors (typical miss in metres, half are smaller)

| Water depth | 1-2 | 2-3 | 3-4 | 4-6 | 6-8 | 8-10 |
|---|---|---|---|---|---|---|
| Rock, sand law, south | 1.1 | 1.0 | 1.0 | 1.3 | 2.3 | 2.5 |
| Rock, sand law, west | 2.1 | 2.0 | 2.0 | 3.2 | 3.0 | 2.6 |
| Rock, own law, south | 0.6 | 0.9 | 1.0 | 1.0 | 0.9 | 1.1 |
| Rock, own law, west | 1.2 | 1.3 | 1.4 | 1.4 | 1.1 | 0.9 |
| Sand map against a left-out scene, south | 0.4 | 0.3 | 0.3 | 0.3 | 0.4 | 0.3 |
| same, west | 1.0 | 0.6 | 0.4 | 0.4 | 0.7 | 0.8 |
| 2011 survey against that scene, south | 0.7 | 0.4 | 0.5 | 0.5 | 0.5 | 0.4 |
| same, west | 1.5 | 1.0 | 0.8 | 0.7 | 1.0 | 0.9 |

- Rock: single scenes; own law with 100 m blocks left out. Beyond 10 m it reads 2 m too shallow.
- Left-out scene: 14 December. It leans on the same survey for its scale, so a shared error would not show.
- At the waterline, which leans on nothing: 0.35 m south, 0.42 west. The survey does as well there (0.41, 0.37).
- Foam edge: face / depth about 0.96, but half the cases lie outside 0.64-1.94; 0.6 m scatter along one beach. Good for shape, not for depth.
- Large misses are more frequent than `sigma` suggests.
- Not tried: waves as a ruler, ICESat-2.

## Did the storm move the bars?
Match of bars and holes 9-14 December, then 14-26 December (1 = same; haze lowers the second): Mareta 0.90, 0.89. Beliche 0.81, 0.60. Cabanas Velhas 0.92, 0.58. Tonel 0.91, 0.49. Zavial 0.78, 0.47. Arrifana 0.72, 0.38. Amado 0.63, 0.26. Barranco 0.86, 0.02. Bordeira 0.83, 0.00.

## Where it is usable

| | Beaches |
|---|---|
| Good after the storm (0.3-0.6 m) | Tonel, Beliche, Mareta, Barranco, Ingrina, Zavial, Salema, Cabanas Velhas, Burgau, Luz, Porto de Mos |
| Fair (0.7-1.2 m) | Arrifana, Amado, Bordeira |
| Shape only, mostly before the storm | Vale Figueiras, Cordoama, Castelejo, Ponta Ruiva, Telheiro |
| Beyond 6 m doubtful | Meia Praia, Vau, Praia da Rocha |
| Mostly dark floor | Martinhal |

## Rock or sand
Of 107 dark smooth patches found in 2026 (13 beaches), 78 were dark in May 2023 too: rock or weed. **Not dark then: the patch in the middle of Amado.** It is a hole or freshly bared rock; on 24 December waves broke beside it, not on it.

## Gaps
Missing in the survey: the east sand of Rocha, water beyond 8-10 m at Meia Praia, Vau, Rocha and Bordeira, Martinhal's islets. Filled by colour where it reaches, else by the 115 m EMODnet grid (`sigma` mostly above 1.5). Nothing known: empty.

## Files
`out/depth/<beach>.npz` and `.png`; code in `out/code/`. Water depth = `depth` + `tide.level()`. `about` explains fields and `source` codes.

Contains modified Copernicus Sentinel data 2023-2026. EMODnet HR LiDAR 2011 (DGT, APA, IHPT; flown 22 June to 19 August 2011) and DTM 2024, CC BY 4.0. Not for navigation.
