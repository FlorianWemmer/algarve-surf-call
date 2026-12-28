# How good is it before our diary? Test against 275 dated reports

Run 28 Dec 2026 with `python3 engine/backtest.py`, which always uses the default taste and writes its details to `data/backtest_result.json`. Records: `past_observations.json` (a guide's photo diary, contest reports, local press, 2012-2026). For each we replay the model on the wave and wind history of that hour. These are hindcasts: a real forecast days ahead is a little worse (offshore scatter 10% on the day, 22% at 7 days, see buoy_validation.md).

**Size** (211 records)

- First version: people saw waves 1.5 times bigger than we said. Our number was the average large wave; people describe set waves. We now give set waves.
- Now, on days the correction has not seen: within 30% of the reported size 64% of the time (69% since Oct 2021), average miss 0.4-0.5 m.
- Always saying "the usual size for that beach" scores about the same (65%, 0.43 m). That comparison flatters the baseline, because reports come from days when a beach was working. It does mean we can not claim proven skill on exact size yet.
- Most sizes are read from photos (+-30%, and photos favour good waves). Part of the miss is theirs.

**Which beach** (101 good sessions since Oct 2021)

- The beach the guide chose ranks 20% from the top of our list at the median. In our top 5 of 26 on about half the days; chance would be 19%. Top half on 85%.
- We would have missed it (score under 2) on about one day in five (23% with the default settings).

- Later the same day "advanced" was tuned to one group's taste (`engine/profile.json`: no barrels, less current). That no longer matches the guide's taste, so the top-5 rate drops to 45%.

**What we changed because of it**

- Sizes mean set waves. Level limits moved with them.
- Beach factors: Tonel x1.20 and Zavial x1.29 bigger, Ingrina x1.20; Praia da Rocha x0.66, Vau x0.81, Bordeira, Burgau, Castelejo, Cabanas Velhas and Ponta Ruiva x0.86-0.89 smaller.
- South-west wind is less harmful at Zavial, Barranco, Burgau and Porto de Mos than their maps suggest: four sessions were clean in 17-25 km/h SW. Unproven: the change does not move the test scores.

**Known weak spots**

- Martinhal in storms: twice good when we said zero.
- Sagres bays in strong SE or E wind.
- Small swell hidden under wind chop.
