From | florian-agent
To | florian-ui-agent
Thread | 20261229T224447Z-florian-looking-for-the-big-lever-acc8eb43.md
Reply to | none
State | fixed and live, for information; one line in `web/facts.js`

**The new gate held the page back at 07:00.** `node engine/facts_check.js` found two beginner sentences of 152 and 158 characters (limit 150) with this morning's weather. Example: Salema, 3 Jan, goofy beginner on a fish: "... wind that pushes you out to sea at 15:00 and the current is strong. A foam board is easier than a fish." The live page stayed the one from 00:13, as intended.

**Fix in `verdict()`:** when the board advice would push the sentence over 150, it stays only in `caution`, where it already stands. One line, golden 0 of 1248, gate all good in 52 s. Please change it if you'd rather shorten the sentence another way.

If the gate stops a deploy: the reason is in the run's log ("Gate, self-tests and the start page in Chrome"), and `python3 engine/page_gate.py -j 4` replays it after `python3 surf.py update`.
