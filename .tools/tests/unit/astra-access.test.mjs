// Disposable D1 fixtures with real session and device API requests. No external requests or live riders.
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/fitness-social.mjs";
import { astraAccess } from "../../../functions/_astra-access.js";
import { onRequest as middleware } from "../../../functions/_middleware.js";
import { onRequest as fitness } from "../../../functions/api/fitness/[[path]].js";
import { hashAstraSession, issueAstra, revokeAstra, startAstraSession } from "../../../functions/_astra-licence.js";

const web = "https://astra.inflite.ai", native = "https://fitness.inflite.ai";
const password = "Fixture only 2027", newPassword = "Updated fixture 2027";
const refresh = { action: "refresh", client: "web" };
const me = token => ({ action: "me", token });
const trust = (token, client = "web") => ({ action: "trust", token, client });
const saved = (refreshToken, action = "refresh") => ({ action, client: "mac", refreshToken });
const list = token => ({ action: "devices", token });
const change = token => ({ action: "password", token, password, newPassword });

async function start(t) {
  const { env, sql } = await fixture();
  env.FITNESS_HOST = "fitness.inflite.ai";
  t.after(() => sql.close());
  async function api(body, cookie = "", mac = false, headers = {}) {
    const origin = mac ? native : web;
    const request = new Request(origin + "/api/fitness/astra-licence", {
      method: "POST", headers: {
        Origin: origin, "Content-Type": "application/json", ...(cookie && { Cookie: cookie }),
        ...(mac ? { "User-Agent": "Astra/10.3" } : { "Sec-Fetch-Site": "same-origin", "User-Agent": "Macintosh Safari/1 user-unique" }),
        ...headers,
      }, body: JSON.stringify(body),
    });
    const response = await fitness({ env, request, params: { path: ["astra-licence"] } });
    assert.match(response.headers.get("cache-control"), /no-store/);
    const raw = response.headers.get("set-cookie") || "";
    return { status: response.status, data: await response.json(), raw, cookie: raw.split(";")[0] };
  }
  const mac = value => api(value, "", true);
  async function signup(handle = "first_user") {
    const { key, licence } = await issueAstra(env);
    const result = await api({ action: "signup", handle, password, key });
    assert.equal(result.status, 200);
    assert.equal(result.raw, "");
    return { ...result.data, licence };
  }
  return { env, sql, api, mac, signup };
}

test("Web trust is optional, HttpOnly, same-origin only and rotates exactly once across tabs", async t => {
  const { signup, api, sql } = await start(t);
  const { token, id } = await signup();
  assert.equal((await api(refresh)).status, 401);
  assert.equal((await api(trust(token, "mac"))).status, 400);
  assert.equal((await api(trust(token), "", false, { Origin: native })).status, 403);
  const initial = await api(trust(token));
  assert.deepEqual(Object.keys(initial.data).sort(), ["expiresAt", "trusted"]);
  assert.equal(initial.data.trusted, true);
  assert.match(initial.raw, /^__Host-astra-trusted=[a-f0-9]{64}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=\d+$/);
  const seconds = Number(initial.raw.split("Max-Age=")[1]);
  assert.ok(seconds > 2591900 && seconds <= 2592000);
  const secret = initial.cookie.split("=")[1];
  assert.ok(!JSON.stringify(sql.prepare("SELECT * FROM fx_astra_clients").all()).includes(secret));
  assert.equal((await api(trust(token))).status, 409);
  assert.equal((await api({ ...refresh, refreshToken: secret }, initial.cookie)).status, 400);
  const tabs = await Promise.all([api(refresh, initial.cookie), api(refresh, initial.cookie)]);
  assert.deepEqual(tabs.map(x => x.status).sort(), [200, 401]);
  const next = tabs.find(x => x.status === 200);
  assert.equal(tabs.find(x => x.status === 401).raw, "");
  assert.notEqual(next.cookie, initial.cookie);
  assert.equal(next.data.refreshToken, undefined);
  assert.equal(next.data.id, id);
  assert.equal(next.data.expiresAt, initial.data.expiresAt);
  const latest = await api(refresh, next.cookie);
  for (const access of [token, next.data.token, latest.data.token]) assert.equal((await api(me(access))).status, 200);
  const { devices } = (await api(list(next.data.token))).data;
  assert.equal(devices.length, 1);
  const [device] = devices;
  assert.equal(device.trusted && device.current, true);
  assert.equal(device.label, "Safari on Mac");
  assert.match(device.id, /^[a-f0-9]{32}$/);
  assert.deepEqual(Object.keys(device).sort(), ["client","current","expiresAt","id","label","lastUsed","trusted"]);
  assert.ok(!JSON.stringify(devices).includes(secret));
  assert.ok(!JSON.stringify(sql.prepare("SELECT * FROM fx_astra_clients").all()).includes("user-unique"));
  const out = await api({ action: "logout", token: next.data.token }, latest.cookie);
  assert.match(out.raw, /Max-Age=0/);
  for (const access of [token, next.data.token, latest.data.token]) assert.equal((await api(me(access))).status, 401);
  assert.equal((await api(refresh, latest.cookie)).status, 401);
});

