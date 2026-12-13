# PORT SOLANA — architecture contract (read fully before writing code)

> **2026-12-12 direction change:** the game is now set in the year 10,000 under the ASI MERIDIAN. `docs/DIRECTION_10K.md` is binding and overrides anything Florida-specific below. Contracts here (module shape, game object, IDs, budgets, harness) still apply.

An original open-world crime/driving game in the browser: a sun-drenched, humid, neon-lit South-Florida-style
coastal city called **Port Solana**. Photoreal look, third-person on foot and driving, traffic, pedestrians,
police, weapons, radio, day/night and weather. It runs in a desktop browser at **60 fps or more** (target
machine: RTX 5090, Edge, 1920x1080, `quality=high`).

This file is the contract between ten parallel agents. Code to it exactly. If the contract is missing
something you need, add a short proposal to your board file (`docs/board/<you>.md`) and work around it locally;
the orchestrator decides. Never edit another owner's files.

## 0. Hard rules

1. **Original IP only.** No names, logos, characters, map, music, UI style or slogans from Grand Theft Auto or
   any Rockstar game (no "GTA", "Vice City", "Leonida", "Lucia", "Jason", no pink-orange "VI" logo look). Our
   world, names, brands, characters and radio are invented. Real-world brands are not used either: invent them.
2. **Everything is made by our code.** No downloaded or AI-generated models, textures, HDRIs, images, fonts or
   sounds. Geometry, textures (generated on the GPU or CPU at load), animation, music and SFX are all procedural.
   UI uses system font stacks. The only third-party code allowed is **three.js and its official addons**
   (vendored in `vendor/three/`), plus dev-only tooling (`playwright`, `esbuild`) in `devDependencies`.
3. **Deterministic.** Use `game.rng(name)` (seeded) for anything that affects the world. No `Math.random()` in
   world generation (fine for transient VFX).
4. **60 fps.** Respect the budgets in section 9. Every module must hold its budget at `quality=high`.
5. **Photoreal or it does not ship.** Read `docs/ART_BIBLE.md`. The orchestrator reviews screenshots and sends work
   back until it looks real.
6. **Never break the build for others.** Your module is loaded in a try/catch; still, never throw at import
   time, never leave syntax errors on disk for long, and check the browser console in the harness before you
   report.
7. Do not run git commands that change state (commit, reset, checkout, stash, clean). The orchestrator commits
   checkpoints.

## 1. Repository layout and ownership

All paths below are relative to the repository root.

| Area id | Owner (agent) | Owns |
|---|---|---|
| `engine` | Engine & Integration lead | `index.html`, `package.json`, `vendor/**`, `src/main.js`, `src/core/**`, `src/render/**`, `tools/**`, `dist/**` |
| `env` | Sky, atmosphere & weather | `src/env/**` |
| `materials` | Procedural materials & textures | `src/materials/**` |
| `city` | City layout, roads & street furniture | `src/world/city/**` |
| `buildings` | Buildings & architecture | `src/world/buildings/**` |
| `nature` | Ocean, coast & vegetation | `src/nature/**` |
| `vehicles` | Vehicles (models, physics, lights, damage) | `src/vehicles/**` |
| `characters` | Humans, animation, player controller, camera | `src/characters/**` |
| `gameplay` | Traffic & ped AI, police, weapons, VFX, missions | `src/gameplay/**` |
| `uiaudio` | HUD, menus, map, phone, audio, radio | `src/ui/**`, `src/audio/**` |
| orchestrator | contract and reviews | `docs/*.md` (not `docs/board/`), `review/**` |

Everyone may create test pages in `sandbox/<area-id>*.html` and scratch output in `out/<area-id>/`.
Each agent writes only its own `docs/board/<area-id>.md` (status, the API it exposes, requests to others).
**Read the other boards** when you integrate with someone; they are the live source of truth on what exists.

## 2. Tech stack

