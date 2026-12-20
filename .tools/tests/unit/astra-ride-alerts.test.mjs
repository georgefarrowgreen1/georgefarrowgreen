// Lock-screen alerts for climbs and junctions: what the ride finds ahead (fitness/astra-club.js climbAhead, rideAlerts),
// how often it may say it (alertGate), what goes in the Companion frame, and the server's turn
// (functions/_astra-companion.js: only while the phone's away, rate-limited, words only) to push it (functions/_fitpush.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixtures/fitness-social.mjs";
import { astra } from "../../../functions/_fit-social.js";
import { rideAlert, ALERT_GAP } from "../../../functions/_astra-companion.js";
import { ridePayload, setRideAlerts, stopRideAlerts } from "../../../functions/_fitpush.js";
import { climbAhead, rideAlerts, alertGate, rideScreen } from "../../../fitness/astra-club.js";
import { spawn } from "../../../fitness/alpine-course.js";

// heights every 50 m: 500 m flat, then 1.5 km at 6%, then flat again
const road = Array.from({ length: 61 }, (_, i) => i <= 10 ? 100 : i <= 40 ? 100 + (i - 10) * 3 : 190);
const choices = [
  { pick: 3, name: "Monte Fiamma", hint: "Left", grade: .05, climb: 199 },
  { pick: 0, name: "Alba Marina", hint: "Straight", grade: 0, climb: 0 },
];

test("a climb ahead: where it starts, how long, how steep; none on the flat, nor a bump", () => {
  const c = climbAhead(road);
  assert.deepEqual({ ...c, grade: +c.grade.toFixed(3) }, { start: 500, length: 1500, gain: 90, grade: .06, open: false });
  assert.equal(climbAhead(Array(61).fill(50)), null);
  assert.equal(climbAhead(Array.from({ length: 61 }, (_, i) => i >= 10 && i <= 13 ? 100 + (i - 10) * 4 : i > 13 ? 112 : 100)), null, "150 m of ramp is no climb");
  assert.equal(climbAhead([1, 2]), null);
  assert.equal(climbAhead(Array.from({ length: 61 }, (_, i) => i * 2)).open, true, "one that runs on past the view says so");
});

test("alerts: a climb in about 500 m and a junction in about 250 m, the plan's road suggested, words only", () => {
  const st = { ...spawn("free"), metres: 4000, pick: 0, turns: true };
  const climb = climbAhead(road);
  const fit = { pick: 3, reason: "Fits your 90 min endurance ride" };
  const list = rideAlerts(st, { climb, choices, fit, remaining: 250 });
  assert.deepEqual(list.map(a => a.kind), ["junction", "climb"]);
  const [junction, up] = list;
  assert.equal(junction.title, "Junction in 250 m");
  assert.equal(junction.body, "Left Monte Fiamma ↑199 m · Straight Alba Marina\nSuggested: Monte Fiamma · Fits your 90 min endurance ride");
  assert.equal(junction.id, "junction:85");
  assert.equal(up.title, "Climb in 500 m");
  assert.equal(up.body, "1500 m at 6.0% average · ↑90 m");
  assert.equal(up.id, "climb:45");
  // (no plan: the road chosen now)
  assert.match(rideAlerts(st, { choices, remaining: 250 })[0].body, /\nSelected: Alba Marina$/);
  // too far, too near, turns locked, or a climb too far off or too gentle: nothing
  assert.deepEqual(rideAlerts(st, { choices, remaining: 600 }), []);
  assert.deepEqual(rideAlerts(st, { choices, remaining: 40 }), []);
  assert.deepEqual(rideAlerts({ ...st, turns: false }, { choices, remaining: 250 }), []);
  assert.deepEqual(rideAlerts(st, { climb: { ...climb, start: 1200 } }), []);
  assert.deepEqual(rideAlerts(st, { climb: { ...climb, grade: .02 } }), []);
  // the same place keeps its id as the rider comes nearer
  assert.equal(rideAlerts({ ...st, metres: 4100 }, { choices, remaining: 150 })[0].id, junction.id);
  for (const a of list) assert.deepEqual(Object.keys(a).sort(), ["body", "id", "kind", "title"]);
});

test("never more than one every 45 s nor twenty an hour, each once, a junction before a climb", () => {
  const gate = alertGate();
  const a = (id, kind = "climb") => ({ id, kind, title: id, body: "" });
  assert.equal(gate.take([a("climb:1"), a("junction:1", "junction")], 0).id, "junction:1");
  assert.equal(gate.take([a("climb:1")], 30e3), null, "too soon");
  assert.equal(gate.take([a("climb:1")], 46e3).id, "climb:1");
  assert.equal(gate.take([a("climb:1")], 100e3), null, "said already");
  let said = 2;
  for (let t = 150e3; t < 3600e3; t += 46e3) if (gate.take([a("climb:" + t)], t)) said++;
  assert.equal(said, 20, "twenty in the hour");
  assert(gate.take([a("climb:late")], 3700e3), "and more the next hour");
});

