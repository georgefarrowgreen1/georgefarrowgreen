// Runs the JS and Rust route networks on the same arguments and compares what they give: deeply equal, every
// number the same bits (Object.is, so 0 and -0 differ), or both throwing. Used by
// .tools/tests/unit/fitroutenetwork-rs.test.mjs, in its worker threads (as a worker: { name, from, to } cases).
import { register } from "node:module";
import { isMainThread, parentPort, workerData } from "node:worker_threads";

register("./hooks.mjs", import.meta.url);
const js = await import("../../../functions/_fitroutenetwork.js");
const rs = await import("../../../functions/_fitroutenetwork.rs.js");
const { makeCase } = await import("./cases.mjs");

// The first difference between a and b, as a path and the two values; null when they are the same.
export function difference(a, b, path = "$") {
  if (typeof a === "number" && typeof b === "number") return Object.is(a, b) ? null : `${path}: ${fmt(a)} ≠ ${fmt(b)}`;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return a === b ? null : `${path}: ${fmt(a)} ≠ ${fmt(b)}`;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return `${path}: ${Array.isArray(a) ? "array" : "object"} ≠ ${Array.isArray(b) ? "array" : "object"}`;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return `${path}: different prototypes`;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return `${path}: keys ${ka} ≠ ${kb}`;
  for (const k of ka) {
    const d = difference(a[k], b[k], Array.isArray(a) ? `${path}[${k}]` : `${path}.${k}`);
    if (d) return d;
  }
  return null;
}
const fmt = (v) => (typeof v === "number" ? (Object.is(v, -0) ? "-0" : String(v)) : JSON.stringify(v) ?? String(v));

function outcome(fn, args) {
  try {
    return { value: fn(...args) };
  } catch (error) {
    return { error };
  }
}

// One case: both run on their own copy of the arguments (structuredClone keeps -0 and NaN).
export function compare(name, args) {
  const a = outcome(js[name], structuredClone(args));
  const b = outcome(rs[name], structuredClone(args));
  let diff;
  if (a.error || b.error) {
    diff = a.error && b.error ? (a.error.constructor === b.error.constructor ? null
      : `threw ${a.error.constructor.name} ≠ ${b.error.constructor.name}`)
      : `JS ${a.error ? "threw " + a.error.message : "returned"}, Rust ${b.error ? "threw " + b.error.message : "returned"}`;
  } else diff = difference(a.value, b.value);
  const kind = a.error ? "threw" : a.value === null || (Array.isArray(a.value) && !a.value.length) ? "empty" : "found";
  return { diff, kind };
}

// The case at index i: its seed is i, or (if that seed makes no usable route) the next of i + k·10^7.
export function caseAt(name, i) {
  for (let k = 0; ; k++) {
    const args = makeCase(name, i + k * 1e7);
    if (args) return args;
  }
}

export function runRange(name, from, to) {
  const result = { name, cases: 0, identical: 0, found: 0, empty: 0, threw: 0, mismatches: [] };
  for (let i = from; i < to; i++) {
    const { diff, kind } = compare(name, caseAt(name, i));
    result.cases++;
    result[kind]++;
    if (!diff) result.identical++;
    else if (result.mismatches.length < 3) result.mismatches.push({ case: i, diff });
  }
  return result;
}

if (!isMainThread && workerData?.differ) {
  parentPort.on("message", (task) => {
    if (task === null) return parentPort.close();
    parentPort.postMessage(runRange(task.name, task.from, task.to));
  });
  parentPort.postMessage("ready");
}