- three.js, latest stable from npm, vendored by `engine` into `vendor/three/` (`three.module.js` + `examples/jsm`
  addons). `index.html` uses an import map: `"three": "./vendor/three/build/three.module.js"`,
  `"three/addons/": "./vendor/three/examples/jsm/"`. Import as `import * as THREE from 'three'`.
- `THREE.WebGLRenderer` (WebGL2). Not WebGPU (compatibility).
- Native ES modules, no build step for development. `tools/build.mjs` (esbuild) bundles everything into one
  self-contained `dist/PortSolana.html` that works from `file://`.
- Units: metres, seconds, radians. **Y up**, right-handed. **+X = east, -Z = north**.
- Models are authored facing **+Z**. `heading` = `object.rotation.y`; forward = `(sin h, 0, cos h)`.
- Colours in code are sRGB hex for UI, linear for shader maths; textures holding colour use
  `colorSpace = THREE.SRGBColorSpace`, data textures `NoColorSpace`.
- Right-hand traffic (US).

## 3. Module contract

Each area has `src/<area path>/index.js` with a default export:

```js
export default {
  name: 'city',
  async init(game) { /* build, register, set game.city = api */ },
  update(dt, game) {},       // optional, every frame, dt in seconds (clamped to 0.1)
  lateUpdate(dt, game) {},   // optional, after all updates
};
```

`src/main.js` loads modules **in this order** with dynamic `import()` inside try/catch (a failing module is
logged on screen and skipped): `materials, env, city, buildings, nature, vehicles, characters, gameplay, audio, ui`
(`audio` = `src/audio/index.js`, `ui` = `src/ui/index.js`, both owned by `uiaudio`).
`init` must report progress with `game.loading.progress(name, 0..1, label)`. Long CPU work must yield
(`await game.yieldFrame()`) so the loading screen animates. Per frame: all `update`s in load order, then all
`lateUpdate`s, then `game.onBeforeRender` callbacks, then render.

`?only=materials,env,city` loads just those modules (fast iteration). Modules must tolerate missing
dependencies: check `game.city`, `game.vehicles` etc. exist before using them.

## 4. The `game` object (created by `engine` in `src/core/`)

```js
game.THREE                 // the three namespace
game.renderer, game.scene, game.camera   // PerspectiveCamera fov 60, near 0.15, far 14000
game.params                // parsed URL params, see section 7
game.events                // on(type, fn), off(type, fn), emit(type, payload)
game.input                 // isDown(code), pressed(code) (edge, this frame), released(code), mouse {dx, dy, wheel,
                           // left, right, leftPressed, rightPressed}, pointerLocked, requestPointerLock(),
                           // action(name) -> bool for mapped actions (see section 8); gamepad optional
game.uniforms              // shared uniform objects {value}, see 4.1
game.render                // see 4.2
game.physics               // see 4.3
game.lod                   // helpers: game.lod.add(object, {levels:[{object, distance}], hysteresis}) or use THREE.LOD;
                           // game.lod.tileKey(x,z) for 200 m tiles; distance culling handled per frame
game.loading               // progress(name, frac, label)
game.profiler              // begin(name), end(name) — shown in ?perf=1 overlay per module
game.rng(name)             // deterministic PRNG fn -> [0,1), seeded by hash(name) ^ params.seed
game.time                  // { hours: 0..24 float, day: int, scale: game-minutes per real second (default 1),
                           //   paused: bool } — object created by engine, advanced by env
game.yieldFrame()          // Promise resolving next animation frame
game.onBeforeRender(fn)    // fn(dt, game) after all lateUpdates
game.debug                 // addShot(name, {pos:[x,y,z], target:[x,y,z], time?, weather?, setup?(game)}), shots map,
                           // freecam state; addToggle(label, fn) for the debug panel (F3)
game.state                 // 'loading' | 'title' | 'playing' | 'paused' | 'map'
// set by owners during init:
game.materials, game.env, game.city, game.buildings, game.nature, game.vehicles, game.characters,
game.player, game.gameplay, game.audio, game.ui
```

