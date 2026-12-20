// Route and turn suggestions that follow today's plan (fitness/astra-planner.js): the kind of riding a session wants,
// the junction road that fits it (and why), and routes before a ride ranked by plan fit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planStyle, planTarget, planWords, junctionFit, suggestRoutes } from "../../../fitness/astra-planner.js";
import { WORKOUTS } from "../../../fitness/workouts.js";
import { routeChoices } from "../../../fitness/astra-deck.js";
import { createTiming } from "../../../fitness/astra-timing.js";
import { junctionChoices } from "../../../fitness/astra-club.js";
import { riderPhysics, spawn, roads } from "../../../fitness/alpine-course.js";

const byId = id => WORKOUTS.find(w => w.id === id);
// The first junction from the free-ride start: a 14 km climb, a gentle coast road, a flat one and a short steep one.
const choices = [
  { pick: 3, name: "Monte Fiamma", grade: .05, metres: 14381, climb: 199 },
  { pick: 2, name: "Opal Bay", grade: .017, metres: 2946, climb: 15 },
  { pick: 0, name: "Alba Marina", grade: 0, metres: 2832, climb: 0 },
  { pick: 1, name: "Orchard hills", grade: .057, metres: 3759, climb: 26 },
];

test("each planned session says what roads it wants", () => {
  assert.equal(planStyle(byId("hill-6x3")), "hills");
  assert.equal(planStyle(byId("recovery-45")), "recovery");
  assert.equal(planStyle(byId("endurance-90")), "endurance");
  assert.equal(planStyle(byId("long-3h")), "endurance");
  for (const id of ["tempo-3x15", "ss-2x20", "ftp-2x20", "vo2-5x4", "sprints", "ramp-test"]) assert.equal(planStyle(byId(id)), "intervals", id);
  assert.equal(planStyle({ name: "Hilly loop", kind: "Endurance" }), "hills");
  assert.equal(planStyle(null), "endurance");
  const t = planTarget(byId("endurance-90"), 250);
  assert.equal(t.minutes, 90);
  assert.equal(planWords(t), "90 min endurance ride");
});

test("at a junction: climbing for hills, the flattest for recovery, a long even road for endurance, with the reason", () => {
  const hills = junctionFit(choices, planTarget(byId("hill-6x3"), 250));
  assert.deepEqual(hills, { pick: 3, reason: "Climbs 199 m for your Hill repeats 6 × 3" });
  const easy = junctionFit(choices, planTarget(byId("recovery-45"), 250));
  assert.deepEqual(easy, { pick: 0, reason: "Flattest road for your 45 min recovery ride" });
  const long = junctionFit(choices, planTarget(byId("endurance-90"), 250), { remaining: 80 });
  assert.deepEqual(long, { pick: 3, reason: "Fits your 90 min endurance ride" });
  // (ten minutes left: not a road that takes forty)
  const short = junctionFit(choices, planTarget(byId("endurance-90"), 250), { remaining: 10, roadMinutes: p => p === 3 ? 40 : 6 });
  assert.notEqual(short.pick, 3);
  assert.equal(short.reason, "Fits your 90 min endurance ride");
});

test("an interval session wants a steady climb during an effort, and an even road between", () => {
  const target = planTarget(byId("ftp-2x20"), 250);
  assert.deepEqual(junctionFit(choices, target, { cue: { kind: "work" } }), { pick: 3, reason: "Steady climb for this interval" });
  assert.equal(junctionFit(choices, target, { cue: { kind: "rest" } }).reason, "Fits your 81 min interval session");
});

test("with the way back known, the longest road that's back in time; once the plan's done, the easy way on", () => {
  const target = planTarget(byId("endurance-90"), 250), back = { 3: 70, 2: 30, 0: 25, 1: 35 };
  assert.deepEqual(junctionFit(choices, target, { remaining: 40, minutes: p => back[p] }), { pick: 1, reason: "Fits your 90 min endurance ride" });
  assert.deepEqual(junctionFit(choices, target, { remaining: 10, minutes: p => back[p] }), { pick: 0, reason: "Quickest back for your 90 min endurance ride" });
  assert.deepEqual(junctionFit(choices, target, { remaining: -3 }), { pick: 0, reason: "Your 90 min endurance ride is done · easy way on" });
});

test("no plan, one road or no climb for a hill session: nothing to suggest", () => {
  assert.equal(junctionFit(choices, null), null);
  assert.equal(junctionFit(choices.slice(0, 1), planTarget(byId("hill-6x3"), 250)), null);
  assert.equal(junctionFit(choices.filter(c => c.grade < .03), planTarget(byId("hill-6x3"), 250)), null);
});

test("the real junction's roads carry the raw length and climbing the fit needs", () => {
  const st = { ...spawn("free"), speed: 8 };
  st.s = roads[st.edge].length - 200;
  const real = junctionChoices(st, true);
  assert(real.length >= 2 && real.every(c => c.metres > 0 && c.climb >= 0));
  assert.equal(junctionFit(real, planTarget(byId("hill-6x3"), 250)).pick, real.slice().sort((a, b) => b.climb - a.climb)[0].pick);
});

test("routes before a ride: the same times, ranked for what the session wants", () => {
  const rider = { ...riderPhysics(75, 178), cp: 250 }, timing = createTiming(rider), rows = routeChoices();
  const base = { name: "x", minutes: 90, watts: 180 };
  const hills = suggestRoutes(rows, timing, { ...base, name: "Hill repeats", style: "hills" }, 6);
  const easy = suggestRoutes(rows, timing, { ...base, style: "recovery" }, 6);
  assert(hills.length >= 2 && easy.length >= 2);
  const rate = r => r.gain / r.length;
  assert(rate(hills[0]) >= rate(easy[0]), "a hill session's first route climbs at least as much as a recovery ride's");
  for (const r of [...hills, ...easy]) assert(Math.abs(r.estimate - 90) <= 18);
  assert(hills.some(r => /Climbing for your Hill repeats|About your 90 min/.test(r.reason)));
  assert(easy.every(r => /Flat for your 90 min recovery ride|About your 90 min/.test(r.reason)));
});
