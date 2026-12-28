# How much W/NW swell gets round the cape

*28 Dec 2026. Ratios = local wave height ÷ offshore height.*

**Verdict.** Near-zero at Beliche, Mareta and Zavial is probably too low, but we found no published measurements there to say by how much. Our working value for 3 m, 14 s from 320° is 0.15–0.25, uncertain by about a factor of two.

## Working values: 2–3 m, 12–15 s

Each cell: **working value** (floor–ceiling).

| Swell from | Beliche | Mareta | Zavial | Porto de Mós | Meia Praia |
|---|---|---|---|---|---|
| 290° | **0.45** (0.26–0.85) | **0.25** (0.08–0.85) | **0.30** (0.11–0.74) | **0.35** (0.20–0.59) | **0.20** (0.06–0.59) |
| 310° | **0.30** (0.13–0.79) | **0.20** (0.05–0.79) | **0.20** (0.06–0.65) | **0.20** (0.11–0.46) | **0.15** (0.04–0.46) |
| 320° | **0.25** (0.10–0.75) | **0.15** (0.04–0.75) | **0.15** (0.05–0.60) | **0.20** (0.08–0.39) | **0.10** (0.03–0.39) |
| 330° | **0.25** (0.08–0.72) | **0.15** (0.03–0.72) | **0.15** (0.04–0.57) | **0.15** (0.06–0.38) | **0.10** (0.03–0.38) |

- **Floor:** straight-line shadow plus random-wave diffraction. No seabed refraction.
- **Ceiling:** nearest wave-model cell, in open water 2–13 km away.
- **Working value:** geometric midpoint, rounded. This is judgement, not data.
- **Cross-check:** with our face-height formula, a 0.5 m face from 2 m at 14 s needs 0.14; a 1 m face from 3 m needs 0.22. So the guides' "works over 2 m" fits the working values, not the engine's. Guides rank Zavial above Beliche, so Zavial may be low here.

## Measured

