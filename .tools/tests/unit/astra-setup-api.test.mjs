import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/fitness-social.mjs";
import { IFL, roofSkip } from "./fixtures/roof.mjs";
import { issueSession, hex, sha256 } from "../../../functions/_pigeon.js";
import { dropFitness } from "../../../functions/_fitness.js";
import { astraSetup, saveAstraSetup } from "../../../functions/_astra-setup.js";
import { onRequest } from "../../../functions/api/fitness/[[path]].js";
import { onRequest as account } from "../../../functions/api/account/[[path]].js";
import { garageData } from "../../../fitness/astra-garage.js";
import { kitSizes, partChoices, clearance, bikeParts } from "../../../fitness/alpine-course.js";
import { pressures } from "../../../fitness/astra-identity.js";

const site = "http://fitness.localhost", endpoint = site + "/api/fitness/astra-setup";
const rider = "maya-internal", other = "alex-internal";
const base = { kit: [6, 2, 3, 1, 0, 1, 0, 1], style: { number: 86, face: 1, primary: "#Ab1900" }, psi: 60 };
const setup = { ...garageData({ ...base, parts: { stem: 120 }, slots: [null, base, { ...base, parts: { width: 30 } }] }),
  bike: 8.5, position: "hoods" };
const empty = { revision: 0, setup: null };

async function start(t) {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  const cookies = {};
  for (const owner of [rider, other]) {
    const session = await issueSession(env, owner, new Request(endpoint));
    const token = owner.padEnd(43, "a");
    sql.prepare("UPDATE pg_sessions SET site_hash=? WHERE hash=?").run(hex(await sha256(token)), hex(await sha256(session)));
    cookies[owner] = "account=" + token;
  }
  async function api(payload, { user = rider, owner = user, origin = payload ? site : null, extra = {}, method = payload ? "POST" : "GET" } = {}) {
    const request = new Request(endpoint, { method, headers: {
      ...(user && { Cookie: cookies[user] }), ...(owner && { "X-Inflite-Route-Owner": owner }),
      ...(origin && { Origin: origin }), "Content-Type": "application/json; charset=utf-8", ...extra,
    }, body: typeof payload === "string" ? payload : JSON.stringify(payload) });
    const response = await onRequest({ env, request, params: { path: ["astra-setup"] }, waitUntil() {} });
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.equal(response.headers.get("cross-origin-resource-policy"), "same-origin");
    return { status: response.status, data: await response.json() };
  }
  return { api, sql, env, cookies };
}

test("Astra setup requires a matching account and same-origin request, including reads without an Origin", async t => {
  const { api } = await start(t);
  assert.deepEqual(await api(), { status: 200, data: empty });
  const payload = { revision: 0, setup };
  assert.deepEqual(await api(payload), { status: 200, data: { revision: 1, setup } });
  for (const body of [undefined, payload]) {
    for (const options of [{ user: null, owner: rider }, { owner: null }, { user: other, owner: rider }]) {
      const response = await api(body, options);
      assert.equal(response.status, 401);
      assert.equal(response.data.setup, undefined);
    }
    assert.equal((await api(body, { origin: "http://elsewhere.localhost" })).status, 403);
    assert.equal((await api(body, { extra: { "Sec-Fetch-Site": "same-site" } })).status, 403);
  }
  assert.equal((await api(payload, { origin: null })).status, 403);
  assert.equal((await api(payload, { extra: { "Content-Type": "text/plain" } })).status, 415);
  assert.equal((await api(undefined, { method: "DELETE" })).status, 404);
  assert.deepEqual((await api(undefined, { user: other })).data, empty);
  assert.deepEqual((await api()).data, { revision: 1, setup });
});

test("Two devices cannot overwrite a more recent save or resurrect a cleared setup", async t => {
  const { api, sql } = await start(t);
  for (const revision of [0, 1]) {
    const responses = await Promise.all(["tops", "drops"].map(position => api({ revision, setup: { ...setup, position } })));
    const [saved, stale] = responses.sort((a, b) => a.status - b.status);
    assert.equal(saved.status, 200);
    assert.equal(stale.status, 409);
    assert.equal(saved.data.revision, revision + 1);
    assert.deepEqual(stale.data.setup, saved.data.setup);
    assert.equal(stale.data.revision, saved.data.revision);
    assert.deepEqual((await api()).data, saved.data);
  }
  assert.equal((await api({ revision: 1, setup: null })).status, 409);
  assert.deepEqual(await api({ revision: 2, setup: null }), { status: 200, data: { revision: 3, setup: null } });
  for (const revision of [0, 2]) {
    const result = await api({ revision, setup });
    assert.equal(result.status, 409);
    assert.equal(result.data.setup, null);
    assert.equal(result.data.revision, 3);
  }
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_setup WHERE setup IS NULL").get().n, 1);
  assert.deepEqual((await api({ revision: 3, setup })).data, { revision: 4, setup });
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_state").get().n, 0);
});

