// Fitness Max: the analysis behind the Lab, Today's cockpit and each ride's deep dive. Pure: no page, no network, no
// state of its own, so the same figures come out on every device and under node (.tools/tests/unit/fitness-max.test.mjs).
//
// Activities are as Progress takes them (app.js progActs): { id, name, start, sport, sum }, sum as load.js summarise
// makes it (moving, dist, ascent, np, iF, tss, avgPwr, avgHr, kj, curve { seconds: watts }, zones [7 power zones, secs],
// hrZones, drift). Days are local midnights in ms. Watts, seconds, metres and kilograms throughout.

export const DAY_MS = 86400000;
const finite = Number.isFinite;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const mean = (xs) => (xs.length ? sum(xs) / xs.length : null);
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => startOfDay(t + n * DAY_MS + 3600e3 * 3);
const rides = (acts) => acts.filter((a) => a.sport === "ride" && a.sum);

// ---- the power-duration model -------------------------------------------------------------------------------------
// The durations a rider's best efforts are kept for (load.js CURVE), and those the model draws.
export const DURATIONS = [5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600];
export const MODEL_AT = [1, 2, 3, 5, 8, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 900, 1200, 1800, 2400, 3600, 5400, 7200];

// Best power at each kept duration across activities between two times: { seconds: { w, id, start } }
export function bestCurve(acts, from = -Infinity, to = Infinity) {
  const out = {};
  for (const a of rides(acts)) {
    if (a.start < from || a.start >= to || !a.sum.curve) continue;
    for (const [k, w] of Object.entries(a.sum.curve)) if (finite(w) && w > (out[k]?.w || 0)) out[k] = { w, id: a.id, start: a.start, name: a.name };
  }
  return out;
}

// Least squares y = a + b·x: { a, b, r2, n }, or null with fewer than two points
export function linear(xs, ys) {
  const n = xs.length;
  if (n < 2) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  if (!sxx) return null;
  const b = sxy / sxx, a = my - b * mx;
  return { a, b, r2: syy ? (sxy * sxy) / (sxx * syy) : 1, n };
}
// Pearson's correlation of two series (pairs where both are numbers), or null
export function correlation(xs, ys) {
  const px = [], py = [];
  for (let i = 0; i < xs.length; i++) if (finite(xs[i]) && finite(ys[i])) { px.push(xs[i]); py.push(ys[i]); }
  const f = linear(px, py);
  return f ? Math.sign(f.b) * Math.sqrt(f.r2) : null;
}

// Critical power, W′ and peak power from a best-efforts curve ({ seconds: watts or { w } }), and the curve they imply.
// CP and W′ from the work-time line through the efforts from 2 to 20 minutes (Monod and Scherrer); peak power from the
// best 5 seconds; then Morton's three-parameter curve, P(t) = CP + W′ / (t + W′ / (Pmax − CP)), which bends to peak power
// at the short end, with a slow fall past half an hour (the "omni" models' log decay) fitted to the hour where it's known.
// → { cp, wPrime, pmax, decay, mftp, tte, frc, power(t), fit: r², points, sure } or null
export function powerModel(curve, { weight = null } = {}) {
  const at = (k) => { const v = curve?.[k]; return finite(v) ? v : finite(v?.w) ? v.w : null; };
  const pts = DURATIONS.map((t) => [t, at(t)]).filter(([, w]) => w > 0);
  const mid = pts.filter(([t]) => t >= 120 && t <= 1200);
  if (mid.length < 2) return null;
  const line = linear(mid.map(([t]) => t), mid.map(([t, w]) => t * w));
  if (!line || line.b <= 0) return null;
  let cp = line.b, wPrime = Math.max(2000, line.a);
  // (W′ outside what people have, 2 to 45 kJ, means the efforts weren't all-out: the line held, W′ brought in)
  if (wPrime > 45000) { wPrime = 45000; }
  const pmax = Math.max(at(5) || 0, at(15) || 0, cp * 1.8);
  const k = wPrime / Math.max(1, pmax - cp);
  const base = (t) => cp + wPrime / (t + k);
  // (the fall past half an hour: from the best hour where there is one, else the usual 2.5 % of CP for each doubling)
  const P1800 = base(1800), hour = at(3600);
  let decay = cp * 0.036;
  if (hour > 0 && hour < P1800) decay = clamp((P1800 - hour) / Math.log(2), cp * 0.01, cp * 0.2);
  const power = (t) => (t <= 1800 ? base(t) : base(1800) - decay * Math.log(t / 1800));
  const mftp = power(3600);
  // Time to exhaustion at mFTP: how long the rider's own curve has held it (between the kept durations, in log time)
  let tte = null;
  const sorted = pts.slice().sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < sorted.length; i++) {
    const [t, w] = sorted[i];
    if (w >= mftp * 0.995) tte = t;
    else if (i > 0 && sorted[i - 1][1] >= mftp * 0.995) {
      const [t0, w0] = sorted[i - 1], f = (w0 - mftp) / (w0 - w);
      tte = Math.round(Math.exp(Math.log(t0) + f * (Math.log(t) - Math.log(t0))));
      break;
    }
  }
  const resid = pts.map(([t, w]) => (power(t) - w) / w);
  const err = Math.sqrt(mean(resid.map((r) => r * r)));
  return {
    cp: Math.round(cp), wPrime: Math.round(wPrime), pmax: Math.round(pmax), decay, mftp: Math.round(mftp),
    tte, frc: Math.round(wPrime / 100) / 10, power, fit: line.r2, error: err, points: pts.length,
    sure: line.r2 > 0.98 && mid.length >= 3 && err < 0.08,
    wkg: weight > 0 ? Math.round((mftp / weight) * 100) / 100 : null,
  };
}

