// Send to Strava (functions/_strava.js stravaUpload, stravaUpState; fitness/send.js stravaPill): one of yours sent as its file
// is kept, how it's going asked till Strava says which activity it made, or that it had it already; never sent where
// Strava hasn't said Fitness may, never twice, and never brought back in from Strava as a second copy. Against a real
// database (node:sqlite as D1) and Strava stood in for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./fixtures/migrations.mjs";
import { db } from "../../../functions/_pigeon.js";
import { stravaOf, stravaUpload, stravaUpState, upOf, fetchStrava, hookEvent, forget } from "../../../functions/_strava.js";
import { pillOf, sendable } from "../../../fitness/send.js";

function world() {
  const s = migrate(new DatabaseSync(":memory:"));
  const st = (sql, args = []) => ({ sql, bind: (...a) => st(sql, a), first: async () => s.prepare(sql).get(...args) ?? null, all: async () => ({ results: s.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(s.prepare(sql).run(...args).changes) } }), now: () => (/^\s*SELECT|\bRETURNING\b/i.test(sql) ? { results: s.prepare(sql).all(...args) } : { meta: { changes: Number(s.prepare(sql).run(...args).changes) } }) });
  const files = new Map([["fitness/sue/a1734600000000", new Uint8Array([31, 139, 8, 0, 1, 2, 3])]]);
  const env = { DB: { prepare: (q) => st(q), batch: async (l) => l.map((x) => x.now()) }, STRAVA_API: "http://strava.test", STRAVA_CLIENT_ID: "1", STRAVA_CLIENT_SECRET: "s",
    BIO_R2: { get: async (k) => (files.has(k) ? { body: files.get(k), arrayBuffer: async () => files.get(k).buffer } : null), put: async (k, v) => files.set(k, v), delete: async () => {} } };
  return { s, env, files };
}
async function connected(w, { canUp = 1 } = {}) {
  const now = Date.now();
  await db(w.env); await stravaOf(w.env, "nobody");   // (the tables made)
  w.s.prepare("INSERT INTO fx_strava (user_id, athlete, access, refresh, exp, since, seen, last, due, ok, added, can_up) VALUES ('sue', 7, 'tok', 'ref', ?, ?, '[]', NULL, 0, 1, ?, ?)").run(now + 3600e3, now - 7 * 86400e3, now, canUp);
  w.s.prepare("INSERT INTO fx_acts (user_id, id, start, sport, indoor, name, device, file, type, size, sum, added, gz) VALUES ('sue', 'a1734600000000', 1734600000000, 'ride', 1, 'Astra · Col du Test', 'InFlite · Astra', NULL, 'fit', 7, NULL, ?, 1)").run(now);
}
// Strava stood in for: what's asked of it, and what it says to each
async function withStrava(say, run) {
  const asked = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (u, init = {}) => {
    const url = new URL(String(u)), form = init.body instanceof FormData ? init.body : null;
    asked.push({ method: init.method || "GET", path: url.pathname, form, auth: init.headers?.Authorization });
    return say(url, form) || new Response("{}", { status: 404 });
  };
  try { return { asked, out: await run() }; } finally { globalThis.fetch = realFetch; }
}

test("a ride sent as its file is kept, gzipped FIT, with its name, the mark it's sent with, and as indoors", async () => {
  const w = world(); await connected(w);
  const { asked, out } = await withStrava((url) => url.pathname === "/api/v3/uploads" && Response.json({ id: 111, id_str: "111", status: "Your activity is still being processed.", error: null, activity_id: null }, { status: 201 }),
    () => stravaUpload(w.env, "sue", "a1734600000000"));
  assert.deepEqual(out, { state: "sending" });
  assert.equal(asked.length, 1);
  const [{ method, form, auth }] = asked;
  assert.equal(method, "POST");
  assert.equal(auth, "Bearer tok");
  assert.equal(form.get("data_type"), "fit.gz");
  assert.equal(form.get("name"), "Astra · Col du Test");
  assert.equal(form.get("external_id"), "inflite-a1734600000000");
  assert.equal(form.get("trainer"), "1");
  assert.deepEqual([...new Uint8Array(await form.get("file").arrayBuffer())], [...w.files.get("fitness/sue/a1734600000000")], "the file as it's kept");

  // (how it's going: Strava asked while it's working, then which activity it made; asked no more after)
  w.s.prepare("UPDATE fx_strava_up SET checked = 0").run();
  const done = await withStrava((url) => url.pathname === "/api/v3/uploads/111" && Response.json({ id: 111, status: "Your activity is ready.", error: null, activity_id: 9876543210 }),
    () => stravaUpState(w.env, "sue", "a1734600000000"));
  assert.deepEqual(done.out, { state: "done", strava: "9876543210" });
  const again = await withStrava(() => null, async () => [await stravaUpState(w.env, "sue", "a1734600000000"), await stravaUpload(w.env, "sue", "a1734600000000")]);
  assert.deepEqual(again.out, [{ state: "done", strava: "9876543210" }, { state: "done", strava: "9876543210" }]);
  assert.equal(again.asked.length, 0, "sent once: neither looked at nor sent again");
});

