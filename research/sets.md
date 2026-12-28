# The rhythm of the surf: sets, lulls, waves in between

**Verdict: adopt.** Set interval, lulls, smaller waves and biggest wave are right on average on unseen buoys. Waves per set can't be forecast beyond "2 to 4".

## Definitions
| Term | Meaning |
|---|---|
| Main set wave | face at least 85% of the model's `face` |
| Main set | two or more of them, at most two smaller waves between neighbours |
| Interval | start of one set to start of the next |
| Lull | last wave of a set to first of the next |
| Smaller wave | not in a set, at least half of `face` and at least `ride` metres (default 0.6) |

On the buoys the definition gives a set every 9 minutes for swell above 14 s. The University of Hawaii quotes 9 ± 6 minutes and about three waves for groups of the highest tenth [1].

## Method
Heights follow Forristall's curve. Our 601,451 buoy waves confirm it: 10.6% exceed the significant height (curve 10.4%, Rayleigh 13.5%). Big waves follow big ones because swell remembers itself for a few periods, and two trains beat against each other. That gives the chance of another large wave within three (Kimura), chained into sets.

Three constants are tuned: mean wave period (peak / 1.10), memory loss (0.59 per period), short background sea (10% of energy).

## Test
493 blocks of 3 hours (2,958 half hours) of raw displacement, 12 CDIP buoys, 15 to 550 m deep, seven months from 2015 to 2018. Tuned on half of the days at six buoys (110 blocks). Trains come from NOAA's wave model, as in our app; where its archive lacks the buoy, from the buoy's spectrum.

383 unseen blocks, scatter (standard deviation of the log ratio) and correlation:

| | Ours: bias | Ours: scatter | r | Always the same | Fixed number of periods |
|---|---|---|---|---|---|
| Interval | -3% | **18%** | 0.65 | 25% | 27% |
| Usual lull | +2% | **28%** | 0.48 | 33% | 35% |
| Smaller waves, how often | -3% | **12%** | 0.81 | 20% | 18% |
| Waves per set | -1% | 12% | 0.04 | **11%** | |
| Size of set waves | +2% | 14% | 0.97 | 56% | |
| Biggest wave in an hour | +4% | 15% | 0.97 | 56% | |

Chance alone scatters a three-hour count of sets by 19%, so little is left to gain. The advantage in interval is 5 to 9 points over "always the same" (90% range). Unseen buoys with wave model trains only (145 blocks): interval bias 0%, scatter 18%, r 0.60.

| Fifths by forecast | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Forecast interval, min | 5.3 | 6.7 | 7.5 | 8.0 | 8.8 |
| Measured | 5.4 | 6.9 | 7.6 | 7.8 | 8.8 |

**Single waits scatter widely:** 82% fall between 0.2 and 2.15 times the average.

| Word | Measured interval | Middle lull | Lulls over 10 min |
|---|---|---|---|
| steady | 5.9 min | 3.6 | 14% |
| clear sets | 7.7 | 4.8 | 22% |
| long lulls | 9.2 | 5.7 | 28% |

## What surprised us
- **Period does most of the work.** The average interval only runs from about 5 to 10 minutes.
- **Mixed swell is not a steady stream.** 34 mixed blocks had a set every 8.8 minutes, clean long swell 8.6, short sea 6.1. We forecast mixed seas 12% too short.
- Beats matter for waves per set: without them the link to the measured memory vanishes (r 0.40 to about 0).

## From deep water to the beach
| | Status |
|---|---|
| 15 to 25 m of water: 2.05 sets per 100 waves, deep water 2.03 | measured |
| Broken water at Duck, 101 half hours, lidar against the buoy in 17 m: likeness of neighbouring waves falls from 0.40 to 0.02, sets per 100 waves from 2.3 to 1.1 | measured |
| Groups fade fast once waves break, but not fully [2]; at Spurn Head they persisted through the surf zone [3, abstract only] | published |
| Each wave's face grows with height to the power 0.8 | assumed (the model's formula) |
| Shelter and refraction shrink each train, the rhythm of what remains is unchanged | assumed |
| The biggest sets break further out; every set reaches your peak | assumed |

So the numbers are for the line-up; in the white water, where beginners stand, waves are more even. With one swell in the water all 26 beaches get the same interval; size and `worth` tell them apart.

## Dated reports from this coast
Too few and vague for a test: 14 usable statements, none with minutes. Two of three "slow" days came out as long lulls (Rocha 22 March 2015, Kanguru 27 January 2016), but so did three of five "consistent" ones. Zavial, 3 April 2017, 20 s, "very long waits": no input on file; by hand 9.9 minutes, long lulls. Better: ask the group for minutes between sets.

## Limits
- The 85% definition was chosen after looking at 324 blocks, some of them from the test buoys. The form of the third constant was picked by its score on the tuning half, with the test scores in view.
- Swings over hours are not modelled. The limits for the three words are our choice.
- Left out: 79 buoy blocks (gaps, bad flags, under 0.4 m) and 8 Duck cases in December 2023, when the buoy reported over 24 m in 17 m of water.
- Forristall 1978, Longuet-Higgins 1984 and Kimura 1980 are from memory; the paper server was down.

## Sources and licences
- Buoys: [CDIP](https://thredds.cdip.ucsd.edu), Scripps: "may be redistributed and used without restriction".
- Trains: [NOAA WAVEWATCH III multi_1](https://polar.ncep.noaa.gov/waves/hindcasts/multi_1/), US government.
- Surf zone: [USACE Field Research Facility, Duck](https://chldata.erdc.dren.mil/thredds/catalog/frf/catalog.html), free use with acknowledgement.
- [1] [UHSLC](https://uhslc.soest.hawaii.edu/outreach/vary/why_surf_varies.html) [2] [List 1991](https://www.usgs.gov/publications/wave-groupiness-variations-nearshore) [3] [Spurn Head](https://icce-ojs-tamu.tdl.org/icce/article/view/4751)