### 4.1 Shared uniforms (`game.uniforms`, all `{ value }` objects; engine creates, `env` drives most)

`uTime` (s, engine), `uCameraPos` (Vector3, engine), `uResolution` (Vector2, engine),
`uSunDir` (Vector3 world, towards sun), `uSunColor` (Color, linear, includes intensity), `uSkyAmbient` (Color),
`uMoonDir`, `uNight` (0 day .. 1 full night), `uWetness` (0..1 surface wetness), `uRain` (0..1 rain intensity),
`uPuddles` (0..1), `uWind` (Vector2 m/s), `uFogColor` (Color), `uFogDensity` (float), `uHazeHeight` (m),
`uExposure` (float). Anyone may read them in custom shaders.

### 4.2 Render (`game.render`, owned by `engine`)

- `prepareMaterial(material, opts)` — **every lit material you create (MeshStandardMaterial,
  MeshPhysicalMaterial, or custom ShaderMaterial using lights) MUST go through this before first use.** It chains
  `onBeforeCompile` to inject: cascaded shadows, aerial perspective / height fog (from env uniforms), global
  wetness & puddles (on up-facing surfaces; `opts.wetness: true|false`, default true for ground-ish materials,
  `opts.puddles` for roads/sidewalks), the static light grid (4.2.1), and dither-fade for LOD transitions
  (`opts.lodFade`). If you also need `onBeforeCompile`, pass `opts.onBeforeCompile(shader)` instead of setting it
  yourself. Returns the same material.
- `prepareObject(object3D)` — traverses and prepares materials not yet prepared, sets `castShadow/receiveShadow`
  defaults by `userData.shadow` (`'cast'|'receive'|'both'|'none'`).
- `quality` (`'low'|'medium'|'high'|'ultra'`) and event `quality:changed`. Read it to scale your detail.
- `composer` — post chain (owned by engine). Others may request passes on the board; engine adds them.
- `setExposure(ev)`, `envMap` (current PMREM environment texture, set by env via `game.render.setEnvironment(tex)`),
  `scene.environment` is set by engine from that.

#### 4.2.1 Lights
- `game.render.lights.addStatic({ position:[x,y,z], color, intensity, range, spot?: {direction:[x,y,z], angle, penumbra}, nightOnly:true })`
  — for streetlights, neon, shop windows, lamps. Evaluated cheaply in prepared materials via a clustered light grid;
  thousands are fine. Returns an id; `removeStatic(id)`.
- `game.render.lights.acquireDynamic(priorityFn)` — pooled real `THREE.PointLight`/`SpotLight` (max 12 total,
  shadowless) for headlights near camera, muzzle flashes, explosions, sirens. Returns handle
  `{light, release()}`; may return null when the pool is full.
- Night look relies on emissive materials + bloom + the light grid. Emissive intensities are in the same HDR
  space as the sun: see `ART_BIBLE.md` calibration.

### 4.3 Physics (`game.physics`, owned by `engine`; simple, fast, no library)

- Static colliders: `addBox({center:[x,y,z], half:[hx,hy,hz], rotY:0, tag})`,
  `addCylinder({center:[x,y,z], radius, halfHeight, tag})`. Buildings, walls, poles, trees, props register these.
- Walkable/drivable surfaces: `addSurfaceMesh(geometry, matrixWorld, {tag})` (triangles indexed into a grid/BVH).
  Terrain, roads, sidewalks, curbs (top faces), ramps, bridges, highway decks, parking-garage floors, roofs you can
  stand on. `addHeightField(fn(x,z)->y, bounds, {tag})` for a base terrain function.
- Queries: `groundAt(x, z, fromY=1e4)` → `{y, normal, tag}` of the highest surface at or below `fromY`;
  `raycast(origin, dir, maxDist, {static:true, surfaces:true, dynamic:true})` →
  `{point, normal, distance, tag, entity}` or null; `collideCircle(x, z, yMin, yMax, radius)` → push-out `{x, z}`
  for characters vs boxes/cylinders; `collideOBB(center, half, rotY)` → `{normal, depth, tag}[]` for vehicles.
