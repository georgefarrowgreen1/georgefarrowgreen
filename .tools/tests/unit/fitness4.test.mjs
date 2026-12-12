import test from "node:test";
import assert from "node:assert/strict";
import {
  prepare,
  period,
  alignTracks,
  windTrace,
  sectionStats,
  durability,
  estimateDrag,
  indexAt,
} from "../../../fitness/performance-model.js";
import { pacingWorkout, asSeconds, startPlan, sameCourse } from "../../../fitness/race-centre.js";
import { fitFromWorkout } from "../../../fitness/formats.js";
import { readFit } from "../../../fitness/fit.js";
import { targetPower, flatTrials, planTimeTrial } from "../../../private-assets/fitness/time-trial/model.js";

const fixture = (n = 601) => {
  const t = Array.from({ length: n }, (_, i) => i),
    speed = 10;
  const watts = (0.5 * 1.225 * 0.245 * speed ** 3 + 80 * 9.80665 * 0.004 * speed) / 0.975;
  return {
    sport: "ride",
    s: {
      t,
      dist: t.map((i) => i * speed),
      lat: t.map((i) => 52 + i / 11119.49),
      lon: t.map(() => 1),
      spd: t.map(() => speed),
      ele: t.map(() => 20),
      hr: t.map(() => 138),
      pwr: t.map(() => watts),
      cad: t.map(() => 88),
    },
  };
};
test("cycling history uses rolling, non-overlapping windows and enough independent efforts", () => {
  const now = Date.UTC(2026, 11, 1),
    day = 86400000;
  const cycle = (d) => ({
    sport: "ride",
    start: now - d * day,
    sum: { moving: 3600, avgPwr: 180, avgHr: 135, curve: { 120: 350, 300: 290, 600: 270, 1200: 260 } },
  });
  const acts = [cycle(30), cycle(1), cycle(40), cycle(-1), { ...cycle(3), sport: "run" }];
  const v = period(acts, now, 30, 250);
  assert.equal(v.cp, 250);
  assert.equal(v.reserve, 12);
  assert.equal(v.confidence, "recent");
  assert.equal(v.hours, 2);
  assert.equal(v.efficiency, 180 / 135);
  assert.equal(period(acts, now - 30 * day, 30, 250).rides, 1);
  assert.equal(period(acts, now - 30 * day, 30, 250).efficiency, null);
  assert.equal(period([{ sport: "ride", start: now - day, sum: {} }], now, 30, 250).cp, null);
});
test("ride comparison follows distance with ordered matches, and rejects direction and missing GPS", () => {
  const a = prepare(fixture()),
    other = fixture();
  other.s.t = other.s.t.map((x) => x * 2);
  const b = prepare(other),
    map = alignTracks(a, b);
  assert.equal(indexAt(a, 0.5), 300);
  assert.equal(map(300), 300);
  assert.equal(sectionStats(b, map(50), map(250)).elapsed, 400);
  assert.equal(windTrace(a, 4, 0)[20], 4);
  assert.equal(windTrace(a, 4, 180)[20], -4);
  other.s.lat.reverse();
  assert.equal(alignTracks(a, prepare(other)), null);
  delete other.s.lat;
  assert.equal(alignTracks(a, prepare(other)), null);
});
test("sensor gaps, repeated power and fatigue do not silently become zeros", () => {
  const x = fixture(11101);
  x.s.pwr = x.s.t.map((t) =>
    t < 300 ? 300 : t < 3600 ? 180 : t < 3900 ? 270 : t < 7200 ? 160 : t < 10800 ? 150 : 145,
  );
  const result = durability(x, 250);
  assert.deepEqual(result.byHour, [300, 270, 150, 145]);
  assert.equal(result.efforts, 2);
  assert.equal(result.zones[0].cad, 88);
  assert.equal(result.repeatability, 90);
  x.s.pwr.fill(null, 0, 600);
  assert.equal(sectionStats(prepare(x), 0, 600).pwr, null);
  x.s.t[100] = -1;
  assert.throws(() => prepare(x), /timeline/);
});
test("steady powered solo ride recovers known CdA, rejects short and unpowered samples", () => {
  const args = { mass: 80, crr: 0.004, density: 1.225 };
  const x = fixture(),
    drag = estimateDrag(prepare(x), args);
  assert.ok(Math.abs(drag.cda - 0.245) < 0.0001);
  assert.ok(drag.stable);
  assert.equal(estimateDrag(prepare(fixture(240)), args), null);
  x.s.pwr.fill(null);
  assert.equal(estimateDrag(prepare(x), args), null);
});
test("goal solver, actual race pacing FIT and standard distances agree with the physics model", () => {
  const options = { ftpWatts: 250, riderKg: 72, cda: 0.245, crr: 0.0038 },
    coords = [
      [1, 52],
      [1, 52.1],
    ];
  const plan = planTimeTrial(coords, options),
    snapshot = { ...plan, coords, options };
  const target = targetPower(coords, options, plan.timeS);
  assert.ok(Math.abs(target.ftpWatts - 250) < 2);
  assert.equal(targetPower(coords, options, 30), null);
  assert.equal(asSeconds("1:20:30"), 4830);
  assert.equal(asSeconds("12:65"), null);
  const flats = flatTrials(options);
  assert.ok(flats[0].timeS < flats[2].timeS && flats[2].timeS < flats[1].timeS && flats[1].timeS < flats[3].timeS);
  const workout = pacingWorkout(snapshot),
    data = readFit(fitFromWorkout(workout)).messages;
  const steps = data.workoutStep;
  assert.ok(steps.length <= 50);
  assert.equal(steps[0].low, 1000 + plan.cues[0].targetWatts - 2);
  assert.equal(
    steps.reduce((a, b) => a + b.durationValue / 100, 0),
    Math.round(plan.distanceM),
  );
  assert.ok(sameCourse(snapshot, snapshot));
  assert.ok(!sameCourse(snapshot, { ...snapshot, coords: [...coords].reverse() }));
  const warm = startPlan(1e10, plan.timeS, 250);
  assert.equal(
    warm.warm,
    warm.blocks.reduce((s, r) => s + r.mins, 0),
  );
  assert.ok(warm.mealAt < warm.warmAt && warm.warmAt < 1e10);
});
