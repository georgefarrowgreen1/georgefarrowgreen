// The differential check inside workerd, the runtime the Worker runs in, whose Math.sin, Math.cos and Math.atan2
// are not Node's (the reason the Wasm calls the host's): JS and Rust run side by side in one isolate, on the same
// generated cases as the unit test, and the counts come back. The .wasm is imported as a WebAssembly.Module, as
// in the deployed Worker.
//   node rust/routenet/workerd/check.mjs [cases per function, default 500]
import { mkdtempSync, writeFileSync, copyFileSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../../../", import.meta.url).pathname;
const require = createRequire(ROOT + ".tools/tests/package.json");
const esbuild = require("esbuild");
// (the binary itself: .bin/workerd is a Node shim, and killing it leaves workerd running)
const WORKERD = ROOT + `.tools/tests/node_modules/@cloudflare/workerd-${process.platform}-${process.arch === "x64" ? "64" : process.arch}/bin/workerd`;
const CASES = Number(process.argv[2]) || 500;
const dir = mkdtempSync(join(tmpdir(), "routenet-workerd-"));

const entry = `
import * as js from ${JSON.stringify(ROOT + "functions/_fitroutenetwork.js")};
import * as rs from ${JSON.stringify(ROOT + "functions/_fitroutenetwork.rs.js")};
import { makeCase } from ${JSON.stringify(ROOT + "rust/routenet/node/cases.mjs")};
function same(a, b) {
  if (typeof a === "number" && typeof b === "number") return Object.is(a, b);
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && same(a[k], b[k]));
}
const run = (f, args) => { try { return { v: f(...args) }; } catch (e) { return { e: e.constructor.name }; } };
export default {
  async fetch(request) {
    const url = new URL(request.url), name = url.searchParams.get("name");
    const from = +url.searchParams.get("from"), to = +url.searchParams.get("to");
    const out = { name, cases: 0, identical: 0, found: 0, first: null };
    for (let i = from; i < to; i++) {
      let args = null;
      for (let k = 0; !args; k++) args = makeCase(name, i + k * 1e7);
      const a = run(js[name], structuredClone(args)), b = run(rs[name], structuredClone(args));
      const ok = a.e || b.e ? a.e === b.e : same(a.v, b.v);
      out.cases++;
      if (ok) out.identical++; else out.first ??= i;
      if (!a.e && a.v !== null && !(Array.isArray(a.v) && !a.v.length)) out.found++;
    }
    // (the runtime's own Math, for the record: Node's cos(0.9) is 0.6216099682706644)
    out.cos09 = Math.cos(0.9);
    return Response.json(out);
  },
};`;
writeFileSync(join(dir, "entry.js"), entry);
await esbuild.build({
  entryPoints: [join(dir, "entry.js")], bundle: true, format: "esm", outfile: join(dir, "worker.js"), logLevel: "error",
  plugins: [{ name: "wasm", setup(b) { b.onResolve({ filter: /\.wasm$/ }, () => ({ path: "routenet_bg.wasm", external: true })); } }],
});
copyFileSync(ROOT + "rust/routenet/pkg/routenet_bg.wasm", join(dir, "routenet_bg.wasm"));
const port = 18000 + Math.floor(Math.random() * 1000);
writeFileSync(join(dir, "config.capnp"), `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = ( services = [ (name = "main", worker = .w) ],
  sockets = [ (name = "http", address = "127.0.0.1:${port}", http = (), service = "main") ] );
const w :Workerd.Worker = ( modules = [ (name = "worker.js", esModule = embed "worker.js"),
  (name = "routenet_bg.wasm", wasm = embed "routenet_bg.wasm") ], compatibilityDate = "2026-06-17" );
`);
const server = spawn(WORKERD, ["serve", join(dir, "config.capnp")], { stdio: ["ignore", "ignore", "pipe"] });
let errors = "";
server.stderr.on("data", (d) => (errors += d));
try {
  for (let tries = 0; ; tries++) {
    try { await fetch(`http://127.0.0.1:${port}/?name=indexedWaypoints&from=1&to=1`); break; }
    catch { if (tries > 100) throw new Error("workerd did not start: " + errors); await new Promise((r) => setTimeout(r, 100)); }
  }
  const names = ["indexedWaypoints", "networkWaypoints", "excursionWaypoints", "terrainWaypoints", "connectorWaypoints", "junctionWaypoints"];
  let all = true;
  for (const name of names) {
    const total = { cases: 0, identical: 0, found: 0, first: null };
    for (let from = 1; from <= CASES; from += 100) {
      const r = await (await fetch(`http://127.0.0.1:${port}/?name=${name}&from=${from}&to=${Math.min(CASES + 1, from + 100)}`)).json();
      total.cases += r.cases; total.identical += r.identical; total.found += r.found; total.first ??= r.first; total.cos09 = r.cos09;
    }
    all &&= total.identical === total.cases;
    console.log(`${name}: ${total.cases} cases in workerd, ${total.identical} identical (JS found ${total.found})` +
      (total.first === null ? "" : `, first difference at case ${total.first}`) + `; workerd Math.cos(0.9) = ${total.cos09}`);
  }
  process.exitCode = all ? 0 : 1;
} finally {
  server.kill("SIGKILL"); // workerd waits on open keep-alive connections after SIGTERM
  rmSync(dir, { recursive: true, force: true });
}
process.exit();
