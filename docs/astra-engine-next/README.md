# Astra Next: a new renderer inside Astra's real scene

This rebuilds how Astra draws the world it already has. The riders, bikes,
roads, terrain and scenery are unchanged. What changes is how the frame is
lit and finished, and how trees, water, sky, roads and glass are shaded.

The code is live on this branch: `fitness/alpine-post.js` (new), plus changes
to `fitness/alpine-scene.js`, `fitness/alpine-light.js` and
`fitness/alpine-scenery.js`.

Every image below pairs today's renderer (left) with the new one (right). Both
come from the same course position, the same frame time and the same
camera, rendered by `harness/`.

![Lake and coast](images/lake.webp)
![Forest](images/forest.webp)
![Sea and beach](images/sea.webp)
![Avenue and towers](images/avenue.webp)
![Junction](images/junction.webp)
![Golden hour](images/golden-hour.webp)

## What changed

**The frame.** The scene no longer draws straight to the screen. It draws into
its own 4× multisampled, half-float target, and a few small passes finish it
(`alpine-post.js`):

1. **Depth resolve.** Colour and depth are resolved together in one blit.
2. **Ambient occlusion.** The occlusion pass runs at half resolution: 12
   taps of scalable ambient obscurance, with a 0.55 m radius. Bikes,
   fences and trunks sit on the ground instead of floating. Occlusion only
   removes sky and bounce light, never sunlight, so midday stays crisp.
3. **Bloom.** A five-level bloom picks up only light brighter than paper
   white: the sun, glints on water and glass, and lit snow.
4. **Composite.** This pass does several jobs:
   - a highlight roll-off that leaves every colour below 0.76 exactly as
     authored, so the art direction survives;
   - a light grade;
   - contrast-adaptive sharpening, which recovers detail when dynamic
     resolution drops;
   - a soft vignette and dithering.

The materials still write the same display-encoded colours, so transparent
overlays blend exactly as before. The one difference is that `film()` no
longer clips values above 1 (`#define HDR`): highlights carry through and
roll off in the final pass.

**Trees.** The texture atlas is still painted once at startup, but by a new
painter:

- **Broadleaf crowns.** A trunk forks into limbs. A clump of foliage sits at
  each limb tip, built from hundreds of small leaves. Tops catch sky light,
  the core falls into shade, the outline is ragged, and branches show through
  the gaps.
- **Conifers.** Whorls of drooping, needled branches, light on top and dark
  underneath, with the trunk visible between tiers.
- **Cypresses and shrubs.** Cypresses are dense spindles, and shrubs are
  mounds that sit on the ground.

At run time, the half of each crown facing the sun is lit and the far half
falls into shade.

![Tree atlas](images/tree-atlas.webp)

**Water.** Lakes and the sea share one function, `lake()`, which now has:

- four wave octaves that calm to a mirror with distance;
- Fresnel reflectance for water (F0 = 0.02);
- reflections of the skyline, the sky and the cloud deck;
- a body colour that is blue offshore and green-teal where light passes
  through wave crests;
- a sun path whose width follows the waves, with sparkle close in.

**Sky.** The volumetric clouds have:

- crisper cumulus edges;
- more of the billow and wisp octaves;
- grey-blue undersides;
- brighter sunlit tops with a silver lining towards the sun.

**Roads and junctions.**

- **Colour.** The asphalt is an aged, slightly warm grey; it was a cool blue-grey.
- **Wear.** An oil-darkened strip runs down each lane between the polished
  wheel paths.
- **Junctions.** Junction aprons now have the same aggregate grit and
  patching as the lanes; they used to be a flat colour.

**Glass towers.** These are now real curtain walls:

- **Frame:** 2.6 m bays, thin mullions, and a spandrel band at every floor.
- **Glass:** panes very slightly out of plane, so reflections break up per pane,
  with Fresnel and a sun glint.
- **Interiors:** rooms with blinds at random heights, and windows that light up
  at dusk.

**Riders.** Lycra has a tighter diffuse wrap, so the torso and legs show
their form. Skin keeps its softer wrap. The models were already good, and
ambient occlusion now grounds them.

## Grass and terrain

The second round makes the ground itself more convincing. Here, the left image is the
Astra Next renderer above, before this round. The right image is after it. Placement of every tree,
tuft and rock is unchanged; only the desert buttes have new shapes.

![Meadow](images/meadow.webp)
![Verge close-up](images/verge-close-up.webp)
![Forest floor](images/forest-floor.webp)
![Desert buttes](images/desert-buttes.webp)
![Evening meadow](images/evening-meadow.webp)

