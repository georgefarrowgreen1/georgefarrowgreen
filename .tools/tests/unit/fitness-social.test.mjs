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
test("Fitness + requires consent, approval, a visible activity and the same owner on each read", async () => {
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
test("Activity previews and the private feed distinguish zero moving time from a missing value", async () => {
  const {run,sql} = await setup();
  const save = sql.prepare("UPDATE fx_acts SET sum=? WHERE user_id=? AND id=?");
  for (const [moving,expected] of [[0,0],[undefined,1800],[42,42]]) {
    save.run(JSON.stringify({secs:1800,moving}),a,post.activity);
    assert.equal((await run(a,"source",{activity:post.activity})).activity.seconds,expected);
    assert.equal((await run(a,"read",{home:true})).posts[0].seconds,expected);
  }
});
test("Astra shows a short virtual path to the owner and shares it only by explicit consent", async () => {
  const {run,sql,A,B} = await setup();
  const set = sql.prepare("UPDATE fx_acts SET indoor=1,device=?,sum=? WHERE user_id=? AND id=?");
  const route = [10,28,90,72], points = [[10,28],[90,72]];
  const record = (device,astraMap,outline=route) =>
    set.run(device,JSON.stringify({dist:20,secs:13,route:outline,astraMap}),a,post.activity);
  const mine = async () => (await run(a,"read",{home:true})).posts[0];
  const source = async () => (await run(a,"source",{activity:post.activity})).activity;
  await run(b,"follow",{id:A});
  await run(a,"approve",{id:B});
  record("InFlite · Astra",true);
  assert.deepEqual((await mine()).shape,points);
  assert.equal((await source()).astraMap,true);
  assert.equal((await run(b)).posts.length,0);

  // Private GPX and Earth rides can have a local outline but cannot opt into sharing.
  record("InFlite · Astra",undefined);
  assert.deepEqual((await mine()).shape,points);
  assert.equal((await source()).shape,null);
  await assert.rejects(run(a,"post",post),{status:400});
  record("Indoor trainer",true);
  assert.equal((await mine()).shape,null);
  record("Astra for Mac",true,[10,28,90,172]);
  assert.equal((await source()).shape,null);

  record("Astra for Mac",true);
  const {id} = await run(a,"post",{...post,plot:false});
  const friend = async () => (await run(b,"read",{home:true,source:"following"})).posts[0];
  assert.equal((await friend()).shape,null);
  assert.equal((await friend()).astraMap,undefined);
  await run(a,"post",{...post,id,version:1});
  const shared = await friend();
  assert.deepEqual(shared.shape,points);
  assert.equal(shared.astraMap,true);
  assert.doesNotMatch(JSON.stringify(shared),/device|coords|recorded|maya-act/);
  await assert.rejects(run(b,"save",{id,on:true}));
  assert.equal((await run(b,"saved")).posts.length,0);
  await run(a,"post",{...post,id,version:2,plot:false});
  assert.equal((await friend()).shape,null);
});

test("Friend checks coalesce wake-ups, back off, pause when hidden and stop with the view", async t => {
  const {watchFriends} = await import("../../../fitness/ui.js");
  const win = new EventTarget(), doc = new EventTarget(), view = new AbortController();
  const mock = (key,value) => {
    const original = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(() => original ? Object.defineProperty(globalThis,key,original) : delete globalThis[key]);
  };
  mock("addEventListener",win.addEventListener.bind(win));
  mock("document",doc);
  mock("navigator",{onLine:true,connection:{}});
  mock("BroadcastChannel",undefined);
  t.mock.timers.enable({apis:["setTimeout"]});
  const tick = ms => t.mock.timers.tick(ms);
  let count=0;
  const checks=watchFriends("owner",view.signal,()=>count++);
  checks.next(true);
  tick(19999);
  assert.equal(count,0);
  tick(1);
  assert.equal(count,1);
  checks.next(false);
  tick(39999);
  assert.equal(count,1);
  tick(1);
  assert.equal(count,2);
  checks.next(false);
  doc.hidden=true;
  doc.dispatchEvent(new Event("visibilitychange"));
  tick(120000);
  assert.equal(count,2);
  doc.hidden=false;
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("focus"));
  win.dispatchEvent(new Event("pageshow"));
  checks.next(true); // The response started before the foreground event.
  tick(250);
  assert.equal(count,3);
  navigator.connection.saveData=true;
  checks.next(true);
  tick(59999);
  assert.equal(count,3);
  navigator.onLine=false;
  win.dispatchEvent(new Event("offline"));
  tick(1000);
  assert.equal(count,3);
  navigator.onLine=true;
  win.dispatchEvent(new Event("online"));
  tick(250);
  assert.equal(count,4);
  checks.next(true);
  view.abort();
  win.dispatchEvent(new Event("focus"));
  tick(120000);
  assert.equal(count,4);
});
test("Watched feed revisions reflect this viewer's approvals, reactions, comments and revoked access", async () => {
  const { run, A, B } = await setup();
  const read = (revision, opts={}) => run(b, "read", {home:true,watch:true,source:"following",revision,...opts});
  const initial = await read();
  assert.match(initial.revision,/^[0-9a-f]{64}$/);
  const {id} = await run(a, "post", post);
  assert.deepEqual(await read(initial.revision), {unchanged:true});
  await run(b, "follow", {id:A});
  const pending = await read(initial.revision);
  assert.equal(pending.posts.length,0);
  await run(a, "approve", {id:B});
  const visible = await read(pending.revision);
  assert.equal(visible.posts[0].id,id);
  assert.deepEqual(await read(visible.revision), {unchanged:true});
  assert.deepEqual((await read(visible.revision,{sport:"run"})).posts,[]);
  await run(a, "heart", {id,on:true});
  const heart = await read(visible.revision);
  assert.equal(heart.posts[0].likes,1);
  const message="b".repeat(32);
  await run(a, "send", {id,message,body:"Thanks"});
  const reply = await read(heart.revision);
  assert.equal(reply.posts[0].comments,1);
  await run(a,"removeMessage",{id:message});
  assert.equal((await read(reply.revision)).posts[0].comments,0);
  await run(a,"onlyMe",{id});
  assert.deepEqual((await read(heart.revision)).posts,[]);
  await assert.rejects(read(heart.revision,{owner:a}), {status:409});
  await run(b, "disable");
  assert.equal((await read(initial.revision)).me, null);
});
test("An open friend's profile updates outside the feed filter and drops newly private posts", async () => {
  const { run, A, B } = await setup();
  await run(b,"follow",{id:A});
  const profile = revision => run(b,"feed",{person:A,watch:true,revision});
  const pending = await profile();
  assert.equal(pending.people[0].following,0);
  await run(a,"approve",{id:B});
  const approved = await profile(pending.revision);
  assert.equal(approved.people[0].following,1);
  const {id} = await run(a,"post",post);
  const visible = await profile(approved.revision);
  assert.equal(visible.posts[0].id,id);
  assert.deepEqual(await profile(visible.revision),{unchanged:true});
  await run(a,"onlyMe",{id});
  const hidden = await profile(visible.revision);
  assert.deepEqual(hidden.posts,[]);
  await run(a,"disable");
  const gone = await profile(hidden.revision);
  assert.deepEqual(gone.people,[]);
  assert.deepEqual(gone.posts,[]);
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

test("The production Fitness + route checks sign-in, origin and owner before activation", async () => {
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

test("Feed combines my shared activities, approved follows and joined clubs, with independent filters", async () => {
  const { run, A, B, sql } = await setup();
  const { id: group } = await run(c, "createClub", club);
  await run(b, "joinClub", { id: group });
  const { id: ride } = await run(a, "post", post);
  sql.prepare("UPDATE fx_acts SET sport='run' WHERE user_id=?").run(c);
  const { id: race } = await run(c, "post", {
    ...post, activity: "leo-act", title: "First 10K", scope: "club", club: group,
  });
  const { id: mine } = await run(b, "post", { ...post, activity: "alex-act" });
  const ids = async (values = {}, op = "read") => (await run(b, op, values)).posts.map((p) => p.id);
  sql.prepare("UPDATE fs_posts SET made=CASE id WHEN ? THEN 1 WHEN ? THEN 2 ELSE 3 END").run(ride, race);
  await run(b, "follow", { id: A });
  assert.deepEqual(await ids(), [mine, race]);
  assert.deepEqual(await ids({ source: "following" }), []);
  await run(a, "approve", { id: B });
  assert.deepEqual(await ids(), [mine, race, ride]);
  assert.deepEqual(await ids({ source: "following" }), [ride]);
  assert.deepEqual(await ids({ source: "clubs", sport: "run" }), [race]);
  assert.deepEqual(await ids({ source: "clubs", sport: "ride" }), []);
  assert.deepEqual(await ids({ source: "mine" }), [mine]);
  assert.deepEqual(await ids({ sport: "ride" }, "feed"), [mine, ride]);
  await run(b, "onlyMe", { id: mine });
  assert.deepEqual(await ids(), [race, ride]);
  assert.deepEqual(await ids({ source: "mine" }, "feed"), []);
  assert.deepEqual(await ids({ person: B }, "feed"), [mine]);
  assert.deepEqual((await run(c, "feed", { person: B })).posts, []);
  await run(b, "mute", { id: A });
  await run(b, "leaveClub", { id: group });
  assert.deepEqual(await ids(), []);
  assert.deepEqual(await ids({}, "feed"), []);
  await assert.rejects(run(b, "read", { source: "unknown" }), { status: 400 });
  await assert.rejects(run(b, "feed", { sport: "unknown" }), { status: 400 });
});

test("Feed filters cover all pages and tied timestamps never skip an activity", async () => {
  const { run, A, B, sql } = await setup();
  await run(b, "follow", { id: A });
  await run(a, "approve", { id: B });
  const addActivity = sql.prepare("INSERT INTO fx_acts(user_id,id,start,sport,name,type,size,sum,added) VALUES(?,?,?,?,?,?,?,?,?)");
  const addPost = sql.prepare("INSERT INTO fs_posts(owner,id,activity,title,caption,scope,plot,made,version) VALUES(?,?,?,?,?,'friends',0,?,1)");
  const id = (i) => i.toString(16).padStart(32, "0");
  for (let i = 1; i <= 83; i++) {
    addActivity.run(a, id(i), 1, i <= 41 ? "run" : "ride", "Activity", "fit", 10, "{}", 2);
    addPost.run(a, id(i), id(i), "Outing", "", 3);
  }
  const query = { source: "following", sport: "run" };
  const { posts, more } = await run(b, "read", query);
  assert.equal(more, true);
  assert.equal(posts.length, 40);
  assert.equal(posts[0].id, id(41));
  assert.equal(posts.at(-1).id, id(2));
  const last = posts.at(-1);
  const cursor = { before: last.made, beforeId: last.id };
  const next = await run(b, "feed", { ...query, ...cursor });
  assert.deepEqual(next.posts.map((p) => p.id), [id(1)]);
  assert.equal(next.more, false);
  const main = await run(b, "read", { home: true, ...query });
  assert.equal(main.more, true);
  assert.deepEqual(main.posts.map(p => p.id), posts.map(p => p.id));
  const older = { home: true, ...query, after: main.posts.at(-1).slot };
  const afterTie = await run(b, "feed", older);
  assert.deepEqual(afterTie.posts.map(p => p.id), [id(1)]);
  assert.equal(afterTie.more, false);
  const watch = { home:true,watch:true,loaded:41,...query };
  const loaded = await run(b, "read", watch);
  assert.deepEqual(loaded.posts,[...main.posts,...afterTie.posts]);
  assert.equal(loaded.more,false);
  await run(a, "heart", {id:id(1),on:true});
  const updated = await run(b, "read", {...watch, revision:loaded.revision});
  assert.equal(updated.posts.at(-1).likes,1);
  await run(b, "withdraw", { id: A });
  assert.deepEqual((await run(b, "read",{...watch, revision:updated.revision})).posts,[]);
  assert.deepEqual((await run(b, "feed", older)).posts, []);
  assert.deepEqual((await run(b, "feed", { ...query, ...cursor })).posts, []);
});

test("Feed starts with personal recordings without joining or publishing", async () => {
  const { run, sql } = await fixture();
  const home = await run(b, "read", { home: true });
  assert.equal(home.me, null);
  assert.equal(home.more, false);
  assert.deepEqual(home.posts.map(p => [p.personal, p.activity, p.scope]), [[true, "alex-act", "private"]]);
  assert.equal(home.posts[0].distance, 42600);
  assert.ok(home.posts[0].recorded);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fs_people").get().n, 0);
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fs_posts").get().n, 0);
  await run(b, "enable");
  await run(b, "disable");
  assert.deepEqual((await run(b, "read", { home: true, source: "following" })).posts, home.posts);
});

test("Feed orders my workouts and friends’ workouts by start, independently of upload time and sharing", async () => {
  const { run, A, B, sql } = await setup();
  const home = async (options = {}) => (await run(b, "read", { home: true, ...options })).posts;
  const day = Date.UTC(2025, 3, 4);
  const update = sql.prepare("UPDATE fx_acts SET start=? WHERE user_id=?");
  update.run(day + 120000, b);
  update.run(day + 60000, a);
  const { id: group } = await run(c, "createClub", club);
  await run(b, "joinClub", { id: group });
  const { id: other } = await run(c, "post", { ...post, activity: "leo-act", scope: "club", club: group });
  const { id: own } = await run(b, "post", { ...post, activity: "alex-act" });
  const { id: friend } = await run(a, "post", post);
  sql.prepare("UPDATE fs_posts SET made=CASE id WHEN ? THEN 1 ELSE 2 END").run(own);
  await run(b, "follow", { id: A });
  assert.deepEqual((await home()).map(p => p.id), [own]);
  assert.deepEqual((await home({ source: "clubs" })).map(p => p.id), [other]);
  await run(a, "approve", { id: B });
  const both = await home();
  assert.deepEqual(both.map(p => p.id), [own, friend]);
  assert.equal(both[0].recorded, day + 120000);
  assert.equal(both[1].date, "2025-04-04");
  assert.doesNotMatch(JSON.stringify(both[1]), /internal|maya-act|avgHr|avgPwr|recorded|start|@example/);
  assert.equal(both[1].slot, friend);
  update.run(day + 180000, a);
  assert.deepEqual((await home()).map(p => p.id), [friend, own]);
  await run(b, "onlyMe", { id: own });
  const privateAgain = await home();
  assert.deepEqual(privateAgain.map(p => p.slot), [friend, both[0].slot]);
  assert.equal(privateAgain[1].personal, true);
  assert.equal(privateAgain[1].activity, "alex-act");
  await run(b, "mute", { id: A });
  assert.deepEqual((await home()).map(p => p.activity), ["alex-act"]);
  sql.prepare("DELETE FROM fx_acts WHERE user_id=?").run(b);
  assert.deepEqual(await home(), []);
});

test("Athlete profile counts approved connections and returns only the owner's photo references", async () => {
  const { run, sql, A, B } = await setup();
  await assert.rejects(run(a, "athlete", {owner:b}), {status:409});
  await run(b, "follow", { id:A });
  assert.equal((await run(a,"athlete")).followers,0);
  await run(a, "approve", { id:B });
  const {id} = await run(a,"post",post);
  sql.prepare("INSERT INTO fs_photos(post,data) VALUES (?,?)").run(id,Buffer.from([1,2,3]));
  assert.deepEqual((await run(a,"athlete")).photos,[]);
  const profile = await run(a,"athlete",{gallery:true});
  assert.equal(profile.profile,A);
  const linked = (await run(b,"search",{profile:A})).people;
  assert.equal(linked[0].id,A);
  assert.equal(linked[0].following,1);
  assert.equal(profile.followers,1);
  assert.equal(profile.following,0);
  assert.deepEqual(profile.photos.map(row=>({...row})),[{id,activity:post.activity,title:post.title,version:1}]);
  assert.deepEqual((await run(a,"athlete",{after:id,gallery:true})).photos,[]);
  const friend = await run(b,"athlete",{gallery:true});
  assert.equal(friend.following,1);
  assert.deepEqual(friend.photos,[]);
  await run(a, "disable");
  assert.deepEqual(await run(a,"athlete"),{member:false});
  assert.equal((await run(b,"athlete")).following,0);
  assert.deepEqual((await run(b,"search",{profile:A})).people,[]);
});

test("Streaks follow calendar weeks, include a grace week and ignore future and example activities", async () => {
  const {trainingWeeks} = await import("../../../fitness/ui.js");
  const now = new Date(2026,2,31,12);
  const ride = (date,sample=false) => ({start:+new Date(2026,2,date,8),sample});
  const acts = [ride(17),ride(23),ride(29),ride(31,true),ride(32)];
  const last = trainingWeeks(acts,now);
  assert.equal(last.streak,2);
  assert.equal(last.weeks[10].items.length,2);
  assert.equal(last.days.some(day=>day.done),false);
  const current = trainingWeeks([...acts,ride(31)],now);
  assert.equal(current.streak,3);
  assert.equal(current.days[1].done,true);
  assert.equal(trainingWeeks([ride(16)],now).streak,0);
});

test("A map search sends the submitted town only and excludes non-UK and invalid results", async t => {
  const {env,sql}=await fixture(), site="http://fitness.localhost";
  const session=await issueSession(env,a,new Request(site+"/api/fitness/me"));
  const cookie="fitness-map".padEnd(43,"x");
  sql.prepare("UPDATE pg_sessions SET site_hash=? WHERE hash=?").run(hex(await sha256(cookie)),hex(await sha256(session)));
  const search = (name,owner=a) => onRequest({env,params:{path:["routes","places"]},waitUntil(){},
    request:new Request(site+"/api/fitness/routes/places",{method:"POST",headers:{
      Origin:site,Cookie:"account="+cookie,"X-Inflite-Route-Owner":owner,"Content-Type":"application/json"
    },body:JSON.stringify({name})})});
  let calls=0;
  t.mock.method(globalThis,"fetch",async url=>{
    calls++;
    assert.equal(new URL(url).searchParams.get("name"),"Norwich");
    assert.equal(new URL(url).searchParams.get("countryCode"),"GB");
    assert.doesNotMatch(String(url),/internal/);
    return Response.json({results:[
      {name:"Norwich",admin2:"Norfolk",latitude:52.63,longitude:1.29,country_code:"GB"},
      {name:"Norwich",latitude:41.52,longitude:-72.08,country_code:"US"},
      {name:"Invalid",country_code:"GB",latitude:99,longitude:1},
    ]});
  });
  assert.equal((await search("Norwich",b)).status,401);
  assert.equal((await search(" ")).status,400);
  assert.equal(calls,0);
  assert.deepEqual(await (await search("Norwich")).json(),{places:[{label:"Norwich, Norfolk",point:[1.29,52.63]}]});
  assert.equal(calls,1);
});
