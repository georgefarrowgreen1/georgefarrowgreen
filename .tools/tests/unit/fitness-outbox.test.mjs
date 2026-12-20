// Local first: Fitness's outbox, the changes a device hasn't saved yet, kept on it and put back as it opens (account.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { outboxEntry, outboxFor, withOutbox } from "../../../fitness/account.js";

const mine = { profile: { ftp: 260 }, swaps: { 1: "z2" }, feel: {}, workouts: [{ id: "w1" }, { id: "w2" }] };

test("only the record's own parts are kept, and nothing when nothing's changed", () => {
  const box = outboxEntry("u1", new Set(["swaps", "nonsense"]), mine, ["w1"]);
  assert.deepEqual(box.parts, ["swaps"]);
  assert.equal(box.id, "u1");
  assert.deepEqual(box.base, ["w1"]);
  assert.equal(outboxEntry("u1", new Set(), mine), null);
  assert.equal(outboxEntry(null, new Set(["swaps"]), mine), null);
});
test("read back only for the same account, and never from something unreadable", () => {
  const raw = JSON.stringify(outboxEntry("u1", new Set(["profile"]), mine));
  assert.equal(outboxFor(raw, "u1").parts[0], "profile");
  assert.equal(outboxFor(raw, "u2"), null);
  assert.equal(outboxFor("{not json", "u1"), null);
  assert.equal(outboxFor(null, "u1"), null);
  assert.equal(outboxFor(JSON.stringify({ v: 1, id: "u1", parts: ["bad"], data: {} }), "u1"), null);
});
test("put back over the account's record: the changed parts this device's, the rest the account's", () => {
  const theirs = { profile: { ftp: 250 }, swaps: { 2: "rest" }, rhythm: { days: [] }, workouts: [{ id: "w1" }, { id: "w3" }] };
  const box = outboxFor(JSON.stringify(outboxEntry("u1", new Set(["profile", "swaps", "workouts"]), mine, ["w1"])), "u1");
  const d = withOutbox(theirs, box);
  assert.equal(d.profile.ftp, 260);
  assert.deepEqual(d.swaps, { 1: "z2", 2: "rest" });
  assert.deepEqual(d.rhythm, { days: [] });
  assert.deepEqual(d.workouts.map((w) => w.id).sort(), ["w1", "w2", "w3"]);
});
