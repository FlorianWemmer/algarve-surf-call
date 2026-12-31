"""Builds side by side: the numbers that answer the departures of the first wave check, per case.

    python3 research/lab/wavecheck/compare.py <label>=<workdir> [<label>=<workdir> ...]

Each workdir holds the summary.json of analyse.py (run_all.sh writes it).
"""
import json, sys

ROWS = [
    ("face: biggest set wave before it throws / forecast face", lambda c: c["face"].get("top_pre_over_forecast")),
    ("face: biggest set wave before it throws / set plan (face x group)", lambda c: c["face"].get("top_pre_over_plan")),
    ("face: one set's waves before they throw / set plan", lambda c: c["face"].get("set_waves_pre_over_plan")),
    ("face: biggest set wave, max incl. the throw / scene target", lambda c: c["face"]["top_wave"]["ratio_to_intended"]),
    ("#1 face at mid-height while the lip flies, deg", lambda c: c["lip"].get("face_deg_max_t0_1.3")),
    ("#1 steepest 0.2 m of face at the height peak, deg", lambda c: c["build"]["steepest_2s_before"]),
    ("#1 air under the lip, H^2", lambda c: c["lip"].get("tube_area_H2")),
    ("#1 air: box w/h, ellipse ratio", lambda c: None if c["lip"].get("tube_box_ratio") is None else f'{c["lip"]["tube_box_ratio"]}, {c["lip"]["tube_ellipse_ratio"]}'),
    ("#1 tip lands ahead, H", lambda c: c["lip"].get("tip_landing_ahead_H")),
    ("#1 lip thickness root / median, H", lambda c: None if c["lip"].get("sheet_root_thick_over_H") is None else f'{c["lip"]["sheet_root_thick_over_H"]} / {c["lip"]["sheet_median_thick_over_H"]}'),
    ("#2 waves under half the face (forecast -> rendered)", lambda c: "%s -> %s" % tuple(c["rhythm"]["share_below_half_face"])),
    ("#2 lowest wave / face", lambda c: c["rhythm"]["lowest_wave_over_face"]),
    ("#2 waves per plan cycle: crests / zero crossings", lambda c: "%s / %s" % tuple(c["rhythm"]["zero_crossings_per_cycle"])),
    ("#2 mean wave interval s (forecast -> rendered)", lambda c: "%s -> %s" % tuple(c["rhythm"]["mean_wave_interval_s"])),
    ("#2 smaller waves every s (forecast -> rendered)", lambda c: "%s -> %s" % tuple(c["rhythm"]["small_every_s"])),
    ("#2 smaller wave face m (forecast -> rendered)", lambda c: "%s -> %s" % tuple(c["rhythm"]["small_face"])),
    ("#2 sets every min (forecast -> rendered)", lambda c: "%s -> %s" % tuple(c["rhythm"]["set_every_min"])),
    ("#2 waves per set (forecast -> rendered)", lambda c: "%s -> %s" % tuple(c["rhythm"]["waves_per_set"])),
    ("#2 sets found per plan cycle (planned 10)", lambda c: c["rhythm"]["sets_per_cycle"]),
    ("#3 white water after the height peak, m / s", lambda c: f'{c["break"]["white_lag_m"]} / {c["break"]["white_lag_s"]}'),
    ("#3 face at white onset / peak", lambda c: c["break"]["face_at_white_onset_over_max"]),
    ("#4 bore down to half, m", lambda c: c["bore"]["half_at_m"]),
    ("#4 bore down to half, local wavelengths", lambda c: c["bore"]["half_in_L"]),
    ("#4 bore H/h at +20 / +40 m", lambda c: f'{c["bore"]["rows_H_over_Hmax_and_H_over_h"][1][2]} / {c["bore"]["rows_H_over_Hmax_and_H_over_h"][2][2]}'),
    ("#5 throw (scene pitching)", lambda c: c["lip"]["pitching"]),
    ("peel: separate starts per 120 m", lambda c: c.get("peel", {}).get("separate_starts")),
    ("peel: share breaking within 1 s", lambda c: c.get("peel", {}).get("share_within_1s")),
    ("peel: angle deg (median local speed m/s)", lambda c: f'{c["peel"]["peel_angle_deg"]} ({c["peel"]["median_speed_ms"]})' if c.get("peel") else None),
    ("height peak: H/h", lambda c: c["break"]["H_over_h"]),
]


def main(args):
    builds = [(a.split("=", 1)[0], {c["case"]: c for c in json.load(open(a.split("=", 1)[1] + "/summary.json"))}) for a in args]
    cases = list(builds[0][1])
    out = {}
    for case in cases:
        print("\n## " + case)
        print("| | " + " | ".join(b for b, _ in builds) + " |")
        print("|---|" + "---|" * len(builds))
        for name, f in ROWS:
            vals = []
            for _, s in builds:
                try:
                    v = f(s[case]) if case in s else "not measured"
                except (KeyError, TypeError, IndexError):
                    v = None
                vals.append("–" if v is None else str(v))
                out.setdefault(case, {}).setdefault(name, []).append(vals[-1])
            print(f"| {name} | " + " | ".join(vals) + " |")
    return out


if __name__ == "__main__":
    main(sys.argv[1:])
