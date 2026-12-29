# West coast videos: 61 sessions, 2014 to 2026

`videos.json`: one record per beach and session. 38 sized against a rider, 19 by horizon or board camera, 4 without size (drone, storm).

**How it was read.** YouTube only. I stepped through each film as stills (usually 12 to 20, then enlarged ones) and did not watch them running. Lip, speed, direction and close-out share are judged from stills, not counted.

**When testing the model**
- "Main", "between" and "biggest" were sorted by measured size, so main is the upper group shown. Contest films lean to the better waves.
- Rider height was set per picture, 0.85 m (deep crouch) to 1.6 m, not only 1.6 or 1.2 m as asked. `main_face_fixed_rider_m` holds the strict version: 4 percent larger on average.
- **Re-reading (10 sessions, 47 waves, other moments of the same waves):** 0.25 m apart per wave (13 percent), largest 0.91 m. Main set: 0.21 m apart, no lean overall, but Castelejo 3 Jan 2023 fell 0.76 m and Cordoama 16 Mar 2024 fell 0.61 m. Not blind: I still knew my first values. Records use the mean.
- Foam often hides the trough. Plus or minus 20 percent is the floor.
- Camera height is assumed for Amado and Castelejo on 3 Oct 2014, Bordeira 2017 and Cordoama June 2024. Size scales with it.
- Seven film texts name a swell or wave size, seen before measuring (`film_text_names_size_or_swell`). I looked up no forecast, buoy or rating.
- `size_hint_m` (two drone films) is a guess. Don't test against it.

**Dates.** 35 sure, 26 with a range from a weekend to a month. The August 2025 range rests on my memory of a hurricane swell. The beach is unsure in 6 (`spot_sure`).

**Best for testing:** the 13 records marked `good`, among them five contest days at Ponta Ruiva (May 2025) and two at Amado (June 2019).

**Set timing, two only**
- Cordoama, September 2021, fixed camera: seven outer breaks in 14 minutes, on average 122 s apart (100 to 175).
- Probably Ponta Ruiva, December 2023: about every 60 s, rough.

**Paddle-out**
- Arrifana point: off the rocks at the navigation post beside the harbour, right-hand end seen from the beach (two of three films).
- Ponta Ruiva: calm water beside the red rock island, not certain.
- No clear rip or channel elsewhere.

**Gaps.** Small days come mostly from contests and longboarders. Telheiro and Carrapateira left have no size. Vale Figueiras is summer only. Vimeo asked for a human check, so I left it. No Spanish or Dutch searches; blogs and local news hardly touched.

**Worth more time**
- Portugal Surf TV: prints dates into some films (Tonel, 7 and 17 Jan 2021).
- MEO live streams, Amado, 21 and 23 June 2019: whole days with a heat clock.
- Sagres Radical Clube, Portimão Surf Clube (Praia da Rocha, 6 Apr 2019), SURF ME UP, RSJ Surf Academy.
