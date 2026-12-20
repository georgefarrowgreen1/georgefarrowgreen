import { test } from "node:test";
import assert from "node:assert/strict";
import { lapTally } from "../../../fitness/astra-club.js";

const metres = m => m + " m";

test("3 s power is the mean of the frames in the last three seconds", () => {
  const t = lapTally();
  assert.equal(t.smooth(), null);
  for (let s = 0; s <= 10; s++) t.add({ seconds: s, metres: s * 10, pwr: 200 + s });
  assert.equal(t.smooth(), 209);
  t.add({ seconds: 10, metres: 100, pwr: 900 });
  assert.equal(t.smooth(), 209, "a repeated frame counts once");
});

test("a lap reports its time, distance and time-weighted power, then starts the next", () => {
  const t = lapTally();
  for (let s = 0; s <= 10; s++) t.add({ seconds: s, metres: s * 10, pwr: 200 + s });
  assert.equal(t.lap({ seconds: 10, metres: 100 }, metres), "Lap 1 · 00:00:10 · 100 m · 206 W avg");
  t.add({ seconds: 11, metres: 110, pwr: 300 });
  t.add({ seconds: 14, metres: 140, pwr: 100 });
  assert.equal(t.lap({ seconds: 14, metres: 140 }, metres), "Lap 2 · 00:00:04 · 40 m · 150 W avg");
});

test("no frames, no summary; frames without power give no average", () => {
  assert.equal(lapTally().lap({ seconds: 5, metres: 0 }, metres), null);
  const t = lapTally();
  t.add({ seconds: 0, metres: 0 }); t.add({ seconds: 3, metres: 30 });
  assert.equal(t.lap({ seconds: 3, metres: 30 }, metres), "Lap 1 · 00:00:03 · 30 m");
});
