import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planTimeTrial } from '../../../private-assets/fitness/time-trial/model.js';

const rider = { ftpWatts: 250, riderKg: 72, bikeKg: 9, cda: 0.27, crr: 0.004, airDensity: 1.225 };
const point = (metres, height) => [metres / 111195, 0, height];

function course(length, step, heightAt) {
  const points = [];
  for (let metres = 0; metres < length; metres += step) points.push(point(metres, heightAt(metres)));
  points.push(point(length, heightAt(length)));
  return points;
}

function close(actual, expected, tolerance, quantity) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `${quantity}: expected ${expected} ± ${tolerance}, got ${actual}`);
}

function checkSplits(plan) {
  let distance = 0;
  let time = 0;
  let work = 0;
  let fourthPower = 0;
  assert.ok(plan.segments.length > 0);
  for (const split of plan.segments) {
    close(split.startM, distance, 0.01, 'start of split');
    assert.ok(split.endM > split.startM && split.timeS > 0 && split.speedKph > 0);
    assert.ok(Number.isFinite(split.gradePct));
    assert.ok(Number.isInteger(split.targetWatts) && split.targetWatts >= 0);
    close(split.speedKph, 3.6 * (split.endM - split.startM) / split.timeS, 0.1, 'split speed');
    time += split.timeS;
    work += split.targetWatts * split.timeS;
    fourthPower += split.targetWatts ** 4 * split.timeS;
    distance = split.endM;
    close(split.elapsedS, time, 0.02, 'cumulative time');
  }
  close(time, plan.timeS, 0.02, 'finish time');
  close(distance, plan.distanceM, 0.02, 'finish distance');
  close(plan.averageWatts, work / time, 0.51, 'time-weighted average power');
  close(plan.effortWatts, (fourthPower / time) ** 0.25, 0.51, 'fourth-power effort');
  assert.ok(plan.effortWatts <= plan.budgetWatts + 0.01);
  assert.ok(plan.timeS <= plan.evenTimeS + 0.01);
}

test('a flat 10-mile TT has an even target and a finish time consistent with drag and rolling resistance', () => {
  const length = 16093.44;
  const plan = planTimeTrial(course(length, 200, () => 100), rider);
  checkSplits(plan);
  close(plan.distanceM, length, 30, 'course distance');
  close(plan.ascentM, 0, 0.01, 'total ascent');
  assert.equal(plan.elevationMode, 'measured');
  const watts = plan.segments.map(split => split.targetWatts);
  assert.ok(Math.max(...watts) - Math.min(...watts) <= 1);
  assert.ok(plan.averageWatts >= 0.85 * rider.ftpWatts && plan.averageWatts <= 1.2 * rider.ftpWatts);
  const speed = plan.distanceM / plan.timeS;
  const wheelWatts = 0.5 * rider.airDensity * rider.cda * speed ** 3
    + (rider.riderKg + rider.bikeKg) * 9.81 * rider.crr * speed;
  assert.ok(wheelWatts >= plan.averageWatts * 0.93 && wheelWatts <= plan.averageWatts * 1.01);
  close(plan.timeS, plan.evenTimeS, 0.5, 'flat time versus even pacing');
});

test('a rolling course shifts watts uphill and saves time against even pacing within the same effort allowance', () => {
  const profile = metres => 500 + 0.045 * Math.min(metres, 16000 - metres);
  const plan = planTimeTrial(course(16000, 100, profile), rider);
  checkSplits(plan);
  close(plan.ascentM, 360, 12, 'ascent');
  const uphill = plan.segments.filter(split => split.gradePct > 3);
  const downhill = plan.segments.filter(split => split.gradePct < -3);
  assert.ok(uphill.length && downhill.length);
  assert.ok(Math.min(...uphill.map(split => split.targetWatts)) > Math.max(...downhill.map(split => split.targetWatts)));
  assert.ok(plan.timeS < plan.evenTimeS - 1);
});

test('four more metres of ascent on a shallow 25-mile course cost seconds across a grade-bin boundary', () => {
  const length = 40233;
  function finishTime(ascent) {
    const route = [point(0, 100), point(length, 100 + ascent)];
    return planTimeTrial(route, { ...rider, riderKg: 75 }).timeS;
  }
  const flat = finishTime(0), lower = finishTime(48), higher = finishTime(52);
  assert.ok(lower - flat > 20, 'the shallower climb must still cost time relative to flat');
  assert.ok(higher > lower && higher - lower < 20, `four metres of additional ascent cost ${higher - lower} s`);
});

test('missing altitude data is surfaced and altitude gaps do not manufacture climbs from sea level', () => {
  const flat = course(5000, 100, () => 1400);
  const reference = planTimeTrial(flat, rider);
  const variants = [
    ['flat', flat.map(([lon, lat]) => [lon, lat])],
    ['flat', flat.map(([lon, lat, height], i) => [lon, lat, i === 1 ? height : null])],
    ['partial', flat.map(([lon, lat, height], i) => [lon, lat, i % 3 === 1 ? height : null])],
  ];
  for (const [mode, points] of variants) {
    const plan = planTimeTrial(points, rider);
    assert.equal(plan.elevationMode, mode);
    checkSplits(plan);
    close(plan.timeS, reference.timeS, 1, 'flat finish time with missing heights');
    assert.ok(plan.segments.every(split => Math.abs(split.gradePct) < 0.01));
  }
});