test("Mac refresh secrets cannot cross the web boundary and a failed Keychain save can cancel opt-in", async t => {
  const { signup, mac, api } = await start(t);
  const { token, handle } = await signup();
  const other = await mac({ action: "signin", handle, password });
  const initial = await mac(trust(other.data.token, "mac"));
  assert.equal(initial.raw, "");
  assert.match(initial.data.refreshToken, /^[a-f0-9]{64}$/);
  const cookie = "__Host-astra-trusted=" + initial.data.refreshToken;
  assert.equal((await api(refresh, cookie)).status, 401);
  assert.equal((await api(saved(initial.data.refreshToken))).status, 400);
  const next = await mac(saved(initial.data.refreshToken));
  assert.equal(next.status, 200);
  assert.notEqual(next.data.refreshToken, initial.data.refreshToken);
  assert.equal((await mac(saved(initial.data.refreshToken))).status, 401);
  assert.equal((await mac(saved(next.data.refreshToken, "forget"))).status, 200);
  assert.equal((await mac(saved(next.data.refreshToken))).status, 401);
  assert.equal((await api(me(next.data.token))).status, 200);
  const trusted = await api(trust(token));
  assert.equal((await mac(saved(trusted.cookie.split("=")[1]))).status, 401);
});

test("Only the owner can revoke a linked device including every tab, while sign out others keeps the current device", async t => {
  const { signup, mac, api } = await start(t);
  const { token, handle } = await signup(), stranger = await signup("second_user");
  const trusted = await api(trust(token));
  const sibling = await api(refresh, trusted.cookie);
  const remote = (await mac({ action: "signin", handle, password })).data;
  const remoteTrust = (await mac(trust(remote.token, "mac"))).data;
  const { devices } = (await api(list(token))).data;
  assert.equal(devices.length, 2);
  const device = devices.find(x => !x.current);
  assert.equal(device.label, "Astra for Mac");
  const remove = token => ({ action: "revoke-device", id: device.id, token });
  assert.equal((await api(remove(stranger.token))).status, 404);
  assert.equal((await api(me(remote.token))).status, 200);
  assert.equal((await api(remove(token))).status, 200);
  assert.equal((await mac(saved(remoteTrust.refreshToken))).status, 401);
  assert.equal((await api(me(remote.token))).status, 401);
  const fresh = await mac({ action: "signin", handle, password });
  assert.equal((await api({ action: "revoke-device", token, id: "others" })).status, 200);
  assert.equal((await api(me(fresh.data.token))).status, 401);
  for (const access of [token, sibling.data.token, stranger.token]) assert.equal((await api(me(access))).status, 200);
});

test("A trusted credential can outlast an expired access token but cannot extend its own 30 day deadline", async t => {
  const { signup, api, sql } = await start(t);
  const { token, handle } = await signup();
  const initial = await api(trust(token));
  sql.prepare("UPDATE fx_astra_sessions SET expires_at=0").run();
  assert.equal((await api(me(token))).status, 401);
  // A new sign-in prunes expired sessions. The trusted credential must survive it.
  await api({ action: "signin", handle, password });
  const restored = await api(refresh, initial.cookie);
  assert.equal(restored.status, 200);
  assert.equal(restored.data.expiresAt, initial.data.expiresAt);
  assert.equal((await api(trust(restored.data.token))).status, 409);
  sql.prepare("UPDATE fx_astra_clients SET trusted_until=0 WHERE refresh_hash IS NOT NULL").run();
  assert.equal((await api(refresh, restored.cookie)).status, 401);
});

test("Password changes require current credentials, keep one session and invalidate all other sessions and saved keys", async t => {
  const { signup, api, mac, sql } = await start(t);
  const { token, handle } = await signup();
  const trusted = await api(trust(token));
  const current = await api(refresh, trusted.cookie);
  const remote = (await mac({ action: "signin", handle, password })).data;
  const remoteTrust = (await mac(trust(remote.token, "mac"))).data;
  const update = change(current.data.token);
  for (const invalid of [{ password: password + "x" }, { newPassword: password }, { newPassword: "short" }])
    assert.equal((await api({ ...update, ...invalid }, current.cookie)).status, 400);
  assert.equal((await api(me(remote.token))).status, 200);
  const done = await api(update, current.cookie);
  assert.equal(done.status, 200);
  assert.match(done.raw, /Max-Age=0/);
  assert.equal((await api(me(current.data.token))).status, 200);
  assert.equal((await api(me(token))).status, 401);
  assert.equal((await api(me(remote.token))).status, 401);
  assert.equal((await api(refresh, current.cookie)).status, 401);
  assert.equal((await mac(saved(remoteTrust.refreshToken))).status, 401);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fx_astra_clients WHERE refresh_hash IS NOT NULL").get().n, 0);
  assert.equal((await api({ action: "signin", handle, password })).status, 401);
  assert.equal((await api({ action: "signin", handle, password: newPassword })).status, 200);
});

