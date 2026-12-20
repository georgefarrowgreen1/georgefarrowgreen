// Seeded inputs for the route network's six functions, shaped like the ones functions/_fitloops.js passes them:
// a query as cleanQuery makes it, routes as cleanRoute makes them (BRouter-like loops on a shared road network,
// so different routes meet at the same vertices), roads as roadData makes them, corridors as the routing Worker
// sends them. A share of each set is invalid or odd in ways the JS has to handle (and some it rejects).
// Used by .tools/tests/unit/fitroutenetwork-rs.test.mjs and rust/routenet/bench.mjs.
import { cleanRoute, destination, metresBetween } from "../../../fitness/routes-geometry.js";
import { roadData, routeQuality } from "../../../functions/_fitroutechoices.js";
import { inUK } from "../../../workers/routing/src/coverage.js";

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    next,
    between: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
  };
  return r;
}

const fix6 = (n) => Number(n.toFixed(6));
// Towns, countryside and the Greenwich meridian (longitudes either side of 0, and -0 after rounding).
const PLACES = [
  [1.2935, 52.6284], [0.847, 52.682], [-1.78, 53.35], [-0.12, 51.5], [-1.9, 51.85], [-3.1, 54.45], [-3.19, 55.95],
  [-3.18, 51.48], [-5.93, 54.6], [-4.5, 57.2], [0.0, 51.48], [-0.14, 50.82], [-5.05, 50.26], [-2.24, 53.48],
  [-1.55, 53.8], [0.0005, 52.2], [-6.2, 54.3], [1.75, 52.48], [-2.6, 51.45], [-3.5, 50.72],
];
const SURFACES = ["road", "gravel", "mtb", "mixed"];

export function makeQuery(r, extra = {}) {
  let start;
  do {
    const [lon, lat] = r.pick(PLACES);
    const spread = r.chance(0.3) ? 0.002 : 0.15;
    start = [fix6(lon + r.between(-spread, spread)), fix6(lat + r.between(-spread, spread))];
  } while (!inUK(start));
  const surface = r.pick(SURFACES);
  return {
    start, metres: r.int(5000, 120000), surface, seed: r.int(0, 1e6),
    roadPreference: r.chance(0.5) ? "main" : "quiet",
    avoidUnpaved: surface === "road" ? r.chance(0.7) : false,
    ...extra,
  };
}

// A jittered grid of junctions around the start, each street densified into BRouter-like points that are the
// same whichever way the street is ridden (so routes share vertices).
export function makeNetwork(r, query, size = 13) {
  const { start } = query;
  const spacing = Math.min(4000, Math.max(300, query.metres / r.between(10, 18)));
  const xScale = 111320 * Math.cos(start[1] * Math.PI / 180);
  const half = (size - 1) / 2;
  const nodes = [];
  for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) {
    const centre = i === half && j === half;
    const x = (i - half) * spacing + (centre ? 0 : r.between(-.3, .3) * spacing);
    const y = (j - half) * spacing + (centre ? 0 : r.between(-.3, .3) * spacing);
    nodes.push(centre ? start.slice() : [fix6(start[0] + x / xScale), fix6(start[1] + y / 111320)]);
  }
  const step = r.between(18, 90), wiggle = r.between(0, 25), streets = new Map();
  function street(a, b) {
    const key = a < b ? a + ":" + b : b + ":" + a;
    if (!streets.has(key)) {
      const [p, q] = a < b ? [nodes[a], nodes[b]] : [nodes[b], nodes[a]];
      const s = rng(a * 7919 + b * 104729 + 1);
      const n = Math.max(1, Math.ceil(metresBetween(p, q) / step));
      const line = [p];
      for (let k = 1; k < n; k++) {
        const t = k / n, bend = Math.sin(t * Math.PI) * (s.next() - .5) * wiggle;
        line.push([fix6(p[0] + (q[0] - p[0]) * t + bend / xScale), fix6(p[1] + (q[1] - p[1]) * t + bend / 111320)]);
      }
      line.push(q);
      streets.set(key, line);
    }
    const line = streets.get(key);
    return a < b ? line : [...line].reverse();
  }
  const id = (i, j) => i * size + j;
  return { size, half, id, nodes, street, spacing };
}

