# Starting values and where they come from

**Open west coast.** Face height = 0.8 x Komar-Gaughan breaker height. Check: a published SWAN run gives 3.1 m breakers at open Monte Clerigo in 2.8 m, 13 s swell; ours gives 3.1 m. At 1.7 m, 11 s: 1.7 m against our 1.85 m.

**Arrifana.** Shares of offshore height set so breakers are 0.62-0.65 of the open neighbour (same SWAN run, swell from about 300 deg).

**South coast.** Share = geometric midpoint of random-wave diffraction (floor) and the wave model cell nearest the shore (ceiling), from the real coastline. Then checked against 139 dated sessions of one local guide, Oct-Apr 2021-2026. We assume the days he chose had a chest to shoulder high face (1.15 m) at the median, 1.4 m at Tonel. That assumption is ours.

| Spot | Sessions | Offshore swell he surfed it in (p20/p50/p80) | Our face on those swells, before correction | Correction to the share |
|---|---|---|---|---|
| Beliche | 30 | 2.1 / 2.6 / 3.6 m | 1.0 / 1.1 / 1.5 m | x1.02 |
| Mareta | 9 | 2.0 / 3.1 / 4.0 m | 0.8 / 1.1 / 1.4 m | x1.01 |
| Tonel | 12 | 1.4 / 2.0 / 2.2 m | 1.1 / 1.5 / 1.6 m | x0.97 |
| Porto de Mos | 11 | 2.1 / 3.1 / 3.8 m | 0.8 / 1.1 / 1.3 m | x1.02 |
| Cabanas Velhas | 15 | 2.2 / 2.9 / 4.1 m | 0.7 / 0.9 / 1.2 m | x1.19 |
| Burgau | 5 | 2.5 / 3.1 / 3.9 m | 0.7 / 0.8 / 1.0 m | x1.19 |
| Zavial | 29 | 2.0 / 2.4 / 3.4 m | 0.7 / 0.8 / 1.0 m | x1.45 |
| Barranco | 19 | 2.0 / 2.7 / 3.3 m | 0.5 / 0.6 / 0.7 m | x1.74 |
| Ingrina | 3 | 2.4 / 2.9 / 2.9 m | 0.7 / 0.8 / 0.8 m | x1.13 |
| Meia Praia | 5 | 2.2 / 3.2 / 4.6 m | 0.3 / 0.4 / 0.6 m | x1.59 |

Corrections are pulled towards 1 when there are few sessions: x^(n/(n+8)); `engine/geometry.py` computes them. The log only holds days he chose to surf, so it says what works, not what fails. Martinhal, Salema, Vau and Rocha have no usable log: theory only. One live check: on the evening of 28 Dec 2026, with 2.7 m from 320 deg outside, the webcam at Rocha showed it close to flat.

**Offshore models.** Corrected with five winters of buoy data, see buoy_validation.md.

**Close-outs.** `model.shape()`: share of set waves that break along the whole beach at once, from set size against the size the banks hold (guides' limits, `closes` in spots.json), tide, and how lined-up the swell is. Few examples exist (nine old texts), so the words "open / some close-outs / closing out" are right about as often as always saying "open"; closing days do get the higher number in 85% of pairs (`engine/shape_check.py`). Only a near-total close-out lowers the score. Choice of beach, before and after: rank 0.273 to 0.264, top 5 44% to 45% on reports before Jul 2025; 0.267 to 0.263 and 46% to 50% on later ones. It misses a good day a little more often (17% to 22%, two reports). Sightings with a `shape` move each beach's limit.
