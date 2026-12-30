# Currents: how strong, which way, where out

`engine/currents.py` gives push along the beach, outward flow, place, word and a sentence per beach and hour, from published formulas. **The level in m/s is good to about a factor of 1.5; no current has been measured at any of these 26 beaches.**

## The rule
1. **Along the beach:** waves arriving at an angle, 1.17 √(g·H) sin·cos at breaking [1, 2], plus 3% of the wind.
2. **Out:** the strongest of three.
   - *Gap in the bank:* water piles up behind the bank and drains through the gap [3].
   - *Headland:* the current along the beach is turned out to sea where a headland reaches past the surf [4, 5].
   - *Sheltered end:* water runs from big waves to small ones, as mapped at Arrifana [6].
3. **Small bay, big surf:** the whole bay drains through one or two rips [6].
4. **Tide:** gap rips peak around low and run 20-45% stronger on the ebb [7]. Above about 3 m, high tide helps little [5, 8].
5. **After big sets:** headland rips swing to 2-3 times their mean for minutes [4]. We show twice.

**Words** (person on a board, since 30 Dec 2026): weak under 0.5 m/s, noticeable to 0.9, strong to 1.3, dangerous above. A gap you can leave sideways, the way surfers get out, is at most "noticeable", from 0.64. With breakers over 2.5 m never "weak", and "strong" when the outflow reaches 0.9. Seven rested recreational surfers raced 400 m at 0.9 m/s [9]; 1.3 nobody holds. **I found no measurement of tired surfers: 0.5 is an assumption.**

Before 30 Dec 2026 the words were one step louder (weak under 0.2, noticeable to 0.5, strong to 0.9, dangerous above), and 64% of all daylight hours at the 26 beaches read "strong" or "dangerous". On 31 Dec to 3 Jan 10 to 17 beaches a day were red, Praia da Rocha at 0.9 m among them, while the group surfed Arrifana at 2 m all day and loved it. Florian, 30 Dec: "It's not that bad and also it's not a reason to flag everything as unsurfable." Now "dangerous" is left at Telheiro, Arrifana point and Carrapateira left on the big days, at 2 to 5 m. Nothing in m/s changed:
- Somebody learning still stops at 0.5 m/s (now "noticeable", `currents.LEARN`), and reads it one word louder on the page.
- The cut for intermediates is the same per m/s (`model.PULL`).
- The 1,248 stored values did not move.

`swim` is New Zealand's rip index for people without a board: 98% of 8,911 rescues came at level 2 or higher, but so did 92% of all hours [10].

## Measured or modelled
| | Measured | Ours |
|---|---|---|
| Duck, 0.9 m waves, 1 m gap [11] | 0.50 | 0.66 |
| Biscarrosse, under 1 m, low to mid tide [8] | up to 0.8 | 0.61 |
| Anglet headland, 3.5 m, 800 m out [5] | 0.5 low, 0.3 high tide | 0.73 in the surf (20° assumed) |
| Arrifana, north/south wave height, swell from 300° (their wave model) [6] | 0.50 | 0.50 |

The first two set our one fitted constant (0.7), so they are not a test. Arrifana is one, but their ratio hardly changes with direction and ours does.

