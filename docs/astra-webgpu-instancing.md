# Astra on WebGPU: drawing the peloton with instanced draws

Today the WebGL 2 renderer (`fitness/alpine-scene.js`, `renderer()`) draws every rider with its own
two draw calls (bike, then body) in each of two passes, and sets ~35 uniforms before each pair:
up to 22 riders × 2 meshes × 2 passes = 88 draws and ~1,500 uniform calls a frame. On WebGPU the
whole pack becomes **two shadow draws, four opaque colour draws, and one bike + body pair per
fading rider**, reading per-rider values from one storage buffer that is written once a frame.

This note is the plan for wiring that in once the WebGPU backend (WGSL ports, uniform rings,
WebGL fallback) has landed in `alpine-scene.js`, `alpine-light.js` and `alpine-post.js`. The
groundwork is already in `fitness/alpine-rider.js` and tested; nothing here changes the WebGL path.

**Status: wired in.** As built (`renderer()`'s `peloton()` and `drawPeloton()`, `gpuDevice()`'s
`actorRecords()` and `instances()`, and `.tools/wgsl.mjs`'s `actorAccess()`), with these differences
from the plan below:

* Bind groups: 0 textures, 1 Scene, 2 `Draw {actor, opacity, record, instanced}` (per draw, dynamic
  offset), 3 the `actors` storage buffer. The WGSL is still generated from the GLSL: every per-rider
  uniform read becomes `actors[actorSlot()].name`; the slot is the instance, passed flat to the
  fragment as `actorVarying` (location 6).
* Every other draw that sets actor values (the vehicle, spray, breath, the garage's floor) gets a
  record of its own after the riders' (`draw.record`), so there is one way to read them.
* `instanced` is 1 for colour draws (fade `a.opacity`), 2 for the projected-shadow pass (fade
  `a.shade`, records under .01 clipped in the vertex shader), 0 otherwise (`draw.opacity`).
* The buffer is sized for the road (128 records) and only grows between frames.
* A full peloton (22 riders, headless SwiftShader): 56 draw calls a frame on WebGPU, 135 on WebGL
  (`PERF=1 node .tools/tests/astra-webgpu.mjs`). The parity test's pack includes a fading rider.

## What is in `alpine-rider.js`

| Export | What it is |
| --- | --- |
| `ACTOR_LAYOUT` | Ordered, frozen list of `{name, type, offset, size, align}` (offsets/sizes in floats) for every per-rider value. |
| `ACTOR_STRIDE`, `ACTOR_BYTES` | 376 floats = 1,504 bytes per rider (a multiple of 16 bytes: the WGSL array stride). |
| `ACTOR_MAX` | 64, a sanity ceiling (the road shows at most `contactLimit` = 22 riders; the garage one). |
| `actorWGSL()` | `struct Actor { … }` generated from `ACTOR_LAYOUT`, so the two cannot drift. |
| `actorStorageWGSL(group, binding)` | `var<storage, read> actors: array<Actor>;` plus `fn actorData(i: u32) -> Actor`. |
| `packActor(out, index, values)` / `unpackActor(data, index)` | Write / read one record in a `Float32Array`. |
| `actorValues(person, {time, reduced, shadeRange, suspension})` | Everything `actor()` uploads for one person, as `packActor` input. Solves the rig once into `person.palette`, as `actor()` does. |
| `pelotonBatches(people, {studio, lods})` | Groups a frame's riders into instanced draws (below). |
| `actorCapacity(count, current)`, `actorStore(device)` | Growable `GPUBuffer` with a CPU mirror; `ensure(n)` (true when the buffer was replaced, so the bind group must be rebuilt) and `upload(n)` (one `writeBuffer` of the used records). |
| `hairTones`, `visors`, `pigment` | Identical copies of the renderer's palette helpers (a unit test compares them). |

### The record

std430 / WGSL storage rules: every `vec3`, `vec4`, matrix and array starts on 16 bytes; a scalar
may sit in the last 4 bytes of a `vec3` (both WGSL and std430 put it there); `mat3x3<f32>` is three
`vec4` columns; the 12 cassette teeth are `array<vec4<f32>,3>` with `cogs[i]` = `a.cogs[i >> 2][i & 3]`.

| Field | WGSL type | Offset (floats) | Size | From `actor()` |
| --- | --- | ---: | ---: | --- |
| bones | `array<mat4x4<f32>,15>` | 0 | 240 | `person.palette.bones` (`cyclingRig`) |
| chain | `array<vec4<f32>,8>` | 240 | 32 | `chainPath(gear+1, parts)` |
| cogs | `array<vec4<f32>,3>` | 272 | 12 | cassette profile (12 teeth) |
| basis | `mat3x3<f32>` | 284 | 12 | `person.frame.basis` (9 column-major → 3 padded columns) |
| cockpit | `vec4<f32>` | 296 | 4 | `person.palette.cockpit` |
| bikeSet | `vec4<f32>` | 300 | 4 | crank, ring, tyre, frame size |
| trim | `vec4<f32>` | 304 | 4 | secondary colour + flag |
| origin | `vec3<f32>` | 308 | 3 | `person.foot` |
| opacity | `f32` | 311 | 1 | colour-pass fade (`person.opacity ?? 1`) |
| roadNormal | `vec3<f32>` | 312 | 3 | `person.frame.normal` |
| shade | `f32` | 315 | 1 | shadow-pass strength `opacity·smooth((range.shade−depth)/5)` |
| fit | `vec3<f32>` | 316 | 3 | load, face, beard |
| kitIndex | `f32` | 319 | 1 | kit pattern |
| drive | `vec3<f32>` | 320 | 3 | crank cos, sin, chain travel |
| shifting | `f32` | 323 | 1 | `pose.shift` |
| accessory | `vec3<f32>` | 324 | 3 | decals, tyres, tape |
| bib | `i32` | 327 | 1 | race number 0–999 |
| flutter | `vec3<f32>` | 328 | 3 | air speed, greeting, inhale |
| hairColor | `vec3<f32>` | 332 | 3 | |
| shades | `vec3<f32>` | 336 | 3 | visor tint |
| jersey | `vec3<f32>` | 340 | 3 | |
| complexion | `vec3<f32>` | 344 | 3 | |
| helmet | `vec3<f32>` | 348 | 3 | |
| shoe | `vec3<f32>` | 352 | 3 | |
| paint | `vec3<f32>` | 356 | 3 | frame paint |
| brakes | `vec2<f32>` | 360 | 2 | |
| groom | `vec2<f32>` | 362 | 2 | |
| equipment | `vec2<f32>` | 364 | 2 | frame, rim |
| finish | `vec2<f32>` | 366 | 2 | |
| freehub | `vec2<f32>` | 368 | 2 | |
| spin | `vec2<f32>` | 370 | 2 | |
| steer | `vec2<f32>` | 372 | 2 | |
| chassis | `vec2<f32>` | 374 | 2 | `suspension(r, frame, reduced)` |

`actor` (1 bike, 2 body) is **not** in the record: the same rider is drawn as both, so it is a
per-draw value carried by each batch (`kind`). Two fields are new compared with WebGL: `opacity`
and `shade` were the global `opacity` uniform, set differently by the two passes; the record holds
both so one buffer serves both passes.

Unlike `actor()`, `actorValues()` always fills every field. WebGL skips materials in the shadow
pass and the cassette for coarse riders because those uniforms simply stay stale; a record shared by
both passes must never be stale.

### Batching rules (`pelotonBatches`)

Input: the renderer's final `people` list (after the sort, capacity cut and coverage fade).

* Mesh per rider in the colour pass is `actor()`'s: high (0) when `depth === 0` or `fine`, low (1) otherwise.
* **Opaque** riders (`!(opacity < 1)`) are packed first, grouped by mesh, in list order within each
  group, and drawn as one bike draw then one body draw per mesh: four draws for any pack.
* **Faded** riders (`opacity < 1`) blend, so each keeps its own bike-then-body pair (`instanceCount` 1),
  in list order, after every opaque rider.
* **Shadow pass**: two draws (low bike, low body) over all records `[0, count)`. Riders whose `shade`
  is under .01 are not skipped on the CPU but culled in the vertex shader, so the stencil (which stops
  overlapping shadows doubling up) is not marked by an invisible rider.
* **Garage** (`studio`): one rider, drawn singly with the high mesh; `bikeOnly` leaves the body out
  (as in `actor()`, only in the garage). No shadow batches (the garage draws its own floor shadow).

Output: `{order, count, color, shadow}`. `order[i]` is the index into `people` of record `i`. Each
batch is `{lod, kind, mesh: "bike"|"rider", firstInstance, instanceCount, blend, single}`, i.e. one
`drawIndexed(indexCount, instanceCount, 0, 0, firstInstance)`. The meshes have no non-indexed tail
(`gridCount` is unset for bike and body), so no extra `draw()` is needed.

Two visible differences, both deliberate: opaque riders are now drawn before every faded one (today a
faded rider drawn earlier in the list writes depth and hides an opaque rider behind it); and where two
projected shadows overlap, the first record's darkness wins instead of the first in list order.

### Capacity

1,504 bytes per rider; the road peloton is at most 22 riders (`renderRanges().capacity`), so at most
33,088 bytes a frame. `actorStore` starts at 32 records (48,128 bytes), doubles when needed and never
shrinks during a ride, which is far inside WebGPU's minimum `maxStorageBufferBindingSize` (128 MiB).
Each frame uploads only `count × 1504` bytes with one `queue.writeBuffer`, before either pass is
encoded, so both passes read the same values. Keep at least one record (`ensure(max(1, count))`) so the
binding is never empty when a frame has no riders.

## Integration patch (drop in once the WebGPU backend lands)

### 1. Imports and shared helpers (`alpine-scene.js`)

```js
import {…, actorValues, packActor, pelotonBatches, actorStore, actorWGSL, actorStorageWGSL,
  hairTones, visors, pigment} from "./alpine-rider.js";
// delete the local hairTones, visors and pigment (identical, unit-tested).
```

### 2. `actor()` becomes collect + pack (WebGPU only; WebGL keeps `actor()` unchanged)

After `people.length=count;` (the coverage loop), before the shadow pass:

```js
for(const a of people)if(!a.frame)placeBike(a,reduced,studio);   // as actor() did lazily
const batches=pelotonBatches(people,{studio});
if(actors.ensure(Math.max(1,batches.count)))actorGroup=device.createBindGroup({
  layout:riderPipeline.getBindGroupLayout(ACTOR_GROUP),
  entries:[{binding:ACTOR_BINDING,resource:{buffer:actors.buffer}}]});
batches.order.forEach((p,i)=>{
  const person=people[p];
  packActor(actors.data,i,actorValues(person,{time,reduced,shadeRange:range.shade,suspension}));
  person.record=i;                       // breath pass (below) reads the same record
});
actors.upload(batches.count);
```

`actors=actorStore(device)` is created once with the renderer and destroyed with it. The rig palette
is solved once per person (`person.palette`) exactly as before; `actorIndex`/`palette` slot reuse can go.

### 3. Shadow pass (projected shadows, same render pass as colour, stencil EQUAL 0 / INCR, blended, no depth write)

```js
pass.setPipeline(riderShadowPipeline);          // blend SRC_ALPHA/ONE_MINUS_SRC_ALPHA, stencil as WebGL
pass.setStencilReference(0);
pass.setBindGroup(ACTOR_GROUP,actorGroup);
for(const b of batches.shadow){
  const mesh=models[b.lod][b.mesh];
  pass.setBindGroup(DRAW_GROUP,drawGroup,[drawSlot({kind:b.kind,castShadow:1})]);
  pass.setVertexBuffer(0,mesh.buffer);pass.setIndexBuffer(mesh.index,"uint16");
  pass.drawIndexed(mesh.indices,b.instanceCount,0,0,b.firstInstance);
}
```

The vehicle (`actor` 3) stays a single draw with its own per-draw values, before the riders, as now.

### 4. Colour pass

```js
for(const b of batches.color){
  const mesh=models[b.lod][b.mesh];
  pass.setPipeline(b.blend?riderBlendPipeline:riderOpaquePipeline);   // both write depth, as WebGL
  pass.setBindGroup(DRAW_GROUP,drawGroup,[drawSlot({kind:b.kind,castShadow:0})]);
  pass.setVertexBuffer(0,mesh.buffer);pass.setIndexBuffer(mesh.index,"uint16");
  pass.drawIndexed(mesh.indices,b.instanceCount,0,0,b.firstInstance);
}
```

`drawSlot()` is a slot in the backend's per-draw uniform ring (dynamic offset, 256-byte aligned) holding
`kind` (the WebGL `actor` uniform) and `castShadow`; four distinct slots cover every rider draw in a
frame. Pipeline switches happen only at the opaque→faded boundary and per faded rider.

Spray (`actor` 4) stays per rider (its origin is not the foot). Breath (`actor` 5) can read the record:
draw it with `firstInstance = person.record`, `instanceCount = 1`, and the same `actorData(instance)`
for `bones`, `basis` and `origin`, keeping only `breath` and the cold opacity per draw.

### 5. WGSL changes (vertex and fragment)

Prepend `actorWGSL() + actorStorageWGSL(ACTOR_GROUP, ACTOR_BINDING)` to the rider shader source.

```wgsl
struct VSOut { …, @location(N) @interpolate(flat) instance: u32 };

@vertex fn vs(in: VSIn, @builtin(instance_index) instance: u32) -> VSOut {
  let a = actorData(instance);
  // GLSL uniform  -> WGSL
  // bones[i]      -> a.bones[i]          cockpit -> a.cockpit       basis -> a.basis
  // cogs[k]       -> cog(a, k)           chain[i] -> a.chain[i]     bib   -> a.bib (i32)
  // origin, roadNormal, bikeSet, brakes, fit, groom, drive, equipment, trim, accessory,
  // hairColor, shades, jersey, complexion, helmet, shoe, paint, freehub, spin, steer,
  // shifting, chassis, flutter                                   -> a.<same name>
  // actor (int)   -> draw.kind            castShadow -> draw.castShadow
  if (draw.castShadow == 1 && a.shade < 0.01) { var o: VSOut; o.pos = vec4<f32>(0., 0., 2., 1.); return o; } // clipped
  …
  out.instance = instance;
}
fn cog(a: Actor, k: i32) -> f32 { return a.cogs[k >> 2u][k & 3]; }

@fragment fn fs(in: VSOut) -> … {
  // Per-rider fragment uniforms: kitIndex, finish, flutter, trim, bib and opacity.
  if (draw.kind == 1 || draw.kind == 2) {
    let a = actorData(in.instance);
    let fade = select(a.opacity, a.shade, draw.castShadow == 1);
    …
  }
  // Scenery keeps reading opacity and the rest from its per-draw uniforms.
}
```

`a = actorData(instance)` copies the whole 1.5 KB struct in source, but WGSL compilers load only the
members used; where a hot path touches one member, `actors[instance].bones[i]` is equivalent.

### 6. What does not change

* The WebGL 2 fallback keeps `actor()` and its uniforms exactly as today.
* Meshes, LOD thresholds (`fine`, `detail`), coverage fades, the sort and capacity cut.
* Labels, contact patches (`packRoadContacts`), spray.

## Tests

* `node --test .tools/tests/unit/astra-instancing.test.mjs`: layout alignment (every vec3/vec4/matrix/array
  on 16 bytes, stride a multiple of 16 bytes), the WGSL struct re-parsed with an independent copy of the
  layout rules, `packActor` round-trips by field and by raw offset, batching and faded order, garage rules,
  store growth/upload, and **parity**: the renderer's own `actor()` source is lifted from `alpine-scene.js`
  and run against a recording `gl`; its uniforms equal the packed record field for field, for three riders
  (default kit, full style, custom parts and drops).
* `node --test .tools/tests/unit/astra-gfx-core.test.mjs`: what the renderer's core can prove without a GPU.
  The post chain keeps its textures off the scene's sampler units (a recording WebGL context), and the
  resolution governor (`frameQuality`) settles one step under what a display can keep up with instead of
  climbing and falling for the whole ride.
* `CHROMIUM=… node .tools/tests/astra-gfx-bench.mjs [out.json]` (not a pass/fail test): what one frame asks
  of the graphics API, per backend, for a still frame and for riding forward: draw calls, vertices, passes,
  state and uniform calls, uploads and their bytes, objects created, and the CPU time and heap of
  `render()`. Headless frame times mean little; the counts are exact. `ONLY=webgl|webgpu`, `ECONOMY=1`,
  `FRAMES=n`, `MOVING=n`, `STEADY=1`, `PACK=n`.
* `node .tools/tests/astra-webgpu-actor.mjs` (standalone; headless Chromium with `--enable-unsafe-webgpu`
  on a localhost page, SwiftShader): `actorWGSL()` + storage compile in a render pipeline shaped like the
  rider's with no errors, and a compute shader reading three packed records through `actorData()` sees all
  365 data floats per record at the offsets `packActor` wrote them. Exits 2 (SKIPPED) where there is no adapter.
