# Astra architecture upgrade: a ride core with clear edges

A proposal, not yet built. It covers how Astra's code is divided, not how it looks or feels. The redesign
(`docs/astra-redesign/`) and the engine work (`docs/astra-engine/`) sit on top of it.

## Summary

Astra works, and parts of it are already well built: the 3D world renders in a worker on an offscreen canvas, the
physics is a real equation of motion, and there are about 160 end-to-end tests. What holds it back is where those
parts meet:

- **The ride, its screens and its devices share one thread and one closure.** `createWorld()` in `fitness/alpine.js`
  is about 2,370 lines with 37 inner functions over one mutable `state`. The same thread runs the physics, trainer
  control, the setup and finish screens, the HUD, replays and the network. A long layout or garbage-collection pause
  delays the trainer's next command.
- **Each host re-implements the rules.** The web sends FTMS bytes from `ride-recorder.js`. The Mac host checks the
  same bytes again in `Devices.swift`, against a fixed byte pattern (wind bytes `0`, the air coefficient byte `34`). That check is why
  the 11.9 trainer upgrade had to fold air drag into the grade: sending the real air coefficient would have been
  refused by every installed Mac app.
- **Two renderers draw one world.** WebGL in a worker on the web and in the Mac app's web view, plus a native Metal
  scene for the Mac's chase view (`MetalRide.swift`), fed by a hand-kept `ChasePacket`. Rider paint, lettering and
  bike types are duplicated in Swift.
- **Styles grow by override.** `alpine.css` is 2,870 lines with no cascade layers. Each redesign pass appends a
  block with higher specificity. Removing the finish screen's boxes this week meant overriding earlier blocks rather than editing one component.
- **Local data has no shared model.** Preferences, passport, recent rides, kit, region and drafts each pick their
  own IndexedDB key and validation. There is no versioning or migration step, and sync is written per feature.

## Proposed architecture

```mermaid
flowchart LR
  subgraph Main thread
    UI["Screens<br/>setup · HUD · finish · garage"]
    Store["Ride store<br/>snapshots + intents"]
  end
  subgraph Ride worker
    Core["Ride core<br/>physics · peers · replay · trainer feel"]
  end
  subgraph Render worker
    R["Renderer<br/>WebGL today"]
  end
  subgraph Devices
    G["Device gateway"]
    W["Web Bluetooth"]
    M["Mac host"]
    P["Companion phone"]
  end
  Net["Ride stream<br/>(server)"]
  UI -- intents --> Store
  Store -- snapshots --> UI
  Store <--> Core
  Core -- scene snapshot --> R
  Core <--> G
  G --- W & M & P
  Core <--> Net
```

### 1. A ride core, in its own worker

Move the simulation out of `createWorld()` into a module with no DOM access:

- **Contents:** state, `advance()`, peers and draft, replay sampling, attempts and records, and trainer feel
  (`terrainLoad`, `feelGrade`).
- **Inputs:** sensor readings, rider intents (shift, brake, lane, pause) and peer updates.
- **Outputs:** a snapshot at 60 Hz and trainer targets.

Run it in a dedicated worker at a fixed step. Pass the screens only what they read, as a transferable snapshot.

What it buys:

- Trainer timing no longer depends on the page's frame rate. The look-ahead added in 11.9 can then be exact.
- The same core runs headless in unit tests, in replays and ghosts, and on the server for race checks.
- The renderer worker reads snapshots straight from the core, skipping the main thread.

### 2. One device gateway, with a capability handshake

Define one interface for trainers and sensors: `connect`, `readings`, `command(target)`, `release`. It has three
implementations: Web Bluetooth, the Mac host and the Companion phone.

- **Rules in one place.** Write the permitted commands down once, as data: opcode, field ranges, and which fields
  each host accepts. Generate the Swift checks from that same file in the Mac build.
- **Handshake at connect.** The host states what it supports, for example `{"ftms.wind": true, "ftms.cw": [10, 80]}`.
  The core sends real air terms only where they're accepted. Older hosts keep receiving the folded-in grade, so
  nothing breaks.

The watchdog, release-on-pause and the Mac's native stop stay where they are: the gateway enforces them for every
implementation.

### 3. One scene contract, two renderers

Make the snapshot that feeds the renderer a versioned, documented contract. Generate both the JavaScript reader and
the Swift `ChasePacket` from one schema, including bike, paint and lettering rules. Then:

- the Metal chase view stops drifting from the web one;
- a future native renderer, or a WebGPU one, can be added against the same contract.

### 4. Screens as modules over a small store

Split `createWorld()`'s screens into modules: setup, HUD, finish, garage, watch and replay, Explore.

- Each module renders from the store's snapshot and sends intents.
- Each owns its own DOM.
- They share nothing through closure variables.

No framework is needed. The current `h()` helper and plain modules are enough; the change is the boundaries.

Migrate one screen at a time, starting with the finish screen: it already takes its data as arguments (`review()`).

### 5. Styles in cascade layers, with tokens

Put Astra's CSS into `@layer tokens, base, components, screens, overrides`:

