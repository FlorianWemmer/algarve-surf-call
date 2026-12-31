# Breaking-wave realism targets for the WebGPU surf renderer

West Algarve conditions: beach breaks and points, T = 8–18 s, set faces 0.5–3 m. H = trough-to-crest height at breaking (about the surfer's face), h = still-water depth, c = crest speed, ξ = Iribarren number (tan β / √(H0/L0)), L0 = 1.56 T² m. Confidence: **E** = well established (several sources or plain physics), **M** = one good dataset or wide scatter, **U** = derived here or weak evidence. Numbers in brackets point to the sources at the end.

## 1. Build-up before breaking

| Quantity | Target | Conditions | Src | Conf |
|---|---|---|---|---|
| Breaker type vs ξ0 | spilling < 0.5, plunging 0.5–3.3, surging/collapsing > 3.3. At the break point (ξb): 0.4 and 2.0 | plane slopes, regular waves | [1][3] | E |
| ξ0 on this coast | T 12 s, H0 1.5 m: tan β 0.02 → 0.24, 0.05 → 0.61, 0.10 → 1.22. T 16 s, H0 2 m: 0.28 / 0.71 / 1.41 | so a 1:50 sandbar spills, 1:20 plunges, and long swell plunges more | computed | E |
| Breaker index γ = H/h at onset | field, wave by wave: 0.6–0.7 spilling, 0.7–0.8 plunging. Lab, plane slopes: 0.6–0.8 spilling, 0.8–1.2 plunging. γb ≈ 1.06 + 0.14 ln ξb | Duck NC (field); lab | [5][3][4] | E |
| γ vs slope (Galvin) | h_b/H_b = 1.40 − 6.85 tan β (tan β < 0.07), else 0.92 → γ ≈ 0.78 at 1:50, 0.88 at 1:25, 1.09 at 1:14 and steeper | lab plane beaches | [2][9] | M |
| γ over an abrupt bar or reef | H/h over the bar crest 2.0–2.6 (wave shoaled in deeper water then tripped) | Surf Ranch, H ≈ 2.2 m | [11] | M |
| Growth over the last 1–2 wavelengths | Green's law H ∝ h^-¼: +11–24 % over the last wavelength, +20–38 % over the last two (1:50 to 1:20, T 12 s, h_b 2 m). Real crests rise a bit faster right at the end ("peaking") | outside the surf zone | computed, [9] | U |
| Wavelength near breaking | L ≈ T √(gh): 12 s wave in 2 m of water is about 53 m long (225 m offshore) | shallow water | theory | E |
| Front-face slope at onset | linear fit to the upper 80 % of the face: about 22° spilling, about 30° plunging, peaking exactly at onset | 1,600 field breakers | [5] | E |
| Surface rise rate at onset | ∂η/∂t at a fixed point ≥ 0.35–0.65 √(gh) as the front passes. With c ≈ 1.1 √(gh) that is a face slope of 18–30°, consistent with the row above | Boussinesq breaking criterion | [6] | E |
| Crest kinematics at onset | surface speed at the crest / crest speed ≈ 0.85 ± 0.05 at "inception"; visible breaking follows a small fraction of a period later | deep to shallow water | [7] | E |
| Skewness, asymmetry (Ruessink) | Ur = 3H k/(8 (kh)³); B = 0.857 / (1 + exp((−0.471 − log10 Ur)/0.297)); ψ = −90° + 90° tanh(0.815 Ur^−0.672); Sk = B cos ψ, As = B sin ψ. Ur 1: Sk 0.62, As −0.35. Ur 10: Sk 0.23, As −0.82 | fitted to near-bed velocity; surface shape follows the same trend | [8] | M |
| Where the steepening sits | the upper part of the front face just below the crest steepens; the trough ahead lengthens and flattens; the back face stays gentle | all depth-limited breakers | [5][8] | E |
| Time from vertical face to jet impact | 1.5–1.65 √(H/g): 0.48–0.53 s at H 1 m, 0.68–0.75 s at 2 m, 0.83–0.91 s at 3 m | lab plungers scaled by √(H/g); the field jet's fall of about 0.7 H agrees | [10][11] | M |

**Check.** Take a cross-shore side slice through the peak and record η(x, t) at 60 Hz. At the frame where the lip first appears, the slope fitted to the top 80 % of the face should be 20–32°, not 45°+, and H/h should be 0.6–1.0 on a sandy slope. Over the last two wavelengths H should grow by roughly 15–40 %, mostly in the upper face, and the skewness/asymmetry of the time series at a fixed point should approach the Ruessink values (forward-pitched, As near −0.8) before the lip leaves.

## 2. The lip and the tube

| Quantity | Target | Conditions | Src | Conf |
|---|---|---|---|---|
| Jet geometry, lab | from first vertical face to impact: tip falls 0.42–0.50 H and travels 2.4–2.7 H in the ground frame in 0.15–0.17 s | deep-water plungers, H ≈ 0.10 m | [10] | E (lab) |
| Jet trajectory | near-ballistic: tip accelerates downward at 0.75–0.8 g with a slight forward acceleration (≈ 0.1 g) | same | [10] | M |
| Jet tip speed at impact | ≈ 1.4–1.5 × the linear phase speed | same | [10] | M |
| Jet impact angle | the tip velocity points only 22–28° below horizontal (mostly forward, not falling); front face of the jet 65–68° at impact | same | [10] | M |
| Air cavity at impact | area 0.23–0.37 H²; field overturn area grows with steeper local slope | lab; Duck field | [10][12] | M |
| Tube aspect, field | Longuet-Higgins cubic fit: W/L ≈ 0.35 with onshore wind, ≈ 0.50 offshore (length/width 2.0–2.9); example L 2.3 m, W 1.1 m, axis tilted 35° | H ≈ 2.2 m over a bar | [11] | M |
| Tube aspect, theory | potential-flow solution exact at W/L 0.36 (length/width ≈ 2.75) | | [11][13] | E |
| Tube aspect vs bed slope (Mead & Black) | vortex ratio ≈ 0.065 X + 0.821, read here with X = run of the orthogonal gradient 1:X: 1:10 → 1.5, 1:20 → 2.1, 1:30 → 2.8, 1:50 → 4.1. Rounder = more intense. Steeper slope, larger h_b/L and offshore wind make the void rounder | 28 world-class breaks; R² 0.71 | [14][12] | M (reading of X: U) |
| Field fall of the jet | about 1.5 m, about 0.7 H | H ≈ 2.2 m | [11] | M |
| Plunge distance | break point to plunge point 4–8 H_b on lab plane beaches; the free-fall model underestimates it in the field. Field example from vertical face to impact ≈ 1.6 H (over a bar) | | [2][35][11] | M |
| Lip thickness | no field measurement found. It should vary along the crest and in time: knife-thin at the tip, thick at the root, thickest at the peak and on steep sections, thinner toward the shoulder | | — | U |
| Splash-up | 2–3 impact-and-splash cycles; the crest point jumps to each new splash at about 0.20, 0.44 and 0.58 T after impact. The splash front first runs at about the phase speed, then slows. No reliable height ratio found | lab | [10] | M (height: U) |
| Peel speed | V_peel = c / tan α; surfer speed V_s = c / sin α (α = peel angle) | | [14][15] | E |
| Peel angle by skill | beginner ≥ 60–70°, intermediate ≈ 55°, competent 40–50°, top amateur ≈ 30°, pro ≈ 27–29°, under about 25° a closeout | Hutt et al. via reviews | [15] | M |
| Example peel | H_b 1.5 m, c ≈ 4.7 m/s: α 55° → 3.3 m/s peel, 45° → 4.7, 30° → 8.2 m/s | computed | — | U |

**Check.** In the side slice, mark the first vertical-face frame and the impact frame. The tip should drop 0.4–0.7 H, land 1.5–2.7 H ahead of where the face went vertical (ground frame) after about 1.5 √(H/g) on a near-free-fall path, and arrive moving forward at roughly 25° below horizontal. Fit an ellipse to the void at impact: length/width 1.5–3 on reefs and steep banks, up to about 4 on gentle bars, never a perfect circle and never flat. From above, track the break point along the crest and compute α = atan(c / V_peel); a peeling bank should give 30–70°, a closeout nearly 0°.

## 3. White water (bores and foam)

| Quantity | Target | Conditions | Src | Conf |
|---|---|---|---|---|
| Transition zone | from break point to a steady bore over "several" breaking depths; break-to-plunge distance is 22–43 % of the surf-zone width | lab plane slopes | [16] | M |
| Early loss | plunging breakers lose energy about 40 % faster than spilling ones in the first 0.2 wavelengths after onset | field | [5] | M |
| Inner surf zone height | H_rms ≈ 0.42 h; H_s/h ≈ 0.4–0.5 (saturated surf) | field, planar to barred | [17][3] | E |
| Bore decay on a plane beach | dH/dx ≈ γ_s tan β: on 1:30 with γ_s 0.5 a bore loses about 1.7 cm per metre, so a 1 m bore halves in about 30 m. Over a trough behind a bar it can stop breaking and reform | derived from saturation | [17] | U |
| Roller (white front) area | ≈ 0.9 H² | surf-zone models | [18] | M |
| Roller front slope | 20° at breaking onset relaxing to 10°; field roller slopes fit best at 13–19° | | [19][20] | M |
| Bore speed | about √(g(h + H)), i.e. 1.0–1.3 √(gh) (faster for bigger bores) | amplitude dispersion | theory | U |
| Whitecap foam decay | e-folding 0.2–10.4 s per event; area-weighted mean 1.4–4.8 s between periods; surfactants lengthen it | open ocean, lab similar | [21][22] | E |
| Residual surf foam | thin lace survives long enough to drift with the longshore current and is tracked as a current tracer, i.e. tens of seconds to minutes | surf zone | [34] | U |
| Fresh foam albedo | about 0.4 (visible) for active whitecaps; lifetime-averaged "effective" 0.22 (±50 %) | | [26][24][27] | E |
| Foam spectrum | flat 400–555 nm; relative 0.89 at 670 nm and 0.65 at 865 nm, so fresh foam is neutral to faintly cool white | | [27][25] | E |
| Whitecaps beyond the surf | coverage W = 3.84×10⁻⁶ U10^3.41: 0.09 % at 5 m/s, 1 % at 10 m/s, 4 % at 15 m/s; essentially none below about 3.7 m/s | open sea | [23][21] | E |

**Check.** In a top view, keep the bright (albedo > 0.3) band on the front of each bore, about as wide as the roller (area 0.9 H²), and let the foam behind it fall from about 0.4 toward the water's albedo with an e-folding time of 1.5–5 s, leaving a faint lace at a few per cent that drifts and collects in streaks and foam lines (no reliable numbers for lace cell size were found). Bore height measured in the side slice should drop quickly in the first 0.2–0.5 wavelengths after a plunge and then track about 0.4–0.6 × local depth all the way in.

## 4. Spray and mist

| Quantity | Target | Conditions | Src | Conf |
|---|---|---|---|---|
| Spume torn from crests | starts at about U10 ≈ 7 m/s; drops 20 µm to several mm in radius | open sea | [29] | M |
| Offshore spray off the lip | apparent wind at the crest ≈ U_offshore + c (c 4–6 m/s), so a 2–4 m/s offshore breeze already gives the 7 m/s relative wind | derived | [29] | U |
| Wind and breaking | offshore wind: later breaking, shallower water, more plunging, rounder void. Onshore: earlier, spilling, surf zone up to 2× wider | lab, field | [30][11][12] | E |
| Jet-impact splash drops | ≥ 0.1 mm diameter; the size distribution changes slope at 0.8–1.5 mm (stronger breakers larger) | lab plungers | [10b] | M |
| Fall speed of drops | 0.1 mm: 0.27 m/s; 0.5 mm: 2.1 m/s; 1 mm: 4.0 m/s; 2 mm: 6.5 m/s | still air | [31] | E |
| Surf haze | shoreline breaking more than triples near-shore sea-spray aerosol and is driven by swell, not local wind: haze also on calm days with big swell. No usable visibility distances found | 12 coastal observatories | [32] | M |

**Check.** Spray particles should be born only at jet impact, splash-ups and (with offshore wind) the crest top just before and during the throw, never on unbroken faces in calm air. Millimetre drops should fall back within a second; anything that drifts for seconds must be rendered as sub-0.2 mm mist with low opacity, blowing off the back of the wave in offshore wind.

## 5. Light

| Quantity | Target | Conditions | Src | Conf |
|---|---|---|---|---|
| Pure-water absorption (m⁻¹) | 420 nm 0.0045; 450 0.0092; 500 0.020; 550 0.057; 600 0.22; 650 0.34; 700 0.62 | pure water | [28] | E |
| Red/green transmission through a path d | exp(−0.28 d): 0.1 m 0.97 (colourless), 0.5 m 0.87, 1 m 0.75, 2 m 0.57, 3 m 0.43 | | computed | E |
| What looks translucent green | the thin lip (< 0.2 m) is nearly clear and shows what is behind it plus sky reflection; the aqua/green glow comes from 1–3 m paths through the upper crest and face with the sun behind. Pure water alone tints cyan; green needs blue absorption by phytoplankton/CDOM and particle scattering | | [28] | U |
| Fresnel reflectance (n 1.34) | 2 % at normal incidence, 3.5 % at 50°, 6 % at 60°, 13.5 % at 70°, 35 % at 80°, 58 % at 85° | | computed | E |
| Face colour | front-lit faces in clear Atlantic water: deep blue-green water colour under a sky reflection that brightens toward grazing angles; surf-zone sediment adds green-brown tint near shore | | — | U |

**Check.** Render a backlit wave at low sun and sample the lip versus the upper face: the lip should transmit almost white light (only slightly tinted), the 1–3 m section below it should be the saturated aqua, and the ratio of red to green light leaving it should fall with path length as in the table. The face reflection should follow Fresnel: dark at steep viewing angles and sky-bright near grazing.

## 6. Easy to get wrong

| Mistake | What reality does | Src |
|---|---|---|
| Whole crest breaks at once | lip starts at the peak and runs along the crest at c/tan α; even closeouts break progressively over tenths of a second | [14][15] |
| Constant lip thickness and throw | thickness and reach vary along the crest and grow with bed slope and offshore wind; the shoulder spills | [11][12][14] |
| Foam before the lip lands | for plungers, white water starts at impact and splash-up; for spillers, it starts at the crest tip and grows down the face | [10][5] |
| Face too steep too early | the fitted face reaches only 22–30° at onset; only the very top goes vertical | [5] |
| Jet falling straight down | it lands moving forward, 22–28° below horizontal, faster than the wave | [10] |
| Foam that never fades or fades evenly | bright band on the bore, e-folding 1.5–5 s behind it, patchy lace left behind | [21][34] |
| Uniform sets | sets every 5–10 min (about 9 min for swell over 14 s), 2–4 waves per set, about 10 % of waves above H_s, waits between sets scattering 0.2–2× the mean | [33] |
| Same breaking depth for every wave | γ varies wave by wave (0.6–1.2) and the biggest sets break further out | [3][5] |
| No wavelength shortening | crests bunch up near shore (L ∝ √h) and slow to about √(gh) | theory |

## Sources

1. Battjes, J.A. (1974) Surf similarity. Proc. 14th ICCE, 466–480. https://doi.org/10.9753/icce.v14.26
2. Galvin, C.J. (1969) Breaker travel and choice of design wave height. J. Waterways Harbors Div. 95(2), 175–200. https://ascelibrary.com/doi/10.1061/JWHEAU.0000631
3. Bosboom, J., Stive, M.J.F. Coastal Dynamics, §5.2.5 Wave breaking. https://geo.libretexts.org/Bookshelves/Oceanography/Coastal_Dynamics_(Bosboom_and_Stive)/05%3A_Coastal_hydrodynamics/5.02%3A_Wave_transformation/5.2.5%3A_Wave_breaking
4. Coastal Wiki, Breaker index (Battjes 1974; Goda 2010). https://www.coastalwiki.org/wiki/Breaker_index
5. Carini, R.J., Chickadel, C.C., Jessup, A.T. (2021) Surf zone waves at the onset of breaking: 2. Predicting breaking and breaker type. JGR Oceans 126, e2020JC016935. https://doi.org/10.1029/2020JC016935 ; Carini (2019) PhD thesis, Univ. Washington. https://digital.lib.washington.edu/researchworks/handle/1773/43651
6. Kennedy, A.B., Chen, Q., Kirby, J.T., Dalrymple, R.A. (2000) Boussinesq modeling of wave transformation, breaking, and runup. I: 1D. J. Waterway Port Coastal Ocean Eng. 126(1), 39–47 (thresholds as summarised in https://arxiv.org/abs/1912.01905)
7. Barthelemy, X. et al. (2018) On a unified breaking onset threshold for gravity waves in deep and intermediate depth water. J. Fluid Mech. 841. https://www.cambridge.org/core/product/63A8E661999DEC94EB3B7BADC729DB0F ; Derakhti, M. et al. (2020) A unified breaking onset criterion for surface gravity water waves in arbitrary depth. JGR Oceans. https://arxiv.org/abs/1911.06896
8. Ruessink, B.G., Ramaekers, G., van Rijn, L.C. (2012) On the parameterization of the free-stream non-linear wave orbital motion in nearshore morphodynamic models. Coastal Eng. 65, 56–63. https://doi.org/10.1016/j.coastaleng.2012.03.006 (formula as given in https://en.wikipedia.org/wiki/Wave_nonlinearity)
9. Balsillie, J.H. (1983) The transformation of the wave height during shore-breaking: the alpha wave peaking process. Florida DNR. https://www.govinfo.gov/content/pkg/CZIC-gb459-f56b-no-83-4/html/CZIC-gb459-f56b-no-83-4.htm ; Balsillie (1983) On the determination of when waves break in shallow water. https://govinfo.gov/content/pkg/CZIC-gb459-f56b-no-83-3/html/CZIC-gb459-f56b-no-83-3.htm
10. Erinin, M.A., Liu, X., Wang, S.D., Duncan, J.H. (2023) Plunging breakers. Part 1. Analysis of an ensemble of wave profiles. J. Fluid Mech. 967, A35 (table 2). https://doi.org/10.1017/jfm.2023.379 — 10b: Part 2. Droplet generation, A36. https://arxiv.org/abs/2210.01923
11. Feddersen, F. et al. (2023) Cross-shore wind-induced changes to field-scale overturning wave shape. J. Fluid Mech. https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/crossshore-windinduced-changes-to-fieldscale-overturning-wave-shape/4236FD21F9A9EA5AFCF6ED8966B93596
12. O'Dea, A., Brodie, K., Elgar, S. (2021) Field observations of the evolution of plunging-wave shapes. Geophys. Res. Lett. 48, e2021GL093664. https://doi.org/10.1029/2021GL093664
13. Longuet-Higgins, M.S. (1982) Parametric solutions for breaking waves. J. Fluid Mech. 121, 403–424. https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/parametric-solutions-for-breaking-waves/6513918A73FA0255C3D51BA2CCDF8DBB
14. Mead, S.T., Black, K.P. (2001) Predicting the breaking intensity of surfing waves. J. Coastal Res. SI 29, 51–65; equation and peel definitions as reviewed in Scarfe, B.E. et al. (2003) The science of surfing waves and surfing breaks: a review. Scripps Inst. Oceanogr. Tech. Report. https://escholarship.org/uc/item/6h72j1fz
15. Hutt, J.A., Black, K.P., Mead, S.T. (2001) Classification of surf breaks in relation to surfing skill. J. Coastal Res. SI 29, 66–81. https://www.jstor.org/stable/25736206 ; values as tabulated from Scarfe et al. (2009) J. Coastal Res. 25(3), https://doi.org/10.2112/07-0958.1 and in https://en.wikipedia.org/wiki/Surfing
16. Svendsen, I.A., Madsen, P.A., Hansen, J.B. (1978) Wave characteristics in the surf zone, Proc. 16th ICCE; Svendsen (1984); as summarised in: Toward a simple model of the wave breaking transition region in surf zones. https://icce-ojs-tamu.tdl.org/icce/article/view/4073
17. Thornton, E.B., Guza, R.T. (1982) Energy saturation and phase speeds measured on a natural beach. J. Geophys. Res. 87(C12), 9499–9508. https://doi.org/10.1029/JC087iC12p09499
18. Svendsen, I.A. (1984) Wave heights and set-up in a surf zone. Coastal Eng. 8; roller area as used in Dally, W.R., Brown, C.A. (1995) JGR. https://data-ww3.ifremer.fr/BIB/Dally_Brown_JGR1995.pdf
19. Schäffer, H.A., Madsen, P.A., Deigaard, R. (1993) A Boussinesq model for waves breaking in shallow water. Coastal Eng. 20, 185–202 (roller angles 20° → 10°, as reported in ICCE papers using it, e.g. https://icce-ojs-tamu.tdl.org/icce/index.php/icce/article/download/5296/4974)
20. Haller, M.C., Catalán, P.A. (2009) Remote sensing of wave roller lengths in the laboratory. J. Geophys. Res. 114. https://data-ww3.ifremer.fr/BIB/Haller_Cataln_JGR2009.pdf
21. Callaghan, A.H., Deane, G.B., Stokes, M.D., Ward, B. (2012) Observed variation in the decay time of oceanic whitecap foam. J. Geophys. Res. 117. https://researchrepository.universityofgalway.ie/entities/publication/230938c3-2c05-4d54-a861-20563696543b ; Callaghan, A.H. et al. (2008) GRL (3.7 m/s threshold). https://data-ww3.ifremer.fr/BIB/Callaghan_etal_GRL2008.pdf
22. Callaghan, A.H. et al. (2024) A comparison of laboratory and field measurements of whitecap foam evolution from breaking waves. JGR Oceans. https://spiral.imperial.ac.uk/handle/10044/1/109083
23. Monahan, E.C., O'Muircheartaigh, I. (1980) Optimal power-law description of oceanic whitecap coverage dependence on wind speed. J. Phys. Oceanogr. 10, 2094–2099. https://researchrepository.universityofgalway.ie/entities/publication/955c2fc7-e4f6-4a44-ab15-7e7073732378
24. Koepke, P. (1984) Effective reflectance of oceanic whitecaps. Appl. Opt. 23(11), 1816–1824. https://doi.org/10.1364/AO.23.001816
25. Frouin, R., Schwindling, M., Deschamps, P.-Y. (1996) Spectral reflectance of sea foam in the visible and near-infrared. J. Geophys. Res. 101(C6), 14361–14371. https://doi.org/10.1029/96JC00629
26. Dierssen, H.M. (2019) Hyperspectral measurements, parameterizations, and atmospheric correction of whitecaps and foam from visible to shortwave infrared. Front. Earth Sci. 7:14. https://www.frontiersin.org/articles/10.3389/feart.2019.00014
27. Mobley, C. et al., Ocean Optics Web Book: Whitecaps. https://oceanopticsbook.info/view/atmospheric-correction/level-2/whitecaps
28. Pope, R.M., Fry, E.S. (1997) Absorption spectrum (380–700 nm) of pure water. II. Integrating cavity measurements. Appl. Opt. 36, 8710–8723. Data: https://omlc.org/spectra/water/abs/pope97.html
29. Richter, D.H., Veron, F. (2016) Ocean spray: an outsized influence on weather and climate. Physics Today 69(11). https://physicstoday.aip.org/features/ocean-spray-an-outsized-influence-on-weather-and-climate
30. Douglass, S.L. (1990) Influence of wind on breaking waves. J. Waterway Port Coastal Ocean Eng. 116(6), 651–663. https://ascelibrary.com/doi/10.1061/%28ASCE%290733-950X%281990%29116%3A6%28651%29 ; ICCE companion: https://icce-ojs-tamu.tdl.org/icce/article/view/4253
31. Gunn, R., Kinzer, G.D. (1949) The terminal velocity of fall for water droplets in stagnant air. J. Meteorol. 6, 243–248. https://doi.org/10.1175/1520-0469(1949)006%3C0243:TTVOFF%3E2.0.CO;2
32. Zhou, S. et al. (2025) Shoreline wave breaking strongly enhances the coastal sea spray aerosol population. Science Advances. https://doi.org/10.1126/sciadv.adw0343
33. Project note `research/sets.md` (12 CDIP buoys, 601,451 waves) and UHSLC, Why surf varies. https://uhslc.soest.hawaii.edu/outreach/vary/why_surf_varies.html
34. Chickadel, C.C., Holman, R.A., Freilich, M.H. (2003) An optical technique for the measurement of longshore currents. J. Geophys. Res. 108. https://data-ww3.ifremer.fr/BIB/Chickadel_etal_JGR2003.pdf
35. Field study of plunging breakers filmed at Virginia Beach (116 waves), comparing plunge distance with Galvin's free-fall model. Proc. ICCE. https://icce-ojs-tamu.tdl.org/icce/article/download/3282/2946/13988
