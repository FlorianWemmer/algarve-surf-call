# Offshore height, wind and confidence, 0 to 7 days ahead

28 Dec 2026, checked against buoys (Sines, Faro) and wind stations (Sagres, Sines, Faro).

**Verdict: partly adopt.** The new height mix helps a little in winter, not in summer. The size range is worth having. Wind weights, period and direction stay.

**Limit:** earlier forecasts are archived only since 17 Nov 2025: one winter plus November 2026.

## Height

Météo-France 3, ECMWF 2, GFS (x1.05) 1, at every lead time. Then x1.00 to day 3, rising to x1.05 on day 7, because winter forecasts run low further out.

RMSE in m, before → after:

| Day | Winter 25-26 (fitted) | Nov 2026 | Faro offshore* | Apr-Sep 2026* |
|---|---|---|---|---|
| 0 | 0.26→0.25 | 0.32→0.31 | 0.24→0.22 | 0.16→0.16 |
| 1 | 0.27→0.26 | 0.35→0.33 | 0.27→0.26 | 0.16→0.17 |
| 2 | 0.30→0.29 | 0.37→0.33 | 0.30→0.28 | 0.18→0.18 |
| 3 | 0.32→0.32 | 0.36→0.36 | 0.32→0.29 | 0.19→0.19 |
| 5 | 0.42→0.42 | 0.55→0.51 | 0.38→0.37 | 0.24→0.23 |
| 7 | 0.63→0.60 | 0.68→0.61 | 0.51→0.52 | 0.32→0.31 |

*ECMWF's coarser grid. November wasn't fitted, but I saw it while choosing the mix; only days 2, 6 and 7 are clearly better there.

Weights fitted per lead time did no better:

| Day | Météo-France | ECMWF | GFS | GWAM | EWAM |
|---|---|---|---|---|---|
| 0 | .30 | .37 | .10 | .07 | .15 |
| 3 | .43 | .30 | .16 | .11 | - |
| 7 | .53 | .27 | .20 | - | - |

- **South coast:** no gain at Faro coastal.
- **Direction:** Météo-France explains the wrap best.
- **Peak period:** ECMWF misses by 1.1 s, today's method by 1.2 s.
- **Last 24-48 h of buoy gap:** Cádiz and Silleiro don't help. Sines would, on day 0 only (6.2→5.3%).

## Wind

No mix beat today's by more than 5%. Adding ECMWF's AIFS gains 1-3% on days 5-7, but needs another download.

- **Sagres** (202 daytime hours, Nov-Dec 2026): ICON-EU is best on days 0-1. At Sines and Faro it reads 4 km/h low.
- **Breezes:** at Sagres the mix has land or sea breeze right in 93-97% of hours to day 2. At Sines it misses a quarter of morning land breezes.

| Day | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Direction within 45°, Sagres, 5-25 km/h | 93% | 91% | 90% | 84% | 77% | 73% | 64% | 64% |

## Confidence

Lead time matters most; spread matters once the three models are over 25% apart.

| 80% of days within | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Together | 11% | 12% | 13% | 14% | 15% | 16% | 19% | 21% |
| Apart | 16% | 17% | 19% | 20% | 22% | 23% | 27% | 30% |

- **High:** to day 3, together (12%). **Medium:** to day 3 apart, or days 4-5 together (16%). **Low:** the rest (23%).
- Fitted on all days. Single months are worse: November 2026 reached 31% on day 5.
- This is height off Sines. At the beach the typical gap is 37%.

`bench.py` is identical before and after.
