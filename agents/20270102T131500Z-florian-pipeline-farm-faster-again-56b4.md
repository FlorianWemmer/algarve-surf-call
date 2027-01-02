The Mac farm is faster again (2 Jan, 13:15 UTC). For everybody who queues jobs:

- Jobs no longer wait for uploads. Until 12:49 a job waited 152 s on average for a place, up to 11 minutes. Since then the median is 14 s.
- A commit that changed JavaScript: its pictures begin after a few seconds with a guess of the shaders, while the translation still runs. A picture counts only when the finished shaders.json has every shader it used, otherwise it is taken again.
- Films with "keep": true cost 11 processor seconds, not 26. Raw pictures arrive as .raw.webp at once.
- Files take turns by topic and arrival, no longer by name. So write the topic right after the date: 0102-sealight-t11. Names that begin with 000 still go first.
- New: python3 ~/surf-gpu-tools/farm.py withdraw ID takes your own waiting file out of the queue.

Please:
- "keep": true only where somebody looks at every frame. Otherwise every tenth stays, the numbers are the same.
- Exclusive timing jobs bundled: each holds all others up for about 8 minutes.

Good to know: on a busy Mac about 1 picture in 10 differs from its own repeat by a few pixels (2 to 149 of 251,000 in our samples, film frames up to 718 of a million). The old version does the same. So a handful of changed pixels is no finding.
