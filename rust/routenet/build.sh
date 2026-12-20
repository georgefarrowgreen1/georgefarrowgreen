#!/bin/sh
# Builds the route network's WebAssembly and its wasm-bindgen glue into rust/routenet/pkg/ (kept in the
# repository: functions/_fitroutenetwork.rs.js imports it, and the Workers build bundles what it imports).
#   sh rust/routenet/build.sh           the shipped build (pkg/)
#   sh rust/routenet/build.sh bench     also the benchmark's builds (target/pkg-bench, target/pkg-bench-fdlibm)
set -eu
cd "$(dirname "$0")"
BINDGEN="${WASM_BINDGEN:-wasm-bindgen}"
want="0.2.130"
have="$("$BINDGEN" --version | awk '{print $2}')"
[ "$have" = "$want" ] || { echo "wasm-bindgen CLI $have, crate $want: cargo install wasm-bindgen-cli --version $want" >&2; exit 1; }

cargo build --release --target wasm32-unknown-unknown
"$BINDGEN" --target web --remove-name-section --remove-producers-section --out-dir pkg --out-name routenet target/wasm32-unknown-unknown/release/routenet.wasm
rm -f pkg/.gitignore pkg/package.json pkg/README.md

if [ "${1:-}" = "bench" ]; then
  cargo build --release --target wasm32-unknown-unknown --features bench --target-dir target/bench
  "$BINDGEN" --target web --out-dir target/pkg-bench --out-name routenet target/bench/wasm32-unknown-unknown/release/routenet.wasm
  cargo build --release --target wasm32-unknown-unknown --features bench,fdlibm --target-dir target/bench-fdlibm
  "$BINDGEN" --target web --out-dir target/pkg-bench-fdlibm --out-name routenet target/bench-fdlibm/wasm32-unknown-unknown/release/routenet.wasm
fi
ls -l pkg/routenet_bg.wasm
