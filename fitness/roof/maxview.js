// Made by .tools/maxbundle.mjs from maxview.src.js and ../max-*.js: change those, then run node .tools/minify.mjs.
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// fitness/roof/maxview.src.js
import * as X from "./x.js";
import { FEEL as FEEL2, setFeel as setFeel2, feelNow as feelNow2, bindToday, sendableToday as todaySendable } from "./todayview.js";
import { createLiveRoutes } from "../routes-live.js";
import { routeTraining } from "../routes-training.js";

// fitness/max-host.js
var S;
var P;
var TODAY;
var U;
var WORKOUTS;
var h;
var icon;
var face;
var sportIcon;
var flatten;
var zoneOf;
var paceFor;
var measure;
var progActs;
var fitnessSeries;
var rh;
var rhDay;
var rhythmOn;
var rhythmSaid;
var plannedOn;
var wkById;
var addDays;
var mondayOf;
var startOfDay;
var actsOn;
var sumOf;
var load;
var perSecond;
var nightsSeries;
var dayShort;
var dayLetter;
var dayName;
var dist;
var store;
var redraw;
var keep;
var toast;
var wide;
var sheetW;
var openSheet;
var FEEL;
var setFeel;
var feelNow;
var go;
var recordRide;
var openWorkout;
var openDay;
var rhythmSetup;
var openWorkouts;
var openAct;
var upload;
var youMenu;
var numbers;
var download;
var src = null;
function sync() {
  if (!src) return;
  ({
    S,
    P,
    TODAY,
    U,
    WORKOUTS,
    h,
    icon,
    face,
    sportIcon,
    flatten,
    zoneOf,
    paceFor,
    measure,
    progActs,
    fitnessSeries,
    rh,
    rhDay,
    rhythmOn,
    rhythmSaid,
    plannedOn,
    wkById,
    addDays,
    mondayOf,
    startOfDay,
    actsOn,
    sumOf,
    load,
    perSecond,
    nightsSeries,
    dayShort,
    dayLetter,
    dayName,
    dist,
    store,
    redraw,
    keep,
    toast,
    wide,
    sheetW,
    openSheet,
    FEEL,
    setFeel,
    feelNow,
    go,
    recordRide,
    openWorkout,
    openDay,
    rhythmSetup,
    openWorkouts,
    openAct,
    upload,
    youMenu,
    numbers,
    download
  } = src);
}
function setHost(o) {
  src = o;
  sync();
}