// A loop from the start through a few junctions along the grid, sometimes with a dead-end spur or a side loop.
export function makeRoute(r, query, net, scale = 1) {
  const { size, half, id } = net;
  const reach = Math.max(1, Math.min(half, Math.round(query.metres * scale / 5.2 / net.spacing)));
  const stops = [[half, half]];
  const corners = r.int(2, 4);
  for (let k = 0; k < corners; k++) {
    stops.push([half + r.int(-reach, reach), half + r.int(-reach, reach)].map(v => Math.max(0, Math.min(size - 1, v))));
  }
  stops.push([half, half]);
  const path = [[half, half]];
  for (let k = 1; k < stops.length; k++) {
    let [i, j] = path.at(-1);
    const [ti, tj] = stops[k];
    while (i !== ti || j !== tj) {
      if (i !== ti && (j === tj || r.chance(.5))) i += Math.sign(ti - i);
      else j += Math.sign(tj - j);
      path.push([i, j]);
    }
    if (r.chance(.12) && k < stops.length - 1) {
      // a spur out and back
      const [si, sj] = [Math.min(size - 1, i + 1), j];
      if (si !== i) path.push([si, sj], [i, j]);
    }
  }
  const coords = [];
  for (let k = 1; k < path.length; k++) {
    const line = net.street(id(...path[k - 1]), id(...path[k]));
    for (const p of k === 1 ? line : line.slice(1)) coords.push(p);
  }
  // elevation, as BRouter gives it
  let z = r.between(0, 300);
  const withHeight = coords.map(([x, y]) => [x, y, Math.round((z += r.between(-2, 2)) * 4) / 4]);
  const route = cleanRoute({ id: "r-" + Math.floor(r.next() * 1e12).toString(36).padStart(8, "0"), name: "Cycling loop",
    start: query.start, surface: query.surface === "mixed" ? "mixed" : query.surface, coords: withHeight, generatedAt: 0 });
  return route;
}

const TAGS = [
  "highway=track surface=compacted", "highway=residential surface=asphalt", "highway=path bicycle=designated mtb:scale=1",
  "highway=track surface=gravel", "highway=track surface=gravel bicycle=no", "highway=footway surface=asphalt",
  "highway=track surface=mud", "highway=cycleway surface=gravel", "highway=primary surface=asphalt estimated_traffic_class=6",
  "highway=bridleway bicycle=mtb surface=ground", "highway=unclassified surface=asphalt", "highway=track tracktype=grade2",
  "highway=path surface=ground mtb:scale=4", "highway=tertiary", "highway=track surface=fine_gravel smoothness=good",
  "highway=service surface=paving_stones", "highway=path surface=dirt mtb:scale=0", "highway=track surface=earth access=private",
];

const GRAVEL_TAGS = ["highway=track surface=compacted", "highway=track surface=gravel", "highway=track tracktype=grade2",
  "highway=residential surface=asphalt", "highway=track surface=fine_gravel smoothness=good"];
const MTB_TAGS = ["highway=path bicycle=designated mtb:scale=1", "highway=bridleway bicycle=mtb surface=ground",
  "highway=path surface=dirt mtb:scale=0", "highway=cycleway surface=gravel", "highway=unclassified surface=asphalt"];

export function makeRoads(r, route, preference, tags = TAGS) {
  const rows = [];
  let left = route.metres * r.between(.97, 1.03);
  const pieces = r.int(1, 14);
  for (let k = 0; k < pieces && left > 1; k++) {
    const d = k === pieces - 1 ? left : Math.min(left, left * r.between(.05, .5));
    rows.push([String(Math.max(1, Math.round(d))), r.pick(tags)]);
    left -= d;
  }
  return roadData({ properties: { messages: [["Distance", "WayTags"], ...rows] } }, preference);
}

export function makeTrack(r, query, net, scale = r.between(.7, 1.3)) {
  for (let tries = 0; tries < 8; tries++) {
    const route = makeRoute(r, query, net, scale);
    if (route) return { route, roads: r.chance(.06) ? null : makeRoads(r, route, query.surface) };
  }
  return null;
}

