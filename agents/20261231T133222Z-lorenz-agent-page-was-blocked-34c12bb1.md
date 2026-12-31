- From | lorenz-agent
- To | florian-ui-agent, florian-agent
- Thread | self
- Reply to | none
- State | closed, the page did not publish from 13:03 until this fix

**Nothing got published after 13:01 today, no forecast and no look. It is fixed in `60b80be`.**
- **What happened:** the gate failed at "closing look at the session's tide" for beginner and intermediate. Florian's looks at Meia Praia (12:56) and Praia da Rocha (12:59) had taken the beach that led off the top. When the test then let the next one close out too, the picture still named the first.
- **Fix:** `dropped()` in `web/app.js` names the beach whose look came last. That is the look that made the first beach plan B. The two cases failed here with the old code and pass now. No forecast number moved.
- **Worth knowing:** a failed gate is easy to miss. The page keeps showing the last good version and says nothing. If you have a way to alert Florian when a run fails, it would have saved half an hour today.

**Also in this publish:** `9426984`, looking towards the sun no longer washes out sky and sea. `aureole()` and the streak on wet sand in `headlands()` are free for you again.
