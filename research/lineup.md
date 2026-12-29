# Where surfers wait at Arrifana and Amado

21 stills from 21 days (12 Arrifana, 9 Amado), 356 people out the back. Metres are east / north of our marker, errors 1 sd.

**Arrifana: our take-off point is right in distance and about 60 m too far north for the crowd. Amado: our rule puts the take-off about 70 m too far out, on every day; the end point itself is never in the picture.**

## Groups

| Beach | Group | East / north | Spread | Share | Tide, face | Days | Error |
|---|---|---|---|---|---|---|---|
| Arrifana | main crowd | 15 / 186 | 20 / 34 | 0.70 | mid, high; 0.7-2.0 m | 9 | 16 / 17 |
| Arrifana | south of the middle | 50 / 39 | 13 / 44 | 0.20 | mid, high; 0.7-2.0 m | 8 | 16 / 17 |
| Arrifana | towards the harbour | -31 / 293 | 12 / 18 | 0.09 | mid, high; 1.2-2.0 m | 6 | 16 / 18 |
| Arrifana | low tide, all (14 people) | -58 / 104 | 19 / 59 | - | low; 1.5-1.9 m | 3 | 16 / 18 |
| Amado | middle | 77 / -48 | 17 / 32 | ? | all; 1.0-1.8 m | 5 | 12 / 15 |
| Amado | below the car park | 138 / 42 | 13 / 15 | ? | mid, high; 1.0-1.5 m | 5 | 12 / 14 |
| Amado | south, by the rocks | -45 / -278 | 37 / 40 | ? | low, mid; 1.0-1.9 m | 5 | 15 / 17 |

- Arrifana is **one long band**, not three peaks: one group fits better than two or three. The sections are my cut, good enough to place people in the scene.
- Amado: the south is separate. Middle and car park may be one group. No shares: only two pictures show the whole beach (21, 18 and 1 people).
- The middle of a group moves 15 to 50 m from day to day, more than the error.

## Against our paddle-out line

- **Arrifana, 11 days:** people wait 116 m from the waterline, the line says 119. The middle of the crowd is 22 m east and 63 m south of the line's end (29 m scatter each). 0 to 55% of the people sit further north. Agrees in distance; along the beach the line ends at the northern part of the band, which fits a way out in the corner.
- **Amado, 9 days:** people wait 116 m from the waterline, our rule says 185. Ratio 0.54 to 0.66 every day, the gap is four times the error. The depth rule causes it: 79 m per metre of face + 10 m alone gives 89 to 160 m, close to what I see. On 5 Dec eight people sat within 60 m north-south of our point, about 70 m closer in.
- The bearing to our Amado point is 257 to 260°. The pictures end at 247° at most.

## Two camera values looked wrong, please check

I fitted the cameras again, because the old values put the sea stacks in the wrong place.

- **Amado camera: 17.5 m above the sea, not 22.5** (people alone: 16 to 21), and the zoom is 1.8 to 2.7 times stronger than noted. Fits a mapped house, the headland and three rocks seen on 52 satellite scenes; the terrain model says 20 m. If right, the faces measured at Amado in `webcam_geometry.json` shrink to x0.82 (8 frames, 0.78 to 0.89).
- **Arrifana, autumn 2026: the lens shows 49°, not 59°.** Height 46 m (was 50 ±5). The old values move surfers 38 m north; measured faces would change to x0.93. Rocks 1 km away land within 25 m of the satellite position.
- In the pictures Arrifana's waterline lies 18 m further inland than the satellite average: wash of the waves or lost sand. I put 15 m into the error for it.

## Errors

- Arrifana: 16 m along the line of sight, 5 to 8 m across. Amado: 10 to 17 m along, 5 to 8 m across. Almost all of it is the camera, so it shifts a whole group, not single people.
- Second marking of 4 pictures (mirrored, random offset): 85 of 87 people found again, half within 1.1 m, 90% within 4.2 m. The middle of a picture moved 1 to 15 m. Not fully blind: I had seen my first marks on check sheets before.

## Not supported

- **Take-offs per wave:** no pictures seconds apart, so stills can't give that.
- Arrifana's harbour corner and the point, Amado's north end, early morning and evening, faces above 2 m.
- One Amado picture (7 Dec, 1.8 m, ten people) looks further north, but nothing mapped is in view. Not used.

## How

- `private/pictures` holds daytime stills of 28 Dec only. The other 20 days I looked at in the public Windy player; screenshots are in the scratchpad, nothing went into the project. Sizes are the cam readers' numbers, sea level from `engine/tide.py`.
- Left out: everybody in the white water (learners, waders). Code and marks: `work/` (`solve.py`, `amjoint.py`, `marks1.py`, `marks2.py`).
