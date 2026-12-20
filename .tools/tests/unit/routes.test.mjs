// Every API route is declared (functions/_routes.js): who may ask (access), and the layer checks that before its
// handler runs. This lists each with its access (fixtures/api-routes.json: a new route, or one whose access changes,
// is a change to that list too, so it's seen), fails on one that isn't declared, and shows, for each access level, a
// request without what it needs refused as it always was.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join, relative } from "node:path";
import { accessLevels, routes, declare, specsOf } from "../../../functions/_routes.js";
import { v, problem } from "../../../functions/_validate.js";
import { HttpError } from "../../../functions/_http.js";

const FUNCTIONS = fileURLToPath(new URL("../../../functions/", import.meta.url));
const LIST = new URL("../fixtures/api-routes.json", import.meta.url);
// (routes the middleware answers itself, before the file routes: each declared all the same)
const MIDDLEWARE = { "_inflite-contact.js": ["infliteContact"] };

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : d.name.endsWith(".js") ? [join(dir, d.name)] : []));

async function inventory() {
  const out = {}, undeclared = [];
  const add = (name, key, fn) => {
    const access = fn?.spec?.access;
    if (!accessLevels().includes(access)) undeclared.push(`${name} ${key}`);
    (out[name] ||= {})[key] = access || null;
  };
  for (const file of files(join(FUNCTIONS, "api")).sort()) {
    const name = relative(FUNCTIONS, file), m = await import(pathToFileURL(file).href);
    if (/\[\[path\]\]\.js$/.test(file)) {
      if (!m.ROUTES) { undeclared.push(`${name}: no ROUTES`); continue; }
      for (const [k, fn] of Object.entries(m.ROUTES)) add(name, k, fn);
    } else for (const k of Object.keys(m).filter((k) => /^onRequest/.test(k))) add(name, k, m[k]);
  }
  for (const [file, names] of Object.entries(MIDDLEWARE)) {
    const m = await import(pathToFileURL(join(FUNCTIONS, file)).href);
    for (const k of names) add(file, k, m[k]);
  }
  return { out, undeclared };
}

test("every API route is declared, with the access it's listed with", async (t) => {
  const { out, undeclared } = await inventory();
  assert.deepEqual(undeclared, [], "each route says who may ask (functions/_routes.js)");
  if (process.env.WRITE_ROUTES) writeFileSync(LIST, JSON.stringify(out, null, 1) + "\n");
  const listed = JSON.parse(readFileSync(LIST, "utf8"));
  assert.deepEqual(out, listed, "fixtures/api-routes.json: each route and its access (WRITE_ROUTES=1 to write it again, then check the change)");
  const by = {};
  for (const [file, table] of Object.entries(out)) for (const a of Object.values(table)) ((by[file] ||= {})[a] = (by[file][a] || 0) + 1);
  for (const [file, n] of Object.entries(by)) t.diagnostic(`${file}: ${Object.entries(n).map(([a, c]) => `${a} ${c}`).join(", ")}`);
});

test("a route that doesn't say who may ask, or has no guard for it, isn't made", () => {
  assert.throws(() => declare(/** @type {any} */ ({}), async () => new Response(), {}), /Unknown access/);
  assert.throws(() => routes({})({ access: "session" }, async () => new Response()), /No guard for session/);
  assert.throws(() => routes({ session: () => ({}) })({ access: "fresh" }, async () => new Response()), /No guard for fresh/);
  assert.throws(() => routes({})({ access: "public", origin: true }, async () => new Response()), /No origin check/);
  assert.throws(() => routes({})({ access: "public", body: {} }, async () => new Response()), /No body reader/);
});

test("the layer checks in order (origin, access, the route's guard, the body, freshness) before the handler", async () => {
  const seen = [], ok = () => new Response("ok");
  const guards = {
    origin: () => seen.push("origin"), session: () => (seen.push("session"), { id: "u" }), fresh: () => seen.push("fresh"),
    read: async () => (seen.push("body"), { a: 1 }),
  };
  const r = routes(guards)({ access: "fresh", origin: true, guard: () => seen.push("guard"), body: { schema: v.object({ a: v.number() }) } },
    async ({ user, body }) => (seen.push("handler"), assert.deepEqual([user, body], [{ id: "u" }, { a: 1 }]), ok()));
  await r({ request: new Request("https://x.test/"), env: {}, waitUntil() {} });
  assert.deepEqual(seen, ["origin", "session", "guard", "body", "fresh", "handler"]);
  // (lazy: read when the handler asks, once)
  seen.length = 0;
  const lazy = routes(guards)({ access: "public", body: { lazy: true } }, async ({ readBody }) => (seen.push("handler"), await readBody(), await readBody(), ok()));
  await lazy({ request: new Request("https://x.test/"), env: {}, waitUntil() {} });
  assert.deepEqual(seen, ["handler", "body"]);
  // (a body that isn't what's declared: 400, the handler not run; optional: {} instead)
  const strict = routes({ read: async () => ({ a: "1" }) });
  await assert.rejects(strict({ access: "public", body: { schema: v.object({ a: v.number() }) } }, ok)({ request: new Request("https://x.test/"), env: {} }), (e) => e instanceof HttpError && e.status === 400 && e.message === "Bad request.");
  const opt = await strict({ access: "public", body: { optional: true, schema: v.object({ a: v.number() }) } }, async ({ body }) => Response.json(body))({ request: new Request("https://x.test/"), env: {} });
  assert.deepEqual(await opt.json(), {});
  // (fail: a module that answers refusals itself)
  const failing = routes({ server: () => { throw new HttpError(403, "No."); }, fail: (e) => Response.json({ error: e.message }, { status: e.status }) })({ access: "server" }, ok);
  assert.equal((await failing({ request: new Request("https://x.test/"), env: {} })).status, 403);
  // (own: the handler checks; the layer doesn't)
  assert.equal((await routes({})({ access: "admin", own: "its own words" }, ok)({ request: new Request("https://x.test/"), env: {} })).status, 200);
  assert.equal(specsOf({ a: routes({})({ access: "public" }, ok), b: ok }).b, null);
});

