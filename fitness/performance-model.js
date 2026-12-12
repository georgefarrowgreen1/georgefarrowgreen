// Power and sensor calculations shared by both Fitness hosts and Hive's summaries.
// Durations are seconds, distances metres. Unrecorded intervals never count as zero.
import { criticalPower } from "./rhythm.js";
import { metresBetween } from "./routes-geometry.js";
const finite = Number.isFinite,
  day = 86400000;
export function median(values) {
  const a = values.filter(finite).sort((x, y) => x - y),
    n = a.length;
  return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : null;
}
export function period(rows, until, days, ftp) {
  const rides = rows.filter((a) => a.sport === "ride" && a.sum && a.start >= until - days * day && a.start < until);
  const curve = {},
    ratios = [],
    drift = [];
  let duration = 0,
    stress = 0,
    measured = 0;
  for (const { start, sum: s } of rides) {
    duration += s.moving || 0;
    stress += s.tss || 0;
    if (s.avgPwr > 0) measured++;
    if (s.moving >= 1200 && s.avgHr > 60 && s.avgPwr > 0 && ftp > 0 && s.avgPwr >= ftp * 0.5 && s.avgPwr <= ftp * 0.8)
      ratios.push(s.avgPwr / s.avgHr);
    if (finite(s.drift) && s.moving >= 3600) drift.push(s.drift);
    for (const t of [120, 300, 600, 1200, 3600]) {
      const w = s.curve?.[t];
      if (finite(w) && w > (curve[t]?.w || 0)) curve[t] = { w, age: (until - start) / day };
    }
  }
  const fit = ftp > 0 ? criticalPower(curve, ftp) : null;
  return {
    days,
    rides: rides.length,
    measured,
    hours: duration / 3600,
    stress,
    cp: fit?.cp ?? null,
    reserve: fit ? fit.w / 1000 : null,
    confidence: fit?.sure ? "recent" : fit ? "limited" : "none",
    best20: curve[1200]?.w ?? null,
    efficiency: ratios.length >= 2 ? median(ratios) : null,
    drift: median(drift),
    steady: ratios.length,
  };
}

export function prepare(ride) {
  const s = ride?.s,
    n = s?.t?.length;
  if (!n || n < 2 || ride.sport !== "ride") throw Error("Choose a cycling recording with a sample stream.");
  const distance = new Float64Array(n),
    gps = [],
    bearings = new Float32Array(n).fill(NaN);
  const valid = (i) =>
    finite(s.lon?.[i]) && finite(s.lat?.[i]) && Math.abs(s.lat[i]) <= 90 && Math.abs(s.lon[i]) <= 180;
  let prev = null;
  for (let i = 0; i < n; i++) {
    const point = valid(i) ? [s.lon[i], s.lat[i]] : null;
    if (point) gps.push({ point, i });
    if (i) {
      const dt = s.t[i] - s.t[i - 1];
      if (!(dt >= 0 && finite(dt))) throw Error("This recording has an inconsistent timeline.");
      const delta = finite(s.dist?.[i]) && finite(s.dist[i - 1]) ? s.dist[i] - s.dist[i - 1] : NaN;
      const m = prev && point ? metresBetween(prev, point) : NaN;
      const d = delta >= 0 ? delta : finite(m) ? m : dt <= 10 && s.spd?.[i] > 0 ? dt * s.spd[i] : 0;
      distance[i] = distance[i - 1] + (d <= dt * 50 + 10 ? d : 0);
      if (m > 1 && dt <= 10)
        bearings[i] = Math.atan2((point[0] - prev[0]) * Math.cos((point[1] * Math.PI) / 180), point[1] - prev[1]);
    }
    prev = point;
  }
  return { ride, s, n, distance, gps, bearings, length: distance[n - 1] };
}
function at(array, x) {
  let l = 0,
    r = array.length - 1;
  while (l < r) {
    const m = (l + r) >> 1;
    if (array[m] < x) l = m + 1;
    else r = m;
  }
  return l;
}
export const indexAt = (track, fraction) =>
  track.length > 0
    ? at(track.distance, track.length * fraction)
    : at(track.s.t, track.s.t[0] + (track.s.t[track.n - 1] - track.s.t[0]) * fraction);

