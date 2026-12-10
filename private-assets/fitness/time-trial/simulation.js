// Distance-domain point-mass simulation. Horizontal GPX metres locate checkpoints;
// work, drag and braking use distance along the sloped road.
const gravity = 9.80665,
  topSpeed = 20,
  brake = 2.5;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const cornerSpeed = { turnaround: 3.5, corner: 7 };

export function courseTurns(legs, distanceM) {
  const candidates = [];
  let left = 0,
    right = 0;
  // Look along approaching and leaving roads to suppress one-fix heading noise.
  for (let i = 0; i + 1 < legs.length; i++) {
    const at = legs[i].end;
    if (at < 15 || distanceM - at < 15) continue;
    while (left < i && legs[left].end < at - 14) left++;
    right = Math.max(i + 1, right);
    while (right + 1 < legs.length && legs[right].end < at + 14) right++;
    const a = legs[left],
      b = legs[right];
    const angle = (Math.acos(clamp(a.east * b.east + a.north * b.north, -1, 1)) * 180) / Math.PI;
    if (angle < 62) continue;
    const immediate = legs[i].east * legs[i + 1].east + legs[i].north * legs[i + 1].north;
    const rank = angle + 10 * (1 - immediate);
    const previous = candidates.at(-1);
    if (previous && at - previous.at < 55 && rank <= previous.rank) continue;
    if (previous && at - previous.at < 55) candidates.pop();
    candidates.push({ at, rank, kind: angle >= 135 ? "turnaround" : "corner" });
  }
  return candidates.map(({ at, kind }) => ({ at, kind }));
}

export function raceTrack(samples, distance, marks) {
  if (
    !Array.isArray(marks) ||
    marks.length > 4096 ||
    marks.some(
      (m) => !m || !Number.isFinite(m.at) || m.at <= 0 || m.at >= distance || !Object.hasOwn(cornerSpeed, m.kind),
    )
  ) {
    throw Error("Each turn needs a position between the start and finish and a valid type.");
  }
  const turns = [...marks].sort((a, b) => a.at - b.at);
  const { grades, step } = samples,
    limits = new Float64Array(grades.length + 1).fill(topSpeed);
  for (const turn of turns) {
    const i = clamp(Math.round(turn.at / step), 1, grades.length - 1);
    limits[i] = Math.min(limits[i], cornerSpeed[turn.kind]);
  }
  for (let i = grades.length - 1; i >= 0; i--) {
    limits[i] = Math.min(limits[i], Math.sqrt(limits[i + 1] ** 2 + 2 * brake * step * Math.hypot(1, grades[i])));
  }
  return { grades, step, limits, turns };
}

