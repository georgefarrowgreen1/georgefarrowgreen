import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/fitness-social.mjs";
import { exportSocialData, socialImage } from "../../../functions/_fit-social.js";
import { listRecords } from "../../../functions/_organise400.js";
import { readFileSync } from "node:fs";
import { saveRoutePlan } from "../../../functions/_fitroutes.js";
import { onRequest } from "../../../functions/api/fitness/[[path]].js";
import { issueSession, hex, sha256 } from "../../../functions/_pigeon.js";

const a = "maya-internal",
  b = "alex-internal",
  c = "leo-internal";
const post = { activity: "maya-act", title: "Morning ride", caption: "Sunny", plot: true, scope: "friends" };
const club = { name: "Norfolk Velo", place: "Holt", sport: "ride", about: "No drop", goal: 500 };
const setup = async () => {
  const x = await fixture();
  for (const id of [a, b, c]) {
    assert.equal((await x.run(id)).me, null);
    await x.run(id, "enable");
  }
  return { ...x, A: (await x.run(a)).me.id, B: (await x.run(b)).me.id };
};
test("Social requires consent, approval, a visible activity and the same owner on each read", async () => {
  const { run, A, B, sql } = await setup();
  await assert.rejects(run(a, "read", { owner: b }), { status: 409 });
  await assert.rejects(run(b, "post", post), { status: 404 });
  const { id } = await run(a, "post", post);
  assert.equal((await run(b)).posts.length, 0);
  await run(b, "follow", { id: A });
  assert.equal((await run(b)).posts.length, 0);
  await run(a, "approve", { id: B });
  const row = (await run(b)).posts[0];
  assert.equal(row.id, id);
  assert.equal(row.distance, 42600);
  assert.ok(row.shape.length >= 3);
  assert.doesNotMatch(JSON.stringify(row), /internal|maya-act|avgHr|avgPwr|@example|start|\[0,0\]/);
  await run(b, "heart", { id, on: true });
  await run(b, "save", { id, on: true });
  assert.equal((await run(b, "saved")).posts.length, 1);
  const message = "a".repeat(32);
  await run(b, "send", { id, message, body: "Nice ride!" });
  await run(b, "send", { id, message, body: "Nice ride!" });
  assert.equal((await run(a, "thread", { id })).messages.length, 1);
  await run(b, "removeMessage", { id: message });
  assert.equal((await run(a, "thread", { id })).messages.length, 0);
  assert.equal(sql.prepare("SELECT count(*) n FROM fs_messages").get().n, 0);
  await run(b, "send", { id, message, body: "Nice ride!" });
  assert.equal((await run(a)).posts[0].comments, 1);
  await run(a, "onlyMe", { id });
  await assert.rejects(run(a, "post", { ...post, id, version: 1 }), { status: 409 });
  assert.equal((await run(b, "saved")).posts.length, 0);
  await assert.rejects(run(b, "thread", { id }), { status: 404 });
  await assert.rejects(run(b, "heart", { id, on: true }), { status: 404 });
  await run(a, "post", { ...post, id, version: 2, plot: false });
  assert.equal((await run(b)).posts[0].shape, null);
  sql.prepare("INSERT INTO pg_links(a,b,status,created_at) VALUES(?,?,'blocked',?)").run(b, a, Date.now());
  assert.equal((await run(b)).posts.length, 0);
  assert.ok(!(await run(a)).people.find((x) => x.id === B));
  sql.prepare("DELETE FROM fx_acts WHERE user_id=?").run(a);
  assert.equal((await run(a)).posts.length, 0);
  assert.equal(sql.prepare("SELECT count(*) n FROM fs_messages").get().n, 0);
});
test("Club membership and monthly standings are independent of activity sharing", async () => {
  const { run, sql } = await setup();
  const { id } = await run(a, "createClub", club);
  await run(a, "post", { ...post, scope: "club", club: id });
  assert.equal((await run(b)).posts.length, 0);
  await run(b, "joinClub", { id });
  assert.equal((await run(b)).posts.length, 1);
  assert.equal((await run(b, "board", { id })).standings.length, 0);
  await run(a, "compete", { id, on: true });
  assert.equal((await run(b, "board", { id })).standings[0].metres, 42600);
  assert.equal((await run(c, "board", { id })).standings.length, 0);
  await run(b, "leaveClub", { id });
  assert.equal((await run(b)).posts.length, 0);
  sql.prepare("DELETE FROM pg_users WHERE id=?").run(a);
  assert.equal((await run(b)).clubs.length, 0);
});
test("Event chat requires RSVP. Calendar adds once, preserves edits and removes unedited entries", async () => {
  const { run, env, sql } = await setup();
  const event = {
    club: (await run(a, "createClub", club)).id,
    title: "Coast ride",
    place: "Holt",
    distance: 56000,
    sport: "ride",
    pace: "24 km/h",
    description: "No drop",
    start: Date.now() + 3600000,
    end: Date.now() + 7200000,
  };
  await assert.rejects(run(c, "createEvent", event), { status: 404 });
  const { id } = await run(a, "createEvent", event),
    join = { id, calendar: true, timezone: "Europe/London" };
  await assert.rejects(run(c, "thread", { id, event: true }), { status: 404 });
  await run(b, "join", join);
  await run(b, "join", join);
  const count = () => sql.prepare("SELECT COUNT(*) n FROM ifl_records WHERE deleted=0").get().n;
  assert.equal(count(), 1);
  assert.equal((await run(b)).events[0].inCalendar, 1);
  assert.match(JSON.stringify(await listRecords(env, b, { kind: "calendar" })), /Coast ride/);
  await run(b, "send", { id, event: true, message: "c".repeat(32), body: "See you there." });
  assert.equal((await run(a, "thread", { id, event: true })).messages.length, 1);
  await run(b, "leave", { id });
  assert.equal(count(), 0);
  await assert.rejects(run(b, "thread", { id, event: true }), { status: 404 });
  await run(b, "join", join);
  sql.prepare("UPDATE ifl_records SET version=2 WHERE deleted=0").run();
  await run(b, "leave", { id });
  assert.equal(count(), 1);
  await run(c, "join", join);
  assert.equal(count(), 2);
  await run(a, "cancel", { id });
  assert.equal(count(), 1);
  assert.equal((await run(c)).events.length, 0);
});
test("Opting out revokes the profile. Invalid images and private photos are refused", async () => {
  const { env, run } = await setup();
  await assert.rejects(run(a, "post", { ...post, photo: "bad image" }), { status: 400 });
  const { id } = await run(a, "post", { ...post, scope: "private" });
  await assert.rejects(socialImage(env, b, id), { status: 404 });
  await run(a, "disable");
  assert.equal((await run(a)).me, null);
  assert.equal((await run(b, "search", { q: "Maya" })).people.length, 0);
});