// Require point order as well as route proximity. Refuse short, reversed and
// unrelated courses. Interpolate times only through close GPS anchors.
export function alignTracks(a, b) {
  if (
    Math.min(a.length, b.length) < 500 ||
    Math.abs(b.length / a.length - 1) > 0.07 ||
    Math.min(a.gps.length, b.gps.length) < 12
  )
    return null;
  const anchors = [];
  let last = -1;
  for (let k = 0; k <= 100; k++) {
    const f = k / 100,
      i = indexAt(a, f),
      p = [a.s.lon?.[i], a.s.lat?.[i]];
    if (!p.every(finite)) continue;
    let cost = Infinity,
      match = -1;
    const pad = Math.min(350, Math.max(60, b.length * 0.025));
    for (
      let j = Math.max(last + 1, at(b.distance, b.length * f - pad));
      j < b.n && b.distance[j] <= b.length * f + pad;
      j++
    ) {
      const q = [b.s.lon?.[j], b.s.lat?.[j]];
      if (!q.every(finite)) continue;
      const m = metresBetween(p, q),
        score = m + 0.12 * Math.abs(b.distance[j] - b.length * f);
      if (m < 45 && score < cost) {
        cost = score;
        match = j;
      }
    }
    if (match < 0) continue;
    last = match;
    anchors.push({ f, i, j: match });
  }
  if (anchors.length < 85 || anchors[0].f > 0.03 || anchors.at(-1).f < 0.97) return null;
  return (i) => {
    if (i === 0) return 0;
    if (i === a.n - 1) return b.n - 1;
    const f = a.distance[i] / a.length;
    const k = anchors.findIndex((v) => v.f >= f);
    if (k < 0) return null;
    const r = anchors[k],
      l = anchors[k - 1];
    if (r.i === i) return r.j;
    if (!l || r.f - l.f > 0.041) return null;
    const j = at(b.distance, b.distance[l.j] + ((b.distance[r.j] - b.distance[l.j]) * (f - l.f)) / (r.f - l.f));
    return j > 0 && b.s.t[j] - b.s.t[j - 1] > 12 ? null : j;
  };
}
export function windTrace(track, speed, from) {
  if (!finite(speed) || speed < 0 || speed > 60 || (!finite(from) && speed)) return null;
  return Float32Array.from(track.bearings, (b) =>
    !speed ? 0 : finite(b) ? speed * Math.cos(b - (from * Math.PI) / 180) : NaN,
  );
}
export function sectionStats({ s, distance }, i, j) {
  const result = { elapsed: s.t[j] - s.t[i], metres: distance[j] - distance[i] };
  for (const key of ["pwr", "hr", "cad", "spd", "wind"]) {
    let weight = 0,
      total = 0;
    if (s[key])
      for (let x = i; x < j; x++) {
        const dt = s.t[x + 1] - s.t[x],
          v = s[key][x];
        if (dt > 0 && dt <= 10 && finite(v)) {
          weight += dt;
          total += v * dt;
        }
      }
    result[key] = weight ? total / weight : null;
    if (key === "pwr") result.coverage = weight / (result.elapsed || 1);
  }
  return result;
}