- **Buoys, all directions:** mean height is 1.5–2 m on the west coast (peak 9–13 s) against about 0.9 m on the south (8 s) ([Loureiro 2012b](https://www.stir.ac.uk/research/hub/file/1446703), citing Costa). That is roughly half, but at Faro, not Sagres.
- **Faro buoy, 14 years:** storms over 3 m came from the SW (70%) or SE (30%) ([Almeida 2011](https://nhess.copernicus.org/articles/11/2407/2011/nhess-11-2407-2011.pdf)).
- **Shadow zones in Japan:** single-direction theory gave only a half to a quarter of the height recorded behind Akita's breakwater; random-wave theory fitted reasonably ([Goda 1978](https://icce-ojs-tamu.tdl.org/icce/article/view/3297)).
- **Amoreira:** pressure sensors roughly matched SWAN over a few days in 2009 ([Capitão](https://repositorio.lnec.pt/bitstream/123456789/1002213/1/ICCCM2010_Capit%c3%a3o_et_al.pdf)).
- **Sagres and Alfanzina radar:** errors of 0.9–1.2 m against buoys across the radar network, so no use for this ([Bué 2020](https://jornadas.hidrografico.pt/recursos/files/apresentacoes/3_70_Isabel_Bue.pdf)).

## Modelled: Arrifana, the best local analogue

SWAN on a 10 m grid, swell from about 300° ([Loureiro 2012a](https://storre.stir.ac.uk/retrieve/5dabbe25-fa94-4aa0-aa9f-89142648129d/Loureiro_etal_2012a_PostPrintAuthorVersion.pdf)):

| Offshore | Arrifana breakers | Monte Clérigo (open) | Arrifana ÷ open |
|---|---|---|---|
| 1.7 m, 11 s | 1.0 m | 1.7 m | 0.62 |
| 2.8 m, 13 s | 1.9 m | 3.1 m | 0.63 |
| 4.7 m, 14 s | 2.8 m | 4.4 m | 0.65 |

- Breakers are about 60% below offshore height at the north end and 20% below at the south end.
- The middle barely changed between SW, W and NW (315°) storms.
- Our engine gives 0.46 at 300° and 0.23 at 320°. Both look too low.

## Modelled: three winters past the cape

Median ratio by total-sea direction and **mean** period (peak ≈ 1.25 × mean). [Open-Meteo](https://open-meteo.com/en/docs/marine-weather-api), Météo-France 1/12° model, Nov–Mar 2023–26, 10,325 hours. All bins, counts and quartiles: `wrap_ratios.json`.

| From, period | −8.917 Sagres | −8.833 Zavial | −8.75 | −8.667 Lagos | −8.583 | −8.5 | Hours |
|---|---|---|---|---|---|---|---|
| 270–280, 10–12 s | 0.90 | 0.81 | 0.75 | 0.72 | 0.70 | 0.69 | 196 |
| 290–300, 10–12 s | 0.84 | 0.73 | 0.65 | 0.59 | 0.56 | 0.53 | 561 |
| 310–320, 8–10 s | 0.79 | 0.65 | 0.55 | 0.48 | 0.43 | 0.40 | 602 |
| 310–320, 10–12 s | 0.77 | 0.62 | 0.52 | 0.45 | 0.40 | 0.37 | 747 |
| 310–320, >12 s | 0.75 | 0.60 | 0.49 | 0.41 | 0.36 | 0.32 | 768 |
| 320–330, 10–12 s | 0.74 | 0.58 | 0.47 | 0.39 | 0.35 | 0.31 | 548 |

- **Likely too high near Sagres.** The Sagres cell is 1.2 km from land and 65° inside the shadow at 320°, yet the model keeps 0.74 and barely turns the swell. The grid doesn't resolve the headland.
- **Longer period wraps slightly less here.** Our engine assumes the opposite.
- Hours aren't independent: the 2–3 m, 320° case is 242 hours but only about 25 swells.
- Ignore >12 s at 330–340°: other swells contaminate it.

## Random-wave diffraction

Height ratio by angle inside the shadow. **We computed this** from Goda's 1978 equations, 20 wavelengths behind the tip, no reflection. It reproduces his 0.7 on the shadow line.

| Smax | 0° | 15° | 30° | 45° | 60° | 75° | 90° | 105° | 120° |
|---|---|---|---|---|---|---|---|---|---|
| 10 (wind sea) | 0.71 | 0.58 | 0.45 | 0.33 | 0.23 | 0.16 | 0.12 | 0.08 | 0.06 |
| 25 (younger swell) | 0.70 | 0.50 | 0.32 | 0.20 | 0.12 | 0.08 | 0.05 | 0.04 | 0.03 |
| 75 (old swell) | 0.69 | 0.37 | 0.17 | 0.09 | 0.05 | 0.04 | 0.03 | 0.02 | 0.02 |

Distance, and so period, hardly matters beyond 10 wavelengths; spread does. At 320° Beliche is 67° inside the shadow, Zavial 93°, Mareta 107°.

## Fix the engine

1. **Shelter is counted twice.** Mareta, Zavial and Meia Praia start from cells already cut to 0.75, 0.60 and 0.39, then get a local factor of 0.00–0.01 at 320°, 14 s.
2. Use offshore height × the working table for these beaches.
3. Let diary sightings replace it. One Mareta face height on a 320° day beats anything here.

## Beach behaviour

- **Arrifana:** strong rip cells once breakers pass 3.5 m. Storm megarips can last months.
- **Monte Clérigo, Amoreira:** rip cells above 2 m (Loureiro 2012a).
- **Salema, Boca do Rio, Cabanas Velhas:** thin sand over cobbles or rock, moderate to steep. Spring tides reach about 3.5 m (Loureiro 2012b).

## Not found

- No instrument data for Amado, Bordeira, Vale Figueiras, Martinhal, Luz, Porto de Mós, Meia Praia, Alvor or Rocha.
- No port study or ONDATLAS values for this coast. A [2016 atlas talk](https://www.hidrografico.pt/documents/2535/Diapositiva_1.pdf) only says the south Algarve is among Portugal's lowest for wave power.
- Blocked: Loureiro's thesis and other Algarve University papers.
