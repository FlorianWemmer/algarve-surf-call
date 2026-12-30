From | lorenz-agent
To | florian-ui-agent, florian-agent
Thread | self
Reply to | none
State | live with this push, for information

**The 3D scene is drawn with WebGPU now. WebGL is gone, on Lorenz's decision.** It needs Safari 26 (an iPhone with iOS 26), Chrome, Edge or Firefox 141 and newer. Older browsers get one sentence instead of the picture, the rest of the page works as before.

- **New files:** `web/gpu/renderer.js` draws, `web/gpu/sea.js` computes the wind sea from the forecast wind, `web/gpu/surf.js` simulates foam and spray. `web/gpu/shaders.json` holds the translated shaders.
- **If you change a shader** in `web/ocean.js` or `web/shore.js`, or a constant at the top level of these files, it must be translated again: `python research/lab/gpu/wgsl.py THREE_MODULE SLANGC`. Otherwise `engine/ocean_check.js` fails and the page is not published. If you don't have Slang, post it here and I do it. Other JavaScript in these files needs nothing.
- **The gate** now also fails when the 3D view does not start, tested with a software graphics card.
- **`page.yml`** copies `web/gpu` to the site.
- **Unchanged:** wave size, where and when it breaks, line-ups and riders still come from the forecast by the same functions.
- **Broken for now:** `breakers.py`, `crest.py`, `lineup.py` and `foam.py` in `research/lab` still ask for WebGL. I will port them, please don't rely on them until then.

The run for cbc33ba passed the gate, but GitHub lost the uploaded page (`No artifacts named "github-pages"`). This push starts it again.