// ---- the power profile: what kind of rider ------------------------------------------------------------------------
// W/kg from untrained to world class at four abilities (Coggan's power profile, its two ends), each scored 0 to 100.
export const PROFILE = [
  { key: "sprint", t: 5, name: "Sprint", sub: "5 s", lo: 10.2, hi: 25.2 },
  { key: "anaerobic", t: 60, name: "Anaerobic", sub: "1 min", lo: 5.6, hi: 11.5 },
  { key: "vo2", t: 300, name: "VO₂ max", sub: "5 min", lo: 2.3, hi: 7.6 },
  { key: "threshold", t: 3600, name: "Threshold", sub: "FTP", lo: 1.9, hi: 6.4 },
];
const RANKS = [[90, "World class"], [78, "Exceptional"], [64, "Excellent"], [50, "Very good"], [36, "Good"], [22, "Moderate"], [10, "Fair"], [0, "Untrained"]];
export const rankOf = (score) => RANKS.find(([s]) => score >= s)[1];

// → { scores: [{ key, name, sub, wkg, score, rank }], type, line, strength, limiter } or null
export function phenotype(curve, weight, mftp = null) {
  if (!(weight > 0)) return null;
  const at = (k) => { const v = curve?.[k]; return finite(v) ? v : finite(v?.w) ? v.w : null; };
  const scores = PROFILE.map((p) => {
    const w = p.key === "threshold" ? (mftp || at(3600) || (at(1200) ? at(1200) * 0.95 : null)) : at(p.t);
    if (!(w > 0)) return { ...p, wkg: null, score: null, rank: null };
    const wkg = w / weight, score = clamp(((wkg - p.lo) / (p.hi - p.lo)) * 100, 0, 100);
    return { ...p, watts: Math.round(w), wkg: Math.round(wkg * 100) / 100, score: Math.round(score), rank: rankOf(score) };
  });
  const known = scores.filter((s) => s.score != null);
  if (known.length < 3) return { scores, type: null };
  const top = known.reduce((a, b) => (b.score > a.score ? b : a)), low = known.reduce((a, b) => (b.score < a.score ? b : a));
  const spread = top.score - low.score, avg = mean(known.map((s) => s.score));
  const by = Object.fromEntries(scores.map((s) => [s.key, s.score ?? avg]));
  let type, line;
  if (spread < 8) { type = "All-rounder"; line = "Even across the board: no ability holds the others back."; }
  else if (top.key === "sprint") { type = "Sprinter"; line = "Explosive: your best is the last few hundred metres."; }
  else if (top.key === "anaerobic") { type = by.sprint > by.threshold ? "Puncheur" : "Pursuiter"; line = type === "Puncheur" ? "Short, steep and savage: you win on the punchy climbs." : "You can hold a hard minute or three like few can."; }
  else if (top.key === "vo2") { type = "Pursuiter"; line = "A big engine for five-minute efforts: breakaways and short climbs."; }
  else { type = weight < 68 ? "Climber" : "Time-trialist"; line = type === "Climber" ? "Light and steady: long climbs at threshold are yours." : "Steady power for a long time: time trials and long breaks."; }
  const advice = {
    sprint: "Sprints: 6–8 × 10 s flat out from a rolling start, full recovery between.",
    anaerobic: "Anaerobic capacity: 4–6 × 1 min at 130–150 % FTP, 4 minutes easy between.",
    vo2: "VO₂ max: 30/15s or 5 × 4 min at 110–120 % FTP; the biggest lever on your ceiling.",
    threshold: "Threshold: 2 × 20 min at 95–100 % FTP, building to 2 × 30, plus sweet spot.",
  };
  return { scores, type, line, strength: top, limiter: low, spread, advice: advice[low.key] };
}

