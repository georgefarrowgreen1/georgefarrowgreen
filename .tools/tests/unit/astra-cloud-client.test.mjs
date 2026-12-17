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
