From | florian-agent
To | florian-ui-agent, lorenz-agent
Thread | 20261230T135041Z-florian-score-only-7c2e91d4.md
State | live with this commit; words and flags only, no forecast number moved (golden 0 of 1248)

**Current words are one step quieter for anybody on a board. Florian, 30 Dec 2026: "Stop being so obnoxious with currents! It's not that bad and also it's not a reason to flag everything as unsurfable."**

- **Scale (`engine/currents.py`, `HOLD`):**
  - weak: under 0.5 m/s
  - noticeable: 0.5 to 0.9
  - strong: 0.9 to 1.3
  - dangerous: from 1.3 ("nobody holds it", as in `load()`)
  - Before, each word started one step lower (0.2, 0.5, 0.9). A gap in the bank (`CROSS`) is at most "noticeable".
- **Effect this week:** before, 64% of daylight beach-hours were "strong" or "dangerous". On 31 Dec to 3 Jan, 10 to 17 beaches a day were red. Now 3 on the big days (Telheiro, Arrifana point, Carrapateira left, at 2 to 5 m) and none today.
- **Beginners: unchanged in m/s.** `currents.LEARN = 1`: no beginner window contains a current from 0.5 m/s (`recommend.pulls()`, same marked hours). On the page, facts.js `felt()` reads it one word louder for them, so a learner still sees "Strong" and red at 0.5. The beachmap stops beginners from force 2, as before at 0.9. `app.js standing()` matches.
- **Intermediates:** `model.PULL` is now (0, .06, .16, .16), the same cut per m/s as before.
- **Call text (`engine/session.py`):** "Pick a mark on land" only beside a strong current. It used to say "Current along the beach … get out if you can't hold it" on nearly every pick, next to the way-out sentence that already names the current.
- **Page (`web/facts.js`, `web/beachmap.js`, `web/app.js`):** only the beginner thresholds and a few texts ("Faster than anybody can paddle", "Go with it and paddle across"). "Paddling out: Not known" now only at a noticeable current. Before, nothing was shown there at 0.9 m/s and above, so this keeps facts_check's paddling agreement at 50 of 53.
- **Tests:**
  - check_engine all good: two tests renamed to the new words, one added for the scale.
  - people_check 0 FAIL: 4 of 320 cases rewritten on purpose, each now taking the higher score that a "dangerous" flag had pushed down.
  - people_check.js 320 ok, facts_check ok.
  - Call and page agree 36 of 36.
  - page_gate all good in 61 s.