**Meadow colour.** The old grass ran from dark green to a bright lime. It now
runs from lush green in hollows to olive on open ground, with sun-bleached straw
on knolls and cooler, clover-dark swales, each tens of metres across. Tussocks
a metre or so across sit a little darker. Fields, forest floor, sand, rock and
snow keep their own colours.

**Blades up close.** Within about 40 m, the ground shows short blades: white
noise stretched along four fixed ground directions. Whichever direction runs closest to the line of
sight wins, so blades stand upright on screen without swimming as the road
turns. Gaps between blades are dark and tips are bright. The detail fades out
with distance and with the existing detail budget, so it never shimmers.

**Viewing angle and light.** Seen across a field, grass shows the lit sides of
its blades and reads brighter. Looking down, it shows the darker gaps
between them. With the sun ahead, thin blades glow.

**Tufts.** The 3D grass tufts lose their lime tint and come in three
colours: green, olive and dry straw. Each blade is shaded at the
root, paler towards the tip, and backlit by a low sun.

**Desert buttes.** The four stacked cones are replaced by stepped sandstone
buttes, using the existing rock builder, each with a smaller fallen block at its
foot. The block uses its own seed, so nothing else on the tile moves. Sandstone
rock now has horizontal sediment beds of varied tone, sun-bleached ledges and
dark varnish streaking down the walls.

All of this is in the GPU tier only. The software tier is unchanged.

## Cost

- **Software and low-end GPUs are unchanged.** The software tier
  (SwiftShader, llvmpipe) keeps today's path exactly: no float target, no
  post passes. It still draws into a multisampled target and blits to the
  canvas. The garage studio is untouched.
- **The canvas buffer is smaller.** The canvas no longer asks for its own
  antialiasing buffer (`antialias: false`). Multisampling now happens once,
  in the scene target.
- **Added GPU work per frame:**
  - one blit;
  - one half-resolution occlusion pass (12 depth taps per pixel);
  - five bloom levels down and four up, all at half resolution or smaller;
  - one full-resolution composite.

  On an Apple M-series or recent integrated GPU at 1440p, I expect that to be
  roughly 1–1.5 ms. Until it is measured on real hardware, treat that figure
  as an estimate.
- **Tree painting at startup:** 263 ms today and about 385 ms now, on this
  container's CPU. It runs once, in the render worker, off the main thread.

## Texture units and uniforms on WebGL

The scene's program owns texture units 0 to 3 (`grain`, `forest`, the sun's
map, `ridge`). The post chain samples from units 8 to 11 and creates its
targets on unit 8, so a resize can never leave one of its textures where the
scene expects the skyline. (It used to: on WebGL the lake and wet-road
reflections then read a bloom or resolve target instead.)

Both backends skip a value that is set to what it already is. WebGL keeps a
copy of each uniform; WebGPU snapshots the Scene or Draw block for the next
draw only when a value in it changed. Post-processing uniform blocks on WebGPU
are written only when they change, and its render-pass descriptors are built
once per resize. Tiles are drawn nearest first, so the ones behind fail the
depth test before their material is evaluated.

## Verification

- Unit tests: 72 failures, the same Mail tests that fail on the untouched
  code; nothing new fails.
- `.tools/tests/astra-web.mjs`: 5 of 5 pass.
- `.tools/tests/fitness-alpine.mjs`, with `ALPINE_GPU=1 ALPINE_DESKTOP=1`:
  passes.
- `node .tools/minify.mjs` has been run.

The new module is listed everywhere Astra's other modules are:
`fitness/sw.js`, `functions/_astrahost.js`, the budget fixture, and Today's
root worker in the inflite repo.

All screenshots come from headless Chromium on SwiftShader. The harness hides
the software renderer's name, so Astra draws its full GPU tier rather than its
software fallback. Colours and composition are faithful. Frame times from this
machine mean nothing for a real GPU.

## Not done yet

- **Version numbers.** Before release, Fitness (Astra) needs a feature bump
  with release notes, and Today a fix bump for its worker list, per the
  repository's version rules. They are left as they are while this is on a branch.
- **Mac app.** The Metal window uses SceneKit and does not get these
  changes. The WKWebView ride does.
- **Still to do:**
  - distant mountain faces, which are still mostly haze and strata;
  - building types other than glass towers;
  - temporal antialiasing, which needs motion vectors;
  - a proper occlusion term inside the materials, instead of in the composite.

## Re-rendering the comparisons

From the repository root:

```sh
python3 -m http.server 8766 &
node docs/astra-engine-next/harness/shot.cjs "light=day&at=8000" forest.png 1600 900 --full
```

The parameters are:

- `light`: `day`, `gold`, `dusk`, `dawn` or `night`.
- `at`: metres along the course.
- `--full`: shows the GPU tier under SwiftShader.

`harness/atlas.html` paints the tree atlas on its own.