- Dynamic entities (vehicles, peds) register for raycasts and proximity:
  `addDynamic(entity, {type:'vehicle'|'ped'|'prop', radius, getAABB(out)})`, `removeDynamic(entity)`,
  `queryDynamic(x, z, radius, type?)`.
- Water: `game.city.isWater(x,z)` and `seaLevel` (0). Vehicles sink, characters swim or respawn (owners decide).

## 5. World data contract (`game.city`, owned by `city`; consumed by everyone)

Macro geography is fixed (so all agents can work in parallel). The map is 3.2 x 3.2 km:
x, z in [-1600, 1600]. Sea level y = 0, land is mostly flat at y ≈ 1.2–2.5 m (Florida), beach slopes into the sea.

| District id | Name | Rough area | Character |
|---|---|---|---|
| `deco_beach` | Solana Key — Seabreeze Avenue | barrier island x 850..1130, z -1500..1500; beach x 1130..1260 | pastel Streamline/Art-Deco hotels facing the beach, neon at night, palms, boardwalk, lifeguard towers |
| ocean | Atlantic | x > ~1250 | open sea to the horizon |
| bay | Coral Bay | x 550..850 | calm turquoise bay with two causeways (z ≈ -500 and z ≈ 700), bascule-free high-arch middle spans, small islands with mansions |
| `downtown` | Centro | x 0..550, z -700..150 | glass & concrete towers 60–260 m, bayfront park + promenade, marina (x 470..550, z -250..50) |
| `las_palmas` | Las Palmas | x -650..0, z -700..500 | colourful 1–4 storey shops/apartments, murals, awnings, cafecitos, laundromats, corner markets |
| `midtown` | Midtown Arts | x -650..550, z 150..1000 | converted warehouses, murals/graffiti, lofts, rooftop bars, a stadium-scale landmark |
| `port` | Solana Docks | x -300..550, z -1600..-850 | container stacks, gantry cranes, warehouses, a cruise terminal, rail spur |
| `suburb` | Coral Gardens | x -1600..-750 | single-family stucco houses with barrel-tile roofs, pools, lawns, canals with boats, cul-de-sacs |
| highway | Route 9 | elevated N–S at x ≈ -700 (y 9–12 m) with an E–W spur along z ≈ 250 into downtown, ramps and an interchange | concrete pier columns, barriers, overhead signs |
| `wetland` | Glades Edge | x < -1500 and south-west corner | sawgrass, cypress, mangrove; horizon fill |
| north/south ends | | | fade into suburbs/water; map edge hidden by water, wetland, haze |

Player spawn: on Seabreeze Avenue sidewalk outside a deco hotel, facing south along the avenue, golden hour.

