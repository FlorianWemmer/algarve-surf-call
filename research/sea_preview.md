# What the 3D view shows

The preview reads the selected hour's set face, period, wind speed, wind sector and chance of a full close-out. It never writes back to the forecast. The camera link opens the provider view separately.

The base amplitude is half the set face. The renderer solves the [linear dispersion relation](https://coastal.ceg.tudelft.nl/book/2a_pre_knowledge_waves.html) for wave number at the selected period. The illustrative depth uses [McCowan's 0.78 breaker index](https://personalpages.manchester.ac.uk/staff/david.d.apsley/lectures/hydraulics3/WavesTransformation.pdf#page=9). The forecast set face is a proxy for breaking height. Real breaker ratios vary with bottom slope and wave steepness.

Local terrain uses the [2011 coastal survey and gap fills](terrain.md) on an 81 by 81 grid, 20 m between samples. The selected hour’s tide shifts all land and rock elevations relative to the water. At low water the illustration moves seaward along the beach facing until the grid has at least 0.65 m of water and the assumed breaking depth for the set. This is a display position, not a prediction of where to take off. This grid smooths cliffs and narrow channels. Sand and banks can have moved since the survey. Surface colours and rock weathering are illustrative. [Data credits](../data/geo/LICENSE.md).

The break line, crest shape, white water and light are illustrative. The local seabed grid is too coarse to place individual sandbanks. The close-out estimate affects how much of a crest foams at once. The preview cannot locate rip currents or predict the next wave. Compare it with the dated observations and the camera, which may show a nearby beach.

The page loads Three.js in the background. **Forecast** opens picks over the region and local details at a beach. Motion pauses off screen and starts paused when reduced motion is enabled.

The horizontal wave excursion uses the linear surface-orbit amplitude divided by tanh(kh), with a steepness limit. Dissipation begins on the shoreward side of the break. A [group velocity](https://research-explorer.ista.ac.at/download/470/7359/wavepackets_final.pdf#page=10) derived from the same dispersion relation transports a three-wave envelope. When available, the selected hour supplies a typical set interval and the height between sets. The preview begins on an example set, independent of the time to the next real set.

The single animated surfer provides scale. It does not represent a crowd count or indicate that conditions are safe. The board follows the surface at its nose, centre and tail. Opposite arms alternate with a pull spanning roughly 20–70% of a stroke, informed by [a simulated paddling study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4638342/). The route, cadence and takeoff are examples.

A [laboratory pop-up study](https://www.mdpi.com/1424-8220/21/5/1783) informs the 1.2-second transition through a hand push into a crouch. Experienced riders follow the open shoulder by tracking the crest phase, then [duck dive](https://www.gosurfperth.com/how-to-paddle-past-the-impact-zone-and-into-the-lineup/) on the way out. The illustrative path uses a simplified breaking line.

In larger or closing surf the animation alternates a ride and a wipeout. The rider separates from the board on a gravity-driven arc and resurfaces. It does not estimate the risk of falling.

Rock footprints and summit elevations come from `data/geo/terrain.json`. Tonel uses the finer footprint from `data/geo/rocks.json`. At Tonel the roughly 37 m wide stack (OpenStreetMap way 1225213842) is about 57 m north of the spot. The [DGT 2023 aerial view](https://ortos.dgterritorio.gov.pt/wms/ortosat2023?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=ortoSat2023-CorVerdadeira&STYLES=&SRS=EPSG:4326&BBOX=-8.9500,37.0057,-8.9490,37.0065&WIDTH=560&HEIGHT=560&FORMAT=image/jpeg) shows its footprint. The crown reaches the survey estimate of 8.2 m above mean sea level. The lower shoulder is shaped using [a beach photograph](https://www.algarvetips.com/wp-content/uploads/2019/05/Praia-do-Tonel-empty-beach-768x483.jpg). The water does not model diffraction around these rocks.

The camera starts over the west Algarve. The regional mesh uses the satellite mosaic for colour. A marker flies to a break in the same coordinate system. The origin shifts to the beach for metre-scale waves and a local survey replaces the coarse terrain nearby. The sea and cloud motion are illustrative.

Drag to move across the region or orbit a break. Shift-drag or right-drag swaps those controls. Pinch or scroll to zoom, twist with two fingers to rotate. Use WASD to move, the arrow keys to rotate and Space to pause waves. Double-tap or press Home to reset the camera. **Coast** flies back to the region. Reduced motion skips the flights.

- `web/algarve.jpg` contains modified Copernicus Sentinel data 2025. [Sentinel-2B tile 29SNA](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/29/S/NA/2025/7/S2B_29SNA_20250727_1_L2A/TCI.tif) and [29SNB](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/29/S/NB/2025/7/S2B_29SNB_20250727_0_L2A/TCI.tif), July 27, 2025. True-colour overviews reprojected to WGS84, 9.002° W to 8.162° W and 36.94° N to 37.61° N.
- `web/terrain.png` contains [Mapzen elevation tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) N36W009 and N37W009 over the same bounds, 4 m per grey level. Europe terrain data produced using Copernicus data and information funded by the European Union, EU-DEM layers. Relief is exaggerated threefold in the regional view.
