# Role: materials — Procedural PBR materials, textures & decals

You own `src/materials/**`. Every other visual agent builds with your library, so ship a first usable set early
(within ~45 minutes: the basic names below working, even if simple) and then make each one stunning.
Set `game.materials` per contract section 6.

## Texture generation
- GPU baking: render fragment shaders (fbm, ridged, Worley/cellular, domain warp, flow noise, crack networks,
  aggregate scatter, tile/brick/plank layouts) into render targets → albedo / normal / ORM (R = AO, G = roughness,
  B = metal) with mipmaps and anisotropic filtering. Normals derived from a height field (Sobel). Seamless tiling.
  1024–2048 px per set depending on quality. All sets baked in ≤ 4 s total at load; cache by name+params.
- **Anti-tiling for every ground/wall material**: stochastic hex tiling or texture-variation sampling + world-space
  macro variation (low-frequency tint, roughness, dirt) so no repeat is visible from a car or from 100 m up.
  Implement as an option of your materials (`opts.onBeforeCompile` through `game.render.prepareMaterial`).
- World-space / triplanar mapping option for terrain-like and box-UV'd geometry.

## Library (names are part of the contract; document each on your board with suggested texel density)
asphalt, asphalt_old, asphalt_patch, road_paint_white, road_paint_yellow, concrete, concrete_sidewalk, pavers,
curb, terrazzo, stucco (tint param: white, cream, salmon, mint, aqua, lemon, lavender, peach, sky), stucco_dirty,
brick, painted_block, plaster_peeling, wood_planks, boardwalk, metal_painted (colour), metal_brushed, chrome,
steel_rust, corrugated_metal (colour), galvanized, roof_barrel_tile, roof_shingle, roof_membrane, roof_gravel,
glass_clear, glass_tinted (blue/green/bronze/grey), glass_mirror, glass_block, sand_dry, sand_wet, grass, dirt,
mulch, rock, palm_bark, bark, leaf (alpha cards), foliage, rubber, tyre, plastic (colour), fabric (colour),
canvas_awning (stripes params), leather, car_paint (colour, metallic, flake), carbon, neon (colour, flicker),
emissive_screen, container_steel (colour), water_pool (handed to nature if they prefer their own).

## Special shaders (big realism wins, owned by you)
- `game.materials.make('window_interior', {...})`: interior parallax mapping ("interior mapping") for building
  windows: procedural room atlas (wall colours, floor, ceiling lights, furniture silhouettes, plants, TVs), random
  per window via instance/world-position hash, blinds/curtains at random openness, frame + glass reflection with
  Fresnel from the env map, rooms lit at night by `uNight` with warm/cool variety and occasional TV flicker,
  offices with ceiling grids for towers. `buildings` will use this everywhere — publish its exact usage (UVs per
  window, attributes) early and work with them.
- `car_paint`: clearcoat + metallic flake normal + orange-peel subtlety; dirt/dust mask param.
- `neon`: tube emissive with core/halo look, flicker option, intensity scaled by `uNight`.
- Decals: `game.materials.decals.add(kind, position, normal, size, rotation)` with instanced projected or mesh
  decals for oil stains, cracks, tyre marks, skid marks (gameplay will add these at runtime), graffiti tags
  (procedural letterforms, original), posters (invented brands), gum spots, leaves, sand drifts on roads near the
  beach, puddle masks, bullet holes, scorch marks. Must batch (a few draw calls for thousands of decals).

## Proof
`sandbox/materials.html` showroom: a grid of large tiles/spheres/wall sections for every material under env's sky
(or a neutral sky if env is not ready), at grazing angles and close-ups, at day and night. Screenshot it, look
hard at each, iterate. A material is done when a close-up could pass for a photo texture.

## Budget
≤ 4 s bake time, ≤ 600 MB GPU memory for all sets at high, minimal shader program variants.
