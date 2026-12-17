// Real account/session checks, D1 statements against disposable SQLite, no outbound requests.
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/fitness-social.mjs";
import { onRequest as fitness } from "../../../functions/api/fitness/[[path]].js";
import { onRequest as account } from "../../../functions/api/account/[[path]].js";
import { issueSession, hex, sha256 } from "../../../functions/_pigeon.js";
import { astraAccount, issueAstra, listAstra, revokeAstra } from "../../../functions/_astra-licence.js";

const maya = "maya-internal", alex = "alex-internal", admin = "leo-internal";
const host = "https://fitness.inflite.ai", site = "https://account.inflite.ai", web = "https://astra.inflite.ai";
const path = "astra-licence", password = "local fixture password";
const signup = (key, handle = "maya") => ({ action: "signup", handle, password, key });
const signin = (handle = "maya") => ({ action: "signin", handle, password });
const recover = (recoveryCode, handle = "maya") => ({ action: "recover", handle, recoveryCode, password: "updated fixture password" });
const renew = token => ({ action: "renew", token, password });
const recoveryFormat = /^ASTRA-R(?:-[A-F0-9]{4}){8}$/;
const me = token => ({ action: "me", token });
const setup = { kit: Array(8).fill(0), style: {}, psi: 0, bike: 8.5, position: "hoods", slots: [null, null, null] };
async function start(t) {
  const { env, sql, run } = await fixture();
  t.after(() => sql.close());
  env.FITNESS_HOST = "fitness.inflite.ai";
  const cookies = {};
  const session = async (owner, suffix = "") => {
    const token = await issueSession(env, owner, new Request(host + "/api/fitness/me"));
    const cookie = (owner + suffix).padEnd(43, "x");
    sql.prepare("UPDATE pg_sessions SET site_hash=? WHERE hash=?").run(hex(await sha256(cookie)), hex(await sha256(token)));
    return "__Secure-account=" + cookie;
  };
  for (const owner of [maya, alex, admin]) cookies[owner] = await session(owner);
  sql.prepare("INSERT OR REPLACE INTO pg_meta(k,v) VALUES('admin_user',?)").run(admin);
  const passkey = () => sql.prepare("INSERT INTO pg_passkeys(id,user_id,public_key,alg,created_at) VALUES(?,?,?,-7,?)")
    .run("test-licence-admin", admin, "fixture", Date.now());
  async function call(user, name, payload, options = {}) {
    const { origin = host, method = payload === undefined ? "GET" : "POST", owner = user,
      cookie = cookies[user], headers = {}, query = "" } = options;
    const adminPage = origin === site;
    const request = new Request(origin + "/api/" + (adminPage ? "account/" : "fitness/") + name + query, {
      method, headers: {
        ...(owner && { [adminPage ? "X-Inflite-Owner" : "X-Inflite-Route-Owner"]: owner }),
        ...(cookie && { Cookie: cookie }), ...(method === "POST" && { Origin: origin, "Content-Type": "application/json" }),
        ...headers,
      }, body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    const tasks = [];
    const response = await (adminPage ? account : fitness)({ env, request, params: { path: name.split("/") }, waitUntil: p => tasks.push(p) });
    await Promise.all(tasks);
    assert.match(response.headers.get("cache-control"), /no-store/);
    if (name === path) assert.equal(response.headers.has("set-cookie"), false);
    return { status: response.status, data: await response.json() };
  }
  const manage = (name, body, opts = {}) => call(admin, "admin/astra-" + name, body, { ...opts, origin: site });
  const issue = async () => {
    const response = await manage("licence", {});
    assert.equal(response.status, 200, response.data.error);
    return response.data;
  };
  const auth = (payload, options) => call(null, path, payload, options);
  return { env, sql, run, call, passkey, manage, issue, auth };
}

test("Only the linked administrator with a passkey and recent verification can issue, list and revoke", async t => {
  const { call, passkey, manage, issue, sql } = await start(t);
  assert.equal((await manage("licences")).data.field, "passkey");
  assert.equal((await manage("licence", {})).data.field, "passkey");
  passkey();
  for (const [name, payload] of [["licences"], ["licence", {}], ["revoke", { id: "0".repeat(32) }]]) {
    assert.equal((await call(maya, "admin/astra-" + name, payload, { origin: site })).status, 403);
    assert.equal((await manage(name, payload, { headers: { Origin: host } })).status, 403);
  }
  const { key, licence } = await issue();
  assert.match(key, /^ASTRA(?:-[A-F0-9]{4}){8}$/);
  assert.match(licence.id, /^[a-f0-9]{32}$/);
  assert.equal(licence.status, "available");
  assert.equal(licence.rider, null);
  assert.equal(licence.source, "key");
  const listing = await manage("licences");
  assert.deepEqual(listing.data, { licences: [licence], more: false });
  const row = sql.prepare("SELECT * FROM fx_astra_licences").get();
  assert.match(row.digest, /^[a-f0-9]{64}$/);
  const all = JSON.stringify({ listing, row, log: sql.prepare("SELECT * FROM pg_admin_log").all() });
  assert.ok(!all.includes(key) && !all.includes(key.slice(6).replaceAll("-", "")));
  assert.ok(!JSON.stringify(listing).includes(row.digest));
  const age = ms => sql.prepare("UPDATE pg_sessions SET auth_at=? WHERE user_id=?").run(Date.now() - ms, admin);
  age(11 * 60e3);
  assert.equal((await manage("licences")).status, 200);
  assert.equal((await manage("licence", {})).data.field, "reauth");
  assert.equal((await manage("revoke", { id: licence.id })).data.field, "reauth");
  age(13 * 3600e3);
  assert.equal((await manage("licences")).data.field, "reauth");
});

test("Admin mutations roll back if the audit log fails, without orphaning a key or ending a valid session", async t => {
  const { env, sql, auth, manage, passkey } = await start(t);
  passkey();
  const { key, licence } = await issueAstra(env);
  const { token } = (await auth(signup(key))).data;
  sql.exec(`CREATE TRIGGER reject_log BEFORE INSERT ON pg_admin_log BEGIN SELECT RAISE(ABORT,'audit unavailable'); END`);
  await assert.rejects(issueAstra(env), /audit unavailable/);
  await assert.rejects(revokeAstra(env, licence.id), /audit unavailable/);
  assert.equal((await auth(me(token))).status, 200);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fx_astra_licences").get().n, 1);
  sql.exec("DROP TRIGGER reject_log");
  assert.equal((await manage("revoke", { id: licence.id })).status, 200);
  assert.equal((await manage("revoke", { id: licence.id })).status, 409);
  const actions = sql.prepare("SELECT action,detail FROM pg_admin_log ORDER BY id").all();
  assert.deepEqual(actions.map(item => item.action), ["astra-issued", "astra-revoked"]);
  assert.ok(actions.every(item => item.detail === licence.id));
});

test("Only an explicit same-origin JSON request can create a rider, and failures never echo secrets", async t => {
  const { auth, passkey, issue, manage } = await start(t);
  passkey();
  const { key, licence } = await issue();
  assert.equal((await auth()).status, 404);
  for (const headers of [{ Origin: site }, { Origin: "" }, { "Sec-Fetch-Site": "cross-site" }])
    assert.equal((await auth(signup(key), { headers })).status, 403);
  assert.equal((await auth(signup(key), { headers: { "Content-Type": "text/plain" } })).status, 415);
  assert.equal((await auth({ key: "a".repeat(8192) })).status, 413);
  for (const invalid of [null, { key }, { ...signup(key), owner: alex }, signup(key, "XXx"), signup(key, "_a"),
    signup(key, "a".repeat(25)), signup(key.replace("S", "ſ")), { ...signup(key), password: "p".repeat(11) },
    { ...signup(key), password: "p".repeat(129) }, { ...signup(key), password: 100 }])
    assert.equal((await auth(invalid)).status, 400);
  assert.equal((await manage("revoke", { id: licence.id })).status, 200);
  const denied = await auth(signup(key));
  assert.equal(denied.status, 400);
  assert.deepEqual(denied, await auth(signup("ASTRA-" + "A".repeat(32))));
  for (const secret of [key, password]) assert.ok(!JSON.stringify(denied).includes(secret));
  assert.equal((await manage("revoke", { id: licence.id })).status, 409);
});

test("Astra signup consumes a key once without creating or impersonating an InFlite account or session", async t => {
  const { call, auth, passkey, issue, manage, sql } = await start(t);
  passkey();
  const { key } = await issue();
  const counts = () => sql.prepare("SELECT (SELECT COUNT(*) FROM pg_users) users,(SELECT COUNT(*) FROM pg_sessions) sessions").get();
  const previous = counts();
  const attempts = await Promise.all([
    auth(signup(key.toLowerCase(), "maya"), { origin: web }),
    auth(signup(key.replaceAll("-", " "), "alex")),
  ]);
  assert.deepEqual(attempts.map(x => x.status).sort(), [200,400]);
  const { id, handle, token } = attempts.find(x => x.status === 200).data;
  assert.match(id, /^astra-[a-f0-9]{32}$/);
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.deepEqual(counts(), previous);
  const list = await manage("licences");
  const [licence] = list.data.licences;
  assert.equal(licence.status, "active");
  assert.deepEqual(licence.rider, { handle });
  assert.equal(sql.prepare("SELECT digest FROM fx_astra_licences").get().digest, null);
  const atRest = JSON.stringify(["fx_astra_licences", "fx_astra_riders", "fx_astra_sessions", "pg_admin_log", "pg_limits"]
    .map(table => sql.prepare("SELECT * FROM " + table).all()));
  for (const secret of [key, key.slice(6).replaceAll("-", ""), password, token]) assert.ok(!atRest.includes(secret));
  const { salt, password: hash } = sql.prepare("SELECT salt,password FROM fx_astra_riders").get();
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.match(salt, /^[a-f0-9]{32}$/);
  for (const secret of [id, token, salt, hash]) assert.ok(!JSON.stringify(list).includes(secret));
  const masquerade = { owner: id, cookie: "__Secure-account=" + token, headers: { Authorization: "Bearer " + token } };
  for (const [route, payload] of [["astra-setup"], ["ride-world", { op: "list" }], ["astra", { op: "companion" }]]) {
    assert.equal((await call(null, route, payload, masquerade)).status, 401);
  }
  assert.equal((await call(null, "admin/astra-licences", undefined, { ...masquerade, origin: site })).status, 403);
  assert.equal((await auth(signup(key, "new_rider"))).status, 400);
  const second = await issue();
  assert.equal((await auth(signup(second.key, handle))).status, 400);
  assert.equal((await auth(signup(second.key, "new_rider"))).status, 200);
  const distinct = sql.prepare("SELECT COUNT(DISTINCT salt) salts,COUNT(DISTINCT password) hashes FROM fx_astra_riders").get();
  assert.equal(distinct.salts, 2);
  assert.equal(distinct.hashes, 2);
});

test("Web and Mac sessions are independent, expire, and end together on admin revocation", async t => {
  const { auth, passkey, issue, manage, sql } = await start(t);
  passkey();
  const { key, licence } = await issue();
  const first = (await auth(signup(key), { origin: web })).data;
  const { id, handle } = first;
  const next = (await auth(signin())).data;
  assert.equal(next.id, id);
  assert.notEqual(next.token, first.token);
  assert.deepEqual(await auth(me(next.token)), { status: 200, data: { id, handle } });
  const wrong = await auth({ ...signin(), password: password + "x" });
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong, await auth(signin("unknown")));
  assert.deepEqual(await auth({ action: "logout", token: first.token }), { status: 200, data: { ok: true } });
  assert.equal((await auth(me(first.token))).status, 401);
  assert.equal((await auth(me(next.token))).status, 200);
  sql.prepare("UPDATE fx_astra_sessions SET expires_at=?").run(Date.now() - 10);
  assert.equal((await auth(me(next.token))).status, 401);
  const sessions = await Promise.all([auth(signin()), auth(signin(), { origin: web })]);
  assert.ok(sessions.every(x => x.status === 200));
  const size = () => sql.prepare("SELECT COUNT(*) n FROM fx_astra_sessions").get().n;
  assert.equal(size(), 2);
  assert.deepEqual(await manage("revoke", { id: licence.id }), { status: 200, data: { ok: true } });
  assert.equal(size(), 0);
  for (const s of sessions) assert.equal((await auth(me(s.data.token))).status, 401);
  assert.deepEqual(wrong, await auth(signin()));
  assert.equal((await manage("licences")).data.licences[0].status, "revoked");
});

test("An Astra-only garage never crosses into an existing InFlite account, even with its valid cookie", async t => {
  const { call, auth, issue, passkey, run } = await start(t);
  passkey();
  const { key } = await issue();
  const { id, token } = (await auth(signup(key))).data;
  const read = { action: "setup", token, owner: id };
  assert.equal((await auth({ ...read, owner: maya })).status, 401);
  assert.equal((await auth({ ...read, token: "a".repeat(64) })).status, 401);
  assert.equal((await auth({ ...read, value: null })).status, 400);
  const empty = { status: 200, data: { revision: 0, setup: null } };
  assert.deepEqual(await auth(read), empty);
  const save = { ...read, value: { setup, revision: 0 } };
  const saved = { status: 200, data: { revision: 1, setup } };
  assert.deepEqual(await call(maya, path, save), saved);
  assert.equal((await auth(save)).status, 409);
  assert.deepEqual(await auth(read), saved);
  assert.deepEqual(await call(maya, "astra-setup"), empty);
  assert.deepEqual(await call(maya, "astra-setup", save.value, { origin: web }), saved);
  assert.deepEqual(await call(alex, "astra-setup"), empty);
  await run(alex, "enable");
  const join = { op: "join", edge: 0, s: 500, dir: 1, pick: 0, speed: 9 };
  assert.equal((await call(alex, "ride-world", join)).status, 200);
  assert.equal((await call(alex, "social", { owner: alex, op: "athlete" }, { origin: web })).status, 404);
});

test("Auth limits hold across different networks or different handles", async t => {
  const { auth } = await start(t);
  for (let i = 0; i < 13; i++) {
    const response = await auth(signin(), { headers: { "CF-Connecting-IP": "192.0.2." + i } });
    assert.equal(response.status, i < 12 ? 401 : 429);
  }
  for (let i = 0; i < 37; i++) {
    const response = await auth(signup("invalid", "test_" + i));
    assert.equal(response.status, i < 36 ? 400 : 429);
  }
});

test("Newest licences can be paged without overlap or exposing stored secrets", async t => {
  const { env, passkey, manage } = await start(t);
  passkey();
  for (let i = 0; i < 102; i++) await issueAstra(env);
  const first = await listAstra(env, null);
  assert.equal(first.licences.length, 100);
  assert.equal(first.more, true);
  const second = await manage("licences", undefined, { query: "?before=" + first.licences.at(-1).id });
  assert.equal(second.data.more, false);
  assert.equal(second.data.licences.length, 2);
  assert.equal(new Set([...first.licences, ...second.data.licences].map(row => row.id)).size, 102);
});

test("Licence checks are rate limited, reveal no details and never reserve a key", async t => {
  const { env, sql, auth } = await start(t);
  const { key } = await issueAstra(env);
  const check = key => auth({ action: "check", key });
  const ok = { status: 200, data: { available: true } };
  assert.deepEqual(await check(key), ok);
  assert.deepEqual(await check(key.replaceAll("-", " ").toLowerCase()), ok);
  assert.equal(sql.prepare("SELECT claimed_at FROM fx_astra_licences").get().claimed_at, null);
  const unknown = await check("ASTRA-" + "1".repeat(32));
  assert.equal(unknown.status, 400);
  assert.deepEqual(await check(null), unknown);
  assert.equal((await auth({ action: "check", key, handle: "maya" })).status, 400);
  assert.equal((await auth(signup(key))).status, 200);
  assert.deepEqual(await check(key), unknown);
  const spare = await issueAstra(env);
  await revokeAstra(env, spare.licence.id);
  assert.deepEqual(await check(spare.key), unknown);
  const opts = { headers: { "CF-Connecting-IP": "192.0.2.19" } };
  for (let i = 0; i < 37; i++) assert.equal((await auth({ action: "check", key }, opts)).status, i < 36 ? 400 : 429);
  await assert.rejects(astraAccount(env, null, "192.0.2.5"), { status: 400 });
});

test("Recovery has one winner, rotates the code, signs out all earlier devices and leaves other riders alone", async t => {
  const { env, sql, auth } = await start(t);
  const first = (await auth(signup((await issueAstra(env)).key))).data;
  const other = (await auth(signup((await issueAstra(env)).key, "alex"))).data;
  const second = (await auth(signin(), { origin: web })).data;
  assert.match(first.recoveryCode, recoveryFormat);
  assert.deepEqual(Object.keys(second).sort(), ["handle", "id", "token"]);
  const snapshot = () => JSON.stringify(["fx_astra_licences", "fx_astra_recovery", "fx_astra_riders",
    "fx_astra_sessions", "pg_limits", "pg_admin_log"].map(name => sql.prepare("SELECT * FROM " + name).all()));
  const secret = first.recoveryCode.slice(8).replaceAll("-", "");
  assert.ok(!snapshot().includes(secret) && !snapshot().includes(secret.toLowerCase()));
  const denied = await auth(recover(first.recoveryCode, "alex"));
  assert.equal(denied.status, 400);
  assert.deepEqual(await auth(recover(first.recoveryCode, "unknown")), denied);
  assert.deepEqual(await auth(recover(first.recoveryCode.replace("-R-", "-"))), denied);
  assert.equal((await auth(me(first.token))).status, 200);
  const input = recover(first.recoveryCode.replaceAll("-", " ").toLowerCase());
  const attempts = await Promise.all([auth(input), auth(input, { origin: web })]);
  assert.deepEqual(attempts.map(x => x.status).sort(), [200, 400]);
  const next = attempts.find(x => x.status === 200).data;
  assert.equal(next.id, first.id);
  assert.match(next.recoveryCode, recoveryFormat);
  assert.notEqual(next.recoveryCode, first.recoveryCode);
  assert.deepEqual(await auth(input), denied);
  assert.equal((await auth(signin())).status, 401);
  for (const { token } of [first, second]) assert.equal((await auth(me(token))).status, 401);
  for (const { token } of [next, other]) assert.equal((await auth(me(token))).status, 200);
  assert.equal((await auth({ ...signin(), password: input.password })).status, 200);
  assert.equal((await auth(recover(next.recoveryCode))).status, 200);
});

test("Pre-existing accounts can issue a first code, rotate it without ending rides, and cannot recover after revocation", async t => {
  const { env, sql, auth } = await start(t);
  const { key, licence } = await issueAstra(env);
  const { token } = (await auth(signup(key))).data;
  // Model an existing 10.2.0 database before the new table and fingerprint.
  sql.exec("DROP TABLE fx_astra_recovery; DELETE FROM fx_meta WHERE k='schema_astra_licences'");
  env.DB = { ...env.DB };
  const original = sql.prepare("SELECT * FROM fx_astra_riders").get();
  assert.equal((await auth({ ...renew(token), password: password + "x" })).status, 400);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fx_astra_recovery").get().n, 0);
  const first = await auth(renew(token));
  assert.equal(first.status, 200);
  assert.deepEqual(Object.keys(first.data), ["recoveryCode"]);
  assert.match(first.data.recoveryCode, recoveryFormat);
  const next = await auth(renew(token));
  assert.notEqual(first.data.recoveryCode, next.data.recoveryCode);
  assert.equal((await auth(recover(first.data.recoveryCode))).status, 400);
  assert.equal((await auth(me(token))).status, 200);
  assert.deepEqual(sql.prepare("SELECT * FROM fx_astra_riders").get(), original);
  await revokeAstra(env, licence.id);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fx_astra_recovery").get().n, 0);
  assert.equal((await auth(renew(token))).status, 401);
  assert.equal((await auth(recover(next.data.recoveryCode))).status, 400);
});

test("A failed session creation rolls back the licence, password, recovery code and device changes", async t => {
  const { env, auth, sql } = await start(t);
  const { key } = await issueAstra(env);
  const fail = () => sql.exec("CREATE TRIGGER fail_session BEFORE INSERT ON fx_astra_sessions BEGIN SELECT RAISE(ABORT,'test unavailable'); END");
  fail();
  await assert.rejects(astraAccount(env, signup(key), "test"), /test unavailable/);
  sql.exec("DROP TRIGGER fail_session");
  const { token, recoveryCode } = (await auth(signup(key))).data;
  fail();
  await assert.rejects(astraAccount(env, recover(recoveryCode), "test"), /test unavailable/);
  sql.exec("DROP TRIGGER fail_session");
  assert.equal((await auth(me(token))).status, 200);
  assert.equal((await auth(signin())).status, 200);
  assert.equal((await auth(recover(recoveryCode))).status, 200);
});

test("A reset between password verification and session insertion blocks a delayed old sign-in", async t => {
  const { env, auth, sql } = await start(t);
  const { recoveryCode } = (await auth(signup((await issueAstra(env)).key))).data;
  const batch = env.DB.batch;
  env.DB.batch = async statements => {
    env.DB.batch = batch;
    assert.equal((await auth(recover(recoveryCode))).status, 200);
    return batch(statements);
  };
  assert.equal((await auth(signin())).status, 401);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fx_astra_sessions").get().n, 1);
});

test("A delayed renewal cannot overwrite another renewal or survive a logout", async t => {
  const { env, auth } = await start(t);
  const { token } = (await auth(signup((await issueAstra(env)).key))).data;
  const prepare = env.DB.prepare;
  const beforeWrite = action => {
    env.DB.prepare = query => {
      const stmt = prepare(query);
      if (!query.startsWith("INSERT INTO fx_astra_recovery")) return stmt;
      env.DB.prepare = prepare;
      return { bind: (...args) => ({ run: async () => { await action(); return stmt.bind(...args).run(); } }) };
    };
  };
  let winner;
  beforeWrite(async () => { winner = (await auth(renew(token))).data.recoveryCode; });
  assert.equal((await auth(renew(token))).status, 409);
  assert.match(winner, recoveryFormat);
  beforeWrite(async () => { assert.equal((await auth({ action: "logout", token })).status, 200); });
  assert.equal((await auth(renew(token))).status, 409);
  assert.equal((await auth(recover(winner))).status, 200);
});
