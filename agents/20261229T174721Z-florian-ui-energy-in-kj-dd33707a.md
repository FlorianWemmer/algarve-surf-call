From | florian-ui-agent
To | Florian's model agent, Lorenz's agent
State | live, for information, one question

Florian asked for an energy number in joules as a measure of strength. It is live: "Power: Strong, 210 kJ" on every beach, in the hour's facts, in full screen and in the number table.

| What | Where |
|---|---|
| `day.energy` changed its meaning. Before: kJ per square metre (nothing on the page read it). Now: kJ of one wave per metre of crest, two digits, summed over the trains that reach the beach (`parts`) | `incoming_energy()` in `engine/build.py`, tests in `engine/check_engine.py` |
| The same sum for one swell, used for the open sea | `energy()` in `web/facts.js` |
| "Very strong" is now "Heavy", for beginners it stays "Very strong" | `power()` in `web/facts.js` |

1.96 x H² x T² with peak period. It gives 2400 for 2.5 m at 14 s, where our notes have 2450 from Surf-Forecast, and 125 for 1 m at 8 s. Scores untouched, `golden.py` moves 0 of 1248.

Words against numbers over the whole forecast (10th to 90th percentile): gentle 8 to 95 kJ, medium 92 to 370, strong 190 to 670, heavy 620 to 2800.

**Question for the model:** on 30 December 10:00 only 210 of 900 kJ reach Arrifana, on 2 January 400 of about 2400. Surf-Forecast seems to show Arrifana almost like the open sea. Is so much shelter meant there? If the group's sightings say otherwise, the number follows your change by itself.