test("the Companion frame carries an alert's words, and nothing of the rider's position", () => {
  const st = { ...spawn("free"), speed: 8, seconds: 23, metres: 200 };
  const alert = { id: "junction:85", kind: "junction", title: "Junction in 250 m", body: "Left Monte Fiamma", extra: { x: 1 } };
  const frame = rideScreen(st, { pwr: 200 }, { mode: "solo", turns: true, alert });
  assert.deepEqual(frame.alert, { id: "junction:85", kind: "junction", title: "Junction in 250 m", body: "Left Monte Fiamma" });
  assert.equal(rideScreen(st, { pwr: 200 }, { mode: "solo" }).alert, undefined);
});

test("the server takes an alert's words only, capped, and refuses anything else", () => {
  assert.deepEqual(rideAlert({ id: "climb:12", kind: "climb", title: "Climb in 500 m", body: "1.5 km at 6%", lat: 51.5 }),
    { id: "climb:12", kind: "climb", title: "Climb in 500 m", body: "1.5 km at 6%" });
  assert.equal(rideAlert(null), null);
  for (const bad of [{ id: "x", kind: "climb", title: "t" }, { id: "climb:1", kind: "junction", title: "t" }, { id: "climb:1", kind: "climb", title: "" }, { id: "junction:1", kind: "rain", title: "t" }])
    assert.throws(() => rideAlert(bad));
  assert.equal(rideAlert({ id: "climb:1", kind: "climb", title: "x".repeat(99), body: "y".repeat(400) }).body.length, 200);
  // what the phone is sent: a title, a body on one line, the tag and the Companion
  assert.deepEqual(ridePayload({ title: "Junction in 250 m", body: "Left Monte Fiamma\nSuggested: Monte Fiamma", id: "junction:9", kind: "junction" }),
    { title: "Junction in 250 m", body: "Left Monte Fiamma · Suggested: Monte Fiamma", tag: "astra-ride", url: "./#companion" });
});

async function phone(n) {
  const k = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const p256dh = Buffer.from(await crypto.subtle.exportKey("raw", k.publicKey)).toString("base64url"), auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");
  return { endpoint: `https://fcm.googleapis.com/fcm/send/phone-${n}`, keys: { p256dh, auth } };
}

test("pushed to the phone only while it's away, once each, at most one every 30 s, and words only", async (t) => {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  const owner = "alex-internal", sent = [], real = globalThis.fetch, said = console.error;
  env.PIGEON_PUSH_URL = "https://push.test/";
  globalThis.fetch = async (url, init) => { sent.push({ url: String(url), endpoint: init.headers["X-Endpoint"], ttl: init.headers.TTL, urgency: init.headers.Urgency, bytes: init.body.byteLength }); return new Response(null, { status: 201 }); };
  console.error = () => {};
  t.after(() => { globalThis.fetch = real; console.error = said; });
  const call = (action, q = {}) => astra(env, owner, { op: "companion", action, ...q });
  const sub = await phone(1);
  assert.deepEqual(await setRideAlerts(env, owner, { sub }), { on: true });
  const st = { ...spawn("free"), speed: 8, seconds: 23, metres: 200 };
  const frame = alert => rideScreen(st, { pwr: 200 }, { mode: "solo", turns: true, alert });
  const climb = { id: "climb:45", kind: "climb", title: "Climb in 500 m", body: "1.5 km at 6.0% average · ↑90 m" };
  const { id } = await call("open", { data: frame(null) });
  // the phone's on screen: nothing pushed
  await call("away", { away: false });
  await call("update", { id, data: frame(climb) });
  assert.equal(sent.length, 0);
  // its screen goes off: the next new alert goes, once
  assert.deepEqual(await call("away", { away: true }), { away: true });
  await call("update", { id, data: frame({ ...climb, id: "climb:46" }) });
  await call("update", { id, data: frame({ ...climb, id: "climb:46" }) });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].endpoint, sub.endpoint);
  assert.equal(sent[0].ttl, "60");
  assert.equal(sent[0].urgency, "high");
  // another, too soon: held back
  await call("update", { id, data: frame({ ...climb, id: "junction:9", kind: "junction", title: "Junction in 250 m" }) });
  assert.equal(sent.length, 1);
  // the stored frame keeps no alert, so a phone reading it sees none
  await call("away", { away: false });
  assert.equal((await call("read", { paths: 4, volcano: true })).data.alert, undefined);
  // and once off on the phone, nothing more
  sql.prepare("UPDATE fs_astra_alerts SET last_at = last_at - ?, away = 1").run(ALERT_GAP + 1);
  await stopRideAlerts(env, owner, sub.endpoint);
  await call("update", { id, data: frame({ ...climb, id: "climb:99" }) });
  assert.equal(sent.length, 1);
  // a damaged alert is refused with the frame
  await assert.rejects(call("update", { id, data: frame({ ...climb, id: "elsewhere" }) }));
});
