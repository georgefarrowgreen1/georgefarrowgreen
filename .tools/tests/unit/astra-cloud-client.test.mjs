import test from "node:test";
import assert from "node:assert/strict";
import { setupSnapshot, setupRequest } from "../../../fitness/astra-garage.js";
import { validSetup } from "../../../fitness/astra-identity.js";

const kit = [3, 5, 1, 6, 4, 2, 1, 0];
const build = { kit, style: { framePaint: "#216AEB", number: 250 }, parts: { ring: 46 }, psi: 50 };

test("Garage backups round-trip three independent kits and exclude private physics, measurements and device data", async t => {
  const local = { ...build, bike: 8.4, position: "drops", weight: 72, heightCm: 179, ftp: 262, equal: true,
    owner: "private", trainer: "private", route: "private", slots: [build, null, { ...build, style: { hair: 2, weight: 73 } }] };
  const clean = setupSnapshot(local);
  assert(validSetup(clean));
  assert.deepEqual(clean.slots[2].style, { hair: 2 });
  assert.equal(clean.slots[1], null);
  assert.equal(clean.bike, 8.4);
  assert.equal(clean.position, "drops");
  assert(!("width" in clean.parts), "automatic tyre widths must stay automatic");
  assert.deepEqual(setupSnapshot(clean), clean);
  assert.deepEqual(setupSnapshot(kit).kit, kit);
  assert.equal(setupSnapshot(kit).bike, 9.5);
  let saved;
  t.mock.method(globalThis, "fetch", async (path, { headers, body, cache, method }) => {
    assert.equal(path, "/api/fitness/astra-setup");
    assert.equal(headers["X-Inflite-Route-Owner"], "test-rider");
    assert.equal(cache, "no-store");
    if (method === "POST") {
      const data = JSON.parse(body);
      assert.deepEqual(Object.keys(data).sort(), ["revision", "setup"]);
      assert.doesNotMatch(body, /height|weight|trainer|route|private|owner|ftp|equal/);
      saved = { revision: data.revision + 1, setup: data.setup };
    }
    return Response.json(saved);
  });
  const result = await setupRequest("test-rider", { revision: 0, setup: local });
  result.setup.kit[0] = 7;
  assert.equal(result.setup.slots[0].kit[0], 3);
  assert.deepEqual((await setupRequest("test-rider")).setup, clean);
  assert.deepEqual(await setupRequest("test-rider", { revision: 1, setup: null }), { revision: 2, setup: null });
});

test("Garage refuses partial responses, mismatched writes and stale revisions without retrying", async t => {
  const setup = setupSnapshot(build);
  let next, calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return next; });
  for (const broken of [{}, { ...setup, slots: [null] }, { ...setup, style: { weight: 68 } },
    { ...setup, parts: { ...setup.parts, crank: 23 } }]) {
    next = Response.json({ revision: 1, setup: broken });
    await assert.rejects(setupRequest("test-rider"), /Invalid setup response/);
  }
  next = Response.json({ revision: 2, setup });
  await assert.rejects(setupRequest("test-rider", { revision: 0, setup }), /Invalid setup response/);
  next = Response.json({ revision: 1, setup: null });
  await assert.rejects(setupRequest("test-rider", { revision: 0, setup }), /Invalid setup response/);
  next = Response.json({ revision: 2, setup }, { status: 409 });
  await assert.rejects(setupRequest("test-rider", { revision: 1, setup }), { status: 409 });
  assert.equal(calls, 7);
});

test("Astra web Garage sends only the private setup to its own account and preserves conflicts", async t => {
  const fitness = t.mock.method(globalThis, "fetch", async () => assert.fail("Unexpected Fitness request"));
  const local = { ...build, position: "tops", bike: 8, ftp: 250, heightCm: 175, weight: 68,
    slots: [{ ...build, trainer: "test-device" }, null, build] };
  const saved = { revision: 5, setup: setupSnapshot(local) };
  let remote = { revision: 4, setup: null };
  const calls = [];
  const account = { astraAccount: true, async accountSetup(value, signal) {
    assert(signal instanceof AbortSignal);
    calls.push(value);
    if (value !== undefined) {
      if (value.revision !== remote.revision) throw Object.assign(Error("Conflict"), { status: 409, body: remote });
      remote = { revision: remote.revision + 1, setup: value.setup };
    }
    return remote;
  } };
  const request = write => setupRequest("astra-rider", write, account);
  assert.deepEqual(await request(), remote);
  const result = await request({ revision: 4, setup: local, owner: "private" });
  assert.deepEqual(result, saved);
  result.setup.kit[0] = 7;
  assert.deepEqual(await request(), saved);
  await assert.rejects(request({ revision: 4, setup: null }), { status: 409, body: saved });
  assert.deepEqual(await request({ revision: 5, setup: null }), { revision: 6, setup: null });
  assert.deepEqual(calls, [undefined, { revision: 4, setup: saved.setup }, undefined,
    { revision: 4, setup: null }, { revision: 5, setup: null }]);
  remote = { revision: 7, setup: { ...saved.setup, heightCm: 180 } };
  await assert.rejects(request(), /Invalid setup response/);
  await assert.rejects(setupRequest("astra-rider", undefined, { astraAccount: true }), /Setup unavailable/);
  assert.equal(fitness.mock.callCount(), 0);
});

test("Astra Garage on Mac keeps the native account transport", async t => {
  t.mock.method(globalThis, "fetch", async (path, { headers }) => {
    assert.equal(path, "/api/fitness/astra-setup");
    assert.equal(headers["X-Inflite-Route-Owner"], "native-rider");
    return Response.json({ revision: 2, setup: null });
  });
  assert.deepEqual(await setupRequest("native-rider", undefined, { astraAccount: true, mac: true }),
    { revision: 2, setup: null });
});
