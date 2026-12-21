// Rolling digits on the shared ride bar: which digit rolls from which, and how hard.
import test from "node:test";
import assert from "node:assert/strict";
import { digitColumns, rollTier } from "../../../fitness/ride-hud.js";

test("digits line up from the right, so units stay over units", () => {
  assert.deepEqual(digitColumns("9:59", "10:00").map(c => [c.ch, c.was]),
    [["1", null], ["0", "9"], [":", ":"], ["0", "5"], ["0", "9"]]);
  assert.deepEqual(digitColumns("231", "95").map(c => [c.ch, c.was]), [["9", "3"], ["5", "1"]]);
  assert.deepEqual(digitColumns("—", "231").map(c => c.was), [null, null, "—"]);
  assert.deepEqual(digitColumns("9.8", "10.1").map(c => c.digit), [true, true, false, true]);
  assert.deepEqual(digitColumns(undefined, "7"), [{ ch: "7", was: null, digit: true }]);
});

test("a nudge settles quietly, a surge bounces, clocks roll", () => {
  assert.equal(rollTier("231", "233"), "quiet");
  assert.equal(rollTier("11.1", "11.2"), "quiet");
  assert.equal(rollTier("231", "250"), "roll");
  assert.equal(rollTier("231", "320"), "big", "more than 60 W");
  assert.equal(rollTier("40", "55"), "big", "more than a quarter");
  assert.equal(rollTier("0", "85"), "big");
  assert.equal(rollTier("9:59", "10:00"), "roll");
  assert.equal(rollTier("—", "231"), "roll");
});
