#!/bin/bash
# Build a Universal 2 app on macOS with Xcode 15.3+ from either this repo or the source kit.
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(uname -s)" != Darwin ]]; then
  echo "Astra needs macOS, Xcode and the macOS SDK." >&2
  exit 1
fi
# The build number is the version's, by the rule in numbers.mjs: a hand-typed
# one could repeat an earlier release's and stop updates and World patches.
node numbers.mjs --check
identity="${DEVELOPER_ID:--}"
if [[ -n "${NOTARY_PROFILE:-}" && "$identity" == "-" ]]; then
  echo "Notarisation needs a Developer ID Application identity." >&2
  exit 1
fi
mkdir -p dist
stage=$(mktemp -d "$PWD/dist/stage.XXXXXX")
trap 'rm -rf "$stage"' EXIT
app="$stage/Astra.app"
contents="$app/Contents"
mkdir -p "$contents"/{MacOS,Resources,Frameworks}
cp Info.plist "$contents/"
cp Astra.icns "$contents/Resources/"
if [[ -d World && -f World/astra.js ]]; then
  ditto World "$contents/Resources/World"
else
  node bundle.mjs "$contents/Resources/World"
fi
if [[ -n "${ASTRA_UPDATE_FEED:-}${ASTRA_UPDATE_PUBLIC_KEY:-}" ]]; then
  [[ "$identity" != "-" && "${ASTRA_UPDATE_FEED:-}" = https://* && -n "${ASTRA_UPDATE_PUBLIC_KEY:-}" ]] || {
    echo "Updates require a Developer ID, HTTPS update feed and EdDSA public key." >&2
    exit 1
  }
  swift build -c release --arch arm64 --arch x86_64
  bin=$(swift build -c release --arch arm64 --arch x86_64 --show-bin-path)
  cp "$bin/Astra" "$contents/MacOS/Astra"
  framework="$bin/Sparkle.framework"
  if [[ ! -d "$framework" ]]; then
    framework=$(find .build/artifacts -type d -name Sparkle.framework -path '*/macos-*/*' -print -quit)
  fi
  dest="$contents/Frameworks/Sparkle.framework"
  ditto "$framework" "$dest"
  install_name_tool -add_rpath '@executable_path/../Frameworks' "$contents/MacOS/Astra"
  plutil -insert SUFeedURL -string "$ASTRA_UPDATE_FEED" "$contents/Info.plist"
  plutil -insert SUPublicEDKey -string "$ASTRA_UPDATE_PUBLIC_KEY" "$contents/Info.plist"
else
  # The ad hoc build stays self-contained, without a third-party updater.
  # Swift 6.3.3 exits with no diagnostic when this module is cross-compiled
  # to x86_64, so that slice is compiled on an Intel Mac and joined here.
  # Leave swiftc's own output on the terminal. A redirected log hid the
  # failure and the shell then exited before the message could be printed.
  requested="${ASTRA_ARCH:-both}"
  case "$requested" in
    both|arm64|x86_64) ;;
    *) echo "ASTRA_ARCH must be both, arm64, or x86_64." >&2; exit 1 ;;
  esac
  if [[ "$requested" == "both" && "$(uname -m)" != "x86_64" ]]; then
    echo "This Mac cannot cross-compile the Intel slice. Set ASTRA_ARCH=arm64 here and compile x86_64 on Intel." >&2
    exit 1
  fi
  if [[ "$requested" == "x86_64" && "$(uname -m)" != "x86_64" ]]; then
    echo "Refusing to cross-compile x86_64 on $(uname -m)." >&2
    exit 1
  fi
  for arch in arm64 x86_64; do
    if [[ "$requested" != "both" && "$requested" != "$arch" ]]; then continue; fi
    # stderr is not redirected, so a compiler crash stays on the job log.
    echo "Compiling Astra for $arch (-O)"
    set +e
    xcrun --sdk macosx swiftc -swift-version 5 -parse-as-library -O -module-name Astra \
      -target "$arch-apple-macosx14.0" Sources/Astra/*.swift -o "$stage/$arch"
    code=$?
    set -e
    echo "swiftc $arch exit $code"
    if [[ "$code" -ne 0 ]]; then exit "$code"; fi
    cp "$stage/$arch" "$PWD/dist/Astra-$arch"
    echo "saved dist/Astra-$arch"
  done
  echo "placing the executable"
  if [[ -n "${ASTRA_LIPO_WITH:-}" ]]; then
    if [[ "$requested" == "both" || ! -f "$ASTRA_LIPO_WITH" ]]; then
      echo "ASTRA_LIPO_WITH must be the other slice." >&2
      exit 1
    fi
    lipo -create "$stage/$requested" "$ASTRA_LIPO_WITH" -output "$contents/MacOS/Astra"
  elif [[ "$requested" == "both" ]]; then
    lipo -create "$stage/arm64" "$stage/x86_64" -output "$contents/MacOS/Astra"
  else
    cp -p "$stage/$requested" "$contents/MacOS/Astra"
  fi
  # lipo writes a new file without the execute bit. The disk then launches
  # with "Permission denied".
  chmod 755 "$contents/MacOS/Astra"
  ls -l "$contents/MacOS/Astra"
  rm -f "$stage/arm64" "$stage/x86_64"
fi
if [[ -n "${ASTRA_LIPO_WITH:-}" || "${ASTRA_ARCH:-both}" == "both" ]]; then
  lipo "$contents/MacOS/Astra" -verify_arch arm64 x86_64
else
  lipo "$contents/MacOS/Astra" -verify_arch "$ASTRA_ARCH"
fi
read -r version build beta < <(node -e 'const r=require("./release.json"); if(!/^\d+\.\d+\.\d+$/.test(r.version)||!/^\d+$/.test(String(r.build))) process.exit(1); process.stdout.write([r.version,r.build,r.beta===false?"0":"1"].join(" ")+"\n")')
echo "Astra $version ($build) beta=$beta"
plutil -replace CFBundleShortVersionString -string "${ASTRA_VERSION:-$version}" "$contents/Info.plist"
plutil -replace CFBundleVersion -string "${ASTRA_BUILD:-$build}" "$contents/Info.plist"
plutil -replace AstraBeta -bool "$([[ ${ASTRA_BETA:-$beta} == 1 ]] && echo true || echo false)" "$contents/Info.plist"
plutil -lint "$contents/Info.plist"
sign=(codesign --force --sign "$identity")
if [[ "$identity" != "-" ]]; then sign+=(--timestamp --options runtime); fi
if [[ -n "${dest:-}" ]]; then
  for part in XPCServices/Installer.xpc XPCServices/Downloader.xpc Autoupdate Updater.app; do
    if [[ -e "$dest/Versions/Current/$part" ]]; then
      "${sign[@]}" "$dest/Versions/Current/$part"
    fi
  done
  "${sign[@]}" "$dest"
fi
app_sign=("${sign[@]}")
if [[ "$identity" != "-" ]]; then
  # The hardened runtime refuses WebKit's microphone (ride voice chat) unless
  # the app is entitled to audio input.
  [[ -f Astra.entitlements ]] || { echo "Astra.entitlements is missing." >&2; exit 1; }
  plutil -lint Astra.entitlements
  app_sign+=(--entitlements "$PWD/Astra.entitlements")
fi
"${app_sign[@]}" "$app"
codesign --verify --deep --strict --verbose=2 "$app"
ln -s /Applications "$stage/Applications"
disk="$PWD/dist/Astra-${ASTRA_VERSION:-$version}-universal.dmg"
hdiutil create -ov -volname Astra -srcfolder "$stage" -format UDZO "$disk"
if [[ "$identity" != "-" ]]; then "${sign[@]}" "$disk"; fi
if [[ -n "${NOTARY_PROFILE:-}" ]]; then
  xcrun notarytool submit "$disk" --keychain-profile "$NOTARY_PROFILE" --wait
  xcrun stapler staple "$disk"
  xcrun stapler validate "$disk"
fi
hdiutil verify "$disk"
shasum -a 256 "$disk"
echo "$disk"