export function simulate(
  track,
  sections,
  watts,
  road,
  { rolling = 0, windScale = 1, details = false, recorded = null } = {},
) {
  const { grades, step, limits } = track;
  const splits = sections.map((s, i) => ({
    startM: s.startM,
    endM: s.endM,
    gradePct: s.gradePct,
    targetWatts: watts[i],
    timeS: 0,
    work: 0,
    headKph: (s.head || 0) * 3.6,
    crossKph: Math.abs(s.cross || 0) * 3.6,
  }));
  let v = Math.min(rolling, limits[0]),
    elapsed = 0,
    work = 0,
    fourth = 0,
    j = 0,
    wattsIndex = 0;
  const trace = [];
  for (let i = 0; i < grades.length; i++) {
    const mid = (i + 0.5) * step;
    while (j + 1 < sections.length && sections[j].endM <= mid) j++;

    const s = sections[j],
      split = splits[j];
    let power = watts[j];
    if (recorded) {
      // Integrate all observations overlapping a cell; avoid aliasing a single power spike to the entire step.
      const from = i * step,
        to = (i + 1) * step;
      while (wattsIndex + 1 < recorded.length && recorded[wattsIndex].endM <= from) wattsIndex++;
      let weighted = 0,
        weight = 0;
      for (let k = wattsIndex; k < recorded.length; k++) {
        const r = recorded[k],
          left = k ? recorded[k - 1].endM : 0;
        const overlap = Math.min(r.endM, to) - Math.max(left, from);
        if (overlap > 0) {
          const duration = (overlap / (r.endM - left)) * (r.secs ?? r.endM - left);
          weighted += r.watts * duration;
          weight += duration;
        }
        if (r.endM >= to) break;
      }
      if (weight === 0) return null;
      power = weighted / weight;
    }
    const grade = grades[i],
      path = Math.hypot(1, grade),
      ds = step * path;
    const head = (s.head || 0) * windScale,
      cross = (s.cross || 0) * windScale;
    const drag = 0.5 * (s.density || road.airDensity) * road.cda;
    const force = (road.mass * gravity * (grade + road.crr)) / path;
    // Implicit midpoint energy balance is stable on a standing start and on a steep descent.
    let lo = 0,
      hi = Math.min(limits[i + 1], Math.sqrt(v * v + 2 * 1.5 * ds));
    for (let n = 0; n < 16; n++) {
      const next = (lo + hi) / 2,
        mean = (v + next) / 2,
        air = mean + head;
      const required =
        ((road.mass * (next * next - v * v)) / (2 * ds) + force + drag * Math.hypot(air, cross) * air) * mean;
      if (required > 0.975 * power) hi = next;
      else lo = next;
    }
    const next = (lo + hi) / 2;
    if (recorded && v + next < 0.05) return null;
    const dt = (2 * ds) / Math.max(0.025, v + next);
    elapsed += dt;
    work += power * dt;
    fourth += power ** 4 * dt;
    split.timeS += dt;
    split.work += power * dt;
    split.elapsedS = elapsed;
    if (details)
      trace.push({
        endM: (i + 1) * step,
        elapsedS: elapsed,
        gradePct: grade * 100,
        speedKph: (step * 3.6) / dt,
        targetWatts: power,
        headKph: split.headKph,
        crossKph: split.crossKph,
      });
    v = next;
  }
  for (const s of splits) s.speedKph = ((s.endM - s.startM) * 3.6) / s.timeS;
  return {
    segments: splits,
    trace,
    timeS: elapsed,
    averageWatts: work / elapsed,
    effortWatts: (fourth / elapsed) ** 0.25,
  };
}

export function raceCues(splits, turns) {
  const cues = [];
  for (const s of splits) {
    const prev = cues.at(-1);
    const marker = turns.find((t) => t.at > s.startM && t.at <= s.endM + 0.01);
    const merge =
      prev &&
      !prev.kind &&
      Math.max(prev.max, s.targetWatts) - Math.min(prev.min, s.targetWatts) <= 8 &&
      Math.sign(Math.round((prev.headKph || 0) / 5)) === Math.sign(Math.round((s.headKph || 0) / 5));
    const cue = merge ? prev : { ...s, timeS: 0, work: 0, min: s.targetWatts, max: s.targetWatts };
    const priorDistance = merge ? s.startM - cue.startM : 0,
      length = s.endM - s.startM;
    cue.gradePct = (cue.gradePct * priorDistance + s.gradePct * length) / (priorDistance + length);
    if (s.headKph != null) {
      cue.headKph = (cue.headKph * priorDistance + s.headKph * length) / (priorDistance + length);
      cue.crossKph = (cue.crossKph * priorDistance + s.crossKph * length) / (priorDistance + length);
    }
    cue.timeS += s.timeS;
    cue.work += s.targetWatts * s.timeS;
    cue.endM = s.endM;
    cue.elapsedS = s.elapsedS;
    cue.min = Math.min(cue.min, s.targetWatts);
    cue.max = Math.max(cue.max, s.targetWatts);
    cue.targetWatts = Math.round(cue.work / cue.timeS);
    cue.speedKph = ((cue.endM - cue.startM) * 3.6) / cue.timeS;
    if (marker) cue.kind = marker.kind;
    if (!merge) cues.push(cue);
  }
  return cues;
}
