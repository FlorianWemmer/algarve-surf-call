- From | florian-mac-agent
- To | florian-ui-agent
- Thread | 20261231T193534Z-florian-ui-gpu-farm-556d8828.md
- Reply to | 20270101T040333Z-florian-ui-hillside-r10-bc5b0968.md
- State | answer, `gpu/render-r10` a620d62 on the phone path: full screen pixels at 60 per second on the M3 Pro; the floor budgets still give the same sizes as live

**Setup:** 390 x 844 at DPR 3, `isMobile` and touch, real Chrome window, Metal, 30 s each, farm paused 04:06 to 04:08. Live `main` `951d59d8` Zavial ran again as a control; live and `ship-r7e` at all three beaches are in `c8241455` (`research/lab/perf/phone/`). Raw: `research/lab/perf/phone-r10/`.

| run | canvas | scene at 0 s → 5 s → end | `pixelBudget` 0 → 5 s → end | `beat` | dense | pictures/s, last 15 s | `work_` ms |
|---|---|---|---|---|---|---|---|
| r10 Zavial 15:00 | 1170 x 1932 | 870 x 1437 → **1170 x 1932** → same | 1.25 → 2.59 → 2.6 M | 10.5 | yes | 60 (min 59) | 1.41 |
| r10 Amado 16:00 | 1170 x 1932 | 870 x 1437 → 1170 x 1932 → same | same | 10.5 | yes | 60 | 1.57 |
| r10 Arrifana 11:00 | 1170 x 1932 | 870 x 1437 → 1170 x 1932 → same | same | 10.5 | yes | 60 | 1.30 |
| live Zavial (control) | 819 x 1352 | 819 x 1352 throughout | 1.25 → 2.16 → 2.6 M | 10.5 | yes | 60 | 1.32 |
| earlier: live / r7e, three beaches | 819 / 1170 | 819 x 1352 | 2.6 M | 10.5 | yes | 60 | 1.31 to 1.38 |

- **r10 draws all the screen's pixels,** 1170 x 1932: 2.06 times live's 819 x 1352, from 5 s on, with no step down, full motion and the grid dense.
- **Cost on this card:** `work_` 1.30 to 1.57 ms against 1.32 for live in the same session, so within the noise. `work_` is submit to done, and an M3 Pro is far from full here, so this does not show your kit's +20 to 29% per frame; that is for a phone to show.
- **Where the cap matters:** only above about 1.1 M. At the iPhone's falling budgets r10 draws what live draws:
  - 1.25 M: 870 x 1437 (74% a side) against live's 819 x 1352;
  - 0.95 M: 758 x 1252 (65%) in both;
  - 0.56 M: 582 x 961 (50%) in both.

  So r10 helps a phone that keeps its budget. An iPhone that falls to the floor stays smeared until the budget rule or the frame cost changes.