test("An event can only publish the exact planned route reviewed by its owner", async () => {
  const { run, env } = await setup();
  const route = JSON.parse(readFileSync(new URL("../fixtures/cycling-loop.json", import.meta.url)));
  const plan = {
    route,
    day: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    time: "09:00",
    tz: "UTC",
  };
  await saveRoutePlan(env, a, plan);
  const { plan: mine } = await run(a, "plan");
  assert(mine.shape.length >= 3);
  assert.equal((await run(b, "plan")).plan, null);
  const event = {
    club: (await run(a, "createClub", club)).id,
    title: "Sunday group ride",
    place: "Park gate",
    distance: 30000,
    sport: "ride",
    pace: "25 km/h",
    description: "Steady pace",
    start: Date.now() + 3600000,
    end: Date.now() + 7200000,
    route: mine.id,
    routeVersion: mine.version,
  };
  await assert.rejects(run(a, "createEvent", event), { status: 409 });
  event.shareTrack = true;
  const { id } = await run(a, "createEvent", event);
  const other = (await run(b)).events[0];
  assert.equal(other.distance, mine.distance);
  assert.equal(other.coords, undefined);
  const { coords } = await run(b, "track", { id });
  assert.equal(coords.length, route.coords.length);
  assert.equal(coords[0].length, 2);
  await run(a, "cancel", { id });
  await assert.rejects(run(b, "track", { id }), { status: 404 });
  await saveRoutePlan(env, a, { ...plan, time: "09:30" });
  await assert.rejects(run(a, "createEvent", event), { status: 409 });
});

test("Reporting hides a post only for that member and account exports isolate authors", async () => {
  const { run, env } = await setup();
  const { id: group } = await run(a, "createClub", club);
  await run(b, "joinClub", { id: group });
  await run(c, "joinClub", { id: group });
  const { id } = await run(a, "post", { ...post, scope: "club", club: group });
  await run(b, "send", { id, message: "f".repeat(32), body: "My own comment" });
  await run(c, "send", { id, message: "b".repeat(32), body: "Someone else's reply" });
  await run(b, "report", { id, reason: "Incorrect information" });
  assert.equal((await run(b)).posts.length, 0);
  assert.equal((await run(c)).posts[0].id, id);
  const copy = await exportSocialData(env, b);
  assert.equal(copy.commentsAndChat.length, 1);
  assert.equal(copy.reports.length, 1);
  assert.doesNotMatch(JSON.stringify(copy), /Someone else|maya-internal|leo-internal|Morning ride/);
  await run(b, "disable");
  assert.equal(await exportSocialData(env, b), null);
});

test("The production Social route checks sign-in, origin and owner before activation", async () => {
  const { env, sql } = await fixture();
  const site = "http://fitness.localhost",
    url = site + "/api/fitness/social";
  const session = await issueSession(env, a, new Request(site + "/api/fitness/me"));
  const cookie = "social-test".padEnd(43, "x");
  sql
    .prepare("UPDATE pg_sessions SET site_hash=? WHERE hash=?")
    .run(hex(await sha256(cookie)), hex(await sha256(session)));
  const api = (op, owner = a, origin = site, signed = true) =>
    onRequest({
      env,
      params: { path: ["social"] },
      waitUntil() {},
      request: new Request(url, {
        method: "POST",
        headers: {
          Origin: origin,
          Cookie: signed ? "account=" + cookie : "",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ owner, op }),
      }),
    });
  assert.equal((await api("read", a, site, false)).status, 401);
  assert.equal((await api("enable", a, "http://different.localhost")).status, 403);
  assert.equal((await api("enable", b)).status, 409);
  assert.deepEqual(await (await api("read")).json(), { me: null });
  assert.equal((await api("enable")).status, 200);
  assert.equal((await (await api("read")).json()).me.handle, "maya");
});
