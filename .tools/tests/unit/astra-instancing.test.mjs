// The instanced peloton's per-rider record (fitness/alpine-rider.js): layout, WGSL text, packing, batching,
// and that a packed record carries exactly what the WebGL renderer's actor() uploads as uniforms.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as rider from "../../../fitness/alpine-rider.js";
import { suspension } from "../../../fitness/alpine-scene.js";
import { clamp, smooth, TAU } from "../../../fitness/alpine-course.js";
import { WHITE } from "../../../fitness/alpine-mesh.js";

const { ACTOR_LAYOUT, ACTOR_STRIDE, ACTOR_BYTES, actorWGSL, actorStorageWGSL, packActor, unpackActor,
  actorValues, pelotonBatches, actorCapacity, actorStore, wgslSize } = rider;

const flat = (x) => Array.from(ArrayBuffer.isView(x) ? x : [x].flat());
// An independent reading of the WGSL layout rules, in bytes: [size, align].
const scalar = { f32: [4, 4], i32: [4, 4], u32: [4, 4] };
function layoutOf(type) {
  const arr = /^array<(.+),\s*(\d+)>$/.exec(type);
  if (arr) {
    const [s, a] = layoutOf(arr[1]);
    return [Math.ceil(s / a) * a * Number(arr[2]), a];
  }
  if (scalar[type]) return scalar[type];
  const vec = /^vec([234])<f32>$/.exec(type);
  if (vec) return { 2: [8, 8], 3: [12, 16], 4: [16, 16] }[vec[1]];
  const mat = /^mat([234])x([234])<f32>$/.exec(type);
  if (mat) { const [, c, r] = mat; const [, a] = layoutOf(`vec${r}<f32>`); return [Number(c) * a, a]; }
  throw Error("type " + type);
}
function parseStruct(text) {
  const body = /struct Actor \{([\s\S]*?)\};/.exec(text)[1];
  let offset = 0, align = 0;
  const fields = [];
  for (const line of body.split("\n")) {
    const m = /^\s*(\w+):\s*(.+?),\s*(\/\/.*)?$/.exec(line);
    if (!m) continue;
    const [size, a] = layoutOf(m[2].replace(/\s+/g, ""));
    offset = Math.ceil(offset / a) * a;
    fields.push({ name: m[1], type: m[2].replace(/\s+/g, ""), offset, size });
    offset += size; align = Math.max(align, a);
  }
  return { fields, size: Math.ceil(offset / align) * align };
}

test("every field is aligned for std430 / WGSL storage and the stride is whole vec4s", () => {
  const names = ACTOR_LAYOUT.map((f) => f.name);
  for (const want of ["bones", "cockpit", "bikeSet", "brakes", "fit", "groom", "drive", "equipment", "trim", "bib",
    "finish", "accessory", "hairColor", "shades", "jersey", "kitIndex", "complexion", "helmet", "shoe", "paint",
    "freehub", "spin", "steer", "shifting", "chassis", "flutter", "origin", "roadNormal", "basis", "opacity", "shade",
    "chain", "cogs"]) assert.ok(names.includes(want), want);
  assert.equal(new Set(names).size, names.length);
  let end = 0;
  for (const f of ACTOR_LAYOUT) {
    const [bytes, align] = layoutOf(f.type);
    assert.equal(f.size * 4, bytes, f.name + " size");
    assert.deepEqual(wgslSize(f.type).map((v) => v * 4), [bytes, align], f.name);
    assert.equal((f.offset * 4) % align, 0, f.name + " alignment");
    if (/vec3|vec4|mat|array/.test(f.type)) assert.equal((f.offset * 4) % 16, 0, f.name + " starts on 16 bytes");
    assert.ok(f.offset >= end, f.name + " overlaps");
    end = f.offset + f.size;
  }
  assert.equal(ACTOR_STRIDE % 4, 0);
  assert.equal(ACTOR_BYTES % 16, 0);
  assert.ok(ACTOR_STRIDE >= end);
  assert.equal(ACTOR_STRIDE, 376);
  assert.equal(ACTOR_LAYOUT.find((f) => f.name === "cogs").type, "array<vec4<f32>,3>");
  assert.equal(ACTOR_LAYOUT.find((f) => f.name === "basis").size, 12);
});