// fitness/max-model.js
var max_model_exports = {};
__export(max_model_exports, {
  DAY_MS: () => DAY_MS,
  DURATIONS: () => DURATIONS,
  METRICS: () => METRICS,
  MODEL_AT: () => MODEL_AT,
  PROFILE: () => PROFILE,
  bestCurve: () => bestCurve,
  correlation: () => correlation,
  dailyStress: () => dailyStress,
  decoupling: () => decoupling,
  efficiency: () => efficiency,
  fatigueResistance: () => fatigueResistance,
  forecast: () => forecast,
  ftpHistory: () => ftpHistory,
  goalEta: () => goalEta,
  heatmap: () => heatmap,
  insights: () => insights,
  intensity: () => intensity,
  lenSaid: () => lenSaid,
  linear: () => linear,
  loadSeries: () => loadSeries,
  loadSignals: () => loadSignals,
  metricBy: () => metricBy,
  newRecords: () => newRecords,
  peakForm: () => peakForm,
  phenotype: () => phenotype,
  powerModel: () => powerModel,
  rankOf: () => rankOf,
  readiness: () => readiness,
  rideVerdict: () => rideVerdict,
  scatter: () => scatter,
  series: () => series,
  streak: () => streak,
  totals: () => totals,
  wPrimeBalance: () => wPrimeBalance,
  weeklyZones: () => weeklyZones
});
var DAY_MS = 864e5;
var finite = Number.isFinite;
var clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
var sum = (xs) => xs.reduce((a, b) => a + b, 0);
var mean = (xs) => xs.length ? sum(xs) / xs.length : null;
var startOfDay2 = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
var addDays2 = (t, n) => startOfDay2(t + n * DAY_MS + 36e5 * 3);
var rides = (acts) => acts.filter((a) => a.sport === "ride" && a.sum);
var DURATIONS = [5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600];
var MODEL_AT = [1, 2, 3, 5, 8, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600, 900, 1200, 1800, 2400, 3600, 5400, 7200];
function bestCurve(acts, from = -Infinity, to = Infinity) {
  const out = {};
  for (const a of rides(acts)) {
    if (a.start < from || a.start >= to || !a.sum.curve) continue;
    for (const [k, w] of Object.entries(a.sum.curve)) if (finite(w) && w > (out[k]?.w || 0)) out[k] = { w, id: a.id, start: a.start, name: a.name };
  }
  return out;
}
function linear(xs, ys) {
  const n = xs.length;
  if (n < 2) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  if (!sxx) return null;
  const b = sxy / sxx, a = my - b * mx;
  return { a, b, r2: syy ? sxy * sxy / (sxx * syy) : 1, n };
}
function correlation(xs, ys) {
  const px = [], py = [];
  for (let i = 0; i < xs.length; i++) if (finite(xs[i]) && finite(ys[i])) {
    px.push(xs[i]);
    py.push(ys[i]);
  }
  const f = linear(px, py);
  return f ? Math.sign(f.b) * Math.sqrt(f.r2) : null;
}
function powerModel(curve, { weight = null } = {}) {
  const at = (k2) => {
    const v = curve?.[k2];
    return finite(v) ? v : finite(v?.w) ? v.w : null;
  };
  const pts = DURATIONS.map((t) => [t, at(t)]).filter(([, w]) => w > 0);
  const mid = pts.filter(([t]) => t >= 120 && t <= 1200);
  if (mid.length < 2) return null;
  const line = linear(mid.map(([t]) => t), mid.map(([t, w]) => t * w));
  if (!line || line.b <= 0) return null;
  let cp = line.b, wPrime = Math.max(2e3, line.a);
  if (wPrime > 45e3) {
    wPrime = 45e3;
  }
  const pmax = Math.max(at(5) || 0, at(15) || 0, cp * 1.8);
  const k = wPrime / Math.max(1, pmax - cp);
  const base = (t) => cp + wPrime / (t + k);
  const P1800 = base(1800), hour = at(3600);
  let decay = cp * 0.036;
  if (hour > 0 && hour < P1800) decay = clamp((P1800 - hour) / Math.log(2), cp * 0.01, cp * 0.2);
  const power = (t) => t <= 1800 ? base(t) : base(1800) - decay * Math.log(t / 1800);
  const mftp = power(3600);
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
    cp: Math.round(cp),
    wPrime: Math.round(wPrime),
    pmax: Math.round(pmax),
    decay,
    mftp: Math.round(mftp),
    tte,
    frc: Math.round(wPrime / 100) / 10,
    power,
    fit: line.r2,
    error: err,
    points: pts.length,
    sure: line.r2 > 0.98 && mid.length >= 3 && err < 0.08,
    wkg: weight > 0 ? Math.round(mftp / weight * 100) / 100 : null
  };
}
var PROFILE = [
  { key: "sprint", t: 5, name: "Sprint", sub: "5 s", lo: 10.2, hi: 25.2 },
  { key: "anaerobic", t: 60, name: "Anaerobic", sub: "1 min", lo: 5.6, hi: 11.5 },
  { key: "vo2", t: 300, name: "VO₂ max", sub: "5 min", lo: 2.3, hi: 7.6 },
  { key: "threshold", t: 3600, name: "Threshold", sub: "FTP", lo: 1.9, hi: 6.4 }
];
var RANKS = [[90, "World class"], [78, "Exceptional"], [64, "Excellent"], [50, "Very good"], [36, "Good"], [22, "Moderate"], [10, "Fair"], [0, "Untrained"]];
var rankOf = (score) => RANKS.find(([s2]) => score >= s2)[1];
function phenotype(curve, weight, mftp = null) {
  if (!(weight > 0)) return null;
  const at = (k) => {
    const v = curve?.[k];
    return finite(v) ? v : finite(v?.w) ? v.w : null;
  };
  const scores = PROFILE.map((p) => {
    const w = p.key === "threshold" ? mftp || at(3600) || (at(1200) ? at(1200) * 0.95 : null) : at(p.t);
    if (!(w > 0)) return { ...p, wkg: null, score: null, rank: null };
    const wkg = w / weight, score = clamp((wkg - p.lo) / (p.hi - p.lo) * 100, 0, 100);
    return { ...p, watts: Math.round(w), wkg: Math.round(wkg * 100) / 100, score: Math.round(score), rank: rankOf(score) };
  });
  const known = scores.filter((s2) => s2.score != null);
  if (known.length < 3) return { scores, type: null };
  const top2 = known.reduce((a, b) => b.score > a.score ? b : a), low = known.reduce((a, b) => b.score < a.score ? b : a);
  const spread = top2.score - low.score, avg = mean(known.map((s2) => s2.score));
  const by = Object.fromEntries(scores.map((s2) => [s2.key, s2.score ?? avg]));
  let type, line;
  if (spread < 8) {
    type = "All-rounder";
    line = "Even across the board: no ability holds the others back.";
  } else if (top2.key === "sprint") {
    type = "Sprinter";
    line = "Explosive: your best is the last few hundred metres.";
  } else if (top2.key === "anaerobic") {
    type = by.sprint > by.threshold ? "Puncheur" : "Pursuiter";
    line = type === "Puncheur" ? "Short, steep and savage: you win on the punchy climbs." : "You can hold a hard minute or three like few can.";
  } else if (top2.key === "vo2") {
    type = "Pursuiter";
    line = "A big engine for five-minute efforts: breakaways and short climbs.";
  } else {
    type = weight < 68 ? "Climber" : "Time-trialist";
    line = type === "Climber" ? "Light and steady: long climbs at threshold are yours." : "Steady power for a long time: time trials and long breaks.";
  }
  const advice = {
    sprint: "Sprints: 6–8 × 10 s flat out from a rolling start, full recovery between.",
    anaerobic: "Anaerobic capacity: 4–6 × 1 min at 130–150 % FTP, 4 minutes easy between.",
    vo2: "VO₂ max: 30/15s or 5 × 4 min at 110–120 % FTP; the biggest lever on your ceiling.",
    threshold: "Threshold: 2 × 20 min at 95–100 % FTP, building to 2 × 30, plus sweet spot."
  };
  return { scores, type, line, strength: top2, limiter: low, spread, advice: advice[low.key] };
}
function dailyStress(acts, tssOf = (a) => a.sum?.tss || 0) {
  const out = {};
  for (const a of acts) {
    const t = tssOf(a);
    if (t > 0) {
      const d = startOfDay2(a.start);
      out[d] = (out[d] || 0) + t;
    }
  }
  return out;
}
var KC = 1 - Math.exp(-1 / 42);
var KA = 1 - Math.exp(-1 / 7);
function loadSeries(daily, from, to) {
  const out = [];
  let ctl = 0, atl = 0;
  for (let d = startOfDay2(from); d <= to; d = addDays2(d, 1)) {
    const tss = daily[d] || 0, tsb = ctl - atl;
    ctl += (tss - ctl) * KC;
    atl += (tss - atl) * KA;
    out.push({ day: d, tss, ctl, atl, tsb });
  }
  return out;
}
function forecast(series2, planned = {}, days = 28) {
  const last = series2.at(-1);
  if (!last) return [];
  let { ctl, atl } = last, d = last.day;
  const out = [];
  for (let i = 0; i < days; i++) {
    d = addDays2(d, 1);
    const tss = planned[d] || 0, tsb = ctl - atl;
    ctl += (tss - ctl) * KC;
    atl += (tss - atl) * KA;
    out.push({ day: d, tss, ctl, atl, tsb, ahead: true });
  }
  return out;
}
function loadSignals(series2) {
  if (series2.length < 8) return null;
  const now = series2.at(-1), wk = series2.at(-8), last7 = series2.slice(-7).map((x) => x.tss);
  const ramp = now.ctl - wk.ctl;
  const acwr = now.ctl > 1 ? now.atl / now.ctl : null;
  const m = mean(last7), sd = Math.sqrt(mean(last7.map((x) => (x - m) ** 2)));
  const monotony = sd > 0 ? m / sd : m > 0 ? 9.9 : 0;
  const weekTss = sum(last7), strain = weekTss * monotony;
  const tone = (v, ok, warn) => v == null ? "info" : v <= ok ? "good" : v <= warn ? "warn" : "bad";
  return {
    ctl: now.ctl,
    atl: now.atl,
    tsb: now.ctl - now.atl,
    ramp,
    acwr,
    monotony,
    strain,
    weekTss,
    rampTone: ramp < -5 ? "info" : tone(ramp, 6, 8),
    acwrTone: acwr == null ? "info" : acwr < 0.8 ? "info" : acwr <= 1.3 ? "good" : acwr <= 1.5 ? "warn" : "bad",
    monotonyTone: tone(monotony, 1.5, 2),
    strainTone: tone(strain, 4e3, 6e3)
  };
}
function peakForm(ahead) {
  if (!ahead.length) return null;
  return ahead.reduce((a, b) => b.tsb > a.tsb ? b : a);
}
function intensity(acts, from = -Infinity, to = Infinity) {
  const z = [0, 0, 0, 0, 0, 0, 0];
  let hrOnly = 0;
  for (const a2 of acts) {
    if (a2.start < from || a2.start >= to || !a2.sum) continue;
    if (a2.sum.zones?.length === 7) a2.sum.zones.forEach((v, i) => z[i] += v || 0);
    else if (a2.sum.hrZones?.length === 5) {
      const h3 = a2.sum.hrZones;
      z[0] += h3[0];
      z[1] += h3[1];
      z[2] += h3[2];
      z[3] += h3[3];
      z[4] += h3[4];
      hrOnly++;
    }
  }
  const total = sum(z);
  if (!total) return null;
  const three = [z[0] + z[1], z[2] + z[3], z[4] + z[5] + z[6]].map((v) => v / total);
  const [a, b, c] = three;
  const pi = b > 0 && c > 0 ? Math.log10(a / b * c * 100) : null;
  let model;
  if (a >= 0.88 && c < 0.04) model = "Base";
  else if (b >= a || b >= 0.35) model = "Threshold";
  else if (c > b && pi != null && pi > 2) model = "Polarised";
  else model = "Pyramidal";
  const said = {
    Base: "Almost all easy: an aerobic base. Fine for a block; add some intensity to keep the top end.",
    Threshold: "A lot of time in the middle. It feels productive but tires you without raising the ceiling as much.",
    Polarised: "Mostly easy, with real hard work: the split the best endurance athletes train with.",
    Pyramidal: "Mostly easy, a fair bit of tempo and threshold, a little very hard: a solid, sustainable split."
  }[model];
  return { zones: z.map((v) => v / total), three, pi, model, said, hours: total / 3600, hrOnly };
}
function weeklyZones(acts, today, n = 12) {
  const monday = (t) => {
    const d = new Date(startOfDay2(t));
    return addDays2(d.getTime(), -((d.getDay() + 6) % 7));
  };
  const m0 = monday(today), out = [];
  for (let i = n - 1; i >= 0; i--) out.push({ week: addDays2(m0, -7 * i), zones: [0, 0, 0, 0, 0, 0, 0], tss: 0, hours: 0, km: 0, rides: 0 });
  for (const a of acts) {
    if (!a.sum) continue;
    const w = out.find((x) => a.start >= x.week && a.start < addDays2(x.week, 7));
    if (!w) continue;
    w.tss += a.sum.tss || 0;
    w.hours += (a.sum.moving || 0) / 3600;
    w.km += (a.sum.dist || 0) / 1e3;
    w.rides++;
    if (a.sum.zones?.length === 7) a.sum.zones.forEach((v, i) => w.zones[i] += (v || 0) / 3600);
  }
  return out;
}
function efficiency(acts, today, days = 120) {
  const pts = [];
  for (const a of rides(acts)) {
    const s2 = a.sum;
    if (a.start < today - days * DAY_MS || !(s2.moving >= 1200 && s2.avgHr > 70 && s2.np > 0)) continue;
    if (s2.iF && (s2.iF < 0.5 || s2.iF > 0.85)) continue;
    pts.push({ day: startOfDay2(a.start), ef: s2.np / s2.avgHr, drift: finite(s2.drift) ? s2.drift : null, id: a.id });
  }
  pts.sort((a, b) => a.day - b.day);
  if (pts.length < 3) return { pts, trend: null };
  const fit = linear(pts.map((p) => (p.day - today) / DAY_MS), pts.map((p) => p.ef));
  const now = fit.a, then = fit.a - fit.b * Math.min(days, 56);
  const drifts = pts.filter((p) => p.drift != null);
  return {
    pts,
    fit,
    now,
    change: then > 0 ? (now - then) / then : null,
    per: Math.min(days, 56),
    drift: drifts.length >= 2 ? mean(drifts.slice(-5).map((p) => p.drift)) : null
  };
}
function ftpHistory(acts, today, weeks = 26, weight = null) {
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const end = addDays2(today, -7 * i + 1), m = powerModel(bestCurve(acts, addDays2(end, -90), end), { weight });
    out.push({ day: addDays2(end, -1), mftp: m?.mftp ?? null, cp: m?.cp ?? null, wPrime: m?.wPrime ?? null, pmax: m?.pmax ?? null });
  }
  return out;
}
function goalEta(past, target, today) {
  const pts = past.filter((x) => x.mftp != null).slice(-12);
  if (pts.length < 3) return null;
  const now = pts.at(-1).mftp;
  if (now >= target) return { rate: 0, date: today, already: true, weeks: 0, now };
  const fit = linear(pts.map((x) => (x.day - today) / (7 * DAY_MS)), pts.map((x) => x.mftp));
  if (!fit) return null;
  const rate = fit.b, base = fit.a;
  if (rate <= 0.15) return { rate, date: null, already: false, weeks: null, now };
  const weeks = (target - base) / rate;
  return { rate, date: addDays2(today, Math.round(weeks * 7)), already: false, weeks, now };
}
function newRecords(acts, today, days = 28) {
  const since = addDays2(today, -days + 1), before = bestCurve(acts, -Infinity, since), recent = bestCurve(acts, since, Infinity);
  const out = [];
  for (const t of DURATIONS) {
    const r = recent[t], b = before[t];
    if (r && (!b || r.w > b.w)) out.push({ t, w: Math.round(r.w), before: b ? Math.round(b.w) : null, gain: b ? (r.w - b.w) / b.w : null, id: r.id, start: r.start, name: r.name });
  }
  return out.sort((a, b) => (b.gain ?? 1) - (a.gain ?? 1));
}
function readiness({ tsb = 0, feel = null, night = null } = {}) {
  const parts = [];
  const formScore = tsb > 25 ? 85 : clamp((tsb + 30) / 40 * 100, 0, 100);
  parts.push({ key: "form", name: "Form", score: formScore, weight: 0.5, said: tsb >= 5 ? "Fresh" : tsb >= -10 ? "Steady" : tsb >= -25 ? "Loaded" : "Very tired" });
  if (feel && [feel.sleep, feel.legs, feel.mood].some((x) => x != null)) {
    const xs = [feel.sleep, feel.legs, feel.mood].filter((x) => x != null), s2 = mean(xs) / 2 * 100;
    parts.push({ key: "feel", name: "How you feel", score: s2, weight: 0.3, said: s2 >= 75 ? "Good" : s2 >= 40 ? "OK" : "Low" });
  }
  if (night?.hrv != null && night.lo != null && night.hi != null) {
    const mid = (night.lo + night.hi) / 2, half = Math.max(1, (night.hi - night.lo) / 2);
    const s2 = clamp(60 + (night.hrv - mid) / half * 30, 0, 100);
    parts.push({ key: "hrv", name: "HRV", score: s2, weight: 0.3, said: night.hrv < night.lo ? "Below usual" : night.hrv > night.hi ? "Above usual" : "Usual" });
  }
  if (night?.sleep != null) {
    const h3 = night.sleep / 3600, s2 = clamp((h3 - 5) / 3 * 100, 0, 100);
    parts.push({ key: "sleep", name: "Sleep", score: s2, weight: 0.2, said: `${Math.floor(h3)} h ${Math.round(h3 % 1 * 60)} m` });
  }
  const w = sum(parts.map((p) => p.weight)), score = Math.round(sum(parts.map((p) => p.score * p.weight)) / w);
  const call = score >= 75 ? { word: "Primed", line: "Ready for your hardest work." } : score >= 55 ? { word: "Ready", line: "Good to train as planned." } : score >= 35 ? { word: "Hold back", line: "Train, but keep the hard efforts short." } : { word: "Recover", line: "An easy spin or rest will pay back more today." };
  return { score, parts, ...call };
}
function wPrimeBalance(pwr, cp, wPrime) {
  if (!pwr?.length || !(cp > 0) || !(wPrime > 0)) return null;
  const n = pwr.length, bal = new Float32Array(n);
  let w = wPrime, min = wPrime, minAt = 0, spent = 0;
  const matches = [];
  let inMatch = null;
  for (let i = 0; i < n; i++) {
    const p = finite(pwr[i]) ? pwr[i] : 0;
    if (p > cp) {
      w -= p - cp;
      spent += p - cp;
    } else w += (cp - p) * (wPrime - w) / wPrime;
    w = Math.min(wPrime, w);
    bal[i] = w;
    if (w < min) {
      min = w;
      minAt = i;
    }
    if (p > cp) {
      if (!inMatch) inMatch = { at: i, top: w + (p - cp), low: w };
      inMatch.low = Math.min(inMatch.low, w);
    } else if (inMatch && w > inMatch.low + (inMatch.top - inMatch.low) * 0.5) {
      const depth = (inMatch.top - inMatch.low) / wPrime;
      if (depth >= 0.2) matches.push({ at: inMatch.at, depth, secs: i - inMatch.at, low: inMatch.low / wPrime });
      inMatch = null;
    }
  }
  if (inMatch) {
    const depth = (inMatch.top - inMatch.low) / wPrime;
    if (depth >= 0.2) matches.push({ at: inMatch.at, depth, secs: n - inMatch.at, low: inMatch.low / wPrime });
  }
  return { bal, min, minAt, matches, spent, wPrime };
}
function fatigueResistance(pwr, steps = [0, 1e3, 2e3, 3e3], lengths = [60, 300, 1200]) {
  if (!pwr?.length) return null;
  const n = pwr.length, cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + (finite(pwr[i]) ? pwr[i] : 0);
  const out = [];
  for (const kj of steps) {
    let from = 0;
    while (from < n && cum[from] / 1e3 < kj) from++;
    if (n - from < Math.min(...lengths)) break;
    const best = {};
    for (const L of lengths) {
      if (n - from < L) {
        best[L] = null;
        continue;
      }
      let b = 0;
      for (let i = from; i + L <= n; i++) {
        const v = (cum[i + L] - cum[i]) / L;
        if (v > b) b = v;
      }
      best[L] = Math.round(b);
    }
    out.push({ kj, best });
  }
  return out;
}
function decoupling(pwr, hr) {
  if (!pwr?.length || !hr?.length) return null;
  const n = Math.min(pwr.length, hr.length);
  if (n < 1200) return null;
  const half = (a2, b2) => {
    let p = 0, h3 = 0, c = 0;
    for (let i = a2; i < b2; i++) if (finite(pwr[i]) && pwr[i] > 0 && finite(hr[i]) && hr[i] > 50) {
      p += pwr[i];
      h3 += hr[i];
      c++;
    }
    return c > 300 ? p / h3 : null;
  };
  const a = half(0, n >> 1), b = half(n >> 1, n);
  return a && b ? (a - b) / a * 100 : null;
}
function rideVerdict(sum2, wbal, ftp) {
  if (!sum2) return null;
  const iF = sum2.iF ?? (sum2.np && ftp ? sum2.np / ftp : null), mins = (sum2.moving || 0) / 60;
  let kind;
  if (iF == null) kind = mins > 150 ? "Long day out" : "Steady miles";
  else if (iF >= 0.95 && mins <= 75) kind = "Race-grade effort";
  else if (iF >= 0.88) kind = "Threshold session";
  else if (iF >= 0.8) kind = mins > 120 ? "Hard long ride" : "Tempo ride";
  else if (iF >= 0.65) kind = mins > 150 ? "Endurance day" : "Aerobic ride";
  else kind = "Recovery spin";
  const bits = [];
  if (wbal?.matches.length) bits.push(`${wbal.matches.length} ${wbal.matches.length === 1 ? "match" : "matches"} burned`);
  if (wbal) bits.push(`W′ down to ${Math.round(wbal.min / wbal.wPrime * 100)}%`);
  if (sum2.tss) bits.push(`${Math.round(sum2.tss)} TSS`);
  return { kind, line: bits.join(" · ") };
}
var METRICS = [
  { key: "tss", name: "Training stress", unit: "TSS", agg: "sum", of: (s2) => s2.tss },
  { key: "hours", name: "Time", unit: "h", agg: "sum", of: (s2) => (s2.moving || 0) / 3600, dp: 1 },
  { key: "km", name: "Distance", unit: "km", agg: "sum", of: (s2) => (s2.dist || 0) / 1e3 },
  { key: "climb", name: "Climbing", unit: "m", agg: "sum", of: (s2) => s2.ascent ?? s2.asc },
  { key: "kj", name: "Work", unit: "kJ", agg: "sum", of: (s2) => s2.kj },
  { key: "np", name: "Normalized Power", unit: "W", agg: "mean", of: (s2) => s2.np },
  { key: "if", name: "Intensity", unit: "IF", agg: "mean", of: (s2) => s2.iF, dp: 2 },
  { key: "ef", name: "Efficiency", unit: "EF", agg: "mean", of: (s2) => s2.np && s2.avgHr ? s2.np / s2.avgHr : null, dp: 2 },
  { key: "hr", name: "Average heart rate", unit: "bpm", agg: "mean", of: (s2) => s2.avgHr },
  { key: "cad", name: "Cadence", unit: "rpm", agg: "mean", of: (s2) => s2.avgCad }
];
var metricBy = (key) => METRICS.find((m) => m.key === key) || METRICS[0];
function series(acts, key, { by = "week", n = 26, today = Date.now(), sport = "ride" } = {}) {
  const m = metricBy(key), out = [];
  const monday = (t) => {
    const d = new Date(startOfDay2(t));
    return addDays2(d.getTime(), -((d.getDay() + 6) % 7));
  };
  const first = (t) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  };
  let at = by === "week" ? monday(today) : first(today);
  const step = (t, k) => by === "week" ? addDays2(t, 7 * k) : (() => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth() + k, 1).getTime();
  })();
  for (let i = n - 1; i >= 0; i--) out.push({ at: step(at, -i), vals: [] });
  for (const a of acts) {
    if (!a.sum || sport && a.sport !== sport) continue;
    const b = out.findLast((x) => a.start >= x.at);
    if (!b || a.start >= step(b.at, 1)) continue;
    const v = m.of(a.sum);
    if (finite(v)) b.vals.push(v);
  }
  const pts = out.map((b) => ({ at: b.at, n: b.vals.length, v: b.vals.length ? m.agg === "sum" ? sum(b.vals) : mean(b.vals) : m.agg === "sum" ? 0 : null }));
  const roll = pts.map((p, i) => {
    const w = pts.slice(Math.max(0, i - 3), i + 1).map((x) => x.v).filter(finite);
    return w.length ? mean(w) : null;
  });
  const idx = pts.map((_, i) => i).filter((i) => finite(pts[i].v));
  const fit = linear(idx, idx.map((i) => pts[i].v));
  return { metric: m, pts, roll, fit };
}
function scatter(acts, xKey, yKey, { from = -Infinity } = {}) {
  const X2 = metricBy(xKey), Y = metricBy(yKey), pts = [];
  for (const a of rides(acts)) {
    if (a.start < from) continue;
    const x = X2.of(a.sum), y = Y.of(a.sum);
    if (finite(x) && finite(y)) pts.push({ x, y, id: a.id, start: a.start, name: a.name });
  }
  const fit = linear(pts.map((p) => p.x), pts.map((p) => p.y));
  return { x: X2, y: Y, pts, fit, r: fit ? Math.sign(fit.b) * Math.sqrt(fit.r2) : null };
}
function heatmap(daily, today, weeks = 53) {
  const d = new Date(startOfDay2(today)), mon = addDays2(d.getTime(), -((d.getDay() + 6) % 7)), from = addDays2(mon, -7 * (weeks - 1)), out = [];
  for (let t = from; t <= today; t = addDays2(t, 1)) out.push({ day: t, tss: daily[t] || 0 });
  return out;
}
function totals(acts, from, to, sport = "ride") {
  const t = { rides: 0, hours: 0, km: 0, climb: 0, tss: 0, kj: 0 };
  for (const a of acts) {
    if (!a.sum || a.start < from || a.start >= to || sport && a.sport !== sport) continue;
    t.rides++;
    t.hours += (a.sum.moving || 0) / 3600;
    t.km += (a.sum.dist || 0) / 1e3;
    t.climb += a.sum.ascent ?? a.sum.asc ?? 0;
    t.tss += a.sum.tss || 0;
    t.kj += a.sum.kj || 0;
  }
  return t;
}
function streak(acts, today) {
  const days = new Set(acts.map((a) => startOfDay2(a.start)));
  let d = days.has(today) ? today : addDays2(today, -1), n = 0;
  while (days.has(d)) {
    n++;
    d = addDays2(d, -1);
  }
  return n;
}
function insights({ acts, today, weight = null, ftp = null, series: ser = null, records = null, model = null, profile: profile2 = null, eff = null, dist: dist3 = null } = {}) {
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
    put(r.gain != null ? 80 + Math.min(10, r.gain * 100) : 50, "good", "record", `New ${len} best`, `${r.w} W${r.before ? `, up from ${r.before} W (+${Math.round(r.gain * 1e3) / 10}%)` : ""}${weight ? ` · ${(r.w / weight).toFixed(2)} W/kg` : ""}.`);
  }
  if (model && ftp) {
    const d = model.mftp - ftp;
    if (Math.abs(d) >= ftp * 0.03 && model.sure) put(75, d > 0 ? "good" : "warn", "ftp", d > 0 ? "FTP has moved up" : "FTP may be set high", `Your efforts model an FTP of ${model.mftp} W against the ${ftp} W you've set. ${d > 0 ? "Update it to train at the right watts." : "A test would settle it."}`);
  }
  if (profile2?.type && profile2.limiter) put(55, "info", "profile", `Limiter: ${profile2.limiter.name.toLowerCase()}`, `You ride like a ${profile2.type.toLowerCase()}. ${profile2.advice}`);
  if (eff?.change != null) {
    const pc = eff.change * 100;
    if (pc >= 2) put(65, "good", "engine", "Aerobic engine growing", `Efficiency up ${pc.toFixed(1)}% in ${Math.round(eff.per / 7)} weeks: more watts for the same heartbeats.`);
    else if (pc <= -3) put(62, "warn", "engine", "Efficiency slipping", `Down ${Math.abs(pc).toFixed(1)}% in ${Math.round(eff.per / 7)} weeks. Fatigue, heat or illness show up here first.`);
    if (eff.drift != null && eff.drift > 5) put(45, "info", "engine", "Heart rate drifts late", `Long rides decouple by ${eff.drift.toFixed(1)}%. Under 5% means your endurance is there; more long Zone 2 gets you there.`);
  }
  if (dist3?.model === "Threshold") put(58, "info", "intensity", "Too much middle", dist3.said);
  else if (dist3?.model === "Polarised") put(35, "good", "intensity", "Well polarised", dist3.said);
  return out.sort((a, b) => b.rank - a.rank);
}
var lenSaid = (t) => t < 60 ? `${t}s` : t < 3600 ? `${Math.round(t / 60)}m` : `${Math.round(t / 3600 * 10) / 10}h`.replace(".0h", "h");