test("Invalid garage data, personal details, unknown fields and oversized requests never advance a revision", async t => {
  const { api } = await start(t);
  const payload = { revision: 0, setup };
  for (const bad of [
    { weight: 70 }, { heightCm: 181 }, { equal: false }, { token: "private" }, { team: {} }, { route: [1, 2] },
    { bike: 3.99 }, { bike: 35.1 }, { bike: "9" }, { position: "aero" }, { psi: 57 }, { psi: null },
    { slots: [] }, { slots: [null, null, null, null] }, { slots: [null, { ...base, user: other }, null] },
    { slots: [base, null, { ...base, slots: [] }] }, { kit: [1] }, { kit: kitSizes }, { kit: [-1, ...base.kit.slice(1)] },
    { style: null }, { style: { build: 0 } }, { style: { number: 1000 } }, { style: { primary: "#aaa" } },
    { style: { weight: 70 } }, { style: { team: "private" } }, { parts: {} }, { parts: null },
    { parts: { ...setup.parts, width: 42 } }, { parts: { ...setup.parts, large: 44 } },
    { parts: { ...setup.parts, owner: other } }, { parts: { ...setup.parts, ring: "38" } },
  ]) assert.equal((await api({ revision: 0, setup: { ...setup, ...bad } })).status, 400, JSON.stringify(bad));
  for (const bad of ["{", [], {}, { revision: 0 }, { setup }, { ...payload, owner: rider }, ...[-1, .5, "0", null, Number.MAX_SAFE_INTEGER].map(revision => ({ revision, setup }))]) {
    assert.equal((await api(bad)).status, 400);
  }
  assert.equal((await api(JSON.stringify(payload).padEnd(8193))).status, 413);
  assert.deepEqual((await api()).data, empty);
  assert.deepEqual((await api(JSON.stringify(payload).padEnd(8192))).data, { revision: 1, setup });
});

test("The backend accepts the garage's complete palette, legal cassette pairs and frame clearances", async t => {
  const { env } = await start(t);
  let revision = 0;
  async function save(state) {
    const result = await saveAstraSetup(env, rider, { revision, setup: state });
    assert.deepEqual(result, { revision: ++revision, setup: state });
  }
  const style = { build: 2, stature: 1, face: 2, ageLook: 2, beard: 2, glasses: 1, hair: 2, hairTint: 1,
    finish: 2, bars: 1, geometry: 2, saddle: 2, number: 999, primary: "#123456", secondary: "#87342f",
    framePaint: "#000000", helmetPaint: "#FFFFFF" };
  const kit = kitSizes.map(n => n - 1);
  await save({ ...garageData({ kit, style, slots: Array(3).fill({ kit, style }) }), bike: 4, position: "tops" });
  for (const [i, limit] of kitSizes.entries()) {
    await assert.rejects(save({ ...setup, kit: kit.with(i, limit) }), { status: 400 });
  }
  for (const frame of Array.from({ length: kitSizes[3] }, (_, n) => n)) {
    for (const width of partChoices.width) {
      const state = { ...setup, kit: kit.with(3, frame), parts: { ...bikeParts(null, frame), width } };
      if (width <= clearance(frame)) await save(state);
      else await assert.rejects(save(state), { status: 400 });
    }
  }
  for (const [key, options] of Object.entries(partChoices)) {
    if (key === "width") continue;
    for (const value of options) {
      const parts = key === "cassettes" ? { large: value[0], small: value.at(-1) } : { [key]: value };
      await save({ ...setup, ...garageData({ ...base, parts }), bike: 35 });
    }
  }
  for (const psi of [0, ...pressures]) await save({ ...setup, psi });
  assert.deepEqual(await astraSetup(env, rider), { revision, setup: { ...setup, psi: pressures.at(-1) } });
});

