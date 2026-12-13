# PORT SOLANA — art bible (the bar every screenshot is judged against)

> **2026-12-12 direction change:** the game is now set in the year 10,000 under the ASI MERIDIAN. `docs/DIRECTION_10K.md` is binding and overrides anything Florida-specific below. Contracts here (module shape, game object, IDs, budgets, harness) still apply.

The target is **a screenshot people mistake for a photo or a next-gen console capture**: a humid, sun-bleached,
salt-air South-Florida coastal city. Think real dash-cam and phone footage of a beach city at golden hour, a rainy
night downtown, a port at dawn. Every surface tells you its age, weather and use.

## 1. Look and mood

- **Golden hour is the hero** (default `time=17.8`): low warm sun, long soft-edged shadows, warm rim light on
  palms and stucco, pink-to-amber horizon, deep blue zenith, glowing humid haze, sun flare and bloom kept subtle.
- **Atmosphere sells scale**: aerial perspective (distant towers go blue-grey and lose contrast), height fog low
  over the bay, sea mist on the beach, heat shimmer over asphalt at noon (subtle).
- **Night is neon**: pink, cyan, violet and amber neon on the deco hotels, sodium-orange and cool-LED streetlights,
  lit apartment windows (warm and cool mix, some curtains, some TV flicker), red tail-light streaks, wet asphalt
  mirroring everything after rain.
- **Rain**: darkened, glossy surfaces, puddles in road dips and gutters with ripples, rain streaks lit by lamps,
  splashes, spray behind cars, misted distance, overcast diffuse light.
- Palette: bleached pastels (mint, salmon, aqua, lemon, lavender) on white stucco; turquoise water; sand; lush
  greens; terracotta roofs; cool glass towers. Never cartoon-saturated.

## 2. Calibration (keep everyone in the same HDR space — `env` owns final numbers on its board)

- Linear workflow, sRGB output, filmic tone mapping (AgX or ACES, chosen by engine+env), exposure driven by env
  per time of day (auto-exposure with slow adaptation).
- Albedo ranges (linear): fresh snow-white stucco 0.75–0.8 max, typical paint 0.3–0.6, asphalt 0.04–0.10, concrete
  0.25–0.4, grass 0.08–0.2, dry sand 0.35–0.5, wet surfaces darker by ~30–50 %. **Nothing is pure white or pure
  black.** No albedo above 0.85.
- Roughness is never constant across a surface: always a roughness map with variation (smudges, wear, wet spots).
- Starting emissive guide (env may revise): streetlight lamp head 40–80, neon tube 10–25, lit window 1.5–5, shop
  window 3–8, car headlight lens 60, tail light 10–20, brake light 30, phone/TV screens 2–4. Emissive only matters
  at night/dusk; make it ramp with `uNight` where it is a powered light.

## 3. Detail rules per surface

- **Roads**: dark asphalt with aggregate grain, cracks and sealed crack lines, patched rectangles of newer asphalt,
  darker oil drip band down each lane centre, tyre polish in wheel paths, worn paint (faded, chipped, slightly
  misaligned), crosswalk zebra with wear, stop bars, arrows, reflective lane markers, manholes, storm drains at
  curbs, gutter grime line, puddles in dips when wet.
- **Sidewalks**: concrete slabs with expansion joints, cracks, gum spots, stains, root-heaved slabs near trees,
  tactile paving at crossings, curb with chipped edges and painted red/yellow zones.
- **Buildings**: real proportions (storey 3.0–4.2 m, door 2.1 m, windows with depth/recess, sills, frames, mullions,
  balconies with railings, AC units, awnings, signage, downpipes, vents, roof parapets, rooftop units, water stains
  under sills, dirt gradient at the base, sun-faded paint, hurricane shutters). Windows: reflective glass with
  Fresnel **plus interior parallax mapping** (rooms with depth, furniture silhouettes, blinds, curtains), lit
  randomly at night. No two adjacent buildings identical.
- **Vegetation**: palms are the signature: correct trunk rings and lean, fronds with leaflets, dead brown fronds
  hanging, coconuts, wind sway; plus sea grape, hibiscus, bougainvillea on walls, banyan and live oak in parks,
  manicured hedges, lawns with colour variation, weeds in cracks.
- **Water**: Fresnel, sky reflection, sun glitter path, wave normal detail at several scales, colour from turquoise
  shallows to deep blue, shoreline foam and wet-sand band, swash on the beach, wakes behind boats, calm glassy bay.
- **Vehicles**: right proportions per class, panel gaps, clearcoat with metallic flake, environment reflections,
  tinted glass with modelled interiors, rims with depth and brake discs, tyre sidewalls, lights with lens detail
  and real glow at night, dirt on lower body, damage (dents, broken glass, smoke).
- **People**: realistic proportions and silhouettes, varied ages/sizes/skin tones/outfits, skin with subsurface
  warmth, fabric with folds and seams, hair with volume, natural gait (heel strike, arm swing, weight shift),
  idle fidgets, no T-poses, no sliding feet.

## 4. Automatic rejection list (orchestrator sends it back)

Untextured flat-colour boxes · visible texture tiling or obvious repeats · clones of the same building/tree/car
side by side · plastic look (constant roughness) · blown-out whites or crushed blacks · everything self-lit ·
toy proportions · floating or sunk objects · z-fighting, shadow acne, peter-panning · LOD popping within 150 m ·
shimmering aliasing on thin lines · empty streets · stiff robotic animation or sliding feet · cartoon colours ·
missing contact shadows/AO under objects · seams between terrain/roads/sidewalks · console errors · < 60 fps.

## 5. Review rubric (0–10 each, ship at ≥ 8 everywhere)

1. Lighting & atmosphere  2. Materials & surface detail  3. Geometry detail & proportions  4. Variety & density
5. Integration (contact, seams, scale)  6. Motion & animation  7. Performance  8. Gameplay feel