// fitness/max-charts.js
var NS = "http://www.w3.org/2000/svg";
var finite2 = Number.isFinite;
function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) el.setAttribute(k, v === true ? "" : String(v));
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(typeof k === "string" ? document.createTextNode(k) : k);
  return el;
}
var r1 = (v) => Math.round(v * 10) / 10;
var gradN = 0;
var box = (w, h3, label, cls = "") => s("svg", { viewBox: `0 0 ${w} ${h3}`, class: "mx-chart " + cls, role: "img", "aria-label": label, preserveAspectRatio: "xMidYMid meet" });
var path = (pts) => pts.map(([x, y], i) => `${i ? "L" : "M"}${r1(x)} ${r1(y)}`).join("");
function smooth(pts) {
  if (pts.length < 3) return path(pts);
  const n = pts.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0] || 1));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2);
  m.push(d[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (!d[i]) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i], b = m[i + 1] / d[i], t = a * a + b * b;
    if (t > 9) {
      const k = 3 / Math.sqrt(t);
      m[i] = k * a * d[i];
      m[i + 1] = k * b * d[i];
    }
  }
  let out = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], dx = (x1 - x0) / 3;
    out += `C${r1(x0 + dx)} ${r1(y0 + m[i] * dx)} ${r1(x1 - dx)} ${r1(y1 - m[i + 1] * dx)} ${r1(x1)} ${r1(y1)}`;
  }
  return out;
}
var niceStep = (span, n = 4) => {
  const raw = span / n, p = 10 ** Math.floor(Math.log10(raw || 1)), f = raw / p;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
};
function ticks(lo, hi, n = 4) {
  const st = niceStep(hi - lo, n), out = [];
  for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) out.push(Math.round(v * 1e6) / 1e6 + 0);
  return out;
}
function profile(blocks, { w = 640, h: h3 = 180, label = "Session profile", max = null, animate = true, ftp = true } = {}) {
  const total = blocks.reduce((a, b) => a + b.secs, 0) || 1;
  const top2 = max || Math.max(1.3, ...blocks.map((b) => Math.max(b.from, b.to ?? b.from))) * 1.12;
  const svg = box(w, h3, label, "mx-profile" + (animate ? " mx-grow" : ""));
  const Y = (v) => h3 - Math.max(v, 0.06) / top2 * h3;
  const g = s("g", { class: "mx-profile-bars" }), edge = [];
  let x = 0;
  for (const b of blocks) {
    const bw = b.secs / total * w, a = Y(b.from), c = Y(b.to ?? b.from), x2 = x + bw;
    const el = s("path", { d: `M${r1(x)} ${h3}L${r1(x)} ${r1(a)}L${r1(x2)} ${r1(c)}L${r1(x2)} ${h3}Z`, class: `mx-z${b.zone || 1}`, "shape-rendering": "crispEdges" });
    if (animate) el.style.setProperty("--i", (x / w || 0).toFixed(3));
    g.append(el);
    edge.push([x, a], [x2, c]);
    x = x2;
  }
  svg.append(g);
  if (edge.length) svg.append(s("path", { d: path(edge), class: "mx-profile-edge" }));
  if (ftp) {
    const fy = r1(Y(1));
    svg.append(s("line", { x1: 0, x2: w, y1: fy, y2: fy, class: "mx-ftp-line" }));
    if (h3 >= 80) svg.append(s("text", { x: w - 6, y: fy - 5, class: "mx-ftp-label", "text-anchor": "end" }, "FTP"));
  }
  return svg;
}
var profileTop = (lists) => Math.max(1.3, ...lists.flat().map((b) => Math.max(b.from, b.to ?? b.from))) * 1.12;
function lines({ series: series2 = [], bands = [], xTicks = [], yTicks = null, marker = null, w = 640, h: h3 = 220, pad = [16, 12, 26, 38], label = "Chart", yMin = null, yMax = null, yFmt = (v) => String(v), zero = false, logX = false, dots = [], hlines = [], xGrid = false, yN = 4 } = {}) {
  const [pt, pr, pb, pl] = pad, iw = w - pl - pr, ih = h3 - pt - pb;
  const all = series2.flatMap((x) => x.pts).filter(([x, y]) => finite2(x) && finite2(y));
  if (!all.length) return box(w, h3, label);
  const xs = all.map(([x]) => x), ys = all.map(([, y]) => y).concat(dots.map((d) => d.y));
  const fx = logX ? Math.log : (v) => v;
  const x0 = fx(Math.min(...xs)), x1 = fx(Math.max(...xs));
  let y0 = yMin ?? Math.min(...ys, ...bands.map((b) => b.y0).filter(finite2)), y1 = yMax ?? Math.max(...ys);
  if (zero) y0 = Math.min(0, y0);
  if (y1 === y0) {
    y1 += 1;
    y0 -= 1;
  }
  const padY = (y1 - y0) * 0.08;
  if (yMin == null) y0 -= padY;
  if (yMax == null) y1 += padY;
  const X2 = (v) => pl + (fx(v) - x0) / (x1 - x0 || 1) * iw, Y = (v) => pt + ih - (v - y0) / (y1 - y0) * ih;
  const svg = box(w, h3, label);
  for (const b of bands) svg.append(s("rect", { x: pl, width: iw, y: r1(Y(Math.min(y1, b.y1))), height: r1(Math.max(0, Y(Math.max(y0, b.y0)) - Y(Math.min(y1, b.y1)))), class: "mx-band " + (b.cls || "") }));
  for (const v of yTicks || ticks(y0, y1, yN)) {
    if (v < y0 || v > y1) continue;
    svg.append(
      s("line", { x1: pl, x2: w - pr, y1: r1(Y(v)), y2: r1(Y(v)), class: "mx-grid" + (v === 0 ? " mx-zero" : "") }),
      s("text", { x: pl - 8, y: r1(Y(v) + 4), class: "mx-tick", "text-anchor": "end" }, yFmt(v))
    );
  }
  for (const [x, l] of xTicks) {
    if (xGrid) svg.append(s("line", { x1: r1(X2(x)), x2: r1(X2(x)), y1: pt, y2: pt + ih, class: "mx-grid mx-vgrid" }));
    svg.append(s("text", { x: r1(X2(x)), y: h3 - 6, class: "mx-tick", "text-anchor": "middle" }, l));
  }
  for (const l of hlines) {
    if (!finite2(l.y) || l.y < y0 || l.y > y1) continue;
    svg.append(s("line", { x1: pl, x2: w - pr, y1: r1(Y(l.y)), y2: r1(Y(l.y)), class: "mx-ref " + (l.cls || "") }));
    if (l.label) svg.append(s("text", { x: l.left ? pl + 8 : w - pr, y: r1(Y(l.y) - 6), class: "mx-ref-label " + (l.cls || ""), "text-anchor": l.left ? "start" : "end" }, l.label));
  }
  for (const se of series2) {
    const p = se.pts.filter(([x, y]) => finite2(x) && finite2(y)).map(([x, y]) => [X2(x), Y(y)]);
    if (!p.length) continue;
    const d = se.smooth === false ? path(p) : smooth(p);
    if (se.area) {
      let fill2 = null;
      if (se.fade) {
        const id = "mxg" + ++gradN;
        svg.append(s("defs", {}, s(
          "linearGradient",
          { id, x1: 0, x2: 0, y1: 0, y2: 1 },
          s("stop", { offset: 0, class: "mx-stop-top " + (se.cls || "") }),
          s("stop", { offset: 1, class: "mx-stop-end " + (se.cls || "") })
        )));
        fill2 = `url(#${id})`;
      }
      svg.append(s("path", { d: d + `L${r1(p.at(-1)[0])} ${r1(Y(Math.max(y0, 0)))}L${r1(p[0][0])} ${r1(Y(Math.max(y0, 0)))}Z`, fill: fill2, class: fill2 ? "mx-fade" : "mx-area " + (se.cls || "") }));
    }
    if (!se.areaOnly) svg.append(s("path", { d, class: "mx-line " + (se.cls || "") + (se.dash ? " mx-dash" : "") }));
  }
  for (const d of dots) svg.append(s("circle", { cx: r1(X2(d.x)), cy: r1(Y(d.y)), r: d.r || 3.5, class: "mx-dot " + (d.cls || "") }, d.title ? s("title", {}, d.title) : null));
  if (marker && finite2(marker.x)) {
    const mx = X2(marker.x);
    svg.append(s("line", { x1: r1(mx), x2: r1(mx), y1: pt, y2: pt + ih, class: "mx-marker" }));
    if (marker.label) svg.append(s("text", { x: r1(Math.min(w - pr - 2, Math.max(pl + 2, mx))), y: pt + 10, class: "mx-marker-label", "text-anchor": mx > w - 80 ? "end" : mx < pl + 60 ? "start" : "middle" }, marker.label));
  }
  return svg;
}
function bars({ data = [], w = 640, h: h3 = 180, pad = [10, 6, 24, 34], label = "Bars", yFmt = (v) => String(v), every = 1, line = null, highlightLast = false } = {}) {
  const [pt, pr, pb, pl] = pad, iw = w - pl - pr, ih = h3 - pt - pb;
  const tot = data.map((d) => d.stack.reduce((a, b) => a + (b.v || 0), 0));
  const top2 = Math.max(1e-9, ...tot, ...(line || []).filter(finite2)) * 1.08;
  const svg = box(w, h3, label, "mx-bars");
  for (const v of ticks(0, top2, 3)) svg.append(
    s("line", { x1: pl, x2: w - pr, y1: r1(pt + ih - v / top2 * ih), y2: r1(pt + ih - v / top2 * ih), class: "mx-grid" }),
    s("text", { x: pl - 6, y: r1(pt + ih - v / top2 * ih + 4), class: "mx-tick", "text-anchor": "end" }, yFmt(v))
  );
  const bw = iw / Math.max(1, data.length), gap = Math.min(6, bw * 0.28);
  data.forEach((d, i) => {
    let y = pt + ih;
    const g = s("g", { class: "mx-col" + (highlightLast && i === data.length - 1 ? " mx-now" : "") }, d.title ? s("title", {}, d.title) : null);
    d.stack.forEach((p, j) => {
      const hh = (p.v || 0) / top2 * ih;
      if (hh <= 0) return;
      const last = j === d.stack.length - 1 || d.stack.slice(j + 1).every((q) => !q.v);
      g.append(s("rect", { x: r1(pl + i * bw + gap / 2), y: r1(y - hh), width: r1(bw - gap), height: r1(Math.max(0.5, hh - (last ? 0 : 1))), rx: last ? Math.min(3, (bw - gap) / 2) : 0, class: p.cls || "mx-bar" }));
      y -= hh;
    });
    svg.append(g);
    if (d.label && i % every === 0) svg.append(s("text", { x: r1(pl + i * bw + bw / 2), y: h3 - 6, class: "mx-tick", "text-anchor": "middle" }, d.label));
  });
  if (line) {
    const p = line.map((v, i) => finite2(v) ? [pl + i * bw + bw / 2, pt + ih - v / top2 * ih] : null).filter(Boolean);
    if (p.length > 1) svg.append(s("path", { d: smooth(p), class: "mx-line mx-roll" }));
  }
  return svg;
}
function radar(scores, { size = 300, label = "Power profile" } = {}) {
  const w = size + 96, c = size / 2, cx = w / 2, R = size / 2 - 46, n = scores.length, svg = box(w, size, label, "mx-radar");
  const at = (i, v) => {
    const a = -Math.PI / 2 + i / n * Math.PI * 2;
    return [cx + Math.cos(a) * R * v, c + Math.sin(a) * R * v];
  };
  for (const v of [0.25, 0.5, 0.75, 1]) svg.append(s("path", { d: path(scores.map((_, i) => at(i, v))) + "Z", class: "mx-ring" + (v === 1 ? " mx-ring-out" : "") }));
  scores.forEach((x, i) => {
    const [ex, ey] = at(i, 1), [lx, ly] = at(i, 1.22);
    const anchor = Math.abs(lx - cx) < 4 ? "middle" : lx > cx ? "start" : "end";
    svg.append(
      s("line", { x1: cx, y1: c, x2: r1(ex), y2: r1(ey), class: "mx-spoke" }),
      s("text", { x: r1(lx), y: r1(ly), class: "mx-radar-name", "text-anchor": anchor }, x.name),
      s("text", { x: r1(lx), y: r1(ly + 15), class: "mx-radar-sub", "text-anchor": anchor }, x.score == null ? "—" : `${x.wkg} W/kg`)
    );
  });
  const pts = scores.map((x, i) => at(i, Math.max(0.04, (x.score ?? 0) / 100)));
  svg.append(s("path", { d: path(pts) + "Z", class: "mx-radar-shape" }));
  pts.forEach(([x, y]) => svg.append(s("circle", { cx: r1(x), cy: r1(y), r: 4, class: "mx-radar-dot" })));
  return svg;
}
function heat(cells, { w = 720, label = "Daily training stress", months = true } = {}) {
  const cols = Math.ceil(cells.length / 7), gap = 3, cell = Math.max(4, (w - 28 - gap * cols) / cols), h3 = 7 * (cell + gap) + (months ? 18 : 0);
  const svg = box(w, h3, label, "mx-heat");
  const max = Math.max(60, ...cells.map((c) => c.tss));
  let lastMonth = -1;
  cells.forEach((c, i) => {
    const col = Math.floor(i / 7), row = i % 7, lvl = c.tss <= 0 ? 0 : Math.min(4, 1 + Math.floor(c.tss / max * 4));
    const x = 28 + col * (cell + gap), y = (months ? 18 : 0) + row * (cell + gap);
    svg.append(s("rect", { x: r1(x), y: r1(y), width: r1(cell), height: r1(cell), rx: 2, class: `mx-h${lvl}` }, s("title", {}, `${new Date(c.day).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}: ${Math.round(c.tss)} TSS`)));
    const m = new Date(c.day).getMonth();
    if (months && row === 0 && m !== lastMonth) {
      lastMonth = m;
      svg.append(s("text", { x: r1(x), y: 11, class: "mx-tick" }, new Date(c.day).toLocaleDateString("en-GB", { month: "short" })));
    }
  });
  ["M", "", "W", "", "F", "", "S"].forEach((d, i) => d && svg.append(s("text", { x: 0, y: r1((months ? 18 : 0) + i * (cell + gap) + cell * 0.8), class: "mx-tick" }, d)));
  return svg;
}
function dial(value, { size = 180, stroke = 14, label = "Score", cls = "" } = {}) {
  const c = size / 2, r = c - stroke / 2 - 2, len = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value || 0));
  const svg = box(size, size, label, "mx-dial " + cls);
  svg.append(
    s("circle", { cx: c, cy: c, r: r1(r), class: "mx-dial-track", "stroke-width": stroke }),
    s("circle", { cx: c, cy: c, r: r1(r), class: "mx-dial-fill", "stroke-width": stroke, "stroke-dasharray": `${r1(len * v / 100)} ${r1(len)}`, transform: `rotate(-90 ${c} ${c})`, "stroke-linecap": "round" })
  );
  return svg;
}
function scatter2({ pts, fit, w = 640, h: h3 = 260, pad = [14, 12, 30, 44], label = "Scatter", xFmt = String, yFmt = String } = {}) {
  const [pt, pr, pb, pl] = pad, iw = w - pl - pr, ih = h3 - pt - pb, svg = box(w, h3, label, "mx-scatter");
  if (!pts.length) return svg;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const px = (x1 - x0) * 0.06 || 1, py = (y1 - y0) * 0.08 || 1;
  x0 -= px;
  x1 += px;
  y0 -= py;
  y1 += py;
  const X2 = (v) => pl + (v - x0) / (x1 - x0) * iw, Y = (v) => pt + ih - (v - y0) / (y1 - y0) * ih;
  for (const v of ticks(y0, y1, 4)) svg.append(s("line", { x1: pl, x2: w - pr, y1: r1(Y(v)), y2: r1(Y(v)), class: "mx-grid" }), s("text", { x: pl - 8, y: r1(Y(v) + 4), class: "mx-tick", "text-anchor": "end" }, yFmt(v)));
  for (const v of ticks(x0, x1, 5)) svg.append(s("text", { x: r1(X2(v)), y: h3 - 8, class: "mx-tick", "text-anchor": "middle" }, xFmt(v)));
  const newest = Math.max(...pts.map((p) => p.start || 0));
  for (const p of pts) svg.append(s("circle", { cx: r1(X2(p.x)), cy: r1(Y(p.y)), r: 4, class: "mx-dot mx-scatter-dot" + (p.start === newest ? " mx-now" : "") }, s("title", {}, `${p.name || ""}: ${xFmt(p.x)}, ${yFmt(p.y)}`)));
  if (fit) svg.append(s("line", { x1: r1(X2(x0)), x2: r1(X2(x1)), y1: r1(Y(fit.a + fit.b * x0)), y2: r1(Y(fit.a + fit.b * x1)), class: "mx-fit" }));
  return svg;
}
function trace({ n, layers = [], spans = [], w = 720, h: h3 = 160, pad = [8, 8, 20, 40], label = "Ride", yMin = 0, yMax = null, yFmt = String, xTicks = [] } = {}) {
  const [pt, pr, pb, pl] = pad, iw = w - pl - pr, ih = h3 - pt - pb, svg = box(w, h3, label, "mx-trace");
  const top2 = yMax ?? Math.max(1, ...layers.flatMap((l) => Array.from(l.v).filter(finite2)));
  const X2 = (i) => pl + i / Math.max(1, n - 1) * iw, Y = (v) => pt + ih - (v - yMin) / (top2 - yMin) * ih;
  for (const sp of spans) svg.append(s("rect", { x: r1(X2(sp.a)), width: r1(Math.max(1, X2(sp.b) - X2(sp.a))), y: pt, height: ih, class: "mx-span " + (sp.cls || "") }));
  for (const v of ticks(yMin, top2, 3)) svg.append(s("line", { x1: pl, x2: w - pr, y1: r1(Y(v)), y2: r1(Y(v)), class: "mx-grid" }), s("text", { x: pl - 6, y: r1(Y(v) + 4), class: "mx-tick", "text-anchor": "end" }, yFmt(v)));
  for (const [i, l] of xTicks) svg.append(s("text", { x: r1(X2(i)), y: h3 - 5, class: "mx-tick", "text-anchor": "middle" }, l));
  const step = Math.max(1, Math.floor(n / (iw * 1.5)));
  for (const l of layers) {
    const p = [];
    for (let i = 0; i < n; i += step) {
      let m = 0, c = 0;
      for (let j = i; j < Math.min(n, i + step); j++) if (finite2(l.v[j])) {
        m += l.v[j];
        c++;
      }
      if (c) p.push([X2(i), Y(Math.min(top2, m / c))]);
    }
    if (p.length < 2) continue;
    const d = path(p);
    if (l.area) svg.append(s("path", { d: d + `L${r1(p.at(-1)[0])} ${r1(Y(yMin))}L${r1(p[0][0])} ${r1(Y(yMin))}Z`, class: "mx-area " + (l.cls || "") }));
    svg.append(s("path", { d, class: "mx-line " + (l.cls || "") }));
  }
  return svg;
}