- **Tokens:** move the ride-first colours and radii into one tokens file shared by web and Mac. The Mac's SwiftUI
  colours can be generated from the same file.
- **Components:** give each component one file (panel, row, chip, stat strip, chart).
- **Overrides:** delete each redesign override block once its component file absorbs it.

The goal is that a new look never needs a higher-specificity selector to win.

### 6. Local-first data with a schema and sync

One store module owns every Astra key. Each record type has:

- a version and a validator (these already exist in `astra-identity.js`, so they move rather than get written);
- a migration step;
- a sync policy: local only, last-writer-wins, or merge.

This replaces each feature's own `idb.get`/`put` and server call with one sync loop that can retry offline. That
matters more now that Astra installs as an app.

### 7. Types without a build step

Keep shipping plain ES modules, minified as today. Add JSDoc types and run `tsc --checkJs --noEmit` in CI over:

- the ride core;
- the gateway;
- the snapshot contract;
- the store.

That catches mistakes this week's work only found late, such as names that collide or arguments passed in the wrong
shape.

### 8. Compile every host on every change

The Swift app is compiled only on manual or release runs. This week, a broken Mac build reached a release candidate
before anyone compiled it. Two changes:

- Run the macOS validate job on every push that touches `.tools/astra-mac/**` or the contract files.
- Make engine-to-host compatibility a test: the engine declares the host capabilities it needs, and CI checks them
  against the oldest Mac build still allowed to receive world patches.

## Order of work

| Phase | Change | Risk | First visible result |
| --- | --- | --- | --- |
| 1 | Cascade layers and tokens (5); Swift compile on every change (8); `checkJs` on the trainer code (7) | Low | Redesign passes without override blocks; Mac breakage caught at push |
| 2 | Device gateway and capability handshake (2) | Medium | Real air and wind sent to trainers and hosts that accept them |
| 3 | Ride core extracted and tested headless, still on the main thread (1, first half) | Medium | Physics and trainer tests without a browser |
| 4 | Ride core moved into its worker (1, second half) | Medium | Steady trainer timing under UI load |
| 5 | Screens as modules, finish screen first (4) | Low per screen | `createWorld()` shrinks one screen at a time |
| 6 | Scene contract with generated readers (3) | Medium | Metal chase view in step with the web |
| 7 | Store, schema and sync (6) | Medium | Offline-safe Garage, preferences and passport sync |

Every phase ships on its own and leaves the current tests passing. None needs a pause in feature work.

## What stays

- The physics model, the renderer and its worker, the recorder's safety rules (watchdog, stale-data stop, release
  on pause), the FIT pipeline, and the Cloudflare Workers back end.
- Plain ES modules served minified, with no bundler.
- The end-to-end suite. It becomes the safety net for each extraction.

## Open questions

- **Position drag.** The engine proposal suggests a tuck at about −15% drag and standing at about +10%. Existing tests
  state that drag area is fixed for the whole ride, so that draft savings and race fairness stay comparable.
  Choose one rule before the ride core fixes it in place.
- **Virtual gears as ratios.** This is cleaner in the ride core than in the grade offset used today. It changes how
  every gear feels, so it needs a ride test with real trainers first.

## Status (Astra 11.10.1)

Built:

- **Contract and gateway (2, 3).** `fitness/astra-contract.js` holds the chase-packet bounds and re-exports the trainer
  rules from `ride-recorder.js`; `.tools/astra-mac/contract.mjs` generates `Contract.swift`, which the Mac host's
  command check and `ChasePacket` now read. The Mac host answers a `contract` request; an older host's refusal, or
  no answer within a second, keeps contract 1. Unit tests run every terrain command and real chase packets through
  the host's checks.
- **Ride core (1, first half).** `fitness/astra-ride-core.js`: breathing, the live step, trainer feel, snapshots and
  `simulate`, which rides a power trace headless. Unit tests cover it with no browser.
- **Finish screen as a module (4, first screen).** `fitness/astra-review.js`.
- **Types (7).** `tsc` over the `// @ts-check` modules (`.tools/tests/tsconfig.astra.json`, unit test
  `astra-types.test.mjs`).
- **Compile every host (8).** The Astra Mac check workflow type-checks every Swift source for both architectures on
  every change to the Mac app or the contract.

Changed from the plan:

- **The live step stays on the main thread.** Web Bluetooth only exists there, so each trainer command is written
  from the main thread whatever runs the physics. A worker would add a frame of delay without steadier control.
- **Air and wind stay folded into the grade.** Astra's speed comes from measured power and virtual gears, not the
  trainer's flywheel, so a trainer's own wind model would work from the wrong speed. The handshake lets a host
  narrow its ranges, not widen the air terms.
- **The Fitness shell has a 60-file offline budget,** already full. New Astra modules are network-only (as the rest
  of the 3D ride is), and the trainer rules live in the recorder that the shell already keeps.

Not yet done: cascade layers for `alpine.css` (5) and the local data store (6). Both change behaviour across the
whole app at once, so each needs its own visual and migration pass rather than riding along with this one.
