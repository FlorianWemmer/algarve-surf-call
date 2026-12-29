# The level between beginner and advanced

Added on 29 December 2026. Florian's wish, after test users who ride small unbroken waves found neither "Beginner" nor "Advanced" right.

**Who:** catches unbroken waves alone and rides along them, waist to chest high. Not at home in head-high waves, strong currents or over rock.

**All numbers are our judgement [G]**, nobody of this level has rated a session yet. Log `"ratings":{"intermediate":4}` and `engine/learn.py` corrects them like the other levels.

| What | Value | Where |
|---|---|---|
| Best waves | 0.8 to 1.2 m. 0.6 m and 1.4 m still get about 60%, nothing under 0.42 or above 1.7 m | `model.SIZE` |
| Power | full marks up to 24 (face squared x period), about half of "advanced"; 1.2 times that with normal, 1.4 times with strong paddle power | `model.TASTE`, `power` in `engine/people.json` |
| Steep, hollow waves | cost more than for "advanced" (0.2 against 0.12) | `model.TASTE` |
| Current a beach is known for | weighs the same as for "advanced" (0.2) | `model.TASTE` |
| Current of the hour | takes a little off, see below | `model.PULL`, `pull` in `engine/people.json` |
| Least score for a pick | 3.5, like beginners | `build.MIN_SCORE` |
| Board, arms | hybrid, little paddle power; big boards move the small end of the sizes by a third at most (`low` 0.65) | `engine/people.json` |
| Orange warning for waves | closed, like beginners | `build.LEARNING` |

## The current

Florian, 29 December 2026: "Current should only slightly lower the score, not dramatically. More if the paddle power is low, but not linearly. With sufficient power it's fine."

| Current of the hour | Little paddle power (the usual for this level) | Normal | Strong |
|---|---|---|---|
| weak, noticeable | 0 | 0 | 0 |
| strong | -6% | -1.5% | 0 |
| dangerous | -16% | -4% | 0 |

Only for this level: the three older ones keep the value of the beach alone. The score does not carry the warning, the words do: on the page a dangerous current is named and never gets a plain "Go".

## Beaches

From the guides' words for each peak: a beach counts where a peak is named for improvers or intermediates, or where beginners may go too. `quality` and `max_face` in `engine/spots.json`; at the limit 70% of the score is left, at 1.35 times the limit nothing.

| Value | Beaches (limit in m) |
|---|---|
| 0.95 | Arrifana (1.5), Amado (1.5) |
| 0.9 | Mareta (1.5) |
| 0.85 | Cordoama (1.4), Meia Praia (1.5) |
| 0.75 to 0.8 | Burgau (1.5), Luz, Porto de Mós, Praia da Rocha (1.4) |
| 0.55 to 0.6 | Castelejo, Bordeira (1.3), Zavial (1.2), Salema, Vau (1.4) |
| 0.4 to 0.5 | Ponta Ruiva (1.5), Tonel, Vale Figueiras, Cabanas Velhas (1.2), Martinhal (1.22) |
| 0, never offered | Arrifana point, Carrapateira left, Telheiro, Beliche, Barranco, Ingrina, Zavial point |

A critic suggested 0 for Vale Figueiras, Ponta Ruiva, Tonel and Cabanas Velhas. They stay low instead: the guides name peaks for intermediates at three of them, and at Tonel, where they name none, only a mellow corner on small days, beginners may go when it is small (0.5, up to 1 m).

**Where the number stands:** last in a row of `day["h"]` (place 10), so that everything else kept its place. On the twelve stored days of `engine/golden.py` size, risk and the scores of the three older levels are the same as before in all 1,248 rows.
