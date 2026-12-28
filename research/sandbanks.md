# The sand this winter, from above

28 Sentinel-2 scenes (5 September to 26 December 2026) and 12 from autumn 2025, read by eye and measured. Details per beach: `beaches.json`.

## What is solid
- **The storm of 19-21 December (8.4 m in the wave model) reshuffled some beaches and spared others.** Match of the bottom pattern before and after (1 = same; 9 to 14 December gave 0.62-0.98): Bordeira 0.14, Castelejo 0.23, Arrifana 0.36, Vale Figueiras 0.38, Amado 0.50, Cordoama 0.71, Tonel 0.90. Cloudier water on the 26th may lower it a little.
- **It flattened beaches rather than stripping them.** Waterlines moved 5-30 m, mostly out at low tide and back at mid tide. Error: 5-12 m.
- **The west coast is narrower than in autumn 2025:** Bordeira 26 m, Cordoama 21, Amado 16, Telheiro 14, Castelejo 11. It seems last winter's sand has not fully returned.
- **Beaches get steeper towards high tide.** West: 0.02 at low, 0.03 at mid. Sagres coves and the south: 0.02-0.05 at low, 0.03-0.10 at mid, more at high. That is where the shore dump comes from. Surveys at Arrifana and Monte Clérigo were 10-30% steeper than mine.
- **North-west swell hardly reaches Mareta, Martinhal and Salema.** With 4.7 m from 312° on 19 November they were almost flat.

## Beaches that matter most

| Beach | Banks now | Best | Avoid |
|---|---|---|---|
| Arrifana | north bar and trough gone, one even line | mid tide, north third or south-middle | low tide from about 1.5 m |
| Bordeira | new peaks about 300 m apart, channels between; river mouth shut | mid tide, between the channels | high tide when big |
| Amado | one unbroken line at low; outer bank in the north, deep centre | mid to high | low tide |
| Cordoama | unchanged; deeper 100 m south and 370 m north of the access | mid tide, north of the access | 3 m and more outside |
| Castelejo | gap two thirds of the way south | mid tide, north of the gap | south headland rip |
| Tonel | unchanged; gap 110-160 m south of the stack | low to mid, beside the gap | north bank when big |
| Beliche | two peaks, open water between | low to mid, west-centre | high tide |
| Zavial | short peaks at mid, one straight 400 m wall at low | mid tide | low tide without looking first |
| Porto de Mós | rock shelf from 400 m west of the access works in every scene | mid tide, west shelf | |
| Rocha | straight, no banks | mid tide, east half | low tide |

Mareta: small bank in the east half, dump in the west half.

## Against spots.json
**Changed: Rocha, `closes.tide` at low from 1 to 0.67.** Webcams show total close-outs in 7 of 12 pictures at low tide and 2 of 16 otherwise (p 0.015). Reports of 2015 and 2016 say the same. On 26 December waves broke 15 m from the sand along the whole beach; at mid tide on the 24th, 78 m out. The value is what `engine/tune.py` estimates for low tide; it would also cut the size to 1.0 m and high tide to 0.62, which I left out. Two timed reports from 2016 speak against the change.

| `bench.py 2012-01-01 2025-06-30` | rank | top5 | missed |
|---|---|---|---|
| before | 0.253 | 0.472 | 0.313 |
| after | 0.260 | 0.479 | 0.313 |

Rank gets slightly worse, mostly through reports without a time, averaged over the whole day. In `shape_check.py`, closing days outrank peeling days in 90% of pairs, before 87%. I tried nine other settings on the same bench: its small differences are noise.

**Suggested, not applied:**
- Beliche tide 0.6/1/0.8 -> 0.8/1/0.6. Timed sessions: 8 low, 5 mid, 2 high (p 0.06). Bench 0.250, within noise.
- Rocha tip: "mid tide" instead of "low to mid".
- Vau text: the sand transfer stopped unfinished in June 2026, with a restart planned after the season. I found no later report and no wider beach.

**Open, too little evidence:** high tide may be marked down too much at Porto de Mós and Cabanas Velhas, low tide at Castelejo. Mareta's `tide_size` can't be tested from above.

**Supported:** 400 m between banks in `model.py`. Holes before the storm averaged about 460 m apart at Bordeira, 430 m at Cordoama.

## What can't be known from above
- Depth over the banks and whether a wave peels. A scene is one instant every few days, always around 11:30.
- Anything since 26 December. The next passes are on 29 December and 3, 5 and 8 January, if the sky is clear.
- The slope where head-high waves break, except roughly at beaches with a webcam.
- Highest water: no scene.
- Closing sizes: those in `beaches.json` come from `spots.json`.

## Sources
- Sentinel-2, Copernicus/ESA, via AWS open data, free licence with credit.
- Loureiro 2012 [a](https://storre.stir.ac.uk/retrieve/5dabbe25-fa94-4aa0-aa9f-89142648129d/Loureiro_etal_2012a_PostPrintAuthorVersion.pdf) and [b](https://www.stir.ac.uk/research/hub/file/1446703): storm rips, slopes, southern beaches.
- [APA storm report](https://cdn-images.rtp.pt/icm/noticias/docs/e3/e381055d710fdcd210b6c46a84f56d58_518ce6adc63d148068b42e6ec862ddf2.PDF), 2026: none of our beaches found in it.
- [Postal](https://postal.pt/algarve/esta-praia-e-uma-das-mais-famosas-do-algarve-chega-ao-verao-com-obra-nao-terminada-suspensa-pode-ir-a-banhos/), June 2026: Vau works.
- Not used: COSMO surveys (closed to programs; a person can look at cosmo.apambiente.pt), CORE (bot check), Landsat (needs an AWS account).
- No news found on damage from the December storm.
