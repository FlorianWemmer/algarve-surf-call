# Sea floor instead of a guess: ray tracing for 26 beaches

*28 Dec 2026. Tested on 164 reported sizes, 2012-01-01 to 2025-06-30. Later records were not looked at.*

**Verdict: blend on the Sagres and south coast, leave the west coast as it is.** Traced shares alone do not beat today's model. Their geometric mean with the old share does, by a little.

## Depth data

EMODnet Digital Bathymetry (DTM 2024), layer `emodnet__mean`, 1/16 arc minute (about 115 m), depths against lowest astronomical tide. One WCS request to `ows.emodnet-bathymetry.eu` for 36.6-37.6N, 9.7-8.25W. DOI [10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1](https://doi.org/10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1).

Licence: EMODnet's [terms](https://emodnet.ec.europa.eu/en/terms-use-emodnet-online-services-data-and-data-products) put its data products under CC BY 4.0 unless stated otherwise. Credit: "EMODnet Bathymetry Consortium, EMODnet Digital Bathymetry (DTM 2024), CC BY 4.0". Not for navigation. ERDDAP was skipped because its robots.txt closes data queries.

## Method

- Grid 100 m, plus 2 m for mean sea level. Smoothed over water only, so cliffs don't make the sea beside them shallow.
- From five points along 400 m of beach at 7 m depth, rays every 0.5 deg are followed out to sea for 18 periods (3.5-22 s), linear dispersion. A ray that meets land carries nothing.
- `K^2 = sum of D(offshore direction) x kb/k0 x step`. Shoaling is left out because `face_height()` starts from an unshoaled deep-water height. From 7 m to 2 m only the beach-normal energy flux counts (not at the three point breaks).
- Swell: JONSWAP in period, Gaussian in direction: 30 deg at 6 s, 25 at 9 s, 19 at 12 s, 16 at 15 s, 15 at 18 s.
- Table: mean energy over 100, 150 and 200 m smoothing.
- Not included: diffraction, bottom friction, reflection, tide, currents.

## Checks

| Check | Result |
|---|---|
| Plane beach against Snell's law, 0/30/60 deg | within 0.3% |
| Angle step 0.25-1 deg, half the ray step, start at 5.5-10 m | K moves 0.00-0.04, except Martinhal (up to 0.09) |
| Wave model as upper bound, cells S1-S6, 290-330 deg | passed: ours 0.60-0.74 against 0.73-0.85 at S1, 0.15-0.42 against 0.32-0.74 further east |
| Published SWAN, Arrifana / Monte Clerigo breakers 0.62-0.65 | **failed with the table's smoothing (about 0.85)**; 0.74 at 80 m, 0.70 unsmoothed, 0.68 unsmoothed from 4 m |

The grid is too coarse for the headland at Arrifana, so its published shares stay in use.

## K at 14 s

Range = grid smoothing 80-300 m, start depth 5.5-10 m, stretch of beach, Goda spreading with Smax 10-75.

| Beach | 290 deg | 310 deg | 330 deg |
|---|---|---|---|
| Tonel | 0.80 (0.78-0.82) | 0.65 (0.64-0.68) | 0.48 (0.45-0.55) |
| Beliche | 0.40 (0.32-0.46) | 0.23 (0.16-0.33) | 0.14 (0.04-0.23) |
| Mareta | 0.30 (0.20-0.36) | 0.13 (0.06-0.24) | 0.04 (0.02-0.15) |
| Zavial | 0.37 (0.33-0.38) | 0.38 (0.32-0.42) | 0.28 (0.23-0.30) |
| Cabanas Velhas | 0.16 (0.14-0.28) | 0.16 (0.16-0.22) | 0.17 (0.14-0.19) |
| Porto de Mos | 0.14 (0.12-0.28) | 0.09 (0.06-0.18) | 0.08 (0.06-0.14) |
| Meia Praia | 0.12 (0.10-0.20) | 0.06 (0.05-0.13) | 0.06 (0.03-0.13) |
| Praia da Rocha | 0.27 (0.26-0.36) | 0.16 (0.13-0.25) | 0.11 (0.10-0.18) |
| Arrifana | 0.74 (0.65-0.94) | 0.77 (0.62-0.98) | 0.73 (0.60-0.81) |

**What it teaches.** NW swell bends round Ponta de Sagres over its 20-30 m deep foot and is thrown at Barranco, Ingrina and Zavial. They get 1.9 to 2.7 times what the old guess gave them at 310 deg, before corrections. The guide's log had already asked for x1.75 at Barranco and x1.47 at Zavial. Burgau, Luz and Porto de Mos come out 1.5 to 1.7 times too low: diffraction and the wide tail of real swell are missing there.

## Test

`python3 engine/bench.py 2012-01-01 2025-06-30`. Gap = typical distance between said and seen; lower is better.

| | All | West (54) | Sagres (36) | South (74) | Within 30% | Rank | Missed |
|---|---|---|---|---|---|---|---|
| Today | 0.374 | 0.39 | 0.37 | 0.36 | 61% | 0.273 | 0.288 |
| Traced alone, today's factors | 0.478 | 0.47 | 0.38 | 0.54 | 51% | 0.321 | 0.397 |
| **Blend, Sagres + south (in `engine/model.py`)** | **0.364** | 0.39 | 0.36 | 0.35 | 66% | 0.263 | 0.301 |

Those numbers flatter both today's model and the blend: their spot factors were fitted on these same days. Fairer, Sagres + south only (110 records):

| | Old | Traced | Blend |
|---|---|---|---|
| No spot factors at all | 0.537 | 0.489 | 0.452 |
| One scale, learned from the other spots | 0.578 | 0.480 | 0.463 |
| Spot factors relearned, tested on unseen days | 0.398 | 0.411 | 0.382 |

- Resampling days, blend beats old without factors in over 99% of 4,000 draws, and with relearned factors in about 90% (change -0.016, 80% range -0.031 to 0.000). So the gain is large for a beach nobody has reported on, and small where factors already absorb the error.
- The blend beats the old share in all 15 variants tried without factors (0.44-0.52), and is level or better with them (0.38-0.40).
- West coast, no factors: old 0.414, traced 0.501. Mostly Arrifana, plus two days when the only direction on file is a NE sea. Without Arrifana: 0.468 against 0.493.
- About 15 variants and three ways of combining were scored on these same records, so expect a little less on new days.

## Use

- `out/transfer.json`: `share[direction][period]`, plus `scale` for Sagres and south spots: the refitted spot correction on Atlantic swell. The guide-log correction is off in the blend. Local S-E sea is untouched.
- `SURF_SEAFLOOR=off|blend|trace|blend-all` switches the model. Without the table it falls back to the old path; that gives 0.374 again.
- Rebuild: `venv/bin/python out/trace.py smooth1 base smooth2`, `venv/bin/python out/build.py`, `python3 out/final.py` (about 30 s; needs numpy and tifffile, and the depth file in `dl/emodnet/`).
- Fair tests: `out/test.py`, `out/test2.py`, `out/test3.py`. Other choices: `out/variants.py`, `out/spread.py`. Open-water check: `out/cells.py`.
