import test from "node:test";
import assert from "node:assert/strict";
import { feelGrade, terrainLoad, easeErg, trainerCw } from "../../../fitness/ride-recorder.js";

const rider = { speed: 10, accel: 0, draft: 0, head: 0, air: 1.1, cda: .335, mass: 84 };
const close = (a, b, d = .05) => assert.ok(Math.abs(a - b) <= d, a + " ≈ " + b);

test("the flat is lighter: the trainer's own 0.34 kg/m is replaced by the rider's drag area", () => {
  // 0.5·1.1·0.335·10² = 18.4 N on the road against 34 N assumed by the trainer.
  close(feelGrade(rider), (18.4 - trainerCw * 100) / (84 * 9.81) * 100);
  assert.ok(feelGrade(rider) < 0);
});

test("drafting and headwind reach the legs", () => {
  assert.ok(feelGrade({ ...rider, draft: .3 }) < feelGrade(rider), "shelter makes it easier");
  assert.ok(feelGrade({ ...rider, head: 5 }) > feelGrade(rider), "a headwind makes it harder");
  assert.ok(feelGrade({ ...rider, head: -5 }) < feelGrade(rider), "a tailwind makes it easier");
});

test("momentum: accelerating a real bike is heavier than a flywheel, and coasting off a crest lighter", () => {
  assert.ok(feelGrade({ ...rider, accel: .4 }) > feelGrade(rider));
  assert.ok(feelGrade({ ...rider, accel: -.4 }) < feelGrade(rider));
  // The momentum term alone is limited to 2.5% of grade.
  close(feelGrade({ ...rider, accel: 9 }) - feelGrade(rider), 2.5, .01);
});

test("no correction without a valid reading or below walking speed", () => {
  assert.equal(feelGrade(null), 0);
  assert.equal(feelGrade({ ...rider, speed: .5 }), 0);
  assert.equal(feelGrade({ ...rider, mass: NaN }), 0);
});

test("the trainer looks ahead by its delay, and descents are felt at half strength", () => {
  const ahead = t => (t >= .5 ? .06 : 0);
  let state = null;
  for (let t = 0; t <= 6; t += .5) state = terrainLoad(state, t * 1000, { grade: 0, ahead, strength: 100, feel: { ...rider, speed: 0 }, lead: .6 });
  close(state.grade, 6, .2);
  let down = null;
  for (let t = 0; t <= 8; t += .5) down = terrainLoad(down, t * 1000, { grade: -.06, strength: 100, feel: { ...rider, speed: 0 } });
  close(down.grade, -3, .2);
  // Without the virtual bike's feel, the old behaviour stands.
  let old = null;
  for (let t = 0; t <= 8; t += .5) old = terrainLoad(old, t * 1000, { grade: -.06, strength: 100 });
  close(old.grade, -6, .2);
});

test("Flat gradient strength stays flat, even with air and momentum", () => {
  let state = null;
  for (let t = 0; t <= 4; t += .5) state = terrainLoad(state, t * 1000, { grade: .08, strength: 0, feel: { ...rider, accel: 1 } });
  assert.equal(state.grade, 0);
});

test("ERG eases off while grinding below 60 rpm and returns once spinning", () => {
  let e = { factor: 1, at: 0 };
  for (let t = 1; t <= 10; t++) e = easeErg(e, 50, t * 1000);
  close(e.factor, .7, .001);
  for (let t = 11; t <= 13; t++) e = easeErg(e, 90, t * 1000);
  close(e.factor, 1, .001);
  assert.equal(easeErg({ factor: .8, at: 0 }, null, 1000).factor, .8, "no cadence, no change");
});
