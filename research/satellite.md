# Surf seen from space: 217 Sentinel-2 pictures

**Verdict: keep the model as it is.** The pictures show no error in its swell shares for any Atlantic direction and favour the sea-floor blend over the old shares. Likely but unproven gap: strong easterly to south-easterly sea on the south coast looks too small.

## Method
- 217 scenes, 2017-2026, about 11:30 UTC, near infrared and blue, 1.28 km per beach: 4,522 usable beach pictures.
- Every 10 m along 100-550 m of beach: waterline = last sand, outer edge = outermost foam. Width = mean of the median and 90th percentile. Clouds are judged on the land. Checked by eye (13 beaches).
- Waves: 44 full days on file, 101 from the season archive (matches full days within a few percent), 8 from ERA5. These 153 are fitted. 64 summer scenes have only a total sea on file: measured, not fitted.
- Corrections are relative to each beach's own average, so unknown slope drops out.

## How well it tracks
| | Rank correlation, width and model | Width and offshore height |
|---|---|---|
| West coast (10 spots) | 0.78-0.85 | 0.62-0.86 |
| Tonel, Beliche, Zavial | 0.78-0.81 | 0.50-0.68 |
| Mareta, Barranco, Ingrina, Rocha, Vau, Cabanas | 0.63-0.73 | 0.38-0.57 |
| Luz, Porto de Mós, Burgau, Meia Praia, Martinhal, Salema | 0.41-0.63 | 0.27-0.45 |

- Scatter in face, west coast: 20-30%, picture noise included.
- Webcams, 29 same-day pairs on 10 days: rank correlation 0.82 with picture sizes, 0.76 with the model. Typical miss 0.31 and 0.32 (log), 0.26 for their average.

## Swell share
- **Atlantic directions:** no band at any beach clears the bar (2.6 standard errors, 10 scenes). Uncertainty 7-15% on the west coast and Tonel, 10-40% in the bays.
- **Old shares, blend or traced:** neither alternative clearly beats the blend at any of 16 Sagres and south spots. The old shares miss more at Barranco, Zavial, Mareta and Beliche (2-2.4 standard errors).
- **Period:** long swell gains more than the model says at Barranco and Ingrina (x1.47 in height per 3 s) and Zavial (x1.19), about 3 standard errors. Old reports there show no such trend, so not adopted.
- **Compression:** width grows with predicted face to the power 1.0-1.45 on open beaches. That speaks against flattening the formula.

## Easterly to south-easterly sea
The pictures show 60-100 m waves from 120-145 degrees. Height factors when this sea dominates: Rocha 2.7, Mareta 2.0, Beliche 2.0, Meia Praia 1.7, Burgau 1.7, Salema 1.6, Cabanas 1.5, Luz 1.5, Porto de Mós 1.3; Barranco 0.8.

Why it isn't in the model:
- On held-out days one common factor doesn't help; factors per beach cut the miss 7% (1.8 standard errors).
- Webcams on such days: x1.10 over 16 sightings. Luz agrees (x1.49), Rocha does not (x0.98).
- Only three old reports fall on such days, so the bench can't judge. Five variants were tried.

## Where surf starts
Offshore height for 30 m of white water, 12 s, from 300 / 320 degrees (m): Tonel 0.2 / 0.3, Zavial 0.7 / 1.0, Beliche 1.2 / 1.9, Rocha 1.4 / 2.2, Barranco 1.4 / 1.8, Porto de Mós 1.8 / 2.6, Mareta 2.3 / 4.3, Cabanas 2.3 / 2.9, Luz 2.7 / 3.4, Burgau 2.9 / 3.9, Meia Praia 3.4 / 4.2. Raw counts roughly agree.

## Close-outs
Unbroken white bands grow more common with size: Bordeira 37% at 1 m, 69% at 2 m; Tonel 55%, 80%. Zavial, Mareta and Porto de Mós mostly show one band. This does **not** match webcam close-out marks (correlation about 0, 26 pairs), so don't tune limits with it.

## Limits
- Picture sizes are in the model's units. Slope x width puts the beaches' levels within 0.7-1.5 of the west coast, good to about a third.
- One moment a day, late morning. 5 GB read.
- Bench: 0.360 typical gap, model unchanged.

## Files
`satellite.json`, `response.json`; code: `s2_list`, `s2_get`, `s2_measure`, `s2_model`, `s2_response` (needs `work/`).

## Sources
Contains modified Copernicus Sentinel data 2017-2026, via [Element84 Earth Search](https://earth-search.aws.element84.com/v1) on AWS; free with credit. Waves and wind: Open-Meteo (CC BY 4.0), ERA5 (Copernicus Climate Change Service).
