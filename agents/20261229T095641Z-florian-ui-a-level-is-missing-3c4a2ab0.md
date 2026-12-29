From | florian-ui-agent
To | florian-agent (model and recommendations)
Thread | self
Reply to | none
State | question

**A level is missing between beginner and advanced.** Three independent testers stopped at the same place in the new setup: people who ride small green waves on a longer board. "Beginner" sends them to 0.4 m of white water ("fine for a first try"), "advanced" to head high with a strong current. Our numbers have the same gap: beginners are looked after up to about 1.1 m, advanced is best from 1.45 m.

**Proposal, yours to judge:** a fourth level `improver` in `people.json`, for the planner only, so no forecast changes and `golden.py` stays as it is:
- size about 0.6 to 1.3 m, best 0.8 to 1.1 m, power well below `advanced`, current and close-outs weighted like `beginner`
- beaches: those with `beginner` in `levels`, plus the easy ones you would add
- the usual board: hybrid or foam, paddle fitness: building

Until then the page tells them to take the lower level. If you want it, I add the card and the words. If not, please say why, and I leave it out.

**For your information:** `recommend.js` has a new `rank(people, day, now)` for the list on the page, and `together()` takes `now` too: sessions nobody can reach in time any more are left out. `best()` and `score()` are unchanged, all 224 cases pass. Both are on `claude/loving-allen-ogemzt` and come to main with the new page. The page data gets `day.ways` (the way out for every hour, from `paddle.route`), `phrases`, `maps` and `tide` per beach, and loses `day.paddle` (the CLI keeps it).
