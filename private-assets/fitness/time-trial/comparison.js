import { metresBetween } from "../../../fitness/routes-geometry.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function firstAt(values, wanted) {
  let lo = 0,
    hi = values.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (values[mid] < wanted) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Match forward along the original course. Restrict the search window on loops and
// out-and-backs so a pass close to the finish cannot complete the course early.
export function compareRace(snapshot, activity) {
  const { coords } = snapshot,
    s = activity.s;
  if (activity.sport !== "ride" || !s?.lat || !s.lon || s.t.length < 3)
    throw Error("Choose an outdoor cycling FIT recording with GPS.");
  const distances = [0];
  for (let i = 1; i < coords.length; i++) distances.push(distances.at(-1) + metresBetween(coords[i - 1], coords[i]));
  const total = distances.at(-1),
    points = [],
    gates = snapshot.segments.map((seg) => seg.endM);
  const gateTolerance = Math.min(25, total * 0.015);
  let last = null,
    started = false,
    offCourse = false,
    far = 0;
  for (let i = 0; i < s.t.length; i++) {
    const lat = s.lat[i],
      lon = s.lon[i],
      t = s.t[i];
    if (![lat, lon, t].every(Number.isFinite) || (last && t <= last.t)) continue;
    const pos = [lon, lat];
    if (!started) {
      if (metresBetween(pos, coords[0]) > gateTolerance) continue;
      started = true;
      offCourse = false;
      far = 0;
      last = { at: 0, t, pos, watts: s.pwr?.[i] };
      points.push(last);
      continue;
    }
    // Ignore warm-up samples while the rider waits at the gate.
    if (points.length === 1 && metresBetween(pos, coords[0]) < 4) {
      last = { at: 0, t, pos, watts: s.pwr?.[i] };
      points[0] = last;
      continue;
    }
    const moved = metresBetween(last.pos, pos),
      dt = t - last.t;
    const reach = Math.min(2200, Math.min(28 * dt + 30, moved * 1.8 + 65));
    const end = Math.min(total, last.at + reach);
    let best = null;
    for (
      let k = Math.max(1, firstAt(distances, Math.max(0, last.at - 25)));
      k < coords.length && distances[k - 1] <= end;
      k++
    ) {
      const a = coords[k - 1],
        b = coords[k],
        cos = Math.cos((lat * Math.PI) / 180);
      const dx = (((b[0] - a[0] + 540) % 360) - 180) * cos,
        dy = b[1] - a[1];
      const px = (((lon - a[0] + 540) % 360) - 180) * cos,
        py = lat - a[1];
      const part = clamp((px * dx + py * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const at = distances[k - 1] + part * (distances[k] - distances[k - 1]);
      if (at < last.at - 25 || at > end) continue;
      const error = Math.hypot(px - part * dx, py - part * dy) * 111195;
      const score = error + 0.06 * Math.abs(at - last.at - moved);
      if (!best || score < best.score) best = { at, error, score };
    }
    if (!best || best.error > 65) {
      offCourse = true;
      if (last.at >= gateTolerance && t - last.t > 60)
        throw Error("The recording leaves the course. Choose a ride that follows the planned route.");
      if (last.at < gateTolerance) {
        started = false;
        last = null;
        points.length = 0;
      }
      continue;
    }
    let at = Math.max(last.at, best.at);
    if (total - at <= gateTolerance && metresBetween(pos, coords.at(-1)) <= gateTolerance) {
      // Prefer a closer finish fix when one follows immediately.
      const next = [s.lon[i + 1], s.lat[i + 1]];
      if (
        !(
          next.every(Number.isFinite) &&
          s.t[i + 1] - t < 12 &&
          metresBetween(next, coords.at(-1)) + 1 < metresBetween(pos, coords.at(-1))
        )
      )
        at = total;
    }
    const gap = offCourse || dt > 20 || at - last.at > dt * 25 + 30;
    if (gap) far += at - last.at;
    const row = { at, t, pos, watts: s.pwr?.[i], gap };
    points.push(row);
    last = row;
    offCourse = false;
    if (at >= total) break;
  }
  if (points.length < 3 || points.at(-1).at < total || far > total * 0.1)
    throw Error("The recording could not be matched from start to finish. Check the course and direction.");
  const splits = [],
    recorded = [],
    t0 = points[0].t;
  let index = 0,
    work = 0,
    measured = 0,
    lastTime = t0,
    completePower = true,
    checkpointGap = false;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      metres = b.at - a.at,
      duration = b.t - a.t;
    const valid = !b.gap && Number.isFinite(b.watts) && b.watts >= 0 && b.watts <= 3000;
    if (!valid) completePower = false;
    if (valid && metres > 0) recorded.push({ endM: b.at, watts: b.watts, secs: duration });
    let from = a.t;
    while (index < gates.length && b.at >= gates[index] - 0.001) {
      const seg = snapshot.segments[index],
        when = metres ? a.t + duration * clamp((gates[index] - a.at) / metres, 0, 1) : b.t;
      if (valid) {
        work += b.watts * (when - from);
        measured += when - from;
      }
      const seconds = when - lastTime,
        elapsed = when - t0;
      const validGate = !b.gap || Math.abs(b.at - gates[index]) < 1;
      splits.push({
        endM: seg.endM,
        targetWatts: seg.targetWatts,
        plannedSpeed: seg.speedKph,
        planned: seg.elapsedS,
        actual: validGate ? elapsed : null,
        delta: validGate ? elapsed - seg.elapsedS : null,
        speed: seconds > 0 && !checkpointGap && validGate ? ((seg.endM - seg.startM) * 3.6) / seconds : null,
        watts: measured > 0 && measured >= 0.95 * seconds && validGate && !checkpointGap ? work / measured : null,
      });
      checkpointGap = !validGate;
      lastTime = when;
      from = when;
      work = 0;
      measured = 0;
      index++;
    }
    if (valid) {
      work += b.watts * (b.t - from);
      measured += b.t - from;
    }
  }
  return {
    splits,
    recorded: completePower && recorded.length ? recorded : null,
    activityStart: activity.start,
    raceStart: activity.start + t0 * 1000,
    actual: points.at(-1).t - t0,
    distanceM: total,
  };
}
