#!/bin/bash
# Mount a built Astra disk image, check the universal ad hoc app, and launch it.
# A missing virtual GPU on GitHub's Intel runners aborts inside Metal. Launch is
# retried once; a second abort is a failed verification, with that cause in the log.
set -euo pipefail
cd "$(dirname "$0")"
meta=$(node -e 'const r=require("./release.json"); if(!/^\d+\.\d+\.\d+$/.test(r.version)||!/^\d+$/.test(String(r.build))) process.exit(1); process.stdout.write(r.version+" "+r.build)')
read -r version build <<<"$meta"
dmg=${1:-dist/Astra-${version}-universal.dmg}
[[ -s "$dmg" ]]
mount=$(mktemp -d "${RUNNER_TEMP:-/tmp}/astra-check.XXXXXX")
cleanup() { hdiutil detach "$mount" >/dev/null 2>&1 || true; rm -rf "$mount"; }
trap cleanup EXIT
hdiutil attach -nobrowse -readonly -mountpoint "$mount" "$dmg"
app="$mount/Astra.app"
codesign --verify --strict --deep "$app"
codesign -dv "$app" 2>&1 | grep 'Signature=adhoc'
if [[ "${ASTRA_ARCH:-both}" == "arm64" || "${ASTRA_ARCH:-both}" == "x86_64" ]]; then
  lipo "$app/Contents/MacOS/Astra" -verify_arch "$ASTRA_ARCH"
else
  lipo "$app/Contents/MacOS/Astra" -verify_arch arm64 x86_64
  lipo -archs "$app/Contents/MacOS/Astra"
fi
test "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")" = "$version"
test "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$app/Contents/Info.plist")" = "$build"
test -s "$app/Contents/Resources/World/index.html"
node --check "$app/Contents/Resources/World/astra.js"
if [[ -n "${RUNNER_TEMP:-}" ]]; then
  rm -rf "$RUNNER_TEMP/astra-world-from-disk"
  ditto "$app/Contents/Resources/World" "$RUNNER_TEMP/astra-world-from-disk"
fi
test -L "$mount/Applications"
installed="${RUNNER_TEMP:-/tmp}/Astra.app"
rm -rf "$installed"
ditto "$app" "$installed"
chmod 755 "$installed/Contents/MacOS/Astra"
launch_once() {
  local log=$1 pid
  : >"$log"
  "$installed/Contents/MacOS/Astra" >"$log" 2>&1 &
  pid=$!
  local i
  for i in $(seq 1 45); do
    if grep -q 'Astra ride engine ready' "$log"; then break; fi
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    sleep 1
  done
  if ! grep -q 'Astra ride engine ready' "$log"; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
    return 1
  fi
  sleep 3
  if ! kill -0 "$pid" 2>/dev/null; then
    wait "$pid" 2>/dev/null || true
    return 1
  fi
  kill "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
  return 0
}
log="${RUNNER_TEMP:-/tmp}/astra-launch.log"
if ! launch_once "$log"; then
  echo "Astra did not stay open through launch (attempt 1)." >&2
  tail -40 "$log" >&2 || true
  if ! launch_once "$log"; then
    echo "Astra did not stay open through launch (attempt 2)." >&2
    tail -40 "$log" >&2 || true
    if grep -q 'Target device architecture is nil' "$log"; then
      echo "The Intel runner's virtual GPU aborted inside Metal (MTLLoader: target device architecture is nil). The ride-engine check runs the installed app; it does not require a Metal device, and a second launch also died." >&2
    fi
    exit 1
  fi
fi
echo "Astra reached the native bridge and stayed open through launch ($(uname -m))"
if [[ "${ASTRA_WRITE_SUMS:-}" == 1 ]]; then
  (cd "$(dirname "$dmg")" && shasum -a 256 "$(basename "$dmg")" > SHA256SUMS)
fi