// fitness/max-shell.js
var nf = (dp = 0) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: dp, minimumFractionDigits: dp });
var num = (v, dp = 0) => Number.isFinite(v) ? nf(dp).format(v) : "—";
var signedNum = (v, dp = 0) => Number.isFinite(v) ? (v > 0 ? "+" : v < 0 ? "−" : "") + nf(dp).format(Math.abs(v)) : "—";
var hm = (secs) => {
  const m = Math.round((secs || 0) / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}` : `${m} min`;
};
function cw(span = 12, { bleed = false } = {}) {
  const vw = document.documentElement.clientWidth || 390, rail = vw >= 1100 ? 252 : vw >= 760 ? 100 : 0, gut = vw >= 1100 ? 32 : 16;
  const content = Math.min(vw - rail - 2 * gut, 1320), gap = vw >= 760 ? 18 : 14, pad = bleed ? 0 : vw >= 760 ? 44 : 36;
  if (vw < 760) return Math.round(content - pad);
  const cols = vw < 1100 ? span <= 6 ? 6 : 12 : span;
  return Math.round((content + gap) * cols / 12 - gap - pad);
}
function top(title, sub, ...acts) {
  return h(
    "header.mx-top",
    {},
    h("div.mx-top-t", {}, h("h1", { text: title }), sub && h("p", { text: sub })),
    h("div.mx-top-acts", {}, ...acts, h("button.mx-me-btn", { type: "button", "aria-label": "You", title: "You", onclick: () => go("you") }, face()))
  );
}
var panelWith = (cls, title, sub, right, ...kids) => h(
  "section.mx-panel" + (cls ? "." + cls.split(" ").join(".") : ""),
  {},
  h("div.mx-panel-head", {}, h("div", {}, title && h("h2", { text: title }), sub && h("p", { text: sub })), right),
  ...kids
);
var fig = (label, value, unit = null, delta = null, deltaCls = "") => h(
  "div.mx-fig",
  {},
  h("dt", { text: label }),
  h("dd", {}, value, unit && h("small", { text: unit }), delta && h("span.mx-delta" + (deltaCls ? "." + deltaCls : ""), { text: delta }))
);
var figs = (n, ...kids) => h("dl.mx-figs.mx-" + n, {}, ...kids);
var btn = (label, onclick, { kind = "", ic = null, small = false, cls = "" } = {}) => h("button.mx-btn" + (kind ? ".mx-" + kind : "") + (small ? ".mx-small" : "") + (cls ? "." + cls : ""), { type: "button", onclick }, ic && icon(ic, small ? 16 : 18, 2.2), label);
function seg(label, options, value, set) {
  return h("div.mx-seg", { role: "group", "aria-label": label }, options.map(([v, l]) => h("button", { type: "button", "aria-pressed": String(v === value), onclick: () => set(v) }, l)));
}
var insightList = (xs) => h("div.mx-insights", {}, xs.map((x) => h("div.mx-insight.mx-" + x.tone, {}, h("b", { text: x.title }), h("p", { text: x.body }))));
function meter(name, value, said, share, cls, note) {
  const m = h("div.mx-meter.mx-" + (cls || "info"), {}, h("b", { text: name }), h("span", { text: value }), h("div.mx-bar", {}, h("i", { vars: { "--v": Math.round(Math.max(0, Math.min(1, share)) * 100) + "%" } })), note && h("small", { text: note }));
  return m;
}
function blocksOf(w) {
  if (!w) return [];
  const steps = flatten(w, paceFor(w.sport));
  return steps.map((st) => {
    const a = st.kind === "free" ? 0.6 : st.from ?? 0.5, b = st.kind === "free" ? 0.6 : st.to ?? a;
    return { secs: st.secs || 0, from: a, to: b, zone: zoneOf((a + b) / 2).n };
  }).filter((b) => b.secs > 0);
}
var sessionChart = (w, opts = {}) => profile(blocksOf(w), { label: `${w?.name || "Session"}: its shape`, ...opts });
function zoneSpread(zones) {
  const z = (zones || []).slice(0, 7), total = z.reduce((a, b) => a + (b || 0), 0), most = Math.max(...z, 1);
  if (!total) return null;
  const names = [0.4, 0.6, 0.8, 1, 1.1, 1.3, 2].map((x) => zoneOf(x).name);
  return h("div.mx-zones", { role: "list", "aria-label": "Time in each power zone" }, z.map((secs, i) => {
    const share = (secs || 0) / total;
    return h(
      "div.mx-zone-row" + (secs ? "" : ".mx-zone-none"),
      { role: "listitem" },
      h("span.mx-zone-k", {}, h("b", { text: `Z${i + 1}` }), names[i]),
      h("span.mx-zone-track", {}, h("i.mx-z" + (i + 1), { vars: { "--w": ((secs || 0) / most).toFixed(3) } })),
      h("span.mx-zone-v", {}, secs ? hm(secs) : "–", h("small", { text: secs ? `${Math.round(share * 100)}%` : "" }))
    );
  }));
}
var memo = { key: null, v: null };
function analysis() {
  const acts = progActs(), key = `${TODAY}:${P().ftp}:${P().weight}:${S.goal?.value}`;
  if (memo.key === key && memo.acts === acts) return memo.v;
  const weight = P().weight || null, ftp = P().ftp;
  const s2 = fitnessSeries();
  const planned = {};
  if (rhythmOn()) {
    for (const d of rh()?.days || []) if (d.date > TODAY && d.tss) planned[d.date] = d.tss;
  }
  for (let i = 1; i <= 28; i++) {
    const d = addDays(TODAY, i);
    if (planned[d] == null) {
      const id = plannedOn(d), w = id && id !== "event" ? wkById(id) : null;
      if (w) planned[d] = Math.round(measure(w, paceFor(w.sport)).tss);
    }
  }
  const ahead = forecast(s2, planned, 28);
  const curve90 = bestCurve(acts, addDays(TODAY, -90), Infinity);
  const model = powerModel(curve90, { weight });
  const prev = powerModel(bestCurve(acts, addDays(TODAY, -180), addDays(TODAY, -90)), { weight });
  const prof = phenotype(curve90, weight, model?.mftp);
  const records = newRecords(acts, TODAY, 28);
  const eff = efficiency(acts, TODAY);
  const dist3 = intensity(acts, addDays(TODAY, -42));
  const signals = loadSignals(s2);
  const insights2 = insights({ acts, today: TODAY, weight, ftp, series: s2, records, model, profile: prof, eff, dist: dist3 });
  memo = { key, acts, v: { acts, weight, ftp, series: s2, ahead, planned, curve90, model, prev, profile: prof, records, eff, dist: dist3, signals, insights: insights2 } };
  return memo.v;
}

// fitness/max-you.js
function maxYou() {
  const A = analysis(), p = P(), acts = A.acts, now = new Date(TODAY);
  const since = acts.length ? new Date(Math.min(...acts.map((a) => a.start))).getFullYear() : null;
  const out = [top(
    "You",
    "Your record",
    btn("Upload", () => upload(), { kind: "quiet", ic: "upload", small: true, cls: "mx-host-has" }),
    h("button.mx-btn.mx-quiet.mx-small.mx-host-has", { type: "button", onclick: (e) => youMenu(e.currentTarget), "aria-label": "Settings and your account" }, icon("sliders", 16, 2.2), "Settings")
  )];
  const rides2 = acts.filter((a) => a.sport === "ride");
  const span = (from) => max_model_exports.totals(rides2, from, Infinity);
  const week = span(TODAY - (now.getDay() + 6) % 7 * 864e5), month = span(new Date(now.getFullYear(), now.getMonth(), 1).getTime()), year = span(new Date(now.getFullYear(), 0, 1).getTime());
  const streak2 = max_model_exports.streak(acts, TODAY);
  const spans = [["week", "This week", week], ["month", now.toLocaleDateString("en-GB", { month: "long" }), month], ["year", String(now.getFullYear()), year]];
  let cur = spans.some(([k]) => k === store.get("mx-you-span")) ? store.get("mx-you-span") : "month";
  const figsBox = h("div.mx-tally-figs", { "aria-live": "polite" });
  const paint = () => {
    const t = spans.find(([k]) => k === cur)[2];
    figsBox.replaceChildren(h("dl.mx-figs.mx-figs-4", {}, fig("Distance", num(t.km), "km"), fig("Climbing", num(t.climb), "m"), fig("Time", hm(t.hours * 3600)), fig("Rides", num(t.rides))));
  };
  const pick = seg("Totals for", spans.map(([k, l]) => [k, l]), cur, (v) => {
    cur = v;
    store.set("mx-you-span", v);
    paint();
    pick.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(spans[i][0] === v)));
  });
  paint();
  out.push(h(
    "section.mx-hero.mx-you-hero",
    { "aria-label": "Your riding" },
    h(
      "div.mx-id",
      {},
      h("span.mx-avatar", {}, face()),
      h(
        "div",
        {},
        h("p.mx-kicker", { text: since ? `Riding with Fitness since ${since}` : "Welcome" }),
        h("h2", { text: S.me?.name || "You" }),
        S.me?.handle && h("p.mx-handle", { text: `@${S.me.handle}` })
      )
    ),
    h("div.mx-tally", {}, pick, figsBox),
    h(
      "div.mx-you-foot",
      {},
      h("span", {}, icon("calendar", 18, 2), h("b", { text: num(streak2) }), streak2 === 1 ? " day in a row" : " days in a row"),
      h("span", {}, icon("pulse", 18, 2), h("b", { text: num(acts.length) }), acts.length === 1 ? " activity" : " activities")
    )
  ));
  out.push(h(
    "div.mx-grid",
    {},
    log(acts),
    h(
      "section.mx-panel.mx-s4",
      {},
      h(
        "div.mx-panel-head",
        {},
        h("div", {}, h("h2", { text: "Your numbers" }), h("p", { text: "What every zone, target and stress score is worked out from" })),
        btn("Change", () => numbers(), { kind: "quiet", small: true })
      ),
      h("dl.mx-figs", {}, fig("FTP", num(p.ftp), "W"), fig("Weight", num(p.weight, 1), "kg"), fig("Threshold HR", num(p.lthr), "bpm"), fig("Max HR", num(p.maxHr), "bpm")),
      zoneTable(p.ftp)
    )
  ));
  return out;
}
function zoneTable(ftp) {
  const tops = [0.55, 0.75, 0.9, 1.05, 1.2, 1.5];
  return h(
    "div.mx-split",
    { vars: { "margin-top": "18px", height: "30px" }, role: "img", "aria-label": "Your seven power zones" },
    [0.55, 0.2, 0.15, 0.15, 0.15, 0.3, 0.3].map((share, i) => h("i.mx-z" + (i + 1), { vars: { "--v": share }, title: `Zone ${i + 1}: ${i ? Math.round(tops[i - 1] * ftp) : 0}–${i < 6 ? Math.round(tops[i] * ftp) + " W" : "up"}` }))
  );
}
function log(acts) {
  const sport = store.get("mx-log-sport", "all"), shown = acts.filter((a) => sport === "all" || a.sport === sport);
  const months = /* @__PURE__ */ new Map();
  for (const a of shown.slice(0, Math.max(40, S.actShow || 40))) {
    const k = new Date(a.start).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    if (!months.has(k)) months.set(k, []);
    months.get(k).push(a);
  }
  return h(
    "section.mx-panel.mx-acts.mx-s8",
    {},
    h(
      "div.mx-panel-head",
      {},
      h("div", {}, h("h2", { text: "Activities" }), h("p", { text: `${shown.length} in all` })),
      seg("Sport", [["all", "All"], ["ride", "Rides"], ["run", "Runs"], ["swim", "Swims"]], sport, (v) => {
        store.set("mx-log-sport", v);
        redraw();
      })
    ),
    [...months].map(([m, xs]) => h(
      "div",
      {},
      h("h3.mx-note", { text: m, vars: { margin: "18px 0 4px", "font-weight": "600" } }),
      h("div.mx-list", {}, xs.map(actRow))
    )),
    shown.length > (S.actShow || 40) && btn("Show more", () => {
      S.actShow = (S.actShow || 40) + 60;
      redraw();
    }, { kind: "quiet" })
  );
}
function actRow(a) {
  const s2 = sumOf(a) || a.sum || {}, z = s2.zones, tot = z ? z.reduce((x, y) => x + y, 0) : 0;
  return h(
    "button.mx-row",
    { type: "button", onclick: () => openDive(a) },
    h("span.mx-ico", {}, sportIcon(a.sport, 20)),
    h(
      "span.mx-row-t",
      {},
      h("b", { text: a.name || "Activity" }),
      h("small", { text: `${dayShort(a.start)}, ${hm(s2.moving)}${s2.dist ? ", " + dist(s2.dist) : ""}` }),
      tot ? h("span.mx-zbar", {}, z.map((v, i) => v > 0 && h("i.mx-z" + (i + 1), { vars: { "--v": v / tot } }))) : null
    ),
    h("span.mx-row-v", {}, s2.tss ? `${Math.round(s2.tss)}` : "—", h("small", { text: s2.np ? `${Math.round(s2.np)} W NP` : "TSS" }))
  );
}
var DW = () => Math.max(260, (sheetW() || 500) - 44);
function openDive(a) {
  const body = h("div.mx-dive", {}, h("p.mx-note", { role: "status", text: "Reading the ride…" }));
  openSheet(() => ({ title: a.name || "Activity", body: [body] }), { tall: true });
  fill(a, body).catch((e) => body.replaceChildren(
    h("p.mx-note", { text: e?.message || "That ride couldn’t be read." }),
    btn("The classic view", () => openAct(a), { kind: "quiet" })
  ));
}
async function fill(a, body) {
  const s2 = sumOf(a) || a.sum || {}, A = analysis(), ftp = P().ftp;
  const cp = A.model?.cp || Math.round(ftp * 1.04), wPrime = A.model?.wPrime || 2e4;
  let x = null;
  try {
    x = await load(a);
  } catch (_) {
    x = null;
  }
  const ps = x ? perSecond(x) : null, pwr = ps?.pwr ? Array.from(ps.pwr, (v2) => Number.isFinite(v2) ? v2 : 0) : null, hr = ps?.hr ? Array.from(ps.hr) : null;
  const wb = pwr ? max_model_exports.wPrimeBalance(pwr, cp, wPrime) : null, fr = pwr ? max_model_exports.fatigueResistance(pwr) : null, dec = pwr && hr ? max_model_exports.decoupling(pwr, hr) : null;
  const v = max_model_exports.rideVerdict(s2, wb, ftp);
  const kids = [
    h("div.mx-verdict", {}, h("small.mx-note", { text: `${new Date(a.start).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}` }), h("b", { text: v?.kind || a.name }), h("span", { text: v?.line || "" })),
    h("section.mx-panel", {}, figs(
      4,
      fig("Moving", hm(s2.moving)),
      fig("Distance", s2.dist ? dist(s2.dist) : "—"),
      fig("Stress", num(s2.tss), "TSS"),
      fig("Intensity", num(s2.iF, 2), "IF"),
      fig("Normalized", num(s2.np), "W"),
      fig("Average", num(s2.avgPwr), "W"),
      fig("Work", num(s2.kj), "kJ"),
      fig("Heart rate", num(s2.avgHr), "bpm")
    ))
  ];
  if (wb && pwr) {
    const n = pwr.length, hours = n / 3600, xt = [];
    for (let t = 0; t <= n; t += hours > 3 ? 3600 : hours > 1.2 ? 1800 : 600) xt.push([t, t >= 3600 ? `${Math.floor(t / 3600)}h${t % 3600 ? String(t % 3600 / 60).padStart(2, "0") : ""}` : `${t / 60}m`]);
    kids.push(h(
      "section.mx-panel",
      {},
      h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "W′ balance" }), h("p", { text: `Your ${Math.round(wPrime / 100) / 10} kJ above CP (${cp} W) spent and won back. ${wb.matches.length ? `${wb.matches.length} ${wb.matches.length === 1 ? "match" : "matches"} burned, deepest to ${Math.round(Math.min(...wb.matches.map((m) => m.low)) * 100)}%.` : "No deep efforts."}` }))),
      trace({ n, layers: [{ v: Array.from(wb.bal, (b) => b / wPrime * 100), cls: "mx-wbal", area: true }], spans: wb.matches.map((m) => ({ a: m.at, b: m.at + m.secs })), yMax: 100, w: DW(), h: 150, yFmt: (v2) => `${v2}%`, xTicks: xt, label: "W′ balance through the ride" }),
      trace({ n, layers: [{ v: pwr, cls: "mx-pwr", area: true }, ...hr ? [{ v: hr.map((b) => Number.isFinite(b) ? b * (Math.max(...pwr) / 200) : NaN), cls: "mx-hr" }] : []], w: DW(), h: 130, yFmt: (v2) => `${v2}`, xTicks: xt, label: "Power and heart rate through the ride" }),
      h("div.mx-legend", {}, h("span", {}, h("i", { vars: { background: "var(--mx-lead)" } }), "W′ left"), h("span", {}, h("i", { vars: { background: "var(--z5)" } }), "Power"), hr && h("span", {}, h("i", { vars: { background: "var(--mx-fat)" } }), "Heart rate"), h("span", {}, h("i", { vars: { background: "var(--mx-bad)" } }), "Matches"))
    ));
  }
  if (fr?.length > 1) {
    const cols = [60, 300, 1200].filter((L) => fr.some((r) => r.best[L]));
    kids.push(h(
      "section.mx-panel",
      {},
      h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "What was left late on" }), h("p", { text: "Your best power after each amount of work: how well you resist fatigue" }))),
      bars({ data: fr.map((r) => ({ label: r.kj ? `after ${r.kj / 1e3}k kJ` : "fresh", stack: cols.map((L, i) => ({ v: r.best[L] || 0, cls: ["mx-z6", "mx-z5", "mx-z4"][i] })), title: cols.map((L) => `${max_model_exports.lenSaid(L)} ${r.best[L] ?? "—"} W`).join(", ") })), w: DW(), h: 170, yFmt: (v2) => `${v2}` }),
      h("div.mx-legend", {}, cols.map((L, i) => h("span", {}, h("i.mx-z" + [6, 5, 4][i]), `Best ${max_model_exports.lenSaid(L)}`))),
      (() => {
        const f = fr[0].best[300], l = fr.at(-1).best[300];
        return f && l ? h("p.mx-note", { text: `Best 5 minutes ${Math.round(l / f * 100)}% of fresh after ${fr.at(-1).kj / 1e3}k kJ. Above 95% is durable; long rides with late efforts build it.` }) : null;
      })()
    ));
  }
  if (dec != null) kids.push(h("section.mx-panel", {}, figs(
    2,
    fig("Decoupling", signedNum(dec, 1), "%", dec < 5 ? "Heart rate held to power: aerobically fit for this" : "Heart rate drifted: more long Zone 2 rides", dec < 5 ? "mx-up" : "mx-down"),
    fig("Efficiency", s2.np && s2.avgHr ? num(s2.np / s2.avgHr, 2) : "—", "EF", "Watts per heartbeat")
  )));
  if (!pwr) kids.push(h("p.mx-note", { text: "No power in this ride: its W′ and fatigue story need a power meter." }));
  kids.push(h("div.mx-hero-acts", {}, btn("Map, laps and files", () => openAct(a), { kind: "quiet", ic: "explore" })));
  body.replaceChildren(...kids);
}

// fitness/max-today.js
var dayKey = (d) => {
  const t = new Date(d);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
};
var dateSaid = (d) => new Date(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
function maxToday() {
  const A = analysis(), id = plannedOn(TODAY), w = id && id !== "event" ? wkById(id) : null, done = actsOn(TODAY), r = rhythmOn() ? rhDay(TODAY) : null;
  const last = A.series.at(-1) || { ctl: 0, atl: 0, tsb: 0 };
  const R = readiness2(last);
  return [
    top("Today", rhythmOn() ? rhythmSaid() : dateSaid(TODAY)),
    hero(w, id, done, r, A),
    h("div.mx-grid", {}, readyPanel(R, w, done), feelPanel(() => readyPanel(readiness2(last), w, done)))
  ];
}
function hero(w, id, done, r, A) {
  if (done.length) {
    const a = done[0], s2 = sumOf(a) || a.sum || {};
    const zonesEl = rideZones(a, s2);
    return h(
      "section.mx-hero",
      { "aria-label": "Today's ride", "data-k": "daycard", "data-session-day": dayKey(TODAY) },
      h(
        "div.mx-hero-top",
        {},
        h(
          "div.mx-hero-t",
          {},
          h("p.mx-kicker", { text: `${dateSaid(TODAY)}, done` }),
          h("h2", { text: a.name || "Today's ride" }),
          h("p.mx-hero-why", { text: max_model_exports.rideVerdict(s2, null, A.ftp)?.kind + (w ? `, for ${w.name}` : "") })
        ),
        figs(3, fig("Time", hm(s2.moving)), fig("Stress", num(s2.tss), "TSS"), s2.np ? fig("Normalized", num(s2.np), "W") : fig("Distance", dist(s2.dist || 0)))
      ),
      zonesEl,
      h("div.mx-hero-acts", {}, btn("Open the ride", () => openDive(a), { ic: "pulse" }))
    );
  }
  if (!w) {
    return h(
      "section.mx-hero.mx-rest",
      { "aria-label": "Today", "data-k": "daycard", "data-session-day": dayKey(TODAY) },
      h("div.mx-hero-top", {}, h(
        "div.mx-hero-t",
        {},
        h("p.mx-kicker", { text: dateSaid(TODAY) }),
        h("h2", { text: id === "event" ? "Event day" : "Rest day" }),
        h("p.mx-hero-why", { text: r?.why || (rhythmOn() ? "Recovery is where the training lands. Eat well, sleep long, keep the legs moving." : "No plan yet: set one up and Today tells you what to ride.") })
      )),
      !rhythmOn() && h("div.mx-hero-acts", {}, btn("Set up your plan", () => rhythmSetup({ first: true }), { ic: "plan" }))
    );
  }
  const m = measure(w, paceFor(w.sport));
  return h(
    "section.mx-hero",
    { "aria-label": "Today's session", "data-k": "daycard", "data-session-day": dayKey(TODAY) },
    h(
      "div.mx-hero-top",
      {},
      h("div.mx-hero-t", {}, h("p.mx-kicker", { text: dateSaid(TODAY) }), h("h2", { text: w.name }), r?.why && h("p.mx-hero-why", { text: r.why })),
      figs(3, fig("Time", hm(m.secs)), fig("Stress", num(m.tss), "TSS"), fig("Intensity", num(m.iF, 2), "IF"))
    ),
    h("div.mx-hero-chart", {}, sessionChart(w, { w: cw(12, { bleed: true }), h: 190 })),
    h(
      "div.mx-hero-acts",
      {},
      btn("Start this session", () => recordRide(), { ic: "record" }),
      w.sport !== "strength" && btn("Download", () => download(w, TODAY), { kind: "quiet", ic: "download" }),
      btn("Steps", () => openWorkout(w), { kind: "quiet", ic: "list" }),
      btn("Change", () => openDay(TODAY), { kind: "quiet", ic: "swap" }),
      r?.fuel && h("span.mx-chip", { text: typeof r.fuel === "string" ? r.fuel : r.fuel.said || "Fuel the ride" })
    )
  );
}
function rideZones(a, s2) {
  const slot = h("div.mx-hero-zones", { hidden: true }, h("h3", { text: "Time in each zone" }));
  const show = (z) => {
    const el = zoneSpread(z);
    if (el) {
      slot.append(el);
      slot.hidden = false;
    }
  };
  if (s2.zones?.some((v) => v > 0)) show(s2.zones);
  else load(a).then((x) => {
    const pwr = x ? perSecond(x)?.pwr : null, ftp = P().ftp;
    if (!pwr || !ftp) return;
    const z = [0, 0, 0, 0, 0, 0, 0];
    for (const v of pwr) if (Number.isFinite(v) && v > 0) z[zoneOf(v / ftp).n - 1]++;
    show(z);
  }).catch(() => {
  });
  return slot;
}
function readiness2(last) {
  const night = nightsSeries(7).at(-1);
  return max_model_exports.readiness({ tsb: last.tsb, feel: S.feel[TODAY] || null, night: night?.hrv != null || night?.sleep != null ? night : null });
}
function readyPanel(R, w, done) {
  const cls = R.score >= 55 ? "mx-good" : R.score >= 35 ? "mx-warn" : "mx-bad";
  const hard = w && measure(w, paceFor(w.sport)).iF > 0.8;
  const call = done.length ? ["Done for today", "The work's in. Refuel within the hour and let it land."] : !w ? ["Rest", R.score < 35 ? "A good day not to ride: you need it." : "Take the day. An easy spin is fine if your legs ask for it."] : hard && R.score < 35 ? ["Ease it", `${w.name} would cost more than it gives today. Swap it for something easier.`] : hard && R.score < 55 ? ["Go, but listen", `Start ${w.name}; if the first interval feels wrong, finish it as endurance.`] : ["Go as planned", `You're ready for ${w.name}.`];
  return h(
    "section.mx-panel.mx-s7.mx-call-panel",
    { "aria-label": "Ready for today" },
    h(
      "div.mx-ready",
      {},
      h("div.mx-ready-dial", {}, dial(R.score, { size: 132, stroke: 12, label: `Readiness ${R.score} of 100`, cls }), h("div", {}, h("b", { text: String(R.score) }), h("small", { text: "ready" }))),
      h(
        "div",
        {},
        h("h2", { text: call[0] }),
        h("p", { text: call[1] }),
        h("ul", {}, R.parts.map((p) => h("li", {}, p.name, h("b", { text: p.said })))),
        w && !done.length && R.score < 55 && btn("Swap today's session", () => openDay(TODAY), { kind: "quiet", ic: "swap", small: true })
      )
    )
  );
}
function feelPanel(callNow) {
  const all = (f) => FEEL.every(([k]) => f[k] != null);
  const said = (f) => {
    const n = FEEL.filter(([k]) => f[k] != null).length;
    return n === FEEL.length ? "Today's call takes these in. Change one and it's weighed again." : n ? `${n} of ${FEEL.length} in: ${FEEL.length - n === 1 ? "one" : "two"} to go.` : "Three taps, and today's call takes how you are into account.";
  };
  const f0 = feelNow();
  const line = h("p", { text: said(f0) });
  const pick = (k, v, group) => {
    for (const b of group.querySelectorAll("button")) b.setAttribute("aria-pressed", String(Number(b.dataset.v) === v));
    const r = setFeel(k, v, { draw: false }) || {};
    if (r.moved) return redraw();
    const f = feelNow();
    line.textContent = said(f);
    if (!r.done || !all(f)) return;
    const was = group.closest(".mx-grid")?.querySelector(".mx-call-panel");
    if (!was) return;
    const now = callNow();
    now.classList.add("mx-fresh");
    was.replaceWith(now);
  };
  return h(
    "section.mx-panel.mx-s5.mx-feel-panel",
    { "aria-label": "How you are this morning" },
    h("div.mx-panel-head", {}, h("div", {}, h("h2", { text: "How are you?" }), line)),
    h("div.mx-feel", {}, FEEL.map(([k, label, ic, words]) => {
      const group = h("div.mx-seg", { role: "group", "aria-label": label }, words.map((wd, i) => h("button", { type: "button", "data-v": String(i), "aria-pressed": String(f0[k] === i), onclick: () => pick(k, i, group) }, wd)));
      return h("div.mx-feel-row", {}, h("span.mx-feel-k", {}, icon(ic, 16, 2.2), label), group);
    }))
  );
}