test("the WGSL struct is the layout, offset for offset", () => {
  const { fields, size } = parseStruct(actorWGSL());
  assert.equal(size, ACTOR_BYTES);
  assert.deepEqual(fields.map((f) => [f.name, f.type, f.offset]), ACTOR_LAYOUT.map((f) => [f.name, f.type, f.offset * 4]));
  for (const line of actorWGSL().split("\n").filter((l) => l.includes("@offset("))) {
    const [, name, at] = /(\w+):.*@offset\((\d+)\)/.exec(line);
    assert.equal(Number(at), fields.find((f) => f.name === name).offset);
  }
  const storage = actorStorageWGSL(1, 3);
  assert.match(storage, /@group\(1\) @binding\(3\) var<storage, read> actors: array<Actor>;/);
  assert.match(storage, /fn actorData\(i: u32\) -> Actor \{ return actors\[i\]; \}/);
});

function sample(seed) {
  const v = {}, n = (k) => Math.round((Math.sin(seed * 31 + k * 7.3) * 50) * 64) / 64;
  let k = 0;
  for (const f of ACTOR_LAYOUT) {
    if (f.type === "i32") v[f.name] = 17 + seed;
    else if (f.type === "f32") v[f.name] = n(k++);
    else if (f.type === "mat3x3<f32>") v[f.name] = Float32Array.from({ length: 9 }, () => n(k++));
    else v[f.name] = Float32Array.from({ length: f.type === "vec3<f32>" ? 3 : f.size }, () => n(k++));
  }
  return v;
}

test("packActor writes each field at its offset and reads back unchanged", () => {
  const out = new Float32Array(ACTOR_STRIDE * 3).fill(NaN);
  const values = [0, 1, 2].map(sample);
  values.forEach((v, i) => packActor(out, i, v));
  values.forEach((v, i) => {
    const back = unpackActor(out, i);
    for (const f of ACTOR_LAYOUT) assert.deepEqual(flat(back[f.name]), flat(v[f.name]), f.name);
    // By raw offset too: basis columns padded, cogs as three vec4s, bib an integer.
    const base = i * ACTOR_STRIDE, at = (name) => base + ACTOR_LAYOUT.find((f) => f.name === name).offset;
    assert.equal(out[at("basis") + 4], v.basis[3]);
    assert.equal(out[at("basis") + 3], 0);
    assert.equal(out[at("cogs") + 9], v.cogs[9]);
    assert.equal(new Int32Array(out.buffer)[at("bib")], v.bib);
    assert.equal(out[at("origin") + 3], v.opacity);
  });
  assert.ok(!Array.from(out).some(Number.isNaN), "padding is cleared");
  assert.throws(() => packActor(out, 3, values[0]), RangeError);
});

const person = (depth, extra = {}) => ({ depth, r: {}, ...extra });
test("riders are batched per mesh, opaque first; faded riders keep their order, bike then rider", () => {
  const people = [person(0), person(3, { fine: true }), person(20, { opacity: .4 }), person(30), person(9, { fine: false }),
    person(4, { fine: true, opacity: .7 }), person(50), person(2, { fine: true })];
  const b = pelotonBatches(people);
  assert.equal(b.count, people.length);
  assert.deepEqual(b.order, [0, 1, 7, 3, 4, 6, 2, 5]);
  assert.deepEqual(b.color.map(({ lod, kind, firstInstance, instanceCount, blend }) => [lod, kind, firstInstance, instanceCount, blend]), [
    [0, 1, 0, 3, false], [0, 2, 0, 3, false],
    [1, 1, 3, 3, false], [1, 2, 3, 3, false],
    [1, 1, 6, 1, true], [1, 2, 6, 1, true],
    [0, 1, 7, 1, true], [0, 2, 7, 1, true]]);
  // Every record is drawn exactly once per mesh kind.
  for (const kind of [1, 2]) {
    const seen = b.color.filter((d) => d.kind === kind).flatMap((d) => Array.from({ length: d.instanceCount }, (_, i) => d.firstInstance + i));
    assert.deepEqual(seen.sort((x, y) => x - y), [...people.keys()]);
  }
  assert.deepEqual(b.shadow.map(({ lod, kind, firstInstance, instanceCount }) => [lod, kind, firstInstance, instanceCount]), [[1, 1, 0, 8], [1, 2, 0, 8]]);
  assert.deepEqual(pelotonBatches([]), { order: [], count: 0, color: [], shadow: [] });
});