test("the validator: types, required and optional, lengths, ranges, enums, arrays, nested objects", () => {
  const S = v.object({
    name: v.string({ min: 1, max: 5 }), n: v.optional(v.number({ min: 0, max: 10, integer: true })), kind: v.oneOf(["a", "b"]),
    list: v.array(v.string(), { max: 2 }), inner: v.object({ on: v.boolean() }), maybe: v.nullable(v.string()), any: v.unknown(),
  });
  const good = { name: "abc", kind: "a", list: ["x"], inner: { on: true }, maybe: null };
  assert.equal(problem(S, good), null);
  assert.equal(problem(S, { ...good, n: 3, extra: 1 }), null, "unknown fields kept, as the handlers ignore them");
  for (const [bad, why] of [
    [{ ...good, name: "" }, /name/], [{ ...good, name: "abcdef" }, /name/], [{ ...good, name: 1 }, /name/], [{ ...good, n: 11 }, /n/],
    [{ ...good, n: 1.5 }, /n/], [{ ...good, kind: "c" }, /kind/], [{ ...good, list: ["a", "b", "c"] }, /list/], [{ ...good, list: [1] }, /list/],
    [{ ...good, inner: { on: "yes" } }, /inner/], [{ ...good, inner: undefined }, /inner/], [{ ...good, maybe: undefined }, /maybe/], [null, /./], [[], /./],
  ]) assert.match(String(problem(S, bad)), why);
  assert.match(String(problem(v.object({ a: v.unknown() }, { extra: "reject" }), { b: 1 })), /b/);
  assert.equal(problem(v.string({ pattern: /^[a-z]+$/ }), "abc"), null);
  assert.ok(problem(v.string({ pattern: /^[a-z]+$/ }), "ABC"));
});

