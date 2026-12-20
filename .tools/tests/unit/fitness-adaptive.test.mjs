// The adaptive plan (Fitness 11.17): a hard day with low readiness offered a move to a fresher day nearby.
import test from "node:test";
import assert from "node:assert/strict";
import { adaptiveMove } from "../../../fitness/todaycalc.js";
const D = 864e5, T = 20 * D;
const week = [{ date: T, id: "rh:threshold:75", hard: true }, { date: T + D, id: "rh:endurance:60", hard: false }, { date: T + 2 * D, id: null, hard: false }, { date: T + 3 * D, id: "rh:vo2:60", hard: true }];
test("low readiness on a hard day: today's session to the next easy day, its session to today", () => {
  assert.deepEqual(adaptiveMove({ v: 41 }, week, T), { day: T + D, give: "rh:endurance:60", take: "rh:threshold:75" });
});
test("ready enough, ridden already, or not a hard day: nothing offered", () => {
  assert.equal(adaptiveMove({ v: 58 }, week, T), null);
  assert.equal(adaptiveMove({ v: 30 }, week, T, {}, true), null);
  assert.equal(adaptiveMove({ v: 30 }, week, T + D), null);
  assert.equal(adaptiveMove(null, week, T), null);
});
test("a day you've changed is left alone: today's, or the one it would go to (then a rest day, later)", () => {
  assert.equal(adaptiveMove({ v: 30 }, week, T, { [T]: null }), null);
  assert.deepEqual(adaptiveMove({ v: 30 }, week, T, { [T + D]: "rh:long:120" }), { day: T + 2 * D, give: null, take: "rh:threshold:75" });
});
test("only within three days, never onto another hard day or a missed one", () => {
  const far = [{ date: T, id: "a", hard: true }, { date: T + D, id: "b", hard: true }, { date: T + 2 * D, id: "c", hard: false, missed: true }, { date: T + 4 * D, id: "d", hard: false }];
  assert.equal(adaptiveMove({ v: 30 }, far, T), null);
});
