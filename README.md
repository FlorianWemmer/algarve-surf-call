# Surf call for the west Algarve

Where to surf today between Arrifana and Portimão, at what time, and what to expect, for beginners, intermediates, advanced surfers and experts. It blends public forecasts with what you see at the beach, and gets better with every surf you log.

![The page: the best beach for you today, all beaches ranked with their facts, and the coast with the same numbers](docs/page.png)

**The page:** https://florianwemmer.github.io/algarve-surf-call/ (rebuilds itself every two hours and after every change)

## Join in

Python 3.9 or newer is all you need: no packages, no keys.

```bash
git clone https://github.com/FlorianWemmer/algarve-surf-call.git
cd algarve-surf-call
git config surf.name "Your first name"
python3 surf.py update
```

Everything is shared, on `main`: code, sightings, calls, the trip. `update` and `log` pull first and push at the end, so everybody has everything.

**With an AI agent** (Claude Code, or any agent that reads `AGENTS.md`), open the folder and just say it:

> update

> We surfed Tonel from 10 to 12, head high, clean, busy. 4 stars.

> The map should show the wind at every spot. Change it.

**Without one:**

```bash
python3 surf.py log '{"date":"2026-12-28","from":"10:00","to":"12:00","spot":"tonel","size":"head high","ratings":{"advanced":4},"notes":"clean, busy"}'
python3 surf.py sync      # after editing any file
python3 surf.py help      # everything else
```

On Windows, write `python` instead of `python3`.

What happened so far: [the surf log](shared/README.md). A new trip: `python3 surf.py start 2027-03-01 2027-03-10 "Our surf call"`.

## How it decides

1. Swell, wind and tide from several public models, checked against buoys off Sines and Faro (up to five winters). Two models and easterly seas get a small correction.
2. How much of that swell reaches each beach, from the real coastline, the sea floor and published studies.
3. Breaking height, wind shelter per direction, tide preference, and limits per level for 26 spots.
4. Close-outs: how likely the whole beach breaks at once, from size, tide and how lined-up the swell is. Some close-outs cost little; a total close-out means no surf, so the score drops to zero. This part is young: it rests on guides' limits and few examples.
5. Our sightings: each one corrects that beach a lot, its neighbours a little, and fades with time. Webcam sightings count much less than your own eyes.

`research/` has the sources, and `engine/model.py` explains the steps.

## How good is it?

Checked against dated reports from a local guide, contests and the press (`research/backtest.md`). 275 were collected; the 103 since October 2021 have good wave history and can be replayed with `python3 engine/backtest.py`:

- **Which beach:** on 102 good days since October 2021, the beach a guide chose was in the top 5 of 26 on 66% of them, judged by the "advanced" rating. Chance is 19%, always naming the most popular beaches 51%.
- **Is a high score a good session?** On 494 webcam counts the advanced score explains where surfers go as well as a rule fitted to the counts themselves (+20%, 13 to 28). Against one diarist's stars it is not proven: 59% of good and bad days in the right order (47 to 71), flat days left out. `research/score_check.md`
- **Size, against 35 measured videos the model had never seen** (whole coast, weather as good as today's): typically 20% off. Clearly better than rules that only use the swell height; against the usual size of a beach on filmed days (27%) the lead is not proven yet. With the coarse weather of older years it is 50% and more. All tests on unseen evidence are in `research/tests/`.
- **Lip, same videos:** "mostly soft" was right on 7 of 7 days, "likely throws" on 11 of 12. "May throw" is a coin toss.
- **Size, on ordinary days:** typically 32% off against 206 webcam readings (interval 28 to 38%). The beach's usual size is 53% off, "same as yesterday" 45%. Much of that is the reading of single pictures: the model itself is about 22% off, 17% on the west coast and 26% in the south.
- **Size, on guides' reports:** no better than the beach's usual size, because guides write about days that suit the beach.
- **Sets:** the average time between main sets scatters 18% round the measured one on 12 buoys. Single waits range from 2 to 17 minutes.
- An independent audit wrote these checks: `python3 engine/baselines.py`, report in `research/statistics_audit.md`.
- It was built in winter, for north-west swells. Summer and southerly swells are less tested.

## Safety

This is a hobby forecast, not safety advice.

- Look at the water for 15 minutes before you paddle out, and never surf alone.
- Beginners: only small days (up to about waist high), sandy beaches, best with an instructor or a local surf school.
- Keep away from the foot of the cliffs: rockfall is common on this coast.
- Most of these beaches have no lifeguards in winter. Check the official sea warnings at [ipma.pt](https://www.ipma.pt).
- Emergency number: 112.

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
