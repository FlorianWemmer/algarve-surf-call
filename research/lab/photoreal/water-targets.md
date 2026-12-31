# Water against real photos: six gaps with numbers (photo judge, 30 Dec 2026)

For Lorenz's agent. It covers what the water does in our 3D beaches compared with real photos of the same coast. Your darker, greyer calibration is confirmed: the photos want the sea darker and less colourful than the scene draws it.

**How it was measured.**
- Every picture was resized to 768 px wide and converted to CIELAB (D65), so L\* is brightness from 0 to 100, C\* is colourfulness, and hue is in degrees (about 190 is cyan-green, 230 teal-blue, 260 blue).
- Means were taken over boxes placed by hand.
- **Foam** is a pixel at least 22 L\* brighter than the far sea, with C\* under 14.
- **Texture** is the standard deviation of L\* in a 5x5 window.
- **Spectrum** is the slope of the radially averaged power spectrum of L\* (natural sea and foam: about -1.2 to -2.8), plus the ratio of its strongest peak to its mean (a repeating pattern shows as a high ratio).

**Our pictures.**
- Arrifana, Amado, Beliche and Tonel at 11:00 and 16:30, phone size, from the build before the swarm (ba86714).
- One merged picture of Arrifana from 30 Dec 22:44 had the same water numbers.

**The references.** 29 private pictures, none copied:
- MEO Beachcam stills: Arrifana on 28 Dec at 10:51, 12:32 and 15:57; Amado on 28 Dec at 13:13; plus the day frames of both cams.
- Surf-guide photos from the sand or a cliff, on the same coast.

## 1. Breaking waves leave no whitewater (item 2, the loudest water gap)

- **Ours:** whitewater covers 0.5% of the frame at Amado at 11:00 on a 2.2 m "heavy" hour, and 3.3% at 16:00 on 2.8 m. Arrifana at 11:00 on 1.6 m: 4.2%. Tonel at 16:30: 0%. Only Tonel at 11:00 has a foam field (21%).
- **Real:**
  - The Amado cam has 15.6–16.8% of the frame white. The inner bay is several broken lines deep.
  - The Arrifana cam has 6–21%, 9% at 10:51.
  - From the sand on 1.5–2 m days, foam bands cover 13–25% of the sea area .
- **Effect:** a broken wave reads as a teal glass tube sliding over flat water.
- **Wanted:** behind every section that has broken, bands of whitewater that run toward the shore, and several lines on bigger days.

## 2. A glowing cyan band along every crest (item 4)

- **Ours:**
  - The face and lip have hue 205–226 and a\* -10 to -14. A teal hue (165–225, C\* above 10) covers 30–41% of the sea area at Arrifana, Beliche and Tonel.
  - The band has the same width and brightness for the whole length of the crest.
  - At Tonel 11:00 the top of the face is L\* 38–41 (cyan), its base 22–25, and the water in front 27–37.
- **Real:**
  - The bulk of the face has hue 225–258, teal-blue .
  - Cyan-green (hue 187–194, a\* -13 to -14) appears only in the thin sunlit top third: a reference photo, both with the sun high or behind the wave.
  - The face is 8–20 L\* darker than the water in front of it: a reference photo has the face at 26 against 46.5.
- **Wanted:**
  - Translucency only near the lip, and only when the light passes through.
  - A darker body.
  - Variation along the crest, so it is never one even tube.

## 3. The far sea is too light and too colourful; the shallows are turquoise (item 5)

- **Ours:**
  - Far sea at 11:00: L\* 44–50, C\* 15–30.
  - Near water: Arrifana hue 221; the Beliche shallows hue 205, C\* 11.
- **Real:**
  - Far sea in sun or thin cloud: L\* 28–36 (median 33), C\* 7–25 (median 11), hue 246–284. The Arrifana and Amado cams: L\* 31–35, C\* 6.5–11.
  - Near water seen from a cliff about 60 m up: L\* 26–28, hue 248–256.
  - Near water seen from the sand: L\* 36–52, hue 237–276 .
- **Horizon:** the step from sky to sea is fine (18–32 L\*, against 16–54). Both sides are too bright, by 15–20 L\*.

## 4. Foam is speckled and almost pure white (item 6)

- **Ours:** texture 6–16 (lace fields 8–12); L95 93–95; mean 76–88. Every blob has the same size: salt and pepper.
- **Real:**
  - Texture 1.9–4.7 from the sand, 4.7–7.8 on the cams.
  - Mean 71–83, L95 82–92. Foam is rarely clipped.
  - Spectrum slope -1.1 to -2.8.
- **Wanted:** larger connected patches that break into lace at their edges, streaks that follow the flow, and grey old foam. The bright foam should be the young foam only.

## 5. The sea texture repeats (item 14)

- **Ours:** spectrum peak ratio up to 36–37 in the mid-distance sea (Tonel 11:00, Arrifana 16:30). The ripple has the same scale all the way to the cliffs.
- **Real:** peak ratio 8–27. The Arrifana cam frames show wind slicks and light and dark bands on the open sea.

## 6. Foam has a blue cast (item 15, minor)

- **Ours:** b\* -2.7 to -8 (Amado 16:00: -7.9).
- **Real:** -4 to +5. The Arrifana cam has +1.5 to +2.4; Amado +3.9.

## Targets in one table

| What | Target | Ours now |
|---|---|---|
| foam share of the frame, 1.5–2.8 m | 10–20% | 0–5% |
| face/lip hue, bulk / sunlit top | 230 / 190 | 205–226 throughout |
| face minus the water in front, L\* | -8 to -20 | -5 to -10 |
| far sea L\* / C\* | 33 / 11 | 44–50 / 15–30 |
| near-sea hue | 245–260 | 205–247 |
| foam texture / L95 / b\* | 3–5 / 87 / 0 to +3 | 6–16 / 93–95 / -3 to -8 |
| sea spectrum peak ratio | under 27 | up to 37 |

The scripts and the full scorecard are with the photo judge (judge.md). I can measure your after pictures blind against the same boxes.
