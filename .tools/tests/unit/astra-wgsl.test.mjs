// The WebGPU shaders are generated from the WebGL 2 GLSL by .tools/wgsl.mjs. These checks say when the generated
// module is out of date, and that both backends share one uniform layout.
import test from 'node:test';
import assert from 'node:assert/strict';

const ROOT = new URL('../../../', import.meta.url);
const { fingerprint } = await import(new URL('.tools/wgsl.mjs', ROOT));
const wgsl = await import(new URL('fitness/alpine-wgsl.js', ROOT));
const light = await import(new URL('fitness/alpine-light.js', ROOT));
const { postShaders } = await import(new URL('fitness/alpine-post.js', ROOT));
const rider = await import(new URL('fitness/alpine-rider.js', ROOT));

test('alpine-wgsl.js is generated from the current GLSL (else run node .tools/wgsl.mjs)', () => {
  assert.equal(wgsl.source, fingerprint());
});

test('every scene program and post pass has WGSL', () => {
  for (const k of ['vertex', 'fragment', 'software', 'depthVertex', 'depthFragment']) {
    assert.match(wgsl.scene[k], /@(vertex|fragment)/, k);
  }
  for (const k of Object.keys(postShaders).filter(k => k !== 'quad')) assert.match(wgsl.post[k].code, /@fragment/, k);
  assert.deepEqual(wgsl.textures, light.uniformList(light.vertex, light.fragment, light.depthVertex, light.depthFragment)
    .filter(u => u.sampler).map(u => u.name));
});

test('one layout: the Scene block is aligned and matches its WGSL struct field for field', () => {
  const list = light.uniformList(light.vertex, light.fragment, light.depthVertex, light.depthFragment);
  const block = light.uniformBlocks(list, [{ name: 'hdr', type: 'int', len: 0 }]).scene;
  const align = { float: 4, int: 4, bool: 4, vec2: 8, vec3: 16, vec4: 16, mat3: 16, mat4: 16 };
  const bytes = { float: 4, int: 4, bool: 4, vec2: 8, vec3: 12, vec4: 16, mat3: 48, mat4: 64 };
  const size = f => !f.len ? bytes[f.type] : f.type === 'float' ? 16 * Math.ceil(f.len / 4) : Math.ceil(bytes[f.type] / 16) * 16 * f.len;
  let end = 0;
  for (const f of block.fields) {
    assert.ok(f.offset >= end, `${f.name} overlaps the field before`);
    assert.equal(f.offset % (f.len ? 16 : align[f.type]), 0, `${f.name} alignment`);
    end = f.offset + size(f);
  }
  assert.ok(block.size >= end && block.size % 16 === 0);
  for (const k of ['vertex', 'fragment', 'depthVertex']) {
    const struct = wgsl.scene[k].match(/struct Scene\{([^}]*)\}/)?.[1];
    assert.ok(struct, `struct Scene in ${k}`);
    assert.deepEqual([...struct.matchAll(/(\w+):/g)].map(m => m[1]), block.fields.map(f => f.name), k);
  }
});

test('riders read one Actor record (alpine-rider.js) by instance; kind and scenery opacity are per draw', () => {
  const list = light.uniformList(light.vertex, light.fragment, light.depthVertex, light.depthFragment);
  const names = new Set(list.map(u => u.name));
  // Every per-rider uniform the GLSL declares is a field of the record, except the per-draw two.
  for (const n of light.actorFields.filter(n => names.has(n) && n !== 'actor')) {
    assert.ok(rider.ACTOR_LAYOUT.some(f => f.name === n), `${n} is in ACTOR_LAYOUT`);
  }
  for (const k of ['vertex', 'fragment', 'software']) {
    const code = wgsl.scene[k];
    const struct = code.match(/struct Actor\{([^}]*)\}/)?.[1];
    assert.deepEqual([...struct.matchAll(/(\w+):/g)].map(m => m[1]), rider.ACTOR_LAYOUT.map(f => f.name), k);
    assert.match(code, /@group\(3\)@binding\(0\)var<storage,read>actors:array<Actor>;/, k);
    assert.match(code, /fn actorData\(i:u32\)->Actor\{/, k);
    assert.match(code, /struct Draw\{\s*actor:i32,opacity:f32,record:u32,instanced:u32,\}/, k);
    assert.match(code, /@location\(6\)@interpolate\(flat\)actorVarying:u32/, k);
    assert.doesNotMatch(code, /var<uniform>\w+:Actor/, k);
  }
  assert.match(wgsl.scene.vertex, /draw\.instanced==2u&&actors\[actorSlot\(\)\]\.shade<0\.01f/, 'faint shadows are clipped');
  for (const k of ['depthVertex', 'depthFragment']) assert.doesNotMatch(wgsl.scene[k], /Actor|actors/, k);
});