```js
game.city = {
  bounds: {minX:-1600, maxX:1600, minZ:-1600, maxZ:1600}, seaLevel: 0,
  groundHeight(x, z),        // base terrain/water bed height (no bridges/buildings)
  surfaceAt(x, z),           // 'road'|'sidewalk'|'crosswalk'|'grass'|'sand'|'water'|'lot'|'plaza'|'bridge'|'highway'
  isWater(x, z),
  districts: [{id, name, polygon:[[x,z],...]}],
  roads: {
    nodes: [{id, x, y, z, kind:'intersection'|'end'|'joint', signal:bool}],
    edges: [{id, from, to, points:[[x,y,z],...], width, lanesFwd, lanesBack, laneWidth:3.4, sidewalk:{left, right},
             kind:'avenue'|'street'|'alley'|'highway'|'ramp'|'causeway'|'beach_drive'|'service', speedLimit /*m/s*/,
             elevated:bool, median:bool, parking:{left:bool, right:bool}}],
    lanes: [{id, edge, dir:1|-1, index, points:[[x,y,z],...], next:[laneId,...], speedLimit}],  // right-hand traffic
    signalState(nodeId, edgeId) -> 'green'|'yellow'|'red',   // city runs the light cycles
    nearestLane(x, z) -> {lane, t, distance},
  },
  pedGraph: {nodes:[{id,x,y,z}], edges:[{a,b,width,crosswalk:bool,signalNode?}]},  // sidewalks/crosswalks/plazas
  lots: [{id, district, polygon:[[x,z],...] /*CCW, mostly convex*/, front:{edge, side, point:[x,z], dir:[x,z]},
          zoning:'highrise'|'midrise'|'deco_hotel'|'shop'|'apartment'|'house'|'mansion'|'warehouse'|'parking'|
                 'garage'|'gas_station'|'park'|'plaza'|'beach_club'|'marina'|'container_yard'|'landmark'|'vacant',
          heightHint:[min,max], groundY, seed}],
  treeSlots: [{x, y, z, kind:'street_palm'|'median_palm'|'street_tree'|'hedge'}],  // nature fills these
  parkingSpots: [{x, y, z, heading, kind:'street'|'lot'|'driveway'}],
  pedSpawns: [{x, y, z}], landmarks: [{id, name, x, z}],
  water: {bay:[[x,z],...], ocean:[[x,z],...], canals:[[[x,z],...],...], marinaBasins:[...]},
  shoreline: [[x,z],...][],   // polylines of the land/water edge (seawall vs beach flagged per segment)
  spawns: {player:{x,y,z,heading}},
};
```

**Publish the data early.** `city` must put a working `src/world/city/layout.js` (pure data/logic, no THREE
dependency, `export function generateLayout(seed)`) on disk in its first hour and say so on its board, so
`buildings`, `nature`, `gameplay` and `characters` can build against real data. Until then they may use a small
local stub that has the same shape.

Who builds what on the ground: `city` = terrain mesh, seawalls, roads, curbs, sidewalks, crosswalks, lane paint,
medians, alleys, street furniture (streetlights, traffic lights, signs, hydrants, benches, bins, bus stops, poles
and wires, manholes, drains), highway, bridges, causeways. `buildings` = everything inside building lots (buildings
plus driveways, private pools, fences, parking lots, gas-station canopies, container yards, cranes). `nature` = sea,
bay and canal water surfaces, beach dressing (dunes, sea oats, umbrellas, loungers, lifeguard towers, boardwalk),
all vegetation (fills `treeSlots`, `park` lots, lawns, wetlands), boats at moorings, birds. `env` = sky, clouds,
sun, moon, stars, lighting, fog, rain, lightning, time and weather. `vehicles` = all vehicles.
`characters` = all humans + the player + the camera. `gameplay` = everything that moves by AI + combat + VFX.

## 6. Other cross-module APIs

