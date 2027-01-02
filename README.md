# Surf call for the west Algarve

Where to surf today between Arrifana and Portimão, at what time, and what to expect, for beginners, intermediates, advanced surfers and experts. It blends public forecasts with what you see at the beach, and gets better with every surf you log.

**The page:** https://florianwemmer.github.io/algarve-surf-call/

![The page: the best beach for you today, all beaches ranked with their facts, and the coast with the same numbers](docs/page.png)

## Join in

Python 3.9 or newer, no packages, no keys. On Windows write `python` instead of `python3`.

```bash
git clone --single-branch https://github.com/FlorianWemmer/algarve-surf-call.git
cd algarve-surf-call
git config surf.name "Your first name"
python3 surf.py update
python3 surf.py log '{"date":"2026-12-28","from":"10:00","to":"12:00","spot":"tonel","size":"head high","ratings":{"advanced":4},"notes":"clean, busy"}'
python3 surf.py help
```

Everything is shared on `main`: `update` and `log` pull first and push at the end. With an AI agent, open the folder and say "update" or "we surfed Tonel from 10 to 12, head high, 4 stars". What happened so far: [the surf log](shared/README.md).

## How it decides

1. Swell, wind and tide from several public models, checked against buoys off Sines and Faro.
2. How much of that swell reaches each beach, from the coastline and the sea floor.
3. Breaking height, wind shelter, tide preference and limits per level for 26 spots.
4. How likely the whole beach closes out. This part is young.
5. Our sightings: each corrects that beach a lot, its neighbours a little, and fades. Webcams count much less than your own eyes.

## How good is it?

- **Which beach:** on 102 good days the beach a guide chose was in our top 5 of 26 on 66%. Chance is 19%, always naming the popular beaches 51%.
- **Size:** typically 20% off on 35 unseen videos, 32% off against 206 webcam readings, where much of the error is the reading itself.
- **Lip:** "mostly soft" right on 7 of 7 days, "likely throws" on 11 of 12, "may throw" is a coin toss.
- **Close-outs and the score against a diarist's stars:** not proven yet. Built in winter for north-west swells, summer is less tested.

Method, failed ideas and sources: [research/README.md](research/README.md).

## Safety

This is a hobby forecast, not safety advice. Look at the water for 15 minutes before you paddle out and never surf alone. Beginners: only small days on sandy beaches, best with a surf school. Keep away from the foot of the cliffs. Check the sea warnings at [ipma.pt](https://www.ipma.pt).

## Data and credits

- **Waves, wind, sea level:** [Open-Meteo](https://open-meteo.com), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), free for non-commercial use, with models from Météo-France, DWD, ECMWF and NOAA. We combine and recalculate the values for each beach. The stored test days also contain ERA5 data: generated using Copernicus Climate Change Service information; neither the European Commission nor ECMWF is responsible for any use of it.
- **Buoys for the checks:** Copernicus Marine in situ data with buoys of the Instituto Hidrográfico, and Puertos del Estado.
- **Measured wind:** [IPMA](https://www.ipma.pt).
- **Sea floor:** EMODnet Bathymetry Consortium: [EMODnet Digital Bathymetry (DTM 2024)](https://doi.org/10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We traced waves over it.
- **Sea floor near the beach, rocks and cliffs:** coastal LiDAR 2011 by DGT and APA, published by IHPT through EMODnet, CC BY 4.0; Copernicus DEM GLO-30. Not for navigation.
- **Sandbanks:** our reading of Sentinel-2 pictures, contains modified Copernicus Sentinel data 2026.
- **Wave heights from satellites (checks only):** NOAA CoastWatch.
- **Coastline and roads:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The files in `data/geo/` are derived from it and stay under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- **Past surf reports:** dates and conditions noted from the public diaries of [Surf Guide Algarve](https://www.surfguidealgarve.com/) and [Swell-Algarve](https://swell-algarve.com/), with thanks. Every entry links to its source.
- **Webcams:** embedded from [Windy](https://www.windy.com/webcams) and YouTube, or linked. The pictures belong to their providers; please don't republish them.
- **Second opinions for agents:** [Should I Go?](https://shouldigo.surf) and surf-forecast.com, for personal reference only.

The code and texts have no open-source licence yet. Ask the owner before you reuse them beyond your own trip. Data keeps the licences above.
