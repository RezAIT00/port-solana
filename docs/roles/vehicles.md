# Role: vehicles — Vehicle models, physics, lights & damage

You own `src/vehicles/**` and `game.vehicles` (contract section 6). Cars fill every frame of a driving game: they
must look like real cars at 1 m and drive with weight.

## Models (procedural, no external meshes)
- A body generator from profile/section curves per class producing smooth, subdivided shells with real proportions
  (wheelbase, overhangs, greenhouse, beltline, wheel arches), panel gaps as geometry or normal grooves, separate
  doors/hood/trunk (doors open for enter/exit), bumpers, grilles, mirrors, wipers, handles, badges (invented
  brands), licence plates (invented), exhaust tips, antenna.
- Light clusters with lens geometry and inner reflectors; emissive states for head, brake, reverse, indicators;
  police light bar with LED patterns; taxi roof sign.
- Glass with tint and reflections; **modelled interiors** (seats, dashboard, steering wheel, gauges, centre console)
  visible through glass; drivers sit in them (characters provide the driver; you expose seat transforms).
- Wheels: multi-spoke rims with depth, brake discs + calipers, tyres with sidewall bulge and tread, correct
  steering and suspension travel, spin with motion blur look at speed.
- Classes: compact, sedan, taxi (original livery), police (original "Port Solana Police" livery), suv, pickup, van,
  bus (original transit livery), sports, muscle, supercar, motorbike, and a drivable speedboat for the bay/ocean.
  Also a police helicopter (simple flight model for gameplay's pursuits at 4+ stars) if time allows.
- Variety: real-world colour distribution (white, black, silver, grey dominant; reds, blues, the occasional
  pastel or teal for Florida), seed-driven trims, rims, roof racks, dirt and sun-fade.
- `car_paint` from `game.materials` (clearcoat, flake), chrome, rubber, plastic, glass.

## Physics & feel
- Raycast vehicle: per-wheel suspension (spring, damper, anti-roll), tyre model with slip ratio/angle (Pacejka-lite),
  weight transfer, engine torque curve, automatic gearbox with believable shifts, differential, brakes, handbrake
  slides, light arcade assists (yaw stability, counter-steer help), top speeds per class, downforce for fast
  classes, motorbike lean, boat buoyancy and planing.
- Collisions: vs static colliders (`physics.collideOBB`) and vs other vehicles (OBB impulses with friction),
  curb mounting, ground following on bridges/ramps via `physics.groundAt`; `vehicle:collision` / `vehicle:hitPed`
  events; peds are pushed (characters/gameplay handle the reaction).
- Damage: vertex deformation near impacts (crumple), detachable bumper/hood optional, broken lights and shattered
  side glass, smoke at low health, fire then `explode()` (ask gameplay's vfx for fire/explosion, or emit events).
- Player driving when `playerControlled`: keyboard + gamepad, smooth steering with speed-sensitive lock, a feel
  between arcade and sim (weighty, fun, drifts on handbrake). Expose speed, rpm, gear, slip per wheel (audio uses
  them for engine and tyre squeal), and skid-mark spawn points (gameplay or you add decals).
- Lights at night: emissive lenses + bloom, dynamic spot lights for the nearest few headlights via
  `game.render.lights.acquireDynamic`, cheap light-cone/ground-pool quads for the rest.

## Performance
3 LODs + far impostor; parked cars can be static/instanced until disturbed. Up to 60 simulated + 150 parked:
≤ 350 draw calls, ≤ 1.2 M visible triangles, ≤ 1.5 ms CPU (simulate far cars at reduced rate).

## Proof
`sandbox/vehicles.html` showroom turntable under env's sky (day + night, lights on) and a test track. Shots:
`car_closeup`, `traffic_intersection`, plus per-class close-ups. Drive them yourself in the harness (scripted
inputs) and check the motion looks right (wheels on the ground, no jitter, body roll, pitch on braking).