test("one Strava had already: said so, with which it is; one it couldn't read: said why, and can be sent again", async () => {
  const w = world(); await connected(w);
  const dup = await withStrava((url) => url.pathname === "/api/v3/uploads" && Response.json({ id: 112, status: "There was an error processing your activity.",
    error: "a1734600000000.fit.gz duplicate of <a href='/activities/555' target='_blank'>activity 555</a>", activity_id: null }, { status: 201 }), () => stravaUpload(w.env, "sue", "a1734600000000"));
  assert.deepEqual(dup.out, { state: "dup", strava: "555" });
  w.s.prepare("DELETE FROM fx_strava_up").run();
  const bad = await withStrava((url) => url.pathname === "/api/v3/uploads" && Response.json({ id: 113, status: "There was an error processing your activity.", error: "a1734600000000.fit.gz: Error parsing file.", activity_id: null }, { status: 201 }),
    () => stravaUpload(w.env, "sue", "a1734600000000"));
  assert.deepEqual(bad.out, { state: "failed", said: "Error parsing file." });
  const retry = await withStrava((url) => url.pathname === "/api/v3/uploads" && Response.json({ id: 114, status: "Your activity is still being processed.", error: null, activity_id: null }, { status: 201 }),
    () => stravaUpload(w.env, "sue", "a1734600000000"));
  assert.equal(retry.asked.length, 1, "failed: sent again as asked");
  assert.deepEqual(retry.out, { state: "sending" });
});

test("not sent where Strava hasn't said Fitness may: connected before it asked, or the box unticked", async () => {
  const w = world(); await connected(w, { canUp: 0 });
  assert.equal((await stravaOf(w.env, "sue")).up, false);
  const before = await withStrava(() => null, async () => [await stravaUpState(w.env, "sue", "a1734600000000"), await stravaUpload(w.env, "sue", "a1734600000000")]);
  assert.deepEqual(before.out, [{ state: "allow" }, { state: "allow" }]);
  assert.equal(before.asked.length, 0, "Strava not asked");
  // (Strava switching Fitness's app off: no fault of the athlete's, so not told to connect again, and still allowed)
  w.s.prepare("UPDATE fx_strava SET can_up = 1").run();
  await assert.rejects(withStrava((url) => url.pathname === "/api/v3/uploads" && Response.json({ message: "Forbidden", errors: [{ resource: "Application", field: "Status", code: "Inactive" }] }, { status: 403 }),
    () => stravaUpload(w.env, "sue", "a1734600000000")), { status: 503, message: /switched off Fitness/ });
  assert.equal(w.s.prepare("SELECT can_up FROM fx_strava WHERE user_id = 'sue'").get().can_up, 1);
  assert.equal(w.s.prepare("SELECT COUNT(*) AS n FROM fx_strava_up WHERE user_id = 'sue'").get().n, 0, "nothing kept as sent");
  // (Strava refuses the token: told to connect again, and not tried again till then)
  const refused = await withStrava((url) => url.pathname === "/api/v3/uploads" && Response.json({ message: "Authorization Error", errors: [{ field: "activity:write", code: "missing" }] }, { status: 401 }),
    () => stravaUpload(w.env, "sue", "a1734600000000"));
  assert.deepEqual(refused.out, { state: "allow", said: "Authorization Error: activity:write missing" }, "with Strava's words for why");
  assert.equal(w.s.prepare("SELECT can_up FROM fx_strava WHERE user_id = 'sue'").get().can_up, 0);
  // (not connected at all, and not one of yours)
  assert.deepEqual(await stravaUpState(w.env, "tom", "a1"), { state: "off" });
  w.s.prepare("UPDATE fx_strava SET can_up = 1").run();
  await assert.rejects(stravaUpload(w.env, "sue", "a999"), { status: 404 });
  await assert.rejects(stravaUpload(w.env, "sue", "s123"), { status: 400 });
});