test("the garage draws its rider singly, and bikeOnly leaves the body out there", () => {
  const b = pelotonBatches([{ depth: 0, r: { bikeOnly: true }, opacity: .5 }], { studio: true });
  assert.deepEqual(b.color.map((d) => [d.lod, d.kind, d.instanceCount, d.single]), [[0, 1, 1, true]]);
  assert.deepEqual(b.shadow, []);
  assert.equal(pelotonBatches([{ depth: 0, r: {} }], { studio: true }).color.length, 2);
  // On the road bikeOnly is ignored, as in actor().
  assert.equal(pelotonBatches([{ depth: 0, r: { bikeOnly: true } }]).color.length, 2);
});

test("storage grows by doubling and uploads only the used records", () => {
  assert.equal(actorCapacity(1), 32);
  assert.equal(actorCapacity(33, 32), 64);
  assert.equal(actorCapacity(10, 64), 64);
  const made = [], writes = [];
  const device = { createBuffer: (d) => { const b = { ...d, destroy() { b.gone = true; } }; made.push(b); return b; },
    queue: { writeBuffer: (...a) => writes.push(a) } };
  const store = actorStore(device);
  assert.equal(store.ensure(5), true);
  assert.equal(made[0].size, 32 * ACTOR_BYTES);
  assert.equal(made[0].usage, 0x80 | 0x8);
  assert.equal(store.ensure(20), false);
  packActor(store.data, 3, sample(4));
  store.upload(4);
  assert.deepEqual(writes[0].slice(1).map((x) => (x instanceof ArrayBuffer ? "buffer" : x)), [0, "buffer", 0, 4 * ACTOR_BYTES]);
  assert.equal(store.ensure(40), true);
  assert.ok(made[0].gone);
  assert.equal(store.capacity, 64);
  assert.deepEqual(unpackActor(store.data, 3).bib, sample(4).bib, "records survive growth");
});

// Run the renderer's own actor() (and its palette helpers) from alpine-scene.js against a recording gl.
const scene = readFileSync(new URL("../../../fitness/alpine-scene.js", import.meta.url), "utf8");
function slice(start, end) {
  const a = scene.indexOf(start), b = scene.indexOf(end, a);
  assert.ok(a >= 0 && b > a, "alpine-scene.js still has " + start);
  return scene.slice(a, b);
}
function webglActor() {
  const helpers = slice("const hairTones=", "function renderer(");
  const body = slice("  function actor(person,time,detail,reduced){", "  function draw(obj,sceneryOnly=false)");
  const set = new Map();
  const keep = (loc, v) => set.set(loc, Array.from(v));
  const gl = {
    uniform1f: (l, a) => keep(l, [a]), uniform2f: (l, ...a) => keep(l, a), uniform3f: (l, ...a) => keep(l, a),
    uniform4f: (l, ...a) => keep(l, a), uniform1i: (l, a) => keep(l, [a]), uniform1fv: keep, uniform2fv: keep,
    uniform3fv: keep, uniform4fv: keep, uniformMatrix3fv: (l, t, v) => keep(l, v), uniformMatrix4fv: (l, t, v) => keep(l, v),
  };
  const controls = new Proxy({}, { get: (_, k) => k });
  const make = new Function("gl", "controls", "models", "studio", "placeBike", "suspension", "draw", "clamp", "smooth", "TAU",
    "WHITE", "carbon", "kits", "complexions", "cogProfiles", "chainPath", "cyclingRig", "cos", "sin",
    `${helpers}
    const bikeSet="bikeSet",cogs="cogs",brakes="brakes",chain="chain",guide=new Float32Array(32);
    let cogProfile,lastRing,lastGear,actorIndex=0;const palette=[];
    ${body}
    return actor;`);
  const actor = make(gl, controls, [{ bike: {}, rider: {} }, { bike: {}, rider: {} }], false, () => assert.fail("placed"),
    suspension, () => {}, clamp, smooth, TAU, WHITE, rider.carbon, rider.kits, rider.complexions, rider.cogProfiles,
    rider.chainPath, rider.cyclingRig, Math.cos, Math.sin);
  return { actor, set };
}