// fitness/max-train.js
var THEMES = { aerobic: "Aerobic", threshold: "Threshold", topend: "Top end", vo2: "VO₂ max", base: "Base" };
function maxTrain() {
  const out = [top("Train", rhythmOn() ? rhythmSaid() : "Your plan for the week ahead")];
  const days = [];
  for (let i = 1; i <= 7; i++) {
    const d = addDays(TODAY, i), id = plannedOn(d), w = id && id !== "event" ? wkById(id) : null;
    days.push({ day: d, id, w, r: rhythmOn() ? rhDay(d) : null });
  }
  out.push(hero2(days));
  out.push(h("div.mx-grid", {}, sessions(days), balance(days)));
  out.push(library());
  return out;
}
function hero2(days) {
  let secs = 0, tss = 0, hard = 0;
  for (const d of days) {
    if (d.w) {
      const m = measure(d.w, paceFor(d.w.sport));
      d.m = m;
      secs += m.secs;
      tss += m.tss;
      if (d.r?.hard || m.iF >= 0.85) hard++;
    }
  }
  const scale = profileTop(days.filter((d) => d.w).map((d) => blocksOf(d.w)));
  const strip = h("div.mx-weekstrip", { role: "list", "aria-label": "The week ahead, day by day" }, days.map((d) => {
    const when = h("small.mx-wday-d", { text: `${dayName(d.day).slice(0, 3)} ${new Date(d.day).getDate()}` });
    if (!d.w) return h("div.mx-wday.mx-wday-rest", { role: "listitem" }, when, h("span.mx-wday-shape", {}, h("span", { text: d.id === "event" ? "Event" : "Rest" })), h("b", { text: d.id === "event" ? "Event day" : "Rest" }), h("small", { text: " " }));
    return h(
      "button.mx-wday",
      { type: "button", role: "listitem", onclick: () => openDay(d.day), "aria-label": `${dayName(d.day)}: ${d.w.name}, ${hm(d.m.secs)}` },
      when,
      h("span.mx-wday-shape", {}, profile(blocksOf(d.w), { w: 200, h: 96, max: scale, animate: false, ftp: false, label: d.w.name })),
      h("b", { text: d.w.name }),
      h("small", { text: `${hm(d.m.secs)}, ${Math.round(d.m.tss)} TSS` })
    );
  }));
  const p = rh(), b = p?.block;
  const title = b ? `${THEMES[b.theme] || b.theme} block` : S.chosen ? "Your event plan" : "The week ahead";
  return h(
    "section.mx-hero",
    { "aria-label": "The week ahead" },
    h(
      "div.mx-hero-top",
      {},
      h(
        "div.mx-hero-t",
        {},
        h("p.mx-kicker", { text: b ? `Week ${b.week + 1} of 4${b.absorb ? ", the lighter one" : ""}` : "The week from tomorrow" }),
        h("h2", { text: title }),
        h("p.mx-hero-why", { text: p?.event ? `${p.event.name || "Your event"} in ${p.event.days} days.` : b ? blockSaid(b.theme) : "Each day's session, end to end." })
      ),
      figs(3, fig("Riding", hm(secs)), fig("Stress", num(tss), "TSS"), fig("Hard days", String(hard), null, "Never two in a row"))
    ),
    strip,
    b ? h("div.mx-hero-acts", {}, h("div.mx-block", { vars: { width: "100%" } }, [0, 1, 2, 3].map((i) => h("div" + (i === b.week ? ".mx-on" : ""), {}, h("b", { text: `Week ${i + 1}` }), h("small", { text: i === 3 ? "Lighter: absorb" : i === b.week ? "Now" : i < b.week ? "Done" : "Building" }))))) : h("div.mx-hero-acts", {})
  );
}
var blockSaid = (t) => ({ aerobic: "Long, steady time to grow the engine everything else sits on.", threshold: "Sustained efforts near FTP: the power you can hold for an hour.", topend: "Short, very hard work to raise your ceiling: VO₂ max and anaerobic power." })[t] || "Four weeks with a theme, the fourth lighter.";
function sessions(days) {
  return panelWith(
    "mx-s8",
    "Day by day",
    "Tap a day to see its steps, move it or swap it",
    btn("All workouts", () => openWorkouts(), { kind: "quiet", small: true }),
    h("div", {}, days.map((d) => {
      const m = d.w ? measure(d.w, paceFor(d.w.sport)) : null;
      return h(
        "button.mx-session" + (d.day === addDays(TODAY, 1) ? ".mx-today" : ""),
        { type: "button", onclick: () => openDay(d.day) },
        h("span.mx-when", {}, h("b", { text: String(new Date(d.day).getDate()) }), h("small", { text: d.day === addDays(TODAY, 1) ? "Tomorrow" : dayName(d.day).slice(0, 3) })),
        h(
          "span.mx-what",
          {},
          h("b", { text: d.w ? d.w.name : d.id === "event" ? "Event" : "Rest" }),
          h("small", { text: d.r?.why || (d.w ? d.w.kind || "" : "Recover") })
        ),
        h("span.mx-num", {}, m ? `${Math.round(m.tss)}` : "", h("small", { text: m ? hm(m.secs) : "" }))
      );
    }))
  );
}
function balance(days) {
  const kinds = { easy: 0, hard: 0, rest: 0 };
  for (const d of days) {
    if (!d.w) kinds.rest++;
    else if (d.r?.hard || measure(d.w, paceFor(d.w.sport)).iF >= 0.85) kinds.hard++;
    else kinds.easy++;
  }
  const said = kinds.hard > kinds.easy ? "Hard-heavy: make the easy days truly easy" : kinds.hard ? "Mostly easy, with real hard work" : "All steady: building the base";
  return h(
    "div.mx-s4",
    { vars: { display: "grid", gap: "18px", "align-content": "start" } },
    panelWith(
      "",
      "The mix",
      said,
      null,
      h(
        "div.mx-split",
        { role: "img", "aria-label": `${kinds.easy} easy, ${kinds.hard} hard, ${kinds.rest} rest` },
        kinds.easy ? h("i.mx-t1", { vars: { "--v": kinds.easy } }) : null,
        kinds.hard ? h("i.mx-t3", { vars: { "--v": kinds.hard } }) : null,
        kinds.rest ? h("i", { vars: { "--v": kinds.rest, background: "var(--mx-well-2)" } }) : null
      ),
      figs(3, fig("Easy", String(kinds.easy)), fig("Hard", String(kinds.hard)), fig("Rest", String(kinds.rest)))
    ),
    panelWith(
      "",
      rhythmOn() ? "Your week" : "No plan yet",
      rhythmOn() ? "The days you ride, how long, and your event" : "Tell Rhythm your days and it plans every one",
      null,
      btn(rhythmOn() ? "Change your week" : "Set up your plan", () => rhythmSetup({ first: !rhythmOn() }), { kind: rhythmOn() ? "quiet" : "", ic: "sliders", small: true })
    )
  );
}
function library() {
  const rides2 = [...S.mine.filter((w) => w.sport === "ride"), ...WORKOUTS.filter((w) => w.sport === "ride")];
  return h(
    "section.mx-panel",
    { vars: { "margin-top": "18px" } },
    h(
      "div.mx-panel-head",
      {},
      h("div", {}, h("h2", { text: "Workouts" }), h("p", { text: `${rides2.length} rides to do any day, at your FTP` })),
      btn("Runs, swims and strength", () => openWorkouts(), { kind: "quiet", small: true })
    ),
    h("div.mx-library", {}, rides2.map((w) => {
      const m = measure(w, paceFor(w.sport));
      return h("button.mx-wk", { type: "button", onclick: () => openWorkout(w) }, sessionChart(w, { w: 240, h: 34, animate: false }), h("b", { text: w.name }), h("small", { text: `${hm(m.secs)}, ${Math.round(m.tss)} TSS${w.kind ? ", " + w.kind : ""}` }));
    }))
  );
}