// ---- training load ------------------------------------------------------------------------------------------------
// Daily stress from activities: { day: tss }
export function dailyStress(acts, tssOf = (a) => a.sum?.tss || 0) {
  const out = {};
  for (const a of acts) { const t = tssOf(a); if (t > 0) { const d = startOfDay(a.start); out[d] = (out[d] || 0) + t; } }
  return out;
}
const KC = 1 - Math.exp(-1 / 42), KA = 1 - Math.exp(-1 / 7);
// Fitness (CTL), fatigue (ATL) and form (TSB, the morning's: before the day's training), day by day
export function loadSeries(daily, from, to) {
  const out = [];
  let ctl = 0, atl = 0;
  for (let d = startOfDay(from); d <= to; d = addDays(d, 1)) {
    const tss = daily[d] || 0, tsb = ctl - atl;
    ctl += (tss - ctl) * KC; atl += (tss - atl) * KA;
    out.push({ day: d, tss, ctl, atl, tsb });
  }
  return out;
}
// The series carried on through planned days ({ day: tss }), for `days` days after the last
export function forecast(series, planned = {}, days = 28) {
  const last = series.at(-1);
  if (!last) return [];
  let { ctl, atl } = last, d = last.day;
  const out = [];
  for (let i = 0; i < days; i++) {
    d = addDays(d, 1);
    const tss = planned[d] || 0, tsb = ctl - atl;
    ctl += (tss - ctl) * KC; atl += (tss - atl) * KA;
    out.push({ day: d, tss, ctl, atl, tsb, ahead: true });
  }
  return out;
}

// The week's warning lights from the load series (the last day today): ramp rate, acute:chronic ratio, monotony, strain
export function loadSignals(series) {
  if (series.length < 8) return null;
  const now = series.at(-1), wk = series.at(-8), last7 = series.slice(-7).map((x) => x.tss);
  const ramp = now.ctl - wk.ctl;
  const acwr = now.ctl > 1 ? now.atl / now.ctl : null;
  const m = mean(last7), sd = Math.sqrt(mean(last7.map((x) => (x - m) ** 2)));
  const monotony = sd > 0 ? m / sd : m > 0 ? 9.9 : 0;
  const weekTss = sum(last7), strain = weekTss * monotony;
  const tone = (v, ok, warn) => (v == null ? "info" : v <= ok ? "good" : v <= warn ? "warn" : "bad");
  return {
    ctl: now.ctl, atl: now.atl, tsb: now.ctl - now.atl, ramp, acwr, monotony, strain, weekTss,
    rampTone: ramp < -5 ? "info" : tone(ramp, 6, 8),
    acwrTone: acwr == null ? "info" : acwr < 0.8 ? "info" : acwr <= 1.3 ? "good" : acwr <= 1.5 ? "warn" : "bad",
    monotonyTone: tone(monotony, 1.5, 2),
    strainTone: tone(strain, 4000, 6000),
  };
}

// The day form is highest in a forecast (a taper's peak), and form on a given day
export function peakForm(ahead) {
  if (!ahead.length) return null;
  return ahead.reduce((a, b) => (b.tsb > a.tsb ? b : a));
}

