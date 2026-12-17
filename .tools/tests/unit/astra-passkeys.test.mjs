// Private in-memory accounts only. The browser suite supplies real CTAP2 responses.
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/fitness-social.mjs";
import { astraPasskey } from "../../../functions/_astra-passkeys.js";
import { astraAccess } from "../../../functions/_astra-access.js";
import { astraAccount, changeAstraPassword, issueAstra, revokeAstra, verifyAstraSession } from "../../../functions/_astra-licence.js";

const origin = "https://astra.inflite.ai", ip = "192.0.2.31", password = "Synthetic test passphrase";
const request = (site = origin, headers = {}) => new Request(site + "/api/fitness/astra-licence",
  { method: "POST", headers: { Origin: site, ...headers } });
const req = request();

async function setup(t) {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  const api = (body, source = req) => astraPasskey(env, body, ip, source);
  const account = body => astraAccount(env, body, ip, req);
  async function make(handle) {
    const { key, licence } = await issueAstra(env);
    const rider = await account({ action: "signup", handle, password, key });
    await api({ action: "passkey-list", token: rider.token });
    return { ...rider, licence };
  }
  const seed = (rider, serial = "a") => {
    const id = serial.repeat(16);
    sql.prepare("INSERT INTO fx_astra_passkeys(id,rider,credential,public_key,alg,sign_count,created_at) VALUES(?,?,?,?,?,?,?)")
      .run(id, rider.id, "fixture-" + serial, "fixture", -7, 0, Date.now());
    return id;
  };
  return { env, sql, api, account, make, seed };
}

test("Astra passkeys reject other apps, frames and missing origin without creating challenges", async t => {
  const { api, sql } = await setup(t);
  for (const source of [request("https://fitness.inflite.ai"), request("https://inflite.ai"),
    request("https://astra.inflite.ai.example.test"), request(origin, { Origin: "" }),
    request(origin, { Origin: "https://inflite.ai" }), request(origin, { "Sec-Fetch-Site": "same-site" })])
    await assert.rejects(api({ action: "passkey-options" }, source), { status: 403 });
  await assert.rejects(api({ action: "passkey-options", handle: "local_rider" }), { status: 400 });
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM pg_challenges").get().n, 0);
});

test("registration requires a fresh password and binds a challenge to the specific session and current password", async t => {
  const { api, account, env, sql, make } = await setup(t);
  const { token, handle } = await make("rider_first");
  const other = await account({ action: "signin", handle, password });
  const start = { action: "passkey-add-options", token, password };
  await assert.rejects(api({ ...start, password: "Another test password" }), { status: 400 });
  await assert.rejects(api({ ...start, token: "x" }), { status: 401 });
  const { challenge } = await api(start);
  const client = extra => Buffer.from(JSON.stringify({ type: "webauthn.create", origin, challenge, ...extra })).toString("base64url");
  const finish = { action: "passkey-add", token, challenge, id: "AAAA", publicKey: "AAAA",
    authenticatorData: "AAAA", clientDataJSON: client(), alg: -7 };
  for (const extra of [{ origin: "https://inflite.ai" }, { crossOrigin: true }, { topOrigin: "https://inflite.ai" }, { type: "webauthn.get" }])
    await assert.rejects(api({ ...finish, clientDataJSON: client(extra) }), { status: 400 });
  const remaining = () => sql.prepare("SELECT COUNT(*) n FROM pg_challenges WHERE challenge=?").get(challenge).n;
  await assert.rejects(api({ ...finish, token: other.token }), { status: 400 });
  assert.equal(remaining(), 1);
  await changeAstraPassword(env, { action: "change-password", token, password, newPassword: password + " changed" }, ip);
  await assert.rejects(api(finish), { status: 400 });
  assert.equal(remaining(), 1);
  assert.equal((await api({ action: "passkey-list", token })).passkeys.length, 0);
});

test("only the owner with a fresh password can remove a passkey, without leaking IDs or ending other riders’ sessions", async t => {
  const { api, account, env, make, seed } = await setup(t);
  const a = await make("rider_a"), b = await make("rider_b");
  const second = await account({ action: "signin", handle: a.handle, password });
  const id = seed(a), other = seed(b, "b");
  const keys = await api({ action: "passkey-list", token: a.token });
  assert.equal(keys.passkeys.length, 1);
  assert.deepEqual(Object.keys(keys.passkeys[0]).sort(), ["createdAt", "id"]);
  assert.equal(keys.passkeys[0].id, id);
  const remove = { action: "passkey-remove", token: a.token, id, password };
  await assert.rejects(api({ ...remove, password: "Wrong test password" }), { status: 400 });
  await assert.rejects(api({ ...remove, id: other }), { status: 409 });
  assert.equal((await verifyAstraSession(env, second.token)).id, a.id);
  await api(remove);
  await assert.rejects(verifyAstraSession(env, second.token), { status: 401 });
  assert.deepEqual(await api({ action: "passkey-list", token: a.token }), { passkeys: [] });
  assert.equal((await api({ action: "passkey-list", token: b.token })).passkeys[0].id, other);
});

test("removing a passkey after reload retains only this device's rotating trust credential", async t => {
  const { api, account, env, make, seed } = await setup(t);
  const rider = await make("remembered_rider");
  const second = await account({ action: "signin", handle: rider.handle, password });
  const trust = async token => (await astraAccess(env, { action: "trust", token, client: "web" }, ip, req))
    .headers.get("Set-Cookie").split(";")[0];
  const refresh = cookie => astraAccess(env, { action: "refresh", client: "web" }, ip, request(origin, { Cookie: cookie }));
  const original = await trust(rider.token), other = await trust(second.token);
  const restored = await refresh(original), { token } = await restored.json();
  const saved = restored.headers.get("Set-Cookie").split(";")[0];
  await api({ action: "passkey-remove", token, password, id: seed(rider) });
  await assert.rejects(refresh(other), { status: 401 });
  await assert.rejects(verifyAstraSession(env, second.token), { status: 401 });
  assert.equal((await (await refresh(saved)).json()).id, rider.id);
});

test("passkeys disappear on account recovery, password change and licence revocation", async t => {
  const { env, sql, account, make, seed } = await setup(t);
  const a = await make("reset_rider"), b = await make("password_rider"), c = await make("revoked_rider");
  seed(a); seed(b, "b"); seed(c, "c");
  const left = () => sql.prepare("SELECT rider FROM fx_astra_passkeys ORDER BY id").all().map(r => r.rider);
  const reset = await account({ action: "recover", handle: a.handle, password: password + " reset", recoveryCode: a.recoveryCode });
  assert.equal(reset.id, a.id);
  assert.deepEqual(left(), [b.id,c.id]);
  await changeAstraPassword(env, { action: "change-password", token: b.token, password, newPassword: password + " fresh" }, ip);
  assert.deepEqual(left(), [c.id]);
  await revokeAstra(env, c.licence.id);
  assert.deepEqual(left(), []);
  await assert.rejects(verifyAstraSession(env, c.token), { status: 401 });
});