// fitness/max-lab.js
var monthShort = (t) => new Date(t).toLocaleDateString("en-GB", { month: "short" });
var SECTIONS = [["profile", "Profile"], ["curve", "Power curve"], ["load", "Load"], ["intensity", "Intensity"], ["engine", "Engine"], ["goal", "Goal"], ["explore", "Explore"]];
function labView() {
  const A = analysis();
  const out = [top("Lab", A.acts.length ? `${A.acts.filter((a) => a.sport === "ride").length} rides analysed` : "Your training, measured")];
  if (!A.acts.some((a) => a.sport === "ride" && a.sum?.curve)) {
    out.push(h(
      "section.mx-empty",
      {},
      h("h2", { text: "Bring in rides with power" }),
      h("p", { text: "The Lab fits a power-duration model to your best efforts, profiles you as a rider and tracks your load. It needs rides recorded with a power meter or smart trainer." }),
      btn("Upload rides", () => upload(), { ic: "upload" })
    ));
    return out;
  }
  out.push(h("nav.mx-lab-nav", { "aria-label": "Lab sections" }, SECTIONS.map(([id, l]) => h("a", { href: "#lab-" + id, onclick: (e) => {
    e.preventDefault();
    e.currentTarget.closest(".mx-screen")?.querySelector("#lab-" + id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  } }, l))));
  out.push(curveHero(A));
  out.push(section("profile", "Rider profile", "Your best efforts against riders from untrained to world class, per kilogram"), profileGrid(A));
  out.push(section("curve", "Power curve", "The last 90 days against the 90 before"), curveGrid(A));
  out.push(section("load", "Training load", "Fitness, fatigue and form, and the weeks your plan has ahead"), loadGrid(A));
  out.push(section("intensity", "Intensity", "How your time splits, the last six weeks"), intensityGrid(A));
  out.push(section("engine", "Aerobic engine", "Watts per heartbeat on steady rides, and how well they hold"), engineGrid(A));
  out.push(section("goal", "Goal", "Set a target and see when you'll reach it at your current rate"), goalGrid(A));
  out.push(section("explore", "Explore", "Any figure, by week or month, and how two go together"), exploreGrid(A));
  return out;
}
var section = (id, title, sub) => h("div.mx-section-h.mx-section", { id: "lab-" + id }, h("div", {}, h("h2", { text: title }), h("p", { text: sub })));
function curveHero(A) {
  const m = A.model, ds = max_model_exports.DURATIONS.filter((t) => A.curve90[t]);
  const best = ds.map((t) => [t, A.curve90[t].w]);
  const t0 = ds[0] ?? 5, t1 = ds.at(-1) ?? 3600, inside = (t) => t >= t0 && t <= t1;
  const prevCurve = max_model_exports.bestCurve(A.acts, addDays(TODAY, -180), addDays(TODAY, -90));
  const prev = max_model_exports.DURATIONS.filter((t) => prevCurve[t] && inside(t)).map((t) => [t, prevCurve[t].w]);
  const model = m ? [.../* @__PURE__ */ new Set([t0, ...max_model_exports.MODEL_AT.filter(inside), t1])].sort((a, b) => a - b).map((t) => [t, m.power(t)]) : [];
  const lbl = (t) => t < 60 ? `${t}s` : t < 3600 ? `${t / 60}m` : `${t / 3600}h`;
  const xTicks = [5, 15, 60, 300, 1200, 3600].filter(inside).map((t) => [t, lbl(t)]);
  const offer = m && P().ftp && Math.abs(m.mftp - P().ftp) >= 3 && m.sure;
  const cpSaid = !A.prev ? null : m.cp === A.prev.cp ? "Same as the 90 days before" : `${signedNum(m.cp - A.prev.cp)} W on the 90 days before`;
  const wkg = (w) => A.weight ? `${(w / A.weight).toFixed(2)} W/kg` : null;
  const type = A.profile?.type;
  return h(
    "section.mx-hero",
    { "aria-label": "Power-duration model" },
    h(
      "div.mx-hero-top",
      {},
      h(
        "div.mx-hero-t",
        {},
        h("p.mx-kicker", { text: "Your power, the last 90 days" }),
        h("h2", { text: type || (m ? `${m.mftp} W` : "Your power") }),
        h("p.mx-hero-why", { text: A.profile?.line || (m ? "" : "A few more hard efforts from 2 to 20 minutes and the model can be fitted.") })
      ),
      m && h(
        "div.mx-hero-figs",
        {},
        figs(
          4,
          fig("Modelled FTP", num(m.mftp), "W", wkg(m.mftp)),
          fig("Critical power", num(m.cp), "W", cpSaid, !A.prev || m.cp === A.prev.cp ? "" : m.cp > A.prev.cp ? "mx-up" : "mx-down"),
          fig("W′", num(m.wPrime / 1e3, 1), "kJ", "Above-CP reserve"),
          fig("Held for", m.tte ? `${Math.round(m.tte / 60)}` : "—", "min", "Time at modelled FTP")
        ),
        // (the model's FTP against the one you train by, and the way to take it: with the figures it's about)
        offer && h(
          "div.mx-ftp-offer",
          {},
          h("p", {}, `You train by ${num(P().ftp)} W; your rides say ${num(m.mftp)} W.`),
          btn(`Use ${num(m.mftp)} W as FTP`, () => setFtp(m.mftp), { small: true })
        )
      )
    ),
    h("div.mx-hero-chart", {}, lines({
      series: [
        { pts: best, cls: "mx-lead", area: true, fade: true, areaOnly: true },
        ...prev.length > 1 ? [{ pts: prev, cls: "mx-steel", dash: true }] : [],
        { pts: model, cls: "mx-model" },
        { pts: best, cls: "mx-lead mx-best" }
      ],
      dots: best.map(([t, w]) => ({ x: t, y: w, r: 3.5, cls: "mx-now", title: `${lbl(t)}: ${num(Math.round(w))} W` })),
      hlines: m ? [{ y: m.cp, label: `CP ${num(m.cp)} W`, cls: "mx-cp", left: true }] : [],
      logX: true,
      xTicks,
      xGrid: true,
      yN: 6,
      w: cw(12, { bleed: true }),
      h: wide() ? 320 : 260,
      pad: [18, 24, 28, 58],
      yFmt: (v) => `${num(v)} W`,
      yMin: 0,
      label: "Best power for each duration, with the model fitted through it"
    })),
    h("div.mx-hero-acts", {}, h("div.mx-legend.mx-legend-lines", {}, h("span", {}, h("i.mx-key-best"), "Your bests"), m && h("span", {}, h("i.mx-key-model"), "Model"), prev.length > 1 && h("span", {}, h("i.mx-key-prev"), "The 90 days before")))
  );
}
function setFtp(v) {
  P().ftp = v;
  P().set = [.../* @__PURE__ */ new Set([...P().set || [], "ftp"])];
  P().ftpLog = [...P().ftpLog || [], [TODAY, v, 1]];
  keep("profile");
  toast(`FTP set to ${v} W`);
  redraw();
}
function profileGrid(A) {
  const p = A.profile;
  if (!p) return h("div.mx-grid", {}, h("section.mx-panel.mx-s12", {}, h("p.mx-note", { text: "Set your weight in You to see your profile in W/kg." })));
  return h(
    "div.mx-grid",
    {},
    h("section.mx-panel.mx-s5", { "aria-label": "Profile shape" }, radar(p.scores, { size: Math.min(360, cw(5)) })),
    panelWith(
      "mx-s7",
      p.type ? `A ${p.type.toLowerCase()}` : "Your profile",
      p.limiter ? `Strongest: ${p.strength.name.toLowerCase()}. Holding you back: ${p.limiter.name.toLowerCase()}.` : null,
      null,
      h("div.mx-profile-rows", {}, p.scores.map((x) => h(
        "div.mx-prow" + (x === p.strength ? ".mx-strong" : x === p.limiter ? ".mx-weak" : ""),
        {},
        h("b", {}, x.name, h("small", { text: x.sub })),
        h("div.mx-track", { role: "img", "aria-label": `${x.name}: ${x.score ?? "no data"} of 100` }, h("i", { vars: { "--v": `${x.score ?? 0}%` } })),
        h("span", {}, x.wkg == null ? "—" : x.wkg.toFixed(2), h("small", { text: x.rank || "" }))
      ))),
      p.advice && h("div.mx-insight.mx-info", { vars: { "margin-top": "16px" } }, h("b", { text: "What to train next" }), h("p", { text: p.advice }))
    )
  );
}
function curveGrid(A) {
  const prev = max_model_exports.bestCurve(A.acts, addDays(TODAY, -180), addDays(TODAY, -90)), all = max_model_exports.bestCurve(A.acts);
  const keys = [[5, "5 s"], [60, "1 min"], [300, "5 min"], [1200, "20 min"], [3600, "60 min"]];
  const cells = keys.map(([t, l]) => {
    const now = A.curve90[t]?.w, then = prev[t]?.w, d = now && then ? (now - then) / then * 100 : null;
    return h(
      "div",
      {},
      h("small", { text: l }),
      h("b", { text: now ? `${Math.round(now)} W` : "—" }),
      h("em." + (d == null ? "mx-flat" : d >= 0 ? "mx-up" : "mx-down"), { text: d == null ? "No earlier best" : `${signedNum(d, 1)}%` })
    );
  });
  const recs = A.records;
  return h(
    "div.mx-grid",
    {},
    panelWith(
      "mx-s8",
      "Best efforts",
      "The last 90 days, and the change on the 90 before",
      null,
      h("div.mx-curve-table", {}, cells),
      h("p.mx-note", { text: `All-time: ${keys.map(([t, l]) => `${l} ${all[t] ? Math.round(all[t].w) + " W" : "—"}`).join(", ")}.` })
    ),
    panelWith(
      "mx-s4",
      "New records",
      recs.length ? "The last four weeks" : "None in the last four weeks",
      null,
      recs.length ? h("div.mx-list", {}, recs.slice(0, 5).map((r) => h(
        "div.mx-row",
        {},
        h("span.mx-row-t", {}, h("b", { text: `${max_model_exports.lenSaid(r.t)} best` }), h("small", { text: `${dayShort(r.start)}, ${r.name || "a ride"}` })),
        h("span.mx-row-v", {}, `${r.w} W`, h("small", { text: r.before ? `+${r.w - r.before} W` : "First" }))
      ))) : h("p.mx-note", { text: "Ride hard over a few lengths and your records show here." })
    )
  );
}
function loadGrid(A) {
  const range = store.get("mx-load-range", 180), s2 = A.series.slice(-range), ahead = A.ahead, sig = A.signals;
  const step = Math.max(1, Math.round(s2.length / 6)), xTicks = [];
  for (let i = 0; i < s2.length; i += step) xTicks.push([s2[i].day, range > 120 ? monthShort(s2[i].day) : dayShort(s2[i].day).slice(4)]);
  const chart = lines({ series: [
    { pts: s2.map((p) => [p.day, p.ctl]), cls: "mx-fitl", area: true },
    { pts: [...s2.slice(-1), ...ahead].map((p) => [p.day, p.ctl]), cls: "mx-fitl", dash: true },
    { pts: s2.map((p) => [p.day, p.atl]), cls: "mx-fatl" },
    { pts: s2.map((p) => [p.day, p.tsb]), cls: "mx-forml" },
    { pts: [...s2.slice(-1), ...ahead].map((p) => [p.day, p.tsb]), cls: "mx-forml", dash: true }
  ], bands: [{ y0: -30, y1: -10, cls: "mx-good" }, { y0: -80, y1: -30, cls: "mx-bad" }], marker: { x: TODAY, label: "Today" }, xTicks, zero: true, w: cw(8), h: 300, label: "Fitness, fatigue and form over time, and ahead" });
  const peak = max_model_exports.peakForm(ahead), last = s2.at(-1);
  return h(
    "div.mx-grid",
    {},
    panelWith(
      "mx-s8",
      "Fitness, fatigue, form",
      peak ? `Form peaks at ${signedNum(peak.tsb)} on ${dayShort(peak.day)} on the plan as it stands` : null,
      seg("Range", [[90, "3 mo"], [180, "6 mo"], [365, "Year"]], range, (v) => {
        store.set("mx-load-range", v);
        redraw();
      }),
      figs(4, fig("Fitness", num(last.ctl), "CTL"), fig("Fatigue", num(last.atl), "ATL"), fig("Form", signedNum(last.tsb), "TSB"), fig("In 4 weeks", num(ahead.at(-1)?.ctl), "CTL", `${signedNum((ahead.at(-1)?.ctl || 0) - last.ctl, 1)} on now`)),
      chart,
      h("div.mx-legend", {}, h("span", {}, h("i", { vars: { background: "var(--mx-fit)" } }), "Fitness"), h("span", {}, h("i", { vars: { background: "var(--mx-fat)" } }), "Fatigue"), h("span", {}, h("i", { vars: { background: "var(--mx-form)" } }), "Form"), h("span", {}, "Dotted: your plan ahead"))
    ),
    panelWith(
      "mx-s4",
      "Warning lights",
      "This week against what you're used to",
      null,
      sig ? [
        meter("Ramp rate", `${signedNum(sig.ramp, 1)}/wk`, null, (sig.ramp + 4) / 14, toneCls(sig.rampTone), "Fitness gained in a week. Up to 6 is sustainable; past 8 is hard to absorb."),
        meter("Acute : chronic", sig.acwr ? num(sig.acwr, 2) : "—", null, (sig.acwr || 0) / 2, toneCls(sig.acwrTone), "This week's load against six weeks'. 0.8 to 1.3 is the sweet spot."),
        meter("Monotony", num(sig.monotony, 1), null, sig.monotony / 3, toneCls(sig.monotonyTone), "How alike your days are. Under 1.5: hard days hard and easy days easy."),
        meter("Strain", num(sig.strain), null, sig.strain / 8e3, toneCls(sig.strainTone), "The week's load times its monotony. Over 6,000 and illness gets likelier.")
      ] : h("p.mx-note", { text: "A week or more of training and these light up." })
    )
  );
}
var toneCls = (t) => ({ good: "good", warn: "warn", bad: "bad", info: "info" })[t] || "info";
function intensityGrid(A) {
  const d = A.dist, wk = max_model_exports.weeklyZones(A.acts, TODAY, 12);
  const ZN = ["Recovery", "Endurance", "Tempo", "Threshold", "VO₂ max", "Anaerobic", "Sprint"];
  return h(
    "div.mx-grid",
    {},
    panelWith(
      "mx-s5",
      d ? d.model : "Intensity",
      d ? d.said : "No zone data in the last six weeks.",
      null,
      d && [
        h(
          "div.mx-split",
          { role: "img", "aria-label": `Easy ${Math.round(d.three[0] * 100)}%, middle ${Math.round(d.three[1] * 100)}%, hard ${Math.round(d.three[2] * 100)}%` },
          d.three.map((v, i) => h("i.mx-t" + (i + 1), { vars: { "--v": Math.max(0.01, v) } }))
        ),
        figs(3, fig("Easy", num(d.three[0] * 100), "%", "Below 75% FTP"), fig("Middle", num(d.three[1] * 100), "%", "75–105%"), fig("Hard", num(d.three[2] * 100), "%", "Above 105%")),
        h("p.mx-note", { text: d.pi != null ? `Polarisation index ${d.pi.toFixed(2)}: above 2.00 counts as polarised.` : "" })
      ]
    ),
    panelWith(
      "mx-s7",
      "Hours in each zone, week by week",
      "The last 12 weeks",
      null,
      bars({ data: wk.map((w, i) => ({ label: i % 2 === wk.length % 2 ? dayShort(w.week).slice(4) : "", stack: w.zones.map((v, z) => ({ v, cls: "mx-z" + (z + 1) })), title: `${dayShort(w.week)}: ${w.hours.toFixed(1)} h, ${Math.round(w.tss)} TSS` })), w: cw(7), h: 220, yFmt: (v) => `${v}h` }),
      h("div.mx-legend", {}, ZN.map((n, i) => h("span", {}, h("i.mx-z" + (i + 1)), n)))
    )
  );
}
function engineGrid(A) {
  const e = A.eff;
  if (!e?.pts?.length) return h("div.mx-grid", {}, h("section.mx-panel.mx-s12", {}, h("p.mx-note", { text: "Steady rides of 20 minutes or more with power and heart rate show your efficiency here." })));
  const pts = e.pts.map((p) => [p.day, p.ef]), fitLine = e.fit ? [[e.pts[0].day, e.fit.a + e.fit.b * ((e.pts[0].day - TODAY) / 864e5)], [TODAY, e.fit.a]] : [];
  const xs = [];
  const step = Math.max(1, Math.floor(e.pts.length / 5));
  for (let i = 0; i < e.pts.length; i += step) xs.push([e.pts[i].day, dayShort(e.pts[i].day).slice(4)]);
  const drift = e.pts.filter((p) => p.drift != null);
  return h(
    "div.mx-grid",
    {},
    panelWith(
      "mx-s8",
      "Efficiency factor",
      e.change != null ? `${signedNum(e.change * 100, 1)}% in ${Math.round(e.per / 7)} weeks` : "Normalized Power over heart rate",
      null,
      lines({ series: [{ pts, cls: "mx-ghost", smooth: false }, ...fitLine.length ? [{ pts: fitLine, cls: "mx-lead", smooth: false }] : []], dots: e.pts.map((p) => ({ x: p.day, y: p.ef, cls: "mx-scatter-dot", r: 3.5 })), xTicks: xs, w: cw(8), h: 240, yFmt: (v) => v.toFixed(2), label: "Efficiency factor on steady rides, with its trend" })
    ),
    panelWith(
      "mx-s4",
      "Holding up",
      null,
      null,
      figs(2, fig("EF now", e.now ? num(e.now, 2) : "—", null, "Watts per beat"), fig("Decoupling", e.drift != null ? num(e.drift, 1) : "—", "%", e.drift == null ? "Long rides needed" : e.drift < 5 ? "Endurance is there" : "Drifts late", e.drift != null && e.drift < 5 ? "mx-up" : "mx-down")),
      h("p.mx-note", { text: "Efficiency rises as your aerobic engine grows. Decoupling is how far heart rate climbs against power over a long ride; under 5% means your endurance is there for that length." }),
      drift.length > 2 && h("p.mx-note", { text: `${drift.length} long rides measured.` })
    )
  );
}
function goalGrid(A) {
  const g = S.goal, hist = max_model_exports.ftpHistory(A.acts, TODAY, 26, A.weight), now = A.model?.mftp ?? P().ftp;
  const target = g ? g.kind === "wkg" ? g.value * (A.weight || 75) : g.value : null;
  const eta = target ? max_model_exports.goalEta(hist, target, TODAY) : null;
  const known = hist.filter((x) => x.mftp != null);
  const proj = eta?.rate > 0 && !eta.already ? [[TODAY, eta.now], [eta.date ? Math.min(eta.date, addDays(TODAY, 365)) : addDays(TODAY, 120), eta.date && eta.date <= addDays(TODAY, 365) ? target : eta.now + eta.rate * 17]] : [];
  const xTicks = known.filter((_, i) => i % 5 === 0).map((x) => [x.day, monthShort(x.day)]);
  const input = h("input", { type: "number", inputmode: "decimal", min: 1, max: 2e3, step: "any", value: g?.value ?? Math.round(now * 1.05), "aria-label": "Target" });
  let kind = g?.kind || "ftp";
  const said = !target ? "No goal set" : eta?.already ? "Reached: set the next one" : eta?.date ? `On course for ${new Date(eta.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : "Not rising at the moment: the trend needs to turn up";
  return h(
    "div.mx-grid",
    {},
    panelWith(
      "mx-s8",
      target ? `${g.kind === "wkg" ? g.value.toFixed(2) + " W/kg" : Math.round(g.value) + " W"} FTP` : "Your modelled FTP",
      target ? said : "Over the last six months",
      null,
      known.length > 1 ? lines({
        series: [{ pts: known.map((x) => [x.day, x.mftp]), cls: "mx-lead", area: true }, ...proj.length ? [{ pts: proj, cls: "mx-lead", dash: true, smooth: false }] : []],
        bands: target ? [{ y0: target - 1, y1: target + 1, cls: "mx-good" }] : [],
        xTicks,
        w: cw(8),
        h: 240,
        yFmt: (v) => `${Math.round(v)}`,
        yMax: target ? Math.max(target * 1.03, ...known.map((x) => x.mftp)) : null,
        label: "Modelled FTP week by week, with the projection to your goal"
      }) : h("p.mx-note", { text: "A few more weeks of riding with power and your trend shows here." })
    ),
    panelWith(
      "mx-s4",
      "Set a goal",
      eta ? `${signedNum(eta.rate, 1)} W a week lately` : "An FTP to reach, in watts or W/kg",
      null,
      h(
        "div.mx-goal-form",
        {},
        input,
        seg("Unit", [["ftp", "W"], ["wkg", "W/kg"]], kind, (v) => {
          kind = v;
          input.value = v === "wkg" ? ((Number(input.value) || now) / (A.weight || 75)).toFixed(2) : Math.round((Number(input.value) || 3) * (A.weight || 75));
          for (const b of input.parentElement.querySelectorAll(".mx-seg button")) b.setAttribute("aria-pressed", String(b.textContent === (v === "ftp" ? "W" : "W/kg")));
        })
      ),
      h("div.mx-hero-acts", {}, btn("Save goal", () => {
        const v = Number(input.value);
        if (!(v > 0.5 && v < 2e3)) return toast("Enter a number for your goal.", true);
        S.goal = { kind, value: v };
        keep("prefs");
        toast("Goal saved");
        redraw();
      }, { small: true }), g && btn("Clear", () => {
        S.goal = null;
        keep("prefs");
        redraw();
      }, { small: true, kind: "quiet" })),
      eta && !eta.already && eta.weeks != null && h("p.mx-note", { text: `About ${Math.ceil(eta.weeks)} weeks at your current rate. Consistency moves this more than any single session.` })
    )
  );
}
function exploreGrid(A) {
  const key = store.get("mx-x-metric", "tss"), by = store.get("mx-x-by", "week"), xk = store.get("mx-x-sx", "hours"), yk = store.get("mx-x-sy", "tss");
  const ser = max_model_exports.series(A.acts, key, { by, n: by === "week" ? 26 : 12, today: TODAY });
  const dp = ser.metric.dp || 0;
  const sc = max_model_exports.scatter(A.acts, xk, yk, { from: addDays(TODAY, -365) });
  const daily = max_model_exports.dailyStress(A.acts), cells = max_model_exports.heatmap(daily, TODAY, wide() ? 53 : 26);
  const select = (v, set, label) => h("select.mx-select", { "aria-label": label, onchange: (e) => {
    set(e.target.value);
    redraw();
  } }, max_model_exports.METRICS.map((m) => h("option", { value: m.key, selected: m.key === v ? true : null, text: m.name })));
  const fitTxt = ser.fit && ser.pts.length > 3 ? `${ser.fit.b >= 0 ? "Rising" : "Falling"} ${num(Math.abs(ser.fit.b), Math.max(1, dp))} ${ser.metric.unit} a ${by}` : "";
  const total = cells.reduce((a, c) => a + c.tss, 0), active = cells.filter((c) => c.tss > 0).length;
  return [
    h(
      "div.mx-grid",
      {},
      panelWith("mx-s12", wide() ? "The year, day by day" : "Six months, day by day", `${active} days trained, ${num(total)} TSS in all`, null, heat(cells, { w: cw(12) }))
    ),
    h(
      "div.mx-grid",
      {},
      panelWith(
        "mx-s7",
        ser.metric.name,
        fitTxt,
        h("div.mx-controls", {}, select(key, (v) => store.set("mx-x-metric", v), "Figure"), seg("By", [["week", "Week"], ["month", "Month"]], by, (v) => {
          store.set("mx-x-by", v);
          redraw();
        })),
        bars({ data: ser.pts.map((p, i) => ({ label: i % (by === "week" ? 4 : 2) === 0 ? by === "week" ? dayShort(p.at).slice(4) : monthShort(p.at) : "", stack: [{ v: p.v || 0, cls: "mx-bar" }], title: `${dayShort(p.at)}: ${p.v == null ? "—" : num(p.v, dp)} ${ser.metric.unit}` })), line: ser.roll, highlightLast: true, w: cw(7), h: 240, yFmt: (v) => num(v, v < 10 ? dp : 0) })
      ),
      panelWith(
        "mx-s5",
        `${sc.y.name} against ${sc.x.name.toLowerCase()}`,
        sc.r != null ? `r = ${sc.r.toFixed(2)}: ${Math.abs(sc.r) > 0.7 ? "strongly" : Math.abs(sc.r) > 0.4 ? "fairly" : "hardly"} related, the last year's rides` : "Too few rides to say",
        h("div.mx-controls", {}, select(xk, (v) => store.set("mx-x-sx", v), "Across"), select(yk, (v) => store.set("mx-x-sy", v), "Up")),
        scatter2({ pts: sc.pts, fit: sc.fit, w: cw(5), h: 300, xFmt: (v) => num(v, sc.x.dp || 0), yFmt: (v) => num(v, sc.y.dp || 0), label: "Each ride as a point of two figures" })
      )
    ),
    h("div.mx-grid", {}, panelWith("mx-s12", "Everything noticed", null, null, A.insights.length ? insightList(A.insights) : h("p.mx-note", { text: "Nothing stands out right now." })))
  ];
}

