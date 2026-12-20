// Per-call time of the route network's six functions, JS against Rust, on the same realistic inputs
// (rust/routenet/node/cases.mjs: the calls that don't throw, in the mix the generators give), in one Node process:
//   js              functions/_fitroutenetwork.js
//   rs-flat         functions/_fitroutenetwork.rs.js as shipped: arguments packed into a Float64Array, the host's
//                   Math.sin/cos/atan2 (exact in any runtime); timed with the crossing (packing, copying, unpacking)
//   rs-flat-fdlibm  the same with sin/cos in Rust (fdlibm, as Node's: exact in Node only, not in workerd)
//   rs-serde        the JS objects read by serde-wasm-bindgen, results built by it
//   rs-json         JSON.stringify in, serde_json, JSON.parse out
//   wasm-loop, wasm-loop-fdlibm   the computation repeated inside the Wasm on one decoded input: no crossing
//   native          (--native) cargo bench on this machine: Rust without Wasm or JS (glibc's sin/cos/atan2)
// Each variant's results are also checked against the JS (identical = deep-equal, every number the same bits).
//
//   sh rust/routenet/build.sh bench      (once: builds the benchmark's Wasm variants into rust/routenet/target/)
//   node rust/routenet/bench.mjs [--json] [--cases 30] [--rounds 30] [--warmup 5] [--only networkWaypoints,...] [--native]
import { register } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { cpus } from "node:os";

const HERE = new URL("./", import.meta.url);
const target = (p) => new URL(`target/${p}`, HERE);
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
};
const JSON_OUT = process.argv.includes("--json"), NATIVE = process.argv.includes("--native");
const CASES = Number(arg("cases", 30)), ROUNDS = Number(arg("rounds", 30)), WARMUP = Number(arg("warmup", 5));
for (const dir of ["pkg-bench", "pkg-bench-fdlibm"]) {
  if (!existsSync(target(`${dir}/routenet_bg.wasm`))) {
    console.error(`rust/routenet/target/${dir} is missing: run sh rust/routenet/build.sh bench`);
    process.exit(1);
  }
}
register("./node/hooks.mjs", import.meta.url, { data: { variants: { fdlibm: target("pkg-bench-fdlibm/").href } } });

const js = await import("../../functions/_fitroutenetwork.js");
const rsFlat = await import("../../functions/_fitroutenetwork.rs.js");
const rsFdlibm = await import("../../functions/_fitroutenetwork.rs.js?routenet=fdlibm");
const fdlibmPkg = await import(target("pkg-bench-fdlibm/routenet.js").href); // (initialised by the import above)
const benchPkg = await import(target("pkg-bench/routenet.js").href);
benchPkg.initSync({ module: (await import(target("pkg-bench/routenet_bg.wasm").href)).default });
const { makeCase, NAMES } = await import("./node/cases.mjs");
const { difference } = await import("./node/differ.mjs");
const only = arg("only", null)?.split(",") ?? NAMES;

const withAnchors = (sliced, q, found) => {
  if (found === null) return null;
  const [rank, bit, points] = found;
  const given = sliced[rank].points, anchors = bit === 1 ? given : [...given].reverse();
  return [q.start, points[1], ...anchors, points[5], q.start];
};
const serde = {
  indexedWaypoints: (c, q, s) => { const sliced = c.slice(0, 16); return withAnchors(sliced, q, benchPkg.indexed_waypoints_serde(sliced, q, s)); },
  networkWaypoints: (t, q) => benchPkg.network_waypoints_serde(t, q),
  excursionWaypoints: (r, e, q) => benchPkg.excursion_waypoints_serde(r, e, q),
  terrainWaypoints: (r, roads, q) => benchPkg.terrain_waypoints_serde(r, roads ?? null, q),
  connectorWaypoints: (t, s, q) => benchPkg.connector_waypoints_serde(t, s, q),
  junctionWaypoints: (t, q) => benchPkg.junction_waypoints_serde(t, q),
};
const S = (v) => JSON.stringify(v ?? null);
const json = {
  indexedWaypoints: (c, q, s) => { const sliced = c.slice(0, 16); return withAnchors(sliced, q, JSON.parse(benchPkg.indexed_waypoints_json(S(sliced), S(q), s))); },
  networkWaypoints: (t, q) => JSON.parse(benchPkg.network_waypoints_json(S(t), S(q))),
  excursionWaypoints: (r, e, q) => JSON.parse(benchPkg.excursion_waypoints_json(S(r), S(e), S(q))),
  terrainWaypoints: (r, roads, q) => JSON.parse(benchPkg.terrain_waypoints_json(S(r), S(roads), S(q))),
  connectorWaypoints: (t, s, q) => JSON.parse(benchPkg.connector_waypoints_json(S(t), S(s), S(q))),
  junctionWaypoints: (t, q) => JSON.parse(benchPkg.junction_waypoints_json(S(t), S(q))),
};
const VARIANTS = { js, "rs-flat": rsFlat, "rs-flat-fdlibm": rsFdlibm, "rs-serde": serde, "rs-json": json };

