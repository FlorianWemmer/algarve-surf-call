#!/usr/bin/env python3
"""The lab's numbers against lip/targets.md (corrections of 31 Dec 2026, 19:40 UTC).

    python3 targets.py <lab.json> [more lab.json ...]

Lab units: H = the column's formation height (lip.js, the H the throw is scaled by), tau = sqrt(H/g), T = the throw's
time scale (t = 1 where the tip lands). "crest" is the highest water within 1.2 H of the lip's root in the side view,
"root" the crest the sheet leaves from (maps.lip row 0). Impact = the first moment whose sheet tip has landed (state 2).
The targets take H at the vertical face (crest to trough); the lab's H is close to it but not the same, so read the
ratios to 10-20 %.
"""
import json, math, sys

def first(ms, test):
    return next((m for m in ms if test(m)), None)

def report(path):
    d = json.load(open(path))
    if d.get('error'):
        print(f'{path}: {d["error"]}'); return
    c, ms = d['cut'], d['moments']
    H, T = c['H'], c['T']; tau = math.sqrt(H / 9.81)
    rows = []
    add = lambda q, v, t, note='': rows.append((q, v, t, note))
    out = first(ms, lambda m: m.get('tip') and m['tip']['state'] >= 1)
    imp = first(ms, lambda m: m.get('tip') and m['tip']['state'] >= 2)
    vert = first(ms, lambda m: (m.get('face_deg') or 0) >= 90)
    face_max = max((m['face_deg'] for m in ms if m.get('face_deg') is not None), default=None)
    add('face slope, steepest at mid-height', f'{face_max} deg', '90 deg (vertical) before the throw', 'x_v, Erinin p. A35-7')
    add('T in tau', f'{T / tau:.2f}', '', 't = 1 at impact')
    if out:
        add('first moment with the tip flying', f't={out["t"]}  ({out["s"]:+.2f} s)', 'lip out .3-.46 tau after vertical', '')
    if imp:
        # lip.js node states: 0 in the crest, 1 flying, 2 landed, 3 splashing up again (a flying node that meets rising
        # water goes straight to 3). With 3 the tip has already bounced: the impact lies between the moment before and
        # this one, and the last flying tip (the moment before) stands for the impact point.
        k = ms.index(imp); prev = ms[k - 1] if k else None
        geo = prev if imp['tip']['state'] >= 3 and prev and prev.get('tip') else imp
        tip, cr = geo['tip'], geo.get('crest')
        when = f't {prev["t"]} to {imp["t"]}' if geo is prev else f't={imp["t"]}'
        add('impact (first landed or splashing tip)', f'{when}  ({imp["s"]:+.2f} s = {imp["s"] / tau:+.2f} tau from t=0)', 'vertical -> impact 1.49-1.63 tau', '#3')
        if geo is prev: add('impact point taken from', f'the last flying tip, t={prev["t"]}', '', '')
        if cr:
            add('impact ahead of the crest', f'{tip["z"] - cr[0]:.2f} H (of root {tip["z"]:.2f} H)', '0.58-0.77 H (deep), 0.6-0.9 H (tank)', '#1')
            add('impact below the crest', f'{cr[1] - tip["y"]:.2f} H', '0.75-0.9 H on a beach', '#2')
        add('impact height over still water', f'{tip["y"]:.2f} H', 'about still water', '#2')
        closed = first(ms[ms.index(geo):], lambda m: m.get('tube') and m['tube']['closed'] > .5)
        for label, m in (('at impact', geo), ('first closed', closed)):
            if m and m.get('tube'):
                tb = m['tube']; a, b, ang = tb['ellipse']
                add(f'tube area, {label} (t={m["t"]})', f'{tb["area"]:.3f} H^2', '0.25-0.4 H^2', '#9')
                add(f'tube W/L, tilt, {label}', f'{b / a if a else 0:.2f}, {-float(ang):.0f} deg clockwise',
                    'W/L 0.26-0.50, long axis 35-40 deg clockwise', '#10')
    late = [m for m in ms if m.get('white_over_crest') is not None]
    if late:
        m = max(late, key=lambda m: m['white_over_crest'])
        add('white over the crest, highest', f'{m["white_over_crest"]:+.2f} H at t={m["t"]}', '+0.09 H', 'lip/real-lips.md')
    sp = [m for m in ms if m.get('spray_top') is not None and m.get('crest')]
    if sp:
        m = max(sp, key=lambda m: m['spray_top'] - m['crest'][1])
        add('splash top over the crest, highest', f'{m["spray_top"] - m["crest"][1]:+.2f} H at t={m["t"]}',
            'splash highest point of the wave 1.7 tau after impact; may pass the crest', '#11, #13')
    print(f'\n{path}\n  {d.get("spot")} {d.get("when")}: column {c["column"]} x {c["x"]} m, H {H} m, P {c["P"]}, '
          f'throws {c["throws"]}, T {T} s, tau {tau:.3f} s')
    w = max(len(r[0]) for r in rows)
    for q, v, t, n in rows:
        print(f'  {q:<{w}}  {v:<40} target {t}  {n}')

for p in sys.argv[1:]:
    report(p)
