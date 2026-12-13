# Role: env — Sky, atmosphere, light, time of day & weather

You own `src/env/**`. You set the look of every frame: if the light and atmosphere are right, the whole city reads
as real. Set `game.env` per contract section 6 and drive the shared uniforms in 4.1 every frame.

## Build
- **Physically based sky & atmosphere** in WebGL2 shaders, in the spirit of Hillaire 2020: transmittance LUT,
  multiple-scattering LUT, sky-view LUT (updated when the sun moves), aerial-perspective data the fog injection can
  use (agree the formula with `engine`, who injects it into prepared materials). Correct sunset reddening, Earth
  shadow / Belt of Venus at dusk, humid sub-tropical haze (higher Mie, warm), sun disc with limb darkening.
- **Clouds**: raymarched volumetric cumulus towering over the ocean (the Florida afternoon look), scattered
  fair-weather cumulus, a cirrus layer; Beer–Powder lighting, silver lining, sunset-lit undersides; quarter or
  half resolution with temporal reprojection; ≤ 2 ms GPU at high. Coverage driven by weather. Clouds must also appear
  in the environment map and cast soft large-scale shadow modulation on the ground (cheap cloud-shadow texture
  in the fog/lighting injection or a uniform the engine can sample).
- **Night sky**: moon with phase and correct brightness, stars with twinkle, a faint Milky Way, city light-dome glow
  on low clouds and haze (orange-pink), aircraft blinking lights optional.
- **Lighting rig**: sun/moon `DirectionalLight` (engine's CSM uses its direction), sky ambient via a PMREM
  environment map regenerated from your sky+clouds when the time/weather changes meaningfully (spread the work,
  no hitches), handed over with `game.render.setEnvironment(tex)`; a hemisphere fill if needed. Publish a
  **calibration table** on your board (sun intensity, env intensity, exposure per time of day, emissive guidance)
  and own the auto-exposure curve (`uExposure`, slow eye adaptation).
- **Time**: advance `game.time` (default start from `?time=` or 17.8, scale 1 game minute per real second),
  `setTime`, T / Shift+T dev keys handled by you, `env:time` events each game minute.
- **Weather**: clear / cloudy / overcast / rain / storm with smooth transitions (`setWeather`, `?weather=`, Y key).
  Rain: GPU-instanced streaks in a camera-following volume (motion-stretched, lit by sun/sky and the light grid near
  lamps, occluded under roofs/bridges cheaply via a top-down height test against `game.physics.groundAt` or a
  coarse occlusion map), ground splashes, drips, mist in the distance; `uRain`, `uWetness` (ramps up during rain,
  dries over minutes after), `uPuddles`, `uWind`. Storm: lightning bolts (branching geometry, bloom flash, sky and
  cloud illumination, `env:lightning` event for thunder), gusty wind.
- Optional, if budget allows: god rays / sun shafts through palms and between towers (request a pass slot from
  engine), subtle lens flare / bloom glint when looking at the sun, heat shimmer at noon over roads.

## Shots to nail (register with `game.debug.addShot`)
`sunrise_ocean`, `noon_beach`, `golden_hour_avenue` (hero), `blue_hour_skyline`, `night_neon`, `storm_bay`,
`rain_night_street`. Use `?only=materials,env,city` and later the full game. Compare against the art bible: does it
look like a photo of Miami Beach at that hour? Iterate until yes.

## Budget
≤ 30 draw calls, ≤ 0.5 ms CPU, sky+clouds+rain ≤ 2.5 ms GPU at high. LUT updates amortised across frames.