// One pass over elapsed time, breaking windows at sensor gaps. Compare later
// five-minute efforts with the best in hour one on the very same ride.
export function durability(ride, ftp) {
  const s = ride.s,
    watts = s?.pwr;
  if (!watts) return null;
  const byHour = [null, null, null, null],
    zones = Array.from({ length: 4 }, () => [0, 0, 0]),
    hard = [];
  let total = 0,
    start = 0,
    block = -1,
    work = 0,
    secs = 0;
  const finish = () => {
    if (secs >= 110) hard.push(work / secs);
    work = secs = 0;
  };
  for (let i = 0; i < s.t.length - 1; i++) {
    const dt = s.t[i + 1] - s.t[i],
      w = watts[i],
      t = s.t[i] - s.t[0],
      hour = Math.min(3, Math.floor(t / 3600));
    if (hour !== block) {
      total = 0;
      start = i;
      block = hour;
    }
    if (!(dt > 0 && dt <= 10 && finite(w) && w >= 0 && w <= 3000)) {
      total = 0;
      start = i + 1;
      finish();
      continue;
    }
    total += w * dt;
    while (start < i && s.t[i + 1] - s.t[start + 1] >= 300) {
      total -= watts[start] * (s.t[start + 1] - s.t[start]);
      start++;
    }
    const extra = s.t[i + 1] - s.t[start] - 300;
    if (extra >= 0) byHour[hour] = Math.max(byHour[hour] || 0, (total - extra * watts[start]) / 300);
    if (!(ftp > 0)) continue;
    const ratio = w / ftp;
    if (ratio >= 0.9) {
      work += w * dt;
      secs += dt;
    } else finish();
    if (s.cad?.[i] > 0 && s.hr?.[i] > 50 && ratio >= 0.5) {
      const z = zones[ratio < 0.75 ? 0 : ratio < 0.9 ? 1 : ratio <= 1.05 ? 2 : 3];
      z[0] += s.cad[i] * dt;
      z[1] += (w / s.hr[i]) * dt;
      z[2] += dt;
    }
  }
  finish();
  return {
    byHour,
    zones: zones.map(([cad, ratio, t]) => (t < 120 ? null : { cad: Math.round(cad / t), ratio: ratio / t, t })),
    efforts: hard.length,
    repeatability: hard.length >= 2 ? (100 * hard.at(-1)) / hard[0] : null,
  };
}

// Estimate drag from the work left after climbing, rolling and acceleration.
// Use separate 60 s steady windows to expose uncertainty and reject braking,
// noisy speed, sustained descents and under-sampled inputs.
export function estimateDrag(track, { mass, crr, density, wind = 0, from = 0 }, lo = 0, hi = track.n - 1) {
  if (
    !(
      mass >= 35 &&
      mass <= 250 &&
      crr >= 0.001 &&
      crr <= 0.02 &&
      density >= 0.8 &&
      density <= 1.5 &&
      wind >= 0 &&
      wind <= 30 &&
      from >= 0 &&
      from <= 360
    )
  )
    return null;
  const { s } = track;
  if (!s.pwr || !s.spd || !s.ele || !track.gps.length) return null;
  let first = lo,
    seconds = 0,
    work = 0,
    rolling = 0,
    air = 0;
  const samples = [];
  const reset = (i) => {
    first = i;
    seconds = work = rolling = air = 0;
  };
  for (let i = lo; i < hi; i++) {
    const dt = s.t[i + 1] - s.t[i],
      v = s.spd[i],
      p = s.pwr[i],
      next = s.spd[i + 1],
      b = track.bearings[i + 1];
    if (
      !(
        dt > 0 &&
        dt <= 5 &&
        p >= 60 &&
        p < 1300 &&
        v >= 6 &&
        v <= 23 &&
        next >= 6 &&
        Math.abs(next - v) / dt < 0.55 &&
        finite(s.ele[i]) &&
        finite(s.ele[i + 1]) &&
        (!wind || finite(b))
      )
    ) {
      reset(i + 1);
      continue;
    }
    const angle = wind ? b - (from * Math.PI) / 180 : 0,
      along = v + wind * Math.cos(angle),
      across = wind * Math.sin(angle);
    seconds += dt;
    work += p * 0.975 * dt;
    rolling += mass * 9.80665 * crr * v * dt;
    air += 0.5 * density * Math.hypot(along, across) * along * v * dt;
    if (seconds >= 60) {
      const change = mass * (9.80665 * (s.ele[i + 1] - s.ele[first]) + 0.5 * (next ** 2 - s.spd[first] ** 2));
      const cda = (work - rolling - change) / air;
      if (air > 0 && cda >= 0.12 && cda <= 0.65 && Math.abs(s.ele[i + 1] - s.ele[first]) < seconds * 0.23)
        samples.push(cda);
      reset(i + 1);
    }
  }
  if (samples.length < 5) return null;
  const cda = median(samples),
    mad = median(samples.map((v) => Math.abs(v - cda)));
  const low = Math.max(0.12, cda - 1.48 * mad),
    high = Math.min(0.65, cda + 1.48 * mad);
  return { cda, low, high, minutes: samples.length, stable: mad <= 0.035 && samples.length >= 8 };
}
