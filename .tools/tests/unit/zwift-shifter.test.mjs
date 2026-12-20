import { test } from "node:test";
import assert from "node:assert/strict";
import { RIDE_ON, RX_CHAR, MAX_SHIFTERS, openZwiftShifter, zwiftButtons, zwiftShift } from "../../../fitness/ride-recorder.js";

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

// A fake controller: one GATT service with the RideOn write and the button notifications.
function controller(id, name) {
  const listeners = new Set(), gone = new Set();
  const notify = {
    addEventListener: (_, f) => listeners.add(f), removeEventListener: (_, f) => listeners.delete(f),
    startNotifications: async () => {},
  };
  const device = {
    id, name, connected: false,
    addEventListener: (_, f) => gone.add(f),
    gatt: {
      connect: async () => { device.connected = true; return { getPrimaryService: async () => ({ getCharacteristic: async c => c === RX_CHAR ? { writeValueWithoutResponse: async () => {} } : notify }) }; },
      disconnect: () => { device.connected = false; for (const f of gone) f(); },
    },
    press: bytes => { for (const f of listeners) f({ target: { value: view(bytes) } }); },
  };
  return device;
}

test("two controllers pair as two, each shifts on its own, and the same one can't pair twice", async () => {
  const left = controller("L", "Zwift Play L"), right = controller("R", "Zwift Play R");
  const queue = [left, right, left];
  const bluetooth = { requestDevice: async () => queue.shift() };
  const shifts = [], lost = [];
  const a = await openZwiftShifter(bluetooth, { onShift: d => shifts.push("L" + d), onGone: () => lost.push("L") });
  const b = await openZwiftShifter(bluetooth, { onShift: d => shifts.push("R" + d), onGone: () => lost.push("R"), paired: new Set([a.device.id]) });
  await assert.rejects(openZwiftShifter(bluetooth, { paired: new Set([a.device.id, b.device.id]) }), /already paired/);
  assert.equal(left.connected, true, "refusing a repeat leaves the first link up");
  const up = [0x37, 0x08, 0x00, 0x10, 0x01], down = [0x37, 0x08, 0x01, 0x10, 0x00], idle = [0x37, 0x08, 0x01, 0x10, 0x01];
  right.press(up); left.press(down); right.press(idle); right.press(up);
  assert.deepEqual(shifts, ["R1", "L-1", "R1"], "each controller keeps its own held state");
  await a.stop();
  assert.deepEqual(lost, ["L"]);
  right.press(idle); right.press(up);
  assert.deepEqual(shifts.at(-1), "R1", "the other keeps shifting");
  assert.equal(MAX_SHIFTERS, 2);
});
