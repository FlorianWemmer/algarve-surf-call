# Wave texts: what was found

**Files.** `dated_train.json` (664 reports, 2012-11-11 to 2025-06-29), `dated_test.json` (97, 2025-07-14 to 2026-10-14), `general.json` (26 spots), `measured.json`, `agreement.json`.

**Sources of the dated reports.** Surf Guide Algarve blog 664, Swell-Algarve 83, YouTube descriptions 14. All 97 test reports come from the one blog.

**Codes.** Lip is coded in 229 reports, open face in 200. The rest support only size, wind or crowd. Every quote was checked by script against its source text.

## Limits that matter for the model

1. **One voice.** The blog belongs to a surf guide who goes where it is good and sells trips. Close-outs are rare (16 of 200 open-face codes). Barrels are over-reported: 122 of 229 lip codes are 3. Treat the codes as "what a good session there looked like", not as how often it happens.
2. **Dates.** 240 reports carry a photo timestamp. For 420 the date is estimated from the post: `date_min` and `date_max` give the window (up to 4 days). In posts with timestamps the session was usually 0 to 2 days earlier. For a strict test use only `date_basis` "photo timestamp" or "stated".
3. **Camera clock.** From July 2025 to March 2026 the times are 12 hours off. I corrected them.
4. **Zavial.** Texts often do not say point or beach. They are filed under `zavial-beach` with a `spot_note`.
5. **Test leak outside my files.** `spots_south.json` holds size limits tuned on blog sessions up to 2026. A model using them has already seen the test period.

## Agreement on 40 reports

| Field | My second pass | Independent blind coder |
|---|---|---|
| Lip, exact when both coded | 100% (20) | 85% (20), weighted kappa 0.88 |
| Power | 100% (18) | 69% (16), 0.72 |
| Open face | 91% (11) | 91% (11), 0.79 |
| Take-off | 100% (15) | 100%, but only 3 in common |
| Speed | 1 case | 1 case |

My second pass came within the same hour, so memory inflates it. Use the right-hand column. Whether a field can be coded at all: lip 88%, open face 82%, take-off 65%.

After the test I tightened the rules (take-off only when the text says so) and removed about 230 of 970 codes. The final codes were not tested again.

## Slopes

Full text read: Arrifana beach face 2.2 degrees, sand 0.268 mm; Salema 0.304 mm and Cabanas Velhas 0.281 mm (no slope). The Arrifana paper also gives modelled breaking height for 14 offshore sizes: 35% lower on average, 60% in the north, 20% in the south.

Search extract only, unverified: Beliche 4.9, Tonel 4.3, Meia Praia about 4.6, Luz 5.7, Vau 5.1, Rocha 4.4 degrees.

These are beach-face slopes, not the bar where the wave breaks. No breaker type, peel angle or bar distance was found for any spot.

## Empty

No dated report for Carrapateira left, Telheiro or Salema. No open-face code for Ingrina or Martinhal.
