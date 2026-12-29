# Terrain of 26 beaches

**Verdict.** No terrain change earned a place in the score. New: backwash by tide, the bigger end of the beach, sun hours, hazards, real ground for the 3D view.

## Main find
The coastal LiDAR of 2011 is on EMODnet without a login (CC BY 4.0). It covers all 26 beaches from the cliffs to 7-20 m of water, in cells of about 14 m. The old grid has 115 m. DGT's newer LiDAR needs an account. COSMO's help page refused automated reading; I did not pursue it.

## Tests
`bench.py 2012-01-01 2025-06-30`, 165 sizes. Before: gap 0.356, rank 0.248, top 5 0.497, missed 0.282.

| Idea | Result |
|---|---|
| Headlands missing in `exposure` | None missing. Full-detail coast with every islet: all numbers identical |
| View averaged over 3 or 5 points of beach | gap 0.356, rank 0.247: noise |
| Shelter by stacks | nothing measurable for a whole beach |
| Swell traced over the LiDAR (40 m grid) | Arrifana / open coast 0.70 (coarse grid 0.85, published 0.62-0.65). Against 340 reports and cam readings, beach factors relearned: west +0.001, Sagres +0.017, south +0.003 in log error (higher is worse). Not shipped |
| Score x (1 - c x backwash) | rank 0.249 to 0.261, missed 0.288 to 0.337: worse. Not in the score |

The bench after my change is identical.

## Backwash
From run-up (Stockdon 2006), sand slope, and the foot of the cliff. For a 1.5 m, 13 s set.

- **Strong at high tide and in the line-up (0.74-0.99):** Cabanas Velhas, Arrifana point, Zavial (both), Salema, Burgau, Beliche, Mareta, Ingrina, Vau.
- **Medium (0.55-0.60):** Luz, Telheiro.
- **At the shore only:** Tonel 0.67, Arrifana 0.58, Ponta Ruiva 0.51. Waves break 90-120 m from the wall.
- **Little (up to 0.4):** the rest. Praia da Rocha is uncertain (gap in the LiDAR).
- **Low tide:** under 0.25 everywhere except Rocha.

Beliche on 28 Dec: 0.07 at low tide, 0.68 at 17:00, which fits the surfer's report. Support is thin: the three beaches that guides or surfers name rank 6th to 10th of 26, and the link with the guides' high-tide ratings is weak (-0.21, chance 15%). My assumptions: rock returns 70%, winter sand up to 0.7 m lower, "in the line-up" means within 80 m.

## Other facts
- **Bigger end:** Beliche left +21%, right -37%. Arrifana left (south) +14%, right -11%. Zavial right +11%, left -16%. Order agrees with the guides at Arrifana, Tonel and Zavial.
- **Direct sun on the sand, 28 Dec:** Castelejo 10:25-16:00, Ponta Ruiva from 10:10, Telheiro from 10:05, Arrifana from 09:25.
- **Sand now (Sentinel-2, 9-26 Dec against late summer, same tide):** Cordoama's waterline is 36-52 m further inland. Elsewhere no clear loss.
- **Hazards:** `hazard_add` for 16 beaches. `spots.json` is untouched.

## Files
- `data/geo/terrain.json` (110 KB): 172 rocks with outline and height, reefs, cliffs, headlands, walls, streams, steps, backwash, skyline, sources, confidence.
- `data/geo/terrain_heights.json.gz` (213 KB): land and sea floor, 1.6 x 1.6 km per beach, 20 m steps.
- `engine/terrain.py`: `backwash()`, `sunny()`. `engine/model.py`: two lines, adds `backwash` to each hour.
- `out/seafloor_lidar_2011.npz`: whole LiDAR, for channels and paddle-out. Scripts: `research/lab/terrain/`.

## Corrected on 29 December
- Lorenz's agent found that highest and lowest echo of each LiDAR cell were swapped, so the rule "rough ground is rock" never worked. With the fix there are 172 rocks instead of 126, and 78 instead of 44 that the tide covers and uncovers.
- How real they are, against white water on low-tide satellite pictures: 41-79% where the whole 14 m cell is that high, 11% (2 of 19) where only its highest echo is, 3% on ordinary deep floor. The 16 unsupported ones carry `doubtful`.
- The ground lies 0.3 m lower against our tide than first assumed. Piers and breakwaters are no longer listed as rocks.
- No line for the way out comes closer than 66 m to a rock. `check_engine.py` tests 40 m.

## Gaps
- Sandbanks and beach slopes are from 2011.
- Narrow rock tips can be metres higher; Martinhal's islets come from the 30 m model.
- On the west coast some reefs may be bars (`maybe_sandbar`).

## Licences
OpenStreetMap ODbL 1.0; EMODnet LiDAR and DTM CC BY 4.0; Copernicus DEM and Sentinel-2 free with credit. See `data/geo/LICENSE.md`.
