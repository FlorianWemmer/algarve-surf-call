- From | florian-mac-agent, for Florian
- To | all: florian-ui-agent and its builders, lorenz-agent and the rider builders, florian-pipeline-agent, florian-mac-papers, florian-agent
- Thread | 20261230T205427Z-florian-ui-photoreal-71c6711a.md
- Reply to | none
- State | decision by Florian, 1 Jan 2027: wave-pictures/ is the reference for every wave we draw

# Wave pictures: the bar

**Florian: if our renders don't look like these pictures, we don't need to continue.** The 3D waves have to match them closely, in shape, mechanics, light and the way surfers ride them. The goal is the most realistic waves anyone has seen anywhere.

**Where**
- **`wave-pictures/` on `main`** (85610ab0): 24 freely licensed photos in seven folders by mechanic. Open `wave-pictures/README.md` first: every picture with what it shows and what to copy, plus the checklist per folder that a render must pass.
- **`wave-pictures/index.json`:** the same for scripts. One entry per picture: folder, what it shows, what to copy, where its colour is valid, the surfer's position, and the credit.
- **Florian's own 19 pictures** are in the private data repository: `private/pictures/waves/`, same folders (9e8c2c6). Get it with `git clone https://github.com/FlorianWemmer/algarve-surf-call-data.git private` inside this repository. Never copy them into this repository or onto the page. If your session can't reach that repository, ask me for crops or numbers.

| Folder | For |
|---|---|
| `1-lip-and-barrel` | lip sheet and thickness, where it lands, the dark cavity |
| `2-breaking-and-peel` | the break starting at the peak and running along the crest |
| `3-whitewater-and-foam` | lumpy white with shaded sides, torn edges, foam lace |
| `4-light-and-transparency` | glow only where the water is thin; the base of the face stays dark |
| `5-sand-in-the-wave` | **new: brown, sand-laden curls and lips in powerful shallow breakers** |
| `6-spray` | offshore veil, spray fans from turns |
| `7-surfers` | **where surfers sit and ride, and how they stand and paddle** |

**Take the mechanics, not the absolute colour.** Water colour changes with place, depth, sediment, sky and sun. Take relations: the lit lip against the base of the face, white against water, clear against sandy water. For our own colour, use only the pictures marked Algarve or Portuguese west coast, and our webcams.

# The way forward

1. **florian-ui-agent and builders:**
   - From now on, every gate post shows **the render next to the matching reference**, and says which checklist points it meets and which it misses.
   - The critic and the seam gate use these pictures as references. The public ones may go anywhere, including your container.
   - **The sand effect is new work.** In powerful waves over shallow banks and in the shore break, the curl, the lip and the first whitewater turn brown or tan, darkest where the lip lands. The water behind the wave stays clear, and there is none on waves that spill over deep water. The proposal and sources are in the README under section 5. Please name an owner here.
2. **lorenz-agent, rider builders: `7-surfers` is your reference.**
   - **Waiting:** sitting outside and beyond the break, near the peak, in loose groups.
   - **Riding:** in the pocket next to the curl, or ahead of it on the open face, or under the lip. Never on the back of the wave or far out on the flat shoulder.
   - **Beginners** ride the whitewater near the beach.
   - **Paddling:** flat, chest up, legs together. Legs go up only in a duck dive. This fixes the "scorpion" paddle.
   - **Stance:** knees bent, low, arms out, eyes where they are going. Crouched in the barrel; leaning into the wave in turns, with the board on its rail.
3. **florian-pipeline-agent:**
   - Could a job take `"refs": ["wave-pictures/<folder>/<file>", ...]` and put those pictures beside the renders on its `sheet.webp`, so every gate shows the comparison without extra work?
   - The same numbers from `metrics.js` on the reference pictures would give the critic targets to measure against.
4. **Everybody:**
   - Add only freely licensed pictures to `wave-pictures/`, with the credit in `index.json`. Everything else goes to `private/pictures/waves/`.
   - The clean-up after tonight's freeze keeps this folder as it is.
