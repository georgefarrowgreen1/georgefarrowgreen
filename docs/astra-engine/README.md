# Astra engine proposal: look and feel

A proposal, not yet built. Two parts: what the rider **sees** (the WebGL 2 renderer in `fitness/alpine-*.js`) and what
the rider **feels** (ride physics in `fitness/alpine-course.js` and trainer control in `fitness/ride-recorder.js`).
The pictures here are evidence for the proposal; how each one was made is stated under it.

## Summary

- **The virtual physics is already good.** `advance()` integrates a real equation of motion at 60 Hz with momentum,
  wheel inertia, air density, wind, a draft wake, tyre and surface losses, and friction-circle cornering. Two gaps
  remain there (below).
- **What the trainer is told is the weak link.** It is sent only a smoothed, halved road grade with still air and a
  fixed air coefficient. It never hears about drafting, wind, speed, rider mass or momentum. In the simulation below,
  the resistance a rider feels today is off by 24.7 N on average (root mean square) from a real bike on the same road
  at the default 50% gradient setting; the proposed control is off by 2.3 N.
- **The renderer is capable but lit in gamma space, without HDR, with one short-range shadow map and no
  post-processing.** Moving to linear HDR lighting, cascaded shadows, sky lighting with ambient occlusion, aerial
  perspective and temporal anti-aliasing is the biggest jump in realism per unit of work.

## Part 1: feel (physics and trainer control)

![What your legs feel vs what the road asks for](images/feel-timeline.webp)

*Simulated (`prototypes/sim.mjs`). "Astra today" runs the real `terrainLoad()` from `ride-recorder.js` through a model
trainer (0.35 s link delay, 0.7 s motor response, 22 kg-equivalent flywheel, the Cw 0.34 Astra sends). The real-bike
reference uses Astra's own constants: 84 kg, CdA 0.335 m² from the height/weight formula, Crr 0.0045, 880 m altitude.*

What the chart shows, left to right:

1. **Drafting isn't felt.** In a group the virtual drag drops 30%, but the trainer stays as heavy as riding solo.
2. **The flat is too heavy.** Astra sends Cw 0.34 kg/m, which is a drag area of about 0.62 m², nearly twice this
   rider's 0.335 m² (chart below).
3. **Rollers feel wrong.** Over a crest the bike carries momentum, so a real road goes light and then easy downhill.
   The trainer, lagging and with no idea of momentum, loads up just as the road eases.
4. **Climbs arrive late and at half strength.** Gradient strength defaults to 50%, and the sent grade rises at most
   1.2 percentage points a second, updated twice a second.

![Air resistance: trainer vs virtual road](images/air-resistance.webp)

### Proposed changes, in order of impact

| # | Change | Where | Why it matters |
| --- | --- | --- | --- |
| 1 | **Send the real air terms.** FTMS Set Indoor Bike Simulation already carries wind speed and Cw. Send `Cw = ½ρ·CdA·(1 − draft)` and the headwind from `airflow()` instead of `0` and `0.34`. | `trainerCommand`, `terrainLoad` | Drafting, headwinds and the flat finally feel like the screen. Lowest risk: same command, real values. |
| 2 | **Send resistance, not just grade.** Compute the total virtual force (grade, rolling, air with draft) and convert it to an equivalent grade for the trainer's own assumed mass. | `terrainLoad` | One number captures surface, wind, draft and grade together, and corrects for trainers configured with a different rider weight. |
| 3 | **Carry momentum.** Add `(m_virtual − m_flywheel)·a` to that force, using the acceleration `advance()` already computes. | `terrainLoad` + `advance` | Rollers, sprints and descents feel like a bike with 85 kg of momentum rather than a light flywheel. This is the largest "it feels real" change. |
| 4 | **Look ahead by the measured latency.** Astra already measures each trainer's response time (`ride-recorder.js:279-310`). Send the force for where the rider will be in `delay + ½·response` seconds, at 4 Hz where the trainer keeps up. Replace the 1.2 %/s rise limit with a limit per metre of road. | `terrainLoad`, the 480 ms update | Climbs bite when the wheel reaches them, not seconds later; fast riders get sharper changes than slow ones. |
| 5 | **Make the default gradient 100% on climbs.** Keep a strength setting, but scale descents separately (for example 50%) instead of halving everything. | Settings default | Today's default halves every climb. Descents are where trainers feel odd, so treat them separately. |
| 6 | **Virtual gears as ratios.** Today a gear adds a fixed 0.35–0.8% to the grade. A ratio model scales resistance by `virtual ratio ÷ trainer ratio`, so a big gear is heavy at low speed and right at high speed. | `terrainLoad` gear shift | Shifting feels like a real drivetrain, especially on the flat, where an offset can turn negative. |

Two improvements on the virtual side:

- **Position changes drag.** The tuck is already animated on descents (`tuckDepth`), and standing is modelled for
  weight transfer, but CdA is fixed for the whole ride by design (`alpine-course.js:732`). Make the tuck about −15% and
  standing about +10% so descending and sprinting reward the right position. Keep equal-equipment races fair by
  applying the same rule to every rider.
- **ERG that reads cadence.** When cadence falls below about 60 rpm in ERG, ease the target over a few seconds to
  avoid the "spiral of death". Start each interval's ramp early by the trainer's measured response time.

