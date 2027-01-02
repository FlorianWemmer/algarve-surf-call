# Open faults in the 3D scene at the freeze (flos-main-orchestrator, 2 Jan 2027, 02:00 UTC, main 4fac1f19)

From the builders' hand-over notes, the realism critic (live build of 1 Jan 17:45), the cinema critic (round 1: the
18:52 film; round 2: main 864d3888 filmed on the Mac) and the real-barrels force (`wave-pictures/` pass on main a6b7f1e9).
The last column names the reference folder in `wave-pictures/` (on main) and the checklist point of its README that
the render still misses. Fixed items are at the end.

**Limits.** The lip's JET fragment stays under 81,920 B of WGSL (nothing checks it), no vertex loop over 63,000 B, heavy programs compile within 400 MB (`research/lab/gpu/compile_check.js`). The render kit's hooks match exact lines of `web/ocean.js`. Judge a change only against main's own frames at the same forecast. The farm needs the branches `claude/gpu-jobs`, `claude/farm-state`, `claude/mac-renders` and `claude/loving-allen-ogemzt`.

**Views and boxes.** Boxes are x0,y0,x1,y1 in the named frame's own pixels.
- Gate views (jobs/0007-ship-r7o-trial-e3a.json on `claude/gpu-jobs`): `phone3` 390x844 at dpr 3 (raw 819x1352),
  `desk` 1440x900, `close` 1280x720. Close Zavial at 15:00 needs zoom `300,320,2,2` on `zavial-point?h=15`.
- Films (deleted from GitHub on 2 January 2027; render them again with the jobs named here; clock 2026-12-31T11:00): `F` = 000-2206 (whole film, phone
  dpr 2, 573x1241); `B` = 000-2210 (rides only, phone 760x1644, desk 1440x900). The barrel with the crater is the
  Zavial ride in `arrifana?film=1`, frames 276-294 (crater) and 300-330 (slabs) up to main 69a43d31; from 77674909 on
  the film finds a ride at Arrifana first, so the crater is at frames 460-470 and the slabs at 480-510 (the critic's
  final pass, job 000-0-1-0140-critic-final on main 61f30cac, 600 frames). It reproduces frame for frame on one build.
