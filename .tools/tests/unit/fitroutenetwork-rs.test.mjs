// The route network in Rust (functions/_fitroutenetwork.rs.js, built from rust/routenet) against the JS
// (functions/_fitroutenetwork.js): the same results, bit for bit, on
//  - the arguments every call gets in the existing route tests (recorded as they run),
//  - 10,000 seeded random cases for each of the six functions, shaped like functions/_fitloops.js's (with invalid
//    and odd ones among them: rust/routenet/node/cases.mjs), compared in worker threads,
// and the existing route tests themselves pass with the Rust module in the JS one's place.
// ROUTENET_CASES=1000 runs fewer random cases. After changing the crate: sh rust/routenet/build.sh
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { Worker } from "node:worker_threads";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { deserialize } from "node:v8";

register("../../../rust/routenet/node/hooks.mjs", import.meta.url);
const ROOT = new URL("../../../", import.meta.url).pathname;
const js = await import("../../../functions/_fitroutenetwork.js");
const rs = await import("../../../functions/_fitroutenetwork.rs.js");
const wasm = await import("../../../rust/routenet/pkg/routenet.js");
const { compare } = await import("../../../rust/routenet/node/differ.mjs");
const { NAMES, rng } = await import("../../../rust/routenet/node/cases.mjs");
const { metresBetween } = await import("../../../fitness/routes-geometry.js");
const { inUK } = await import("../../../workers/routing/src/coverage.js");
const { builtUpMetres } = await import("../../../workers/routing/src/settlements.js");

const CASES = Number(process.env.ROUTENET_CASES) || 10000;
const EXISTING = [".tools/tests/unit/fitroutechoices.test.mjs", ".tools/tests/unit/fitroutequality.test.mjs"];