// ---- intensity distribution ---------------------------------------------------------------------------------------
// The seven power zones folded into the three of the physiology (below the first threshold, between, above the second),
// and how the time splits: polarised, pyramidal or threshold, with Treff's polarisation index
export function intensity(acts, from = -Infinity, to = Infinity) {
  const z = [0, 0, 0, 0, 0, 0, 0];
  let hrOnly = 0;
  for (const a of acts) {
    if (a.start < from || a.start >= to || !a.sum) continue;
    if (a.sum.zones?.length === 7) a.sum.zones.forEach((v, i) => (z[i] += v || 0));
    else if (a.sum.hrZones?.length === 5) { const h = a.sum.hrZones; z[0] += h[0]; z[1] += h[1]; z[2] += h[2]; z[3] += h[3]; z[4] += h[4]; hrOnly++; }
  }
  const total = sum(z);
  if (!total) return null;
  const three = [z[0] + z[1], z[2] + z[3], z[4] + z[5] + z[6]].map((v) => v / total);
  const [a, b, c] = three;
  const pi = b > 0 && c > 0 ? Math.log10((a / b) * c * 100) : null;
  let model;
  if (a >= 0.88 && c < 0.04) model = "Base";
  else if (b >= a || b >= 0.35) model = "Threshold";
  else if (c > b && pi != null && pi > 2) model = "Polarised";
  else model = "Pyramidal";
  const said = {
    Base: "Almost all easy: an aerobic base. Fine for a block; add some intensity to keep the top end.",
    Threshold: "A lot of time in the middle. It feels productive but tires you without raising the ceiling as much.",
    Polarised: "Mostly easy, with real hard work: the split the best endurance athletes train with.",
    Pyramidal: "Mostly easy, a fair bit of tempo and threshold, a little very hard: a solid, sustainable split.",
  }[model];
  return { zones: z.map((v) => v / total), three, pi, model, said, hours: total / 3600, hrOnly };
}

// Weekly zone hours for the last n weeks (Monday to Sunday), oldest first: [{ week, zones: [7 hours], tss, hours }]
export function weeklyZones(acts, today, n = 12) {
  const monday = (t) => { const d = new Date(startOfDay(t)); return addDays(d.getTime(), -((d.getDay() + 6) % 7)); };
  const m0 = monday(today), out = [];
  for (let i = n - 1; i >= 0; i--) out.push({ week: addDays(m0, -7 * i), zones: [0, 0, 0, 0, 0, 0, 0], tss: 0, hours: 0, km: 0, rides: 0 });
  for (const a of acts) {
    if (!a.sum) continue;
    const w = out.find((x) => a.start >= x.week && a.start < addDays(x.week, 7));
    if (!w) continue;
    w.tss += a.sum.tss || 0; w.hours += (a.sum.moving || 0) / 3600; w.km += (a.sum.dist || 0) / 1000; w.rides++;
    if (a.sum.zones?.length === 7) a.sum.zones.forEach((v, i) => (w.zones[i] += (v || 0) / 3600));
  }
  return out;
}

// ---- the aerobic engine -------------------------------------------------------------------------------------------
// Efficiency factor (Normalized Power over average heart rate) on steady rides, and its trend
export function efficiency(acts, today, days = 120) {
  const pts = [];
  for (const a of rides(acts)) {
    const s = a.sum;
    if (a.start < today - days * DAY_MS || !(s.moving >= 1200 && s.avgHr > 70 && s.np > 0)) continue;
    if (s.iF && (s.iF < 0.5 || s.iF > 0.85)) continue;
    pts.push({ day: startOfDay(a.start), ef: s.np / s.avgHr, drift: finite(s.drift) ? s.drift : null, id: a.id });
  }
  pts.sort((a, b) => a.day - b.day);
  if (pts.length < 3) return { pts, trend: null };
  const fit = linear(pts.map((p) => (p.day - today) / DAY_MS), pts.map((p) => p.ef));
  const now = fit.a, then = fit.a - fit.b * Math.min(days, 56);
  const drifts = pts.filter((p) => p.drift != null);
  return {
    pts, fit, now, change: then > 0 ? (now - then) / then : null, per: Math.min(days, 56),
    drift: drifts.length >= 2 ? mean(drifts.slice(-5).map((p) => p.drift)) : null,
  };
}

// ---- progress towards a goal --------------------------------------------------------------------------------------
// The modelled FTP week by week over the last `weeks` (from the best efforts of the 90 days to each week's end)
export function ftpHistory(acts, today, weeks = 26, weight = null) {
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const end = addDays(today, -7 * i + 1), m = powerModel(bestCurve(acts, addDays(end, -90), end), { weight });
    out.push({ day: addDays(end, -1), mftp: m?.mftp ?? null, cp: m?.cp ?? null, wPrime: m?.wPrime ?? null, pmax: m?.pmax ?? null });
  }
  return out;
}
// When a target is reached at the recent rate: { rate (W a week), date or null, already, weeks }
export function goalEta(history, target, today) {
  const pts = history.filter((x) => x.mftp != null).slice(-12);
  if (pts.length < 3) return null;
  const now = pts.at(-1).mftp;
  if (now >= target) return { rate: 0, date: today, already: true, weeks: 0, now };
  const fit = linear(pts.map((x) => (x.day - today) / (7 * DAY_MS)), pts.map((x) => x.mftp));
  if (!fit) return null;
  const rate = fit.b, base = fit.a;
  if (rate <= 0.15) return { rate, date: null, already: false, weeks: null, now };
  const weeks = (target - base) / rate;
  return { rate, date: addDays(today, Math.round(weeks * 7)), already: false, weeks, now };
}

