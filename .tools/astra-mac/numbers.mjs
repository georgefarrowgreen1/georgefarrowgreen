// Astra for Mac build numbers, worked out in one place:
//   hostBuild(version)  the app's CFBundleVersion for major.feature.minor
//   minimumHost(...)    the oldest app a World patch's ride code can run on
// A World patch is numbered host + 1 to host + 99 (feed.mjs), so every host
// build leaves ninety-nine numbers free above it.
//
//   node numbers.mjs 12.10.1   prints that version's build
//   node numbers.mjs --check   exits 1 unless release.json and Info.plist
//                              carry the build release.json's version gets
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";

// Up to 12.9.1 the build was major·10000 + feature·1000 + minor·100, which
// gives 12.10.1 and 13.0.1 the same number (130100). Those builds are on
// riders' Macs, and an app or patch compares builds as plain integers, so the
// old numbers stay as they were and every later version is numbered
//   major·1000000 + feature·10000 + minor·100
// (12.9.2 is 12090200, 12.10.1 is 12100100, 13.0.1 is 13000100). Feature and
// minor run to 99 without a collision, the next version is always at least
// 100 higher, and every number is above any build or patch shipped before
// (the old scheme never reached 1000000).
export const lastLegacy = [12, 9, 1];
export function parse(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(version));
  if (!match) throw Error("Use a major.feature.minor version, not " + version + ".");
  return match.slice(1).map(Number);
}
const order = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
export function hostBuild(version) {
  const [major, feature, minor] = parse(version);
  if (order([major, feature, minor], lastLegacy) <= 0) return major * 10000 + feature * 1000 + minor * 100;
  if (feature > 99 || minor > 99 || major > 2000) throw Error("Astra for Mac " + version + " has no build number.");
  return major * 1000000 + feature * 10000 + minor * 100;
}

// What a ride bundle needs from its host. Bridge 1 (owner-scoped storage,
// private roads, the phone bridges) arrived in 10.3.0, the floor every
// published patch has declared.
export const bridgeFloor = 103001;
// Each native action the ride can send, with the first Mac build that
// answers it. Every action here is in Host.swift (and Devices.swift for the
// Bluetooth operations) as far back as this repository's history goes
// (11.5.1); "contract" arrived in 12.2.1, but an older host answers it with
// an error and the engine keeps contract 1, so it needs nothing newer. A new
// action the ride can't do without gets the build of the first Mac release
// that handles it: then a patch that uses it is refused by older apps.
export const nativeActions = Object.fromEntries([
  "api", "begin", "bluetooth", "del", "export", "fan", "get", "home", "metalFrame", "metalStop", "passport",
  "put", "ready", "relay", "screens", "status", "surface", "sync", "telemetry", "updates", "verifyAstra",
  "contract", "disconnect", "notify", "pair", "read", "reconnect", "unsubscribe", "write",
].map(name => [name, bridgeFloor]));
// The packet bounds a host enforces are generated into Contract.swift from
// fitness/astra-contract.js. Each generated file, by SHA-256, with the first
// Mac build that enforces it. The current one's numbers are those MetalRide
// and Devices checked by hand back to 11.5.1. Change the contract and the
// unit test fails until the new file is listed here with the build that
// ships it; a patch with an unlisted contract is refused.
export const contracts = {
  "5d5e58aff3a21953bdbe4c4824e785b1a0c57c6fbd64ceab8f9d19e512d98432": bridgeFloor,
};
export const fingerprint = text => createHash("sha256").update(text).digest("hex");
// The lowest host for ride code `source` (astra.js) built with the contract
// whose generated Swift is `contract`.
export function minimumHost(source, contract, actions = nativeActions, known = contracts) {
  const host = known[fingerprint(contract)];
  if (!host) throw Error("No Mac build enforces this ride's contract yet. Ship one and list its Contract.swift in numbers.mjs.");
  let least = Math.max(bridgeFloor, host);
  for (const [name, build] of Object.entries(actions))
    if (build > least && source.includes(JSON.stringify(name))) least = build;
  return least;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  if (arg === "--check") {
    const release = JSON.parse(await readFile(new URL("release.json", import.meta.url), "utf8"));
    const plist = await readFile(new URL("Info.plist", import.meta.url), "utf8");
    const want = String(hostBuild(release.version));
    const shown = /<key>CFBundleVersion<\/key><string>(\d+)<\/string>/.exec(plist)?.[1];
    if (String(release.build) !== want || shown !== want) {
      console.error(`Astra for Mac ${release.version} is build ${want}: release.json says ${release.build}, Info.plist ${shown}.`);
      process.exit(1);
    }
  } else if (arg) console.log(hostBuild(arg));
  else throw Error("Usage: numbers.mjs version | --check");
}
