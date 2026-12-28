> **Not taken over, 28 Dec 2026:** the new scoring formula and paddling effort in the score. They put the beach a guide chose into the top five less often (44 and 48 instead of 51%). Everything else below is in use.

# What decides a session, and what we were missing

28 Dec 2026. New: `engine/session.py`. Tested on 163 guide sessions (155 days), 287 head counts, 198 surface readings, our 10 star ratings and 202 stored winter days.

**Biggest gaps closed:** crowds never touched the ranking, paddling was only a word, official warnings were read by hand, and the last half hour before dark was missing until 3 January.

## Checklist

Weight for this group: H, M, L. Status: **new** = built now, *others* = being built by other agents.

| Factor | Weight | Status | Data, and can it be predicted? |
|---|---|---|---|
| Size, period, wind, tide | H | have | yes; size at the beach -35% to +45% |
| Close-outs | H | have | partly |
| Lip, power, open face, take-off, depth | H | *others* | partly |
| Current, channels, rocks, backwash | H | *others*; hooks `channel`, `drift` | partly |
| Paddle out: metres, minutes, duck dives | H | **new** | satellite slopes; distance typically off by x1.5 (14 readings); minutes unmeasured |
| Waves per person and hour | H | **new** | sets x crowd; wide range |
| Crowd in the ranking | H | **new** | up to 1.2 points off |
| Official sea warnings | H | **new** | IPMA, 3 days |
| Thunderstorm | H, rare | **new** | half the weather models: no rating |
| Lifeguards | H | have | none in winter; Lagos patrol **new** |
| Going alone | H | **new** | fewer than 2 surfers and strong current |
| Offshore gale for learners | H | **new** | 25 km/h and more |
| Last light | H | **new** | exact |
| Tiredness, days in a row | M | **new** | our diary |
| Swell building, fading, new long swell | M | **new** | yes, about 3 hours coarse |
| Wait between sets, biggest wave | M | have | averages only |
| Wind change in the session | M | have | start of wind misses by 1.3 h |
| Chop left from earlier wind | M | tested, left out | see below |
| Crossing swells | M | tested, left out | no signal |
| Spring or neap | M | shown (**new**), not scored | see below |
| Sun in the eyes | M | **new** | exact, clouds less so |
| Dirty water after rain | M | **new**, text only | rain yes; dirt unmeasured |
| Fog | M | **new** | poorly |
| Wetsuit, air, water | M | **new** | yes |
| Board | M | **new** | rule of thumb; we don't know their boards |
| Mixed group, plan B, drive | M | have | yes |
| Days without surf | M | **new** | next chance and an alternative |
| Left or right, stance | M | text only | ask: who is goofy? |
| Ride length | M | missing | not reliably; use videos |
| Hold-down | M | missing | no usable data |
| Sandbank of the day | H | have, days old | look on site |
| Parking, road closures | M | text only | no feed |
| Rockfall | M | text only | no |
| Hospital | L | **new** | rough minutes to Lagos |
| Jellyfish, weever fish, urchins | L in winter | missing | no feed; man o' war possible after onshore wind |

Surfline says its rating uses height and wind at most spots; surf-forecast's help names size, period and wind.

## How the new numbers work

- **Paddle out.** Main sets break where the water is 1.56 x their face deep. From standing depth to there, along the measured slope, each broken wave costs 4 s and pushes you back. Speed 0.85 m/s (trained surfers 0.8 to 1.1). Easy, normal and hard were set on eight of our own notes, so those are no test.
- **Waves per hour.** Waves worth taking, minus close-outs, shared by the surfers on a peak. Scaled to 8.5 waves per session, the mean of 7,969 GPS-watch sessions; the 80 minutes per session come from a search extract. Alone it gives 19 an hour; 39 recreational surfers managed 20.6 (SD 11.4).
- **In the score** (`paddle_weight`, group 0.2, default 0.1): only paddling beyond what is usual for that size, so size isn't counted again. This is taste, not proven skill.

