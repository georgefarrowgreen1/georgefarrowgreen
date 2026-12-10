import { test } from "node:test";
import assert from "node:assert/strict";
import { planTimeTrial } from "../../../private-assets/fitness/time-trial/model.js";
import { compareRace } from "../../../private-assets/fitness/time-trial/comparison.js";
import { forecastLocations } from "../../../fitness/route-sampling.js";
import { geometry } from "../../../fitness/routes-geometry.js";
import { timeTrialWind } from "../../../functions/_fit-tt-wind.js";
import { accuracy } from "../../../fitness/tt-race-view.js";

const rider = { ftpWatts: 250, riderKg: 72 };
const outBack = [
  [1, 52],
  [1, 52.05],
  [1, 52],
];
const direct = [
  [1, 52],
  [1, 52.1],
];
const start = Date.UTC(2026, 11, 10, 9);
const wx = (density) => Array.from({ length: 3 }, (_, i) => ({ t: start + i * 3600000, speed: 0, from: 0, density }));
test("turn correction, rolling starts and inertia produce distinct checkpoint times", () => {
  const base = planTimeTrial(outBack, rider),
    noTurn = planTimeTrial(outBack, { ...rider, turns: [] });
  const rolling = planTimeTrial(outBack, { ...rider, startKph: 25 });
  assert.equal(base.detected.length, 1);
  assert.equal(base.detected[0].kind, "turnaround");
  assert.ok(base.timeS > noTurn.timeS + 1 && base.timeS > rolling.timeS + 1);
  const turn = base.turns[0].at,
    local = base.trace.filter((s) => Math.abs(s.endM - turn) < 80);
  assert.ok(Math.min(...local.map((s) => s.speedKph)) < 22);
  assert.ok(base.cues.some((c) => c.kind === "turnaround"));
  assert.equal(base.cues.at(-1).endM, base.distanceM);
  assert.ok(base.trace.every((s) => Number.isFinite(s.gainS)));
  assert.throws(() => planTimeTrial(outBack, { ...rider, turns: [{ at: 0, kind: "corner" }] }));
});
test("measured critical power and finite work reserve change the power budget", () => {
  const a = planTimeTrial(direct, { ...rider, capacity: { cp: 250, joules: 5000 } });
  const b = planTimeTrial(direct, { ...rider, capacity: { cp: 250, joules: 25000 } });
  assert.ok(a.timeS > b.timeS && a.averageWatts < b.averageWatts);
  assert.throws(() => planTimeTrial(direct, { ...rider, capacity: { cp: 230, joules: Infinity } }));
});
test("more weather locations are used on long routes, local density affects drag and old forecasts remain usable", async () => {
  const coords = [
      [0, 51],
      [0.6, 51],
      [0.6, 51.15],
      [0, 51.15],
    ],
    route = { coords, start: coords[0] };
  const locations = forecastLocations(geometry(route));
  assert.ok(locations.points.length > 3 && locations.points.length <= 9);
  assert.equal(locations.fractions[0], 0);
  assert.equal(locations.fractions.at(-1), 1);
  const forecast = async () => ({ hours: [{ t: start, wind: 12, dir: 3, temp: 10, pressure: 1000 }] });
  const w = await timeTrialWind({}, { ...locations, start }, forecast, start);
  assert.ok(w.stations[0][0].density > 1.2 && w.stations[0][0].density < 1.25);
  assert.deepEqual(w.fractions, locations.fractions);
  const compute = (d) => planTimeTrial(direct, { ...rider, wind: { start, stations: [wx(d), wx(d), wx(d)] } });
  assert.ok(compute(1).timeS < compute(1.3).timeS);
  await assert.rejects(timeTrialWind({}, { start, points: locations.points, fractions: [0, 1] }, forecast, start));
});
function ride(latOffset = 0) {
  const s = { t: [], lat: [], lon: [], pwr: [] };
  for (let i = 0; i <= 1100; i++) {
    s.t.push(i);
    s.lon.push(1);
    s.lat.push(52 + latOffset + (0.05 * Math.min(i, 1100 - i)) / 550);
    s.pwr.push(i < 550 ? 260 : 230);
  }
  return { start, s, sport: "ride" };
}
test("a full GPS recording matches both legs in order, preserves gaps, and can replay original power", () => {
  const plan = planTimeTrial(outBack, rider),
    snap = { coords: outBack, segments: plan.segments },
    a = ride();
  const review = compareRace(snap, a);
  assert.equal(review.actual, 1100);
  assert.equal(review.splits.at(-1).actual, 1100);
  assert.ok(review.splits[0].watts > review.splits.at(-1).watts);
  assert.ok(planTimeTrial(outBack, { ...rider, recorded: review.recorded }).timeS > 0);
  a.s.pwr[3] = null;
  assert.equal(compareRace(snap, a).recorded, null);
  const wrong = ride(1);
  assert.throws(() => compareRace(snap, wrong), /matched/);
  const partial = ride();
  for (const key of Object.keys(partial.s)) partial.s[key].length = 560;
  assert.throws(() => compareRace(snap, partial), /finish/);
});
test("empirical ranges use five distinct comparable pre-race records and exclude later or retrospective predictions", () => {
  const snap = { savedAt: 10000, bike: "TT", options: {}, timeS: 1000, distanceM: 16000 };
  const r = {
    model: "2.56",
    raceStart: 200,
    activityStart: 200,
    savedAt: 100,
    bike: "TT",
    distanceM: 16000,
    forecast: false,
    predicted: 1000,
    actual: 1010,
    checkpointError: 5,
  };
  const valid = Array.from({ length: 5 }, (_, i) => ({
    ...r,
    activityStart: 200 + i,
    raceStart: 200 + i,
    actual: 1000 + 10 * i,
  }));
  const invalid = [
    { ...r, savedAt: 300 },
    { ...r, raceStart: 20000 },
    { ...r, bike: "road" },
    { ...r, forecast: true },
    { ...r, distanceM: 30000 },
  ];
  assert.equal(accuracy([...Array(10).fill(r), ...invalid], snap).count, 1);
  const a = accuracy([...valid, ...invalid], snap);
  assert.equal(a.count, 5);
  assert.equal(a.mae, 20);
  assert.equal(a.bias, 20);
  assert.ok(a.low >= 1000 && a.high <= 1040);
});
