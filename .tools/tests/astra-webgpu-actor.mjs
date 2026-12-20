// The instanced peloton's WGSL record on a real WebGPU device: actorWGSL() and its storage
// declaration compile in a render pipeline, and a compute shader reading packed records
// through actorData() sees every field at the offsets packActor wrote them.
// Standalone (no site): node .tools/tests/astra-webgpu-actor.mjs   (CHROMIUM may point at a Chromium binary)
// Headless Chromium gives WebGPU a SwiftShader adapter with --enable-unsafe-webgpu, from a localhost page.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import assert from "node:assert/strict";

const ROOT = new URL("../../", import.meta.url).pathname;
const types = { ".js": "text/javascript", ".html": "text/html" };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end("<!doctype html><title>actor</title>"); }
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT + "fitness/")) { res.writeHead(404); return res.end(); }
  try { res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const port = server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM,
  args: ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--use-angle=swiftshader", "--use-webgpu-adapter=swiftshader"] });
let failed = 0;
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => { console.log("page error", e.message); failed++; });
  await page.goto(`http://localhost:${port}/`);
  const result = await page.evaluate(async () => {
    const m = await import("/fitness/alpine-rider.js");
    if (!navigator.gpu) return { skip: "no navigator.gpu" };
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return { skip: "no adapter" };
    const device = await adapter.requestDevice();
    const head = m.actorWGSL() + m.actorStorageWGSL(0, 0);
    const errors = async (module) => (await module.getCompilationInfo()).messages.filter((x) => x.type === "error").map((x) => x.message);
    // A vertex stage shaped like the rider's: the instance picks the record.
    const render = device.createShaderModule({ code: head + `
struct Out { @builtin(position) pos: vec4<f32>, @location(0) @interpolate(flat) instance: u32 };
@vertex fn vs(@location(0) p: vec3<f32>, @builtin(instance_index) instance: u32) -> Out {
  let a = actorData(instance);
  let skinned = a.bones[0] * vec4<f32>(p, 1.0);
  let world = a.basis * skinned.xyz + a.origin + a.roadNormal * a.chassis.x;
  var o: Out; o.pos = vec4<f32>(world, 1.0); o.instance = instance; return o;
}
@fragment fn fs(i: Out) -> @location(0) vec4<f32> {
  let a = actorData(i.instance);
  return vec4<f32>(a.jersey * f32(a.bib % 7), a.opacity);
}` });
    const renderErrors = await errors(render);
    device.pushErrorScope("validation");
    device.createRenderPipeline({ layout: "auto",
      vertex: { module: render, entryPoint: "vs", buffers: [{ arrayStride: 48, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }] }] },
      fragment: { module: render, entryPoint: "fs", targets: [{ format: "rgba8unorm" }] }, primitive: { topology: "triangle-list" } });
    const pipelineError = (await device.popErrorScope())?.message;
    // Read back every float of each record through the struct, field by field.
    const fields = m.ACTOR_LAYOUT;
    const reads = [];
    for (const f of fields) {
      const n = f.type === "vec3<f32>" ? 3 : f.size;
      for (let k = 0; k < n; k++) {
        let expr;
        if (f.type === "f32") expr = `a.${f.name}`;
        else if (f.type === "i32") expr = `f32(a.${f.name})`;
        else if (f.type === "mat3x3<f32>") expr = `a.${f.name}[${k >> 2}][${k & 3}]`;
        else if (f.type.startsWith("array<mat4x4")) expr = `a.${f.name}[${k >> 4}][${(k >> 2) & 3}][${k & 3}]`;
        else if (f.type.startsWith("array<vec4")) expr = `a.${f.name}[${k >> 2}][${k & 3}]`;
        else expr = `a.${f.name}[${k}]`;
        if (f.type === "mat3x3<f32>" && (k & 3) === 3) continue;
        reads.push({ offset: f.offset + k, expr });
      }
    }
    const compute = device.createShaderModule({ code: head + `
@group(0) @binding(1) var<storage, read_write> outs: array<f32>;
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  let a = actorData(id.x);
  let o = id.x * ${reads.length}u;
${reads.map((r, i) => `  outs[o + ${i}u] = ${r.expr};`).join("\n")}
}` });
    const computeErrors = await errors(compute);
    const count = 3, data = new Float32Array(count * m.ACTOR_STRIDE);
    const values = [];
    for (let i = 0; i < count; i++) {
      const v = {};
      for (const f of fields) {
        const n = f.type === "mat3x3<f32>" ? 9 : f.type === "vec3<f32>" ? 3 : f.size;
        const seq = Array.from({ length: n }, (_, k) => i * 1000 + f.offset + k * .25 + .5);
        v[f.name] = f.type === "i32" ? i * 1000 + f.offset : f.type === "f32" ? seq[0] : seq;
      }
      m.packActor(data, i, v);
      values.push(v);
    }
    const actors = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(actors, 0, data);
    const outs = device.createBuffer({ size: count * reads.length * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const back = device.createBuffer({ size: count * reads.length * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module: compute, entryPoint: "main" } });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: actors } }, { binding: 1, resource: { buffer: outs } }] });
    const enc = device.createCommandEncoder(), pass = enc.beginComputePass();
    pass.setPipeline(pipeline); pass.setBindGroup(0, group); pass.dispatchWorkgroups(count); pass.end();
    enc.copyBufferToBuffer(outs, 0, back, 0, back.size);
    device.queue.submit([enc.finish()]);
    await back.mapAsync(GPUMapMode.READ);
    const got = new Float32Array(back.getMappedRange().slice(0));
    const ints = new Int32Array(data.buffer);
    const mismatches = [];
    for (let i = 0; i < count; i++) reads.forEach((r, j) => {
      const at = i * m.ACTOR_STRIDE + r.offset, f = fields.find((x) => r.offset >= x.offset && r.offset < x.offset + x.size);
      const want = f.type === "i32" ? ints[at] : data[at];
      if (got[i * reads.length + j] !== want) mismatches.push(`${i}:${r.expr} ${got[i * reads.length + j]} != ${want}`);
    });
    return { adapter: adapter.info?.description || adapter.info?.vendor || "adapter", renderErrors, computeErrors, pipelineError,
      reads: reads.length, mismatches: mismatches.slice(0, 10) };
  });
  console.log(JSON.stringify(result));
  if (result.skip) { console.log("SKIPPED", result.skip); process.exitCode = 2; }
  else {
    assert.deepEqual(result.renderErrors, []);
    assert.deepEqual(result.computeErrors, []);
    assert.equal(result.pipelineError, undefined);
    assert.deepEqual(result.mismatches, []);
    console.log(`ok: Actor compiles and ${result.reads} floats per record read back at their offsets`);
  }
} catch (e) { console.log(e); failed++; }
finally { await browser.close(); server.close(); }
console.log("FAILS " + failed);
if (failed) process.exitCode = 1;
