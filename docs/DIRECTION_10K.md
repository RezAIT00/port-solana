# PORT SOLANA: YEAR 10,000 (binding creative direction, supersedes the Florida look)

The user changed direction on 2026-12-12. The game is now set in **the year 10,000 CE**. A planetary
artificial superintelligence called **MERIDIAN** governs everything. AI is everywhere, cars fly, and the city
is built at a scale and with a technology no human could manage alone. **Go wild in imagination, stay
ruthless about photorealism and 60 fps.** All hard rules from ARCHITECTURE §0 still apply: original IP only,
everything procedural, deterministic, no downloaded or AI-generated assets, no breaking the build, no git
changes. Do not imitate any film, game or franchise design. Invent your own.

## 1. The one-sentence pitch

A sun-drenched coastal megacity eight thousand years from now. Ocean and sky are the only things left
unchanged. It is run by a serene, all-seeing machine god whose kilometres-tall Core you can see from
everywhere, its pulse rippling through every surface, while rivers of flying cars stream between
1.5 km towers and a ring around the planet glitters across the sky.

## 2. Photoreal sci-fi: the bar

- It should look like a **plate from a big-budget sci-fi film shot on a large-format digital cinema camera**,
  not concept art and not a game. Real scale, real atmospheric perspective, physically based materials,
  energy-conserving light. Future materials are still materials: they have roughness, Fresnel, dust,
  fingerprints, heat discolouration and wear where people touch them.
- **Futuristic ≠ glowing toy.** Emissive light is a seasoning: most of every frame is lit by sun and
  sky. Light sources need a believable emitter (strip, lens, panel, plasma, ion glow), and anything that
  floats needs visible tech (ducted fans with air distortion, field emitters with heat shimmer, mag rails).
- Clean and monumental where the machine builds. Lived-in and imperfect where humans live: planters,
  laundry on sky-terraces, scuffed landing pads, stickers on drones, food stalls.
- Contrast is the story: 8,000-year-old ruins carefully preserved next to living architecture that moves.

**Automatic rejections (on top of ART_BIBLE §rejections):** cartoon neon soup where everything glows;
unlit glossy-plastic blobs; floating objects with no visible propulsion or support; generic greebles with
no function; anything that reads as a copy of a known film or game; holograms that are flat opaque
sprites; flying cars that look like ground cars with the wheels removed; uniform, repeated megastructures.

## 3. MERIDIAN, the ASI overlord

- **The Meridian Core** rises from Midtown (around the old stadium site, x≈108, z≈583). It is a
  **3.2 km**-tall monolith of dark mirrored compute-glass and pale ceramic ribs, tapering into a
  slender needle. It must be the dominant silhouette from every street, bay and altitude.
  - Near the summit sits the **Aperture**: a ring-shaped opening of light that slowly turns to face where
    Meridian's attention is (the player when compliance drops).
  - Base: vast plazas, heat-exhaust vents with shimmering air, and drone hangars breathing swarms in
    and out.
- **The Pulse:** every ~8 s a soft wave of light leaves the Core and ripples outward across smart-matter
  facades, lane beacons and street surfaces (shared uniform `uMeridianPulse`, wave phase and origin).
  Subtle by day, gorgeous at night.
- **Presence everywhere:**
  - observer drones hover at every intersection;
  - AR tags float over citizens in AR mode (toggle);
  - city-wide proclamations appear in sync on facades and as volumetric holograms;
  - Meridian's calm voice comes from everywhere at once (audio);
  - its sigil, an original geometric mark (design it, owned by uiaudio and used by all), is everywhere.
- **Compliance** replaces "wanted level" (gameplay owns this). Meridian escalates step by step:
  1. a warning chime and observer drones lock on;
  2. android Wardens arrive on foot;
  3. Interceptor flyers;
  4. heavy Arbiter units;
  5. the city itself reconfigures: barriers rise out of the street and sky lanes close around you.

## 4. The city in 10,000 CE (same coast, same macro map, new meaning)

Keep the macro geography, water, beach and the existing road/lot IDs (ARCHITECTURE §5). Change what is on
them:

| old district | 10,000 CE district | what it is |
|---|---|---|
| Solana Key deco strip | **Heritage Quarter** | The ancient 20th-century deco strip, preserved by Meridian as a museum of the "Before". The existing deco buildings, neon and cafés are KEPT, now restored but visibly ancient. Thin protective field panels shimmer over the most fragile ones, restoration drones work on scaffolds of light, holographic plaques explain the past, and tourists walk the old road. Hover traffic only, no wheels. |
| Coral Bay | **Lumen Bay** | Floating districts on buoyant pylons and field emitters over bioluminescent water. Causeways become glass maglev ribbons and pedestrian light-bridges. |
| Centro downtown | **The Spires** | Megatowers 500–1,500 m tall: sky-bridges every ~150 m, cantilevered sky-gardens, landing decks with traffic peeling on and off, smart-matter facades. |
| Midtown | **Core Precinct** | The Meridian Core plus its plazas, compute monoliths and drone hangars. |
| Las Palmas | **The Terraces** | Stepped, grown-stone residential habitat terraces with hanging gardens, bridges and private pads. Human, warm and dense. |
| Midtown murals / arts | **Holo Arts District** | Volumetric street art, performers, night markets, android vendors. |
| Port (north) | **Orbital Port** | Suborbital launch and landing pads, a cargo-drone hub, automated mag-cranes, and a dock where kilometre-long skyliners moor. |
| Coral Gardens suburbs | **The Groves** | Low organic homes in an engineered bioluminescent forest, each with a private landing pad. |
| Route 9 highway | **Maglev Spine** | An elevated maglev line, with the main sky corridor running above it. |
| Glades | **The Wild** | Rewilded wetland, half-sunken ancient ruins, Meridian-protected. |
| offshore east (visual only) | **The Thread** | A space-elevator tether rising from a sea platform ~6 km offshore up to the orbital ring. |

**Sky:**
- the **Orbital Ring**: a pale arc spanning the sky by day, a glittering band of lights at night, casting a faint
  ring shadow at certain sun angles;
- orbital traffic streaks at night;
- lit cities on the Moon;
- Meridian's weather lattice, faintly visible as a hexagonal shimmer during controlled rain.

**Air traffic:**
- sky corridors at tiers of **40, 80, 150 and 300 m**, marked by volumetric light gates (lane beacons);
- at night they become rivers of light (white heading toward you, amber heading away);
- landing decks on towers, ground-level pads in parks;
- the ground level is mostly pedestrians, autonomous hover pods and parks.

## 5. What each area builds now

### engine
- **Scale:** 6 km+ view distance with a logarithmic or reversed-Z depth buffer (no z-fighting from 0.1 m to
  20 km), and impostors/LOD for megastructures that must be visible from everywhere.
- 3D streaming for flight: altitude-aware LOD and cell streaming at 80 m/s flight speed with no hitches.
- Rendering support:
  - a `game.render.holo(material,opts)` path for volumetric holograms (additive, depth-faded, scattering
    in haze, correct sorting);
  - heat-distortion/refraction pass for thrusters and vents;
  - GPU instanced boids for drone swarms (≥20k agents at ≤0.5 ms);
  - the `uMeridianPulse` and `uMeridianAttention` uniforms.
- Keep the stall hunt, the GPU bench lock and the release gate.
- New standard shots in `tools/standard.mjs` (keep the old ones that still make sense):

  | shot | shot | shot |
  |---|---|---|
  | `sky_lanes_dusk` | `core_approach` | `heritage_quarter_night` |
  | `spires_skybridge` | `lumen_bay_night` | `orbital_port_launch` |
  | `drone_murmuration` | `terraces_street` | `holo_market_night` |
  | `maglev_spine` | `flying_car_closeup` | `android_closeup` |
  | `citizen_closeup` | `enforcer_chase` | `bioluminescent_beach` |
  | `ring_sky_night` | `storm_lattice` | `groves_pad` |

### env
- The Orbital Ring (day arc, night lights, ring shadow), the Thread, orbital traffic and lit lunar cities.
- Meridian weather control: the hex lattice shimmer during scheduled rain, plus sudden precise rain edges.
- Aerial perspective tuned for 3 km structures.
- Keep the day cycle, storms, look-dev and grade: the camera look is still yours.

### materials
A future material library:
- **programmable smart matter** with animated patterns, pulse response and message display;
- pearlescent ceramics, iridescent thin-film coatings, transparent alloy glass, carbon/ceramic weaves,
  liquid-metal chrome;
- dark compute-glass with internal light veins;
- self-healing grown stone with a mineral sheen;
- bioluminescent organics;
- hologram emitters and lane-beacon glass.

Keep and extend the ancient weathering stack for the Heritage Quarter: it is now the "8,000-year-old"
look, carefully restored.

### city
Re-plan the layers on top of the existing roads and lots:
- `game.city.airways`: tiers, a corridor graph (nodes and edges with altitude, width, direction and beacon
  spacing), and intersections between tiers;