function tracksFor(r, query, net, n) {
  const list = [];
  for (let k = 0; k < n; k++) {
    const t = makeTrack(r, query, net);
    if (t) list.push(t);
  }
  return list;
}

// Numbers the JS has to cope with: NaN, infinities, zero, -0, huge and tiny.
const ODD = [NaN, Infinity, -Infinity, 0, -0, 1e300, -1e300, 5e-324, 1e21, -1, 0.5];
function oddNumber(r) {
  return r.pick(ODD);
}
function roughen(r, value, depth = 0) {
  if (typeof value === "number") return r.chance(.02) ? oddNumber(r) : value;
  if (Array.isArray(value)) return value.map(v => roughen(r, v, depth + 1));
  if (value && typeof value === "object" && depth < 6) {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = roughen(r, v, depth + 1);
    return out;
  }
  return value;
}

// ---- one generator per function: each returns the argument list ----

function corridorFor(r, query) {
  const target = query.metres;
  const centre = r.between(.08, .45) * target, bearing = r.between(0, 360), spread = r.between(2, 12);
  const points = [-1, 0, 1].map(k => destination(query.start, centre + k * r.between(0, .03) * target, bearing + k * spread));
  return { points, metres: Math.round(r.between(100, .32 * target)), directions: r.pick([1, 2, 3, 3]) };
}
const GARBAGE = [
  null, undefined, 0, 7, "corridor", true, [], [1, 2, 3], {}, { points: null }, { points: "abc", metres: 500, directions: 1 },
  { points: [[0, 52], [0, 52]], metres: 500, directions: 1 },
  { points: [[0, 52], [0, 52], [0, 52, 1]], metres: 500, directions: 1 },
  { points: [[0, 52], [0, "52"], [0, 52]], metres: 500, directions: 1 },
  { points: [[0, 52], [0, 52], [0, 52]], metres: 500.5, directions: 1 },
  { points: [[0, 52], [0, 52], [0, 52]], metres: "500", directions: 1 },
  { points: [[0, 52], [0, 52], [0, 52]], metres: 500, directions: "1" },
  { points: [[0, 52], [0, 52], [0, 52]], metres: 500, directions: 4 },
  { points: [[0, 52], [0, 52], [0, 52]], metres: 500, directions: 0 },
  { points: [[200, 52], [0, 52], [0, 52]], metres: 500, directions: 1 },
  { points: [[0, 85], [0, 52], [0, 52]], metres: 500, directions: 1 },
  { points: [[0, 52], [NaN, 52], [0, 52]], metres: 500, directions: 1 },
  { points: [[0, 52], [0, 52], [0, Infinity]], metres: 500, directions: 1 },
  { points: [[-0, 52], [0, 52.001], [-0, 52.002]], metres: 500, directions: 3 },
  { points: { 0: [0, 52], 1: [0, 52], 2: [0, 52], length: 3 }, metres: 500, directions: 1 },
  { points: [[0, 52], [0, 52], [0, 52]], metres: 120, directions: 2 },
  { points: [[0, 52], [0, 52], [0, 52]], metres: NaN, directions: 2 },
  { points: [[[0, 52]], [0, 52], [0, 52]], metres: 500, directions: 1 },
  { metres: 500, directions: 1, extra: { points: 1 } },
];

