// Setup's layout arithmetic: the route map's share of its column, and the sliding pill's scale correction.
import test from "node:test";
import assert from "node:assert/strict";
import {mapFill, pillScale} from "../../../fitness/astra-deck.js";

test("mapFill gives the map what the route column has left, within sensible bounds", () => {
  // 701 px of room, a 515 px column whose map is 210 px: the other 305 px stay, the map takes the rest less 8 px.
  assert.equal(mapFill(701,515,210,685),388);
  // The answer doesn't depend on the map's current height (no feedback loop).
  assert.equal(mapFill(701,515+178,388,685),388);
  // Never taller than 85% of its width; never negative; nothing to fill without room or a visible map.
  assert.equal(mapFill(1400,515,210,400),340);
  assert.equal(mapFill(300,515,210,685),0);
  assert.equal(mapFill(0,515,210,685),0);
  assert.equal(mapFill(701,305,0,685),0);
});

test("pillScale reads an entrance animation's scale, and ignores whole-pixel rounding", () => {
  // A 614 px group drawn at 98% while its panel rises in: the pill is measured in layout pixels.
  assert.ok(Math.abs(pillScale(601.72,614)-.98)<1e-9);
  assert.equal(Math.round(149.94/pillScale(601.72,614)),153);
  // Layout sizes are rounded to whole pixels: half a pixel either way is no transform.
  assert.equal(pillScale(613.6,614),1);
  assert.equal(pillScale(614.4,614),1);
  // Nothing to compare (hidden, or not laid out): leave the measurement as it is.
  assert.equal(pillScale(0,614),1);
  assert.equal(pillScale(601,0),1);
});
