# Role: city — City layout, terrain, roads, highway, bridges & street furniture

You own `src/world/city/**` and `game.city` (contract section 5). Four agents build on your data: ship
`src/world/city/layout.js` (pure data, deterministic, no THREE import, `export function generateLayout(seed)`)
**within your first hour** and announce it on your board with the landmark coordinates. Then build the geometry.

## Layout (fixed macro map in the contract; you decide the details)
- A believable South-Florida street network: a grid that bends with the coastline, wide avenues with medians,
  one-way pairs downtown, the curving Seabreeze Avenue along the beach with a parallel back street and alleys,
  two causeways across Coral Bay with high middle spans, elevated Route 9 with on/off ramps and an interchange,
  port service roads with truck gates, suburb curvilinear streets with cul-de-sacs and canals, a waterfront
  promenade downtown. Invented street names (e.g. "Calle Marisol", "Pelican Way", "NW 14th Street" style numbering
  is fine).
- Lanes with connectivity (`next`), turn lanes at big intersections, signals at major intersections (realistic
  cycles incl. protected lefts), pedGraph with crosswalks, lots with zoning by district (sizes realistic:
  houses 18x30 m, deco hotels 30x45 m, towers 40x60 m+), treeSlots (street palms every 10–15 m, median palms),
  parkingSpots (street parking, lots), pedSpawns, water polygons (ocean, bay, canals, marina basins), shoreline
  (seawall vs beach), landmarks (a set of named places with coordinates for shots, missions and the map).

## Geometry (all tiled per 200 m, merged and instanced, with LODs)
- Terrain: flat Florida land with gentle variation, beach profile falling into the sea, seabed that keeps dropping
  off-shore (nature's water shader reads depth from `groundHeight`), bay floor shallows, canal banks, seawalls with
  barnacle/algae line and weathered concrete caps.
- Roads: real intersections (no overlapping quads), curb returns with proper radii, crowned profile, lane markings
  (worn, double-yellow centre lines, white dashes, stop bars, crosswalks — continental/zebra, turn arrows, bike
  lanes, "ONLY" markings), raised pavement markers, manholes, storm drains, utility patches, speed humps in suburbs,
  road material variation (newer/older asphalt per segment). Use `game.materials` (asphalt family, paint, decals).
- Sidewalks 15 cm above road with real curbs, slab joints, ADA ramps with tactile pads at crossings, driveway cuts,
  grass verges, tree pits, medians with curbs and planting beds.
- Street furniture (instanced, all detailed models): cobra-head streetlights on concrete/aluminium poles, decorative
  deco lamp posts on Seabreeze, Florida-style traffic signals on horizontal mast arms with hanging heads and
  backplates (lit states from `signalState`, emissive + light grid), ped signals with countdown, street-name blades,
  stop/yield/speed/no-parking signs, hydrants, benches, bus shelters with ad panels (invented brands), trash and
  recycling bins, newspaper boxes, parking meters/pay stations, bollards, palm up-lights, utility poles with
  transformers and sagging wires (catenary curves), fire alarm boxes, bike racks, lifeguard-style beach access
  signs, fences, chain link around port.
- Route 9: elevated box-girder deck on hammerhead piers, jersey barriers, light poles, overhead gantry signs with
  invented destinations, ramps, the underside visible from streets below (soffit, drainage pipes, pigeons optional).
- Causeways: low trestle spans + high arch/hump navigation spans, railings, lamp posts, fishing spots.
- Register surfaces and colliders with `game.physics`; streetlights and signals as static lights (`nightOnly`).

## Shots
Help make the standard shots meaningful: post landmark coordinates + suggested camera positions for
`beach_drive, downtown_street, las_palmas_street, midtown_murals, port_cranes, suburb_street, highway,
causeway_sunset, traffic_intersection` on your board (engine wires them). Check your own work with
`?only=materials,env,city` and later the full game, close to the ground (1.7 m eye height) and from the air.

## Budget
≤ 450 draw calls, ≤ 1.5 M visible triangles, layout generation ≤ 1.5 s, geometry build ≤ 4 s.
