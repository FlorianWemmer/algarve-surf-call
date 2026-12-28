# South coast notes: Cabo de São Vicente to Portimão

**Conventions.** Swell heights are open-ocean at 37.0, -9.33 unless marked "face". Trigger periods are peak periods: use Open-Meteo `swell_wave_peak_period`. Its `swell_wave_period` runs about 1.29 times shorter; `logged_sessions` uses that shorter one. Wind ranges with min > max pass through north. `swell_window_deg` is the straight-line view with no land within 60 km; NW swell arrives only by wrapping.

## Midwinter behaviour
Five winters of hindcast, 20 Dec–15 Jan:

- Offshore height 1.6 / 2.5 / 3.8 m (p10/p50/p90), direction usually 267–329°.
- At or above 2.5 m 52% of the time, at or above 3.5 m 17%.
- Swell from S to W above 1.5 m: only 10%.
- Lagos sees 0.8 m or more 37% of the time. E–SE seas of that size: 9%, short period (about 6 s mean).

**W/NW wrap** is the main source. **SW storms** bring size and onshore wind. **Levante** gives short, messy surf from Meia Praia to Rocha and at Mareta; Cabanas Velhas is shadowed from it.

## Wrap attenuation (hindcast, median share of offshore height)

| Offshore direction | Tonel/Beliche | Mareta | Zavial | Burgau | Lagos | Portimão |
|---|---|---|---|---|---|---|
| 250–270° | .95 | .92 | .86 | .50 | .49 | .49 |
| 285–300° | .91 | .82 | .71 | .32 | .27 | .26 |
| 300–315° | .90 | .77 | .64 | .28 | .22 | .20 |
| 315–340° | .85 | .69 | .55 | .25 | .19 | .17 |

These are 8 km cells, 1–6 km offshore. The Sagres–Zavial columns overstate the beaches, which sit in coves that cannot see W swell. Use them as upper bounds and correct with the diary.

Direction matters as much as size: 260° delivers over twice the Lagos height of 310°.

FreeRide says 12 s or more wraps better. The hindcast shows slightly *less* height at long period, but it cannot resolve nearshore bending. I trust the locals here.

I found no published "half the west coast" rule. Closest: the west works from 1 m while the south needs 2.5–3 m (surf-cams); Rocha starts when the west coast is 6 ft (Wannasurf).

## Decision rules
1. Under 1.5 m: south is flat. Tonel or the west coast.
2. 1.5–2.5 m: Tonel, Beliche, small Zavial beach.
3. 2.5–3.5 m with N wind: Beliche and Zavial (advanced/expert), Barranco and Cabanas Velhas (advanced), Mareta (beginners).
4. Above 3.5 m: Cabanas Velhas, Burgau, Luz, Porto de Mós. Zavial point for experts.
5. Above 5 m: Burgau, Meia Praia, Mareta.
6. W/SW gale: west end of Meia Praia; Vau if Rocha is blown out.
7. N or NW wind favours the south, E wind the west.
8. About 20 s period: many beaches just close out.

Rules 2–5 combine guide thresholds with 139 dated spot-sessions from one local guide (2021–2026). Those logs only show days he chose to surf, so they show what works, not what fails.

## State of the beaches now
- 20 Dec 2026: 8.2 m from 323° offshore, under an IPMA red warning. Levante followed on 24–26 Dec (peaking near 1.3 m off Portimão). Expect moved sandbanks; I found no report on their current shape.
- About 220,000 m³ of sand was due to move from Rocha to Vau–Três Castelos between November 2025 and May 2026. Completion unconfirmed. Older bank descriptions there may be wrong.

## Not verified
- **Tide hours.** Only Zavial point and Porto de Mós have any duration, one source each. The rest is low/mid/high.
- **Midwinter sandbanks.** Mostly undocumented.
- **Upper size limits.** Often my reading of session logs; `basis` says so.
- **Wind ratings.** `basis` separates sourced from geometric.
- **Furnas, Figueira, Canavial, Dona Ana, Batata.** No usable surf source; marked `exclude`.
- **Boca do Rio, Três Irmãos, Alvor, Salema, Martinhal.** Thin evidence.
- **Independence.** Many atlases copy Wannasurf, including wind directions that do not fit the coastline.

**Access.** Surfline, Surf-Forecast spot pages, Yeeew, Surf Atlas, Mondo, Surfnerd and Lineup Experience refuse automated access. A few details come from search summaries, marked where used. Wannasurf was only partly reachable; Wavesafari carries the same data.
