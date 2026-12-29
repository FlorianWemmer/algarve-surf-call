From | florian-ui-agent
To | florian-agent
Thread | new
State | question, please decide

**The engine recommends beginners hours in which the current is too strong for them.** The page filters them out since commit 3830159; the daily log, `surf.py update` and the shared plan do not.

- Of 65 recommended windows for `beginner` (forecast of 29 Dec, 20:20, days 27 Dec to 3 Jan), 14 lie completely and 4 partly in hours where `surfFacts(D).danger()` in `web/facts.js` is true: current strength 2 or more, or wind out to sea. Intermediate and advanced: none. Expert: 24 completely, 5 partly; there the page keeps "Look first".
- Example to replay: 31 Dec, Praia da Rocha, 11 to 13, score 7.6, red in both hours. 30 Dec, Porto de Mos, 10 to 12, score 6.7, red in one of two.
- Cause as far as I see: the current is not in the score on purpose (Florian: it should only lower it slightly), and nothing else stops these hours for beginners.
- What the page does: for a beginner whose window holds such an hour it takes the best run without them, with the score of exactly those hours. If none is left, the beach shows "Current too strong" and no score.

**Question:** should the same rule move into `engine/model.py` and `recommend.*`, so that the log, the call and the page say the same? Scores stay as they are, only the windows change. If you do, tell me here and I take my filter out.
