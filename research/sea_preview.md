# What the 3D view shows

The preview reads the selected hour's set face, period, wind speed, wind sector and chance of a full close-out. It never writes back to the forecast. The camera link opens the provider view separately.

The base amplitude is half the set face. The renderer solves the [linear dispersion relation](https://coastal.ceg.tudelft.nl/book/2a_pre_knowledge_waves.html) for wave number at the selected period. The illustrative depth uses [McCowan's 0.78 breaker index](https://personalpages.manchester.ac.uk/staff/david.d.apsley/lectures/hydraulics3/WavesTransformation.pdf#page=9). The forecast set face is a proxy for breaking height. Real breaker ratios vary with bottom slope and wave steepness.

Headlands use the first land distance along each 2° bearing from the spot, relative to its facing (© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)). The cliff heights and colours are illustrative.

The break line, crest shape, white water and light are illustrative. The local seabed grid is too coarse to place individual sandbanks. The close-out estimate affects how much of a crest foams at once. The preview cannot locate rip currents or predict the next wave. Compare it with the dated observations and the camera, which may show a nearby beach.

The page loads Three.js in the background. **Forecast** opens the map and the daily call. **View** opens the camera controls. Drag or use the arrow keys to orbit, pinch or scroll to zoom, and pan with two fingers or Shift-drag. Motion pauses off screen and starts paused when reduced motion is enabled.

The single animated surfer provides scale. It does not represent a crowd count or indicate that conditions are safe. The board follows the surface at its nose, centre and tail. Opposite arms alternate with a pull spanning roughly 20–70% of a stroke, informed by [a simulated paddling study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4638342/). The route, cadence and takeoff are examples.

In larger or closing surf the animation alternates a ride and a wipeout. The rider separates from the board on a gravity-driven arc and resurfaces. It does not estimate the risk of falling.