// (a test run of its own, not a part of this one's: without the runner's NODE_TEST_CONTEXT)
function childEnv(extra) {
  const env = { ...process.env, ...extra };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

const bits = (list) => Array.from(list, (v) => (Object.is(v, -0) ? "-0" : String(v)));
function sameBits(t, what, expected, got) {
  const a = bits(expected), b = bits(got);
  const bad = a.findIndex((v, i) => v !== b[i]);
  assert.equal(a.length, b.length, what);
  assert.equal(bad, -1, `${what}: #${bad} expected ${a[bad]}, got ${b[bad]}`);
  t.diagnostic(`${what}: ${a.length} values identical`);
}

test("JavaScript's numeric semantics, as the Rust implements them, match V8 bit for bit", (t) => {
  const r = rng(7);
  const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
  const anyDouble = () => { u32[0] = r.next() * 2 ** 32; u32[1] = r.next() * 2 ** 32; return f64[0]; };
  // toFixed(6): coordinates, any double, exact ties (odd multiples of 2^-7) and their neighbours, edges
  const values = [-0, 0, NaN, Infinity, -Infinity, 1e21, -1e21, 2 ** 33, -(2 ** 33), 2 ** 33 - 1e-6, 5e-324, -5e-324,
    5e-7, -5e-7, 4.9999999999999996e-7, 1.0000005, 0.0000005, -0.0000004999];
  for (let i = 0; i < 200000; i++) values.push(r.between(-200, 200));
  for (let i = 0; i < 100000; i++) values.push(anyDouble());
  for (let i = 0; i < 100000; i++) {
    const tie = (2 * r.int(-400000, 400000) + 1) / 128;
    values.push(tie, -tie, tie + Number.EPSILON * Math.abs(tie), tie - Number.EPSILON * Math.abs(tie));
  }
  for (let i = 0; i < 50000; i++) values.push(r.between(-1e-5, 1e-5), r.between(8e9, 9e9) * (r.chance(.5) ? 1 : -1));
  sameBits(t, "Number(x.toFixed(6))", values.map((v) => Number(v.toFixed(6))), wasm.selftest_to_fixed6(new Float64Array(values)));

  const special = [0, -0, NaN, Infinity, -Infinity, 1e-320, 1e308, -1e308, 3, -4];
  const pairs = [];
  for (const a of special) for (const b of special) pairs.push(a, b);
  for (let i = 0; i < 200000; i++) pairs.push(r.between(-3e5, 3e5), r.between(-3e5, 3e5), anyDouble(), anyDouble());
  const hyp = [];
  for (let i = 0; i < pairs.length; i += 2) hyp.push(Math.hypot(pairs[i], pairs[i + 1]));
  sameBits(t, "Math.hypot", hyp, wasm.selftest_hypot(new Float64Array(pairs)));
  const mm = [];
  for (let i = 0; i < pairs.length; i += 2) mm.push(Math.min(pairs[i], pairs[i + 1]), Math.max(pairs[i], pairs[i + 1]));
  sameBits(t, "Math.min, Math.max", mm, wasm.selftest_min_max(new Float64Array(pairs)));

  // Array.prototype.sort((a, b) => a - b): stable (0 and -0 compare equal), and V8's own order even with NaN
  // under 64 elements; longer ones without NaN
  let sorted = 0;
  for (let i = 0; i < 20000; i++) {
    const n = r.int(0, i % 10 ? 63 : 300), withNaN = n < 64 && r.chance(.3);
    const list = Array.from({ length: n }, () => (withNaN && r.chance(.1) ? NaN : r.pick([0, -0, 1, 2, r.int(-50, 50), r.between(-9, 9)])));
    const expected = [...list].sort((a, b) => a - b), got = wasm.selftest_sort(new Float64Array(list));
    assert.deepEqual(bits(got), bits(expected), `sort of ${JSON.stringify(bits(list))}`);
    sorted++;
  }
  t.diagnostic(`sort: ${sorted} arrays in V8's order`);

  const quads = [];
  for (let i = 0; i < 100000; i++) {
    quads.push(r.between(-8, 2), r.between(50, 60), r.between(-8, 2), r.between(50, 60));
    quads.push(r.between(-180, 180), r.between(-85, 85), r.between(-180, 180), r.between(-85, 85));
  }
  const metres = [];
  for (let i = 0; i < quads.length; i += 4) metres.push(metresBetween([quads[i], quads[i + 1]], [quads[i + 2], quads[i + 3]]));
  sameBits(t, "metresBetween", metres, wasm.selftest_metres_between(new Float64Array(quads)));

  let lines = 0;
  for (let i = 0; i < 3000; i++) {
    const line = Array.from({ length: r.int(1, 12) }, () => [r.between(-10, 4), r.between(49, 62)]);
    const got = wasm.selftest_built_up(new Float64Array(line.flat()));
    assert.deepEqual(bits(got), bits([builtUpMetres(line), ...line.map((p) => (inUK(p) ? 1 : 0))]));
    lines++;
  }
  t.diagnostic(`builtUpMetres and inUK: ${lines} lines identical`);

  // (not asserted: whether the fdlibm build matches depends on the host's Math. Node's sin and cos are fdlibm's;
  // workerd's aren't, which is why the shipped build calls the host's Math.sin, Math.cos and Math.atan2)
  const angles = Array.from({ length: 200000 }, () => r.between(-3, 3));
  const fd = wasm.selftest_fdlibm(new Float64Array(angles));
  let differ = 0;
  angles.forEach((x, i) => { if (!Object.is(fd[2 * i], Math.sin(x)) || !Object.is(fd[2 * i + 1], Math.cos(x))) differ++; });
  t.diagnostic(`fdlibm sin/cos against this host's Math: ${differ} of ${angles.length} angles differ`);
});

test("every call the existing route tests make gives the same result in Rust", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "routenet-capture-"));
  try {
    const run = spawnSync(process.execPath, ["--import", "./rust/routenet/node/capture.mjs", "--test", "--test-reporter=tap", ...EXISTING],
      { cwd: ROOT, env: childEnv({ ROUTENET_CAPTURE: folder }), encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout.slice(-2000) + run.stderr.slice(-2000));
    const calls = readdirSync(folder).flatMap((f) => deserialize(readFileSync(join(folder, f))));
    const counts = {};
    for (const { name, args } of calls) {
      const { diff } = compare(name, args);
      assert.equal(diff, null, `${name}: ${diff}`);
      counts[name] = (counts[name] || 0) + 1;
    }
    for (const name of NAMES) assert.ok(counts[name] > 0, `the existing tests call ${name}`);
    t.diagnostic(`${calls.length} recorded calls identical: ${JSON.stringify(counts)}`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("the existing route tests pass with the Rust module in place of the JS one", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "routenet-swap-")), log = join(folder, "log");
  try {
    const run = spawnSync(process.execPath, ["--import", "./rust/routenet/node/swap.mjs", "--test", "--test-reporter=tap", ...EXISTING],
      { cwd: ROOT, env: childEnv({ ROUTENET_SWAP_LOG: log }), encoding: "utf8" });
    assert.equal(run.status, 0, run.stdout.slice(-3000) + run.stderr.slice(-2000));
    const swapped = readFileSync(log, "utf8");
    for (const parent of ["functions/_fitloops.js", ...EXISTING]) assert.match(swapped, new RegExp(parent.replace(/\./g, "\\.")));
    t.diagnostic((run.stdout.match(/^# (tests|pass|fail) \d+$/gm) || []).join(", ") + " (Rust in place of functions/_fitroutenetwork.js)");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test(`${CASES} random cases for each function give the same results in JS and Rust`, async (t) => {
  const chunk = Math.max(50, Math.min(250, Math.ceil(CASES / 8)));
  const tasks = NAMES.flatMap((name) => Array.from({ length: Math.ceil(CASES / chunk) }, (_, k) =>
    ({ name, from: 1 + k * chunk, to: 1 + Math.min(CASES, (k + 1) * chunk) })));
  const totals = Object.fromEntries(NAMES.map((name) =>
    [name, { cases: 0, identical: 0, found: 0, empty: 0, threw: 0, mismatches: [] }]));
  const size = Math.max(1, Math.min(4, availableParallelism() - 1, tasks.length));
  await Promise.all(Array.from({ length: size }, () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../../../rust/routenet/node/differ.mjs", import.meta.url), { workerData: { differ: true } });
    const next = () => worker.postMessage(tasks.shift() ?? null);
    worker.on("message", (m) => {
      if (m !== "ready") {
        const sum = totals[m.name];
        for (const k of ["cases", "identical", "found", "empty", "threw"]) sum[k] += m[k];
        sum.mismatches.push(...m.mismatches);
      }
      next();
    });
    worker.on("error", reject);
    worker.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`worker exited ${code}`))));
  })));
  for (const name of NAMES) {
    const s = totals[name];
    t.diagnostic(`${name}: ${s.cases} cases, ${s.identical} identical (JS found ${s.found}, empty ${s.empty}, threw ${s.threw})` +
      (s.mismatches.length ? `; first: case ${s.mismatches[0].case} ${s.mismatches[0].diff}` : ""));
  }
  for (const name of NAMES) {
    const s = totals[name];
    assert.equal(s.cases, CASES, name);
    assert.equal(s.identical, s.cases, `${name}: ${JSON.stringify(s.mismatches)}`);
    // (the cases reach the interesting paths, not just early returns)
    assert.ok(s.found > s.cases * .1, `${name}: only ${s.found} cases found anything`);
  }
});

