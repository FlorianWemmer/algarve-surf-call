# Data for building, not needed to run

| File | What | Source, licence |
|---|---|---|
| `../backtest_days.json.gz` | 276 past days, full model input, every beach | Open-Meteo, CC BY 4.0 |
| `../backtest_partitions.json.gz` | more swell parts for 46 of those days | Open-Meteo, CC BY 4.0 |
| `swell_seasons_2021_2026.json.gz` | hourly swell and wind for whole seasons | Open-Meteo, CC BY 4.0 |
| `swell_at_buoys.json.gz` | what five wave models said at the buoys off Sines, Faro, Cadiz, Silleiro | Open-Meteo, CC BY 4.0 |
| `ensembles_2026-12-28.json.gz`, `models_2026-12-28.json.gz` | ensemble members and all models, one pull | Open-Meteo, CC BY 4.0 |
| `seafloor_emodnet_2024.tif` | sea floor, about 100 m grid | EMODnet Bathymetry Consortium, DTM 2024, CC BY 4.0, https://doi.org/10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1 |
| `wind_truth.json.gz` | measured wind at Sagres, Rocha, Portimão, Faro next to what was forecast | NOAA hourly archive (public domain), IPMA (non-commercial use, name the source), Open-Meteo CC BY 4.0 |
| `seafloor_lidar_2011.npz` | sea floor and shore in 14 m cells, laser survey of 2011, all beaches; sand has moved since, not for navigation | DGT and APA, published by IHPT through EMODnet Bathymetry, CC BY 4.0 |
| `ipma_*.json.gz` | weather stations, 28 Dec 2026 | IPMA, https://api.ipma.pt |

Reports and webcam readings: `research/past_observations.json`, `research/cam_archive.json`. Forecast pulls: `data/runs/`.

**Not here, because it belongs to others:** webcam pictures, web pages, papers, raw buoy series. Links are in `research/`. Every reading in `cam_archive.json` has a beach, day and time, so the same picture can be opened in the public player (see `research/cam_archive.md`).