test("what Fitness sent isn't brought back in from Strava as a second copy; deleted on Strava, it can be sent again; disconnected, forgotten", async () => {
  const w = world(); await connected(w);
  w.s.prepare("INSERT INTO fx_strava_up (user_id, act, up, strava, state, at) VALUES ('sue', 'a1734600000000', '111', '9876543210', 'done', ?)").run(Date.now());
  const start = new Date(Date.now() - 3600e3).toISOString();
  const list = [{ id: 9876543210, name: "Astra · Col du Test", sport_type: "VirtualRide", start_date: start },
    { id: 9876543211, name: "Sent, not heard back yet", sport_type: "VirtualRide", start_date: start, external_id: "inflite-a1734600000001" },
    { id: 777, name: "Ridden outside", sport_type: "Ride", start_date: start }];
  const streams = { time: { data: Array.from({ length: 60 }, (_, i) => i) }, distance: { data: Array.from({ length: 60 }, (_, i) => i * 5) } };
  await withStrava((url) => (url.pathname === "/api/v3/athlete/activities" ? Response.json(list) : /^\/api\/v3\/activities\/\d+\/streams$/.test(url.pathname) ? Response.json(streams) : null),
    () => fetchStrava(w.env, "sue", { force: true }));
  assert.deepEqual(w.s.prepare("SELECT id FROM fx_strava_new WHERE user_id = 'sue'").all().map((r) => r.id), ["777"]);

  w.s.prepare("INSERT INTO fx_meta (k, v) VALUES ('strava_hook', '99')").run();
  await hookEvent(w.env, { subscription_id: 99, owner_id: 7, object_type: "activity", object_id: 9876543210, aspect_type: "delete" });
  assert.deepEqual(await stravaUpState(w.env, "sue", "a1734600000000"), { state: "none" });

  w.s.prepare("INSERT INTO fx_strava_up (user_id, act, up, strava, state, at) VALUES ('sue', 'a1', '1', '1', 'done', 0)").run();
  await forget(w.env, "sue");
  assert.equal(w.s.prepare("SELECT COUNT(*) AS n FROM fx_strava_up").get().n, 0);
});

test("Strava's upload, as it says it", () => {
  assert.deepEqual(upOf({ activity_id: 42 }), { state: "done", strava: "42" });
  assert.deepEqual(upOf({ status: "Your activity is still being processed.", error: null }), { state: "sending" });
  assert.deepEqual(upOf({ status: "The created activity has been deleted." }), { state: "gone" });
  assert.deepEqual(upOf({ error: "x.gpx duplicate of activity 12345" }), { state: "dup", strava: "12345" });
  assert.equal(upOf({ error: "<b>Bad</b>\u0000 file" }).said, "Bad file", "Strava's words, as plain text");
});

test("the ride's pill: what it says for each state, and on which rides", () => {
  assert.deepEqual(pillOf("done", "42"), { label: "View on Strava", href: "https://www.strava.com/activities/42" });
  assert.deepEqual(pillOf("dup", "42").href, "https://www.strava.com/activities/42");
  assert.equal(pillOf("done", "javascript:x"), null, "only a Strava activity's own address");
  assert.deepEqual(pillOf("sending"), { label: "Sending to Strava…", busy: true });
  for (const s of ["none", "off", "allow"]) assert.equal(pillOf(s).label, "Send to Strava");
  assert.equal(pillOf("failed").label, "Send to Strava Again");
  const on = { on: true, ready: true };
  assert.ok(sendable({ id: "a1" }, on));
  assert.ok(sendable({ id: "g123" }, { on: false, ready: true }), "not connected yet: offered, to connect");
  assert.ok(!sendable({ id: "s123" }, on), "from Strava already");
  assert.ok(!sendable({ id: "a1", sample: true }, on), "an example");
  assert.ok(!sendable({ id: "a1" }, { on: false, ready: false }), "Strava not set up here");
});
