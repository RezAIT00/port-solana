# Role: gameplay — AI, police, weapons, VFX & missions

You own `src/gameplay/**` and `game.gameplay` (contract section 6). You make the city alive and the game playable.
Build against `game.city`, `game.vehicles`, `game.characters` as they appear (check their boards); use local stubs
until then so you are never blocked.

## Traffic
Spawn/despawn cars around the player (radius ~350 m, density by district/time of day: busy downtown at rush hour,
cruising on Seabreeze at night, quiet suburbs), parked cars on `parkingSpots` (via `vehicles.spawn(..., {parked})`).
Lane following with smooth pure-pursuit steering, IDM car-following, signal obedience (`signalState`), turning at
intersections with right-of-way, lane changes, buses stopping at shelters, taxis, honking, reactions to the player
(brake, swerve, flee from gunfire, road rage), crashes handled gracefully (back up, drive around). Respect the
vehicles' physics (you set `controls`, you do not teleport).

## Pedestrians
Spawn/despawn on `pedGraph`/`pedSpawns`, crowds denser downtown and on Seabreeze at night, beachgoers on the sand
(walk, jog, sunbathe, play volleyball), groups that chat, phone talkers, joggers, dog-free is fine. Cross at
crosswalks on walk signals, wait at curbs, avoid each other (simple steering + local avoidance), react: flee from
gunfire/explosions, dive away from cars, cower, some call the police (wanted +1), some fight back. Use
`characters.crowd` for far peds.

## Police & wanted
0–5 stars with original UI (ask uiaudio). Crimes: assault, hit-and-run, car theft seen, shooting, killing cops.
Police respond with cars (sirens, lights), officers on foot, pursuit AI (intercept, ram, PIT, roadblocks from 3
stars, spike strips optional, helicopter at 4+ if vehicles provides one), search phase with vision cones (show on
minimap via ui), lose the stars by breaking line of sight for long enough, busted/down states → respawn at
police station / hospital with fees (original wording, no "Wasted/Busted").

## Weapons & combat
Fists, pistol, SMG, shotgun, assault rifle — detailed procedural weapon models (you build them), hitscan with
tracers, muzzle flash (dynamic light), shell ejection, recoil + spread, aim assist (light, for mouse), impacts with
surface-specific particles and decals (`materials.decals`), glass breaking, vehicle damage, ragdoll impulses,
weapon pickups and ammo, cover-less but responsive third-person shooting. Health/armour pickups.

## VFX (`game.gameplay.vfx.spawn(kind, position, opts)`)
GPU particle system with soft particles (depth fade), lit by sun/ambient (normal-mapped sprite sheets generated
procedurally), sorted cheaply: muzzle, impacts (concrete/metal/glass/water/dirt), sparks, smoke, tyre smoke and
skid marks, exhaust puffs, fire, explosions (fireball, debris, smoke column, shockwave, light, camera shake),
water splash, dust, glass shards, a light, tasteful amount of blood. Budget-capped.

## Missions & activities
A short original story arc (3–5 missions with dialogue via `game.ui.subtitle`) showcasing driving, a chase, a
shoot-out and a beach-side finale; mission markers (glowing ground rings / beams), checkpoints, timers, rewards.
Side stuff: money pickups, hidden packages, stunt ramps, taxi fares optional. Save/load in localStorage.

## Performance
≤ 150 draw calls (VFX), ≤ 1.5 ms CPU total for AI with 60 cars and 80 near peds (update far agents at reduced rate,
spatial hashing, no allocations per frame).

## Proof
Shots `traffic_intersection`, `crowd_sidewalk`, plus your own action shots (gunfight, explosion, police chase).
Run scripted scenarios in the harness (spawn a chase, fire weapons) and capture frames.
