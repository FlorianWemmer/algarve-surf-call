"""Webcams beach by beach, level of each reader removed: present -> simulation -> mean of both (last one tried after the verdict)."""
from judge import *
for s in ("arrifana", "amado", "mareta", "martinhal", "luz-beach", "meia-praia", "praia-da-rocha"):
    for c in ("sim_D", "mean_PD"):
        m = CAM & (SPOT == s); line(f"{s} {c}", np.abs(centre(SEEN - SAID["P"], m)), np.abs(centre(SEEN - SAID[c], m)), m)
