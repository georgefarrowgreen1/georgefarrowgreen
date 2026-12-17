// Synthetic projected tracks only. No real locations or external requests.
import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/fitness-social.mjs";
import { issueSession, hex, sha256 } from "../../../functions/_pigeon.js";
import { dropFitness } from "../../../functions/_fitness.js";
import { astraAccount, hashAstraSession, issueAstra } from "../../../functions/_astra-licence.js";
import { astraRoad, maxRoadBytes } from "../../../functions/_astra-road.js";
import { onRequest as fitness } from "../../../functions/api/fitness/[[path]].js";
import { onRequest as account } from "../../../functions/api/account/[[path]].js";
import { roadCopy, restoreRoad } from "../../../fitness/astra-garage.js";

const road = { line: [[0,2,0],[3.12,3.98,-1.5],[7.123456789,5.00001,-2]], flat: false, surface: "Gravel" };
const empty = { revision: 0, road: null }, save = { revision: 0, road }, saved = { revision: 1, road };
const maya = "maya-internal", alex = "alex-internal";
const site = "https://fitness.inflite.ai", web = "https://astra.inflite.ai";

async function start(t) {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  env.FITNESS_HOST = "fitness.inflite.ai";
  const cookies = {};
  for (const owner of [maya, alex]) {
    const session = await issueSession(env, owner, new Request(site + "/api/fitness/me"));
    const token = owner.padEnd(43, "a");
    sql.prepare("UPDATE pg_sessions SET site_hash=? WHERE hash=?").run(hex(await sha256(token)), hex(await sha256(session)));
    cookies[owner] = "__Secure-account=" + token;
  }
  async function api(payload, { origin = site, user = maya, owner = user, headers = {} } = {}) {
    const method = payload === undefined ? "GET" : "POST";
    const request = new Request(origin + "/api/fitness/astra-road", {
      method, headers: { ...(user && { Cookie: cookies[user] }), ...(owner && { "X-Inflite-Route-Owner": owner }),
        ...(method === "POST" && { Origin: origin, "Content-Type": "application/json" }), ...headers },
      body: typeof payload === "string" ? payload : JSON.stringify(payload),
    });
    const response = await fitness({ env, request, params: { path: ["astra-road"] } });
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
    return { status: response.status, data: await response.json() };
  }
  return { env, sql, api, cookies };
}

test("A private road requires the matching owner, same origin and valid projected-only geometry", async t => {
  const { api } = await start(t);
  assert.deepEqual((await api()).data, empty);
  for (const payload of [undefined, save]) {
    for (const options of [{ owner: null }, { owner: alex }, { user: null }]) assert.equal((await api(payload, options)).status, 401);
    for (const headers of [{ Origin: web }, { "Sec-Fetch-Site": "cross-site" }]) assert.equal((await api(payload, { headers })).status, 403);
  }
  for (const invalid of [{ name: "private" }, { time: 42 }, { place: [1,2] }, { surface: "Other" }, { flat: 0 },
    { line: [[1,0,2],[3,4,5]] }, { line: [[0,0,0],[3,1,7,123]] }, { line: [[0,0,0],[0,10001,0]] },
    { line: [[0,0,0],[501001,0,1]] }, { line: [[0,0,0]] }])
    assert.equal((await api({ revision: 0, road: { ...road, ...invalid } })).status, 400);
  for (const payload of [{ ...save, setup: {} }, { revision: -1, road }, { revision: 0 }, { revision: Number.MAX_SAFE_INTEGER, road }])
    assert.equal((await api(payload)).status, 400);
  assert.equal((await api(save, { headers: { "Content-Type": "text/plain" } })).status, 415);
  assert.equal((await api(JSON.stringify(save).padEnd(maxRoadBytes + 1))).status, 413);
  assert.deepEqual((await api()).data, empty);
});

test("Concurrent saves, clear tombstones, private account export and deletion are isolated by rider", async t => {
  const { env, sql, api, cookies } = await start(t);
  const results = await Promise.all([api(save), api(save, { origin: web })]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.deepEqual((await api()).data, saved);
  assert.deepEqual((await api(undefined, { user: alex })).data, empty);
  const other = { ...road, surface: "Asphalt" };
  await api({ revision: 0, road: other }, { user: alex });
  const tasks = [], origin = "https://account.inflite.ai";
  async function post(path, body) {
    const request = new Request(origin + "/api/account/" + path, { method: "POST", headers: {
      Cookie: cookies[maya], Origin: origin, "Content-Type": "application/json", "X-Inflite-Owner": maya,
    }, body: JSON.stringify(body) });
    const result = await account({ env, request, params: { path: path.split("/") }, waitUntil: p => tasks.push(p) });
    assert.equal(result.status, 200);
    return result.json();
  }
  const ticket = await post("security/confirmation", { action: "account-export", target: maya });
  const copy = await post("export", { securityTicket: ticket.token });
  await Promise.all(tasks);
  assert.deepEqual(copy.fitness.astraRoad, saved);
  assert.deepEqual((await api({ revision: 1, road: null })).data, { revision: 2, road: null });
  assert.equal((await api(save)).status, 409);
  assert.equal(sql.prepare("SELECT road FROM fx_astra_road WHERE user_id=?").get(maya).road, null);
  await dropFitness(env, maya);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_road WHERE user_id=?").get(maya).n, 0);
  assert.deepEqual((await api(undefined, { user: alex })).data.road, other);
});

test("Astra-only roads do not cross over to InFlite or outlive sign-out", async t => {
  const { env, api, sql } = await start(t);
  const { key } = await issueAstra(env);
  const { id, token } = await astraAccount(env, { action: "signup", handle: "maya", password: "fixture road only", key }, "test");
  const request = { token, owner: id }, app = { origin: web, user: null };
  assert.deepEqual((await api(request, app)).data, empty);
  assert.equal((await api({ ...request, owner: maya, value: save }, app)).status, 401);
  assert.equal((await api({ ...request, value: save })).status, 401);
  assert.deepEqual((await api({ ...request, value: save }, app)).data, saved);
  assert.equal((await api({ ...request, value: save }, app)).status, 409);
  assert.deepEqual((await api(request, app)).data, saved);
  assert.deepEqual((await api()).data, empty);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_road").get().n, 0);
  await astraAccount(env, { action: "logout", token }, "test");
  assert.equal((await api(request, app)).status, 401);
  await assert.rejects(astraRoad(env, id, { revision: 1, road: null }, await hashAstraSession(token)), { status: 401 });
});

test("Maximum projected course round-trips below D1's row limit with the original group course hash", async t => {
  const { api, sql } = await start(t);
  const sample = x => Math.round(100 * x) / 100;
  const line = Array.from({ length: 100102 }, (_, i) => [i * 4.5, sample(250 + 90 * Math.sin(i / 50)), sample(2000 * Math.sin(i / 2500))]);
  const source = roadCopy({ ...road, line, name: "Synthetic private road", place: [1,2] });
  assert.equal((await api({ revision: 0, road: source })).status, 200);
  assert.ok(sql.prepare("SELECT length(road) bytes FROM fx_astra_road").get().bytes < 2 * 1024 * 1024);
  const restored = (await api()).data.road;
  assert.equal((await restoreRoad(restored)).code, (await restoreRoad(source)).code);
  sql.exec("UPDATE fx_astra_road SET road=x'01'");
  assert.equal((await api()).status, 503);
});