test("Account recovery and licence revocation remove every saved device", async t => {
  const { env, signup, api } = await start(t);
  const first = await signup();
  const savedBefore = await api(trust(first.token));
  const reset = await api({ action: "recover", handle: first.handle, password: newPassword, recoveryCode: first.recoveryCode });
  assert.equal((await api(refresh, savedBefore.cookie)).status, 401);
  const savedAfter = await api(trust(reset.data.token));
  assert.equal(savedAfter.status, 200);
  await revokeAstra(env, first.licence.id);
  assert.equal((await api(refresh, savedAfter.cookie)).status, 401);
  assert.equal((await api(list(reset.data.token))).status, 401);
});

test("One-use claims cannot replay, outlive a QR approval or create a trusted QR session", async t => {
  const { env, api, signup, sql } = await start(t);
  const { id } = await signup();
  sql.exec("CREATE TABLE approvals(id TEXT PRIMARY KEY)");
  sql.prepare("INSERT INTO approvals VALUES(?)").run(id);
  const claim = env.DB.prepare("DELETE FROM approvals WHERE id=?").bind(id);
  const expiry = Date.now() + 120000;
  const session = await startAstraSession(env, id, claim, expiry);
  assert.equal(sql.prepare("SELECT expires_at FROM fx_astra_sessions WHERE digest=?").get(await hashAstraSession(session.token)).expires_at, expiry);
  assert.equal((await api(trust(session.token))).status, 409);
  await assert.rejects(startAstraSession(env, id, claim, expiry), { status: 401 });
});

test("Replacing a browser's saved rider invalidates the old credential without clearing the new rider's cookie", async t => {
  const { signup, api } = await start(t);
  const first = await signup(), second = await signup("another_rider");
  const old = await api(trust(first.token));
  const latest = await api(trust(second.token), old.cookie);
  assert.equal(latest.status, 200);
  assert.equal((await api(refresh, old.cookie)).status, 401);
  assert.equal((await api(me(first.token))).status, 200);
  const out = await api({ action: "logout", token: first.token }, latest.cookie);
  assert.equal(out.raw, "");
  assert.equal((await api(refresh, latest.cookie)).data.id, second.id);
});

test("A pre-upgrade session appears as an ordinary session, requiring a fresh sign-in for trust", async t => {
  const { env, sql, signup, api } = await start(t);
  const { token } = await signup();
  // (a session from before devices were kept: no row for it, until a new copy of the server's setup fills it in)
  sql.exec("DELETE FROM fx_astra_clients");
  env.DB = { ...env.DB };
  const before = (await api(list(token))).data.devices;
  assert.equal(before.length, 1);
  assert.equal(before[0].client, "session");
  assert.equal(before[0].trusted, false);
  assert.equal((await api(trust(token))).status, 409);
  assert.equal((await api(me(token))).status, 200);
});

test("Trusted origins exclude the hub, aliases, insecure URLs and native requests made by browser content", async t => {
  const { env, signup, mac, api } = await start(t);
  const { token } = await signup();
  assert.equal((await mac(trust(token))).status, 403);
  for (const site of [native, "https://inflite.ai", "http://astra.inflite.ai", "https://astra.inflite.ai:8443",
    "https://astra.inflite.ai.example.test", "https://fitness.georgefarrowgreen.com"]) {
    const request = new Request(site + "/api/fitness/astra-licence", { method: "POST", headers: { Origin: site } });
    for (const value of [trust(token), refresh, { action: "forget", client: "web" }])
      await assert.rejects(astraAccess(env, value, "192.0.2.123", request), { status: 403 });
  }
  assert.equal((await api(trust(token, "mac"), "", true, { "Sec-Fetch-Site": "same-origin" })).status, 400);
  assert.equal((await api(trust(token, "mac"), "", true, { Cookie: "account=synthetic" })).status, 400);
  assert.equal((await api(trust(token))).status, 200);
});

test("Static asset requests carry no authentication material in either direction", async () => {
  const requests = [], env = { ASSETS: { async fetch(request) {
    requests.push(request);
    return new Response("synthetic", { headers: { "Content-Type": "image/svg+xml", "Set-Cookie": "test=1" } });
  } } };
  const request = new Request(web + "/astra.svg?test=synthetic", { headers: {
    "If-None-Match": '"synthetic"', Cookie: "__Host-astra-trusted=synthetic; account=synthetic",
    Authorization: "Bearer synthetic", Referer: web + "/?test=synthetic",
  } });
  const response = await middleware({ env, request, next: () => assert.fail("Unexpected API") });
  assert.equal(response.status, 200);
  assert.equal(response.headers.has("Set-Cookie"), false);
  assert.equal(requests.length, 1);
  const [asset] = requests;
  assert.equal(asset.url, web + "/fitness/astra.svg");
  assert.equal(asset.headers.get("If-None-Match"), '"synthetic"');
  for (const name of ["Cookie", "Authorization", "Referer"]) assert.equal(asset.headers.has(name), false);
});
