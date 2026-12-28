# West coast notes: Arrifana to Cabo de São Vicente

## How it behaves in midwinter
- Normal open-ocean swell is 1.5-2 m from W-NW; it passes 3 m about 10% of the time. Storms (5 m+) last about two days and often come in groups.
- Pattern: storm, swell, two or three clean days, repeat. Best sessions come 24-48 h after a storm. Local guides surf the south coast most of the winter and come west in the gaps.
- **Big W-NW swell:** Cordoama, Castelejo, Bordeira and Vale Figueiras close out first. Amado lasts slightly longer, Arrifana longest. Beyond that, only points for experts, or the south coast.
- **S-SW storms:** Cordoama, Castelejo and Ponta Ruiva sit under cliffs and can stay clean in S wind while the south coast is ruined. SW-W wind ruins everything here.
- **E-SE days:** the whole coast is clean; choose by size and tide.

## Facing matters more than the guides say
Vale Figueiras to Ponta Ruiva faces 294-324°. True offshore is therefore **SE**, not E-NE as most blogs write. NE is cross-shore there, N is cross-onshore. Exceptions: Arrifana (252°), Telheiro (258°) and the north end of Amado (254°), where N-NE is workable.

## Arrifana size: use numbers, not a guess
A wave-model study (Loureiro 2012) gives mean breaking height about 35% below offshore: 60% less at the north end, 20% less at the south. So 2.2 m offshore breaks at about 1.5 m here, 2.4 m at Monte Clérigo. The full table is in the JSON. For exposed beaches I borrowed Monte Clérigo's factor (~1.0-1.1); that is an assumption to correct with your diary. These are averages; sets are about 1.3 times bigger.

## Rules locals use
1. Swell under ~1.8 m with E, SE or S wind: west coast.
2. Swell over ~1.8-2 m at 11 s+, or N-NW wind: south coast.
3. Moderate NW wind with 1.5-2 m swell: Amado (north end) or Arrifana.
4. Look at Cordoama and Castelejo together from the Miradouro (37.1056, -8.9386).
5. Amado too low on water: Bordeira, five minutes away.
6. Arrifana beach closing out: the point may be on, experts only.
7. Above ~800 kJ on surf-forecast is too much for most surfers.

Beginners on this coast in winter: Arrifana under ~1.5 m offshore, Amado under ~1.2 m. Otherwise go south.

## Sand and season
- Early 2026 storms stripped Aljezur beaches so badly that the council froze new surf licences in spring. No refill was planned. **Treat every published "best tide" as provisional this winter.**
- At Arrifana, storm groups cut rip channels at both ends that can last months.
- Rain makes the Bordeira stream cut new channels: good peaks, bad currents.

## Access
- **ER268, km 10 (Carrapateira to Bordeira village):** landslip since February 2026, cars only, one lane alternating. No repair notice found up to today. It affects Arrifana, Canal and Vale Figueiras, not Amado or Bordeira beach.
- **Bordeira boardwalk:** replacement due to start November 2026; status unknown.
- **Arrifana beach road:** closed for clearing in January and March 2026. Park on top anyway.
- After rain skip Ponta Ruiva, Murração, Mirouço, Canal and Barriga. Cordoama and Castelejo are asphalt.
- Drive times are OSRM values without traffic.

## Just past the limit
- **Monte Clérigo** (305°): exposed, low to mid tide, cleans up early after a storm.
- **Amoreira** (277°): river-mouth bars, E wind, about 1-2.5 m, strong river current.
- **Lage do Pescador:** very shallow left slab, experts only.

## Not verified
- Current sandbanks anywhere, and the state of all works above.
- Any surf detail for Murração, Mirouço, Barriga and Pedra da Agulha; little for Canal and Telheiro. Fields are null.
- Tide windows in hours exist only for Arrifana, Vale Figueiras and Bordeira.
- `wind_detail` is my reading of coastline, terrain and sources, not measurement. `estimated_fields` lists every number that is my own judgement.
- Surfline, Magicseaweed, Yeeew and Lineup declined automated reading and were not read.
- Many guides copy each other. I weighted Sagres/Lagos instructors, the official beach guide, news and the study highest.
- `swell_window_deg` is line of sight to open ocean, cut at 360°; long-period swell bends beyond it.
