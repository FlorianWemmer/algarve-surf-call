p='proj2/engine/learn.py'; s=open(p).read(); assert 'SURF_SURPRISE' not in s
s=s.replace('import json, math\n','import json, math, os\n',1); assert 'json, math, os\n' in s
i=s.index('SPOT_SD = {'); j=s.index('\n',i)+1
s=s[:j]+'''if os.environ.get("SURF_SURPRISE") == "short":  # on trial, off by default: south of the cape a surprise is mostly gone after two or three days, so it moves the days after less.
    SPOT_SD = {k: v / 2 for k, v in SPOT_SD.items()}      # 244 old sightings, whole weeks left together: miss 1.3 points smaller (0.7 to 2.2); at the bays without a webcam not proven (21)
'''+s[j:]
open(p,'w').write(s)
p='proj2/engine/check_engine.py'; s=open(p).read(); k=s.index('if __name__ == "__main__":')
s=s[:k]+'''def surprise():
    """On trial (SURF_SURPRISE=short): what we saw at a beach south of the cape counts less for the days after."""
    def moved(switch, spot, gap=math.log(1.5), noise=None):
        with patch.dict(os.environ, {"SURF_SURPRISE": switch}):
            spec = importlib.util.spec_from_file_location("learn_trial", learn.__file__)
            m = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(m)
        s = next(s for s in SPOTS if s["id"] == spot)
        return m.posterior([(spot, gap, 5, m.cam_noise(s) if noise == "cam" else 1, 1)], SPOTS, "height", 6)[spot]
    old, new = moved("", "zavial-beach"), moved("short", "zavial-beach")
    check("short surprises: a video at Zavial moves the days after less, but still moves them", .4 * old < new < .85 * old, (old, new))
    check("short surprises: the west coast stays as it is", abs(moved("", "amado") - moved("short", "amado")) < 1e-9)
    check("short surprises: a webcam still moves its beach by no more than a sixth", 0 < moved("short", "mareta", 1, "cam") < 1 / 6)


'''+s[k:]
import re
m=re.search(r'^import (.*)$',s,re.M); names=sorted(set(m.group(1).split(', '))|{'importlib.util','os'}); s=s[:m.start()]+'import '+', '.join(names)+s[m.end():]
n=s.count('trial, live'); s=s.replace('trial, live','surprise, trial, live',1); print('loop names found',n)
open(p,'w').write(s)
