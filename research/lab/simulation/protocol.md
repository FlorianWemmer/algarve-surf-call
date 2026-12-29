# Protocol, written 2026-12-28 23:29 UTC, before any simulated share was compared with a sighting

**SIM, fixed now**
- SWAN 41.51, unstructured mesh "m" (25 m at the beaches), LiDAR 2011 + EMODnet, JONSWAP bottom friction 0.038, no wind, no breaking (linear), water levels -1 and +1 m.
- Sea offshore: JONSWAP 3.3; Goda-Mitsuyasu spreading, Smax 10 at 6 s, 15 at 10 s, 25 at 12 s, 40 at 16 s, 60 at 20 s (already in research/lab/seafloor/kshare.py, not chosen here).
- Share K at 5 m depth, mean energy of five points over 400 m of beach. K^2 = sum E cg/cg0 / E0, then beach-normal flux from 5 m to 2 m as in kshare.py, except at the three point breaks. Mean energy of the two water levels.
- Per metre at the model cell the engine reads: own W cell on the west coast, SW for Atlantic swell at Sagres and south, own S cell for easterly sea.
- No LONG, no north, no floor_scale, no Arrifana table, no factor. BUOY, GROW, EASTERLY (offshore model bias) and face_height stay in both.

**Opponents**: P = present physics with LONG and north, but factor = 1 and floor_scale = 1. P0 = the same with LONG = north = 0.

**Data**: (a) webcams, mean per beach, day and reader, level of each beach x reader removed; (b) reports up to 2025-06-30; (c) later reports; (d) 28 Dec 2026, 15:00.
Miss = mean |log(seen / said)|. Reports divided by 1.16 as in bench.py. Physics alone: as is, and after one common scale for all beaches.
Tuned: factor per beach relearned from reports and cams with tune.factor(), the same for each model, judged on months it did not see.

**Test**: paired bootstrap, 4000 draws of whole days; by region, direction band (<290, 290-315, >315 deg, local sea S-E) and peak period band (<11, 11-14, >14 s).

**SIM is adopted (whole, or for one of west / Sagres / south) only if**
1. cams: smaller miss in at least 90% of draws,
2. videos: smaller mean miss on Zavial and Cabanas Velhas,
3. tuned reports: not worse by more than 0.005.
Variants (other friction, spread, depth, Gaussian, no LiDAR bar, SWAN diffraction) are for the error bars, not for choosing.

**Addition, 23:54 UTC, still before any comparison with a sighting.** A mild-slope model (true diffraction) turned out affordable for the coast from Ponta Ruiva to Rocha. So there are two candidates:
**S** = spectral balance (SWAN's equations, no diffraction), **D** = S on the west coast; at Sagres and in the south the energy at 6 m depth comes from the mild-slope model. D is the main candidate because it contains more physics, S is reported beside it. Same spread, friction, levels and rules for both.

**Second addition, 2026-12-29 00:14 UTC, still before any comparison.** About 540 more past days with full weather arrived (data/backtest): webcams and reports use every day with weather on file. No reports after 2025-06-30 are in this workspace, so test (c) can't be done here.
Extra test (e), secondary, does not decide: satellite foam widths (research/lab/satellite), per beach the rank correlation of width with said size on Atlantic days with full weather, averaged over beaches, paired bootstrap by scene.
Sand of December 2026 (facts/depth_now): variant for the error bar; the main table keeps the 2011 floor if it moves shares by less than 10%.