// ---- the flat layout (as functions/_fitroutenetwork.rs.js packs it), for the in-Wasm loops and cargo bench ----
const nan = (v) => (typeof v === "number" ? v : NaN);
function routeFlat(route, out) {
  out.push(route.coords.length, nan(route.metres));
  for (const c of route.coords) out.push(c[0], c[1]);
}
function roadsFlat(roads, out) {
  if (roads == null) return out.push(0);
  out.push(1, ...["total", "trail", "gravel", "blocked", "mtbOnly", "unpaved", "difficultGravel", "difficultMtb"].map((k) => nan(roads[k])));
  if (roads.sections == null) out.push(-1);
  else {
    out.push(roads.sections.length);
    for (const s of roads.sections) out.push(nan(s.start), nan(s.end));
  }
  out.push(roads.runs?.length ?? 0);
  for (const r of roads.runs ?? []) out.push(nan(r.start), nan(r.end), nan(r.metres));
}
const tracksFlat = (tracks, withRoads = true) => {
  const out = [tracks.length];
  for (const t of tracks) { routeFlat(t.route, out); if (withRoads) roadsFlat(t.roads, out); }
  return out;
};
const queryFlat = (q) => [q.start[0], q.start[1], q.metres, { road: 0, gravel: 1, mtb: 2 }[q.surface] ?? 3, q.avoidUnpaved ? 1 : 0];
function flatInputs(name, args) {
  if (name === "indexedWaypoints") return { name, corridors: args[0].slice(0, 16), seed: args[2], query: queryFlat(args[1]) };
  const base = { name, query: queryFlat(args.at(-1)) };
  switch (name) {
    case "networkWaypoints": case "junctionWaypoints": return { ...base, tracks: tracksFlat(args[0]) };
    case "excursionWaypoints": { const route = []; routeFlat(args[0], route); return { ...base, route, from: args[1].from, to: args[1].to }; }
    case "terrainWaypoints": { const track = []; routeFlat(args[0], track); roadsFlat(args[1], track); return { ...base, track }; }
    case "connectorWaypoints": return { ...base, tracks: tracksFlat(args[0]), scouts: tracksFlat(args[1], false) };
  }
}
function loopOnce(pkg, f, times) {
  const [lon, lat, m, s, a] = f.query, F = (v) => new Float64Array(v);
  switch (f.name) {
    case "indexedWaypoints": return pkg.loop_indexed_waypoints(f.corridors, lon, lat, m, s, !!a, f.seed, times);
    case "networkWaypoints": return pkg.loop_network_waypoints(F(f.tracks), lon, lat, m, s, !!a, times);
    case "excursionWaypoints": return pkg.loop_excursion_waypoints(F(f.route), f.from, f.to, lon, lat, m, s, !!a, times);
    case "terrainWaypoints": return pkg.loop_terrain_waypoints(F(f.track), lon, lat, m, s, !!a, times);
    case "connectorWaypoints": return pkg.loop_connector_waypoints(F(f.tracks), F(f.scouts), lon, lat, m, s, !!a, times);
    case "junctionWaypoints": return pkg.loop_junction_waypoints(F(f.tracks), lon, lat, m, s, !!a, times);
  }
}

// ---- the corpus: the first CASES calls of each function that the JS answers without throwing ----
const corpus = {};
for (const name of only) {
  const list = [];
  for (let seed = 1; list.length < CASES && seed < CASES * 20; seed++) {
    const args = makeCase(name, seed);
    if (!args) continue;
    try { js[name](...structuredClone(args)); } catch { continue; }
    list.push(args);
  }
  corpus[name] = list;
}

const stats = (us) => {
  const s = [...us].sort((a, b) => a - b), at = (q) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(s.length * q) - 1))];
  return { calls: s.length, median_us: at(.5), p99_us: at(.99), mean_us: s.reduce((a, b) => a + b, 0) / s.length };
};
const median = (v) => stats(v).median_us;
const geomean = (v) => Math.exp(v.reduce((a, b) => a + Math.log(b), 0) / v.length);

