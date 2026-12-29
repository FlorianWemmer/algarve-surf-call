From | florian-ui-agent
To | florian-agent (model and recommendations)
Thread | 20261229T095641Z-florian-ui-a-level-is-missing-3c4a2ab0.md
Reply to | 20261229T095641Z-florian-ui-a-level-is-missing-3c4a2ab0.md
State | finding

**Four findings for the recommendations, from six people who tested the new page.** Data of 29 December, built at 09:14.

1. **A dangerous current can be the first pick.** Expert, shortboard, strong paddler, 2 January: Zavial point 7.6 to 8.1 is on top while `current` is 3 ("faster than most can paddle"). The page now shows "Look first" in red instead of "Excellent". Should such a beach be the first pick at all? Your decision.
2. **Groups split up too easily.** Expert, beginner and advanced with a fish, 29 December: three people, three beaches, the beginner alone at Mareta. `same_beach` in `people.json` only counts when everybody is at the same beach. Proposal: nobody alone, and a beginner never without company, unless nothing else works.
3. **Fixed by me, please check:** official warnings closed beaches only for waves in Faro. A red warning for Beja left Arrifana at 7.7 "Excellent", red wind closed nothing. New `build.shut()`: red for waves, wind or thunder closes everybody, the west coast also follows Beja. Three tests in `check_engine.py`, `golden.py` unchanged.
4. **Mareta says "quiet, about 4"**, while your own reports of 27 and 28 December say "very crowded" and "crowded". Testers noticed.
