// Zwift controller buttons as ride actions (fitness/ride-recorder.js): which buttons a report holds, what each does
// (defaults and remapping), presses against long presses, and a junction's road chosen by left and right.
import { test } from "node:test";
import assert from "node:assert/strict";
import { zwiftKeys, zwiftShift, buttonMap, buttonPresses, savedButtons, DEFAULT_BUTTONS, ZWIFT_KEYS, BUTTON_ACTIONS, BUTTONS_KEY, openZwiftShifter, RX_CHAR } from "../../../fitness/ride-recorder.js";
import { stepChoice } from "../../../fitness/astra-club.js";

const view = bytes => new DataView(Uint8Array.from(bytes).buffer);
const keys = bytes => [...(zwiftKeys(view(bytes)) || [])].sort();
// protobuf varints, for the reports below
const varint = n => { const out = []; n >>>= 0; while (n > 127) { out.push((n & 127) | 128); n >>>= 7; } out.push(n); return out; };
const field = (f, v) => [f << 3, ...varint(v)];
const play = (right, held = {}) => [0x07, ...field(1, right ? 0 : 1), ...[2, 3, 4, 5, 6, 7].flatMap(f => field(f, held[f] ? 0 : 1)), ...field(8, held.lr ?? 0)];
const ride = (pressed) => { let mask = 0x3ffff; for (const b of pressed) mask &= ~(1 << b); return [0x23, ...field(1, mask), 0x12, 0x02, 0x08, 0x00]; };

test("Click v1 reports + and − held; idle reports hold nothing; anything else is no report", () => {
  assert.deepEqual(keys([0x37, 0x08, 0x00, 0x10, 0x01]), ["plus"]);
  assert.deepEqual(keys([0x37, 0x08, 0x01, 0x10, 0x00]), ["minus"]);
  assert.deepEqual(keys([0x37, 0x08, 0x01, 0x10, 0x01]), []);
  assert.equal(zwiftKeys(view([0x19, 0x08, 0x50])), null, "a battery report holds no buttons");
  assert.equal(zwiftKeys(view([])), null);
});

test("a Play pad says which hand it is: the left's arrows, the right's Y Z A B, shifter, power-up and paddle", () => {
  assert.deepEqual(keys(play(false, { 3: 1 })), ["left"]);
  assert.deepEqual(keys(play(false, { 4: 1, 6: 1 })), ["right", "shiftL"]);
  assert.deepEqual(keys(play(true, { 2: 1, 7: 1 })), ["powerR", "y"]);
  assert.deepEqual(keys(play(true, { lr: 2 * 50 })), [], "a small paddle pull is no press");
  assert.deepEqual(keys(play(true, { lr: 2 * 200 })), ["paddleR"]);
  assert.deepEqual(keys(play(false, { lr: 2 * 150 - 1 })), ["paddleL"], "a pull the other way (zigzag-negative) too");
});

test("a Ride's button mask, analog groups and all; Click v2's + and − stay as they shifted before", () => {
  assert.deepEqual(keys(ride([0, 13])), ["left", "shiftR"]);
  assert.deepEqual(keys(ride([12])), ["plus"]);
  assert.deepEqual(keys(ride([5])), ["minus"]);
  // (the shifting step still reads Click v2 as before)
  const idle = view([0x23, 0x08, 0xff, 0xff, 0xff, 0xff, 0x0f]), harder = view([0x23, 0x08, 0xff, 0xdf, 0xff, 0xff, 0x0f]);
  assert.equal(zwiftShift(zwiftShift(null, idle).held, harder).delta, 1);
  assert.deepEqual(keys([0x23, 0x08, 0xff, 0xdf, 0xff, 0xff, 0x0f]), ["plus"]);
});

test("defaults: steer buttons take the left and right roads, a dedicated camera button, long presses turn round or pause", () => {
  const map = buttonMap(null);
  assert.deepEqual(map.plus, ["right", "uturn"]);
  assert.deepEqual(map.minus, ["left", "pause"]);
  assert.deepEqual(map.left, ["left", "none"]);
  assert.deepEqual(map.right, ["right", "none"]);
  assert.equal(map.y[0], "camera");
  assert.equal(map.down[0], "camera");
  assert.deepEqual(map.paddleL, ["easier", "none"]);
  assert.deepEqual(Object.keys(map).sort(), ZWIFT_KEYS.map(([k]) => k).sort(), "every button has an entry");
  const known = new Set(BUTTON_ACTIONS.map(([k]) => k));
  for (const pair of Object.values(DEFAULT_BUTTONS)) assert(pair.every(a => known.has(a)));
});

test("a remapped button keeps the rider's choice; anything unknown or damaged falls back to the default", () => {
  const map = buttonMap({ plus: ["camera", "lap"], minus: ["bogus", "uturn"], y: "camera", nothing: ["left", "left"] });
  assert.deepEqual(map.plus, ["camera", "lap"]);
  assert.deepEqual(map.minus, ["left", "uturn"]);
  assert.deepEqual(map.y, DEFAULT_BUTTONS.y);
  assert.equal(map.nothing, undefined);
  const store = new Map([[BUTTONS_KEY, JSON.stringify({ a: ["uturn", "none"] })]]);
  assert.deepEqual(savedButtons({ getItem: k => store.get(k) ?? null }).a, ["uturn", "none"]);
  assert.deepEqual(savedButtons({ getItem: () => "{not json" }).a, DEFAULT_BUTTONS.a);
});

