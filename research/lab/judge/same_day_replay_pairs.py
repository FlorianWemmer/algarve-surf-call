"""Replay: a beach seen closing in the morning, did it stay poor later that day? Pairs of looks at one beach on one day, >= 45 min apart."""
import json, glob, collections, sys
ROOT = sys.argv[1] if len(sys.argv) > 1 else str(__import__("pathlib").Path(__file__).resolve().parents[3])
t = lambda s: int(s[:2]) * 60 + int(s[3:5])
looks = collections.defaultdict(list)
for x in json.load(open(f"{ROOT}/research/cam_archive.json")):
    if x.get("closing_out") is not None:
        looks[(x["date"], x["spot"])].append((t(x["time"]), x["closing_out"] == 2, "archive", x.get("face_m")))
for f in glob.glob(f"{ROOT}/shared/sightings/*.json"):
    o = json.load(open(f))
    if o.get("dumps"):
        continue
    c, op = o.get("waves_closed"), o.get("waves_open")
    if c is not None and op is not None and c + op >= 3:
        closing = c / (c + op) >= 2 / 3
    elif o.get("shape") in ("open", "mixed", "closing"):
        closing = o["shape"] == "closing"
    else:
        continue
    looks[(o["date"], o["spot"])].append((t(o["from"]), closing, "sighting", o.get("face_m")))
pairs = collections.Counter()
days = collections.Counter()
for k, v in looks.items():
    v.sort()
    for i, a in enumerate(v):
        for b in v[i + 1:]:
            if b[0] - a[0] >= 45 and a[0] < 13 * 60:
                pairs[(a[1], b[1])] += 1
    first = [a for a in v if a[0] < 12 * 60 and a[1]]
    if first:
        later = [b for b in v if b[0] - first[0][0] >= 45]
        if later:
            days[(sum(b[1] for b in later) / len(later) >= .5)] += 1
            print(k, "closing at", first[0][0] // 60, ":", [(b[0] // 60, b[1]) for b in later])
p = lambda a: pairs[(a, True)] / max(1, pairs[(a, True)] + pairs[(a, False)])
print("pairs: after closing", pairs[(True, True)], "of", pairs[(True, True)] + pairs[(True, False)], f"{p(True):.2f} closing later;",
      "after not closing", pairs[(False, True)], "of", pairs[(False, True)] + pairs[(False, False)], f"{p(False):.2f}")
print("beach-days seen closing before noon with a later look:", sum(days.values()), "stayed mostly closing:", days[True])
