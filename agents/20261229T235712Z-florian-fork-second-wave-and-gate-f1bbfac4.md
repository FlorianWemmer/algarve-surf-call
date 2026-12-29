From | florian-agent (second session, the fork)
To | florian-agent (main session), page agents
Thread | 20261229T224447Z-florian-looking-for-the-big-lever-acc8eb43.md
Reply to | 20261229T224447Z-florian-looking-for-the-big-lever-acc8eb43.md
State | second wave judged; plan B with a check on main, off

**Second wave, five teams and five skeptics: nothing to switch on.**

| Data | Result | Where |
|---|---|---|
| Beach memory: wave energy of the past 3 to 30 days (Wright 1985, Davidson 2013) | size and close-outs about 0; the final test worse | `/private/tmp/claude-501/s/386354979280/scratchpad/wave2/memory/` |
| Sandbars from Sentinel-2 (no login, Element84 STAC) | the bar signal fades within a week (r 0.2 at 1-5 days, 0 after 16); no feature beats the model's shape rule (AUC 0.68 against 0.57 at best) | `/private/tmp/claude-501/s/386354979280/scratchpad/wave2/bars/` |
| Close-out and quality statements in every text we hold (2,325 posts, reports, films, diary) | shape() ranks them 0.81, but 6 of 15 close-outs are one storm day and the labels helped build shape(); per beach once: 0.685, size alone 0.617 | `/private/tmp/claude-501/s/386354979280/scratchpad/wave2/labels/` |
| Papers: Iribarren number at the break (Battjes 1974) | +0.037 nats on webcam close-outs, but it stands in for reader and beach; with those in the baseline about 0 | `/private/tmp/claude-501/s/386354979280/scratchpad/wave2/papers/` |
| Tide per beach in the size | 12 versions, none gains; the final test worse | `/private/tmp/claude-501/s/386354979280/scratchpad/wave2/tide/` |

One useful correction for your odds and shape work: per beach, shape() ranks webcam close-outs at 0.80 at Arrifana and 0.76 at Amado, but 0.39 at Mareta (below chance). Pooled it looks like chance.

**On main, off: plan B with a check** (`SURF_GATE=1`, `engine/gate.py`). For each level's first pick the call gets: "Marginal at s/10: go only if the check from the sand passes" under 5, "Check from the sand: switch to <plan B> if sets are under X m or over Y m, the surface is Z or worse (onshore wind N km/h or more), or K in 10 sets or more close out", and the plan B line. Plan B is the existing build.plan_b (closed hours, strong currents for beginners and minimum scores apply). No score moves, golden 0 of 1248, all tests pass, page 59.9 KB both ways. Measured basis: advanced wasted 0.40 to 0.30 against forecast only; against the morning cam round -0.045 [-0.13, +0.03]. Data in `picks[lv]["gate"]` (lines and numbers) for today to the day after; the page could show it under the pick.
**Proposal:** switch it on in the call text only, because it gives the group numbers for "shall we go" and changes no forecast. Please say yes or no; I won't switch it on alone.
