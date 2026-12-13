# Role: engine — Engine, rendering pipeline & integration lead

You own `index.html`, `package.json`, `vendor/**`, `src/main.js`, `src/core/**`, `src/render/**`, `tools/**`,
`dist/**`. Nine other agents are starting **right now** and code against `docs/ARCHITECTURE.md`. You are on their
critical path: ship the skeleton first, then make it excellent.

## Phase A — skeleton, within your first ~30 minutes (others are waiting on it)
1. `package.json` (`"type":"module"`, devDependencies `playwright`, `esbuild`; scripts `shoot`, `bench`, `build`),
   `npm install`, install `three` (latest stable), copy `build/` and `examples/jsm/` into `vendor/three/` (runtime
   never reads node_modules). Note the version on your board.
2. `index.html` with the import map, a canvas, a tasteful loading screen (original, minimal, premium), and
   `src/main.js` loading modules exactly per contract section 3 (dynamic import, try/catch, on-screen error list,
   `?only=`).
3. `src/core/` with every `game.*` field from contract section 4 (real implementations where quick, working stubs
   otherwise): events, input (pointer lock, action map from section 8), rng, time object, loading, profiler,
   yieldFrame, onBeforeRender, debug (shots + freecam + F3 panel), params (section 7), `__READY__/__GAME__/__STATS__`.
4. `tools/shoot.mjs` exactly as in contract section 10: own static server on a free port, Edge via Playwright
   (`channel:'msedge'`), real GPU (assert the unmasked WebGL renderer string contains NVIDIA; try new headless with
   ANGLE D3D11 first, fall back to a headed off-screen window), uncapped frame rate for measurement
   (`--disable-gpu-vsync --disable-frame-rate-limit`), `--shots`, `--cam`, `--params`, `--only`, `--w/--h`,
   `--out`, `--warm`, JSON report with fps avg / 1 % low / frame ms / draw calls / triangles / per-module ms /
   console errors + page errors. Several agents will run it at once: no fixed ports, no shared temp files.
5. Post "skeleton ready" + exact usage on `docs/board/engine.md`.

## Phase B — renderer that looks like a photograph
- `WebGLRenderer` (WebGL2, antialias off when post AA is on), `SRGBColorSpace` output, physical lights, filmic tone
  mapping (evaluate AgX vs ACES on real shots; pick per the art bible), exposure from `game.uniforms.uExposure`.
- HDR post chain on half-float targets: ground-truth AO (GTAO or a high-quality SSAO, half res, bilateral upsample),
  physically-based bloom (dual-filter / mip-chain, energy-conserving, threshold-free with low intensity), TAA with
  jitter + neighbourhood clamping + motion-vector or depth reprojection (fallback SMAA at medium/low), filmic
  extras kept subtle (vignette, grain, very light chromatic aberration), a procedural 3D LUT grade
  (warm highlights / teal shadows, adjustable), optional camera motion blur at speed (quality >= high), depth of
  field for photo mode, a pass slot for env's god rays / lens flare. Expose `game.render.composer` and a clean way
  for others to request passes.
- Cascaded shadow maps (3–4 cascades, stable texel snapping, PCF/PCSS-ish soft edges, cascade blend, distance up to
  ~600 m at high), sun direction from `uSunDir`.
- `prepareMaterial` / `prepareObject` per contract 4.2: chain onBeforeCompile and inject CSM, aerial perspective +
  height fog (uniforms from env; coordinate the formula with env on the boards), wetness & puddles (darkening,
  roughness drop, flat-normal puddles with raindrop ripple normals when `uRain` > 0), static clustered light grid,
  LOD dither fade, plus `opts.onBeforeCompile` passthrough. Shader keys must keep program count small (cache by
  feature set), compile asynchronously where possible (`compileAsync`) to avoid hitches.
- Lights (4.2.1): a clustered/tiled grid (data texture of light records + per-cell index lists, updated when lights
  change, evaluated in prepared materials, `nightOnly` scaled by `uNight`); dynamic pool of ≤ 12 real lights.
- Dynamic resolution scaling to hold 60 fps (render scale 0.7–1.0 from smoothed GPU/frame time), plus quality
  presets low/medium/high/ultra.

## Phase C — core systems
- Physics per contract 4.3: uniform grid / BVH for static boxes and cylinders, triangle grid for surfaces, fast
  `groundAt`, `raycast`, `collideCircle`, `collideOBB`, dynamic entity registry with spatial hash. Unit-test it in
  node (`tools/test-physics.mjs`).
- LOD helper (distance + hysteresis + dither fade hooks), per-200 m tile keys.
- `?perf=1` overlay: fps, frame ms (CPU and GPU via `EXT_disjoint_timer_query_webgl2` when available), draw calls,
  triangles, programs, textures, geometries, per-module update ms, render scale.
- `src/core/shots.js`: the standard shots from contract 10, positioned from `game.city.landmarks` when present
  (fallback coordinates from the district table). Make every standard shot frame something worth looking at.
- `tools/bench.mjs` (fly-through + drive path across all districts, per-segment fps) and `tools/build.mjs`
  (esbuild bundle + inline everything into `dist/PortSolana.html`, works from file://).

## Integration lead duties (ongoing, from the moment others land code)
- Run the full game (all modules) at least every 30–45 minutes. Keep an **Integration** section on your board:
  per module load status, console errors, frame cost, and draw calls/triangles, with requests addressed to owners.
- You may not edit others' files, but you own `main.js` glue: order, error isolation, the frame loop. If two modules
  disagree on the contract, write the conflict on your board and propose the fix; the orchestrator rules.
- Do the authoritative performance passes with `tools/bench.mjs` and report the worst segments and their causes.

## Done means
Skeleton live early; post chain + shadows + prepareMaterial + light grid + physics + perf overlay + harness +
bundle all working; full game loads with every module that exists; the standard shots render; perf table posted.