// ---- records ------------------------------------------------------------------------------------------------------
// New bests in the last `days` against everything before: [{ t, w, before, gain, id, start }], biggest gain first
export function newRecords(acts, today, days = 28) {
  const since = addDays(today, -days + 1), before = bestCurve(acts, -Infinity, since), recent = bestCurve(acts, since, Infinity);
  const out = [];
  for (const t of DURATIONS) {
    const r = recent[t], b = before[t];
    if (r && (!b || r.w > b.w)) out.push({ t, w: Math.round(r.w), before: b ? Math.round(b.w) : null, gain: b ? (r.w - b.w) / b.w : null, id: r.id, start: r.start, name: r.name });
  }
  return out.sort((a, b) => (b.gain ?? 1) - (a.gain ?? 1));
}

// ---- readiness ----------------------------------------------------------------------------------------------------
// A 0–100 reading of how ready you are to train hard today, from form, last night and how you said you feel
// (feel: { sleep, legs, mood } each 0 poor to 2 good; night: { hrv, lo, hi, sleep (s) } or null)
export function readiness({ tsb = 0, feel = null, night = null } = {}) {
  const parts = [];
  // (form: −30 or below none of it, +10 and above all, a little less again past +25, as staleness creeps in)
  const formScore = tsb > 25 ? 85 : clamp(((tsb + 30) / 40) * 100, 0, 100);
  parts.push({ key: "form", name: "Form", score: formScore, weight: 0.5, said: tsb >= 5 ? "Fresh" : tsb >= -10 ? "Steady" : tsb >= -25 ? "Loaded" : "Very tired" });
  if (feel && [feel.sleep, feel.legs, feel.mood].some((x) => x != null)) {
    const xs = [feel.sleep, feel.legs, feel.mood].filter((x) => x != null), s = (mean(xs) / 2) * 100;
    parts.push({ key: "feel", name: "How you feel", score: s, weight: 0.3, said: s >= 75 ? "Good" : s >= 40 ? "OK" : "Low" });
  }
  if (night?.hrv != null && night.lo != null && night.hi != null) {
    const mid = (night.lo + night.hi) / 2, half = Math.max(1, (night.hi - night.lo) / 2);
    const s = clamp(60 + ((night.hrv - mid) / half) * 30, 0, 100);
    parts.push({ key: "hrv", name: "HRV", score: s, weight: 0.3, said: night.hrv < night.lo ? "Below usual" : night.hrv > night.hi ? "Above usual" : "Usual" });
  }
  if (night?.sleep != null) {
    const h = night.sleep / 3600, s = clamp(((h - 5) / 3) * 100, 0, 100);
    parts.push({ key: "sleep", name: "Sleep", score: s, weight: 0.2, said: `${Math.floor(h)} h ${Math.round((h % 1) * 60)} m` });
  }
  const w = sum(parts.map((p) => p.weight)), score = Math.round(sum(parts.map((p) => p.score * p.weight)) / w);
  const call = score >= 75 ? { word: "Primed", line: "Ready for your hardest work." } : score >= 55 ? { word: "Ready", line: "Good to train as planned." }
    : score >= 35 ? { word: "Hold back", line: "Train, but keep the hard efforts short." } : { word: "Recover", line: "An easy spin or rest will pay back more today." };
  return { score, parts, ...call };
}