// ---- each access level, refused as it always was: through the account's API as the site answers it
// (fixtures/identity-backend.mjs), and each other app's declared route as its dispatcher calls it
import { createIdentityBackend } from "../fixtures/identity-backend.mjs";
import { db, issueSession, hex, sha256 } from "../../../functions/_pigeon.js";
import { withSession } from "../../../functions/_account.js";
let B, seq = 0;
before(async () => { B = await createIdentityBackend(); });
after(async () => B?.close());
async function account({ authAt } = {}) {
  const id = "routes-test-" + (++seq), D = await db(B.env), now = Date.now();
  await D.prepare("INSERT INTO pg_users(id,handle,name,email,pub,salt,proof_hash,vault,swift,swift_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id, id, id, id + "@example.test", "test", "test", "test", "test", 1, now, now).run();
  const request = new Request("https://account.inflite.ai/api/account/me", { headers: { Origin: "https://account.inflite.ai" } });
  const token = await issueSession(B.env, id, request, authAt), res = await withSession(Response.json({}), request, B.env, hex(await sha256(token)), true);
  return { id, token, cookie: res.headers.get("set-cookie").split(";")[0] };
}
const req = (url, { method = "GET", headers = {}, body } = {}) => new Request(url, { method, headers: { Origin: new URL(url).origin, "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
const answer = async (r) => ({ status: r.status, value: await r.json().catch(() => null) });
const site = async (url, o) => answer(await B.dispatch(req(url, o)));
// (a declared route, called as its dispatcher calls it: its refusal, an HttpError, is what the dispatcher answers)
async function refusal(route, request, env = B.env) {
  try { await route({ request, env, waitUntil() {}, params: {} }); } catch (e) { if (e instanceof HttpError) return { status: e.status, error: e.message, field: e.field }; throw e; }
  return assert.fail("not refused");
}
const mod = (path) => import(new URL("../../../functions/" + path, import.meta.url).href);

test("session: no cookie, a cookie for no one, or Chat with no token, is refused (401)", async () => {
  const me = await site("https://account.inflite.ai/api/account/activity");
  assert.equal(me.status, 401); assert.equal(me.value.error, "Not signed in."); assert.equal(me.value.field, "session");
  const { ROUTES: fitness } = await mod("api/fitness/[[path]].js"), { ROUTES: markets } = await mod("api/markets/[[path]].js");
  assert.deepEqual(await refusal(fitness["GET rhythm2"], req("https://fitness.inflite.ai/api/fitness/rhythm2")), { status: 401, error: "Not signed in.", field: "session" });
  assert.equal((await refusal(markets["GET quotes"], req("https://finance.inflite.ai/api/markets/quotes", { headers: { Cookie: "__Secure-account=nobody" } }))).status, 401);
  const { ROUTES: chat } = await mod("api/pigeon/[[path]].js");
  assert.deepEqual(await refusal(chat["POST messages"], req("https://chat.inflite.ai/api/pigeon/messages", { method: "POST", body: {} })), { status: 401, error: "Please sign in.", field: "session" });
});

test("fresh: signed in, but not shown it's you lately, is refused (403, reauth)", async () => {
  const a = await account({ authAt: Date.now() - 3600e3 });
  const r = await site("https://account.inflite.ai/api/account/delete", { method: "POST", headers: { Cookie: a.cookie, "X-Inflite-Owner": a.id }, body: { confirm: a.id } });
  assert.equal(r.status, 403); assert.equal(r.value.error, "Confirm it’s you first."); assert.equal(r.value.field, "reauth");
  const none = await site("https://account.inflite.ai/api/account/delete", { method: "POST", body: {} });
  assert.equal(none.status, 401);
});

test("owner: signed out, or someone who isn't the site's owner, can't change the home page (403)", async () => {
  const { onRequestPut } = await mod("api/content.js"), { onRequestGet: history } = await mod("api/history.js");
  const put = (headers) => onRequestPut({ request: req("https://georgefarrowgreen.com/api/content", { method: "PUT", headers, body: { name: "x" } }), env: B.env, waitUntil() {} }).then(answer);
  assert.deepEqual(await put({}), { status: 403, value: { error: "Sign in to change this." } });
  const a = await account();
  assert.deepEqual(await put({ Cookie: a.cookie }), { status: 403, value: { error: "Only the site’s owner can change this." } });
  assert.equal((await history({ request: req("https://georgefarrowgreen.com/api/history", { headers: { Cookie: a.cookie } }), env: B.env, waitUntil() {} })).status, 403);
});

test("admin: someone signed in who isn't the site's admin is refused (403)", async () => {
  const a = await account();
  const { ROUTES: fitness } = await mod("api/fitness/[[path]].js");
  const r = await refusal(fitness["GET time-trial/model"], req("https://fitness.inflite.ai/api/fitness/time-trial/model", { headers: { Cookie: a.cookie } }));
  assert.equal(r.status, 403);
  const { ADMIN_ROUTES } = await mod("api/pigeon/[[path]].js");
  assert.ok([401, 403].includes((await refusal(ADMIN_ROUTES["GET admin/desk"], req("https://chat.inflite.ai/api/pigeon/admin/desk", { headers: { Authorization: "Bearer " + a.token } }))).status));
});

test("server and hub: a wrong key (the scheduler's, or the hub's) is refused", async () => {
  const { ROUTES: today } = await mod("api/today/[[path]].js"), { ROUTES: markets } = await mod("api/markets/[[path]].js");
  const env = { ...B.env, PIGEON_TICK_SECRET: "the-scheduler-secret" };
  for (const route of [today["POST tick"], markets["POST tick"]]) {
    assert.deepEqual(await refusal(route, req("https://inflite.ai/api/today/tick", { method: "POST", headers: { Authorization: "Bearer wrong" } }), env), { status: 401, error: "Not allowed.", field: undefined });
    assert.equal((await refusal(route, req("https://inflite.ai/api/today/tick", { method: "POST" }), B.env)).status, 404, "no secret set: not there at all");
  }
  // (the hub's key is checked by the middleware, which drops X-Hub-Ok unless it's right: functions/_middleware.js)
  const hub = await site("https://account.inflite.ai/api/inflite-contact", { method: "POST", headers: { "X-Hub-Key": "wrong", "X-Hub-Ok": "1", "X-Hub-IP": "192.0.2.1" }, body: { name: "a", email: "a@example.test", message: "hi" } });
  assert.deepEqual(hub, { status: 404, value: { error: "Not found." } });
  const { infliteContact } = await mod("_inflite-contact.js");
  assert.equal((await infliteContact({ request: req("https://account.inflite.ai/api/inflite-contact", { method: "POST", body: {} }), env: B.env, waitUntil() {} })).status, 404);
});
