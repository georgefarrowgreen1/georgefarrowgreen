import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/fitness-social.mjs";
import { astraAccount, issueAstra, hashAstraSession } from "../../../functions/_astra-licence.js";
import { astraSetup, saveAstraSetup } from "../../../functions/_astra-setup.js";
import { standaloneSetup } from "../../../functions/_astra-only-setup.js";
import { onRequest as route } from "../../../functions/_middleware.js";
import { onRequest as fitness } from "../../../functions/api/fitness/[[path]].js";

const kit = [1, 2, 0, 0, 1, 0, 0, 0];
const slot = { kit, style: { primary: "#224466" }, psi: 0 };
const setup = { ...slot, bike: 8.2, position: "hoods", slots: [slot, null, null] };
const empty = { revision: 0, setup: null };

async function rider(env, handle) {
  const { key } = await issueAstra(env);
  const account = await astraAccount(env, { action: "signup", key, handle, password: "Example rider 847!" }, "192.0.2.5");
  const digest = await hashAstraSession(account.token);
  return { ...account, digest, garage: value => standaloneSetup(env, account.id, value, digest) };
}

test("Astra-only garages never cross into InFlite or another rider's storage", async t => {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  const { id, garage, digest } = await rider(env, "first_rider");
  const second = await rider(env, "second_rider");
  // Give an unrelated InFlite user the same raw ID to prove storage isolation.
  sql.prepare(`INSERT INTO pg_users(id,name,handle,email,pub,salt,proof_hash,vault,swift,swift_at,created_at)
    VALUES(?, 'Twin', 'twin', 'twin@example.test', '{}', 's', 'p', 'v', 10, 0, ?)`).run(id, Date.now());
  const other = { ...setup, position: "drops" };
  await saveAstraSetup(env, id, { revision: 0, setup: other });
  assert.deepEqual(await garage(), empty);
  assert.deepEqual(await garage({ revision: 0, setup }), { revision: 1, setup });
  assert.deepEqual(await second.garage(), empty);
  assert.deepEqual(await astraSetup(env, id), { revision: 1, setup: other });
  await assert.rejects(standaloneSetup(env, "maya-internal", { revision: 0, setup }, digest), { status: 401 });
  await assert.rejects(standaloneSetup(env, id, undefined, second.digest), { status: 401 });
  sql.prepare("DELETE FROM fx_astra_riders WHERE id=?").run(id);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_only_setup").get().n, 0);
  assert.deepEqual(await astraSetup(env, id), { revision: 1, setup: other });
});

test("concurrent and delayed saves cannot overwrite a newer setup or restore a deleted kit", async t => {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  const { garage } = await rider(env, "garage_sync");
  await garage();
  for (const revision of [0, 1]) {
    const results = await Promise.all([setup, { ...setup, bike: 11 }].map(value =>
      garage({ revision, setup: value })));
    const saved = results.filter(value => !value.error);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].revision, revision + 1);
    const conflict = results.find(value => value.error);
    assert.deepEqual(conflict.setup, saved[0].setup);
    assert.equal(conflict.revision, saved[0].revision);
  }
  const cleared = { revision: 3, setup: null };
  assert.deepEqual(await garage({ revision: 2, setup: null }), cleared);
  for (const revision of [0, 2]) {
    const stale = await garage({ revision, setup });
    assert.ok(stale.error);
    assert.equal(stale.setup, null);
    assert.equal(stale.revision, 3);
  }
  assert.deepEqual(await garage(), cleared);
});

test("invalid fields and revoked access fail closed for private Astra-only setups", async t => {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  const { id, garage } = await rider(env, "garage_guard");
  for (const value of [null, { revision: -1, setup }, { revision: 0, setup, owner: id },
    { revision: 0, setup: { ...setup, weight: 73 } }, { revision: 0, setup: { ...setup, slots: [null] } }])
    await assert.rejects(garage(value), { status: 400 });
  assert.deepEqual(await garage(), empty);
  await garage({ revision: 0, setup });
  sql.prepare("UPDATE fx_astra_only_setup SET setup='{}' WHERE user_id=?").run(id);
  await assert.rejects(garage(), { status: 503 });
  sql.prepare("UPDATE fx_astra_licences SET revoked_at=? WHERE id=(SELECT licence FROM fx_astra_riders WHERE id=?)").run(Date.now(), id);
  for (const value of [undefined, { revision: 0, setup }, { revision: 1, setup: null }])
    await assert.rejects(garage(value), { status: 401 });
  assert.equal(sql.prepare("SELECT revision FROM fx_astra_only_setup WHERE user_id=?").get(id).revision, 1);
});

test("Astra-only setup uses a live, matching Astra session on every device", async t => {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  const { id, token } = await rider(env, "another_device");
  const origin = "https://astra.inflite.ai";
  const api = async body => {
    const request = new Request(origin + "/api/fitness/astra-licence", { method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const response = await route({ env, request, next: () => fitness({ env, request, params: { path: ["astra-licence"] } }) });
    assert.match(response.headers.get("Cache-Control"), /no-store/);
    return { status: response.status, data: await response.json() };
  };
  const first = { action: "setup", owner: id, token };
  const second = await api({ action: "signin", handle: "another_device", password: "Example rider 847!" });
  assert.equal(second.status, 200);
  const next = { ...first, token: second.data.token };
  const saved = { revision: 1, setup };
  assert.deepEqual(await api({ ...first, value: { revision: 0, setup } }), { status: 200, data: saved });
  assert.deepEqual(await api(next), { status: 200, data: saved });
  assert.equal((await api({ ...next, value: empty })).status, 409);
  assert.equal((await api({ ...first, owner: "maya-internal" })).status, 401);
  assert.equal((await api({ action: "logout", token })).status, 200);
  assert.equal((await api({ ...first, value: { revision: 1, setup: null } })).status, 401);
  assert.deepEqual(await api(next), { status: 200, data: saved });
});

test("an already checked session cannot race a sign-out or an expiry during a setup write", async t => {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  const { id, digest, garage } = await rider(env, "session_guard");
  await garage({ revision: 0, setup });
  sql.prepare("UPDATE fx_astra_sessions SET expires_at=? WHERE digest=?").run(Date.now(), digest);
  for (const value of [undefined, { revision: 0, setup }, { revision: 1, setup: null }])
    await assert.rejects(garage(value), { status: 401 });
  sql.prepare("DELETE FROM fx_astra_sessions WHERE digest=?").run(digest);
  await assert.rejects(garage({ revision: 1, setup: null }), { status: 401 });
  assert.equal(sql.prepare("SELECT revision FROM fx_astra_only_setup WHERE user_id=?").get(id).revision, 1);
});
