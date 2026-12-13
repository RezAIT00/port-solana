# Role: characters — Humans, animation, the player & the camera

You own `src/characters/**`, `game.characters` and `game.player` (contract section 6). Humans are the hardest
thing to make look real. No mannequins, no capsule people.

## Bodies
- A parametric human generator producing a proper continuous skinned mesh (lofted cross-sections along limbs and
  torso with blended joints, or an implicit surface polygonised and retopologised in code) with real anatomy:
  shoulders, clavicles, chest/breasts, waist, hips, glutes, knees, calves, ankles, feet, hands with five
  articulated fingers, neck, a head with skull shape, jaw, nose, lips, eyes (sclera, iris, cornea bulge, wet
  highlight), eyelids, brows, ears. Parameters: sex, height, weight, muscle, age, face shape.
- Skin: subsurface approximation (wrap diffuse + red-shifted scatter), pore/micro normal detail, two-lobe specular,
  variety of skin tones, slight colour variation (lips, cheeks, knuckles).
- Hair: cards or shells with anisotropic highlight, many styles (buzz, short, curly, long, ponytail, braids, bun),
  facial hair. Eyebrows.
- Clothing as separate shells over the body: tank tops, t-shirts with original prints, button shirts (Cuban collar,
  floral), polos, hoodies, jeans, chinos, shorts, skirts, sundresses, swimwear for the beach, uniforms (police,
  construction hi-vis, business suit), sneakers, sandals, boots, caps, sunglasses, chains, watches, bags. Fabric
  normal detail (weave, seams, folds).
- **Only adults.** No children in the game.

## Animation (procedural, authored in code)
- Skeleton (~50 bones incl. fingers). Locomotion generated with real gait mechanics: walk, jog, run, sprint cycles
  with heel strike, knee flex, pelvis rotation/tilt, counter-rotating shoulders, arm swing, head stabilisation;
  speed-matched stride (no foot sliding), start/stop/turn transitions, foot IK and pelvis adjustment on slopes,
  stairs and curbs. Idles with breathing, weight shifts, looking around; gender/age style variation.
- Actions: jump (takeoff, air, land), fall/land hard, vault low obstacles, punch combo, aim pistol/rifle (upper-body
  layer, IK hands to weapon, recoil), reload, enter/exit car (walk to door, open, sit, close; reverse), driving pose
  with hands on the wheel (IK to vehicle's wheel transform) and head turning into corners, motorbike pose, hit
  reactions, death with a simple verlet ragdoll that settles on `physics` ground, phone talk, sitting on benches,
  sunbathing (beach), cower, hands up, wave.
- Crowd system for mid/far peds: GPU instancing with baked vertex-animation textures (walk/idle variants) so
  hundreds of people cost little; seamless swap to full skinned characters near the camera (≤ 40 full).

## The player & camera
- Protagonist: an original character of your design (e.g. "Mari Vega", late 20s; give her a distinctive look),
  hero-quality close-up detail. Walk/run/sprint/jump/vault, push against walls (`physics.collideCircle`), ground
  follow, swimming or wade-out in water optional (otherwise respawn on shore).
- Enter/exit vehicles (F) with animations, steal occupied cars (driver pulled out; gameplay drives the victim AI).
- Camera rig: third-person orbit on foot (spring arm with collision via `physics.raycast`, smooth follow, slight
  look-ahead), over-shoulder aim (RMB), vehicle chase cam (speed-based distance and FOV, lag, low-speed orbit
  freedom, auto recentre), C cycles distances, camera shake hooks (`game.events` 'camera:shake'), a cinematic
  mode for the title screen (slow drone shots across the city) and photo mode support.

## Performance
≤ 300 draw calls, ≤ 0.8 M visible triangles, ≤ 1.5 ms CPU with 40 full + 300 crowd peds; skinning on the GPU;
animation evaluation amortised for distant peds.

## Proof
`sandbox/characters.html` lineup of 12 varied people + the player under env's sky, animations playing; shots
`character_closeup`, `crowd_sidewalk`. Look at the faces, hands and feet up close. Iterate until a still frame
does not look like a game mannequin.