test("outside what the JS is given, the Rust throws TypeErrors and never traps", (t) => {
  const r = rng(11);
  const q = { start: [0.847, 52.682], metres: 20000, surface: "gravel", avoidUnpaved: false };
  const junk = () => r.pick([null, undefined, 1, "x", [], {}, [[1, 2]], { coords: "x" }, { coords: [["a", "b"]], metres: 1 },
    { route: { coords: [[0, 52, 1], [0.01, 52]], metres: 1000 }, roads: "x" }, { route: { coords: [1, 2] } }, [{}], [null]]);
  let typeErrors = 0, returned = 0;
  for (let i = 0; i < 4000; i++) {
    const calls = [() => rs.networkWaypoints([junk()], q), () => rs.terrainWaypoints(junk(), junk(), q),
      () => rs.excursionWaypoints(junk(), { from: 1, to: 2 }, q), () => rs.connectorWaypoints([junk()], [junk()], q),
      () => rs.junctionWaypoints([junk()], q), () => rs.indexedWaypoints([junk(), junk()], q, 3)];
    try {
      calls[i % calls.length]();
      returned++;
    } catch (e) {
      assert.ok(!(e instanceof WebAssembly.RuntimeError), `trapped: ${e.message}`);
      assert.ok(e instanceof TypeError, `${e.constructor.name}: ${e.message}`);
      typeErrors++;
    }
  }
  // malformed buffers straight to the Wasm: an Error or a result, never a trap
  let malformed = 0;
  for (let i = 0; i < 20000; i++) {
    const buf = new Float64Array(r.int(0, 40)).map(() => r.pick([0, 1, 2, 3, -1, 1e9, NaN, Infinity, r.between(-5, 60), r.int(0, 9)]));
    const args = [-1.5, 52.6, 30000, r.int(0, 3), r.chance(.5)];
    for (const call of [() => wasm.network_waypoints(buf, ...args), () => wasm.junction_waypoints(buf, ...args),
      () => wasm.terrain_waypoints(buf, ...args), () => wasm.connector_waypoints(buf, buf, ...args),
      () => wasm.excursion_waypoints(buf, 10, 2000, ...args)]) {
      try { call(); } catch (e) { assert.ok(!(e instanceof WebAssembly.RuntimeError), `trapped: ${e.message}`); malformed++; }
    }
  }
  // (and it still answers as before)
  const { diff } = compare("excursionWaypoints", [{ coords: [[0, 52], [0.001, 52], [0.002, 52]], metres: 137 }, { from: 0, to: 1 }, q]);
  assert.equal(diff, null);
  t.diagnostic(`${typeErrors} TypeErrors, ${returned} results, ${malformed} malformed buffers refused; no traps`);
  assert.equal(js.indexedWaypoints([], q, 0), rs.indexedWaypoints([], q, 0));
});