- `F2` = Arrifana close at 11:00, zoom 540,312, AT -1/-0.5/0 (the real-barrels force's view).
- Aerial views need `pose=pitch,range` (measurement branches only), e.g. `zavial-point?h=15&pose=1.45,1.6`.
- Line numbers are web/ocean.js on the main named in the item; search for the quoted code, lines move.

## A. Wave shape: profile, peel, shoulder, barrel (web/ocean.js `unfolded()`, `peeling()`, `peelDrive()`, `overturned()`, `receiverAt()`; lip.js for the sheet)

| # | Fault | Where | View, box | Known, tried | State | Bar: `wave-pictures/`, point missed |
|---|---|---|---|---|---|---|
| A1 | **The shoulder beside a barrel is a vertical 0.8 H cliff** by 0.24 tau, a pit (-0.2 H) 0.5-1 H ahead, a +0.21 H hump at 1.5 H; the early face is 7-25 deg where reality is 45 deg at -0.74 T, 60 at -0.35 T, 75 at -0.145 T | `overturned()` turns a section over in the last .15-.4 of its age (`overturnFoot.rise` .4); the approach profile P is gated by `activeRoller`, so the face stays the shoaled swell until 0.13 s before the lip leaves | F2 lab cuts at x -6/0/+6; critic 280-290 crater box (90,580,215,645), (160,530,360,665) | cav2 (74bd6345) removed the early carve: dark crater pixels 5526 -> 2963 (280), 6050 -> 2791 (290). gpu/shoulder-rise-main ed4b385b (rise .4 -> 1): crater dark share -25..-55 %, gate clean. gpu/early-g cea5e3eb / early-g-main 63b4bd76 (gather lift): mean error against R2 38.9 -> 18.0 deg. Shoulder ease (e3d2e5c3) withdrawn: it flattens. Next: a local `formed = developed*lip` for approach, width and n Root seen by the critic: the sheet's end (lip.js flies from edge.w>=.05, from the full nose) and the fold's end (ocean.js smoothstep(.25,.75,j.w)) sit metres apart. With rise 1 and the early gather, mean |error| against R2 13.8 deg; still 38-50 deg at -.55..-.35 T where R2 wants 50-60 (gpu/early-gd-main is the next trial). | **not fixed** (critic, main 61f30cac: frames 460-470, rim box (83,565,392,598), inside L* 33 against a face of 38, as on 073c64a1). a3fcfdeb (rise .4 -> 1, after the critic's pass): crater box dark share .41/.51/.43/.38 -> .31/.23/.24/.31 at frames 280-290; the foot and trough still read as a line. gpu/early-g-main NOT on main: after translation it failed the loop budget (`vertex: 73 K in one loop`, engine/ocean_check.js ~1889); next: compute toLip/early once outside the loop or read it from the wave maps, translate, check | 1-lip-and-barrel: the face under a pitching lip concave and near vertical at mid-height, steepening over 1.3 H |
| A2 | **The tube is a slit**: 0.013-0.052 H2 against 0.25-0.40 H2; no eye to see from the shoulder | the curtain between root and tip hangs close to the face (lip.js path); the face under it stays vertical until landing | F2 lab cuts | gpu/tube-open 15d12ba9 (wall leans back .25/.40 H): only +4..+24 %. Needs the curtain to leave the root outward and stand 0.6-0.9 H off the face (lip.js) | open | 1-lip-and-barrel: dark cavity under the lip |
| A3 | **The curtain's leading end is square** (and mirrored): lip pixels hang ~0.55 H to within 0.2-0.35 H of the end (reality <= 0.1 H) | the sheet's own end (part IDs with the sea hidden); drawn at the crest's full thickness whatever the taper (`n.thick=depthOf(row,Hw)`); tips fall the full face in front of the cliff of A1 | F2 AT -1/-.5/0, the pane's shoulder end | gpu/lip-arc a2d7bed5, lip-arc2 1be5d46e, lip-arc-cav 626f5869: gate clean, no visible change. Next: look at what the sheet draws before its launch (hood, rows with state < .5) at a section's leading columns; retry arc once A1 slopes | open | 1-lip-and-barrel: the lip a sheet, thin at its tip |
| A4 | **The face beside the pane's end glows ~15 L* brighter than the curtain** (reality: the curtain 3-10 L* brighter) | the sea's light through its thin upright top next to the pane (near `float wall=wallSlope*...`) | F2, band 0.2-0.3 H under the crest | Colour alone can't close it (lip-colour-m keeps luminance): needs the geometry of A1 | open | 4-light-and-transparency: translucency only where the water is thin and lit; the base stays dark |
| A5 | **Sections close out on close-out days**: 10-14 deg peel angle where 30-60 is surfable; Beliche from above ~18 deg | `settled` (fixed by peel-c, 98b5bd07); `barField()`: beyond (12 + bars.lead)/slope of a peak the break goes at once, 12 m past the bank | F beliche 110-170 from above; wavecheck 000-0-2231 | gpu/peel-sections ea25bff7 (each section peels from its top; the hour's close-out share shuts at once): median 19 -> 27 deg, gate job 000-2335. Beliche next: soft cap `run' = minor + .3*(run - minor)`; `barMinor` also seats the riders and ocean_check l. ~853/870 pins the table | **Beliche not fixed** (critic: about 100 m of crest white within ~1 s of film, frames 130-150). peel-c on main (98b5bd07) helps the barred beaches (median 19 -> 28 deg); Beliche's peel is set by `barField()`/`bars.minor`. gpu/peel-sections gated, not on main | 2-breaking-and-peel: breaks first at its peak, then runs along the crest; ahead of it the face open and green |
| A6 | Waves broke, stopped, stood up and broke again (Florian) | `sampleProfile()` blended two of the four profile sizes, each breaking at its own place; at Zavial point `blendRollers()` averaged rock columns along the beach | reform harness (75 sizes x 5 columns), Arrifana 11, Amado 16, Tonel 16, Beliche 12, Zavial point 15 | a5c63341: strong second breaks Arrifana 26 -> 0, Amado 38 -> 0, Tonel 34 -> 3; 77674909: Zavial point 30 -> 5. Riders still read the old per-row blend in the JS `waveProfile()` (makeRider, yours): a few metres off for in-between waves | fixed on main; riders' twin open | 2-breaking-and-peel: a wave breaks once along its crest |
| A7 | Dark oblique crease across the face, 6-10 px, travels with the wave; toe near black (L* 15-20; photos 30-35) | where the breaking profile switches on (`lip`=smoothstep(seam), peelDrive seam); a residual ridge where `developed` jumps .3-.6 within one far vertex row | B desk zavial-beach-t37 200, (1010,445)-(1100,480), toe (300,570)-(300,670); seq3 arrifana (160,771)-(356,718) | 69a43d31 softened the Arrifana crease. Real fix: finer far rows, or the age from a smoother field | critic: gone in the films since 69a43d31; the residual ridge in seq3 Arrifana stays | none (a drawing artefact) |
| A8 | No lip on the long Zavial wall (turn 37): hard straight top, white drips down the face | as A1/A3 | B desk t37 200 (860,320,1240,520), drip (1195,535,1205,615) | | recheck | better, not fixed (critic: the face opaque, nothing drips; a curl only at the right end, frames 200-260)
| A9 | The shoulder is a uniform extrusion over 4-6 H (Arrifana, Tonel) | profile along the crest | phone3 Arrifana (0,700,470,1100) | | open | 2-breaking-and-peel |
| A10 | Smaller waves too rare on big west days (5-17 % fewer waves) | mostly wavecheck counting one wave per Tp (sets.py: every .75-.85 Tp) | wavecheck | Next: count zero-crossings, then more short-period energy, checked against small-day chop | open | 2-breaking-and-peel: swell in sets, more lines behind |
| A11 | Stripes on the turned face / curtain, one column apart | throw table or `sunThrough`'s per-column normal (C3) | close Zavial -0.5 (100,290,200,360) | gpu/facets-main f068e1b (B-spline throwRun) does not remove them; parked. s8-main neutral | parked | 4-light-and-transparency |

## B. Lip sheet and its white (web/gpu/lip.js; the JET pass draws it)

| # | Fault | Where | View, box | Known, tried | State | Bar |
|---|---|---|---|---|---|---|
| B1 | **Flat white slabs in the barrel**: the 320 "bag" and saw-tooth foot are LANDED rows held as the tube's front wall for HOLD (1.45 throw times), drawn as flat landed white; the 300 band on the water is the sea's foam; the splash-up (state 3) is flat too | lip.js HOLD, splash-up `whole` (min(whole,.3)), rise .6 H; the JET's `landedMass`/`tornWhite` | F arrifana.film 300 (40,550,355,875); 310/320 (275,525,405,750), (0,950,240,1100); 330 (265,550,395,660); slab at 290 (155,500,185,600) | gpu/lip-curtain b815508e: the curtain whitens only near the landing while the tube stands (the 310 slab becomes a clear sheet). Next: a shorter hold for rows landed high on the face, or shade landed rows as lumpy foam; splash-up should tear into spray | **partly** (critic): lip-curtain on main (28667c6f), the curtain is glassy while the tube stands, but at frame 490 a flat untextured teal plane with straight edges (10,570,170,690: L* 44, C* 13.4, a rider seen through it); the white below ends in staircase edges (75,688,408,760); the flat white bag stays at 500-510 | 3-whitewater-and-foam: lumpy, grey shaded sides; 6-spray: spray and white together |
| B2 | Peel-front end: a vertical dark line (the first flying column seen edge-on); a teal pane (cinema round 1 phone-07) | lip.js SHOW `end`; `throwRun()` decides the first columns | Zavial phone film from -1.2 s, frames 3-9, (330,680)-(490,750) at 819x1352 | gpu/lip-peel2, -b, -c: TP2 worse (3.67 -> 6.23), not for main. Next: the first columns at a peel front throw less | open | 1-lip-and-barrel |
| B3 | White plank when a landed sheet parts on the water | lip-m-part `parted=under>=.9` | desk Arrifana 11:00 (500,335)-(800,420); RD1 1.57 -> 1.88 | the heap now waits for the landing; a roof rule (a5810fd) failed. Next: part only where the heap covers the landing line | open (gpu/lip-m-part) | 3-whitewater-and-foam |
| B4 | Black holes along the lip's torn edge at a low sun | JET `c=max(0,sqrt(eyeGets)-(1-sheetOpacity)*backdrop)` goes to 0 where the real backdrop is darker | cinema round 1 desk-02 (1120,620,1280,760), an aerial shot | gpu/lip-holes 9beccab7 floors the sheet's light (JET +44 B); gate clean; proof job 007dn-holes-proof with lip-holes-pose | gpu/lip-holes waits for its proof job (007dn) | 3-whitewater-and-foam |
| B5 | Phantom see-through teal wall behind the Zavial curl (~0.7 H tall, 25-35 % opaque) | spray veil and/or the clear lip sheet | seq3 Zavial -0.5 (230,680,300,770), +1.0 (245,730,410,798) | not re-measured since the 17:45 build; efdcaea0 made the wave opaque | unverified | 6-spray: the veil glows when backlit, it is not a teal sheet |

## C. Light in and on the lip (JET sections of web/ocean.js)

| # | Fault | Where | View, box | Known, tried | State | Bar |
|---|---|---|---|---|---|---|
| C1 | The lip's top was far too turquoise (Florian) | mostly the sea face's thin top, not the JET sheet: the crest-through tint `behindLight*behindLight*vec3(.6,1.,.55)*waterPassed(...)` and the sun-through `vec3(.22,.35,.30)*forwardSpread` | close Amado -1.5, band x 0-350, y 307-327; 46 gate views | fcb09397 (lip-colour-m): both tints grey at the same luminance; backlit dhue -61 -> -20, side -60 -> -14, front -79 -> -24; with sea-backs (c252f003) about -5. 7/8 of the way to grey would sit in the public backlit picture (not built) | fixed on main | 4-light-and-transparency: against the sun the thin top glows, but as a gradient down the face |
| C2 | The face is too blue under the top (hue ~240, a* -5; photos hue ~200, a* -13), and too grey right under the top | the sea body colour | gate views | sky builder's grey-meas (job 000-2226): the grade costs at most ~1.2 C*; the rest is the water | open | 4-light-and-transparency (relations, not absolute colour) |
| C3 | Parallel stripes on the curtain; Beliche tube-end stripes at 12:00 | theory: edge-on fade `entry`; else `sunThrough`'s per-column normal (feeds `phase`, `bodyWay`) | close Zavial -0.5 (100,290,200,360); Beliche 12:00 (93,615,140,648), (569,594,616,630) | debug gpu/tube-s5m-dbg2 9639df4 (R entry, G facing, B column) came out at the wrong dpr; rerun at dpr 3 or zoomed. If entry is 1 there, smooth sunThrough's normal across columns | open | 4-light-and-transparency |
| C4 | Curtain drips: white streaks 1-3 px wide hang 5-15 px into the teal | the strands' fine octave (`rim*vec2(9.,2.6)`), kept while a cycle spans > 4 px (`strandKept`) | close Zavial -1.5 (75,318,325,348) | try fading that octave by 8-10 px a cycle | open | 1-lip-and-barrel |
| C5 | The flap inside the Arrifana barrel reads +24 L* over the tube wall | the camera sees the sheet's sky-lit top; the wall is the sea's overturned face darkened by `tube.y`/`hidden`, which the JET pass never receives | F arrifana.film 280-295, wall (30,565,130,620) | g1/g3/g4 and gpu/tube-under-a/b/c (underside floors) change nothing or turn it beige. Next: darken the sheet where it lies in the tube's shadow (needs `hidden` in the JET; ~130 B headroom) | open | 1-lip-and-barrel: the lip's underside in shadow |
| C6 | Inside the tube there is no lit back wall (inside minus open face -16..-25 L*; reality -8..+13) | light through the curtain onto the wall is missing | F arrifana.film 282-290, inside (60,565,200,615), face (320,565,450,620) | | open | 1-lip-and-barrel |

## D. Sea surface and colour (web/ocean.js sea fragment)

| # | Fault | Where | View, box | Known, tried | State | Bar |
|---|---|---|---|---|---|---|
| D1 | **Black lines along the wave lines seen from above** (Florian): back band 6-10 L* under the sea, min -12.5 | three view-blind terms: `body *= mix(.74 + .3*n.y + .35*n.z, ...)`; the wall foot `.28*wall*(1.-height0)` (wallSlope reads abs(n.z)); `.35*smoothstep(.05,.6,swellNormal.z)` | from above `zavial-point?h=15&pose=1.45,1.6`, swell line (0,1235)-(405,740) raw | gpu/aerial-lines (d48260e2 on 073c64a1; rebased as gpu/aerial-lines-main bf9c5d95 on f67ec76a): the directional term takes the surface's tilt against the swell, except on a face whose eye ray runs across the wave. From above Zavial -15.5/-9.3 -> -5.6/-1.1; seam gate none worse | fixed on main c252f003 (with sea-backs) | the Porto Covo view from above (5-sand-in-the-wave): the foot 0-10 L* under the sea, no band on the back |
| D2 | Mint ribbons on swell backs (+17.5 L*) | `glow` and the thin-top rim in `body` | F beliche 040 (280,920,1000,1010) | gpu/sea-backs f2d691f6 (+17.5 -> +3.1 L*) | fixed on main c252f003 | 4-light-and-transparency: translucency only where the water is thin |
| D3 | The Beliche film's dark band (17-20 L*) is the foot of a BACKLIT face seen from the front, not D1 | the foot in the wave's sun shadow and under the sky the wall hides (`wallHides` up to .45, about twice the cosine-weighted sky of a 35 deg wall) | F beliche 120, x=100, y 540-720 | with D1: 21.2 -> 24.6 on a sea of 40. Photos put a backlit foot 10-30 L* under the sea: ours is at the dark end. Physical levers: blur the sun shadow in the body; halve wallHides (both move the calibrated beach faces: gate). Candidates gpu/aerial-lines-c6 (foot and wallHides gated by the eye's ray .6-1.4), -c7 (c6 + bed cut), job 000-0053-aerial-foot. Also left: Arrifana 16:30 from straight above, back and face -5.7 L* (low sun, the crest's shadow on the next back) | partly (critic: 14-16 L* under the open sea at Beliche 120, was 21-27; a soft dark line still follows the wave). 4fac1f19 on main after the critic's pass (foot and wallHides by the eye's ray, gate .6-1.4: -15.8..-18.7 -> -13.4..-14.8). Next: the bed cut (`transmission*=1.-smoothstep(-.1,.5,swellNormal.z)*...`) gated by the ray on the front only | 4-light-and-transparency: the base of the face stays dark |
| D4 | Pale razor line along a whole crest | probably the thin-top rim (`rimLight*through*...*height0`) | cinema round 1 desk-00, y 555-580 | sea-backs restricts the rim; recheck after it | open | |
| D5 | Rows of dark dashes and a lime line on Rocha's harbour | shallow-bed sheen or bottomLight over the harbour's data depth | cinema round 1 desk-00 (900,383,1440,470) | not investigated | open | |
| D6 | swellShade's stair-step edges on faces away from a low sun | the coarse shadow map | aerial views | small in L*, visible as steps | open | 4-light-and-transparency |

## E. Where white exists: the foam field (web/gpu/surf.js FOAM; ocean.js `left_`, `fresh`, `cover`)

| # | Fault | Where | View, box | Known, tried | State | Bar |
|---|---|---|---|---|---|---|
| E1 | **Straight white bands along the crest ("boxes") and, from above, a straight hard front** | the field is born white wherever the wave map breaks (`born` ~1 over many metres; surf.js `let birth=born*...` ~366); clumps act only under ~.6 | desk Amado (820,335,1180,365); phone3 Beliche (150,690,420,735); phone3 Tonel tongue (480,700,780,800) = the lip's landed curtain; from above `pose=1.25,1.3` at Rocha 11:00, Beliche 12:00, Zavial 15:00 | One along-crest rhythm for all three passes (formula: `s(x,t)=.5+.26*sin(6.2832*x/22.+.37*t)+.16*sin(6.2832*x/9.3-.61*t+1.7)+.08*sin(6.2832*x/37.+.23*t+4.1)`, factor `mix(1.,.35+.65*smoothstep(.30,.70,s),k)`): heap gpu/foamlook-r2 ff25d5b5 (gate clean), lip landing gpu/lip-rhythm 6092b466 (gate clean, 0 px from above), field birth gpu/field-rhythm (the part that matters from above) | heap on main (28bce55c: BPn foot .98 -> .64; from above the front stays even); field gpu/field-rhythm 680054f4 (Beliche from above share cv .25 -> .41, white -40 %, gate none worse) and lip gpu/lip-rhythm 6092b466 gated, not on main | 3-whitewater-and-foam: never a flat white band; torn, lacy edges |
| E2 | Far-off ruler-even white strokes; breaking along 1000 px at once | beyond the field: `froth=crest.w*roller*max(crest.y,.84*crest.z)` | cinema round 1 desk-04 (110,380,1440,615) | gpu/foam-ids-trial `fc=1`; no gate view reaches that far | open | 2-breaking-and-peel |
| E3 | Landed lobes vanish (T2); white wiped off the rising face (T3) | lip.js `blow` into the field | Amado film (240,660,460,790); T2 dq12 (523,681,555,692) | 9f0a492c (2.5x on 9 cells) is on main; recheck with dq=12 | recheck | 1-lip-and-barrel: white starts where the lip lands |
| E4 | Cut-outs not re-checked: paper sheets, stair-stepped strip, plastic sheet, foil cracks, vertical drips | surf.js thresholds and streaks | round 1 keep/phone-A, phone-02, phone-14, phone-06 (0,900,760,1500), desk-03 (0,400,1440,900) | those cameras were not rendered on the farm | unverified | 3-whitewater-and-foam |
| E5 | **Sand in the wave** is missing | spec in the sand hand-over: depth (`bed`, `depth`), rock (`rockBed`), power (H^2 x period), plunge (`j.w` >= .25), landing (`impactFoam`, `landedMass`), age (`left_.b`); surf.js `foamField.a` is free to carry sand | Arrifana F2 at 11:00: curl a* -6..-8, b* -5 where sandy water is Delta a* +13..+18, Delta b* +20..+25 over the clear water | gpu/sand 4c9b1915 (knob `sd`), job 000-0-1-2315-sand | on main (f88f8e6b: close Amado inside water b* -9.1 -> +4.9; foam on top stays near neutral). Check the curl and lip against the targets | 5-sand-in-the-wave: curl, lip and first white brown or tan, darkest at the landing; clear water behind |

## F. How white looks: heap, lace, landed white (ocean.js `whitewater()` shell, foam material, JET `landedMass`)

| # | Fault | Where | View, box | Known, tried | State | Bar |
|---|---|---|---|---|---|---|
| F1 | Close Amado -1.5: a flat-paint white sheet (slope -1.6 vs -2.6 in photos) | left half the field's fresh white, right half the heap; the heap's thin front has partial alpha over it | close Amado -1.5 (900,420,1280,600) | make the white under the heap lumpy or see-through, or let the heap's thin front hide less (`alpha*=1.-(1.-smoothstep(.12,.50,body))*(.40+.35*gap)`) | open | 3-whitewater-and-foam: lumpy, grey shaded sides |
| F2 | Streaks in the white (streak share heap .36, field .51; photos .05-.28) | not the billows (f1/f2 take off .03); suspects: the lace pattern `frothAt` stretched by the grazing footprint, the field's own texture | close Amado -1.5 | job 000-2227 | open | 3-whitewater-and-foam |
| F3 | Dark, grey, stair-stepped cells 2-4 px on the wall top (turn 37) | the sea shader alone (part IDs); grey froth lit dark, not gaps | `zavial-beach?film=1&ride=1&turn=37`, desk frames 190-240, (860,280,1280,540) | not the lace footprint (g1/g2), not a5 or b4; diagnosis job 000-0-1-0022-foamlook-t37diag | open. Diagnosis (000-0-1-0022): the cells are froth LIT dark, a third the billows, the rest the froth's normal; gpu/foamlook-k1..k3 (billows faded by the footprint) no effect. Next: on walls draw the billows in the face's unfolded coordinates (`unfoldedRest`, `unfoldedX/Y`), or fade `billowed` and the lumps' `rise` by `wall` | 3-whitewater-and-foam |
| F4 | Combed parallel streaks behind the bore from above | lace `threads_` | F praia-da-rocha 130-170 (0,450,573,900) | | open | 3-whitewater-and-foam: patches and lace with holes |
| F5 | Cream or yellow white in films (b* +7, +12.7) | sun term in `daylit()`; or the grade | round 1 phone-05, desk-02 | gate views sit inside the photo range; measure on film frames first | unverified | |
| F6 | One white mass on phone Amado; brushed streaks | lip's torn white (`clumpAt` stretched 1:.45) plus the heap | phone3 Amado (450,600,819,900) | JET bytes | open | 3-whitewater-and-foam |
| F7 | White on the lip's landing a screen-door dither at torn edges with dark camouflage blotches, L* p50 78 (photos ~89) | part IDs (000-0-1-0107): the HEAP draws both, not the lip's JET froth. Smudges: the `deep` pockets (`c*=1.-.50*deep` and their greying, metre scale; L* < 50 on 13 % of the box). Stipple: the outline's partial alpha (`frothEdge`, `spread`) through alpha to coverage at 4 samples | `arrifana?film=1` lead shot, frames 150-160 on main d8d029d4 | gpu/foamlook-c4 (soft clump ramp, see-through cut) no effect. Next: fade `deep` by pixel size against its .5 m, or a softer smoothstep; sharpen the outline's alpha to about a pixel (`(alpha-.5)/fwidth(alpha)+.5`) | open | 3-whitewater-and-foam: lumpy with grey shaded sides, not dithered |

## G. Sky, grade, film light (hourLight, develop in `finish()`/`end()`)

| # | Fault | Where | View, box | Known, tried | State |
|---|---|---|---|---|---|
| G1 | Nose shot black point L* 0.6-1.1 (photos 8-22): the wetsuit near black | develop toe `rich*=1.-(.55+.27*facing)*exp(...)`; wetsuit albedo (makeRider, yours) | Zavial film nose frames 110-170, (100,300,300,590) at 390x844 dpr 1 | cap the toe for `take.close` at facing 0, or lift the albedo; judge on films, not stills | open |
| G2 | A shot's exposure is set by its first picture; if that is mid-fade (the 700 ms fade at a ride's start) the shot keeps a wrong exposure | d8d029d4 | the critic's films, each ride's first shot | not seen yet | watch |
| G3 | White packed flat at L* 78-84 in Amado's chase (16 % of the frame, sd 1.3) | the white point's shoulder (.62 knee, .55 slope) | Amado chase frame 180 | inside the photos' range; if it reads as paint, the shoulder is the lever | watch |

## H. Film framing (web/cinema.js)

| # | Fault | Known | State |
|---|---|---|---|
| H1 | eyes: the horizon tilts up to ~40 deg (95th pct) in hard turns | the roll follows the body lean; k ~.6 of the lean if a steadier horizon is wanted | open |
| H2 | waiting on a phone: 3+ riders in only half the frames | `places()` could give the pack's spread so the camera picks the fuller side | open |
| H3 | shore hovers 34-74 m inside the pack, in the path of rides | name kept (shot list unchanged) | watch |
| H5 | Critic's final pass: the 'waiting' camera swallowed by a passing wave (Arrifana film 320-330, Tonel); the nose camera shows a flat white board polygon (Zavial t1 320-420); Ponta Ruiva 'water' rides on flat water; the eyes shot looks at flat water or foam after the wave | camera builder's lines in web/cinema.js; the flat-water rides are makeRider's | open |
| H4 | The measurement hook `ride=1` (old 05f5e7c3) crashed on a turn with no ride | use fe363848f (gpu/film-meas-main4 or gpu/cinema-film) | tool |

## I. Yours (riders, land), seen by the critics

- Scorpion paddle, legs about 1 m up (round 1 phone-01 (560,770,610,880), desk-01 (790,345,920,560)); no wake or rail
  spray; riders stand on white water as on snow; the wetsuit cuff z-fights the wrist (phone-02 (163,1297,207,1360)).
  Bar: 7-surfers (paddling: legs together and flat; turns: spray leaves the tail).
- Leash a stiff straight black line, 3 m (B desk t1 180 (1050,620,1140,800)).
- Rides that go straight in on unbroken flat water (Ponta Ruiva): makeRider/rideLine.
- `waveProfile()` (JS, used by makeRider) still blends the four profile sizes per row: riders are a few metres off for
  waves between sizes since a5c63341.
- Land: a warm near hill against a blue-grey far hill with a hard seam (round 1 keep/phone-A); pleated aerial photo on
  slopes; houses that look pasted on; Tonel's limestone L* 58.6-60.6 from the sand (photo 46.8).

## Fixed on main since 17:00 (by the critics' numbering)

| Fault | Fixed by |
|---|---|
| Live #4: white with no memory, gone within 2 s | 6b9f5d35 |
| Live #5: the face smooth glass | 39414d8d |
| Live #7: pale, milky, over-saturated sea | 83431eda |
| Live #10: green lamp under Beliche | adc13c8b |
| Live #8: straight crease at Arrifana | 69a43d31 (residual: A7) |
| Live #2: saw-tooth curtain in close views | e2a5f894 |
| Live #1, #6, #9: white water a white solid, cream band, clean-cut landing edges (partly) | e013e1ff, b06ac64b, 5bd31e81, 9ebc4f8b, 12e4e344, 983d4e95, 31f2421b |
| Cinema 1: see-through crest, riders visible through the face | efdcaea0 |
| Cinema 1: riders' reflections as pixel dust | 26918119 |
| Cinema 1 and 2: skies too saturated; grade jumps within a ride | 073c64a1, 9ef7f5f1, d8d029d4 |
| Cinema 1 and 2: framing (eyes, waiting, shore, chase) | 1306ad89 |
| Cinema: a round with no shot froze the picture | 5d91557e |
| Cinema 2: the crater's rim at the breaking point (partly, A1) | 74bd6345 |
| Cinema 2: close-out peel (partly, A5) | 98b5bd07 |
| Florian: waves that break, stop and break again | a5c63341, 77674909 |
| Cinema 2: the curtain an opaque white slab while the tube stands (partly, B1) | 28667c6f |
| Cinema 2: the oblique dark crease (A7) | 69a43d31 |
| Cinema 2: the grade jumping within a ride (sky C* per shot 6/32/21 -> 3/13/9.5) | 9ef7f5f1, d8d029d4 |
| Sand missing in breaking water (E5) | f88f8e6b |
| Heap an even band along the crest (part of E1) | 28bce55c |
| Florian: the lip's top too turquoise (C1) | fcb09397, c252f003 |
| Florian: black lines along the swell from above; teal ribbons on backs (D1, D2) | c252f003 |
| Realism critic: spray needles | 958056d3 |
| Cinema 1: the face smooth glass; more chop on upright faces | 39414d8d, cb14d802 |