function road(i) {
  const pose = { angle: 1.1 + i, rpm: 86, stand: i === 1 ? .4 : 0, spin: 2.3, gear: 7, cassette: .4, breath: .8, ventilation: .3,
    load: .55, brace: .2, shift: .3, greeting: .1, gaze: .05, sprocket: i === 2 ? 4 : undefined };
  const style = i === 0 ? {} : { primary: "#3366cc", secondary: "#ffaa00", number: 42, finish: 1, decals: 2, tyres: 1, tape: 2,
    hairTint: 1, glasses: 2, face: 1, beard: 2, hair: 1, ageLook: .5, helmetPaint: "#101010", framePaint: "#c0c0c0", build: 2 };
  const parts = i === 2 ? { ring: 52, crank: 175, width: 32, size: 56, large: 30, small: 11, material: 2, stem: 110 } : undefined;
  return {
    r: { edge: 26, s: 900 + i * 50, speed: 9 + i, dir: 1, pose, style, parts, outfit: i === 0 ? undefined : [3, 2, 4, 4, 5, 1, 2, 1] },
    kit: 2 + i, tuck: i === 2 ? -.115 : 0, depth: 0, fine: true, opacity: i === 1 ? .6 : undefined,
    foot: [10 + i, 2, -4], frame: { basis: [1, 0, 0, 0, .99, .1, 0, -.1, .99], normal: [0, .99, .1], steer: .07 * (i + 1) },
  };
}

test("a packed record carries exactly the uniforms WebGL's actor() sets for the same rider", () => {
  const field = Object.fromEntries(ACTOR_LAYOUT.map((f) => [f.name, f]));
  for (let i = 0; i < 3; i++) {
    const { actor, set } = webglActor();
    const a = road(i), b = road(i);
    for (const reduced of [false]) {
      actor(a, 12.5, 1, reduced);
      const out = new Float32Array(ACTOR_STRIDE);
      packActor(out, 0, actorValues(b, { time: 12.5, reduced, suspension }));
      const rec = unpackActor(out, 0);
      const missing = [];
      for (const f of ACTOR_LAYOUT) {
        if (f.name === "shade") continue;
        if (!set.has(f.name)) { if (f.name !== "opacity") missing.push(f.name); continue; }
        const want = set.get(f.name), got = flat(rec[f.name]);
        const fw = Float32Array.from(want);
        assert.deepEqual(got, Array.from(f.type === "i32" ? want : fw), `rider ${i}: ${f.name}`);
      }
      assert.deepEqual(missing, [], "every layout field is a uniform actor() sets");
      // Uniforms actor() sets that are per rider must all be in the record ("actor" is per draw).
      for (const name of set.keys()) assert.ok(name === "actor" || field[name], `${name} is in the layout`);
      assert.equal(rec.opacity, Math.fround(a.opacity ?? 1));
      assert.deepEqual(Array.from(a.palette.bones), Array.from(b.palette.bones));
    }
  }
});

test("shade is the projected-shadow strength the shadow pass uses", () => {
  const a = road(1);
  a.depth = 12;
  const v = actorValues(a, { shadeRange: 15 });
  assert.equal(v.shade, .6 * smooth((15 - 12) / 5));
  assert.equal(actorValues(road(0)).shade, 1);
});

test("the palette helpers match the renderer's copies", () => {
  const helpers = slice("const hairTones=", "function renderer(");
  const [hair, vis, pig] = new Function(`${helpers}; return [hairTones,visors,pigment];`)();
  assert.deepEqual(rider.hairTones, hair);
  assert.deepEqual(rider.visors, vis);
  for (const hex of ["#3366cc", "nope", "#ABCDEF", undefined]) assert.deepEqual(rider.pigment(hex, [9]), pig(hex, [9]));
});
