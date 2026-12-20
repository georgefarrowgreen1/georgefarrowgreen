// The WebGPU shaders are generated from the WebGL 2 GLSL by .tools/wgsl.mjs. These checks say when the generated
// module is out of date, and that both backends share one uniform layout.
import test from 'node:test';
import assert from 'node:assert/strict';

const ROOT = new URL('../../../', import.meta.url);
const { fingerprint } = await import(new URL('.tools/wgsl.mjs', ROOT));
const wgsl = await import(new URL('fitness/alpine-wgsl.js', ROOT));
const light = await import(new URL('fitness/alpine-light.js', ROOT));
const { postShaders } = await import(new URL('fitness/alpine-post.js', ROOT));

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

test('one uniform layout: blocks are aligned, do not overlap, and match the WGSL structs field for field', () => {
  const list = light.uniformList(light.vertex, light.fragment, light.depthVertex, light.depthFragment);
  const blocks = light.uniformBlocks(list, [{ name: 'hdr', type: 'int', len: 0 }]);
  const align = { float: 4, int: 4, bool: 4, vec2: 8, vec3: 16, vec4: 16, mat3: 16, mat4: 16 };
  const bytes = { float: 4, int: 4, bool: 4, vec2: 8, vec3: 12, vec4: 16, mat3: 48, mat4: 64 };
  const size = f => !f.len ? bytes[f.type] : f.type === 'float' ? 16 * Math.ceil(f.len / 4) : Math.ceil(bytes[f.type] / 16) * 16 * f.len;
  for (const block of [blocks.scene, blocks.actor]) {
    let end = 0;
    for (const f of block.fields) {
      assert.ok(f.offset >= end, `${f.name} overlaps the field before`);
      assert.equal(f.offset % (f.len ? 16 : align[f.type]), 0, `${f.name} alignment`);
      end = f.offset + size(f);
    }
    assert.ok(block.size >= end && block.size % 16 === 0, block.name);
    const struct = wgsl.scene.fragment.match(new RegExp(`struct ${block.name}\\{([^}]*)\\}`))?.[1];
    assert.ok(struct, `struct ${block.name}`);
    assert.deepEqual([...struct.matchAll(/(\w+):/g)].map(m => m[1]), block.fields.map(f => f.name));
  }
  // Every per-rider value is in the Actor block, the rest in Scene.
  assert.deepEqual(blocks.actor.fields.map(f => f.name).sort(), light.actorFields.filter(n => list.some(u => u.name === n)).sort());
});