```js
// materials
game.materials.get(name, opts?) -> prepared THREE material (shared, do not mutate; use .clone() if needed)
game.materials.make(name, opts) -> new material (e.g. car paint colour, stucco tint, emissive neon colour)
game.materials.texture(name) -> {map, normalMap, ormMap /*R=AO G=rough B=metal*/, scale}
game.materials.list() -> names
game.materials.decals -> {add(kind, position, normal, size, rotation)}  // oil stains, cracks, graffiti, posters...

// env
game.env.setTime(hours), game.env.setWeather('clear'|'cloudy'|'overcast'|'rain'|'storm', transitionSeconds)
game.env.weather, game.env.sunDirection, game.env.isNight()
// events: 'env:time' {hours}, 'env:weather' {weather}, 'env:lightning' {position, intensity}

// vehicles
game.vehicles.types -> ['sedan','compact','taxi','police','suv','pickup','sports','muscle','supercar','van','bus',
                        'motorbike','boat_speed', ...]
game.vehicles.spawn(type, {position:[x,y,z], heading, color?, parked?, seed?}) -> vehicle
game.vehicles.remove(vehicle); game.vehicles.list (array)
vehicle: {id, type, object, position(Vector3), quaternion, velocity(Vector3), speed /*m/s*/, heading,
          controls:{throttle 0..1, brake 0..1, steer -1..1, handbrake bool, horn bool},
          playerControlled:bool  // when true, vehicles module maps game.input to controls itself
          health 0..1000, engineRunning, lights:{head, brake, indicatorL, indicatorR, siren},
          driver, passengers, seatPosition(i) -> world Vector3, doorPosition(side) -> world Vector3,
          enter(character, seat), exit(character), damage(amount, point, impulse), explode(), wheels[]}
// events: 'vehicle:collision' {vehicle, other, impulse, point}, 'vehicle:hitPed' {vehicle, ped, speed},
//         'vehicle:destroyed' {vehicle}

// characters
game.characters.create({seed, sex?, age?, outfit?, role:'ped'|'player'|'police'|'gang', lod?}) -> character
character: {object, position, heading, velocity, alive, health, role,
            setMove(dirX, dirZ, speed /*0 idle .. 1.5 walk .. 3.5 jog .. 6 sprint m/s*/), setLook(target),
            play(action /*'punch','shoot','aim','reload','enterCar','exitCar','fall','die','wave','talkPhone','hands_up','cower'*/),
            setAim(bool, target), ragdoll(impulse), equip(weaponModel|null), remove()}
game.characters.peds (array), game.characters.crowd  // cheap far-LOD crowd rendering, used by gameplay
game.player = {character, object, position, velocity, heading, mode:'foot'|'vehicle', vehicle,
               health 0..100, armor 0..100, money, wanted 0..5, weapon:{id, ammo, clip}, weapons:[...],
               controlsEnabled: bool}
// characters owns: the player avatar, on-foot controller (walk/run/sprint/jump/climb small ledges/vault),
// entering/exiting vehicles (calls vehicle.enter/exit + animations), and the camera rig (orbit third-person on
// foot, chase cam in vehicles, aim over-shoulder, cinematic idle). Gameplay owns health damage, wanted, money.

// gameplay
game.gameplay = {traffic, peds, police, weapons, vfx, missions}
game.gameplay.vfx.spawn(kind, position, opts)  // 'muzzle','impact_concrete','impact_metal','spark','smoke',
                                               // 'tire_smoke','explosion','fire','water_splash','dust','glass'
// events: 'player:damaged', 'player:died', 'wanted:changed' {level}, 'money:changed', 'mission:*', 'weapon:fired'

// ui / audio
game.ui.toast(text, seconds), game.ui.subtitle(text, seconds), game.ui.setObjective(text), game.ui.bigMessage(title, sub)
game.audio.play(name, {position?, volume?, pitch?}) -> handle; game.audio.radio {station, next(), off()}
game.audio.attachLoop(name, object3D, paramsFn)  // engine loops, sirens, ambience
```

## 7. URL parameters (engine parses, everyone honours)

`seed=1` · `time=17.8` (hours) · `weather=clear|cloudy|overcast|rain|storm` · `quality=low|medium|high|ultra`
(default high) · `cam=x,y,z,tx,ty,tz` (fixed debug camera) · `shot=<name>` (registered bookmark) · `freecam=1`
(noclip fly camera: WASD/QE, mouse, shift fast) · `only=a,b,c` · `perf=1` (fps, frame ms, draw calls, triangles,
per-module ms) · `bench=1` (automation mode: no title screen, no pointer lock needed, HUD hidden unless `hud=1`,
sets `window.__READY__ = true` after load + 30 rendered frames, exposes `window.__GAME__` and `window.__STATS__`)
· `nohud=1` · `spawn=x,z` (player spawn override) · `vehicle=<type>` (start in a vehicle).

## 8. Controls (actions mapped by engine input; owners implement behaviour)