- `game.city.pads`: tower landing decks, ground pads and private pads;
- maglev lines;
- ground streets become boulevards for pedestrians and hover pods;
- the Core Precinct, floating Lumen Bay platforms, Orbital Port pads and the Heritage Quarter boundary;
- street furniture of 10,000 CE: light pylons, observer-drone perches, hologram kiosks, charging
  pylons, water-capture trees, mag-rail planters.

### buildings
- Megatowers of 500–1,500 m, all different: twisted, branching, stacked-volume, bridged pairs, organic
  printed forms. Give them sky-gardens, landing decks and smart-matter facades.
- Compute monoliths with vent shimmer, habitat terraces, Groves homes, Orbital Port structures
  (launch towers, pads, hangars) and a moored skyliner.
- The **Meridian Core** (§3) is your signature piece.
- Heritage Quarter: keep the deco strip and make it ancient-but-restored, with field panels, drone
  scaffolds and plaques.
- Drop Florida suburb work (pool cages, barrel tile).

### nature
Engineered ecology:
- palms gene-crafted with faintly glowing frond veins at night;
- bioluminescent shrubs and groundcover;
- vertical forests on towers (foliage support for buildings);
- floating kelp and seagrass gardens;
- bioluminescent plankton in the surf and wakes at night;
- clean beaches with maintenance drones;
- rewilded mangroves and ruins in The Wild.

Keep the ocean and sand work, and fix the reflection speckle and stipple from the last steer.

### vehicles
Flying cars are the stars. Use real aerospace industrial design: ducted lift fans or field emitters,
vectoring nozzles with heat haze and ion glow, landing gear, panel lines, intakes, livery and wear.

| class | class | class | class |
|---|---|---|---|
| sport skimmer | family pod | luxury cruiser | air taxi |
| cargo hauler | air bus | medevac | Meridian Interceptor |

Plus ground hover pods, anti-grav bikes, the maglev train and drone types (courier, observer, heavy lift).

- **Flight model:** ground → hover → cruise, banking, lane-following for AI, and auto-landing on pads.
- Controls: W/S throttle, A/D bank-yaw, Space up, Ctrl down, mouse look, F enter/exit, and H for hover-hold.
- Keep the clean industrial surfacing lessons from your round-2 brief: crisp creases, real proportions,
  cut panel gaps.

### characters
- **Citizens of 10,000 CE:** adaptive smart fabrics (iridescent, translucent layers), subtle luminous
  implants, exo-assist limbs, and varied ancestry and age (keep the face lab: humans must still look real).
- **Androids:** photoreal synthetic beings with porcelain or ceramic skin panels, fine seams, glass eyes and
  visible joints at the neck and wrists. Make them elegant, not robotic-clunky. Android Wardens are the
  enforcers.
- **Robots:** service bots and quadruped carriers.
- **Meridian's avatar:** a volumetric non-human geometric presence that appears as a hologram.

### gameplay
- The Compliance system (§3).
- 3D traffic AI on the airway graph (merges, tier changes, landing queues) and air chases.
- Energy weapons (pulse, rail, plasma) with photoreal VFX.
- Drone swarms doing maintenance in murmurations.
- Hacking interactions with drones and facades.
- Future-life vignettes: drone deliveries landing, holo performers, android vendors, people
  meditating on sky-gardens, maglev crowds, launches at the Orbital Port.

### uiaudio
- A diegetic AR HUD projected into the world.
- Meridian's presence: sigil, proclamations and voice-line text, plus a compliance meter.
- The phone becomes a neural-link overlay.
- Year-10,000 radio: invent original future genres and DJs.
- Sound design: anti-grav hums, ducted-fan whine, drone-swarm textures, the Core's sub-bass pulse, the
  city soundscape of the future.
- Keep the QA role.

## 6. Calibration additions (ART_BIBLE §calibration still applies)

| item | emissive luminance (relative, same scale as ART_BIBLE) |
|---|---|
| Holograms by day | 3–8 (visible but not opaque; they must look like light in air) |
| Holograms by night | 2–5 |
| Lane beacons | 15–25, small |
| Meridian Aperture | 40–80 core, with a soft bloom halo |
| Pulse wave on facades | +0.3–1.5 above base |
| Thruster cores | 60–200, tiny; plumes 2–10; heat haze always |
| Smart-matter facades | 0.3–2 by day, 1–4 by night (mostly NOT glowing) |
| Bioluminescence | 0.2–1.5, night only |

## 7. Budgets

Unchanged: 1080p high on the RTX 5090, ≥60 fps average, 1% low ≥55, ≤2,500 draw calls, ≤8 M triangles.
Flight puts the whole city on screen at once, so LOD, impostors and instancing are mandatory for every area.
