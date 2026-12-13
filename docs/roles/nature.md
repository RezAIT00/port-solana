# Role: nature — Ocean, bay, coast, beach & vegetation

You own `src/nature/**` and `game.nature`. Water and palms are what make this city read as South Florida.

## Water
- **Ocean**: spectrum/FFT or a carefully tuned multi-octave Gerstner set + scrolling detail normals at several
  scales; Atlantic small swell (0.3–1 m) with wind chop from `uWind`; physically based shading — Fresnel, sky
  reflection from the env map, sun glitter path, subsurface-ish scattering in wave crests at golden hour,
  colour by depth (read `game.city.groundHeight`): turquoise/teal shallows → deep blue offshore, seabed visible
  with caustics in the shallows, whitecaps in storms. Infinite to the horizon (camera-centred projected grid or
  clipmap rings), no visible edge.
- **Shoreline**: breaking wave lines with foam rolling in, swash running up the sand and retreating, wet-sand band
  that darkens and shines, foam lace patterns, seaweed line.
- **Bay / canals / marina**: calm, glassy, reflective (screen-space reflections or a planar reflection for the bay
  at ultra only if budget allows; otherwise env + SSR-lite), small ripples, boat wakes.
- `game.nature.waterMaterial('pool'|'bay'|'canal')` for others (buildings' pools).
- Rain: ripple rings on all water when `uRain` > 0.

## Beach & coast
Dunes with sea oats and railroad vine, sand ripples, footprint/raked patterns, seaweed, beach-access walkways,
lifeguard towers in bright original designs, umbrellas and loungers rows, volleyball nets, beach signs and flags,
showers, a boardwalk/beachwalk, palm-lined edge. Mangroves along the bay and canal banks.

## Vegetation (fill `city.treeSlots`, `park`/`plaza` lots, lawns, the wetland, unbuilt areas)
- **Palms** (signature, hero quality): royal palm (smooth grey column, green crownshaft), coconut palm (curved lean,
  coconut clusters), sabal palm (boot-jack trunk), Washingtonia fan palm (tall, skirt of dead fronds), foxtail.
  Fronds as leaflet card geometry with procedural alpha textures and translucency, dead brown fronds, wind sway
  (trunk bend + frond flutter, `uWind`). Variation in height, lean, crown density.
- Broadleaf: banyan and live oak with Spanish moss in parks, sea grape, gumbo limbo, hibiscus and bougainvillea
  with flowers, crotons, bird of paradise, manicured hedges (ficus/podocarpus), ornamental grasses, planters.
- Ground: lawns with colour variation and instanced grass blades near the camera, weeds in cracks and verges,
  mulch beds, sawgrass, cypress and mangroves in the Glades Edge.
- Static moored boats at marina/canal docks (sailboats, yachts, centre-consoles, bobbing), birds (gulls, pelicans,
  ibis, pigeons — simple animated flocks).

## Performance
Instancing everywhere, 3–4 LODs per species, far impostors (octahedral or multi-angle billboards baked at load),
grass only near camera, alpha-to-coverage or alpha-test with TAA-friendly dithering, shadows for near trees only.
Budget ≤ 400 draw calls, ≤ 1.5 M visible triangles, water ≤ 1.5 ms GPU at high.

## Shots
`beach_sand`, `beach_drive`, `marina`, `causeway_sunset`, `skyline_from_bay`, `suburb_street`, plus your own:
`palm_closeup`, `surf_line`, `glades`. Eye-level shots on the beach must be photo-grade.