WASD move/drive · mouse look (pointer lock) · Shift sprint / (in car) nothing · Space jump / handbrake ·
F or Enter enter/exit vehicle · LMB attack/shoot · RMB aim · R reload · Q/E cycle weapon · 1–5 weapon slots ·
H horn / siren (police) · L headlights · C camera distance · V first-person toggle (optional) · M full map ·
Tab radio next station (in car) · T / Shift+T time +1 h / -1 h (dev, also in pause menu) · Y weather cycle (dev) ·
P or Esc pause · F3 debug panel · F2 photo mode (hides HUD, free camera, depth of field).

## 9. Performance budgets (1920x1080, quality=high, RTX 5090, Edge; measured with `?perf=1`)

Frame: ≥ 60 fps everywhere, 1 % low ≥ 50 fps. CPU per frame ≤ 8 ms total. Visible draw calls ≤ 2500,
visible triangles ≤ 8 M, GPU memory ≤ 3 GB, load to playable ≤ 25 s.

| Area | draw calls | triangles (visible) | CPU ms/frame |
|---|---|---|---|
| env (sky, clouds, rain) | 30 | 0.2 M | 0.5 |
| city (roads, furniture) | 450 | 1.5 M | 0.5 |
| buildings | 700 | 2.5 M | 0.5 |
| nature (water, vegetation) | 400 | 1.5 M | 0.8 |
| vehicles (up to 60 active, 150 parked) | 350 | 1.2 M | 1.5 |
| characters (up to 80 full + 300 crowd) | 300 | 0.8 M | 1.5 |
| gameplay (AI, VFX) | 150 | 0.2 M | 1.5 |
| ui + audio | – | – | 0.5 |

Tools for staying in budget: `InstancedMesh`, `BatchedMesh`, merged geometry per 200 m tile, 2–4 LOD levels with
dither cross-fade (no visible popping within 150 m), impostors/cards for far trees and far buildings, texture
atlases and array textures, frustum culling (keep bounding spheres correct), shadow casting only where it
matters (`userData.shadow`), no per-frame allocations in hot loops.

## 10. Harness (owned by `engine`; everyone uses it)

- `npm install` once at the root (engine adds `playwright` + `esbuild` as devDependencies).
- `node tools/shoot.mjs --shots beach_drive,downtown_street [--params "time=20.5&weather=rain"] [--only city,env]
  [--w 1920 --h 1080] [--out out/<you>/shots] [--warm 4]` — starts its own static server on a free port, opens Edge
  (real GPU, verified via the WebGL renderer string), loads `index.html?bench=1&shot=…`, waits for
  `__READY__` + warm-up seconds, saves PNGs, measures FPS over 5 s, and prints a JSON report (fps avg, 1 % low,
  frame ms, draw calls, triangles, per-module ms, console errors). Use `--cam x,y,z,tx,ty,tz` for an ad-hoc view.
- `node tools/bench.mjs` — scripted fly-through and drive-through of the whole map, FPS report per segment.
- `node tools/build.mjs` — `dist/PortSolana.html` single file.
- Standard shots (registered by engine in `src/core/shots.js` from city landmarks; owners may add their own via
  `game.debug.addShot`): `beach_drive`, `beach_sand`, `deco_neon_night`, `downtown_street`, `downtown_aerial`,
  `skyline_from_bay`, `marina`, `las_palmas_street`, `midtown_murals`, `port_cranes`, `suburb_street`, `highway`,
  `causeway_sunset`, `rain_street_night`, `car_closeup`, `character_closeup`, `crowd_sidewalk`, `traffic_intersection`.
- Look at your screenshots yourself (open the PNG files) before you report anything as done. Several agents share
  one GPU, so FPS numbers taken while others run are noisy; the engine lead and orchestrator do the
  authoritative perf passes.

## 11. Board protocol

`docs/board/<area-id>.md`, kept short and current:

```
## Status: <one line>  (updated <time>)
## API I expose (what exists now)
## What I need from others (name the owner)
## Known issues
```

When you finish a round, your final message to the orchestrator must list: what you built, files, the API, the
shot names + PNG paths you checked, perf numbers for your area, and known gaps.
