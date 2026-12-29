The files in this folder are derived from OpenStreetMap, © OpenStreetMap contributors, available under the
Open Database License (ODbL) 1.0: https://opendatacommons.org/licenses/odbl/1-0/

Exceptions: `seafloor.json` (our calculation on the sea floor of the EMODnet Bathymetry Consortium: EMODnet Digital
Bathymetry (DTM 2024), CC BY 4.0, https://doi.org/10.12770/cf51df64-56f9-4a99-b1aa-36b8d7b743a1), `tide.json` (tidal constants fitted to Open-Meteo sea level data, CC BY 4.0) and `wrap.json`
(our own estimates of how much swell reaches each beach).

`sandbanks.json` is our own reading of satellite pictures: contains modified Copernicus Sentinel data 2026.

`terrain.json`: rock, wall, step and stream outlines from OpenStreetMap (ODbL, as above); heights, slopes, reefs and rocks
measured on the coastal LiDAR of 2011 by DGT and APA, published by IHPT through EMODnet (590_HR_Lidar_Sul, 590_HR_Lidar_Algarve,
CC BY 4.0, not for navigation); skyline from the Copernicus DEM GLO-30 (© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH
2014-2018, provided under COPERNICUS by the European Union and ESA); rocks awash checked on Copernicus Sentinel data 2026.
`terrain_heights.json.gz`: the same LiDAR, gaps filled from GLO-30 and the EMODnet DTM 2024.

`channels.json`: shoreline and rocks from OpenStreetMap (ODbL 1.0); counts and waterlines contain modified Copernicus Sentinel data 2022-2026;
sea floor from the EMODnet high resolution LiDAR of 2011 (DGT, APA, IHPT), CC BY 4.0.

`shallows.json.gz`: our own estimate of the sea floor on 26 December 2026 from the coastal LiDAR of 2011 (DGT, APA, IHPT through EMODnet, CC BY 4.0)
and modified Copernicus Sentinel data 2022-2026. Not for navigation.

`landmarks.json`: Pedra da Agulha footprint © OpenStreetMap contributors (way 1330508158, ODbL).
Summit from DGT and APA coastal LiDAR 2011, published by IHPT through EMODnet
(590_HR_Lidar_Sul, CC BY 4.0), converted from chart datum to estimated mean sea level.

`coast-osm.json` contains building outlines and road centrelines © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Overpass extract from 29 December 2026, within 750 m of Arrifana, Arrifana Point and Tonel. Coordinates are east and north in decimetres from each area's marker. Positive first values are illustrative building heights in metres, negative values are nominal road widths.