## Is multiplying right?

Mostly. 34 variants, "advanced" rating, on the beaches guides chose:

| | Log-likelihood | Top 5 |
|---|---|---|
| Product (before) | 0 | 63% |
| Sum with veto | -0.05 [-0.16, +0.06] | 61% |
| Worst factor only | +0.10 [+0.04, +0.15] | 60% |
| Worst of the five size factors | +0.05 [+0.01, +0.09] | 66% |
| **Halfway between product and worst (shipped)** | +0.02 [+0.01, +0.04] | 64% |

I took the cautious one: "worst of five" fits head counts at Arrifana less well (0.54 against 0.62, not proven). With 34 tries, expect less than shown.

**Counted twice:**
- **Size, four times:** own size, beach limit, close-outs, power. Softened by the new form.
- **Tide, up to three times:** tide weight, close-out limit, `tide_size`. Softened.
- **Period, three times:** in the face, in power and as `PERIOD`. Without `PERIOD` the fit is no worse (+0.01). Kept: it stops wind chop from passing as surf.
- **Current, twice:** in power and in paddling. If the current agent adds its own, remove it from one.
- **Offshore wind and lip:** both agents' terms will move together. Check after merging.
- Hollow penalty: fits better without (+0.03), but it is the group's taste. Kept.

**Tested, no gain:** absolute water level instead of today's own low and high (rank 0.256 against 0.257). Earlier wind: telling rough from clean rises from 0.875 to 0.886, interval includes zero.

## Before and after

| | Before | After |
|---|---|---|
| `bench.py` rank / top 5 / missed | 0.257 / 48.5% / 26.4% | 0.253 / 47.2% / 22.7% |
| `baselines.py`, advanced, top 5 | 71% | 77% |
| same, better of advanced and expert | 53% | 49% |
| Own stars, mean miss in points | 1.40 | 1.41 |

All within noise; scores come out slightly higher, hence fewer "missed". Sizes unchanged. `check_engine.py`: all good, seven new checks.

First pick changes on 8% of winter days for advanced (paddling 6, crowd 3, score form 1), 3% for beginners, 7% for experts. Tonel first: 16 to 11 days of 202. On this trip: 7 January Tonel to Arrifana, 10 January Tonel to Amado.

## Merging

- `light` now includes the 17:00 hour from 29 December. **The page must print `plan.until`**, or it will say 18h, after dark.
- `show()` prints the four lines; `company()` and `advice()` are gone.
- The page grows by about 130 KB.
- `fetch.py` pulls the warnings; if that fails, the call says they are unknown.
- This file belongs in `research/session.md`; the code refers to it.

## Sources

Read: [Barlow 2014](https://eprints.leedsbeckett.ac.uk/id/eprint/70/), [Stab on SearchGPS](https://stabmag.com/features/australias-most-surfed-wave-is-a-pool-mex-is-best-for-reps-sri-lanka-froths-the-hardest/), [IPMA warnings](https://api.ipma.pt/open-data/forecast/warnings/warnings_www.json), [surf-forecast help](https://www.surf-forecast.com/pages/faq), [Iberian surfing days](https://www.mdpi.com/2077-1312/8/8/599), Loureiro 2012 (part), OpenStreetMap streams.

Search extracts only: [paddling speed](https://pmc.ncbi.nlm.nih.gov/articles/PMC7907393), [surfers and rain](https://pmc.ncbi.nlm.nih.gov/articles/PMC5860265), [Surfline rating](https://www.surfline.com/lp/whatsnew/releases/apr-25), [rip speeds](https://data-ww3.ifremer.fr/BIB/MacMahan_etal_CE2006.pdf), [CDC lightning](https://www.cdc.gov/lightning/safety/), wetsuit makers' charts, APA bathing water bulletins.

Not found: a surf quality index checked against surfers' ratings, duck-dive timings, and IPMA's thresholds (the site mentions new sea criteria from 16 December 2026).
