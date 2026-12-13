# Role: uiaudio — Interface, map & all audio

You own `src/ui/**`, `src/audio/**`, `game.ui`, `game.audio` (contract section 6).

## UI (DOM/CSS/canvas overlays, system fonts only, original design — nothing that looks like a Rockstar UI)
- Title screen "PORT SOLANA" with an original logotype built in CSS/SVG/canvas, the live 3D city behind it (ask
  characters for the cinematic camera mode), "press any key" → pointer lock + audio unlock + start. Restyle the
  engine's loading screen via your CSS if you want (coordinate on boards).
- HUD: minimap/radar (rendered from `game.city` roads, water, districts into canvas; rotates with camera; blips for
  player, waypoint, mission markers, police with search cones, shops), health and armour, wanted stars (original
  icon design), money with counting animation, weapon icon + ammo (icons drawn procedurally), speed/gear when
  driving (subtle), radio station toast, objective line, subtitles, toasts, mission-passed / failed big messages,
  area name toasts when entering a district, damage vignette.
- Full map (M): pan/zoom, district names, roads, water, landmarks, legend, set waypoint → GPS route (A* on
  `city.roads`) drawn on map and minimap.
- Pause menu: resume, map, settings (quality preset, render scale, mouse sensitivity, invert Y, FOV, volumes, time
  of day slider, weather, subtitles), controls page, credits. Photo mode panel (F2). Respect `bench=1`/`nohud=1`.
- Polished motion: easing, no jank, readable over bright and dark scenes (subtle shadows/backdrops).

## Audio (WebAudio, everything synthesised)
- Engine: mixer buses (master, sfx, ambience, music/radio, ui, dialogue) with a limiter; HRTF panners for near
  sources, distance attenuation, occlusion-lite low-pass, Doppler-ish pitch for passing cars; convolution reverb
  with procedurally generated impulse responses (street canyon, open beach, tunnel/under-highway, interior).
- Vehicles: per-class engine sound synthesised from rpm/throttle/load (additive harmonics + noise, intake and exhaust
  layers, turbo/whine for sports, idle burble for muscle, diesel clatter for the bus), gear shift dips, backfire
  pops, tyre squeal from slip, skids, impacts by force, horns (dual-tone), police sirens (wail/yelp/hi-lo),
  door open/close, boat engine + hull slap.
- Combat & world: gunshots per weapon (transient + body + tail into the reverb), shell casings, impacts by surface,
  glass break, explosions with sub-bass and debris, footsteps by surface and pace, punches, UI sounds.
- Ambience by location/time/weather: city traffic bed, ocean surf (by distance to `city.shoreline`), wind in palms,
  gulls and boats by day, insects and frogs at night, crowd murmur near peds, rain on surfaces, thunder from
  `env:lightning` with distance delay.
- **Radio** (in vehicles; Tab to switch): 4 original stations with endless generative music that actually sounds
  good — produced, mixed, with arrangement (intro, verses, drops, breakdowns), not beeps. E.g. a synthwave/outrun
  station, a reggaeton/dembow-flavoured latin station, a Miami-bass / hip-hop station, a chill tropical-house
  station. Station idents/jingles (melodic, no fake speech needed). Music keeps playing (time-continuous) while
  you are on foot so switching back resumes mid-song.

## Proof
`sandbox/audio.html` with buttons for every sound + radio stations (render short WAV clips offline with
`OfflineAudioContext` into `out/uiaudio/` and listen-check them by analysing spectra/levels), HUD screenshots in the
harness over day and night shots (`?hud=1`).

## Performance
≤ 0.5 ms CPU per frame for UI + audio scheduling; minimap redraw throttled; no layout thrash.