test("a button with no long press acts as it goes down; one with a long press acts on release or as the hold passes", () => {
  let map = buttonMap(null);
  const presses = buttonPresses(() => map, { hold: 600 });
  const down = k => new Set(k);
  assert.deepEqual(presses.feed(down(["left"]), 0).map(e => e.action), ["left"], "left: at once");
  assert.deepEqual(presses.feed(down(["left"]), 50), [], "and once, while held");
  assert.deepEqual(presses.feed(down([]), 900), [], "nothing on release either");
  assert.deepEqual(presses.feed(down(["plus"]), 1000), [], "plus has a long press: wait");
  assert.deepEqual(presses.feed(down([]), 1200).map(e => [e.action, e.kind]), [["right", "press"]], "a short press");
  presses.feed(down(["plus"]), 2000);
  assert.deepEqual(presses.tick(2400), []);
  assert.deepEqual(presses.tick(2650).map(e => [e.action, e.kind]), [["uturn", "hold"]], "held past the hold: U-turn, without waiting for release");
  assert.deepEqual(presses.feed(down([]), 3000), [], "and not the press as well");
  presses.feed(down(["minus", "y"]), 4000);
  assert.deepEqual(presses.feed(down([]), 4100).map(e => e.action), ["left"], "y (camera) went at once; minus as it's let go");
  map = buttonMap({ y: ["none", "none"] });
  assert.deepEqual(presses.feed(down(["y"]), 5000), [], "a button set to nothing does nothing");
  assert.equal(presses.feed(null, 5100).length, 0, "a report that isn't buttons changes nothing");
});

test("left and right step through a junction's roads in the order they're drawn", () => {
  const choices = [{ pick: 2 }, { pick: 0 }, { pick: 1 }];
  assert.equal(stepChoice(choices, 0, -1), 2);
  assert.equal(stepChoice(choices, 0, 1), 1);
  assert.equal(stepChoice(choices, 2, -1), 2, "at the end, it stays");
  assert.equal(stepChoice(choices, 1, 1), 1);
  assert.equal(stepChoice(choices, 9, 1), 2, "from none chosen: the first that way");
  assert.equal(stepChoice(choices, 9, -1), 1);
  assert.equal(stepChoice([], 0, 1), null);
});

test("each controller's reports reach the ride as the buttons held, and still shift as before", async () => {
  const listeners = new Set();
  const notify = { addEventListener: (_, f) => listeners.add(f), removeEventListener: (_, f) => listeners.delete(f), startNotifications: async () => {} };
  const device = { id: "P", name: "Zwift Play", addEventListener() {},
    gatt: { connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async c => c === RX_CHAR ? { writeValueWithoutResponse: async () => {} } : notify }) }), disconnect() {} } };
  const held = [], shifts = [];
  await openZwiftShifter({ requestDevice: async () => device }, { onKeys: k => held.push([...k]), onShift: d => shifts.push(d) });
  for (const bytes of [play(false, { 3: 1 }), [0x37, 0x08, 0x00, 0x10, 0x01]]) for (const f of listeners) f({ target: { value: view(bytes) } });
  assert.deepEqual(held, [["left"], ["plus"]]);
  assert.deepEqual(shifts, [1]);
  // The Mac's bridge: the same bytes, by the short ids.
  const mac = new Set();
  const bridge = { addEventListener: (_, f) => mac.add(f), removeEventListener() {}, startNotifications: async () => {} };
  const macDevice = { id: "M", addEventListener() {}, gatt: { connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async () => bridge }) }), disconnect() {} } };
  const macHeld = [];
  await openZwiftShifter({ requestDevice: async () => macDevice }, { mac: true, onKeys: k => macHeld.push([...k]) });
  for (const f of mac) f({ target: { value: view(play(true, { 2: 1 })) } });
  assert.deepEqual(macHeld, [["y"]]);
});

test("on a Mac, the controller's reports come through Astra's Bluetooth bridge as they are, and reach the ride as buttons", async (t) => {
  const { attachBluetooth } = await import("../../astra-mac/Web/bluetooth.js");
  const original = globalThis.window;
  globalThis.window = {};
  t.after(() => { if (original === undefined) delete globalThis.window; else globalThis.window = original; });
  const asked = [];
  const ble = attachBluetooth(async q => { asked.push(q.action + ":" + q.service + (q.uuid ? ":" + q.uuid : "")); return q.action === "pair" ? { name: "Zwift Play", id: "mac-play", link: 3 } : true; });
  const held = [];
  await openZwiftShifter(ble, { mac: true, onKeys: k => held.push([...k]) });
  assert.deepEqual(asked, ["pair:64642", "notify:64642:64514"], "FC82 paired, FC02 (the buttons) subscribed: the host writes RideOn itself");
  window.astraPeripheral({ id: "mac-play", link: 3, uuid: 0xfc02, bytes: play(false, { 4: 1 }) });
  window.astraPeripheral({ id: "mac-play", link: 3, uuid: 0xfc02, bytes: [0x37, 0x08, 0x01, 0x10, 0x00] });
  assert.deepEqual(held, [["right"], ["minus"]]);
});
