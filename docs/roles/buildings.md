# Role: buildings — Procedural architecture

You own `src/world/buildings/**` and `game.buildings`. You fill every building lot in `game.city.lots` (contract
section 5). Until `city` publishes `layout.js`, build against a local stub of the same shape (a few lots per
zoning) so you are never blocked; switch as soon as their board says it is ready.

## Architecture kit (each zoning gets a parametric generator with lots of variety; seed = lot.seed)
- `deco_hotel` (the signature look): Streamline Moderne and Art Deco — rounded corners, eyebrow sunshades over
  windows, racing stripes / speed lines, porthole windows, glass block, a tall vertical fin or spire with the
  hotel name in neon, keystone/coral-stone trim, terrazzo porch with steps, a front terrace with café tables and
  umbrellas, pastel paint with white trim, flat roofs with parapets. Invented names only.
- `highrise`: glass curtain-wall towers (mullion grid, spandrel bands, vertical fins), concrete condo towers with
  deep balconies and glass railings, podiums with parking and retail, setbacks, distinctive crowns, rooftop
  mechanical, helipads, aircraft warning lights blinking at night. One signature supertall downtown (~260 m).
- `midrise` / `apartment`: stucco offices, garden apartments with exterior walkways and stairs, balconies with
  laundry and plants, AC units in windows, hurricane shutters.
- `shop`: storefronts with display windows (visible interiors via window_interior or a shop variant), awnings
  (striped canvas), invented signage (cafecito, botanica, laundromat, pharmacy, cell phone repair, pawn, cigar,
  liquor, bodega), roll-up security shutters (some down at night), painted murals on side walls in Las Palmas.
- `house` / `mansion`: Mediterranean-revival and mid-century ranch houses, barrel-tile and flat roofs, garages,
  driveways with pavers, pools with decks and screened lanais, privacy hedges (ask `nature` or plant your own
  planter boxes), fences, gates, mailboxes, bay-island mansions with docks.
- `warehouse`: sawtooth and bow-string roofs, roll-up doors, loading docks, corrugated walls, murals in Midtown.
- `garage` / `parking`: open parking structures with ramps and (parked cars come from gameplay via
  `parkingSpots`), surface lots with striping and wheel stops.
- `gas_station`: canopy with lights, pumps, convenience store — original brand.
- `container_yard` / port: stacks of corrugated containers in many colours and liveries (invented lines), gantry
  cranes (big, iconic), reach stackers, warehouses, a cruise terminal with a huge docked cruise ship (big,
  detailed, lit windows at night).
- `marina` / `beach_club` / `landmark`: marina office, dock-master, a midtown arena/stadium landmark, a beach
  club, a lifeguard HQ.
- Rooftops: AC units, ducts, water tanks, antennas, dishes, solar panels, rooftop bars with string lights.

## Surfaces
Use `game.materials` (stucco tints, glass, concrete, metal, roof tiles, neon, `window_interior`). Windows are
**recessed** with frames, sills and the interior-parallax shader; nothing is a flat texture of windows on a box.
Base grime, water stains below sills, sun-fade, rust streaks on metal. Night: random lit windows, shop lights,
neon signage with static lights in the light grid.

## Performance
Merge or `BatchedMesh` per 200 m tile and material; 3 LODs: near (full detail), mid (simplified facades, same
silhouettes), far (box + baked facade impostor texture, skyline must still look rich from the causeway and
highway). No popping inside 150 m. Register a few `addBox` colliders per building (not per window).
Budget ≤ 700 draw calls, ≤ 2.5 M visible triangles, build time ≤ 6 s.

## Shots
`deco_neon_night`, `beach_drive`, `downtown_street`, `downtown_aerial`, `skyline_from_bay`, `las_palmas_street`,
`midtown_murals`, `port_cranes`, `suburb_street` plus close-ups of your best facades. Street-level shots at 1.7 m
are what players see most: make those flawless.
