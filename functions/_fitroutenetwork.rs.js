// The route network (./_fitroutenetwork.js) in Rust: the same six functions, computed by WebAssembly
// (rust/routenet, built into rust/routenet/pkg/ by rust/routenet/build.sh). Same arguments, same results, bit for
// bit: the differential test is .tools/tests/unit/fitroutenetwork-rs.test.mjs.
//
// The .wasm is imported as a WebAssembly.Module, as Workers import one. Node needs the loader hook that does the
// same (rust/routenet/node/hooks.mjs; the test and the benchmark register it).
//
// The inputs are what functions/_fitloops.js passes: a query from cleanQuery, routes from cleanRoute, roads from
// roadData, corridors from the JSON the routing Worker sent. Values of another kind (a coordinate that isn't a
// number, roads that aren't an object) throw a TypeError here; where the JS would throw, so does this.
import wasmModule from "../rust/routenet/pkg/routenet_bg.wasm";
import * as rs from "../rust/routenet/pkg/routenet.js";

rs.initSync({ module: wasmModule });

const SURFACES = { road: 0, gravel: 1, mtb: 2 };
function unsupported(what) {
  throw new TypeError(`routenet: ${what}`);
}
const number = (v, what) => (typeof v === "number" ? v : unsupported(what));
// (a missing field behaves as NaN does wherever the network reads one)
const field = (v) => (v === undefined ? NaN : typeof v === "number" ? v : unsupported("roads values must be numbers"));

function query(q) {
  const start = q.start;
  const code = SURFACES[q.surface] ?? (({})[q.surface] === undefined ? 3 : unsupported("surface"));
  return [number(start[0], "start"), number(start[1], "start"), number(q.metres, "query metres"), code, !!q.avoidUnpaved];
}

function call(fn, ...args) {
  try {
    return fn(...args);
  } catch (e) {
    // (the same kind of error the JS would throw where it throws)
    if (typeof e?.message === "string" && e.message.startsWith("routenet: ")) throw new TypeError(e.message);
    throw e;
  }
}

// ---- inputs, laid out as rust/routenet/src/flat.rs reads them ----

function routeSize(route) {
  const coords = route.coords;
  if (!Array.isArray(coords)) unsupported("route coords must be an array");
  return 2 + 2 * coords.length;
}
function putRoute(buf, at, route) {
  const coords = route.coords, n = coords.length;
  buf[at++] = n;
  buf[at++] = field(route.metres);
  for (let i = 0; i < n; i++) {
    const c = coords[i], x = c[0], y = c[1];
    if (typeof x !== "number" || typeof y !== "number") unsupported("coordinates must be numbers");
    buf[at++] = x;
    buf[at++] = y;
  }
  return at;
}
function listOf(v, what) {
  if (v == null) return null;
  if (!Array.isArray(v)) unsupported(what + " must be an array");
  return v;
}
function roadsSize(roads) {
  if (roads == null) return 1;
  if (typeof roads !== "object") unsupported("roads must be an object");
  const sections = listOf(roads.sections, "sections"), runs = listOf(roads.runs, "runs");
  return 11 + (sections ? 2 * sections.length : 0) + (runs ? 3 * runs.length : 0);
}
function putRoads(buf, at, roads) {
  if (roads == null) {
    buf[at++] = 0;
    return at;
  }
  buf[at++] = 1;
  buf[at++] = field(roads.total);
  buf[at++] = field(roads.trail);
  buf[at++] = field(roads.gravel);
  buf[at++] = field(roads.blocked);
  buf[at++] = field(roads.mtbOnly);
  buf[at++] = field(roads.unpaved);
  buf[at++] = field(roads.difficultGravel);
  buf[at++] = field(roads.difficultMtb);
  const sections = roads.sections, runs = roads.runs;
  if (sections == null) buf[at++] = -1;
  else {
    buf[at++] = sections.length;
    for (const s of sections) {
      buf[at++] = field(s.start);
      buf[at++] = field(s.end);
    }
  }
  if (runs == null) buf[at++] = 0;
  else {
    buf[at++] = runs.length;
    for (const r of runs) {
      buf[at++] = field(r.start);
      buf[at++] = field(r.end);
      buf[at++] = field(r.metres);
    }
  }
  return at;
}
function trackBuffer(route, roads) {
  const buf = new Float64Array(routeSize(route) + roadsSize(roads));
  putRoads(buf, putRoute(buf, 0, route), roads);
  return buf;
}
// tracks: [{ route, roads }]; withRoads false for routes alone
function tracksBuffer(tracks, withRoads = true) {
  let size = 1;
  for (const { route, roads } of tracks) size += routeSize(route) + (withRoads ? roadsSize(roads) : 0);
  const buf = new Float64Array(size);
  let at = 0;
  buf[at++] = tracks.length;
  for (const { route, roads } of tracks) {
    at = putRoute(buf, at, route);
    if (withRoads) at = putRoads(buf, at, roads);
  }
  return buf;
}

