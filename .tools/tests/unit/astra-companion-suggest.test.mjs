import { test } from "node:test";
import assert from "node:assert/strict";
import { smartSuggestions } from "../../../fitness/astra-club.js";

const choices = [
  { pick: 0, name: "Monte Fiamma", grade: .05, distance: "14.4 km", gain: "199 m" },
  { pick: 1, name: "Opal Bay", grade: .017, distance: "2.9 km", gain: "15 m" },
  { pick: 2, name: "Alba Marina", grade: 0, distance: "2.8 km", gain: "0 m" },
];
const base = { edge: 4, dir: 1, pick: 2, turns: true, remaining: 400 };
const titles = list => list.map(n => n.title);

test("near a junction with nothing planned, a big climb is offered, once per junction id", () => {
  const [n] = smartSuggestions(base, { choices });
  assert.equal(n.title, "Try Monte Fiamma");
  assert.equal(n.body, "↑199 m · 5.0% max · 14.4 km");
  assert.deepEqual(n.action, { label: "Take it", kind: "turn", pick: 0 });
  assert.equal(n.junction, true);
  assert.equal(n.id, smartSuggestions({ ...base, remaining: 200 }, { choices })[0].id);
  assert.notEqual(n.id, smartSuggestions({ ...base, edge: 5 }, { choices })[0].id);
});

test("no route offer too far from the junction, past it, already on that road, or for a small climb", () => {
  assert.deepEqual(smartSuggestions({ ...base, remaining: 1500 }, { choices }), []);
  assert.deepEqual(smartSuggestions({ ...base, remaining: 60 }, { choices }), []);
  assert.deepEqual(smartSuggestions({ ...base, pick: 0 }, { choices }), []);
  assert.deepEqual(smartSuggestions(base, { choices: choices.map(c => ({ ...c, gain: "40 m" })) }), []);
  assert.deepEqual(smartSuggestions({ ...base, turns: false }, { choices }), []);
});

test("over time on this road: the longest road that still gets home in time", () => {
  const homeGuide = { minutes: 50, budget: 40, options: [{ pick: 0, minutes: 88 }, { pick: 1, minutes: 39 }, { pick: 2, minutes: 46 }] };
  const [n] = smartSuggestions({ ...base, homeGuide }, { choices });
  assert.equal(n.title, "On time: Opal Bay");
  assert.match(n.body, /^Home in 39 min, 1 to spare$/);
  assert.equal(n.action.pick, 1);
  assert.equal(n.tone, "warn");
  const late = { ...homeGuide, options: homeGuide.options.map(o => ({ ...o, minutes: o.minutes + 30 })) };
  assert.equal(smartSuggestions({ ...base, homeGuide: late }, { choices })[0].title, "On time: Opal Bay", "none fit: the quickest");
  assert.deepEqual(smartSuggestions({ ...base, homeGuide: { ...homeGuide, budget: 60 } }, { choices }), [], "this road fits: nothing to say");
});

test("the workout picks the road: a climb for a hard interval, flat for recovery", () => {
  assert.equal(smartSuggestions({ ...base, cue: { kind: "work" } }, { choices })[0].title, "Hard effort? Monte Fiamma");
  assert.deepEqual(smartSuggestions({ ...base, cue: { kind: "rest" } }, { choices }), [], "already flat");
  const [n] = smartSuggestions({ ...base, pick: 0, cue: { kind: "rest" } }, { choices });
  assert.equal(n.title, "Recover on Alba Marina");
  assert.equal(n.action.pick, 2);
});

test("ramps, a personal best, the group, the draft, the road and the wind", () => {
  const ramp = { remaining: 3000, ramp: { grade: .096, distance: 250 } };
  const [r] = smartSuggestions({ edge: 1, dir: 1, pacing: ramp, shifting: true, gear: 6 });
  assert.equal(r.title, "Steep ramp in 250 m");
  assert.deepEqual(r.action, { label: "Shift easier", kind: "shift", pick: -1 });
  assert.equal(smartSuggestions({ edge: 1, dir: 1, pacing: ramp })[0].action, null, "no shifting, nothing to press");
  assert.deepEqual(smartSuggestions({ edge: 1, dir: 1, pacing: { ...ramp, ramp: { grade: .04, distance: 100 } } }), [], "a gentle ramp isn't news");
  assert.equal(smartSuggestions({ edge: 1, dir: 1, pacing: { remaining: 900, gap: -7 } })[0].body, "7 s up, 900 m to the top");
  assert.deepEqual(smartSuggestions({ edge: 1, dir: 1, pacing: { remaining: 900, gap: 4 } }), [], "behind: no nagging");
  assert.deepEqual(titles(smartSuggestions({ edge: 1, dir: 1, social: true, wheelGap: true, draftWatts: 45, grip: "Wet", headwind: 6 })),
    ["Losing the wheel", "Saving 45 W on the wheel", "Wet roads", "Headwind 22 km/h"]);
  assert.deepEqual(smartSuggestions({ edge: 1, dir: 1, wheelGap: true, grip: "Dry", headwind: 2, draftWatts: 12 }), [], "solo, dry, calm: quiet");
});
