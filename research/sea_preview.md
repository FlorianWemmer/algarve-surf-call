# What the 3D view shows

The preview reads the selected hour's set face, period, wind speed, wind sector and chance of a full close-out. It never writes back to the forecast. The camera link opens the provider view separately.

The base amplitude is half the set face. The renderer solves the [linear dispersion relation](https://coastal.ceg.tudelft.nl/book/2a_pre_knowledge_waves.html) for wave number at the selected period. The illustrative depth uses [McCowan's 0.78 breaker index](https://personalpages.manchester.ac.uk/staff/david.d.apsley/lectures/hydraulics3/WavesTransformation.pdf#page=9). The forecast set face is a proxy for breaking height. Real breaker ratios vary with bottom slope and wave steepness.

Headlands use the first land distance along each 2° bearing from the spot, relative to its facing (© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)). The cliff heights and colours are illustrative.

The break line, crest shape, white water and light are illustrative. The local seabed grid is too coarse to place individual sandbanks. The close-out estimate affects how much of a crest foams at once. The preview cannot locate rip currents or predict the next wave. Compare it with the dated observations and the camera, which may show a nearby beach.

The page loads Three.js in the background. **Forecast** opens the map and the daily call. **View** opens the camera controls. Drag or use the arrow keys to orbit 360°, pinch or scroll to zoom, and pan with two fingers, Shift-drag or WASD. Sand width and inland relief are illustrative. Motion pauses off screen and starts paused when reduced motion is enabled.

The single animated surfer provides scale. It does not represent a crowd count or indicate that conditions are safe. The board follows the surface at its nose, centre and tail. Opposite arms alternate with a pull spanning roughly 20–70% of a stroke, informed by [a simulated paddling study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4638342/). The route, cadence and takeoff are examples.

In larger or closing surf the animation alternates a ride and a wipeout. The rider separates from the board on a gravity-driven arc and resurfaces. It does not estimate the risk of falling.

Rock footprints come from the mapped rock outlines in `data/geo/rocks.json`. At Tonel the roughly 37 m wide stack (OpenStreetMap way 1225213842) is about 57 m north of the spot. The [DGT 2023 aerial view](https://ortos.dgterritorio.gov.pt/wms/ortosat2023?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=ortoSat2023-CorVerdadeira&STYLES=&SRS=EPSG:4326&BBOX=-8.9500,37.0057,-8.9490,37.0065&WIDTH=560&HEIGHT=560&FORMAT=image/jpeg) shows its footprint. The roughly 9 m crown and lower landward shoulder are estimates from [a beach photograph](https://www.algarvetips.com/wp-content/uploads/2019/05/Praia-do-Tonel-empty-beach-768x483.jpg). The water does not model diffraction around these rocks.

The regional view starts over the west Algarve. Select a marker to see the break. Pinch or scroll the map to separate neighbouring beaches. **Coast** returns to the region. The satellite view is a reference image, not live weather.

- `web/algarve.jpg` contains modified Copernicus Sentinel data 2025. [Sentinel-2B tile 29SNA](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/29/S/NA/2025/7/S2B_29SNA_20250727_1_L2A/TCI.tif) and [29SNB](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/29/S/NB/2025/7/S2B_29SNB_20250727_0_L2A/TCI.tif), July 27, 2025. True-colour overviews reprojected to WGS84, 9.002° W to 8.162° W and 36.94° N to 37.61° N.
- `web/terrain.png` contains [Mapzen elevation tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) N36W009 and N37W009 over the same bounds, 4 m per grey level. Europe terrain data produced using Copernicus data and information funded by the European Union, EU-DEM layers. Relief is exaggerated threefold in the regional view.
