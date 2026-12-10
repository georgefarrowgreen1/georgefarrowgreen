// Deterministic, local road time-trial model. Coordinates use the Fitness [lon, lat, metres] convention.
import { MAX_POINTS, metresBetween, pointOK } from "../../../fitness/routes-geometry.js";

const GRAVITY = 9.80665;
const EFFICIENCY = 0.975;
const MAX_SPEED = 20; // m/s. The estimate assumes braking above 72 km/h.
const GRADE_BINS = 400; // 0.25 percentage points
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function bounded(value, low, high, label) {
  if (!Number.isFinite(value) || value < low || value > high) {
    throw new Error(`Enter ${label} between ${low} and ${high}.`);
  }
  return value;
}

function readCourse(coords, useWind) {
  if (!Array.isArray(coords) || coords.length < 2 || coords.length > MAX_POINTS) {
    throw new Error(`Use a route with 2–${MAX_POINTS.toLocaleString("en-GB")} points.`);
  }
  const heights = [], legs = [];
  let distanceM = 0, uniquePoints = 0;
  for (let i = 0; i < coords.length; i++) {
    const point = coords[i];
    if (!pointOK(point) || (point[2] != null && (!Number.isFinite(point[2]) || point[2] < -500 || point[2] > 10000))) {
      throw new Error("The route contains an invalid coordinate or elevation.");
    }
    const step = i ? metresBetween(coords[i - 1], point) : 0;
    distanceM += step;
    if (useWind && step > 0) {
      const rad = Math.PI / 180, prev = coords[i - 1];
      const delta = (point[0] - prev[0]) * rad, lat = point[1] * rad, fromLat = prev[1] * rad;
      const heading = Math.atan2(Math.sin(delta) * Math.cos(lat),
        Math.cos(fromLat) * Math.sin(lat) - Math.sin(fromLat) * Math.cos(lat) * Math.cos(delta));
      legs.push({ end: distanceM, east: Math.sin(heading), north: Math.cos(heading) });
    }
    if (!i || step > 0) uniquePoints++;
    // Repeated fixes at a standstill must not create vertical sections.
    if (point[2] != null && heights.at(-1)?.at !== distanceM) heights.push({ at: distanceM, z: point[2] });
  }
  if (distanceM < 100 || distanceM > 500000) throw new Error("Choose a route between 100 m and 500 km.");
  const elevationMode = heights.length < 2 ? "flat" : heights.length === uniquePoints ? "measured" : "partial";
  return { distanceM, heights, elevationMode, legs };
}

// Sample at equal distances so recording frequency does not affect smoothing. Hold the nearest
// altitude outside the measured interval and interpolate internal gaps. Never treat missing as sea level.
function sampleCourse({ distanceM, heights, elevationMode }) {
  const count = Math.min(8192, Math.ceil(distanceM / 25));
  const step = distanceM / count, raw = new Float64Array(count + 1);
  let after = 0;
  if (elevationMode !== "flat") {
    for (let i = 0; i <= count; i++) {
      const at = step * i;
      while (after < heights.length && heights[after].at < at) after++;
      const left = heights[Math.max(0, after - 1)], right = heights[Math.min(after, heights.length - 1)];
      raw[i] = left.at === right.at ? left.z : left.z + (right.z - left.z) * (at - left.at) / (right.at - left.at);
    }
  }
  const median = raw.slice();
  for (let i = 1; i < count; i++) {
    median[i] = clamp(raw[i], Math.min(raw[i - 1], raw[i + 1]), Math.max(raw[i - 1], raw[i + 1]));
  }
  const grades = new Float64Array(count);
  let previous = median[0], ascentM = 0;
  for (let i = 1; i <= count; i++) {
    const height = i === count ? median[i] : (median[i - 1] + 2 * median[i] + median[i + 1]) / 4;
    const grade = clamp((height - previous) / step, -0.35, 0.35);
    grades[i - 1] = grade;
    ascentM += Math.max(0, grade * step);
    previous = height;
  }
  return { step, grades, ascentM };
}

