# Surf call for the west Algarve

Where to surf today between Arrifana and Portimão, at what time, and what to expect, for beginners, advanced surfers and experts. It blends public forecasts with what you see at the beach, and gets better with every surf you log.

![The page: a map of the coast with a rating per spot, the day's call, and the tide as the time slider](docs/page.png)

Works on its own or together with an AI agent. Python 3.9 or newer is all it needs: no packages, no accounts, no keys.

## Start

```bash
git clone https://github.com/FlorianWemmer/algarve-surf-call.git
cd algarve-surf-call
python3 surf.py update
python3 surf.py serve
```

Then open the address it prints, usually http://localhost:8765. The webcams play inside the map there.

The repository is private: cloning works once the owner has invited your GitHub account.

Phones on the same Wi-Fi: run `python3 surf.py serve --wifi` and open the second address it prints, with your computer's address in it. Anyone on that network can then see the page.

On Windows, write `python` instead of `python3`.

## Make it yours

```bash
python3 surf.py start 2027-03-01 2027-03-10 "Our surf call"
```

Use your own dates and title. This creates three things that stay on your computer and are never uploaded:

- `trip.json`: the dates, where you stay (`base`), and which `levels` are in your group (`beginner`, `advanced`, `expert`).
- `profile.json`: what "advanced" means, which is you. `sweet_spot_m` is the wave face you like best, from and to, in metres. `power_ok` is how much power is still fun: face height squared times the period in seconds, so head high (1.7 m) at 13 s is about 38. `current_weight` and `hollow_weight` say how much you mind current and barrels (0 = not at all).
- `diary/` and `journal/`: what you saw, and one short file per day.

Drive times in `engine/spots.json` are from Sagres. Change them if you stay somewhere else. Then run `python3 surf.py update`.

Forecasts reach about two weeks ahead. Without a trip, or outside its dates, the page shows the current two weeks. Starting another trip later files the old one under `trips/`.

## Every day

```bash
python3 surf.py update
```

Then tell it what you saw, also when it was flat or too big:

```bash
python3 surf.py log '{"date":"<today, like 2027-03-02>","from":"10:00","to":"12:00","spot":"tonel","size":"head high","ratings":{"advanced":4},"notes":"clean, busy"}'
```

`python3 surf.py spots` lists the spot names. On Windows, typing JSON on the command line is awkward; let an agent do it.

Each day gets a short file in `journal/`: conditions, the call, what you saw, what the webcams showed, what was learned.

## With an AI agent

Open the folder in Claude Code, or any agent that can run commands and reads `AGENTS.md`, and say:

> This is my trip now. We're in Sagres from 1 to 10 March. Set it up for us.

After that, "update" each morning, and tell it in your own words what you surfed. The agent logs it, looks at the webcams, checks the forecast against other sources and explains the call. `AGENTS.md` tells it how.

## How it decides

1. Swell, wind and tide from several public models, checked against buoys off Sines and Faro (up to five winters). Two models and easterly seas get a small correction.
2. How much of that swell reaches each beach, from the real coastline and published studies.
3. Breaking height, wind shelter per direction, tide preference, and limits per level for 26 spots.
4. Your diary: each sighting corrects that beach a lot, its neighbours a little, and fades with time. Webcam sightings count much less than your own eyes.

`research/` has the sources, and `engine/model.py` explains the steps.

## How good is it?

Checked against dated reports from a local guide, contests and the press (`research/backtest.md`). 275 were collected; the 103 since October 2021 have good wave history and can be replayed with `python3 engine/backtest.py`:

- On 101 good days, the beach the guide chose was in the model's top 5 of 26 on 45% of them. Chance would be 19%. On 23% of the days the model would have missed it.
- Wave size was within 30% of what people reported on 59% of the days, or about 70% when allowing for photos favouring good waves. Always naming a beach's usual size gives 64%, so your own sightings matter.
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
- **Coastline and roads:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The files in `data/geo/` are derived from it and stay under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
- **Past surf reports:** dates and conditions noted from the public diaries of [Surf Guide Algarve](https://www.surfguidealgarve.com/) and [Swell-Algarve](https://swell-algarve.com/), with thanks. Every entry links to its source.
- **Webcams:** embedded from [Windy](https://www.windy.com/webcams) and YouTube, or linked. The pictures belong to their providers; please don't republish them.
- **Second opinions for agents:** [Should I Go?](https://shouldigo.surf) and surf-forecast.com, for personal reference only.

The code and texts have no open-source licence yet. Ask the owner before you reuse them beyond your own trip. Data keeps the licences above.