// ---- outputs ----

function points(out, at) {
  const n = out[at++];
  if (n < 0) return [null, at];
  const list = new Array(n);
  for (let i = 0; i < n; i++, at += 2) list[i] = [out[at], out[at + 1]];
  return [list, at];
}

// ---- the six functions, as in ./_fitroutenetwork.js ----

export function indexedWaypoints(corridors, query_, seedBearing) {
  const sliced = corridors.slice(0, 16);
  const out = call(rs.indexed_waypoints, sliced, ...query(query_), number(seedBearing, "seedBearing"));
  if (out[0] < 0) return null;
  const [rank, bit, ox, oy, hx, hy] = out;
  const given = sliced[rank].points, anchors = bit === 1 ? given : [...given].reverse();
  return [query_.start, [ox, oy], ...anchors, [hx, hy], query_.start];
}

export function networkWaypoints(tracks, query_) {
  const out = call(rs.network_waypoints, tracksBuffer(tracks), ...query(query_));
  const plans = new Array(out[0]);
  for (let i = 0, at = 1; i < plans.length; i++) [plans[i], at] = points(out, at);
  return plans;
}

export function excursionWaypoints(route, { from, to }, query_) {
  const buf = new Float64Array(routeSize(route));
  putRoute(buf, 0, route);
  const out = call(rs.excursion_waypoints, buf, number(from, "from"), number(to, "to"), ...query(query_));
  return points(out, 0)[0];
}

export function terrainWaypoints(route, roads, query_) {
  // The JS's two early returns, made here before the coordinates are copied: most calls end at one of them. The
  // second is taken only where every value it depends on is a plain one, so the JS would reach it without throwing.
  if (!roads?.runs?.length) return [];
  const runs = roads.runs, start = query_?.start, target = query_?.metres;
  if (Array.isArray(runs) && Array.isArray(start) && typeof start[1] === "number" && typeof target === "number" &&
    route !== null && typeof route === "object" && typeof route.metres === "number" && typeof roads.total === "number" &&
    runs.every((run) => run !== null && typeof run === "object" &&
      (run.metres === undefined || (typeof run.metres === "number" && !(run.metres >= target * .019))))) return [];
  const out = call(rs.terrain_waypoints, trackBuffer(route, roads), ...query(query_));
  const options = new Array(out[0]);
  let at = 1, list;
  for (let i = 0; i < options.length; i++) {
    [list, at] = points(out, at);
    options[i] = { points: list, anchor: [out[at], out[at + 1]], via: [out[at + 2], out[at + 3]], priority: out[at + 4] };
    at += 5;
  }
  return options;
}

export function connectorWaypoints(tracks, scouts, query_) {
  // (with no tracks the JS returns before it reads the scouts)
  const scouted = tracks.length ? tracksBuffer(scouts, false) : new Float64Array([0]);
  const out = call(rs.connector_waypoints, tracksBuffer(tracks), scouted, ...query(query_));
  return points(out, 0)[0];
}

export function junctionWaypoints(observations, query_) {
  const out = call(rs.junction_waypoints, tracksBuffer(observations), ...query(query_));
  return points(out, 0)[0];
}
