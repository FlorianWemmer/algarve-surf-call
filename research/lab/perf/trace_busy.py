"""How busy each thread of Chrome was, in slices, from a trace of laptop.js (TRACE_FROM/TRACE_TO/TRACE_OUT).

    python3 research/lab/perf/trace_busy.py <trace.json> [slice_ms=250] [top=6]

Busy = the summed duration of the thread's top-level tasks (RunTask and its kin) in each slice. It prints, per thread that
was ever more than half busy, one line of slices (% busy, '.' under 10%), then the longest tasks with their names, so a
stall shows whether the page's main thread, the graphics process or neither was working.
"""
import json, sys
from collections import defaultdict

path = sys.argv[1]; SL = float(sys.argv[2]) if len(sys.argv) > 2 else 250.0; TOP = int(sys.argv[3]) if len(sys.argv) > 3 else 6
d = json.load(open(path)); ev = d["traceEvents"] if isinstance(d, dict) else d
pname, tname = {}, {}
for e in ev:
    if e.get("ph") == "M" and e.get("name") == "process_name": pname[e["pid"]] = e["args"]["name"]
    if e.get("ph") == "M" and e.get("name") == "thread_name": tname[(e["pid"], e["tid"])] = e["args"]["name"]
TASK = {"ThreadControllerImpl::RunTask", "RunTask", "ThreadPool_RunTask", "TaskQueueManager::ProcessTaskFromWorkQueue", "MessageLoop::RunTask"}
xs = [e for e in ev if e.get("ph") == "X" and "dur" in e]
t0 = min(e["ts"] for e in xs); t1 = max(e["ts"] + e["dur"] for e in xs)
n = int((t1 - t0) / 1000 / SL) + 1
busy = defaultdict(lambda: [0.0] * n); longest = defaultdict(list)
for e in xs:
    key = (e["pid"], e["tid"])
    if e["name"] not in TASK:
        if e["dur"] > 20000: longest[key].append((e["dur"] / 1000, (e["ts"] - t0) / 1e6, e["name"]))
        continue
    a, b = (e["ts"] - t0) / 1000, (e["ts"] + e["dur"] - t0) / 1000
    i = int(a // SL)
    while a < b and i < n:
        edge = (i + 1) * SL; busy[key][i] += min(b, edge) - a; a = edge; i += 1
print(f"trace {((t1 - t0) / 1e6):.1f} s, slices of {SL:.0f} ms; busy % per slice ('.' < 10, '#' >= 90)")
for key, row in sorted(busy.items(), key=lambda kv: -max(kv[1])):
    if max(row) < .5 * SL: continue
    name = f"{pname.get(key[0], key[0])}/{tname.get(key, key[1])}"
    line = "".join("." if v < .1 * SL else "#" if v >= .9 * SL else str(int(10 * v / SL)) for v in row)
    print(f"{name[:40]:<40} {line}")
print("\nlongest single events (ms, s into the trace, name), per thread:")
for key, lst in longest.items():
    lst.sort(reverse=True)
    print(f"  {pname.get(key[0], key[0])}/{tname.get(key, key[1])}: " + "; ".join(f"{ms:.0f} ms @{t:.1f}s {nm}" for ms, t, nm in lst[:TOP]))
