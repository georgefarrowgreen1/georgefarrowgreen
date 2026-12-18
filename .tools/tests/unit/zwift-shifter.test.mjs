import { test } from "node:test";
import assert from "node:assert/strict";
import { RIDE_ON, zwiftButtons, zwiftShift } from "../../../fitness/zwift-shifter.js";

const view = bytes => new DataView(Uint8Array.from(bytes).buffer);

test("the RideOn handshake is the six bytes the controller expects", () => {
  assert.deepEqual([...RIDE_ON], [0x52, 0x69, 0x64, 0x65, 0x4f, 0x6e]);
});

test("Click v1 steps once when + or − is pressed and ignores the hold", () => {
  const idle = view([0x37, 0x08, 0x01, 0x10, 0x01]);
  const plus = view([0x37, 0x08, 0x00, 0x10, 0x01]);
  const minus = view([0x37, 0x08, 0x01, 0x10, 0x00]);
  let state = zwiftShift(null, idle);
  assert.equal(state.delta, 0);
  state = zwiftShift(state.held, plus);
  assert.equal(state.delta, 1);
  state = zwiftShift(state.held, plus);
  assert.equal(state.delta, 0);
  state = zwiftShift(state.held, idle);
  state = zwiftShift(state.held, minus);
  assert.equal(state.delta, -1);
  assert.deepEqual(zwiftButtons(plus), { plus: true, minus: false });
});

test("Click v2 clears bit 12 to go harder and bit 5 to go easier", () => {
  const idle = view([0x23, 0x08, 0xff, 0xff, 0xff, 0xff, 0x0f]);
  const harder = view([0x23, 0x08, 0xff, 0xdf, 0xff, 0xff, 0x0f]);
  const easier = view([0x23, 0x08, 0xdf, 0xff, 0xff, 0xff, 0x0f]);
  let state = zwiftShift(null, idle);
  state = zwiftShift(state.held, harder);
  assert.equal(state.delta, 1);
  state = zwiftShift(state.held, idle);
  state = zwiftShift(state.held, easier);
  assert.equal(state.delta, -1);
  const both = zwiftShift(zwiftShift(null, idle).held, view([0x23, 0x08, 0xdf, 0xdf, 0xff, 0xff, 0x0f]));
  assert.equal(both.delta, 0);
});