test("Account export and deletion apply only to the requested rider's setup", async t => {
  const { api, env, sql, cookies } = await start(t);
  await api({ revision: 0, setup });
  await api({ revision: 0, setup: { ...setup, position: "drops" } }, { user: other });
  const origin = "http://account.localhost";
  env.ACCOUNT_HOST = "account.localhost";
  const tasks = [];
  const post = async (path, body) => {
    const response = await account({ env, params: { path: path.split("/") }, waitUntil: promise => tasks.push(promise),
      request: new Request(origin + "/api/account/" + path, { method: "POST", headers: {
        Cookie: cookies[rider], Origin: origin, "Content-Type": "application/json", "X-Inflite-Owner": rider,
      }, body: JSON.stringify(body) }) });
    const data = await response.json();
    assert.equal(response.status, 200, data.error);
    return data;
  };
  const ticket = await post("security/confirmation", { action: "account-export", target: rider });
  const copy = await post("export", { securityTicket: ticket.token });
  assert.deepEqual(copy.fitness.astraSetup, { revision: 1, setup });
  await Promise.all(tasks);
  await dropFitness(env, rider);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_setup WHERE user_id=?").get(rider).n, 0);
  assert.equal((await astraSetup(env, other)).setup.position, "drops");
  sql.prepare("DELETE FROM pg_users WHERE id=?").run(other);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM fx_astra_setup").get().n, 0);
});

test("The InFlite hub passes the captured owner, JSON and revision to the private Fitness endpoint", { skip: roofSkip }, async t => {
  const { hub } = await import(new URL("today/src/hub.js", IFL));
  const { env, cookies } = await start(t);
  const origin = "https://inflite.ai", fitness = "https://fitness.inflite.ai";
  env.FITNESS_HOST = new URL(fitness).hostname;
  t.mock.method(globalThis, "fetch", () => assert.fail("Hub fixture requires only an in-process service binding"));
  const upstream = [];
  const service = { HUB_KEY: "fixture-hub", FITNESS_ORIGIN: fitness, APPS: { fetch(request) {
    upstream.push({ url: request.url, cookie: request.headers.get("Cookie") });
    return onRequest({ env, request, params: { path: ["astra-setup"] }, waitUntil() {} });
  } } };
  const call = async (body, owner = rider) => {
    const request = new Request(origin + "/api/fitness/astra-setup", {
      method: body ? "POST" : "GET", body: JSON.stringify(body),
      headers: {
        Cookie: "unrelated=fixture; __Secure-" + cookies[rider], "Sec-Fetch-Site": "same-origin",
        "X-Inflite-Route-Owner": owner, ...(body && { Origin: origin, "Content-Type": "application/json" }),
      },
    });
    const response = await hub(request, service, {});
    assert.match(response.headers.get("cache-control"), /no-store/);
    return { status: response.status, data: await response.json() };
  };
  assert.deepEqual(await call(), { status: 200, data: empty });
  const write = { revision: 0, setup };
  assert.deepEqual(await call(write), { status: 200, data: { revision: 1, setup } });
  assert.equal((await call(write)).status, 409);
  assert.equal((await call(undefined, other)).status, 401);
  assert.deepEqual((await call()).data, { revision: 1, setup });
  assert.equal(upstream.length, 5);
  for (const entry of upstream) {
    assert.equal(entry.url, fitness + "/api/fitness/astra-setup");
    assert.equal(entry.cookie, "__Secure-" + cookies[rider]);
  }
});

test("Malformed stored values and pending account deletion never return private setup fields", async t => {
  const { api, sql } = await start(t);
  await api({ revision: 0, setup });
  for (const value of ["{", JSON.stringify({ ...setup, weight: 71 })]) {
    sql.prepare("UPDATE fx_astra_setup SET setup=? WHERE user_id=?").run(value, rider);
    const response = await api();
    assert.equal(response.status, 503);
    assert.deepEqual(Object.keys(response.data), ["error"]);
  }
  sql.prepare("UPDATE pg_users SET delete_at=? WHERE id=?").run(Date.now() + 60000, rider);
  assert.equal((await api()).status, 401);
  assert.equal((await api({ revision: 1, setup: null })).status, 401);
  assert.equal(sql.prepare("SELECT revision FROM fx_astra_setup WHERE user_id=?").get(rider).revision, 1);
});