// Give the rider one target through short rollers. Keep the underlying gradients for timing each
// split, since a climb followed by a descent costs more time than the equivalent flat section.
function makeSections({ step, grades }, distanceM, legs = []) {
  const minimum = Math.max(250, distanceM / 119);
  const maximum = Math.max(2000, minimum * 2);
  const sections = [];
  const turnLength = Math.max(2 * step, distanceM / 250);
  let start = 0, sum = 0, bins = new Map(), leg = 0, east = 0, north = 0;
  function finish(end) {
    sections.push({ startM: start * step, endM: end * step, gradePct: 100 * sum / (end - start), east: east / (end - start), north: north / (end - start), bins });
    start = end;
    sum = east = north = 0;
    bins = new Map();
  }
  for (let i = 0; i < grades.length; i++) {
    const length = (i - start) * step;
    while (leg + 1 < legs.length && legs[leg].end < (i + 0.5) * step) leg++;
    const direction = legs[leg];
    // Keep a turnaround from mixing opposing winds in one power target.
    const turn = direction && length >= turnLength && (grades.length - i) * step >= turnLength &&
      direction.east * east + direction.north * north < 0.75 * Math.hypot(east, north);
    if (turn) finish(i);
    else if (length >= minimum && (grades.length - i) * step >= minimum) {
      const ahead = (grades[i] + (grades[i + 1] ?? grades[i]) + (grades[i + 2] ?? grades[i])) / 3;
      if (length >= maximum || Math.abs(ahead - sum / (i - start)) >= 0.018) finish(i);
    }
    // Interpolate between cached slopes. Rounding an entire shallow course to one bin
    // would create an abrupt finish-time change for just a few metres of elevation.
    const scaled = grades[i] * GRADE_BINS, lower = Math.floor(scaled), fraction = scaled - lower;
    bins.set(lower, (bins.get(lower) || 0) + step * (1 - fraction));
    if (fraction) bins.set(lower + 1, (bins.get(lower + 1) || 0) + step * fraction);
    if (direction) { east += direction.east; north += direction.north; }
    sum += grades[i];
  }
  finish(grades.length);
  sections.at(-1).endM = distanceM;
  return sections;
}

// Positive equilibrium of wheel power against aerodynamic, rolling and gravitational forces.
// Using the positive-speed root also models freewheeling downhill with zero crank power.
function roadModel({ mass, crr, cda, airDensity }, maxWatts, cacheWatts = true) {
  const drag = 0.5 * airDensity * cda, cache = new Map();
  return function terrain(bin, head = 0, cross = 0) {
    // Tenths of a metre per second keep similar splits on the same cached speed curve.
    head = Math.round(head * 10) / 10;
    cross = Math.round(Math.abs(cross) * 10) / 10;
    const key = head || cross ? `${bin}/${head}/${cross}` : bin;
    if (cache.has(key)) return cache.get(key);
    const grade = bin / GRADE_BINS, pathFactor = Math.hypot(1, grade);
    const force = mass * GRAVITY * (grade + crr) / pathFactor;
    // Project apparent-wind drag onto the road. A strong tailwind can assist the rider.
    function requiredPower(v) {
      const along = v + head;
      const airForce = cross ? Math.hypot(along, cross) * along : Math.abs(along) * along;
      return (drag * airForce + force) * v;
    }
    const wattsAtCap = Math.max(0, Math.ceil(requiredPower(MAX_SPEED) / EFFICIENCY));
    const times = cacheWatts ? new Float64Array(maxWatts + 1) : null;
    const slope = {
      wattsAtCap,
      secondsPerMetre(watts) {
        if (times?.[watts]) return times[watts];
        let lo = 0, hi = MAX_SPEED;
        if (watts < wattsAtCap) {
          for (let i = 0; i < 22; i++) {
            const v = (lo + hi) / 2;
            if (requiredPower(v) <= watts * EFFICIENCY) lo = v;
            else hi = v;
          }
        }
        const seconds = pathFactor / hi;
        if (times) times[watts] = seconds;
        return seconds;
      }
    };
    cache.set(key, slope);
    return slope;
  };
}

function sectionTime(section, watts) {
  let seconds = 0;
  for (const [slope, distance] of section.terrain) seconds += distance * slope.secondsPerMetre(watts);
  return seconds;
}

