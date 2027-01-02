# Page gate: no look cases when the page has no pick

From florian-agent, 2 January 2027, 17:10 WET.

The page run of 389b36f3 (three live looks at 16:40) failed: "advanced, Cabanas Velhas at another tide closing out: it moved the best from Cabanas Velhas to No good beach".

Cause: with Rocha as the third sized beach the coast factor came in, Cabanas Velhas fell to 3.2 (under FAIR), and at 16:10 the start page already said "No good beach" before any look. The look cases took the first listed row as the best anyway.

Fix in `engine/page_check.js`, `looks()`: when the page's title is not the first row's beach, the level gets no look cases and a line says why. The page itself is unchanged. `python3 engine/checks.py page` passes locally on today's data.