export const generators = {
  indexedWaypoints(r) {
    const query = makeQuery(r, r.chance(.8) ? { surface: r.pick(["gravel", "mtb", "road"]) } : {});
    const corridors = [];
    const n = r.chance(.05) ? 0 : r.int(1, 20);
    for (let k = 0; k < n; k++) {
      if (r.chance(.12)) corridors.push(structuredClone(r.pick(GARBAGE)));
      else {
        const c = corridorFor(r, query);
        corridors.push(r.chance(.05) ? roughen(r, c) : c);
      }
    }
    return [corridors, query, r.chance(.02) ? oddNumber(r) : (query.seed * 137.508) % 360];
  },

  networkWaypoints(r) {
    const query = makeQuery(r);
    const net = makeNetwork(r, query);
    let tracks = tracksFor(r, query, net, r.int(r.chance(.04) ? 0 : 2, 6));
    if (r.chance(.04)) tracks = roughen(r, tracks);
    return [tracks, query];
  },

  excursionWaypoints(r) {
    const query = makeQuery(r);
    const net = makeNetwork(r, query);
    let track = makeTrack(r, query, net, r.between(.9, 1.3));
    if (!track) return null;
    let { route } = track;
    const quality = routeQuality(route.coords);
    let excursion = quality.excursion;
    const total = route.metres;
    if (!excursion || r.chance(.3)) {
      const from = r.between(0, total * .8);
      excursion = { from, to: from + r.between(0, total * .3) };
    }
    // the target near what's left, as it is when a repair is worth trying
    const remaining = total - (excursion.to - excursion.from);
    const q = { ...query, metres: Math.max(1, Math.round(remaining * r.between(.85, 1.15))) };
    if (r.chance(.03)) route = { ...route, coords: route.coords.slice(0, r.int(0, 2)) };
    if (r.chance(.03)) excursion = roughen(r, excursion);
    return [route, excursion, q];
  },

  terrainWaypoints(r) {
    const query = makeQuery(r, { surface: r.pick(["gravel", "mtb", "gravel", "mtb", "road"]) });
    const net = makeNetwork(r, query);
    const track = makeTrack(r, query, net);
    if (!track) return null;
    let { route, roads } = track;
    if (r.chance(.03)) route = { ...route, coords: [] };
    if (r.chance(.04)) roads = roughen(r, roads);
    return [route, roads, query];
  },

  connectorWaypoints(r) {
    const query = makeQuery(r);
    const net = makeNetwork(r, query);
    // near misses: within 35% of the target
    const tracks = [];
    const n = r.chance(.05) ? 0 : r.int(1, 4);
    for (let k = 0; k < n; k++) {
      const t = makeTrack(r, query, net, r.chance(.5) ? r.between(.65, .9) : r.between(1.1, 1.35));
      if (t) tracks.push(t);
    }
    const scouts = tracksFor(r, query, net, r.int(0, 6));
    if (r.chance(.02) && scouts.length) scouts[0] = { ...scouts[0], route: { ...scouts[0].route, coords: [] } };
    return [r.chance(.03) ? roughen(r, tracks) : tracks, scouts, query];
  },

  junctionWaypoints(r) {
    let query = makeQuery(r, r.chance(.8) ? { surface: r.pick(["gravel", "mtb", "road"]) } : {});
    const net = makeNetwork(r, query);
    const observations = [];
    const n = r.chance(.04) ? r.int(0, 1) : r.int(2, 8);
    // (off-road, mostly the terrain asked for, so that combined loops keep their share)
    const tags = query.surface === "mtb" ? MTB_TAGS : query.surface === "gravel" ? GRAVEL_TAGS : null;
    for (let k = 0; k < n; k++) {
      const t = makeTrack(r, query, net, r.between(.9, 1.1));
      if (!t) continue;
      if (tags && r.chance(.8)) t.roads = makeRoads(r, t.route, query.surface, tags);
      if (t.roads && r.chance(.1)) t.roads = { ...t.roads, blocked: r.chance(.5) ? 1 : 0, difficultGravel: 0, difficultMtb: 0 };
      // (_fitloops.js only keeps observations with roads; a few without show the JS's TypeError)
      if (!t.roads && r.chance(.7)) t.roads = makeRoads(r, t.route, query.surface);
      observations.push(t);
    }
    // a target close to a measured loop, as when the last retry is planned
    if (observations.length && r.chance(.85)) {
      query = { ...query, metres: Math.max(5000, Math.round(r.pick(observations).route.metres * r.between(.93, 1.07))) };
    }
    if (r.chance(.03) && observations[0]?.roads) observations[0].roads = { ...observations[0].roads, sections: undefined };
    return [r.chance(.03) ? roughen(r, observations) : observations, query];
  },
};

export const NAMES = Object.keys(generators);

// The arguments for one case of `name`, from seed `seed` (null if the seed made no usable route).
export function makeCase(name, seed) {
  return generators[name](rng(seed * 2654435761 + NAMES.indexOf(name)));
}