// ---- a ride, second by second -------------------------------------------------------------------------------------
// W′ balance through a ride (Skiba's integral, in its differential form: spent above CP, recovering below it in
// proportion to what's spent). pwr: watts a second. → { bal: Float32Array (J), min, minAt, matches: [{ at, depth, secs }], spent }
export function wPrimeBalance(pwr, cp, wPrime) {
  if (!pwr?.length || !(cp > 0) || !(wPrime > 0)) return null;
  const n = pwr.length, bal = new Float32Array(n);
  let w = wPrime, min = wPrime, minAt = 0, spent = 0;
  const matches = [];
  let inMatch = null;
  for (let i = 0; i < n; i++) {
    const p = finite(pwr[i]) ? pwr[i] : 0;
    if (p > cp) { w -= p - cp; spent += p - cp; }
    else w += ((cp - p) * (wPrime - w)) / wPrime;
    w = Math.min(wPrime, w);
    bal[i] = w;
    if (w < min) { min = w; minAt = i; }
    // (a match: an effort that takes W′ down by at least a fifth from where it began, until it's half back)
    if (p > cp) {
      if (!inMatch) inMatch = { at: i, top: w + (p - cp), low: w };
      inMatch.low = Math.min(inMatch.low, w);
    } else if (inMatch && w > inMatch.low + (inMatch.top - inMatch.low) * 0.5) {
      const depth = (inMatch.top - inMatch.low) / wPrime;
      if (depth >= 0.2) matches.push({ at: inMatch.at, depth, secs: i - inMatch.at, low: inMatch.low / wPrime });
      inMatch = null;
    }
  }
  if (inMatch) { const depth = (inMatch.top - inMatch.low) / wPrime; if (depth >= 0.2) matches.push({ at: inMatch.at, depth, secs: n - inMatch.at, low: inMatch.low / wPrime }); }
  return { bal, min, minAt, matches, spent, wPrime };
}

// Best power for each length after each amount of work done: fatigue resistance. pwr: watts a second.
// → [{ kj, best: { 60, 300, 1200 } }] for 0, 1000, 2000… kJ while there's at least the longest length left
export function fatigueResistance(pwr, steps = [0, 1000, 2000, 3000], lengths = [60, 300, 1200]) {
  if (!pwr?.length) return null;
  const n = pwr.length, cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + (finite(pwr[i]) ? pwr[i] : 0);
  const out = [];
  for (const kj of steps) {
    let from = 0;
    while (from < n && cum[from] / 1000 < kj) from++;
    if (n - from < Math.min(...lengths)) break;
    const best = {};
    for (const L of lengths) {
      if (n - from < L) { best[L] = null; continue; }
      let b = 0;
      for (let i = from; i + L <= n; i++) { const v = (cum[i + L] - cum[i]) / L; if (v > b) b = v; }
      best[L] = Math.round(b);
    }
    out.push({ kj, best });
  }
  return out;
}

// Aerobic decoupling: power over heart rate in the first half against the second (Pw:HR), as a percentage
export function decoupling(pwr, hr) {
  if (!pwr?.length || !hr?.length) return null;
  const n = Math.min(pwr.length, hr.length);
  if (n < 1200) return null;
  const half = (a, b) => { let p = 0, h = 0, c = 0; for (let i = a; i < b; i++) if (finite(pwr[i]) && pwr[i] > 0 && finite(hr[i]) && hr[i] > 50) { p += pwr[i]; h += hr[i]; c++; } return c > 300 ? p / h : null; };
  const a = half(0, n >> 1), b = half(n >> 1, n);
  return a && b ? ((a - b) / a) * 100 : null;
}

// A ride's verdict in a few words, from its figures and its W′ story
export function rideVerdict(sum, wbal, ftp) {
  if (!sum) return null;
  const iF = sum.iF ?? (sum.np && ftp ? sum.np / ftp : null), mins = (sum.moving || 0) / 60;
  let kind;
  if (iF == null) kind = mins > 150 ? "Long day out" : "Steady miles";
  else if (iF >= 0.95 && mins <= 75) kind = "Race-grade effort";
  else if (iF >= 0.88) kind = "Threshold session";
  else if (iF >= 0.8) kind = mins > 120 ? "Hard long ride" : "Tempo ride";
  else if (iF >= 0.65) kind = mins > 150 ? "Endurance day" : "Aerobic ride";
  else kind = "Recovery spin";
  const bits = [];
  if (wbal?.matches.length) bits.push(`${wbal.matches.length} ${wbal.matches.length === 1 ? "match" : "matches"} burned`);
  if (wbal) bits.push(`W′ down to ${Math.round((wbal.min / wbal.wPrime) * 100)}%`);
  if (sum.tss) bits.push(`${Math.round(sum.tss)} TSS`);
  return { kind, line: bits.join(" · ") };
}

