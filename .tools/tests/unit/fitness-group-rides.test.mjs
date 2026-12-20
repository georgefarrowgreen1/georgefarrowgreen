// Fitness+ group rides on Today: which Astra event the card shows.
import { test } from "node:test";
import assert from "node:assert/strict";
const { nextRide } = await import("../../../fitness/today-layout.js");

const now = Date.UTC(2026, 11, 20, 12);
const at = h => now + h * 3600e3;

test("the soonest ride in the next week", () => {
  const r = nextRide([{ id: "b", start: at(30) }, { id: "a", start: at(2) }, { id: "c", start: at(24 * 8) }], now);
  assert.equal(r.id, "a");
});
test("one you've joined comes first", () => {
  assert.equal(nextRide([{ id: "a", start: at(1) }, { id: "b", start: at(5), team: 1 }], now).id, "b");
});
test("a ride that started up to half an hour ago still counts; older ones don't", () => {
  assert.equal(nextRide([{ id: "a", start: at(-0.25) }], now).id, "a");
  assert.equal(nextRide([{ id: "a", start: at(-1) }], now), null);
});
test("nothing to show", () => {
  assert.equal(nextRide(null, now), null);
  assert.equal(nextRide([{ id: "x" }, null], now), null);
});
