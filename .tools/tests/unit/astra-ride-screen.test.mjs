// The ride screen's layout decisions and readouts: where Pulses and drawers go at each window
// size, how the bar is centred and scaled, and what the live numbers read.
import test from "node:test";
import assert from "node:assert/strict";
import { display, pulseRow, pillSpan, drawerColumn } from "../../../fitness/alpine.js";
import { HUD_CSS, rollsUp } from "../../../fitness/ride-hud.js";

const box = (left, top, right, bottom) => ({ left, top, right, bottom });
const rule = selector => {
  const at = HUD_CSS.indexOf("\n" + selector + "{");
  assert.notEqual(at, -1, selector + " has a rule of its own");
  return HUD_CSS.slice(at, HUD_CSS.indexOf("}", at));
};

test("a reading never shows a negative zero", () => {
  assert.equal(display(-0.04, 1), "0.0");
  assert.equal(display(-0.3), "0");
  assert.equal(display(-0.04, 2), "-0.04");
  assert.equal(display(-3.5, 1), "-3.5");
  assert.equal(display(-10), "-10");
  assert.equal(display(0), "0");
  assert.equal(display(NaN), "—");
});

test("a value growing in size carries its digits forward, whatever its sign", () => {
  assert.equal(rollsUp("9", "10"), true);
  assert.equal(rollsUp("-9", "-10"), true, "a descent steepening rolls like a climb");
  assert.equal(rollsUp("-10", "-9"), false);
  assert.equal(rollsUp("10:00", "9:59"), false, "a countdown rolls back");
  assert.equal(rollsUp("59:59", "1:00:00"), true);
  assert.equal(rollsUp("—", "140"), true);
});

test("the bar is centred by its margins, so its scale and the pause slide cannot shift it sideways", () => {
  const bar = rule(".rh-bar");
  assert.match(bar, /left:0;right:0;margin-inline:auto;width:fit-content/);
  assert.doesNotMatch(bar, /transform:/, "scale applies before transform: translateX(-50%) would be scaled with it");
  assert.match(bar, /scale:var\(--rh-k,1\);transform-origin:50% 100%/);
  // Pulses are centred on a moving x (beside an open drawer): their one transform carries the scale after the shift.
  assert.match(rule(".rh-pulses"), /transform:translateX\(-50%\) scale\(var\(--rh-k,1\)\);transform-origin:50% 0/);
  assert.match(HUD_CSS, /:root\{--rh-k:1\}/);
  assert.match(HUD_CSS, /--rh-k:clamp\(1,tan\(atan2\(min\(100vw,177\.78vh\),1680px\)\),1\.75\)/);
  assert.doesNotMatch(HUD_CSS, /will-change/, "nothing is promoted while it rests");
});

test("Pulses share the top row only when their column clears everything in it", () => {
  // 1280 wide: title at the left, settings and round map at the right.
  const head = box(20, 20, 255, 73), gear = box(1038, 20, 1082, 64), map = box(1094, 20, 1260, 186);
  // (centred, and no wider than the title's side allows: a long Pulse must not reach the title)
  assert.deepEqual(pulseRow(1280, 420, head, [gear, map]), { below: 20, span: [267, 1013] });
  // 900 wide: the column would run into the title, so it goes under it, left of the round map.
  const narrow = pulseRow(900, 420, box(16, 16, 255, 69), [box(708, 16, 752, 60), box(764, 16, 884, 136)]);
  assert.deepEqual(narrow, { below: 79, span: [16, 752] });
  // 768 wide tablet: the settings button stands in the column's way.
  const tablet = pulseRow(768, 420, box(14, 14, 233, 69), [box(578, 14, 622, 58), box(634, 14, 754, 134)]);
  assert.deepEqual(tablet, { below: 79, span: [14, 622] });
  // The draft chip under the title is in the way too: the row starts past it.
  assert.deepEqual(pulseRow(768, 420, box(13, 13, 233, 68), [box(579, 13, 623, 57), box(635, 13, 755, 133), box(664, 145, 726, 175), box(13, 78, 200, 110)]),
    { below: 78, span: [212, 623] });
  // Open controls at the top right push Pulses under the title, short of the controls.
  const menu = box(714, 74, 1082, 254);
  assert.deepEqual(pulseRow(1280, 420, head, [gear, map, menu]), { below: 83, span: [20, 702] });
  // Over the route map: settings under the title on the left, the map panel on the right.
  const reading = pulseRow(1280, 420, box(20, 20, 276, 79), [box(20, 89, 64, 133), box(1068, 32, 1248, 77), box(828, 20, 1260, 580)]);
  assert.deepEqual(reading, { below: 89, span: [76, 816] });
  // A very large screen draws the column larger: it still clears.
  assert.deepEqual(pulseRow(2560, 640, box(35, 35, 458, 125), [box(2189, 35, 2256, 102), box(2268, 35, 2525, 309)]), { below: 35, span: [470, 2090] });
  // A drawer on the right leaves a lane on the left: the column is centred in that lane (1920 wide, lane 12-1238).
  // It still clears the title, so it keeps the top row instead of dropping under the open controls.
  const big = pulseRow(1920, 480, box(30, 30, 340, 100), [box(1622, 30, 1673, 80), box(1685, 30, 1890, 235), box(1217, 90, 1673, 291)], 625);
  assert.deepEqual(big, { below: 30, span: [352, 898] });
  // 900 wide, Riders and the controls open: in the lane the title is in the way, so under it, short of the controls.
  const split = pulseRow(900, 420, box(16, 16, 236, 66), [box(708, 16, 752, 60), box(764, 16, 884, 136), box(385, 70, 752, 250)], 264);
  assert.deepEqual(split, { below: 76, span: [16, 373] });
});

test("a drawer hangs above the bar when there is room, and beside it on a short window", () => {
  // 1440 × 900: controls end at 256, the bar starts at 693.
  assert.equal(drawerColumn({ hang: 266, mid: 720, barTop: 693, barHalf: 278, edge: 22 }), 0);
  // 1280 × 800: 319 px above the bar is enough.
  assert.equal(drawerColumn({ hang: 264, mid: 640, barTop: 595, barHalf: 278, edge: 20 }), 0);
  // 1280 × 620: 139 px above the bar is not; the column beside it is 330 px wide.
  assert.equal(drawerColumn({ hang: 264, mid: 640, barTop: 415, barHalf: 278, edge: 20 }), 330);
  // 1000 × 600: neither fits well, so it stays above the bar rather than in a sliver.
  assert.equal(drawerColumn({ hang: 264, mid: 500, barTop: 395, barHalf: 248, edge: 16 }), 0);
});

test("with the bottom sheet out, the Pulse pill starts beside whatever is level with it", () => {
  // A phone in 3D: the round map is level with the pill on the right.
  assert.deepEqual(pillSpan(390, 10, [box(256, 14, 376, 134)]), [10, 244]);
  // Over the route map the settings button sits under the title on the left: the pill starts past it.
  assert.deepEqual(pillSpan(390, 10, [box(10, 79, 54, 123), box(256, 117, 376, 201)]), [64, 244]);
  // Nothing level with it: the whole row.
  assert.deepEqual(pillSpan(390, 10, []), [10, 378]);
});
