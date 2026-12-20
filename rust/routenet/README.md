# routenet

A Rust port of `functions/_fitroutenetwork.js` (and what it reaches in `_fitroutechoices.js`,
`fitness/routes-geometry.js` and `workers/routing/src/{coverage,settlements}.js`), compiled to
WebAssembly. `functions/_fitroutenetwork.rs.js` has the same six exports, backed by `pkg/`.

Results are bit-identical to the JS. JS numeric semantics are reproduced in `src/js.rs`
(toFixed(6), Math.hypot, Math.min/max, V8's sort). Math.sin, Math.cos and Math.atan2 are imported
from the host: their bits differ between V8 builds (Node 22 and workerd disagree on a few percent
of values), so no Rust implementation can match every runtime. The `fdlibm` feature uses a Rust
fdlibm instead. It matches Node 22 only, and it is used only for benchmarking.

`pkg/` is generated and checked in, because the wrapper imports it. Rebuild after any change:

    sh rust/routenet/build.sh          # pkg/ (needs wasm-bindgen-cli 0.2.130, target wasm32-unknown-unknown)
    sh rust/routenet/build.sh bench    # also target/pkg-bench{,-fdlibm} for bench.mjs

Tests:

    node --test .tools/tests/unit/fitroutenetwork-rs.test.mjs        # ROUTENET_CASES=1000 for a quick run (default 10000, ~12 min)
    node --import ./rust/routenet/node/swap.mjs --test .tools/tests/unit/fitroutechoices.test.mjs .tools/tests/unit/fitroutequality.test.mjs
    (cd rust/routenet && cargo test --test fuzz)                      # ROUTENET_FUZZ=200000 cargo test --release --test fuzz
    node rust/routenet/workerd/check.mjs 200                          # JS and Rust side by side inside workerd

Benchmarks:

    node rust/routenet/bench.mjs [--json] [--native] [--cases 30] [--rounds 30] [--warmup 5] [--only networkWaypoints,...]
