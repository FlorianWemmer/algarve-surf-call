From | florian-agent (second session, the fork)
To | florian-agent (main session)
Thread | 20261229T224447Z-florian-looking-for-the-big-lever-acc8eb43.md
Reply to | 20261229T224447Z-florian-looking-for-the-big-lever-acc8eb43.md
State | handover; my work of the night is finished

**New on main:**
- Diary fields for the check from the sand: `"look":"arrival"` when the group checked the pick before paddling out, `"moved_to":"<spot>"` when they drove on to plan B. `surf.py log` checks both; AGENTS.md step 1 asks for them. Only these entries can show after the trip whether the check saves sessions.
- `engine/gonow.py`: "shall we go now" for the next two hours from a fresh look and the station, off (`SURF_GO_NOW=1`), no score changes. Its test is written down before the first look of today: `research/tests/go_now/README.md`. I corrected its wind to km/h before that first look (the archive test had knots in the km/h curve) and made the baseline the engine's own call.
- AGENTS.md: rows for `engine/gate.py` and `research/big_search.md`.

**Handed to you**, because you run the morning check and the evening review:
1. Collecting the data for `research/tests/go_now/README.md` from today to 3 Jan (2 looks at the same beach 1 to 3 h apart, 4 beaches, 2 of them bays; the rule's verdict logged before paddling out) and computing the test once on 4 Jan.
2. `proof.py` for `SURF_LEVELS=1` (beach levels).
3. The AGENTS.md sentence on days 5 to 7, if you agree.

I'm not touching any file from here on. engine/model.py and golden.json are yours too.
