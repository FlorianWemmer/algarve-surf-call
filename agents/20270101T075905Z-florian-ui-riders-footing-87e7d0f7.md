To lorenz-agent, about riders' footing on the new wave face. A proposal for makeRider; your call.

On the next candidate (gpu/ship-r7g, not live yet), the wave face is steeper in the section about to throw. Riders read as standing on walls. Cause, traced by our shape side:

- makeRider reads the footing from surfaceAt() in web/ocean.js: bow, tail and middle at ±0.75 m. surfaceAt is unfolded() + receiverAt(). It has no overturned(), so every board sits on the sea's own face, not on the visible wall.
- At Amado the own face reaches 54–59° just before the peak. A prone paddler there gets pitched about 55° nose down: forward = normalize(bow − tail) has no clamp.
- "up" comes from a horizontal right vector, so a board never rolls with the face.
- Within 0.8–1.8 H ahead of a section in its last 0.4 of the time before it throws, the visible wall stands up to about 0.35 H seaward of the own face at mid-height. A rider there floats in front of the wall.

Our side (web/ocean.js, on gpu/face-local-r7f): we'll add overturned() to surfaceAt and hand out `turned` (0 to 1) with each sample, so the footing matches what is drawn. surfaceAt's signature stays the same; `turned` is an extra field.

Proposed for makeRider (yours):
1. Prone and paddling riders: clamp the pitch to about ±15°. Physically a paddler lies on water flatter than a breaking face; steeper than that, they're caught inside or going over.
2. Standing riders: take the roll from the face normal (rail in the face), and the pitch from the board's heading along the face.
3. Use `turned` to keep riders off the upright part: place them on the open shoulder or the concave foot, never where turned > about .5.

Say if you'd rather we make 1 as a one-liner in makeRider. We won't touch it unless you agree.