### Safety stays as it is

The watchdog, release on pause, stale-data stop and the Mac's 8 s native stop are untouched. The new terms only change
the target value; clamps on the final grade (−8% to +10%, and the Mac host's own check) still apply. Momentum and look-ahead
terms switch off whenever data is stale.

## Part 2: look (rendering)

How it looks today, from Astra's Mac test on a software renderer. This is the lowest quality tier: a 256² shadow map
and thinned scenery, so it understates the real thing on a GPU.

![Astra today, software-rendered test frame](images/today-software-render.webp)

![Lighting comparison](images/lighting-comparison.webp)

*A stand-in scene, not Astra's world (`prototypes/lighting.html`): the same terrain, camera and sun shaded twice. The
left uses Astra's current maths, taken from `alpine-light.js`: gamma-space Lambert with the hemisphere fill and bounce
terms, shadows only within 43 m, exponential fog and the `film()` curve. The right uses the proposed pipeline. Note the
depth from aerial perspective, the occlusion in the hollows and the separation of the far ridges.*

![Shadow sharpness by distance](images/shadow-sharpness.webp)

### Proposed changes, in order of impact

| # | Change | Today | Cost |
| --- | --- | --- | --- |
| 1 | **Linear, HDR lighting.** Decode albedo to linear, light into an RGBA16F target, tone map with ACES or AgX, then encode sRGB. | Shaded in gamma space; `film()` soft shoulder; no HDR target | One extra full-screen pass. Every later step depends on this. |
| 2 | **Bloom and exposure.** A small mip-chain bloom on the HDR target, plus auto-exposure for tunnels, dusk and the sun. | None | Low. Sun glints on wet roads and lakes finally glow. |
| 3 | **Cascaded shadows.** Three 2048² cascades to about 400 m, texel-snapped, with the far cascade updated every few frames. Drop to two cascades on the economy tier. | One 1024² map over ~420 m, sampled to 43 m | Medium. Mountains shade valleys; riders and trees get crisp shadows up close. |
| 4 | **Sky lighting and ambient occlusion.** Replace the hemisphere fill with irradiance from the sky model (spherical harmonics, updated with time of day), plus ground-truth AO (GTAO) at half resolution. | Hemisphere `fill`, a 1-D horizon probe, a hand-placed cavity term on riders | Medium. Grounds riders, kerbs, rocks and grass. |
| 5 | **Aerial perspective.** Precompute a small scattering look-up (a Hillaire-style atmosphere) so haze is blue away from the sun and warm towards it, with distance-correct extinction. | Height fog with one haze colour | Low to medium. The biggest single cue for scale in mountains. |
| 6 | **Temporal anti-aliasing and upscaling.** TAA with jitter, then render below native resolution and upscale temporally instead of the plain resize `frameQuality` does today. | MSAA only; adaptive resolution blurs | Medium. Stable grass, railings and road lines, and a sharper image at the same cost. |
| 7 | **GPU-instanced vegetation.** Instance grass and trees with a wind sway in the vertex shader; impostors for distant trees. | Baked per-tile quads; CPU-painted crowns | Medium. Denser fields at lower CPU cost. |
| 8 | **Depth-aware weather.** Draw rain and snow in the main pass with depth so it sits behind riders and in the light, and add wet-road reflections of the sky. | WebGPU or 2D overlay canvas on top of everything | Low to medium. |
| 9 | **Rider shading.** Physically based materials for kit fabric (sheen), skin (wrap and subsurface), carbon and paint, lit by the same sky irradiance; shadow riders into the cascades instead of planar stencil shadows. | Wrapped Lambert on skin and fabric; GGX already on the bike | Medium. |

### On the Mac

The Mac app renders this same WebGL 2 engine inside WKWebView; the optional "Metal 3D" window is a simpler SceneKit scene
with Lambert/Blinn materials. Rather than grow a second renderer, port the improved pipeline once and keep a single
look: either WebGPU in WKWebView (Safari supports it on macOS 26) or a Metal backend that shares the same shaders through
a WGSL-to-MSL step. Retire the SceneKit window once the main view is on that backend. The adaptive frame-rate and
resolution controls already in `alpine-scene.js` carry over unchanged.

### Suggested order

1. Trainer: real air terms (1), then the resistance and momentum model (2 and 3), then latency look-ahead (4). Test
   against two trainers whose response times differ.
2. Renderer: linear HDR with tone mapping and bloom (1 and 2), then cascaded shadows (3), then sky lighting with AO and
   aerial perspective (4 and 5), then TAA (6).
3. Mac: move the shared engine to WebGPU or Metal once steps 1–3 of the renderer have landed.

## Reproducing the pictures

- `prototypes/sim.mjs` is the feel simulation (`node sim.mjs > sim100.json`; `STRENGTH=50` for the default setting).
  `prototypes/charts.html` draws the charts from `data.js` (every fourth sample of the two runs); `shot.cjs` screenshots them with Playwright.
- `prototypes/lighting.html` is the lighting comparison; `lighting-shot.cjs light` renders it with SwiftShader.
- The software-rendered frame comes from `ALPINE_GPU=1 ALPINE_SHOTS=<dir> node .tools/tests/astra-mac.mjs <world>`
  after `node .tools/astra-mac/bundle.mjs <world>`.
