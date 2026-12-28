import json, pathlib
here = pathlib.Path(__file__).parent
out = []
def v(x): return None if x == "null" else x
def cls(f): return None if f is None else "flat" if f < .4 else "small" if f < 1 else "medium" if f < 2 else "big" if f <= 3.5 else "huge"
for f in sorted(here.glob("obs_*.tsv")):
    for l in f.read_text().splitlines():
        d, t, face, cl, ww, surf, ppl, conf, *note = l.split("\t")
        face = None if face == "null" else float(face)
        out.append({"date": d, "time": t, "spot": f.stem[4:], "face_m": face, "size_class": cls(face), "closing_out": None if cl == "null" else int(cl),
                    "whitewater_share": None if ww == "null" else float(ww), "surface": v(surf), "people_in_water": None if ppl == "null" else int(ppl),
                    "confidence": float(conf), "note": note[0] if note else ""})
out.sort(key=lambda r: (r["spot"], r["date"], r["time"]))
(here / "cam_observations.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
print(len(out), len({r["date"] for r in out}))
import collections; print(collections.Counter(r["spot"] for r in out), collections.Counter(r["size_class"] for r in out))