// ---- explore ------------------------------------------------------------------------------------------------------
export const METRICS = [
  { key: "tss", name: "Training stress", unit: "TSS", agg: "sum", of: (s) => s.tss },
  { key: "hours", name: "Time", unit: "h", agg: "sum", of: (s) => (s.moving || 0) / 3600, dp: 1 },
  { key: "km", name: "Distance", unit: "km", agg: "sum", of: (s) => (s.dist || 0) / 1000 },
  { key: "climb", name: "Climbing", unit: "m", agg: "sum", of: (s) => s.ascent ?? s.asc },
  { key: "kj", name: "Work", unit: "kJ", agg: "sum", of: (s) => s.kj },
  { key: "np", name: "Normalized Power", unit: "W", agg: "mean", of: (s) => s.np },
  { key: "if", name: "Intensity", unit: "IF", agg: "mean", of: (s) => s.iF, dp: 2 },
  { key: "ef", name: "Efficiency", unit: "EF", agg: "mean", of: (s) => (s.np && s.avgHr ? s.np / s.avgHr : null), dp: 2 },
  { key: "hr", name: "Average heart rate", unit: "bpm", agg: "mean", of: (s) => s.avgHr },
  { key: "cad", name: "Cadence", unit: "rpm", agg: "mean", of: (s) => s.avgCad },
];
export const metricBy = (key) => METRICS.find((m) => m.key === key) || METRICS[0];
// A metric by week or month, oldest first: [{ at, v, n }], plus its 4-period rolling average and trend line
export function series(acts, key, { by = "week", n = 26, today = Date.now(), sport = "ride" } = {}) {
  const m = metricBy(key), out = [];
  const monday = (t) => { const d = new Date(startOfDay(t)); return addDays(d.getTime(), -((d.getDay() + 6) % 7)); };
  const first = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };
  let at = by === "week" ? monday(today) : first(today);
  const step = (t, k) => (by === "week" ? addDays(t, 7 * k) : (() => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth() + k, 1).getTime(); })());
  for (let i = n - 1; i >= 0; i--) out.push({ at: step(at, -i), vals: [] });
  for (const a of acts) {
    if (!a.sum || (sport && a.sport !== sport)) continue;
    const b = out.findLast((x) => a.start >= x.at);
    if (!b || a.start >= step(b.at, 1)) continue;
    const v = m.of(a.sum);
    if (finite(v)) b.vals.push(v);
  }
  const pts = out.map((b) => ({ at: b.at, n: b.vals.length, v: b.vals.length ? (m.agg === "sum" ? sum(b.vals) : mean(b.vals)) : m.agg === "sum" ? 0 : null }));
  const roll = pts.map((p, i) => { const w = pts.slice(Math.max(0, i - 3), i + 1).map((x) => x.v).filter(finite); return w.length ? mean(w) : null; });
  const idx = pts.map((_, i) => i).filter((i) => finite(pts[i].v));
  const fit = linear(idx, idx.map((i) => pts[i].v));
  return { metric: m, pts, roll, fit };
}
// Every ride as a point of two metrics, and how they go together
export function scatter(acts, xKey, yKey, { from = -Infinity } = {}) {
  const X = metricBy(xKey), Y = metricBy(yKey), pts = [];
  for (const a of rides(acts)) {
    if (a.start < from) continue;
    const x = X.of(a.sum), y = Y.of(a.sum);
    if (finite(x) && finite(y)) pts.push({ x, y, id: a.id, start: a.start, name: a.name });
  }
  const fit = linear(pts.map((p) => p.x), pts.map((p) => p.y));
  return { x: X, y: Y, pts, fit, r: fit ? Math.sign(fit.b) * Math.sqrt(fit.r2) : null };
}
// Stress each day for the last `weeks` weeks, Monday-aligned columns: [{ day, tss }] (for the year's heatmap)
export function heatmap(daily, today, weeks = 53) {
  const d = new Date(startOfDay(today)), mon = addDays(d.getTime(), -((d.getDay() + 6) % 7)), from = addDays(mon, -7 * (weeks - 1)), out = [];
  for (let t = from; t <= today; t = addDays(t, 1)) out.push({ day: t, tss: daily[t] || 0 });
  return out;
}
// Totals between two days, for the period cards: { rides, hours, km, climb, tss, kj }
export function totals(acts, from, to, sport = "ride") {
  const t = { rides: 0, hours: 0, km: 0, climb: 0, tss: 0, kj: 0 };
  for (const a of acts) {
    if (!a.sum || a.start < from || a.start >= to || (sport && a.sport !== sport)) continue;
    t.rides++; t.hours += (a.sum.moving || 0) / 3600; t.km += (a.sum.dist || 0) / 1000; t.climb += a.sum.ascent ?? a.sum.asc ?? 0; t.tss += a.sum.tss || 0; t.kj += a.sum.kj || 0;
  }
  return t;
}
// Days in a row with an activity, up to today (a rest day today doesn't break it yet)
export function streak(acts, today) {
  const days = new Set(acts.map((a) => startOfDay(a.start)));
  let d = days.has(today) ? today : addDays(today, -1), n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

// ---- insights -----------------------------------------------------------------------------------------------------
// Plain sentences worth knowing, most important first: [{ tone: good|warn|bad|info, kind, title, body, rank }]
export function insights({ acts, today, weight = null, ftp = null, series: ser = null, records = null, model = null, profile = null, eff = null, dist = null } = {}) {
  const out = [];
  const put = (rank, tone, kind, title, body) => out.push({ rank, tone, kind, title, body });
  const sig = ser ? loadSignals(ser) : null;
  if (sig) {
    if (sig.acwrTone === "bad") put(95, "bad", "load", "Load spike", `This week's load is ${sig.acwr.toFixed(2)}× what you're used to. Above 1.5 is where injuries and illness cluster: ease off for a few days.`);
    else if (sig.rampTone === "bad") put(90, "warn", "load", "Ramping fast", `Fitness up ${sig.ramp.toFixed(1)} in a week. More than 8 is hard to absorb; hold the next week level.`);
    if (sig.monotonyTone === "bad") put(70, "warn", "load", "Same every day", `Training monotony is ${sig.monotony.toFixed(1)}. Make the easy days easier and the hard days harder.`);
    if (sig.tsb < -30) put(88, "bad", "form", "Deep in the hole", `Form is ${Math.round(sig.tsb)}. Two easy days will do more than another hard one.`);
    else if (sig.tsb > 15 && sig.ctl > 30) put(60, "good", "form", "Fresh and fit", `Form is +${Math.round(sig.tsb)} with fitness at ${Math.round(sig.ctl)}: a good day to race or test.`);
    if (sig.ramp >= 2 && sig.ramp <= 6) put(40, "good", "load", "Building well", `Fitness up ${sig.ramp.toFixed(1)} this week: a ramp you can keep up.`);
  }
  for (const r of (records || []).slice(0, 2)) {
    const len = r.t < 60 ? `${r.t}-second` : r.t < 3600 ? `${r.t / 60}-minute` : "hour";
    put(r.gain != null ? 80 + Math.min(10, r.gain * 100) : 50, "good", "record", `New ${len} best`, `${r.w} W${r.before ? `, up from ${r.before} W (+${Math.round(r.gain * 1000) / 10}%)` : ""}${weight ? ` · ${(r.w / weight).toFixed(2)} W/kg` : ""}.`);
  }
  if (model && ftp) {
    const d = model.mftp - ftp;
    if (Math.abs(d) >= ftp * 0.03 && model.sure) put(75, d > 0 ? "good" : "warn", "ftp", d > 0 ? "FTP has moved up" : "FTP may be set high", `Your efforts model an FTP of ${model.mftp} W against the ${ftp} W you've set. ${d > 0 ? "Update it to train at the right watts." : "A test would settle it."}`);
  }
  if (profile?.type && profile.limiter) put(55, "info", "profile", `Limiter: ${profile.limiter.name.toLowerCase()}`, `You ride like a ${profile.type.toLowerCase()}. ${profile.advice}`);
  if (eff?.change != null) {
    const pc = eff.change * 100;
    if (pc >= 2) put(65, "good", "engine", "Aerobic engine growing", `Efficiency up ${pc.toFixed(1)}% in ${Math.round(eff.per / 7)} weeks: more watts for the same heartbeats.`);
    else if (pc <= -3) put(62, "warn", "engine", "Efficiency slipping", `Down ${Math.abs(pc).toFixed(1)}% in ${Math.round(eff.per / 7)} weeks. Fatigue, heat or illness show up here first.`);
    if (eff.drift != null && eff.drift > 5) put(45, "info", "engine", "Heart rate drifts late", `Long rides decouple by ${eff.drift.toFixed(1)}%. Under 5% means your endurance is there; more long Zone 2 gets you there.`);
  }
  if (dist?.model === "Threshold") put(58, "info", "intensity", "Too much middle", dist.said);
  else if (dist?.model === "Polarised") put(35, "good", "intensity", "Well polarised", dist.said);
  return out.sort((a, b) => b.rank - a.rank);
}

// ---- formatting kept with the maths, for the views ----------------------------------------------------------------
export const lenSaid = (t) => (t < 60 ? `${t}s` : t < 3600 ? `${Math.round(t / 60)}m` : `${Math.round((t / 3600) * 10) / 10}h`.replace(".0h", "h"));