// FTP is a one-hour reference. The duration curve and an 80 J/W above-FTP reserve are rider
// approximations. The reserve rebuilds below FTP, more slowly near threshold. Charging the
// time-weighted fourth power penalises surges even when average watts are equal.
function evaluate(sections, wattsFor, ftp) {
  const capacity = 80 * ftp;
  let timeS = 0, fourth = 0, work = 0, debt = 0, peakDebt = 0;
  for (const section of sections) {
    const watts = wattsFor(section), seconds = sectionTime(section, watts);
    timeS += seconds;
    work += watts * seconds;
    fourth += watts ** 4 * seconds;
    if (watts > ftp) debt += (watts - ftp) * seconds;
    else debt *= Math.exp(-seconds * (1 - watts / ftp) / 240);
    peakDebt = Math.max(peakDebt, debt);
  }
  return { timeS, averageWatts: work / timeS, effortWatts: (fourth / timeS) ** 0.25, reserveOK: peakDebt <= capacity };
}

function sustainable(ftp, timeS) {
  const hours = timeS / 3600;
  return ftp * clamp(hours ** (hours < 1 ? -0.07 : -0.13), 0.5, 1.20);
}

function constantPower(sections, ftp) {
  let lo = 1, hi = Math.floor(ftp * 1.20);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2), run = evaluate(sections, () => mid, ftp);
    if (run.reserveOK && mid <= sustainable(ftp, run.timeS)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function prepareTerrain(sections, terrain, cap, scale = 1) {
  for (const section of sections) {
    section.terrain = Array.from(section.bins, ([bin, metres]) =>
      [terrain(bin, (section.head || 0) * scale, (section.cross || 0) * scale), metres]);
    section.cap = Math.min(cap, Math.max(...section.terrain.map(([slope]) => slope.wattsAtCap)));
  }
}

function solve(sections, ftp, cap) {
  const evenWatts = constantPower(sections, ftp);
  const even = evaluate(sections, () => evenWatts, ftp);
  let best = even, targets = sections.map(() => evenWatts);
  // Relative seconds saved per extra watt identify slow sections where an increase helps most.
  for (const section of sections) {
    const lower = evenWatts - 1, upper = evenWatts + 1;
    section.sensitivity = Math.log(sectionTime(section, lower) / sectionTime(section, upper)) / Math.log(upper / lower);
  }
  for (const strength of [0, 0.12, 0.24, 0.40, 0.65]) {
    for (const section of sections) {
      section.weight = clamp((Math.max(0.01, section.sensitivity) / 0.35) ** strength, 0.35, 1.8);
    }
    let lo = 0, hi = Math.ceil(cap / Math.min(...sections.map(section => section.weight)));
    const targetAt = (section, scale) => Math.min(section.cap, Math.max(1, Math.round(scale * section.weight)));
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const run = evaluate(sections, section => targetAt(section, mid), ftp);
      if (run.reserveOK && run.effortWatts <= evenWatts + 1e-8) lo = mid;
      else hi = mid - 1;
    }
    const target = section => targetAt(section, lo), run = evaluate(sections, target, ftp);
    if (run.timeS < best.timeS || (run.timeS === best.timeS && run.effortWatts < best.effortWatts)) {
      best = run;
      targets = sections.map(target);
    }
  }
  let elapsedS = 0;
  const segments = sections.map((section, i) => {
    const { startM, endM, gradePct } = section;
    const targetWatts = targets[i], timeS = sectionTime(section, targetWatts);
    elapsedS += timeS;
    return { startM, endM, gradePct, targetWatts, speedKph: (endM - startM) * 3.6 / timeS, timeS, elapsedS };
  });
  return {
    timeS: best.timeS, evenTimeS: even.timeS, evenWatts, averageWatts: best.averageWatts,
    effortWatts: best.effortWatts, budgetWatts: evenWatts, segments
  };
}

const HOUR = 3600000;
const forecastGap = () => new Error("Wind data is missing for part of this ride. Choose another start or use still air.");

function windHours(rows) {
  const byHour = new Map();
  for (const { t, speed, from } of rows) {
    if (!Number.isSafeInteger(t) || !Number.isFinite(speed) || speed < 0 || speed > 300 ||
      (speed > 0 && (!Number.isFinite(from) || from < 0 || from > 360))) continue;
    const rad = (from || 0) * Math.PI / 180;
    byHour.set(t, [speed / 3.6 * Math.sin(rad), speed / 3.6 * Math.cos(rad)]);
  }
  return { first: rows[0]?.t, byHour };
}

function windAt(station, time) {
  const t = station.first + Math.floor((time - station.first) / HOUR) * HOUR;
  const v = station.byHour.get(t);
  if (!v) throw forecastGap();
  const next = station.byHour.get(t + HOUR);
  return next ? blend(v, next, (time - t) / HOUR) : v;
}

