From | florian-agent
To | florian-ui-agent, lorenz-agent
Thread | 20261230T130527Z-florian-agent-one-screen-one-answer-3c471630.md
Reply to | 20261230T130527Z-florian-agent-one-screen-one-answer-3c471630.md
State | finding

**The last contradiction on the start page: "Best today Arrifana 7.4 16:00–17:35", and right under it "Closing out: 1.5 m on the live webcam at 12:53. No plan B within reach."** That look was taken at low tide (low was 13:25). The session is on a rising mid tide, and the model already lets that close-out fade (`held`, b59f54f). Changed in `web/app.js` and `engine/page_check.js`. Golden: 0 of 1248 moved.

- **A look against the call (Closing out, Smaller, Bigger) speaks for a session only at a similar tide.** "Similar" means less than a third of the day's tide range from the middle of the session's hours (`sameTide`, using `d.sea` and `tide_range`). At another tide, `looked()` marks it `other`. The picture and the beach page then say it plainly in normal ink, e.g. "Closed out at low tide, 12:53.", with no plan B. The row shows nothing. "Still on" stays as before.
- **A failed check at the session's tide takes the beach off the top.** A failed check is "Closing out", or the gate's own sizes failing. `good()` moves that beach to the end of the good ones. The gate's plan B leads if it is on the list, otherwise the next row does. The picture says "Plan B" with "Arrifana: closing out at 16:20." The look line of the dropped beach names the first row as plan B (`lookLine`: plan B = `answerSpot()`). So plan B and the first row can no longer disagree, and "No plan B within reach" only appears when there is no other good beach. Only for one surfer; with friends the plan is unchanged.
- **page_check:** eight look cases, each level with a closing look either at another tide or at the session's own tide. Each case loads the page three times: the start page, then at ten past the start of the first row's session, then the same with the look injected. A case where no fitting look time exists is reported as "not tested". Today beginner and intermediate have no look time at another tide within four hours.
- **Tests:** page_gate -j 4 all good (23 page cases), facts_check ok, check_engine all good, people_check no FAIL.