## Against reports
- **Dated remarks:** 459 posts of two local surf blogs, the group's notes and one rescue give 13 beach-days with hard water (one with an unclear beach) and 6 with an easy paddle. Chance of ranking a hard one above an easy one: push along the beach 0.77, strongest flow 0.69, wave size alone 0.65, **the hand-made value 0.83**. The error is about ±0.2, so none is proven better.
- **Group, 28 December:** Tonel -0.8 along, 1.1 out, "dangerous". Telheiro -1.5, "dangerous". Both fit.
- **Rescue, Tonel, 14 February 2022, 14:30** [12]: surfer carried 1.8 km out. Model: 1.1 m/s, "strong", but higher than only 63% of winter hours there. It flags the beach, not the day.
- **No wave data on file:** Tonel [October 2007](https://www.rte.ie/news/2007/1023/95047-portugal) (four dead), Castelejo 23 August 2020 (six swept out, one dead [13]), Bordeira 19 May 2022 (one dead, one missing [14]). At Rocha on 7 July 2013 the stored bay waves are zero, so the model says "weak" on a day with rescues there and near Vau. **A blind spot: easterly sea with missing data.**
- **Hand-made values:** rank correlation 0.77 at faces of 0.8-2.5 m; 0.56 without the satellite gaps.
- **Where it goes out, 24 and 26 December:** blind 17 of 32 right; always saying "middle" gets 16. **The formulas cannot place rips.** So `where` uses the places seen by satellite; the resulting 30 of 32 is a fit, not a test.
- **Direction:** Vale Figueiras mostly runs south, as reported in August 2016. Guides say Bordeira pulls north; the model says south in 70% of hours. Unresolved.

## Strongest
Median with faces over 2 m, m/s:

| Beach | Along | Out |
|---|---|---|
| Arrifana point | 1.5 | 1.2 |
| Carrapateira left | 1.3 | 1.1 |
| Telheiro | 1.2 | 1.1 |
| Porto de Mós | 1.3 | 1.1 |
| Ingrina | 0.8 | 1.1 |
| Tonel | 0.7 | 1.0 |

Worst on the last of the falling tide. At 0.8-2.5 m the word is "strong" 95% of the time at Tonel: compare the m/s.

## In the score
- **Advanced:** the larger of the hand-made and the predicted value. Replacing it outright raised Tonel on 29 December from 3.3 to 5.8, against the group's own experience.
- **Beginner:** x0.6 at rip index 4, 0 at 5.
- **Expert:** less from 1.1 m/s along the beach. The size of both cuts is our judgement.

| `bench.py 2012-01-01 2025-06-30` | rank | top5 | missed |
|---|---|---|---|
| before | 0.248 | 0.497 | 0.282 |
| after | 0.245 | 0.503 | 0.288 |

Within noise (rank -0.003, 95% -0.008 to +0.003). The reason to use it is safety.

## Uncertain
- Gaps are those of 26 December. After a storm update `GAPS` and `PLACE`.
- Bank depth is assumed (3 m west, 2 m elsewhere).
- Tidal streams off the capes: no figures found, not included.
- Read only as abstract or quoted elsewhere: 2, 7, 8 and Scott 2016. Several archives refused access.

## Sources
1 [Coastal Engineering Manual](https://coastalengineeringmanual.tpub.com/Part-II-Chap4/Part-II-Chap40025.htm) · 2 Komar 1979 · 3 [Castelle 2025](https://nhess.copernicus.org/articles/25/2379/2025/) · 4 [Mouragues 2021](https://www.mdpi.com/2077-1312/9/11/1161), with Scott 2016 · 5 [Sous 2020](https://www.mdpi.com/2077-1312/8/7/534) · 6 [Loureiro 2012](https://storre.stir.ac.uk/retrieve/5dabbe25-fa94-4aa0-aa9f-89142648129d/Loureiro_etal_2012a_PostPrintAuthorVersion.pdf) · 7 Bruneau 2014 · 8 [Bruneau 2009](https://bibbase.org/network/publication/bruneau-castelle-bonneton-pedreros-almar-bonneton-bretel-parisot-etal-fieldobservationsofanevolvingripcurrentonamesomacrotidalwelldevelopedinnerbarandripmorphology) · 9 [Paddling study](https://pmc.ncbi.nlm.nih.gov/articles/PMC6915460) · 10 [Stokes 2026, preprint](https://egusphere.copernicus.org/preprints/2026/egusphere-2026-3638/) · 11 [Christensen 2024](https://doi.org/10.1029/2023JF007389) · 12 [Marafado](https://www.algarvemarafado.com/2022/02/15/resgate-de-surfista-em-dificuldades/) · 13 [DN](https://www.dn.pt/pais/queda-num-agueiro-em-praia-do-algarve-faz-um-morto-e-um-ferido-12546813.html) · 14 [Notícias ao Minuto](https://www.noticiasaominuto.com/pais/2000089/homem-morre-afogado-em-praia-de-aljezur)