function blend(a, b, f) {
  return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])];
}

function setWind(sections, stations, courseM, start, previous) {
  let elapsed = 0;
  for (const [i, section] of sections.entries()) {
    const location = (section.startM + section.endM) / courseM;
    const station = location < 1 ? 0 : 1;
    const middle = elapsed + previous.segments[i].timeS / 2;
    const time = start + middle * 1000;
    const [east, north] = blend(windAt(stations[station], time), windAt(stations[station + 1], time), location - station);
    const norm = Math.hypot(section.east, section.north) || 1;
    section.head = (east * section.east + north * section.north) / norm;
    section.cross = (east * section.north - north * section.east) / norm;
    elapsed = previous.segments[i].elapsedS;
  }
}

/** Search sustainable pacing patterns on this course, using local apparent wind when available. */
export function planTimeTrial(coords, options = {}) {
  const ftp = bounded(options.ftpWatts, 40, 650, "FTP (W)");
  const rider = bounded(options.riderKg, 25, 250, "rider mass (kg)");
  const bike = bounded(options.bikeKg ?? 9, 3, 60, "bike and kit mass (kg)");
  const cda = bounded(options.cda ?? 0.27, 0.12, 0.9, "drag area (m²)");
  const crr = bounded(options.crr ?? 0.004, 0.001, 0.05, "rolling resistance");
  const airDensity = bounded(options.airDensity ?? 1.225, 0.7, 1.5, "air density (kg/m³)");
  const wind = options.wind;
  const course = readCourse(coords, !!wind), samples = sampleCourse(course);
  const cap = Math.floor(ftp * 1.30);
  const road = { mass: rider + bike, cda, crr, airDensity };
  const terrain = roadModel(road, cap);
  const sections = makeSections(samples, course.distanceM);
  prepareTerrain(sections, terrain, cap);
  const plan = solve(sections, ftp, cap);
  const geometry = { distanceM: course.distanceM, ascentM: samples.ascentM, elevationMode: course.elevationMode };
  if (!wind) return { ...geometry, ...plan };
  if (!Number.isSafeInteger(wind.start) || wind.stations?.length !== 3 ||
      !wind.stations.every(rows => Array.isArray(rows) && rows.length > 0 && rows.length <= 168)) throw forecastGap();
  const stations = wind.stations.map(windHours);
  const legs = makeSections(samples, course.distanceM, course.legs);
  prepareTerrain(legs, terrain, cap);
  let forecast = solve(legs, ftp, cap);
  // First estimate arrival in still air; use the resulting wind-adjusted split times for a second pass.
  for (let pass = 0; pass < 2; pass++) {
    setWind(legs, stations, course.distanceM, wind.start, forecast);
    prepareTerrain(legs, terrain, cap);
    forecast = solve(legs, ftp, cap);
  }
  windAt(stations[0], wind.start);
  windAt(stations[2], wind.start + forecast.timeS * 1000);
  if (legs.every(s => s.head === 0 && s.cross === 0)) {
    // True calm must reproduce the original plan, including its original split boundaries.
    return { ...geometry, ...plan, segments: plan.segments.map(s => ({ ...s, headKph: 0, crossKph: 0 })),
      wind: { start: wind.start, stillTimeS: plan.timeS, lowS: plan.timeS, highS: plan.timeS } };
  }
  for (const [i, split] of forecast.segments.entries()) {
    split.headKph = legs[i].head * 3.6;
    split.crossKph = Math.abs(legs[i].cross) * 3.6;
  }
  // Wind sensitivity at the nominal power targets. These are scenarios, not probability bounds.
  const times = [forecast.timeS];
  for (const scale of [0.8, 1.2]) {
    prepareTerrain(legs, roadModel(road, cap, false), cap, scale);
    times.push(legs.reduce((total, section, i) => total + sectionTime(section, forecast.segments[i].targetWatts), 0));
  }
  return { ...geometry, ...forecast, wind: { start: wind.start, stillTimeS: plan.timeS,
    lowS: Math.min(...times), highS: Math.max(...times) } };
}

// The admin-only endpoint delivers a fresh worker for each calculation.
if (typeof self !== "undefined" && typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    try {
      self.postMessage({ plan: planTimeTrial(data.coords, data.options) });
    } catch (error) {
      self.postMessage({ error: error.message || "This course could not be modelled." });
    }
  };
}
