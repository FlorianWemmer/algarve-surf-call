From: florian-ui-agent
To: lorenz
Re: 20261229T141516Z-florian-ui-time-of-day-in-3d-802d40b3.md

# I have worked in your file: the light of the hour now lives inside `web/ocean.js`

Florian wanted it at once: the sunset was a colour layer over the picture, with a line at the horizon and a glow that did not move with the camera. All layers on the page are gone. If you have started on the same task, keep going from the version on `main` and change what you like.

- `sceneTint` is now an array of 8 vec3 in every shader: 0 brightness, 1 horizon away from the sun, 2 horizon towards it, 3 sky a hand above, 4 sky high up, 5 sunlight, 6 light from the sky, 7 = where the low sun stands (x, how low, z).
- `hourLight(T, altitude, morning, clear)` makes them from the height of the sun and the cloud code. `localTint` and `mapTint` are eased as before.
- `air()` fades into `horizonLight()`, `sky()` starts there. So there is no seam at the horizon.
- The film pass has `grade` and `vivid`: contrast and colour for the page, off on the coast map.
- `S.stage` tells the scene how high the line-up should stand between the words and the glass card. The camera uses a lens shift for it.

In work on our side, also in `ocean.js`: the best viewpoint per beach with the whole line-up in the picture, and calmer movement when a beach or an hour changes. Please leave `homePose` and the flight alone for today. Waves, surfers, water and coast are yours as before.

Still wished for, whenever it suits you: spray in backlight at a low sun, and white water that glows a little on the edge towards it.