test('fastest predicted finish responds to FTP, aerodynamic drag and climbing mass', () => {
  const climb = course(8000, 100, metres => 20 + metres * 0.06);
  const baseline = planTimeTrial(climb, rider);
  assert.ok(planTimeTrial(climb, { ...rider, ftpWatts: 300 }).timeS < baseline.timeS);
  assert.ok(planTimeTrial(climb, { ...rider, riderKg: 90 }).timeS > baseline.timeS);
  const flat = course(16000, 100, () => 0);
  assert.ok(planTimeTrial(flat, { ...rider, cda: 0.34 }).timeS > planTimeTrial(flat, rider).timeS);
});

test('an implausibly steep elevation trace still has finite splits and respects grade and power limits', () => {
  const profile = metres => 70 + 0.9 * Math.min(metres, 4000 - metres);
  const plan = planTimeTrial(course(4000, 100, profile), rider);
  checkSplits(plan);
  for (const split of plan.segments) {
    assert.ok(Math.abs(split.gradePct) <= 35 + 1e-8);
    assert.ok(split.targetWatts <= Math.floor(1.3 * rider.ftpWatts));
  }
});

test('a sustained climb after a flat cannot spend the rider’s work reserve twice', () => {
  const plan = planTimeTrial(course(30000, 100, metres => 20 + 0.07 * Math.max(0, metres - 10000)), rider);
  checkSplits(plan);
  const fullReserveJ = rider.ftpWatts * 80;
  let reserveJ = fullReserveJ;
  for (const split of plan.segments) {
    reserveJ = Math.min(fullReserveJ, reserveJ + (rider.ftpWatts - split.targetWatts) * split.timeS);
    assert.ok(reserveJ >= -0.01, `work reserve exhausted at ${split.endM} m`);
  }
});

test('dense recordings and duplicate fixes cover the same course as sparse points', () => {
  const profile = metres => 100 + 0.025 * Math.min(metres, 20000 - metres);
  const sparse = planTimeTrial(course(20000, 250, profile), rider);
  const densePoints = course(20000, 5, profile);
  densePoints.splice(1000, 0, densePoints[1000], densePoints[1000]);
  const dense = planTimeTrial(densePoints, rider);
  checkSplits(dense);
  close(dense.distanceM, sparse.distanceM, 1, 'resampled distance');
  close(dense.timeS, sparse.timeS, sparse.timeS * 0.01, 'resampled finish time');
  assert.ok(dense.segments.length < densePoints.length / 10);
});

test('a prediction requires a usable course and valid rider inputs', () => {
  const valid = course(1000, 100, () => 10);
  for (const bad of [[], [point(0, 0)], [point(0, 0), point(0, 0)], [point(0, 0), point(10, 0)], [point(0, 0), point(550000, 0)]]) {
    assert.throws(() => planTimeTrial(bad, rider));
  }
  for (const options of [{}, { ...rider, ftpWatts: 0 }, { ...rider, riderKg: NaN }]) {
    assert.throws(() => planTimeTrial(valid, options));
  }
});

const start = Date.UTC(2026, 11, 10, 9);
const straight = [point(0, 0), point(8000, 0)];
const outBack = [...straight, straight[0]];
const hours = (speed, from) => Array.from({ length: 4 }, (_, i) => ({ t: start + i * 3600000, speed, from }));
function forecastPlan(route, weather, at = start) {
  return planTimeTrial(route, { ...rider, wind: { start: at, stations: weather } });
}

test('wind from the east raises outbound power and reverses on the return under the same effort limits', () => {
  const east = hours(20, 90);
  const plan = forecastPlan(outBack, [east, east, east]);
  checkSplits(plan);
  const first = plan.segments[0], last = plan.segments.at(-1);
  close(first.headKph, 20, 0.1, 'outbound headwind');
  close(last.headKph, -20, 0.1, 'return tailwind');
  assert.ok(first.targetWatts > last.targetWatts && first.speedKph < last.speedKph);
  assert.ok(plan.wind.lowS < plan.timeS && plan.wind.highS > plan.timeS);
  assert.equal(plan.wind.stillTimeS, planTimeTrial(outBack, rider).timeS);
});

test('pure crosswind adds drag and zero wind needs no direction', () => {
  const north = hours(25, 0), calm = hours(0, null);
  const baseline = planTimeTrial(straight, rider);
  const a = forecastPlan(straight, [calm, calm, calm]), b = forecastPlan(straight, [north, north, north]);
  close(a.timeS, baseline.timeS, 0.01, 'calm forecast');
  assert.equal(a.wind.lowS, a.wind.highS);
  assert.ok(b.timeS > baseline.timeS);
  assert.ok(b.segments.every(s => Math.abs(s.headKph) < 0.1 && s.crossKph > 24));
});

test('wind is interpolated by travelled distance and arrival hour using compass vectors', () => {
  const west = hours(18, 270), east = hours(18, 90);
  const varied = forecastPlan(straight, [east, west, west]);
  assert.ok(varied.segments[0].headKph > 0 && varied.segments.at(-1).headKph < 0);
  const turning = hours(24, 350);
  turning[1].from = 10;
  const northCourse = [[0, 0], [0, 0.08]];
  const hourly = forecastPlan(northCourse, [turning, turning, turning], start + 30 * 60000);
  assert.ok(hourly.segments.every(s => s.headKph > 23 && s.crossKph < 3));
  const early = [east[0], ...west.slice(1)], later = forecastPlan(straight, [early, early, early], start + 3600000);
  assert.ok(later.segments.every(s => s.headKph < -17));
});

test('missing wind direction, missing hours and ends outside coverage never turn into a still-air estimate', () => {
  const unknown = hours(16, null), one = hours(12, 0).slice(0, 1);
  assert.throws(() => forecastPlan(straight, [unknown, unknown, unknown]), /missing/i);
  assert.throws(() => forecastPlan(straight, [one, one, one], start + 59 * 60000), /missing/i);
});