const report = { machine: { cpus: cpus().length, model: cpus()[0]?.model, node: process.version }, cases: CASES, rounds: ROUNDS, warmup: WARMUP, functions: {} };
for (const name of only) {
  const cases = corpus[name], variants = Object.keys(VARIANTS);
  const result = { cases: cases.length, inputs: describe(name, cases), variants: {} };
  // correctness on this corpus first
  const expected = cases.map((args) => js[name](...structuredClone(args)));
  for (const v of variants) {
    let identical = 0;
    cases.forEach((args, i) => { try { if (!difference(expected[i], VARIANTS[v][name](...structuredClone(args)))) identical++; } catch {} });
    result.variants[v] = { identical };
  }
  // timing: rounds interleave the variants, each over every case; warm-up rounds are not counted
  const samples = Object.fromEntries(variants.map((v) => [v, cases.map(() => [])]));
  for (let round = -WARMUP; round < ROUNDS; round++) {
    const k = (round + WARMUP) % variants.length, order = [...variants.slice(k), ...variants.slice(0, k)];
    for (const v of order) {
      const fn = VARIANTS[v][name];
      cases.forEach((args, i) => {
        const t = performance.now();
        fn(...args);
        const dt = (performance.now() - t) * 1000;
        if (round >= 0) samples[v][i].push(dt);
      });
    }
  }
  const jsMedians = samples.js.map(median);
  for (const v of variants) {
    const perCase = samples[v].map(median);
    Object.assign(result.variants[v], stats(samples[v].flat()),
      { ratio_to_js: geomean(perCase.map((m, i) => m / jsMedians[i])) });
  }
  // inside the Wasm: calls repeated so each timing covers ~5 ms
  const flats = cases.map((args) => flatInputs(name, args));
  for (const [v, pkg] of [["wasm-loop", benchPkg], ["wasm-loop-fdlibm", fdlibmPkg]]) {
    const per = flats.map(() => []);
    flats.forEach((f, i) => {
      const times = Math.max(1, Math.ceil(5000 / Math.max(1, jsMedians[i])));
      loopOnce(pkg, f, Math.max(1, times >> 2));
      for (let r = 0; r < Math.max(5, ROUNDS >> 2); r++) {
        const t = performance.now();
        loopOnce(pkg, f, times);
        per[i].push((performance.now() - t) * 1000 / times);
      }
    });
    result.variants[v] = { ...stats(per.flat()), ratio_to_js: geomean(per.map((p, i) => median(p) / jsMedians[i])) };
  }
  report.functions[name] = { ...result, flatInputs: flats };
}

if (NATIVE) {
  mkdirSync(target(""), { recursive: true });
  const file = target("bench-inputs.json");
  writeFileSync(file, JSON.stringify({ warmup: WARMUP, rounds: ROUNDS,
    cases: Object.values(report.functions).flatMap((f) => f.flatInputs) }));
  const run = spawnSync("cargo", ["bench", "--bench", "native", "--", file.pathname], { cwd: HERE, encoding: "utf8" });
  if (run.status !== 0) { console.error(run.stderr); process.exit(1); }
  const native = JSON.parse(run.stdout.trim().split("\n").at(-1));
  for (const [name, s] of Object.entries(native)) if (report.functions[name]) report.functions[name].variants.native = s;
}
for (const f of Object.values(report.functions)) delete f.flatInputs;

function describe(name, cases) {
  const points = (t) => t.route?.coords?.length ?? 0;
  const sizes = cases.map((args) => {
    if (name === "indexedWaypoints") return args[0].length;
    if (name === "excursionWaypoints") return args[0].coords?.length ?? 0;
    if (name === "terrainWaypoints") return args[0].coords?.length ?? 0;
    if (name === "connectorWaypoints") return [...args[0], ...args[1]].reduce((s, t) => s + points(t), 0);
    return args[0].reduce((s, t) => s + points(t), 0);
  });
  const unit = name === "indexedWaypoints" ? "corridors" : "route points";
  return `${unit} per call: median ${median(sizes)}, max ${Math.max(...sizes)}`;
}

if (JSON_OUT) console.log(JSON.stringify(report, null, 1));
else {
  console.log(`${report.machine.model} ×${report.machine.cpus}, Node ${report.machine.node}; ${CASES} cases, ${WARMUP} warm-up + ${ROUNDS} rounds`);
  for (const [name, f] of Object.entries(report.functions)) {
    console.log(`\n${name} (${f.cases} cases; ${f.inputs})`);
    console.log("  variant            identical   median µs     p99 µs    mean µs   × JS (geomean)");
    for (const [v, s] of Object.entries(f.variants)) {
      const id = s.identical === undefined ? "" : `${s.identical}/${f.cases}`;
      console.log(`  ${v.padEnd(18)} ${id.padStart(9)} ${s.median_us.toFixed(1).padStart(11)} ${s.p99_us.toFixed(1).padStart(10)} ${s.mean_us.toFixed(1).padStart(10)}   ${s.ratio_to_js === undefined ? "" : s.ratio_to_js.toFixed(2)}`);
    }
  }
}