// fitness/max-ride.js
function rideScreen({ record, host: host2 }) {
  const smooth2 = () => matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const pad = (cls, ic, size, title, said, onclick) => h(
    "button.mx-pad" + cls,
    { type: "button", onclick },
    h("span.mx-pad-ico", {}, icon(ic, size, 2)),
    h("span", {}, h("b", { text: title }), h("small", { text: said }))
  );
  const launch = h(
    "section.mx-launch.mx-launch-hero",
    { "aria-label": "Ways to ride" },
    pad(".mx-primary", "record", 30, "Record a ride", "Outdoors with your phone, or indoors on a smart trainer: power, heart rate and the map as you go", () => record()),
    pad("", "mountain", 26, "Astra", "Ride a living world on your trainer, alone or with friends", () => record("astra")),
    pad("", "pin", 26, "Plan a route", "Pins on a map, or a loop found for you, to ride or send to your device", () => host2.scrollIntoView({ behavior: smooth2() }))
  );
  const planner = h("section.mx-section", { id: "ride-routes" }, h("div.mx-section-h", {}, h("div", {}, h("h2", { text: "Routes" }), h("p", { text: "Plan one to ride, send to your device, or take into Astra" }))), host2);
  return [top("Ride", "Out of the door, on the trainer, or somewhere new"), launch, planner];
}

