"""Does model.shape() agree with what people wrote?  python3 engine/shape_check.py

research/shape_labels.json: peel / mixed / close, read from the words in past_observations.json before shape() was written.
Prints a confusion table and, per class, the average shape. Points and reefs are left out: shape() does not judge them.
"""
import json, os, statistics as st, sys

os.environ["SURF_DEFAULT_TASTE"] = "1"
import backtest, model

WORDS = {"peel": "open", "mixed": "some close-outs", "close": "closing out"}


def main(size="said", sure=None, show=False):
    """size: 'said' = our own face for that hour, 'seen' = the face people reported (tests the rule without our size error)"""
    labels = json.loads((backtest.ROOT / "research/shape_labels.json").read_text(encoding="utf-8"))
    recs = json.loads((backtest.ROOT / "research/past_observations.json").read_text(encoding="utf-8"))
    spots = {s["id"]: s for s in model.load_spots()}
    views = json.loads((backtest.ROOT / "data/geo/exposure.json").read_text(encoding="utf-8"))
    runs, out = {}, []
    for o in labels:
        s = spots[o["spot"]]
        if not s.get("closes") or o.get("kind") == "point" or (sure and o["sure"] != sure):
            continue
        if o["date"] not in backtest.stored() and not (backtest.CACHE / f"{o['date']}.json").exists():
            continue
        raw = backtest.day(o["date"])
        run = runs.setdefault(o["date"], model.run(raw))
        hs = [h for h in backtest.hours(o.get("time")) if h < 24]
        rows = [run["hours"][s["id"]][h] for h in hs]
        seen = recs[o["n"]].get("face_m_est") if recs[o["n"]]["spot"].split("-")[0] == s["id"].split("-")[0] else None
        if size == "seen" and not seen:
            continue
        xs = []
        for h, r in zip(hs, rows):
            parts, _ = model.arriving(s, raw, run["offshore"], views[s["id"]], h)
            face = seen / backtest.PHOTO if size == "seen" else r["raw_face"]
            xs.append(model.shape(s, {"face": face, "tide": r["tide"], "lines": model.lines(parts, s["facing"])}))
        x = st.mean(xs)
        out.append((o["label"], model.shape_word(x), x, o, st.mean(r["raw_face"] for r in rows), seen, st.mean(r["tide"] for r in rows), min(xs), max(xs)))
    print(f"\n{len(out)} labels, size {size}{', ' + sure + ' only' if sure else ''}")
    print(f"{'people wrote':<14}" + "".join(f"{w:>15}" for w in WORDS.values()) + f"{'average':>10}")
    for lab in WORDS:
        rows = [r for r in out if r[0] == lab]
        print(f"{WORDS[lab]:<14}" + "".join(f"{sum(r[1] == w for r in rows):>15}" for w in WORDS.values()) + (f"{st.mean(r[2] for r in rows):>10.2f}" if rows else ""))
    pairs = [(a[2], b[2]) for a in out if a[0] == "close" for b in out if b[0] == "peel"]
    if pairs:
        print(f"a closing day gets the higher number than a peeling day in {sum(a > b for a, b in pairs) / len(pairs):.0%} of pairs")
    if show:
        for r in sorted(out, key=lambda r: -r[2]):
            if r[0] != "peel" or r[1] != "open":
                print(f"  {r[3]['date']} {r[3]['spot']:<15} {r[0]:<6} {r[3]['sure']:<6} -> {r[2]:.2f} {r[1]:<12} ours {r[4]:.1f} m, seen {r[5]}, tide {r[6]:.1f}  {r[3]['text'][:70]}")
    return out


if __name__ == "__main__":
    main(show=True)
    main("seen", show="-v" in sys.argv)
    main(sure="strong")