// fitness/max-club.js
function clubScreen({ host: host2 }) {
  const now = new Date(TODAY);
  const standings = h("div", {}, h("p.mx-note", { role: "status", text: "Loading your club's standings…" }));
  const hero3 = h(
    "section.mx-hero",
    { "aria-label": "Club standings" },
    h(
      "div.mx-hero-top",
      {},
      h(
        "div.mx-hero-t",
        {},
        h("p.mx-kicker", { text: `${now.toLocaleDateString("en-GB", { month: "long" })} classification` }),
        h("h2.mx-club-title", { text: "The standings" }),
        h("p.mx-hero-why", { text: "Your club's distance challenge for the month: the leader wears yellow." })
      )
    ),
    h("div.mx-hero-acts", { vars: { display: "block" } }, standings)
  );
  loadStandings(standings, hero3);
  const feed = h("section.mx-section.mx-club-feed", {}, h("div.mx-section-h", {}, h("div", {}, h("h2", { text: "Feed" }), h("p", { text: "Rides from people you follow, your clubs and events" }))), host2);
  return [top("Club", "Riding with other people"), hero3, feed];
}
async function loadStandings(el, hero3) {
  const ask = async (op, v = {}) => {
    const r = await fetch("/api/fitness/social", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...v, op, owner: S.me?.id }) });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  };
  try {
    const feed = await ask("feed");
    const club2 = (feed.clubs || []).find((c) => c.joined || c.mine);
    if (!club2) {
      el.replaceChildren(h("p.mx-note", { text: "Join a club below and its monthly standings show here." }));
      return;
    }
    hero3.querySelector(".mx-club-title").textContent = club2.name;
    const { standings = [] } = await ask("board", { id: club2.id });
    const me = S.me?.handle;
    el.replaceChildren(h(
      "table.mx-gc",
      {},
      h("thead", {}, h("tr", {}, h("th", { text: "" }), h("th", { text: "Rider" }), h("th", { text: "Distance" }), h("th", { text: "Gap" }))),
      h("tbody", {}, standings.slice(0, 10).map((r, i) => h(
        "tr" + (r.handle === me ? ".mx-you" : ""),
        {},
        h("td", { text: String(i + 1) }),
        h("td", {}, i === 0 ? h("span.mx-jersey", { title: "Leader" }) : null, r.name || r.handle),
        h("td", { text: `${num((r.metres || 0) / 1e3)} km` }),
        h("td", { text: i ? `−${num(((standings[0].metres || 0) - (r.metres || 0)) / 1e3)} km` : "" })
      )))
    ));
  } catch (_) {
    el.replaceChildren(h("p.mx-note", { text: "Standings couldn’t load. The feed below may still have them." }));
  }
}

// fitness/roof/maxview.src.js
var PAGE = { today: "today", training: "training", plan: "training", lab: "progress", progress: "progress", you: "activities", activities: "activities", routes: "routes", feed: "feed" };
var bound = null;
function face3(ctx) {
  const initial = X.face(), u = ctx.fw.session?.user;
  const src2 = X.S.me?.photoAt ? "/api/fitness/me/photo?v=" + encodeURIComponent(X.S.me.photoAt) : u?.photoAt && /^[\w-]{8,64}$/.test(u.id || "") ? `/api/avatar?id=${encodeURIComponent(u.id)}&v=${encodeURIComponent(String(u.photoAt))}` : null;
  if (!src2) return initial;
  const img = X.h("img", { src: src2, alt: "", width: 108, height: 108, decoding: "async" });
  img.addEventListener("error", () => img.replaceWith(initial), { once: true });
  return img;
}
function host(ctx) {
  bindToday(ctx);
  if (bound === ctx) return sync();
  bound = ctx;
  setHost({
    S: X.S,
    P: X.P,
    get TODAY() {
      return X.TODAY;
    },
    U: X.U,
    WORKOUTS: X.WORKOUTS,
    h: X.h,
    icon: X.icon,
    face: () => face3(ctx),
    sportIcon: X.sportIcon,
    flatten: X.flatten,
    zoneOf: X.zoneOf,
    paceFor: X.paceFor,
    measure: X.measure,
    progActs: X.progActs,
    fitnessSeries: X.fitnessSeries,
    rh: X.rh,
    rhDay: X.rhDay,
    rhythmOn: X.rhythmOn,
    rhythmSaid: X.rhythmSaid,
    plannedOn: X.plannedOn,
    wkById: X.wkById,
    addDays: X.addDays,
    mondayOf: X.mondayOf,
    startOfDay: X.startOfDay,
    actsOn: X.actsOn,
    sumOf: X.sumOf,
    load: X.load,
    perSecond: X.perSecond,
    nightsSeries: X.nightsSeries,
    dayShort: X.dayShort,
    dayLetter: X.dayLetter,
    dayName: X.dayName,
    dist: X.dist,
    store: X.store,
    redraw: X.redraw,
    keep: X.keep,
    toast: X.toast,
    wide: X.wide,
    sheetW: X.sheetW,
    openSheet: X.openSheet,
    FEEL: FEEL2,
    setFeel: setFeel2,
    feelNow: feelNow2,
    go: (tab) => ctx.goFitness(PAGE[tab] || tab),
    recordRide: (entry) => ctx.recordRide(entry),
    openWorkout: (w) => ctx.open.workout(w),
    openDay: (day) => ctx.open.day(day),
    rhythmSetup: () => ctx.open.rhythmSetup(),
    openWorkouts: () => ctx.open.workouts(),
    download: (w, day) => ctx.open.sendDevice(w.id, day),
    openAct: (a) => ctx.open.act(a?.id ?? a),
    upload: () => ctx.upload(),
    youMenu: () => ctx.fw.settings ? ctx.fw.settings() : ctx.open.settings(null),
    numbers: () => ctx.open.settings("numbers")
  });
}
function styles(doc) {
  if (doc.head.querySelector("link[data-fitness-max]")) return;
  const link = doc.createElement("link");
  link.rel = "stylesheet";
  link.href = "/fitness/max.css";
  link.dataset.fitnessMax = "";
  link.addEventListener("error", () => link.remove(), { once: true });
  doc.head.append(link);
}
var failed = (e) => [X.h("section.mx-empty", {}, X.h("h2", { text: "This screen couldn’t be drawn" }), X.h("p", { text: String(e?.message || e) }))];
var screen = (kind, kids) => X.h("div.screen.mx-screen.t-" + kind, {}, kids);
function scroller(el) {
  const doc = el.ownerDocument, win = doc.defaultView;
  for (let n = el.parentElement; n && n !== doc.body && n !== doc.documentElement; n = n.parentElement) {
    const o = win.getComputedStyle(n).overflowY;
    if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight) return n;
  }
  return doc.scrollingElement;
}
var focusSig = (n) => n.getAttribute("aria-label") || n.textContent.trim();
function focusOf(root) {
  const a = root.ownerDocument.activeElement;
  if (!a || a === root || !root.contains(a)) return null;
  const s2 = focusSig(a);
  return { tag: a.tagName, s: s2, i: [...root.querySelectorAll(a.tagName)].filter((n) => focusSig(n) === s2).indexOf(a) };
}
function refocus(root, f) {
  if (!f) return;
  const n = [...root.querySelectorAll(f.tag)].filter((x) => focusSig(x) === f.s)[f.i];
  n?.focus({ preventScroll: true });
}
var SCREENS = { today: ["today", maxToday], training: ["training", maxTrain], progress: ["lab", labView], activities: ["you", maxYou] };
function page(el, ctx, [kind, build]) {
  let dead = false;
  return {
    draw() {
      if (dead) return;
      styles(el.ownerDocument);
      host(ctx);
      let kids;
      try {
        kids = build();
      } catch (e) {
        console.error(e);
        kids = failed(e);
      }
      const sc = scroller(el), y = sc?.scrollTop ?? 0, tall = el.childElementCount ? el.offsetHeight : 0, f = focusOf(el);
      if (tall) el.style.minHeight = `${tall}px`;
      el.replaceChildren(screen(kind, kids));
      if (sc && sc.scrollTop !== y) sc.scrollTop = y;
      refocus(el, f);
      if (tall) requestAnimationFrame(() => requestAnimationFrame(() => {
        el.style.minHeight = "";
      }));
    },
    resume() {
    },
    hide() {
    },
    destroy() {
      dead = true;
      el.replaceChildren();
    }
  };
}
function ride(section2, ctx) {
  let owner = null, real = null;
  const el = section2.ownerDocument.createElement("section");
  el.className = "mx-host";
  const frame = () => {
    styles(section2.ownerDocument);
    host(ctx);
    try {
      section2.replaceChildren(screen("routes", rideScreen({ record: (entry) => ctx.recordRide(entry), host: el, openRide: openDive })));
    } catch (e) {
      console.error(e);
      section2.replaceChildren(el);
    }
  };
  const make = () => {
    const id = ctx.fw.session.user.id;
    if (real && owner === id) return real;
    real?.destroy();
    owner = id;
    const c = ctx.core, hold = /* @__PURE__ */ Symbol("route-save");
    real = createLiveRoutes(el, {
      owner: id,
      light: () => ctx.fw.theme() === "light",
      current: () => ctx.fw.session.user?.id === id,
      metric: c.U.metric !== false,
      ...routeTraining(c, ctx.S),
      onTitle: (title) => {
        if (ctx.routeTitle !== title) {
          ctx.routeTitle = title;
          ctx.header();
        }
      },
      openMapData: (body, onClose) => ctx.fw.sheet.open({ sheet: "credits", title: "Map and Data", app: "fitness", body, onClose }),
      map: (at, o) => {
        if (!c.M.able()) return Promise.reject(new Error("WebGL unavailable"));
        return c.M.routeMap(at, { ...o, light: ctx.fw.theme() === "light" });
      },
      onSocial: () => ctx.openFeed({ saved: true }),
      onBusy: (on) => c.hold(hold, on),
      onSaved: () => ctx.refreshRoute?.(),
      onToday: () => ctx.fw.nav.section("you", { arg: "today" }),
      onRaceQuestion: ctx.fw.workspace?.handoffs?.can("hive", "race-question") ? () => ctx.fw.workspace.handoffs.send("hive", "race-question", {}) : null,
      onWatch: () => ctx.fw.nav.go("/hive/#ride-watch"),
      onWeather: ctx.fw.workspace?.handoffs?.can("weather", "ride") ? (route, day) => ctx.checkWeather?.(route, day) : null
    });
    return real;
  };
  const pending = () => {
    const plan = ctx.routeToOpen;
    if (plan) {
      ctx.routeToOpen = null;
      make().open(plan.route, plan.imported ? void 0 : plan);
    }
  };
  return {
    draw() {
      const r = make();
      frame();
      r.draw();
      pending();
    },
    resume() {
      make().resume();
      pending();
    },
    hide() {
      real?.hide();
    },
    destroy() {
      real?.destroy();
      real = null;
    }
  };
}
var feeds = /* @__PURE__ */ new Map();
function club(section2, ctx) {
  const el = section2.ownerDocument.createElement("div");
  el.className = "mx-host mx-club-feed";
  let real = null, loading = null, on = false, dead = false;
  const frame = () => {
    styles(section2.ownerDocument);
    host(ctx);
    try {
      section2.replaceChildren(screen("social", clubScreen({ host: el })));
    } catch (e) {
      console.error(e);
      section2.replaceChildren(el);
    }
  };
  const feed = () => loading ||= ctx.social().then((m) => {
    if (dead) return null;
    real = m.view(el, ctx, { noStreak: true });
    feeds.set(section2, { m, el });
    if (on) real.draw();
    return real;
  }, (e) => {
    loading = null;
    if (!dead) {
      console.error(e);
      el.replaceChildren(X.h("p.mx-note", { text: "The feed didn’t load. Check your connection, then open Club again." }));
    }
    return null;
  });
  return {
    draw() {
      on = true;
      frame();
      if (real) real.draw();
      else feed();
    },
    resume() {
      on = true;
      if (!el.isConnected) frame();
      if (real) real.resume();
      else feed();
    },
    hide() {
      on = false;
      real?.hide();
    },
    destroy() {
      dead = true;
      on = false;
      feeds.delete(section2);
      real?.destroy();
      real = null;
      section2.replaceChildren();
    }
  };
}
var todayCtx = null;
function view(el, ctx) {
  const sec = el.dataset.sec;
  todayCtx = ctx;
  if (sec === "routes") return ride(el, ctx);
  if (sec === "feed") return club(el, ctx);
  return page(el, ctx, SCREENS[sec] || SCREENS.today);
}
var lookAt = (day) => todayCtx?.open.day(day);
var sendableToday = () => todaySendable();
var back = (section2) => {
  const f = feeds.get(section2);
  return f ? !!f.m.back?.(f.el) : false;
};
export {
  back,
  lookAt,
  sendableToday,
  view
};
